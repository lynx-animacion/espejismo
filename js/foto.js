// ESPEJISMO · Modo foto (componente reutilizable: el loft y los espacios en vivo: plazas, bares y discotecas).
// La página que lo usa le pasa su escena, cámara, controles y avatar con iniciarFoto(ctx).
// Estilos en css/foto.css. Las fotos publicadas se guardan con el formato que leerá el muro.

import {esPose, nombrePose} from './motor.js?v=7';

const ALTURA = {min:0.3, max:9};   // altura del punto de mira de la cámara, en metros del loft

const CLAVE_MURO = 'espejismo-muro-v1';
const ANCHO = 1600, ALTO = 1200;   // la foto sale en 4:3, igual que en el muro
const MAX_FOTOS = 8;               // tope en el navegador (localStorage), sin cuenta; con la cuenta las fotos van a la nube
const SPLAT = 'M100 30c16 0 14 22 30 20s20-14 28-2-12 22 0 32 28 10 24 24-24 4-26 18 16 26 2 34-22-14-34-8-8 32-24 30-6-28-20-32-28 16-36 4 16-22 8-32-30-2-26-18 30-4 32-18-18-26-4-34 24 12 32 0-4-30 18-30z';
const ICON_CAM = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 8h4l2-3h6l2 3h4v11H3z"/><circle cx="12" cy="13" r="3.5"/></svg>';
const ICON_X = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>';
const FILTROS = [['original','Original'],['serigrafia','Serigrafía'],['fotocopia','Fotocopia'],['stencil','Stencil'],['monotono','Monotono']];
// Tintas para Stencil y Monotono (la primera opción es el color de fondo del loft)
const TINTAS = [['#ff5a4e','Coral'],['#ffd400','Amarillo'],['#00c2d1','Cian'],['#7b4dff','Violeta'],['#ff4fa3','Rosa'],['#00b56a','Verde'],['#1f6bff','Azul']];
const CON_TINTA = new Set(['stencil','monotono']);

const esc = (s) => String(s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const leer = (k) => { try{ return JSON.parse(localStorage.getItem(k) || 'null'); }catch{ return null; } };

export function iniciarFoto(ctx){
  const {THREE, renderer, camera, controls, avatar, vista, app} = ctx;
  // primero las poses del modelo (clips "pose_…"), después parado y en movimiento
  const clips = Object.keys(avatar.acc).sort((a,b) => (esPose(b) - esPose(a)) || (a === 'parado' ? -1 : b === 'parado' ? 1 : 0));
  const st = {activo:false, pose:clips.find(esPose) ?? (clips.includes('parado') ? 'parado' : clips[0]), momento:0, giro:0, giroBase:0,
              filtro:'original', tinta:null, firma:true, visibilidad:'publico', crudo:null, ofs:{x:0,y:0}, guardado:null};

  // ---------- Interfaz ----------
  const bCam = document.createElement('button');
  bCam.className = 'foto-btn'; bCam.title = 'Modo foto (F)'; bCam.setAttribute('aria-label','Modo foto');
  bCam.innerHTML = ICON_CAM;
  vista.append(bCam);

  const ui = document.createElement('div');
  ui.className = 'foto-ui'; ui.hidden = true;
  ui.innerHTML = `
  <div class="foto-panel panel">
    <div class="cab"><b>Modo foto</b><button class="foto-salir" aria-label="Salir del modo foto" title="Salir (Esc)">${ICON_X}</button></div>
    <div class="foto-secs">
      <div class="foto-sec"><span>Pose</span><div class="tabs foto-poses"></div></div>
      <label class="foto-sec"><span>Momento de la pose</span><input type="range" class="foto-momento" min="0" max="1" step="0.01" value="0"></label>
      <label class="foto-sec"><span>Girar avatar</span><input type="range" class="foto-giro" min="-180" max="180" step="5" value="0"></label>
      <label class="foto-sec"><span>Altura de la cámara</span><input type="range" class="foto-altura" min="${ALTURA.min}" max="${ALTURA.max}" step="0.05" value="1.6"></label>
      <p class="foto-tip">Arrastrá para encuadrar · rueda o pellizco para acercar · clic derecho o dos dedos para desplazar</p>
    </div>
  </div>
  <div class="foto-area">
    <div class="visor"></div>
    <div class="sticker obturador"><svg viewBox="0 0 200 200" fill="currentColor" aria-hidden="true"><path d="${SPLAT}"/><circle cx="16" cy="40" r="6"/><circle cx="186" cy="168" r="7"/></svg>
      <button class="fab foto-disparar">${ICON_CAM}<span>Sacar foto</span></button></div>
    <div class="flash"></div>
  </div>`;
  vista.append(ui);
  const $ = (s) => ui.querySelector(s);
  const area = $('.foto-area'), visor = $('.visor');

  const dlg = document.createElement('dialog');
  dlg.className = 'foto-dlg';
  dlg.innerHTML = `
  <h2>Tu foto</h2>
  <div class="foto-cuerpo">
    <canvas class="foto-lienzo" width="${ANCHO}" height="${ALTO}" aria-label="Vista previa de la foto"></canvas>
    <div class="foto-opc">
      <div class="foto-sec"><span>Filtro</span><div class="tabs foto-filtros">${FILTROS.map(([id,n])=>`<button data-f="${id}">${n}</button>`).join('')}</div></div>
      <div class="foto-sec foto-tinta-sec" hidden><span>Tinta</span><div class="foto-tintas"></div></div>
      <div class="foto-sec"><button class="foto-firma" aria-pressed="true">Firma Espejismo</button></div>
      <label class="foto-sec"><span>Texto</span><textarea class="foto-texto" maxlength="200" rows="3" placeholder="Contá algo de la foto"></textarea></label>
      <div class="foto-sec"><span>Quién la ve</span><div class="tabs foto-vis"><button data-v="publico">Público</button><button data-v="amigos">Solo amigos</button></div></div>
      <div class="foto-acc">
        <button class="primario foto-publicar">Publicar en el muro</button>
        <button class="foto-bajar" hidden>Descargar</button>
        <button class="foto-otra">Sacar otra</button>
      </div>
      <div class="foto-ok" hidden><b>¡Publicada!</b><a class="boton primario" href="muro.html">Ver en el muro</a></div>
    </div>
  </div>`;
  document.body.append(dlg);
  const d$ = (s) => dlg.querySelector(s);
  const lienzo = d$('.foto-lienzo'), lctx = lienzo.getContext('2d');
  // las descargas no funcionan dentro de un marco (como la vista de prueba); en el sitio sí
  if(window.top === window.self) d$('.foto-bajar').hidden = false;

  // ---------- Visor y cámara ----------
  function medir(){
    if(!st.activo) return;
    const cv = renderer.domElement.getBoundingClientRect(), ar = area.getBoundingClientRect();
    const pad = 22, aw = ar.width - pad*2, ah = ar.height - pad*2;
    let w = aw, h = aw*3/4; if(h > ah){ h = ah; w = ah*4/3; }
    const x = ar.left - cv.left + (ar.width - w)/2, y = ar.top - cv.top + (ar.height - h)/2;
    Object.assign(visor.style, {left:(x - (ar.left - cv.left))+'px', top:(y - (ar.top - cv.top))+'px', width:w+'px', height:h+'px'});
    st.visor = {x, y, w, h, cw:cv.width, ch:cv.height};
    // el centro de la cámara se dibuja en el centro del visor
    st.ofs = {x: cv.width/2 - (x + w/2), y: cv.height/2 - (y + h/2)};
    camera.setViewOffset(cv.width, cv.height, st.ofs.x, st.ofs.y, cv.width, cv.height);
  }
  new ResizeObserver(medir).observe(area);

  // ---------- Pose ----------
  const poses = $('.foto-poses');
  const nombre = ctx.nombrePose ?? nombrePose;   // los espacios cambian algún nombre ("Mostrando el loft" → "Mostrando la plaza")
  poses.innerHTML = clips.map(n => `<button data-p="${esc(n)}">${esc(nombre(n))}</button>`).join('');
  const momento = $('.foto-momento').closest('.foto-sec');
  function aplicarPose(){
    if(!avatar.mixer) return;
    for(const a of Object.values(avatar.acc)) a.stop();
    const a = avatar.acc[st.pose]; if(!a) return;
    a.reset(); a.setEffectiveWeight(1); a.play(); a.paused = true;
    a.time = st.momento * a.getClip().duration * 0.999;
    avatar.mixer.update(0);
    momento.hidden = !!a.getClip().userData?.cuadro;   // las poses son de un solo cuadro: no hay momento para elegir
    avatar.root.rotation.y = st.giroBase + THREE.MathUtils.degToRad(st.giro);
    ctx.alPosar?.(st.pose, avatar.root.rotation.y);   // en los espacios en vivo, los demás te ven posar
    poses.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', b.dataset.p === st.pose));
  }
  poses.addEventListener('click', e => { const b = e.target.closest('button'); if(!b) return; st.pose = b.dataset.p; aplicarPose(); });
  $('.foto-momento').addEventListener('input', e => { st.momento = +e.target.value; aplicarPose(); });
  $('.foto-giro').addEventListener('input', e => { st.giro = +e.target.value; aplicarPose(); });

  // ---------- Altura de la cámara ----------
  // Sube o baja la cámara entera (y el punto al que mira) sin cambiar el ángulo, como una grúa.
  // También se puede arrastrar: botón derecho en PC, dos dedos en el celular (en el modo foto el desplazamiento es vertical).
  const altura = $('.foto-altura');
  altura.addEventListener('input', () => {
    const dy = +altura.value - controls.target.y;
    controls.target.y += dy; camera.position.y += dy; controls.update();
  });
  controls.addEventListener('change', () => {
    if(!st.activo) return;
    // que la cámara no se meta bajo el piso ni el punto de mira se escape del loft
    controls.target.y = Math.max(ALTURA.min, Math.min(ALTURA.max, controls.target.y));
    if(camera.position.y < 0.3) camera.position.y = 0.3;
    altura.value = controls.target.y;
  });

  // ---------- Entrar / salir ----------
  function entrar(){
    if(st.activo || !avatar.root) return;
    if(ctx.isEditando()) ctx.setEdicion(false);
    st.activo = true; ctx.setModoFoto(true);
    app.classList.add('foto'); ui.hidden = false;
    avatar.camino = []; if(ctx.destino) ctx.destino.visible = false;
    st.guardado = {pos:camera.position.clone(), tgt:controls.target.clone(), minD:controls.minDistance, minP:controls.minPolarAngle, maxP:controls.maxPolarAngle, minA:controls.minAzimuthAngle, maxA:controls.maxAzimuthAngle, ssp:controls.screenSpacePanning};
    controls.minDistance = 2.5; controls.minPolarAngle = 0.02; controls.maxPolarAngle = 1.56; controls.minAzimuthAngle = -Infinity; controls.maxAzimuthAngle = Infinity;
    controls.screenSpacePanning = true;   // arrastrar para desplazar también sube y baja la cámara
    // arranca encuadrando al avatar de cuerpo entero
    const p = avatar.root.position, dir = camera.position.clone().sub(controls.target).setY(0).normalize();
    controls.target.set(p.x, p.y + 1.6, p.z);   // p.y: arriba de una tarima
    camera.position.set(p.x + dir.x*9, p.y + 3.2, p.z + dir.z*9);
    controls.update();
    st.giroBase = avatar.root.rotation.y; st.giro = 0; st.momento = 0;
    $('.foto-giro').value = 0; $('.foto-momento').value = 0; altura.value = controls.target.y;
    aplicarPose(); medir();
  }
  function salir(){
    if(!st.activo) return;
    st.activo = false; ctx.setModoFoto(false);
    app.classList.remove('foto'); ui.hidden = true;
    camera.clearViewOffset();
    const g = st.guardado;
    controls.minDistance = g.minD; controls.minPolarAngle = g.minP; controls.maxPolarAngle = g.maxP; controls.minAzimuthAngle = g.minA; controls.maxAzimuthAngle = g.maxA; controls.screenSpacePanning = g.ssp;
    camera.position.copy(g.pos); controls.target.copy(g.tgt); controls.update();
    for(const a of Object.values(avatar.acc)){ a.paused = false; a.stop(); }
    avatar.actual = null; avatar.modo = null; ctx.anim('parado');
    ctx.resize();
  }
  bCam.onclick = entrar;
  $('.foto-salir').onclick = salir;
  addEventListener('keydown', e => {
    if(dlg.open || e.target.closest?.('input,textarea')) return;
    if((e.key === 'f' || e.key === 'F') && !ctx.isEditando()){ st.activo ? salir() : entrar(); }
    else if(e.key === 'Escape' && st.activo) salir();
  });

  // ---------- Captura ----------
  function capturar(){
    const v = st.visor, pr = renderer.getPixelRatio(), size = renderer.getSize(new THREE.Vector2());
    // dibuja solo lo que está dentro del visor, en alta resolución
    camera.setViewOffset(v.cw, v.ch, v.x + st.ofs.x, v.y + st.ofs.y, v.w, v.h);
    renderer.setPixelRatio(1); renderer.setSize(ANCHO, ALTO, false);
    renderer.render(ctx.scene, camera);
    const c = document.createElement('canvas'); c.width = ANCHO; c.height = ALTO;
    const cx = c.getContext('2d');
    cx.fillStyle = ctx.colorFondo(); cx.fillRect(0, 0, ANCHO, ALTO);   // el fondo de la escena es transparente
    cx.drawImage(renderer.domElement, 0, 0);
    renderer.setPixelRatio(pr); renderer.setSize(size.x, size.y, false);
    medir();
    st.crudo = cx.getImageData(0, 0, ANCHO, ALTO);
  }

  // ---------- Filtros y firma ----------
  const hex = (h) => [1,3,5].map(i => parseInt(h.slice(i,i+2), 16));
  const TRAMA = 13;   // tamaño de la celda de la trama de la fotocopia, en píxeles de la foto (1600 × 1200)
  const tinta = () => st.tinta ?? ctx.colorFondo();
  const luminancia = (d) => { const L = new Float32Array(ANCHO*ALTO); for(let i=0, k=0; i<d.length; i+=4, k++) L[k] = (0.299*d[i] + 0.587*d[i+1] + 0.114*d[i+2]) / 255; return L; };
  // desenfoque de caja (horizontal y vertical) para que el stencil salga con formas limpias
  function suavizar(L, r){
    const t = new Float32Array(L.length), n = 2*r + 1;
    for(let y=0; y<ALTO; y++){ let a = 0; for(let x=-r; x<=r; x++) a += L[y*ANCHO + Math.min(ANCHO-1, Math.max(0, x))];
      for(let x=0; x<ANCHO; x++){ t[y*ANCHO + x] = a / n; a += L[y*ANCHO + Math.min(ANCHO-1, x + r + 1)] - L[y*ANCHO + Math.max(0, x - r)]; } }
    const o = new Float32Array(L.length);
    for(let x=0; x<ANCHO; x++){ let a = 0; for(let y=-r; y<=r; y++) a += t[Math.min(ALTO-1, Math.max(0, y))*ANCHO + x];
      for(let y=0; y<ALTO; y++){ o[y*ANCHO + x] = a / n; a += t[Math.min(ALTO-1, y + r + 1)*ANCHO + x] - t[Math.max(0, y - r)*ANCHO + x]; } }
    return o;
  }
  // ruido fijo (siempre el mismo para la misma foto) para el rocío del aerosol
  const rocio = () => (k) => { let h = (k * 2654435761) >>> 0; h ^= h >>> 15; h = Math.imul(h, 2246822519) >>> 0; h ^= h >>> 13; return (h & 1023) / 1023; };
  function componer(){
    const img = new ImageData(new Uint8ClampedArray(st.crudo.data), ANCHO, ALTO), d = img.data;
    if(st.filtro === 'serigrafia'){
      // tres tintas planas: negro, el color de fondo y papel
      const tintas = [[17,17,17], hex(ctx.colorFondo()), [244,244,240]];
      for(let i=0; i<d.length; i+=4){
        const l = (0.299*d[i] + 0.587*d[i+1] + 0.114*d[i+2]) / 255;
        const t = tintas[l < 0.2 ? 0 : l < 0.62 ? 1 : 2];
        d[i] = t[0]; d[i+1] = t[1]; d[i+2] = t[2];
      }
    } else if(st.filtro === 'fotocopia'){
      // trama de puntos grandes a 45°, como una fotocopia de fanzine: cada punto crece con lo oscuro de su zona
      const L = luminancia(d), C = TRAMA, cos = Math.SQRT1_2, sen = Math.SQRT1_2;
      for(let y=0; y<ALTO; y++) for(let x=0; x<ANCHO; x++){
        const u = (x*cos + y*sen) / C, v = (-x*sen + y*cos) / C;
        const cu = Math.floor(u) + 0.5, cv = Math.floor(v) + 0.5;
        // centro de la celda, de vuelta en píxeles, para leer el tono de esa zona
        const px = Math.min(ANCHO-1, Math.max(0, Math.round((cu*cos - cv*sen) * C))), py = Math.min(ALTO-1, Math.max(0, Math.round((cu*sen + cv*cos) * C)));
        let l = L[py*ANCHO + px]; l = Math.min(1, Math.max(0, (l - 0.5)*1.45 + 0.55));
        const r = Math.sqrt(1 - l) * 0.74, dist = Math.hypot(u - cu, v - cv);
        const t = dist < r ? [17,17,17] : [244,244,240], i = (y*ANCHO + x)*4;
        d[i] = t[0]; d[i+1] = t[1]; d[i+2] = t[2];
      }
    } else if(st.filtro === 'stencil'){
      // dos planos: pintura negra en aerosol sobre una pared de color; formas suavizadas y bordes con rocío
      const L = suavizar(luminancia(d), 3), fondo = hex(tinta()), azar = rocio();
      for(let i=0, k=0; i<d.length; i+=4, k++){
        const borde = Math.abs(L[k] - 0.46) < 0.05 ? (azar(k) - 0.5) * 0.12 : 0;
        const t = L[k] + borde < 0.46 ? [17,17,17] : fondo;
        d[i] = t[0]; d[i+1] = t[1]; d[i+2] = t[2];
      }
    } else if(st.filtro === 'monotono'){
      // una sola tinta: de la tinta casi negra a la tinta plena y al papel
      const c = hex(tinta()), osc = c.map(v => v * 0.16), papel = [244,244,240];
      for(let i=0; i<d.length; i+=4){
        let l = (0.299*d[i] + 0.587*d[i+1] + 0.114*d[i+2]) / 255;
        l = Math.min(1, Math.max(0, (l - 0.5)*1.25 + 0.5));
        for(let j=0; j<3; j++) d[i+j] = l < 0.55 ? osc[j] + (c[j] - osc[j]) * (l / 0.55) : c[j] + (papel[j] - c[j]) * ((l - 0.55) / 0.45);
      }
    }
    lctx.putImageData(img, 0, 0);
    if(st.firma){
      lctx.save();
      lctx.translate(70, ALTO - 70); lctx.rotate(-0.07);
      lctx.font = '64px Stab, Archivo, sans-serif';
      const w = lctx.measureText('ESPEJISMO').width;
      lctx.fillStyle = '#111'; lctx.fillRect(-22, -78, w + 44, 104);
      lctx.fillStyle = '#ffd400'; lctx.fillText('ESPEJISMO', 0, 0);
      lctx.restore();
    }
    dlg.querySelectorAll('.foto-filtros button').forEach(b => b.setAttribute('aria-pressed', b.dataset.f === st.filtro));
    const secTinta = d$('.foto-tinta-sec'); secTinta.hidden = !CON_TINTA.has(st.filtro);
    if(!secTinta.hidden){
      const lista = [[ctx.colorFondo(), ctx.nombreFondo ?? 'Fondo del loft'], ...TINTAS.filter(([c]) => c.toLowerCase() !== ctx.colorFondo().toLowerCase())];
      d$('.foto-tintas').innerHTML = lista.map(([c, n]) => `<button data-c="${c}" aria-label="${n}" title="${n}" aria-pressed="${c.toLowerCase() === tinta().toLowerCase()}" style="background:${c}"></button>`).join('');
    }
    d$('.foto-firma').setAttribute('aria-pressed', st.firma);
    dlg.querySelectorAll('.foto-vis button').forEach(b => b.setAttribute('aria-pressed', b.dataset.v === st.visibilidad));
  }
  d$('.foto-filtros').addEventListener('click', e => { const b = e.target.closest('button'); if(b){ st.filtro = b.dataset.f; componer(); } });
  d$('.foto-tintas').addEventListener('click', e => { const b = e.target.closest('button'); if(b){ st.tinta = b.dataset.c; componer(); } });
  d$('.foto-firma').onclick = () => { st.firma = !st.firma; componer(); };
  d$('.foto-vis').addEventListener('click', e => { const b = e.target.closest('button'); if(b){ st.visibilidad = b.dataset.v; componer(); } });

  $('.foto-disparar').onclick = async () => {
    capturar();
    const fl = $('.flash'); fl.classList.remove('on'); void fl.offsetWidth; fl.classList.add('on');
    try{ await document.fonts.load('64px Stab'); }catch{}
    componer();
    d$('.foto-texto').value = '';
    d$('.foto-acc').hidden = false; d$('.foto-ok').hidden = true;
    dlg.showModal();
  };
  d$('.foto-otra').onclick = () => dlg.close();

  // ---------- Publicar y descargar ----------
  function jpeg(){
    const c = document.createElement('canvas'); c.width = 1200; c.height = 900;
    c.getContext('2d').drawImage(lienzo, 0, 0, 1200, 900);
    return c.toDataURL('image/jpeg', 0.82);
  }
  d$('.foto-publicar').onclick = async () => {
    const texto = d$('.foto-texto').value.trim().slice(0,200), lugar = ctx.lugar?.() ?? 'en su loft';
    // con la cuenta abierta va a la nube (la ve quien corresponda); si no, queda en este navegador
    const nube = window.ESPEJISMO?.nube;
    if(nube?.sesion && nube.suspendida){ ctx.toast(nube.textoSuspension()); return; }
    if(nube?.sesion){
      const b = d$('.foto-publicar'), txt = b.textContent;
      b.disabled = true; b.textContent = 'Publicando…';
      const id = await nube.publicar({foto:jpeg(), texto, visibilidad:st.visibilidad, lugar});
      b.disabled = false; b.textContent = txt;
      if(!id){ ctx.toast(nube.motivo('No se pudo publicar. Probá de nuevo en un rato.')); return; }
      d$('.foto-acc').hidden = true; d$('.foto-ok').hidden = false;
      d$('.foto-ok a').href = 'muro.html#' + id;
      return;
    }
    const muro = Object.assign({meGusta:{}, comentarios:{}, sinAmigos:false, propios:[]}, leer(CLAVE_MURO) || {});
    muro.propios = Array.isArray(muro.propios) ? muro.propios : [];
    const foto = {id:'f' + Date.now().toString(36), foto:jpeg(), texto, visibilidad:st.visibilidad, fecha:Date.now(), lugar};
    muro.propios.unshift(foto);
    muro.propios = muro.propios.slice(0, MAX_FOTOS);
    // si el navegador se queda sin lugar, descarta las más viejas
    for(;;){
      try{ localStorage.setItem(CLAVE_MURO, JSON.stringify(muro)); break; }
      catch{ if(muro.propios.length <= 1){ ctx.toast('No hay lugar para guardar la foto en este navegador'); return; } muro.propios.pop(); }
    }
    d$('.foto-acc').hidden = true; d$('.foto-ok').hidden = false;
    d$('.foto-ok a').href = 'muro.html#' + foto.id;
    ctx.toast('Guardada en este navegador. Entrá con tu cuenta para que la vean los demás.');
  };
  d$('.foto-bajar').onclick = () => {
    lienzo.toBlob(b => {
      const a = document.createElement('a'); a.href = URL.createObjectURL(b);
      a.download = 'espejismo-foto.png'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
    }, 'image/png');
  };

  return {entrar, salir, activo:() => st.activo};
}
