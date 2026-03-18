// ==========================
// /public/js/core/ticket-seq.js
// Borrador = último real + 1, con fallback y tolerante a 401.
// ==========================

const $ = (s, r=document)=>r.querySelector(s);

async function fetchJSON(url){
  const ts = String(Date.now());
  const u = url + (url.includes('?') ? `&_ts=${ts}` : `?_ts=${ts}`);
  const r = await fetch(u, { credentials:'include', cache:'no-store', headers:{ 'Cache-Control':'no-store', 'Pragma':'no-cache' } });
  if (!r.ok) throw new Error(String(r.status) + ' ' + (await r.text().catch(()=>r.statusText)));
  return r.json();
}

async function getBatch(limit){
  try {
    const a = await fetchJSON(`/api/tickets?limit=${encodeURIComponent(limit)}`);
    if (Array.isArray(a?.tickets)) return a.tickets;
  } catch {}
  return null;
}
async function getByNumber(n){
  try { return await fetchJSON(`/api/tickets/${n}`); } catch { return null; }
}

async function discoverLatestViaProbe() {
  let low = 0, high = 1;
  while (true) {
    const tk = await getByNumber(high);
    if (tk && typeof tk.numero !== 'undefined') { low = high; high = high * 2; if (high > 1_000_000) break; }
    else break;
  }
  if (low === 0) return 0;
  while (low + 1 < high) {
    const mid = Math.floor((low + high) / 2);
    const tk = await getByNumber(mid);
    if (tk && typeof tk.numero !== 'undefined') low = mid;
    else high = mid;
  }
  return low;
}

async function getUltimoTicketNumero(){
  try {
    const j = await fetchJSON('/api/tickets/ultimo');
    if (typeof j?.ultimo !== 'undefined') return Number(j.ultimo || 0);
  } catch {}
  const batch = await getBatch(1);
  if (batch && batch.length) return Number(batch[0].numero || 0);
  return Number(await discoverLatestViaProbe() || 0);
}
// Fallback: recordamos el último confirmado en esta sesión
function __getSessionLast(){
  try { return Number(sessionStorage.getItem('pos_last_confirmed') || 0); } catch { return 0; }
}
function __setSessionLast(n){
  try {
    const prev = __getSessionLast();
    if (Number(n) > Number(prev)) sessionStorage.setItem('pos_last_confirmed', String(n));
  } catch {}
}

function setTicketInput(n, editing=false){
  const input = $('#ticket-no');
  if (input) input.value = String(n);
  const lbl = $('#ticket-label');
  if (lbl) lbl.textContent = editing ? 'Ticket Nº (modificando)' : 'Ticket Nº';
  const badge = document.getElementById('modificando-badge');
  if (badge){ editing ? badge.classList.remove('hidden') : badge.classList.add('hidden'); }
}

let state = {
  editing: false,
  editingNumero: null,
  draftNumero: 1
};

function getDraftNo(){
  return state.editing ? Number(state.editingNumero) : Number(state.draftNumero);
}

// No pisar con #1 si hay error/401: solo actualizar si conseguimos algo > 0
async function refreshDraftFromServer(){
  try{
    const ultimo = await getUltimoTicketNumero();   // usa /api/tickets o /list o probe
    const next = Math.max(1, ultimo + 1);
    state.draftNumero = next;
    if (!state.editing) setTicketInput(state.draftNumero, false);
    return state.draftNumero;
  }catch{
    // Si la API falla (401/404 antes del login): usamos lo último de la sesión
    const sess = __getSessionLast();
    if (sess > 0){
      state.draftNumero = sess + 1;
      if (!state.editing) setTicketInput(state.draftNumero, false);
    }
    return state.draftNumero;
  }
}



function enterEditMode(ticketNumero){
  state.editing = true;
  state.editingNumero = Number(ticketNumero);
  setTicketInput(state.editingNumero, true);
}

async function exitEditModeToNextDraft(){
  state.editing = false;
  state.editingNumero = null;
  await refreshDraftFromServer();                // recalcula y setea input
  setTicketInput(state.draftNumero, false);
}



function isEditing(){
  return !!state.editing;
}

export const ticketSeq = {
  refreshDraftFromServer,
  enterEditMode,
  exitEditModeToNextDraft,
  getDraftNo,
  isEditing
};

if (typeof window !== 'undefined'){
  window.POS_getDraftNo               = getDraftNo;
  window.POS_isEditing                = isEditing;
  window.POS_exitEditModeToNextDraft  = exitEditModeToNextDraft;
}

function rememberConfirmed(numero){
  __setSessionLast(Number(numero||0));
}
export { rememberConfirmed };

if (typeof window !== 'undefined'){
  window.POS_rememberConfirmed = rememberConfirmed;
}
