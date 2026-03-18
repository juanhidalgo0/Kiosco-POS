// admin.js — v15 (alertas y detección de API)
// AUTO-DETECCIÓN DEL SERVIDOR POS
window.API_BASE = null;
async function tryMDNS() { const url = "http://kiosco-pos.local:3000/api/ping"; try { const res = await fetch(url, { method: 'GET' }); if (res.ok) return "http://kiosco-pos.local:3000"; } catch { } return null; }
async function tryLocalhost() { const url = "http://localhost:3000/api/ping"; try { const res = await fetch(url, { method: 'GET' }); if (res.ok) return "http://localhost:3000"; } catch { } return null; }
async function detectServer() {
  try {
    const u = new URL(location.href);
    const qApi = u.searchParams.get('api') || u.searchParams.get('server') || u.searchParams.get('host');
    if (qApi) localStorage.setItem('api_base', qApi);
  } catch { }
  const originIsLocal = /^https?:\/\/localhost(?::\d+)?/i.test(String(location.origin || ''));
  if (originIsLocal) {
    try {
      const origin = location.origin.replace(/\/$/, '');
      window.API_BASE = origin;
      localStorage.setItem('api_base', origin);
      return;
    } catch { }
  }
  const saved = localStorage.getItem('api_base');
  if (saved) {
    try {
      const u = saved.replace(/\/$/, '');
      const r = await (window.__origFetch || window.fetch)(u + "/health", { method: 'GET' });
      if (r.ok) { window.API_BASE = saved; return; }
    } catch { }
    try { localStorage.removeItem('api_base'); } catch { }
  }
  let base = await tryLocalhost();
  if (base) {
    localStorage.setItem('api_base', base);
    window.API_BASE = base;
    return;
  }
  base = await tryMDNS();
  if (base) {
    localStorage.setItem('api_base', base);
    window.API_BASE = base;
    return;
  }
  try {
    const origin = location.origin.replace(/\/$/, '');
    if (!origin.startsWith('file://')) {
      window.API_BASE = origin;
      localStorage.setItem('api_base', window.API_BASE);
      return;
    }
  } catch { }
  try { openServerConfigModal(); } catch { }
}
try { if (!window.__origFetch) window.__origFetch = window.fetch.bind(window); } catch { }
window.fetch = async function (input, init) {
  const baseFetch = window.__origFetch || window.fetch.bind(window);
  if (typeof input === 'string' && input.startsWith('/api')) { if (!window.API_BASE) await detectServer(); return baseFetch(window.API_BASE + input, init); }
  return baseFetch(input, init);
};
detectServer();
console.log('admin.js v15');
function showToast(msg, time = 2500) {
  let t = $('#toast');
  if (!t) {
    t = document.createElement('div');
    t.id = 'toast';
    t.className = 'toast hidden';
    document.body.appendChild(t);
  }
  t.textContent = msg;
  t.classList.remove('hidden');
  t.classList.add('show');
  setTimeout(() => {
    t.classList.remove('show');
    setTimeout(() => t.classList.add('hidden'), 200);
  }, time);
}



const $ = s => document.querySelector(s);
const $$ = s => Array.from(document.querySelectorAll(s));
// Fallback para evitar errores si unfreeze no está cargado
if (typeof window.unfreezeUI !== 'function') { window.unfreezeUI = function () { }; }

function showError(err, context) {
  try {
    const m = document.getElementById('error-modal');
    const msg = document.getElementById('error-msg');
    const url = document.getElementById('error-url');
    const det = document.getElementById('error-details');
    const copy = document.getElementById('error-copy');
    const ok = document.getElementById('error-ok');
    const cls = document.getElementById('error-close');
    if (!m) return alert(String(err?.message || err || 'Error'));
    const u = (context && context.url) || (typeof context === 'string' ? context : '') || '';
    const stack = String(err?.stack || '');
    const body = (context && context.body) ? JSON.stringify(context.body) : '';
    msg.textContent = String(err?.message || err || 'Error');
    url.textContent = String(u);
    det.textContent = [stack && ('Stack:\n' + stack), body && ('Body:\n' + body)].filter(Boolean).join('\n\n');
    m.classList.remove('hidden'); m.classList.add('show'); m.setAttribute('aria-hidden', 'false');
    try { m.style.display = 'flex'; document.documentElement.classList.add('modal-open'); document.body.classList.add('modal-open'); } catch { }
    const bd = m.querySelector('.modal-backdrop'); if (bd) { try { bd.style.display = 'block'; bd.style.pointerEvents = 'auto'; } catch { } }
    if (copy && !copy._b) { copy._b = true; copy.addEventListener('click', async () => { try { await navigator.clipboard.writeText(`${msg.textContent}\nURL: ${url.textContent}\n\n${det.textContent}`); showToast('Copiado'); } catch { } }); }
    const closeFn = () => { try { m.classList.add('hidden'); m.classList.remove('show'); m.style.display = 'none'; document.documentElement.classList.remove('modal-open'); document.body.classList.remove('modal-open'); } catch { } };
    if (ok && !ok._b) { ok._b = true; ok.addEventListener('click', closeFn); }
    if (cls && !cls._b) { cls._b = true; cls.addEventListener('click', closeFn); }
  } catch (e) { try { alert(String(err?.message || err || 'Error')); } catch { } }
}

window.addEventListener('error', (ev) => {
  try { showError(ev.error || new Error(String(ev.message || 'Error')), { url: ev.filename + ':' + ev.lineno }); } catch { }
});
window.addEventListener('unhandledrejection', (ev) => {
  try { const reason = ev.reason instanceof Error ? ev.reason : new Error(String(ev.reason || 'Promise rejection')); showError(reason, {}); } catch { }
});

function openServerConfigModal() {
  const m = document.getElementById('server-config-modal');
  const inp = document.getElementById('server-url-input');
  const btnTest = document.getElementById('server-test');
  const btnSave = document.getElementById('server-save');
  const btnClose = document.getElementById('server-close');
  if (!m) return;
  m.classList.remove('hidden');
  m.classList.add('show');
  m.setAttribute('aria-hidden', 'false');
  try { m.style.display = 'flex'; document.documentElement.classList.add('modal-open'); document.body.classList.add('modal-open'); } catch { }
  const bd = m.querySelector('.modal-backdrop'); if (bd) { try { bd.style.display = 'block'; bd.style.pointerEvents = 'auto'; } catch { } }
  try { inp?.focus(); inp?.select?.(); } catch { }
  if (btnClose && !btnClose._b) { btnClose._b = true; btnClose.addEventListener('click', () => { try { m.classList.add('hidden'); m.classList.remove('show'); m.style.display = 'none'; document.documentElement.classList.remove('modal-open'); document.body.classList.remove('modal-open'); } catch { } }); }
  if (btnTest && !btnTest._b) {
    btnTest._b = true; btnTest.addEventListener('click', async () => {
      const url = String(inp?.value || '').trim().replace(/\/$/, ''); if (!/^https?:\/\//.test(url)) { showToast('URL inválida'); return; }
      try { const r = await fetch(url + '/health', { method: 'GET' }); if (r.ok) showToast('Servidor OK'); else showToast('Servidor no responde'); } catch { showToast('Error de red'); }
    });
  }
  if (btnSave && !btnSave._b) {
    btnSave._b = true; btnSave.addEventListener('click', async () => {
      const url = String(inp?.value || '').trim().replace(/\/$/, ''); if (!/^https?:\/\//.test(url)) { showToast('URL inválida'); return; }
      try { const r = await fetch(url + '/health', { method: 'GET' }); if (!r.ok) { showToast('Servidor no responde'); return; } } catch { showToast('Error de red'); return; }
      try { localStorage.setItem('api_base', url); window.API_BASE = url; showToast('Servidor guardado'); } catch { }
      try { m.classList.add('hidden'); m.classList.remove('show'); m.style.display = 'none'; document.documentElement.classList.remove('modal-open'); document.body.classList.remove('modal-open'); } catch { }
    });
  }
}

// ========= Cambio de contraseña de admin (gate) =========
function togglePwdVisibility(input, btn) {
  if (!input || !btn) return;
  const eye = btn.querySelector('.icon-eye');
  const eyeOff = btn.querySelector('.icon-eye-off');
  const wasHidden = input.type === 'password';
  input.type = wasHidden ? 'text' : 'password';
  if (eye && eyeOff) {
    eye.style.display = wasHidden ? 'none' : '';
    eyeOff.style.display = wasHidden ? '' : 'none';
  }
  try {
    btn.classList.toggle('showing', wasHidden);
    btn.setAttribute('aria-label', wasHidden ? 'Ocultar contraseña' : 'Mostrar contraseña');
  } catch { }
}

function openAdminPassModal() {
  const m = document.getElementById('admin-pass-modal');
  if (!m) return;
  const current = document.getElementById('admin-pass-current');
  const next = document.getElementById('admin-pass-new');
  const err = document.getElementById('admin-pass-error');
  if (err) err.textContent = '';
  if (current) current.value = '';
  if (next) next.value = '';
  m.classList.remove('hidden');
  m.classList.add('show');
  m.setAttribute('aria-hidden', 'false');
  try {
    m.style.display = 'flex';
    m.style.zIndex = '300000';
    document.documentElement.classList.add('modal-open');
    document.body.classList.add('modal-open');
    let gbd = document.getElementById('admin-global-backdrop');
    if (!gbd) {
      gbd = document.createElement('div');
      gbd.id = 'admin-global-backdrop';
      document.body.appendChild(gbd);
    }
    gbd.classList.add('show');
  } catch { }
  let bd = m.querySelector('.modal-backdrop');
  if (!bd) { bd = document.createElement('div'); bd.className = 'modal-backdrop'; m.insertBefore(bd, m.firstChild); }
  if (bd) { bd.style.display = 'block'; bd.style.pointerEvents = 'auto'; bd.style.zIndex = '299999'; }
  const close = () => {
    try {
      m.classList.add('hidden');
      m.classList.remove('show');
      m.style.display = 'none';
      document.documentElement.classList.remove('modal-open');
      document.body.classList.remove('modal-open');
      try {
        const anyOpen = document.querySelector(
          '#tools-modal.show, #admin-pass-modal.show, #proveedores-modal.show, #prod-modal.show, #ingreso-modal.show, #pos-realtime-modal.show'
        );
        if (!anyOpen) {
          document.getElementById('admin-global-backdrop')?.classList.remove('show');
        }
      } catch { }
    } catch { }
  };
  if (bd && !bd._apb) { bd._apb = true; bd.addEventListener('click', close); }
  const btnClose = document.getElementById('admin-pass-close');
  const btnCancel = document.getElementById('admin-pass-cancel');
  const btnOk = document.getElementById('admin-pass-ok');
  if (btnClose && !btnClose._apb) { btnClose._apb = true; btnClose.addEventListener('click', close); }
  if (btnCancel && !btnCancel._apb) { btnCancel._apb = true; btnCancel.addEventListener('click', close); }
  const btnCurrentToggle = document.getElementById('admin-pass-current-toggle');
  const btnNewToggle = document.getElementById('admin-pass-new-toggle');
  if (btnCurrentToggle && !btnCurrentToggle._apb) { btnCurrentToggle._apb = true; btnCurrentToggle.addEventListener('click', () => togglePwdVisibility(current, btnCurrentToggle)); }
  if (btnNewToggle && !btnNewToggle._apb) { btnNewToggle._apb = true; btnNewToggle.addEventListener('click', () => togglePwdVisibility(next, btnNewToggle)); }
  if (btnOk && !btnOk._apb) {
    btnOk._apb = true;
    btnOk.addEventListener('click', async () => {
      try {
        const cur = String(current?.value || '').trim();
        const neu = String(next?.value || '').trim();
        if (!cur || !neu) {
          if (err) err.textContent = 'Completá ambos campos.';
          return;
        }
        if (neu.length < 4) {
          if (err) err.textContent = 'La nueva contraseña debe tener al menos 4 caracteres.';
          return;
        }
        if (err) err.textContent = '';
        const body = { current: cur, new1: neu, new2: neu };
        const res = await fetch('/api/admin/gate/change-pass', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          credentials: 'include',
          body: JSON.stringify(body)
        });
        if (!res.ok) {
          let msg = 'No se pudo cambiar la contraseña.';
          try {
            const t = await res.text();
            const j = JSON.parse(t || '{}');
            if (j && j.error === 'CREDENCIALES_INVALIDAS') msg = 'Contraseña actual incorrecta.';
            else if (j && j.error === 'NO_MATCH') msg = 'Las contraseñas nuevas no coinciden.';
          } catch { }
          if (err) err.textContent = msg;
          return;
        }
        try { await res.json().catch(() => null); } catch { }
        showToast('Contraseña de admin actualizada');
        close();
      } catch (e) {
        if (err) err.textContent = 'Error al guardar la contraseña.';
      }
    });
  }
  try { current?.focus(); current?.select?.(); } catch { }
}

document.addEventListener('DOMContentLoaded', () => {
  try {
    const btn = document.getElementById('btn-admin-pass');
    if (btn && !btn._apb) {
      btn._apb = true;
      btn.addEventListener('click', (ev) => {
        ev.preventDefault();
        openAdminPassModal();
      });
    }
  } catch { }
});


/* ============= Helpers HTTP ============= */
async function get(url) {
  const r = await fetch(url, { credentials: 'include' });
  if (!r.ok) throw new Error(await r.text().catch(() => r.statusText));
  return r.json().catch(() => ({}));
}
async function post(url, body) {
  const r = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, credentials: 'include', body: JSON.stringify(body) });
  if (!r.ok) throw new Error(await r.text().catch(() => r.statusText));
  return r.json().catch(() => ({}));
}
async function put(url, body) {
  const r = await fetch(url, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, credentials: 'include', body: JSON.stringify(body) });
  if (!r.ok) throw new Error(await r.text().catch(() => r.statusText));
  return r.json().catch(() => ({}));
}
async function del(url) {
  const r = await fetch(url, { method: 'DELETE', credentials: 'include' });
  if (!r.ok) throw new Error(await r.text().catch(() => r.statusText));
  return r.json().catch(() => ({}));
}

const btnTools = document.getElementById('btn-tools');
const toolsModal = document.getElementById('tools-modal');
const toolsClose = document.getElementById('tools-close');
let toolsEscHandler = null;

function openToolsModal() {
  if (!toolsModal) return;
  toolsModal.classList.remove('hidden');
  toolsModal.classList.add('show');
  toolsModal.setAttribute('aria-hidden', 'false');
  try {
    toolsModal.style.display = 'flex';
    document.documentElement.classList.add('modal-open');
    document.body.classList.add('modal-open');
    let gbd = document.getElementById('admin-global-backdrop');
    if (!gbd) {
      gbd = document.createElement('div');
      gbd.id = 'admin-global-backdrop';
      document.body.appendChild(gbd);
    }
    gbd.classList.add('show');
  } catch { }
  const bd = toolsModal.querySelector('.modal-backdrop');
  if (bd) {
    bd.style.display = 'block';
    bd.style.pointerEvents = 'auto';
  }
  if (toolsEscHandler) {
    try { window.removeEventListener('keydown', toolsEscHandler, true); } catch { }
  }
  toolsEscHandler = (e) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      closeToolsModal();
    }
  };
  try { window.addEventListener('keydown', toolsEscHandler, true); } catch { }
}
function closeToolsModal() {
  if (!toolsModal) return;
  toolsModal.classList.add('hidden');
  toolsModal.classList.remove('show');
  toolsModal.setAttribute('aria-hidden', 'true');
  try {
    toolsModal.style.display = 'none';
    document.documentElement.classList.remove('modal-open');
    document.body.classList.remove('modal-open');
    try {
      const anyOpen = document.querySelector(
        '#tools-modal.show, #admin-pass-modal.show, #proveedores-modal.show, #prod-modal.show, #ingreso-modal.show, #users-modal.show, #user-new-modal.show, #user-edit-modal.show, #user-pass-modal.show, #pos-realtime-modal.show'
      );
      if (!anyOpen) {
        document.getElementById('admin-global-backdrop')?.classList.remove('show');
      }
    } catch { }
  } catch { }
  const bd = toolsModal.querySelector('.modal-backdrop');
  if (bd) {
    bd.style.display = 'none';
    bd.style.pointerEvents = 'none';
  }
  if (toolsEscHandler) {
    try { window.removeEventListener('keydown', toolsEscHandler, true); } catch { }
    toolsEscHandler = null;
  }
}
if (btnTools) {
  btnTools.addEventListener('click', (e) => {
    try {
      e.preventDefault();
      e.stopPropagation();
    } catch { }
    openToolsModal();
  });
}
if (toolsClose) {
  toolsClose.addEventListener('click', (e) => {
    try {
      e.preventDefault();
      e.stopPropagation();
    } catch { }
    closeToolsModal();
  });
}
if (toolsModal) {
  toolsModal.addEventListener('click', (e) => {
    const t = e.target;
    if (!t) return;
    const card = toolsModal.querySelector('.modal-card');
    if (card && !card.contains(t)) closeToolsModal();
  });
}

/* ============= Proveedores (modal) ============= */
const btnProveedores = document.getElementById('btn-proveedores');
const provModal = document.getElementById('proveedores-modal');
const provListEl = document.getElementById('prov-list');
const provSearch = document.getElementById('prov-search');
const provSummary = document.getElementById('prov-summary');
const provRefresh = document.getElementById('prov-refresh');
const provNewBtn = document.getElementById('prov-new');
const provStatsBtn = document.getElementById('prov-stats');
const provClose = document.getElementById('prov-close');
const provClose2 = document.getElementById('prov-close2');

const provPagosTitle = document.getElementById('prov-pagos-title');
const provPagosSubtitle = document.getElementById('prov-pagos-subtitle');
const provPagosList = document.getElementById('prov-pagos-list');
const provCompraDetalleModal = document.getElementById('prov-compra-detalle-modal');
const provCompraDetalleHeader = document.getElementById('prov-compra-detalle-header');
const provCompraDetalleItems = document.getElementById('prov-compra-detalle-items');
const provCompraDetalleTotal = document.getElementById('prov-compra-detalle-total');
const provCompraDetalleClose = document.getElementById('prov-compra-detalle-close');
const provCompraDetalleClose2 = document.getElementById('prov-compra-detalle-close2');
const provCompraDetalleExport = document.getElementById('prov-compra-detalle-export');
const provCompraDetallePagar = document.getElementById('prov-compra-detalle-pagar');
const provCompraModal = document.getElementById('prov-compra-modal');
const provCompraSubtitle = document.getElementById('prov-compra-subtitle');
const provCompraSearch = document.getElementById('prov-compra-search');
const provCompraProdSummary = document.getElementById('prov-compra-prod-summary');
const provCompraQty = document.getElementById('prov-compra-qty');
const provCompraCosto = document.getElementById('prov-compra-costo');
const provCompraVenta = document.getElementById('prov-compra-venta');
const provCompraMargen = document.getElementById('prov-compra-margen');
const provCompraItemsTbody = document.getElementById('prov-compra-items');
const provCompraClose = document.getElementById('prov-compra-close');
const provCompraClose2 = document.getElementById('prov-compra-close2');
const provCompraPagar = document.getElementById('prov-compra-pagar');
const provCompraDeuda = document.getElementById('prov-compra-deuda');
const provPagosExportBtn = document.getElementById('prov-pagos-export');
const provPagosChartBtn = document.getElementById('prov-pagos-chart');
const provBoletasFrom = document.getElementById('prov-boletas-from');
const provBoletasTo = document.getElementById('prov-boletas-to');
const provBoletasClear = document.getElementById('prov-boletas-clear');
const provGraficoModal = document.getElementById('prov-grafico-modal');
const provGraficoClose = document.getElementById('prov-grafico-close');
const provGraficoCanvas = document.getElementById('prov-grafico-canvas');
const provGraficoTitle = document.getElementById('prov-grafico-title');
const provGraficoSummary = document.getElementById('prov-grafico-summary');

let _proveedoresCache = [];
let _proveedoresCajaTotals = {};
let _provCompraProvId = null;
let _provCompraProducto = null;
let _provCompraItems = [];
let provEscHandler = null;
let _provCompraDetalleCompra = null;
let _provCompraDetalleItemsCache = [];
let _provSelectedProveedorId = null;
let _provBoletasModoGlobal = true;
let _provBoletasSoloDeuda = false;
let _provBoletasDateFrom = null;
let _provBoletasDateTo = null;

function provFormatDateDMY(raw) {
  const s = String(raw || '').trim();
  if (!s) return '';
  const m = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!m) return s;
  const y = m[1];
  const mo = m[2];
  const d = m[3];
  return `${d}/${mo}/${y}`;
}

function provFormatTimeHM(raw) {
  const s = String(raw || '').trim();
  if (!s) return '';
  const m = s.match(/(?:T|\s)(\d{2}:\d{2})/);
  if (!m) return '';
  return m[1];
}

function provBoletaGetDateKey(it) {
  const raw = it?.created_at || '';
  if (!raw) return '';
  try {
    const d = new Date(raw);
    if (Number.isNaN(d.getTime())) return '';
    return d.toISOString().slice(0, 10);
  } catch {
    return '';
  }
}

function provFilterBoletasByDate(items) {
  const from = _provBoletasDateFrom || '';
  const to = _provBoletasDateTo || '';
  if (!from && !to) return items;
  return items.filter(it => {
    const key = provBoletaGetDateKey(it);
    if (!key) return false;
    if (from && key < from) return false;
    if (to && key > to) return false;
    return true;
  });
}

function provBoletasPeriodoLabel() {
  const from = _provBoletasDateFrom || '';
  const to = _provBoletasDateTo || '';
  if (from && to) return `Del ${from} al ${to}`;
  if (from) return `Desde ${from}`;
  if (to) return `Hasta ${to}`;
  return 'Sin filtro de fecha';
}

function provSetDatePickerValue(date, inputId) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  const val = `${y}-${m}-${d}`;
  const input = document.getElementById(inputId);
  if (input) {
    input.value = val;
    if (inputId === 'prov-boletas-from') {
      _provBoletasDateFrom = val;
    } else if (inputId === 'prov-boletas-to') {
      _provBoletasDateTo = val;
    }
  }
}

function provRenderMonthStats(year, month, inputId) {
  const title = document.getElementById('dp-title');
  const grid = document.getElementById('dp-grid');
  if (!title || !grid) return;
  title.textContent = new Date(year, month, 1).toLocaleDateString('es-AR', { month: 'long', year: 'numeric' });
  const first = new Date(year, month, 1);
  const startDay = first.getDay();
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const prevMonthDays = new Date(year, month, 0).getDate();
  const cells = [];
  for (let i = 0; i < startDay; i++) {
    cells.push({ d: prevMonthDays - startDay + 1 + i, in: false, y: month === 0 ? year - 1 : year, m: month === 0 ? 11 : month - 1 });
  }
  for (let i = 1; i <= daysInMonth; i++) {
    cells.push({ d: i, in: true, y: year, m: month });
  }
  while (cells.length % 7 !== 0) {
    const len = cells.length;
    const nextDay = len - startDay - daysInMonth + 1;
    const nm = month === 11 ? 0 : month + 1;
    const ny = month === 11 ? year + 1 : year;
    cells.push({ d: nextDay, in: false, y: ny, m: nm });
  }
  grid.innerHTML = cells.map(c => {
    const dt = new Date(c.y, c.m, c.d);
    const isToday = dt.getFullYear() === new Date().getFullYear()
      && dt.getMonth() === new Date().getMonth()
      && dt.getDate() === new Date().getDate();
    const cls = ['dp-cell'];
    if (!c.in) cls.push('out');
    if (isToday) cls.push('today');
    return `<div class="${cls.join(' ')}" data-y="${c.y}" data-m="${c.m}" data-d="${c.d}">${c.d}</div>`;
  }).join('');
  grid.querySelectorAll('.dp-cell').forEach(el => {
    el.addEventListener('click', () => {
      const y = Number(el.dataset.y);
      const m = Number(el.dataset.m);
      const d = Number(el.dataset.d);
      const date = new Date(y, m, d);
      provSetDatePickerValue(date, inputId);
      const w = document.getElementById('dp-wrap');
      if (w) w.remove();
      const evt = new Event('change', { bubbles: true });
      const input = document.getElementById(inputId);
      input?.dispatchEvent(evt);
    });
  });
}

function provOpenDatePicker(inputId) {
  if (document.getElementById('dp-wrap')) return;
  const wrap = document.createElement('div');
  wrap.className = 'dp-backdrop';
  wrap.id = 'dp-wrap';
  const inputEl = document.getElementById(inputId);
  let container = null;
  if (inputEl && inputEl.closest) {
    container = inputEl.closest('.modal-card');
  }
  if (!container && provModal && !provModal.classList.contains('hidden') && provModal.querySelector) {
    container = provModal.querySelector('.modal-card');
  }
  const now = new Date();
  let year = now.getFullYear();
  let month = now.getMonth();
  const val = document.getElementById(inputId)?.value || '';
  if (/^\d{4}-\d{2}-\d{2}$/.test(val)) {
    const d = new Date(val + 'T00:00:00');
    year = d.getFullYear();
    month = d.getMonth();
  }
  wrap.innerHTML = `
    <div class="dp-card" role="dialog" aria-modal="true">
      <div class="dp-hd">
        <div class="dp-title" id="dp-title"></div>
        <div class="dp-nav">
          <button class="dp-btn" id="dp-prev">‹</button>
          <button class="dp-btn" id="dp-next">›</button>
        </div>
      </div>
      <div class="dp-bd">
        <div class="dp-grid" id="dp-grid"></div>
      </div>
      <div class="dp-ft">
        <button class="dp-btn" id="dp-today">Hoy</button>
        <button class="dp-btn" id="dp-close">Cerrar</button>
      </div>
    </div>`;
  if (container) {
    container.appendChild(wrap);
  } else {
    document.body.appendChild(wrap);
  }
  const close = () => { try { wrap.remove(); } catch { } };
  wrap.addEventListener('click', e => { if (e.target === wrap) close(); });
  document.getElementById('dp-close').onclick = close;
  document.getElementById('dp-today').onclick = () => {
    const d = new Date();
    provSetDatePickerValue(d, inputId);
    close();
    const evt = new Event('change', { bubbles: true });
    const input = document.getElementById(inputId);
    input?.dispatchEvent(evt);
  };
  document.getElementById('dp-prev').onclick = () => {
    month -= 1;
    if (month < 0) { month = 11; year -= 1; }
    provRenderMonthStats(year, month, inputId);
  };
  document.getElementById('dp-next').onclick = () => {
    month += 1;
    if (month > 11) { month = 0; year += 1; }
    provRenderMonthStats(year, month, inputId);
  };
  provRenderMonthStats(year, month, inputId);
}

async function loadProvBoletasGlobal() {
  if (!provPagosList) return;
  try {
    const rows = await get('/api/proveedores/compras/recent');
    const allItems = Array.isArray(rows?.items) ? rows.items : [];
    window.__provBoletasGlobal = allItems;
    const items = provFilterBoletasByDate(allItems);
    provPagosList.innerHTML = '';
    if (!items.length) {
      provPagosList.innerHTML = `<tr><td colspan="5" style="padding:10px; text-align:center; opacity:.8;">Sin boletas registradas</td></tr>`;
    } else {
      let totalSuma = 0;
      for (const it of items) {
        const monto = Number(it.total || 0);
        const esDeuda = !!it.deuda_pendiente;
        totalSuma += monto;
        const tr = document.createElement('tr');
        tr.innerHTML = `
          <td>${provFormatDateDMY(it.created_at)}</td>
          <td>${provFormatTimeHM(it.created_at)}</td>
          <td>${it.proveedor_nombre || ''}</td>
          <td style="text-align:right; color:${esDeuda ? 'var(--error, #f97373)' : 'inherit'};">$${monto.toFixed(2)}${esDeuda ? ' (PENDIENTE)' : ''}</td>
          <td><button class="btn primary btn-sm" type="button" data-prov-compra-id="${it.id}">Detalle</button></td>
        `;
        provPagosList.appendChild(tr);
      }
      if (provPagosTitle) {
        provPagosTitle.textContent = 'TODAS LAS BOLETAS';
      }
      if (provPagosSubtitle) {
        const cant = items.length;
        const periodo = provBoletasPeriodoLabel();
        provPagosSubtitle.textContent = `Últimas boletas registradas — Proveedores: múltiples • Boletas: ${cant} • Total general: $${totalSuma.toFixed(2)} • Período: ${periodo}`;
      }
    }
    _provBoletasModoGlobal = true;
    _provBoletasSoloDeuda = false;
  } catch (e) {
    console.error('loadProvBoletasGlobal', e);
    provPagosList.innerHTML = `<tr><td colspan="4" style="padding:10px; text-align:center; opacity:.8;">No se pudieron cargar las boletas.</td></tr>`;
    if (provPagosSubtitle) provPagosSubtitle.textContent = 'Error al cargar boletas';
  }
}

function openProveedoresModal() {
  if (!provModal) return;
  provModal.classList.remove('hidden');
  provModal.classList.add('show');
  provModal.setAttribute('aria-hidden', 'false');
  try { provModal.style.display = 'flex'; document.documentElement.classList.add('modal-open'); document.body.classList.add('modal-open'); } catch { }
  try {
    let gbd = document.getElementById('admin-global-backdrop');
    if (!gbd) {
      gbd = document.createElement('div');
      gbd.id = 'admin-global-backdrop';
      document.body.appendChild(gbd);
    }
    gbd.classList.add('show');
  } catch { }
  const reportView = document.getElementById('prov-right-reportes');
  if (reportView) reportView.style.display = 'flex';
  if (provCompraModal) provCompraModal.style.display = 'none';
  loadProveedores();
  loadProvBoletasGlobal();
  try {
    if (provSearch) {
      provSearch.value = '';
      provSearch.focus();
      provSearch.select?.();
    }
  } catch { }

  // ESC handler
  if (provEscHandler) {
    try { window.removeEventListener('keydown', provEscHandler, true); } catch { }
  }
  provEscHandler = (e) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      closeProveedoresModal();
    }
  };
  try { window.addEventListener('keydown', provEscHandler, true); } catch { }

  // Click outside handler
  if (provModal && !provModal._clickBound) {
    provModal._clickBound = true;
    provModal.addEventListener('click', (e) => {
      const card = provModal.querySelector('.modal-card');
      if (card && !card.contains(e.target)) {
        closeProveedoresModal();
      }
    });
  }
}

function closeProveedoresModal() {
  if (!provModal) return;
  try {
    const hasItems = Array.isArray(_provCompraItems) && _provCompraItems.length > 0;
    const provId = Number(_provCompraProvId || 0);
    if (provId && hasItems) {
      const payload = {
        proveedor_id: provId,
        items: _provCompraItems || []
      };
      try { localStorage.setItem('pos_prov_compra_draft', JSON.stringify(payload)); } catch { }
    } else {
      try { localStorage.removeItem('pos_prov_compra_draft'); } catch { }
    }
  } catch { }
  provModal.classList.add('hidden');
  provModal.classList.remove('show');
  provModal.setAttribute('aria-hidden', 'true');
  try { provModal.style.display = 'none'; document.documentElement.classList.remove('modal-open'); document.body.classList.remove('modal-open'); } catch { }
  try { document.getElementById('admin-global-backdrop')?.classList.remove('show'); } catch { }
  if (provEscHandler) {
    try { window.removeEventListener('keydown', provEscHandler, true); } catch { }
    provEscHandler = null;
  }
}

function provCompraUpdateSummary() {
  if (!provCompraProdSummary) return;
  if (!_provCompraProducto) {
    provCompraProdSummary.textContent = 'Sin producto seleccionado';
    return;
  }
  const p = _provCompraProducto;
  const nombre = p.nombre || '';
  const codigo = p.codigo ? ` • ${p.codigo}` : '';
  const idTxt = p.id != null ? ` #${p.id}` : '';
  const costo = Number(p.precio_compra || 0);
  const precio = Number(p.precio || 0);
  let costoTxt = '';
  let precioTxt = '';
  try { costoTxt = `$${costo.toFixed(2)}`; } catch { costoTxt = `$${costo}`; }
  try { precioTxt = `$${precio.toFixed(2)}`; } catch { precioTxt = `$${precio}`; }
  provCompraProdSummary.textContent = `${nombre}${codigo}${idTxt} — Costo actual: ${costoTxt} • Precio actual: ${precioTxt}`;
}

function provCompraInitFromProduct() {
  if (!_provCompraProducto) return;
  const p = _provCompraProducto;
  const c = Number(p.precio_compra || 0);
  const pv = Number(p.precio || 0);
  let m = 0;
  if (c > 0 && pv > 0) {
    m = ((pv - c) / c) * 100;
  } else if (Number(p.margen_pct || 0)) {
    m = Number(p.margen_pct || 0);
  }
  if (provCompraCosto) provCompraCosto.value = c > 0 ? String(c) : '';
  if (provCompraMargen) provCompraMargen.value = m ? String(Number(m.toFixed(2))) : '';
  if (provCompraVenta) {
    let v = 0;
    if (pv > 0) {
      v = pv;
    } else if (c > 0 && m) {
      const calc = c * (1 + (m / 100));
      if (calc > 0 && Number.isFinite(calc)) v = calc;
    }
    provCompraVenta.value = v > 0 ? String(Number(v.toFixed(2))) : '';
  }
  provCompraUpdateSummary();
}

function provCompraSyncDesdeCostoOMargen() {
  if (!provCompraCosto || !provCompraMargen || !provCompraVenta) return;
  const costo = Number(provCompraCosto.value || 0);
  const margen = Number(provCompraMargen.value || 0);
  if (!(costo > 0) || !Number.isFinite(margen)) return;
  const v = costo * (1 + (margen / 100));
  if (v > 0 && Number.isFinite(v)) {
    provCompraVenta.value = String(Number(v.toFixed(2)));
  }
}

function provCompraSyncDesdeVenta() {
  if (!provCompraVenta || !provCompraMargen || !provCompraCosto) return;
  const venta = Number(provCompraVenta.value || 0);
  const margen = Number(provCompraMargen.value || 0);
  const factor = 1 + (margen / 100);
  if (!(venta > 0) || !Number.isFinite(margen) || !Number.isFinite(factor) || factor === 0) return;
  const c = venta / factor;
  if (c > 0 && Number.isFinite(c)) {
    provCompraCosto.value = String(Number(c.toFixed(2)));
  }
}

function provCompraRenderItems() {
  if (!provCompraItemsTbody) return;
  if (!_provCompraItems || !_provCompraItems.length) {
    provCompraItemsTbody.innerHTML = `<tr><td colspan="7" style="padding:6px; text-align:center; opacity:.7;">Sin productos en la lista</td></tr>`;
    return;
  }
  provCompraItemsTbody.innerHTML = _provCompraItems.map((it, index) => `
    <tr>
      <td style="text-align:center;">${it.codigo || ''}</td>
      <td>${it.nombre || ''}</td>
      <td style="text-align:center;">$${Number(it.costo || 0).toFixed(2)}</td>
      <td style="text-align:center;">${Number(it.margen || 0).toFixed(2)}%</td>
      <td style="text-align:center;">${Number(it.cantidad || 1)}</td>
      <td style="text-align:center;">$${(Number(it.cantidad || 0) * Number(it.costo || 0)).toFixed(2)}</td>
      <td style="text-align:center;">
        <button class="btn-ghost" type="button" data-prov-item-index="${index}" title="Eliminar" aria-label="Eliminar">🗑️</button>
      </td>
    </tr>
  `).join('');
}

async function provCompraBuscarYSeleccionar() {
  if (!provCompraSearch) return;
  const raw = String(provCompraSearch.value || '').trim();
  if (!raw) return;
  let prod = null;
  const idNum = Number(raw);
  if (Number.isFinite(idNum) && idNum > 0) {
    try { prod = await get(`/api/admin/productos/${idNum}`); } catch { }
  }
  if (!prod) {
    try {
      const rows = await get(`/api/admin/productos?q=${encodeURIComponent(raw)}&inactivos=1`);
      let p = null;
      if (Array.isArray(rows)) {
        p = rows.find(r => String(r.codigo || '').toLowerCase() === raw.toLowerCase()) || null;
        if (!p && rows.length === 1) p = rows[0];
      }
      if (p && p.id) {
        prod = await get(`/api/admin/productos/${p.id}`);
      }
    } catch { }
  }
  if (!prod || !prod.id) {
    showToast('Producto no encontrado');
    return;
  }
  _provCompraProducto = prod;
  provCompraInitFromProduct();
  try {
    if (provCompraQty) {
      provCompraQty.focus();
      provCompraQty.select?.();
    }
  } catch { }
}

function openProvCompraModal(id, nombre) {
  if (!provCompraModal) return;
  _provCompraProvId = id || null;
  _provCompraProducto = null;
  let restored = false;
  try {
    const raw = localStorage.getItem('pos_prov_compra_draft');
    if (raw) {
      const data = JSON.parse(raw);
      const savedProvId = Number((data && (data.proveedor_id != null ? data.proveedor_id : data.provId)) || 0);
      if (savedProvId && savedProvId === Number(_provCompraProvId || 0) && Array.isArray(data.items) && data.items.length) {
        _provCompraItems = data.items.map(it => ({
          id: it.id,
          codigo: it.codigo || null,
          nombre: it.nombre || '',
          cantidad: Number(it.cantidad || 0),
          costo: Number(it.costo || 0),
          margen: Number(it.margen || 0),
          precio: Number(it.precio || 0),
          presentacion: it.presentacion || 'UNIDAD',
          pack_units: Number(it.pack_units || 1),
          pack_cost: Number(it.pack_cost || 0),
          stock: Number(it.stock || 0),
          activo: it.activo ? 1 : 0
        }));
        restored = true;
      }
    }
  } catch { }
  if (!restored) {
    _provCompraItems = [];
  }
  const titleEl = document.getElementById('prov-compra-title');
  if (titleEl) {
    const base = 'COMPRA A PROVEEDOR';
    const nombreTxt = String(nombre || '').trim();
    titleEl.textContent = nombreTxt ? `${base}: ${nombreTxt}` : base;
  }
  if (provCompraSubtitle) provCompraSubtitle.textContent = '';
  if (provCompraQty) provCompraQty.value = '1';
  if (provCompraCosto) provCompraCosto.value = '';
  if (provCompraVenta) provCompraVenta.value = '';
  if (provCompraMargen) provCompraMargen.value = '';
  provCompraUpdateSummary();
  provCompraRenderItems();
  try {
    if (provCompraSearch) {
      provCompraSearch.value = '';
      provCompraSearch.focus();
      provCompraSearch.select?.();
    }
  } catch { }
}

function closeProvCompraModal() {
  if (!provCompraModal) return;
  const reportView = document.getElementById('prov-right-reportes');
  provCompraModal.style.display = 'none';
  if (reportView) reportView.style.display = 'flex';
}

async function provCompraGuardar(pagarAhora) {
  if ((!_provCompraItems || !_provCompraItems.length) && _provCompraProducto && provCompraCosto) {
    await provCompraAgregarItem();
  }
  if (!_provCompraItems || !_provCompraItems.length) {
    showToast('Agregá al menos un producto a la lista');
    return;
  }
  const items = _provCompraItems.slice();
  let totalCompra = 0;
  let ok = 0;
  let err = 0;
  for (const it of items) {
    const qty = Number(it.cantidad || 0);
    const costoUnit = Number(it.costo || 0);
    if (qty > 0 && costoUnit > 0 && Number.isFinite(qty) && Number.isFinite(costoUnit)) {
      totalCompra += qty * costoUnit;
    }
    const deltaStock = Number(it.cantidad || 0);
    const body = {
      codigo: it.codigo || null,
      nombre: it.nombre || '',
      precio: Number(it.precio || 0),
      precio_compra: Number(it.costo || 0),
      margen_pct: Number(it.margen || 0),
      presentacion: it.presentacion || 'UNIDAD',
      pack_units: Number(it.pack_units || 1),
      pack_cost: Number(it.pack_cost || 0),
      stock: Number(it.stock || 0) + (Number.isFinite(deltaStock) ? deltaStock : 0),
      activo: it.activo ? 1 : 0
    };
    try {
      await put(`/api/admin/productos/${it.id}`, body);
      ok++;
    } catch (e) {
      console.error('provCompraGuardar item', e);
      err++;
    }
  }
  // Registrar compra en backend si hay proveedor y total > 0
  try {
    const provId = Number(_provCompraProvId || 0);
    let compraId = null;
    if (provId && totalCompra > 0) {
      const payloadItems = items.map(it => ({
        producto_id: Number(it.id || 0),
        cantidad: Number(it.cantidad || 0),
        costo: Number(it.costo || 0),
        precio: Number(it.precio || 0)
      }));
      const res = await post('/api/proveedores/compras', {
        proveedor_id: provId,
        total: totalCompra,
        items: payloadItems,
        deuda_pendiente: !pagarAhora
      });
      if (res && res.ok && res.id) compraId = res.id;
      if (pagarAhora) {
        try {
          const payRes = await post('/api/caja/proveedores/pagar', { proveedor_id: provId, monto: totalCompra });
          if (!payRes || !payRes.ok) {
            showToast('La boleta se guardó, pero no se pudo registrar el pago.');
          }
        } catch (e) {
          console.error('provCompraGuardar pago proveedor', e);
          showToast('La boleta se guardó, pero no se pudo registrar el pago.');
        }
      }
    }
  } catch (e) {
    console.error('provCompraGuardar compra registro', e);
  }
  if (ok && !err) {
    showToast(pagarAhora ? `Compra aplicada y pago registrado para ${ok} producto(s)` : `Compra aplicada como deuda para ${ok} producto(s)`);
  } else if (ok && err) {
    showToast(`Actualizados: ${ok} • Errores: ${err}`);
  } else {
    showToast('No se pudo aplicar la compra');
  }
  if (ok) {
    _provCompraItems = [];
  }
  try {
    await loadProveedores();
  } catch (e) { }
  try {
    const modoGlobal = !!_provBoletasModoGlobal;
    if (modoGlobal) {
      await loadProvBoletasGlobal();
    } else if (Number(_provCompraProvId || 0)) {
      await openPagosProveedor(Number(_provCompraProvId || 0), '', !!_provBoletasSoloDeuda);
    }
  } catch (e) { }
  try { localStorage.removeItem('pos_prov_compra_draft'); } catch { }
  closeProvCompraModal();
}

async function provCompraAgregarItem() {
  if (!_provCompraProducto || !_provCompraProducto.id) {
    showToast('Elegí un producto');
    return;
  }
  const qty = Number(provCompraQty?.value || 0);
  const costo = Number(provCompraCosto?.value || 0);
  let margen = Number(provCompraMargen?.value || 0);
  const ventaInput = Number(provCompraVenta?.value || 0);
  if (!(qty > 0)) {
    showToast('Ingresá cantidad válida');
    return;
  }
  if (!(costo > 0)) {
    showToast('Ingresá precio de costo');
    return;
  }
  const base = _provCompraProducto;
  let precio = Number(base.precio || 0);
  if (costo > 0 && ventaInput > 0) {
    const calcMargen = ((ventaInput - costo) / costo) * 100;
    if (Number.isFinite(calcMargen)) margen = calcMargen;
    precio = ventaInput;
  } else if (costo > 0 && Number.isFinite(margen)) {
    const v = costo * (1 + (margen / 100));
    if (v > 0 && Number.isFinite(v)) precio = v;
  } else if (ventaInput > 0) {
    precio = ventaInput;
  }
  if (!Number.isFinite(margen)) margen = 0;
  else margen = Number(margen.toFixed(2));
  if (!Number.isFinite(precio) || !(precio > 0)) precio = 0;
  else precio = Number(precio.toFixed(2));
  _provCompraItems.push({
    id: base.id,
    codigo: base.codigo || null,
    nombre: base.nombre || '',
    cantidad: qty,
    costo,
    margen,
    precio,
    presentacion: base.presentacion || 'UNIDAD',
    pack_units: Number(base.pack_units || 1),
    pack_cost: Number(base.pack_cost || 0),
    stock: Number(base.stock || 0),
    activo: base.activo ? 1 : 0
  });
  try {
    const hasItems = Array.isArray(_provCompraItems) && _provCompraItems.length > 0;
    const provId = Number(_provCompraProvId || 0);
    if (provId && hasItems) {
      const payload = {
        proveedor_id: provId,
        items: _provCompraItems || []
      };
      try { localStorage.setItem('pos_prov_compra_draft', JSON.stringify(payload)); } catch { }
    } else {
      try { localStorage.removeItem('pos_prov_compra_draft'); } catch { }
    }
  } catch { }
  provCompraRenderItems();
  _provCompraProducto = null;
  if (provCompraQty) provCompraQty.value = '1';
  if (provCompraCosto) provCompraCosto.value = '';
  if (provCompraVenta) provCompraVenta.value = '';
  if (provCompraMargen) provCompraMargen.value = '';
  provCompraUpdateSummary();
  try {
    if (provCompraSearch) {
      provCompraSearch.value = '';
      provCompraSearch.focus();
      provCompraSearch.select?.();
    }
  } catch { }
}

function provCompraEliminarItem(index) {
  try {
    const idx = Number(index);
    if (!Array.isArray(_provCompraItems)) return;
    if (!Number.isFinite(idx) || idx < 0 || idx >= _provCompraItems.length) return;
    _provCompraItems.splice(idx, 1);
    try {
      const hasItems = Array.isArray(_provCompraItems) && _provCompraItems.length > 0;
      const provId = Number(_provCompraProvId || 0);
      if (provId && hasItems) {
        const payload = {
          proveedor_id: provId,
          items: _provCompraItems || []
        };
        try { localStorage.setItem('pos_prov_compra_draft', JSON.stringify(payload)); } catch { }
      } else {
        try { localStorage.removeItem('pos_prov_compra_draft'); } catch { }
      }
    } catch { }
    provCompraRenderItems();
  } catch { }
}

async function loadProveedores() {
  try {
    const base = await get('/api/proveedores');
    const items = Array.isArray(base?.items) ? base.items : [];
    _proveedoresCache = items;
    renderProveedores();
    if (provSummary) {
      const cant = items.length || 0;
      const deudaTotal = items.reduce((acc, p) => acc + Number(p.deuda_pendiente || 0), 0);
      provSummary.textContent = `Proveedores: ${cant} — Deuda pendiente total: $${deudaTotal.toFixed(2)}`;
    }
  } catch (e) {
    console.error('loadProveedores', e);
    if (provSummary) provSummary.textContent = 'No se pudieron cargar los proveedores.';
  }
}

function renderProveedores() {
  if (!provListEl) return;
  const q = String(provSearch?.value || '').trim().toLowerCase();
  let rows = Array.isArray(_proveedoresCache) ? _proveedoresCache.slice() : [];
  if (q) {
    rows = rows.filter(p => String(p.nombre || '').toLowerCase().includes(q));
  }
  if (!rows.length) {
    provListEl.innerHTML = `<tr><td colspan="2" style="padding:10px; text-align:center; opacity:.8;">Sin proveedores</td></tr>`;
    return;
  }
  const selectedId = Number(_provSelectedProveedorId || 0);
  const html = rows.map(p => {
    const id = Number(p.id);
    const isSelected = selectedId && id === selectedId;
    const deuda = Number(p.deuda_pendiente || 0);
    const labelDeuda = deuda > 0 ? ` (deuda: $${deuda.toFixed(2)})` : '';
    const acciones = `
      <div class="actions-row row-actions">
        <button class="btn prov-action-btn prov-action-compra" data-prov-action="compra" data-prov-id="${id}" data-prov-nombre="${p.nombre}" title="Registrar compra">
          <span class="prov-action-icon" aria-hidden="true">
            <svg viewBox="0 0 24 24" width="18" height="18">
              <rect x="5" y="3" width="14" height="18" rx="2" ry="2"></rect>
              <line x1="8" y1="8" x2="16" y2="8"></line>
              <line x1="8" y1="12" x2="16" y2="12"></line>
              <line x1="8" y1="16" x2="13" y2="16"></line>
            </svg>
          </span>
          <span class="prov-action-label">Compra</span>
        </button>
        <button class="btn prov-action-btn prov-action-pagar" data-prov-action="pagar" data-prov-id="${id}" data-prov-nombre="${p.nombre}" title="Registrar pago">
          <span class="prov-action-icon" aria-hidden="true">
            <svg viewBox="0 0 24 24" width="18" height="18">
              <rect x="3" y="6" width="18" height="12" rx="2" ry="2"></rect>
              <circle cx="12" cy="12" r="3"></circle>
              <line x1="7" y1="10" x2="7" y2="10"></line>
              <line x1="17" y1="14" x2="17" y2="14"></line>
            </svg>
          </span>
          <span class="prov-action-label">Pago</span>
        </button>
        <button class="btn prov-action-btn prov-action-reportes" data-prov-action="reportes" data-prov-id="${id}" data-prov-nombre="${p.nombre}" title="Ver reportes de compras">
          <span class="prov-action-icon" aria-hidden="true">
            <svg viewBox="0 0 24 24" width="18" height="18">
              <polyline points="4 19 4 10 9 10 9 19"></polyline>
              <polyline points="10 19 10 6 15 6 15 19"></polyline>
              <polyline points="16 19 16 4 21 4 21 19"></polyline>
            </svg>
          </span>
          <span class="prov-action-label">Ver</span>
        </button>
      </div>
    `;
    return `
      <tr data-prov-id="${id}" class="${isSelected ? 'prov-row prov-row-selected' : 'prov-row'}">
        <td>${p.nombre || ''}${labelDeuda}</td>
        <td class="actions-col">${acciones}</td>
      </tr>
    `;
  }).join('');
  provListEl.innerHTML = html;
}

async function promptNuevoProveedor() {
  try {
    const existing = document.querySelector('.prov-new-overlay');
    if (existing) {
      existing.remove();
    }
    const ov = document.createElement('div');
    ov.className = 'prov-new-overlay';
    const box = document.createElement('div');
    box.className = 'prov-new-box';
    box.innerHTML = `
      <div style="font-size:15px; font-weight:600;">Nuevo proveedor</div>
      <div style="display:flex; flex-direction:column; gap:4px;">
        <label for="prov-new-nombre" style="font-size:13px; opacity:.9;">Nombre</label>
        <input id="prov-new-nombre" class="input" autocomplete="off" />
      </div>
      <div style="display:flex; justify-content:flex-end; gap:8px; margin-top:4px;">
        <button type="button" data-prov-new="cancel" class="btn-ghost">Cancelar</button>
        <button type="button" data-prov-new="ok" class="btn ok">Guardar</button>
      </div>
    `;
    ov.appendChild(box);
    document.body.appendChild(ov);

    const input = box.querySelector('#prov-new-nombre');
    const btnOk = box.querySelector('button[data-prov-new="ok"]');
    const btnCancel = box.querySelector('button[data-prov-new="cancel"]');

    const close = () => {
      try { ov.remove(); } catch { }
    };

    const submit = async () => {
      const raw = String(input.value || '').trim();
      if (!raw) {
        showToast('Ingresá un nombre de proveedor');
        try { input.focus(); input.select?.(); } catch { }
        return;
      }
      try {
        btnOk.disabled = true;
        const res = await post('/api/proveedores', { nombre: raw });
        if (res && res.ok) {
          showToast('Proveedor guardado');
          close();
          await loadProveedores();
        } else {
          showToast('No se pudo guardar el proveedor');
        }
      } catch (err) {
        console.error('promptNuevoProveedor', err);
        showToast('No se pudo guardar el proveedor');
      } finally {
        btnOk.disabled = false;
      }
    };

    btnCancel.addEventListener('click', () => { close(); });
    btnOk.addEventListener('click', (e) => {
      e.preventDefault();
      submit();
    });
    input.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        submit();
      } else if (e.key === 'Escape') {
        e.preventDefault();
        close();
      }
    });

    try {
      input.focus();
      input.select?.();
    } catch { }
  } catch (e) {
    console.error('promptNuevoProveedor', e);
    showToast('No se pudo guardar el proveedor');
  }
}

async function promptPagoProveedor(id, nombre) {
  try {
    const raw = window.prompt(`Monto a pagar a ${nombre}:`) || '';
    const t = String(raw || '').replace(',', '.').trim();
    if (!t) return;
    const monto = Number(t);
    if (!(monto > 0)) {
      showToast('Monto inválido');
      return;
    }
    const r = await post('/api/caja/proveedores/pagar', { proveedor_id: id, monto });
    if (r && r.ok) {
      showToast('Pago registrado');
      await loadProveedores();
    } else {
      showToast('No se pudo registrar el pago');
    }
  } catch (e) {
    console.error('promptPagoProveedor', e);
    showToast('No se pudo registrar el pago');
  }
}

async function openPagosProveedor(id, nombre, soloDeuda = false) {
  if (!provPagosList) return;
  try {
    const r = await get(`/api/proveedores/${id}/pagos`);
    const allItems = Array.isArray(r?.items) ? r.items : [];
    const baseItems = soloDeuda ? allItems.filter(it => Number(it.deuda_pendiente || 0)) : allItems;
    const items = provFilterBoletasByDate(baseItems);
    window.__provBoletasProveedor = { id, nombre, items: allItems };
    provPagosList.innerHTML = '';
    if (!items.length) {
      const msg = soloDeuda ? 'Sin boletas adeudadas' : 'Sin compras registradas';
      provPagosList.innerHTML = `<tr><td colspan="5" style="padding:10px; text-align:center; opacity:.8;">${msg}</td></tr>`;
    } else {
      let totalCompras = 0;
      let totalDeuda = 0;
      for (const it of items) {
        const monto = Number(it.monto || 0);
        const esDeuda = !!it.deuda_pendiente;
        totalCompras += monto;
        if (esDeuda) totalDeuda += monto;
        const tr = document.createElement('tr');
        tr.innerHTML = `
          <td>${provFormatDateDMY(it.created_at)}</td>
          <td>${provFormatTimeHM(it.created_at)}</td>
          <td>${nombre || ''}</td>
          <td style="text-align:right; color:${esDeuda ? 'var(--error, #f97373)' : 'inherit'};">$${monto.toFixed(2)}${esDeuda ? ' (PENDIENTE)' : ''}</td>
          <td><button class="btn primary btn-sm" type="button" data-prov-compra-id="${it.id}">Detalle</button></td>
        `;
        provPagosList.appendChild(tr);
      }
      if (provPagosTitle) {
        const nombreTxt = String(nombre || '').trim() || 'proveedor';
        if (soloDeuda) {
          provPagosTitle.textContent = `BOLETAS ADEUDADAS DE ${nombreTxt}`;
        } else {
          provPagosTitle.textContent = `BOLETAS DE ${nombreTxt}`;
        }
      }
      if (provPagosSubtitle) {
        const nombreTxt = String(nombre || '').trim() || 'proveedor seleccionado';
        const periodo = provBoletasPeriodoLabel();
        if (soloDeuda) {
          provPagosSubtitle.textContent = `Boletas adeudadas — Proveedor: ${nombreTxt} • Boletas: ${items.length} • DEUDA PENDIENTE: $${totalDeuda.toFixed(2)} • Período: ${periodo}`;
        } else {
          provPagosSubtitle.textContent = `Compras registradas — Proveedor: ${nombreTxt} • Boletas: ${items.length} • Total: $${totalCompras.toFixed(2)} • DEUDA PENDIENTE: $${totalDeuda.toFixed(2)} • Período: ${periodo}`;
        }
      }
    }
    _provBoletasModoGlobal = false;
    _provBoletasSoloDeuda = !!soloDeuda;
  } catch (e) {
    console.error('openPagosProveedor', e);
    if (provPagosList) provPagosList.innerHTML = `<tr><td colspan="5" style="padding:10px; text-align:center; opacity:.8;">No se pudieron cargar las compras de este proveedor.</td></tr>`;
  }
}

function openProvCompraDetalleModal(compraData, items) {
  const compra = compraData || {};
  _provCompraDetalleCompra = compra;
  _provCompraDetalleItemsCache = Array.isArray(items) ? items.slice() : [];
  let totalNum = 0;
  try { totalNum = Number(compra.total || compra.monto || 0); } catch { totalNum = 0; }
  let totalTxt = '';
  try { totalTxt = `$${totalNum.toFixed(2)}`; } catch { totalTxt = `$${totalNum}`; }
  if (provCompraDetalleHeader) {
    const idTxt = compra.id != null ? String(compra.id) : '';
    const provTxt = compra.proveedor_nombre || '';
    const rawFecha = compra.created_at || '';
    const fecha = provFormatDateDMY(rawFecha);
    const hora = provFormatTimeHM(rawFecha);
    let fechaTxt = fecha || rawFecha || '';
    if (hora) fechaTxt = fechaTxt ? `${fechaTxt} ${hora}` : hora;
    const parts = [];
    if (idTxt) parts.push(`Compra #${idTxt}`);
    if (provTxt) parts.push(`Proveedor: ${provTxt}`);
    if (fechaTxt) parts.push(`Fecha: ${fechaTxt}`);
    if (totalTxt) parts.push(`Total: ${totalTxt}`);
    if (compra.deuda_pendiente) parts.push('Estado: DEUDA');
    provCompraDetalleHeader.textContent = parts.join(' • ') || 'Detalle de compra';
  }
  if (provCompraDetallePagar) {
    if (compra.deuda_pendiente) {
      provCompraDetallePagar.style.display = '';
    } else {
      provCompraDetallePagar.style.display = 'none';
    }
  }
  let totalLista = 0;
  let cantItems = 0;
  if (Array.isArray(items)) {
    cantItems = items.length;
    for (const it of items) {
      const qty = Number(it.cantidad || 0);
      const cost = Number(it.costo || 0);
      if (Number.isFinite(qty) && Number.isFinite(cost)) {
        totalLista += qty * cost;
      }
    }
  }
  if (provCompraDetalleTotal) {
    try {
      const labelItems = cantItems === 1 ? 'ítem' : 'ítems';
      provCompraDetalleTotal.textContent = `TOTAL (${cantItems} ${labelItems}): $${totalLista.toFixed(2)}`;
    } catch {
      provCompraDetalleTotal.textContent = '';
    }
  }
  if (provCompraDetalleItems) {
    if (!items || !items.length) {
      provCompraDetalleItems.innerHTML = `<tr><td colspan="6" style="padding:6px; text-align:center; opacity:.7;">Sin productos en esta compra</td></tr>`;
    } else {
      provCompraDetalleItems.innerHTML = items.map(it => {
        const qty = Number(it.cantidad || 0);
        const cost = Number(it.costo || 0);
        const subtotal = Number.isFinite(qty) && Number.isFinite(cost) ? qty * cost : 0;
        return `
        <tr>
          <td style="text-align:center;">${it.producto_id || ''}</td>
          <td style="text-align:center;">${it.codigo || ''}</td>
          <td style="white-space:nowrap; overflow:visible; text-overflow:clip;">${it.nombre || ''}</td>
          <td style="text-align:center;">${Number.isFinite(qty) ? qty : ''}</td>
          <td style="text-align:center;">$${Number.isFinite(cost) ? cost.toFixed(2) : ''}</td>
          <td style="text-align:right;">$${Number.isFinite(subtotal) ? subtotal.toFixed(2) : '0.00'}</td>
        </tr>
        `;
      }).join('');
    }
  }
  if (provCompraDetalleModal) {
    provCompraDetalleModal.classList.remove('hidden');
    provCompraDetalleModal.classList.add('show');
    provCompraDetalleModal.setAttribute('aria-hidden', 'false');
    try {
      provCompraDetalleModal.style.display = 'flex';
    } catch { }
    const bd = provCompraDetalleModal.querySelector('.modal-backdrop');
    if (bd) {
      try {
        bd.style.display = 'block';
        bd.style.pointerEvents = 'auto';
      } catch { }
    }
  }
}

function closeProvCompraDetalleModal() {
  if (provCompraDetalleModal) {
    provCompraDetalleModal.classList.add('hidden');
    provCompraDetalleModal.classList.remove('show');
    provCompraDetalleModal.setAttribute('aria-hidden', 'true');
    try {
      provCompraDetalleModal.style.display = 'none';
    } catch { }
  }
  if (provCompraDetalleHeader) provCompraDetalleHeader.textContent = '';
  if (provCompraDetalleItems) provCompraDetalleItems.innerHTML = '';
  if (provCompraDetalleTotal) provCompraDetalleTotal.textContent = '';
  if (provCompraDetallePagar) provCompraDetallePagar.style.display = 'none';
}

function exportProvCompraDetalleCsv() {
  const compra = _provCompraDetalleCompra || {};
  const items = Array.isArray(_provCompraDetalleItemsCache) ? _provCompraDetalleItemsCache : [];
  if (!items.length) {
    showToast('No hay ítems para exportar.');
    return;
  }
  const lines = [];
  lines.push('ID,Código,Nombre,Cantidad,Costo unitario,Subtotal');
  let total = 0;
  for (const it of items) {
    const id = it.producto_id != null ? String(it.producto_id) : '';
    const code = String(it.codigo || '').replace(/"/g, '""');
    const name = String(it.nombre || '').replace(/"/g, '""');
    const qty = Number(it.cantidad || 0);
    const cost = Number(it.costo || 0);
    const subtotal = qty * cost;
    if (Number.isFinite(subtotal)) total += subtotal;
    lines.push([
      id,
      `"${code}"`,
      `"${name}"`,
      Number.isFinite(qty) ? qty : '',
      Number.isFinite(cost) ? cost.toFixed(2) : '',
      Number.isFinite(subtotal) ? subtotal.toFixed(2) : ''
    ].join(','));
  }
  lines.push([
    '',
    '',
    '',
    '',
    'TOTAL',
    total.toFixed(2)
  ].join(','));
  const csv = lines.join('\r\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const a = document.createElement('a');
  let provName = String(compra.proveedor_nombre || '').trim();
  if (!provName) provName = 'Proveedor';
  const provSafe = provName
    .replace(/[\\\/:*?"<>|]/g, '')
    .trim();
  const fechaRaw = provFormatDateDMY(compra.created_at || '');
  let fechaOut = '';
  if (fechaRaw) {
    const partsDate = fechaRaw.split('/');
    if (partsDate.length === 3) {
      const d = partsDate[0] || '';
      const m = partsDate[1] || '';
      const y = partsDate[2] || '';
      if (d && m && y) {
        fechaOut = `${d}-${m}-${y}`;
      }
    }
  }
  const nameParts = ['Boleta'];
  if (provSafe) nameParts.push(`(${provSafe})`);
  if (fechaOut) nameParts.push(fechaOut);
  a.download = nameParts.join('-') + '.csv';
  const url = URL.createObjectURL(blob);
  a.href = url;
  document.body.appendChild(a);
  a.click();
  setTimeout(() => {
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }, 0);
  showToast('CSV de la compra exportado.');
}

// Click en "Ver detalle" dentro del listado de compras de proveedor
if (provPagosList) {
  provPagosList.addEventListener('click', async (e) => {
    const btn = e.target?.closest ? e.target.closest('button[data-prov-compra-id]') : null;
    if (!btn) return;
    const compraId = Number(btn.getAttribute('data-prov-compra-id') || 0);
    if (!compraId) return;
    try {
      const r = await get(`/api/proveedores/compras/${compraId}`);
      const compra = r?.compra || {};
      const items = Array.isArray(r?.items) ? r.items : [];
      openProvCompraDetalleModal(compra, items);
      showToast('Detalle de compra cargado.');
    } catch (err) {
      console.error('provPagosList detalle compra', err);
      showToast('No se pudo cargar el detalle de la compra.');
    }
  });
}

function exportProvBoletasCsv(modoGlobal) {
  let items = [];
  if (modoGlobal) {
    items = Array.isArray(window.__provBoletasGlobal) ? window.__provBoletasGlobal : [];
  } else {
    const data = window.__provBoletasProveedor || {};
    let base = Array.isArray(data.items) ? data.items : [];
    if (_provBoletasSoloDeuda) {
      base = base.filter(it => Number(it.deuda_pendiente || 0));
    }
    items = base;
  }
  items = provFilterBoletasByDate(items);
  if (!items.length) {
    showToast('No hay boletas para exportar en el período seleccionado.');
    return;
  }
  const lines = [];
  const periodo = provBoletasPeriodoLabel();
  lines.push(`Periodo,"${String(periodo || '').replace(/"/g, '""')}"`);
  lines.push('Proveedor,Fecha,Hora,Total,EsDeuda');
  const byProv = {};
  let totalGeneral = 0;
  for (const it of items) {
    const nombre = String(it.proveedor_nombre || it.proveedor || '').trim() || (window.__provBoletasProveedor?.nombre || '');
    const rawDate = it.created_at || '';
    const fecha = provFormatDateDMY(rawDate);
    const hora = provFormatTimeHM(rawDate);
    const monto = Number(it.total ?? it.monto ?? 0);
    const esDeuda = !!it.deuda_pendiente;
    if (!byProv[nombre]) byProv[nombre] = 0;
    byProv[nombre] += monto;
    totalGeneral += monto;
    lines.push([
      `"${nombre.replace(/"/g, '""')}"`,
      fecha,
      hora,
      Number.isFinite(monto) ? monto.toFixed(2) : '',
      esDeuda ? 'SI' : 'NO'
    ].join(','));
  }
  lines.push('');
  lines.push('Resumen por proveedor,,,,');
  for (const [prov, tot] of Object.entries(byProv)) {
    lines.push([
      `"${prov.replace(/"/g, '""')}"`,
      '',
      '',
      Number.isFinite(tot) ? tot.toFixed(2) : '',
      ''
    ].join(','));
  }
  lines.push([
    'TOTAL GENERAL',
    '',
    '',
    totalGeneral.toFixed(2),
    ''
  ].join(','));
  const csv = lines.join('\r\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const a = document.createElement('a');
  const prefix = modoGlobal ? 'Boletas-Todos-Los-Proveedores' : 'Boletas-Proveedor';
  let suffix = '';
  if (_provBoletasDateFrom || _provBoletasDateTo) {
    const from = _provBoletasDateFrom || 'inicio';
    const to = _provBoletasDateTo || 'hoy';
    suffix = `-${from}_a_${to}`;
  }
  a.download = `${prefix}${suffix}.csv`;
  const url = URL.createObjectURL(blob);
  a.href = url;
  document.body.appendChild(a);
  a.click();
  setTimeout(() => {
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }, 0);
  showToast('Boletas exportadas en CSV.');
}

function openProvBoletasChart(modoGlobal) {
  let items = [];
  if (modoGlobal) {
    items = Array.isArray(window.__provBoletasGlobal) ? window.__provBoletasGlobal : [];
  } else {
    const data = window.__provBoletasProveedor || {};
    let base = Array.isArray(data.items) ? data.items : [];
    if (_provBoletasSoloDeuda) {
      base = base.filter(it => Number(it.deuda_pendiente || 0));
    }
    items = base;
  }
  items = provFilterBoletasByDate(items);
  if (!items.length) {
    showToast('No hay datos para el gráfico en el período seleccionado.');
    return;
  }
  const byProv = {};
  for (const it of items) {
    const nombre = String(it.proveedor_nombre || it.proveedor || '').trim() || (window.__provBoletasProveedor?.nombre || '');
    const monto = Number(it.total ?? it.monto ?? 0);
    if (!byProv[nombre]) byProv[nombre] = 0;
    byProv[nombre] += monto;
  }
  const labels = Object.keys(byProv);
  const values = labels.map(k => Number(byProv[k] || 0));
  if (!provGraficoModal || !provGraficoCanvas) {
    const seriesTxt = values.join(', ');
    const labelsTxt = labels.join(' | ');
    const fallback = `Gráfico de total por proveedor\n\nProveedores:\n${labelsTxt}\n\nMontos:\n${seriesTxt}`;
    window.alert(fallback);
    return;
  }
  if (provGraficoTitle) {
    provGraficoTitle.textContent = modoGlobal ? 'Gráfico de compras por proveedor' : 'Gráfico de compras del proveedor seleccionado';
  }
  if (provGraficoSummary) {
    const total = values.reduce((s, n) => s + (Number(n) || 0), 0);
    const proveedores = labels.length || 0;
    const fmt = (n) => Number(n || 0).toLocaleString('es-AR', { style: 'currency', currency: 'ARS', maximumFractionDigits: 0 });
    const totalTxt = fmt(total);
    if (modoGlobal) {
      provGraficoSummary.innerHTML =
        `<span class="prov-grafico-tag">Vista global</span>` +
        `<span class="prov-grafico-meta">Proveedores: ${proveedores}</span>` +
        `<span class="prov-grafico-total">Total: ${totalTxt}</span>`;
    } else {
      const nombreProv = window.__provBoletasProveedor?.nombre || '';
      provGraficoSummary.innerHTML =
        `<span class="prov-grafico-tag">Proveedor</span>` +
        `<span class="prov-grafico-meta">${nombreProv}</span>` +
        `<span class="prov-grafico-total">Total: ${totalTxt}</span>`;
    }
  }
  try {
    if (window.__provGraficoChart && typeof window.__provGraficoChart.destroy === 'function') {
      window.__provGraficoChart.destroy();
    }
  } catch { }
  if (typeof Chart === 'undefined') {
    const seriesTxt = values.join(', ');
    const labelsTxt = labels.join(' | ');
    const fallback = `Gráfico de total por proveedor\n\nProveedores:\n${labelsTxt}\n\nMontos:\n${seriesTxt}`;
    window.alert(fallback);
    return;
  }
  const ctx = provGraficoCanvas.getContext('2d');
  const data = {
    labels,
    datasets: [{
      label: 'Total de compras',
      data: values,
      backgroundColor: (chartCtx) => {
        const chart = chartCtx.chart;
        const area = chart.chartArea;
        if (!area) return '#ec4899';
        const g = chartCtx.chart.ctx.createLinearGradient(area.left, 0, area.right, 0);
        g.addColorStop(0, 'rgba(236,72,153,0.9)');
        g.addColorStop(1, 'rgba(59,130,246,0.95)');
        return g;
      },
      borderColor: '#be185d',
      borderWidth: 1.5,
      borderRadius: 6,
      borderSkipped: false,
      hoverBackgroundColor: '#f472b6',
      barPercentage: 0.8,
      categoryPercentage: 0.8
    }]
  };
  const totalVals = values.reduce((s, n) => s + (Number(n) || 0), 0);
  const maxVal = values.length ? Math.max(...values.map(n => Number(n) || 0)) : 0;
  const fmt = (n) => Number(n || 0).toLocaleString('es-AR', { style: 'currency', currency: 'ARS', maximumFractionDigits: 0 });
  const chart = new Chart(ctx, {
    type: 'bar',
    data,
    options: {
      indexAxis: 'y',
      responsive: true,
      maintainAspectRatio: false,
      layout: { padding: { top: 16, right: 12, bottom: 6, left: 12 } },
      plugins: {
        legend: { display: false },
        tooltip: {
          enabled: true,
          backgroundColor: 'rgba(17,24,39,.92)',
          borderColor: 'rgba(255,255,255,.15)',
          borderWidth: 1,
          padding: 10,
          displayColors: false,
          callbacks: {
            title: (items) => items?.[0]?.label || '',
            label: (item) => {
              const v = Number(item.parsed.x || item.parsed.y || 0);
              const pct = totalVals > 0 ? Math.round((v / totalVals) * 100) : 0;
              return `${fmt(v)} — ${pct}% del total`;
            }
          }
        }
      },
      scales: {
        x: { beginAtZero: true, grid: { color: 'rgba(148,163,184,.35)', drawBorder: true }, ticks: { color: 'rgba(148,163,184,1)', callback: (v) => fmt(v), padding: 6 } },
        y: { grid: { display: false }, ticks: { color: 'rgba(148,163,184,1)' } }
      },
      animation: { duration: 500, easing: 'easeOutQuart' }
    }
  });
  window.__provGraficoChart = chart;
  if (provGraficoModal) {
    try {
      provGraficoModal.classList.remove('hidden');
      provGraficoModal.classList.add('show');
      provGraficoModal.style.display = 'flex';
      provGraficoModal.setAttribute('aria-hidden', 'false');
    } catch { }
  }
}

if (btnProveedores && provModal) {
  btnProveedores.addEventListener('click', (e) => { try { e.preventDefault(); e.stopPropagation(); } catch { }; openProveedoresModal(); }, true);
  document.addEventListener('click', (e) => { const b = e.target?.closest ? e.target.closest('#btn-proveedores') : null; if (b) { e.preventDefault(); e.stopPropagation(); openProveedoresModal(); } }, true);
}
provClose?.addEventListener('click', closeProveedoresModal);
provClose2?.addEventListener('click', closeProveedoresModal);
provRefresh?.addEventListener('click', loadProveedores);
provNewBtn?.addEventListener('click', promptNuevoProveedor);
provStatsBtn?.addEventListener('click', () => {
  const reportView = document.getElementById('prov-right-reportes');
  const compraView = provCompraModal;
  if (compraView) compraView.style.display = 'none';
  if (reportView) reportView.style.display = 'flex';
  _provSelectedProveedorId = null;
  try { renderProveedores(); } catch { }
  loadProvBoletasGlobal();
});
provCompraDetalleClose?.addEventListener('click', closeProvCompraDetalleModal);
provCompraDetalleClose2?.addEventListener('click', closeProvCompraDetalleModal);
if (provCompraDetallePagar) {
  provCompraDetallePagar.addEventListener('click', async () => {
    const compra = _provCompraDetalleCompra || {};
    const compraId = Number(compra.id || 0);
    const proveedorId = Number(compra.proveedor_id || 0);
    const proveedorNombre = compra.proveedor_nombre || '';
    if (!compraId || !proveedorId) {
      showToast('Compra inválida');
      return;
    }
    if (!compra.deuda_pendiente) {
      showToast('Esta boleta ya no está marcada como deuda.');
      return;
    }
    const monto = Number(compra.total || compra.monto || 0);
    let montoTxt = '';
    try { montoTxt = `$${monto.toFixed(2)}`; } catch { montoTxt = `$${monto}`; }
    const nombreSeg = proveedorNombre || 'este proveedor';
    const msg = `Se va a marcar como pagada esta boleta del proveedor ${nombreSeg} por ${montoTxt} y dejará de figurar como deuda pendiente en el listado de proveedores. ¿Confirmar?`;
    const ok = await confirmOverlay(msg, 'Marcar como pagada');
    if (!ok) return;
    try {
      const res = await post(`/api/proveedores/compras/${compraId}/pagar`, {});
      if (!res || !res.ok) {
        showToast('No se pudo registrar el pago de la boleta.');
        return;
      }
      showToast('Boleta marcada como pagada.');
      try { closeProvCompraDetalleModal(); } catch { }
      try { await loadProveedores(); } catch { }
      const modoGlobal = !!_provBoletasModoGlobal;
      if (modoGlobal) {
        try { await loadProvBoletasGlobal(); } catch { }
      } else {
        try {
          await openPagosProveedor(proveedorId, proveedorNombre, !!_provBoletasSoloDeuda);
        } catch { }
      }
    } catch (e) {
      console.error('provCompraDetallePagar', e);
      showToast('No se pudo registrar el pago de la boleta.');
    }
  });
}
provPagosExportBtn?.addEventListener('click', () => {
  const modoGlobal = !!_provBoletasModoGlobal;
  exportProvBoletasCsv(modoGlobal);
});
provPagosChartBtn?.addEventListener('click', () => {
  const modoGlobal = !!_provBoletasModoGlobal;
  openProvBoletasChart(modoGlobal);
});
if (provBoletasFrom || provBoletasTo) {
  const handleProvBoletasFilterChange = () => {
    _provBoletasDateFrom = provBoletasFrom?.value || null;
    _provBoletasDateTo = provBoletasTo?.value || null;
    const modoGlobal = !!_provBoletasModoGlobal;
    if (modoGlobal) {
      loadProvBoletasGlobal().catch(() => { });
    } else {
      const data = window.__provBoletasProveedor || {};
      const id = Number(data.id || 0);
      const nombre = data.nombre || '';
      if (id) {
        openPagosProveedor(id, nombre, !!_provBoletasSoloDeuda).catch(() => { });
      }
    }
  };
  provBoletasFrom?.addEventListener('change', handleProvBoletasFilterChange);
  provBoletasTo?.addEventListener('change', handleProvBoletasFilterChange);
  provBoletasFrom?.addEventListener('focus', () => { provOpenDatePicker('prov-boletas-from'); });
  provBoletasFrom?.addEventListener('click', () => { provOpenDatePicker('prov-boletas-from'); });
  provBoletasTo?.addEventListener('focus', () => { provOpenDatePicker('prov-boletas-to'); });
  provBoletasTo?.addEventListener('click', () => { provOpenDatePicker('prov-boletas-to'); });
  provBoletasClear?.addEventListener('click', () => {
    if (provBoletasFrom) provBoletasFrom.value = '';
    if (provBoletasTo) provBoletasTo.value = '';
    _provBoletasDateFrom = null;
    _provBoletasDateTo = null;
    const modoGlobal = !!_provBoletasModoGlobal;
    if (modoGlobal) {
      loadProvBoletasGlobal().catch(() => { });
    } else {
      const data = window.__provBoletasProveedor || {};
      const id = Number(data.id || 0);
      const nombre = data.nombre || '';
      if (id) {
        openPagosProveedor(id, nombre, !!_provBoletasSoloDeuda).catch(() => { });
      }
    }
  });
}
provGraficoClose?.addEventListener('click', () => {
  if (provGraficoModal) {
    try {
      provGraficoModal.classList.add('hidden');
      provGraficoModal.classList.remove('show');
      provGraficoModal.style.display = 'none';
      provGraficoModal.setAttribute('aria-hidden', 'true');
    } catch { }
  }
});
provCompraDetalleExport?.addEventListener('click', exportProvCompraDetalleCsv);
if (provSearch) {
  provSearch.addEventListener('input', () => {
    try { renderProveedores(); } catch { }
  });
}
if (provCompraItemsTbody) {
  provCompraItemsTbody.addEventListener('click', (e) => {
    const btn = e.target?.closest ? e.target.closest('button[data-prov-item-index]') : null;
    if (!btn) return;
    const index = btn.getAttribute('data-prov-item-index');
    provCompraEliminarItem(index);
  });
}
if (provListEl) {
  provListEl.addEventListener('click', (e) => {
    const btn = e.target?.closest ? e.target.closest('button[data-prov-action]') : null;
    if (!btn) return;
    const action = btn.getAttribute('data-prov-action');
    const id = Number(btn.getAttribute('data-prov-id') || 0);
    const nombre = btn.getAttribute('data-prov-nombre') || '';
    if (!id) return;
    _provSelectedProveedorId = id;
    try { renderProveedores(); } catch { }
    if (action === 'compra') {
      const reportView = document.getElementById('prov-right-reportes');
      const compraView = provCompraModal;
      if (reportView) reportView.style.display = 'none';
      if (compraView) {
        compraView.style.display = 'flex';
      }
      openProvCompraModal(id, nombre);
      return;
    }
    if (action === 'pagar') {
      const reportView = document.getElementById('prov-right-reportes');
      const compraView = provCompraModal;
      if (compraView) compraView.style.display = 'none';
      if (reportView) reportView.style.display = 'flex';
      openPagosProveedor(id, nombre, true);
      return;
    }
    if (action === 'reportes') {
      const reportView = document.getElementById('prov-right-reportes');
      const compraView = provCompraModal;
      if (compraView) compraView.style.display = 'none';
      if (reportView) reportView.style.display = 'flex';
      openPagosProveedor(id, nombre);
      return;
    }
  });
}
provCompraClose?.addEventListener('click', closeProvCompraModal);
provCompraClose2?.addEventListener('click', closeProvCompraModal);
provCompraPagar?.addEventListener('click', async () => {
  const titleEl = document.getElementById('prov-compra-title');
  let proveedorNombre = '';
  if (titleEl) {
    const txt = String(titleEl.textContent || '');
    const parts = txt.split(':');
    if (parts.length > 1) {
      proveedorNombre = parts.slice(1).join(':').trim();
    }
  }
  const nombreSeg = proveedorNombre || 'este proveedor';
  const msg = `La boleta va a ser registrada al proveedor ${nombreSeg} como pagada, se va a aumentar el stock y se modificarán los valores seleccionados. ¿Confirmar?`;
  const ok = await confirmOverlay(msg, 'Pagar ahora');
  if (!ok) return;
  await provCompraGuardar(true);
});
provCompraDeuda?.addEventListener('click', async () => {
  const titleEl = document.getElementById('prov-compra-title');
  let proveedorNombre = '';
  if (titleEl) {
    const txt = String(titleEl.textContent || '');
    const parts = txt.split(':');
    if (parts.length > 1) {
      proveedorNombre = parts.slice(1).join(':').trim();
    }
  }
  const nombreSeg = proveedorNombre || 'este proveedor';
  const msg = `La boleta va a ser registrada al proveedor ${nombreSeg} como deuda pendiente. Se va a aumentar el stock y se modificarán los valores seleccionados, pero no se registrará ningún pago. ¿Confirmar?`;
  const ok = await confirmOverlay(msg, 'Dejar Deuda');
  if (!ok) return;
  await provCompraGuardar(false);
});
provCompraSearch?.addEventListener('keydown', (e) => {
  if (e.key === 'F2') {
    e.preventDefault();
    const q = String(provCompraSearch.value || '').trim();
    openComboPicker('prov-compra', q);
    return;
  }
  if (e.key === 'Enter') {
    e.preventDefault();
    provCompraBuscarYSeleccionar();
  }
});
provCompraQty?.addEventListener('keydown', (e) => {
  if (e.key === 'Enter') {
    e.preventDefault();
    if (provCompraCosto) {
      provCompraCosto.focus();
      provCompraCosto.select?.();
    }
  }
});
provCompraCosto?.addEventListener('keydown', (e) => {
  if (e.key === 'Enter') {
    e.preventDefault();
    if (provCompraVenta) {
      provCompraVenta.focus();
      provCompraVenta.select?.();
    } else if (provCompraMargen) {
      provCompraMargen.focus();
      provCompraMargen.select?.();
    }
  }
});
provCompraCosto?.addEventListener('input', () => {
  provCompraSyncDesdeCostoOMargen();
});
provCompraMargen?.addEventListener('input', () => {
  provCompraSyncDesdeCostoOMargen();
});
provCompraVenta?.addEventListener('input', () => {
  provCompraSyncDesdeVenta();
});
provCompraVenta?.addEventListener('keydown', (e) => {
  if (e.key === 'Enter') {
    e.preventDefault();
    if (provCompraMargen) {
      provCompraMargen.focus();
      provCompraMargen.select?.();
    }
  }
});
provCompraMargen?.addEventListener('keydown', (e) => {
  if (e.key === 'Enter') {
    e.preventDefault();
    provCompraAgregarItem();
  }
});

function confirmOverlay(message, okLabel) {
  return new Promise(resolve => {
    document.querySelectorAll('.confirm-overlay').forEach(el => el.remove());
    const ov = document.createElement('div'); ov.className = 'confirm-overlay';
    ov.style.position = 'fixed';
    ov.style.inset = '0';
    ov.style.background = 'rgba(0,0,0,.6)';
    ov.style.display = 'flex';
    ov.style.alignItems = 'center';
    ov.style.justifyContent = 'center';
    ov.style.zIndex = '2147483647';
    const box = document.createElement('div'); box.className = 'confirm-box';
    box.style.background = '#1e1e1e';
    box.style.color = '#e8eef7';
    box.style.border = '1px solid #333';
    box.style.boxShadow = '0 0 20px rgba(0,0,0,0.6)';
    box.style.padding = '20px';
    box.style.borderRadius = '12px';
    box.style.minWidth = '320px';
    box.style.textAlign = 'center';
    const danger = (String(okLabel || '').toLowerCase() === 'eliminar') ? ' danger' : '';
    box.innerHTML = `
      <div class="confirm-msg">${message}</div>
      <div class="confirm-buttons">
        <button class="btn-ghost confirm-cancel">Cancelar</button>
        <button class="btn${danger} confirm-ok">${okLabel || 'Eliminar'}</button>
      </div>`;
    ov.appendChild(box);
    box.querySelector('.confirm-cancel').addEventListener('click', () => { ov.remove(); resolve(false); });
    box.querySelector('.confirm-ok').addEventListener('click', () => { ov.remove(); resolve(true); });
    document.body.appendChild(ov);
  });
}

async function adminConfirm(message, okLabel) {
  try {
    if (typeof confirmOverlay === 'function') {
      return await confirmOverlay(message, okLabel);
    }
  } catch { }
  return false;
}



/* ============= UI util ============= */
function setDiag({ health, count, msg } = {}) {
  const H = $('#diag-health'), C = $('#diag-count'), M = $('#diag-msg');
  if (H) { H.textContent = health ? 'ok' : 'error'; H.className = health ? 'ok' : 'err'; }
  if (C) { C.textContent = String(count ?? 0); C.className = (count && count > 0) ? 'ok' : 'err'; }
  if (M) M.textContent = msg || '';
}
function numVal(v) {
  if (v == null) return null;
  const t = String(v).trim();
  if (!t) return null;
  const n = Number(t.replace(',', '.'));
  return Number.isFinite(n) ? n : null;
}

/* ============= Productos ============= */
let seleccionado = null;
let altCodes = [];
let prodDirty = false;
function markDirty() { prodDirty = true; }
function markClean() { prodDirty = false; }
let _page = 0;
const PAGE_SIZE = 30;
let _loading = false;
let _done = false;
let _lastQ = '';
let _lastInactivos = '1';
let _lastCat = '';

function resetForm() {
  $('#prod-id').value = ''; $('#prod-codigo').value = ''; $('#prod-nombre').value = '';
  $('#prod-precio').value = ''; $('#prod-stock').value = '';
  try { const el = document.getElementById('prod-costo'); el.value = ''; el.disabled = false; } catch { }
  try { document.getElementById('prod-margen').value = ''; } catch { }
  try { document.getElementById('prod-presentacion').value = 'UNIDAD'; document.getElementById('prod-pack-units').value = ''; document.getElementById('prod-pack-cost').value = ''; document.getElementById('prod-unit-cost').value = ''; document.getElementById('prod-pack-fields').style.display = 'none'; } catch { }
  seleccionado = null;
  try {
    const aj = document.getElementById('ajuste-sel');
    if (aj) aj.textContent = 'Sin producto seleccionado';
  } catch { }
  try {
    const d = document.getElementById('stk-delta');
    const s = document.getElementById('stk-set');
    if (d) d.value = '';
    if (s) s.value = '';
  } catch { }
  altCodes = [];
  renderAltCodes();
  markClean();
  const card = document.querySelector('.left-col > .card');
  const title = card?.querySelector('h3');
  if (title) title.textContent = 'Producto';
  card?.classList.remove('editing');
}

function fillForm(p) {
  $('#prod-id').value = p.id ?? '';
  $('#prod-codigo').value = p.codigo || '';
  $('#prod-nombre').value = p.nombre || '';
  $('#prod-precio').value = String(p.precio ?? '');
  try { document.getElementById('prod-costo').value = String(p.precio_compra ?? 0); } catch { }
  try { document.getElementById('prod-margen').value = String(p.margen_pct ?? 0); } catch { }
  try {
    const pres = String(p.presentacion || 'UNIDAD').toUpperCase() === 'PAQUETE' ? 'PAQUETE' : 'UNIDAD';
    document.getElementById('prod-presentacion').value = pres;
    document.getElementById('prod-pack-fields').style.display = pres === 'PAQUETE' ? '' : 'none';
    document.getElementById('prod-pack-units').value = String(p.pack_units ?? 1);
    document.getElementById('prod-pack-cost').value = String(p.pack_cost ?? 0);
    const uCost = pres === 'PAQUETE' ? (Number(p.pack_cost || 0) / Math.max(1, Number(p.pack_units || 1))) : Number(p.precio_compra || 0);
    document.getElementById('prod-unit-cost').value = String(Number.isFinite(uCost) ? Number(uCost.toFixed(2)) : 0);
    const pc = document.getElementById('prod-costo'); if (pc) pc.disabled = (pres === 'PAQUETE');
  } catch { }
  $('#prod-stock').value = String(p.stock ?? 0);
  seleccionado = p;
  altCodes = Array.isArray(p.codigos) ? p.codigos.slice() : [];
  renderAltCodes();
  try {
    const aj = document.getElementById('ajuste-sel');
    if (aj) aj.textContent = `Producto: #${p.id} (stock: ${p.stock ?? 0})`;
  } catch { }
  const card = document.querySelector('.left-col > .card');
  const title = card?.querySelector('h3');
  if (title) title.textContent = 'Producto — editando';
  card?.classList.add('editing');
  markClean();
}

function renderTabla(rows) {
  const tbody = $('#tbody');
  if (!tbody) return;
  if (!rows || !rows.length) {
    tbody.innerHTML = `<tr><td colspan="8" style="text-align:center;opacity:.7;padding:12px;">Sin productos</td></tr>`;
    return;
  }
  tbody.innerHTML = rows.map(r => `
    <tr>
      <td>${r.id}</td>
      <td>${r.codigo || ''}</td>
      <td>${r.nombre || ''}${r.en_oferta ? ' <span style="color:#f39c12;font-weight:600;">EN OFERTA</span>' : ''}</td>
      <td>${r.categoria || ''}</td>
      <td>${r.is_combo ? 'COMBO' : String(r.presentacion || 'UNIDAD')}</td>
      <td>$${Number(r.precio || 0).toFixed(0)}</td>
      <td>${Number(r.stock || 0)}</td>
      <td><div class="actions-cell">
        <button class="btn-action edit" data-ed="${r.id}" data-combo="${r.is_combo ? '1' : '0'}" title="Editar">
          <i class="fas fa-edit"></i>
        </button>
        <button class="btn-action delete" data-del="${r.id}" title="Eliminar">
          <i class="fas fa-trash-alt"></i>
        </button>
        <label class="btn-action" style="padding:0; margin:0;" title="Seleccionar">
          <input type="checkbox" class="prod-mark" data-id="${r.id}" style="margin: auto;">
        </label>
      </div></td>
    </tr>
  `).join('');

  $$('#tbody [data-ed]').forEach(btn => {
    btn.addEventListener('click', async () => {
      try {
        const id = Number(btn.dataset.ed);
        const isCombo = String(btn.dataset.combo || '0') === '1';
        if (isCombo) {
          await abrirEdicionCombo(id);
        } else {
          const p = await get(`/api/admin/productos/${id}`);
          fillForm(p);
          openProdModal();
        }
      } catch {
        setDiag({ health: false, msg: 'Error al cargar producto' });
        alert('No se pudo cargar el producto.');
        unfreezeUI(); // por si el alert/scroll dejó algo raro
      }
    });
  });

  $$('#tbody [data-del]').forEach(btn => {
    btn.addEventListener('click', async () => {
      try {
        const id = Number(btn.dataset.del);
        const ok = await confirmOverlay(`¿Eliminar producto #${id}?`);
        if (!ok) return;
        await del(`/api/admin/productos/${id}`);
        const tr = btn.closest('tr');
        tr?.remove();
        const prev = Number($('#diag-count')?.textContent || 0);
        setDiag({ health: true, count: Math.max(0, prev - 1) });
        if (seleccionado && Number(seleccionado.id) === id) resetForm();
      } catch {
        showToast('No se pudo eliminar el producto.');
      } finally {
        unfreezeUI();
      }
    });
  });

  bindProdSelectionEvents();
}

function renderTablaAppend(rows) {
  const tbody = $('#tbody');
  if (!tbody) return;
  if (!rows || !rows.length) {
    if (_page === 0) tbody.innerHTML = `<tr><td colspan="8" style="text-align:center;opacity:.7;padding:12px;">Sin productos</td></tr>`;
    return;
  }
  const frag = document.createDocumentFragment();
  for (const r of rows) {
    const tr = document.createElement('tr');
    tr.innerHTML = `
      <td>${r.id}</td>
      <td>${r.codigo || ''}</td>
      <td>${r.nombre || ''}${r.en_oferta ? ' <span style="color:#f39c12;font-weight:600;">EN OFERTA</span>' : ''}</td>
      <td>${r.categoria || ''}</td>
      <td>${r.is_combo ? 'COMBO' : String(r.presentacion || 'UNIDAD')}</td>
      <td>$${Number(r.precio || 0).toFixed(0)}</td>
      <td>${Number(r.stock || 0)}</td>
      <td><div class="actions-cell">
        <button class="btn-action edit" data-ed="${r.id}" data-combo="${r.is_combo ? '1' : '0'}" title="Editar">
          <i class="fas fa-edit"></i>
        </button>
        <button class="btn-action delete" data-del="${r.id}" title="Eliminar">
          <i class="fas fa-trash-alt"></i>
        </button>
        <label class="btn-action" style="padding:0; margin:0;" title="Seleccionar">
          <input type="checkbox" class="prod-mark" data-id="${r.id}" style="margin: auto;">
        </label>
      </div></td>
    `;
    frag.appendChild(tr);
  }
  tbody.appendChild(frag);

  $$('#tbody [data-ed]').forEach(btn => {
    if (btn._bound) return; btn._bound = true;
    btn.addEventListener('click', async () => {
      try {
        const id = Number(btn.dataset.ed);
        const isCombo = String(btn.dataset.combo || '0') === '1';
        if (isCombo) {
          await abrirEdicionCombo(id);
        } else {
          const p = await get(`/api/admin/productos/${id}`);
          fillForm(p);
          openProdModal();
        }
      } catch {
        setDiag({ health: false, msg: 'Error al cargar producto' });
        alert('No se pudo cargar el producto.');
        unfreezeUI();
      }
    });
  });

  const prodModal = document.getElementById('prod-modal');
  function openProdModal() {
    if (!prodModal) return;
    prodModal.classList.remove('hidden');
    prodModal.classList.add('show');
    prodModal.setAttribute('aria-hidden', 'false');
    try { prodModal.style.display = 'flex'; document.documentElement.classList.add('modal-open'); document.body.classList.add('modal-open'); } catch { }
    const bd = prodModal.querySelector('.modal-backdrop');
    if (bd) { bd.style.display = 'block'; bd.style.pointerEvents = 'auto'; }
    try {
      let gbd = document.getElementById('admin-global-backdrop');
      if (!gbd) { gbd = document.createElement('div'); gbd.id = 'admin-global-backdrop'; document.body.appendChild(gbd); }
      gbd.classList.add('show');
    } catch { }
    const onEsc = (e) => { if (e.key === 'Escape') { e.preventDefault(); tryCloseProdModal(); window.removeEventListener('keydown', onEsc, true); } };
    window.addEventListener('keydown', onEsc, true);
  }
  function closeProdModal() {
    if (!prodModal) return;
    prodModal.classList.add('hidden');
    prodModal.classList.remove('show');
    prodModal.setAttribute('aria-hidden', 'true');
    try { prodModal.style.display = 'none'; document.documentElement.classList.remove('modal-open'); document.body.classList.remove('modal-open'); } catch { }
    try { document.getElementById('admin-global-backdrop')?.classList.remove('show'); } catch { }
  }
  document.getElementById('prod-close')?.addEventListener('click', async () => { await tryCloseProdModal(); });
  document.getElementById('prod-cancel')?.addEventListener('click', async () => { await tryCloseProdModal(); });
  prodModal?.querySelector('.modal-backdrop')?.addEventListener('click', async () => { await tryCloseProdModal(); });

  const prodStockModal = document.getElementById('prod-stock-modal');
  const prodStockModalQty = document.getElementById('prod-stock-modal-qty');

  function openProdStockModal() {
    if (!prodStockModal) return;
    prodStockModal.classList.remove('hidden');
    prodStockModal.classList.add('show');
    prodStockModal.setAttribute('aria-hidden', 'false');
    try { prodStockModal.style.display = 'flex'; } catch { }
    const bd = prodStockModal.querySelector('.modal-backdrop');
    if (bd) { try { bd.style.display = 'block'; bd.style.pointerEvents = 'auto'; } catch { } }
    try {
      if (prodStockModalQty) {
        prodStockModalQty.value = '';
        prodStockModalQty.focus();
        prodStockModalQty.select?.();
      }
    } catch { }
  }

  function closeProdStockModal() {
    if (!prodStockModal) return;
    prodStockModal.classList.add('hidden');
    prodStockModal.classList.remove('show');
    prodStockModal.setAttribute('aria-hidden', 'true');
    try { prodStockModal.style.display = 'none'; } catch { }
    const bd = prodStockModal.querySelector('.modal-backdrop');
    if (bd) { try { bd.style.display = 'none'; bd.style.pointerEvents = 'none'; } catch { } }
  }

  document.getElementById('prod-stock-add')?.addEventListener('click', () => {
    openProdStockModal();
  });

  document.getElementById('prod-stock-modal-close')?.addEventListener('click', () => {
    closeProdStockModal();
  });
  document.getElementById('prod-stock-modal-cancel')?.addEventListener('click', () => {
    closeProdStockModal();
  });
  prodStockModal?.querySelector('.modal-backdrop')?.addEventListener('click', () => {
    closeProdStockModal();
  });

  document.getElementById('prod-stock-modal-ok')?.addEventListener('click', () => {
    if (!prodStockModalQty) return;
    const delta = Number(prodStockModalQty.value || 0);
    if (!delta) return;
    const inp = document.getElementById('prod-stock');
    if (!inp) { closeProdStockModal(); return; }
    const cur = Number(inp.value || 0) || 0;
    inp.value = String(cur + delta);
    markDirty();
    closeProdStockModal();
  });

  async function tryCloseProdModal() {
    if (!prodDirty) { closeProdModal(); return; }
    const action = await confirmSaveDiscard('Tenés cambios sin guardar. ¿Deseás guardar antes de cerrar?');
    if (action === 'cancel') { return; }
    if (action === 'discard') { markClean(); closeProdModal(); return; }
    if (action === 'save') {
      try { await saveProduct(); closeProdModal(); } catch (err) { /* deja modal abierto para corregir */ }
    }
  }

  function confirmSaveDiscard(message) {
    return new Promise(resolve => {
      document.querySelectorAll('.confirm-overlay').forEach(el => el.remove());
      const ov = document.createElement('div'); ov.className = 'confirm-overlay';
      ov.style.position = 'fixed'; ov.style.inset = '0'; ov.style.background = 'rgba(0,0,0,.6)'; ov.style.display = 'flex'; ov.style.alignItems = 'center'; ov.style.justifyContent = 'center'; ov.style.zIndex = '2147483647';
      const box = document.createElement('div'); box.className = 'confirm-box';
      box.style.background = '#1e1e1e'; box.style.color = '#e8eef7'; box.style.border = '1px solid #333'; box.style.boxShadow = '0 0 20px rgba(0,0,0,0.6)'; box.style.padding = '20px'; box.style.borderRadius = '12px'; box.style.minWidth = '360px'; box.style.textAlign = 'left';
      box.innerHTML = `<div class="confirm-msg">${message}</div><div class="confirm-buttons" style="margin-top:12px;text-align:right;display:flex;gap:8px;justify-content:flex-end"><button class="btn-ghost" id="cs-cancel">Cancelar</button><button class="btn" id="cs-discard">No guardar</button><button class="btn primary" id="cs-save">Guardar</button></div>`;
      ov.appendChild(box);
      document.body.appendChild(ov);
      const done = (v) => { try { ov.remove(); } catch { }; resolve(v); };
      document.getElementById('cs-cancel')?.addEventListener('click', () => done('cancel'));
      document.getElementById('cs-discard')?.addEventListener('click', () => done('discard'));
      document.getElementById('cs-save')?.addEventListener('click', () => done('save'));
    });
  }

  // Navegar a Turnos como página
  document.getElementById('btn-shifts')?.addEventListener('click', (e) => {
    try { e.preventDefault(); window.location.href = 'shifts.html'; } catch { }
  });

  $$('#tbody [data-del]').forEach(btn => {
    if (btn._boundDel) return; btn._boundDel = true;
    btn.addEventListener('click', async () => {
      try {
        const id = Number(btn.dataset.del);
        const ok = await confirmOverlay(`¿Eliminar producto #${id}?`);
        if (!ok) return;
        await del(`/api/admin/productos/${id}`);
        if (seleccionado && Number(seleccionado.id) === id) resetForm();
        await cargarTabla(true);
        try { fillUntilScrollable(); } catch { }
      } catch {
        showToast('No se pudo eliminar el producto.');
      } finally {
        unfreezeUI();
      }
    });
  });

  bindProdSelectionEvents();
}

function getSelectedProductIds() {
  const ids = [];
  document.querySelectorAll('.prod-mark:checked').forEach(el => {
    const id = Number(el.getAttribute('data-id') || 0);
    if (id) ids.push(id);
  });
  return ids;
}

function updateSeleccionProductosUI() {
  const ids = getSelectedProductIds();
  const has = ids.length > 0;
  const btnDel = document.getElementById('btn-sel-del');
  if (btnDel) btnDel.style.display = has ? '' : 'none';
  const btnCat = document.getElementById('btn-sel-cat');
  if (btnCat) btnCat.style.display = has ? '' : 'none';
}

function bindProdSelectionEvents() {
  const checks = document.querySelectorAll('.prod-mark');
  checks.forEach(ch => {
    if (ch._boundSel) return;
    ch._boundSel = true;
    ch.addEventListener('change', updateSeleccionProductosUI);
  });
  updateSeleccionProductosUI();
}

async function eliminarProductosSeleccionados() {
  const ids = getSelectedProductIds();
  if (!ids.length) {
    showToast('No hay productos seleccionados.');
    return;
  }
  const msg = '¿Estás seguro de eliminar todos los productos seleccionados?';
  const ok = await confirmOverlay(msg, 'Eliminar todos');
  if (!ok) return;
  let okCount = 0;
  let errCount = 0;
  for (const id of ids) {
    try {
      await del(`/api/admin/productos/${id}`);
      okCount++;
    } catch {
      errCount++;
    }
  }
  await cargarTabla(true);
  try { fillUntilScrollable(); } catch { }
  if (okCount && !errCount) {
    showToast(`Eliminados ${okCount} producto(s).`);
  } else if (okCount && errCount) {
    showToast(`Eliminados: ${okCount} • Errores: ${errCount}`);
  } else {
    showToast('No se pudieron eliminar los productos seleccionados.');
  }
}

document.getElementById('btn-sel-del')?.addEventListener('click', async () => {
  await eliminarProductosSeleccionados();
});

const catModal = document.getElementById('cat-modal');
const catSelect = document.getElementById('cat-select');
const catNewInput = document.getElementById('cat-new');

function openCatModal() {
  if (!catModal) return;
  catModal.classList.remove('hidden');
  catModal.classList.add('show');
  catModal.setAttribute('aria-hidden', 'false');
  try { catModal.style.display = 'flex'; } catch { }
  if (catNewInput) {
    catNewInput.value = '';
    try { catNewInput.focus(); catNewInput.select?.(); } catch { }
  }
}

function closeCatModal() {
  if (!catModal) return;
  catModal.classList.add('hidden');
  catModal.classList.remove('show');
  catModal.setAttribute('aria-hidden', 'true');
  try { catModal.style.display = 'none'; } catch { }
}

document.getElementById('btn-sel-cat')?.addEventListener('click', () => {
  const ids = getSelectedProductIds();
  if (!ids.length) {
    showToast('No hay productos seleccionados.');
    return;
  }
  openCatModal();
});

document.getElementById('cat-close')?.addEventListener('click', () => closeCatModal());
document.getElementById('cat-cancel')?.addEventListener('click', () => closeCatModal());
catModal?.querySelector('.modal-backdrop')?.addEventListener('click', () => closeCatModal());

document.getElementById('cat-ok')?.addEventListener('click', async () => {
  const ids = getSelectedProductIds();
  if (!ids.length) {
    showToast('No hay productos seleccionados.');
    return;
  }
  const rawNew = catNewInput ? String(catNewInput.value || '').trim() : '';
  const selVal = catSelect ? String(catSelect.value || '').trim() : '';
  const categoria = rawNew || selVal;
  if (!categoria) {
    showToast('Elegí o escribí una categoría.');
    return;
  }
  try {
    await post('/api/admin/productos/categorias-bulk', { ids, categoria });
    closeCatModal();
    await loadCategorias();
    await cargarTabla(true);
    try { fillUntilScrollable(); } catch { }
    showToast('Categoría actualizada.');
  } catch {
    showToast('No se pudo actualizar la categoría.');
  }
});

async function agruparProductosSeleccionados() {
  const ids = getSelectedProductIds();
  if (ids.length < 2) {
    showToast('Seleccioná al menos 2 productos para agrupar.');
    return;
  }
  const productos = [];
  for (const id of ids) {
    try {
      const p = await get(`/api/admin/productos/${id}`);
      if (p && p.id) productos.push(p);
    } catch { }
  }
  if (productos.length < 2) {
    showToast('No se pudieron cargar los productos seleccionados.');
    return;
  }
  productos.sort((a, b) => Number(a.id) - Number(b.id));
  const principal = productos[0];
  const resto = productos.slice(1);
  const seen = new Set();
  const codigos = [];
  const addCode = (c) => {
    const v = String(c || '').trim();
    if (!v) return;
    const k = v.toUpperCase();
    if (seen.has(k)) return;
    seen.add(k);
    codigos.push(v);
  };
  if (Array.isArray(principal.codigos)) {
    for (const c of principal.codigos) addCode(c);
  }
  if (principal.codigo) addCode(principal.codigo);
  for (const p of resto) {
    if (Array.isArray(p.codigos)) {
      for (const c of p.codigos) addCode(c);
    }
    if (p.codigo) addCode(p.codigo);
  }
  const lista = productos.map(p => `#${p.id} — ${p.codigo || ''} — ${p.nombre || ''}`).join('<br>');
  const msg = `Se agruparán los siguientes productos:<br><br>${lista}<br><br>El producto principal será #${principal.id}.`;
  const ok = await confirmOverlay(msg, 'Fusionar');
  if (!ok) return;
  const body = {
    codigo: principal.codigo || null,
    nombre: principal.nombre || '',
    precio: Number(principal.precio || 0),
    precio_compra: Number(principal.precio_compra || 0),
    margen_pct: Number(principal.margen_pct || 0),
    presentacion: principal.presentacion || 'UNIDAD',
    pack_units: Number(principal.pack_units || 1),
    pack_cost: Number(principal.pack_cost || 0),
    stock: Number(principal.stock || 0),
    activo: Number(principal.activo ?? 1) ? 1 : 0,
    codigos
  };
  try {
    await put(`/api/admin/productos/${principal.id}`, body);
  } catch {
    showToast('No se pudo actualizar el producto principal.');
    return;
  }
  let errCount = 0;
  for (const p of resto) {
    try {
      await del(`/api/admin/productos/${p.id}`);
    } catch {
      errCount++;
    }
  }
  await cargarTabla(true);
  try { fillUntilScrollable(); } catch { }
  if (!errCount) {
    showToast('Productos agrupados correctamente.');
  } else {
    showToast(`Productos agrupados con algunos errores (${errCount}).`);
  }
}

function renderAltCodes() {
  const wrap = document.getElementById('alt-code-list');
  if (!wrap) return;
  if (!altCodes.length) { wrap.innerHTML = 'Sin códigos alternativos'; return; }
  wrap.innerHTML = '<ul style="list-style:none;margin:0;padding:0;display:flex;flex-direction:column;gap:6px">'
    + altCodes.map(c => `
      <li style="display:flex; align-items:center; justify-content:space-between; gap:8px;">
        <span style="font-family:monospace;">${c}</span>
        <button class="btn-ghost" data-delcode="${c}">Eliminar</button>
      </li>
    `).join('')
    + '</ul>';
  document.querySelectorAll('#alt-code-list [data-delcode]').forEach(el => {
    if (el._b) return; el._b = true;
    el.addEventListener('click', () => { const c = el.getAttribute('data-delcode'); altCodes = altCodes.filter(x => x !== c); renderAltCodes(); markDirty(); });
  });
}

document.getElementById('alt-code-add')?.addEventListener('click', (e) => {
  e.preventDefault();
  const v = String(document.getElementById('alt-code-input')?.value || '').trim();
  if (!v) return;
  if (!altCodes.includes(v)) altCodes.push(v);
  document.getElementById('alt-code-input').value = '';
  renderAltCodes();
  markDirty();
});
document.getElementById('alt-code-input')?.addEventListener('keydown', (e) => {
  if (e.key === 'Enter') { e.preventDefault(); document.getElementById('alt-code-add')?.click(); }
});

async function cargarTabla(reset = false) {
  const q = ($('#q')?.value || '').trim();
  const cat = document.getElementById('cat-filter')?.value || '';
  const inactivos = '0';
  if (typeof _page !== 'number') { _page = 0; }
  if (reset || q !== _lastQ || cat !== _lastCat) {
    _page = 0; _done = false; _lastQ = q; _lastInactivos = inactivos; _lastCat = cat;
    const tbody = $('#tbody'); if (tbody) tbody.innerHTML = '';
  }
  if (_loading || _done) return;
  _loading = true;
  let url = `/api/admin/productos?inactivos=${inactivos}&order=id&dir=asc&limit=${PAGE_SIZE}&offset=${_page * PAGE_SIZE}`;
  if (q) url += `&q=${encodeURIComponent(q)}`;
  if (cat) url += `&categoria=${encodeURIComponent(cat)}`;
  try {
    const rows = await get(url);
    if (!rows || rows.length === 0) {
      _done = true;
      if (_page === 0) {
        if (!q) {
          try {
            const fallback = await get('/api/admin/productos/all');
            const ordered = Array.isArray(fallback) ? fallback.sort((a, b) => Number(a.id) - Number(b.id)) : [];
            renderTablaAppend(ordered);
            setDiag({ health: true, count: ordered.length, msg: '(fallback /all)' });
          } catch {
            renderTablaAppend([]);
          }
        } else {
          renderTablaAppend([]);
          setDiag({ health: true, count: 0, msg: '' });
        }
      }
    } else {
      const ordered = Array.isArray(rows) ? rows.slice().sort((a, b) => Number(a.id) - Number(b.id)) : rows;
      renderTablaAppend(ordered);
      const prev = Number($('#diag-count')?.textContent || 0);
      setDiag({ health: true, count: prev + ordered.length, msg: '' });
      _page++;
    }
  } catch (err1) {
    if (_page === 0) {
      if (!q) {
        try {
          const rows = await get('/api/admin/productos/all');
          renderTablaAppend(rows);
          setDiag({ health: true, count: rows.length, msg: '(fallback /all)' });
          _done = true;
        } catch {
          renderTablaAppend([]);
          setDiag({ health: false, msg: 'Error cargando listado' });
        } finally {
          unfreezeUI();
        }
      } else {
        renderTablaAppend([]);
        setDiag({ health: false, msg: 'Error cargando listado' });
        unfreezeUI();
      }
    }
  } finally {
    _loading = false;
  }
}

let _stockAlertCache = [];

function getStockAlertBuckets() {
  const catSel = document.getElementById('cat-filter');
  const cat = catSel ? catSel.value : '';
  let rows = _stockAlertCache;
  if (cat) rows = rows.filter(r => String(r.categoria || '') === cat);
  const alerta = [];
  const sin = [];
  for (const r of rows) {
    const s = Number(r.stock || 0);
    if (!Number.isFinite(s)) continue;
    if (s <= 0) sin.push(r);
    else if (s <= 10) alerta.push(r);
  }
  return { alerta, sin };
}

async function loadStockAlertData() {
  try {
    const rows = await get('/api/admin/productos/all');
    _stockAlertCache = Array.isArray(rows) ? rows : [];
  } catch {
    _stockAlertCache = [];
  }
  renderStockAlertCards();
}

function renderStockAlertCards() {
  const cardAlerta = document.getElementById('stock-alert-card');
  const cardZero = document.getElementById('stock-zero-card');
  const countAlerta = document.getElementById('stock-alert-count');
  const countZero = document.getElementById('stock-zero-count');
  if (!countAlerta || !countZero) return;
  const { alerta, sin } = getStockAlertBuckets();
  countAlerta.textContent = alerta.length ? String(alerta.length) : '';
  countZero.textContent = sin.length ? String(sin.length) : '';

  if (cardAlerta) cardAlerta.style.display = alerta.length ? 'inline-flex' : 'none';
  if (cardZero) cardZero.style.display = sin.length ? 'inline-flex' : 'none';
}

// ====== Config: recargo CARGA VIRTUAL ======
try {
  document.addEventListener('DOMContentLoaded', () => {
    try {
      const inp = document.getElementById('virtual-pct');
      const btn = document.getElementById('virtual-pct-save');
      if (inp) {
        const v = Number(localStorage.getItem('pos_virtual_surcharge_pct') || '');
        inp.value = Number.isFinite(v) && v >= 0 ? v : 10;
      }
      if (btn && !btn._wired) {
        btn._wired = true;
        btn.addEventListener('click', () => { try { saveVirtualPctConfig(); } catch { } });
      }
      const openBtn = document.getElementById('btn-virtual-pct');
      if (openBtn && !openBtn._wired) {
        openBtn._wired = true;
        openBtn.addEventListener('click', () => { try { openVirtualPctModal(); } catch { } });
      }
      const openBtnCig = document.getElementById('btn-cigarrillos-pct');
      if (openBtnCig && !openBtnCig._wired) {
        openBtnCig._wired = true;
        openBtnCig.addEventListener('click', () => { try { openCigarrillosPctModal(); } catch { } });
      }
      const inpCig = document.getElementById('cigarrillos-pct');
      if (inpCig) {
        const v = Number(localStorage.getItem('pos_cigarrillos_surcharge_pct') || '');
        inpCig.value = Number.isFinite(v) && v >= 0 ? v : 0;
      }
      const btnSaveCig = document.getElementById('cigarrillos-pct-save');
      if (btnSaveCig && !btnSaveCig._wired) {
        btnSaveCig._wired = true;
        btnSaveCig.addEventListener('click', () => { try { saveCigarrillosPctConfig(); } catch { } });
      }
    } catch { }
  });
} catch { }

function openVirtualPctModal() {
  const m = document.getElementById('virtual-pct-modal');
  if (!m) return;
  m.classList.remove('hidden');
  m.classList.add('show');
  m.setAttribute('aria-hidden', 'false');
  try {
    m.style.display = 'flex';
    m.style.zIndex = '300000';
    document.documentElement.classList.add('modal-open');
    document.body.classList.add('modal-open');
  } catch { }
  let bd = m.querySelector('.modal-backdrop');
  if (!bd) { bd = document.createElement('div'); bd.className = 'modal-backdrop'; m.insertBefore(bd, m.firstChild); }
  if (bd) { bd.style.display = 'block'; bd.style.pointerEvents = 'auto'; bd.style.zIndex = '299999'; }
  if (bd && !bd._bound) {
    bd._bound = true;
    bd.addEventListener('click', () => {
      try {
        m.classList.add('hidden'); m.classList.remove('show'); m.style.display = 'none';
        document.documentElement.classList.remove('modal-open'); document.body.classList.remove('modal-open');
      } catch { }
    });
  }
  const closeBtn = document.getElementById('virtual-pct-close');
  const cancelBtn = document.getElementById('virtual-pct-cancel');
  const close = () => { try { m.classList.add('hidden'); m.classList.remove('show'); m.style.display = 'none'; document.documentElement.classList.remove('modal-open'); document.body.classList.remove('modal-open'); } catch { } };
  if (closeBtn && !closeBtn._wired) { closeBtn._wired = true; closeBtn.addEventListener('click', close); }
  if (cancelBtn && !cancelBtn._wired) { cancelBtn._wired = true; cancelBtn.addEventListener('click', close); }
  const inp = document.getElementById('virtual-pct');
  if (inp) {
    try {
      const raw = localStorage.getItem('pos_virtual_surcharge_pct');
      const num = Number(String(raw || '').trim());
      inp.value = (Number.isFinite(num) && num >= 0) ? String(num) : '10';
      inp.focus(); inp.select?.();
    } catch { try { inp.value = '10'; } catch { } }
  }
}
try { window.openVirtualPctModal = openVirtualPctModal; } catch { }

// =====================
// Alertas de edición
// =====================
(function initEditAlerts() {
  return;
  const btn = document.getElementById('btn-edits-alert');
  const badge = document.getElementById('edits-badge');
  const modal = document.getElementById('edits-modal');
  const listWrap = document.getElementById('edits-list');
  const detail = document.getElementById('edit-detail');

  async function adminGate() {
    return new Promise((resolve) => {
      const wrap = document.createElement('div');
      wrap.className = 'modal'; wrap.id = 'admin-gate-inline';
      wrap.innerHTML = `
        <div class="modal-card" style="width:min(420px,90vw);">
          <div class="modal-header"><h3>Acceso Administrador</h3></div>
          <div class="modal-body"><label>Contraseña</label><input id="ag-pass" type="password" class="input" autocomplete="current-password" /></div>
          <div class="modal-footer"><button class="btn-ghost" id="ag-cancel">Cancelar</button><button class="btn" id="ag-ok">Entrar</button></div>
        </div>`;
      document.body.appendChild(wrap);
      const close = () => { try { wrap.remove(); } catch { } };
      wrap.querySelector('#ag-cancel')?.addEventListener('click', () => { close(); resolve(false); });
      const doOk = async () => {
        const pwd = String(document.getElementById('ag-pass')?.value || '').trim();
        if (!pwd) return;
        try {
          const r = await fetch('/api/auth/admin-gate', { method: 'POST', credentials: 'include', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ pass: pwd }) });
          if (!r.ok) return;
          close(); resolve(true);
        } catch { resolve(false); }
      };
      wrap.querySelector('#ag-ok')?.addEventListener('click', doOk);
      wrap.querySelector('#ag-pass')?.addEventListener('keydown', (e) => { if (e.key === 'Enter') doOk(); if (e.key === 'Escape') { close(); resolve(false); } });
      try { wrap.classList.remove('hidden'); wrap.style.display = 'flex'; } catch { }
      setTimeout(() => wrap.querySelector('#ag-pass')?.focus(), 50);
    });
  }

  async function fetchJSON(url, options) {
    let r = await fetch(url, Object.assign({ credentials: 'include' }, options || {}));
    if (r.status === 403 && /\/api\/admin\//.test(url)) {
      const ok = await adminGate();
      if (ok) r = await fetch(url, Object.assign({ credentials: 'include' }, options || {}));
    }
    // No fallback silencioso: si el servidor no tiene endpoints, queremos ver el error
    if (!r.ok) throw new Error(await r.text().catch(() => r.statusText));
    return r.json();
  }

  async function refreshCount() {
    try {
      const [t, p] = await Promise.all([
        fetchJSON('/api/admin/ticket-edits/count'),
        fetchJSON('/api/admin/product-edits/count')
      ]);
      const n = Number(t?.count || 0) + Number(p?.count || 0);
      if (badge) {
        badge.textContent = String(n);
        if (n > 0) badge.classList.remove('hidden'); else badge.classList.add('hidden');
      }
    } catch { }
  }

  function openModal() { if (modal) { modal.classList.remove('hidden'); modal.classList.add('show'); modal.style.display = 'flex'; } }
  function closeModal() { if (modal) { modal.classList.add('hidden'); modal.classList.remove('show'); modal.style.display = 'none'; } }

  let mode = 'tickets';
  async function renderList() {
    detail.innerHTML = '';
    try {
      const rows = mode === 'tickets' ? await fetchJSON('/api/admin/ticket-edits') : await fetchJSON('/api/admin/product-edits');
      const has = Array.isArray(rows) && rows.length > 0;
      const headerBar = `
        <div class="row" style="gap:6px; margin-bottom:8px;">
          <button class="btn ${mode === 'tickets' ? 'primary' : ''}" id="edits-mode-tickets">Tickets</button>
          <button class="btn ${mode === 'products' ? 'primary' : ''}" id="edits-mode-products">Productos</button>
        </div>`;
      if (!has) {
        listWrap.innerHTML = headerBar + '<div class="muted">No hay alertas pendientes</div>';
        document.getElementById('edits-mode-tickets')?.addEventListener('click', async () => { mode = 'tickets'; await renderList(); });
        document.getElementById('edits-mode-products')?.addEventListener('click', async () => { mode = 'products'; await renderList(); });
        return;
      }
      listWrap.innerHTML = headerBar + `
        <table class="picker-table" style="width:100%">
          <thead>
            <tr>
              ${mode === 'tickets' ? '<th style=\"width:120px\">Ticket</th>' : '<th style=\"width:120px\">Producto</th>'}
              <th style="width:140px">Fecha</th>
              <th>Usuario</th>
              ${mode === 'tickets' ? '<th style=\"text-align:right;width:120px\">Antes</th><th style=\"text-align:right;width:120px\">Después</th>' : '<th style=\"text-align:right;width:120px\">Stock antes</th><th style=\"text-align:right;width:120px\">Stock después</th>'}
              <th style="width:320px">Acciones</th>
            </tr>
          </thead>
          <tbody>
            ${rows.map(r => mode === 'tickets'
        ? `
                <tr data-id="${r.id}" data-num="${r.ticket_num}">
                  <td>${r.ticket_num}</td>
                  <td>${new Date(r.created_at).toLocaleString('es-AR')}</td>
                  <td>${r.user || '—'}</td>
                  <td style="text-align:right">$ ${Number(r.before_total || 0).toLocaleString('es-AR')}</td>
                  <td style="text-align:right">$ ${Number(r.after_total || 0).toLocaleString('es-AR')}</td>
                  <td>
                    <button class="btn btn-ghost" data-diff="${r.id}">Ver antes/después</button>
                    <button class="btn" data-open="${r.ticket_num}">Abrir en POS</button>
                    <button class="btn btn-ghost" data-resolve="${r.id}">Marcar visto</button>
                    <button class="btn btn-danger" data-delete="${r.id}">Eliminar</button>
                  </td>
                </tr>
              `
        : `
                <tr data-id="${r.id}" data-prod="${r.producto_id}">
                  <td>${(r.prod_nombre || ('Producto #' + r.producto_id))}</td>
                  <td>${new Date(r.created_at).toLocaleString('es-AR')}</td>
                  <td>${r.user || '—'}</td>
                  <td style="text-align:right">${Number(r.before_stock || 0).toLocaleString('es-AR')}</td>
                  <td style="text-align:right">${Number(r.after_stock || 0).toLocaleString('es-AR')}</td>
                  <td>
                    <button class="btn btn-ghost" data-diff-prod="${r.id}">Ver antes/después</button>
                    <button class="btn" data-open-prod="${r.producto_id}">Abrir producto</button>
                    <button class="btn btn-ghost" data-resolve-prod="${r.id}">Marcar visto</button>
                    <button class="btn btn-danger" data-delete-prod="${r.id}">Eliminar</button>
                  </td>
                </tr>
              `).join('')}
          </tbody>
        </table>
      `;
      document.getElementById('edits-mode-tickets')?.addEventListener('click', async () => { mode = 'tickets'; await renderList(); });
      document.getElementById('edits-mode-products')?.addEventListener('click', async () => { mode = 'products'; await renderList(); });
    } catch (e) { listWrap.innerHTML = `<div class=\"err\">Función no disponible en el servidor actual<\/div>`; }
  }

  function bindModal() {
    if (!modal || modal.dataset._bound) return;
    modal.dataset._bound = '1';
    const backdrop = modal.querySelector('.modal-backdrop');
    const closeBtn = modal.querySelector('[data-close="edits-modal"]');
    backdrop?.addEventListener('click', closeModal);
    closeBtn?.addEventListener('click', closeModal);
    modal.addEventListener('click', async (e) => {
      const diff = e.target.closest('[data-diff]');
      if (diff) {
        const id = Number(diff.dataset.diff || 0);
        try {
          const d = await fetchJSON(`/api/admin/ticket-edits/${id}`);
          const fmt = (n) => `$ ${Number(n || 0).toLocaleString('es-AR')}`;
          const body = document.getElementById('edit-diff-body');
          const wrap = document.getElementById('edit-diff-modal');
          document.getElementById('edit-diff-title').textContent = `Ticket Nº ${d.ticket_num}`;
          if (body) {
            body.innerHTML = `
              <div class="card">
                <h4>Antes</h4>
                <table style="width:100%">
                  <thead><tr><th>Código</th><th>Nombre</th><th style=\"text-align:right\">Cant</th><th style=\"text-align:right\">Precio</th><th style=\"text-align:right\">Subtotal</th></tr></thead>
                  <tbody>
                    ${(d.before?.items || []).map(it => `<tr><td>${it.codigo || ''}</td><td>${it.nombre || ''}</td><td style=\"text-align:right\">${Number(it.cantidad || 0)}</td><td style=\"text-align:right\">${fmt(it.precio)}</td><td style=\"text-align:right\">${fmt(it.subtotal)}</td></tr>`).join('')}
                  </tbody>
                </table>
                <div style="text-align:right; font-weight:700">Total: ${fmt(d.before?.total)}</div>
              </div>
              <div class="card">
                <h4>Después</h4>
                <table style="width:100%">
                  <thead><tr><th>Código</th><th>Nombre</th><th style=\"text-align:right\">Cant</th><th style=\"text-align:right\">Precio</th><th style=\"text-align:right\">Subtotal</th></tr></thead>
                  <tbody>
                    ${(d.after?.items || []).map(it => `<tr><td>${it.codigo || ''}</td><td>${it.nombre || ''}</td><td style=\"text-align:right\">${Number(it.cantidad || 0)}</td><td style=\"text-align:right\">${fmt(it.precio)}</td><td style=\"text-align:right\">${fmt(it.subtotal)}</td></tr>`).join('')}
                  </tbody>
                </table>
                <div style="text-align:right; font-weight:700">Total: ${fmt(d.after?.total)}</div>
              </div>
            `;
          }
          if (wrap) { wrap.classList.remove('hidden'); wrap.style.display = 'flex'; }
        } catch (e) { detail.innerHTML = `<div class="err">${e.message || 'Error cargando detalle'}</div>`; }
        return;
      }
      const diffp = e.target.closest('[data-diff-prod]');
      if (diffp) {
        const id = Number(diffp.dataset.diffProd || 0);
        try {
          const d = await fetchJSON(`/api/admin/product-edits/${id}`);
          const fmtN = (n) => Number(n || 0).toLocaleString('es-AR');
          const body = document.getElementById('edit-diff-body');
          const wrap = document.getElementById('edit-diff-modal');
          document.getElementById('edit-diff-title').textContent = `Producto #${d.producto_id}`;
          if (body) {
            body.innerHTML = `
              <div class="card">
                <h4>Antes</h4>
                <table style="width:100%">
                  <tbody>
                    <tr><td>Nombre</td><td>${d.before?.nombre || ''}</td></tr>
                    <tr><td>Código</td><td>${d.before?.codigo || ''}</td></tr>
                    <tr><td>Precio</td><td>$ ${fmtN(d.before?.precio)}</td></tr>
                    <tr><td>Stock</td><td>${fmtN(d.before?.stock)}</td></tr>
                    <tr><td>Activo</td><td>${d.before?.activo ? 'Sí' : 'No'}</td></tr>
                  </tbody>
                </table>
              </div>
              <div class="card">
                <h4>Después</h4>
                <table style="width:100%">
                  <tbody>
                    <tr><td>Nombre</td><td>${d.after?.nombre || ''}</td></tr>
                    <tr><td>Código</td><td>${d.after?.codigo || ''}</td></tr>
                    <tr><td>Precio</td><td>$ ${fmtN(d.after?.precio)}</td></tr>
                    <tr><td>Stock</td><td>${fmtN(d.after?.stock)}</td></tr>
                    <tr><td>Activo</td><td>${d.after?.activo ? 'Sí' : 'No'}</td></tr>
                  </tbody>
                </table>
              </div>
            `;
          }
          if (wrap) { wrap.classList.remove('hidden'); wrap.style.display = 'flex'; }
        } catch (e) { detail.innerHTML = `<div class="err">${e.message || 'Error cargando detalle'}</div>`; }
        return;
      }
      const open = e.target.closest('[data-open]');
      if (open) {
        const n = Number(open.dataset.open || 0);
        if (n > 0) {
          try { sessionStorage.setItem('pos_open_ticket', String(n)); } catch { }
          try {
            const rowEl = open.closest('tr');
            const aid = Number(rowEl?.dataset?.id || 0);
            if (aid > 0) { sessionStorage.setItem('pos_return_url', `/admin.html?alert=${aid}`); }
          } catch { }
          location.href = '/';
        }
        return;
      }
      const openp = e.target.closest('[data-open-prod]');
      if (openp) {
        const pid = Number(openp.dataset.openProd || 0);
        if (pid > 0) {
          try {
            const p = await fetchJSON(`/api/admin/productos/${pid}`);
            fillForm(p);
            window.scrollTo({ top: 0, behavior: 'smooth' });
          } catch { }
        }
        return;
      }
      const res = e.target.closest('[data-resolve]');
      if (res) {
        const id = Number(res.dataset.resolve || 0);
        try { await fetchJSON(`/api/admin/ticket-edits/${id}/resolve`, { method: 'POST' }); } catch { }
        await renderList();
        await refreshCount();
        return;
      }
      const del = e.target.closest('[data-delete]');
      if (del) {
        const id = Number(del.dataset.delete || 0);
        try { await fetchJSON(`/api/admin/ticket-edits/${id}`, { method: 'DELETE' }); } catch { }
        await renderList(); await refreshCount(); return;
      }
      const resp = e.target.closest('[data-resolve-prod]');
      if (resp) {
        const id = Number(resp.dataset.resolveProd || 0);
        try { await fetchJSON(`/api/admin/product-edits/${id}/resolve`, { method: 'POST' }); } catch { }
        await renderList();
        await refreshCount();
        return;
      }
      const delp = e.target.closest('[data-delete-prod]');
      if (delp) {
        const id = Number(delp.dataset.deleteProd || 0);
        try { await fetchJSON(`/api/admin/product-edits/${id}`, { method: 'DELETE' }); } catch { }
        await renderList(); await refreshCount(); return;
      }
    }, { capture: true });
  }

  // Cerrar modal de detalle
  document.querySelectorAll('[data-close="edit-diff-modal"]').forEach(btn => {
    if (btn._b) return; btn._b = true;
    btn.addEventListener('click', () => { const m = document.getElementById('edit-diff-modal'); if (m) { m.classList.add('hidden'); m.style.display = 'none'; } });
  });

  btn?.addEventListener('click', async () => { openModal(); bindModal(); await renderList(); });

  setInterval(refreshCount, 3000);
  refreshCount();
  (async () => {
    try {
      const params = new URLSearchParams(location.search);
      const aid = Number(params.get('alert') || 0);
      if (aid > 0) {
        await fetchAlerts();
        try { openAlerts(); } catch { }
        const rows = alertsList ? alertsList._rowsCache || [] : [];
        const row = rows.find(r => Number(r.id) === aid);
        if (row) renderBeforeAfter(row);
        try {
          const url = new URL(location.href);
          url.searchParams.delete('alert');
          history.replaceState(null, '', url.toString());
        } catch { }
      }
    } catch (e) { }
  })();
})();

function fillUntilScrollable() {
  const cont = document.querySelector('.table-container');
  if (!cont) return;
}

async function loadCategorias() {
  try {
    const list = await get('/api/admin/categorias');
    const items = Array.isArray(list) ? list.filter(x => typeof x === 'string' && x.trim()) : [];
    const filterSel = document.getElementById('cat-filter');
    if (filterSel) {
      const current = filterSel.value;
      filterSel.innerHTML = '';
      const optAll = document.createElement('option');
      optAll.value = '';
      optAll.textContent = 'Todas las categorías';
      filterSel.appendChild(optAll);
      items.forEach(c => {
        const o = document.createElement('option');
        o.value = c;
        o.textContent = c;
        filterSel.appendChild(o);
      });
      if (current && items.includes(current)) filterSel.value = current;
    }
    if (catSelect) {
      catSelect.innerHTML = '';
      const optNone = document.createElement('option');
      optNone.value = '';
      optNone.textContent = '(Elegir existente)';
      catSelect.appendChild(optNone);
      items.forEach(c => {
        const o = document.createElement('option');
        o.value = c;
        o.textContent = c;
        catSelect.appendChild(o);
      });
    }
    const ofertaCatSel = document.getElementById('oferta-cat-input');
    if (ofertaCatSel && ofertaCatSel.tagName === 'SELECT') {
      ofertaCatSel.innerHTML = '';
      const opt = document.createElement('option');
      opt.value = '';
      opt.textContent = '(Elegir categoría)';
      ofertaCatSel.appendChild(opt);
      items.forEach(c => {
        const o = document.createElement('option');
        o.value = c;
        o.textContent = c;
        ofertaCatSel.appendChild(o);
      });
    }
    const ofertaExceptoCatSel = document.getElementById('oferta-excepto-cat-input');
    if (ofertaExceptoCatSel && ofertaExceptoCatSel.tagName === 'SELECT') {
      ofertaExceptoCatSel.innerHTML = '';
      const opt2 = document.createElement('option');
      opt2.value = '';
      opt2.textContent = '(Elegir categoría)';
      ofertaExceptoCatSel.appendChild(opt2);
      items.forEach(c => {
        const o = document.createElement('option');
        o.value = c;
        o.textContent = c;
        ofertaExceptoCatSel.appendChild(o);
      });
    }
  } catch { }
}

/* =============================
   Búsqueda reactiva en #q
   ============================= */

let searchTimer = null;

$('#q')?.addEventListener('input', () => {
  clearTimeout(searchTimer);
  searchTimer = setTimeout(() => {
    cargarTabla(true);
    fillUntilScrollable();
  }, 250); // espera 250ms para evitar spam
});
$('#q')?.addEventListener('keydown', e => {
  if (e.key === 'Enter') {
    e.preventDefault();
    cargarTabla(true);
    fillUntilScrollable();
  }
});

document.getElementById('cat-filter')?.addEventListener('change', () => {
  cargarTabla(true);
  fillUntilScrollable();
  renderStockAlertCards();
});

// Auto-fill al cambiar filtros/recargar para asegurar scroll infinito
document.getElementById('btn-recargar')?.addEventListener('click', () => setTimeout(fillUntilScrollable, 0));
document.getElementById('q')?.addEventListener('input', () => setTimeout(fillUntilScrollable, 0));
document.getElementById('q')?.addEventListener('keydown', (e) => { if (e.key === 'Enter') setTimeout(fillUntilScrollable, 0); });

document.getElementById('btn-recargar')?.addEventListener('click', async () => {
  try {
    await cargarTabla(true);
    await loadStockAlertData();
    showToast('Listado actualizado');
    fillUntilScrollable();
  } catch { }
});

let _stockAlertModalKind = null;
let stockAlertEscHandler = null;

function openStockAlertModal(kind) {
  const modal = document.getElementById('stock-alert-modal');
  const titleEl = document.getElementById('stock-alert-modal-title');
  const tbody = document.getElementById('stock-alert-modal-list');
  const countEl = document.getElementById('stock-alert-modal-count');
  const deleteBtn = document.getElementById('stock-alert-modal-delete');
  if (!modal || !titleEl || !tbody || !countEl) return;
  _stockAlertModalKind = kind === 'zero' ? 'zero' : 'alert';
  const { alerta, sin } = getStockAlertBuckets();
  const rows = _stockAlertModalKind === 'zero' ? sin : alerta;
  const isZero = _stockAlertModalKind === 'zero';
  titleEl.textContent = isZero ? 'Productos sin stock' : 'Productos en alerta (10 o menos)';
  tbody.innerHTML = '';
  if (!rows.length) {
    const tr = document.createElement('tr');
    const td = document.createElement('td');
    td.colSpan = 4;
    td.textContent = 'Sin productos';
    td.style.textAlign = 'center';
    td.style.opacity = '.75';
    td.style.padding = '10px';
    tr.appendChild(td);
    tbody.appendChild(tr);
    countEl.textContent = '';
  } else {
    const frag = document.createDocumentFragment();
    for (const r of rows) {
      const tr = document.createElement('tr');
      const tdCod = document.createElement('td');
      const tdNom = document.createElement('td');
      const tdCat = document.createElement('td');
      const tdStock = document.createElement('td');
      tdCod.textContent = String(r.codigo || '');
      tdNom.textContent = String(r.nombre || '');
      tdCat.textContent = String(r.categoria || '');
      tdStock.textContent = String(Number(r.stock || 0));
      tdCod.style.textAlign = 'center';
      tdCat.style.textAlign = 'center';
      tdStock.style.textAlign = 'center';
      tr.appendChild(tdCod);
      tr.appendChild(tdNom);
      tr.appendChild(tdCat);
      tr.appendChild(tdStock);
      frag.appendChild(tr);
    }
    tbody.appendChild(frag);
    countEl.textContent = `${rows.length} producto${rows.length === 1 ? '' : 's'}`;
  }
  if (deleteBtn) {
    deleteBtn.style.display = isZero ? '' : 'none';
  }
  modal.classList.remove('hidden');
  modal.classList.add('show');
  modal.setAttribute('aria-hidden', 'false');
  try {
    modal.style.display = 'flex';
    document.documentElement.classList.add('modal-open');
    document.body.classList.add('modal-open');
  } catch { }
  const bd = modal.querySelector('.modal-backdrop');
  if (bd) {
    bd.style.display = 'block';
    bd.style.pointerEvents = 'auto';
    if (!bd._bound) {
      bd._bound = true;
      bd.addEventListener('click', () => closeStockAlertModal());
    }
  }
  try {
    let gbd = document.getElementById('admin-global-backdrop');
    if (!gbd) {
      gbd = document.createElement('div');
      gbd.id = 'admin-global-backdrop';
      document.body.appendChild(gbd);
    }
    gbd.classList.add('show');
  } catch { }
  if (stockAlertEscHandler) {
    try { window.removeEventListener('keydown', stockAlertEscHandler, true); } catch { }
  }
  stockAlertEscHandler = (e) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      closeStockAlertModal();
    }
  };
  try { window.addEventListener('keydown', stockAlertEscHandler, true); } catch { }
}

function closeStockAlertModal() {
  const modal = document.getElementById('stock-alert-modal');
  if (!modal) return;
  try {
    modal.classList.add('hidden');
    modal.classList.remove('show');
    modal.style.display = 'none';
    document.documentElement.classList.remove('modal-open');
    document.body.classList.remove('modal-open');
  } catch { }
  if (stockAlertEscHandler) {
    try { window.removeEventListener('keydown', stockAlertEscHandler, true); } catch { }
    stockAlertEscHandler = null;
  }
  try {
    const anyOpen = document.querySelector(
      '#tools-modal.show, #admin-pass-modal.show, #proveedores-modal.show, #prod-modal.show, #ingreso-modal.show, #pos-realtime-modal.show, #stock-alert-modal.show'
    );
    if (!anyOpen) {
      document.getElementById('admin-global-backdrop')?.classList.remove('show');
    }
  } catch { }
}

try {
  document.addEventListener('DOMContentLoaded', () => {
    const cardAlert = document.getElementById('stock-alert-card');
    const cardZero = document.getElementById('stock-zero-card');
    const closeBtn = document.getElementById('stock-alert-modal-close');
    const cancelBtn = document.getElementById('stock-alert-modal-cancel');
    const deleteBtn = document.getElementById('stock-alert-modal-delete');
    const modal = document.getElementById('stock-alert-modal');
    if (cardAlert && !cardAlert._wired) {
      cardAlert._wired = true;
      cardAlert.setAttribute('role', 'button');
      cardAlert.setAttribute('tabindex', '0');
      cardAlert.addEventListener('click', () => openStockAlertModal('alert'));
      cardAlert.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openStockAlertModal('alert'); } });
    }
    if (cardZero && !cardZero._wired) {
      cardZero._wired = true;
      cardZero.setAttribute('role', 'button');
      cardZero.setAttribute('tabindex', '0');
      cardZero.addEventListener('click', () => openStockAlertModal('zero'));
      cardZero.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openStockAlertModal('zero'); } });
    }
    if (closeBtn && !closeBtn._wired) {
      closeBtn._wired = true;
      closeBtn.addEventListener('click', closeStockAlertModal);
    }
    if (cancelBtn && !cancelBtn._wired) {
      cancelBtn._wired = true;
      cancelBtn.addEventListener('click', closeStockAlertModal);
    }
    if (deleteBtn && !deleteBtn._wired) {
      deleteBtn._wired = true;
      deleteBtn.addEventListener('click', async () => {
        if (_stockAlertModalKind !== 'zero') return;
        const { sin } = getStockAlertBuckets();
        if (!sin.length) {
          showToast('No hay productos sin stock.');
          return;
        }
        const ok = await confirmOverlay('¿Eliminar todos los productos sin stock?');
        if (!ok) return;
        try {
          for (const r of sin) {
            try {
              await del(`/api/admin/productos/${r.id}`);
            } catch { }
          }
          await cargarTabla(true);
          await loadStockAlertData();
          closeStockAlertModal();
          showToast('Productos sin stock eliminados');
        } catch {
          showToast('No se pudieron eliminar todos los productos.');
        }
      });
    }
    if (modal && !modal._clickOutsideBound) {
      modal._clickOutsideBound = true;
      modal.addEventListener('click', (e) => {
        const t = e.target;
        if (!t) return;
        const card = modal.querySelector('.modal-card');
        if (card && !card.contains(t)) closeStockAlertModal();
      });
    }
  });
} catch { }

(function setupAutoCleanModal() {
  const btn = document.getElementById('btn-auto-clean');
  const modal = document.getElementById('auto-clean-modal');
  const closeBtn = document.getElementById('auto-clean-close');
  const cancelBtn = document.getElementById('auto-clean-cancel');
  const runBtn = document.getElementById('auto-clean-run');
  const inpAge = document.getElementById('auto-clean-age');
  const prev = document.getElementById('auto-clean-preview');
  const last = document.getElementById('auto-clean-last-run');
  const listBody = document.getElementById('auto-clean-list');
  const countEl = document.getElementById('auto-clean-count');

  if (!btn || !modal || !inpAge || !prev || !last || !listBody || !countEl || !runBtn) return;

  let readyToConfirm = false;
  let lastPreview = null;

  const updatePreviewText = (age) => {
    const n = Math.max(1, Number(age || 30) || 30);
    prev.textContent = `Se eliminarán los productos sin ventas en los últimos ${n} días.`;
  };

  const resetState = () => {
    readyToConfirm = false;
    lastPreview = null;
    listBody.innerHTML = '';
    countEl.textContent = '';
    const age = Math.max(1, Number(inpAge.value || 30) || 30);
    inpAge.value = String(age);
    updatePreviewText(age);
  };

  const open = async () => {
    try {
      const cfg = await get('/api/admin/productos/auto-clean-config');
      const age = Number(cfg?.inactive_days || 30) || 30;
      const lastRun = cfg?.last_run || null;
      inpAge.value = String(age);
      updatePreviewText(age);
      if (lastRun) {
        last.textContent = `Última limpieza: ${lastRun}`;
      } else {
        last.textContent = `Última limpieza: nunca`;
      }
    } catch {
      inpAge.value = '30';
      updatePreviewText(30);
      last.textContent = '';
    }
    resetState();
    modal.classList.remove('hidden');
    modal.classList.add('show');
    modal.setAttribute('aria-hidden', 'false');
  };

  const close = () => {
    modal.classList.add('hidden');
    modal.classList.remove('show');
    modal.setAttribute('aria-hidden', 'true');
  };

  btn.addEventListener('click', (e) => {
    e.preventDefault();
    open();
  });
  closeBtn?.addEventListener('click', (e) => { e.preventDefault(); close(); });
  cancelBtn?.addEventListener('click', (e) => { e.preventDefault(); close(); });
  modal.querySelector('.modal-backdrop')?.addEventListener('click', () => close());

  inpAge.addEventListener('input', () => {
    readyToConfirm = false;
    lastPreview = null;
    listBody.innerHTML = '';
    countEl.textContent = '';
    const age = Math.max(1, Number(inpAge.value || 30) || 30);
    if (String(age) !== String(inpAge.value)) inpAge.value = String(age);
    updatePreviewText(age);
  });

  const fetchPreview = async () => {
    const age = Math.max(1, Number(inpAge.value || 30) || 30);
    inpAge.value = String(age);
    updatePreviewText(age);
    try {
      const out = await post('/api/admin/productos/auto-clean-preview', { inactive_days: age });
      const items = Array.isArray(out?.items) ? out.items : [];
      listBody.innerHTML = '';
      if (!items.length) {
        countEl.textContent = 'No hay productos para limpiar con este período.';
      } else {
        const frag = document.createDocumentFragment();
        for (const it of items) {
          const tr = document.createElement('tr');
          const tdCode = document.createElement('td');
          const tdName = document.createElement('td');
          tdCode.textContent = it.codigo || '';
          tdName.textContent = it.nombre || '';
          tr.appendChild(tdCode);
          tr.appendChild(tdName);
          frag.appendChild(tr);
        }
        listBody.appendChild(frag);
        countEl.textContent = `${items.length} producto${items.length === 1 ? '' : 's'} sin ventas en los últimos ${age} días.`;
      }
      lastPreview = { age, items };
      readyToConfirm = true;
      showToast('Revisá la lista y volvé a presionar LIMPIAR PRODUCTOS para confirmar');
    } catch {
      listBody.innerHTML = '';
      countEl.textContent = 'No se pudo obtener la lista de productos.';
      readyToConfirm = false;
      lastPreview = null;
    }
  };

  runBtn.addEventListener('click', async (e) => {
    e.preventDefault();
    const age = Math.max(1, Number(inpAge.value || 30) || 30);
    inpAge.value = String(age);
    updatePreviewText(age);
    if (!readyToConfirm || !lastPreview || lastPreview.age !== age) {
      await fetchPreview();
      return;
    }
    const items = Array.isArray(lastPreview.items) ? lastPreview.items : [];
    if (!items.length) {
      showToast('No hay productos para limpiar con este período');
      return;
    }
    const msg = `Se desactivarán ${items.length} producto${items.length === 1 ? '' : 's'} sin ventas en los últimos ${age} días. ¿Continuar?`;
    if (!window.confirm(msg)) return;
    try {
      const out = await post('/api/admin/productos/auto-clean-run', { inactive_days: age });
      if (out?.ok && out?.ran && out?.affected > 0) {
        showToast(`Limpieza ejecutada: ${out.affected} producto${out.affected === 1 ? '' : 's'} desactivado${out.affected === 1 ? '' : 's'}.`);
      } else {
        showToast('No había productos para limpiar.');
      }
      close();
      try {
        await cargarTabla(true);
        fillUntilScrollable();
      } catch { }
    } catch {
      showToast('No se pudo ejecutar la limpieza');
    }
  });
})();
/* Ingresar por código */
const codeModal = $('#code-modal');
const codeInput = $('#code-input');
$('#code-cancel')?.addEventListener('click', () => { codeModal.classList.add('hidden'); unfreezeUI(); });
$('#code-accept')?.addEventListener('click', () => { const v = codeInput.value; codeModal.classList.add('hidden'); handleCodeFlow(v); unfreezeUI(); });
codeInput?.addEventListener('keydown', e => {
  if (e.key === 'Enter') { e.preventDefault(); const v = codeInput.value; codeModal.classList.add('hidden'); handleCodeFlow(v); unfreezeUI(); }
  if (e.key === 'Escape') { e.preventDefault(); codeModal.classList.add('hidden'); unfreezeUI(); }
});

async function handleCodeFlow(raw) {
  const code = String(raw || '').trim(); if (!code) return;
  try {
    const rows = await get(`/api/admin/productos?q=${encodeURIComponent(code)}&inactivos=1`);
    const exact = (rows || []).find(p => String(p.codigo || '').toLowerCase() === code.toLowerCase());
    if (exact) { fillForm(exact); setDiag({ health: true, msg: 'Código encontrado' }); }
    else { resetForm(); $('#prod-codigo').value = code; $('#prod-nombre').focus(); setDiag({ health: true, msg: 'Código nuevo: completá datos' }); }
  } catch { setDiag({ health: false, msg: 'Error buscando código' }); }
  finally { unfreezeUI(); }
}

/* Guardar producto */
async function saveProduct() {
  const idValue = $('#prod-id').value;
  const id = (idValue && !isNaN(idValue)) ? Number(idValue) : null;
  const pres = (document.getElementById('prod-presentacion')?.value || 'UNIDAD');
  const packUnits = numVal(document.getElementById('prod-pack-units')?.value) || 1;

  let stockValue = numVal($('#prod-stock').value) || 0;
  // Multiplicar stock solo si es un producto nuevo y es PAQUETE
  if (!id && pres === 'PAQUETE' && packUnits > 1) {
    stockValue = stockValue * packUnits;
  }

  const body = {
    codigo: ($('#prod-codigo').value || '').trim() || null,
    nombre: ($('#prod-nombre').value || '').trim(),
    precio: numVal($('#prod-precio').value),
    precio_compra: numVal(document.getElementById('prod-costo')?.value),
    margen_pct: numVal(document.getElementById('prod-margen')?.value),
    presentacion: pres,
    pack_units: packUnits,
    pack_cost: numVal(document.getElementById('prod-pack-cost')?.value) || 0,
    stock: stockValue,
    activo: 1,
    codigos: getAltCodesFromDOM()
  };
  if (!body.nombre || !(body.precio > 0)) throw new Error('VALIDACION');
  let saved;
  if (id) {
    await put(`/api/admin/productos/${id}`, body);
    saved = await get(`/api/admin/productos/${id}`);
  } else {
    const r = await post('/api/admin/productos', body);
    saved = await get(`/api/admin/productos/${r.id}`);
  }
  fillForm(saved);
  await cargarTabla(true);
  try { fillUntilScrollable(); } catch { }
  showToast('Guardado con éxito');
  console.log('✅ Guardado con éxito.');
  markClean();
  return saved;
}

$('#form-prod')?.addEventListener('submit', async (e) => {
  e.preventDefault();
  try { await saveProduct(); } catch (err) {
    try {
      const msg = String(err?.message || '').trim();
      let details = '';
      try {
        const j = JSON.parse(msg);
        if (j && j.error === 'CODIGO_ALTERNATIVO_EN_USO') {
          const list = (j.conflicts || []).map(x => `${x.codigo} (producto #${x.producto_id})`).join('\n');
          details = `Los siguientes códigos ya están asignados:\n${list}`;
        } else if (j && j.error === 'CODIGO_EN_USO') {
          details = `El código principal ya está asignado a otro producto.\n\n` +
            `No podés usar el mismo código en dos productos distintos.`;
        }
      } catch { }
      if (details) { showErrorModal(details); }
      else if (msg === 'VALIDACION') { showErrorModal('Nombre y precio (>0) son obligatorios.'); }
      else { showErrorModal('No se pudo guardar'); }
    } catch { alert('No se pudo guardar.'); }
  }
});


/* Ajuste de stock */
$('#btn-ajustar')?.addEventListener('click', async e => {
  e.preventDefault();
  if (!seleccionado?.id) return alert('Elegí un producto (Editar).');
  const d = String($('#stk-delta').value || '').trim();
  const s = String($('#stk-set').value || '').trim();
  const body = { producto_id: seleccionado.id };
  if (s) body.set = numVal(s);
  else if (d) body.delta = numVal(d);
  else return alert('Ingresá Delta o Set.');
  try {
    const upd = await post('/api/admin/inventario/ajuste', body);
    fillForm(upd);
    await cargarTabla(true);
    try { fillUntilScrollable(); } catch { }
  } catch {
    alert('No se pudo ajustar stock.');
  } finally {
    unfreezeUI();
  }
});
// ============ INGRESO DE PRODUCTO (modal) ============

const ingresoModal = $('#ingreso-modal');
const ingresoCodigo = $('#ingreso-codigo');
const ingresoNombre = $('#ingreso-nombre');
const ingresoPrecio = $('#ingreso-precio');
const ingresoCosto = $('#ingreso-costo');
const ingresoMargen = $('#ingreso-margen');
const ingresoStock = $('#ingreso-stock');

// abrir modal al clic del botón real #btn-ingresar
$('#btn-ingresar')?.addEventListener('click', () => {
  if (!ingresoModal) return;
  ingresoModal.classList.remove('hidden');
  ingresoModal.classList.add('show');
  ingresoModal.setAttribute('aria-hidden', 'false');
  try { ingresoModal.style.display = 'flex'; document.documentElement.classList.add('modal-open'); document.body.classList.add('modal-open'); } catch { }
  const bd = ingresoModal.querySelector('.modal-backdrop');
  try {
    const inputsOrder = [
      ingresoCodigo, ingresoNombre, ingresoCosto, ingresoMargen, ingresoPrecio, ingresoStock
    ].filter(Boolean);
    const focusNext = (current) => {
      const idx = inputsOrder.indexOf(current);
      if (idx >= 0) {
        const next = inputsOrder[idx + 1] || document.getElementById('ingreso-ok');
        if (next && typeof next.focus === 'function') { next.focus(); if (next.select) try { next.select(); } catch { } }
      }
    };
    ingresoModal.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        const target = e.target;
        if (inputsOrder.includes(target)) {
          e.preventDefault();
          focusNext(target);
        }
      }
    }, true);
  } catch { }
  if (bd) { try { bd.style.display = 'block'; bd.style.pointerEvents = 'auto'; } catch { } }
  try {
    let gbd = document.getElementById('admin-global-backdrop');
    if (!gbd) { gbd = document.createElement('div'); gbd.id = 'admin-global-backdrop'; document.body.appendChild(gbd); }
    gbd.classList.add('show');
  } catch { }
  try { ingresoCodigo?.focus(); } catch { }
  try {
    if (ingresoCosto) ingresoCosto.value = '';
    if (ingresoMargen) ingresoMargen.value = '';
    if (ingresoPrecio) ingresoPrecio.value = '';
  } catch { }
  const onEsc = (e) => { if (e.key === 'Escape') { e.preventDefault(); try { ingresoModal.classList.add('hidden'); ingresoModal.classList.remove('show'); ingresoModal.setAttribute('aria-hidden', 'true'); ingresoModal.style.display = 'none'; document.documentElement.classList.remove('modal-open'); document.body.classList.remove('modal-open'); } catch { } try { document.getElementById('admin-global-backdrop')?.classList.remove('show'); } catch { } window.removeEventListener('keydown', onEsc, true); } };
  window.addEventListener('keydown', onEsc, true);
  ingresoModal?.querySelector('.modal-backdrop')?.addEventListener('click', () => {
    try { ingresoModal.classList.add('hidden'); ingresoModal.classList.remove('show'); ingresoModal.setAttribute('aria-hidden', 'true'); ingresoModal.style.display = 'none'; document.documentElement.classList.remove('modal-open'); document.body.classList.remove('modal-open'); const bd = ingresoModal.querySelector('.modal-backdrop'); if (bd) { bd.style.display = 'none'; bd.style.pointerEvents = 'none'; } } catch { }
    try { document.getElementById('admin-global-backdrop')?.classList.remove('show'); } catch { }
  });
});

const comboModal = $('#combo-modal');
let comboItems = [];
let compChosenProduct = null;
async function abrirEdicionCombo(id) {
  try {
    const r = await get(`/api/admin/combos/${id}`);
    if (!r || !r.ok || !r.combo) { showToast('No se pudo cargar combo'); return; }
    const c = r.combo;
    const items = Array.isArray(r.items) ? r.items : [];
    comboItems = items.map(it => ({
      id: Number(it.id),
      codigo: it.codigo || '',
      nombre: it.nombre || '',
      cantidad: Number(it.cantidad || 1)
    })).filter(x => x.id > 0);
    const t = document.getElementById('combo-title');
    if (t) t.textContent = `Editar combo #${c.id}`;
    const fc = document.getElementById('combo-codigo');
    if (fc) fc.value = c.codigo || '';
    const fn = document.getElementById('combo-nombre');
    if (fn) fn.value = c.nombre || '';
    const fp = document.getElementById('combo-precio');
    if (fp) fp.value = String(Number(c.precio || 0));
    renderCompList();
    abrirComboModal();
  } catch {
    showToast('Error al cargar combo');
  }
}
function abrirComboModal() {
  if (!comboModal) return;
  comboModal.classList.remove('hidden');
  comboModal.classList.add('show');
  comboModal.setAttribute('aria-hidden', 'false');
  try { comboModal.style.display = 'flex'; document.documentElement.classList.add('modal-open'); document.body.classList.add('modal-open'); } catch { }
  const bd = comboModal.querySelector('.modal-backdrop');
  if (bd) { try { bd.style.display = 'block'; bd.style.pointerEvents = 'auto'; } catch { } }
  try {
    let gbd = document.getElementById('admin-global-backdrop');
    if (!gbd) { gbd = document.createElement('div'); gbd.id = 'admin-global-backdrop'; document.body.appendChild(gbd); }
    gbd.classList.add('show');
  } catch { }
  try { document.getElementById('comp-code')?.focus(); document.getElementById('comp-code')?.select?.(); } catch { }
  const onEsc = (e) => { if (e.key === 'Escape') { e.preventDefault(); closeCombo(); window.removeEventListener('keydown', onEsc, true); } };
  window.addEventListener('keydown', onEsc, true);
  comboModal?.querySelector('.modal-backdrop')?.addEventListener('click', () => { closeCombo(); });
}
$('#btn-combo')?.addEventListener('click', () => {
  if (!comboModal) return;
  comboItems = [];
  const t = document.getElementById('combo-title');
  if (t) t.textContent = 'Agregar combo';
  { const el = $('#combo-codigo'); if (el) el.value = ''; }
  { const el = $('#combo-nombre'); if (el) el.value = ''; }
  { const el = $('#combo-precio'); if (el) el.value = ''; }
  renderCompList();
  abrirComboModal();
});
const ofertasModal = document.getElementById('ofertas-modal');
const ofertasListTbody = document.getElementById('ofertas-list');
let ofertasCache = [];
let ofertaSeleccionadaId = null;

async function cargarOfertasAdmin() {
  try {
    const rows = await get('/api/admin/ofertas');
    ofertasCache = Array.isArray(rows) ? rows : [];
    renderOfertasLista();
    renderOfertasStatsFromCache();
  } catch {
    showToast('No se pudieron cargar las ofertas');
  }
}

function renderOfertasLista() {
  if (!ofertasListTbody) return;
  if (!ofertasCache.length) {
    ofertasListTbody.innerHTML = `<tr><td colspan="2" style="padding:8px;text-align:center;opacity:.7;">Sin ofertas</td></tr>`;
    return;
  }
  ofertasListTbody.innerHTML = ofertasCache.map(o => `
    <tr data-oferta-id="${o.id}">
      <td>${o.nombre || '(sin nombre)'}</td>
      <td style="text-align:right;">${o.estado || ''}</td>
    </tr>
  `).join('');
  ofertasListTbody.querySelectorAll('tr[data-oferta-id]').forEach(tr => {
    tr.addEventListener('click', () => {
      const id = Number(tr.getAttribute('data-oferta-id') || 0);
      if (!id) return;
      seleccionarOferta(id);
    });
  });
}

/* SWITCH VISTA Nuevo (Inputs Radio) */
const radios = document.querySelectorAll('input[name="admin-view"]');
radios.forEach(radio => {
  radio.addEventListener('change', (e) => {
    if (!e.target.checked) return;

    const isStats = (e.target.id === 'tab-stats');
    const newState = isStats ? 'stats' : 'products';

    // Visibilidad vistas
    const vProd = document.getElementById('view-products');
    const vStats = document.getElementById('view-stats');
    if (vProd) vProd.style.display = isStats ? 'none' : 'flex';
    if (vStats) vStats.style.display = isStats ? 'block' : 'none';

    // Toolbars
    const tbProd = document.getElementById('actions-products');
    const tbStats = document.getElementById('actions-stats');
    if (tbProd) {
      if (isStats) { tbProd.classList.add('hidden'); tbProd.style.display = 'none'; }
      else { tbProd.classList.remove('hidden'); tbProd.style.display = 'flex'; }
    }
    if (tbStats) {
      if (isStats) { tbStats.classList.remove('hidden'); tbStats.style.display = 'flex'; }
      else { tbStats.classList.add('hidden'); tbStats.style.display = 'none'; }
    }

    // Diag bar adjust
    try {
      const diag = document.getElementById('diag');
      if (diag) {
        diag.style.display = isStats ? 'none' : 'flex'; // Opcional: ocultar diag en stats
      }
    } catch { }

    if (isStats) {
      if (typeof window.refreshStatsUI === 'function') {
        window.refreshStatsUI();
      } else if (typeof window.loadStats === 'function') {
        window.loadStats();
      }
    }
  });
});

// Init state based on checked radio
const checked = document.querySelector('input[name="admin-view"]:checked');
if (checked) {
  checked.dispatchEvent(new Event('change'));
}

function fillOfertaForm(oferta) {
  const nombre = document.getElementById('oferta-nombre');
  const tipo = document.getElementById('oferta-tipo');
  const valor = document.getElementById('oferta-valor');
  const inicio = document.getElementById('oferta-inicio');
  const fin = document.getElementById('oferta-fin');
  const limitStock = document.getElementById('oferta-limit-stock');
  const modeFecha = document.getElementById('oferta-mode-fecha');
  const modeStock = document.getElementById('oferta-mode-stock');
  const stockWrap = document.getElementById('oferta-stock-wrap');
  const prodsWrap = document.getElementById('oferta-prods');
  const catsWrap = document.getElementById('oferta-cats');
  const summary = document.getElementById('oferta-summary');
  const stats = document.getElementById('oferta-stats');
  const exceptoWrap = document.getElementById('oferta-excepto-cats');
  const activoEl = document.getElementById('oferta-activo');
  const preview = document.getElementById('oferta-valor-preview');
  if (!oferta) {
    ofertaSeleccionadaId = null;
    if (nombre) nombre.value = '';
    if (tipo) tipo.value = 'PORCENTAJE';
    if (valor) valor.value = '';
    if (inicio) inicio.value = '';
    if (fin) fin.value = '';
    if (limitStock) limitStock.value = '';
    if (modeFecha) modeFecha.checked = true;
    if (modeStock) modeStock.checked = false;
    if (stockWrap) stockWrap.style.opacity = '0.45';
    if (prodsWrap) prodsWrap.innerHTML = '';
    if (catsWrap) catsWrap.innerHTML = '';
    if (exceptoWrap) exceptoWrap.innerHTML = '';
    if (summary) summary.textContent = '';
    if (stats) stats.textContent = '';
    if (activoEl) activoEl.checked = true;
    if (preview) preview.textContent = '';
    if (ofertaMediosTodos) ofertaMediosTodos.checked = true;
    if (ofertaMediosEfectivo) ofertaMediosEfectivo.checked = false;
    if (ofertaMediosDebito) ofertaMediosDebito.checked = false;
    if (ofertaMediosQR) ofertaMediosQR.checked = false;
    syncOfertaModeUI();
    return;
  }
  ofertaSeleccionadaId = oferta.id;
  if (nombre) nombre.value = oferta.nombre || '';
  if (tipo) tipo.value = oferta.descuento_tipo || 'PORCENTAJE';
  if (valor) valor.value = oferta.descuento_valor != null ? String(oferta.descuento_valor) : '';
  const hasFecha = oferta.fecha_inicio || oferta.fecha_fin;
  const hasStock = oferta.limite_stock != null && oferta.limite_stock !== undefined;
  if (modeFecha && modeStock) {
    if (hasStock && !hasFecha) {
      modeStock.checked = true;
      modeFecha.checked = false;
    } else {
      modeFecha.checked = true;
      modeStock.checked = false;
    }
  }
  if (inicio) inicio.value = oferta.fecha_inicio ? String(oferta.fecha_inicio).split('T')[0].split(' ')[0] : '';
  if (fin) fin.value = oferta.fecha_fin ? String(oferta.fecha_fin).split('T')[0].split(' ')[0] : '';
  if (limitStock) limitStock.value = hasStock ? String(oferta.limite_stock) : '';
  if (stockWrap) {
    stockWrap.style.opacity = modeStock && modeStock.checked ? '1' : '0.45';
  }
  if (prodsWrap) {
    prodsWrap.innerHTML = '';
    const prods = Array.isArray(oferta.productos) ? oferta.productos : [];
    prods.forEach(id => {
      const n = Number(id);
      if (n > 0) addOfertaProdChipFromId(n);
    });
  }
  if (catsWrap) {
    const cats = Array.isArray(oferta.categorias) ? oferta.categorias : [];
    catsWrap.innerHTML = cats.map(c => `<span class="chip" data-cat="${c}">${c}</span>`).join('');
  }
  if (exceptoWrap) {
    const exc = Array.isArray(oferta.excepto_categorias) ? oferta.excepto_categorias : [];
    exceptoWrap.innerHTML = exc.map(c => `<span class="chip" data-excepto-cat="${c}">${c}</span>`).join('');
  }
  if (summary) {
    updateOfertaSummary();
  }
  if (stats) {
    const stockLim = oferta.limite_stock != null ? oferta.limite_stock : null;
    const vendido = oferta.stock_vendido != null ? oferta.stock_vendido : 0;
    let txt = `Estado: ${oferta.estado || ''}`;
    if (stockLim && stockLim > 0) {
      const rest = Math.max(0, stockLim - vendido);
      txt += ` · Vendidas: ${vendido} · Restantes: ${rest}`;
    } else {
      txt += ` · Vendidas: ${vendido}`;
    }
    stats.textContent = txt;
  }
  if (activoEl) activoEl.checked = !!oferta.activo;
  if (preview) updateOfertaValorPreview();
  const medios = Array.isArray(oferta.medios_pago) ? oferta.medios_pago.map(m => String(m || '').trim().toUpperCase()).filter(Boolean) : [];
  if (ofertaMediosTodos || ofertaMediosEfectivo || ofertaMediosDebito || ofertaMediosQR) {
    if (!medios.length) {
      if (ofertaMediosTodos) ofertaMediosTodos.checked = true;
      if (ofertaMediosEfectivo) ofertaMediosEfectivo.checked = false;
      if (ofertaMediosDebito) ofertaMediosDebito.checked = false;
      if (ofertaMediosQR) ofertaMediosQR.checked = false;
    } else {
      if (ofertaMediosTodos) ofertaMediosTodos.checked = false;
      if (ofertaMediosEfectivo) ofertaMediosEfectivo.checked = medios.includes('EFECTIVO');
      if (ofertaMediosDebito) ofertaMediosDebito.checked = medios.includes('DEBITO');
      if (ofertaMediosQR) ofertaMediosQR.checked = medios.includes('QR');
    }
  }
  syncOfertaModeUI();
}

function updateOfertaSummary() {
  const summary = document.getElementById('oferta-summary');
  if (!summary) return;
  const prodsWrap = document.getElementById('oferta-prods');
  const catsWrap = document.getElementById('oferta-cats');
  const excWrap = document.getElementById('oferta-excepto-cats');
  const prodsCnt = prodsWrap ? prodsWrap.querySelectorAll('[data-prod-id]').length : 0;
  const catsCnt = catsWrap ? catsWrap.querySelectorAll('[data-cat]').length : 0;
  const excCnt = excWrap ? excWrap.querySelectorAll('[data-excepto-cat]').length : 0;
  const mode = document.querySelector('input[name="oferta-mode"]:checked')?.value || 'fecha';
  const inicioRaw = document.getElementById('oferta-inicio')?.value || '';
  const finRaw = document.getElementById('oferta-fin')?.value || '';
  const limitStockRaw = document.getElementById('oferta-limit-stock')?.value || '';
  const activoEl = document.getElementById('oferta-activo');
  const activo = activoEl ? !!activoEl.checked : true;
  const baseParts = [];
  let scopeTxt = `Aplica a ${prodsCnt} productos y ${catsCnt} categorías`;
  if (excCnt > 0) scopeTxt += `, excluye ${excCnt} categorías`;
  baseParts.push(scopeTxt);
  let vigTxt = '';
  if (mode === 'stock') {
    const lim = limitStockRaw ? Number(limitStockRaw) : null;
    if (lim && lim > 0) {
      vigTxt = `Vigencia hasta agotar ${lim} unidades`;
    } else {
      vigTxt = 'Vigencia hasta agotar stock';
    }
  } else {
    const inicio = inicioRaw.trim();
    const fin = finRaw.trim();
    if (inicio && fin) {
      vigTxt = `Vigencia desde ${inicio} hasta ${fin}`;
    } else if (inicio) {
      vigTxt = `Vigencia desde ${inicio}`;
    } else if (fin) {
      vigTxt = `Vigencia hasta ${fin}`;
    } else {
      vigTxt = 'Vigencia sin fechas definidas';
    }
  }
  if (vigTxt) baseParts.push(vigTxt);
  if (!activo) baseParts.push('Oferta desactivada');
  const todosEl = document.getElementById('oferta-medios-todos');
  const effEl = document.getElementById('oferta-medios-efectivo');
  const debEl = document.getElementById('oferta-medios-debito');
  const qrEl = document.getElementById('oferta-medios-qr');
  const mediosSel = [];
  if (effEl && effEl.checked) mediosSel.push('Efectivo');
  if (debEl && debEl.checked) mediosSel.push('Clover');
  if (qrEl && qrEl.checked) mediosSel.push('MercadoPago');
  let mediosTxt = '';
  if (todosEl && todosEl.checked) {
    mediosTxt = 'Aplica a todos los medios de pago';
  } else if (mediosSel.length) {
    if (mediosSel.length === 1) {
      mediosTxt = `Solo con ${mediosSel[0]}`;
    } else if (mediosSel.length === 2) {
      mediosTxt = `Solo con ${mediosSel[0]} o ${mediosSel[1]}`;
    } else {
      const head = mediosSel.slice(0, -1).join(', ');
      const last = mediosSel[mediosSel.length - 1];
      mediosTxt = `Solo con ${head} o ${last}`;
    }
  } else if (!todosEl) {
    mediosTxt = 'Aplica a todos los medios de pago';
  }
  if (mediosTxt) baseParts.push(mediosTxt);
  summary.textContent = baseParts.filter(Boolean).join('. ') + '.';
}

function updateOfertaValorPreview() {
  const tipoEl = document.getElementById('oferta-tipo');
  const valorEl = document.getElementById('oferta-valor');
  const preview = document.getElementById('oferta-valor-preview');
  if (!tipoEl || !valorEl || !preview) {
    actualizarPreciosChipsOferta();
    return;
  }
  const tipo = String(tipoEl.value || '').toUpperCase() || 'PORCENTAJE';
  const raw = String(valorEl.value || '').trim();
  if (!raw) {
    preview.textContent = '';
    actualizarPreciosChipsOferta();
    return;
  }
  const val = Number(raw);
  if (!(val > 0)) {
    preview.textContent = '';
    actualizarPreciosChipsOferta();
    return;
  }
  const base = 1000;
  let final = base;
  if (tipo === 'PORCENTAJE') {
    final = base - (base * (val / 100));
  } else if (tipo === 'PRECIO_FIJO') {
    final = base - val;
  } else if (tipo === 'NUEVO_PRECIO') {
    final = val;
  }
  if (!(final >= 0) || !Number.isFinite(final)) {
    preview.textContent = '';
    actualizarPreciosChipsOferta();
    return;
  }
  let baseTxt = '$ ' + String(base);
  let finalTxt = '$ ' + String(final);
  try {
    baseTxt = base.toLocaleString('es-AR', { style: 'currency', currency: 'ARS', maximumFractionDigits: 2 });
    finalTxt = final.toLocaleString('es-AR', { style: 'currency', currency: 'ARS', maximumFractionDigits: 2 });
  } catch { }
  preview.textContent = `Ejemplo sobre ${baseTxt}: precio final ${finalTxt}`;
  actualizarPreciosChipsOferta();
}

function formatARS(n) {
  const v = Number(n || 0);
  if (!(v >= 0)) return '';
  try {
    return v.toLocaleString('es-AR', { style: 'currency', currency: 'ARS', maximumFractionDigits: 2 });
  } catch { }
  return '$ ' + String(v);
}

function actualizarPreciosChipsOferta() {
  const prodsWrap = document.getElementById('oferta-prods');
  const tipoEl = document.getElementById('oferta-tipo');
  const valorEl = document.getElementById('oferta-valor');
  if (!prodsWrap || !tipoEl || !valorEl) return;
  const tipo = String(tipoEl.value || '').toUpperCase() || 'PORCENTAJE';
  const val = Number(valorEl.value || 0);
  prodsWrap.querySelectorAll('[data-prod-id]').forEach(el => {
    const nombre = String(el.getAttribute('data-nombre') || '').trim();
    const base = Number(el.getAttribute('data-base-price') || 0);
    if (!(base > 0)) {
      el.textContent = nombre || '';
      return;
    }
    let final = base;
    if (tipo === 'PORCENTAJE' && val > 0) {
      final = base - (base * (val / 100));
    } else if (tipo === 'PRECIO_FIJO' && val > 0) {
      final = base - val;
    } else if (tipo === 'NUEVO_PRECIO' && val > 0) {
      final = val;
    }
    if (!(final >= 0) || !Number.isFinite(final)) {
      const baseTxt = formatARS(base);
      el.textContent = `${nombre} (${baseTxt})`;
      return;
    }
    const baseTxt = formatARS(base);
    const finalTxt = formatARS(final);
    el.textContent = `${nombre} (${baseTxt} → ${finalTxt})`;
  });
}

function seleccionarOferta(id) {
  const of = ofertasCache.find(o => Number(o.id) === Number(id));
  fillOfertaForm(of || null);
  showOfertasFormPanel();
}

$('#btn-ofertas')?.addEventListener('click', () => {
  if (!ofertasModal) return;
  ofertasModal.classList.remove('hidden');
  ofertasModal.classList.add('show');
  ofertasModal.setAttribute('aria-hidden', 'false');
  try { ofertasModal.style.display = 'flex'; document.documentElement.classList.add('modal-open'); document.body.classList.add('modal-open'); } catch { }
  const bd = ofertasModal.querySelector('.modal-backdrop');
  if (bd) { try { bd.style.display = 'block'; bd.style.pointerEvents = 'auto'; } catch { } }
  try {
    let gbd = document.getElementById('admin-global-backdrop');
    if (!gbd) { gbd = document.createElement('div'); gbd.id = 'admin-global-backdrop'; document.body.appendChild(gbd); }
    gbd.classList.add('show');
  } catch { }
  try { cargarOfertasAdmin(); } catch { }
});
$('#combo-close')?.addEventListener('click', () => { closeCombo(); });
$('#combo-cancel')?.addEventListener('click', () => { closeCombo(); });
function closeCombo() {
  if (!comboModal) return;
  comboModal.classList.add('hidden');
  comboModal.classList.remove('show');
  comboModal.setAttribute('aria-hidden', 'true');
  try { comboModal.style.display = 'none'; document.documentElement.classList.remove('modal-open'); document.body.classList.remove('modal-open'); } catch { }
  try { document.getElementById('admin-global-backdrop')?.classList.remove('show'); } catch { }
}
const comboPickerModal = document.getElementById('combo-picker-modal');
const comboPickerSearch = document.getElementById('combo-picker-search');
const comboPickerTbody = document.getElementById('combo-picker-tbody');
let comboPickerTimer = 0;
let comboPickerItems = [];
let comboPickerContext = 'combo';
let comboPickerIndex = -1;
function openComboPicker(context, prefillQuery) {
  comboPickerContext = context || 'combo';
  if (!comboPickerModal) return;
  let overlay = document.getElementById('combo-picker-overlay');
  if (!overlay) {
    overlay = document.createElement('div');
    overlay.id = 'combo-picker-overlay';
    overlay.className = 'confirm-overlay';
    overlay.style.position = 'fixed';
    overlay.style.inset = '0';
    overlay.style.background = 'rgba(0,0,0,.65)';
    overlay.style.display = 'flex';
    overlay.style.alignItems = 'center';
    overlay.style.justifyContent = 'center';
    overlay.style.zIndex = '2147483647';
    overlay.style.pointerEvents = 'auto';
    overlay.addEventListener('click', (e) => {
      if (e.target === overlay) {
        try { closeComboPicker(); } catch { }
      }
    });
    document.body.appendChild(overlay);
  } else {
    overlay.style.display = 'flex';
    overlay.style.pointerEvents = 'auto';
  }
  try {
    const card = comboPickerModal.querySelector('.modal-card');
    if (card && card.parentElement !== overlay) {
      overlay.innerHTML = '';
      overlay.appendChild(card);
    }
  } catch { }
  try {
    comboPickerModal.classList.add('hidden');
    comboPickerModal.classList.remove('show');
    comboPickerModal.setAttribute('aria-hidden', 'true');
    comboPickerModal.style.display = 'none';
  } catch { }
  comboPickerIndex = -1;
  const q = String(prefillQuery || '');
  loadComboPicker(q);
  try {
    if (comboPickerSearch) {
      comboPickerSearch.value = q;
      comboPickerSearch.focus();
      comboPickerSearch.select?.();
    }
  } catch { }
}

const ofertaProdSearch = document.getElementById('oferta-prod-search');
const ofertaProdAddBtn = document.getElementById('oferta-prod-add');
const ofertaCatInput = document.getElementById('oferta-cat-input');
const ofertaCatAddBtn = document.getElementById('oferta-cat-add');
const ofertaNewBtn = document.getElementById('oferta-new');
const ofertaDeleteFinishedBtn = document.getElementById('oferta-delete-finished');
const ofertaSaveBtn = document.getElementById('oferta-save');
const ofertaDeleteBtn = document.getElementById('oferta-delete');
const ofertaCancelBtn = document.getElementById('oferta-cancel');
const ofertasCloseBtn = document.getElementById('ofertas-close');
const ofertaExceptoCatInput = document.getElementById('oferta-excepto-cat-input');
const ofertaExceptoCatAddBtn = document.getElementById('oferta-excepto-cat-add');
const ofertaActivoCheckbox = document.getElementById('oferta-activo');
const ofertaModeFechaRadio = document.getElementById('oferta-mode-fecha');
const ofertaModeStockRadio = document.getElementById('oferta-mode-stock');
const ofertaStockWrap = document.getElementById('oferta-stock-wrap');
const ofertaMediosTodos = document.getElementById('oferta-medios-todos');
const ofertaMediosEfectivo = document.getElementById('oferta-medios-efectivo');
const ofertaMediosDebito = document.getElementById('oferta-medios-debito');
const ofertaMediosQR = document.getElementById('oferta-medios-qr');
const ofertasStatsPanel = document.getElementById('ofertas-stats-panel');
const ofertasFormPanel = document.getElementById('ofertas-form-panel');
const ofertasStatsSummary = document.getElementById('ofertas-stats-summary');
const ofertasStatsCanvas = document.getElementById('ofertas-stats-canvas');
const ofertaShowStatsBtn = document.getElementById('oferta-show-stats');

function syncOfertaModeUI() {
  const mode = document.querySelector('input[name="oferta-mode"]:checked')?.value || 'fecha';
  if (ofertaStockWrap) {
    if (mode === 'stock') {
      ofertaStockWrap.style.opacity = '1';
    } else {
      ofertaStockWrap.style.opacity = '0.45';
    }
  }
  if (ofertaMediosTodos || ofertaMediosEfectivo || ofertaMediosDebito || ofertaMediosQR) {
    if (ofertaMediosTodos && ofertaMediosTodos.checked) {
      if (ofertaMediosEfectivo) ofertaMediosEfectivo.checked = false;
      if (ofertaMediosDebito) ofertaMediosDebito.checked = false;
      if (ofertaMediosQR) ofertaMediosQR.checked = false;
    } else {
      const anySpecific =
        (ofertaMediosEfectivo && ofertaMediosEfectivo.checked) ||
        (ofertaMediosDebito && ofertaMediosDebito.checked) ||
        (ofertaMediosQR && ofertaMediosQR.checked);
      if (!anySpecific && ofertaMediosTodos) {
        ofertaMediosTodos.checked = true;
      }
    }
  }
  updateOfertaSummary();
}

function showOfertasStatsPanel() {
  if (ofertasStatsPanel) ofertasStatsPanel.style.display = 'flex';
  if (ofertasFormPanel) ofertasFormPanel.style.display = 'none';
}

function showOfertasFormPanel() {
  if (ofertasStatsPanel) ofertasStatsPanel.style.display = 'none';
  if (ofertasFormPanel) ofertasFormPanel.style.display = 'flex';
}

function renderOfertasStatsFromCache() {
  const summaryEl = ofertasStatsSummary;
  const canvas = ofertasStatsCanvas;
  const ofertas = Array.isArray(ofertasCache) ? ofertasCache : [];
  if (summaryEl) {
    if (!ofertas.length) {
      summaryEl.textContent = 'Sin ofertas para mostrar.';
    } else {
      const total = ofertas.length;
      const activas = ofertas.filter(o => o && o.activo).length;
      const totalVendidas = ofertas.reduce((s, o) => s + Number(o && o.stock_vendido != null ? o.stock_vendido : 0), 0);
      let topNombre = '';
      let topVal = 0;
      for (const o of ofertas) {
        if (!o) continue;
        const v = Number(o.stock_vendido || 0);
        if (v > topVal) {
          topVal = v;
          topNombre = o.nombre || '';
        }
      }
      const activasTxt = `${activas.toLocaleString('es-AR')} de ${total.toLocaleString('es-AR')}`;
      const vendidasTxt = totalVendidas.toLocaleString('es-AR');
      let txt = `Ofertas activas: ${activasTxt} · Unidades vendidas: ${vendidasTxt}`;
      if (topVal > 0 && topNombre) {
        const topValTxt = topVal.toLocaleString('es-AR');
        txt += ` · Más vendida: ${topNombre} (${topValTxt} unidades)`;
      }
      summaryEl.textContent = txt;
    }
  }
  if (!canvas) return;
  if (!ofertas.length) return;
  if (typeof Chart === 'undefined') return;
  let ctx = null;
  try {
    ctx = canvas.getContext('2d');
  } catch { }
  if (!ctx) return;
  try {
    if (window.__ofertasStatsChart && typeof window.__ofertasStatsChart.destroy === 'function') {
      window.__ofertasStatsChart.destroy();
    }
  } catch { }
  const sorted = ofertas.slice().sort((a, b) => Number(b && b.stock_vendido != null ? b.stock_vendido : 0) - Number(a && a.stock_vendido != null ? a.stock_vendido : 0));
  const top = sorted.slice(0, 12);
  if (!top.length) return;
  const labels = top.map(o => (o && o.nombre) ? String(o.nombre) : `#${Number(o && o.id || 0)}`);
  const values = top.map(o => Number(o && o.stock_vendido != null ? o.stock_vendido : 0));
  const data = {
    labels,
    datasets: [{
      label: 'Unidades vendidas',
      data: values,
      backgroundColor: (chartCtx) => {
        const chart = chartCtx.chart;
        const area = chart.chartArea;
        if (!area) return 'rgba(59,130,246,0.9)';
        const g = chartCtx.chart.ctx.createLinearGradient(area.left, 0, area.right, 0);
        g.addColorStop(0, 'rgba(59,130,246,0.9)');
        g.addColorStop(1, 'rgba(16,185,129,0.95)');
        return g;
      },
      borderColor: '#1e3a8a',
      borderWidth: 1.5,
      borderRadius: 6,
      borderSkipped: false,
      hoverBackgroundColor: '#93c5fd',
      barPercentage: 0.8,
      categoryPercentage: 0.8
    }]
  };
  const totalVals = values.reduce((s, n) => s + (Number(n) || 0), 0);
  const fmt = (n) => Number(n || 0).toLocaleString('es-AR', { maximumFractionDigits: 0 });
  const chart = new Chart(ctx, {
    type: 'bar',
    data,
    options: {
      indexAxis: 'y',
      responsive: true,
      maintainAspectRatio: false,
      layout: { padding: { top: 16, right: 12, bottom: 6, left: 12 } },
      plugins: {
        legend: { display: false },
        tooltip: {
          enabled: true,
          backgroundColor: 'rgba(17,24,39,.92)',
          borderColor: 'rgba(255,255,255,.15)',
          borderWidth: 1,
          padding: 10,
          displayColors: false,
          callbacks: {
            title: (items) => items && items[0] && items[0].label ? items[0].label : '',
            label: (item) => {
              const v = Number(item && item.parsed && (item.parsed.x || item.parsed.y) || 0);
              const pct = totalVals > 0 ? Math.round((v / totalVals) * 100) : 0;
              return `${fmt(v)} unidades — ${pct}% del total`;
            }
          }
        }
      },
      scales: {
        x: {
          beginAtZero: true,
          grid: { color: 'rgba(148,163,184,.35)', drawBorder: true },
          ticks: { color: 'rgba(148,163,184,1)', callback: (v) => fmt(v), padding: 6 }
        },
        y: {
          grid: { display: false },
          ticks: { color: 'rgba(148,163,184,1)' }
        }
      },
      animation: { duration: 500, easing: 'easeOutQuart' }
    }
  });
  window.__ofertasStatsChart = chart;
}

function addOfertaProdChipFromId(id) {
  const wrap = document.getElementById('oferta-prods');
  if (!wrap) return;
  const existing = wrap.querySelector(`[data-prod-id="${id}"]`);
  if (existing) return;
  const span = document.createElement('span');
  span.className = 'chip';
  span.setAttribute('data-prod-id', String(id));
  span.style.display = 'flex';
  span.style.alignItems = 'center';
  span.style.justifyContent = 'space-between';
  span.style.whiteSpace = 'nowrap';
  span.style.padding = '6px 8px';
  span.style.borderRadius = '8px';
  span.style.background = 'var(--panel-soft,#f0eefc)';
  span.addEventListener('click', () => {
    span.remove();
    updateOfertaSummary();
    actualizarPreciosChipsOferta();
  });
  wrap.appendChild(span);
  (async () => {
    try {
      const p = await get(`/api/admin/productos/${id}`);
      if (p && p.id) {
        if (p.nombre) span.setAttribute('data-nombre', p.nombre);
        const basePrice = Number(p.precio || p.precio_unitario || 0);
        if (basePrice > 0) span.setAttribute('data-base-price', String(basePrice));
      }
    } catch { }
    actualizarPreciosChipsOferta();
  })();
}

function getOfertaFormData() {
  const nombre = document.getElementById('oferta-nombre')?.value || '';
  const tipo = document.getElementById('oferta-tipo')?.value || 'PORCENTAJE';
  const valorRaw = document.getElementById('oferta-valor')?.value || '';
  const mode = document.querySelector('input[name="oferta-mode"]:checked')?.value || 'fecha';
  const inicioRaw = document.getElementById('oferta-inicio')?.value || '';
  const finRaw = document.getElementById('oferta-fin')?.value || '';
  const limitStockRaw = document.getElementById('oferta-limit-stock')?.value || '';
  const prodsWrap = document.getElementById('oferta-prods');
  const catsWrap = document.getElementById('oferta-cats');
  const productos = [];
  const categorias = [];
  const exceptoCategorias = [];
  if (prodsWrap) {
    prodsWrap.querySelectorAll('[data-prod-id]').forEach(el => {
      const id = Number(el.getAttribute('data-prod-id') || 0);
      if (id > 0) productos.push(id);
    });
  }
  if (catsWrap) {
    catsWrap.querySelectorAll('[data-cat]').forEach(el => {
      const c = String(el.getAttribute('data-cat') || '').trim();
      if (c) categorias.push(c);
    });
  }
  const excWrap = document.getElementById('oferta-excepto-cats');
  if (excWrap) {
    excWrap.querySelectorAll('[data-excepto-cat]').forEach(el => {
      const c = String(el.getAttribute('data-excepto-cat') || '').trim();
      if (c) exceptoCategorias.push(c);
    });
  }
  const descuento_valor = valorRaw ? Number(valorRaw) : 0;
  let limite_stock = null;
  let fecha_inicio = null;
  let fecha_fin = null;
  if (mode === 'stock') {
    limite_stock = limitStockRaw ? Number(limitStockRaw) : null;
  } else {
    const inicio = inicioRaw.trim();
    const fin = finRaw.trim();
    fecha_inicio = inicio || null;
    fecha_fin = fin || null;
  }
  const activo = ofertaActivoCheckbox ? !!ofertaActivoCheckbox.checked : true;
  const medios = [];
  if (ofertaMediosEfectivo && ofertaMediosEfectivo.checked) medios.push('EFECTIVO');
  if (ofertaMediosDebito && ofertaMediosDebito.checked) medios.push('DEBITO');
  if (ofertaMediosQR && ofertaMediosQR.checked) medios.push('QR');
  return {
    nombre,
    descuento_tipo: tipo,
    descuento_valor,
    fecha_inicio,
    fecha_fin,
    limite_stock,
    productos,
    categorias,
    excepto_categorias: exceptoCategorias,
    activo,
    medios_pago: medios
  };
}

async function guardarOfertaActual() {
  const data = getOfertaFormData();
  try {
    let res;
    if (ofertaSeleccionadaId) {
      res = await put(`/api/admin/ofertas/${ofertaSeleccionadaId}`, data);
    } else {
      res = await post('/api/admin/ofertas', data);
      if (res && res.id) {
        ofertaSeleccionadaId = Number(res.id);
      }
    }
    showToast('Oferta guardada');
    await cargarOfertasAdmin();
    if (ofertaSeleccionadaId) {
      seleccionarOferta(ofertaSeleccionadaId);
    }
  } catch {
    showToast('No se pudo guardar la oferta');
  }
}

async function eliminarOfertasTerminadas() {
  const ok = await confirmOverlay('¿Eliminar todas las ofertas terminadas?');
  if (!ok) return;
  try {
    await del('/api/admin/ofertas/terminadas');
    showToast('Ofertas terminadas eliminadas');
    ofertaSeleccionadaId = null;
    await cargarOfertasAdmin();
    fillOfertaForm(null);
  } catch {
    showToast('No se pudieron eliminar las ofertas terminadas');
  }
}

async function eliminarOfertaActual() {
  if (!ofertaSeleccionadaId) return;
  const ok = await confirmOverlay('¿Eliminar esta oferta?');
  if (!ok) return;
  try {
    const id = ofertaSeleccionadaId;
    await del(`/api/admin/ofertas/${id}`);
    showToast('Oferta eliminada');
    ofertaSeleccionadaId = null;
    if (ofertasListTbody) {
      const tr = ofertasListTbody.querySelector(`tr[data-oferta-id="${id}"]`);
      if (tr) tr.remove();
      const any = ofertasListTbody.querySelector('tr[data-oferta-id]');
      if (!any) {
        ofertasListTbody.innerHTML = `<tr><td colspan="2" style="padding:8px;text-align:center;opacity:.7;">Sin ofertas</td></tr>`;
      }
    } else {
      await cargarOfertasAdmin();
    }
    fillOfertaForm(null);
  } catch {
    showToast('No se pudo eliminar la oferta');
  }
}

ofertaNewBtn?.addEventListener('click', () => {
  ofertaSeleccionadaId = null;
  fillOfertaForm(null);
  showOfertasFormPanel();
});

ofertaSaveBtn?.addEventListener('click', () => {
  guardarOfertaActual();
});

ofertaDeleteFinishedBtn?.addEventListener('click', () => {
  eliminarOfertasTerminadas();
});

ofertaDeleteBtn?.addEventListener('click', () => {
  eliminarOfertaActual();
});

function closeOfertasModal() {
  if (!ofertasModal) return;
  ofertasModal.classList.add('hidden');
  ofertasModal.classList.remove('show');
  ofertasModal.setAttribute('aria-hidden', 'true');
  try { ofertasModal.style.display = 'none'; document.documentElement.classList.remove('modal-open'); document.body.classList.remove('modal-open'); } catch { }
  try { document.getElementById('admin-global-backdrop')?.classList.remove('show'); } catch { }
}

ofertaCancelBtn?.addEventListener('click', () => {
  closeOfertasModal();
});

ofertasCloseBtn?.addEventListener('click', () => {
  closeOfertasModal();
});

ofertasModal?.querySelector('.modal-backdrop')?.addEventListener('click', () => {
  closeOfertasModal();
});

ofertaProdAddBtn?.addEventListener('click', () => {
  const q = ofertaProdSearch?.value || '';
  openComboPicker('oferta', q);
});

document.getElementById('oferta-tipo')?.addEventListener('change', () => {
  updateOfertaValorPreview();
});
document.getElementById('oferta-valor')?.addEventListener('input', () => {
  updateOfertaValorPreview();
});
document.getElementById('oferta-inicio')?.addEventListener('focus', () => {
  provOpenDatePicker('oferta-inicio');
});
document.getElementById('oferta-inicio')?.addEventListener('click', () => {
  provOpenDatePicker('oferta-inicio');
});
document.getElementById('oferta-fin')?.addEventListener('focus', () => {
  provOpenDatePicker('oferta-fin');
});
document.getElementById('oferta-fin')?.addEventListener('click', () => {
  provOpenDatePicker('oferta-fin');
});

ofertaCatAddBtn?.addEventListener('click', () => {
  if (!ofertaCatInput) return;
  const val = String(ofertaCatInput.value || '').trim();
  if (!val) return;
  const wrap = document.getElementById('oferta-cats');
  if (!wrap) return;
  const exists = wrap.querySelector(`[data-cat="${val}"]`);
  if (exists) return;
  const span = document.createElement('span');
  span.className = 'chip';
  span.setAttribute('data-cat', val);
  span.textContent = val;
  span.addEventListener('click', () => {
    span.remove();
    updateOfertaSummary();
  });
  wrap.appendChild(span);
  if (ofertaCatInput && ofertaCatInput.tagName === 'SELECT') {
    ofertaCatInput.value = '';
  }
  updateOfertaSummary();
});

ofertaExceptoCatAddBtn?.addEventListener('click', () => {
  if (!ofertaExceptoCatInput) return;
  const val = String(ofertaExceptoCatInput.value || '').trim();
  if (!val) return;
  const wrap = document.getElementById('oferta-excepto-cats');
  if (!wrap) return;
  const exists = wrap.querySelector(`[data-excepto-cat="${val}"]`);
  if (exists) return;
  const span = document.createElement('span');
  span.className = 'chip';
  span.setAttribute('data-excepto-cat', val);
  span.textContent = val;
  span.addEventListener('click', () => {
    span.remove();
    updateOfertaSummary();
  });
  wrap.appendChild(span);
  if (ofertaExceptoCatInput && ofertaExceptoCatInput.tagName === 'SELECT') {
    ofertaExceptoCatInput.value = '';
  }
  updateOfertaSummary();
});

ofertaModeFechaRadio?.addEventListener('change', () => {
  syncOfertaModeUI();
});
ofertaModeStockRadio?.addEventListener('change', () => {
  syncOfertaModeUI();
});

ofertaMediosTodos?.addEventListener('change', () => {
  syncOfertaModeUI();
});
ofertaMediosEfectivo?.addEventListener('change', () => {
  if (ofertaMediosEfectivo && ofertaMediosEfectivo.checked && ofertaMediosTodos) {
    ofertaMediosTodos.checked = false;
  }
  syncOfertaModeUI();
});
ofertaMediosDebito?.addEventListener('change', () => {
  if (ofertaMediosDebito && ofertaMediosDebito.checked && ofertaMediosTodos) {
    ofertaMediosTodos.checked = false;
  }
  syncOfertaModeUI();
});
ofertaMediosQR?.addEventListener('change', () => {
  if (ofertaMediosQR && ofertaMediosQR.checked && ofertaMediosTodos) {
    ofertaMediosTodos.checked = false;
  }
  syncOfertaModeUI();
});

ofertaShowStatsBtn?.addEventListener('click', () => {
  showOfertasStatsPanel();
  renderOfertasStatsFromCache();
});

document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && ofertasModal && !ofertasModal.classList.contains('hidden')) {
    e.preventDefault();
    closeOfertasModal();
  }
});
function closeComboPicker() {
  if (!comboPickerModal) return;
  try {
    const overlay = document.getElementById('combo-picker-overlay');
    const card = overlay ? overlay.querySelector('.modal-card') : null;
    if (card && comboPickerModal && card.parentElement !== comboPickerModal) {
      comboPickerModal.appendChild(card);
    }
    if (overlay) {
      overlay.remove();
    }
  } catch { }
  try {
    comboPickerModal.classList.add('hidden');
    comboPickerModal.classList.remove('show');
    comboPickerModal.classList.remove('modal-top');
    comboPickerModal.setAttribute('aria-hidden', 'true');
    comboPickerModal.style.display = 'none';
    document.documentElement.classList.remove('modal-open');
    document.body.classList.remove('modal-open');
  } catch { }
  try {
    if (comboPickerContext === 'prov-compra') {
      if (provCompraSearch) {
        provCompraSearch.focus();
        provCompraSearch.select?.();
      }
    } else if (comboPickerContext === 'combo') {
      const compCode = document.getElementById('comp-code');
      if (compCode) {
        compCode.focus();
        compCode.select?.();
      }
    } else if (comboPickerContext === 'oferta') {
      if (ofertaProdSearch) {
        ofertaProdSearch.focus();
        ofertaProdSearch.select?.();
      }
    }
  } catch { }
}
async function loadComboPicker(q) {
  try {
    const rows = await get(`/api/admin/productos?q=${encodeURIComponent(q || '')}&inactivos=1`);
    comboPickerItems = Array.isArray(rows) ? rows : [];
    renderComboPicker();
  } catch {
    comboPickerItems = [];
    renderComboPicker();
  }
}
function fmtComboPrice(p) {
  const v = Number(p?.precio || p?.precio_unitario || 0);
  if (!(v > 0)) return '';
  try { return '$ ' + v.toLocaleString('es-AR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); } catch { }
  return '$ ' + String(v);
}
function renderComboPicker() {
  if (!comboPickerTbody) return;
  if (!comboPickerItems.length) {
    comboPickerTbody.innerHTML = '<tr><td colspan="5" style="padding:8px; text-align:center; opacity:.7;">Sin resultados</td></tr>';
    return;
  }
  comboPickerTbody.innerHTML = comboPickerItems.map(p => `
    <tr data-id="${Number(p.id) || 0}" class="picker-row">
      <td>#${Number(p.id || 0)}</td>
      <td>${p.codigo || ''}</td>
      <td>${p.nombre || ''}</td>
      <td style="text-align:right;">${fmtComboPrice(p)}</td>
      <td style="text-align:right;">${Number(p.stock || 0)}</td>
    </tr>
  `).join('');
}
document.getElementById('comp-picker')?.addEventListener('click', () => {
  compChosenProduct = null;
  openComboPicker('combo', '');
});
comboPickerModal?.querySelector('.modal-backdrop')?.addEventListener('click', () => { closeComboPicker(); });
document.getElementById('combo-picker-close')?.addEventListener('click', () => { closeComboPicker(); });
document.getElementById('combo-picker-cancel')?.addEventListener('click', () => { closeComboPicker(); });
comboPickerSearch?.addEventListener('input', () => {
  const q = String(comboPickerSearch.value || '').trim();
  try { if (comboPickerTimer) clearTimeout(comboPickerTimer); } catch { }
  comboPickerTimer = setTimeout(() => { loadComboPicker(q); }, 220);
});
function comboPickerGetRows() {
  if (!comboPickerTbody) return [];
  return Array.from(comboPickerTbody.querySelectorAll('tr[data-id]'));
}
function comboPickerSetActiveIndex(newIndex, focusRow) {
  const rows = comboPickerGetRows();
  if (!rows.length) return;
  const len = rows.length;
  comboPickerIndex = ((newIndex % len) + len) % len;
  rows.forEach(r => r.classList.remove('active', 'is-active'));
  const row = rows[comboPickerIndex];
  if (row) {
    row.classList.add('active', 'is-active');
    if (focusRow) {
      if (!row.hasAttribute('tabindex')) row.setAttribute('tabindex', '-1');
      row.focus();
    }
    row.scrollIntoView({ block: 'nearest' });
  }
}
comboPickerSearch?.addEventListener('keydown', (e) => {
  const rows = comboPickerGetRows();
  if (!rows.length) return;
  if (e.key === 'ArrowDown') {
    e.preventDefault();
    comboPickerSetActiveIndex(comboPickerIndex + 1, true);
  } else if (e.key === 'ArrowUp') {
    e.preventDefault();
    if (comboPickerIndex === -1) {
      comboPickerSetActiveIndex(rows.length - 1, true);
    } else {
      comboPickerSetActiveIndex(comboPickerIndex - 1, true);
    }
  } else if (e.key === 'Enter') {
    e.preventDefault();
    if (comboPickerIndex >= 0) {
      const rows2 = comboPickerGetRows();
      if (rows2[comboPickerIndex]) {
        rows2[comboPickerIndex].click();
      }
    }
  } else if (e.key === 'Escape') {
    e.preventDefault();
    e.stopPropagation();
    closeComboPicker();
  }
});
comboPickerTbody?.addEventListener('keydown', (e) => {
  const rows = comboPickerGetRows();
  if (!rows.length) return;
  if (e.key === 'ArrowDown') {
    e.preventDefault();
    comboPickerSetActiveIndex(comboPickerIndex + 1, true);
  } else if (e.key === 'ArrowUp') {
    e.preventDefault();
    if (comboPickerIndex === -1) {
      comboPickerSetActiveIndex(rows.length - 1, true);
    } else {
      comboPickerSetActiveIndex(comboPickerIndex - 1, true);
    }
  } else if (e.key === 'Enter') {
    e.preventDefault();
    if (comboPickerIndex >= 0) {
      const rows2 = comboPickerGetRows();
      if (rows2[comboPickerIndex]) {
        rows2[comboPickerIndex].click();
      }
    }
  } else if (e.key === 'Escape') {
    e.preventDefault();
    e.stopPropagation();
    closeComboPicker();
  }
});
comboPickerTbody?.addEventListener('click', (e) => {
  const tr = e.target.closest('tr[data-id]');
  if (!tr) return;
  const id = Number(tr.getAttribute('data-id') || 0);
  if (!id) return;
  const prod = comboPickerItems.find(p => Number(p.id) === id);
  if (!prod) return;
  if (comboPickerContext === 'prov-compra') {
    _provCompraProducto = prod;
    try {
      if (provCompraSearch) {
        provCompraSearch.value =
          prod.codigo || String(prod.id || '') || (prod.nombre || '');
      }
    } catch { }
    try { provCompraInitFromProduct(); } catch { }
    try { closeComboPicker(); } catch { }
    try {
      if (provCompraQty) {
        provCompraQty.focus();
        provCompraQty.select?.();
      }
    } catch { }
  } else if (comboPickerContext === 'oferta') {
    const wrap = document.getElementById('oferta-prods');
    if (wrap) {
      const existing = wrap.querySelector(`[data-prod-id="${id}"]`);
      if (!existing) {
        const span = document.createElement('span');
        span.className = 'chip';
        span.setAttribute('data-prod-id', String(id));
        span.setAttribute('data-nombre', prod.nombre || '');
        const basePrice = Number(prod.precio || prod.precio_unitario || 0);
        if (basePrice > 0) span.setAttribute('data-base-price', String(basePrice));
        span.addEventListener('click', () => {
          span.remove();
          const summary = document.getElementById('oferta-summary');
          if (summary) {
            const prodsCnt = wrap.querySelectorAll('[data-prod-id]').length;
            const catsWrap = document.getElementById('oferta-cats');
            const catsCnt = catsWrap ? catsWrap.querySelectorAll('[data-cat]').length : 0;
            const excWrap = document.getElementById('oferta-excepto-cats');
            const excCnt = excWrap ? excWrap.querySelectorAll('[data-excepto-cat]').length : 0;
            let txt = `Aplica a ${prodsCnt} productos y ${catsCnt} categorías`;
            if (excCnt > 0) txt += `, excluye ${excCnt} categorías`;
            summary.textContent = txt + '.';
          }
          actualizarPreciosChipsOferta();
        });
        wrap.appendChild(span);
        actualizarPreciosChipsOferta();
      }
      const summary = document.getElementById('oferta-summary');
      if (summary) {
        const prodsCnt = wrap.querySelectorAll('[data-prod-id]').length;
        const catsWrap = document.getElementById('oferta-cats');
        const catsCnt = catsWrap ? catsWrap.querySelectorAll('[data-cat]').length : 0;
        const excWrap = document.getElementById('oferta-excepto-cats');
        const excCnt = excWrap ? excWrap.querySelectorAll('[data-excepto-cat]').length : 0;
        let txt = `Aplica a ${prodsCnt} productos y ${catsCnt} categorías`;
        if (excCnt > 0) txt += `, excluye ${excCnt} categorías`;
        summary.textContent = txt + '.';
      }
    }
    closeComboPicker();
  } else {
    compChosenProduct = prod;
    try { document.getElementById('comp-add')?.click(); } catch { }
    closeComboPicker();
  }
});
function renderCompList() {
  const wrap = $('#comp-list');
  if (!wrap) return;
  if (!comboItems.length) { wrap.innerHTML = '<div class="muted">Sin componentes</div>'; return; }
  wrap.innerHTML = '<table style="width:100%"><thead><tr><th style="width:60px">ID</th><th>Código</th><th>Nombre</th><th style="text-align:right;width:80px">Cant</th><th style="width:80px">Acciones</th></tr></thead><tbody>' + comboItems.map(it => `<tr><td>${it.id}</td><td>${it.codigo || ''}</td><td>${it.nombre || ''}</td><td style="text-align:right">${Number(it.cantidad || 1)}</td><td><button class="btn-ghost" data-delcomp="${it.id}">Eliminar</button></td></tr>`).join('') + '</tbody></table>';
  $$('#comp-list [data-delcomp]').forEach(btn => {
    btn.addEventListener('click', () => { const id = Number(btn.getAttribute('data-delcomp') || 0); comboItems = comboItems.filter(x => Number(x.id) !== id); renderCompList(); });
  });
}
$('#comp-add')?.addEventListener('click', async () => {
  try {
    const qty = Math.max(1, Number($('#comp-qty')?.value || 1));
    let p = null;
    if (compChosenProduct && compChosenProduct.id) {
      p = compChosenProduct;
    } else {
      const raw = String($('#comp-code')?.value || '').trim();
      if (!raw) return;
      const idNum = Number(raw);
      if (Number.isFinite(idNum) && idNum > 0) {
        try { p = await get(`/api/admin/productos/${idNum}`); } catch { }
      }
      if (!p) {
        try {
          const rows = await get(`/api/admin/productos?q=${encodeURIComponent(raw)}&inactivos=1`);
          p = (rows || []).find(r => String(r.codigo || '').toLowerCase() === raw.toLowerCase()) || null;
          if (!p && Array.isArray(rows) && rows.length === 1) p = rows[0];
        } catch { }
      }
    }
    compChosenProduct = null;
    if (!p || !p.id) { showToast('Producto no encontrado'); return; }
    if (comboItems.some(x => Number(x.id) === Number(p.id))) { showToast('Ya agregado'); return; }
    comboItems.push({ id: Number(p.id), codigo: p.codigo || '', nombre: p.nombre || '', cantidad: qty });
    renderCompList();
    $('#comp-code').value = ''; $('#comp-qty').value = '1';
    hideCompSuggestions();
  } catch { showToast('Error agregando componente'); }
});
// Soporte lector: Enter en comp-code agrega componente
document.getElementById('comp-code')?.addEventListener('keydown', (e) => {
  if (e.key === 'Enter') {
    e.preventDefault();
    document.getElementById('comp-add')?.click();
  }
});
// Soporte lector: Enter en code-input del modal de ingreso ya está implementado más arriba
$('#combo-ok')?.addEventListener('click', async () => {
  const codigo = String($('#combo-codigo')?.value || '').trim();
  const nombre = String($('#combo-nombre')?.value || '').trim();
  const precio = Number($('#combo-precio')?.value || 0);
  if (!codigo || !nombre || !(precio > 0)) { showToast('Completá código, nombre y precio'); return; }
  if (!comboItems || comboItems.length < 2) { showToast('Agregá al menos 2 componentes'); return; }
  try {
    const items = comboItems.map(x => ({ producto_id: Number(x.id), cantidad: Number(x.cantidad || 1) }));
    const r = await post('/api/admin/combos', { codigo, nombre, precio, items });
    if (r && r.ok) { showToast('Combo guardado'); closeCombo(); await cargarTabla(true); }
    else { showToast('No se pudo guardar combo'); }
  } catch { showToast('Error guardando combo'); }
});

// cerrar
$('#ingreso-close')?.addEventListener('click', () => {
  if (!ingresoModal) return;
  ingresoModal.classList.add('hidden');
  ingresoModal.classList.remove('show');
  ingresoModal.setAttribute('aria-hidden', 'true');
  try { ingresoModal.style.display = 'none'; document.documentElement.classList.remove('modal-open'); document.body.classList.remove('modal-open'); } catch { }
  try { const bd = ingresoModal.querySelector('.modal-backdrop'); if (bd) { bd.style.display = 'none'; bd.style.pointerEvents = 'none'; } } catch { }
  try { document.getElementById('admin-global-backdrop')?.classList.remove('show'); } catch { }
});
$('#ingreso-cancel')?.addEventListener('click', () => {
  if (!ingresoModal) return;
  ingresoModal.classList.add('hidden');
  ingresoModal.classList.remove('show');
  ingresoModal.setAttribute('aria-hidden', 'true');
  try { ingresoModal.style.display = 'none'; document.documentElement.classList.remove('modal-open'); document.body.classList.remove('modal-open'); } catch { }
  try { const bd = ingresoModal.querySelector('.modal-backdrop'); if (bd) { bd.style.display = 'none'; bd.style.pointerEvents = 'none'; } } catch { }
  try { document.getElementById('admin-global-backdrop')?.classList.remove('show'); } catch { }
});

// guardar
$('#ingreso-ok')?.addEventListener('click', async () => {
  const pres = document.getElementById('ingreso-presentacion')?.value || 'UNIDAD';
  const packUnits = numVal(document.getElementById('ingreso-pack-units')?.value) || 1;
  const packCost = numVal(document.getElementById('ingreso-pack-cost')?.value) || 0;

  let stockValue = numVal(ingresoStock.value) || 0;
  // Si es paquete, el stock inicial ingresado se interpreta como cantidad de paquetes
  // y se multiplica por las unidades por paquete para obtener el stock total en unidades.
  if (pres === 'PAQUETE' && packUnits > 1) {
    stockValue = stockValue * packUnits;
  }

  const body = {
    codigo: ingresoCodigo.value.trim() || null,
    nombre: ingresoNombre.value.trim(),
    precio: numVal(ingresoPrecio.value),
    precio_compra: numVal(ingresoCosto?.value || 0),
    margen_pct: numVal(ingresoMargen?.value || 0),
    stock: stockValue,
    presentacion: pres,
    pack_units: packUnits,
    pack_cost: packCost,
    activo: 1
  };

  if (!body.nombre || !(body.precio > 0)) {
    showToast('Nombre y precio (>0) son obligatorios.');
    return;
  }

  try {
    await post('/api/admin/productos', body);
    await cargarTabla(true);
    try { fillUntilScrollable(); } catch { }
    showToast('Producto Ingresado.');
    try {
      if (ingresoCodigo) {
        ingresoCodigo.value = '';
        ingresoCodigo.focus();
        ingresoCodigo.select?.();
      }
      if (ingresoNombre) ingresoNombre.value = '';
      if (ingresoCosto) ingresoCosto.value = '';
      if (ingresoMargen) ingresoMargen.value = '';
      if (ingresoPrecio) ingresoPrecio.value = '';
      if (ingresoStock) ingresoStock.value = '';
      try {
        const presSel = document.getElementById('ingreso-presentacion');
        if (presSel) presSel.value = 'UNIDAD';
        const packUnits = document.getElementById('ingreso-pack-units');
        const packCost = document.getElementById('ingreso-pack-cost');
        const unitCost = document.getElementById('ingreso-unit-cost');
        if (packUnits) packUnits.value = '';
        if (packCost) packCost.value = '';
        if (unitCost) unitCost.value = '';
      } catch { }
    } catch { }
  } catch (e) {
    try {
      const raw = String(e && e.message || '');
      const msg = raw.toLowerCase();
      if (msg.includes('codigo_en_uso')) {
        showToast('ERROR AL INGRESAR PRODUCTO, EL CODIGO YA ESTA SIENDO USADO');
      } else if (msg.includes('nombre') && msg.includes('existe')) {
        showToast('No se pudo ingresar: ya existe un producto con ese nombre.');
      } else {
        showToast('Error al ingresar producto.');
      }
    } catch {
      showToast('Error al ingresar producto.');
    }
  }
});

// Auto-cálculo costo/margen/precio
function recalcVentaFromCM() {
  try {
    const pres = document.getElementById('ingreso-presentacion')?.value || 'UNIDAD';
    let c = Number(ingresoCosto?.value || 0);
    if (pres === 'PAQUETE') {
      const units = Number(document.getElementById('ingreso-pack-units')?.value || 0);
      const total = Number(document.getElementById('ingreso-pack-cost')?.value || 0);
      if (units > 0 && total > 0) { c = total / units; const el = document.getElementById('ingreso-unit-cost'); if (el) el.value = String(Number((total / units).toFixed(2))); }
    }
    const m = Number(ingresoMargen?.value || 0);
    if (c > 0 && isFinite(m)) {
      const pv = Math.round(c * (1 + (m / 100)));
      if (ingresoPrecio) ingresoPrecio.value = String(pv);
    }
  } catch { }
}
function recalcMargenFromVenta() {
  try {
    const pres = document.getElementById('ingreso-presentacion')?.value || 'UNIDAD';
    let c = Number(ingresoCosto?.value || 0);
    if (pres === 'PAQUETE') {
      const units = Number(document.getElementById('ingreso-pack-units')?.value || 0);
      const total = Number(document.getElementById('ingreso-pack-cost')?.value || 0);
      if (units > 0 && total > 0) c = total / units;
    }
    const pv = Number(ingresoPrecio?.value || 0);
    if (c > 0 && pv > 0) {
      const m = ((pv - c) / c) * 100;
      if (ingresoMargen) ingresoMargen.value = String(Number(m.toFixed(2)));
    }
  } catch { }
}
document.getElementById('ingreso-presentacion')?.addEventListener('change', () => {
  const pres = document.getElementById('ingreso-presentacion').value;
  const cont = document.getElementById('ingreso-pack-fields');
  if (cont) cont.style.display = (pres === 'PAQUETE') ? '' : 'none';
  const pc = document.getElementById('ingreso-costo');
  if (pc) pc.disabled = (pres === 'PAQUETE');
  recalcVentaFromCM();
});
['ingreso-pack-units', 'ingreso-pack-cost'].forEach(id => {
  document.getElementById(id)?.addEventListener('input', () => {
    const units = Number(document.getElementById('ingreso-pack-units')?.value || 0);
    const total = Number(document.getElementById('ingreso-pack-cost')?.value || 0);
    const u = (units > 0 && total > 0) ? (total / units) : 0;
    const el = document.getElementById('ingreso-unit-cost');
    if (el) el.value = String(Number(u.toFixed(2)) || 0);
    recalcVentaFromCM();
  });
});
document.getElementById('ingreso-unit-cost')?.addEventListener('input', () => {
  try {
    const pres = document.getElementById('ingreso-presentacion')?.value || 'UNIDAD';
    if (pres !== 'PAQUETE') return;
    const units = Number(document.getElementById('ingreso-pack-units')?.value || 0);
    const unit = Number(document.getElementById('ingreso-unit-cost')?.value || 0);
    const total = (units > 0 && unit > 0) ? (unit * units) : 0;
    const el = document.getElementById('ingreso-pack-cost');
    if (el) el.value = String(Number(total.toFixed(2)) || 0);
    recalcVentaFromCM();
  } catch { }
});
ingresoCosto?.addEventListener('input', recalcVentaFromCM);
ingresoMargen?.addEventListener('input', recalcVentaFromCM);
ingresoPrecio?.addEventListener('input', recalcMargenFromVenta);

// ====== Usuarios (modal) ======
const btnUsers = document.getElementById('btn-users');
const usersModal = document.getElementById('users-modal');
const usersListEl = document.getElementById('users-list');
const usersClose = document.getElementById('users-close');
const usersClose2 = document.getElementById('users-close2');
const usersRefresh = document.getElementById('users-refresh');
const userNewOpenBtn = document.getElementById('user-new-open');

if (btnUsers && usersModal) {
  btnUsers.addEventListener('click', (e) => { try { e.preventDefault(); e.stopPropagation(); } catch { }; openUsersModal(); }, true);
}
document.addEventListener('click', (e) => { const b = e.target?.closest ? e.target.closest('#btn-users') : null; if (b) { e.preventDefault(); e.stopPropagation(); openUsersModal(); } }, true);
async function loadUsers() {
  try {
    const r = await fetch('/api/admin/users', { credentials: 'include' });
    if (!r.ok) { if (r.status === 401) { try { await window.sessionRequiredPrompt?.(); } catch { } } throw new Error('No se pudo cargar usuarios'); }
    const rows = await r.json();
    renderUsers(rows);
  } catch (e) { console.error('loadUsers', e); }
}
function renderUsers(rows) {
  try {
    usersListEl.innerHTML = '';
    if (!Array.isArray(rows) || rows.length === 0) {
      usersListEl.innerHTML = '<div class="um-empty"><i class="fas fa-user-slash"></i><span>No hay usuarios registrados</span></div>';
      return;
    }
    for (const u of rows) {
      const card = document.createElement('div');
      card.className = 'um-user-card';
      const initials = (u.username || '?').slice(0, 2).toUpperCase();
      card.innerHTML = `
        <div class="um-user-avatar">${initials}</div>
        <div class="um-user-info">
          <span class="um-user-name">${u.username}</span>
          <span class="um-user-role">Operador</span>
        </div>
        <div class="um-user-actions">
          <button class="um-action-btn um-action-btn--edit" data-action="edit-user" data-user-id="${u.id}" data-username="${u.username}" title="Editar usuario">
            <i class="fas fa-pen"></i>
          </button>
          <button class="um-action-btn um-action-btn--pass" data-action="change-pass" data-user-id="${u.id}" data-username="${u.username}" title="Cambiar contraseña">
            <i class="fas fa-key"></i>
          </button>
          <button class="um-action-btn um-action-btn--delete" data-action="delete-user" data-user-id="${u.id}" title="Eliminar usuario">
            <i class="fas fa-trash-alt"></i>
          </button>
        </div>
      `;
      usersListEl.appendChild(card);
    }
  } catch { }
}
const userNewModal = document.getElementById('user-new-modal');
const userNewUsernameModal = document.getElementById('user-new-username-modal');
const userNewPasswordModal = document.getElementById('user-new-password-modal');
const userNewPassToggle = document.getElementById('user-new-pass-toggle');
const userNewClose = document.getElementById('user-new-close');
const userNewCancel = document.getElementById('user-new-cancel');
const userNewOk = document.getElementById('user-new-ok');
const userEditModal = document.getElementById('user-edit-modal');
const userEditUsernameModal = document.getElementById('user-edit-username-modal');
const userEditClose = document.getElementById('user-edit-close');
const userEditCancel = document.getElementById('user-edit-cancel');
const userEditOk = document.getElementById('user-edit-ok');
let userEditTargetId = null;
function openUserNewModal() {
  if (!userNewModal) return;
  try { closeToolsModal(); } catch { }
  try { closeUsersModal(); } catch { }
  try { document.body.appendChild(userNewModal); userNewModal.classList.add('modal-top'); } catch { }
  userNewModal.classList.remove('hidden'); userNewModal.classList.add('show'); userNewModal.setAttribute('aria-hidden', 'false');
  try { userNewModal.style.display = 'flex'; document.documentElement.classList.add('modal-open'); document.body.classList.add('modal-open'); } catch { }
  const bd = userNewModal.querySelector('.modal-backdrop'); if (bd) { bd.style.display = 'block'; bd.style.pointerEvents = 'auto'; }
  try { let gbd = document.getElementById('admin-global-backdrop'); if (!gbd) { gbd = document.createElement('div'); gbd.id = 'admin-global-backdrop'; document.body.appendChild(gbd); } gbd.classList.add('show'); } catch { }
  try { userNewUsernameModal?.focus(); } catch { }
}
function closeUserNewModal() {
  if (!userNewModal) return;
  try { userNewModal.classList.remove('modal-top'); } catch { }
  userNewModal.classList.add('hidden'); userNewModal.classList.remove('show'); userNewModal.setAttribute('aria-hidden', 'true');
  try { userNewModal.style.display = 'none'; document.documentElement.classList.remove('modal-open'); document.body.classList.remove('modal-open'); } catch { }
  try {
    const anyOpen = document.querySelector(
      '#tools-modal.show, #admin-pass-modal.show, #proveedores-modal.show, #prod-modal.show, #ingreso-modal.show, #users-modal.show, #user-new-modal.show, #user-edit-modal.show, #user-pass-modal.show, #pos-realtime-modal.show'
    );
    if (!anyOpen) {
      document.getElementById('admin-global-backdrop')?.classList.remove('show');
    }
  } catch { }
}
userNewPassToggle?.addEventListener('click', () => {
  try {
    const show = userNewPasswordModal?.type === 'password';
    if (!userNewPasswordModal) return;
    userNewPasswordModal.type = show ? 'text' : 'password';
    userNewPassToggle.classList.toggle('showing', !show);
    userNewPassToggle.setAttribute('aria-label', show ? 'Ocultar contraseña' : 'Mostrar contraseña');
  } catch { }
});
async function createUser() {
  try {
    const username = String(userNewUsernameModal?.value || '').trim();
    const password = String(userNewPasswordModal?.value || '').trim();
    if (!username || !password) { return showToast('Usuario y contraseña son obligatorios'); }
    const r = await fetch('/api/admin/users', { method: 'POST', credentials: 'include', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ username, password }) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) { return showToast(j?.error || 'Error creando usuario'); }
    showToast('Usuario creado');
    userNewUsernameModal.value = ''; userNewPasswordModal.value = '';
    closeUserNewModal();
    await loadUsers();
  } catch (e) { console.error('createUser', e); showToast('Error creando usuario'); }
}
async function deleteUser(id) {
  try {
    const r = await fetch(`/api/admin/users/${id}`, { method: 'DELETE', credentials: 'include' });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) { return showToast(j?.error || 'Error eliminando usuario'); }
    showToast('Usuario eliminado');
    await loadUsers();
  } catch (e) { console.error('deleteUser', e); showToast('Error eliminando usuario'); }
}
async function updateUserName(id, username) {
  try {
    const uname = String(username || '').trim();
    if (!uname) { return showToast('Ingresá un nombre de usuario'); }
    const r = await fetch(`/api/admin/users/${id}`, { method: 'PUT', credentials: 'include', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ username: uname }) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) { return showToast(j?.error || 'Error actualizando usuario'); }
    showToast('Usuario actualizado');
    await loadUsers();
  } catch (e) { console.error('updateUserName', e); showToast('Error actualizando usuario'); }
}
async function setPass(id, pass) {
  try {
    if (!pass) return showToast('Ingresá una nueva contraseña');
    const r = await fetch(`/api/admin/users/${id}`, { method: 'PUT', credentials: 'include', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ password: pass }) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) { return showToast(j?.error || 'Error actualizando contraseña'); }
    showToast('Contraseña actualizada');
    await loadUsers();
  } catch (e) { console.error('setPass', e); showToast('Error actualizando contraseña'); }
}
function openUsersModal() {
  if (!usersModal) return;
  usersModal.classList.remove('hidden');
  usersModal.classList.add('show');
  usersModal.setAttribute('aria-hidden', 'false');
  try { usersModal.style.display = 'flex'; document.documentElement.classList.add('modal-open'); document.body.classList.add('modal-open'); } catch { }
  const bd = usersModal.querySelector('.modal-backdrop');
  if (bd) { bd.style.display = 'block'; bd.style.pointerEvents = 'auto'; }
  try {
    let gbd = document.getElementById('admin-global-backdrop');
    if (!gbd) { gbd = document.createElement('div'); gbd.id = 'admin-global-backdrop'; document.body.appendChild(gbd); }
    gbd.classList.add('show');
  } catch { }
  loadUsers();
  try { document.getElementById('user-new-open')?.addEventListener('click', openUserNewModal, { once: false }); } catch { }
  const onEsc = (e) => { if (e.key === 'Escape') { e.preventDefault(); closeUsersModal(); window.removeEventListener('keydown', onEsc, true); } };
  window.addEventListener('keydown', onEsc, true);
  usersModal?.querySelector('.modal-backdrop')?.addEventListener('click', () => { closeUsersModal(); });
}
function closeUsersModal() {
  if (!usersModal) return;
  usersModal.classList.add('hidden');
  usersModal.classList.remove('show');
  usersModal.setAttribute('aria-hidden', 'true');
  try { usersModal.style.display = 'none'; document.documentElement.classList.remove('modal-open'); document.body.classList.remove('modal-open'); } catch { }
  try {
    const anyOpen = document.querySelector(
      '#tools-modal.show, #admin-pass-modal.show, #proveedores-modal.show, #prod-modal.show, #ingreso-modal.show, #users-modal.show, #user-new-modal.show, #user-edit-modal.show, #user-pass-modal.show, #pos-realtime-modal.show'
    );
    if (!anyOpen) {
      document.getElementById('admin-global-backdrop')?.classList.remove('show');
    }
  } catch { }
}
function openUserEditModal(id, username) {
  userEditTargetId = id;
  if (!userEditModal) return;
  try { closeToolsModal(); } catch { }
  try { closeUsersModal(); } catch { }
  try { document.body.appendChild(userEditModal); userEditModal.classList.add('modal-top'); } catch { }
  userEditModal.classList.remove('hidden');
  userEditModal.classList.add('show');
  userEditModal.setAttribute('aria-hidden', 'false');
  try { userEditModal.style.display = 'flex'; document.documentElement.classList.add('modal-open'); document.body.classList.add('modal-open'); } catch { }
  const bd = userEditModal.querySelector('.modal-backdrop');
  if (bd) { bd.style.display = 'block'; bd.style.pointerEvents = 'auto'; }
  try {
    let gbd = document.getElementById('admin-global-backdrop');
    if (!gbd) {
      gbd = document.createElement('div');
      gbd.id = 'admin-global-backdrop';
      document.body.appendChild(gbd);
    }
    gbd.classList.add('show');
  } catch { }
  try {
    if (userEditUsernameModal) {
      userEditUsernameModal.value = username || '';
      userEditUsernameModal.focus();
      userEditUsernameModal.select?.();
    }
  } catch { }
}
function closeUserEditModal() {
  if (!userEditModal) return;
  try { userEditModal.classList.remove('modal-top'); } catch { }
  userEditModal.classList.add('hidden');
  userEditModal.classList.remove('show');
  userEditModal.setAttribute('aria-hidden', 'true');
  try { userEditModal.style.display = 'none'; document.documentElement.classList.remove('modal-open'); document.body.classList.remove('modal-open'); } catch { }
  try {
    const anyOpen = document.querySelector(
      '#tools-modal.show, #admin-pass-modal.show, #proveedores-modal.show, #prod-modal.show, #ingreso-modal.show, #users-modal.show, #user-new-modal.show, #user-edit-modal.show, #user-pass-modal.show, #pos-realtime-modal.show'
    );
    if (!anyOpen) {
      document.getElementById('admin-global-backdrop')?.classList.remove('show');
    }
  } catch { }
}
usersClose?.addEventListener('click', closeUsersModal);
usersClose2?.addEventListener('click', closeUsersModal);
usersRefresh?.addEventListener('click', loadUsers);
const userPassModal = document.getElementById('user-pass-modal');
const userPassClose = document.getElementById('user-pass-close');
const userPassCancel = document.getElementById('user-pass-cancel');
const userPassOk = document.getElementById('user-pass-ok');
const userPassNew = document.getElementById('user-pass-new');
const userPassToggle = document.getElementById('user-pass-toggle');
let userPassTargetId = null; let userPassTargetName = '';
function openUserPassModal(id, uname) {
  userPassTargetId = id; userPassTargetName = uname || '';
  if (!userPassModal) return;
  try { closeToolsModal(); } catch { }
  try { closeUsersModal(); } catch { }
  try { document.body.appendChild(userPassModal); userPassModal.classList.add('modal-top'); } catch { }
  userPassModal.classList.remove('hidden'); userPassModal.classList.add('show'); userPassModal.setAttribute('aria-hidden', 'false');
  try { userPassModal.style.display = 'flex'; document.documentElement.classList.add('modal-open'); document.body.classList.add('modal-open'); } catch { }
  const bd = userPassModal.querySelector('.modal-backdrop'); if (bd) { bd.style.display = 'block'; bd.style.pointerEvents = 'auto'; }
  try { let gbd = document.getElementById('admin-global-backdrop'); if (!gbd) { gbd = document.createElement('div'); gbd.id = 'admin-global-backdrop'; document.body.appendChild(gbd); } gbd.classList.add('show'); } catch { }
  try { userPassNew?.focus(); userPassNew?.select?.(); } catch { }
}
function closeUserPassModal() {
  if (!userPassModal) return;
  try { userPassModal.classList.remove('modal-top'); } catch { }
  userPassModal.classList.add('hidden'); userPassModal.classList.remove('show'); userPassModal.setAttribute('aria-hidden', 'true');
  try { userPassModal.style.display = 'none'; document.documentElement.classList.remove('modal-open'); document.body.classList.remove('modal-open'); } catch { }
  try {
    const anyOpen = document.querySelector(
      '#tools-modal.show, #admin-pass-modal.show, #proveedores-modal.show, #prod-modal.show, #ingreso-modal.show, #users-modal.show, #user-new-modal.show, #user-edit-modal.show, #user-pass-modal.show, #pos-realtime-modal.show'
    );
    if (!anyOpen) {
      document.getElementById('admin-global-backdrop')?.classList.remove('show');
    }
  } catch { }
}

const posRealtimeBtn = document.getElementById('btn-pos-realtime');
const posRealtimeModal = document.getElementById('pos-realtime-modal');
const posRealtimeClose = document.getElementById('pos-realtime-close');
const posRealtimeClose2 = document.getElementById('pos-realtime-close2');
const posRealtimeSummary = document.getElementById('pos-realtime-summary');
const posRealtimeRefresh = document.getElementById('pos-realtime-refresh');
const posRealtimeBack = document.getElementById('pos-realtime-back');
const posRealtimeEmployeesTbody = document.getElementById('pos-realtime-tbody');
const posRealtimeTicketsTbody = document.getElementById('pos-realtime-tickets-tbody');
const posRealtimeProductsTbody = document.getElementById('pos-realtime-products-tbody');
const posRealtimeProductsTotal = document.getElementById('pos-realtime-products-total');
let posRealtimeTimer = null;
let posRealtimeEscHandler = null;
let posRealtimeNumberFormatter = null;
let posRealtimeView = 'employees';
let posRealtimeCajaId = null;
let posRealtimeUserName = '';
let posRealtimeTicketNum = null;
function posRealtimeFmt(num) {
  const n = Number(num || 0) || 0;
  try {
    if (!posRealtimeNumberFormatter) {
      posRealtimeNumberFormatter = new Intl.NumberFormat('es-AR', { style: 'currency', currency: 'ARS', maximumFractionDigits: 2 });
    }
    return posRealtimeNumberFormatter.format(n);
  } catch {
    try {
      return '$' + n.toFixed(2);
    } catch {
      return '$' + String(n || 0);
    }
  }
}
function posRealtimeSetView(view) {
  posRealtimeView = view;
}
async function posRealtimeLoadEmployees() {
  if (!posRealtimeEmployeesTbody) return;
  try {
    if (posRealtimeSummary) posRealtimeSummary.textContent = 'Cargando empleados activos…';
    const data = await get('/api/caja/status');
    const caja = data && data.caja && data.caja.abierta !== false ? data.caja : (data && data.abierta && data.caja ? data.caja : null);
    if (!data || !data.ok || !caja) {
      posRealtimeEmployeesTbody.innerHTML = `<tr><td colspan="2" style="padding:10px; text-align:center; opacity:.8;">Sin empleados activos ahora mismo</td></tr>`;
      if (posRealtimeSummary) posRealtimeSummary.textContent = 'No hay ninguna caja abierta en este momento.';
      posRealtimeCajaId = null;
      posRealtimeUserName = '';
      return;
    }
    const inicio = caja.inicio_local || caja.inicio_at || '—';
    const trans = caja.transcurrido_hm || '';
    const user = caja.user_name || '—';
    posRealtimeEmployeesTbody.innerHTML = `
      <tr data-caja-id="${caja.id}" data-user-name="${String(user).replace(/"/g, '&quot;')}">
        <td>${user}</td>
        <td style="text-align:right;">${inicio}</td>
      </tr>
    `;
    if (posRealtimeSummary) {
      posRealtimeSummary.textContent = `Empleado activo: ${user} — Caja #${caja.id} iniciada ${inicio}`;
    }
  } catch (e) {
    try { console.error('posRealtimeLoadEmployees', e); } catch { }
    posRealtimeEmployeesTbody.innerHTML = `<tr><td colspan="2" style="padding:10px; text-align:center; opacity:.8;">No se pudieron cargar los empleados activos.</td></tr>`;
    if (posRealtimeSummary) posRealtimeSummary.textContent = 'Error al cargar empleados activos.';
    posRealtimeCajaId = null;
    posRealtimeUserName = '';
  }
}
async function posRealtimeLoadTickets(cajaId) {
  const cid = Number(cajaId || posRealtimeCajaId || 0);
  if (!cid || !posRealtimeTicketsTbody) return;
  try {
    if (posRealtimeSummary) posRealtimeSummary.textContent = 'Cargando tickets del empleado…';
    const raw = await get(`/api/caja/tickets/${encodeURIComponent(cid)}`);
    const list = Array.isArray(raw) ? raw : (Array.isArray(raw?.tickets) ? raw.tickets : []);
    if (!list.length) {
      posRealtimeTicketsTbody.innerHTML = `<tr><td colspan="4" style="padding:10px; text-align:center; opacity:.8;">Sin tickets registrados aún para esta caja</td></tr>`;
      const name = posRealtimeUserName || '—';
      if (posRealtimeSummary) posRealtimeSummary.textContent = `Empleado: ${name} — Caja #${cid} sin tickets todavía.`;
      return;
    }
    let total = 0;
    const filterUser = document.getElementById('pos-realtime-filter-user')?.value.toLowerCase() || '';
    const filterHour = document.getElementById('pos-realtime-filter-hour')?.value.toLowerCase() || '';

    const filtered = list.filter(t => {
      const u = String(t.user_name || t.user || posRealtimeUserName || '').toLowerCase();
      const f = String(t.fecha_local || t.fecha || '').toLowerCase();
      return u.includes(filterUser) && f.includes(filterHour);
    });

    const rows = filtered.map(t => {
      const num = t.numero;
      const fecha = t.fecha_local || t.fecha || '';
      const pago = String(t.metodo_pago || t.metodo || t.medio_pago || t.medio || '').toUpperCase() || '—';
      const monto = Number(t.total || t.monto || 0) || 0;
      total += monto;
      return `
        <tr data-num="${num}">
          <td>#${num}</td>
          <td>${fecha}</td>
          <td>${pago}</td>
          <td style="text-align:right;">${posRealtimeFmt(monto)}</td>
        </tr>
      `;
    }).join('');
    posRealtimeTicketsTbody.innerHTML = rows;
    const name = posRealtimeUserName || '—';
    if (posRealtimeSummary) {
      const count = filtered.length;
      posRealtimeSummary.textContent = `Empleado: ${name} — Caja #${cid} — Tickets: ${count} — Total: ${posRealtimeFmt(total)}`;
    }
  } catch (e) {
    try { console.error('posRealtimeLoadTickets', e); } catch { }
    posRealtimeTicketsTbody.innerHTML = `<tr><td colspan="4" style="padding:10px; text-align:center; opacity:.8;">No se pudieron cargar los tickets.</td></tr>`;
    if (posRealtimeSummary) posRealtimeSummary.textContent = 'Error al cargar tickets del empleado.';
  }
}
async function posRealtimeLoadTicketProductos(numero) {
  const n = Number(numero || posRealtimeTicketNum || 0);
  if (!n || !posRealtimeProductsTbody) return;
  try {
    if (posRealtimeProductsTotal) posRealtimeProductsTotal.textContent = '';
    if (posRealtimeSummary) posRealtimeSummary.textContent = 'Cargando productos del ticket…';
    const data = await get(`/api/tickets/${encodeURIComponent(n)}`);
    if (!data) {
      posRealtimeProductsTbody.innerHTML = `<tr><td colspan="5" style="padding:10px; text-align:center; opacity:.8;">Ticket no encontrado</td></tr>`;
      if (posRealtimeSummary) posRealtimeSummary.textContent = 'Ticket no encontrado.';
      if (posRealtimeProductsTotal) posRealtimeProductsTotal.textContent = 'Total del ticket: —';
      return;
    }
    const items = Array.isArray(data.items) ? data.items : [];
    if (!items.length) {
      posRealtimeProductsTbody.innerHTML = `<tr><td colspan="5" style="padding:10px; text-align:center; opacity:.8;">Sin productos en este ticket</td></tr>`;
      const sumEmpty = Number(data.total || data.total_venta || 0) || 0;
      if (posRealtimeProductsTotal) posRealtimeProductsTotal.textContent = `Total del ticket: ${posRealtimeFmt(sumEmpty)}`;
    } else {
      let total = 0;
      const rows = items.map(it => {
        const codigo = String(it.codigo || '').toUpperCase();
        const nombre = it.nombre || it.producto_nombre || '';
        const qty = Number(it.qty || it.cantidad || 0) || 0;
        const precio = Number(it.precio || 0) || 0;
        const sub = qty * precio;
        total += sub;
        return `
          <tr>
            <td>${codigo}</td>
            <td>${nombre}</td>
            <td style="text-align:right;">${qty.toLocaleString('es-AR')}</td>
            <td style="text-align:right;">${posRealtimeFmt(precio)}</td>
            <td style="text-align:right;">${posRealtimeFmt(sub)}</td>
          </tr>
        `;
      }).join('');
      posRealtimeProductsTbody.innerHTML = rows;
      const sum = total || Number(data.total || data.total_venta || 0) || 0;
      const user = data.user || data.empleado || posRealtimeUserName || '—';
      const fecha = data.fecha_local || data.fecha || '—';
      if (posRealtimeSummary) {
        posRealtimeSummary.textContent = `Ticket #${data.numero || n} — ${fecha} — Usuario: ${user} — Total: ${posRealtimeFmt(sum)}`;
      }
      if (posRealtimeProductsTotal) {
        posRealtimeProductsTotal.textContent = `Total del ticket: ${posRealtimeFmt(sum)}`;
      }
    }
  } catch (e) {
    try { console.error('posRealtimeLoadTicketProductos', e); } catch { }
    posRealtimeProductsTbody.innerHTML = `<tr><td colspan="5" style="padding:10px; text-align:center; opacity:.8;">No se pudieron cargar los productos.</td></tr>`;
    if (posRealtimeSummary) posRealtimeSummary.textContent = 'Error al cargar productos del ticket.';
    if (posRealtimeProductsTotal) posRealtimeProductsTotal.textContent = 'Total del ticket: —';
  }
}
function openPosRealtimeModal() {
  if (!posRealtimeModal) return;
  posRealtimeCajaId = null;
  posRealtimeUserName = '';
  posRealtimeTicketNum = null;
  posRealtimeSetView('employees');
  posRealtimeModal.classList.remove('hidden');
  posRealtimeModal.classList.add('show');
  posRealtimeModal.setAttribute('aria-hidden', 'false');
  try {
    posRealtimeModal.style.display = 'flex';
    document.documentElement.classList.add('modal-open');
    document.body.classList.add('modal-open');
  } catch { }
  const bd = posRealtimeModal.querySelector('.modal-backdrop');
  if (bd) {
    bd.style.display = 'block';
    bd.style.pointerEvents = 'auto';
  }
  try {
    let gbd = document.getElementById('admin-global-backdrop');
    if (!gbd) {
      gbd = document.createElement('div');
      gbd.id = 'admin-global-backdrop';
      document.body.appendChild(gbd);
    }
    gbd.classList.add('show');
  } catch { }
  if (posRealtimeEscHandler) {
    try { window.removeEventListener('keydown', posRealtimeEscHandler, true); } catch { }
  }
  posRealtimeEscHandler = (e) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      closePosRealtimeModal();
    }
  };
  try { window.addEventListener('keydown', posRealtimeEscHandler, true); } catch { }

  const fUser = document.getElementById('pos-realtime-filter-user');
  const fHour = document.getElementById('pos-realtime-filter-hour');
  if (fUser && !fUser._ev) {
    fUser._ev = true;
    fUser.addEventListener('input', () => posRealtimeLoadTickets());
  }
  if (fHour && !fHour._ev) {
    fHour._ev = true;
    fHour.addEventListener('input', () => posRealtimeLoadTickets());
  }

  posRealtimeLoadEmployees();
  if (posRealtimeTimer) {
    try { clearInterval(posRealtimeTimer); } catch { }
    posRealtimeTimer = null;
  }
  try {
    posRealtimeTimer = setInterval(() => {
      if (posRealtimeView === 'employees') {
        posRealtimeLoadEmployees();
      } else if (posRealtimeView === 'tickets') {
        posRealtimeLoadTickets();
      }
    }, 5000);
  } catch {
    posRealtimeTimer = null;
  }
}
function closePosRealtimeModal() {
  if (!posRealtimeModal) return;
  posRealtimeModal.classList.add('hidden');
  posRealtimeModal.classList.remove('show');
  posRealtimeModal.setAttribute('aria-hidden', 'true');
  try {
    posRealtimeModal.style.display = 'none';
    document.documentElement.classList.remove('modal-open');
    document.body.classList.remove('modal-open');
  } catch { }
  const bd = posRealtimeModal.querySelector('.modal-backdrop');
  if (bd) {
    bd.style.display = 'none';
    bd.style.pointerEvents = 'none';
  }
  if (posRealtimeTimer) {
    try { clearInterval(posRealtimeTimer); } catch { }
    posRealtimeTimer = null;
  }
  if (posRealtimeEscHandler) {
    try { window.removeEventListener('keydown', posRealtimeEscHandler, true); } catch { }
    posRealtimeEscHandler = null;
  }
  try {
    const anyOpen = document.querySelector(
      '#tools-modal.show, #admin-pass-modal.show, #proveedores-modal.show, #prod-modal.show, #ingreso-modal.show, #users-modal.show, #user-new-modal.show, #user-edit-modal.show, #user-pass-modal.show, #pos-realtime-modal.show'
    );
    if (!anyOpen) {
      document.getElementById('admin-global-backdrop')?.classList.remove('show');
    }
  } catch { }
}

if (posRealtimeBtn && posRealtimeModal) {
  posRealtimeBtn.addEventListener('click', (e) => {
    try {
      e.preventDefault();
      e.stopPropagation();
    } catch { }
    openPosRealtimeModal();
  });
}
if (posRealtimeClose) {
  posRealtimeClose.addEventListener('click', (e) => {
    try {
      e.preventDefault();
      e.stopPropagation();
    } catch { }
    closePosRealtimeModal();
  });
}
if (posRealtimeClose2) {
  posRealtimeClose2.addEventListener('click', (e) => {
    try {
      e.preventDefault();
      e.stopPropagation();
    } catch { }
    closePosRealtimeModal();
  });
}
if (posRealtimeRefresh) {
  posRealtimeRefresh.addEventListener('click', (e) => {
    try {
      e.preventDefault();
      e.stopPropagation();
    } catch { }
    if (posRealtimeView === 'employees') posRealtimeLoadEmployees();
    else if (posRealtimeView === 'tickets') posRealtimeLoadTickets();
    else if (posRealtimeView === 'products') posRealtimeLoadTicketProductos();
  });
}
if (posRealtimeBack) {
  posRealtimeBack.addEventListener('click', (e) => {
    try {
      e.preventDefault();
      e.stopPropagation();
    } catch { }
    if (posRealtimeView === 'products') {
      posRealtimeSetView('tickets');
    } else if (posRealtimeView === 'tickets') {
      posRealtimeSetView('employees');
    }
  });
}
if (posRealtimeModal) {
  posRealtimeModal.addEventListener('click', (e) => {
    const t = e.target;
    if (t && t.classList && t.classList.contains('modal-backdrop')) {
      closePosRealtimeModal();
    }
  });
}
if (posRealtimeEmployeesTbody && !posRealtimeEmployeesTbody.dataset.bound) {
  posRealtimeEmployeesTbody.dataset.bound = '1';
  posRealtimeEmployeesTbody.addEventListener('click', (e) => {
    const tr = e.target && e.target.closest ? e.target.closest('tr[data-caja-id]') : null;
    if (!tr) return;
    const cid = tr.getAttribute('data-caja-id');
    const uname = tr.getAttribute('data-user-name') || '';
    if (!cid) return;
    posRealtimeCajaId = Number(cid) || null;
    posRealtimeUserName = uname || '';
    posRealtimeTicketNum = null;
    posRealtimeSetView('tickets');
    posRealtimeLoadTickets(cid);
  });
}
if (posRealtimeTicketsTbody && !posRealtimeTicketsTbody.dataset.bound) {
  posRealtimeTicketsTbody.dataset.bound = '1';
  posRealtimeTicketsTbody.addEventListener('click', (e) => {
    const tr = e.target && e.target.closest ? e.target.closest('tr[data-num]') : null;
    if (!tr) return;
    const num = tr.getAttribute('data-num');
    if (!num) return;
    posRealtimeTicketNum = Number(num) || null;
    posRealtimeSetView('products');
    posRealtimeLoadTicketProductos(num);
  });
}
userPassToggle?.addEventListener('click', () => {
  try {
    const show = userPassNew?.type === 'password';
    if (!userPassNew) return;
    userPassNew.type = show ? 'text' : 'password';
    userPassToggle.classList.toggle('showing', !show);
    userPassToggle.setAttribute('aria-label', show ? 'Ocultar contraseña' : 'Mostrar contraseña');
  } catch { }
});
if (userNewOpenBtn) userNewOpenBtn.addEventListener('click', openUserNewModal);
usersModal?.addEventListener('click', (e) => {
  const t = e.target;
  if (t && (t.id === 'user-new-open' || t.closest?.('#user-new-open'))) {
    openUserNewModal();
  }
});
userNewClose?.addEventListener('click', closeUserNewModal);
userNewCancel?.addEventListener('click', closeUserNewModal);
userNewOk?.addEventListener('click', createUser);
userEditClose?.addEventListener('click', closeUserEditModal);
userEditCancel?.addEventListener('click', closeUserEditModal);
userEditOk?.addEventListener('click', async () => {
  const id = userEditTargetId;
  const uname = String(userEditUsernameModal?.value || '').trim();
  if (!id || !uname) { return showToast('Ingresá un nombre de usuario'); }
  await updateUserName(id, uname);
  if (userEditUsernameModal) userEditUsernameModal.value = '';
  closeUserEditModal();
});
userPassClose?.addEventListener('click', closeUserPassModal);
userPassCancel?.addEventListener('click', closeUserPassModal);
userPassOk?.addEventListener('click', async () => { const id = userPassTargetId; const pass = String(userPassNew?.value || '').trim(); if (!id || !pass) return showToast('Ingresá nueva contraseña'); await setPass(id, pass); userPassNew.value = ''; closeUserPassModal(); });

if (usersListEl) {
  usersListEl.addEventListener('click', (e) => {
    const t = e.target; const btn = t?.closest ? t.closest('button') : null;
    const action = btn?.getAttribute('data-action'); const id = btn?.getAttribute('data-user-id');
    if (!action || !id) return;
    if (action === 'delete-user') { deleteUser(id); return; }
    if (action === 'change-pass') {
      const uname = btn?.getAttribute('data-username') || '';
      openUserPassModal(id, uname);
      return;
    }
    if (action === 'edit-user') {
      const uname = btn?.getAttribute('data-username') || '';
      openUserEditModal(id, uname);
      return;
    }
  });
}

// Fallback: delegación global para asegurar apertura de modales
document.addEventListener('click', (e) => {
  try {
    const newBtn = e.target?.closest ? e.target.closest('#user-new-open') : null;
    if (newBtn) { e.preventDefault(); openUserNewModal(); return; }
    const passBtn = e.target?.closest ? e.target.closest('button[data-action="change-pass"]') : null;
    if (passBtn) { e.preventDefault(); const id = passBtn.getAttribute('data-user-id'); const uname = passBtn.getAttribute('data-username') || ''; openUserPassModal(id, uname); }
  } catch { }
}, true);


/* Defensa: evitar keydown globales asesinos de inputs */
document.addEventListener('keydown', (e) => {
  // Si el target es un input/textarea/select, no bloqueamos escribir
  const el = e.target;
  const isField = /^(INPUT|TEXTAREA|SELECT)$/.test(el?.tagName);
  if (!isField) return;
  // Nunca hacemos preventDefault acá para que puedas tipear siempre
}, true);

/* Init */
async function clearAllTicketsFromTools() {
  const ok = await adminConfirm('¿Borrar todos los tickets, cajas y arqueos?\n\nSe generará automáticamente un archivo de respaldo con las estadísticas actuales.', 'Generar Backup y Borrar');
  if (!ok) return;

  // Auto-backup logic
  try {
    showToast('Generando respaldo de estadísticas...', 3000);
    let tks = [];
    if (typeof window.POS_stats_loadTickets === 'function') {
      tks = await window.POS_stats_loadTickets();
    } else {
      const r = await fetch('/api/tickets?limit=all', { credentials: 'include' });
      if (r.ok) {
        const d = await r.json();
        tks = Array.isArray(d) ? d : (d.tickets || []);
      }
    }

    if (tks && tks.length > 0 && typeof window.POS_stats_exportExcel === 'function') {
      await window.POS_stats_exportExcel(tks);
      // Wait a moment for download to start
      await new Promise(r => setTimeout(r, 1500));
    } else {
      console.warn('Backup warning: missed data or export function');
    }
  } catch (e) {
    console.error('Auto-backup failed:', e);
    showToast('Error en backup automático, continuando...');
  }
  const btn = document.getElementById('btn-clear-tickets');
  try {
    const progressWrap = document.getElementById('clear-tickets-progress');
    const bar = progressWrap ? progressWrap.querySelector('.clear-progress-bar') : null;
    let rafId = 0;
    let startedAt = 0;
    let barEl = null;
    if (bar) {
      bar.innerHTML = '';
      barEl = document.createElement('div');
      barEl.style.width = '0%';
      barEl.style.height = '100%';
      barEl.style.borderRadius = '999px';
      barEl.style.background = 'linear-gradient(90deg, var(--primary), color-mix(in oklab, var(--primary) 60%, #22c55e))';
      bar.appendChild(barEl);
    }
    const animate = (ts) => {
      if (!startedAt) startedAt = ts || performance.now();
      const elapsed = (ts || performance.now()) - startedAt;
      let pct = 0;
      if (elapsed < 400) pct = (elapsed / 400) * 35;
      else if (elapsed < 1600) pct = 35 + ((elapsed - 400) / 1200) * 50;
      else pct = 85;
      if (barEl) barEl.style.width = Math.max(0, Math.min(100, pct)) + '%';
      rafId = requestAnimationFrame(animate);
    };
    if (progressWrap) {
      progressWrap.classList.remove('hidden');
    }
    if (btn) {
      btn.disabled = true;
    }
    rafId = requestAnimationFrame(animate);
    try {
      const now = String(Date.now());
      localStorage.setItem('pos_cleared_tickets', now);
      localStorage.setItem('pos_last_clear_ts', now);
    } catch { }
    await fetch('/api/turnos/cerrar/forzar', { method: 'POST', credentials: 'include', headers: { 'x-admin-gate': '1' } }).catch(() => null);
    const r = await fetch('/api/admin/dev/clear-tickets', { method: 'POST', credentials: 'include', headers: { 'x-admin-gate': '1' } });
    const j = await r.json().catch(() => ({}));
    if (r.ok && j && j.ok) {
      if (barEl) barEl.style.width = '100%';
      setTimeout(() => {
        if (progressWrap) progressWrap.classList.add('hidden');
        if (btn) btn.disabled = false;
      }, 400);
      try {
        try { window.clearAllArqueosLocal?.(); } catch { }
        try { window.clearAllArqueosLocalStats?.(); } catch { }
        try {
          localStorage.removeItem('pos_arqueos_pendientes');
          localStorage.removeItem('pos_arqueos_detalle');
          const keys = Object.keys(localStorage);
          for (const k of keys) {
            if (k && k.startsWith('pos_arqueo_nota_')) {
              try { localStorage.removeItem(k); } catch { }
            }
          }
        } catch { }
      } catch { }
      showToast('Tickets, cajas y arqueos borrados. POS reiniciado a Nº 1.');
      try {
        const tm = document.getElementById('tickets-modal');
        if (tm) {
          const tbody = document.getElementById('tickets-tbody');
          if (tbody) tbody.innerHTML = `<tr><td colspan="6" style="padding:12px" class="muted">Sin tickets</td></tr>`;
          tm.classList.add('hidden');
          tm.classList.remove('show');
          tm.style.display = 'none';
          tm.setAttribute('aria-hidden', 'true');
        }
      } catch { }
    } else {
      showToast('Error al borrar tickets.');
    }
    try {
      if (rafId) cancelAnimationFrame(rafId);
    } catch { }
    if (progressWrap) {
      try {
        const inner = progressWrap.querySelector('.clear-progress-bar > div');
        if (inner) inner.style.width = '0%';
        progressWrap.classList.add('hidden');
      } catch { }
    }
    if (btn) btn.disabled = false;
  } catch (e) {
    showToast('Error al borrar tickets.');
  }
}
try { window.clearAllTicketsFromTools = clearAllTicketsFromTools; } catch { }

document.addEventListener('DOMContentLoaded', async () => {
  await ensureAdminSession();
  await cargarTabla(true);
  try { await loadCategorias(); } catch { }
  try { await loadStockAlertData(); } catch { }
  const cont = document.querySelector('.card--productos .table-container');
  cont?.addEventListener('scroll', () => {
    const nearBottom = cont.scrollTop + cont.clientHeight >= cont.scrollHeight - 100;
    if (nearBottom) cargarTabla(false);
  });
  window.addEventListener('resize', () => fillUntilScrollable());
  fillUntilScrollable();
  setTimeout(unfreezeUI, 50);

  try {
    const btn = document.getElementById('btn-clear-tickets');
    if (btn) {
      btn.addEventListener('click', clearAllTicketsFromTools);
    }
  } catch { }

  try {
    const btnGen = document.getElementById('btn-gen-tickets');
    if (btnGen) {
      btnGen.addEventListener('click', async () => {
        const ok = await confirmOverlay('¿Generar 10.000 tickets de prueba?');
        if (!ok) return;
        try {
          btnGen.disabled = true;
          const res = await fetch('/api/admin/dev/generate-tickets', {
            method: 'POST',
            credentials: 'include',
            headers: {
              'Content-Type': 'application/json',
              'x-admin-gate': '1'
            },
            body: JSON.stringify({ count: 10000 })
          });
          const j = await res.json().catch(() => ({}));
          if (res.ok && j && j.ok) {
            showToast(`Generados ${j.generated || 10000} tickets de prueba.`);
          } else if (j && j.error === 'CAJA_CERRADA') {
            showToast('No hay caja abierta. Abrí una caja en el POS y volv&eacute; a intentar.');
          } else {
            showToast('Error al generar tickets de prueba.');
          }
        } catch (e) {
          showToast('Error al generar tickets de prueba.');
        } finally {
          btnGen.disabled = false;
        }
      });
    }
  } catch { }

  try {
    const btnReset = document.getElementById('btn-reset-stock');
    if (btnReset) {
      btnReset.addEventListener('click', async () => {
        const ok = await adminConfirm('¿Resetear stock de todos los productos a 0?', 'Resetear');
        if (!ok) return;
        try {
          const r = await fetch('/api/admin/productos/reset-stock', { method: 'POST', credentials: 'include' });
          const j = await r.json().catch(() => ({}));
          if (r.ok && j.ok) {
            showToast('Stock reseteado a 0');
            await cargarTabla(true);
          } else {
            showToast('No se pudo resetear stock');
          }
        } catch {
          showToast('Error al resetear stock');
        }
      });
    }
  } catch { }

  try {
    const alertsBtn = document.getElementById('btn-alerts');
    const alertsBadge = document.getElementById('alerts-count');
    const alertsModal = document.getElementById('alerts-modal');
    const alertsClose = document.getElementById('alerts-close');
    const alertsList = document.getElementById('alerts-list');
    const alertViewModal = document.getElementById('alert-view-modal');
    const alertViewClose = document.getElementById('alert-view-close');
    const alertViewBody = document.getElementById('alert-view-body');

    function esc(s) { return String(s || '').replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;", "'": "&#39;" }[c] || c)); }

    function pad(n) { return String(n).padStart(2, '0'); }
    function formatDMY(ts) {
      try {
        const d = new Date(String(ts || '').replace(' ', 'T'));
        const dd = pad(d.getDate());
        const mm = pad(d.getMonth() + 1);
        const yy = String(d.getFullYear());
        const hh = pad(d.getHours());
        const mi = pad(d.getMinutes());
        return `${dd}/${mm}/${yy} ${hh}:${mi}`;
      } catch { return String(ts || ''); }
    }
    async function fetchAlerts() {
      try {
        const r = await fetch('/api/admin/alerts', { credentials: 'include' });
        const j = await r.json().catch(() => ({ alerts: [] }));
        const rows = Array.isArray(j?.alerts) ? j.alerts : [];
        if (alertsBadge) { const n = rows.length; alertsBadge.textContent = String(n); alertsBadge.classList.toggle('hidden', n <= 0); }
        if (alertsList) {
          alertsList.innerHTML = rows.map(a => {
            const ts = a.created_at || '';
            const fecha = ts ? formatDMY(ts) : ts;
            const cellStyle = 'style="white-space:nowrap; overflow:visible; text-overflow:clip;"';
            return `<tr data-id="${a.id}">
              <td ${cellStyle}>${a.id}</td>
              <td ${cellStyle}>${a.ticket_num}</td>
              <td ${cellStyle}>${a.username || '—'}</td>
              <td ${cellStyle}>${a.turno_id || '—'}</td>
              <td ${cellStyle}>${fecha}</td>
              <td ${cellStyle}>
                <button class="btn btn-ghost alert-view" data-id="${a.id}">Ver</button>
                <button class="btn btn-ghost alert-del" data-id="${a.id}">Eliminar</button>
              </td>
            </tr>`;
          }).join('');
          alertsList._rowsCache = rows;
        }
      } catch { }
    }

    function openAlerts() {
      const m = alertsModal; if (!m) return;
      m.classList.remove('hidden');
      m.classList.add('show');
      m.setAttribute('aria-hidden', 'false');
      try {
        m.style.display = 'flex';
        m.style.visibility = 'visible';
        m.style.opacity = '1';
        m.style.zIndex = '1000000';
        try { document.documentElement.classList.add('modal-open'); document.body.classList.add('modal-open'); } catch { }
        let bd = m.querySelector('.modal-backdrop');
        if (!bd) { bd = document.createElement('div'); bd.className = 'modal-backdrop'; m.insertBefore(bd, m.firstChild); }
        bd.style.display = 'block'; bd.style.pointerEvents = 'auto'; bd.style.zIndex = '999999';
        try {
          const kids = Array.from(m.children);
          const card = kids.find(el => !el.classList.contains('modal-backdrop'));
          if (card) { card.style.zIndex = '1000001'; card.style.position = 'relative'; card.style.pointerEvents = 'auto'; }
        } catch { }
      } catch { }
    }
    function closeAlerts() {
      const m = alertsModal; if (!m) return;
      m.classList.add('hidden');
      m.classList.remove('show');
      m.setAttribute('aria-hidden', 'true');
      try { m.style.display = 'none'; } catch { }
      try { document.documentElement.classList.remove('modal-open'); document.body.classList.remove('modal-open'); } catch { }
      try { const bd = m.querySelector('.modal-backdrop'); if (bd) { bd.style.display = 'none'; bd.style.pointerEvents = 'none'; } } catch { }
    }
    function renderBeforeAfter(row) {
      if (!alertViewModal || !alertViewBody) return;
      let b = {}; let a = {};
      try { b = JSON.parse(row.before_json || '{}'); } catch { }
      try { a = JSON.parse(row.after_json || '{}'); } catch { }
      const fmt = (n) => `$ ${Number(n || 0).toLocaleString('es-AR')}`;
      const bi = Array.isArray(b.ITEMS) ? b.ITEMS : Array.isArray(b.items) ? b.items : [];
      const ai = Array.isArray(a.ITEMS) ? a.ITEMS : Array.isArray(a.items) ? a.items : [];
      const getQty = (it) => Number(it.QTY ?? it.cantidad ?? it.qty ?? 0);
      const getPrecio = (it) => Number(it.PRECIO ?? it.precio ?? 0);
      const getCode = (it) => String(it.CODIGO ?? it.codigo ?? '');
      const getName = (it) => String(it.NOMBRE ?? it.nombre ?? '');
      const subtotalCalc = (it) => Number(it.subtotal ?? (getPrecio(it) * getQty(it)));
      const totalBefore = (typeof b.TOTAL !== 'undefined' ? Number(b.TOTAL) : (bi.reduce((acc, it) => acc + subtotalCalc(it), 0)));
      const totalAfter = (typeof a.TOTAL !== 'undefined' ? Number(a.TOTAL) : (ai.reduce((acc, it) => acc + subtotalCalc(it), 0)));
      const metodo = (a.METODO_PAGO ?? a.metodo_pago ?? b.METODO_PAGO ?? b.metodo_pago ?? '').toString().trim();
      const metodoFmt = metodo ? esc(metodo) : '—';
      const totalHdr = (totalAfter > 0 ? totalAfter : totalBefore);
      const head = `
        <div style="display:flex;align-items:center;justify-content:space-between;padding:12px 0 16px 0;border-bottom:1px solid rgba(255,255,255,.12)">
          <div style="font-weight:900;font-size:18px">Ticket Nº ${esc(String(row.ticket_num || b.NUMERO || a.NUMERO || '—'))}</div>
          <div style="display:flex;gap:18px">
            <div><span style="opacity:.7">Método:</span> <b>${metodoFmt}</b></div>
            <div><span style="opacity:.7">Total:</span> <b>${fmt(totalHdr)}</b></div>
          </div>
        </div>`;
      const cardStyle = "padding:12px;border:1px solid rgba(255,255,255,.12);border-radius:12px;background:rgba(255,255,255,.03)";
      const tableHead = '<thead><tr><th>Código</th><th>Nombre</th><th style="text-align:right">Cant</th><th style="text-align:right">Precio</th><th style="text-align:right">Subtotal</th></tr></thead>';
      const beforeTable = `
        <div class="card" style="${cardStyle}">
          <h4 style="margin:0 0 8px 0">Antes</h4>
          <table style="width:100%">${tableHead}<tbody>
            ${bi.map(it => `<tr><td style="word-break:break-word">${esc(getCode(it))}</td><td style="word-break:break-word">${esc(getName(it))}</td><td style="text-align:right">${getQty(it)}</td><td style="text-align:right">${fmt(getPrecio(it))}</td><td style="text-align:right">${fmt(subtotalCalc(it))}</td></tr>`).join('')}
          </tbody></table>
          <div style="text-align:right;font-weight:800;margin-top:8px">Total: ${fmt(totalBefore)}</div>
        </div>`;
      const afterTable = `
        <div class="card" style="${cardStyle}">
          <h4 style="margin:0 0 8px 0">Después</h4>
          <table style="width:100%">${tableHead}<tbody>
            ${ai.map(it => `<tr><td style="word-break:break-word">${esc(getCode(it))}</td><td style="word-break:break-word">${esc(getName(it))}</td><td style="text-align:right">${getQty(it)}</td><td style="text-align:right">${fmt(getPrecio(it))}</td><td style="text-align:right">${fmt(subtotalCalc(it))}</td></tr>`).join('')}
          </tbody></table>
          <div style="text-align:right;font-weight:800;margin-top:8px">Total: ${fmt(totalAfter)}</div>
        </div>`;
      const actions = `
        <div style="display:flex;gap:10px;justify-content:flex-end;padding-top:14px">
          <button class="btn" id="alert-open-pos" data-num="${String(row.ticket_num || '')}">Abrir en POS</button>
          <button class="btn btn-ghost" id="alert-view-close2">Cerrar</button>
        </div>`;
      const html = `${head}<div style="display:grid;grid-template-columns:1fr 1fr;gap:12px">${beforeTable}${afterTable}</div>${actions}`;
      alertViewBody.innerHTML = html;
      alertViewModal.classList.remove('hidden');
      alertViewModal.classList.add('show');
      alertViewModal.setAttribute('aria-hidden', 'false');
      try {
        alertViewModal.style.display = 'flex';
        alertViewModal.style.visibility = 'visible';
        alertViewModal.style.opacity = '1';
        alertViewModal.style.zIndex = '1000002';
        let bd = alertViewModal.querySelector('.modal-backdrop');
        if (bd) { bd.style.display = 'block'; bd.style.pointerEvents = 'auto'; bd.style.zIndex = '1000001'; }
        const kids = Array.from(alertViewModal.children);
        const card = kids.find(el => !el.classList.contains('modal-backdrop'));
        if (card) { card.style.zIndex = '1000003'; card.style.position = 'relative'; card.style.pointerEvents = 'auto'; }
      } catch { }
      try {
        const btnOpen = document.getElementById('alert-open-pos');
        const btnClose = document.getElementById('alert-view-close2');
        btnOpen?.addEventListener('click', () => {
          const n = Number(btnOpen.dataset.num || 0);
          if (n > 0) {
            try {
              const back = new URL(location.href);
              back.searchParams.set('alert', String(row.id || ''));
              sessionStorage.setItem('pos_return_url', back.toString());
              sessionStorage.setItem('pos_open_ticket', String(n));
              const pos = new URL('/', location.origin);
              pos.searchParams.set('ticket', String(n));
              pos.searchParams.set('return', back.toString());
              location.href = pos.toString();
            } catch {
              try { sessionStorage.setItem('pos_open_ticket', String(n)); } catch { }
              location.href = '/';
            }
          }
        });
        btnClose?.addEventListener('click', () => { alertViewModal.classList.add('hidden'); alertViewModal.style.display = 'none'; });
      } catch { }
    }
    async function deleteAlert(id) {
      try {
        const r = await fetch(`/api/admin/alerts/${encodeURIComponent(id)}`, { method: 'DELETE', credentials: 'include' });
        await r.json().catch(() => ({}));
        await fetchAlerts();
      } catch { }
    }

    alertsBtn?.addEventListener('click', async () => { await fetchAlerts(); openAlerts(); });
    alertsClose?.addEventListener('click', () => closeAlerts());
    alertsModal?.addEventListener('click', (e) => { if (e.target && e.target.classList.contains('modal-backdrop')) closeAlerts(); });
    alertViewClose?.addEventListener('click', () => { if (alertViewModal) { alertViewModal.classList.add('hidden'); alertViewModal.setAttribute('aria-hidden', 'true'); try { alertViewModal.style.display = 'none'; } catch { } } });
    document.addEventListener('click', (e) => {
      const v = e.target.closest('.alert-view');
      if (v) {
        try { e.preventDefault(); e.stopPropagation(); e.stopImmediatePropagation?.(); } catch { }
        const id = Number(v.getAttribute('data-id') || 0);
        const rows = alertsList ? alertsList._rowsCache || [] : [];
        const row = rows.find(r => Number(r.id) === Number(id));
        if (row) renderBeforeAfter(row);
        return;
      }
      const d = e.target.closest('.alert-del');
      if (d) { const id = Number(d.getAttribute('data-id') || 0); deleteAlert(id); return; }
    });
    async function refreshAlertsCount() { try { await fetchAlerts(); } catch { } }
    refreshAlertsCount();
    try { if (!window.__alertsCountTimer) { window.__alertsCountTimer = setInterval(refreshAlertsCount, 20000); } } catch { }
    try {
      (async () => {
        const params = new URLSearchParams(location.search);
        const aid = Number(params.get('alert') || 0);
        if (aid > 0) {
          await fetchAlerts();
          openAlerts();
          const rows = alertsList ? alertsList._rowsCache || [] : [];
          const row = rows.find(r => Number(r.id) === aid);
          if (row) renderBeforeAfter(row);
          try {
            const url = new URL(location.href);
            url.searchParams.delete('alert');
            history.replaceState(null, '', url.toString());
          } catch { }
        }
      })();
    } catch { }
  } catch { }

  try {
    const m = document.getElementById('backups-modal');
    const btn = document.getElementById('btn-backups');
    const closeBtn = document.getElementById('bk-close');
    const genBtn = document.getElementById('bk-generate');
    const saveBtn = document.getElementById('bk-save');
    const editMaxBtn = document.getElementById('bk-max-edit');
    const saveMaxBtn = document.getElementById('bk-max-save');
    const cancelMaxBtn = document.getElementById('bk-max-cancel');
    const maxModal = document.getElementById('bk-max-modal');
    const maxCloseBtn = document.getElementById('bk-max-close');
    const importBtn = document.getElementById('bk-import-dbf');
    const fileInp = document.getElementById('bk-dbf-file');
    const openBtn = document.getElementById('bk-open');
    const hourInp = document.getElementById('bk-hour');
    const maxInp = document.getElementById('bk-max-inp');
    const maxCurrent = document.getElementById('bk-max-current');
    const tbody = document.getElementById('bk-list');
    const restoreBtn = document.getElementById('bk-restore');
    const cancelBkBtn = document.getElementById('bk-cancel');

    const fmtSize = (n) => { const s = Number(n || 0); if (s < 1024) return `${s} B`; if (s < 1024 * 1024) return `${(s / 1024).toFixed(1)} KB`; return `${(s / 1024 / 1024).toFixed(1)} MB`; };
    function afterBackupRestoreOk() {
      try { sessionStorage.clear(); } catch { }
      try { localStorage.clear(); } catch { }
      try { location.href = '/'; } catch { }
    }
    async function loadSettings() { try { const j = await get('/api/admin/backups/settings'); if (j?.hour && hourInp) hourInp.value = j.hour; if (j?.max) { try { maxInp.value = j.max; } catch { } try { maxCurrent.textContent = String(j.max); } catch { } } } catch { } }
    async function loadList() {
      try {
        const j = await get('/api/admin/backups');
        const rows = Array.isArray(j?.backups) ? j.backups : [];
        if (tbody) {
          tbody.innerHTML = rows.map(r =>
            `<tr>
              <td>${r.name}</td>
              <td>${r.created_local || r.mtime_local || ''}</td>
              <td style="text-align:right">${fmtSize(r.size)}</td>
              <td>
                <button class="btn" data-restore="${r.name}">Restaurar</button>
                <button class="btn danger" data-del="${r.name}">Eliminar</button>
              </td>
            </tr>`
          ).join('') || `<tr><td colspan="4" style="padding:12px;text-align:center;opacity:.7">Sin backups</td></tr>`;
        }
      } catch {
        if (tbody) tbody.innerHTML = `<tr><td colspan="4" style="padding:12px;text-align:center;opacity:.7">Error</td></tr>`;
      }
    }
    function open() {
      if (!m) return;
      m.classList.remove('hidden');
      m.classList.add('show');
      m.setAttribute('aria-hidden', 'false');
      try {
        m.style.display = 'flex';
        m.style.visibility = 'visible';
        m.style.opacity = '1';
        m.style.zIndex = '300000';
        try { document.documentElement.classList.add('modal-open'); document.body.classList.add('modal-open'); } catch { }
        const card = m.querySelector('.modal-card');
        if (card) card.style.zIndex = '300001';
        let bd = m.querySelector('.modal-backdrop');
        if (!bd) { bd = document.createElement('div'); bd.className = 'modal-backdrop'; m.insertBefore(bd, m.firstChild); }
        bd.style.display = 'block'; bd.style.pointerEvents = 'auto'; bd.style.zIndex = '299999';
      } catch { }
      loadSettings();
      loadList();
    }
    function close() {
      if (!m) return;
      m.classList.add('hidden');
      m.classList.remove('show');
      m.setAttribute('aria-hidden', 'true');
      try { m.style.display = 'none'; } catch { }
      try { document.documentElement.classList.remove('modal-open'); document.body.classList.remove('modal-open'); } catch { }
      try { const bd = m.querySelector('.modal-backdrop'); if (bd) { bd.style.display = 'none'; bd.style.pointerEvents = 'none'; } } catch { }
    }
    btn?.addEventListener('click', open);
    closeBtn?.addEventListener('click', close);
    m?.addEventListener('click', (e) => { if (e.target && e.target.classList.contains('modal-backdrop')) close(); });
    genBtn?.addEventListener('click', async () => {
      try {
        const j = await post('/api/admin/backups', {});
        await loadList();
        showToast(j?.ok ? 'Backup generado' : 'Error al generar backup');
      } catch { showToast('Error al generar backup'); }
    });
    saveBtn?.addEventListener('click', async () => {
      try {
        const v = String(hourInp?.value || '').trim();
        if (!/^\d{2}:\d{2}$/.test(v)) { showToast('Formato de hora inválido'); return; }
        const j = await put('/api/admin/backups/settings', { hour: v });
        if (j?.ok) showToast('Horario guardado'); else showToast('No se pudo guardar horario');
      } catch { showToast('Error guardando horario'); }
    });
    async function openMax() {
      if (!maxModal) return;
      try {
        maxModal.classList.remove('hidden');
        maxModal.classList.add('show');
        maxModal.style.display = 'flex';
        maxModal.setAttribute('aria-hidden', 'false');
        document.documentElement.classList.add('modal-open');
        document.body.classList.add('modal-open');
      } catch { }
      const bd = maxModal.querySelector('.modal-backdrop');
      if (bd) { try { bd.style.display = 'block'; bd.style.pointerEvents = 'auto'; } catch { } }
      try { const j = await get('/api/admin/backups/settings'); if (j?.max) { try { maxCurrent.textContent = String(j.max); } catch { } try { maxInp.value = String(j.max); } catch { } } } catch { }
      try { maxInp?.focus(); maxInp?.select?.(); } catch { }
    }
    function closeMax() {
      if (!maxModal) return;
      try {
        maxModal.classList.add('hidden');
        maxModal.classList.remove('show');
        maxModal.setAttribute('aria-hidden', 'true');
        maxModal.style.display = 'none';
        document.documentElement.classList.remove('modal-open');
        document.body.classList.remove('modal-open');
      } catch { }
      const bd = maxModal.querySelector('.modal-backdrop');
      if (bd) { try { bd.style.display = 'none'; bd.style.pointerEvents = 'none'; } catch { } }
    }
    editMaxBtn?.addEventListener('click', openMax);
    maxCloseBtn?.addEventListener('click', closeMax);
    maxModal?.addEventListener('click', (e) => { if (e.target && e.target.classList.contains('modal-backdrop')) closeMax(); });
    cancelMaxBtn?.addEventListener('click', closeMax);
    try { window.openBackupMaxModal = openMax; } catch { }
    saveMaxBtn?.addEventListener('click', async () => {
      try {
        const n = Number(String(maxInp?.value || '').trim());
        if (!Number.isFinite(n) || n < 1 || n > 300) { showToast('Máximo inválido'); return; }
        const j = await put('/api/admin/backups/settings', { max: Math.floor(n) });
        if (j?.ok) showToast('Máximo guardado'); else showToast('No se pudo guardar máximo');
        await loadList();
        closeMax();
      } catch { showToast('Error guardando máximo'); }
    });
    openBtn?.addEventListener('click', async () => {
      try {
        const r = await get('/api/admin/backups/open-dir');
        if (r?.ok) { showToast('Abriendo carpeta de backups'); return; }
      } catch { }
      try {
        const j = await get('/api/admin/backups');
        const arr = Array.isArray(j?.backups) ? j.backups : [];
        const p = String(arr[0]?.path || '').trim();
        if (p) {
          const dir = p.replace(/\\/g, '/').replace(/\/[^\/]*$/, '/').replace(/\/[^\/]*$/, '/');
          try { await navigator.clipboard.writeText(dir); } catch { }
          showToast('Copié la carpeta al portapapeles');
        } else {
          showToast('No se pudo determinar la carpeta');
        }
      } catch { showToast('No se pudo abrir ni obtener la carpeta'); }
    });

    cancelBkBtn?.addEventListener('click', () => close());
    restoreBtn?.addEventListener('click', async () => {
      const ok = await confirmOverlay('Esta acción reemplazará tu base de datos actual. ¿Estás seguro?', 'Reemplazar');
      if (!ok) return;
      let handled = false;
      try {
        window.api?.send?.('backups:open-restore-dialog');
        window.api?.receive?.('backups:selected', async (payload) => {
          if (handled) return;
          handled = true;
          if (!payload || !payload.data_base64) { showToast('Selección cancelada'); return; }
          try {
            const j = await post('/api/admin/backups/restore', payload);
            if (j?.ok) {
              showToast('Backup restaurado');
              afterBackupRestoreOk();
            } else {
              showToast('No se pudo restaurar');
              await loadList();
            }
          } catch { showToast('Error al restaurar backup'); }
        });
      } catch { showToast('No se pudo abrir el selector'); }
    });

    tbody?.addEventListener('click', async (e) => {
      const bRestore = e.target.closest('button[data-restore]');
      if (bRestore) {
        const name = String(bRestore.getAttribute('data-restore') || '').trim();
        if (!name) return;
        const ok = await confirmOverlay(`Esta acción reemplazará tu base de datos actual con ${name}. ¿Estás seguro?`, 'Restaurar');
        if (!ok) return;
        try {
          const j = await post(`/api/admin/backups/restore/${encodeURIComponent(name)}`, {});
          if (j?.ok) {
            showToast('Backup restaurado');
            afterBackupRestoreOk();
          } else {
            await loadList();
            showToast('No se pudo restaurar');
          }
        } catch { showToast('Error al restaurar backup'); }
        return;
      }
      const bDel = e.target.closest('button[data-del]');
      if (bDel) {
        const name = String(bDel.getAttribute('data-del') || '').trim();
        if (!name) return;
        const ok = await confirmOverlay(`¿Eliminar backup ${name}?`);
        if (!ok) return;
        try {
          const j = await del(`/api/admin/backups/${encodeURIComponent(name)}`);
          await loadList();
          showToast(j?.ok ? 'Backup eliminado' : 'No se pudo eliminar backup');
        } catch { showToast('Error al eliminar backup'); }
      }
    });
    async function importDbfFile(file) {
      if (!file) return;
      const buf = await file.arrayBuffer();
      const r = parseDbf(buf);
      const rows = Array.isArray(r?.records) ? r.records : [];
      if (!rows.length) { showToast('Archivo vacío'); return; }
      const total = rows.length;
      const modal = document.getElementById('dbf-import-modal');
      const bar = document.getElementById('dbf-import-progress-bar');
      const label = document.getElementById('dbf-import-progress-label');
      let processed = 0;
      if (modal && bar && label) {
        try {
          modal.classList.remove('hidden');
          modal.classList.add('show');
          modal.style.display = 'flex';
          label.textContent = 'Preparando importación…';
          bar.style.width = '0%';
          document.body.classList.add('modal-open');
        } catch { }
      }
      const updateProgress = () => {
        if (!bar || !label) return;
        const pct = total > 0 ? Math.round((processed / total) * 100) : 0;
        bar.style.width = String(Math.min(100, Math.max(0, pct))) + '%';
        label.textContent = `Importando productos… ${pct}% (${processed}/${total})`;
      };
      const parseQtyFromName = (name) => {
        try {
          const txt = String(name || '').toUpperCase();
          const m = txt.match(/\bX\s*(\d+)\s*(UN|U|UNID|UNIDADES)\b/);
          if (!m) return 1;
          const q = Number(m[1] || 0);
          if (!Number.isFinite(q) || q <= 1) return 1;
          return q;
        } catch { return 1; }
      };
      const blocker = (e) => {
        if (e.key === 'Escape') {
          e.preventDefault();
          e.stopPropagation();
        }
      };
      document.addEventListener('keydown', blocker, true);
      try {
        try {
          await del('/api/admin/productos');
        } catch {
          showToast('Error eliminando productos actuales');
          return;
        }
        const map = new Map();
        const errorRows = [];
        let okCount = 0, errCount = 0;
        for (const rec of rows) {
          const codigo = String(rec.NUM_ART || rec.num_art || rec.codigo || '').trim();
          const codeNorm = codigo.toUpperCase();
          if (codeNorm === 'TU') {
            processed++;
            updateProgress();
            continue;
          }
          const nombreBase = String(rec.DESC || rec.desc || rec.nombre || '').trim();
          const existencia = Number(rec.EXISTENCIA || rec.existencia || 0) || 0;
          const reciben = String(rec.RECIBEN || rec.reciben || '').trim().toLowerCase();
          const packUnits = Number(rec.PAQUETE || rec.paquete || 0) || 0;
          const costo = Number(rec.COSTO || rec.costo || 0) || 0;
          const utila = Number(rec.UTILA || rec.utila || 0) || 0;
          let nombre = nombreBase;
          if (!nombre) {
            nombre = codigo ? `SIN NOMBRE (${codigo})` : 'SIN NOMBRE';
            errorRows.push({ codigo, nombre, reason: 'Sin nombre/descripción, se asignó nombre genérico' });
          }
          const s = reciben;
          const tipo = (s.includes('paq') || s.includes('paquete')) ? 'PAQUETE' : 'UNIDAD';
          let precio = 0;
          let pack_cost = 0;
          let unit_cost = 0;
          if (packUnits > 0 && costo > 0) {
            pack_cost = costo;
            unit_cost = costo / packUnits;
          } else {
            unit_cost = costo;
          }
          if (unit_cost > 0 && Number.isFinite(utila)) precio = Math.round(unit_cost * (1 + (utila / 100)));
          if (!(precio > 0)) {
            let fallbackPrice = 0;
            let fallbackField = '';
            try {
              for (const key of Object.keys(rec || {})) {
                const k = String(key || '').toUpperCase();
                if (k.includes('PRECIO') || k.includes('PVENTA') || k.includes('P_VENTA') || k.includes('PVP')) {
                  const val = Number(rec[key] || 0) || 0;
                  if (val > 0) {
                    fallbackPrice = val;
                    fallbackField = key;
                    break;
                  }
                }
              }
            } catch { }
            if (fallbackPrice > 0) {
              let qtyHint = 1;
              if (packUnits > 0) qtyHint = packUnits;
              if (qtyHint === 1 && nombreBase) {
                const qn = parseQtyFromName(nombreBase);
                if (qn > 1) qtyHint = qn;
              }
              if (qtyHint > 1) {
                pack_cost = fallbackPrice;
                unit_cost = fallbackPrice / qtyHint;
                precio = Math.round(unit_cost);
              } else {
                unit_cost = fallbackPrice;
                precio = Math.round(fallbackPrice);
              }
            } else {
              if (unit_cost > 0) {
                precio = Math.round(unit_cost);
              } else {
                precio = 1;
              }
              errorRows.push({ codigo, nombre, reason: 'Precio calculado menor o igual a 0, se asignó precio por defecto' });
            }
          }
          const body = {
            codigo: codigo || null,
            nombre,
            precio,
            precio_compra: unit_cost,
            margen_pct: utila,
            presentacion: tipo,
            pack_units: tipo === 'PAQUETE' ? (packUnits || 1) : 1,
            pack_cost: tipo === 'PAQUETE' ? (pack_cost || 0) : 0,
            stock: existencia,
            activo: 1,
            codigos: []
          };
          try {
            const existing = codigo ? map.get(codigo.toUpperCase()) : null;
            if (existing && existing.id) {
              await put(`/api/admin/productos/${existing.id}`, body);
            } else {
              const res = await post('/api/admin/productos', body);
              if (res?.id) map.set((codigo || String(res.id)).toUpperCase(), { id: res.id, codigo });
            }
            okCount++;
          } catch {
            errCount++;
            errorRows.push({ codigo, nombre, reason: 'Error al guardar en el servidor' });
          } finally {
            processed++;
            updateProgress();
          }
        }
        if (okCount > 0 && errCount === 0) {
          showToast(`Productos importados correctamente (${okCount})`);
        } else {
          showToast(`Importados: ${okCount} • Errores: ${errCount}`);
        }
        await cargarTabla(true);
        if (Array.isArray(errorRows) && errorRows.length) {
          try {
            const max = 200;
            const subset = errorRows.slice(0, max);
            const more = errorRows.length > max ? `\n… y ${errorRows.length - max} más.` : '';
            const lines = subset.map((row, idx) => {
              const code = row.codigo || '(sin código)';
              const name = row.nombre || '(sin nombre)';
              const reason = row.reason || 'Error desconocido';
              return `${idx + 1}. ${code} - ${name} — ${reason}`;
            }).join('\n');
            showErrorModal(`Se detectaron ${errorRows.length} productos con datos incompletos o errores.\n\n${lines}${more}`);
          } catch { }
        }
      } finally {
        document.removeEventListener('keydown', blocker, true);
        if (modal) {
          try {
            modal.classList.add('hidden');
            modal.classList.remove('show');
            modal.style.display = 'none';
          } catch { }
        }
        try { document.body.classList.remove('modal-open'); } catch { }
      }
    }
    function parseDbf(buffer) {
      const dv = new DataView(buffer);
      const headerLen = dv.getUint16(8, true);
      const recordLen = dv.getUint16(10, true);
      let off = 32;
      const fields = [];
      const dec = (() => {
        try { return new TextDecoder('windows-1252'); } catch { }
        try { return new TextDecoder('iso-8859-1'); } catch { }
        return new TextDecoder();
      })();
      while (off < headerLen) {
        const term = dv.getUint8(off);
        if (term === 0x0D) { off += 1; break; }
        const nameBytes = new Uint8Array(buffer, off, 11);
        let name = dec.decode(nameBytes).replace(/\u0000+$/, '').trim();
        const type = String.fromCharCode(dv.getUint8(off + 11));
        const len = dv.getUint8(off + 16);
        const decs = dv.getUint8(off + 17);
        fields.push({ name, type, len, decs });
        off += 32;
      }
      const records = [];
      let pos = headerLen;
      const total = Math.floor((dv.byteLength - headerLen) / recordLen);
      for (let i = 0; i < total; i++) {
        const del = dv.getUint8(pos);
        if (del !== 0x2A) {
          let p = pos + 1;
          const obj = {};
          for (const f of fields) {
            const raw = new Uint8Array(buffer, p, f.len);
            let txt = dec.decode(raw).trim();
            if (f.type === 'N' || f.type === 'F') {
              const n = Number(txt.replace(',', '.'));
              obj[f.name] = Number.isFinite(n) ? n : null;
            } else {
              obj[f.name] = txt;
            }
            p += f.len;
          }
          records.push(obj);
        }
        pos += recordLen;
      }
      return { fields, records };
    }
    importBtn?.addEventListener('click', async () => {
      const ok = await confirmOverlay('Esto importará productos desde un archivo .dbf y puede reemplazar datos existentes por código. ¿Confirmás?', 'Importar');
      if (!ok) return;
      if (fileInp) { fileInp.value = ''; fileInp.click(); }
    });
    fileInp?.addEventListener('change', async () => {
      const f = fileInp.files?.[0];
      if (f) { await importDbfFile(f); }
    });
  } catch { }
});

async function ensureAdminSession() {
  // 1) already authenticated?
  try {
    const r = await fetch('/api/auth/me', { credentials: 'include' });
    const d = await r.json().catch(() => null);
    if (d?.user) return;
  } catch { }

  // 2) try admin-gate
  try {
    await fetch('/api/auth/admin-gate', { method: 'POST', credentials: 'include', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ pass: 'paulos2025' }) });
  } catch { }
}
function showErrorModal(message) {
  const ov = document.createElement('div'); ov.className = 'confirm-overlay';
  ov.style.position = 'fixed'; ov.style.inset = '0'; ov.style.background = 'rgba(0,0,0,.6)'; ov.style.display = 'flex'; ov.style.alignItems = 'center'; ov.style.justifyContent = 'center'; ov.style.zIndex = '2147483647';
  const box = document.createElement('div'); box.className = 'confirm-box';
  box.style.background = '#1e1e1e'; box.style.color = '#e8eef7'; box.style.border = '1px solid #333'; box.style.boxShadow = '0 0 20px rgba(0,0,0,0.6)'; box.style.padding = '20px'; box.style.borderRadius = '12px'; box.style.minWidth = '360px'; box.style.maxHeight = '80vh'; box.style.overflowY = 'auto'; box.style.textAlign = 'left';
  box.innerHTML = `<div class="confirm-msg" style="white-space:pre-line; line-height:1.4">${message}</div><div class="confirm-buttons" style="margin-top:12px;text-align:right"><button class="btn" id="err-ok">OK</button></div>`;
  ov.appendChild(box);
  document.body.appendChild(ov);
  document.getElementById('err-ok')?.addEventListener('click', () => { try { ov.remove(); } catch { } });
}
function getAltCodesFromDOM() {
  const wrap = document.getElementById('alt-code-list');
  if (!wrap) return altCodes.slice();
  const list = [];
  wrap.querySelectorAll('li span').forEach(el => { const t = String(el.textContent || '').trim(); if (t) list.push(t); });
  return list.length ? list : altCodes.slice();
}
['#prod-codigo', '#prod-nombre', '#prod-precio', '#prod-stock'].forEach(sel => {
  document.querySelector(sel)?.addEventListener('input', () => markDirty());
});
document.querySelector('#prod-costo')?.addEventListener('input', () => markDirty());
document.querySelector('#prod-margen')?.addEventListener('input', () => markDirty());

// Auto-cálculo en editar producto
function prodRecalcVentaFromCM() {
  try {
    const pres = document.getElementById('prod-presentacion')?.value || 'UNIDAD';
    let c = Number(document.getElementById('prod-costo')?.value || 0);
    if (pres === 'PAQUETE') {
      const units = Number(document.getElementById('prod-pack-units')?.value || 0);
      const total = Number(document.getElementById('prod-pack-cost')?.value || 0);
      if (units > 0 && total > 0) c = total / units;
    }
    const m = Number(document.getElementById('prod-margen')?.value || 0);
    if (c > 0 && isFinite(m)) {
      const pv = Math.round(c * (1 + (m / 100)));
      const el = document.getElementById('prod-precio');
      if (el) el.value = String(pv);
      markDirty();
    }
  } catch { }
}
function prodRecalcMargenFromVenta() {
  try {
    const pres = document.getElementById('prod-presentacion')?.value || 'UNIDAD';
    let c = Number(document.getElementById('prod-costo')?.value || 0);
    if (pres === 'PAQUETE') {
      const units = Number(document.getElementById('prod-pack-units')?.value || 0);
      const total = Number(document.getElementById('prod-pack-cost')?.value || 0);
      if (units > 0 && total > 0) c = total / units;
    }
    const pv = Number(document.getElementById('prod-precio')?.value || 0);
    if (c > 0 && pv > 0) {
      const m = ((pv - c) / c) * 100;
      const el = document.getElementById('prod-margen');
      if (el) el.value = String(Number(m.toFixed(2)));
      markDirty();
    }
  } catch { }
}
document.getElementById('prod-costo')?.addEventListener('input', prodRecalcVentaFromCM);
document.getElementById('prod-margen')?.addEventListener('input', prodRecalcVentaFromCM);
document.getElementById('prod-precio')?.addEventListener('input', prodRecalcMargenFromVenta);
document.getElementById('prod-presentacion')?.addEventListener('change', () => {
  const pres = document.getElementById('prod-presentacion').value;
  const cont = document.getElementById('prod-pack-fields');
  if (cont) cont.style.display = (pres === 'PAQUETE') ? '' : 'none';
  const pc = document.getElementById('prod-costo');
  if (pc) pc.disabled = (pres === 'PAQUETE');
  prodRecalcVentaFromCM();
});
['prod-pack-units', 'prod-pack-cost'].forEach(id => {
  document.getElementById(id)?.addEventListener('input', () => {
    try {
      const units = Number(document.getElementById('prod-pack-units')?.value || 0);
      const total = Number(document.getElementById('prod-pack-cost')?.value || 0);
      const u = (units > 0 && total > 0) ? (total / units) : 0;
      const el = document.getElementById('prod-unit-cost');
      if (el) el.value = String(Number(u.toFixed(2)) || 0);
      prodRecalcVentaFromCM();
    } catch { }
  });
});
document.getElementById('prod-unit-cost')?.addEventListener('input', () => {
  try {
    const pres = document.getElementById('prod-presentacion')?.value || 'UNIDAD';
    if (pres !== 'PAQUETE') return;
    const units = Number(document.getElementById('prod-pack-units')?.value || 0);
    const unit = Number(document.getElementById('prod-unit-cost')?.value || 0);
    const total = (units > 0 && unit > 0) ? (unit * units) : 0;
    const el = document.getElementById('prod-pack-cost');
    if (el) el.value = String(Number(total.toFixed(2)) || 0);
    prodRecalcVentaFromCM();
  } catch { }
});
function saveVirtualPctConfig() {
  try {
    const rawVal = document.getElementById('virtual-pct')?.value;
    const rawNum = Number(String(rawVal || '').trim());
    const pct = Math.max(0, Math.min(100, Math.round(Number.isFinite(rawNum) ? rawNum : 10)));
    localStorage.setItem('pos_virtual_surcharge_pct', String(pct));
    try { showToast('Cambio guardado'); } catch { }
    const m = document.getElementById('virtual-pct-modal');
    if (m) { m.classList.add('hidden'); m.classList.remove('show'); m.style.display = 'none'; document.documentElement.classList.remove('modal-open'); document.body.classList.remove('modal-open'); }
  } catch { }
}
try { window.saveVirtualPctConfig = saveVirtualPctConfig; } catch { }

// ====== Config: recargo CIGARRILLOS ======
function openCigarrillosPctModal() {
  const m = document.getElementById('cigarrillos-pct-modal');
  if (!m) return;
  m.classList.remove('hidden');
  m.classList.add('show');
  m.setAttribute('aria-hidden', 'false');
  try {
    m.style.display = 'flex';
    m.style.zIndex = '300000';
    document.documentElement.classList.add('modal-open');
    document.body.classList.add('modal-open');
  } catch { }
  let bd = m.querySelector('.modal-backdrop');
  if (!bd) { bd = document.createElement('div'); bd.className = 'modal-backdrop'; m.insertBefore(bd, m.firstChild); }
  if (bd) { bd.style.display = 'block'; bd.style.pointerEvents = 'auto'; bd.style.zIndex = '299999'; }
  if (bd && !bd._bound) {
    bd._bound = true;
    bd.addEventListener('click', () => {
      try {
        m.classList.add('hidden'); m.classList.remove('show'); m.style.display = 'none';
        document.documentElement.classList.remove('modal-open'); document.body.classList.remove('modal-open');
      } catch { }
    });
  }
  const closeBtn = document.getElementById('cigarrillos-pct-close');
  const cancelBtn = document.getElementById('cigarrillos-pct-cancel');
  const close = () => { try { m.classList.add('hidden'); m.classList.remove('show'); m.style.display = 'none'; document.documentElement.classList.remove('modal-open'); document.body.classList.remove('modal-open'); } catch { } };
  if (closeBtn && !closeBtn._wired) { closeBtn._wired = true; closeBtn.addEventListener('click', close); }
  if (cancelBtn && !cancelBtn._wired) { cancelBtn._wired = true; cancelBtn.addEventListener('click', close); }
  const inp = document.getElementById('cigarrillos-pct');
  if (inp) {
    try {
      const raw = localStorage.getItem('pos_cigarrillos_surcharge_pct');
      const num = Number(String(raw || '').trim());
      inp.value = (Number.isFinite(num) && num >= 0) ? String(num) : '0';
      inp.focus(); inp.select?.();
    } catch { try { inp.value = '0'; } catch { } }
  }
}
try { window.openCigarrillosPctModal = openCigarrillosPctModal; } catch { }

function saveCigarrillosPctConfig() {
  const inp = document.getElementById('cigarrillos-pct');
  if (!inp) return;
  const val = Number(inp.value);
  if (isNaN(val) || val < 0) { showToast('Porcentaje inválido'); return; }
  localStorage.setItem('pos_cigarrillos_surcharge_pct', String(val));
  showToast('Recargo de cigarrillos guardado: ' + val + '%');
  const m = document.getElementById('cigarrillos-pct-modal');
  if (m) {
    m.classList.add('hidden');
    m.classList.remove('show');
    m.style.display = 'none';
    document.documentElement.classList.remove('modal-open');
    document.body.classList.remove('modal-open');
  }
}
try { window.saveCigarrillosPctConfig = saveCigarrillosPctConfig; } catch { }
