// /public/js/core/unfreeze.js
export function unfreezeUI() {
  // Ocultar cualquier backdrop u overlay conocido
  document.querySelectorAll(
    '.modal-backdrop, .backdrop, .overlay, .pos-pay-backdrop, .cm-backdrop, .um-backdrop, .ag-backdrop, #cm-wrap'
  ).forEach(el => {
    el.style.display = 'none';
    el.style.pointerEvents = 'none';
  });

  // Rehabilitar controles
  document.querySelectorAll('input, button, select, textarea, a').forEach(el => {
    el.disabled = false;
    el.classList.remove('disabled');
    el.removeAttribute('aria-disabled');
    el.removeAttribute('inert');
    el.style.pointerEvents = '';
  });

  // Body/document listo para interactuar
  document.body.classList.remove('modal-open', 'locked');
  document.body.style.pointerEvents = '';
  document.documentElement.style.pointerEvents = '';
  try {
    document.documentElement.classList.remove('modal-open', 'cierre-open', 'sugg-open');
    const sw = document.querySelector('.search-wrap');
    const sr = document.querySelector('.search-row');
    if (sw) {
      sw.style.zIndex = '';
      sw.style.position = '';
      sw.style.opacity = '';
      sw.style.pointerEvents = '';
      sw.style.display = '';
    }
    if (sr) {
      sr.style.zIndex = '';
      sr.style.position = '';
      sr.style.opacity = '';
      sr.style.pointerEvents = '';
      sr.style.display = '';
    }
  } catch { }

  // Asegurar que los modales existentes estén ocultos (sin destruirlos)
  document.querySelectorAll('.modal').forEach(m => {
    m.classList.remove('show');
    m.classList.add('hidden');
    m.setAttribute('aria-hidden', 'true');
  });

  // Foco al buscador
  const s = document.querySelector('#search,#product-search,#search-input,#buscar');
  if (s) { s.value = ''; s.focus(); s.select?.(); }
}

// Hacer disponible globalmente sin necesidad de import
try { window.unfreezeUI = unfreezeUI; } catch { }
