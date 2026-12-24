// ESPEJISMO · Tu propio tag (stencil) para los espacios públicos de la ciudadela.
// Toma una imagen (png, jpg, webp o svg) y la pasa a una silueta de un solo color, como un stencil de aerosol:
// lo oscuro queda pintado y lo claro (o transparente) queda vacío. Sale un png de 128x128 con fondo transparente.
// editarStencil(archivo) abre una ventana con la vista previa, un control de contraste y "Invertir";
// devuelve el png como dataURL, o null si se cancela.

const LADO = 128, MARGEN = 6, TINTA = [17, 17, 17];

function cargar(archivo){
  return new Promise((ok, mal) => {
    const url = URL.createObjectURL(archivo), img = new Image();
    img.onload = () => { URL.revokeObjectURL(url); ok(img); };
    img.onerror = () => { URL.revokeObjectURL(url); mal(new Error('No se pudo leer la imagen')); };
    img.src = url;
  });
}
// la imagen en un cuadrado de LADO, centrada y sin deformar; devuelve sus píxeles
function muestrear(img){
  const c = document.createElement('canvas'); c.width = c.height = LADO;
  const g = c.getContext('2d', {willReadFrequently:true});
  const w = img.naturalWidth || img.width || LADO, h = img.naturalHeight || img.height || LADO;
  const k = (LADO - MARGEN * 2) / Math.max(w, h);
  g.drawImage(img, (LADO - w * k) / 2, (LADO - h * k) / 2, w * k, h * k);
  return g.getImageData(0, 0, LADO, LADO);
}
// brillo de cada píxel (255 = transparente, cuenta como fondo)
function brillos(d){
  const b = new Uint8Array(LADO * LADO);
  for(let i = 0; i < b.length; i++){
    const a = d.data[i * 4 + 3];
    b[i] = a < 128 ? 255 : Math.round(0.299 * d.data[i * 4] + 0.587 * d.data[i * 4 + 1] + 0.114 * d.data[i * 4 + 2]);
  }
  return b;
}
// umbral automático (Otsu): el corte que mejor separa lo oscuro de lo claro
export function umbralAuto(b){
  const hist = new Array(256).fill(0); for(const v of b) hist[v]++;
  const total = b.length; let suma = 0; for(let i = 0; i < 256; i++) suma += i * hist[i];
  let sB = 0, wB = 0, mejor = 0, corte = 128;
  for(let t = 0; t < 256; t++){
    wB += hist[t]; if(!wB) continue;
    const wF = total - wB; if(!wF) break;
    sB += t * hist[t];
    const mB = sB / wB, mF = (suma - sB) / wF, v = wB * wF * (mB - mF) ** 2;
    if(v > mejor){ mejor = v; corte = t; }
  }
  return Math.min(250, Math.max(5, corte));   // tinta: brillo <= corte
}
// la silueta: un canvas con la tinta donde el brillo es menor que el umbral (o mayor, invertido)
export function silueta(b, umbral, invertir = false){
  const c = document.createElement('canvas'); c.width = c.height = LADO;
  const g = c.getContext('2d'), d = g.createImageData(LADO, LADO);
  for(let i = 0; i < b.length; i++){
    const tinta = invertir ? (b[i] > umbral && b[i] < 255) : b[i] <= umbral;   // el corte cuenta como oscuro
    if(tinta){ d.data[i * 4] = TINTA[0]; d.data[i * 4 + 1] = TINTA[1]; d.data[i * 4 + 2] = TINTA[2]; d.data[i * 4 + 3] = 255; }
  }
  g.putImageData(d, 0, 0);
  return c;
}

let dlg = null;
export async function editarStencil(archivo){
  if(!archivo) return null;
  if(!/^image\//.test(archivo.type)) throw new Error('Tiene que ser una imagen (png, jpg, webp o svg).');
  if(archivo.size > 5 * 1024 * 1024) throw new Error('La imagen es muy pesada (hasta 5 MB).');
  const b = brillos(muestrear(await cargar(archivo)));
  let umbral = umbralAuto(b), invertir = false;
  if(!dlg){ dlg = document.createElement('dialog'); dlg.className = 'stencil-dlg'; dlg.setAttribute('aria-labelledby', 'stencilTit'); document.body.append(dlg); }
  dlg.innerHTML = `<h2 id="stencilTit">Tu tag</h2>
    <p>Lo oscuro queda pintado y lo claro queda vacío, como un stencil de aerosol.</p>
    <div class="stencil-vista"><canvas width="${LADO}" height="${LADO}" aria-label="Vista previa del tag"></canvas></div>
    <label class="stencil-control"><span>Contraste</span><input type="range" min="5" max="250" value="${umbral}"></label>
    <label class="stencil-op"><input type="checkbox"> Invertir (pintar lo claro)</label>
    <p class="stencil-vacio" role="status"></p>
    <div class="stencil-acciones"><button class="primario" type="button" data-a="ok">Usar este tag</button><button type="button" data-a="no">Cancelar</button></div>`;
  const vista = dlg.querySelector('canvas'), ctx = vista.getContext('2d'), aviso = dlg.querySelector('.stencil-vacio'), ok = dlg.querySelector('[data-a=ok]');
  let actual = null;
  const pintar = () => {
    actual = silueta(b, umbral, invertir);
    ctx.clearRect(0, 0, LADO, LADO); ctx.drawImage(actual, 0, 0);
    // un tag vacío (o todo lleno) no sirve
    const px = actual.getContext('2d').getImageData(0, 0, LADO, LADO).data; let n = 0;
    for(let i = 3; i < px.length; i += 4) if(px[i]) n++;
    const p = n / (LADO * LADO);
    aviso.textContent = p < 0.02 ? 'Casi no queda nada pintado: mové el contraste.' : p > 0.92 ? 'Quedó todo pintado: mové el contraste o probá Invertir.' : '';
    ok.disabled = p < 0.02 || p > 0.92;
  };
  dlg.querySelector('input[type=range]').oninput = (e) => { umbral = +e.target.value; pintar(); };
  dlg.querySelector('input[type=checkbox]').onchange = (e) => { invertir = e.target.checked; pintar(); };
  pintar();
  dlg.showModal();
  return new Promise(res => {
    const fin = (v) => { dlg.onclose = null; if(dlg.open) dlg.close(); res(v); };
    dlg.querySelector('[data-a=no]').onclick = () => fin(null);
    ok.onclick = () => fin(actual.toDataURL('image/png'));
    dlg.onclose = () => res(null);
  });
}
