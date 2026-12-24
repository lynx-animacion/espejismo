// ESPEJISMO · Ciudadela: mapa 2D (SVG generado desde datos), mover/zoom, lugares y creación de espacios.
// Estilos en css/espejismo.css (compartido) y css/ciudadela.css.
// Los lugares abiertos por cuentas vienen de la nube (js/nube.js) y la gente adentro se cuenta en vivo (canal "ciudadela").
// Sin cuenta, los lugares que creás quedan en este navegador y se pagan con clicks de ejemplo.
{
'use strict';
const NS = 'http://www.w3.org/2000/svg';
const CLAVE_LOFT = 'espejismo-monoambiente-v1', CLAVE = 'espejismo-ciudadela-v1';
const leer = (k) => { try{ return JSON.parse(localStorage.getItem(k) || 'null'); }catch{ return null; } };
const guardar = (k,v) => { try{ localStorage.setItem(k, JSON.stringify(v)); }catch{} };
const esc = (s) => String(s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const miles = (n) => n.toLocaleString('es-AR');

// el color de las calles es el fondo que el usuario eligió para su loft
const fondo = leer(CLAVE_LOFT)?.habitacion?.colorFondo;
if(typeof fondo === 'string' && /^#[0-9a-f]{6}$/i.test(fondo)) document.documentElement.style.setProperty('--fondo', fondo);

// ---------- Trama (inspirada en un barrio de damero con avenidas, diagonal, parque y rotonda) ----------
const W = 1400, H = 1000;
const XS = [40, 150, 255, 355, 450, 545, 650, 750, 850, 955, 1060, 1160, 1265, 1365];     // ejes de calles verticales
const YS = [80, 170, 250, 330, 410, 490, 570, 655, 745, 830, 920];                         // ejes de calles horizontales
const ANCHO_X = {5:30, 9:30};                    // avenidas verticales
const ANCHO_Y = {0:46, 7:26, 10:46};             // avenidas horizontales
const CALLE = 16;
const wx = (i) => ANCHO_X[i] ?? CALLE, wy = (j) => ANCHO_Y[j] ?? CALLE;
const AVENIDAS = [
  {tipo:'h', j:0, nombre:'Av. del Espejismo', tx:800},
  {tipo:'h', j:10, nombre:'Av. Neón', tx:820},
  {tipo:'h', j:7, nombre:'Paseo Vinilo', tx:420},
  {tipo:'v', i:5, nombre:'Av. Serigrafía', ty:640},
  {tipo:'v', i:9, nombre:'Av. Fotocopia', ty:300},
];
const CALLES = [
  {tipo:'h', j:1, nombre:'TINTA', tx:1210}, {tipo:'h', j:2, nombre:'PÍXEL', tx:700}, {tipo:'h', j:3, nombre:'FANZINE', tx:1010},
  {tipo:'h', j:5, nombre:'TRAMA', tx:700}, {tipo:'h', j:6, nombre:'STENCIL', tx:1210}, {tipo:'h', j:8, nombre:'AFICHE', tx:310},
  {tipo:'v', i:3, nombre:'RUIDO', ty:770}, {tipo:'v', i:7, nombre:'VINILO', ty:450}, {tipo:'v', i:11, nombre:'ECO', ty:610},
];
const DIAGONAL = {a:[0,440], b:[470,40], nombre:'Diagonal Glitch'};
const PARQUE = {celdas:[[0,4],[1,4],[0,5],[1,5]], nombre:'Parque Salpicadura'};
const ROTONDA = {x:XS[10], y:YS[8], r:50, nombre:'Plaza Glitch'};

// ---------- Stencils para marcar espacios públicos (provisorios) ----------
const STENCILS = {
  rayo:'M13 2L4 14h6l-1 8 9-12h-6l1-8z',
  estrella:'M12 2l3 7 7 .6-5.4 4.6 1.7 7L12 17.4 5.7 21.2l1.7-7L2 9.6 9 9z',
  ojo:'M12 5C6 5 2 12 2 12s4 7 10 7 10-7 10-7-4-7-10-7zm0 11a4 4 0 110-8 4 4 0 010 8z',
  corona:'M3 18h18l-1-10-5 4-3-7-3 7-5-4z',
};
const TIPOS = {
  bar:{nombre:'Bar', costo:500, pin:'M7 4h10l-1 7a4 4 0 01-8 0zM12 15v5M8 20h8'},
  disco:{nombre:'Discoteca', costo:800, pin:'M9 18V6l10-2v12M9 18a2 2 0 11-4 0 2 2 0 014 0zM19 16a2 2 0 11-4 0 2 2 0 014 0z'},
  publico:{nombre:'Espacio público', costo:200},
  loft:{nombre:'Tu loft', pin:'M4 11l8-7 8 7v9H4zM10 20v-6h4v6'},
};

// ---------- Lugares ----------
// Los de ejemplo y los lotes libres están en js/datos.js (también los usa espacio.html); los reales vienen de la nube.
const DATOS = window.ESPEJISMO.datos, {LUGARES, LOTES} = DATOS;
let reales = [];            // lugares abiertos por cuentas (js/nube.js)
const vivos = {};           // gente adentro ahora, por lugar (canal en vivo "ciudadela")
const nube = () => window.ESPEJISMO.nube;
const conCuenta = () => !!nube()?.sesion;
let soyAdmin = false;   // cuenta admin: botón para cerrar lugares ajenos (la base lo comprueba igual)

// ---------- Estado del usuario (en el servidor será su cuenta) ----------
const est = Object.assign({clicks:1250, creados:[]}, leer(CLAVE) || {});
if(!Array.isArray(est.creados)) est.creados = [];
const persistir = () => guardar(CLAVE, est);
// el nombre del dueño lleva a su perfil (datos de ejemplo en js/datos.js)
const duenio = (n) => { const url = window.ESPEJISMO?.datos?.enlace(n); return url ? `<a href="${url}">${esc(n)}</a>` : esc(n); };
// con cuenta, los lugares de este navegador no cuentan (nadie más los ve)
const locales = () => conCuenta() ? [] : est.creados;
const lugarDe = (id) => reales.find(c => c.id === id) || locales().find(c => c.id === id) || LUGARES.find(l => l.id === id);
const esLoteLibre = (id) => LOTES.includes(id) && !reales.some(c => c.id === id) && !locales().some(c => c.id === id);
const esPropio = (l) => !!l && (l.propio || l.duenio === 'vos');
const personasEn = (l) => (l.personas || 0) + (vivos[l.id] || 0);
const genteTotal = () => [...LUGARES, ...reales, ...locales()].reduce((a, l) => a + (l.tipo === 'loft' ? 0 : personasEn(l)), 0);
const textoPersonas = (n) => n ? `<b>${n}</b> ${n === 1 ? 'persona' : 'personas'} adentro ahora` : 'No hay nadie adentro ahora';

// ---------- Utilidades SVG ----------
const svg = document.getElementById('mapa');
function el(tag, attrs = {}, padre){
  const n = document.createElementNS(NS, tag);
  for(const [k,v] of Object.entries(attrs)) n.setAttribute(k, v);
  if(padre) padre.append(n);
  return n;
}
function etiqueta(padre, x, y, texto){
  const g = el('g', {class:'etq', transform:`translate(${x} ${y})`}, padre);
  const t = el('text', {x:0, y:0, 'text-anchor':'middle', 'dominant-baseline':'central'}, g); t.textContent = texto;
  const w = Math.max(40, texto.length * 8.6 + 16);
  const r = el('rect', {x:-w/2, y:-12, width:w, height:24}); g.insertBefore(r, t);
  return g;
}

// ---------- Dibujo ----------
let lienzo;
const celdas = {};
function dibujar(){
  svg.innerHTML = '';
  svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
  const defs = el('defs', {}, svg);
  const pat = el('pattern', {id:'rayado', width:10, height:10, patternUnits:'userSpaceOnUse', patternTransform:'rotate(45)'}, defs);
  el('rect', {width:10, height:10, fill:'#fff'}, pat); el('rect', {width:3.5, height:10, fill:'#111'}, pat);
  for(const [n,d] of Object.entries(STENCILS)){ const s = el('symbol', {id:'st-'+n, viewBox:'0 0 24 24'}, defs); el('path', {d}, s); }

  lienzo = el('g', {id:'lienzo'}, svg);
  const mapa = el('g', {transform:`rotate(-2.5 ${W/2} ${H/2}) skewX(-4)`}, lienzo);
  el('rect', {x:-400, y:-300, width:W+800, height:H+600, fill:'var(--fondo)'}, mapa);

  // avenidas (bandas amarillas con bordes negros)
  for(const a of AVENIDAS){
    if(a.tipo === 'h'){ const w = wy(a.j); el('rect', {x:-400, y:YS[a.j]-w/2, width:W+800, height:w, fill:'var(--amarillo)', stroke:'var(--negro)', 'stroke-width':3}, mapa); }
    else { const w = wx(a.i); el('rect', {x:XS[a.i]-w/2, y:-300, width:w, height:H+600, fill:'var(--amarillo)', stroke:'var(--negro)', 'stroke-width':3}, mapa); }
  }
  // cantero central verde de la avenida de arriba
  for(let x = -60; x < W+60; x += 120) if(x+84 < 640 || x > 960) el('rect', {x, y:YS[0]-5, width:84, height:10, fill:'#00b56a', stroke:'var(--negro)', 'stroke-width':2}, mapa);

  const sombras = el('g', {}, mapa), manzanas = el('g', {}, mapa);
  const enParque = (i,j) => PARQUE.celdas.some(([a,b]) => a===i && b===j);
  for(let i=0; i<XS.length-1; i++) for(let j=0; j<YS.length-1; j++){
    if(enParque(i,j)) continue;
    const x0 = XS[i] + wx(i)/2, x1 = XS[i+1] - wx(i+1)/2, y0 = YS[j] + wy(j)/2, y1 = YS[j+1] - wy(j+1)/2;
    const id = `m${i}-${j}`; celdas[id] = {x:(x0+x1)/2, y:(y0+y1)/2, w:x1-x0, h:y1-y0};
    el('rect', {class:'sombra', x:x0+6, y:y0+6, width:x1-x0, height:y1-y0}, sombras);
    const g = el('g', {'data-id':id}, manzanas);
    el('rect', {class:'mz', x:x0, y:y0, width:x1-x0, height:y1-y0}, g);
  }
  // parque (las cuatro celdas unidas, con el borde derecho en diagonal)
  const p0 = XS[0] + wx(0)/2, p1 = XS[2] - wx(2)/2, q0 = YS[4] + wy(4)/2, q1 = YS[6] - wy(6)/2;
  const pts = `${p0},${q0} ${p1},${q0} ${p1-40},${q1} ${p0},${q1}`;
  el('polygon', {points:pts.split(' ').map(s=>{const [a,b]=s.split(',');return `${+a+6},${+b+6}`;}).join(' '), class:'sombra'}, sombras);
  el('polygon', {points:pts, class:'parque'}, manzanas);
  for(const [k,txt] of [[-9,'PARQUE'],[9,'SALPICADURA']]){ const tp = el('text', {x:(p0+p1)/2-14, y:(q0+q1)/2+k, 'text-anchor':'middle', 'dominant-baseline':'central', class:'calle-txt', style:'font-size:14px;fill:#111'}, mapa); tp.textContent = txt; }

  // diagonal (corta la trama de arriba a la izquierda)
  const [ax,ay] = DIAGONAL.a, [bx,by] = DIAGONAL.b;
  el('line', {x1:ax-200, y1:ay+(ay-by)/(bx-ax)*200, x2:bx+60, y2:by-(ay-by)/(bx-ax)*60, stroke:'var(--negro)', 'stroke-width':40}, mapa);
  el('line', {x1:ax-200, y1:ay+(ay-by)/(bx-ax)*200, x2:bx+60, y2:by-(ay-by)/(bx-ax)*60, stroke:'var(--amarillo)', 'stroke-width':33}, mapa);
  const ang = Math.atan2(by-ay, bx-ax) * 180 / Math.PI;
  const td = el('text', {class:'av-txt', 'text-anchor':'middle', 'dominant-baseline':'central', transform:`translate(${(ax+bx)/2} ${(ay+by)/2}) rotate(${ang})`}, mapa); td.textContent = DIAGONAL.nombre.toUpperCase();

  // rotonda con plaza
  el('circle', {cx:ROTONDA.x, cy:ROTONDA.y, r:ROTONDA.r+26, fill:'var(--fondo)', stroke:'var(--negro)', 'stroke-width':3}, mapa);
  const plaza = el('g', {'data-id':'plaza'}, mapa);
  el('circle', {cx:ROTONDA.x+6, cy:ROTONDA.y+6, r:ROTONDA.r, class:'sombra'}, plaza);
  el('circle', {cx:ROTONDA.x, cy:ROTONDA.y, r:ROTONDA.r, class:'mz parque'}, plaza);
  celdas.plaza = {x:ROTONDA.x, y:ROTONDA.y, w:ROTONDA.r*2, h:ROTONDA.r*2};

  // nombres de avenidas y calles
  for(const a of AVENIDAS){
    const t = a.tipo === 'h'
      ? el('text', {x:a.tx, y:YS[a.j], class:'av-txt', 'text-anchor':'middle', 'dominant-baseline':'central', style:a.j===7?'font-size:15px':''}, mapa)
      : el('text', {class:'av-txt', 'text-anchor':'middle', 'dominant-baseline':'central', transform:`translate(${XS[a.i]} ${a.ty}) rotate(-90)`, style:'font-size:16px'}, mapa);
    t.textContent = a.nombre.toUpperCase();
  }
  for(const c of CALLES){
    const t = c.tipo === 'h'
      ? el('text', {x:c.tx, y:YS[c.j], class:'calle-txt', 'text-anchor':'middle', 'dominant-baseline':'central'}, mapa)
      : el('text', {class:'calle-txt', 'text-anchor':'middle', 'dominant-baseline':'central', transform:`translate(${XS[c.i]} ${c.ty}) rotate(-90)`}, mapa);
    t.textContent = c.nombre;
  }

  // lugares y lotes
  const capaPines = el('g', {}, mapa);
  const todos = [...LUGARES, ...reales, ...locales()];
  for(const l of todos){
    const g = svg.querySelector(`[data-id="${l.id}"]`), c = celdas[l.id]; if(!g || !c) continue;
    marcarInteractivo(g, l.tipo === 'loft' ? 't-loft' : 't-'+l.tipo, `${TIPOS[l.tipo].nombre}: ${l.nombre}`);
    if(l.tipo === 'publico'){
      const s = Math.min(c.w, c.h) * (l.id === 'plaza' ? 0.62 : 0.56);
      if(l.stencilUrl) el('image', {href:l.stencilUrl, x:c.x-s/2, y:c.y-s/2-6, width:s, height:s, class:'stencil propio marca t-publico', preserveAspectRatio:'xMidYMid meet'}, capaPines);
      else el('use', {href:'#st-'+l.stencil, x:c.x-s/2, y:c.y-s/2-6, width:s, height:s, class:'stencil marca t-publico'}, capaPines);
    } else {
      const pin = el('g', {class:`pin marca t-${l.tipo}`, transform:`translate(${c.x} ${c.y-10})`}, capaPines);
      el('rect', {x:-19, y:-19, width:38, height:38}, pin);
      el('path', {class:'ico', d:TIPOS[l.tipo].pin, transform:'translate(-12 -12)'}, pin);
    }
    etiqueta(capaPines, c.x, c.y + c.h/2 - 4, l.nombre).classList.add('marca', 't-'+l.tipo, ...(l.tipo === 'loft' ? ['loft'] : []));
  }
  for(const id of LOTES.filter(esLoteLibre)){
    const g = svg.querySelector(`[data-id="${id}"]`); if(!g) continue;
    g.classList.add('lote'); marcarInteractivo(g, 'lote', 'Lote libre');
  }
  aplicarVista();
}
function marcarInteractivo(g, clase, etiquetaAccesible){
  g.classList.add('interactivo', clase);
  g.setAttribute('tabindex', '0'); g.setAttribute('role', 'button'); g.setAttribute('aria-label', etiquetaAccesible);
}

// ---------- Mover y hacer zoom ----------
const marco = document.getElementById('marco');
const vista = {s:1, x:0, y:0};
function aplicarVista(){ if(lienzo) lienzo.setAttribute('transform', `translate(${vista.x} ${vista.y}) scale(${vista.s})`); }
function encuadrar(){
  vista.s = 1; vista.x = 0; vista.y = 0;
  // en pantallas angostas el mapa entero queda chico: arranca más cerca, centrado
  const r = svg.getBoundingClientRect();
  if(r.width && r.width < 600){ const s = 1.8; vista.s = s; vista.x = W/2 - W/2*s; vista.y = H/2 - H/2*s; }
  aplicarVista();
}
// convierte un punto de pantalla a coordenadas del viewBox
function aSvg(cx, cy){ const r = svg.getBoundingClientRect(), k = Math.min(r.width/W, r.height/H); return {x:(cx - r.left - (r.width - W*k)/2)/k, y:(cy - r.top - (r.height - H*k)/2)/k}; }
function zoomEn(px, py, factor){
  const s = Math.min(4, Math.max(0.8, vista.s * factor)), f = s / vista.s;
  vista.x = px - (px - vista.x) * f; vista.y = py - (py - vista.y) * f; vista.s = s; aplicarVista();
}
const ptrs = new Map(); let gesto = null;
svg.addEventListener('pointerdown', e => {
  svg.setPointerCapture(e.pointerId);
  ptrs.set(e.pointerId, {x:e.clientX, y:e.clientY, x0:e.clientX, y0:e.clientY});
  gesto = {movio:false, vx:vista.x, vy:vista.y, vs:vista.s, objetivo:e.target.closest('.interactivo')};
  if(ptrs.size === 2){ const [a,b] = [...ptrs.values()]; gesto.dist = Math.hypot(a.x-b.x, a.y-b.y); gesto.mid = aSvg((a.x+b.x)/2, (a.y+b.y)/2); gesto.movio = true; }
});
svg.addEventListener('pointermove', e => {
  const p = ptrs.get(e.pointerId); if(!p || !gesto) return;
  p.x = e.clientX; p.y = e.clientY;
  if(ptrs.size === 1){
    if(Math.hypot(p.x-p.x0, p.y-p.y0) > 6){ gesto.movio = true; svg.classList.add('arrastrando'); }
    if(gesto.movio){ const a = aSvg(p.x0, p.y0), b = aSvg(p.x, p.y); vista.x = gesto.vx + (b.x - a.x); vista.y = gesto.vy + (b.y - a.y); aplicarVista(); }
  } else if(ptrs.size === 2){
    const [a,b] = [...ptrs.values()], d = Math.hypot(a.x-b.x, a.y-b.y);
    vista.s = gesto.vs; vista.x = gesto.vx; vista.y = gesto.vy;
    zoomEn(gesto.mid.x, gesto.mid.y, d / gesto.dist);
  }
});
function soltar(e){
  ptrs.delete(e.pointerId); svg.classList.remove('arrastrando');
  if(e.type === 'pointerup' && gesto && !gesto.movio && ptrs.size === 0){
    const g = gesto.objetivo; if(g) seleccionar(g.dataset.id); else seleccionar(null);
  }
  if(ptrs.size === 0) gesto = null;
}
svg.addEventListener('pointerup', soltar); svg.addEventListener('pointercancel', soltar);
svg.addEventListener('wheel', e => { e.preventDefault(); const p = aSvg(e.clientX, e.clientY); zoomEn(p.x, p.y, e.deltaY < 0 ? 1.15 : 1/1.15); }, {passive:false});
svg.addEventListener('keydown', e => { const g = e.target.closest?.('.interactivo'); if(g && (e.key === 'Enter' || e.key === ' ')){ e.preventDefault(); seleccionar(g.dataset.id); } });
document.getElementById('zMas').onclick = () => zoomEn(W/2, H/2, 1.3);
document.getElementById('zMenos').onclick = () => zoomEn(W/2, H/2, 1/1.3);
document.getElementById('zCentro').onclick = encuadrar;

// ---------- Filtros ----------
document.querySelector('.filtros').addEventListener('click', e => {
  const b = e.target.closest('button'); if(!b) return;
  svg.dataset.filtro = b.dataset.f;
  document.querySelectorAll('.filtros button').forEach(x => x.setAttribute('aria-pressed', x === b));
});

// ---------- Panel de información ----------
const info = document.getElementById('info');
const toastEl = document.getElementById('toast'); let tt;
const toast = (m) => { toastEl.textContent = m; toastEl.classList.add('on'); clearTimeout(tt); tt = setTimeout(()=>toastEl.classList.remove('on'), 2400); };
// con cuenta, los clicks son los de tu cuenta (supabase/12_clicks.sql) y el lugar cuesta lo que diga el catálogo;
// sin cuenta (o sin 12_clicks.sql todavía), el saldo es el de ejemplo de este navegador
const enLaNube = () => conCuenta() && !!nube().clicks;
const misClicks = () => enLaNube() ? nube().clicks.saldo : est.clicks;
const costoDe = (tipo) => conCuenta() ? (nube().precio('lugar:' + tipo) || 0) : TIPOS[tipo].costo;   // 0: gratis
const alcanzaPara = (tipo) => misClicks() >= costoDe(tipo);
// con sesión, mientras llega el saldo de la cuenta se muestra "…" (y no el de ejemplo, que es otro número);
// si no llega en unos segundos (sin conexión, o sin 12_clicks.sql), queda el de ejemplo
let esperandoClicks = !!localStorage.getItem('espejismo-cuenta-v1');
setTimeout(() => { if(esperandoClicks){ esperandoClicks = false; saldo(); } }, 8000);
const saldo = () => { document.getElementById('clicks').textContent = esperandoClicks && !enLaNube() ? '…' : miles(misClicks()); };
addEventListener('espejismo-clicks', () => { if(enLaNube()) esperandoClicks = false; saldo(); if(esLoteLibre(selId)) pintarInfo(); });
// por ahora la ciudadela solo tiene plazas (espacios públicos): bares y discotecas están en pausa
const TIPOS_ABIERTOS = ['publico'];
let selId = null, borrador = {tipo:'publico', nombre:'', stencil:'rayo'};
// Elegir una imagen y pasarla a tag (js/stencil.js): devuelve el png como dataURL, o null
let entradaTag = null;
function elegirTag(){
  if(!entradaTag){ entradaTag = document.createElement('input'); entradaTag.type = 'file'; entradaTag.accept = 'image/png,image/jpeg,image/webp,image/svg+xml'; entradaTag.hidden = true; document.body.append(entradaTag); }
  return new Promise(ok => {
    entradaTag.value = '';
    entradaTag.onchange = async () => {
      const f = entradaTag.files?.[0]; if(!f){ ok(null); return; }
      try{ const {editarStencil} = await import(new URL('js/stencil.js?v=2', location.href).href); ok(await editarStencil(f)); }
      catch(e){ toast(e.message || 'No se pudo usar esa imagen'); ok(null); }
    };
    entradaTag.click();
  });
}

function seleccionar(id){
  selId = id;
  svg.querySelectorAll('.interactivo.sel').forEach(g => g.classList.remove('sel'));
  if(id) svg.querySelector(`[data-id="${id}"]`)?.classList.add('sel');
  if(id && esLoteLibre(id)) borrador = {tipo:'publico', nombre:'', stencil:'rayo'};
  pintarInfo();
}
// La música de cada espacio (js/musica.js): se arma al mostrar el lugar y se apaga al cambiar de lugar
let sonando = null;
const MUS = () => window.ESPEJISMO?.musica;
const campoMusica = (valor, quitar) => `<form class="campo-musica" id="formMusica"><input id="inMusica" type="url" inputmode="url" autocomplete="off" placeholder="Pegá un enlace de SoundCloud" aria-label="Enlace de SoundCloud" value="${esc(valor ?? '')}"><button class="primario">${quitar ? 'Cambiar' : 'Poner música'}</button>${quitar ? '<button type="button" id="bQuitarMusica">Quitar</button>' : ''}</form>`;
function pintarInfo(){
  sonando?.destruir(); sonando = null;
  const l = selId ? lugarDe(selId) : null;
  let cab = 'La ciudadela', html = '';
  if(!selId){
    const abiertos = LUGARES.filter(x => x.tipo !== 'loft').length + reales.length + locales().length;
    const gente = genteTotal();
    html = `<h2>Elegí un lugar</h2><p>Tocá una plaza marcada para ver qué pasa. En los lotes libres podés crear el tuyo.</p>
      <div class="dato" id="genteTotal"><b>${gente}</b> personas en la ciudadela ahora</div>
      <div class="dato"><b>${abiertos}</b> lugares abiertos · <b>${LOTES.filter(esLoteLibre).length}</b> lotes libres</div>
      <ul class="leyenda">
        <li><i style="background:#ff9ccd"></i>Plaza marcada</li><li><i class="muestra-rayado"></i>Lote libre</li>
        <li><i style="background:var(--negro)"></i>Tu loft</li><li><i style="background:#00b56a"></i>Parque</li></ul>
      <p class="nota">${reales.length ? 'Los lugares de ejemplo suman gente inventada; el resto es en vivo.' : 'Los lugares de ejemplo suman gente inventada a la que hay en vivo.'}${enLaNube() ? '' : ' Sin cuenta, el saldo de clicks es de ejemplo.'}</p>`;
  } else if(esLoteLibre(selId)){
    cab = 'Lote libre';
    const costo = costoDe(borrador.tipo), gratis = !costo, alcanza = alcanzaPara(borrador.tipo);
    html = `<h2>Creá tu plaza</h2><p>Este lote está libre: abrí acá un espacio público para tu crew, con su tag. Después lo armás con bloques.</p>
      ${TIPOS_ABIERTOS.length < 2 ? '' : `<div class="campo"><span>Tipo</span><div class="tabs tipos">${TIPOS_ABIERTOS.map(k => `<button data-t="${k}" aria-pressed="${k===borrador.tipo}">${TIPOS[k].nombre}</button>`).join('')}</div></div>`}
      <label class="campo"><span>Nombre</span><input id="nNombre" maxlength="28" autocomplete="off" value="${esc(borrador.nombre)}" placeholder="${borrador.tipo==='publico' ? 'Nombre de la crew o del lugar' : 'Cómo se llama'}"></label>
      <label class="campo"><span>Música (opcional)</span><input id="nMusica" type="url" inputmode="url" autocomplete="off" value="${esc(borrador.musica ?? '')}" placeholder="Enlace de SoundCloud"></label>
      ${borrador.tipo === 'publico' ? `<div class="campo"><span>Tag (stencil)</span><div class="stencils">${Object.keys(STENCILS).map(k => `<button data-s="${k}" aria-label="Stencil ${k}" aria-pressed="${k===borrador.stencil}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="${STENCILS[k]}"/></svg></button>`).join('')}${borrador.stencilImg ? `<button data-s="propio" aria-label="Tu tag" aria-pressed="${borrador.stencil==='propio'}"><img src="${borrador.stencilImg}" alt=""></button>` : ''}<button class="subir-tag" id="bSubirTag" type="button">${borrador.stencilImg ? 'Cambiar el tuyo' : '+ Subir el tuyo'}</button></div><span class="nota">Una imagen tuya (mejor con fondo claro): se convierte en una silueta de un solo color.</span></div>` : ''}
      <div class="costo"><span>Cuesta</span><span>${gratis ? 'Gratis por ahora' : miles(costo) + ' clicks'}</span></div>
      <button class="primario" id="bReclamar" ${borrador.nombre.trim() && alcanza ? '' : 'disabled'}>Reclamar lote</button>
      ${!alcanza ? `<p class="nota">No te alcanzan los clicks (tenés ${miles(misClicks())}). ${conCuenta() ? 'Entrá todos los días, publicá fotos y completá objetivos para ganar más.' : 'Completá objetivos para ganar más.'}</p>`
        : conCuenta() ? `<p class="nota">Con tu cuenta, el lugar lo ve toda la ciudadela. Por ahora es uno por cuenta.${gratis ? '' : ' Si después lo soltás, los clicks no vuelven.'}</p>`
        : '<p class="nota">Sin cuenta queda solo en este navegador. Entrá para que lo vean todos.</p>'}`;
  } else if(l){
    cab = TIPOS[l.tipo].nombre;
    const propio = esPropio(l);
    if(l.real && l.duenio) DATOS.registrar(l.duenio, {crew:l.crewDuenio});
    html = `<h2>${esc(l.nombre)}</h2>
      ${l.tipo === 'publico' ? (l.stencilUrl ? `<img class="tag-propio" src="${esc(l.stencilUrl)}" alt="El tag de ${esc(l.nombre)}">` : `<svg viewBox="0 0 24 24" style="width:64px;height:64px;fill:#111" aria-hidden="true"><path d="${STENCILS[l.stencil] || ''}"/></svg>`) : ''}
      ${propio && l.tipo === 'publico' ? `<button class="enlace-chico" id="bCambiarTag" type="button">Cambiar el tag</button>${l.stencilUrl ? ' <button class="enlace-chico" id="bTagComun" type="button">Volver a un stencil común</button>' : ''}` : ''}
      <span class="chip">${l.tipo === 'loft' ? 'Privado' : propio ? 'Es tuyo' : l.crew ? 'Crew ' + esc(l.duenio) : 'De ' + duenio(l.duenio) + (l.oficial ? ' · oficial' : '')}</span>
      ${l.texto ? `<p>${esc(l.texto)}</p>` : ''}
      ${l.tipo !== 'loft' && l.musica ? '<div class="musica-sitio" id="musicaSitio"></div>' : ''}
      ${propio && l.tipo !== 'loft' ? `<div class="campo"><span>Música del lugar</span>${campoMusica(l.musica, !!l.musica)}<span class="nota">Un tema o una lista de SoundCloud. Suena para quien entra.</span></div>` : ''}
      ${l.tipo !== 'loft' ? `<div class="dato" id="genteLugar">${textoPersonas(personasEn(l))}</div>` : ''}
      ${l.tipo === 'loft' ? '<a class="boton primario" href="index.html">Entrar a mi loft</a>'
        : `<a class="boton primario" href="espacio.html?id=${encodeURIComponent(l.id)}">Entrar</a>`}
      ${propio && l.real && l.tipo === 'publico' ? `<a class="boton" href="plaza.html?id=${encodeURIComponent(l.id)}">Armar la plaza</a>` : ''}
      ${propio && l.tipo !== 'loft' ? '<button id="bSoltar">Soltar el lote</button>' : ''}
      ${!propio && l.real && soyAdmin ? '<button id="bCerrarAdmin" class="peligro-admin">Cerrar lugar (admin)</button>' : ''}
      ${!propio && l.real ? '<button id="bDenunciarLugar" class="enlace-chico">Denunciar este lugar</button>' : ''}`;
  } else if(selId){
    html = '<h2>Parque Salpicadura</h2><p>Espacio verde de todos.</p>';
  }
  info.innerHTML = `<div class="cab"><b>${esc(cab)}</b>${selId ? '<button class="foto-salir" id="bCerrar" aria-label="Cerrar" style="width:36px;height:36px;min-height:36px;padding:0;background:#fff;border-color:#fff;color:#111">×</button>' : ''}</div><div class="info-cuerpo">${html}</div>`;
  const caja = document.getElementById('musicaSitio');
  if(caja && l?.musica && MUS()) sonando = MUS().reproductor(caja, {url:l.musica, donde:l.nombre});
}
info.addEventListener('click', e => {
  if(e.target.closest('#bCerrar')) return seleccionar(null);
  const t = e.target.closest('.tipos button'); if(t){ borrador.tipo = t.dataset.t; pintarInfo(); return; }
  if(e.target.closest('#bSubirTag')){
    elegirTag().then(img => { if(img){ borrador.stencilImg = img; borrador.stencil = 'propio'; pintarInfo(); } });
    return;
  }
  if(e.target.closest('#bCambiarTag') || e.target.closest('#bTagComun')){
    const comun = !!e.target.closest('#bTagComun'), r = reales.find(c => c.id === selId), c = est.creados.find(c => c.id === selId);
    (comun ? Promise.resolve(null) : elegirTag()).then(async img => {
      if(!img && !comun) return;
      if(r){
        if(conCuenta() && nube().suspendida){ toast(nube().textoSuspension()); return; }
        const res = await nube().cambiarStencil(r.id, img);
        if(!res){ toast(nube().motivo('No se pudo cambiar el tag.')); return; }
        r.stencilUrl = img ? res : undefined;
      } else if(c){ c.stencilUrl = img || undefined; persistir(); }
      dibujar(); seleccionar(selId); toast(img ? '¡Tag nuevo en el mapa!' : 'Volviste a un stencil común');
    });
    return;
  }
  const s = e.target.closest('.stencils button[data-s]'); if(s){ borrador.stencil = s.dataset.s; pintarInfo(); return; }
  if(e.target.closest('#bReclamar')){
    const t = TIPOS[borrador.tipo], nombre = borrador.nombre.trim().slice(0, 28);
    if(!nombre) return;
    if(conCuenta() && nube().suspendida){ toast(nube().textoSuspension()); return; }
    if(conCuenta()){
      const b = e.target.closest('#bReclamar'), id = selId; b.disabled = true;
      const musica = MUS()?.validar(borrador.musica) ?? undefined;
      const propioTag = borrador.tipo === 'publico' && borrador.stencil === 'propio' ? borrador.stencilImg : null;
      nube().abrirLugar({id, tipo:borrador.tipo, nombre, stencil:borrador.tipo === 'publico' ? (propioTag ? 'rayo' : borrador.stencil) : undefined, stencilImg:propioTag, musica, texto:'Recién abierto.'}).then(async r => {
        if(r.error){ b.disabled = false; toast(r.error); await cargarReales(); return; }
        saldo();
        borrador.musica = ''; await cargarReales(); seleccionar(id); toast(`¡${nombre} ya está en el mapa!`);
      });
      return;
    }
    if(est.clicks < t.costo) return;
    est.clicks -= t.costo;
    const musica = MUS()?.validar(borrador.musica) ?? undefined;
    const propioTag = borrador.tipo === 'publico' && borrador.stencil === 'propio' ? borrador.stencilImg : undefined;
    est.creados.push({id:selId, tipo:borrador.tipo, nombre, duenio:'vos', stencil:borrador.tipo === 'publico' ? (propioTag ? 'rayo' : borrador.stencil) : undefined, stencilUrl:propioTag, personas:1, texto:'Recién abierto.', musica});
    borrador.musica = '';
    persistir(); saldo(); const id = selId; dibujar(); seleccionar(id);
    toast(`¡${nombre} ya está en el mapa!`); return;
  }
  if(e.target.closest('#bQuitarMusica')){
    const r = reales.find(c => c.id === selId);
    if(r){ nube().cambiarLugar(r.id, {musica:null}).then(ok => { if(ok){ delete r.musica; pintarInfo(); toast('Sacaste la música'); } else toast(nube().motivo('No se pudo guardar.')); }); return; }
    const c = est.creados.find(c => c.id === selId); if(c){ delete c.musica; persistir(); pintarInfo(); toast('Sacaste la música'); } return;
  }
  if(e.target.closest('#bDenunciarLugar')){ const l = lugarDe(selId); nube()?.denunciar({tipo:'lugar', objetivo:selId, que:`Vas a denunciar el lugar “${l?.nombre}” de @${l?.duenio}`}); return; }
  const bCA = e.target.closest('#bCerrarAdmin');
  if(bCA){
    if(!bCA.dataset.seguro){ bCA.dataset.seguro = '1'; bCA.textContent = '¿Seguro? Se cierra para todos'; return; }
    bCA.disabled = true;
    nube().admin('cerrar_lugar', {lugar:selId}).then(async r => { if(r.error){ bCA.disabled = false; toast(r.error); return; } const id = selId; await cargarReales(); seleccionar(id); toast('Lugar cerrado (admin)'); });
    return;
  }
  if(e.target.closest('#bSoltar')){
    const r = reales.find(c => c.id === selId);
    if(r){
      const b = e.target.closest('#bSoltar');
      if(!b.dataset.seguro){ b.dataset.seguro = '1'; b.textContent = '¿Seguro? Se cierra para todos'; return; }
      nube().soltarLugar(r.id).then(async ok => { if(!ok){ toast('No se pudo soltar el lote.'); return; } const id = selId; await cargarReales(); seleccionar(id); toast('Soltaste el lote. Queda libre de nuevo.'); });
      return;
    }
    est.creados = est.creados.filter(c => c.id !== selId); persistir(); const id = selId; dibujar(); seleccionar(id);
    toast('Soltaste el lote. Queda libre de nuevo.');
  }
});
info.addEventListener('submit', e => {
  if(e.target.id !== 'formMusica') return;
  e.preventDefault();
  const url = MUS()?.validar(document.getElementById('inMusica').value), c = est.creados.find(c => c.id === selId);
  if(!url){ toast(window.ESPEJISMO?.musica?.AYUDA ?? 'Ese enlace no sirve'); return; }
  const r = reales.find(x => x.id === selId);
  if(r){ nube().cambiarLugar(r.id, {musica:url}).then(ok => { if(ok){ r.musica = url; pintarInfo(); toast('¡Listo! Tocá ▶ para escucharla'); } else toast(nube().motivo('No se pudo guardar.')); }); return; }
  if(c){ c.musica = url; persistir(); pintarInfo(); toast('¡Listo! Tocá ▶ para escucharla'); }
});
info.addEventListener('input', e => {
  if(e.target.id === 'nMusica') borrador.musica = e.target.value;
  if(e.target.id === 'nNombre'){ borrador.nombre = e.target.value; const b = document.getElementById('bReclamar'); if(b) b.disabled = !(borrador.nombre.trim() && alcanzaPara(borrador.tipo)); }
});

dibujar(); encuadrar(); saldo(); pintarInfo();
// ciudadela.html#m6-3 abre el mapa con ese lugar elegido (lo usan los perfiles)
const porDireccion = () => { const id = decodeURIComponent(location.hash.slice(1)); if(id && lugarDe(id)) seleccionar(id); };
porDireccion(); addEventListener('hashchange', porDireccion);

// ---------- Nube: lugares reales y gente en vivo ----------
async function cargarReales(){
  const l = await nube()?.lugares();
  if(!l) return;
  reales = l;
  for(const x of reales) DATOS.registrar(x.duenio, {crew:x.crewDuenio});
  dibujar();
  if(selId) seleccionar(selId); else pintarInfo();
}
// cuenta la gente de cada espacio con la presencia del canal "ciudadela" (cada espacio.html anota ahí en qué lugar está)
function pintarGente(){
  const t = document.querySelector('#genteTotal b'); if(t) t.textContent = genteTotal();
  const g = document.getElementById('genteLugar'), l = selId && lugarDe(selId);
  if(g && l) g.innerHTML = textoPersonas(personasEn(l));
}
(async () => {
  const n = await Promise.race([window.ESPEJISMO.nubeLista || null, new Promise(r => setTimeout(() => r(null), 6000))]);
  if(!n) return;
  soyAdmin = await n.esAdmin();
  await cargarReales();
  // solo cuenta presencias con firma válida (nadie puede inflar la gente de un lugar)
  const c = n.canal('ciudadela'), validas = new Map();
  c?.on('presence', {event:'sync'}, async () => {
    const cuenta = {};
    await Promise.all(Object.entries(c.presenceState()).map(async ([clave, lista]) => {
      const d = lista[0]; if(!d?.lugar || !d.u || typeof d.firma !== 'string') return;   // sin firma no cuenta
      if(validas.get(clave) !== d.firma){
        const {kid, firma, phx_ref, phx_ref_prev, presence_ref, ...meta} = d;   // presence_ref y phx_ref los agrega Supabase
        if(!(await n.verificar(d.u, {...meta, k:clave, sala:'ciudadela'}, kid, firma))) return;
        validas.set(clave, d.firma);
      }
      cuenta[d.lugar] = (cuenta[d.lugar] || 0) + 1;
    }));
    for(const k of Object.keys(vivos)) delete vivos[k];
    Object.assign(vivos, cuenta);
    pintarGente();
  }).subscribe();
})();
window.__ciudadela = {est, seleccionar, vista, zoomEn, reales:() => reales, vivos};
}
