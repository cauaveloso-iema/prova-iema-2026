// frontend/js/aluno/aluno-dados.js (extraído de aluno.js)

// Carregar dados do aluno
async function carregarDadosAluno() {
    try {
        const token = localStorage.getItem('auth_token');
        if (!token) {
            window.location.href = 'login.html';
            return;
        }
        
        const userResponse = await fetch(`${API_BASE_URL}/auth/me`, {
            headers: {
                'Authorization': `Bearer ${token}`
            }
        });
        if (userResponse.status === 401) {
            localStorage.removeItem('auth_token');
            localStorage.removeItem('user_data');
            sessionStorage.removeItem('auth_token');
            sessionStorage.removeItem('user_data');
            window.location.href = 'login.html';
            return;
        }
        
        const userData = await userResponse.json();
        
        if (userData.success) {
            usuario = userData.user;
            localStorage.setItem('user_data', JSON.stringify(usuario));
            
            if (usuario.role !== 'aluno') {
                mostrarMensagemAluno('Apenas alunos podem acessar esta página', 'info');
                window.location.href = usuario.role === 'professor' ? 'index.html' : 'login.html';
                return;
            }
            
            document.getElementById('alunoDetails').innerHTML = `
                <p><strong>${usuario.nome}</strong></p>
                <p>${usuario.curso ? usuario.curso + ' | ' : ''}${usuario.matricula || 'Sem matrícula'}</p>
                <p>${usuario.email}</p>
            `;
            
            await carregarProvasPendentes();
            await carregarTurmasAluno();
            
        } else {
            throw new Error(userData.error || 'Erro ao carregar dados do usuário');
        }
        
    } catch (error) {
        console.error('Erro ao carregar dados do aluno:', error);
        mostrarErro('Erro ao carregar dados. Verifique sua conexão.');
    }
}

// ADICIONAR função para exibir informações do curso no painel
function atualizarInfoAluno(user) {
    document.getElementById('alunoDetails').innerHTML = `
        <p><strong>${user.nome}</strong></p>
        <p>
            <span style="background: #e0f2fe; padding: 3px 10px; border-radius: 15px; font-size: 0.85rem;">
                <i class="fas fa-graduation-cap"></i> ${user.curso || 'Curso não definido'}
            </span>
            <span style="background: #fef3c7; padding: 3px 10px; border-radius: 15px; font-size: 0.85rem; margin-left: 8px;">
                <i class="fas fa-users"></i> Turma ${user.turma || 'N/A'}
            </span>
        </p>
        <p style="margin-top: 8px;">
            ${user.email} • ${user.matricula || 'Sem matrícula'}
        </p>
    `;
}

// Adicionar esta função no início do código
function verificarAutenticacao() {
    const token = localStorage.getItem('auth_token');
    const userData = localStorage.getItem('user_data');
    
    if (!token || !userData) {
        window.location.href = '/login.html';
        return false;
    }
    
    try {
        const user = JSON.parse(userData);
        if (user.role !== 'aluno') {
            window.location.href = user.role === 'professor' ? '/index.html' : '/login.html';
            return false;
        }
        return true;
    } catch (e) {
        window.location.href = '/login.html';
        return false;
    }
}

// Modificar o carregarDadosAluno para usar verificação
async function carregarDadosAluno() {
    if (!verificarAutenticacao()) {
        return;
    }
    
    try {
        const token = localStorage.getItem('auth_token');
        const userData = localStorage.getItem('user_data');
        
        if (userData) {
            usuario = JSON.parse(userData);
            atualizarInfoAluno(usuario);
        }
        
        const response = await fetch(`${API_BASE_URL}/auth/me`, {
            headers: {
                'Authorization': `Bearer ${token}`
            }
        });
        
        if (response.status === 401) {
            localStorage.clear();
            window.location.href = '/login.html';
            return;
        }
        
        const data = await response.json();
        
        if (data.success) {
            usuario = data.user;
            localStorage.setItem('user_data', JSON.stringify(usuario));
            atualizarInfoAluno(usuario);
            
            await carregarProvasPendentes();
            await carregarTurmasAluno();
        } else {
            throw new Error(data.error || 'Erro ao carregar dados');
        }
        
    } catch (error) {
        console.error('Erro ao carregar dados:', error);
        mostrarErro('Erro ao carregar dados. Tente recarregar a página.');
    }
}

function atualizarInfoAluno(user) {
    document.getElementById('alunoDetails').innerHTML = `
        <p><strong>${user.nome}</strong></p>
        <p>${user.curso ? user.curso + ' | ' : ''}${user.matricula || 'Sem matrícula'}</p>
        <p>${user.email}</p>
    `;
}

async function carregarFotoPerfilAluno() {
    try {
        const token = localStorage.getItem('auth_token');
        if (!token) return;
        
        console.log('🔍 Buscando foto de perfil do aluno...');
        
        const response = await fetch('/api/perfil/me', {
            headers: { 'Authorization': `Bearer ${token}` }
        });
        
        if (!response.ok) {
            console.error('❌ Erro ao buscar perfil:', response.status);
            return;
        }
        
        const data = await response.json();
        
        if (data.success && data.perfil) {
            const imgElement = document.getElementById('alunoFotoPerfil');
            const placeholderIcon = document.getElementById('alunoFotoPlaceholder');
            
            if (imgElement && placeholderIcon) {
                if (data.perfil.fotoPerfil && data.perfil.fotoPerfil.startsWith('data:image')) {
                    imgElement.src = data.perfil.fotoPerfil;
                    imgElement.style.display = 'block';
                    placeholderIcon.style.display = 'none';
                    console.log('✅ Foto de perfil carregada com sucesso!');
                } else {
                    imgElement.style.display = 'none';
                    placeholderIcon.style.display = 'flex';
                    console.log('📸 Nenhuma foto cadastrada, usando ícone padrão');
                }
            }
        }
        
    } catch (error) {
        console.error('❌ Erro ao carregar foto:', error);
    }
}

// Atualizar foto quando voltar da página de edição
window.addEventListener('pageshow', function(event) {
    if (event.persisted || (document.referrer && document.referrer.includes('editar-perfil'))) {
        console.log('🔄 Página restaurada, recarregando foto...');
        setTimeout(() => {
            carregarFotoPerfilAluno();
        }, 300);
    }
});
