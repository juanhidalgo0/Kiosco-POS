// ==========================
// ui/footer.js
// Ticker del total de turno en el footer
// ==========================

import { fmt } from '../core/utils.js';
import { turnoIngresosTotal } from '../core/api.js';

// Inicializa el ticker (actualiza cada 2 segundos)
export function initFooterTicker({ el }) {
  async function tick() {
    try {
      const d = await turnoIngresosTotal();
      el.textContent = fmt(Number(d?.total || 0));
    } catch (e) {
      console.error('Error actualizando total de turno', e);
    }
  }

  // Actualización inicial + intervalo
  tick();
  const interval = setInterval(tick, 15000);

  // Detener ticker al cerrar turno
  document.addEventListener('turno:cerrado', () => {
    clearInterval(interval);
    tick(); // una última actualización
  });
}
