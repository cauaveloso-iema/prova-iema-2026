// frontend/js/admin-simples/usuarios-form.js (extraído de admin-simples.js)
// Métodos da classe AdminSimples. São acoplados à classe pelo admin-simples.js,
// por isso este arquivo precisa ser carregado ANTES dele.
'use strict';

window.__adminSimplesMixins = window.__adminSimplesMixins || {};
window.__adminSimplesMixins['usuarios-form'] = {
    gerarSenha() {
        const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789!@#$%';
        let senha = '';
        for (let i = 0; i < 10; i++) senha += chars.charAt(Math.floor(Math.random() * chars.length));
        return senha;
    },

    gerarNovaSenha() {
        const input = document.getElementById('senhaUsuario');
        if (input) input.value = this.gerarSenha();
    },

    async visualizarQRCodeUsuario(usuarioId) {
        try {
            console.log('📱 Buscando QR Code:', usuarioId);
            this.showToast('🔄 Carregando QR Code...', 'info');
            const token = localStorage.getItem('auth_token');

            const response = await fetch(`/api/admin/usuarios/${usuarioId}`, {
                headers: { 'Authorization': `Bearer ${token}` }
            });
            const data = await response.json();
            if (!data.success) throw new Error(data.error || 'Erro ao carregar usuário');

            const usuario = data.user;
            let qrCodeDataUrl = usuario.qrCodeUsuario || null;
            let qrCodeGeradoEm = usuario.qrCodeUsuarioGeradoEm || null;

            if (!qrCodeDataUrl) {
                try {
                    const p = await fetch('/api/perfil/me', { headers: { 'Authorization': `Bearer ${token}` } });
                    const pd = await p.json();
                    if (pd.success && pd.perfil && pd.perfil.qrCodeUsuario) {
                        qrCodeDataUrl = pd.perfil.qrCodeUsuario;
                        qrCodeGeradoEm = pd.perfil.qrCodeUsuarioGeradoEm;
                    }
                } catch (e) { console.log('⚠️ Rota alternativa falhou:', e.message); }
            }

            let qrCodeHtml = '';
            if (qrCodeDataUrl) {
                qrCodeHtml = `
                    <div style="text-align:center;padding:20px;">
                        <img src="${qrCodeDataUrl}" alt="QR Code"
                            style="width:200px;height:200px;margin:0 auto;border:3px solid #e5e7eb;
                                   border-radius:16px;padding:15px;background:white;
                                   box-shadow:0 4px 12px rgba(0,0,0,0.1);">
                        <div style="margin-top:15px;">
                            <p style="font-size:0.85rem;color:#10b981;">
                                <i class="fas fa-check-circle"></i> QR Code ${qrCodeGeradoEm ? `gerado em ${new Date(qrCodeGeradoEm).toLocaleDateString('pt-BR')}` : 'disponível'}
                            </p>
                            <p style="font-size:0.8rem;color:#6b7280;">
                                <i class="fas fa-user"></i> <strong>${usuario.nome}</strong>
                            </p>
                            <p style="font-size:0.75rem;color:#8b5cf6;">
                                <i class="fas fa-arrow-right"></i> <strong>Destino:</strong> ${this.getDestinoLabel(usuario.role)}
                            </p>
                        </div>
                    </div>`;
            } else {
                qrCodeHtml = `
                    <div style="text-align:center;padding:40px;">
                        <i class="fas fa-qrcode" style="font-size:64px;color:#d1d5db;margin-bottom:15px;"></i>
                        <h3 style="color:#6b7280;">QR Code não disponível</h3>
                        <p style="color:#9ca3af;">O usuário ainda não possui um QR Code gerado.</p>
                    </div>`;
            }

            const modalBody = document.getElementById('modalBody');
            if (!modalBody) return;

            modalBody.innerHTML = `
                <div style="padding:20px;max-height:70vh;overflow-y:auto;">
                    <div style="text-align:center;margin-bottom:20px;">
                        <div style="width:80px;height:80px;background:linear-gradient(135deg,#8b5cf6,#7c3aed);
                            border-radius:50%;display:flex;align-items:center;justify-content:center;
                            margin:0 auto 15px;">
                            <i class="fas fa-qrcode" style="font-size:36px;color:white;"></i>
                        </div>
                        <h2 style="margin:0;color:#1f2937;">QR Code de Identificação</h2>
                        <p style="color:#6b7280;margin:5px 0;">
                            <strong>${usuario.nome}</strong> • ${usuario.email}
                        </p>
                    </div>

                    <div style="background:#f8fafc;border-radius:12px;padding:15px;margin-bottom:20px;">
                        <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;">
                            <div>
                                <div style="font-size:0.7rem;color:#64748b;">Perfil</div>
                                <div style="font-weight:600;">${this.getRoleLabel(usuario.role)}</div>
                            </div>
                            <div>
                                <div style="font-size:0.7rem;color:#64748b;">Matrícula</div>
                                <div style="font-weight:600;">${usuario.matricula || 'Não informada'}</div>
                            </div>
                            <div>
                                <div style="font-size:0.7rem;color:#64748b;">Status</div>
                                <div><span class="status-badge ${usuario.ativo ? 'active' : 'inactive'}">${usuario.ativo ? 'Ativo' : 'Inativo'}</span></div>
                            </div>
                            <div>
                                <div style="font-size:0.7rem;color:#64748b;">Destino</div>
                                <div style="font-weight:600;color:#8b5cf6;">${this.getDestinoLabel(usuario.role)}</div>
                            </div>
                        </div>
                    </div>

                    ${qrCodeHtml}

                    <div style="display:flex;gap:10px;margin-top:20px;">
                        ${qrCodeDataUrl ? `
                            <button onclick="adminSimples.baixarQRCodeImagem('${qrCodeDataUrl}', '${usuario.nome}')"
                                style="flex:1;padding:12px;background:#8b5cf6;color:white;border:none;
                                       border-radius:8px;cursor:pointer;">
                                <i class="fas fa-download"></i> Baixar QR Code
                            </button>` : ''}
                        <button onclick="adminSimples.fecharModal()"
                            style="flex:1;padding:12px;background:#6b7280;color:white;border:none;
                                   border-radius:8px;cursor:pointer;">
                            Fechar
                        </button>
                    </div>
                </div>`;

            this.abrirModal(
                '<i class="fas fa-qrcode" style="color:#8b5cf6;"></i> QR Code do Usuário',
                modalBody.innerHTML,
                false
            );
        } catch (error) {
            console.error('❌ Erro:', error);
            this.showToast('❌ ' + error.message, 'error');
        }
    },

    baixarQRCodeImagem(qrCodeDataUrl, nomeUsuario) {
        try {
            const link = document.createElement('a');
            const nomeArquivo = `qrcode-${nomeUsuario.replace(/\s/g, '-')}-${Date.now()}.png`;
            link.download = nomeArquivo;
            link.href = qrCodeDataUrl;
            link.click();
            this.showToast(`✅ QR Code baixado!`, 'success');
        } catch (error) {
            console.error('❌ Erro:', error);
            this.showToast('❌ Erro ao baixar QR Code', 'error');
        }
    },

    async resetarSenha(id) {
        const usuario = this.usuarios.find(u => u._id === id);
        if (!usuario) return;
        if (usuario.role === 'super_admin') {
            this.showToast('❌ Não é possível resetar Super Admins', 'error');
            return;
        }

        const novaSenha = Math.random().toString(36).slice(-8);

        const confirmar = await this.confirmar(
            '🔑 Resetar Senha',
            `Resetar senha de <strong>${usuario.nome}</strong>?<br><br>Nova senha: <code>${novaSenha}</code>`,
            'Sim, resetar', 'Cancelar'
        );
        if (!confirmar) return;

        try {
            this.showToast('Processando...', 'info');
            const response = await fetch(`/api/admin/usuarios/${id}/reset-password`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${localStorage.getItem('auth_token')}`
                },
                body: JSON.stringify({ novaSenha })
            });
            const data = await response.json();
            if (data.success) {
                this.showToast(`✅ Nova senha: ${novaSenha}`, 'success');
            } else {
                throw new Error(data.error || 'Erro ao resetar senha');
            }
        } catch (error) {
            this.showToast('❌ ' + error.message, 'error');
        }
    },

    // ============ ABRIR MODAL USUÁRIO (CURSOS + EIXOS + FOTO) ============
    async abrirModalUsuario(usuarioId = null) {
        // 🔥 Reset de estado de foto
        this._fotoParaUpload = null;
        this._removerFoto = false;

        let usuario = null;

        if (usuarioId) {
            try {
                const token = localStorage.getItem('auth_token');
                const response = await fetch(`/api/admin/usuarios/${usuarioId}`, {
                    headers: { 'Authorization': `Bearer ${token}` }
                });
                const data = await response.json();
                if (data.success) {
                    usuario = data.user;
                } else {
                    throw new Error(data.error || 'Erro ao carregar usuário');
                }
            } catch (error) {
                this.showToast('❌ Erro ao carregar dados do usuário', 'error');
                return;
            }
        }

        // Buscar cursos do banco
        let cursosDoBanco = [];
        try {
            const token = localStorage.getItem('auth_token');
            const response = await fetch('/api/admin/cursos', {
                headers: { 'Authorization': `Bearer ${token}` }
            });
            const data = await response.json();
            if (data.success && data.cursos) cursosDoBanco = data.cursos;
        } catch (error) {
            console.error('❌ Erro ao buscar cursos:', error);
        }

        // Buscar eixos do banco
        let eixosDoBanco = [];
        try {
            const token = localStorage.getItem('auth_token');
            const response = await fetch('/api/admin/eixos', {
                headers: { 'Authorization': `Bearer ${token}` }
            });
            const data = await response.json();
            if (data.success && data.eixos) eixosDoBanco = data.eixos;
        } catch (error) {
            console.error('❌ Erro ao buscar eixos:', error);
        }

        if (eixosDoBanco.length === 0) {
            eixosDoBanco = [
                { nome: 'natureza', label: '🌿 Ciências da Natureza', icone: 'fa-leaf', cor: '#10b981' },
                { nome: 'humanas', label: '📜 Ciências Humanas', icone: 'fa-book', cor: '#8b5cf6' },
                { nome: 'linguagens', label: '📚 Linguagens', icone: 'fa-language', cor: '#f59e0b' },
                { nome: 'desenvolvimento', label: '💻 Desenvolvimento de Sistemas', icone: 'fa-code', cor: '#3b82f6' },
                { nome: 'gestao', label: '📊 Gestão e Negócios', icone: 'fa-chart-line', cor: '#ec4899' },
                { nome: 'turismo', label: '✈️ Turismo e Hospitalidade', icone: 'fa-plane', cor: '#06b6d4' },
                { nome: 'ambiente', label: '🌱 Meio Ambiente', icone: 'fa-seedling', cor: '#10b981' }
            ];
        }

        const nome = usuario?.nome || '';
        const email = usuario?.email || '';
        const role = usuario?.role || 'aluno';
        const ativo = usuario?.ativo !== false;
        const id = usuario?._id || usuario?.id || '';
        const cpf = usuario?.cpf || '';
        const telefone = usuario?.telefone || '';
        const matricula = usuario?.matricula || '';
        const cursoSelecionado = usuario?.curso || '';
        const turma = usuario?.turma || '';
        const eixo = usuario?.eixo || '';
        const departamento = usuario?.departamento || '';
        const titulacao = usuario?.titulacao || '';
        const precisaAcessibilidade = usuario?.precisaAcessibilidade || false;
        const condicaoAcessibilidade = usuario?.condicaoAcessibilidade || '';
        const atribuicoes = usuario?.atribuicoes || '';
        const perfilAlimentar = usuario?.perfilAlimentar || 'nao_informado';
        const refeicoesQueParticipa = usuario?.refeicoesParticipa || [];

        // 🔥 FOTO
        const fotoAtual = usuario?.fotoPerfil || null;

        const escapeStr = (str) => String(str || '').replace(/"/g, '&quot;').replace(/'/g, '&#039;');

        const gerarOpcoesCursos = () => {
            if (!cursosDoBanco || cursosDoBanco.length === 0) {
                return '<option value="">Nenhum curso disponível</option>';
            }
            let options = '<option value="">Selecione um curso...</option>';
            const cursosOrdenados = [...cursosDoBanco].sort((a, b) => a.nome.localeCompare(b.nome));
            cursosOrdenados.forEach(curso => {
                if (curso.ativo === false) return;
                const selected = cursoSelecionado === curso.nome ? 'selected' : '';
                options += `<option value="${escapeStr(curso.nome)}" ${selected}>${curso.nome}</option>`;
            });
            return options;
        };

        const gerarOpcoesEixos = () => {
            if (!eixosDoBanco || eixosDoBanco.length === 0) {
                return '<option value="">Nenhum eixo cadastrado</option>';
            }
            let options = '<option value="">Selecione um eixo...</option>';
            const eixosOrdenados = [...eixosDoBanco].sort((a, b) =>
                (a.label || a.nome).localeCompare(b.label || b.nome)
            );
            eixosOrdenados.forEach(item => {
                if (item.ativo === false) return;
                const valor = item.nome;
                const label = item.label || item.nome;
                const icone = item.icone ? `<i class="fas ${item.icone}"></i> ` : '';
                const selected = eixo === valor ? 'selected' : '';
                options += `<option value="${escapeStr(valor)}" ${selected}>${icone}${label}</option>`;
            });
            return options;
        };

        const modalBody = document.getElementById('modalBody');

        modalBody.innerHTML = `
            <form id="userForm" style="padding: 20px;">
                <!-- 🔥 FOTO DE PERFIL (vindo do admin.js) -->
                <div class="form-group" style="text-align: center; margin-bottom: 20px;">
                    <label style="display: block; margin-bottom: 10px; font-weight: 600;">
                        <i class="fas fa-camera"></i> Foto de Perfil
                    </label>
                    <div style="display: flex; flex-direction: column; align-items: center; gap: 10px;">
                        <div id="fotoPreviewContainer" style="width: 110px; height: 110px;">
                            ${fotoAtual ? `
                                <img id="fotoPreview" src="${fotoAtual}" alt="Foto atual"
                                    style="width: 110px; height: 110px; border-radius: 50%; object-fit: cover; border: 3px solid #1e3a8a; box-shadow: 0 4px 12px rgba(0,0,0,0.1);">
                            ` : `
                                <div id="fotoPreview" style="width: 110px; height: 110px; border-radius: 50%; background: #e5e7eb; display: flex; align-items: center; justify-content: center; border: 3px dashed #9ca3af; color: #6b7280;">
                                    <i class="fas fa-user" style="font-size: 40px;"></i>
                                </div>
                            `}
                        </div>
                        <input type="file" id="userFotoInput" accept="image/png,image/jpeg,image/jpg,image/webp" style="display: none;">
                        <div style="display: flex; gap: 8px;">
                            <button type="button"
                                    onclick="document.getElementById('userFotoInput').click()"
                                    style="padding: 6px 14px; border-radius: 8px; border: 1px solid #d1d5db; background: white; cursor: pointer; font-size: 13px;">
                                <i class="fas fa-upload"></i> ${fotoAtual ? 'Trocar foto' : 'Escolher foto'}
                            </button>
                            ${fotoAtual ? `
                                <button type="button" id="btnRemoverFoto"
                                        style="padding: 6px 14px; border-radius: 8px; border: 1px solid #fca5a5; background: #fef2f2; color: #dc2626; cursor: pointer; font-size: 13px;">
                                    <i class="fas fa-trash"></i> Remover
                                </button>
                            ` : ''}
                        </div>
                        <small style="color: #6b7280; font-size: 11px;">JPG, PNG ou WEBP · Máx. 5MB</small>
                    </div>
                </div>

                <div class="form-group">
                    <label><i class="fas fa-user"></i> Nome Completo</label>
                    <input type="text" id="userNome" class="form-control" value="${escapeStr(nome)}" required>
                </div>

                <div class="form-group">
                    <label><i class="fas fa-envelope"></i> Email</label>
                    <input type="email" id="userEmail" class="form-control" value="${escapeStr(email)}" required>
                </div>

                <div class="form-row">
                    <div class="form-group">
                        <label><i class="fas fa-user-tag"></i> Perfil</label>
                        <select id="userRole" class="form-control" onchange="adminSimples.toggleCamposRole()">
                            <option value="aluno" ${role === 'aluno' ? 'selected' : ''}>Aluno</option>
                            <option value="professor" ${role === 'professor' ? 'selected' : ''}>Professor</option>
                            <option value="admin" ${role === 'admin' ? 'selected' : ''}>Admin</option>
                            <option value="super_admin" ${role === 'super_admin' ? 'selected' : ''}>Super Admin</option>
                            <option value="setor_pedagogico" ${role === 'setor_pedagogico' ? 'selected' : ''}>Setor Pedagógico</option>
                            <option value="coordenacao_patio" ${role === 'coordenacao_patio' ? 'selected' : ''}>Coordenação de Pátio</option>
                            <option value="cozinha" ${role === 'cozinha' ? 'selected' : ''}>Cozinha</option>
                            <option value="gestao_geral" ${role === 'gestao_geral' ? 'selected' : ''}>Gestão Geral</option>
                            <option value="enfermaria" ${role === 'enfermaria' ? 'selected' : ''}>Enfermaria</option>
                            <option value="supervisao" ${role === 'supervisao' ? 'selected' : ''}>Supervisão</option>
                            <option value="psicologia" ${role === 'psicologia' ? 'selected' : ''}>Psicologia</option>
                            <option value="assistente-social" ${role === 'assistente-social' ? 'selected' : ''}>Assistente Social</option>
                            <option value="protagonismo" ${role === 'protagonismo' ? 'selected' : ''}>Protagonismo</option>
                            <option value="biblioteca" ${role === 'biblioteca' ? 'selected' : ''}>Biblioteca</option>
                            <option value="secretaria" ${role === 'secretaria' ? 'selected' : ''}>Secretaria</option>
                            <option value="gestao-adm" ${role === 'gestao-adm' ? 'selected' : ''}>Gestão ADM</option>
                            <option value="recepcao" ${role === 'recepcao' ? 'selected' : ''}>Recepção</option>
                        </select>
                    </div>

                    <div class="form-group">
                        <label><i class="fas fa-circle"></i> Status</label>
                        <select id="userStatus" class="form-control">
                            <option value="true" ${ativo ? 'selected' : ''}>Ativo</option>
                            <option value="false" ${!ativo ? 'selected' : ''}>Inativo</option>
                        </select>
                    </div>
                </div>

                <div class="form-row">
                    <div class="form-group">
                        <label><i class="fas fa-id-card"></i> CPF</label>
                        <input type="text" id="userCPF" class="form-control" value="${cpf}" oninput="formatarCPF(this)" maxlength="14" required>
                    </div>
                    <div class="form-group">
                        <label><i class="fas fa-phone"></i> Telefone</label>
                        <input type="text" id="userTelefone" class="form-control" value="${telefone}" oninput="formatarTelefone(this)" maxlength="15" required>
                    </div>
                </div>

                <div class="form-group">
                    <label><i class="fas fa-hashtag"></i> Matrícula</label>
                    <input type="text" id="userMatricula" class="form-control" value="${escapeStr(matricula)}" maxlength="6" placeholder="6 dígitos">
                </div>

                <!-- ALUNO -->
                <div id="alunoFields" class="role-specific" style="${role === 'aluno' ? 'display: block;' : 'display: none;'}">
                    <div class="form-row">
                        <div class="form-group">
                            <label><i class="fas fa-graduation-cap"></i> Curso</label>
                            <select id="userCurso" class="form-control">
                                ${gerarOpcoesCursos()}
                            </select>
                            ${cursosDoBanco.length === 0 ? '<small style="color: #ef4444;">⚠️ Nenhum curso encontrado no banco. Contate o administrador.</small>' : ''}
                        </div>
                        <div class="form-group">
                            <label><i class="fas fa-users"></i> Turma</label>
                            <input type="text" id="userTurma" class="form-control" value="${escapeStr(turma)}" placeholder="Ex: 101, 102">
                        </div>
                    </div>

                    <div style="margin-top: 15px; padding: 15px; background: #f8fafc; border-radius: 12px; border: 1px solid #e2e8f0;">
                        <h4 style="margin: 0 0 10px 0; font-size: 0.9rem; color: #334155;">
                            <i class="fas fa-utensils"></i> Preferências Alimentares
                        </h4>
                        <div class="form-group">
                            <label>Participa das refeições?</label>
                            <select id="userPerfilAlimentar" class="form-control">
                                <option value="sempre" ${perfilAlimentar === 'sempre' ? 'selected' : ''}>✅ Sim, sempre participo</option>
                                <option value="as_vezes" ${perfilAlimentar === 'as_vezes' ? 'selected' : ''}>⚠️ Participo às vezes</option>
                                <option value="nunca" ${perfilAlimentar === 'nunca' ? 'selected' : ''}>❌ Não, nunca participo</option>
                                <option value="nao_informado" ${perfilAlimentar === 'nao_informado' ? 'selected' : ''}>❓ Prefiro não informar</option>
                            </select>
                        </div>

                        <div id="refeicoesDiv" style="${perfilAlimentar === 'sempre' || perfilAlimentar === 'as_vezes' ? 'display: block;' : 'display: none;'}">
                            <label>Quais refeições participa?</label>
                            <div style="display: flex; gap: 15px; margin-top: 8px;">
                                <label>
                                    <input type="checkbox" value="manha" ${refeicoesQueParticipa.includes('manha') ? 'checked' : ''}> ☀️ Manhã (8h-10h)
                                </label>
                                <label>
                                    <input type="checkbox" value="almoco" ${refeicoesQueParticipa.includes('almoco') ? 'checked' : ''}> 🍽️ Almoço (11h-13h)
                                </label>
                                <label>
                                    <input type="checkbox" value="tarde" ${refeicoesQueParticipa.includes('tarde') ? 'checked' : ''}> 🌙 Tarde (14h-16h)
                                </label>
                            </div>
                        </div>
                    </div>

                    <div class="checkbox-group" style="margin: 10px 0;">
                        <input type="checkbox" id="userAcessibilidade" ${precisaAcessibilidade ? 'checked' : ''}>
                        <label for="userAcessibilidade"><i class="fas fa-wheelchair"></i> Necessita de acessibilidade</label>
                    </div>

                    <div id="campoDescricaoAcessibilidade" style="display: ${precisaAcessibilidade ? 'block' : 'none'}; margin: 12px 0 0 0; background: #f5f3ff; border: 1px solid #ddd6fe; border-radius: 10px; padding: 15px;">
                        <label for="userCondicaoAcessibilidade" style="font-weight: 600; font-size: 13px; color: #5b21b6; display: block; margin-bottom: 8px;">
                            <i class="fas fa-pen"></i> Descreva a acessibilidade
                        </label>
                        <textarea id="userCondicaoAcessibilidade"
                                rows="3"
                                maxlength="500"
                                placeholder="Ex: Baixa visão, intérprete de Libras, cadeirante, TDAH, autismo, dislexia..."
                                style="width: 100%; padding: 10px 12px; border: 1px solid #c4b5fd; border-radius: 8px; font-size: 14px; resize: vertical; font-family: inherit; box-sizing: border-box;">${escapeStr(condicaoAcessibilidade)}</textarea>
                        <small style="color: #7c3aed; font-size: 11px; display: block; margin-top: 6px;">
                            <i class="fas fa-info-circle"></i> Esta informação ajuda professores e equipe pedagógica a adaptar atividades.
                        </small>
                    </div>
                </div>

                <!-- PROFESSOR -->
                <div id="professorFields" class="role-specific" style="${role === 'professor' ? 'display: block;' : 'display: none;'}">
                    <div class="form-row">
                        <div class="form-group">
                            <label><i class="fas fa-sitemap"></i> Eixo</label>
                            <select id="userEixo" class="form-control">
                                ${gerarOpcoesEixos()}
                            </select>
                            ${eixosDoBanco.length === 0 ? `
                                <small style="color: #ef4444; font-size: 11px;">
                                    <i class="fas fa-exclamation-triangle"></i> Nenhum eixo cadastrado.
                                    <a href="#" onclick="adminSimples.fecharModal(); adminSimples.mudarAba('eixos'); return false;" style="color: #3b82f6;">
                                        Cadastrar eixos
                                    </a>
                                </small>
                            ` : ''}
                        </div>
                        <div class="form-group">
                            <label><i class="fas fa-building"></i> Departamento</label>
                            <input type="text" id="userDepartamento" class="form-control" value="${escapeStr(departamento)}">
                        </div>
                    </div>
                    <div class="form-group">
                        <label><i class="fas fa-award"></i> Titulação</label>
                        <input type="text" id="userTitulacao" class="form-control" value="${escapeStr(titulacao)}">
                    </div>
                </div>

                <!-- SETOR PEDAGÓGICO -->
                <div id="setorPedagogicoFields" class="role-specific" style="${role === 'setor_pedagogico' ? 'display: block;' : 'display: none;'}">
                    <div class="form-row">
                        <div class="form-group">
                            <label><i class="fas fa-building"></i> Departamento</label>
                            <input type="text" id="userDepartamento" class="form-control" value="${escapeStr(departamento)}">
                        </div>
                        <div class="form-group">
                            <label><i class="fas fa-id-card"></i> Matrícula</label>
                            <input type="text" id="userMatricula" class="form-control" value="${escapeStr(matricula)}" maxlength="6" placeholder="6 dígitos">
                        </div>
                    </div>
                    <div class="form-group">
                        <label><i class="fas fa-tasks"></i> Atribuições</label>
                        <textarea id="userAtribuicoes" class="form-control" rows="2" placeholder="Ex: Acompanhamento AEE, Sala de Recursos...">${escapeStr(atribuicoes)}</textarea>
                    </div>
                </div>

                <!-- GESTÃO GERAL -->
                <div id="gestaoGeralFields" class="role-specific" style="${role === 'gestao_geral' ? 'display: block;' : 'display: none;'}">
                    <div class="form-group">
                        <label><i class="fas fa-building"></i> Departamento</label>
                        <input type="text" id="departamentoUsuario" class="form-control" value="${escapeStr(usuario?.departamento || '')}">
                    </div>
                    <div class="form-group">
                        <label><i class="fas fa-id-card"></i> Matrícula</label>
                        <input type="text" id="matriculaUsuario" class="form-control" value="${escapeStr(usuario?.matricula || '')}" maxlength="6" placeholder="6 dígitos">
                    </div>
                    <div class="info-card" style="background: #e0f2fe; margin-top: 10px;">
                        <i class="fas fa-info-circle"></i>
                        <span>A Gestão Geral controla o rodízio de refeições por turma.</span>
                    </div>
                </div>

                <!-- SUPERVISÃO -->
                <div id="supervisaoFields" class="role-specific" style="${role === 'supervisao' ? 'display: block;' : 'display: none;'}">
                    <div class="form-row">
                        <div class="form-group">
                            <label><i class="fas fa-building"></i> Departamento</label>
                            <input type="text" id="userDepartamento" class="form-control" value="${escapeStr(departamento)}">
                        </div>
                        <div class="form-group">
                            <label><i class="fas fa-id-card"></i> Matrícula</label>
                            <input type="text" id="userMatricula" class="form-control" value="${escapeStr(matricula)}" maxlength="6" placeholder="6 dígitos">
                        </div>
                    </div>
                    <div class="info-card" style="background: #e0f2fe; margin-top: 10px;">
                        <i class="fas fa-info-circle"></i>
                        <span>Supervisão gerencia ocorrências, advertências, suspensões e encaminhamentos de alunos.</span>
                    </div>
                </div>

                <!-- PSICOLOGIA -->
                <div id="psicologiaFields" class="role-specific" style="${role === 'psicologia' ? 'display: block;' : 'display: none;'}">
                    <div class="form-row">
                        <div class="form-group">
                            <label><i class="fas fa-building"></i> Departamento</label>
                            <input type="text" id="userDepartamento" class="form-control" value="${escapeStr(departamento)}">
                        </div>
                        <div class="form-group">
                            <label><i class="fas fa-id-card"></i> Matrícula</label>
                            <input type="text" id="userMatricula" class="form-control" value="${escapeStr(matricula)}" maxlength="6" placeholder="6 dígitos">
                        </div>
                    </div>
                    <div class="form-group">
                        <label><i class="fas fa-brain"></i> Especialidade</label>
                        <input type="text" id="userEspecialidade" class="form-control"
                            value="${escapeStr(usuario?.especialidade || '')}"
                            placeholder="Ex: Psicologia Clínica, Psicopedagogia...">
                    </div>
                    <div class="form-group">
                        <label><i class="fas fa-id-badge"></i> CRP</label>
                        <input type="text" id="userCrp" class="form-control"
                            value="${escapeStr(usuario?.crp || '')}"
                            placeholder="Ex: CRP 06/123456">
                    </div>
                    <div class="info-card" style="background: #ccfbf1; margin-top: 10px;">
                        <i class="fas fa-info-circle"></i>
                        <span>Psicologia gerencia escutas, manejo de crises emocionais e ações socioemocionais.</span>
                    </div>
                </div>

                <!-- ASSISTENTE SOCIAL -->
                <div id="assistenteSocialFields" class="role-specific" style="${role === 'assistente-social' ? 'display: block;' : 'display: none;'}">
                    <div class="form-row">
                        <div class="form-group">
                            <label><i class="fas fa-building"></i> Departamento</label>
                            <input type="text" id="userDepartamento" class="form-control" value="${escapeStr(departamento)}">
                        </div>
                        <div class="form-group">
                            <label><i class="fas fa-id-card"></i> Matrícula</label>
                            <input type="text" id="userMatricula" class="form-control" value="${escapeStr(matricula)}" maxlength="6" placeholder="6 dígitos">
                        </div>
                    </div>
                    <div class="form-group">
                        <label><i class="fas fa-id-badge"></i> CRESS</label>
                        <input type="text" id="userCress" class="form-control"
                            value="${escapeStr(usuario?.cress || '')}"
                            placeholder="Ex: CRESS 12345">
                    </div>
                    <div class="info-card" style="background: #ede9fe; margin-top: 10px;">
                        <i class="fas fa-info-circle"></i>
                        <span>Assistente Social gerencia evasão escolar, vulnerabilidades e encaminhamentos.</span>
                    </div>
                </div>

                <!-- PROTAGONISMO -->
                <div id="protagonismoFields" class="role-specific" style="${role === 'protagonismo' ? 'display: block;' : 'display: none;'}">
                    <div class="form-row">
                        <div class="form-group">
                            <label><i class="fas fa-building"></i> Departamento</label>
                            <input type="text" id="userDepartamento" class="form-control" value="${escapeStr(departamento)}">
                        </div>
                        <div class="form-group">
                            <label><i class="fas fa-id-card"></i> Matrícula</label>
                            <input type="text" id="userMatricula" class="form-control" value="${escapeStr(matricula)}" maxlength="6" placeholder="6 dígitos">
                        </div>
                    </div>
                    <div class="info-card" style="background: #ffedd5; margin-top: 10px;">
                        <i class="fas fa-info-circle"></i>
                        <span>Protagonismo gerencia clubes, tutoria, candidatos e eleições de líderes.</span>
                    </div>
                </div>

                <!-- BIBLIOTECA -->
                <div id="bibliotecaFields" class="role-specific" style="${role === 'biblioteca' ? 'display: block;' : 'display: none;'}">
                    <div class="form-row">
                        <div class="form-group">
                            <label><i class="fas fa-building"></i> Departamento</label>
                            <input type="text" id="userDepartamento" class="form-control" value="${escapeStr(departamento)}">
                        </div>
                        <div class="form-group">
                            <label><i class="fas fa-id-card"></i> Matrícula</label>
                            <input type="text" id="userMatricula" class="form-control" value="${escapeStr(matricula)}" maxlength="6" placeholder="6 dígitos">
                        </div>
                    </div>
                    <div class="info-card" style="background: #e0f2fe; margin-top: 10px;">
                        <i class="fas fa-info-circle"></i>
                        <span>Biblioteca gerencia registros de frequência, atividades e empréstimos de livros.</span>
                    </div>
                </div>

                <!-- SECRETARIA -->
                <div id="secretariaFields" class="role-specific" style="${role === 'secretaria' ? 'display: block;' : 'display: none;'}">
                    <div class="form-group">
                        <label><i class="fas fa-building"></i> Departamento</label>
                        <input type="text" id="userDepartamento" class="form-control" value="${escapeStr(departamento)}">
                    </div>
                    <div class="form-group">
                        <label><i class="fas fa-id-card"></i> Matrícula</label>
                        <input type="text" id="userMatricula" class="form-control" value="${escapeStr(matricula)}" maxlength="6" placeholder="6 dígitos">
                    </div>
                    <div class="info-card" style="background: #d1fae5; margin-top: 10px;">
                        <i class="fas fa-info-circle"></i>
                        <span>Secretaria consulta as justificativas de falta cadastradas pela Gestão Geral.</span>
                    </div>
                </div>

                <!-- RECEPÇÃO -->
                <div id="recepcaoFields" class="role-specific" style="${role === 'recepcao' ? 'display: block;' : 'display: none;'}">
                    <div class="form-row">
                        <div class="form-group">
                            <label><i class="fas fa-building"></i> Departamento</label>
                            <input type="text" id="userDepartamento" class="form-control" value="${escapeStr(departamento)}">
                        </div>
                        <div class="form-group">
                            <label><i class="fas fa-id-card"></i> Matrícula</label>
                            <input type="text" id="userMatricula" class="form-control" value="${escapeStr(matricula)}" maxlength="6" placeholder="6 dígitos">
                        </div>
                    </div>
                    <div class="info-card" style="background: #cffafe; margin-top: 10px;">
                        <i class="fas fa-info-circle"></i>
                        <span>A Recepção verifica/busca as autorizações de alunos por QR Code ou manualmente, com filtro por data.</span>
                    </div>
                </div>

                <!-- GESTÃO ADM -->
                <div id="gestaoAdmFields" class="role-specific" style="${role === 'gestao-adm' ? 'display: block;' : 'display: none;'}">
                    <div class="form-row">
                        <div class="form-group">
                            <label><i class="fas fa-building"></i> Departamento</label>
                            <input type="text" id="userDepartamento" class="form-control" value="${escapeStr(departamento)}">
                        </div>
                        <div class="form-group">
                            <label><i class="fas fa-id-card"></i> Matrícula</label>
                            <input type="text" id="userMatricula" class="form-control" value="${escapeStr(matricula)}" maxlength="6" placeholder="6 dígitos">
                        </div>
                    </div>
                    <div class="info-card" style="background: #e0e7ff; margin-top: 10px;">
                        <i class="fas fa-info-circle"></i>
                        <span>Gestão ADM gerencia funcionalidades administrativas específicas.</span>
                    </div>
                </div>

                <!-- COORDENAÇÃO DE PÁTIO -->
                <div id="coordenacaoPatioFields" class="role-specific" style="${role === 'coordenacao_patio' ? 'display: block;' : 'display: none;'}">
                    <div class="form-group">
                        <label><i class="fas fa-building"></i> Departamento</label>
                        <input type="text" id="userDepartamento" class="form-control" value="${escapeStr(departamento)}">
                    </div>
                    <div class="form-group">
                        <label><i class="fas fa-id-card"></i> Matrícula</label>
                        <input type="text" id="userMatricula" class="form-control" value="${escapeStr(matricula)}" maxlength="6" placeholder="6 dígitos">
                    </div>
                </div>

                <!-- ENFERMARIA -->
                <div id="enfermariaFields" class="role-specific" style="${role === 'enfermaria' ? 'display: block;' : 'display: none;'}">
                    <div class="form-row">
                        <div class="form-group">
                            <label><i class="fas fa-building"></i> Departamento</label>
                            <input type="text" id="userDepartamento" class="form-control" value="${escapeStr(departamento)}">
                        </div>
                        <div class="form-group">
                            <label><i class="fas fa-id-card"></i> Matrícula</label>
                            <input type="text" id="userMatricula" class="form-control" value="${escapeStr(matricula)}" maxlength="6" placeholder="6 dígitos">
                        </div>
                    </div>
                    <div class="form-group">
                        <label><i class="fas fa-stethoscope"></i> Especialidade</label>
                        <input type="text" id="userEspecialidade" class="form-control" value="${escapeStr(usuario?.especialidade || '')}" placeholder="Ex: Enfermagem Geral, Técnico de Enfermagem...">
                    </div>
                    <div class="form-group">
                        <label><i class="fas fa-id-badge"></i> COREN</label>
                        <input type="text" id="userCoren" class="form-control" value="${escapeStr(usuario?.coren || '')}" placeholder="Ex: COREN/MA 123456">
                    </div>
                    <div class="info-card" style="background: #e0f2fe; margin-top: 10px;">
                        <i class="fas fa-info-circle"></i>
                        <span>A Enfermaria gerencia atendimentos de alunos, registrando queixas e desfechos.</span>
                    </div>
                </div>

                <!-- COZINHA -->
                <div id="cozinhaFields" class="role-specific" style="${role === 'cozinha' ? 'display: block;' : 'display: none;'}">
                    <div class="form-group">
                        <label><i class="fas fa-building"></i> Departamento</label>
                        <input type="text" id="userDepartamento" class="form-control" value="${escapeStr(departamento)}">
                    </div>
                    <div class="form-group">
                        <label><i class="fas fa-id-card"></i> Matrícula</label>
                        <input type="text" id="userMatricula" class="form-control" value="${escapeStr(matricula)}" maxlength="6" placeholder="6 dígitos">
                    </div>
                </div>

                ${!id ? `
                <div class="form-group">
                    <label><i class="fas fa-key"></i> Senha Temporária</label>
                    <div style="display: flex; gap: 10px;">
                        <input type="text" id="userPassword" class="form-control" value="${this.gerarSenha()}" required>
                        <button type="button" class="btn-icon" onclick="adminSimples.gerarNovaSenha()" title="Gerar nova senha">
                            <i class="fas fa-sync-alt"></i>
                        </button>
                    </div>
                    <small style="color: #6c757d;">O usuário usará esta senha para fazer login</small>
                </div>
                ` : ''}

                <div class="info-card" style="background: #eef2ff; padding: 10px; border-radius: 8px; margin-top: 10px;">
                    <i class="fas fa-info-circle"></i>
                    <span>Email institucional (@iemasaoluiscentro.net) é obrigatório</span>
                </div>
            </form>
        `;

        document.getElementById('modalTitle').innerHTML = usuario ?
            '<i class="fas fa-edit"></i> Editar Usuário' :
            '<i class="fas fa-user-plus"></i> Novo Usuário';

        setTimeout(() => {
            const modalSaveBtn = document.getElementById('modalSaveBtn');
            if (modalSaveBtn) {
                modalSaveBtn.onclick = () => this.salvarUsuario(id);
                modalSaveBtn.style.display = 'inline-block';
            }

            const roleSelect = document.getElementById('userRole');
            if (roleSelect) {
                roleSelect.addEventListener('change', () => this.toggleCamposRole());
            }

            const perfilSelect = document.getElementById('userPerfilAlimentar');
            if (perfilSelect) {
                perfilSelect.addEventListener('change', () => {
                    const refeicoesDiv = document.getElementById('refeicoesDiv');
                    if (refeicoesDiv) {
                        refeicoesDiv.style.display = (perfilSelect.value === 'sempre' || perfilSelect.value === 'as_vezes') ? 'block' : 'none';
                    }
                });
            }

            // 🔥 LISTENER DO CHECKBOX DE ACESSIBILIDADE
            const chkAcess = document.getElementById('userAcessibilidade');
            const campoDesc = document.getElementById('campoDescricaoAcessibilidade');
            const txtDesc = document.getElementById('userCondicaoAcessibilidade');

            if (chkAcess && campoDesc) {
                campoDesc.style.display = chkAcess.checked ? 'block' : 'none';
                chkAcess.addEventListener('change', function() {
                    campoDesc.style.display = this.checked ? 'block' : 'none';
                    if (!this.checked && txtDesc) {
                        txtDesc.value = '';
                    } else if (this.checked && txtDesc) {
                        setTimeout(() => txtDesc.focus(), 150);
                    }
                });
            }

            // 🔥 LISTENER DE UPLOAD DE FOTO (vindo do admin.js)
            const fotoInput = document.getElementById('userFotoInput');
            const fotoPreviewContainer = document.getElementById('fotoPreviewContainer');

            if (fotoInput && fotoPreviewContainer) {
                fotoInput.addEventListener('change', function(e) {
                    const file = e.target.files[0];
                    if (!file) return;

                    const tiposPermitidos = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp'];
                    if (!tiposPermitidos.includes(file.type)) {
                        adminSimples.showToast('❌ Formato inválido. Use JPG, PNG ou WEBP.', 'error');
                        fotoInput.value = '';
                        return;
                    }
                    if (file.size > 5 * 1024 * 1024) {
                        adminSimples.showToast('❌ Imagem muito grande. Máximo 5MB.', 'error');
                        fotoInput.value = '';
                        return;
                    }

                    const reader = new FileReader();
                    reader.onload = (ev) => {
                        fotoPreviewContainer.innerHTML = `
                            <img id="fotoPreview" src="${ev.target.result}" alt="Preview"
                                style="width: 110px; height: 110px; border-radius: 50%; object-fit: cover; border: 3px solid #10b981; box-shadow: 0 4px 12px rgba(0,0,0,0.1);">
                        `;
                    };
                    reader.readAsDataURL(file);

                    adminSimples._fotoParaUpload = file;
                    adminSimples._removerFoto = false;
                });
            }

            // 🔥 BOTÃO REMOVER FOTO (vindo do admin.js)
            const btnRemover = document.getElementById('btnRemoverFoto');
            if (btnRemover) {
                btnRemover.addEventListener('click', function() {
                    fotoPreviewContainer.innerHTML = `
                        <div id="fotoPreview" style="width: 110px; height: 110px; border-radius: 50%; background: #e5e7eb; display: flex; align-items: center; justify-content: center; border: 3px dashed #9ca3af; color: #6b7280;">
                            <i class="fas fa-user" style="font-size: 40px;"></i>
                        </div>
                    `;
                    if (fotoInput) fotoInput.value = '';
                    adminSimples._fotoParaUpload = null;
                    adminSimples._removerFoto = true;
                    adminSimples.showToast('🗑️ Foto marcada para remoção (salve para confirmar)', 'info');
                });
            }
        }, 100);

        this.openModal();
    },

    toggleRefeicoesUsuario() {
        const perfil = document.getElementById('perfilAlimentarUsuario')?.value;
        const div = document.getElementById('refeicoesUsuarioDiv');
        if (div) {
            if (perfil === 'sempre' || perfil === 'as_vezes') {
                div.style.display = 'block';
            } else {
                div.style.display = 'none';
                document.querySelectorAll('.refeicao-checkbox').forEach(cb => cb.checked = false);
            }
        }
    },

    toggleCondicaoAcessibilidade() {
        const checkbox = document.getElementById('userAcessibilidade');
        const div = document.getElementById('condicaoAcessibilidadeDiv');
        if (div) div.style.display = checkbox?.checked ? 'block' : 'none';
    },

    toggleCamposRole() {
        const role = document.getElementById('roleUsuario')?.value;
        const map = {
            'aluno': 'alunoFields',
            'professor': 'professorFields',
            'setor_pedagogico': 'setorPedagogicoFields',
            'coordenacao_patio': 'coordenacaoPatioFields',
            'cozinha': 'cozinhaFields',
            'gestao_geral': 'gestaoGeralFields',
            'enfermaria': 'enfermariaFields',
            'supervisao': 'supervisaoFields',
            'psicologia': 'psicologiaFields',
            'assistente-social': 'assistenteSocialFields',
            'protagonismo': 'protagonismoFields',
            'biblioteca': 'bibliotecaFields',
            'secretaria': 'secretariaFields',
            'recepcao': 'recepcaoFields',
            'gestao-adm': 'gestao-admFields'
        };
        Object.entries(map).forEach(([roleKey, fieldId]) => {
            const el = document.getElementById(fieldId);
            if (el) el.style.display = (roleKey === role) ? 'block' : 'none';
        });
    },

    getRoleLabel(role) {
        const labels = {
            'aluno': 'Aluno', 'professor': 'Professor', 'admin': 'Administrador',
            'super_admin': 'Super Administrador', 'setor_pedagogico': 'Setor Pedagógico',
            'coordenacao_patio': 'Coordenação de Pátio', 'cozinha': 'Cozinha',
            'gestao_geral': 'Gestão Geral', 'enfermaria': 'Enfermaria',
            'supervisao': 'Supervisão', 'psicologia': 'Psicologia',
            'assistente-social': 'Assistente Social', 'protagonismo': 'Protagonismo',
            'biblioteca': 'Biblioteca', 'secretaria': 'Secretaria', 'recepcao': 'Recepção', 'gestao-adm': 'Gestão ADM'
        };
        return labels[role] || role || 'Desconhecido';
    },

    getRoleLabelVincular(role) {
        const labels = {
            'aluno': 'Aluno', 'professor': 'Professor', 'admin': 'Admin',
            'super_admin': 'Super Admin', 'setor_pedagogico': 'Setor Pedagógico',
            'coordenacao_patio': 'Coord. Pátio', 'cozinha': 'Cozinha',
            'gestao_geral': 'Gestão Geral', 'enfermaria': 'Enfermaria',
            'supervisao': 'Supervisão', 'psicologia': 'Psicologia',
            'assistente-social': 'Assist. Social', 'protagonismo': 'Protagonismo',
            'biblioteca': 'Biblioteca', 'secretaria': 'Secretaria', 'recepcao': 'Recepção', 'gestao-adm': 'Gestão ADM'
        };
        return labels[role] || role;
    },

    getDestinoLabel(role) {
        const labels = {
            'aluno': '📱 Correção de Prova',
            'professor': '👨‍🏫 Área do Professor',
            'setor_pedagogico': '👩‍🏫 Setor Pedagógico',
            'coordenacao_patio': '🏃 Coord. Pátio - Refeições',
            'cozinha': '🍽️ Cozinha - Refeições',
            'gestao_geral': '📊 Gestão Geral - Rodízio',
            'enfermaria': '🏥 Enfermaria',
            'supervisao': '🛡️ Supervisão',
            'psicologia': '🧠 Psicologia',
            'assistente-social': '🤝 Assist. Social',
            'protagonismo': '⭐ Protagonismo',
            'biblioteca': '📚 Biblioteca',
            'secretaria': '🎓 Secretaria',
            'recepcao': '🛎️ Recepção',
            'gestao-adm': '🧑‍💼 Gestão ADM',
            'admin': '👑 Área Administrativa',
            'super_admin': '⭐ Super Administrador'
        };
        return labels[role] || 'Área do Sistema';
    },

    // ============ SALVAR USUÁRIO ============
    async salvarUsuario(id = null) {
        try {
            console.log('💾 Salvando usuário. ID:', id);

            const role = document.getElementById('userRole').value;

            const dados = {
                nome: document.getElementById('userNome').value,
                email: document.getElementById('userEmail').value,
                cpf: document.getElementById('userCPF').value.replace(/\D/g, ''),
                telefone: document.getElementById('userTelefone').value.replace(/\D/g, ''),
                role: role,
                matricula: document.getElementById('userMatricula').value || undefined,
                ativo: document.getElementById('userStatus').value === 'true'
            };

            // Campos específicos por role (mantidos 100% iguais ao simples)
            if (role === 'aluno') {
                dados.curso = document.getElementById('userCurso').value;
                dados.turma = document.getElementById('userTurma').value;

                const chkAcess = document.getElementById('userAcessibilidade');
                const txtCond = document.getElementById('userCondicaoAcessibilidade');

                dados.precisaAcessibilidade = chkAcess ? chkAcess.checked : false;
                dados.condicaoAcessibilidade = (chkAcess && chkAcess.checked && txtCond)
                    ? (txtCond.value || '').trim()
                    : '';

            } else if (role === 'professor') {
                dados.eixo = document.getElementById('userEixo').value;
                dados.departamento = document.getElementById('userDepartamento').value || undefined;
                dados.titulacao = document.getElementById('userTitulacao').value || undefined;
            } else if (role === 'setor_pedagogico') {
                dados.departamento = document.getElementById('userDepartamento')?.value || undefined;
                dados.atribuicoes = document.getElementById('userAtribuicoes')?.value || undefined;
                dados.matricula = document.getElementById('userMatricula')?.value || undefined;
            } else if (role === 'coordenacao_patio') {
                dados.departamento = document.getElementById('userDepartamento')?.value || undefined;
                dados.atribuicoes = document.getElementById('userAtribuicoes')?.value || undefined;
                dados.matricula = document.getElementById('userMatricula')?.value || undefined;
            } else if (role === 'admin') {
                dados.departamento = document.getElementById('userDepartamento')?.value || undefined;
                dados.atribuicoes = document.getElementById('userAtribuicoes')?.value || undefined;
                dados.matricula = document.getElementById('userMatricula')?.value || undefined;
            } else if (role === 'cozinha') {
                dados.departamento = document.getElementById('userDepartamento')?.value || undefined;
                dados.atribuicoes = document.getElementById('userAtribuicoes')?.value || undefined;
                dados.matricula = document.getElementById('userMatricula')?.value || undefined;
            } else if (role === 'enfermaria') {
                dados.departamento = document.getElementById('userDepartamento')?.value || undefined;
                dados.especialidade = document.getElementById('userEspecialidade')?.value || undefined;
                dados.coren = document.getElementById('userCoren')?.value || undefined;
                dados.matricula = document.getElementById('userMatricula')?.value || undefined;
            } else if (role === 'supervisao') {
                dados.departamento = document.getElementById('userDepartamento')?.value || undefined;
                dados.matricula = document.getElementById('userMatricula')?.value || undefined;
            } else if (role === 'psicologia') {
                dados.departamento = document.getElementById('userDepartamento')?.value || undefined;
                dados.especialidade = document.getElementById('userEspecialidade')?.value || undefined;
                dados.crp = document.getElementById('userCrp')?.value || undefined;
                dados.matricula = document.getElementById('userMatricula')?.value || undefined;
            } else if (role === 'assistente-social') {
                dados.departamento = document.getElementById('userDepartamento')?.value || undefined;
                dados.cress = document.getElementById('userCress')?.value || undefined;
                dados.matricula = document.getElementById('userMatricula')?.value || undefined;
            } else if (role === 'protagonismo') {
                dados.departamento = document.getElementById('userDepartamento')?.value || undefined;
                dados.matricula = document.getElementById('userMatricula')?.value || undefined;
            } else if (role === 'biblioteca') {
                dados.departamento = document.getElementById('userDepartamento')?.value || undefined;
                dados.matricula = document.getElementById('userMatricula')?.value || undefined;
            } else if (role === 'secretaria') {
                dados.departamento = document.getElementById('userDepartamento')?.value || undefined;
                dados.matricula = document.getElementById('userMatricula')?.value || undefined;
            } else if (role === 'recepcao') {
                dados.departamento = document.getElementById('userDepartamento')?.value || undefined;
                dados.matricula = document.getElementById('userMatricula')?.value || undefined;
            } else if (role === 'gestao-adm') {
                dados.departamento = document.getElementById('userDepartamento')?.value || undefined;
                dados.matricula = document.getElementById('userMatricula')?.value || undefined;
            } else if (role === 'gestao_geral') {
                dados.departamento = document.getElementById('departamentoUsuario')?.value
                                || document.getElementById('userDepartamento')?.value || undefined;
                dados.atribuicoes = document.getElementById('userAtribuicoes')?.value || undefined;
                dados.matricula = document.getElementById('matriculaUsuario')?.value
                            || document.getElementById('userMatricula')?.value || undefined;
            }

            if (!id) {
                dados.password = document.getElementById('userPassword').value;
                dados.forcePasswordChange = true;
            }

            // ============================================================
            // 🔥 DETECTA SE PRECISA ENVIAR FOTO (lógica do admin.js)
            // ============================================================
            const temNovaFoto = this._fotoParaUpload instanceof File;
            const removerFoto = this._removerFoto === true;
            const precisaFormData = temNovaFoto || removerFoto;

            console.log('📤 Dados a serem enviados:', dados);
            console.log('📸 Foto:', temNovaFoto ? 'NOVA' : (removerFoto ? 'REMOVER' : 'NENHUMA'));

            const url = id ? `/api/admin/usuarios/${id}` : `/api/admin/usuarios`;
            const method = id ? 'PUT' : 'POST';
            const token = localStorage.getItem('auth_token');

            // Desabilita botão durante salvamento
            const btnSalvar = document.getElementById('modalSaveBtn');
            if (btnSalvar) {
                btnSalvar.disabled = true;
                btnSalvar.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Salvando...';
            }

            let response;

            if (precisaFormData) {
                // 🔥 COM FOTO → FormData (multipart/form-data)
                const formData = new FormData();

                Object.keys(dados).forEach(k => {
                    const valor = dados[k];
                    if (Array.isArray(valor)) {
                        valor.forEach(v => formData.append(`${k}[]`, v));
                    } else if (valor !== undefined && valor !== null) {
                        formData.append(k, valor);
                    }
                });

                if (temNovaFoto) formData.append('foto', this._fotoParaUpload);
                if (removerFoto) formData.append('removerFoto', 'true');

                response = await fetch(url, {
                    method,
                    headers: {
                        // ⚠️ NÃO envia Content-Type — o browser define com boundary do multipart
                        'Authorization': `Bearer ${token}`
                    },
                    body: formData
                });
            } else {
                // 🔥 SEM FOTO → JSON puro
                response = await fetch(url, {
                    method,
                    headers: {
                        'Content-Type': 'application/json',
                        'Authorization': `Bearer ${token}`
                    },
                    body: JSON.stringify(dados)
                });
            }

            const data = await response.json();

            if (data.success) {
                this._fotoParaUpload = null;
                this._removerFoto = false;

                this.showToast(id ? 'Usuário atualizado com sucesso!' : 'Usuário criado com sucesso!', 'success');
                this.fecharModal();
                this.invalidarCacheUsuarios();
                await this.carregarUsuarios(1);
            } else {
                throw new Error(data.error || 'Erro ao salvar usuário');
            }

        } catch (error) {
            console.error('❌ Erro ao salvar usuário:', error);
            this.showToast('Erro: ' + error.message, 'error');

            const btnSalvar = document.getElementById('modalSaveBtn');
            if (btnSalvar) {
                btnSalvar.disabled = false;
                btnSalvar.innerHTML = '<i class="fas fa-save"></i> Salvar';
            }
        }
    },
};
