// Cavalier cowboy detaille + poses animees (montee, saut, chute, equilibre).
import * as THREE from 'three';


// === ANCRAGE PUR DEBUT (teste par Node, sans THREE ni DOM) ===
// Hauteurs relevees sur la geometrie reelle de chaque espece dans
// animals.js (sommet du dos/garrot/bosse), PAS sur rideY qui etait trop
// bas de 0,11 a 0,29 m selon l'espece : le bassin du cavalier (origine
// du root, fond du bassin a -0,13 m) s'enfoncait donc dans l'animal.
// seatY = hauteur du root pour que le fond du bassin touche le dos.
// seatZ = position longitudinale derriere le garrot/bosse/criniere.
// neckY/neckZ = point d'enroulement du lasso. legSpread = ecartement
// des cuisses pour enjamber la largeur reelle du corps.
export const RIDER_ANCHORS = {
  zebra:     { seatY: 2.01, seatZ: 0.1, backTopY: 1.88, neckY: 1.95, neckZ: -0.78, legSpread: 0.62, lean: 0.00, lassoScale: 0.95, grip: 'back' },
  giraffe:   { seatY: 3.05, seatZ: 0.22, backTopY: 2.94, neckY: 3.05, neckZ: -0.72, legSpread: 0.66, lean: 0.06, lassoScale: 1.00, grip: 'back' },
  elephant:  { seatY: 3.63, seatZ: 0.12, backTopY: 3.5, neckY: 3.30, neckZ: -1.35, legSpread: 0.98, lean: -0.04, lassoScale: 1.55, grip: 'back' },
  lion:      { seatY: 1.79, seatZ: 0.2, backTopY: 1.68, neckY: 1.70, neckZ: -0.82, legSpread: 0.60, lean: 0.02, lassoScale: 1.05, grip: 'mane' },
  buffalo:   { seatY: 2.22, seatZ: 0.2, backTopY: 2.11, neckY: 2.05, neckZ: -0.95, legSpread: 0.80, lean: 0.08, lassoScale: 1.15, grip: 'horns' },
  rhino:     { seatY: 2.78, seatZ: 0.12, backTopY: 2.64, neckY: 2.35, neckZ: -1.25, legSpread: 0.88, lean: 0.00, lassoScale: 1.30, grip: 'horns' },
  ostrich:   { seatY: 2.33, seatZ: 0.2, backTopY: 2.19, neckY: 2.25, neckZ: -0.52, legSpread: 0.74, lean: 0.10, lassoScale: 0.80, grip: 'back' },
  crocodile: { seatY: 1.2, seatZ: 0.05, backTopY: 1.07, neckY: 1.02, neckZ: -0.95, legSpread: 0.84, lean: 0.04, lassoScale: 1.05, grip: 'back' },
};
export const RIDER_PELVIS_DROP = 0.13; // fond du bassin sous l'origine du root
export function anchorForSpecies(species, fallbackRideY) {
  const a = RIDER_ANCHORS[species];
  if (a) return a;
  const y = Number.isFinite(fallbackRideY) ? fallbackRideY + 0.14 : 1.95;
  return { seatY: y, seatZ: 0.1, backTopY: y - 0.11, neckY: y, neckZ: -0.8,
    legSpread: 0.65, lean: 0, lassoScale: 1, grip: 'back' };
}
// === ANCRAGE PUR FIN ===

const M = (o) => new THREE.MeshStandardMaterial(Object.assign({ roughness: 0.9 }, o));
function ell(rx, ry, rz, mat, at, rot) {
  const m = new THREE.Mesh(new THREE.SphereGeometry(1, 26, 20), mat);
  m.scale.set(rx, ry, rz); m.castShadow = true;
  if (at) m.position.set(...at);
  if (rot) m.rotation.set(...rot);
  return m;
}
function limb(r, len, mat) {
  const g = new THREE.Group();
  const m = ell(r, len * 0.58, r, mat, [0, -len * 0.44, 0]);
  g.add(m);
  const joint = new THREE.Group(); joint.position.y = -len; g.add(joint);
  return { g, joint };
}

function fabricTex(base, line, check) {
  const c = document.createElement('canvas'); c.width = c.height = 256;
  const x = c.getContext('2d'); x.fillStyle = base; x.fillRect(0, 0, 256, 256);
  x.strokeStyle = line; x.globalAlpha = 0.35;
  for (let i = 0; i < 256; i += check ? 32 : 5) {
    x.lineWidth = check ? 7 : 1.4;
    x.beginPath(); x.moveTo(i, 0); x.lineTo(i, 256); x.stroke();
    x.beginPath(); x.moveTo(0, i); x.lineTo(256, i); x.stroke();
  }
  x.globalAlpha = 0.16;
  for (let i = 0; i < 2600; i++) { x.fillStyle = Math.random() > 0.5 ? '#fff' : '#000'; x.fillRect(Math.random()*256, Math.random()*256, 1.6, 1.6); }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(2, 2);
  return t;
}
export function createRider() {
  const skin = M({ color: '#c98d64', roughness: 0.62 });
  const shirt = M({ map: fabricTex('#2e6f8e', '#7fb6c9', true), roughness: 0.94 });
  const shirtDark = M({ map: fabricTex('#245a75', '#5d93a8', true), roughness: 0.94 });
  const jeans = M({ map: fabricTex('#33415e', '#5d7196', false), roughness: 0.96 });
  const leather = M({ color: '#6e4a2a', roughness: 0.78 });
  const bootMat = M({ color: '#4c3018', roughness: 0.65 });
  const hatMat = M({ color: '#a97e4a', roughness: 0.9 });
  const root = new THREE.Group();          // position monde (bassin)
  const hips = new THREE.Group(); root.add(hips);
  // Bassin + ceinture
  hips.add(ell(0.19, 0.15, 0.16, jeans, [0, 0.02, 0]));
  const belt = new THREE.Mesh(new THREE.TorusGeometry(0.185, 0.035, 10, 26), leather);
  belt.rotation.x = Math.PI / 2; belt.position.y = 0.13; belt.castShadow = true; hips.add(belt);
  const buckle = ell(0.055, 0.045, 0.02, M({ color: '#d9b34c', metalness: 0.85, roughness: 0.3 }), [0, 0.13, -0.19]);
  hips.add(buckle);
  // Torse chemise + gilet
  const torso = new THREE.Group(); torso.position.y = 0.12; hips.add(torso);
  torso.add(ell(0.21, 0.3, 0.155, shirt, [0, 0.28, 0]));
  torso.add(ell(0.225, 0.24, 0.17, leather, [0, 0.3, 0.015]));
  torso.add(ell(0.13, 0.2, 0.05, shirt, [0, 0.3, -0.145])); // plastron
  for (let i = 0; i < 3; i++) torso.add(ell(0.016, 0.016, 0.012, M({ color: '#e8e0cc' }), [0, 0.42 - i * 0.13, -0.19]));
  // Foulard rouge
  const scarf = new THREE.Mesh(new THREE.TorusGeometry(0.105, 0.045, 10, 22), M({ color: '#b03a30', roughness: 0.95 }));
  scarf.rotation.x = Math.PI / 2 - 0.25; scarf.position.set(0, 0.56, -0.02); scarf.castShadow = true; torso.add(scarf);
  const scarfTail = ell(0.05, 0.13, 0.02, M({ color: '#b03a30', roughness: 0.95 }), [0.05, 0.42, -0.17], [0.3, 0, 0.2]);
  torso.add(scarfTail);
  // Tete + visage + chapeau
  const head = new THREE.Group(); head.position.set(0, 0.66, 0); torso.add(head);
  head.add(ell(0.135, 0.155, 0.14, skin, [0, 0.1, 0]));
  head.add(ell(0.05, 0.045, 0.05, skin, [0, 0.06, -0.14])); // nez
  for (const s of [-1, 1]) {
    const eyeW = ell(0.026, 0.03, 0.018, M({ color: '#ffffff', roughness: 0.3 }), [s * 0.055, 0.13, -0.125]);
    const pupil = ell(0.013, 0.016, 0.01, M({ color: '#241408', roughness: 0.2 }), [s * 0.055, 0.13, -0.142]);
    const brow = ell(0.04, 0.012, 0.014, M({ color: '#3a2614' }), [s * 0.056, 0.175, -0.128], [0, 0, s * -0.15]);
    const earM = ell(0.028, 0.045, 0.02, skin, [s * 0.135, 0.1, 0]);
    head.add(eyeW, pupil, brow, earM);
  }
  head.add(ell(0.045, 0.014, 0.016, M({ color: '#8a4a3a' }), [0, -0.015, -0.132])); // bouche
  head.add(ell(0.085, 0.055, 0.07, skin, [0, -0.06, -0.07])); // machoire
  head.add(ell(0.09, 0.05, 0.075, M({ color: '#4a3220', roughness: 1 }), [0, -0.085, -0.055])); // barbe courte
  head.add(ell(0.1, 0.07, 0.09, M({ color: '#3a2614', roughness: 1 }), [0, 0.2, 0.045])); // cheveux arriere
  const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.27, 0.29, 0.025, 36), hatMat);
  brim.position.y = 0.235; brim.rotation.x = 0.06; brim.castShadow = true; head.add(brim);
  const crown = ell(0.15, 0.13, 0.155, hatMat, [0, 0.31, 0.01]);
  const hatBand = new THREE.Mesh(new THREE.TorusGeometry(0.152, 0.022, 8, 28), leather);
  hatBand.rotation.x = Math.PI / 2; hatBand.position.y = 0.245; head.add(crown, hatBand);
  // Bras articules
  const arms = [];
  for (const s of [-1, 1]) {
    const sh = limb(0.062, 0.3, shirtDark); sh.g.position.set(s * 0.23, 0.5, 0); torso.add(sh.g);
    const el = limb(0.05, 0.27, shirt); sh.joint.add(el.g);
    const hand = ell(0.05, 0.065, 0.055, skin, [0, -0.05, 0]); el.joint.add(hand);
    arms.push({ sh: sh.g, el: el.g, side: s });
  }
  // Jambes articulees + bottes + eperons
  const legs = [];
  for (const s of [-1, 1]) {
    const hip = limb(0.085, 0.42, jeans); hip.g.position.set(s * 0.13, -0.04, 0); hips.add(hip.g);
    const knee = limb(0.062, 0.42, jeans); hip.joint.add(knee.g);
    const boot = ell(0.062, 0.055, 0.16, bootMat, [0, -0.03, -0.07]); knee.joint.add(boot);
    const spur = new THREE.Mesh(new THREE.TorusGeometry(0.032, 0.008, 6, 14),
      M({ color: '#c9c9c9', metalness: 0.9, roughness: 0.3 }));
    spur.position.set(0, -0.03, 0.1); knee.joint.add(spur);
    legs.push({ hip: hip.g, knee: knee.g, side: s });
  }
  root.traverse(o => { if (o.isMesh) o.castShadow = true; });
  return { root, hips, torso, head, arms, legs, scarfTail };
}

// Poses : ride (tient, balance), jump (bras en l'air), fall (culbute), land (accroupi), idle.
export function poseRider(r, mode, t, opts = {}) {
  const anger = opts.anger || 0, balance = opts.balance || 0, grip = opts.grip || 'back';
  const legSpread = opts.legSpread ?? 0.62;
  const lean = opts.lean || 0;
  // Rebond toujours >= 0 : le bassin suit le dos (position monde geree
  // par game.js via l'ancre) et ne s'enfonce jamais dedans.
  const bounce = (Math.sin((opts.bouncePhase ?? t * 11)) * 0.5 + 0.5) * 0.028;
  r.hips.position.y = opts.seatLift || 0; r.hips.rotation.set(0, 0, 0);
  if (mode === 'ride') {
    r.hips.position.y = (opts.seatLift || 0) + bounce * (0.6 + anger);
    r.torso.rotation.x = -0.34 - lean - anger * 0.22 + Math.sin(t * 11 + 0.7) * 0.05;
    r.torso.rotation.z = balance * 0.55 + Math.sin(t * 5.5) * 0.06 * (1 + anger * 2);
    r.torso.rotation.y = balance * 0.3;
    r.head.rotation.x = 0.3; r.head.rotation.z = -balance * 0.4;
    for (const L of r.legs) {
      L.hip.rotation.set(-1.15 + Math.sin(t * 11 + L.side) * 0.07, 0, L.side * legSpread);
      L.knee.rotation.x = 1.5 + Math.sin(t * 11 - L.side) * 0.1;
    }
    // Main gauche tient (cornes/criniere/dos), bras droit en equilibre quand ca secoue
    const gripX = grip === 'horns' ? -1.5 : grip === 'mane' ? -1.15 : -0.95;
    r.arms[0].sh.rotation.set(gripX, 0, -0.35);
    r.arms[0].el.rotation.x = grip === 'horns' ? -0.25 : -0.55;
    const up = Math.min(1, anger * 1.6 + Math.abs(balance));
    r.arms[1].sh.rotation.set(-0.9 - up * 1.7 + Math.sin(t * 7) * 0.24 * up, 0, 0.35 + up * 0.75);
    r.arms[1].el.rotation.x = -0.4 - up * 0.5 + Math.sin(t * 9) * 0.3 * up;
    r.scarfTail.rotation.x = 0.3 + Math.sin(t * 13) * 0.35;
  } else if (mode === 'jump') {
    const k = opts.k ?? 0.5;
    const tuck = opts.tuck ?? Math.sin(k * Math.PI); // 0 montee, 1 descente
    r.torso.rotation.x = -0.18 - tuck * 0.28;
    r.torso.rotation.z = balance * 0.4;
    r.head.rotation.x = 0.15;
    for (const L of r.legs) {
      L.hip.rotation.set(-0.55 - tuck * 0.8, 0, L.side * (0.34 + legSpread * 0.35));
      L.knee.rotation.x = 0.7 + tuck * 1.15;
    }
    r.arms[0].sh.rotation.set(-2.5 + Math.sin(t * 14) * 0.3, 0, -0.7);
    r.arms[0].el.rotation.x = -0.5;
    r.arms[1].sh.rotation.set(-2.2 + Math.cos(t * 12) * 0.35, 0, 0.85);
    r.arms[1].el.rotation.x = -0.7;
    r.scarfTail.rotation.x = 1.1 + Math.sin(t * 16) * 0.4;
  } else if (mode === 'fall') {
    const spin = opts.spin || 0;
    r.hips.rotation.x = spin;
    r.torso.rotation.x = -0.4; r.torso.rotation.z = Math.sin(t * 9) * 0.4;
    for (const L of r.legs) {
      L.hip.rotation.set(-0.8 + Math.sin(t * 15 + L.side * 2) * 0.6, 0, L.side * 0.7);
      L.knee.rotation.x = 0.9 + Math.cos(t * 13 + L.side) * 0.7;
    }
    r.arms[0].sh.rotation.set(-2.8 + Math.sin(t * 17) * 0.7, 0, -1.1);
    r.arms[1].sh.rotation.set(-0.4 + Math.cos(t * 15) * 0.8, 0, 1.3);
    r.arms[0].el.rotation.x = -0.8; r.arms[1].el.rotation.x = -1.0;
  } else if (mode === 'land') {
    const k = opts.k ?? 1;
    const drop = opts.onAnimal ? 0.11 : 0.34;
    r.hips.position.y = (opts.seatLift || 0) - drop * k;
    r.torso.rotation.x = -(opts.onAnimal ? 0.42 : 0.55) * k - lean;
    for (const L of r.legs) {
      L.hip.rotation.set(-1.5 * k, 0, L.side * (opts.onAnimal ? legSpread : 0.3));
      L.knee.rotation.x = 2.0 * k;
    }
    r.arms[0].sh.rotation.set(-0.7, 0, -0.9); r.arms[1].sh.rotation.set(-0.7, 0, 0.9);
    r.arms[0].el.rotation.x = -0.4; r.arms[1].el.rotation.x = -0.4;
  } else { // idle / menu
    r.torso.rotation.x = -0.08 + Math.sin(t * 1.6) * 0.03;
    r.head.rotation.y = Math.sin(t * 0.8) * 0.24;
    for (const L of r.legs) { L.hip.rotation.set(-0.06, 0, L.side * 0.09); L.knee.rotation.x = 0.08; }
    r.arms[0].sh.rotation.set(Math.sin(t * 1.6) * 0.08, 0, -0.16);
    r.arms[1].sh.rotation.set(-Math.sin(t * 1.6) * 0.08, 0, 0.16);
    r.arms[0].el.rotation.x = -0.3; r.arms[1].el.rotation.x = -0.3;
  }
}

// Lasso : corde + boucle, anime par le jeu (points monde).
export function createLasso() {
  const mat = new THREE.MeshStandardMaterial({ color: '#c8a165', roughness: 0.95 });
  const group = new THREE.Group();
  const loop = new THREE.Mesh(new THREE.TorusGeometry(0.85, 0.035, 10, 44), mat);
  loop.rotation.x = Math.PI / 2; loop.castShadow = true;
  group.add(loop);
  const ropeGeo = new THREE.BufferGeometry();
  ropeGeo.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(24 * 3), 3));
  const rope = new THREE.Line(ropeGeo, new THREE.LineBasicMaterial({ color: '#c8a165', linewidth: 2 }));
  group.add(rope);
  group.visible = false;
  return {
    group, loop,
    update(from, to, sag = 0.6, loopScale = 1) {
      group.visible = true;
      loop.position.copy(to);
      loop.scale.setScalar(loopScale);
      loop.rotation.z += 0.06;
      const pos = ropeGeo.attributes.position;
      for (let i = 0; i < 24; i++) {
        const t = i / 23;
        const p = from.clone().lerp(to, t);
        p.y -= Math.sin(t * Math.PI) * sag;
        p.x += Math.sin(t * 9) * 0.05;
        pos.setXYZ(i, p.x, p.y, p.z);
      }
      pos.needsUpdate = true;
    },
    hide() { group.visible = false; }
  };
}
