// ESPEJISMO · Tu avatar: editor fanzine (cuerpo, prendas, colores y cara) y credencial con los datos del perfil.
// Estilos en css/espejismo.css (compartido) y css/avatar.css. Motor 3D compartido en js/motor.js.
import * as THREE from 'three';
import {crearPelo} from './pelo.js?v=6';
import {clave, EXT, AVATARES, rutaAvatar, aToon, cargarModelo, leer, guardar, CLAVE_AVATAR, CATEGORIAS, prendasDe, materialesDe, caraDe,
  normalizarAvatar, vestirAvatar, colorBase, NOMBRES_MAT, CARA_NOMBRES, nombreLindo, leerAvatar, CLAVE_PERFIL, leerPerfil, esPose, nombrePose} from './motor.js?v=7';

const EDAD_MINIMA = 16;   // ver terminos.html (y supabase/11_terminos.sql, que lo controla en la base)
const PREMIO = 50;        // clicks del objetivo "Diseñá tu avatar"
const CLAVE_CIUDADELA = 'espejismo-ciudadela-v1';

// ---------- Muestrarios ----------
const POP = [['#ffd400','Amarillo','la de siempre'],['#ff5a4e','Coral','afiche'],['#00c2d1','Cian','pileta'],['#7b4dff','Violeta','noche'],
  ['#ff4fa3','Rosa','chicle'],['#00b56a','Verde','parque'],['#1f6bff','Azul','tinta'],['#f4f4f0','Papel','fotocopia'],['#1a1a1a','Negro','sombra'],
  ['#ff7a00','Naranja','neón'],['#ff3b30','Rojo','alarma'],['#9b9b9b','Gris','asfalto']];
const PIEL = [['#f6d2b8','Clara','tono 1'],['#e8b48f','Durazno','tono 2'],['#c98d5e','Canela','tono 3'],['#a06a42','Caramelo','tono 4'],
  ['#7a4a2a','Cacao','tono 5'],['#4e2e1a','Café','tono 6'],['#7fd1c7','Alien','fantasía'],['#b9a6ff','Lila','fantasía'],['#9be870','Ácido','fantasía']];
const PALETA = (mat) => mat === 'piel' ? PIEL : POP;
// Etiquetas de cinta: a qué altura del cuerpo van y de qué lado. Cada una abre una parte del muestrario.
//  · mats: materiales fijos de la parte. · categoria: además elige la prenda, y suma los materiales de la prenda puesta.
//  · cara: los blendshapes. Las partes sin nada que mostrar (por ejemplo, sin peinados todavía) no aparecen.
const PARTES = {
  pelo:     {nombre:'Pelo',    y:1.74, lado:1,  mats:['pelo'], categoria:'peinado', agregados:'agregados'},
  cara:     {nombre:'Cara',    y:1.62, lado:-1, cara:true},
  piel:     {nombre:'Piel',    y:1.52, lado:1,  mats:['piel','boca','NEGRO']},
  arriba:   {nombre:'Arriba',  y:1.28, lado:-1, categoria:'arriba'},
  abajo:    {nombre:'Abajo',   y:0.80, lado:-1, categoria:'abajo'},
  calzado:  {nombre:'Calzado', y:0.07, lado:1,  categoria:'calzado'},
  cuerpo:   {nombre:'Cuerpo',  y:1.05, lado:1,  cuerpo:true},
  detalles: {nombre:'Detalles',y:0.45, lado:1,  mats:[]},   // materiales que no son de ninguna otra parte
};
const CALLES = ['Diagonal Glitch','Av. del Espejismo','Av. Neón','Paseo Vinilo','Av. Serigrafía','Av. Fotocopia','Tinta','Píxel','Fanzine','Trama','Stencil','Afiche','Ruido','Vinilo','Eco'];

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
let tt; const toast = (m) => { const t = $('toast'); t.textContent = m; t.classList.add('on'); clearTimeout(tt); tt = setTimeout(()=>t.classList.remove('on'), 2400); };

// ---------- Estado ----------
// est = {cuerpo, colores:{material: color}, prendas:{categoría: objeto del .glb}, cara:{blendshape: 0 a 1}}
const guardado = leerAvatar() || {};
let est = normalizarAvatar(guardado);
let parte = 'arriba', mat = null;
const hist = [];
let modelo = {prendas:{}, cara:[], originales:{}};   // lo que trae el .glb cargado

// ---------- Escena ----------
const poster = $('poster');
const renderer = new THREE.WebGLRenderer({antialias:true, alpha:true, preserveDrawingBuffer:true});
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
poster.prepend(renderer.domElement);
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(28, 1, 0.1, 50);
const sol = new THREE.DirectionalLight(0xffffff, Math.PI); sol.position.set(9, 10, 7); scene.add(sol);   // luz de tres cuartos: ilumina el frente y deja sombras de volumen

let avatar = null, mixer = null, pelo = null, clips = [], giroBase = 0.45, alCargarClips = null;
async function cargarCuerpo(){
  const g = await cargarModelo(rutaAvatar(est) + EXT);
  const rot = avatar ? avatar.rotation.y : giroBase;
  if(avatar) scene.remove(avatar);
  avatar = g.scene;
  avatar.traverse(o => { if(o.isMesh){ o.material = Array.isArray(o.material) ? o.material.map(m=>aToon(m)) : aToon(o.material); o.frustumCulled = false; } });
  avatar.rotation.y = rot;
  scene.add(avatar);
  vestirAvatar(avatar, {});   // guarda el color de fábrica de cada material
  const originales = {};
  avatar.traverse(o => { if(o.isMesh) for(const m of [].concat(o.material)){ const k = clave(m.name); if(!originales[k]) originales[k] = '#' + m.color.getHexString(); } });
  const prendas = prendasDe(avatar);
  modelo = {prendas, cara:caraDe(avatar), originales};
  // "Detalles": materiales que no son de ninguna parte fija ni de ninguna prenda
  const usados = new Set([...Object.values(PARTES).flatMap(p => p.mats ?? []), ...Object.values(prendas).flat().flatMap(p => materialesDe(p.obj))]);
  PARTES.detalles.mats = Object.keys(originales).filter(n => !usados.has(n));
  vestirAvatar(avatar, est);
  mixer = new THREE.AnimationMixer(avatar);
  clips = g.animations;
  alCargarClips?.();
  const quieto = g.animations.find(a => a.name === 'parado'); if(quieto) mixer.clipAction(quieto).play();
  pelo = crearPelo(avatar, g);   // resortes en la cola de caballo, la colita y los mechones (js/pelo.js)
}
try{ await cargarCuerpo(); }
catch(e){ console.warn('No se pudo cargar el avatar', e); $('carga').querySelector('p').textContent = 'No se pudo cargar el avatar'; }

// Qué partes se muestran y con qué materiales, según el modelo y la ropa puesta
const prendaPuesta = (cat) => modelo.prendas[cat]?.find(p => p.obj.visible) ?? null;
function visible(k){
  const p = PARTES[k];
  if(p.cuerpo) return AVATARES.length > 1;
  if(p.cara) return modelo.cara.length > 0;
  return matsDe(k).length > 0 || (p.categoria && modelo.prendas[p.categoria]?.length > 0);
}
function matsDe(k){
  const p = PARTES[k], out = [...(p.mats ?? [])].filter(n => n in modelo.originales);
  const puesta = p.categoria && prendaPuesta(p.categoria);
  if(puesta) for(const n of materialesDe(puesta.obj)) if(!out.includes(n)) out.push(n);
  // los agregados de pelo puestos suman sus materiales (por ejemplo, la bandita)
  if(p.agregados) for(const x of modelo.prendas[p.agregados] ?? []) if(x.obj.visible) for(const n of materialesDe(x.obj)) if(!out.includes(n)) out.push(n);
  return out;
}
// nombre para mostrar de cada material; si dos se llaman igual en la misma parte, se distinguen
function etiquetas(mats){
  const et = mats.map(n => NOMBRES_MAT[n] ?? nombreLindo(n));
  return mats.map((n,i) => et.indexOf(et[i]) !== et.lastIndexOf(et[i]) ? nombreLindo(n) : et[i]);
}

// ---------- Encuadre y etiquetas de cinta ----------
const cintas = $('cintas'), hilos = $('hilos');
const pintarCintas = () => {
  if(!visible(parte)) parte = Object.keys(PARTES).find(visible) ?? parte;
  cintas.innerHTML = Object.entries(PARTES).filter(([k]) => visible(k)).map(([k,p]) => `<button class="cinta" data-p="${k}" aria-pressed="${k===parte}">${esc(p.nombre)}</button>`).join('');
};
pintarCintas();
const v = new THREE.Vector3();
function proyectar(y){ v.set(0, y, 0).project(camera); const r = poster.getBoundingClientRect(); return {x:(v.x+1)/2*r.width, y:(1-v.y)/2*r.height}; }
// Encuadre: cuerpo entero, o primer plano de la cabeza al editar la cara. La cámara viaja suave entre los dos.
const ENCUADRES = {cuerpo:{y:0.93, alto:2.3}, cabeza:{y:1.64, alto:0.8}};
const enc = {...ENCUADRES.cuerpo};
const encObjetivo = () => PARTES[parte]?.cara ? ENCUADRES.cabeza : ENCUADRES.cuerpo;
function encuadrar(){
  const r = poster.getBoundingClientRect(); if(!r.width) return;
  renderer.setSize(r.width, r.height, false);
  camera.aspect = r.width / r.height;
  const d = (enc.alto/2) / Math.tan(THREE.MathUtils.degToRad(camera.fov/2));
  camera.position.set(0, enc.y, d); camera.lookAt(0, enc.y, 0); camera.updateProjectionMatrix();
  const sep = Math.min(r.width*0.2, 170), lineas = [];
  // de cerca, las partes del cuerpo quedan fuera de cuadro: las etiquetas se apilan a los costados, sin hilos
  if(encObjetivo() === ENCUADRES.cabeza){
    poster.classList.add('primer-plano');
    const col = {'-1':0, '1':0};
    for(const b of cintas.children){
      const lado = PARTES[b.dataset.p].lado, w = b.offsetWidth, h = b.offsetHeight;
      b.style.left = (lado > 0 ? r.width - w - 14 : 14) + 'px';
      b.style.top = (r.height * 0.24 + col[lado] * (h + 14)) + 'px'; col[lado]++;
      b.style.transform = `rotate(${lado > 0 ? 3 : -3}deg)`;
    }
    hilos.innerHTML = '';
    return;
  }
  poster.classList.remove('primer-plano');
  // etiquetas: cada una al costado de su parte, con un hilo hasta el cuerpo
  for(const b of cintas.children){
    const a = {y:PARTES[b.dataset.p].y, lado:PARTES[b.dataset.p].lado};
    if(r.width < 600 && b.dataset.p === 'calzado') a.lado = -1;   // en pantallas angostas el sticker de Guardar ocupa la esquina derecha
    const p = proyectar(a.y), w = b.offsetWidth, h = b.offsetHeight;
    const x = a.lado > 0 ? p.x + sep : p.x - sep - w;
    b.style.left = Math.max(6, Math.min(r.width - w - 6, x)) + 'px'; b.style.top = (p.y - h/2) + 'px';
    b.style.transform = `rotate(${a.lado > 0 ? 3 : -3}deg)`;
    const xb = a.lado > 0 ? parseFloat(b.style.left) : parseFloat(b.style.left) + w;
    lineas.push(`<line x1="${xb}" y1="${p.y}" x2="${p.x + a.lado*16}" y2="${p.y}"/><circle cx="${p.x + a.lado*16}" cy="${p.y}" r="5"/>`);
  }
  hilos.setAttribute('viewBox', `0 0 ${r.width} ${r.height}`);
  hilos.innerHTML = `<g stroke="#111" stroke-width="3" fill="#111">${lineas.join('')}</g>`;
}
new ResizeObserver(encuadrar).observe(poster);

// ---------- Girar arrastrando ----------
let giro = null;
poster.addEventListener('pointerdown', e => {
  if(!avatar || e.target.closest('button')) return;
  giro = {x:e.clientX, base:avatar.rotation.y}; poster.setPointerCapture(e.pointerId); poster.classList.add('girando');
});
poster.addEventListener('pointermove', e => { if(giro) avatar.rotation.y = giro.base + (e.clientX - giro.x) * 0.012; });
const soltar = () => { giro = null; poster.classList.remove('girando'); };
poster.addEventListener('pointerup', soltar); poster.addEventListener('pointercancel', soltar);

// ---------- Muestrario ----------
const chips = $('chips'), submats = $('submats'), prendasEl = $('prendas'), caraEl = $('cara');
// prendas y peinados especiales (supabase/12_clicks.sql): llevan su precio hasta que los desbloqueás
const NUBE = () => window.ESPEJISMO?.nube;
const bloqueada = (id) => !!id && !!NUBE()?.precio(id) && !NUBE().tengo(id);
const precioDe = (id) => bloqueada(id) ? ` <span class="precio" aria-label="Especial: ${NUBE().precio(id)} clicks">${NUBE().precio(id).toLocaleString('es-AR')}</span>` : '';
addEventListener('espejismo-clicks', () => { if(typeof pintarPanel === 'function' && modelo.prendas) pintarPanel(); });
function pintarPanel(){
  const p = PARTES[parte];
  $('parteNombre').textContent = p.nombre;
  cintas.querySelectorAll('.cinta').forEach(b => b.setAttribute('aria-pressed', b.dataset.p === parte));
  // prenda (o cuerpo): una opción por objeto del .glb
  let ops = null;
  if(p.cuerpo) ops = AVATARES.map(a => [a.id, a.nombre, a.id === est.cuerpo]);
  else if(p.categoria && modelo.prendas[p.categoria]?.length){
    const cat = CATEGORIAS.find(c => c.id === p.categoria), puesta = prendaPuesta(p.categoria)?.nodo ?? '';
    ops = modelo.prendas[p.categoria].map(x => [x.nodo, x.nombre, x.nodo === puesta]);
    if(cat.opcional) ops.unshift(['', 'Sin ' + cat.nombre.toLowerCase(), puesta === '']);
  }
  // agregados de pelo (flequillo, cola de caballo…): se prenden y apagan de a uno, sobre el peinado
  const ags = p.agregados ? modelo.prendas[p.agregados] ?? [] : [];
  prendasEl.hidden = !ops && !ags.length;
  prendasEl.innerHTML = (ops ? ops.map(([id, n, on]) => `<button data-v="${esc(id)}" aria-pressed="${on}"${bloqueada(id) ? ' class="especial"' : ''}>${esc(n)}${precioDe(id)}</button>`).join('') : '')
    + (ags.length ? `<span class="prendas-sub">Sumale</span>` + ags.map(x => `<button data-ag="${esc(x.nodo)}" aria-pressed="${x.obj.visible}"${bloqueada(x.nodo) ? ' class="especial"' : ''}>+ ${esc(x.nombre)}${precioDe(x.nodo)}</button>`).join('') : '');
  // cara: un deslizador por blendshape
  caraEl.hidden = !p.cara;
  if(p.cara) caraEl.innerHTML = modelo.cara.map(n => `<label><span>${esc(CARA_NOMBRES[n] ?? nombreLindo(n))}</span><input type="range" min="0" max="1" step="0.01" value="${est.cara[n] ?? 0}" data-n="${esc(n)}"></label>`).join('')
    + `<p class="nota-cara">Arrastrá cada barra. En 0 queda como viene el modelo.</p>`;
  // colores: una pestaña por material si hay más de uno
  const mats = p.cara || p.cuerpo ? [] : matsDe(parte), et = etiquetas(mats);
  if(!mats.includes(mat)) mat = mats[0] ?? null;
  submats.hidden = mats.length < 2;
  submats.innerHTML = mats.map((n,i) => `<button data-m="${esc(n)}" aria-pressed="${n === mat}"><i style="background:${est.colores[n] ?? colorBase(n, modelo.originales[n])}"></i>${esc(et[i])}</button>`).join('');
  chips.hidden = !mat;
  if(mat){
    const actual = est.colores[mat] ?? null;
    const lista = [[null, 'Original', 'de fábrica'], ...PALETA(mat)];
    chips.innerHTML = lista.map(([c, n, sub], i) => `<button class="chip" data-c="${c ?? ''}" aria-pressed="${(c ?? null) === actual}">
      <i style="background:${c ?? colorBase(mat, modelo.originales[mat])}"></i><b>${esc(n)}${c ? ' ' + String(i).padStart(2,'0') : ''}</b><small>${esc(sub)}</small></button>`).join('');
  }
}
const pintarChips = pintarPanel;
function cambiar(nuevo, {historial = true} = {}){
  if(historial){ hist.push(JSON.stringify(est)); if(hist.length > 50) hist.shift(); $('bDeshacer').disabled = false; }
  const otroCuerpo = nuevo.cuerpo !== est.cuerpo;
  est = normalizarAvatar(nuevo);
  if(otroCuerpo) cargarCuerpo().then(() => { pintarCintas(); encuadrar(); pintarPanel(); }).catch(() => toast('No se pudo cargar ese cuerpo'));
  else if(avatar){ vestirAvatar(avatar, est); pintarCintas(); encuadrar(); }
  pintarPanel();
}
const copia = () => structuredClone(est);
submats.addEventListener('click', e => { const b = e.target.closest('button'); if(b){ mat = b.dataset.m; pintarPanel(); } });
cintas.addEventListener('click', e => { const b = e.target.closest('.cinta'); if(b){ parte = b.dataset.p; mat = null; pintarPanel(); encuadrar(); } });
prendasEl.addEventListener('click', async e => {
  const b = e.target.closest('button'); if(!b) return;
  // especial sin desbloquear: primero se compra (sacarse una prenda especial que ya tenías puesta no pide nada)
  const id = b.dataset.ag || (!PARTES[parte].cuerpo && b.dataset.v);
  if(bloqueada(id) && b.getAttribute('aria-pressed') !== 'true' && !(await NUBE().comprar(id))) return;
  const n = copia();
  if(b.dataset.ag){
    const cat = PARTES[parte].agregados, sel = new Set(Array.isArray(n.prendas[cat]) ? n.prendas[cat] : []);
    sel.has(b.dataset.ag) ? sel.delete(b.dataset.ag) : sel.add(b.dataset.ag); n.prendas[cat] = [...sel];
  }
  else if(PARTES[parte].cuerpo) n.cuerpo = b.dataset.v; else n.prendas[PARTES[parte].categoria] = b.dataset.v;
  mat = null; cambiar(n);
});
// la cara se mueve en vivo; el historial guarda un paso por gesto (al soltar la barra)
caraEl.addEventListener('pointerdown', () => { hist.push(JSON.stringify(est)); if(hist.length > 50) hist.shift(); $('bDeshacer').disabled = false; });
caraEl.addEventListener('keydown', e => { if(e.target.matches('input') && !e.repeat){ hist.push(JSON.stringify(est)); $('bDeshacer').disabled = false; } });
caraEl.addEventListener('input', e => {
  const r = e.target.closest('input'); if(!r) return;
  est.cara[r.dataset.n] = +r.value; if(avatar) vestirAvatar(avatar, est);
});
chips.addEventListener('click', e => {
  const b = e.target.closest('.chip'); if(!b || !mat) return;
  const c = b.dataset.c || null, n = copia();
  if(c) n.colores[mat] = c; else delete n.colores[mat];
  cambiar(n);
});
$('bDeshacer').onclick = () => {
  if(!hist.length) return;
  cambiar(JSON.parse(hist.pop()), {historial:false});
  $('bDeshacer').disabled = !hist.length;
};
$('bOriginal').onclick = () => cambiar({cuerpo:est.cuerpo});
$('bAleatorio').onclick = () => {
  const azar = (l) => l[Math.floor(Math.random() * l.length)];
  const n = {cuerpo:est.cuerpo, colores:{}, prendas:{}, cara:{}};
  for(const [cat, todas] of Object.entries(modelo.prendas)){
    const ops = todas.filter(x => !bloqueada(x.nodo));   // el azar no te pone algo especial que no desbloqueaste
    if(ops.length) n.prendas[cat] = CATEGORIAS.find(c => c.id === cat)?.multiple ? ops.filter(() => Math.random() < 0.35).map(x => x.nodo) : azar(ops).nodo;
  }
  for(const m of Object.keys(modelo.originales)) n.colores[m] = m === 'piel' ? azar(PIEL.slice(0,6))[0] : m === 'boca' || m === 'NEGRO' ? undefined : azar(POP)[0];
  for(const k of modelo.cara) n.cara[k] = Math.round(Math.random() * 0.7 * 100) / 100;
  cambiar(JSON.parse(JSON.stringify(n)));
};

// ---------- Retrato (foto del avatar para la credencial, la cabecera y el muro) ----------
// La pose sale de la credencial (campo "Pose de la foto"); la cámara mira al avatar de frente y encuadra de la cintura
// para arriba: el torso (cabeza, hombros y pecho), centrado en el cuerpo.
const cajaRet = new THREE.Box3(), tamRet = new THREE.Vector3(), cenRet = new THREE.Vector3();
function poner(nombre){
  mixer.stopAllAction();
  const clip = clips.find(c => c.name === nombre) || clips.find(c => c.name === 'parado');
  if(clip){ const a = mixer.clipAction(clip); a.play(); a.time = 0; mixer.update(0); }
}
// "Parado" es el valor vacío del selector: por eso se usa el selector tal cual y la pose guardada solo si todavía no existe
function retrato(pose = form?.elements.pose ? form.elements.pose.value : (perfil?.pose || '')){
  if(!avatar) return null;
  const rot = avatar.rotation.y, size = renderer.getSize(new THREE.Vector2()), pr = renderer.getPixelRatio();
  avatar.rotation.y = 0;                     // de frente
  if(mixer) poner(pose || 'parado');
  avatar.updateMatrixWorld(true); pelo?.reiniciar();   // el pelo en su pose, sin vaivén
  // encuadre: de la cabeza a la cintura, a lo ancho de lo que ocupe la pose
  // solo lo que se ve (las prendas y peinados que no están puestos quedan afuera), con la pose aplicada
  cajaRet.makeEmpty();
  avatar.traverseVisible(o => { if(o.isMesh) cajaRet.expandByObject(o, true); });
  const arriba = cajaRet.max.y + 0.08, abajo = Math.max(cajaRet.min.y, cajaRet.max.y - 0.68);   // 0.68: cuánto baja el plano desde la coronilla
  const alto = arriba - abajo;
  const cam = new THREE.PerspectiveCamera(30, 1, 0.1, 20);
  avatar.getWorldPosition(cenRet); cenRet.set(cenRet.x, arriba - alto / 2, 0);   // centrado en el cuerpo, aunque un brazo se abra
  const dist = Math.min(cajaRet.max.z, 0.3) + (alto / 2) / Math.tan(THREE.MathUtils.degToRad(15)) * 1.08;   // desde el frente del cuerpo (una mano adelantada no aleja la cámara)
  cam.position.set(cenRet.x, cenRet.y + 0.05, dist); cam.lookAt(cenRet);
  renderer.setPixelRatio(1); renderer.setSize(420, 420, false);
  renderer.render(scene, cam);
  const url = renderer.domElement.toDataURL('image/png');
  renderer.setPixelRatio(pr); renderer.setSize(size.x, size.y, false);
  avatar.rotation.y = rot;
  if(mixer) poner('parado');
  return url;
}

// ---------- Guardar ----------
$('premio').hidden = !!guardado.premiado;
$('bGuardar').onclick = () => {
  const previo = leerAvatar() || {};
  const datos = Object.assign(copia(), {retrato:retrato(), guardado:Date.now(), premiado:!!previo.premiado});
  let msg = 'Avatar guardado. Tu loft ya lo usa.';
  if(!datos.premiado && !NUBE()?.clicks){   // con cuenta, el premio lo paga la base (objetivo "Diseñá tu avatar") y lo avisa
    const ciu = Object.assign({clicks:1250, creados:[]}, leer(CLAVE_CIUDADELA) || {});
    ciu.clicks += PREMIO; guardar(CLAVE_CIUDADELA, ciu);
    datos.premiado = true; msg = `¡Avatar guardado! +${PREMIO} clicks`;
    $('premio').hidden = true;
  }
  if(!guardar(CLAVE_AVATAR, datos)){ toast('No hay lugar para guardar en este navegador'); return; }
  document.querySelectorAll('.yo img').forEach(img => { img.src = datos.retrato; });
  hist.length = 0; $('bDeshacer').disabled = true;
  toast(msg);
  enLaCuenta();
};

// ---------- Credencial ----------
const form = $('fCred');
$('sBarrio').innerHTML = '<option value="">Elegí una calle</option>' + CALLES.map(c => `<option>${esc(c)}</option>`).join('');
const perfil = Object.assign({nombre:'', nacimiento:'', mostrarEdad:true, pronombres:'', crew:'', barrio:'', frase:'', numero:'', pose:''}, leerPerfil() || {});
if(!perfil.numero) perfil.numero = String(Math.floor(Math.random()*900000) + 100000);
// poses para la foto de la credencial: Parado y los clips pose_ del modelo (pose_0 ya no llega acá), menos las de POSES_FUERA_CREDENCIAL
const POSES_FUERA_CREDENCIAL = new Set(['pose_señalando al cielo', 'pose_señalando_al_cielo']);
function pintarPoses(){
  const sel = form.elements.pose, actual = sel.value || perfil.pose || '';
  const poses = clips.filter(c => esPose(c.name) && !POSES_FUERA_CREDENCIAL.has(c.name)).map(c => c.name);
  sel.innerHTML = '<option value="">Parado</option>' + poses.map(n => `<option value="${esc(n)}">${esc(nombrePose(n))}</option>`).join('');
  sel.value = poses.includes(actual) ? actual : '';
}
pintarPoses(); alCargarClips = pintarPoses;
for(const [k,val] of Object.entries(perfil)){ const el = form.elements[k]; if(!el) continue; if(el.type === 'checkbox') el.checked = !!val; else el.value = val; }
function edadDe(iso){
  if(!/^\d{4}-\d{2}-\d{2}$/.test(iso || '')) return null;
  const [a,m,d] = iso.split('-').map(Number), hoy = new Date();
  let e = hoy.getFullYear() - a; if(hoy.getMonth()+1 < m || (hoy.getMonth()+1 === m && hoy.getDate() < d)) e--;
  return e;
}
function datosForm(){
  const f = form.elements;
  return {nombre:f.nombre.value.trim(), nacimiento:f.nacimiento.value, mostrarEdad:f.mostrarEdad.checked, pronombres:f.pronombres.value,
          crew:f.crew.value.trim(), barrio:f.barrio.value, frase:f.frase.value.trim(), numero:perfil.numero, pose:f.pose.value};
}
function pintarCredencial(){
  const d = datosForm(), edad = edadDe(d.nacimiento);
  $('cNombre').textContent = d.nombre || 'Tu nombre';
  $('cEdad').textContent = edad != null && edad >= 0 ? `${edad} años` : '—';
  $('cEdadFila').hidden = !d.mostrarEdad;
  $('cPron').textContent = d.pronombres || '—';
  $('cCrew').textContent = d.crew || 'Sin crew';
  $('cBarrio').textContent = d.barrio || '—';
  $('cFrase').textContent = d.frase ? `“${d.frase}”` : '—';
  $('cNumero').textContent = 'N° ' + d.numero;
}
form.addEventListener('input', pintarCredencial);
form.elements.pose.addEventListener('change', () => { const url = retrato(); if(url) $('cFoto').src = url; });
form.addEventListener('submit', e => {
  e.preventDefault();
  const d = datosForm(), edad = edadDe(d.nacimiento), err = $('cError');
  let problema = '';
  if(!d.nombre) problema = 'Poné un nombre para tu credencial.';
  else if(edad == null) problema = 'Completá tu fecha de nacimiento.';
  else if(edad < 0 || edad > 120) problema = 'Revisá la fecha de nacimiento.';
  else if(edad < EDAD_MINIMA) problema = `Espejismo es para personas de ${EDAD_MINIMA} años o más.`;
  err.hidden = !problema; err.textContent = problema;
  if(problema) return;
  if(!guardar(CLAVE_PERFIL, d)){ toast('No hay lugar para guardar en este navegador'); return; }
  Object.assign(perfil, d);
  // la foto nueva también va a la cabecera y al muro (si el avatar ya está guardado)
  const av = leerAvatar(), url = retrato();
  if(av && url){ av.retrato = url; if(guardar(CLAVE_AVATAR, av)) document.querySelectorAll('.yo img').forEach(img => { img.src = url; }); }
  const s = $('cSello'); s.classList.add('ok'); s.innerHTML = 'Apro-<br>bada';
  toast('Credencial guardada');
  enLaCuenta();
});

// con la cuenta abierta, lo que guardás también va a tu cuenta (js/nube.js); sin cuenta queda en este navegador
async function enLaCuenta(){
  const nube = window.ESPEJISMO?.nube;
  if(!nube?.sesion) return;
  if(await nube.subir()) toast('Guardado también en tu cuenta');
  else toast(nube.motivo('Se guardó en este navegador, pero no en tu cuenta. Probá de nuevo en un rato.'));
}
if(leerPerfil()?.nombre){ const s = $('cSello'); s.classList.add('ok'); s.innerHTML = 'Apro-<br>bada'; }
pintarCredencial();

// ---------- Pestañas ----------
function mostrar(cual){
  const cred = cual === 'credencial';
  $('vAvatar').hidden = cred; $('vCred').hidden = !cred;
  $('tAvatar').setAttribute('aria-selected', !cred); $('tAvatar').setAttribute('aria-pressed', !cred);
  $('tCred').setAttribute('aria-selected', cred); $('tCred').setAttribute('aria-pressed', cred);
  if(cred){ const url = retrato(); if(url) $('cFoto').src = url; else if(guardado.retrato) $('cFoto').src = guardado.retrato; }
  else requestAnimationFrame(encuadrar);
  try{ if((location.hash === '#credencial') !== cred) history.replaceState(null, '', cred ? '#credencial' : location.pathname); }catch{}
}
$('tAvatar').onclick = () => mostrar('avatar');
$('tCred').onclick = () => mostrar('credencial');

// ---------- Inicio ----------
pintarCintas(); pintarChips(); encuadrar();
$('carga').hidden = true;
mostrar(location.hash === '#credencial' ? 'credencial' : 'avatar');
const reloj = new THREE.Clock();
renderer.setAnimationLoop(() => {
  const dt = Math.min(reloj.getDelta(), 0.05);
  if($('vAvatar').hidden) return;
  mixer?.update(dt); pelo?.actualizar(dt);
  // la cámara se acerca o se aleja de a poco hasta el encuadre de la parte elegida
  const obj = encObjetivo();
  if(Math.abs(enc.y - obj.y) > 0.001 || Math.abs(enc.alto - obj.alto) > 0.001){
    const k = matchMedia('(prefers-reduced-motion: reduce)').matches ? 1 : 1 - Math.exp(-dt * 7);
    enc.y += (obj.y - enc.y) * k; enc.alto += (obj.alto - enc.alto) * k;
    encuadrar();
  }
  renderer.render(scene, camera);
});
window.__avatar = {colores:() => est.colores, est:() => est, root:() => avatar, retrato, mostrar, partes:() => [...cintas.children].map(b => b.dataset.p)};
