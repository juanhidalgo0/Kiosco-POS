// ==========================
// ui/keyboard.js
// Atajos de teclado globales
// ==========================

export function initKeyboard({ focusSearch, focusTicketNo, openPay, openCierre }) {

  document.addEventListener('keydown', (e) => {

    // F2 → buscar producto
    if (e.key === 'F2') {
      e.preventDefault();
      focusSearch?.();
    }

    // F5 → forzar render o refrescar total
    if (e.key === 'F5') {
      e.preventDefault();
      location.reload();
    }

    // F6 → ir al número de ticket
    if (e.key === 'F6') {
      e.preventDefault();
      focusTicketNo?.();
    }

    // F10 → abrir modal de pago
    if (e.key === 'F10') {
      e.preventDefault();
      openPay?.();
    }

    // F12 → abrir cierre de caja
    if (e.key === 'F12') {
      e.preventDefault();
      openCierre?.();
    }

  });
}
