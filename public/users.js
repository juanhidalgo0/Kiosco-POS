// users.js — v5 (diagnóstico detallado + login modal + CRUD username/password)
// Endpoints esperados:
//  GET  /api/auth/me
//  POST /api/auth/login
//  GET  /api/admin/users
//  POST /api/admin/users
//  PUT  /api/admin/users/:id

console.log('users.js v5');

const $  = (s) => document.querySelector(s);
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
    const me = await apiJSON('/api/auth/me');
    if (me?.user) return me.user;
  } catch {}
  await loginModal();
  const me2 = await apiJSON('/api/auth/me').catch(()=>null);
  return me2?.user || null;
}

function loginModal() {
  return new Promise((resolve) => {
    const wrap = document.createElement('div');
    wrap.className = 'modal';
    wrap.innerHTML = `
      <style>
        .modal{position:fixed;inset:0;display:flex;align-items:center;justify-content:center;z-index:99999}
        .modal-backdrop{position:absolute;inset:0;background:rgba(0,0,0,.55);backdrop-filter:blur(2px)}
        .modal-card{position:relative;width:min(420px,92vw);background:#151a22;color:#e8eef7;border:1px solid rgba(255,255,255,.12);border-radius:16px;overflow:hidden;box-shadow:0 24px 80px rgba(0,0,0,.45)}
        .modal-card header{padding:14px 16px;border-bottom:1px solid rgba(255,255,255,.12);font-weight:800}
        .modal-card section{padding:16px;display:grid;gap:10px}
        .modal-card footer{padding:12px 16px;border-top:1px solid rgba(255,255,255,.12);display:flex;gap:10px;justify-content:flex-end}
        .inp{width:100%;padding:10px 12px;border-radius:10px;border:1px solid rgba(255,255,255,.16);background:rgba(255,255,255,.06);color:#e8eef7}
        .btn{padding:10px 14px;border-radius:12px;border:1px solid rgba(255,255,255,.16);background:rgba(255,255,255,.08);color:#e8eef7;cursor:pointer}
        .btn.primary{background:#2e7d32;border-color:#2e7d32}
        .err{color:#ff6b6b;display:none}
      </style>
      <div class="modal-backdrop"></div>
      <div class="modal-card" role="dialog" aria-modal="true" aria-label="Iniciar sesión">
        <header>Iniciar sesión</header>
        <section>
          <input id="lg-user" class="inp" placeholder="Usuario" autocomplete="username">
          <input id="lg-pass" class="inp" type="password" placeholder="Contraseña" autocomplete="current-password">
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
      e.style.display='none';
      const username = (u.value||'').trim();
      const password = (p.value||'').trim();
      if (!username || !password) { e.textContent='Complete usuario y contraseña'; e.style.display='block'; return; }
      const r = await httpRaw('/api/auth/login', { method:'POST', headers:{'Content-Type':'application/json'}, body: JSON.stringify({ username, password }) });
      if (!r.ok) {
        e.textContent = (r.status===401?'Credenciales inválidas: ':'Error: ') + (r.text||`HTTP_${r.status}`);
        e.style.display='block'; p.focus(); p.select(); return;
      }
      close();
    };

    wrap.querySelector('#lg-ok').addEventListener('click', doLogin);
    wrap.querySelector('#lg-cancel').addEventListener('click', close);
    wrap.addEventListener('click', (evt)=>{ if (evt.target.classList.contains('modal-backdrop')) close(); });
    p.addEventListener('keydown', (evt)=>{ if (evt.key==='Enter') doLogin(); });
    setTimeout(()=> u.focus(), 40);
  });
}

/* ============ Elementos UI ============ */
const tbody     = $('#u-tbody');
let   btnNew    = $('#u-new');

const modal     = $('#u-modal');
const mTitle    = $('#u-title');
const mUser     = $('#u-username');
const mPass     = $('#u-pass');
const mName     = $('#u-fullname');  // opcional
const mRole     = $('#u-role');      // opcional
const btnSave   = $('#u-save');
const btnCancel = $('#u-cancel');
const mError    = $('#u-error');

let editingId = null;

/* ============ Util UI ============ */
function ensureNewButton(){
  if (!btnNew) {
    const header = document.querySelector('.admin-header, header') || document.body;
    let actions  = header.querySelector('.admin-actions');
    if (!actions) { actions=document.createElement('nav'); actions.className='admin-actions'; header.appendChild(actions); }
    btnNew = document.createElement('button');
    btnNew.id='u-new'; btnNew.className='btn'; btnNew.textContent='Nuevo usuario';
    actions.appendChild(btnNew);
  }
}
function openModal(user){
  editingId = user?.id || null;
  if (mTitle) mTitle.textContent = editingId ? `Editar usuario #${editingId}` : 'Nuevo usuario';
  if (mUser)  mUser.value  = user?.username || '';
  if (mPass)  mPass.value  = '';
  if (mName)  mName.value  = user?.full_name || '';
  if (mRole)  mRole.value  = user?.role || 'empleado';
  if (mError){ mError.textContent=''; mError.style.display='none'; }
  modal?.classList.remove('hidden');
  setTimeout(()=> mUser?.focus(), 20);
}
function closeModal(){ modal?.classList.add('hidden'); editingId=null; }

/* ============ Listado ============ */
function renderUsers(list){
  if (!tbody) return;
  if (!Array.isArray(list) || list.length===0){
    tbody.innerHTML = `<tr><td colspan="5" class="muted" style="padding:14px;">No hay usuarios.</td></tr>`;
    return;
  }
  tbody.innerHTML = list.map(u => `
    <tr data-id="${u.id}">
      <td>${u.id}</td>
      <td>${u.username}</td>
      <td>${u.full_name ?? ''}</td>
      <td>${u.role ?? ''}</td>
      <td class="actions-col">
        <button class="btn" data-ed="${u.id}">Editar</button>
      </td>
    </tr>
  `).join('');
}

/* ============ Carga con fallback y diagnóstico ============ */
async function fetchUsersWithDiag(){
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

async function loadUsers(){
  try {
    const list = await fetchUsersWithDiag();
    renderUsers(list);
  } catch (e) {
    console.error('loadUsers err:', e);
  }
}

/* ============ Guardar (crear/editar) ============ */
async function saveUser(){
  const username = (mUser?.value || '').trim();
  const password = (mPass?.value || '');
  const full_name= mName ? (mName.value || '').trim() : undefined;
  const role     = mRole ? (mRole.value || 'empleado') : undefined;

  try {
    if (!username) throw new Error('El usuario es obligatorio');

    if (editingId){
      const body = { username };
      if (password) body.password = password;
      if (typeof full_name !== 'undefined') body.full_name = full_name;
      if (typeof role !== 'undefined')      body.role      = role;
      const r = await httpRaw(`/api/admin/users/${editingId}`, {
        method:'PUT', headers:{'Content-Type':'application/json'}, body: JSON.stringify(body)
      });
      if (r.status === 401){ await loginModal(); return saveUser(); }
      if (!r.ok) throw new Error(r.text || `HTTP_${r.status}`);
    } else {
      if (!password) throw new Error('La contraseña es obligatoria para crear');
      const body = { username, password };
      if (typeof full_name !== 'undefined') body.full_name = full_name || username;
      if (typeof role !== 'undefined')      body.role      = role;
      const r = await httpRaw('/api/admin/users', {
        method:'POST', headers:{'Content-Type':'application/json'}, body: JSON.stringify(body)
      });
      if (r.status === 401){ await loginModal(); return saveUser(); }
      if (!r.ok) throw new Error(r.text || `HTTP_${r.status}`);
    }

    closeModal();
    await loadUsers();
  } catch (e) {
    if (mError){
      mError.textContent = 'Error: ' + (e.message || 'revisá los datos');
      mError.style.display = 'block';
    } else {
      alert(e.message || 'Error guardando usuario');
    }
  }
}

/* ============ Eventos ============ */
function bindNewBtn(){
  btnNew?.addEventListener('click', (e)=>{ e.preventDefault(); openModal(null); });
}
function bindTable(){
  tbody?.addEventListener('click', (e)=>{
    const id = e.target.closest('[data-ed]')?.dataset.ed;
    if (!id) return;
    const tr = e.target.closest('tr');
    const user = {
      id: Number(id),
      username : tr.children[1]?.textContent || '',
      full_name: tr.children[2]?.textContent || '',
      role     : tr.children[3]?.textContent || 'empleado',
    };
    openModal(user);
  });
}
function bindModal(){
  btnSave?.addEventListener('click', (e)=>{ e.preventDefault(); saveUser(); });
  btnCancel?.addEventListener('click', (e)=>{ e.preventDefault(); closeModal(); });
  modal?.addEventListener('click', (e)=>{
    if (e.target.classList.contains('modal-backdrop') || e.target.matches('[data-close="u-modal"], .modal-close')) {
      closeModal();
    }
  });
  document.addEventListener('keydown', (e)=>{
    if (e.key === 'Escape' && modal && !modal.classList.contains('hidden')) closeModal();
  });
}

/* ============ Init ============ */
document.addEventListener('DOMContentLoaded', async ()=>{
  ensureNewButton();
  bindNewBtn(); bindTable(); bindModal();
  // Garantizar sesión y cargar
  await ensureSession();
  await loadUsers();
});
