// ==========================
// ui/search.js
// Buscador de productos con sugerencias y control por teclado
// ==========================

import { $, $$, fmt, debounce, escapeHtml } from '../core/utils.js';
import { buscarProductos } from '../core/api.js';
import { store, addToCart } from '../core/store.js';

// Inicializa buscador + sugerencias
export function initSearch({ input, wrap, qtyInput, ticketView }) {

  let items = [];
  let idx = -1;

  // Buscar productos (con debounce)
  const doSearch = debounce(async () => {
    const q = (input?.value || '').trim();
    if (!q) { hide(); store.pendingProduct = null; return; }

    try {
      const res = await buscarProductos(q);
      items = (Array.isArray(res) ? res : []).slice(0, 15);
      render();
    } catch {
      hide();
    }
  }, 200);

  // Renderiza lista de sugerencias
  function render() {
    if (!wrap) return;
    if (!items.length) { hide(); return; }
    idx = -1;
    wrap.classList.remove('hidden');
    wrap.innerHTML = `
      <div class="suggestions-list">
        ${items.map((it, i) => `
          <div class="sug-item ${i===idx?'active':''}" data-idx="${i}" data-id="${it.id}">
            <div class="sug-main">
              <span class="sug-code">${escapeHtml(it.codigo || '')}</span>
              <span class="sug-name">${escapeHtml(it.nombre)}</span>
            </div>
            <div class="sug-price">${fmt(it.precio)}</div>
          </div>
        `).join('')}
      </div>
    `;

    $$('.sug-item', wrap).forEach(div =>
      div.addEventListener('click', () => choose(items[Number(div.dataset.idx)]))
    );
  }

  function hide() {
    if (!wrap) return;
    wrap.classList.add('hidden');
    wrap.innerHTML = '';
    items = [];
    idx = -1;
  }

  function setActive(i) {
    const rows = $$('.sug-item', wrap);
    rows.forEach((r, j) => r.classList.toggle('active', j === i));
    rows[i]?.scrollIntoView({ block: 'nearest' });
  }

  // Selecciona producto
  function choose(prod) {
    if (!prod) return;
    store.pendingProduct = prod;
    if (input) input.value = prod.nombre;
    if (qtyInput) {
      qtyInput.value = '1';
      qtyInput.focus();
      qtyInput.select();
    }
    hide();
  }

  // ==== Eventos de teclado ====
  input?.addEventListener('input', doSearch);
  input?.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (!items.length) return;
      idx = Math.min(items.length - 1, idx + 1);
      setActive(idx);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      if (!items.length) return;
      idx = Math.max(0, idx - 1);
      setActive(idx);
    } else if (e.key === 'Enter') {
      if (idx >= 0 && items[idx]) {
        e.preventDefault();
        choose(items[idx]);
      }
    } else if (e.key === 'Escape') {
      hide();
    }
  });

  // === Enter en cantidad agrega al ticket ===
  qtyInput?.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      const p = store.pendingProduct;
      const q = parseInt(qtyInput.value, 10) || 1;
      if (p) {
        addToCart(p, q);
        ticketView.render();
      }
      // limpiar y volver al buscador
      input.value = '';
      qtyInput.value = '';
      input.focus();
      input.select();
    }
  });

  // Exponer helpers
  return { hide, choose };
}
