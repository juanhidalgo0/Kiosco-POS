// ==========================
// /public/js/ui/tickets.js
// Modal de tickets SIEMPRE mostrando desde el último ticket real.
// Incluye columna PAGO y fallback robusto.
// ==========================

const $  = (s,r=document)=>r.querySelector(s);
const $$ = (s,r=document)=>Array.from(r.querySelectorAll(s));
const fmt = n=>Number(n||0).toLocaleString('es-AR',{style:'currency',currency:'ARS'});

async function fetchJSON(url){
  const r = await fetch(url,{credentials:'include'});
  if(!r.ok) throw new Error(await r.text().catch(()=>r.statusText));
  return r.json();
}
async function fetchTicketByNumber(num){
  try{ return await fetchJSON(`/api/tickets/${num}`);}catch{return null}
}

// ---- Cache local de medios (por si la API aún no los devuelve)
function mediosRead() {
  try { return JSON.parse(localStorage.getItem('pos_medios_v1')||'{}'); } catch { return {}; }
}
function medioFromCache(num) {
  const map = window.POS_medios || mediosRead();
  return (map && map[String(num)]) ? String(map[String(num)]).toUpperCase() : '';
}
function medioFrom(tk){
  const api = (tk?.medio_pago || tk?.medio || tk?.metodo || '').toString().trim();
  if (api) return api.toUpperCase();
  return medioFromCache(tk?.numero);
}

function resumenItems(items,maxItems=3,maxChars=60){
  if(!Array.isArray(items)||!items.length) return '—';
  const parts=[];
  for(let i=0;i<items.length && parts.length<maxItems;i++){
    const it=items[i]||{}; const name=(it.nombre||'').toString().trim(); const q=Number(it.qty||it.cantidad||1);
    if(!name) continue; parts.push(`${name} x${q}`);
  }
  let s=parts.join(' · '); if(s.length>maxChars) s=s.slice(0,maxChars-1)+'…'; return s||'—';
}
function ventaCellHTML(t){ return resumenItems(t.items||[]); }

function closeModal(){ $('#tickets-modal')?.classList.add('hidden'); }

// ==========================
// Estrategia 1 (preferida): pedir lote al server
// ==========================
async function fetchTicketsBatch(limit){
  // Intenta /api/tickets?limit=...
  try {
    const data = await fetchJSON(`/api/tickets?limit=${encodeURIComponent(limit)}`);
    if (data && Array.isArray(data.tickets)) return data.tickets;
  } catch {}
  // Intenta alias /api/tickets/list?limit=...
  try {
    const data = await fetchJSON(`/api/tickets/list?limit=${encodeURIComponent(limit)}`);
    if (data && Array.isArray(data.tickets)) return data.tickets;
  } catch {}
  return null; // que el caller haga fallback por número
}

// ==========================
// Estrategia 2 (fallback): descubrir último real y bajar
// ==========================
async function fetchLatestNumero(){
  // usamos el endpoint por lote para conocer el último rápidamente
  const batch = await fetchTicketsBatch(1);
  if (batch && batch.length) return Number(batch[0].numero);
  // fallback al vuelo: probar hacia arriba desde lo que haya
  let probe = Number($('#ticket-no')?.value || 0);
  if (!probe) probe = 1;
  // subí probando de a saltos hasta que falle y retrocede (binario simple)
  let step = 32, maxOk = 0;
  while (true) {
    const tk = await fetchTicketByNumber(probe);
    if (tk && tk.numero) { maxOk = probe; probe += step; }
    else { 
      if (step === 1) break;
      probe = Math.max(maxOk+1, probe - Math.floor(step/2));
      step = Math.max(1, Math.floor(step/2));
    }
  }
  return maxOk || 0;
}

async function buildTicketsFallback(limit){
  const want = Math.max(1, Number(limit||30));
  const latest = await fetchLatestNumero();
  if (!latest) return [];
  const out = [];
  let n = latest;
  while(n>0 && out.length<want){
    const tk = await fetchTicketByNumber(n);
    if (tk && typeof tk.numero !== 'undefined') out.push(tk);
    n--;
  }
  // vienen ya en descenso; aseguramos:
  out.sort((a,b)=>Number(b.numero)-Number(a.numero));
  return out;
}

// ==========================
// Render
// ==========================
export function openTicketsModal(limit=30){
  const m = $('#tickets-modal');
  if(!m) return;
  m.classList.remove('hidden');
  m.style.opacity='0';

  renderTicketsList(limit).then(()=>{
    requestAnimationFrame(()=>{ m.style.opacity='1'; });
  });

  m.querySelector('.modal-backdrop')?.addEventListener('click', closeModal);
  m.querySelectorAll('[data-close="tickets-modal"]').forEach(b=>b.addEventListener('click',closeModal));
}

async function renderTicketsList(limit){
  const wrap = $('#tickets-list');
  if(!wrap) return;

  // marco de tabla
  wrap.innerHTML = `
    <table class="tickets-table">
      <thead>
        <tr>
          <th>N#</th>
          <th>Fecha</th>
          <th>Usuario</th>
          <th>Pago</th>
          <th>Venta</th>
          <th style="text-align:right">Total</th>
        </tr>
      </thead>
      <tbody id="tickets-tbody"><tr><td colspan="6" style="padding:12px">Cargando…</td></tr></tbody>
    </table>`;

  const tbody = $('#tickets-tbody', wrap);

  // 1) Intentá lote desde el server
  let tickets = await fetchTicketsBatch(limit);

  // 2) Si no hubo endpoint, caé al fallback
  if (!tickets) tickets = await buildTicketsFallback(limit);

  // precargar cache de medios
  if (!window.POS_medios) { window.POS_medios = mediosRead(); }

  if(!tickets || !tickets.length){
    tbody.innerHTML = `<tr><td colspan="6" style="padding:12px">No hay tickets para mostrar</td></tr>`;
    return;
  }

  tbody.innerHTML = tickets.map(t=>{
    const pago = medioFrom(t) || '—';
    return `
      <tr data-num="${t.numero}" tabindex="0">
        <td>#${t.numero}</td>
        <td>${t.fecha ?? ''}</td>
        <td>${t.user ?? '—'}</td>
        <td class="pago-cell">${pago}</td>
        <td class="venta-cell">${ventaCellHTML(t)}</td>
        <td class="total-cell" style="text-align:right">${fmt(t.total||0)}</td>
      </tr>`;
  }).join('');

  // abrir ticket
  tbody.addEventListener('click', (e)=>{
    const tr = e.target.closest('tr[data-num]'); if(!tr) return; openTicket(tr.getAttribute('data-num'));
  });
  tbody.addEventListener('keydown', (e)=>{
    if(e.key!=='Enter') return; const tr=e.target.closest('tr[data-num]'); if(!tr) return; openTicket(tr.getAttribute('data-num'));
  });

  // filtro por número
  $('#tickets-search')?.addEventListener('input',(e)=>{
    const q=(e.target.value||'').trim();
    $$('#tickets-tbody tr',wrap).forEach(tr=>{
      const ns=(tr.getAttribute('data-num')||'').toString();
      tr.style.display = (!q || ns.startsWith(q)) ? '' : 'none';
    });
  });

  // ver todos: ahora pide MUCHO y no depende del input
  $('#tickets-ver-todos')?.addEventListener('click', async ()=>{
    let more = await fetchTicketsBatch(100000);
    if (!more) more = await buildTicketsFallback(100000);
    tbody.innerHTML = (more||[]).map(t=>{
      const pago = medioFrom(t) || '—';
      return `
        <tr data-num="${t.numero}" tabindex="0">
          <td>#${t.numero}</td>
          <td>${t.fecha ?? ''}</td>
          <td>${t.user ?? '—'}</td>
          <td class="pago-cell">${pago}</td>
          <td class="venta-cell">${ventaCellHTML(t)}</td>
          <td class="total-cell" style="text-align:right">${fmt(t.total||0)}</td>
        </tr>`;
    }).join('') || `<tr><td colspan="6" style="padding:12px">No hay tickets para mostrar</td></tr>`;
  });
}

async function openTicket(numero){
  try{
    const tk = await fetchTicketByNumber(numero);
    if(!tk||!tk.items){ alert('Ticket no encontrado'); return; }
    document.dispatchEvent(new CustomEvent('tickets:open', { detail: tk }));
    closeModal();
  }catch(e){
    alert('No se pudo abrir el ticket.');
  }
}

export function initTickets(){
  const btn = document.getElementById('open-tickets-list');
  if(!btn){ console.warn('[tickets] falta #open-tickets-list'); return; }
  if(!btn.dataset._ticketsBound){
    btn.dataset._ticketsBound='1';
    btn.addEventListener('click', (e)=>{ e.preventDefault(); openTicketsModal(30); });
  }
  if (!window.POS_medios) { window.POS_medios = mediosRead(); }
  console.log('[tickets] listo: lista siempre desde el último ticket real.');
}
