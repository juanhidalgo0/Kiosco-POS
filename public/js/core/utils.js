// ==========================
// core/utils.js
// Funciones utilitarias globales
// ==========================

// ==== Selectores rápidos ====
export const $ = (s, r = document) => r.querySelector(s);
export const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));

// ==== Formatos ====
export const fmt = (n) =>
  new Intl.NumberFormat('es-AR', { minimumFractionDigits: 0, maximumFractionDigits: 0 })
    .format(Number(n || 0));
export const fmtARS = (n) =>
  new Intl.NumberFormat('es-AR', { style: 'currency', currency: 'ARS', maximumFractionDigits: 0 })
    .format(Number(n || 0));

// ==== Utilidades generales ====
export const debounce = (fn, ms = 220) => {
  let t;
  return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); };
};
// ==== Fecha/hora AR (dd/mm/aaaa hh:mm) ====
export function formatDateTimeAR(dt) {
  const d = (dt instanceof Date) ? dt : new Date(dt);
  if (isNaN(d)) return '—';
  const tz = 'America/Argentina/Buenos_Aires';
  const dd = new Intl.DateTimeFormat('es-AR', { timeZone: tz, day: '2-digit', month: '2-digit', year: 'numeric' }).format(d);
  const hh = new Intl.DateTimeFormat('es-AR', { timeZone: tz, hour: '2-digit', minute: '2-digit', hour12: false }).format(d);
  return `${dd} ${hh}`;
}

export const escapeHtml = (s) =>
  String(s).replace(/[&<>"']/g, m => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  }[m]));

// ==== Toast (mensajes flotantes) ====
export function toast(msg, type = 'success', ms = 3000) {
  let host = $('#toast-host');
  if (!host) {
    host = document.createElement('div');
    host.id = 'toast-host';
    document.body.appendChild(host);
  }

  const card = document.createElement('div');
  card.className = `toast-card ${type}`;
  card.style.setProperty('--duration', `${ms}ms`);

  const iconMap = {
    success: 'fa-check-circle',
    error: 'fa-exclamation-circle',
    warning: 'fa-exclamation-triangle',
    info: 'fa-info-circle'
  };

  card.innerHTML = `
    <i class="fas ${iconMap[type] || 'fa-info-circle'}"></i>
    <span class="toast-msg">${msg}</span>
  `;

  host.appendChild(card);

  // Trigger animation
  setTimeout(() => card.classList.add('show'), 10);

  const kill = () => {
    card.classList.remove('show');
    card.classList.add('hide');
    setTimeout(() => card.remove(), 400);
  };

  const tid = setTimeout(kill, ms);
  card.onclick = () => { clearTimeout(tid); kill(); };
}

// ==== Tema (oscuro / claro) ====
export function applyTheme() {
  const stored = localStorage.getItem('theme');
  const preferred = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  const theme = stored || preferred || 'dark';
  document.documentElement.dataset.theme = theme;
}

export function toggleTheme() {
  const cur = localStorage.getItem('theme') || 'dark';
  const next = cur === 'dark' ? 'light' : 'dark';
  localStorage.setItem('theme', next);
  applyTheme();
}

// Inicializar tema y botón del header (todas las páginas)
document.addEventListener('DOMContentLoaded', () => {
  applyTheme();
  const btn = document.getElementById('theme-toggle');
  if (!btn) return;
  const isStats = !!document.body && document.body.classList.contains('stats-page');
  const setState = () => {
    const t = document.documentElement.dataset.theme || 'dark';
    btn.setAttribute('aria-pressed', String(t === 'light'));
    btn.setAttribute('aria-label', t === 'light' ? 'Tema claro' : 'Tema oscuro');
    btn.title = t === 'light' ? 'Tema claro' : 'Tema oscuro';
  };
  setState();
  btn.addEventListener('click', () => {
    toggleTheme();
    setState();
    // Dispatch custom event so other scripts (like stats.js or admin.js) can refresh without reload
    document.dispatchEvent(new CustomEvent('themeChanged', {
      detail: { theme: document.documentElement.dataset.theme }
    }));
  });
});

// ==== Fecha y hora formato legible ====
export const nowStamp = () => {
  const d = new Date();
  const p = n => String(n).padStart(2, '0');
  return `${p(d.getDate())}/${p(d.getMonth() + 1)}/${p(d.getFullYear())} ${p(d.getHours())}:${p(d.getMinutes())}`;
};

