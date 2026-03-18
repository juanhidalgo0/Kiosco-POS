// ===============================================================
// MAIN.CJS — versión FINAL para estructura con carpeta /electron
// ===============================================================

const { app, BrowserWindow, globalShortcut, screen, ipcMain, dialog, shell } = require("electron");
let FULLSCREEN_TOGGLING = false;
const { pathToFileURL } = require('url');
const path = require("path");
const { spawn } = require("child_process");
const axios = require("axios");
const fs = require("fs");
const dgram = require('dgram');
const net = require('net');

let PORT = 3000;
const IS_DEV = !app.isPackaged;

let win;
let serverProcess = null;
let LAST_SERVER_ERROR = null;
let SERVER_HOST = null;
const BEACON_PORT = Number(process.env.BEACON_PORT || 45128);

// --------------------------------------------------------------
// RUTAS BASE
// --------------------------------------------------------------
const ROOT = path.join(__dirname, "..");
const SERVER_SCRIPT = IS_DEV
  ? path.join(ROOT, "server.mjs")
  : path.join(process.resourcesPath, "app.asar.unpacked", "server.mjs");


// preload.cjs está dentro de /electron
const PRELOAD_SCRIPT = path.join(__dirname, "preload.cjs");

// error.html está en /public
const ERROR_FILE = IS_DEV
  ? path.join(__dirname, "..", "public", "error.html")
  : path.join(process.resourcesPath, "app.asar.unpacked", "public", "error.html");

// wizard.html está en /public
const WIZARD_FILE = IS_DEV
  ? path.join(__dirname, "..", "public", "wizard.html")
  : path.join(process.resourcesPath, "app.asar.unpacked", "public", "wizard.html");

// node.exe portable: en dev usa Node instalado; en producción usa el Node empaquetado en extraResources
function resolveNodeBin() {
  const portable = path.join(__dirname, "..", "node", process.platform === "win32" ? "node.exe" : "node");
  try { if (require('fs').existsSync(portable)) return portable; } catch { }
  if (app.isPackaged) return path.join(process.resourcesPath, "node", process.platform === "win32" ? "node.exe" : "node");
  return (process.env.npm_node_execpath || "node");
}
const NODE_BIN = resolveNodeBin();

// --------------------------------------------------------------
// INICIAR SERVER
// --------------------------------------------------------------
async function startServer() {
  if (serverProcess) return;

  const candidates = [3000, 3001, 3002];
  for (const p of candidates) {
    try { await axios.get(`http://localhost:${p}/health`, { timeout: 300 }); }
    catch { PORT = p; break; }
  }

  const args = IS_DEV ? [SERVER_SCRIPT] : [SERVER_SCRIPT];
  const stdio = IS_DEV ? "inherit" : "pipe";

  const CWD = IS_DEV ? ROOT : process.resourcesPath;
  serverProcess = spawn(NODE_BIN, args, {
    cwd: CWD,
    stdio,
    windowsHide: true,
    env: { ...process.env, PORT: String(PORT), RESOURCES_PATH: process.resourcesPath }
  });

  if (!IS_DEV) {
    try {
      const logFile = path.join(app.getPath('userData'), 'server.log');
      const write = (buf) => { try { require('fs').appendFileSync(logFile, String(buf)); } catch { } };
      serverProcess.stdout?.on('data', write);
      serverProcess.stderr?.on('data', write);
    } catch (_) { }
  }

  serverProcess.on("error", (err) => {
    console.log("[MAIN] ERROR al iniciar server:", err);
    try { LAST_SERVER_ERROR = err; } catch (_) { }
  });
}

// --------------------------------------------------------------
// HEALTH CHECK
// --------------------------------------------------------------
async function waitForServer(port = PORT) {
  for (let i = 1; i <= 60; i++) {
    try {
      const res = await axios.get(`http://localhost:${port}/health`);
      if (String(res.data || '').trim() === 'ok') {
        try {
          const page = await axios.get(`http://localhost:${port}/`);
          if (page.status === 200) {
            console.log("[MAIN] ✔ Servidor OK");
            return true;
          }
        } catch (_) { }
      }
    } catch (_) { }
    await new Promise(r => setTimeout(r, 250));
  }
  return false;
}

// --------------------------------------------------------------
// PREFLIGHT: detectar problemas comunes antes de cargar error.html
// --------------------------------------------------------------
async function preflightDiagnostics() {
  const issues = [];
  const portStatus = {};
  try {
    const bin = resolveNodeBin();
    try { if (!bin || !fs.existsSync(bin)) issues.push({ code: 'NODE_BIN_MISSING', msg: 'Runtime interno de Node no encontrado' }); } catch { }
  } catch { }
  try {
    const dir = app.getPath('userData');
    const test = require('path').join(dir, 'write-test.tmp');
    try { fs.writeFileSync(test, 'ok'); fs.unlinkSync(test); }
    catch (e) { issues.push({ code: 'NO_WRITE_USERDATA', msg: String(e.message || e) }); }
  } catch { }
  const ports = [3000, 3001, 3002];
  for (const p of ports) {
    try {
      const res = await axios.get(`http://localhost:${p}/health`, { timeout: 300 });
      portStatus[p] = String(res.data || '').trim() === 'ok' ? 'responding' : 'unknown';
    } catch (_) {
      await new Promise((resolve) => {
        try {
          const s = net.createServer();
          s.once('error', (err) => { portStatus[p] = (err && err.code === 'EADDRINUSE') ? 'busy' : ('error:' + String(err && err.code || 'unknown')); try { s.close(); } catch { } resolve(); });
          s.once('listening', () => { portStatus[p] = 'free'; try { s.close(); } catch { } resolve(); });
          s.listen(p, '127.0.0.1');
        } catch (e) { portStatus[p] = 'error'; resolve(); }
      });
    }
  }
  try {
    const serverExists = fs.existsSync(SERVER_SCRIPT);
    if (!serverExists) issues.push({ code: 'SERVER_SCRIPT_MISSING', msg: 'server.mjs no encontrado en recursos' });
  } catch { }
  if (!IS_DEV) {
    try {
      const logFile = require('path').join(app.getPath('userData'), 'server.log');
      if (fs.existsSync(logFile)) {
        const txt = fs.readFileSync(logFile, 'utf-8');
        if (/VCRUNTIME|MSVCP|The specified module could not be found/i.test(txt)) {
          issues.push({ code: 'VC_REDIST_MISSING', msg: 'Faltan librerías Microsoft Visual C++ Redistributable (x64)' });
        }
        if (/EADDRINUSE|listen EADDRINUSE/i.test(txt)) {
          issues.push({ code: 'PORT_IN_USE', msg: 'Puerto ocupado por otra aplicación' });
        }
      }
    } catch { }
  }
  return { issues, portStatus, platform: process.platform, arch: process.arch };
}

// --------------------------------------------------------------
// CREAR VENTANA
// --------------------------------------------------------------
function createWindow() {
  win = new BrowserWindow({
    width: 1300,
    height: 900,
    fullscreen: false,
    fullscreenable: true,
    minimizable: true,
    movable: true,
    resizable: true,
    maximizable: true,
    frame: true,
    autoHideMenuBar: true,
    webPreferences: {
      preload: PRELOAD_SCRIPT,
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  try {
    const ensureMaximized = () => {
      try {
        if (!win || win.isDestroyed()) return;
        if (FULLSCREEN_TOGGLING) return;
        if (win.isMinimized()) return;
        if (!win.isFullScreen()) {
          const d = screen.getPrimaryDisplay();
          const wa = d && d.workArea ? d.workArea : { x: 0, y: 0, width: 1920, height: 1080 };
          win.setBounds({ x: wa.x, y: wa.y, width: wa.width, height: wa.height });
          try { win.setMinimumSize(wa.width, wa.height); } catch { }
          try { if (!win.isMaximized()) win.maximize(); } catch { }
        }
      } catch { }
    };
    win.once('ready-to-show', () => {
      try { win.show(); } catch { }
      ensureMaximized();
    });
    win.on('leave-full-screen', () => {
      ensureMaximized();
    });
    // Al restaurar desde maximizado, respetar tamaño elegido por el usuario
    // Permitir minimizar normalmente; al restaurar, otros eventos (focus/show) re-maximizan
    // No forzar maximizado en resize/move; permitir botón de maximizar/restaurar
    try { screen.on('display-metrics-changed', ensureMaximized); } catch { }
    win.on('focus', () => {
      ensureMaximized();
    });
    win.on('move', () => { ensureMaximized(); });
  } catch { }

  (async () => {
    const ok = await waitForServer(PORT);

    if (!ok) {
      console.log("[MAIN] ❌ NO respondió server → cargando error.html");
      const reason = 'SERVER_NOT_RESPONDING';
      const diag = await preflightDiagnostics();
      const details = {
        port: PORT,
        isDev: IS_DEV,
        error: LAST_SERVER_ERROR ? String(LAST_SERVER_ERROR.message || LAST_SERVER_ERROR) : null,
        logFile: !IS_DEV ? require('path').join(app.getPath('userData'), 'server.log') : null
        , diag
      };
      try {
        const fileUrl = pathToFileURL(ERROR_FILE).href;
        const q = new URLSearchParams({ reason, d: encodeURIComponent(JSON.stringify(details)) }).toString();
        return win.loadURL(`${fileUrl}?${q}`);
      } catch (_) {
        return win.loadFile(ERROR_FILE);
      }
    }

    console.log("[MAIN] cargando POS…");
    const base = `http://localhost:${PORT}`;
    win.loadURL(`${base}/?api=${encodeURIComponent(base)}`);
  })();
}

// --------------------------------------------------------------
// IPC: Abrir diálogo de archivos en carpeta de backups
// --------------------------------------------------------------
function registerIPC() {
  try {
    ipcMain.on('backups:open-restore-dialog', async (event) => {
      try {
        const defaultPath = require('path').join(app.getPath('userData'), 'backups');
        try { require('fs').mkdirSync(defaultPath, { recursive: true }); } catch { }
        const browser = (win && !win.isDestroyed()) ? win : BrowserWindow.getFocusedWindow();
        const res = await dialog.showOpenDialog(browser, {
          title: 'Seleccionar backup',
          defaultPath,
          properties: ['openFile'],
          filters: [{ name: 'SQLite', extensions: ['sqlite'] }]
        });
        if (res.canceled || !Array.isArray(res.filePaths) || !res.filePaths[0]) {
          try { event.sender.send('backups:selected', null); } catch { }
          return;
        }
        const p = res.filePaths[0];
        let dataB64 = null;
        try { dataB64 = require('fs').readFileSync(p).toString('base64'); } catch { }
        const payload = (dataB64 && p) ? { name: require('path').basename(p), data_base64: dataB64 } : null;
        try { event.sender.send('backups:selected', payload); } catch { }
      } catch {
        try { event.sender.send('backups:selected', null); } catch { }
      }
    });
  } catch { }
  try {
    ipcMain.on('caja-cierre:generate-pdf', async (event, payload) => {
      try {
        const html = payload && typeof payload.html === 'string' ? payload.html : '';
        if (!html) return;
        const rawName = payload && typeof payload.filename === 'string' && payload.filename ? payload.filename : 'CierreCaja';
        const safeBase = String(rawName).replace(/[<>:"/\\|?*]+/g, '').replace(/\s+/g, '-');
        const dir = path.join(app.getPath('userData'), 'CierresDeCaja');
        try { fs.mkdirSync(dir, { recursive: true }); } catch { }
        const fileName = safeBase.toLowerCase().endsWith('.pdf') ? safeBase : safeBase + '.pdf';
        const outPath = path.join(dir, fileName);
        const skipFolderOpen = !!(payload && payload.skipFolderOpen);
        const pdfWin = new BrowserWindow({
          show: false,
          webPreferences: {
            contextIsolation: true,
            nodeIntegration: false
          }
        });
        pdfWin.loadURL('data:text/html;charset=utf-8,' + encodeURIComponent(html));
        pdfWin.webContents.on('did-finish-load', async () => {
          try {
            const data = await pdfWin.webContents.printToPDF({
              marginsType: 1,
              printBackground: true,
              printSelectionOnly: false,
              landscape: false,
              pageSize: 'A4'
            });
            let wrote = false;
            try { fs.writeFileSync(outPath, data); wrote = true; } catch (e) { }
            if (!skipFolderOpen) {
              try { shell.showItemInFolder(outPath); } catch (e) { }
            }
            try {
              event.sender.send('caja-cierre:pdf-done', {
                ok: wrote,
                path: outPath
              });
            } catch (e) { }
          } catch (e) {
            try {
              event.sender.send('caja-cierre:pdf-done', {
                ok: false,
                error: String(e && e.message || e)
              });
            } catch (_) { }
          }
          try { pdfWin.close(); } catch (e) { }
        });
      } catch (e) { }
    });
  } catch { }
  try {
    ipcMain.on('caja-cierre:open-folder', (event, payload) => {
      try {
        const rawName = payload && typeof payload.filename === 'string' && payload.filename ? payload.filename : 'CierreCaja';
        const safeBase = String(rawName).replace(/[<>:"/\\|?*]+/g, '').replace(/\s+/g, '-');
        const dir = path.join(app.getPath('userData'), 'CierresDeCaja');
        const fileName = safeBase.toLowerCase().endsWith('.pdf') ? safeBase : safeBase + '.pdf';
        const outPath = path.join(dir, fileName);
        let targetPath = outPath;
        try {
          if (!fs.existsSync(outPath) && fs.existsSync(dir)) {
            targetPath = dir;
          }
        } catch (e) { }
        try { shell.showItemInFolder(targetPath); } catch (e) { }
      } catch (e) { }
    });
  } catch { }
  try {
    ipcMain.on('caja-cierre:open-folder', () => {
      try {
        const dir = path.join(app.getPath('userData'), 'CierresDeCaja');
        try { fs.mkdirSync(dir, { recursive: true }); } catch (e) { }
        try { shell.openPath(dir); } catch (e) { }
      } catch (e) { }
    });
  } catch { }
  try {
    ipcMain.on('fullscreen:toggle', () => {
      try {
        if (win && !win.isDestroyed()) {
          const wasFull = win.isFullScreen();
          FULLSCREEN_TOGGLING = true;
          win.setFullScreen(!wasFull);
          setTimeout(() => {
            FULLSCREEN_TOGGLING = false;
            if (wasFull) {
              try { if (!win.isMaximized()) win.maximize(); } catch { }
            }
          }, 150);
        }
      } catch (e) { }
    });
  } catch { }
}

async function createWindowRemote(host) {
  win = new BrowserWindow({
    width: 1300,
    height: 900,
    fullscreen: false,
    fullscreenable: true,
    minimizable: true,
    movable: true,
    resizable: true,
    maximizable: true,
    frame: true,
    autoHideMenuBar: true,
    webPreferences: {
      preload: PRELOAD_SCRIPT,
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  try {
    const ensureMaximized = () => {
      try {
        if (!win || win.isDestroyed()) return;
        if (FULLSCREEN_TOGGLING) return;
        if (win.isMinimized()) return;
        if (!win.isFullScreen()) {
          const d = screen.getPrimaryDisplay();
          const wa = d && d.workArea ? d.workArea : { x: 0, y: 0, width: 1920, height: 1080 };
          win.setBounds({ x: wa.x, y: wa.y, width: wa.width, height: wa.height });
          try { win.setMinimumSize(wa.width, wa.height); } catch { }
          try { if (!win.isMaximized()) win.maximize(); } catch { }
        }
      } catch { }
    };
    win.once('ready-to-show', () => {
      try { win.show(); } catch { }
      ensureMaximized();
    });
    win.on('leave-full-screen', () => {
      ensureMaximized();
    });
    // Al restaurar desde maximizado, respetar tamaño elegido por el usuario
    // Permitir minimizar normalmente; al restaurar, otros eventos (focus/show) re-maximizan
    // No forzar maximizado en resize/move; permitir botón de maximizar/restaurar
    try { screen.on('display-metrics-changed', ensureMaximized); } catch { }
    win.on('focus', () => {
      ensureMaximized();
    });
    win.on('move', () => { ensureMaximized(); });
  } catch { }
  let ok = false;
  try {
    const res = await axios.get(`${host.replace(/\/$/, '')}/health`, { timeout: 1000 });
    ok = String(res.data || '').trim() === 'ok';
  } catch (_) { ok = false; }
  if (!ok) {
    try { console.log('[MAIN] Remote host no responde, fallback requerido:', host); } catch { }
    return false;
  }
  const base = host.replace(/\/$/, '');
  win.loadURL(`${base}/?api=${encodeURIComponent(base)}`);
  return true;
}

// --------------------------------------------------------------
// WIZARD DE CONEXIÓN (HTML inline, sin archivos extra)
// --------------------------------------------------------------
async function showConnectWizard() {
  const wizard = new BrowserWindow({
    width: 900,
    height: 720,
    resizable: false,
    frame: true,
    autoHideMenuBar: true,
    webPreferences: { contextIsolation: true, nodeIntegration: false }
  });

  try {
    const fileUrl = pathToFileURL(WIZARD_FILE).href;
    await wizard.loadURL(fileUrl);
  } catch (_) {
    await wizard.loadFile(WIZARD_FILE);
  }

  wizard.webContents.on('will-navigate', async (ev, urlStr) => {
    if (!urlStr.startsWith('action://')) return;
    ev.preventDefault();
    try {
      const u = new URL(urlStr);
      const act = u.hostname; // start-local / discover / connect
      if (act === 'start-local') {
        await startServer();
        createWindow();
        wizard.close();
      } else if (act === 'discover') {
        const host = await discoverServer(1800);
        if (host) {
          const ok = await createWindowRemote(host);
          if (ok) { wizard.close(); return; }
        }
        wizard.webContents.executeJavaScript("window.updateStatus('No se encontró servidor en la red. Podés iniciar el local.', true)");
      } else if (act === 'connect') {
        const host = u.searchParams.get('host') || '';
        if (!host) {
          wizard.webContents.executeJavaScript("window.updateStatus('Ingresá la dirección (ej: http://192.168.1.10:3000)', true)");
          return;
        }
        const ok = await createWindowRemote(host);
        if (ok) { wizard.close(); return; }
        wizard.webContents.executeJavaScript("window.updateStatus('No se pudo conectar. Verificá la dirección o iniciá servidor local.', true)");
      }
    } catch (e) {
      try { wizard.webContents.executeJavaScript(`window.updateStatus('Error: ${String(e.message || e).replace(/'/g, "\\'")}', true)`); } catch { }
    }
  });
}

// --------------------------------------------------------------
// AUTO-DESCUBRIMIENTO LAN por beacon UDP
// --------------------------------------------------------------
async function discoverServer(timeoutMs = 1500) {
  return new Promise((resolve) => {
    let resolved = false;
    try {
      const sock = dgram.createSocket('udp4');
      sock.on('message', async (msg) => {
        if (resolved) return;
        try {
          const json = JSON.parse(String(msg || ''));
          if (json && json.app === 'KioscoPOS' && json.ip && json.port) {
            const host = `http://${json.ip}:${json.port}`;
            try {
              const r = await axios.get(`${host}/health`, { timeout: 500 });
              if (String(r.data || '').trim() === 'ok') {
                resolved = true; sock.close();
                return resolve(host);
              }
            } catch (_) { }
          }
        } catch (_) { }
      });
      sock.on('error', () => { try { sock.close(); } catch { } });
      sock.bind(BEACON_PORT, () => { });
    } catch (_) { }
    setTimeout(() => { if (!resolved) resolve(null); }, timeoutMs);
  });
}

// --------------------------------------------------------------
// CICLO DE VIDA
// --------------------------------------------------------------
app.whenReady().then(async () => {
  try { registerIPC(); } catch { }
  try {
    if (process.env.KIOSCO_SERVER_HOST) SERVER_HOST = String(process.env.KIOSCO_SERVER_HOST);
    const cfgPath = path.join(app.getPath('userData'), 'kiosco-config.json');
    if (!SERVER_HOST && fs.existsSync(cfgPath)) {
      try {
        const raw = fs.readFileSync(cfgPath, 'utf-8');
        const json = JSON.parse(raw);
        if (json && json.server_host) SERVER_HOST = String(json.server_host);
      } catch (_) { }
    }
    const isRemote = SERVER_HOST && !/localhost|127\.0\.0\.1/i.test(SERVER_HOST);
    if (isRemote) {
      const ok = await createWindowRemote(SERVER_HOST);
      if (!ok) {
        await showConnectWizard();
      }
    } else {
      await showConnectWizard();
    }
  } catch (_) {
    startServer();
    createWindow();
  }

  try {
    globalShortcut.register('F11', () => {
      try {
        if (win && !win.isDestroyed()) {
          const wasFull = win.isFullScreen();
          FULLSCREEN_TOGGLING = true;
          win.setFullScreen(!wasFull);
          setTimeout(() => {
            FULLSCREEN_TOGGLING = false;
            if (wasFull) {
              try { if (!win.isMaximized()) win.maximize(); } catch { }
            }
          }, 150);
        }
      } catch { }
    });
  } catch (_) { }

  app.on("activate", () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow();
    }
  });
});

app.on("window-all-closed", () => {
  if (!IS_DEV && process.platform !== "darwin") {
    app.quit();
  }
});

app.on("before-quit", () => {
  if (serverProcess) {
    try { serverProcess.kill(); } catch { }
  }
});
app.on('will-quit', () => {
  try { globalShortcut.unregisterAll(); } catch { }
});
