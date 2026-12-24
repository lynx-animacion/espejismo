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
