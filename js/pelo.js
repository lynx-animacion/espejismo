// ESPEJISMO · Física del pelo: resortes en las cadenas de huesos de cola de caballo, colita, mechones…
// Cada cadena tiene una pose de reposo (la del clip "pose_0" si el modelo lo trae; si no, la de Blender) y la física
// solo la desvía: el pelo se balancea con los movimientos del cuerpo y vuelve a su lugar, sin deshacer la forma que
// le diste. Las animaciones no mueven estos huesos (js/motor.js les quita esas pistas al cargar el modelo).
//
// Uso:  const pelo = crearPelo(root, g);   // g: lo que devuelve cargarModelo
//       en cada cuadro, después de mixer.update(dt):  pelo.actualizar(dt);
//       para una foto o un retrato quietos:           pelo.reiniciar();
import * as THREE from 'three';
import {ES_HUESO_PELO} from './motor.js?v=7';

// Ajustes por cadena (según el nombre del hueso, sin la letra final). "default" vale para las que no figuran.
//  rigidez: cuánto tira hacia la pose de reposo (más = más duro).   amortiguacion: cuánto frena el vaivén.
//  maxAngulo: lo más que la física puede desviar cada hueso de su pose, en grados.   inercia: cuánto lo afecta el movimiento del cuerpo (0 a 1).
export const PELO_FISICA = {
  default:         {rigidez:70,  amortiguacion:12,  maxAngulo:30, inercia:1},
  cola_de_caballo: {rigidez:55,  amortiguacion:10,  maxAngulo:35, inercia:1},
  colita:          {rigidez:80,  amortiguacion:12,  maxAngulo:28, inercia:1},
  mechon:          {rigidez:110, amortiguacion:15, maxAngulo:22, inercia:0.8},
};

const v1 = new THREE.Vector3(), v2 = new THREE.Vector3(), v3 = new THREE.Vector3(), v4 = new THREE.Vector3(), q1 = new THREE.Quaternion(), q2 = new THREE.Quaternion(), qId = new THREE.Quaternion();

export function crearPelo(root, g){
  // cadenas: {prefijo: [hueso A, hueso B, …]}
  const porPrefijo = {};
  root.traverse(o => { if(o.isBone && ES_HUESO_PELO.test(o.name)){ const p = o.name.replace(/_[A-Z]$/, ''); (porPrefijo[p] ||= []).push(o); } });
  const reposoClip = g?.userData?.poseReposo;
  const cadenas = Object.entries(porPrefijo).map(([prefijo, huesos]) => {
    huesos.sort((a, b) => a.name.localeCompare(b.name));
    const aj = PELO_FISICA[prefijo] ?? PELO_FISICA.default;
    const nodos = huesos.map((h, i) => {
      // pose de reposo: la de pose_0 si la trae, si no la de Blender
      const pista = reposoClip?.tracks.find(t => t.name === h.name + '.quaternion');
      const reposo = pista ? new THREE.Quaternion().fromArray(pista.values, 0) : h.quaternion.clone();
      const posPista = reposoClip?.tracks.find(t => t.name === h.name + '.position');
      if(posPista) h.position.fromArray(posPista.values, 0);
      // largo del hueso: hasta el siguiente de la cadena; el último usa el largo del anterior
      return {h, reposo, largo:0, punta:new THREE.Vector3(), vel:new THREE.Vector3()};
    });
    nodos.forEach((n, i) => { n.largo = nodos[i+1] ? nodos[i+1].h.position.length() : (nodos[i-1]?.largo ?? 0.1); });
    return {prefijo, aj, nodos, lista:false};
  });

  // punta "objetivo" de un hueso con la pose de reposo: su origen + su eje Y por el largo (en el mundo)
  const puntaObjetivo = (n, out) => { n.h.getWorldPosition(v1); n.h.getWorldQuaternion(q1); return out.set(0, n.largo, 0).applyQuaternion(q1).multiplyScalar(escala(n.h)).add(v1); };
  const vEsc = new THREE.Vector3(); const escala = (o) => o.getWorldScale(vEsc).y;

  function aplicarReposo(c){ for(const n of c.nodos) n.h.quaternion.copy(n.reposo); c.nodos[0].h.updateMatrixWorld(true); }

  function reiniciar(){
    for(const c of cadenas){
      aplicarReposo(c);
      for(const n of c.nodos){ puntaObjetivo(n, n.punta); n.vel.set(0,0,0); n.objPrev = n.punta.clone(); n.h.updateMatrixWorld(true); }
      c.lista = true;
    }
  }

  // Cada punta se simula por separado contra su punta de reposo (calculada con toda la cadena en reposo, así que
  // solo depende de la cabeza). Después cada hueso gira en el mundo lo que su punta se desvió, sin pasar de maxAngulo.
  // Al no medir desde el hueso padre ya girado, la cadena no se retroalimenta y no tiembla estando quieta.
  const rq = new THREE.Quaternion(), wq = new THREE.Quaternion();
  function actualizar(dt){
    if(!cadenas.length) return;
    dt = Math.min(dt, 0.25);   // en computadoras lentas el resorte avanza igual que el tiempo real, en pasos chicos
    const pasos = Math.max(1, Math.ceil(dt / (1/120))), h = dt / pasos;
    for(const c of cadenas){
      if(!c.lista){ reiniciar(); continue; }
      const {rigidez, amortiguacion, maxAngulo, inercia} = c.aj, maxRad = THREE.MathUtils.degToRad(maxAngulo);
      aplicarReposo(c);
      // 1) pose de reposo en el mundo: origen, punta y rotación de cada hueso
      for(const n of c.nodos){
        n.origen ||= new THREE.Vector3(); n.obj ||= new THREE.Vector3(); n.rotMundo ||= new THREE.Quaternion();
        n.h.getWorldPosition(n.origen); puntaObjetivo(n, n.obj); n.h.getWorldQuaternion(n.rotMundo);
      }
      // 2) resortes amortiguados hacia la punta de reposo (con la inercia, la punta queda atrás cuando el cuerpo se mueve)
      for(const n of c.nodos){
        // la amortiguación frena la velocidad RELATIVA a la cabeza: caminando parejo el pelo no queda arrastrado,
        // solo se balancea con los arranques, frenadas, giros y el rebote de los pasos
        // salto grande (carga, teletransporte, cuadro trabado): el pelo arranca de nuevo en su pose
        if(!n.objPrev || n.objPrev.distanceTo(n.obj) > 0.5 || dt > 0.2){ n.objPrev = n.obj.clone(); n.punta.copy(n.obj); n.vel.set(0,0,0); }
        const velObj = v4.copy(n.obj).sub(n.objPrev).divideScalar(Math.max(dt, 1e-4));
        for(let s = 0; s < pasos; s++){
          const objS = v2.copy(n.objPrev).lerp(n.obj, (s + 1) / pasos);
          const acel = v1.copy(objS).sub(n.punta).multiplyScalar(rigidez).addScaledVector(v3.copy(n.vel).sub(velObj), -amortiguacion);
          n.vel.addScaledVector(acel, h); n.punta.addScaledVector(n.vel, h);
        }
        n.objPrev.copy(n.obj);
        if(inercia < 1) n.punta.lerp(n.obj, 1 - inercia);
        // desvío de la punta visto desde el origen de reposo, limitado a maxAngulo; la punta queda al largo del hueso
        const dirObj = v2.copy(n.obj).sub(n.origen).normalize(), dirSim = v3.copy(n.punta).sub(n.origen);
        n.delta ||= new THREE.Quaternion();
        if(dirSim.lengthSq() < 1e-12){ n.delta.identity(); continue; }
        dirSim.normalize();
        n.delta.setFromUnitVectors(dirObj, dirSim);
        const ang = 2 * Math.acos(Math.min(1, Math.abs(n.delta.w)));
        if(ang > maxRad){
          n.delta.slerp(qId, 1 - maxRad / ang);
          n.punta.copy(dirObj).applyQuaternion(n.delta).multiplyScalar(n.obj.distanceTo(n.origen)).add(n.origen);
          n.vel.multiplyScalar(0.5);
        }
      }
      // 3) rotación en el mundo = desvío × reposo; pasada a local respecto del padre (ya girado), de la raíz a la punta
      for(const n of c.nodos){
        wq.copy(n.delta).multiply(n.rotMundo);
        n.h.parent.getWorldQuaternion(rq).invert();
        n.h.quaternion.copy(rq.multiply(wq));
        n.h.updateMatrixWorld(true);
      }
    }
  }
  return {cadenas, actualizar, reiniciar, get huesos(){ return cadenas.flatMap(c => c.nodos.map(n => n.h.name)); }};
}
