// ==========================
// /public/js/ui/pay.js — Confirmación con método de pago
// (usa unlock global de app.js y deja a app.js salir del modo edición)
// ==========================

import { store } from '../core/store.js';

// ---------------------- Helpers ----------------------

function computeTotalFromCart() {
  let t = 0;
  if (store.cart instanceof Map) {
    for (const ln of store.cart.values()){
      const p = Number(ln.precio ?? ln.precio_unitario ?? 0);
      const q = Number(ln.qty ?? ln.cantidad ?? 1);
      t += p*q;
    }
  }
  return t;
}

function getSelectedMedioPago() {
  const pressed = document.querySelector('#pay-modal .pay-item[aria-pressed="true"]');
  if (pressed && pressed.dataset.pay) return String(pressed.dataset.pay).toUpperCase();
  const radio = document.querySelector('#pay-modal input[name="medio-pago"]:checked');
  if (radio && radio.value) return String(radio.value).toUpperCase();
  return 'EFECTIVO';
}

// Persistencia local del medio
function mediosRead() {
  try { return JSON.parse(localStorage.getItem('pos_medios_v1')||'{}'); } catch { return {}; }
}
function mediosWrite(map) {
  try { localStorage.setItem('pos_medios_v1', JSON.stringify(map)); } catch {}
}
function mediosSet(numero, medio){
  const map = mediosRead();
  map[String(numero)] = String(medio||'').toUpperCase();
  mediosWrite(map);
  if (!window.POS_medios) window.POS_medios = {};
  window.POS_medios[String(numero)] = String(medio||'').toUpperCase();
}

function bindPaySelectionUI(root) {
  const items = root.querySelectorAll('.pay-item');
  if (!items.length) return;

  function setActive(btn){
    items.forEach(b => b.setAttribute('aria-pressed','false'));
    btn.setAttribute('aria-pressed','true');
  }
  items.forEach(btn => btn.addEventListener('click', () => setActive(btn)));

  root.addEventListener('keydown', (e) => {
    const map = { '1':'EFECTIVO', '2':'QR', '3':'DEBITO', '4':'EFECTIVO+DEBITO' };
    if (!map[e.key]) return;
    const btn = Array.from(items).find(b => (b.dataset.pay||'').toUpperCase() === map[e.key]);
    if (btn) { e.preventDefault(); setActive(btn); }
  });

  const def = Array.from(items).find(b => (b.dataset.pay||'').toUpperCase() === 'EFECTIVO');
  if (def && !root.querySelector('.pay-item[aria-pressed="true"]')) setActive(def);
}

// ---------------------- Init del modal ----------------------

export function initPayModal({ modal, confirmBtn }){
  if(!modal) return { open(){}, close(){} };

  const backdrop = modal.querySelector('.modal-backdrop');
  const btnClose = modal.querySelector('[data-close="pay-modal"]') || modal.querySelector('.modal-close');

  function open(){
    modal.classList.remove('hidden');
    bindPaySelectionUI(modal);
    modal.querySelector('.modal-card')?.focus?.();

    const payTotal = modal.querySelector('#pay-total');
    if (payTotal) {
      const fmt = n => Number(n||0).toLocaleString('es-AR',{style:'currency',currency:'ARS'});
      payTotal.textContent = fmt(computeTotalFromCart());
    }

    // Rotular modal según edición
    const titleEl = modal.querySelector('#pay-modal-title');
    const editing = (typeof window.POS_isEditing === 'function') ? window.POS_isEditing() : false;
    if (titleEl)  titleEl.textContent  = editing ? 'Editar pago' : 'Confirmar pago';
    if (confirmBtn) confirmBtn.textContent = editing ? 'Confirmar edición' : 'Confirmar pago';
  }

  function close(){
    if (typeof window.closeModal === 'function') window.closeModal('pay-modal');
    window.unlockMainUI?.();   // usa desbloqueo global de app.js
  }

  backdrop?.addEventListener('click', close);
  btnClose?.addEventListener('click', close);

  // ---------------------- Confirmar ----------------------

  async function confirmar(){
    try {
      const isEditing = (typeof window.POS_isEditing === 'function') ? window.POS_isEditing() : false;

      const numero = (() => {
        if (isEditing && typeof window.POS_getEditingNo === 'function') return Number(window.POS_getEditingNo());
        if (typeof window.POS_getDraftNo === 'function') return Number(window.POS_getDraftNo());
        return Number(document.getElementById('ticket-no')?.value || 0);
      })();

      const items = [];
      if (store.cart instanceof Map) {
        for (const ln of store.cart.values()) {
          const id  = Number(ln.id ?? ln.producto_id);
          const qty = Number(ln.qty ?? ln.cantidad ?? 1);
          const pu  = Number(ln.precio ?? ln.precio_unitario ?? 0);
          if (!id || qty <= 0) continue;

          items.push({
            id, codigo: String(ln.codigo ?? ''), nombre: String(ln.nombre ?? ''),
            qty, precio: pu, subtotal: pu * qty,
            producto_id: id, cantidad: qty, precio_unitario: pu
          });
        }
      }
      if (!items.length) { alert('El ticket no tiene ítems.'); return; }

      const total = computeTotalFromCart();
      const medio_pago = getSelectedMedioPago();

      const url    = isEditing ? `/api/tickets/${numero}` : '/api/tickets/confirmar';
      const method = isEditing ? 'PUT' : 'POST';

      const r = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ numero, items, total, medio_pago })
      });
      if (!r.ok) {
        const msg = await r.text().catch(()=>r.statusText);
        console.error('[pay] Server error:', msg);
        alert(`No se pudo confirmar.\n${msg || 'Error del servidor'}`);
        return;
      }

// ... después de recibir 200 OK del PUT/POST
mediosSet(numero, medio_pago);

if (typeof window.closeModal === 'function') window.closeModal('pay-modal');

// Si era EDICIÓN → hard reset controlado para limpiar cualquier capturador viejo
if (isEditing && typeof window.POS_hardResetAfterEdit === 'function') {
  window.POS_hardResetAfterEdit();
  return; // importante: salir de la función acá
}

// Si NO era edición, flujo normal:
window.unlockMainUI?.();
document.dispatchEvent(new CustomEvent('ticket:confirmado', { detail: { numero, medio_pago } }));


    } catch (err) {
      console.error('[pay] confirmar() error:', err);
      alert(`No se pudo confirmar la operación.\n${err?.message || err}`);
    }
  }

  confirmBtn?.addEventListener('click', async (e)=>{
    e.preventDefault();
    const editing = (typeof window.POS_isEditing === 'function') ? window.POS_isEditing() : false;

    if (!editing) {
      confirmar().catch(err=>alert(`No se pudo confirmar la venta.\n${err?.message||err}`));
      return;
    }

    const ok = window.confirm('¿Seguro que desea editar el método de pago?');
    if (!ok) return;
    confirmar().catch(err=>alert(`No se pudo actualizar el ticket.\n${err?.message||err}`));
  });

  if (!window.POS_medios) window.POS_medios = mediosRead();

  return { open, close };
}
