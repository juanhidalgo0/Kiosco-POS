// ==========================
// /public/js/app.js
// Bootstrap + ciclo de edición/confirmación + desbloqueo fuerte
// ==========================

import { ticketSeq } from './core/ticket-seq.js';
import { $, applyTheme, toggleTheme } from './core/utils.js';
import { store, setTicketNo, clear as clearStore, announceRender } from './core/store.js';
import { initTicketView } from './ui/ticket.js';
import { initSearch } from './ui/search.js';
import { initPayModal } from './ui/pay.js';
import { initCierreCaja } from './ui/cierre.js';
import { initTickets } from './ui/tickets.js';

refreshConfirmButtonLabel();
refreshFooterEditBadge();
applyTheme();

function refreshConfirmButtonLabel(){
  const btn = document.getElementById('confirm') || document.getElementById('confirmar');
  if (!btn) return;
  const editing = (typeof window.POS_isEditing === 'function') ? window.POS_isEditing() : false;
  btn.textContent = editing ? 'Confirmar edición' : 'Confirmar venta';
}

function refreshFooterEditBadge(){
  const holder = document.getElementById('edit-indicator');
  if (!holder) return;
  const editing = (typeof window.POS_isEditing === 'function') ? window.POS_isEditing() : false;
  if (!editing){
    holder.textContent = '';
    holder.style.visibility = 'hidden';
    return;
  }
  const n = (typeof window.POS_getEditingNo === 'function') ? window.POS_getEditingNo() : null;
  holder.textContent = n ? `MODIFICANDO TICKET Nº ${n}` : 'MODIFICANDO TICKET';
  holder.style.visibility = 'visible';
}

// Helpers
const $id = (id)=>document.getElementById(id);
function setTicketInput(n){ const el=$id('ticket-no'); if(el) el.value=Number(n)||''; try{ setTicketNo(Number(n)); }catch{} }
function focusSearch(){ for(const s of ['#search','#product-search','#search-input','#buscar']){ const el=document.querySelector(s); if(el){ el.focus(); el.select?.(); break; } } }
const fmtCurrency = (n)=> Number(n||0).toLocaleString('es-AR',{style:'currency',currency:'ARS'});

// Cargar ticket al carrito
function loadTicketIntoCart(tk){
  if (!tk || !Array.isArray(tk.items)) return;
  if (store.cart instanceof Map) store.cart.clear(); else store.cart = new Map();

  for (const it of tk.items){
    const key = String(it.id ?? it.producto_id ?? it.codigo ?? it.nombre);
    store.cart.set(key, {
      id: Number(it.id ?? it.producto_id ?? 0),
      codigo: String(it.codigo ?? ''),
      nombre: String(it.nombre ?? ''),
      precio: Number(it.precio ?? it.precio_unit ?? it.precio_unitario ?? 0),
      qty: Number(it.qty ?? it.cantidad ?? 1)
    });
  }

  try{ store?.els?.ticketView?.render?.(); }catch{}
  document.dispatchEvent(new CustomEvent('ticket:render'));
}

// Total junto al botón Confirmar
function ensureConfirmTotal(){
  const btn = document.getElementById('confirm') || document.getElementById('confirmar');
  if (!btn) return;
  if (document.getElementById('confirm-total')) return;

  const span = document.createElement('span');
  span.id = 'confirm-total';
  span.className = 'confirm-total';
  span.textContent = '';
  btn.parentNode?.insertBefore(span, btn);

  const calc = ()=>{
    let t = 0;
    if (store.cart instanceof Map){
      for (const ln of store.cart.values()){
        const p = Number(ln.precio ?? ln.precio_unitario ?? 0);
        const q = Number(ln.qty ?? ln.cantidad ?? 1);
        t += p*q;
      }
    } else {
      document.querySelectorAll('.ticket-row .col.sub').forEach(el => {
        const num = (el.textContent || '').replace(/[^\d,.-]/g, '').replace(/\./g,'').replace(',', '.');
        const val = parseFloat(num);
        if (!isNaN(val)) t += val;
      });
    }
    span.textContent = fmtCurrency(t);
  };

  ['ticket:render','tickets:open','ticket:nuevo','ticket:confirmado'].forEach(ev =>
    document.addEventListener(ev, calc)
  );

  calc();
}

// Footer
function updateFooter({fecha=null,modificando=null}={}){
  const elDt=$id('footer-datetime');
  if(elDt){
    if (fecha){
      elDt.textContent = String(fecha);
    } else {
      const d = new Date();
      elDt.textContent = d.toLocaleDateString('es-AR',{day:'2-digit',month:'2-digit',year:'2-digit'})
        +' '+ d.toLocaleTimeString('es-AR',{hour:'2-digit',minute:'2-digit'});
    }
  }
  const badge=$id('footer-status');
  if(badge){
    if(modificando){
      badge.textContent=`MODIFICANDO TICKET Nº ${modificando}`;
      badge.classList.remove('hidden');
    } else {
      badge.textContent='';
      badge.classList.add('hidden');
    }
  }
}

// Limpiar carrito + render
function clearCart(){
  clearStore();
  try{ store?.els?.ticketView?.render?.(); }catch{}
}

// ===== ULTRA UNLOCK + watchdog =====
(function () {
  function ultraUnlock(){
    document.querySelectorAll('input, button, select, textarea, a, [contenteditable]')
      .forEach(el=>{
        el.disabled = false;
        el.classList.remove('disabled');
        el.removeAttribute('aria-disabled');
        el.removeAttribute('inert');
        el.style.pointerEvents = '';
      });

    document.querySelectorAll('[inert]').forEach(n=>n.removeAttribute('inert'));
    [document.documentElement, document.body].forEach(n=>{
      n.style.pointerEvents = '';
      n.style.overflow = '';
      n.classList.remove('modal-open','blocked','locked');
      n.removeAttribute('inert');
    });

    document.querySelectorAll('.modal-backdrop, .backdrop, .overlay, [role="dialog"], [data-modal], .modal')
      .forEach(el=>{
        el.style.display = 'none';
        el.classList.remove('show');
        el.classList.add('hidden');
        el.setAttribute('aria-hidden','true');
      });
    const login = document.getElementById('loginModal');
    if (login){ login.style.display='none'; login.setAttribute('aria-hidden','true'); }

    const pm = document.getElementById('pay-modal');
    if (pm){
      pm.classList.remove('show');
      pm.classList.add('hidden');
      pm.setAttribute('aria-hidden','true');
      pm.removeAttribute('inert');
      pm.style.pointerEvents = 'none';
    }

    const killClick = e=>e.stopImmediatePropagation();
    const killKey   = e=>e.stopImmediatePropagation();
    document.body.addEventListener('click', killClick, true);
    window.addEventListener('keydown', killKey, true);

    let i=0, timer=setInterval(()=>{
      i++;
      document.querySelectorAll('[disabled]').forEach(el=>{ el.disabled=false; el.classList.remove('disabled'); });
      document.querySelectorAll('.modal-backdrop, .backdrop, .overlay')
        .forEach(el=>{ el.style.display='none'; el.classList.remove('show'); });

      const s = document.querySelector('#search,#product-search,#search-input,#buscar');
      if (s && document.activeElement !== s){ s.value=''; s.focus(); }

      if (i>=8){
        clearInterval(timer);
        document.body.removeEventListener('click', killClick, true);
        window.removeEventListener('keydown', killKey, true);
      }
    }, 120);

    window.INPUT_LOCKED = false;
    window.__POS_INPUT_LOCKED = false;
    window.dispatchEvent(new CustomEvent('ui:unlock'));
  }

  window.unlockMainUI = ultraUnlock;
  window.POS_forceUnlock = ultraUnlock;
})();

// Hard reset después de confirmar una EDICIÓN
window.POS_hardResetAfterEdit = function(){
  try { sessionStorage.setItem('reopenAsDraft','1'); } catch {}
  location.reload(); // limpia TODOS los listeners en captura que hayan quedado pegados
};

// INIT
document.addEventListener('DOMContentLoaded', async ()=>{

  // Si venimos de un hard reset por edición, abrir borrador nuevo automáticamente
try {
  if (sessionStorage.getItem('reopenAsDraft') === '1') {
    sessionStorage.removeItem('reopenAsDraft');
    // refresca "último+1", limpia y enfoca para que puedas operar YA
    await ticketSeq.refreshDraftFromServer();
    document.dispatchEvent(new CustomEvent('ticket:nuevo'));
    // por si querés asegurar foco:
    const s = document.querySelector('#search,#product-search,#search-input,#buscar');
    if (s) { s.value=''; s.focus(); }
  }
} catch {}

  // Elementos UI
  const elSearch = $('#search') || $('#buscar') || $('#product-search') || $('#search-input');
  const elQty = $('#qty'); const elSugWrap = $('#suggestions');
  const elTicket = $('#ticket-lines'); const elTInfo = $('#ticket-info'); const elTotal = $('#total');
  const elConfirm = $('#confirm') || $('#confirmar'); const btnCierre=$('#btn-cerrar-turno'); const btnTheme=$('#theme-toggle');

  Object.assign(store.els,{ elSearch, elQty, elSugWrap, elTicket, elTInfo, elTotal, elConfirm, ticketNo:$id('ticket-no') });

  // Vista del ticket
  const ticketView = initTicketView({ root: elTicket, totalEl: elTotal, infoEl: elTInfo });
  store.els.ticketView = ticketView;
  ticketView.render();

  // Buscador / sugerencias
  initSearch({ input: elSearch, wrap: elSugWrap, qtyInput: elQty, ticketView });

  // Modal de pago
  const payModal = initPayModal({ modal: $('#pay-modal'), confirmBtn: $('#pay-confirm'), ticketView });
  elConfirm?.addEventListener('click', (e)=>{ e.preventDefault(); payModal.open?.(); });

  // Cierre de caja y modal de tickets
  initCierreCaja({ openBtn: btnCierre });
  initTickets();

  // Tema
  btnTheme?.addEventListener('click', ()=>toggleTheme());

  // Borrador = último real + 1
  await ticketSeq.refreshDraftFromServer();
  document.dispatchEvent(new CustomEvent('ticket:nuevo'));
  updateFooter({modificando:null});
  ensureConfirmTotal();

  // Al abrir un ticket desde el listado → entrar en edición y cargar ítems
  document.addEventListener('tickets:open', (ev)=>{
    const tk = ev.detail;
    if (!tk || typeof tk.numero === 'undefined') return;

    refreshConfirmButtonLabel();
    refreshFooterEditBadge();

    ticketSeq.enterEditMode(tk.numero);
    updateFooter({ fecha: tk.fecha, modificando: tk.numero });

    loadTicketIntoCart(tk);

    const s = elSearch || $('#buscar') || $('#product-search');
    s?.focus();
  });

  // Al confirmar (venta nueva o edición) → salir de edición si aplica y preparar borrador nuevo
  document.addEventListener('ticket:confirmado', async ()=>{
    if (typeof window.POS_isEditing === 'function' && window.POS_isEditing()){
      await window.POS_exitEditModeToNextDraft?.();
    }

    clearCart?.();
    refreshConfirmButtonLabel?.();
    refreshFooterEditBadge?.();
    updateFooter?.({ modificando: null });

    document.dispatchEvent(new CustomEvent('ticket:nuevo'));
    announceRender?.();

    window.unlockMainUI?.();
  });

  console.log('[app] listo: secuencia de tickets integrada (borrador = último+1, edición persistente).');
});
