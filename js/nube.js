// ESPEJISMO · la nube (Supabase): cuenta, login con enlace mágico y sincronización del perfil y del loft.
// Se carga como módulo en todas las páginas. El resto del sitio sigue leyendo y guardando en el navegador
// (localStorage) como siempre; este archivo:
//   · al entrar, baja tu perfil de la cuenta al navegador (o, la primera vez, sube lo que ya tenías armado);
//   · cuando guardás el avatar o la credencial, lo sube (avatar.js llama a ESPEJISMO.nube.subir());
//   · cuando cambiás tu loft, lo sube unos segundos después (loft.js llama a ESPEJISMO.nube.subirLoft());
//   · busca perfiles y lofts de otras personas (perfil.html?u=usuario, loft.html?visita=usuario);
//   · el muro: publicar fotos, me gusta, comentarios y amigos (muro.js, foto.js, perfil.js y datos.js la usan);
//   · la ciudadela: los lugares que abre cada cuenta y los canales en vivo (ciudadela.js, espacio.js);
//   · seguridad: firmas para lo en vivo (nadie puede hacerse pasar por otra persona) y bloqueos;
//   · administración: si tu cuenta es admin, las funciones admin_* (admin.html y botones de admin en muro, mapa y perfil).
// Sin conexión, o si Supabase no responde, el sitio funciona igual que antes, solo en este navegador.

const URL_SUPABASE = 'https://cjgrqctgxoifobvyzrru.supabase.co';
const CLAVE_PUBLICA = 'sb_publishable_cMoyzmozcBBD_a34V2iP3g_2VLmU9Hg';   // pensada para ir en el sitio: la seguridad la ponen las reglas (RLS)
const BIBLIOTECA = 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.121.0/+esm';   // solo si falta la copia local
// supabase-js viene incluido en el proyecto (vendor/supabase/supabase.js), así los bloqueadores de rastreo no lo frenan
function cargarSupabase(){
  if(window.supabase?.createClient) return Promise.resolve(window.supabase);
  return new Promise((ok, mal) => {
    const s = document.createElement('script'); s.src = 'vendor/supabase/supabase.js'; s.async = true; s.dataset.opcional = '1';   // si falla hay plan B: que no lo marque como error de carga
    s.onload = () => window.supabase?.createClient ? ok(window.supabase) : mal(new Error('supabase.js sin createClient'));
    s.onerror = () => mal(new Error('no se pudo bajar vendor/supabase/supabase.js'));
    document.head.append(s);
  }).catch(e => { console.warn('Supabase local no disponible, pruebo el CDN', e); return import(BIBLIOTECA); });
}

const CLAVE_AVATAR = 'espejismo-avatar-v1', CLAVE_PERFIL = 'espejismo-perfil-v1', CLAVE_CUENTA = 'espejismo-cuenta-v1';
const CLAVE_LOFT = 'espejismo-monoambiente-v1', CLAVE_PORTADA = 'espejismo-portada-v1', CLAVE_AMIGOS = 'espejismo-amigos-v1';
const USUARIO_OK = /^[a-z0-9._]{3,20}$/;
// La versión de terminos.html y privacidad.html (la fecha de su última versión). Si la cambiás, al entrar se le pide
// a cada cuenta que acepte la nueva (supabase/11_terminos.sql guarda cuál aceptó y cuándo).
const VERSION_TERMINOS = '2026-12-23b';   // b: se sumaron los clicks
const LEGALES = 'los <a href="terminos.html" target="_blank" rel="noopener">términos</a> y la <a href="privacidad.html" target="_blank" rel="noopener">política de privacidad</a>';
const E = (window.ESPEJISMO = window.ESPEJISMO || {});
const leer = (k) => { try{ return JSON.parse(localStorage.getItem(k) || 'null'); }catch{ return null; } };
const guardar = (k,v) => { try{ localStorage.setItem(k, JSON.stringify(v)); return true; }catch{ return false; } };
const esc = (s) => String(s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
// Cuando la base frena algo por un límite (código PT429, ver supabase/08_limites.sql), su texto queda en ultimoLimite
// unos segundos: las páginas lo muestran con nube.motivo('texto de siempre') en vez de un "no se pudo" genérico.
let ultimoLimite = null;
const esLimite = (e) => e && (e.code === 'PT429' || e.code === 'PT402' || /^Vas muy rápido|^Ya no hay lugar|^No te alcanzan|tenés que desbloquearlo/.test(e.message || ''));
const aviso = (...a) => {
  const e = a.find(esLimite);
  if(e) ultimoLimite = {texto:e.message.replace(/^.*?ERROR:\s*/, '').split('\n')[0], cuando:Date.now()};
  console.warn('[Espejismo · nube]', ...a);
};
const motivo = (porDefecto) => ultimoLimite && Date.now() - ultimoLimite.cuando < 4000 ? ultimoLimite.texto : porDefecto;

let sb = null, sesion = null;

// ---------- Credencial del navegador <-> fila de la tabla perfiles ----------
const CAMPOS = {nombre:'nombre', nacimiento:'nacimiento', mostrarEdad:'mostrar_edad', pronombres:'pronombres', crew:'crew', barrio:'barrio', frase:'frase', numero:'numero', pose:'pose'};
function aFila(cred = {}, av = {}){
  const f = {};
  for(const [k, col] of Object.entries(CAMPOS)) if(cred[k] !== undefined) f[col] = cred[k] === '' ? null : cred[k];
  if(f.nacimiento && !/^\d{4}-\d{2}-\d{2}$/.test(f.nacimiento)) f.nacimiento = null;
  const {retrato, guardado, premiado, ...resto} = av || {};
  f.avatar = resto;
  return f;
}
function deFila(f){
  const cred = {};
  for(const [k, col] of Object.entries(CAMPOS)) cred[k] = f[col] ?? (k === 'mostrarEdad' ? true : '');
  const av = Object.assign({}, f.avatar || {}, f.retrato_url ? {retrato:f.retrato_url} : {});
  return {cred, av};
}
const mismo = (a, b) => JSON.stringify(a) === JSON.stringify(b);

// ---------- Subir y bajar ----------
async function subirImagen(deposito, archivo, dataUrl){
  const blob = await (await fetch(dataUrl)).blob();
  const ruta = `${sesion.user.id}/${archivo}`;
  const {error} = await sb.storage.from(deposito).upload(ruta, blob, {upsert:true, contentType:blob.type || 'image/png', cacheControl:'60'});
  if(error) throw error;
  return sb.storage.from(deposito).getPublicUrl(ruta).data.publicUrl + '?t=' + Date.now();   // ?t: que no quede la foto vieja en caché
}
const subirRetrato = (dataUrl) => subirImagen('retratos', 'retrato.png', dataUrl);

// Sube tu avatar y tu credencial (lo que está guardado en este navegador) a tu cuenta
async function subir(){
  if(!sb || !sesion) return false;
  const cred = leer(CLAVE_PERFIL) || {}, av = leer(CLAVE_AVATAR) || {};
  const fila = Object.assign({id:sesion.user.id}, aFila(cred, av));
  try{
    if(typeof av.retrato === 'string' && av.retrato.startsWith('data:image/')){
      fila.retrato_url = await subirRetrato(av.retrato);
      av.retrato = fila.retrato_url; guardar(CLAVE_AVATAR, av);   // en el navegador queda el enlace, no la imagen entera
    }
    const {error} = await sb.from('perfiles').upsert(fila);
    if(error) throw error;
    marcar('ok');
    revisarLogros();
    return true;
  }catch(e){ aviso('no se pudo subir el perfil', e); marcar('error'); return false; }
}

// Sube tu loft (y su portada, si cambió). loft.js la llama después de cada cambio; se junta todo en un solo envío.
let esperaLoft = null, subiendoLoft = null;
function subirLoft({ya = false} = {}){
  if(!sb || !sesion) return Promise.resolve(false);
  clearTimeout(esperaLoft);
  return new Promise(ok => { esperaLoft = setTimeout(async () => { await subiendoLoft; subiendoLoft = enviarLoft(); ok(await subiendoLoft); }, ya ? 0 : 2500); });
}
async function enviarLoft(){
  const datos = leer(CLAVE_LOFT);
  if(!datos) return false;
  const fila = {id:sesion.user.id, datos};
  try{
    const port = leer(CLAVE_PORTADA);
    if(port && typeof port.url === 'string' && port.url.startsWith('data:image/') && port.subida !== port.firma){
      fila.portada_url = await subirImagen('portadas', 'portada.jpg', port.url);
      port.subida = port.firma; guardar(CLAVE_PORTADA, port);   // la imagen queda en el navegador (el perfil la usa); se marca como subida
    }
    const {error} = await sb.from('lofts').upsert(fila);
    if(error) throw error;
    marcar('ok');
    if(misClicks && !misClicks.logros.includes('loft')) revisarLogros();
    return true;
  }catch(e){
    aviso('no se pudo subir el loft', e); marcar('error');
    // frenado por el límite de guardados: se reintenta solo en un minuto, así el último cambio no queda sin subir
    if(esLimite(e)){ clearTimeout(esperaLoft); esperaLoft = setTimeout(() => { subiendoLoft = enviarLoft(); }, 61000); }
    return false;
  }
}

// Tu loft de la cuenta al navegador. Devuelve true si cambió algo. Sin loft en la cuenta, sube el del navegador.
async function bajarLoft(){
  const {data, error} = await sb.from('lofts').select('datos, portada_url').eq('id', sesion.user.id).maybeSingle();
  if(error){ aviso('no se pudo leer tu loft', error); return false; }
  if(!data){ if(leer(CLAVE_LOFT)) await subirLoft({ya:true}); return false; }
  if(mismo(data.datos, leer(CLAVE_LOFT))) return false;
  guardar(CLAVE_LOFT, data.datos);
  // la portada vieja ya no corresponde: el loft arma una nueva al abrirse
  return true;
}

// Loft de otra persona por su @ (null si no tiene)
async function loftPublico(usuario){
  if(!sb || !USUARIO_OK.test(String(usuario || '').toLowerCase())) return null;
  const {data, error} = await sb.from('lofts_publicos').select('*').eq('usuario', usuario.toLowerCase()).maybeSingle();
  if(error){ aviso('no se pudo leer el loft de', usuario, error); return null; }
  return data;
}
// Una visita por @ y por sesión del navegador; tu propio loft no suma. Solo con cuenta (la base cuenta una por persona por día).
async function sumarVisita(usuario){
  if(!sb || !sesion) return;
  const k = 'espejismo-visito-' + usuario.toLowerCase();
  if(sessionStorage.getItem(k) || usuario.toLowerCase() === leer(CLAVE_CUENTA)?.usuario) return;
  // la marca va recién cuando la base contestó (si la página se recarga en el medio, se vuelve a pedir; la base cuenta una igual)
  const {error} = await sb.rpc('sumar_visita', {usuario});
  if(error) aviso('no se pudo contar la visita', error); else sessionStorage.setItem(k, '1');
}

// ---------- Muro ----------
const minutosDesde = (iso) => Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60000));
// una foto de la nube, en el mismo formato que los posteos de ejemplo (js/datos.js)
const aPosteo = (f, coms = []) => ({
  id:f.id, nube:true, propio:!!f.propio, amigo:!!f.de_amigo || !!f.propio,
  autor:{nombre:f.usuario, color:/^#[0-9a-f]{6}$/i.test(f.color || '') ? f.color : '#ff5a4e', retrato:f.retrato_url || null, crew:f.crew || null, mostrar:(f.nombre || '').trim() || null},
  lugar:f.lugar || 'en su loft', hace:minutosDesde(f.creado), foto:f.foto_url, alt:f.texto ? `Foto de ${f.usuario}: ${f.texto}` : `Foto de ${f.usuario}`,
  texto:f.texto || '', visibilidad:f.visibilidad, meGusta:f.me_gusta - (f.me_gusta_mio ? 1 : 0), meGustaMio:!!f.me_gusta_mio,
  comentarios:coms.filter(c => c.posteo === f.id).map(c => ({id:c.id, autor:c.usuario, texto:c.texto, propio:!!c.propio, nube:true, ...(c.resp ? {resp:c.resp} : {})})),
});
async function conComentarios(fotos){
  if(!fotos.length) return [];
  const {data, error} = await sb.from('muro_comentarios').select('*').in('posteo', fotos.map(f => f.id)).order('creado');
  if(error) aviso('no se pudieron leer los comentarios', error);
  return fotos.map(f => aPosteo(f, data || []));
}
// Las fotos más nuevas que podés ver
async function muro(limite = 60){
  if(!sb) return null;
  const {data, error} = await sb.from('muro_posteos').select('*').order('creado', {ascending:false}).limit(limite);
  if(error){ aviso('no se pudo leer el muro', error); return null; }
  return conComentarios(data);
}
async function posteosDe(usuario, limite = 12){
  if(!sb) return null;
  const {data, error} = await sb.from('muro_posteos').select('*').eq('usuario', String(usuario).toLowerCase()).order('creado', {ascending:false}).limit(limite);
  if(error){ aviso('no se pudieron leer las fotos de', usuario, error); return null; }
  return conComentarios(data);
}
// Muro en vivo (supabase/17_muro_en_vivo.sql): avisa con alCambiar({tabla, tipo, posteo, id}) cuando hay una foto nueva,
// un comentario nuevo o borrado, o un me gusta. Es solo una señal: el muro vuelve a leer por las vistas de siempre.
let canalMuro = null;
function escucharMuro(alCambiar){
  if(!sb) return () => {};
  try{
    canalMuro?.unsubscribe();
    const señal = (tabla) => (c) => alCambiar({tabla, tipo:c.eventType, posteo:c.new?.posteo ?? c.old?.posteo ?? (tabla === 'posteos' ? c.new?.id ?? c.old?.id : null), id:c.new?.id ?? c.old?.id ?? null});
    canalMuro = sb.channel('muro-en-vivo')
      .on('postgres_changes', {event:'INSERT', schema:'public', table:'posteos'}, señal('posteos'))
      .on('postgres_changes', {event:'*', schema:'public', table:'comentarios'}, señal('comentarios'))
      .on('postgres_changes', {event:'INSERT', schema:'public', table:'me_gusta'}, señal('me_gusta'))
      .subscribe();
  }catch(e){ aviso('muro en vivo', e); }
  return () => { canalMuro?.unsubscribe(); canalMuro = null; };
}
// Publica una foto del modo foto (dataUrl jpeg). Devuelve su id o null.
async function publicar({foto, texto = '', visibilidad = 'publico', lugar = 'en su loft'}){
  if(!sb || !sesion) return null;
  try{
    // primero se pregunta si se puede (límite de fotos por hora y por día, tope del muro): así no sube una imagen de más
    const {data:no, error:e0} = await sb.rpc('puedo_publicar');
    if(!e0 && no){ aviso('no se puede publicar', {code:'PT429', message:no}); return null; }
    const id = crypto.randomUUID();
    const foto_url = await subirImagen('fotos', id + '.jpg', foto);
    const {error} = await sb.from('posteos').insert({id, foto_url, texto:texto || null, visibilidad, lugar});
    if(error) throw error;
    revisarLogros(true);   // la primera foto es un objetivo, y cada foto suma
    return id;
  }catch(e){ aviso('no se pudo publicar la foto', e); return null; }
}
async function borrarPosteo(id){
  if(!sb || !sesion) return false;
  const {error} = await sb.from('posteos').delete().eq('id', id);
  if(error){ aviso('no se pudo borrar la foto', error); return false; }
  sb.storage.from('fotos').remove([`${sesion.user.id}/${id}.jpg`]).then(({error}) => error && aviso('la foto quedó en el depósito', error));
  return true;
}
async function meGusta(posteo, si){
  if(!sb || !sesion) return false;
  const q = si ? sb.from('me_gusta').upsert({posteo, usuario:sesion.user.id}, {ignoreDuplicates:true})
               : sb.from('me_gusta').delete().eq('posteo', posteo).eq('usuario', sesion.user.id);
  const {error} = await q;
  if(error){ aviso('me gusta', error); return false; }
  return true;
}
// Devuelve el id del comentario nuevo o null
async function comentar(posteo, texto, resp){
  if(!sb || !sesion) return null;
  const id = crypto.randomUUID();
  const {error} = await sb.from('comentarios').insert({id, posteo, texto, ...(resp ? {resp} : {})});
  if(error){ aviso('no se pudo comentar', error); return null; }
  return id;
}
async function borrarComentario(id){
  if(!sb || !sesion) return false;
  const {error} = await sb.from('comentarios').delete().eq('id', id);
  if(error){ aviso('no se pudo borrar el comentario', error); return false; }
  return true;
}
// Amigos: la lista de la cuenta se copia al navegador (ESPEJISMO.datos.esAmigo la lee de ahí)
async function bajarAmigos(){
  const {data, error} = await sb.from('mis_amigos').select('usuario');
  if(error){ aviso('no se pudo leer tu lista de amigos', error); return; }
  const local = leer(CLAVE_AMIGOS) || {}, ejemplos = E.datos?.USUARIOS?.map(u => u.id) || [];
  const nuevo = {};
  for(const [k,v] of Object.entries(local)) if(ejemplos.includes(k)) nuevo[k] = v;   // los de ejemplo quedan como estaban
  for(const {usuario} of data) nuevo[usuario] = true;
  guardar(CLAVE_AMIGOS, nuevo);
}
async function amigo(usuario, si){
  if(!sb || !sesion) return false;
  const {error} = await sb.rpc('amigo', {usuario, si});
  if(error){ aviso('no se pudo cambiar el amigo', error); return false; }
  if(si) revisarLogros();
  return true;
}

// ---------- Gente (gente.html) ----------
// Cuentas reales por @ o por nombre (q vacío: las más nuevas). Solo lo público de perfiles_publicos;
// las cuentas bloqueadas (para los dos lados) y las suspendidas no aparecen.
async function buscarGente(q = '', limite = 24){
  if(!sb) return null;
  let c = sb.from('perfiles_publicos').select('usuario, nombre, crew, barrio, frase, retrato_url, creado').order('creado', {ascending:false}).limit(limite);
  const t = String(q).trim().toLowerCase().replace(/^@/, '').replace(/[%,()\\*"]/g, ' ').trim().slice(0, 30);
  if(t) c = c.or(`usuario.ilike.*${t}*,nombre.ilike.*${t}*,crew.ilike.*${t}*`);
  const {data, error} = await c;
  if(error){ aviso('no se pudo buscar gente', error); return null; }
  return data;
}

// ---------- Ciudadela ----------
const aLugar = (f) => ({id:f.id, tipo:f.tipo, nombre:f.nombre, duenio:f.duenio, crewDuenio:f.crew || null, propio:!!f.propio, real:true,
  stencil:f.stencil || undefined, stencilUrl:f.stencil_url || undefined, texto:f.texto || '', musica:f.musica || undefined});
async function lugares(){
  if(!sb) return null;
  const {data, error} = await sb.from('lugares_publicos').select('*');
  if(error){ aviso('no se pudieron leer los lugares', error); return null; }
  return data.map(aLugar);
}
async function lugar(id){
  if(!sb) return null;
  const {data, error} = await sb.from('lugares_publicos').select('*').eq('id', id).maybeSingle();
  if(error){ aviso('no se pudo leer el lugar', id, error); return null; }
  return data ? aLugar(data) : null;
}
// Devuelve {ok:true} o {error:'texto para mostrar'}
async function abrirLugar({id, tipo, nombre, stencil, stencilImg, musica, texto}){
  if(!sb || !sesion) return {error:'Entrá con tu cuenta para abrir un lugar.'};
  // tag propio (js/stencil.js, supabase/13_stencils.sql): primero se sube la imagen
  let stencil_url = null;
  if(tipo === 'publico' && stencilImg){
    try{ stencil_url = await subirImagen('stencils', 'stencil.png', stencilImg); }
    catch(e){ aviso('no se pudo subir el tag', e); return {error:'No se pudo subir tu tag. Probá de nuevo o elegí uno de los cuatro.'}; }
  }
  const {error} = await sb.from('lugares').insert({id, tipo, nombre, stencil:stencil || null, musica:musica || null, texto:texto || null, ...(stencil_url ? {stencil_url} : {})});
  if(!error){ cargarClicks(); return {ok:true}; }
  aviso('no se pudo abrir el lugar', error);
  if(error.code === 'PT402') return {error:'No te alcanzan los clicks para abrir este lugar.'};
  if(error.code === '23505') return {error:/duenio/.test(error.message) ? 'Ya tenés un lugar abierto: por ahora es uno por cuenta.' : 'Alguien abrió ese lote recién. Elegí otro.'};
  return {error:motivo('No se pudo abrir el lugar. Probá de nuevo en un rato.')};
}
async function cambiarLugar(id, cambios){
  if(!sb || !sesion) return false;
  const {error} = await sb.from('lugares').update(cambios).eq('id', id);
  if(error){ aviso('no se pudo cambiar el lugar', error); return false; }
  return true;
}
// Cambia el tag de tu espacio público: dataUrl (png de js/stencil.js) o null para volver a uno de los cuatro
async function cambiarStencil(id, dataUrl, stencil){
  if(!sb || !sesion) return false;
  try{
    const stencil_url = dataUrl ? await subirImagen('stencils', 'stencil.png', dataUrl) : null;
    const {error} = await sb.from('lugares').update({stencil_url, ...(stencil ? {stencil} : {})}).eq('id', id);
    if(error) throw error;
    return stencil_url || true;
  }catch(e){ aviso('no se pudo cambiar el tag', e); return false; }
}
async function soltarLugar(id){
  if(!sb || !sesion) return false;
  const {error} = await sb.from('lugares').delete().eq('id', id);
  if(error){ aviso('no se pudo soltar el lugar', error); return false; }
  return true;
}
// ---------- Plazas armadas con bloques (supabase/15_plazas.sql) ----------
// plaza(id): el armado de un espacio público ({habitacion, objetos}) o null si todavía no tiene
async function plaza(id){
  if(!sb) return null;
  const {data, error} = await sb.from('plazas').select('datos').eq('lugar', id).maybeSingle();
  if(error){ aviso('no se pudo leer la plaza', id, error); return null; }
  return data?.datos ?? null;
}
// guarda el armado unos segundos después del último cambio (como el loft); devuelve true si quedó en la nube
let esperaPlaza, subiendoPlaza = Promise.resolve(true), plazaPendiente = null;
function guardarPlaza(id, datos, {ya = false} = {}){
  if(!sb || !sesion) return Promise.resolve(false);
  plazaPendiente = {lugar:id, datos};
  clearTimeout(esperaPlaza);
  return new Promise(ok => { esperaPlaza = setTimeout(async () => { await subiendoPlaza; subiendoPlaza = enviarPlaza(); ok(await subiendoPlaza); }, ya ? 0 : 2000); });
}
async function enviarPlaza(){
  const fila = plazaPendiente; if(!fila) return true;
  const {error} = await sb.from('plazas').upsert(fila);
  if(!error){ if(plazaPendiente === fila) plazaPendiente = null; marcar('ok'); return true; }
  aviso('no se pudo guardar la plaza', error); marcar('error');
  if(esLimite(error) && /seguido/.test(error.message || '')){ clearTimeout(esperaPlaza); esperaPlaza = setTimeout(() => { subiendoPlaza = enviarPlaza(); }, 61000); }
  return false;
}
// Canal en vivo de Supabase Realtime (presencia y mensajes). Ver js/espacio.js.
const canal = (nombre, opciones) => sb ? sb.channel(nombre, opciones) : null;
const cerrarCanal = (c) => c && sb?.removeChannel(c);
// por si la conexión en vivo quedó trabada: se corta y se vuelve a abrir (los canales se abren de nuevo después)
const reconectarVivo = () => { try{ sb?.realtime.disconnect(); sb?.realtime.connect(); }catch(e){ aviso('reconectar en vivo', e); } };

// ---------- Firmas (lo en vivo) ----------
// Cada navegador tiene su llave (ECDSA P-256). La parte secreta se guarda en este navegador (IndexedDB) y no se puede
// exportar; la pública va a la tabla llaves. Los mensajes en vivo se firman, y los demás los comprueban con esa parte pública.
const canonico = (v) => Array.isArray(v) ? '[' + v.map(canonico).join(',') + ']'
  : v && typeof v === 'object' ? '{' + Object.keys(v).filter(k => v[k] !== undefined).sort().map(k => JSON.stringify(k) + ':' + canonico(v[k])).join(',') + '}'
  : JSON.stringify(v ?? null);
const b64 = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const deB64 = (s) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
const ALG = {name:'ECDSA', namedCurve:'P-256'}, FIRMA = {name:'ECDSA', hash:'SHA-256'};
function idb(op){
  return new Promise((ok, mal) => {
    const r = indexedDB.open('espejismo', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('llaves');
    r.onerror = () => mal(r.error);
    r.onsuccess = () => { const t = r.result.transaction('llaves', 'readwrite'), q = op(t.objectStore('llaves')); t.oncomplete = () => ok(q?.result); t.onerror = () => mal(t.error); };
  });
}
let miLlave = null, preparando = null;   // {kid, privada, uid}; preparando: para no crear dos llaves a la vez
function llave(){
  if(!sb || !sesion) return Promise.resolve(null);
  if(miLlave?.uid === sesion.user.id) return Promise.resolve(miLlave);
  return preparando ??= prepararLlave().finally(() => { preparando = null; });
}
async function prepararLlave(){
  try{
    let g = await idb(st => st.get('firma'));
    if(g?.uid !== sesion.user.id){
      const par = await crypto.subtle.generateKey(ALG, false, ['sign', 'verify']);   // false: la parte secreta no se puede sacar del navegador
      const jwk = await crypto.subtle.exportKey('jwk', par.publicKey);
      const kid = crypto.randomUUID();
      const {error} = await sb.from('llaves').insert({id:kid, jwk:{kty:jwk.kty, crv:jwk.crv, x:jwk.x, y:jwk.y}});
      if(error) throw error;
      g = {kid, privada:par.privateKey, uid:sesion.user.id};
      await idb(st => st.put(g, 'firma'));
    }
    return (miLlave = g);
  }catch(e){ aviso('no se pudo preparar la llave de firma', e); return null; }
}
// Firma un objeto: devuelve {kid, firma} o null
async function firmar(obj){
  const l = await llave(); if(!l) return null;
  const f = await crypto.subtle.sign(FIRMA, l.privada, new TextEncoder().encode(canonico(obj)));
  return {kid:l.kid, firma:b64(f)};
}
const publicas = new Map();   // kid -> Promise<{usuario, key}|null>
function publica(kid){
  if(!publicas.has(kid)) publicas.set(kid, (async () => {
    const {data, error} = await sb.from('llaves_publicas').select('*').eq('id', kid).maybeSingle();
    if(error || !data) return null;
    return {usuario:data.usuario, key:await crypto.subtle.importKey('jwk', {...data.jwk, ext:true}, ALG, false, ['verify'])};
  })().catch(() => null));
  return publicas.get(kid);
}
// Olvida las llaves públicas ya traídas (si suspenden una cuenta, sus llaves dejan de valer: hay que volver a preguntar)
const olvidarLlaves = () => publicas.clear();
// ¿Lo firmó de verdad esa persona? (la llave tiene que ser de ese @)
async function verificar(usuario, obj, kid, firma){
  if(!sb || typeof kid !== 'string' || typeof firma !== 'string' || !usuario) return false;
  const p = await publica(kid);
  if(!p || p.usuario !== String(usuario).toLowerCase()) return false;
  try{ return await crypto.subtle.verify(FIRMA, p.key, deB64(firma), new TextEncoder().encode(canonico(obj))); }catch{ return false; }
}

// ---------- Bloqueos ----------
// bloqueadosPorMi: a quiénes bloqueaste · ocultos: con quiénes hay un bloqueo para cualquiera de los dos lados
const CLAVE_BLOQUEOS = 'espejismo-bloqueos-v1';
async function bajarBloqueos(){
  if(!sb || !sesion) return;
  const {data, error} = await sb.rpc('bloqueos_mios');
  if(error){ aviso('no se pudo leer tus bloqueos', error); return; }
  guardar(CLAVE_BLOQUEOS, data.map(f => ({usuario:f.usuario, mio:!!f.mio})));
}
const listaBloqueos = () => leer(CLAVE_BLOQUEOS) || [];
const bloqueadosPorMi = () => listaBloqueos().filter(b => b.mio).map(b => b.usuario);
const oculto = (usuario) => !!usuario && listaBloqueos().some(b => b.usuario === String(usuario).toLowerCase());
async function bloquear(usuario, si){
  if(!sb || !sesion) return false;
  const {error} = await sb.rpc('bloquear', {usuario, si});
  if(error){ aviso('no se pudo cambiar el bloqueo', error); return false; }
  await bajarBloqueos();
  if(si){ const a = leer(CLAVE_AMIGOS) || {}; delete a[usuario]; guardar(CLAVE_AMIGOS, a); }
  return true;
}

// ---------- Administración ----------
// Si sos admin lo decide la base (tabla admins); acá solo se pregunta, para mostrar o no los botones.
let soyAdmin = null;
async function esAdmin(){
  if(!sb || !sesion) return false;
  if(soyAdmin !== null) return soyAdmin;
  const {data, error} = await sb.rpc('es_admin');
  return (soyAdmin = !error && data === true);
}
// Llama a una función admin_* de la base. Devuelve {data} o {error:'texto'}
async function admin(funcion, args = {}){
  if(!sb || !sesion) return {error:'Entrá con tu cuenta.'};
  const {data, error} = await sb.rpc('admin_' + funcion, args);
  if(error){ aviso('admin_' + funcion, error); return {error:/Solo admins/.test(error.message) ? 'Tu cuenta no es admin.' : error.message.replace(/^.*?ERROR:\s*/, '')}; }
  return {data};
}
async function adminBorrarPosteo(posteo, motivo){
  const r = await admin('borrar_posteo', {posteo, motivo:motivo || null});
  if(!r.error && r.data) sb.storage.from('fotos').remove([r.data]).then(({error}) => error && aviso('la foto quedó en el depósito', error));
  return r;
}
// Si tu cuenta está suspendida: se recuerda (las páginas no dejan comentar, publicar, etc.) y se avisa una vez por visita
let miSuspension = null;
// se resuelve cuando ya se bajó todo lo de tu cuenta (perfil, bloqueos, si sos admin, si estás suspendida)
let cuentaResuelta; const cuentaLista = new Promise(r => { cuentaResuelta = r; });
const textoSuspension = () => miSuspension ? `Tu cuenta está suspendida${miSuspension.hasta ? ' hasta el ' + new Date(miSuspension.hasta).toLocaleDateString('es-AR', {day:'numeric', month:'long'}) : ''}: no podés hacer eso.` : null;
async function avisarSuspension(){
  const {data, error} = await sb.rpc('mi_suspension');
  miSuspension = !error && data?.length ? data[0] : null;
  if(!miSuspension || sessionStorage.getItem('espejismo-aviso-suspension')) return;
  sessionStorage.setItem('espejismo-aviso-suspension', '1');
  const s = data[0], hasta = s.hasta ? new Date(s.hasta).toLocaleString('es-AR', {dateStyle:'long', timeStyle:'short'}) : null;
  ventana(`<h2 id="nubeTit">Tu cuenta está suspendida</h2>
    <p>${hasta ? `Hasta el <b>${esc(hasta)}</b>` : '<b>Sin fecha de fin</b>'}. Mientras tanto no podés publicar, comentar, dar me gusta, agregar amigos ni abrir lugares, y los demás no ven tu perfil ni lo que publicaste.</p>
    ${s.motivo ? `<p>Motivo: ${esc(s.motivo)}</p>` : ''}
    <button class="primario nube-ok" type="button">Entendido</button>`);
  dlg.querySelector('.nube-ok').addEventListener('click', () => dlg.close());
}

// ---------- Denuncias ----------
const MOTIVOS = [
  ['menor', 'Pone en riesgo a un menor'], ['acoso', 'Acoso o amenazas'], ['odio', 'Odio o discriminación'],
  ['sexual', 'Contenido sexual'], ['suplantacion', 'Se hace pasar por otra persona'], ['spam', 'Spam o estafa'], ['otro', 'Otra cosa'],
];
// Abre la ventana para denunciar. tipo: cuenta | posteo | comentario | lugar | espacio. que: texto corto de qué se denuncia.
// mensajes (solo espacios): los últimos globitos de esa persona, como los vio quien denuncia.
function denunciar({tipo, objetivo, que, mensajes}){
  if(!sb || !sesion){ ventanaEntrar('Entrá con tu cuenta para denunciar.'); return; }
  if(miSuspension){ ventana(`<h2 id="nubeTit">No podés denunciar</h2><p>${esc(textoSuspension())}</p>`); return; }
  ventana(`<h2 id="nubeTit">Denunciar</h2>
    <p>${esc(que)}. Lo revisa el equipo de Espejismo; la otra persona no sabe quién la denunció.</p>
    <form class="nube-form nube-denuncia" novalidate>
      <fieldset><legend>¿Qué pasa?</legend>
        ${MOTIVOS.map(([v, t], i) => `<label class="nube-op"><input type="radio" name="motivo" value="${v}"${i === 0 ? '' : ''}> <span>${esc(t)}</span></label>`).join('')}
      </fieldset>
      <label><span>Contanos más (opcional)</span><textarea name="detalle" maxlength="500" rows="3"></textarea></label>
      ${mensajes?.length ? `<p class="nube-nota">Se adjuntan los últimos ${mensajes.length} mensajes que dijo en este espacio.</p>` : ''}
      <p class="nube-msj" role="status"></p>
      <button class="primario" type="submit">Enviar denuncia</button>
    </form>`);
  const f = dlg.querySelector('form');
  f.addEventListener('submit', async e => {
    e.preventDefault();
    const m = f.querySelector('.nube-msj'), motivo = f.motivo.value;
    if(!motivo){ m.textContent = 'Elegí qué pasa.'; return; }
    f.querySelector('button').disabled = true; m.textContent = 'Enviando…';
    const {error} = await sb.rpc('denunciar', {tipo, objetivo:String(objetivo), motivo, detalle:f.detalle.value.trim() || null, mensajes:mensajes?.length ? mensajes : null});
    if(error){
      f.querySelector('button').disabled = false;
      m.textContent = /Ya denunciaste|máximo|no existe|a vos|suspendida|Vas muy rápido/i.test(error.message) ? error.message.replace(/^.*?ERROR:\s*/, '') : 'No se pudo enviar. Probá de nuevo en un rato.';
      aviso('denunciar', error); return;
    }
    ventana(`<h2 id="nubeTit">Gracias</h2><p>Recibimos tu denuncia y la vamos a revisar.</p>
      <p>Si no querés ver más a esta persona, también podés bloquearla desde su perfil.</p>
      <button class="primario nube-ok" type="button">Listo</button>`);
    dlg.querySelector('.nube-ok').addEventListener('click', () => dlg.close());
  });
}

// Baja tu perfil de la cuenta. La primera vez (cuenta nueva) sube lo que ya tenías en este navegador.
async function bajar(){
  const {data, error} = await sb.from('perfiles').select('*').eq('id', sesion.user.id).maybeSingle();
  if(error){ aviso('no se pudo leer tu perfil', error); return; }
  if(!data){ guardar(CLAVE_CUENTA, {usuario:null, mail:sesion.user.email || null}); await subir(); await bajarLoft(); return; }
  guardar(CLAVE_CUENTA, {usuario:data.usuario || null, mail:sesion.user.email || null});
  const {cred, av} = deFila(data);
  const credAntes = leer(CLAVE_PERFIL), avAntes = leer(CLAVE_AVATAR);
  const avNuevo = Object.assign({}, avAntes || {}, av);
  const cambioPerfil = !mismo(Object.assign({}, credAntes || {}, cred), credAntes) || !mismo(avNuevo, avAntes);
  if(cambioPerfil){ guardar(CLAVE_PERFIL, Object.assign({}, credAntes || {}, cred)); guardar(CLAVE_AVATAR, avNuevo); }
  const cambioLoft = await bajarLoft();
  await bajarAmigos();
  await bajarBloqueos();
  if(!cambioPerfil && !cambioLoft) return;
  // la página ya se armó con lo viejo: se recarga una sola vez para mostrar lo de tu cuenta
  if(!sessionStorage.getItem('espejismo-nube-recargada')){ sessionStorage.setItem('espejismo-nube-recargada', '1'); location.reload(); return true; }
}

// Perfil público de otra persona (null si no existe)
async function perfilPublico(usuario){
  if(!sb || !USUARIO_OK.test(String(usuario || '').toLowerCase())) return null;
  const {data, error} = await sb.from('perfiles_publicos').select('*').eq('usuario', usuario.toLowerCase()).maybeSingle();
  if(error){ aviso('no se pudo leer el perfil de', usuario, error); return null; }
  return data;
}

// ---------- Interfaz: botón en la cabecera y ventana de entrada ----------
const dlg = document.createElement('dialog');
dlg.className = 'nube-dlg';
dlg.setAttribute('aria-labelledby', 'nubeTit');
document.body.append(dlg);
const boton = document.createElement('button');
boton.type = 'button'; boton.className = 'nube-btn';
document.querySelector('header .yo')?.before(boton);
// la campanita de avisos (supabase/14_notificaciones.sql): aparece con sesión, al lado de tu @
const campana = document.createElement('button');
campana.type = 'button'; campana.className = 'nube-campana'; campana.hidden = true;
campana.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3a6 6 0 00-6 6v4l-2 3h16l-2-3V9a6 6 0 00-6-6z"/><path d="M9.5 19a2.5 2.5 0 005 0"/></svg><span class="nube-num" hidden></span>';
boton.before(campana);

function marcar(estado){ boton.dataset.estado = estado; }
function pintarBoton(){
  const cuenta = leer(CLAVE_CUENTA);
  if(sesion){
    boton.textContent = cuenta?.usuario ? '@' + cuenta.usuario : 'Tu cuenta';
    boton.title = 'Tu cuenta: ' + (sesion.user.email || '');
  }else{
    boton.textContent = 'Entrar';
    boton.title = 'Entrá para guardar tu avatar y tu credencial en tu cuenta';
  }
  boton.setAttribute('aria-haspopup', 'dialog');
}

// ---------- Avisos (supabase/14_notificaciones.sql) ----------
// El numerito de sin leer se pregunta al entrar, cada un minuto (con la pestaña a la vista) y al instante por Realtime.
let sinLeer = 0, avisosAndan = false, canalAvisos = null, tituloBase = document.title;
const hace = (f) => {
  const s = (Date.now() - new Date(f)) / 1000;
  if(s < 60) return 'recién'; if(s < 3600) return `hace ${Math.floor(s / 60)} min`;
  if(s < 86400) return `hace ${Math.floor(s / 3600)} h`; if(s < 86400 * 7) return `hace ${Math.floor(s / 86400)} d`;
  return new Date(f).toLocaleDateString('es-AR', {day:'numeric', month:'short'});
};
function pintarCampana(){
  campana.hidden = !sesion || !avisosAndan;
  const n = campana.querySelector('.nube-num');
  n.hidden = !sinLeer; n.textContent = sinLeer > 99 ? '99+' : sinLeer;
  campana.setAttribute('aria-label', sinLeer ? `Avisos: ${sinLeer} sin leer` : 'Avisos');
  campana.title = campana.getAttribute('aria-label');
  document.title = (sinLeer ? `(${sinLeer > 99 ? '99+' : sinLeer}) ` : '') + tituloBase;
}
async function contarAvisos(){
  if(!sb || !sesion) return;
  const {data, error} = await sb.rpc('avisos_sin_leer');
  if(error){ if(!/avisos_sin_leer/.test(error.message || '')) aviso('avisos', error); return; }   // sin 14_notificaciones.sql todavía: sin campanita
  avisosAndan = true; sinLeer = data || 0; pintarCampana();
}
let escuchando = false;
function escucharAvisos(){
  contarAvisos();
  if(escuchando) return; escuchando = true;
  setInterval(() => { if(document.visibilityState === 'visible') contarAvisos(); }, 60000);
  document.addEventListener('visibilitychange', () => { if(document.visibilityState === 'visible') contarAvisos(); });
  try{
    canalAvisos = sb.channel('avisos:' + sesion.user.id)
      .on('postgres_changes', {event:'INSERT', schema:'public', table:'notificaciones', filter:`para=eq.${sesion.user.id}`}, () => contarAvisos())
      .subscribe();
  }catch(e){ aviso('avisos en vivo', e); }
}
const textoAviso = (a) => {
  const quien = a.de ? `<b>@${esc(a.de)}</b>` : '', cita = a.texto ? ` <q>${esc(a.texto)}</q>` : '';
  switch(a.tipo){
    case 'me_gusta': return `A ${quien} le gustó tu foto`;
    case 'comentario': return `${quien} comentó tu foto:${cita}`;
    case 'mencion': return `${quien} te nombró:${cita}`;
    case 'amigo': return `${quien} te agregó a sus amigos`;
    case 'visita': return `${quien} visitó tu loft`;
    default: return esc(a.texto || 'Aviso');
  }
};
const enlaceAviso = (a) => a.posteo ? `muro.html#${encodeURIComponent(a.posteo)}`
  : (a.tipo === 'amigo' || a.tipo === 'visita') && a.de ? `perfil.html?u=${encodeURIComponent(a.de)}`
  : a.tipo === 'admin' ? 'admin.html' : null;
async function ventanaAvisos(limite = 30){
  ventana(`<h2 id="nubeTit">Avisos</h2><p class="nube-nota">Cargando…</p>`);
  const {data, error} = await sb.rpc('mis_avisos', {limite});
  if(error){ aviso('avisos', error); dlg.querySelector('.nube-nota').textContent = 'No se pudieron traer los avisos. Probá de nuevo en un rato.'; return; }
  if(!dlg.open) return;
  ventana(`<h2 id="nubeTit">Avisos</h2>
    ${data.length ? `<ul class="nube-avisos">${data.map(a => {
      const url = enlaceAviso(a), img = a.foto || a.retrato;
      const cuerpo = `${img ? `<img src="${esc(img)}" alt="" loading="lazy"${a.foto ? '' : ' class="redondo"'} onerror="this.replaceWith(Object.assign(document.createElement('span'), {className:'nube-ico'}))">` : `<span class="nube-ico t-${esc(a.tipo)}" aria-hidden="true"></span>`}
        <span class="txt"><span>${textoAviso(a)}</span><small>${esc(hace(a.creado))}</small></span>`;
      return `<li class="${a.leida ? '' : 'nueva'}">${url ? `<a href="${url}">${cuerpo}</a>` : `<div>${cuerpo}</div>`}</li>`;
    }).join('')}</ul>
    ${data.length >= limite && limite < 100 ? '<button type="button" class="nube-mas">Ver más</button>' : ''}`
    : '<p>Todavía no tenés avisos. Cuando alguien comente tus fotos, te nombre o te agregue a amigos, aparece acá.</p>'}`);
  dlg.querySelector('.nube-mas')?.addEventListener('click', () => ventanaAvisos(100));
  // al tocar un aviso se cierra la ventana (si es una foto del muro y ya estás en el muro, la página no se recarga)
  dlg.querySelector('.nube-avisos')?.addEventListener('click', e => { if(e.target.closest('a')){ obligatoria = false; dlg.close(); } });
  // al abrirlos quedan leídos (los nuevos se siguen viendo resaltados mientras la ventana esté abierta)
  if(data.some(a => !a.leida)){
    const {error:e2} = await sb.rpc('marcar_leidas', {hasta:data[0].id});
    if(!e2){ sinLeer = 0; pintarCampana(); contarAvisos(); }
  }
}
campana.addEventListener('click', () => ventanaAvisos());

// ---------- Clicks (supabase/12_clicks.sql) ----------
// misClicks: {saldo, racha, cobro_hoy, logros:[...], compras:[...], ultimos:[...]} de tu cuenta (null sin cuenta)
// catalogo: Map id -> {tipo, nombre, precio} de lo que se compra (lo que no está, es gratis). Lo lee cualquiera.
let misClicks = null;
const catalogo = new Map(), premios = new Map();
const miles = (n) => Number(n || 0).toLocaleString('es-AR');
const avisarClicks = () => dispatchEvent(new CustomEvent('espejismo-clicks', {detail:misClicks}));
async function cargarCatalogo(){
  const {data, error} = await sb.from('articulos').select('*');
  if(error){ if(!/articulos/.test(error.message || '')) aviso('catálogo', error); return; }   // sin 12_clicks.sql todavía
  catalogo.clear(); for(const a of data) catalogo.set(a.id, a);
  const {data:pr} = await sb.from('premios').select('motivo, clicks');
  for(const p of pr || []) premios.set(p.motivo, p.clicks);
  avisarClicks();
}
async function cargarClicks(){
  if(!sb || !sesion) return null;
  const {data, error} = await sb.rpc('mis_clicks');
  if(error){ if(!/mis_clicks/.test(error.message || '')) aviso('clicks', error); return null; }
  misClicks = data; avisarClicks();
  return data;
}
const precio = (id) => catalogo.get(id)?.precio ?? 0;                     // 0: gratis
const tengo = (id) => !precio(id) || catalogo.get(id)?.tipo === 'lugar' || !!misClicks?.compras.includes(id);
// Aviso chico abajo de la pantalla (premios y compras), igual en todas las páginas
const aviso$ = document.createElement('div'); aviso$.className = 'nube-aviso'; aviso$.setAttribute('role', 'status');
document.body.append(aviso$);
let colaAvisos = Promise.resolve();
const avisar = (html) => { colaAvisos = colaAvisos.then(() => new Promise(ok => {
  aviso$.innerHTML = html; aviso$.classList.add('on');
  setTimeout(() => { aviso$.classList.remove('on'); setTimeout(ok, 300); }, 2800);
})); };
// Objetivos de primeros pasos: la base los comprueba y paga los que falten (con aviso)
let revisando = null;
function revisarLogros(recargar = false){
  if(!sb || !sesion) return;
  revisando = (revisando || Promise.resolve()).then(async () => {
    const {data, error} = await sb.rpc('revisar_logros');
    if(error){ if(!/revisar_logros/.test(error.message || '')) aviso('objetivos', error); return; }
    for(const l of data || []) avisar(`<b>+${miles(l.clicks)} clicks</b> ${esc(l.texto)}`);
    if(data?.length || recargar) await cargarClicks();
  });
}
// Premio por entrar (una vez por día)
async function cobrarDiario(){
  const {data, error} = await sb.rpc('cobrar_diario');
  if(error){ if(!/cobrar_diario/.test(error.message || '')) aviso('premio diario', error); return; }
  if(data?.clicks > 0) avisar(`<b>+${miles(data.clicks)} clicks</b> por entrar hoy${data.racha > 1 ? ` · ${data.racha} días seguidos` : ''}`);
}
// Desbloquear un mueble o prenda especial: pregunta, compra y devuelve true si quedó desbloqueado
async function comprar(id){
  if(sesion && !misClicks) await cargarClicks();   // si tocaste antes de que terminara de cargar tu saldo
  const a = catalogo.get(id);
  if(!a || tengo(id)) return Promise.resolve(true);
  if(!sesion){ ventanaEntrar('Entrá con tu cuenta para desbloquear muebles y prendas especiales.'); return Promise.resolve(false); }
  if(miSuspension){ ventana(`<h2 id="nubeTit">No podés comprar</h2><p>${esc(textoSuspension())}</p>`); return Promise.resolve(false); }
  const saldo = misClicks?.saldo ?? 0, alcanza = saldo >= a.precio;
  return new Promise(ok => {
    let listo = false; const fin = (v) => { if(!listo){ listo = true; ok(v); } };
    ventana(`<h2 id="nubeTit">Desbloquear</h2>
      <p><b>${esc(a.nombre)}</b> es ${a.tipo === 'mueble' ? 'un mueble especial' : 'especial'}: se desbloquea una vez y lo usás todas las veces que quieras.</p>
      <div class="nube-precio"><span>Cuesta</span><b>${miles(a.precio)} clicks</b></div>
      <p class="nube-nota">Tenés ${miles(saldo)} clicks.${alcanza ? ` Te quedan ${miles(saldo - a.precio)}.` : ' No te alcanzan: entrá todos los días, publicá fotos y completá objetivos para ganar más.'}</p>
      <p class="nube-msj" role="status"></p>
      <div class="nube-acciones">${alcanza ? `<button class="primario nube-si" type="button">Desbloquear por ${miles(a.precio)}</button>` : ''}<button type="button" class="nube-no">${alcanza ? 'Ahora no' : 'Entendido'}</button></div>`);
    dlg.addEventListener('close', () => fin(false), {once:true});
    dlg.querySelector('.nube-no').onclick = () => dlg.close();
    const si = dlg.querySelector('.nube-si');
    if(si) si.onclick = async () => {
      si.disabled = true;
      const {error} = await sb.rpc('comprar', {articulo:id});
      if(error){ si.disabled = false; aviso('comprar', error); dlg.querySelector('.nube-msj').textContent = /alcanzan|Ya lo tenés|suspendida/.test(error.message) ? error.message : 'No se pudo comprar. Probá de nuevo en un rato.'; return; }
      await cargarClicks();
      fin(true); dlg.close();
      avisar(`<b>${esc(a.nombre)}</b> desbloqueado`);
    };
  });
}

// ---------- Tus datos y borrar la cuenta (supabase/09_borrar_cuenta.sql) ----------
// Baja como archivo todo lo que la base guarda de tu cuenta. Devuelve true si anduvo.
async function descargarDatos(){
  if(!sb || !sesion) return false;
  const {data, error} = await sb.rpc('mis_datos');
  if(error){ aviso('no se pudieron bajar tus datos', error); return false; }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], {type:'application/json'}));
  a.download = `espejismo-mis-datos-${leer(CLAVE_CUENTA)?.usuario || 'cuenta'}.json`;
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  return true;
}
// Borra tus imágenes del depósito (Supabase no deja hacerlo desde SQL) y después la cuenta, con todo lo suyo.
// Devuelve {ok:true} o {error:'texto'}. avance(texto) va contando qué está haciendo.
async function borrarCuenta(confirmo, {local = false, avance = () => {}} = {}){
  if(!sb || !sesion) return {error:'Entrá con tu cuenta.'};
  const yo = sesion.user.id, usuario = leer(CLAVE_CUENTA)?.usuario;
  if(String(confirmo || '').trim().replace(/^@/, '').toLowerCase() !== (usuario || 'borrar')) return {error:usuario ? 'Escribí tu @ tal cual para confirmar.' : 'Escribí BORRAR para confirmar.'};
  try{
    avance('Borrando tus imágenes…');
    const fotos = [];
    for(;;){
      const {data, error} = await sb.storage.from('fotos').list(yo, {limit:1000, offset:fotos.length});
      if(error) throw error;
      fotos.push(...data.map(f => `${yo}/${f.name}`));
      if(data.length < 1000) break;
    }
    for(let i = 0; i < fotos.length; i += 100){
      const {error} = await sb.storage.from('fotos').remove(fotos.slice(i, i + 100)); if(error) throw error;
    }
    for(const [dep, archivo] of [['retratos', 'retrato.png'], ['portadas', 'portada.jpg'], ['stencils', 'stencil.png']]){
      const {error} = await sb.storage.from(dep).remove([`${yo}/${archivo}`]); if(error) throw error;
    }
    avance('Borrando tu cuenta…');
    const {error} = await sb.rpc('borrar_mi_cuenta', {confirmo:usuario || 'BORRAR'});
    if(error) throw error;
  }catch(e){
    aviso('no se pudo borrar la cuenta', e);
    return {error:/quedan \d+ imágenes/.test(e?.message || '') ? 'Quedaron imágenes sin borrar. Volvé a intentar.'
      : 'No se pudo terminar de borrar. Si ya se borraron tus imágenes, el resto sigue en tu cuenta: volvé a intentar en un rato.'};
  }
  // la cuenta ya no existe: se cierra la sesión solo en este navegador (en el servidor ya no hay nada que cerrar)
  await sb.auth.signOut({scope:'local'}).catch(() => {});
  try{ await idb(st => st.delete('firma')); }catch{}
  miLlave = null;
  for(const k of [CLAVE_CUENTA, CLAVE_BLOQUEOS]) localStorage.removeItem(k);
  if(local){
    // también tu copia en este navegador (avatar, credencial, loft, muro…)
    for(const k of Object.keys(localStorage)) if(k.startsWith('espejismo-')) localStorage.removeItem(k);
    for(const k of Object.keys(sessionStorage)) if(k.startsWith('espejismo-')) sessionStorage.removeItem(k);
  }
  return {ok:true};
}

function ventanaBorrar(){
  const usuario = leer(CLAVE_CUENTA)?.usuario;
  ventana(`<h2 id="nubeTit">Borrar tu cuenta</h2>
    <p>Se borra para siempre y <b>no se puede deshacer</b>:</p>
    <ul class="nube-lista"><li>tu perfil, tu avatar y tu credencial;</li><li>tu loft y sus visitas;</li><li>tus fotos, con sus me gusta y comentarios;</li>
      <li>lo que comentaste y te gustó en fotos de otros;</li><li>tus amigos, tus bloqueos y tu lugar en la ciudadela.</li></ul>
    <p class="nube-nota">Las denuncias que hiciste quedan, sin tu nombre, para que se puedan revisar. Tu @ queda libre para otra persona.</p>
    ${miSuspension ? `<p class="nube-nota">Tu cuenta está suspendida${miSuspension.hasta ? ' hasta el ' + esc(new Date(miSuspension.hasta).toLocaleDateString('es-AR', {day:'numeric', month:'long'})) : ''}: si volvés a entrar con este mail, la cuenta nueva empieza suspendida igual.</p>` : ''}
    <p>¿Querés una copia antes? <button type="button" class="nube-enlace nube-bajar">Descargá tus datos</button>.</p>
    <form class="nube-form nube-borrar-form" novalidate>
      <label><span>Para confirmar, escribí ${usuario ? 'tu @' : 'BORRAR'}</span>
        ${usuario ? `<span class="nube-arroba"><b>@</b><input name="c" autocomplete="off" autocapitalize="none" spellcheck="false" placeholder="${esc(usuario)}"></span>` : '<input name="c" autocomplete="off" placeholder="BORRAR">'}</label>
      <label class="nube-op"><input type="checkbox" name="local" checked> Borrar también lo guardado en este navegador</label>
      <p class="nube-msj" role="status"></p>
      <div class="nube-acciones"><button type="button" class="nube-volver">Mejor no</button><button class="nube-peligro" type="submit">Borrar mi cuenta para siempre</button></div>
    </form>`);
  const f = dlg.querySelector('form'), m = dlg.querySelector('.nube-msj');
  dlg.querySelector('.nube-bajar').onclick = async (e) => { e.target.disabled = true; m.textContent = (await descargarDatos()) ? 'Listo: se bajó el archivo con tus datos.' : motivo('No se pudieron bajar tus datos.'); e.target.disabled = false; };
  dlg.querySelector('.nube-volver').onclick = () => ventanaCuenta();
  f.addEventListener('submit', async e => {
    e.preventDefault();
    const b = f.querySelector('button[type=submit]');
    b.disabled = true; f.querySelector('.nube-volver').disabled = true;
    const r = await borrarCuenta(f.c.value, {local:f.local.checked, avance:t => { m.textContent = t; }});
    if(r.error){ m.textContent = r.error; b.disabled = false; f.querySelector('.nube-volver').disabled = false; return; }
    ventana(`<h2 id="nubeTit">Tu cuenta se borró</h2><p>Se borró todo lo que tenías en Espejismo. Gracias por haber pasado.</p>
      <div class="nube-acciones"><button class="primario nube-fin" type="button">Volver al inicio</button></div>`);
    const fin = () => { location.href = 'muro.html'; };
    dlg.querySelector('.nube-fin').onclick = fin;
    dlg.addEventListener('close', fin, {once:true});
  });
}

let obligatoria = false;
function ventana(html, {cerrable = true} = {}){
  obligatoria = !cerrable;
  dlg.innerHTML = `${cerrable ? '<button class="nube-x" type="button" aria-label="Cerrar">✕</button>' : ''}${html}`;
  if(!dlg.open) dlg.showModal();
  dlg.querySelector('input')?.focus();
}
dlg.addEventListener('click', e => { if(!obligatoria && (e.target === dlg || e.target.closest('.nube-x'))) dlg.close(); });
dlg.addEventListener('cancel', e => { if(obligatoria) e.preventDefault(); });

function ventanaEntrar(msj = ''){
  ventana(`<h2 id="nubeTit">Entrá a Espejismo</h2>
    <p>Te mandamos un enlace a tu mail: lo abrís en este navegador y ya estás adentro. Sin contraseñas.</p>
    <p class="nube-nota">Espejismo es para mayores de 16 años. Antes de elegir tu @ te vamos a pedir que aceptes ${LEGALES}.</p>
    <form class="nube-form" novalidate>
      <label><span>Tu mail</span><input type="email" name="mail" autocomplete="email" required placeholder="vos@mail.com"></label>
      <p class="nube-msj" role="status">${esc(msj)}</p>
      <button class="primario" type="submit">Mandame el enlace</button>
    </form>`);
  dlg.querySelector('form').addEventListener('submit', async e => {
    e.preventDefault();
    const f = e.target, mail = f.mail.value.trim(), msj = f.querySelector('.nube-msj');
    if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(mail)){ msj.textContent = 'Revisá el mail: parece que le falta algo.'; return; }
    if(!sb){ msj.textContent = 'No hay conexión con el servidor. Probá de nuevo en un rato.'; return; }
    f.querySelector('button').disabled = true; msj.textContent = 'Mandando…';
    const vuelta = location.origin + location.pathname.replace(/[^/]*$/, '') + 'avatar.html#credencial';
    const {error} = await sb.auth.signInWithOtp({email:mail, options:{emailRedirectTo:vuelta}});
    if(error){
      f.querySelector('button').disabled = false;
      msj.textContent = /rate|seconds/i.test(error.message) ? 'Pediste muchos enlaces seguidos. Esperá un minuto y probá de nuevo.' : 'No se pudo mandar el enlace. Probá de nuevo en un rato.';
      aviso('signInWithOtp', error); return;
    }
    ventana(`<h2 id="nubeTit">Revisá tu mail</h2>
      <p>Te mandamos el enlace a <b>${esc(mail)}</b>. Abrilo <b>en este mismo navegador</b>. Si no llega en un par de minutos, mirá en spam.</p>
      <button class="primario nube-ok" type="button">Listo</button>`);
    dlg.querySelector('.nube-ok').addEventListener('click', () => dlg.close());
  });
}

function ventanaUsuario(msj = ''){
  const sugerido = (leer(CLAVE_PERFIL)?.nombre || sesion.user.email?.split('@')[0] || '').toLowerCase()
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9._]/g, '').slice(0, 20);
  ventana(`<h2 id="nubeTit">Elegí tu @</h2>
    <p>Es tu nombre de usuario: va en la dirección de tu perfil y con él te mencionan. Minúsculas, números, punto o guion bajo (de 3 a 20).</p>
    <form class="nube-form" novalidate>
      <label><span>Usuario</span><span class="nube-arroba"><b>@</b><input name="usuario" maxlength="20" autocomplete="username" spellcheck="false" value="${esc(sugerido)}"></span></label>
      <label class="nube-op"><input type="checkbox" name="acepto"> <span>Tengo 16 años o más y acepto ${LEGALES}</span></label>
      <p class="nube-msj" role="status">${esc(msj)}</p>
      <button class="primario" type="submit">Guardar</button>
    </form>`);
  const f = dlg.querySelector('form');
  f.usuario.addEventListener('input', () => { f.usuario.value = f.usuario.value.toLowerCase().replace(/[^a-z0-9._]/g, ''); });
  f.addEventListener('submit', async e => {
    e.preventDefault();
    const u = f.usuario.value, m = f.querySelector('.nube-msj');
    if(!USUARIO_OK.test(u)){ m.textContent = 'Tiene que tener de 3 a 20 letras minúsculas, números, punto o guion bajo.'; return; }
    if(E.datos?.usuario?.(u)){ m.textContent = 'Ese @ ya está usado. Probá con otro.'; return; }   // los usuarios de ejemplo también cuentan
    if(!f.acepto.checked){ m.textContent = 'Para seguir, marcá que tenés 16 años o más y que aceptás los términos.'; return; }
    f.querySelector('button').disabled = true; m.textContent = 'Guardando…';
    let {error} = await sb.from('perfiles').update({usuario:u, version_terminos:VERSION_TERMINOS}).eq('id', sesion.user.id);
    if(error && /version_terminos/.test(error.message || '')) ({error} = await sb.from('perfiles').update({usuario:u}).eq('id', sesion.user.id));   // sin 11_terminos.sql todavía
    f.querySelector('button').disabled = false;
    if(error){ m.textContent = error.code === '23505' ? 'Ese @ ya está usado. Probá con otro.' : 'No se pudo guardar. Probá de nuevo.'; aviso('usuario', error); return; }
    guardar(CLAVE_CUENTA, Object.assign(leer(CLAVE_CUENTA) || {}, {usuario:u}));
    pintarBoton();
    ventana(`<h2 id="nubeTit">¡Listo, @${esc(u)}!</h2>
      <p>Tu avatar y tu credencial quedan guardados en tu cuenta: los vas a ver igual desde cualquier navegador. Tu perfil público está en <a href="perfil.html?u=${encodeURIComponent(u)}">perfil.html?u=${esc(u)}</a>.</p>
      <button class="primario nube-ok" type="button">Genial</button>`);
    dlg.querySelector('.nube-ok').addEventListener('click', () => dlg.close());
  });
}

// Cuentas que ya tenían @ antes de los términos, o que aceptaron una versión vieja: hay que aceptar para seguir con la cuenta
function ventanaTerminos(antes){
  ventana(`<h2 id="nubeTit">${antes ? 'Cambiaron los términos' : 'Términos y privacidad'}</h2>
    <p>${antes ? 'Actualizamos' : 'Ahora Espejismo tiene'} ${LEGALES}. Te pedimos que los leas y los aceptes para seguir usando tu cuenta.</p>
    <p class="nube-nota">En corto: es para mayores de 16; lo que publicás es tuyo; no vendemos tus datos ni hay publicidad; podés bajar tus datos o borrar tu cuenta cuando quieras.</p>
    <form class="nube-form" novalidate>
      <label class="nube-op"><input type="checkbox" name="acepto"> <span>Tengo 16 años o más y acepto ${LEGALES}</span></label>
      <p class="nube-msj" role="status"></p>
      <div class="nube-acciones"><button class="primario" type="submit">Aceptar</button><button type="button" class="nube-salir">Salir de mi cuenta</button></div>
    </form>`, {cerrable:false});
  const f = dlg.querySelector('form'), m = f.querySelector('.nube-msj');
  f.addEventListener('submit', async e => {
    e.preventDefault();
    if(!f.acepto.checked){ m.textContent = 'Marcá la casilla para aceptar.'; return; }
    f.querySelector('button').disabled = true;
    const {error} = await sb.from('perfiles').update({version_terminos:VERSION_TERMINOS}).eq('id', sesion.user.id);
    f.querySelector('button').disabled = false;
    if(error){ aviso('aceptar términos', error); m.textContent = motivo('No se pudo guardar. Probá de nuevo en un rato.'); return; }
    obligatoria = false; dlg.close();
  });
  f.querySelector('.nube-salir').onclick = async () => { await sb.auth.signOut(); localStorage.removeItem(CLAVE_CUENTA); obligatoria = false; dlg.close(); location.reload(); };
}
async function revisarTerminos(){
  const {data, error} = await sb.from('perfiles').select('usuario, version_terminos').eq('id', sesion.user.id).maybeSingle();
  if(error){ if(!/version_terminos/.test(error.message || '')) aviso('términos', error); return; }   // sin 11_terminos.sql todavía: no se pide
  if(data?.usuario && data.version_terminos !== VERSION_TERMINOS) ventanaTerminos(!!data.version_terminos);
}

function ventanaCuenta(){
  const cuenta = leer(CLAVE_CUENTA) || {};
  if(misClicks) cargarClicks().then(() => { if(dlg.open && dlg.querySelector('.nube-clicks')) dlg.querySelector('.nube-saldo b').textContent = miles(misClicks.saldo); });
  ventana(`<h2 id="nubeTit">${cuenta.usuario ? '@' + esc(cuenta.usuario) : 'Tu cuenta'}</h2>
    <p>Entraste con <b>${esc(sesion.user.email || '')}</b>. Tu avatar y tu credencial se guardan en tu cuenta cada vez que los guardás.</p>
    <p class="nube-msj" role="status">${boton.dataset.estado === 'error' ? 'El último guardado en la cuenta falló: quedó solo en este navegador. Volvé a guardar en un rato.' : ''}</p>
    <div class="nube-acciones">
      ${cuenta.usuario ? `<a class="boton" href="perfil.html?u=${encodeURIComponent(cuenta.usuario)}">Ver mi perfil público</a>` : '<button class="primario nube-usr" type="button">Elegir mi @</button>'}
      ${soyAdmin ? '<a class="boton" href="admin.html">Panel de admin</a>' : ''}
      <button class="nube-salir" type="button">Salir</button>
    </div>
    ${bloqueadosPorMi().length ? `<details class="nube-bloq"><summary>Personas que bloqueaste (${bloqueadosPorMi().length})</summary>
      <ul>${bloqueadosPorMi().map(u => `<li><b>@${esc(u)}</b><button type="button" data-u="${esc(u)}">Desbloquear</button></li>`).join('')}</ul></details>` : ''}
    ${misClicks ? `<section class="nube-bloq nube-clicks" aria-labelledby="nubeClicks"><h3 id="nubeClicks">Tus clicks</h3>
      <p class="nube-saldo"><b>${miles(misClicks.saldo)}</b> clicks${misClicks.racha > 1 ? ` · ${misClicks.racha} días seguidos entrando` : ''}</p>
      <details><summary>Últimos movimientos</summary><ul>${misClicks.ultimos.map(m => `<li><span>${esc(m.detalle || m.motivo)}</span><b class="${m.cantidad < 0 ? 'resta' : ''}">${m.cantidad > 0 ? '+' : ''}${miles(m.cantidad)}</b></li>`).join('')}</ul></details>
      <p class="nube-nota">Se ganan entrando cada día, publicando, cuando a otros les gustan tus fotos o visitan tu loft, y con los objetivos. Se gastan en lugares, muebles y prendas especiales.</p></section>` : ''}
    <section class="nube-bloq nube-datos" aria-labelledby="nubeDatos"><h3 id="nubeDatos">Tus datos y tu cuenta</h3>
      <p class="nube-nota">Podés bajar en un archivo todo lo que Espejismo guarda de tu cuenta, o borrarla.</p>
      <p class="nube-msj" role="status"></p>
      <div class="nube-acciones"><button type="button" class="nube-bajar">Descargar mis datos</button><button type="button" class="nube-ir-borrar">Borrar mi cuenta…</button></div>
      <p class="nube-legales"><a href="terminos.html">Términos</a> · <a href="privacidad.html">Privacidad</a> · <a href="mailto:lynx.animacion@gmail.com">Contacto</a></p></section>`);
  dlg.querySelector('.nube-usr')?.addEventListener('click', () => ventanaUsuario());
  dlg.querySelector('.nube-datos .nube-bajar').onclick = async (e) => {
    const m = dlg.querySelector('.nube-datos .nube-msj'); e.target.disabled = true;
    m.textContent = (await descargarDatos()) ? 'Listo: se bajó el archivo con tus datos.' : motivo('No se pudieron bajar tus datos. Probá de nuevo en un rato.');
    e.target.disabled = false;
  };
  dlg.querySelector('.nube-ir-borrar').onclick = () => ventanaBorrar();
  dlg.querySelector('.nube-bloq')?.addEventListener('click', async e => {
    const b = e.target.closest('button[data-u]'); if(!b) return;
    b.disabled = true;
    if(await bloquear(b.dataset.u, false)) b.closest('li').innerHTML = `<b>@${esc(b.dataset.u)}</b><span>Desbloqueada</span>`;
    else b.disabled = false;
  });
  dlg.querySelector('.nube-salir').addEventListener('click', async () => {
    await sb.auth.signOut();
    localStorage.removeItem(CLAVE_CUENTA);
    dlg.close();
    // lo guardado en este navegador queda: sigue siendo tu copia local
  });
}

boton.addEventListener('click', () => sesion ? ventanaCuenta() : ventanaEntrar());

// ---------- Arranque ----------
const api = {subir, subirLoft, perfilPublico, loftPublico, sumarVisita,
  muro, posteosDe, publicar, borrarPosteo, meGusta, comentar, borrarComentario, amigo,
  escucharMuro, lugares, lugar, plaza, guardarPlaza, abrirLugar, cambiarLugar, cambiarStencil, soltarLugar, buscarGente, canal, cerrarCanal, reconectarVivo,
  firmar, verificar, bloquear, bloqueadosPorMi, oculto, bajarBloqueos,
  esAdmin, admin, adminBorrarPosteo, olvidarLlaves,
  get suspendida(){ return !!miSuspension; }, textoSuspension, motivo, descargarDatos, borrarCuenta, cuentaLista,
  get clicks(){ return misClicks; }, catalogo, precio, tengo, premio:(m) => premios.get(m), comprar, cargarClicks, revisarLogros, denunciar, get sesion(){ return sesion; }, get usuario(){ return leer(CLAVE_CUENTA)?.usuario || null; }};
pintarBoton();
try{
  const {createClient} = await cargarSupabase();
  // realtime.worker: la señal de "sigo acá" del canal en vivo corre en un Worker, así no se frena cuando la pestaña
// queda en segundo plano (si se frena, Supabase corta la conexión y los demás dejan de verte)
  sb = createClient(URL_SUPABASE, CLAVE_PUBLICA, {auth:{persistSession:true, detectSessionInUrl:true, flowType:'pkce'}, realtime:{worker:true}});
  const {data, error} = await sb.auth.getSession();   // si venís del enlace del mail, acá se canjea el ?code= por la sesión
  if(error) aviso('sesión', error);
  sesion = data?.session || null;
  limpiarCodigo();
  pintarBoton();
  sb.auth.onAuthStateChange((evento, s) => {
    const antes = sesion; sesion = s;
    pintarBoton();
    if(evento === 'SIGNED_IN' && !antes) alEntrar();   // entraste desde otra pestaña
    if(evento === 'SIGNED_OUT'){ localStorage.removeItem(CLAVE_CUENTA); localStorage.removeItem(CLAVE_BLOQUEOS); miLlave = null; soyAdmin = null; sinLeer = 0; avisosAndan = false; pintarCampana(); if(canalAvisos){ sb.removeChannel(canalAvisos); canalAvisos = null; } }
  });
  E.nube = api;
  cargarCatalogo();
  E._nubeLista?.(api);
  if(sesion) await alEntrar();
  cuentaResuelta();
}catch(e){
  cuentaResuelta?.();
  aviso('sin conexión con Supabase: el sitio sigue funcionando solo en este navegador', e);
  E._nubeLista?.(null);
}

// el enlace del mail deja ?code= en la dirección: se saca para que recargar no intente usarlo de nuevo
function limpiarCodigo(){
  const u = new URL(location.href);
  if(!u.searchParams.has('code')) return;
  u.searchParams.delete('code'); history.replaceState(null, '', u);
}

async function alEntrar(){
  if(await bajar()) return new Promise(() => {});   // la página se está recargando: lo demás (pedir el @, los términos) va después
  await esAdmin();
  await cargarClicks();
  pintarBoton();
  await avisarSuspension();
  if(misClicks && !miSuspension) cobrarDiario().then(() => revisarLogros(true));   // premio de hoy y objetivos pendientes
  escucharAvisos();
  // sin @ todavía: se pide una vez por visita (se puede elegir después desde el botón de la cuenta)
  if(!leer(CLAVE_CUENTA)?.usuario && !sessionStorage.getItem('espejismo-nube-pidio-usuario')){
    sessionStorage.setItem('espejismo-nube-pidio-usuario', '1');
    ventanaUsuario();
  }else if(leer(CLAVE_CUENTA)?.usuario){
    // si está abierto el aviso de suspensión, los términos aparecen cuando se cierra (sin frenar el resto de la página)
    if(dlg.open) dlg.addEventListener('close', () => revisarTerminos(), {once:true}); else revisarTerminos();
  }
}
