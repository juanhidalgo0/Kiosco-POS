// ==========================
// /public/js/core/store.js
// Estado básico del POS: carrito + helpers y render estable (sin reentradas)
// ==========================

export const store = {
  ticketNo: 1,
  cart: new Map(),            // key: id (string) → {id,codigo,nombre,precio,qty}
  els: {},                    // referencias a nodos que usa la UI
};

export function setTicketNo(n){
  store.ticketNo = Number(n)||1;
}

export function clear(){
  if (store.cart instanceof Map) store.cart.clear();
  else store.cart = new Map();
}

export function addToCart(item, qty=1){
  const id = String(item.id ?? item.codigo ?? item.nombre);
  const prev = store.cart.get(id);
  const line = prev ? {...prev} : {
    id: item.id ?? id,
    codigo: item.codigo ?? '',
    nombre: item.nombre ?? '',
    precio: Number(item.precio || 0),
    qty: 0
  };
  line.precio = Number(item.precio ?? line.precio ?? 0);
  line.qty = Number(line.qty || 0) + Number(qty || 1);
  store.cart.set(id, line);
  announceRender();
}

export function removeFromCart(id){
  store.cart.delete(String(id));
  announceRender();
}

export function getCartArray(){
  return Array.from(store.cart.values());
}

// ---- Render event (debounced + lock para evitar tormentas y reentradas) ----
let _rendering = false;
let _raf = 0;

export function announceRender(){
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
