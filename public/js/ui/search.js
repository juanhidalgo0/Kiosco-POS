// ==========================
// ui/search.js
// Buscador de productos con sugerencias (SOLO teclado)
// ==========================

import { $, $$, fmt, debounce, escapeHtml } from '../core/utils.js';
import { buscarProductos } from '../core/api.js';
import { store, addToCart } from '../core/store.js';

export function initSearch({ input, wrap, qtyInput, priceInput, ticketView }) {

  // Interceptar solo interacciones sobre ítems de sugerencia, sin bloquear otros clics

  const globalIntercept = (ev) => {
    const list = wrap?.querySelector('.suggestions-list');
    if (!list || wrap.classList.contains('hidden')) return;
    const row = ev.target.closest('.sug-item');
    if (!row) return;
    const i = Number(row.dataset.idx || -1);
    if (i >= 0 && items[i]) {
      ev.preventDefault();
      ev.stopPropagation();
      ev.stopImmediatePropagation();
      choose(items[i]);
    }
  };
  document.addEventListener('mousedown', globalIntercept, { capture: true });
  document.addEventListener('click', globalIntercept, { capture: true });


  let items = [];
  let idx = -1;

  function isBarcode(q){
    const s = String(q||'').trim();
    return s.length >= 6 && /^\d{6,}$/.test(s);
  }

  async function pickByQuery(q){
    try{
      const qUp = String(q||'').toUpperCase();
      const res = await buscarProductos(qUp);
      const arr = Array.isArray(res) ? res : [];
      const exact = arr.find(it => String(it.codigo||'').toUpperCase() === qUp);
      if (exact){
        choose(exact);
        return true;
      }
      if (arr.length === 1) {
        choose(arr[0]);
        return true;
      }
      if (qUp === '1'){
        choose({ id:'1', codigo:'1', nombre:' CARAMELOS ', precio:0 });
        return true;
      }
      if (!arr.length) {
        if (qUp === 'VIRTUAL') {
          choose({ id:'VIRTUAL', codigo:'VIRTUAL', nombre:'CARGA VIRTUAL', precio:0 });
          return true;
        }
        if (qUp === 'DIARIOS') {
          choose({ id:'DIARIOS', codigo:'DIARIOS', nombre:'DIARIOS', precio:0 });
          return true;
        }
        return false;
      }
      return false;
    }catch{ return false; }
  }

  //-----------------------------------------------------
  //  Búsqueda con debounce
  //-----------------------------------------------------
  const doSearch = debounce(async () => {
    const q = (input?.value || '').trim();

    // Si vino del picker → NO sugerir
    if (input.dataset.fromPicker === "1") {
      hide();
      return;
    }

    // Si ya hay un producto pendiente → tampoco sugerir
    if (store.pendingProduct) {
      hide();
      return;
    }

    if (!q) {
      hide();
      store.pendingProduct = null;
      return;
    }

    try {
      const res = await buscarProductos(q);
      const arr = Array.isArray(res) ? res : [];
      const nq = norm(q);
      let filtered;
      if (!nq || isDigits(q)) {
        filtered = arr;
      } else {
        const starts = [];
        const contains = [];
        for (const it of arr) {
          const nc = norm(it.codigo);
          const nn = norm(it.nombre);
          if (nn.startsWith(nq) || nc.startsWith(nq)) {
            starts.push(it);
          } else if (nn.includes(nq) || nc.includes(nq)) {
            contains.push(it);
          }
        }
        filtered = starts.length ? starts.concat(contains) : arr;
      }
      const qUp = String(q||'').trim().toUpperCase();
      if (qUp === 'VIRTUAL') {
        items = [{ id:'VIRTUAL', codigo:'VIRTUAL', nombre:'CARGA VIRTUAL', precio:0 }];
      } else if (qUp === 'DIARIOS') {
        items = [{ id:'DIARIOS', codigo:'DIARIOS', nombre:'DIARIOS', precio:0 }];
      } else {
        items = filtered;
      }
      render();
    } catch {
      hide();
    }
  }, 250);


  //-----------------------------------------------------
  //  Render de sugerencias (SOLO teclado)
  //-----------------------------------------------------
  function render() {
    if (!wrap) return;
    if (!items.length) { hide(); return; }

    idx = -1;
    wrap.classList.remove('hidden');
    try {
      const rootHasModal = document.documentElement.classList.contains('modal-open')
        || document.documentElement.classList.contains('cierre-open')
        || !!document.querySelector('.cm-backdrop');
      wrap.style.zIndex = rootHasModal ? '' : '2147483647';
      const sr = document.querySelector('.search-row');
      if (sr){
        sr.style.pointerEvents = rootHasModal ? 'none' : 'auto';
      }
      if (!rootHasModal) document.documentElement.classList.add('sugg-open');
    } catch {}

    

    wrap.innerHTML = `
      <div class="suggestions-list">
        ${items.map((it, i) => `
          <div class="sug-item ${i===idx?'active':''}"
               data-idx="${i}" data-id="${it.id}"
               >
            <div class="sug-main">
              <span class="sug-name">${escapeHtml(it.nombre)}</span>
            </div>
            <div class="sug-price">${fmt(it.precio)}</div>
          </div>
        `).join('')}
      </div>
    `;
    const list = wrap.querySelector('.suggestions-list');
    if (list) {
      const stopMouse = (ev) => {
        const row = ev.target.closest('.sug-item');
        if (!row) return;
        ev.preventDefault();
        ev.stopPropagation();
        ev.stopImmediatePropagation();
      };
      list.addEventListener('mousedown', stopMouse, { capture: true });
      list.addEventListener('mouseup', stopMouse, { capture: true });
      list.addEventListener('click', (ev) => {
        const row = ev.target.closest('.sug-item');
        if (!row) return;
        const i = Number(row.dataset.idx || -1);
        if (i >= 0 && items[i]) {
          ev.preventDefault();
          ev.stopPropagation();
          ev.stopImmediatePropagation();
          choose(items[i]);
        }
      });
    }
  }




  //-----------------------------------------------------
  //  Ocultar sugerencias
  //-----------------------------------------------------
  function hide() {
    if (!wrap) return;
    wrap.classList.add('hidden');
    wrap.innerHTML = '';
    items = [];
    idx = -1;
    try{ document.getElementById('sugg-backdrop')?.remove(); }catch{}
    try {
      wrap.style.zIndex = '';
      wrap.style.position = '';
      const sr = document.querySelector('.search-row');
      if (sr){ sr.style.zIndex=''; sr.style.position=''; sr.style.pointerEvents=''; }
      document.documentElement.classList.remove('sugg-open');
    } catch {}
  }

  // Exponer hide para el picker
  window.POS_hideSuggestions = hide;

  //-----------------------------------------------------
  //  Teclado: flechas + Enter para seleccionar producto
  //-----------------------------------------------------
  function setActive(i) {
    const rows = $$('.sug-item', wrap);
    rows.forEach((r, j) => r.classList.toggle('active', j === i));
    rows[i]?.scrollIntoView({ block: 'nearest' });
  }


  function choose(prod) {
    if (!prod) return;

    window.POS_lastProduct = prod;
    store.pendingProduct = prod;

    if (input) {
      input.value = prod.nombre;
      input.dataset.fromPicker = "1";  // evitar sugerencias mientras estoy en cantidad
    }

    if (priceInput) {
      const code = String(prod.codigo||'').toUpperCase();
      const basePrice = Number(prod.precio ?? prod.precio_unitario ?? 0) || 0;
      priceInput.value = basePrice ? String(basePrice) : '';
      if (code === 'TU' || code === '1'){
        priceInput.readOnly = false;
        priceInput.dataset.tuStage = 'qty';
        priceInput.dataset.qtySaved = '';
      } else {
        priceInput.readOnly = true;
        priceInput.dataset.tuStage = '';
        priceInput.dataset.qtySaved = '';
      }
    }

    if (qtyInput) {
      const code = String(prod.codigo||'').toUpperCase();
      if (code === 'VIRTUAL' || code === 'DIARIOS'){
        qtyInput.dataset.mode = 'price';
        qtyInput.dataset.qtySaved = '1';
        try{ qtyInput.type = 'number'; }catch{}
        qtyInput.value = '';
        qtyInput.placeholder = 'Precio';
        qtyInput.focus();
        qtyInput.select();
        const rl = document.getElementById('recargo-label');
        if (rl) rl.classList.add('hidden');
        if (priceInput){
          priceInput.value = '';
        }
      } else if (code === 'TU' || code === '1'){
        qtyInput.dataset.mode = '';
        qtyInput.dataset.qtySaved = '';
        try{ qtyInput.type = 'number'; }catch{}
        qtyInput.value = "1";
        qtyInput.placeholder = 'Cantidad';
        qtyInput.focus();
        qtyInput.select();
      } else {
        qtyInput.value = "1";
        qtyInput.focus();
        qtyInput.select();
      }
    }

    try{
      const rl = document.getElementById('recargo-label');
      if (rl) rl.classList.add('hidden');
    }catch{}

    hide();

    document.dispatchEvent(new CustomEvent("product:selected", { detail: prod }));
  }

  function focusConfirmPulse(){
    try{
      const btn = document.getElementById('confirm') || document.getElementById('confirmar');
      if (!btn) return;
      btn.focus();
    }catch{}
  }

  //-----------------------------------------------------
  // EVENTOS DEL BUSCADOR
  //-----------------------------------------------------
  input?.addEventListener('input', () => {
    try{ input.value = String(input.value||'').toUpperCase(); }catch{}
    // El usuario está escribiendo manualmente → volver a modo normal
    input.dataset.fromPicker = "";
    store.pendingProduct = null;

    if (priceInput) {
      priceInput.value = '';
      priceInput.readOnly = true;
      priceInput.dataset.tuStage = '';
      priceInput.dataset.qtySaved = '';
    }

    try{
      const rl = document.getElementById('recargo-label');
      if (rl) rl.classList.add('hidden');
    }catch{}

    doSearch();
  });

  input?.addEventListener('blur', () => {
    hide();
  });

  input?.addEventListener('focus', () => {
    const q = (input?.value || '').trim();
    if (!q){
      hide();
      store.pendingProduct = null;
    }
  });

  input?.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (!items.length) return;
      idx = Math.min(items.length - 1, idx + 1);
      setActive(idx);
    }
    else if (e.key === 'ArrowUp') {
      e.preventDefault();
      if (!items.length) return;
      idx = Math.max(0, idx - 1);
      setActive(idx);
    }
    else if (e.key === 'Enter') {
      const q = (input?.value||'').trim();
      if (!q) {
        e.preventDefault();
        focusConfirmPulse();
        return;
      }
      if (idx >= 0 && items[idx]) {
        e.preventDefault();
        choose(items[idx]);
        return;
      }
      // Sin sugerencias activas → intentar por código / query directa
      e.preventDefault();
      (async()=>{
        const ok = await pickByQuery(String(q).toUpperCase());
        if (!ok){
          if (input){
            requestAnimationFrame(() => {
              try{
                input.focus();
                input.select?.();
              }catch{}
            });
          }
        }
      })();
    }
    else if (e.key === 'F2') {
      e.preventDefault();
      if (typeof window.openProductPicker === 'function') {
        window.openProductPicker();
        hide();
      } else {
        document.addEventListener('picker-ready', () => {
          if (typeof window.openProductPicker === 'function') {
            window.openProductPicker();
            hide();
          }
        }, { once: true });
      }
    }
    else if (e.key === 'Escape') {
      hide();
    }
  });


  //-----------------------------------------------------
  //  Enter en cantidad Agrega al ticket
  //-----------------------------------------------------
  qtyInput?.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter') return;
    const p = store.pendingProduct;
    if (!p) return;

    const code = String(p.codigo||'').toUpperCase();
    const isTU = code === 'TU';
    const isOne = code === '1';
    const isVarOther = ['VIRTUAL','DIARIOS'].includes(code);

    if ((isTU || isOne) && priceInput){
      e.preventDefault();
      const stage = priceInput.dataset.tuStage || 'qty';
      if (stage === 'qty'){
        const q = parseInt(qtyInput.value, 10) || 1;
        priceInput.dataset.qtySaved = String(q);
        priceInput.dataset.tuStage = 'price';
        if (!priceInput.value){
          const basePrice = Number(p.precio ?? p.precio_unitario ?? 0) || 0;
          priceInput.value = basePrice ? String(basePrice) : '';
        }
        priceInput.readOnly = false;
        priceInput.focus();
        priceInput.select();
        return;
      }
      if (stage === 'price'){
        priceInput.focus();
        priceInput.select();
        return;
      }
    }

    // Modo precio activo → agregar al ticket con precio manual
    if (isVarOther && qtyInput.dataset.mode === 'price'){
      e.preventDefault();
      const savedQty = parseInt(qtyInput.dataset.qtySaved||'1',10)||1;
      const raw = String(qtyInput.value||'');
      const num = Number(raw.replace(/[^\d]/g,'')||0);
      const price = Math.max(0, num);
      let final = price;
      let prod;
      if (code === 'VIRTUAL'){
        const pct = (window.getVirtualSurchargePct?.() ?? 10);
        const rec = Math.round(price * (Number(pct||0) / 100));
        final = price + rec;
        const uniq = code + '-' + Date.now() + '-' + Math.random().toString(36).slice(2,6);
        prod = { ...p, precio: final, unique_id: uniq, virtual_base: price, virtual_surcharge: rec };
      } else {
        const uniq = code + '-' + Date.now() + '-' + Math.random().toString(36).slice(2,6);
        prod = { ...p, precio: final, unique_id: uniq };
      }
      addToCart(prod, savedQty);
      document.dispatchEvent(new CustomEvent("product:added", { detail: { ...prod, manual_price: true } }));
      store.pendingProduct = null;
      // Reset a modo normal
      qtyInput.dataset.mode = '';
      qtyInput.dataset.qtySaved = '';
      try{ qtyInput.type = 'number'; }catch{}
      input.value = '';
      qtyInput.value = '';
      if (priceInput){
        priceInput.value = '';
        priceInput.readOnly = true;
        priceInput.dataset.tuStage = '';
        priceInput.dataset.qtySaved = '';
      }
      try{
        const rl = document.getElementById('recargo-label');
        if (rl) rl.classList.add('hidden');
      }catch{}
      input.focus();
      input.select();
      return;
    }

    // Primer Enter: elegir cantidad
    e.preventDefault();
    const q = parseInt(qtyInput.value, 10) || 1;
    if (isVarOther){
      // Entrar en modo precio en el mismo input de cantidad
      qtyInput.dataset.mode = 'price';
      qtyInput.dataset.qtySaved = String(q);
      try{ qtyInput.type = 'number'; }catch{}
      qtyInput.value = '';
      qtyInput.placeholder = 'Precio';
      qtyInput.focus();
      qtyInput.select();
      return;
    }

    addToCart(p, q);
    document.dispatchEvent(new CustomEvent("product:added", { detail: p }));
    store.pendingProduct = null;
    input.value = '';
    qtyInput.value = '';
    if (priceInput){
      priceInput.value = '';
      priceInput.readOnly = true;
      priceInput.dataset.tuStage = '';
      priceInput.dataset.qtySaved = '';
    }
    const rl = document.getElementById('recargo-label');
    if (rl) rl.classList.add('hidden');
    input.focus();
    input.select();
  });

  qtyInput?.addEventListener('input', () => {
    const p = store.pendingProduct;
    if (!p) return;
    const code = String(p.codigo||'').toUpperCase();
    const rl = document.getElementById('recargo-label');
    const isVirtual = code === 'VIRTUAL';
    const inPriceMode = qtyInput.dataset.mode === 'price';
    if (!isVirtual || !inPriceMode){
      if (rl) rl.classList.add('hidden');
      return;
    }
    const raw = String(qtyInput.value||'');
    const num = Number(raw.replace(/[^\d]/g,'')||0);
    const base = Math.max(0, num);
    const pct = (window.getVirtualSurchargePct?.() ?? 10);
    const rec = Math.round(base * (Number(pct||0) / 100));
    if (priceInput){
      priceInput.value = rec ? String(rec) : '';
    }
    if (rl){
      if (rec > 0) rl.classList.remove('hidden');
      else rl.classList.add('hidden');
    }
  });

  if (priceInput){
    priceInput.addEventListener('keydown', (e) => {
      if (e.key !== 'Enter') return;
      const p = store.pendingProduct;
      if (!p) return;
      const code = String(p.codigo||'').toUpperCase();
      if (code !== 'TU' && code !== '1') return;
      const stage = priceInput.dataset.tuStage || 'qty';
      if (stage !== 'price') return;

      e.preventDefault();
      const savedQty = parseInt(priceInput.dataset.qtySaved || (qtyInput?.value || '1'),10)||1;
      const raw = String(priceInput.value||'');
      const num = Number(raw.replace(/[^\d]/g,'')||0);
      const price = Math.max(0, num);
      const uniq = code + '-' + Date.now() + '-' + Math.random().toString(36).slice(2,6);
      const prod = { ...p, precio: price, unique_id: uniq };
      addToCart(prod, savedQty);
      document.dispatchEvent(new CustomEvent("product:added", { detail: { ...prod, manual_price: true } }));
      store.pendingProduct = null;
      if (input){
        input.value = '';
        input.focus();
        input.select();
      }
      if (qtyInput) qtyInput.value = '';
      priceInput.value = '';
      priceInput.readOnly = true;
      priceInput.dataset.tuStage = '';
      priceInput.dataset.qtySaved = '';
    });
  }

  return { hide, choose };
}
  const norm = (s)=> String(s||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toUpperCase();
  const isDigits = (s)=> /^\d+$/.test(String(s||''));
