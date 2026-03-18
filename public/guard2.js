// ============================================================================
// GUARD.JS — VERSIÓN FINAL DEFINITIVA PARA TU POS
// 100% COMPATIBLE CON:
//  - /api/auth/me
//  - /api/auth/login
//  - /api/auth/logout
//  - /api/turnos/abrir
//  - /api/turnos/cerrar
//  - /api/turnos/status
//  - window.openCierrePanel
// ============================================================================

(async function () {
  console.log("%c[GUARD] Inicializando guard.js FINAL", "color:#4ade80;font-weight:bold;");

  // ============================================================================
  // ESTADO GLOBAL
  // ============================================================================
  let currentUser = null;
  let turnoState = null;
  let sessionActive = false;
  let turnoInterval = null;

  // LOGIN UI ELEMENTS
  const loginOverlay = document.getElementById("login-overlay");
  const loginUser = document.getElementById("login-user");
  const loginPass = document.getElementById("login-pass");
  const btnLogin = document.getElementById("btn-login");

  // BOTÓN USUARIO ARRIBA
  const btnUser = document.getElementById("btn-user");

  // ============================================================================
  // FETCH JSON CON COOKIES
  // ============================================================================
  async function fetchJSON(url, opts = {}) {
    const res = await fetch(url, {
      method: opts.method || "GET",
      credentials: "include", // 🔥 OBLIGATORIO
      headers: {
        "Content-Type": "application/json"
      },
      body: opts.body ? JSON.stringify(opts.body) : null
    });

    try {
      return await res.json();
    } catch (err) {
      return { ok: false, error: "Respuesta inválida del servidor" };
    }
  }

  // ============================================================================
  // LOGIN
  // ============================================================================
  function openLogin() {
    loginOverlay.style.display = "flex";
    try { loginOverlay.classList.add('modal-class'); } catch { }
    try { loginOverlay.style.zIndex = "2147483647"; } catch { }
    try {
      const bd = loginOverlay.querySelector('.modal-backdrop');
      if (bd) {
        bd.style.zIndex = '2147483645';
        bd.style.display = 'block';
        bd.style.pointerEvents = 'auto';
        if (!bd.dataset.bound) {
          bd.dataset.bound = '1';
          bd.addEventListener('click', () => closeLogin(), { capture: true });
        }
      }
      const card = document.getElementById('login-card');
      if (card) card.style.zIndex = '2147483646';
    } catch { }
    try {
      const tm = document.getElementById('tickets-modal');
      if (tm) { tm.classList.add('hidden'); tm.style.display = 'none'; tm.setAttribute('aria-hidden', 'true'); }
    } catch { }
    try { const m = document.getElementById('user-mini-panel'); if (m) m.remove(); } catch { }
    loginUser.focus();
  }

  function closeLogin() {
    loginOverlay.style.display = "none";
    try { const bd = loginOverlay.querySelector('.modal-backdrop'); if (bd) { bd.style.pointerEvents = 'none'; bd.style.display = 'none'; } } catch { }
    try { document.body.classList.remove('modal-open'); document.documentElement.classList.remove('modal-open'); } catch { }
    try { document.body.style.pointerEvents = ''; document.documentElement.style.pointerEvents = ''; } catch { }
    try { document.querySelectorAll('.modal-backdrop,.pos-pay-backdrop,.um-backdrop').forEach(el => { el.style.display = 'none'; el.style.pointerEvents = 'none'; }); } catch { }
    try { window.unfreezeUI?.(); } catch { }
  }

  function setupLoginEvents() {
    if (!btnLogin) return;

    btnLogin.onclick = async () => {
      const username = loginUser.value.trim().toUpperCase();
      const password = loginPass.value.trim();

      if (!username || !password) return;

      const r = await fetchJSON("/api/auth/login", {
        method: "POST",
        body: { username, password }
      });

      if (!r.ok || !r.user) {
        document.getElementById("login-error").style.display = "block";
        return;
      }

      currentUser = r.user;
      sessionActive = true;

      closeLogin();
      await refreshUserStatus();
      await refreshTurnoStatus();
    };
    try { loginUser.addEventListener('input', () => { loginUser.value = (loginUser.value || '').toUpperCase(); }); } catch { }
  }

  // ============================================================================
  // REFRESCAR ESTADOS
  // ============================================================================
  async function refreshUserStatus() {
    const r = await fetchJSON("/api/auth/me");
    if (r?.user) {
      currentUser = r.user;
      sessionActive = true;
    } else {
      currentUser = null;
      sessionActive = false;
    }
    updateUserAreaUI();
  }

  async function refreshTurnoStatus() {
    const r = await fetchJSON("/api/turnos/status");

    if (r?.turno) {
      turnoState = r.turno;
      startTurnoLiveClock();
    } else {
      turnoState = null;
      stopTurnoLiveClock();
    }

    updateUserAreaUI();
  }

  // ----------------------------------------------------------------------------
  // TIEMPO EN VIVO DEL TURNO
  // ----------------------------------------------------------------------------
  function startTurnoLiveClock() {
    stopTurnoLiveClock();
    if (!turnoState?.abierto) return;

    turnoInterval = setInterval(() => {
      const el = document.getElementById("up-tiempo");
      if (el) el.textContent = calcularTiempo(turnoState.inicio_at);
    }, 1000);
  }

  function stopTurnoLiveClock() {
    if (turnoInterval) clearInterval(turnoInterval);
  }

  function calcularTiempo(ts) {
    const diff = (Date.now() - new Date(ts).getTime()) / 1000;
    const h = Math.floor(diff / 3600);
    const m = Math.floor((diff % 3600) / 60);
    return `${h}h ${m}m`;
  }

  // ============================================================================
  // MINI PANEL DE USUARIO
  // ============================================================================
  function openUserMiniPanel() {
    const modal = window.ensurePanel();
    modal.classList.remove("hidden");
    modal.style.display = "flex";
    try { window.openPanel?.(modal); } catch { }

    modal.querySelector("#up-usuario-name").textContent =
      ((currentUser?.full_name || currentUser?.username || "—") + "").toUpperCase();

    modal.querySelector("#up-inicio").textContent =
      turnoState?.inicio || "—";

    modal.querySelector("#up-tiempo").textContent = turnoState?.abierto
      ? calcularTiempo(turnoState.inicio_at)
      : "—";

    modal.querySelector("#up-close").onclick = () => {
      try { window.closePanel?.(modal); } catch { }
      try { window.unfreezeUI?.(); } catch { }
      try { document.body.classList.remove('modal-open'); document.documentElement.classList.remove('modal-open'); } catch { }
      try { document.body.style.pointerEvents = ''; document.documentElement.style.pointerEvents = ''; } catch { }
      try { document.querySelectorAll('.modal-backdrop,.pos-pay-backdrop,.um-backdrop').forEach(el => { el.style.display = 'none'; el.style.pointerEvents = 'none'; }); } catch { }
    };

    modal.querySelector("#up-logout").onclick = doLogout;

    const btnTurno = modal.querySelector("#up-toggle-turno");

    if (turnoState?.abierto) {
      btnTurno.textContent = "Cerrar turno";
      btnTurno.onclick = () => {
        if (typeof window.openCierrePanel === "function") {
          try { window.closePanel?.(modal); } catch { }
          window.openCierrePanel();
        }
      };
    } else {
      btnTurno.textContent = "Abrir turno";
      btnTurno.onclick = async () => {
        const r = await fetch("/api/turnos/abrir", {
          method: "POST",
          credentials: "include"
        });
        await refreshTurnoStatus();
        openUserMiniPanel();
      };
    }
  }

  // ============================================================================
  // LOGOUT
  // ============================================================================
  async function doLogout() {
    await fetchJSON("/api/auth/logout", { method: "POST" });

    currentUser = null;
    turnoState = null;
    sessionActive = false;

    stopTurnoLiveClock();
    updateUserAreaUI();

    openLogin();
  }

  // ============================================================================
  // BOTÓN USUARIO DEL HEADER
  // ============================================================================
  function setupButtonUserEvents() {
    btnUser.onclick = () => {
      if (!sessionActive) {
        openLogin();
        return;
      }
      openUserMiniPanel();
    };
  }

  // ============================================================================
  // UI DEL HEADER (PILL + NOMBRE)
  // ============================================================================
  function updateUserAreaUI() {
    const nameEl = document.getElementById("user-name");
    const pillEl = document.getElementById("turno-pill");

    if (!sessionActive || !currentUser) {
      nameEl.textContent = "INICIAR SESIÓN";
      pillEl.textContent = "Sin turno";
      pillEl.style.background = "#dc2626"; // 🔴 rojo apagado
      btnUser.classList.remove("hidden");
      return;
    }

    nameEl.textContent = "TURNO DE: " + ((currentUser.full_name || currentUser.username || "") + "").toUpperCase();

    if (turnoState?.abierto) {
      pillEl.textContent = "Turno abierto";
      pillEl.style.background = "#059669"; // 🟢 verde
    } else {
      pillEl.textContent = "Turno cerrado";
      pillEl.style.background = "#dc2626"; // 🔴 rojo
    }
  }

  // ============================================================================
  // ESC PARA CERRAR MINI PANEL
  // ============================================================================
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") {
      const m = document.getElementById('user-mini-panel');
      if (m) { try { window.closePanel?.(m); } catch { } }
      try { window.unfreezeUI?.(); } catch { }
      try { document.body.classList.remove('modal-open'); document.documentElement.classList.remove('modal-open'); } catch { }
      try { document.body.style.pointerEvents = ''; document.documentElement.style.pointerEvents = ''; } catch { }
      try { document.querySelectorAll('.modal-backdrop,.pos-pay-backdrop,.um-backdrop').forEach(el => { el.style.display = 'none'; el.style.pointerEvents = 'none'; }); } catch { }
      if (loginOverlay && loginOverlay.style.display !== 'none') {
        closeLogin();
      }
    }
  });

  try {
    window.closeUserMiniPanel = function () {
      const m = document.getElementById('user-mini-panel');
      if (m) { try { window.closePanel?.(m); } catch { } }
    };
  } catch { }

  // ============================================================================
  // INICIALIZACIÓN FINAL
  // ============================================================================
  await refreshUserStatus();
  await refreshTurnoStatus();

  setupLoginEvents();
  setupButtonUserEvents();

})();
