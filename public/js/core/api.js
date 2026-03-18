// ==========================
// /public/js/core/api.js
// API helpers + endpoints del POS (completo)
// ==========================

const JSON_HEADERS = { 'Content-Type': 'application/json' };

// Maneja errores y parsea JSON (devuelve {} si no es JSON)
async function handle(res) {
  if (!res.ok) {
    let txt = '';
    try { txt = await res.text(); } catch {}
    try { if (res.status === 401) { window.toggleLoginOverlay?.(true); } } catch {}
    throw new Error(`${res.status}: ${txt || res.statusText}`);
  }
  try { return await res.json(); } catch { return {}; }
}

// --------------------
// USUARIO / AUTH
// --------------------

export async function getUserInfo() {
  try {
    const res = await fetch('/api/auth/me', { credentials: 'include' });
    const data = await handle(res);
    return data?.user || null;
  } catch (err) {
    console.warn('[api] getUserInfo fallback:', err);
    try {
      if (window && window.GUARD && window.GUARD.user) return window.GUARD.user;
    } catch {}
    return null;
  }
}

// --------------------
// TURNOS
// --------------------

// Abrir turno
export async function abrirTurno() {
  const res = await fetch('/api/turnos/abrir', {
    method: 'POST',
    headers: JSON_HEADERS,
    credentials: 'include'
  });
  return handle(res);
}

// 🔹 Cerrar turno (función que faltaba)
export async function cerrarTurno() {
  const res = await fetch('/api/turnos/cerrar', {
    method: 'POST',
    headers: JSON_HEADERS,
    credentials: 'include'
  });
  if (res.ok) return handle(res);
  try {
    const txt = await res.text();
    const j = JSON.parse(txt||'{}');
    if (res.status===400 && (j?.error||'')==='NO_HAY_TURNO_ABIERTO') {
      return { ok:true, cierre:{ total:0, tickets:0 }, turno:{ abierto:false } };
    }
  } catch {}
  return handle(res);
}

// Totales de ingresos (si usás en pantalla de cierre)
export async function turnoIngresosTotal() {
  try {
    const res = await fetch('/api/turnos/ingresos', { credentials: 'include' });
    return await handle(res);
  } catch {
    return { total: 0 };
  }
}

export async function turnoIngresosDetalle() {
  try {
    const res = await fetch('/api/turnos/ingresos/detalle', { credentials: 'include' });
    return await handle(res);
  } catch {
    return { efectivo: 0, debito: 0, qr: 0, otros: 0, total: 0 };
  }
}

// --------------------
// PRODUCTOS
// --------------------

export async function buscarProductos(q) {
  const res = await fetch('/api/productos?q=' + encodeURIComponent(q || ''), {
    credentials: 'include'
  });
  return handle(res);
}

export async function getOfertasActivas() {
  try {
    const res = await fetch('/api/ofertas/activas', {
      credentials: 'include'
    });
    const data = await handle(res);
    if (!Array.isArray(data)) return [];
    return data;
  } catch {
    return [];
  }
}

// --------------------
// VENTAS / TICKETS
// --------------------

// Confirmar venta
export async function confirmarTicket(body) {
  const res = await fetch('/api/tickets/confirmar', {
    method: 'POST',
    headers: JSON_HEADERS,
    credentials: 'include',
    body: JSON.stringify(body || {})
  });
  return handle(res);
}

// (Opcional) eliminar ticket en backend
export async function eliminarTicket(numero, payload = {}) {
  const res = await fetch('/api/tickets/eliminar', {
    method: 'POST',
    headers: JSON_HEADERS,
    credentials: 'include',
    body: JSON.stringify({ numero, ...payload })
  });
  return handle(res);
}

// --------------------
// LECTURA DE TICKETS DESDE DB
// --------------------

// Lista últimos N tickets
export async function listarTicketsDB(limit = 30) {
  const url = '/api/tickets?limit=' + encodeURIComponent(limit);
  const res = await fetch(url, { credentials: 'include' });
  return handle(res);
}

// Trae un ticket por número
export async function obtenerTicketDB(numero) {
  const res = await fetch('/api/tickets/' + encodeURIComponent(numero), {
    credentials: 'include'
  });
  return handle(res);
}
