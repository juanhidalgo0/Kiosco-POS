// ==========================
// /public/js/ui/tickets.js
// Lista de tickets

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
const fmt = (n) => Number(n || 0).toLocaleString('es-AR', { minimumFractionDigits: 0, maximumFractionDigits: 0 });

let ticketsCache = [];
let ticketsVisibleCount = 0;
let ticketsLoading = false;
let ticketsNextCursor = null;
let ticketsReachedEnd = false;
let ticketsPrefetching = false;
const TICKETS_PAGE_SIZE = 30;
const TICKETS_SERVER_BATCH_SIZE = 100;
let ticketsSearchIndex = null;
let ticketsSearchIndexLoading = null;

// ---------- Fetch helpers ----------

async function fetchJSON(url) {
  try {
    const bust = String(Date.now());
    const u = url + (url.includes('?') ? `&_ts=${bust}` : `?_ts=${bust}`);
    const h = { 'Cache-Control': 'no-cache', 'Pragma': 'no-cache' };
    try { if (typeof window.adminGateIsActive === 'function' ? window.adminGateIsActive() : !!window.__adminGateActive) h['X-Admin-Gate'] = '1'; } catch { }
    const r = await fetch(u, { credentials: 'include', cache: 'no-store', headers: h });
    if (!r.ok) throw new Error(await r.text().catch(() => r.statusText));
    return r.json();
  } catch (e) {
    try {
      const h = { 'Cache-Control': 'no-cache', 'Pragma': 'no-cache' };
      const r0 = await fetch(url, { credentials: 'include', cache: 'no-store', headers: h });
      if (r0.status === 401) {
        try {
          const pass = window.prompt('Contraseña administrador');
          if (!pass) throw new Error('UNAUTH');
          const ok = await fetch('/api/auth/admin-gate', { method: 'POST', credentials: 'include', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ pass }) });
          if (!ok.ok) throw new Error('UNAUTH');
          try { window.__adminGateActive = true; } catch { }
        } catch { }
        const h2 = { 'Cache-Control': 'no-cache', 'Pragma': 'no-cache', 'X-Admin-Gate': '1' };
        const r2 = await fetch(url, { credentials: 'include', cache: 'no-store', headers: h2 });
        if (!r2.ok) throw new Error(await r2.text().catch(() => r2.statusText));
        return r2.json();
      }
      if (!r0.ok) throw new Error(await r0.text().catch(() => r0.statusText));
      return r0.json();
    } catch (err) {
      throw err;
    }
  }
}
async function fetchTicketByNumber(num) {
  try { return await fetchJSON(`/api/tickets/${num}`); } catch { return null; }
}

async function ensureTicketsSearchIndex() {
  if (Array.isArray(ticketsSearchIndex)) return ticketsSearchIndex;
  if (ticketsSearchIndexLoading) return ticketsSearchIndexLoading;
  ticketsSearchIndexLoading = (async () => {
    let arr = [];
    try {
      const data = await fetchJSON('/api/tickets?limit=all');
      if (data && Array.isArray(data.tickets)) arr = data.tickets;
    } catch { }
    ticketsSearchIndex = arr;
    return arr;
  })();
  return ticketsSearchIndexLoading;
}

// ---------- Medio de pago (API o cache) ----------
function mediosRead() {
  try { return JSON.parse(localStorage.getItem('pos_medios_v1') || '{}'); }
  catch { return {}; }
}
function mediosWrite(map) {
  try { localStorage.setItem('pos_medios_v1', JSON.stringify(map || {})); } catch { }
}
function medioFromCache(num) {
  const map = (window.POS_medios ||= mediosRead());
  const val = map[String(num)];
  return val ? String(val).toUpperCase() : '';
}
function medioFrom(tk) {
  const api = (tk?.metodo_pago || tk?.medio_pago || tk?.medio || tk?.metodo || '').toString().trim();
  const raw = api ? api.toUpperCase() : medioFromCache(tk?.numero);
  return medioDisplayName(raw);
}

/** Map internal payment method names to user-facing display names */
function medioDisplayName(raw) {
  const s = String(raw || '').trim().toUpperCase();
  if (s === 'QR') return 'MERCADOPAGO';
  if (s === 'DEBITO') return 'CLOVER';
  return s;
}

document.addEventListener('ticket:confirmado', (ev) => {
  const { numero, medio_pago } = ev.detail || {};
  if (!numero || !medio_pago) return;

  try { localStorage.removeItem('pos_cleared_tickets'); } catch { }

  const map = (window.POS_medios ||= mediosRead());
  map[String(numero)] = String(medio_pago).toUpperCase();
  mediosWrite(map);

  const row = $(`#tickets-tbody tr[data-num="${numero}"]`);
  if (row) {
    const cell = $('.pago-cell', row);
    if (cell) cell.textContent = medioDisplayName(medio_pago);
  }
});

// ---------- Render helpers ----------
function resumenItems(items, maxItems = 3, maxChars = 60) {
  if (!Array.isArray(items) || !items.length) return '—';
  const parts = [];
  for (let i = 0; i < items.length && parts.length < maxItems; i++) {
    const it = items[i] || {};
    const name = (it.nombre || it.producto?.nombre || it.producto_nombre || '').toString().trim();
    if (!name) continue;
    parts.push(name);
  }
  let s = parts.join(' · ');
  if (s.length > maxChars) s = s.slice(0, maxChars - 1) + '…';
  return s || '—';
}
function ventaCellText(t) {
  let s = resumenItems(t.items || []);
  if (s === '—') {
    const alt = (t.venta_text || t.resumen || t.descripcion || t.items_text || '').toString().trim();
    if (alt) {
      const maxChars = 60;
      s = alt.length > maxChars ? (alt.slice(0, maxChars - 1) + '…') : alt;
    }
  }
  return s;
}
const ventaCellHTML = (t) => {
  try {
    const txt = ventaCellText(t);
    const up = String(txt || '').toUpperCase();
    const hasCC = up.includes('PAGO DE CLIENTE') || (Array.isArray(t.items) && t.items.some(it => String(it.codigo || '').toUpperCase() === 'CCPAY'));
    if (hasCC) {
      return `<span style="color:#d0b200;font-weight:800">${txt || 'PAGO DE CLIENTE'}</span>`;
    }
    return txt;
  } catch { return ventaCellText(t); }
};

async function fetchLatestNumero() {
  try {
    const info = await fetchJSON('/api/tickets/ultimo');
    const n = Number(info?.ultimo || 0) || 0;
    if (n > 0) return n;
  } catch { }

  let probe = Number($('#ticket-no')?.value || 0);
  if (!probe) probe = 1;

  let step = 32, maxOk = 0;
  while (true) {
    let tk = null;
    try { tk = await fetchTicketByNumber(probe); } catch { }
    if (tk && tk.numero) {
      maxOk = probe;
      probe += step;
    } else {
      if (step === 1) break;
      probe = Math.max(maxOk + 1, probe - Math.floor(step / 2));
      step = Math.max(1, Math.floor(step / 2));
    }
  }
  return maxOk || 0;
}

async function buildTicketsFallback(limit) {
  const want = Math.max(1, Number(limit || 30));
  const latest = await fetchLatestNumero();
  if (!latest) return [];
  const out = [];
  let n = latest;
  while (n > 0 && out.length < want) {
    let tk = null;
    try { tk = await fetchTicketByNumber(n); } catch { }
    if (tk && typeof tk.numero !== 'undefined') { out.push(tk); }
    n--;
  }
  out.sort((a, b) => Number(b.numero) - Number(a.numero));
  return out;
}

export function openTicketsModal(limit = 0) {
  const m = $('#tickets-modal');
  if (!m) return;

  // Usar backdrop LOCAL (matching diarios.js pattern)
  let backdrop = m.querySelector('.modal-backdrop');
  if (!backdrop) {
    backdrop = document.createElement('div');
    backdrop.className = 'modal-backdrop';
    // Insert as first child to be behind the card
    m.insertBefore(backdrop, m.firstChild);
  }

  try { window.__suppressLoginOverlay = true; } catch { }
  try { window.toggleLoginOverlay?.(false); } catch { }

  m.classList.remove('hidden');
  m.classList.add('show');
  m.style.display = 'flex';
  m.style.zIndex = '2147483647';
  document.body.classList.add('modal-open');

  m.removeAttribute('aria-hidden');

  // Mostrar backdrop (CSS handles style, just ensure block display)
  backdrop.style.display = 'block';
  backdrop.style.pointerEvents = 'auto';

  // Close on backdrop click (simple handler)
  backdrop.onclick = (e) => {
    e.stopPropagation();
    closeTicketsModal();
  };

  // ALSO Close when clicking the flex container background (empty space)
  m.onclick = (e) => {
    if (e.target === m) {
      closeTicketsModal();
    }
  };

  try {
    const card = m.querySelector('.modal-card');
    if (card) card.style.zIndex = '2147483647';
  } catch { }

  try {
    document.getElementById('suggestions')?.classList.add('hidden');
    document.querySelectorAll('.sugg-backdrop, .pos-pay-backdrop').forEach(el => el.remove());
  } catch { }

  try {
    renderTicketsList(limit).catch(() => { });
  } catch { }

  m.querySelectorAll('[data-close="tickets-modal"]').forEach(b => {
    if (!b.dataset.bound) {
      b.dataset.bound = '1';
      b.addEventListener('click', closeTicketsModal, { capture: true });
    }
  });

  // ESC para cerrar
  if (!m.dataset.escBound) {
    m.dataset.escBound = '1';
    m._escHandler = (ev) => { if (ev.key === 'Escape') { ev.preventDefault(); closeTicketsModal(); } };
    document.addEventListener('keydown', m._escHandler, { capture: true });
  }
}

function closeTicketsModal() {
  const m = $('#tickets-modal');
  if (!m) return;
  m.classList.add('hidden');
  m.classList.remove('show');
  m.style.display = 'none';
  m.setAttribute('aria-hidden', 'true');

  // Hide local backdrop
  try {
    const backdrop = m.querySelector('.modal-backdrop');
    if (backdrop) { backdrop.style.display = 'none'; backdrop.style.pointerEvents = 'none'; }
  } catch { }

  // Clean body classes
  try { document.body.classList.remove('modal-open'); document.documentElement.classList.remove('modal-open'); } catch { }
  try { window.__suppressLoginOverlay = false; } catch { }
  try {
    if (m._escHandler) { document.removeEventListener('keydown', m._escHandler, { capture: true }); m._escHandler = null; }
    m.dataset.escBound = '';
  } catch { }
}

async function renderTicketsList(limit) {
  const wrap = $('#tickets-list');
  if (!wrap) return;

  wrap.innerHTML = `
    <table class="tickets-table">
      <thead>
        <tr>
          <th>N°</th>
          <th>Fecha</th>
          <th style="width:90px">Usuario</th>
          <th style="width:90px">Pago</th>
          <th>Venta</th>
          <th style="text-align:right">Total</th>
        </tr>
      </thead>
      <tbody id="tickets-tbody"></tbody>
    </table>`;

  const tbody = $('#tickets-tbody', wrap);
  const numsExist = new Set();

  ticketsCache = [];
  ticketsVisibleCount = 0;
  ticketsLoading = false;
  ticketsReachedEnd = false;
  ticketsNextCursor = null;
  numsExist.clear();

  // ---------- Global state local to renderTicketsList ----------
  let ticketsFilterFrom = null;
  let ticketsFilterTo = null;

  (window.POS_medios ||= mediosRead());

  async function loadMoreTickets() {
    if (ticketsLoading || ticketsReachedEnd) return;
    ticketsLoading = true;
    try {
      const qNum = ($('#tickets-search')?.value || '').trim();
      const qProd = ($('#tickets-search-product')?.value || '').trim();

      let url = `/api/tickets?limit=${TICKETS_SERVER_BATCH_SIZE}`;
      if (ticketsNextCursor) url += `&cursor=${ticketsNextCursor}`;
      if (qNum || qProd) {
        // If we have text search, the server handles 'q'
        url += `&q=${encodeURIComponent(qNum || qProd)}`;
      }
      if (ticketsFilterFrom) url += `&from=${encodeURIComponent(ticketsFilterFrom)}`;
      if (ticketsFilterTo) url += `&to=${encodeURIComponent(ticketsFilterTo)}`;

      const data = await fetchJSON(url);
      const arr = Array.isArray(data.tickets) ? data.tickets : [];

      if (arr.length) {
        const filtered = arr.filter(t => {
          const n = Number(t.numero || 0);
          if (!n) return false;
          if (numsExist.has(n)) return false;
          numsExist.add(n);
          return true;
        });
        ticketsCache.push(...filtered);
      }

      ticketsNextCursor = data.nextCursor;
      if (!arr.length || !ticketsNextCursor) {
        ticketsReachedEnd = true;
      }
    } catch (err) {
      console.error('[tickets] error loading:', err);
    } finally {
      ticketsLoading = false;
    }
  }

  async function renderNextPage() {
    if ((!Array.isArray(ticketsCache) || !ticketsCache.length) && !ticketsReachedEnd) {
      await loadMoreTickets();
    }
    if (!Array.isArray(ticketsCache) || !ticketsCache.length) {
      if (ticketsReachedEnd && ticketsVisibleCount === 0) {
        tbody.innerHTML = `<tr><td colspan="6" style="padding:12px; text-align:center; opacity:0.6;">No se encontraron tickets.</td></tr>`;
      }
      return;
    }

    if (ticketsVisibleCount >= ticketsCache.length) {
      if (ticketsReachedEnd) return;
      await loadMoreTickets();
      if (ticketsVisibleCount >= ticketsCache.length) return;
    }

    const start = ticketsVisibleCount;
    const end = Math.min(ticketsVisibleCount + TICKETS_PAGE_SIZE, ticketsCache.length);
    const slice = ticketsCache.slice(start, end);

    const html = slice.map(t => {
      const pago = medioFrom(t) || '—';
      const total = (t.total ?? t.monto ?? 0);
      const tId = (t.turno_id ?? t.turnoId ?? '');
      return `
      <tr class="row-ticket" data-num="${t.numero}" data-turno-id="${tId}" tabindex="0" title="Abrir ticket">
        <td class="t-id">#${t.numero}</td>
        <td style="white-space:nowrap">${t.fecha_local || t.fecha || ''}</td>
        <td class="user-cell" style="max-width:90px; white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">${t.user ?? '—'}</td>
        <td class="pago-cell" style="max-width:90px; white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">${pago}</td>
        <td class="venta-cell">${ventaCellHTML(t)}</td>
        <td class="total-cell" style="text-align:right">$ ${fmt(total)}</td>
      </tr>`;
    }).join('');

    if (ticketsVisibleCount === 0) {
      tbody.innerHTML = html;
    } else {
      tbody.insertAdjacentHTML('beforeend', html);
    }
    ticketsVisibleCount = end;
  }

  (window.POS_medios ||= mediosRead());

  renderNextPage();

  wrap.onscroll = () => {
    try {
      const nearBottom = (wrap.scrollTop + wrap.clientHeight) >= (wrap.scrollHeight - 48);
      if (!nearBottom) return;
      renderNextPage();
    } catch { }
  };

  // ---------- Handlers para Abrir Tickets ----------
  tbody.addEventListener('click', async (ev) => {
    const tr = ev.target.closest('tr[data-num]');
    if (!tr) return;

    const numero = Number(tr.getAttribute('data-num') || 0);
    if (!numero) return;

    try {
      try { closeTicketsModal(); } catch { }
      try { window.unfreezeUI?.(); } catch { }

      // Si no está el POS cargado o estamos en turnos.html, redirigir
      if (typeof window.POS_startEdit !== 'function' || typeof window.loadTicketIntoCart !== 'function') {
        try { sessionStorage.setItem('pos_open_ticket', String(numero)); } catch { }
        location.href = `/?ticket=${encodeURIComponent(numero)}`;
        return;
      }

      // Obtener el ticket completo
      let tk = await fetchTicketByNumber(numero);
      if (!tk || !Array.isArray(tk.items)) return;

      if (typeof window.POS_startEdit === 'function') window.POS_startEdit(tk.numero);
      if (typeof loadTicketIntoCart === 'function') loadTicketIntoCart(tk);

      if (typeof refreshConfirmButtonLabel === 'function') refreshConfirmButtonLabel();
      if (typeof refreshFooterEditBadge === 'function') refreshFooterEditBadge();

      const searchInput = document.querySelector('#search,#product-search,#search-input,#buscar');
      if (searchInput) searchInput.focus();

      const modal = document.getElementById('tickets-modal');
      if (modal) {
        modal.classList.add('hidden');
        modal.style.display = 'none';
      }
    } catch (e) {
      console.error('Error al abrir ticket:', e);
    }
  });

  tbody.addEventListener('keydown', async (ev) => {
    if (ev.key === 'Enter') {
      const tr = ev.target.closest('tr[data-num]');
      if (tr) tr.click();
    }
  });

  // ---------- Handlers de búsqueda ----------
  const searchByNumber = $('#tickets-search');
  const searchByProduct = $('#tickets-search-product');

  let searchDebounce = null;
  const applyFilters = () => {
    clearTimeout(searchDebounce);
    searchDebounce = setTimeout(() => {
      ticketsCache = [];
      ticketsVisibleCount = 0;
      ticketsReachedEnd = false;
      ticketsNextCursor = null;
      numsExist.clear();
      tbody.innerHTML = `<tr><td colspan="6" style="padding:12px; text-align:center;">Buscando…</td></tr>`;
      renderNextPage();
    }, 400);
  };

  if (searchByNumber) searchByNumber.oninput = applyFilters;
  if (searchByProduct) searchByProduct.oninput = applyFilters;

  // ---------- Date Filter Modal ----------
  const dateFilterBtn = $('#tickets-date-filter');
  const filterModal = $('#tickets-filter-modal');

  if (dateFilterBtn && filterModal) {
    dateFilterBtn.onclick = () => {
      $('#tickets-from-date').value = ticketsFilterFrom ? ticketsFilterFrom.split(' ')[0] : new Date().toISOString().split('T')[0];
      $('#tickets-to-date').value = ticketsFilterTo ? ticketsFilterTo.split(' ')[0] : new Date().toISOString().split('T')[0];
      filterModal.classList.remove('hidden');
      filterModal.classList.add('show');
      filterModal.style.display = 'flex';
    };
  }

  $All('[data-close="tickets-filter-modal"]').forEach(b => {
    b.onclick = () => {
      filterModal.classList.add('hidden');
      filterModal.classList.remove('show');
      filterModal.style.display = 'none';
    };
  });

  const btnApply = $('#tickets-filter-apply');
  const btnClear = $('#tickets-filter-clear');

  if (btnApply) {
    btnApply.onclick = () => {
      const fD = $('#tickets-from-date').value;
      const fT = $('#tickets-from-time').value;
      const tD = $('#tickets-to-date').value;
      const tT = $('#tickets-to-time').value;

      if (fD) ticketsFilterFrom = `${fD} ${fT}:00`;
      else ticketsFilterFrom = null;

      if (tD) ticketsFilterTo = `${tD} ${tT}:59`;
      else ticketsFilterTo = null;

      if (ticketsFilterFrom || ticketsFilterTo) {
        dateFilterBtn.classList.add('active');
        dateFilterBtn.style.color = 'var(--primary)';
      } else {
        dateFilterBtn.classList.remove('active');
        dateFilterBtn.style.color = '';
      }

      filterModal.classList.add('hidden');
      filterModal.style.display = 'none';
      applyFilters();
    };
  }

  if (btnClear) {
    btnClear.onclick = () => {
      ticketsFilterFrom = null;
      ticketsFilterTo = null;
      $('#tickets-from-date').value = '';
      $('#tickets-to-date').value = '';
      dateFilterBtn.classList.remove('active');
      dateFilterBtn.style.color = '';
      filterModal.classList.add('hidden');
      filterModal.style.display = 'none';
      applyFilters();
    };
  }

  // --------------------------------------------------------------------------
  function $All(s) { return Array.from(document.querySelectorAll(s)); }


}



// ---------- Bootstrap ----------
export function initTickets() {
  const btn = document.getElementById('open-tickets-list');
  if (!btn) { console.warn('[tickets] falta #open-tickets-list'); return; }
  if (!btn.dataset._ticketsBound) {
    btn.dataset._ticketsBound = '1';
    btn.addEventListener('click', (e) => { e.preventDefault(); openTicketsModal(0); }, { capture: true });
  }
  (window.POS_medios ||= mediosRead());
  console.log('[tickets] listo.');
  try {
    if (!window.__ticketsWarmupDone) {
      window.__ticketsWarmupDone = true;
      renderTicketsList(0).catch(() => { });
    }
  } catch { }
  try {
    window.addEventListener('storage', (e) => {
      if (e && e.key === 'pos_cleared_tickets') {
        try {
          const tbody = document.getElementById('tickets-tbody');
          if (tbody) tbody.innerHTML = `<tr><td colspan="6" style="padding:12px">No hay tickets para mostrar</td></tr>`;
          const modal = document.getElementById('tickets-modal');
          if (modal) { modal.classList.add('hidden'); modal.classList.remove('show'); modal.style.display = 'none'; modal.setAttribute('aria-hidden', 'true'); }
        } catch { }
      }
    });
  } catch { }
}
