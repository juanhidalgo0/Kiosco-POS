// public/js/ui/user-panel.js (ESM)
const GET = url => fetch(url, { credentials: 'include' }).then(r => { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); });
const POST = url => fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, credentials: 'include' }).then(r => { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); });

// ============================================================================
// MINI PANEL DE USUARIO — VERSIÓN PRO
// ============================================================================

window.ensurePanel = function ensurePanel() {
  let modal = document.getElementById('user-mini-panel');
  if (modal) return modal;

  modal = document.createElement('div');
  modal.id = 'user-mini-panel';
  modal.className = 'modal hidden';
  modal.setAttribute('aria-hidden', 'true');

  const backdrop = document.createElement('div');
  backdrop.className = 'modal-backdrop';
  backdrop.setAttribute('data-close', 'user-mini-panel');
  modal.appendChild(backdrop);

  const card = document.createElement('div');
  card.className = 'modal-card';
  card.innerHTML = `
    <div class="user-panel-header">
      <div class="user-profile">
        <div class="user-avatar-circle">
          <i class="fas fa-user"></i>
        </div>
        <div class="user-info-text">
          <span class="user-role-label">Operador del Turno</span>
          <h3 id="up-usuario-name" class="user-full-name">—</h3>
        </div>
      </div>
      <div class="header-actions-group">
        <button id="up-change-pass" class="panel-icon-btn" title="Configuración de seguridad">
          <i class="fas fa-shield-alt"></i>
        </button>
        <button id="up-close" class="panel-icon-btn close-btn" title="Cerrar panel">
          <i class="fas fa-times"></i>
        </button>
      </div>
    </div>

    <div class="user-panel-content">
      <div class="status-summary">
        <div class="status-item">
          <div class="status-icon"><i class="fas fa-clock"></i></div>
          <div class="status-info">
            <span class="status-label">Inicio de sesión</span>
            <span id="up-inicio" class="status-value">—</span>
          </div>
        </div>
        <div class="status-item">
          <div class="status-icon"><i class="fas fa-hourglass-half"></i></div>
          <div class="status-info">
            <span class="status-label">Tiempo activo</span>
            <span id="up-tiempo" class="status-value">—</span>
          </div>
        </div>
      </div>

      <div class="panel-action-grid">
        <button id="up-toggle-turno" class="panel-action-btn primary">
          <div class="btn-icon-box"><i class="fas fa-exchange-alt"></i></div>
          <span>Estado del Turno</span>
        </button>
        <button id="up-reprint-arqueo" class="panel-action-btn secondary">
          <div class="btn-icon-box"><i class="fas fa-print"></i></div>
          <span>Ver Arqueos</span>
        </button>
        <button id="up-logout" class="panel-action-btn danger">
          <div class="btn-icon-box"><i class="fas fa-sign-out-alt"></i></div>
          <span>Cerrar Sesión</span>
        </button>
      </div>
    </div>
  `;
  modal.appendChild(card);

  document.body.appendChild(modal);

  backdrop.addEventListener('click', (e) => { e.preventDefault(); e.stopPropagation(); closePanel(modal); try { const s = document.querySelector('#search,#product-search,#search-input,#buscar'); s?.focus(); s?.select?.(); } catch { } });
  modal.querySelector('#up-close')?.addEventListener('click', () => closePanel(modal));

  return modal;
};



async function refreshPanel(modal) {
  const me = await GET('/api/auth/me').catch(() => ({ user: null }));
  const status = await GET('/api/turnos/status');

  modal.querySelector('#up-usuario-name').textContent =
    ((me?.user?.full_name || me?.user?.username || '—') + '').toUpperCase();

  const turno = status?.turno || {};
  modal.querySelector('#up-inicio').textContent = turno?.inicio_local || '—';
  modal.querySelector('#up-tiempo').textContent = turno?.transcurrido_hm || '—';

  const btn = modal.querySelector('#up-toggle-turno');
  const iconBox = btn.querySelector('.btn-icon-box');
  const label = btn.querySelector('span');

  const abierto = !!(turno && (turno.fin_local == null && turno.fin_utc == null));

  if (abierto) {
    label.textContent = 'Cerrar Turno';
    btn.classList.add('danger');
    btn.classList.remove('primary');
    if (iconBox) iconBox.innerHTML = '<i class="fas fa-lock"></i>';
  } else {
    label.textContent = 'Abrir Turno';
    btn.classList.add('primary');
    btn.classList.remove('danger');
    if (iconBox) iconBox.innerHTML = '<i class="fas fa-lock-open"></i>';
  }

  try { window.refreshTurnoPill?.(); } catch { }
}

function openPanel(modal) {
  try { document.documentElement.classList.add('modal-open'); document.body.classList.add('modal-open'); } catch { }
  modal.classList.remove('hidden');
  modal.setAttribute('aria-hidden', 'false');
  try { modal.style.display = 'flex'; modal.style.visibility = 'visible'; modal.style.opacity = '1'; } catch { }
  try { const bd = modal.querySelector('.modal-backdrop'); if (bd) { bd.style.display = 'block'; bd.style.pointerEvents = 'auto'; } } catch { }
  if (openPanel._timer) { try { clearInterval(openPanel._timer); } catch { } }
  openPanel._timer = setInterval(async () => {
    try {
      const s = await GET('/api/turnos/status');
      const d = modal.querySelector('#up-tiempo');
      if (d) d.textContent = s?.turno?.transcurrido_hm || '—';
    } catch { }
  }, 30000);
}
function closePanel(modal) {
  try { if (openPanel._timer) { clearInterval(openPanel._timer); openPanel._timer = null; } } catch { }
  try { modal.classList.add('hidden'); modal.setAttribute('aria-hidden', 'true'); } catch { }
  try { modal.style.display = 'none'; modal.style.visibility = 'hidden'; modal.style.opacity = '0'; } catch { }
  try { const bd = modal.querySelector('.modal-backdrop'); if (bd) { bd.style.pointerEvents = 'none'; bd.style.display = 'none'; } } catch { }
  try { document.documentElement.classList.remove('modal-open'); document.body.classList.remove('modal-open'); } catch { }
  try { modal.remove(); } catch { }
  try { document.querySelectorAll('#user-mini-panel, #user-mini-panel-modal').forEach(el => { el.remove(); }); } catch { }
  try { window.unfreezeUI?.(); } catch { }
  try { const s = document.querySelector('#search,#product-search,#search-input,#buscar'); s?.focus(); s?.select?.(); } catch { }
}

export function initUserPanel() {
  const modal = ensurePanel();
  const btnUser = document.getElementById('btn-user');

  // mostrar el botón del header si estaba hidden
  btnUser?.classList.remove('hidden');

  btnUser?.addEventListener('click', async (e) => {
    e.preventDefault();
    try {
      const me = await GET('/api/auth/me').catch(() => ({ user: null }));
      if (!me?.user) {
        try { window.toggleLoginOverlay?.(true, true); } catch { }
        try { closePanel(modal); } catch { }
        return;
      }
      await refreshPanel(modal);
      openPanel(modal);
    } catch (err) {
      console.error('open user panel', err);
      alert('No se pudo abrir el panel de usuario');
    }
  });

  modal.querySelector('#up-close')?.addEventListener('click', () => closePanel(modal));
  modal.querySelector('#up-change-pass')?.addEventListener('click', async () => {
    try {
      const me = await GET('/api/auth/me').catch(() => ({ user: null }));
      const user = me?.user;
      if (!user) { alert('Necesitás iniciar sesión para cambiar tu contraseña'); return; }
      const m = document.createElement('div');
      m.id = 'pass-change-modal';
      m.className = 'modal';
      m.innerHTML = `
        <div class="modal-backdrop" data-close="pass-change-modal"></div>
        <div class="modal-card">
          <header><span>Cambiar contraseña</span><button class="modal-close" data-close="pass-change-modal">×</button></header>
          <section class="grid">
            <label>Usuario <input value="${String(user.username || '').toUpperCase()}" disabled/></label>
            <label>Nueva contraseña <input id="pc-new1" type="password"/></label>
            <label>Repetir nueva <input id="pc-new2" type="password"/></label>
            <div id="pc-error" class="muted" style="color:#ff6b6b;display:none;"></div>
          </section>
          <footer>
            <button id="pc-cancel" class="btn btn-danger">Cancelar</button>
            <button id="pc-save" class="btn btn-primary">Guardar</button>
          </footer>
        </div>`;
      document.body.appendChild(m);
      try { document.documentElement.classList.add('modal-open'); document.body.classList.add('modal-open'); } catch { }
      const close = () => { try { m.remove(); } catch { } try { document.documentElement.classList.remove('modal-open'); document.body.classList.remove('modal-open'); } catch { } };
      m.querySelector('[data-close="pass-change-modal"]')?.addEventListener('click', close);
      m.querySelector('#pc-cancel')?.addEventListener('click', close);
      m.querySelector('#pc-save')?.addEventListener('click', async () => {
        const n1 = String(m.querySelector('#pc-new1')?.value || '').trim();
        const n2 = String(m.querySelector('#pc-new2')?.value || '').trim();
        const err = m.querySelector('#pc-error');
        try {
          if (!n1 || !n2) throw new Error('Complete ambos campos');
          if (n1 !== n2) throw new Error('Las contraseñas no coinciden');
          const r = await fetch(`/api/admin/users/${encodeURIComponent(user.id)}`, { method: 'PUT', credentials: 'include', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ password: n1 }) });
          if (!r.ok) { let msg = 'Error actualizando contraseña'; try { const j = await r.json(); msg = j?.error || msg; } catch { } throw new Error(msg); }
          close(); alert('Contraseña actualizada');
        } catch (e) { if (err) { err.textContent = 'Error: ' + (e.message || ''); err.style.display = 'block'; } else { alert(e.message || 'Error'); } }
      });
    } catch (e) { console.error('pass change modal', e); alert('No se pudo abrir el cambio de contraseña'); }
  });
  modal.querySelector('#up-toggle-turno')?.addEventListener('click', async () => {
    try {
      const s = await GET('/api/turnos/status');
      const abierto = !!s?.turno?.abierto;

      if (!abierto) {
        try {
          await POST('/api/turnos/abrir');
        } catch {
          try { window.toggleLoginOverlay?.(true, true); } catch { }
          try { closePanel(modal); } catch { }
          return;
        }
        await refreshPanel(modal);
        document.dispatchEvent(new CustomEvent('turno:abierto'));

      } else {
        // 👉 CERRAR TURNO: abrir panel de cierre para confirmar
        if (typeof window.openCierrePanel === 'function') {
          // cerrar panel usuario y abrir modal de cierre
          try { closePanel(modal); } catch { }
          window.openCierrePanel();
        } else {
          // fallback si falta cierre-modal
          await POST('/api/turnos/cerrar');
          document.dispatchEvent(new CustomEvent('turno:cerrado'));
        }

        try {
          window.openPanel = openPanel;
          window.closePanel = closePanel;
        } catch { }

        // panel cerrado previamente para no superponer

      }
    } catch (e) {
      console.error('toggle turno', e);
      alert('No se pudo cambiar el estado del turno');
    }
  });


  modal.querySelector('#up-logout')?.addEventListener('click', async () => {
    try {
      let status = null;
      try { status = await fetch('/api/turnos/status', { credentials: 'include' }).then(r => r.ok ? r.json() : null).catch(() => null); } catch { }
      const hayTurno = !!(status?.abierto || status?.turno?.abierto);
      const msg = hayTurno ? 'Vas a cerrar sesión y el turno abierto se cerrará automáticamente. ¿Confirmás?' : '¿Deseás cerrar la sesión actual?';
      const ok = await (typeof appConfirm === 'function' ? appConfirm(msg) : Promise.resolve(false));
      if (!ok) return;

      if (hayTurno) {
        try {
          const r = await fetch('/api/turnos/cerrar', { method: 'POST', credentials: 'include', headers: { 'Content-Type': 'application/json' } });
          if (!r.ok) {
            const rf = await fetch('/api/turnos/cerrar/forzar', { method: 'POST', credentials: 'include', headers: { 'Content-Type': 'application/json' } });
            rf.ok;
          }
        } catch { }
      }

      await POST('/api/auth/logout');
      const uname = document.getElementById('user-name');
      const pill = document.getElementById('turno-pill');
      if (uname) uname.textContent = 'TURNO DE: —';
      if (pill) pill.textContent = 'Sin turno';
    } catch (e) {
      console.error('logout', e);
      alert('No se pudo cerrar sesión');
    } finally {
      closePanel(modal);
      location.reload();
    }
  });

  const btnReprint = modal.querySelector('#up-reprint-arqueo');
  if (btnReprint) {
    btnReprint.addEventListener('click', (e) => {
      e.preventDefault();
      try {
        if (typeof window.openLastArqueoFromUserPanel === 'function') {
          window.openLastArqueoFromUserPanel();
        }
      } catch (err) {
        console.error('reprint arqueo', err);
        alert('No se pudo abrir el último arqueo de caja');
      }
    });
  }

  // expone un refresco manual por si otro módulo lo necesita
  window.refreshUserPanel = () => refreshPanel(modal);
  // 🛑 Detener interval del panel cuando se cierra turno
  document.addEventListener('turno:cerrado', () => {
    if (openPanel._timer) {
      clearInterval(openPanel._timer);
      openPanel._timer = null;
    }
    closePanel(modal);
  });

}
