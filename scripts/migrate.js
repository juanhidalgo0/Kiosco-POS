// scripts/migrate.js (ESM)
import Database from 'better-sqlite3';
import path from 'path';
import os from 'os';
import fs from 'fs';
import crypto from 'crypto';
import bcrypt from 'bcryptjs';

// DB por defecto: %APPDATA%/PedidosPaulos/kiosco.sqlite
const DEFAULT_DB = path.join(os.homedir(), 'AppData', 'Roaming', 'PedidosPaulos', 'kiosco.sqlite');
const DB_PATH = process.env.DB_PATH || DEFAULT_DB;

// asegurar carpeta
fs.mkdirSync(path.dirname(DB_PATH), { recursive: true });

const db = new Database(DB_PATH);
db.pragma('foreign_keys = ON');
db.pragma('journal_mode = WAL');

// Helpers
function hasTable(name) {
  const row = db.prepare(`SELECT name FROM sqlite_master WHERE type='table' AND name=?`).get(name);
  return !!row;
}
function tableColumns(name) {
  return db.prepare(`PRAGMA table_info(${name})`).all().map(c => c.name);
}
function ensureColumn(table, colDDL) {
  const [colName] = colDDL.split(/\s+/, 1);
  const cols = tableColumns(table);
  if (!cols.includes(colName)) {
    db.exec(`ALTER TABLE ${table} ADD COLUMN ${colDDL}`);
  }
}

// ======== CREATE TABLES (idempotente) ========
db.exec(`
  CREATE TABLE IF NOT EXISTS productos (
    id         INTEGER PRIMARY KEY AUTOINCREMENT,
    codigo     TEXT UNIQUE,
    nombre     TEXT NOT NULL,
    precio     REAL NOT NULL DEFAULT 0,
    activo     INTEGER NOT NULL DEFAULT 1,
    created_at TEXT DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS inventario (
    producto_id  INTEGER PRIMARY KEY,
    stock_actual REAL NOT NULL DEFAULT 0,
    FOREIGN KEY (producto_id) REFERENCES productos(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS ventas (
    id     INTEGER PRIMARY KEY AUTOINCREMENT,
    fecha  TEXT DEFAULT (datetime('now')),
    total  REAL NOT NULL DEFAULT 0,
    metodo_pago TEXT, -- opcional
    user_id INTEGER,
    FOREIGN KEY (user_id) REFERENCES users(id)
  );

  CREATE TABLE IF NOT EXISTS venta_items (
    id           INTEGER PRIMARY KEY AUTOINCREMENT,
    venta_id     INTEGER NOT NULL,
    producto_id  INTEGER NOT NULL,
    cantidad     REAL NOT NULL DEFAULT 1,
    precio_unit  REAL NOT NULL DEFAULT 0,
    subtotal     REAL NOT NULL DEFAULT 0,
    FOREIGN KEY (venta_id) REFERENCES ventas(id) ON DELETE CASCADE,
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

  CREATE INDEX IF NOT EXISTS idx_productos_nombre ON productos(nombre);
  CREATE INDEX IF NOT EXISTS idx_productos_codigo ON productos(codigo);
  CREATE INDEX IF NOT EXISTS idx_venta_items_venta ON venta_items(venta_id);
  CREATE INDEX IF NOT EXISTS idx_ventas_user_id ON ventas(user_id);
`);

// ======== PATCHES / COMPAT ========

// Ventas.user_id (por si tu tabla ventas venía sin la columna)
if (hasTable('ventas')) {
  ensureColumn('ventas', 'user_id INTEGER');
  // si inexistente, arriba ya lo intentamos crear; esto lo vuelve idempotente
}

// Inventario: asegurar que NO dependamos de updated_at (el server no lo usa)
// (Si venías de una versión anterior con 'updated_at', no pasa nada; se ignora.)

// ======== SEED OPCIONAL: empleado de prueba ========
try {
  const haveEmp = db.prepare(`SELECT 1 FROM users WHERE username=?`).get('empleado1');
  if (!haveEmp) {
    const hash = bcrypt.hashSync('empleado123', 10);
    db.prepare(`INSERT INTO users (username, full_name, role, password_hash) VALUES (?,?,?,?)`)
      .run('empleado1', 'Empleado de Prueba', 'empleado', hash);
    console.log('👤 Empleado creado: usuario=empleado1 / pass=empleado123');
  }
} catch (e) {
  console.warn('No se pudo crear empleado de prueba:', e.message);
}

console.log('✅ Migraciones aplicadas en', DB_PATH);
