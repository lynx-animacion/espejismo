// ESPEJISMO · Perfil público: cómo te ven desde afuera.
// perfil.html?u=mora.k muestra a otra persona (datos de ejemplo en js/datos.js);
// perfil.html sin nada muestra el tuyo, con lo que guardaste en este navegador.
// perfil.html?u=usuario de una cuenta real se busca en la nube (js/nube.js, Supabase).
// Estilos en css/espejismo.css (compartido) y css/perfil.css.
(async () => {
'use strict';
const DATOS = window.ESPEJISMO.datos;
const $ = (id) => document.getElementById(id);
const leer = (k) => { try{ return JSON.parse(localStorage.getItem(k) || 'null'); }catch{ return null; } };
const esc = (s) => String(s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const HEX = /^#[0-9a-f]{6}$/i;
const toastEl = $('toast'); let tt;
const toast = (m) => { toastEl.textContent = m; toastEl.classList.add('on'); clearTimeout(tt); tt = setTimeout(() => toastEl.classList.remove('on'), 2400); };
const fin = (s) => /[.!?]$/.test(s) ? s : s + '.';   // sin doble punto si el nombre ya termina en punto
const miles = (n) => Number(n).toLocaleString('es-AR');

function edadDe(iso){
  if(!/^\d{4}-\d{2}-\d{2}$/.test(iso || '')) return null;
  const [a,m,d] = iso.split('-').map(Number), hoy = new Date();
  let e = hoy.getFullYear() - a; if(hoy.getMonth()+1 < m || (hoy.getMonth()+1 === m && hoy.getDate() < d)) e--;
  return e;
}

// ---------- ¿De quién es el perfil? ----------
const pedido = new URLSearchParams(location.search).get('u');
let otro = pedido ? DATOS.usuario(pedido) : null;
if(pedido && !otro){
  // no es de los de ejemplo: se busca en las cuentas reales (si la nube no contesta en unos segundos, se sigue sin ella)
  const nube = await Promise.race([window.ESPEJISMO.nubeLista || null, new Promise(r => setTimeout(() => r(null), 6000))]);
  const [f, l] = await Promise.all([nube?.perfilPublico(pedido), nube?.loftPublico(pedido)]);
  if(f) otro = {
    id:f.usuario, nombre:(f.nombre || '').trim() || '@' + f.usuario, real:true,
    color:HEX.test(l?.datos?.habitacion?.colorFondo || '') ? l.datos.habitacion.colorFondo : '#ff5a4e',
    pronombres:f.pronombres || '', edad:f.edad ?? null, crew:f.crew || '', barrio:f.barrio || '', frase:f.frase || '', numero:f.numero || '',
    retrato:f.retrato_url || null, portada:l?.portada_url || null,
    loft:{nombre:'', objetos:l?.datos?.objetos?.length ?? 0, visitas:l ? l.visitas : null, datos:l?.datos ?? null},
    sinLoft:!l?.datos, lugar:null, amigos:null,
  };
}
const propio = !otro;
// tu propio perfil abierto con tu @ (perfil.html?u=tu.usuario, desde el muro o desde Gente): se ve como lo ven los demás,
// pero sin "Agregar a amigos" ni "Mencionar", y la puerta lleva a tu loft
const soyYo = !!otro?.real && otro.id === leer('espejismo-cuenta-v1')?.usuario;

// Tu perfil se arma con lo que guardaste: credencial, avatar, loft, portada y tus fotos
function miPerfil(){
  const cred = leer('espejismo-perfil-v1') || {}, av = leer('espejismo-avatar-v1') || {};
  const loft = leer('espejismo-monoambiente-v1'), portada = leer('espejismo-portada-v1');
  const muro = leer('espejismo-muro-v1') || {}, ciu = leer('espejismo-ciudadela-v1') || {};
  const fondo = HEX.test(loft?.habitacion?.colorFondo || '') ? loft.habitacion.colorFondo : '#ff5a4e';
  const lugar = Array.isArray(ciu.creados) && ciu.creados[0] ? {id:ciu.creados[0].id, nombre:ciu.creados[0].nombre, tipo:ciu.creados[0].tipo} : null;
  return {
    id:'vos', nombre:(cred.nombre || '').trim() || 'Sin nombre todavía', color:fondo,
    pronombres:cred.pronombres || '', edad:cred.mostrarEdad ? edadDe(cred.nacimiento) : null,   // la fecha de nacimiento nunca se muestra
    crew:cred.crew || '', barrio:cred.barrio || '', frase:cred.frase || '', numero:cred.numero || '',
    retrato:typeof av.retrato === 'string' && /^(data:image\/|https:\/\/)/.test(av.retrato) ? av.retrato : null,
    portada:typeof portada?.url === 'string' && portada.url.startsWith('data:image/') ? portada.url : null,
    loft:{nombre:'', objetos:loft?.objetos?.length ?? 0, visitas:null},
    lugar, amigos:null,
    posts:(Array.isArray(muro.propios) ? muro.propios : []).filter(f => typeof f.foto === 'string' && f.foto.startsWith('data:image/'))
      .map(f => ({foto:f.foto, texto:f.texto || '', meGusta:0, alt:'Tu foto'})),
  };
}
const u = otro ? Object.assign({posts:DATOS.postsDe(otro.id)}, otro) : miPerfil();
if(otro?.real) DATOS.registrar(otro.id, {crew:otro.crew});
// fotos de la cuenta (del perfil que mirás, o las tuyas si entraste): se suman antes que las de este navegador
{
  const nube = await Promise.race([window.ESPEJISMO.nubeLista || null, new Promise(r => setTimeout(() => r(null), 6000))]);
  const quien = otro?.real ? otro.id : (!otro && nube?.usuario ? nube.usuario : null);
  const [deLaCuenta, lugares] = quien ? await Promise.all([nube.posteosDe(quien), nube.lugares()]) : [null, null];
  if(deLaCuenta?.length) u.posts = [...deLaCuenta.map(p => ({foto:p.foto, texto:p.texto, alt:p.alt, id:p.id})), ...u.posts];
  // su lugar en la ciudadela: el de la cuenta (el que se abre con cuenta vive en la nube, no en este navegador)
  // si la cuenta ya no tiene lugar (lo soltó o lo cerró un admin), no se muestra ninguno, tampoco uno viejo de este navegador
  if(lugares){ const suyo = lugares.find(l => l.duenio === quien); u.lugar = suyo ? {id:suyo.id, nombre:suyo.nombre, tipo:suyo.tipo} : null; }
  else if(quien) u.lugar = null;
}
if(pedido && !otro) setTimeout(() => toast('Ese perfil no existe. Te mostramos el tuyo.'), 300);

// ---------- La puerta ----------
document.documentElement.style.setProperty('--fondo', HEX.test(otro?.loft?.datos?.habitacion?.colorFondo || '') ? otro.loft.datos.habitacion.colorFondo : u.color);
document.title = propio ? 'Espejismo · Tu perfil' : `Espejismo · ${u.nombre} (@${u.id})`;
if(propio) document.querySelector('.yo')?.setAttribute('aria-current', 'page');

const portada = $('portada');
if(u.portada){ portada.src = u.portada; portada.alt = propio ? 'Tu loft visto entero' : `El loft de ${u.nombre}, visto entero`; }
else portada.hidden = true;   // sin portada todavía: queda el color de fondo del loft

$('etiqueta').textContent = propio || soyYo ? 'Así ven tu puerta' : 'Estás en la puerta de';
$('titulo').innerHTML = propio ? 'Tu<br>loft' : `El loft<br>de ${esc(u.nombre)}`;
const datosLoft = [
  u.loft.nombre && `“${u.loft.nombre}”`,
  `${u.loft.objetos} ${u.loft.objetos === 1 ? 'objeto' : 'objetos'}`,
  u.loft.visitas != null && `${miles(u.loft.visitas)} ${u.loft.visitas === 1 ? "visita" : "visitas"}`,
  (otro ? otro.loft.datos?.habitacion?.musica : leer('espejismo-monoambiente-v1')?.habitacion?.musica) && '♪ Con música',
].filter(Boolean);
$('datosLoft').innerHTML = otro?.sinLoft ? `<span>${soyYo ? 'Todavía no armaste tu loft' : 'Todavía no armó su loft'}</span>` : datosLoft.map(d => `<span>${esc(d)}</span>`).join('');

const bEntrar = $('bEntrar');
if(otro?.sinLoft && !soyYo) bEntrar.style.display = 'none';
else if(otro && !soyYo){ bEntrar.href = 'index.html?visita=' + encodeURIComponent(u.id); bEntrar.querySelector('span').textContent = 'Tocar timbre'; }
else if(soyYo){ bEntrar.href = 'index.html'; bEntrar.querySelector('span').textContent = otro.sinLoft ? 'Decorar tu loft' : 'Entrar'; }
else { bEntrar.href = 'index.html'; bEntrar.querySelector('span').textContent = u.loft.objetos ? 'Entrar' : 'Decorar tu loft'; }

// ---------- La ficha ----------
const retrato = $('retrato');
if(u.retrato){ retrato.src = u.retrato; retrato.alt = `Retrato de ${u.nombre}`; }
else retrato.classList.add('vacio');
retrato.style.background = u.color;

$('nombre').innerHTML = esc(u.nombre) + (u.oficial ? ' <span class="oficial">oficial</span>' : '');
const miArroba = leer('espejismo-cuenta-v1')?.usuario;
$('linea').textContent = [otro ? '@' + u.id : (miArroba ? '@' + miArroba : null), u.pronombres, u.edad != null ? `${u.edad} años` : null, u.numero ? 'Nº\u00a0' + u.numero : null].filter(Boolean).join(' · ');
if(u.crew){ $('crew').hidden = false; $('crew').textContent = 'Crew ' + u.crew; }
if(u.frase){ $('frase').hidden = false; $('frase').textContent = `“${u.frase}”`; }

// Acciones: con otra persona, agregar y mencionar; en tu perfil, editar
function pintarAcciones(){
  if(propio || soyYo){
    $('acciones').innerHTML = `<a class="boton primario" href="avatar.html">Editar avatar</a><a class="boton" href="avatar.html#credencial">Editar credencial</a>`;
    return;
  }
  const amigo = DATOS.esAmigo(u.id);
  // las dos acciones de siempre, grandes; bloquear, denunciar y moderar, chicas abajo (se usan poco y no conviene tocarlas sin querer)
  const chicas = (otro?.real && window.ESPEJISMO.nube?.sesion ? '<button id="bBloquear">Bloquear</button>' : '')   // los de ejemplo no se bloquean
    + (otro?.real ? '<button id="bDenunciar">Denunciar</button>' : '')
    + (otro?.real && soyAdmin ? `<a href="admin.html?u=${encodeURIComponent(u.id)}">Moderar</a>` : '');
  $('acciones').innerHTML = `<button id="bAmigo" class="${amigo ? '' : 'primario'}" aria-pressed="${amigo}">${amigo ? '✓ Son amigos' : '+ Agregar a amigos'}</button><button id="bMencionar">Mencionar</button>`
    + (chicas ? `<div class="acciones-chicas">${chicas}</div>` : '');
}
let soyAdmin = false;
pintarAcciones();
window.ESPEJISMO.nubeLista?.then(async n => { if(otro?.real && await n?.esAdmin()){ soyAdmin = true; pintarAcciones(); } });
$('acciones').addEventListener('click', async e => {
  if(e.target.closest('#bAmigo')){
    const ahora = !DATOS.esAmigo(u.id);
    if(otro?.real && !window.ESPEJISMO.nube?.sesion){ toast('Entrá con tu cuenta para agregar amigos.'); document.querySelector('.nube-btn')?.click(); return; }
    if(otro?.real && window.ESPEJISMO.nube.suspendida && ahora){ toast(window.ESPEJISMO.nube.textoSuspension()); return; }
    if(!(await DATOS.setAmigo(u.id, ahora))){ toast(window.ESPEJISMO.nube?.motivo('No se pudo guardar. Probá de nuevo en un rato.') ?? 'No se pudo guardar.'); return; }
    pintarAcciones();
    toast(ahora ? `Agregaste a ${u.nombre} a tus amigos: sus fotos aparecen en "De tus amigos".` : fin(`Ya no son amigos con ${u.nombre}`));
  }
  if(e.target.closest('#bDenunciar')){ window.ESPEJISMO.nube?.denunciar({tipo:'cuenta', objetivo:u.id, que:`Vas a denunciar la cuenta @${u.id}`}); return; }
  const bB = e.target.closest('#bBloquear');
  if(bB){
    if(!bB.dataset.seguro){ bB.dataset.seguro = '1'; bB.textContent = '¿Seguro? Bloquear'; return; }
    bB.disabled = true;
    if(!(await window.ESPEJISMO.nube.bloquear(u.id, true))){ bB.disabled = false; toast(window.ESPEJISMO.nube.motivo('No se pudo bloquear. Probá de nuevo en un rato.')); return; }
    toast(`Bloqueaste a @${u.id}. Lo deshacés desde tu cuenta.`);
    setTimeout(() => { location.href = 'muro.html'; }, 1600);
    return;
  }
  if(e.target.closest('#bMencionar')){
    try{ await navigator.clipboard.writeText('@' + u.id); toast(`Copiaste @${u.id}: pegalo en un comentario${otro?.real ? ' y le llega un aviso' : ''}.`); }
    catch{ toast(`Escribí @${u.id} en un comentario para mencionarle.`); }
  }
});

// Datos: barrio, lugar en la ciudadela y amigos
const filas = [];
if(u.barrio) filas.push(['Vive en', esc(u.barrio)]);
if(u.lugar) filas.push([propio ? 'Tu lugar en la ciudadela' : 'Su lugar en la ciudadela',
  `${u.lugar.tipo ? esc(({bar:'Bar', disco:'Discoteca', publico:'Espacio público'})[u.lugar.tipo] || u.lugar.tipo) + ' ' : ''}“${esc(u.lugar.nombre)}” <a href="ciudadela.html#${encodeURIComponent(u.lugar.id)}">ver en el mapa</a>`]);
if(u.amigos != null) filas.push(['Amigos', miles(u.amigos)]);
if(propio && !u.barrio && !u.frase) filas.push(['Credencial', 'Todavía está vacía. <a href="avatar.html#credencial">Completala</a> para que te conozcan.']);
$('info').innerHTML = filas.map(([k,v]) => `<div><dt>${esc(k)}</dt><dd>${v}</dd></div>`).join('');
$('info').hidden = !filas.length;

// Publicaciones
$('verMuro').hidden = !u.posts.length;
$('pubs').innerHTML = u.posts.length
  ? u.posts.slice(0, 6).map(p => `<figure>${p.id ? `<a href="muro.html#${encodeURIComponent(p.id)}">` : ''}<img src="${esc(p.foto)}" alt="${esc(p.alt || '')}" loading="lazy">${p.id ? '</a>' : ''}<figcaption>${p.texto ? esc(p.texto) : '&nbsp;'}</figcaption></figure>`).join('')
  : `<p class="vacio">${propio ? 'Todavía no publicaste fotos. Sacá una desde tu loft con el modo foto.' : 'Todavía no publicó fotos.'}</p>`;

window.__perfil = {u, propio};
})();
