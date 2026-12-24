// ESPEJISMO · Bloques de las plazas: lo que comparten el editor (plaza.html, con js/loft.js) y el espacio en vivo (js/espacio.js).
// Los modelos están en assets/plazas/<carpeta>/<bloque>.glb, igual que los muebles del loft.
// Para sumar un bloque nuevo: exportalo a su carpeta y agregá su nombre en CATS_PLAZA (y su carpeta, si es nueva).
//
// Desniveles: son bloques que se pisan. Se puede caminar arriba (subiendo por los escalones) y apoyar otros
// bloques encima, siempre que queden enteros sobre una parte plana. La altura de cada punto se mide sobre el
// modelo mismo, así que un desnivel nuevo (una rampa, una tarima de otra forma) anda sin tocar el código.

export const RUTA_PLAZA = 'assets/plazas/';
export const CATS_PLAZA = [
  {id:'bancos', nombre:'Bancos', items:['banco_1','banco_2','banco_3','banco_4']},
  {id:'mesas', nombre:'Mesas', items:['mesa_1','mesa_2','mesa_3']},
  {id:'separadores', nombre:'Separadores', items:['separador_1']},
  {id:'desniveles', nombre:'Desniveles', items:['desnivel_1']},
  {id:'parlantes', nombre:'Parlantes', items:['parlante_1']},
];
export const PAREDES_PLAZA = ['pared_1'];   // paredes laterales (a la izquierda, como en el loft)
export const CARPETA_PLAZA = {piso:'piso'};
CATS_PLAZA.forEach(c => c.items.forEach(n => CARPETA_PLAZA[n] = c.id));
PAREDES_PLAZA.forEach(n => CARPETA_PLAZA[n] = 'paredes');
export const esDesnivel = (n) => CARPETA_PLAZA[n] === 'desniveles';
export const MAX_BLOQUES = 150;               // el mismo tope que pone supabase/15_plazas.sql
export const SALTO = 0.2;                     // el escalón más alto que se sube caminando (los del desnivel_1 miden 0,16)

// Con lo que arranca un espacio público recién abierto, hasta que su dueño lo arme
export const PLAZA_INICIAL = {version:1, habitacion:{paredFondo:null, paredLateral:null, colorParedes:'#f4f4f0', colorPiso:null, colorFondo:'#ff9ccd', colorMarcos:null, tagLado:'centro', tagTam:'m', tagColor:'#1a1a1a'}, objetos:[
  {id:'i1', item:'banco_1', x:-5.5, z:-2, rot:90, colores:{}},
  {id:'i2', item:'banco_1', x:5.5, z:-2, rot:90, colores:{}},
  {id:'i3', item:'mesa_1', x:0, z:-6, rot:0, colores:{}},
]};

// ---------- El tag de la crew, pintado con aerosol ----------
// tagLado: dónde va sobre la pared (o null, sin tag); tagTam: tamaño; tagColor: el color del aerosol.
// El dibujo es el stencil del espacio: el tag propio (stencil_url) o uno de los comunes (rayo, estrella, ojo, corona).
export const LADOS_TAG = {izq:7, centro:0, der:-7};          // z sobre la pared (izquierda = la punta más cercana a la cámara)
export const TAMS_TAG = {s:3, m:5, l:8};                     // metros de lado
export const NOMBRES_LADO = {izq:'Izquierda', centro:'Centro', der:'Derecha'}, NOMBRES_TAM = {s:'Chico', m:'Mediano', l:'Grande'};

// azar con semilla: el mismo espacio pinta las mismas chorreadas en todas las pantallas
function azar(semilla){ let a = 0; for(const c of String(semilla)) a = (a * 31 + c.charCodeAt(0)) | 0; return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const cargarImg = (url) => new Promise((ok, mal) => { const i = new Image(); i.crossOrigin = 'anonymous'; i.onload = () => ok(i); i.onerror = () => mal(new Error('no cargó el tag')); i.src = url; });

// Devuelve un canvas de L×L con el tag "pintado con aerosol": nube alrededor, puntitos sueltos, desgaste y chorreadas.
// fuente: {url} (png del tag propio) o {trazo} (un path de 24×24)
export async function pintarTag(fuente, color = '#1a1a1a', semilla = 'tag', L = 512){
  const r = azar(semilla), m = 34;
  const nuevo = () => { const c = document.createElement('canvas'); c.width = c.height = L; return [c, c.getContext('2d', {willReadFrequently:true})]; };
  // 1) la silueta en el color elegido
  const [sil, gs] = nuevo();
  if(fuente.url){
    const img = await cargarImg(fuente.url), w = img.naturalWidth || L, h = img.naturalHeight || L, k = (L - m * 2) / Math.max(w, h);
    gs.drawImage(img, (L - w * k) / 2, (L - h * k) / 2, w * k, h * k);
  } else if(fuente.trazo){
    gs.save(); gs.translate(m, m); gs.scale((L - m * 2) / 24, (L - m * 2) / 24); gs.fill(new Path2D(fuente.trazo)); gs.restore();
  } else return null;
  gs.globalCompositeOperation = 'source-in'; gs.fillStyle = color; gs.fillRect(0, 0, L, L);
  // 2) nube de aerosol alrededor y la silueta encima
  const [out, g] = nuevo();
  g.save(); g.shadowColor = color; g.shadowBlur = L * 0.03; g.globalAlpha = 0.55; g.drawImage(sil, 0, 0); g.restore();
  g.drawImage(sil, 0, 0);
  // 3) puntitos sueltos cerca de los bordes
  const px = gs.getImageData(0, 0, L, L).data, lleno = (x, y) => x >= 0 && y >= 0 && x < L && y < L && px[((y | 0) * L + (x | 0)) * 4 + 3] > 128;
  g.fillStyle = color;
  for(let i = 0, hechos = 0; i < 6000 && hechos < 260; i++){
    const x = r() * L, y = r() * L, d = 6 + r() * 16;
    if(lleno(x, y) || !(lleno(x + d, y) || lleno(x - d, y) || lleno(x, y + d) || lleno(x, y - d))) continue;
    g.globalAlpha = 0.35 + r() * 0.5; g.beginPath(); g.arc(x, y, 0.6 + r() * 1.8, 0, Math.PI * 2); g.fill(); hechos++;
  }
  // 4) chorreadas: desde el borde de abajo de la silueta
  const bordes = [];
  for(let x = 2; x < L - 2; x += 3){ for(let y = L - 2; y > 0; y--) if(lleno(x, y)){ if(!lleno(x, y + 2)) bordes.push([x, y]); break; } }
  for(let i = 0, n = 3 + Math.floor(r() * 4); i < n && bordes.length; i++){
    const [x, y] = bordes.splice(Math.floor(r() * bordes.length), 1)[0], largo = L * (0.04 + r() * 0.16), ancho = 2.5 + r() * 3.5;
    g.globalAlpha = 0.9; g.lineCap = 'round'; g.strokeStyle = color; g.lineWidth = ancho;
    g.beginPath(); g.moveTo(x, y - 2); g.lineTo(x + (r() - 0.5) * 3, y + largo); g.stroke();
    g.beginPath(); g.arc(x, y + largo, ancho * 0.85, 0, Math.PI * 2); g.fill();
  }
  // 5) desgaste: la pintura no tapa parejo
  g.globalCompositeOperation = 'destination-out';
  for(let i = 0; i < 900; i++){ g.globalAlpha = 0.25 + r() * 0.5; g.beginPath(); g.arc(r() * L, r() * L, 0.5 + r() * 1.6, 0, Math.PI * 2); g.fill(); }
  g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1;
  return out;
}

// Dónde va el tag: en la pared si hay; si no, arriba de la primera tarima (desnivel); si no, en el piso.
export const dondeVaTag = (h, hayPared, hayTarima) => !h.tagLado ? null : hayPared ? 'pared' : hayTarima ? 'tarima' : 'piso';
export const NOMBRES_DONDE = {pared:'en la pared', tarima:'arriba de la tarima', piso:'en el piso'};
const LADOS_PISO = {izq:-4.5, centro:0, der:4.5};            // en el piso: corrido a lo ancho (x)

const texturas = new Map();
function texturaTag(THREE, fuente, color, semilla){
  const clave = (fuente.url || fuente.trazo) + '|' + color + '|' + semilla;
  if(!texturas.has(clave)) texturas.set(clave, pintarTag(fuente, color, semilla).then(c => {
    if(!c) return null; const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
  }).catch(e => { texturas.delete(clave); console.warn('No se pudo pintar el tag', e); return null; }));
  return texturas.get(clave);
}
function mallaTag(THREE, tex, lado){
  const m = new THREE.Mesh(new THREE.PlaneGeometry(lado, lado),
    new THREE.MeshBasicMaterial({map:tex, transparent:true, depthWrite:false, polygonOffset:true, polygonOffsetFactor:-2, toneMapped:false}));
  m.name = 'tag'; m.renderOrder = 2;
  m.raycast = () => {};     // la pintura no cuenta para medir alturas ni para tocar el piso
  return m;
}
// La parte plana de más arriba de un objeto (la tarima), en coordenadas del objeto: {cx, cz, ancho, fondo, y}
function tope(THREE, obj){
  obj.updateMatrixWorld(true);
  const caja = new THREE.Box3().setFromObject(obj), ray = new THREE.Raycaster(), abajo = new THREE.Vector3(0, -1, 0), v = new THREE.Vector3();
  const pts = [], N = 24;
  for(let i = 0; i <= N; i++) for(let k = 0; k <= N; k++){
    v.set(caja.min.x + (caja.max.x - caja.min.x) * (i + 0.5) / (N + 1), caja.max.y + 1, caja.min.z + (caja.max.z - caja.min.z) * (k + 0.5) / (N + 1));
    ray.set(v, abajo); const h = ray.intersectObject(obj, true)[0];
    if(h && h.point.y > caja.max.y - 0.02) pts.push(obj.worldToLocal(h.point.clone()));
  }
  if(!pts.length) return null;
  const xs = pts.map(p => p.x), zs = pts.map(p => p.z), x0 = Math.min(...xs), x1 = Math.max(...xs), z0 = Math.min(...zs), z1 = Math.max(...zs);
  return {cx:(x0 + x1) / 2, cz:(z0 + z1) / 2, ancho:x1 - x0, fondo:z1 - z0, y:pts[0].y};
}
// Pinta el tag donde corresponde. sitio: {pared, tarima, piso, lim} (objetos 3D ya ubicados; pared y tarima pueden faltar).
// Devuelve {malla, padre}: hay que hacer padre.add(malla). En la tarima, la malla va adentro de ella y se mueve con ella.
export async function ponerTagPlaza(THREE, sitio, h, fuente, semilla){
  const donde = dondeVaTag(h, !!sitio.pared, !!sitio.tarima);
  if(!donde || !(fuente?.url || fuente?.trazo)) return null;
  const tex = await texturaTag(THREE, fuente, h.tagColor, semilla); if(!tex) return null;
  let lado = TAMS_TAG[h.tagTam] ?? 5;
  if(donde === 'pared'){
    const caja = new THREE.Box3().setFromObject(sitio.pared), malla = mallaTag(THREE, tex, lado);
    const z = Math.max(caja.min.z + lado / 2 + 0.3, Math.min(caja.max.z - lado / 2 - 0.3, LADOS_TAG[h.tagLado]));
    malla.position.set(caja.max.x + 0.015, Math.min(caja.max.y - lado / 2 - 0.4, 1.1 + lado / 2), z);
    malla.rotation.y = Math.PI / 2;     // mira hacia la plaza (+x)
    return {malla, padre:sitio.padre};
  }
  if(donde === 'tarima'){
    const t = tope(THREE, sitio.tarima); if(!t) return null;
    lado = Math.min(lado, t.ancho - 0.4, t.fondo - 0.4);
    const malla = mallaTag(THREE, tex, lado);
    malla.position.set(t.cx, t.y + 0.012, t.cz); malla.rotation.x = -Math.PI / 2;
    return {malla, padre:sitio.tarima};
  }
  const caja = new THREE.Box3().setFromObject(sitio.piso), lim = sitio.lim;
  lado = Math.min(lado, lim.z1 - lim.z0 - 1, lim.x1 - lim.x0 - 1);
  const cx = (lim.x0 + lim.x1) / 2, malla = mallaTag(THREE, tex, lado);
  malla.position.set(Math.max(lim.x0 + lado / 2 + 0.3, Math.min(lim.x1 - lado / 2 - 0.3, cx + LADOS_PISO[h.tagLado])), caja.max.y + 0.012, (lim.z0 + lim.z1) / 2);
  malla.rotation.x = -Math.PI / 2;
  return {malla, padre:sitio.padre};
}
// el dibujo del tag de un lugar: su png propio o el path de su stencil común (iconos: ESPEJISMO.datos.ICONOS)
export const fuenteTag = (lugar, iconos) => lugar?.stencilUrl ? {url:lugar.stencilUrl} : {trazo:iconos?.[lugar?.stencil]?.relleno || iconos?.rayo?.relleno};

// Mide la altura del suelo en (x, z): lo más alto de los desniveles que hay debajo, o 0 en el piso.
// objetos: los grupos 3D de los desniveles (con su posición y rotación ya puestas).
export function medidor(THREE){
  const ray = new THREE.Raycaster(), desde = new THREE.Vector3(), abajo = new THREE.Vector3(0, -1, 0);
  return (objetos, x, z) => {
    if(!objetos.length) return 0;
    desde.set(x, 20, z); ray.set(desde, abajo);
    const h = ray.intersectObjects(objetos, true)[0];
    return h ? Math.max(0, h.point.y) : 0;
  };
}

// Grilla de alturas (una por celda de la grilla de caminar), para el avatar y para buscar caminos
export function grillaAlturas(alturaEn, objetos, lim, paso){
  const nx = Math.floor((lim.x1 - lim.x0) / paso), nz = Math.floor((lim.z1 - lim.z0) / paso), alt = new Float32Array(nx * nz);
  if(objetos.length){
    for(const o of objetos){
      o.updateMatrixWorld(true);
    }
    for(let i = 0; i < nx; i++) for(let k = 0; k < nz; k++) alt[i * nz + k] = alturaEn(objetos, lim.x0 + (i + 0.5) * paso, lim.z0 + (k + 0.5) * paso);
  }
  const en = (x, z) => {
    const i = Math.min(nx - 1, Math.max(0, Math.floor((x - lim.x0) / paso))), k = Math.min(nz - 1, Math.max(0, Math.floor((z - lim.z0) / paso)));
    return alt[i * nz + k];
  };
  return {alt, nx, nz, en};
}

// Deja el armado en un formato seguro (sale de la nube, de un archivo o del editor): solo bloques conocidos,
// números de verdad, rotaciones de a 90° y colores #rrggbb
const HEX = /^#[0-9a-f]{6}$/i;
export function normalizarPlaza(obj){
  if(!obj || typeof obj !== 'object' || !Array.isArray(obj.objetos)) return null;
  const h0 = obj.habitacion && typeof obj.habitacion === 'object' ? obj.habitacion : {};
  const color = (v, def = null) => typeof v === 'string' && HEX.test(v) ? v : def;
  const habitacion = {paredFondo:null, paredLateral:PAREDES_PLAZA.includes(h0.paredLateral) ? h0.paredLateral : null,
    colorParedes:color(h0.colorParedes, '#f4f4f0'), colorPiso:color(h0.colorPiso), colorFondo:color(h0.colorFondo, '#ff9ccd'), colorMarcos:color(h0.colorMarcos),
    tagLado:h0.tagLado in LADOS_TAG ? h0.tagLado : null, tagTam:h0.tagTam in TAMS_TAG ? h0.tagTam : 'm', tagColor:color(h0.tagColor, '#1a1a1a')};
  const objetos = obj.objetos.filter(o => o && CATS_PLAZA.some(c => c.items.includes(o.item)) && Number.isFinite(+o.x) && Number.isFinite(+o.z)).slice(0, MAX_BLOQUES)
    .map((o, i) => {
      const colores = {};
      if(o.colores && typeof o.colores === 'object') for(const [k, v] of Object.entries(o.colores)) if(typeof k === 'string' && k.length < 20 && HEX.test(v)) colores[k] = v;
      return {id:String(o.id || 'b' + i).slice(0, 12), item:o.item, x:Math.round(+o.x * 1000) / 1000, z:Math.round(+o.z * 1000) / 1000, rot:((Math.round((+o.rot || 0) / 90) * 90) % 360 + 360) % 360, colores};
    });
  return {version:1, habitacion, objetos};
}

// ---------- Armar la plaza en 3D (js/espacio.js; el editor usa lo suyo de js/loft.js) ----------
// Los colores van como en el loft: piso y paredes con "1A" del color elegido y "1B" unos tonos más oscuro;
// cada bloque, con {material: color} de lo que pintó su dueño.
export function pintor(THREE){
  const oscuro = (hex) => { const c = new THREE.Color(hex), hsl = {}; c.getHSL(hsl); return '#' + c.setHSL(hsl.h, hsl.s, hsl.l < 0.12 ? hsl.l + 0.06 : hsl.l * 0.78).getHexString(); };
  const superficie = (hex) => hex ? {'1':hex, '1A':hex, '1B':oscuro(hex)} : {};
  const tinte = (obj, mapa = {}) => {
    const cache = new Map();
    obj.traverse(o => {
      if(!o.isMesh) return;
      const conv = m => { if(!cache.has(m)){ const c = m.clone(); if(mapa[m.name]) c.color.set(mapa[m.name]); cache.set(m, c); } return cache.get(m); };
      o.material = Array.isArray(o.material) ? o.material.map(conv) : conv(o.material);
    });
  };
  return {superficie, tinte};
}

// Devuelve {grupo, lim, bloqueos:[[x0,x1,z0,z1]…], desniveles:[grupos 3D], fallaron}
// tag: {fuente, semilla} para pintar el tag de la crew (pared, tarima o piso; llega un momento después)
// m: {THREE, cargarModelo, aToon, GRAD, GRAD_PLANO, EXT}
export async function armarPlaza3D(datos, m, alAvanzar = () => {}, tag = null){
  const {THREE} = m, {superficie, tinte} = pintor(THREE), h = datos.habitacion;
  const nombres = [...new Set(['piso', ...(h.paredLateral ? [h.paredLateral] : []), ...datos.objetos.map(o => o.item)])];
  const protos = {}; let listos = 0, fallaron = 0;
  await Promise.all(nombres.map(n => m.cargarModelo(RUTA_PLAZA + CARPETA_PLAZA[n] + '/' + n + m.EXT).then(g => {
    const plano = n === 'piso' || n.startsWith('pared');
    g.scene.traverse(o => {
      if(!o.isMesh) return;
      o.material = Array.isArray(o.material) ? o.material.map(x => m.aToon(x, plano ? m.GRAD_PLANO : m.GRAD)) : m.aToon(o.material, plano ? m.GRAD_PLANO : m.GRAD);
      const vidrio = [].concat(o.material).every(x => x.transparent || x.opacity < 1);
      o.castShadow = !plano && !vidrio; o.receiveShadow = true;
    });
    protos[n] = g.scene;
  }).catch(e => { fallaron++; console.warn('No se pudo cargar el bloque', n, e); }).finally(() => alAvanzar(++listos / nombres.length))));
  if(!protos.piso) throw new Error('sin piso');
  const grupo = new THREE.Group();
  const pared = Object.assign(superficie(h.colorParedes), {'2':h.colorMarcos});
  let paredObj = null;
  const piso = protos.piso.clone(true); tinte(piso, superficie(h.colorPiso)); grupo.add(piso);
  const bp = new THREE.Box3().setFromObject(piso), lim = {x0:bp.min.x, x1:bp.max.x, z0:bp.min.z, z1:bp.max.z};
  if(h.paredLateral && protos[h.paredLateral]){
    const p = protos[h.paredLateral].clone(true); tinte(p, pared); grupo.add(p);
    lim.x0 = new THREE.Box3().setFromObject(p).max.x; paredObj = p;
  }
  const colocar = (o) => {
    const g = protos[o.item].clone(true); tinte(g, o.colores);
    g.position.set(o.x, 0, o.z); g.rotation.y = THREE.MathUtils.degToRad(o.rot); g.updateMatrixWorld(true);
    grupo.add(g); return g;
  };
  const desniveles = datos.objetos.filter(o => esDesnivel(o.item) && protos[o.item]).map(colocar);
  if(tag) ponerTagPlaza(THREE, {pared:paredObj, tarima:desniveles[0], piso, lim, padre:grupo}, h, tag.fuente, tag.semilla).then(r => r && r.padre.add(r.malla));
  const altura = medidor(THREE), bloqueos = [];
  for(const o of datos.objetos.filter(o => !esDesnivel(o.item) && protos[o.item])){
    const g = colocar(o), b = new THREE.Box3().setFromObject(g);
    g.position.y = altura(desniveles, (b.min.x + b.max.x) / 2, (b.min.z + b.max.z) / 2);
    bloqueos.push([b.min.x, b.max.x, b.min.z, b.max.z]);
  }
  return {grupo, lim, bloqueos, desniveles, fallaron};
}
