// ESPEJISMO · Música de lofts y espacios de la ciudadela, con SoundCloud.
// Se carga como script común. Uso:
//   const r = ESPEJISMO.musica.reproductor(contenedor, {url, donde:'el loft de mora.k'});  ...  r.destruir();
//   ESPEJISMO.musica.validar(texto)  -> enlace limpio de SoundCloud, o null
// Por dentro usa el reproductor oficial de SoundCloud (Widget API) escondido, y muestra uno propio con la estética
// de Espejismo, con el crédito y el enlace al tema en SoundCloud (lo piden sus condiciones).
// Los navegadores no dejan sonar una página sin un toque de la persona: la música arranca con el botón ▶.
// Donde el reproductor de SoundCloud no puede cargar (sin conexión, o un hosting que bloquea páginas de otros sitios),
// queda el enlace "Escuchar en SoundCloud".
window.ESPEJISMO = window.ESPEJISMO || {};
{
const API = 'https://w.soundcloud.com/player/api.js';
const ESPERA = 30000;   // ms sin respuesta del reproductor de SoundCloud antes de mostrar el enlace (si responde después, se recupera)
const esc = (s) => String(s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

const SISTEMA = new Set(['discover','you','search','stations','charts','feed','stream','tags','popular','pages','upload','messages','notifications','settings','people','mobile','terms-of-use']);
// Acepta enlaces de soundcloud.com (temas, listas, perfiles) y los cortos de on.soundcloud.com
function validar(texto){
  let u; try{ u = new URL(String(texto || '').trim()); }catch{ return null; }
  if(!/^https?:$/.test(u.protocol)) return null;
  const host = u.hostname.replace(/^(www|m)\./, '');
  if(host !== 'soundcloud.com' && host !== 'on.soundcloud.com') return null;
  const partes = u.pathname.split('/').filter(Boolean);
  if(partes.length < 1) return null;
  // páginas de SoundCloud que no son de un artista (listas automáticas de Descubrir, búsquedas, tu biblioteca…): no se pueden insertar
  if(host === 'soundcloud.com' && SISTEMA.has(partes[0].toLowerCase())) return null;
  return `https://${host}${u.pathname.replace(/\/+$/, '')}`;
}
// "soundcloud.com/forss/flickermood" -> "forss · flickermood", para mostrar antes de que cargue el título
const provisorio = (url) => { const p = new URL(url).pathname.split('/').filter(Boolean).filter(x => x !== 'sets'); return p.map(x => decodeURIComponent(x).replace(/-/g, ' ')).join(' · '); };

let apiLista = null;
const cargarAPI = () => apiLista ??= new Promise((ok, mal) => {
  if(window.SC?.Widget) return ok(window.SC);
  const s = document.createElement('script'); s.src = API; s.async = true;
  s.onload = () => window.SC?.Widget ? ok(window.SC) : mal(new Error('sin SC.Widget'));
  s.onerror = () => { apiLista = null; mal(new Error('no cargó la API de SoundCloud')); };
  document.head.append(s);
});

const ICONO = {
  play:'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 4l13 8-13 8z"/></svg>',
  pausa:'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 4h4v16H6zM14 4h4v16h-4z"/></svg>',
};

function reproductor(contenedor, {url, donde = 'este lugar', alCambiar = null} = {}){
  url = validar(url);
  if(!url || !contenedor) return {destruir(){}};
  const el = document.createElement('div');
  el.className = 'musica'; el.dataset.estado = 'listo';
  el.innerHTML = `<button class="musica-boton" type="button" aria-label="Escuchar la música de ${esc(donde)}">${ICONO.play}</button>
    <div class="musica-texto"><small>Suena en ${esc(donde)}</small><b class="musica-tema">${esc(provisorio(url))}</b>
    <a class="musica-enlace" href="${esc(url)}" target="_blank" rel="noopener">Escuchar en SoundCloud ↗</a></div>
    <span class="musica-eq" aria-hidden="true"><i></i><i></i><i></i></span>`;
  contenedor.append(el);
  const boton = el.querySelector('.musica-boton'), tema = el.querySelector('.musica-tema'), enlace = el.querySelector('.musica-enlace'), rotulo = el.querySelector('small');

  // el reproductor oficial, fuera de la vista
  const marco = document.createElement('iframe');
  marco.className = 'musica-marco'; marco.title = 'Reproductor de SoundCloud'; marco.allow = 'autoplay'; marco.tabIndex = -1; marco.setAttribute('aria-hidden', 'true');
  marco.src = 'https://w.soundcloud.com/player/?' + new URLSearchParams({url, auto_play:'false', visual:'false', show_comments:'false', show_user:'true', single_active:'true'});
  document.body.append(marco);

  let widget = null, listo = false, vivo = true, quierePlay = false;
  const estado = (e) => { if(!vivo) return; el.dataset.estado = e; try{ alCambiar?.(e); }catch{}
    boton.innerHTML = e === 'sonando' ? ICONO.pausa : ICONO.play;
    boton.setAttribute('aria-label', (e === 'sonando' ? 'Pausar' : 'Escuchar') + ' la música de ' + donde);
    boton.disabled = e === 'error';
    if(e === 'error') rotulo.textContent = 'El reproductor no cargó acá';
    if(e === 'cargando') rotulo.textContent = 'Cargando…'; else if(e !== 'error') rotulo.textContent = 'Suena en ' + donde; };
  const fallar = (por) => { if(listo || !vivo || el.dataset.estado === 'error') return; console.warn('[Espejismo · música]', por || `SoundCloud no respondió en ${ESPERA/1000} s`, url); estado('error'); };
  const reloj = setTimeout(fallar, ESPERA);

  cargarAPI().then(SC => {
    if(!vivo) return;
    widget = SC.Widget(marco);
    const E = SC.Widget.Events;
    widget.bind(E.READY, () => {
      listo = true; clearTimeout(reloj); widget.setVolume(70);
      if(el.dataset.estado === 'error') estado('listo');   // cargó tarde: vuelve a estar disponible
      widget.getCurrentSound(s => { if(!s || !vivo) return;
        tema.textContent = s.user?.username ? `${s.title} — ${s.user.username}` : s.title;
        if(s.permalink_url) enlace.href = s.permalink_url; });
      if(quierePlay) widget.play();
    });
    widget.bind(E.PLAY, () => estado('sonando'));
    widget.bind(E.PAUSE, () => estado('pausa'));
    widget.bind(E.FINISH, () => { widget.seekTo(0); widget.play(); });   // un tema solo vuelve a empezar; una lista sigue sola
    widget.bind(E.ERROR, () => { listo = false; fallar('SoundCloud no puede reproducir este enlace (puede que el artista no permita insertarlo)'); });
  }).catch(e => fallar('No cargó la API de SoundCloud: ' + e.message));

  boton.addEventListener('click', () => {
    if(el.dataset.estado === 'sonando'){ widget?.pause(); return; }
    if(listo) widget.play(); else { quierePlay = true; estado('cargando'); }
  });

  return {el, destruir(){ vivo = false; clearTimeout(reloj); try{ widget?.pause(); }catch{} marco.remove(); el.remove(); }};
}

// Mensaje para quien pega un enlace que no sirve
const AYUDA = 'Ese enlace no sirve: pegá el de un tema o una lista de un artista (en SoundCloud: Compartir → Copiar enlace). Las listas automáticas de Descubrir no se pueden insertar.';
window.ESPEJISMO.musica = {validar, reproductor, AYUDA};
}
