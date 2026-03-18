const fs = require('fs');
const path = require('path');

function toNumber(x){
  if (x == null) return 0;
  if (typeof x === 'number') return Number.isFinite(x) ? x : 0;
  let s = String(x).trim();
  if (/^\d{1,3}(\.\d{3})+(,\d+)?$/.test(s)) {
    s = s.replace(/\./g, '').replace(/,/g, '.');
  } else {
    s = s.replace(/,/g, '.');
  }
  s = s.replace(/[^0-9.\-]/g,'');
  const n = Number(s);
  return Number.isFinite(n) ? n : 0;
}

function pick(rec, keys){
  for (const k of keys){
    if (rec[k] != null) return rec[k];
    const ku = k.toUpperCase();
    const kl = k.toLowerCase();
    if (rec[ku] != null) return rec[ku];
    if (rec[kl] != null) return rec[kl];
  }
  return null;
}

function getVal(rec, candidates){
  const keys = Object.keys(rec || {});
  const norm = (s)=> String(s).replace(/\s|_/g,'').toUpperCase();
  const candNorm = candidates.map(norm);
  for (const key of keys){
    const nk = norm(key);
    if (candNorm.includes(nk)) return rec[key];
  }
  return null;
}

async function main(){
  let DBFFile;
  try { DBFFile = require('dbffile').DBFFile; } catch (e) {
    console.error('Falta dependencia dbffile. Ejecuta: npm i dbffile');
    process.exit(1);
  }

  const dbfPath = process.env.DBF_PATH || path.join(process.cwd(),'data','imports','ARTICULO.DBF');
  const csvPath = process.env.CSV_PATH || path.join(process.cwd(),'data','imports','productos.csv');

  if (!fs.existsSync(dbfPath)){
    console.error('No existe ARTICULO.DBF en', dbfPath);
    process.exit(1);
  }

  const dbf = await DBFFile.open(dbfPath);
  const records = await dbf.readRecords(dbf.recordCount);
  if (!records.length){
    console.error('DBF sin registros');
    process.exit(1);
  }

  const rows = [];
  const precioVals = records.slice(0, Math.min(200, records.length)).map(r => toNumber(r.PRECIOA ?? r.precioa));
  const multiples100 = precioVals.filter(v => Number.isFinite(v) && Math.abs(v % 100) < 1e-9).length;
  const avg = precioVals.reduce((a,b)=>a+(Number.isFinite(b)?b:0),0) / (precioVals.length||1);
  const scale = (multiples100 / (precioVals.length||1) > 0.8 && avg > 10000) ? 0.01 : 1;

  let i = 0;
  for (const rec of records){
    i++;
    const codigoRaw = (getVal(rec, ['NUM_ART']) ?? rec.NUM_ART ?? rec.num_art ?? pick(rec, ['codigo','cod','codart','articulo','id','ean','cod_barra','codigo_barra','codigobarra','barras','barcode','plu']));
    const codigo = String((codigoRaw == null || codigoRaw === '') ? ('P'+String(i).padStart(6,'0')) : codigoRaw).trim();
    let nombre = String(getVal(rec, ['DESC']) ?? rec.DESC ?? rec.desc ?? pick(rec, ['nombre','descrip','descripcion','desc','articulo']) ?? '').trim();
    let precio = toNumber(getVal(rec, ['PRECIOA']) ?? rec.PRECIOA ?? rec.precioa ?? pick(rec, ['precio','precio1','pventa','pv','precio_venta','monto','importe','pre','prc']));
    precio = Number((precio * scale).toFixed(2));
    const stock  = toNumber(getVal(rec, ['STOCK']) ?? rec.STOCK ?? rec.stock ?? pick(rec, ['stock','exist','existencia','cantidad','cant','stock_actual']));
    if (!nombre) continue;
    nombre = nombre.replace(/;/g, ',').replace(/\r|\n/g, ' ');
    rows.push(`${codigo};${nombre};${precio};${stock}`);
  }

  fs.mkdirSync(path.dirname(csvPath), { recursive: true });
  const out = ['codigo;nombre;precio;stock', ...rows].join('\n');
  fs.writeFileSync(csvPath, out, 'utf8');
  console.log('CSV generado:', csvPath, 'filas:', rows.length);
}

main();
