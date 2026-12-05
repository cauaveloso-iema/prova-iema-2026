#!/usr/bin/env python3
"""
OMR Reader Server - EducaPleno

Camada HTTP fina sobre o motor de leitura (omr_reader.py). Os dois arquivos precisam
ficar na MESMA pasta.

POST /detect  (JSON)
    image                  base64 (data URL ou puro) da foto do cartão     [obrigatório]
    questions              nº de questões OBJETIVAS (as que têm linha no cartão).
                           Discursivas NÃO entram nessa conta.
    choices                nº de alternativas do cartão (3 = adaptada, 5 = normal...)
    choices_per_question   (opcional) lista com o nº real de alternativas de cada objetiva
    gabarito               (opcional) lista de letras das objetivas -> calcula score/nota
    threshold              (opcional) força o limiar de preenchimento (0..1)
    debug_image            (opcional) true -> devolve a imagem anotada em base64

Resposta: { success, answers[], details[], ... }  - veja omr_reader.py.
    answers[i] = "A".."J"  ou  null (em branco OU múltiplas marcações)
    details[i].status      = "marked" | "blank" | "multiple"   (+ review: true/false)
"""

import argparse
import io
import os
import sys

from flask import Flask, jsonify, request

from omr_reader import OMRReader, LETRAS

# Funciona sem o flask_cors instalado (antes o servidor nem iniciava sem ele)
try:
    from flask_cors import CORS
except ImportError:  # pragma: no cover
    CORS = None

if sys.platform == "win32":
    sys.stdout = io.TextIOWrapper(sys.stdout.buffer, encoding="utf-8")
    sys.stderr = io.TextIOWrapper(sys.stderr.buffer, encoding="utf-8")

VERSION = "8.0"
MAX_UPLOAD_MB = 25

app = Flask(__name__)
app.config["MAX_CONTENT_LENGTH"] = MAX_UPLOAD_MB * 1024 * 1024

if CORS is not None:
    CORS(app)
else:
    @app.after_request
    def _cors(resp):
        resp.headers["Access-Control-Allow-Origin"] = "*"
        resp.headers["Access-Control-Allow-Headers"] = "Content-Type, Authorization"
        resp.headers["Access-Control-Allow-Methods"] = "GET, POST, OPTIONS"
        return resp

omr = OMRReader()


def _int_ou_none(valor):
    try:
        v = int(valor)
        return v if v > 0 else None
    except (TypeError, ValueError):
        return None


def _lista_ints(valor, tamanho=None):
    if not isinstance(valor, list):
        return None
    out = []
    for v in valor:
        iv = _int_ou_none(v)
        out.append(iv if iv and iv <= len(LETRAS) else 0)
    if tamanho is not None and len(out) != tamanho:
        return None
    return out


def _gabarito_letras(valor):
    """Aceita ['A','B',None,...]; ignora o que não for letra válida."""
    if not isinstance(valor, list):
        return None
    return [(str(v).strip().upper() if v and str(v).strip().upper() in LETRAS else None) for v in valor]


@app.route("/health", methods=["GET"])
def health():
    return jsonify({
        "status": "online",
        "service": "OMR Reader",
        "version": VERSION,
        "engine": "marcadores + grade da tabela",
        # campos mantidos por compatibilidade com monitoramentos antigos
        "yolo_available": False,
        "google_vision_available": False,
        "fill_min": omr.fill_min,
        "fill_max": omr.fill_max,
        "performance": omr.performance_stats,
    })


@app.route("/detect", methods=["POST", "OPTIONS"])
def detect():
    if request.method == "OPTIONS":
        return ("", 204)

    try:
        data = request.get_json(silent=True)
        if not data:
            return jsonify({"success": False, "error": "Dados não fornecidos (JSON inválido ou vazio)."}), 400

        image_base64 = data.get("image") or ""
        if not image_base64:
            return jsonify({"success": False, "error": "Nenhuma imagem fornecida."}), 400

        questions = _int_ou_none(data.get("questions"))
        choices = _int_ou_none(data.get("choices"))
        if choices and not (2 <= choices <= len(LETRAS)):
            choices = None

        por_questao = _lista_ints(data.get("choices_per_question"), questions) if questions else None
        gabarito = _gabarito_letras(data.get("gabarito"))

        threshold = None
        try:
            if data.get("threshold") not in (None, "", 0):
                t = float(data["threshold"])
                threshold = t if 0.05 <= t <= 0.95 else None
        except (TypeError, ValueError):
            threshold = None

        print(f"\n[OMR] Nova correção: {questions or '?'} objetivas | {choices or '?'} alternativas"
              f" | gabarito: {'sim' if gabarito else 'não'}")

        result = omr.detect(
            image_base64=image_base64,
            gabarito=gabarito,
            num_questions=questions,
            num_choices=choices,
            choices_per_question=por_questao,
            threshold=threshold,
            return_debug_image=bool(data.get("debug_image")),
        )

        # Falha de leitura (foto ruim, cartão de outra prova...) não é erro do servidor:
        # 200 + success:false + mensagem para o professor; o front cai no modo manual.
        return jsonify(result)

    except Exception as e:  # nunca derruba o servidor
        import traceback
        traceback.print_exc()
        return jsonify({"success": False, "error": f"Erro interno: {e}"}), 500


@app.errorhandler(413)
def _muito_grande(_e):
    return jsonify({"success": False, "error": f"Imagem muito grande (máximo {MAX_UPLOAD_MB} MB)."}), 413


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--port", type=int, default=int(os.environ.get("PORT", 5001)))
    args = parser.parse_args()

    print("=" * 60)
    print(f"[OMR] Servidor v{VERSION} na porta {args.port}")
    print("[OMR] Leitura por marcadores + grade da tabela (sem YOLO/Vision)")
    print("[OMR] Suporta 1-3 colunas, 3 a 10 alternativas, rotação 0/90/180/270")
    print(f"[OMR] Debug em disco: {'SIM' if omr.debug else 'não (use OMR_DEBUG=1)'}")
    print("=" * 60)
    print("[OMR] Pronto para receber requisicoes", flush=True)
    app.run(host="0.0.0.0", port=args.port, debug=False, threaded=True)