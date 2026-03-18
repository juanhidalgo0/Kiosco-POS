
// --- Estado ---
let diariosList = []; // Array de { name, qty }
let diariosHistory = []; // Array de { timestamp, items: [], totalQty }

// --- Inicialización ---
export function initDiarios() {
    bindEvents();
    loadData();
    renderList();
}

function bindEvents() {
    // Abrir Modal Principal
    const btn = document.getElementById('diarios-btn');
    if (btn) {
        btn.addEventListener('click', openDiariosModal);
    }

    // Cerrar Modal Principal
    const closeBtns = document.querySelectorAll('[data-close="diarios-modal"]');
    closeBtns.forEach(b => b.addEventListener('click', closeDiariosModal));

    // Abrir Historial
    document.getElementById('diarios-view-history-btn')?.addEventListener('click', openHistoryModal);

    // Cerrar Historial
    const closeHistBtns = document.querySelectorAll('[data-close="diarios-history-modal"]');
    closeHistBtns.forEach(b => b.addEventListener('click', closeHistoryModal));

    // Agregar diario
    document.getElementById('diario-add-row')?.addEventListener('click', addDiarioRow);
    document.getElementById('diario-new-name')?.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') addDiarioRow();
    });

    // Guardar cierre
    document.getElementById('diarios-save')?.addEventListener('click', saveDailyClose);
}

function loadData() {
    try {
        const storedList = localStorage.getItem('pos_diarios_list');
        if (storedList) diariosList = JSON.parse(storedList);

        const storedHistory = localStorage.getItem('pos_diarios_history');
        if (storedHistory) diariosHistory = JSON.parse(storedHistory);
    } catch (e) {
        console.error('Error loading diarios data', e);
    }
}

function saveDataList() {
    try {
        localStorage.setItem('pos_diarios_list', JSON.stringify(diariosList));
    } catch (e) { }
}

function saveHistory() {
    try {
        localStorage.setItem('pos_diarios_history', JSON.stringify(diariosHistory));
    } catch (e) { }
}

// --- Renderizado ---
function renderList() {
    const grid = document.getElementById('diarios-list-grid');
    const emptyMsg = document.getElementById('diarios-empty-msg');
    if (!grid) return;

    grid.innerHTML = '';

    if (diariosList.length === 0) {
        emptyMsg?.classList.remove('hidden');
        emptyMsg.style.display = 'block';
    } else {
        emptyMsg?.classList.add('hidden');
        emptyMsg.style.display = 'none';

        diariosList.forEach((item, idx) => {
            const card = document.createElement('div');
            card.className = 'diario-grid-item';

            card.innerHTML = `
                <div class="diario-item-name">
                    <input class="input" value="${item.name}" data-idx="${idx}" data-field="name" placeholder="Nombre...">
                </div>
                <div class="diario-item-qty">
                    <input type="number" class="input" value="${item.qty}" min="0" data-idx="${idx}" data-field="qty">
                </div>
                <div class="diario-item-actions">
                    <button class="btn-icon delete-row" data-idx="${idx}" title="Eliminar">
                        <i class="fa-solid fa-trash"></i>
                    </button>
                </div>
            `;
            grid.appendChild(card);
        });

        // Bind inputs changes
        grid.querySelectorAll('input').forEach(inp => {
            inp.addEventListener('change', (e) => {
                const idx = e.target.dataset.idx;
                const field = e.target.dataset.field;
                if (field === 'qty') diariosList[idx].qty = parseInt(e.target.value) || 0;
                if (field === 'name') diariosList[idx].name = e.target.value;
                saveDataList();
            });
            // Focus select on click for numbers
            if (inp.type === 'number') {
                inp.addEventListener('focus', () => inp.select());
            }
        });

        // Bind delete
        grid.querySelectorAll('.delete-row').forEach(btn => {
            btn.addEventListener('click', (e) => {
                const idx = e.currentTarget.dataset.idx;
                diariosList.splice(idx, 1);
                saveDataList();
                renderList();
            });
        });
    }
}

function renderHistory() {
    const tbody = document.getElementById('diarios-history-body');
    if (!tbody) return;
    tbody.innerHTML = '';

    diariosHistory.sort((a, b) => b.timestamp - a.timestamp).forEach(entry => {
        const d = new Date(entry.timestamp);
        const dateStr = d.toLocaleDateString() + ' ' + d.toLocaleTimeString();

        const tr = document.createElement('tr');
        tr.style.borderBottom = '1px solid rgba(255,255,255,0.05)';
        tr.innerHTML = `
            <td style="padding: 14px;">${dateStr}</td>
            <td style="padding: 14px; font-weight:900; color: #a855f7; text-align:center; font-size: 1.2rem;">${entry.totalQty}</td>
            <td style="padding: 14px;">
                <div style="font-size: 0.95rem; opacity: 0.9; display: flex; flex-wrap: wrap; gap: 8px;">
                    ${entry.items.filter(i => i.qty > 0).map(i => `
                        <span style="background: rgba(168, 85, 247, 0.1); padding: 2px 8px; border-radius: 6px; border: 1px solid rgba(168, 85, 247, 0.2);">
                            ${i.name}: <b>${i.qty}</b>
                        </span>
                    `).join('')}
                    ${entry.items.filter(i => i.qty > 0).length === 0 ? '<i style="opacity:0.5">Sin productos cargados</i>' : ''}
                </div>
            </td>
        `;
        tbody.appendChild(tr);
    });

    if (diariosHistory.length === 0) {
        tbody.innerHTML = '<tr><td colspan="3" style="text-align:center; padding: 40px; opacity:0.5;">Aún no hay cierres registrados</td></tr>';
    }
}


// --- Acciones ---
function addDiarioRow() {
    const nameInput = document.getElementById('diario-new-name');
    const name = nameInput.value.trim();
    if (!name) return;

    diariosList.push({ name, qty: 0 });
    saveDataList();
    renderList();
    nameInput.value = '';
    nameInput.focus();
}

function saveDailyClose() {
    if (diariosList.length === 0) {
        alert('Agregá al menos un diario para cerrar.');
        return;
    }

    const totalQty = diariosList.reduce((acc, item) => acc + (parseInt(item.qty) || 0), 0);

    const entry = {
        timestamp: Date.now(),
        items: JSON.parse(JSON.stringify(diariosList)),
        totalQty
    };

    diariosHistory.push(entry);
    saveHistory();

    // REINICIAR CANTIDADES A 0
    diariosList.forEach(i => i.qty = 0);
    saveDataList();
    renderList();

    alert('Cierre registrado correctamente.');
    closeDiariosModal();
}

async function openDiariosModal() {
    const m = document.getElementById('diarios-modal');
    if (m) {
        m.classList.remove('hidden');
        m.classList.add('show');
        m.style.display = 'flex';

        let bd = m.querySelector('.modal-backdrop');
        if (!bd) {
            bd = document.createElement('div');
            bd.className = 'modal-backdrop';
            m.insertBefore(bd, m.firstChild);
        }
        bd.style.display = 'block';
        bd.onclick = () => closeDiariosModal();

        if (!m.dataset.escBound) {
            m.dataset.escBound = '1';
            m._escHandler = (ev) => {
                if (ev.key === 'Escape') closeDiariosModal();
            };
            document.addEventListener('keydown', m._escHandler);
        }
    }
}

function closeDiariosModal() {
    const m = document.getElementById('diarios-modal');
    if (m) {
        m.classList.add('hidden');
        m.classList.remove('show');
        m.style.display = 'none';
        if (m._escHandler) {
            document.removeEventListener('keydown', m._escHandler);
            m._escHandler = null;
            m.dataset.escBound = '';
        }
    }
}

function openHistoryModal() {
    const m = document.getElementById('diarios-history-modal');
    if (m) {
        m.classList.remove('hidden');
        m.classList.add('show');
        m.style.display = 'flex';
        renderHistory();

        let bd = m.querySelector('.modal-backdrop');
        if (bd) bd.style.display = 'block';

        if (!m.dataset.escBound) {
            m.dataset.escBound = '1';
            m._escHandler = (ev) => {
                if (ev.key === 'Escape') closeHistoryModal();
            };
            document.addEventListener('keydown', m._escHandler);
        }
    }
}

function closeHistoryModal() {
    const m = document.getElementById('diarios-history-modal');
    if (m) {
        m.classList.add('hidden');
        m.classList.remove('show');
        m.style.display = 'none';
        if (m._escHandler) {
            document.removeEventListener('keydown', m._escHandler);
            m._escHandler = null;
            m.dataset.escBound = '';
        }
    }
}
