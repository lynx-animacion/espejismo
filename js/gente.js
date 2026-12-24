// ESPEJISMO · Gente: buscar cuentas por @, nombre o crew, y agregarlas a amigos.
// Sin búsqueda muestra las cuentas más nuevas. Las personas de ejemplo (js/datos.js) aparecen aparte mientras haya
// poca gente real. Las cuentas bloqueadas (para los dos lados) y las suspendidas no aparecen (lo resuelve la base).
{
const $ = (id) => document.getElementById(id);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const DATOS = window.ESPEJISMO.datos;
const POCAS = 6;   // con menos cuentas reales que esto, se muestran también las de ejemplo
let tt; const toast = (m) => { const t = $('toast'); t.textContent = m; t.classList.add('on'); clearTimeout(tt); tt = setTimeout(() => t.classList.remove('on'), 2600); };
const nube = () => window.ESPEJISMO.nube;
const yo = () => nube()?.usuario;

function tarjeta(u, ejemplo){
  const id = ejemplo ? u.id : u.usuario, nombre = ejemplo ? u.nombre : (u.nombre || '@' + u.usuario);
  const retrato = ejemplo ? u.retrato : u.retrato_url;
  const extra = [u.crew && 'Crew ' + u.crew, u.barrio].filter(Boolean).map(esc).join(' · ');
  const propio = !ejemplo && id === yo(), amigo = DATOS.esAmigo(id);
  return `<article class="tarjeta panel">
    ${retrato ? `<img src="${esc(retrato)}" alt="" loading="lazy">` : '<span class="sin-retrato" aria-hidden="true"></span>'}
    <div class="datos"><b>${esc(nombre)}</b><span class="arroba">@${esc(id)}${ejemplo ? ' · de ejemplo' : ''}</span>${extra ? `<small>${extra}</small>` : ''}${u.frase ? `<q>${esc(u.frase)}</q>` : ''}</div>
    <div class="acciones"><a class="boton" href="perfil.html?u=${encodeURIComponent(id)}">Ver perfil</a>
      ${propio ? '<span class="vos">Sos vos</span>' : `<button type="button" data-amigo="${esc(id)}" aria-pressed="${amigo}"${amigo ? ' class="ya"' : ' class="primario"'}>${amigo ? 'Amigos ✓' : '+ Agregar'}</button>`}</div>
  </article>`;
}

let pedido = 0;
async function buscar(q){
  const n = ++pedido, t = q.trim();
  $('tRes').textContent = t ? `Resultados para “${t}”` : 'Gente nueva en la ciudadela';
  $('estado').textContent = 'Buscando…';
  const lista = nube() ? await nube().buscarGente(t) : null;
  if(n !== pedido) return;   // llegó una búsqueda más nueva
  const reales = (lista || []).filter(u => u.usuario);
  $('resultados').innerHTML = reales.map(u => tarjeta(u, false)).join('');
  // de ejemplo: si hay poca gente real (o sin conexión), las que coinciden con la búsqueda
  const tl = t.toLowerCase().replace(/^@/, '');
  const ejemplos = (lista === null || lista.length < POCAS) ? DATOS.USUARIOS.filter(u => !tl || [u.id, u.nombre, u.crew].some(x => String(x || '').toLowerCase().includes(tl))) : [];
  $('secEjemplo').hidden = !ejemplos.length;
  $('ejemplos').innerHTML = ejemplos.map(u => tarjeta(u, true)).join('');
  $('estado').textContent = lista === null && !nube() ? 'Sin conexión: solo se ven las personas de ejemplo.'
    : !reales.length && !ejemplos.length ? (t ? `No encontramos a nadie con “${t}”.` : 'Todavía no hay gente nueva.')
    : !reales.length && t ? `Ninguna cuenta real coincide con “${t}”.` : '';
  history.replaceState(null, '', t ? '?q=' + encodeURIComponent(t) : location.pathname);
}

$('fBuscar').addEventListener('submit', e => { e.preventDefault(); buscar($('q').value); });
let espera; $('q').addEventListener('input', () => { clearTimeout(espera); espera = setTimeout(() => buscar($('q').value), 350); });
document.querySelector('main').addEventListener('click', async e => {
  const b = e.target.closest('[data-amigo]'); if(!b) return;
  const id = b.dataset.amigo, ahora = !DATOS.esAmigo(id), real = !DATOS.USUARIOS.some(u => u.id === id);
  if(real && !nube()?.sesion){ toast('Entrá con tu cuenta para agregar amigos.'); document.querySelector('.nube-btn')?.click(); return; }
  if(real && ahora && nube().suspendida){ toast(nube().textoSuspension()); return; }
  b.disabled = true;
  const ok = await DATOS.setAmigo(id, ahora);
  b.disabled = false;
  if(!ok){ toast(nube()?.motivo('No se pudo guardar. Probá de nuevo en un rato.') ?? 'No se pudo guardar.'); return; }
  b.setAttribute('aria-pressed', ahora); b.className = ahora ? 'ya' : 'primario'; b.textContent = ahora ? 'Amigos ✓' : '+ Agregar';
  toast(ahora ? `Agregaste a @${id}: sus fotos aparecen en "De tus amigos".` : `Ya no son amigos con @${id}`);
});

// arranque: con la nube lista (o sin conexión a los 6 segundos)
const q0 = new URLSearchParams(location.search).get('q') || '';
$('q').value = q0;
Promise.race([window.ESPEJISMO.nubeLista || null, new Promise(r => setTimeout(() => r(null), 6000))]).then(() => buscar(q0));
}
