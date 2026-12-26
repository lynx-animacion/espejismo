// ESPEJISMO · Espacio: el interior de un lugar de la ciudadela, en vivo (espacio.html?id=m6-3).
// Cada persona camina con su avatar; los demás la ven moverse, hablar con globitos y hacer gestos (las poses).
// Lo en vivo viaja por Supabase Realtime (js/nube.js): presencia (quién está, dónde y con qué avatar) y mensajes
// ("ir": el recorrido al tocar el piso, "chat": un globito, "pose": un gesto). Nada de eso se guarda.
// Todo va firmado con la llave de tu navegador (js/nube.js): lo que no tiene una firma válida de esa persona se descarta,
// así nadie puede aparecer, moverse ni hablar haciéndose pasar por otro. Con quien hay un bloqueo, no se ven.
// Sin cuenta se puede mirar, pero sin avatar ni chat.
//
// La sala: assets/espacios/<tipo>.glb (bar, disco, publico), modelada a la misma escala que el loft.
//   · un objeto llamado "piso" marca dónde se puede caminar (si no hay, se usa todo el modelo);
//   · objetos cuyo nombre empieza con "bloqueo" son obstáculos invisibles (barra, mesas, cabina);
//   · un objeto vacío llamado "entrada" es donde aparece la gente.
// Si el archivo no está, se arma una sala provisoria.
// Los espacios públicos no usan un .glb entero: se arman con bloques (js/bloques.js), como el loft. Su dueño los arma
// en plaza.html; los de ejemplo traen su armado en js/datos.js. Los desniveles se pisan: la gente sube por los escalones.
// Estilos en css/espejismo.css (compartido) y css/espacio.css.

import * as THREE from 'three';
import {OrbitControls} from 'three/addons/controls/OrbitControls.js';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';
import {EXT, GRAD, GRAD_PLANO, aToon, cargarModelo, leerAvatar, vestirAvatar, normalizarAvatar, rutaAvatar, esPose, nombrePose} from './motor.js?v=8';
import {crearPelo} from './pelo.js?v=7';
import {armarPlaza3D, normalizarPlaza, PLAZA_INICIAL, medidor, grillaAlturas, SALTO, fuenteTag} from './bloques.js?v=4';

const ID = new URLSearchParams(location.search).get('id') || '';
const DATOS = window.ESPEJISMO.datos;
const $ = (id) => document.getElementById(id);
const esc = (s) => String(s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
let tt; const toast = (m) => { const t = $('toast'); t.textContent = m; t.classList.add('on'); clearTimeout(tt); tt = setTimeout(() => t.classList.remove('on'), 2600); };
const cargaTxt = $('cargaTxt'), cargaBar = $('cargaBar');

const ESCALA_AVATAR = 1.6;          // como en el loft: el avatar mide 1,81 en el .glb
const ALTURA_ETIQUETA = 3.15;       // dónde va el nombre, sobre la cabeza
const MAX_VISIBLES = 30;            // más gente que esto se cuenta pero no se dibuja (para que ande en cualquier compu)
const MARCHA = {caminar:{vel:0.325, ts:1.3}, trotar:{vel:0.98, ts:1.1}, trotar_rapido:{clip:'trotar', vel:0.98, ts:1.35}, caminar_rapido:{clip:'caminar', vel:0.325, ts:2.3}};
const COLOR_TIPO = {bar:'#00c2d1', disco:'#7b4dff', publico:'#ff9ccd'};
const NOMBRE_TIPO = {bar:'Bar', disco:'Discoteca', publico:'Espacio público'};
const CLAVE_SILENCIO = 'espejismo-silenciados-v1';
const silenciados = new Set((() => { try{ return JSON.parse(localStorage.getItem(CLAVE_SILENCIO) || '[]'); }catch{ return []; } })());
const guardarSilencio = () => { try{ localStorage.setItem(CLAVE_SILENCIO, JSON.stringify([...silenciados])); }catch{} };

// ---------- El lugar ----------
const nube = await Promise.race([window.ESPEJISMO.nubeLista || null, new Promise(r => setTimeout(() => r(null), 6000))]);
let lugar = DATOS.LUGARES.find(l => l.id === ID && l.tipo !== 'loft') || null;
if(!lugar && nube) lugar = await nube.lugar(ID);
if(!lugar){
  cargaTxt.innerHTML = 'Este lugar no existe o se cerró. <a href="ciudadela.html">Volver al mapa</a>';
  document.getElementById('carga').dataset.error = '1';   // ya dice qué pasa: que no lo pise el aviso de error
  throw new Error('lugar inexistente: ' + ID);
}
document.title = `Espejismo · ${lugar.nombre}`;
$('nombreLugar').textContent = lugar.nombre;
if(lugar.real && lugar.duenio) DATOS.registrar(lugar.duenio, {crew:lugar.crewDuenio});
const urlDuenio = DATOS.enlace(lugar.duenio);
$('datoLugar').innerHTML = `${NOMBRE_TIPO[lugar.tipo] || 'Lugar'} · ${lugar.crew ? 'crew ' + esc(lugar.duenio) : 'de ' + (urlDuenio ? `<a href="${urlDuenio}">${esc(lugar.duenio)}</a>` : esc(lugar.duenio))}`;
document.documentElement.style.setProperty('--fondo', COLOR_TIPO[lugar.tipo] || '#ff5a4e');
if(lugar.musica && window.ESPEJISMO.musica){ const caja = $('musicaSitio'); caja.hidden = false; window.ESPEJISMO.musica.reproductor(caja, {url:lugar.musica, donde:lugar.nombre}); }

// ---------- Escena (como el loft: una luz dura, toon de bandas) ----------
const vista = $('vista');
const renderer = new THREE.WebGLRenderer({antialias:true, alpha:true});
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap;
vista.prepend(renderer.domElement);
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(35, 1, 0.5, 300);
const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true; controls.screenSpacePanning = false;
controls.minPolarAngle = 0.2; controls.maxPolarAngle = 1.38;
const sol = new THREE.DirectionalLight(0xffffff, Math.PI);
sol.castShadow = true; sol.shadow.mapSize.set(2048, 2048); sol.shadow.bias = -0.0004; sol.shadow.normalBias = 0.04;
scene.add(sol, sol.target);
function resize(){ const r = vista.getBoundingClientRect(); renderer.setSize(r.width, r.height, false); camera.aspect = r.width / Math.max(1, r.height); camera.updateProjectionMatrix(); }
new ResizeObserver(resize).observe(vista);

// ---------- La sala ----------
const lim = {x0:-10, x1:10, z0:-6, z1:6};   // dónde se puede caminar
const bloqueos = [];                          // [x0, x1, z0, z1]
let entrada = {x:0, z:4};
let provisoria = false, desnivelesSala = [];
cargaTxt.textContent = 'Armando el lugar…'; cargaBar.style.width = '20%';
// espacio público: el armado de su dueño (o, en uno de ejemplo, tu versión de este navegador o la de js/datos.js)
let armado = null;
if(lugar.tipo === 'publico'){
  let d = null;
  if(lugar.real) d = await nube?.plaza(lugar.id);
  else{ try{ d = JSON.parse(localStorage.getItem(`espejismo-plaza-${lugar.id}-v1`) || 'null'); }catch{} d = normalizarPlaza(d) ? d : lugar.plaza; }
  armado = normalizarPlaza(d) ?? normalizarPlaza(PLAZA_INICIAL);
}
if(armado) try{
  const r = await armarPlaza3D(armado, {THREE, cargarModelo, aToon, GRAD, GRAD_PLANO, EXT}, (f) => { cargaBar.style.width = (20 + f * 60) + '%'; },
    {fuente:fuenteTag(lugar, window.ESPEJISMO.datos.ICONOS), semilla:lugar.id});
  scene.add(r.grupo); Object.assign(lim, r.lim); bloqueos.push(...r.bloqueos); desnivelesSala = r.desniveles;
  entrada = {x:(lim.x0 + lim.x1) / 2, z:lim.z1 - 2};
  document.documentElement.style.setProperty('--fondo', armado.habitacion.colorFondo);
}catch(e){ console.warn('No se pudo armar la plaza', e); armado = null; }
if(!armado) try{
  const g = await cargarModelo(`assets/espacios/${lugar.tipo}${EXT}`);
  const sala = g.scene;
  sala.updateMatrixWorld(true);
  let piso = null;
  sala.traverse(o => {
    const n = o.name.toLowerCase();
    if(n === 'piso' && !piso) piso = o;
    if(n === 'entrada'){ const p = o.getWorldPosition(new THREE.Vector3()); entrada = {x:p.x, z:p.z}; }
    if(n.startsWith('bloqueo')){ const b = new THREE.Box3().setFromObject(o); bloqueos.push([b.min.x, b.max.x, b.min.z, b.max.z]); o.visible = false; return; }
    if(o.isMesh){
      const plano = /^(piso|pared)/.test(n);
      o.material = Array.isArray(o.material) ? o.material.map(m => aToon(m, plano ? GRAD_PLANO : GRAD)) : aToon(o.material, plano ? GRAD_PLANO : GRAD);
      o.castShadow = !plano; o.receiveShadow = true;
    }
  });
  const b = new THREE.Box3().setFromObject(piso || sala);
  Object.assign(lim, {x0:b.min.x, x1:b.max.x, z0:b.min.z, z1:b.max.z});
  scene.add(sala);
}catch{
  provisoria = true;
  salaProvisoria(lugar.tipo);
}
$('datoLugar').insertAdjacentHTML('beforeend', provisoria ? ' · sala provisoria' : armado && lugar.real && lugar.propio ? ` · <a href="plaza.html?id=${encodeURIComponent(lugar.id)}">armar la plaza</a>` : '');

// Sala provisoria: piso, dos paredes y algún mueble según el tipo, hasta que exista su modelo
function salaProvisoria(tipo){
  const toon = (c, grad = GRAD) => new THREE.MeshToonMaterial({color:c, gradientMap:grad});
  const caja = (w, h, d, c, x, y, z, grad) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), toon(c, grad)); m.position.set(x, y, z); m.castShadow = true; m.receiveShadow = true; scene.add(m); return m; };
  const W = 20, D = 13, piso = {bar:'#f4f4f0', disco:'#1a1a1a', publico:'#9be8c0'}[tipo] || '#f4f4f0';
  const pared = {bar:'#ffd400', disco:'#ff4fa3', publico:'#f4f4f0'}[tipo] || '#f4f4f0';
  caja(W, 0.4, D, piso, 0, -0.2, 0, GRAD_PLANO).castShadow = false;
  caja(W, 0.42, D, '#111111', 0, -0.24, 0).scale.set(1.012, 1, 1.018);    // borde negro del piso
  if(tipo !== 'publico'){ caja(W, 6, 0.4, pared, 0, 3, -D/2 - 0.2, GRAD_PLANO); caja(0.4, 6, D, pared, -W/2 - 0.2, 3, 0, GRAD_PLANO); }
  Object.assign(lim, {x0:-W/2, x1:W/2, z0:-D/2, z1:D/2});
  const bloquear = (m) => { const b = new THREE.Box3().setFromObject(m); bloqueos.push([b.min.x, b.max.x, b.min.z, b.max.z]); };
  if(tipo === 'bar'){ bloquear(caja(9, 1.8, 1.4, '#111111', -2, 0.9, -D/2 + 1.6)); bloquear(caja(1.8, 1.4, 1.8, '#ff5a4e', 5, 0.7, 1)); bloquear(caja(1.8, 1.4, 1.8, '#ff5a4e', -6, 0.7, 2)); }
  if(tipo === 'disco'){ bloquear(caja(4, 1.6, 2, '#ffd400', 0, 0.8, -D/2 + 1.4)); caja(10, 0.06, 6, '#7b4dff', 0, 0.03, 0.5, GRAD_PLANO).castShadow = false; }
  if(tipo === 'publico'){ bloquear(caja(4, 0.8, 1, '#111111', -5, 0.4, -3)); bloquear(caja(4, 0.8, 1, '#111111', 5, 0.4, -3)); bloquear(caja(1.6, 3.2, 1.6, '#00b56a', 0, 1.6, -4.5)); }
  entrada = {x:0, z:D/2 - 1.5};
}

// cámara y sombras encuadradas a la sala
{
  const cx = (lim.x0 + lim.x1) / 2, cz = (lim.z0 + lim.z1) / 2, r = Math.max(lim.x1 - lim.x0, lim.z1 - lim.z0);
  controls.target.set(cx, 1.5, cz);
  camera.position.set(cx + r * 0.9, r * 1.0, cz + r * 1.25);
  controls.minDistance = r * 0.4; controls.maxDistance = r * 3;
  sol.position.set(cx + r * 0.6, r * 1.2, cz - r * 0.2); sol.target.position.set(cx, 0, cz);
  Object.assign(sol.shadow.camera, {left:-r * 0.8, right:r * 0.8, top:r * 0.8, bottom:-r * 0.8, near:1, far:r * 4});
  sol.shadow.camera.updateProjectionMatrix();
}

// ---------- Navegación: grilla + A* (como en el loft) ----------
const NAV = 0.25, RADIO = 0.4;
const nav = (() => {
  const nx = Math.max(1, Math.floor((lim.x1 - lim.x0) / NAV)), nz = Math.max(1, Math.floor((lim.z1 - lim.z0) / NAV)), bloq = new Uint8Array(nx * nz);
  for(let i = 0; i < nx; i++) for(let k = 0; k < nz; k++){
    const cx = lim.x0 + (i + 0.5) * NAV, cz = lim.z0 + (k + 0.5) * NAV;
    let b = cx < lim.x0 + RADIO || cx > lim.x1 - RADIO || cz < lim.z0 + RADIO || cz > lim.z1 - RADIO;
    if(!b) for(const r of bloqueos) if(cx > r[0] - RADIO && cx < r[1] + RADIO && cz > r[2] - RADIO && cz < r[3] + RADIO){ b = true; break; }
    bloq[i * nz + k] = b;
  }
  return {nx, nz, bloq};
})();
// alturas de los desniveles: entre dos celdas vecinas se pasa solo si el escalón es bajo
const alturas = desnivelesSala.length ? grillaAlturas(medidor(THREE), desnivelesSala, lim, NAV) : null;
const salto = (a, b) => !alturas || Math.abs(alturas.alt[a] - alturas.alt[b]) <= SALTO;
const altoEn = (x, z) => alturas ? alturas.en(x, z) : 0;
const celda = (x, z) => [Math.min(nav.nx - 1, Math.max(0, Math.floor((x - lim.x0) / NAV))), Math.min(nav.nz - 1, Math.max(0, Math.floor((z - lim.z0) / NAV)))];
const centro = (i, k) => ({x:lim.x0 + (i + 0.5) * NAV, z:lim.z0 + (k + 0.5) * NAV});
const libre = (i, k) => i >= 0 && k >= 0 && i < nav.nx && k < nav.nz && !nav.bloq[i * nav.nz + k];
function libreCercana(i, k){
  if(libre(i, k)) return [i, k];
  const vis = new Uint8Array(nav.nx * nav.nz), cola = [[i, k]]; vis[i * nav.nz + k] = 1;
  while(cola.length){
    const [a, b] = cola.shift();
    for(const [da, db] of [[1,0],[-1,0],[0,1],[0,-1]]){
      const x = a + da, y = b + db; if(x < 0 || y < 0 || x >= nav.nx || y >= nav.nz || vis[x * nav.nz + y]) continue;
      if(libre(x, y)) return [x, y]; vis[x * nav.nz + y] = 1; cola.push([x, y]);
    }
  }
  return null;
}
function astar(s, t){
  const {nx, nz} = nav, N = nx * nz, g = new Float32Array(N).fill(Infinity), de = new Int32Array(N).fill(-1), cerr = new Uint8Array(N);
  const id = (i, k) => i * nz + k, h = (i, k) => { const dx = Math.abs(i - t[0]), dz = Math.abs(k - t[1]); return Math.max(dx, dz) + 0.414 * Math.min(dx, dz); };
  const heap = [];
  const push = (f, n) => { heap.push([f, n]); let c = heap.length - 1; while(c > 0){ const p = (c - 1) >> 1; if(heap[p][0] <= heap[c][0]) break; [heap[p], heap[c]] = [heap[c], heap[p]]; c = p; } };
  const pop = () => { const top = heap[0], last = heap.pop(); if(heap.length){ heap[0] = last; let c = 0; for(;;){ const l = 2 * c + 1, r = l + 1; let m = c; if(l < heap.length && heap[l][0] < heap[m][0]) m = l; if(r < heap.length && heap[r][0] < heap[m][0]) m = r; if(m === c) break; [heap[m], heap[c]] = [heap[c], heap[m]]; c = m; } } return top; };
  g[id(...s)] = 0; push(h(...s), id(...s));
  const objetivo = id(...t);
  while(heap.length){
    const [, n] = pop(); if(cerr[n]) continue; cerr[n] = 1;
    if(n === objetivo) break;
    const i = Math.floor(n / nz), k = n % nz;
    for(let di = -1; di <= 1; di++) for(let dk = -1; dk <= 1; dk++){
      if(!di && !dk) continue;
      const a = i + di, b = k + dk; if(!libre(a, b) || !salto(n, id(a, b))) continue;
      if(di && dk && (!libre(i + di, k) || !libre(i, k + dk) || !salto(n, id(i + di, k)) || !salto(n, id(i, k + dk)))) continue;
      const m = id(a, b), ng = g[n] + (di && dk ? 1.414 : 1);
      if(ng < g[m]){ g[m] = ng; de[m] = n; push(ng + h(a, b), m); }
    }
  }
  if(de[objetivo] < 0 && objetivo !== id(...s)) return null;
  const ruta = []; for(let n = objetivo; n >= 0; n = de[n]) ruta.unshift([Math.floor(n / nz), n % nz]);
  return ruta;
}
function seVe(a, b){
  const d = Math.hypot(b.x - a.x, b.z - a.z), pasos = Math.ceil(d / (NAV * 0.4));
  let prev = celda(a.x, a.z);
  for(let s = 1; s < pasos; s++){
    const t = s / pasos, c = celda(a.x + (b.x - a.x) * t, a.z + (b.z - a.z) * t); if(!libre(...c)) return false;
    if(alturas && !salto(prev[0] * nav.nz + prev[1], c[0] * nav.nz + c[1])) return false;
    prev = c;
  }
  return true;
}
function suavizar(pts){
  const out = [pts[0]]; let i = 0;
  while(i < pts.length - 1){ let j = pts.length - 1; while(j > i + 1 && !seVe(pts[i], pts[j])) j--; out.push(pts[j]); i = j; }
  return out;
}
function ruta(desde, x, z){
  const s = libreCercana(...celda(desde.x, desde.z)), t = libreCercana(...celda(x, z));
  if(!s || !t) return null;
  const r = astar(s, t); if(!r) return null;
  const pts = [{x:desde.x, z:desde.z}, ...r.slice(1).map(c => centro(...c))];
  if(libre(...celda(x, z))) pts[pts.length - 1] = {x, z};
  return suavizar(pts).slice(1).map(p => ({x:+p.x.toFixed(2), z:+p.z.toFixed(2)}));
}
const aparecer = () => {   // un lugar libre cerca de la entrada, para que no aparezcan todos encimados
  const a = Math.random() * Math.PI * 2, d = Math.random() * 1.6;
  const c = libreCercana(...celda(entrada.x + Math.cos(a) * d, entrada.z + Math.sin(a) * d)) || [0, 0];
  return centro(...c);
};

// ---------- Avatares ----------
const cuerpos = {};   // un modelo cargado por cuerpo; cada persona es una copia
const cuerpo = (ruta) => cuerpos[ruta] ??= cargarModelo(ruta + EXT);
const personas = new Map();   // clave de presencia -> persona
const etiquetas = $('etiquetas');
async function crearPersona(clave, datos){
  const g = await cuerpo(rutaAvatar(datos.av));
  const root = SkeletonUtils.clone(g.scene);
  root.traverse(o => { if(o.isMesh){ o.material = Array.isArray(o.material) ? o.material.map(m => aToon(m)) : aToon(o.material); o.castShadow = true; o.receiveShadow = false; o.frustumCulled = false; } });
  root.scale.setScalar(ESCALA_AVATAR);
  vestirAvatar(root, datos.av);
  const mixer = new THREE.AnimationMixer(root), acc = {};
  for(const c of g.animations) acc[c.name] = mixer.clipAction(c);
  const p = {clave, usuario:datos.u, root, mixer, acc, actual:null, modo:null, camino:[], vel:0, pelo:null, rumbo:datos.ry ?? Math.PI, propia:clave === MI_CLAVE, poses:g.animations.filter(c => esPose(c.name)).map(c => c.name)};
  root.position.set(datos.x ?? entrada.x, 0, datos.z ?? entrada.z); root.rotation.y = datos.ry ?? Math.PI;
  root.position.y = altoEn(root.position.x, root.position.z);
  scene.add(root);
  p.pelo = crearPelo(root, g);
  // nombre y globito, en HTML sobre la escena
  p.etq = document.createElement('div');
  p.etq.className = 'etq' + (p.propia ? ' propia' : '') + (silenciados.has(p.usuario) ? ' silenciado' : '');
  p.etq.innerHTML = `<div class="globos"></div><button class="nombre" type="button" ${p.propia ? 'tabindex="-1"' : `aria-label="Opciones para @${esc(p.usuario)}"`}>@${esc(p.usuario)}</button>`;
  etiquetas.append(p.etq);
  animar(p, datos.pose && p.acc[datos.pose] ? datos.pose : 'parado');
  return p;
}
function quitarPersona(clave){
  const p = personas.get(clave); if(!p) return;
  personas.delete(clave);
  if(p.root){ scene.remove(p.root); p.root.traverse(o => { if(o.isMesh) [].concat(o.material).forEach(m => m.dispose()); }); p.etq.remove(); }
}
function animar(p, n){
  const clip = MARCHA[n]?.clip ?? n;
  if(p.modo === n || !p.acc[clip]) return;
  const a = p.acc[clip]; a.reset(); a.timeScale = MARCHA[n]?.ts ?? 1; a.play();
  if(esPose(n)){ a.setLoop(THREE.LoopOnce); a.clampWhenFinished = true; }
  if(p.actual && p.actual !== a) p.actual.crossFadeTo(a, 0.25, false);
  p.actual = a; p.modo = n;
}
function marchaPara(p, largo){
  let m = largo < 5 ? 'caminar' : 'trotar';
  if(!p.acc[m]) m = p.acc.trotar ? 'trotar_rapido' : 'caminar_rapido';
  return m;
}
// hacia dónde mira al terminar un recorrido: la dirección del último tramo
function rumboFinal(desde, camino){
  const a = camino.length > 1 ? camino.at(-2) : desde, b = camino.at(-1);
  return b && Math.hypot(b.x - a.x, b.z - a.z) > 0.01 ? Math.atan2(b.x - a.x, b.z - a.z) : null;
}
function seguir(p, camino, marcha){
  p.camino = camino; p.vel = MARCHA[marcha].vel * MARCHA[marcha].ts * ESCALA_AVATAR;
  const r = rumboFinal({x:p.root.position.x, z:p.root.position.z}, camino); if(r != null) p.rumboFin = r;
  if(camino.length) animar(p, marcha);
}
function moverPersona(p, dt){
  const q = p.camino[0], pos = p.root.position;
  if(q){
    const dx = q.x - pos.x, dz = q.z - pos.z, d = Math.hypot(dx, dz), paso = p.vel * dt;
    if(d > 0.001) p.rumbo = Math.atan2(dx, dz);
    if(d <= paso){
      pos.x = q.x; pos.z = q.z; p.camino.shift();
      if(!p.camino.length){ animar(p, 'parado'); if(p.rumboFin != null) p.rumbo = p.rumboFin; if(p.propia) avisarEstado(); }
    }
    else{ pos.x += dx / d * paso; pos.z += dz / d * paso; }
  }
  if(alturas){ const y = altoEn(pos.x, pos.z); pos.y += (y - pos.y) * Math.min(1, dt * 14); }
  // el giro sigue hasta completarse aunque ya haya llegado (antes se cortaba si el último tramo era corto)
  let dif = p.rumbo - p.root.rotation.y; dif = Math.atan2(Math.sin(dif), Math.cos(dif));
  p.root.rotation.y = Math.abs(dif) < 0.002 ? p.rumbo : p.root.rotation.y + dif * Math.min(1, dt * 10);
  p.mixer.update(dt); p.pelo?.actualizar(dt);
}

// ---------- Globitos ----------
function decirEn(p, texto){
  if(!p?.etq || (!p.propia && (silenciados.has(p.usuario) || p.callada))) return;
  const caja = p.etq.querySelector('.globos');
  caja.replaceChildren();
  const g = document.createElement('div'); g.className = 'globo'; g.textContent = texto;
  caja.append(g);
  const dura = 5000 + texto.length * 60;
  setTimeout(() => g.classList.add('sale'), dura); setTimeout(() => g.remove(), dura + 450);
}

// ---------- En vivo ----------
const MI_CLAVE = crypto.randomUUID();
const yo = nube?.sesion && nube.usuario ? {usuario:nube.usuario, av:normalizarAvatar(leerAvatar() || {})} : null;
let miPersona = null, canal = null, canalCiudadela = null, pose = null;
// lo que ve quien entra después: dónde termina tu recorrido y hacia dónde vas a quedar mirando
const estadoPublico = () => {
  const pos = miPersona?.root.position, fin = miPersona?.camino.at(-1) ?? pos;
  const ry = miPersona ? (miPersona.camino.length && miPersona.rumboFin != null ? miPersona.rumboFin : miPersona.rumbo) : Math.PI;
  return {u:yo.usuario, av:yo.av, x:+(fin?.x ?? entrada.x).toFixed(2), z:+(fin?.z ?? entrada.z).toFixed(2), ry:+Math.atan2(Math.sin(ry), Math.cos(ry)).toFixed(3), pose};
};
// presencia firmada: la firma incluye tu clave de presencia y la sala, para que no se pueda copiar a otra
async function presenciaFirmada(c, datos){
  const meta = {...datos, ts:Date.now()};
  const f = await nube.firmar({...meta, k:MI_CLAVE, sala:c === canal ? ID : 'ciudadela'});
  if(!f){ console.warn('[Espejismo · espacio] sin llave de firma: los demás no te van a ver'); return; }
  await c.track({...meta, ...f});
}
let trackPend = null;
const avisarEstado = () => { clearTimeout(trackPend); trackPend = setTimeout(() => canal && presenciaFirmada(canal, estadoPublico()), 120); };
// mensajes firmados: cada uno lleva un número que solo sube y la hora, para que no se puedan repetir
let miN = 0;
async function enviar(evento, datos){
  if(!canal) return;
  const m = {k:MI_CLAVE, n:++miN, ts:Date.now(), ...datos};
  const f = await nube.firmar({...m, ev:evento, sala:ID});
  if(f) canal.send({type:'broadcast', event:evento, payload:{...m, ...f}});
}
const VIGENCIA = 5 * 60000;   // un mensaje con una hora más vieja (o más nueva) que esto se descarta
// Ritmo: cuántos mensajes de cada tipo se aceptan de una persona (uno cada "cada" ms, con "junta" de reserva).
// Lo controla cada navegador que recibe, después de la firma: aunque alguien cambie su página para mandar más,
// lo de más se descarta igual. Quien insiste con el chat queda callado en esta sala (como silenciarlo, pero sin guardarlo).
const RITMO = {chat:{cada:1200, junta:4}, pose:{cada:800, junta:6}, ir:{cada:150, junta:12}};
const CALLAR_TRAS = 6;   // mensajes de chat descartados antes de callar a alguien
function alRitmo(p, evento){
  const r = RITMO[evento]; if(!r) return true;
  const ahora = performance.now(), b = ((p.ritmo ||= {})[evento] ||= {fichas:r.junta, t:ahora});
  b.fichas = Math.min(r.junta, b.fichas + (ahora - b.t) / r.cada); b.t = ahora;
  if(b.fichas >= 1){ b.fichas -= 1; return true; }
  if(evento === 'chat' && ++p.descartados === CALLAR_TRAS){
    for(const x of personas.values()) if(x.usuario === p.usuario){ x.callada = true; x.etq?.querySelector('.globos')?.replaceChildren(); }
    toast(`Silenciamos a @${p.usuario} en esta sala: mandaba demasiados mensajes`);
  }
  return false;
}
// recibe un mensaje: tiene que venir de alguien que está en la sala, con su firma y un número nuevo
function recibir(evento, fn){
  return ({payload:m}) => {
    const p = personas.get(m?.k);
    if(!p?.root || !Number.isFinite(m.n) || !Number.isFinite(m.ts) || Math.abs(Date.now() - m.ts) > VIGENCIA) return;
    const {kid, firma, ...cuerpo} = m;
    p.cola = (p.cola || Promise.resolve()).then(async () => {
      if(m.n <= (p.ultimoN || 0)) return;
      if(!(await nube.verificar(p.usuario, {...cuerpo, ev:evento, sala:ID}, kid, firma))){ console.warn('[Espejismo · espacio] mensaje sin firma válida, descartado'); return; }
      p.ultimoN = m.n;
      p.descartados ||= 0;
      if(!alRitmo(p, evento)) return;
      fn(p, m);
    });
  };
}
// ¿la presencia de esa clave es de verdad de quien dice ser?
async function presenciaValida(clave, d){
  if(!d?.u || !d.kid || !d.firma || !Number.isFinite(d.ts)) return false;
  const {kid, firma, phx_ref, phx_ref_prev, presence_ref, ...meta} = d;   // presence_ref y phx_ref los agrega Supabase
  return nube.verificar(d.u, {...meta, k:clave, sala:ID}, kid, firma);
}

cargaTxt.textContent = 'Entrando…'; cargaBar.style.width = '60%';
if(yo){
  const p0 = aparecer();
  miPersona = await crearPersona(MI_CLAVE, {u:yo.usuario, av:yo.av, x:p0.x, z:p0.z, ry:Math.PI});
  personas.set(MI_CLAVE, miPersona);
  $('barra').hidden = false;
  // cuenta suspendida: sus llaves no valen, así que nadie la ve; sin chat ni gestos, y se le avisa
  nube.cuentaLista.then(() => {
    if(!nube.suspendida) return;
    $('barra').hidden = true;
    const a = $('avisoCuenta'); a.hidden = false;
    a.textContent = 'Tu cuenta está suspendida: los demás no te ven y no podés hablar ni hacer gestos.';
  });
}else{
  $('avisoCuenta').hidden = false;
  $('bEntrarCuenta').onclick = () => document.querySelector('.nube-btn')?.click();
}

// Los canales se pueden volver a abrir desde cero (ver vigilar(), más abajo)
function abrirCanales(){
  canal = nube.canal('espacio:' + ID, {config:{presence:{key:MI_CLAVE, enabled:true}, broadcast:{self:false}}});
  canal
    .on('presence', {event:'sync'}, sincronizar)
    .on('broadcast', {event:'ir'}, recibir('ir', (p, m) => {
      if(!Array.isArray(m.camino)) return;
      if(m.desde && Math.hypot(m.desde.x - p.root.position.x, m.desde.z - p.root.position.z) > 1.5) p.root.position.set(m.desde.x, 0, m.desde.z);
      const camino = m.camino.slice(0, 200).filter(q => Number.isFinite(q?.x) && Number.isFinite(q?.z));
      let largo = 0, prev = p.root.position; for(const q of camino){ largo += Math.hypot(q.x - prev.x, q.z - prev.z); prev = q; }
      seguir(p, camino, marchaPara(p, largo));   // la marcha se elige acá, con los clips que tiene ese cuerpo
      if(Number.isFinite(m.ry)) p.rumboFin = m.ry;
    }))
    .on('broadcast', {event:'chat'}, recibir('chat', (p, m) => {
      if(typeof m.t !== 'string') return;
      (p.dichos ||= []).push({t:m.t.slice(0, 120), hora:new Date().toISOString()}); p.dichos = p.dichos.slice(-10);   // por si alguien la denuncia
      decirEn(p, m.t.slice(0, 120));
    }))
    .on('broadcast', {event:'pose'}, recibir('pose', (p, m) => { p.camino = []; animar(p, m.p && p.acc[m.p] ? m.p : 'parado'); if(Number.isFinite(m.ry)) p.rumbo = m.ry; }))
    // "chau" (sin firma: se manda al cerrar la página y no hay tiempo de firmar): solo acelera la salida si de verdad
    // ya no está en la presencia, así repetirlo no saca a nadie que siga adentro
    .on('broadcast', {event:'chau'}, ({payload:m}) => { if(m?.k && personas.has(m.k) && m.k !== MI_CLAVE){ clearTimeout(faltan.get(m.k)); faltan.set(m.k, setTimeout(() => { faltan.delete(m.k); if(!canal?.presenceState()[m.k]) quitarPersona(m.k); contar(); }, 1500)); } })
    .subscribe(st => {
      if(st === 'SUBSCRIBED' && yo) presenciaFirmada(canal, estadoPublico());   // también al reconectarse
      if(st !== 'SUBSCRIBED') console.warn('[Espejismo · espacio] canal en vivo:', st, '(se reconecta solo)');
    });
  // el mapa cuenta la gente de cada lugar con este canal
  if(yo){
    canalCiudadela = nube.canal('ciudadela', {config:{presence:{key:MI_CLAVE, enabled:true}}});
    canalCiudadela.on('presence', {event:'sync'}, () => {}).subscribe(st => { if(st === 'SUBSCRIBED') presenciaFirmada(canalCiudadela, {u:yo.usuario, lugar:ID}); });
  }
}
if(nube) abrirCanales();
else toast('Sin conexión: no se ve a nadie más.');
const creando = new Set();
// Si alguien falta en la presencia, se espera un rato antes de sacarlo: al reconectarse (la otra persona o vos)
// la lista queda vacía un instante, y sin esta espera los avatares desaparecían.
const ESPERA_SALIDA = 15000;   // quien se va a propósito avisa con "chau" y sale enseguida
const faltan = new Map();   // clave -> timer
function sincronizar(){
  const estado = canal.presenceState();
  for(const clave of [...personas.keys()]){
    if(clave === MI_CLAVE) continue;
    if(estado[clave]){ clearTimeout(faltan.get(clave)); faltan.delete(clave); continue; }
    if(!faltan.has(clave)) faltan.set(clave, setTimeout(() => { faltan.delete(clave); if(!canal.presenceState()[clave]) quitarPersona(clave); contar(); }, ESPERA_SALIDA));
  }
  for(const [clave, lista] of Object.entries(estado)){
    const ya = personas.get(clave), d = lista[0];
    if(clave === MI_CLAVE) continue;
    // quien ya estaba: si está quieto, se acomoda a lo que avisó (posición y hacia dónde mira), con su firma
    if(ya){
      if(ya.camino.length || typeof d?.firma !== 'string' || d.firma === ya.firmaVista) continue;
      ya.firmaVista = d?.firma;
      presenciaValida(clave, d).then(ok => {
        if(!ok || d.u !== ya.usuario || ya.camino.length) return;
        if(Number.isFinite(d.x) && Number.isFinite(d.z) && Math.hypot(d.x - ya.root.position.x, d.z - ya.root.position.z) > 0.3) ya.root.position.set(d.x, 0, d.z);
        if(Number.isFinite(d.ry)) ya.rumbo = d.ry;
      });
      continue;
    }
    if(creando.has(clave) || personas.size >= MAX_VISIBLES) continue;
    if(!d?.u || !d.av || nube.oculto(d.u)) continue;   // con quien hay un bloqueo no se ven
    creando.add(clave);
    presenciaValida(clave, d).then(ok => {
      if(!ok){ console.warn('[Espejismo · espacio] presencia sin firma válida, descartada:', d.u); return null; }
      return crearPersona(clave, d);
    }).then(p => {
      creando.delete(clave); if(!p) return;
      p.firmaVista = d.firma;
      personas.set(clave, p);
      if(!canal.presenceState()[clave]) quitarPersona(clave);
      contar();
    }).catch(e => { creando.delete(clave); console.warn('[Espejismo · espacio] no se pudo mostrar a', d.u, e); });
  }
  contar();
}
function contar(){
  const n = personas.size;   // solo la gente comprobada (y sin bloqueos)
  $('gente').textContent = n ? `${n} ${n === 1 ? 'persona' : 'personas'} acá` : '';
}
// por las dudas: si el canal está conectado pero no figurás en la presencia, se vuelve a avisar que estás
function seguirPresente(){
  if(!yo) return;
  for(const [c, estado] of [[canal, estadoPublico], [canalCiudadela, () => ({u:yo.usuario, lugar:ID})]])
    if(c?.state === 'joined' && !c.presenceState()[MI_CLAVE]) presenciaFirmada(c, estado());
}
// Vigilante: si el canal queda caído (sin conexión) más de ~6 segundos, se cierra y se abre de nuevo.
// Supabase se reconecta solo casi siempre; esto cubre los casos en que se queda trabado.
let caido = 0;
function vigilar(){
  if(!nube) return;
  if(canal?.state === 'joined'){ caido = 0; seguirPresente(); return; }
  if(++caido < 2) return;
  caido = 0;
  console.warn('[Espejismo · espacio] el canal en vivo seguía caído: se vuelve a abrir');
  for(const c of [canal, canalCiudadela]) if(c) nube.cerrarCanal(c);
  canal = canalCiudadela = null;
  nube.reconectarVivo?.();
  abrirCanales();
}
setInterval(vigilar, 3000);
// cada medio minuto: bloqueos nuevos y cuentas suspendidas (sus llaves dejan de valer) dejan de verse
if(nube) setInterval(async () => {
  if(yo) await nube.bajarBloqueos();
  nube.olvidarLlaves();
  for(const [k, p] of [...personas]){
    if(p.propia) continue;
    if(nube.oculto(p.usuario) || !(await presenciaValida(k, canal?.presenceState()[k]?.[0]))) quitarPersona(k);
  }
  if(canal) sincronizar();   // y vuelven quienes se desbloquearon o a quienes les levantaron la suspensión
  contar();
}, 30000);
document.addEventListener('visibilitychange', () => { if(document.visibilityState === 'visible') seguirPresente(); });
// al irse: avisar enseguida (si no, el servidor igual lo nota cuando se corta la conexión, unos segundos después)
addEventListener('pagehide', () => {
  if(yo) canal?.send({type:'broadcast', event:'chau', payload:{k:MI_CLAVE}});
  for(const c of [canal, canalCiudadela]) if(c){ c.untrack(); c.unsubscribe(); }
});

// ---------- Caminar: tocar el piso ----------
const ray = new THREE.Raycaster(), PISO = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), v2 = new THREE.Vector2(), v3 = new THREE.Vector3();
let toque = null, ultimoIr = 0;
renderer.domElement.addEventListener('pointerdown', e => { toque = {x:e.clientX, y:e.clientY}; });
renderer.domElement.addEventListener('pointerup', e => {
  if(!toque || Math.hypot(e.clientX - toque.x, e.clientY - toque.y) > 6) return;   // fue un arrastre de cámara
  toque = null;
  if(!miPersona || enFoto) return;
  const r = renderer.domElement.getBoundingClientRect();
  v2.set((e.clientX - r.left) / r.width * 2 - 1, -(e.clientY - r.top) / r.height * 2 + 1);
  ray.setFromCamera(v2, camera);
  // arriba de un desnivel se toca su superficie, no el piso que queda debajo
  const hit = desnivelesSala.length ? ray.intersectObjects(desnivelesSala, true)[0] : null;
  if(hit) v3.copy(hit.point); else if(!ray.ray.intersectPlane(PISO, v3)) return;
  irA(v3.x, v3.z);
});
function irA(x, z){
  const ahora = performance.now(); if(ahora - ultimoIr < 150) return; ultimoIr = ahora;
  const pos = miPersona.root.position, desde = {x:+pos.x.toFixed(2), z:+pos.z.toFixed(2)};
  const camino = ruta(desde, x, z);
  if(!camino){ toast('No hay camino hasta ahí'); return; }
  let largo = 0, prev = desde; for(const q of camino){ largo += Math.hypot(q.x - prev.x, q.z - prev.z); prev = q; }
  const m = marchaPara(miPersona, largo);
  pose = null; seguir(miPersona, camino, m);
  enviar('ir', {desde, camino, ...(Number.isFinite(miPersona.rumboFin) ? {ry:+miPersona.rumboFin.toFixed(3)} : {})});
  avisarEstado();
}

// ---------- Chat ----------
let ultimoChat = 0;
$('chat').addEventListener('submit', e => {
  e.preventDefault();
  const inp = e.target.elements.t, t = inp.value.trim().replace(/\s+/g, ' ').slice(0, 120);
  if(!t || !miPersona) return;
  if(performance.now() - ultimoChat < 1500){ toast('Esperá un segundo entre mensajes'); return; }
  ultimoChat = performance.now();
  decirEn(miPersona, t);
  enviar('chat', {t});
  inp.value = '';
});

// ---------- Gestos: las poses del avatar ----------
// fuera del loft, la pose de la portada se llama distinto
const nombreAca = (n) => /^pose_mostrando_el_loft$/i.test(n) ? 'Mostrando la plaza' : nombrePose(n);
if(miPersona){
  const menu = $('menuGestos'), bG = $('bGestos');
  menu.innerHTML = miPersona.poses.map(n => `<button type="button" data-p="${esc(n)}">${esc(nombreAca(n))}</button>`).join('') || '<p>Tu avatar no tiene poses.</p>';
  const abrir = (si) => { menu.hidden = !si; bG.setAttribute('aria-expanded', si); };
  bG.onclick = () => abrir(menu.hidden);
  menu.addEventListener('click', e => {
    const b = e.target.closest('button[data-p]'); if(!b) return;
    abrir(false);
    pose = b.dataset.p; miPersona.camino = []; animar(miPersona, pose);
    enviar('pose', {p:pose});
    avisarEstado();
  });
  addEventListener('keydown', e => { if(e.key === 'Escape') abrir(false); });
}

// ---------- Modo foto (js/foto.js, el mismo del loft) ----------
// Con tu avatar en el espacio: elegís pose, encuadre y filtro, y la publicás en el muro "en <lugar>".
// Mientras posás, los demás te ven en esa pose y mirando hacia ese lado; la gente sigue moviéndose: sirve para fotos en grupo.
let enFoto = false, esperaPose;
if(miPersona) nube.cuentaLista.then(() => nube.suspendida ? null : import('./foto.js?v=14')).then(m => m?.iniciarFoto({
  THREE, renderer, scene, camera, controls, avatar:miPersona, anim:(n) => animar(miPersona, n), app:document.querySelector('.app'), vista, toast, resize,
  setEdicion(){}, isEditando:() => false,
  setModoFoto(v){
    enFoto = v; miPersona.camino = [];
    $('menuGestos').hidden = true; menuPersona?.remove(); menuPersona = null;
    if(!v){ clearTimeout(esperaPose); pose = null; miPersona.rumbo = miPersona.root.rotation.y; enviar('pose', {p:null, ry:+miPersona.rumbo.toFixed(3)}); avisarEstado(); }
  },
  alPosar(p, ry){
    miPersona.rumbo = ry;   // que el giro de la foto no se deshaga al moverse
    clearTimeout(esperaPose);
    esperaPose = setTimeout(() => { pose = esPose(p) ? p : null; enviar('pose', {p:pose, ry:+ry.toFixed(3)}); avisarEstado(); }, 500);
  },
  colorFondo:() => getComputedStyle(document.documentElement).getPropertyValue('--fondo').trim() || '#ff9ccd',
  nombreFondo:'Fondo del lugar', nombrePose:nombreAca,
  lugar:() => 'en ' + lugar.nombre,
})).catch(e => console.warn('Modo foto no disponible', e));

// ---------- Menú de una persona: perfil y silenciar ----------
let menuPersona = null;
etiquetas.addEventListener('click', e => {
  const b = e.target.closest('.nombre'); if(!b) return;
  const p = [...personas.values()].find(x => x.etq?.contains(b)); if(!p || p.propia) return;
  menuPersona?.remove();
  const sil = silenciados.has(p.usuario);
  menuPersona = document.createElement('div'); menuPersona.className = 'menu-persona';
  menuPersona.innerHTML = `<b>@${esc(p.usuario)}</b><a href="perfil.html?u=${encodeURIComponent(p.usuario)}">Ver perfil</a><button type="button" class="m-silenciar">${sil ? 'Dejar de silenciar' : 'Silenciar'}</button>${yo ? '<button type="button" class="m-bloquear">Bloquear</button><button type="button" class="m-denunciar">Denunciar</button>' : ''}`;
  const r = b.getBoundingClientRect(), rv = vista.getBoundingClientRect();
  menuPersona.style.left = Math.min(rv.width - 190, Math.max(8, r.left - rv.left)) + 'px';
  menuPersona.style.top = Math.min(rv.height - 140, r.bottom - rv.top + 6) + 'px';
  menuPersona.querySelector('.m-denunciar')?.addEventListener('click', () => {
    nube.denunciar({tipo:'espacio', objetivo:p.usuario, que:`Vas a denunciar a @${p.usuario} por lo que pasó en “${lugar.nombre}”`, mensajes:(p.dichos || []).map(d => ({...d, lugar:ID}))});
    menuPersona.remove(); menuPersona = null;
  });
  menuPersona.querySelector('.m-bloquear')?.addEventListener('click', async e => {
    const b = e.currentTarget;
    if(!b.dataset.seguro){ b.dataset.seguro = '1'; b.textContent = '¿Seguro? Bloquear'; return; }
    b.disabled = true;
    if(!(await nube.bloquear(p.usuario, true))){ b.disabled = false; toast(nube.motivo('No se pudo bloquear. Probá de nuevo.')); return; }
    for(const [k, x] of [...personas]) if(x.usuario === p.usuario) quitarPersona(k);
    contar();
    toast(`Bloqueaste a @${p.usuario}: no se van a ver más (lo deshacés desde tu cuenta)`);
    menuPersona.remove(); menuPersona = null;
  });
  menuPersona.querySelector('.m-silenciar').onclick = () => {
    if(sil) silenciados.delete(p.usuario); else silenciados.add(p.usuario);
    guardarSilencio();
    for(const x of personas.values()) if(x.usuario === p.usuario){ x.etq.classList.toggle('silenciado', !sil); if(!sil) x.etq.querySelector('.globos').replaceChildren(); }
    toast(sil ? `Volvés a ver lo que dice @${p.usuario}` : `Silenciaste a @${p.usuario}: no vas a ver sus mensajes`);
    menuPersona.remove(); menuPersona = null;
  };
  vista.append(menuPersona);
  menuPersona.querySelector('a').focus();
});
document.addEventListener('pointerdown', e => { if(menuPersona && !menuPersona.contains(e.target) && !e.target.closest('.nombre')){ menuPersona.remove(); menuPersona = null; } });

// ---------- Bucle ----------
const reloj = new THREE.Clock(), cab = new THREE.Vector3();
function etiquetar(p, ancho, alto){
  cab.copy(p.root.position); cab.y += ALTURA_ETIQUETA; cab.project(camera);
  const fuera = cab.z > 1 || Math.abs(cab.x) > 1.2 || Math.abs(cab.y) > 1.2;
  p.etq.style.visibility = fuera ? 'hidden' : '';
  if(!fuera) p.etq.style.transform = `translate(${((cab.x + 1) / 2 * ancho).toFixed(1)}px,${((1 - cab.y) / 2 * alto).toFixed(1)}px) translate(-50%,-100%)`;
}
renderer.setAnimationLoop(() => {
  const dt = Math.min(reloj.getDelta(), 0.1);
  controls.update();
  const w = renderer.domElement.clientWidth, h = renderer.domElement.clientHeight;
  for(const p of personas.values()){ if(!p.root) continue; moverPersona(p, dt); etiquetar(p, w, h); }
  renderer.render(scene, camera);
});
resize();
cargaBar.style.width = '100%';
setTimeout(() => $('carga').remove(), 150);
window.__espacio = {lugar, personas, irA, scene, yo:() => miPersona, canal:() => canal, provisoria, lim, bloqueos, enviar};
