// ESPEJISMO · datos de ejemplo: usuarios, sus lofts y sus publicaciones.
// Las páginas piden los datos con ESPEJISMO.datos.usuario(id), .postsDe(id), .enlace(id), .esAmigo(id), etc.
// Las cuentas reales vienen de la nube (js/nube.js); las páginas las anotan con .registrar(usuario, {crew})
// para que sus nombres y menciones lleven a su perfil y tengan sus insignias.
// Se carga como script común (sin módulo) antes que el código de cada página.
window.ESPEJISMO = window.ESPEJISMO || {};
{
const F = 'assets/muro/ejemplos/', P = 'assets/perfiles/';
const leer = (k) => { try{ return JSON.parse(localStorage.getItem(k) || 'null'); }catch{ return null; } };

// Lofts de ejemplo: mismo formato que guarda js/loft.js ("color" pinta el material principal de cada mueble)
const o = (item, x, z, rot, color) => ({id:item+'_'+x+'_'+z, item, x, z, rot, color});
const LOFTS = {
  'mora.k': {version:1, habitacion:{paredFondo:'pared_N_3', paredLateral:'pared_lateral_1', colorParedes:'#1f6bff', colorPiso:'#f4f4f0', colorFondo:'#ffd400', colorMarcos:'#111111', musica:'https://soundcloud.com/forss/flickermood'},
    objetos:[o('sillon_1',-4,-2,90,'#ffd400'), o('mesa_ratona_1',-0.5,-2,0,'#111111'), o('sillon_7_individual',3,-2.5,270,'#00c2d1'), o('lampara_2',-5.5,-9,0,'#ffd400'), o('cama_1',4,-9.5,0,'#ff5a4e'), o('biblioteca_1',-1,-11.6,0,'#f4f4f0'), o('banco_2',-3,7,0,'#00c2d1'), o('lampara_6',5.5,6,0,'#111111')]},
  'tano_glitch': {version:1, habitacion:{paredFondo:'pared_N_1', paredLateral:'pared_lateral_3', colorParedes:'#111111', colorPiso:'#ffd400', colorFondo:'#ff5a4e', colorMarcos:null},
    objetos:[o('sillon_6',-3.5,-6,0,'#ff5a4e'), o('mesa_2',1,-1,0,'#f4f4f0'), o('banco_1',1,2.5,0,'#111111'), o('lampara_11',5.5,-9,0,'#f4f4f0'), o('cama_3',4,6,90,'#00c2d1'), o('sillon_2_individual',-4.5,5,90,'#7b4dff'), o('lampara_7',-5.5,10,0,'#ff4fa3')]},
  'vera.pixel': {version:1, habitacion:{paredFondo:'pared_N_3', paredLateral:'pared_lateral_2', colorParedes:'#ffd400', colorPiso:'#f4f4f0', colorFondo:'#ff4fa3', colorMarcos:'#111111'},
    objetos:[o('sillon_5',-3.5,-3,90,'#00c2d1'), o('sillon_5_individual',2.5,-3,270,'#00c2d1'), o('mesa_ratona_2',-0.5,-3,0,'#ffd400'), o('cama_4',4,-9,0,'#f4f4f0'), o('lampara_3',-5.5,-10,0,'#ffd400'), o('lampara_5',6,3,0,'#111111'), o('mesa_3',-3,6,0,'#ff5a4e'), o('banco_1',-3,9,0,'#ffd400')]},
  'drago.cmyk': {version:1, habitacion:{paredFondo:'pared_N_2', paredLateral:'pared_lateral_1', colorParedes:'#f4f4f0', colorPiso:'#111111', colorFondo:'#7b4dff', colorMarcos:'#ff4fa3'},
    objetos:[o('sillon_8',-3.5,-4,90,'#00c2d1'), o('sillon_8_individual',2.5,-4,270,'#ff4fa3'), o('mesa_ratona_1',-0.5,-4,0,'#f4f4f0'), o('cama_2',3.5,6,180,'#ffd400'), o('lampara_9',-5.5,-10,0,'#00c2d1'), o('lampara_10',6,-10,0,'#ff4fa3'), o('biblioteca_1',-4,8,90,'#f4f4f0')]},
  'LYNX': {version:1, habitacion:{paredFondo:'pared_N_2', paredLateral:'pared_lateral_2', colorParedes:'#f4f4f0', colorPiso:'#ff5a4e', colorFondo:'#111111', colorMarcos:'#ffd400', musica:'https://soundcloud.com/forss/sets/soulhack'},
    objetos:[o('sillon_3',-4,-3,90,'#111111'), o('sillon_3_individual',2.5,-3,270,'#ffd400'), o('mesa_1',-0.5,-3,0,'#ffd400'), o('lampara_4',-5.5,-10,0,'#ffd400'), o('biblioteca_1',1,-11.6,0,'#111111'), o('cama_2',4,7,180,'#f4f4f0'), o('lampara_8',-5.5,8,0,'#111111'), o('banco_2',-2,8,0,'#00c2d1')]},
};

// Íconos compartidos con el mapa de la ciudadela: el pin de cada tipo de lugar y los stencils de las crews (viewBox 0 0 24 24)
const ICONOS = {
  bar:{trazo:'M7 4h10l-1 7a4 4 0 01-8 0zM12 15v5M8 20h8', color:'#00c2d1', nombre:'Bar'},
  disco:{trazo:'M9 18V6l10-2v12M9 18a2 2 0 11-4 0 2 2 0 014 0zM19 16a2 2 0 11-4 0 2 2 0 014 0z', color:'#7b4dff', nombre:'Discoteca'},
  publico:{trazo:'M12 22s7-7.2 7-12a7 7 0 1 0-14 0c0 4.8 7 12 7 12zM12 12.6a2.6 2.6 0 110-5.2 2.6 2.6 0 010 5.2z', color:'#ff4fa3', nombre:'Espacio público'},
  rayo:{relleno:'M13 2L4 14h6l-1 8 9-12h-6l1-8z'},
  estrella:{relleno:'M12 2l3 7 7 .6-5.4 4.6 1.7 7L12 17.4 5.7 21.2l1.7-7L2 9.6 9 9z'},
  ojo:{relleno:'M12 5C6 5 2 12 2 12s4 7 10 7 10-7 10-7-4-7-10-7zm0 11a4 4 0 110-8 4 4 0 010 8z'},
  corona:{relleno:'M3 18h18l-1-10-5 4-3-7-3 7-5-4z'},
  aerosol:{trazo:'M9 9h6v12H9zM10 9V6h4v3M12 3v1M16 4l1-1M17 6h1'},   // crew sin stencil propio
};
// Crews de ejemplo: su stencil y su lugar en el mapa
const CREWS = {'Tinta Negra':{stencil:'rayo', lugar:'m10-1'}, 'Los Píxeles':{stencil:'estrella', lugar:'plaza'}};

// Usuarios de ejemplo. "id" es el nombre de usuario (va en la dirección: perfil.html?u=mora.k)
const USUARIOS = [
  {id:'mora.k', nombre:'Mora K.', color:'#1f6bff', amigo:true, pronombres:'ella', edad:23, crew:'Tinta Negra', barrio:'Defensa', numero:'0112',
   frase:'Azul de día, amarillo de noche', avatar:{colores:{pelo:'#111111', 'remera base':'#1f6bff', piel:'#f1c7a5', calza:'#ffd400', base:'#f4f4f0', pantalon:'#ffd400'}, prendas:{arriba:'musculosa', abajo:'calza_larga', calzado:'zapatillas_1'}, cara:{'ojos tamaño':0.6, 'boca grosor':0.4}},
   loft:{nombre:'Pileta', visitas:412}, lugar:null /* La Grieta (bar, en pausa) */, amigos:52},
  {id:'tano_glitch', nombre:'Tano', color:'#ffd400', amigo:true, pronombres:'él', edad:null, crew:'Los Píxeles', barrio:'Diagonal Glitch', numero:'0089',
   frase:'Si hace ruido, está bien', avatar:{colores:{pelo:'#ff5a4e', 'remera base':'#ffd400', piel:'#94704c', calza:'#111111', base:'#ff5a4e', pantalon:'#111111'}, prendas:{arriba:'remera_manga_corta', abajo:'bermuda', calzado:'zapatillas_2'}, cara:{'nariz tamaño':0.6, 'ojos forma':0.5}},
   loft:{nombre:'Sala de ensayo', visitas:268}, lugar:null /* Ruido Blanco (bar, en pausa) */, amigos:31},
  {id:'vera.pixel', nombre:'Vera', color:'#ff4fa3', amigo:false, pronombres:'ella', edad:27, crew:'', barrio:'Chile', numero:'0203',
   frase:'Rosa sobre rosa, siempre', avatar:{colores:{pelo:'#ffd400', 'remera base':'#ff4fa3', piel:'#c98e62', calza:'#00c2d1', base:'#ff4fa3', pantalon:'#00c2d1'}, prendas:{arriba:'musculosa', abajo:'pantalon_corto', calzado:'zapatillas_2'}, cara:{'ojos tamaño':0.8, 'boca tamaño':0.3}},
   loft:{nombre:'Chicle', visitas:590}, lugar:null, amigos:88},
  {id:'drago.cmyk', nombre:'Drago', color:'#7b4dff', amigo:false, pronombres:'elle', edad:null, crew:'Tinta Negra', barrio:'Balcarce', numero:'0177',
   frase:'Imprimo en cuatro tintas', avatar:{colores:{pelo:'#00c2d1', 'remera base':'#7b4dff', piel:'#6b3f22', calza:'#111111', base:'#00c2d1', pantalon:'#111111'}, prendas:{arriba:'remera_manga_corta', abajo:'pantalon_largo_cargo', calzado:'zapatillas_1'}, cara:{'nariz forma':0.7, 'ojos distancia X':0.4}},
   loft:{nombre:'Cuarto oscuro', visitas:133}, lugar:null, amigos:19},
  {id:'LYNX', nombre:'LYNX', color:'#111111', oficial:true, amigo:false, pronombres:'', edad:null, crew:'Equipo de Espejismo', barrio:'Diagonal Glitch', numero:'0001',
   frase:'Bienvenidos a la ciudadela', avatar:{colores:{pelo:'#ffd400', 'remera base':'#111111', piel:'#c98e62', calza:'#ff5a4e', base:'#ffd400', pantalon:'#ff5a4e'}, prendas:{arriba:'remera_manga_corta', abajo:'pantalon_chupin', calzado:'zapatillas_1'}, cara:{}},
   loft:{nombre:'La oficina', visitas:2048}, lugar:null /* Club Estática (discoteca, en pausa) */, amigos:1200},
];
for(const u of USUARIOS){
  const dir = P + encodeURIComponent(u.id) + '/';
  u.retrato = dir + 'retrato.png'; u.portada = dir + 'portada.jpg';
  u.loft.datos = LOFTS[u.id]; u.loft.objetos = LOFTS[u.id].objetos.length;
}

// En pausa: por ahora la ciudadela solo tiene plazas (espacios públicos). Para volver a abrir bares y discotecas,
// pasá estos de nuevo a LUGARES y devolvé el lugar a sus dueños (mora.k, LYNX, tano_glitch).
const LUGARES_EN_PAUSA = [
  {id:'m6-3', tipo:'bar', nombre:'La Grieta', duenio:'mora.k', personas:12, texto:'Barra larga, luces bajas y la mejor rocola de la ciudadela.', musica:'https://soundcloud.com/forss/flickermood'},
  {id:'m8-5', tipo:'disco', nombre:'Club Estática', duenio:'LYNX', oficial:true, personas:34, texto:'Pista grande y coreografías que se aprenden con el NPC de la entrada.', musica:'https://soundcloud.com/forss/sets/soulhack'},
  {id:'m3-6', tipo:'bar', nombre:'Ruido Blanco', duenio:'tano_glitch', personas:5, texto:'Chico, ruidoso y con mesas afuera.'},
];

const LUGARES = [   // lugares de ejemplo de la ciudadela (personas: gente inventada, se suma a la que hay en vivo)
  // plaza: el armado con bloques de los espacios públicos (js/bloques.js). Para cambiarlo: plaza.html?id=<id>, armalo,
  // "Datos JSON" → Copiar, y pegalo acá en lugar del que está.
  {id:'m10-1', tipo:'publico', nombre:'Paredón Norte', duenio:'Tinta Negra', crew:true, stencil:'rayo', personas:3, texto:'Pared marcada por la crew Tinta Negra.',
    plaza:{version:1,habitacion:{paredFondo:null,paredLateral:'pared_1',colorParedes:'#f4f4f0',colorPiso:'#8f8f8f',colorFondo:'#ffc700',colorMarcos:'#1a1a1a',tagLado:'centro',tagTam:'l',tagColor:'#1a1a1a'},objetos:[{id:'p1',item:'banco_1',x:-3,z:-6,rot:90,colores:{'1A':'#1a1a1a'}},{id:'p2',item:'banco_1',x:-3,z:-2,rot:90,colores:{'1A':'#1a1a1a'}},{id:'p3',item:'banco_1',x:-3,z:2,rot:90,colores:{'1A':'#1a1a1a'}},{id:'p4',item:'banco_1',x:-3,z:6,rot:90,colores:{'1A':'#1a1a1a'}},{id:'p5',item:'separador_1',x:-6.4,z:-9,rot:0,colores:{'1A':'#1a1a1a'}},{id:'p6',item:'separador_1',x:-4.2,z:-9,rot:0,colores:{'1A':'#1a1a1a'}},{id:'p7',item:'separador_1',x:-6.4,z:9,rot:0,colores:{'1A':'#1a1a1a'}},{id:'p8',item:'separador_1',x:-4.2,z:9,rot:0,colores:{'1A':'#1a1a1a'}},{id:'p9',item:'desnivel_1',x:4.2,z:-8.4,rot:270,colores:{'1A':'#1a1a1a'}},{id:'p10',item:'mesa_1',x:6,z:-8.4,rot:0,colores:{}},{id:'p11',item:'banco_4',x:6,z:-10.4,rot:0,colores:{'1A':'#ffd400'}},{id:'p12',item:'banco_4',x:6,z:-6.4,rot:0,colores:{'1A':'#ffd400'}},{id:'p13',item:'mesa_1',x:4.5,z:5,rot:0,colores:{}},{id:'p14',item:'banco_4',x:2.9,z:5,rot:0,colores:{'1A':'#ffd400'}},{id:'p15',item:'banco_4',x:6.1,z:5,rot:0,colores:{'1A':'#ffd400'}},{id:'p16',item:'banco_2',x:4.5,z:9,rot:0,colores:{}}]}},
  {id:'plaza', tipo:'publico', nombre:'Plaza Glitch', duenio:'Los Píxeles', crew:true, stencil:'estrella', personas:9, texto:'La rotonda verde: punto de encuentro de la crew Los Píxeles.',
    plaza:{version:1,habitacion:{paredFondo:null,paredLateral:null,colorParedes:'#f4f4f0',colorPiso:'#9be8c0',colorFondo:'#7b4dff',colorMarcos:null,tagLado:'centro',tagTam:'m',tagColor:'#ffd400'},objetos:[{id:'g1',item:'desnivel_1',x:0,z:-3.5,rot:0,colores:{'1A':'#00b56a'}},{id:'g2',item:'mesa_3',x:0,z:4.5,rot:0,colores:{}},{id:'g3',item:'banco_3',x:-3.6,z:-5,rot:90,colores:{'1A':'#ff4fa3'}},{id:'g4',item:'banco_3',x:3.6,z:-5,rot:270,colores:{'1A':'#ff4fa3'}},{id:'g5',item:'banco_4',x:-3.6,z:-7.2,rot:0,colores:{'1A':'#ffd400'}},{id:'g6',item:'banco_1',x:-7.2,z:-4,rot:90,colores:{'1A':'#ffd400'}},{id:'g7',item:'banco_1',x:7.2,z:-4,rot:90,colores:{'1A':'#ffd400'}},{id:'g8',item:'banco_1',x:-7.2,z:3,rot:90,colores:{'1A':'#ffd400'}},{id:'g9',item:'banco_1',x:7.2,z:3,rot:90,colores:{'1A':'#ffd400'}},{id:'g10',item:'mesa_2',x:-5,z:7,rot:0,colores:{}},{id:'g11',item:'banco_2',x:-5,z:5.6,rot:0,colores:{'1A':'#00c2d1'}},{id:'g12',item:'banco_2',x:-5,z:8.4,rot:0,colores:{'1A':'#00c2d1'}},{id:'g13',item:'mesa_2',x:5,z:7,rot:0,colores:{}},{id:'g14',item:'banco_2',x:5,z:5.6,rot:0,colores:{'1A':'#00c2d1'}},{id:'g15',item:'banco_2',x:5,z:8.4,rot:0,colores:{'1A':'#00c2d1'}},{id:'g16',item:'separador_1',x:-6,z:-11.5,rot:0,colores:{'1A':'#1a1a1a'}},{id:'g17',item:'separador_1',x:-3,z:-11.5,rot:0,colores:{'1A':'#1a1a1a'}},{id:'g18',item:'separador_1',x:0,z:-11.5,rot:0,colores:{'1A':'#1a1a1a'}},{id:'g19',item:'separador_1',x:3,z:-11.5,rot:0,colores:{'1A':'#1a1a1a'}},{id:'g20',item:'separador_1',x:6,z:-11.5,rot:0,colores:{'1A':'#1a1a1a'}}]}},
  {id:'m4-2', tipo:'loft', nombre:'Tu loft', duenio:'vos', texto:'Tu edificio. Entrá a decorar, pasear o sacar fotos.'},
];
// lotes libres del mapa: los mismos que acepta la tabla lugares (supabase/04_ciudadela.sql)
const LOTES = ['m2-7', 'm7-8', 'm11-4', 'm12-2', 'm5-1', 'm11-7', 'm0-8', 'm12-8'];

const REALES = new Map();   // cuentas reales vistas en esta página: usuario -> {crew}
const esEjemplo = (id) => USUARIOS.some(u => u.id === id);
const datos = {
  USUARIOS, LOFTS, LUGARES, LOTES,
  // anota una cuenta real (sale de la nube) para enlaces, menciones e insignias
  registrar: (usuario, info = {}) => { if(usuario && !esEjemplo(usuario)) REALES.set(usuario, Object.assign(REALES.get(usuario) || {}, info)); },
  esReal: (id) => REALES.has(id),
  POSTEOS: [
  {id:'p1', autor:{nombre:'mora.k', color:'#1f6bff'}, amigo:true, lugar:'en su loft', hace:25, foto:F+'foto_loft_azul.jpg', alt:'Loft con paredes azules, sillones de colores y un avatar parado en el centro', texto:'Por fin terminé el loft. El sillón amarillo fue la mejor compra de la semana.', visibilidad:'amigos', meGusta:14,
   comentarios:[{id:'c1', autor:'tano_glitch', texto:'Ese cian con el negro queda brutal.'},{id:'c1a', autor:'mora.k', resp:'c1', texto:'@tano_glitch ¡gracias! Lo saqué de tu sala de ensayo.'},{id:'c2', autor:'vera.pixel', texto:'Pasame el dato de la lámpara.'}]},
  {id:'p2', autor:{nombre:'tano_glitch', color:'#ffd400'}, amigo:true, lugar:'en su loft', hace:130, foto:F+'foto_avatar_amarillo.jpg', alt:'Avatar de remera amarilla posando frente a una ventana', texto:'Probando poses para la foto de perfil. ¿Cuál va?', visibilidad:'publico', meGusta:31, comentarios:[]},
  {id:'p3', autor:{nombre:'LYNX', color:'#111111', oficial:true}, amigo:false, lugar:'en la ciudadela', hace:1440, foto:F+'foto_loft_coral.jpg', alt:'Vista amplia de un loft con fondo coral y muebles de colores', texto:'Bienvenidos a Espejismo. Este muro se llena solo con fotos tomadas adentro de la ciudadela: decorá tu loft, posá y publicá.', visibilidad:'publico', meGusta:128,
   comentarios:[{id:'c3', autor:'drago.cmyk', texto:'¡Por fin abrió!'}]},
  {id:'p4', autor:{nombre:'vera.pixel', color:'#ff4fa3'}, amigo:false, lugar:'en su loft', hace:300, foto:F+'foto_sillon_rosa.jpg', alt:'Avatar junto a un sillón cian en un loft con fondo rosa', texto:'Rosa sobre rosa. ¿Demasiado?', visibilidad:'publico', meGusta:47, comentarios:[]},
  {id:'p5', autor:{nombre:'drago.cmyk', color:'#7b4dff'}, amigo:false, lugar:'en su loft', hace:540, foto:F+'foto_avatar_violeta.jpg', alt:'Avatar de espaldas en un loft con luz violeta', texto:'Noche violeta en el loft.', visibilidad:'publico', meGusta:22, comentarios:[]},
],
  // un usuario por su id; null si no existe
  usuario: (id) => USUARIOS.find(u => u.id === id) || null,
  // publicaciones de ejemplo de un usuario (las propias se leen aparte, del navegador)
  postsDe: (id) => datos.POSTEOS.filter(p => p.autor.nombre === id),
  // enlace al perfil: el propio va a perfil.html; el de otro, con su id; null si no hay perfil
  enlace: (id) => (id === 'vos' || id === undefined) ? 'perfil.html' : (esEjemplo(id) || REALES.has(id) ? 'perfil.html?u=' + encodeURIComponent(id) : null),
  ICONOS, CREWS,
  // Insignias que acompañan al nombre (Muro, perfiles): su crew y su lugar en la ciudadela.
  // [{clase, icono, texto, url}]; 'vos' arma las tuyas con tu credencial y tu primer lugar creado
  insignias: (id) => {
    let crew = null, lugar = null;
    if(id === 'vos'){
      crew = (leer('espejismo-perfil-v1')?.crew || '').trim() || null;
      // con cuenta, tu lugar es el de la nube (lo anota el muro con .registrar); si no, el que abriste en este navegador
      const yo = leer('espejismo-cuenta-v1')?.usuario, c = leer('espejismo-ciudadela-v1')?.creados?.[0];
      // (con cuenta nunca se usa el de este navegador: puede ser uno viejo, de antes de entrar, o ya cerrado)
      if(yo) lugar = REALES.get(yo)?.lugar || null;
      else if(c && c.id && c.nombre) lugar = {id:c.id, nombre:c.nombre, tipo:c.tipo};
    }else if(REALES.has(id)){ crew = REALES.get(id).crew || null; lugar = REALES.get(id).lugar || null; }
    else{ const u = datos.usuario(id); if(!u) return []; crew = u.crew || null; lugar = u.lugar; }
    const out = [];
    if(crew){
      const c = CREWS[crew];
      out.push({clase:'crew', icono:ICONOS[c?.stencil] ?? ICONOS.aerosol, texto:'Crew ' + crew, url:c?.lugar ? 'ciudadela.html#' + c.lugar : null});
    }
    if(lugar){
      const t = ICONOS[({Bar:'bar', Disco:'disco', Discoteca:'disco'})[lugar.tipo] ?? lugar.tipo] ?? ICONOS.publico;
      out.push({clase:'lugar', icono:t, color:t.color, texto:`${t.nombre ?? 'Lugar'} “${lugar.nombre}”`, url:'ciudadela.html#' + encodeURIComponent(lugar.id)});
    }
    return out;
  },
  // amigos: los de ejemplo se guardan en este navegador; los de cuentas reales, en tu cuenta (la nube copia la lista acá al entrar)
  esAmigo: (id) => { const a = leer('espejismo-amigos-v1') || {}; return id in a ? !!a[id] : !!datos.usuario(id)?.amigo; },
  // devuelve una promesa: true si quedó guardado (con una cuenta real hace falta haber entrado)
  setAmigo: async (id, si) => {
    const nube = window.ESPEJISMO.nube;
    if(!esEjemplo(id)){ if(!nube?.sesion || !(await nube.amigo(id, si))) return false; }
    const a = leer('espejismo-amigos-v1') || {}; a[id] = !!si;
    try{ localStorage.setItem('espejismo-amigos-v1', JSON.stringify(a)); }catch{}
    return true;
  },
};
// el retrato de cada autor de ejemplo
for(const p of datos.POSTEOS){ const u = datos.usuario(p.autor.nombre); if(u) p.autor.retrato = u.retrato; }
window.ESPEJISMO.datos = datos;
}
