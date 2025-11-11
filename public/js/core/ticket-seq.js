// ==========================
// /public/js/core/ticket-seq.js
// Borrador = último real + 1, con fallback y tolerante a 401.
// ==========================

const $ = (s, r=document)=>r.querySelector(s);

async function fetchJSON(url){
  const r = await fetch(url, { credentials:'include' });
  if (!r.ok) throw new Error(String(r.status) + ' ' + (await r.text().catch(()=>r.statusText)));
  return r.json();
}

async function getBatch(limit){
  try {
    const a = await fetchJSON(`/api/tickets?limit=${encodeURIComponent(limit)}`);
    if (Array.isArray(a?.tickets)) return a.tickets;
  } catch {}
  try {
    const b = await fetchJSON(`/api/tickets/list?limit=${encodeURIComponent(limit)}`);
    if (Array.isArray(b?.tickets)) return b.tickets;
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
  const batch = await getBatch(1);
  if (batch && batch.length) return Number(batch[0].numero || 0);
  return Number(await discoverLatestViaProbe() || 0);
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

async function refreshDraftFromServer(){
  try{
    const ultimo = await getUltimoTicketNumero();
    const next = Math.max(1, ultimo + 1);
    state.draftNumero = next;
    if (!state.editing) setTicketInput(state.draftNumero, false);
    return state.draftNumero;
  }catch{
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
  await refreshDraftFromServer();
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
