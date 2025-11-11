// =======================================================
// server.js – POS Maxikiosco Paulos (admin productos + usuarios + ventas)
// =======================================================

import express from 'express';
import Database from 'better-sqlite3';
import path from 'path';
import fs from 'fs';
import os from 'os';
import cookieParser from 'cookie-parser';
import bcrypt from 'bcryptjs';
import crypto from 'crypto';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname  = path.dirname(__filename);

// ====================== Static/public ======================
const projectRoot = path.resolve(__dirname, '.');
const publicDir   = path.join(projectRoot, 'public');

const app = express();
app.use(express.json());
app.use(cookieParser(process.env.COOKIE_SECRET || 'supersecret-signed-cookie'));
app.use(express.static(publicDir));

// Pages (rutas limpias)
app.get('/', (_req, res) => res.sendFile(path.join(publicDir, 'index.html')));
app.get('/admin', (_req, res) => res.sendFile(path.join(publicDir, 'admin.html')));
app.get('/admin.html', (_req, res) => res.sendFile(path.join(publicDir, 'admin.html')));
app.get('/historial', (_req, res) => res.sendFile(path.join(publicDir, 'historial.html')));
app.get('/historial.html', (_req, res) => res.sendFile(path.join(publicDir, 'historial.html')));
app.get('/users', (_req, res) => res.sendFile(path.join(publicDir, 'users.html')));
app.get('/users.html', (_req, res) => res.sendFile(path.join(publicDir, 'users.html')));
app.get('/health', (_req, res) => res.send('ok'));

// ====================== DB ======================
const appName     = 'PedidosPaulos';
const userDataDir = path.join(os.homedir(), 'AppData', 'Roaming', appName);
if (!fs.existsSync(userDataDir)) fs.mkdirSync(userDataDir, { recursive: true });
const dbPathUser  = path.join(userDataDir, 'kiosco.sqlite');

try {
  if (!fs.existsSync(dbPathUser)) {
    const template = path.join(projectRoot, 'data', 'kiosco.sqlite');
    if (fs.existsSync(template)) fs.copyFileSync(template, dbPathUser);
    else fs.writeFileSync(dbPathUser, '');
  }
} catch (e) {
  console.error('No se pudo preparar la DB:', e);
}

const db = new Database(dbPathUser);
db.pragma('foreign_keys = ON');
db.pragma('journal_mode = WAL');

// -------- Helpers esquema --------
function columnsOf(table){
  try { return db.prepare(`PRAGMA table_info(${table})`).all().map(c => c.name); }
  catch { return []; }
}
function hasColumn(table, col){
  try { return columnsOf(table).includes(col); }
  catch { return false; }
}
function likeQ(q){ q = (q || '').trim(); return `%${q.replace(/[%_]/g, m => '\\' + m)}%`; }

// -------- Esquema mínimo --------
db.exec(`
  CREATE TABLE IF NOT EXISTS productos (
    id         INTEGER PRIMARY KEY AUTOINCREMENT,
    codigo     TEXT UNIQUE,
    nombre     TEXT NOT NULL,
    precio     REAL NOT NULL DEFAULT 0,
    activo     INTEGER NOT NULL DEFAULT 1,
    created_at TEXT DEFAULT (datetime('now')),
    updated_at TEXT
  );

  CREATE TABLE IF NOT EXISTS inventario (
    producto_id  INTEGER PRIMARY KEY,
    stock_actual REAL NOT NULL DEFAULT 0,
    FOREIGN KEY (producto_id) REFERENCES productos(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS users (
    id            INTEGER PRIMARY KEY AUTOINCREMENT,
    username      TEXT NOT NULL UNIQUE,
    full_name     TEXT NOT NULL,
    role          TEXT NOT NULL CHECK (role IN ('admin','empleado')),
    password_hash TEXT NOT NULL,
    created_at    TEXT DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS turnos (
    id        INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id   INTEGER NOT NULL,
    inicio_at TEXT NOT NULL DEFAULT (datetime('now')),
    fin_at    TEXT,
    FOREIGN KEY (user_id) REFERENCES users(id)
  );

  CREATE TABLE IF NOT EXISTS ventas (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    fecha       TEXT DEFAULT (datetime('now')),
    total       REAL NOT NULL DEFAULT 0,
    metodo_pago TEXT NOT NULL DEFAULT 'efectivo',
    user_id     INTEGER,
    turno_id    INTEGER,
    created_at  TEXT,
    FOREIGN KEY (user_id)  REFERENCES users(id),
    FOREIGN KEY (turno_id) REFERENCES turnos(id)
  );

  CREATE TABLE IF NOT EXISTS venta_items (
    id           INTEGER PRIMARY KEY AUTOINCREMENT,
    venta_id     INTEGER NOT NULL,
    producto_id  INTEGER NOT NULL,
    cantidad     REAL NOT NULL DEFAULT 1,
    precio_unit  REAL NOT NULL DEFAULT 0,
    subtotal     REAL NOT NULL DEFAULT 0,
    FOREIGN KEY (venta_id)    REFERENCES ventas(id)    ON DELETE CASCADE,
    FOREIGN KEY (producto_id) REFERENCES productos(id) ON DELETE CASCADE
  );

  CREATE INDEX IF NOT EXISTS idx_productos_nombre  ON productos(nombre);
  CREATE INDEX IF NOT EXISTS idx_productos_codigo  ON productos(codigo);
  CREATE INDEX IF NOT EXISTS idx_venta_items_venta ON venta_items(venta_id);
  CREATE INDEX IF NOT EXISTS idx_ventas_user_id    ON ventas(user_id);
  CREATE INDEX IF NOT EXISTS idx_ventas_turno_id   ON ventas(turno_id);
`);

// Auto-fix columnas antiguas
try {
  if (!hasColumn('ventas','fecha')) {
    db.exec(`ALTER TABLE ventas ADD COLUMN fecha TEXT`);
    console.log('🛠️  Se agregó columna "fecha" a ventas');
  }
  const viCols = columnsOf('venta_items');
  if (!viCols.includes('precio_unit') && !viCols.includes('precio_unitario')) {
    db.exec(`ALTER TABLE venta_items ADD COLUMN precio_unit REAL NOT NULL DEFAULT 0`);
    console.log('🛠️  Se agregó columna "precio_unit" a venta_items');
  }
  if (!viCols.includes('subtotal')) {
    db.exec(`ALTER TABLE venta_items ADD COLUMN subtotal REAL NOT NULL DEFAULT 0`);
    console.log('🛠️  Se agregó columna "subtotal" a venta_items');
  }
} catch (e) {
  console.warn('Auto-fix de esquema:', e?.message || e);
}

// -------- Seed usuarios base --------
(function ensureBaseUsers(){
  try {
    const haveAdmin = db.prepare("SELECT 1 FROM users WHERE username='admin'").get();
    if (!haveAdmin) {
      const adminHash = bcrypt.hashSync('admin123', 10);
      db.prepare('INSERT INTO users (username, full_name, role, password_hash) VALUES (?,?,?,?)')
        .run('admin', 'Administrador', 'admin', adminHash);
      console.log('👑 Admin creado: admin / admin123');
    }
    const haveEmp = db.prepare("SELECT 1 FROM users WHERE username='empleado'").get();
    if (!haveEmp) {
      const empHash = bcrypt.hashSync('empleado', 10);
      db.prepare('INSERT INTO users (username, full_name, role, password_hash) VALUES (?,?,?,?)')
        .run('empleado', 'Empleado', 'empleado', empHash);
      console.log('👤 Empleado creado: empleado / empleado');
    }
  } catch (e) {
    console.error('Seed usuarios error:', e.message);
  }
})();

// ====================== Auth mínima ======================
const sessionStore = new Map(); // token -> user
const newToken = () => crypto.randomBytes(24).toString('hex');

function authRequired(req, res, next){
  const token = req.signedCookies['sid'];
  if (!token) return res.status(401).json({ error:'UNAUTH' });
  const sess = sessionStore.get(token);
  if (!sess) return res.status(401).json({ error:'UNAUTH' });
  req.user = sess; next();
}
function adminOnly(req, res, next){
  if (!req.user || req.user.role !== 'admin') return res.status(403).json({ error:'FORBIDDEN' });
  next();
}

app.post('/api/auth/login', (req, res) => {
  const { username, password } = req.body || {};
  if (!username || !password) return res.status(400).json({ error:'FALTAN_DATOS' });
  const row = db.prepare('SELECT * FROM users WHERE username=?').get(username);
  if (!row) return res.status(401).json({ error:'CREDENCIALES_INVALIDAS' });
  const ok = bcrypt.compareSync(password, row.password_hash || '');
  if (!ok) return res.status(401).json({ error:'CREDENCIALES_INVALIDAS' });
  const token = newToken();
  const user = { id:row.id, username:row.username, full_name:row.full_name, role:row.role };
  sessionStore.set(token, user);
  res.cookie('sid', token, { httpOnly:true, signed:true, sameSite:'lax' });
  res.json({ user });
});
app.post('/api/auth/logout', authRequired, (req,res)=>{ const t=req.signedCookies['sid']; if(t) sessionStore.delete(t); res.clearCookie('sid'); res.json({ ok:true }); });
app.get('/api/auth/me', (req,res)=>{ const t=req.signedCookies['sid']; if(!t) return res.json({ user:null }); res.json({ user: sessionStore.get(t) || null }); });

// ====================== Turnos ======================
const asLocalISO = (utc) => utc ? new Date(utc + 'Z').toISOString().replace('T',' ').slice(0,19) : null;

app.post('/api/turnos/abrir', authRequired, (req, res) => {
  const abierto = db.prepare('SELECT * FROM turnos WHERE user_id=? AND fin_at IS NULL').get(req.user.id);
  if (abierto) {
    abierto.inicio_at_local = asLocalISO(abierto.inicio_at);
    return res.json({ abierto:true, turno_id:abierto.id, turno:abierto });
  }
  const info = db.prepare('INSERT INTO turnos (user_id) VALUES (?)').run(req.user.id);
  const turno = db.prepare('SELECT * FROM turnos WHERE id=?').get(info.lastInsertRowid);
  turno.inicio_at_local = asLocalISO(turno.inicio_at);
  res.json({ abierto:true, turno_id:turno.id, turno });
});
app.post('/api/turnos/cerrar', authRequired, (req, res) => {
  try {
    const abierto = db.prepare('SELECT * FROM turnos WHERE user_id=? AND fin_at IS NULL').get(req.user.id);
    if (!abierto) return res.status(400).json({ error:'NO_HAY_TURNO_ABIERTO' });
    const row = db.prepare('SELECT COALESCE(SUM(total),0) AS total, COUNT(*) AS tickets FROM ventas WHERE turno_id=?').get(abierto.id);
    const total = Number(row?.total || 0), tickets = Number(row?.tickets || 0);
    db.prepare(`UPDATE turnos SET fin_at = datetime('now') WHERE id = ?`).run(abierto.id);
    res.json({ ok:true, cierre:{ turno_id:abierto.id, inicio_at:abierto.inicio_at, fin_at:new Date().toISOString(), total, tickets } });
  } catch (e) {
    console.error('Error /api/turnos/cerrar:', e); res.status(500).json({ error:'SERVER_ERROR' });
  }
});
app.get('/api/turnos/status', authRequired, (req, res) => {
  const abierto = db.prepare('SELECT * FROM turnos WHERE user_id=? AND fin_at IS NULL').get(req.user.id);
  if (!abierto) return res.json({ abierto:false });
  abierto.inicio_at_local = asLocalISO(abierto.inicio_at);
  res.json({ abierto:true, turno:abierto });
});

// GET /api/turnos/ingresos  → { abierto:true, total }  (sin login)
app.get('/api/turnos/ingresos', (req, res) => {
  // último turno abierto global (sin filtrar por usuario)
  const abierto = db.prepare(`
    SELECT id FROM turnos
    WHERE fin_at IS NULL
    ORDER BY id DESC
    LIMIT 1
  `).get();

  if (!abierto) return res.json({ abierto:false, total:0 });

  // detectar columnas reales
  const ventasCols = db.prepare(`PRAGMA table_info(ventas)`).all().map(c => c.name.toLowerCase());
  const has = (...n)=> n.find(x=>ventasCols.includes(x.toLowerCase()));
  const totalCol = has('total','importe_total','monto_total');

  let total = 0;
  if (totalCol){
    const row = db.prepare(`SELECT COALESCE(SUM(${totalCol}),0) AS total FROM ventas WHERE turno_id=?`).get(abierto.id);
    total = Number(row?.total||0);
  } else {
    // recomponer desde venta_items
    const itCols = db.prepare(`PRAGMA table_info(venta_items)`).all().map(c => c.name.toLowerCase());
    const vcol = itCols.find(n=>n.includes('venta_id'));
    const pcol = itCols.find(n=>n.includes('precio'));
    const ccol = itCols.find(n=>n.includes('cant'));
    if (vcol && pcol && ccol){
      const row = db.prepare(`
        SELECT COALESCE(SUM(vi.${pcol}*vi.${ccol}),0) AS total
        FROM venta_items vi
        JOIN ventas v ON vi.${vcol} = v.id
        WHERE v.turno_id = ?
      `).get(abierto.id);
      total = Number(row?.total||0);
    }
  }

  res.json({ abierto:true, total });
});






// ===========================================================
// DESGLOSE REAL DE INGRESOS DEL TURNO (sin login)
// ===========================================================
app.get('/api/turnos/ingresos/detalle', (req, res) => {
  try {
    // último turno ABIERTO: usa fin_at (no "cierre_at")
    const turno = db.prepare(`
      SELECT id, inicio_at, fin_at
      FROM turnos
      WHERE fin_at IS NULL
      ORDER BY id DESC
      LIMIT 1
    `).get();

    if (!turno) return res.json({ efectivo:0, debito:0, qr:0, otros:0, total:0 });

    const fechaInicio = turno.inicio_at;
    const fechaCierre = new Date().toISOString();

    // columnas reales en ventas
    const ventasCols = db.prepare(`PRAGMA table_info(ventas)`).all().map(c => c.name.toLowerCase());
    const has = (...ns)=> ns.find(n=>ventasCols.includes(n.toLowerCase()));
    const fechaCol  = has('fecha','fecha_hora','created_at');
    const totalCol  = has('total','importe_total','monto_total');
    const metodoCol = has('metodo','metodo_pago','forma_pago','modo_pago','pay_mode');
    const turnoCol  = has('turno_id','id_turno');

    if (!fechaCol) return res.json({ efectivo:0, debito:0, qr:0, otros:0, total:0 });

    const where = [`${fechaCol} >= @inicio`, `${fechaCol} <= @cierre`];
    const params = { inicio: fechaInicio, cierre: fechaCierre };
    if (turnoCol) { where.push(`${turnoCol} = @tid`); params.tid = turno.id; }

    // 🔴 Traer v.id para poder recomponer totales
    const ventas = db.prepare(`
      SELECT v.id,
             ${metodoCol || "'efectivo'"} AS metodo,
             ${totalCol  || '0'}          AS total
      FROM ventas v
      WHERE ${where.join(' AND ')}
    `).all(params);

    // Recalcular totales desde venta_items si no hay columna total o están en 0
    if (!totalCol || ventas.every(v => !Number(v.total))) {
      const itCols = db.prepare(`PRAGMA table_info(venta_items)`).all().map(c => c.name.toLowerCase());
      const vcol = itCols.find(n => n.includes('venta_id'));
      const pcol = itCols.find(n => n.includes('precio'));
      const ccol = itCols.find(n => n.includes('cant'));
      if (vcol && pcol && ccol) {
        const rows = db.prepare(`
          SELECT ${vcol} AS venta_id, SUM(${pcol} * ${ccol}) AS total
          FROM venta_items
          GROUP BY ${vcol}
        `).all();
        const map = new Map(rows.map(r => [Number(r.venta_id), Number(r.total||0)]));
        for (const v of ventas) if (!Number(v.total)) v.total = map.get(Number(v.id)) || 0;
      }
    }

    // Clasificar por método
    const acc = { efectivo:0, debito:0, qr:0, otros:0, total:0 };
    for (const v of ventas) {
      const metodo = String(v.metodo || '').toLowerCase();
      const monto  = Number(v.total || 0);
      if (!monto) continue;
      if (metodo.includes('efect')) acc.efectivo += monto;
      else if (metodo.includes('deb') || metodo.includes('tarj')) acc.debito += monto;
      else if (metodo.includes('qr') || metodo.includes('mp') || metodo.includes('mercado')) acc.qr += monto;
      else acc.otros += monto;
      acc.total += monto;
    }

    res.json(acc);
  } catch (err) {
    console.error('Error en /api/turnos/ingresos/detalle:', err);
    res.status(500).json({ error:'server_error' });
  }
});





// Tickets por turno / actual (incluye nombre de empleado)
app.get('/api/tickets/turno-actual', authRequired, (req, res) => {
  try {
    const abierto = db.prepare('SELECT id FROM turnos WHERE user_id=? AND fin_at IS NULL').get(req.user.id);
    if (!abierto) return res.json({ abierto:false, tickets:[] });
    const ventas = db.prepare(`
      SELECT v.id, COALESCE(v.fecha, v.created_at) AS fecha, v.total, v.metodo_pago,
             u.full_name AS empleado, u.username
      FROM ventas v LEFT JOIN users u ON u.id=v.user_id
      WHERE v.turno_id=? ORDER BY v.id DESC
    `).all(abierto.id).map(v => ({ ...v, empleado: v.empleado || v.username || '—', total:Number(v.total||0) }));
    res.json({ abierto:true, turno_id:abierto.id, tickets:ventas });
  } catch (e) {
    console.error('Error /api/tickets/turno-actual:', e);
    res.status(500).json({ error:'SERVER_ERROR' });
  }
});
app.get('/api/tickets/turno/:turnoId', authRequired, (req, res) => {
  try {
    const turnoId = Number(req.params.turnoId);
    const ventas = db.prepare(`
      SELECT v.id, COALESCE(v.fecha, v.created_at) AS fecha, v.total, v.metodo_pago,
             u.full_name AS empleado, u.username
      FROM ventas v LEFT JOIN users u ON u.id=v.user_id
      WHERE v.turno_id=? ORDER BY v.id DESC
    `).all(turnoId).map(v => ({ ...v, empleado: v.empleado || v.username || '—', total:Number(v.total||0) }));
    res.json({ turno_id:turnoId, tickets:ventas });
  } catch (e) {
    console.error('Error /api/tickets/turno/:turnoId:', e);
    res.status(500).json({ error:'SERVER_ERROR' });
  }
});

// ====================== Productos (público POS) ======================
app.get('/api/productos', authRequired, (req, res) => {
  try {
    const q = (req.query.q || '').trim();
    const base = `
      SELECT p.id, p.codigo, p.nombre, p.precio, p.activo,
             IFNULL(i.stock_actual, 0) AS stock, p.updated_at
      FROM productos p
      LEFT JOIN inventario i ON i.producto_id = p.id
      WHERE p.activo = 1
    `;
    const sql = q
      ? base + ` AND (p.nombre LIKE ? OR p.codigo LIKE ?) ORDER BY p.nombre LIMIT 500`
      : base + ` ORDER BY p.nombre LIMIT 500`;
    const rows = q
      ? db.prepare(sql).all(`%${q}%`, `%${q}%`)
      : db.prepare(sql).all();
    res.json(rows);
  } catch (e) {
    console.error('Error /api/productos:', e);
    res.status(500).json({ error: 'Error al cargar productos' });
  }
});

// ====================== Admin: Productos (listado/CRUD) ======================
app.get('/api/admin/productos', authRequired, (req, res) => {
  try {
    const q = (req.query.q || '').trim();
    const verInactivos = String(req.query.inactivos || '0') === '1';
    const stockExpr = hasColumn('inventario','stock_actual')
      ? `IFNULL((SELECT stock_actual FROM inventario WHERE producto_id=productos.id),0)`
      : `0`;

    let rows;
    if (q) {
      rows = db.prepare(`
        SELECT id, codigo, nombre, precio, ${stockExpr} AS stock, activo, updated_at
        FROM productos
        ${verInactivos ? '' : 'WHERE activo=1'}
        ${verInactivos ? 'WHERE' : 'AND'} (nombre LIKE ? ESCAPE '\\' OR codigo LIKE ? ESCAPE '\\')
        ORDER BY id DESC
      `).all(likeQ(q), likeQ(q));
    } else {
      rows = db.prepare(`
        SELECT id, codigo, nombre, precio, ${stockExpr} AS stock, activo, updated_at
        FROM productos
        ${verInactivos ? '' : 'WHERE activo=1'}
        ORDER BY id DESC
      `).all();
    }

    res.json(rows.map(r => ({ ...r, precio:Number(r.precio||0), stock:Number(r.stock||0), activo:!!r.activo })));
  } catch (e) {
    console.error('GET /api/admin/productos', e);
    res.status(500).json({ error:'SERVER_ERROR' });
  }
});

app.get('/api/admin/productos/all', authRequired, (_req, res) => {
  try {
    const stockExpr = hasColumn('inventario','stock_actual')
      ? `IFNULL((SELECT stock_actual FROM inventario WHERE producto_id=productos.id),0)`
      : `0`;
    const rows = db.prepare(`
      SELECT id, codigo, nombre, precio, ${stockExpr} AS stock, activo, updated_at
      FROM productos
      ORDER BY id DESC
    `).all();
    res.json(rows.map(r => ({ ...r, precio:Number(r.precio||0), stock:Number(r.stock||0), activo:!!r.activo })));
  } catch (e) {
    console.error('GET /api/admin/productos/all', e);
    res.status(500).json({ error:'SERVER_ERROR' });
  }
});

app.get('/api/admin/productos/:id', authRequired, (req, res) => {
  try {
    const id = Number(req.params.id);
    const stockExpr = hasColumn('inventario','stock_actual')
      ? `IFNULL((SELECT stock_actual FROM inventario WHERE producto_id=productos.id),0)`
      : `0`;
    const r = db.prepare(`
      SELECT id, codigo, nombre, precio, ${stockExpr} AS stock, activo, updated_at
      FROM productos WHERE id = ?
    `).get(id);
    if (!r) return res.status(404).json({ error: 'NOT_FOUND' });
    res.json({ ...r, precio:Number(r.precio||0), stock:Number(r.stock||0), activo:!!r.activo });
  } catch (e) {
    console.error('GET /api/admin/productos/:id', e);
    res.status(500).json({ error: 'SERVER_ERROR' });
  }
});
// === LISTAR tickets (últimos N) - endpoint que pide el front ===
// GET /api/tickets?limit=30
app.get('/api/tickets', authRequired, (req, res) => {
  const limit = Math.max(1, Math.min(500, Number(req.query.limit || 30)));
  const rows = db.prepare(`
    SELECT v.id AS numero,
           COALESCE(v.created_at, datetime('now')) AS fecha,
           COALESCE(u.username, 'Desconocido')     AS user,
           COALESCE(SUM(vi.cantidad * vi.precio_unit), 0) AS total
    FROM ventas v
    LEFT JOIN venta_items vi ON vi.venta_id = v.id
    LEFT JOIN users u        ON u.id = v.user_id
    GROUP BY v.id
    ORDER BY v.id DESC
    LIMIT ?
  `).all(limit);
  res.json({ tickets: rows });
});

// === LISTAR tickets (últimos N) ===
app.get('/api/tickets/list', authRequired, (req, res) => {
  const limit = Math.max(1, Math.min(500, Number(req.query.limit || 30)));
const rows = db.prepare(`
  SELECT v.id AS numero,
         COALESCE(v.created_at, datetime('now')) AS fecha,
         COALESCE(u.username, 'Desconocido')     AS user,
         COALESCE(SUM(vi.cantidad * vi.precio_unit), 0) AS total
  FROM ventas v
  LEFT JOIN venta_items vi ON vi.venta_id = v.id
  LEFT JOIN users u        ON u.id = v.user_id
  GROUP BY v.id
  ORDER BY v.id DESC
  LIMIT ?
`).all(limit);
  res.json({ tickets: rows });
});

// === OBTENER ticket por número (con items) ===
app.get('/api/tickets/:numero', authRequired, (req, res) => {
  const numero = Number(req.params.numero);
  const head = db.prepare(`
    SELECT v.id AS numero,
           COALESCE(v.created_at, datetime('now')) AS fecha,
           COALESCE(u.username, 'Desconocido')     AS user
    FROM ventas v
    LEFT JOIN users u ON u.id = v.user_id
    WHERE v.id = ?
  `).get(numero);

  if (!head) return res.status(404).json({ error: 'NOT_FOUND' });

  const items = db.prepare(`
    SELECT vi.producto_id AS id,
           p.codigo,
           p.nombre,
           vi.precio_unit AS precio,
           vi.cantidad    AS qty
    FROM venta_items vi
    LEFT JOIN productos p ON p.id = vi.producto_id
    WHERE vi.venta_id = ?
  `).all(numero);

  const total = items.reduce((a,b)=> a + (Number(b.precio||0) * Number(b.qty||0)), 0);
  res.json({ ...head, total, items });
});


app.post('/api/tickets/eliminar', authRequired, (req,res)=>{
  const { numero, usuario, fecha_eliminado, total } = req.body;
  db.prepare(`INSERT INTO tickets_eliminados (numero, usuario, fecha_eliminado, total)
              VALUES (?, ?, ?, ?)`).run(numero, usuario, fecha_eliminado, total);
  // Restar total del turno actual
  db.prepare(`UPDATE turnos SET total_acumulado = total_acumulado - ? 
              WHERE fin_at IS NULL`).run(total);
  res.json({ ok:true });
});


app.post('/api/admin/productos', authRequired, (req, res) => {
  try {
    const { codigo=null, nombre, precio, stock=null, activo=1 } = req.body||{};
    if (!nombre || !(Number(precio) > 0)) return res.status(400).json({ error: 'BAD_DATA' });
    const now = new Date().toISOString();
    const info = db.prepare(`
      INSERT INTO productos (codigo, nombre, precio, activo, created_at, updated_at)
      VALUES (?,?,?,?,?,?)
    `).run(codigo, nombre, Number(precio||0), activo?1:0, now, now);

    const pid = info.lastInsertRowid;
    if (stock != null){
      db.prepare(`INSERT INTO inventario (producto_id, stock_actual) VALUES (?, ?)
                  ON CONFLICT(producto_id) DO UPDATE SET stock_actual=excluded.stock_actual`)
        .run(pid, Number(stock) || 0);
    } else {
      db.prepare(`INSERT OR IGNORE INTO inventario (producto_id, stock_actual) VALUES (?, 0)`).run(pid);
    }

    const stockExpr = hasColumn('inventario','stock_actual')
      ? `IFNULL((SELECT stock_actual FROM inventario WHERE producto_id=productos.id),0)` : `0`;
    const r = db.prepare(`
      SELECT id, codigo, nombre, precio, ${stockExpr} AS stock, activo, updated_at
      FROM productos WHERE id = ?
    `).get(pid);
    res.json({ ...r, precio:Number(r.precio||0), stock:Number(r.stock||0), activo:!!r.activo });
  } catch (e) {
    console.error('POST /api/admin/productos', e);
    res.status(500).json({ error: 'SERVER_ERROR' });
  }
});

app.put('/api/admin/productos/:id', authRequired, (req, res) => {
  try {
    const id = Number(req.params.id);
    const { codigo=null, nombre, precio, stock=null, activo=1 } = req.body||{};
    if (!nombre || !(Number(precio) > 0)) return res.status(400).json({ error:'BAD_DATA' });
    const now = new Date().toISOString();
    db.prepare(`UPDATE productos SET codigo=?, nombre=?, precio=?, activo=?, updated_at=? WHERE id=?`)
      .run(codigo, nombre, Number(precio||0), activo?1:0, now, id);

    if (stock != null){
      db.prepare(`INSERT INTO inventario (producto_id, stock_actual) VALUES (?, ?)
                  ON CONFLICT(producto_id) DO UPDATE SET stock_actual=excluded.stock_actual`)
        .run(id, Number(stock)||0);
    }

    const stockExpr = hasColumn('inventario','stock_actual')
      ? `IFNULL((SELECT stock_actual FROM inventario WHERE producto_id=productos.id),0)` : `0`;
    const r = db.prepare(`
      SELECT id, codigo, nombre, precio, ${stockExpr} AS stock, activo, updated_at
      FROM productos WHERE id = ?
    `).get(id);
    res.json({ ...r, precio:Number(r.precio||0), stock:Number(r.stock||0), activo:!!r.activo });
  } catch (e) {
    console.error('PUT /api/admin/productos/:id', e);
    res.status(500).json({ error:'SERVER_ERROR' });
  }
});

app.post('/api/admin/inventario/ajuste', authRequired, (req, res) => {
  try {
    const { producto_id, delta=null, set=null } = req.body||{};
    if (!producto_id) return res.status(400).json({ error:'BAD_DATA' });
    const cur = db.prepare(`SELECT IFNULL(stock_actual,0) AS stock FROM inventario WHERE producto_id=?`).get(Number(producto_id));
    let nuevo;
    if (set != null) nuevo = Number(set)||0;
    else if (delta != null) nuevo = Number(cur?.stock || 0) + Number(delta);
    else return res.status(400).json({ error:'BAD_DATA' });

    db.prepare(`INSERT INTO inventario (producto_id, stock_actual) VALUES (?, ?)
                ON CONFLICT(producto_id) DO UPDATE SET stock_actual=excluded.stock_actual`)
      .run(Number(producto_id), Math.max(0, nuevo));
    db.prepare(`UPDATE productos SET updated_at=? WHERE id=?`).run(new Date().toISOString(), Number(producto_id));

    const stockExpr = hasColumn('inventario','stock_actual')
      ? `IFNULL((SELECT stock_actual FROM inventario WHERE producto_id=productos.id),0)` : `0`;
    const r = db.prepare(`
      SELECT id, codigo, nombre, precio, ${stockExpr} AS stock, activo, updated_at
      FROM productos WHERE id = ?
    `).get(Number(producto_id));
    res.json({ ...r, precio:Number(r.precio||0), stock:Number(r.stock||0), activo:!!r.activo });
  } catch (e) {
    console.error('POST /api/admin/inventario/ajuste', e);
    res.status(500).json({ error:'SERVER_ERROR' });
  }
});

// ====================== Admin: Usuarios ======================
app.get('/api/admin/users', authRequired, (req,res)=>{
  try{
    const rows = db.prepare(`SELECT id, username, full_name, role FROM users ORDER BY id ASC`).all();
    res.json(rows);
  }catch(e){ console.error('GET /api/admin/users', e); res.status(500).json({ error:'SERVER_ERROR' }); }
});
app.post('/api/admin/users', authRequired, (req,res)=>{
  try{
    const { username, full_name, role='empleado', password } = req.body || {};
    if(!username || !password) return res.status(400).json({ error:'BAD_DATA' });
    const hash = bcrypt.hashSync(password, 10);
    const info = db.prepare(`INSERT INTO users (username, full_name, role, password_hash) VALUES (?,?,?,?)`)
      .run(username, full_name || username, role, hash);
    const row = db.prepare(`SELECT id, username, full_name, role FROM users WHERE id=?`).get(info.lastInsertRowid);
    res.json(row);
  }catch(e){
    console.error('POST /api/admin/users', e);
    if (String(e.message||'').includes('UNIQUE')) return res.status(409).json({ error:'USERNAME_TAKEN' });
    res.status(500).json({ error:'SERVER_ERROR' });
  }
});
app.put('/api/admin/users/:id', authRequired, (req,res)=>{
  try{
    const id = Number(req.params.id);
    const { username, full_name, role, password } = req.body || {};
    const u = db.prepare(`SELECT * FROM users WHERE id=?`).get(id);
    if(!u) return res.status(404).json({ error:'NOT_FOUND' });

    const newUser = username ?? u.username;
    const newName = full_name ?? u.full_name;
    const newRole = role ?? u.role;

    if (password && password.trim()){
      const hash = bcrypt.hashSync(password, 10);
      db.prepare(`UPDATE users SET username=?, full_name=?, role=?, password_hash=? WHERE id=?`)
        .run(newUser, newName, newRole, hash, id);
    } else {
      db.prepare(`UPDATE users SET username=?, full_name=?, role=? WHERE id=?`)
        .run(newUser, newName, newRole, id);
    }

    const row = db.prepare(`SELECT id, username, full_name, role FROM users WHERE id=?`).get(id);
    res.json(row);
  }catch(e){
    console.error('PUT /api/admin/users/:id', e);
    if (String(e.message||'').includes('UNIQUE')) return res.status(409).json({ error:'USERNAME_TAKEN' });
    res.status(500).json({ error:'SERVER_ERROR' });
  }
});
app.delete('/api/admin/users/:id', authRequired, (req,res)=>{
  try{
    const id = Number(req.params.id);
    db.prepare(`DELETE FROM users WHERE id=?`).run(id);
    res.json({ ok:true });
  }catch(e){ console.error('DELETE /api/admin/users/:id', e); res.status(500).json({ error:'SERVER_ERROR' }); }
});

// ====================== Tickets (confirmar venta) ======================
app.post('/api/tickets/confirmar', authRequired, (req, res) => {
  try {
    const turnoAbierto = db.prepare('SELECT id FROM turnos WHERE user_id=? AND fin_at IS NULL').get(req.user.id);
    if (!turnoAbierto) return res.status(400).json({ error: 'NO_TURNO_ABIERTO' });

    const items = Array.isArray(req.body?.items) ? req.body.items : [];
    if (!items.length) return res.status(400).json({ error: 'TICKET_VACIO' });

    const metodoRaw = String(req.body?.metodo_pago || '').trim().toLowerCase();
    const validos = ['efectivo','debito','credito','transferencia','qr','efectivo+debito'];
    const metodo = validos.includes(metodoRaw) ? metodoRaw : 'efectivo';

    let total = 0;
    for (const it of items) {
      const unit = Number(it.precio_unit) || Number(it.precio_unitario) || 0;
      total += unit * (Number(it.cantidad) || 0);
    }

    const hasFecha = hasColumn('ventas','fecha');
    let ventaId;
    if (hasFecha) {
      const info = db.prepare(`
        INSERT INTO ventas (fecha, total, metodo_pago, user_id, turno_id)
        VALUES (datetime('now'), ?, ?, ?, ?)
      `).run(total, metodo, req.user.id, turnoAbierto.id);
      ventaId = info.lastInsertRowid;
    } else {
      const info = db.prepare(`
        INSERT INTO ventas (total, metodo_pago, user_id, turno_id)
        VALUES (?,?,?,?)
      `).run(total, metodo, req.user.id, turnoAbierto.id);
      ventaId = info.lastInsertRowid;
    }

    const viCols = columnsOf('venta_items');
    const hasPU  = viCols.includes('precio_unit');
    const hasPUA = viCols.includes('precio_unitario');
    const hasSUB = viCols.includes('subtotal');
    const baseCols = ['venta_id','producto_id','cantidad'];
    if (hasPU)  baseCols.push('precio_unit');
    if (hasPUA) baseCols.push('precio_unitario');
    if (hasSUB) baseCols.push('subtotal');
    const placeholders = baseCols.map(()=>'?').join(',');
    const insertSQL = `INSERT INTO venta_items (${baseCols.join(',')}) VALUES (${placeholders})`;
    const insertItem = db.prepare(insertSQL);

    for (const it of items) {
      const cant = Number(it.cantidad) || 0;
      const unit = Number(it.precio_unit) || Number(it.precio_unitario) || 0;
      const vals = [ventaId, Number(it.producto_id), cant];
      if (hasPU)  vals.push(unit);
      if (hasPUA) vals.push(unit);
      if (hasSUB) vals.push(cant * unit);
      insertItem.run(...vals);
    }

    res.json({ ok:true, total, id: ventaId });
  } catch (e) {
    console.error('Error /api/tickets/confirmar:', e);
    res.status(500).json({ error:'SERVER_ERROR' });
  }
});
// ====================== Tickets (editar venta) ======================
app.put('/api/tickets/:id', authRequired, (req, res) => {
  try {
    const ventaId = Number(req.params.id);
    const items = Array.isArray(req.body?.items) ? req.body.items : [];
    if (!ventaId || !items.length) return res.status(400).json({ error: 'BAD_DATA' });

    // método de pago (igual que en confirmar)
    const metodoRaw = String(req.body?.metodo_pago || '').trim().toLowerCase();
    const validos = ['efectivo','debito','credito','transferencia','qr','efectivo+debito'];
    const metodo = validos.includes(metodoRaw) ? metodoRaw : 'efectivo';

    // recomputar total
    let total = 0;
    for (const it of items) {
      const unit = Number(it.precio_unit) || Number(it.precio_unitario) || 0;
      total += unit * (Number(it.cantidad) || 0);
    }

    // columnas reales en venta_items (como ya hacés en confirmar)
    const viCols = columnsOf('venta_items');
    const hasPU  = viCols.includes('precio_unit');
    const hasPUA = viCols.includes('precio_unitario');
    const hasSUB = viCols.includes('subtotal');

    const baseCols = ['venta_id','producto_id','cantidad'];
    if (hasPU)  baseCols.push('precio_unit');
    if (hasPUA) baseCols.push('precio_unitario');
    if (hasSUB) baseCols.push('subtotal');
    const placeholders = baseCols.map(()=>'?').join(',');

    const updateVenta = db.prepare(`UPDATE ventas SET total=?, metodo_pago=?, user_id=? WHERE id=?`);
    const deleteItems = db.prepare(`DELETE FROM venta_items WHERE venta_id=?`);
    const insertItem  = db.prepare(`INSERT INTO venta_items (${baseCols.join(',')}) VALUES (${placeholders})`);

    const tx = db.transaction(() => {
      // validar existencia
      const existe = db.prepare(`SELECT id FROM ventas WHERE id=?`).get(ventaId);
      if (!existe) throw new Error('NOT_FOUND');

      updateVenta.run(total, metodo, req.user.id, ventaId);
      deleteItems.run(ventaId);

      for (const it of items) {
        const cant = Number(it.cantidad) || 0;
        const unit = Number(it.precio_unit) || Number(it.precio_unitario) || 0;
        const vals = [ventaId, Number(it.producto_id), cant];
        if (hasPU)  vals.push(unit);
        if (hasPUA) vals.push(unit);
        if (hasSUB) vals.push(cant * unit);
        insertItem.run(...vals);
      }
    });

    tx();
    res.json({ ok:true, id: ventaId, total, metodo_pago: metodo });
  } catch (e) {
    console.error('PUT /api/tickets/:id', e);
    res.status(500).json({ error:'SERVER_ERROR' });
  }
});

// ====================== Inicio ======================
const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log('✅ Servidor listo - http://localhost:' + PORT);
  console.log('  publicDir =', publicDir);
  console.log('  DB =', dbPathUser);
});
