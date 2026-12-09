import * as THREE from 'three';

const matCache = new Map();
export function mat(color, extra = {}) {
  const key = color + '|' + JSON.stringify(extra);
  if (!matCache.has(key)) {
    matCache.set(key, new THREE.MeshStandardMaterial({
      color, roughness: 0.85, metalness: 0.04, flatShading: true, ...extra
    }));
  }
  return matCache.get(key);
}

function mesh(geo, color, x = 0, y = 0, z = 0, extra) {
  const m = new THREE.Mesh(geo, mat(color, extra));
  m.position.set(x, y, z);
  return m;
}
const box = (w, h, d, c, x, y, z, e) => mesh(new THREE.BoxGeometry(w, h, d), c, x, y, z, e);
const cyl = (rt, rb, h, c, x, y, z, s = 10, e) => mesh(new THREE.CylinderGeometry(rt, rb, h, s), c, x, y, z, e);
const sph = (r, c, x, y, z, e) => mesh(new THREE.SphereGeometry(r, 12, 9), c, x, y, z, e);
const cone = (r, h, c, x, y, z, s = 10, e) => mesh(new THREE.ConeGeometry(r, h, s), c, x, y, z, e);

function eyes(g, x, y, z, spread, r = 0.09) {
  const rr = r * 1.45;
  for (const s of [-1, 1]) {
    g.add(sph(rr, 0xffffff, x + s * spread, y, z));
    g.add(sph(rr * 0.55, 0x14100c, x + s * spread, y, z - rr * 0.72));
  }
}

function legPivot(g, x, y, z, build) {
  const p = new THREE.Group();
  p.position.set(x, y, z);
  build(p);
  g.add(p);
  return p;
}

function sneaker(p, len = 0.34) {
  p.add(box(0.2, 0.14, len, 0xf5f2ea, 0, -0.42, -0.05));
  p.add(box(0.21, 0.06, len + 0.02, 0xd92b2b, 0, -0.5, -0.05));
  p.add(box(0.22, 0.05, 0.14, 0xd92b2b, 0, -0.4, -len * 0.32));
}

export const SPECIES = [
  { id: 'tralalero', name: 'Tralalero Tralala', tag: 'Requin à baskets', color: 0x2f8fe6, css: '#37a0f2', speed: 13, rage: 14, lasso: 6.6, ride: 1.32, freq: 11 },
  { id: 'bombardiro', name: 'Bombardiro Crocodilo', tag: 'Croco-bombardier', color: 0x57a63a, css: '#6fc24b', speed: 15, rage: 11, lasso: 6.0, ride: 1.62, freq: 6, fly: true },
  { id: 'tung', name: 'Tung Tung Tung Sahur', tag: 'Bûchette à batte', color: 0x9c6b3f, css: '#c08a52', speed: 9.5, rage: 18, lasso: 7.2, ride: 1.86, freq: 8 },
  { id: 'cappuccino', name: 'Cappuccino Assassino', tag: 'Café ninja', color: 0x6f4e37, css: '#a97c50', speed: 12, rage: 12, lasso: 6.2, ride: 1.42, freq: 13 },
  { id: 'ballerina', name: 'Ballerina Cappuccina', tag: 'Danseuse caféinée', color: 0xff7bac, css: '#ff8fb8', speed: 11, rage: 15, lasso: 6.6, ride: 1.72, freq: 10 },
  { id: 'patapim', name: 'Brr Brr Patapim', tag: 'Arbre à gros nez', color: 0x7a5230, css: '#9a6b3f', speed: 8.5, rage: 20, lasso: 7.6, ride: 1.98, freq: 7 },
];

function buildTralalero() {
  const g = new THREE.Group();
  const body = new THREE.Group();
  g.add(body);
  const torso = sph(0.62, 0x2f8fe6, 0, 0.95, 0);
  torso.scale.set(0.85, 0.8, 1.75);
  body.add(torso);
  const belly = sph(0.55, 0xeef4f8, 0, 0.82, -0.1);
  belly.scale.set(0.72, 0.62, 1.5);
  body.add(belly);
  const snout = cone(0.34, 0.8, 0x2f8fe6, 0, 0.95, -1.35);
  snout.rotation.x = -Math.PI / 2;
  body.add(snout);
  body.add(box(0.5, 0.1, 0.55, 0xffffff, 0, 0.78, -1.05));
  for (let i = 0; i < 4; i++) body.add(box(0.07, 0.1, 0.07, 0xffffff, -0.18 + i * 0.12, 0.72, -1.28));
  const dorsal = cone(0.26, 0.6, 0x2470b8, 0, 1.55, 0.1, 4);
  dorsal.scale.z = 0.5;
  body.add(dorsal);
  for (const s of [-1, 1]) {
    const fin = cone(0.2, 0.62, 0x2470b8, s * 0.55, 0.85, -0.25, 4);
    fin.rotation.z = s * 1.25;
    fin.scale.z = 0.4;
    body.add(fin);
  }
  const tail = new THREE.Group();
  tail.position.set(0, 1.0, 1.15);
  const t1 = cone(0.24, 0.7, 0x2470b8, 0, 0.28, 0.1, 4);
  t1.scale.z = 0.35;
  const t2 = cone(0.18, 0.5, 0x2470b8, 0, -0.2, 0.1, 4);
  t2.rotation.x = Math.PI;
  t2.scale.z = 0.35;
  tail.add(t1, t2);
  body.add(tail);
  eyes(body, 0, 1.12, -0.92, 0.3, 0.11);
  const legs = [];
  legs.push(legPivot(g, -0.34, 0.62, -0.45, p => { p.add(cyl(0.09, 0.11, 0.5, 0x2f8fe6, 0, -0.2, 0)); sneaker(p); }));
  legs.push(legPivot(g, 0.34, 0.62, -0.45, p => { p.add(cyl(0.09, 0.11, 0.5, 0x2f8fe6, 0, -0.2, 0)); sneaker(p); }));
  legs.push(legPivot(g, 0, 0.62, 0.72, p => { p.add(cyl(0.09, 0.11, 0.5, 0x2f8fe6, 0, -0.2, 0)); sneaker(p); }));
  return { group: g, parts: { legs, body, tail }, blobR: 1.15 };
}

function buildBombardiro() {
  const g = new THREE.Group();
  const body = new THREE.Group();
  g.add(body);
  const fus = cyl(0.42, 0.36, 2.3, 0x8d9aa5, 0, 1.15, 0.15, 12);
  fus.rotation.x = Math.PI / 2;
  body.add(fus);
  body.add(box(3.3, 0.09, 0.72, 0x6e7d8a, 0, 1.2, 0.1));
  body.add(box(1.1, 0.07, 0.4, 0x6e7d8a, 0, 1.25, 1.25));
  body.add(box(0.08, 0.5, 0.42, 0x57a63a, 0, 1.5, 1.28));
  for (const s of [-1, 1]) {
    body.add(sph(0.16, 0x4a5560, s * 0.9, 1.02, 0.1));
    body.add(cyl(0.05, 0.05, 0.3, 0x39424c, s * 0.9, 1.16, 0.1));
  }
  const head = new THREE.Group();
  head.position.set(0, 1.22, -1.25);
  head.add(box(0.52, 0.34, 1.0, 0x57a63a, 0, 0, -0.3));
  head.add(box(0.46, 0.14, 0.9, 0x3f7d2a, 0, -0.2, -0.28));
  for (let i = 0; i < 5; i++) for (const s of [-1, 1]) head.add(box(0.05, 0.09, 0.05, 0xffffff, s * 0.22, -0.12, -0.62 + i * 0.16));
  for (const s of [-1, 1]) {
    head.add(sph(0.11, 0xffd23c, s * 0.2, 0.22, -0.05));
    head.add(sph(0.05, 0x14100c, s * 0.2, 0.24, -0.13));
    head.add(sph(0.04, 0x2c541d, s * 0.12, 0.06, -0.78));
  }
  body.add(head);
  const prop = new THREE.Group();
  prop.position.set(0, 1.15, -1.02);
  prop.add(box(0.08, 1.15, 0.05, 0x2b3238, 0, 0, 0));
  prop.add(box(1.15, 0.08, 0.05, 0x2b3238, 0, 0, 0));
  prop.add(sph(0.1, 0xd92b2b, 0, 0, -0.04));
  body.add(prop);
  return { group: g, parts: { legs: [], body, prop, head }, blobR: 1.3 };
}

function buildTung() {
  const g = new THREE.Group();
  const body = new THREE.Group();
  g.add(body);
  body.add(cyl(0.5, 0.55, 1.6, 0x9c6b3f, 0, 1.25, 0, 12));
  const ring1 = mesh(new THREE.TorusGeometry(0.51, 0.035, 6, 16), 0x7a5230, 0, 1.62, 0);
  ring1.rotation.x = Math.PI / 2;
  body.add(ring1);
  const ring2 = mesh(new THREE.TorusGeometry(0.53, 0.035, 6, 16), 0x7a5230, 0, 0.85, 0);
  ring2.rotation.x = Math.PI / 2;
  body.add(ring2);
  body.add(cyl(0.5, 0.5, 0.08, 0xc99a63, 0, 2.06, 0, 12));
  eyes(body, 0, 1.62, -0.46, 0.2, 0.11);
  body.add(box(0.26, 0.3, 0.08, 0x2b1a0e, 0, 1.22, -0.5));
  body.add(box(0.2, 0.06, 0.06, 0xffffff, 0, 1.34, -0.52));
  const armL = legPivot(body, -0.55, 1.55, 0, p => { p.add(cyl(0.08, 0.07, 0.7, 0x8a5c34, 0, -0.3, 0)); p.add(sph(0.1, 0x8a5c34, 0, -0.65, 0)); });
  armL.rotation.z = 0.35;
  const armR = legPivot(body, 0.55, 1.55, 0, p => {
    p.add(cyl(0.08, 0.07, 0.7, 0x8a5c34, 0, -0.3, 0));
    const bat = cyl(0.07, 0.11, 1.1, 0xd9b45b, 0, -0.6, -0.35);
    bat.rotation.x = 0.9;
    p.add(bat);
  });
  armR.rotation.z = -0.35;
  const legs = [];
  for (const s of [-1, 1]) legs.push(legPivot(g, s * 0.26, 0.5, 0, p => { p.add(cyl(0.11, 0.13, 0.5, 0x7a5230, 0, -0.22, 0)); p.add(box(0.22, 0.12, 0.36, 0x5c3d22, 0, -0.46, -0.06)); }));
  return { group: g, parts: { legs, body, arms: [armL, armR] }, blobR: 0.85 };
}

function buildCappuccino() {
  const g = new THREE.Group();
  const body = new THREE.Group();
  g.add(body);
  body.add(cyl(0.55, 0.42, 1.05, 0xf3ece1, 0, 1.0, 0, 14));
  body.add(cyl(0.56, 0.56, 0.1, 0x6f4e37, 0, 1.52, 0, 14));
  body.add(cyl(0.4, 0.4, 0.06, 0xc9a06a, 0, 1.56, 0, 14));
  const handle = mesh(new THREE.TorusGeometry(0.2, 0.06, 6, 12), 0xf3ece1, 0.58, 1.05, 0);
  body.add(handle);
  body.add(box(1.14, 0.16, 1.14, 0xd92b2b, 0, 1.32, 0));
  body.add(box(0.16, 0.3, 0.06, 0xd92b2b, 0.4, 1.2, 0.5));
  for (const s of [-1, 1]) {
    body.add(box(0.16, 0.1, 0.05, 0xffffff, s * 0.2, 1.14, -0.5));
    body.add(box(0.07, 0.06, 0.04, 0x14100c, s * 0.2, 1.13, -0.53));
    const brow = box(0.2, 0.05, 0.04, 0x14100c, s * 0.2, 1.24, -0.52);
    brow.rotation.z = s * -0.35;
    body.add(brow);
  }
  const sword = box(0.05, 1.2, 0.1, 0xb9c4cc, -0.3, 1.3, 0.42);
  sword.rotation.z = 0.5;
  body.add(sword);
  const grip = box(0.08, 0.26, 0.12, 0x2b1a0e, -0.62, 0.82, 0.42);
  grip.rotation.z = 0.5;
  body.add(grip);
  const legs = [];
  for (const s of [-1, 1]) legs.push(legPivot(g, s * 0.22, 0.5, 0, p => { p.add(cyl(0.07, 0.08, 0.5, 0x2b2b33, 0, -0.22, 0)); p.add(box(0.16, 0.1, 0.3, 0x14100c, 0, -0.46, -0.05)); }));
  const arms = [];
  for (const s of [-1, 1]) {
    const a = legPivot(body, s * 0.55, 1.15, 0, p => p.add(cyl(0.06, 0.05, 0.5, 0x2b2b33, 0, -0.22, 0)));
    a.rotation.z = s * 0.5;
    arms.push(a);
  }
  return { group: g, parts: { legs, body, arms }, blobR: 0.8 };
}

function buildBallerina() {
  const g = new THREE.Group();
  const body = new THREE.Group();
  g.add(body);
  body.add(cyl(0.16, 0.22, 0.7, 0xff7bac, 0, 1.35, 0, 10));
  const tutu = cone(0.8, 0.34, 0xff9ec4, 0, 1.05, 0, 14);
  tutu.rotation.x = Math.PI;
  body.add(tutu);
  body.add(cyl(0.34, 0.3, 0.5, 0xf3ece1, 0, 1.95, 0, 12));
  body.add(cyl(0.35, 0.35, 0.07, 0x6f4e37, 0, 2.2, 0, 12));
  body.add(cyl(0.24, 0.24, 0.05, 0xe8d9c0, 0, 2.24, 0, 12));
  const handle = mesh(new THREE.TorusGeometry(0.12, 0.04, 6, 10), 0xf3ece1, 0.36, 1.95, 0);
  body.add(handle);
  eyes(body, 0, 1.98, -0.28, 0.13, 0.07);
  body.add(box(0.1, 0.04, 0.03, 0xd92b6b, 0, 1.86, -0.31));
  const arms = [];
  for (const s of [-1, 1]) {
    const a = legPivot(body, s * 0.2, 1.62, 0, p => { p.add(cyl(0.045, 0.04, 0.62, 0xf0c9a0, 0, 0.28, 0)); p.add(sph(0.06, 0xf0c9a0, 0, 0.6, 0)); });
    a.rotation.z = s * 2.4;
    arms.push(a);
  }
  const legs = [];
  for (const s of [-1, 1]) legs.push(legPivot(g, s * 0.12, 0.95, 0, p => { p.add(cyl(0.055, 0.05, 0.9, 0xf0c9a0, 0, -0.42, 0)); p.add(box(0.1, 0.16, 0.24, 0xff5f9e, 0, -0.9, -0.04)); }));
  return { group: g, parts: { legs, body, arms }, blobR: 0.75 };
}

function buildPatapim() {
  const g = new THREE.Group();
  const body = new THREE.Group();
  g.add(body);
  body.add(cyl(0.55, 0.65, 1.5, 0x7a5230, 0, 1.3, 0, 10));
  const ring1 = mesh(new THREE.TorusGeometry(0.58, 0.05, 6, 14), 0x5c3d22, 0, 1.0, 0);
  ring1.rotation.x = Math.PI / 2;
  body.add(ring1);
  const ring2 = mesh(new THREE.TorusGeometry(0.56, 0.05, 6, 14), 0x5c3d22, 0, 1.65, 0);
  ring2.rotation.x = Math.PI / 2;
  body.add(ring2);
  const nose = sph(0.26, 0xe8a87c, 0, 1.55, -0.62);
  nose.scale.set(0.8, 0.9, 1.5);
  body.add(nose);
  eyes(body, 0, 1.86, -0.5, 0.22, 0.1);
  body.add(box(0.3, 0.08, 0.06, 0x3a2712, 0, 1.28, -0.6));
  for (const [x, y, z, r] of [[0, 2.35, 0, 0.55], [-0.45, 2.15, 0.15, 0.4], [0.45, 2.2, -0.1, 0.42], [0.1, 2.15, 0.4, 0.38]]) {
    body.add(sph(r, 0x4f9e3a, x, y, z));
  }
  for (const s of [-1, 1]) {
    const br = cyl(0.06, 0.08, 0.7, 0x5c3d22, s * 0.6, 1.9, 0);
    br.rotation.z = s * 0.9;
    body.add(br);
    body.add(sph(0.22, 0x57a63a, s * 0.92, 2.12, 0));
  }
  const legs = [];
  for (const s of [-1, 1]) legs.push(legPivot(g, s * 0.3, 0.6, 0, p => {
    p.add(cyl(0.14, 0.17, 0.55, 0x8a6a4a, 0, -0.24, 0));
    for (let i = 0; i < 3; i++) p.add(cone(0.06, 0.16, 0x6a4e32, (i - 1) * 0.1, -0.42, -0.1));
    p.add(box(0.26, 0.14, 0.42, 0x5c3d22, 0, -0.52, -0.08));
  }));
  return { group: g, parts: { legs, body, nose }, blobR: 1.0 };
}

const BUILDERS = { tralalero: buildTralalero, bombardiro: buildBombardiro, tung: buildTung, cappuccino: buildCappuccino, ballerina: buildBallerina, patapim: buildPatapim };

export function buildAnimal(speciesId) {
  const b = BUILDERS[speciesId]();
  b.group.traverse(o => { if (o.isMesh) { o.castShadow = false; o.receiveShadow = false; } });
  const blob = new THREE.Mesh(
    new THREE.CircleGeometry(b.blobR, 18),
    new THREE.MeshBasicMaterial({ color: 0x1a1006, transparent: true, opacity: 0.24, depthWrite: false })
  );
  blob.rotation.x = -Math.PI / 2;
  blob.position.y = 0.03 - (SPECIES.find(s => s.id === speciesId).fly ? 1.05 : 0);
  b.group.add(blob);
  b.blob = blob;
  return b;
}

export function animateAnimal(a, t, moving = true) {
  const sp = a.species;
  const f = sp.freq;
  const p = a.parts;
  if (sp.fly) {
    a.group.position.y = a.baseY + Math.sin(t * 3 + a.phase) * 0.14;
    p.body.rotation.z = Math.sin(t * 2.2 + a.phase) * 0.06;
    p.body.rotation.x = Math.sin(t * 1.7 + a.phase) * 0.04;
    if (p.prop) p.prop.rotation.z += 0.55;
    return;
  }
  const amp = moving ? 1 : 0.25;
  a.group.position.y = a.baseY + Math.abs(Math.sin(t * f * 0.5 + a.phase)) * 0.09 * amp;
  p.body.rotation.x = Math.sin(t * f * 0.5 + a.phase) * 0.045 * amp;
  for (let i = 0; i < p.legs.length; i++) {
    p.legs[i].rotation.x = Math.sin(t * f * 0.5 + a.phase + i * Math.PI * 0.9) * 0.75 * amp;
  }
  if (p.tail) p.tail.rotation.y = Math.sin(t * f * 0.35 + a.phase) * 0.35;
  if (p.arms) {
    for (let i = 0; i < p.arms.length; i++) {
      if (sp.id === 'ballerina') p.arms[i].rotation.z = (i === 0 ? -1 : 1) * (2.4 + Math.sin(t * 2 + a.phase) * 0.15);
      else p.arms[i].rotation.x = Math.sin(t * f * 0.5 + a.phase + i * Math.PI) * 0.5 * amp;
    }
  }
}

export function buildRider() {
  const g = new THREE.Group();
  const body = new THREE.Group();
  g.add(body);
  body.add(box(0.34, 0.42, 0.24, 0xd92b2b, 0, 0.42, 0));
  body.add(box(0.36, 0.1, 0.26, 0x8a5c34, 0, 0.2, 0));
  body.add(sph(0.17, 0xf0c9a0, 0, 0.78, 0));
  body.add(cyl(0.32, 0.34, 0.045, 0x8a5c34, 0, 0.9, 0, 12));
  body.add(cyl(0.16, 0.18, 0.18, 0x8a5c34, 0, 0.99, 0, 10));
  body.add(cyl(0.185, 0.185, 0.05, 0xd92b2b, 0, 0.93, 0, 10));
  for (const s of [-1, 1]) {
    body.add(sph(0.035, 0x14100c, s * 0.07, 0.8, -0.15));
    const leg = cyl(0.07, 0.08, 0.42, 0x3a5a8c, s * 0.2, 0.05, -0.02);
    leg.rotation.z = s * 0.5;
    leg.rotation.x = 0.35;
    body.add(leg);
    body.add(box(0.12, 0.1, 0.24, 0x5c3d22, s * 0.32, -0.14, -0.1));
  }
  const armL = new THREE.Group();
  armL.position.set(-0.2, 0.58, 0);
  armL.add(cyl(0.05, 0.05, 0.36, 0xd92b2b, 0, -0.16, 0));
  armL.add(sph(0.06, 0xf0c9a0, 0, -0.36, 0));
  armL.rotation.z = 0.6;
  armL.rotation.x = -0.5;
  body.add(armL);
  const armR = new THREE.Group();
  armR.position.set(0.2, 0.58, 0);
  armR.add(cyl(0.05, 0.05, 0.36, 0xd92b2b, 0, -0.16, 0));
  armR.add(sph(0.06, 0xf0c9a0, 0, -0.36, 0));
  armR.rotation.z = -0.6;
  body.add(armR);
  g.traverse(o => { if (o.isMesh) o.castShadow = true; });
  return { group: g, parts: { body, armR, armL } };
}