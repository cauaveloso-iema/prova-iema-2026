"""
OMR (Optical Mark Recognition) - leitor do cartão-resposta do EducaPleno

Como funciona (resumo):
  1. Acha os 4 marcadores pretos dos cantos do cartão e corrige a perspectiva.
     O lado do marcador (25 px CSS na impressão) vira a "régua" da imagem.
  2. Descobre a grade REAL da tabela do cartão pelas linhas impressas
     (e não por círculos), então funciona com 1, 2 ou 3 colunas, com 3 ou 5+
     alternativas, e mesmo com bolinhas preenchidas de forma desleixada.
  3. Gira a imagem se preciso (0/90/180/270) conferindo se a estrutura bate com a
     prova e se o cabeçalho (sem bolinhas) está em cima.
  4. Mede o preenchimento do miolo de cada bolinha e decide por questão:
     marcada / em branco / múltiplas marcações (anulada) / revisar.

O leitor recebe SOMENTE o que está no cartão: as questões objetivas, na ordem em
que foram impressas (coluna por coluna, de cima para baixo). Questões discursivas
não existem no cartão e nunca devem ser contadas aqui.
"""

import base64
import io
import math
import os
import threading
import time

import cv2
import numpy as np
from PIL import Image, ImageOps

LETRAS = list("ABCDEFGHIJ")

# Geometria do cartão impresso (px CSS) - precisa bater com a impressão
MARCADOR_CSS = 25.0     # lado do marcador preto
BOLINHA_CSS = 12.0      # diâmetro da bolinha
MARGEM_CSS = 24.0       # folga que mantemos além do centro dos marcadores
ESCALA_CANONICA = 3.0   # px da imagem corrigida por px CSS (limitado por escala da foto)


class OMRError(Exception):
    """Erro de leitura com mensagem amigável para o professor."""

    def __init__(self, message, **extra):
        super().__init__(message)
        self.extra = extra


class OMRReader:
    def __init__(self, debug=None):
        # Preenchimento (0..1 = escuridão média do miolo da bolinha)
        self.fill_min = 0.22          # piso do limiar de "marcada"
        self.fill_max = 0.45          # teto do limiar de "marcada"
        self.multi_ratio = 0.60       # 2ª marca >= 60% da 1ª (e >= limiar) => múltipla
        self.review_ratio = 0.50      # sombra/borracha >= 50% do limiar => revisar
        self.weak_factor = 1.40       # marca < 1.4x o limiar => revisar

        self.debug = (os.environ.get("OMR_DEBUG", "0") == "1") if debug is None else bool(debug)
        self.debug_folder = os.environ.get("OMR_DEBUG_DIR", "debug_omr")
        self.debug_counter = 0

        self._lock = threading.Lock()
        self.performance_stats = {"total_processed": 0, "avg_time_ms": 0.0, "last_time_ms": 0.0}

        if self.debug:
            os.makedirs(self.debug_folder, exist_ok=True)
        print("[OMR] Leitor inicializado (marcadores + grade da tabela)")

    # ------------------------------------------------------------------ utilidades
    def _log(self, *args):
        print("[OMR]", *args)

    def _save_debug(self, name, img):
        if not self.debug:
            return
        try:
            cv2.imwrite(os.path.join(self.debug_folder, f"{self.debug_counter}_{name}.jpg"), img)
        except Exception:
            pass

    def _load_image(self, image_path=None, image_base64=None):
        try:
            if image_base64:
                if "," in image_base64[:100]:
                    image_base64 = image_base64.split(",", 1)[1]
                pil = Image.open(io.BytesIO(base64.b64decode(image_base64)))
            elif image_path:
                pil = Image.open(image_path)
            else:
                raise OMRError("Nenhuma imagem fornecida.")
            pil = ImageOps.exif_transpose(pil).convert("RGB")
        except OMRError:
            raise
        except Exception:
            raise OMRError("Imagem inválida ou corrompida. Tire a foto novamente.")
        return cv2.cvtColor(np.array(pil), cv2.COLOR_RGB2BGR)

    @staticmethod
    def _normalizar(gray):
        """Remove sombras/iluminação irregular: papel ~1.0, tinta < 1.0."""
        h, w = gray.shape
        small = cv2.resize(gray, (max(1, w // 4), max(1, h // 4)), interpolation=cv2.INTER_AREA)
        k = max(9, int(0.08 * max(h, w) / 4) | 1)
        bg = cv2.dilate(small, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (k, k)))
        bg = cv2.GaussianBlur(bg, (0, 0), k / 3.0)
        bg = cv2.resize(bg, (w, h), interpolation=cv2.INTER_LINEAR).astype(np.float32)
        return np.clip(gray.astype(np.float32) / np.maximum(bg, 1.0), 0.0, 1.0)

    # ------------------------------------------------------------------ marcadores
    def _candidatos_marcadores(self, norm):
        """Gera possíveis quadras de marcadores (TL, TR, BR, BL, lado_medio_px).
        O limiar começa ESTRITO (marcador é preto puro; moldura/mesa/sombra são cinza)."""
        h, w = norm.shape
        base = max(h, w)
        vistos = []

        for limiar in (0.25, 0.35, 0.45):
            dark = (norm < limiar).astype(np.uint8) * 255
            for frac in (0.04, 0.055, 0.03, 0.075, 0.02):
                side = frac * base
                k = max(3, int(side * 0.55)) | 1
                opened = cv2.morphologyEx(dark, cv2.MORPH_OPEN, np.ones((k, k), np.uint8))
                cnts, _ = cv2.findContours(opened, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)

                cands = []
                for c in cnts:
                    area = cv2.contourArea(c)
                    if area < (0.5 * side) ** 2 or area > (2.4 * side) ** 2:
                        continue
                    (cx, cy), (rw, rh), _ = cv2.minAreaRect(c)
                    if min(rw, rh) <= 0:
                        continue
                    if max(rw, rh) / min(rw, rh) > 1.5 or area / (rw * rh) < 0.80:
                        continue
                    cands.append((cx, cy, math.sqrt(area)))

                quad = {}
                corners = {"tl": (0, 0), "tr": (w, 0), "br": (w, h), "bl": (0, h)}
                for cx, cy, sd in cands:
                    key = ("t" if cy < h / 2 else "b") + ("l" if cx < w / 2 else "r")
                    gx, gy = corners[key]
                    d = math.hypot(cx - gx, cy - gy)
                    if d > 0.3 * math.hypot(w, h):
                        continue
                    if key not in quad or d < quad[key][0]:
                        quad[key] = (d, cx, cy, sd)

                if len(quad) == 4:
                    sides = [quad[q][3] for q in quad]
                    if max(sides) / min(sides) <= 1.7:
                        pts = [np.array(quad[q][1:3], np.float32) for q in ("tl", "tr", "br", "bl")]
                        chave = tuple(int(p[0] // 8) * 10000 + int(p[1] // 8) for p in pts)
                        if chave in vistos:
                            continue
                        vistos.append(chave)
                        yield pts[0], pts[1], pts[2], pts[3], float(np.mean(sides))

    @staticmethod
    def _marcadores_ok(canon, s):
        """Depois da correção, os 4 cantos precisam ter mesmo um quadrado preto."""
        Hc, Wc = canon.shape
        m = MARGEM_CSS * s
        meio = int(0.30 * MARCADOR_CSS * s)
        for cx, cy in ((m, m), (Wc - m, m), (Wc - m, Hc - m), (m, Hc - m)):
            x0, x1 = max(0, int(cx) - meio), min(Wc, int(cx) + meio)
            y0, y1 = max(0, int(cy) - meio), min(Hc, int(cy) + meio)
            if x1 <= x0 or y1 <= y0 or (1.0 - canon[y0:y1, x0:x1].mean()) < 0.70:
                return False
        return True

    def _corrigir_perspectiva(self, norm, marc):
        tl, tr, br, bl, side = marc
        s_src = side / MARCADOR_CSS
        wid = (np.linalg.norm(tr - tl) + np.linalg.norm(br - bl)) / 2.0
        hei = (np.linalg.norm(bl - tl) + np.linalg.norm(br - tr)) / 2.0
        dx_css, dy_css = wid / s_src, hei / s_src
        s_c = float(min(ESCALA_CANONICA, max(2.0, s_src)))

        Wc = int(round((dx_css + 2 * MARGEM_CSS) * s_c))
        Hc = int(round((dy_css + 2 * MARGEM_CSS) * s_c))
        m = MARGEM_CSS * s_c
        dst = np.array([[m, m], [Wc - m, m], [Wc - m, Hc - m], [m, Hc - m]], np.float32)
        src = np.array([tl, tr, br, bl], np.float32)
        M = cv2.getPerspectiveTransform(src, dst)
        canon = cv2.warpPerspective(norm, M, (Wc, Hc), flags=cv2.INTER_LINEAR, borderValue=1.0)
        return canon, s_c

    # ------------------------------------------------------------------ grade da tabela
    @staticmethod
    def _picos(perfil, frac, juntar=3):
        """Posições (centros) onde o perfil passa de frac*max, juntando índices vizinhos."""
        if perfil.size == 0 or perfil.max() <= 0:
            return []
        idx = np.where(perfil > frac * perfil.max())[0]
        grupos, atual = [], [idx[0]] if idx.size else []
        for i in idx[1:]:
            if i - atual[-1] <= juntar:
                atual.append(i)
            else:
                grupos.append(atual)
                atual = [i]
        if atual:
            grupos.append(atual)
        return [float(np.average(g, weights=perfil[g])) for g in grupos]

    def _grade(self, canon, s, lh_css=28.0, lv_css=40.0):
        """Detecta tabelas do cartão. Retorna lista de dicts {xs, ys} ou None."""
        Hc, Wc = canon.shape
        # Contraste LOCAL (não um corte fixo): acha linhas finas mesmo em foto levemente desfocada
        g8 = cv2.GaussianBlur((canon * 255).astype(np.uint8), (0, 0), 0.8)
        bloco = int(round(14 * s)) | 1
        binary = cv2.adaptiveThreshold(g8, 255, cv2.ADAPTIVE_THRESH_GAUSSIAN_C,
                                       cv2.THRESH_BINARY_INV, bloco, 12)

        m = MARGEM_CSS * s
        pad = int(round((MARCADOR_CSS / 2 + 4) * s))
        for cx, cy in ((m, m), (Wc - m, m), (Wc - m, Hc - m), (m, Hc - m)):
            binary[max(0, int(cy - pad)):int(cy + pad), max(0, int(cx - pad)):int(cx + pad)] = 0
        b = int(round(9 * s))  # tira a moldura externa do cartão
        binary[:b, :] = 0
        binary[-b:, :] = 0
        binary[:, :b] = 0
        binary[:, -b:] = 0

        # As linhas da tabela são CONTÍNUAS por várias células; bolinha preenchida, número ou
        # rasura são curtos. Por isso exigimos segmentos longos (bem maiores que 1 bolinha).
        # O "engorde" prévio dá tolerância a fotos levemente tortas/curvas.
        lh = max(15, int(round(lh_css * s)))
        lv = max(15, int(round(lv_css * s)))
        engorda_v = cv2.dilate(binary, np.ones((5, 1), np.uint8))
        engorda_h = cv2.dilate(binary, np.ones((1, 5), np.uint8))
        hmask = cv2.morphologyEx(engorda_v, cv2.MORPH_OPEN, cv2.getStructuringElement(cv2.MORPH_RECT, (lh, 1)))
        vmask = cv2.morphologyEx(engorda_h, cv2.MORPH_OPEN, cv2.getStructuringElement(cv2.MORPH_RECT, (1, lv)))

        xs = self._picos(vmask.sum(axis=0) / 255.0, 0.35)
        if len(xs) < 3:
            return None

        # separa tabelas: o espaço ENTRE tabelas (10 px CSS) é bem menor que uma célula
        gaps = np.diff(xs)
        med = float(np.median(gaps))
        grupos, atual = [], [xs[0]]
        for x, g in zip(xs[1:], gaps):
            if g < 0.55 * med:
                grupos.append(atual)
                atual = [x]
            else:
                atual.append(x)
        grupos.append(atual)

        tabelas = []
        for gx in grupos:
            if len(gx) < 3:
                return None
            x0, x1 = int(gx[0]), int(gx[-1]) + 1
            ys = self._picos(hmask[:, x0:x1].sum(axis=1) / 255.0, 0.5)
            if len(ys) < 3:
                return None
            tabelas.append({"xs": gx, "ys": ys})
        return tabelas

    def _checar_grade(self, tabelas, s, n_esperado, k_esperado):
        """Valida a estrutura; retorna (ok, detalhes, avisos)."""
        avisos = []
        colunas = {len(t["xs"]) for t in tabelas}
        if len(colunas) != 1:
            return False, None, ["As tabelas do cartão têm números de colunas diferentes."]
        c = colunas.pop()
        k = c - 2
        if k < 2 or k > len(LETRAS):
            return False, None, [f"Número de alternativas inválido ({k})."]
        if k_esperado and k != k_esperado:
            avisos.append(f"Cartão tem {k} alternativas, prova indicava {k_esperado}; usando {k}.")

        linhas = 0
        largs, altus = [], []
        for t in tabelas:
            t["linhas"] = len(t["ys"]) - 2  # sem cabeçalho nem a linha final
            linhas += t["linhas"]
            largs += list(np.diff(t["xs"])[1:])
            altus += list(np.diff(t["ys"]))
            # passo das linhas precisa ser regular
            dy = np.diff(t["ys"])[1:]
            if len(dy) and (dy.max() > 1.35 * np.median(dy) or dy.min() < 0.65 * np.median(dy)):
                return False, None, ["Linhas do cartão irregulares (foto torta ou borrada)."]
        aspecto = float(np.median(largs) / np.median(altus)) if altus else 0
        ok = (n_esperado is None) or (linhas == n_esperado)
        det = {"tabelas": len(tabelas), "linhas": linhas, "alternativas": k, "aspecto": aspecto}
        return ok, det, avisos

    # ------------------------------------------------------------------ medidas das bolinhas
    @staticmethod
    def _disco(canon, cx, cy, r0, r1=None):
        """Escuridão média (1-brilho) no disco r0 (ou na coroa r0..r1)."""
        Hc, Wc = canon.shape
        r = int(math.ceil(r1 or r0)) + 1
        x0, x1 = max(0, int(cx) - r), min(Wc, int(cx) + r + 1)
        y0, y1 = max(0, int(cy) - r), min(Hc, int(cy) + r + 1)
        if x1 <= x0 or y1 <= y0:
            return 0.0
        yy, xx = np.ogrid[y0:y1, x0:x1]
        d2 = (xx - cx) ** 2 + (yy - cy) ** 2
        mask = d2 <= r0 ** 2 if r1 is None else (d2 >= r0 ** 2) & (d2 <= r1 ** 2)
        if not mask.any():
            return 0.0
        return float(1.0 - canon[y0:y1, x0:x1][mask].mean())

    def _medir(self, canon, s, tabelas):
        """Lista de linhas (na ordem de leitura) -> {'fills': [...], 'ring': [...]}."""
        r_out = BOLINHA_CSS / 2 * s
        linhas = []
        for t in tabelas:
            xs, ys = t["xs"], t["ys"]
            for i in range(1, len(ys) - 1):  # i=0 é o cabeçalho
                cy = (ys[i] + ys[i + 1]) / 2
                fills, rings = [], []
                for j in range(1, len(xs) - 1):  # j=0 é a coluna "Q"
                    cx = (xs[j] + xs[j + 1]) / 2
                    fills.append(self._disco(canon, cx, cy, 0.55 * r_out))
                    rings.append(self._disco(canon, cx, cy, 0.80 * r_out, 1.15 * r_out))
                linhas.append({"fills": fills, "ring": float(np.mean(rings))})
        return linhas

    def _cobertura_aneis(self, canon, s, tabelas, validos=None):
        """Fração das células com bolinha cujo centro realmente tem anel/marca impressa.
        Numa grade bem alinhada isso é ~100%; grade deslocada/errada derruba o valor."""
        r_out = BOLINHA_CSS / 2 * s
        total = com = 0
        q = 0
        for t in tabelas:
            xs, ys = t["xs"], t["ys"]
            for i in range(1, len(ys) - 1):
                cy = (ys[i] + ys[i + 1]) / 2
                n_val = validos[q] if validos and q < len(validos) and validos[q] else len(xs) - 2
                for j in range(1, min(len(xs) - 1, n_val + 1)):
                    cx = (xs[j] + xs[j + 1]) / 2
                    anel = self._disco(canon, cx, cy, 0.80 * r_out, 1.15 * r_out)
                    total += 1
                    if anel >= 0.12:
                        com += 1
                q += 1
        return com / total if total else 0.0

    def _cabecalho_em_cima(self, canon, s, tabelas):
        """True/False se o cabeçalho (sem bolinhas) está no topo; None se inconclusivo."""
        r_out = BOLINHA_CSS / 2 * s

        def anel(t, i):
            xs, ys = t["xs"], t["ys"]
            cy = (ys[i] + ys[i + 1]) / 2
            return float(np.mean([
                self._disco(canon, (xs[j] + xs[j + 1]) / 2, cy, 0.80 * r_out, 1.15 * r_out)
                for j in range(1, len(xs) - 1)
            ]))

        topo, base = [], []
        for t in tabelas:
            ys = t["ys"]
            topo.append(anel(t, 0))
            base.append(anel(t, len(ys) - 2))
        a, b = float(np.mean(topo)), float(np.mean(base))
        if abs(a - b) < 0.05:
            return None
        return a < b

    # ------------------------------------------------------------------ decisão por questão
    def _limiar(self, valores, override=None):
        if override:
            return float(override)
        v = np.sort(np.array(valores, dtype=np.float64))
        if v.size < 4:
            return self.fill_min
        # Otsu 1D
        best_t, best_var = self.fill_min, -1.0
        for i in range(1, v.size):
            w0, w1 = i / v.size, 1 - i / v.size
            m0, m1 = v[:i].mean(), v[i:].mean()
            var = w0 * w1 * (m0 - m1) ** 2
            if var > best_var:
                best_var, best_t = var, (v[i - 1] + v[i]) / 2
        return float(min(self.fill_max, max(self.fill_min, best_t)))

    def _decidir(self, linhas, validos, limiar):
        respostas, detalhes = [], []
        for q, linha in enumerate(linhas):
            fills = linha["fills"]
            n_val = validos[q] if validos and q < len(validos) and validos[q] else len(fills)
            n_val = max(1, min(n_val, len(fills)))
            vals = [(fills[c] if c < n_val else 0.0) for c in range(len(fills))]
            ordem = sorted(range(len(vals)), key=lambda c: vals[c], reverse=True)
            b1 = vals[ordem[0]]
            b2 = vals[ordem[1]] if len(ordem) > 1 else 0.0

            status, resposta, revisar = "blank", None, False
            if b1 < limiar:
                if b1 >= self.review_ratio * limiar:
                    revisar = True  # marca muito fraca
            elif b2 >= limiar and b2 >= self.multi_ratio * b1:
                status = "multiple"
            else:
                status, resposta = "marked", LETRAS[ordem[0]]
                if b2 >= self.review_ratio * limiar or b1 < self.weak_factor * limiar:
                    revisar = True  # sombra de borracha ou marca fraca

            marcadas = [LETRAS[c] for c in range(len(vals)) if vals[c] >= limiar]
            respostas.append(resposta)
            detalhes.append({
                "question": q + 1,
                "status": status,
                "answer": resposta,
                "marks": marcadas,
                "review": revisar,
                "fills": {LETRAS[c]: round(vals[c], 3) for c in range(len(vals))},
            })
        return respostas, detalhes

    # ------------------------------------------------------------------ imagem de depuração
    def _imagem_debug(self, canon, s, tabelas, detalhes):
        img = cv2.cvtColor((canon * 255).astype(np.uint8), cv2.COLOR_GRAY2BGR)
        r_out = BOLINHA_CSS / 2 * s
        q = 0
        for t in tabelas:
            xs, ys = t["xs"], t["ys"]
            for i in range(1, len(ys) - 1):
                if q >= len(detalhes):
                    break
                d = detalhes[q]
                cy = (ys[i] + ys[i + 1]) / 2
                for j in range(1, len(xs) - 1):
                    cx = (xs[j] + xs[j + 1]) / 2
                    letra = LETRAS[j - 1]
                    if d["answer"] == letra:
                        cor, esp = (255, 120, 0), 3
                    elif letra in d["marks"]:
                        cor, esp = (0, 140, 255), 3
                    else:
                        cor, esp = (0, 180, 0), 1
                    cv2.circle(img, (int(cx), int(cy)), int(r_out * 1.1), cor, esp)
                q += 1
        ok, buf = cv2.imencode(".jpg", img, [cv2.IMWRITE_JPEG_QUALITY, 80])
        return base64.b64encode(buf).decode("utf-8") if ok else None

    # ------------------------------------------------------------------ principal
    def detect(self, image_path=None, image_base64=None, gabarito=None,
               num_questions=None, num_choices=None, choices_per_question=None,
               threshold=None, return_debug_image=False):
        """
        num_questions         -> nº de questões OBJETIVAS (as que têm linha no cartão)
        num_choices           -> nº de alternativas do cartão (3 adaptada, 5 normal...)
        choices_per_question  -> lista com o nº real de alternativas de cada objetiva
        gabarito              -> lista de letras das objetivas (opcional, para nota)
        """
        t0 = time.time()
        self.debug_counter += 1
        try:
            resultado = self._detectar(image_path, image_base64, gabarito, num_questions,
                                       num_choices, choices_per_question, threshold,
                                       return_debug_image)
        except OMRError as e:
            self._log("Falha:", e)
            resultado = {"success": False, "error": str(e), "answers": []}
            resultado.update(e.extra)
        except Exception as e:  # nunca derruba o servidor
            import traceback
            traceback.print_exc()
            resultado = {"success": False, "error": f"Erro inesperado na leitura: {e}", "answers": []}

        ms = (time.time() - t0) * 1000
        with self._lock:
            st = self.performance_stats
            st["total_processed"] += 1
            st["last_time_ms"] = round(ms, 1)
            st["avg_time_ms"] = round((st["avg_time_ms"] * (st["total_processed"] - 1) + ms) / st["total_processed"], 1)
        resultado["processing_time_ms"] = round(ms, 1)
        return resultado

    def _detectar(self, image_path, image_base64, gabarito, n, k, por_questao, threshold, want_img):
        n = int(n) if n else None
        k = int(k) if k else None
        image = self._load_image(image_path, image_base64)
        self._save_debug("0_original", image)

        # limita tamanho (acelera) sem perder a resolução útil
        h, w = image.shape[:2]
        if max(h, w) > 2200:
            f = 2200.0 / max(h, w)
            image = cv2.resize(image, (int(w * f), int(h * f)), interpolation=cv2.INTER_AREA)
        if min(image.shape[:2]) < 120:
            raise OMRError("Imagem muito pequena. Aproxime o cartão da câmera.")

        gray = cv2.cvtColor(image, cv2.COLOR_BGR2GRAY)
        norm = self._normalizar(gray)

        canon0 = s = None
        achou_marcadores = False
        for marc in self._candidatos_marcadores(norm):
            achou_marcadores = True
            if marc[4] / MARCADOR_CSS < 0.8:
                continue
            c, esc = self._corrigir_perspectiva(norm, marc)
            if self._marcadores_ok(c, esc):
                canon0, s = c, esc
                break
        if canon0 is None:
            if achou_marcadores:
                raise OMRError("Os quadrados dos cantos estão pequenos demais ou mal enquadrados. "
                               "Aproxime o celular, enquadre o cartão inteiro e tire a foto de novo.",
                               markers_found=True)
            raise OMRError("Não encontrei os 4 quadrados pretos dos cantos do cartão. "
                           "Enquadre o cartão inteiro, com boa luz.", markers_found=False)
        self._save_debug("1_canon", (canon0 * 255).astype(np.uint8))

        # testa as 4 rotações; escolhe a que bate com a estrutura esperada
        rotacoes = [(0, None), (180, cv2.ROTATE_180), (90, cv2.ROTATE_90_CLOCKWISE), (270, cv2.ROTATE_90_COUNTERCLOCKWISE)]
        # Escada de tolerância: do mais rígido (evita falsas linhas) ao mais tolerante (foto
        # torta/borrada). É seguro tentar o próximo degrau porque a estrutura é sempre
        # validada contra a prova (nº de linhas e de alternativas).
        escada = ((28.0, 40.0), (20.0, 26.0), (14.0, 18.0))
        melhor = None
        for lh_css, lv_css in escada:
            for graus, flag in rotacoes:
                canon = canon0 if flag is None else cv2.rotate(canon0, flag)
                tabelas = self._grade(canon, s, lh_css, lv_css)
                if not tabelas:
                    continue
                ok, det, avisos = self._checar_grade(tabelas, s, n, k)
                if det is None:
                    continue
                if ok:
                    cob = self._cobertura_aneis(canon, s, tabelas, por_questao)
                    det["cobertura"] = round(cob, 3)
                    if cob < 0.90:   # estrutura "bate", mas as bolinhas não estão nos centros: grade errada
                        ok = False
                        avisos = avisos + [f"Grade descartada: só {cob:.0%} das bolinhas alinhadas."]
                topo = self._cabecalho_em_cima(canon, s, tabelas)
                score = (4 if ok else 0) + (2 if det["aspecto"] >= 1.0 else 0) + (2 if topo else (0 if topo is None else -3))
                if melhor is None or score > melhor["score"]:
                    melhor = {"score": score, "graus": graus, "canon": canon, "tabelas": tabelas,
                              "det": det, "avisos": avisos, "ok": ok}
                if ok and det["aspecto"] >= 1.0 and topo:
                    break  # rotação perfeita neste degrau
            if melhor is not None and melhor["ok"] and melhor["score"] >= 8:
                break      # estrutura perfeita: não precisa afrouxar mais

        if melhor is None:
            raise OMRError("Não consegui localizar a tabela do cartão. Tente novamente com a foto mais nítida.",
                           markers_found=True)
        if not melhor["ok"] and melhor["det"]["linhas"] == n:
            raise OMRError("Não consegui alinhar a leitura com as bolinhas do cartão (foto torta, borrada ou escura). "
                           "Tire a foto de novo, com o cartão inteiro e bem iluminado.",
                           markers_found=True, rows_found=melhor["det"]["linhas"], rows_expected=n)
        if not melhor["ok"]:
            raise OMRError(
                f"O cartão lido tem {melhor['det']['linhas']} questões, mas a prova tem {n} objetivas. "
                "Confira se o cartão é desta prova e se está inteiro na foto.",
                markers_found=True, rows_found=melhor["det"]["linhas"], rows_expected=n)

        canon, tabelas, det = melhor["canon"], melhor["tabelas"], melhor["det"]
        avisos = list(melhor["avisos"])
        linhas = self._medir(canon, s, tabelas)

        todos = [f for q, l in enumerate(linhas)
                 for c, f in enumerate(l["fills"])
                 if not por_questao or q >= len(por_questao) or not por_questao[q] or c < por_questao[q]]
        limiar = self._limiar(todos, threshold)
        respostas, detalhes = self._decidir(linhas, por_questao, limiar)

        total = len(respostas)
        marcadas = sum(1 for d in detalhes if d["status"] == "marked")
        brancas = sum(1 for d in detalhes if d["status"] == "blank")
        multiplas = sum(1 for d in detalhes if d["status"] == "multiple")
        revisar = sum(1 for d in detalhes if d["review"])

        if revisar == 0:
            qualidade = "excelente"
        elif revisar <= max(1, total * 0.1):
            qualidade = "boa"
        elif revisar <= total * 0.3:
            qualidade = "regular"
        else:
            qualidade = "ruim"

        res = {
            "success": True,
            "answers": respostas,
            "details": detalhes,
            "detected_answers": marcadas,
            "blank_questions": brancas,
            "nullified_questions": multiplas,   # múltiplas marcações
            "review_questions": revisar,
            "quality": {"quality": qualidade, "threshold_used": round(limiar, 3),
                        "message": ("Leitura excelente." if qualidade == "excelente" else
                                    f"{revisar} questão(ões) para o professor conferir.")},
            "structure": {"tables": det["tabelas"], "rows": det["linhas"],
                          "choices": det["alternativas"], "rotation_deg": melhor["graus"],
                          "markers_found": True},
            "warnings": avisos,
            "statistics": {
                "total_questions": total,
                "detected_answers": marcadas,
                "blank_answers": brancas,
                "nullified_answers": multiplas,
                "detection_rate": round(marcadas / total * 100, 1) if total else 0,
                "threshold_used": round(limiar, 3),
            },
        }

        if gabarito:
            acertos = sum(1 for i, a in enumerate(respostas) if a and i < len(gabarito) and a == gabarito[i])
            res["score"] = acertos
            res["nota"] = round(acertos * 10 / total, 1) if total else 0

        if want_img or self.debug:
            img64 = self._imagem_debug(canon, s, tabelas, detalhes)
            if want_img:
                res["debug_image"] = img64
            if self.debug and img64:
                self._save_debug("9_resultado", cv2.imdecode(np.frombuffer(base64.b64decode(img64), np.uint8), 1))

        self._log(f"{total} questões | {det['tabelas']} tabela(s) | {det['alternativas']} alt. | "
                  f"rot {melhor['graus']}° | limiar {limiar:.2f} | respostas {''.join(a or '-' for a in respostas)}")
        return res


# Instância global (compatível com o uso antigo: from omr_reader import omr)
omr = OMRReader()

if __name__ == "__main__":
    print("[OMR] Use o omr_server.py (POST /detect) para ler cartões.")