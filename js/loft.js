// ESPEJISMO · Mi loft: escena 3D, editor de decoración, avatar y navegación.
// Estilos en css/espejismo.css (compartido) y css/loft.css (propio de esta página).

import * as THREE from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {OrbitControls} from 'three/addons/controls/OrbitControls.js';
import {EXT, rutaAvatar, GRAD, GRAD_PLANO, aToon, cargarModelo, leerAvatar, vestirAvatar, POSE_PORTADA} from './motor.js?v=8';
import {crearPelo} from './pelo.js?v=7';
import {RUTA_PLAZA, CATS_PLAZA, PAREDES_PLAZA, CARPETA_PLAZA, esDesnivel, MAX_BLOQUES, SALTO, PLAZA_INICIAL, medidor, grillaAlturas, normalizarPlaza, ponerTagPlaza, dondeVaTag, NOMBRES_DONDE, fuenteTag, NOMBRES_LADO, NOMBRES_TAM} from './bloques.js?v=4';

{
// plaza.html (body data-modo="plaza") usa este mismo editor para armar un espacio público con bloques (js/bloques.js)
const PLAZA = document.body.dataset.modo === 'plaza' ? (new URLSearchParams(location.search).get('id') || '') : null;
const EN_PLAZA = PLAZA !== null;
// ---------- Catálogo ----------
const RUTA = EN_PLAZA ? RUTA_PLAZA : 'assets/loft/';
const CATS = EN_PLAZA ? structuredClone(CATS_PLAZA) : [
  {id:'sillones', nombre:'Sillones', items:['sillon_1','sillon_2','sillon_2_individual','sillon_3','sillon_3_individual','sillon_4','sillon_5','sillon_5_individual','sillon_6','sillon_7_individual','sillon_8','sillon_8_individual']},
  {id:'camas', nombre:'Camas', items:['cama_1','cama_2','cama_3','cama_4']},
  {id:'mesas', nombre:'Mesas', items:['mesa_1','mesa_2','mesa_3','mesa_ratona_1','mesa_ratona_2']},
  {id:'bancos', nombre:'Bancos', items:['banco_1','banco_2']},
  {id:'bibliotecas', nombre:'Bibliotecas', items:['biblioteca_1']},
  {id:'lamparas', nombre:'Lámparas', items:Array.from({length:11},(_,i)=>'lampara_'+(i+1))},
];
const PAREDES_N = EN_PLAZA ? [] : [1,2,3,4,5].map(i=>'pared_N_'+i);
const PAREDES_L = EN_PLAZA ? PAREDES_PLAZA : [1,2,3,4,5].map(i=>'pared_lateral_'+i);
const CARPETA = {};
if(EN_PLAZA) Object.assign(CARPETA, CARPETA_PLAZA);
else {
  CATS.forEach(c=>c.items.forEach(n=>CARPETA[n]=c.id));
  PAREDES_N.forEach(n=>CARPETA[n]='paredes_N');
  PAREDES_L.forEach(n=>CARPETA[n]='paredes_laterales');
  CARPETA.piso='piso';
}
const CAT_DE = {}; CATS.forEach(c=>c.items.forEach(n=>CAT_DE[n]=c.id));

const COL_MUEBLE = [['Original',null],['Blanco','#f4f4f0'],['Gris','#9b9b9b'],['Negro','#1a1a1a'],['Amarillo','#ffd400'],['Naranja','#ff7a00'],['Rojo','#ff3b30'],['Rosa','#ff4fa3'],['Violeta','#7b4dff'],['Azul','#1f6bff'],['Cian','#00c2d1'],['Verde','#00b56a']];
const COL_PARED = [['Original',null],['Blanco','#f4f4f0'],['Gris claro','#d6d6d6'],['Amarillo','#ffd400'],['Rosa','#ff9ccd'],['Cian','#7fe3ee'],['Lila','#b9a6ff'],['Menta','#9be8c0'],['Negro','#1a1a1a']];
const COL_PISO = [['Original',null],['Gris claro','#d8d8d8'],['Blanco','#f4f4f0'],['Gris','#8f8f8f'],['Negro','#1a1a1a'],['Madera','#c98a4b'],['Amarillo','#ffd400']];
const COL_FONDO = [['Coral','#ff5a4e'],['Naranja','#ff6d00'],['Amarillo','#ffc700'],['Rosa','#ff4fa3'],['Violeta','#7b4dff'],['Azul','#1f6bff'],['Cian','#00c2d1'],['Verde','#00b56a'],['Gris','#bdbdbd'],['Negro','#111111']];

// sombreado toon, carga de modelos y colores del avatar: js/motor.js

const nombre = n => {
  let s = n.replace(/_/g,' ').replace('sillon','sillón').replace('lampara','lámpara').replace(' N ',' fondo ').replace('pared lateral','pared lateral');
  return s.charAt(0).toUpperCase()+s.slice(1);
};

// ---------- Estado ----------
const CLAVE = EN_PLAZA ? `espejismo-plaza-${PLAZA}-v1` : 'espejismo-monoambiente-v1', CLAVE_PORTADA = 'espejismo-portada-v1';
// loft.html?visita=mora.k: el loft de otra persona, para recorrerlo (sin editar ni guardar).
// Los de ejemplo salen de js/datos.js; los de cuentas reales, de la nube (js/nube.js).
const VISITA = EN_PLAZA ? null : new URLSearchParams(location.search).get('visita');
let anfitrion = VISITA ? (window.ESPEJISMO?.datos?.usuario(VISITA) ?? null) : null;
if(VISITA && !anfitrion){
  const nube = await Promise.race([window.ESPEJISMO?.nubeLista || null, new Promise(r => setTimeout(() => r(null), 6000))]);
  const l = await nube?.loftPublico(VISITA);
  if(l?.datos) anfitrion = {id:l.usuario, real:true, loft:{nombre:'', datos:l.datos, visitas:l.visitas}};
}
// Plaza: de ejemplo (js/datos.js; los cambios quedan en este navegador, sirve para diseñarlas) o tu espacio público
let lugarPlaza = null, plazaEjemplo = false, plazaNube = null;
if(EN_PLAZA){
  const ej = window.ESPEJISMO?.datos?.LUGARES.find(l => l.id === PLAZA && l.tipo === 'publico');
  if(ej){ lugarPlaza = ej; plazaEjemplo = true; }
  else{
    const nube = await Promise.race([window.ESPEJISMO?.nubeLista || null, new Promise(r => setTimeout(() => r(null), 6000))]);
    const l = PLAZA && await nube?.lugar(PLAZA);
    if(l && l.tipo === 'publico' && l.propio){ lugarPlaza = l; plazaNube = await nube.plaza(PLAZA); }
    else{
      document.getElementById('cargaTxt').innerHTML = !l ? 'Este espacio no existe o se cerró. <a href="ciudadela.html">Volver al mapa</a>'
        : l.tipo !== 'publico' ? `Por ahora solo los espacios públicos se arman con bloques. <a href="espacio.html?id=${encodeURIComponent(PLAZA)}">Entrar al lugar</a>`
        : `Solo quien abrió este espacio lo puede armar. <a href="espacio.html?id=${encodeURIComponent(PLAZA)}">Entrar al espacio</a>`;
      document.getElementById('carga').dataset.error = '1';   // ya dice qué pasa: que no lo pise el aviso de error
      throw new Error('plaza ajena o inexistente: ' + PLAZA);
    }
  }
}
const PRED = EN_PLAZA ? structuredClone(PLAZA_INICIAL) : {version:2, habitacion:{paredFondo:'pared_N_2', paredLateral:'pared_lateral_1', colorParedes:'#f4f4f0', colorPiso:'#d8d8d8', colorFondo:'#ff5a4e', colorMarcos:null}, objetos:[]};
let est = structuredClone(PRED);
const hist = [];
const GRID = 0.25;

// ---------- Escena ----------
const vista = document.getElementById('vista');
const renderer = new THREE.WebGLRenderer({antialias:true, alpha:true});
renderer.setPixelRatio(Math.min(devicePixelRatio,2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
vista.prepend(renderer.domElement);
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(35,1,0.5,300);
camera.position.set(27,25,31);
const controls = new OrbitControls(camera, renderer.domElement);
controls.target.set(0.5,1.5,0);
controls.enableDamping = true;
controls.minDistance = 10; controls.maxDistance = 85;
controls.minPolarAngle = 0.2; controls.maxPolarAngle = 1.38;
controls.minAzimuthAngle = -0.2; controls.maxAzimuthAngle = 1.75;
controls.screenSpacePanning = false;

// una sola luz dura: intensidad π da el color pleno en la cara iluminada; sin luz ambiente, la sombra es negra
function luces(){ const s = new THREE.DirectionalLight(0xffffff, Math.PI); s.position.set(20,24,-5); return s; }
const sol = luces();
sol.castShadow = true;
sol.shadow.mapSize.set(2048,2048);
Object.assign(sol.shadow.camera,{left:-17,right:17,top:17,bottom:-17,near:1,far:70});
sol.shadow.bias = -0.0004; sol.shadow.normalBias = 0.04;
scene.add(sol);

const mundo = new THREE.Group(); scene.add(mundo);
const habGrp = new THREE.Group(); scene.add(habGrp);

function resize(){
  const r = vista.getBoundingClientRect();
  renderer.setSize(r.width, r.height, false);
  camera.aspect = r.width/Math.max(1,r.height);
  camera.updateProjectionMatrix();
}
new ResizeObserver(resize).observe(vista);

// ---------- Carga de modelos ----------
const protos = {};
const todos = [...CATS.flatMap(c=>c.items), ...PAREDES_N, ...PAREDES_L, 'piso'];

function prepara(n, gltf){
  const root = gltf.scene;
  let primario = null; const mats = [];
  root.traverse(o=>{
    if(!o.isMesh) return;
    const g = (n==='piso' || n.startsWith('pared'))? GRAD_PLANO : GRAD;
    o.material = Array.isArray(o.material)? o.material.map(m=>aToon(m,g)) : aToon(o.material,g);
    const ms = Array.isArray(o.material)?o.material:[o.material];
    const vidrio = ms.every(m=>m.transparent || m.opacity<1);
    o.castShadow = !vidrio; o.receiveShadow = true;
    for(const m of ms){
      if(!primario && !(m.transparent||m.opacity<1)) primario = m.name;
      if(!mats.some(x=>x.nombre===m.name)) mats.push({nombre:m.name, color:'#'+m.color.getHexString(), vidrio:m.transparent||m.opacity<1});
    }
  });
  const box = new THREE.Box3().setFromObject(root);
  let f = {x0:box.min.x, x1:box.max.x, z0:box.min.z, z1:box.max.z};
  if(CAT_DE[n]==='lamparas') f = {x0:Math.max(f.x0,-0.6), x1:Math.min(f.x1,0.6), z0:Math.max(f.z0,-0.6), z1:Math.min(f.z1,0.6)};
  protos[n] = {root, box, primario, mats, f};
}

const cargaBar = document.getElementById('cargaBar'), cargaTxt = document.getElementById('cargaTxt');
let listos = 0;
// si tarda, avisamos que sigue intentando (cada modelo se reintenta solo si su descarga se cuelga)
const avisoLento = setTimeout(() => { if(listos < todos.length){ cargaTxt.dataset.lento = '1'; cargaTxt.textContent += ' · la conexión está lenta, sigo intentando'; } }, 12000);
await Promise.all(todos.map(n => cargarModelo(RUTA+CARPETA[n]+'/'+n+EXT).then(g=>prepara(n,g)).catch(e=>console.warn('No se pudo cargar',n,e)).finally(()=>{
  listos++; cargaBar.style.width = (listos/todos.length*100)+'%';
  cargaTxt.textContent = `Cargando modelos… ${listos} / ${todos.length}` + (cargaTxt.dataset.lento ? ' · la conexión está lenta, sigo intentando' : '');
})));
clearTimeout(avisoLento);
CATS.forEach(c=>c.items = c.items.filter(n=>protos[n]));

// ---------- Miniaturas ----------
const thumbs = {};
{
  const tr = new THREE.WebGLRenderer({antialias:true, alpha:true, preserveDrawingBuffer:true});
  tr.setSize(180,180);
  const ts = new THREE.Scene(); const tl = luces(); tl.position.set(14,10,2); ts.add(tl);
  const tc = new THREE.PerspectiveCamera(30,1,0.1,200);
  for(const n of Object.keys(protos)){
    const p = protos[n]; const o = p.root.clone(true);
    if(n.startsWith('pared')||n==='piso'){ tinte(o, superficie(n==='piso'?est.habitacion.colorPiso:est.habitacion.colorParedes)); o.traverse(m=>{ if(m.isMesh) [].concat(m.material).forEach(x=>x.gradientMap = GRAD); }); }
    ts.add(o);
    const s = p.box.getBoundingSphere(new THREE.Sphere());
    const dir = n.startsWith('pared_N')? new THREE.Vector3(0.25,0.15,1) : (n.startsWith('pared_l') || (EN_PLAZA && n.startsWith('pared')))? new THREE.Vector3(1,0.15,0.25) : new THREE.Vector3(1,0.8,1.3);
    tc.position.copy(s.center).addScaledVector(dir.normalize(), s.radius*(EN_PLAZA && !n.startsWith('pared') && n!=='piso' ? 3.1 : 2.25));
    tc.lookAt(s.center); tc.updateProjectionMatrix();
    tr.render(ts,tc); thumbs[n] = tr.domElement.toDataURL('image/png');
    ts.remove(o);
  }
  tr.dispose();
}

// ---------- Utilidades ----------
// Paredes y piso: "1A" lleva el color elegido y "1B" el mismo color unos tonos más oscuro, para separar planos.
// ("1" es el nombre que usaban los modelos anteriores.)
function oscuro(hex){
  const c = new THREE.Color(hex), hsl = {}; c.getHSL(hsl);
  return '#' + c.setHSL(hsl.h, hsl.s, hsl.l < 0.12 ? hsl.l + 0.06 : hsl.l * 0.78).getHexString();   // en un negro, aclara un poco para que se note
}
function superficie(hex){ return hex ? {'1':hex, '1A':hex, '1B':oscuro(hex)} : {}; }
// pinta cada material según un mapa {nombre de material: color}; los que no figuran quedan como vienen
function tinte(obj, mapa = {}){
  const cache = new Map();
  obj.traverse(o=>{
    if(!o.isMesh) return;
    const conv = m => { if(!cache.has(m)){ const c = m.clone(); if(mapa[m.name]) c.color.set(mapa[m.name]); cache.set(m,c);} return cache.get(m); };
    o.material = Array.isArray(o.material)? o.material.map(conv) : conv(o.material);
  });
}
function huella(n, rot){
  const f = protos[n].f, a = THREE.MathUtils.degToRad(rot), eje = new THREE.Vector3(0,1,0);
  const pts = [[f.x0,f.z0],[f.x1,f.z0],[f.x0,f.z1],[f.x1,f.z1]].map(([x,z])=>new THREE.Vector3(x,0,z).applyAxisAngle(eje,a));
  return {x0:Math.min(...pts.map(p=>p.x)), x1:Math.max(...pts.map(p=>p.x)), z0:Math.min(...pts.map(p=>p.z)), z1:Math.max(...pts.map(p=>p.z))};
}
let lim = {x0:-7.4,x1:8.5,z0:-12.5,z1:12.8};
function limites(){
  const bl = protos[est.habitacion.paredLateral]?.box, bn = protos[est.habitacion.paredFondo]?.box, bp = protos.piso.box;
  lim = {x0: bl? bl.max.x : bp.min.x, x1: bp.max.x, z0: bn? bn.max.z : bp.min.z, z1: bp.max.z};
  ajustarSombra();
}
// La sombra se calcula en una textura de 2048 × 2048 que cubre lo que "ve" la luz. Cuanto más justa al loft
// (paredes y piso incluidos, hasta ALTO_SOMBRA de altura), más nítidas salen las sombras.
const ALTO_SOMBRA = 9;
// El avatar proyecta su sombra en el piso, pero no recibe sombras (ni las propias ni las de los muebles):
// su volumen lo dan las bandas toon, igual que en el editor, y así no le aparecen manchas dentadas.
const RECIBE_SOMBRA_AVATAR = false;
function ajustarSombra(){
  const bp = protos.piso?.box; if(!bp) return;
  // la cámara de la sombra se para en la luz mirando a su objetivo (igual que la ubica three.js en cada cuadro)
  const c = sol.shadow.camera;
  sol.updateMatrixWorld(); c.position.setFromMatrixPosition(sol.matrixWorld); c.lookAt(sol.target.position); c.updateMatrixWorld();
  const ver = c.matrixWorldInverse;
  const caja = new THREE.Box3(), x0 = Math.min(lim.x0, bp.min.x) - 0.5, x1 = Math.max(lim.x1, bp.max.x) + 0.5, z0 = Math.min(lim.z0, bp.min.z) - 0.5, z1 = Math.max(lim.z1, bp.max.z) + 0.5;
  for(const x of [x0,x1]) for(const y of [bp.min.y - 0.5, ALTO_SOMBRA]) for(const z of [z0,z1]) caja.expandByPoint(new THREE.Vector3(x,y,z).applyMatrix4(ver));
  Object.assign(c, {left:caja.min.x, right:caja.max.x, bottom:caja.min.y, top:caja.max.y, near:Math.max(0.1, -caja.max.z - 1), far:-caja.min.z + 1});
  c.updateProjectionMatrix();
}
const EPS = 0.01;
const rectDe = (n, rot, x, z) => { const h = huella(n,rot); return {x0:x+h.x0, x1:x+h.x1, z0:z+h.z0, z1:z+h.z1}; };
const choca = (a, b) => a.x0<b.x1-EPS && a.x1>b.x0+EPS && a.z0<b.z1-EPS && a.z1>b.z0+EPS;
// En la plaza los desniveles se pisan: un bloque puede ir arriba de uno si queda entero sobre una parte plana.
// Un desnivel no se encima con nada (salvo lo que lleva arriba, que se mueve con él: "pasajeros").
function valido(n, rot, x, z, ignorar, pasajeros){
  const a = rectDe(n, rot, x, z);
  if(a.x0<lim.x0-EPS||a.x1>lim.x1+EPS||a.z0<lim.z0-EPS||a.z1>lim.z1+EPS) return false;
  const des = EN_PLAZA && esDesnivel(n);
  let arriba = false;
  for(const o of est.objetos){
    if(o.id===ignorar || pasajeros?.has(o.id)) continue;
    if(!choca(a, rectDe(o.item,o.rot,o.x,o.z))) continue;
    if(!EN_PLAZA || des || !esDesnivel(o.item)) return false;
    arriba = true;
  }
  return !arriba || apoyo(n, rot, x, z, ignorar) != null;
}
// ---------- Alturas (desniveles de la plaza) ----------
const medir = medidor(THREE);
const desniveles3d = (sin) => EN_PLAZA ? est.objetos.filter(o=>esDesnivel(o.item) && o.id!==sin && o.id!==carry?.desde).map(o=>inst.get(o.id)).filter(Boolean) : [];
// a qué altura queda apoyado un bloque en (x, z): la del suelo debajo si es pareja, o null si quedaría en el aire o cruzando un borde
function apoyo(n, rot, x, z, sin){
  if(!EN_PLAZA || esDesnivel(n)) return 0;
  const a = rectDe(n, rot, x, z);
  const bajo = desniveles3d(sin).filter(g => { const r = est.objetos.find(o=>o.id===g.userData.id); return r && choca(a, rectDe(r.item,r.rot,r.x,r.z)); });
  if(!bajo.length) return 0;
  bajo.forEach(g=>g.updateMatrixWorld(true));
  const m = 0.06, nx = Math.max(1, Math.ceil((a.x1-a.x0-2*m)/0.25)), nz = Math.max(1, Math.ceil((a.z1-a.z0-2*m)/0.25));
  let y0 = null;
  for(let i=0;i<=nx;i++) for(let k=0;k<=nz;k++){
    const y = medir(bajo, a.x0+m+(a.x1-a.x0-2*m)*i/nx, a.z0+m+(a.z1-a.z0-2*m)*k/nz);
    if(y0===null) y0 = y; else if(Math.abs(y-y0)>0.01) return null;
  }
  return y0;
}
let tarimaDelTag = null;
function asentar(){   // cada bloque a la altura de lo que tiene debajo
  if(!EN_PLAZA) return;
  // si cambió cuál es la primera tarima (o se puso o sacó la única), el tag cambia de lugar
  const t = est.habitacion.paredLateral ? null : est.objetos.find(o => esDesnivel(o.item))?.id ?? null;
  if(t !== tarimaDelTag){ tarimaDelTag = t; ponerTag(); }
  for(const r of est.objetos){ if(esDesnivel(r.item)) continue; const g = inst.get(r.id); if(g) g.position.y = apoyo(r.item,r.rot,r.x,r.z) ?? 0; }
}
// lo que está arriba de un desnivel (su centro cae adentro), con su posición relativa al desnivel
function pasajerosDe(r){
  if(!EN_PLAZA || !esDesnivel(r.item)) return [];
  const a = rectDe(r.item,r.rot,r.x,r.z), eje = new THREE.Vector3(0,1,0), giro = -THREE.MathUtils.degToRad(r.rot);
  return est.objetos.filter(o => { if(o.id===r.id || esDesnivel(o.item)) return false; const b = rectDe(o.item,o.rot,o.x,o.z), cx = (b.x0+b.x1)/2, cz = (b.z0+b.z1)/2; return cx>a.x0 && cx<a.x1 && cz>a.z0 && cz<a.z1; })
    .map(o => { const v = new THREE.Vector3(o.x-r.x, 0, o.z-r.z).applyAxisAngle(eje, giro); return {o, lx:v.x, lz:v.z, lrot:((o.rot-r.rot)%360+360)%360, y:inst.get(o.id)?.position.y ?? 0}; });
}
function llevarPasajeros(pas, x, z, rot){
  const eje = new THREE.Vector3(0,1,0), r3 = v => Math.round(v*1000)/1000;
  for(const p of pas){
    const v = new THREE.Vector3(p.lx, 0, p.lz).applyAxisAngle(eje, THREE.MathUtils.degToRad(rot));
    Object.assign(p.o, {x:r3(x+v.x), z:r3(z+v.z), rot:(p.lrot+rot)%360});
    const g = inst.get(p.o.id); if(g){ g.position.x = p.o.x; g.position.z = p.o.z; g.rotation.y = THREE.MathUtils.degToRad(p.o.rot); g.visible = true; }
  }
}
function encajar(n, rot, px, pz){
  const h = huella(n,rot), w = h.x1-h.x0, d = h.z1-h.z0;
  let mx = lim.x0 + Math.round((px-w/2-lim.x0)/GRID)*GRID;
  let mz = lim.z0 + Math.round((pz-d/2-lim.z0)/GRID)*GRID;
  mx = Math.min(Math.max(mx,lim.x0), lim.x1-w); mz = Math.min(Math.max(mz,lim.z0), lim.z1-d);
  const r = v => Math.round(v*1000)/1000;
  return {x:r(mx-h.x0), z:r(mz-h.z0)};
}
const uid = () => 'o'+Math.random().toString(36).slice(2,8);

// ---------- Habitación ----------
// plaza: el tag de la crew, en la pared, arriba de la primera tarima o en el piso (llega un momento después;
// si mientras tanto cambió algo, se descarta). En la tarima va adentro de ella, así se mueve con ella.
let vezTag = 0;
function ponerTag(){
  if(!EN_PLAZA) return;
  const vez = ++vezTag, viejos = [];
  scene.traverse(o => { if(o.name === 'tag') viejos.push(o); });
  viejos.forEach(o => { o.parent.remove(o); o.geometry.dispose(); o.material.dispose(); });
  const h = est.habitacion, pared = habGrp.children.find(o => o.userData.parte === h.paredLateral && h.paredLateral);
  const piso = habGrp.children.find(o => o.userData.parte === 'piso'), t = est.objetos.find(o => esDesnivel(o.item));
  const tarima = t && inst.get(t.id)?.children[0];
  if(!piso) return;
  ponerTagPlaza(THREE, {pared, tarima, piso, lim, padre:habGrp}, h, fuenteTag(lugarPlaza, window.ESPEJISMO.datos.ICONOS), PLAZA)
    .then(r => { if(r && vez === vezTag) r.padre.add(r.malla); });
}
function armarHab(){
  habGrp.clear();
  const h = est.habitacion;
  const pared = Object.assign(superficie(h.colorParedes), {'2':h.colorMarcos});   // 2: marcos y detalles
  for(const [n,mapa] of [['piso',superficie(h.colorPiso)],[h.paredFondo,pared],[h.paredLateral,pared]]){
    if(!protos[n]) continue;
    const o = protos[n].root.clone(true); tinte(o,mapa);
    if(n!=='piso') o.traverse(m=>{ if(m.isMesh) m.castShadow = false; });  // las paredes reciben sombra pero no la proyectan
    habGrp.add(o); o.userData.parte = n;
  }
  scene.background = new THREE.Color(h.colorFondo); document.documentElement.style.setProperty('--fondo', h.colorFondo);
  limites(); ponerTag();
}

// ---------- Objetos ----------
const inst = new Map();
function construir(rec){
  const o = protos[rec.item].root.clone(true);
  tinte(o, rec.colores);
  const g = new THREE.Group(); g.add(o); g.userData.id = rec.id;
  g.position.set(rec.x,0,rec.z); g.rotation.y = THREE.MathUtils.degToRad(rec.rot);
  mundo.add(g); inst.set(rec.id,g);
}
function reconstruir(){
  mundo.clear(); inst.clear();
  est.objetos = est.objetos.filter(r=>protos[r.item]);
  est.objetos.forEach(construir);
  armarHab(); asentar();
}

// marcador de huella
const marcaMat = new THREE.MeshBasicMaterial({color:0x111111, transparent:true, opacity:0.28, depthWrite:false});
const marca = new THREE.Mesh(new THREE.PlaneGeometry(1,1).rotateX(-Math.PI/2), marcaMat);
marca.position.y = 0.02; marca.visible = false; marca.renderOrder = 2; scene.add(marca);
function ponerMarca(n, rot, x, z, color, y = 0){
  const h = huella(n,rot);
  marca.scale.set(h.x1-h.x0,1,h.z1-h.z0);
  marca.position.set(x+(h.x0+h.x1)/2, y+0.02, z+(h.z0+h.z1)/2);
  marcaMat.color.set(color); marca.visible = true;
}
const grilla = new THREE.Group(); grilla.visible = false; scene.add(grilla);
function armarGrilla(){
  grilla.clear();
  const pts = [];
  for(let x=lim.x0; x<=lim.x1+EPS; x+=1){ pts.push(x,0.015,lim.z0, x,0.015,lim.z1); }
  for(let z=lim.z0; z<=lim.z1+EPS; z+=1){ pts.push(lim.x0,0.015,z, lim.x1,0.015,z); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pts,3));
  grilla.add(new THREE.LineSegments(g, new THREE.LineBasicMaterial({color:0xffffff, transparent:true, opacity:0.35})));
}

// fantasma
const fantMat = new THREE.MeshBasicMaterial({color:0x1f9d63, transparent:true, opacity:0.55, depthWrite:false});
let carry = null; // {item, rot, color, desde, x, z, ok}
const fantasma = new THREE.Group(); scene.add(fantasma);
function iniciarCarry(item, opts={}){
  cancelarCarry(false);
  carry = {item, rot:opts.rot??0, colores:Object.assign({}, opts.colores||{}), desde:opts.desde??null, x:0, z:0, ok:false, orig:opts.orig??null};
  const o = protos[item].root.clone(true);
  o.traverse(m=>{ if(m.isMesh){ m.material = fantMat; m.castShadow = false; }});
  fantasma.clear(); fantasma.add(o); fantasma.visible = true;
  if(carry.desde) inst.get(carry.desde).visible = false;
  // un desnivel se lleva lo que tiene arriba
  const pas = carry.desde ? pasajerosDe(est.objetos.find(r=>r.id===carry.desde)) : [];
  carry.pasajeros = pas.length ? pas : null; carry.idsPas = new Set(pas.map(p=>p.o.id));
  for(const p of pas){
    const c = protos[p.o.item].root.clone(true); c.traverse(m=>{ if(m.isMesh){ m.material = fantMat; m.castShadow = false; }});
    c.position.set(p.lx, p.y, p.lz); c.rotation.y = THREE.MathUtils.degToRad(p.lrot); fantasma.add(c);
    inst.get(p.o.id).visible = false;
  }
  grilla.visible = true;
  const c = opts.orig ?? {x:(lim.x0+lim.x1)/2, z:(lim.z0+lim.z1)/2};
  moverCarry(c.x, c.z, !!opts.orig);
  ayuda(carry.desde? 'Soltá para dejarlo · R rota · Esc cancela' : 'Tocá el piso para colocarlo · R rota · Esc cancela');
}
function moverCarry(px, pz, exacto){
  if(!carry) return;
  const p = exacto? {x:px, z:pz} : encajar(carry.item, carry.rot, px, pz);
  carry.x = p.x; carry.z = p.z;
  carry.ok = valido(carry.item, carry.rot, p.x, p.z, carry.desde, carry.idsPas);
  const y = carry.ok ? apoyo(carry.item, carry.rot, p.x, p.z, carry.desde) ?? 0 : 0;
  fantasma.position.set(p.x,y,p.z); fantasma.rotation.y = THREE.MathUtils.degToRad(carry.rot);
  fantMat.color.set(carry.ok?0x1f9d63:0xd9412b);
  ponerMarca(carry.item, carry.rot, p.x, p.z, carry.ok?0x1f9d63:0xd9412b, y);
}
function cancelarCarry(avisar=true){
  if(!carry) return;
  if(carry.desde){ const g = inst.get(carry.desde); if(g) g.visible = true; }
  for(const p of carry.pasajeros || []){ const g = inst.get(p.o.id); if(g) g.visible = true; }
  carry = null; fantasma.clear(); fantasma.visible = false; grilla.visible = false; marca.visible = false;
  marcarCatalogo(); ayuda(); if(avisar) refrescarSel();
}
function soltar(){
  if(!carry) return;
  if(!carry.ok){ toast(carry.desde? 'No entra ahí: vuelve a su lugar' : 'No entra ahí'); if(carry.desde){ const id = carry.desde; cancelarCarry(); seleccionar(id);} return; }
  guardarHist();
  let id;
  if(carry.desde){
    const r = est.objetos.find(o=>o.id===carry.desde);
    Object.assign(r,{x:carry.x, z:carry.z, rot:carry.rot}); id = r.id;
    const g = inst.get(id); g.position.set(r.x,0,r.z); g.rotation.y = THREE.MathUtils.degToRad(r.rot);
    if(carry.pasajeros){ llevarPasajeros(carry.pasajeros, r.x, r.z, r.rot); carry.pasajeros = null; }
  } else {
    if(EN_PLAZA && est.objetos.length >= MAX_BLOQUES){ toast(`Una plaza lleva hasta ${MAX_BLOQUES} bloques`); cancelarCarry(); return; }
    const r = {id:uid(), item:carry.item, x:carry.x, z:carry.z, rot:carry.rot, colores:carry.colores};
    est.objetos.push(r); construir(r); id = r.id;
  }
  cancelarCarry(false); asentar(); persistir(); seleccionar(id);
}

// ---------- Selección ----------
let selId = null;
const selBox = document.getElementById('sel');
let selParte = null;   // material del mueble seleccionado que pinta la franja de colores
function seleccionar(id){
  if(id !== selId){ const r = est.objetos.find(o=>o.id===id); selParte = r ? protos[r.item].primario : null; }
  selId = id; refrescarSel();
}
function refrescarSel(){
  const r = est.objetos.find(o=>o.id===selId);
  if(!r || carry){ selBox.classList.remove('on'); if(!carry) marca.visible = false; if(!r) selId = null; return; }
  selBox.classList.add('on');
  document.getElementById('selNombre').textContent = nombre(r.item);
  const mats = protos[r.item].mats, partes = document.getElementById('selPartes');
  if(!mats.some(m=>m.nombre===selParte)) selParte = protos[r.item].primario;
  let k = 0;
  partes.hidden = mats.length < 2;
  partes.innerHTML = mats.map(m => `<button data-m="${m.nombre}" aria-pressed="${m.nombre===selParte}" title="Pintar esta parte"><i style="background:${r.colores[m.nombre] ?? m.color}"></i>${m.vidrio ? 'Vidrio' : 'Parte ' + (++k)}</button>`).join('');
  document.getElementById('selColores').innerHTML = swatches(COL_MUEBLE, r.colores[selParte]);
  ponerMarca(r.item, r.rot, r.x, r.z, 0x111111, inst.get(r.id)?.position.y ?? 0);
}
function swatches(lista, actual){
  return lista.map(([n,c])=>`<button aria-label="${n}" title="${n}" data-c="${c??''}" class="${c?'':'orig'}" style="${c?'background:'+c:''}" aria-pressed="${(c??null)===(actual??null)}"></button>`).join('');
}
document.getElementById('selColores').addEventListener('click', e=>{
  const b = e.target.closest('button'); if(!b) return;
  const r = est.objetos.find(o=>o.id===selId); if(!r) return;
  guardarHist(); const c = b.dataset.c || null; r.colores = Object.assign({}, r.colores); if(c) r.colores[selParte] = c; else delete r.colores[selParte];
  mundo.remove(inst.get(r.id)); construir(r); persistir(); refrescarSel();
});
document.getElementById('selPartes').addEventListener('click', e=>{
  const b = e.target.closest('button'); if(!b) return; selParte = b.dataset.m; refrescarSel();
});
function rotarSel(){
  if(carry){
    const h0 = huella(carry.item,carry.rot), cx = carry.x+(h0.x0+h0.x1)/2, cz = carry.z+(h0.z0+h0.z1)/2;
    carry.rot = (carry.rot+90)%360; moverCarry(cx, cz); return;
  }
  const r = est.objetos.find(o=>o.id===selId); if(!r) return;
  const nr = (r.rot+90)%360, pas = pasajerosDe(r), ids = new Set(pas.map(p=>p.o.id));
  // probar en el lugar y, si no entra, re-encajar cerca
  let p = {x:r.x, z:r.z};
  if(!valido(r.item,nr,p.x,p.z,r.id,ids)){
    const h0 = huella(r.item,r.rot);
    p = encajar(r.item, nr, r.x+(h0.x0+h0.x1)/2, r.z+(h0.z0+h0.z1)/2);
    if(!valido(r.item,nr,p.x,p.z,r.id,ids)){ toast('No hay lugar para rotarlo acá'); return; }
  }
  guardarHist(); Object.assign(r,{rot:nr, x:p.x, z:p.z});
  const g = inst.get(r.id); g.position.set(r.x,0,r.z); g.rotation.y = THREE.MathUtils.degToRad(nr);
  llevarPasajeros(pas, r.x, r.z, nr);
  asentar(); persistir(); refrescarSel();
}
function borrarSel(){
  const i = est.objetos.findIndex(o=>o.id===selId); if(i<0) return;
  const pas = pasajerosDe(est.objetos[i]).length;
  guardarHist(); mundo.remove(inst.get(selId)); inst.delete(selId); est.objetos.splice(i,1);
  selId = null; asentar(); persistir(); refrescarSel();
  if(pas) toast(`${pas === 1 ? 'Lo que estaba arriba quedó' : 'Los bloques de arriba quedaron'} en el piso · Ctrl+Z para deshacer`);
}
document.getElementById('bRotar').onclick = rotarSel;
document.getElementById('bBorrar').onclick = borrarSel;
document.getElementById('bDuplicar').onclick = ()=>{
  const r = est.objetos.find(o=>o.id===selId); if(!r) return;
  if(EN_PLAZA && est.objetos.length >= MAX_BLOQUES){ toast(`Una plaza lleva hasta ${MAX_BLOQUES} bloques`); return; }
  selBox.classList.remove('on'); iniciarCarry(r.item,{rot:r.rot, colores:r.colores});
};

// ---------- Puntero ----------
const ray = new THREE.Raycaster(), ndc = new THREE.Vector2(), piso = new THREE.Plane(new THREE.Vector3(0,1,0),0), tmp = new THREE.Vector3();
function aNdc(e){ const r = renderer.domElement.getBoundingClientRect(); ndc.set((e.clientX-r.left)/r.width*2-1, -(e.clientY-r.top)/r.height*2+1); ray.setFromCamera(ndc,camera); }
function puntoPiso(e){
  aNdc(e);
  if(EN_PLAZA && !editando){ const ds = desniveles3d(), hit = ds.length && ray.intersectObjects(ds, true)[0]; if(hit) return hit.point.clone(); }   // caminar arriba de un desnivel
  return ray.ray.intersectPlane(piso,tmp)? tmp.clone() : null;
}
function objetoBajo(e){
  aNdc(e);
  const hit = ray.intersectObjects([...inst.values()].filter(g=>g.visible), true)[0];
  if(!hit) return null;
  let o = hit.object; while(o && !o.userData.id) o = o.parent;
  return o?.userData.id ?? null;
}
let down = null;
vista.addEventListener('pointerdown', e=>{
  if(e.target!==renderer.domElement || e.button>0) return;
  down = {x:e.clientX, y:e.clientY, id:null, movio:false};
  if(!editando) return;
  if(!carry){ const id = objetoBajo(e); if(id){ down.id = id; seleccionar(id); controls.enabled = false; } }
}, true);
vista.addEventListener('pointermove', e=>{
  if(down && Math.hypot(e.clientX-down.x, e.clientY-down.y)>6) down.movio = true;
  if(down?.id && down.movio && !carry){
    const r = est.objetos.find(o=>o.id===down.id);
    selBox.classList.remove('on');
    iniciarCarry(r.item,{rot:r.rot, colores:r.colores, desde:r.id, orig:{x:r.x,z:r.z}});
    down.agarre = puntoPiso(e); down.base = {x:r.x, z:r.z};
  }
  if(carry){
    const p = puntoPiso(e); if(!p) return;
    if(carry.desde && down?.agarre){
      const h = huella(carry.item,carry.rot);
      moverCarry(down.base.x + (p.x-down.agarre.x) + (h.x0+h.x1)/2, down.base.z + (p.z-down.agarre.z) + (h.z0+h.z1)/2);
    } else if(!carry.desde) moverCarry(p.x,p.z);
  }
});
vista.addEventListener('pointerup', e=>{
  const d = down; down = null; controls.enabled = true;
  if(modoFoto) return;
  if(!editando){ if(d && !d.movio && e.target===renderer.domElement){ const p = puntoPiso(e); if(p) irA(p.x,p.z); } return; }
  if(!d || e.target!==renderer.domElement) { if(carry?.desde) soltar(); return; }
  if(carry){
    if(carry.desde){ soltar(); return; }
    if(!d.movio){ const p = puntoPiso(e); if(p) moverCarry(p.x,p.z); soltar(); }
    return;
  }
  if(!d.id && !d.movio){ selId = null; refrescarSel(); }
});
addEventListener('keydown', e=>{
  if(document.getElementById('dlg').open || modoFoto) return;
  if(e.key==='e'||e.key==='E'){ setEdicion(!editando); return; }
  if(!editando) return;
  if(e.key==='Escape'){ if(carry) cancelarCarry(); else { selId=null; refrescarSel(); } }
  else if(e.key==='r'||e.key==='R') rotarSel();
  else if((e.key==='Delete'||e.key==='Backspace') && selId && !carry){ e.preventDefault(); borrarSel(); }
  else if((e.ctrlKey||e.metaKey) && e.key.toLowerCase()==='z'){ e.preventDefault(); deshacer(); }
});

// ---------- Panel ----------
const tabs = document.getElementById('tabs'), lista = document.getElementById('lista');
let tab = EN_PLAZA ? CATS[0].id : 'sillones';
const TABS = [...CATS.filter(c=>c.items.length).map(c=>[c.id,c.nombre]), ['hab', EN_PLAZA ? 'Plaza' : 'Habitación']];
function pintarTabs(){ tabs.innerHTML = TABS.map(([id,n])=>`<button data-t="${id}" aria-pressed="${id===tab}">${n}</button>`).join(''); }
// muebles especiales (supabase/12_clicks.sql): llevan su precio hasta que los desbloqueás
const NUBE = () => window.ESPEJISMO?.nube;
const bloqueado = (n) => !!NUBE()?.precio(n) && !NUBE().tengo(n);
const tarjeta = (n, sel, extra='') => `<button class="item${bloqueado(n) ? ' especial' : ''}" data-n="${n}" ${extra} aria-pressed="${sel}"><img alt="" src="${thumbs[n]||''}"><small>${nombre(n)}</small>${bloqueado(n) ? `<span class="precio" aria-label="Especial: ${NUBE().precio(n)} clicks">${NUBE().precio(n).toLocaleString('es-AR')}</span>` : ''}</button>`;
function pintarLista(){
  if(tab==='hab' && EN_PLAZA){
    const h = est.habitacion;
    lista.innerHTML = `<h3>Pared</h3><div class="grid" data-k="paredLateral"><button class="item sin-pared" data-n="" aria-pressed="${!h.paredLateral}"><span aria-hidden="true">∅</span><small>Sin pared</small></button>${PAREDES_L.filter(n=>protos[n]).map(n=>tarjeta(n,n===h.paredLateral)).join('')}</div>
      <h3>Color de paredes</h3><div class="sw" data-k="colorParedes">${swatches(COL_PARED,h.colorParedes)}</div>
      <h3>Color de marcos</h3><div class="sw" data-k="colorMarcos">${swatches(COL_MUEBLE,h.colorMarcos)}</div>
      <h3>Color del piso</h3><div class="sw" data-k="colorPiso">${swatches(COL_PISO,h.colorPiso)}</div>
      <h3>Color del fondo</h3><div class="sw" data-k="colorFondo">${swatches(COL_FONDO,h.colorFondo)}</div>
      <h3>Tag de la crew</h3>${(() => {
        const tarima = est.objetos.some(o=>esDesnivel(o.item)), donde = dondeVaTag({tagLado:'centro'}, !!h.paredLateral, tarima);
        const lados = donde === 'tarima' ? [['centro','Pintado']] : Object.entries(NOMBRES_LADO);
        return `<div class="opciones" data-k="tagLado"><button data-n="" aria-pressed="${!h.tagLado}">Sin tag</button>${lados.map(([k,t])=>`<button data-n="${k}" aria-pressed="${donde === 'tarima' ? !!h.tagLado : h.tagLado===k}">${t}</button>`).join('')}</div>
      ${h.tagLado ? `<div class="opciones" data-k="tagTam">${Object.entries(NOMBRES_TAM).map(([k,t])=>`<button data-n="${k}" aria-pressed="${h.tagTam===k}">${t}</button>`).join('')}</div>
      <div class="sw" data-k="tagColor">${swatches(COL_MUEBLE.filter(c=>c[1]),h.tagColor)}</div>` : ''}
      <p class="nota-tag">Va ${NOMBRES_DONDE[donde]}${donde === 'pared' ? '' : donde === 'tarima' ? ' (si hay pared, va en la pared)' : ' (si ponés una pared o una tarima, va ahí)'}. Es el tag del espacio, el que elegiste en el mapa; para cambiar el dibujo: mapa → tu espacio → <i>Cambiar el tag</i>.</p>`;
      })()}`;
  } else if(tab==='hab'){
    const h = est.habitacion;
    lista.innerHTML = `<h3>Pared del fondo</h3><div class="grid" data-k="paredFondo">${PAREDES_N.filter(n=>protos[n]).map(n=>tarjeta(n,n===h.paredFondo)).join('')}</div>
      <h3>Pared lateral</h3><div class="grid" data-k="paredLateral">${PAREDES_L.filter(n=>protos[n]).map(n=>tarjeta(n,n===h.paredLateral)).join('')}</div>
      <h3>Color de paredes</h3><div class="sw" data-k="colorParedes">${swatches(COL_PARED,h.colorParedes)}</div>
      <h3>Color de marcos</h3><div class="sw" data-k="colorMarcos">${swatches(COL_MUEBLE,h.colorMarcos)}</div>
      <h3>Color del piso</h3><div class="sw" data-k="colorPiso">${swatches(COL_PISO,h.colorPiso)}</div>
      <h3>Color del fondo</h3><div class="sw" data-k="colorFondo">${swatches(COL_FONDO,h.colorFondo)}</div>`;
  } else {
    const c = CATS.find(c=>c.id===tab);
    lista.innerHTML = `<div class="grid">${c.items.map(n=>tarjeta(n, carry && !carry.desde && carry.item===n)).join('')}</div>`;
  }
}
function marcarCatalogo(){ if(tab!=='hab') pintarLista(); }
tabs.addEventListener('click', e=>{ const b = e.target.closest('button'); if(!b) return; tab = b.dataset.t; pintarTabs(); pintarLista(); });
addEventListener('espejismo-clicks', () => { if(tab !== 'hab') pintarLista(); });   // llegó el catálogo o compraste algo
lista.addEventListener('click', e=>{
  const b = e.target.closest('button'); if(!b) return;
  const k = b.closest('[data-k]')?.dataset.k;
  if(k){
    const v = b.dataset.n === '' ? null : b.dataset.n ?? (b.dataset.c || null);
    if(est.habitacion[k]===v) return;
    guardarHist(); est.habitacion[k] = v; armarHab(); armarGrilla(); persistir(); pintarLista();
    if(k.startsWith('pared')){ const malos = est.objetos.filter(o=>!valido(o.item,o.rot,o.x,o.z,o.id)).length; if(malos) toast(`${malos} ${EN_PLAZA ? 'bloque(s)' : 'mueble(s)'} quedan pisando la pared nueva`); }
    return;
  }
  selId = null; refrescarSel();
  if(bloqueado(b.dataset.n)){   // especial: primero se desbloquea (con tu cuenta)
    NUBE().comprar(b.dataset.n).then(ok => { if(ok){ iniciarCarry(b.dataset.n); pintarLista(); } });
    return;
  }
  iniciarCarry(b.dataset.n); pintarLista();
});

// ---------- Música del loft (js/musica.js) ----------
// Un botón con una nota, al lado de la cámara: abre un panel con el reproductor y, en tu loft, el enlace para cambiarla.
// De visita, el botón aparece solo si el loft tiene música.
const bMusica = document.getElementById('bMusica'), musicaPop = document.getElementById('musicaPop'), musicaForm = document.getElementById('musicaForm');
let musica = null, musicaUrl = null;
function abrirMusica(si = musicaPop.hidden){
  musicaPop.hidden = !si; bMusica.setAttribute('aria-expanded', si);
  if(si && !anfitrion && !est.habitacion.musica) document.getElementById('inMusica')?.focus();
}
function pintarFormMusica(){
  bMusica.hidden = !!anfitrion && !est.habitacion.musica;
  document.getElementById('musicaTit').textContent = anfitrion ? `Música de ${anfitrion.id}` : 'Música de tu loft';
  musicaForm.innerHTML = anfitrion ? '' : `<form class="campo-musica" id="formMusica">
    <input id="inMusica" type="url" inputmode="url" autocomplete="off" placeholder="Pegá un enlace de SoundCloud" aria-label="Enlace de SoundCloud" value="${esc(est.habitacion.musica ?? '')}">
    <button class="primario">${est.habitacion.musica ? 'Cambiar' : 'Poner música'}</button>${est.habitacion.musica ? '<button type="button" id="bQuitarMusica">Quitar</button>' : ''}
    <p class="nota">Un tema o una lista de un artista en SoundCloud (Compartir → Copiar enlace). Suena cuando entrás y cuando te visitan.</p></form>`;
}
bMusica.addEventListener('click', () => abrirMusica());
document.getElementById('bMusicaCerrar').addEventListener('click', () => { abrirMusica(false); bMusica.focus(); });
musicaPop.addEventListener('keydown', e => { if(e.key === 'Escape'){ e.stopPropagation(); abrirMusica(false); bMusica.focus(); } });
musicaForm.addEventListener('submit', e => {
  e.preventDefault();
  const url = window.ESPEJISMO?.musica?.validar(document.getElementById('inMusica').value);
  if(!url){ toast(window.ESPEJISMO?.musica?.AYUDA ?? 'Ese enlace no sirve'); return; }
  if(url === est.habitacion.musica) return;
  guardarHist(); est.habitacion.musica = url; persistir(); ponerMusica(); toast('¡Listo! Tocá ▶ para escucharla');
});
musicaForm.addEventListener('click', e => {
  if(e.target.id !== 'bQuitarMusica') return;
  guardarHist(); est.habitacion.musica = null; persistir(); ponerMusica(); toast('Sacaste la música del loft');
});
const esc = (t) => String(t).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function ponerMusica(){
  const url = est.habitacion.musica ?? null;
  pintarFormMusica();
  if(url === musicaUrl) return;
  musica?.destruir(); musica = null; musicaUrl = url; bMusica.classList.remove('sonando');
  if(url && window.ESPEJISMO?.musica) musica = window.ESPEJISMO.musica.reproductor(document.getElementById('musicaLoft'), {url, donde: anfitrion ? `el loft de ${anfitrion.id}` : 'tu loft',
    alCambiar: (e) => bMusica.classList.toggle('sonando', e === 'sonando')});
}

// ---------- Historial / guardado ----------
const bDeshacer = document.getElementById('bDeshacer');
function guardarHist(){ hist.push(JSON.stringify(est)); if(hist.length>60) hist.shift(); bDeshacer.disabled = false; }
function deshacer(){
  if(!hist.length) return;
  cancelarCarry(false); est = JSON.parse(hist.pop()); bDeshacer.disabled = !hist.length;
  reconstruir(); armarGrilla(); persistir(); selId = null; refrescarSel(); pintarLista(); ponerMusica();
}
bDeshacer.onclick = deshacer;
const estado = document.getElementById('estado');
function persistir({inicio = false} = {}){
  if(anfitrion) return;   // de visita no se guarda nada
  if(EN_PLAZA){
    const n = `${est.objetos.length} bloque(s)`;
    try{ localStorage.setItem(CLAVE, JSON.stringify(est)); }catch{}
    if(plazaEjemplo){ estado.textContent = `${n} · plaza de ejemplo: se guarda solo en este navegador`; return; }
    if(inicio){ estado.textContent = `${n} · guardado en tu cuenta`; return; }
    estado.textContent = `${n} · guardando en tu cuenta…`;
    window.ESPEJISMO.nube.guardarPlaza(PLAZA, est).then(ok => { estado.textContent = `${n} · ${ok ? 'guardado en tu cuenta' : window.ESPEJISMO.nube.motivo('no se pudo guardar en tu cuenta (quedó en este navegador)')}`; });
    return;
  }
  try{ localStorage.setItem(CLAVE, JSON.stringify(est)); estado.textContent = `${est.objetos.length} objeto(s) · guardado en este navegador`; }
  catch{ estado.textContent = `${est.objetos.length} objeto(s) · sin guardado local`; return; }
  // con la cuenta abierta también va a la nube (unos segundos después del último cambio); al abrir la página no, que manda la cuenta
  const nube = window.ESPEJISMO?.nube;
  if(!inicio && nube?.sesion){
    estado.textContent = `${est.objetos.length} objeto(s) · guardando en tu cuenta…`;
    nube.subirLoft().then(ok => { estado.textContent = `${est.objetos.length} objeto(s) · ${ok ? 'guardado en tu cuenta' : nube.motivo('guardado solo en este navegador (sin conexión con tu cuenta)')}`; });
  }
}
const HEX = /^#[0-9a-f]{6}$/i;
function coloresDe(o){
  const out = {};
  if(o.colores && typeof o.colores === 'object') for(const [k,v] of Object.entries(o.colores)) if(typeof v==='string' && HEX.test(v) && protos[o.item].mats.some(m=>m.nombre===k)) out[k] = v;
  if(typeof o.color==='string' && HEX.test(o.color) && !out[protos[o.item].primario]) out[protos[o.item].primario] = o.color;   // formato viejo: un solo color
  return out;
}
function cargar(obj){
  if(!obj || typeof obj!=='object' || !Array.isArray(obj.objetos)) throw new Error('formato');
  if(EN_PLAZA){
    const n = normalizarPlaza(obj); if(!n) throw new Error('formato');
    n.objetos = n.objetos.filter(o=>protos[o.item]).map(o=>({...o, colores:coloresDe(o)}));
    return n;
  }
  const h = Object.assign({}, PRED.habitacion, obj.habitacion||{});
  const objetos = obj.objetos.filter(o=>o && protos[o.item] && CAT_DE[o.item]).map(o=>({id:String(o.id||uid()), item:o.item, x:+o.x||0, z:+o.z||0, rot:((Math.round((+o.rot||0)/90)*90)%360+360)%360, colores:coloresDe(o)}));
  if(h.colorMarcos != null && !(typeof h.colorMarcos==='string' && HEX.test(h.colorMarcos))) h.colorMarcos = null;
  h.musica = window.ESPEJISMO?.musica?.validar(h.musica) ?? null;   // solo enlaces de SoundCloud
  return {version:2, habitacion:h, objetos};
}
document.getElementById('bVaciar').onclick = ()=>{ if(!est.objetos.length) return; guardarHist(); est.objetos = []; reconstruir(); persistir(); selId=null; refrescarSel(); toast('Habitación vaciada · Ctrl+Z para deshacer'); };

const dlg = document.getElementById('dlg'), txt = document.getElementById('txt');
document.getElementById('bJson').onclick = ()=>{ txt.value = JSON.stringify(est,null,2); dlg.showModal(); };
document.getElementById('bCerrar').onclick = ()=>dlg.close();
document.getElementById('bCopiar').onclick = async ()=>{ try{ await navigator.clipboard.writeText(txt.value); toast('Copiado'); }catch{ txt.select(); toast('Seleccionado: copiá con Ctrl+C'); } };
document.getElementById('bAplicar').onclick = ()=>{
  try{ const n = cargar(JSON.parse(txt.value)); guardarHist(); est = n; reconstruir(); armarGrilla(); persistir(); selId=null; refrescarSel(); pintarLista(); dlg.close(); toast('Monoambiente cargado'); }
  catch{ toast('Ese JSON no tiene el formato esperado'); }
};
document.getElementById('fArchivo').onchange = async e=>{ const f = e.target.files[0]; if(f){ txt.value = await f.text(); e.target.value=''; } };

// ---------- Avisos ----------
const toastEl = document.getElementById('toast'); let tt;
function toast(m){ toastEl.textContent = m; toastEl.classList.add('on'); clearTimeout(tt); tt = setTimeout(()=>toastEl.classList.remove('on'),2200); }
const ayudaEl = document.getElementById('ayuda'), AYUDA = ayudaEl.textContent;
function ayuda(m){
  ayudaEl.textContent = m || (!editando? 'Tocá el piso para caminar · arrastrá para girar la cámara · rueda o pellizco para zoom'
    : est.objetos.length? (EN_PLAZA ? 'Tocá un bloque para editarlo' : 'Tocá un mueble para editarlo')+' · arrastralo para moverlo · arrastrá el fondo para girar' : AYUDA);
}

// ---------- Modo edición ----------
let editando = false, modoFoto = false;
const app = document.querySelector('.app'), bEditar = document.getElementById('bEditar');
function setEdicion(on){
  if(anfitrion) on = false;   // de visita no se edita
  editando = on; app.classList.toggle('editando', on);
  const que = EN_PLAZA ? 'Armar plaza' : 'Editar loft';
  bEditar.querySelector('span').textContent = on? 'Listo' : que;
  bEditar.title = on? 'Volver a pasear (E)' : que + ' (E)';
  if(on){ avatar.camino = []; anim('parado'); destino.visible = false; }
  else { cancelarCarry(false); selId = null; refrescarSel(); armarNav(); reubicarAvatar(); guardarPortada(); }
  ayuda();
}
bEditar.onclick = ()=>setEdicion(!editando);

// ---------- Avatar ----------
const ESCALA_AVATAR = 1.6;   // el avatar mide 1,81 en el .glb; los muebles están modelados más grandes
// vel = avance del pie por segundo, medido de cada clip (con timeScale 1). Si el modelo no trae trotar o correr,
// para los recorridos largos se usa el mismo caminar, más rápido: el paso se acelera junto con el avance y el pie no patina.
// Si falta correr y hay trotar, los recorridos más largos usan el trote más rápido.
const MARCHA = {caminar:{vel:0.325, ts:1.3}, trotar:{vel:0.98, ts:1.1}, correr:{vel:1.78, ts:1},
  trotar_rapido:{clip:'trotar', vel:0.98, ts:1.35}, caminar_rapido:{clip:'caminar', vel:0.325, ts:2.3}};
const avatar = {root:null, mixer:null, acc:{}, actual:null, modo:null, camino:[], vel:0};
cargaTxt.textContent = 'Cargando avatar…';
try{
  const g = await cargarModelo(rutaAvatar(leerAvatar())+EXT);   // de visita también es tu avatar el que camina
  avatar.root = g.scene; avatar.root.scale.setScalar(ESCALA_AVATAR);
  g.scene.traverse(o=>{ if(o.isMesh){ o.material = Array.isArray(o.material)? o.material.map(m=>aToon(m)) : aToon(o.material); o.castShadow = true; o.receiveShadow = RECIBE_SOMBRA_AVATAR; o.frustumCulled = false; }});
  avatar.mixer = new THREE.AnimationMixer(g.scene);
  for(const c of g.animations) avatar.acc[c.name] = avatar.mixer.clipAction(c);
  vestirAvatar(avatar.root, leerAvatar());   // prendas, colores y cara que el usuario eligió en avatar.html
  scene.add(avatar.root);
  avatar.pelo = crearPelo(avatar.root, g);   // resortes en la cola de caballo, la colita y los mechones (js/pelo.js)
}catch(e){ console.warn('No se pudo cargar el avatar', e); }
function anim(n){
  if(avatar.modo===n || !avatar.acc[MARCHA[n]?.clip ?? n]) return;
  const a = avatar.acc[MARCHA[n]?.clip ?? n]; a.reset(); a.timeScale = MARCHA[n]?.ts ?? 1; a.play();
  if(avatar.actual === a){ avatar.modo = n; return; }
  if(avatar.actual) avatar.actual.crossFadeTo(a, 0.25, false);
  avatar.actual = a; avatar.modo = n;
}

// ---------- Navegación (grilla + A*) ----------
const NAV = 0.25, RADIO = 0.4;
let nav = null;
function armarNav(){
  const nx = Math.floor((lim.x1-lim.x0)/NAV), nz = Math.floor((lim.z1-lim.z0)/NAV);
  const bloq = new Uint8Array(nx*nz);
  const rects = est.objetos.filter(o=>!(EN_PLAZA && esDesnivel(o.item))).map(o=>{ const h = huella(o.item,o.rot); return [o.x+h.x0-RADIO, o.x+h.x1+RADIO, o.z+h.z0-RADIO, o.z+h.z1+RADIO]; });
  for(let i=0;i<nx;i++) for(let k=0;k<nz;k++){
    const cx = lim.x0+(i+0.5)*NAV, cz = lim.z0+(k+0.5)*NAV;
    let b = cx<lim.x0+RADIO || cx>lim.x1-RADIO || cz<lim.z0+RADIO || cz>lim.z1-RADIO;
    if(!b) for(const r of rects) if(cx>r[0] && cx<r[1] && cz>r[2] && cz<r[3]){ b = true; break; }
    bloq[i*nz+k] = b;
  }
  nav = {nx, nz, bloq};
  // alturas (desniveles): entre dos celdas vecinas se pasa solo si el escalón es bajo
  const ds = desniveles3d();
  if(ds.length){
    const g = grillaAlturas(medir, ds, lim, NAV); nav.alt = g.alt; nav.alto = g.en;
    // los bloques que están arriba de un desnivel también estorban (ya están en rects)
  }
}
const salto = (a, b) => !nav.alt || Math.abs(nav.alt[a]-nav.alt[b]) <= SALTO;
const altoEn = (x, z) => nav?.alto ? nav.alto(x, z) : 0;
const celda = (x,z) => [Math.min(nav.nx-1,Math.max(0,Math.floor((x-lim.x0)/NAV))), Math.min(nav.nz-1,Math.max(0,Math.floor((z-lim.z0)/NAV)))];
const centro = (i,k) => ({x:lim.x0+(i+0.5)*NAV, z:lim.z0+(k+0.5)*NAV});
const libre = (i,k) => i>=0 && k>=0 && i<nav.nx && k<nav.nz && !nav.bloq[i*nav.nz+k];
function libreCercana(i,k){
  if(libre(i,k)) return [i,k];
  const vis = new Uint8Array(nav.nx*nav.nz), cola = [[i,k]]; vis[i*nav.nz+k] = 1;
  while(cola.length){
    const [a,b] = cola.shift();
    for(const [da,db] of [[1,0],[-1,0],[0,1],[0,-1]]){
      const x = a+da, y = b+db; if(x<0||y<0||x>=nav.nx||y>=nav.nz||vis[x*nav.nz+y]) continue;
      if(libre(x,y)) return [x,y]; vis[x*nav.nz+y] = 1; cola.push([x,y]);
    }
  }
  return null;
}
function astar(s,t){
  const {nx,nz} = nav, N = nx*nz, g = new Float32Array(N).fill(Infinity), de = new Int32Array(N).fill(-1), cerr = new Uint8Array(N);
  const id = (i,k)=>i*nz+k, h = (i,k)=>{ const dx = Math.abs(i-t[0]), dz = Math.abs(k-t[1]); return Math.max(dx,dz)+0.414*Math.min(dx,dz); };
  const heap = [];
  const push = (f,n)=>{ heap.push([f,n]); let c = heap.length-1; while(c>0){ const p = (c-1)>>1; if(heap[p][0]<=heap[c][0]) break; [heap[p],heap[c]] = [heap[c],heap[p]]; c = p; } };
  const pop = ()=>{ const top = heap[0], last = heap.pop(); if(heap.length){ heap[0] = last; let c = 0; for(;;){ const l = 2*c+1, r = l+1; let m = c; if(l<heap.length && heap[l][0]<heap[m][0]) m = l; if(r<heap.length && heap[r][0]<heap[m][0]) m = r; if(m===c) break; [heap[m],heap[c]] = [heap[c],heap[m]]; c = m; } } return top; };
  g[id(...s)] = 0; push(h(...s), id(...s));
  const objetivo = id(...t);
  while(heap.length){
    const [,n] = pop(); if(cerr[n]) continue; cerr[n] = 1;
    if(n===objetivo) break;
    const i = Math.floor(n/nz), k = n%nz;
    for(let di=-1; di<=1; di++) for(let dk=-1; dk<=1; dk++){
      if(!di && !dk) continue;
      const a = i+di, b = k+dk; if(!libre(a,b) || !salto(n, id(a,b))) continue;
      if(di && dk && (!libre(i+di,k) || !libre(i,k+dk) || !salto(n, id(i+di,k)) || !salto(n, id(i,k+dk)))) continue;
      const m = id(a,b), ng = g[n] + (di&&dk? 1.414 : 1);
      if(ng<g[m]){ g[m] = ng; de[m] = n; push(ng+h(a,b), m); }
    }
  }
  if(de[objetivo]<0 && objetivo!==id(...s)) return null;
  const ruta = []; for(let n = objetivo; n>=0; n = de[n]) ruta.unshift([Math.floor(n/nz), n%nz]);
  return ruta;
}
function seVe(a,b){
  const d = Math.hypot(b.x-a.x, b.z-a.z), pasos = Math.ceil(d/(NAV*0.4));
  let prev = celda(a.x, a.z);
  for(let s=1; s<pasos; s++){
    const t = s/pasos, c = celda(a.x+(b.x-a.x)*t, a.z+(b.z-a.z)*t); if(!libre(...c)) return false;
    if(nav.alt && !salto(prev[0]*nav.nz+prev[1], c[0]*nav.nz+c[1])) return false;
    prev = c;
  }
  return true;
}
function suavizar(pts){
  const out = [pts[0]]; let i = 0;
  while(i<pts.length-1){ let j = pts.length-1; while(j>i+1 && !seVe(pts[i],pts[j])) j--; out.push(pts[j]); i = j; }
  return out;
}

// destino marcado en el piso
const destino = new THREE.Mesh(new THREE.RingGeometry(0.28,0.42,40).rotateX(-Math.PI/2), new THREE.MeshBasicMaterial({color:0x111111, transparent:true, depthWrite:false}));
destino.visible = false; destino.renderOrder = 3; scene.add(destino);
let destinoT = 0;

function irA(x,z){
  if(!avatar.root || !nav) return;
  const p = avatar.root.position, s = libreCercana(...celda(p.x,p.z)), t = libreCercana(...celda(x,z));
  if(!s || !t) return;
  const ruta = astar(s,t);
  if(!ruta){ toast('No hay camino hasta ahí'); return; }
  const pts = [{x:p.x, z:p.z}, ...ruta.slice(1).map(c=>centro(...c))];
  if(libre(...celda(x,z))) pts[pts.length-1] = {x, z};
  avatar.camino = suavizar(pts).slice(1);
  let largo = 0, prev = {x:p.x,z:p.z}; for(const q of avatar.camino){ largo += Math.hypot(q.x-prev.x, q.z-prev.z); prev = q; }
  let m = largo<5? 'caminar' : largo<12? 'trotar' : 'correr';
  if(!avatar.acc[m]) m = largo<5 || !avatar.acc.caminar ? 'caminar' : avatar.acc.trotar ? (m === 'correr' ? 'trotar_rapido' : 'trotar') : 'caminar_rapido';
  avatar.vel = MARCHA[m].vel * MARCHA[m].ts * ESCALA_AVATAR;
  if(avatar.camino.length) anim(m);
  const f = avatar.camino.at(-1) ?? prev; destino.position.set(f.x, altoEn(f.x, f.z)+0.03, f.z); destino.visible = true; destinoT = 0;
}
function reubicarAvatar(){
  if(!avatar.root || !nav) return;
  const p = avatar.root.position, c = libreCercana(...celda(p.x,p.z));
  if(c && !libre(...celda(p.x,p.z))){ const q = centro(...c); p.set(q.x,0,q.z); }
  p.y = altoEn(p.x, p.z);
}
function actualizarAvatar(dt){
  if(!avatar.root) return;
  const p = avatar.root.position;
  if(avatar.camino.length){
    const q = avatar.camino[0], dx = q.x-p.x, dz = q.z-p.z, d = Math.hypot(dx,dz), paso = avatar.vel*dt;
    if(d<=paso){ p.x = q.x; p.z = q.z; avatar.camino.shift(); if(!avatar.camino.length) anim('parado'); }
    else { p.x += dx/d*paso; p.z += dz/d*paso; }
    if(d>0.001){
      const obj = Math.atan2(dx,dz); let dif = obj-avatar.root.rotation.y;
      dif = Math.atan2(Math.sin(dif), Math.cos(dif)); avatar.root.rotation.y += dif*Math.min(1, dt*10);
    }
  }
  if(nav?.alt){ const y = altoEn(p.x, p.z); p.y += (y-p.y)*Math.min(1, dt*14); }
  avatar.mixer.update(dt); avatar.pelo?.actualizar(dt);
  if(destino.visible){ destinoT += dt; destino.material.opacity = Math.max(0, 1-destinoT/1.2); destino.scale.setScalar(1+destinoT*0.4); if(destinoT>1.2) destino.visible = false; }
}

// ---------- Inicio ----------
if(anfitrion){
  est = cargar(structuredClone(anfitrion.loft.datos));
  app.classList.add('visita');
  document.title = `Espejismo · Loft de ${anfitrion.id}`;
  document.querySelector('nav [aria-current]')?.removeAttribute('aria-current');
  const url = window.ESPEJISMO.datos.enlace(anfitrion.id) || 'perfil.html?u=' + encodeURIComponent(anfitrion.id);
  estado.innerHTML = `De visita en <b></b> · <a href="${url}">Volver a su perfil</a>`;
  estado.querySelector('b').textContent = anfitrion.loft.nombre ? `“${anfitrion.loft.nombre}”, el loft de ${anfitrion.id}` : `el loft de @${anfitrion.id}`;
  if(anfitrion.real) window.ESPEJISMO.nube?.sumarVisita(anfitrion.id);
}else if(EN_PLAZA){
  // tu espacio: manda lo de la cuenta; una plaza de ejemplo: tu versión de este navegador o la de js/datos.js
  let local = null; try{ local = JSON.parse(localStorage.getItem(CLAVE) || 'null'); }catch{}
  for(const fuente of plazaEjemplo ? [local, lugarPlaza.plaza] : [plazaNube, local]){
    if(!fuente) continue;
    try{ est = cargar(structuredClone(fuente)); break; }catch{}
  }
  document.title = `Espejismo · Armar ${lugarPlaza.nombre}`;
  document.getElementById('plazaNombre').textContent = lugarPlaza.nombre;
  document.getElementById('bVivo').href = 'espacio.html?id=' + encodeURIComponent(PLAZA);
}else{
  if(VISITA) setTimeout(() => toast('Ese loft no existe. Estás en el tuyo.'), 600);
  try{ const s = localStorage.getItem(CLAVE); if(s) est = cargar(JSON.parse(s)); }catch{}
}
reconstruir(); armarGrilla(); armarNav(); pintarTabs(); pintarLista(); persistir({inicio:true}); ayuda(); resize(); if(!EN_PLAZA) ponerMusica();
// la plaza de tu cuenta todavía no estaba guardada: queda guardada la inicial
if(EN_PLAZA && !plazaEjemplo && !plazaNube) window.ESPEJISMO.nube.guardarPlaza(PLAZA, est, {ya:true});
if(avatar.root){
  const c = libreCercana(...celda((lim.x0+lim.x1)/2, lim.z1-3)) ?? [0,0], q = centro(...c);
  avatar.root.position.set(q.x,altoEn(q.x,q.z),q.z); avatar.root.rotation.y = Math.PI*0.25; anim('parado');
  // cámara libre: arranca mostrando todo el loft
}
document.getElementById('carga').remove();
if(EN_PLAZA) setEdicion(true);   // en la plaza se entra a armar
setTimeout(guardarPortada, 400);   // la portada de tu perfil, si el loft cambió desde la última
window.__espejismo = {est:()=>est, portada, anfitrion, iniciarCarry, moverCarry, soltar, seleccionar, rotarSel, borrarSel, setEdicion, irA, avatar, camera, controls, valido, apoyo, inst, altoEn, pasajerosDe, hab:()=>habGrp, nav:()=>nav, render:()=>renderer.render(scene,camera)};
// ---------- Portada: foto fija del loft entero que se muestra en tu perfil (perfil.html) ----------
function portada(w = 1280, h = 800){
  const cx = (lim.x0+lim.x1)/2, cz = (lim.z0+lim.z1)/2;
  const cam = new THREE.PerspectiveCamera(camera.fov, w/h, 0.1, 500);
  cam.position.set(cx+21.5, 20, cz+25); cam.lookAt(cx, 0.5, cz);
  const dv = destino.visible; destino.visible = false;
  // el avatar recibe a las visitas: pose de bienvenida, mirando a la cámara
  const pose = avatar.root && avatar.acc[POSE_PORTADA], prev = avatar.root && {rot:avatar.root.rotation.y, modo:avatar.modo};
  if(pose){
    for(const a of Object.values(avatar.acc)) a.stop();
    pose.reset().play(); avatar.mixer.update(0);
    const p = avatar.root.position; avatar.root.rotation.y = Math.atan2(cam.position.x - p.x, cam.position.z - p.z);
    avatar.root.updateMatrixWorld(true); avatar.pelo?.reiniciar();
  }
  const pr = renderer.getPixelRatio(); renderer.setPixelRatio(1); renderer.setSize(w, h, false);
  renderer.render(scene, cam);
  const url = renderer.domElement.toDataURL('image/jpeg', 0.82);
  destino.visible = dv; renderer.setPixelRatio(pr); resize();
  if(pose){ pose.stop(); avatar.root.rotation.y = prev.rot; avatar.actual = null; avatar.modo = null; anim(prev.modo ?? 'parado'); avatar.mixer.update(0); }
  return url;
}
function guardarPortada(){
  if(anfitrion || EN_PLAZA) return;
  const firma = JSON.stringify(est);
  try{
    if(JSON.parse(localStorage.getItem(CLAVE_PORTADA) || 'null')?.firma === firma) return;
    localStorage.setItem(CLAVE_PORTADA, JSON.stringify({firma, url:portada(), fecha:Date.now()}));
  }catch{ return; }
  if(window.ESPEJISMO?.nube?.sesion) window.ESPEJISMO.nube.subirLoft();   // la portada nueva también va a tu cuenta   // sin lugar en el navegador: el perfil muestra el color del loft
}

// ---------- Modo foto (componente en js/foto.js) ----------
// De visita en el loft de otra persona no hay modo foto: las fotos se sacan en el loft propio.
if(!anfitrion && !EN_PLAZA) import('./foto.js?v=14').then(m => m.iniciarFoto({
  THREE, renderer, scene, camera, controls, avatar, anim, app, vista, toast, destino, resize,
  setEdicion, isEditando: () => editando, setModoFoto: (v) => { modoFoto = v; if(v) ayuda(); },
  colorFondo: () => est.habitacion.colorFondo,
  lugar: () => 'en su loft',
})).catch(e => console.warn('Modo foto no disponible', e));
const reloj = new THREE.Clock();
renderer.setAnimationLoop(()=>{ const dt = Math.min(reloj.getDelta(), 0.05); actualizarAvatar(dt); controls.update(); renderer.render(scene,camera); });
}
