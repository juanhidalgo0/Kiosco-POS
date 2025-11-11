// ==========================
// /public/js/ui/ticket.js
// Render del ticket: columnas alineadas y control de cantidades.
// NO muta el store dentro de render() y NO llama announceRender() desde render().
// ==========================

import { store, getCartArray, announceRender } from '../core/store.js';

export function initTicketView({ root, totalEl }){
  if (!root) throw new Error('ticket root requerido');

  // Cabecera fija
  if (!root.previousElementSibling || !root.previousElementSibling.classList?.contains('ticket-header')){
    const header = document.createElement('div');
    header.className = 'ticket-header ticket-grid';
    header.innerHTML = `
      <div class="col code">CODIGO</div>
      <div class="col name">PRODUCTO</div>
      <div class="col qty">CANTIDAD</div>
      <div class="col unit">PRECIO</div>
      <div class="col sub">SUBTOTAL</div>
    `;
    root.parentNode.insertBefore(header, root);
  }

  const fmt = (n)=> Number(n||0).toLocaleString('es-AR',{style:'currency',currency:'ARS'});

  function setQty(lineKey, newQty){
    const ln = store.cart.get(lineKey);
    if (!ln) return;
    ln.qty = Math.max(1, Number(newQty || 1));
    ln.cantidad = ln.qty;
    store.cart.set(lineKey, ln);
    announceRender(); // re-render global
  }

  function render(){
    const items = getCartArray();
    root.innerHTML = '';

    if (!items.length){
      const empty = document.createElement('div');
      empty.className = 'ticket-empty';
      empty.textContent = 'No hay productos en el ticket';
      root.appendChild(empty);
      if (totalEl) totalEl.textContent = fmt(0);
      return;
    }

    let total = 0;

    for (const ln of items){
      const key    = String(ln.id ?? ln.codigo ?? ln.nombre);
      const precio = Number(ln.precio || ln.precio_unitario || 0);
      const qty    = Number(ln.qty || ln.cantidad || 1);
      const sub    = precio * qty;
      total += sub;

      const row = document.createElement('div');
      row.className = 'ticket-row ticket-grid';
      row.innerHTML = `
        <div class="col code" title="${ln.codigo ?? ''}">${ln.codigo ?? ''}</div>
        <div class="col name" title="${ln.nombre ?? ''}">${ln.nombre ?? ''}</div>
        <div class="col qty">
          <div class="qty-ctrl">
            <button class="qty-btn qty-dec" type="button" aria-label="Restar">−</button>
            <input class="qty-input" type="number" min="1" step="1" value="${qty}" inputmode="numeric"/>
            <button class="qty-btn qty-inc" type="button" aria-label="Sumar">+</button>
          </div>
        </div>
        <div class="col unit">${fmt(precio)}</div>
        <div class="col sub">${fmt(sub)}</div>
      `;

      const decBtn = row.querySelector('.qty-dec');
      const incBtn = row.querySelector('.qty-inc');
      const input  = row.querySelector('.qty-input');

      decBtn.addEventListener('click', ()=> setQty(key, qty - 1));
      incBtn.addEventListener('click', ()=> setQty(key, qty + 1));
      input.addEventListener('change', (e)=> setQty(key, Number(e.target.value||1)));
      input.addEventListener('keydown', (e)=>{ if (e.key === 'Enter') setQty(key, Number(input.value||1)); });

      root.appendChild(row);
    }

    if (totalEl) totalEl.textContent = fmt(total);
  }

  // Evitar listeners duplicados por reinits
  if (!root._ticketRenderBound){
    document.addEventListener('ticket:render', render);
    root._ticketRenderBound = true;
  }

  return { render };
}
