// ==========================
// core/utils.js
// Funciones utilitarias globales
// ==========================

// ==== Selectores rápidos ====
export const $  = (s, r=document) => r.querySelector(s);
export const $$ = (s, r=document) => Array.from(r.querySelectorAll(s));

// ==== Formatos ====
export const fmt = (n) => '$ ' + Number(n || 0).toFixed(2);
export const fmtARS = (n) =>
  new Intl.NumberFormat('es-AR', { style:'currency', currency:'ARS', maximumFractionDigits:0 })
    .format(Number(n || 0));

// ==== Utilidades generales ====
export const debounce = (fn, ms=220) => { 
  let t; 
  return (...a)=>{ clearTimeout(t); t=setTimeout(()=>fn(...a), ms); }; 
};

export const escapeHtml = (s) =>
  String(s).replace(/[&<>"']/g, m => ({
    '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'
  }[m]));

// ==== Toast (mensajes flotantes) ====
export function toast(msg, ms=2000){
  let host = $('#toast-host');
  if (!host){
    host = document.createElement('div');
    host.id = 'toast-host';
    Object.assign(host.style, {
      position:'fixed', right:'20px', bottom:'20px',
      display:'grid', gap:'8px', zIndex:9999
    });
    document.body.appendChild(host);
  }
  const card = document.createElement('div');
  card.textContent = msg;
  Object.assign(card.style, {
    background:'#222', color:'#fff',
    padding:'10px 14px', borderRadius:'10px',
    boxShadow:'0 6px 24px rgba(0,0,0,.3)'
  });
  host.appendChild(card);
  setTimeout(()=> card.remove(), ms);
}

// ==== Tema (oscuro / claro) ====
export function applyTheme(){
  const theme = localStorage.getItem('theme') || 'dark';
  document.documentElement.dataset.theme = theme;
}

export function toggleTheme(){
  const cur = localStorage.getItem('theme') || 'dark';
  const next = cur === 'dark' ? 'light' : 'dark';
  localStorage.setItem('theme', next);
  applyTheme();
}

// ==== Fecha y hora formato legible ====
export const nowStamp = ()=>{
  const d = new Date();
  const p = n => String(n).padStart(2,'0');
  return `${p(d.getDate())}/${p(d.getMonth()+1)}/${d.getFullYear()} ${p(d.getHours())}:${p(d.getMinutes())}`;
};
