# Espejismo — editor de monoambiente

Prototipo web: cada usuario decora su monoambiente en 3D (Three.js) colocando muebles sobre una grilla.

## Probarlo en tu compu

Los navegadores no cargan modelos `.glb` abriendo el `index.html` con doble clic, así que hace falta un servidor local. Desde esta carpeta:

```
python3 -m http.server 8000
```

y abrí http://localhost:8000

## Publicarlo en GitHub Pages

1. Creá un repositorio (público, si usás la cuenta gratis) y subí esta carpeta: `index.html` y `assets/` tienen que quedar en la raíz.
2. En el repo: **Settings → Pages → Build and deployment → Deploy from a branch**, elegí `main` y la carpeta `/ (root)`.
3. En uno o dos minutos queda en `https://TU-USUARIO.github.io/NOMBRE-DEL-REPO/`.

El `.gitignore` deja afuera los `.blend` y sus backups `.blend1`, los archivos `~` de los editores y `prueba-musica.html`. Si querés subir los `.blend`, borrá esa línea. El archivo vacío `.nojekyll` le dice a GitHub Pages que sirva los archivos tal cual, sin pasarlos por Jekyll.

**Antes de abrirlo al público (en Supabase):**
- **Correr los SQL** de `supabase/` del 01 al 17, en orden, si falta alguno.
- **Direcciones permitidas:** en *Authentication → URL Configuration*, poné `https://TU-USUARIO.github.io/NOMBRE-DEL-REPO/` como *Site URL* y sumá `https://TU-USUARIO.github.io/NOMBRE-DEL-REPO/**` en *Redirect URLs*.
- **Mails (SMTP propio):** el servidor de mails que trae Supabase es solo para probar: manda muy pocos por hora y solo a los mails del equipo del proyecto. Para que cualquiera pueda entrar con el enlace del mail hace falta un SMTP propio (*Authentication → SMTP Settings*), con un servicio como Brevo, Resend o SendGrid, y después subir el límite en *Authentication → Rate Limits*.
- **Términos y privacidad:** completar quién es el responsable de los datos (nombre y domicilio), revisar si hay que inscribir la base en la AAIP, y que los lea alguien que sepa de derecho.

## Estructura

```
index.html            la entrada: lleva al muro (y los links viejos index.html?visita=… al loft)
loft.html             contenido del loft (sin estilos ni lógica)
vendor/               three.js y supabase-js incluidos en el proyecto (ver vendor/LEEME.md): así los bloqueadores no los frenan
css/espejismo.css     design system compartido: tokens, tipografías y componentes
css/loft.css          estilos propios del loft
js/loft.js            escena 3D, editor, avatar y navegación
fonts/                Stab (solo logotipo)
assets/               modelos .glb
```

- Cada página nueva (el Muro, la Ciudadela) enlaza `css/espejismo.css` y le suma su propio CSS y JS.
- Para cambiar un color, borde o sombra en todo el sitio, editá las variables de `:root` en `espejismo.css`.
- **Caché:** los enlaces llevan versión (`espejismo.css?v=1`, `loft.js?v=1`). Cuando cambies uno de esos archivos, subí el número en el HTML para que el navegador no use la copia vieja. Los modelos `.glb` no lo necesitan: se revalidan solos.

## El Muro (`muro.html`, `css/muro.css`, `js/muro.js`)

- **Ciudad con parallax:** cuatro planos, de atrás hacia adelante: cielo (amarillo, o cian si el fondo del loft es amarillo), horizonte (tono claro del fondo), segundo plano (negro, con ventanas recortadas) y primer plano (el color de fondo del loft del usuario). Al bajar, cada plano se mueve más lento que el de adelante y se hunde detrás. La velocidad de cada capa es su `data-vel` en `muro.html` (0 = se va con la página, 1 = queda fija).
- **Feed:** "De tus amigos" (cronológico) y "En la ciudadela" (públicos, mezcla de recientes y populares), con tarjetas de primeros pasos intercaladas. Si el usuario no tiene amigos, arranca por la comunidad. El control "Vista de prueba" simula los dos casos.
- **Me gusta y comentarios:** el me gusta estalla en una salpicadura. Los comentarios propios se pueden borrar. Cada comentario tiene **Responder**: el campo pasa a "Respondiendo a @usuario" (con la mención ya escrita; ✕ o Esc para cancelar) y la respuesta queda colgada debajo, con una regla negra. Hay un solo nivel de respuestas, como en Instagram: responder a una respuesta suma al mismo hilo, con la mención a quien le contestás. Cada respuesta guarda `resp` (el id del comentario que abrió el hilo). Las @menciones llevan al perfil. Si borrás un comentario tuyo que tenía respuestas, en su lugar queda "Comentario borrado". Por ahora se guardan en el navegador (`localStorage`); con el backend pasan al servidor con el mismo formato que los datos de ejemplo de `muro.js`.

### Reemplazar las siluetas

Están en `assets/muro/siluetas/`: `horizonte.svg`, `segundo_plano.svg` y `primer_plano.svg`. Para que las tuyas entren sin tocar código:

1. **Una sola forma por archivo, sin colores que importen:** se usan como máscara, así que cuenta solo dónde hay forma y dónde no. El color lo pone el CSS. Los huecos (ventanas) quedan transparentes y dejan ver la capa de atrás.
2. **Pegadas abajo:** la base de los edificios toca el borde inferior del dibujo y lo cubre de punta a punta.
3. **Repetibles en horizontal:** el borde izquierdo y el derecho tienen que empalmar a la misma altura, porque la capa se repite para cubrir pantallas anchas. Proporción recomendada: 4:1 (las provisorias son 1600 × 400).
4. **Mismo nombre de archivo.** Si cambiás la proporción o querés otra altura por capa, se ajusta en `css/muro.css` (`height` de `.horizonte`, `.segundo` y `.primer`).

Desde Illustrator o Inkscape alcanza con exportar SVG. Si las hacés en Blender, un render ortográfico en blanco y negro vectorizado también sirve.

**Peso:** guardadas desde Inkscape con la foto de referencia adentro (aunque esté oculta) y los trazos vectorizados con todos sus decimales, las tres pesaban 3,2 MB, mucho para cargar el Muro en un celular. Antes de subirlas al sitio conviene: borrar la imagen de referencia y las capas ocultas, y guardar como **SVG optimizado** (Inkscape: Archivo → Guardar una copia → SVG optimizado, con 1 o 2 decimales). Optimizadas así quedan en 217 KB y se ven iguales. Las de `assets/muro/siluetas/` ya están optimizadas; para editarlas, mejor partir de tu archivo de Inkscape original.

### Muro en vivo (`17_muro_en_vivo.sql`)

El muro se actualiza sin recargar: cuando alguien comenta, responde, borra un comentario o da me gusta en una foto que tenés a la vista, se ve enseguida. Si el hilo está abierto, el comentario nuevo destella y no se pierde lo que estabas escribiendo; si está cerrado, "Comentar" muestra el número nuevo con un puntito. Las fotos nuevas no se meten de golpe: aparece arriba un botón "1 foto nueva · Ver". Realtime manda solo la señal y el muro vuelve a leer por sus vistas, así que se respetan la visibilidad y los bloqueos. Los me gusta que se sacan se ven al revisar cada minuto o al volver a la pestaña.

## Modo foto (`js/foto.js`, `css/foto.css`)

Componente reutilizable: lo usan el loft y los espacios en vivo (plazas, bares y discotecas). La página le pasa su escena, cámara, controles y avatar con `iniciarFoto(ctx)` (ver el final de `js/loft.js` y "Modo foto" en `js/espacio.js`).

- **En los espacios:** la pose "Mostrando el loft" se llama "Mostrando la plaza" (también en Gestos). Solo con tu avatar adentro (con cuenta y sin suspensión). Mientras estás en el modo foto no caminás al tocar el piso, y se esconden el chat, el cartel y los nombres. Los demás te ven en la pose que elegiste y girada hacia donde la pusiste, y siguen moviéndose: sirve para fotos en grupo. Al salir volvés a quedar parada. La foto se publica "en <nombre del lugar>". Si estás arriba de una tarima, la cámara arranca a esa altura.

- **Entrar:** el botón de cámara (arriba a la derecha) o la tecla F. Esc o la X para salir.
- **Encuadre:** visor 4:3 (el mismo formato del muro), con la cámara libre: girar, acercar y desplazar. La foto sale en 1600 × 1200 y muestra exactamente lo que está dentro del visor.
- **Pose:** primero las poses del avatar (los clips que empiezan con `pose_`, menos `pose_0`, que es la pose de reposo del pelo), después Parado y Caminando. **Para sumar poses**, exportá el avatar con clips nuevos (por ejemplo `pose_saludo`): aparecen solas, con el nombre sin el prefijo ("Saludo"). Las poses son de un solo cuadro; en las animaciones con movimiento aparece "Momento de la pose" para elegir el cuadro exacto. Con "Girar avatar" elegís hacia dónde mira.
- **Portada del perfil:** el avatar sale con `pose_mostrando_el_loft` (`POSE_PORTADA` en `js/motor.js`), mirando a la cámara.
- **Altura de la cámara:** sube o baja la cámara entera sin cambiar el ángulo, como una grúa. También se puede arrastrar para desplazar (clic derecho en PC, dos dedos en el celular): en el modo foto ese desplazamiento incluye subir y bajar. La cámara puede mirar casi desde arriba.
- **Vista previa:** filtros Original, Serigrafía (tres tintas: negro, el color de fondo del loft y papel), Fotocopia (trama de puntos a 45°, como una fotocopia de afiche; el tamaño del punto es `TRAMA` en `js/foto.js`), Stencil (negro recortado sobre una tinta, con bordes de aerosol) y Monotono (toda la foto en una tinta). Stencil y Monotono suman la fila **Tinta** (`TINTAS`; la primera es el color de fondo del loft). Firma opcional con el logo, texto y "Público" o "Solo amigos".
- **Publicar:** la foto va al muro (por ahora guardada en el navegador, con un tope de 8 fotos). En el sitio publicado también se puede descargar en PNG.

## Ciudadela (`ciudadela.html`, `css/ciudadela.css`, `js/ciudadela.js`)

Mapa 2D visto desde arriba, inspirado en la trama de un barrio de damero con avenidas, una diagonal, un parque y una rotonda. Está **generado desde datos** al principio de `js/ciudadela.js`, así que se edita sin dibujar:

- `XS` y `YS`: posición de cada calle vertical y horizontal. `ANCHO_X` y `ANCHO_Y`: qué calles son avenidas (más anchas y amarillas).
- `AVENIDAS` y `CALLES`: nombres y dónde va cada cartel. `DIAGONAL`, `PARQUE` y `ROTONDA`: los elementos especiales.
- Cada manzana tiene un id `m<columna>-<fila>` (contando desde arriba a la izquierda, desde 0). `LUGARES` ubica bares, discotecas, espacios públicos y tu loft por ese id; `LOTES` dice cuáles están libres.
- `STENCILS`: los tags provisorios (rayo, estrella, ojo, corona) como trazados SVG de 24 × 24. Para sumar uno tuyo, agregá su trazado con un nombre nuevo.
- `TIPOS`: nombre, ícono y costo en clicks de cada tipo de espacio.

Interacción: arrastrar para moverse, rueda o pellizco para el zoom, tocar un lugar para ver su ficha, filtros por tipo, y en un lote libre, crear un bar, una discoteca o un espacio público con su tag. Lugares, personas y saldo son datos de ejemplo. Lo que creás se guarda en el navegador (`espejismo-ciudadela-v1`) hasta que exista el backend.

## Tu avatar y credencial (`avatar.html`, `css/avatar.css`, `js/avatar.js`)

- **Pestaña Avatar (editor fanzine):** el avatar 3D recortado como sticker sobre el afiche tramado. Se gira arrastrando. Las etiquetas de cinta (Pelo, Cara, Piel, Arriba, Abajo, Calzado, y Cuerpo cuando haya más de uno) siguen al cuerpo aunque cambie el tamaño de la pantalla, y cada una abre su muestrario: la prenda a elegir, los colores de cada material de esa prenda, o los deslizadores de la cara. Hay Aleatorio, Deshacer y Original. **Guardar** aplica los colores en el loft y el modo foto, genera el retrato para la cabecera, la credencial y el muro, y la primera vez suma los +50 clicks del objetivo.
- **Primer plano de la cara:** al tocar la etiqueta Cara, la cámara se acerca suave a la cabeza y las etiquetas se apilan a los costados; al elegir otra parte vuelve al cuerpo entero. Los dos encuadres están en `ENCUADRES`, en `js/avatar.js`.
- **Pestaña Credencial:** nombre, fecha de nacimiento, pronombres, crew, calle donde vivís (las calles de la ciudadela) y una frase. **Pose de la foto:** Parado o cualquiera de las poses del avatar; el retrato sale de frente, encuadrado en el torso. "Señalando al cielo" no se ofrece (`POSES_FUERA_CREDENCIAL` en `js/avatar.js`). Al guardar la credencial, esa foto también pasa a la cabecera y al muro. Se guarda en `pose` del perfil. La tarjeta se actualiza en vivo. **La fecha de nacimiento nunca se muestra**, solo se usa para calcular la edad, y mostrar la edad es opcional. Hay una edad mínima (`EDAD_MINIMA` en `js/avatar.js`, hoy 13) que conviene definir según la política del sitio.
- **Todo se lee del modelo, por nombre** (en `js/motor.js`), así lo que sumes en Blender aparece solo:
  - **Prendas:** cada objeto cuyo nombre empiece como dice `CATEGORIAS` es una opción de esa categoría, y se ve una sola por categoría. Arriba: musculosa, remera, buzo, campera, top, camisa… Abajo: bermuda, calza, pantalon, pollera, short… Calzado: zapatilla, bota, zapato… **Peinados:** objetos que empiezan con `peinado`, `pelo`, `carre`, `melena`, `rapado` o `rodete` (ej. `pelo_base_1`, `peinado_de_lado`); van en la etiqueta Pelo, de a uno, con la opción "Sin peinado". **Agregados** ("Sumale"): `flequillo`, `cola_de_caballo`, `colita`, `trenza`, `coleta`, `bandita`, `hebilla`, `vincha`; se pueden sumar varios encima del peinado. Las partes de una malla con varios materiales cuentan como la misma prenda. La prenda que se pone por defecto está en `PRENDAS_DEFECTO`.
  - **Colores:** por nombre de material. Cada etiqueta muestra los materiales de la prenda puesta (Tela, Detalles, Capellada, Lengüeta, Suela…). `NOMBRES_MAT` les pone nombre para mostrar. Un material que no sea de ninguna prenda ni de Pelo o Piel aparece en "Detalles".
  - **Cara:** los blendshapes (shape keys) del modelo, de 0 a 1. `CARA_NOMBRES` les pone nombre ("Separación de ojos", "Grosor de labios"…). Uno nuevo aparece con su nombre de Blender hasta que le pongas uno.
  - **Cuerpos:** `AVATARES` (hoy Cuerpo 1 = `masculino_1`, Cuerpo 2 = `femenino_1`). Lo que se pone por defecto en cada cuerpo está en `PRENDAS_DEFECTO_POR_CUERPO`. Un clip `parada` se toma como `parado`.
  - **Materiales repetidos:** `base.001` y `base` cuentan como el mismo material (`clave()` en `js/motor.js`).
- **Pelo con física (`js/pelo.js`):** los huesos `cola_de_caballo_A…`, `colita_A…`, `mechon_A…` (también `trenza_`, `coleta_`), hijos de `cabeza`, son cadenas con resortes: el pelo se balancea con los arranques, frenadas, giros y el rebote de los pasos, y vuelve solo a su forma. Esa forma la da el clip **`pose_0`** (si no está, la del modelo en Blender); las animaciones no mueven estos huesos (se les quitan las pistas al cargar). Cada cadena se ajusta en `PELO_FISICA`: `rigidez` (cuánto tira hacia la forma), `amortiguacion` (cuánto frena el vaivén), `maxAngulo` (lo más que la física puede desviar cada hueso, en grados) e `inercia`. En el retrato y la portada el pelo sale quieto en su forma.
- **Colores de fábrica:** el export actual trae todos los materiales sin color (blancos), seguramente porque en Blender usan nodos toon o *unlit* que el glTF no exporta. Mientras tanto, `COLORES_BASE` en `js/motor.js` define el color de fábrica de cada material. Si en Blender cargás el color en el **Base Color** del Principled BSDF, se exporta y deja de hacer falta.
- Se guarda `{cuerpo, prendas:{arriba:"musculosa", …}, colores:{"remera base":"#ff5a4e", …}, cara:{"ojos tamaño":0.6, …}}`. Lo guardado con formatos anteriores (colores por parte, materiales viejos como `remera` o `zapatilla 1`) se sigue leyendo.
- **Muestrarios:** `POP` y `PIEL` en `js/avatar.js`.

## Perfil público (`perfil.html`, `css/perfil.css`, `js/perfil.js`)

Cómo te ven desde afuera. Dirección "Puerta del loft": la portada del loft ocupa la pantalla y la credencial queda en una columna al costado.

- **Direcciones:** `perfil.html?u=mora.k` es el perfil de otra persona; `perfil.html` sin nada es el tuyo. El retrato redondo de la cabecera lleva a tu perfil en todas las páginas.
- **Insignias:** junto al nombre de cada autor en el Muro van su crew (con el stencil de su pared en el mapa, o un aerosol si no tiene) y su lugar en la ciudadela (con el mismo pin del mapa). Las dos llevan al mapa. Salen de `ESPEJISMO.datos.insignias(id)`; los íconos y las crews de ejemplo están en `ICONOS` y `CREWS` de `js/datos.js`.
- **Quién enlaza acá:** los nombres de los autores y de quienes comentan en el Muro, y el dueño de cada lugar en la Ciudadela ("De mora.k"). `ciudadela.html#m6-3` abre el mapa con ese lugar elegido (lo usa "ver en el mapa").
- **Tocar timbre:** lleva a `loft.html?visita=mora.k`, el loft de esa persona en modo paseo: tu avatar camina por su casa, pero no se puede editar, no hay modo foto (las fotos se sacan en el loft propio) y no se guarda nada. Arriba hay un enlace para volver a su perfil.
- **Tu perfil** se arma con lo que guardaste en este navegador: credencial y retrato (editor de avatar), tu loft, tu primer lugar en la ciudadela y tus fotos. En lugar de "Agregar a amigos" muestra "Editar avatar" y "Editar credencial".
- **Portada del loft:** una foto fija del loft entero (1280 × 800). La tuya se saca sola cada vez que salís del modo edición o entrás al loft con cambios, y se guarda en `espejismo-portada-v1`. Las de los usuarios de ejemplo están en `assets/perfiles/<usuario>/portada.jpg` junto a su `retrato.png`.
- **Privacidad:** la fecha de nacimiento nunca se muestra; la edad, solo si la persona activó "Mostrar mi edad". No hay botón de denunciar.
- **Amigos:** "Agregar a amigos" se guarda en este navegador (`espejismo-amigos-v1`) y mueve sus fotos a "De tus amigos" en el Muro. Con el backend pasa a ser la lista de amigos de la cuenta. "Mencionar" copia `@usuario` para pegarlo en un comentario.

## Cuentas (Supabase · `js/nube.js`, `css/nube.css`, `supabase/`)

El sitio sigue siendo estático: el navegador habla directo con Supabase. La seguridad la ponen las reglas de la base (RLS): cada cuenta solo lee y edita lo suyo.

- **Instalación (una vez, en orden):** en Supabase, **SQL Editor → New query**, pegá cada archivo de `supabase/` y tocá **Run**:
  - `01_cuentas.sql`: tabla `perfiles`, vista `perfiles_publicos` y depósito `retratos`.
  - `02_lofts.sql`: tabla `lofts`, vista `lofts_publicos`, función `sumar_visita` y depósito `portadas`.
  - `03_muro.sql`: tablas `amigos`, `posteos`, `me_gusta` y `comentarios`; vistas `autores`, `muro_posteos`, `muro_comentarios` y `mis_amigos`; función `amigo` y depósito `fotos`.
  - `04_ciudadela.sql`: tabla `lugares` (un lugar por cuenta, solo en los lotes libres) y vista `lugares_publicos`.
  - `05_seguridad.sql`: tablas `llaves` y `bloqueos`, vista `llaves_publicas`, funciones `bloqueado`, `bloquear` y `bloqueos_mios`; actualiza reglas y vistas anteriores para respetar los bloqueos.
  - `06_admin.sql`: tablas `admins`, `suspensiones` y `registro_admin`, y las funciones `admin_*` del panel; actualiza reglas y vistas para que lo suspendido no aparezca ni pueda crear nada.
  - `07_denuncias.sql`: tabla `denuncias`, función `denunciar` y las del panel (`admin_denuncias`, `admin_resolver_denuncia`).
  - `08_limites.sql`: tablas `limites`, `topes` y `acciones`; los límites por cuenta, las reglas de los depósitos de imágenes, `puedo_publicar`, `sumar_visita` nueva y `admin_actividad`.
  - `09_borrar_cuenta.sql`: funciones `mis_datos` y `borrar_mi_cuenta`; las denuncias pasan a quedar sin autor (en vez de borrarse) cuando alguien borra su cuenta.
  - `10_marcas.sql`: tabla `marcas_suspension`, la huella del mail (`huella_mail`), los disparadores que dejan y revisan la marca, y `admin_marcas` / `admin_quitar_marca`.
  - `11_terminos.sql`: columnas `version_terminos` y `acepto_terminos` en `perfiles`; para elegir el @ hay que aceptar, y la fecha de nacimiento no puede dar menos de 16 años.
  - `12_clicks.sql`: la economía de los clicks: tablas `saldos`, `movimientos`, `premios`, `articulos` y `compras`; funciones `mis_clicks`, `cobrar_diario`, `revisar_logros`, `comprar`, `admin_clicks` y `admin_dar_clicks`; cobra los lugares y revisa los muebles y prendas especiales.
  - `13_stencils.sql`: el tag propio de los espacios públicos: columna `lugares.stencil_url`, depósito `stencils` (png, hasta 256 KB, uno por cuenta) y `borrar_mi_cuenta` contando ese depósito.
  - `14_notificaciones.sql`: tabla `notificaciones`, los disparadores que crean los avisos y las funciones `mis_avisos`, `avisos_sin_leer` y `marcar_leidas`; suma la tabla a Realtime.
  - `17_muro_en_vivo.sql`: suma fotos, comentarios y me gusta a Realtime para que el muro se actualice solo.
  - `16_solo_plazas.sql`: por ahora solo plazas: pasa los bares y discotecas que ya existían a espacios públicos y no deja abrir otros tipos.
  - `15_plazas.sql`: tabla `plazas` con el armado con bloques de cada espacio público (la ve todo el mundo, la cambia solo su dueño), tope de 150 bloques, límite de guardados y "Descargar mis datos" incluyéndola.

  Se pueden volver a correr sin romper nada: los `drop … if exists` solo rehacen reglas y vistas, ninguna tabla se borra.
- **Direcciones permitidas:** en **Authentication → URL Configuration** tienen que estar las direcciones desde donde abrís el sitio (por ahora `http://localhost:8000/**`; cuando lo subas a GitHub Pages, sumá `https://TU-USUARIO.github.io/NOMBRE-DEL-REPO/**`). Si no, el enlace del mail no te deja entrar.
- **Entrar:** botón **Entrar** en la cabecera → mail → llega un enlace (sin contraseña) que hay que abrir en el mismo navegador. Te lleva a la credencial. La primera vez se sube lo que ya tenías armado en ese navegador y se pide tu **@** (minúsculas, números, punto o guion bajo; los @ de ejemplo no se pueden usar).
- **Cómo se sincroniza:** las páginas siguen leyendo y guardando en el navegador como antes. Al entrar, `nube.js` baja tu perfil de la cuenta al navegador (y recarga una vez si cambió algo). Al guardar el avatar o la credencial, `avatar.js` llama a `ESPEJISMO.nube.subir()`. El retrato se sube a `retratos/<id de la cuenta>/retrato.png` y en el navegador queda solo el enlace.
- **Tu loft:** con la cuenta abierta, cada cambio se sube solo unos segundos después del último (abajo del loft dice "guardado en tu cuenta"). La portada (la foto del loft entero de tu perfil) se sube cuando cambia. Al entrar desde otro navegador, **manda la cuenta**: el loft de la cuenta reemplaza al de ese navegador. La primera vez, si la cuenta no tiene loft, se sube el del navegador.
- **Visitas:** `loft.html?visita=usuario` abre el loft de cualquier cuenta (sin editar ni guardar nada). Suman solo las visitas de gente con cuenta, una por persona por loft por día (sin cuenta no hay forma de saber si es la misma persona recargando); tu propio loft no suma. El contador solo lo puede cambiar la función `sumar_visita`, no el dueño del loft.
- **Fotos:** con la cuenta abierta, **Publicar en el muro** (modo foto) sube la foto al depósito `fotos` y la anota en `posteos`. Sin cuenta, queda en el navegador como antes (hasta 8) y se avisa que los demás no la ven.
- **Muro:** muestra las fotos de las cuentas que podés ver, más nuevas primero (hasta 60), y las mezcla con los posteos de ejemplo mientras haya menos de `MIN_REALES` (5, en `js/muro.js`). En "En la ciudadela" las reales van antes que las de ejemplo. Me gusta y comentarios en fotos reales van a la cuenta (sin cuenta, el botón pide entrar); en las de ejemplo siguen en el navegador. Podés borrar tus fotos, tus comentarios y cualquier comentario en tus fotos.
- **Amigos:** **+ Agregar a amigos** en el perfil de una cuenta real se guarda en tu cuenta (no hace falta que la otra persona acepte). Las fotos **Solo amigos** las ven las personas que **el autor** agregó como amigos; las fotos de quienes agregaste aparecen en "De tus amigos". El depósito `fotos` es público: la dirección de cada foto es larga y al azar, pero quien la tenga puede abrirla, también las de "Solo amigos".
- **Qué ven los demás:** `perfil.html?u=tu.usuario` lee `perfiles_publicos` y `lofts_publicos`: tu credencial (la edad si elegiste mostrarla, nunca la fecha de nacimiento), la portada de tu loft, cuántos objetos tiene, las visitas y el botón **Tocar timbre**.
- **Sin conexión** (o si Supabase no responde) todo sigue funcionando en ese navegador, como antes; en la consola aparece `[Espejismo · nube]`.
- **Claves:** `js/nube.js` lleva la URL del proyecto y la clave pública (`sb_publishable_…`), que está hecha para ir en el sitio. La clave secreta nunca va en el código.
- **Mails:** el envío de mails que trae Supabase de fábrica manda pocos por hora; alcanza para probar. Para abrir el sitio a más gente conviene configurar un servicio de mail propio en **Authentication → Emails → SMTP**.
- **Lugares de la ciudadela:** con la cuenta abierta, reclamar un lote libre lo guarda en `lugares` y lo ve todo el mapa. Por ahora es **gratis y uno por cuenta** (los clicks siguen siendo de ejemplo, para otra etapa). El dueño cambia la música o suelta el lote desde el mapa. Sin cuenta, el lugar queda en el navegador y se paga con clicks de ejemplo, como antes. Los lotes válidos están en `LOTES` (`js/datos.js`) y en la tabla: si agregás lotes, cambialos en los dos lados.

## Seguridad

- **Firmas en lo en vivo:** cada navegador donde entrás crea su llave de firma (ECDSA P-256). La parte secreta queda en ese navegador (IndexedDB) y no se puede exportar; la pública va a la tabla `llaves` (solo vos podés agregar las tuyas; hasta 20 por cuenta). En los espacios, la presencia y cada mensaje (`ir`, `chat`, `pose`) van firmados, con un número que solo sube y la hora; quien recibe comprueba la firma con la llave pública de ese @ y descarta lo que no cierra (un mensaje con la clave de otra persona, firmado por otro, repetido o de más de 5 minutos). El mapa solo cuenta presencias firmadas. En la consola aparece `sin firma válida, descartado`.
- **Lo que no se puede firmar:** el aviso `chau` (se manda al cerrar la página, sin tiempo para firmar). Por eso solo acelera la salida de alguien que ya no está en la presencia: repetirlo no saca a nadie.
- **Bloquear:** desde el perfil de una cuenta real (botón **Bloquear**) o tocando su @ en un espacio. El bloqueo es para los dos lados: no se ven el perfil, el loft, las fotos ni los comentarios; se cortan las amistades y no se pueden volver a agregar; en los espacios no se ven (si te bloquean estando en el mismo espacio, dejan de verse en menos de medio minuto). Las reglas de la base lo hacen cumplir. Para desbloquear: botón de tu cuenta → **Personas que bloqueaste**.
- **Denunciar:** botón **Denunciar** en el perfil de una cuenta real, en fotos y comentarios ajenos del muro, en un lugar ajeno del mapa y en el menú de una persona dentro de un espacio. Se elige un motivo (pone en riesgo a un menor, acoso o amenazas, odio o discriminación, contenido sexual, se hace pasar por otra persona, spam o estafa, otra cosa) y se puede agregar un detalle. La otra persona no sabe quién la denunció. Se guarda una copia de lo denunciado (la foto y su texto, el comentario, el lugar), así se revisa aunque lo borren; en los espacios se adjuntan los últimos mensajes de esa persona tal como los vio quien denuncia (el panel los marca **no verificados**). No se puede denunciar dos veces lo mismo mientras siga abierto, hay hasta 20 por día por cuenta, y una cuenta suspendida no puede denunciar. Las fotos y comentarios de ejemplo no se pueden denunciar (no son de nadie).
- **Silenciar** (en un espacio) es otra cosa: solo deja de mostrarte los globitos de esa persona, en tu navegador.
- **Límites por cuenta (`08_limites.sql`):** la base cuenta lo que hace cada cuenta (tabla `acciones`, que se borra sola a los 2 días y nadie lee desde el sitio) y frena lo que pase de los números de la tabla `limites`: fotos (10 por hora, 30 por día), comentarios (8 por minuto, 300 por día), me gusta (30 por minuto), amigos, bloqueos, cambios del lugar, guardados del perfil y del loft, navegadores nuevos (llaves) y visitas. Cuando alguien pasa uno, la base responde con el código `PT429` y un texto ("Vas muy rápido: …") que el sitio muestra tal cual (`ESPEJISMO.nube.motivo()`). Si el loft se frena, se vuelve a subir solo al minuto. **Para cambiar un número:** Table Editor → `limites` (o un `update public.limites set maximo = … where accion = … and ventana = …`); rige al instante, y volver a correr el archivo no lo pisa. Perfil y loft cuentan dos por guardado (se guardan con upsert). Las acciones de admin no cuentan.
- **Tope de fotos:** 300 por cuenta en el muro (tabla `topes`). Antes de subir la imagen, el sitio pregunta `puedo_publicar()`, así no sube una de más.
- **Depósitos de imágenes:** solo `retratos/<cuenta>/retrato.png` (png, hasta 1 MB), `portadas/<cuenta>/portada.jpg` (jpg, hasta 2 MB) y `fotos/<cuenta>/<id del posteo>.jpg` (jpg, hasta 3 MB, no más de 40 por día ni más del tope). Y las direcciones de foto, retrato y portada que se guardan en la base tienen que ser de esos depósitos: nadie puede poner una imagen de otro sitio (que serviría para saber quién mira un perfil).
- **En los espacios:** el chat no pasa por la base, así que el ritmo lo controla cada navegador que recibe, después de la firma (`RITMO` en `js/espacio.js`): de cada persona se aceptan unos 4 mensajes seguidos y después uno por segundo; lo de más se descarta, aunque esa persona haya cambiado su página. Quien insiste queda callado en esa sala ("Silenciamos a @… en esta sala"). Moverse y los gestos tienen su propio ritmo.
- **Tus datos y borrar la cuenta (`09_borrar_cuenta.sql`):** botón de tu cuenta → sección **Tus datos y tu cuenta** (abajo de todo, siempre a la vista).
  - **Descargar mis datos** baja un archivo `.json` con todo lo que la base guarda de tu cuenta: mail, perfil, loft, fotos (con sus direcciones), comentarios, me gusta, amigos, bloqueos, lugar, llaves, denuncias que hiciste y suspensión (hasta 10 veces por día).
  - **Borrar mi cuenta…** pide escribir tu @ (o BORRAR si no elegiste uno). Primero el sitio borra tus imágenes del depósito (Supabase no deja hacerlo desde SQL) y después `borrar_mi_cuenta` borra la cuenta, que se lleva en cascada el perfil, el loft, las fotos con sus comentarios y me gusta, tus comentarios y me gusta en fotos ajenas, amigos (de los dos lados), bloqueos, el lugar (el lote queda libre), las llaves y el registro de límites. Si queda alguna imagen, la función no sigue y pide volver a intentar.
  - **Lo que queda:** las denuncias que hiciste (sin autor, para que se puedan revisar) y las denuncias contra la cuenta, con su copia y el @ que tenía (el panel dice "borró su cuenta"). Las imágenes de una foto denunciada sí se borran: en un caso grave conviene actuar antes. El @ queda libre.
  - **En el navegador:** se cierra la sesión y se borra la llave de firma; con la casilla marcada (viene marcada) también se borra la copia local (avatar, credencial, loft, muro).
  - Una cuenta suspendida también puede borrarse, pero la suspensión no se pierde (`10_marcas.sql`): queda una marca con la **huella** de su mail (un hash sha256, no el mail) mientras dure. Si alguien vuelve a entrar con ese mail y elige su @, la cuenta nueva empieza suspendida hasta la misma fecha, con el mismo motivo y "(cuenta anterior @…)". Antes de sacar la huella el mail se normaliza (minúsculas, sin el `+algo`, y en Gmail sin puntos), así `n.ico+2@gmail.com` cuenta como `nico@gmail.com`. Pasa lo mismo si borrás vos una cuenta suspendida desde **Authentication → Users**. La ventana de borrar se lo avisa a la persona. En el panel, **Cuentas suspendidas → Borradas mientras estaban suspendidas** muestra las marcas vigentes (con el @ que tenía) y deja quitarlas. Al vencer la suspensión, la marca deja de contar y se borra sola. Un mail nuevo de otra casilla, obviamente, no se puede reconocer.
- **Términos y privacidad (`terminos.html`, `privacidad.html`, `css/legal.css`, `11_terminos.sql`):** edad mínima 16 años; contacto `lynx.animacion@gmail.com`. Se enlazan en la ventana de entrar, en la de la cuenta, al pie del muro y del perfil, y en la credencial.
  - **Aceptar:** al elegir el @ hay una casilla obligatoria ("Tengo 16 años o más y acepto…"); la base no deja elegirlo sin ella. Las cuentas que ya tenían @ ven una ventana que no se puede cerrar (Aceptar o Salir de mi cuenta) la próxima vez que entran. La base guarda qué versión aceptó cada cuenta y cuándo (la fecha la pone la base).
  - **Si cambiás los textos:** cambiá la fecha arriba de las dos páginas y `VERSION_TERMINOS` en `js/nube.js`; al entrar, cada cuenta ve "Cambiaron los términos" y tiene que aceptar de nuevo.
  - **Edad:** la credencial no se guarda con una fecha de nacimiento de menos de 16 años (`EDAD_MINIMA` en `js/avatar.js`), y la base tampoco la acepta.
  - **Ley 25.326:** la política dice qué datos se guardan, para qué, quién los ve, con qué servicios (Supabase, GitHub Pages, jsDelivr, Google Fonts, SoundCloud), cuánto tiempo, y cómo ejercer los derechos de acceso, rectificación y supresión, con el texto de la Agencia de Acceso a la Información Pública que pide la Resolución AAIP 14/2018. Es un borrador cuidadoso, no asesoramiento legal: conviene que lo lea alguien que sepa de derecho antes de abrir el sitio.
- **Clicks (`12_clicks.sql`):** la moneda del juego. No se compran con dinero: se ganan usando el sitio y se gastan adentro. El saldo vive en la base, con un historial de cada movimiento, y solo lo cambian las funciones de la base (desde el sitio nadie puede tocarlo).
  - **Cómo se ganan** (tabla `premios`, los números se cambian ahí): 1.000 al crear la cuenta (las que ya existían los reciben la primera vez que entran); premio diario al entrar, 20 + 5 por cada día de racha hasta 50; objetivos de primeros pasos, una vez cada uno (avatar 50, credencial 30, loft con tres muebles 30, primera foto 50, primer amigo 30), que la base comprueba de verdad; y actividad: publicar una foto +10 (hasta 3 por día), me gusta recibido +2 (hasta 20 por día, una vez por persona por foto), comentario recibido +2 (hasta 10 por día, una vez por persona por foto), visita a tu loft +5 (hasta 10 por día). Lo tuyo sobre lo tuyo no suma, y una cuenta suspendida no gana.
  - **En qué se gastan** (tabla `articulos`): abrir un lugar (bar 500, discoteca 800, espacio público 200; si lo soltás no vuelven) y desbloquear muebles y prendas especiales, que se compran una vez y se usan siempre. Por ahora: Cama 4, Sillones 3, 6 y 8, Lámparas 7 y 11, Zapatillas 4, Top 2, Cargo, Carré, Cola de caballo y Peinado 4. **Para hacer especial otra cosa**, agregá una fila con el nombre como está en el .glb (`id`), `tipo` mueble o prenda, el nombre que se muestra y el precio; para liberarla, borrá la fila. Lo que alguien ya tenía puesto cuando pasó a ser especial se le queda.
  - **En el sitio:** un aviso abajo de la pantalla con cada premio; tu saldo, racha y últimos movimientos en la ventana de tu cuenta; los objetivos que te faltan en el muro; el precio con un candado en el catálogo del loft y en las prendas del avatar (al tocarlo pregunta si querés desbloquearlo); y el costo real al abrir un lugar en el mapa. El azar del avatar no te pone nada especial que no tengas. La base revisa todo igual: no se puede usar algo especial sin comprarlo aunque alguien toque su página.
  - **Sin cuenta:** el saldo sigue siendo el de ejemplo de cada navegador, y lo especial pide entrar.
  - **Admin:** en la ficha de una cuenta, su saldo, sus movimientos y un ajuste a mano (dar o quitar, con un motivo que la persona ve). Queda en el registro.
  - Se sumaron a los términos (sección "Los clicks": no son dinero, no se transfieren, se pueden ajustar precios y premios, se quitan si hay trampa) y a la privacidad; por eso `VERSION_TERMINOS` pasó a `2026-12-23b` y cada cuenta vuelve a aceptar.
- **Gente (`gente.html`, `js/gente.js`, `css/gente.css`):** buscar cuentas por @, nombre o crew (sin búsqueda, las más nuevas), con su retrato, y botones para ver el perfil y agregar a amigos. Mientras haya menos de 6 cuentas reales, también aparecen las personas de ejemplo (marcadas así). Las cuentas bloqueadas (para los dos lados) y las suspendidas no aparecen. `gente.html?q=texto` abre una búsqueda. Se llega desde el muro ("Buscar gente") y desde el objetivo "Agregá a tu primer amigo".
- **Tu propio tag (`js/stencil.js`, `13_stencils.sql`):** al abrir un espacio público, además de los cuatro stencils, **+ Subir el tuyo**: una imagen (png, jpg, webp o svg, hasta 5 MB) que se convierte en una silueta de un solo color de 128x128, con un control de contraste (arranca en un corte automático) e **Invertir**. Se ve en el pin del mapa y en el panel del lugar. El dueño puede **Cambiar el tag** o **Volver a un stencil común**. Sin cuenta queda en el navegador. Se puede denunciar como cualquier lugar (la copia guarda el tag) y borrar la cuenta lo borra.
- **Avisos (`14_notificaciones.sql`):** la campanita al lado de tu @, con el número de avisos sin leer (también en el título de la pestaña). Los crea la base sola:
  - **me gusta** en tu foto (uno por persona por foto), **comentario** en tu foto (con el texto), **mención** con tu @ en un comentario o en el texto de una foto (solo si podés ver esa foto; hasta 5 menciones por texto), **amigo** (alguien te agregó), **visita** a tu loft (una por persona por día), **denuncia** revisada (a quien la hizo, sin decir qué se decidió) y, solo para admins, **denuncia nueva** (así el panel no hay que mirarlo a cada rato).
  - Nadie recibe avisos de alguien con quien hay un bloqueo, ni de sí mismo. Se borran solos: los leídos a los 30 días y los otros a los 90.
  - Al abrir la ventana quedan leídos; cada aviso lleva a la foto (`muro.html#<id>`), al perfil o al panel. El número se actualiza al entrar, cada un minuto con la pestaña a la vista y al instante por Realtime (el archivo suma la tabla a la publicación `supabase_realtime`; si no estuviera, igual anda con la consulta de cada minuto).
  - "Mencionar" en un perfil copia el @ para pegarlo en un comentario: ahora a esa persona le llega el aviso.
- **Panel de admin → Actividad de las últimas 24 horas:** las cuentas que más hicieron cada cosa, para ver si alguien anda al borde.

## Administración (`admin.html`, `js/admin.js`, `css/admin.css`)

- **Quién es admin:** la tabla `admins`, que solo se cambia desde el SQL Editor (desde el sitio nadie puede tocarla). Para hacerte admin, con tu @:
  `insert into public.admins (id) select id from public.perfiles where usuario = 'tu.usuario';`
- **Panel (`admin.html`, también desde el botón de tu cuenta → Panel de admin):** resumen; buscar una cuenta por @ (con su mail, lo que publicó y su lugar) y suspenderla 1, 7 o 30 días o sin fecha, con un motivo que la persona ve; cuentas suspendidas (levantar); fotos y comentarios más nuevos de todo el sitio (también "Solo amigos" y de cuentas suspendidas), para borrarlos; lugares abiertos, para cerrarlos; y el registro de acciones. `admin.html?u=usuario` abre esa cuenta.
- **Denuncias (arriba de todo en el panel):** abiertas, resueltas y descartadas. Las graves van primero (menores, después acoso, odio y contenido sexual). Cada una muestra quién denunció, a quién, cuántas denuncias más tiene esa cuenta, el detalle y la copia, con botones para borrar la foto o el comentario, cerrar el lugar, ir a la cuenta para suspenderla y marcarla resuelta (con una nota) o descartada. Queda en el registro.
- **Botones de admin en el sitio:** "Borrar (admin)" en fotos y comentarios ajenos del muro, "Cerrar lugar (admin)" en el mapa y "Moderar" en el perfil de una cuenta real (lleva al panel).
- **Suspender:** mientras dure, el perfil, el loft, las fotos y los comentarios de esa cuenta no aparecen para nadie; no puede publicar, comentar, dar me gusta, agregar amigos, abrir lugares ni sumar llaves; y como sus llaves de firma dejan de valer, en los espacios deja de verse (en menos de medio minuto para quien ya estaba). Al entrar, la persona ve un aviso con la fecha de fin y el motivo, y el sitio tampoco la deja comentar ni dar me gusta en las fotos de ejemplo (que quedan solo en el navegador), publicar fotos ni hablar en los espacios: cada intento muestra un aviso. No se puede suspender a otro admin ni a vos.
- **Registro:** cada acción (borrar, cerrar, suspender, levantar) queda en `registro_admin` con quién la hizo y cuándo.
- **La seguridad la pone la base:** cada función `admin_*` comprueba que seas admin; los botones solo se muestran para no confundir.

## Espacios en vivo (`espacio.html`, `js/espacio.js`, `css/espacio.css`)

**Entrar** en un bar, discoteca o espacio público del mapa abre `espacio.html?id=<lote>`: el interior en 3D, con la gente que está ahí ahora.

- **Qué se ve:** cada persona camina con su avatar (tocando el piso), con su @ arriba; los demás la ven moverse, hablar con **globitos** (hasta 120 letras, uno cada segundo y medio) y hacer **gestos** (las poses del avatar, botón Gestos). La música del lugar suena con el reproductor de arriba a la derecha.
- **Sin cuenta** se puede mirar, sin avatar ni chat.
- **Silenciar:** tocando el @ de otra persona: ver su perfil o silenciarla (dejás de ver sus globitos; se guarda en tu navegador).
- **El mapa** cuenta cuánta gente hay adentro de cada lugar en vivo. A los lugares de ejemplo se les suma su gente inventada.
- **Cómo viaja:** nada de esto se guarda en la base. Va por **Supabase Realtime**: el canal `espacio:<lote>` lleva la presencia (quién está, dónde, con qué avatar y pose) y tres mensajes: `ir` (el recorrido al tocar el piso), `chat` y `pose`. El canal `ciudadela` lleva solo en qué lugar está cada uno, para el mapa. Si alguien cierra la pestaña o se corta su conexión, Supabase lo saca solo.
- **Conexión:** la señal de "sigo acá" corre en un Worker para que no se frene con la pestaña en segundo plano. Si alguien falta en la presencia, los demás esperan 15 segundos antes de sacarlo (`ESPERA_SALIDA`), porque al reconectarse la lista queda vacía un instante. Quien se va a propósito avisa con `chau` y sale enseguida. Si el canal queda caído unos segundos, la página lo vuelve a abrir sola (`vigilar()` en `js/espacio.js`).
- **Tope:** se dibujan hasta 30 personas por espacio (`MAX_VISIBLES`); más se cuentan pero no se muestran.

### Plazas con bloques (`plaza.html`, `js/bloques.js`, `assets/plazas/`)

Los **espacios públicos** se arman como el loft, con bloques: `piso`, una pared lateral si querés (`pared_1`) y bancos, mesas, separadores y desniveles.

- **Editor:** `plaza.html?id=<lote>` usa el mismo editor del loft (`js/loft.js` en modo plaza): catálogo, grilla, rotar, mover, pintar y la pestaña *Plaza* (pared y colores). Lo abre el dueño desde el mapa (*Armar la plaza*) o desde el espacio (*armar la plaza*, al lado del nombre). Nadie más puede editarlo, ni siquiera abriendo la dirección.
- **Guardado:** en la tabla `plazas` (`supabase/15_plazas.sql`), unos segundos después del último cambio. Un espacio recién abierto arranca con `PLAZA_INICIAL` (dos bancos y una mesa).
- **Desniveles:** se pisan. La gente sube por los escalones (un escalón de hasta 20 cm, `SALTO`) y no por los bordes. Encima se pueden poner otros bloques si quedan enteros sobre una parte plana. Al mover, rotar o borrar un desnivel, lo que tiene arriba viaja con él (o baja al piso, si lo borrás). La altura se mide sobre el modelo, así que un desnivel nuevo (una rampa, otra tarima) anda sin tocar el código.
- **Bloques nuevos:** exportalos a `assets/plazas/<carpeta>/<nombre>.glb` (un solo objeto, con el nombre del archivo, apoyado en y = 0 y centrado como los de ahora) y agregá el nombre en `CATS_PLAZA` de `js/bloques.js`. Los materiales funcionan como en el loft (`1A`/`1B` en piso y paredes; el resto se pinta por parte).
- **Tag de la crew:** va en la pared si la plaza tiene; si no, arriba de la primera tarima (y se mueve con ella); si no hay ninguna de las dos, en el piso. Es el tag del espacio (el png propio o el stencil común elegido en el mapa) pintado con aerosol: nube alrededor, puntitos, desgaste y chorreadas, siempre iguales para ese espacio. En la pestaña *Plaza* se elige si va y dónde (izquierda, centro o derecha en la pared o el piso; en la tarima va centrado), el tamaño (3, 5 u 8 m) y el color. Se guarda en el armado (`tagLado`, `tagTam`, `tagColor`); el dibujo se cambia desde el mapa (*Cambiar el tag*).
- **Plazas de ejemplo** (Plaza Glitch, Paredón Norte): traen su armado en `js/datos.js` (`plaza:`). Para cambiarlo, abrí `plaza.html?id=plaza` (o `?id=m10-1`), armalo (se guarda solo en tu navegador y lo ves así en el espacio), *Datos JSON* → *Copiar*, y pegalo en `js/datos.js` en lugar del que está.
- **Bares y discotecas: en pausa** hasta que estén sus modelos. El mapa solo deja abrir plazas (`TIPOS_ABIERTOS` en `js/ciudadela.js`), los de ejemplo quedaron en `LUGARES_EN_PAUSA` (`js/datos.js`) y la base no acepta otros tipos (`16_solo_plazas.sql`). El código de sus salas (`assets/espacios/`) sigue ahí para cuando vuelvan.
- **Bloques de ahora:** bancos, mesas, separadores, desniveles y parlantes.

### Salas: `assets/espacios/<tipo>.glb`

Una sala por tipo de lugar: `bar.glb` y `disco.glb` (los espacios públicos ahora se arman con bloques, ver arriba). Mientras el archivo no esté, se arma una **sala provisoria** (y el cartel lo dice).

- **Escala:** la misma que el loft (el avatar se muestra 1,6 veces más grande que en su .glb).
- **`piso`:** un objeto con ese nombre marca dónde se puede caminar (su caja vista desde arriba). Si no hay, se usa todo el modelo.
- **`bloqueo…`:** objetos cuyo nombre empieza con `bloqueo` (por ejemplo `bloqueo_barra`, `bloqueo_mesa_1`) son obstáculos: no se ven y nadie camina por ahí. Conviene una caja simple encima de cada mueble.
- **`entrada`:** un objeto vacío (Empty) con ese nombre es donde aparece la gente al entrar.
- **Sombreado:** los objetos que empiezan con `piso` o `pared` salen en color plano (como el piso y las paredes del loft); el resto, con el toon de bandas.
- En la versión publicada en Claude, el archivo va en base64 como `<tipo>.glb.txt`, igual que los demás modelos.

## Datos de ejemplo (`js/datos.js`)

Todo lo que hoy es de muestra (usuarios, sus lofts, credenciales y publicaciones) vive en un solo archivo. Las páginas lo piden con `ESPEJISMO.datos.usuario(id)`, `.postsDe(id)`, `.enlace(id)` y `.esAmigo(id)`. Las cuentas reales ya se buscan en la nube (ver Cuentas); los usuarios de ejemplo se siguen mostrando hasta que haya gente de verdad.

## Música (`js/musica.js`)

Los lofts y los espacios de la ciudadela (bares, discotecas y espacios públicos) pueden tener música de **SoundCloud**: un tema o una lista.

- **Loft:** el botón amarillo con la nota, al lado de la cámara de fotos: abre el reproductor y, en tu loft, el campo para pegar el enlace (botón Compartir del tema en SoundCloud) y Guardar o Quitar. Mientras suena, el botón muestra un ecualizador. Cuando visitás un loft sin música, el botón no aparece. Suena en tu loft y para quien te visita. Se guarda en `habitacion.musica`.
- **Espacios:** al crear un lugar hay un campo "Música (opcional)", y el dueño la puede cambiar o quitar desde el panel del lugar. Se guarda en `musica` de cada lugar.
- **Reproductor:** un sticker negro con ▶/❚❚, el título y el artista, el enlace "Escuchar en SoundCloud" (sus condiciones piden el crédito) y un ecualizador que se mueve mientras suena. Por dentro usa el reproductor oficial de SoundCloud (Widget API), escondido.
- **Arranca con un toque:** los navegadores no dejan que una página suene sola, así que la música empieza con ▶. Un tema solo vuelve a empezar al terminar; una lista sigue sola.
- **Dónde suena:** en GitHub Pages, en cualquier hosting común y en tu computadora con un servidor local (por ejemplo `python3 -m http.server` en la carpeta del proyecto). **En la vista previa de Claude no suena**, porque ese hosting bloquea reproductores y scripts de otros sitios: ahí el sticker dice "El reproductor no cargó acá" y deja el enlace para escucharla en SoundCloud.
- **Por qué SoundCloud:** los temas suenan enteros sin que la persona inicie sesión, y el reproductor se maneja desde el código. Spotify solo pasa el tema entero a quien inició sesión en su navegador (si no, adelantos de 30 segundos), y las reglas de YouTube no permiten usarlo como música de fondo con el video escondido.
- **Si no suena** (en tu hosting o en `localhost`): la música guardada vive en el navegador de cada dirección, así que lo que guardaste en la vista previa no aparece en `localhost` (hay que volver a pegar el enlace ahí). Usá el enlace completo del tema (`soundcloud.com/artista/tema`), no el corto de `on.soundcloud.com`. Las listas automáticas de SoundCloud (Descubrir, "Trending por género", tu biblioteca) no se pueden insertar: la página las rechaza al pegarlas. Para revisar un enlace paso a paso está `prueba-musica.html`. Si el sticker dice "El reproductor no cargó acá", la consola del navegador (F12) muestra un aviso `[Espejismo · música]` con el motivo; los bloqueadores de rastreo (Firefox estricto, Brave, extensiones) pueden bloquear `w.soundcloud.com`.
- Se guarda `{musica: enlace}`; para sumar otro servicio más adelante alcanza con extender `validar` y `reproductor` en `js/musica.js`.
- Los datos de ejemplo usan temas de prueba de la documentación de SoundCloud.

## Código compartido

- `js/motor.js`: sombreado toon, carga de modelos (con la extensión `EXT`), colores del avatar y lectura del perfil. Lo usan el loft y el editor.
- `js/datos.js`: usuarios, lofts y publicaciones de ejemplo (ver arriba). Se carga antes que el código de cada página.
- `js/musica.js`: el reproductor de música de lofts y espacios (ver arriba).
- `js/comun.js`: lo cargan todas las páginas; aplica el color de fondo de tu loft y pone tu retrato en el botón de perfil de la cabecera.

## Modos

- **Paseo** (al entrar): tocá el piso y el avatar va hasta ahí esquivando muebles (grilla de 0,25 + A*). Según la distancia camina, trota o corre. La cámara es libre: no sigue al avatar, la movés vos.
- **Edición** (botón del lápiz o tecla E): aparece el catálogo y las herramientas. Al salir, se recalcula por dónde se puede caminar.

El avatar está en `assets/personajes/masculino_1.glb` y usa sus clips `parado`, `caminar`, `trotar` y `correr`. Su tamaño en escena se ajusta con `ESCALA_AVATAR` en `index.html` (hoy 1.6, porque los muebles están modelados más grandes que el personaje). Las velocidades de cada marcha están en `MARCHA`, calibradas para que los pies no patinen.

## Estética pop (toon)

Todos los materiales se convierten al cargar en `MeshToonMaterial` con un degradé de 3 bandas (`GRAD` en `js/motor.js`): negro puro, un tono medio y el color pleno. Hay una sola luz direccional de costado, sin luz ambiente, así que todo lo que no recibe luz queda negro. El piso y las paredes usan `GRAD_PLANO`: color plano siempre, oscurecidos solo por las sombras que proyectan los muebles y el avatar.

- Para exportar desde Blender alcanza con el color base de cada material (Base Color); las texturas, rugosidad y metal no se usan.
- Para cambiar el tamaño de cada banda, mové `CORTE_NEGRO` y `CORTE_MEDIO` en `js/motor.js` (hoy 10 y 15, sobre 20 pasos): bajar `CORTE_NEGRO` achica el negro, subir `CORTE_MEDIO` agranda el tono medio. `TONO_MEDIO` (0 a 255) es qué tan claro es ese tono. También cuenta la posición de la luz `sol` de cada página.
- El color de fondo de cada loft se elige en Habitación y se guarda como `colorFondo`.
- **Sombras:** la luz calcula sus sombras en una textura de 2048 × 2048 que se ajusta sola al tamaño de cada loft (`ajustarSombra` en `js/loft.js`), así salen lo más nítidas posible. El avatar proyecta su sombra en el piso pero no recibe sombras: su volumen lo dan las bandas toon, igual que en el editor, y así no le aparecen manchas dentadas. Para que vuelva a recibirlas, poné `RECIBE_SOMBRA_AVATAR = true`.
- **Paredes y piso:** el material `1A` lleva el color elegido y `1B` el mismo color unos tonos más oscuro (se calcula solo), para separar planos. `2` son los marcos. Los modelos viejos con material `1` siguen funcionando.
- **Clips con cola quieta:** si un clip se exporta con un rango de cuadros más largo que su movimiento, al cargar se recorta solo hasta el último cuadro que se mueve (`finDelMovimiento` en `js/motor.js`), así el ciclo no se congela al final. Igual conviene exportarlo con el rango propio de la acción (en Blender: Acción → Manual Frame Range).
- **Marcha del avatar:** caminar para recorridos cortos, trotar para los medianos y correr para los largos. Si falta `correr`, se usa el trote más rápido; si falta también `trotar`, `caminar` más rápido (el paso se acelera junto con el avance, así el pie no patina). Las velocidades están en `MARCHA`, en `js/loft.js`.

## Interfaz: brutalismo punk-pop (dirección B · Afiche)

- **Tipografías:** `fonts/Stab.ttf` solo para el logotipo (no tiene tildes ni ñ, y su licencia de uso web está por confirmar con el autor). El resto es Archivo (Google Fonts), con ancho expandido y peso 800–900 en mayúsculas para títulos y botones.
- **Colores:** negro `#111`, blanco, amarillo `#ffd400` (cabecera y selección) y coral `#ff5a4e`. El marco de la página toma el color de fondo que el usuario elige para su loft (`--fondo`).
- **Forma:** bordes negros de 3–4 px, sombras negras duras desplazadas (sin difuminar) y esquinas rectas.
- **Botón Editar loft / Listo:** sticker coral torcido con salpicadura negra detrás (tomado de la dirección A · Fotocopia).
- Los tokens están como variables CSS al principio de `css/espejismo.css` (`--negro`, `--amarillo`, `--borde`, `--sombra`…).

## Agregar muebles

1. Exportá desde Blender a glTF binario (`.glb`), con Y hacia arriba y el origen en la base del objeto (y = 0).
2. Guardalo en `assets/loft/<categoría>/<nombre>.glb`.
3. Sumá el nombre a la lista `items` de esa categoría en `CATS`, dentro de `js/loft.js`.

Cada material del mueble se puede pintar aparte: al seleccionar un mueble con más de un material aparece una pestaña por parte ("Parte 1", "Parte 2", "Vidrio") y la franja de colores pinta la elegida. Al seleccionar, arranca en el primer material opaco. En Habitación, "Color de marcos" pinta el material `2` de las paredes (marcos de ventanas y detalles) y "Color de paredes" el material `1`. Las lámparas chocan solo por la base (±0,6), así el brazo puede pasar por encima de otros muebles.

## Formato de datos (lo que se guardaría en la cuenta)

```json
{
  "version": 2,
  "habitacion": { "paredFondo": "pared_N_2", "paredLateral": "pared_lateral_1",
                  "colorParedes": "#ece6dc", "colorPiso": "#a07650", "colorFondo": "#ff5a4e", "colorMarcos": null },
  "objetos": [ { "id": "o3kd9a", "item": "sillon_3", "x": 0.06, "z": -11.55, "rot": 90, "colores": { "1": "#b8573a", "4": "#111111" } } ]
}
```

`colores` va por nombre de material del `.glb`; los que no figuran quedan con su color de Blender. Los datos de la versión 1 (un solo `color`) se convierten solos al cargar.
