import { store, announceRender, cartTotal, recalculateOffersForMedio } from '../core/store.js';
const fmtARS = (n) => Number(n || 0).toLocaleString('es-AR', { minimumFractionDigits: 0, maximumFractionDigits: 0 });
function buildItems() {
  const out = [];
  if (!(store.cart instanceof Map)) return out;
  for (const ln of store.cart.values()) {
    const id = Number(ln.id ?? ln.producto_id ?? 0);
    const qty = Number(ln.qty ?? ln.cantidad ?? 1);
    const pu = Number(ln.precio ?? ln.precio_unitario ?? 0);
    const baseUnit = Number(ln.precio_base ?? pu);
    const desc = Number(ln.descuento_monto || 0);
    const descPct = Number(ln.descuento_pct || 0);
    const ofertaId = ln.oferta_id != null ? (Number(ln.oferta_id || 0) || null) : null;
    const ofertaNombre = ln.oferta_nombre || '';
    if (qty <= 0) continue;
    out.push({
      id: (id > 0 ? id : null),
      codigo: String(ln.codigo ?? ''),
      nombre: String(ln.nombre ?? ''),
      qty,
      precio: pu,
      subtotal: pu * qty,
      producto_id: (id > 0 ? id : null),
      cantidad: qty,
      precio_unitario: pu,
      precio_base: baseUnit,
      descuento_monto: desc,
      descuento_pct: descPct,
      oferta_id: ofertaId,
      oferta_nombre: ofertaNombre
    });
  }
  return out;
}
function estadoTicket() {
  const editing = typeof window.POS_isEditing === 'function' && window.POS_isEditing();
  const numero = editing && typeof window.POS_getEditingNo === 'function'
    ? Number(window.POS_getEditingNo())
    : Number(document.getElementById('ticket-no')?.value || 0);
  return { editing, numero };
}
function getMedio(modal) {
  const pressed = modal.querySelector('.pay-item[aria-pressed="true"]');
  return pressed?.dataset?.pay ? String(pressed.dataset.pay).toUpperCase() : '';
}

/** Map internal payment method names to user-facing display names */
function medioDisplayName(raw) {
  const s = String(raw || '').trim().toUpperCase();
  if (s === 'QR') return 'MERCADOPAGO';
  if (s === 'DEBITO') return 'CLOVER';
  return s; // EFECTIVO, MIXTO, etc. stay as-is
}

// ---------- Modal en <body> para evitar desplazamientos ----------
function mountInBody(modal) {
  if (modal.__origParent) return;
  modal.__origParent = modal.parentNode;
  modal.__origNext = modal.nextSibling;
  document.body.appendChild(modal);
}
function unmountToOrigin(modal) {
  if (!modal.__origParent) return;
  try {
    if (modal.__origNext && modal.__origNext.parentNode === modal.__origParent) {
      modal.__origParent.insertBefore(modal, modal.__origNext);
    } else modal.__origParent.appendChild(modal);
  } finally {
    modal.__origParent = null;
    modal.__origNext = null;
  }
}

// ---------- Backdrop ----------
function ensureBackdrop() {
  let bd = document.querySelector('.pos-pay-backdrop');
  if (!bd) {
    bd = document.createElement('div');
    bd.className = 'pos-pay-backdrop';
    document.body.appendChild(bd);
  }
  try {
    bd.style.display = 'flex';
  } catch { }
  return bd;
}
function measureFooterOffset() {
  const candidates = [
    '#footer', '.footer', '.app-footer', '.pos-footer',
    '#checkout-bar', '.checkout-bar', '#confirm-bar', '.confirm-bar',
    '#sales-footer', '.sales-footer'
  ];
  let maxH = 0;
  for (const sel of candidates) {
    const el = document.querySelector(sel);
    if (!el) continue;
    const styles = getComputedStyle(el);
    const isFixed = styles.position === 'fixed' || styles.position === 'sticky';
    const isShown = el.offsetParent !== null || styles.display !== 'none';
    if (isShown && (isFixed || styles.bottom === '0px')) {
      maxH = Math.max(maxH, el.getBoundingClientRect().height || 0);
    }
  }
  return maxH ? (maxH + 16) : 16;
}
function setToastBottomOffset() {
  const c = document.getElementById('pos-toast-container');
  if (!c) return;
  const off = measureFooterOffset();
  c.style.setProperty('--pos-toast-bottom', `${off}px`);
}

// ---------- Toast ----------
function ensureToastContainer() {
  let c = document.getElementById('pos-toast-container');
  if (!c) {
    c = document.createElement('div');
    c.id = 'pos-toast-container';
    c.setAttribute('aria-live', 'polite');
    c.setAttribute('role', 'status');
    document.body.appendChild(c);
  }
  setToastBottomOffset();
  return c;
}
function showToast(message, { variant = 'success', timeout = 3000 } = {}) {
  const container = ensureToastContainer();
  const el = document.createElement('div');
  el.className = `pos-toast ${variant}`;
  el.style.setProperty('--duration', `${timeout}ms`);

  // Extraer el emoji si existe al inicio del mensaje para reemplazarlo por icono FA
  let cleanMsg = message.replace('✅', '').trim();
  let icon = 'fa-circle-info';

  if (variant === 'success') icon = 'fa-circle-check';
  else if (variant === 'error') icon = 'fa-circle-xmark';
  else if (variant === 'warning') icon = 'fa-triangle-exclamation';

  el.innerHTML = `
    <i class="fa-solid ${icon}"></i>
    <span class="toast-msg">${cleanMsg}</span>
    <div class="toast-progress"></div>
  `;

  container.appendChild(el);

  // Pequeño delay para asegurar que la transición ocurra
  setTimeout(() => el.classList.add('show'), 10);

  const kill = () => {
    el.classList.remove('show');
    el.classList.add('hide');
    setTimeout(() => el.remove(), 400);
  };

  const tid = setTimeout(kill, timeout);
  el.onclick = () => { clearTimeout(tid); kill(); };
}

// ---------- Abrir / cerrar ----------
function openCentered(modal) {
  mountInBody(modal);
  const bd = ensureBackdrop();
  bd.onclick = () => closeHard(modal);
  // También cerrar si se hace click en el wrap del modal o en el backdrop interno
  const innerBd = modal.querySelector('.modal-backdrop');
  if (innerBd) innerBd.onclick = () => closeHard(modal);

  modal.onclick = (e) => {
    if (e.target === modal || e.target === innerBd) closeHard(modal);
  };
  modal.classList.remove('hidden');
  modal.classList.add('pos-pay-shell', 'show');
  modal.setAttribute('role', 'dialog');
  modal.setAttribute('aria-modal', 'true');
  modal.setAttribute('aria-hidden', 'false');
  modal.removeAttribute('inert');
  try {
    modal.style.display = 'flex';
    modal.style.visibility = 'visible';
    modal.style.opacity = '1';
  } catch { }
  document.body.classList.add('modal-open');
  try {
    const appBd = document.getElementById('app-backdrop');
    if (appBd) { appBd.style.display = 'none'; appBd.style.pointerEvents = 'none'; }
  } catch { }
}
function closeHard(modal) {
  if (!modal) return;
  modal.classList.remove('show', 'pos-pay-shell');
  modal.classList.add('hidden');
  modal.setAttribute('aria-hidden', 'true');
  modal.setAttribute('inert', '');
  document.querySelector('.pos-pay-backdrop')?.remove();
  const appBd = document.getElementById('app-backdrop');
  if (appBd) { appBd.style.display = 'none'; appBd.style.pointerEvents = 'none'; }
  document.body.classList.remove('modal-open');
  unmountToOrigin(modal);
  const s = document.querySelector('#search,#product-search,#search-input,#buscar');
  if (s) { s.value = ''; s.focus(); s.select?.(); }
}

// ---------- FUNCIONES NUEVAS: pago mixto ----------
function ensureMixtoDistinct() {
  const m1Sel = document.getElementById('mixto-metodo1');
  const m2Sel = document.getElementById('mixto-metodo2');
  if (!m1Sel || !m2Sel) return;
  const v1 = String(m1Sel.value || '').toLowerCase();
  const v2 = String(m2Sel.value || '').toLowerCase();
  if (!v1 || !v2 || v1 !== v2) return;
  const opciones = ['efectivo', 'qr', 'debito'];
  const nuevo = opciones.find(x => x !== v1) || v2;
  m2Sel.value = nuevo;
}

function mostrarPagoMixto() {
  const cont = document.getElementById('pago-mixto');
  if (!cont) return;
  cont.classList.remove('hidden');

  const total = cartTotal();
  const msg = document.getElementById('mixto-msg');
  const m1 = document.getElementById('mixto-monto1');
  const m2 = document.getElementById('mixto-monto2');
  const s1 = document.getElementById('mixto-metodo1');
  const s2 = document.getElementById('mixto-metodo2');

  function recalcular() {
    const n1 = Number(m1.value) || 0;
    const n2 = Number(m2.value) || 0;
    const dif = total - (n1 + n2);
    msg.textContent = dif === 0 ? "✔ Coincide con el total" : `Faltan ${fmtARS(dif)}`;
    msg.style.color = dif === 0 ? 'green' : '#c00';
  }

  m1.oninput = recalcular;
  m2.oninput = recalcular;

  m1.value = '';
  m2.value = '';
  msg.textContent = `Total: ${fmtARS(total)}`;
  if (m1 && !m1.dataset.mixtoNavBound) {
    m1.dataset.mixtoNavBound = '1';
    m1.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        try {
          if (m2) {
            m2.focus();
            m2.select?.();
          }
        } catch { }
      }
    });
  }
  if (m2 && !m2.dataset.mixtoNavBound) {
    m2.dataset.mixtoNavBound = '1';
    m2.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        try {
          const btn = document.getElementById('pay-confirm');
          if (btn) {
            btn.focus();
          }
          // Use global confirm button as a fallback if specific pay-confirm is missing
          else if (confirmBtn) {
            confirmBtn.focus();
          }
        } catch { }
      }
    });
  }
  if (s1 && !s1.dataset.bound) {
    s1.dataset.bound = '1';
    s1.addEventListener('change', ensureMixtoDistinct);
  }
  if (s2 && !s2.dataset.bound) {
    s2.dataset.bound = '1';
    s2.addEventListener('change', ensureMixtoDistinct);
  }
  if (!window.__currentTicketMixto) {
    if (s1) s1.value = 'efectivo';
    if (s2) s2.value = 'qr';
    ensureMixtoDistinct();
  }
}

function parseCash(raw) {
  const digits = String(raw || '').replace(/\D/g, '');
  if (!digits) return 0;
  return Number(digits);
}

function formatCash(n) {
  const v = Number(n || 0);
  if (!v) return '';
  return v.toLocaleString('es-AR', { maximumFractionDigits: 0 });
}

function mostrarPagoEfectivo() {
  const cont = document.getElementById('pago-efectivo');
  if (!cont) return;
  cont.classList.remove('hidden');

  const total = cartTotal();
  const inp = document.getElementById('efectivo-recibido');
  const out = document.getElementById('efectivo-cambio');
  if (!inp || !out) return;

  function recalcular() {
    inp.classList.remove('error');
    const val = parseCash(inp.value);
    if (!val || !(val > 0)) {
      out.value = '';
      return;
    }
    const diff = val - total;
    if (!Number.isFinite(diff) || diff < 0) {
      out.value = '';
      return;
    }
    out.value = fmtARS(diff);
  }

  inp.oninput = (e) => {
    const caret = e.target.selectionStart;
    const before = e.target.value;
    const valNum = parseCash(before);
    const formatted = formatCash(valNum);
    e.target.value = formatted;
    recalcular();
  };
  inp.value = '';
  inp.classList.remove('error');
  out.value = '';
}

function updateDiscountBanner(medio) {
  const banner = document.getElementById('pay-discount-banner');
  if (!banner) return;
  const medioNorm = String(medio || '').trim().toLowerCase();
  if (!medioNorm) {
    banner.classList.add('hidden');
    banner.textContent = '';
    return;
  }
  let baseTotal = 0;
  let finalTotal = 0;
  if (store?.cart instanceof Map) {
    for (const ln of store.cart.values()) {
      const q = Number(ln.qty ?? ln.cantidad ?? 1);
      const baseUnit = Number(
        ln.precio_base ??
        ln.precio_lista ??
        ln.precio ??
        ln.precio_unitario ??
        0
      );
      const finalUnit = Number(ln.precio ?? ln.precio_unitario ?? 0);
      baseTotal += baseUnit * q;
      finalTotal += finalUnit * q;
    }
  }
  if (!(baseTotal > 0) || !(finalTotal >= 0)) {
    banner.classList.add('hidden');
    banner.textContent = '';
    return;
  }
  const diff = baseTotal - finalTotal;
  if (!(diff > 0)) {
    banner.classList.add('hidden');
    banner.textContent = '';
    return;
  }
  const pct = (diff / baseTotal) * 100;
  const medioLabel = medioNorm === 'efectivo'
    ? 'efectivo'
    : (medioNorm === 'qr'
      ? 'mercadopago'
      : (medioNorm === 'debito' ? 'clover' : medioNorm));
  const pctStr = pct.toFixed(0);
  const totalStr = fmtARS(finalTotal);
  banner.textContent = `descuento en ${medioLabel}: ${pctStr}% - nuevo precio: $${totalStr}`;
  banner.classList.remove('hidden');
}

function ocultarPagoMixto() {
  const cont = document.getElementById('pago-mixto');
  if (cont) cont.classList.add('hidden');
}

function ocultarPagoEfectivo() {
  const cont = document.getElementById('pago-efectivo');
  if (cont) cont.classList.add('hidden');
}


// ---------- Módulo principal ----------
export function initPayModal({ modal, confirmBtn }) {
  if (!modal) return { open() { }, close() { }, confirmar() { } };
  const btnClose = modal.querySelector('[data-close="pay-modal"], .modal-close');
  let submitting = false;

  function updateConfirmEnabled() {
    if (!confirmBtn) return;
    const medioSelRaw = (store.medio_pago || getMedio(modal) || '').trim();
    if (!medioSelRaw) {
      confirmBtn.disabled = true;
      return;
    }
    const medioSel = medioSelRaw.toLowerCase();
    if (medioSel !== 'efectivo') {
      confirmBtn.disabled = false;
      return;
    }
    const inp = document.getElementById('efectivo-recibido');
    const cont = document.getElementById('pago-efectivo');
    if (!inp || !cont) {
      confirmBtn.disabled = true;
      return;
    }
    const total = cartTotal();
    const val = parseCash(inp.value);
    if (!val || !(val > 0) || val < total) {
      confirmBtn.disabled = true;
      return;
    }
    confirmBtn.disabled = false;
  }

  function requireValidCash() {
    const medioSelRaw = (store.medio_pago || getMedio(modal) || '').trim();
    if (!medioSelRaw) return false;
    const medioSel = medioSelRaw.toLowerCase();
    if (medioSel !== 'efectivo') return true;
    const inp = document.getElementById('efectivo-recibido');
    const cont = document.getElementById('pago-efectivo');
    if (!inp || !cont) return false;
    const total = cartTotal();
    const val = parseCash(inp.value);
    inp.classList.remove('error');
    if (!val || !(val > 0) || val < total) {
      cont.classList.remove('hidden');
      inp.classList.add('error');
      try { inp.focus(); inp.select?.(); } catch { }
      return false;
    }
    updateConfirmEnabled();
    return true;
  }

  function bindUI() {
    const items = modal.querySelectorAll('.pay-item');
    if (!items.length) return;
    const setActive = (btn) => {
      store.medio_pago = (btn.dataset.pay || '').toLowerCase();
      const { editing } = estadoTicket();
      items.forEach(b => {
        b.setAttribute('aria-pressed', 'false');
        if ((b.dataset.pay || '') !== (modal.__currentMethod || '')) {
          b.classList.remove('current');
          const h = b.querySelector('.current-hint'); if (h) h.remove();
        }
      });
      btn.setAttribute('aria-pressed', 'true');
      updateConfirmEnabled();
      if (editing && modal.__currentMethod) {
        const cm = modal.querySelector(`.pay-item[data-pay="${modal.__currentMethod}"]`);
        if (cm) {
          cm.classList.add('current');
          let hint = cm.querySelector('.current-hint');
          if (!hint) {
            hint = document.createElement('span');
            hint.className = 'current-hint';
            hint.textContent = 'Método de pago actual';
            cm.appendChild(hint);
          }
        }
      }
    };
    items.forEach(btn => btn.addEventListener('click', () => {
      setActive(btn);
      const method = String(btn.dataset.pay || '').toUpperCase();
      try { recalculateOffersForMedio(method); } catch { }
      updateDiscountBanner(method);
      if (method === 'MIXTO') { mostrarPagoMixto(); } else ocultarPagoMixto();
      if (method === 'EFECTIVO') { mostrarPagoEfectivo(); } else ocultarPagoEfectivo();
    }));

    const cashInput = document.getElementById('efectivo-recibido');
    if (cashInput && confirmBtn) {
      cashInput.addEventListener('input', () => {
        cashInput.classList.remove('error');
        updateConfirmEnabled();
      });
    }

    modal.onkeydown = (e) => {
      const tag = e.target.tagName;
      const isCashInput = e.target.id === 'efectivo-recibido';

      // Si estoy escribiendo en "Recibido", permitir 1/2/3/4 como números
      // y sólo interceptar Enter/Escape con comportamiento especial.
      if (isCashInput) {
        if (e.key === 'Enter') {
          e.preventDefault();
          if (!requireValidCash()) return;
          confirmar();
          return;
        }
        if (e.key === 'Escape') {
          e.preventDefault();
          try {
            e.target.blur();
          } catch { }
          try {
            store.medio_pago = '';
            items.forEach(b => {
              b.setAttribute('aria-pressed', 'false');
              b.classList.remove('current');
              const h = b.querySelector('.current-hint'); if (h) h.remove();
            });
            if (confirmBtn) confirmBtn.disabled = true;
            ocultarPagoEfectivo();
            const card = modal.querySelector('.modal-card');
            if (card) card.focus();
          } catch { }
          return;
        }
        return;
      }

      if (tag === 'INPUT' || tag === 'SELECT' || e.target.isContentEditable) {
        return;
      }

      if (['1', '2', '3', '4'].includes(e.key)) {
        e.preventDefault();
        const map = { '1': 'EFECTIVO', '2': 'QR', '3': 'DEBITO', '4': 'MIXTO' };
        const method = map[e.key];
        const btn = [...items].find(b => (b.dataset.pay || '').toUpperCase() === method);
        if (btn) {
          setActive(btn);
          try { recalculateOffersForMedio(method); } catch { }
          updateDiscountBanner(method);
        }
        if (e.key === '4') { mostrarPagoMixto(); } else ocultarPagoMixto();
        if (e.key === '1') { mostrarPagoEfectivo(); } else ocultarPagoEfectivo();
        return;
      }

      if (e.key === 'Enter') {
        e.preventDefault();

        // If confirm button is focused, just confirm directly
        if (document.activeElement === confirmBtn) {
          const medioSR = (store.medio_pago || getMedio(modal) || '').trim();
          if (!medioSR) return;
          if (!requireValidCash()) return;
          confirmar();
          return;
        }

        const medioSelRaw = (store.medio_pago || getMedio(modal) || '').trim();
        if (!medioSelRaw) return;
        const medioSel = medioSelRaw.toLowerCase();

        if (medioSel === 'efectivo') {
          const inp = document.getElementById('efectivo-recibido');
          if (document.activeElement !== inp) {
            try { inp.focus(); inp.select?.(); } catch { }
            return;
          }
          if (!requireValidCash()) return;
          confirmar();
          return;
        }

        if (medioSel === 'mixto') {
          const m1 = document.getElementById('mixto-monto1');
          if (m1 && document.activeElement !== m1) {
            try { m1.focus(); m1.select?.(); } catch { }
            return;
          }
          const m2 = document.getElementById('mixto-monto2');
          if (m2 && document.activeElement !== m2) {
            try { m2.focus(); m2.select?.(); } catch { }
            return;
          }
        }

        if (!requireValidCash()) return;
        confirmar();
      }

      if (e.key === 'Escape') {
        e.preventDefault();
        if (typeof close === 'function') close();
        else cerrarModalPago();
      }
    };

    items.forEach(b => b.setAttribute('aria-pressed', 'false'));
  }

  async function open() {
    try { modal.__confirmed = false; } catch { }
    try { await window.refreshGuardTurno?.(); } catch { }
    try {
      const gateActive = (typeof window.adminGateIsActive === 'function') ? window.adminGateIsActive() : false;
      if (!gateActive) {
        const pass = window.prompt('Contraseña administrador');
        if (!pass) return;
        const r = await fetch('/api/auth/admin-gate', { method: 'POST', credentials: 'include', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ pass }) });
        if (!r.ok) return;
        window.__adminGateActive = true;
      }
    } catch { }
    openCentered(modal);
    bindUI();
    setToastBottomOffset();
    try {
      ocultarPagoMixto();
      ocultarPagoEfectivo();
      updateDiscountBanner('');
      modal.__currentMethod = '';
      modal.querySelectorAll('.pay-item').forEach(b => {
        b.classList.remove('current');
        b.setAttribute('aria-pressed', 'false');
        const h = b.querySelector('.current-hint'); if (h) h.remove();
      });
    } catch { }
    const totalEl = modal.querySelector('#pay-total');
    if (totalEl) totalEl.textContent = fmtARS(cartTotal());
    const title = modal.querySelector('#pay-modal-title');
    const { editing } = estadoTicket();
    if (title) title.textContent = editing ? 'Editar pago' : 'Confirmar pago';
    if (confirmBtn) confirmBtn.textContent = editing ? 'Confirmar edición' : 'Confirmar pago';
    // Sin preselección inicialmente
    store.medio_pago = '';
    if (confirmBtn) confirmBtn.disabled = true;
    const card = modal.querySelector('.modal-card');
    if (card) { card.setAttribute('tabindex', '-1'); card.focus(); }
    try {
      const { editing, numero } = estadoTicket();
      const curRaw = String(window.__currentTicketMedio || '').toUpperCase();
      let cur = '';
      if (curRaw.includes('EFECT')) cur = 'EFECTIVO';
      else if (curRaw.includes('DEB') || curRaw.includes('TARJ') || curRaw.includes('CLOVER')) cur = 'DEBITO';
      else if (curRaw.includes('QR') || curRaw.includes('MP') || curRaw.includes('MERCADO')) cur = 'QR';
      else if (curRaw.includes('MIXTO')) cur = 'MIXTO';
      modal.__currentMethod = '';
      if (editing && numero && cur) {
        modal.__currentMethod = cur;
        const btn = modal.querySelector(`.pay-item[data-pay="${cur}"]`);
        if (btn) {
          btn.classList.add('current');
          const hint = document.createElement('span');
          hint.className = 'current-hint';
          hint.textContent = 'Método de pago actual';
          btn.appendChild(hint);
          const items = modal.querySelectorAll('.pay-item');
          items.forEach(b => { b.setAttribute('aria-pressed', 'false'); if ((b.dataset.pay || '') !== cur) { b.classList.remove('current'); const h = b.querySelector('.current-hint'); if (h) h.remove(); } });
          btn.setAttribute('aria-pressed', 'true');
          store.medio_pago = (btn.dataset.pay || '').toLowerCase();
          updateConfirmEnabled();
          if (cur === 'MIXTO') { mostrarPagoMixto(); } else { ocultarPagoMixto(); }
          if (cur === 'EFECTIVO') { mostrarPagoEfectivo(); } else { ocultarPagoEfectivo(); }
          // Prefill mixto si el ticket lo tiene
          if (cur === 'MIXTO') {
            try {
              const mx = window.__currentTicketMixto || null;
              const m1Sel = document.getElementById('mixto-metodo1');
              const m2Sel = document.getElementById('mixto-metodo2');
              const m1Inp = document.getElementById('mixto-monto1');
              const m2Inp = document.getElementById('mixto-monto2');
              const norm = (s) => {
                s = String(s || '').toLowerCase();
                if (s.includes('efect')) return 'efectivo';
                if (s.includes('deb') || s.includes('tarj')) return 'debito';
                if (s.includes('qr') || s.includes('mp') || s.includes('mercado')) return 'qr';
                return s || 'efectivo';
              };
              if (mx) {
                if (m1Sel) m1Sel.value = norm(mx.metodo1);
                if (m2Sel) m2Sel.value = norm(mx.metodo2);
                if (m1Inp) m1Inp.value = String(Number(mx.monto1 || 0) || '');
                if (m2Inp) m2Inp.value = String(Number(mx.monto2 || 0) || '');
                // disparar recalculo visual
                m1Inp?.dispatchEvent(new Event('input'));
                m2Inp?.dispatchEvent(new Event('input'));
              }
            } catch { }
          }
        }
      }
    } catch { }
  }

  function close() {
    if (typeof window.POS_closeModalHard === 'function') window.POS_closeModalHard('pay-modal');
    else if (typeof window.closeModal === 'function') window.closeModal('pay-modal');
    else closeHard(modal);
    window.unlockMainUI?.();
  }
  function cerrarModalPago() {
    if (!modal) return;
    closeHard(modal);
  }


  async function confirmar() {
    try {
      if (submitting) return;
      if (modal && modal.__confirmed === true) return;
      submitting = true;
      try { modal.__confirmed = true; } catch { }
      if (confirmBtn) confirmBtn.disabled = true;
      if (!modal) return;

      // Medio de pago elegido (siempre en minúsculas)
      const medio_raw = (store.medio_pago || getMedio(modal) || '').trim();
      const medio_pago = medio_raw.toLowerCase();

      // Si es pago de cuenta corriente, el ítem ya fue cargado en el carrito
      // con nombre "PAGO DE CLIENTE: (nombre)" y el monto como precio.

      // ¿Estoy editando un ticket existente?
      const editing = (typeof window.POS_isEditing === 'function') ? window.POS_isEditing() : false;

      // Número de ticket: si estoy editando uso POS_getEditingNo, si no, el input
      const numero = editing && typeof window.POS_getEditingNo === 'function'
        ? Number(window.POS_getEditingNo() || 0)
        : Number(document.getElementById('ticket-no')?.value || 0);

      const items = buildItems();

      if (!items.length) throw new Error('El ticket no tiene ítems.');
      if (!medio_pago) throw new Error('Elegí un método de pago.');

      if (medio_pago !== 'mixto') {
        const ofertasArr = Array.isArray(store.ofertas) ? store.ofertas : [];
        if (ofertasArr.length) {
          const byId = new Map();
          for (const o of ofertasArr) {
            if (!o || o.id == null) continue;
            const mediosRaw = Array.isArray(o.medios_pago) ? o.medios_pago : [];
            const mediosNorm = mediosRaw.map(m => String(m || '').trim().toUpperCase()).filter(Boolean);
            byId.set(Number(o.id), { nombre: o.nombre || '', medios: mediosNorm });
          }
          const medioUpper = medio_pago.toUpperCase();
          let restriccion = null;
          for (const it of items) {
            const oid = it.oferta_id != null ? Number(it.oferta_id || 0) : 0;
            if (!oid) continue;
            const info = byId.get(oid);
            if (!info) continue;
            const medios = info.medios || [];
            if (!medios.length) continue;
            if (!medios.includes(medioUpper)) {
              const nombreProd = String(it.nombre || it.codigo || '').trim() || 'este producto';
              const mediosList = medios.slice();
              let mediosTxt = '';
              if (mediosList.length === 1) {
                mediosTxt = mediosList[0];
              } else if (mediosList.length === 2) {
                mediosTxt = mediosList[0] + ' o ' + mediosList[1];
              } else {
                const head = mediosList.slice(0, -1).join(', ');
                const last = mediosList[mediosList.length - 1];
                mediosTxt = head + ' o ' + last;
              }
              restriccion = { producto: nombreProd.toUpperCase(), medios: mediosTxt };
              break;
            }
          }
          if (restriccion) {
            const msg = `EL PRODUCTO ${restriccion.producto} ESTÁ EN OFERTA ÚNICAMENTE EN ${restriccion.medios}`;
            throw new Error(msg);
          }
        }
      }

      // === Variables para la request ===
      let url, method;
      let pagos = undefined;
      let mixto = undefined;

      // === PAGO MIXTO ===
      // OJO: acá comparamos contra 'mixto' en minúsculas porque arriba hicimos .toLowerCase()
      if (medio_pago === 'mixto') {
        const total = cartTotal();
        const m1 = Number(document.getElementById('mixto-monto1')?.value || 0);
        const m2 = Number(document.getElementById('mixto-monto2')?.value || 0);
        const t1 = (document.getElementById('mixto-metodo1')?.value || 'efectivo').toLowerCase();
        const t2 = (document.getElementById('mixto-metodo2')?.value || 'debito').toLowerCase();

        if (t1 === t2) throw new Error('Debes elegir dos métodos distintos.');
        if ((m1 + m2) !== total) throw new Error('Los montos no coinciden con el total.');

        mixto = { metodo1: t1, monto1: m1, metodo2: t2, monto2: m2 };
      }

      // === URL y método según si estoy editando o creando ===
      if (editing) {
        url = `/api/tickets/${encodeURIComponent(numero)}`;
        method = 'PUT';
      } else {
        url = '/api/tickets/confirmar';
        method = 'POST';
      }

      function getOverrideUsername() {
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
          const m = txt.match(/(?:USUARIO|TURNO DE):\s*(.+)/i);
          if (m && m[1]) return String(m[1]).trim();
        } catch { }
        return '';
      }
      const payload = {
        editing,
        numero,
        medio_pago,
        items,
        user_override_username: getOverrideUsername()
      };
      if (mixto) {
        payload.mixto = mixto;
        payload.pagos = [
          { metodo: String(mixto.metodo1 || '').toLowerCase(), monto: Number(mixto.monto1 || 0) },
          { metodo: String(mixto.metodo2 || '').toLowerCase(), monto: Number(mixto.monto2 || 0) }
        ].filter(p => p.metodo && p.monto > 0);
      }
      const body = JSON.stringify(payload);

      const headers = { 'Content-Type': 'application/json' };
      if (method === 'PUT') { headers['X-Editing'] = '1'; }
      try {
        const gateActive = (typeof window.adminGateIsActive === 'function') ? window.adminGateIsActive() : false;
        if (gateActive) headers['X-Admin-Gate'] = '1';
      } catch { }
      const res = await fetch(url, { method, headers, credentials: 'include', body });

      const data = await res.json();
      if (!res.ok || !data.ok) {
        console.error('[pay] confirmar error:', data);
        throw new Error(data?.error || 'Error en la confirmación.');
      }

      console.log('[pay] Ticket confirmado correctamente:', data);

      // === Avisar al resto de la app que se confirmó el ticket ===
      try {
        const confirmedItems = Array.isArray(data?.items) ? data.items : (Array.isArray(items) ? items : []);
        const vSum = confirmedItems.reduce((acc, it) => {
          const code = String(it?.codigo || it?.producto_codigo || '').toUpperCase();
          const p = Number(it?.precio || it?.precio_unitario || 0);
          const q = Number(it?.qty || it?.cantidad || 1);
          if (code === 'VIRTUAL') acc += p * q;
          return acc;
        }, 0);
        const vBase = confirmedItems.reduce((acc, it) => {
          const code = String(it?.codigo || it?.producto_codigo || '').toUpperCase();
          const base = Number(it?.virtual_base || 0);
          const q = Number(it?.qty || it?.cantidad || 1);
          if (code === 'VIRTUAL') acc += base * q;
          return acc;
        }, 0);
        const vRec = confirmedItems.reduce((acc, it) => {
          const code = String(it?.codigo || it?.producto_codigo || '').toUpperCase();
          const rec = Number(it?.virtual_surcharge || 0);
          const q = Number(it?.qty || it?.cantidad || 1);
          if (code === 'VIRTUAL') acc += rec * q;
          return acc;
        }, 0);
        document.dispatchEvent(new CustomEvent('ticket:confirmado', {
          detail: {
            editing,
            numero: data.numero || numero,
            medio_pago: data.metodo_pago || medio_pago,
            items: confirmedItems,
            virtual_total: vSum,
            virtual_base_total: vBase,
            virtual_surcharge_total: vRec
          }
        }));
      } catch (e) {
        console.warn('No se pudo emitir ticket:confirmado', e);
      }
      try {
        window.__currentTicketMedio = String(data.metodo_pago || medio_pago || '').toUpperCase();
        if (medio_pago === 'mixto' && mixto) {
          window.__currentTicketMixto = { ...mixto };
        } else {
          window.__currentTicketMixto = null;
        }
      } catch { }
      // === Cerrar modal de pago (por las dudas que quede abierto) ===
      ocultarPagoMixto();
      if (typeof closePayModal === 'function') {
        closePayModal();
      } else if (typeof cerrarModalPago === 'function') {
        cerrarModalPago();
      } else {
        document.getElementById('pay-modal')?.classList.add('hidden');
      }

      // === Toast de confirmación ===
      const metodoToast = medioDisplayName(data.metodo_pago || medio_pago || '');
      const numToast = data.numero || numero || '?';
      const totalVenta = cartTotal();
      showToast(
        `✅ Venta #${numToast} confirmada (${metodoToast}) - Total: ${fmtARS(totalVenta)}`,
        { variant: 'success', timeout: 5000 }
      );

    } catch (err) {
      console.error('[pay] confirmar:', err);
      try {
        const msg = String(err?.message || '');
        const esTurnoCerrado = /NO_HAY_TURNO_ABIERTO|No hay turno abierto/i.test(msg);
        const esUnauth = /UNAUTH|unauth|NO_AUTH|NO_LOGIN|Unauthorized|No autorizado|401/i.test(msg);
        if (esTurnoCerrado || esUnauth) {
          try {
            const pass = window.prompt('Contraseña administrador');
            if (pass) {
              const ok = await fetch('/api/auth/admin-gate', { method: 'POST', credentials: 'include', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ pass }) });
              if (ok.ok) {
                try { window.__adminGateActive = true; } catch { }
                try { submitting = false; } catch { }
                try { if (modal) modal.__confirmed = false; } catch { }
                await confirmar();
                return;
              }
            }
          } catch { }
        }
      } catch { }
      alert(err.message || 'Error al confirmar el pago.');
    } finally {
      submitting = false;
      try { if (modal) modal.__confirmed = false; } catch { }
      if (confirmBtn) confirmBtn.disabled = false;
    }
  }




  confirmBtn?.addEventListener('click', () => {
    const medioSel = (store.medio_pago || getMedio(modal) || '').trim();
    if (!medioSel) return;
    if (!requireValidCash()) return;
    confirmar();
  });
  btnClose?.addEventListener('click', (e) => { e.preventDefault(); close(); });
  modal.addEventListener('keydown', (e) => { if (e.key === 'Enter' && document.activeElement === confirmBtn) { e.preventDefault(); e.stopImmediatePropagation(); const medioSR = (store.medio_pago || getMedio(modal) || '').trim(); if (!medioSR) return; if (!requireValidCash()) return; confirmar(); } }, true);

  return { open, close, confirmar };
}
