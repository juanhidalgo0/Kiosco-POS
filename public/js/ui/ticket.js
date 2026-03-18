// ==========================
// /public/js/ui/ticket.js
// Render del ticket: columnas alineadas y control de cantidades.
// NO muta el store dentro de render() y NO llama announceRender() desde render().
// ==========================

import { store, getCartArray, announceRender } from '../core/store.js';

export function initTicketView({ root, totalEl }) {
  if (!root) throw new Error('ticket root requerido');

  // Cabecera fija
  if (!root.previousElementSibling || !root.previousElementSibling.classList?.contains('ticket-header')) {
    const header = document.createElement('div');
    header.className = 'ticket-header ticket-grid';
    header.innerHTML = `
      <div class="col code">CODIGO</div>
      <div class="col name">PRODUCTO</div>
      <div class="col del"></div>
      <div class="col qty">CANTIDAD</div>
      <div class="col unit">PRECIO</div>
      <div class="col sub">SUBTOTAL</div>
    `;
    root.parentNode.insertBefore(header, root);
  }

  const fmt = (n) => Number(n || 0).toLocaleString('es-AR', { style: 'currency', currency: 'ARS' });
  document.addEventListener('ticket:nuevo', (ev) => {
    try {
      if (typeof window.POS_isEditing === 'function' && window.POS_isEditing()) return;
    } catch { }
    // Limpia el carrito
    if (store?.cart?.clear) store.cart.clear();



    // Re-renderizar ticket vacío
    const evt = new CustomEvent('ticket:render');
    document.dispatchEvent(evt);

    // Posicionar cursor en buscador de productos
    const buscador = document.querySelector('#buscador, #product-search, input[name="buscar"]');
    if (buscador) {
      setTimeout(() => {
        buscador.focus();
        buscador.select?.();
      }, 150);
    }
  });

  function setQty(lineKey, newQty, skipRender = false) {
    const ln = store.cart.get(lineKey);
    if (!ln) return;

    ln.qty = Math.max(1, Number(newQty || 1));
    ln.cantidad = ln.qty;
    store.cart.set(lineKey, ln);

    // 👉 Cuando cambie la cantidad, volvemos a dibujar el ticket
    if (!skipRender) {
      if (typeof announceRender === 'function') {
        announceRender();
      } else {
        document.dispatchEvent(new CustomEvent('ticket:render'));
      }
    }
  }




  function render() {
    if (window.__renderingTicket) return;
    window.__renderingTicket = true;
    setTimeout(() => window.__renderingTicket = false, 0);

    const items = getCartArray();
    root.innerHTML = '';

    if (!items.length) {
      const empty = document.createElement('div');
      empty.className = 'ticket-empty';
      empty.textContent = 'No hay productos en el ticket';
      root.appendChild(empty);
      if (totalEl) totalEl.textContent = fmt(0);
      return;
    }

    let total = 0;

    for (const ln of items) {
      const key = String(ln.id ?? ln.codigo ?? ln.nombre ?? ln.producto?.id ?? ln.producto?.codigo ?? ln.producto?.nombre);
      const codigo = (ln.codigo ?? ln.producto?.codigo ?? '');
      const nombre = (ln.nombre ?? ln.producto?.nombre ?? '');
      const precio = Number(ln.precio ?? ln.precio_unitario ?? ln.unitario ?? 0);
      const qty = Number(ln.qty ?? ln.cantidad ?? ln.unidades ?? 1);
      const baseUnit = Number(ln.precio_base ?? precio);
      const descUnit = Number(ln.descuento_monto || 0);
      const hasDesc = descUnit > 0 && baseUnit > 0 && baseUnit > precio;
      const sub = precio * qty;
      const baseSub = baseUnit * qty;
      const hasOferta = ln.oferta_id != null && Number(ln.oferta_id || 0) > 0;

      let badgeHtml = '';
      if (hasDesc && hasOferta) {
        const ofertaId = Number(ln.oferta_id || 0);
        let tipo = '';
        if (ofertaId && Array.isArray(store.ofertas)) {
          const off = store.ofertas.find(o => Number(o.id || 0) === ofertaId);
          if (off && off.descuento_tipo) tipo = String(off.descuento_tipo || '').toUpperCase();
        }
        const descTotal = baseSub - sub;
        const pct = baseSub > 0 ? (descTotal / baseSub) * 100 : 0;
        if (tipo === 'PRECIO_FIJO') {
          const descStr = fmt(descTotal);
          badgeHtml = `<span class="pill off">OFF -${descStr}</span>`;
        } else {
          const pctStr = pct.toFixed(0);
          badgeHtml = `<span class="pill off">OFF ${pctStr}%</span>`;
        }
      }

      const nameHtml = `<span style="flex:0 0 auto;">${nombre}</span>`;
      const hasAdjustment = Math.abs(precio - baseUnit) > 0.01;
      const unitHtml = hasAdjustment
        ? `<div><span style="text-decoration:line-through;opacity:.6;">${fmt(baseUnit)}</span><br><span>${fmt(precio)}</span></div>`
        : fmt(precio);
      const subInner = hasAdjustment
        ? `<div><span style="text-decoration:line-through;opacity:.6;">${fmt(baseSub)}</span><br><span>${fmt(sub)}</span></div>`
        : `<span>${fmt(sub)}</span>`;
      const subHtml = (badgeHtml || ln.cigarrillos_surcharge > 0)
        ? `<div style="display:flex;align-items:center;justify-content:space-between;gap:6px;">
          ${subInner}
          <div style="display:flex; gap:4px;">
            ${badgeHtml}
            ${ln.cigarrillos_surcharge > 0 ? `<span class="pill off" style="background:#f59e0b !important;">RECARGO</span>` : ''}
          </div>
         </div>`
        : subInner;
      total += sub;

      const row = document.createElement('div');
      row.className = 'ticket-row ticket-grid';
      try { row.classList.add('fade-in'); } catch { }
      row.innerHTML = `
      <div class="col code">${codigo}</div>
      <div class="col name">${nameHtml}</div>
      <div class="col del"><button class="btn-del" title="Eliminar" aria-label="Eliminar">
        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
          <path d="M9.5 4h5a1.5 1.5 0 0 1 1.5 1.5V6h3a.5.5 0 0 1 0 1h-15a.5.5 0 0 1 0-1h3v-.5A1.5 1.5 0 0 1 9.5 4Z"/>
          <path d="M6.5 8h11l-.8 10.2a2 2 0 0 1-2 1.8h-4.4a2 2 0 0 1-2-1.8L6.5 8Z"/>
          <path d="M10 11v6"/>
          <path d="M14 11v6"/>
        </svg>
      </button></div>
      <div class="col qty">
        <div class="qty-ctrl">
          <button class="qty-btn qty-dec">−</button>
          <input class="qty-input" type="number" min="1" value="${qty}"/>
          <button class="qty-btn qty-inc">+</button>
        </div>
      </div>
      <div class="col unit">${unitHtml}</div>
      <div class="col sub">${subHtml}</div>
    `;

      const input = row.querySelector('.qty-input');
      const btnDec = row.querySelector('.qty-dec');
      const btnInc = row.querySelector('.qty-inc');
      const btnDel = row.querySelector('.btn-del');

      const codeUp = String(codigo || '').toUpperCase();
      const isVar = ['TU', '1', 'VIRTUAL', 'DIARIOS'].includes(codeUp);
      let unitLabel = null;
      if (isVar) {
        const unitEl = row.querySelector('.col.unit');
        if (unitEl) {
          const labelText = fmt(precio);
          if (!unitEl.querySelector('.unit-label')) {
            unitEl.innerHTML = `<span class="unit-label">${labelText}</span>`;
          } else {
            unitEl.querySelector('.unit-label').textContent = `${labelText}`;
          }
          unitLabel = unitEl.querySelector('.unit-label');
        }
        if (input) {
          if (codeUp === 'VIRTUAL' || codeUp === 'DIARIOS') {
            input.dataset.stage = 'price';
            input.placeholder = 'Precio';
            input.type = 'number';
            input.min = '0';
            input.step = '1';
          } else {
            input.dataset.stage = 'qty';
            input.placeholder = 'Cantidad';
            input.type = 'number';
            input.min = '1';
            input.step = '1';
          }
        }
      }

      function notify() {
        document.dispatchEvent(new CustomEvent('ticket:updated'));
        if (typeof updateFooter === 'function') {
          updateFooter();
        }
        if (typeof ensureConfirmTotal === 'function') {
          ensureConfirmTotal();
        }
      }

      btnInc.addEventListener("click", (e) => {
        e.preventDefault();
        e.stopPropagation();
        btnInc.blur();
        document.querySelectorAll(".ticket-row").forEach(r => {
          r.classList.remove("selected", "is-active");
        });
        row.classList.add("selected", "is-active");
        let current = Number(input.value || 1);
        current = current + 1;
        input.value = current;
        const ln = store.cart.get(key);
        ln.qty = current;
        ln.cantidad = current;
        notify();
        setTimeout(() => {
          const search = document.querySelector("#search,#buscar,#product-search,#search-input");
          if (search) search.focus();
        }, 0);
      });

      btnDec.addEventListener("click", (e) => {
        e.preventDefault();
        e.stopPropagation();
        btnDec.blur();
        document.querySelectorAll(".ticket-row").forEach(r => {
          r.classList.remove("selected", "is-active");
        });
        row.classList.add("selected", "is-active");
        let current = Number(input.value || 1);
        current = Math.max(1, current - 1);
        input.value = current;
        const ln = store.cart.get(key);
        ln.qty = current;
        ln.cantidad = current;
        notify();
        setTimeout(() => {
          const search = document.querySelector("#search,#buscar,#product-search,#search-input");
          if (search) search.focus();
        }, 0);
      });

      btnDel.addEventListener("click", (e) => {
        e.preventDefault();
        e.stopPropagation();
        btnDel.blur();
        document.querySelectorAll(".ticket-row").forEach(r => {
          r.classList.remove("selected", "is-active");
        });
        row.classList.add("selected", "is-active");
        if (store.cart && typeof store.cart.delete === 'function') {
          store.cart.delete(key);
        } else if (Array.isArray(store.cart)) {
          const idxDel = store.cart.findIndex(l => String(l.codigo ?? l.id) === String(key));
          if (idxDel >= 0) store.cart.splice(idxDel, 1);
        }
        notify();
        setTimeout(() => {
          const search = document.querySelector("#search,#buscar,#product-search,#search-input");
          if (search) search.focus();
        }, 0);
      });

      function commitQtyPrice(e) {
        e && (e.preventDefault(), e.stopPropagation());
        let val = Number(input.value || (e?.target?.value ?? 1));
        const ln = store.cart.get(key);
        if (isVar) {
          const stage = input.dataset.stage || 'qty';
          if (stage === 'qty') {
            val = Math.max(1, val);
            input.value = val;
            ln.qty = val;
            ln.cantidad = val;
            notify();
            input.dataset.stage = 'price';
            input.placeholder = 'Precio';
            input.type = 'number';
            input.min = '0';
            input.step = '1';
            setTimeout(() => { try { input.focus(); input.select?.(); } catch { } }, 0);
            return;
          } else if (stage === 'price') {
            val = Math.max(0, Number(input.value || 0));
            if (!ln.qty && !ln.cantidad) { ln.qty = 1; ln.cantidad = 1; }
            if (codeUp === 'VIRTUAL') {
              const pct = (window.getVirtualSurchargePct?.() ?? 10);
              const rec = Math.round(val * (Number(pct || 0) / 100));
              const final = val + rec;
              input.value = val;
              ln.virtual_base = val;
              ln.virtual_surcharge = rec;
              ln.precio = final;
              ln.precio_unitario = final;
              ln.subtotal = final * (Number(ln.qty || ln.cantidad || 1));
              if (unitLabel) unitLabel.textContent = fmt(final);
            } else {
              input.value = val;
              ln.precio = val;
              ln.precio_unitario = val;
              ln.subtotal = val * (Number(ln.qty || ln.cantidad || 1));
              if (unitLabel) unitLabel.textContent = fmt(val);
            }
            notify();
            input.dataset.stage = 'done';
            setTimeout(() => { try { window.focusSearch?.(); } catch { } }, 0);
            return;
          }
        } else {
          val = Math.max(1, val);
          input.value = val;
          ln.qty = val;
          ln.cantidad = val;
          notify();
          try { window.focusSearch?.(); } catch { }
        }
      }

      input.addEventListener('change', (e) => {
        e.preventDefault();
        e.stopPropagation();
        commitQtyPrice(e);
      });

      input.addEventListener('focus', () => {
        if (!isVar) return;
        const stage = input.dataset.stage || 'qty';
        if (stage === 'price') {
          input.placeholder = 'Precio';
          setTimeout(() => { try { input.focus(); input.select?.(); } catch { } }, 0);
        }
      });

      // Enter para avanzar de cantidad → precio y confirmar precio
      input.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') {
          commitQtyPrice(e);
        }
      });

      if (isVar && codeUp === 'VIRTUAL') {
        input.addEventListener('input', () => {
          const stage = input.dataset.stage || 'qty';
          if (stage !== 'price') return;
          const baseVal = Math.max(0, Number(input.value || 0));
          const pct = (window.getVirtualSurchargePct?.() ?? 10);
          const rec = Math.round(baseVal * (Number(pct || 0) / 100));
          const final = baseVal + rec;
          if (unitLabel) unitLabel.textContent = fmt(final);
        });
      }

      // El precio se gestiona en el mismo input (qty-input) — no usar price-input separado

      row.setAttribute("tabindex", "0");
      row.dataset.key = key;
      row.addEventListener("click", (e) => {
        const isQtyBtn = e.target.closest(".qty-btn");
        if (isQtyBtn) return;
        e.preventDefault();
        e.stopPropagation();
      });

      root.appendChild(row);
    }

    if (totalEl) totalEl.textContent = fmt(total);
  }




  // Evitar listeners duplicados por reinits
  if (!root._ticketRenderBound) {
    document.addEventListener('ticket:render', render);
    document.addEventListener('ticket:updated', render);   // 🔥 NECESARIO
    root._ticketRenderBound = true;
  }


  return { render };
}

// === Al iniciar la app, obtener el último número de ticket guardado ===
document.addEventListener('DOMContentLoaded', async () => {
  try {
    const noInput = document.getElementById('ticket-no');
    // Borrado reciente: forzar #1 si existe marca de borrado
    try {
      const ts = Number(localStorage.getItem('pos_last_clear_ts') || 0);
      if (ts && (Date.now() - ts) < 120000) {
        if (noInput) noInput.value = '1';
        try { setTicketNo?.(1); } catch { }
        console.log(`Ticket inicial configurado en #1 por borrado reciente`);
        return;
      }
    } catch { }
    // Preferir lógica centralizada
    if (typeof window.setNextTicketFromServer === 'function') {
      await window.setNextTicketFromServer();
      const val = noInput?.value || '';
      if (val) console.log(`Ticket inicial configurado en #${val}`);
      return;
    }
    // Fallback con busting
    const ts = String(Date.now());
    const res = await fetch(`/api/tickets/ultimo?_ts=${ts}`, { credentials: 'include', cache: 'no-store', headers: { 'Cache-Control': 'no-store', 'Pragma': 'no-cache' } });
    const data = await res.json();
    if (typeof data?.ultimo !== 'undefined') {
      const siguiente = Math.max(1, Number(data.ultimo || 0) + 1);
      if (noInput) noInput.value = String(siguiente);
      console.log(`Ticket inicial configurado en #${siguiente}`);
    }
  } catch (err) {
    console.error('Error al obtener el último ticket:', err);
  }
});
