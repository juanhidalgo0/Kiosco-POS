(function () {
  const $ = window.$ || ((s) => document.querySelector(s));
  const $$ = window.$$ || ((s) => Array.from(document.querySelectorAll(s)));

  // Disable all Chart.js animations globally for maximum performance
  if (typeof Chart !== 'undefined') {
    Chart.defaults.animation = false;
    Chart.defaults.transitions = { active: { animation: { duration: 0 } }, resize: { animation: { duration: 0 } } };
  }

  async function httpJSON(url) {
    const r = await fetch(url, { credentials: 'include' });
    if (!r.ok) throw new Error(await r.text().catch(() => r.statusText));
    return r.json();
  }

  function fmtARS(n) { return Number(n || 0).toLocaleString('es-AR', { style: 'currency', currency: 'ARS', maximumFractionDigits: 0 }); }
  function fmtARSNum(n) { return Number(n || 0).toLocaleString('es-AR', { maximumFractionDigits: 0 }); }
  function dateOnly(d) {
    try {
      if (typeof d === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d)) {
        const [y, m, dd] = d.split('-');
        return `${dd}/${m}/${y}`;
      }
      const dt = new Date(d);
      return Number.isNaN(dt.getTime()) ? '—' : dt.toLocaleDateString('es-AR');
    } catch { return '—'; }
  }
  function dayKey(d) {
    try {
      if (typeof d === 'string') {
        const s = d.trim();
        const m = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
        if (m) return `${m[1]}-${m[2]}-${m[3]}`;
      }
    } catch { }
    const dt = new Date(d);
    return dt.getFullYear() + '-' + String(dt.getMonth() + 1).padStart(2, '0') + '-' + String(dt.getDate()).padStart(2, '0');
  }
  function ticketDayKey(t) {
    const raw = t && (t.fecha_local || t.fecha || '');
    return dayKey(raw);
  }
  function dayKeyFromTs(ts) {
    if (!ts) return null;
    try {
      const dt = new Date(ts);
      const y = dt.getFullYear();
      const m = String(dt.getMonth() + 1).padStart(2, '0');
      const d = String(dt.getDate()).padStart(2, '0');
      return `${y}-${m}-${d}`;
    } catch {
      return null;
    }
  }
  function cajaDayKey(c) {
    if (!c) return '';
    const raw = c.inicio_at || c.fin_at || c.inicio_local || c.fin_local || '';
    if (!raw) return '';
    return dayKey(raw);
  }
  function withinRange(d, from, to) {
    const k = dayKey(d);
    if (!k) return false;
    const fromK = from ? dayKeyFromTs(from) : null;
    const toK = to ? dayKeyFromTs(to) : null;
    if (fromK && k < fromK) return false;
    if (toK && k > toK) return false;
    return true;
  }

  function groupBy(arr, keyFn) { const m = new Map(); for (const x of arr) { const k = keyFn(x); m.set(k, (m.get(k) || []).concat([x])); } return m; }

  function formatCajaFecha(raw) {
    if (!raw) return '—';
    const s = String(raw).trim();
    // Tomar la fecha y hora directamente del texto para evitar desfasajes de huso horario
    const m = s.match(/^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})/);
    if (m) {
      const yy = m[1];
      const mm = m[2];
      const dd = m[3];
      const hh = m[4];
      const mi = m[5];
      return `${dd}-${mm}-${yy} ${hh}:${mi}`;
    }
    return s;
  }

  let cajaTicketsAll = [];
  let cajaTicketsFiltered = [];
  let cajaTicketsRendered = 0;
  let cajaTicketsPageSize = 50;
  let cajaTicketsCurrentId = null;
  let cajaHoraFrom = null;
  let cajaHoraTo = null;
  let cajaTicketsMode = 'tickets';
  let cajaTurnoFilterId = null;
  let cajaTurnosRows = [];
  let statsCajasRows = [];
  let statsCajasRendered = 0;
  let statsCajasPageSize = 40;
  let LAST_STATS_FROM_TS = undefined;
  let LAST_STATS_TO_TS = undefined;
  let LAST_STATS_METODOS = null;
  let LAST_CLEAR_TS = null;

  async function loadTickets() {
    try {
      const data = await httpJSON('/api/tickets?limit=all');
      return Array.isArray(data) ? data : (Array.isArray(data?.tickets) ? data.tickets : []);
    } catch { return []; }
  }

  function buildDemoTickets(daysCount) {
    const N = daysCount || 90;
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const out = [];
    let num = 1000;
    const metodos = ['EFECTIVO', 'CLOVER', 'MERCADOPAGO'];
    const productos = [
      { codigo: 'P1', nombre: 'Gaseosa 500ml' },
      { codigo: 'P2', nombre: 'Snack salado' },
      { codigo: 'P3', nombre: 'Chocolate' },
      { codigo: 'P4', nombre: 'Agua mineral' },
      { codigo: 'P5', nombre: 'Cigarrillos' },
      { codigo: 'P6', nombre: 'Revista' }
    ];
    for (let i = 0; i < N; i++) {
      const d = new Date(today);
      d.setDate(d.getDate() - (N - 1 - i));
      for (let j = 0; j < Math.max(3, Math.round(8 + Math.sin(i / 4) * 4)); j++) {
        const base = 800 + Math.round(Math.random() * 4200);
        const metodo = metodos[Math.floor(Math.random() * metodos.length)];
        const user = Math.random() < 0.5 ? 'CAJA 1' : 'CAJA 2';
        out.push({
          numero: num++,
          fecha: d.toISOString(),
          fecha_local: d.toISOString(),
          metodo,
          metodo_pago: metodo,
          total: base,
          monto: base,
          user
        });
      }
    }
    return out;
  }

  function computeSummary(tks) {
    const total = tks.reduce((s, t) => s + (Number(t.total || t.monto || 0) || 0), 0);
    const count = tks.length;
    const promedio = count ? total / count : 0;
    const metodoMap = new Map();
    for (const t of tks) {
      const raw = String(t.metodo || t.metodo_pago || t.medio_pago || t.medio || '').toUpperCase();
      if (!raw) continue;
      const m = normalizarMetodo(raw) || raw;
      metodoMap.set(m, (metodoMap.get(m) || 0) + 1);
    }
    let metodoTop = '—';
    let max = 0;
    for (const [m, c] of metodoMap) {
      if (c > max) { max = c; metodoTop = m; }
    }
    return { total, count, promedio, metodoTop };
  }

  function normalizarMetodo(raw) {
    const s = String(raw || '').toLowerCase();
    if (!s) return '';
    if (s.includes('efect')) return 'EFECTIVO';
    if (s.includes('deb') || s.includes('tarj') || s.includes('clover')) return 'CLOVER';
    if (s.includes('qr') || s.includes('mp') || s.includes('mercado')) return 'MERCADOPAGO';
    return '';
  }

  function acumularMetodosDesdePagos(map, pagos, totalFallback, rawMetodoFallback) {
    const list = Array.isArray(pagos) ? pagos : [];
    let usado = false;
    for (const p of list) {
      const mNorm = normalizarMetodo(p && (p.metodo || p.medio));
      const monto = Number(p && p.monto || 0) || 0;
      if (!mNorm || !monto) continue;
      map.set(mNorm, (map.get(mNorm) || 0) + monto);
      usado = true;
    }
    if (!usado) {
      const mNorm = normalizarMetodo(rawMetodoFallback);
      const monto = Number(totalFallback || 0) || 0;
      if (!mNorm || !monto) return;
      map.set(mNorm, (map.get(mNorm) || 0) + monto);
    }
  }

  async function loadMetodoStats(fromTs, toTs) {
    const from = fromTs ? new Date(fromTs).toISOString().slice(0, 10) : '';
    const to = toTs ? new Date(toTs).toISOString().slice(0, 10) : '';
    let url = '/api/stats/metodos/series';
    if (from && to) {
      url += `?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}`;
    }
    try {
      const data = await httpJSON(url);
      if (data && typeof data === 'object') {
        LAST_STATS_METODOS = data;
      } else {
        LAST_STATS_METODOS = null;
      }
    } catch {
      LAST_STATS_METODOS = null;
    }
  }

  function renderKPIs(sum) {
    $('#kpi-ventas').textContent = fmtARS(sum.total || 0);
    $('#kpi-tickets').textContent = Number(sum.count || 0).toLocaleString('es-AR');
    $('#kpi-promedio').textContent = fmtARS(sum.promedio || 0);
    $('#kpi-metodo').textContent = sum.metodoTop || '—';
  }

  let chartDiaPanel = null;

  function renderByDay(tks) {
    const wrapMain = $('#chart-dia');
    const wrapModal = document.getElementById('chart-dia-modal-list');
    const list = Array.isArray(tks) ? tks : [];
    if (!list.length) {
      if (wrapMain) wrapMain.innerHTML = `<div class="muted" style="padding:12px">Sin ventas en el período</div>`;
      if (wrapModal) wrapModal.innerHTML = '';
      return;
    }
    const byDay = groupBy(list, t => ticketDayKey(t));
    let pairs = Array.from(byDay.entries()).map(([day, lst]) => ({ day, total: lst.reduce((s, t) => s + (Number(t.total || t.monto || 0) || 0), 0) }))
      .sort((a, b) => a.day.localeCompare(b.day));
    try { pairs = ensureFullDayRange(pairs, (typeof FILTERS !== 'undefined' ? FILTERS.fromTs : undefined), (typeof FILTERS !== 'undefined' ? FILTERS.toTs : undefined)); } catch { }

    // Render Chart.js bar chart in main panel
    const el = document.getElementById('chart-dia-panel-canvas');
    if (el && typeof Chart !== 'undefined') {
      try { chartDiaPanel && chartDiaPanel.destroy(); } catch { }

      const labels = pairs.map(p => dateOnly(p.day));
      const data = pairs.map(p => p.total);
      const max = Math.max(1, ...data);

      const isLight = document.documentElement && document.documentElement.getAttribute('data-theme') === 'light';
      const axisColor = isLight ? '#1e293b' : 'rgba(255,255,255,0.7)';
      const gridColor = isLight ? 'rgba(0,0,0,0.06)' : 'rgba(255,255,255,0.06)';

      let gradientCache = null;
      const getGradient = (ctx, area) => {
        if (!gradientCache || gradientCache.width !== area.width) {
          const g = ctx.createLinearGradient(0, area.top, 0, area.bottom);
          g.addColorStop(0, '#7c3aed');
          g.addColorStop(1, '#a855f7');
          gradientCache = { gradient: g, width: area.width };
        }
        return gradientCache.gradient;
      };

      chartDiaPanel = new Chart(el.getContext('2d'), {
        type: 'bar',
        data: {
          labels,
          datasets: [{
            label: 'Ventas',
            data,
            backgroundColor: (ctx) => {
              const { chart } = ctx;
              const { ctx: cctx, chartArea } = chart;
              if (!chartArea) return '#6366f1';
              const g = cctx.createLinearGradient(0, chartArea.top, 0, chartArea.bottom);
              g.addColorStop(0, '#6366f1');
              g.addColorStop(1, isLight ? 'rgba(99, 102, 241, 0.05)' : 'rgba(15,23,42,0)');
              return g;
            },
            borderColor: '#6366f1',
            borderWidth: 1,
            borderRadius: 4,
            borderSkipped: false,
            barPercentage: 0.8,
            categoryPercentage: 0.9
          }]
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          layout: { padding: { top: 10, right: 10, bottom: 0, left: 10 } },
          plugins: {
            legend: { display: false },
            tooltip: {
              enabled: true,
              backgroundColor: 'rgba(17,24,39,.95)',
              cornerRadius: 12,
              padding: 10,
              displayColors: false,
              callbacks: {
                title: (items) => items?.[0]?.label || '',
                label: (item) => fmtARS(Number(item.raw || 0))
              }
            }
          },
          scales: {
            x: {
              display: true,
              grid: { display: false },
              ticks: {
                color: axisColor,
                font: { family: 'Outfit', size: 10 },
                autoSkip: true,
                maxTicksLimit: 12
              }
            },
            y: {
              display: true,
              beginAtZero: true,
              grid: { color: gridColor, drawBorder: false },
              ticks: {
                color: axisColor,
                font: { family: 'Outfit', size: 10 },
                callback: (v) => v >= 1000 ? (v / 1000) + 'k' : v,
                maxTicksLimit: 4
              }
            }
          }
        }
      });
    }

    // Modal list uses bar-rows
    if (wrapModal) {
      const ordered = pairs.slice().sort((a, b) => b.day.localeCompare(a.day));
      const maxVal = Math.max(1, ...ordered.map(p => p.total));
      const html = ordered.map(p => `
      <div class="bar-row" data-day="${p.day}">
        <div class="bar-label">${dateOnly(p.day)}</div>
        <div class="bar-track"><div class="bar" style="width:${Math.max(10, Math.round((p.total / maxVal) * 100))}%"></div></div>
        <div class="bar-value"><span class="bar-value-symbol">$</span><span class="bar-value-num">${fmtARSNum(Math.round(p.total))}</span></div>
      </div>
    `).join('');
      wrapModal.innerHTML = html;
    }
  }

  let chartMetodoPanel = null;

  function renderByMetodo(src) {
    const allMethods = ['EFECTIVO', 'CLOVER', 'MERCADOPAGO'];
    let entries;
    if (src && !Array.isArray(src) && typeof src === 'object') {
      entries = allMethods.map(m => {
        // Map display names back to API response keys for backward compat
        const key = m === 'CLOVER' ? 'debito' : (m === 'MERCADOPAGO' ? 'qr' : m.toLowerCase());
        const v = src[key];
        return { m, total: Number(v || 0) };
      });
    } else {
      const map = new Map();
      const list = Array.isArray(src) ? src : [];
      for (const t of list) {
        const total = Number(t.total || t.monto || 0) || 0;
        if (!total) continue;
        const rawMetodo = t.metodo || t.metodo_pago || t.medio_pago || t.medio || '';
        acumularMetodosDesdePagos(map, t.pagos, total, rawMetodo);
      }
      entries = allMethods.map(m => ({ m, total: Number(map.get(m) || 0) }));
    }

    const el = document.getElementById('chart-metodo-panel-canvas');
    const listEntries = Array.isArray(entries) ? entries : [];

    if (el && typeof Chart !== 'undefined') {
      try { chartMetodoPanel && chartMetodoPanel.destroy(); } catch { }

      const labels = listEntries.map(e => e.m);
      const data = listEntries.map(e => e.total);
      const totalSum = data.reduce((s, n) => s + n, 0);

      const isLight = document.documentElement && document.documentElement.getAttribute('data-theme') === 'light';
      const borderColor = isLight ? 'rgba(255,255,255,0.9)' : 'rgba(15,23,42,0.9)';
      const textColor = isLight ? '#1f2937' : '#f9fafb';

      // Premium gradient colors for each method
      const colors = ['#22c55e', '#3b82f6', '#f97316']; // Efectivo=green, Clover=blue, MercadoPago=orange

      const centerText = {
        id: 'centerText',
        afterDatasetsDraw(chart) {
          const { ctx, chartArea } = chart;
          if (!chartArea) return;
          const centerX = (chartArea.left + chartArea.right) / 2;
          const centerY = (chartArea.top + chartArea.bottom) / 2;
          ctx.save();
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillStyle = textColor;
          ctx.font = 'bold 11px Inter, system-ui, sans-serif';
          ctx.fillText('TOTAL', centerX, centerY - 8);
          ctx.font = 'bold 14px Inter, system-ui, sans-serif';
          ctx.fillText(fmtARS(totalSum), centerX, centerY + 10);
          ctx.restore();
        }
      };

      chartMetodoPanel = new Chart(el.getContext('2d'), {
        type: 'doughnut',
        data: {
          labels,
          datasets: [{
            data,
            backgroundColor: colors,
            borderColor: borderColor,
            borderWidth: 2,
            hoverOffset: 6,
            hoverBorderWidth: 3
          }]
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          cutout: '55%',
          layout: { padding: { top: 4, bottom: 4, left: 4, right: 4 } },
          plugins: {
            legend: {
              display: true,
              position: 'right',
              align: 'center',
              labels: {
                boxWidth: 12,
                boxHeight: 12,
                padding: 8,
                color: textColor,
                font: { size: 11, weight: '600' },
                usePointStyle: true,
                pointStyle: 'circle'
              }
            },
            tooltip: {
              enabled: true,
              backgroundColor: 'rgba(17,24,39,.95)',
              borderColor: 'rgba(255,255,255,.1)',
              borderWidth: 1,
              padding: 12,
              displayColors: true,
              callbacks: {
                label: (item) => {
                  const v = Number(item.raw || 0);
                  const pct = totalSum ? Math.round((v / totalSum) * 100) : 0;
                  return ` ${fmtARS(v)} (${pct}%)`;
                }
              }
            }
          }
        },
        plugins: [centerText]
      });
    }
  }

  let chartUsuariosPanel = null;

  function renderUsuariosBars(rows) {
    const el = document.getElementById('chart-usuarios-panel-canvas');
    if (!el || typeof Chart === 'undefined') return;

    try { chartUsuariosPanel && chartUsuariosPanel.destroy(); } catch { }

    const labels = rows.map(r => r.u);
    const data = rows.map(r => r.total || 0);
    const max = Math.max(1, ...data);

    const isLight = document.documentElement && document.documentElement.getAttribute('data-theme') === 'light';
    const axisColor = isLight ? 'rgba(0,0,0,0.7)' : 'rgba(255,255,255,0.7)';
    const gridColor = isLight ? 'rgba(0,0,0,0.06)' : 'rgba(255,255,255,0.06)';

    chartUsuariosPanel = new Chart(el.getContext('2d'), {
      type: 'bar',
      data: {
        labels,
        datasets: [{
          label: 'Ventas por usuario',
          data,
          backgroundColor: (ctx) => {
            const { chart } = ctx;
            const { ctx: cctx, chartArea } = chart;
            if (!chartArea) return '#10b981';
            const g = cctx.createLinearGradient(chartArea.left, 0, chartArea.right, 0);
            g.addColorStop(0, '#10b981');
            g.addColorStop(1, '#34d399');
            return g;
          },
          borderColor: '#059669',
          borderWidth: 1,
          borderRadius: 4,
          barPercentage: 0.7,
          categoryPercentage: 0.8
        }]
      },
      options: {
        indexAxis: 'y',
        responsive: true,
        maintainAspectRatio: false,
        layout: { padding: { top: 5, right: 35, bottom: 5, left: 5 } },
        plugins: {
          legend: { display: false },
          tooltip: {
            enabled: true,
            backgroundColor: 'rgba(17,24,39,.95)',
            padding: 10,
            callbacks: {
              label: (item) => ` ${fmtARS(item.raw)}`
            }
          }
        },
        scales: {
          x: {
            display: true,
            beginAtZero: true,
            grid: { color: gridColor, drawBorder: false },
            ticks: {
              color: axisColor,
              font: { size: 10 },
              callback: (v) => fmtARS(v),
              maxTicksLimit: 5
            }
          },
          y: {
            display: true,
            grid: { display: false },
            ticks: {
              color: axisColor,
              font: { size: 11, weight: '600' }
            }
          }
        }
      }
    });
  }


  function renderTickets(tks) {
    const tbody = $('#st-tbody-modal') || $('#st-tbody'); if (!tbody) return;
    if (!tks.length) { tbody.innerHTML = `<tr><td colspan="5" style="padding:12px" class="muted">Sin tickets en el período</td></tr>`; return; }
    tbody.innerHTML = tks.map(t => {
      const rawM = String(t.metodo || t.metodo_pago || t.medio_pago || t.medio || '').toUpperCase();
      const displayM = normalizarMetodo(rawM) || rawM;
      return `
    <tr>
      <td>#${t.numero}</td>
      <td>${dateOnly(t.fecha_local || t.fecha || '')}</td>
      <td>${t.user || t.empleado || '—'}</td>
      <td>${displayM}</td>
      <td style="text-align:right">${fmtARS(t.total || t.monto || 0)}</td>
    </tr>
  `;
    }).join('');
  }

  async function renderStatsCajasMore(reset) {
    const tbody = document.getElementById('cajas-tbody-modal');
    if (!tbody) return;
    if (reset) {
      statsCajasRendered = 0;
      tbody.innerHTML = '';
    }
    if (!statsCajasRows || !statsCajasRows.length) {
      tbody.innerHTML = `<tr><td colspan="7" style="padding:12px" class="muted">Sin cierres de caja en el período</td></tr>`;
      return;
    }
    const start = statsCajasRendered;
    if (start >= statsCajasRows.length) return;
    const end = Math.min(start + statsCajasPageSize, statsCajasRows.length);
    const rows = [];
    for (let i = start; i < end; i++) {
      const c = statsCajasRows[i] || {};
      const iniRaw = c.inicio_local || c.inicio_at || '';
      const finRaw = c.fin_local || c.fin_at || '';
      const iniTxt = iniRaw ? formatCajaFecha(iniRaw) : '—';
      const finTxt = finRaw ? formatCajaFecha(finRaw) : '—';
      const ticketsNum = Number(c.tickets || 0) || 0;
      const totalNum = Number(c.total || 0) || 0;
      const totalTxt = totalNum > 0 ? fmtARS(totalNum) : fmtARS(0);
      rows.push(`
      <tr data-caja-id="${c.id}">
        <td>${c.id}</td>
        <td>${c.user || '—'}</td>
        <td>${iniTxt}</td>
        <td>${finTxt}</td>
        <td style="text-align:right">${ticketsNum.toLocaleString('es-AR')}</td>
        <td style="text-align:right" data-col="total">${totalTxt}</td>
        <td style="text-align:right; white-space:nowrap;">
          <button class="btn btn-sm" data-caja-id="${c.id}" data-action="tickets" aria-label="Ver tickets">Tickets</button>
          <button class="btn btn-sm primary" data-caja-id="${c.id}" data-action="detalle" aria-label="Ver detalle">Detalle</button>
        </td>
      </tr>`);
    }
    const html = rows.join('');
    if (start === 0) tbody.innerHTML = html;
    else tbody.insertAdjacentHTML('beforeend', html);
    statsCajasRendered = end;
    try {
      await refreshStatsCajasTotals();
    } catch { }
  }

  async function refreshStatsCajasTotals() {
    if (!Array.isArray(statsCajasRows) || !statsCajasRows.length) return;
    const tbody = document.getElementById('cajas-tbody-modal');
    if (!tbody) return;
    for (const c of statsCajasRows) {
      const idNum = Number(c.id || 0) || 0;
      const ticketsNum = Number(c.tickets || 0) || 0;
      const totalNum = Number(c.total || 0) || 0;
      if (!idNum || !ticketsNum || totalNum > 0) continue;
      let data = null;
      try {
        data = await httpJSON(`/api/caja/detalle/${encodeURIComponent(idNum)}`);
      } catch {
        data = null;
      }
      const totalApi = data && data.ok ? Number(data.total || 0) || 0 : 0;
      if (!totalApi) continue;
      c.total = totalApi;
      try {
        const cell = tbody.querySelector(`tr[data-caja-id="${idNum}"] td[data-col="total"]`);
        if (cell) cell.textContent = fmtARS(totalApi);
      } catch { }
    }
  }

  function getTicketHourLabel(t) {
    const raw = String(t.fecha_local || t.fecha || '').trim();
    const m = raw.match(/\d{2}:\d{2}/);
    if (m && m[0]) return m[0].slice(0, 2);
    try {
      const d = new Date(raw);
      if (!Number.isNaN(d.getTime())) return String(d.getHours()).padStart(2, '0');
    } catch { }
    return '';
  }

  function buildCajaTurnosFromTickets(tickets) {
    const map = new Map();
    for (const t of tickets || []) {
      const tid = Number(t.turno_id || t.turnoId || 0) || 0;
      if (!tid) continue;
      let g = map.get(tid);
      if (!g) {
        g = {
          turno_id: tid,
          inicio_iso: null,
          fin_iso: null,
          user: t.user || t.empleado || '—',
          count: 0,
          total: 0
        };
      }
      const raw = t.fecha_local || t.fecha || '';
      const d = raw ? new Date(raw) : new Date();
      const iso = d.toISOString();
      if (!g.inicio_iso || iso < g.inicio_iso) g.inicio_iso = iso;
      if (!g.fin_iso || iso > g.fin_iso) g.fin_iso = iso;
      g.count += 1;
      g.total += Number(t.total || t.monto || 0) || 0;
      map.set(tid, g);
    }
    return Array.from(map.values()).sort((a, b) => a.turno_id - b.turno_id);
  }

  function formatTurnoFechaHora(iso) {
    if (!iso) return '—';
    try {
      const d = new Date(iso);
      if (Number.isNaN(d.getTime())) return '—';
      return d.toLocaleString('es-AR', { dateStyle: 'short', timeStyle: 'short' });
    } catch {
      return '—';
    }
  }

  function updateTicketsModeButton() {
    const btn = document.getElementById('tickets-toggle-mode');
    if (!btn) return;
    const isTurnos = cajaTicketsMode === 'turnos';
    btn.textContent = isTurnos ? 'Ver todos los tickets' : 'Ver por turnos';
  }

  function updateHoraRangeSummary() {
    const el = document.getElementById('hora-range-summary');
    if (!el) return;
    const fromList = document.getElementById('hora-from-list');
    const toList = document.getElementById('hora-to-list');
    let vFrom = fromList ? String(fromList.dataset.selected || '').trim() : '';
    let vTo = toList ? String(toList.dataset.selected || '').trim() : '';
    if (!vFrom && cajaHoraFrom) vFrom = cajaHoraFrom;
    if (!vTo && cajaHoraTo) vTo = cajaHoraTo;
    let text = '';
    if (!vFrom && !vTo) {
      text = 'Mostrando todas las horas del día';
    } else if (vFrom && !vTo) {
      text = `Desde ${vFrom}:00 en adelante`;
    } else if (!vFrom && vTo) {
      text = `Hasta ${vTo}:00`;
    } else {
      if (vFrom > vTo) {
        const tmp = vFrom; vFrom = vTo; vTo = tmp;
      }
      text = `De ${vFrom}:00 a ${vTo}:00`;
    }
    el.textContent = text;
  }

  function applyCajaTicketsFilters() {
    const searchInput = document.getElementById('tickets-search');
    const userSelect = document.getElementById('tickets-user-filter');
    const q = searchInput ? String(searchInput.value || '').trim() : '';
    const userVal = userSelect ? String(userSelect.value || '').trim() : '';
    return (cajaTicketsAll || []).filter(t => {
      const numStr = String(t.numero || '');
      if (q && !numStr.startsWith(q)) return false;
      const userName = String(t.user || t.empleado || '').trim();
      if (userVal && userName !== userVal) return false;
      const turnoId = Number(t.turno_id || t.turnoId || 0) || 0;
      if (cajaTurnoFilterId && turnoId !== cajaTurnoFilterId) return false;
      const h = getTicketHourLabel(t);
      if (cajaHoraFrom && h && h < cajaHoraFrom) return false;
      if (cajaHoraTo && h && h > cajaHoraTo) return false;
      return true;
    });
  }

  function renderCajaTurnosTabla() {
    const list = document.getElementById('tickets-list');
    if (!list) return;
    const rows = cajaTurnosRows || [];
    if (!rows.length) {
      list.innerHTML = `<div class="muted" style="padding:12px;">Sin turnos para esta caja</div>`;
      return;
    }
    const body = rows.map(r => {
      const inicio = formatTurnoFechaHora(r.inicio_iso);
      const fin = formatTurnoFechaHora(r.fin_iso);
      const tickets = Number(r.count || 0);
      const total = Number(r.total || 0);
      return `
      <tr>
        <td>${r.turno_id}</td>
        <td>${r.user || '—'}</td>
        <td>${inicio}</td>
        <td>${fin}</td>
        <td style="text-align:right">${tickets.toLocaleString('es-AR')}</td>
        <td style="text-align:right">${fmtARS(total)}</td>
        <td>
          <button class="btn btn-sm" data-turno-id="${r.turno_id}" data-action="tickets-turno">Ver tickets</button>
          <button class="btn btn-sm primary" data-turno-id="${r.turno_id}" data-action="detalle-turno">Ver detalle</button>
        </td>
      </tr>`;
    }).join('');
    list.innerHTML = `
    <table class="tickets-table">
      <thead>
        <tr>
          <th>Turno</th>
          <th>Usuario</th>
          <th>Inicio</th>
          <th>Fin</th>
          <th style="text-align:right">Tickets</th>
          <th style="text-align:right">Total</th>
          <th>Acciones</th>
        </tr>
      </thead>
      <tbody id="tickets-tbody-turnos">
        ${body}
      </tbody>
    </table>`;
    const tbody = document.getElementById('tickets-tbody-turnos');
    if (tbody && !tbody.dataset.bound) {
      tbody.dataset.bound = '1';
      tbody.addEventListener('click', async ev => {
        const btn = ev.target.closest('button[data-turno-id][data-action]');
        if (!btn) return;
        const tid = Number(btn.getAttribute('data-turno-id') || 0);
        if (!tid) return;
        const action = btn.getAttribute('data-action');
        if (action === 'tickets-turno') {
          cajaTicketsMode = 'tickets';
          cajaTurnoFilterId = tid;
          updateTicketsModeButton();
          renderCajaTicketsTabla(true);
        } else if (action === 'detalle-turno') {
          await openTurnoDetalleDesdeStats(tid);
        }
      });
    }
  }

  function renderCajaTicketsMore() {
    const tbody = document.getElementById('tickets-tbody-caja');
    if (!tbody) return;
    if (!cajaTicketsFiltered || !cajaTicketsFiltered.length) return;
    const start = cajaTicketsRendered;
    if (start >= cajaTicketsFiltered.length) return;
    const end = Math.min(start + cajaTicketsPageSize, cajaTicketsFiltered.length);
    const rows = [];
    for (let i = start; i < end; i++) {
      const t = cajaTicketsFiltered[i] || {};
      const pago = String(t.metodo_pago || t.metodo || t.medio_pago || t.medio || '').toUpperCase();
      const total = Number(t.total || t.monto || 0) || 0;
      const fecha = t.fecha_local || t.fecha || '';
      const user = t.user || t.empleado || '—';
      rows.push(`
      <tr class="row-ticket" data-num="${t.numero}" tabindex="0">
        <td class="t-id">#${t.numero}</td>
        <td>${fecha}</td>
        <td style="max-width:120px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${user}</td>
        <td class="pago-cell" style="max-width:90px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${pago || '—'}</td>
        <td class="venta-cell">Ticket</td>
        <td class="total-cell" style="text-align:right">${fmtARS(total)}</td>
      </tr>`);
    }
    const html = rows.join('');
    if (start === 0) tbody.innerHTML = html;
    else tbody.insertAdjacentHTML('beforeend', html);
    cajaTicketsRendered = end;
  }

  async function openTurnoDetalleDesdeStats(turnoId) {
    const idNum = Number(turnoId || 0);
    if (!idNum) return;
    let data = null;
    try {
      data = await httpJSON(`/api/admin/turnos/${idNum}/detalle`);
    } catch {
      data = null;
    }
    if (!data) {
      const medios = { efectivo: { cant: 0, suma: 0 }, debito: { cant: 0, suma: 0 }, qr: { cant: 0, suma: 0 }, otros: { cant: 0, suma: 0 } };
      let total = 0;
      for (const t of cajaTicketsAll || []) {
        const tid = Number(t.turno_id || t.turnoId || 0) || 0;
        if (tid !== idNum) continue;
        const montoTicket = Number(t.total || t.monto || 0) || 0;
        const pagos = Array.isArray(t.pagos) ? t.pagos : [];
        if (pagos.length) {
          let sumPagos = 0;
          for (const p of pagos) {
            const mNorm = normalizarMetodo(p && (p.metodo || p.medio));
            const monto = Number(p && p.monto || 0) || 0;
            if (!mNorm || !monto) continue;
            sumPagos += monto;
            let bucket = '';
            if (mNorm === 'EFECTIVO') bucket = 'efectivo';
            else if (mNorm === 'CLOVER') bucket = 'debito';
            else if (mNorm === 'MERCADOPAGO') bucket = 'qr';
            else bucket = 'otros';
            medios[bucket].cant += 1;
            medios[bucket].suma += monto;
          }
          if (sumPagos) total += sumPagos;
        } else {
          const m = String(t.metodo || t.metodo_pago || t.medio_pago || t.medio || '').toLowerCase();
          let bucket = '';
          if (m.includes('efect')) bucket = 'efectivo';
          else if (m.includes('deb') || m.includes('tarj') || m.includes('clover')) bucket = 'debito';
          else if (m.includes('qr') || m.includes('mp') || m.includes('mercado')) bucket = 'qr';
          else bucket = 'otros';
          medios[bucket].cant += 1;
          medios[bucket].suma += montoTicket;
          total += montoTicket;
        }
      }
      data = { medios, total, inicio_local: null, fin_local: null };
    }
    ensureCajaDetalleStyles();
    try {
      const prev = document.getElementById('turno-detalle-wrap');
      if (prev && prev.parentNode) prev.parentNode.removeChild(prev);
    } catch { }
    const medios = data.medios || {};
    const total = Number(data.total || 0);
    const inicio = data.inicio_local || '—';
    const fin = data.fin_local || '—';
    const wrap = document.createElement('div');
    wrap.id = 'turno-detalle-wrap';
    wrap.className = 'cm-backdrop';
    wrap.innerHTML = `
    <div class="cm-card" role="dialog" aria-modal="true" aria-label="Detalle de turno">
      <div class="cm-hd">
        <div class="cm-title">Detalle turno #${idNum}</div>
        <button id="turno-detalle-close" class="cm-btn">✕</button>
      </div>
      <div class="cm-bd">
        <div class="cm-grid">
          <div class="cm-row"><div class="cm-k">Inicio</div><div class="cm-v">${inicio}</div></div>
          <div class="cm-row"><div class="cm-k">Fin</div><div class="cm-v">${fin}</div></div>
        </div>
        <table class="cm-table">
          <tbody>
            <tr><td>Efectivo</td><td>${medios.efectivo ? medios.efectivo.cant : 0} ops • ${fmtARS(medios.efectivo ? medios.efectivo.suma : 0)}</td></tr>
            <tr><td>Clover</td><td>${medios.debito ? medios.debito.cant : 0} ops • ${fmtARS(medios.debito ? medios.debito.suma : 0)}</td></tr>
            <tr><td>MercadoPago</td><td>${medios.qr ? medios.qr.cant : 0} ops • ${fmtARS(medios.qr ? medios.qr.suma : 0)}</td></tr>
            <tr><td>Otros</td><td>${medios.otros ? medios.otros.cant : 0} ops • ${fmtARS(medios.otros ? medios.otros.suma : 0)}</td></tr>
            <tr><td class="cm-total">TOTAL</td><td class="cm-total">${fmtARS(total)}</td></tr>
          </tbody>
        </table>
      </div>
      <div class="cm-ft">
        <button id="turno-detalle-ok" class="cm-btn primary">Cerrar</button>
      </div>
    </div>`;
    document.body.appendChild(wrap);
    const close = () => {
      try { wrap.remove(); } catch { }
    };
    document.getElementById('turno-detalle-close')?.addEventListener('click', close);
    document.getElementById('turno-detalle-ok')?.addEventListener('click', close);
    wrap.addEventListener('click', (e) => { if (e.target === wrap) close(); });
  }

  async function openTicketDetalleDesdeStats(numero) {
    const n = Number(numero || 0);
    if (!n) return;
    let data = null;
    try {
      data = await httpJSON(`/api/tickets/${encodeURIComponent(n)}`);
    } catch {
      data = null;
    }
    if (!data) return;
    ensureCajaDetalleStyles();
    try {
      const prev = document.getElementById('ticket-detalle-wrap');
      if (prev && prev.parentNode) prev.parentNode.removeChild(prev);
    } catch { }
    const items = Array.isArray(data.items) ? data.items : [];
    const totalTicket = items.reduce((s, it) => {
      const precio = Number(it.precio || 0) || 0;
      const qty = Number(it.qty || it.cantidad || 0) || 0;
      return s + (precio * qty);
    }, 0) || Number(data.total || data.total_venta || 0) || 0;
    const rows = items.length ? items.map(it => {
      const codigo = String(it.codigo || '').toUpperCase();
      const nombre = it.nombre || it.producto_nombre || '';
      const qty = Number(it.qty || it.cantidad || 0) || 0;
      const precio = Number(it.precio || 0) || 0;
      const sub = precio * qty;
      const nameHtml = `<span style="flex:0 0 auto;">${nombre}</span>`;
      const unitHtml = fmtARS(precio);
      const subHtml = `<span>${fmtARS(sub)}</span>`;
      return `
      <div class="ticket-row ticket-grid">
        <div class="col code">${codigo}</div>
        <div class="col name">${nameHtml}</div>
        <div class="col del"></div>
        <div class="col qty">${qty.toLocaleString('es-AR')}</div>
        <div class="col unit">${unitHtml}</div>
        <div class="col sub">${subHtml}</div>
      </div>`;
    }).join('') : `<div class="ticket-empty">Sin ítems</div>`;
    const wrap = document.createElement('div');
    wrap.id = 'ticket-detalle-wrap';
    wrap.className = 'cm-backdrop';
    const fechaTxt = data.fecha_local || data.fecha || '—';
    const userTxt = data.user || data.empleado || '—';
    const totalTxt = fmtARS(totalTicket);
    wrap.innerHTML = `
    <div class="cm-card" role="dialog" aria-modal="true" aria-label="Detalle de ticket" style="width:90vw;height:90vh;display:flex;flex-direction:column;">
      <div class="cm-hd">
        <div class="cm-title">Ticket #${data.numero || n}</div>
        <button id="ticket-detalle-close" class="cm-btn">✕</button>
      </div>
      <div class="cm-bd" style="flex:1 1 auto;min-height:0;display:flex;flex-direction:column;overflow:hidden;">
        <div style="display:flex;gap:8px;align-items:flex-start;margin-bottom:10px;">
          <div class="cm-row" style="flex:1;min-height:auto;padding:6px 12px;display:flex;flex-direction:column;gap:2px;line-height:1.2;">
            <div class="cm-k" style="opacity:.7;font-size:14px;">Fecha</div>
            <div class="cm-v" style="font-weight:700;font-size:18px;">${fechaTxt}</div>
          </div>
          <div class="cm-row" style="flex:1;min-height:auto;padding:6px 12px;display:flex;flex-direction:column;gap:2px;line-height:1.2;">
            <div class="cm-k" style="opacity:.7;font-size:14px;">Usuario</div>
            <div class="cm-v" style="font-weight:700;font-size:18px;">${userTxt}</div>
          </div>
          <div class="cm-row" style="flex:1;min-height:auto;padding:6px 12px;display:flex;flex-direction:column;gap:2px;line-height:1.2;">
            <div class="cm-k" style="opacity:.7;font-size:14px;">Total</div>
            <div class="cm-v" style="font-weight:800;font-size:18px;">${totalTxt}</div>
          </div>
        </div>
        <div style="flex:1 1 auto;min-height:0;overflow:auto;">
          <div class="ticket-wrap" style="margin-top:0;width:100%;max-width:100%;min-width:0;">
            <div class="ticket-header ticket-grid">
              <div class="col code">CODIGO</div>
              <div class="col name">PRODUCTO</div>
              <div class="col del"></div>
              <div class="col qty">CANTIDAD</div>
              <div class="col unit">PRECIO</div>
              <div class="col sub">SUBTOTAL</div>
            </div>
            <div class="ticket-lines">
              ${rows}
            </div>
          </div>
        </div>
      </div>
      <div class="cm-ft">
        <button id="ticket-detalle-ok" class="cm-btn primary">Cerrar</button>
      </div>
    </div>`;
    document.body.appendChild(wrap);
    try {
      statsModalZIndex += 2;
      wrap.style.setProperty('z-index', String(statsModalZIndex), 'important');
      const card = wrap.querySelector('.cm-card');
      if (card) {
        card.style.setProperty('z-index', String(statsModalZIndex + 1), 'important');
      }
    } catch { }
    const close = () => { try { wrap.remove(); } catch { } };
    document.getElementById('ticket-detalle-close')?.addEventListener('click', close);
    document.getElementById('ticket-detalle-ok')?.addEventListener('click', close);
    wrap.addEventListener('click', (e) => { if (e.target === wrap) close(); });
  }

  function renderCajaTicketsTabla(reset) {
    const list = document.getElementById('tickets-list');
    if (!list) return;
    if (cajaTicketsMode === 'turnos') {
      renderCajaTurnosTabla();
      updateTicketsModeButton();
      return;
    }
    if (reset) cajaTicketsRendered = 0;
    cajaTicketsFiltered = applyCajaTicketsFilters();
    list.innerHTML = `
    <table class="tickets-table">
      <thead>
        <tr>
          <th>N°</th>
          <th>Fecha</th>
          <th style="width:120px">Usuario</th>
          <th style="width:90px">Pago</th>
          <th>Venta</th>
          <th style="text-align:right">Total</th>
        </tr>
      </thead>
      <tbody id="tickets-tbody-caja">
        <tr><td colspan="6" style="padding:12px">Cargando…</td></tr>
      </tbody>
    </table>`;
    const tbody = document.getElementById('tickets-tbody-caja');
    if (!cajaTicketsFiltered || !cajaTicketsFiltered.length) {
      if (tbody) tbody.innerHTML = `<tr><td colspan="6" style="padding:12px" class="muted">Sin tickets para los filtros seleccionados</td></tr>`;
      return;
    }
    renderCajaTicketsMore();
    const tbodyEl = document.getElementById('tickets-tbody-caja');
    if (tbodyEl && !tbodyEl.dataset.bound) {
      tbodyEl.dataset.bound = '1';
      tbodyEl.addEventListener('click', async (ev) => {
        const tr = ev.target.closest('tr.row-ticket');
        if (!tr) return;
        const num = tr.getAttribute('data-num');
        if (!num) return;
        await openTicketDetalleDesdeStats(num);
      });
      tbodyEl.addEventListener('keydown', async (ev) => {
        if (ev.key !== 'Enter') return;
        const tr = ev.target.closest('tr.row-ticket');
        if (!tr) return;
        ev.preventDefault();
        const num = tr.getAttribute('data-num');
        if (!num) return;
        await openTicketDetalleDesdeStats(num);
      });
    }
  }

  function bindCajaTicketsFilters() {
    const list = document.getElementById('tickets-list');
    const searchInput = document.getElementById('tickets-search');
    const userSelect = document.getElementById('tickets-user-filter');
    const verTodos = document.getElementById('tickets-ver-todos');
    const hourButton = document.getElementById('tickets-hour-filter');
    const toggleMode = document.getElementById('tickets-toggle-mode');
    if (searchInput && !searchInput.dataset.bound) {
      searchInput.dataset.bound = '1';
      searchInput.addEventListener('input', () => renderCajaTicketsTabla(true));
    }
    if (userSelect && !userSelect.dataset.bound) {
      userSelect.dataset.bound = '1';
      userSelect.addEventListener('change', () => renderCajaTicketsTabla(true));
    }
    if (hourButton && !hourButton.dataset.bound) {
      hourButton.dataset.bound = '1';
      hourButton.addEventListener('click', () => {
        openHoraRangeModal();
      });
    }
    if (toggleMode && !toggleMode.dataset.bound) {
      toggleMode.dataset.bound = '1';
      toggleMode.addEventListener('click', () => {
        if (cajaTicketsMode === 'tickets') {
          cajaTicketsMode = 'turnos';
          cajaTurnoFilterId = null;
          renderCajaTurnosTabla();
        } else {
          cajaTicketsMode = 'tickets';
          cajaTurnoFilterId = null;
          renderCajaTicketsTabla(true);
        }
        updateTicketsModeButton();
      });
    }
    if (verTodos && !verTodos.dataset.bound) {
      verTodos.dataset.bound = '1';
      verTodos.addEventListener('click', () => {
        cajaTicketsPageSize = 100000;
        renderCajaTicketsTabla(true);
      });
    }
    if (list && !list.dataset.bound) {
      list.dataset.bound = '1';
      list.addEventListener('scroll', () => {
        try {
          const nearBottom = (list.scrollTop + list.clientHeight) >= (list.scrollHeight - 48);
          if (nearBottom) renderCajaTicketsMore();
        } catch { }
      });
    }
  }

  function openCajaTicketsModalElement() {
    const modal = document.getElementById('tickets-modal');
    if (!modal) return;
    modal.classList.remove('hidden');
    modal.classList.add('show');
    modal.style.display = 'flex';
    modal.setAttribute('aria-hidden', 'false');
    const bd = modal.querySelector('.modal-backdrop');
    if (bd) {
      bd.style.display = 'block';
      bd.style.pointerEvents = 'auto';
    }
  }

  function openHoraRangeModal() {
    const modal = document.getElementById('hora-range-modal');
    if (!modal) return;
    const fromList = document.getElementById('hora-from-list');
    const toList = document.getElementById('hora-to-list');
    const fromValue = document.getElementById('hora-from-value');
    const toValue = document.getElementById('hora-to-value');
    if (fromList && !fromList.dataset.built) {
      fromList.dataset.built = '1';
      let html = '';
      for (let h = 0; h < 24; h++) {
        const v = String(h).padStart(2, '0');
        html += `<button type="button" class="btn btn-sm" style="width:100%;font-variant-numeric:tabular-nums;justify-content:flex-start;" data-hour="${v}">${v}:00</button>`;
      }
      fromList.innerHTML = html;
      fromList.addEventListener('click', e => {
        const target = e.target.closest('button[data-hour]');
        if (!target) return;
        const current = String(target.getAttribute('data-hour') || '').padStart(2, '0');
        fromList.dataset.selected = current;
        const buttons = fromList.querySelectorAll('button[data-hour]');
        for (const b of buttons) {
          b.classList.toggle('primary', b === target);
        }
        if (fromValue) fromValue.textContent = `${current}:00`;
        updateHoraRangeSummary();
      });
    }
    if (toList && !toList.dataset.built) {
      toList.dataset.built = '1';
      let html = '';
      for (let h = 0; h < 24; h++) {
        const v = String(h).padStart(2, '0');
        html += `<button type="button" class="btn btn-sm" style="width:100%;font-variant-numeric:tabular-nums;justify-content:flex-start;" data-hour="${v}">${v}:00</button>`;
      }
      toList.innerHTML = html;
      toList.addEventListener('click', e => {
        const target = e.target.closest('button[data-hour]');
        if (!target) return;
        const current = String(target.getAttribute('data-hour') || '').padStart(2, '0');
        toList.dataset.selected = current;
        const buttons = toList.querySelectorAll('button[data-hour]');
        for (const b of buttons) {
          b.classList.toggle('primary', b === target);
        }
        if (toValue) toValue.textContent = `${current}:00`;
        updateHoraRangeSummary();
      });
    }
    if (fromList) {
      const val = cajaHoraFrom || '';
      fromList.dataset.selected = val;
      const buttons = fromList.querySelectorAll('button[data-hour]');
      for (const b of buttons) {
        const hv = String(b.getAttribute('data-hour') || '');
        b.classList.toggle('primary', hv === val);
      }
      if (fromValue) {
        fromValue.textContent = val ? `${val}:00` : '--:--';
      }
    }
    if (toList) {
      const val = cajaHoraTo || '';
      toList.dataset.selected = val;
      const buttons = toList.querySelectorAll('button[data-hour]');
      for (const b of buttons) {
        const hv = String(b.getAttribute('data-hour') || '');
        b.classList.toggle('primary', hv === val);
      }
      if (toValue) {
        toValue.textContent = val ? `${val}:00` : '--:--';
      }
    }
    updateHoraRangeSummary();
    modal.classList.remove('hidden');
    modal.setAttribute('aria-hidden', 'false');
    try { modal.style.display = 'flex'; } catch { }
    const bd = modal.querySelector('.modal-backdrop');
    if (bd) {
      bd.style.display = 'block';
      bd.style.pointerEvents = 'auto';
    }
  }

  function closeHoraRangeModal() {
    const modal = document.getElementById('hora-range-modal');
    if (!modal) return;
    modal.classList.add('hidden');
    modal.setAttribute('aria-hidden', 'true');
    try { modal.style.display = 'none'; } catch { }
    const bd = modal.querySelector('.modal-backdrop');
    if (bd) {
      bd.style.display = 'none';
      bd.style.pointerEvents = 'none';
    }
  }

  function closeCajaTicketsModalElement() {
    const modal = document.getElementById('tickets-modal');
    if (!modal) return;
    modal.classList.add('hidden');
    modal.classList.remove('show');
    modal.style.display = 'none';
    modal.setAttribute('aria-hidden', 'true');
    const bd = modal.querySelector('.modal-backdrop');
    if (bd) {
      bd.style.display = 'none';
      bd.style.pointerEvents = 'none';
    }
  }

  async function openCajaTickets(cajaId) {
    const idNum = Number(cajaId || 0);
    if (!idNum) return;
    let tickets = [];
    let cajaDetalle = null;
    try {
      const data = await httpJSON(`/api/caja/tickets/${encodeURIComponent(idNum)}`);
      tickets = Array.isArray(data) ? data : (Array.isArray(data?.tickets) ? data.tickets : []);
    } catch {
      tickets = [];
    }
    try {
      const det = await httpJSON(`/api/caja/detalle/${encodeURIComponent(idNum)}`);
      if (det && det.ok && det.caja) {
        cajaDetalle = det;
      }
    } catch {
      cajaDetalle = null;
    }
    if (!tickets || !tickets.length) {
      tickets = [];
    }
    const posModal = document.getElementById('tickets-modal');
    const list = document.getElementById('tickets-list');
    if (!posModal || !list) {
      renderTickets(tickets);
      const modal = document.getElementById('modal-tickets');
      if (modal) {
        const title = modal.querySelector('.modal-header h3');
        if (title) title.textContent = `Tickets de la caja ${idNum}`;
        openModal(modal);
      }
      return;
    }
    cajaTicketsCurrentId = idNum;
    cajaTicketsAll = (tickets || []).map(t => ({
      ...t,
      fecha_local: t.fecha_local || t.fecha || '',
      user: t.user || t.empleado || '—'
    }));
    const totalTicketsCaja = cajaTicketsAll.reduce((s, t) => s + (Number(t.total || t.monto || 0) || 0), 0);
    cajaTurnosRows = buildCajaTurnosFromTickets(cajaTicketsAll);
    cajaTicketsMode = 'tickets';
    cajaTurnoFilterId = null;
    updateTicketsModeButton();
    const searchInput = document.getElementById('tickets-search');
    const userSelect = document.getElementById('tickets-user-filter');
    if (searchInput) searchInput.value = '';
    if (userSelect) {
      const users = Array.from(new Set((cajaTicketsAll || []).map(t => String(t.user || t.empleado || '').trim()).filter(Boolean))).sort((a, b) => a.localeCompare(b, 'es-AR'));
      userSelect.innerHTML = `<option value="">Todos los usuarios</option>` + users.map(u => `<option value="${u}">${u}</option>`).join('');
    }
    bindCajaTicketsFilters();
    renderCajaTicketsTabla(true);
    const titleEl = posModal.querySelector('#tickets-title');
    if (titleEl) titleEl.textContent = `Tickets de la caja ${idNum}`;
    const subtitleEl = posModal.querySelector('#tickets-subtitle');
    if (subtitleEl) {
      if (cajaDetalle && cajaDetalle.caja) {
        const caja = cajaDetalle.caja;
        const inicio = caja.inicio_local || caja.inicio_at || '—';
        const fin = caja.fin_local || caja.fin_at || '—';
        const totalServer = Number(cajaDetalle.total || 0) || 0;
        const total = totalServer > 0 ? totalServer : totalTicketsCaja;
        subtitleEl.innerHTML = `
        <div style="display:flex;flex-wrap:wrap;gap:6px;font-size:13px;opacity:.9;">
          <span style="display:inline-flex;align-items:center;gap:6px;padding:4px 10px;border-radius:999px;border:1px solid var(--border);background:color-mix(in oklab, var(--accent) 6%, transparent);">
            <span style="font-weight:600;opacity:.8;">Inicio</span>
            <span>${inicio}</span>
          </span>
          <span style="display:inline-flex;align-items:center;gap:6px;padding:4px 10px;border-radius:999px;border:1px solid var(--border);background:color-mix(in oklab, var(--accent) 6%, transparent);">
            <span style="font-weight:600;opacity:.8;">Cierre</span>
            <span>${fin}</span>
          </span>
          <span style="display:inline-flex;align-items:center;gap:6px;padding:4px 10px;border-radius:999px;border:1px solid var(--border);background:color-mix(in oklab, var(--primary) 8%, transparent);">
            <span style="font-weight:600;opacity:.8;">Total de caja</span>
            <span style="font-variant-numeric:tabular-nums;font-weight:700;">${fmtARS(total)}</span>
          </span>
        </div>`;
      } else {
        subtitleEl.textContent = '';
      }
    }
    openCajaTicketsModalElement();
  }

  function ensureCajaDetalleStyles() {
    if (document.getElementById('caja-detalle-styles')) return;
    const style = document.createElement('style');
    style.id = 'caja-detalle-styles';
    style.textContent = `
    .cm-backdrop{position:fixed;inset:0;background:rgba(17,24,39,.35);display:flex;align-items:center;justify-content:center;}
    .cm-card{width:min(720px,94vw);background:var(--panel);color:var(--text);border:1px solid var(--border);border-radius:16px;box-shadow:var(--shadow-1);overflow:hidden}
    .cm-hd{display:flex;align-items:center;justify-content:space-between;padding:14px 18px;border-bottom:1px solid var(--border);background:color-mix(in oklab, var(--panel) 96%, white 4%)}
    .cm-title{font-size:18px;font-weight:900}
    .cm-bd{padding:16px;display:grid;gap:12px}
    .cm-grid{display:grid;grid-template-columns:1fr 1fr;gap:10px}
    .cm-row{display:flex;align-items:center;justify-content:space-between;padding:10px 12px;background:color-mix(in oklab, var(--panel) 96%, white 4%);border:1px solid var(--border);border-radius:12px}
    .cm-k{opacity:.8}
    .cm-v{font-weight:800}
    .cm-table{width:100%;border-collapse:separate;border-spacing:0 6px}
    .cm-table tr td{background:color-mix(in oklab, var(--panel) 96%, white 4%);border:1px solid var(--border);padding:10px 12px}
    .cm-table tr td:first-child{border-top-left-radius:10px;border-bottom-left-radius:10px}
    .cm-table tr td:last-child{text-align:right;font-weight:800;border-top-right-radius:10px;border-bottom-right-radius:10px}
    .cm-total{font-size:22px;font-weight:900;color:#fff}
    [data-theme="light"] .cm-total{color:#000}
    [data-theme="light"] .cm-btn.primary{color:#000}
    [data-theme="light"] .cm-btn.danger{color:#000}
    .cm-ft{display:flex;gap:10px;justify-content:flex-end;padding:12px 16px;border-top:1px solid var(--border);background:color-mix(in oklab, var(--panel) 96%, white 4%)}
    .cm-btn{padding:10px 14px;border-radius:12px;border:1px solid var(--border);background:transparent;color:var(--text);font-weight:800;cursor:pointer}
    .cm-btn.primary{background:var(--primary);border-color:color-mix(in oklab, var(--primary) 60%, black 4%);color:#fff}
    .cm-btn.danger{background:var(--danger);border-color:color-mix(in oklab, var(--danger) 60%, black 6%);color:#fff}
    :root:not([data-theme="light"]) .cm-backdrop{background:rgba(0,0,0,.55)}
    :root:not([data-theme="light"]) .cm-card{background:#101218;color:#fff;border:1px solid rgba(255,255,255,.12);box-shadow:0 18px 60px rgba(0,0,0,.45)}
    :root:not([data-theme="light"]) .cm-hd{border-bottom:1px solid rgba(255,255,255,.08)}
    :root:not([data-theme="light"]) .cm-row{background:rgba(255,255,255,.04);border:1px solid rgba(255,255,255,.06)}
    :root:not([data-theme="light"]) .cm-ft{border-top:1px solid rgba(255,255,255,.08)}
    :root:not([data-theme="light"]) .cm-table tr td{background:rgba(255,255,255,.04);border:1px solid rgba(255,255,255,.06)}
  `;
    document.head.appendChild(style);
  }

  async function openStatsDayDetalle(day) {
    if (!day) return;
    let meta = modalDiaMetaByDay && modalDiaMetaByDay[day] ? modalDiaMetaByDay[day] : null;
    let pair = Array.isArray(modalDiaPairs) ? modalDiaPairs.find(p => p.day === day) : null;
    const ticketsList = Array.isArray(lastFilteredTickets) ? lastFilteredTickets.filter(t => ticketDayKey(t) === day) : [];
    if (ticketsList.length) {
      const ticketsCount = ticketsList.length;
      const ventasSum = ticketsList.reduce((s, t) => s + (Number(t.total || t.monto || 0) || 0), 0);
      let gananciasSum = 0;
      try {
        const details = await Promise.all(
          ticketsList.map(t => httpJSON(`/api/tickets/${t.numero}`)).map(p => p.catch(() => null))
        );
        for (const d of details) {
          if (!d || !Array.isArray(d.items)) continue;
          let gainTicket = 0;
          for (const it of d.items) {
            const qty = Number(it.qty || it.cantidad || 0);
            const costo = Number(it.costo || 0);
            const mpct = Number(it.margen_pct || 0);
            if (qty > 0) {
              let gain = 0;
              const pu = Number(it.precio || 0);
              if (costo > 0 && mpct > 0) {
                gain = (costo * (mpct / 100)) * qty;
              } else if (costo > 0 && pu > 0) {
                gain = (pu - costo) * qty;
              }
              if (gain > 0) gainTicket += gain;
            }
          }
          if (gainTicket > 0) gananciasSum += gainTicket;
        }
      } catch { }
      const methodsMap = new Map();
      for (const t of ticketsList) {
        const total = Number(t.total || t.monto || 0) || 0;
        const rawMetodo = t.metodo || t.metodo_pago || t.medio_pago || t.medio || '';
        const pagos = Array.isArray(t.pagos) ? t.pagos : [];
        if (pagos.length) {
          for (const p of pagos) {
            const mNorm = normalizarMetodo(p && (p.metodo || p.medio));
            const monto = Number(p && p.monto || 0) || 0;
            if (!mNorm || !monto) continue;
            let info = methodsMap.get(mNorm);
            if (!info) {
              info = { tickets: 0, total: 0 };
              methodsMap.set(mNorm, info);
            }
            info.tickets += 1;
            info.total += monto;
          }
        } else {
          const mNorm = normalizarMetodo(rawMetodo);
          if (!mNorm || !total) continue;
          let info = methodsMap.get(mNorm);
          if (!info) {
            info = { tickets: 0, total: 0 };
            methodsMap.set(mNorm, info);
          }
          info.tickets += 1;
          info.total += total;
        }
      }
      const methodsArr = Array.from(methodsMap.entries()).map(([mKey, info]) => ({
        method: mKey,
        tickets: Number(info.tickets || 0) || 0,
        total: Number(info.total || 0) || 0
      })).sort((a, b) => b.total - a.total);
      const baseMeta = meta || {};
      let cajasCount = Number(baseMeta.cajas || 0) || 0;
      if (!cajasCount) {
        try {
          const from = LAST_STATS_FROM_TS ? new Date(LAST_STATS_FROM_TS).toISOString().slice(0, 10) : '';
          const to = LAST_STATS_TO_TS ? new Date(LAST_STATS_TO_TS).toISOString().slice(0, 10) : '';
          let url = '/api/stats/cajas';
          if (from && to) {
            url += `?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}`;
          }
          let list = await httpJSON(url);
          if (!Array.isArray(list)) list = [];
          for (const c of list) {
            const dk = cajaDayKey(c);
            if (!dk) continue;
            if (dk === day) {
              cajasCount += 1;
            }
          }
        } catch { }
      }
      meta = {
        tickets: ticketsCount,
        cajas: cajasCount,
        methods: methodsArr
      };
      if (!pair) {
        pair = { day, ventas: ventasSum, total: ventasSum, ganancias: gananciasSum };
      } else if (pair.ventas == null && pair.total == null) {
        pair.ventas = ventasSum;
        pair.total = ventasSum;
        if (!pair.ganancias) pair.ganancias = gananciasSum;
      }
    }
    const ventas = pair ? Number((pair.ventas != null ? pair.ventas : pair.total) || 0) || 0 : 0;
    const ganancias = pair ? Number(pair.ganancias || 0) || 0 : 0;
    const tickets = meta ? Number(meta.tickets || 0) || 0 : 0;
    const cajas = meta ? Number(meta.cajas || 0) || 0 : 0;
    const methods = meta && Array.isArray(meta.methods) ? meta.methods : [];
    ensureCajaDetalleStyles();
    try {
      const prev = document.getElementById('stats-dia-detalle-wrap');
      if (prev && prev.parentNode) prev.parentNode.removeChild(prev);
    } catch { }
    const wrap = document.createElement('div');
    wrap.id = 'stats-dia-detalle-wrap';
    wrap.className = 'cm-backdrop';
    const fechaTxt = dateOnly(day);
    const rows = methods.length
      ? methods.map(m => `<tr><td>${m.method}</td><td style="text-align:right">${fmtARS(m.total || 0)}</td></tr>`).join('')
      : `<tr><td colspan="2" style="padding:10px" class="muted">Sin movimientos por método de pago</td></tr>`;
    wrap.innerHTML = `
    <div class="cm-card" role="dialog" aria-modal="true" aria-label="Detalle del día">
      <div class="cm-hd">
        <div class="cm-title">Detalle del día ${fechaTxt}</div>
        <button id="stats-dia-detalle-close" class="cm-btn">✕</button>
      </div>
      <div class="cm-bd">
        <div class="cm-grid">
          <div class="cm-row"><div class="cm-k">Fecha</div><div class="cm-v">${fechaTxt}</div></div>
          <div class="cm-row"><div class="cm-k">Tickets</div><div class="cm-v">${tickets.toLocaleString('es-AR')}</div></div>
          <div class="cm-row"><div class="cm-k">Cajas</div><div class="cm-v">${cajas.toLocaleString('es-AR')}</div></div>
          <div class="cm-row"><div class="cm-k">Ventas</div><div class="cm-v">${fmtARS(ventas)}</div></div>
          <div class="cm-row"><div class="cm-k">Ganancias</div><div class="cm-v">${fmtARS(ganancias)}</div></div>
        </div>
        <table class="cm-table">
          <tbody>
            <tr>
              <td>Método</td>
              <td style="text-align:right">Total</td>
            </tr>
            ${rows}
          </tbody>
        </table>
      </div>
      <div class="cm-ft">
        <button id="stats-dia-detalle-ok" class="cm-btn primary">Cerrar</button>
      </div>
    </div>`;
    document.body.appendChild(wrap);
    try {
      statsModalZIndex += 2;
      wrap.style.setProperty('z-index', String(statsModalZIndex), 'important');
      const card = wrap.querySelector('.cm-card');
      if (card) {
        card.style.setProperty('z-index', String(statsModalZIndex + 1), 'important');
      }
    } catch { }
    const close = () => {
      try { wrap.remove(); } catch { }
    };
    document.getElementById('stats-dia-detalle-close')?.addEventListener('click', close);
    document.getElementById('stats-dia-detalle-ok')?.addEventListener('click', close);
    wrap.addEventListener('click', e => { if (e.target === wrap) close(); });
  }

  async function openCajaDetalleModal(cajaId) {
    const idNum = Number(cajaId || 0);
    if (!idNum) return;
    let apiDetalle = null;
    let apiTickets = null;
    try {
      apiDetalle = await httpJSON(`/api/caja/detalle/${encodeURIComponent(idNum)}`);
    } catch {
      apiDetalle = null;
    }
    try {
      apiTickets = await httpJSON(`/api/caja/tickets/${encodeURIComponent(idNum)}`);
    } catch {
      apiTickets = null;
    }
    let caja = null;
    if (apiDetalle && apiDetalle.ok && apiDetalle.caja) {
      caja = apiDetalle.caja;
    }
    const tickets = Array.isArray(apiTickets?.tickets)
      ? apiTickets.tickets
      : (Array.isArray(apiTickets) ? apiTickets : []);
    if (!caja) {
      const fromStats = (statsCajasRows || []).find(c => Number(c.id) === idNum);
      if (fromStats) {
        caja = {
          id: fromStats.id,
          user_name: fromStats.user || null,
          inicio_local: fromStats.inicio_local || fromStats.inicio_at || null,
          fin_local: fromStats.fin_local || fromStats.fin_at || null
        };
      } else {
        caja = { id: idNum };
      }
    }
    const medios = {
      efectivo: { cant: 0, suma: 0 },
      debito: { cant: 0, suma: 0 },
      qr: { cant: 0, suma: 0 },
      virtual: { cant: 0, suma: 0 },
      diarios: { cant: 0, suma: 0 },
      otros: { cant: 0, suma: 0 }
    };
    let total = 0;
    for (const t of tickets) {
      const kRaw = String(t.metodo || t.metodo_pago || t.medio_pago || t.medio || '').toLowerCase();
      const monto = Number(t.total || t.monto || 0) || 0;
      if (!(monto > 0)) continue;
      total += monto;
      let bucket = 'otros';
      if (kRaw.includes('efect')) bucket = 'efectivo';
      else if (kRaw.includes('deb') || kRaw.includes('tarj')) bucket = 'debito';
      else if (kRaw.includes('qr') || kRaw.includes('mp') || kRaw.includes('mercado')) bucket = 'qr';
      else if (kRaw.includes('virtual')) bucket = 'virtual';
      const m = medios[bucket] || medios.otros;
      m.cant += 1;
      m.suma += monto;
    }
    if (apiDetalle && apiDetalle.ok) {
      const mApi = apiDetalle.medios || {};
      const totalApi = Number(apiDetalle.total || 0) || 0;
      if (totalApi > 0) {
        total = totalApi;
        const copyFrom = (key) => {
          const src = mApi[key] || {};
          if (!medios[key]) return;
          medios[key].cant = Number(src.cant || 0);
          medios[key].suma = Number(src.suma || 0);
        };
        copyFrom('efectivo');
        copyFrom('debito');
        copyFrom('qr');
        copyFrom('virtual');
        copyFrom('diarios');
        copyFrom('otros');
      }
    }
    ensureCajaDetalleStyles();
    try {
      const prev = document.getElementById('caja-detalle-wrap');
      if (prev && prev.parentNode) prev.parentNode.removeChild(prev);
    } catch { }
    const inicioLocal = caja.inicio_local || (caja.inicio_at ? dateOnly(caja.inicio_at) : '—');
    const finLocal = caja.fin_local || (caja.fin_at ? dateOnly(caja.fin_at) : '—');
    const fechaSolo = inicioLocal && inicioLocal !== '—'
      ? String(inicioLocal).split(' ')[0]
      : '—';
    const usuarioNombre = caja.user_name || '—';
    const html = `
  <div class="cm-backdrop" id="caja-detalle-wrap">
    <div class="cm-card" role="dialog" aria-modal="true" aria-label="Detalle de caja">
      <div class="cm-hd">
        <div class="cm-title">Detalle de caja #${idNum}</div>
        <button id="caja-detalle-close" class="cm-btn">✕</button>
      </div>
      <div class="cm-bd">
        <div class="cm-grid">
          <div class="cm-row"><div class="cm-k">Usuario</div><div class="cm-v" id="caja-usuario">${usuarioNombre}</div></div>
          <div class="cm-row"><div class="cm-k">Fecha</div><div class="cm-v" id="caja-fecha"><div style="margin-top:2px;">${fechaSolo}</div></div></div>
          <div class="cm-row"><div class="cm-k">Inicio</div><div class="cm-v" id="caja-inicio"><div style="margin-top:4px;">${inicioLocal || '—'}</div></div></div>
          <div class="cm-row" style="margin-top:6px;"><div class="cm-k">Cierre</div><div class="cm-v" id="caja-cierre"><div style="margin-top:4px;">${finLocal || '—'}</div></div></div>
        </div>
        <table class="cm-table">
          <tbody>
            <tr><td>Ventas en efectivo</td><td id="caja-efectivo">$ 0</td></tr>
            <tr><td>Ventas en Clover</td><td id="caja-debito">$ 0</td></tr>
            <tr><td>Ventas en MercadoPago</td><td id="caja-qr">$ 0</td></tr>
            <tr><td class="cm-total">TOTAL</td><td class="cm-total" id="caja-total">$ 0</td></tr>
          </tbody>
        </table>
      </div>
      <div class="cm-ft" style="display:flex;justify-content:flex-end;gap:8px;align-items:center;">
        <button id="caja-detalle-print" class="cm-btn" aria-label="Imprimir cierre" style="display:inline-flex;align-items:center;justify-content:center;height:40px;padding:0 14px;">
          <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true">
            <rect x="5" y="4" width="14" height="10" rx="2" ry="2" stroke="currentColor" stroke-width="1.7" fill="none"></rect>
            <path d="M7 9h10" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"></path>
            <rect x="7" y="14" width="10" height="5" rx="1" ry="1" stroke="currentColor" stroke-width="1.7" fill="none"></rect>
          </svg>
        </button>
        <button id="caja-detalle-folder" class="cm-btn" aria-label="Abrir carpeta de PDF" style="display:inline-flex;align-items:center;justify-content:center;height:40px;padding:0 14px;gap:6px;color:#ffffff;">
          <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true" style="fill:#ffffff;">
            <path d="M20 6h-8l-2-2H4c-1.1 0-1.99.9-1.99 2L2 18c0 1.1.9 2 2 2h16c1.1 0 2-.9 2-2V8c0-1.1-.9-2-2-2z"></path>
          </svg>
          <span>Carpeta</span>
        </button>
        <button id="caja-detalle-ok" class="cm-btn danger" style="height:40px;padding:0 18px;">Cerrar</button>
      </div>
    </div>
  </div>`;
    const wrap = document.createElement('div');
    wrap.innerHTML = html;
    const modal = wrap.firstElementChild;
    document.body.appendChild(modal);
    try {
      statsModalZIndex += 2;
      modal.style.setProperty('z-index', String(statsModalZIndex), 'important');
    } catch { }
    const fmt = (n) => fmtARS(n);
    const set = (sel, val) => {
      const el = modal.querySelector(sel);
      if (el) el.textContent = fmt(val);
    };
    const m = medios || {};
    set('#caja-efectivo', m.efectivo?.suma || 0);
    set('#caja-debito', m.debito?.suma || 0);
    set('#caja-qr', m.qr?.suma || 0);
    set('#caja-total', total);
    const close = () => {
      try {
        if (modal && modal.parentNode) modal.parentNode.removeChild(modal);
      } catch { }
      try {
        if (statsReopenCajasOnChildClose && statsModalCajas) {
          statsReopenCajasOnChildClose = false;
          openModal(statsModalCajas);
        }
      } catch { }
    };
    modal.addEventListener('click', (e) => { if (e.target.id === 'caja-detalle-wrap') close(); });
    const btnX = modal.querySelector('#caja-detalle-close');
    if (btnX) btnX.addEventListener('click', close);
    const btnOk = modal.querySelector('#caja-detalle-ok');
    if (btnOk) btnOk.addEventListener('click', close);
    const btnPrint = modal.querySelector('#caja-detalle-print');
    if (btnPrint) {
      btnPrint.addEventListener('click', async (e) => {
        e.preventDefault();
        e.stopPropagation();
        await printCajaCierreDesdeStats(idNum);
      });
    }
    const btnFolder = modal.querySelector('#caja-detalle-folder');
    if (btnFolder) {
      btnFolder.addEventListener('click', async (e) => {
        e.preventDefault();
        e.stopPropagation();
        const id = Number(idNum || 0);
        if (!(id > 0)) return;
        if (!window.api || typeof window.api.send !== 'function') {
          const url = `/api/caja/detalle/pdf/${encodeURIComponent(id)}`;
          try {
            const a = document.createElement('a');
            a.href = url;
            a.target = '_blank';
            a.rel = 'noopener';
            a.download = '';
            document.body.appendChild(a);
            a.click();
            document.body.removeChild(a);
          } catch { }
          return;
        }
        let data = null;
        try {
          data = await httpJSON(`/api/caja/detalle/${encodeURIComponent(id)}`);
        } catch {
          data = null;
        }
        let caja = null;
        let medios = null;
        let total = 0;
        if (data && data.ok) {
          caja = data.caja || null;
          medios = data.medios || null;
          total = Number(data.total || 0) || 0;
        }
        if (!caja) {
          const fromStats = (statsCajasRows || []).find(c => Number(c.id) === id);
          if (fromStats) {
            caja = {
              id: fromStats.id,
              user_name: fromStats.user || null,
              inicio_local: fromStats.inicio_local || fromStats.inicio_at || null,
              fin_local: fromStats.fin_local || fromStats.fin_at || null
            };
            if (!medios) medios = {};
          } else {
            return;
          }
        }
        const baseMedios = () => ({
          efectivo: { cant: 0, suma: 0 },
          debito: { cant: 0, suma: 0 },
          qr: { cant: 0, suma: 0 },
          virtual: { cant: 0, suma: 0 },
          diarios: { cant: 0, suma: 0 },
          proveedores: { cant: 0, suma: 0 }
        });
        const m = medios && typeof medios === 'object' ? medios : baseMedios();
        const docInfo = buildCajaCierreDocFromStats({
          caja,
          medios: m,
          total
        });
        if (!docInfo || !docInfo.filename) return;
        try {
          window.api.send('caja-cierre:open-folder', {
            filename: docInfo.filename
          });
        } catch { }
      });
    }
  }

  function buildCajaCierreDocFromStats({ caja, medios, total }) {
    const m = medios && typeof medios === 'object' ? medios : {
      efectivo: { cant: 0, suma: 0 },
      debito: { cant: 0, suma: 0 },
      qr: { cant: 0, suma: 0 },
      virtual: { cant: 0, suma: 0 },
      diarios: { cant: 0, suma: 0 },
      proveedores: { cant: 0, suma: 0 }
    };
    const usuario = caja && (caja.user_name || caja.user) ? (caja.user_name || caja.user) : '—';
    const inicioLocal = caja && (caja.inicio_local || caja.inicio_at) ? (caja.inicio_local || caja.inicio_at) : '';
    const finLocal = caja && (caja.fin_local || caja.fin_at) ? (caja.fin_local || caja.fin_at) : '';
    const fechaSolo = inicioLocal ? String(inicioLocal).split(' ')[0] : '—';
    const vEfectivoNum = Number(m.efectivo?.suma || 0);
    const vEfectivo = fmtARS(vEfectivoNum);
    const vDebitoNum = Number(m.debito?.suma || 0);
    const vDebito = fmtARS(vDebitoNum);
    const vQrNum = Number(m.qr?.suma || 0);
    const vQr = fmtARS(vQrNum);
    const diariosTotal = Number(m.diarios?.suma || 0);
    const vDiarios = fmtARS(diariosTotal);
    const virtualTotalNum = Number(m.virtual?.suma || 0);
    const virtualBaseNum = Number(m.virtual?.base || 0);
    const virtualRecNum = Number(m.virtual?.recargo || 0);
    const vVirtualBase = fmtARS(virtualBaseNum);
    const vVirtualRecargo = fmtARS(virtualRecNum);
    let vVirtual = fmtARS(virtualTotalNum);
    if (virtualBaseNum > 0 || virtualRecNum > 0) {
      vVirtual = `${fmtARS(virtualTotalNum)} (${fmtARS(virtualBaseNum)} + ${fmtARS(virtualRecNum)} RECARGO)`;
    }
    const proveedoresTotal = Number(m.proveedores?.suma || 0);
    const vProv = fmtARS(proveedoresTotal);
    const salidasExtra = 0;
    const salidas = proveedoresTotal + salidasExtra;
    const vSalidas = fmtARS(salidas);
    // Total del turno = suma real desglosada por método de pago (incluye mixtos ya separados)
    const totalRealTurno = vEfectivoNum + vDebitoNum + vQrNum;
    const vTotal = fmtARS(totalRealTurno);
    // Total esperado en caja = Total del turno
    const totalEsperado = fmtARS(totalRealTurno);
    let totalContado = '—';
    let diffCaja = '—';
    let salidasDetalle = 'Sin salidas registradas';
    const debqrEsperadoNum = Number(m.debito?.suma || 0) + Number(m.qr?.suma || 0);
    const debqrEsperado = fmtARS(debqrEsperadoNum);
    let debqrContado = '—';
    let debqrDiff = '—';
    let totalEfContado = '—';
    let filasBilletes = `<tr><td colspan="3" style="padding:6px 8px;font-size:12px;color:#6b7280;">Sin conteo de billetes cargado</td></tr>`;
    let posnetValores = [0, 0, 0];
    let arqueoDet = null;
    try {
      if (caja && caja.id != null) {
        const raw = localStorage.getItem('pos_arqueos_detalle');
        if (raw) {
          const arr = JSON.parse(raw);
          if (Array.isArray(arr)) {
            const idNum = Number(caja.id || 0);
            arqueoDet = arr.find(it => Number(it && it.id) === idNum) || null;
          }
        }
      }
    } catch { }
    if (!arqueoDet && data && data.arqueo) {
      arqueoDet = { ...data.arqueo };
      if (arqueoDet.efectivo_contado != null) arqueoDet.efectivoContado = arqueoDet.efectivo_contado;
      if (arqueoDet.debqr_contado != null) arqueoDet.debqrContado = arqueoDet.debqr_contado;
    }
    if (arqueoDet) {
      const contadoNum = Number(arqueoDet.contado || 0) || 0;
      if (contadoNum) {
        totalContado = fmtARS(contadoNum);
        const diffNum = totalRealTurno - contadoNum;
        const diffAbs = Math.abs(diffNum);
        const diffSign = diffNum === 0 ? '' : (diffNum > 0 ? '+' : '-');
        const diffTxtBase = fmtARS(diffAbs);
        diffCaja = diffSign ? `${diffSign} ${diffTxtBase}` : diffTxtBase;
      }
      const efContNum = Number(arqueoDet.efectivoContado || 0) || 0;
      if (efContNum) {
        totalEfContado = fmtARS(efContNum);
      }
      try {
        if (Array.isArray(arqueoDet.posnet)) {
          posnetValores = [0, 0, 0];
          for (let i = 0; i < 3 && i < arqueoDet.posnet.length; i++) {
            const v = Number(arqueoDet.posnet[i] || 0);
            if (!Number.isNaN(v) && v > 0) posnetValores[i] = v;
          }
        }
      } catch { }
      const debqrContNumBase = posnetValores.reduce((acc, v) => acc + v, 0) || Number(arqueoDet.debqrContado || 0) || 0;
      if (debqrContNumBase) {
        debqrContado = fmtARS(debqrContNumBase);
        const debqrDiffNum = debqrContNumBase - debqrEsperadoNum;
        const debqrDiffAbs = Math.abs(debqrDiffNum);
        const debqrDiffSign = debqrDiffNum === 0 ? '' : (debqrDiffNum > 0 ? '+' : '-');
        const debqrDiffTxtBase = fmtARS(debqrDiffAbs);
        debqrDiff = debqrDiffSign ? `${debqrDiffSign} ${debqrDiffTxtBase}` : debqrDiffTxtBase;
      }
      if (arqueoDet.proveedores != null || arqueoDet.salidas != null) {
        const provTot = Number(arqueoDet.proveedores ?? proveedoresTotal) || 0;
        const salidasExtraDet = Number(arqueoDet.salidas || 0) || 0;
        if (provTot || salidasExtraDet) {
          const partes = [];
          if (provTot) partes.push(`Pagos a proveedores: ${fmtARS(provTot)}`);
          if (salidasExtraDet) partes.push(`Otras salidas: ${fmtARS(salidasExtraDet)}`);
          salidasDetalle = partes.length ? partes.join(' · ') : salidasDetalle;
        }
      }
      if (arqueoDet.billetes && typeof arqueoDet.billetes === 'object') {
        const denoms = [20000, 10000, 2000, 1000, 500, 200, 100, 50, 20, 10];
        const map = arqueoDet.billetes || {};
        let filas = '';
        let hayBilletes = false;
        for (const v of denoms) {
          const cant = Number(map[String(v)] || 0);
          if (!cant) continue;
          hayBilletes = true;
          const totalB = fmtARS(cant * v);
          filas += `<tr><td>$ ${v.toLocaleString('es-AR')}</td><td style="text-align:right">${cant}</td><td style="text-align:right">${totalB}</td></tr>`;
        }
        if (hayBilletes) {
          filas += `<tr class="totals-row"><td>Total efectivo contado</td><td></td><td class="num">${totalEfContado}</td></tr>`;
        }
        if (filas) filasBilletes = filas;
      }
    }
    let notaArqueo = '';
    try {
      if (caja && caja.id != null) {
        const savedNota = localStorage.getItem('pos_arqueo_nota_' + String(caja.id));
        if (savedNota && typeof savedNota === 'string') {
          notaArqueo = savedNota.trim();
        }
      }
    } catch { }
    if (!notaArqueo && arqueoDet && arqueoDet.nota) {
      notaArqueo = arqueoDet.nota;
    }
    const stampBase = finLocal || inicioLocal || fechaSolo || '';
    const stamp = String(stampBase).trim().replace(/[\s\/:]+/g, '-');
    const cajaId = caja && caja.id != null ? String(caja.id) : '';
    const cajaPart = cajaId ? `Caja_${cajaId}` : '';
    const usuarioSlug = usuario ? String(usuario).trim().replace(/[\s\/:]+/g, '-') : '';
    const parts = ['CierreCaja'];
    if (cajaPart) parts.push(cajaPart);
    if (usuarioSlug) parts.push(`Usuario_${usuarioSlug}`);
    if (stamp) parts.push(stamp);
    const filename = parts.join('_');
    const titleText = stamp ? `Cierre_de_caja_${stamp}` : 'Cierre_de_caja';
    const html = `<!doctype html>
<html lang="es">
<head>
  <meta charset="utf-8">
  <title>${titleText}</title>
  <style>
    *{box-sizing:border-box;}
    body{margin:0;padding:0;font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",system-ui,sans-serif;background:#f3f4f6;color:#111827;}
    main{width:190mm;max-width:100%;margin:10mm auto;padding:10mm;background:#ffffff;border:1px solid #e5e7eb;border-radius:8px;}
    h1{font-size:20px;margin:0 0 8px;font-weight:800;text-align:left;}
    .meta{display:flex;justify-content:space-between;flex-wrap:wrap;font-size:13px;margin-bottom:12px;border-bottom:1px solid #e5e7eb;padding-bottom:8px;}
    .meta-col{min-width:48%;}
    .label{font-weight:600;color:#6b7280;}
    .value{font-weight:700;color:#111827;}
    .section{margin-top:10px;}
    .section-title{font-size:14px;font-weight:700;margin-bottom:4px;color:#111827;border-bottom:1px solid #e5e7eb;padding-bottom:2px;}
    table{width:100%;border-collapse:collapse;font-size:13px;margin-top:4px;}
    th,td{padding:6px 8px;border-bottom:1px solid #e5e7eb;}
    th{text-align:left;background:#f9fafb;font-weight:600;color:#374151;}
    td{text-align:left;}
    th.num,td.num{text-align:right;font-variant-numeric:tabular-nums;}
    .muted{color:#6b7280;font-size:12px;}
    .totals-row td{font-weight:700;border-top:2px solid #9ca3af;}
    .highlight-pos{color:#166534;}
    .highlight-neg{color:#b91c1c;}
    .grid-2{display:grid;grid-template-columns:1.1fr 0.9fr;gap:10px;align-items:flex-start;}
    @page{size:A4 portrait;margin:10mm;}
  </style>
</head>
<body>
  <main>
    <header>
      <h1>Cierre de caja</h1>
      <div class="meta">
        <div class="meta-col">
          <div><span class="label">Usuario:</span> <span class="value">${usuario}</span></div>
          <div><span class="label">Fecha:</span> <span class="value">${fechaSolo}</span></div>
        </div>
        <div class="meta-col">
          <div><span class="label">Inicio:</span> <span class="value">${inicioLocal || '—'}</span></div>
          <div style="margin-top:3px;"><span class="label">Cierre generado:</span> <span class="value">${finLocal || '—'}</span></div>
        </div>
      </div>
    </header>
    <section class="section">
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-bottom:4px;">
        <div style="background:linear-gradient(135deg,#1e40af,#3b82f6);color:#fff;padding:10px 14px;border-radius:8px;text-align:center;">
          <div style="font-size:10px;font-weight:600;text-transform:uppercase;letter-spacing:.06em;opacity:.85;">Total del turno</div>
          <div style="font-size:20px;font-weight:800;margin-top:2px;font-variant-numeric:tabular-nums;">${vTotal}</div>
        </div>
        <div style="background:linear-gradient(135deg,#0f766e,#14b8a6);color:#fff;padding:10px 14px;border-radius:8px;text-align:center;">
          <div style="font-size:10px;font-weight:600;text-transform:uppercase;letter-spacing:.06em;opacity:.85;">Total tickets</div>
          <div style="font-size:20px;font-weight:800;margin-top:2px;">${Number(m.efectivo?.cant || 0) + Number(m.debito?.cant || 0) + Number(m.qr?.cant || 0)}</div>
        </div>
      </div>
      <div class="summary-grid" style="grid-template-columns:repeat(2,minmax(0,1fr));margin-bottom:4px;">
        <div class="summary-item">
          <div class="summary-label">VENTA VIRTUAL</div>
          <div class="summary-value">${vVirtualBase} + (${vVirtualRecargo})</div>
          <div class="summary-label" style="margin-top:3px;">DIARIOS</div>
          <div class="summary-value">${vDiarios}</div>
        </div>
        <div class="summary-item">
          <div class="summary-label">Nota de arqueo</div>
          <div class="summary-value" style="font-weight:400;white-space:pre-wrap;">${notaArqueo || 'Sin nota'}</div>
        </div>
      </div>
      <div class="section-title">Resumen de ventas</div>
      <table>
        <thead>
          <tr><th>Concepto</th><th class="num">Monto</th></tr>
        </thead>
        <tbody>
          <tr><td>Ventas en efectivo</td><td class="num">${vEfectivo}</td></tr>
          <tr><td>Ventas en Clover</td><td class="num">${vDebito}</td></tr>
          <tr><td>Ventas en MercadoPago</td><td class="num">${vQr}</td></tr>
          <tr><td>Proveedores</td><td class="num">${vProv}</td></tr>
          <tr><td>Salidas de dinero</td><td class="num">${vSalidas}</td></tr>
          <tr><td>VENTA VIRTUAL</td><td class="num">${vVirtual}</td></tr>
          <tr class="totals-row"><td>Total del turno</td><td class="num">${vTotal}</td></tr>
        </tbody>
      </table>
    </section>
    <section class="section grid-2">
      <div>
        <div class="section-title">Conteo de posnet</div>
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
            <tr><td>Posnet esperado (sistema)</td><td class="num">${debqrEsperado}</td></tr>
            <tr><td>Posnet contado</td><td class="num">${debqrContado}</td></tr>
            <tr class="totals-row"><td>Diferencia posnet</td><td class="num">${debqrDiff}</td></tr>
          </tbody>
        </table>
      </div>
      <div>
        <div class="section-title">Conteo de billetes</div>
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
            <tr><td>Efectivo esperado (ventas efect. − salidas)</td><td class="num">${fmtARS(vEfectivoNum - salidas)}</td></tr>
            <tr><td>Efectivo contado</td><td class="num">${totalEfContado}</td></tr>
            <tr class="totals-row"><td>Diferencia efectivo</td><td class="num">${(() => { const ec = Number(arqueoDet?.efectivoContado || 0) || 0; const ee = vEfectivoNum - salidas; const d = ec - ee; const a = Math.abs(d); const s = d === 0 ? '' : (d > 0 ? '+' : '-'); const t = fmtARS(a); return ec ? (s ? s + ' ' + t : t) : '—'; })()}</td></tr>
          </tbody>
        </table>
      </div>
    </section>
    <section class="section">
      <div class="section-title">Caja</div>
      <table>
        <tbody>
          <tr><td>Total esperado en caja</td><td class="num">${totalEsperado}</td></tr>
          <tr><td>Total contado (efect + MercadoPago + Clover + salidas)</td><td class="num">${totalContado}</td></tr>
          <tr class="totals-row"><td>Diferencia</td><td class="num">${diffCaja}</td></tr>
        </tbody>
      </table>
      <div class="muted" style="margin-top:4px;margin-bottom:6mm;">Documento generado automáticamente por el sistema de caja.</div>
    </section>
  </main>
</body>
</html>`;
    return { html, filename };
  }
  async function printCajaCierreDesdeStats(cajaId) {
    const idNum = Number(cajaId || 0);
    if (!idNum) return;
    let data = null;
    try {
      data = await httpJSON(`/api/caja/detalle/${encodeURIComponent(idNum)}`);
    } catch {
      data = null;
    }
    let caja = null;
    let medios = null;
    let total = 0;
    if (data && data.ok) {
      caja = data.caja || null;
      medios = data.medios || null;
      total = Number(data.total || 0) || 0;
    }
    if (!caja) {
      const fromStats = (statsCajasRows || []).find(c => Number(c.id) === idNum);
      if (fromStats) {
        caja = {
          id: fromStats.id,
          user_name: fromStats.user || null,
          inicio_local: fromStats.inicio_local || fromStats.inicio_at || null,
          fin_local: fromStats.fin_local || fromStats.fin_at || null
        };
        if (!medios) medios = {};
      } else {
        return;
      }
    }
    const baseMedios = () => ({
      efectivo: { cant: 0, suma: 0 },
      debito: { cant: 0, suma: 0 },
      qr: { cant: 0, suma: 0 },
      virtual: { cant: 0, suma: 0 },
      diarios: { cant: 0, suma: 0 },
      proveedores: { cant: 0, suma: 0 }
    });
    const m = medios && typeof medios === 'object' ? medios : baseMedios();
    const docInfo = buildCajaCierreDocFromStats({
      caja,
      medios: m,
      total
    });
    if (!docInfo || !docInfo.html) return;
    let frame = document.getElementById('caja-print-frame');
    if (!frame) {
      frame = document.createElement('iframe');
      frame.id = 'caja-print-frame';
      frame.style.position = 'fixed';
      frame.style.right = '0';
      frame.style.bottom = '0';
      frame.style.width = '0';
      frame.style.height = '0';
      frame.style.border = '0';
      frame.style.visibility = 'hidden';
      document.body.appendChild(frame);
    }
    const doc = frame.contentWindow || frame.contentDocument;
    const win = doc.window || frame.contentWindow;
    const d = frame.contentDocument || frame.contentWindow.document;
    d.open();
    d.write(docInfo.html);
    d.close();
    try {
      win.focus();
      win.print();
    } catch (e) { }
  }
  async function loadTopProducts(fromTs, toTs) {
    const from = fromTs ? new Date(fromTs).toISOString().slice(0, 10) : '';
    const to = toTs ? new Date(toTs).toISOString().slice(0, 10) : '';
    try {
      if (from && to) {
        const s = await httpJSON(`/api/admin/stats/summary?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}`);
        const arr = Array.isArray(s?.top_products) ? s.top_products : [];
        return arr.map(p => ({ nombre: p.nombre || '—', unidades: Number(p.cantidad || 0) }));
      }
    } catch { }
    try {
      const arr = await httpJSON('/api/stats/top');
      return Array.isArray(arr) ? arr : [];
    } catch { return []; }
  }

  async function loadSinVentas(fromTs, toTs) {
    const from = fromTs ? new Date(fromTs).toISOString().slice(0, 10) : '';
    const to = toTs ? new Date(toTs).toISOString().slice(0, 10) : '';
    try {
      if (from && to) {
        const arr = await httpJSON(`/api/admin/stats/sinventas?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}`);
        return Array.isArray(arr) ? arr : [];
      }
    } catch { }
    try {
      const arr = await httpJSON('/api/stats/sinventas30');
      return Array.isArray(arr) ? arr : [];
    } catch { return []; }
  }

  function renderTopProducts(list, target) {
    let wrap = null;
    if (target === 'modal') wrap = $('#chart-top-modal');
    if (!wrap) wrap = $('#chart-top');
    if (!wrap) wrap = $('#chart-top-modal');
    if (!wrap) return;
    if (!list.length) { wrap.innerHTML = `<ul class="top-list"><li><span class="name">—</span><span class="units">0</span></li></ul>`; return; }
    const sorted = [...list].sort((a, b) => Number(b.unidades || 0) - Number(a.unidades || 0));
    wrap.innerHTML = `<ul class="top-list">${sorted.map(x => `
    <li>
      <span class="name">${String(x.nombre || '—')}</span>
      <span class="units">${Number(x.unidades || 0).toLocaleString('es-AR')}</span>
    </li>
  `).join('')}</ul>`;
  }

  function renderSinVentas(list) {
    const tbody = $('#sinventas-tbody-modal') || $('#sinventas-tbody'); if (!tbody) return;
    if (!list.length) { tbody.innerHTML = `<tr><td style="padding:12px" class="muted">Sin productos en esta lista</td></tr>`; return; }
    tbody.innerHTML = list.map(p => `<tr><td>${p.nombre || '—'}</td></tr>`).join('');
  }


  function renderUsuarios(list) {
    const map = new Map();
    for (const t of list) {
      const u = String(t.user || t.empleado || '').trim() || '—';
      const tot = Number(t.total || t.monto || 0) || 0;
      const cur = map.get(u) || { count: 0, total: 0 };
      cur.count += 1; cur.total += tot;
      map.set(u, cur);
    }
    const rows = Array.from(map.entries()).map(([u, v]) => ({ u, count: v.count, total: v.total })).sort((a, b) => b.total - a.total);
    const tbody = $('#usuarios-tbody-modal') || $('#usuarios-tbody'); if (!tbody) return;
    if (!rows.length) { tbody.innerHTML = `<tr><td colspan="3" style="padding:12px" class="muted">Sin usuarios en el período</td></tr>`; return; }
    tbody.innerHTML = rows.map(r => `
    <tr>
      <td>${r.u}</td>
      <td>${Number(r.count).toLocaleString('es-AR')}</td>
      <td style="text-align:right">${fmtARS(r.total)}</td>
    </tr>
  `).join('');
  }

  let statsModalZIndex = 2147483647;
  let statsModalCajas = null;
  let statsReopenCajasOnChildClose = false;
  function openModal(modal) {
    if (!modal) return;
    statsModalZIndex += 1;
    modal.classList.remove('hidden');
    modal.setAttribute('aria-hidden', 'false');
    try {
      modal.style.display = 'flex';
      modal.style.setProperty('z-index', String(statsModalZIndex), 'important');
    } catch { }
    const bd = modal.querySelector('.modal-backdrop');
    if (bd) {
      // Backdrop should be below the card within the modal window context.
      // We set a small relative z-index so it stays inside the modal's stacking context.
      try {
        bd.style.setProperty('z-index', '1', 'important');
      } catch { }
      bd.style.display = 'block';
      bd.style.pointerEvents = 'auto';
      // Ensure no blur as requested
      bd.style.backdropFilter = 'none';
      bd.style.webkitBackdropFilter = 'none';
      if (!bd.dataset._statsBackdropBound) {
        bd.dataset._statsBackdropBound = '1';
        bd.onclick = (e) => {
          e.stopPropagation();
          closeModal(modal);
        };
      }
    }

    // NEW: Close on click outside (click on the modal container itself)
    if (!modal.dataset._statsClickBound) {
      modal.dataset._statsClickBound = '1';
      modal.onclick = (e) => {
        if (e.target === modal) closeModal(modal);
      };
    }

    // NEW: ESC key global handler (only bind once)
    if (!window._statsEscBound) {
      window._statsEscBound = true;
      window.addEventListener('keydown', (e) => {
        if (e.key === 'Escape') {
          // Find the top-most visible modal
          const openModals = Array.from(document.querySelectorAll('.modal-class:not(.hidden), .modal:not(.hidden)'))
            .filter(m => m.style.display !== 'none');
          if (openModals.length > 0) {
            // Sort by z-index and close the top one
            openModals.sort((a, b) => {
              return (parseInt(b.style.zIndex) || 0) - (parseInt(a.style.zIndex) || 0);
            });
            closeModal(openModals[0]);
          }
        }
      }, true);
    }
  }


  function closeModal(modal) {
    if (!modal) return;
    modal.classList.add('hidden');
    modal.setAttribute('aria-hidden', 'true');
    try { modal.style.display = 'none'; } catch { }
    // Hide any backdrop that belongs to this modal to avoid leaving orphaned backdrops
    try {
      const bd = modal.querySelector('.modal-backdrop');
      if (bd) {
        bd.style.display = 'none';
        bd.style.pointerEvents = 'none';
        try { bd.style.removeProperty('z-index'); } catch { }
      }
    } catch { }
  }

  function downloadCSV(filename, header, rows) {
    const all = [];
    if (Array.isArray(header) && header.length) all.push(header);
    if (Array.isArray(rows)) all.push(...rows);
    const csv = all.map(r => (Array.isArray(r) ? r : [r]).map(x => '"' + String(x == null ? '' : x).replace(/"/g, '""') + '"').join(',')).join('\n');
    const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename || 'datos.csv';
    a.style.display = 'none';
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
  }

  function buildRangeSuffix(fromTs, toTs) {
    const fmt = (ts) => {
      if (!ts) return '';
      const d = new Date(ts);
      const y = d.getFullYear();
      const m = String(d.getMonth() + 1).padStart(2, '0');
      const dd = String(d.getDate()).padStart(2, '0');
      return `${dd}-${m}-${y}`;
    };
    const f = fmt(fromTs);
    const t = fmt(toTs);
    if (f && t) return `_${f}_a_${t}`;
    if (f && !t) return `_desde_${f}`;
    if (!f && t) return `_hasta_${t}`;
    return `_todos`;
  }

  function buildRangeHeader(fromTs, toTs) {
    const fmt = (ts) => ts ? dateOnly(ts) : '';
    const f = fmt(fromTs);
    const t = fmt(toTs);
    if (f && t) return [`Rango`, `del ${f} al ${t}`];
    if (f && !t) return [`Rango`, `desde ${f}`];
    if (!f && t) return [`Rango`, `hasta ${t}`];
    return [`Rango`, `todos los datos`];
  }

  function exportCSV(tks) {
    const rows = [['N°', 'Fecha', 'Usuario', 'Método', 'Total']].concat(
      tks.map(t => [String(t.numero || ''), dateOnly(t.fecha || t.fecha_local || ''), String(t.user || t.empleado || ''), String((t.metodo || t.metodo_pago || t.medio_pago || t.medio || '').toUpperCase()), String(Number(t.total || t.monto || 0) || 0)])
    );
    const csv = rows.map(r => r.map(x => '"' + String(x).replace(/"/g, '""') + '"').join(',')).join('\n');
    const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a'); a.href = url; a.download = 'tickets.csv'; a.click(); setTimeout(() => URL.revokeObjectURL(url), 5000);
  }

  async function exportExcel(tks, fromTs, toTs) {
    const esc = (v) => String(v == null ? '' : v).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    const xlCell = (v, type = 'String') => `<Cell><Data ss:Type="${type}">${esc(v)}</Data></Cell>`;
    const xlRow = (arr) => `<Row>${arr.map(([v, type]) => xlCell(v, type || 'String')).join('')}</Row>`;
    const sum = computeSummary(tks);

    const byDayMap = groupBy(tks, t => dayKey(t.fecha || t.fecha_local || ''));
    const byDay = Array.from(byDayMap.entries()).map(([day, list]) => ({ day, total: list.reduce((s, t) => s + (Number(t.total || t.monto || 0) || 0), 0) }))
      .sort((a, b) => a.day.localeCompare(b.day));

    const byMethodMap = new Map();
    for (const t of tks) { const m = String(t.metodo || t.metodo_pago || t.medio_pago || t.medio || '').toUpperCase(); if (!m) continue; byMethodMap.set(m, (byMethodMap.get(m) || 0) + (Number(t.total || t.monto || 0) || 0)); }
    const byMethod = Array.from(byMethodMap.entries()).map(([m, total]) => ({ m, total })).sort((a, b) => b.total - a.total);

    const usersMap = new Map();
    for (const t of tks) { const u = String(t.user || t.empleado || '').trim() || '—'; const tot = Number(t.total || t.monto || 0) || 0; const cur = usersMap.get(u) || { count: 0, total: 0 }; cur.count += 1; cur.total += tot; usersMap.set(u, cur); }
    const byUser = Array.from(usersMap.entries()).map(([u, v]) => ({ u, count: v.count, total: v.total })).sort((a, b) => b.total - a.total);

    const top = await loadTopProducts(fromTs, toTs);
    const sinv = await loadSinVentas(fromTs, toTs);

    const details = await Promise.all(
      tks.map(t => httpJSON(`/api/tickets/${t.numero}`)).map(p => p.catch(() => null))
    );
    const ganDayMap = new Map();
    for (const d of details) {
      if (!d || !Array.isArray(d.items)) continue;
      const rawHead = d.fecha_local || d.fecha || '';
      const dk = dayKey(rawHead);
      let gainSum = 0;
      for (const it of d.items) {
        const qty = Number(it.qty || it.cantidad || 0);
        const costo = Number(it.costo || 0);
        const mpct = Number(it.margen_pct || 0);
        if (qty > 0) {
          let gain = 0;
          if (costo > 0 && mpct > 0) {
            gain = (costo * (mpct / 100)) * qty;
          } else {
            const pu = Number(it.precio || 0);
            if (pu > 0 && costo >= 0) {
              gain = (pu - costo) * qty;
            }
          }
          if (gain > 0) gainSum += gain;
        }
      }
      if (gainSum > 0) {
        ganDayMap.set(dk, (ganDayMap.get(dk) || 0) + gainSum);
      }
    }
    let ganPairs = Array.from(ganDayMap.entries()).map(([day, total]) => ({ day, total }))
      .sort((a, b) => a.day.localeCompare(b.day));
    ganPairs = ensureFullDayRange(ganPairs, fromTs, toTs);

    function sheet(name, headerArr, rowsArr) {
      const header = xlRow(headerArr.map(h => [h, 'String']));
      const rows = rowsArr.map(r => xlRow(r));
      return `<Worksheet ss:Name="${esc(name)}"><Table>${header}${rows.join('')}</Table></Worksheet>`;
    }

    const sResumen = `<Worksheet ss:Name="Resumen"><Table>${xlRow([['KPI', 'String'], ['Valor', 'String']])}${xlRow([['Ventas totales', 'String'], [sum.total, 'Number']])}${xlRow([['Tickets', 'String'], [sum.count, 'Number']])}${xlRow([['Ticket promedio', 'String'], [sum.promedio, 'Number']])}${xlRow([['Método más usado', 'String'], [sum.metodoTop || '—', 'String']])}</Table></Worksheet>`;
    const sDia = sheet('Ventas por día', ['Día', 'Total'], byDay.map(p => [[p.day, 'String'], [p.total, 'Number']]));
    const sGanDia = sheet('Ganancias por día', ['Día', 'Ganancia'], ganPairs.map(p => [[p.day, 'String'], [p.total, 'Number']]));
    const sMetodo = sheet('Métodos', ['Método', 'Total'], byMethod.map(e => [[e.m, 'String'], [e.total, 'Number']]));
    const sUsuario = sheet('Usuarios', ['Usuario', 'Tickets', 'Total'], byUser.map(u => [[u.u, 'String'], [u.count, 'Number'], [u.total, 'Number']]));
    const sTickets = sheet('Tickets', ['N°', 'Fecha', 'Usuario', 'Método', 'Total'], tks.map(t => { const rawMX = String(t.metodo || t.metodo_pago || t.medio_pago || t.medio || '').toUpperCase(); const displayMX = normalizarMetodo(rawMX) || rawMX; return [[String(t.numero || ''), 'String'], [String(t.fecha || t.fecha_local || ''), 'String'], [String(t.user || t.empleado || ''), 'String'], [displayMX, 'String'], [Number(t.total || t.monto || 0) || 0, 'Number']]; }));
    const sTop = sheet('Top productos', ['Producto', 'Unidades'], (Array.isArray(top) ? top : []).map(x => [[x.nombre || '—', 'String'], [Number(x.unidades || 0) || 0, 'Number']]));
    const sSinV = sheet('Sin ventas', ['Producto'], (Array.isArray(sinv) ? sinv : []).map(x => [[x.nombre || '—', 'String']]));

    const wb = `<?xml version="1.0"?>\n<?mso-application progid="Excel.Sheet"?>\n<Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet" xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:x="urn:schemas-microsoft-com:office:excel" xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet">${sResumen}${sDia}${sGanDia}${sMetodo}${sUsuario}${sTickets}${sTop}${sSinV}</Workbook>`;
    const blob = new Blob([wb], { type: 'application/vnd.ms-excel' });
    const url = URL.createObjectURL(blob);

    // Determine filename based on date range
    let filename = 'estadisticas.xls';
    if (tks.length > 0) {
      const dates = tks.map(t => t.fecha || t.fecha_local || '').filter(Boolean).sort();
      if (dates.length > 0) {
        const minDate = new Date(dates[0]);
        const maxDate = new Date(dates[dates.length - 1]);
        const fmt = (d) => {
          const day = String(d.getDate()).padStart(2, '0');
          const mo = String(d.getMonth() + 1).padStart(2, '0');
          const yr = d.getFullYear();
          return `${day}-${mo}-${yr}`;
        };
        filename = `estadisticas_${fmt(minDate)}_al_${fmt(maxDate)}.xls`;
      }
    }

    const a = document.createElement('a'); a.href = url; a.download = filename; a.click(); setTimeout(() => URL.revokeObjectURL(url), 5000);
  }

  // ==== Chart.js integration ====
  let chartDia = null, chartMetodo = null, chartSemana = null, chartMetodoSerie = null;
  let chartHoraPanel = null, chartHoraModal = null;
  let chartTop = null, chartUsersTotal = null, chartUsersCount = null, chartGanPanel = null;
  let chartGanPanelMode = 'bars';
  let chartGanPanelPairs = null;
  let modalDiaMode = 'ventas';
  let modalDiaPairs = null;
  let modalDiaMetaByDay = null;
  let lastFilteredTickets = [];
  let modalDiaChartMode = 'bars';
  let modalHoraChartMode = 'line';
  let modalHoraTickets = null;
  let gananciasModalChartMode = 'wave';
  let gananciasModalPairs = null;
  let gananciasModalHourSums = null;
  let gananciasModalMetaByDay = null;
  let lastGananciasKey = null;
  let lastGananciasResult = null;
  let metodoModalChartMode = 'line';
  let metodoModalDays = null;
  let metodoModalSeries = null;
  let metodoModalEntries = null;
  function destroyChart(c) { try { c && c.destroy && c.destroy(); } catch { } }
  function ensureFullDayRange(pairs, fromTs, toTs) {
    try {
      let start = fromTs ? new Date(fromTs) : (pairs.length ? new Date(pairs[0].day + 'T00:00:00') : new Date());
      let end = toTs ? new Date(toTs) : new Date(); // Always extend to today if no toTs
      start.setHours(0, 0, 0, 0); end.setHours(0, 0, 0, 0);
      const map = new Map(pairs.map(p => [p.day, p]));
      const out = [];
      for (let d = new Date(start); d <= end; d.setDate(d.getDate() + 1)) {
        const k = dayKey(d.getTime());
        const existing = map.get(k);
        if (existing) out.push(existing);
        else out.push({ day: k, total: 0 });
      }
      return out;
    } catch { return pairs; }
  }
  function withDemoDays(pairs, targetDays) {
    try {
      const N = targetDays || 90;
      if (!Array.isArray(pairs)) return pairs;
      if (pairs.length >= N) return pairs;

      const map = new Map(pairs.map(p => [p.day, p]));
      const today = new Date();
      today.setHours(0, 0, 0, 0);

      let end = today;
      if (pairs.length) {
        const last = new Date(pairs[pairs.length - 1].day + 'T00:00:00');
        last.setHours(0, 0, 0, 0);
        end = last;
      }

      const start = new Date(end);
      start.setDate(start.getDate() - (N - 1));

      const baseVals = pairs.map(p => Number(p.total || p.ventas || p.ganancias || 0) || 0).filter(v => v > 0);
      const base = baseVals.length ? (baseVals.reduce((s, n) => s + n, 0) / baseVals.length) : 1000;

      const demo = [];
      for (let i = 0; i < N; i++) {
        const d = new Date(start);
        d.setDate(d.getDate() + i);
        const k = dayKey(d.getTime());
        const existing = map.get(k);
        if (existing) {
          demo.push(existing);
        } else {
          const factor = 0.3 + (Math.random() * 1.7);
          const total = Math.max(0, Math.round(base * factor));
          demo.push({ day: k, total });
        }
      }
      demo.sort((a, b) => a.day.localeCompare(b.day));
      return demo;
    } catch {
      return pairs;
    }
  }
  function renderChartDiaCanvas(pairs, mode) {
    const el = document.getElementById('chart-dia-modal-canvas') || document.getElementById('chart-dia-canvas');
    if (!el || typeof Chart === 'undefined') return;
    destroyChart(chartDia);

    const origLabels = pairs.map(p => p.day);
    const labels = origLabels.map(d => dateOnly(d));
    const ventasData = pairs.map(p => Number((p.ventas != null ? p.ventas : p.total) || 0));
    const gananciasData = pairs.map(p => Number(p.ganancias || 0));
    const useGanancias = mode === 'ganancias';
    const data = useGanancias ? gananciasData : ventasData;
    const max = Math.max(1, ...data);
    const avg = data.reduce((s, n) => s + n, 0) / (data.length || 1);

    const isLight = document.documentElement && document.documentElement.getAttribute('data-theme') === 'light';
    const axisColor = isLight ? '#1e293b' : '#f8fafc';
    const gridColor = isLight ? 'rgba(0,0,0,0.05)' : 'rgba(255,255,255,0.05)';
    const accentColor = useGanancias ? '#10b981' : '#6366f1';

    const isWave = modalDiaChartMode === 'wave';
    const datasets = [];

    datasets.push({
      label: useGanancias ? 'Ganancias' : 'Ventas',
      data,
      type: isWave ? 'line' : 'bar',
      backgroundColor: (ctx) => {
        const { chart } = ctx;
        const { ctx: cctx, chartArea } = chart;
        if (!chartArea) return accentColor;
        const g = cctx.createLinearGradient(0, chartArea.top, 0, chartArea.bottom);
        g.addColorStop(0, accentColor);
        g.addColorStop(1, isLight ? 'rgba(255,255,255,0)' : 'rgba(15,23,42,0)');
        return isWave ? g : accentColor;
      },
      borderColor: accentColor,
      borderWidth: isWave ? 3 : 1,
      borderRadius: isWave ? 0 : 6,
      tension: 0.4,
      fill: isWave,
      pointRadius: isWave ? 0 : 0
    });

    // Average line
    datasets.push({
      label: 'Promedio',
      data: data.map(() => avg),
      type: 'line',
      borderColor: '#f59e0b',
      borderWidth: 2,
      borderDash: [5, 5],
      pointRadius: 0,
      fill: false,
      order: -1
    });

    chartDia = new Chart(el.getContext('2d'), {
      data: { labels, datasets },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        interaction: { mode: 'index', intersect: false },
        layout: { padding: { top: 20, right: 10, bottom: 5, left: 5 } },
        plugins: {
          legend: {
            display: true,
            position: 'top',
            align: 'end',
            labels: {
              color: axisColor,
              font: { family: 'Outfit, sans-serif', size: 12, weight: '600' },
              usePointStyle: true,
              boxWidth: 8
            }
          },
          tooltip: {
            backgroundColor: 'rgba(17, 24, 39, 0.95)',
            padding: 12,
            cornerRadius: 12,
            titleFont: { family: 'Outfit', size: 14, weight: '700' },
            bodyFont: { family: 'Outfit', size: 13 },
            callbacks: {
              label: (item) => ` ${item.dataset.label}: ${fmtARS(item.raw)}`,
              footer: (items) => {
                const val = Number(items[0].raw || 0);
                const diff = val - avg;
                const pct = avg ? Math.round((diff / avg) * 100) : 0;
                return `${pct >= 0 ? '▲' : '▼'} ${Math.abs(pct)}% vs promedio`;
              }
            }
          }
        },
        scales: {
          x: {
            grid: { display: false },
            ticks: { color: axisColor, font: { family: 'Outfit', size: 11 }, maxTicksLimit: 12 }
          },
          y: {
            beginAtZero: true,
            grid: { color: gridColor, drawBorder: false },
            ticks: {
              color: axisColor,
              font: { family: 'Outfit', size: 11 },
              callback: (v) => fmtARS(v),
              maxTicksLimit: 5
            }
          }
        },
        animation: false
      }
    });
  }
  function renderChartMetodoCanvas(entries) {
    const el = document.getElementById('chart-metodo-circular-canvas'); if (!el || typeof Chart === 'undefined') return;
    destroyChart(chartMetodo);

    const labels = entries.map(e => e.m);
    const data = entries.map(e => e.total);
    const totalSum = data.reduce((s, n) => s + n, 0);

    const isLight = document.documentElement && document.documentElement.getAttribute('data-theme') === 'light';
    const textColor = isLight ? '#1e293b' : '#f8fafc';
    const colors = ['#10b981', '#3b82f6', '#f59e0b', '#8b5cf6', '#ec4899'];

    chartMetodo = new Chart(el.getContext('2d'), {
      type: 'doughnut',
      data: {
        labels,
        datasets: [{
          data,
          backgroundColor: colors,
          borderColor: isLight ? '#fff' : '#0f172a',
          borderWidth: 3,
          hoverOffset: 12
        }]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        cutout: '65%',
        plugins: {
          legend: {
            position: 'right',
            labels: {
              color: textColor,
              font: { family: 'Outfit', size: 13, weight: '600' },
              padding: 20,
              usePointStyle: true,
              pointStyle: 'circle'
            }
          },
          tooltip: {
            backgroundColor: 'rgba(17, 24, 39, 0.95)',
            padding: 12,
            cornerRadius: 12,
            callbacks: {
              label: (item) => {
                const val = Number(item.raw || 0);
                const pct = totalSum ? Math.round((val / totalSum) * 100) : 0;
                return ` ${fmtARS(val)} (${pct}%)`;
              }
            }
          }
        }
      }
    });
  }
  function renderChartMetodoLinea(days, series) {
    const el = document.getElementById('chart-metodo-line-canvas'); if (!el || typeof Chart === 'undefined') return;
    destroyChart(chartMetodoSerie);
    const isLightMetodo = document.documentElement && document.documentElement.getAttribute('data-theme') === 'light';
    const axisColorMetodo = isLightMetodo ? '#000000' : '#ffffff';
    const labels = days.map(d => dateOnly(d));
    const isWaveMetodo = metodoModalChartMode === 'line';
    const datasets = series.map(s => {
      let r = 59, g = 130, b = 246;
      if (typeof s.color === 'string' && s.color.startsWith('#') && s.color.length === 7) {
        r = parseInt(s.color.slice(1, 3), 16);
        g = parseInt(s.color.slice(3, 5), 16);
        b = parseInt(s.color.slice(5, 7), 16);
      }
      if (isWaveMetodo) {
        return {
          label: s.label,
          data: s.data,
          borderColor: s.color,
          backgroundColor: (ctx) => {
            const chart = ctx.chart;
            const area = chart.chartArea;
            if (!area) return 'transparent';
            const g2 = chart.ctx.createLinearGradient(0, area.top, 0, area.bottom);
            g2.addColorStop(0, `rgba(${r},${g},${b},0.32)`);
            g2.addColorStop(1, `rgba(${r},${g},${b},0)`);
            return g2;
          },
          tension: 0.4,
          pointRadius: 0,
          pointHoverRadius: 3,
          pointHitRadius: 8,
          fill: true,
          borderWidth: 2.5
        };
      } else {
        return {
          label: s.label,
          data: s.data,
          borderColor: s.color,
          backgroundColor: (ctx) => {
            const chart = ctx.chart;
            const area = chart.chartArea;
            if (!area) return s.color;
            const g2 = chart.ctx.createLinearGradient(0, area.top, 0, area.bottom);
            g2.addColorStop(0, `rgba(${r},${g},${b},0.6)`);
            g2.addColorStop(1, `rgba(${r},${g},${b},0.2)`);
            return g2;
          },
          borderWidth: 1.5,
          borderRadius: 4,
          barPercentage: 0.8,
          categoryPercentage: 0.8
        };
      }
    });

    chartMetodoSerie = new Chart(el.getContext('2d'), {
      type: isWaveMetodo ? 'line' : 'bar',
      data: { labels, datasets },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        layout: { padding: { top: 16, right: 12, bottom: 6, left: 36 } },
        plugins: {
          legend: { display: true, labels: { color: axisColorMetodo, font: { weight: '700' } } },
          tooltip: {
            enabled: true,
            backgroundColor: 'rgba(17,24,39,.92)',
            borderColor: 'rgba(255,255,255,.15)',
            borderWidth: 1,
            padding: 10,
            displayColors: true,
            callbacks: {
              label: (item) => {
                const v = Number(item.parsed.y || 0);
                return `${item.dataset.label}: ${fmtARS(v)}`;
              }
            }
          }
        },
        interaction: {
          mode: 'nearest',
          intersect: false
        },
        scales: {
          x: { grid: { display: false }, ticks: { color: axisColorMetodo, maxRotation: 0, minRotation: 0 } },
          y: {
            beginAtZero: true,
            grid: { color: isLightMetodo ? 'rgba(15,23,42,.10)' : 'rgba(255,255,255,.08)', drawBorder: false },
            ticks: { color: axisColorMetodo, callback: (v) => fmtARS(v), padding: 6 }
          }
        },
        animation: false
      },
      plugins: [{
        id: 'hoverValueLabelsMetodo',
        afterDatasetsDraw(chart) {
          const { ctx, tooltip } = chart;
          const active = tooltip && tooltip.dataPoints ? tooltip.dataPoints : [];
          if (!active.length) return;
          ctx.save();
          ctx.font = '12px Inter, system-ui, sans-serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'bottom';
          active.forEach(pt => {
            const v = Number(pt.parsed.y || 0);
            if (!isFinite(v)) return;
            const isLightMetodoInner = document.documentElement && document.documentElement.getAttribute('data-theme') === 'light';
            const meta = chart.getDatasetMeta(pt.datasetIndex);
            const el = meta.data && meta.data[pt.dataIndex];
            if (!el) return;
            const pos = el.tooltipPosition();
            ctx.fillStyle = isLightMetodoInner ? '#000000' : '#ffffff';
            ctx.fillText(fmtARS(v), pos.x, pos.y - 6);
          });
          ctx.restore();
        }
      }]
    });
  }
  function renderChartHora(tks, target) {
    let el = null;
    let inst = null;
    if (target === 'modal') { el = document.getElementById('chart-hora-modal-canvas'); inst = 'modal'; }
    if (!el) { el = document.getElementById('chart-hora-canvas'); inst = 'panel'; }
    if (!el || typeof Chart === 'undefined') return;

    if (inst === 'modal') { try { chartHoraModal && chartHoraModal.destroy(); } catch { } }
    else { try { chartHoraPanel && chartHoraPanel.destroy(); } catch { } }

    const hours = Array.from({ length: 24 }, (_, h) => h);
    const sums = new Array(24).fill(0);
    for (const t of tks) {
      const raw = String(t.fecha_local || t.fecha || '').trim();
      let h = 0;
      const m = raw.match(/[ T](\d{2}):(\d{2})/);
      if (m) h = Math.max(0, Math.min(23, Number(m[1]) || 0));
      sums[h] += Number(t.total || t.monto || 0) || 0;
    }

    const labels = hours.map(h => String(h).padStart(2, '0') + ':00');
    const max = Math.max(1, ...sums);
    const avg = sums.reduce((s, n) => s + n, 0) / (sums.length || 1);

    const isLight = document.documentElement && document.documentElement.getAttribute('data-theme') === 'light';
    const accentColor = '#3b82f6'; // Blue accent
    const axisColor = isLight ? 'rgba(0,0,0,0.6)' : 'rgba(255,255,255,0.6)';
    const gridColor = isLight ? 'rgba(0,0,0,0.05)' : 'rgba(255,255,255,0.05)';

    const chart = new Chart(el.getContext('2d'), {
      type: 'line',
      data: {
        labels,
        datasets: [{
          label: 'Ventas por hora',
          data: sums,
          borderColor: accentColor,
          borderWidth: 3,
          pointRadius: inst === 'modal' ? 4 : 2,
          pointBackgroundColor: accentColor,
          pointBorderColor: isLight ? '#fff' : '#0f172a',
          pointBorderWidth: 2,
          pointHoverRadius: 6,
          tension: 0.4,
          fill: true,
          backgroundColor: (ctx) => {
            const area = ctx.chart.chartArea;
            if (!area) return 'transparent';
            const g = ctx.chart.ctx.createLinearGradient(0, area.top, 0, area.bottom);
            g.addColorStop(0, 'rgba(59, 130, 246, 0.4)');
            g.addColorStop(1, 'rgba(59, 130, 246, 0.05)');
            return g;
          }
        }]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        interaction: { mode: 'index', intersect: false },
        layout: { padding: { top: 20, right: 15, bottom: 5, left: (inst === 'panel' ? 5 : 5) } },
        plugins: {
          legend: { display: false },
          tooltip: {
            enabled: true,
            backgroundColor: 'rgba(17,24,39,0.95)',
            titleFont: { size: 13, weight: '700' },
            bodyFont: { size: 12 },
            padding: 12,
            displayColors: false,
            callbacks: {
              label: (item) => `Ventas: ${fmtARS(item.raw)}`,
              footer: () => `Promedio: ${fmtARS(avg)}`
            }
          }
        },
        scales: {
          x: {
            grid: { display: false },
            ticks: {
              color: axisColor,
              font: { size: 10 },
              maxRotation: 0,
              autoSkip: true,
              maxTicksLimit: inst === 'panel' ? 8 : 24
            }
          },
          y: {
            beginAtZero: true,
            grid: { color: gridColor, drawBorder: false },
            ticks: {
              color: axisColor,
              font: { size: 10 },
              callback: (v) => v >= 1000 ? (v / 1000) + 'k' : v,
              maxTicksLimit: 5
            }
          }
        },
        animation: false
      }
    });

    if (inst === 'modal') chartHoraModal = chart; else chartHoraPanel = chart;
  }
  function renderChartSemana(currentPairs, prevPairs) {
    const el = document.getElementById('chart-semana-canvas'); if (!el || typeof Chart === 'undefined') return;
    destroyChart(chartSemana);
    const labels = currentPairs.map(p => dateOnly(p.day));
    const curData = currentPairs.map(p => p.total);
    // Alinear prev según cantidad de días (si faltan, rellenar)
    const prevMap = new Map(prevPairs.map(p => [dateOnly(p.day), p.total]));
    const prevData = labels.map(day => prevMap.get(day) || 0);
    chartSemana = new Chart(el.getContext('2d'), {
      type: 'line',
      data: {
        labels, datasets: [
          { label: 'Actual', data: curData, borderColor: '#10b981', backgroundColor: 'rgba(16,185,129,.25)', tension: .2 },
          { label: 'Anterior', data: prevData, borderColor: '#3b82f6', backgroundColor: 'rgba(59,130,246,.20)', tension: .2 }
        ]
      },
      options: { responsive: true, plugins: { legend: { position: 'bottom' } }, scales: { y: { beginAtZero: true } } }
    });
  }

  function computeUsuariosRows(list) {
    const map = new Map();
    for (const t of list) {
      const u = String(t.user || t.empleado || '').trim() || '—';
      const tot = Number(t.total || t.monto || 0) || 0;
      const cur = map.get(u) || { count: 0, total: 0 };
      cur.count += 1; cur.total += tot;
      map.set(u, cur);
    }
    return Array.from(map.entries()).map(([u, v]) => ({ u, count: v.count, total: v.total })).sort((a, b) => b.total - a.total);
  }

  function renderChartUsuariosTotal(rows) {
    const el = document.getElementById('chart-users-total-canvas-modal') || document.getElementById('chart-users-total-canvas');
    if (!el || typeof Chart === 'undefined') return;
    destroyChart(chartUsersTotal);

    const labels = rows.map(r => r.u);
    const data = rows.map(r => r.total);
    const isLight = document.documentElement && document.documentElement.getAttribute('data-theme') === 'light';
    const axisColor = isLight ? '#1e293b' : '#f8fafc';
    const gridColor = isLight ? 'rgba(0,0,0,0.05)' : 'rgba(255,255,255,0.05)';

    chartUsersTotal = new Chart(el.getContext('2d'), {
      type: 'bar',
      data: {
        labels,
        datasets: [{
          label: 'Monto Total',
          data,
          backgroundColor: (ctx) => {
            const { chartArea, ctx: c } = ctx.chart;
            if (!chartArea) return '#10b981';
            const g = c.createLinearGradient(chartArea.left, 0, chartArea.right, 0);
            g.addColorStop(0, '#10b981');
            g.addColorStop(1, '#34d399');
            return g;
          },
          borderColor: '#059669',
          borderWidth: 1,
          borderRadius: 8,
          barPercentage: 0.7,
          categoryPercentage: 0.8
        }]
      },
      options: {
        indexAxis: 'y',
        responsive: true,
        maintainAspectRatio: false,
        layout: { padding: { top: 5, right: 35, bottom: 5, left: 5 } },
        plugins: {
          legend: { display: false },
          tooltip: {
            backgroundColor: 'rgba(17, 24, 39, 0.95)',
            padding: 12,
            cornerRadius: 12,
            callbacks: { label: (item) => ` Total: ${fmtARS(item.raw)}` }
          }
        },
        scales: {
          x: {
            display: true,
            beginAtZero: true,
            grid: { color: gridColor, drawBorder: false },
            ticks: { color: axisColor, font: { family: 'Outfit', size: 10 }, callback: (v) => fmtARS(v), maxTicksLimit: 5 }
          },
          y: {
            grid: { display: false },
            ticks: { color: axisColor, font: { family: 'Outfit', size: 11, weight: '600' } }
          }
        },
        animation: false
      }
    });
  }

  function renderChartUsuariosCount(rows) {
    const el = document.getElementById('chart-users-count-canvas');
    if (!el || typeof Chart === 'undefined') return;
    destroyChart(chartUsersCount);

    const labels = rows.map(r => r.u);
    const data = rows.map(r => r.count);
    const isLight = document.documentElement && document.documentElement.getAttribute('data-theme') === 'light';
    const axisColor = isLight ? '#1e293b' : '#f8fafc';
    const gridColor = isLight ? 'rgba(0,0,0,0.05)' : 'rgba(255,255,255,0.05)';

    chartUsersCount = new Chart(el.getContext('2d'), {
      type: 'bar',
      data: {
        labels,
        datasets: [{
          label: 'Tickets',
          data,
          backgroundColor: (ctx) => {
            const { chartArea, ctx: c } = ctx.chart;
            if (!chartArea) return '#3b82f6';
            const g = c.createLinearGradient(chartArea.left, 0, chartArea.right, 0);
            g.addColorStop(0, '#3b82f6');
            g.addColorStop(1, '#60a5fa');
            return g;
          },
          borderColor: '#2563eb',
          borderWidth: 1,
          borderRadius: 8,
          barPercentage: 0.7,
          categoryPercentage: 0.8
        }]
      },
      options: {
        indexAxis: 'y',
        responsive: true,
        maintainAspectRatio: false,
        layout: { padding: { top: 5, right: 35, bottom: 5, left: 5 } },
        plugins: {
          legend: { display: false },
          tooltip: {
            backgroundColor: 'rgba(17, 24, 39, 0.95)',
            padding: 12,
            cornerRadius: 12,
            callbacks: { label: (item) => ` ${item.raw} tickets` }
          }
        },
        scales: {
          x: {
            display: true,
            beginAtZero: true,
            grid: { color: gridColor, drawBorder: false },
            ticks: { color: axisColor, font: { family: 'Outfit', size: 10 }, maxTicksLimit: 5 }
          },
          y: {
            grid: { display: false },
            ticks: { color: axisColor, font: { family: 'Outfit', size: 11, weight: '600' } }
          }
        },
        animation: false
      }
    });
  }

  function renderTopProductsChart(list) {
    const el = document.getElementById('chart-top-canvas');
    if (!el || typeof Chart === 'undefined') return;
    destroyChart(chartTop);

    const labels = list.map(x => x.nombre || '—');
    const data = list.map(x => Number(x.unidades || 0));
    const isLight = document.documentElement && document.documentElement.getAttribute('data-theme') === 'light';
    const axisColor = isLight ? '#1e293b' : '#f8fafc';
    const gridColor = isLight ? 'rgba(0,0,0,0.05)' : 'rgba(255,255,255,0.05)';

    chartTop = new Chart(el.getContext('2d'), {
      type: 'bar',
      data: {
        labels,
        datasets: [{
          label: 'Unidades',
          data,
          backgroundColor: (ctx) => {
            const { chartArea, ctx: c } = ctx.chart;
            if (!chartArea) return '#8b5cf6';
            const g = c.createLinearGradient(chartArea.left, 0, chartArea.right, 0);
            g.addColorStop(0, '#8b5cf6');
            g.addColorStop(1, '#a855f7');
            return g;
          },
          borderColor: '#7c3aed',
          borderWidth: 1,
          borderRadius: 8,
          barPercentage: 0.7,
          categoryPercentage: 0.8
        }]
      },
      options: {
        indexAxis: 'y',
        responsive: true,
        maintainAspectRatio: false,
        layout: { padding: { top: 5, right: 35, bottom: 5, left: 5 } },
        plugins: {
          legend: { display: false },
          tooltip: {
            backgroundColor: 'rgba(17, 24, 39, 0.95)',
            padding: 12,
            cornerRadius: 12,
            callbacks: { label: (item) => ` ${item.raw} unidades` }
          }
        },
        scales: {
          x: {
            display: true,
            beginAtZero: true,
            grid: { color: gridColor, drawBorder: false },
            ticks: { color: axisColor, font: { family: 'Outfit', size: 10 }, maxTicksLimit: 5 }
          },
          y: {
            grid: { display: false },
            ticks: { color: axisColor, font: { family: 'Outfit', size: 11, weight: '600' } }
          }
        },
        animation: false
      }
    });
  }

  window.loadStats = async function () {
    if (window.STATS_LOADED) return;
    window.STATS_LOADED = true;
    console.log('Cargando estadísticas...');
    try {
      LAST_CLEAR_TS = localStorage.getItem('pos_last_clear_ts') || null;
    } catch {
      LAST_CLEAR_TS = null;
    }
    let all = await loadTickets();
    if (!Array.isArray(all)) all = [];
    const fromInput = $('#st-from');
    const toInput = $('#st-to');
    const applyBtn = $('#st-apply');
    const clearBtn = $('#st-clear');
    const expBtn = $('#st-export');
    const reloadBtn = document.getElementById('st-reload');
    const rangeSelect = document.getElementById('st-range');
    const openTopBtn = document.getElementById('open-modal-top');
    const openHoraBtn = document.getElementById('open-modal-hora');
    const openDiaBtn = document.getElementById('open-modal-dia');
    const openMetodoBtn = document.getElementById('open-modal-metodo');
    const openUsuariosBtn = document.getElementById('open-modal-usuarios');
    const exportDiaBtn = document.getElementById('export-dia');
    const exportMetodoBtn = document.getElementById('export-metodo');
    const exportHoraBtn = document.getElementById('export-hora');
    const exportUsuariosBtn = document.getElementById('export-usuarios');
    const exportGananciasPanelBtn = document.getElementById('export-ganancias-panel');
    const gananciasPanelModeBtn = document.getElementById('ganancias-panel-mode');
    const openDiariosBtn = document.getElementById('open-modal-diarios');
    const openVirtualBtn = document.getElementById('open-modal-virtual');
    const openCajasBtn = document.getElementById('open-modal-cajas');
    const openCierresFolderBtn = document.getElementById('open-cierres-folder');
    const modalTickets = document.getElementById('modal-tickets');
    const modalUsuarios = document.getElementById('modal-usuarios');
    const modalTop = document.getElementById('modal-top');
    const modalHora = document.getElementById('modal-hora');
    const modalDia = document.getElementById('modal-dia');
    const modalMetodo = document.getElementById('modal-metodo');
    const modalDiarios = document.getElementById('modal-diarios');
    const modalVirtual = document.getElementById('modal-virtual');
    const modalGanancias = document.getElementById('modal-ganancias');
    const modalCajas = document.getElementById('modal-cajas');
    const productToggleBtn = document.getElementById('product-toggle');
    const sinvContainerModal = document.getElementById('sinventas-container-modal');
    const chartTopModalEl = document.getElementById('chart-top-modal');
    const diaModeVentasBtn = document.getElementById('dia-mode-ventas');
    const diaModeGananciasBtn = document.getElementById('dia-mode-ganancias');
    const diaChartModeBtn = document.getElementById('dia-chart-mode');
    const horaChartModeBtn = document.getElementById('hora-chart-mode');
    const ganChartModeBtn = document.getElementById('gan-chart-mode');
    const metodoChartModeBtn = document.getElementById('metodo-chart-mode');
    statsModalCajas = modalCajas;
    let FILTERS = { fromTs: undefined, toTs: undefined, day: undefined, method: undefined };
    window.refreshStatsUI = () => { try { applyRange(FILTERS.fromTs, FILTERS.toTs, FILTERS.day, FILTERS.method); } catch { } };

    document.addEventListener('themeChanged', () => {
      if (typeof window.refreshStatsUI === 'function') {
        window.refreshStatsUI();
      }
    });
    let productView = 'top';

    function updateProductView() {
      if (!productToggleBtn || !sinvContainerModal || !chartTopModalEl) return;
      if (productView === 'top') {
        productToggleBtn.textContent = 'Ver productos sin ventas';
        chartTopModalEl.style.display = '';
        sinvContainerModal.style.display = 'none';
      } else {
        productToggleBtn.textContent = 'Ver top productos';
        chartTopModalEl.style.display = 'none';
        sinvContainerModal.style.display = '';
      }
    }

    if (gananciasPanelModeBtn) {
      gananciasPanelModeBtn.addEventListener('click', () => {
        chartGanPanelMode = chartGanPanelMode === 'wave' ? 'bars' : 'wave';
        gananciasPanelModeBtn.setAttribute('data-mode', chartGanPanelMode === 'wave' ? 'line' : 'bars');
        if (chartGanPanelPairs && chartGanPanelPairs.length) {
          renderGananciasPanel(chartGanPanelPairs);
        }
      });
    }

    function updateModalDiaToggle() {
      if (!diaModeVentasBtn || !diaModeGananciasBtn) return;
      if (modalDiaMode === 'ganancias') {
        diaModeGananciasBtn.classList.add('primary');
        diaModeVentasBtn.classList.remove('primary');
      } else {
        diaModeVentasBtn.classList.add('primary');
        diaModeGananciasBtn.classList.remove('primary');
      }
    }

    function renderModalDiaView() {
      const wrap = document.getElementById('chart-dia-modal-list');
      if (!Array.isArray(modalDiaPairs) || !modalDiaPairs.length || !wrap) return;
      // Ensure today and yesterday are always present in the list
      const todayKey = dayKey(new Date().getTime());
      const yesterdayDate = new Date(); yesterdayDate.setDate(yesterdayDate.getDate() - 1);
      const yesterdayKey = dayKey(yesterdayDate.getTime());
      const existingDays = new Set(modalDiaPairs.map(p => p.day));
      const extraDays = [todayKey, yesterdayKey].filter(k => !existingDays.has(k));
      const allPairs = [
        ...modalDiaPairs,
        ...extraDays.map(k => ({ day: k, ventas: 0, ganancias: 0, total: 0 }))
      ].sort((a, b) => a.day.localeCompare(b.day));
      const listPairs = allPairs.slice().reverse(); // newest first for the list
      const chartPairs = modalDiaPairs.slice(); // chronological for the chart
      const useGanancias = modalDiaMode === 'ganancias';
      const isLightModalDia = document.documentElement && document.documentElement.getAttribute('data-theme') === 'light';
      const values = listPairs.map(p => useGanancias ? Number(p.ganancias || p.total || 0) : Number(p.ventas || p.total || 0));
      const max = Math.max(1, ...values);
      // Update day count badge
      const countEl = document.getElementById('dia-list-count');
      if (countEl) countEl.textContent = listPairs.length + ' días';
      wrap.innerHTML = listPairs.map((p, idx) => {
        let ventas = Number(p.ventas || 0) || 0;
        let ganancias = Number(p.ganancias || 0) || 0;
        const baseTotal = Number(p.total || 0) || 0;
        if (!ventas && !ganancias && baseTotal) {
          if (useGanancias) ganancias = baseTotal; else ventas = baseTotal;
        }
        const val = values[idx] || 0;
        const pct = Math.max(8, Math.round((val / max) * 100));
        const title = `Ventas: ${fmtARS(ventas)} — Ganancias: ${fmtARS(ganancias)}`;
        const barColor = useGanancias
          ? 'linear-gradient(90deg, #10b981, #059669)'
          : (isLightModalDia ? 'linear-gradient(90deg, #6366f1, #a855f7)' : 'linear-gradient(90deg, #6366f1, #818cf8)');
        return `
        <div class="bar-row" data-day="${p.day}" title="${title}">
          <div class="bar-label">${dateOnly(p.day)}</div>
          <div class="bar-track"><div class="bar" style="width:${pct}%; background:${barColor};"></div></div>
          <div class="bar-value"><span class="bar-value-symbol">$</span><span class="bar-value-num">${fmtARSNum(val)}</span></div>
        </div>
      `;
      }).join('');
      wrap.querySelectorAll('.bar-row').forEach(row => {
        row.addEventListener('click', () => {
          const day = row.getAttribute('data-day');
          openStatsDayDetalle(day);
        });
      });
      // Reset scroll after layout is computed (modal may not be visible yet)
      requestAnimationFrame(() => {
        const sc = document.getElementById('dia-list-scroll') || wrap.parentElement;
        if (sc) sc.scrollTop = 0;
      });
      renderChartDiaCanvas(chartPairs, modalDiaMode);
    }

    async function computeGanancias(fromTs, toTs) {
      const key = String(fromTs || '') + '|' + String(toTs || '');
      if (lastGananciasKey === key && lastGananciasResult) return lastGananciasResult;
      const filtered2 = all.filter(t => withinRange(t.fecha_local || t.fecha || '', fromTs, toTs));
      const details = await Promise.all(filtered2.map(t => httpJSON(`/api/tickets/${t.numero}`)).map(p => p.catch(() => null)));
      const dayMap = new Map();
      const hourSums = new Array(24).fill(0);
      const ventasDayMap = new Map();
      for (const d of details) {
        if (!d || !Array.isArray(d.items)) continue;
        const rawHead = d.fecha_local || d.fecha || '';
        const dk = dayKey(rawHead);
        const m = String(rawHead).match(/[ T](\d{2}):(\d{2})/);
        const hk = m ? String(Math.max(0, Math.min(23, Number(m[1]) || 0))).padStart(2, '0') : '00';
        const ventasTicket = Number(d.total || 0) || 0;
        let gainSum = 0;
        for (const it of d.items) {
          const qty = Number(it.qty || it.cantidad || 0);
          const costo = Number(it.costo || 0);
          const mpct = Number(it.margen_pct || 0);
          if (qty > 0) {
            let gain = 0;
            const pu = Number(it.precio || 0);
            if (costo > 0 && mpct > 0) {
              gain = (costo * (mpct / 100)) * qty;
            } else if (costo > 0 && pu > 0) {
              gain = (pu - costo) * qty;
            }
            if (gain > 0) gainSum += gain;
          }
        }
        if (ventasTicket > 0) {
          ventasDayMap.set(dk, (ventasDayMap.get(dk) || 0) + ventasTicket);
        }
        if (gainSum > 0) {
          dayMap.set(dk, (dayMap.get(dk) || 0) + gainSum);
          const h = Number(hk) || 0;
          if (h >= 0 && h < 24) hourSums[h] += gainSum;
        }
      }
      let pairs = Array.from(dayMap.entries()).map(([day, total]) => ({ day, total })).sort((a, b) => a.day.localeCompare(b.day));
      pairs = ensureFullDayRange(pairs, fromTs, toTs);
      let ventasPairs = Array.from(ventasDayMap.entries()).map(([day, total]) => ({ day, total })).sort((a, b) => a.day.localeCompare(b.day));
      try { ventasPairs = ensureFullDayRange(ventasPairs, fromTs, toTs); } catch { }
      const totalNum = pairs.reduce((s, p) => s + p.total, 0);
      let label = '';
      if (fromTs && toTs) {
        const f = new Date(fromTs).toLocaleDateString('es-AR');
        const t = new Date(toTs).toLocaleDateString('es-AR');
        label = `del ${f} al ${t}`;
      } else if (fromTs) {
        const f = new Date(fromTs).toLocaleDateString('es-AR');
        label = `desde ${f}`;
      } else if (toTs) {
        const t = new Date(toTs).toLocaleDateString('es-AR');
        label = `hasta ${t}`;
      } else {
        try {
          if (pairs.length) {
            const f = new Date(pairs[0].day + 'T00:00:00').toLocaleDateString('es-AR');
            const t = new Date(pairs[pairs.length - 1].day + 'T00:00:00').toLocaleDateString('es-AR');
            label = `del ${f} al ${t}`;
          } else {
            label = 'todos los datos';
          }
        } catch {
          label = 'todos los datos';
        }
      }
      const result = { pairs, hourSums, totalNum, label, ventasPairs };
      lastGananciasKey = key;
      lastGananciasResult = result;
      return result;
    }

    async function computeCajasByDay(fromTs, toTs) {
      const from = fromTs ? new Date(fromTs).toISOString().slice(0, 10) : '';
      const to = toTs ? new Date(toTs).toISOString().slice(0, 10) : '';
      let url = '/api/stats/cajas';
      if (from && to) {
        url += `?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}`;
      }
      let list = [];
      try {
        list = await httpJSON(url);
        if (!Array.isArray(list)) list = [];
      } catch {
        list = [];
      }
      const map = new Map();
      for (const c of list) {
        const dk = cajaDayKey(c);
        if (!dk) continue;
        map.set(dk, (map.get(dk) || 0) + 1);
      }
      return map;
    }

    async function applyRange(fromTs, toTs, day, method) {
      FILTERS = { fromTs, toTs, day, method };
      LAST_STATS_FROM_TS = fromTs;
      LAST_STATS_TO_TS = toTs;
      try {
        const lc = localStorage.getItem('pos_last_clear_ts') || null;
        if (lc && lc !== LAST_CLEAR_TS) {
          LAST_CLEAR_TS = lc;
          let fresh = await loadTickets();
          if (!Array.isArray(fresh)) fresh = [];
          all = fresh;
        }
      } catch { }
      let filtered = all.filter(t => withinRange(t.fecha_local || t.fecha || '', fromTs, toTs));
      if (day) filtered = filtered.filter(t => ticketDayKey(t) === day);
      if (method) {
        filtered = filtered.filter(t => String(t.metodo || t.metodo_pago || t.medio_pago || t.medio || '').toUpperCase() === method);
      }
      lastFilteredTickets = Array.isArray(filtered) ? filtered.slice() : [];
      renderKPIs(computeSummary(filtered));
      renderByDay(filtered);
      if (!lastFilteredTickets.length) {
        const wrapMetodo = document.getElementById('chart-metodo');
        if (wrapMetodo) {
          wrapMetodo.innerHTML = `<div class="muted" style="padding:12px">Sin ventas en el período</div>`;
        }
        try { destroyChart(chartMetodo); } catch { }
        try { destroyChart(chartMetodoSerie); } catch { }
      } else {
        renderByMetodo(filtered);
        {
          const map = new Map();
          for (const t of filtered) {
            const total = Number(t.total || t.monto || 0) || 0;
            if (!total) continue;
            const rawMetodo = t.metodo || t.metodo_pago || t.medio_pago || t.medio || '';
            acumularMetodosDesdePagos(map, t.pagos, total, rawMetodo);
          }
          const allMethods = ['EFECTIVO', 'CLOVER', 'MERCADOPAGO'];
          const entries = allMethods.map(m => ({ m, total: Number(map.get(m) || 0) }));
          renderChartMetodoCanvas(entries);
        }
      }
      renderChartHora(filtered);
      renderTickets(filtered);
      renderUsuarios(filtered);
      const uRows = computeUsuariosRows(filtered);
      renderUsuariosBars(uRows);
      const top = await loadTopProducts(fromTs, toTs);
      renderTopProducts(top);
      const sinv = await loadSinVentas(fromTs, toTs);
      if (modalTop) modalTop.__sinvList = Array.isArray(sinv) ? sinv : [];
      renderSinVentas(sinv);
      try {
        const g = await computeGanancias(fromTs, toTs);
        renderGananciasPanel(g.pairs);
      } catch { }
    }

    function quickRange(days) {
      const now = new Date(); const to = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59).getTime();
      const from = days === 0
        ? new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0).getTime()
        : new Date(now.getTime() - (days * 24 * 60 * 60 * 1000)).setHours(0, 0, 0, 0);
      if (fromInput) fromInput.value = new Date(from).toISOString().slice(0, 10);
      if (toInput) toInput.value = new Date(to).toISOString().slice(0, 10);
      applyRange(from, to);
    }

    if (rangeSelect) {
      rangeSelect.addEventListener('change', () => {
        const r = String(rangeSelect.value || '');
        if (r === 'todo') {
          if (fromInput) fromInput.value = '';
          if (toInput) toInput.value = '';
          applyRange(undefined, undefined, undefined, undefined);
        } else if (r === 'hoy') quickRange(0);
        else if (r === '7') quickRange(7);
        else if (r === '30') quickRange(30);
      });
    }

    if (applyBtn) {
      applyBtn.addEventListener('click', () => {
        const from = fromInput?.value ? new Date(fromInput.value + 'T00:00:00').getTime() : undefined;
        const to = toInput?.value ? new Date(toInput.value + 'T23:59:59').getTime() : undefined;
        applyRange(from, to);
      });
    }

    // Borrar tickets y resetear estadísticas
    try {
      const clearBtn = document.getElementById('st-clear-tickets');
      if (clearBtn) {
        clearBtn.addEventListener('click', async () => {
          const ok = window.confirm('¿Borrar todos los tickets y turnos? Esta acción no se puede deshacer.');
          if (!ok) return;
          try {
            const r = await fetch('/api/admin/dev/clear-tickets', { method: 'POST', credentials: 'include' });
            const j = await r.json().catch(() => ({}));
            if (r.ok && j.ok) {
              all = [];
              lastGananciasKey = null;
              lastGananciasResult = null;
              LAST_STATS_METODOS = { rows: [], totals: { efectivo: 0, debito: 0, qr: 0 } };
              if (fromInput) fromInput.value = '';
              if (toInput) toInput.value = '';
              await applyRange(undefined, undefined, undefined, undefined);
              try {
                const zeroTotals = { efectivo: 0, debito: 0, qr: 0 };
                renderByMetodo(zeroTotals);
                renderChartMetodoCanvas([
                  { m: 'EFECTIVO', total: 0 },
                  { m: 'CLOVER', total: 0 },
                  { m: 'MERCADOPAGO', total: 0 }
                ]);
                const wrapMetodo = document.getElementById('chart-metodo');
                if (wrapMetodo) {
                  const allMethods = ['EFECTIVO', 'CLOVER', 'MERCADOPAGO'];
                  const max = 1;
                  wrapMetodo.innerHTML = allMethods.map(m => `
                  <div class="bar-row" data-method="${m}">
                    <div class="bar-label">${m}</div>
                    <div class="bar-track"><div class="bar bar-accent" style="width:${Math.max(10, Math.round((0 / max) * 100))}%"></div></div>
                    <div class="bar-value"><span class="bar-value-symbol">$</span><span class="bar-value-num">0</span></div>
                  </div>
                `).join('');
                }
              } catch { }
              try {
                const now = String(Date.now());
                localStorage.setItem('pos_cleared_tickets', now);
                localStorage.setItem('pos_last_clear_ts', now);
              } catch { }
              try {
                try { window.clearAllArqueosLocal?.(); } catch { }
                try { clearAllArqueosLocalStats(); } catch { }
              } catch { }
              try {
                const tbody = document.getElementById('st-tbody-modal');
                if (tbody) tbody.innerHTML = `<tr><td colspan="5" style="padding:12px" class="muted">Sin tickets en el período</td></tr>`;
                const mt = document.getElementById('modal-tickets');
                if (mt) { mt.classList.add('hidden'); mt.setAttribute('aria-hidden', 'true'); }
              } catch { }
            } else {
              alert('Error al borrar tickets.');
            }
          } catch {
            alert('Error al borrar tickets.');
          }
        });
      }
    } catch { }
    if (expBtn) { expBtn.addEventListener('click', async () => { const from = FILTERS.fromTs; const to = FILTERS.toTs; let filtered = all.filter(t => withinRange(t.fecha_local || t.fecha || '', from, to)); if (FILTERS.day) filtered = filtered.filter(t => ticketDayKey(t) === FILTERS.day); if (FILTERS.method) filtered = filtered.filter(t => String(t.metodo || t.metodo_pago || t.medio_pago || t.medio || '').toUpperCase() === FILTERS.method); await exportExcel(filtered, from, to); }); }

    if (reloadBtn) {
      reloadBtn.addEventListener('click', (e) => {
        e.preventDefault();
        try {
          location.reload();
        } catch { }
      });
    }
    if (exportDiaBtn) {
      exportDiaBtn.addEventListener('click', async () => {
        const fromTs = fromInput?.value ? new Date(fromInput.value + 'T00:00:00').getTime() : undefined;
        const toTs = toInput?.value ? new Date(toInput.value + 'T23:59:59').getTime() : undefined;
        const filtered2 = all.filter(t => withinRange(t.fecha_local || t.fecha || '', fromTs, toTs));
        const byDay = groupBy(filtered2, t => ticketDayKey(t));
        let pairs = Array.from(byDay.entries()).map(([day, list]) => {
          const total = list.reduce((s, t) => s + (Number(t.total || t.monto || 0) || 0), 0);
          const count = list.length;
          const avg = count ? total / count : 0;
          return { day, total, count, avg };
        }).sort((a, b) => a.day.localeCompare(b.day));
        try { pairs = ensureFullDayRange(pairs, fromTs, toTs); } catch { }
        const totalPeriodo = pairs.reduce((s, p) => s + (Number(p.total || 0) || 0), 0);
        const totalTickets = pairs.reduce((s, p) => s + (Number(p.count || 0) || 0), 0);
        const promedioTicketPeriodo = totalTickets ? Math.round(totalPeriodo / totalTickets) : 0;
        const promedioDiario = pairs.length ? Math.round(totalPeriodo / pairs.length) : 0;

        const { pairs: ganPairsRaw, totalNum: totalGanNum } = await computeGanancias(fromTs, toTs);
        let ganPairs = Array.isArray(ganPairsRaw) ? ganPairsRaw.slice() : [];
        try { ganPairs = ensureFullDayRange(ganPairs, fromTs, toTs); } catch { }
        const totalGananciasPeriodo = Math.round(Number(totalGanNum || 0) || 0);
        const diasGanConDatos = ganPairs.filter(p => (Number(p.total || 0) || 0) > 0).length;
        const promedioGananciasDiario = ganPairs.length ? Math.round(totalGananciasPeriodo / ganPairs.length) : 0;

        const esc = (v) => String(v == null ? '' : v).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
        const xlCell = (v, type = 'String') => `<Cell><Data ss:Type="${type}">${esc(v)}</Data></Cell>`;
        const xlRow = (arr) => `<Row>${arr.map(([v, type]) => xlCell(v, type || 'String')).join('')}</Row>`;
        function sheet(name, rowsArr) {
          const rowsXml = rowsArr.map(r => xlRow(r));
          return `<Worksheet ss:Name="${esc(name)}"><Table>${rowsXml.join('')}</Table></Worksheet>`;
        }

        const rangeRow = buildRangeHeader(fromTs, toTs);

        const rowsVentas = [
          [['SECCION', 'String'], ['Ventas por día', 'String']],
          [[rangeRow[0], 'String'], [rangeRow[1], 'String']],
          [],
          [['Métrica', 'String'], ['Valor', 'String']],
          [['Ventas totales período', 'String'], [Math.round(totalPeriodo), 'Number']],
          [['Tickets totales período', 'String'], [totalTickets, 'Number']],
          [['Promedio ticket período', 'String'], [promedioTicketPeriodo, 'Number']],
          [['Promedio diario (sobre todos los días)', 'String'], [promedioDiario, 'Number']],
          [],
          [['Fecha', 'String'], ['Tickets', 'String'], ['Total', 'String'], ['TicketPromedio', 'String']],
          ...pairs.map(p => [
            [dateOnly(p.day), 'String'],
            [Number(p.count || 0) || 0, 'Number'],
            [Math.round(Number(p.total || 0) || 0), 'Number'],
            [Math.round(Number(p.avg || 0) || 0), 'Number']
          ]),
          [],
          [['TOTAL PERIODO', 'String'], ['', 'String'], [totalTickets, 'Number'], [Math.round(totalPeriodo), 'Number']]
        ];

        const rowsGanancias = [
          [['SECCION', 'String'], ['Ganancias por día', 'String']],
          [[rangeRow[0], 'String'], [rangeRow[1], 'String']],
          [],
          [['Métrica', 'String'], ['Valor', 'String']],
          [['Ganancias totales período', 'String'], [totalGananciasPeriodo, 'Number']],
          [['Días con ganancias > 0', 'String'], [diasGanConDatos, 'Number']],
          [['Promedio diario (sobre todos los días)', 'String'], [promedioGananciasDiario, 'Number']],
          [],
          [['Fecha', 'String'], ['Ganancia', 'String']],
          ...ganPairs.map(p => [
            [dateOnly(p.day), 'String'],
            [Math.round(Number(p.total || 0) || 0), 'Number']
          ]),
          [],
          [['TOTAL PERIODO', 'String'], ['', 'String'], [totalGananciasPeriodo, 'Number']]
        ];

        const sVentas = sheet('Ventas por día', rowsVentas);
        const sGan = sheet('Ganancias por día', rowsGanancias);

        const wb = `<?xml version="1.0"?>\n<?mso-application progid="Excel.Sheet"?>\n<Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet" xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:x="urn:schemas-microsoft-com:office:excel" xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet">${sVentas}${sGan}</Workbook>`;
        const blob = new Blob([wb], { type: 'application/vnd.ms-excel' });
        const suffix = buildRangeSuffix(fromTs, toTs);
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `ventas_y_ganancias_por_dia${suffix}.xls`;
        a.click();
        setTimeout(() => URL.revokeObjectURL(url), 5000);
      });
    }
    if (exportGananciasPanelBtn) {
      exportGananciasPanelBtn.addEventListener('click', async () => {
        const fromTs = fromInput?.value ? new Date(fromInput.value + 'T00:00:00').getTime() : undefined;
        const toTs = toInput?.value ? new Date(toInput.value + 'T23:59:59').getTime() : undefined;
        const g = await computeGanancias(fromTs, toTs);
        const pairs = Array.isArray(g?.pairs) ? g.pairs : [];
        const totalGananciasPeriodo = Math.round(Number(g?.totalNum || 0) || 0);
        const headerRange = buildRangeHeader(fromTs, toTs);
        const header = ['Fecha', 'Ganancia'];
        const rows = [
          headerRange,
          [],
          ['Métrica', 'Valor'],
          ['Ganancias totales período', totalGananciasPeriodo],
          [],
          header,
          ...pairs.map(p => [dateOnly(p.day), Math.round(Number(p.total || 0) || 0)]),
          [],
          ['TOTAL PERIODO', '', totalGananciasPeriodo]
        ];
        const suffix = buildRangeSuffix(fromTs, toTs);
        downloadCSV(`ganancias_resumen${suffix}.csv`, [], rows);
      });
    }
    if (exportMetodoBtn) {
      exportMetodoBtn.addEventListener('click', () => {
        const fromTs = fromInput?.value ? new Date(fromInput.value + 'T00:00:00').getTime() : FILTERS.fromTs;
        const toTs = toInput?.value ? new Date(toInput.value + 'T23:59:59').getTime() : FILTERS.toTs;
        const data = LAST_STATS_METODOS && Array.isArray(LAST_STATS_METODOS.rows) ? LAST_STATS_METODOS.rows : [];
        const dayTotals = new Map();
        const dayMethod = new Map();
        if (data.length) {
          for (const r of data) {
            const day = String(r.day || '').slice(0, 10);
            if (!day) continue;
            const name = String(r.method || '').toUpperCase();
            const val = Number(r.total || 0) || 0;
            if (!name || !val) continue;
            dayTotals.set(day, (dayTotals.get(day) || 0) + val);
            let inner = dayMethod.get(day);
            if (!inner) { inner = new Map(); dayMethod.set(day, inner); }
            inner.set(name, (inner.get(name) || 0) + val);
          }
        } else {
          let filtered2 = all.filter(t => withinRange(t.fecha_local || t.fecha || '', fromTs, toTs));
          if (FILTERS.day) {
            filtered2 = filtered2.filter(t => dayKey(t.fecha_local || t.fecha || '') === FILTERS.day);
          }
          if (FILTERS.method) {
            filtered2 = filtered2.filter(t => String(t.metodo || t.metodo_pago || t.medio_pago || t.medio || '').toUpperCase() === FILTERS.method);
          }
          for (const t of filtered2) {
            const dKey = dayKey(t.fecha_local || t.fecha || '');
            const total = Number(t.total || t.monto || 0) || 0;
            if (!total) continue;
            const pagos = Array.isArray(t.pagos) ? t.pagos : [];
            if (pagos.length) {
              let sumPagos = 0;
              for (const p of pagos) {
                const mNorm = normalizarMetodo(p && (p.metodo || p.medio));
                const monto = Number(p && p.monto || 0) || 0;
                if (!mNorm || !monto) continue;
                sumPagos += monto;
                let inner = dayMethod.get(dKey);
                if (!inner) { inner = new Map(); dayMethod.set(dKey, inner); }
                inner.set(mNorm, (inner.get(mNorm) || 0) + monto);
              }
              if (sumPagos) {
                dayTotals.set(dKey, (dayTotals.get(dKey) || 0) + sumPagos);
              }
            } else {
              const raw = String(t.metodo || t.metodo_pago || t.medio_pago || t.medio || '').toLowerCase();
              if (!raw) continue;
              let m = '';
              if (raw.includes('efect')) m = 'EFECTIVO';
              else if (raw.includes('deb') || raw.includes('tarj') || raw.includes('clover')) m = 'CLOVER';
              else if (raw.includes('qr') || raw.includes('mp') || raw.includes('mercado')) m = 'MERCADOPAGO';
              if (!m) continue;
              dayTotals.set(dKey, (dayTotals.get(dKey) || 0) + total);
              let inner = dayMethod.get(dKey);
              if (!inner) { inner = new Map(); dayMethod.set(dKey, inner); }
              inner.set(m, (inner.get(m) || 0) + total);
            }
          }
        }
        let dayPairs = Array.from(dayTotals.entries()).map(([day, total]) => ({ day, total })).sort((a, b) => a.day.localeCompare(b.day));
        try { dayPairs = ensureFullDayRange(dayPairs, fromTs, toTs); } catch { }
        const days = dayPairs.map(p => p.day);
        const methods = ['EFECTIVO', 'CLOVER', 'MERCADOPAGO'];
        const header = ['Fecha', 'EFECTIVO', 'CLOVER', 'MERCADOPAGO', 'TotalDia', 'PctEfectivo', 'PctClover', 'PctMercadoPago'];
        const rows = [
          buildRangeHeader(fromTs, toTs),
          [],
          ['Métrica', 'Valor'],
          ['Total período', 0],
          [],
          header
        ];
        const totalsPeriodo = new Array(methods.length).fill(0);
        let totalPeriodo = 0;
        for (const day of days) {
          const inner = dayMethod.get(day);
          let sum = 0;
          const vals = methods.map((m, idx) => {
            const v = inner ? (inner.get(m) || 0) : 0;
            sum += v;
            totalsPeriodo[idx] += v;
            return v;
          });
          const totalDia = sum || 1;
          const pctE = totalDia ? (vals[0] / totalDia) * 100 : 0;
          const pctD = totalDia ? (vals[1] / totalDia) * 100 : 0;
          const pctQ = totalDia ? (vals[2] / totalDia) * 100 : 0;
          const sumRounded = Math.round(sum);
          const valsRounded = vals.map(v => Math.round(v));
          rows.push([dateOnly(day), ...valsRounded, sumRounded, pctE, pctD, pctQ]);
          totalPeriodo += sumRounded;
        }
        if (totalPeriodo > 0) {
          const pctPeriodo = totalsPeriodo.map(v => totalPeriodo ? (v / totalPeriodo) * 100 : 0);
          rows[3] = ['Total período', Math.round(totalPeriodo)];
          rows.push([]);
          rows.push(['TOTAL PERIODO', ...totalsPeriodo.map(v => Math.round(v)), Math.round(totalPeriodo), pctPeriodo[0], pctPeriodo[1], pctPeriodo[2]]);
        }
        const suffix = buildRangeSuffix(fromTs, toTs);
        downloadCSV(`distribucion_por_metodo${suffix}.csv`, [], rows);
      });
    }
    if (exportHoraBtn) {
      exportHoraBtn.addEventListener('click', () => {
        const fromTs = fromInput?.value ? new Date(fromInput.value + 'T00:00:00').getTime() : undefined;
        const toTs = toInput?.value ? new Date(toInput.value + 'T23:59:59').getTime() : undefined;
        const filtered2 = all.filter(t => withinRange(t.fecha_local || t.fecha || '', fromTs, toTs));
        const hours = Array.from({ length: 24 }, (_, h) => h);
        const sums = new Array(24).fill(0);
        const counts = new Array(24).fill(0);
        for (const t of filtered2) {
          const raw = String(t.fecha_local || t.fecha || '').trim();
          let h = 0;
          const m = raw.match(/[ T](\d{2}):(\d{2})/);
          if (m) h = Math.max(0, Math.min(23, Number(m[1]) || 0));
          sums[h] += Number(t.total || t.monto || 0) || 0;
          counts[h] += 1;
        }
        const totalPeriodo = sums.reduce((s, n) => s + n, 0) || 0;
        const header = ['Hora', 'Tickets', 'Total', 'PctPeriodo'];
        const totalTickets = counts.reduce((s, n) => s + n, 0);
        const horasConVentas = sums.filter(v => (Number(v) || 0) > 0).length;
        const promedioHora = sums.length ? Math.round((totalPeriodo || 0) / sums.length) : 0;
        const promedioTicket = totalTickets ? Math.round((totalPeriodo || 0) / totalTickets) : 0;
        const rows = [
          buildRangeHeader(fromTs, toTs),
          [],
          ['Métrica', 'Valor'],
          ['Ventas totales período', Math.round(totalPeriodo || 0)],
          ['Tickets totales período', totalTickets],
          ['Horas con ventas > 0', horasConVentas],
          ['Promedio por hora (sobre todas las horas)', promedioHora],
          ['Promedio por ticket', promedioTicket],
          [],
          header,
          ...hours.map((h, idx) => {
            const label = String(h).padStart(2, '0') + ':00';
            const tot = Math.round(Number(sums[idx] || 0) || 0);
            const cnt = Number(counts[idx] || 0) || 0;
            const baseTotal = totalPeriodo || 1;
            const pct = baseTotal ? (tot / baseTotal) * 100 : 0;
            return [label, cnt, tot, pct];
          }),
          [],
          ['TOTAL PERIODO', '', totalTickets, Math.round(totalPeriodo || 0)]
        ];
        const suffix = buildRangeSuffix(fromTs, toTs);
        downloadCSV(`ventas_por_hora${suffix}.csv`, [], rows);
      });
    }
    if (exportUsuariosBtn) {
      exportUsuariosBtn.addEventListener('click', () => {
        const fromTs = fromInput?.value ? new Date(fromInput.value + 'T00:00:00').getTime() : FILTERS.fromTs;
        const toTs = toInput?.value ? new Date(toInput.value + 'T23:59:59').getTime() : FILTERS.toTs;
        let filtered2 = all.filter(t => withinRange(t.fecha_local || t.fecha || '', fromTs, toTs));
        if (FILTERS.day) {
          filtered2 = filtered2.filter(t => dayKey(t.fecha_local || t.fecha || '') === FILTERS.day);
        }
        if (FILTERS.method) {
          filtered2 = filtered2.filter(t => String(t.metodo || t.metodo_pago || t.medio_pago || t.medio || '').toUpperCase() === FILTERS.method);
        }
        const rowsAgg = computeUsuariosRows(filtered2);
        const header = ['Usuario', 'Tickets', 'Total', 'TicketPromedio'];
        const totalPeriodo = rowsAgg.reduce((s, r) => s + (Number(r.total || 0) || 0), 0);
        const totalTickets = rowsAgg.reduce((s, r) => s + (Number(r.count || 0) || 0), 0);
        const promedioTicketPeriodo = totalTickets ? Math.round(totalPeriodo / totalTickets) : 0;
        const usuariosConVentas = rowsAgg.filter(r => (Number(r.total || 0) || 0) > 0).length;
        const rows = [
          buildRangeHeader(fromTs, toTs),
          [],
          ['Métrica', 'Valor'],
          ['Ventas totales período', Math.round(totalPeriodo)],
          ['Tickets totales período', totalTickets],
          ['Usuarios con ventas > 0', usuariosConVentas],
          ['Promedio ticket período', promedioTicketPeriodo],
          [],
          header,
          ...rowsAgg.map(r => {
            const cnt = Number(r.count || 0) || 0;
            const tot = Math.round(Number(r.total || 0) || 0);
            const avg = cnt ? Math.round(tot / cnt) : 0;
            return [r.u, cnt, tot, avg];
          }),
          [],
          ['TOTAL PERIODO', '', totalTickets, Math.round(totalPeriodo)]
        ];
        const suffix = buildRangeSuffix(fromTs, toTs);
        downloadCSV(`ventas_por_usuario${suffix}.csv`, [], rows);
      });
    }
    if (openTopBtn && modalTop) {
      openTopBtn.addEventListener('click', async () => {
        const fromTs = fromInput?.value ? new Date(fromInput.value + 'T00:00:00').getTime() : undefined;
        const toTs = toInput?.value ? new Date(toInput.value + 'T23:59:59').getTime() : undefined;
        const list = await loadTopProducts(fromTs, toTs);
        modalTop.__topList = Array.isArray(list) ? list : [];
        productView = 'top';
        updateProductView();
        renderTopProducts(modalTop.__topList, 'modal');
        openModal(modalTop);
        const periodEl = document.getElementById('top-period');
        if (periodEl) {
          let label = '';
          if (fromTs && toTs) { const f = new Date(fromTs).toLocaleDateString('es-AR'); const t = new Date(toTs).toLocaleDateString('es-AR'); label = `del ${f} al ${t}`; }
          else if (fromTs) { const f = new Date(fromTs).toLocaleDateString('es-AR'); label = `desde ${f}`; }
          else if (toTs) { const t = new Date(toTs).toLocaleDateString('es-AR'); label = `hasta ${t}`; }
          else { label = 'últimos 30 días'; }
          periodEl.textContent = label;
        }
        const inp = document.getElementById('top-search');
        if (inp && !inp.dataset.bound) {
          inp.dataset.bound = '1';
          inp.addEventListener('input', () => {
            const q = String(inp.value || '').trim().toLowerCase();
            const src = Array.isArray(modalTop.__topList) ? modalTop.__topList : [];
            const filtered = q ? src.filter(x => String(x.nombre || '').toLowerCase().includes(q)) : src;
            renderTopProducts(filtered, 'modal');
          });
        }
      });
    }

    if (productToggleBtn && modalTop) {
      productToggleBtn.addEventListener('click', async () => {
        if (!modalTop) return;
        productView = productView === 'top' ? 'sinv' : 'top';
        if (productView === 'top') {
          const src = Array.isArray(modalTop.__topList) ? modalTop.__topList : [];
          renderTopProducts(src, 'modal');
        } else {
          let src = Array.isArray(modalTop.__sinvList) ? modalTop.__sinvList : null;
          if (!src) {
            const fromTs = fromInput?.value ? new Date(fromInput.value + 'T00:00:00').getTime() : undefined;
            const toTs = toInput?.value ? new Date(toInput.value + 'T23:59:59').getTime() : undefined;
            const list = await loadSinVentas(fromTs, toTs);
            src = Array.isArray(list) ? list : [];
            modalTop.__sinvList = src;
          }
          renderSinVentas(src);
        }
        updateProductView();
      });
    }
    if (diaModeVentasBtn) {
      diaModeVentasBtn.addEventListener('click', () => {
        if (modalDiaMode === 'ventas') return;
        modalDiaMode = 'ventas';
        updateModalDiaToggle();
        renderModalDiaView();
      });
    }
    if (diaModeGananciasBtn) {
      diaModeGananciasBtn.addEventListener('click', () => {
        if (modalDiaMode === 'ganancias') return;
        modalDiaMode = 'ganancias';
        updateModalDiaToggle();
        renderModalDiaView();
      });
    }
    if (diaChartModeBtn) {
      diaChartModeBtn.addEventListener('click', () => {
        modalDiaChartMode = modalDiaChartMode === 'bars' ? 'wave' : 'bars';
        diaChartModeBtn.setAttribute('data-mode', modalDiaChartMode === 'wave' ? 'line' : 'bars');
        renderModalDiaView();
      });
    }
    if (horaChartModeBtn) {
      horaChartModeBtn.addEventListener('click', () => {
        modalHoraChartMode = modalHoraChartMode === 'line' ? 'bars' : 'line';
        horaChartModeBtn.setAttribute('data-mode', modalHoraChartMode === 'line' ? 'line' : 'bars');
        if (Array.isArray(modalHoraTickets)) {
          renderChartHora(modalHoraTickets, 'modal');
        }
      });
    }
    if (openHoraBtn) {
      openHoraBtn.addEventListener('click', async () => {
        const fromTs = fromInput?.value ? new Date(fromInput.value + 'T00:00:00').getTime() : undefined;
        const toTs = toInput?.value ? new Date(toInput.value + 'T23:59:59').getTime() : undefined;
        let filtered2 = all.filter(t => withinRange(t.fecha_local || t.fecha || '', fromTs, toTs));
        modalHoraTickets = Array.isArray(filtered2) ? filtered2.slice() : [];
        modalHoraChartMode = 'line';
        if (horaChartModeBtn) horaChartModeBtn.setAttribute('data-mode', 'line');
        openModal(modalHora);
        renderChartHora(modalHoraTickets, 'modal');
      });
    }
    if (openDiaBtn) {
      openDiaBtn.addEventListener('click', async () => {
        const fromTs = FILTERS.fromTs;
        const toTs = FILTERS.toTs;
        const baseTickets = Array.isArray(lastFilteredTickets) && lastFilteredTickets.length
          ? lastFilteredTickets
          : all.filter(t => withinRange(t.fecha_local || t.fecha || '', fromTs, toTs));
        if (!Array.isArray(baseTickets) || !baseTickets.length) {
          modalDiaPairs = [];
          modalDiaMetaByDay = {};
          const wrap = document.getElementById('chart-dia-modal-list');
          if (wrap) {
            wrap.innerHTML = `<div class="muted" style="padding:12px">Sin ventas en el período</div>`;
          }
          try { destroyChart(chartDia); } catch { }
          try {
            const canvas = document.getElementById('chart-dia-modal-canvas') || document.getElementById('chart-dia-canvas');
            if (canvas && canvas.getContext) {
              const ctx = canvas.getContext('2d');
              if (ctx) ctx.clearRect(0, 0, canvas.width || 0, canvas.height || 0);
            }
          } catch { }
          modalDiaMode = 'ventas';
          modalDiaChartMode = 'bars';
          updateModalDiaToggle();
          if (diaChartModeBtn) diaChartModeBtn.setAttribute('data-mode', 'bars');
          openModal(modalDia);
          return;
        }
        const byDay = groupBy(baseTickets, t => ticketDayKey(t));
        const dayMeta = new Map();
        for (const [day, list] of byDay.entries()) {
          const methods = new Map();
          let ticketsCount = 0;
          for (const t of list) {
            ticketsCount += 1;
            const mRaw = String(t.metodo || t.metodo_pago || t.medio_pago || t.medio || '').toUpperCase();
            const mKey = mRaw || 'OTROS';
            let info = methods.get(mKey);
            if (!info) {
              info = { tickets: 0, total: 0 };
              methods.set(mKey, info);
            }
            info.tickets += 1;
            info.total += Number(t.total || t.monto || 0) || 0;
          }
          dayMeta.set(day, { tickets: ticketsCount, methods });
        }
        let ventasPairs = Array.from(byDay.entries()).map(([day, list]) => ({
          day,
          total: list.reduce((s, t) => s + (Number(t.total || t.monto || 0) || 0), 0)
        })).sort((a, b) => a.day.localeCompare(b.day));
        ventasPairs = ensureFullDayRange(ventasPairs, fromTs, toTs);
        let gananciasMap = new Map();
        let ventasFromGanMap = new Map();
        try {
          const g = await computeGanancias(fromTs, toTs);
          gananciasMap = new Map((Array.isArray(g.pairs) ? g.pairs : []).map(p => [p.day, Number(p.total || 0) || 0]));
          if (Array.isArray(g.ventasPairs)) {
            ventasFromGanMap = new Map(g.ventasPairs.map(p => [p.day, Number(p.total || 0) || 0]));
          }
        } catch { }
        modalDiaPairs = ventasPairs.map(p => {
          const ventasBase = ventasFromGanMap.size ? Number(ventasFromGanMap.get(p.day) || 0) || 0 : Number(p.total || 0) || 0;
          const gananciasBase = Number(gananciasMap.get(p.day) || 0) || 0;
          return {
            day: p.day,
            ventas: ventasBase,
            ganancias: gananciasBase
          };
        });
        let cajasByDay = new Map();
        try {
          cajasByDay = await computeCajasByDay(fromTs, toTs);
        } catch {
          cajasByDay = new Map();
        }
        modalDiaMetaByDay = {};
        for (const p of modalDiaPairs) {
          const meta = dayMeta.get(p.day) || null;
          const cajasCount = cajasByDay.has(p.day) ? Number(cajasByDay.get(p.day) || 0) || 0 : 0;
          const methodsArr = [];
          if (meta && meta.methods) {
            for (const [mKey, info] of meta.methods.entries()) {
              methodsArr.push({
                method: mKey,
                tickets: Number(info.tickets || 0) || 0,
                total: Number(info.total || 0) || 0
              });
            }
            methodsArr.sort((a, b) => b.total - a.total);
          }
          modalDiaMetaByDay[p.day] = {
            tickets: meta ? Number(meta.tickets || 0) || 0 : 0,
            cajas: cajasCount,
            methods: methodsArr
          };
        }
        modalDiaMode = 'ventas';
        modalDiaChartMode = 'bars';
        updateModalDiaToggle();
        if (diaChartModeBtn) diaChartModeBtn.setAttribute('data-mode', 'bars');
        renderModalDiaView();
        openModal(modalDia);
        // Force list scroll to top — multi-attempt to handle CSS transitions
        const _resetDiaScroll = () => {
          const sc = document.getElementById('dia-list-scroll');
          if (sc) sc.scrollTop = 0;
        };
        _resetDiaScroll();
        requestAnimationFrame(_resetDiaScroll);
        setTimeout(_resetDiaScroll, 50);
        setTimeout(_resetDiaScroll, 150);
        setTimeout(_resetDiaScroll, 300);
      });
    }
    if (openMetodoBtn) {
      openMetodoBtn.addEventListener('click', async () => {
        const fromTs = FILTERS.fromTs;
        const toTs = FILTERS.toTs;
        let filtered2 = all.filter(t => withinRange(t.fecha_local || t.fecha || '', fromTs, toTs));
        if (FILTERS.day) filtered2 = filtered2.filter(t => dayKey(t.fecha_local || t.fecha || '') === FILTERS.day);
        if (FILTERS.method) {
          filtered2 = filtered2.filter(t => String(t.metodo || t.metodo_pago || t.medio_pago || t.medio || '').toUpperCase() === FILTERS.method);
        }
        if (!Array.isArray(filtered2) || !filtered2.length) {
          const wrap = document.getElementById('metodo-line-card') || document.getElementById('chart-metodo-line-canvas')?.parentNode || null;
          if (wrap && wrap.innerHTML != null) {
            wrap.innerHTML = `<div class="muted" style="padding:12px">Sin ventas por método en el período</div>`;
          }
          try { destroyChart(chartMetodoSerie); } catch { }
          try { destroyChart(chartMetodo); } catch { }
          openModal(modalMetodo);
          return;
        }
        const dayTotals = new Map();
        const dayMethod = new Map();
        let totalAcum = 0;
        for (const t of filtered2) {
          const dKey = dayKey(t.fecha_local || t.fecha || '');
          const total = Number(t.total || t.monto || 0) || 0;
          const rawMetodo = t.metodo || t.metodo_pago || t.medio_pago || t.medio || '';
          const pagos = Array.isArray(t.pagos) ? t.pagos : [];
          if (!total) continue;
          totalAcum += total;
          if (pagos.length) {
            let sumPagos = 0;
            for (const p of pagos) {
              const mNorm = normalizarMetodo(p && (p.metodo || p.medio));
              const monto = Number(p && p.monto || 0) || 0;
              if (!mNorm || !monto) continue;
              sumPagos += monto;
              let inner = dayMethod.get(dKey);
              if (!inner) { inner = new Map(); dayMethod.set(dKey, inner); }
              inner.set(mNorm, (inner.get(mNorm) || 0) + monto);
            }
            if (sumPagos) {
              dayTotals.set(dKey, (dayTotals.get(dKey) || 0) + sumPagos);
            }
          } else {
            const mNorm = normalizarMetodo(rawMetodo);
            if (!mNorm) continue;
            dayTotals.set(dKey, (dayTotals.get(dKey) || 0) + total);
            let inner = dayMethod.get(dKey);
            if (!inner) { inner = new Map(); dayMethod.set(dKey, inner); }
            inner.set(mNorm, (inner.get(mNorm) || 0) + total);
          }
        }
        let dayPairs = Array.from(dayTotals.entries()).map(([day, total]) => ({ day, total })).sort((a, b) => a.day.localeCompare(b.day));
        try { dayPairs = ensureFullDayRange(dayPairs, FILTERS.fromTs, FILTERS.toTs); } catch { }
        const days = dayPairs.map(p => p.day);
        const methods = ['EFECTIVO', 'CLOVER', 'MERCADOPAGO'];
        const colors = ['#22c55e', '#3b82f6', '#f97316'];
        const series = methods.map((m, idx) => ({
          label: m,
          data: days.map(day => {
            const inner = dayMethod.get(day);
            return inner ? (inner.get(m) || 0) : 0;
          }),
          color: colors[idx] || '#6b7280'
        }));

        metodoModalDays = days;
        metodoModalSeries = series;
        metodoModalChartMode = 'line';
        if (metodoChartModeBtn) metodoChartModeBtn.setAttribute('data-mode', 'line');
        renderChartMetodoLinea(days, series);

        const totalByMethod = new Map();
        for (const [, inner] of dayMethod.entries()) {
          for (const [m, val] of inner.entries()) {
            totalByMethod.set(m, (totalByMethod.get(m) || 0) + val);
          }
        }
        const allMethods = ['EFECTIVO', 'CLOVER', 'MERCADOPAGO'];
        const entries = allMethods.map(m => ({
          m,
          total: Number(totalByMethod.get(m) || 0)
        }));
        metodoModalEntries = entries;
        renderChartMetodoCanvas(entries);

        const totalEl = document.getElementById('metodo-total');
        const periodEl = document.getElementById('metodo-period');
        if (totalEl) totalEl.textContent = fmtARS(totalAcum);
        if (periodEl) {
          let label = '';
          if (fromTs && toTs) { label = `del ${new Date(fromTs).toLocaleDateString('es-AR')} al ${new Date(toTs).toLocaleDateString('es-AR')}`; }
          else if (fromTs) { label = `desde ${new Date(fromTs).toLocaleDateString('es-AR')}`; }
          else if (toTs) { label = `hasta ${new Date(toTs).toLocaleDateString('es-AR')}`; }
          else { label = 'últimos 30 días'; }
          periodEl.textContent = label;
        }

        setMetodoMode('serie');
        openModal(modalMetodo);
        return;
      });
    }
    if (openUsuariosBtn) {
      openUsuariosBtn.addEventListener('click', () => {
        const fromTs = FILTERS.fromTs;
        const toTs = FILTERS.toTs;
        let filtered2 = all.filter(t => withinRange(t.fecha_local || t.fecha || '', fromTs, toTs));
        if (FILTERS.day) filtered2 = filtered2.filter(t => dayKey(t.fecha_local || t.fecha || '') === FILTERS.day);
        if (FILTERS.method) {
          filtered2 = filtered2.filter(t => String(t.metodo || t.metodo_pago || t.medio_pago || t.medio || '').toUpperCase() === FILTERS.method);
        }
        const rows = computeUsuariosRows(filtered2);
        renderChartUsuariosTotal(rows);
        renderUsuarios(filtered2);
        openModal(modalUsuarios);
      });
    }
    if (openDiariosBtn) {
      openDiariosBtn.addEventListener('click', async () => {
        const fromTs = fromInput?.value ? new Date(fromInput.value + 'T00:00:00').getTime() : undefined;
        const toTs = toInput?.value ? new Date(toInput.value + 'T23:59:59').getTime() : undefined;
        const filtered2 = all.filter(t => withinRange(t.fecha_local || t.fecha || '', fromTs, toTs));
        const details = await Promise.all(filtered2.map(t => httpJSON(`/api/tickets/${t.numero}`)).map(p => p.catch(() => null)));
        const map = new Map();
        for (const d of details) {
          if (!d || !Array.isArray(d.items)) continue;
          const sum = d.items.filter(it => String(it.codigo || '').trim().toUpperCase() === 'DIARIOS')
            .reduce((acc, it) => acc + (Number(it.qty || it.cantidad || 0) * Number(it.precio || 0) || 0), 0);
          if (sum > 0) {
            const k = dayKey(d.fecha || d.fecha_local || '');
            map.set(k, (map.get(k) || 0) + sum);
          }
        }
        let pairs = Array.from(map.entries()).map(([day, total]) => ({ day, total })).sort((a, b) => a.day.localeCompare(b.day));
        pairs = pairs.sort((a, b) => a.day.localeCompare(b.day));
        renderDiariosBars(pairs);
        const totalEl = document.getElementById('diarios-total');
        const periodEl = document.getElementById('diarios-period');
        if (totalEl) {
          const totalNum = pairs.reduce((s, p) => s + p.total, 0);
          totalEl.textContent = fmtARS(totalNum);
        }
        if (periodEl) {
          let label = '';
          if (fromTs && toTs) { const f = new Date(fromTs).toLocaleDateString('es-AR'); const t = new Date(toTs).toLocaleDateString('es-AR'); label = `del ${f} al ${t}`; }
          else if (fromTs) { const f = new Date(fromTs).toLocaleDateString('es-AR'); label = `desde ${f}`; }
          else if (toTs) { const t = new Date(toTs).toLocaleDateString('es-AR'); label = `hasta ${t}`; }
          else { label = 'últimos 30 días'; }
          periodEl.textContent = label;
        }
        openModal(modalDiarios);
      });
    }
    if (openVirtualBtn) {
      openVirtualBtn.addEventListener('click', async () => {
        const fromTs = fromInput?.value ? new Date(fromInput.value + 'T00:00:00').getTime() : undefined;
        const toTs = toInput?.value ? new Date(toInput.value + 'T23:59:59').getTime() : undefined;
        const filtered2 = all.filter(t => withinRange(t.fecha_local || t.fecha || '', fromTs, toTs));
        const details = await Promise.all(filtered2.map(t => httpJSON(`/api/tickets/${t.numero}`)).map(p => p.catch(() => null)));
        const map = new Map();
        for (const d of details) {
          if (!d || !Array.isArray(d.items)) continue;
          const sum = d.items.filter(it => String(it.codigo || '').trim().toUpperCase() === 'VIRTUAL')
            .reduce((acc, it) => acc + (Number(it.qty || it.cantidad || 0) * Number(it.precio || 0) || 0), 0);
          if (sum > 0) {
            const k = dayKey(d.fecha_local || d.fecha || '');
            map.set(k, (map.get(k) || 0) + sum);
          }
        }
        let pairs = Array.from(map.entries()).map(([day, total]) => ({ day, total })).sort((a, b) => a.day.localeCompare(b.day));
        pairs = pairs.sort((a, b) => a.day.localeCompare(b.day));
        renderVirtualBars(pairs);
        const totalEl = document.getElementById('virtual-total');
        const periodEl = document.getElementById('virtual-period');
        if (totalEl) {
          const totalNum = pairs.reduce((s, p) => s + p.total, 0);
          totalEl.textContent = fmtARS(totalNum);
        }
        if (periodEl) {
          let label = '';
          if (fromTs && toTs) { const f = new Date(fromTs).toLocaleDateString('es-AR'); const t = new Date(toTs).toLocaleDateString('es-AR'); label = `del ${f} al ${t}`; }
          else if (fromTs) { const f = new Date(fromTs).toLocaleDateString('es-AR'); label = `desde ${f}`; }
          else if (toTs) { const t = new Date(toTs).toLocaleDateString('es-AR'); label = `hasta ${t}`; }
          else { label = 'últimos 30 días'; }
          periodEl.textContent = label;
        }
        openModal(modalVirtual);
      });
    }
    if (openCajasBtn && modalCajas) {
      openCajasBtn.addEventListener('click', async () => {
        const fromTs = fromInput?.value ? new Date(fromInput.value + 'T00:00:00').getTime() : undefined;
        const toTs = toInput?.value ? new Date(toInput.value + 'T23:59:59').getTime() : undefined;
        const from = fromTs ? new Date(fromTs).toISOString().slice(0, 10) : '';
        const to = toTs ? new Date(toTs).toISOString().slice(0, 10) : '';
        let url = '/api/stats/cajas';
        if (from && to) {
          url += `?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}`;
        }
        let list = [];
        try {
          list = await httpJSON(url);
          if (!Array.isArray(list)) list = [];
        } catch {
          list = [];
        }
        const tbody = document.getElementById('cajas-tbody-modal');
        if (tbody) {
          if (!list.length) {
            statsCajasRows = [];
            statsCajasRendered = 0;
            tbody.innerHTML = `<tr><td colspan="7" style="padding:12px" class="muted">Sin cierres de caja en el período</td></tr>`;
          } else {
            statsCajasRows = list.slice();
            renderStatsCajasMore(true);
          }
        }
        const periodEl = document.getElementById('cajas-period');
        if (periodEl) {
          let label = '';
          if (from && to) { const f = dateOnly(from); const t = dateOnly(to); label = `del ${f} al ${t}`; }
          else if (from) { const f = dateOnly(from); label = `desde ${f}`; }
          else if (to) { const t = dateOnly(to); label = `hasta ${t}`; }
          else { label = 'todas las cajas cerradas'; }
          periodEl.textContent = label;
        }
        openModal(modalCajas);
      });
    }
    if (modalCajas) {
      const tbodyCajas = document.getElementById('cajas-tbody-modal');
      if (tbodyCajas && !tbodyCajas.dataset.cajaActionsBound) {
        tbodyCajas.dataset.cajaActionsBound = '1';
        tbodyCajas.addEventListener('click', async (e) => {
          const btn = e.target.closest('button[data-action][data-caja-id]');
          if (!btn) return;
          const cajaId = btn.getAttribute('data-caja-id');
          const action = btn.getAttribute('data-action');
          if (!cajaId || !action) return;
          if (action === 'tickets') {
            statsReopenCajasOnChildClose = true;
            closeModal(modalCajas);
            await openCajaTickets(cajaId);
          } else if (action === 'detalle') {
            statsReopenCajasOnChildClose = true;
            closeModal(modalCajas);
            await openCajaDetalleModal(cajaId);
          } else if (action === 'print') {
            await printCajaCierreDesdeStats(cajaId);
          } else if (action === 'arqueo') {
            await openCajaArqueoModal(cajaId);
          }
        });
      }
      const contCajas = modalCajas.querySelector('.table-container');
      if (contCajas && !contCajas.dataset.cajaScrollBound) {
        contCajas.dataset.cajaScrollBound = '1';
        contCajas.addEventListener('scroll', () => {
          try {
            const nearBottom = (contCajas.scrollTop + contCajas.clientHeight) >= (contCajas.scrollHeight - 48);
            if (nearBottom) renderStatsCajasMore(false);
          } catch { }
        });
      }
      if (openCierresFolderBtn && !openCierresFolderBtn.dataset.bound) {
        openCierresFolderBtn.dataset.bound = '1';
        openCierresFolderBtn.addEventListener('click', (e) => {
          e.preventDefault();
          e.stopPropagation();
          if (!window.api || typeof window.api.send !== 'function') {
            try { alert('Disponible solo en la app de escritorio'); } catch (e) { }
            return;
          }
          try {
            window.api.send('caja-cierre:open-folder');
          } catch (e) { }
        });
      }
    }
    const openGananciasBtn = document.getElementById('open-modal-ganancias');
    const bindGananciasOpen = (btn) => {
      if (!btn) return;
      btn.addEventListener('click', async () => {
        const fromTs = fromInput?.value ? new Date(fromInput.value + 'T00:00:00').getTime() : undefined;
        const toTs = toInput?.value ? new Date(toInput.value + 'T23:59:59').getTime() : undefined;
        try {
          const g = await computeGanancias(fromTs, toTs);
          gananciasModalMetaByDay = {};
          try {
            let filtered2 = all.filter(t => withinRange(t.fecha_local || t.fecha || '', fromTs, toTs));
            const byDay = groupBy(filtered2, t => ticketDayKey(t));
            const gainMap = new Map((Array.isArray(g.pairs) ? g.pairs : []).map(p => [p.day, Number(p.total || 0) || 0]));
            for (const [day, list] of byDay.entries()) {
              let ventas = 0;
              let efectivo = 0;
              let debito = 0;
              let qr = 0;
              for (const t of list) {
                const total = Number(t.total || t.monto || 0) || 0;
                ventas += total;
                const rawMetodo = t.metodo || t.metodo_pago || t.medio_pago || t.medio || '';
                const pagos = Array.isArray(t.pagos) ? t.pagos : [];
                if (pagos.length) {
                  for (const p of pagos) {
                    const mNorm = normalizarMetodo(p && (p.metodo || p.medio));
                    const monto = Number(p && p.monto || 0) || 0;
                    if (!mNorm || !monto) continue;
                    if (mNorm === 'EFECTIVO') efectivo += monto;
                    else if (mNorm === 'CLOVER') debito += monto;
                    else if (mNorm === 'MERCADOPAGO') qr += monto;
                  }
                } else {
                  const mNorm = normalizarMetodo(rawMetodo);
                  if (mNorm === 'EFECTIVO') efectivo += total;
                  else if (mNorm === 'CLOVER') debito += total;
                  else if (mNorm === 'MERCADOPAGO') qr += total;
                }
              }
              const ganancias = Number(gainMap.get(day) || 0) || 0;
              gananciasModalMetaByDay[day] = { ventas, ganancias, efectivo, debito, qr };
            }
          } catch { }
          gananciasModalChartMode = 'bars';
          if (ganChartModeBtn) ganChartModeBtn.setAttribute('data-mode', 'bars');
          try { renderGananciasCharts(g.pairs, g.hourSums); } catch { }
          const totalEl = document.getElementById('ganancias-total');
          const periodEl = document.getElementById('ganancias-period');
          if (totalEl) {
            totalEl.textContent = fmtARS(g.totalNum);
          }
          if (periodEl) {
            periodEl.textContent = g.label;
          }
          openModal(modalGanancias);
          try {
            setGananciasMode('dia');
          } catch { }
        } catch { }
      });
    };
    bindGananciasOpen(openGananciasBtn);
    const reopenCajasIfNeeded = () => {
      if (statsReopenCajasOnChildClose && modalCajas) {
        statsReopenCajasOnChildClose = false;
        openModal(modalCajas);
      }
    };
    const posTicketsModal = document.getElementById('tickets-modal');
    if (posTicketsModal) {
      posTicketsModal.querySelectorAll('[data-close="tickets-modal"]').forEach(btn => {
        if (!btn.dataset.bound) {
          btn.dataset.bound = '1';
          btn.addEventListener('click', () => {
            closeCajaTicketsModalElement();
            reopenCajasIfNeeded();
          });
        }
      });
      const bdPos = posTicketsModal.querySelector('.modal-backdrop');
      if (bdPos && !bdPos.dataset.bound) {
        bdPos.dataset.bound = '1';
        bdPos.addEventListener('click', () => {
          closeCajaTicketsModalElement();
          reopenCajasIfNeeded();
        });
      }
    }
    const horaModal = document.getElementById('hora-range-modal');
    if (horaModal) {
      const bdHora = horaModal.querySelector('.modal-backdrop');
      if (bdHora && !bdHora.dataset.bound) {
        bdHora.dataset.bound = '1';
        bdHora.addEventListener('click', () => {
          closeHoraRangeModal();
        });
      }
      document.getElementById('close-hora-range')?.addEventListener('click', () => {
        closeHoraRangeModal();
      });
      document.getElementById('hora-range-clear')?.addEventListener('click', () => {
        cajaHoraFrom = null;
        cajaHoraTo = null;
        const fromList = document.getElementById('hora-from-list');
        const toList = document.getElementById('hora-to-list');
        const fromValue = document.getElementById('hora-from-value');
        const toValue = document.getElementById('hora-to-value');
        if (fromList) {
          fromList.dataset.selected = '';
          fromList.querySelectorAll('button[data-hour]').forEach(b => b.classList.remove('primary'));
        }
        if (toList) {
          toList.dataset.selected = '';
          toList.querySelectorAll('button[data-hour]').forEach(b => b.classList.remove('primary'));
        }
        if (fromValue) fromValue.textContent = '--:--';
        if (toValue) toValue.textContent = '--:--';
        updateHoraRangeSummary();
        closeHoraRangeModal();
        renderCajaTicketsTabla(true);
      });
      document.getElementById('hora-range-apply')?.addEventListener('click', () => {
        const fromList = document.getElementById('hora-from-list');
        const toList = document.getElementById('hora-to-list');
        let vFrom = fromList ? String(fromList.dataset.selected || '').trim() : '';
        let vTo = toList ? String(toList.dataset.selected || '').trim() : '';
        if (vFrom && vTo && vFrom > vTo) {
          const tmp = vFrom;
          vFrom = vTo;
          vTo = tmp;
        }
        cajaHoraFrom = vFrom || null;
        cajaHoraTo = vTo || null;
        closeHoraRangeModal();
        renderCajaTicketsTabla(true);
      });
    }
    document.getElementById('close-modal-tickets')?.addEventListener('click', () => {
      closeModal(modalTickets);
      reopenCajasIfNeeded();
    });
    modalTickets?.querySelector('.modal-backdrop')?.addEventListener('click', () => {
      closeModal(modalTickets);
      reopenCajasIfNeeded();
    });
    document.getElementById('close-modal-usuarios')?.addEventListener('click', () => closeModal(modalUsuarios));
    document.getElementById('close-modal-metodo')?.addEventListener('click', () => closeModal(modalMetodo));
    document.getElementById('close-modal-top')?.addEventListener('click', () => closeModal(modalTop));
    document.getElementById('close-modal-hora')?.addEventListener('click', () => { closeModal(modalHora); try { chartHoraModal && chartHoraModal.destroy(); chartHoraModal = null; } catch { } });
    document.getElementById('close-modal-dia')?.addEventListener('click', () => closeModal(modalDia));
    document.getElementById('close-modal-diarios')?.addEventListener('click', () => closeModal(modalDiarios));
    document.getElementById('close-modal-virtual')?.addEventListener('click', () => closeModal(modalVirtual));
    document.getElementById('close-modal-ganancias')?.addEventListener('click', () => closeModal(modalGanancias));
    document.getElementById('close-modal-cajas')?.addEventListener('click', () => closeModal(modalCajas));
    modalMetodo?.querySelector('.modal-backdrop')?.addEventListener('click', () => closeModal(modalMetodo));
    modalGanancias?.querySelector('.modal-backdrop')?.addEventListener('click', () => closeModal(modalGanancias));
    modalCajas?.querySelector('.modal-backdrop')?.addEventListener('click', () => closeModal(modalCajas));
    document.addEventListener('keydown', (e) => {
      try {
        if (e.key === 'Escape') {
          if (modalDiarios && !modalDiarios.classList.contains('hidden')) {
            closeModal(modalDiarios);
          } else if (modalVirtual && !modalVirtual.classList.contains('hidden')) {
            closeModal(modalVirtual);
          } else if (modalCajas && !modalCajas.classList.contains('hidden')) {
            closeModal(modalCajas);
          } else if (modalGanancias && !modalGanancias.classList.contains('hidden')) {
            closeModal(modalGanancias);
          }
        }
      } catch { }
    }, true);
    initStatsDatePicker();
    if (rangeSelect) rangeSelect.value = 'todo';
    await applyRange(undefined, undefined, undefined, undefined);
  };

  function renderDiariosBars(pairs) {
    const wrap = document.getElementById('chart-diarios'); if (!wrap) return;
    const max = Math.max(1, ...pairs.map(p => p.total || 0));
    wrap.innerHTML = pairs.map(p => `
    <div class="bar-row" data-day="${p.day}">
      <div class="bar-label">${dateOnly(p.day)}</div>
      <div class="bar-track"><div class="bar" style="width:${Math.max(10, Math.round((Number(p.total || 0) / max) * 100))}%"></div></div>
      <div class="bar-value"><span class="bar-value-symbol">$</span><span class="bar-value-num">${fmtARSNum(p.total || 0)}</span></div>
    </div>
  `).join('');
  }
  function renderVirtualBars(pairs) {
    const wrap = document.getElementById('chart-virtual'); if (!wrap) return;
    const max = Math.max(1, ...pairs.map(p => p.total || 0));
    wrap.innerHTML = pairs.map(p => `
    <div class="bar-row" data-day="${p.day}">
      <div class="bar-label">${dateOnly(p.day)}</div>
      <div class="bar-track"><div class="bar" style="width:${Math.max(10, Math.round((Number(p.total || 0) / max) * 100))}%"></div></div>
      <div class="bar-value"><span class="bar-value-symbol">$</span><span class="bar-value-num">${fmtARSNum(p.total || 0)}</span></div>
    </div>
  `).join('');
  }
  function renderGananciasPanel(pairs) {
    chartGanPanelPairs = Array.isArray(pairs) ? pairs.slice() : [];
    const viewPairs = Array.isArray(chartGanPanelPairs) ? chartGanPanelPairs.slice() : [];
    const el = document.getElementById('ganancias-panel-canvas');
    if (!el || typeof Chart === 'undefined') return;
    destroyChart(chartGanPanel);
    const isLight = document.documentElement && document.documentElement.getAttribute('data-theme') === 'light';
    const axisColor = isLight ? '#1e293b' : '#cbd5e1';
    const gridColor = isLight ? 'rgba(15,23,42,.08)' : 'rgba(255,255,255,.08)';
    const labels = viewPairs.map(p => dateOnly(p.day));
    const data = viewPairs.map(p => Number(p.total || 0));
    const max = data.length ? Math.max(...data) : 0;
    const maxIndex = data.length ? data.reduce((mi, v, i) => (v > data[mi] ? i : mi), 0) : 0;
    const isWave = chartGanPanelMode === 'wave';
    chartGanPanel = new Chart(el.getContext('2d'), {
      type: isWave ? 'line' : 'bar',
      data: {
        labels,
        datasets: isWave ? [{
          label: 'Ganancias por día',
          data,
          borderColor: '#22c55e',
          backgroundColor: (ctx) => {
            const chart = ctx.chart;
            const area = chart.chartArea;
            if (!area) return 'rgba(34,197,94,.15)';
            const g = chart.ctx.createLinearGradient(0, area.top, 0, area.bottom);
            g.addColorStop(0, 'rgba(34,197,94,.35)');
            g.addColorStop(1, 'rgba(34,197,94,0)');
            return g;
          },
          borderWidth: 2.5,
          tension: 0.4,
          fill: true,
          pointRadius: 0,
          pointHitRadius: 8,
          pointHoverRadius: 3
        }] : [{
          label: 'Ganancias por día',
          data,
          backgroundColor: (ctx) => {
            const { chart } = ctx;
            const { ctx: cctx, chartArea } = chart;
            if (!chartArea) return '#22c55e';
            const g = cctx.createLinearGradient(0, chartArea.top, 0, chartArea.bottom);
            g.addColorStop(0, 'rgba(34,197,94,.35)');
            g.addColorStop(1, 'rgba(34,197,94,0)');
            return g;
          },
          borderColor: (c) => {
            const base = '#15803d';
            const hi = '#22c55e';
            return c.dataIndex === maxIndex ? hi : base;
          },
          borderWidth: (c) => c.dataIndex === maxIndex ? 2 : 1,
          borderRadius: 6,
          borderSkipped: false,
          hoverBackgroundColor: '#16a34a',
          barPercentage: 0.8,
          categoryPercentage: 0.8
        }]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        interaction: { mode: 'index', intersect: false },
        plugins: {
          legend: { display: false },
          tooltip: {
            enabled: true,
            backgroundColor: isLight ? 'rgba(255,255,255,.98)' : 'rgba(17,24,39,.92)',
            titleColor: isLight ? '#1e293b' : '#ffffff',
            bodyColor: isLight ? '#475569' : '#cbd5e1',
            borderColor: isLight ? 'rgba(79, 70, 229, 0.4)' : 'rgba(255,255,255,.15)',
            borderWidth: 1,
            padding: 8,
            displayColors: false,
            callbacks: {
              title: (items) => items?.[0]?.label || '',
              label: (item) => {
                const v = Number(item.parsed.y || 0);
                const pct = max > 0 ? Math.round((v / max) * 100) : 0;
                return `Ganancia: ${fmtARS(v)} — ${pct}% del máx.`;
              }
            }
          }
        },
        scales: {
          x: { grid: { display: false }, ticks: { color: axisColor, maxRotation: 0, autoSkip: true } },
          y: { beginAtZero: true, grid: { color: gridColor, drawBorder: true }, ticks: { color: axisColor, callback: (v) => fmtARS(v) } }
        },
        layout: { padding: { top: 8, right: 8, bottom: 4, left: 8 } },
        animation: false
      }
    });
  }

  function readArqueosPendientesStats() {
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

  function writeArqueosPendientesStats(list) {
    try {
      localStorage.setItem('pos_arqueos_pendientes', JSON.stringify(list || []));
    } catch { }
  }

  function clearAllArqueosLocalStats() {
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
    try { window.refreshArqueoBadge?.(); } catch { }
  }

  function removeArqueoPendienteStats(cajaId) {
    const idNum = Number(cajaId || 0);
    if (!idNum) return;
    const list = readArqueosPendientesStats();
    const next = list.filter(item => {
      const v = (item && typeof item === 'object' && item.id != null) ? item.id : item;
      return Number(v || 0) !== idNum;
    });
    writeArqueosPendientesStats(next);
    try { window.refreshArqueoBadge?.(); } catch { }
  }

  async function openCajaArqueoModal(cajaId) {
    const idNum = Number(cajaId || 0);
    if (!idNum) return;
    let data = null;
    try {
      data = await httpJSON(`/api/caja/detalle/${encodeURIComponent(idNum)}`);
    } catch {
      data = null;
    }
    let caja = null;
    let medios = null;
    let total = 0;
    if (data && data.ok) {
      caja = data.caja || null;
      medios = data.medios || null;
      total = Number(data.total || 0) || 0;
    }
    if (!caja) {
      const fromStats = (statsCajasRows || []).find(c => Number(c.id) === idNum);
      if (fromStats) {
        caja = {
          id: fromStats.id,
          user_name: fromStats.user || null,
          inicio_local: fromStats.inicio_local || fromStats.inicio_at || null,
          fin_local: fromStats.fin_local || fromStats.fin_at || null
        };
        if (!total) total = Number(fromStats.total || 0) || 0;
        if (!medios) medios = {};
      } else {
        return;
      }
    }
    const inicioLocal = caja.inicio_local || caja.inicio_at || '';
    const finLocal = caja.fin_local || caja.fin_at || '';
    const fechaSolo = inicioLocal ? String(inicioLocal).split(' ')[0] : '—';
    const usuarioNombre = caja.user_name || '—';
    const baseMedios = () => ({
      efectivo: { cant: 0, suma: 0 },
      debito: { cant: 0, suma: 0 },
      qr: { cant: 0, suma: 0 },
      virtual: { cant: 0, suma: 0 },
      diarios: { cant: 0, suma: 0 },
      proveedores: { cant: 0, suma: 0 }
    });
    const m = medios && typeof medios === 'object' ? medios : baseMedios();
    const vEfNum = Number(m.efectivo?.suma || 0);
    const vDebNum = Number(m.debito?.suma || 0);
    const vQrNum = Number(m.qr?.suma || 0);
    const vVirNum = Number(m.virtual?.suma || 0);
    const vDiaNum = Number(m.diarios?.suma || 0);
    const vProvNum = Number(m.proveedores?.suma || 0);
    const salidasExtra = 0;
    const salidasNum = vProvNum + salidasExtra;
    const vEfectivo = fmtARS(vEfNum);
    const vDebito = fmtARS(vDebNum);
    const vQr = fmtARS(vQrNum);
    const vDiarios = fmtARS(vDiaNum);
    const vVirtual = fmtARS(vVirNum);
    const vProv = fmtARS(vProvNum);
    const vSalidas = fmtARS(salidasNum);
    const totalCalc = Number(total || 0);
    const vTotal = fmtARS(totalCalc);
    let tkStats = { total: 0, ef: 0, deb: 0, qr: 0, mix: 0 };
    const totalEsperadoBase = totalCalc - vProvNum - salidasExtra;
    const totalEsperadoTxt = fmtARS(totalEsperadoBase);
    ensureCajaDetalleStyles();
    try {
      const prev = document.getElementById('caja-arqueo-wrap');
      if (prev && prev.parentNode) prev.parentNode.removeChild(prev);
    } catch { }
    const html = `
  <div class="cm-backdrop" id="caja-arqueo-wrap">
    <div class="cm-card" role="dialog" aria-modal="true" aria-label="Arqueo de caja">
      <div class="cm-hd">
        <div class="cm-title">Arqueo de caja #${idNum}</div>
        <button id="caja-arqueo-close" class="cm-btn">✕</button>
      </div>
      <div class="cm-bd" style="display:flex;flex-direction:column;gap:12px;">
        <div class="cm-grid">
          <div class="cm-row"><div class="cm-k">Usuario</div><div class="cm-v">${usuarioNombre}</div></div>
          <div class="cm-row"><div class="cm-k">Fecha</div><div class="cm-v"><div style="margin-top:2px;">${fechaSolo}</div></div></div>
          <div class="cm-row"><div class="cm-k">Inicio</div><div class="cm-v"><div style="margin-top:4px;">${inicioLocal || '—'}</div></div></div>
          <div class="cm-row" style="margin-top:6px;"><div class="cm-k">Cierre</div><div class="cm-v"><div style="margin-top:4px;">${finLocal || '—'}</div></div></div>
        </div>
        <div style="display:flex;flex-direction:column;gap:8px;">
          <div style="display:flex;flex-direction:column;gap:4px;max-width:260px;">
            <div style="font-size:13px;font-weight:600;">Total esperado en caja</div>
            <div style="font-weight:800;font-size:18px;">${totalEsperadoTxt}</div>
          </div>
          <div style="font-size:12px;opacity:.85;">
            Total sistema ${vTotal}
            ${vProvNum ? ` − ${vProv} proveedores` : ''}
          </div>
          <table style="margin-top:6px;font-size:13px;border-collapse:collapse;width:100%;max-width:360px;">
            <tbody>
              <tr><td>Ventas en efectivo</td><td style="text-align:right;">${vEfectivo}</td></tr>
              <tr><td>Ventas en Clover</td><td style="text-align:right;">${vDebito}</td></tr>
              <tr><td>Ventas en MercadoPago</td><td style="text-align:right;">${vQr}</td></tr>
              <tr><td>Proveedores</td><td style="text-align:right;">${vProv}</td></tr>
              <tr><td>Salidas de dinero</td><td style="text-align:right;">${vSalidas}</td></tr>
              <tr><td>VENTA VIRTUAL</td><td style="text-align:right;">${vVirtual}</td></tr>
              <tr><td style="font-weight:700;">Total del turno</td><td style="text-align:right;font-weight:700;">${vTotal}</td></tr>
            </tbody>
          </table>
          <div id="arqueo-diff" style="font-size:13px;opacity:.9;">Arqueo no editable desde estadísticas</div>
        </div>
      </div>
      <div class="cm-ft">
        <button id="caja-arqueo-cancel" class="cm-btn">Cerrar</button>
      </div>
    </div>
  </div>`;
    const wrap = document.createElement('div');
    wrap.innerHTML = html;
    const modal = wrap.firstElementChild;
    document.body.appendChild(modal);
    try {
      statsModalZIndex += 2;
      modal.style.setProperty('z-index', String(statsModalZIndex), 'important');
    } catch { }
    const close = () => {
      try { modal.remove(); } catch { }
    };
    modal.querySelector('#caja-arqueo-close')?.addEventListener('click', close);
    modal.querySelector('#caja-arqueo-cancel')?.addEventListener('click', close);
    wrap.addEventListener('click', e => { if (e.target === modal) close(); });
  }
  let chartGanDia = null, chartGanHora = null;
  function renderGananciasCharts(pairs, hourSums) {
    try {
      const srcPairs = Array.isArray(pairs) ? pairs.slice() : [];
      gananciasModalPairs = srcPairs.slice();
      gananciasModalHourSums = Array.isArray(hourSums) ? hourSums.slice() : [];
      const elDia = document.getElementById('ganancias-dia-canvas');
      const elHora = document.getElementById('ganancias-hora-canvas');
      if (!elDia || !elHora || typeof Chart === 'undefined') return;
      const viewPairsDia = Array.isArray(srcPairs) ? srcPairs.slice() : [];
      const labelsDia = viewPairsDia.map(p => dateOnly(p.day));
      const dataDia = viewPairsDia.map(p => Number(p.total || 0));
      const avgDia = dataDia.length ? (dataDia.reduce((s, n) => s + n, 0) / dataDia.length) : 0;
      const maxDia = dataDia.length ? Math.max(...dataDia) : 0;
      const win7 = 7;
      const movAvgDia = dataDia.map((_, i) => {
        const from = Math.max(0, i - (win7 - 1));
        const slice = dataDia.slice(from, i + 1);
        const sum = slice.reduce((s, n) => s + n, 0);
        return sum / slice.length;
      });
      const isLightDia = document.documentElement && document.documentElement.getAttribute('data-theme') === 'light';
      const axisColorDia = isLightDia ? '#000000' : '#ffffff';
      const gridColorDia = isLightDia ? 'rgba(15,23,42,.10)' : 'rgba(255,255,255,.08)';
      let gradientCacheDia = null;
      const getGradientDia = (ctx, area) => {
        if (!gradientCacheDia || gradientCacheDia.width !== area.width || gradientCacheDia.height !== area.height) {
          const g = ctx.createLinearGradient(0, area.top, 0, area.bottom);
          g.addColorStop(0, 'rgba(34,197,94,.35)');
          g.addColorStop(1, 'rgba(34,197,94,0)');
          gradientCacheDia = { gradient: g, width: area.width, height: area.height };
        }
        return gradientCacheDia.gradient;
      };
      destroyChart(chartGanDia);
      const isWaveDia = gananciasModalChartMode === 'wave';
      const datasetsDia = [];
      if (isWaveDia) {
        datasetsDia.push({
          label: 'Ganancias por día',
          data: dataDia,
          borderColor: '#22c55e',
          backgroundColor: (ctx) => {
            const chart = ctx.chart;
            const area = chart.chartArea;
            if (!area) return 'rgba(34,197,94,.15)';
            return getGradientDia(chart.ctx, area);
          },
          borderWidth: 2.5,
          tension: 0.4,
          fill: true,
          pointRadius: 0,
          pointHitRadius: 8,
          pointHoverRadius: 3
        });
      } else {
        const maxIndexDia = dataDia.length ? dataDia.reduce((mi, v, i) => (v > dataDia[mi] ? i : mi), 0) : 0;
        datasetsDia.push({
          label: 'Ganancias por día',
          data: dataDia,
          backgroundColor: (ctx) => {
            const { chartArea, ctx: c } = ctx.chart;
            return chartArea ? getGradientDia(c, chartArea) : '#22c55e';
          },
          borderColor: (c) => {
            const base = '#15803d';
            const hi = '#22c55e';
            return c.dataIndex === maxIndexDia ? hi : base;
          },
          borderWidth: (c) => c.dataIndex === maxIndexDia ? 2 : 1,
          borderRadius: 6,
          borderSkipped: false,
          hoverBackgroundColor: '#16a34a',
          barPercentage: 0.8,
          categoryPercentage: 0.8
        });
      }
      datasetsDia.push({
        type: 'line',
        label: 'Media móvil (7 días)',
        data: movAvgDia,
        borderColor: '#10b981',
        backgroundColor: 'transparent',
        tension: 0.25,
        pointRadius: 0,
        borderWidth: 2
      });
      chartGanDia = new Chart(elDia.getContext('2d'), {
        type: isWaveDia ? 'line' : 'bar',
        data: { labels: labelsDia, datasets: datasetsDia },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          interaction: { mode: 'index', intersect: false },
          plugins: {
            legend: { display: true, labels: { color: axisColorDia, font: { weight: '700' } } },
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
                  if (item.datasetIndex !== 0) return '';
                  const v = Number(item.parsed.y || 0);
                  const pct = maxDia > 0 ? Math.round((v / maxDia) * 100) : 0;
                  return `Ganancia: ${fmtARS(v)} — ${pct}% del máx.`;
                },
                footer: () => `Promedio: ${fmtARS(avgDia)}`
              }
            }
          },
          scales: {
            x: { grid: { display: false }, ticks: { color: axisColorDia, maxRotation: 0, autoSkip: true } },
            y: { beginAtZero: true, grid: { color: gridColorDia, drawBorder: true }, ticks: { color: axisColorDia, callback: (v) => fmtARS(v), padding: 6 } }
          },
          layout: { padding: { top: 16, right: 12, bottom: 6, left: 8 } }
        }
      });
      const labelsHora = Array.from({ length: 24 }, (_, h) => `${String(h).padStart(2, '0')}:00`);
      const dataHora = labelsHora.map((_, h) => Number(hourSums[h] || 0));
      const maxHora = dataHora.length ? Math.max(...dataHora) : 0;
      const avgHora = dataHora.length ? (dataHora.reduce((s, n) => s + n, 0) / dataHora.length) : 0;
      const winHora = 3;
      const movAvgHora = dataHora.map((_, i) => {
        const from = Math.max(0, i - (winHora - 1));
        const slice = dataHora.slice(from, i + 1);
        const sum = slice.reduce((s, n) => s + n, 0);
        return sum / slice.length;
      });
      destroyChart(chartGanHora);
      const isWaveHora = gananciasModalChartMode === 'wave';
      let gradientCacheHora = null;
      const getGradientHora = (ctx, area) => {
        if (!gradientCacheHora || gradientCacheHora.width !== area.width || gradientCacheHora.height !== area.height) {
          const g = ctx.createLinearGradient(0, area.top, 0, area.bottom);
          g.addColorStop(0, 'rgba(59,130,246,.35)');
          g.addColorStop(1, 'rgba(59,130,246,0)');
          gradientCacheHora = { gradient: g, width: area.width, height: area.height };
        }
        return gradientCacheHora.gradient;
      };
      const datasetsHora = [];
      if (isWaveHora) {
        datasetsHora.push({
          label: 'Ganancias por hora',
          data: dataHora,
          borderColor: '#3b82f6',
          backgroundColor: (ctx) => {
            const chart = ctx.chart;
            const area = chart.chartArea;
            if (!area) return 'rgba(59,130,246,.25)';
            return getGradientHora(chart.ctx, area);
          },
          tension: 0.4,
          pointRadius: 0,
          pointHitRadius: 8,
          pointHoverRadius: 3,
          fill: true,
          borderWidth: 2.5
        });
      } else {
        datasetsHora.push({
          label: 'Ganancias por hora',
          data: dataHora,
          backgroundColor: (ctx) => {
            const { chartArea, ctx: c } = ctx.chart;
            return chartArea ? getGradientHora(c, chartArea) : 'rgba(59,130,246,.25)';
          },
          borderColor: '#3b82f6',
          borderWidth: 1.5,
          borderRadius: 6,
          borderSkipped: false,
          hoverBackgroundColor: '#2563eb',
          barPercentage: 0.9,
          categoryPercentage: 0.9
        });
      }
      datasetsHora.push({
        type: 'line',
        label: 'Media móvil (3 horas)',
        data: movAvgHora,
        borderColor: '#10b981',
        backgroundColor: 'transparent',
        tension: 0.25,
        pointRadius: 0,
        borderDash: [6, 3],
        borderWidth: 2
      });
      const isLightHora = isLightDia;
      const axisColorHora = isLightHora ? '#000000' : '#ffffff';
      const gridColorHora = isLightHora ? 'rgba(15,23,42,.10)' : 'rgba(255,255,255,.08)';
      chartGanHora = new Chart(elHora.getContext('2d'), {
        type: isWaveHora ? 'line' : 'bar',
        data: { labels: labelsHora, datasets: datasetsHora },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          interaction: { mode: 'index', intersect: false },
          plugins: {
            legend: { display: true, labels: { color: axisColorHora, font: { weight: '700' } } },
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
                  if (item.datasetIndex !== 0) return '';
                  const v = Number(item.parsed.y || 0);
                  const pct = maxHora > 0 ? Math.round((v / maxHora) * 100) : 0;
                  return `Ganancia: ${fmtARS(v)} — ${pct}% del máx.`;
                },
                footer: () => `Promedio: ${fmtARS(avgHora)}`
              }
            }
          },
          scales: {
            x: { grid: { display: false }, ticks: { color: axisColorHora, maxRotation: 0, autoSkip: true } },
            y: { beginAtZero: true, grid: { color: gridColorHora, drawBorder: true }, ticks: { color: axisColorHora, callback: (v) => fmtARS(v), padding: 6 } }
          },
          layout: { padding: { top: 16, right: 12, bottom: 6, left: 8 } }
        }
      });
    } catch { }
  }

  function setGananciasMode(mode) {
    const dayCard = document.getElementById('ganancias-dia-card');
    const hourCard = document.getElementById('ganancias-hora-card');
    const dayBtn = document.getElementById('gan-dia-btn');
    const hourBtn = document.getElementById('gan-hora-btn');
    if (!dayCard || !hourCard) return;
    const isDay = mode === 'dia';
    dayCard.style.display = isDay ? '' : 'none';
    hourCard.style.display = isDay ? 'none' : '';
    if (dayBtn && hourBtn) {
      if (isDay) { dayBtn.classList.add('primary'); hourBtn.classList.remove('primary'); }
      else { hourBtn.classList.add('primary'); dayBtn.classList.remove('primary'); }
    }
  }

  document.getElementById('gan-dia-btn')?.addEventListener('click', () => setGananciasMode('dia'));
  document.getElementById('gan-hora-btn')?.addEventListener('click', () => setGananciasMode('hora'));
  document.getElementById('gan-chart-mode')?.addEventListener('click', () => {
    gananciasModalChartMode = gananciasModalChartMode === 'bars' ? 'wave' : 'bars';
    const btn = document.getElementById('gan-chart-mode');
    if (btn) {
      btn.setAttribute('data-mode', gananciasModalChartMode === 'wave' ? 'line' : 'bars');
    }
    if (Array.isArray(gananciasModalPairs) && Array.isArray(gananciasModalHourSums)) {
      try {
        renderGananciasCharts(gananciasModalPairs, gananciasModalHourSums);
      } catch { }
    }
  });

  function setMetodoMode(mode) {
    const lineCard = document.getElementById('metodo-line-card');
    const circularCard = document.getElementById('metodo-circular-card');
    const serieBtn = document.getElementById('metodo-serie-btn');
    const circularBtn = document.getElementById('metodo-circular-btn');
    const switchBtn = document.getElementById('metodo-chart-mode');
    if (!lineCard || !circularCard) return;
    const isSerie = mode === 'serie';
    lineCard.style.display = isSerie ? 'block' : 'none';
    circularCard.style.display = isSerie ? 'none' : 'block';
    if (switchBtn) switchBtn.style.display = isSerie ? 'flex' : 'none';
    if (serieBtn && circularBtn) {
      if (isSerie) { serieBtn.classList.add('primary'); circularBtn.classList.remove('primary'); }
      else { circularBtn.classList.add('primary'); serieBtn.classList.remove('primary'); }
    }
  }

  document.getElementById('metodo-serie-btn')?.addEventListener('click', () => setMetodoMode('serie'));
  document.getElementById('metodo-circular-btn')?.addEventListener('click', () => setMetodoMode('circular'));
  document.getElementById('metodo-chart-mode')?.addEventListener('click', () => {
    metodoModalChartMode = metodoModalChartMode === 'bars' ? 'line' : 'bars';
    const btn = document.getElementById('metodo-chart-mode');
    if (btn) btn.setAttribute('data-mode', metodoModalChartMode === 'line' ? 'line' : 'bars');
    if (metodoModalDays && metodoModalSeries) {
      try { renderChartMetodoLinea(metodoModalDays, metodoModalSeries); } catch { }
    }
  });
  function initStatsDatePicker() {
    const f = document.getElementById('st-from');
    const t = document.getElementById('st-to');
    if (f) { f.addEventListener('focus', () => openStatsDatePicker('st-from')); f.addEventListener('click', () => openStatsDatePicker('st-from')); }
    if (t) { t.addEventListener('focus', () => openStatsDatePicker('st-to')); t.addEventListener('click', () => openStatsDatePicker('st-to')); }
  }

  function openStatsDatePicker(inputId) {
    if (document.getElementById('dp-wrap')) return;
    const wrap = document.createElement('div'); wrap.className = 'dp-backdrop'; wrap.id = 'dp-wrap';
    const now = new Date(); let year = now.getFullYear(); let month = now.getMonth();
    const val = document.getElementById(inputId)?.value || '';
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
    const close = () => wrap.remove();
    wrap.addEventListener('click', e => { if (e.target === wrap) close(); });
    document.getElementById('dp-close').onclick = close;
    document.getElementById('dp-today').onclick = () => { const d = new Date(); setStatsPickerValue(d, inputId); close(); };
    document.getElementById('dp-prev').onclick = () => { month -= 1; if (month < 0) { month = 11; year -= 1; } renderMonthStats(year, month, inputId); };
    document.getElementById('dp-next').onclick = () => { month += 1; if (month > 11) { month = 0; year += 1; } renderMonthStats(year, month, inputId); };
    renderMonthStats(year, month, inputId);
  }

  function renderMonthStats(year, month, inputId) {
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
      const isToday = dt.getFullYear() === new Date().getFullYear() && dt.getMonth() === new Date().getMonth() && dt.getDate() === new Date().getDate();
      const cls = ['dp-cell']; if (!c.in) cls.push('out'); if (isToday) cls.push('today');
      return `<div class="${cls.join(' ')}" data-y="${c.y}" data-m="${c.m}" data-d="${c.d}">${c.d}</div>`;
    }).join('');
    grid.querySelectorAll('.dp-cell').forEach(el => {
      el.addEventListener('click', () => {
        const y = Number(el.dataset.y); const m = Number(el.dataset.m); const d = Number(el.dataset.d);
        const date = new Date(y, m, d);
        setStatsPickerValue(date, inputId);
        const w = document.getElementById('dp-wrap'); if (w) w.remove();
      });
    });
  }

  function setStatsPickerValue(date, inputId) {
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, '0');
    const d = String(date.getDate()).padStart(2, '0');
    const val = `${y}-${m}-${d}`;
    const input = document.getElementById(inputId); if (input) { input.value = val; }
  }

  // Expose methods for admin backup
  window.POS_stats_loadTickets = loadTickets;
  window.POS_stats_exportExcel = exportExcel;

})();
