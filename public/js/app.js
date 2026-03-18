import './core/utils.js';
import { buscarProductos, getOfertasActivas } from './core/api.js';
// 🔥 Kill Switch: desactivar cualquier keydown en capture
document.onkeydown = null;
window.onkeydown = null;

// ==========================================================
// AUTO-DETECCIÓN DEL SERVIDOR POS (SERVIDOR/CLIENTE)
// ==========================================================
window.API_BASE = null;

// Prueba si existe el servidor kiosco-pos.local
async function tryMDNS() {
  const url = "http://kiosco-pos.local:3000/api/ping";
  try {
    const res = await fetch(url, { method: "GET" });
    if (res.ok) {
      return "http://kiosco-pos.local:3000";
    }
  } catch (e) { }
  return null;
}

// Prueba servidor local (esto hace que la PC del kiosco funcione como servidor)
async function tryLocalhost() {
  const url = "http://localhost:3000/api/ping";
  try {
    const res = await fetch(url, { method: "GET" });
    if (res.ok) return "http://localhost:3000";
  } catch (e) { }
  return null;
}

// Detectar servidor automáticamente
async function detectServer() {
  try {
    const u = new URL(location.href);
    const qApi = u.searchParams.get('api') || u.searchParams.get('server') || u.searchParams.get('host');
    if (qApi) {
      localStorage.setItem('api_base', qApi);
    }
  } catch { }
  const originIsLocal = /^https?:\/\/localhost(?::\d+)?/i.test(String(location.origin || ''));
  const saved = localStorage.getItem("api_base");
  if (saved && !originIsLocal) {
    try {
      const u = saved.endsWith('/') ? saved.slice(0, -1) : saved;
      const r = await originalFetch(u + "/health", { method: "GET" });
      if (r.ok) { window.API_BASE = saved; return; }
    } catch { }
    try { localStorage.removeItem('api_base'); } catch { }
  } else if (saved && originIsLocal) {
    // Si estamos sirviendo desde localhost, priorizar localhost aunque haya guardado anterior
    try { localStorage.removeItem('api_base'); } catch { }
  }

  // 1) intentar localhost primero (modo DEV prioritario)
  let base = await tryLocalhost();
  if (base) {
    localStorage.setItem("api_base", base);
    window.API_BASE = base;
    console.log("[POS] Modo SERVIDOR local activado:", base);
    return;
  }

  // 2) buscar por mDNS (kiosco-pos.local)
  base = await tryMDNS();
  if (base) {
    localStorage.setItem("api_base", base);
    window.API_BASE = base;
    console.log("[POS] Servidor encontrado via MDNS:", base);
    return;
  }

  try {
    const origin = location.origin.endsWith('/') ? location.origin.slice(0, -1) : location.origin;
    if (!origin.startsWith('file://')) {
      window.API_BASE = origin;
      localStorage.setItem("api_base", window.API_BASE);
      return;
    }
  } catch { }
  try { openServerConfigModal(); } catch { }
}

// Interceptar fetch("/api/...") y enviarlo a la API del servidor detectado
const originalFetch = window.fetch.bind(window);

window.fetch = async function (input, init) {
  if (typeof input === "string" && input.startsWith("/api")) {
    if (!window.API_BASE) {
      await detectServer();
    }
    return originalFetch(window.API_BASE + input, init);
  }
  return originalFetch(input, init);
};

detectServer();


// Al entrar al POS, limpiar cualquier cookie del gate admin
document.addEventListener('DOMContentLoaded', async () => {
  try {
    const hasTicket = Number(sessionStorage.getItem('pos_open_ticket') || 0) > 0;
    if (!hasTicket) {
      await fetch('/api/auth/admin-gate/logout', { method: 'POST', credentials: 'include' });
      if (typeof refreshAuthGuard === 'function') await refreshAuthGuard();
      window.__adminGateActive = false;
    } else {
      window.__adminGateActive = true;
    }
  } catch { }
  try {
    const ts = localStorage.getItem('pos_cleared_tickets');
    if (ts) {
      try { localStorage.setItem('pos_last_clear_ts', ts); } catch { }
      try { localStorage.removeItem('pos_medios_v1'); } catch { }
      try { window.__currentTicketMedio = ''; window.__currentTicketMixto = null; } catch { }
      try { window.POS_endEdit?.(); } catch { }
      if (window.store?.cart) { window.store.cart.clear?.(); }
      const el = document.getElementById('ticket-no');
      if (el) el.value = '';
      try { setTicketNo?.(0); } catch { }
      const s = document.querySelector('#search,#product-search,#search-input,#buscar');
      if (s) { s.value = ''; s.focus(); s.select?.(); }
      try { refreshConfirmButtonLabel?.(); refreshFooterEditBadge?.(); } catch { }
      updateFooter?.({ modificando: null });
      announceRender?.();
      try { localStorage.removeItem('pos_cleared_tickets'); } catch { }
    }
  } catch { }
  try {
    const uname = (function () {
      try { const u = window.APP_USER; if (u && u.username) return String(u.username).trim(); } catch { }
      try { const raw = sessionStorage.getItem('pos_last_user'); const saved = raw ? JSON.parse(raw) : null; if (saved && saved.username) return String(saved.username).trim(); } catch { }
      try { const txt = document.getElementById('user-name')?.textContent || ''; const up = String(txt || '').toUpperCase(); const k = 'TURNO DE:'; const i = up.indexOf(k); if (i >= 0) { const name = String(txt).slice(i + k.length).trim(); if (name) return name; } } catch { }
      return '';
    })();
    if (uname) { await fetch('/api/pos/user', { method: 'POST', credentials: 'include', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ username: uname }) }); }
  } catch { }
});

document.addEventListener('DOMContentLoaded', async () => {
  try {
    const ofertas = await getOfertasActivas();
    setOfertas(Array.isArray(ofertas) ? ofertas : []);
  } catch {
    setOfertas([]);
  }
});

// Reactivar POS si otra pestaña borró tickets: volver a #1
try {
  window.addEventListener('storage', (e) => {
    if (e && e.key === 'pos_cleared_tickets') {
      try {
        try { localStorage.setItem('pos_last_clear_ts', String(e.newValue || Date.now())); } catch { }
        try { localStorage.removeItem('pos_medios_v1'); } catch { }
        try { window.__currentTicketMedio = ''; window.__currentTicketMixto = null; } catch { }
        try { window.POS_endEdit?.(); } catch { }
        if (window.store?.cart) { window.store.cart.clear?.(); }
        const el = document.getElementById('ticket-no');
        if (el) el.value = '';
        try { setTicketNo?.(0); } catch { }
        const s = document.querySelector('#search,#product-search,#search-input,#buscar');
        if (s) { s.value = ''; s.focus(); s.select?.(); }
        try { refreshConfirmButtonLabel?.(); refreshFooterEditBadge?.(); } catch { }
        updateFooter?.({ modificando: null });
        try {
          const list = document.getElementById('tickets-list');
          if (list) list.innerHTML = `<div class="muted" style="padding:12px">Sin tickets</div>`;
          const tm = document.getElementById('tickets-modal');
          if (tm) { tm.classList.add('hidden'); tm.classList.remove('show'); tm.style.display = 'none'; tm.setAttribute('aria-hidden', 'true'); }
        } catch { }
        try { localStorage.removeItem('pos_cleared_tickets'); } catch { }
      } catch { }
    }
  });
} catch { }
// El estado de edición se define una sola vez al inicio
window.POS_isEditing = () => !!window.__editingNo;
window.POS_getEditingNo = () => window.__editingNo || null;
window.POS_startEdit = (n) => {
  window.__editingNo = Number(n) || null;
  document.dispatchEvent(new CustomEvent('pos:editing-changed', { detail: window.__editingNo }));
};
window.POS_endEdit = () => {
  window.__editingNo = null;
  document.dispatchEvent(new CustomEvent('pos:editing-changed', { detail: null }));
};

function refreshCancelEditVisibility() {
  const btn = document.getElementById('cancel-edit');
  if (!btn) return;
  const isEditing = window.POS_isEditing?.() || false;
  if (isEditing) {
    btn.classList.remove('hidden');
    // Ya no seteamos display inline-block para no pelear con el CSS
  } else {
    btn.classList.add('hidden');
  }
}
document.addEventListener('pos:editing-changed', refreshCancelEditVisibility);
// Ejecutar inmediatamente y al cargar
refreshCancelEditVisibility();
document.addEventListener('DOMContentLoaded', refreshCancelEditVisibility);


import "./ui/keyboard.js";
import "./ui/picker.js"
import { ticketSeq } from './core/ticket-seq.js';
import { $, applyTheme, toggleTheme } from './core/utils.js';
import { store, setTicketNo, clear as clearStore, announceRender, addToCart, setOfertas } from './core/store.js';
import { initTicketView } from './ui/ticket.js';
import { initSearch } from './ui/search.js';
import { initPayModal } from './ui/pay.js';
import { initCierreCaja } from './ui/cierre.js';
import { initDiarios } from './ui/diarios.js';
import { initTickets, openTicketsModal } from './ui/tickets.js';
// por ejemplo en app.js o main.js de UI
// al inicio del app.js




// Redundante, removido por consolidación arriba




document.addEventListener('DOMContentLoaded', () => {
  initCierreCaja();
  initDiarios();
  bindServerConfigUI();
});

document.addEventListener('DOMContentLoaded', async () => {
  try {
    const n = Number(sessionStorage.getItem('pos_open_ticket') || 0);
    if (n > 0) {
      window.__openingTicketAfterGate = true;
      window.__forceOpenTicket = n;
      try {
        const ref = document.referrer || '';
        if (ref && /turnos/i.test(ref) && !sessionStorage.getItem('pos_return_url')) {
          sessionStorage.setItem('pos_return_url', ref);
        }
      } catch { }
      sessionStorage.removeItem('pos_open_ticket');
      await openTicketByNumber(n);
      window.__openingTicketAfterGate = false;
    }
  } catch { }
});

const $id = (id) => document.getElementById(id);
const fmtCurrency = (n) => Number(n || 0).toLocaleString('es-AR', { style: 'currency', currency: 'ARS' });
// ==== fetch de ticket (único y local, sin depender de nada externo)
async function __fetchTicket(numero) {
  const headers = {};
  try {
    const hasUser = !!(window.guard && window.guard.user);
    const gateActive = (typeof window.adminGateIsActive === 'function') ? window.adminGateIsActive() : !!window.__adminGateActive;
    if (!hasUser || gateActive) headers['X-Admin-Gate'] = '1';
  } catch { }
  let r = await fetch(`/api/tickets/${numero}`, { credentials: 'include', headers });
  if (!r.ok) {
    if (!r.ok) {
      let msg = `HTTP ${r.status}`;
      try { const j = await r.json(); if (j?.error) msg = j.error; } catch { }
      throw new Error(msg);
    }
  }
  const tk = await r.json();                 // { numero, fecha, user/username/empleado, items: [...] }
  tk.empleado = tk.empleado || tk.username || tk.user || '—';
  tk.fecha_local = tk.fecha_local || tk.fecha || null;
  return tk;
}
window.__fetchTicket = __fetchTicket; // (opcional para debug en consola)

function __readTicketTurnoId(tk) {
  const cands = [tk?.turno_id, tk?.turnoId, tk?.turnoID, tk?.turno, tk?.turno?.id];
  for (const v of cands) { const n = Number(v || 0); if (n > 0) return n; }
  return 0;
}

// === API global: abrir un ticket por número (ÚNICA) ===
// === Abrir ticket desde historial o modal ===
async function openTicketByNumber(numero) {
  try {
    try { closeAllModals?.(); } catch { }
    try { await refreshGuardTurno(); } catch { }
    let tk = await __fetchTicket(numero);
    if (!tk || !Array.isArray(tk.items) || tk.items.length === 0) {
      tk = await __fetchTicket(numero);
    }

    const isAdmin = !!(window.APP_USER?.role === 'admin' || window.APP_USER?.is_admin === true);
    let currentTurnoId = Number(window.guard?.turno?.id || 0);
    if (!currentTurnoId) {
      try {
        const d = await fetch('/api/turnos/ingresos/detalle', { credentials: 'include' }).then(r => r.ok ? r.json() : null).catch(() => null);
        const t = d?.turno || null;
        const abierto = t && (t.fin_local == null && t.fin_utc == null);
        currentTurnoId = abierto ? Number(t.id || 0) : 0;
      } catch { }
    }
    const ticketTurnoId = __readTicketTurnoId(tk);
    const gateActive = !!(isAdmin || (typeof window.adminGateIsActive === 'function' ? window.adminGateIsActive() : (function () { const ts = Number(window.__adminGateApproved || sessionStorage.getItem('pos_admin_gate_ts') || 0); return ts && (Date.now() - ts) < 180000; })()));

    // --- Actualizar input del número ---
    const elNo = document.getElementById('ticket-no');
    if (elNo) elNo.value = tk.numero;
    if (typeof setTicketNo === 'function') setTicketNo(tk.numero);

    // --- Modo edición ---
    window.POS_startEdit?.(tk.numero);
    try { ensureCancelEditVisible(true); } catch { }

    // --- Cargar carrito ---
    if (typeof loadTicketIntoCart === 'function') loadTicketIntoCart(tk);

    // --- Refrescar footer e indicador ---
    try { window.__ccAdeudadoLabel = ''; } catch { }
    if (typeof updateFooter === 'function') {
      updateFooter({ fecha: tk.fecha_local || tk.fecha || null, modificando: tk.numero, userLabel: tk.empleado });
    }
    if (typeof refreshConfirmButtonLabel === 'function') refreshConfirmButtonLabel();
    if (typeof refreshFooterEditBadge === 'function') refreshFooterEditBadge();

    if (typeof announceRender === 'function') announceRender();

    // --- Texto "MODIFICANDO" ---
    const ind = document.getElementById('edit-indicator');
    if (ind) {
      ind.textContent = `MODIFICANDO TICKET Nº ${tk.numero}`;
      ind.style.visibility = 'visible';
    }

    // --- Eventos para compatibilidad ---
    document.dispatchEvent(new CustomEvent('tickets:open', { detail: tk }));
    document.dispatchEvent(new CustomEvent('ticket:open', { detail: tk }));

    // --- Foco buscador ---
    const s = document.querySelector('#search,#product-search,#search-input,#buscar');
    s?.focus();

    // Limpiar bandera de apertura forzada si coincide
    try {
      const forceOpen = Number(window.__forceOpenTicket || 0);
      if (forceOpen && forceOpen === Number(tk.numero)) {
        window.__forceOpenTicket = 0;
      }
    } catch { }

  } catch (e) {
    console.error('openTicketByNumber', e);
    alert('No se pudo abrir el ticket.');
  }
}

window.openTicketByNumber = openTicketByNumber;

window.openTicketByNumber = openTicketByNumber;

window.openTicketByNumber = openTicketByNumber;




// Bloque removido por consolidación al inicio



// ================= Etiquetas/UI =================
function refreshConfirmButtonLabel() {
  const btn = document.getElementById('confirm') || document.getElementById('confirmar');
  const cancelBtn = document.getElementById('cancel-edit');
  if (!btn) return;
  const svgOk = '<svg viewBox="0 0 24 24" class="svg" width="24" height="24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 6L10 16 5 11"></path></svg>';
  const svgLock = '<svg viewBox="0 0 24 24" class="svg" width="24" height="24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="11" width="18" height="11" rx="2" ry="2"></rect><path d="M7 11V7a5 5 0 0 1 10 0v4"></path></svg>';

  const editing = (typeof window.POS_isEditing === 'function') && window.POS_isEditing();
  const gateActive = (typeof window.adminGateIsActive === 'function') ? window.adminGateIsActive() : false;

  if (editing && !gateActive) {
    btn.disabled = false;
    btn.dataset.locked = '1';
    btn.innerHTML = svgLock + '<span class="btn-label">Confirmar (Bloqueado)</span>';
    btn.title = 'Requiere administrador';
  } else {
    btn.disabled = false;
    btn.dataset.locked = '';
    btn.innerHTML = svgOk + '<span class="btn-label">Confirmar</span>';
    btn.title = editing ? 'Confirmar edición' : 'Confirmar venta';
  }

  if (cancelBtn) {
    refreshCancelEditVisibility();
  }
}


function refreshFooterEditBadge() {
  const holder = document.getElementById('edit-indicator');
  if (!holder) return;

  const editing = (typeof window.POS_isEditing === 'function') ? window.POS_isEditing() : false;

  if (!editing) {
    holder.textContent = '';
    holder.style.visibility = 'hidden';
    holder.classList.add('hidden');
    return;
  }

  const n = (typeof window.POS_getEditingNo === 'function') ? window.POS_getEditingNo() : null;
  const medio = (function () {
    try {
      const raw = window.__currentTicketMedio || '';
      const s = String(raw || '').trim();
      if (!s) return '';
      return s.toUpperCase();
    } catch {
      return '';
    }
  })();
  const override = (function () {
    try { return window.__ccAdeudadoLabel || ''; } catch { return ''; }
  })();
  const base = override || (n ? `MODIFICANDO TICKET Nº ${n}` : 'MODIFICANDO TICKET');
  holder.textContent = medio ? `${base} · ${medio}` : base;
  holder.style.visibility = 'visible';
  holder.classList.remove('hidden');
}

function updateFooter({ fecha = null, modificando = null, userLabel = null } = {}) {
  const elDt = $id('footer-datetime');
  if (elDt) {
    if (fecha != null) {
      elDt.textContent = String(fecha);
      try { elDt.dataset.fixed = '1'; } catch { }
    } else {
      const isFixed = (elDt.dataset && elDt.dataset.fixed === '1');
      if (!isFixed) {
        const d = new Date();
        elDt.textContent = d.toLocaleDateString('es-AR', { day: '2-digit', month: '2-digit', year: '2-digit' })
          + ' ' + d.toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit' });
      }
    }
  }
  const badge = $id('footer-status');
  if (badge) {
    badge.textContent = '';
    badge.classList.add('hidden');
  }
  const elUser = $id('footer-user');
  if (elUser && userLabel != null) elUser.textContent = String(userLabel || '—');
  if (elDt && modificando === null) { try { delete elDt.dataset.fixed; } catch { } }
}

// ================= Carrito =================
function clearCart() {
  clearStore();
  try { store?.els?.ticketView?.render?.(); } catch { }
}
function loadTicketIntoCart(tk) {
  try {
    if (!tk) return;

    store.cart = new Map();

    if (tk.items && Array.isArray(tk.items)) {
      let idx = 0;
      for (const it of tk.items) {
        const prod = it.producto || it.producto_info || null;
        const id = Number(it.id || it.producto_id || prod?.id || prod?.producto_id || 0);
        const codigo = String(it.codigo || it.producto_codigo || it.code || prod?.codigo || '');
        const nombre = String(it.nombre || prod?.nombre || '') || (codigo ? '' : 'ITEM');
        const qty = Number(it.qty || it.cantidad || it.unidades || 1);
        const price = Number(it.precio || it.precio_unitario || it.unitario || prod?.precio || prod?.precio_venta || 0);
        const compra = Number(it.precio_compra || prod?.precio_compra || prod?.costo || 0);
        const ofertaId = it.oferta_id != null ? (Number(it.oferta_id || 0) || null) : null;
        let baseUnit = Number(it.precio_base ?? it.precio_unitario ?? it.unitario ?? price);
        let descMonto = Number(it.descuento_monto || 0);
        let descPct = Number(it.descuento_pct || 0);
        if (!descMonto && baseUnit > price) {
          descMonto = baseUnit - price;
          descPct = baseUnit ? (descMonto / baseUnit) * 100 : 0;
        }
        const ofertaNombre = it.oferta_nombre || '';

        let key = String(id || codigo || nombre || prod?.id || prod?.codigo || prod?.nombre || '');
        if (!key) key = 'line_' + (idx++);
        const line = {
          id,
          codigo,
          nombre,
          precio: price,
          precio_unitario: price,
          precio_compra: compra,
          precio_base: baseUnit,
          descuento_monto: descMonto,
          descuento_pct: descPct,
          oferta_id: ofertaId,
          oferta_nombre: ofertaNombre,
          qty,
          cantidad: qty,
          subtotal: qty * price,
          producto: prod ? { id: prod.id ?? id, codigo: prod.codigo ?? codigo, nombre: prod.nombre ?? nombre, precio: prod.precio ?? price } : { id, codigo, nombre, precio: price }
        };
        store.cart.set(String(key), line);
      }
    }

    // Guardar número de ticket y total
    store.ticketNo = tk.numero;
    store.total = tk.total ?? 0;

    // 🔹 Renderizar los ítems en pantalla
    if (typeof renderTicketItems === 'function') renderTicketItems();
    if (typeof updateTicketTotal === 'function') updateTicketTotal();
    try { announceRender?.(); } catch { }
    try { store?.els?.ticketView?.render?.(); } catch { }
    try { document.dispatchEvent(new CustomEvent('ticket:updated')); } catch { }

    // 🔹 Reactivar buscador y botón confirmar
    const searchInput = document.querySelector('#search,#product-search,#search-input,#buscar');
    if (searchInput) {
      searchInput.disabled = false;
      searchInput.removeAttribute('readonly');
      searchInput.focus();
    }

    const btn = document.getElementById('confirm') || document.getElementById('confirmar');
    if (btn) {
      btn.disabled = false;
      btn.dataset.locked = '0';
      try { refreshConfirmButtonLabel(); } catch { }
    }
  } catch (e) {
    console.error('Error al cargar ticket', e);
  }
}
window.loadTicketIntoCart = loadTicketIntoCart;

window.loadTicketIntoCart = loadTicketIntoCart;

// ================= Total al lado del Confirmar =================
function ensureConfirmTotal() {
  const btn = document.getElementById('confirm') || document.getElementById('confirmar');
  if (!btn) return;

  // 👉 SI YA EXISTE EL SPAN, NO DEBO SALIR. SOLO LO REUTILIZO.
  let span = document.getElementById('confirm-total');
  if (!span) {
    span = document.createElement('span');
    span.id = 'confirm-total';
    span.className = 'confirm-total';
    btn.parentNode?.insertBefore(span, btn);
  }

  const calc = () => {
    let t = 0;
    if (store.cart instanceof Map) {
      for (const ln of store.cart.values()) {
        const p = Number(ln.precio ?? ln.precio_unitario ?? 0);
        const q = Number(ln.qty ?? ln.cantidad ?? 1);
        t += p * q;
      }
    }
    span.textContent = t.toLocaleString('es-AR', {
      style: 'currency',
      currency: 'ARS',
      minimumFractionDigits: 0,
      maximumFractionDigits: 0
    });
  };

  // 👉 Escuchar cambios del ticket
  ['ticket:render', 'ticket:updated', 'ticket:nuevo', 'ticket:confirmado']
    .forEach(ev => document.addEventListener(ev, calc));

  calc();
}


// ================= Foco/filas =================
function getTicketRows() {
  const wrap = store?.els?.elTicket || document.getElementById('ticket-lines');
  if (!wrap) return [];
  return Array.from(wrap.querySelectorAll('.ticket-row, .ticket-line'));
}
function setActiveRow(row) {
  getTicketRows().forEach(r => r.classList.remove('is-active'));
  if (row) row.classList.add('is-active');
}
function enhanceTicketRowsFocus() {
  const rows = getTicketRows();
  rows.forEach(r => { if (!r.hasAttribute('tabindex')) r.setAttribute('tabindex', '0'); });
}
function focusSearch() {
  const s = store?.els?.elSearch || document.querySelector('#search,#product-search,#search-input,#buscar');
  if (s) { s.focus(); s.select?.(); }
}
function focusConfirmWithFlash() {
  const btn = store?.els?.elConfirm || document.getElementById('confirm') || document.getElementById('confirmar');
  if (!btn) return;
  btn.focus();
}

// ================= Numeración =================
// Estado de turno GLOBAL
async function refreshGuardTurno() {
  try {
    const r = await fetch('/api/turnos/status', { credentials: 'include' });
    const ok = r && r.ok;
    const j = ok ? (await r.json()) : null;
    const t = j?.turno || null;
    const abiertoCalc = !!(j?.abierto ?? t?.abierto ?? (t && (t.fin_at == null)));
    if (!window.guard) window.guard = {};
    window.guard.turno = { ...(t || {}), abierto: abiertoCalc };
    try { window.__clientTurnoOpen = abiertoCalc; } catch { }
    try { if (typeof window.refreshTurnoPill === 'function') window.refreshTurnoPill(); } catch { }
  } catch {
    if (!window.guard) window.guard = {};
    try {
      const raw = sessionStorage.getItem('pos_turno_open');
      const openStored = (raw === '1');
      window.__clientTurnoOpen = typeof window.__clientTurnoOpen === 'boolean' ? window.__clientTurnoOpen : openStored;
    } catch { }
    window.guard.turno = { ...(window.guard.turno || {}), abierto: !!window.__clientTurnoOpen };
    try { if (typeof window.refreshTurnoPill === 'function') window.refreshTurnoPill(); } catch { }
  }
}
window.refreshGuardTurno = refreshGuardTurno;

async function setNextTicketFromServer() {
  // Refrescar guard primero
  try { await refreshGuardTurno(); } catch { }
  const el = document.getElementById('ticket-no');
  try {
    try {
      if (typeof window.POS_isEditing === 'function' && window.POS_isEditing()) return;
    } catch { }
    try {
      const flag = localStorage.getItem('pos_cleared_tickets');
      if (flag) {
        if (el) el.value = '1';
        try { setTicketNo?.(1); } catch { }
        try { window.POS_endEdit?.(); window.__currentTicketMedio = ''; window.__currentTicketMixto = null; } catch { }
        document.dispatchEvent(new CustomEvent('ticket:nuevo'));
        const s = document.querySelector('#search,#product-search,#search-input,#buscar');
        if (s) { s.value = ''; s.focus(); s.select?.(); }
        try { localStorage.removeItem('pos_cleared_tickets'); } catch { }
        return;
      }
    } catch { }
    let ultimoNumero = 0;
    try {
      const ts = String(Date.now());
      const r = await fetch(`/api/tickets?limit=1&_ts=${ts}`, { credentials: 'include', cache: 'no-store', headers: { 'Cache-Control': 'no-store', 'Pragma': 'no-cache' } });
      if (r.ok) {
        const j = await r.json();
        const arr = Array.isArray(j?.tickets) ? j.tickets : [];
        ultimoNumero = Number(arr?.[0]?.numero || 0);
      }
    } catch { }
    const next = (ultimoNumero > 0) ? (ultimoNumero + 1) : 1;

    if (el) el.value = String(next);
    try { setTicketNo?.(next); } catch { }
    try { window.POS_endEdit?.(); window.__currentTicketMedio = ''; window.__currentTicketMixto = null; } catch { }
    document.dispatchEvent(new CustomEvent('ticket:nuevo'));

    const s = document.querySelector('#search,#product-search,#search-input,#buscar');
    if (s) { s.value = ''; s.focus(); s.select?.(); }
  } catch { }
}

// ================= Reset post-edición (no destruye modales) =================
async function POS_exitEditModeToNextDraft() {
  try {
    try { window.unfreezeUI?.(); } catch { }
    try { document.body.classList.remove('modal-open'); document.documentElement.classList.remove('modal-open'); } catch { }
    try { document.body.removeAttribute('inert'); document.documentElement.style.pointerEvents = ''; document.body.style.pointerEvents = ''; } catch { }
    // Cerrar/ocultar modales sin destruirlos
    document.querySelectorAll('.modal').forEach(m => {
      m.classList.remove('show');
      m.classList.add('hidden');
      m.setAttribute('aria-hidden', 'true');
    });
    // Eliminar backdrops conocidos
    document.querySelectorAll('.backdrop, .pos-pay-backdrop, .sugg-backdrop, .confirm-overlay').forEach(b => b.remove());

    // Re-habilitar controles
    ['#search', '#product-search', '#cantidad', '#qty', '#btn-agregar', '#btn-confirmar', '#confirm', '#confirmar']
      .forEach(sel => document.querySelectorAll(sel).forEach(el => {
        el.disabled = false; el.setAttribute('aria-busy', 'false'); el.classList.remove('is-loading'); el.removeAttribute('inert');
      }));

    // Limpiar carrito y normalizar Map
    if (window.store?.cart) {
      try { window.store.cart.clear?.(); } catch { }
      try { window.announceRender?.(); } catch { }
    }
    if (window.store && !(window.store.cart instanceof Map)) window.store.cart = new Map();

    // Reset campos
    const search = document.querySelector('#search, #product-search, #search-input, #buscar');
    if (search) { search.value = ''; search.focus(); search.select?.(); }
    const qty = document.querySelector('#cantidad, #qty');
    if (qty) { qty.value = '1'; }

    await setNextTicketFromServer();

    window.POS_endEdit?.();
    refreshConfirmButtonLabel();
    refreshFooterEditBadge();
    updateFooter({ modificando: null });

    announceRender?.();
  } catch (e) {
    console.error('POS_exitEditModeToNextDraft error', e);
  }
}
window.POS_exitEditModeToNextDraft = POS_exitEditModeToNextDraft;

// ================= Tickets en espera =================
function holdsRead() {
  try { return JSON.parse(localStorage.getItem('pos_holds') || '[]') || []; } catch { return []; }
}

// ================= Cuenta Corriente (Clientes + Tickets en cuenta) =================
function ccClientsRead() { try { return JSON.parse(localStorage.getItem('pos_cc_clientes') || '[]') || []; } catch { return []; } }
function ccClientsWrite(arr) { try { localStorage.setItem('pos_cc_clientes', JSON.stringify(arr || [])); } catch { } }
function ccTicketsRead(cid) { try { return JSON.parse(localStorage.getItem('pos_cc_tickets_' + String(cid)) || '[]') || []; } catch { return []; } }
function ccTicketsWrite(cid, arr) { try { localStorage.setItem('pos_cc_tickets_' + String(cid), JSON.stringify(arr || [])); } catch { } }
function ccPaymentsRead(cid) { try { return JSON.parse(localStorage.getItem('pos_cc_pagos_' + String(cid)) || '[]') || []; } catch { return []; } }
function ccPaymentsWrite(cid, arr) { try { localStorage.setItem('pos_cc_pagos_' + String(cid), JSON.stringify(arr || [])); } catch { } }
function ccFormatARS(n) { return Number(n || 0).toLocaleString('es-AR', { style: 'currency', currency: 'ARS', maximumFractionDigits: 0 }); }


function ccCartArray() { const out = []; try { if (window.store?.cart instanceof Map) { for (const ln of window.store.cart.values()) { const p = Number(ln.precio ?? ln.precio_unitario ?? 0); const q = Number(ln.qty ?? ln.cantidad ?? 1); const codigo = String(ln.codigo || ln.code || ln.id || ''); out.push({ id: Number(ln.id || ln.producto_id || 0), codigo, nombre: String(ln.nombre || ''), precio: p, precio_unitario: p, qty: q, cantidad: q, subtotal: p * q }); } } } catch { } return out; }
function ccCartTotal() { let t = 0; for (const it of ccCartArray()) t += Number(it.subtotal || 0); return t; }

function ccOpenModal() {
  const m = document.getElementById('cc-modal');
  if (!m) return;
  try { document.getElementById('cc-search').value = ''; } catch { }
  ccRenderClientsList();
  m.classList.remove('hidden');
  m.classList.add('show');
  m.style.display = 'flex';
  m.setAttribute('aria-hidden', 'false');
  try { document.body.classList.add('modal-open'); } catch { }

  let bd = m.querySelector('.modal-backdrop');
  if (!bd) {
    bd = document.createElement('div');
    bd.className = 'modal-backdrop';
    m.insertBefore(bd, m.firstChild);
  }
  bd.style.display = 'block';
  bd.style.pointerEvents = 'auto';
  bd.onclick = () => ccCloseModal();

  // Cerrar por botón de cruz
  m.querySelectorAll('[data-close="cc-modal"]').forEach(el => {
    if (!el.dataset._ccCloseBound) {
      el.dataset._ccCloseBound = '1';
      el.addEventListener('click', (e) => { e.preventDefault(); ccCloseModal(); }, { capture: true });
    }
  });

  // Cerrar por ESC
  if (!m.dataset.escBound) {
    m.dataset.escBound = '1';
    m._escHandler = (ev) => { if (ev.key === 'Escape') { ev.preventDefault(); ccCloseModal(); } };
    document.addEventListener('keydown', m._escHandler, { capture: true });
  }
}
function ccCloseModal() {
  const m = document.getElementById('cc-modal');
  if (!m) return;
  m.classList.add('hidden');
  m.classList.remove('show');
  m.style.display = 'none';
  m.setAttribute('aria-hidden', 'true');
  try { document.body.classList.remove('modal-open'); } catch { }
  try {
    const bd = m.querySelector('.modal-backdrop');
    if (bd) { bd.style.display = 'none'; bd.style.pointerEvents = 'none'; }
  } catch { }
  try {
    if (m._escHandler) { document.removeEventListener('keydown', m._escHandler, { capture: true }); m._escHandler = null; }
    m.dataset.escBound = '';
  } catch { }
}
function ccRenderClientsList() {
  const wrap = document.getElementById('cc-list');
  if (!wrap) return;
  const q = (document.getElementById('cc-search')?.value || '').trim().toLowerCase();
  const arr = ccClientsRead();
  const filtered = arr.filter(c => !q || String(c.nombre || '').toLowerCase().includes(q));

  let totalGlobal = 0;

  const cards = filtered.map(c => {
    const debt = ccOutstandingTotal(c.id);
    totalGlobal += debt;
    const statusClass = debt > 0 ? 'has-debt' : 'clean';
    const statusText = debt > 0 ? `DEUDA: ${ccFormatARS(debt)}` : `AL DÍA`;
    const initials = (c.nombre || '?').split(' ').map(n => n[0]).join('').toUpperCase().slice(0, 2);

    return `
      <div class="cc-card ${statusClass}" data-id="${c.id}">
        <div class="cc-card-inner">
          <div class="cc-avatar">${initials}</div>
          <div class="cc-info">
            <div class="cc-name">${c.nombre}</div>
            <div class="cc-status-pill ${statusClass}">${statusText}</div>
          </div>
        </div>
        <div class="cc-card-actions">
          <button class="cc-btn cc-btn-add" data-act="add" title="Sumar Ticket">
            <i class="fa-solid fa-cart-plus"></i> SUMAR
          </button>
          <button class="cc-btn cc-btn-pay" data-act="pay" title="Registrar Pago">
            <i class="fa-solid fa-hand-holding-dollar"></i> PAGAR
          </button>
          <button class="cc-btn cc-btn-view" data-act="list" title="Ver Cuenta">
            <i class="fa-solid fa-file-invoice-dollar"></i> CUENTA
          </button>
          <button class="cc-btn cc-btn-del" data-act="del" title="Eliminar">
            <i class="fa-solid fa-trash-can"></i>
          </button>
        </div>
      </div>`;
  }).join('');

  wrap.innerHTML = cards || `
    <div class="cc-empty-state">
      <i class="fa-solid fa-users-slash"></i>
      <p>No se encontraron clientes que coincidan con la búsqueda.</p>
    </div>`;

  const totalEl = document.getElementById('cc-total-global');
  if (totalEl) totalEl.textContent = ccFormatARS(totalGlobal);
}
function ccNewClient() { const m = document.getElementById('cc-new-modal'); if (!m) return; const inp = document.getElementById('cc-new-name'); if (inp) inp.value = ''; m.classList.remove('hidden'); m.classList.add('show'); m.style.display = 'flex'; m.setAttribute('aria-hidden', 'false'); const bd = m.querySelector('.modal-backdrop'); if (bd) { bd.onclick = () => ccCloseNewClientModal(); } }
function ccCloseNewClientModal() { const m = document.getElementById('cc-new-modal'); if (!m) return; m.classList.add('hidden'); m.classList.remove('show'); m.style.display = 'none'; m.setAttribute('aria-hidden', 'true'); }
function ccCreateClientSave() { const inp = document.getElementById('cc-new-name'); const nombre = String(inp?.value || '').trim(); if (!nombre) return; const arr = ccClientsRead(); const id = 'C' + Date.now(); arr.push({ id, nombre, createdAt: new Date().toISOString() }); ccClientsWrite(arr); ccRenderClientsList(); ccCloseNewClientModal(); }
async function ccDeleteClientConfirm(cid) { const cli = ccClientsRead().find(c => String(c.id) === String(cid)); const name = cli?.nombre || 'cliente'; const ok = await appConfirm(`¿Eliminar ${name} y su cuenta corriente?`); if (!ok) return; const next = ccClientsRead().filter(c => String(c.id) !== String(cid)); ccClientsWrite(next); try { localStorage.removeItem('pos_cc_tickets_' + String(cid)); } catch { } try { localStorage.removeItem('pos_cc_pagos_' + String(cid)); } catch { } try { localStorage.removeItem('pos_cc_reset_' + String(cid)); } catch { } ccRenderClientsList(); try { window.showToast?.('Cliente eliminado'); } catch { } }
function ccResetRead(cid) { try { return String(localStorage.getItem('pos_cc_reset_' + String(cid)) || '') || ''; } catch { return ''; } }
function ccResetWrite(cid, iso) { try { localStorage.setItem('pos_cc_reset_' + String(cid), String(iso || '')); } catch { } }
function ccTotalPaid(cid) { return (ccPaymentsRead(cid) || []).reduce((a, b) => a + Number(b.monto || 0), 0); }
function ccBuildClientEntries(cid) {
  const tks = ccTicketsRead(cid) || [];
  const pays = ccPaymentsRead(cid) || [];
  const cli = ccClientsRead().find(c => String(c.id) === String(cid));
  const cliName = String(cli?.nombre || '').trim();
  const out = [];
  for (let i = 0; i < tks.length; i++) {
    const t = tks[i] || {};
    out.push({ __type: 'ticket', __idx: i, numero: t.numero, fecha: t.fecha, empleado: t.empleado, items: t.items || [], total: Number(t.total || 0) });
  }
  for (const p of pays) {
    out.push({ __type: 'pago', numero: Number(p.ticket || 0) || null, fecha: p.fecha, empleado: p.user || p.username || '—', items: [{ codigo: 'CCPAY', nombre: (cliName ? `PAGO DE CLIENTE: ${cliName}` : 'PAGO DE CLIENTE'), precio: Number(p.monto || 0), cantidad: 1 }], total: Number(p.monto || 0) });
  }
  out.sort((a, b) => String(b.fecha || '') > String(a.fecha || '') ? 1 : -1);
  return out;
}
async function ccAddTicketConfirm(cid) { const numeroIn = document.getElementById('ticket-no')?.value; const numero = Number(numeroIn || 0) || null; const items = ccCartArray(); const total = ccCartTotal(); if (!items.length) { openMessageModal('El ticket está vacío.'); return; } const cli = ccClientsRead().find(c => String(c.id) === String(cid)); const labelNum = numero ? `#${numero}` : '(sin número)'; const ok = await appConfirm(`¿Agregar ticket ${labelNum} (${ccFormatARS(total)}) a la cuenta de ${cli?.nombre || 'cliente'}?`); if (!ok) return; const prev = ccTicketsRead(cid); const empleado = String(window.APP_USER?.name || window.APP_USER?.username || window.guard?.user?.nombre || '—'); prev.unshift({ numero, total, items, fecha: new Date().toISOString(), empleado, cliente: cli?.nombre || null, cliente_id: cid }); ccTicketsWrite(cid, prev); try { await fetch('/api/cc/inventario/ajustar', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ items }) }); } catch { } try { window.store?.cart?.clear?.(); window.announceRender?.(); } catch { } try { setNextTicketFromServer?.(); } catch { } try { window.showToast?.('Ticket agregado a cuenta corriente'); } catch { } }
function ccOpenClientTickets(cid) {
  const m = document.getElementById('cc-tickets-modal');
  if (!m) return;

  const entries = (ccBuildClientEntries(cid) || []).filter(e => e && (e.__type === 'ticket' || e.__type === 'pago'));
  const outst = ccOutstandingTotal(cid);
  m.__ccEntries = entries || [];
  m.__ccOffset = 0;
  m.__ccClientId = cid;

  const totEl = document.getElementById('cc-tickets-total');
  if (totEl) totEl.textContent = `Total en cuenta: ${ccFormatARS(outst)}`;

  const tb = document.getElementById('cc-tickets-tbody');
  if (tb) {
    tb.innerHTML = '';
  }

  ccAppendMoreTickets();

  const list = document.getElementById('cc-tickets-list');
  if (list && !list.__ccBound) {
    list.__ccBound = true;
    list.addEventListener('scroll', () => {
      try {
        const nearBottom = (list.scrollTop + list.clientHeight) >= (list.scrollHeight - 24);
        if (nearBottom) ccAppendMoreTickets();
      } catch { }
    });
  }

  if (tb && !tb.__ccClickBound) {
    tb.__ccClickBound = true;
    tb.addEventListener('click', async (e) => {
      const tr = e.target.closest('tr[data-idx]');
      if (!tr) return;
      const idx = Number(tr.dataset.idx || -1);
      if (idx < 0) return;

      const modal = document.getElementById('cc-tickets-modal');
      if (!modal) return;
      const all = modal.__ccEntries || [];
      const entry = all[idx] || null;
      if (!entry) return;

      const rawNumero = Number(entry.numero || 0) || 0;

      // Tickets de cuenta corriente: siempre abrir usando los datos guardados en la cuenta
      if (entry.__type === 'ticket') {
        try {
          const baseIdx = Number(entry.__idx);
          const localIdx = (Number.isFinite(baseIdx) && baseIdx >= 0) ? baseIdx : idx;
          ccOpenLocalTicketFromEntry(cid, localIdx);
        } catch { }
        return;
      }

      // Pagos de cuenta corriente: si tienen ticket asociado, abrir ese comprobante real
      if (entry.__type === 'pago' && rawNumero > 0) {
        try { closeAllModals?.(); } catch { }
        try {
          if (typeof window.openTicketByNumber === 'function') {
            await window.openTicketByNumber(rawNumero);
          } else {
            document.dispatchEvent(new CustomEvent('ticket:open', { detail: { numero: rawNumero } }));
          }
        } catch { }
        return;
      }
    });
  }

  // open modal
  m.classList.remove('hidden');
  m.classList.add('show');
  m.style.display = 'flex';
  m.setAttribute('aria-hidden', 'false');
  const bd = m.querySelector('.modal-backdrop');
  if (bd) {
    bd.onclick = () => ccCloseClientTickets();
  }
}
function ccFormatDateLocal(iso) {
  try {
    const d = new Date(String(iso || ''));
    if (Number.isNaN(d.getTime())) return '';
    const fmt = new Intl.DateTimeFormat('es-AR', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false
    });
    return fmt.format(d).replace(',', '');
  } catch {
    return '';
  }
}
function ccResumenItems(items, maxItems = 3, maxChars = 60) { if (!Array.isArray(items) || !items.length) return '—'; const parts = []; for (let i = 0; i < items.length && parts.length < maxItems; i++) { const it = items[i] || {}; const name = String(it.nombre || it.producto_nombre || '').trim(); if (!name) continue; parts.push(name); } let s = parts.join(' · '); if (s.length > maxChars) s = s.slice(0, maxChars - 1) + '…'; return s || '—'; }
function ccAppendMoreTickets() {
  const m = document.getElementById('cc-tickets-tbody');
  const modal = document.getElementById('cc-tickets-modal');
  if (!m || !modal) return;
  const all = modal.__ccEntries || [];
  let off = Number(modal.__ccOffset || 0);
  const chunk = all.slice(off, off + 10);
  if (!chunk.length) { return; }

  const rows = chunk.map((t, i) => {
    const isPago = t.__type === 'pago';
    const typeClass = isPago ? 'entry-pago' : 'entry-ticket';
    const typeLabel = isPago
      ? `<span class="badge badge-success"><i class="fa-solid fa-circle-arrow-up"></i> PAGO REGISTRADO</span>`
      : ccResumenItems(t.items || []);

    const hasNumeroPago = isPago && Number(t.numero || 0);
    const numText = hasNumeroPago ? `#${t.numero}` : (t.numero || '');
    const numAttr = hasNumeroPago ? String(t.numero) : '';

    return `<tr class="${typeClass}" data-idx="${off + i}" data-num="${numAttr}">
      <td style="font-weight:700; color:var(--pos-primary)">${numText}</td>
      <td style="font-size:0.85rem; opacity:0.8">${ccFormatDateLocal(t.fecha)}</td>
      <td style="font-weight:600">${t.empleado || '—'}</td>
      <td class="venta-cell">${typeLabel}</td>
      <td style="text-align:right; font-weight:900; ${isPago ? 'color:#10b981' : 'color:#ef4444'}">
        ${isPago ? '-' : ''}${ccFormatARS(t.total)}
      </td>
    </tr>`;
  }).join('');

  m.insertAdjacentHTML('beforeend', rows);
  modal.__ccOffset = off + chunk.length;
}
function ccOpenLocalTicketFromEntry(cid, idx) {
  const arr = ccTicketsRead(cid) || [];
  const t = arr[idx];
  if (!t) return;

  try { closeAllModals?.(); } catch { }
  try { ccCloseClientTickets?.(); } catch { }
  try { ccCloseModal?.(); } catch { }

  const elNo = document.getElementById('ticket-no');
  if (elNo) elNo.value = t.numero || '';
  if (typeof setTicketNo === 'function') setTicketNo(t.numero || '');
  if (typeof window.POS_startEdit === 'function') window.POS_startEdit(t.numero || null);

  const userResolved = t.empleado || (window.APP_USER?.nombre || window.APP_USER?.name || window.APP_USER?.username || '—');

  if (typeof loadTicketIntoCart === 'function') {
    const rawItems = Array.isArray(t.items) ? t.items : [];
    const items = rawItems.filter(it => {
      const codeRaw = it.codigo || it.code || it.producto_codigo || '';
      const codeUp = String(codeRaw || '').toUpperCase();
      return codeUp !== 'CCPAY';
    });
    loadTicketIntoCart({
      numero: t.numero,
      empleado: userResolved,
      fecha_local: t.fecha,
      items
    });
  }

  const cli = ccClientsRead().find(c => String(c.id) === String(cid));
  const cliName = String(t.cliente || cli?.nombre || '').trim() || 'CLIENTE';

  if (typeof updateFooter === 'function') {
    updateFooter({ fecha: t.fecha, modificando: t.numero, userLabel: userResolved });
  }

  try { window.__ccAdeudadoLabel = `TICKET ADEUDADO DE ${cliName}`; } catch { }

  if (typeof refreshConfirmButtonLabel === 'function') refreshConfirmButtonLabel();
  if (typeof refreshFooterEditBadge === 'function') refreshFooterEditBadge();
  if (typeof announceRender === 'function') announceRender();
}
function ccOpenLocalTicketByNumero(cid, numero) { const arr = ccTicketsRead(cid) || []; const t = arr.find(x => Number(x.numero || 0) === Number(numero || 0)); if (!t) return; try { closeAllModals?.(); } catch { } try { ccCloseClientTickets?.(); } catch { } try { ccCloseModal?.(); } catch { } const elNo = document.getElementById('ticket-no'); if (elNo) elNo.value = t.numero; if (typeof setTicketNo === 'function') setTicketNo(t.numero); if (typeof window.POS_startEdit === 'function') window.POS_startEdit(t.numero); const userResolved = t.empleado || (window.APP_USER?.nombre || window.APP_USER?.name || window.APP_USER?.username || '—'); if (typeof loadTicketIntoCart === 'function') loadTicketIntoCart({ numero: t.numero, empleado: userResolved, fecha_local: t.fecha, items: (t.items || []).map(it => ({ codigo: it.codigo || it.code || '', nombre: it.nombre, precio: it.precio, cantidad: it.cantidad || it.qty || 1 })) }); if (typeof updateFooter === 'function') updateFooter({ fecha: t.fecha, modificando: t.numero, userLabel: userResolved }); if (typeof refreshConfirmButtonLabel === 'function') refreshConfirmButtonLabel(); if (typeof refreshFooterEditBadge === 'function') refreshFooterEditBadge(); if (typeof announceRender === 'function') announceRender(); }
function ccOpenPaymentsModal(cid) { const m = document.getElementById('cc-payments-modal'); if (!m) return; m.__cid = cid; const tb = document.getElementById('cc-payments-tbody'); if (tb) tb.innerHTML = '<tr><td colspan="3" style="padding:12px">Sin pagos</td></tr>'; const arr = ccPaymentsRead(cid) || []; const rows = arr.map(p => `<tr><td>${String(p.medio || '').toUpperCase()}</td><td>${ccFormatDateLocal(p.fecha)}</td><td style="text-align:right">${p.full ? 'Total' : ccFormatARS(Number(p.monto || 0))}</td></tr>`).join(''); if (tb) tb.innerHTML = rows || '<tr><td colspan="3" style="padding:12px">Sin pagos</td></tr>'; m.classList.remove('hidden'); m.classList.add('show'); m.style.display = 'flex'; m.setAttribute('aria-hidden', 'false'); const bd = m.querySelector('.modal-backdrop'); if (bd) bd.onclick = () => ccClosePaymentsModal(); }
function ccClosePaymentsModal() { const m = document.getElementById('cc-payments-modal'); if (!m) return; m.classList.add('hidden'); m.classList.remove('show'); m.style.display = 'none'; m.setAttribute('aria-hidden', 'true'); }
function ccCloseClientTickets() { const m = document.getElementById('cc-tickets-modal'); if (!m) return; m.classList.add('hidden'); m.classList.remove('show'); m.style.display = 'none'; m.setAttribute('aria-hidden', 'true'); }
function holdsWrite(arr) {
  try { localStorage.setItem('pos_holds', JSON.stringify(arr || [])); } catch { }
  try { refreshHoldsBadge?.(); } catch { }
}
function holdsRemoveById(id) {
  try {
    const arr = holdsRead();
    const next = arr.filter(h => String(h.id) !== String(id));
    holdsWrite(next);
    try { renderHoldsTabs?.(); } catch { }
    try { refreshHoldsBadge?.(); } catch { }
    try {
      const modal = document.getElementById('holds-modal');
      if (modal && !modal.classList.contains('hidden')) renderHoldsList?.();
    } catch { }
  } catch { }
}
function holdsRemoveByTicketNo(ticketNo) {
  try {
    const arr = holdsRead();
    const next = arr.filter(h => Number(h.ticketNo || 0) !== Number(ticketNo || 0));
    holdsWrite(next);
    try { renderHoldsTabs?.(); } catch { }
    try { refreshHoldsBadge?.(); } catch { }
    try {
      const modal = document.getElementById('holds-modal');
      if (modal && !modal.classList.contains('hidden')) renderHoldsList?.();
    } catch { }
  } catch { }
}
function holdsRemoveByCandidates(cands) {
  try {
    const arr = holdsRead();
    const norm = (v) => String(Number(v || 0) || String(v || '')).trim();
    const set = new Set((cands || []).map(norm).filter(Boolean));
    const next = arr.filter(h => !set.has(norm(h.ticketNo)));
    holdsWrite(next);
    try { renderHoldsTabs?.(); } catch { }
    try { refreshHoldsBadge?.(); } catch { }
    try {
      const modal = document.getElementById('holds-modal');
      if (modal && !modal.classList.contains('hidden')) renderHoldsList?.();
    } catch { }
  } catch { }
}
function summarize(items) {
  const names = (items || []).map(i => String(i.nombre || i.name || i.codigo || i.id)).filter(Boolean);
  const head = names.slice(0, 3).join(', ');
  const more = names.length > 3 ? ` +${names.length - 3}` : '';
  return head + more;
}
function parkCurrentTicket() {
  try {
    const arr = holdsRead();
    const itemsArr = (window.store?.cart instanceof Map)
      ? Array.from(window.store.cart.values())
      : (Array.isArray(window.store?.cart) ? window.store.cart : []);
    if (!itemsArr || itemsArr.length === 0) return;
    const ticketNo = Number(document.getElementById('ticket-no')?.value || window.store?.ticketNo || 0) || null;
    const nowISO = new Date().toISOString();
    const hid = String(window.store?.activeHoldId || '');
    const idxById = hid ? arr.findIndex(h => String(h.id) === hid) : -1;
    if (idxById >= 0) {
      const prev = arr[idxById] || {};
      const updated = { ...prev, items: itemsArr, updatedAt: nowISO };
      arr.splice(idxById, 1);
      arr.unshift(updated);
    } else {
      const uniqueId = `H${Date.now()}${Math.floor(Math.random() * 1000)}`;
      const hold = { id: uniqueId, ticketNo, items: itemsArr, createdAt: nowISO };
      arr.unshift(hold);
      try { if (window.store) window.store.activeHoldId = null; } catch { }
    }
    holdsWrite(arr);
    try { window.store?.cart?.clear?.(); window.announceRender?.(); } catch { }
    try { setNextTicketFromServer?.(); } catch { }
    try { renderHoldsTabs(); } catch { }
  } catch { }
}
function renderHoldsList() {
  const list = document.getElementById('holds-list');
  if (!list) return;
  const arr = holdsRead();
  list.innerHTML = arr.map(h => {
    const sum = summarize(h.items || []);
    const date = new Date(h.createdAt || Date.now());
    const dateStr = date.toLocaleDateString();
    const timeStr = date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    const total = (h.items || []).reduce((acc, it) => acc + (Number(it.precio || 0) * Number(it.cantidad || 0)), 0);

    return `
      <div class="hold-card" data-hold-id="${h.id}">
        <div class="hold-card-header">
          <div class="hold-badge">TIEMPO: ${timeAgo(date)}</div>
          <div class="hold-total">${ccFormatARS(total)}</div>
        </div>
        <div class="hold-card-body">
          <div class="hold-info">
            <span class="hold-date"><i class="fa-solid fa-calendar-day"></i> ${dateStr} ${timeStr}</span>
          </div>
          <div class="hold-summary">${sum || 'Sin productos'}</div>
        </div>
        <div class="hold-card-actions">
          <button class="btn-resume" data-action="resume" data-id="${h.id}">
            <i class="fa-solid fa-play"></i> RECUPERAR
          </button>
          <button class="btn-remove" data-action="remove" data-id="${h.id}">
            <i class="fa-solid fa-trash-can"></i>
          </button>
        </div>
      </div>`;
  }).join('') || '<div class="empty-state-holds">No hay tickets en espera</div>';
}

function timeAgo(date) {
  const seconds = Math.floor((new Date() - date) / 1000);
  if (seconds < 60) return `${seconds}s`;
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes}m`;
  const hours = Math.floor(minutes / 60);
  return `${hours}h`;
}
async function openHoldsModal() {
  if (typeof window.cajaRequiredPrompt === 'function') {
    const ok = await window.cajaRequiredPrompt();
    if (!ok) return;
  }
  const m = document.getElementById('holds-modal');
  if (!m) return;
  renderHoldsList();
  m.classList.remove('hidden');
  m.classList.add('show');
  m.setAttribute('aria-hidden', 'false');
  try { document.documentElement.classList.add('modal-open'); } catch { }

  try {
    m.style.display = 'flex';
    m.style.visibility = 'visible';

    // Use local backdrop
    let bd = m.querySelector('.modal-backdrop');
    if (!bd) {
      bd = document.createElement('div');
      bd.className = 'modal-backdrop';
      m.insertBefore(bd, m.firstChild);
    }

    bd.style.display = 'block';
    bd.style.pointerEvents = 'auto';

    // Close on backdrop click
    bd.onclick = (e) => {
      e.stopPropagation();
      closeHoldsModal();
    };

    // Cerrar al clickear fuera de la card (en el contenedor modal mismo si es flex)
    m.onclick = (e) => {
      if (e.target === m) {
        closeHoldsModal();
      }
    };
  } catch { }

  // ESC para cerrar (solo vincular una vez)
  try {
    if (!m.dataset.escBound) {
      m.dataset.escBound = '1';
      m._escHandler = (ev) => { if (ev.key === 'Escape') { ev.preventDefault(); closeHoldsModal(); } };
      document.addEventListener('keydown', m._escHandler, { capture: true });
    }
  } catch { }
}

function closeHoldsModal() {
  const m = document.getElementById('holds-modal');
  if (!m) return;
  m.classList.add('hidden');
  m.classList.remove('show');
  m.setAttribute('aria-hidden', 'true');
  try { document.documentElement.classList.remove('modal-open'); } catch { }
  try {
    m.style.display = 'none';
    const bd = m.querySelector('.modal-backdrop');
    if (bd) { bd.style.display = 'none'; bd.style.pointerEvents = 'none'; }
  } catch { }
  // Remover ESC handler
  try {
    if (m._escHandler) { document.removeEventListener('keydown', m._escHandler, { capture: true }); m._escHandler = null; }
    m.dataset.escBound = '';
  } catch { }
}
function resumeHold(id) {
  const arr = holdsRead();
  const idx = arr.findIndex(h => String(h.id) === String(id));
  if (idx < 0) return;
  const h = arr[idx];
  try {
    try { if (window.store) window.store.activeHoldId = String(id); } catch { }
    if (window.store) {
      window.store.cart = new Map();
      for (const it of (h.items || [])) {
        const key = String(it.id ?? it.codigo ?? it.nombre);
        window.store.cart.set(key, { ...it });
      }
      try { window.announceRender?.(); } catch { }
    }
    const elNo = document.getElementById('ticket-no');
    if (elNo) elNo.value = String(h.ticketNo || elNo.value || '');
    try { setTicketNo?.(h.ticketNo || elNo.value); } catch { }
    try { refreshConfirmButtonLabel?.(); refreshFooterEditBadge?.(); } catch { }
    try {
      const s = document.querySelector('#search,#product-search,#search-input,#buscar');
      if (s) { s.disabled = false; s.removeAttribute('readonly'); s.focus(); s.select?.(); }
    } catch { }
    try { ensureConfirmTotal?.(); } catch { }
    try { window.store?.els?.ticketView?.render?.(); } catch { }
  } catch { }
}

function renderHoldsTabs() {
  const root = document.getElementById('holds-tabs');
  if (!root) return;
  root.innerHTML = '';
  try { root.classList.add('hidden'); } catch { }
  try { refreshHoldsBadge?.(); } catch { }
}

document.addEventListener('DOMContentLoaded', () => {
  const holdBtn = document.getElementById('hold');
  const openHoldsBtn = document.getElementById('open-holds');
  const devolucionBtn = document.getElementById('devolucion-open');
  const ccOpenBtn = document.getElementById('cc-open');
  const salidaOpenBtn = document.getElementById('salida-open');

  holdBtn?.addEventListener('click', () => {
    const size = (window.store?.cart instanceof Map) ? window.store.cart.size : (Array.isArray(window.store?.cart) ? window.store.cart.length : 0);
    if (!size) return;
    parkCurrentTicket();
  });
  openHoldsBtn?.addEventListener('click', () => openHoldsModal());
  document.getElementById('holds-modal')?.addEventListener('click', (e) => {
    if (e.target && e.target.matches('.modal-close')) closeHoldsModal();
  });
  document.getElementById('holds-list')?.addEventListener('click', (e) => {
    const btn = e.target.closest('button[data-action]');
    if (!btn) return;
    const act = btn.getAttribute('data-action');
    const id = btn.getAttribute('data-id');
    if (!act || !id) return;
    if (act === 'remove') {
      const arr = holdsRead().filter(h => String(h.id) !== String(id));
      holdsWrite(arr);
      renderHoldsList();
      try { renderHoldsTabs(); } catch { }
    }
    if (act === 'resume') {
      resumeHold(id);
      closeHoldsModal();
    }
  });
  document.getElementById('holds-tabs')?.addEventListener('click', (e) => { /* deshabilitado: abrir solo desde open-holds */ });
  try { renderHoldsTabs(); } catch { }
  try { refreshHoldsBadge(); } catch { }

  document.addEventListener('keydown', (e) => {
    if (e.key === 'F1') {
      e.preventDefault();
      holdBtn?.click();
    } else if (e.key === 'F3') {
      e.preventDefault();
      devolucionBtn?.click();
    } else if (e.key === 'F4') {
      e.preventDefault();
      ccOpenBtn?.click();
    } else if (e.key === 'F5') {
      e.preventDefault();
      salidaOpenBtn?.click();
    } else if (e.key === 'F6') {
      e.preventDefault();
      openHoldsBtn?.click();
    }
  });

  // CC bindings
  document.getElementById('cc-open')?.addEventListener('click', async (e) => {
    e.preventDefault();
    try { await refreshGuardTurno(); } catch { }
    if (!window.guard?.user) {
      await sessionRequiredPrompt();
      return;
    }
    if (!window.__cajaOpen) {
      const okCaja = typeof cajaRequiredPrompt === 'function' ? await cajaRequiredPrompt() : false;
      if (!window.__cajaOpen) return;
    }
    ccOpenModal();
  });
  document.querySelectorAll('[data-close="cc-modal"]').forEach(el => {
    if (!el.dataset._ccCloseBound) {
      el.dataset._ccCloseBound = '1';
      el.addEventListener('click', (e) => { e.preventDefault(); ccCloseModal(); }, { capture: true });
    }
  });
  document.getElementById('cc-search')?.addEventListener('input', () => ccRenderClientsList());
  document.getElementById('cc-new')?.addEventListener('click', () => ccNewClient());
  document.getElementById('cc-new-save')?.addEventListener('click', () => ccCreateClientSave());
  document.getElementById('cc-new-cancel')?.addEventListener('click', () => ccCloseNewClientModal());
  document.querySelectorAll('[data-close="cc-new-modal"]').forEach(el => {
    el.addEventListener('click', (e) => { e.preventDefault(); ccCloseNewClientModal(); });
  });
  document.getElementById('cc-list')?.addEventListener('click', (e) => {
    const btn = e.target.closest('button[data-act]');
    const card = e.target.closest('.cc-card');
    if (!btn || !card) return;

    const act = btn.getAttribute('data-act');
    const cid = card.getAttribute('data-id');
    if (!act || !cid) return;

    if (act === 'add') { ccAddTicketConfirm(cid); ccCloseModal(); }
    if (act === 'list') { ccOpenClientTickets(cid); }
    if (act === 'pay') { ccOpenPayModal(cid); }
    if (act === 'del') { ccDeleteClientConfirm(cid); }
  });
  document.querySelectorAll('[data-close="cc-tickets-modal"]').forEach(el => {
    if (!el.dataset._ccTicketsCloseBound) {
      el.dataset._ccTicketsCloseBound = '1';
      el.addEventListener('click', (e) => { e.preventDefault(); ccCloseClientTickets(); }, { capture: true });
    }
  });
  document.querySelectorAll('[data-close="cc-pay-modal"]').forEach(el => {
    if (!el.dataset._ccPayCloseBound) {
      el.dataset._ccPayCloseBound = '1';
      el.addEventListener('click', (e) => { e.preventDefault(); ccClosePayModal(); }, { capture: true });
    }
  });
  document.getElementById('cc-payments-open')?.addEventListener('click', () => { const cid = document.getElementById('cc-tickets-modal')?.__ccClientId; if (cid) ccOpenPaymentsModal(cid); });
  document.querySelectorAll('[data-close="cc-payments-modal"]').forEach(el => { if (!el.dataset._ccPaymentsCloseBound) { el.dataset._ccPaymentsCloseBound = '1'; el.addEventListener('click', (e) => { e.preventDefault(); ccClosePaymentsModal(); }, { capture: true }); } });
  document.getElementById('cc-pay-all')?.addEventListener('click', () => { const inp = document.getElementById('cc-pay-amount'); const cid = (document.getElementById('cc-pay-modal')?.__cid) || ''; const total = ccOutstandingTotal(cid); if (inp) inp.value = String(Number(total || 0)); });
  document.getElementById('cc-pay-start')?.addEventListener('click', () => { const inp = document.getElementById('cc-pay-amount'); const cid = (document.getElementById('cc-pay-modal')?.__cid) || ''; const val = Number(inp?.value || 0); if (!cid || val <= 0) return; ccStartClientPayment(cid, val); });

  const salidaModal = document.getElementById('salida-modal');
  const salidaNombre = document.getElementById('salida-nombre');
  const salidaMonto = document.getElementById('salida-monto');
  const salidaCancel = document.getElementById('salida-cancel');
  const salidaSave = document.getElementById('salida-save');
  if (salidaOpenBtn && salidaModal && salidaNombre && salidaMonto && salidaCancel && salidaSave) {
    const closeSalidaModal = () => {
      salidaModal.classList.add('hidden');
      salidaModal.classList.remove('show');
      salidaModal.style.display = 'none';
      salidaModal.setAttribute('aria-hidden', 'true');
      const bd = salidaModal.querySelector('.modal-backdrop');
      if (bd) {
        bd.style.display = 'none';
        bd.style.pointerEvents = 'none';
      }
      try { document.body.classList.remove('modal-open'); } catch { }
      if (salidaModal._escHandler) {
        document.removeEventListener('keydown', salidaModal._escHandler, { capture: true });
        salidaModal._escHandler = null;
      }
      salidaModal.dataset.escBound = '';
    };
    const salidaListBody = document.getElementById('salida-list-body');
    let salidaEditId = null;
    const renderSalidas = (items) => {
      if (!salidaListBody) return;
      salidaListBody.innerHTML = '';
      if (!items || !items.length) {
        salidaListBody.innerHTML = '<tr><td colspan="4" class="empty-msg">No hay salidas hoy</td></tr>';
        return;
      }
      // items.forEach...
      items.forEach(it => {
        const tr = document.createElement('tr');

        const tdConcepto = document.createElement('td');
        tdConcepto.innerHTML = `<div style="font-weight:700">${it.concepto || 'Sin concepto'}</div><div style="font-size:0.7rem; opacity:0.6">ID: ${it.id}</div>`;

        const tdFecha = document.createElement('td');
        const d = new Date(it.created_at);
        tdFecha.textContent = d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

        const tdMonto = document.createElement('td');
        tdMonto.style.textAlign = 'right';
        tdMonto.style.fontWeight = '900';
        tdMonto.style.color = 'var(--pos-danger)';
        tdMonto.textContent = Number(it.monto || 0).toLocaleString('es-AR', { style: 'currency', currency: 'ARS', maximumFractionDigits: 0 });

        const tdAcciones = document.createElement('td');
        tdAcciones.style.textAlign = 'right';

        const btnEdit = document.createElement('button');
        btnEdit.className = 'btn-icon-premium';
        btnEdit.innerHTML = '<i class="fa-solid fa-pen-to-square"></i>';
        btnEdit.onclick = (e) => {
          e.preventDefault();
          salidaEditId = it.id || null;
          salidaNombre.value = it.concepto || '';
          salidaMonto.value = Number(it.monto || 0) || '';
          salidaNombre.focus();
        };

        const btnDel = document.createElement('button');
        btnDel.className = 'btn-icon-premium danger';
        btnDel.innerHTML = '<i class="fa-solid fa-trash-can"></i>';
        btnDel.onclick = async (e) => {
          e.preventDefault();
          const ok = await appConfirm(`¿Eliminar la salida "${it.concepto}"?`);
          if (!ok) return;
          const r = await fetch('/api/caja/salidas/' + encodeURIComponent(it.id), { method: 'DELETE' });
          if (r.ok) {
            const up = await fetch('/api/caja/salidas');
            if (up.ok) {
              const data = await up.json();
              renderSalidas(data.items || []);
            }
            if (typeof cajaSync === 'function') cajaSync();
          }
        };

        tdAcciones.appendChild(btnEdit);
        tdAcciones.appendChild(btnDel);

        tr.appendChild(tdConcepto);
        tr.appendChild(tdFecha);
        tr.appendChild(tdMonto);
        tr.appendChild(tdAcciones);
        salidaListBody.appendChild(tr);
      });
    };

    const loadSalidas = async () => {
      if (!salidaListBody) return;
      try {
        const r = await fetch('/api/caja/salidas', { credentials: 'include' });
        const d = await r.json();
        if (d && d.ok && Array.isArray(d.items)) {
          renderSalidas(d.items);
        } else {
          renderSalidas([]);
        }
      } catch {
        renderSalidas([]);
      }
    };
    const openSalidaModal = async () => {
      try { await refreshGuardTurno(); } catch { }
      if (!window.guard?.user) {
        await sessionRequiredPrompt();
        return;
      }
      if (typeof window.syncCajaStatusFromServer === 'function') {
        try { await window.syncCajaStatusFromServer(); } catch { }
      }
      if (!window.__cajaOpen) {
        const okCaja = typeof cajaRequiredPrompt === 'function' ? await cajaRequiredPrompt() : false;
        if (!window.__cajaOpen) return;
      }
      salidaNombre.value = '';
      salidaMonto.value = '';
      salidaEditId = null;
      salidaModal.classList.remove('hidden');
      salidaModal.classList.add('show');
      salidaModal.style.display = 'flex';
      salidaModal.setAttribute('aria-hidden', 'false');
      const bd = salidaModal.querySelector('.modal-backdrop');
      if (bd) {
        bd.style.display = 'block';
        bd.style.pointerEvents = 'auto';
        bd.onclick = () => closeSalidaModal();
      }
      try { document.body.classList.add('modal-open'); } catch { }
      if (!salidaModal.dataset.escBound) {
        salidaModal.dataset.escBound = '1';
        salidaModal._escHandler = (ev) => { if (ev.key === 'Escape') { ev.preventDefault(); closeSalidaModal(); } };
        document.addEventListener('keydown', salidaModal._escHandler, { capture: true });
      }
      await loadSalidas();
      salidaNombre.focus();
    };
    salidaModal.querySelectorAll('[data-close="salida-modal"]').forEach(el => {
      if (!el.dataset._salidaCloseBound) {
        el.dataset._salidaCloseBound = '1';
        el.addEventListener('click', (e) => {
          e.preventDefault();
          closeSalidaModal();
        }, { capture: true });
      }
    });
    if (!salidaModal.dataset.escBound) {
      salidaModal.dataset.escBound = '1';
      salidaModal._escHandler = (ev) => {
        if (ev.key === 'Escape') {
          ev.preventDefault();
          closeSalidaModal();
        }
      };
      document.addEventListener('keydown', salidaModal._escHandler, { capture: true });
    }
    salidaNombre.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        try { salidaMonto.focus(); } catch { }
      }
    });
    salidaMonto.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        try { salidaSave.click(); } catch { }
      }
    });
    salidaOpenBtn.addEventListener('click', async (e) => {
      e.preventDefault();
      await openSalidaModal();
    });
    salidaCancel.addEventListener('click', (e) => {
      e.preventDefault();
      closeSalidaModal();
    });
    salidaSave.addEventListener('click', async (e) => {
      e.preventDefault();
      const nombre = String(salidaNombre.value || '').trim();
      const monto = Number(salidaMonto.value || 0);
      if (!nombre || !(monto > 0)) {
        openMessageModal('Ingresá un concepto y un monto mayor a cero.');
        return;
      }
      try {
        const payload = { concepto: nombre, monto };
        if (salidaEditId) payload.id = salidaEditId;
        const r = await fetch('/api/caja/salidas', {
          method: 'POST',
          credentials: 'include',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload)
        });
        let text = '';
        let data = null;
        try {
          text = await r.text();
          data = text ? JSON.parse(text) : null;
        } catch { }
        if (!r.ok || !data || data.ok === false) {
          const code = data && typeof data.error === 'string' ? data.error : '';
          if (code === 'CAJA_NO_ABIERTA') {
            openMessageModal('Debés abrir la caja antes de registrar una salida de dinero.');
          } else if (code === 'BAD_INPUT') {
            openMessageModal('Ingresá un concepto y un monto mayor a cero.');
          } else {
            openMessageModal('No se pudo registrar la salida de dinero');
          }
          return;
        }
        try {
          await loadSalidas();
        } catch { }
        salidaNombre.value = '';
        salidaMonto.value = '';
        salidaEditId = null;
        try {
          window.showToast?.('Salida de dinero registrada');
        } catch { }
        try { salidaNombre.focus(); } catch { }
      } catch (err) {
        openMessageModal('No se pudo registrar la salida de dinero');
      }
    });
  }
});

function ccOutstandingTotal(cid) { const sumTk = (ccTicketsRead(cid) || []).reduce((a, b) => a + Number(b.total || 0), 0); const resetAt = ccResetRead(cid); const paysAll = ccPaymentsRead(cid) || []; const pays = resetAt ? paysAll.filter(p => String(p.fecha || '') >= String(resetAt || '')) : paysAll; const sumPay = pays.reduce((a, b) => a + Number(b.monto || 0), 0); return Math.max(0, sumTk - sumPay); }
async function ccOpenPayModal(cid) {
  try { await refreshGuardTurno(); } catch { }
  if (!window.guard?.user) {
    await sessionRequiredPrompt();
    return;
  }
  if (typeof window.syncCajaStatusFromServer === 'function') {
    try { await window.syncCajaStatusFromServer(); } catch { }
  }
  if (!window.__cajaOpen) {
    const okCaja = typeof cajaRequiredPrompt === 'function' ? await cajaRequiredPrompt() : false;
    if (!window.__cajaOpen) return;
  }
  const m = document.getElementById('cc-pay-modal'); if (!m) return;
  const cli = ccClientsRead().find(c => String(c.id) === String(cid));
  const tot = ccOutstandingTotal(cid);
  const lbl = document.getElementById('cc-pay-client'); if (lbl) lbl.textContent = cli ? `Cliente: ${cli.nombre}` : 'Cliente';
  const out = document.getElementById('cc-pay-outstanding'); if (out) out.textContent = `Total adeudado: ${ccFormatARS(tot)}`;
  const inp = document.getElementById('cc-pay-amount'); if (inp) inp.value = '';
  m.__cid = cid;
  m.classList.remove('hidden');
  m.classList.add('show');
  m.style.display = 'flex';
  m.setAttribute('aria-hidden', 'false');
  const bd = m.querySelector('.modal-backdrop'); if (bd) bd.onclick = () => ccClosePayModal();
}
function ccClosePayModal() { const m = document.getElementById('cc-pay-modal'); if (!m) return; m.classList.add('hidden'); m.classList.remove('show'); m.style.display = 'none'; m.setAttribute('aria-hidden', 'true'); }
function ccStartClientPayment(cid, monto) { try { closeAllModals?.(); } catch { } const cli = ccClientsRead().find(c => String(c.id) === String(cid)); const tk = { numero: null, items: [{ codigo: 'CCPAY', nombre: `PAGO DE CLIENTE: ${cli?.nombre || ''}`, precio: Number(monto || 0), cantidad: 1 }], total: Number(monto || 0) }; try { loadTicketIntoCart?.(tk); } catch { } try { ensureConfirmTotal?.(); } catch { } try { refreshConfirmButtonLabel?.(); } catch { } try { window.__ccPayContext = { cid, monto: Number(monto || 0) }; } catch { } try { window.payModal?.open?.(); } catch { const btn = document.getElementById('confirm') || document.getElementById('confirmar'); btn?.click(); } }
function ccApplyPaymentToTickets(cid, monto) { const pay = Number(monto || 0); if (!(pay > 0)) return; const outstandingPrev = ccOutstandingTotal(cid); if (pay >= outstandingPrev) { ccTicketsWrite(cid, []); } }

document.addEventListener('ticket:confirmado', (ev) => { try { const ctx = window.__ccPayContext || null; if (!ctx) return; const { cid, monto } = ctx; const medio = String(ev?.detail?.medio_pago || '').toUpperCase(); const numero = Number(ev?.detail?.numero || 0); const nowISO = new Date().toISOString(); const outstandingPrev = ccOutstandingTotal(cid); const full = Number(monto || 0) >= outstandingPrev; const prev = ccPaymentsRead(cid); const userLabel = String(window.APP_USER?.nombre || window.APP_USER?.name || window.APP_USER?.username || window.guard?.user?.nombre || window.guard?.user?.username || '—'); prev.push({ monto, medio, fecha: nowISO, ticket: numero, full, user: userLabel }); ccPaymentsWrite(cid, prev); if (full) { ccTicketsWrite(cid, []); ccResetWrite(cid, nowISO); } window.__ccPayContext = null; const modal = document.getElementById('cc-tickets-modal'); if (modal && !modal.classList.contains('hidden')) ccOpenClientTickets(cid); try { window.showToast?.('Pago de cuenta registrado'); } catch { } } catch { } });
document.getElementById('app-msg-ok')?.addEventListener('click', () => closeMessageModal());
document.querySelector('[data-close="app-msg-modal"]')?.addEventListener('click', () => closeMessageModal());

// ================= Delegación única para abrir tickets (blindada) =================
function mountTicketsClickDelegation() {
  const containers = [
    document.querySelector('#tickets-list'),
    document.querySelector('#historial-list'),
    document.querySelector('.tickets-list'),
    document // fallback global
  ].filter(Boolean);

  const readNum = (el) => {
    if (!el) return 0;
    // atributos típicos + variantes frecuentes
    const candidates = [
      'data-num', 'data-numero', 'data-nro', 'data-no',
      'data-ticket', 'data-ticket-id', 'data-ticket_id',
      'data-id'
    ];
    for (const name of candidates) {
      const v = el.getAttribute?.(name);
      if (v && /^\d+$/.test(String(v))) return Number(v);
    }

    // dataset keys comunes
    const ds = el.dataset || {};
    const dsKeys = ['num', 'numero', 'nro', 'no', 'ticket', 'ticketId', 'ticket_id', 'id'];
    for (const k of dsKeys) {
      const v = ds[k];
      if (v && /^\d+$/.test(String(v))) return Number(v);
    }

    // buscar dentro de descendientes por atributos estándar
    const inner = el.querySelector('[data-num],[data-numero],[data-nro],[data-ticket],[data-ticket-id],[data-ticket_id]');
    if (inner) {
      const v = inner.getAttribute('data-num') || inner.getAttribute('data-numero') || inner.getAttribute('data-nro') || inner.getAttribute('data-ticket') || inner.getAttribute('data-ticket-id') || inner.getAttribute('data-ticket_id');
      if (v && /^\d+$/.test(String(v))) return Number(v);
    }

    // fallback por enlaces con query ?ticket=123
    const a = el.closest('a[href]') || el.querySelector('a[href]');
    if (a && typeof URL === 'function') {
      try {
        const u = new URL(a.href, location.href);
        const qTicket = u.searchParams.get('ticket') || u.searchParams.get('numero');
        if (qTicket && /^\d+$/.test(qTicket)) return Number(qTicket);
      } catch { }
    }

    // fallback por texto con número visible (sin regex)
    const txt = String(el.textContent || '');
    let buf = '';
    for (let i = 0; i < txt.length; i++) {
      const ch = txt[i];
      if (ch >= '0' && ch <= '9') { buf += ch; }
      else if (buf) break;
    }
    if (buf) return Number(buf);

    return 0;
  };

  const handler = async (ev) => {
    if (ev.target && ev.target.closest && (
      ev.target.closest('#holds-tabs') ||
      ev.target.closest('#caja-arqueo-pos-wrap') ||
      ev.target.closest('#arqueos-list-wrap') ||
      ev.target.closest('#user-mini-panel') ||
      ev.target.closest('.cm-card') ||
      ev.target.closest('.modal-card') ||
      ev.target.closest('.cierre-modal') ||
      ev.target.closest('#cierre-modal')
    )) {
      return;
    }
    if (ev.target && ev.target.closest && (ev.target.closest('#tickets-modal') || ev.target.closest('#holds-modal') || ev.target.closest('#cc-tickets-modal'))) {
      return;
    }
    const el = ev.target.closest?.(
      'tr[data-num], [data-num], [data-numero], [data-ticket], [data-id], .ticket-row-mini'
    );
    if (!el) return;
    const num = readNum(el);
    if (!num) return;
    ev.preventDefault();
    // Abrir por API directa
    if (typeof window.openTicketByNumber === 'function') {
      window.openTicketByNumber(num);
    } else {
      document.dispatchEvent(new CustomEvent('tickets:open', { detail: { numero: num } }));
    }
  };

  // bind en CAPTURE para adelantarnos a otros stopPropagation
  containers.forEach(root => {
    if (root._ticketsDelegBound) return;
    root._ticketsDelegBound = true;
    root.addEventListener('click', handler, true);
    root.addEventListener('keydown', (ev) => {
      if (ev.key !== 'Enter') return;
      handler(ev);
    }, true);
  });

  // Evitar doble binding global si ya se encadenó document en containers
  // (document ya está en containers, no agregamos otra vez)
}










function hasVisibleModal() {
  try {
    const mods = document.querySelectorAll('.modal, #picker-modal, .confirm-overlay');
    for (const m of mods) {
      const style = getComputedStyle(m);
      if (style.display === 'none' || style.visibility === 'hidden' || style.opacity === '0') continue;
      const rect = m.getBoundingClientRect();
      if (rect.width < 5 || rect.height < 5) continue;
      if (rect.bottom < 0 || rect.top > window.innerHeight) continue;
      return true;
    }
  } catch { }
  return false;
}

// ================= INIT =================
applyTheme();
refreshConfirmButtonLabel();
refreshFooterEditBadge();
(function installClickUnlockFailsafe() {
  if (window.__posClickUnlockReady) return;
  window.__posClickUnlockReady = true;
  document.addEventListener('click', () => {
    try {
      const hasModalFlag =
        document.documentElement.classList.contains('modal-open') ||
        document.documentElement.classList.contains('cierre-open') ||
        document.body.classList.contains('modal-open') ||
        document.body.classList.contains('locked');
      if (!hasModalFlag) return;
      if (hasVisibleModal()) return;
      if (typeof window.unfreezeUI === 'function') {
        window.unfreezeUI();
      } else {
        document.body.classList.remove('modal-open', 'locked');
        document.documentElement.classList.remove('modal-open', 'cierre-open', 'sugg-open');
      }
    } catch { }
  }, true);
})();

(function ensureSearchFocusIdle() {
  const sel = '#search,#product-search,#search-input,#buscar';
  setInterval(() => {
    try {
      if (hasVisibleModal()) return;
      const active = document.activeElement;
      if (active && active.matches && active.matches(sel)) return;
      if (!active || active === document.body || active === document.documentElement) {
        const s0 = document.querySelector(sel);
        if (!s0) return;
        s0.disabled = false;
        s0.removeAttribute('readonly');
        s0.style.pointerEvents = '';
        s0.removeAttribute('inert');
        s0.focus();
        s0.select?.();
        return;
      }
      if (active && active.closest && active.closest('#ticket-lines, #tickets-list, .ticket-grid, .ticket-line, .ticket-row')) return;
      const tag = active.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'BUTTON' || tag === 'SELECT' || tag === 'A') return;
      if (active.isContentEditable) return;
      const s = document.querySelector(sel);
      if (!s) return;
      s.disabled = false;
      s.removeAttribute('readonly');
      s.style.pointerEvents = '';
      s.removeAttribute('inert');
      s.focus();
      s.select?.();
    } catch { }
  }, 5000);
})();



// Login OK / habilitar POS sin pre-crear ticket
document.addEventListener('app-auth', async (ev) => {
  if (ev?.detail === 'logged-in') {

    // 🔥 HABILITAR TECLADO GLOBAL


    // 🔥 CERRAR LOGIN DE VERDAD
    const loginOverlay = document.getElementById("login-overlay");
    if (loginOverlay) loginOverlay.style.display = "none";
    try { closeTicketsAndLogin(); } catch { }
    try { window.ModalManager?.closeAll?.(); } catch { }
    try { closeAllModals?.(); } catch { }
    try {
      document.querySelectorAll('.modal-backdrop, .backdrop, .pos-pay-backdrop, .cm-backdrop, .um-backdrop, #cm-wrap')
        .forEach(el => { try { el.remove(); } catch { } });
    } catch { }

    // 🔥 El usuario puede usar el POS
    window.__openingTicketAfterGate = false;
  }
});

// === FAILSAFE GLOBAL: si estoy editando y ALGUIEN intenta POST /api/tickets/confirmar,
// lo reescribo a PUT /api/tickets/:numero automáticamente. ===
(function installConfirmInterceptor() {
  if (window.__posConfirmInterceptorInstalled) return;
  window.__posConfirmInterceptorInstalled = true;

  const origFetch = window.fetch;
  window.fetch = async function (input, init = {}) {
    try {
      const url = (typeof input === 'string') ? input : (input?.url || '');
      const method = (init?.method || 'GET').toUpperCase();

      const isConfirmCrear = (typeof url === 'string' && url.endsWith('/api/tickets/confirmar') && method === 'POST');
      const isEditing = (typeof window.POS_isEditing === 'function') && window.POS_isEditing();

      // Leer payload temprano para detectar edición aunque POS_isEditing sea falso
      let earlyPayload = {};
      try { if (init.body) earlyPayload = JSON.parse(init.body); } catch { }
      const payloadEditingFlag = !!earlyPayload?.editing;

      const getOverrideUsername = () => {
        try {
          const u = window.APP_USER || null;
          const adminLike = !!(u && (u.role === 'admin' || u.is_admin === true || String(u.username || '').toUpperCase() === 'ADMIN' || String(u.username || '').toUpperCase() === 'ADMINISTRADOR'));
          if (!adminLike && u && u.username) return String(u.username).trim();
        } catch { }
        try {
          const raw = sessionStorage.getItem('pos_last_user');
          const saved = raw ? JSON.parse(raw) : null;
          if (saved && saved.username) return String(saved.username).trim();
        } catch { }
        try {
          if (window.__posLastUser && window.__posLastUser.username) return String(window.__posLastUser.username).trim();
        } catch { }
        try {
          const txt = document.getElementById('user-name')?.textContent || '';
          const up = String(txt || '').toUpperCase();
          const k = 'TURNO DE:';
          const i = up.indexOf(k);
          if (i >= 0) { const name = String(txt).slice(i + k.length).trim(); if (name) return name; }
        } catch { }
        return '';
      };

      // Si se intenta crear pero estamos en edición (por estado global o por bandera en payload),
      // reescribir a PUT /api/tickets/:numero para actualizar y evitar duplicados.
      if (isConfirmCrear && (isEditing || payloadEditingFlag)) {
        // Leemos el número real que se está editando
        const numero = (typeof window.POS_getEditingNo === 'function') ? window.POS_getEditingNo() : null;
        const numeroFromBody = Number(earlyPayload?.numero || 0) || null;
        const targetNumero = numero || numeroFromBody;
        if (targetNumero) {
          // Parseamos body actual para no perder datos
          let payload = {};
          try { if (init.body) payload = JSON.parse(init.body); } catch { }
          payload.editing = true; // bandera para el backend (segundo blindaje)
          try { payload.user_override_username = payload.user_override_username || getOverrideUsername(); } catch { }

          const hdrs = { 'Content-Type': 'application/json', ...(init.headers || {}), 'X-Editing': '1' };
          try { if (window.__adminGateActive) hdrs['X-Admin-Gate'] = '1'; } catch { }
          const newInit = {
            ...init,
            method: 'PUT',
            headers: hdrs,
            credentials: 'include',
            body: JSON.stringify(payload)
          };
          return origFetch(`/api/tickets/${encodeURIComponent(targetNumero)}`, newInit);
        }
      }

      // ==========================
      // DEDUPE: evitar dobles confirmaciones (especialmente MIXTO)
      // ==========================
      const isConfirm = isConfirmCrear || (typeof url === 'string' && url.startsWith('/api/tickets/') && method === 'PUT');
      if (isConfirm) {
        let payload = {};
        try { if (init.body) payload = JSON.parse(init.body); } catch { }
        try { payload.user_override_username = payload.user_override_username || getOverrideUsername(); } catch { }
        try {
          const hdrs2 = { ...(init.headers || {}) };
          if (window.__adminGateActive) hdrs2['X-Admin-Gate'] = '1';
          init.headers = hdrs2;
          init.credentials = 'include';
        } catch { }
        const numeroUrl = (() => { try { const parts = url.split('/'); const last = parts[parts.length - 1]; const n = Number(last); return Number.isFinite(n) ? n : 0; } catch { return 0; } })();
        const numero = Number(payload.numero || numeroUrl || 0);
        const medio = String(payload.medio_pago || payload.metodo_pago || '').toLowerCase();
        const pagosSig = JSON.stringify(payload.pagos || []);
        const itemsLen = Array.isArray(payload.items) ? payload.items.length : 0;
        const sig = `${numero}|${medio}|${itemsLen}|${pagosSig}`;

        const now = Date.now();
        if (window.__confirmSig && window.__confirmSig === sig && (now - (window.__confirmSigTime || 0)) < 3000) {
          // Simular éxito inmediato para el duplicado y NO llamar al backend de nuevo
          const bodyOk = JSON.stringify({ ok: true, numero: numero, metodo_pago: medio });
          return new Response(bodyOk, { status: 200, headers: { 'Content-Type': 'application/json' } });
        }
        // Guardar firma actual
        window.__confirmSig = sig;
        window.__confirmSigTime = now;
        const resp = await origFetch(input, init);
        try { window.__confirmSig = null; window.__confirmSigTime = 0; } catch { }
        return resp;
      }
    } catch (e) {
      console.warn('POS fetch interceptor warning:', e);
    }
    return origFetch(input, init);
  };
})();
window.POS_lastProduct = null;

// Cada vez que agregás un producto, guardás su info
document.addEventListener("product:added", (e) => {
  window.POS_lastProduct = e.detail;
  try {
    const code = String(e.detail?.codigo || e.detail?.code || '').toUpperCase();
    const manual = !!e.detail?.manual_price;
    if (['TU', '1', 'VIRTUAL', 'DIARIOS'].includes(code) && !manual) {
      requestAnimationFrame(() => {
        try {
          const rows = Array.from(document.querySelectorAll('.ticket-row.ticket-grid'));
          const row = rows.find(r => String(r.querySelector('.col.code')?.textContent || '').trim().toUpperCase() === code);
          if (row) {
            const qtyInput = row.querySelector('.qty-input');
            if (qtyInput) {
              if (code === 'VIRTUAL' || code === 'DIARIOS') {
                qtyInput.dataset.stage = 'price';
                qtyInput.placeholder = 'Precio';
              } else {
                qtyInput.dataset.stage = 'qty';
                qtyInput.placeholder = 'Cantidad';
              }
              qtyInput.focus();
              qtyInput.select?.();
            }
            try { row.classList.add('selected', 'is-active'); } catch { }
          }
        } catch { }
      });
    }
  } catch { }
});

// Prompt de Admin Gate (solo contraseña) — reutiliza credencial de admin.html
async function adminGatePrompt() {
  // Evitar múltiples instancias simultáneas
  if (window.__adminGateOpen) {
    return esperarLogin().then(() => true).catch(() => false);
  }
  try {
    const stale = document.getElementById('admin-gate');
    if (stale) stale.remove();
  } catch { }
  return new Promise((resolve) => {
    try { window.__suppressLoginOverlay = true; } catch { }
    const wrap = document.createElement('div');
    wrap.id = 'admin-gate';
    wrap.className = 'ag-backdrop';
    window.__adminGateOpen = true;

    wrap.innerHTML = `
      <div class="modal-card">
        <div class="modal-header"><h3>Acceso Administrador</h3></div>
      <div class="modal-body">
          <label for="ag-pass">Contraseña</label>
          <div class="pwd-field">
            <input id="ag-pass" type="password" class="input" autocomplete="current-password" required>
            <button id="ag-toggle" type="button" class="pwd-toggle" aria-label="Mostrar contraseña">
              <svg class="icon icon-eye" viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path fill="currentColor" d="M12 5c-7 0-11 7-11 7s4 7 11 7 11-7 11-7-4-7-11-7zm0 12a5 5 0 1 1 0-10 5 5 0 0 1 0 10z"/><circle cx="12" cy="12" r="2.5" fill="currentColor"/></svg>
              <svg class="icon icon-eye-off" viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path fill="currentColor" d="M2 12s4-7 10-7c2.1 0 4 .7 5.6 1.7l1.7-1.7 1.4 1.4-1.6 1.6C21.2 9.3 22 11 22 12s-4 7-10 7c-2.1 0-4-.7-5.6-1.7l-1.7 1.7-1.4-1.4 1.6-1.6C2.8 14.7 2 13 2 12zm10 5a5 5 0 0 0 5-5c0-.6-.1-1.1-.3-1.6l-6.3 6.3c.5.2 1 .3 1.6.3zm-5-5a5 5 0 0 0 5-5c.6 0 1.1.1 1.6.3L7 13.6c-.2-.5-.3-1-.3-1.6z"/></svg>
            </button>
          </div>
          <div id="ag-err" class="muted" style="display:none;color:var(--danger);text-align:center;font-weight:700;">Contraseña incorrecta</div>
        </div>
        <div class="modal-footer">
          <button id="ag-cancel" class="btn btn-danger">Cerrar</button>
          <button id="ag-ok" class="btn btn-primary">Entrar</button>
        </div>
      </div>`;

    document.body.appendChild(wrap);
    try {
      document.documentElement.classList.add('modal-open');
      document.documentElement.style.overflow = 'hidden';
      document.body.style.overflow = 'hidden';
      wrap.classList.remove('hidden');
      wrap.setAttribute('aria-hidden', 'false');
      wrap.style.display = 'flex';
      wrap.style.visibility = 'visible';
      wrap.style.opacity = '1';
      wrap.style.zIndex = '2147483647';
    } catch { }

    try {
      document.querySelectorAll('.sugg-backdrop, .um-backdrop, .cm-backdrop, .pos-pay-backdrop, #cm-wrap')
        .forEach(el => { try { el.remove(); } catch { } });
      document.body.removeAttribute('inert');
      document.body.style.pointerEvents = 'auto';
    } catch { }
    const pass = wrap.querySelector('#ag-pass');
    const err = wrap.querySelector('#ag-err');
    const close = () => {
      try { wrap.remove(); } catch { }
      window.__adminGateOpen = false;
      try { window.__suppressLoginOverlay = false; } catch { }
      try { window.__openingTicketAfterGate = false; } catch { }
      try {
        document.documentElement.classList.remove('modal-open');
        document.documentElement.style.overflow = '';
        document.body.style.overflow = '';
      } catch { }
    };

    const doGate = async () => {
      const pwd = String(pass.value || '').trim();
      if (!pwd) { err.style.display = 'block'; pass.focus(); return; }
      try {
        const r = await fetch('/api/auth/admin-gate', {
          method: 'POST', credentials: 'include', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ pass: pwd })
        });
        if (!r.ok) { err.style.display = 'block'; pass.focus(); return; }
        await r.json().catch(() => null);
        try { window.__forceOpenTicket = true; } catch { }
        // No abrir login de usuario: solo gate admin
        close();
        resolve(true);
      } catch {
        err.style.display = 'block'; pass.focus();
      }
    };
    wrap.addEventListener('click', (e) => { if (e.target === wrap) { close(); resolve(false); } });
    wrap.querySelector('#ag-cancel').addEventListener('click', () => { close(); resolve(false); });
    wrap.querySelector('#ag-ok').addEventListener('click', doGate);
    pass.addEventListener('keydown', (e) => { if (e.key === 'Enter') doGate(); if (e.key === 'Escape') { close(); resolve(false); } });
    try {
      const tbtn = wrap.querySelector('#ag-toggle');
      tbtn?.addEventListener('click', () => {
        const show = pass.type === 'password';
        pass.type = show ? 'text' : 'password';
        tbtn.classList.toggle('showing', !show);
        tbtn.setAttribute('aria-label', show ? 'Ocultar contraseña' : 'Mostrar contraseña');
      });
    } catch { }
    setTimeout(() => pass.focus(), 50);
  });
}

async function cajaRequiredPrompt() {
  // Sincronizar estado real antes de decidir si mostrar o no
  if (typeof window.syncCajaStatusFromServer === 'function') {
    try { await window.syncCajaStatusFromServer(); } catch { }
  }

  if (window.__cajaOpen) return Promise.resolve(true);

  const m = document.getElementById('caja-gate-modal');
  if (!m) return Promise.resolve(false);

  // Si el gate está trabado pero el modal no es visible, lo reseteamos por seguridad
  if (window.__cajaGateOpen && (m.classList.contains('hidden') || m.style.display === 'none')) {
    console.warn('[cajaRequiredPrompt] Gate was locked but modal was hidden. Resetting state.');
    window.__cajaGateOpen = false;
  }

  if (window.__cajaGateOpen) {
    console.warn('[cajaRequiredPrompt] already open or locked');
    return Promise.resolve(false);
  }

  return new Promise((resolve) => {
    window.__cajaGateOpen = true;

    // Timeout de seguridad: si pasan 30s sin acción, liberamos el gate
    const safetyTimeout = setTimeout(() => {
      if (window.__cajaGateOpen) {
        console.warn('[cajaRequiredPrompt] Safety timeout reached. Releasing gate.');
        finish(false);
      }
    }, 30000);

    const finish = (result) => {
      clearTimeout(safetyTimeout);
      m.classList.add('hidden');
      m.style.setProperty('display', 'none', 'important');
      m.style.setProperty('opacity', '0', 'important');
      m.style.setProperty('visibility', 'hidden', 'important');
      m.setAttribute('aria-hidden', 'true');
      document.body.classList.remove('modal-open');
      window.__cajaGateOpen = false;

      // Limpiar listeners
      try {
        if (escHandler) document.removeEventListener('keydown', escHandler, { capture: true });
      } catch { }

      resolve(result);
    };

    const btnCancel = document.getElementById('cg-cancel');
    const btnOpen = document.getElementById('cg-open');
    const btnX = document.getElementById('cg-x');
    const bd = m.querySelector('.modal-backdrop');

    const onCancel = (e) => { e?.preventDefault(); finish(false); };
    const onOpen = async (e) => {
      e?.preventDefault();
      try {
        const r = await fetch('/api/caja/abrir', { method: 'POST', credentials: 'include' });
        const j = await r.json().catch(() => ({}));
        if (r.ok && (j.ok || j.abierta)) {
          window.__cajaOpen = true;
          if (typeof window.setCajaOpen === 'function') window.setCajaOpen(true);
          try { window.showToast?.('Caja abierta'); } catch { }
          finish(true);
        } else {
          try { window.showToast?.('No se pudo abrir la caja'); } catch { }
        }
      } catch (err) {
        console.error('Error al abrir caja:', err);
        finish(false);
      }
    };

    const escHandler = (e) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onCancel();
      }
    };
    document.addEventListener('keydown', escHandler, { capture: true });

    btnCancel?.addEventListener('click', onCancel);
    btnX?.addEventListener('click', onCancel);
    // asegurarnos de que el backdrop no quede oculto por manipulación previa
    try { if (bd) { bd.style.display = 'none'; bd.style.pointerEvents = 'none'; } } catch { }

    btnOpen?.addEventListener('click', onOpen);

    // Mover al final del body para garantizar que esté por encima de todo en el DOM
    document.body.appendChild(m);

    // Usar backdrop local y forzar z-index/visibilidad para que el gate quede siempre arriba
    try {
      if (bd) {
        bd.style.setProperty('display', 'block', 'important');
        bd.style.setProperty('pointer-events', 'auto', 'important');
        bd.style.setProperty('z-index', '2147483646', 'important');
        bd.onclick = onCancel;
      }
    } catch { }

    // Mostrar modal con máxima prioridad (por encima de otros modales)
    try {
      m.classList.remove('hidden');
      m.style.setProperty('display', 'flex', 'important');
      m.style.setProperty('opacity', '1', 'important');
      m.style.setProperty('visibility', 'visible', 'important');
      m.style.setProperty('z-index', '2147483649', 'important');
      m.setAttribute('aria-hidden', 'false');
      document.body.classList.add('modal-open');

      // Asegurar que la tarjeta interna tenga aún más prioridad y sea visible
      try {
        const card = m.querySelector('.modal-card');
        if (card) {
          card.style.setProperty('z-index', '2147483650', 'important');
          card.style.setProperty('opacity', '1', 'important');
          card.style.setProperty('visibility', 'visible', 'important');
          card.style.setProperty('transform', 'none', 'important');
          // Cancelar cualquier animation que dejara la tarjeta opaca
          card.style.setProperty('animation', 'none', 'important');
          card.style.setProperty('pointer-events', 'auto', 'important');
        }
      } catch { }
    } catch { }

    // Forzar reflow para asegurar que la animación se dispare correctamente
    void m.offsetWidth;
  });
}

window.cajaRequiredPrompt = cajaRequiredPrompt;
window.turnoRequiredPrompt = cajaRequiredPrompt;

async function sessionRequiredPrompt() {
  if (document.getElementById('session-gate') || window.__sessionGateOpen) {
    return Promise.resolve(false);
  }
  return new Promise(async (resolve) => {
    // Crear el contenedor modal
    const wrap = document.createElement('div');
    wrap.id = 'session-gate';
    wrap.className = 'modal';
    wrap.style.zIndex = '2147483647';
    window.__sessionGateOpen = true;

    wrap.innerHTML = `
        <div class="modal-backdrop"></div>
        <div class="modal-card" style="position:relative;width:min(420px,90vw);background:var(--panel);color:var(--text);border:1px solid var(--border);border-radius:16px;box-shadow:var(--shadow-1);overflow:hidden;display:flex;flex-direction:column;pointer-events:auto;">
          <div class="modal-header" style="padding:16px 20px;border-bottom:1px solid var(--border);">
            <h3 style="margin:0;font-size:20px;font-weight:800;">Sesión requerida</h3>
          </div>
          <div class="modal-body" style="padding:20px;display:flex;flex-direction:column;gap:10px;">
            <div style="font-weight:700;">Debés iniciar sesión para confirmar ventas.</div>
          </div>
          <div class="modal-footer" style="padding:16px 20px;border-top:1px solid var(--border);display:flex;justify-content:flex-end;gap:8px;">
            <button id="sg-cancel" class="btn btn-danger">Cerrar</button>
            <button id="sg-login" class="btn btn-primary">Iniciar sesión</button>
          </div>
        </div>`;

    document.body.appendChild(wrap);
    wrap.style.display = 'flex';
    wrap.style.pointerEvents = 'auto';

    // Backdrop local
    const bd = wrap.querySelector('.modal-backdrop');
    if (bd) {
      bd.style.display = 'block';
      bd.style.pointerEvents = 'auto';
      bd.onclick = () => { close(); resolve(false); };
    }

    try {
      wrap.classList.remove('hidden');
      wrap.setAttribute('aria-hidden', 'false');
      wrap.style.visibility = 'visible';
      wrap.style.opacity = '1';
    } catch { }

    try {
      document.querySelectorAll('.sugg-backdrop, .um-backdrop, .cm-backdrop, .pos-pay-backdrop, #cm-wrap')
        .forEach(el => { try { el.remove(); } catch { } });
      document.body.removeAttribute('inert');
      document.body.style.pointerEvents = 'auto';
    } catch { }

    const btnCancel = wrap.querySelector('#sg-cancel');
    const btnLogin = wrap.querySelector('#sg-login');
    const close = () => {
      try { wrap.remove(); } catch { }
      try { window.removeEventListener('keydown', escHandler); } catch { }
      window.__sessionGateOpen = false;
    };

    const escHandler = (e) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        close();
        resolve(false);
      }
    };

    btnCancel?.addEventListener('click', () => { close(); resolve(false); });
    btnLogin?.addEventListener('click', async () => {
      try { window.__suppressLoginOverlay = false; } catch { }
      try { close(); } catch { }
      try { window.closeTicketsModal?.(); } catch { }
      try { window.toggleLoginOverlay?.(true, true); } catch { }
      try { document.getElementById('login-user')?.focus(); } catch { }
      try {
        await window.esperarLogin?.(30000);
      } catch { }
      resolve(!!window.guard?.user);
    });
    window.addEventListener('keydown', escHandler);
  });
}
window.sessionRequiredPrompt = sessionRequiredPrompt;

function closeTicketsAndLogin() {
  try {
    const loginOverlay = document.getElementById('login-overlay');
    if (loginOverlay) {
      loginOverlay.style.display = 'none';
      try { loginOverlay.classList.add('hidden'); loginOverlay.setAttribute('aria-hidden', 'true'); } catch { }
    }
  } catch { }
  try {
    const modal = document.getElementById('tickets-modal');
    if (modal) { modal.classList.add('hidden'); modal.classList.remove('show'); modal.style.display = 'none'; modal.setAttribute('aria-hidden', 'true'); }
  } catch { }
  try { window.__suppressLoginOverlay = false; } catch { }
}

// Redundante, ahora se usa refreshCancelEditVisibility
function ensureCancelEditVisible(force) {
  refreshCancelEditVisibility();
}


// Exponer helpers
window.adminGatePrompt = adminGatePrompt;
window.closeTicketsAndLogin = closeTicketsAndLogin;
window.ensureCancelEditVisible = ensureCancelEditVisible;
function adminGateIsActive() { try { return !!window.__adminGateActive; } catch { } return false; }
window.adminGateIsActive = adminGateIsActive;

// Mantener clase CSS mientras el gate esté activo
setInterval(() => { try { const active = adminGateIsActive(); document.documentElement.classList.toggle('admin-gate-on', !!active); } catch { } }, 5000);
// Esperar login (evento app-auth) con timeout
function esperarLogin(ms = 30000) {
  return new Promise((resolve, reject) => {
    let done = false;
    const onAuth = () => { if (done) return; done = true; try { clearTimeout(t); } catch { } resolve(); };
    const t = setTimeout(() => { if (done) return; done = true; try { document.removeEventListener('app-auth', onAuth); } catch { } reject(new Error('timeout')); }, ms);
    document.addEventListener('app-auth', onAuth, { once: true });
  });
}
window.esperarLogin = esperarLogin;

// Intercepción temprana: cualquier enlace a admin.html SIEMPRE requiere contraseña
async function interceptAdminLink(ev) {
  try {
    const el = ev.target.closest('a[href]');
    if (!el) return;
    const href = el.getAttribute('href') || '';
    const isAdminLink = /\badmin\.html\b/i.test(href) || /(^|\/)admin(\.html)?(\?|$)/i.test(href);
    if (!isAdminLink) return;
    ev.preventDefault();
    ev.stopPropagation?.();
    ev.stopImmediatePropagation?.();
    if (typeof window.adminGatePrompt === 'function') {
      const ok = await window.adminGatePrompt();
      if (ok) { location.href = href; }
    }
  } catch { }
}
document.addEventListener('click', interceptAdminLink, true);
document.addEventListener('mousedown', interceptAdminLink, true);
document.addEventListener('touchstart', interceptAdminLink, { capture: true, passive: false });
document.addEventListener('auxclick', interceptAdminLink, true);

document.addEventListener('DOMContentLoaded', async () => {

  const elSearch = $('#search') || $('#buscar') || $('#product-search') || $('#search-input');
  const elQty = $('#qty') || $('#cantidad');
  const elPrice = $('#price-input');
  const elSugWrap = $('#suggestions');
  const elTicket = $('#ticket-lines');
  const elTInfo = $('#ticket-info');
  const elTotal = $('#total');
  const elConfirm = $('#confirm') || $('#confirmar');
  const elCancel = $('#cancel-edit');
  const btnCierre = $('#btn-cerrar-turno');
  const btnUser = document.getElementById('btn-user');
  const btnCaja = document.getElementById('btn-caja-toggle');
  const btnTheme = $('#theme-toggle');
  const btnReload = document.getElementById('reload-app');
  const btnFullscreen = document.getElementById('fullscreen-toggle');
  const gearLink = document.querySelector('.gear-link');
  const btnClearCart = document.getElementById('clear-cart');
  // admin link/button se intercepta globalmente (ver listener en fase de captura más arriba)

  // Aplicar tema violeta/azul oscuro similar a admin
  try { document.body.classList.add('theme-pro'); } catch { }

  const inputNo = document.getElementById('ticket-no');
  if (inputNo) { inputNo.setAttribute('readonly', ''); inputNo.disabled = true; inputNo.style.pointerEvents = 'none'; }
  const btnOpen = $('#open-ticket');
  if (btnOpen) { btnOpen.disabled = true; btnOpen.style.pointerEvents = 'none'; }

  if (btnReload) {
    btnReload.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      try {
        location.reload();
      } catch { }
    });
  }

  if (btnFullscreen) {
    btnFullscreen.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      try {
        if (window.api && typeof window.api.send === 'function') {
          window.api.send('fullscreen:toggle');
        } else {
          const docEl = document.documentElement;
          if (!document.fullscreenElement && docEl && docEl.requestFullscreen) {
            docEl.requestFullscreen();
          } else if (document.exitFullscreen) {
            document.exitFullscreen();
          }
        }
      } catch { }
    });
  }

  const tooltipTargets = [
    document.getElementById('open-tickets-list'),
    document.getElementById('hold'),
    document.getElementById('open-holds'),
    document.getElementById('devolucion-open'),
    document.getElementById('cc-open'),
    document.getElementById('salida-open'),
    btnClearCart,
    btnUser,
    btnCaja,
    btnTheme,
    btnReload,
    btnFullscreen,
    gearLink
  ].filter(Boolean);

  let tooltipEl = null;
  let tooltipHideTimer = null;

  function showTooltip(target) {
    try {
      const text = target.getAttribute('aria-label') || target.getAttribute('title') || '';
      if (!text) return;
      if (tooltipHideTimer) { clearTimeout(tooltipHideTimer); tooltipHideTimer = null; }
      if (!tooltipEl) {
        tooltipEl = document.createElement('div');
        tooltipEl.className = 'pos-tooltip';
        document.body.appendChild(tooltipEl);
      }
      tooltipEl.textContent = text;
      tooltipEl.style.opacity = '0';
      tooltipEl.style.visibility = 'hidden';
      tooltipEl.style.left = '0px';
      tooltipEl.style.top = '0px';

      const rect = target.getBoundingClientRect();
      const padding = 8;
      const viewportW = window.innerWidth || document.documentElement.clientWidth || 0;
      const viewportH = window.innerHeight || document.documentElement.clientHeight || 0;
      const ttRect = tooltipEl.getBoundingClientRect();

      let top = rect.bottom + padding;
      if (top + ttRect.height > viewportH - padding) {
        top = rect.top - ttRect.height - padding;
        if (top < padding) { top = Math.max(padding, viewportH - ttRect.height - padding); }
      }

      let left = rect.left + rect.width / 2 - ttRect.width / 2;
      if (left < padding) left = padding;
      if (left + ttRect.width > viewportW - padding) {
        left = Math.max(padding, viewportW - ttRect.width - padding);
      }

      tooltipEl.style.top = `${Math.round(top)}px`;
      tooltipEl.style.left = `${Math.round(left)}px`;
      tooltipEl.style.opacity = '1';
      tooltipEl.style.visibility = 'visible';
    } catch { }
  }

  function scheduleHideTooltip() {
    if (!tooltipEl) return;
    if (tooltipHideTimer) { clearTimeout(tooltipHideTimer); }
    tooltipHideTimer = setTimeout(() => {
      if (!tooltipEl) return;
      tooltipEl.style.opacity = '0';
      tooltipEl.style.visibility = 'hidden';
    }, 90);
  }

  tooltipTargets.forEach((btn) => {
    btn.addEventListener('mouseenter', () => showTooltip(btn));
    btn.addEventListener('mouseleave', scheduleHideTooltip);
    btn.addEventListener('focus', () => showTooltip(btn));
    btn.addEventListener('blur', scheduleHideTooltip);
  });

  if (btnClearCart) {
    btnClearCart.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      try {
        clearCart?.();
        try { if (window.store) window.store.activeHoldId = null; } catch { }
        try { document.dispatchEvent(new CustomEvent('ticket:updated')); } catch { }
        try { updateFooter?.(); } catch { }
        try { ensureConfirmTotal?.(); } catch { }
        if (elQty) {
          elQty.value = '';
          elQty.placeholder = 'Cant.';
        }
        if (elPrice) {
          elPrice.value = '';
          elPrice.readOnly = true;
          try {
            elPrice.dataset.tuStage = '';
            elPrice.dataset.qtySaved = '';
          } catch { }
        }
        try {
          const rl = document.getElementById('recargo-label');
          if (rl) rl.classList.add('hidden');
        } catch { }
        try { focusSearch(); } catch { }
      } catch { }
    });
  }

  const devolucionModal = document.getElementById('devolucion-modal');
  const devolucionOpenBtn = document.getElementById('devolucion-open');
  const devSearch = document.getElementById('dev-search');
  const devQty = document.getElementById('dev-qty');
  const devName = document.getElementById('dev-name');
  const devPrice = document.getElementById('dev-price');
  const devTotal = document.getElementById('dev-total');
  const newSearch = document.getElementById('new-search');
  const newQty = document.getElementById('new-qty');
  const newName = document.getElementById('new-name');
  const newPrice = document.getElementById('new-price');
  const newTotal = document.getElementById('new-total');
  const devDiff = document.getElementById('dev-diff');
  const devolucionCancel = document.getElementById('devolucion-cancel');
  const devolucionConfirm = document.getElementById('devolucion-confirm');
  if (devolucionModal && devolucionOpenBtn && devSearch && devQty && newSearch && newQty && devDiff && devolucionConfirm) {
    let devProd = null;
    let newProd = null;
    const fmtARS = (n) => Number(n || 0).toLocaleString('es-AR', { style: 'currency', currency: 'ARS', maximumFractionDigits: 0 });
    const closeDevolucionModal = () => {
      devolucionModal.classList.add('hidden');
      devolucionModal.classList.remove('show');
      devolucionModal.style.display = 'none';
      devolucionModal.setAttribute('aria-hidden', 'true');
      const bd = devolucionModal.querySelector('.modal-backdrop');
      if (bd) {
        bd.style.display = 'none';
        bd.style.pointerEvents = 'none';
      }
      try { document.body.classList.remove('modal-open'); } catch { }
      try {
        if (devolucionModal._escHandler) {
          document.removeEventListener('keydown', devolucionModal._escHandler, { capture: true });
          devolucionModal._escHandler = null;
        }
        devolucionModal.dataset.escBound = '';
      } catch { }
    };
    const updateDiff = () => {
      let totalDev = 0;
      let totalNew = 0;
      if (devProd) {
        const q = Math.max(0, Number(devQty.value || 0) || 0);
        const pr = Number(devProd.precio ?? devProd.precio_unitario ?? 0) || 0;
        totalDev = q * pr;
        if (devPrice) devPrice.textContent = pr ? fmtARS(pr) : '';
        if (devTotal) devTotal.textContent = totalDev ? 'Total devuelto: ' + fmtARS(totalDev) : '';
      } else {
        if (devPrice) devPrice.textContent = '';
        if (devTotal) devTotal.textContent = '';
      }
      if (newProd) {
        const q2 = Math.max(0, Number(newQty.value || 0) || 0);
        const pr2 = Number(newProd.precio ?? newProd.precio_unitario ?? 0) || 0;
        totalNew = q2 * pr2;
        if (newPrice) newPrice.textContent = pr2 ? fmtARS(pr2) : '';
        if (newTotal) newTotal.textContent = totalNew ? 'Total entregado: ' + fmtARS(totalNew) : '';
      } else {
        if (newPrice) newPrice.textContent = '';
        if (newTotal) newTotal.textContent = '';
      }
      const diff = totalDev - totalNew;
      if (!devDiff) return;
      if (!totalDev && !totalNew) {
        devDiff.textContent = '';
        return;
      }
      if (diff > 0) {
        devDiff.textContent = 'Diferencia: ' + fmtARS(diff) + ' a favor del cliente';
      } else if (diff < 0) {
        devDiff.textContent = 'Diferencia: ' + fmtARS(Math.abs(diff)) + ' a pagar por el cliente';
      } else {
        devDiff.textContent = 'Diferencia: ' + fmtARS(0) + ' sin diferencia';
      }
    };
    const resetDevolucionForm = () => {
      devProd = null;
      newProd = null;
      if (devSearch) devSearch.value = '';
      if (newSearch) newSearch.value = '';
      if (devQty) devQty.value = '1';
      if (newQty) newQty.value = '1';
      if (devName) devName.textContent = '';
      if (newName) newName.textContent = '';
      if (devPrice) devPrice.textContent = '';
      if (newPrice) newPrice.textContent = '';
      if (devTotal) devTotal.textContent = '';
      if (newTotal) newTotal.textContent = '';
      if (devDiff) devDiff.textContent = '';
    };
    const openDevolucionModal = async () => {
      try { await refreshGuardTurno(); } catch { }
      if (!window.guard?.user) {
        await sessionRequiredPrompt();
        return;
      }
      if (!window.__cajaOpen) {
        const okCaja = typeof cajaRequiredPrompt === 'function' ? await cajaRequiredPrompt() : false;
        if (!window.__cajaOpen) return;
      }
      resetDevolucionForm();
      devolucionModal.classList.remove('hidden');
      devolucionModal.classList.add('show');
      devolucionModal.style.display = 'flex';
      devolucionModal.setAttribute('aria-hidden', 'false');
      const bd = devolucionModal.querySelector('.modal-backdrop');
      if (bd) {
        bd.style.display = 'block';
        bd.style.pointerEvents = 'auto';
      }
      try { document.body.classList.add('modal-open'); } catch { }
      try {
        if (!devolucionModal.dataset.escBound) {
          devolucionModal.dataset.escBound = '1';
          devolucionModal._escHandler = (ev) => { if (ev.key === 'Escape') { ev.preventDefault(); closeDevolucionModal(); } };
          document.addEventListener('keydown', devolucionModal._escHandler, { capture: true });
        }
      } catch { }
      try { devSearch.focus(); devSearch.select?.(); } catch { }
    };
    const pickProducto = async (kind) => {
      const input = kind === 'dev' ? devSearch : newSearch;
      if (!input) return;
      const q = String(input.value || '').trim();
      if (!q) return;
      let arr = [];
      try {
        const res = await buscarProductos(q);
        arr = Array.isArray(res) ? res : [];
      } catch {
        openMessageModal('No se pudo buscar el producto');
        return;
      }
      if (!arr.length) {
        openMessageModal('Producto no encontrado');
        return;
      }
      const prod = arr[0];
      if (kind === 'dev') {
        devProd = prod;
        if (devName) devName.textContent = prod.nombre || '';
        if (!devQty.value) devQty.value = '1';
        try { devQty.focus(); devQty.select?.(); } catch { }
      } else {
        newProd = prod;
        if (newName) newName.textContent = prod.nombre || '';
        if (!newQty.value) newQty.value = '1';
        try { newQty.focus(); newQty.select?.(); } catch { }
      }
      updateDiff();
    };
    window.__handleDevolucionPickerSelect = (prod, kind) => {
      if (!prod) return;
      if (kind === 'dev') {
        devProd = prod;
        if (devName) devName.textContent = prod.nombre || '';
        if (devSearch) devSearch.value = prod.nombre || prod.codigo || '';
        if (!devQty.value) devQty.value = '1';
        try { devQty.focus(); devQty.select?.(); } catch { }
      } else {
        newProd = prod;
        if (newName) newName.textContent = prod.nombre || '';
        if (newSearch) newSearch.value = prod.nombre || prod.codigo || '';
        if (!newQty.value) newQty.value = '1';
        try { newQty.focus(); newQty.select?.(); } catch { }
      }
      updateDiff();
    };
    devolucionOpenBtn.addEventListener('click', async (e) => {
      e.preventDefault();
      await openDevolucionModal();
    });
    devolucionModal.querySelectorAll('[data-close="devolucion-modal"]').forEach(el => {
      if (!el.dataset._devCloseBound) {
        el.dataset._devCloseBound = '1';
        el.addEventListener('click', (e) => {
          e.preventDefault();
          closeDevolucionModal();
        }, { capture: true });
      }
    });
    if (devSearch) {
      devSearch.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') {
          e.preventDefault();
          pickProducto('dev');
        } else if (e.key === 'F2') {
          e.preventDefault();
          window.__devolucionPickerTarget = 'dev';
          const q = String(devSearch.value || '').trim();
          if (typeof window.openProductPicker === 'function') {
            try {
              const mainSearch = document.querySelector('#search,#product-search,#buscar,#search-input');
              if (mainSearch && q) {
                mainSearch.value = q.toUpperCase();
              }
            } catch { }
            window.openProductPicker();
          } else {
            document.addEventListener('picker-ready', () => {
              const qq = String(devSearch.value || '').trim();
              if (typeof window.openProductPicker === 'function') {
                try {
                  const mainSearch = document.querySelector('#search,#product-search,#buscar,#search-input');
                  if (mainSearch && qq) {
                    mainSearch.value = qq.toUpperCase();
                  }
                } catch { }
                window.openProductPicker();
              }
            }, { once: true });
          }
        }
      });
    }
    if (newSearch) {
      newSearch.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') {
          e.preventDefault();
          pickProducto('new');
        } else if (e.key === 'F2') {
          e.preventDefault();
          window.__devolucionPickerTarget = 'new';
          const q = String(newSearch.value || '').trim();
          if (typeof window.openProductPicker === 'function') {
            try {
              const mainSearch = document.querySelector('#search,#product-search,#buscar,#search-input');
              if (mainSearch && q) {
                mainSearch.value = q.toUpperCase();
              }
            } catch { }
            window.openProductPicker();
          } else {
            document.addEventListener('picker-ready', () => {
              const qq = String(newSearch.value || '').trim();
              if (typeof window.openProductPicker === 'function') {
                try {
                  const mainSearch = document.querySelector('#search,#product-search,#buscar,#search-input');
                  if (mainSearch && qq) {
                    mainSearch.value = qq.toUpperCase();
                  }
                } catch { }
                window.openProductPicker();
              }
            }, { once: true });
          }
        }
      });
    }
    if (devQty) {
      devQty.addEventListener('input', updateDiff);
      devQty.addEventListener('change', updateDiff);
      devQty.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') {
          e.preventDefault();
          try {
            if (newSearch) {
              newSearch.focus();
              newSearch.select?.();
            }
          } catch { }
        }
      });
    }
    if (newQty) {
      newQty.addEventListener('input', updateDiff);
      newQty.addEventListener('change', updateDiff);
      newQty.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') {
          e.preventDefault();
          try {
            if (devolucionConfirm) {
              devolucionConfirm.focus();
            }
          } catch { }
        }
      });
    }
    if (devolucionCancel) {
      devolucionCancel.addEventListener('click', (e) => {
        e.preventDefault();
        closeDevolucionModal();
      });
    }
    if (devolucionConfirm) {
      devolucionConfirm.addEventListener('click', async (e) => {
        e.preventDefault();
        if (!devProd || !newProd) {
          openMessageModal('Seleccioná ambos productos para continuar');
          return;
        }
        const qDev = Math.max(1, Number(devQty.value || 1) || 1);
        const qNew = Math.max(1, Number(newQty.value || 1) || 1);
        const pDev = Number(devProd.precio ?? devProd.precio_unitario ?? 0) || 0;
        const pNew = Number(newProd.precio ?? newProd.precio_unitario ?? 0) || 0;
        try {
          const res = await fetch('/api/tickets/devolucion', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            credentials: 'include',
            body: JSON.stringify({
              devuelto: { id: devProd.id, producto_id: devProd.id, qty: qDev, precio: pDev },
              nuevo: { id: newProd.id, producto_id: newProd.id, qty: qNew, precio: pNew }
            })
          });
          const data = await res.json().catch(() => null);
          if (!res.ok || !data || data.ok === false) {
            openMessageModal('No se pudo registrar la devolución');
            return;
          }
          const diff = Number(data.diferencia || 0);
          let msg = 'Devolución registrada.';
          if (diff > 0) msg += ' Queda a favor del cliente ' + fmtARS(diff) + '.';
          else if (diff < 0) msg += ' El cliente debe pagar ' + fmtARS(Math.abs(diff)) + '.';
          else msg += ' No hay diferencia de dinero.';
          openMessageModal(msg);
          closeDevolucionModal();
        } catch {
          openMessageModal('No se pudo registrar la devolución');
        }
      });
    }
  }

  function showTicketNotice(msg) {
    const ov = document.createElement('div');
    ov.className = 'confirm-overlay';
    const box = document.createElement('div');
    box.className = 'confirm-box';
    const p = document.createElement('div');
    p.className = 'confirm-msg';
    p.textContent = String(msg || '');
    const btns = document.createElement('div');
    btns.className = 'confirm-buttons';
    const ok = document.createElement('button');
    ok.className = 'btn';
    ok.textContent = 'Cerrar';
    ok.addEventListener('click', () => ov.remove());
    btns.appendChild(ok);
    box.appendChild(p);
    box.appendChild(btns);
    ov.appendChild(box);
    document.body.appendChild(ov);
  }



  Object.assign(store.els, {
    elSearch, elQty, elPrice, elSugWrap, elTicket, elTInfo, elTotal, elConfirm, ticketNo: $id('ticket-no')
  });

  const ticketView = initTicketView({ root: elTicket, totalEl: elTotal, infoEl: elTInfo });
  store.els.ticketView = ticketView;
  ticketView.render();

  initSearch({ input: elSearch, wrap: elSugWrap, qtyInput: elQty, priceInput: elPrice, ticketView });

  const payModal = initPayModal({
    modal: $('#pay-modal') || $('#modal-pago'),
    confirmBtn: $('#pay-confirm') || $('#btn-confirmar'),
    ticketView
  });
  try { window.payModal = payModal; } catch { }

  const btnAgregar = document.getElementById('btn-agregar');
  btnAgregar?.addEventListener('click', (e) => {
    e.preventDefault();
    const p = store.pendingProduct || null;
    if (!p) return;
    const q = parseInt(String(elQty?.value || '1'), 10) || 1;
    const code = String(p.codigo || '').toUpperCase();
    const isTU = code === 'TU';
    const isVarOther = ['1', 'VIRTUAL', 'DIARIOS'].includes(code);

    if (isTU && elPrice && (elPrice.value || '').trim() !== '') {
      const savedQty = parseInt(elPrice.dataset.qtySaved || String(q) || '1', 10) || 1;
      const raw = String(elPrice.value || '');
      const num = Number(raw.replace(/[^\d]/g, '') || 0);
      const price = Math.max(0, num);
      const uniq = code + '-' + Date.now() + '-' + Math.random().toString(36).slice(2, 6);
      const prod = { ...p, precio: price, unique_id: uniq };
      addToCart(prod, savedQty);
      document.dispatchEvent(new CustomEvent("product:added", { detail: { ...prod, manual_price: true } }));
      store.pendingProduct = null;
      if (elSearch) { elSearch.value = ''; elSearch.focus(); elSearch.select?.(); }
      if (elQty) elQty.value = '';
      elPrice.value = '';
      elPrice.readOnly = true;
      elPrice.dataset.tuStage = '';
      elPrice.dataset.qtySaved = '';
      return;
    }

    if (isVarOther && elQty && elQty.dataset.mode === 'price') {
      const savedQty = parseInt(elQty.dataset.qtySaved || '1', 10) || 1;
      const raw = String(elQty.value || '');
      const num = Number(raw.replace(/[^\d]/g, '') || 0);
      const price = Math.max(0, num);
      let prod;
      if (code === 'VIRTUAL') {
        const pct = (window.getVirtualSurchargePct?.() ?? 10);
        const rec = Math.round(price * (Number(pct || 0) / 100));
        const final = price + rec;
        const uniq = code + '-' + Date.now() + '-' + Math.random().toString(36).slice(2, 6);
        prod = { ...p, precio: final, unique_id: uniq, virtual_base: price, virtual_surcharge: rec };
      } else {
        const uniq = code + '-' + Date.now() + '-' + Math.random().toString(36).slice(2, 6);
        prod = { ...p, precio: price, unique_id: uniq };
      }
      addToCart(prod, savedQty);
      document.dispatchEvent(new CustomEvent("product:added", { detail: { ...prod, manual_price: true } }));
      store.pendingProduct = null;
      elQty.dataset.mode = '';
      elQty.dataset.qtySaved = '';
      try { elQty.type = 'number'; } catch { }
      if (elSearch) { elSearch.value = ''; elSearch.focus(); elSearch.select?.(); }
      elQty.value = '';
      return;
    }
    addToCart(p, q);
    document.dispatchEvent(new CustomEvent("product:added", { detail: p }));
    store.pendingProduct = null;
    if (elSearch) { elSearch.value = ''; elSearch.focus(); elSearch.select?.(); }
    if (elQty) elQty.value = '';
  });

  elConfirm?.addEventListener('click', async (e) => {
    e.preventDefault();

    const isEditing = (typeof window.POS_isEditing === 'function') && window.POS_isEditing();

    try { await refreshGuardTurno(); } catch { }

    console.log('[Confirm] click', { isEditing, user: !!window.guard?.user, cajaAbierta: !!window.__cajaOpen });

    if (isEditing) {
      try {
        const gateActive = (typeof window.adminGateIsActive === 'function') ? window.adminGateIsActive() : !!window.__adminGateActive;
        if (!gateActive && typeof window.adminGatePrompt === 'function') {
          const ok = await window.adminGatePrompt();
          if (!ok) return;
          try { window.__adminGateActive = true; } catch { }
        }
      } catch { }
      try { refreshConfirmButtonLabel?.(); } catch { }
      payModal.open?.();
      return;
    }

    if (!window.guard?.user) {
      await sessionRequiredPrompt();
      return;
    }

    // Sincronizar estado real de la caja justo antes del check
    if (typeof window.syncCajaStatusFromServer === 'function') {
      try { await window.syncCajaStatusFromServer(); } catch { }
    }

    if (!window.__cajaOpen) {
      const okCaja = typeof cajaRequiredPrompt === 'function' ? await cajaRequiredPrompt() : false;
      if (!window.__cajaOpen) return;
    }

    console.log('[Confirm] all checks passed → opening pay modal');
    payModal.open?.();
  });

  if (elCancel) {
    elCancel.addEventListener('click', async (e) => {
      e.preventDefault();
      try { window.POS_endEdit?.(); } catch { }
      try { await ticketSeq.exitEditModeToNextDraft(); } catch { }
      try {
        const s = document.querySelector('#search,#product-search,#search-input,#buscar');
        if (s) { s.value = ''; s.focus(); s.select?.(); }
      } catch { }
      try { clearCart?.(); } catch { }
      try { refreshConfirmButtonLabel?.(); refreshFooterEditBadge?.(); } catch { }
      try { updateFooter?.({ modificando: null }); } catch { }
      try { announceRender?.(); } catch { }
    });
  }

  elCancel?.addEventListener('click', async (e) => {
    e.preventDefault();
    try {
      const back = sessionStorage.getItem('pos_return_url');
      if (back) {
        sessionStorage.removeItem('pos_return_url');
        location.href = back;
        return;
      }
    } catch { }
    try { await POS_exitEditModeToNextDraft(); } catch { }
  });

  initCierreCaja({ openBtn: btnCierre });
  initTickets();
  mountTicketsClickDelegation();

  updateFooter({ modificando: null });
  ensureConfirmTotal();
  try { if (window.__footerTimer) clearInterval(window.__footerTimer); } catch { }
  try { window.__footerTimer = setInterval(() => { try { updateFooter({}); } catch { } }, 60000); } catch { }

  // Abrir por parámetro de URL (?ticket=123) — compatible con páginas externas (turnos.html)
  try {
    const u = new URL(location.href);
    const qTicket = u.searchParams.get('ticket') || u.searchParams.get('numero');
    const qReturn = u.searchParams.get('return');
    const n = Number(qTicket || 0);
    if (n > 0 && typeof window.openTicketByNumber === 'function') {
      window.__openingTicketAfterGate = true;
      window.__forceOpenTicket = n;
      try {
        const ref = document.referrer || '';
        if (qReturn && !sessionStorage.getItem('pos_return_url')) {
          sessionStorage.setItem('pos_return_url', qReturn);
        } else if (ref && /turnos/i.test(ref) && !sessionStorage.getItem('pos_return_url')) {
          sessionStorage.setItem('pos_return_url', ref);
        }
      } catch { }
      await openTicketByNumber(n);
      window.__openingTicketAfterGate = false;
    }
  } catch { }

  document.addEventListener('pos:editing-changed', (ev) => {
    try { refreshConfirmButtonLabel(); refreshFooterEditBadge(); ensureCancelEditVisible(); } catch { }
    try {
      const ended = (ev && (ev.detail === null || ev.detail === undefined));
      if (ended) {
        const back = sessionStorage.getItem('pos_return_url');
        if (back) { sessionStorage.removeItem('pos_return_url'); location.href = back; }
      }
    } catch { }
  });

  // =======================================
  // REACCIÓN GLOBAL A ABRIR / CERRAR TURNO
  // =======================================

  // Cuando se abre un turno: habilitar UI sin pre-crear ticket
  document.addEventListener('turno:abierto', async () => {
    await refreshGuardTurno();
  });


  document.addEventListener('turno:cerrado', async () => {
    await refreshGuardTurno();
    try {
      try { window.unfreezeUI?.(); } catch { }
      clearCart?.(); // solo limpieza

      // NO toques search, qty, confirm ni ticket aquí
      // NO DISABLED
      // NO READONLY
      // NO FOCUS

      const pill = document.getElementById("turno-pill");
      if (pill) {
        pill.textContent = "";
      }

      updateFooter({ modificando: null, userLabel: null });
      refreshConfirmButtonLabel?.();
      refreshFooterEditBadge?.();

      // Desbloqueo robusto post-cierre
      try { window.forceUIUnlock?.(); } catch { }
      try { window.ModalManager?.closeAll?.(); } catch { }
      try { document.querySelectorAll('[inert]').forEach(el => el.removeAttribute('inert')); } catch { }
      try { document.body.style.pointerEvents = ''; document.body.classList.remove('modal-open', 'locked'); } catch { }
      try {
        document.getElementById('login-overlay')?.style && (document.getElementById('login-overlay').style.display = 'none');
        document.querySelectorAll('.modal-backdrop, .backdrop, .overlay, .pos-pay-backdrop, .cm-backdrop, .um-backdrop, .ag-backdrop, #cm-wrap')
          .forEach(el => { try { el.remove(); } catch { } });
        const userMini = document.getElementById('user-mini-panel');
        if (userMini) userMini.style.display = 'none';
        document.querySelectorAll('.modal').forEach(m => { m.classList.add('hidden'); m.style.display = 'none'; m.setAttribute('aria-hidden', 'true'); });
      } catch { }

      // Rehabilitar y enfocar buscador explícitamente
      try {
        const s = document.querySelector('#search,#product-search,#search-input,#buscar');
        if (s) {
          s.disabled = false;
          s.removeAttribute('readonly');
          s.style.pointerEvents = '';
          s.removeAttribute('inert');
          s.focus();
          s.select?.();
        }
      } catch { }

      // Failsafe adicional por si algún overlay tarda en eliminarse
      setTimeout(() => {
        try { window.forceUIUnlock?.(); } catch { }
        try {
          const s2 = document.querySelector('#search,#product-search,#search-input,#buscar');
          if (s2) { s2.disabled = false; s2.removeAttribute('readonly'); s2.style.pointerEvents = ''; s2.removeAttribute('inert'); }
        } catch { }
        try {
          document.querySelectorAll('.modal-backdrop, .backdrop, .overlay, .pos-pay-backdrop, .cm-backdrop, .um-backdrop, .ag-backdrop, #cm-wrap')
            .forEach(el => { try { el.remove(); } catch { } });
        } catch { }
      }, 200);

    } catch (e) {
      console.error("turno:cerrado", e);
    }
  });





  document.addEventListener('ticket:render', () => {
    enhanceTicketRowsFocus();
    setActiveRow(null);
  });
  enhanceTicketRowsFocus();

  // Teclado buscador
  elSearch?.addEventListener('keydown', (e) => {
    const val = (elSearch.value || '').trim();
    const nothingTyped = val.length === 0;
    const elSug = elSugWrap && elSugWrap.querySelector('.suggestion.active, .sugg-active');

    if (e.key === 'Enter') {

      if (nothingTyped && !elSug) {
        e.preventDefault();
        setActiveRow(null);
        focusConfirmWithFlash();
      }
      return;
    }
    if ((e.key === 'ArrowDown' || e.key === 'ArrowRight') && nothingTyped) {
      e.preventDefault();
      const rows = getTicketRows();
      if (rows.length > 0) {
        rows[0].focus();
        setActiveRow(rows[0]);
      } else {
        setActiveRow(null);
        focusConfirmWithFlash();
      }
    }
  });

  // Navegación en líneas
  elTicket?.addEventListener('focusin', (e) => {
    const row = e.target.closest?.('.ticket-row, .ticket-line');
    if (row) setActiveRow(row);
  });
  elTicket?.addEventListener('focusout', (e) => {
    const to = e.relatedTarget;
    if (!to || !elTicket.contains(to)) setActiveRow(null);
  });
  elTicket?.addEventListener('keydown', (e) => {
    const row = e.target.closest?.('.ticket-row, .ticket-line');
    if (!row) return;
    const rows = getTicketRows();
    const idx = rows.indexOf(row);

    if (e.key === 'Enter') {
      e.preventDefault();
      setActiveRow(null);
      focusConfirmWithFlash();
      return;
    }

    if (e.key === 'ArrowDown' || e.key === 'ArrowRight') {
      e.preventDefault();
      if (idx < rows.length - 1) {
        rows[idx + 1].focus();
        setActiveRow(rows[idx + 1]);
      } else {
        setActiveRow(null);
        focusConfirmWithFlash();
      }
    }
    if (e.key === 'ArrowUp' || e.key === 'ArrowLeft') {
      e.preventDefault();
      if (idx > 0) {
        rows[idx - 1].focus();
        setActiveRow(rows[idx - 1]);
      } else {
        setActiveRow(null);
        focusSearch();
      }
    }
  });

  // Teclado confirmar
  elConfirm?.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      elConfirm.click(); // abre pay modal
      return;
    }
    if (e.key === 'ArrowUp' || e.key === 'ArrowLeft') {
      e.preventDefault();
      const rows = getTicketRows();
      if (rows.length > 0) {
        rows[rows.length - 1].focus();
        setActiveRow(rows[rows.length - 1]);
      } else {
        focusSearch();
      }
    }
  });



  // Compat abrir ticket por eventos externos
  const onOpen = async (ev) => {
    const data = ev.detail || {};
    const numero = Number(data.numero || data.id || data.ticket_id);
    if (!numero) return;

    try {
      window.__openingTicketAfterGate = true;
      let tk = (Array.isArray(data.items) && data.items.length > 0 && data.empleado) ? data : await __fetchTicket(numero);
      if (!tk || !Array.isArray(tk.items) || tk.items.length === 0) {
        tk = await __fetchTicket(numero);
      }
      tk.empleado = tk.empleado || tk.username || tk.user || '—';
      try { window.__currentTicketMedio = String(tk.metodo_pago || tk.medio_pago || tk.medio || tk.metodo || '').toUpperCase(); } catch { }
      try { window.__currentTicketMixto = tk.mixto || null; } catch { }

      // ✅ Ticket editable del turno actual
      window.POS_startEdit(tk.numero);
      const elNo = document.getElementById('ticket-no');
      if (elNo) elNo.value = tk.numero;
      if (typeof setTicketNo === 'function') setTicketNo(tk.numero);

      refreshConfirmButtonLabel();
      refreshFooterEditBadge();
      // ✅ Asegurar que los campos de búsqueda estén activos
      const s = document.querySelector('#search,#product-search,#search-input,#buscar');
      if (s) {
        s.disabled = false;
        s.removeAttribute('readonly');
        s.focus();
      }

      updateFooter({
        fecha: tk.fecha_local || tk.fecha || null,
        modificando: tk.numero,
        userLabel: tk.empleado
      });

      loadTicketIntoCart(tk);

      try { announceRender?.(); } catch { }
      try { ensureConfirmTotal?.(); } catch { }


      s?.focus();
      window.__openingTicketAfterGate = false;
      try { window.__forceOpenTicket = false; } catch { }
    } catch (e) {
      console.error('onOpen(ticket)', e);
      window.__openingTicketAfterGate = false;
    }
  };

  document.addEventListener('tickets:open', onOpen);
  document.addEventListener('ticket:open', onOpen);


  // Si venías de edición y recargó:
  try {
    if (sessionStorage.getItem('reopenAsDraft') === '1') {
      sessionStorage.removeItem('reopenAsDraft');
      await setNextTicketFromServer();
    }
  } catch { }

  // Tras confirmar venta/edición → limpiar y volver a “último+1”
  document.addEventListener('ticket:confirmado', async (ev) => {
    try {
      const vt = Number(ev?.detail?.virtual_total || 0);
      const vb = Number(ev?.detail?.virtual_base_total || 0);
      const vr = Number(ev?.detail?.virtual_surcharge_total || 0);
      const editing = !!(ev?.detail?.editing);
      if (!editing && vt > 0) {
        window.__virtualTurnoTotal = Number(window.__virtualTurnoTotal || 0) + vt;
        window.__virtualBaseTotal = Number(window.__virtualBaseTotal || 0) + vb;
        window.__virtualRecargoTotal = Number(window.__virtualRecargoTotal || 0) + vr;
      }
    } catch { }
    try {
      const ofertas = await getOfertasActivas();
      setOfertas(Array.isArray(ofertas) ? ofertas : []);
    } catch {
      setOfertas([]);
    }
    try {
      const back = sessionStorage.getItem('pos_return_url');
      if (back) {
        sessionStorage.removeItem('pos_return_url');
        location.href = back;
        return;
      }
    } catch { }
    const editing = !!(ev?.detail?.editing);

    // Siempre vaciamos el carrito
    clearCart?.();

    if (editing) {
      // 1) Apagar el modo edición global (para que POS_isEditing() pase a false)
      if (typeof window.POS_endEdit === 'function') {
        window.POS_endEdit();
      }

      // 2) Salir del modo edición de la secuencia y saltar al próximo ticket borrador
      try {
        if (typeof ticketSeq?.exitEditModeToNextDraft === 'function') {
          await ticketSeq.exitEditModeToNextDraft();
        } else {
          await window.POS_exitEditModeToNextDraft?.();
        }
      } catch (e) {
        console.error('Error saliendo de modo edición tras confirmar:', e);
      }

      // 3) Re-render general
      announceRender?.();
      await setNextTicketFromServer();

    } else {
      // Confirmación de ticket nuevo (flujo normal)
      try {
        const prev = Number(ev?.detail?.numero || 0);
        const next = Math.max(1, prev + 1);
        const el = document.getElementById('ticket-no');
        if (el) el.value = String(next);
        try { setTicketNo?.(next); } catch { }
        document.dispatchEvent(new CustomEvent('ticket:nuevo'));
        const s = document.querySelector('#search,#product-search,#search-input,#buscar');
        if (s) { s.value = ''; s.focus(); s.select?.(); }
      } catch {
        await setNextTicketFromServer();
      }
      announceRender?.();
    }

    // 4) Refrescar textos y badges para que vuelvan a “estado normal”
    refreshConfirmButtonLabel?.();
    refreshFooterEditBadge?.();
    updateFooter?.({ modificando: null, userLabel: null });
    try { window.__forceOpenTicket = false; } catch { }
    try {
      const activeHoldId = (window.store && window.store.activeHoldId) ? String(window.store.activeHoldId) : '';
      if (activeHoldId) {
        const holdsArr = typeof holdsRead === 'function' ? holdsRead() : [];
        const currentHold = Array.isArray(holdsArr) ? holdsArr.find(h => String(h.id) === activeHoldId) : null;
        if (currentHold) {
          try { holdsRemoveById?.(activeHoldId); } catch { }
        }
        try { if (window.store) window.store.activeHoldId = null; } catch { }
      }
    } catch { }
  });

  // 5) Volver solo si el origen fue turnos.html (no admin)
  try {
    const back = sessionStorage.getItem('pos_return_url');
    const isTurnos = (() => {
      try { const u = new URL(back, location.origin); return /turnos/i.test(u.pathname) || /turnos/i.test(String(back || '')); } catch { return false; }
    })();
    if (back && isTurnos) {
      sessionStorage.removeItem('pos_return_url');
      location.href = back;
    }
  } catch { }


});


// Bootstrap auth/guard: conocer usuario (admin) y estado de turno
async function refreshAuthGuard() {
  try {
    const me = await fetch('/api/auth/me', { credentials: 'include' }).then(r => r.ok ? r.json() : null).catch(() => null);
    if (me && me.user) {
      const next = me.user;
      const isAdminLike = !!(next && (next.role === 'admin' || String(next.username || '').toUpperCase() === 'ADMINISTRADOR' || next.is_admin === true));
      let user = next;
      if (isAdminLike) {
        try {
          const raw = sessionStorage.getItem('pos_last_user');
          const saved = raw ? JSON.parse(raw) : null;
          if (saved && saved.username) user = saved;
          else if (window.__posLastUser && window.__posLastUser.username) user = window.__posLastUser;
        } catch { }
      } else {
        try { window.__posLastUser = user; sessionStorage.setItem('pos_last_user', JSON.stringify(user || {})); } catch { }
      }
      window.APP_USER = user;
      const prev = window.guard || {};
      window.guard = { ...prev, user };
    }
  } catch { }
  try { await refreshGuardTurno(); } catch { }
}
await refreshAuthGuard();
// Nota: no agregamos listeners específicos a btnAdmin/aAdmin para evitar errores de referencia;
// usamos solo la delegación global en captura (ya registrada) para cualquier enlace admin.

// Delegación global por si el botón admin no existe aún o tiene otro selector
document.addEventListener('click', async (ev) => {
  const el = ev.target.closest('#btn-admin,#admin,.btn-admin,[data-admin],a[href*="admin"],button[name="admin"],.open-admin');
  if (!el) return;
  ev.preventDefault();
  try {
    const href = el.getAttribute('href') || '/admin.html';
    const isAdm = !!(window.APP_USER?.role === 'admin' || window.APP_USER?.is_admin === true);
    if (isAdm) { location.href = href; return; }
    if (typeof window.adminGatePrompt === 'function') {
      const ok = await window.adminGatePrompt();
      if (ok) { location.href = href; }
    }
  } catch { }
}, true);
// Failsafe: abrir Admin Gate confiable desde el botón de engranaje
try {
  gearLink?.addEventListener('click', async (e) => {
    e.preventDefault();
    e.stopPropagation();
    e.stopImmediatePropagation?.();
    const ok = await (typeof window.adminGatePrompt === 'function' ? window.adminGatePrompt() : (async () => false)());
    if (ok) location.href = '/admin.html';
  }, true);
} catch { }

// Posicionar siempre en el próximo ticket al iniciar (si no estamos abriendo uno específico)
try {
  const forceOpen = !!window.__forceOpenTicket;
  const opening = !!window.__openingTicketAfterGate;
  if (!forceOpen && !opening) {
    await setNextTicketFromServer();
  }
} catch { }
function refreshHoldsBadge() {
  const badge = document.getElementById('holds-badge');
  if (!badge) return;
  const count = holdsRead().length;
  if (count > 0) {
    badge.textContent = String(count);
    badge.classList.remove('hidden');
  } else {
    badge.textContent = '0';
    badge.classList.add('hidden');
  }
}
function openServerConfigModal() {
  const m = document.getElementById('server-config-modal');
  const inp = document.getElementById('server-url-host');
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
      const hostRaw = String(inp?.value || '').trim();
      const host = hostRaw.replace(/^\s*https?:\/\//, '').replace(/\/+$/, '');
      if (!host) { alert('Ingresá IP:PUERTO'); return; }
      const url = 'http://' + host;
      try { const r = await fetch(url + '/health', { method: 'GET' }); alert(r.ok ? 'Servidor OK' : 'Servidor no responde'); } catch { alert('Error de red'); }
    });
  }
  if (btnSave && !btnSave._b) {
    btnSave._b = true; btnSave.addEventListener('click', async () => {
      const hostRaw2 = String(inp?.value || '').trim();
      const host2 = hostRaw2.replace(/^\s*https?:\/\//, '').replace(/\/+$/, '');
      if (!host2) { alert('Ingresá IP:PUERTO'); return; }
      const url2 = 'http://' + host2;
      try { const r = await fetch(url2 + '/health', { method: 'GET' }); if (!r.ok) { alert('Servidor no responde'); return; } } catch { alert('Error de red'); return; }
      try { localStorage.setItem('api_base', url2); window.API_BASE = url2; } catch { }
      try { m.classList.add('hidden'); m.classList.remove('show'); m.style.display = 'none'; document.documentElement.classList.remove('modal-open'); document.body.classList.remove('modal-open'); } catch { }
    });
  }
}

function bindServerConfigUI() { /* noop: los listeners se agregan la primera vez al abrir */ }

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
    if (copy && !copy._b) { copy._b = true; copy.addEventListener('click', async () => { try { await navigator.clipboard.writeText(`${msg.textContent} \nURL: ${url.textContent} \n\n${det.textContent} `); alert('Copiado'); } catch { } }); }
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
try {
  const u = window.APP_USER || null;
  const uname = u && u.username ? String(u.username).trim() : '';
  if (uname) { await fetch('/api/pos/user', { method: 'POST', credentials: 'include', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ username: uname }) }); }
} catch { }
// ================= Mensajes genéricos (sin alert de navegador) =================
function openMessageModal(msg) { const m = document.getElementById('app-msg-modal'); if (!m) return; const t = document.getElementById('app-msg-text'); if (t) t.textContent = String(msg || ''); m.classList.remove('hidden'); m.classList.add('show'); m.style.display = 'flex'; m.setAttribute('aria-hidden', 'false'); const bd = m.querySelector('.modal-backdrop'); if (bd) { bd.onclick = () => closeMessageModal(); } }
function closeMessageModal() { const m = document.getElementById('app-msg-modal'); if (!m) return; m.classList.add('hidden'); m.classList.remove('show'); m.style.display = 'none'; m.setAttribute('aria-hidden', 'true'); }
try { window.alert = (msg) => openMessageModal(msg); } catch { }
// Confirmación por modal (promesa) para compatibilidad con Electron
function appConfirm(msg) {
  return new Promise((resolve) => {
    const m = document.getElementById('app-confirm-modal');
    if (!m) { resolve(false); return; }
    const t = document.getElementById('app-confirm-text');
    if (t) t.textContent = String(msg || '');
    const okBtn = document.getElementById('app-confirm-ok');
    const cancelBtn = document.getElementById('app-confirm-cancel');
    const bd = m.querySelector('.modal-backdrop');
    const onOk = () => { cleanup(); resolve(true); };
    const onCancel = () => { cleanup(); resolve(false); };
    function cleanup() {
      try {
        okBtn?.removeEventListener('click', onOk);
        cancelBtn?.removeEventListener('click', onCancel);
        bd?.removeEventListener('click', onCancel);
        m.classList.add('hidden'); m.classList.remove('show'); m.style.display = 'none'; m.setAttribute('aria-hidden', 'true');
      } catch { }
    }
    try {
      okBtn?.addEventListener('click', onOk);
      cancelBtn?.addEventListener('click', onCancel);
      if (bd) bd.addEventListener('click', onCancel);
      m.classList.remove('hidden'); m.classList.add('show'); m.style.display = 'flex'; m.setAttribute('aria-hidden', 'false');
    } catch { resolve(false); }
  });
}
function closeAllModals() { try { document.querySelectorAll('.modal').forEach(m => { m.classList.add('hidden'); m.classList.remove('show'); m.style.display = 'none'; m.setAttribute('aria-hidden', 'true'); }); document.documentElement.classList.remove('modal-open'); } catch { } }
// Config: porcentaje de recargo para CARGA VIRTUAL
function getVirtualSurchargePct() {
  try {
    const raw = localStorage.getItem('pos_virtual_surcharge_pct');
    if (raw == null) return 10;
    const s = String(raw).trim();
    if (s === '') return 10;
    const v = Number(s);
    return Number.isFinite(v) && v >= 0 ? v : 10;
  } catch { return 10; }
}
window.getVirtualSurchargePct = getVirtualSurchargePct;

function getCigarrillosSurchargePct() {
  try {
    const raw = localStorage.getItem('pos_cigarrillos_surcharge_pct');
    if (raw == null) return 0;
    const s = String(raw).trim();
    if (s === '') return 0;
    const v = Number(s);
    return Number.isFinite(v) && v >= 0 ? v : 0;
  } catch { return 0; }
}
window.getCigarrillosSurchargePct = getCigarrillosSurchargePct;

