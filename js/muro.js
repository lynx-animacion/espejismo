// ESPEJISMO · Muro: parallax de la ciudad, feed (amigos + comunidad), me gusta y comentarios.
// Estilos en css/espejismo.css (compartido) y css/muro.css (propio de esta página).
// Las fotos de las cuentas reales vienen de la nube (js/nube.js); los posteos de ejemplo (js/datos.js) se muestran
// mientras haya pocas fotos reales (MIN_REALES). Me gusta y comentarios: en las fotos reales van a la cuenta;
// en las de ejemplo quedan en este navegador.
{
'use strict';

// ---------- Color de fondo: el que el usuario eligió para su loft ----------
const CLAVE_LOFT = 'espejismo-monoambiente-v1', CLAVE_MURO = 'espejismo-muro-v1';
const leer = (k) => { try{ return JSON.parse(localStorage.getItem(k) || 'null'); }catch{ return null; } };
const guardar = (k,v) => { try{ localStorage.setItem(k, JSON.stringify(v)); }catch{} };
const fondo = leer(CLAVE_LOFT)?.habitacion?.colorFondo;
if(typeof fondo === 'string' && /^#[0-9a-f]{6}$/i.test(fondo)){
  document.documentElement.style.setProperty('--fondo', fondo);
  // si el fondo ya es amarillo, el cielo pasa a cian para que se distingan
  const [r,g,b] = [1,3,5].map(i=>parseInt(fondo.slice(i,i+2),16));
  if(r>200 && g>170 && b<90) document.body.style.setProperty('--cielo', '#7fe3ee');
}

// ---------- Parallax: las capas de atrás se mueven más lento y se hunden tras el primer plano ----------
const capas = [...document.querySelectorAll('[data-vel]')].map(el => ({el, vel:+el.dataset.vel}));
const ciudad = document.querySelector('.ciudad');
const quieto = matchMedia('(prefers-reduced-motion: reduce)');
let pendiente = false;
function parallax(){
  pendiente = false;
  if(quieto.matches) return;
  const y = Math.min(scrollY, ciudad.offsetHeight + 100);
  for(const c of capas) c.el.style.transform = `translate3d(0,${(y*c.vel).toFixed(1)}px,0)`;
}
addEventListener('scroll', ()=>{ if(!pendiente){ pendiente = true; requestAnimationFrame(parallax); } }, {passive:true});
parallax();

// ---------- Datos de ejemplo (mismo formato que tendrá el servidor) ----------
const DATOS = window.ESPEJISMO.datos, {POSTEOS} = DATOS;   // datos de ejemplo: js/datos.js
// el nombre de cada autor lleva a su perfil (si tiene uno)
// insignias junto al nombre: crew (su stencil) y lugar en la ciudadela (el pin del mapa); cada una lleva al mapa
const insignias = (nombre, propio) => {
  const l = DATOS.insignias(propio ? 'vos' : nombre); if(!l.length) return '';
  return `<span class="insignias">${l.map(i => {
    const svg = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${i.icono.trazo ?? i.icono.relleno}" class="${i.icono.trazo ? 'trazo' : 'relleno'}"/></svg>`;
    const color = i.color ? ` style="--c:${i.color}"` : '';
    return i.url ? `<a class="insignia ${i.clase}" href="${i.url}" title="${esc(i.texto)} · ver en el mapa" aria-label="${esc(i.texto)}, ver en el mapa"${color}>${svg}</a>`
                 : `<span class="insignia ${i.clase}" title="${esc(i.texto)}" role="img" aria-label="${esc(i.texto)}"${color}>${svg}</span>`;
  }).join('')}</span>`;
};
// @usuario en un comentario lleva a su perfil (si existe)
const conMenciones = (t) => esc(t).replace(/@([a-z0-9._]+)/gi, (m, id) => { const id2 = id.replace(/[.]+$/, ''), url = DATOS.enlace(id2); return url ? `<a class="mencion" href="${url}">@${id2}</a>${id.slice(id2.length)}` : m; });
// tu @ si entraste con tu cuenta (los comentarios en fotos de ejemplo se guardan como "vos": con cuenta se muestra tu @)
const miArroba = () => window.ESPEJISMO.nube?.usuario || leer('espejismo-cuenta-v1')?.usuario || null;
const nombreCon = (nombre, propio, extra = '') => {
  if(propio && nombre === 'vos' && miArroba()) nombre = miArroba();
  const url = propio ? 'perfil.html' : DATOS.enlace(nombre);
  return url ? `<a class="autor" href="${url}">${esc(nombre)}${extra}</a>` : esc(nombre) + extra;
};
const PASOS = [
  {premio:50, titulo:'Diseñá tu avatar', texto:'Elegí pelo, ropa y colores.', enlace:'avatar.html', boton:'Ir al editor', listo:true},
  {premio:30, titulo:'Decorá tu loft', texto:'Poné al menos tres muebles.', enlace:'index.html', boton:'Ir a mi loft', listo:true},
];

// ---------- Estado del usuario (en el servidor será su cuenta) ----------
const est = Object.assign({meGusta:{}, comentarios:{}, sinAmigos:false, propios:[]}, leer(CLAVE_MURO) || {});
if(!Array.isArray(est.propios)) est.propios = [];
const persistir = () => guardar(CLAVE_MURO, est);
const MIN_REALES = 5;   // con menos fotos reales que esto, el muro se completa con las de ejemplo
let reales = [];        // fotos de la nube
let cargado = false;    // ya llegaron las fotos de la nube (antes, el muro en vivo no compara nada)
let soyAdmin = false;   // con cuenta admin: botones para borrar fotos y comentarios ajenos (la base lo comprueba igual)
const nubeAbierta = () => window.ESPEJISMO.nube?.sesion ? window.ESPEJISMO.nube : null;
function pedirCuenta(que){ toast(`Entrá con tu cuenta para ${que}.`); document.querySelector('.nube-btn')?.click(); }
// cuenta suspendida: no comenta ni da me gusta en ninguna foto (tampoco en las de ejemplo)
const suspendida = () => { const n = window.ESPEJISMO.nube; if(n?.sesion && n.suspendida){ toast(n.textoSuspension()); return true; } return false; };

// ---------- Utilidades ----------
const esc = (s) => String(s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const hace = (min) => min < 1 ? 'recién' : min < 60 ? `hace ${min} min` : min < 1440 ? `hace ${Math.round(min/60)} h` : `hace ${Math.round(min/1440)} d`;
const toastEl = document.getElementById('toast'); let tt;
const toast = (m) => { toastEl.textContent = m; toastEl.classList.add('on'); clearTimeout(tt); tt = setTimeout(()=>toastEl.classList.remove('on'), 2200); };
const SPLAT = 'M100 30c16 0 14 22 30 20s20-14 28-2-12 22 0 32 28 10 24 24-24 4-26 18 16 26 2 34-22-14-34-8-8 32-24 30-6-28-20-32-28 16-36 4 16-22 8-32-30-2-26-18 30-4 32-18-18-26-4-34 24 12 32 0-4-30 18-30z';
const ICON_GUSTA = `<svg viewBox="0 0 200 200" aria-hidden="true"><path class="gota" d="${SPLAT}" fill="none" stroke="currentColor" stroke-width="16" stroke-linejoin="round"/></svg>`;
const ICON_COMENTAR = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 5h16v11H9l-5 4z"/></svg>';

// Tus fotos, sacadas con el modo foto (js/foto.js)
const colorPropio = (typeof fondo === 'string' && /^#[0-9a-f]{6}$/i.test(fondo)) ? fondo : '#ff5a4e';
const perfil = leer('espejismo-perfil-v1') || {}, avatarGuardado = leer('espejismo-avatar-v1') || {};
const miNombre = (typeof perfil.nombre === 'string' && perfil.nombre.trim()) ? perfil.nombre.trim().slice(0,24) : 'vos';
const miRetrato = (typeof avatarGuardado.retrato === 'string' && /^(data:image\/png;base64,|https:\/\/)/.test(avatarGuardado.retrato)) ? avatarGuardado.retrato : null;
const propios = () => est.propios.filter(f => typeof f.foto === 'string' && f.foto.startsWith('data:image/')).map(f => ({
  id:f.id, autor:{nombre:miNombre, color:colorPropio, retrato:miRetrato}, amigo:true, propio:true, lugar:f.lugar || 'en su loft',
  hace:Math.max(0, Math.round((Date.now() - f.fecha)/60000)), foto:f.foto, alt:'Tu foto del loft',
  texto:f.texto || '', visibilidad:f.visibilidad === 'amigos' ? 'amigos' : 'publico', meGusta:0, comentarios:[]}));
let todos = [];
const gustaMio = (p) => p.nube ? !!p.meGustaMio : !!est.meGusta[p.id];
const meGustas = (p) => p.meGusta + (gustaMio(p) ? 1 : 0);
const comentariosDe = (p) => p.nube ? p.comentarios : [...p.comentarios, ...(est.comentarios[p.id] || [])];

// ---------- Render ----------
function posteo(p){
  const gusta = gustaMio(p), coms = comentariosDe(p);
  return `<article class="post panel" id="${esc(p.id)}" data-id="${esc(p.id)}">
  <div class="post-cab">
    <span class="ava" style="background:${esc(p.autor.color)}${p.autor.retrato ? ` url('${p.autor.retrato}') 50% 15%/cover` : ''}"></span>
    <div class="quien"><div class="linea-nombre"><b>${nombreCon(p.autor.nombre, p.propio, p.autor.oficial ? '<span class="oficial">oficial</span>' : '')}</b>${insignias(p.autor.nombre, p.propio)}</div><small>${esc(p.lugar)} · ${hace(p.hace)}</small></div>
    <span class="vis">${p.visibilidad === 'amigos' ? 'Solo amigos' : 'Público'}</span>${p.propio ? '<button class="borrar-post">Borrar</button>' : (p.nube && soyAdmin ? '<button class="borrar-post admin">Borrar (admin)</button>' : '')}${p.nube && !p.propio ? '<button class="denunciar-post">Denunciar</button>' : ''}
  </div>
  <img class="foto" src="${esc(p.foto)}" alt="${esc(p.alt)}" loading="lazy">
  ${p.texto ? `<p class="texto">${esc(p.texto)}</p>` : ''}
  <div class="acciones">
    <button class="megusta" aria-pressed="${gusta}">${ICON_GUSTA}<svg class="estallido" viewBox="0 0 200 200" aria-hidden="true"><path d="${SPLAT}" fill="currentColor"/><circle cx="16" cy="40" r="8" fill="currentColor"/><circle cx="186" cy="168" r="9" fill="currentColor"/></svg><span><b>${meGustas(p)}</b> me gusta</span></button>
    <button class="comentar" aria-expanded="false">${ICON_COMENTAR}<span>${coms.length ? `<b>${coms.length}</b> ${coms.length === 1 ? 'comentario' : 'comentarios'}` : 'Comentar'}</span></button>
  </div>
  <div class="comentarios" hidden></div>
</article>`;
}
function hilo(p){
  const coms = comentariosDe(p);
  // un solo nivel de respuestas: cada respuesta cuelga del comentario que abrió el hilo (resp = id de ese comentario)
  const ids = new Set(coms.map(c => c.id));
  const raices = coms.filter(c => !c.resp), respuestasDe = (id) => coms.filter(c => c.resp === id);
  // si borraste un comentario tuyo que tenía respuestas, el hilo queda con un aviso en su lugar
  const huerfanos = [...new Set(coms.filter(c => c.resp && !ids.has(c.resp)).map(c => c.resp))];
  const item = (c) => `<li data-c="${esc(c.id)}"><b>${nombreCon(c.autor, c.propio)}</b><p>${conMenciones(c.texto)}</p>
    <div class="acc-com"><button class="responder" data-c="${esc(c.id)}" data-raiz="${esc(c.resp ?? c.id)}" data-autor="${esc(c.propio ? '' : c.autor)}">Responder</button>${(c.propio || (p.nube && p.propio)) ? `<button class="borrar-com" data-c="${esc(c.id)}">Borrar</button>` : (p.nube && soyAdmin ? `<button class="borrar-com admin" data-c="${esc(c.id)}">Borrar (admin)</button>` : '')}${c.nube && !c.propio ? `<button class="denunciar-com" data-c="${esc(c.id)}" data-autor="${esc(c.autor)}">Denunciar</button>` : ''}</div></li>`;
  const conResp = (raiz, cab) => { const r = respuestasDe(raiz); return cab.replace(/<\/li>$/, '') + (r.length ? `<ul class="respuestas">${r.map(item).join('')}</ul>` : '') + '</li>'; };
  const lista = [...raices.map(c => conResp(c.id, item(c))), ...huerfanos.map(id => conResp(id, `<li class="borrado"><p>Comentario borrado</p></li>`))];
  return (lista.length ? `<ul>${lista.join('')}</ul>` : '<p class="vacio">Todavía no hay comentarios. Sé el primero.</p>')
    + `<form class="comentar-form"><div class="respondiendo" hidden><span></span><button type="button" class="cancelar-resp" aria-label="Cancelar respuesta">✕</button></div>`
    + `<input name="t" maxlength="280" autocomplete="off" aria-label="Escribí un comentario" placeholder="Escribí un comentario"><button class="primario">Enviar</button></form>`;
}
// con cuenta: los objetivos de primeros pasos de la base (supabase/12_clicks.sql), en orden, los que te faltan
const PASOS_CUENTA = [
  {id:'avatar', premio:50, titulo:'Diseñá tu avatar', texto:'Elegí pelo, ropa y colores, y guardalo.', enlace:'avatar.html', boton:'Ir al editor'},
  {id:'credencial', premio:30, titulo:'Completá tu credencial', texto:'Tu nombre y tu fecha de nacimiento.', enlace:'avatar.html#credencial', boton:'Ir a la credencial'},
  {id:'loft', premio:30, titulo:'Decorá tu loft', texto:'Poné al menos tres muebles.', enlace:'index.html', boton:'Ir a mi loft'},
  {id:'foto', premio:50, titulo:'Publicá tu primera foto', texto:'Desde tu loft, con el modo foto.', enlace:'index.html', boton:'Sacar una foto'},
  {id:'amigo', premio:30, titulo:'Agregá a tu primer amigo', texto:'Buscá gente por @, nombre o crew.', enlace:'gente.html', boton:'Buscar gente'},
];
const pasosQueFaltan = () => {
  const n = window.ESPEJISMO.nube, c = n?.sesion && n.clicks;
  if(!c) return null;
  return PASOS_CUENTA.filter(p => !c.logros.includes(p.id)).map(p => ({...p, premio:n.premio('logro:' + p.id) ?? p.premio, listo:true}));
};
addEventListener('espejismo-clicks', () => { if(typeof armar === 'function' && document.getElementById('posteos').childElementCount) armar(); });
const paso = (s) => !s ? '' : `<aside class="paso panel"><div class="premio"><span>+${s.premio}</span><small>clicks</small></div><div><b>${esc(s.titulo)}</b><p>${esc(s.texto)}</p></div>${s.listo ? `<a class="boton" href="${s.enlace}" style="background:var(--blanco)">${esc(s.boton)}</a>` : `<button disabled>${esc(s.boton)}</button>`}</aside>`;

// Comunidad: mezcla de recientes y populares (puntaje que decae con las horas)
const puntaje = (p) => meGustas(p) / Math.pow(p.hace/60 + 2, 1.5);

function armar(){
  const ejemplos = reales.length >= MIN_REALES ? [] : POSTEOS;
  const realesOtros = reales.filter(p => !p.propio);
  const mios = [...propios(), ...reales.filter(p => p.propio)];
  todos = [...mios, ...realesOtros, ...ejemplos];
  document.querySelector('.publicar').hidden = mios.length > 0;
  for(const p of [...ejemplos, ...realesOtros]) p.amigo = DATOS.esAmigo(p.autor.nombre);
  const deAmigos = est.sinAmigos ? [] : [...realesOtros, ...ejemplos].filter(p=>p.amigo);
  const amigos = [...mios, ...deAmigos].sort((a,b)=>a.hace-b.hace);
  // las fotos reales van antes que las de ejemplo (si no, una foto nueva quedaría debajo de los me gusta inventados)
  const porPuntaje = (l) => l.filter(p=>!p.amigo && p.visibilidad==='publico').sort((a,b)=>puntaje(b)-puntaje(a));
  const comunidad = [...porPuntaje(realesOtros), ...porPuntaje(ejemplos)];
  let html = '';
  const faltan = pasosQueFaltan();   // null sin cuenta: los pasos de ejemplo de siempre
  if(deAmigos.length){
    html += '<h2 class="etiqueta">De tus amigos</h2>' + amigos.map(posteo).join('');
  } else {
    if(mios.length) html += '<h2 class="etiqueta">Tus fotos</h2>' + mios.map(posteo).join('');
    html += `<div class="solo panel"><b>Todavía no seguís a nadie</b><p>Mientras tanto, mirá lo que pasa en la ciudadela. Cuando agregues amigos, sus fotos aparecen primero.</p><a class="boton primario" href="gente.html">Buscar gente</a></div>`;
    html += paso(faltan ? faltan[0] : avatarGuardado.premiado ? PASOS[1] : PASOS[0]);
  }
  html += '<h2 class="etiqueta">En la ciudadela</h2>';
  const pasoAvatar = avatarGuardado.premiado ? PASOS[1] : PASOS[0];
  comunidad.forEach((p,i) => { html += posteo(p); if(i===0) html += paso(faltan ? faltan[deAmigos.length ? 0 : 1] : est.sinAmigos ? PASOS[1] : pasoAvatar); });
  document.getElementById('posteos').innerHTML = html;
  document.getElementById('conAmigos').setAttribute('aria-pressed', !est.sinAmigos);
  document.getElementById('sinAmigos').setAttribute('aria-pressed', est.sinAmigos);
}

// ---------- Interacción ----------
function cancelarRespuesta(form){
  if(!form?.dataset.resp) return;
  delete form.dataset.resp;
  form.querySelector('.respondiendo').hidden = true;
  const input = form.elements.t; input.value = input.value.replace(/^@\S+\s*/, ''); input.placeholder = 'Escribí un comentario';
}
document.getElementById('posteos').addEventListener('keydown', e => { if(e.key === 'Escape' && e.target.closest('.comentar-form')) cancelarRespuesta(e.target.closest('.comentar-form')); });
function actualizarHilo(art, p){
  art.querySelector('.comentarios').innerHTML = hilo(p);
  const n = comentariosDe(p).length;
  art.querySelector('.comentar span').innerHTML = n ? `<b>${n}</b> ${n === 1 ? 'comentario' : 'comentarios'}` : 'Comentar';
}
const porId = (id) => todos.find(p=>p.id===id);
document.getElementById('posteos').addEventListener('click', e => {
  const art = e.target.closest('.post'); if(!art) return;
  const p = porId(art.dataset.id);
  const bGusta = e.target.closest('.megusta');
  if(bGusta){
    if(suspendida()) return;
    const pintar = () => { bGusta.setAttribute('aria-pressed', gustaMio(p)); bGusta.querySelector('span b').textContent = meGustas(p); };
    if(p.nube){
      const nube = nubeAbierta(); if(!nube){ pedirCuenta('dar me gusta'); return; }
      p.meGustaMio = !p.meGustaMio; pintar();
      nube.meGusta(p.id, p.meGustaMio).then(ok => { if(!ok){ p.meGustaMio = !p.meGustaMio; pintar(); toast(nube.motivo('No se pudo guardar el me gusta.')); } });
    }else{
      est.meGusta[p.id] = !est.meGusta[p.id]; if(!est.meGusta[p.id]) delete est.meGusta[p.id];
      persistir(); pintar();
    }
    if(gustaMio(p)){ bGusta.classList.remove('pop'); void bGusta.offsetWidth; bGusta.classList.add('pop'); }
    return;
  }
  const bCom = e.target.closest('.comentar');
  if(bCom){
    const box = art.querySelector('.comentarios'), abrir = box.hidden;
    if(abrir) box.innerHTML = hilo(p);
    box.hidden = !abrir; bCom.setAttribute('aria-expanded', abrir); bCom.classList.remove('hay-nuevos');
    if(abrir) box.querySelector('input').focus({preventScroll:true});
    return;
  }
  // denunciar (solo fotos y comentarios de cuentas reales; los de ejemplo no son de nadie)
  if(e.target.closest('.denunciar-post')){ window.ESPEJISMO.nube?.denunciar({tipo:'posteo', objetivo:p.id, que:`Vas a denunciar una foto de @${p.autor.nombre}`}); return; }
  const bDen = e.target.closest('.denunciar-com');
  if(bDen){ window.ESPEJISMO.nube?.denunciar({tipo:'comentario', objetivo:bDen.dataset.c, que:`Vas a denunciar un comentario de @${bDen.dataset.autor}`}); return; }
  const bPost = e.target.closest('.borrar-post');
  if(bPost){
    if(!bPost.dataset.seguro){ bPost.dataset.seguro = '1'; bPost.textContent = '¿Seguro?'; return; }
    if(p.nube && !p.propio){   // admin
      bPost.disabled = true;
      nubeAbierta()?.adminBorrarPosteo(p.id).then(r => {
        if(r.error){ bPost.disabled = false; toast(r.error); return; }
        reales = reales.filter(x => x.id !== p.id); armar(); toast('Foto borrada (admin)');
      });
      return;
    }
    if(p.nube){
      bPost.disabled = true;
      nubeAbierta()?.borrarPosteo(p.id).then(ok => {
        if(!ok){ bPost.disabled = false; toast('No se pudo borrar. Probá de nuevo.'); return; }
        reales = reales.filter(x => x.id !== p.id); armar(); toast('Foto borrada');
      });
      return;
    }
    est.propios = est.propios.filter(f => f.id !== p.id); delete est.meGusta[p.id]; delete est.comentarios[p.id];
    persistir(); armar(); toast('Foto borrada'); return;
  }
  const bBorrar = e.target.closest('.borrar-com');
  if(bBorrar){
    const cid = bBorrar.dataset.c;
    if(p.nube && bBorrar.classList.contains('admin')){
      bBorrar.disabled = true;
      nubeAbierta()?.admin('borrar_comentario', {comentario:cid}).then(r => {
        if(r.error){ bBorrar.disabled = false; toast(r.error); return; }
        p.comentarios = p.comentarios.filter(c => c.id !== cid); actualizarHilo(art, p); toast('Comentario borrado (admin)');
      });
      return;
    }
    if(p.nube){
      bBorrar.disabled = true;
      nubeAbierta()?.borrarComentario(cid).then(ok => {
        if(!ok){ bBorrar.disabled = false; toast('No se pudo borrar. Probá de nuevo.'); return; }
        p.comentarios = p.comentarios.filter(c => c.id !== cid); actualizarHilo(art, p); toast('Comentario borrado');
      });
      return;
    }
    est.comentarios[p.id] = (est.comentarios[p.id] || []).filter(c => c.id !== cid);
    persistir(); actualizarHilo(art, p); toast('Comentario borrado'); return;
  }
  // Responder: el formulario pasa a responder ese hilo, con la mención ya escrita
  const bResp = e.target.closest('.responder');
  if(bResp){
    const form = art.querySelector('.comentar-form'), aviso = form.querySelector('.respondiendo'), input = form.elements.t;
    form.dataset.resp = bResp.dataset.raiz;
    aviso.hidden = false;
    aviso.querySelector('span').textContent = bResp.dataset.autor ? `Respondiendo a @${bResp.dataset.autor}` : 'Respondiendo a tu comentario';
    const mencion = bResp.dataset.autor ? '@' + bResp.dataset.autor + ' ' : '';
    if(mencion && !input.value.startsWith(mencion)) input.value = mencion + input.value.replace(/^@\S+\s*/, '');
    input.placeholder = 'Escribí tu respuesta';
    input.focus({preventScroll:true}); input.setSelectionRange(input.value.length, input.value.length);
    return;
  }
  if(e.target.closest('.cancelar-resp')){ cancelarRespuesta(art.querySelector('.comentar-form')); return; }
});
document.getElementById('posteos').addEventListener('submit', async e => {
  e.preventDefault();
  const art = e.target.closest('.post'), p = porId(art.dataset.id), input = e.target.elements.t;
  const texto = input.value.trim(); if(!texto) return;
  if(suspendida()) return;
  const resp = e.target.dataset.resp || undefined;
  if(p.nube){
    const nube = nubeAbierta(); if(!nube){ pedirCuenta('comentar'); return; }
    const boton = e.target.querySelector('button.primario'); boton.disabled = true;
    const id = await nube.comentar(p.id, texto, resp);
    boton.disabled = false;
    if(!id){ toast(nube.motivo('No se pudo enviar el comentario. Probá de nuevo.')); return; }
    p.comentarios.push({id, autor:nube.usuario || 'vos', texto, propio:true, nube:true, ...(resp ? {resp} : {})});
    actualizarHilo(art, p);
    art.querySelector('.comentarios input').focus({preventScroll:true});
    return;
  }
  (est.comentarios[p.id] ||= []).push({id:'u'+Date.now().toString(36), autor:'vos', texto, propio:true, ...(resp ? {resp} : {})});
  persistir();
  actualizarHilo(art, p);
  art.querySelector('.comentarios input').focus({preventScroll:true});
});
document.getElementById('conAmigos').onclick = () => { est.sinAmigos = false; persistir(); armar(); };
document.getElementById('sinAmigos').onclick = () => { est.sinAmigos = true; persistir(); armar(); };

const irAlHash = () => { if(location.hash.length > 1){ const el = document.getElementById(decodeURIComponent(location.hash.slice(1))); if(el){ setTimeout(() => el.scrollIntoView({block:'start'}), 60); return true; } } return false; };
armar();
const enHash = irAlHash();
// las fotos de la nube llegan después: se rearma el muro con ellas
(async () => {
  const nube = await Promise.race([window.ESPEJISMO.nubeLista || null, new Promise(r => setTimeout(() => r(null), 6000))]);
  const [lista, lugares] = await Promise.all([nube?.muro(), nube?.lugares()]);
  if(!lista) return;
  for(const p of lista){ DATOS.registrar(p.autor.nombre, {crew:p.autor.crew}); for(const c of p.comentarios) DATOS.registrar(c.autor); }
  // el lugar de cada cuenta en la ciudadela, para su insignia junto al nombre (también el tuyo)
  for(const l of lugares || []) if(l.duenio) DATOS.registrar(l.duenio, {lugar:{id:l.id, nombre:l.nombre, tipo:l.tipo}});
  reales = lista; cargado = true;
  soyAdmin = await nube.esAdmin();
  const y = scrollY; armar(); if(enHash || !irAlHash()) scrollTo(0, y);
})();

// ---------- En vivo (supabase/17_muro_en_vivo.sql) ----------
// Fotos nuevas, comentarios y me gusta llegan solos: Realtime avisa y el muro vuelve a leer las fotos que tiene a la vista.
// Lo que estás escribiendo en un comentario no se pierde. Las fotos nuevas no se meten de golpe: aparece un botón arriba.
// Además revisa cada minuto (y al volver a la pestaña), para lo que Realtime no avisa (me gusta que se sacan).
let esperaVivo, refrescando = false, otraVez = false, ultimaLista = null;
const bNuevas = document.createElement('button');
bNuevas.className = 'hay-nuevas'; bNuevas.type = 'button'; bNuevas.hidden = true;
document.getElementById('posteos').before(bNuevas);
bNuevas.onclick = () => {
  if(ultimaLista) reales = ultimaLista;
  bNuevas.hidden = true; armar();
  document.getElementById('posteos').scrollIntoView({block:'start', behavior:quieto.matches ? 'auto' : 'smooth'});
};
const firmaComs = (p) => p.comentarios.map(c => c.id + '·' + c.texto).join('|');
// vuelve a dibujar el hilo sin perder lo que estabas escribiendo ni a quién respondías
function rehacerHilo(art, p, antes){
  const f = art.querySelector('.comentar-form'), inp = f?.elements.t;
  const guardado = f && {v:inp.value, resp:f.dataset.resp, rh:f.querySelector('.respondiendo').hidden, rt:f.querySelector('.respondiendo span').textContent,
    ph:inp.placeholder, foco:document.activeElement === inp, sel:[inp.selectionStart, inp.selectionEnd]};
  actualizarHilo(art, p);
  if(guardado){
    const g = art.querySelector('.comentar-form'), i = g.elements.t;
    i.value = guardado.v; i.placeholder = guardado.ph;
    if(guardado.resp){ g.dataset.resp = guardado.resp; g.querySelector('.respondiendo').hidden = guardado.rh; g.querySelector('.respondiendo span').textContent = guardado.rt; }
    if(guardado.foco){ i.focus({preventScroll:true}); try{ i.setSelectionRange(...guardado.sel); }catch{} }
  }
  art.querySelectorAll('.comentarios li[data-c]').forEach(li => { if(!antes.has(li.dataset.c) && !p.comentarios.find(c => c.id === li.dataset.c)?.propio) li.classList.add('nuevo'); });
}
async function refrescar(){
  const nube = window.ESPEJISMO.nube; if(!nube?.muro || !cargado) return;
  if(refrescando){ otraVez = true; return; }
  refrescando = true;
  try{
    const lista = await nube.muro(); if(!lista) return;
    for(const p of lista){ DATOS.registrar(p.autor.nombre, {crew:p.autor.crew}); for(const c of p.comentarios) DATOS.registrar(c.autor); }
    const enLista = new Set(lista.map(p => p.id));
    for(const n of lista){
      const p = reales.find(r => r.id === n.id); if(!p) continue;
      const comsAntes = firmaComs(p), idsAntes = new Set(p.comentarios.map(c => c.id)), gustaAntes = p.meGusta + '/' + p.meGustaMio;
      Object.assign(p, {comentarios:n.comentarios, meGusta:n.meGusta, meGustaMio:n.meGustaMio, hace:n.hace});
      const art = document.getElementById(p.id); if(!art) continue;
      if(p.meGusta + '/' + p.meGustaMio !== gustaAntes){
        const b = art.querySelector('.megusta'); b.setAttribute('aria-pressed', gustaMio(p)); b.querySelector('span b').textContent = meGustas(p);
      }
      if(firmaComs(p) !== comsAntes){
        if(!art.querySelector('.comentarios').hidden) rehacerHilo(art, p, idsAntes);
        else{
          const n2 = p.comentarios.length, b = art.querySelector('.comentar');
          b.querySelector('span').innerHTML = n2 ? `<b>${n2}</b> ${n2 === 1 ? 'comentario' : 'comentarios'}` : 'Comentar';
          if(p.comentarios.some(c => !idsAntes.has(c.id) && !c.propio)) b.classList.add('hay-nuevos');
        }
      }
    }
    // fotos que se borraron (solo si la lista trae todo, si no podrían ser más viejas que el límite)
    if(lista.length < 60) for(const p of reales.filter(r => !enLista.has(r.id))){ document.getElementById(p.id)?.remove(); }
    if(lista.length < 60) reales = reales.filter(r => enLista.has(r.id));
    const nuevas = lista.filter(p => !reales.some(r => r.id === p.id));
    ultimaLista = lista;
    bNuevas.hidden = !nuevas.length;
    if(nuevas.length) bNuevas.textContent = nuevas.length === 1 ? (nuevas[0].propio ? 'Tu foto nueva · Ver' : '1 foto nueva · Ver') : `${nuevas.length} fotos nuevas · Ver`;
  }finally{
    refrescando = false;
    if(otraVez){ otraVez = false; setTimeout(refrescar, 300); }
  }
}
const pedirRefresco = () => { clearTimeout(esperaVivo); esperaVivo = setTimeout(refrescar, 700); };
(async () => {
  const nube = await Promise.race([window.ESPEJISMO.nubeLista || null, new Promise(r => setTimeout(() => r(null), 6000))]);
  if(!nube?.escucharMuro) return;
  nube.escucharMuro(pedirRefresco);
  setInterval(() => { if(document.visibilityState === 'visible') refrescar(); }, 60000);
  document.addEventListener('visibilitychange', () => { if(document.visibilityState === 'visible') pedirRefresco(); });
})();
window.__muro = {est, POSTEOS, armar, reales:() => reales, refrescar};
}
