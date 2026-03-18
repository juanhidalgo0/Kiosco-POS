const $ = s => document.querySelector(s);
async function j(url) { const r = await fetch(url, { credentials: 'include' }); if (!r.ok) throw new Error(await r.text().catch(() => r.statusText)); return r.json(); }
async function jAny(urls) {
  for (const u of urls) {
    try { const r = await fetch(u, { credentials: 'include' }); if (r.ok) return r.json(); } catch { }
  }
  throw new Error('stats_api_unavailable');
}
function fmt(n) { return Number(n || 0).toLocaleString('es-AR', { minimumFractionDigits: 0 }); }
function fmt2(n) { return Number(n || 0).toLocaleString('es-AR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); }
function today() { const d = new Date(); const y = d.getFullYear(); const m = String(d.getMonth() + 1).padStart(2, '0'); const da = String(d.getDate()).padStart(2, '0'); return `${y}-${m}-${da}`; }
function daysAgo(n) { const d = new Date(); d.setDate(d.getDate() - n); const y = d.getFullYear(); const m = String(d.getMonth() + 1).padStart(2, '0'); const da = String(d.getDate()).padStart(2, '0'); return `${y}-${m}-${da}`; }

function table(headers, rows) {
  const thead = `<thead><tr>${headers.map(h => `<th>${h}</th>`).join('')}</tr></thead>`;
  const tbody = `<tbody>${rows.map(r => `<tr>${r.map(c => `<td>${c}</td>`).join('')}</tr>`).join('')}</tbody>`;
  return `<table class="table">${thead}${tbody}</table>`;
}

let GRAN = 'day';
function bindGran() {
  const g = $('#st-gran'); if (!g) return;
  g.addEventListener('click', (e) => {
    const btn = e.target.closest('button[data-g]'); if (!btn) return;
    g.querySelectorAll('button').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    GRAN = btn.getAttribute('data-g');
    load();
  });
}
function bindRange() {
  const r = $('#st-range'); if (!r) return;
  r.addEventListener('click', (e) => {
    const btn = e.target.closest('button[data-r]'); if (!btn) return;
    r.querySelectorAll('button').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    const days = Number(btn.getAttribute('data-r') || 30);
    $('#st-to').value = today();
    $('#st-from').value = daysAgo(days);
    load();
  });
}

async function load() {
  const from = $('#st-from').value || daysAgo(30);
  const to = $('#st-to').value || today();
  const s = await jAny([
    `/api/admin/stats/summary?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}`,
    `/api/stats/summary?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}`
  ]);
  $('#st-from').value = from; $('#st-to').value = to;

  const k = s.kpis || {}; const kdiv = $('#st-kpis');
  const seriesForMax = await jAny([
    `/api/admin/stats/series?granularity=${encodeURIComponent(GRAN)}&from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}`,
    `/api/stats/series?granularity=${encodeURIComponent(GRAN)}&from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}`
  ]);
  const peak = Math.max(0, ...seriesForMax.map(s => Number(s.total || 0)));
  kdiv.innerHTML = [
    { n: 'Ventas', v: fmt2(k.total) },
    { n: 'Tickets', v: fmt(k.tickets) },
    { n: 'Promedio', v: fmt2(k.avg) },
    { n: 'Pico', v: fmt2(peak) }
  ].map(i => `<div class="card" style="padding:12px"><div style="opacity:.75">${i.n}</div><div style="font-size:26px;font-weight:900">${i.v}</div></div>`).join('');

  const m = s.medios || {}; const mediosRows = [
    ['Efectivo', fmt2(m.efectivo || 0)],
    ['Clover', fmt2(m.debito || 0)],
    ['MercadoPago', fmt2(m.qr || 0)],
    ['Otros', fmt2(m.otros || 0)]
  ];
  renderPie('#svg-medios', [
    { label: 'Efectivo', value: Number(m.efectivo || 0), color: '#3b82f6' },
    { label: 'Clover', value: Number(m.debito || 0), color: '#22c55e' },
    { label: 'MercadoPago', value: Number(m.qr || 0), color: '#f59e0b' },
    { label: 'Otros', value: Number(m.otros || 0), color: '#a855f7' }
  ]);

  const perDay = Array.isArray(s.per_day) ? s.per_day : [];
  renderBars('#svg-per-day', perDay.map(r => ({ label: r.fecha, value: Number(r.total || 0) })), { rotateLabels: true });

  const byHour = Array.isArray(s.by_hour) ? s.by_hour : [];
  renderBars('#svg-by-hour', byHour.map(r => ({ label: String(r.hora).padStart(2, '0'), value: Number(r.total || 0) })), { rotateLabels: false });

  const tp = Array.isArray(s.top_products) ? s.top_products : [];
  renderHBars('#svg-top-products', tp.slice(0, 10).map(p => ({ label: (p.nombre || '') + (p.codigo ? ` (${p.codigo})` : ''), value: Number(p.total || 0) })));

  const tu = Array.isArray(s.top_users) ? s.top_users : [];
  renderHBars('#svg-top-users', tu.slice(0, 10).map(u => ({ label: (u.user || ''), value: Number(u.total || 0) })));
  const series = seriesForMax;
  renderChart(series);
}

function renderChart(series) {
  const svg = $('#svg-revenue'); if (!svg) return;
  const w = svg.clientWidth || 960; const h = 300; const m = { l: 40, r: 20, t: 20, b: 40 };
  while (svg.firstChild) svg.removeChild(svg.firstChild);
  const max = Math.max(0, ...series.map(s => Number(s.total || 0)));
  const step = series.length > 1 ? (w - m.l - m.r) / (series.length - 1) : 0;
  const scaleY = (v) => (h - m.b) - (max > 0 ? (v / max) * (h - m.t - m.b) : 0);
  const make = (name) => document.createElementNS('http://www.w3.org/2000/svg', name);

  const axisX = make('line'); axisX.setAttribute('x1', m.l); axisX.setAttribute('y1', h - m.b); axisX.setAttribute('x2', w - m.r); axisX.setAttribute('y2', h - m.b); axisX.setAttribute('stroke', '#888'); axisX.setAttribute('stroke-width', '1'); svg.appendChild(axisX);
  const axisY = make('line'); axisY.setAttribute('x1', m.l); axisY.setAttribute('y1', m.t); axisY.setAttribute('x2', m.l); axisY.setAttribute('y2', h - m.b); axisY.setAttribute('stroke', '#888'); axisY.setAttribute('stroke-width', '1'); svg.appendChild(axisY);

  const path = make('path');
  let d = '';
  series.forEach((s, i) => {
    const x = m.l + i * step;
    const y = scaleY(Number(s.total || 0));
    d += (i === 0 ? 'M' : 'L') + x + ' ' + y + ' ';
  });
  path.setAttribute('d', d.trim()); path.setAttribute('fill', 'none'); path.setAttribute('stroke', '#4ea4f3'); path.setAttribute('stroke-width', '2'); svg.appendChild(path);

  series.forEach((s, i) => {
    const x = m.l + i * step;
    const y = scaleY(Number(s.total || 0));
    const c = make('circle'); c.setAttribute('cx', x); c.setAttribute('cy', y); c.setAttribute('r', 3); c.setAttribute('fill', '#4ea4f3'); svg.appendChild(c);
    const label = make('text'); label.textContent = GRAN === 'year' ? s.bucket : s.bucket; label.setAttribute('x', x); label.setAttribute('y', h - m.b + 16); label.setAttribute('font-size', '10'); label.setAttribute('text-anchor', 'middle'); label.setAttribute('fill', '#aaa'); svg.appendChild(label);
  });

  const maxLabel = make('text'); maxLabel.textContent = Number(max).toLocaleString('es-AR'); maxLabel.setAttribute('x', m.l - 8); maxLabel.setAttribute('y', m.t + 4); maxLabel.setAttribute('font-size', '10'); maxLabel.setAttribute('text-anchor', 'end'); maxLabel.setAttribute('fill', '#aaa'); svg.appendChild(maxLabel);
}

function renderPie(sel, data) {
  const svg = $(sel); if (!svg) return; const w = svg.clientWidth || 360; const h = svg.getAttribute('height') ? Number(svg.getAttribute('height')) : 300; const r = Math.min(w, h) / 2 - 16; while (svg.firstChild) svg.removeChild(svg.firstChild);
  const make = (n) => document.createElementNS('http://www.w3.org/2000/svg', n);
  const sum = data.reduce((a, b) => a + Number(b.value || 0), 0);
  if (sum <= 0) return;
  let start = 0;
  data.forEach(d => {
    const val = Number(d.value || 0); const pct = val / sum; const end = start + pct * Math.PI * 2;
    const x1 = w / 2 + r * Math.cos(start), y1 = h / 2 + r * Math.sin(start);
    const x2 = w / 2 + r * Math.cos(end), y2 = h / 2 + r * Math.sin(end);
    const large = end - start > Math.PI ? 1 : 0;
    const p = make('path'); p.setAttribute('d', `M ${w / 2} ${h / 2} L ${x1} ${y1} A ${r} ${r} 0 ${large} 1 ${x2} ${y2} Z`); p.setAttribute('fill', d.color || '#999'); svg.appendChild(p);
    start = end;
  });
}

function renderBars(sel, data, opts) {
  const svg = $(sel); if (!svg) return; const w = svg.clientWidth || 960; const h = svg.getAttribute('height') ? Number(svg.getAttribute('height')) : 260; const m = { l: 40, r: 20, t: 16, b: 50 }; while (svg.firstChild) svg.removeChild(svg.firstChild);
  const make = (n) => document.createElementNS('http://www.w3.org/2000/svg', n);
  const max = Math.max(0, ...data.map(d => Number(d.value || 0))); const cw = w - m.l - m.r; const ch = h - m.t - m.b; const barW = data.length ? Math.max(8, cw / data.length - 6) : 0;
  data.forEach((d, i) => {
    const x = m.l + i * (barW + 6); const hVal = max > 0 ? (Number(d.value || 0) / max) * ch : 0; const y = h - m.b - hVal;
    const r = make('rect'); r.setAttribute('x', x); r.setAttribute('y', y); r.setAttribute('width', barW); r.setAttribute('height', hVal); r.setAttribute('fill', '#4ea4f3'); svg.appendChild(r);
    const t = make('text'); t.textContent = d.label; t.setAttribute('x', x + barW / 2); t.setAttribute('y', h - m.b + 16); t.setAttribute('font-size', '10'); t.setAttribute('text-anchor', 'middle'); t.setAttribute('fill', '#aaa'); svg.appendChild(t);
  });
}

function renderHBars(sel, data) {
  const svg = $(sel); if (!svg) return; const w = svg.clientWidth || 960; const h = svg.getAttribute('height') ? Number(svg.getAttribute('height')) : 360; const m = { l: 140, r: 20, t: 16, b: 16 }; while (svg.firstChild) svg.removeChild(svg.firstChild);
  const make = (n) => document.createElementNS('http://www.w3.org/2000/svg', n);
  const max = Math.max(0, ...data.map(d => Number(d.value || 0))); const cw = w - m.l - m.r; const rowH = Math.max(20, (h - m.t - m.b) / Math.max(1, data.length));
  data.forEach((d, i) => {
    const y = m.t + i * rowH + 4; const wVal = max > 0 ? (Number(d.value || 0) / max) * cw : 0;
    const r = make('rect'); r.setAttribute('x', m.l); r.setAttribute('y', y); r.setAttribute('width', wVal); r.setAttribute('height', rowH - 8); r.setAttribute('fill', '#22c55e'); svg.appendChild(r);
    const tl = make('text'); tl.textContent = d.label; tl.setAttribute('x', m.l - 6); tl.setAttribute('y', y + rowH / 2); tl.setAttribute('font-size', '11'); tl.setAttribute('text-anchor', 'end'); tl.setAttribute('dominant-baseline', 'middle'); tl.setAttribute('fill', '#aaa'); svg.appendChild(tl);
    const tv = make('text'); tv.textContent = Number(d.value || 0).toLocaleString('es-AR'); tv.setAttribute('x', m.l + wVal + 6); tv.setAttribute('y', y + rowH / 2); tv.setAttribute('font-size', '11'); tv.setAttribute('text-anchor', 'start'); tv.setAttribute('dominant-baseline', 'middle'); tv.setAttribute('fill', '#aaa'); svg.appendChild(tv);
  });
}

document.addEventListener('DOMContentLoaded', () => { bindGran(); bindRange(); $('#st-refresh')?.addEventListener('click', load); $('#st-to').value = today(); $('#st-from').value = daysAgo(30); load(); });
