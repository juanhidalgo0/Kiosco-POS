// scripts/import-csv.js (ESM)
import fs from 'fs';
import path from 'path';
import os from 'os';
import Database from 'better-sqlite3';

const DEFAULT_DB = path.join(os.homedir(), 'AppData', 'Roaming', 'PedidosPaulos', 'kiosco.sqlite');
const DB_PATH = process.env.DB_PATH || DEFAULT_DB;

const CSV_PATH = path.join(process.cwd(), 'data', 'imports', 'productos.csv'); // ./data/imports/productos.csv

// Parser simple de CSV con ; (soporta comillas básicas)
function parseCSVSemicolon(text) {
  const lines = text.split(/\r?\n/).filter(l => l.trim().length > 0);
  if (lines.length === 0) return [];
  const headers = lines[0].split(';').map(h => h.trim().toLowerCase());
  const rows = [];

  for (let i = 1; i < lines.length; i++) {
    const raw = lines[i];
    const cols = [];
    let cur = '';
    let inQuotes = false;

    for (let j = 0; j < raw.length; j++) {
      const ch = raw[j];
      if (ch === '"') {
        if (inQuotes && raw[j + 1] === '"') {
          cur += '"'; j++; // escapado ""
        } else {
          inQuotes = !inQuotes;
        }
      } else if (ch === ';' && !inQuotes) {
        cols.push(cur); cur = '';
      } else {
        cur += ch;
      }
    }
    cols.push(cur);

    const obj = {};
    headers.forEach((h, idx) => {
      obj[h] = (cols[idx] ?? '').trim();
    });
    rows.push(obj);
  }
  return rows;
}

function toNumber(x) {
  if (x == null) return 0;
  const s = String(x).replace(',', '.').trim();
  const n = Number(s);
  return Number.isFinite(n) ? n : 0;
}

function upsert(db, row) {
  const codigo = (row.codigo || '').trim();
  const nombre = (row.nombre || '').trim();
  const precio = toNumber(row.precio);
  const stock  = toNumber(row.stock);
  const activo = row.activo == null || row.activo === '' ? 1 : (toNumber(row.activo) ? 1 : 0);

  if (!codigo || !nombre) return;

  // productos
  const insProd = db.prepare(`
    INSERT INTO productos (codigo, nombre, precio, activo, created_at, updated_at)
    VALUES (?, ?, ?, ?, datetime('now'), datetime('now'))
    ON CONFLICT(codigo) DO UPDATE SET
      nombre = excluded.nombre,
      precio = excluded.precio,
      activo = excluded.activo,
      updated_at = datetime('now')
  `);
  insProd.run(codigo, nombre, precio, activo);

  const prod = db.prepare(`SELECT id FROM productos WHERE codigo=?`).get(codigo);
  // inventario
  const insInv = db.prepare(`
    INSERT INTO inventario (producto_id, stock_actual, updated_at)
    VALUES (?, ?, datetime('now'))
    ON CONFLICT(producto_id) DO UPDATE SET
      stock_actual = excluded.stock_actual,
      updated_at   = datetime('now')
  `);
  insInv.run(prod.id, stock);
}

function main() {
  if (!fs.existsSync(CSV_PATH)) {
    console.error('❌ No se encuentra CSV en:', CSV_PATH);
    process.exit(1);
  }

  // asegurar carpeta DB
  fs.mkdirSync(path.dirname(DB_PATH), { recursive: true });

  const txt = fs.readFileSync(CSV_PATH, 'utf8');
  const rows = parseCSVSemicolon(txt);
  if (!rows.length) {
    console.error('❌ CSV vacío o sin filas válidas.');
    process.exit(1);
  }

  const db = new Database(DB_PATH);
  db.pragma('journal_mode = WAL');

  // asegurar tablas
  db.exec(`
    CREATE TABLE IF NOT EXISTS productos (
      id         INTEGER PRIMARY KEY AUTOINCREMENT,
      codigo     TEXT UNIQUE NOT NULL,
      nombre     TEXT NOT NULL,
      precio     REAL NOT NULL DEFAULT 0,
      activo     INTEGER NOT NULL DEFAULT 1,
      created_at TEXT DEFAULT (datetime('now')),
      updated_at TEXT DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS inventario (
      producto_id  INTEGER PRIMARY KEY,
      stock_actual REAL NOT NULL DEFAULT 0,
      updated_at   TEXT DEFAULT (datetime('now')),
      FOREIGN KEY (producto_id) REFERENCES productos(id) ON DELETE CASCADE
    );
  `);

  const tx = db.transaction((data) => {
    for (const r of data) upsert(db, r);
  });
  tx(rows);

  const count = db.prepare(`SELECT COUNT(*) AS c FROM productos WHERE activo=1`).get().c;
  console.log(`✅ Importación completa en ${DB_PATH} — Activos: ${count}`);
}

main();
