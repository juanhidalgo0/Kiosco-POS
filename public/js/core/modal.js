// /public/js/ui/modal.js
// ModalManager: un solo backdrop, sin listeners pegados, cierra limpiando el DOM.

const ModalManager = (() => {
  let escHandler = null;

  function bindEscOnce(closeFn) {
    unbindEsc();
    escHandler = (e) => { if (e.key === 'Escape') { e.preventDefault(); closeFn(); } };
    window.addEventListener('keydown', escHandler, true);
  }

  function unbindEsc() {
    if (escHandler) {
      window.removeEventListener('keydown', escHandler, true);
      escHandler = null;
    }
  }

  function open(modalId) {
    // Cerrar otros modales visibles
    document.querySelectorAll('.modal.is-open').forEach(m => close(m.id));

    const modal = document.getElementById(modalId);
    if (!modal) return;

    // Marca visible
    modal.classList.add('is-open');
    modal.classList.remove('hidden');
    modal.style.display = 'flex';
    modal.style.zIndex = '2147483647';
    modal.setAttribute('aria-hidden', 'false');

    // Backdrop local
    const backdrop = modal.querySelector('.modal-backdrop');
    if (backdrop) {
      backdrop.style.display = 'block';
      backdrop.style.pointerEvents = 'auto';
      backdrop.onclick = (e) => {
        e.stopPropagation();
        close(modalId);
      };
    }

    // Cerrar al clickear fuera de la card (en el contenedor modal mismo si es flex)
    modal.onclick = (e) => {
      if (e.target === modal) close(modalId);
    };

    // ESC cierra
    bindEscOnce(() => close(modalId));
  }

  function close(modalId) {
    const modal = typeof modalId === 'string' ? document.getElementById(modalId) : modalId;
    if (!modal) return;

    modal.classList.remove('is-open');
    modal.classList.add('hidden');
    modal.style.display = 'none';
    modal.setAttribute('aria-hidden', 'true');

    const backdrop = modal.querySelector('.modal-backdrop');
    if (backdrop) {
      backdrop.style.display = 'none';
      backdrop.style.pointerEvents = 'none';
    }

    // Reset scroll if needed
    try { document.body.classList.remove('modal-open'); } catch { }

    unbindEsc();
  }

  function closeAll() {
    document.querySelectorAll('.modal.is-open').forEach(m => {
      close(m.id);
    });
  }

  return { open, close, closeAll };
})();

window.ModalManager = ModalManager;
export default ModalManager;
