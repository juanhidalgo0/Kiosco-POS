const fs = require('fs');
const path = require('path');
const os = require('os');
const Database = require('better-sqlite3');

function toNumber(x){
  if (x == null) return 0;
  if (typeof x === 'number') return Number.isFinite(x) ? x : 0;
  let s = String(x).trim();
  if (/^\d{1,3}(\.\d{3})+(,\d+)?$/.test(s)) s = s.replace(/\./g,'').replace(/,/g,'.'); else s = s.replace(/,/g,'.');
  s = s.replace(/[^0-9.\-]/g,'');
  const n = Number(s);
  return Number.isFinite(n) ? n : 0;
}

function pick(rec, keys){
  for (const k of keys){
    if (rec[k] != null) return rec[k];
    const ku = String(k).toUpperCase();
    const kl = String(k).toLowerCase();
    if (rec[ku] != null) return rec[ku];
    if (rec[kl] != null) return rec[kl];
  }
  return null;
}

function getVal(rec, list){
  const keys = Object.keys(rec||{});
  const norm = (s)=> String(s).replace(/\s|_/g,'').toUpperCase();
  const cand = list.map(norm);
  for (const k of keys){
    if (cand.includes(norm(k))) return rec[k];
  }
  return null;
}

function normalizeUnitPriceFromName(nombre, precio){
  try{
    const txt = String(nombre||'').toUpperCase();
    const m = txt.match(/\bX\s*(\d+)\s*(UN|U|UNID|UNIDADES)\b/);
    if (!m) return precio;
    const q = Number(m[1]||0);
    if (!Number.isFinite(q) || q <= 1) return precio;
    const unit = precio / q;
    if (!(unit > 0) || !Number.isFinite(unit)) return precio;
    return Number(unit.toFixed(2));
  }catch{
    return precio;
  }
}

async function main(){
  let DBFFile;
  try { DBFFile = require('dbffile').DBFFile; } catch {
    console.error('Instala dependencias: npm i dbffile better-sqlite3');
    process.exit(1);
  }

  const DEFAULT_DB = path.join(os.homedir(), 'AppData', 'Roaming', 'PedidosPaulos', 'kiosco.sqlite');
  const DB_PATH = process.env.DB_PATH || DEFAULT_DB;
  const DBF_PATH = process.env.DBF_PATH || path.join(process.cwd(), 'data', 'imports', 'ARTICULO.DBF');

  if (!fs.existsSync(DBF_PATH)){
    console.error('No se encuentra ARTICULO.DBF en', DBF_PATH);
    process.exit(1);
  }

  const dbf = await DBFFile.open(DBF_PATH);
  const records = await dbf.readRecords(dbf.recordCount);
  if (!records.length){
    console.error('DBF sin registros');
    process.exit(1);
  }

  const precioVals = records.slice(0, Math.min(300, records.length)).map(r => toNumber(getVal(r,['PRECIOA','PRECIO','PVENTA','PV','PVP']) ?? r.PRECIOA ?? r.PRECIO ?? r.PVENTA ?? r.PV ?? r.PVP ?? r.precioa));
  const multiples100 = precioVals.filter(v => Number.isFinite(v) && Math.abs(v % 100) < 1e-9).length;
  const avg = precioVals.reduce((a,b)=>a+(Number.isFinite(b)?b:0),0) / (precioVals.length||1);
  const scale = (multiples100 / (precioVals.length||1) > 0.8 && avg > 10000) ? 0.01 : 1;

  function detectPriceField(recs){
    const prefer = ['PRECIO','PVENTA','PV','PVP','PRECIO1','VALOR','MONTO','IMPORTE','PRECIOA'];
    const keys = Object.keys(recs[0] || {});
    const norm = (s)=> String(s).toUpperCase();
    const pref = prefer.find(p => keys.some(k => norm(k) === norm(p)));
    if (pref) return pref;
    const bad = /(STOCK|EXIST|EXISTENCIA|CANT|CANTIDAD|QTY|NUM|COD)/i;
    const scores = {};
    for (const k of keys){
      if (bad.test(k)) continue;
      let cnt=0, sum=0;
      for (let i=0;i<Math.min(300,recs.length);i++){
        const v = toNumber(recs[i][k]);
        if (v>0) { cnt++; sum+=v; }
      }
      scores[k] = { cnt, avg: cnt? (sum/cnt):0 };
    }
    const best = keys.filter(k => scores[k]?.cnt>0).sort((a,b)=>{
      const sa = scores[a], sb = scores[b];
      if (sa.cnt !== sb.cnt) return sb.cnt - sa.cnt;
      return (sa.avg||0) - (sb.avg||0);
    })[0];
    return best || 'PRECIOA';
  }

  const priceField = detectPriceField(records);

  const rows = [];
  let i = 0;
  for (const rec of records){
    i++;
    const codigoRaw = getVal(rec, ['NUM_ART']) ?? rec.NUM_ART ?? rec.num_art ?? pick(rec, ['codigo','cod','codart','articulo','id','ean','cod_barra','codigo_barra','codigobarra','barras','barcode','plu']);
    const codigo = String((codigoRaw == null || codigoRaw === '') ? ('P'+String(i).padStart(6,'0')) : codigoRaw).trim();
    const nombre = String(getVal(rec, ['DESC']) ?? rec.DESC ?? rec.desc ?? pick(rec, ['nombre','descrip','descripcion','desc','articulo']) ?? '').trim();
    let precio = toNumber(getVal(rec, [priceField]) ?? rec[priceField] ?? pick(rec, ['PRECIOA','PRECIO','PVENTA','PV','PVP','precio','precio1','pventa','pv','precio_venta','monto','importe','pre','prc']));
    precio = Number((precio * scale).toFixed(2));
    let adjusted = false;
    const recibenRaw = getVal(rec, ['RECIBEN']) ?? rec.RECIBEN ?? rec.reciben;
    const recibenTxt = String(recibenRaw||'').trim().toUpperCase();
    const packUnitsDbf = toNumber(getVal(rec, ['PAQUETE']) ?? rec.PAQUETE ?? rec.paquete);
    if (packUnitsDbf > 1 && (recibenTxt === 'UN' || recibenTxt === 'U' || recibenTxt === 'UNIDAD' || recibenTxt === 'UNIDADES')){
      const unit = precio / packUnitsDbf;
      if (unit > 0 && Number.isFinite(unit)){
        precio = Number(unit.toFixed(2));
        adjusted = true;
      }
    }
    if (!adjusted && nombre && precio > 0){
      precio = normalizeUnitPriceFromName(nombre, precio);
    }
    const stock = toNumber(getVal(rec, ['STOCK']) ?? rec.STOCK ?? rec.stock ?? pick(rec, ['stock','exist','existencia','cantidad','cant','stock_actual']) ?? 0);
    if (!nombre) continue;
    rows.push({ codigo, nombre: nombre.replace(/;/g, ',').replace(/\r|\n/g,' '), precio, stock });
  }

  const db = new Database(DB_PATH);
  db.pragma('journal_mode = WAL');
  db.exec(`
    CREATE TABLE IF NOT EXISTS productos (
      id         INTEGER PRIMARY KEY AUTOINCREMENT,
      codigo     TEXT UNIQUE NOT NULL,
      nombre     TEXT NOT NULL,
      precio     REAL NOT NULL DEFAULT 0,
      activo     INTEGER NOT NULL DEFAULT 1
    );
    CREATE TABLE IF NOT EXISTS inventario (
      producto_id  INTEGER PRIMARY KEY,
      stock_actual REAL NOT NULL DEFAULT 0,
      FOREIGN KEY (producto_id) REFERENCES productos(id) ON DELETE CASCADE
    );
  `);

  function hasColumn(table, col){
    try{
      const rows = db.prepare(`PRAGMA table_info(${table})`).all();
      return rows.some(r => String(r.name).toLowerCase() === String(col).toLowerCase());
    }catch{ return false; }
  }

  const tx = db.transaction((data)=>{
    const prodHasCreated = hasColumn('productos','created_at');
    const prodHasUpdated = hasColumn('productos','updated_at');
    const invHasUpdated  = hasColumn('inventario','updated_at');

    const prodCols = ['codigo','nombre','precio','activo'];
    const prodVals = ['?','?','?','1'];
    if (prodHasCreated) { prodCols.push('created_at'); prodVals.push("datetime('now')"); }
    if (prodHasUpdated) { prodCols.push('updated_at'); prodVals.push("datetime('now')"); }
    const upSet = [ 'nombre = excluded.nombre', 'precio = excluded.precio', 'activo = 1' ];
    if (prodHasUpdated) upSet.push("updated_at = datetime('now')");
    const upProd = db.prepare(`
      INSERT INTO productos (${prodCols.join(', ')})
      VALUES (${prodVals.join(', ')})
      ON CONFLICT(codigo) DO UPDATE SET ${upSet.join(', ')}
    `);

    const selId = db.prepare('SELECT id FROM productos WHERE codigo = ?');

    const invCols = ['producto_id','stock_actual'];
    const invVals = ['?','?'];
    const invSet  = ['stock_actual = excluded.stock_actual'];
    if (invHasUpdated) { invCols.push('updated_at'); invVals.push("datetime('now')"); invSet.push("updated_at = datetime('now')"); }
    const upInv = db.prepare(`
      INSERT INTO inventario (${invCols.join(', ')})
      VALUES (${invVals.join(', ')})
      ON CONFLICT(producto_id) DO UPDATE SET ${invSet.join(', ')}
    `);
    let inserted=0, updated=0;
    for (const r of data){
      const existed = !!selId.get(r.codigo);
      upProd.run(r.codigo, r.nombre, r.precio);
      const row = selId.get(r.codigo);
      upInv.run(row.id, r.stock);
      if (existed) updated++; else inserted++;
    }
    return { inserted, updated };
  });

  const stats = tx(rows);
  console.log('OK', { db: DB_PATH, total: rows.length, inserted: stats.inserted, updated: stats.updated });
}

main();
