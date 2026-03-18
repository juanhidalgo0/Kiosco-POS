const fs = require('fs');
const path = require('path');

function toLE16(n){ const b = Buffer.alloc(2); b.writeUInt16LE(n); return b; }
function toLE32(n){ const b = Buffer.alloc(4); b.writeUInt32LE(n); return b; }

function findPng(){
  const base = path.join(process.cwd(), 'public', 'img');
  const candidates = ['icon.png', 'Icon.png', 'logo.png', 'Logo.png'];
  for (const name of candidates){
    const p = path.join(base, name);
    if (fs.existsSync(p)) return p;
  }
  throw new Error('PNG icon not found in public/img');
}

function parseSize(buf){
  if (buf.length < 24) throw new Error('Invalid PNG');
  const sig = buf.slice(0,8);
  if (!sig.equals(Buffer.from([0x89,0x50,0x4E,0x47,0x0D,0x0A,0x1A,0x0A]))) throw new Error('Not a PNG');
  const ihdrLen = buf.readUInt32BE(8);
  const ihdrTag = buf.slice(12,16).toString('ascii');
  if (ihdrTag !== 'IHDR') throw new Error('IHDR not found');
  const w = buf.readUInt32BE(16);
  const h = buf.readUInt32BE(20);
  return { w, h };
}

function buildIco(pngBuf){
  const { w, h } = parseSize(pngBuf);
  const header = Buffer.alloc(6);
  header.writeUInt16LE(0, 0);
  header.writeUInt16LE(1, 2);
  header.writeUInt16LE(1, 4);

  const entry = Buffer.alloc(16);
  entry[0] = w >= 256 ? 0 : w;
  entry[1] = h >= 256 ? 0 : h;
  entry[2] = 0;
  entry[3] = 0;
  toLE16(1).copy(entry, 4);
  toLE16(32).copy(entry, 6);
  toLE32(pngBuf.length).copy(entry, 8);
  toLE32(22).copy(entry, 12);

  return Buffer.concat([header, entry, pngBuf]);
}

function main(){
  const pngPath = findPng();
  const pngBuf = fs.readFileSync(pngPath);
  const icoBuf = buildIco(pngBuf);
  const outPath = path.join(process.cwd(), 'public', 'img', 'icon.ico');
  fs.writeFileSync(outPath, icoBuf);
  process.stdout.write(outPath);
}

main();

