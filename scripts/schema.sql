-- ==========================================
-- SCHEMA POS - Maxikiosco Paulos (SQLite)
-- ==========================================

PRAGMA foreign_keys = ON;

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
  FOREIGN KEY(producto_id) REFERENCES productos(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS ventas (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  fecha       TEXT DEFAULT (datetime('now')),
  total       REAL NOT NULL DEFAULT 0,
  metodo_pago TEXT, -- opcional
  user_id     INTEGER,
  FOREIGN KEY(user_id) REFERENCES users(id)
);

CREATE TABLE IF NOT EXISTS venta_items (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  venta_id     INTEGER NOT NULL,
  producto_id  INTEGER NOT NULL,
  cantidad     REAL NOT NULL DEFAULT 1,
  precio_unit  REAL NOT NULL DEFAULT 0,
  subtotal     REAL NOT NULL DEFAULT 0,
  FOREIGN KEY(venta_id) REFERENCES ventas(id) ON DELETE CASCADE,
  FOREIGN KEY(producto_id) REFERENCES productos(id) ON DELETE CASCADE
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

-- Índices
CREATE INDEX IF NOT EXISTS idx_productos_nombre  ON productos(nombre);
CREATE INDEX IF NOT EXISTS idx_productos_codigo  ON productos(codigo);
CREATE INDEX IF NOT EXISTS idx_venta_items_venta ON venta_items(venta_id);
CREATE INDEX IF NOT EXISTS idx_ventas_user_id    ON ventas(user_id);
