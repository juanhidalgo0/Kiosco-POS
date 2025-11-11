// /public/js/core/modal.js
export function openModal(id) {
  const m = document.getElementById(id);
  if (!m) return;
  m.classList.remove('hidden');   // nueva convención
  m.classList.add('show');        // compat: por si hay estilos viejos
}

export function closeModal(id) {
  const m = document.getElementById(id);
  if (!m) return;
  m.classList.add('hidden');      // nueva convención
  m.classList.remove('show');     // compat: limpiar vestigios
}

// Delegación opcional para botones [data-open] / [data-close]
document.addEventListener('click', (e) => {
  const openBtn  = e.target.closest?.('[data-open]');
  const closeBtn = e.target.closest?.('[data-close]');
  if (openBtn)  { e.preventDefault(); openModal(openBtn.getAttribute('data-open')); }
  if (closeBtn) { e.preventDefault(); closeModal(closeBtn.getAttribute('data-close')); }
});

// Cerrar al clickear el backdrop
document.addEventListener('click', (e) => {
  const el = e.target;
  if (!el?.classList?.contains('modal-backdrop')) return;
  const modal = el.closest('.modal');
  if (modal?.id) closeModal(modal.id);
});

// Esc para cerrar el modal visible
document.addEventListener('keydown', (e) => {
  if (e.key !== 'Escape') return;
  const open = document.querySelector('.modal:not(.hidden)');
  if (open?.id) closeModal(open.id);
});

// Exponer globales por si las usás desde otros módulos no-ES
window.openModal  = openModal;
window.closeModal = closeModal;
