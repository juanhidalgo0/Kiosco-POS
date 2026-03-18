(function () {
  console.log('shifts.js v1');

  const $ = s => document.querySelector(s);
  const $$ = s => Array.from(document.querySelectorAll(s));
  let CACHE_TICKETS = null;
  let ALL_TURNOS_ROWS = [];
  let __TURNOS_PAGE = 0;
  let __TURNOS_CHUNK = 60;
  let __TURNOS_ROWS_REF = [];
  let __TURNOS_LOADING = false;
  let __TURNOS_WIN_BOUND = false;

  window.addEventListener('storage', (e) => {
    try {
      if (e && e.key === 'pos_cleared_tickets') {
        CACHE_TICKETS = [];
        const tbody = document.getElementById('tickets-tbody');
        if (tbody) tbody.innerHTML = `<tr><td colspan="6" style="padding:12px" class="muted">Sin tickets</td></tr>`;
        const modal = document.getElementById('tickets-modal');
        if (modal) { modal.classList.add('hidden'); modal.style.display = 'none'; modal.setAttribute('aria-hidden', 'true'); }
      }
    } catch { }
  });

  async function httpJSON(url) {
    const ts = String(Date.now());
    const u = url + (url.includes('?') ? `&_ts=${ts}` : `?_ts=${ts}`);
    const r = await fetch(u, { credentials: 'include', cache: 'no-store', headers: { 'Cache-Control': 'no-cache', 'Pragma': 'no-cache' } });
    if (!r.ok) throw new Error(await r.text().catch(() => r.statusText));
    return r.json();
  }

  function fmt(n) { return Number(n || 0).toLocaleString('es-AR', { minimumFractionDigits: 0, maximumFractionDigits: 0 }); }
  function dayName(d) { try { return ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'][new Date(d).getDay()]; } catch { return '—'; } }
  function timeOnly(d) { try { const dt = new Date(d); return String(dt).includes('Invalid') ? '—' : dt.toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit' }); } catch { return '—'; } }
  function dateOnly(d) { try { const dt = new Date(d); return String(dt).includes('Invalid') ? '—' : dt.toLocaleDateString('es-AR'); } catch { return '—'; } }

  async function loadTurnos() {
    const tbody = $('#turnos-tbody');
    try {
      let rows = null;
      try { rows = await httpJSON('/api/admin/turnos'); } catch { }
      if (!rows || !rows.length) {
        try { rows = await httpJSON('/api/admin/turnos?completados=1'); } catch { }
      }
      if (!rows || !rows.length) {
        // Fallback completo: agrupar tickets por turno
        const tickets = await fetchTicketsAll();
        const groups = groupTicketsByTurno(tickets);
        rows = groups.map(g => ({
          id: g.turno_id,
          inicio_local: g.inicio,
          fin_local: g.fin,
          user: g.user,
          tickets: g.count,
          total: g.total
        })).sort((a, b) => Number(b.id) - Number(a.id));
      }
      ALL_TURNOS_ROWS = rows || [];
      applyTurnoFilter();
    } catch (e) {
      if (tbody) tbody.innerHTML = `<tr><td colspan="8" style="padding:12px;color:#ff6b6b">${e.message || 'Error'}</td></tr>`;
    }
  }

  async function fetchTicketsAll() {
    try {
      const ts = Number(localStorage.getItem('pos_last_clear_ts') || 0);
      if (ts && (Date.now() - ts) < 120000) {
        CACHE_TICKETS = [];
        return [];
      }
    } catch { }
    if (Array.isArray(CACHE_TICKETS)) return CACHE_TICKETS;
    try {
      const res = await httpJSON('/api/tickets');
      const arr = Array.isArray(res) ? res : (Array.isArray(res?.tickets) ? res.tickets : []);
      CACHE_TICKETS = arr;
      return CACHE_TICKETS;
    } catch { return []; }
  }

  function groupTicketsByTurno(tickets) {
    const map = new Map();
    for (const t of tickets || []) {
      const tid = Number(t.turno_id || t.turnoId || 0) || 0;
      if (!tid) continue;
      const g = map.get(tid) || { turno_id: tid, inicio: null, fin: null, user: t.user || '—', count: 0, total: 0 };
      const d = new Date(t.fecha || t.fecha_local || Date.now());
      const iso = d.toISOString();
      if (!g.inicio || iso < g.inicio) g.inicio = iso;
      if (!g.fin || iso > g.fin) g.fin = iso;
      g.count += 1;
      g.total += Number(t.total || t.monto || 0) || 0;
      map.set(tid, g);
    }
    return Array.from(map.values());
  }

  function turnoRowHTML(t) {
    return `
    <tr data-id="${t.id}" data-user="${t.user || ''}">
      <td>${dayName(t.fin_local || t.inicio_local)}</td>
      <td>${dateOnly(t.inicio_local)}</td>
      <td>${timeOnly(t.inicio_local)}</td>
      <td>${timeOnly(t.fin_local)}</td>
      <td>${t.user || '—'}</td>
      <td>${t.tickets || 0}</td>
      <td>$ ${fmt(t.total || 0)}</td>
      <td class="actions-col">
        <div class="row-actions">
          <button type="button" class="btn" data-tk="${t.id}" title="Ver tickets">Tickets</button>
          <button type="button" class="btn btn-ghost" data-det="${t.id}" title="Ver detalle">Detalle</button>
        </div>
      </td>
    </tr>`;
  }

  function renderTurnos(rows) {
    const tbody = $('#turnos-tbody'); if (!tbody) return;
    if (!rows.length) { tbody.innerHTML = `<tr><td colspan="8" style="padding:12px">No hay turnos cerrados</td></tr>`; return; }
    __TURNOS_ROWS_REF = rows.slice();
    __TURNOS_PAGE = 0;
    tbody.innerHTML = '';
    appendTurnosChunk();
    const container = tbody.closest('.table-container') || document.querySelector('.table-container');
    if (container && !container.dataset.turnosBound) {
      container.dataset.turnosBound = '1';
      container.addEventListener('scroll', () => {
        if (__TURNOS_LOADING) return;
        const dist = container.scrollTop + container.clientHeight;
        if (dist >= container.scrollHeight - 24) appendTurnosChunk();
      });
    }
    if (!__TURNOS_WIN_BOUND) {
      __TURNOS_WIN_BOUND = true;
      window.addEventListener('scroll', () => {
        if (__TURNOS_LOADING) return;
        const dist = window.scrollY + window.innerHeight;
        const max = Math.max(document.documentElement.scrollHeight, document.body.scrollHeight);
        if (dist >= max - 24) appendTurnosChunk();
      });
    }
    if (!tbody.dataset.bound) {
      tbody.dataset.bound = '1';
      tbody.addEventListener('click', async (e) => {
        const det = e.target.closest('[data-det]');
        if (det) {
          const tr = det.closest('tr[data-id]');
          const id = Number(det.dataset.det);
          const user = tr?.dataset.user || '';
          await openCierreModalForTurno(id, user);
          return;
        }
        const tk = e.target.closest('[data-tk]');
        if (tk) {
          const tr = tk.closest('tr[data-id]');
          const id = tk?.dataset.tk;
          const user = tr?.dataset.user || '';
          if (!id) return;
          await openTicketsForTurno(Number(id), user);
        }
      }, { capture: true });
    }
  }

  function appendTurnosChunk() {
    const tbody = $('#turnos-tbody'); if (!tbody) return;
    const start = __TURNOS_PAGE * __TURNOS_CHUNK;
    if (start >= __TURNOS_ROWS_REF.length) return;
    __TURNOS_LOADING = true;
    const end = Math.min(start + __TURNOS_CHUNK, __TURNOS_ROWS_REF.length);
    for (let i = start; i < end; i++) {
      const t = __TURNOS_ROWS_REF[i];
      tbody.insertAdjacentHTML('beforeend', turnoRowHTML(t));
    }
    __TURNOS_PAGE += 1;
    __TURNOS_LOADING = false;
  }

  function applyTurnoFilter() {
    const dayVal = $('#shift-date')?.value || '';
    if (!dayVal) { renderTurnos(ALL_TURNOS_ROWS); return; }
    const from = new Date(`${dayVal}T00:00:00`);
    const to = new Date(`${dayVal}T23:59:59`);
    const rows = (ALL_TURNOS_ROWS || []).filter(t => {
      const start = new Date(t.inicio_local || t.fin_local || Date.now());
      const time = start.getTime();
      return (time >= from.getTime() && time <= to.getTime());
    });
    renderTurnos(rows);
  }

  // Exponer APIs necesarias al admin
  window.loadTurnos = loadTurnos;
  window.applyTurnoFilter = applyTurnoFilter;
  window.renderTurnos = renderTurnos;
  window.initDatePicker = initDatePicker;
  Object.defineProperty(window, 'ALL_TURNOS_ROWS', { get() { return ALL_TURNOS_ROWS; } });


  async function loadDetalle(id) {
    try {
      let d = null;
      try { d = await httpJSON(`/api/admin/turnos/${id}/detalle`); } catch { }
      if (!d) {
        // Fallback: construir medios desde tickets
        const tickets = await fetchTicketsAll();
        const medios = { efectivo: { cant: 0, suma: 0 }, debito: { cant: 0, suma: 0 }, qr: { cant: 0, suma: 0 } };
        let total = 0;
        for (const t of tickets) {
          if (Number(t.turno_id || t.turnoId || 0) !== Number(id)) continue;
          const m = String(t.metodo || t.metodo_pago || t.medio_pago || t.medio || '').toLowerCase();
          if (m === 'mixto') continue;
          let bucket = '';
          if (m.includes('efect')) bucket = 'efectivo';
          else if (m.includes('deb') || m.includes('tarj')) bucket = 'debito';
          else if (m.includes('qr') || m.includes('mp') || m.includes('mercado')) bucket = 'qr';
          if (bucket) { medios[bucket].cant += 1; }
          const monto = Number(t.total || t.monto || 0) || 0;
          if (bucket) { medios[bucket].suma += monto; }
          total += monto;
        }
        d = { medios, total };
      }
      const box = $('#turno-detalle');
      box.innerHTML = `
      <div style="display:grid;grid-template-columns:repeat(4,1fr);gap:10px;">
        <div class="pill"><b>Efectivo</b><br>${d.medios.efectivo.cant} ops • $${fmt(d.medios.efectivo.suma)}</div>
        <div class="pill"><b>Clover</b><br>${d.medios.debito.cant} ops • $${fmt(d.medios.debito.suma)}</div>
        <div class="pill"><b>MercadoPago</b><br>${d.medios.qr.cant} ops • $${fmt(d.medios.qr.suma)}</div>
        <div class="pill"><b>Otros</b><br>${d.medios.otros.cant} ops • $${fmt(d.medios.otros.suma)}</div>
      </div>
      <div style="margin-top:10px;font-weight:700">Total del turno: $${fmt(d.total || 0)}</div>
    `;
    } catch (e) { $('#turno-detalle').innerHTML = `<div class="muted">Error cargando detalle</div>`; }
  }

  let CURRENT_TURNO_USER = '';
  async function openTicketsForTurno(id, userFromRow) {
    try {
      const modal = $('#tickets-modal'); modal.classList.remove('hidden'); modal.classList.add('show'); modal.style.display = 'flex';
      const backdrop = modal.querySelector('.modal-backdrop');
      backdrop.onclick = () => { modal.classList.add('hidden'); modal.style.display = 'none'; };
      const closeBtn = modal.querySelector('[data-close="tickets-modal"]');
      if (closeBtn) closeBtn.onclick = () => { modal.classList.add('hidden'); modal.style.display = 'none'; };
      CURRENT_TURNO_USER = userFromRow || CURRENT_TURNO_USER || '';
      // botón Ver Detalle ahora está en acciones de la lista de turnos
      let data = null;
      try { data = await httpJSON(`/api/admin/turnos/${id}/tickets`); } catch { }
      if (!data) {
        const tickets = await fetchTicketsAll();
        data = tickets.filter(t => Number(t.turno_id || t.turnoId || 0) === Number(id)).map(t => ({
          numero: t.numero,
          fecha: t.fecha || t.fecha_local || '',
          user: t.user || t.empleado || '—',
          metodo: (t.metodo || t.metodo_pago || t.medio_pago || t.medio || '').toUpperCase(),
          total: Number(t.total || t.monto || 0) || 0,
          turno_id: Number(t.turno_id || t.turnoId || 0) || 0
        }));
      }
      if (!CURRENT_TURNO_USER) CURRENT_TURNO_USER = (Array.isArray(data) && data[0]?.user) ? String(data[0].user) : '';
      const wrap = $('#tickets-list');
      wrap.innerHTML = `
      <table class="tickets-table">
        <thead>
          <tr>
            <th>N°</th>
            <th>Fecha</th>
            <th>Usuario</th>
            <th>Pago</th>
            <th>Venta</th>
            <th style="text-align:right">Total</th>
          </tr>
        </thead>
        <tbody id="tickets-tbody">
          ${data.length ? data.map(t => `
            <tr class="row-ticket" data-num="${t.numero}" data-turno-id="${t.turno_id}" tabindex="0" title="Abrir ticket">
              <td class="t-id">#${t.numero}</td>
              <td>${t.fecha || ''}</td>
              <td>${t.user || '—'}</td>
              <td class="pago-cell">${(t.metodo || '').toUpperCase()}</td>
              <td class="venta-cell">Ticket</td>
              <td class="total-cell" style="text-align:right">$ ${fmt(t.total || 0)}</td>
            </tr>`).join('') : `<tr><td colspan="6" style="padding:12px" class="muted">Sin tickets</td></tr>`}
        </tbody>
      </table>`;

      const tbodyEl = document.getElementById('tickets-tbody');
      if (tbodyEl && !tbodyEl.dataset.bound) {
        tbodyEl.dataset.bound = '1';
        tbodyEl.addEventListener('click', async (ev) => {
          const tr = ev.target.closest('tr.row-ticket');
          if (!tr) return;
          const numero = Number(tr.dataset.num || 0);
          if (!numero) return;
          await openTicketProductsModal(numero);
        });
        tbodyEl.addEventListener('keydown', async (ev) => {
          if (ev.key !== 'Enter') return;
          const tr = ev.target.closest('tr.row-ticket');
          if (!tr) return;
          const numero = Number(tr.dataset.num || 0);
          if (!numero) return;
          ev.preventDefault();
          await openTicketProductsModal(numero);
        });
      }
    } catch (e) {
      $('#tickets-list').innerHTML = `<div class="muted" style="padding:12px">Error cargando tickets</div>`;
    }
  }

  function ensureCierreStyles() {
    if (document.getElementById('cm-styles')) return;
    const style = document.createElement('style'); style.id = 'cm-styles';
    style.textContent = `
    .cm-backdrop{position:fixed;inset:0;background:rgba(0,0,0,.55);display:flex;align-items:center;justify-content:center;z-index:2147483646 !important}
    .cm-card{position:relative;z-index:2147483647 !important;width:min(980px,96vw);background:#101218;color:#fff;border:1px solid rgba(255,255,255,.12);border-radius:16px;box-shadow:0 18px 60px rgba(0,0,0,.45);overflow:hidden}
    .cm-hd{display:flex;align-items:center;justify-content:space-between;padding:14px 18px;border-bottom:1px solid rgba(255,255,255,.08)}
    .cm-title{font-size:18px;font-weight:900}
    .cm-bd{padding:16px;display:grid;grid-template-columns:minmax(0,1.25fr) minmax(260px,1fr);gap:16px;align-items:stretch}
    .cm-left{display:flex;flex-direction:column;gap:12px;min-width:0}
    .cm-right{display:flex;flex-direction:column;gap:10px;min-width:0;border-left:1px solid rgba(148,163,184,.35);padding-left:14px}
    .cm-grid{display:grid;grid-template-columns:1fr 1fr;gap:10px}
    .cm-row{display:flex;align-items:center;justify-content:space-between;padding:10px 12px;background:rgba(255,255,255,.04);border:1px solid rgba(255,255,255,.06);border-radius:12px}
    .cm-k{opacity:.8}
    .cm-v{font-weight:800}
    .cm-table{width:100%;border-collapse:separate;border-spacing:0 6px}
    .cm-table tr td{background:rgba(255,255,255,.04);border:1px solid rgba(255,255,255,.06);padding:10px 12px}
    .cm-table tr td:first-child{border-top-left-radius:10px;border-bottom-left-radius:10px}
    .cm-table tr td:last-child{text-align:right;font-weight:800;border-top-right-radius:10px;border-bottom-right-radius:10px}
    .cm-total{font-size:22px;font-weight:900}
    .cm-ft{display:flex;gap:10px;justify-content:flex-end;padding:12px 16px;border-top:1px solid rgba(255,255,255,.08)}
    .cm-btn{padding:8px 12px;border-radius:8px;border:1px solid rgba(255,255,255,.14);background:#1b1f2a;color:#fff;cursor:pointer}
    .cm-diff{margin-top:12px;padding:10px 12px;border-radius:12px;background:rgba(15,23,42,.9);border:1px solid rgba(148,163,184,.4);display:grid;gap:8px}
    .cm-diff-row{display:flex;align-items:center;justify-content:space-between;gap:10px;font-size:14px}
    .cm-diff-row .cm-k{opacity:.9}
    .cm-diff-row .cm-v{font-weight:900}
    .cm-input{width:140px;max-width:50%;padding:6px 10px;border-radius:8px;border:1px solid rgba(148,163,184,.6);background:rgba(15,23,42,.9);color:#e5e7eb;text-align:right;font-weight:700}
    .cm-input:focus{outline:none;border-color:rgba(129,140,248,1);box-shadow:0 0 0 1px rgba(129,140,248,.6)}
    .cm-diff-val[data-sign="-1"]{color:#fecaca}
    .cm-diff-val[data-sign="1"]{color:#bbf7d0}
    .cm-diff-val[data-sign="0"]{color:#e5e7eb}
    .cm-notes{display:grid;grid-template-columns:1fr;gap:6px;margin-top:4px}
    .cm-note-row{display:flex;align-items:center;justify-content:space-between;gap:10px;font-size:14px}
    .cm-note-row-label{display:flex;align-items:center;gap:6px}
    .cm-note-row-label .cm-k{opacity:.85}
    .cm-right-title{font-size:14px;font-weight:800;letter-spacing:.2px;margin-top:4px}
    .cm-print-hide{}
    @media print{
      @page{ size:A4 portrait; margin:10mm; }
      body *{ visibility:hidden !important; }
      .cm-card, .cm-card *{ visibility:visible !important; }
      .cm-backdrop{ position:static !important; inset:auto !important; background:#ffffff !important; }
      .cm-card{
        position:relative !important;
        margin:0 auto !important;
        width:210mm !important;
        min-height:297mm !important;
        box-shadow:none !important;
        border-radius:0 !important;
        background:#ffffff !important;
        color:#000000 !important;
      }
      .cm-btn.cm-print-hide,
      .cm-ft.cm-print-hide,
      .cm-btn-print.cm-print-hide{ display:none !important; }
    }
  `;
    document.head.appendChild(style);
  }

  async function openCierreModalForTurno(id, userOverride) {
    ensureCierreStyles();
    const wrap = document.createElement('div'); wrap.className = 'cm-backdrop'; wrap.id = 'cm-wrap';
    let userName = String(userOverride || '').trim();
    wrap.innerHTML = `
    <div class="cm-card" role="dialog" aria-modal="true" aria-label="Cierre de turno" style="position:relative;z-index:2147483647">
      <div class="cm-hd">
        <div class="cm-title">Cierre de turno</div>
        <button id="cm-close" class="cm-btn">✕</button>
      </div>
      <div class="cm-bd">
        <div class="cm-grid">
          <div class="cm-row"><div class="cm-k">Usuario</div><div class="cm-v" id="cm-user">${userName || '—'}</div></div>
          <div class="cm-row"><div class="cm-k">Inicio</div><div class="cm-v" id="cm-inicio">—</div></div>
          <div class="cm-row"><div class="cm-k">Fin</div><div class="cm-v" id="cm-cierre">—</div></div>
        </div>
        <table class="cm-table">
          <tbody>
            <tr><td>Efectivo</td><td id="cm-efectivo">$ 0</td></tr>
            <tr><td>Clover</td><td id="cm-debito">$ 0</td></tr>
            <tr><td>MercadoPago</td><td id="cm-qr">$ 0</td></tr>
            <tr><td>Venta virtual</td><td id="cm-virtual">$ 0</td></tr>
            <tr id="cm-otros-row" style="display:none;"><td>Otros</td><td id="cm-otros">$ 0</td></tr>
            <tr><td>Total</td><td id="cm-total">$ 0</td></tr>
          </tbody>
        </table>
      </div>
      <div class="cm-ft">
        <button class="cm-btn" id="cm-ok">Cerrar</button>
      </div>
    </div>`;
    const close = () => wrap.remove();
    wrap.addEventListener('click', e => { if (e.target === wrap) close(); });
    wrap.querySelector('#cm-close').onclick = close;
    wrap.querySelector('#cm-ok').onclick = close;
    try { document.documentElement.classList.add('cierre-open'); window.POS_hideSuggestions?.(); document.documentElement.classList.remove('sugg-open'); } catch { }

    try { const sr = document.querySelector('.search-row'); const sw = document.querySelector('.search-wrap'); if (sw) { sw.style.zIndex = '-1'; sw.style.pointerEvents = 'none'; sw.style.opacity = '.35'; sw.style.position = 'static'; } if (sr) { sr.style.zIndex = '-1'; sr.style.pointerEvents = 'none'; sr.style.opacity = '.35'; sr.style.position = 'static'; } } catch { }
    document.body.appendChild(wrap);

    try {
      let d = null;
      try { d = await httpJSON(`/api/admin/turnos/${id}/detalle`); } catch { }
      if (!d) {
        const tickets = await fetchTicketsAll();
        const medios = { efectivo: { cant: 0, suma: 0 }, debito: { cant: 0, suma: 0 }, qr: { cant: 0, suma: 0 }, otros: { cant: 0, suma: 0 } };
        let total = 0; let inicioISO = null; let finISO = null;
        for (const t of tickets) {
          if (Number(t.turno_id || t.turnoId || 0) !== Number(id)) continue;
          const m = String(t.metodo || t.metodo_pago || t.medio_pago || t.medio || '').toLowerCase();
          let bucket = 'otros';
          if (m.includes('efect')) bucket = 'efectivo';
          else if (m.includes('deb') || m.includes('tarj')) bucket = 'debito';
          else if (m.includes('qr') || m.includes('mp') || m.includes('mercado')) bucket = 'qr';
          medios[bucket].cant += 1;
          const monto = Number(t.total || t.monto || 0) || 0;
          medios[bucket].suma += monto; total += monto;
          const dtt = new Date(t.fecha || t.fecha_local || Date.now()); const iso = dtt.toISOString();
          if (!inicioISO || iso < inicioISO) inicioISO = iso;
          if (!finISO || iso > finISO) finISO = iso;
          if (!userName && (t.user || t.empleado)) userName = String(t.user || t.empleado);
        }
        d = { medios, total, inicio_local: inicioISO, fin_local: finISO };
      }
      const fmtARS = (n) => Number(n || 0).toLocaleString('es-AR', { style: 'currency', currency: 'ARS', maximumFractionDigits: 0 });
      document.getElementById('cm-efectivo').textContent = fmtARS(d.medios.efectivo.suma);
      document.getElementById('cm-debito').textContent = fmtARS(d.medios.debito.suma);
      document.getElementById('cm-qr').textContent = fmtARS(d.medios.qr.suma);
      if (Number(d.medios.otros.suma || 0) > 0) {
        document.getElementById('cm-otros-row').style.display = '';
        document.getElementById('cm-otros').textContent = fmtARS(d.medios.otros.suma);
      }
      document.getElementById('cm-total').textContent = fmtARS(d.total || 0);
      document.getElementById('cm-inicio').textContent = d.inicio_local ? dateOnly(d.inicio_local) + ' ' + timeOnly(d.inicio_local) : '—';
      document.getElementById('cm-cierre').textContent = d.fin_local ? dateOnly(d.fin_local) + ' ' + timeOnly(d.fin_local) : '—';
      const elUser = document.getElementById('cm-user'); if (elUser) elUser.textContent = userName || (Array.isArray(d?.tickets) && d.tickets[0]?.user) || '—';

      // Venta virtual del turno: sumar base + recargo desde items
      try {
        const turnoId = Number(id || 0);
        let baseSum = 0, recSum = 0;
        // Primero intentar con endpoint admin que trae tickets del turno
        let tkList = null;
        try { tkList = await httpJSON(`/api/admin/turnos/${turnoId}/tickets`); } catch { }
        const arr = Array.isArray(tkList) ? tkList : [];
        const nums = arr.map(t => Number(t?.numero || 0)).filter(n => n > 0);
        const pct = (window.getVirtualSurchargePct?.() ?? 10);
        const rate = Number(pct || 0) / 100;
        // Si la lista no devuelve items, cargar cada ticket por número
        for (const n of nums) {
          try {
            const r = await fetch('/api/tickets/' + encodeURIComponent(n), { credentials: 'include' });
            const dtk = r.ok ? await r.json() : null;
            const items = Array.isArray(dtk?.items) ? dtk.items : [];
            for (const it of items) {
              const code = String(it?.codigo || it?.producto_codigo || '').toUpperCase();
              if (code !== 'VIRTUAL') continue;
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
          } catch { }
        }
        if ((baseSum + recSum) === 0) {
          // Fallback: usar tickets cargados globalmente si existen
          try {
            const tickets = await fetchTicketsAll();
            const inTurno = tickets.filter(t => Number(t.turno_id || t.turnoId || 0) === turnoId);
            for (const t of inTurno) {
              const n = Number(t?.numero || 0); if (!n) continue;
              try {
                const r = await fetch('/api/tickets/' + encodeURIComponent(n), { credentials: 'include' });
                const dtk = r.ok ? await r.json() : null;
                const items = Array.isArray(dtk?.items) ? dtk.items : [];
                for (const it of items) {
                  const code = String(it?.codigo || it?.producto_codigo || '').toUpperCase();
                  const isVar = (code === 'VIRTUAL' || Number(it?.virtual_base || 0) > 0);
                  if (!isVar) continue;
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
              } catch { }
            }
          } catch { }
        }
        const elV = document.getElementById('cm-virtual');
        if (elV) elV.textContent = `$ ${fmt(baseSum + recSum)}`;
      } catch { }
    } catch (e) { }
  }

  function ensureTicketViewModal() {
    if (document.getElementById('ticket-view-modal')) return;
    const modal = document.createElement('div'); modal.id = 'ticket-view-modal'; modal.className = 'modal hidden'; modal.setAttribute('aria-hidden', 'true');
    modal.innerHTML = `
    <div class="modal-backdrop"></div>
    <div class="modal-card wide">
      <div class="modal-body">
        <div id="ticket-view-body"></div>
      </div>
      <div class="modal-footer">
        <button class="btn btn-ghost" id="ticket-cancel-edit">Cancelar edición</button>
        <button class="btn" id="ticket-confirm-edit">Confirmar</button>
      </div>
    </div>`;
    document.body.appendChild(modal);
    const closeAll = () => { modal.classList.add('hidden'); modal.style.display = 'none'; modal.setAttribute('aria-hidden', 'true'); };
    modal.querySelector('.modal-backdrop').onclick = closeAll;
    modal.querySelector('#ticket-cancel-edit').onclick = closeAll;

    // Confirmar: regraba el ticket actual con los ítems mostrados
    modal.querySelector('#ticket-confirm-edit').onclick = async () => {
      try {
        const tk = window.__CURRENT_TICKET_VIEW;
        const numero = Number(tk?.numero || 0);
        if (!numero || !Array.isArray(tk?.items) || tk.items.length === 0) { closeAll(); return; }

        const items = tk.items.map(it => ({ id: Number(it.id || 0), qty: Number(it.qty || it.cantidad || 1), precio: Number(it.precio || it.precio_unitario || 0) }));
        const medio_pago = String(tk?.metodo_pago || tk?.medio_pago || tk?.metodo || 'efectivo').toLowerCase();

        const r = await fetch(`/api/tickets/${numero}`, {
          method: 'PUT',
          credentials: 'include',
          headers: { 'Content-Type': 'application/json', 'x-admin-gate': '1' },
          body: JSON.stringify({ items, medio_pago })
        });
        if (!r.ok) throw new Error(await r.text().catch(() => `HTTP_${r.status}`));

        closeAll();
        try { const data = await r.json().catch(() => ({})); document.dispatchEvent(new CustomEvent('ticket:confirmado', { detail: { numero, medio_pago, editing: true, ...(data || {}) } })); } catch { }
      } catch (e) { console.error('Confirmar edición desde modal', e); }
    };
  }

  async function openTicketProductsModal(numero) {
    try {
      const numeroN = Number(numero || 0);
      if (!numeroN) return;
      const tm = document.getElementById('tickets-modal');
      if (tm) { tm.classList.add('hidden'); tm.style.display = 'none'; tm.setAttribute('aria-hidden', 'true'); }
      try { sessionStorage.setItem('pos_open_ticket', String(numeroN)); } catch { }
      window.location.href = '/';
    } catch (e) { console.error('openTicketProductsModal', e); }
  }

  document.addEventListener('DOMContentLoaded', () => {
    loadTurnos();
    const btn = $('#shift-filter');
    const clr = $('#shift-clear');
    const day = $('#shift-date');
    if (btn && !btn.dataset.bound) {
      btn.dataset.bound = '1';
      btn.addEventListener('click', (e) => {
        const d = $('#shift-date');
        if (!d?.value) { e.preventDefault(); openDatePicker(); return; }
        applyTurnoFilter();
      });
    }
    if (clr && !clr.dataset.bound) { clr.dataset.bound = '1'; clr.addEventListener('click', () => { if (day) day.value = ''; renderTurnos(ALL_TURNOS_ROWS); }); }
    if (day && !day.dataset.bound) { day.dataset.bound = '1'; day.addEventListener('change', applyTurnoFilter); }
    initDatePicker();
  });

  function initDatePicker() {
    const input = $('#shift-date'); if (!input) return;
    const label = document.querySelector('label.tool-label[for="shift-date"]');
    if (label && !label.dataset.bound) {
      label.dataset.bound = '1';
      label.addEventListener('click', (e) => { e.preventDefault(); openDatePicker(); });
    }
    input.addEventListener('focus', openDatePicker);
    input.addEventListener('click', openDatePicker);
  }

  function openDatePicker() {
    if (document.getElementById('dp-wrap')) return;
    const wrap = document.createElement('div'); wrap.className = 'dp-backdrop'; wrap.id = 'dp-wrap';
    const now = new Date();
    let year = now.getFullYear(); let month = now.getMonth();
    const val = $('#shift-date')?.value || '';
    if (/^\d{4}-\d{2}-\d{2}$/.test(val)) { const d = new Date(val + 'T00:00:00'); year = d.getFullYear(); month = d.getMonth(); }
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
    document.body.appendChild(wrap);
    const close = () => { try { document.documentElement.classList.remove('cierre-open'); const sr = document.querySelector('.search-row'); const sw = document.querySelector('.search-wrap'); if (sw) { sw.style.zIndex = ''; sw.style.pointerEvents = ''; sw.style.opacity = ''; sw.style.position = ''; } if (sr) { sr.style.zIndex = ''; sr.style.pointerEvents = ''; sr.style.opacity = ''; sr.style.position = ''; } } catch { }; wrap.remove(); };
    wrap.addEventListener('click', e => { if (e.target === wrap) close(); });
    document.getElementById('dp-close').onclick = close;
    document.getElementById('dp-today').onclick = () => { const d = new Date(); setPickerValue(d); close(); };
    document.getElementById('dp-prev').onclick = () => { month -= 1; if (month < 0) { month = 11; year -= 1; } renderMonth(year, month); };
    document.getElementById('dp-next').onclick = () => { month += 1; if (month > 11) { month = 0; year += 1; } renderMonth(year, month); };
    renderMonth(year, month);
  }

  function renderMonth(year, month) {
    const title = document.getElementById('dp-title');
    const grid = document.getElementById('dp-grid');
    if (!title || !grid) return;
    title.textContent = new Date(year, month, 1).toLocaleDateString('es-AR', { month: 'long', year: 'numeric' });
    const first = new Date(year, month, 1);
    const startDay = first.getDay();
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const prevMonthDays = new Date(year, month, 0).getDate();
    const cells = [];
    for (let i = 0; i < startDay; i++) { cells.push({ d: prevMonthDays - startDay + 1 + i, in: false, y: month === 0 ? year - 1 : year, m: month === 0 ? 11 : month - 1 }); }
    for (let i = 1; i <= daysInMonth; i++) { cells.push({ d: i, in: true, y: year, m: month }); }
    while (cells.length % 7 !== 0) { const len = cells.length; const nextDay = len - startDay - daysInMonth + 1; const nm = month === 11 ? 0 : month + 1; const ny = month === 11 ? year + 1 : year; cells.push({ d: nextDay, in: false, y: ny, m: nm }); }
    grid.innerHTML = cells.map(c => {
      const dt = new Date(c.y, c.m, c.d);
      const isToday = isSameDate(dt, new Date());
      const cls = ['dp-cell']; if (!c.in) cls.push('out'); if (isToday) cls.push('today');
      return `<div class="${cls.join(' ')}" data-y="${c.y}" data-m="${c.m}" data-d="${c.d}">${c.d}</div>`;
    }).join('');
    grid.querySelectorAll('.dp-cell').forEach(el => {
      el.addEventListener('click', () => {
        const y = Number(el.dataset.y); const m = Number(el.dataset.m); const d = Number(el.dataset.d);
        const date = new Date(y, m, d);
        setPickerValue(date);
        const w = document.getElementById('dp-wrap'); if (w) w.remove();
      });
    });
  }

  function setPickerValue(date) {
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, '0');
    const d = String(date.getDate()).padStart(2, '0');
    const val = `${y}-${m}-${d}`;
    const input = document.getElementById('shift-date'); if (input) { input.value = val; }
    applyTurnoFilter();
  }

  function isSameDate(a, b) {
    return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
  }
  async function openDeleteModalForTurno(id, userOverride) {
    function confirmOverlay(mensaje) {
      return new Promise(resolve => {
        document.querySelectorAll('.confirm-overlay').forEach(el => el.remove());
        const modal = document.createElement('div');
        modal.className = 'confirm-overlay';
        modal.innerHTML = `
        <div class="confirm-box">
          <div class="confirm-msg">${mensaje}</div>
          <div class="confirm-buttons">
            <button class="confirm-ok">Sí</button>
            <button class="confirm-cancel">No</button>
          </div>
        </div>
      `;
        modal.querySelector('.confirm-ok').onclick = () => { modal.remove(); resolve(true); };
        modal.querySelector('.confirm-cancel').onclick = () => { modal.remove(); resolve(false); };
        document.body.appendChild(modal);
      });
    }

    const ok = await confirmOverlay('¿Eliminar turno completo? Se eliminarán tickets e ítems.');
    if (!ok) return;
    try {
      const r = await fetch(`/api/admin/turnos/${id}`, { method: 'DELETE', credentials: 'include' });
      if (!r.ok) throw new Error(await r.text().catch(() => `HTTP_${r.status}`));
      await loadTurnos();
    } catch (e) { alert('No se pudo eliminar el turno'); }
  }
})();
