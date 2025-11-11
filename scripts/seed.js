import Database from 'better-sqlite3';

const db = new Database('./data/kiosco.sqlite');
const run = db.prepare.bind(db);

const productos = [
  { codigo: '7790001', nombre: 'Coca 500ml', precio: 2500, stock: 20 },
  { codigo: '7790002', nombre: 'Coca 1.5L', precio: 4800, stock: 15 },
  { codigo: '7791001', nombre: 'Alfajor Jorgito', precio: 1200, stock: 30 }
];

for (const p of productos) {
  run(`INSERT OR IGNORE INTO productos (codigo, nombre, precio) VALUES (?,?,?)`)
    .run(p.codigo, p.nombre, p.precio);
  const row = db.prepare(`SELECT id FROM productos WHERE codigo=?`).get(p.codigo);
  run(`INSERT OR IGNORE INTO inventario (producto_id, stock_actual) VALUES (?,?)`)
    .run(row.id, p.stock);
}

console.log('🌱 Datos de prueba cargados');
