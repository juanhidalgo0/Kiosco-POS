// admin.js — v14 (unfreeze UI tras guardar / ajustar)
console.log('admin.js v14');

const $  = s => document.querySelector(s);
const $$ = s => Array.from(document.querySelectorAll(s));

/* ============= Helpers HTTP ============= */
async function get(url){
  const r = await fetch(url, { credentials:'include' });
  if(!r.ok) throw new Error(await r.text().catch(()=>r.statusText));
  return r.json().catch(()=> ({}));
}
async function post(url, body){
  const r = await fetch(url, { method:'POST', headers:{'Content-Type':'application/json'}, credentials:'include', body: JSON.stringify(body) });
  if(!r.ok) throw new Error(await r.text().catch(()=>r.statusText));
  return r.json().catch(()=> ({}));
}
async function put(url, body){
  const r = await fetch(url, { method:'PUT', headers:{'Content-Type':'application/json'}, credentials:'include', body: JSON.stringify(body) });
  if(!r.ok) throw new Error(await r.text().catch(()=>r.statusText));
  return r.json().catch(()=> ({}));
}

/* ============= Anti-freeze util ============= */
function unfreezeUI() {
  try {
    // 1) Ocultar/remover modales y backdrops que hayan quedado
    $$('.modal, .modal-card, .modal-backdrop, [role="dialog"]').forEach(el => {
      // si es backdrop o overlay, lo saco; si es modal conocido, lo oculto
      if (el.classList.contains('modal-backdrop')) el.remove();
      else {
        el.classList.add('hidden');
        el.style.display = 'none';
      }
    });

    // 2) Limpiar atributos que bloquean interacción
    $$('[inert], [aria-hidden="true"]').forEach(el => {
      el.removeAttribute('inert');
      if (el.getAttribute('aria-hidden') === 'true') el.removeAttribute('aria-hidden');
    });

    // 3) Restablecer body
    document.body.style.pointerEvents = '';
    document.body.style.overflow = '';

    // 4) Reenfocar un input útil
    const q = $('#q') || $('input[type="search"]') || $('input:not([type="hidden"])') || $('textarea');
    if (q) { q.focus(); q.select?.(); }
  } catch (e) {
    console.warn('unfreezeUI error:', e);
  }
}

/* ============= UI util ============= */
function setDiag({health, count, msg} = {}){
  const H = $('#diag-health'), C = $('#diag-count'), M = $('#diag-msg');
  if (H){ H.textContent = health ? 'ok' : 'error'; H.className = health ? 'ok' : 'err'; }
  if (C){ C.textContent = String(count ?? 0); C.className = (count && count > 0) ? 'ok' : 'err'; }
  if (M) M.textContent = msg || '';
}
function numVal(v){
  if(v==null) return null;
  const t=String(v).trim();
  if(!t) return null;
  const n=Number(t.replace(',','.'));
  return Number.isFinite(n)?n:null;
}

/* ============= Productos ============= */
let seleccionado = null;

function resetForm(){
  $('#prod-id').value=''; $('#prod-codigo').value=''; $('#prod-nombre').value='';
  $('#prod-precio').value=''; $('#prod-stock').value=''; $('#prod-activo').checked=true;
  $('#prod-info').textContent='Sin seleccionar'; seleccionado=null;
  $('#ajuste-sel').textContent='Sin producto seleccionado';
  $('#stk-delta').value=''; $('#stk-set').value='';
}

function fillForm(p){
  $('#prod-id').value     = p.id ?? '';
  $('#prod-codigo').value = p.codigo || '';
  $('#prod-nombre').value = p.nombre || '';
  $('#prod-precio').value = String(p.precio ?? '');
  $('#prod-stock').value  = String(p.stock ?? 0);
  $('#prod-activo').checked = !!p.activo;
  $('#prod-info').textContent = `ID ${p.id} • actualizado: ${p.updated_at || '-'}`;
  seleccionado = p;
  $('#ajuste-sel').textContent = `Producto: #${p.id} — ${p.nombre} (stock: ${p.stock ?? 0})`;
}

function renderTabla(rows){
  const tbody = $('#tbody');
  if (!tbody) return;
  if (!rows || !rows.length){
    tbody.innerHTML = `<tr><td colspan="7" style="text-align:center;opacity:.7;padding:12px;">Sin productos</td></tr>`;
    return;
  }
  tbody.innerHTML = rows.map(r => `
    <tr>
      <td>${r.id}</td>
      <td>${r.codigo || ''}</td>
      <td>${r.nombre || ''}</td>
      <td>${Number(r.precio||0).toFixed(2)}</td>
      <td>${Number(r.stock||0)}</td>
      <td>${r.activo ? 'Sí' : 'No'}</td>
      <td><button class="btn-ghost" data-ed="${r.id}">Editar</button></td>
    </tr>
  `).join('');

  $$('#tbody [data-ed]').forEach(btn => {
    btn.addEventListener('click', async () => {
      try {
        const id = Number(btn.dataset.ed);
        const p  = await get(`/api/admin/productos/${id}`);
        fillForm(p);
        window.scrollTo({ top: 0, behavior:'smooth' });
      } catch {
        setDiag({ health:false, msg:'Error al cargar producto' });
        alert('No se pudo cargar el producto.');
        unfreezeUI(); // por si el alert/scroll dejó algo raro
      }
    });
  });
}

async function cargarTabla(){
  const q = ($('#q')?.value || '').trim();
  const inactivos = $('#ver-inactivos')?.checked ? '1' : '0';
  let url = `/api/admin/productos?inactivos=${inactivos}`;
  if (q) url += `&q=${encodeURIComponent(q)}`;
  try {
    const rows = await get(url);
    renderTabla(rows);
    setDiag({ health:true, count: rows.length, msg: rows.length ? '' : 'Sin productos' });
  } catch (err1) {
    try {
      const rows = await get('/api/admin/productos/all');
      renderTabla(rows);
      setDiag({ health:true, count: rows.length, msg: '(fallback /all)' });
    } catch {
      renderTabla([]);
      setDiag({ health:false, msg:'Error cargando listado' });
    } finally {
      unfreezeUI();
    }
  }
}

/* Ingresar por código */
const codeModal  = $('#code-modal');
const codeInput  = $('#code-input');
$('#btn-ingresar')?.addEventListener('click', e=>{ e.preventDefault(); resetForm(); codeModal.classList.remove('hidden'); setTimeout(()=> codeInput?.focus(), 0); });
$('#code-cancel')?.addEventListener('click', ()=> { codeModal.classList.add('hidden'); unfreezeUI(); });
$('#code-accept')?.addEventListener('click', ()=> { const v = codeInput.value; codeModal.classList.add('hidden'); handleCodeFlow(v); unfreezeUI(); });
codeInput?.addEventListener('keydown', e=>{
  if (e.key==='Enter'){ e.preventDefault(); const v=codeInput.value; codeModal.classList.add('hidden'); handleCodeFlow(v); unfreezeUI(); }
  if (e.key==='Escape'){ e.preventDefault(); codeModal.classList.add('hidden'); unfreezeUI(); }
});

async function handleCodeFlow(raw){
  const code = String(raw||'').trim(); if(!code) return;
  try{
    const rows = await get(`/api/admin/productos?q=${encodeURIComponent(code)}&inactivos=1`);
    const exact = (rows||[]).find(p => String(p.codigo||'').toLowerCase() === code.toLowerCase());
    if (exact){ fillForm(exact); setDiag({ health:true, msg:'Código encontrado' }); }
    else { resetForm(); $('#prod-codigo').value = code; $('#prod-nombre').focus(); setDiag({ health:true, msg:'Código nuevo: completá datos' }); }
  }catch{ setDiag({ health:false, msg:'Error buscando código' }); }
  finally { unfreezeUI(); }
}

/* Guardar producto */
$('#form-prod')?.addEventListener('submit', async (e)=>{
  e.preventDefault();
  try{
    const id = Number($('#prod-id').value || '') || null;
    const body = {
      codigo: ($('#prod-codigo').value || '').trim() || null,
      nombre: ($('#prod-nombre').value || '').trim(),
      precio: numVal($('#prod-precio').value),
      stock : numVal($('#prod-stock').value),
      activo: $('#prod-activo').checked ? 1 : 0
    };
    if (!body.nombre || !(body.precio > 0)) return alert('Nombre y precio (>0) son obligatorios.');
    const saved = id ? await put(`/api/admin/productos/${id}`, body) : await post('/api/admin/productos', body);
    fillForm(saved);
    await cargarTabla();
    // Evitar que algún overlay quede abierto: limpiamos y devolvemos el foco
    unfreezeUI();
    // Mejor sin alert: reemplazo por toast simple
    console.log('✅ Guardado con éxito.');
  }catch(err){
    alert('No se pudo guardar.');
  } finally {
    unfreezeUI();
  }
});

/* Ajuste de stock */
$('#btn-ajustar')?.addEventListener('click', async e=>{
  e.preventDefault();
  if (!seleccionado?.id) return alert('Elegí un producto (Editar).');
  const d = String($('#stk-delta').value||'').trim();
  const s = String($('#stk-set').value||'').trim();
  const body = { producto_id: seleccionado.id };
  if (s) body.set = numVal(s);
  else if (d) body.delta = numVal(d);
  else return alert('Ingresá Delta o Set.');
  try {
    const upd = await post('/api/admin/inventario/ajuste', body);
    fillForm(upd);
    await cargarTabla();
  } catch {
    alert('No se pudo ajustar stock.');
  } finally {
    unfreezeUI();
  }
});

/* Defensa: evitar keydown globales asesinos de inputs */
document.addEventListener('keydown', (e)=>{
  // Si el target es un input/textarea/select, no bloqueamos escribir
  const el = e.target;
  const isField = /^(INPUT|TEXTAREA|SELECT)$/.test(el?.tagName);
  if (!isField) return;
  // Nunca hacemos preventDefault acá para que puedas tipear siempre
}, true);

/* Init */
document.addEventListener('DOMContentLoaded', ()=>{
  cargarTabla();
  // Por si la vista ya entra “congelada”
  setTimeout(unfreezeUI, 50);
});
