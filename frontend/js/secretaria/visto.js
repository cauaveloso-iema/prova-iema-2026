// frontend/js/secretaria/visto.js (extraído de secretaria.js)

// ✅ VISTO
async function toggleVistoJustificativa(id, marcado) {
    if (!id) return;
    try {
        const response = await fetch(`/api/secretaria/justificativa/${id}/visto`, {
            method: 'PUT',
            headers: { 'Authorization': `Bearer ${token}`, 'Content-Type': 'application/json' },
            body: JSON.stringify({ visto: !!marcado })
        });
        const data = await response.json();
        if (!data.success) {
            notificar('Erro ao atualizar', 'error');
            const check = document.querySelector(`.check-visto-justificativa[data-id="${id}"]`);
            if (check) check.checked = !marcado;
            return;
        }
        const check = document.querySelector(`.check-visto-justificativa[data-id="${id}"]`);
        if (check) {
            const label = check.nextElementSibling;
            if (label) label.innerHTML = marcado
                ? '<i class="fas fa-check-circle"></i> Visto'
                : '<i class="fas fa-check-circle"></i> Marcar como visto';
        }
        notificar(marcado ? '✅ Marcado como visto' : '↩️ Desmarcado', marcado ? 'success' : 'info', 2000);
    } catch (error) { notificar('Erro ao atualizar', 'error'); }
}

async function marcarComoVistoAutomatico(id) {
    if (!id) return;
    try {
        const response = await fetch(`/api/secretaria/justificativa/${id}/visto`, {
            method: 'PUT',
            headers: { 'Authorization': `Bearer ${token}`, 'Content-Type': 'application/json' },
            body: JSON.stringify({ visto: true })
        });
        const data = await response.json();
        if (data.success) {
            const check = document.querySelector(`.check-visto-justificativa[data-id="${id}"]`);
            if (check) {
                check.checked = true;
                const label = check.nextElementSibling;
                if (label) label.innerHTML = '<i class="fas fa-check-circle"></i> Visto';
            }
        }
    } catch (error) { /* silencioso */ }
}

async function marcarTodasVisiveisComoVistas() {
    const checkboxes = document.querySelectorAll('.check-visto-justificativa:not(:checked)');
    if (checkboxes.length === 0) { notificar('Todas já estão marcadas como vistas', 'info'); return; }
    const ids = Array.from(checkboxes).map(c => c.getAttribute('data-id'));
    try {
        const response = await fetch('/api/secretaria/justificativa/marcar-vistos-lote', {
            method: 'PUT',
            headers: { 'Authorization': `Bearer ${token}`, 'Content-Type': 'application/json' },
            body: JSON.stringify({ ids })
        });
        const data = await response.json();
        if (data.success) {
            checkboxes.forEach(check => {
                check.checked = true;
                const label = check.nextElementSibling;
                if (label) label.innerHTML = '<i class="fas fa-check-circle"></i> Visto';
            });
            notificar(`✅ ${data.modificados} justificativas marcadas como vistas`, 'success');
        } else { notificar('Erro ao marcar em lote', 'error'); }
    } catch (error) { notificar('Erro ao marcar em lote', 'error'); }
}
