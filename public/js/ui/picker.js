// =========================
//   PICKER PARA TU API
// =========================
import { store } from '../core/store.js';
import { buscarProductos } from '../core/api.js';

let pickerData = [];
let pickerRendered = 0;
let pickerIndex = -1;
const CHUNK = 50;
let pickerSelectFirstOnOpen = false;
let pickerSelectLastOnOpenId = null;
let lastPickerQuery = "";
let lastPickerId = null;

const modal = document.getElementById("picker-modal");
const tbody = document.getElementById("picker-tbody");
const searchInput = document.getElementById("picker-search");
const listEl = document.getElementById("picker-list");

// ------------------------------
// ABRIR / CERRAR
// ------------------------------

export function openPicker(preFillQuery = "") {

  modal.classList.remove("hidden");
  try {
    modal.classList.add('show');
    modal.style.display = 'flex';
    modal.style.visibility = 'visible';
    modal.style.zIndex = '1000000';
    const card = modal.querySelector('.modal-content');
    if (card) card.style.zIndex = '1000001';
    const bd = modal.querySelector('.modal-backdrop');
    if (bd) { bd.style.display = 'block'; bd.style.pointerEvents = 'auto'; bd.style.zIndex = '999999'; }
    document.documentElement.classList.add('modal-open');
    // cerrar sugerencias si estaban abiertas
    try { window.POS_hideSuggestions?.(); document.getElementById('sugg-backdrop')?.remove(); } catch { }
  } catch { }

  pickerIndex = -1;
  pickerRendered = 0;
  pickerData = [];
  tbody.innerHTML = "";

  // cerrar con click en backdrop
  modal.querySelector('.modal-backdrop')?.addEventListener('click', closePicker, { once: true });

  const onEsc = (e) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      closePicker();
    }
  };
  document.addEventListener('keydown', onEsc, { once: true });

  loadPicker(preFillQuery);

  setTimeout(() => {
    if (searchInput) {
      searchInput.value = preFillQuery;
      searchInput.focus();
      searchInput.select?.();
    }
  }, 30);
}

export function closePicker() {
  modal.classList.add("hidden");
  try {
    modal.classList.remove('show');
    modal.style.display = 'none';
    const bd = modal.querySelector('.modal-backdrop');
    if (bd) { bd.style.display = 'none'; bd.style.pointerEvents = 'none'; }
    document.documentElement.classList.remove('modal-open');
  } catch { }
  try {
    const mainSearch =
      document.querySelector("#search,#buscar,#product-search,#search-input");
    if (mainSearch) {
      mainSearch.focus();
      mainSearch.select?.();
    }
  } catch { }
}


document.getElementById("picker-close")?.addEventListener("click", closePicker);
document.getElementById("picker-close-2")?.addEventListener("click", closePicker);

// ------------------------------
// CARGAR DESDE API
// ------------------------------

async function loadPicker(q) {
  tbody.innerHTML = `<tr><td colspan="4">Cargando…</td></tr>`;

  try {
    const res = await buscarProductos(q);
    const arr = Array.isArray(res) ? res : [];
    const nq = norm(q);
    let filtered;
    if (!nq || isDigits(q)) {
      filtered = arr;
    } else {
      const starts = [];
      const contains = [];
      for (const it of arr) {
        const nc = norm(it.codigo);
        const nn = norm(it.nombre);
        if (nn.startsWith(nq) || nc.startsWith(nq)) {
          starts.push(it);
        } else if (nn.includes(nq) || nc.includes(nq)) {
          contains.push(it);
        }
      }
      filtered = starts.length ? starts.concat(contains) : arr;
    }
    const qUp = String(q || "").trim().toUpperCase();
    if (qUp === "VIRTUAL") {
      pickerData = [{ id: "VIRTUAL", codigo: "VIRTUAL", nombre: "CARGA VIRTUAL", precio: 0 }];
    } else if (qUp === "DIARIOS") {
      pickerData = [{ id: "DIARIOS", codigo: "DIARIOS", nombre: "DIARIOS", precio: 0 }];
    } else {
      pickerData = filtered;
    }
  } catch {
    pickerData = [];
  }

  let targetIndex = -1;
  if (pickerSelectLastOnOpenId) {
    const targetId = Number(pickerSelectLastOnOpenId || 0);
    if (targetId) {
      const idx = pickerData.findIndex(p => Number(p.id || p.producto_id || 0) === targetId);
      if (idx >= 0) targetIndex = idx;
    }
  }

  pickerRendered = 0;
  tbody.innerHTML = "";

  renderChunk();
  if (pickerData.length) {
    if (targetIndex >= 0) {
      ensureRendered(targetIndex);
      setActiveIndex(targetIndex, true);
    } else if (pickerSelectFirstOnOpen) {
      setActiveIndex(0, true);
    } else {
      pickerIndex = -1;
    }
  } else {
    pickerIndex = -1;
  }

  pickerSelectFirstOnOpen = false;
  pickerSelectLastOnOpenId = null;
}

// ------------------------------
// RENDER POR BLOQUES
// ------------------------------

function renderChunk() {
  const max = pickerRendered + CHUNK;
  const slice = pickerData.slice(pickerRendered, max);

  for (const p of slice) {
    const tr = document.createElement("tr");
    tr.classList.add("row-product");

    tr.dataset.pid = String(p.id ?? '');
    // NO usar data-id para evitar colisión con delegado global de tickets
    tr.dataset.codigo = p.codigo;
    tr.dataset.nombre = p.nombre;
    tr.dataset.precio = p.precio;
    tr.dataset.stock = p.stock;

    tr.innerHTML = `
      <td class="pk-code">${p.codigo}</td>
      <td class="pk-name">${p.nombre}</td>
      <td class="pk-stock">${Number(p.stock ?? 0).toLocaleString("es-AR")}</td>
      <td class="pk-price">$${Number(p.precio).toLocaleString("es-AR")}</td>
    `;

    tr.onclick = () => selectItem(tr);
    tbody.appendChild(tr);
  }

  pickerRendered = max;
}

// ------------------------------
// MEJOR COINCIDENCIA (por nombre/código)
// ------------------------------
function norm(s) {
  return String(s || "")
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}
function isDigits(s) {
  return /^\d+$/.test(String(s || ""));
}
function findBestIndex(q) {
  const nq = norm(q || "");
  if (!nq) return 0;
  // 1) empieza con
  let i = pickerData.findIndex(p => norm(p?.nombre || p?.codigo || "").startsWith(nq));
  if (i >= 0) return i;
  // 2) contiene
  i = pickerData.findIndex(p => norm(p?.nombre || p?.codigo || "").includes(nq));
  return i;
}
function ensureRendered(target) {
  let t = Number(target || 0);
  while (pickerRendered <= t) {
    renderChunk();
    if (pickerRendered >= pickerData.length) break;
  }
}

// ------------------------------
// SELECCIONAR
// ------------------------------
function selectItem(el) {
  closePicker();

  const prod = {
    id: Number(el.dataset.pid || 0),
    codigo: el.dataset.codigo || "",
    nombre: el.dataset.nombre || "",
    precio: Number(el.dataset.precio || 0)
  };

  try {
    const t = window.__devolucionPickerTarget;
    if (t && typeof window.__handleDevolucionPickerSelect === 'function') {
      window.__handleDevolucionPickerSelect(prod, t);
      window.__devolucionPickerTarget = null;
      return;
    }
  } catch { }

  window.POS_lastProduct = prod;
  store.pendingProduct = prod;

  try {
    lastPickerQuery = String(searchInput?.value || "").trim();
  } catch {
    lastPickerQuery = "";
  }
  lastPickerId = prod.id || null;

  const search =
    document.querySelector("#search,#buscar,#product-search,#search-input");
  if (search) {
    search.value = prod.nombre;
    // marcar origen picker
    search.dataset.fromPicker = "1";
    // NO dispares input aquí (esto vuelve a abrir sugerencias)
    // search.dispatchEvent(new Event("input", { bubbles: true }));
  }

  // llevar al selector de cantidad (no agrega aún)
  const qty = document.querySelector("#cantidad,#qty,#cantidad-input");
  const pi = document.getElementById("price-input");
  if (pi) pi.value = prod.precio || "";

  if (qty) {
    qty.value = "1";
    qty.focus();
    qty.select();
  }

  document.dispatchEvent(new CustomEvent("product:selected", { detail: prod }));

  // 🚀 Cerrar sugerencias del buscador
  if (window.POS_hideSuggestions) window.POS_hideSuggestions();
}





// ------------------------------
// SCROLL INFINITO
// ------------------------------

listEl?.addEventListener("scroll", function () {
  if (pickerRendered < pickerData.length) {
    if (this.scrollTop + this.clientHeight >= this.scrollHeight - 40) {
      renderChunk();
    }
  }
});

// ------------------------------
// BUSCAR EN VIVO
// ------------------------------

searchInput.addEventListener("input", () => {
  loadPicker(searchInput.value.trim());
});

// ------------------------------
// NAV CON FLECHAS (Picker)
// ------------------------------

// Siempre usamos SOLO las filas del tbody del picker
function getPickerRows() {
  if (!tbody) return [];
  return Array.from(tbody.querySelectorAll(".row-product"));
}

function setActiveIndex(newIndex, focusRow = false) {
  const rows = getPickerRows();
  if (!rows.length) return;

  // wrap del índice (sube/baja en círculo)
  const len = rows.length;
  pickerIndex = ((newIndex % len) + len) % len;

  // limpiar clases
  rows.forEach(r => r.classList.remove("active", "is-active"));

  const row = rows[pickerIndex];
  if (row) {
    row.classList.add("active", "is-active");
    if (focusRow) {
      if (!row.hasAttribute("tabindex")) {
        row.setAttribute("tabindex", "-1");
      }
      row.focus();
    }
    row.scrollIntoView({ block: "nearest" });
  }
}

// Flechas mientras estás escribiendo en el input del modal
searchInput?.addEventListener("keydown", (e) => {
  if (e.key === 'Escape') {
    e.preventDefault();
    e.stopPropagation();
    closePicker();
    return;
  }

  const rows = getPickerRows();
  if (!rows.length) return;

  if (e.key === "ArrowDown") {
    e.preventDefault();
    setActiveIndex(pickerIndex + 1, true);
  } else if (e.key === "ArrowUp") {
    e.preventDefault();
    // si todavía no hay nada seleccionado, sube al último
    if (pickerIndex === -1) {
      setActiveIndex(rows.length - 1, true);
    } else {
      setActiveIndex(pickerIndex - 1, true);
    }
  } else if (e.key === "Enter") {
    e.preventDefault();
    if (pickerIndex >= 0) {
      const rows2 = getPickerRows();
      if (rows2[pickerIndex]) {
        selectItem(rows2[pickerIndex]);
      }
    }
  }
});

// Por si el foco se va a una fila del picker (con tab o click)
tbody?.addEventListener("keydown", (e) => {
  const rows = getPickerRows();
  if (!rows.length) return;

  if (e.key === "ArrowDown") {
    e.preventDefault();
    setActiveIndex(pickerIndex + 1, true);
  } else if (e.key === "ArrowUp") {
    e.preventDefault();
    if (pickerIndex === -1) {
      setActiveIndex(rows.length - 1, true);
    } else {
      setActiveIndex(pickerIndex - 1, true);
    }
  } else if (e.key === "Enter") {
    e.preventDefault();
    if (pickerIndex >= 0) {
      const rows2 = getPickerRows();
      if (rows2[pickerIndex]) {
        selectItem(rows2[pickerIndex]);
      }
    }
  } else if (e.key === 'Escape') {
    e.preventDefault();
    e.stopPropagation();
    closePicker();
  }
});


// ------------------------------
// PUENTE PARA F2 (keyboard.js)
// ------------------------------

window.openProductPicker = function () {
  const mainSearch =
    document.querySelector("#search,#buscar,#product-search,#search-input");

  const raw = (mainSearch?.value || "").trim();
  let q = raw;
  if (!raw && lastPickerQuery) {
    q = lastPickerQuery;
  }
  pickerSelectFirstOnOpen = true;
  if (!raw && lastPickerId) {
    pickerSelectLastOnOpenId = lastPickerId;
  } else {
    pickerSelectLastOnOpenId = null;
  }
  openPicker(q);
};

document.dispatchEvent(new Event("picker-ready"));
