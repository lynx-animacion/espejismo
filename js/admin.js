// ESPEJISMO · Panel de admin (admin.html). Todo pasa por las funciones admin_* de la base (supabase/06_admin.sql),
// que comprueban que tu cuenta sea admin: esta página solo muestra y pide. admin.html?u=usuario abre esa cuenta.

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
let tt; const toast = (m) => { const t = $('toast'); t.textContent = m; t.classList.add('on'); clearTimeout(tt); tt = setTimeout(() => t.classList.remove('on'), 3000); };
const fecha = (iso) => iso ? new Date(iso).toLocaleString('es-AR', {dateStyle:'medium', timeStyle:'short'}) : '';
const perfil = (u) => `<a href="perfil.html?u=${encodeURIComponent(u)}">@${esc(u)}</a>`;
const estado = $('estado');

const nube = await Promise.race([window.ESPEJISMO.nubeLista || null, new Promise(r => setTimeout(() => r(null), 8000))]);
if(!nube){
  estado.textContent = 'No hay conexión con el servidor. Probá de nuevo en un rato.';
  await new Promise(() => {});   // se detiene acá (sin error en la consola)
}
if(!nube.sesion){
  estado.innerHTML = 'Entrá con tu cuenta para usar el panel. <button type="button" id="bEntrar">Entrar</button>';
  $('bEntrar').onclick = () => document.querySelector('.nube-btn')?.click();
  await new Promise(() => {});
}
if(!(await nube.esAdmin())){
  estado.innerHTML = `Tu cuenta no es admin. Para hacerte admin, corré esto en Supabase &gt; SQL Editor (con tu @):<br><code>insert into public.admins (id) select id from public.perfiles where usuario = '${esc(nube.usuario || 'tu.usuario')}';</code>`;
  await new Promise(() => {});
}
estado.textContent = `Entraste como @${nube.usuario}. Todo lo que hagas queda en el registro.`;
$('contenido').hidden = false;

// pide confirmación en el mismo botón: el primer toque cambia el texto, el segundo hace la acción
function confirmar(b, texto = '¿Seguro?'){
  if(b.dataset.seguro) return true;
  b.dataset.seguro = '1'; b.dataset.texto = b.textContent; b.textContent = texto;
  setTimeout(() => { if(b.isConnected && b.dataset.seguro){ delete b.dataset.seguro; b.textContent = b.dataset.texto; } }, 4000);
  return false;
}
async function hacer(b, promesa, ok){
  b.disabled = true;
  const r = await promesa;
  b.disabled = false;
  if(r.error){ toast(r.error); return false; }
  toast(ok); return true;
}

// ---------- Resumen ----------
async function resumen(){
  const r = await nube.admin('resumen'); if(r.error) return;
  const c = r.data[0] || {};
  $('cifras').innerHTML = [['Cuentas', c.cuentas], ['Fotos', c.posteos], ['Comentarios', c.comentarios], ['Lugares', c.lugares], ['Suspendidas', c.suspendidas]]
    .map(([k, v]) => `<div><b>${Number(v || 0).toLocaleString('es-AR')}</b><span>${k}</span></div>`).join('');
}

// ---------- Una cuenta ----------
async function verCuenta(u){
  u = String(u || '').trim().replace(/^@/, '').toLowerCase();
  if(!u) return;
  $('fBuscar').u.value = u;
  history.replaceState(null, '', '?u=' + encodeURIComponent(u));
  const r = await nube.admin('cuenta', {usuario:u});
  if(r.error){ $('cuenta').innerHTML = `<p>${esc(r.error)}</p>`; return; }
  const c = r.data[0];
  if(!c){ $('cuenta').innerHTML = `<p>No existe @${esc(u)}.</p>`; return; }
  const susp = c.suspendida
    ? `<span class="etiqueta mala">Suspendida ${c.suspendida_hasta ? 'hasta ' + esc(fecha(c.suspendida_hasta)) : 'sin fecha'}</span>${c.motivo ? ` · ${esc(c.motivo)}` : ''}`
    : '<span class="etiqueta">Activa</span>';
  $('cuenta').innerHTML = `<div class="ficha">
    ${c.retrato_url ? `<img src="${esc(c.retrato_url)}" alt="">` : '<span class="sin-retrato" aria-hidden="true"></span>'}
    <div>
      <dl>
        <dt>Cuenta</dt><dd>${perfil(c.usuario_)} ${c.admin ? '<span class="etiqueta admin">Admin</span>' : ''}</dd>
        <dt>Nombre</dt><dd>${esc(c.nombre || '—')}</dd>
        <dt>Mail</dt><dd>${esc(c.mail || '—')}</dd>
        <dt>Desde</dt><dd>${esc(fecha(c.creado))}</dd>
        <dt>Publicó</dt><dd>${c.posteos} fotos · ${c.comentarios} comentarios</dd>
        <dt>Lugar</dt><dd>${esc(c.lugar || '—')}</dd>
        <dt>Estado</dt><dd>${susp}</dd>
        <dt>Clicks</dt><dd id="cClicks">…</dd>
      </dl>
      ${c.usuario_ === nube.usuario ? '<p class="nota">Es tu cuenta.</p>' : c.admin ? '<p class="nota">No se puede suspender a otro admin.</p>' : c.suspendida
        ? `<div class="acciones"><button type="button" id="bLevantar" class="primario">Levantar la suspensión</button></div>`
        : `<div class="acciones">
            <label>Duración<select id="sDias"><option value="1">1 día</option><option value="7" selected>7 días</option><option value="30">30 días</option><option value="">Sin fecha</option></select></label>
            <label class="motivo">Motivo (lo ve la persona)<input type="text" id="sMotivo" maxlength="280" placeholder="Ej.: insultos en el chat del bar"></label>
            <button type="button" id="bSuspender" class="peligro">Suspender</button>
          </div>`}
    </div></div>`;
  clicksDe(c.usuario_);
  $('bSuspender')?.addEventListener('click', async e => {
    if(!confirmar(e.currentTarget, `¿Suspender a @${c.usuario_}?`)) return;
    const dias = $('sDias').value ? Number($('sDias').value) : null;
    if(await hacer(e.currentTarget, nube.admin('suspender', {usuario:c.usuario_, dias, motivo:$('sMotivo').value.trim() || null}), `Suspendiste a @${c.usuario_}`)) recargar(c.usuario_);
  });
  $('bLevantar')?.addEventListener('click', async e => {
    if(await hacer(e.currentTarget, nube.admin('levantar', {usuario:c.usuario_}), `Levantaste la suspensión de @${c.usuario_}`)) recargar(c.usuario_);
  });
}
// Clicks de una cuenta (supabase/12_clicks.sql): saldo, últimos movimientos y un ajuste a mano
async function clicksDe(u){
  const r = await nube.admin('clicks', {usuario:u}), d = $('cClicks'); if(!d) return;
  if(r.error){ d.textContent = /admin_clicks|function/.test(r.error) ? 'Falta correr supabase/12_clicks.sql' : r.error; return; }
  const c = r.data, n = (x) => Number(x).toLocaleString('es-AR');
  d.innerHTML = `<b>${n(c.saldo)}</b>
    <details class="movs"><summary>Movimientos</summary><ul>${c.ultimos.map(m => `<li><span>${esc(m.detalle || m.motivo)} <small>${esc(fecha(m.creado))}</small></span><b>${m.cantidad > 0 ? '+' : ''}${n(m.cantidad)}</b></li>`).join('')}</ul>
      <div class="acciones"><label>Cantidad<input type="number" id="aCant" step="10" placeholder="100 o -100"></label>
        <label class="motivo">Motivo (lo ve la persona)<input type="text" id="aMot" maxlength="120" placeholder="Ej.: premio del concurso"></label>
        <button type="button" id="bClicks">Dar / quitar</button></div></details>`;
  $('bClicks').onclick = async (e) => {
    const cant = Math.trunc(Number($('aCant').value));
    if(!cant){ toast('Poné una cantidad (negativa para quitar)'); return; }
    if(!confirmar(e.currentTarget, `¿${cant > 0 ? 'Dar' : 'Quitar'} ${n(Math.abs(cant))}?`)) return;
    if(await hacer(e.currentTarget, nube.admin('dar_clicks', {usuario:u, cantidad:cant, motivo:$('aMot').value.trim() || null}), `Listo: ${cant > 0 ? '+' : ''}${n(cant)} clicks a @${u}`)){ clicksDe(u); registro(); }
  };
}
$('fBuscar').addEventListener('submit', e => { e.preventDefault(); verCuenta(e.target.u.value); });
$('fBuscar').u.addEventListener('input', e => { e.target.value = e.target.value.toLowerCase().replace(/[^a-z0-9._]/g, ''); });

// ---------- Listas ----------
const vacio = (t) => `<ul class="lista"><li class="vacio">${t}</li></ul>`;
async function suspendidas(){
  const r = await nube.admin('suspendidas'); if(r.error) return;
  $('suspendidas').innerHTML = r.data.length ? `<ul class="lista">${r.data.map(s => `<li><div>${perfil(s.usuario)} · ${s.hasta ? 'hasta ' + esc(fecha(s.hasta)) : 'sin fecha'}
      <small>${s.motivo ? esc(s.motivo) + ' · ' : ''}por @${esc(s.por || '?')} el ${esc(fecha(s.creado))}</small></div>
      <button type="button" data-levantar="${esc(s.usuario)}">Levantar</button></li>`).join('')}</ul>` : vacio('No hay cuentas suspendidas.');
  // cuentas que se borraron estando suspendidas: si vuelven con el mismo mail, empiezan suspendidas (supabase/10_marcas.sql)
  const m = await nube.admin('marcas');
  if(m.error || !m.data.length) return;
  $('suspendidas').insertAdjacentHTML('beforeend', `<h3 class="subtitulo">Borradas mientras estaban suspendidas</h3>
    <p class="nota">Si alguien vuelve a entrar con ese mail, la cuenta nueva empieza suspendida hasta la misma fecha.</p>
    <ul class="lista">${m.data.map(k => `<li><div><b>@${esc(k.usuario_anterior || '?')}</b> (cuenta borrada) · ${k.hasta ? 'hasta ' + esc(fecha(k.hasta)) : 'sin fecha'}
      <small>${k.motivo ? esc(k.motivo) + ' · ' : ''}por @${esc(k.por || '?')} · marca del ${esc(fecha(k.creado))}</small></div>
      <button type="button" data-marca="${esc(k.huella)}" data-u="${esc(k.usuario_anterior || '?')}">Quitar marca</button></li>`).join('')}</ul>`);
}
$('suspendidas').addEventListener('click', async e => {
  const bm = e.target.closest('[data-marca]');
  if(bm){
    if(!confirmar(bm, '¿Seguro? Quitar')) return;
    if(await hacer(bm, nube.admin('quitar_marca', {huella:bm.dataset.marca}), `Quitaste la marca de @${bm.dataset.u}`)) recargar();
    return;
  }
  const b = e.target.closest('[data-levantar]'); if(!b) return;
  if(await hacer(b, nube.admin('levantar', {usuario:b.dataset.levantar}), `Levantaste la suspensión de @${b.dataset.levantar}`)) recargar();
});

async function fotos(){
  const r = await nube.admin('posteos', {limite:40}); if(r.error) return;
  $('fotos').innerHTML = r.data.length ? r.data.map(f => `<figure>
      <a href="muro.html#${encodeURIComponent(f.id)}"><img src="${esc(f.foto_url)}" alt="Foto de @${esc(f.usuario)}" loading="lazy"></a>
      <figcaption><b>${perfil(f.usuario)}</b>${f.texto ? `<q>${esc(f.texto)}</q>` : ''}
        <small>${esc(fecha(f.creado))} · ${f.visibilidad === 'amigos' ? 'solo amigos' : 'pública'} · ${f.comentarios} com.</small>
        <button type="button" class="peligro" data-foto="${esc(f.id)}">Borrar foto</button></figcaption></figure>`).join('') : '<p>Todavía no hay fotos.</p>';
}
$('fotos').addEventListener('click', async e => {
  const b = e.target.closest('[data-foto]'); if(!b) return;
  if(!confirmar(b, '¿Borrar? No se puede deshacer')) return;
  if(await hacer(b, nube.adminBorrarPosteo(b.dataset.foto), 'Foto borrada')) recargar();
});

async function comentarios(){
  const r = await nube.admin('comentarios', {limite:60}); if(r.error) return;
  $('comentarios').innerHTML = r.data.length ? `<ul class="lista">${r.data.map(c => `<li><div>${perfil(c.usuario)}: <q>${esc(c.texto)}</q>
      <small>${esc(fecha(c.creado))} · <a href="muro.html#${encodeURIComponent(c.posteo)}">ver la foto</a></small></div>
      <button type="button" class="peligro" data-com="${esc(c.id)}">Borrar</button></li>`).join('')}</ul>` : vacio('Todavía no hay comentarios.');
}
$('comentarios').addEventListener('click', async e => {
  const b = e.target.closest('[data-com]'); if(!b) return;
  if(!confirmar(b)) return;
  if(await hacer(b, nube.admin('borrar_comentario', {comentario:b.dataset.com}), 'Comentario borrado')) recargar();
});

async function lugares(){
  const l = await nube.lugares(); if(!l) return;
  $('lugares').innerHTML = l.length ? `<ul class="lista">${l.map(x => `<li><div><b>${esc(x.nombre)}</b> · ${esc(x.tipo)} · lote ${esc(x.id)}
      <small>de ${perfil(x.duenio)}${x.musica ? ' · con música' : ''}</small></div>
      <span><a class="boton" href="espacio.html?id=${encodeURIComponent(x.id)}">Entrar</a> <button type="button" class="peligro" data-lugar="${esc(x.id)}">Cerrar</button></span></li>`).join('')}</ul>` : vacio('No hay lugares abiertos por cuentas.');
}
$('lugares').addEventListener('click', async e => {
  const b = e.target.closest('[data-lugar]'); if(!b) return;
  if(!confirmar(b, '¿Cerrar? El lote queda libre')) return;
  if(await hacer(b, nube.admin('cerrar_lugar', {lugar:b.dataset.lugar}), 'Lugar cerrado')) recargar();
});

async function registro(){
  const r = await nube.admin('registro', {limite:100}); if(r.error) return;
  $('registro').innerHTML = r.data.length ? `<div class="registro-caja"><table class="registro"><thead><tr><th>Cuándo</th><th>Admin</th><th>Acción</th><th>A quién</th><th>Detalle</th></tr></thead><tbody>
    ${r.data.map(x => `<tr><td>${esc(fecha(x.creado))}</td><td>@${esc(x.admin || '?')}</td><td>${esc(x.accion)}</td><td>${esc(x.objetivo || '')}</td><td>${esc(x.detalle || '')}</td></tr>`).join('')}</tbody></table></div>`
    : '<p>Todavía no hay acciones.</p>';
}

// ---------- Actividad: quién hizo más cosas en las últimas 24 horas (ver supabase/08_limites.sql) ----------
const ACCION = {posteo:'fotos', comentario:'comentarios', me_gusta:'me gusta', amigo:'amigos nuevos', bloqueo:'bloqueos', lugar:'cambios del lugar',
                perfil:'guardados del perfil', loft:'guardados del loft', llave:'navegadores nuevos', visita:'visitas a lofts'};
async function actividad(){
  const r = await nube.admin('actividad', {limite:20});
  if(r.error){ $('actividad').innerHTML = `<p class="nota">${/function|admin_actividad/.test(r.error) ? 'Falta correr supabase/08_limites.sql en el SQL Editor.' : esc(r.error)}</p>`; return; }
  $('actividad').innerHTML = r.data.length ? `<div class="registro-caja"><table class="registro"><thead><tr><th>Cuenta</th><th>Qué</th><th>Cuántas</th></tr></thead><tbody>
    ${r.data.map(x => `<tr><td><button type="button" class="enlace" data-ver="${esc(x.usuario)}">@${esc(x.usuario)}</button></td><td>${esc(ACCION[x.accion] || x.accion)}</td><td>${x.cantidad}</td></tr>`).join('')}</tbody></table></div>`
    : '<p>Nadie hizo nada en las últimas 24 horas.</p>';
}
$('actividad').addEventListener('click', e => { const b = e.target.closest('[data-ver]'); if(b){ verCuenta(b.dataset.ver); $('tCuenta').scrollIntoView({behavior:'smooth'}); } });

// ---------- Denuncias ----------
const MOTIVO = {menor:'Pone en riesgo a un menor', acoso:'Acoso o amenazas', odio:'Odio o discriminación', sexual:'Contenido sexual', suplantacion:'Se hace pasar por otra persona', spam:'Spam o estafa', otro:'Otra cosa'};
const TIPO = {cuenta:'Cuenta', posteo:'Foto', comentario:'Comentario', lugar:'Lugar', espacio:'En un espacio en vivo'};
let estadoDen = 'abierta';
function copiaDe(d){
  const c = d.copia || {};
  if(d.tipo === 'posteo') return `<div class="copia"><img src="${esc(c.foto_url)}" alt="La foto denunciada">${c.texto ? `<q>${esc(c.texto)}</q>` : ''}<small>${c.visibilidad === 'amigos' ? 'Solo amigos' : 'Pública'} · ${esc(fecha(c.creado))}</small></div>`;
  if(d.tipo === 'comentario') return `<div class="copia"><q>${esc(c.texto)}</q><small>${esc(fecha(c.creado))} · <a href="muro.html#${encodeURIComponent(c.posteo || '')}">ver la foto</a></small></div>`;
  if(d.tipo === 'lugar') return `<div class="copia">${c.stencil_url ? `<img class="tag" src="${esc(c.stencil_url)}" alt="Su tag">` : ''}<b>${esc(c.nombre)}</b> (${esc(c.tipo)})${c.texto ? ` · <q>${esc(c.texto)}</q>` : ''}</div>`;
  if(d.tipo === 'espacio' && c.mensajes?.length) return `<div class="copia"><span class="etiqueta">No verificados</span> Mensajes que dijo, según quien denuncia:
    <ul>${c.mensajes.map(m => `<li><q>${esc(m.t)}</q> <small>${esc(fecha(m.hora))}${m.lugar ? ' · ' + esc(m.lugar) : ''}</small></li>`).join('')}</ul></div>`;
  return '';
}
function accionesDe(d){
  if(d.estado_ !== 'abierta') return `<button type="button" data-den="${esc(d.id)}" data-a="abierta">Reabrir</button>`;
  const sobre = {posteo:`<button type="button" class="peligro" data-borrar-foto="${esc(d.objetivo)}">Borrar la foto</button>`,
                 comentario:`<button type="button" class="peligro" data-borrar-com="${esc(d.objetivo)}">Borrar el comentario</button>`,
                 lugar:`<button type="button" class="peligro" data-cerrar="${esc(d.objetivo)}">Cerrar el lugar</button>`}[d.tipo] || '';
  return `${sobre}${d.denunciada ? `<button type="button" data-ver="${esc(d.denunciada)}">Ver la cuenta (suspender)</button>` : ''}
    <label class="motivo">Nota (opcional)<input type="text" maxlength="280" data-nota="${esc(d.id)}" placeholder="Qué hiciste"></label>
    <button type="button" class="primario" data-den="${esc(d.id)}" data-a="resuelta">Resuelta</button>
    <button type="button" data-den="${esc(d.id)}" data-a="descartada">Descartar</button>`;
}
async function denuncias(){
  const r = await nube.admin('denuncias', {estado:estadoDen, limite:100});
  if(r.error){ $('denuncias').innerHTML = `<p>${esc(r.error)}</p>`; return; }
  if(estadoDen === 'abierta') $('tDen').textContent = `Denuncias${r.data.length ? ` (${r.data.length} abiertas)` : ''}`;
  $('denuncias').innerHTML = r.data.length ? `<ul class="lista denuncias">${r.data.map(d => `<li class="den-${esc(d.motivo)}"><div>
      <b>${esc(MOTIVO[d.motivo] || d.motivo)}</b> · ${esc(TIPO[d.tipo] || d.tipo)} de ${d.denunciada ? perfil(d.denunciada) : d.copia?.cuenta_borrada ? `@${esc(d.copia.cuenta_borrada)} (borró su cuenta)` : 'una cuenta que ya no existe'}
      ${d.previas ? `<span class="etiqueta mala">${d.previas} denuncia${d.previas === 1 ? '' : 's'} más</span>` : ''}
      <small>Denunció ${d.denuncia ? perfil(d.denuncia) : 'alguien que ya borró su cuenta'} el ${esc(fecha(d.creado))}${d.estado_ !== 'abierta' ? ` · ${d.estado_} por @${esc(d.resuelta_por || '?')} el ${esc(fecha(d.resuelto))}${d.nota ? ': ' + esc(d.nota) : ''}` : ''}</small>
      ${d.detalle ? `<p class="detalle">${esc(d.detalle)}</p>` : ''}
      ${copiaDe(d)}
      <div class="acciones">${accionesDe(d)}</div></div></li>`).join('')}</ul>`
    : vacio(estadoDen === 'abierta' ? 'No hay denuncias abiertas.' : 'No hay denuncias acá.');
}
document.querySelector('.pestanias').addEventListener('click', e => {
  const b = e.target.closest('[data-estado]'); if(!b) return;
  estadoDen = b.dataset.estado;
  for(const x of document.querySelectorAll('.pestanias button')) x.setAttribute('aria-selected', x === b);
  denuncias();
});
$('denuncias').addEventListener('click', async e => {
  const t = e.target.closest('button'); if(!t) return;
  if(t.dataset.ver){ verCuenta(t.dataset.ver); $('tCuenta').scrollIntoView({behavior:'smooth'}); return; }
  if(t.dataset.borrarFoto){ if(!confirmar(t, '¿Borrar? No se puede deshacer')) return; if(await hacer(t, nube.adminBorrarPosteo(t.dataset.borrarFoto, 'denuncia'), 'Foto borrada')) recargar(); return; }
  if(t.dataset.borrarCom){ if(!confirmar(t)) return; if(await hacer(t, nube.admin('borrar_comentario', {comentario:t.dataset.borrarCom, motivo:'denuncia'}), 'Comentario borrado')) recargar(); return; }
  if(t.dataset.cerrar){ if(!confirmar(t, '¿Cerrar? El lote queda libre')) return; if(await hacer(t, nube.admin('cerrar_lugar', {lugar:t.dataset.cerrar, motivo:'denuncia'}), 'Lugar cerrado')) recargar(); return; }
  if(t.dataset.den){
    const nota = document.querySelector(`[data-nota="${CSS.escape(t.dataset.den)}"]`)?.value.trim() || null;
    const txt = {resuelta:'Denuncia resuelta', descartada:'Denuncia descartada', abierta:'Denuncia reabierta'}[t.dataset.a];
    if(await hacer(t, nube.admin('resolver_denuncia', {denuncia:t.dataset.den, estado:t.dataset.a, nota}), txt)){ denuncias(); registro(); }
  }
});

function recargar(cuenta){
  resumen(); denuncias(); suspendidas(); fotos(); comentarios(); lugares(); actividad(); registro();
  const u = cuenta || new URLSearchParams(location.search).get('u');
  if(u) verCuenta(u);
}
recargar();
window.__admin = {verCuenta, recargar};
