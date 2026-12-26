# Bibliotecas incluidas en el proyecto

Se sirven desde el propio sitio (no desde un CDN) para que los bloqueadores de rastreo y de anuncios no las frenen.

- `three/` — three.js 0.170.0 (licencia MIT, ver `three/LICENSE`): `build/three.module.min.js` y los complementos que usa Espejismo
  (`GLTFLoader`, `OrbitControls`, `SkeletonUtils` y `BufferGeometryUtils`, que GLTFLoader necesita). Las páginas 3D los cargan con el
  `importmap` (`"three"` y `"three/addons/"`).
- `supabase/supabase.js` — supabase-js 2.121.0 (licencia MIT), la versión UMD (un solo archivo). La carga `js/nube.js`; si no
  estuviera, usa la del CDN.

Para actualizar three.js: bajá la versión nueva (`npm pack three@X`), copiá los mismos archivos y revisá que los complementos
no importen archivos nuevos (`grep "from '" vendor/three/examples/jsm/**/*.js`).
