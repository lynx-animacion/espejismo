// ESPEJISMO · común a todas las páginas: color de fondo del usuario y su avatar en la cabecera.
{
  // la nube (js/nube.js, módulo) avisa cuando está lista: ESPEJISMO.nubeLista se resuelve con su API, o con null sin conexión
  window.ESPEJISMO = window.ESPEJISMO || {};
  window.ESPEJISMO.nubeLista = new Promise(r => { window.ESPEJISMO._nubeLista = r; });
  const leer = (k) => { try{ return JSON.parse(localStorage.getItem(k) || 'null'); }catch{ return null; } };
  const fondo = leer('espejismo-monoambiente-v1')?.habitacion?.colorFondo;
  if(typeof fondo === 'string' && /^#[0-9a-f]{6}$/i.test(fondo)) document.documentElement.style.setProperty('--fondo', fondo);
  const retrato = leer('espejismo-avatar-v1')?.retrato;
  const ponerRetrato = () => {
    if(typeof retrato !== 'string' || !/^(data:image\/|https:\/\/)/.test(retrato)) return;   // la foto guardada en el navegador o la de tu cuenta
    document.querySelectorAll('.yo img').forEach(img => { img.src = retrato; });
  };
  if(document.readyState === 'loading') document.addEventListener('DOMContentLoaded', ponerRetrato); else ponerRetrato();
}

// Si algo falla mientras carga una página 3D (loft, plaza, espacio, avatar), la pantalla de carga lo dice en vez de quedar
// trabada: muestra el error, para poder contarlo, y botones para reintentar o ir al muro. También avisa si el navegador
// no tiene WebGL (el 3D), que es lo primero que hay que revisar cuando no carga ninguna página 3D.
{
  const errores = [];
  const mostrar = (msg) => {
    const c = document.getElementById('carga'); if(!c || c.dataset.error) return;
    c.dataset.error = '1';
    const caja = c.querySelector('p') || c;
    caja.innerHTML = '';
    const t = document.createElement('span'); t.textContent = 'No pudo terminar de cargar. '; caja.append(t);
    const d = document.createElement('code'); d.textContent = String(msg).slice(0, 220);
    d.style.cssText = 'display:block;margin:8px 0;font:12px/1.35 monospace;text-transform:none;white-space:pre-wrap;word-break:break-word;user-select:all';
    caja.append(d);
    const fila = document.createElement('span'); fila.style.cssText = 'display:flex;gap:8px;justify-content:center;flex-wrap:wrap;margin-top:6px';
    const b1 = document.createElement('button'); b1.type = 'button'; b1.textContent = 'Reintentar'; b1.onclick = () => location.reload();
    const b2 = document.createElement('a'); b2.href = 'muro.html'; b2.textContent = 'Ir al muro';
    for(const b of [b1, b2]) b.style.cssText = 'min-height:40px;padding:0 14px;border:3px solid #111;background:#ffd400;color:#111;font:inherit;font-weight:900;text-decoration:none;display:inline-flex;align-items:center;cursor:pointer';
    fila.append(b1, b2); caja.append(fila);
  };
  window.ESPEJISMO.errorDeCarga = mostrar;
  const anotar = (msg) => { errores.push(msg); if(document.getElementById('carga')) mostrar(msg); };
  window.addEventListener('error', e => {
    const el = e.target;
    if(el && el !== window){
      // un script que no se pudo bajar sí frena la página; una imagen o una hoja de estilo, no
      if(el.tagName === 'SCRIPT') anotar('No se pudo bajar ' + (el.src || 'un script').split('/').pop() + '. Revisá la conexión, o si un bloqueador de anuncios lo está frenando.');
      return;
    }
    anotar(e.message + (e.filename ? ` (${e.filename.split('/').pop()}:${e.lineno})` : ''));
  }, true);
  window.addEventListener('unhandledrejection', e => { const r = e.reason; anotar((r && (r.stack?.split('\n').slice(0, 2).join(' · ') || r.message)) || String(r)); });
  const revisarWebGL = () => {
    if(!document.getElementById('carga')) return;
    let ok = false;
    try{ const c = document.createElement('canvas'); ok = !!(c.getContext('webgl2') || c.getContext('webgl')); }catch{}
    if(!ok) mostrar('Este navegador no tiene el 3D (WebGL) activado. Probá activar la aceleración por hardware en la configuración del navegador, o entrá desde otro navegador.');
  };
  if(document.readyState === 'loading') document.addEventListener('DOMContentLoaded', revisarWebGL); else revisarWebGL();
}
