// ESPEJISMO · motor compartido: sombreado toon, carga de modelos, colores del avatar y datos del perfil.
// Lo importan el loft (js/loft.js) y el editor de avatar (js/avatar.js).
import * as THREE from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';

// la versión publicada en Claude usa '.glb.txt' (base64), porque ese hosting no sirve .glb
export const EXT = '.glb';

// ---------- Toon de bandas duras: negro / tono medio / color pleno ----------
// La banda se elige por el ángulo entre la superficie y la luz, en 20 pasos (0 = de espaldas, 19 = de frente).
// Por debajo de CORTE_NEGRO: negro. Entre los dos cortes: tono medio (TONO_MEDIO, de 0 a 255). Arriba: color pleno.
export const CORTE_NEGRO = 10, CORTE_MEDIO = 15, TONO_MEDIO = 80;
export const GRAD = (()=>{ const n = 20, d = new Uint8Array(n); for(let i=0;i<n;i++) d[i] = i<CORTE_NEGRO? 0 : i<CORTE_MEDIO? TONO_MEDIO : 255;
  const t = new THREE.DataTexture(d, n, 1, THREE.RedFormat); t.minFilter = t.magFilter = THREE.NearestFilter; t.needsUpdate = true; return t; })();
// paredes y piso: color plano siempre, solo oscurecidos por sombras proyectadas
export const GRAD_PLANO = (()=>{ const t = new THREE.DataTexture(new Uint8Array([255,255]), 2, 1, THREE.RedFormat); t.needsUpdate = true; return t; })();
export function aToon(m, grad=GRAD){
  const t = new THREE.MeshToonMaterial({color:m.color.clone(), gradientMap:grad, transparent:m.transparent, opacity:m.opacity, side:m.side, map:m.map ?? null});
  t.name = m.name; if(m.transparent || m.opacity<1) t.depthWrite = false;
  return t;
}

// ---------- Carga de modelos ----------
const loader = new GLTFLoader();
// Trae un archivo con tiempo límite y reintentos: si una descarga se queda colgada (conexión lenta o cortada),
// se corta a los 20 s y se vuelve a pedir, hasta 3 veces. Así la pantalla de carga nunca queda trabada para siempre.
// En la compu (localhost) se revalida siempre con el servidor, para ver enseguida una exportación nueva con el mismo
// nombre; publicado (GitHub Pages) usa la caché normal del navegador, que es mucho más rápido al volver a entrar.
const LOCAL = /^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname);
async function traer(url, intentos = 3){
  for(let i = 1; ; i++){
    const corte = new AbortController(), reloj = setTimeout(() => corte.abort(), 20000);
    try{
      const r = await fetch(url, {cache:LOCAL ? 'no-cache' : 'default', signal:corte.signal});
      if(!r.ok) throw new Error('HTTP ' + r.status);
      return EXT.endsWith('.txt') ? await r.text() : await r.arrayBuffer();
    }catch(e){
      if(i >= intentos || /^HTTP 4/.test(e.message)) throw e;
      await new Promise(ok => setTimeout(ok, 600 * i));   // un respiro antes de reintentar
    }finally{ clearTimeout(reloj); }
  }
}
export async function cargarModelo(url){
  let buf = await traer(url);
  if(EXT.endsWith('.txt')) buf = Uint8Array.from(atob(buf.trim()), c=>c.charCodeAt(0)).buffer;
  const g = await loader.parseAsync(buf,'');
  // las poses son clips de un solo cuadro (duración 0) y así three.js no las reproduce: les damos un instante de largo
  // "parada" (avatar femenino) es el mismo clip que "parado"
  if(!g.animations.some(c => c.name === 'parado')){ const p = g.animations.find(c => c.name === 'parada'); if(p) p.name = 'parado'; }
  // "pose_0" no es una pose para fotos: es la pose de reposo del pelo (la usa js/pelo.js)
  const p0 = g.animations.findIndex(c => c.name === CLIP_REPOSO_PELO);
  if(p0 >= 0){ g.userData = Object.assign(g.userData ?? {}, {poseReposo:g.animations[p0]}); g.animations.splice(p0, 1); }
  // las animaciones no mueven el pelo con huesos: de eso se encarga la física
  for(const c of g.animations) c.tracks = c.tracks.filter(t => !ES_HUESO_PELO.test(t.name.split('.')[0]));
  for(const c of g.animations) if(!(c.duration > 0)){ c.duration = DURACION_POSE; c.userData = Object.assign(c.userData ?? {}, {cuadro:true}); }
  // si un clip termina con cuadros quietos (exportado con un rango más largo que su movimiento), se recorta
  // hasta el último cuadro que se mueve, así el ciclo no se queda congelado al final de cada vuelta
  for(const c of g.animations) if(!c.userData?.cuadro){ const fin = finDelMovimiento(c); if(fin > 0 && fin < c.duration - 0.02) c.duration = fin; }
  return g;
}
export const DURACION_POSE = 0.1;
// Huesos de pelo con física (js/pelo.js): cadenas que terminan en _A, _B, _C…
export const ES_HUESO_PELO = /^(cola_de_caballo|colita|mechon|trenza|coleta)_[A-Z]$/;
export const CLIP_REPOSO_PELO = 'pose_0';
// Materiales repetidos al exportar ("base.001") se pintan igual que el original ("base")
export const clave = (nombre) => String(nombre).replace(/\.\d{3}$/, '');
function finDelMovimiento(clip, tol = 1e-4){
  let fin = 0;
  for(const t of clip.tracks){
    const n = t.getValueSize(), v = t.values, k = t.times.length;
    for(let i = k - 1; i > 0; i--){
      let cambia = false;
      for(let j = 0; j < n; j++) if(Math.abs(v[i*n+j] - v[(i-1)*n+j]) > tol){ cambia = true; break; }
      if(cambia){ fin = Math.max(fin, t.times[i]); break; }
    }
  }
  return fin;
}

// ---------- Guardado local (hasta que exista el backend) ----------
export const leer = (k) => { try{ return JSON.parse(localStorage.getItem(k) || 'null'); }catch{ return null; } };
export const guardar = (k,v) => { try{ localStorage.setItem(k, JSON.stringify(v)); return true; }catch{ return false; } };

// ---------- Avatar: cuerpo, prendas, colores y cara ----------
// Todo lo del avatar se lee del .glb por nombre, así un modelo nuevo (peinados, avatar femenino) entra sin tocar código:
//  · Cuerpos: AVATARES. Para sumar el femenino, agregá una línea con su archivo.
//  · Prendas: cada objeto del .glb cuyo nombre empiece como dice CATEGORIAS es una opción de esa categoría,
//    y se ve una sola por categoría. Peinados nuevos: nombralos "peinado_algo" (ej. peinado_rodete).
//  · Colores: por nombre de material. COLORES_BASE es el color de fábrica de cada uno (el export no trae color).
//  · Cara: los blendshapes (shape keys) del modelo, de 0 a 1. CARA_NOMBRES les pone nombre para mostrar.
export const CLAVE_AVATAR = 'espejismo-avatar-v1';
export const AVATARES = [
  {id:'masculino_1', nombre:'Cuerpo 1', ruta:'assets/personajes/masculino_1'},
  {id:'femenino_1', nombre:'Cuerpo 2', ruta:'assets/personajes/femenino_1'},
];
export const RUTA_AVATAR = AVATARES[0].ruta;
export const rutaAvatar = (datos) => (AVATARES.find(a => a.id === datos?.cuerpo) ?? AVATARES[0]).ruta;

export const CATEGORIAS = [
  {id:'peinado', nombre:'Peinado', patron:/^(peinado|pelo|carre|melena|rapado|rodete)/i, opcional:true},
  // agregados de pelo: se pueden sumar varios a la vez sobre el peinado (multiple)
  {id:'agregados', nombre:'Agregados', patron:/^(flequillo|cola_de_caballo|colita|trenza|coleta|bandita|hebilla|vincha)/i, opcional:true, multiple:true},
  {id:'arriba',  nombre:'Arriba',  patron:/^(musculosa|remera|buzo|campera|top|camisa|chomba|vestido)/i},
  {id:'abajo',   nombre:'Abajo',   patron:/^(bermuda|calza|pantalon|pollera|short|jean|falda|cargo|chupin)/i},
  {id:'calzado', nombre:'Calzado', patron:/^(zapatilla|bota|zapato|ojota|sandalia)/i},
];
export const PRENDAS_DEFECTO = {arriba:'musculosa', abajo:'calza_corta', calzado:'zapatillas_1'};

export const COLORES_BASE = {
  piel:'#936f4d', boca:'#806244', NEGRO:'#f4f4f0', pelo:'#ff4ec5',
  'remera base':'#f8ff00', 'remera detalles':'#1a1a1a',
  calza:'#555555', pantalon:'#2f4a8a', pantalon_detalles:'#1a1a1a',
  base:'#f4f4f0', 'lengüeta':'#ff4ec5', detalles:'#9b9b9b', suela:'#1a1a1a',
  remera:'#f8ff00', cargo:'#5d6b3a', chupin:'#2a2f45', pantalon_base:'#2f4a8a', bandita_pelo:'#ff5a4e',
};
export const NOMBRES_MAT = {piel:'Piel', boca:'Labios', NEGRO:'Ojos', pelo:'Pelo', 'remera base':'Tela', 'remera detalles':'Detalles',
  calza:'Tela', pantalon:'Tela', pantalon_detalles:'Detalles', base:'Capellada', 'lengüeta':'Lengüeta', detalles:'Detalles', suela:'Suela',
  remera:'Tela', cargo:'Tela', chupin:'Tela', pantalon_base:'Tela', bandita_pelo:'Bandita'};
export const CARA_NOMBRES = {'ojos tamaño':'Tamaño de ojos', 'ojos forma':'Forma de ojos', 'ojos distancia X':'Separación de ojos',
  'nariz tamaño':'Tamaño de nariz', 'nariz forma':'Forma de nariz', 'boca tamaño':'Ancho de boca', 'boca grosor':'Grosor de labios'};
export const PRENDAS_DEFECTO_POR_CUERPO = {femenino_1:{arriba:'top_1', abajo:'calza_larga', calzado:'zapatillas_1', peinado:'pelo_base_1'}};

const ACENTOS = {pantalon:'pantalón', lenguetas:'lengüetas', chupin:'chupín', carre:'carré', mechon:'mechón'};
export const nombreLindo = (n) => { const t = String(n).replace(/_/g, ' ').replace(/\s+/g, ' ').trim().split(' ').map(w => ACENTOS[w.toLowerCase()] ?? w).join(' '); return t.charAt(0).toUpperCase() + t.slice(1); };
const HEX = /^#[0-9a-f]{6}$/i;

// Las prendas del modelo, por categoría: {arriba:[{nodo, nombre, obj}], ...}
export function prendasDe(root){
  const out = Object.fromEntries(CATEGORIAS.map(c => [c.id, []]));
  root.traverse(o => {
    if(o === root || !o.name || o.isBone) return;
    const c = CATEGORIAS.find(c => c.patron.test(o.name));
    // lo que cuelga de una prenda ya anotada (las partes de una malla con varios materiales) es parte de ella, sea de la categoría que sea
    if(c && !Object.values(out).flat().some(p => p.obj === o || isDescendiente(o, p.obj))) out[c.id].push({nodo:o.name, nombre:nombreLindo(o.name), obj:o});
  });
  return out;
}
const isDescendiente = (o, padre) => { for(let p = o.parent; p; p = p.parent) if(p === padre) return true; return false; };
// los materiales que usa un objeto (y lo que cuelga de él), sin repetir, en orden
export function materialesDe(obj){
  const out = [];
  obj.traverse(o => { if(o.isMesh) for(const m of [].concat(o.material)){ const k = clave(m.name); if(!out.includes(k)) out.push(k); } });
  return out;
}
// los blendshapes de la cara: [{nombre, mallas:[mesh]}]
export function caraDe(root){
  const out = new Map();
  root.traverse(o => { if(o.isMesh && o.morphTargetDictionary) for(const n of Object.keys(o.morphTargetDictionary)){ if(!out.has(n)) out.set(n, []); out.get(n).push(o); } });
  return [...out.keys()];
}

// Lo guardado, ordenado y validado. Lo guardado con versiones anteriores (colores por parte, materiales viejos) se sigue leyendo.
const VIEJOS = {remera:'remera base', zapas:'base', 'zapatilla 1':'base', 'zapatilla 2':'lengüeta', 'zapatilla 3':'detalles'};
export function coloresPorMaterial(colores = {}){
  const out = {};
  // cada color queda con su nombre ("remera" volvió a ser un material real: la tela de los tops del Cuerpo 2);
  // los nombres viejos además completan el material nuevo equivalente si no tiene color propio
  for(const [k,v] of Object.entries(colores || {})) if(HEX.test(v)) out[k] = v;
  for(const [k,v] of Object.entries(colores || {})) if(VIEJOS[k] && HEX.test(v) && !(VIEJOS[k] in out)) out[VIEJOS[k]] = v;
  return out;
}
export function normalizarAvatar(d = {}){
  d = d || {};
  const prendas = {}, cara = {};
  for(const [k,v] of Object.entries(d.prendas || {})) if(typeof v === 'string') prendas[k] = v; else if(Array.isArray(v)) prendas[k] = v.filter(x => typeof x === 'string');
  for(const [k,v] of Object.entries(d.cara || {})) if(Number.isFinite(+v)) cara[k] = Math.max(0, Math.min(1, +v));
  return {cuerpo:AVATARES.some(a => a.id === d.cuerpo) ? d.cuerpo : AVATARES[0].id, colores:coloresPorMaterial(d.colores), prendas, cara};
}
export const leerAvatar = () => leer(CLAVE_AVATAR);

// Viste, pinta y gesticula al avatar según lo elegido. Sirve para el loft, el editor y las visitas.
export function vestirAvatar(root, datos){
  const d = normalizarAvatar(datos);
  // prendas: una visible por categoría (la elegida, la de fábrica o la primera); las opcionales pueden ir vacías ('')
  const prendas = prendasDe(root);
  const defecto = {...PRENDAS_DEFECTO, ...(PRENDAS_DEFECTO_POR_CUERPO[d.cuerpo] ?? {})};
  for(const c of CATEGORIAS){
    const ops = prendas[c.id]; if(!ops.length) continue;
    // varias a la vez (agregados de pelo): las elegidas; sin elegir, ninguna
    if(c.multiple){ const sel = Array.isArray(d.prendas[c.id]) ? d.prendas[c.id] : []; for(const p of ops) p.obj.visible = sel.includes(p.nodo); continue; }
    let elegida = d.prendas[c.id];
    if(elegida === '' && c.opcional) elegida = null;
    else if(!ops.some(p => p.nodo === elegida)) elegida = ops.some(p => p.nodo === defecto[c.id]) ? defecto[c.id] : ops[0].nodo;
    for(const p of ops) p.obj.visible = p.nodo === elegida;
  }
  // colores
  root.traverse(o => {
    if(!o.isMesh) return;
    for(const m of [].concat(o.material)){
      const k = clave(m.name);
      if(m.userData.orig === undefined) m.userData.orig = COLORES_BASE[k] && m.color.getHex() === 0xffffff ? new THREE.Color(COLORES_BASE[k]).getHex() : m.color.getHex();
      m.color.setHex(m.userData.orig);
      if(d.colores[k]) m.color.set(d.colores[k]);
    }
    // cara
    if(o.morphTargetDictionary) for(const [n,i] of Object.entries(o.morphTargetDictionary)) o.morphTargetInfluences[i] = d.cara[n] ?? 0;
  });
  return d;
}
// compatibilidad: solo colores
export const pintarAvatar = (root, colores = {}) => vestirAvatar(root, {colores});
// color de fábrica de un material (para mostrarlo en el muestrario)
export const colorBase = (nombre, hex) => (COLORES_BASE[clave(nombre)] && (!hex || hex.toLowerCase() === '#ffffff')) ? COLORES_BASE[clave(nombre)] : (hex ?? '#cccccc');

// Poses del modo foto: los clips que empiezan con "pose_"
export const esPose = (n) => /^pose[ _]/i.test(n);
export const nombrePose = (n) => ({parado:'Parado', caminar:'Caminando', trotar:'Trotando', correr:'Corriendo'})[n] ?? nombreLindo(n.replace(/^pose[ _]/i, ''));
export const POSE_PORTADA = 'pose_mostrando_el_loft';   // la pose del avatar en la portada del perfil

// ---------- Perfil (credencial) ----------
export const CLAVE_PERFIL = 'espejismo-perfil-v1';
export const leerPerfil = () => leer(CLAVE_PERFIL);
