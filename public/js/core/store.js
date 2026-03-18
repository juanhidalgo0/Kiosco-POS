// ==========================
// /public/js/core/store.js
// Estado básico del POS: carrito + helpers y render estable (sin reentradas)
// ==========================

export const store = {
  ticketNo: 1,
  cart: new Map(),
  els: {},
  ofertas: []
};

export function setTicketNo(n) {
  store.ticketNo = Number(n) || 1;
}

export function clear() {
  if (store.cart instanceof Map) store.cart.clear();
  else store.cart = new Map();
}

export function setOfertas(ofertas) {
  if (!Array.isArray(ofertas)) {
    store.ofertas = [];
    return;
  }
  store.ofertas = ofertas.map(o => {
    const tipo = String(o.descuento_tipo || '').toUpperCase() || 'PORCENTAJE';
    const val = Number(o.descuento_valor || 0);
    const productos = Array.isArray(o.productos) ? o.productos.map(p => Number(p || 0)).filter(n => n > 0) : [];
    const categorias = Array.isArray(o.categorias) ? o.categorias.map(c => String(c || '').trim().toUpperCase()).filter(Boolean) : [];
    const excepto = Array.isArray(o.excepto_categorias) ? o.excepto_categorias.map(c => String(c || '').trim().toUpperCase()).filter(Boolean) : [];
    const medios = Array.isArray(o.medios_pago) ? o.medios_pago.map(m => String(m || '').trim().toUpperCase()).filter(Boolean) : [];
    return {
      id: o.id,
      nombre: o.nombre || '',
      fecha_inicio: o.fecha_inicio || null,
      fecha_fin: o.fecha_fin || null,
      limite_stock: o.limite_stock != null ? Number(o.limite_stock) : null,
      stock_vendido: o.stock_vendido != null ? Number(o.stock_vendido) : 0,
      activo: !!o.activo,
      descuento_tipo: tipo,
      descuento_valor: val,
      productos,
      categorias,
      excepto_categorias: excepto,
      medios_pago: medios
    };
  });
}

function applyOfertaToItem(base, medio) {
  const medioUp = String(medio || '').trim().toUpperCase();
  const code = String(base.codigo || '').toUpperCase();
  if (['TU', '1', 'VIRTUAL', 'DIARIOS'].includes(code)) {
    const pb = Number(base.precio ?? base.precio_unitario ?? 0);
    base.precio_base = pb;
    base.descuento_monto = 0;
    base.descuento_pct = 0;
    base.oferta_id = null;
    base.oferta_nombre = '';
    return;
  }
  const ofertas = Array.isArray(store.ofertas) ? store.ofertas : [];
  const pb = Number(base.precio ?? base.precio_unitario ?? 0);
  base.precio_base = pb;
  base.descuento_monto = 0;
  base.descuento_pct = 0;
  base.oferta_id = null;
  base.oferta_nombre = '';
  if (!ofertas.length || !(pb > 0)) return;
  const now = Date.now();
  const prodId = Number(base.producto_id || base.id || 0);
  const cat = String(base.categoria || '').trim();
  const catNorm = cat.toUpperCase();
  let best = null;
  for (const o of ofertas) {
    if (!o || !o.activo) continue;
    const medios = Array.isArray(o.medios_pago) ? o.medios_pago : [];
    if (!medioUp) {
      if (medios.length) continue;
    } else {
      if (medios.length && !medios.includes(medioUp)) continue;
    }
    const tipo = String(o.descuento_tipo || '').toUpperCase() || 'PORCENTAJE';
    const val = Number(o.descuento_valor || 0);
    const productos = Array.isArray(o.productos) ? o.productos : [];
    const categorias = Array.isArray(o.categorias) ? o.categorias : [];
    const excepto = Array.isArray(o.excepto_categorias) ? o.excepto_categorias : [];
    let fi = null;
    if (o.fecha_inicio) {
      const s = String(o.fecha_inicio || '').replace(' ', 'T');
      const t = Date.parse(s);
      if (t && Number.isFinite(t)) fi = t;
    }
    let ff = null;
    if (o.fecha_fin) {
      const s2 = String(o.fecha_fin || '').replace(' ', 'T');
      const t2 = Date.parse(s2);
      if (t2 && Number.isFinite(t2)) ff = t2;
    }
    if (fi && now < fi) continue;
    if (ff && now > ff) continue;
    if (productos.length && !(prodId > 0 && productos.includes(prodId))) continue;
    if (categorias.length && !(catNorm && categorias.includes(catNorm))) continue;
    if (excepto.length && catNorm && excepto.includes(catNorm)) continue;
    if (!(tipo === 'NUEVO_PRECIO' || val > 0)) continue;
    const priority = productos.length ? 3 : (categorias.length ? 2 : 1);
    if (!best || priority > best.priority || (priority === best.priority && val > best.val)) {
      best = { oferta: o, priority, val, tipo };
    }
  }
  if (!best) return;
  let final = pb;
  if (best.tipo === 'PORCENTAJE') {
    final = pb - (pb * (best.val / 100));
  } else if (best.tipo === 'PRECIO_FIJO') {
    final = pb - best.val;
  } else if (best.tipo === 'NUEVO_PRECIO') {
    final = best.val;
  }
  if (!(final >= 0) || !Number.isFinite(final)) return;
  const desc = pb - final;
  if (!(desc > 0)) return;
  base.precio = final;
  base.precio_unitario = final;
  base.descuento_monto = desc;
  base.descuento_pct = pb ? (desc / pb) * 100 : 0;
  base.oferta_id = best.oferta.id;
  base.oferta_nombre = best.oferta.nombre || '';
}

export function addToCart(item, qty = 1) {
  const code = String(item.codigo || '').toUpperCase();
  const key = String(item.unique_id || item.id || item.codigo || item.nombre || Date.now());
  const isVar = (code === 'TU' || code === '1' || code === 'VIRTUAL' || code === 'DIARIOS');
  const prev = store.cart.get(key);
  const base = prev ? { ...prev } : {
    id: key,
    codigo: item.codigo ?? '',
    nombre: item.nombre ?? '',
    precio: Number(item.precio || 0),
    qty: 0
  };
  base.producto_id = item.producto_id != null ? Number(item.producto_id || 0) || null : (item.id != null ? Number(item.id || 0) || null : (base.producto_id != null ? base.producto_id : null));
  base.categoria = item.categoria != null ? String(item.categoria || '') : (base.categoria != null ? base.categoria : '');
  if (isVar) {
    // Para CARGA VIRTUAL, aplicar recargo configurable si no viene calculado
    if (code === 'VIRTUAL') {
      const hasMeta = item.virtual_base != null || item.virtual_surcharge != null;
      if (hasMeta) {
        const vb = Number(item.virtual_base || 0);
        const vr = Number(item.virtual_surcharge || 0);
        base.virtual_base = vb;
        base.virtual_surcharge = vr;
        base.precio = vb + vr;
      } else {
        const raw = Number(item.precio ?? base.precio ?? 0);
        const pct = (typeof window !== 'undefined' && typeof window.getVirtualSurchargePct === 'function')
          ? Number(window.getVirtualSurchargePct() || 0)
          : 10;
        const rec = Math.round(raw * (Number(pct || 0) / 100));
        const final = raw + rec;
        base.precio = final;
        base.virtual_base = raw;
        base.virtual_surcharge = rec;
      }
    } else {
      base.precio = Number(item.precio ?? base.precio ?? 0);
      base.precio_unitario = base.precio;
    }
    base.qty = Number(qty || 1);
  } else {
    base.precio = Number(item.precio ?? base.precio ?? 0);
    base.precio_unitario = base.precio;
    base.qty = Number(base.qty || 0) + Number(qty || 1);
  }
  if (base.precio_lista == null) {
    base.precio_lista = Number(base.precio ?? 0);
  }
  applyOfertaToItem(base, '');
  store.cart.set(key, base);
  announceRender();
}

export function recalculateOffersForMedio(medio) {
  const medioUp = String(medio || '').trim().toUpperCase();
  if (!(store.cart instanceof Map)) return;

  const cigPct = (typeof window !== 'undefined' && typeof window.getCigarrillosSurchargePct === 'function')
    ? window.getCigarrillosSurchargePct() : 0;

  for (const [key, ln] of store.cart.entries()) {
    const lista = Number(ln.precio_lista ?? ln.precio_base ?? ln.precio ?? 0);
    ln.precio = lista;
    ln.precio_unitario = lista;
    ln.precio_base = lista;
    ln.descuento_monto = 0;
    ln.descuento_pct = 0;
    ln.oferta_id = null;
    ln.oferta_nombre = '';
    ln.cigarrillos_surcharge = 0;

    applyOfertaToItem(ln, medioUp);

    // Recargo Cigarrillos: Aplicar si el porcentaje es > 0 y el medio NO es EFECTIVO (aplica a DEBITO, QR, MIXTO)
    if (cigPct > 0 && medioUp !== 'EFECTIVO' && medioUp !== '') {
      const cat = String(ln.categoria || '').trim().toUpperCase();
      if (cat === 'CIGARRILLOS') {
        const base = Number(ln.precio || 0);
        const surcharge = Math.round(base * (cigPct / 100));
        ln.precio = base + surcharge;
        ln.precio_unitario = ln.precio;
        ln.cigarrillos_surcharge = surcharge;
      }
    }

    store.cart.set(key, ln);
  }
  announceRender();
}

export function removeFromCart(id) {
  store.cart.delete(String(id));
  announceRender();
}

export function getCartArray() {
  return Array.from(store.cart.values());
}

// ---- Render event (debounced + lock para evitar tormentas y reentradas) ----
let _rendering = false;
let _raf = 0;

export function announceRender() {
  if (_rendering) return;
  cancelAnimationFrame(_raf);
  _raf = requestAnimationFrame(() => {
    _rendering = true;
    try {
      document.dispatchEvent(new CustomEvent('ticket:render'));
    } finally {
      _rendering = false;
    }
  });
}

// --- helpers globales (opcional) ---
export function cartTotal() {
  let t = 0;
  if (store?.cart instanceof Map) {
    for (const ln of store.cart.values()) {
      const p = Number(ln.precio ?? ln.precio_unitario ?? 0);
      const q = Number(ln.qty ?? ln.cantidad ?? 1);
      t += p * q;
    }
  }
  return t;
}

if (typeof window !== 'undefined') {
  if (!window.POS_cartTotal) window.POS_cartTotal = cartTotal;
  if (!window.POS_onTicketChange) {
    window.POS_onTicketChange = (cb) => {
      ['ticket:render', 'tickets:open', 'ticket:nuevo'].forEach(ev =>
        document.addEventListener(ev, cb)
      );
    };
  }
}

window.store = store;
window.setTicketNo = setTicketNo;
window.clearStore = clear;
