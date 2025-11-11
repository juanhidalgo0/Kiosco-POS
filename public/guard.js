// ========================================================
// guard.js – Login + Botón TURNO (usa #btn-user del HTML) + Gate de Admin
// + Panel de Usuario (total real auto-refresh mientras está abierto)
// + Modal de Cierre con desglose real (efectivo/débito/QR/otros/total)
//    — usa backend si existe, con fallback local si no —
// ========================================================

(function () {
  const $ = (s) => document.querySelector(s);

  async function fetchJSON(url, opts = {}) {
    const r = await fetch(url, {
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      ...opts,
    });
    if (!r.ok) {
      let msg = ''; try { msg = await r.text(); } catch {}
      const err = new Error(msg || `HTTP_${r.status}`); err.status = r.status; throw err;
    }
    try { return await r.json(); } catch { return {}; }
  }

  function fmtARS(n){
    return new Intl.NumberFormat('es-AR',{style:'currency',currency:'ARS',maximumFractionDigits:0})
      .format(Number(n||0));
  }
  function fmtMoney(n){ return '$ ' + Number(n||0).toFixed(2); }
  function parseDBTime(s){ if(!s) return null; const iso = s.includes('T')?s:s.replace(' ','T')+'Z'; const d=new Date(iso); return isNaN(d)?null:d; }
  function hhmmss(date){ const p=n=>String(n).padStart(2,'0'); return `${p(date.getHours())}:${p(date.getMinutes())}:${p(date.getSeconds())}`; }

  function showToast(msg){
    let host = $('#toast-host');
    if (!host){
      host = document.createElement('div');
      host.id = 'toast-host';
      Object.assign(host.style, { position:'fixed', right:'20px', bottom:'80px', zIndex:9999, display:'flex', gap:'10px', flexDirection:'column' });
      document.body.appendChild(host);
    }
    const box = document.createElement('div');
    Object.assign(box.style, { background:'rgba(20,22,30,.96)', color:'#fff', padding:'10px 14px', borderRadius:'10px', border:'1px solid rgba(255,255,255,.12)' });
    box.textContent = msg; host.appendChild(box); setTimeout(()=> box.remove(), 2200);
  }

  // ---------------- Estado sesión/turno ----------------
  let currentUser = null, turnoState = { abierto:false, id:null, inicio_at:null }, ingresosTurno = 0;
  let pollTimer = null, elapsedTick = null;

  // ---------------- Login overlay ----------------
  let loginOverlay, loginUser, loginPass, btnLogin, loginErr;

  function _blockOverlayClose(e){ if (e.target === loginOverlay) e.stopPropagation(); }
  function _blockEsc(e){ if (e.key === 'Escape'){ e.preventDefault(); e.stopPropagation(); } }

function toggleLoginOverlay(show){
  if (!loginOverlay) return;

  if (show){
    // limpiar errores y campos
    if (loginUser) loginUser.value = '';
    if (loginPass) loginPass.value = '';
    if (loginErr){ loginErr.textContent=''; loginErr.style.display='none'; }

    // mostrar y bloquear
    loginOverlay.style.display = 'flex';   // 👈 MOSTRAR
    loginOverlay.classList.add('show');
    document.body.classList.add('locked');

    // bloquear ESC y clic fuera
    const escBlocker = e => { if (e.key === 'Escape'){ e.preventDefault(); e.stopPropagation(); } };
    const clickBlocker = e => {
      const card = document.getElementById('login-card');
      if (card && !card.contains(e.target)) { e.preventDefault(); e.stopPropagation(); }
    };
    // guardá referencias si luego querés removerlos (opcional)
    window.__escBlocker = escBlocker;
    window.__clickBlocker = clickBlocker;

    window.addEventListener('keydown', escBlocker, true);
    loginOverlay.addEventListener('click', clickBlocker, true);

    // deshabilitar UI de fondo
    document.querySelectorAll('button, input, select, a, textarea').forEach(el => {
      if (!loginOverlay.contains(el)) { el.disabled = true; el.classList.add('disabled'); }
    });

    setTimeout(()=> loginUser?.focus(), 120);
  } else {
    // reactivar UI y ocultar
    document.querySelectorAll('.disabled').forEach(el => { el.disabled = false; el.classList.remove('disabled'); });
    document.body.classList.remove('locked');
    loginOverlay.classList.remove('show');
    loginOverlay.style.display = 'none';   // 👈 OCULTAR

    // limpiar listeners (si guardaste refs)
    if (window.__escBlocker) { window.removeEventListener('keydown', window.__escBlocker, true); window.__escBlocker = null; }
    if (window.__clickBlocker) { loginOverlay.removeEventListener('click', window.__clickBlocker, true); window.__clickBlocker = null; }
  }
}


  function setLoginError(t){ if (loginErr){ loginErr.textContent = t||''; loginErr.style.display = t ? 'block' : 'none'; } }

async function doLogin(){
  setLoginError('');
  const username = (loginUser?.value||'').trim();
  const password = (loginPass?.value||'').trim();
  if (!username || !password) return setLoginError('Ingrese usuario y contraseña');

  try{
    const { user } = await fetchJSON('/api/auth/login', { method:'POST', body: JSON.stringify({ username, password }) });
    currentUser = user || null;

    // 👇 Esta línea cierra BIEN el overlay
    toggleLoginOverlay(false);

    // … resto igual (evento, badge, pollers)
    document.dispatchEvent(new CustomEvent('app-auth', { detail:'logged-in' }));
    const _btnUser = document.getElementById('btn-user');
    if (_btnUser) _btnUser.classList.remove('hidden');
    await refreshTurnoStatus();
    showUserBadge(currentUser);
    startPollers();
  } catch(e){
    setLoginError(e.status === 401 ? 'Credenciales inválidas' : 'No se pudo iniciar sesión');
  }
}




  async function checkSession(){
    try { const { user } = await fetchJSON('/api/auth/me'); currentUser = user || null; }
    catch { currentUser = null; }
    toggleLoginOverlay(!currentUser);
    if (currentUser){
      const _btnUser = document.getElementById('btn-user');
      if (_btnUser) _btnUser.classList.remove('hidden');

      await refreshTurnoStatus();
      showUserBadge(currentUser);
      startPollers();
    }
  }

  async function doLogout(){
    try { await fetchJSON('/api/auth/logout', { method:'POST' }); } catch {}
    currentUser = null;
    stopTurnoTimer();
    closeUserModal();
    hideUserBadge();

    if (loginUser) loginUser.value = '';
    if (loginPass) loginPass.value = '';
    if (loginErr){ loginErr.textContent = ''; loginErr.style.display = 'none'; }

    toggleLoginOverlay(true);
  }

  // ---------------- Header: botón TURNO ----------------
  const btnUser    = document.getElementById('btn-user');
  const userNameEl = document.getElementById('user-name');
  const turnoPill  = document.getElementById('turno-pill');

  function showUserBadge(user){
    if (!btnUser || !user) return;
    userNameEl.textContent = 'TURNO DE: ' + (user.full_name || user.username);
    btnUser.classList.remove('hidden');
    refreshTurnoPill();
  }
  function hideUserBadge(){ if (btnUser) btnUser.classList.add('hidden'); }

  async function refreshTurnoStatus(){
    try{
      const st = await fetchJSON('/api/turnos/status');
      const abierto = !!st?.abierto;
      const t = st?.turno || {};
      turnoState.abierto   = abierto;
      turnoState.id        = t.id ?? null;
      turnoState.inicio_at = t.inicio_at_local || t.inicio_at || t.inicio || null;
    }catch(e){
      console.error('turnos/status error:', e);
      turnoState = { abierto:false, id:null, inicio_at:null };
    }
    try { await refreshIngresos(); } catch {}
    refreshTurnoPill();
    updateUserModal?.();
  }

  async function refreshTurnoPill(){
    const dot = document.getElementById('turno-dot');
    try{
      const st = await fetchJSON('/api/turnos/status');
      if (st.abierto){
        turnoPill.textContent = 'Turno abierto';
        turnoPill.classList.remove('pill-closed'); turnoPill.classList.add('pill-open');
        if (dot){ dot.classList.add('open'); dot.classList.remove('closed'); dot.style.background='#2ecc71'; dot.style.boxShadow='0 0 0 3px rgba(46,204,113,.18), 0 0 10px rgba(46,204,113,.55) inset'; }
      }else{
        turnoPill.textContent = 'Sin turno';
        turnoPill.classList.remove('pill-open'); turnoPill.classList.add('pill-closed');
        if (dot){ dot.classList.add('closed'); dot.classList.remove('open'); dot.style.background='#e74c3c'; dot.style.boxShadow='0 0 0 3px rgba(231,76,60,.18), 0 0 10px rgba(231,76,60,.55) inset'; }
      }
    }catch{
      turnoPill.textContent = '—';
      if (dot){ dot.classList.remove('open','closed'); dot.style.background=''; dot.style.boxShadow=''; }
    }
  }

  // ---------------- Footer: total (compatibilidad) ----------------
  function _getTurnoTotalEl(){
    return document.getElementById('turno-total')
        || document.getElementById('turno-total-footer')
        || document.querySelector('[data-turno-total]');
  }
  async function refreshTurnoTotalFooterLocal(){
    const el = _getTurnoTotalEl();
    if (!el) return;
    try{
      const r = await fetch('/api/turnos/ingresos', { credentials:'include' });
      const d = await r.json().catch(()=> ({}));
      el.textContent = fmtARS(d?.total || 0);
    }catch{}
  }
  function bumpTurnoTotal(){
    try{
      if (typeof window.refreshTurnoTotalFooter === 'function') window.refreshTurnoTotalFooter();
      else refreshTurnoTotalFooterLocal();
    }catch{}
  }
  let _turnoTotalTimer = null;
  function startTurnoTotalTickerLocal(){
    if (_turnoTotalTimer) clearInterval(_turnoTotalTimer);
    bumpTurnoTotal();
    _turnoTotalTimer = setInterval(bumpTurnoTotal, 2000);
  }

  // ---------------- Abrir / Cerrar turno (sin cambiar firmas) ----------------
  async function openTurno(){
    try{
      const r = await fetchJSON('/api/turnos/abrir', { method:'POST' });
      showToast('Turno abierto');
      turnoState.abierto = true;
      turnoState.id = r?.turno?.id ?? turnoState.id ?? null;
      turnoState.inicio_at = r?.turno?.inicio_at_local || r?.turno?.inicio_at || new Date().toISOString();
      refreshTurnoPill();
      bumpTurnoTotal();
      await refreshTurnoStatus();
      refreshUserPanelTotalsNow(); // si panel abierto, impacta al toque
    }catch(e){
      console.error('openTurno error', e);
      showToast('No se pudo abrir el turno');
      await refreshTurnoStatus();
    }
  }

  async function closeTurno(){
    try{
      const r = await fetchJSON('/api/turnos/cerrar', { method:'POST' });
      const totalCierre = r?.cierre?.total ?? 0;
      showToast('Turno cerrado. Total: ' + fmtMoney(totalCierre));
      turnoState.abierto = false;
      turnoState.id = null;
      turnoState.inicio_at = null;
      refreshTurnoPill();
      bumpTurnoTotal();
      await refreshTurnoStatus();
      refreshUserPanelTotalsNow();
    }catch(e){
      console.error('closeTurno error', e);
      showToast('No se pudo cerrar el turno');
      await refreshTurnoStatus();
    }
  }

  // ---------------- Totales reales desde backend ----------------
  async function fetchIngresosTotal(){
    try{
      const r = await fetch('/api/turnos/ingresos', { credentials:'include' });
      const d = await r.json().catch(()=> ({}));
      return Number(d?.total || 0);
    }catch{ return 0; }
  }

  /** Intenta obtener el desglose real del backend:
   *  1) /api/turnos/ingresos/detalle  -> { efectivo, debito, qr, otros?, total }
   *  2) /api/turnos/ingresos?detalle=1
   *  3) /api/turnos/resumen
   *  4) fallback: computeTurnoResumenLocal(inicioTurnoISO)
   */
  async function fetchIngresosDetalle(inicioTurnoISO){
    const tryParse = (d) => {
      if (!d) return null;
      const keys = Object.keys(d).reduce((acc,k)=>{ acc[k.toLowerCase()] = d[k]; return acc; }, {});
      const m = {
        efectivo: Number(keys.efectivo ?? keys.cash ?? 0),
        debito:   Number(keys.debito   ?? keys.tarjeta ?? keys.debit ?? 0),
        qr:       Number(keys.qr       ?? keys.mercadopago ?? keys.mp ?? 0),
        otros:    Number(keys.otros    ?? keys.other ?? 0),
        total:    Number(keys.total    ?? 0),
      };
      const suma = m.efectivo + m.debito + m.qr + m.otros;
      if (!m.total && suma) m.total = suma;
      return m;
    };

    // 1
    try{
      const r = await fetch('/api/turnos/ingresos/detalle', { credentials:'include' });
      if (r.ok){
        const d = await r.json().catch(()=> ({}));
        const m = tryParse(d);
        if (m) return m;
      }
    }catch{}

    // 2
    try{
      const r = await fetch('/api/turnos/ingresos?detalle=1', { credentials:'include' });
      if (r.ok){
        const d = await r.json().catch(()=> ({}));
        const m = tryParse(d);
        if (m) return m;
      }
    }catch{}

    // 3
    try{
      const r = await fetch('/api/turnos/resumen', { credentials:'include' });
      if (r.ok){
        const d = await r.json().catch(()=> ({}));
        const m = tryParse(d);
        if (m) return m;
      }
    }catch{}

    // 4 fallback local
    const loc = computeTurnoResumenLocal(inicioTurnoISO);
    return { efectivo: loc.efectivo, debito: loc.debito, qr: loc.qr, otros: loc.otros, total: loc.total };
  }

  // ---------------- Modal centrado (Panel usuario + Gate admin) ----------------
  let userModal = null;
  let _userPanelTimer = null; // auto-refresh del total REAL mientras el panel está abierto

  function ensureModalStyles(){
    if (document.getElementById('user-modal-styles')) return;
    const style = document.createElement('style'); style.id = 'user-modal-styles';
    style.textContent = `
      .um-backdrop{position:fixed;inset:0;background:rgba(0,0,0,.55);backdrop-filter:blur(2px);display:flex;align-items:center;justify-content:center;z-index:1000;}
      .um-card{width:min(520px,92vw);background:#101218;color:#fff;border:1px solid rgba(255,255,255,.12);border-radius:16px;box-shadow:0 18px 60px rgba(0,0,0,.45);overflow:hidden;}
      .um-hd{display:flex;align-items:center;justify-content:space-between;padding:14px 16px;border-bottom:1px solid rgba(255,255,255,.08);}
      .um-tt{font-weight:800;font-size:16px}
      .um-badge{display:inline-flex;align-items:center;gap:8px;padding:8px 10px;border-radius:999px;border:1px solid rgba(255,255,255,.14);background:rgba(255,255,255,.06);font-weight:700}
      .um-dot{width:10px;height:10px;border-radius:50%}
      .um-bd{padding:16px;display:grid;gap:10px;}
      .um-row{display:flex;align-items:center;justify-content:space-between;padding:10px 12px;background:rgba(255,255,255,.04);border:1px solid rgba(255,255,255,.06);border-radius:12px}
      .um-k{opacity:.75}
      .um-v{font-weight:700}
      .um-total{font-size:22px;font-weight:900}
      .um-ft{display:flex;gap:10px;flex-wrap:wrap;justify-content:flex-end;padding:12px 16px;border-top:1px solid rgba(255,255,255,.08);}
      .um-btn{padding:10px 14px;border-radius:12px;border:1px solid rgba(255,255,255,.16);background:rgba(255,255,255,.08);color:#fff;font-weight:700;cursor:pointer}
      .um-btn.primary{background:#2e7d32;border-color:#2e7d32;}
      .um-btn.warn{background:#d32f2f;border-color:#d32f2f;}
      /* Admin gate */
      .ag-backdrop{position:fixed;inset:0;background:rgba(0,0,0,.55);backdrop-filter:blur(2px);display:flex;align-items:center;justify-content:center;z-index:999999;}
      .ag-card{width:min(420px,92vw);background:#12151c;color:#fff;border:1px solid rgba(255,255,255,.12);border-radius:16px;box-shadow:0 18px 60px rgba(0,0,0,.45);overflow:hidden;}
      .ag-hd{padding:14px 16px;border-bottom:1px solid rgba(255,255,255,.08);font-weight:800}
      .ag-bd{padding:16px;}
      .ag-ft{display:flex;gap:10px;justify-content:flex-end;padding:12px 16px;border-top:1px solid rgba(255,255,255,.08);}
      .ag-input{width:100%;padding:10px;border-radius:10px;border:1px solid rgba(255,255,255,.16);background:rgba(255,255,255,.06);color:#fff;}
      .ag-err{color:#ff6b6b;margin-top:6px;display:none;}
      .ag-btn{padding:10px 14px;border-radius:12px;border:1px solid rgba(255,255,255,.16);background:rgba(255,255,255,.08);color:#fff;font-weight:700;cursor:pointer}
      .ag-btn.primary{background:#2e7d32;border-color:#2e7d32;}
      /* Cierre modal */
      .cm-backdrop{position:fixed;inset:0;background:rgba(0,0,0,.55);backdrop-filter:blur(2px);display:flex;align-items:center;justify-content:center;z-index:2000;}
      .cm-card{width:min(720px,94vw);background:#101218;color:#fff;border:1px solid rgba(255,255,255,.12);border-radius:16px;box-shadow:0 18px 60px rgba(0,0,0,.45);overflow:hidden}
      .cm-hd{display:flex;align-items:center;justify-content:space-between;padding:14px 18px;border-bottom:1px solid rgba(255,255,255,.08)}
      .cm-title{font-size:18px;font-weight:900}
      .cm-bd{padding:16px;display:grid;gap:12px}
      .cm-grid{display:grid;grid-template-columns:1fr 1fr;gap:10px}
      .cm-row{display:flex;align-items:center;justify-content:space-between;padding:10px 12px;background:rgba(255,255,255,.04);border:1px solid rgba(255,255,255,.06);border-radius:12px}
      .cm-k{opacity:.8}
      .cm-v{font-weight:800}
      .cm-table{width:100%;border-collapse:separate;border-spacing:0 6px}
      .cm-table tr td{background:rgba(255,255,255,.04);border:1px solid rgba(255,255,255,.06);padding:10px 12px}
      .cm-table tr td:first-child{border-top-left-radius:10px;border-bottom-left-radius:10px}
      .cm-table tr td:last-child{text-align:right;font-weight:800;border-top-right-radius:10px;border-bottom-right-radius:10px}
      .cm-total{font-size:22px;font-weight:900}
      .cm-ft{display:flex;gap:10px;justify-content:flex-end;padding:12px 16px;border-top:1px solid rgba(255,255,255,.08)}
      .cm-btn{padding:10px 14px;border-radius:12px;border:1px solid rgba(255,255,255,.16);background:rgba(255,255,255,.08);color:#fff;font-weight:800;cursor:pointer}
      .cm-btn.primary{background:#2e7d32;border-color:#2e7d32}
      .cm-btn.danger{background:#d32f2f;border-color:#d32f2f}
    `;
    document.head.appendChild(style);
  }

  function buildUserModal(){
    ensureModalStyles();
    const backdrop = document.createElement('div'); backdrop.className = 'um-backdrop';
    backdrop.innerHTML = `
      <div class="um-card" role="dialog" aria-modal="true" aria-label="Panel de usuario">
        <div class="um-hd">
          <div class="um-tt">Panel de Usuario</div>
          <div class="um-badge"><span id="um-name">—</span><span class="um-dot" id="um-dot" style="background:#999"></span></div>
        </div>
        <div class="um-bd">
          <div class="um-row"><div class="um-k">Inicio de turno</div><div class="um-v" id="um-inicio">—</div></div>
          <div class="um-row"><div class="um-k">Transcurrido</div><div class="um-v" id="um-elapsed">—</div></div>
          <div class="um-row"><div class="um-k">Facturado</div><div class="um-v um-total" id="um-total">$ 0</div></div>
        </div>
        <div class="um-ft" id="um-actions"></div>
      </div>`;
    backdrop.addEventListener('click', (e)=>{ if (e.target === backdrop) closeUserModal(); });
    userModal = backdrop;
  }

  // ==== Total real del panel de usuario ====
  async function refreshUserPanelTotalsNow(){
    try{
      const el = document.getElementById('um-total');
      if (!el) return;
      const total = await fetchIngresosTotal();
      el.textContent = fmtARS(total);
    }catch{}
  }
  function startUserPanelAutoRefresh(){
    stopUserPanelAutoRefresh();
    refreshUserPanelTotalsNow();
    _userPanelTimer = setInterval(refreshUserPanelTotalsNow, 2000);
  }
  function stopUserPanelAutoRefresh(){
    if (_userPanelTimer){ clearInterval(_userPanelTimer); _userPanelTimer = null; }
  }

  function updateUserModal(){
    if (!userModal) return;
    document.getElementById('um-name').textContent = currentUser?.full_name || currentUser?.username || '—';
    document.getElementById('um-dot').style.background = turnoState.abierto ? '#00e676' : '#ff6b6b';
    const d = parseDBTime(turnoState.inicio_at);
    document.getElementById('um-inicio').textContent = d ? hhmmss(d) : '—';
    document.getElementById('um-total').textContent = '$ 0';

    const el = document.getElementById('um-elapsed');
    if (elapsedTick){ clearInterval(elapsedTick); elapsedTick = null; }
    const tick = ()=>{
      if (!d){ el.textContent = '—'; return; }
      const diff = ((Date.now() - d.getTime())/1000|0);
      const p=n=>String(n).padStart(2,'0');
      el.textContent = `${p(diff/3600|0)}:${p((diff%3600)/60|0)}:${p(diff%60)}`;
    };
    tick(); elapsedTick = setInterval(tick, 1000);

    const actions = document.getElementById('um-actions'); actions.innerHTML = '';
    if (turnoState.abierto){
      const btnClose = document.createElement('button'); btnClose.className='um-btn warn'; btnClose.textContent='Cerrar turno';
      btnClose.addEventListener('click', ()=> openCierreTurnoModal());
      actions.appendChild(btnClose);
    } else {
      const btnOpen = document.createElement('button'); btnOpen.className='um-btn primary'; btnOpen.textContent='Abrir turno';
      btnOpen.addEventListener('click', async ()=>{ await openTurno(); updateUserModal(); });
      actions.appendChild(btnOpen);
    }
    const btnLogout = document.createElement('button'); btnLogout.className='um-btn'; btnLogout.textContent='Cerrar sesión';
    btnLogout.addEventListener('click', async ()=>{
      const ok = await confirmDialog('Cerrar sesión','¿Deseás cerrar la sesión actual?','Cerrar sesión','Cancelar','danger');
      if (!ok) return; await doLogout();
    });
    actions.appendChild(btnLogout);
  }

  function openUserModal(){
    if (!userModal) buildUserModal();
    document.body.appendChild(userModal);
    userModal.style.display = 'flex';
    updateUserModal();
    startUserPanelAutoRefresh(); // auto-refresh del total real mientras está abierto
  }
  function closeUserModal(){
    if (!userModal) return;
    userModal.style.display = 'none';
    if (elapsedTick){ clearInterval(elapsedTick); elapsedTick = null; }
    stopUserPanelAutoRefresh();
  }

  function confirmDialog(title, message, okText='Aceptar', cancelText='Cancelar', okStyle='primary'){
    return new Promise(resolve=>{
      ensureModalStyles();
      const wrap = document.createElement('div'); wrap.className='um-backdrop';
      wrap.innerHTML = `
        <div class="ag-card" role="dialog" aria-modal="true" aria-label="${title}">
          <div class="ag-hd">${title}</div>
          <div class="ag-bd">${message}</div>
          <div class="ag-ft">
            <button class="ag-btn" id="cd-cancel">${cancelText}</button>
            <button class="ag-btn ${okStyle==='danger'?'primary':''}" id="cd-ok">${okText}</button>
          </div>
        </div>`;
      const close = (v)=>{ wrap.remove(); resolve(v); };
      wrap.addEventListener('click', e=>{ if (e.target===wrap) close(false); });
      wrap.querySelector('#cd-cancel').addEventListener('click', ()=> close(false));
      wrap.querySelector('#cd-ok').addEventListener('click', ()=> close(true));
      document.addEventListener('keydown', function esc(e){ if(e.key==='Escape'){ e.preventDefault(); close(false); document.removeEventListener('keydown', esc);} });
      document.body.appendChild(wrap);
      setTimeout(()=> wrap.querySelector('#cd-ok')?.focus(), 40);
    });
  }

  // ---------------- Admin Gate (captura) ----------------
  (function adminGate(){
    const ADMIN_PASS = 'paulos2025';
    const ADMIN_TARGET = '/admin.html';

    function openAdminPrompt(){
      ensureModalStyles();
      const wrap = document.createElement('div'); wrap.className='ag-backdrop';
      wrap.innerHTML = `
        <div class="ag-card" role="dialog" aria-modal="true" aria-label="Acceso Administrador">
          <div class="ag-hd">Acceso Administrador</div>
          <div class="ag-bd">
            <label style="display:block;margin-bottom:6px;opacity:.9">Contraseña</label>
            <input id="ag-pass" class="ag-input" type="password" placeholder="Contraseña">
            <div id="ag-err" class="ag-err">Contraseña incorrecta</div>
          </div>
          <div class="ag-ft">
            <button id="ag-cancel" class="ag-btn">Cancelar</button>
            <button id="ag-ok" class="ag-btn primary">Entrar</button>
          </div>
        </div>`;
      document.body.appendChild(wrap);
      const pass = wrap.querySelector('#ag-pass'); const err = wrap.querySelector('#ag-err');
      const close = ()=> wrap.remove();
      const go = ()=>{ if ((pass.value||'').trim()===ADMIN_PASS){ close(); window.location.href=ADMIN_TARGET; } else { err.style.display='block'; pass.focus(); pass.select(); } };
      wrap.addEventListener('click', e=>{ if (e.target===wrap) close(); });
      wrap.querySelector('#ag-cancel').addEventListener('click', close);
      wrap.querySelector('#ag-ok').addEventListener('click', go);
      pass.addEventListener('keydown', e=>{ if (e.key==='Enter') go(); if (e.key==='Escape') close(); });
      setTimeout(()=> pass.focus(), 50);
    }

    document.addEventListener('click', (e)=>{
      const link = e.target.closest('a[href="/admin"], a[href="/admin.html"], #btn-admin, [data-admin]');
      if (!link) return;
      e.preventDefault();
      e.stopPropagation();
      if (typeof e.stopImmediatePropagation==='function') e.stopImmediatePropagation();
      openAdminPrompt();
    }, true);
  })();

  // ---------------- Eventos UI ----------------
  btnUser?.addEventListener('click', openUserModal);

// Fuerza que #btn-cerrar-turno abra el modal de cierre
document.addEventListener('click', (e)=>{
  if (e.target && e.target.id === 'btn-cerrar-turno'){
    e.preventDefault();
    e.stopPropagation();
    openCierreTurnoModal();
  }
}, true);


  // ---------------- Pollers ----------------
  function startPollers(){ stopPollers(); pollTimer = setInterval(async()=>{ await refreshTurnoStatus(); }, 15000); }
  function stopPollers(){ if (pollTimer){ clearInterval(pollTimer); pollTimer=null; } }
  function stopTurnoTimer(){ if (elapsedTick){ clearInterval(elapsedTick); elapsedTick=null; } }

  // ---------------- Expose & Init ----------------
  window.guard = {
    get user(){ return currentUser; },
    get turno(){ return { ...turnoState }; },
    get ingresos(){ return ingresosTurno; },
    doLogin, doLogout, openTurno, closeTurno
  };

  document.addEventListener('DOMContentLoaded', ()=>{
    loginOverlay = document.getElementById('login-overlay');
    loginUser    = document.getElementById('login-user');
    loginPass    = document.getElementById('login-pass');
    btnLogin     = document.getElementById('btn-login');
    loginErr     = document.getElementById('login-error');

    btnLogin?.addEventListener('click', (ev)=>{ ev.preventDefault(); doLogin(); });
    loginPass?.addEventListener('keydown', (ev)=>{ if (ev.key==='Enter'){ ev.preventDefault(); doLogin(); } });

    checkSession();
    startTurnoTotalTickerLocal(); // compat footer
  });
})();

// ===== Helpers locales (fuera IIFE) =====
function _parseDateSafe(s){
  if (!s) return null;
  try{
    const iso = s.includes('T') ? s : s.replace(' ', 'T');
    const d = new Date(iso);
    return isNaN(d) ? null : d;
  }catch{ return null; }
}
function _loadAllTicketsLocal(){
  try{
    if (typeof window.loadAllTickets === 'function') return window.loadAllTickets();
    const raw = localStorage.getItem('tickets');
    return raw ? JSON.parse(raw) : [];
  }catch{ return []; }
}
function computeTurnoResumenLocal(inicioTurnoISO){
  const inicio = _parseDateSafe(inicioTurnoISO);
  const fin    = new Date();
  const sum = { efectivo:0, debito:0, qr:0, otros:0, total:0, count:0 };
  const tickets = _loadAllTicketsLocal();
  for (const t of tickets){
    const fecha = _parseDateSafe(t.date);
    if (!fecha || !inicio) continue;
    if (fecha < inicio || fecha > fin) continue;
    const mode  = (t?.pay?.mode || '').toString().toLowerCase().trim();
    const total = Number(t?.total || 0);
    if (!total) continue;
    if (mode.includes('efect')) sum.efectivo += total;
    else if (mode.includes('deb')) sum.debito += total;
    else if (mode.includes('qr')) sum.qr += total;
    else sum.otros += total;
    sum.total += total;
    sum.count++;
  }
  return { ...sum, inicio, cierre: fin };
}

// ===== Modal “Cierre de caja” (real por método + fallback) =====
let _cierreModal = null;

async function openCierreTurnoModal(){
  const inicioISO = (window.guard?.turno?.inicio_at) || null;
  const userName  = (window.guard?.user?.full_name || window.guard?.user?.username || '—');

  const html = `
  <div class="cm-backdrop" id="cm-wrap">
    <div class="cm-card" role="dialog" aria-modal="true" aria-label="Cierre de caja">
      <div class="cm-hd">
        <div class="cm-title">Cierre de caja</div>
        <button id="cm-close" class="cm-btn">✕</button>
      </div>
      <div class="cm-bd">
        <div class="cm-grid">
          <div class="cm-row"><div class="cm-k">Fecha</div><div class="cm-v" id="cm-fecha">—</div></div>
          <div class="cm-row"><div class="cm-k">Usuario</div><div class="cm-v" id="cm-user">${userName}</div></div>
          <div class="cm-row"><div class="cm-k">Inicio de turno</div><div class="cm-v" id="cm-inicio">—</div></div>
          <div class="cm-row"><div class="cm-k">Cierre (ahora)</div><div class="cm-v" id="cm-cierre">—</div></div>
        </div>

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

  const close = ()=>{ modal?.remove(); };
  modal.addEventListener('click', (e)=>{ if (e.target.id === 'cm-wrap') close(); });
  modal.querySelector('#cm-close') .addEventListener('click', close);
  modal.querySelector('#cm-cancel').addEventListener('click', close);
  modal.querySelector('#cm-confirm').addEventListener('click', async ()=>{
    const ok = confirm('¿Confirmar cierre de caja? Esta acción registrará el cierre del turno.');
    if (!ok) return;
    await window.guard.closeTurno();
    close();
  });

  // Completar cabecera
  const inicio = inicioISO ? new Date((inicioISO.includes('T')?inicioISO:inicioISO.replace(' ','T'))) : null;
  const cierre = new Date();
  modal.querySelector('#cm-fecha').textContent  = inicio ? inicio.toLocaleDateString() : '—';
  modal.querySelector('#cm-inicio').textContent = inicio ? inicio.toLocaleString() : '—';
  modal.querySelector('#cm-cierre').textContent = cierre.toLocaleString();

  // === CARGAR VALORES REALES DIRECTO DEL BACKEND ===
  try {
    const r = await fetch('/api/turnos/ingresos/detalle', { credentials:'include' });
    const data = r.ok ? await r.json() : { efectivo:0, debito:0, qr:0, otros:0, total:0 };
    console.log('[cierre] detalle backend:', data);

    const fmtARS = (n)=> new Intl.NumberFormat('es-AR',{style:'currency',currency:'ARS',maximumFractionDigits:0}).format(Number(n||0));
    const set = (sel, val)=>{ const el = modal.querySelector(sel); if (el) el.textContent = fmtARS(val); };

    set('#cm-efectivo', data.efectivo || 0);
    set('#cm-debito',   data.debito   || 0);
    set('#cm-qr',       data.qr       || 0);
    if (Number(data.otros||0) > 0) {
      modal.querySelector('#cm-otros-row').style.display = '';
      set('#cm-otros', data.otros);
    }
    set('#cm-total', data.total || ((data.efectivo||0)+(data.debito||0)+(data.qr||0)+(data.otros||0)));
  } catch (e) {
    console.warn('[cierre] no pude cargar detalle backend', e);
  }
}

/** Pide el desglose al backend con 2 rutas conocidas, y si viene todo en 0, cae al cálculo local. */
async function getDetalleIngresosSmart(inicioTurnoISO){
  // intenta con detalle; si 401, pide login y reintenta
  async function _fetchDetalle(){
    const r = await fetch('/api/turnos/ingresos/detalle', { credentials:'include' });
    if (r.status === 401) throw Object.assign(new Error('UNAUTH'), { status:401 });
    if (!r.ok) throw new Error('HTTP_'+r.status);
    return r.json();
  }
  try {
    const d1 = await _fetchDetalle();
    if (validDetalle(d1)) return d1;
  } catch (e) {
    if (e?.status === 401) {
      // Mostrar overlay de login y esperar a que el usuario entre
      toggleLoginOverlay(true);
      await new Promise(resolve=>{
        const onLogged = async (ev)=>{
          // este dispatch se hace en el submit del login
          if (ev?.detail === 'logged-in') {
            document.removeEventListener('app-auth', onLogged, true);
            resolve();
          }
        };
        document.addEventListener('app-auth', onLogged, true);
      });
      // Reintentar ya logueado
      try {
        const d2 = await _fetchDetalle();
        if (validDetalle(d2)) return d2;
      } catch {}
    }
  }

  // Segundo intento compatible
  try {
    const r = await fetch('/api/turnos/ingresos?detalle=1', { credentials:'include' });
    if (r.ok) {
      const d = await r.json().catch(()=>null);
      if (validDetalle(d)) return d;
    }
  } catch {}

  // Fallback local
  return computeTurnoResumenLocal(inicioTurnoISO);
}


/** Considera “válido” si trae algún monto > 0 ó al menos trae total > 0 */
function validDetalle(x){
  if (!x || typeof x !== 'object') return false;
  const e = Number(x.efectivo||0), d = Number(x.debito||0), q = Number(x.qr||0), o = Number(x.otros||0), t = Number(x.total||0);
  return (e>0 || d>0 || q>0 || o>0 || t>0);
}

/** Carga todos los tickets confirmados del storage/local (o de tu helper global, si existe) */
function _loadAllTicketsLocal(){
  try{
    if (typeof window.loadAllTickets === 'function') return window.loadAllTickets();
    const raw = localStorage.getItem('tickets');
    return raw ? JSON.parse(raw) : [];
  }catch{ return []; }
}

/** Parser de fecha seguro (tu formato suele venir “YYYY-MM-DD HH:mm:ss”) */
function _parseDateSafe(s){
  if (!s) return null;
  try{
    const iso = s.includes('T') ? s : s.replace(' ', 'T');
    const d = new Date(iso);
    return isNaN(d) ? null : d;
  }catch{ return null; }
}

/** Resume tickets confirmados entre inicioTurno y ahora, por método de pago */
function computeTurnoResumenLocal(inicioTurnoISO){
  const inicio = _parseDateSafe(inicioTurnoISO);
  const fin    = new Date();
  const sum = { efectivo:0, debito:0, qr:0, otros:0, total:0, count:0 };
  const tickets = _loadAllTicketsLocal();
  for (const t of tickets){
    const fecha = _parseDateSafe(t.date);
    if (!fecha || !inicio) continue;
    if (fecha < inicio || fecha > fin) continue;
    const mode  = (t?.pay?.mode || '').toString().toLowerCase().trim();
    const total = Number(t?.total || 0);
    if (!total) continue;

    if (mode.includes('efect')) sum.efectivo += total;
    else if (mode.includes('deb') || mode.includes('tarj')) sum.debito += total;
    else if (mode.includes('qr') || mode.includes('mp') || mode.includes('mercado')) sum.qr += total;
    else sum.otros += total;

    sum.total += total;
    sum.count++;
  }
  return { ...sum, inicio, cierre: fin };
}


