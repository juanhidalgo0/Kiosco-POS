// users.js — v5 (diagnóstico detallado + login modal + CRUD username/password)
// Endpoints esperados:
//  GET  /api/auth/me
//  POST /api/auth/login
//  GET  /api/admin/users
//  POST /api/admin/users
//  PUT  /api/admin/users/:id

console.log('users.js v5');

const $ = (s) => document.querySelector(s);
const $$ = (s) => Array.from(document.querySelectorAll(s));

/* ============ Helpers HTTP con diagnóstico ============ */
async function httpRaw(url, opts = {}) {
  const r = await fetch(url, { credentials: 'include', ...opts });
  const text = await r.text().catch(() => '');
  return { ok: r.ok, status: r.status, text, json: () => { try { return JSON.parse(text); } catch { return {}; } } };
}
async function apiJSON(url, opts = {}) {
  const r = await httpRaw(url, { headers: { 'Content-Type': 'application/json' }, ...opts });
  if (!r.ok) {
    const err = new Error(r.text || `HTTP_${r.status}`);
    err.status = r.status; err.body = r.text;
    throw err;
  }
  return r.json();
}

/* ============ Sesión: asegurar login ============ */
async function ensureSession() {
  try {
    if (window.APP_USER) { return window.APP_USER; }
  } catch { }
  try {
    const me = await apiJSON('/api/auth/me');
    if (me?.user) return me.user;
  } catch { }
  try { await apiJSON('/api/auth/admin-gate', { method: 'POST', credentials: 'include', body: JSON.stringify({ pass: (window.ADMIN_GATE_PASS || '') }) }); } catch { }
  let me2 = await apiJSON('/api/auth/me').catch(() => null);
  if (me2?.user) return me2.user;

  await loginModal();
  const me3 = await apiJSON('/api/auth/me').catch(() => null);
  return me3?.user || null;
}

function loginModal() {
  return new Promise((resolve) => {
    const wrap = document.createElement('div');
    wrap.className = 'modal';
    wrap.innerHTML = `
      <style>
        .modal{position:fixed;inset:0;display:flex;align-items:center;justify-content:center;z-index:99999}
        .modal-backdrop{position:absolute;inset:0;background:rgba(0,0,0,.55)}
        .modal-card{position:relative;width:min(420px,92vw);background:#151a22;color:#e8eef7;border:1px solid rgba(255,255,255,.12);border-radius:16px;overflow:hidden;box-shadow:0 24px 80px rgba(0,0,0,.45)}
        .modal-card header{padding:14px 16px;border-bottom:1px solid rgba(255,255,255,.12);font-weight:800}
        .modal-card section{padding:16px;display:grid;gap:10px}
        .modal-card footer{padding:12px 16px;border-top:1px solid rgba(255,255,255,.12);display:flex;gap:10px;justify-content:flex-end}
        .inp{width:100%;padding:10px 12px;border-radius:10px;border:1px solid rgba(255,255,255,.16);background:rgba(255,255,255,.06);color:#e8eef7}
        .btn{padding:10px 14px;border-radius:12px;border:1px solid rgba(255,255,255,.16);background:rgba(255,255,255,.08);color:#e8eef7;cursor:pointer}
        .btn.primary{background:#2e7d32;border-color:#2e7d32}
        .err{color:#ff6b6b;display:none}
        .pwd-field{position:relative;display:block}
        .pwd-field .inp{padding-right:44px}
        .pwd-toggle{position:absolute;right:10px;top:50%;transform:translateY(-50%);width:28px;height:28px;display:inline-flex;align-items:center;justify-content:center;border:none;background:transparent;color:#a0aec0;cursor:pointer}
        .pwd-toggle:hover{color:#db2777}
        .pwd-toggle .icon{width:20px;height:20px}
        .pwd-toggle .icon-eye-off{display:none}
        .pwd-toggle.showing .icon-eye{display:none}
        .pwd-toggle.showing .icon-eye-off{display:block}
      </style>
      <div class="modal-backdrop"></div>
      <div class="modal-card" role="dialog" aria-modal="true" aria-label="Iniciar sesión">
        <header>Iniciar sesión</header>
        <section>
          <input id="lg-user" class="inp" placeholder="Usuario" autocomplete="username">
          <div class="pwd-field">
            <input id="lg-pass" class="inp" type="password" placeholder="Contraseña" autocomplete="current-password">
            <button id="lg-pass-toggle" type="button" class="pwd-toggle" aria-label="Mostrar contraseña">
              <svg class="icon icon-eye" viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path fill="currentColor" d="M12 5c-7 0-11 7-11 7s4 7 11 7 11-7 11-7-4-7-11-7zm0 12a5 5 0 1 1 0-10 5 5 0 0 1 0 10z"/><circle cx="12" cy="12" r="2.5" fill="currentColor"/></svg>
              <svg class="icon icon-eye-off" viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path fill="currentColor" d="M2 12s4-7 10-7c2.1 0 4 .7 5.6 1.7l1.7-1.7 1.4 1.4-1.6 1.6C21.2 9.3 22 11 22 12s-4 7-10 7c-2.1 0-4-.7-5.6-1.7l-1.7 1.7-1.4-1.4 1.6-1.6C2.8 14.7 2 13 2 12zm10 5a5 5 0 0 0 5-5c0-.6-.1-1.1-.3-1.6l-6.3 6.3c.5.2 1 .3 1.6.3zm-5-5a5 5 0 0 0 5-5c.6 0 1.1.1 1.6.3L7 13.6c-.2-.5-.3-1-.3-1.6z"/></svg>
            </button>
          </div>
          <div id="lg-err" class="err"></div>
        </section>
        <footer>
          <button id="lg-cancel" class="btn">Cancelar</button>
          <button id="lg-ok" class="btn primary">Entrar</button>
        </footer>
      </div>
    `;
    document.body.appendChild(wrap);
    const u = wrap.querySelector('#lg-user');
    const p = wrap.querySelector('#lg-pass');
    const e = wrap.querySelector('#lg-err');

    const close = () => { wrap.remove(); resolve(); };
    const doLogin = async () => {
      e.style.display = 'none';
      const username = (u.value || '').trim().toUpperCase();
      const password = (p.value || '').trim();
      if (!username || !password) { e.textContent = 'Complete usuario y contraseña'; e.style.display = 'block'; return; }
      const r = await httpRaw('/api/auth/admin-gate', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ pass: password }) });
      if (!r.ok) {
        e.textContent = (r.status === 401 ? 'Credenciales inválidas: ' : 'Error: ') + (r.text || `HTTP_${r.status}`);
        e.style.display = 'block'; p.focus(); p.select(); return;
      }
      close();
    };

    u.addEventListener('input', () => { u.value = (u.value || '').toUpperCase(); });
    try {
      const t = wrap.querySelector('#lg-pass-toggle');
      t?.addEventListener('click', () => {
        const show = p.type === 'password';
        p.type = show ? 'text' : 'password';
        t.classList.toggle('showing', !show);
        t.setAttribute('aria-label', show ? 'Ocultar contraseña' : 'Mostrar contraseña');
      });
    } catch { }
    wrap.querySelector('#lg-ok').addEventListener('click', doLogin);
    wrap.querySelector('#lg-cancel').addEventListener('click', close);
    wrap.addEventListener('click', (evt) => { if (evt.target.classList.contains('modal-backdrop')) close(); });
    p.addEventListener('keydown', (evt) => { if (evt.key === 'Enter') doLogin(); });
    setTimeout(() => u.focus(), 40);
  });
}

/* ============ Elementos UI ============ */
const tbody = $('#u-tbody');
let btnNew = $('#u-new');
let btnAdminPass = $('#u-change-admin-pass');

const modal = $('#u-modal');
const mTitle = $('#u-title');
const mUser = $('#u-username');
const mPass = $('#u-pass');
const mName = $('#u-fullname');  // opcional
const mRole = null;
const btnSave = $('#u-save');
const btnCancel = $('#u-cancel');
const mError = $('#u-error');

const apModal = $('#admin-pass-modal');
const apCur = $('#ap-current');
const apNew1 = $('#ap-new1');
const apNew2 = $('#ap-new2');
const apErr = $('#ap-error');
const apSave = $('#ap-save');
const apCancel = $('#ap-cancel');

let editingId = null;

/* ============ Util UI ============ */
function ensureNewButton() {
  if (!btnNew) {
    const header = document.querySelector('.admin-header, header') || document.body;
    let actions = header.querySelector('.admin-actions');
    if (!actions) { actions = document.createElement('nav'); actions.className = 'admin-actions'; header.appendChild(actions); }
    btnNew = document.createElement('button');
    btnNew.id = 'u-new'; btnNew.className = 'btn'; btnNew.textContent = 'Nuevo usuario';
    actions.appendChild(btnNew);
  }
}
function openModal(user) {
  const wrap = document.createElement('div');
  wrap.className = 'modal';
  wrap.innerHTML = `
    <style>
      .modal{position:fixed;inset:0;display:flex;align-items:center;justify-content:center;z-index:2147483647;visibility:visible;opacity:1}
      .modal-backdrop{position:absolute;inset:0;background:rgba(0,0,0,.55);z-index:2147483645}
      .modal-card{position:relative;width:min(520px,92vw);background:#151a22;color:#e8eef7;border:1px solid rgba(255,255,255,.12);border-radius:16px;overflow:hidden;box-shadow:0 24px 80px rgba(0,0,0,.45);z-index:2147483646}
      .modal-card header{padding:14px 16px;border-bottom:1px solid rgba(255,255,255,.12);font-weight:800;display:flex;align-items:center;justify-content:space-between}
      .modal-card section{padding:16px;display:grid;gap:10px}
      .modal-card footer{padding:12px 16px;border-top:1px solid rgba(255,255,255,.12);display:flex;gap:10px;justify-content:flex-end}
      .inp{width:100%;padding:10px 12px;border-radius:10px;border:1px solid rgba(255,255,255,.16);background:rgba(255,255,255,.06);color:#e8eef7}
      .btn{padding:10px 14px;border-radius:12px;border:1px solid rgba(255,255,255,.16);background:rgba(255,255,255,.08);color:#e8eef7;cursor:pointer}
      .btn.primary{background:#2e7d32;border-color:#2e7d32}
      .err{color:#ff6b6b;display:none}
      .pwd-field{position:relative;display:block}
      .pwd-field .inp{padding-right:44px}
      .pwd-toggle{position:absolute;right:10px;top:50%;transform:translateY(-50%);width:28px;height:28px;display:inline-flex;align-items:center;justify-content:center;border:none;background:transparent;color:#a0aec0;cursor:pointer}
      .pwd-toggle:hover{color:#db2777}
      .pwd-toggle .icon{width:20px;height:20px}
      .pwd-toggle .icon-eye-off{display:none}
      .pwd-toggle.showing .icon-eye{display:none}
      .pwd-toggle.showing .icon-eye-off{display:block}
    </style>
    <div class="modal-backdrop"></div>
    <div class="modal-card" role="dialog" aria-modal="true" aria-label="Editar usuario">
      <header>${user?.id ? `Editar usuario #${user.id}` : 'Nuevo usuario'}<button id="ux-close" class="btn-ghost">×</button></header>
      <section>
        <input id="ux-user" class="inp" placeholder="Usuario" autocomplete="username" value="${user?.username || ''}">
        <input id="ux-name" class="inp" placeholder="Nombre completo" value="${user?.full_name || ''}">
        <div class="pwd-field">
          <input id="ux-pass" class="inp" type="password" placeholder="${user?.id ? '(vacío para no cambiar)' : 'Contraseña'}" autocomplete="new-password">
          <button id="ux-pass-toggle" type="button" class="pwd-toggle" aria-label="Mostrar contraseña">
            <svg class="icon icon-eye" viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path fill="currentColor" d="M12 5c-7 0-11 7-11 7s4 7 11 7 11-7 11-7-4-7-11-7zm0 12a5 5 0 1 1 0-10 5 5 0 0 1 0 10z"/><circle cx="12" cy="12" r="2.5" fill="currentColor"/></svg>
            <svg class="icon icon-eye-off" viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path fill="currentColor" d="M2 12s4-7 10-7c2.1 0 4 .7 5.6 1.7l1.7-1.7 1.4 1.4-1.6 1.6C21.2 9.3 22 11 22 12s-4 7-10 7c-2.1 0-4-.7-5.6-1.7l-1.7 1.7-1.4-1.4 1.6-1.6C2.8 14.7 2 13 2 12zm10 5a5 5 0 0 0 5-5c0-.6-.1-1.1-.3-1.6l-6.3 6.3c.5.2 1 .3 1.6.3zm-5-5a5 5 0 0 0 5-5c.6 0 1.1.1 1.6.3L7 13.6c-.2-.5-.3-1-.3-1.6z"/></svg>
          </button>
        </div>
        <div id="ux-err" class="err"></div>
      </section>
      <footer>
        <button id="ux-cancel" class="btn">Cancelar</button>
        <button id="ux-save" class="btn primary">Guardar</button>
      </footer>
    </div>
  `;
  try {
    document.querySelectorAll('.um-backdrop, .cm-backdrop, .ag-backdrop, #cm-wrap, .sugg-backdrop, .modal-backdrop').forEach(el => { try { el.remove(); } catch { } });

    document.body.removeAttribute('inert'); document.body.style.pointerEvents = 'auto'; document.body.classList.add('modal-open');
  } catch { }
  document.body.appendChild(wrap);
  try { wrap.style.display = 'flex'; wrap.style.visibility = 'visible'; wrap.style.opacity = '1'; wrap.style.pointerEvents = 'auto'; } catch { }
  const u = wrap.querySelector('#ux-user');
  const n = wrap.querySelector('#ux-name');
  const p = wrap.querySelector('#ux-pass');
  const e = wrap.querySelector('#ux-err');
  const close = () => wrap.remove();
  const doSave = async () => {
    e.style.display = 'none';
    const username = (u.value || '').trim();
    const full_name = (n.value || '').trim();
    const password = (p.value || '');
    try {
      if (!username) throw new Error('El usuario es obligatorio');
      if (user?.id) {
        const body = { username };
        if (password) body.password = password;
        if (full_name) body.full_name = full_name;
        const r = await httpRaw(`/api/admin/users/${user.id}`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
        if (r.status === 401) { await loginModal(); return doSave(); }
        if (!r.ok) throw new Error(r.text || `HTTP_${r.status}`);
      } else {
        if (!password) throw new Error('La contraseña es obligatoria para crear');
        const body = { username, password, full_name: full_name || username };
        const r = await httpRaw('/api/admin/users', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
        if (r.status === 401) { await loginModal(); return doSave(); }
        if (!r.ok) throw new Error(r.text || `HTTP_${r.status}`);
      }
      close();
      await loadUsers();
    } catch (err) { e.textContent = 'Error: ' + (err.message || ''); e.style.display = 'block'; }
  };
  wrap.querySelector('#ux-save').addEventListener('click', doSave);
  wrap.querySelector('#ux-cancel').addEventListener('click', close);
  wrap.querySelector('#ux-close').addEventListener('click', close);
  wrap.addEventListener('click', (evt) => { if (evt.target.classList.contains('modal-backdrop')) close(); });
  try {
    const t = wrap.querySelector('#ux-pass-toggle');
    t?.addEventListener('click', () => {
      const show = p.type === 'password';
      p.type = show ? 'text' : 'password';
      t.classList.toggle('showing', !show);
      t.setAttribute('aria-label', show ? 'Ocultar contraseña' : 'Mostrar contraseña');
    });
  } catch { }
  setTimeout(() => u.focus(), 30);
}
function closeModal() { try { window.ModalManager?.close('u-modal'); } catch { } modal?.classList.add('hidden'); editingId = null; }

function openAdminPassModal() {
  const wrap = document.createElement('div');
  wrap.className = 'modal';
  wrap.innerHTML = `
    <style>
      .modal{position:fixed;inset:0;display:flex;align-items:center;justify-content:center;z-index:2147483647;visibility:visible;opacity:1}
      .modal-backdrop{position:absolute;inset:0;background:rgba(0,0,0,.55);z-index:2147483645}
      .modal-card{position:relative;width:min(520px,92vw);background:#151a22;color:#e8eef7;border:1px solid rgba(255,255,255,.12);border-radius:16px;overflow:hidden;box-shadow:0 24px 80px rgba(0,0,0,.45);z-index:2147483646}
      .modal-card header{padding:14px 16px;border-bottom:1px solid rgba(255,255,255,.12);font-weight:800;display:flex;align-items:center;justify-content:space-between}
      .modal-card section{padding:16px;display:grid;gap:10px}
      .modal-card footer{padding:12px 16px;border-top:1px solid rgba(255,255,255,.12);display:flex;gap:10px;justify-content:flex-end}
      .inp{width:100%;padding:10px 12px;border-radius:10px;border:1px solid rgba(255,255,255,.16);background:rgba(255,255,255,.06);color:#e8eef7}
      .btn{padding:10px 14px;border-radius:12px;border:1px solid rgba(255,255,255,.16);background:rgba(255,255,255,.08);color:#e8eef7;cursor:pointer}
      .btn.primary{background:#1976d2;border-color:#1565c0}
      .err{color:#ff6b6b;display:none}
      .pwd-field{position:relative;display:block}
      .pwd-field .inp{padding-right:44px}
      .pwd-toggle{position:absolute;right:10px;top:50%;transform:translateY(-50%);width:28px;height:28px;display:inline-flex;align-items:center;justify-content:center;border:none;background:transparent;color:#a0aec0;cursor:pointer}
      .pwd-toggle:hover{color:#7c3aed}
      .pwd-toggle .icon{width:20px;height:20px}
      .pwd-toggle .icon-eye-off{display:none}
      .pwd-toggle.showing .icon-eye{display:none}
      .pwd-toggle.showing .icon-eye-off{display:block}
    </style>
    <div class="modal-backdrop"></div>
    <div class="modal-card" role="dialog" aria-modal="true" aria-label="Cambiar contraseña admin">
      <header>Cambiar contraseña de admin<button id="apx-close" class="btn-ghost">×</button></header>
      <section>
        <div class="pwd-field">
          <input id="apx-current" class="inp" type="password" placeholder="Contraseña actual" autocomplete="current-password">
          <button id="apx-current-toggle" type="button" class="pwd-toggle" aria-label="Mostrar contraseña">
            <svg class="icon icon-eye" viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path fill="currentColor" d="M12 5c-7 0-11 7-11 7s4 7 11 7 11-7 11-7-4-7-11-7zm0 12a5 5 0 1 1 0-10 5 5 0 0 1 0 10z"/><circle cx="12" cy="12" r="2.5" fill="currentColor"/></svg>
            <svg class="icon icon-eye-off" viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path fill="currentColor" d="M2 12s4-7 10-7c2.1 0 4 .7 5.6 1.7l1.7-1.7 1.4 1.4-1.6 1.6C21.2 9.3 22 11 22 12s-4 7-10 7c-2.1 0-4-.7-5.6-1.7l-1.7 1.7-1.4-1.4 1.6-1.6C2.8 14.7 2 13 2 12zm10 5a5 5 0 0 0 5-5c0-.6-.1-1.1-.3-1.6l-6.3 6.3c.5.2 1 .3 1.6.3zm-5-5a5 5 0 0 0 5-5c.6 0 1.1.1 1.6.3L7 13.6c-.2-.5-.3-1-.3-1.6z"/></svg>
          </button>
        </div>
        <div class="pwd-field">
          <input id="apx-new1" class="inp" type="password" placeholder="Nueva contraseña" autocomplete="new-password">
          <button id="apx-new1-toggle" type="button" class="pwd-toggle" aria-label="Mostrar contraseña">
            <svg class="icon icon-eye" viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path fill="currentColor" d="M12 5c-7 0-11 7-11 7s4 7 11 7 11-7 11-7-4-7-11-7zm0 12a5 5 0 1 1 0-10 5 5 0 0 1 0 10z"/><circle cx="12" cy="12" r="2.5" fill="currentColor"/></svg>
            <svg class="icon icon-eye-off" viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path fill="currentColor" d="M2 12s4-7 10-7c2.1 0 4 .7 5.6 1.7l1.7-1.7 1.4 1.4-1.6 1.6C21.2 9.3 22 11 22 12s-4 7-10 7c-2.1 0-4-.7-5.6-1.7l-1.7 1.7-1.4-1.4 1.6-1.6C2.8 14.7 2 13 2 12zm10 5a5 5 0 0 0 5-5c0-.6-.1-1.1-.3-1.6l-6.3 6.3c.5.2 1 .3 1.6.3zm-5-5a5 5 0 0 0 5-5c.6 0 1.1.1 1.6.3L7 13.6c-.2-.5-.3-1-.3-1.6z"/></svg>
          </button>
        </div>
        <div class="pwd-field">
          <input id="apx-new2" class="inp" type="password" placeholder="Repetir nueva" autocomplete="new-password">
          <button id="apx-new2-toggle" type="button" class="pwd-toggle" aria-label="Mostrar contraseña">
            <svg class="icon icon-eye" viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path fill="currentColor" d="M12 5c-7 0-11 7-11 7s4 7 11 7 11-7 11-7-4-7-11-7zm0 12a5 5 0 1 1 0-10 5 5 0 0 1 0 10z"/><circle cx="12" cy="12" r="2.5" fill="currentColor"/></svg>
            <svg class="icon icon-eye-off" viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path fill="currentColor" d="M2 12s4-7 10-7c2.1 0 4 .7 5.6 1.7l1.7-1.7 1.4 1.4-1.6 1.6C21.2 9.3 22 11 22 12s-4 7-10 7c-2.1 0-4-.7-5.6-1.7l-1.7 1.7-1.4-1.4 1.6-1.6C2.8 14.7 2 13 2 12zm10 5a5 5 0 0 0 5-5c0-.6-.1-1.1-.3-1.6l-6.3 6.3c.5.2 1 .3 1.6.3zm-5-5a5 5 0 0 0 5-5c.6 0 1.1.1 1.6.3L7 13.6c-.2-.5-.3-1-.3-1.6z"/></svg>
          </button>
        </div>
        <div id="apx-err" class="err"></div>
      </section>
      <footer>
        <button id="apx-cancel" class="btn">Cancelar</button>
        <button id="apx-save" class="btn primary">Guardar</button>
      </footer>
    </div>
  `;
  try {
    document.querySelectorAll('.um-backdrop, .cm-backdrop, .ag-backdrop, #cm-wrap, .sugg-backdrop, .modal-backdrop').forEach(el => { try { el.remove(); } catch { } });
    document.body.removeAttribute('inert'); document.body.style.pointerEvents = 'auto'; document.body.classList.add('modal-open');
  } catch { }
  document.body.appendChild(wrap);
  try { wrap.style.display = 'flex'; wrap.style.visibility = 'visible'; wrap.style.opacity = '1'; wrap.style.pointerEvents = 'auto'; } catch { }
  const cur = wrap.querySelector('#apx-current');
  const n1 = wrap.querySelector('#apx-new1');
  const n2 = wrap.querySelector('#apx-new2');
  const err = wrap.querySelector('#apx-err');
  const close = () => wrap.remove();
  const doSave = async () => {
    err.style.display = 'none';
    const current = (cur.value || '').trim();
    const new1 = (n1.value || '').trim();
    const new2 = (n2.value || '').trim();
    try {
      if (!current || !new1 || !new2) throw new Error('Complete todos los campos');
      if (new1 !== new2) throw new Error('Las contraseñas no coinciden');
      const r = await httpRaw('/api/admin/gate/change-pass', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ current, new1, new2 }) });
      if (r.status === 401) { await loginModal(); return doSave(); }
      if (!r.ok) { const j = r.json(); throw new Error(j.error || (r.text || `HTTP_${r.status}`)); }
      close(); await infoBox('Contraseña actualizada');
    } catch (e) { err.textContent = 'Error: ' + (e.message || ''); err.style.display = 'block'; }
  };
  wrap.querySelector('#apx-save').addEventListener('click', doSave);
  wrap.querySelector('#apx-cancel').addEventListener('click', close);
  wrap.querySelector('#apx-close').addEventListener('click', close);
  wrap.addEventListener('click', (evt) => { if (evt.target.classList.contains('modal-backdrop')) close(); });
  try {
    const t1 = wrap.querySelector('#apx-current-toggle');
    t1?.addEventListener('click', () => {
      const show = cur.type === 'password';
      cur.type = show ? 'text' : 'password';
      t1.classList.toggle('showing', !show);
      t1.setAttribute('aria-label', show ? 'Ocultar contraseña' : 'Mostrar contraseña');
    });
    const t2 = wrap.querySelector('#apx-new1-toggle');
    t2?.addEventListener('click', () => {
      const show = n1.type === 'password';
      n1.type = show ? 'text' : 'password';
      t2.classList.toggle('showing', !show);
      t2.setAttribute('aria-label', show ? 'Ocultar contraseña' : 'Mostrar contraseña');
    });
    const t3 = wrap.querySelector('#apx-new2-toggle');
    t3?.addEventListener('click', () => {
      const show = n2.type === 'password';
      n2.type = show ? 'text' : 'password';
      t3.classList.toggle('showing', !show);
      t3.setAttribute('aria-label', show ? 'Ocultar contraseña' : 'Mostrar contraseña');
    });
  } catch { }
  setTimeout(() => cur.focus(), 30);
}
function closeAdminPassModal() { try { window.ModalManager?.close('admin-pass-modal'); } catch { } if (apModal) { apModal.classList.add('hidden'); apModal.style.display = 'none'; } try { document.body.classList.remove('modal-open'); } catch { } }

/* ============ Listado ============ */
function renderUsers(list) {
  if (!tbody) return;
  if (!Array.isArray(list) || list.length === 0) {
    tbody.innerHTML = `<tr><td colspan="4" class="muted" style="padding:14px;">No hay usuarios.</td></tr>`;
    return;
  }
  tbody.innerHTML = list.map(u => {
    const name = u.full_name || '—';
    return `
      <tr data-id="${u.id}">
        <td>${u.id}</td>
        <td>${u.username}</td>
        <td>${name}</td>
        <td class="actions-col">
          <button class="btn-ghost" data-ed="${u.id}">Editar</button>
          <button class="btn" data-del="${u.id}">Eliminar</button>
        </td>
      </tr>
    `;
  }).join('');
}

/* ============ Carga con fallback y diagnóstico ============ */
async function fetchUsersWithDiag() {
  // intento principal
  let r = await httpRaw('/api/admin/users');
  if (r.status === 401) {
    // sin sesión → login
    await loginModal();
    r = await httpRaw('/api/admin/users');
  }
  if (!r.ok) {
    // Mostrar el error real en la tabla para que lo veas
    const msg = (r.text || `HTTP_${r.status}`).slice(0, 400);
    if (tbody) tbody.innerHTML = `<tr><td colspan="5" style="color:#ff6b6b; padding:14px;">
      Error cargando usuarios (status ${r.status}):<br><pre style="white-space:pre-wrap;margin:6px 0 0">${msg}</pre>
    </td></tr>`;
    throw new Error(`/api/admin/users -> ${r.status}: ${msg}`);
  }
  return r.json();
}

async function loadUsers() {
  try {
    const list = await fetchUsersWithDiag();
    renderUsers(list);
  } catch (e) {
    console.error('loadUsers err:', e);
  }
}

/* ============ Guardar (crear/editar) ============ */
async function saveUser() {
  const username = (mUser?.value || '').trim();
  const password = (mPass?.value || '');
  const full_name = mName ? (mName.value || '').trim() : undefined;
  const role = undefined;

  try {
    if (!username) throw new Error('El usuario es obligatorio');

    if (editingId) {
      const body = { username };
      if (password) body.password = password;
      if (typeof full_name !== 'undefined') body.full_name = full_name;

      const r = await httpRaw(`/api/admin/users/${editingId}`, {
        method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body)
      });
      if (r.status === 401) { await loginModal(); return saveUser(); }
      if (!r.ok) throw new Error(r.text || `HTTP_${r.status}`);
    } else {
      if (!password) throw new Error('La contraseña es obligatoria para crear');
      const body = { username, password };
      if (typeof full_name !== 'undefined') body.full_name = full_name || username;

      const r = await httpRaw('/api/admin/users', {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body)
      });
      if (r.status === 401) { await loginModal(); return saveUser(); }
      if (!r.ok) throw new Error(r.text || `HTTP_${r.status}`);
    }

    closeModal();
    await loadUsers();
  } catch (e) {
    if (mError) {
      mError.textContent = 'Error: ' + (e.message || 'revisá los datos');
      mError.style.display = 'block';
    } else {
      await infoBox(e.message || 'Error guardando usuario');
    }
  }
}

async function saveAdminPass() {
  const current = (apCur?.value || '').trim();
  const new1 = (apNew1?.value || '').trim();
  const new2 = (apNew2?.value || '').trim();
  try {
    if (!current || !new1 || !new2) throw new Error('Complete todos los campos');
    if (new1 !== new2) throw new Error('Las contraseñas no coinciden');
    const r = await httpRaw('/api/admin/gate/change-pass', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ current, new1, new2 }) });
    if (r.status === 401) { await ensureSession(); return saveAdminPass(); }
    if (!r.ok) {
      const j = r.json();
      throw new Error(j.error || (r.text || `HTTP_${r.status}`));
    }
    closeAdminPassModal();
    await infoBox('Contraseña actualizada');
  } catch (e) {
    if (apErr) { apErr.textContent = 'Error: ' + (e.message || ''); apErr.style.display = 'block'; }
    else { await infoBox(e.message || 'Error'); }
  }
}

async function deleteUser(id) {
  if (!id) return;
  const ok = await confirmBox('¿Eliminar usuario #' + id + '?');
  if (!ok) return;
  const r = await httpRaw(`/api/admin/users/${id}`, { method: 'DELETE' });
  if (r.status === 401) { await loginModal(); return deleteUser(id); }
  if (!r.ok) {
    if (r.status === 404) {
      await loadUsers();
      return;
    }
    return;
  }
  await loadUsers();
}

function confirmBox(message) {
  return new Promise((resolve) => {
    const ov = document.createElement('div'); ov.className = 'confirm-overlay';
    const box = document.createElement('div'); box.className = 'confirm-box';
    box.innerHTML = `
      <div>${message}</div>
      <div class="confirm-buttons">
        <button class="btn-ghost" id="c-cancel">Cancelar</button>
        <button class="btn" id="c-ok">Eliminar</button>
      </div>
    `;
    ov.appendChild(box);
    document.body.appendChild(ov);
    const cleanup = () => ov.remove();
    box.querySelector('#c-cancel').addEventListener('click', () => { cleanup(); resolve(false); });
    box.querySelector('#c-ok').addEventListener('click', () => { cleanup(); resolve(true); });
  });
}

function infoBox(message) {
  return new Promise((resolve) => {
    const ov = document.createElement('div'); ov.className = 'confirm-overlay';
    const box = document.createElement('div'); box.className = 'confirm-box';
    box.innerHTML = `
      <div>${message}</div>
      <div class="confirm-buttons">
        <button class="btn" id="i-ok">Aceptar</button>
      </div>
    `;
    ov.appendChild(box);
    document.body.appendChild(ov);
    const cleanup = () => ov.remove();
    box.querySelector('#i-ok').addEventListener('click', () => { cleanup(); resolve(true); });
  });
}

/* ============ Eventos ============ */
function bindNewBtn() {
  btnNew?.addEventListener('click', (e) => { e.preventDefault(); openModal(null); });
}
function bindTable() {
  tbody?.addEventListener('click', (e) => {
    const ed = e.target.closest('[data-ed]')?.dataset.ed;
    const del = e.target.closest('[data-del]')?.dataset.del;
    const trSel = e.target.closest('tr');
    if (ed) {
      const tr = trSel;
      const user = {
        id: Number(ed),
        username: tr.children[1]?.textContent || '',
        full_name: tr.children[2]?.textContent || '',
      };
      openModal(user);
    } else if (del) {
      const id = Number(del);
      deleteUser(id);
    }
  });
}
function bindModal() {
  btnSave?.addEventListener('click', (e) => { e.preventDefault(); saveUser(); });
  btnCancel?.addEventListener('click', (e) => { e.preventDefault(); closeModal(); });
  modal?.addEventListener('click', (e) => {
    if (e.target.classList.contains('modal-backdrop') || e.target.matches('[data-close="u-modal"], .modal-close')) {
      closeModal();
    }
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && modal && !modal.classList.contains('hidden')) closeModal();
  });
  // se usan modales dinámicos para admin pass
}

/* ============ Init ============ */
document.addEventListener('DOMContentLoaded', async () => {
  ensureNewButton();
  bindNewBtn(); bindTable(); bindModal();
  btnAdminPass?.addEventListener('click', (e) => { e.preventDefault(); openAdminPassModal(); });
  // Garantizar sesión y cargar
  await ensureSession();
  await loadUsers();
});
