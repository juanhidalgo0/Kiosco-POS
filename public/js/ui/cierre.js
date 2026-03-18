// ==========================
// ui/cierre.js — Panel de cierre de caja (turno)
document.addEventListener('turno:cierre:open', () => {
  if (typeof window.openCierrePanel === 'function') window.openCierrePanel();
});

// ==========================
import { abrirTurno, cerrarTurno } from '../core/api.js';


async function apiGet(url) {
  const r = await fetch(url, { credentials: 'include' });
  if (!r.ok) throw new Error(await r.text());
  return r.json();
}

function setText(root, sel, txt) {
  const el = root.querySelector(sel);
  if (el) el.textContent = String(txt ?? '—');
}

function ccClientsRead() { try { return JSON.parse(localStorage.getItem('pos_cc_clientes') || '[]') || []; } catch { return []; } }
function ccPaymentsRead(cid) { try { return JSON.parse(localStorage.getItem('pos_cc_pagos_' + String(cid)) || '[]') || []; } catch { return []; } }
function sumLocalCCPayments() {
  const cs = ccClientsRead();
  let efe = 0, deb = 0, qr = 0, tot = 0;
  for (const c of cs) {
    const arr = ccPaymentsRead(c.id);
    for (const p of arr) {
      const v = Number(p.monto || 0);
      const m = String(p.medio || '').toUpperCase();
      tot += v;
      if (m.includes('EFECT')) efe += v;
      else if (m.includes('DEB') || m.includes('TARJ') || m.includes('CLOVER')) deb += v;
      else if (m.includes('QR') || m.includes('MP') || m.includes('MERCADO')) qr += v;
    }
  }
  return { efectivo: efe, debito: deb, qr, total: tot };
}



function setRowMoney(modal, ids, cant, suma) {
  // Acepta array o string único
  const targets = Array.isArray(ids) ? ids : [ids];

  let el = null;
  // Busca el elemento por id, primero en todo el documento, luego dentro del modal
  for (const id of targets) {
    el = document.getElementById(id) || modal.querySelector(`#${id}`);
    if (el) break;
  }

  // Si no se encuentra, salir
  if (!el) return;

  // Si el elemento tiene un span interno, se escribe ahí (caso .val o .money)
  const span = el.querySelector('.val, .valor, .money, span');
  const destino = span || el;

  // Escribir formato moneda argentino
  const monto = Number(suma || 0);
  destino.textContent = monto.toLocaleString('es-AR', {
    style: 'currency',
    currency: 'ARS'
  });

  // Log opcional para depurar
  console.log(`[setRowMoney] ${targets[0]} => ${destino.textContent}`);
}




async function refreshCierrePanel(modal) {
  const nowLocalAR = (window.nowLocalAR) || (() => {
    return () => new Intl.DateTimeFormat('es-AR', {
      timeZone: 'America/Argentina/Buenos_Aires',
      year: 'numeric', month: '2-digit', day: '2-digit',
      hour: '2-digit', minute: '2-digit',
      hour12: false
    }).format(new Date()).replace(',', '');
  })();

  const detalle = await apiGet('/api/turnos/ingresos/detalle').catch(() => null);
  const tDetalle = detalle?.turno || {};
  const abiertoSrv = !!(tDetalle && tDetalle.fin_local == null && tDetalle.fin_utc == null);
  const abierto = abiertoSrv;
  const tStatus = window.turnoState || {};

  const inicioLocal = abierto
    ? (tStatus.inicio_local || '—')
    : (tDetalle.inicio_local || '—');

  setText(document, '#up-inicio', inicioLocal);
  setText(document, '#cm-inicio', inicioLocal);

  if (!window.__cierrePanelOpenedAtLocal) {
    window.__cierrePanelOpenedAtLocal = nowLocalAR();
  }
  const cierreAhora = window.__cierrePanelOpenedAtLocal;

  setText(document, '#up-cierre', cierreAhora);
  setText(document, '#cm-cierre', cierreAhora);

  const tiempoHM = abierto
    ? (tStatus.transcurrido || tStatus.transcurrido_hm || '—')
    : (tDetalle.transcurrido_hm || '—');

  setText(document, '#up-tiempo', tiempoHM);
  setText(document, '#cm-tiempo', tiempoHM);

  // === Totales por medio: mostrar valores reales en los campos cm-* ===
  const m = detalle?.medios || {};
  const fmt = n => Number(n || 0).toLocaleString('es-AR', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 0
  });

  // 🔁 Esperar hasta que la card exista (máx. 5 segundos)
  let intentos = 0;
  while (
    (!document.getElementById('cm-efectivo') ||
      !document.getElementById('cm-debito') ||
      !document.getElementById('cm-qr') ||
      !document.getElementById('cm-total')) &&
    intentos < 50
  ) {
    await new Promise(r => setTimeout(r, 100));
    intentos++;
  }

  const elEfe = document.getElementById('cm-efectivo');
  const elDeb = document.getElementById('cm-debito');
  const elQR = document.getElementById('cm-qr');
  const elVir = document.getElementById('cm-virtual');
  const elDia = document.getElementById('cm-diarios');
  const elProv = document.getElementById('cm-proveedores');
  const elTot = document.getElementById('cm-total');

  console.log('[Cierre] Elementos encontrados:', { elEfe, elDeb, elQR, elTot });
  console.log('[Cierre] Datos recibidos:', detalle);

  const detalleTotal = Number(detalle?.total || 0) || 0;
  if (!abierto) {
    if (elEfe) elEfe.textContent = fmt(0);
    if (elDeb) elDeb.textContent = fmt(0);
    if (elQR) elQR.textContent = fmt(0);
    if (elVir) elVir.textContent = fmt(0);
    if (elDia) elDia.textContent = fmt(0);
    if (elProv) elProv.textContent = fmt(0);
    if (elTot) elTot.textContent = fmt(0);
  } else {
    if (elEfe) elEfe.textContent = fmt(m.efectivo?.suma || 0);
    if (elDeb) elDeb.textContent = fmt(m.debito?.suma || 0);
    if (elQR) elQR.textContent = fmt(m.qr?.suma || 0);
  }
  if (elVir) {
    if (Number(m.virtual?.suma || 0) > 0) {
      const total = Number(m.virtual.suma || 0);
      const base = Number(m.virtual.base || 0);
      const rec = Number(m.virtual.recargo || 0);
      if (base > 0 || rec > 0) elVir.textContent = `${fmt(total)} (${fmt(base)} + ${fmt(rec)})`;
      else elVir.textContent = fmt(total);
    } else {
      try {
        const turnoId = Number((detalle?.turno?.id) || 0);
        let tickets = null;
        try {
          const d2 = await apiGet(`/api/tickets?limit=${encodeURIComponent(2000)}`);
          const arr2 = Array.isArray(d2) ? d2 : (Array.isArray(d2?.tickets) ? d2.tickets : []);
          tickets = arr2.filter(t => Number(t?.turno_id || 0) === turnoId);
        } catch { }
        const pct = (window.getVirtualSurchargePct?.() ?? 10);
        const rate = Number(pct || 0) / 100;
        let baseSum = 0, recSum = 0;
        if (Array.isArray(tickets)) {
          for (const tk of tickets) {
            const items = Array.isArray(tk?.items) ? tk.items : [];
            for (const it of items) {
              const code = String(it?.codigo || it?.producto_codigo || '').toUpperCase();
              const isVar = (code === 'VIRTUAL' || Number(it?.virtual_base || 0) > 0);
              if (!isVar) continue;
              const qty = Number(it?.qty || it?.cantidad || 1);
              const unitFinal = Number(it?.precio || it?.precio_unitario || 0);
              if (Number(it?.virtual_base)) {
                baseSum += Number(it.virtual_base) * qty;
                recSum += Number(it.virtual_surcharge || 0) * qty;
              } else {
                const unitBase = Math.round(unitFinal / (1 + rate));
                const unitRec = unitFinal - unitBase;
                baseSum += unitBase * qty;
                recSum += unitRec * qty;
              }
            }
          }
          if ((baseSum + recSum) === 0) {
            const nums = tickets.map(t => Number(t?.numero || t?.ticket_num || t?.id || 0)).filter(n => n > 0);
            for (const n of nums) {
              try {
                const d = await apiGet('/api/tickets/' + encodeURIComponent(n));
                const items = Array.isArray(d?.items) ? d.items : [];
                for (const it of items) {
                  const code = String(it?.codigo || it?.producto_codigo || '').toUpperCase();
                  const isVar = (code === 'VIRTUAL' || Number(it?.virtual_base || 0) > 0);
                  if (!isVar) continue;
                  const qty = Number(it?.qty || it?.cantidad || 1);
                  const unitFinal = Number(it?.precio || it?.precio_unitario || 0);
                  if (Number(it?.virtual_base)) {
                    baseSum += Number(it.virtual_base) * qty;
                    recSum += Number(it.virtual_surcharge || 0) * qty;
                  } else {
                    const unitBase = Math.round(unitFinal / (1 + rate));
                    const unitRec = unitFinal - unitBase;
                    baseSum += unitBase * qty;
                    recSum += unitRec * qty;
                  }
                }
              } catch { }
            }
          }
        }
        const totalVirtual = Number(baseSum + recSum);
        if (totalVirtual > 0) {
          elVir.textContent = `${fmt(totalVirtual)} (${fmt(baseSum)} + ${fmt(recSum)})`;
        } else {
          const vb = Number(window.__virtualBaseTotal || 0);
          const vr = Number(window.__virtualRecargoTotal || 0);
          const tot = vb + vr;
          if (tot > 0) elVir.textContent = `${fmt(tot)} (${fmt(vb)} + ${fmt(vr)})`;
          else elVir.textContent = fmt(0);
        }
      } catch {
        const vb = Number(window.__virtualBaseTotal || 0);
        const vr = Number(window.__virtualRecargoTotal || 0);
        elVir.textContent = fmt(vb + vr);
      }

      if (elDia) {
        try {
          const dsum = Number(m.diarios?.suma || 0);
          if (dsum > 0) {
            elDia.textContent = fmt(dsum);
          } else {
            const turnoId = Number((detalle?.turno?.id) || 0);
            let tickets = null;
            try {
              const d2 = await apiGet(`/api/tickets?limit=${encodeURIComponent(2000)}`);
              const arr2 = Array.isArray(d2) ? d2 : (Array.isArray(d2?.tickets) ? d2.tickets : []);
              tickets = arr2.filter(t => Number(t?.turno_id || 0) === turnoId);
            } catch { }
            let tot = 0;
            if (Array.isArray(tickets)) {
              for (const tk of tickets) {
                const items = Array.isArray(tk?.items) ? tk.items : [];
                for (const it of items) {
                  const code = String(it?.codigo || it?.producto_codigo || '').toUpperCase();
                  if (code !== 'DIARIOS') continue;
                  const qty = Number(it?.qty || it?.cantidad || 1);
                  const unitFinal = Number(it?.precio || it?.precio_unitario || 0);
                  tot += unitFinal * qty;
                }
              }
            }
            elDia.textContent = fmt(tot);
          }
        } catch { elDia.textContent = fmt(0); }
      }
    }
  }

  let provTotal = 0;
  try {
    const cp = await apiGet('/api/caja/proveedores');
    if (cp && cp.ok) provTotal = Number(cp.total || 0);
  } catch { }
  if (elProv) elProv.textContent = fmt(provTotal);

  if (elTot) elTot.textContent = fmt(detalleTotal);

  // Reflejar también en panel usuario — si el turno está cerrado, mostrar '-'
  if (!abierto) {
    setText(document, '#up-total', '—');
  } else {
    setText(document, '#up-total', detalle?.total != null ? fmt(detalle.total) : '—');
  }
  setText(document, '#up-usuario', (window.APP_USER?.full_name || window.APP_USER?.username || '—'));
}




async function openModal(modal) {
  document.querySelectorAll('.modal-backdrop').forEach(e => e.style.display = 'none');
  try {
    document.querySelectorAll('.um-backdrop, #user-mini-panel').forEach(el => {
      el.style.display = 'none';
    });
  } catch { }

  try { document.documentElement.classList.add('modal-open'); document.documentElement.classList.add('cierre-open'); } catch { }
  try { document.body.setAttribute('inert', ''); } catch { }
  try { window.POS_hideSuggestions?.(); document.documentElement.classList.remove('sugg-open'); document.getElementById('sugg-backdrop')?.remove?.(); } catch { }
  try {
    const sw = document.querySelector('.search-wrap');
    const sr = document.querySelector('.search-row');
    if (sw) { sw.style.zIndex = '0'; sw.style.position = 'static'; sw.style.opacity = '.35'; sw.style.pointerEvents = 'none'; }
    if (sr) { sr.style.zIndex = '0'; sr.style.position = 'static'; sr.style.opacity = '.35'; sr.style.pointerEvents = 'none'; }
  } catch { }

  modal.classList.remove('hidden');
  modal.setAttribute('aria-hidden', 'false');
  try {
    modal.style.display = 'flex';
    modal.style.visibility = 'visible';
    modal.style.opacity = '1';
    modal.style.zIndex = '2147483647';
    const card = modal.querySelector('.modal-card');
    if (card) card.style.zIndex = '2147483647';

    // Backdrop local
    const bd = modal.querySelector('.modal-backdrop');
    if (bd) {
      bd.style.display = 'block';
      bd.style.pointerEvents = 'auto';
      if (!bd.dataset.cierreBound) {
        bd.dataset.cierreBound = '1';
        bd.onclick = () => closeModal(modal);
      }
    }
  } catch { }

  // Campo de fin (por si tu HTML no lo trae)
  if (!modal.querySelector('#cm-cierre') && !modal.querySelector('#up-cierre')) {
    const body = modal.querySelector('.modal-body');
    const div = document.createElement('div');
    div.className = 'stat';
    div.innerHTML = `<b>Fin de turno:</b> <span id="cm-cierre">—</span>`;
    if (body) body.appendChild(div);
  }

  // Cerrar por ESC
  if (!modal.dataset.escBound) {
    modal.dataset.escBound = '1';
    modal._escHandler = (ev) => {
      if (ev.key === 'Escape') {
        ev.preventDefault();
        closeModal(modal);
      }
    };
    document.addEventListener('keydown', modal._escHandler, { capture: true });
  }

  // Esperar a que existan los elementos cm-*
  let tries = 0;
  while ((!modal.querySelector('#cm-efectivo') ||
    !modal.querySelector('#cm-debito') ||
    !modal.querySelector('#cm-qr')) && tries < 30) {
    await new Promise(r => setTimeout(r, 100));
    tries++;
  }

  await refreshCierrePanel(modal);
  const btnConfirm = modal.querySelector('#cm-confirm');
  if (btnConfirm) {
    btnConfirm.onclick = async () => {
      // Verificar sesión activa
      const activeUser = window.APP_USER || (window.guard && window.guard.user);
      if (!activeUser) {
        if (typeof window.sessionRequiredPrompt === 'function') {
          const ok = await window.sessionRequiredPrompt();
          if (!ok) return;
        } else {
          alert('No hay una sesión activa. Inicie sesión para realizar el cierre.');
          return;
        }
      }

      const ok = (typeof window.confirmModal === 'function')
        ? await window.confirmModal('¿Confirmar cierre del turno?')
        : true;
      if (!ok) return;
      try {
        await cerrarTurno();
        document.dispatchEvent(new CustomEvent('turno:cerrado'));
        closeModal(modal);
      } catch (e) {
        alert('No se pudo cerrar el turno');
      }
    };
  }
  const btnReprint = modal.querySelector('#cm-reprint-arqueo');
  if (btnReprint) {
    btnReprint.onclick = (e) => {
      e.preventDefault();
      try {
        if (typeof window.openLastArqueoFromUserPanel === 'function') {
          window.openLastArqueoFromUserPanel();
        }
      } catch (_) { }
    };
  }
}

window.confirmModal = function (mensaje) {

  return new Promise(resolve => {
    const modal = document.createElement('div');
    modal.className = 'confirm-overlay';
    modal.innerHTML = `
      <div class="confirm-box">
        <div class="confirm-msg">${mensaje}</div>
        <div class="confirm-buttons">
          <button class="confirm-ok">Sí</button>
          <button class="confirm-cancel">No</button>
        </div>
      </div>
    `;

    modal.querySelector('.confirm-ok').onclick = () => {
      cleanup();
      resolve(true);
    };

    modal.querySelector('.confirm-cancel').onclick = () => {
      cleanup();
      resolve(false);
    };

    const escHandler = (e) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        cleanup();
        resolve(false);
      }
    };
    document.addEventListener('keydown', escHandler, { capture: true });

    function cleanup() {
      modal.remove();
      document.removeEventListener('keydown', escHandler, { capture: true });
    }

    document.body.appendChild(modal);
  });
}

function closeModal(modal) {
  modal.classList.add('hidden');
  modal.setAttribute('aria-hidden', 'true');
  // reset para la próxima apertura
  window.__cierrePanelOpenedAtLocal = null;
  try { window.unfreezeUI?.(); } catch { }
  try { document.documentElement.classList.remove('modal-open'); document.documentElement.classList.remove('cierre-open'); } catch { }
  try { document.body.removeAttribute('inert'); } catch { }
  try {
    const sw = document.querySelector('.search-wrap');
    const sr = document.querySelector('.search-row');
    if (sw) { sw.style.zIndex = ''; sw.style.position = ''; sw.style.opacity = ''; sw.style.pointerEvents = ''; }
    if (sr) { sr.style.zIndex = ''; sr.style.position = ''; sr.style.opacity = ''; sr.style.pointerEvents = ''; }

    const bd = modal.querySelector('.modal-backdrop');
    if (bd) { bd.style.display = 'none'; bd.style.pointerEvents = 'none'; }
  } catch { }

  try {
    if (modal._escHandler) {
      document.removeEventListener('keydown', modal._escHandler, { capture: true });
      modal._escHandler = null;
    }
    modal.dataset.escBound = '';
  } catch { }
}

export function initCierreCaja({ openBtn } = {}) {
  const modal = document.getElementById('cierre-modal');

  if (!modal) return;

  const btnAbrir = document.getElementById('btn-abrir-turno');
  const btnCerrar = document.getElementById('btn-cerrar-turno');

  // Solo el botón que abre el panel abre el modal (evita dobles refresh)
  if (openBtn) openBtn.addEventListener('click', () => openModal(document.getElementById('cierre-modal')));

  // Cerrar modal (X o fondo oscuro)
  modal.querySelectorAll('[data-close="cierre-modal"], .modal-backdrop')
    .forEach(el => {
      el.addEventListener('click', (ev) => {
        ev.preventDefault();
        ev.stopPropagation();
        closeModal(modal);
      });
    });



  // Acciones reales
  btnAbrir?.addEventListener('click', async (e) => {
    e.preventDefault();
    e.stopPropagation();
    try {
      try {
        const r = await fetch('/api/caja/status', { credentials: 'include' });
        if (!r.ok) throw new Error('HTTP_' + r.status);
        const st = await r.json().catch(() => null);
        const cajaAbierta = !!(st && st.abierta && st.caja && st.caja.abierta && !st.caja.fin_at);
        if (!cajaAbierta) {
          alert('No se puede abrir un turno con la caja cerrada');
          return;
        }
      } catch {
        alert('No se pudo verificar el estado de la caja');
        return;
      }
      await abrirTurno();
      await refreshCierrePanel(modal);
      document.dispatchEvent(new CustomEvent('turno:abierto'));
    } catch (err) {
      console.error('abrirTurno', err);
      alert('No se pudo abrir el turno');
    }
  });

  btnCerrar?.addEventListener('click', async (e) => {
    e.preventDefault();
    e.stopPropagation();

    // Abrir el panel como corresponde
    await openModal(modal);
  });





}
// Debe existir el modal de cierre con id="user-panel"
window.openCierrePanel = () => {

  window.__cierrePanelOpenedAtLocal = null;

  const modal = document.getElementById('cierre-modal');
  if (!modal) return;

  openModal(modal);

  // 2) fijar “Cierre (ahora)” EXACTO de apertura (zona AR), si aún no está
  const _nowAR = (window.nowLocalAR) ? window.nowLocalAR : (() =>
    new Intl.DateTimeFormat('es-AR', {
      timeZone: 'America/Argentina/Buenos_Aires',
      year: 'numeric', month: '2-digit', day: '2-digit',
      hour: '2-digit', minute: '2-digit', hour12: false
    }).format(new Date()).replace(',', '')
  );

  if (!window.__cierrePanelOpenedAtLocal) {
    window.__cierrePanelOpenedAtLocal = _nowAR();
  }
  const cierreAhora = window.__cierrePanelOpenedAtLocal;

  const elUpCierre = modal.querySelector('#up-cierre');
  const elCmCierre = modal.querySelector('#cm-cierre');
  if (elUpCierre) elUpCierre.textContent = cierreAhora;
  if (elCmCierre) elCmCierre.textContent = cierreAhora;

  // 3) ahora sí, refrescar resto de datos
  try {
    if (typeof refreshCierrePanel === 'function') {
      refreshCierrePanel(modal);
    }
  } catch (e) { console.warn(e); }


};
