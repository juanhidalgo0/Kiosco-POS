// ==========================
// ui/cierre.js
// Cierre de caja: muestra totales y cierra el turno
// ==========================

import { fmtARS, toast } from '../core/utils.js';
import { turnoIngresosDetalle, cerrarTurno } from '../core/api.js';

// Inicializa el botón de cierre y genera el modal
export function initCierreCaja({ openBtn }) {
  openBtn?.addEventListener('click', async () => {
    const modal = buildModal();
    await cargarTotales(modal);
  });
}

// === Cargar totales desde el backend ===
async function cargarTotales(modal) {
  try {
    const d = await turnoIngresosDetalle();
    const set = (id, val) => {
      const el = modal.querySelector(id);
      if (el) el.textContent = fmtARS(val);
    };

    set('#cm-efectivo', d.efectivo || 0);
    set('#cm-debito', d.debito || 0);
    set('#cm-qr', d.qr || 0);
    if (Number(d.otros || 0) > 0) {
      modal.querySelector('#cm-otros-row').style.display = '';
      set('#cm-otros', d.otros);
    }
    const total = Number(d.total ?? (d.efectivo || 0) + (d.debito || 0) + (d.qr || 0) + (d.otros || 0));
    set('#cm-total', total);
  } catch (e) {
    console.error('Error al cargar totales', e);
    toast('Error al cargar los totales del turno');
  }
}

// === Generar el modal de cierre ===
function buildModal() {
  const html = `
  <div class="cm-backdrop" id="cm-wrap">
    <div class="cm-card" role="dialog" aria-modal="true" aria-label="Cierre de caja">
      <div class="cm-hd">
        <div class="cm-title">Cierre de caja</div>
        <button id="cm-close" class="cm-btn">✕</button>
      </div>
      <div class="cm-bd">
        <table class="cm-table">
          <tbody>
            <tr><td>Ventas en efectivo</td><td id="cm-efectivo">$ 0</td></tr>
            <tr><td>Ventas en débito</td><td id="cm-debito">$ 0</td></tr>
            <tr><td>Ventas en QR</td><td id="cm-qr">$ 0</td></tr>
            <tr id="cm-otros-row" style="display:none;"><td>Otros</td><td id="cm-otros">$ 0</td></tr>
            <tr><td class="cm-total">TOTAL</td><td class="cm-total" id="cm-total">$ 0</td></tr>
          </tbody>
        </table>
      </div>
      <div class="cm-ft">
        <button id="cm-cancel" class="cm-btn">Cancelar</button>
        <button id="cm-confirm" class="cm-btn danger">CONFIRMAR CIERRE DE CAJA</button>
      </div>
    </div>
  </div>`;

  const wrap = document.createElement('div');
  wrap.innerHTML = html;
  const modal = wrap.firstElementChild;
  document.body.appendChild(modal);

  const close = () => modal.remove();
  modal.addEventListener('click', (e) => {
    if (e.target.id === 'cm-wrap') close();
  });
  modal.querySelector('#cm-close').addEventListener('click', close);
  modal.querySelector('#cm-cancel').addEventListener('click', close);

  // === Confirmar cierre real ===
  modal.querySelector('#cm-confirm').addEventListener('click', async () => {
    const ok = confirm('¿Confirmar cierre de caja y cerrar turno?');
    if (!ok) return;

    try {
      await cerrarTurno();
      toast('Turno cerrado correctamente');
      close();
      // Refrescar totales del footer
      document.dispatchEvent(new CustomEvent('turno:cerrado'));
    } catch (e) {
      console.error(e);
      toast('Error al cerrar turno');
    }
  });

  return modal;
}
