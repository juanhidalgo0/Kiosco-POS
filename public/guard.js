window.__debug_guard = () => { };


// ========================================================
// Safety: si algo dejó colgada la variable, limpiar.
document.addEventListener('turno:cerrado', () => {
  window.__cierrePanelOpenedAtLocal = null;
});



// Momento (local AR) en que se abrió el panel de cierre
window.__cierrePanelOpenedAtLocal = null;
// ===== FACTURADO (panel usuario + encabezado) =====
let __userTotalsTimer = null;

function moneyAR(n) {
  return Number(n || 0).toLocaleString('es-AR',
    { style: 'currency', currency: 'ARS', maximumFractionDigits: 0 });
}

function setUserTotal(text) {
  // Actualiza TODOS los destinos (panel usuario y header si existiera)
  document.querySelectorAll('#up-total, #um-total').forEach(el => {
    el.textContent = text;
  });
}

function startUserTotalsAutoRefresh() {
  stopUserTotalsAutoRefresh();
  __userTotalsTimer = setInterval(() => refreshUserPanelTotalsNow(), 2000);
}
function stopUserTotalsAutoRefresh() {
  if (__userTotalsTimer) { clearInterval(__userTotalsTimer); __userTotalsTimer = null; }
}


(function () {
  const $ = (s) => document.querySelector(s);

  async function fetchJSON(url, opts = {}) {

    const finalOpts = {
      method: opts.method || 'GET',
      credentials: 'include',            // <<<<<<<<<<<< OBLIGATORIO
      headers: {
        'Content-Type': 'application/json',
        ...(opts.headers || {})
      }
    };

    if (opts.body) finalOpts.body = opts.body;

    const r = await fetch(url, finalOpts);

    if (!r.ok) {
      let msg = ''; try { msg = await r.text(); } catch { }
      const err = new Error(msg || `HTTP_${r.status}`);
      err.status = r.status;
      throw err;
    }

    try { return await r.json(); }
    catch { return {}; }
  }

  try {
    window.fetchJSON = fetchJSON;
  } catch { }

  // Ensure any modal that becomes visible has a backdrop element and proper behavior.
  function ensureBackdropForModal(modal) {
    try {
      if (!modal || modal.nodeType !== 1) return;
      // already has a backdrop?
      if (modal.querySelector('.modal-backdrop') || modal.querySelector('.cm-backdrop') || modal.querySelector('.dp-backdrop')) return;
      const bd = document.createElement('div');
      bd.className = 'modal-backdrop';
      // Insert as first child so CSS stacking places it behind the modal card
      modal.insertBefore(bd, modal.firstChild);
      try { bd.style.display = 'block'; bd.style.pointerEvents = 'auto'; } catch { }
      bd.addEventListener('click', (e) => {
        try {
          // generic close: hide the modal
          modal.classList.add('hidden');
          modal.setAttribute('aria-hidden', 'true');
          try { modal.style.display = 'none'; } catch { }
        } catch { }
      });
    } catch { }
  }

  // Observe DOM mutations to auto-add backdrops when modals are added or shown
  try {
    const mo = new MutationObserver((muts) => {
      for (const m of muts) {
        if (m.type === 'childList') {
          for (const n of Array.from(m.addedNodes || [])) {
            try {
              if (n && n.nodeType === 1 && n.classList && n.classList.contains && n.classList.contains('modal')) {
                ensureBackdropForModal(n);
              }
              // if subtree nodes added, check for modals inside
              if (n && n.nodeType === 1) {
                const modals = n.querySelectorAll && n.querySelectorAll('.modal');
                if (modals && modals.length) modals.forEach(ensureBackdropForModal);
              }
            } catch { }
          }
        } else if (m.type === 'attributes') {
          const t = m.target;
          if (t && t.classList && t.classList.contains('modal') && !t.classList.contains('hidden')) {
            ensureBackdropForModal(t);
          }
        }
      }
    });
    mo.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['class'] });

    // Ensure existing visible modals have backdrops
    try { document.querySelectorAll('.modal:not(.hidden)').forEach(ensureBackdropForModal); } catch { }
  } catch { }



  function fmtARS(n) {
    return new Intl.NumberFormat('es-AR', { style: 'currency', currency: 'ARS', maximumFractionDigits: 0 })
      .format(Number(n || 0));
  }
  function fmtMoney(n) { return '$ ' + Number(n || 0).toFixed(0); }
  function parseDBTime(s) { if (!s) return null; const iso = s.includes('T') ? s : s.replace(' ', 'T') + 'Z'; const d = new Date(iso); return isNaN(d) ? null : d; }
  function hhmmss(date) { const p = n => String(n).padStart(2, '0'); return `${p(date.getHours())}:${p(date.getMinutes())}:${p(date.getSeconds())}`; }
  function moneyAR(n) { return Number(n || 0).toLocaleString('es-AR', { style: 'currency', currency: 'ARS' }); }









  function showToast(msg) {
    let host = $('#toast-host');
    if (!host) {
      host = document.createElement('div');
      host.id = 'toast-host';
      Object.assign(host.style, { position: 'fixed', right: '20px', bottom: '80px', zIndex: 9999, display: 'flex', gap: '10px', flexDirection: 'column' });
      document.body.appendChild(host);
    }
    const box = document.createElement('div');
    Object.assign(box.style, { background: 'rgba(20,22,30,.96)', color: '#fff', padding: '10px 14px', borderRadius: '10px', border: '1px solid rgba(255,255,255,.12)' });
    box.textContent = msg; host.appendChild(box); setTimeout(() => box.remove(), 2200);
  }

  // ---------------- Estado sesión/turno ----------------
  let currentUser = null, turnoState = { abierto: false, id: null, inicio_at: null }, ingresosTurno = 0;
  try {
    const raw = sessionStorage.getItem('pos_turno_open');
    const fromStorage = (raw === '1');
    const hasFlag = (typeof window.__clientTurnoOpen === 'boolean');
    window.__clientTurnoOpen = hasFlag ? window.__clientTurnoOpen : fromStorage;
  } catch { }
  let pollTimer = null, elapsedTick = null;

  // ---------------- Login overlay ----------------
  let loginOverlay, loginUser, loginPass, btnLogin, loginErr;

  function _blockOverlayClose(e) { if (e.target === loginOverlay) e.stopPropagation(); }
  function _blockEsc(e) { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); } }

  function toggleLoginOverlay(show = true, force = false) {
    if (!loginOverlay) loginOverlay = document.getElementById('login-overlay');
    if (!loginOverlay) return;
    try {
      if (show && !force && (window.__adminGateOpen || window.__openingTicketAfterGate || window.__suppressLoginOverlay)) {
        return;
      }
    } catch { }

    if (show) {
      // Mostrar login
      try { loginOverlay.classList.remove('hidden'); loginOverlay.setAttribute('aria-hidden', 'false'); } catch { }
      try { loginOverlay.classList.add('modal-class'); } catch { }
      loginOverlay.style.display = 'flex';
      loginOverlay.style.setProperty('z-index', '2147483648', 'important');

      // Backdrop local
      const backdrop = loginOverlay.querySelector('.modal-backdrop');
      if (backdrop) {
        backdrop.style.display = 'block';
        backdrop.style.pointerEvents = 'auto';
        if (!backdrop.dataset.loginBound) {
          backdrop.dataset.loginBound = '1';
          backdrop.addEventListener('click', () => toggleLoginOverlay(false), { capture: true });
        }
      }

      // Optimizar rendering del login overlay
      Object.assign(loginOverlay.style, {
        WebkitFontSmoothing: 'antialiased',
        MozOsxFontSmoothing: 'grayscale',
        backfaceVisibility: 'hidden',
        WebkitBackfaceVisibility: 'hidden',
        transform: 'translate3d(0, 0, 0)',
        willChange: 'contents'
      });
      loginOverlay.style.pointerEvents = 'all';
      try { loginOverlay.style.opacity = '1'; loginOverlay.style.visibility = 'visible'; } catch { }
      try { document.body.style.pointerEvents = 'auto'; document.documentElement.style.pointerEvents = 'auto'; } catch { }

      // Desbloquear todo lo que pudiera bloquear el teclado
      document.body.removeAttribute('inert');
      document.body.style.pointerEvents = 'auto';
      try { document.body.classList.remove('modal-open', 'locked'); } catch { }

      try {
        const tm = document.getElementById('tickets-modal');
        if (tm) {
          tm.classList.add('hidden');
          tm.style.display = 'none';
          tm.setAttribute('aria-hidden', 'true');
        }
      } catch { }

      // Quitar bloqueos globales de otros modales si existieran
      document.querySelectorAll('.um-backdrop, .cm-backdrop, .ag-backdrop, #cm-wrap, .sugg-backdrop, .modal-backdrop')
        .forEach(el => {
          if (!loginOverlay.contains(el)) el.remove();
        });

      try {
        document.querySelectorAll('.modal').forEach(m => {
          if (m.id !== 'login-overlay') {
            m.classList.add('hidden');
            m.style.display = 'none';
            m.setAttribute('aria-hidden', 'true');
          }
        });
      } catch { }

      try {
        const card = document.getElementById('login-card');
        if (card) {
          card.style.setProperty('z-index', '2147483648', 'important');
          Object.assign(card.style, {
            WebkitFontSmoothing: 'antialiased',
            MozOsxFontSmoothing: 'grayscale',
            backfaceVisibility: 'hidden',
            WebkitBackfaceVisibility: 'hidden',
            transform: 'translate3d(0, 0, 0)',
            willChange: 'contents'
          });
        }
      } catch { }

      // Asegurar inputs escribibles
      [loginUser, loginPass].forEach(el => {
        if (!el) return;
        el.disabled = false;
        el.readOnly = false;
        el.style.pointerEvents = 'auto';
        el.style.webkitUserModify = 'read-write';
        el.style.userModify = 'read-write';
      });

      // Foco automático
      loginUser = loginUser || document.getElementById('login-user');
      loginUser?.focus();

      // ESC para cerrar el login
      if (!loginOverlay.dataset.escBound) {
        loginOverlay.dataset.escBound = '1';
        loginOverlay._escHandler = (ev) => {
          if (ev.key === 'Escape') {
            ev.preventDefault();
            toggleLoginOverlay(false);
          }
        };
        document.addEventListener('keydown', loginOverlay._escHandler, { capture: true });
      }

    } else {
      // Ocultar login
      loginOverlay.style.display = 'none';
      try { loginOverlay.classList.add('hidden'); loginOverlay.setAttribute('aria-hidden', 'true'); } catch { }
      try { document.body.style.pointerEvents = ''; document.documentElement.style.pointerEvents = ''; } catch { }

      const backdrop = loginOverlay.querySelector('.modal-backdrop');
      if (backdrop) { backdrop.style.display = 'none'; backdrop.style.pointerEvents = 'none'; }

      try {
        if (loginOverlay._escHandler) {
          document.removeEventListener('keydown', loginOverlay._escHandler, { capture: true });
          loginOverlay._escHandler = null;
        }
        loginOverlay.dataset.escBound = '';
      } catch { }
    }
  }

  try { window.toggleLoginOverlay = toggleLoginOverlay; } catch { }




  function setLoginError(t) {
    if (loginErr) {
      loginErr.textContent = t || '';
      loginErr.style.display = t ? 'block' : 'none';
    }
  }

  function clearLoginError() {
    if (loginErr) {
      loginErr.textContent = '';
      loginErr.style.display = 'none';
    }
  }

  async function doLogin() {
    clearLoginError();

    const username = loginUser.value.trim().toUpperCase();
    const password = loginPass.value.trim();

    if (!username || !password) {
      setLoginError("Completá usuario y contraseña");
      return;
    }

    try {
      const r = await fetch('/api/auth/login', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username, password })
      });

      if (!r.ok) {
        setLoginError("Credenciales inválidas");
        return;
      }

      const data = await r.json();
      currentUser = data.user;
      try { window.__posLastUser = currentUser; sessionStorage.setItem('pos_last_user', JSON.stringify(currentUser || {})); } catch { }

      try { window.APP_USER = currentUser; } catch { }
      try { const prev = window.guard || {}; window.guard = { ...prev, user: currentUser }; } catch { }

      // Si login OK, ocultar overlay
      toggleLoginOverlay(false);


      // Notificar a quien esté esperando login (cierre de caja, etc.)
      document.dispatchEvent(new CustomEvent('app-auth', { detail: 'logged-in' }));

      // Mostrar datos
      showUserBadge(currentUser);
      try { window.__clientTurnoOpen = false; } catch { }
      refreshTurnoStatus();
      startPollers();

    } catch (err) {
      console.error("Error login:", err);
      setLoginError("Error al intentar iniciar sesión");
    }
  }






  async function checkSession() {
    try {
      const r = await fetch('/api/auth/me', { credentials: 'include' });

      if (!r.ok) {
        currentUser = null;
        showUserBadge(null);
        toggleLoginOverlay(false);
        return;
      }

      const data = await r.json();
      const nextUser = data.user;
      // Si el servidor devolvió un usuario 'admin' por error tras volver de admin.html,
      // preservá el usuario real del POS
      const isAdminLike = !!(nextUser && (nextUser.role === 'admin' || String(nextUser.username || '').toUpperCase() === 'ADMINISTRADOR' || nextUser.is_admin === true));
      if (isAdminLike) {
        try {
          const raw = sessionStorage.getItem('pos_last_user');
          const saved = raw ? JSON.parse(raw) : null;
          if (saved && saved.username) currentUser = saved;
          else if (window.__posLastUser && window.__posLastUser.username) currentUser = window.__posLastUser;
          else currentUser = null;
        } catch { currentUser = null; }
      } else {
        currentUser = nextUser;
        try { window.__posLastUser = currentUser; sessionStorage.setItem('pos_last_user', JSON.stringify(currentUser || {})); } catch { }
      }

      try { window.APP_USER = currentUser; } catch { }
      try { const prev = window.guard || {}; window.guard = { ...prev, user: currentUser }; } catch { }

      if (!currentUser) {
        showUserBadge(null);
        try { const prev = window.guard || {}; window.guard = { ...prev, user: null }; } catch { }
        toggleLoginOverlay(false);
        return;
      }

      toggleLoginOverlay(false);
      showUserBadge(currentUser);
      try { window.__clientTurnoOpen = false; } catch { }
      refreshTurnoStatus();
      startPollers();

    } catch {
      currentUser = null;
      try { const prev = window.guard || {}; window.guard = { ...prev, user: null }; } catch { }
      try {
        if (!(window.__adminGateOpen || window.__suppressLoginOverlay || window.__openingTicketAfterGate || window.APP_USER)) {
          toggleLoginOverlay(true, true);
        }
      } catch { }
    }
  }


  async function doLogout() {
    try { await fetchJSON('/api/auth/logout', { method: 'POST' }); } catch { }
    currentUser = null;
    try { window.APP_USER = null; } catch { }
    try { const prev = window.guard || {}; window.guard = { ...prev, user: null }; } catch { }
    stopTurnoTimer();
    closeUserModal();
    hideUserBadge();

    if (loginUser) loginUser.value = '';
    if (loginPass) loginPass.value = '';
    if (loginErr) { loginErr.textContent = ''; loginErr.style.display = 'none'; }

    toggleLoginOverlay(false);
    try { refreshTurnoPill?.(); } catch { }
  }
  async function refreshIngresos() {
    try {
      const r = await fetchJSON('/api/turnos/ingresos/detalle');

      // Derivá "abierto" por ausencia de fin_* (no confíes en .abierto)
      const t = r?.turno || {};
      const abierto = (t && (t.fin_local == null) && (t.fin_utc == null));

      const m = r?.medios || {};
      const fmt = v => Number(v || 0).toLocaleString('es-AR',
        { style: 'currency', currency: 'ARS', maximumFractionDigits: 0 });

      // Horas SIEMPRE del backend (ya locales)
      document.querySelector('#lbl-inicio-turno')
        ?.replaceChildren(document.createTextNode(t.inicio_local || '—'));
      document.querySelector('#lbl-cierre-turno')
        ?.replaceChildren(document.createTextNode(t.fin_local || '—'));
      document.querySelector('#lbl-transcurrido')
        ?.replaceChildren(document.createTextNode(t.transcurrido_hm || '0h 00m'));

      if (!abierto) {
        // Turno cerrado → limpiar totales y dejar Facturado: "—"
        ['#mp-efectivo-monto', '#mp-efectivo-cant',
          '#mp-debito-monto', '#mp-debito-cant',
          '#mp-qr-monto', '#mp-qr-cant', '#mp-total'
        ].forEach(sel => document.querySelector(sel)
          ?.replaceChildren(document.createTextNode('—')));
        setUserTotal('—');
        return;
      }

      // Turno abierto → valores reales (pintá SIEMPRE lo que venga del endpoint)
      document.querySelector('#mp-efectivo-monto')
        ?.replaceChildren(document.createTextNode(fmt(m.efectivo?.suma)));
      document.querySelector('#mp-efectivo-cant')
        ?.replaceChildren(document.createTextNode(Number(m.efectivo?.cant || 0)));
      document.querySelector('#mp-debito-monto')
        ?.replaceChildren(document.createTextNode(fmt(m.debito?.suma)));
      document.querySelector('#mp-debito-cant')
        ?.replaceChildren(document.createTextNode(Number(m.debito?.cant || 0)));
      document.querySelector('#mp-qr-monto')
        ?.replaceChildren(document.createTextNode(fmt(m.qr?.suma)));
      document.querySelector('#mp-qr-cant')
        ?.replaceChildren(document.createTextNode(Number(m.qr?.cant || 0)));
      document.querySelector('#mp-total')
        ?.replaceChildren(document.createTextNode(fmt(r?.total)));

      // Facturado (panel usuario): usar SIEMPRE el total de /detalle
      setUserTotal(fmt(r?.total || 0));

    } catch (e) {


      // 🚫 Si estamos cerrando turno → NO TOCAR NADA
      if (window.__cierrePanelOpenedAtLocal) {
        return;
      }

      // 🚫 Si hubo 401 → NO activar login durante cierre
      if (e?.status === 401) {
        // NO ABRIR LOGIN
      }


      // Sólo si el turno YA estaba cerrado, no durante el cierre
      if (window.turnoState && window.turnoState.abierto === false) {
        setUserTotal('—');
      }
    }
  }




  // ---------------- Header: botón TURNO / CAJA ----------------
  const btnUser = document.getElementById('btn-user');
  const userNameEl = document.getElementById('user-name');
  const cajaToggleBtn = document.getElementById('btn-caja-toggle');
  let lastCajaOpen = null;

  function readArqueosPendientes() {
    try {
      const raw = localStorage.getItem('pos_arqueos_pendientes');
      if (!raw) return [];
      const arr = JSON.parse(raw);
      if (!Array.isArray(arr)) return [];
      return arr;
    } catch {
      return [];
    }
  }

  function writeArqueosPendientes(list) {
    try {
      localStorage.setItem('pos_arqueos_pendientes', JSON.stringify(list || []));
    } catch { }
  }

  function clearAllArqueosLocal() {
    try { localStorage.removeItem('pos_arqueos_pendientes'); } catch { }
    try { localStorage.removeItem('pos_arqueos_detalle'); } catch { }
    try {
      const keys = Object.keys(localStorage);
      for (const k of keys) {
        if (k && k.startsWith('pos_arqueo_nota_')) {
          try { localStorage.removeItem(k); } catch { }
        }
      }
    } catch { }
    try { refreshArqueoBadge(); } catch { }
    try { updateUserModal?.(); } catch { }
  }

  function removeArqueoPendiente(cajaId) {
    const idNum = Number(cajaId || 0);
    if (!idNum) return;
    const list = readArqueosPendientes();
    const next = list.filter(item => {
      const v = (item && typeof item === 'object' && item.id != null) ? item.id : item;
      return Number(v || 0) !== idNum;
    });
    writeArqueosPendientes(next);
    try { refreshArqueoBadge(); } catch { }
    try { updateUserModal?.(); } catch { }
  }

  function readArqueosDetalle() {
    try {
      const raw = localStorage.getItem('pos_arqueos_detalle');
      if (!raw) return [];
      const arr = JSON.parse(raw);
      if (!Array.isArray(arr)) return [];
      return arr;
    } catch {
      return [];
    }
  }

  function writeArqueosDetalle(list) {
    try {
      localStorage.setItem('pos_arqueos_detalle', JSON.stringify(list || []));
    } catch { }
  }

  function refreshArqueoBadge() {
    const badge = document.getElementById('arqueo-badge');
    if (!badge) return;
    const hasUser = !!currentUser;
    if (!hasUser) {
      badge.textContent = '';
      badge.classList.remove('show');
      return;
    }
    const pend = readArqueosPendientes();
    const detList = readArqueosDetalle();
    const uname = (currentUser?.full_name || currentUser?.username || '').toString().trim().toUpperCase();
    let count = 0;
    for (const raw of pend) {
      const id = Number((raw && raw.id != null) ? raw.id : raw) || 0;
      if (!id) continue;
      const det = detList.find(it => Number(it && it.id) === id) || null;
      if (uname && det && det.usuario) {
        const uDet = String(det.usuario || '').trim().toUpperCase();
        if (uDet && uDet !== uname) continue;
      }
      count++;
    }
    if (count > 0) {
      badge.textContent = String(count);
      badge.classList.add('show');
    } else {
      badge.textContent = '';
      badge.classList.remove('show');
    }
  }

  function addArqueoPendiente(cajaId, meta) {
    const idNum = Number(cajaId || 0);
    if (!idNum) return;
    const list = readArqueosPendientes();
    const exists = list.some(item => Number((item && item.id) != null ? item.id : item) === idNum);
    if (!exists) {
      list.push({ id: idNum, createdAt: Date.now() });
      writeArqueosPendientes(list);
    }
    if (meta && typeof meta === 'object') {
      const detList = readArqueosDetalle();
      const base = {
        id: idNum,
        esperado: Number(meta.esperado || meta.expectedBase || 0) || 0,
        total: Number(meta.total || 0) || 0,
        proveedores: Number(meta.proveedores || 0) || 0,
        salidas: Number(meta.salidas || 0) || 0,
        debito: Number(meta.debito || 0) || 0,
        qr: Number(meta.qr || 0) || 0,
        inicioLocal: meta.inicioLocal || '',
        cierreLocal: meta.cierreLocal || '',
        fecha: meta.fecha || '',
        usuario: meta.usuario || '',
        contado: Number(meta.contado || 0) || 0,
        notas: meta.notas || '',
        updatedAt: Date.now()
      };
      const idx = detList.findIndex(it => Number(it && it.id) === idNum);
      if (idx >= 0) detList[idx] = { ...detList[idx], ...base };
      else detList.push(base);
      writeArqueosDetalle(detList);
    }
    try { refreshArqueoBadge(); } catch { }
  }

  async function openLastArqueoFromUserPanel() {
    let uname = '';
    try {
      const u = window.APP_USER || currentUser || null;
      if (u && (u.full_name || u.username)) {
        uname = String(u.full_name || u.username || '').trim().toUpperCase();
      } else {
        try {
          const raw = sessionStorage.getItem('pos_last_user');
          const saved = raw ? JSON.parse(raw) : null;
          if (saved && saved.username) {
            uname = String(saved.username || '').trim().toUpperCase();
          }
        } catch { }
      }
    } catch { }
    let rows = [];
    let anyData = false;
    let detList = [];
    try {
      detList = readArqueosDetalle();
      if (!Array.isArray(detList)) detList = [];
    } catch (e) { }
    try {
      const now = new Date();
      const toDate = now.toISOString().slice(0, 10);
      const past = new Date(now.getTime() - 365 * 24 * 60 * 60 * 1000);
      const fromDate = past.toISOString().slice(0, 10);
      let url = `/api/stats/cajas?from=${encodeURIComponent(fromDate)}&to=${encodeURIComponent(toDate)}`;
      let resp = null;
      try {
        resp = await fetchJSON(url);
      } catch (e) { }
      const list = Array.isArray(resp) ? resp : (resp && Array.isArray(resp.cajas) ? resp.cajas : []);
      if (Array.isArray(list) && list.length) {
        anyData = true;
        rows = list.filter(c => {
          if (!c) return false;
          const idNum = Number(c.id || 0) || 0;
          if (!idNum) return false;
          const u = String(c.user || '').trim().toUpperCase();
          if (uname && u && u !== uname) return false;
          return true;
        }).map(c => {
          const idNum = Number(c.id || 0) || 0;
          const meta = detList.find(it => Number(it && it.id) === idNum) || null;
          const fecha = meta && meta.fecha ? String(meta.fecha) : (c.fin_local || c.inicio_local || c.fin_at || c.inicio_at || '');
          const total = meta && meta.total != null ? meta.total : c.total;
          return {
            id: idNum,
            user: c.user,
            fecha,
            total: Number(total || 0) || 0
          };
        });
      }
    } catch (e) { }
    if (!rows.length && Array.isArray(detList) && detList.length) {
      anyData = true;
      let candidates = detList;
      if (uname) {
        const filtered = detList.filter(it => {
          const u = String(it && it.usuario || '').trim().toUpperCase();
          return u && u === uname;
        });
        if (filtered.length) candidates = filtered;
      }
      rows = candidates.map(it => {
        const idNum = Number(it && it.id) || 0;
        if (!idNum) return null;
        return {
          id: idNum,
          user: it.usuario || '',
          fecha: it.fecha || '',
          total: Number(it.total || 0) || 0
        };
      }).filter(Boolean);
    }
    if (!rows.length) {
      if (!anyData) {
        try {
          if (typeof showToast === 'function') showToast('No hay arqueos de caja guardados');
          else alert('No hay arqueos de caja guardados');
        } catch (e) { }
      }
      return;
    }
    try {
      const prev = document.getElementById('arqueos-list-wrap');
      if (prev && prev.parentNode) prev.parentNode.removeChild(prev);
    } catch (e) { }
    let titleUser = '';
    try {
      titleUser = uname ? uname : '';
    } catch (e) { }
    const host = document.createElement('div');
    host.id = 'arqueos-list-wrap';
    host.className = 'cm-backdrop';
    // Ordenar por ID descendente (la última caja confirmada arriba)
    const sortedRows = rows.sort((a, b) => Number(b.id || 0) - Number(a.id || 0));
    const itemsHtml = sortedRows.map((r, idx) => {
      const fecha = r.fecha || '';
      const totalTxt = fmtARS(r.total || 0);
      const userBadge = r.user ? `<span class="arq-hist-user">${r.user}</span>` : '';
      return `<button class="arq-hist-row" data-id="${String(r.id)}">
        <div class="arq-hist-num">#${String(r.id)}</div>
        <div class="arq-hist-info">
          <div class="arq-hist-date">${fecha || 'Sin fecha'}</div>
          ${userBadge}
        </div>
        <div class="arq-hist-total">${totalTxt}</div>
        <div class="arq-hist-arrow">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="9 18 15 12 9 6"></polyline></svg>
        </div>
      </button>`;
    }).join('');

    host.innerHTML = `
      <div class="cm-card" role="dialog" aria-modal="true" aria-label="Arqueos de usuario" style="width:min(560px,94vw);max-width:94vw;display:flex;flex-direction:column;max-height:82vh;border-radius:20px;overflow:hidden;">
        <div class="cm-hd" style="gap:12px;">
          <div style="display:flex;align-items:center;gap:12px;">
            <div style="width:38px;height:38px;border-radius:10px;background:rgba(99,102,241,0.2);border:1px solid rgba(99,102,241,0.35);display:flex;align-items:center;justify-content:center;font-size:1.2rem;">📋</div>
            <div>
              <div class="cm-title" style="font-size:1.1rem!important;">Historial de arqueos</div>
              ${titleUser ? `<div style="font-size:0.78rem;color:rgba(255,255,255,0.65);margin-top:1px;">${titleUser}</div>` : ''}
            </div>
          </div>
          <button id="cm-arq-close" class="cm-btn" style="background:rgba(255,255,255,0.1);border:none;color:white;width:34px;height:34px;padding:0;border-radius:8px;font-size:1.1rem;">✕</button>
        </div>
        <div style="padding:12px 16px 4px;font-size:0.8rem;opacity:0.55;">
          ${sortedRows.length} arqueo${sortedRows.length !== 1 ? 's' : ''} encontrado${sortedRows.length !== 1 ? 's' : ''}
        </div>
        <div class="cm-bd" style="padding:8px 16px 16px;flex:1;min-height:0;overflow-y:auto;">
          <div id="cm-arq-list" style="display:flex;flex-direction:column;gap:6px;">
            ${itemsHtml}
          </div>
        </div>
        <div class="cm-ft" style="display:flex;justify-content:flex-end;gap:8px;padding:12px 16px;">
          <button id="cm-arq-cancel" class="cm-btn">Cerrar</button>
        </div>
      </div>
      <style>
        .arq-hist-row {
          display:grid;
          grid-template-columns:52px 1fr auto 28px;
          align-items:center;
          gap:10px;
          padding:10px 14px;
          background:var(--input-bg, rgba(255,255,255,0.04));
          border:1px solid var(--border, rgba(255,255,255,0.08));
          border-radius:12px;
          cursor:pointer;
          color:var(--text, #e2e8f0);
          text-align:left;
          transition:all 0.15s ease;
        }
        .arq-hist-row:hover {
          background:color-mix(in oklab, var(--primary, #6366f1) 12%, var(--input-bg, rgba(255,255,255,0.04)) 88%);
          border-color:color-mix(in oklab, var(--primary, #6366f1) 35%, var(--border, rgba(255,255,255,0.08)) 65%);
          transform:translateX(3px);
        }
        .arq-hist-num {
          font-weight:800;
          font-size:0.95rem;
          color:var(--primary, #818cf8);
          text-align:center;
        }
        .arq-hist-info {
          display:flex;
          flex-direction:column;
          gap:3px;
          min-width:0;
        }
        .arq-hist-date {
          font-size:0.85rem;
          font-weight:500;
          color:var(--text, #e2e8f0);
        }
        .arq-hist-user {
          display:inline-block;
          font-size:0.7rem;
          font-weight:600;
          background:rgba(99,102,241,0.15);
          color:var(--primary, #818cf8);
          padding:1px 8px;
          border-radius:6px;
          width:fit-content;
        }
        .arq-hist-total {
          font-weight:800;
          font-size:1.05rem;
          color:var(--text, #e2e8f0);
          white-space:nowrap;
        }
        .arq-hist-arrow {
          opacity:0.3;
          transition:all 0.15s ease;
          display:flex;
          align-items:center;
        }
        .arq-hist-row:hover .arq-hist-arrow {
          opacity:1;
          transform:translateX(3px);
          color:var(--primary, #818cf8);
        }
        [data-theme="light"] .arq-hist-row {
          background:#ffffff;
          border-color:#e5e7eb;
        }
        [data-theme="light"] .arq-hist-row:hover {
          background:#f0f0ff;
          border-color:#c7d2fe;
        }
        [data-theme="light"] .arq-hist-total {
          color:#1e293b;
        }
        [data-theme="light"] .arq-hist-user {
          background:rgba(79,70,229,0.1);
          color:#4f46e5;
        }
      </style>
    `;
    document.body.appendChild(host);
    const close = () => {
      try {
        const el = document.getElementById('arqueos-list-wrap');
        if (el && el.parentNode) el.parentNode.removeChild(el);
      } catch (e) { }
    };
    host.addEventListener('click', e => {
      if (e.target === host) close();
    });
    const btnClose = host.querySelector('#cm-arq-close');
    if (btnClose) btnClose.addEventListener('click', e => { e.preventDefault(); close(); });
    const btnCancel = host.querySelector('#cm-arq-cancel');
    if (btnCancel) btnCancel.addEventListener('click', e => { e.preventDefault(); close(); });
    const listEl = host.querySelector('#cm-arq-list');
    if (listEl) {
      listEl.querySelectorAll('.arq-hist-row').forEach(btn => {
        btn.addEventListener('click', e => {
          e.preventDefault();
          const idAttr = btn.getAttribute('data-id');
          const idNum = Number(idAttr || 0) || 0;
          if (!idNum) return;
          try {
            if (typeof window.openArqueoCajaModal === 'function') {
              window.openArqueoCajaModal(idNum, { autoPreviewOnly: true });
            }
          } catch (err) { }
        });
      });
    }
  }

  try { window.refreshArqueoBadge = refreshArqueoBadge; } catch { }
  try { window.addArqueoPendiente = addArqueoPendiente; } catch { }
  try { window.removeArqueoPendiente = removeArqueoPendiente; } catch { }
  try { window.clearAllArqueosLocal = clearAllArqueosLocal; } catch { }
  try { window.openLastArqueoFromUserPanel = openLastArqueoFromUserPanel; } catch { }

  function setCajaOpen(flag) {
    const v = !!flag;
    window.__cajaOpen = v;
    try { localStorage.setItem('pos_caja_open', v ? '1' : '0'); } catch { }
    try { refreshCajaToggleButton?.(); } catch { }
  }

  try {
    window.setCajaOpen = setCajaOpen;
  } catch { }

  function refreshCajaToggleButton() {
    if (!cajaToggleBtn) return;
    const abierto = !!window.__cajaOpen;
    cajaToggleBtn.classList.toggle('caja-open', abierto);
    cajaToggleBtn.classList.toggle('caja-closed', !abierto);
    cajaToggleBtn.setAttribute('aria-pressed', abierto ? 'true' : 'false');
    cajaToggleBtn.title = abierto ? 'Cerrar caja' : 'Abrir caja';
    cajaToggleBtn.setAttribute('aria-label', abierto ? 'Cerrar caja' : 'Abrir caja');
    const label = cajaToggleBtn.querySelector('.caja-label');
    if (label) label.textContent = abierto ? 'Caja abierta' : 'Caja cerrada';
  }

  async function syncCajaStatusFromServer() {
    try {
      const st = await fetchJSON('/api/caja/status');
      const caja = st?.caja || null;
      const abierta = !!(st?.abierta || (caja && !caja.fin_at));
      window.__cajaOpen = abierta;
      lastCajaOpen = abierta;
      try { refreshCajaToggleButton?.(); } catch { }
      return abierta;
    } catch (e) {
      console.error('caja/status error:', e);
      return !!window.__cajaOpen;
    }
  }
  window.syncCajaStatusFromServer = syncCajaStatusFromServer;

  function showUserBadge(user) {
    if (!btnUser) return;

    if (!user) {
      userNameEl.textContent = 'INICIAR SESIÓN';
      btnUser.classList.remove('hidden');
      try { refreshArqueoBadge(); } catch { }
      return;
    }

    userNameEl.textContent = ((user.full_name || user.username || '') + '').toUpperCase();
    btnUser.classList.remove('hidden');
    refreshTurnoPill();
    refreshCajaToggleButton();
    try { refreshArqueoBadge(); } catch { }
  }

  function hideUserBadge() {
    if (!btnUser) return;

    userNameEl.textContent = 'INICIAR SESIÓN';
    btnUser.classList.remove('hidden');
    refreshCajaToggleButton();
    try { refreshArqueoBadge(); } catch { }
  }

  // Refresca el estado del turno y sincroniza toda la UI relacionada
  async function refreshTurnoStatus() {
    if (!turnoState.abierto) {
      // Si el turno está cerrado, evitar refrescos profundos
      stopUserTotalsAutoRefresh();
    }
    window.turnoState = window.turnoState || {};
    try {
      const st = await fetchJSON('/api/turnos/status');
      const t = st?.turno || {};
      const abiertoSrv = !!(st?.abierto ?? t?.abierto ?? (t && (t.fin_at == null)));
      turnoState.abierto = abiertoSrv;
      turnoState.id = t.id ?? null;
      turnoState.inicio_local = t.inicio_local || t.inicio_at_local || null;
      turnoState.inicio_utc = t.inicio_utc || null;
      turnoState.inicio_at = t.inicio_at || t.inicio || null;
      try { window.__clientTurnoOpen = abiertoSrv; } catch { }
      try {
        const caja = st?.caja || null;
        const abiertaCaja = !!(caja && caja.abierta && !caja.fin_at);
        window.__cajaOpen = abiertaCaja;
        lastCajaOpen = abiertaCaja;
      } catch { }
    } catch (e) {
      console.error('turnos/status error:', e);
      try {
        if (e && (e.status === 401 || String(e.message || '').includes('401'))) {
          await doLogout();
          return;
        }
      } catch { }
      turnoState = { abierto: false, id: null, inicio_local: null, inicio_utc: null, inicio_at: null };
    }

    try { await refreshIngresos(); } catch (e) { console.error('refreshIngresos error:', e); }
    try { refreshTurnoPill?.(); } catch { }
    try { updateUserModal?.(); } catch { }
    try { refreshCajaToggleButton?.(); } catch { }

    // === Total "Facturado" ===
    try {
      if (window.turnoState?.abierto) {
        await refreshUserPanelTotalsNow(); // pinta YA el total real
        startUserTotalsAutoRefresh();      // y lo mantiene actualizado
      } else {
        stopUserTotalsAutoRefresh();
        setUserTotal('—');                 // sin valores si está cerrado
      }
    } catch (e) {
      console.error('user total/ticker error:', e);
      if (!window.turnoState?.abierto) setUserTotal('—');
    }
  }









  async function refreshTurnoPill() {
    const dot = document.getElementById('turno-dot');
    try {
      const hasUser = !!currentUser;
      const cajaAbierta = !!window.__cajaOpen;
      if (!dot) return;
      dot.classList.remove('open', 'closed');
      dot.style.background = '';
      dot.style.boxShadow = '';
      if (!hasUser) return;
      if (cajaAbierta) {
        dot.classList.add('open');
        dot.style.background = '#2ecc71';
        dot.style.boxShadow = '0 0 0 3px rgba(46,204,113,.18), 0 0 10px rgba(46,204,113,.55) inset';
      } else {
        dot.classList.add('closed');
        dot.style.background = '#e74c3c';
        dot.style.boxShadow = '0 0 0 3px rgba(231,76,60,.18), 0 0 10px rgba(231,76,60,.55) inset';
      }
    } catch {
      if (dot) {
        dot.classList.remove('open', 'closed');
        dot.style.background = '';
        dot.style.boxShadow = '';
      }
    }
  }


  // ---------------- Footer: total (compatibilidad) ----------------
  function _getTurnoTotalEl() {
    return document.getElementById('turno-total')
      || document.getElementById('turno-total-footer')
      || document.querySelector('[data-turno-total]');
  }
  async function refreshTurnoTotalFooterLocal() {
    const el = _getTurnoTotalEl();
    if (!el) return;
    try {
      const r = await fetch('/api/turnos/ingresos/detalle', { credentials: 'include' });
      const d = await r.json().catch(() => ({}));
      el.textContent = fmtARS(d?.total || 0);
    } catch { }
  }
  function bumpTurnoTotal() {
    try {
      if (typeof window.refreshTurnoTotalFooter === 'function') window.refreshTurnoTotalFooter();
      else refreshTurnoTotalFooterLocal();
    } catch { }
  }
  let _turnoTotalTimer = null;
  function startTurnoTotalTickerLocal() {
    if (_turnoTotalTimer) clearInterval(_turnoTotalTimer);
    bumpTurnoTotal();
    _turnoTotalTimer = setInterval(bumpTurnoTotal, 2000);
  }

  if (cajaToggleBtn) {
    refreshCajaToggleButton();
    cajaToggleBtn.addEventListener('click', async (e) => {
      e.preventDefault();
      try {
        const abierta = !!window.__cajaOpen;
        if (!abierta) {
          if (!currentUser) {
            try { showToast('Iniciá sesión para abrir la caja'); } catch { }
            try { toggleLoginOverlay(true, true); } catch { }
            return;
          }
          let inicioCaja = '';
          try {
            inicioCaja = nowLocalAR();
          } catch {
            try {
              inicioCaja = new Date().toLocaleString('es-AR');
            } catch {
              inicioCaja = '';
            }
          }
          const inicioCajaStr = String(inicioCaja || '').trim();
          let inicioFecha = inicioCajaStr;
          let inicioHora = '';
          try {
            const partes = inicioCajaStr.split(' ');
            if (partes.length > 1) {
              inicioFecha = partes[0];
              inicioHora = partes.slice(1).join(' ');
            }
          } catch { }
          const inicioCajaHtml = inicioCajaStr
            ? `<div style="text-align:center;"><strong>Inicio:</strong><div style="margin-top:4px;">${inicioHora || inicioFecha}</div>${inicioHora ? `<div style="font-size:13px;opacity:.85;margin-top:2px;">${inicioFecha}</div>` : ''}</div>`
            : '';
          const msg = `
            <div style="text-align:left;display:flex;flex-direction:column;gap:6px;">
              ${inicioCajaHtml}
            </div>
            <div style="margin-top:14px;text-align:center;">¿Abrir caja?</div>
          `;
          const ok = (typeof window.confirmModal === 'function')
            ? await window.confirmModal(msg)
            : true;
          if (!ok) return;
          try {
            const r = await fetchJSON('/api/caja/abrir', { method: 'POST' });
            if (!r || r.ok === false) {
              showToast('No se pudo abrir la caja');
              return;
            }
            setCajaOpen(true);
            try { localStorage.setItem('pos_caja_inicio_local', inicioCaja); } catch { }
          } catch (err) {
            console.error('caja/abrir error', err);
            showToast('No se pudo abrir la caja');
            return;
          }
        } else {
          if (typeof window.openCierreCajaModal === 'function') {
            await window.openCierreCajaModal();
          } else {
            console.error('openCierreCajaModal no disponible en window');
            try { showToast('No se pudo abrir el modal de cierre de caja'); } catch { }
          }
        }
      } catch (e2) {
        console.error('toggle caja', e2);
        try { showToast('No se pudo cambiar el estado de la caja'); } catch { }
      } finally {
        try { refreshCajaToggleButton(); } catch { }
      }
    });
  }

  // ---------------- Abrir / Cerrar turno (sin cambiar firmas) ----------------
  async function openTurno() {
    try {
      if (!window.__cajaOpen) {
        showToast('No se puede abrir un turno con la caja cerrada');
        try {
          if (cajaToggleBtn) cajaToggleBtn.focus?.();
        } catch { }
        return;
      }

      const r = await fetchJSON('/api/turnos/abrir', { method: 'POST' });
      showToast('Turno abierto');

      turnoState.abierto = true;
      turnoState.id = r?.turno?.id ?? turnoState.id ?? null;
      // usar SIEMPRE el campo DB
      turnoState.inicio_at = r?.turno?.inicio_at || r?.turno?.inicio || new Date().toISOString();

      try {
        sessionStorage.setItem('pos_turno_open', '1');
        if (turnoState.id != null) sessionStorage.setItem('pos_turno_id', String(turnoState.id));
        const il = r?.turno?.inicio_local || turnoState.inicio_local || '';
        if (il) sessionStorage.setItem('pos_turno_inicio_local', String(il));
        window.__clientTurnoOpen = true;
      } catch { }

      // cerrar el panel para no bloquear UI de fondo
      try { closeUserModal?.(); } catch { }

      refreshTurnoPill();
      bumpTurnoTotal();

      // avisar al resto de la app
      document.dispatchEvent(new CustomEvent('turno:abierto'));

      await refreshTurnoStatus();
      refreshUserPanelTotalsNow(); // si reabrís el panel, impacta al toque
    } catch (e) {
      console.error('openTurno error', e);
      showToast('No se pudo abrir el turno');
      await refreshTurnoStatus();
    }
  }


  async function closeTurno() {
    document.querySelectorAll('.modal-backdrop, .cm-backdrop, .um-backdrop, .ag-backdrop')
      .forEach(e => e.remove());

    try {
      const st = await fetchJSON('/api/turnos/status');
      const abierto = !!(st?.abierto || st?.turno?.abierto);
      if (!abierto) { showToast('No hay turno abierto'); return; }
      const cajaAbierta = !!(st?.caja && st.caja.abierta && !st.caja.fin_at);
      if (!cajaAbierta) {
        showToast('No se puede cerrar turno con la caja cerrada');
        return;
      }
    } catch { }

    try {
      const r = await fetchJSON('/api/turnos/cerrar', { method: 'POST' });
      const totalCierre = r?.cierre?.total ?? 0;
      showToast('Turno cerrado. Total: ' + moneyAR(totalCierre));
    } catch (e) {
      try {
        const rf = await fetchJSON('/api/turnos/cerrar/forzar', { method: 'POST' });
        const totalCierre = rf?.cierre?.total ?? 0;
        showToast('Turno cerrado. Total: ' + moneyAR(totalCierre));
      } catch (e2) {
        console.error('closeTurno error', e2);
        showToast('No se pudo cerrar el turno');
        return;
      }
    }


    stopTurnoTimer();
    stopPollers();

    window.__cierrePanelOpenedAtLocal = null;

    // 🔥 FIX: Esta línea era la que rompía todo
    // updateFooter({ modificando: null, userLabel: null });

    // Reemplazo correcto
    try {
      refreshTurnoPill?.();
    } catch { }


    try {
      refreshTurnoPill?.();
    } catch { }

    // Desbloqueo general de UI
    document.body.removeAttribute('inert');
    document.body.style.pointerEvents = 'auto';

    // Estado inmediato: marcar turno como CERRADO en el cliente
    try {
      if (typeof turnoState === 'object') {
        turnoState.abierto = false;
        turnoState.id = null;
      }
    } catch { }

    try {
      sessionStorage.removeItem('pos_turno_open');
      sessionStorage.removeItem('pos_turno_id');
      sessionStorage.removeItem('pos_turno_inicio_local');
      window.__clientTurnoOpen = false;
    } catch { }

    document.querySelectorAll('input,textarea,select').forEach(el => {
      const id = String(el.id || '');
      if (id === 'ticket-no') {
        el.disabled = true;
        el.readOnly = true;
        el.style.pointerEvents = 'none';
        el.style.userModify = 'none';
        return;
      }
      el.disabled = false;
      el.readOnly = false;
      el.style.pointerEvents = 'auto';
      el.style.userModify = 'read-write';
    });

    document.dispatchEvent(new CustomEvent('turno:cerrado'));

    try {
      await doLogout();
    } catch { }

    try {
      toggleLoginOverlay(true, true);
    } catch { }
  }











  // ---------------- Modal centrado (Panel usuario + Gate admin) ----------------
  let userModal = null;
  let _userPanelTimer = null; // auto-refresh del total REAL mientras el panel está abierto

  function ensureModalStyles() {
    if (document.getElementById('guard-styles')) return;
    const style = document.createElement('style'); style.id = 'guard-styles'; style.textContent = `
      .um-backdrop{ z-index:100010; backdrop-filter: blur(8px); background: rgba(0,0,0,0.5); display: flex; align-items: center; justify-content: center; position: fixed; inset: 0; opacity:0; transition:opacity .3s cubic-bezier(0.4, 0, 0.2, 1)}
      .um-backdrop.show{opacity:1}
      .um-card{position:relative;z-index:100011;width:min(480px,92vw);background: linear-gradient(145deg, rgba(30, 41, 59, 0.98), rgba(15, 23, 42, 0.95));color:#fff;border:1px solid rgba(255,255,255,0.1);border-radius:24px;box-shadow: 0 25px 50px -12px rgba(0, 0, 0, 0.5);overflow:hidden;}
      .um-card{transform:scale(.95);opacity:0;transition:transform .3s cubic-bezier(0.34, 1.56, 0.64, 1), opacity .3s ease}
      .um-backdrop.show .um-card{transform:scale(1);opacity:1}
      .um-hd{padding:24px; border-bottom: 1px solid rgba(255,255,255,0.05); background: linear-gradient(to bottom, rgba(255,255,255,0.03), transparent); display: flex; flex-direction: column; gap: 12px;}
      .um-tt-row{display:flex; align-items:center; justify-content:space-between;}
      .um-tt{font-weight:900;font-size:1.2rem;letter-spacing:-0.01em;}
      .um-badge{display:inline-flex;align-items:center;gap:10px;padding:10px 16px;border-radius:14px;background:rgba(255,255,255,0.05);border:1px solid rgba(255,255,255,0.1);font-weight:700;color:#fff}
      .um-dot{width:10px;height:10px;border-radius:50%;box-shadow: 0 0 10px currentColor}
      .um-icon-btn{background:rgba(255,255,255,0.05);border:1px solid rgba(255,255,255,0.1);color:#fff;font-size:16px;padding:8px;border-radius:10px;cursor:pointer;transition:all 0.2s ease; display: flex; align-items:center; justify-content:center;}
      .um-icon-btn:hover{background:rgba(255,255,255,0.1); transform: translateY(-1px)}
      .um-bd{padding:24px;display:grid;gap:12px;}
      .um-row{display:flex;align-items:center;justify-content:space-between;padding:14px 16px;background:rgba(0,0,0,0.2);border:1px solid rgba(255,255,255,0.03);border-radius:16px;color:#fff}
      .um-k{font-size:0.7rem; font-weight:700; text-transform:uppercase; letter-spacing:0.05em; color:rgba(255,255,255,0.4)}
      .um-v{font-weight:800; font-size:0.95rem; color:rgba(255,255,255,0.9)}
      .um-total{font-size:24px;font-weight:900;color:var(--primary)}
      .um-ft{padding:20px 24px; background: rgba(0,0,0,0.1); border-top: 1px solid rgba(255,255,255,0.05); display: flex; gap: 12px; align-items: center;}
      .um-ft-left{flex-shrink:0}
      .um-ft-right{display:flex;gap:10px;flex:1; justify-content: flex-end;}
      .um-btn{padding:12px 18px;border-radius:14px;border:1px solid rgba(255,255,255,0.1);background:rgba(255,255,255,0.05);color:#fff;font-weight:700;cursor:pointer;transition:all 0.2s ease; font-size:0.9rem;}
      .um-btn:hover{background:rgba(255,255,255,0.1); transform: translateY(-1px); box-shadow: 0 4px 12px rgba(0,0,0,0.2)}
      .um-btn.primary{background: linear-gradient(135deg, var(--primary), #4f46e5);border:none;color:#fff; box-shadow: 0 4px 15px rgba(99,102,241,0.3)}
      .um-btn.warn{background: linear-gradient(135deg, #f59e0b, #d97706);border:none;color:#fff}
      .um-btn.danger{background: linear-gradient(135deg, #ef4444, #dc2626);border:none;color:#fff}
      
      [data-theme="light"] .um-card { background: linear-gradient(145deg, #ffffff, #f1f5f9); color: #1e293b; border-color: #e2e8f0; }
      [data-theme="light"] .um-hd { border-bottom-color: #f1f5f9; }
      [data-theme="light"] .um-badge { background: #f8fafc; border-color: #e2e8f0; color: #1e293b; }
      [data-theme="light"] .um-row { background: #f8fafc; border-color: #f1f5f9; color: #1e293b; }
      [data-theme="light"] .um-k { color: #64748b; }
      [data-theme="light"] .um-v { color: #334155; }
      [data-theme="light"] .um-btn { background: #fff; border-color: #e2e8f0; color: #475569; }
      [data-theme="light"] .um-btn:hover { background: #f8fafc; color: #1e293b; }
      [data-theme="light"] .um-btn.danger { background: #ef4444; color: #fff; }
      [data-theme="light"] .um-icon-btn { background: #f1f5f9; border-color: #e2e8f0; color: #64748b; }
      [data-theme="light"] .um-icon-btn:hover { background: #e2e8f0; color: #1e293b; }

      /* Admin gate */
      .dr-backdrop{ /* Inherits from unified style in pos.css */ z-index:100012}
      .dr-card{position:relative;width:min(860px,94vw);background:var(--panel);color:var(--text);border:1px solid var(--border);border-radius:16px;box-shadow:var(--shadow-1);overflow:hidden}
      .dr-hd{display:flex;align-items:center;justify-content:space-between;padding:12px 14px;border-bottom:1px solid var(--border);background:color-mix(in oklab, var(--panel) 96%, white 4%)}
      .dr-title{font-weight:900}
      .dr-ft{display:flex;gap:10px;justify-content:space-between;padding:12px 14px;border-top:1px solid var(--border);background:color-mix(in oklab, var(--panel) 96%, white 4%)}
      .dr-btn{padding:10px 14px;border-radius:12px;border:1px solid var(--border);background:transparent;color:var(--text);font-weight:800;cursor:pointer}
      .dr-hud{position:absolute;top:10px;right:12px;display:flex;gap:12px;align-items:center;font-weight:900}
      .dr-msg{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;font-size:28px;font-weight:900;color:var(--text)}
      .dr-canvas{display:block;width:100%;height:320px;background:transparent}
      .dr-ft-buttons{display:flex;gap:10px;align-items:center}
      .dr-leader{display:flex;flex-direction:column;gap:4px;padding:4px 8px;font-size:13px;min-width:0;max-width:50%}
      .dr-leader-title{font-weight:800;opacity:.8}
      .dr-leader-list{display:flex;flex-direction:column;gap:2px}
      .dr-leader-row{display:flex;align-items:center;justify-content:space-between;gap:6px}
      .dr-leader-pos{width:22px;opacity:.7}
      .dr-leader-name{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
      .dr-leader-score{font-weight:800}
      .dr-leader-empty{font-size:12px;opacity:.7}
      .ag-backdrop{ /* Inherits from unified style in pos.css */ z-index:999999;}
      .ag-card{width:min(520px,92vw);background:var(--panel);color:var(--text);border:1px solid var(--border);border-radius:16px;box-shadow:var(--shadow-1);overflow:hidden;font-family:system-ui,-apple-system,Segoe UI,Roboto,Noto Sans,Ubuntu,Cantarell,"Helvetica Neue",Arial,sans-serif}
      .ag-hd{display:flex;align-items:center;gap:10px;padding:14px 16px;border-bottom:1px solid var(--border);background:color-mix(in oklab, var(--panel) 96%, white 4%)}
      .ag-icon{font-size:20px;line-height:1}
      .ag-title{font-weight:900;font-size:18px}
      .ag-bd{padding:16px;font-size:15px;line-height:1.5}
      .ag-bd strong{font-weight:900}
      .ag-ft{display:flex;gap:10px;justify-content:flex-end;padding:12px 16px;border-top:1px solid var(--border);background:color-mix(in oklab, var(--panel) 96%, white 4%)}
      .ag-input{width:100%;padding:10px;border-radius:10px;border:1px solid var(--border);background:var(--input-bg);color:var(--text);}
      .ag-err{color:var(--danger);margin-top:6px;display:none;}
      .ag-btn{padding:10px 14px;border-radius:12px;border:1px solid var(--border);background:transparent;color:var(--text);font-weight:800;cursor:pointer}
      .ag-btn.primary{background:var(--primary);border-color:color-mix(in oklab, var(--primary) 60%, black 4%);color:#fff}
      .ag-btn.danger{background:var(--danger);border-color:color-mix(in oklab, var(--danger) 60%, black 6%);color:#fff}
      /* Cierre modal (CM) Premium v2 */
      .cm-backdrop { z-index: 100020; backdrop-filter: blur(12px); background: rgba(0, 0, 0, 0.45); display: flex; align-items: center; justify-content: center; position: fixed; inset: 0; }
      .cm-card { 
        width: min(500px, 94vw); 
        background: linear-gradient(165deg, #0f172a, #1e293b); 
        color: #f1f5f9; 
        border: 1px solid rgba(255, 255, 255, 0.08); 
        border-radius: 32px; 
        box-shadow: 0 25px 50px -12px rgba(0, 0, 0, 0.7), inset 0 1px 1px rgba(255,255,255,0.05); 
        overflow: hidden; 
        display: flex; 
        flex-direction: column; 
        max-height: 94vh; 
        animation: cmPopIn 0.5s cubic-bezier(0.17, 0.89, 0.32, 1.28) forwards;
      }
      @keyframes cmPopIn { from { opacity: 0; transform: scale(0.92) translateY(20px); } to { opacity: 1; transform: scale(1) translateY(0); } }
      
      .cm-hd { display: flex; align-items: center; justify-content: space-between; padding: 24px 32px; border-bottom: 1px solid rgba(255, 255, 255, 0.06); background: rgba(255, 255, 255, 0.01); }
      .cm-title { font-size: 1.25rem; font-weight: 950; letter-spacing: -0.01em; color: #fff; display: flex; align-items: center; gap: 12px; }
      .cm-title i { color: var(--primary); font-size: 1.1rem; }
      
      .cm-bd { padding: 24px 32px; display: flex; flex-direction: column; gap: 24px; flex: 1; min-height: 0; overflow-y: auto; overflow-x: hidden; position: relative; }
      .cm-left { display: flex; flex-direction: column; gap: 16px; width: 100%; }
      
      .cm-section-head { display: flex; align-items: center; justify-content: space-between; margin-bottom: 8px; }
      .cm-section-head-left { display: flex; align-items: center; gap: 8px; }
      .cm-section-head i { font-size: 0.75rem; color: var(--primary); opacity: 0.8; }
      .cm-section-label { font-size: 0.68rem; font-weight: 800; text-transform: uppercase; letter-spacing: 0.1em; color: rgba(255,255,255,0.5); }
      
      .cm-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; }
      .cm-row { display: flex; align-items: center; justify-content: space-between; padding: 12px 16px; background: rgba(255, 255, 255, 0.02); border: 1px solid rgba(255, 255, 255, 0.05); border-radius: 14px; }
      .cm-k { font-size: 0.65rem; font-weight: 700; text-transform: uppercase; color: rgba(255, 255, 255, 0.4); letter-spacing: 0.05em; }
      .cm-v { font-weight: 800; font-size: 0.9rem; color: #fff; }
      
      .cm-table { width: 100%; border-collapse: separate; border-spacing: 0 8px; }
      .cm-table tr td { background: rgba(255, 255, 255, 0.02); border: 1px solid rgba(255, 255, 255, 0.05); padding: 12px 18px; }
      .cm-table tr td:first-child { border-top-left-radius: 14px; border-bottom-left-radius: 14px; color: rgba(255, 255, 255, 0.6); font-weight: 600; border-right: none; }
      .cm-table tr td:last-child { border-top-right-radius: 14px; border-bottom-right-radius: 14px; text-align: right; font-weight: 900; color: #fff; border-left: none; }
      .cm-table tr:nth-child(1) td:last-child { color: #4ade80; }
      .cm-table tr:nth-child(2) td:last-child { color: #60a5fa; }
      .cm-table tr:nth-child(3) td:last-child { color: #c084fc; }
      .cm-total { font-size: 1.2rem !important; color: var(--primary) !important; background: rgba(99, 102, 241, 0.05) !important; border-color: rgba(99, 102, 241, 0.2) !important; }
      
      .cm-withdraw-summary { display: flex; align-items: center; justify-content: space-between; padding: 16px 20px; background: rgba(244, 63, 94, 0.05); border: 1px solid rgba(244, 63, 94, 0.1); border-radius: 16px; transition: all 0.2s; }
      .cm-withdraw-summary:hover { background: rgba(244, 63, 94, 0.08); border-color: rgba(244, 63, 94, 0.2); }
      .cm-withdraw-btn { background: var(--primary); color: #fff; border: none; padding: 6px 12px; border-radius: 10px; font-size: 0.7rem; font-weight: 700; cursor: pointer; transition: all 0.2s; box-shadow: 0 4px 12px rgba(99, 102, 241, 0.2); }
      .cm-withdraw-btn:hover { transform: translateY(-1px); background: #4f46e5; }
      
      .cm-side-panel { position: absolute; top: 0; right: 0; bottom: 0; width: 320px; background: #1e293b; border-left: 1px solid rgba(255, 255, 255, 0.08); transform: translateX(100%); transition: transform 0.3s cubic-bezier(0.4, 0, 0.2, 1); z-index: 10; padding: 24px; display: flex; flex-direction: column; box-shadow: -10px 0 30px rgba(0,0,0,0.3); }
      .cm-side-panel.show { transform: translateX(0); }
      .cm-side-hd { display: flex; align-items: center; justify-content: space-between; margin-bottom: 20px; }
      .cm-side-bd { flex: 1; overflow-y: auto; display: flex; flex-direction: column; gap: 10px; }
      .caja-salidas-item { display: flex; flex-direction: column; gap: 4px; padding: 12px; background: rgba(255,255,255,0.03); border: 1px solid rgba(255,255,255,0.06); border-radius: 12px; }
      .salida-nombre { font-size: 0.8rem; font-weight: 600; color: rgba(255,255,255,0.8); }
      .salida-monto { font-size: 0.9rem; font-weight: 800; color: #fb7185; }
      
      .cm-ft { display: flex; align-items: center; justify-content: center; padding: 20px 32px; border-top: 1px solid rgba(255, 255, 255, 0.05); background: rgba(0, 0, 0, 0.15); }
      .cm-btn { padding: 14px 40px; border-radius: 18px; border: 1px solid rgba(255, 255, 255, 0.12); background: rgba(255, 255, 255, 0.05); color: #fff; font-weight: 800; cursor: pointer; font-size: 0.95rem; transition: all 0.3s ease; }
      .cm-btn.danger { background: linear-gradient(135deg, #f43f5e, #e11d48); border: none; color: #ffffff !important; box-shadow: 0 8px 25px rgba(225, 29, 72, 0.3); }
      
      [data-theme="light"] .cm-card { background: #ffffff; color: #1e293b; border-color: #e2e8f0; }
      [data-theme="light"] .cm-hd { background: linear-gradient(to right, #f8fafc, #f1f5f9); border-bottom: 2px solid #eef2ff; }
      [data-theme="light"] .cm-title { color: #020617; font-weight: 1000; }
      [data-theme="light"] .cm-row { background: #f8fafc; border-color: #e2e8f0; }
      [data-theme="light"] .cm-k { color: #64748b; font-weight: 700; }
      [data-theme="light"] .cm-v { color: #0f172a; font-weight: 800; }
      [data-theme="light"] .cm-table tr td { background: #ffffff; border-color: #f1f5f9; }
      [data-theme="light"] .cm-table tr td:first-child { color: #64748b; font-weight: 600; }
      [data-theme="light"] .cm-table tr td:last-child { color: #020617; font-weight: 800; }
      
      /* Withdraw summary light mode */
      [data-theme="light"] .cm-withdraw-summary { background: #fef2f2; border: 1px dashed #fecaca; box-shadow: 0 4px 15px rgba(0,0,0,0.02); }
      [data-theme="light"] .cm-withdraw-btn { background: #4f46e5; color: #ffffff; box-shadow: 0 4px 12px rgba(79, 70, 229, 0.3); }
      [data-theme="light"] .cm-withdraw-btn:hover { background: #4338ca; box-shadow: 0 6px 15px rgba(79, 70, 229, 0.4); }
      
      /* Side Panel Light Mode Overrides */
      html[data-theme="light"] .cm-side-panel { background: #ffffff !important; border-left: 1px solid #e2e8f0 !important; box-shadow: -15px 0 45px rgba(0,0,0,0.08) !important; }
      html[data-theme="light"] .cm-side-hd .cm-section-label { color: #0f172a !important; font-weight: 1000 !important; opacity: 1 !important; }
      html[data-theme="light"] .cm-side-hd button { color: #64748b !important; opacity: 1 !important; }
      html[data-theme="light"] .salida-nombre { color: #020617 !important; font-weight: 800 !important; }
      html[data-theme="light"] .salida-monto { color: #e11d48 !important; font-weight: 900 !important; }
      html[data-theme="light"] .caja-salidas-item { background: #f8fafc !important; border: 1px solid #eef2ff !important; border-radius: 14px !important; }
      
      [data-theme="light"] .cm-ft { background: linear-gradient(to right, #fdfdfd, #f8fafc); border-top: 2px solid #eef2ff; }
      [data-theme="light"] .cm-btn { color: #475569; border: 1px solid #e2e8f0; background: #fff; box-shadow: 0 2px 4px rgba(0,0,0,0.02); }
      [data-theme="light"] .cm-btn:hover { background: #f8fafc; border-color: #cbd5e1; color: #1e293b; }
      [data-theme="light"] .cm-btn.danger { color: #ffffff !important; box-shadow: 0 8px 30px rgba(225, 29, 72, 0.4); }
      [data-theme="light"] .cm-section-label { color: #6366f1; opacity: 0.9; }
      
      @media (max-width: 768px) {
        .cm-card { width: 96vw; height: 96vh; }
        .cm-side-panel { width: 100%; transform: translateY(100%); border-left: none; border-top: 1px solid rgba(0,0,0,0.1); }
        .cm-side-panel.show { transform: translateY(0); }
      }
      
      :root:not([data-theme="light"]) .um-backdrop,
      :root:not([data-theme="light"]) .cm-backdrop{  /* Inherits from unified style in pos.css */ }
      `;
    document.head.appendChild(style);
  }

  try {
    window.ensureModalStyles = ensureModalStyles;
  } catch { }

  function buildUserModal() {
    ensureModalStyles();
    const backdrop = document.createElement('div'); backdrop.className = 'um-backdrop';
    backdrop.innerHTML = `
      <div class="um-card" role="dialog" aria-modal="true" aria-label="Panel de usuario">
        <div class="um-hd">
          <div class="um-tt-row">
            <div class="um-tt">Panel de Usuario</div>
            <button id="um-close-panel" class="um-icon-btn" title="Cerrar">✕</button>
          </div>
          <div class="um-badge">
            <span class="um-dot" id="um-dot" style="background:#999; color:#999"></span>
            <span id="um-name">—</span>
          </div>
        </div>
        <div class="um-bd">
          <div class="um-row">
            <div class="um-k">Usuario</div>
            <div class="um-v" id="um-user-label">—</div>
          </div>
          <div class="um-row">
            <div class="um-k">Estado de Caja</div>
            <div class="um-v" id="um-caja">—</div>
          </div>
          <div class="um-row" id="um-arqueos-row" style="display:none; flex-direction:column; align-items:stretch; gap:8px;">
            <div class="um-k" style="margin-bottom:4px">Arqueos pendientes</div>
            <div id="um-arqueos-cell"></div>
          </div>
          <div class="um-row" id="um-last-arqueo-row">
            <div class="um-k">Arqueos</div>
            <div class="um-v">
              <button id="um-reprint-last-arqueo" class="um-btn" type="button">Historial</button>
            </div>
          </div>
        </div>
        <div class="um-ft">
          <div class="um-ft-left">
            <button id="um-change-pass" class="um-icon-btn" title="Cambiar contraseña">🔒</button>
          </div>
          <div class="um-ft-right" id="um-actions"></div>
        </div>
      </div>`;

    // Acción: cambiar contraseña del usuario actual
    try {
      const btn = backdrop.querySelector('#um-change-pass');
      btn?.addEventListener('click', () => {
        ensureModalStyles();
        const wrap = document.createElement('div'); wrap.className = 'ag-backdrop';
        wrap.innerHTML = `
          <div class="ag-card" role="dialog" aria-modal="true" aria-label="Cambiar contraseña">
            <div class="ag-hd">Cambiar contraseña</div>
            <div class="ag-bd">
              <label style="display:block;margin-bottom:6px;opacity:.9">Contraseña actual</label>
              <input id="pc-cur" class="ag-input" type="password" placeholder="Contraseña actual">
              <label style="display:block;margin-bottom:6px;opacity:.9">Nueva contraseña</label>
              <input id="pc-new1" class="ag-input" type="password" placeholder="Nueva contraseña">
              <label style="display:block;margin:10px 0 6px;opacity:.9">Repetir nueva</label>
              <input id="pc-new2" class="ag-input" type="password" placeholder="Repetir nueva">
              <div id="pc-err" class="ag-err">Error</div>
            </div>
            <div class="ag-ft">
              <button id="pc-cancel" class="ag-btn">Cancelar</button>
              <button id="pc-save" class="ag-btn primary">Guardar</button>
            </div>
          </div>`;
        document.body.appendChild(wrap);
        const close = () => { try { wrap.remove(); } catch { } };
        wrap.addEventListener('click', e => { if (e.target === wrap) close(); });
        wrap.querySelector('#pc-cancel')?.addEventListener('click', close);
        const err = wrap.querySelector('#pc-err'); if (err) err.style.display = 'none';
        const go = async () => {
          try {
            const cur = String(wrap.querySelector('#pc-cur')?.value || '').trim();
            const n1 = String(wrap.querySelector('#pc-new1')?.value || '').trim();
            const n2 = String(wrap.querySelector('#pc-new2')?.value || '').trim();
            if (!cur || !n1 || !n2) throw new Error('Complete todos los campos');
            if (n1 !== n2) throw new Error('Las contraseñas no coinciden');
            if (!currentUser || !currentUser.id) throw new Error('Usuario no identificado');
            // Verificar contraseña actual reautenticando
            const uname = String(currentUser.username || '').trim();
            const rLogin = await fetch('/api/auth/login', {
              method: 'POST', credentials: 'include', headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ username: uname, password: cur })
            });
            if (!rLogin.ok) { throw new Error('Contraseña actual incorrecta'); }
            const r = await fetch(`/api/admin/users/${encodeURIComponent(currentUser.id)}`, {
              method: 'PUT', credentials: 'include', headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ password: n1 })
            });
            if (!r.ok) { let msg = 'Error actualizando contraseña'; try { const j = await r.json(); msg = j?.error || msg; } catch { } throw new Error(msg); }
            close(); alert('Contraseña actualizada');
          } catch (e) { if (err) { err.textContent = e.message || 'Error'; err.style.display = 'block'; } else { alert(e.message || 'Error'); } }
        };
        wrap.querySelector('#pc-save')?.addEventListener('click', go);
        setTimeout(() => wrap.querySelector('#pc-cur')?.focus(), 40);
      });

      const btnLast = backdrop.querySelector('#um-reprint-last-arqueo');
      if (btnLast) {
        btnLast.addEventListener('click', (e) => {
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
      const btnClose = backdrop.querySelector('#um-close-panel');
      btnClose?.addEventListener('click', () => closeUserModal());
    } catch { }

    backdrop.addEventListener('click', (e) => { if (e.target === backdrop) closeUserModal(); });
    userModal = backdrop;
  }

  // Refresca el total del panel usuario respetando estado de turno
  async function refreshUserPanelTotalsNow() {
    try {
      const d = await fetchJSON('/api/turnos/ingresos/detalle');
      const t = d?.turno || null;
      const abierto = !!(t ? (t.fin_local == null && t.fin_utc == null) : false);

      if (!abierto) {
        setUserTotal('—');
        return;
      }

      const total = Number(d?.total || 0);
      setUserTotal(moneyAR(total));

    } catch (e) {
      console.error('refreshUserPanelTotalsNow', e);
      // En error no pises lo que esté pintado; dejá el valor actual
    }
  }




  function startUserPanelAutoRefresh() {
    stopUserPanelAutoRefresh();
    refreshUserPanelTotalsNow();
    _userPanelTimer = setInterval(refreshUserPanelTotalsNow, 2000);
  }
  function stopUserPanelAutoRefresh() {
    if (_userPanelTimer) { clearInterval(_userPanelTimer); _userPanelTimer = null; }
  }

  function updateUserModal() {
    if (!userModal) return;

    // --- refs UI ---
    const get = id => document.getElementById(id);
    const nameEl = get('um-name');
    const dotEl = get('um-dot');
    const userLabel = get('um-user-label');
    const cajaEl = get('um-caja');
    const actions = get('um-actions');
    const arqueosCell = get('um-arqueos-cell');

    // Header
    if (nameEl) nameEl.textContent = currentUser?.full_name || currentUser?.username || '—';
    if (userLabel) userLabel.textContent = currentUser?.full_name || currentUser?.username || '—';
    if (cajaEl) cajaEl.textContent = window.__cajaOpen ? 'Abierta' : 'Cerrada';
    if (dotEl) {
      const color = window.__cajaOpen ? '#22c55e' : '#ef4444';
      dotEl.style.background = color;
      dotEl.style.color = color;
    }

    if (arqueosCell) {
      try {
        arqueosCell.innerHTML = '';
        const pend = readArqueosPendientes();
        const detList = readArqueosDetalle();
        const uname = (currentUser?.full_name || currentUser?.username || '').toString().trim().toUpperCase();
        const items = [];
        for (const raw of pend) {
          const id = Number((raw && raw.id != null) ? raw.id : raw) || 0;
          if (!id) continue;
          const det = detList.find(it => Number(it && it.id) === id) || null;
          if (uname && det && det.usuario) {
            const uDet = String(det.usuario || '').trim().toUpperCase();
            if (uDet && uDet !== uname) continue;
          }
          items.push({ id, det });
        }
        if (!items.length) {
          get('um-arqueos-row').style.display = 'none';
        } else {
          get('um-arqueos-row').style.display = 'flex';
          const frag = document.createDocumentFragment();
          for (const it of items) {
            const id = it.id;
            const det = it.det || {};
            const linea = document.createElement('div');
            linea.style.display = 'flex';
            linea.style.alignItems = 'center';
            linea.style.justifyContent = 'space-between';
            linea.style.gap = '8px';
            linea.style.padding = '4px 0';

            const label = document.createElement('span');
            const fecha = det && det.fecha ? String(det.fecha) : '';
            const partes = [];
            partes.push('Caja #' + id);
            if (fecha) partes.push(fecha);
            label.textContent = partes.join(' · ');
            label.style.fontSize = '0.85rem';
            label.style.fontWeight = '600';
            label.style.opacity = '0.9';

            const btn = document.createElement('button');
            btn.type = 'button';
            btn.className = 'um-btn';
            btn.textContent = 'Abrir';
            btn.style.padding = '6px 12px';
            btn.style.fontSize = '0.8rem';
            btn.style.borderRadius = '10px';
            btn.addEventListener('click', () => {
              try { window.openArqueoCajaModal?.(id); } catch { }
            });

            linea.appendChild(label);
            linea.appendChild(btn);
            frag.appendChild(linea);
          }
          arqueosCell.appendChild(frag);
        }
      } catch {
        arqueosCell.textContent = 'Sin arqueos pendientes';
      }
    }

    // ---- Acciones (solo logout) ----
    if (!actions) return;
    actions.innerHTML = '';

    const btnLogout = document.createElement('button');
    btnLogout.className = 'um-btn danger';
    btnLogout.textContent = 'Cerrar sesión';
    btnLogout.addEventListener('click', async () => {
      const msg = '¿Deseás cerrar la sesión actual?';
      const ok = await confirmDialog('Cerrar sesión', msg, 'Cerrar sesión', 'Cancelar', 'danger');
      if (!ok) return;
      await doLogout();
    });
    actions.appendChild(btnLogout);
  }


  function openUserModal() {
    if (!userModal) buildUserModal();
    document.body.appendChild(userModal);
    userModal.style.display = 'flex';
    try { userModal.classList.add('show'); } catch { }
    try { document.body.classList.add('modal-open'); } catch { }
    try {
      document.getElementById('suggestions')?.classList.add('hidden');
      document.querySelectorAll('.sugg-backdrop').forEach(el => { try { el.remove(); } catch { } });
    } catch { }
    updateUserModal();
    startUserPanelAutoRefresh(); // auto-refresh del total real mientras está abierto

    try {
      if (!userModal.dataset.escBound) {
        userModal.dataset.escBound = '1';
        userModal._escHandler = (ev) => { if (ev.key === 'Escape') { ev.preventDefault(); closeUserModal(); } };
        document.addEventListener('keydown', userModal._escHandler, { capture: true });
      }
    } catch { }
  }
  function closeUserModal() {
    if (!userModal) return;
    userModal.remove();            // ❗ eliminar completamente
    userModal = null;
    try { document.body.classList.remove('modal-open'); } catch { }
    if (elapsedTick) { clearInterval(elapsedTick); elapsedTick = null; }
    stopUserPanelAutoRefresh();
    try {
      const m = document.querySelector('.um-backdrop');
      const escH = m?._escHandler;
      if (escH) document.removeEventListener('keydown', escH, { capture: true });
    } catch { }
  }


  function confirmDialog(title, message, okText = 'Aceptar', cancelText = 'Cancelar', okStyle = 'primary') {
    return new Promise(resolve => {
      ensureModalStyles();
      const wrap = document.createElement('div'); wrap.className = 'um-backdrop';
      wrap.innerHTML = `
        <div class="ag-card" role="dialog" aria-modal="true" aria-label="${title}">
          <div class="ag-hd"><span class="ag-icon">⚠️</span><span class="ag-title">${title}</span></div>
          <div class="ag-bd">${okStyle === 'danger' ? `<strong>${message}</strong>` : message}</div>
          <div class="ag-ft">
            <button class="ag-btn" id="cd-cancel">${cancelText}</button>
            <button class="ag-btn ${okStyle === 'danger' ? 'danger' : ''}" id="cd-ok">${okText}</button>
          </div>
        </div>`;
      const close = (v) => { wrap.remove(); resolve(v); };
      wrap.addEventListener('click', e => { if (e.target === wrap) close(false); });
      wrap.querySelector('#cd-cancel').addEventListener('click', () => close(false));
      wrap.querySelector('#cd-ok').addEventListener('click', () => close(true));
      document.addEventListener('keydown', function esc(e) { if (e.key === 'Escape') { e.preventDefault(); close(false); document.removeEventListener('keydown', esc); } });
      document.body.appendChild(wrap);
      try { requestAnimationFrame(() => wrap.classList.add('show')); } catch { }
      setTimeout(() => wrap.querySelector('#cd-ok')?.focus(), 40);
    });
  }

  function openNeonDash() {
    ensureModalStyles();
    const u = currentUser || window.APP_USER || null;
    const playerName = (u && (u.full_name || u.username)) ? (u.full_name || u.username) : 'Anónimo';
    const wrap = document.createElement('div');
    wrap.className = 'dr-backdrop';
    wrap.innerHTML = `
      <div class="dr-card" role="dialog" aria-modal="true" aria-label="Neon Dash" style="width:min(600px,96vw);max-width:96vw;max-height:92vh;display:flex;flex-direction:column;overflow:hidden;background:#030712;border:2px solid #1e1b4b;box-shadow:0 0 30px rgba(79,70,229,0.3);">
        <div class="dr-hd" style="background:#1e1b4b;border-bottom:1px solid #312e81;"><div class="dr-title" style="color:#a5b4fc;text-shadow:0 0 8px #6366f1;">\uD83D\uDD25 NEON DASH</div><button id="dr-close" class="dr-btn" style="color:#a5b4fc;">\u2715</button></div>
        <div id="nd-hud" style="display:flex;justify-content:space-between;padding:10px 20px;font-family:monospace;font-size:1rem;color:#60a5fa;background:rgba(0,0,0,0.4);">
          <span>SCORE: <span id="nd-score">0</span></span>
          <span>BEST: <span id="nd-best">0</span></span>
        </div>
        <div style="position:relative;flex:1;min-height:300px;background:#020617;overflow:hidden;" id="nd-container">
          <canvas id="nd-canvas" style="display:block;width:100%;height:100%;"></canvas>
          <div id="nd-start-screen" style="position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;background:rgba(3,7,18,0.8);z-index:10;text-align:center;padding:20px;">
            <div style="font-size:2.5rem;font-weight:900;color:#818cf8;margin-bottom:8px;text-shadow:0 0 15px #4f46e5;">NEON DASH</div>
            <div style="font-size:0.9rem;color:#94a3b8;margin-bottom:20px;">[Barra Espaciadora] o [Clic] para Saltar<br>Doble salto disponible</div>
            <button id="nd-play" class="dr-btn" style="padding:12px 40px;font-size:1.2rem;font-weight:800;background:linear-gradient(to right,#6366f1,#a855f7);color:#fff;border:none;border-radius:12px;cursor:pointer;box-shadow:0 0 20px rgba(99,102,241,0.4);">INICIAR</button>
            <div id="nd-lb-start" style="width:100%;max-width:300px;margin-top:25px;"></div>
          </div>
          <div id="nd-end-screen" style="position:absolute;inset:0;display:none;flex-direction:column;align-items:center;justify-content:center;background:rgba(3,7,18,0.9);z-index:10;text-align:center;padding:20px;">
            <div style="font-size:2rem;font-weight:900;color:#f87171;margin-bottom:4px;">GAME OVER</div>
            <div style="font-size:3rem;font-weight:900;color:#fff;" id="nd-final-score">0</div>
            <div style="font-size:0.9rem;color:#94a3b8;margin-bottom:15px;">PUNTOS</div>
            <div id="nd-leaderboard" style="width:100%;max-width:300px;margin-bottom:20px;"></div>
            <div style="display:flex;gap:12px;">
              <button id="nd-retry" class="dr-btn" style="padding:10px 25px;background:#4f46e5;color:#fff;border:none;border-radius:8px;font-weight:700;">Reintentar</button>
              <button id="nd-exit" class="dr-btn" style="padding:10px 25px;background:#1e1b4b;color:#a5b4fc;border:none;border-radius:8px;">Salir</button>
            </div>
          </div>
        </div>
      </div>`;
    document.body.appendChild(wrap);

    const canvas = wrap.querySelector('#nd-canvas');
    const ctx = canvas.getContext('2d', { alpha: false });
    const scoreEl = wrap.querySelector('#nd-score');
    const bestEl = wrap.querySelector('#nd-best');
    const finalScoreEl = wrap.querySelector('#nd-final-score');
    const startScreen = wrap.querySelector('#nd-start-screen');
    const endScreen = wrap.querySelector('#nd-end-screen');
    const lbStart = wrap.querySelector('#nd-lb-start');
    const lbEnd = wrap.querySelector('#nd-leaderboard');

    let W, H, running = false, score = 0, best = Number(localStorage.getItem('nd_best') || 0);
    bestEl.textContent = best;

    // Game variables
    const gravity = 0.55;
    const jumpForce = -11.5;
    const player = { x: 80, y: 0, w: 34, h: 34, vy: 0, jumps: 0, rotation: 0 };
    const obstacles = [];
    const coins = [];
    const particles = [];
    let gameSpeed = 4.0;
    let spawnTimer = 80;
    let coinTimer = 0;
    let distance = 0;
    let frameId = null;

    function resize() {
      const parent = canvas.parentElement;
      W = canvas.width = parent.clientWidth;
      H = canvas.height = parent.clientHeight;
      player.y = H - 100 - player.h;
    }
    window.addEventListener('resize', resize);
    resize();

    function esc(s) { const d = document.createElement('span'); d.textContent = s; return d.innerHTML; }
    function renderLB(el, scores) {
      if (!el) return;
      if (!scores || !scores.length) { el.innerHTML = '<div style="color:#475569;font-size:0.8rem;">Sin r\u00E9cords</div>'; return; }
      const medals = ['\uD83E\uDD47', '\uD83E\uDD48', '\uD83E\uDD49'];
      el.innerHTML = '<div style="font-size:0.7rem;font-weight:800;color:#6366f1;text-transform:uppercase;letter-spacing:1px;margin-bottom:8px;">TOP 3 LOCAL</div>' +
        scores.map((e, i) => `<div style="display:flex;justify-content:space-between;padding:6px 12px;background:rgba(30,27,75,0.5);margin-bottom:4px;border-radius:6px;font-size:0.85rem;color:#e2e8f0;border:1px solid rgba(99,102,241,0.1);">
          <span>${medals[i] || ''} ${esc(e.username)}</span><b>${e.score}</b>
        </div>`).join('');
    }

    async function fetchLB() {
      try { const r = await fetch('/api/minigame/scores?game=ndash'); const j = await r.json(); if (j.ok) { renderLB(lbStart, j.scores); renderLB(lbEnd, j.scores); } } catch (e) { }
    }
    async function submitScore(s) {
      try {
        await fetch('/api/minigame/scores', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ game: 'ndash', username: playerName, score: s }) });
        fetchLB();
      } catch (e) { }
    }
    fetchLB();

    function spawnObstacle() {
      const rand = Math.random();
      if (rand < 0.45) { // Single or double spike cluster
        const count = Math.random() < 0.2 ? 3 : (Math.random() < 0.5 ? 2 : 1);
        for (let i = 0; i < count; i++) {
          obstacles.push({ x: W + 50 + (i * 32), y: H - 80, w: 30, h: 30, type: 'spike' });
        }
        return count;
      } else if (rand < 0.85) { // Block (ground or air)
        const ground = Math.random() < 0.6;
        const yPos = ground ? H - 80 - 30 : H - 180;
        obstacles.push({ x: W + 50, y: yPos, w: 30, h: 30, type: 'block' });
        return 1;
      } else { // Large block hazard
        obstacles.push({ x: W + 50, y: H - 80 - 64, w: 40, h: 64, type: 'block' });
        return 1;
      }
    }

    function spawnCoin() {
      coins.push({ x: W + 50, y: H - 150 - Math.random() * 100, w: 20, h: 20, collected: false });
    }

    function createExplosion(x, y, color) {
      for (let i = 0; i < 10; i++) {
        particles.push({
          x, y, vx: (Math.random() - 0.5) * 10, vy: (Math.random() - 0.5) * 10,
          life: 1.0, color, size: 2 + Math.random() * 4
        });
      }
    }

    function jump() {
      if (!running) return;
      if (player.jumps < 2) {
        player.vy = jumpForce;
        player.jumps++;
        createExplosion(player.x, player.y + player.h, '#6366f1');
      }
    }

    function draw() {
      // Clear
      ctx.fillStyle = '#020617';
      ctx.fillRect(0, 0, W, H);

      // Ground
      ctx.fillStyle = '#1e1b4b';
      ctx.fillRect(0, H - 80, W, 80);
      ctx.strokeStyle = '#4f46e5';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(0, H - 80);
      ctx.lineTo(W, H - 80);
      ctx.stroke();

      // Grid lines (scrolling)
      ctx.strokeStyle = 'rgba(79,70,229,0.1)';
      ctx.lineWidth = 1;
      const gridOffset = (distance % 40);
      for (let x = -gridOffset; x < W; x += 40) {
        ctx.beginPath(); ctx.moveTo(x, H - 80); ctx.lineTo(x, H); ctx.stroke();
      }

      // Obstacles
      obstacles.forEach(o => {
        ctx.shadowBlur = 10;
        ctx.shadowColor = '#f87171';
        if (o.type === 'spike') {
          ctx.fillStyle = '#ef4444';
          ctx.beginPath();
          ctx.moveTo(o.x, o.y + o.h);
          ctx.lineTo(o.x + o.w / 2, o.y);
          ctx.lineTo(o.x + o.w, o.y + o.h);
          ctx.fill();
        } else {
          ctx.fillStyle = '#f87171';
          ctx.fillRect(o.x, o.y, o.w, o.h);
          ctx.strokeStyle = '#fff';
          ctx.lineWidth = 1;
          ctx.strokeRect(o.x + 4, o.y + 4, o.w - 8, o.h - 8);
        }
      });

      // Coins
      coins.forEach(c => {
        if (c.collected) return;
        ctx.shadowBlur = 15;
        ctx.shadowColor = '#fbbf24';
        ctx.fillStyle = '#f59e0b';
        ctx.beginPath();
        ctx.arc(c.x + c.w / 2, c.y + c.h / 2, c.w / 2, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#fff';
        ctx.font = 'bold 12px Arial';
        ctx.fillText('$', c.x + 6, c.y + 15);
      });

      // Particles
      particles.forEach((p, i) => {
        ctx.shadowBlur = 0;
        ctx.globalAlpha = p.life;
        ctx.fillStyle = p.color;
        ctx.fillRect(p.x, p.y, p.size, p.size);
        p.x += p.vx; p.y += p.vy; p.life -= 0.02;
        if (p.life <= 0) particles.splice(i, 1);
      });
      ctx.globalAlpha = 1.0;
      ctx.shadowBlur = 0;

      // Player
      ctx.save();
      ctx.translate(player.x + player.w / 2, player.y + player.h / 2);
      ctx.rotate(player.rotation);
      ctx.shadowBlur = 15;
      ctx.shadowColor = '#6366f1';
      ctx.fillStyle = '#818cf8';
      ctx.fillRect(-player.w / 2, -player.h / 2, player.w, player.h);
      ctx.strokeStyle = '#fff';
      ctx.lineWidth = 2;
      ctx.strokeRect(-player.w / 2 + 4, -player.h / 2 + 4, player.w - 8, player.h - 8);
      // Eyes
      ctx.fillStyle = '#fff';
      ctx.fillRect(5, -10, 6, 6);
      ctx.fillRect(5, 4, 6, 6);
      ctx.restore();

      ctx.shadowBlur = 0;
    }

    function update() {
      if (!running) return;

      distance += gameSpeed;
      score = Math.floor(distance / 10);
      scoreEl.textContent = score;

      // Player physics
      player.vy += gravity;
      player.y += player.vy;

      const ground = H - 80 - player.h;
      if (player.y > ground) {
        player.y = ground;
        player.vy = 0;
        player.jumps = 0;
        player.rotation = 0;
      } else {
        player.rotation += 0.15;
      }

      // Progress speed (Easier ramp)
      gameSpeed = 4.0 + Math.min(8, distance / 10000);

      // Spawning with generous gaps
      spawnTimer -= 1;
      if (spawnTimer <= 0) {
        spawnObstacle();
        const gap = 220 + Math.random() * 180;
        spawnTimer = (gap / gameSpeed);
      }

      coinTimer--;
      if (coinTimer <= 0) {
        spawnCoin();
        coinTimer = 150 + Math.random() * 200;
      }

      // Update world
      obstacles.forEach((o, i) => {
        o.x -= gameSpeed;
        if (o.x < -100) obstacles.splice(i, 1);

        // Collision (Very forgiving hitbox)
        const hitPadding = 8;
        if (player.x + hitPadding < o.x + o.w &&
          player.x + player.w - hitPadding > o.x &&
          player.y + hitPadding < o.y + o.h &&
          player.y + player.h - hitPadding > o.y) {
          gameOver();
        }
      });

      coins.forEach((c, i) => {
        c.x -= gameSpeed;
        if (c.x < -100) coins.splice(i, 1);

        if (!c.collected && player.x < c.x + c.w && player.x + player.w > c.x &&
          player.y < c.y + c.h && player.y + player.h > c.y) {
          c.collected = true;
          distance += 500;
          createExplosion(c.x, c.y, '#fbbf24');
        }
      });

      draw();
      frameId = requestAnimationFrame(update);
    }

    function startGame() {
      running = true;
      score = 0;
      distance = 0;
      obstacles.length = 0;
      coins.length = 0;
      particles.length = 0;
      gameSpeed = 4.0;
      spawnTimer = 80;
      player.vy = 0;
      player.jumps = 0;
      startScreen.style.display = 'none';
      endScreen.style.display = 'none';
      update();
    }

    function gameOver() {
      running = false;
      cancelAnimationFrame(frameId);
      finalScoreEl.textContent = score;
      if (score > best) {
        best = score;
        localStorage.setItem('nd_best', best);
        bestEl.textContent = best;
      }
      endScreen.style.display = 'flex';
      submitScore(score);
      createExplosion(player.x, player.y, '#ef4444');
      draw(); // Render one last frame with explosion
    }

    function close() {
      running = false;
      cancelAnimationFrame(frameId);
      window.removeEventListener('resize', resize);
      wrap.remove();
    }

    wrap.querySelector('#nd-play').onclick = startGame;
    wrap.querySelector('#nd-retry').onclick = startGame;
    wrap.querySelector('#nd-exit').onclick = close;
    wrap.querySelector('#dr-close').onclick = close;

    // Key listeners
    const handleKey = (e) => {
      if (e.code === 'Space' || e.code === 'ArrowUp') {
        e.preventDefault();
        if (!running && startScreen.style.display !== 'none') startGame();
        else jump();
      }
    };
    window.addEventListener('keydown', handleKey);
    wrap.onpointerdown = (e) => {
      if (e.target.id !== 'nd-play' && e.target.id !== 'nd-retry' && e.target.id !== 'nd-exit' && e.target.id !== 'dr-close') {
        jump();
      }
    };

    // Cleanup when wrap removed
    const observer = new MutationObserver((mutations) => {
      mutations.forEach((mutation) => {
        mutation.removedNodes.forEach((node) => {
          if (node === wrap) {
            cancelAnimationFrame(frameId);
            window.removeEventListener('keydown', handleKey);
            window.removeEventListener('resize', resize);
            observer.disconnect();
          }
        });
      });
    });
    observer.observe(document.body, { childList: true });
  }

  // ---------------- Admin Gate (captura) ----------------
  (function adminGate() {
    const ADMIN_TARGET = '/admin.html';

    function openAdminPrompt() {
      ensureModalStyles();
      const wrap = document.createElement('div'); wrap.className = 'ag-backdrop';
      wrap.innerHTML = `
        <div class="ag-card" role="dialog" aria-modal="true" aria-label="Acceso Administrador">
          <div class="ag-hd">Acceso Administrador</div>
          <div class="ag-bd">
            <label style="display:block;margin-bottom:6px;opacity:.9">Contraseña</label>
            <input id="ag-pass" class="ag-input" type="password" placeholder="Contraseña">
            <div id="ag-err" class="ag-err">Contraseña incorrecta</div>
          </div>
          <div class="ag-ft">
            <button id="ag-cancel" class="ag-btn">Cerrar</button>
            <button id="ag-ok" class="ag-btn primary">Entrar</button>
          </div>
        </div>`;
      document.body.appendChild(wrap);
      const pass = wrap.querySelector('#ag-pass'); const err = wrap.querySelector('#ag-err');
      const close = () => wrap.remove();
      const go = async () => {
        const pwd = (pass.value || '').trim();
        try {
          const r2 = await fetch('/api/auth/admin-gate', { method: 'POST', credentials: 'include', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ pass: pwd }) });
          if (!r2.ok) { err.style.display = 'block'; pass.focus(); pass.select(); return; }
          try { await r2.json().catch(() => null); } catch { }
          close(); window.location.href = ADMIN_TARGET;
        } catch { err.style.display = 'block'; pass.focus(); pass.select(); }
      };
      wrap.addEventListener('click', e => { if (e.target === wrap) close(); });
      wrap.querySelector('#ag-cancel').addEventListener('click', close);
      wrap.querySelector('#ag-ok').addEventListener('click', go);
      pass.addEventListener('keydown', e => { if (e.key === 'Enter') go(); if (e.key === 'Escape') close(); });
      setTimeout(() => pass.focus(), 50);
    }

    document.addEventListener('click', async (e) => {
      const link = e.target.closest('a[href="/admin"], a[href="/admin.html"], #btn-admin, [data-admin], .gear-link');
      if (!link) return;
      e.preventDefault();
      e.stopPropagation();
      if (typeof e.stopImmediatePropagation === 'function') e.stopImmediatePropagation();

      try {
        const isAdmin = !!(window.APP_USER?.role === 'admin' || window.APP_USER?.is_admin === true);
        if (isAdmin) { window.location.href = ADMIN_TARGET; return; }
      } catch { }

      try {
        if (typeof window.unfreezeUI === 'function') window.unfreezeUI();
        document.querySelectorAll('.sugg-backdrop, .um-backdrop, .cm-backdrop, .pos-pay-backdrop, #cm-wrap')
          .forEach(el => el.remove());
        document.body.removeAttribute('inert');
        document.body.style.pointerEvents = 'auto';
      } catch { }

      if (typeof window.adminGatePrompt === 'function') {
        const ok = await window.adminGatePrompt();
        if (ok) window.location.href = ADMIN_TARGET;
      } else {
        openAdminPrompt();
      }
    }, true);
  })();

  // ---------------- Eventos UI ----------------
  btnUser?.addEventListener('click', () => {
    try {
      if (!currentUser) {
        toggleLoginOverlay(true, true);
        return;
      }
    } catch { }

    openUserModal();
  });

  // Marcar estado de turno SOLO por eventos del panel
  document.addEventListener('turno:abierto', () => { try { window.__clientTurnoOpen = true; window.__virtualTurnoTotal = 0; window.__virtualBaseTotal = 0; window.__virtualRecargoTotal = 0; } catch { } refreshTurnoPill(); });
  document.addEventListener('turno:cerrado', () => { try { window.__clientTurnoOpen = false; window.__virtualTurnoTotal = 0; window.__virtualBaseTotal = 0; window.__virtualRecargoTotal = 0; } catch { } refreshTurnoPill(); });



  // ---------------- Pollers ----------------
  function startPollers() { stopPollers(); pollTimer = setInterval(async () => { await refreshTurnoStatus(); }, 15000); }
  function stopPollers() { if (pollTimer) { clearInterval(pollTimer); pollTimer = null; } }
  function stopTurnoTimer() { if (elapsedTick) { clearInterval(elapsedTick); elapsedTick = null; } }

  // ---------------- Expose & Init ----------------
  window.guard = {
    get user() { return currentUser; },
    get turno() { return { ...turnoState }; },
    get ingresos() { return ingresosTurno; },
    doLogin, doLogout, openTurno, closeTurno
  };
  try {
    window.doLogout = doLogout;
    window.doLogin = doLogin;
  } catch { }

  // Sincronizar estado local ante eventos externos
  document.addEventListener('turno:cerrado', () => {
    try { turnoState.abierto = false; turnoState.id = null; } catch { }
    try { refreshTurnoPill?.(); } catch { }
  });
  document.addEventListener('turno:abierto', () => {
    try { turnoState.abierto = true; } catch { }
    try { refreshTurnoPill?.(); } catch { }
  });

  document.addEventListener('DOMContentLoaded', () => {
    try { document.body.style.pointerEvents = 'auto'; document.documentElement.style.pointerEvents = 'auto'; } catch { }
    try { window.unfreezeUI?.(); } catch { }
    loginOverlay = document.getElementById('login-overlay');
    loginUser = document.getElementById('login-user');
    loginPass = document.getElementById('login-pass');
    btnLogin = document.getElementById('btn-login');
    loginErr = document.getElementById('login-error');
    try { loginUser?.addEventListener('input', () => { loginUser.value = (loginUser.value || '').toUpperCase(); }); } catch { }
    try {
      const btnT = document.getElementById('login-pass-toggle');
      btnT?.addEventListener('click', () => {
        if (!loginPass) return;
        const show = loginPass.type === 'password';
        loginPass.type = show ? 'text' : 'password';
        btnT.classList.toggle('showing', !show);
        btnT.setAttribute('aria-label', show ? 'Ocultar contraseña' : 'Mostrar contraseña');
      });
    } catch { }
    try { document.getElementById('btn-login-cancel')?.addEventListener('click', (ev) => { ev.preventDefault(); toggleLoginOverlay(false); }); } catch { }

    // Permitir cerrar el overlay si el usuario cliquea el fondo
    try {
      loginOverlay?.addEventListener('click', (e) => {
        const bd = e.target.closest('.modal-backdrop');
        if (bd) { toggleLoginOverlay(false); }
      });
    } catch { }

    btnLogin?.addEventListener('click', (ev) => { ev.preventDefault(); doLogin(); });
    loginPass?.addEventListener('keydown', (ev) => { if (ev.key === 'Enter') { ev.preventDefault(); doLogin(); } });

    try {
      let clicks = 0; let t = null; const nameEl = document.getElementById('user-name');
      nameEl?.addEventListener('click', () => { clicks++; clearTimeout(t); t = setTimeout(() => { clicks = 0; }, 600); if (clicks >= 3) { clicks = 0; openNeonDash(); } });
    } catch { }
    try {
      document.addEventListener('keydown', (e) => { if (e.ctrlKey && e.shiftKey && e.code === 'KeyD') { openNeonDash(); } });
    } catch { }

    try { syncCajaStatusFromServer(); } catch { }

    checkSession();
    startTurnoTotalTickerLocal(); // compat footer
  });
})();



function nowLocalAR() {
  return new Intl.DateTimeFormat('es-AR', {
    timeZone: 'America/Argentina/Buenos_Aires',
    year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit',
    hour12: false
  }).format(new Date()).replace(',', '');
}

async function esperarLogin() {
  return new Promise(resolve => {
    const onLogged = ev => {
      if (ev.detail === 'logged-in') {
        document.removeEventListener('app-auth', onLogged, true);
        resolve();
      }
    };
    document.addEventListener('app-auth', onLogged, true);
  });
}

/** Pide el desglose al backend con 2 rutas conocidas, y si viene todo en 0, cae al cálculo local. */
async function getDetalleIngresosSmart(inicioTurnoISO) {
  // intenta con detalle; si 401, pide login y reintenta
  async function _fetchDetalle() {
    const r = await fetch('/api/turnos/ingresos/detalle', { credentials: 'include' });
    if (r.status === 401) throw Object.assign(new Error('UNAUTH'), { status: 401 });
    if (!r.ok) throw new Error('HTTP_' + r.status);
    return r.json();
  }
  try {
    const d1 = await _fetchDetalle();
    if (validDetalle(d1)) return d1;
  } catch (e) {
    if (e?.status === 401) {
      // NO ABRIR LOGIN
    }




  }

  // Segundo intento compatible
  try {
    const r = await fetch('/api/turnos/ingresos/detalle', { credentials: 'include' });
    if (r.ok) {
      const d = await r.json().catch(() => null);
      if (validDetalle(d)) return d;
    }
  } catch { }

  // Fallback local
  return computeTurnoResumenLocal(inicioTurnoISO);
}


/** Considera “válido” si trae algún monto > 0 ó al menos trae total > 0 */
function validDetalle(x) {
  if (!x || typeof x !== 'object') return false;
  const e = Number(x.efectivo || 0), d = Number(x.debito || 0), q = Number(x.qr || 0), o = Number(x.otros || 0), t = Number(x.total || 0);
  return (e > 0 || d > 0 || q > 0 || o > 0 || t > 0);
}

/** Carga todos los tickets confirmados del storage/local (o de tu helper global, si existe) */
function _loadAllTicketsLocal() {
  try {
    if (typeof window.loadAllTickets === 'function') return window.loadAllTickets();
    const raw = localStorage.getItem('tickets');
    return raw ? JSON.parse(raw) : [];
  } catch { return []; }
}

/** Parser de fecha seguro (tu formato suele venir “YYYY-MM-DD HH:mm:ss”) */
function _parseDateSafe(s) {
  if (!s) return null;
  try {
    const iso = s.includes('T') ? s : s.replace(' ', 'T');
    const d = new Date(iso);
    return isNaN(d) ? null : d;
  } catch { return null; }
}

/** Resume tickets confirmados entre inicioTurno y ahora, por método de pago */
function computeTurnoResumenLocal(inicioTurnoISO) {
  const inicio = _parseDateSafe(inicioTurnoISO);
  const fin = new Date();
  const sum = { efectivo: 0, debito: 0, qr: 0, otros: 0, total: 0, count: 0 };
  const tickets = _loadAllTicketsLocal();
  for (const t of tickets) {
    const fecha = _parseDateSafe(t.date);
    if (!fecha || !inicio) continue;
    if (fecha < inicio || fecha > fin) continue;
    const mode = (t?.pay?.mode || '').toString().toLowerCase().trim();
    const total = Number(t?.total || 0);
    if (!total) continue;

    if (mode.includes('efect')) sum.efectivo += total;
    else if (mode.includes('deb') || mode.includes('tarj')) sum.debito += total;
    else if (mode.includes('qr') || mode.includes('mp') || mode.includes('mercado')) sum.qr += total;
    else sum.otros += total;

    sum.total += total;
    sum.count++;
  }
  return { ...sum, inicio, cierre: fin };
}


// ===== FIX GLOBAL PARA DESBLOQUEAR UI =====
function forceUIUnlock() {

  // Remover modales temporales (NO login)
  document.querySelectorAll('.um-backdrop, .cm-backdrop, .ag-backdrop, #cm-wrap')
    .forEach(el => el.remove());

  // Habilitar cualquier input que haya quedado disabled
  document.querySelectorAll('input, button, textarea, select, [contenteditable]')
    .forEach(el => {
      el.disabled = false;
      el.classList.remove('disabled');
    });

  // NO borrar nada con clase .modal (login usa .modal)
  // NO borrar .overlay (puede borrar tu login)
}

// Fix global para evitar que algún modal deje toda la UI como read-only
document.addEventListener('app-auth', () => {
  document.querySelectorAll('input, textarea').forEach(el => {
    el.style.webkitUserModify = 'read-write';
    el.style.userModify = 'read-write';
  });
});

async function openCierreCajaModal() {
  try {
    document.querySelectorAll('.caja-cierre-backdrop').forEach(el => { try { el.remove(); } catch { } });
  } catch { }

  try {
    if (typeof window.ensureModalStyles === 'function') {
      window.ensureModalStyles();
    }
  } catch { }

  try {
    if (typeof window.ensureCierreStyles === 'function') {
      window.ensureCierreStyles();
    } else if (typeof ensureCierreStyles === 'function') {
      ensureCierreStyles();
    }
  } catch { }

  let detalle = null;
  try {
    const r = await fetch('/api/caja/ingresos/detalle', { credentials: 'include' });
    if (!r.ok) throw new Error('HTTP ' + r.status);
    detalle = await r.json();
  } catch (e) {
    console.error('caja/ingresos/detalle error', e);
    try { showToast('No se pudieron obtener los datos de la caja desde el servidor; se mostrarán valores locales.'); } catch { }
    detalle = {
      caja: null,
      medios: {
        efectivo: { cant: 0, suma: 0 },
        debito: { cant: 0, suma: 0 },
        qr: { cant: 0, suma: 0 },
        proveedores: { cant: 0, suma: 0 }
      },
      total: 0
    };
  }

  const caja = detalle?.caja || null;
  const medios = detalle?.medios || {};
  const total = Number(detalle?.total || 0);
  const inicioLocal = caja?.inicio_local || caja?.inicio_at || '—';
  const nowStr = (typeof nowLocalAR === 'function') ? nowLocalAR() : new Date().toLocaleString('es-AR');
  const inicioStr = String(inicioLocal || '').trim();
  const cierreStr = String(nowStr || '').trim();
  let inicioFecha = inicioStr || '—';
  let inicioHora = '';
  let cierreFecha = cierreStr || '—';
  let cierreHora = '';
  try {
    const partesInicio = inicioStr.split(' ');
    if (partesInicio.length > 1) {
      inicioFecha = partesInicio[0];
      inicioHora = partesInicio.slice(1).join(' ');
    }
  } catch { }
  try {
    const partesCierre = cierreStr.split(' ');
    if (partesCierre.length > 1) {
      cierreFecha = partesCierre[0];
      cierreHora = partesCierre.slice(1).join(' ');
    }
  } catch { }
  let usuarioNombre = '—';
  try {
    if (caja && (caja.user_name || caja.user_id != null)) {
      usuarioNombre = caja.user_name || String(caja.user_id);
    } else if (window.APP_USER && (window.APP_USER.full_name || window.APP_USER.username)) {
      usuarioNombre = window.APP_USER.full_name || window.APP_USER.username;
    }
  } catch { }

  const html = `
  <div class="cm-backdrop caja-cierre-backdrop" id="caja-cierre-wrap">
    <div class="cm-card" role="dialog" aria-modal="true" aria-label="Cierre de caja">
      <div class="cm-hd">
        <div class="cm-title">Cierre de caja</div>
        <button id="cm-close" class="um-icon-btn cm-print-hide">✕</button>
      </div>
      <div class="cm-bd" id="caja-cierre-bd">
        <div class="cm-left">
          <div class="cm-section-head">
            <div class="cm-section-head-left"><i class="fas fa-info-circle"></i><span class="cm-section-label">Información de Turno</span></div>
          </div>
          <div class="cm-grid">
            <div class="cm-row"><div class="cm-k">Operador</div><div class="cm-v" id="caja-usuario">${usuarioNombre}</div></div>
            <div class="cm-row"><div class="cm-k">Apertura</div><div class="cm-v" id="caja-inicio">${inicioHora || inicioFecha}</div></div>
            <div id="caja-fecha" style="display:none">${inicioFecha}</div>
            <div id="caja-cierre" style="display:none">${cierreHora || cierreFecha}</div>
          </div>

          <div class="cm-section-head" style="margin-top:8px;">
            <div class="cm-section-head-left"><i class="fas fa-chart-pie"></i><span class="cm-section-label">Resumen de Ventas</span></div>
          </div>
          <table class="cm-table">
            <tbody>
              <tr><td>Efectivo</td><td id="caja-efectivo">$ 0</td></tr>
              <tr><td>Clover</td><td id="caja-debito">$ 0</td></tr>
              <tr><td>MercadoPago</td><td id="caja-qr">$ 0</td></tr>
              <tr><td class="cm-total">TOTAL SISTEMA</td><td class="cm-total" id="caja-total">$ 0</td></tr>
            </tbody>
          </table>

          <div class="cm-section-head" style="margin-top:8px;">
            <div class="cm-section-head-left"><i class="fas fa-minus-circle"></i><span class="cm-section-label">Retiros de Efectivo</span></div>
          </div>
          <div class="cm-withdraw-summary">
            <div class="cm-v" id="caja-salidas" style="color:#fb7185">$ 0</div>
            <button class="cm-withdraw-btn" id="btn-show-withdrawals">VER DETALLE</button>
          </div>
        </div>

        <div class="cm-side-panel" id="caja-salidas-panel">
          <div class="cm-side-hd">
            <span class="cm-section-label">Detalle de Retiros</span>
            <button class="um-icon-btn" id="btn-close-withdrawals">✕</button>
          </div>
          <div class="cm-side-bd" id="caja-salidas-list"></div>
        </div>
      </div>
      <div class="cm-ft cm-print-hide">
        <button id="cm-confirm" class="cm-btn danger">CONFIRMAR CIERRE DE CAJA</button>
      </div>
    </div>
  </div>`;

  const wrap = document.createElement('div');
  wrap.innerHTML = html;
  const modal = wrap.firstElementChild;
  if (!modal) return;
  document.body.appendChild(modal);
  requestAnimationFrame(() => modal.classList.add('show'));

  let escHandler = null;
  const close = () => {
    try { modal.remove(); } catch { }
    try {
      if (escHandler) {
        document.removeEventListener('keydown', escHandler, { capture: true });
        escHandler = null;
      }
    } catch { }
  };
  escHandler = (e) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      close();
    }
  };
  document.addEventListener('keydown', escHandler, { capture: true });
  modal.addEventListener('click', (e) => { if (e.target.id === 'caja-cierre-wrap') close(); });

  const closeBtn = modal.querySelector('#cm-close');
  if (closeBtn) closeBtn.addEventListener('click', close);

  const panel = modal.querySelector('#caja-salidas-panel');
  const showBtn = modal.querySelector('#btn-show-withdrawals');
  const hideBtn = modal.querySelector('#btn-close-withdrawals');

  if (showBtn && panel) showBtn.addEventListener('click', () => panel.classList.add('show'));
  if (hideBtn && panel) hideBtn.addEventListener('click', () => panel.classList.remove('show'));

  const fmtARS = (n) => new Intl.NumberFormat('es-AR', {
    style: 'currency',
    currency: 'ARS',
    minimumFractionDigits: 0
  }).format(Number(n || 0));

  const set = (sel, val) => {
    const el = modal.querySelector(sel);
    if (el) el.textContent = fmtARS(val);
  };

  set('#caja-efectivo', medios?.efectivo?.suma ?? 0);
  set('#caja-debito', medios?.debito?.suma ?? 0);
  set('#caja-qr', medios?.qr?.suma ?? 0);
  set('#caja-proveedores', medios?.proveedores?.suma ?? 0);

  const totalCalc = Number(total || 0);
  set('#caja-total', totalCalc);

  const proveedoresTotal = 0;
  const salidasExtra = Number(detalle?.salidas_total || 0);
  const salidas = salidasExtra;
  const salidasEl = modal.querySelector('#caja-salidas');
  if (salidasEl) salidasEl.textContent = fmtARS(salidas);

  const totalEsperadoEl = modal.querySelector('#caja-total-esperado');
  const totalContadoLabel = modal.querySelector('#caja-total-contado');
  const totalDiffEl = modal.querySelector('#caja-total-diferencia');
  const totalContadoEl = modal.querySelector('#cm-total-efectivo-contado');
  const salidasListEl = modal.querySelector('#caja-salidas-list');
  try {
    salidasDetalleItems = Array.isArray(detalle?.salidas) ? detalle.salidas : [];
    if (salidasListEl) {
      if (!salidasDetalleItems.length) {
        salidasListEl.innerHTML = `<div style="text-align:center; padding:20px; opacity:0.5; font-size:0.8rem;">Sin salidas registradas</div>`;
      } else {
        salidasListEl.innerHTML = salidasDetalleItems.map(it => {
          const nombre = String(it.concepto || '').trim() || 'Salida de dinero';
          const montoNum = Number(it.monto || 0) || 0;
          const monto = fmtARS(montoNum);
          return `<div class="caja-salidas-item">
            <span class="salida-nombre">${nombre}</span>
            <span class="salida-monto">${monto}</span>
          </div>`;
        }).join('');
      }
    }
    const salidasTotalEl = modal.querySelector('#caja-salidas');
    if (salidasTotalEl) {
      salidasTotalEl.textContent = fmtARS(salidasExtra);
    }
  } catch { }

  modal.querySelector('#cm-confirm').addEventListener('click', async (e) => {
    e.preventDefault();
    e.stopPropagation();

    let ok = true;
    try {
      if (typeof confirmModal === 'function') {
        ok = await confirmModal('¿CONFIRMAR CIERRE DE CAJA?');
      }
    } catch { }
    if (!ok) return;

    close();
    try {
      let r = null;
      if (typeof window.fetchJSON === 'function') {
        r = await window.fetchJSON('/api/caja/cerrar', { method: 'POST' });
      } else {
        const resp = await fetch('/api/caja/cerrar', { method: 'POST', credentials: 'include' });
        if (!resp.ok) throw new Error('HTTP_' + resp.status);
        try { r = await resp.json(); } catch { r = { ok: false }; }
      }
      if (!r || r.ok === false) {
        showToast('No se pudo cerrar la caja');
        return;
      }
      if (typeof window.setCajaOpen === 'function') {
        window.setCajaOpen(false);
      } else {
        window.__cajaOpen = false;
      }
      try { localStorage.removeItem('pos_caja_inicio_local'); } catch { }
      try { window.__clientTurnoOpen = false; } catch { }
      try { turnoState.abierto = false; } catch { }
      try {
        if (r && r.caja && r.caja.id) {
          try {
            const meta = {
              esperado: Number(totalCalc || 0) || 0,
              total: Number(totalCalc || 0) || 0,
              proveedores: Number(proveedoresTotal || 0) || 0,
              salidas: Number(salidasExtra || 0) || 0,
              debito: Number(medios?.debito?.suma || 0) || 0,
              qr: Number(medios?.qr?.suma || 0) || 0,
              inicioLocal: inicioLocal || '',
              cierreLocal: nowStr || '',
              fecha: inicioLocal ? String(inicioLocal).split(' ')[0] : '',
              usuario: usuarioNombre || ''
            };
            window.addArqueoPendiente?.(r.caja.id, meta);
          } catch { }
        }
      } catch { }
      try { document.dispatchEvent(new CustomEvent('caja:cerrada', { detail: r.caja || null })); } catch { }
      try { document.dispatchEvent(new CustomEvent('turno:cerrado')); } catch { }
      try { await refreshTurnoStatus(); } catch { }
      try { showToast('Caja cerrada'); } catch { }
    } catch (err) {
      console.error('caja/cerrar error', err);
      try { showToast('No se pudo cerrar la caja'); } catch { }
    }
  });

}

async function openArqueoCajaModal(cajaId, options) {
  const opts = options || {};
  const idNum = Number(cajaId || 0);
  if (!idNum) return;
  let meta = null;
  try {
    const detList = readArqueosDetalle();
    meta = detList.find(it => Number(it && it.id) === idNum) || null;
  } catch { }
  let esperado = Number(meta?.esperado || 0) || 0;
  let totalCalc = Number(meta?.total || 0) || 0;
  let proveedoresTotal = Number(meta?.proveedores || 0) || 0;
  let salidasExtra = Number(meta?.salidas || 0) || 0;
  let virtualTotal = Number(meta?.virtual || 0) || 0;
  let virtualBase = Number(meta?.virtualBase || 0) || 0;
  let virtualRecargo = Number(meta?.virtualRecargo || 0) || 0;
  let debitoPos = Number(meta?.debito || 0) || 0;
  let qrPos = Number(meta?.qr || 0) || 0;
  let efectivoSistema = 0;
  let diariosTotal = 0;
  let inicioLocal = meta?.inicioLocal || '';
  let cierreLocal = meta?.cierreLocal || '';
  let fecha = meta?.fecha || '';
  let usuarioNombre = meta?.usuario || '';
  let salidasDetalleItems = [];
  try {
    const d = await fetchJSON(`/api/caja/detalle/${encodeURIComponent(idNum)}`);
    if (d && d.caja) {
      const c = d.caja;
      inicioLocal = c.inicio_local || c.inicio_at || '';
      cierreLocal = c.fin_local || c.fin_at || '';
      fecha = inicioLocal ? String(inicioLocal).split(' ')[0] : '';
      usuarioNombre = c.user_name || usuarioNombre || '';
    }
    totalCalc = Number(d?.total || 0) || totalCalc;
    proveedoresTotal = Number(d?.proveedores_total || 0) || proveedoresTotal;
    salidasExtra = Number(d?.salidas_total || 0) || salidasExtra;
    salidasDetalleItems = Array.isArray(d?.salidas) ? d.salidas : [];
    const m = d?.medios || {};
    if (m && m.efectivo) {
      efectivoSistema = Number(m.efectivo.suma || 0) || efectivoSistema;
    }
    if (m && m.virtual) {
      if (!virtualTotal) virtualTotal = Number(m.virtual.suma || 0) || virtualTotal;
      if (m.virtual.base != null) virtualBase = Number(m.virtual.base || 0) || virtualBase;
      if (m.virtual.recargo != null) virtualRecargo = Number(m.virtual.recargo || 0) || virtualRecargo;
    }
    if (m && m.diarios) {
      diariosTotal = Number(m.diarios.suma || 0) || diariosTotal;
    }
    if (!debitoPos && m && m.debito) debitoPos = Number(m.debito.suma || 0) || debitoPos;
    if (!qrPos && m && m.qr) qrPos = Number(m.qr.suma || 0) || qrPos;
    if (!esperado) {
      esperado = Number(totalCalc || 0) || 0;
    }

    // Sincronización desde el Servidor (para ver lo mismo en otras PCs)
    if (d && d.arqueo) {
      const srv = d.arqueo;
      if (!meta) meta = { id: idNum };
      if (meta.contado == null) meta.contado = srv.contado;
      if (meta.efectivoContado == null) meta.efectivoContado = srv.efectivo_contado;
      if (meta.debqrContado == null) meta.debqrContado = srv.debqr_contado;
      if (!meta.billetes) meta.billetes = srv.billetes;
      if (!meta.posnet) meta.posnet = srv.posnet;
      if (!meta.nota) meta.nota = srv.nota;

      // Sincronizar doc_html si no hay local y estamos en autoPreview
      if (opts.autoPreviewOnly && srv.doc_html && !localStorage.getItem('pos_arqueo_doc_' + idNum)) {
        try { localStorage.setItem('pos_arqueo_doc_' + idNum, srv.doc_html); } catch (e) { }
      }
    }
  } catch { }

  let tkStats = { total: 0, ef: 0, qr: 0, deb: 0, mix: 0 };

  const normalizePayMethod = (raw) => {
    const s = String(raw || '').toLowerCase();
    if (!s) return '';
    if (s.includes('efect')) return 'EFECTIVO';
    if (s.includes('deb') || s.includes('tarj') || s.includes('clover')) return 'CLOVER';
    if (s.includes('qr') || s.includes('mp') || s.includes('mercado')) return 'MERCADOPAGO';
    return '';
  };

  if (idNum) {
    try {
      let tkResp = null;
      try {
        tkResp = await fetchJSON(`/api/caja/tickets/${encodeURIComponent(idNum)}`);
      } catch { }
      const list = tkResp && Array.isArray(tkResp.tickets) ? tkResp.tickets : [];
      const nums = list.map(t => Number(t?.numero || t?.ticket_num || t?.id || 0)).filter(n => n > 0);
      const pct = (window.getVirtualSurchargePct?.() ?? 10);
      const rate = Number(pct || 0) / 100;
      let baseSum = 0;
      let recSum = 0;
      for (const n of nums) {
        try {
          const dtk = await fetchJSON(`/api/tickets/${encodeURIComponent(n)}`);
          if (dtk) {
            tkStats.total++;
            const pagos = Array.isArray(dtk.pagos) ? dtk.pagos : [];
            if (pagos.length) {
              const tipos = new Set();
              for (const p of pagos) {
                const mNorm = normalizePayMethod(p && (p.metodo || p.medio_pago || p.medio));
                if (mNorm) tipos.add(mNorm);
              }
              if (tipos.size > 1) {
                tkStats.mix++;
              } else if (tipos.size === 1) {
                const unico = tipos.values().next().value;
                if (unico === 'EFECTIVO') tkStats.ef++;
                else if (unico === 'CLOVER') tkStats.deb++;
                else if (unico === 'MERCADOPAGO') tkStats.qr++;
              } else {
                tkStats.ef++;
              }
            } else {
              const mNorm = normalizePayMethod(dtk.medio_pago || dtk.metodo_pago || dtk.metodo || dtk.medio);
              if (mNorm === 'EFECTIVO') tkStats.ef++;
              else if (mNorm === 'CLOVER') tkStats.deb++;
              else if (mNorm === 'MERCADOPAGO') tkStats.qr++;
              else tkStats.ef++;
            }
          }
          const items = Array.isArray(dtk?.items) ? dtk.items : [];
          for (const it of items) {
            const code = String(it?.codigo || it?.producto_codigo || '').toUpperCase();
            const isVar = (code === 'VIRTUAL' || Number(it?.virtual_base || 0) > 0);
            if (!virtualBase && !virtualRecargo && isVar) {
              const qty = Number(it?.qty || it?.cantidad || 1);
              const unitFinal = Number(it?.precio || it?.precio_unitario || 0);
              if (Number(it?.virtual_base)) {
                baseSum += Number(it.virtual_base) * qty;
                recSum += Number(it.virtual_surcharge || 0) * qty;
              } else {
                const unitBase = Math.round(unitFinal / (1 + rate));
                const unitRec = unitFinal - unitBase;
                baseSum += unitBase * qty;
                recSum += unitRec * qty;
              }
            }
            if (code === 'DIARIOS') {
              const qty = Number(it?.qty || it?.cantidad || 1);
              const unitFinal = Number(it?.precio || it?.precio_unitario || 0);
              diariosTotal += unitFinal * qty;
            }
          }
        } catch { }
      }
      if (!virtualBase && !virtualRecargo) {
        if (!baseSum && !recSum) {
          const vb = Number(window.__virtualBaseTotal || 0);
          const vr = Number(window.__virtualRecargoTotal || 0);
          baseSum = vb;
          recSum = vr;
        }
        if (baseSum || recSum) {
          virtualBase = baseSum;
          virtualRecargo = recSum;
          if (!virtualTotal) virtualTotal = baseSum + recSum;
        }
      }
    } catch { }
  }
  const brutoSistema = Number(esperado || totalCalc || 0) || 0;
  const salidasTotal = Number(proveedoresTotal || 0) + Number(salidasExtra || 0);
  // Según requerimiento: Total Esperado = Venta Total (Bruta)
  const esperadoBase = brutoSistema;
  const debqrEsperado = Number(debitoPos || 0) + Number(qrPos || 0);
  const esperadoEfectivoBase = brutoSistema - debqrEsperado - salidasTotal;
  const fechaMostrar = fecha || (inicioLocal ? String(inicioLocal).split(' ')[0] : '—');
  const usuarioMostrar = usuarioNombre || '—';
  const splitDateTime = (val) => {
    if (!val) return { date: '—', time: '' };
    const parts = String(val).split(' ');
    const date = parts[0] || String(val);
    const time = parts[1] || '';
    return { date, time };
  };
  const inicioParts = splitDateTime(inicioLocal);
  const cierreParts = splitDateTime(cierreLocal);
  try {
    const prev = document.getElementById('caja-arqueo-pos-wrap');
    if (prev && prev.parentNode) prev.parentNode.removeChild(prev);
  } catch { }
  const html = `
  <div class="cm-backdrop caja-cierre-backdrop" id="caja-arqueo-pos-wrap">
    <div class="cm-card cm-arqueo-card" role="dialog" aria-modal="true" aria-label="Arqueo de caja">
      <div class="cm-hd">
        <div class="header-info">
          <div class="header-icon"><i class="fa-solid fa-vault"></i></div>
          <div>
            <h3 id="tickets-title">Arqueo de Caja #${idNum}</h3>
            <p class="muted">Verificación de valores y cierre de sesión</p>
          </div>
        </div>
        <button id="cm-arq-close" class="modal-close">✕</button>
      </div>
      <div class="arq-sub-hd">
        <div class="arq-sub-hd-item">
          <span class="arq-label">Operador</span>
          <span class="arq-value">${usuarioMostrar}</span>
        </div>
        <div class="arq-sub-hd-item">
          <span class="arq-label">Fecha</span>
          <span class="arq-value">${fechaMostrar}</span>
        </div>
        <div class="arq-sub-hd-item">
          <span class="arq-label">Inicio</span>
          <span class="arq-value">${inicioParts.date} <small>${inicioParts.time}</small></span>
        </div>
        <div class="arq-sub-hd-item">
          <span class="arq-label">Cierre</span>
          <span class="arq-value">${cierreParts.date} <small>${cierreParts.time}</small></span>
        </div>
      </div>
      
      <div class="cm-bd">
        <!-- Columna 1: Información y Sistema -->
        <div class="arq-col arq-col-stats">

          <div class="arq-section">
            <span class="arq-section-title"><i class="fa-solid fa-laptop-medical"></i> Resumen de Sistema</span>
            <div class="arq-info-card arq-system-summary">
              <div class="arq-data-row"><span class="arq-label"><i class="fa-solid fa-calculator"></i> Venta Total</span><span class="arq-value" id="arq-sistema-total">$ 0</span></div>
              <div class="arq-metodos-grid">
                <div class="arq-data-row arq-metodo-item">
                  <span class="arq-label"><i class="fa-solid fa-money-bill-wave"></i> Efectivo</span>
                  <span class="arq-value" id="arq-met-ef">$ 0</span>
                </div>
                <div class="arq-data-row arq-metodo-item">
                  <span class="arq-label"><i class="fa-solid fa-credit-card"></i> Clover</span>
                  <span class="arq-value" id="arq-met-deb">$ 0</span>
                </div>
                <div class="arq-data-row arq-metodo-item">
                  <span class="arq-label"><i class="fa-solid fa-qrcode"></i> MercadoPago</span>
                  <span class="arq-value" id="arq-met-qr">$ 0</span>
                </div>
                <div class="arq-data-row arq-metodo-item">
                  <span class="arq-label"><i class="fa-solid fa-arrow-right-from-bracket"></i> Salidas</span>
                  <span class="arq-value" id="arq-met-sal">$ 0</span>
                </div>
              </div>
              <div class="arq-data-row"><span class="arq-label"><i class="fa-solid fa-hand-holding-dollar"></i> Salidas Extra</span><span class="arq-value" id="arq-salidas">$ 0</span></div>
              <div class="arq-data-row"><span class="arq-label"><i class="fa-solid fa-mobile-screen"></i> Venta Virtual</span><span class="arq-value" id="arq-virtual">$ 0</span></div>
              <div class="arq-data-row"><span class="arq-label"><i class="fa-solid fa-newspaper"></i> Diarios</span><span class="arq-value" id="arq-diarios">$ 0</span></div>
              
              <div class="arq-data-row" style="margin-top: 6px; border-top: 1px dashed rgba(255,255,255,0.1); padding-top: 6px;">
                <span class="arq-label"><i class="fa-solid fa-ticket"></i> Tickets del Turno</span>
                <span class="arq-value" id="arq-tickets-total">0</span>
              </div>
              <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 4px; margin-top: 4px; padding-left: 8px; opacity: 0.8;">
                <div class="arq-data-row"><span class="arq-label" style="font-size: 0.6rem;">Efectivo:</span><span class="arq-value" id="arq-tk-ef" style="font-size: 0.75rem;">0</span></div>
                <div class="arq-data-row"><span class="arq-label" style="font-size: 0.6rem;">MercadoPago:</span><span class="arq-value" id="arq-tk-qr" style="font-size: 0.75rem;">0</span></div>
                <div class="arq-data-row"><span class="arq-label" style="font-size: 0.6rem;">Clover:</span><span class="arq-value" id="arq-tk-deb" style="font-size: 0.75rem;">0</span></div>
                <div class="arq-data-row"><span class="arq-label" style="font-size: 0.6rem;">Mixto:</span><span class="arq-value" id="arq-tk-mix" style="font-size: 0.75rem;">0</span></div>
              </div>
            </div>
          </div>

          <div class="arq-section arq-salidas-section">
            <span class="arq-section-title"><i class="fa-solid fa-list-check"></i> Detalle de Salidas</span>
            <!-- Inline list for larger screens (1600x900+) -->
            <div id="arq-salidas-list" class="arq-salidas-inline"></div>
            <!-- Compact total + button for smaller screens (1366x768) -->
            <div class="arq-salidas-compact arq-info-card" style="display:flex; align-items:center; justify-content:space-between;">
              <span id="arq-salidas-total-label" style="font-weight:700; font-size:0.95rem;">$ 0</span>
              <button id="arq-btn-ver-salidas" class="btn-icon-tiny primary" title="Ver detalle de salidas" style="font-size:0.7rem; padding:4px 10px; border-radius:6px;"><i class="fa-solid fa-eye"></i> Ver detalle</button>
            </div>
          </div>
        </div>

        <!-- Columna 2: POSNET -->
        <div class="arq-col arq-col-main">
          <div class="arq-section">
            <span class="arq-section-title"><i class="fa-solid fa-credit-card"></i> Ventas POSNET (Clover + MercadoPago)</span>
            <div class="arq-info-card">
              <div class="arq-data-row">
                <span class="arq-label">Esperado en Sistema</span>
                <span class="arq-value" id="arq-debqr-esperado" style="font-size: 1.1rem; color: var(--pos-primary);">$ 0</span>
              </div>
            </div>
          </div>

          <div class="arq-section">
            <div style="display:flex; justify-content:space-between; align-items:center;">
               <span class="arq-section-title"><i class="fa-solid fa-file-invoice-dollar"></i> Cupones / Tickets POS</span>
               <button id="arq-add-posnet" class="btn-icon-tiny primary" title="Agregar ticket"><i class="fa-solid fa-plus"></i></button>
            </div>
            <div id="arq-posnet-list"></div>
          </div>

          <div class="arq-section" style="margin-top: auto;">
            <div class="arq-diff-box" id="arq-debqr-diff-container">
              <div class="arq-label">Diferencia Posnet</div>
              <div class="arq-diff-amount" id="arq-debqr-diferencia">$ 0</div>
              <div class="arq-data-row" style="margin-top:8px; opacity:0.6;"><span class="arq-label">Contado:</span><span class="arq-value" id="arq-debqr-contado">$ 0</span></div>
            </div>
          </div>
        </div>

        <!-- Columna 3: Efectivo -->
        <div class="arq-col arq-col-cash">
          <div class="arq-section" style="flex:1;">
            <span class="arq-section-title"><i class="fa-solid fa-money-bill-1-wave"></i> Conteo de Billetes</span>
            <div class="arq-bill-list">
               ${[20000, 10000, 2000, 1000, 500, 200, 100, 50, 20, 10].map(val => `
                 <div class="arq-bill-row">
                   <div class="arq-bill-label"><i class="fa-solid fa-money-bill-alt"></i> $ ${val.toLocaleString('es-AR')}</div>
                   <input id="arq-n-${val}" class="arq-bill-input" type="number" min="0" step="1" placeholder="0" />
                 </div>
               `).join('')}
            </div>
          </div>

          <div class="arq-section" style="margin-top: 8px;">
            <div class="arq-info-card">
               <div class="arq-data-row"><span class="arq-label">Esperado Efectivo <small id="arq-efectivo-formula-text"></small></span><span class="arq-value" id="arq-total-esperado">$ 0</span></div>
               <div class="arq-data-row"><span class="arq-label">Efectivo Contado</span><span class="arq-value" id="arq-total-efectivo-contado" style="color:#10b981;">$ 0</span></div>
               <div class="arq-data-row" style="border-top: 1px solid rgba(255,255,255,0.05); padding-top: 3px; margin-top: 3px;">
                  <span class="arq-label">Diferencia Efectivo</span>
                  <span class="arq-value" id="arq-efectivo-diferencia" style="font-weight: 900;">$ 0</span>
               </div>
            </div>
            
            <div class="arq-diff-box" id="arq-total-diff-container">
              <div class="arq-data-row" style="margin-bottom: 4px;">
                <span class="arq-label"><i class="fa-solid fa-calculator"></i> TOTAL ESPERADO <small>(Venta Bruta)</small></span>
                <span class="arq-value" id="total-esperado-formula-val" style="font-size: 1rem;">$ 0</span>
              </div>
              
              <div class="arq-data-row" style="margin-bottom: 6px;">
                <span class="arq-label"><i class="fa-solid fa-hand-holding-dollar"></i> TOTAL CONTADO <small>(Efect + Clover + MercadoPago + Salidas)</small></span>
                <span class="arq-value" id="arq-total-contado" style="font-size: 1rem; color: #10b981;">$ 0</span>
              </div>

              <div style="border-top: 1px solid rgba(255,255,255,0.1); padding-top: 6px;">
                <div class="arq-label" style="font-size: 0.8rem; margin-bottom: 2px; opacity: 1; color: #fff;">DIFERENCIA FINAL</div>
                <div class="arq-diff-amount" id="arq-total-diferencia" style="font-size: 1.8rem;">$ 0</div>
                <div id="arq-total-real-hint" style="font-size: 0.7rem; opacity: 0.8; margin-top: 3px; color: var(--pos-primary); font-weight: 800;"></div>
              </div>
            </div>
          </div>
        </div>
      </div>

      <div class="modal-footer">
        <button id="cm-arq-note" class="btn btn-ghost-premium"><i class="fa-solid fa-note-sticky"></i> Nota</button>
        <button id="cm-arq-print" class="btn btn-ghost-premium"><i class="fa-solid fa-print"></i> Imprimir</button>
        <button id="cm-arq-confirm" class="btn btn-primary-premium" style="padding-left:30px; padding-right:30px;">
          <i class="fa-solid fa-check-double"></i> CONFIRMAR ARQUEO
        </button>
      </div>
    </div>
  </div>`;
  const wrap = document.createElement('div');
  wrap.innerHTML = html;
  const modal = wrap.firstElementChild;
  if (!modal) return;
  document.body.appendChild(modal);
  if (opts.autoPreviewOnly) {
    try { modal.style.display = 'none'; } catch { }
  }
  try {
    const card = modal.querySelector('.cm-card');
    // Sizing handled by CSS for better performance and no-scroll layout
  } catch { }
  let escHandler = null;
  const close = () => {
    try { modal.remove(); } catch { }
    try {
      if (escHandler) {
        document.removeEventListener('keydown', escHandler, { capture: true });
        escHandler = null;
      }
    } catch { }
  };
  escHandler = (e) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      close();
    }
  };
  document.addEventListener('keydown', escHandler, { capture: true });
  modal.addEventListener('click', (e) => { if (e.target.id === 'caja-arqueo-pos-wrap') close(); });
  modal.querySelector('#cm-arq-close')?.addEventListener('click', close);
  const fmtARS = (n) => new Intl.NumberFormat('es-AR', {
    style: 'currency',
    currency: 'ARS',
    maximumFractionDigits: 0
  }).format(Number(n || 0));
  const totalEsperadoEl = modal.querySelector('#arq-total-esperado');
  const totalContadoLabel = modal.querySelector('#arq-total-contado');
  const totalDiffEl = modal.querySelector('#arq-total-diferencia');
  const totalEfContadoEl = modal.querySelector('#arq-total-efectivo-contado');
  const sistemaTotalEl = modal.querySelector('#arq-sistema-total');
  const salidasEl = modal.querySelector('#arq-salidas');
  const salidasListBox = modal.querySelector('#arq-salidas-list');
  const virtualEl = modal.querySelector('#arq-virtual');
  const diariosEl = modal.querySelector('#arq-diarios');
  const metEfEl = modal.querySelector('#arq-met-ef');
  const metDebEl = modal.querySelector('#arq-met-deb');
  const metQrEl = modal.querySelector('#arq-met-qr');
  const metSalEl = modal.querySelector('#arq-met-sal');
  const debqrEsperadoEl = modal.querySelector('#arq-debqr-esperado');
  const posnetListEl = modal.querySelector('#arq-posnet-list');
  const addPosnetBtn = modal.querySelector('#arq-add-posnet');
  const debqrContadoEl = modal.querySelector('#arq-debqr-contado');
  const debqrDiffEl = modal.querySelector('#arq-debqr-diferencia');
  if (totalEsperadoEl) {
    const baseText = fmtARS(esperadoEfectivoBase);
    totalEsperadoEl.textContent = baseText;

    // Nueva fórmula detallada: (ventasEfectivo efectivo - salidasTotal salidas de dinero)
    const ventasEfe = brutoSistema - debqrEsperado;
    const formulaEl = modal.querySelector('#arq-efectivo-formula-text');
    if (formulaEl) {
      formulaEl.textContent = `(${fmtARS(ventasEfe)} efectivo - ${fmtARS(salidasTotal)} salidas de dinero)`;
    }
  }
  if (sistemaTotalEl) sistemaTotalEl.textContent = fmtARS(totalCalc);
  const efNum = Number(efectivoSistema || (totalCalc - debitoPos - qrPos - proveedoresTotal - salidasExtra) || 0);
  const debNum = Number(debitoPos || 0);
  const qrNum = Number(qrPos || 0);
  const salNum = Number(salidasTotal || 0);
  if (metEfEl) metEfEl.textContent = fmtARS(efNum);
  if (metDebEl) metDebEl.textContent = fmtARS(debNum);
  if (metQrEl) metQrEl.textContent = fmtARS(qrNum);
  if (metSalEl) metSalEl.textContent = fmtARS(salNum);
  if (salidasEl) salidasEl.textContent = fmtARS(salidasTotal);
  const salidasTotalLabel = modal.querySelector('#arq-salidas-total-label');
  if (salidasTotalLabel) {
    salidasTotalLabel.textContent = fmtARS(salidasTotal);
  }
  if (salidasListBox) {
    if (!Array.isArray(salidasDetalleItems) || !salidasDetalleItems.length) {
      salidasListBox.innerHTML = '<div class="salida-item" style="opacity:0.5;font-size:0.8rem;padding:6px 0;">Sin salidas registradas</div>';
    } else {
      salidasListBox.innerHTML = salidasDetalleItems.map(it => {
        const nombre = String(it?.concepto || '').trim() || 'Salida';
        const montoNum = Number(it?.monto || 0) || 0;
        const montoTxt = fmtARS(montoNum);
        return `<div class="salida-item"><span class="salida-nombre">${nombre}</span><span class="salida-monto">${montoTxt}</span></div>`;
      }).join('');
    }
  }
  if (virtualEl) {
    const totalV = Number(virtualTotal || 0);
    const baseV = Number(virtualBase || 0);
    const recV = Number(virtualRecargo || 0);
    if (baseV > 0 || recV > 0) {
      virtualEl.textContent = `${fmtARS(totalV)} (${fmtARS(baseV)} + ${fmtARS(recV)} RECARGO)`;
    } else {
      virtualEl.textContent = fmtARS(totalV);
    }
  }
  if (diariosEl) {
    diariosEl.textContent = fmtARS(diariosTotal || 0);
  }

  // Populate Ticket Stats
  try {
    const tTotal = modal.querySelector('#arq-tickets-total');
    const tEf = modal.querySelector('#arq-tk-ef');
    const tQr = modal.querySelector('#arq-tk-qr');
    const tDeb = modal.querySelector('#arq-tk-deb');
    const tMix = modal.querySelector('#arq-tk-mix');

    if (tTotal) tTotal.textContent = tkStats.total || '0';
    if (tEf) tEf.textContent = tkStats.ef || '0';
    if (tQr) tQr.textContent = tkStats.qr || '0';
    if (tDeb) tDeb.textContent = tkStats.deb || '0';
    if (tMix) tMix.textContent = tkStats.mix || '0';
  } catch { }
  const billetes = [
    { id: 'arq-n-20000', valor: 20000 },
    { id: 'arq-n-10000', valor: 10000 },
    { id: 'arq-n-2000', valor: 2000 },
    { id: 'arq-n-1000', valor: 1000 },
    { id: 'arq-n-500', valor: 500 },
    { id: 'arq-n-200', valor: 200 },
    { id: 'arq-n-100', valor: 100 },
    { id: 'arq-n-50', valor: 50 },
    { id: 'arq-n-20', valor: 20 },
    { id: 'arq-n-10', valor: 10 }
  ];
  let efectivoContado = 0;
  let debqrContado = 0;
  let ultimoContado = 0;
  let notaTexto = '';
  try {
    const savedNota = localStorage.getItem('pos_arqueo_nota_' + idNum);
    if (savedNota && typeof savedNota === 'string') {
      notaTexto = savedNota.trim();
    }
    // Si no hay nota local, usar la del servidor que inyectamos en meta
    if (!notaTexto && meta && meta.nota) {
      notaTexto = meta.nota;
    }
  } catch { }

  const gatherArqueoData = () => {
    const billetesDetalle = {};
    for (const b of billetes) {
      const inp = modal.querySelector('#' + b.id);
      if (!inp) continue;
      const cant = Number(inp.value || 0);
      if (cant > 0) billetesDetalle[String(b.valor)] = cant;
    }
    const posnetValores = [];
    try {
      if (posnetListEl) {
        const inps = posnetListEl.querySelectorAll('.arq-posnet-input');
        for (let i = 0; i < inps.length && i < 3; i++) {
          const v = Number(inps[i].value || 0);
          posnetValores[i] = !Number.isNaN(v) && v > 0 ? v : 0;
        }
      }
    } catch { }
    const docInfo = buildArqueoCajaDoc();
    return {
      caja_id: idNum,
      contado: Number(ultimoContado || 0) || 0,
      efectivo_contado: Number(efectivoContado || 0) || 0,
      debqr_contado: Number(debqrContado || 0) || 0,
      billetes: billetesDetalle,
      posnet: posnetValores,
      doc_html: docInfo?.html || '',
      nota: notaTexto || ''
    };
  };

  const syncArqueoToServer = async () => {
    try {
      const data = gatherArqueoData();
      await fetchJSON('/api/caja/arqueo', {
        method: 'POST',
        body: JSON.stringify(data)
      });
    } catch (e) { }
  };
  const recalcTotales = () => {
    const totalEsperadoFinal = Number(esperadoBase || 0);
    const totalContadoReal = Number(efectivoContado || 0) + Number(debqrContado || 0);
    ultimoContado = totalContadoReal;

    if (totalEfContadoEl) totalEfContadoEl.textContent = fmtARS(efectivoContado);
    const efDiffEl = modal.querySelector('#arq-efectivo-diferencia');
    if (efDiffEl) {
      const espEf = Number(esperadoEfectivoBase || 0);
      const diffEf = Number(efectivoContado || 0) - espEf;

      const sign = diffEf === 0 ? '' : (diffEf > 0 ? '+' : '-');
      efDiffEl.textContent = `${sign} ${fmtARS(Math.abs(diffEf))}`;
      efDiffEl.style.color = diffEf >= 0 ? '#10b981' : '#f43f5e';
    }

    // Actualizar UI Cuadro Final
    if (totalContadoLabel) totalContadoLabel.textContent = fmtARS(efectivoContado + debqrContado + salidasTotal);
    const espFormulaEl = modal.querySelector('#total-esperado-formula-val');
    if (espFormulaEl) espFormulaEl.textContent = fmtARS(totalEsperadoFinal);

    // Actualizar el desglose visual (Hint)
    const hintEl = modal.querySelector('#arq-total-real-hint');
    if (hintEl) {
      hintEl.innerHTML = `<i class="fa-solid fa-calculator"></i> ${fmtARS(efectivoContado)} Efe + ${fmtARS(debqrContado)} Tarj + ${fmtARS(salidasTotal)} Salidas`;
    }

    if (totalDiffEl) {
      const totalContadoReal = efectivoContado + debqrContado + salidasTotal;
      const diffTotal = totalContadoReal - totalEsperadoFinal;
      const abs = Math.abs(diffTotal);
      const sign = diffTotal === 0 ? '' : (diffTotal > 0 ? '+' : '-');
      totalDiffEl.textContent = sign ? `${sign} ${fmtARS(abs)}` : fmtARS(abs);
      totalDiffEl.dataset.sign = diffTotal === 0 ? '0' : (diffTotal > 0 ? '1' : '-1');

      const container = modal.querySelector('#arq-total-diff-container');
      if (container) {
        container.classList.remove('positive', 'negative');
        if (diffTotal > 0) container.classList.add('positive');
        else if (diffTotal < 0) container.classList.add('negative');
      }
    }
  };
  const recalcEfectivo = () => {
    let total = 0;
    for (const b of billetes) {
      const inp = modal.querySelector('#' + b.id);
      if (!inp) continue;
      const cant = Number(inp.value || 0);
      if (cant > 0) total += cant * b.valor;
    }
    efectivoContado = total;
    recalcTotales();
  };
  const billeteInputs = [];
  billetes.forEach(b => {
    const inp = modal.querySelector('#' + b.id);
    if (inp) {
      billeteInputs.push(inp);
      inp.addEventListener('input', recalcEfectivo);
    }
  });
  billeteInputs.forEach((inp, idx) => {
    inp.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        const next = billeteInputs[idx + 1] || billeteInputs[0];
        if (next) {
          try { next.focus(); } catch { }
          try {
            if (typeof next.select === 'function') next.select();
          } catch { }
        }
      }
    });
  });
  try {
    if (meta && meta.billetes && typeof meta.billetes === 'object') {
      for (const b of billetes) {
        const inp = modal.querySelector('#' + b.id);
        if (!inp) continue;
        const saved = Number(meta.billetes[String(b.valor)] || 0);
        if (!Number.isNaN(saved) && saved > 0) {
          inp.value = String(saved);
        }
      }
    }
  } catch { }
  recalcEfectivo();
  const recalcDebqrFromInputs = () => {
    let sum = 0;
    if (posnetListEl) {
      const inps = posnetListEl.querySelectorAll('.arq-posnet-input');
      inps.forEach(inp => {
        const v = Number(inp.value || 0);
        if (v > 0 && !Number.isNaN(v)) sum += v;
      });
    }
    debqrContado = sum;
    if (debqrContadoEl) debqrContadoEl.textContent = fmtARS(sum);
    if (debqrDiffEl) {
      const diff = sum - debqrEsperado;
      const abs = Math.abs(diff);
      const sign = diff === 0 ? '' : (diff > 0 ? '+' : '-');
      const txt = fmtARS(abs);
      debqrDiffEl.textContent = sign ? `${sign} ${txt}` : txt;
      debqrDiffEl.dataset.sign = diff === 0 ? '0' : (diff > 0 ? '1' : '-1');

      const container = modal.querySelector('#arq-debqr-diff-container');
      if (container) {
        container.classList.remove('positive', 'negative');
        if (diff > 0) container.classList.add('positive');
        else if (diff < 0) container.classList.add('negative');
      }
    }
    recalcTotales();
  };
  const renumberPosnetLabels = () => {
    if (!posnetListEl) return;
    const rows = posnetListEl.querySelectorAll('.arq-posnet-item');
    let idx = 1;
    rows.forEach(row => {
      const labelEl = row.querySelector('.cm-k');
      if (labelEl) labelEl.textContent = 'POSNET ' + idx;
      idx += 1;
    });
  };
  const addPosnetRow = () => {
    if (!posnetListEl) return;
    const row = document.createElement('div');
    row.className = 'arq-bill-row arq-posnet-item';
    row.style.marginBottom = '8px';
    row.innerHTML = '<div class="arq-bill-label" style="font-size:0.75rem;"><i class="fa-solid fa-credit-card"></i> <span class="cm-k"></span></div>'
      + '<div style="flex:1; display:flex; gap:10px; align-items:center; justify-content:flex-end;">'
      + '<input type="number" class="arq-bill-input arq-posnet-input" min="0" step="1" placeholder="0" style="width:110px !important;">'
      + '<button type="button" class="btn-icon-tiny danger arq-posnet-remove"><i class="fa-solid fa-trash"></i></button>'
      + '</div>';
    posnetListEl.appendChild(row);
    const input = row.querySelector('.arq-posnet-input');
    const btnRemove = row.querySelector('.arq-posnet-remove');
    if (input) {
      input.addEventListener('input', recalcDebqrFromInputs);
    }
    if (btnRemove) {
      btnRemove.addEventListener('click', () => {
        if (!posnetListEl) return;
        const items = posnetListEl.querySelectorAll('.arq-posnet-item');
        if (items.length <= 1) {
          if (input) input.value = '';
        } else {
          row.remove();
        }
        renumberPosnetLabels();
        recalcDebqrFromInputs();
      });
    }
    renumberPosnetLabels();
    recalcDebqrFromInputs();
  };
  if (addPosnetBtn) {
    addPosnetBtn.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      addPosnetRow();
    });
  }
  if (debqrEsperadoEl) debqrEsperadoEl.textContent = fmtARS(debqrEsperado);
  if (posnetListEl) {
    addPosnetRow();
    addPosnetRow();
    addPosnetRow();
    try {
      if (meta && Array.isArray(meta.posnet)) {
        const inps = posnetListEl.querySelectorAll('.arq-posnet-input');
        for (let i = 0; i < inps.length && i < meta.posnet.length && i < 3; i++) {
          const v = Number(meta.posnet[i] || 0);
          if (!Number.isNaN(v) && v > 0) {
            inps[i].value = String(v);
          }
        }
        recalcDebqrFromInputs();
      }
    } catch { }
  }
  const openNotaModal = () => {
    try {
      if (typeof window.ensureModalStyles === 'function') {
        window.ensureModalStyles();
      }
    } catch { }
    try {
      const prev = document.getElementById('arqueo-nota-wrap');
      if (prev && prev.parentNode) prev.parentNode.removeChild(prev);
    } catch { }
    const htmlNota = `
    <div class="cm-backdrop" id="arqueo-nota-wrap">
      <div class="cm-card" role="dialog" aria-modal="true" aria-label="Nota de arqueo" style="width:min(640px,96vw);max-width:96vw;display:flex;flex-direction:column;">
        <div class="cm-hd">
          <div class="cm-title">Nota de arqueo</div>
          <button id="arq-note-close" class="cm-btn">✕</button>
        </div>
        <div class="cm-bd">
          <div style="display:flex;flex-direction:column;gap:6px;width:100%;max-width:100%;align-self:stretch;grid-column:1 / -1;">
            <label for="arq-note-input" style="font-size:13px;font-weight:600;">Nota</label>
            <textarea id="arq-note-input" class="cm-input" rows="3" placeholder="Escribí aquí la nota de arqueo" style="width:100%;max-width:100%;box-sizing:border-box;display:block;min-height:85px;resize:vertical;"></textarea>
          </div>
        </div>
        <div class="cm-ft">
          <button id="arq-note-cancel" class="cm-btn">Cancelar</button>
          <button id="arq-note-save" class="cm-btn primary">Guardar nota</button>
        </div>
      </div>
    </div>`;
    const wrapNota = document.createElement('div');
    wrapNota.innerHTML = htmlNota;
    const modalNota = wrapNota.firstElementChild;
    if (!modalNota) return;
    document.body.appendChild(modalNota);
    const noteInput = modalNota.querySelector('#arq-note-input');
    if (noteInput && notaTexto) {
      noteInput.value = notaTexto;
    }
    const closeNota = () => {
      try { modalNota.remove(); } catch { }
    };
    modalNota.addEventListener('click', (e) => { if (e.target === modalNota) closeNota(); });
    modalNota.querySelector('#arq-note-close')?.addEventListener('click', closeNota);
    modalNota.querySelector('#arq-note-cancel')?.addEventListener('click', closeNota);
    const btnSave = modalNota.querySelector('#arq-note-save');
    if (btnSave && noteInput) {
      btnSave.addEventListener('click', () => {
        try {
          const value = String(noteInput.value || '').trim();
          notaTexto = value;
          try { localStorage.setItem('pos_arqueo_nota_' + idNum, notaTexto); } catch { }
        } catch { }
        closeNota();
      });
    }
  };
  const openArqueoPrintModal = (docInfo) => {
    try {
      if (typeof window.ensureModalStyles === 'function') {
        window.ensureModalStyles();
      }
    } catch { }
    try {
      const prev = document.getElementById('arqueo-print-wrap');
      if (prev && prev.parentNode) prev.parentNode.removeChild(prev);
    } catch { }
    const htmlPrint = `
    <div class="cm-backdrop" id="arqueo-print-wrap">
      <div class="cm-card" role="dialog" aria-modal="true" aria-label="Impresión de arqueo" style="width:min(880px,96vw);max-width:96vw;display:flex;flex-direction:column;height:82vh;max-height:82vh;">
        <div class="cm-hd">
          <div class="cm-title">Impresión de arqueo</div>
          <button id="arq-print-close" class="cm-btn">✕</button>
        </div>
        <div class="cm-bd" style="display:flex;flex-direction:column;gap:8px;flex:1;min-height:0;">
          <div class="muted">Revisá el contenido del arqueo antes de imprimir o cerrar.</div>
          <div style="flex:1;height:0;border-radius:8px;border:1px solid rgba(148,163,184,.45);overflow:hidden;background:#ffffff;">
            <iframe id="arq-print-preview" style="width:100%;height:100%;border:0;background:#ffffff;display:block;"></iframe>
          </div>
        </div>
        <div class="cm-ft" style="display:flex;justify-content:flex-end;gap:8px;">
          <button id="arq-print-skip" class="cm-btn">Omitir impresión</button>
          <button id="arq-print-do" class="cm-btn primary">Imprimir</button>
        </div>
      </div>
    </div>`;
    const wrap = document.createElement('div');
    wrap.innerHTML = htmlPrint;
    const modalPrint = wrap.firstElementChild;
    if (!modalPrint) return;
    document.body.appendChild(modalPrint);
    const closePrint = () => {
      try { modalPrint.remove(); } catch { }
    };
    modalPrint.addEventListener('click', (e) => { if (e.target === modalPrint) closePrint(); });
    const btnClose = modalPrint.querySelector('#arq-print-close');
    if (btnClose) {
      btnClose.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        closePrint();
      });
    }
    const btnSkip = modalPrint.querySelector('#arq-print-skip');
    if (btnSkip) {
      btnSkip.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        closePrint();
      });
    }
    const frame = modalPrint.querySelector('#arq-print-preview');
    if (frame && docInfo && docInfo.html) {
      try {
        const d = frame.contentDocument || frame.contentWindow && frame.contentWindow.document;
        if (d) {
          d.open();
          d.write(docInfo.html);
          d.close();
        }
      } catch { }
    }
    const btnDo = modalPrint.querySelector('#arq-print-do');
    if (btnDo && frame) {
      btnDo.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        try {
          const win = frame.contentWindow || frame;
          if (win && typeof win.print === 'function') {
            win.focus();
            win.print();
          }
        } catch { }
      });
    }
  };
  const btnNota = modal.querySelector('#cm-arq-note');
  if (btnNota) {
    btnNota.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      openNotaModal();
    });
  }
  const btnVerSalidas = modal.querySelector('#arq-btn-ver-salidas');
  if (btnVerSalidas) {
    btnVerSalidas.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      try {
        const prev = document.getElementById('arqueo-salidas-detalle-wrap');
        if (prev && prev.parentNode) prev.parentNode.removeChild(prev);
      } catch { }
      let filas = '';
      let totalDet = 0;
      if (Array.isArray(salidasDetalleItems) && salidasDetalleItems.length) {
        for (const it of salidasDetalleItems) {
          const nombre = String(it?.concepto || '').trim() || 'Salida de dinero';
          const montoNum = Number(it?.monto || 0) || 0;
          totalDet += montoNum;
          filas += `<div style="display:flex;justify-content:space-between;align-items:center;padding:10px 14px;border-bottom:1px solid rgba(255,255,255,0.06);">
            <span style="font-weight:600;">${nombre}</span>
            <span style="font-weight:700;font-variant-numeric:tabular-nums;">${fmtARS(montoNum)}</span>
          </div>`;
        }
      } else {
        filas = '<div style="text-align:center;padding:24px;opacity:0.5;font-size:0.85rem;">No hay salidas registradas en este turno</div>';
      }
      const htmlSal = `
      <div class="cm-backdrop" id="arqueo-salidas-detalle-wrap">
        <div class="cm-card" role="dialog" aria-modal="true" aria-label="Detalle de salidas" style="width:min(520px,96vw);max-width:96vw;display:flex;flex-direction:column;max-height:70vh;">
          <div class="cm-hd">
            <div class="header-info">
              <div class="header-icon"><i class="fa-solid fa-arrow-right-from-bracket"></i></div>
              <div>
                <h3>Detalle de Salidas</h3>
                <p class="muted">Salidas de dinero del turno</p>
              </div>
            </div>
            <button id="arq-salidas-det-close" class="modal-close">\u2715</button>
          </div>
          <div class="cm-bd" style="flex:1;min-height:0;overflow-y:auto;padding:0 !important;">
            ${filas}
          </div>
          <div class="cm-ft" style="display:flex;justify-content:space-between;align-items:center;padding:12px 16px;">
            <div style="font-weight:800;font-size:1rem;">Total: ${fmtARS(totalDet)}</div>
            <button id="arq-salidas-det-ok" class="cm-btn primary">Cerrar</button>
          </div>
        </div>
      </div>`;
      const wrapSal = document.createElement('div');
      wrapSal.innerHTML = htmlSal;
      const modalSal = wrapSal.firstElementChild;
      if (!modalSal) return;
      document.body.appendChild(modalSal);
      const closeSal = () => { try { modalSal.remove(); } catch { } };
      modalSal.addEventListener('click', (ev) => { if (ev.target === modalSal) closeSal(); });
      modalSal.querySelector('#arq-salidas-det-close')?.addEventListener('click', closeSal);
      modalSal.querySelector('#arq-salidas-det-ok')?.addEventListener('click', closeSal);
    });
  }
  const btnPrint = modal.querySelector('#cm-arq-print');
  if (btnPrint) {
    btnPrint.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      let docInfo = null;
      try {
        docInfo = buildArqueoCajaDoc();
      } catch (e2) {
        docInfo = null;
      }
      if (docInfo && docInfo.html) {
        // Guardar el HTML al imprimir para que la reimpresión muestre exactamente lo mismo
        try { localStorage.setItem('pos_arqueo_doc_' + idNum, docInfo.html); } catch (e4) { }
        // Sincronizar con el servidor
        syncArqueoToServer();
        try {
          openArqueoPrintModal(docInfo);
        } catch (e3) { }
      }
    });
  }
  const buildArqueoCajaDoc = () => {
    const usuario = usuarioMostrar || '—';
    const fechaDoc = fechaMostrar || (inicioLocal ? String(inicioLocal).split(' ')[0] : '—');
    const inicioDoc = inicioLocal || '—';
    const cierreDoc = cierreLocal || '—';
    // Usar valores REALES de la API (medios.efectivo.suma, etc.) en vez de derivar
    const vEfectivoNum = Number(efectivoSistema || 0);
    const vEfectivo = fmtARS(vEfectivoNum);
    const vDebitoNum = Number(debitoPos || 0);
    const vDebito = fmtARS(vDebitoNum);
    const vQrNum = Number(qrPos || 0);
    const vQr = fmtARS(vQrNum);
    // Total del turno = suma real de todas las ventas confirmadas (desglosado por método, incluye mixtos)
    const totalRealTurno = vEfectivoNum + vDebitoNum + vQrNum;
    const vTotal = fmtARS(totalRealTurno);
    const vDiarios = fmtARS(diariosTotal || 0);
    const vVirtualBase = fmtARS(virtualBase || 0);
    const vVirtualRecargo = fmtARS(virtualRecargo || 0);
    // Total esperado en caja = Total del turno (el total real de ventas)
    const totalEsperadoCaja = totalRealTurno;
    const totalEsperadoTxt = fmtARS(totalEsperadoCaja);
    const totalContadoReal = Number(efectivoContado || 0) + Number(debqrContado || 0) + Number(salidasTotal || 0);
    const totalContadoTxt = fmtARS(totalContadoReal);
    // Diferencia = Total esperado - Total contado
    const diffCajaNum = totalEsperadoCaja - totalContadoReal;
    const diffCajaAbs = Math.abs(diffCajaNum);
    const diffCajaSign = diffCajaNum === 0 ? '' : (diffCajaNum > 0 ? '+' : '-');
    const diffCajaTxtBase = fmtARS(diffCajaAbs);
    const diffCajaTxt = diffCajaSign ? `${diffCajaSign} ${diffCajaTxtBase}` : diffCajaTxtBase;
    const salidasDetalle = (() => {
      if (!Array.isArray(salidasDetalleItems) || !salidasDetalleItems.length) return 'Sin salidas registradas';
      const partes = [];
      for (const it of salidasDetalleItems) {
        const nombre = String(it?.concepto || '').trim() || 'Salida';
        const montoNum = Number(it?.monto || 0) || 0;
        if (!montoNum) continue;
        const montoTxt = fmtARS(montoNum);
        partes.push(`${nombre} - ${montoTxt}`);
      }
      return partes.length ? partes.join(' · ') : 'Sin salidas registradas';
    })();
    const debqrEsperadoTxt = fmtARS(debqrEsperado || 0);
    const posnetValores = [0, 0, 0];
    try {
      if (posnetListEl) {
        const inps = posnetListEl.querySelectorAll('.arq-posnet-item .arq-posnet-input');
        for (let i = 0; i < 3 && i < inps.length; i++) {
          const v = Number(inps[i].value || 0);
          if (!Number.isNaN(v) && v > 0) posnetValores[i] = v;
        }
      } else if (meta && Array.isArray(meta.posnet)) {
        for (let i = 0; i < 3 && i < meta.posnet.length; i++) {
          const v = Number(meta.posnet[i] || 0);
          if (!Number.isNaN(v) && v > 0) posnetValores[i] = v;
        }
      }
    } catch { }
    const totalPosnetContadoNum = posnetValores.reduce((acc, v) => acc + v, 0) || Number(debqrContado || 0) || 0;
    const debqrContadoTxt = fmtARS(totalPosnetContadoNum);
    const debqrDiffNum = totalPosnetContadoNum - Number(debqrEsperado || 0);
    const debqrDiffAbs = Math.abs(debqrDiffNum);
    const debqrDiffSign = debqrDiffNum === 0 ? '' : (debqrDiffNum > 0 ? '+' : '-');
    const debqrDiffTxtBase = fmtARS(debqrDiffAbs);
    const debqrDiffTxt = debqrDiffSign ? `${debqrDiffSign} ${debqrDiffTxtBase}` : debqrDiffTxtBase;
    const totalEfContadoTxt = fmtARS(efectivoContado || 0);
    let filasBilletes = '';
    let hayBilletes = false;
    for (const b of billetes) {
      const inp = modal.querySelector('#' + b.id);
      if (!inp) continue;
      const cant = Number(inp.value || 0);
      if (!cant) continue;
      hayBilletes = true;
      const totalB = fmtARS(cant * b.valor);
      filasBilletes += `<tr><td>$ ${b.valor.toLocaleString('es-AR')}</td><td style="text-align:right">${cant}</td><td style="text-align:right">${totalB}</td></tr>`;
    }
    if (!filasBilletes) {
      filasBilletes = `<tr><td colspan="3" style="padding:6px 8px;font-size:12px;color:#6b7280;">Sin conteo de billetes cargado</td></tr>`;
    }
    if (hayBilletes) {
      filasBilletes += `<tr class="totals-row"><td>Total efectivo contado</td><td></td><td class="num">${totalEfContadoTxt}</td></tr>`;
    }
    let filasSalidas = '';
    let totalSalidasDet = 0;
    if (Array.isArray(salidasDetalleItems) && salidasDetalleItems.length) {
      for (const it of salidasDetalleItems) {
        const nombre = String(it?.concepto || '').trim() || 'Salida';
        const montoNum = Number(it?.monto || 0) || 0;
        if (!montoNum) continue;
        totalSalidasDet += montoNum;
        const montoTxt = fmtARS(montoNum);
        filasSalidas += `<tr><td>${nombre}</td><td class="num">${montoTxt}</td></tr>`;
      }
    }
    const totalSalTxt = fmtARS(totalSalidasDet);
    if (!filasSalidas) {
      filasSalidas = `<tr><td colspan="2" style="padding:6px 8px;font-size:12px;color:#6b7280;">Sin salidas registradas</td></tr>` +
        `<tr class="totals-row"><td>Total salidas</td><td class="num">${totalSalTxt}</td></tr>`;
    } else {
      filasSalidas += `<tr class="totals-row"><td>Total salidas</td><td class="num">${totalSalTxt}</td></tr>`;
    }
    const stampBase = cierreDoc || fechaDoc || '';
    const stamp = String(stampBase).trim().replace(/[\s\/:]+/g, '-');
    const cajaIdStr = idNum ? String(idNum) : '';
    const cajaPart = cajaIdStr ? `Caja_${cajaIdStr}` : '';
    const usuarioSlug = usuario ? String(usuario).trim().replace(/[\s\/:]+/g, '-') : '';
    const parts = ['Arqueo_de_caja'];
    if (cajaPart) parts.push(cajaPart);
    if (usuarioSlug) parts.push(`Usuario_${usuarioSlug}`);
    if (stamp) parts.push(stamp);
    const titleText = parts.join('_');
    const now = new Date();
    const dia = String(now.getDate()).padStart(2, '0');
    const mes = String(now.getMonth() + 1).padStart(2, '0');
    const anio = String(now.getFullYear());
    const numeroCaja = cajaIdStr || '0';
    const usuarioParte = usuarioSlug || 'usuario';
    const baseFilename = `ArqueoCaja${numeroCaja}-${usuarioParte}-${dia}-${mes}-${anio}-`;
    const html = `<!doctype html>
<html lang="es">
<head>
  <meta charset="utf-8">
  <title>${titleText}</title>
  <style>
    *{box-sizing:border-box;}
    html,body{margin:0;padding:0;height:100%;font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",system-ui,sans-serif;background:#ffffff;color:#0f172a;}
    @page{size:A4 portrait;margin:5mm;}
    body{display:flex;align-items:stretch;justify-content:center;}
    main{width:100%;min-height:100%;padding:6mm 8mm;background:#ffffff;display:flex;flex-direction:column;gap:7mm;}
    header{display:flex;align-items:flex-start;justify-content:space-between;border-bottom:1px solid #e5e7eb;padding-bottom:3mm;margin-bottom:4mm;}
    h1{font-size:20px;margin:0;font-weight:800;letter-spacing:.04em;text-transform:uppercase;color:#111827;}
    .badge{font-size:11px;font-weight:700;padding:4px 12px;border-radius:999px;background:#eff6ff;color:#1d4ed8;border:1px solid #bfdbfe;}
    .meta{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:3px 18px;font-size:12px;margin-top:4px;}
    .meta-item{display:flex;gap:4px;align-items:center;}
    .label{font-weight:600;color:#6b7280;min-width:100px;}
    .value{font-weight:700;color:#111827;}
    .content{flex:1;display:grid;grid-template-columns:1.05fr 0.95fr;gap:7mm;align-items:flex-start;}
    .section{display:flex;flex-direction:column;gap:6px;}
    .section-title{font-size:13px;font-weight:700;color:#111827;letter-spacing:.05em;text-transform:uppercase;}
    .section-title span{display:inline-block;border-bottom:2px solid #e5e7eb;padding-bottom:2px;}
    table{width:100%;border-collapse:collapse;font-size:12px;table-layout:fixed;}
    th,td{padding:4px 7px;border-bottom:1px solid #e5e7eb;}
    th{text-align:left;background:#f9fafb;font-weight:600;color:#374151;}
    td{text-align:left;vertical-align:middle;}
    th.num,td.num{text-align:right;font-variant-numeric:tabular-nums;}
    .totals-row td{font-weight:700;border-top:2px solid #9ca3af;background:#f3f4f6;}
    .muted{color:#6b7280;font-size:11px;line-height:1.5;}
    .summary-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:5px 8px;font-size:11px;margin-top:6px;}
    .summary-item{display:flex;flex-direction:column;gap:1px;padding:5px 7px;border-radius:6px;background:#f9fafb;border:1px solid #e5e7eb;}
    .summary-label{color:#6b7280;font-weight:500;}
    .summary-value{color:#111827;font-weight:700;font-variant-numeric:tabular-nums;}
    .footer{margin-top:auto;font-size:10px;color:#9ca3af;border-top:1px solid #e5e7eb;padding-top:2mm;text-align:right;}
  </style>
</head>
<body>
  <main>
    <header>
      <div>
        <h1>Arqueo de caja</h1>
        <div class="meta">
          <div class="meta-item"><span class="label">Usuario</span><span class="value">${usuarioParte}</span></div>
          <div class="meta-item"><span class="label">Fecha</span><span class="value">${fechaDoc}</span></div>
          <div class="meta-item"><span class="label">Inicio</span><span class="value">${inicioDoc}</span></div>
          <div class="meta-item"><span class="label">Cierre</span><span class="value">${cierreDoc}</span></div>
        </div>
      </div>
      <div class="badge">Informe automático</div>
    </header>
    <section class="section">
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-bottom:4px;">
        <div style="background:linear-gradient(135deg,#1e40af,#3b82f6);color:#fff;padding:10px 14px;border-radius:8px;text-align:center;">
          <div style="font-size:10px;font-weight:600;text-transform:uppercase;letter-spacing:.06em;opacity:.85;">Total del turno</div>
          <div style="font-size:20px;font-weight:800;margin-top:2px;font-variant-numeric:tabular-nums;">${vTotal}</div>
        </div>
        <div style="background:linear-gradient(135deg,#0f766e,#14b8a6);color:#fff;padding:10px 14px;border-radius:8px;text-align:center;">
          <div style="font-size:10px;font-weight:600;text-transform:uppercase;letter-spacing:.06em;opacity:.85;">Total tickets</div>
          <div style="font-size:20px;font-weight:800;margin-top:2px;">${tkStats.total}</div>
        </div>
      </div>
      <div class="summary-grid" style="grid-template-columns:repeat(2,minmax(0,1fr));">
        <div class="summary-item">
          <div class="summary-label">VENTA VIRTUAL</div>
          <div class="summary-value">${vVirtualBase} + (${vVirtualRecargo})</div>
          <div class="summary-label" style="margin-top:3px;">DIARIOS</div>
          <div class="summary-value">${vDiarios}</div>
        </div>
        <div class="summary-item">
          <div class="summary-label">Nota de arqueo</div>
          <div class="summary-value" style="font-weight:400;white-space:pre-wrap;">${notaTexto || 'Sin nota'}</div>
        </div>
      </div>
    </section>
    <section class="section">
      <div class="section-title"><span>Resumen de ventas</span></div>
      <table>
        <thead>
          <tr><th>Concepto</th><th class="num">Monto</th></tr>
        </thead>
        <tbody>
          <tr><td>Ventas en efectivo</td><td class="num">${vEfectivo}</td></tr>
          <tr><td>Ventas en Clover</td><td class="num">${vDebito}</td></tr>
          <tr><td>Ventas en MercadoPago</td><td class="num">${vQr}</td></tr>
          <tr class="totals-row"><td>Total del turno</td><td class="num">${vTotal}</td></tr>
        </tbody>
      </table>
    </section>
    <section class="section">
      <div class="section-title"><span>Detalle de salidas</span></div>
      <table>
        <thead>
          <tr><th>Concepto</th><th class="num">Monto</th></tr>
        </thead>
        <tbody>
          ${filasSalidas}
        </tbody>
      </table>
    </section>
    <div class="content">
      <section class="section">
        <div class="section-title"><span>Conteo de posnet</span></div>
        <table>
          <thead>
            <tr><th>Concepto</th><th class="num">Monto</th></tr>
          </thead>
          <tbody>
            <tr><td>Posnet 1</td><td class="num">${fmtARS(posnetValores[0] || 0)}</td></tr>
            <tr><td>Posnet 2</td><td class="num">${fmtARS(posnetValores[1] || 0)}</td></tr>
            <tr><td>Posnet 3</td><td class="num">${fmtARS(posnetValores[2] || 0)}</td></tr>
          </tbody>
        </table>
        <table style="margin-top:4px;border-top:2px solid #cbd5e1;">
          <tbody>
            <tr><td>Posnet esperado (sistema)</td><td class="num">${debqrEsperadoTxt}</td></tr>
            <tr><td>Posnet contado</td><td class="num">${debqrContadoTxt}</td></tr>
            <tr class="totals-row"><td>Diferencia posnet</td><td class="num">${debqrDiffTxt}</td></tr>
          </tbody>
        </table>
      </section>
      <section class="section">
        <div class="section-title"><span>Conteo de billetes</span></div>
        <table>
          <thead>
            <tr><th>Denominación</th><th style="text-align:right">Cantidad</th><th style="text-align:right">Total</th></tr>
          </thead>
          <tbody>
            ${filasBilletes}
          </tbody>
        </table>
        <table style="margin-top:4px;border-top:2px solid #cbd5e1;">
          <tbody>
            <tr><td>Efectivo esperado (ventas efect. − salidas)</td><td class="num">${fmtARS(vEfectivoNum - totalSalidasDet)}</td></tr>
            <tr><td>Efectivo contado</td><td class="num">${totalEfContadoTxt}</td></tr>
            <tr class="totals-row"><td>Diferencia efectivo</td><td class="num">${(() => { const d = Number(efectivoContado || 0) - (vEfectivoNum - totalSalidasDet); const a = Math.abs(d); const s = d === 0 ? '' : (d > 0 ? '+' : '-'); const t = fmtARS(a); return s ? s + ' ' + t : t; })()}</td></tr>
          </tbody>
        </table>
      </section>
    </div>
    <section class="section">
      <div class="section-title"><span>Caja</span></div>
      <table>
        <tbody>
          <tr><td>Total esperado en caja</td><td class="num">${totalEsperadoTxt}</td></tr>
          <tr><td>Total contado (efect + MercadoPago + Clover + salidas)</td><td class="num">${totalContadoTxt}</td></tr>
          <tr class="totals-row"><td>Diferencia</td><td class="num">${diffCajaTxt}</td></tr>
        </tbody>
      </table>
    </section>
    <div class="footer" style="margin-bottom:6mm;">
      Documento generado automáticamente por el sistema de caja.
    </div>
  </main>
</body>
</html>`;
    return { html, filename: baseFilename };
  };

  if (opts.autoPreviewOnly) {
    try {
      let info = null;
      try {
        const stored = localStorage.getItem('pos_arqueo_doc_' + idNum);
        if (stored && typeof stored === 'string') {
          const usuario = usuarioMostrar || 'usuario';
          const fechaDoc = fechaMostrar || (inicioLocal ? String(inicioLocal).split(' ')[0] : '');
          const cajaIdStr = idNum ? String(idNum) : '0';
          const usuarioSlug = usuario ? String(usuario).trim().replace(/[\s\/:]+/g, '-') : '';
          const now = new Date();
          const dia = String(now.getDate()).padStart(2, '0');
          const mes = String(now.getMonth() + 1).padStart(2, '0');
          const anio = String(now.getFullYear());
          const numeroCaja = cajaIdStr || '0';
          const usuarioParte = usuarioSlug || 'usuario';
          const baseFilename = `ArqueoCaja${numeroCaja}-${usuarioParte}-${dia}-${mes}-${anio}-`;
          info = { html: stored, filename: baseFilename };
        }
      } catch (e) { }
      if (!info) {
        // Restaurar valores contados desde meta para que buildArqueoCajaDoc() use datos reales
        try {
          if (meta) {
            if (meta.efectivoContado != null) efectivoContado = Number(meta.efectivoContado || 0) || 0;
            if (meta.debqrContado != null) debqrContado = Number(meta.debqrContado || 0) || 0;
            if (meta.contado != null) ultimoContado = Number(meta.contado || 0) || 0;
            else ultimoContado = efectivoContado + debqrContado;
          }
        } catch { }
        info = buildArqueoCajaDoc();
        if (info && info.html) {
          try { localStorage.setItem('pos_arqueo_doc_' + idNum, info.html); } catch (e) { }
        }
      }
      if (info && info.html) {
        openArqueoPrintModal(info);
      }
    } catch (e) { }
    try { close(); } catch { }
    return;
  }
  const btnConfirm = modal.querySelector('#cm-arq-confirm');
  if (btnConfirm) {
    btnConfirm.addEventListener('click', async (e) => {
      e.preventDefault();
      e.stopPropagation();
      let ok = true;
      try {
        if (typeof confirmModal === 'function') {
          ok = await confirmModal('¿Confirmar arqueo de caja?');
        }
      } catch { }
      if (!ok) return;
      try {
        const billetesDetalle = {};
        for (const b of billetes) {
          const inp = modal.querySelector('#' + b.id);
          if (!inp) continue;
          const cant = Number(inp.value || 0);
          if (cant > 0) billetesDetalle[String(b.valor)] = cant;
        }
        const contadoNum = Number(ultimoContado || 0) || 0;
        const efectivoContadoNum = Number(efectivoContado || 0) || 0;
        const debqrContadoNum = Number(debqrContado || 0) || 0;
        const posnetValores = [];
        try {
          if (posnetListEl) {
            const inps = posnetListEl.querySelectorAll('.arq-posnet-input');
            for (let i = 0; i < inps.length && i < 3; i++) {
              const v = Number(inps[i].value || 0);
              posnetValores[i] = !Number.isNaN(v) && v > 0 ? v : 0;
            }
          }
        } catch { }
        const detList = readArqueosDetalle();
        const idx = detList.findIndex(it => Number(it && it.id) === idNum);
        const update = {
          contado: contadoNum,
          efectivoContado: efectivoContadoNum,
          debqrContado: debqrContadoNum,
          billetes: billetesDetalle,
          posnet: posnetValores,
          updatedAt: Date.now()
        };
        if (idx >= 0) {
          detList[idx] = {
            ...detList[idx],
            ...update
          };
        } else {
          detList.push({
            id: idNum,
            ...update
          });
        }
        writeArqueosDetalle(detList);
        // Sincronizar con el servidor
        syncArqueoToServer();
      } catch { }
      try {
        localStorage.setItem('pos_arqueo_nota_' + idNum, notaTexto || '');
      } catch (e) { }
      let docInfo = null;
      try {
        docInfo = buildArqueoCajaDoc();
        if (docInfo && docInfo.html) {
          localStorage.setItem('pos_arqueo_doc_' + idNum, docInfo.html);
        }
      } catch (e) { }
      // Guardar PDF automáticamente en carpeta CierresDeCaja
      try {
        if (docInfo && docInfo.html && window.api && typeof window.api.send === 'function') {
          window.api.send('caja-cierre:generate-pdf', {
            html: docInfo.html,
            filename: docInfo.filename || ('ArqueoCaja' + idNum),
            skipFolderOpen: true
          });
        }
      } catch (e) { console.warn('No se pudo guardar PDF de arqueo:', e); }
      try { removeArqueoPendiente(idNum); } catch { }
      try { updateUserModal?.(); } catch { }
      try { showToast('Arqueo confirmado'); } catch { }
      close();
    });
  }
}

try {
  window.openCierreCajaModal = openCierreCajaModal;
} catch { }

try {
  window.openArqueoCajaModal = openArqueoCajaModal;
} catch { }

try {
  if (window.api && typeof window.api.receive === 'function') {
    window.api.receive('caja-cierre:pdf-done', (payload) => {
      try {
        if (typeof showToast !== 'function') return;
        if (payload && payload.ok) {
          showToast('PDF de cierre generado en CierresDeCaja');
        } else {
          showToast('No se pudo generar el PDF de cierre');
        }
      } catch (e) { }
    });
  }
} catch (e) { }
