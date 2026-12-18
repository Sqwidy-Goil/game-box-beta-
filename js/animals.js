// Modeles d'animaux construits par nous : anatomie musclee (epaules,
// cuisses, encolure, garrot, cage thoracique), tetes sculptees (naseaux,
// levres, paupieres, arcades), articulations visibles, sabots fendus,
// textures peintes directionnelles. Aucun asset externe.
//
// Convention : avant = -Z, sol y=0, groupe centre sur l'animal.
// UV des ellipsoides : u = tour du corps (couture sous le ventre),
// v = le long du corps (1 = avant/haut). Voir textures.js.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { TEX, rnd, setSeed } from './textures.js';

const _mCache = new Map();
const M = (opts) => {
  const key = JSON.stringify(opts);
  if (!_mCache.has(key))
    _mCache.set(key, new THREE.MeshStandardMaterial(Object.assign({ roughness: 0.92, metalness: 0.0 }, opts)));
  return _mCache.get(key);
};
// Pelage principal : léger sheen de fourrure (MeshPhysicalMaterial).
const P = (opts) => new THREE.MeshPhysicalMaterial(Object.assign({
  roughness: 0.9, metalness: 0.0,
  sheen: 0.45, sheenRoughness: 0.62, sheenColor: new THREE.Color('#e8d9b8'),
}, opts));

// Materiaux de pelage caches, avec repetition de texture adaptee a la taille
// de la piece (rayures/taches/fourrure a echelle constante sur tout l'animal).
const matCache = new Map();
function coatMat(name, vRepeat = 1, opts = {}) {
  const uRepeat = opts.uRepeat ?? 1;
  const key = `${name}|${vRepeat}|${uRepeat}|${opts.tint || ''}|${opts.sheen ?? ''}`;
  if (matCache.has(key)) return matCache.get(key);
  const clone = (t) => {
    if (!t) return null;
    const c = t.clone(); c.repeat.set(uRepeat, vRepeat); c.needsUpdate = true; return c;
  };
  const mat = P({
    map: clone(TEX[name]),
    bumpMap: clone(TEX[name + 'Bump']),
    bumpScale: opts.bumpScale ?? 0.55,
    roughnessMap: clone(TEX[name + 'Rough']),
    roughness: opts.roughness ?? 1.0,
    color: opts.tint || '#ffffff',
    sheen: opts.sheen ?? 0.45,
    sheenColor: new THREE.Color(opts.sheenColor || '#e8d9b8'),
  });
  matCache.set(key, mat);
  return mat;
}

// ---------- Geometries partagees ----------
const geoCache = new Map();
function cachedGeo(key, make) {
  if (!geoCache.has(key)) geoCache.set(key, make());
  return geoCache.get(key);
}
const r3 = (n) => Math.round(n * 1000) / 1000;

// Ellipsoide organique : sphere deformee (pincements, dos en arete, ventre
// qui pend, bruit doux deterministe) avec UV recalees sur l'axe du corps.
// Les geometries identiques sont partagees entre pattes et animaux.
function ellipsoid(rx, ry, rz, mat, opts = {}) {
  const axis = opts.uv || (rz >= ry && rz >= rx ? 'z' : ry >= rx ? 'y' : 'x');
  const maxR = Math.max(rx, ry, rz);
  const seg = opts.seg || (maxR > 0.55 ? 28 : maxR > 0.27 ? 22 : maxR > 0.13 ? 16 : maxR > 0.06 ? 12 : 9);
  const key = ['e', r3(rx), r3(ry), r3(rz), seg, axis, opts.taperBack || 0, opts.taperFront || 0,
    opts.flatBottom || 0, opts.ridge || 0, opts.sag || 0, opts.noise ?? 0.012].join('|');
  const geo = cachedGeo(key, () => {
    const g = new THREE.SphereGeometry(1, seg, Math.max(8, Math.round(seg * 0.72)));
    const pos = g.attributes.position, uv = g.attributes.uv, v = new THREE.Vector3();
    const noise = opts.noise ?? 0.012;
    // Bruit deterministe derive des parametres : meme forme = meme geometrie.
    const seedOff = (Math.abs(Math.sin(rx * 127.1 + ry * 311.7 + rz * 74.7)) * 40);
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i);
      const s = 1 + noise * Math.sin(v.x * 5.1 + seedOff) * Math.sin(v.y * 4.3 + seedOff * 1.7) * Math.sin(v.z * 4.7 + seedOff * 0.6)
        + noise * 0.55 * Math.sin(v.z * 2.2 + seedOff * 0.9 + v.y * 1.6);
      let x = v.x * rx * s, y = v.y * ry * s, z = v.z * rz * s;
      if (v.z > 0 && opts.taperBack) { const t = v.z; x *= 1 - opts.taperBack * t * t; y *= 1 - opts.taperBack * 0.7 * t * t; }
      if (v.z < 0 && opts.taperFront) { const t = -v.z; x *= 1 - opts.taperFront * t * t; y *= 1 - opts.taperFront * 0.7 * t * t; }
      // Arete dorsale : le haut se resserre (colonne, garrot) au lieu d'etre rond.
      if (opts.ridge && v.y > 0) x *= 1 - opts.ridge * v.y * v.y;
      // Ventre qui pend legerement au centre.
      if (opts.sag && v.y < 0) y -= opts.sag * ry * (1 - v.z * v.z) * -v.y;
      if (opts.flatBottom && y < -ry * opts.flatBottom) y = -ry * opts.flatBottom + (y + ry * opts.flatBottom) * 0.35;
      pos.setXYZ(i, x, y, z);
      // UV : u autour de l'axe (couture cachee), v le long de l'axe.
      if (axis === 'z') uv.setXY(i, Math.atan2(v.x, v.y) / (Math.PI * 2) + 0.5, 0.5 - v.z * 0.5);
      else if (axis === 'y') uv.setXY(i, Math.atan2(v.x, -v.z) / (Math.PI * 2) + 0.5, 0.5 + v.y * 0.5);
      else uv.setXY(i, Math.atan2(-v.z, v.y) / (Math.PI * 2) + 0.5, 0.5 + v.x * 0.5);
    }
    g.computeVertexNormals();
    return g;
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.castShadow = opts.shadow !== false;
  mesh.receiveShadow = true;
  if (opts.at) mesh.position.set(...opts.at);
  if (opts.rot) mesh.rotation.set(...opts.rot);
  return mesh;
}
// Raccourci : ajoute un ellipsoide a un parent.
function add(parent, rx, ry, rz, mat, at, rot, opts = {}) {
  const m = ellipsoid(rx, ry, rz, mat, Object.assign({}, opts, { at, rot }));
  parent.add(m);
  return m;
}
function cone(parent, r, h, mat, at, rot, seg = 10) {
  const geo = cachedGeo(`c|${r3(r)}|${r3(h)}|${seg}`, () => new THREE.ConeGeometry(r, h, seg));
  const m = new THREE.Mesh(geo, mat);
  m.castShadow = true; m.receiveShadow = true;
  if (at) m.position.set(...at);
  if (rot) m.rotation.set(...rot);
  parent.add(m);
  return m;
}
function cyl(parent, rTop, rBot, h, mat, at, rot, seg = 18) {
  const geo = cachedGeo(`y|${r3(rTop)}|${r3(rBot)}|${r3(h)}|${seg}`,
    () => new THREE.CylinderGeometry(rTop, rBot, h, seg));
  const m = new THREE.Mesh(geo, mat);
  m.castShadow = true; m.receiveShadow = true;
  if (at) m.position.set(...at);
  if (rot) m.rotation.set(...rot);
  parent.add(m);
  return m;
}

// Tube a rayon variable le long d'une courbe (cou, trompe, cornes, queue).
// UV : u autour, v le long (1 = extremite) pour garder le sens des textures.
function taperedTube(points, r0, r1, mat, opts = {}) {
  const curve = new THREE.CatmullRomCurve3(points.map(p => new THREE.Vector3(...p)));
  const segs = opts.segs || 28, radial = opts.radial || 14;
  const positions = [], normals = [], uvs = [], indices = [];
  // Repere transporte le long de la courbe : "side" reste lateral (sx =
  // largeur, sy = hauteur), sans les torsions des reperes de Frenet.
  let tangent = curve.getTangentAt(0);
  let side = new THREE.Vector3().crossVectors(tangent, new THREE.Vector3(0, 0, 1));
  if (side.lengthSq() < 0.01) side.set(1, 0, 0); else side.normalize();
  const quat = new THREE.Quaternion();
  for (let i = 0; i <= segs; i++) {
    const t = i / segs, p = curve.getPointAt(t);
    const newTangent = curve.getTangentAt(t);
    if (i > 0) {
      quat.setFromUnitVectors(tangent, newTangent);
      side.applyQuaternion(quat);
      side.addScaledVector(newTangent, -side.dot(newTangent)).normalize();
    }
    tangent = newTangent;
    const up = new THREE.Vector3().crossVectors(side, tangent).normalize();
    const bulge = opts.bulge ? 1 + opts.bulge * Math.sin(t * Math.PI) : 1;
    const r = (r0 + (r1 - r0) * Math.pow(t, opts.taperPow || 1)) * bulge;
    for (let j = 0; j <= radial; j++) {
      const a = j / radial * Math.PI * 2;
      const n = new THREE.Vector3()
        .addScaledVector(side, Math.cos(a) * (opts.sx || 1))
        .addScaledVector(up, Math.sin(a) * (opts.sy || 1));
      const nl = n.length() || 1;
      const wob = 1 + (opts.ring ? Math.sin(t * opts.ring) * (opts.ringAmp ?? 0.045) : 0);
      positions.push(p.x + n.x * r * wob, p.y + n.y * r * wob, p.z + n.z * r * wob);
      normals.push(n.x / nl, n.y / nl, n.z / nl);
      uvs.push(j / radial * (opts.uRepeat || 1), t * (opts.vRepeat || 1));
    }
  }
  for (let i = 0; i < segs; i++) for (let j = 0; j < radial; j++) {
    const a = i * (radial + 1) + j, b = a + radial + 1;
    indices.push(a, b, a + 1, b, b + 1, a + 1);
  }
  // Bouchon a l'extremite (pointe de corne, bout de queue...)
  if (opts.cap) {
    const p = curve.getPointAt(1), tan = curve.getTangentAt(1);
    const ci = positions.length / 3;
    positions.push(p.x + tan.x * r1 * 0.7, p.y + tan.y * r1 * 0.7, p.z + tan.z * r1 * 0.7);
    normals.push(tan.x, tan.y, tan.z); uvs.push(0.5, 1);
    const ringStart = segs * (radial + 1);
    for (let j = 0; j < radial; j++) indices.push(ringStart + j, ci, ringStart + j + 1);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  const mesh = new THREE.Mesh(geo, mat);
  mesh.castShadow = opts.shadow !== false; mesh.receiveShadow = true;
  return mesh;
}

// ---------- Yeux, oreilles, naseaux, bouche ----------
const glintMat = new THREE.MeshBasicMaterial({ color: '#ffffff' });
const corneaMat = new THREE.MeshPhysicalMaterial({
  color: '#ffffff', transparent: true, opacity: 0.16, roughness: 0.05,
  metalness: 0, clearcoat: 1, clearcoatRoughness: 0.08, depthWrite: false,
});
const lineMat = new THREE.LineBasicMaterial({ color: '#241a12', transparent: true, opacity: 0.85 });

// Oeil complet : globe, iris peint (fibres + pupille), cornee brillante,
// paupieres haut/bas, arcade sourciliere, cils optionnels.
// Local : regarde vers -Z. Le parent oriente l'oeil (rotation.y = cote).
function eye(parent, { at, r, iris = 'irisBrown', lidMat, browMat, side = 1, yaw = 0.8, lashes = 0, brow = true }) {
  const g = new THREE.Group();
  g.position.set(...at);
  g.rotation.y = side * yaw;
  const ball = ellipsoid(r, r * 0.96, r, M({ color: '#2a1c10', roughness: 0.18 }), { seg: 22, noise: 0 });
  const irisMesh = new THREE.Mesh(
    cachedGeo(`iris|${r3(r)}`, () => new THREE.CircleGeometry(r * 0.78, 26)),
    M({ map: TEX[iris], roughness: 0.22 }));
  irisMesh.position.z = -r * 0.8; irisMesh.rotation.y = Math.PI;
  const cornea = ellipsoid(r * 1.04, r, r * 1.04, corneaMat, { seg: 22, noise: 0, shadow: false });
  cornea.position.z = -r * 0.1;
  const glint = ellipsoid(r * 0.13, r * 0.13, r * 0.05, glintMat, { seg: 8, noise: 0, shadow: false });
  glint.position.set(r * 0.34, r * 0.4, -r * 0.98);
  const glint2 = ellipsoid(r * 0.055, r * 0.055, r * 0.03, glintMat, { seg: 8, noise: 0, shadow: false });
  glint2.position.set(-r * 0.3, -r * 0.28, -r * 0.95);
  g.add(ball, irisMesh, cornea, glint, glint2);
  // Paupieres : calottes spheriques qui couvrent le haut et le bas du globe.
  const lidGeo = (theta) => cachedGeo(`lid|${r3(r)}|${r3(theta)}`,
    () => new THREE.SphereGeometry(r * 1.09, 22, 12, 0, Math.PI * 2, 0, theta));
  const upper = new THREE.Mesh(lidGeo(0.94), lidMat);
  upper.material = lidMat; upper.castShadow = false; upper.receiveShadow = true;
  upper.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0),
    new THREE.Vector3(0, 0.9, -0.3).normalize());
  const lower = new THREE.Mesh(lidGeo(0.6), lidMat);
  lower.castShadow = false; lower.receiveShadow = true;
  lower.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0),
    new THREE.Vector3(0, -0.94, -0.25).normalize());
  g.add(upper, lower);
  // Bord de paupiere pigmenté + coin interne (caroncule) : lisible de pres.
  const lidRim = new THREE.Mesh(cachedGeo(`lidrim|${r3(r)}`,
    () => new THREE.TorusGeometry(r * 0.92, r * 0.1, 7, 24)), M({ color: '#2e2118', roughness: 0.55 }));
  lidRim.position.z = -r * 0.52; lidRim.scale.set(1, 0.94, 0.6); g.add(lidRim);
  add(g, r * 0.2, r * 0.26, r * 0.16, M({ color: '#6e4a3a', roughness: 0.5 }),
    [-side * r * 0.82, -r * 0.18, -r * 0.55], null, { seg: 10, noise: 0 });
  if (brow && browMat) {
    // Arcade : bourrelet osseux au-dessus de l'oeil, legerement oblique.
    add(g, r * 1.35, r * 0.42, r * 0.85, browMat, [0, r * 1.12, -r * 0.35], [0.25, 0, side * -0.14], { seg: 16 });
  }
  if (lashes > 0) {
    const pts = [];
    for (let i = 0; i < lashes; i++) {
      const a = -0.7 + i / Math.max(1, lashes - 1) * 1.4;
      const sx = Math.sin(a) * r * 0.95, sy = Math.cos(a) * r * 0.82;
      pts.push(sx, sy, -r * 0.72, sx * 1.5, sy + r * 0.62, -r * 1.05);
    }
    const lg = new THREE.BufferGeometry();
    lg.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
    g.add(new THREE.LineSegments(lg, lineMat));
  }
  parent.add(g);
  return g;
}

// Oreille : pavillon, interieur clair, bord roule, touffe de poils optionnelle.
// Local : ouverture vers -Z, pointe vers +Y.
function ear(parent, { at, side = 1, rx, ry, mat, innerMat, rot = [0, 0, 0], tuftMat = null }) {
  const g = new THREE.Group();
  g.position.set(...at);
  g.rotation.set(rot[0], rot[1] + side * 0.28, rot[2]);
  add(g, rx, ry, rx * 0.36, mat, [0, 0, 0], null, { noise: 0.03 });
  add(g, rx * 0.68, ry * 0.74, rx * 0.2, innerMat, [0, -ry * 0.06, -rx * 0.26], null, { noise: 0.02 });
  const rim = new THREE.Mesh(
    cachedGeo(`rim|${r3(rx)}|${r3(ry)}`, () => new THREE.TorusGeometry(1, 0.09, 8, 26)),
    mat);
  rim.scale.set(rx * 0.94, ry * 0.94, rx * 0.5);
  rim.position.z = -rx * 0.16;
  rim.castShadow = true; rim.receiveShadow = true;
  g.add(rim);
  for (let i = 0; i < 2; i++) // plis du pavillon
    add(g, rx * (0.5 - i * 0.16), ry * 0.5, rx * 0.07, innerMat,
      [0, ry * (0.08 - i * 0.16), -rx * (0.34 + i * 0.05)], [0.18, 0, 0], { seg: 10, noise: 0.02 });
  if (tuftMat) {
    for (let i = 0; i < 3; i++) {
      add(g, rx * 0.2, ry * 0.42, rx * 0.14, tuftMat,
        [(i - 1) * rx * 0.3, -ry * 0.12, -rx * 0.42], [0.35, 0, (i - 1) * 0.4], { seg: 10, noise: 0.06 });
    }
  }
  parent.add(g);
  return g;
}

// Naseaux profonds : aile du nez musclee, ouverture sombre en retrait,
// bord roule. at = centre du museau, ecart = demi-distance entre naseaux.
function nostrils(parent, { at, spread, r, mat, wingMat, tilt = 0.35 }) {
  for (const s of [-1, 1]) {
    const g = new THREE.Group();
    g.position.set(at[0] + s * spread, at[1], at[2]);
    g.rotation.set(tilt, s * 0.55, s * 0.2);
    if (wingMat) add(g, r * 1.5, r * 1.15, r * 1.1, wingMat, [s * r * 0.35, r * 0.3, r * 0.55], null, { seg: 16 });
    // Interieur sombre, enfonce
    add(g, r * 0.92, r * 0.68, r * 0.55, mat, [0, 0, -r * 0.25], null, { seg: 14, noise: 0, shadow: false });
    const rim = new THREE.Mesh(
      cachedGeo(`nrim|${r3(r)}`, () => new THREE.TorusGeometry(1, 0.3, 8, 20)),
      wingMat || mat);
    rim.scale.set(r * 0.95, r * 0.72, r * 0.55);
    rim.position.z = -r * 0.42;
    rim.castShadow = false; rim.receiveShadow = true;
    g.add(rim);
    parent.add(g);
  }
}

// Ligne de bouche + levres : arc sombre en trois segments, menton.
function mouth(parent, { at, width, mat, lipMat = null, curve = 0.35 }) {
  for (let i = -1; i <= 1; i++) {
    add(parent, width * 0.36, width * 0.055, width * 0.1, mat,
      [at[0] + i * width * 0.62, at[1] + Math.abs(i) * width * curve * 0.32, at[2] + Math.abs(i) * width * 0.16],
      [0, i * -0.5, i * curve * 0.4], { seg: 10, noise: 0, shadow: false });
  }
  if (lipMat) {
    add(parent, width * 0.78, width * 0.24, width * 0.34, lipMat,
      [at[0], at[1] + width * 0.17, at[2] - width * 0.05], [0.3, 0, 0], { seg: 16 });
    add(parent, width * 0.62, width * 0.2, width * 0.3, lipMat,
      [at[0], at[1] - width * 0.2, at[2] + width * 0.02], [0.3, 0, 0], { seg: 16 });
  }
}

// Moustaches en lignes (1 draw call).
function whiskers(parent, { at, side, len, n = 4, spread = 0.05 }) {
  const pts = [];
  for (let i = 0; i < n; i++) {
    const y = at[1] + (i - (n - 1) / 2) * spread;
    pts.push(at[0], y, at[2],
      at[0] + side * len, y + (i - (n - 1) / 2) * spread * 1.5, at[2] - len * 0.22);
  }
  const lg = new THREE.BufferGeometry();
  lg.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
  parent.add(new THREE.LineSegments(lg,
    new THREE.LineBasicMaterial({ color: '#f2e8d8', transparent: true, opacity: 0.75 })));
}

// ---------- Pattes articulees ----------
// Pivot a la hanche/epaule. Avant : epaule + avant-bras + genou (carpe) +
// canon + boulet + paturon + sabot. Arriere : cuisse + grasset + jarret +
// canon + boulet + paturon + sabot. Le tendon court derriere le canon.
function leg({ len, upperR, lowerR, mat, matLower, hoofMat, hoof = 'single', front = true, featherMat = null, nailCount = 0, foldMat = null }) {
  matLower = matLower || mat;
  const hip = new THREE.Group();
  const upperLen = len * 0.52, lowerLen = len * 0.48;
  const knee = new THREE.Group();
  if (front) {
    // Bras/epaule muscle, incline ; avant-bras qui s'affine vers le genou.
    add(hip, upperR, upperLen * 0.58, upperR * 1.5, mat,
      [0, -upperLen * 0.4, upperR * 0.25], [0.3, 0, 0], { noise: 0.018 });
    add(hip, upperR * 0.72, upperLen * 0.42, upperR * 0.95, mat,
      [0, -upperLen * 0.78, -upperR * 0.1], [0.12, 0, 0], { noise: 0.015 });
    knee.position.set(0, -upperLen, -upperR * 0.18);
  } else {
    // Cuisse massive qui descend vers l'avant (grasset), jambe qui repart
    // vers l'arriere jusqu'au jarret : le Z caracteristique des posterieurs.
    add(hip, upperR * 1.08, upperLen * 0.66, upperR * 1.85, mat,
      [0, -upperLen * 0.42, -upperR * 0.42], [0.52, 0, 0], { noise: 0.018 });
    add(hip, upperR * 0.62, upperLen * 0.5, upperR * 0.85, mat,
      [0, -upperLen * 0.82, upperR * 0.34], [-0.62, 0, 0], { noise: 0.015 });
    knee.position.set(0, -upperLen * 0.98, upperR * 0.78);
  }
  hip.add(knee);
  // Articulation (genou/jarret) bien marquee + rotule devant / pointe derriere
  add(knee, lowerR * 1.45, lowerR * 1.5, lowerR * 1.6, matLower, [0, 0, 0], null, { seg: 16 });
  if (front) add(knee, lowerR * 0.95, lowerR * 1.05, lowerR * 0.6, matLower,
    [0, -lowerR * 0.25, -lowerR * 1.35], [0.3, 0, 0], { seg: 12 });
  else add(knee, lowerR * 0.8, lowerR * 1.25, lowerR * 0.75, matLower,
    [0, lowerR * 0.55, lowerR * 1.25], [-0.5, 0, 0], { seg: 12 });
  if (foldMat) { // plis de peau au-dessus de l'articulation (elephant/rhino)
    const fold = new THREE.Mesh(cachedGeo(`legfold|${r3(lowerR)}`,
      () => new THREE.TorusGeometry(lowerR * 1.5, lowerR * 0.3, 8, 20)), foldMat);
    fold.rotation.x = Math.PI / 2 - 0.18; fold.position.y = lowerR * 1.5;
    fold.castShadow = true; fold.receiveShadow = true; knee.add(fold);
  }
  // Canon fin et sec + tendon derriere
  const cannonLen = lowerLen * 0.78;
  add(knee, lowerR, cannonLen * 0.56, lowerR * 1.18, matLower,
    [0, -cannonLen * 0.5, lowerR * 0.1], [0.05, 0, 0], { noise: 0.01 });
  add(knee, lowerR * 0.42, cannonLen * 0.52, lowerR * 0.42, matLower,
    [0, -cannonLen * 0.52, lowerR * 1.05], null, { seg: 12, noise: 0.01 });
  // Boulet + paturon incline vers l'avant
  const ankle = new THREE.Group();
  ankle.position.set(0, -cannonLen, lowerR * 0.16);
  knee.add(ankle);
  const pasternLen = lowerLen - cannonLen;
  if (hoof === 'foot') {
    // Patte colonne : pas de boulet saillant, le pied porte directement.
    add(ankle, lowerR * 1.18, Math.min(lowerR * 0.9, pasternLen * 0.72), lowerR * 1.25, matLower,
      [0, pasternLen * 0.1, 0], null, { seg: 16 });
  } else {
    add(ankle, lowerR * 1.28, lowerR * 1.2, lowerR * 1.35, matLower, [0, 0, 0], null, { seg: 16 });
    add(ankle, lowerR * 0.92, pasternLen * 0.62, lowerR * 1.05, matLower,
      [0, -pasternLen * 0.42, -lowerR * 0.34], [0.55, 0, 0], { seg: 16 });
  }
  const footY = -pasternLen; // le sabot touche le sol quand la patte est droite
  if (hoof === 'single') {
    // Sabot unique (zebre) : couronne + paroi evasee + pince devant.
    const h = cyl(ankle, lowerR * 1.02, lowerR * 1.22, pasternLen * 0.72, hoofMat,
      [0, footY + pasternLen * 0.34, -lowerR * 0.72], [0.16, 0, 0], 20);
    h.scale.z = 1.28;
    add(ankle, lowerR * 1.12, pasternLen * 0.2, lowerR * 1.2, matLower,
      [0, footY + pasternLen * 0.74, -lowerR * 0.6], [0.3, 0, 0], { seg: 14 });
    // Anneaux de croissance de la paroi du sabot + pince usee
    for (let i = 0; i < 2; i++) {
      const ring = new THREE.Mesh(cachedGeo(`hoofring|${r3(lowerR)}`,
        () => new THREE.TorusGeometry(lowerR * 1.16, lowerR * 0.09, 6, 20)), hoofMat);
      ring.rotation.x = Math.PI / 2 - 0.16; ring.scale.set(1, 1.28, 1);
      ring.position.set(0, footY + pasternLen * (0.24 + i * 0.3), -lowerR * 0.72);
      ring.receiveShadow = true; ankle.add(ring);
    }
    add(ankle, lowerR * 0.5, pasternLen * 0.3, lowerR * 0.4, matLower,
      [0, footY + pasternLen * 0.72, lowerR * 0.72], [0.6, 0, 0], { seg: 10, noise: 0.05 }); // fanon
  } else if (hoof === 'cloven') {
    // Sabot fendu (buffle, girafe) : deux onglons ecartes + ergots derriere.
    for (const s of [-1, 1]) {
      add(ankle, lowerR * 0.78, pasternLen * 0.42, lowerR * 1.5, hoofMat,
        [s * lowerR * 0.72, footY + pasternLen * 0.36, -lowerR * 0.78], [0.22, s * 0.1, 0],
        { seg: 16, taperFront: 0.45, flatBottom: 0.55 });
      cone(ankle, lowerR * 0.34, pasternLen * 0.5, hoofMat,
        [s * lowerR * 0.62, footY + pasternLen * 0.52, lowerR * 0.95], [2.5, 0, 0], 10);
    }
    add(ankle, lowerR * 1.2, pasternLen * 0.22, lowerR * 1.15, matLower,
      [0, footY + pasternLen * 0.78, -lowerR * 0.55], [0.3, 0, 0], { seg: 14 });
    // Sillon interdigital sombre entre les deux onglons
    add(ankle, lowerR * 0.16, pasternLen * 0.4, lowerR * 1.3, hoofMat,
      [0, footY + pasternLen * 0.36, -lowerR * 0.85], [0.22, 0, 0], { seg: 8, noise: 0, shadow: false });
  } else if (hoof === 'paw') {
    // Patte de lion : coussinet + 4 doigts + griffes a peine sorties.
    add(ankle, lowerR * 1.35, pasternLen * 0.5, lowerR * 1.9, matLower,
      [0, footY + pasternLen * 0.4, -lowerR * 0.85], [0.12, 0, 0], { seg: 18, flatBottom: 0.5 });
    for (let i = 0; i < 4; i++) {
      const x = (i - 1.5) * lowerR * 0.72;
      add(ankle, lowerR * 0.4, pasternLen * 0.34, lowerR * 0.85, matLower,
        [x, footY + pasternLen * 0.32, -lowerR * 2.35], [0.25, (i - 1.5) * 0.14, 0],
        { seg: 12, flatBottom: 0.45 });
      cone(ankle, lowerR * 0.13, lowerR * 0.55, hoofMat,
        [x, footY + pasternLen * 0.2, -lowerR * 3.05], [-1.85, 0, 0], 8);
      if (i < 3) add(ankle, lowerR * 0.07, pasternLen * 0.26, lowerR * 0.6,
        M({ color: '#5d4526', roughness: 1 }),
        [x + lowerR * 0.36, footY + pasternLen * 0.34, -lowerR * 2.5], [0.25, 0, 0],
        { seg: 8, noise: 0, shadow: false });
    }
  } else if (hoof === 'foot') {
    // Pied colonne (elephant, rhino) : coussinet + ongles en arc devant.
    const f = cyl(ankle, lowerR * 1.22, lowerR * 1.38, pasternLen * 0.95, matLower,
      [0, footY + pasternLen * 0.46, -lowerR * 0.35], [0.06, 0, 0], 22);
    f.scale.z = 1.16;
    const nails = nailCount || (lowerR > 0.2 ? 4 : 3);
    for (let i = 0; i < nails; i++) {
      const a = (i / (nails - 1) - 0.5) * 1.7;
      add(ankle, lowerR * 0.34, pasternLen * 0.3, lowerR * 0.2, hoofMat,
        [Math.sin(a) * lowerR * 1.24, footY + pasternLen * 0.3, -lowerR * 0.35 - Math.cos(a) * lowerR * 1.42],
        [0.35, -a, 0], { seg: 12, flatBottom: 0.4 });
    }
  } else if (hoof === 'toes') {
    // Autruche : gros doigt avant avec ongle, petit doigt lateral.
    const toe = taperedTube([[0, footY + pasternLen * 0.55, -lowerR * 0.4],
      [0, footY + pasternLen * 0.2, -lowerR * 2.2], [0, footY + pasternLen * 0.12, -lowerR * 4.4]],
      lowerR * 0.95, lowerR * 0.55, hoofMat, { segs: 12, radial: 12, cap: true });
    ankle.add(toe);
    cone(ankle, lowerR * 0.42, lowerR * 1.7, hoofMat,
      [0, footY + pasternLen * 0.14, -lowerR * 5.2], [-1.72, 0, 0], 10);
    const toe2 = taperedTube([[lowerR * 0.8, footY + pasternLen * 0.5, -lowerR * 0.3],
      [lowerR * 1.5, footY + pasternLen * 0.18, -lowerR * 1.9], [lowerR * 1.8, footY + pasternLen * 0.12, -lowerR * 3.1]],
      lowerR * 0.6, lowerR * 0.34, hoofMat, { segs: 10, radial: 10, cap: true });
    ankle.add(toe2);
  } else if (hoof === 'croc') {
    add(ankle, lowerR * 1.3, pasternLen * 0.45, lowerR * 1.8, matLower,
      [0, footY + pasternLen * 0.36, -lowerR * 0.8], [0.1, 0, 0], { seg: 16, flatBottom: 0.5 });
    for (let i = 0; i < 4; i++) {
      const x = (i - 1.5) * lowerR * 0.78;
      const toe = taperedTube([[x, footY + pasternLen * 0.34, -lowerR * 1.7],
        [x * 1.25, footY + pasternLen * 0.16, -lowerR * 3.0]],
        lowerR * 0.34, lowerR * 0.2, matLower, { segs: 8, radial: 9, cap: true });
      ankle.add(toe);
      cone(ankle, lowerR * 0.15, lowerR * 0.8, hoofMat,
        [x * 1.3, footY + pasternLen * 0.14, -lowerR * 3.4], [-1.8, 0, 0], 8);
      if (i < 3) add(ankle, lowerR * 0.34, pasternLen * 0.1, lowerR * 0.85, matLower,
        [x + lowerR * 0.42, footY + pasternLen * 0.16, -lowerR * 2.55], [0.08, 0, 0],
        { seg: 8, flatBottom: 0.5 });
    }
  }
  if (featherMat) {
    // Cuisse emplumee (autruche) : couches de plumes sur le haut de la patte.
    for (let i = 0; i < 8; i++) {
      const a = rnd() * Math.PI * 2;
      add(hip, upperR * 0.42, upperLen * 0.4, upperR * 0.2, featherMat,
        [Math.cos(a) * upperR * 0.72, -upperLen * (0.25 + rnd() * 0.55), Math.sin(a) * upperR * 0.95],
        [0.55, 0, Math.cos(a) * 0.45], { seg: 12, noise: 0.05 });
    }
  }
  return { hip, knee, ankle, len };
}

// Queue : tige musclee a la base, touffe en meche directionnelles.
function tailStrands(len, r, mat, tuftMat, tuftScale = 1, strands = 7) {
  const root = new THREE.Group();
  const t = taperedTube([[0, 0, 0], [0, -len * 0.36, len * 0.15], [0.02, -len * 0.7, len * 0.23], [0, -len, len * 0.19]],
    r, r * 0.5, mat, { segs: 20, radial: 10, vRepeat: 2 });
  root.add(t);
  add(root, r * 1.7, r * 2.6, r * 1.7, mat, [0, -r * 1.2, r * 0.6], [0.4, 0, 0], { seg: 14 });
  if (tuftMat) {
    for (let i = 0; i < strands; i++) {
      const a = i / strands * Math.PI * 2;
      const splay = 0.32 + rnd() * 0.3;
      add(root, r * 1.05 * tuftScale, len * 0.2 * tuftScale, r * 1.05 * tuftScale, tuftMat,
        [Math.cos(a) * r * 1.5 * tuftScale, -len - len * 0.1 * tuftScale, len * 0.19 + Math.sin(a) * r * 1.5 * tuftScale],
        [Math.sin(a) * splay, 0, Math.cos(a) * -splay], { seg: 10, noise: 0.07 });
    }
    add(root, r * 1.2 * tuftScale, len * 0.24 * tuftScale, r * 1.2 * tuftScale, tuftMat,
      [0, -len - len * 0.13 * tuftScale, len * 0.19], [0.08, 0, 0.05], { seg: 10, noise: 0.07 });
  }
  return root;
}

// Meche dressees le long d'une ligne (criniere zebre/girafe) : positions
// interpolees entre deux points, taille en cloche, couleurs alternees.
function maneLine(parent, from, to, n, size, mats, tilt = -0.62) {
  for (let i = 0; i < n; i++) {
    const t = i / (n - 1);
    const bell = 0.62 + Math.sin(Math.min(1, t * 1.12) * Math.PI) * 0.55;
    for (const xo of [0, size * 0.09]) // double rangee decalee = epaisseur reelle
      add(parent, size * 0.11, size * bell * (xo ? 0.86 : 1), size * 0.4, mats[(i + (xo ? 1 : 0)) % mats.length],
        [from[0] + (to[0] - from[0]) * t + (xo ? (i % 2 ? xo : -xo) : 0),
         from[1] + (to[1] - from[1]) * t - (xo ? size * 0.06 : 0),
         from[2] + (to[2] - from[2]) * t + (xo ? size * 0.1 : 0)],
        [tilt + (rnd() - 0.5) * 0.16, 0, (rnd() - 0.5) * 0.16], { seg: 8, noise: 0.06 });
  }
}

// Ombre de contact douce sous l'animal (suit le groupe, reste au sol).
const shadowGeo = new THREE.CircleGeometry(1, 36);
let shadowMat = null; // cree apres buildTextures(), pas a l'import
function contactShadow(rx, rz, zOff = 0) {
  if (!shadowMat) {
    shadowMat = new THREE.MeshBasicMaterial({
      map: TEX.contactShadow, transparent: true, depthWrite: false,
    });
  }
  const m = new THREE.Mesh(shadowGeo, shadowMat);
  m.rotation.x = -Math.PI / 2;
  m.scale.set(rx, rz, 1);
  m.position.set(0, 0.015, zOff);
  m.renderOrder = 2;
  m.userData.baseScale = [rx, rz];
  return m;
}

// Corps quadrupede type : cage thoracique, poitrail, garrot, dos, ventre,
// croupe et muscles d'epaule/cuisse de chaque cote. Retourne la poitrine
// (pour la respiration dans animateAnimal).
function quadrupedBody(g, mat, o) {
  const { y, rx, ry, rz, chestZ, rumpZ, ridge = 0.16, sag = 0.1, backTilt = 0 } = o;
  const rib = add(g, rx, ry, rz, mat, [0, y, (chestZ + rumpZ) / 2], [backTilt, 0, 0],
    { ridge, sag, flatBottom: 0.74, taperBack: 0.1, taperFront: 0.04, noise: 0.014 });
  // Poitrail puissant entre les anterieurs
  add(g, rx * 0.92, ry * 0.98, rz * 0.46, mat, [0, y - ry * 0.04, chestZ], [backTilt, 0, 0],
    { ridge: ridge * 0.7, flatBottom: 0.7, noise: 0.014 });
  // Croupe ronde, plus haute que large sur les herbivores
  add(g, rx * 0.98, ry * 1.0, rz * 0.48, mat, [0, y + ry * 0.03, rumpZ], [backTilt, 0, 0],
    { ridge, taperBack: 0.16, flatBottom: 0.72, noise: 0.014 });
  // Ventre
  add(g, rx * 0.88, ry * 0.78, rz * 0.78, mat, [0, y - ry * 0.34, (chestZ + rumpZ) / 2 + rz * 0.04],
    null, { sag: sag * 0.8, noise: 0.014 });
  // Garrot + ligne de dos
  add(g, rx * 0.62, ry * 0.52, rz * 0.42, mat, [0, y + ry * 0.82, chestZ + rz * 0.1],
    [backTilt - 0.12, 0, 0], { ridge: 0.34, noise: 0.012 });
  add(g, rx * 0.7, ry * 0.46, rz * 0.85, mat, [0, y + ry * 0.8, (chestZ + rumpZ) / 2 + rz * 0.08],
    [backTilt, 0, 0], { ridge: 0.4, noise: 0.012 });
  // Muscles longs du dos de chaque cote de la colonne (sillon dorsal)
  for (const s of [-1, 1])
    add(g, rx * 0.34, ry * 0.34, rz * 0.8, mat,
      [s * rx * 0.36, y + ry * 0.86, (chestZ + rumpZ) / 2 + rz * 0.06],
      [backTilt, 0, s * 0.1], { ridge: 0.3, noise: 0.012 });
  for (const s of [-1, 1]) {
    // Omoplate oblique plaquee sur la cage thoracique
    add(g, rx * 0.2, ry * 0.72, rz * 0.34, mat, [s * rx * 0.92, y + ry * 0.18, chestZ + rz * 0.06],
      [0.42, 0, s * 0.12], { noise: 0.014 });
    // Pointe de hanche
    add(g, rx * 0.2, ry * 0.26, rz * 0.2, mat, [s * rx * 0.88, y + ry * 0.62, rumpZ - rz * 0.28],
      [0.2, 0, s * 0.2], { seg: 14, noise: 0.014 });
    // Arcs de cotes a peine visibles sous la peau
    for (let i = 0; i < 3; i++)
      add(g, rx * 0.12, ry * 0.66, rz * 0.09, mat,
        [s * rx * 0.97, y - ry * 0.08, chestZ + rz * (0.34 + i * 0.3)],
        [0.34, 0, s * 0.08], { seg: 10, noise: 0.01 });
    // Epaule / triceps
    add(g, rx * 0.52, ry * 0.78, rz * 0.4, mat, [s * rx * 0.78, y - ry * 0.12, chestZ + rz * 0.02],
      [0.22, 0, s * 0.1], { noise: 0.016 });
    // Cuisse / fesse, le gros muscle vu de derriere en montee
    add(g, rx * 0.58, ry * 0.86, rz * 0.46, mat, [s * rx * 0.76, y - ry * 0.1, rumpZ - rz * 0.02],
      [0.34, 0, s * -0.08], { noise: 0.016 });
    // Flanc / oblique
    add(g, rx * 0.4, ry * 0.62, rz * 0.62, mat, [s * rx * 0.86, y - ry * 0.18, (chestZ + rumpZ) / 2],
      [0, 0, s * 0.06], { noise: 0.016 });
  }
  return rib;
}

// ---------- Constructeurs par espece ----------
const BUILDERS = {
  zebra() {
    const g = new THREE.Group();
    const coat = coatMat('zebra', 1.25, { sheenColor: '#fff4e0', bumpScale: 0.4 });
    const coatNeck = coatMat('zebra', 0.62, { sheenColor: '#fff4e0', bumpScale: 0.4 });
    const coatHead = coatMat('zebra', 0.42, { sheenColor: '#fff4e0', bumpScale: 0.35 });
    const coatLeg = coatMat('zebra', 0.85, { sheenColor: '#fff4e0', bumpScale: 0.4 });
    const dark = M({ color: '#2a2420', roughness: 0.9 });
    const white = M({ color: '#e9e2d2', roughness: 0.95 });
    const muzzleMat = P({ color: '#33291f', roughness: 0.55, sheen: 0.25, sheenColor: '#cbb59a' });
    const wetDark = M({ color: '#17120e', roughness: 0.38 });
    // Corps compact, cou epais, garrot marque
    const chest = quadrupedBody(g, coat, {
      y: 1.32, rx: 0.42, ry: 0.46, rz: 0.95, chestZ: -0.6, rumpZ: 0.66, ridge: 0.2, sag: 0.08,
    });
    // Encolure epaisse et musclee, gorge et trapeze
    const neck = taperedTube([[0, 1.4, -0.66], [0, 1.76, -1.0], [0, 2.0, -1.22]],
      0.32, 0.185, coatNeck, { segs: 24, radial: 20, bulge: 0.14, sx: 0.82 });
    g.add(neck);
    add(g, 0.24, 0.34, 0.4, coat, [0, 1.58, -0.72], [0.65, 0, 0], { ridge: 0.25 });
    add(g, 0.17, 0.3, 0.26, coatNeck, [0, 1.72, -1.06], [0.7, 0, 0]); // gorge
    maneLine(g, [0, 1.78, -0.5], [0, 2.34, -1.14], 26, 0.3, [dark, white], -0.66);
    // Raie dorsale sombre le long de la colonne jusqu'a la queue
    add(g, 0.045, 0.07, 0.92, dark, [0, 1.83, 0.18], [0.03, 0, 0], { seg: 12, noise: 0.02 });
    // Tete longue : front, chanfrein droit, museau sombre, machoire forte
    const head = new THREE.Group(); head.position.set(0, 2.1, -1.32); head.rotation.x = 0.12;
    add(head, 0.165, 0.21, 0.3, coatHead, [0, 0.02, 0.02], null, { taperFront: 0.3, ridge: 0.18 });
    add(head, 0.125, 0.155, 0.36, coatHead, [0, -0.08, -0.3], [0.34, 0, 0], { taperFront: 0.44, ridge: 0.3 });
    add(head, 0.1, 0.115, 0.18, muzzleMat, [0, -0.22, -0.54], [0.34, 0, 0], { taperFront: 0.2 });
    for (const s of [-1, 1]) {
      // Joue / muscle de la machoire
      add(head, 0.085, 0.14, 0.2, coatHead, [s * 0.11, -0.13, -0.06], [0.2, 0, s * 0.15]);
      add(head, 0.06, 0.09, 0.14, coatHead, [s * 0.1, -0.24, -0.3], [0.34, 0, 0]);
    }
    add(head, 0.09, 0.07, 0.16, muzzleMat, [0, -0.33, -0.44], [0.34, 0, 0]); // menton
    nostrils(head, { at: [0, -0.25, -0.68], spread: 0.058, r: 0.034, mat: wetDark, wingMat: muzzleMat, tilt: 0.5 });
    mouth(head, { at: [0, -0.345, -0.58], width: 0.085, mat: wetDark, lipMat: muzzleMat });
    const ears = [];
    for (const s of [-1, 1]) {
      eye(head, { at: [s * 0.14, 0.09, -0.16], r: 0.04, side: s, yaw: 0.92, lidMat: coatHead, browMat: coatHead, lashes: 5 });
      ears.push(ear(head, {
        at: [s * 0.105, 0.27, 0.12], side: s, rx: 0.06, ry: 0.145, mat: coatHead,
        innerMat: M({ color: '#cbb9a4', roughness: 0.95 }), rot: [-0.16, 0, s * -0.36], tuftMat: white,
      }));
    }
    // Toupet entre les oreilles
    maneLine(head, [0, 0.3, 0.16], [0, 0.26, -0.08], 4, 0.16, [dark, white], -0.5);
    g.add(head);
    const legs = [];
    for (const [x, z, ph, front] of [[-0.24, -0.6, 0, true], [0.24, -0.6, Math.PI, true],
      [-0.26, 0.66, Math.PI * 0.92, false], [0.26, 0.66, Math.PI * 1.92, false]]) {
      const L = leg({
        len: 1.18, upperR: front ? 0.125 : 0.155, lowerR: 0.052,
        mat: coatLeg, hoofMat: dark, hoof: 'single', front,
      });
      L.hip.position.set(x, 1.18, z); L.phase = ph; g.add(L.hip); legs.push(L);
      // Chataigne (callosite) face interne, signature des equides
      add(L.hip, 0.02, 0.045, 0.03, dark, [-Math.sign(x) * 0.085, -0.52, 0.05], null, { seg: 8, noise: 0 });
    }
    const tail = tailStrands(0.82, 0.034, coatLeg, dark, 1.2, 10);
    tail.position.set(0, 1.66, 1.04); g.add(tail);
    return { group: g, head, legs, tail, ears, chest, rideY: 2.01, bodyY: 1.32, radius: 0.95, shadowRx: 0.85, shadowRz: 1.5 };
  },

  giraffe() {
    const g = new THREE.Group();
    const coat = coatMat('giraffe', 1.15, { sheenColor: '#ffe9c4', bumpScale: 0.4 });
    const coatNeck = coatMat('giraffe', 1.5, { sheenColor: '#ffe9c4', bumpScale: 0.4 });
    const coatHead = coatMat('giraffe', 0.5, { sheenColor: '#ffe9c4', bumpScale: 0.35 });
    const coatLeg = coatMat('giraffe', 1.6, { sheenColor: '#ffe9c4', bumpScale: 0.4 });
    const cream = M({ color: '#e8d9b0', roughness: 0.92 });
    const dark = M({ color: '#5d3d1e', roughness: 0.92 });
    const muzzleMat = P({ color: '#c9a876', roughness: 0.68, sheen: 0.3, sheenColor: '#f0dcb4' });
    // Epaules tres hautes, dos qui descend vers la croupe
    const chest = quadrupedBody(g, coat, {
      y: 2.3, rx: 0.45, ry: 0.52, rz: 0.96, chestZ: -0.56, rumpZ: 0.7,
      ridge: 0.22, sag: 0.07, backTilt: 0.09,
    });
    add(g, 0.36, 0.44, 0.42, coat, [0, 2.62, -0.6], [0.18, 0, 0], { ridge: 0.3 }); // bosse d'epaule
    // Long cou incline, epais a la base
    const neck = taperedTube([[0, 2.52, -0.6], [0, 3.34, -1.04], [0, 4.1, -1.4]],
      0.29, 0.15, coatNeck, { segs: 32, radial: 20, bulge: 0.07, sx: 0.8 });
    g.add(neck);
    add(g, 0.2, 0.42, 0.34, coatNeck, [0, 2.86, -0.82], [0.62, 0, 0], { ridge: 0.25 });
    maneLine(g, [0, 2.92, -0.44], [0, 4.36, -1.22], 30, 0.2, [dark], -0.52);
    const head = new THREE.Group(); head.position.set(0, 4.24, -1.5); head.rotation.x = 0.1;
    add(head, 0.155, 0.2, 0.27, coatHead, [0, 0.02, 0.02], null, { taperFront: 0.28, ridge: 0.16 });
    add(head, 0.11, 0.14, 0.31, coatHead, [0, -0.08, -0.27], [0.34, 0, 0], { taperFront: 0.42, ridge: 0.28 });
    add(head, 0.098, 0.105, 0.16, muzzleMat, [0, -0.2, -0.47], [0.34, 0, 0], { taperFront: 0.18 });
    for (const s of [-1, 1]) {
      add(head, 0.075, 0.12, 0.17, coatHead, [s * 0.1, -0.12, -0.05], [0.2, 0, s * 0.15]);
    }
    add(head, 0.08, 0.065, 0.14, muzzleMat, [0, -0.3, -0.38], [0.34, 0, 0]);
    nostrils(head, { at: [0, -0.22, -0.6], spread: 0.052, r: 0.03, mat: M({ color: '#3a2a1a', roughness: 0.5 }), wingMat: muzzleMat, tilt: 0.5 });
    mouth(head, { at: [0, -0.31, -0.51], width: 0.08, mat: M({ color: '#4a3420', roughness: 0.6 }), lipMat: muzzleMat });
    add(head, 0.055, 0.045, 0.09, muzzleMat, [0, -0.27, -0.58], [0.7, 0, 0], { seg: 12 }); // levre superieure prehensile
    const ears = [];
    for (const s of [-1, 1]) {
      eye(head, { at: [s * 0.135, 0.07, -0.13], r: 0.044, side: s, yaw: 0.9, lidMat: coatHead, browMat: coatHead, lashes: 7 });
      // Ossicones couverts de peau, bout sombre touffu
      const oss = taperedTube([[s * 0.082, 0.15, 0.05], [s * 0.092, 0.33, 0.085]],
        0.04, 0.032, coatHead, { segs: 8, radial: 12 });
      head.add(oss);
      add(head, 0.055, 0.065, 0.055, dark, [s * 0.095, 0.38, 0.09], null, { seg: 14, noise: 0.05 });
      ears.push(ear(head, {
        at: [s * 0.2, 0.1, 0.08], side: s, rx: 0.085, ry: 0.13, mat: coatHead,
        innerMat: M({ color: '#e2cfa4', roughness: 0.95 }), rot: [-0.1, 0, s * -1.02], tuftMat: cream,
      }));
    }
    // Bosse frontale mediane (male)
    add(head, 0.07, 0.09, 0.1, coatHead, [0, 0.2, -0.1], null, { seg: 14 });
    g.add(head);
    const legs = [];
    for (const [x, z, ph, front] of [[-0.26, -0.56, 0, true], [0.26, -0.56, Math.PI * 0.14, true],
      [-0.27, 0.68, Math.PI, false], [0.27, 0.68, Math.PI * 1.14, false]]) {
      const L = leg({
        len: 2.05, upperR: front ? 0.14 : 0.17, lowerR: 0.058,
        mat: coatLeg, matLower: cream, hoofMat: dark, hoof: 'cloven', front,
      });
      L.hip.position.set(x, 2.05, z); L.phase = ph; g.add(L.hip); legs.push(L);
    }
    const tail = tailStrands(1.08, 0.032, coatLeg, dark, 1.3, 8);
    tail.position.set(0, 2.54, 1.06); g.add(tail);
    return { group: g, head, legs, tail, ears, chest, rideY: 3.05, bodyY: 2.3, radius: 1.0, shadowRx: 0.9, shadowRz: 1.55 };
  },

  elephant() {
    const g = new THREE.Group();
    const skin = coatMat('elephantSkin', 1.1, { uRepeat: 2, sheen: 0.12, sheenColor: '#cfc4b4', bumpScale: 0.9 });
    const skinHead = coatMat('elephantSkin', 0.8, { uRepeat: 2, sheen: 0.12, sheenColor: '#cfc4b4', bumpScale: 0.9 });
    const skinLeg = coatMat('elephantSkin', 0.9, { uRepeat: 2, sheen: 0.1, bumpScale: 0.85 });
    const ivory = P({ color: '#e9dfc8', roughness: 0.38, sheen: 0.2, sheenColor: '#fff6e0' });
    // Masse enorme, dos concave, ventre bas
    const chest = add(g, 0.95, 1.02, 1.45, skin, [0, 2.25, 0.15], null,
      { ridge: 0.06, sag: 0.14, flatBottom: 0.66, taperBack: 0.1, noise: 0.02 });
    add(g, 0.9, 1.0, 0.82, skin, [0, 2.42, -0.82], null, { ridge: 0.08, noise: 0.02 }); // epaules hautes
    add(g, 0.88, 0.94, 0.78, skin, [0, 2.36, 0.98], null, { taperBack: 0.14, noise: 0.02 }); // croupe
    add(g, 0.88, 0.8, 1.12, skin, [0, 1.88, 0.1], null, { sag: 0.12, noise: 0.02 }); // ventre
    // Creux du dos entre epaules et croupe
    add(g, 0.66, 0.5, 0.95, skin, [0, 3.02, 0.12], null, { ridge: 0.12, noise: 0.018 });
    for (const s of [-1, 1]) {
      add(g, 0.42, 0.78, 0.66, skin, [s * 0.72, 2.05, -0.8], [0.14, 0, s * 0.08], { noise: 0.02 });
      add(g, 0.46, 0.84, 0.72, skin, [s * 0.7, 2.08, 0.94], [0.2, 0, s * -0.06], { noise: 0.02 });
      // Pli de peau derriere l'epaule et devant la cuisse
      const fold = new THREE.Mesh(new THREE.TorusGeometry(0.86, 0.07, 10, 36, Math.PI * 1.15), skin);
      fold.position.set(s * 0.18, 2.2, -0.28);
      fold.rotation.set(0, Math.PI / 2, s > 0 ? -0.4 : Math.PI + 0.4);
      fold.scale.set(1, 1.12, 1);
      fold.castShadow = true; fold.receiveShadow = true;
      g.add(fold);
    }
    const head = new THREE.Group(); head.position.set(0, 2.66, -1.62);
    add(head, 0.72, 0.82, 0.68, skinHead, [0, 0, 0], null, { noise: 0.018 });
    for (const s of [-1, 1]) {
      // Double bosse frontale de l'elephant d'Afrique
      add(head, 0.34, 0.42, 0.38, skinHead, [s * 0.3, 0.44, -0.26], null, { noise: 0.018 });
      add(head, 0.31, 0.44, 0.42, skinHead, [s * 0.53, -0.32, -0.18], null, { noise: 0.018 }); // joue
      add(head, 0.2, 0.3, 0.3, skinHead, [s * 0.42, -0.72, -0.3], null, { noise: 0.018 }); // machoire
    }
    add(head, 0.3, 0.24, 0.3, skinHead, [0, -0.86, -0.42], null, { noise: 0.018 }); // menton/bouche
    mouth(head, { at: [0, -0.94, -0.62], width: 0.16, mat: M({ color: '#3d362e', roughness: 0.7 }), curve: 0.2 });
    // Trompe annelée, base epaisse, pointe avec deux "doigts"
    const trunk = new THREE.Group(); trunk.position.set(0, 0.16, -0.56);
    const trunkMesh = taperedTube([[0, 0, 0], [0, -0.6, -0.24], [0.03, -1.26, -0.32], [0.08, -1.8, -0.16], [0.1, -2.06, 0.06]],
      0.28, 0.082, skinHead, { segs: 42, radial: 20, ring: 110, ringAmp: 0.06, taperPow: 0.8, vRepeat: 3 });
    trunk.add(trunkMesh);
    add(trunk, 0.085, 0.14, 0.085, skinHead, [0.1, -2.14, 0.1], [0.5, 0, 0], { seg: 14 });
    add(trunk, 0.05, 0.09, 0.05, skinHead, [0.1, -2.2, -0.02], [-0.6, 0, 0], { seg: 12 });
    head.add(trunk);
    const ears = [];
    for (const s of [-1, 1]) {
      // Defenses courbées, stries longitudinales
      const tusk = taperedTube([[s * 0.34, -0.54, -0.48], [s * 0.45, -0.96, -0.78], [s * 0.51, -1.24, -1.18], [s * 0.53, -1.32, -1.54]],
        0.088, 0.016, ivory, { segs: 28, radial: 14, taperPow: 0.75, cap: true });
      head.add(tusk);
      // Glande temporale : tache sombre derriere l'oeil
      add(head, 0.05, 0.11, 0.09, M({ color: '#554c40', roughness: 0.65 }),
        [s * 0.66, 0.02, -0.2], [0, s * 0.4, 0], { seg: 12, noise: 0.03 });
      eye(head, {
        at: [s * 0.6, 0.2, -0.42], r: 0.055, iris: 'irisDark', side: s, yaw: 1.0,
        lidMat: skinHead, browMat: skinHead, lashes: 6,
      });
      // Grande oreille africaine en eventail, bordee et pliee
      const earG = new THREE.Group(); earG.position.set(s * 0.6, 0.36, 0.3);
      const shape = new THREE.Shape();
      shape.moveTo(0, 0.58);
      shape.bezierCurveTo(s * 0.78, 0.76, s * 1.08, 0.12, s * 0.94, -0.56);
      shape.bezierCurveTo(s * 0.82, -1.14, s * 0.3, -1.38, s * 0.04, -1.08);
      shape.bezierCurveTo(s * -0.14, -0.52, s * -0.1, 0.22, 0, 0.58);
      const geo = new THREE.ExtrudeGeometry(shape, {
        depth: 0.04, bevelEnabled: true, bevelThickness: 0.035, bevelSize: 0.035,
        bevelSegments: 2, curveSegments: 26,
      });
      // Pli : l'oreille se recourbe vers l'arriere sur les bords
      const pos = geo.attributes.position;
      for (let i = 0; i < pos.count; i++) {
        const x = pos.getX(i), y = pos.getY(i);
        pos.setZ(i, pos.getZ(i) + Math.pow(Math.abs(x), 2) * 0.34 + Math.max(0, -y - 0.4) * 0.16);
      }
      geo.computeVertexNormals();
      const earMat = coatMat('elephantSkin', 0.7, { uRepeat: 1, sheen: 0.1, bumpScale: 0.7, tint: '#cbb9a8' });
      earMat.side = THREE.DoubleSide;
      const earMesh = new THREE.Mesh(geo, earMat);
      earMesh.castShadow = true; earMesh.receiveShadow = true;
      earG.add(earMesh);
      // Veines en eventail sur la face interne de l'oreille
      const veinMat = M({ color: '#8a7460', roughness: 0.8 });
      for (let i = 0; i < 5; i++) {
        const a = -0.9 + i * 0.45;
        const vein = taperedTube([[s * 0.06, 0.05, -0.03],
          [s * (0.4 + Math.cos(a) * 0.16), 0.05 + Math.sin(a) * 0.42, 0.05],
          [s * (0.68 + Math.cos(a) * 0.13), 0.02 + Math.sin(a) * 0.68, 0.2]],
          0.016, 0.007, veinMat, { segs: 12, radial: 6, cap: true });
        earG.add(vein);
      }
      earG.rotation.set(0.06, s * 0.52, s * 0.14);
      head.add(earG); ears.push(earG);
    }
    g.add(head);
    const legs = [];
    for (const [x, z, ph, front] of [[-0.58, -0.82, 0, true], [0.58, -0.82, Math.PI, true],
      [-0.6, 0.92, Math.PI * 0.9, false], [0.6, 0.92, Math.PI * 1.9, false]]) {
      const L = leg({
        len: 1.72, upperR: 0.31, lowerR: 0.24, mat: skinLeg, hoofMat: ivory, hoof: 'foot', front,
        nailCount: front ? 4 : 3, foldMat: skinLeg,
      });
      L.hip.position.set(x, 1.72, z); L.phase = ph; g.add(L.hip); legs.push(L);
    }
    const tail = tailStrands(1.3, 0.046, skinLeg, M({ color: '#3d3833', roughness: 1 }), 1.15, 6);
    tail.position.set(0, 2.9, 1.56); g.add(tail);
    return { group: g, head, legs, tail, ears, trunk, chest, rideY: 3.63, bodyY: 2.25, radius: 1.55, shadowRx: 1.5, shadowRz: 2.3 };
  },

  lion() {
    const g = new THREE.Group();
    const fur = coatMat('lionFur', 1.1, { uRepeat: 2, sheenColor: '#ffe2b0' });
    const furHead = coatMat('lionFur', 0.55, { uRepeat: 2, sheenColor: '#ffe2b0' });
    const furLeg = coatMat('lionFur', 0.8, { uRepeat: 2, sheenColor: '#ffe2b0' });
    const pale = M({ color: '#e3c491', roughness: 0.94 });
    const maneMat = coatMat('maneFur', 0.9, { uRepeat: 2, sheen: 0.3, sheenColor: '#d9a860', bumpScale: 0.8 });
    const maneDark = coatMat('maneFur', 0.9, { uRepeat: 2, sheen: 0.25, tint: '#9a7a5c', bumpScale: 0.8 });
    // Poitrine puissante, arriere-train plus fin
    const chest = quadrupedBody(g, fur, {
      y: 1.14, rx: 0.4, ry: 0.44, rz: 0.92, chestZ: -0.56, rumpZ: 0.64, ridge: 0.12, sag: 0.09,
    });
    add(g, 0.38, 0.42, 0.4, fur, [0, 1.22, -0.78], null, { noise: 0.015 }); // cou/poitrail
    add(g, 0.3, 0.3, 0.78, pale, [0, 0.82, 0.02], null, { sag: 0.1, noise: 0.015 }); // ventre pale
    const head = new THREE.Group(); head.position.set(0, 1.44, -1.1);
    // Criniere : coque volumineuse + meche directionnelles en couronne,
    // plus sombre et longue sur les bords, degagee devant la face.
    add(head, 0.52, 0.58, 0.42, maneDark, [0, -0.02, 0.2], null, { noise: 0.05 });
    add(head, 0.44, 0.5, 0.36, maneMat, [0, 0.04, 0.1], null, { noise: 0.05 });
    for (let layer = 0; layer < 3; layer++) {
      const n = 28 - layer * 6, R = 0.57 - layer * 0.1;
      for (let i = 0; i < n; i++) {
        const a = i / n * Math.PI * 2 + layer * 0.26 + (rnd() - 0.5) * 0.1;
        const down = Math.sin(a) < -0.25 ? 1.35 : 1; // meche plus longues sous la gorge
        add(head, 0.085, 0.36 * down - layer * 0.05, 0.07, layer ? maneMat : maneDark,
          [Math.cos(a) * R, Math.sin(a) * R * 1.08, 0.16 + layer * 0.04],
          [0.18, 0, a + Math.PI / 2 + (rnd() - 0.5) * 0.24], { seg: 12, noise: 0.07 });
      }
    }
    add(head, 0.27, 0.29, 0.3, furHead, [0, 0.04, -0.08], null, { noise: 0.015 }); // crane
    for (const s of [-1, 1]) {
      add(head, 0.13, 0.16, 0.18, furHead, [s * 0.17, -0.1, -0.22], null, { noise: 0.015 }); // joue
      add(head, 0.1, 0.11, 0.13, pale, [s * 0.1, -0.17, -0.38], null, { noise: 0.015 }); // babine
    }
    add(head, 0.185, 0.145, 0.2, pale, [0, -0.14, -0.36], null, { noise: 0.015 }); // museau
    add(head, 0.12, 0.09, 0.12, pale, [0, -0.28, -0.38], null, {}); // menton
    add(head, 0.088, 0.052, 0.05, P({ color: '#7a4438', roughness: 0.45, sheen: 0.2 }), [0, -0.045, -0.54], null, { seg: 16 });
    nostrils(head, { at: [0, -0.065, -0.57], spread: 0.042, r: 0.021, mat: M({ color: '#33201a', roughness: 0.5 }), wingMat: null, tilt: 0.6 });
    mouth(head, { at: [0, -0.24, -0.5], width: 0.11, mat: M({ color: '#4a3226', roughness: 0.7 }), curve: 0.55 });
    for (let i = 0; i < 3; i++) // rides du chanfrein
      add(head, 0.11 - i * 0.015, 0.016, 0.03, furHead, [0, 0.02 + i * 0.055, -0.47 + i * 0.03],
        [0.4, 0, 0], { seg: 10, noise: 0 });
    add(head, 0.07, 0.12, 0.06, maneDark, [0, -0.4, -0.34], [0.3, 0, 0], { seg: 10, noise: 0.06 }); // barbiche
    const ears = [];
    for (const s of [-1, 1]) {
      eye(head, {
        at: [s * 0.15, 0.12, -0.31], r: 0.042, iris: 'irisAmber', side: s, yaw: 0.6,
        lidMat: furHead, browMat: furHead, lashes: 4,
      });
      ears.push(ear(head, {
        at: [s * 0.28, 0.36, 0.04], side: s, rx: 0.088, ry: 0.1, mat: furHead,
        innerMat: pale, rot: [-0.12, 0, s * -0.42], tuftMat: pale,
      }));
      whiskers(head, { at: [s * 0.11, -0.15, -0.5], side: s, len: 0.34, n: 5, spread: 0.028 });
    }
    g.add(head);
    const legs = [];
    for (const [x, z, ph, front] of [[-0.24, -0.56, 0, true], [0.24, -0.56, Math.PI * 0.12, true],
      [-0.25, 0.62, Math.PI, false], [0.25, 0.62, Math.PI * 1.12, false]]) {
      const L = leg({
        len: 1.0, upperR: front ? 0.15 : 0.175, lowerR: 0.072,
        mat: furLeg, hoofMat: pale, hoof: 'paw', front,
      });
      L.hip.position.set(x, 1.0, z); L.phase = ph; g.add(L.hip); legs.push(L);
    }
    const tail = tailStrands(0.92, 0.038, furLeg, maneDark, 1.25, 8);
    tail.position.set(0, 1.4, 1.02); g.add(tail);
    return { group: g, head, legs, tail, ears, chest, rideY: 1.79, bodyY: 1.14, radius: 0.92, shadowRx: 0.82, shadowRz: 1.45 };
  },

  buffalo() {
    const g = new THREE.Group();
    const fur = coatMat('buffaloFur', 1.05, { uRepeat: 2, sheen: 0.3, sheenColor: '#c8a878', bumpScale: 0.75 });
    const furHead = coatMat('buffaloFur', 0.55, { uRepeat: 2, sheen: 0.3, bumpScale: 0.75 });
    const furLeg = coatMat('buffaloFur', 0.75, { uRepeat: 2, sheen: 0.28, bumpScale: 0.7 });
    const hornMat = coatMat('horn', 1.6, { uRepeat: 2, sheen: 0.15, bumpScale: 0.6, roughness: 0.72 });
    const hornDark = coatMat('horn', 1.2, { uRepeat: 2, sheen: 0.1, tint: '#8a7a68', bumpScale: 0.8, roughness: 0.85 });
    const noseMat = P({ color: '#2e241c', roughness: 0.32, sheen: 0.3, clearcoat: 0.7, clearcoatRoughness: 0.35 });
    // Masse bossue : garrot enorme, dos qui descend, ventre lourd
    const chest = quadrupedBody(g, fur, {
      y: 1.42, rx: 0.52, ry: 0.56, rz: 1.0, chestZ: -0.58, rumpZ: 0.7,
      ridge: 0.14, sag: 0.13, backTilt: 0.05,
    });
    add(g, 0.46, 0.52, 0.52, fur, [0, 1.72, -0.56], [0.14, 0, 0], { ridge: 0.24, noise: 0.02 }); // bosse
    add(g, 0.3, 0.44, 0.4, fur, [0, 1.34, -0.92], [0.4, 0, 0], { noise: 0.02 }); // encolure courte
    add(g, 0.19, 0.44, 0.34, fur, [0, 1.0, -0.82], [0.24, 0, 0], { noise: 0.04, sag: 0.2 }); // fanon
    for (let i = 0; i < 3; i++) // plis verticaux du fanon
      add(g, 0.035, 0.34 - i * 0.05, 0.07, fur, [(i - 1) * 0.1, 0.96, -0.98 + Math.abs(i - 1) * 0.05],
        [0.24, 0, (i - 1) * 0.16], { seg: 10, noise: 0.05 });
    const head = new THREE.Group(); head.position.set(0, 1.48, -1.2); head.rotation.x = 0.14;
    add(head, 0.335, 0.38, 0.42, furHead, [0, 0, 0], null, { taperFront: 0.25, noise: 0.02 });
    add(head, 0.255, 0.34, 0.37, furHead, [0, -0.19, -0.35], [0.32, 0, 0], { taperFront: 0.36, ridge: 0.22 });
    add(head, 0.21, 0.17, 0.19, noseMat, [0, -0.44, -0.6], [0.32, 0, 0], { taperFront: 0.15 });
    for (const s of [-1, 1]) {
      add(head, 0.14, 0.2, 0.24, furHead, [s * 0.24, -0.22, -0.18], [0.2, 0, s * 0.12], { noise: 0.02 }); // joue
      add(head, 0.1, 0.14, 0.18, furHead, [s * 0.17, -0.42, -0.42], [0.32, 0, 0]);
    }
    add(head, 0.15, 0.1, 0.16, furHead, [0, -0.6, -0.48], [0.32, 0, 0]); // menton
    nostrils(head, { at: [0, -0.47, -0.75], spread: 0.1, r: 0.048, mat: M({ color: '#120d0a', roughness: 0.35 }), wingMat: noseMat, tilt: 0.55 });
    mouth(head, { at: [0, -0.58, -0.66], width: 0.13, mat: M({ color: '#1c140e', roughness: 0.6 }), curve: 0.25 });
    // Casque : base fusionnee rugueuse sur tout le front, cornes qui
    // descendent le long des joues puis remontent en pointe.
    add(head, 0.43, 0.21, 0.32, hornDark, [0, 0.36, -0.02], [0.1, 0, 0], { noise: 0.045 });
    add(head, 0.36, 0.15, 0.26, hornDark, [0, 0.46, 0.04], null, { noise: 0.045 });
    const ears = [];
    for (const s of [-1, 1]) {
      const horn = taperedTube([
        [s * 0.3, 0.38, -0.02], [s * 0.63, 0.32, -0.04], [s * 0.84, 0.1, -0.06],
        [s * 0.88, -0.2, -0.1], [s * 0.82, -0.04, -0.2], [s * 0.74, 0.32, -0.27]],
        0.118, 0.018, hornMat, { segs: 38, radial: 16, taperPow: 0.68, ring: 64, ringAmp: 0.035, cap: true, vRepeat: 2 });
      head.add(horn);
      eye(head, {
        at: [s * 0.275, 0.04, -0.34], r: 0.045, side: s, yaw: 0.85,
        lidMat: furHead, browMat: furHead, lashes: 5,
      });
      ears.push(ear(head, {
        at: [s * 0.47, -0.1, 0.14], side: s, rx: 0.135, ry: 0.09, mat: furHead,
        innerMat: M({ color: '#8a7460', roughness: 0.95 }), rot: [0.15, 0, s * -1.3], tuftMat: furHead,
      }));
    }
    // Touffe frontale emmelee entre les cornes
    for (let i = 0; i < 10; i++) {
      add(head, 0.065, 0.17, 0.055, furHead,
        [(rnd() - 0.5) * 0.52, 0.44 + rnd() * 0.08, -0.18 + (rnd() - 0.5) * 0.2],
        [-0.55 + (rnd() - 0.5) * 0.3, 0, (rnd() - 0.5) * 0.5], { seg: 10, noise: 0.07 });
    }
    // Barbiche sous le menton
    for (let i = 0; i < 5; i++) {
      add(head, 0.05, 0.16, 0.045, furHead,
        [(rnd() - 0.5) * 0.2, -0.72, -0.42 + (rnd() - 0.5) * 0.12],
        [0.3, 0, (rnd() - 0.5) * 0.4], { seg: 10, noise: 0.07 });
    }
    g.add(head);
    const legs = [];
    for (const [x, z, ph, front] of [[-0.3, -0.58, 0, true], [0.3, -0.58, Math.PI, true],
      [-0.31, 0.68, Math.PI * 0.92, false], [0.31, 0.68, Math.PI * 1.92, false]]) {
      const L = leg({
        len: 1.22, upperR: front ? 0.18 : 0.21, lowerR: 0.076,
        mat: furLeg, hoofMat: M({ color: '#241c16', roughness: 0.5 }), hoof: 'cloven', front,
      });
      L.hip.position.set(x, 1.22, z); L.phase = ph; g.add(L.hip); legs.push(L);
    }
    const tail = tailStrands(0.98, 0.04, furLeg, furLeg, 1.25, 8);
    tail.position.set(0, 1.76, 1.08); g.add(tail);
    return { group: g, head, legs, tail, ears, chest, rideY: 2.22, bodyY: 1.42, radius: 1.05, grip: 'horns', shadowRx: 0.98, shadowRz: 1.6 };
  },

  rhino() {
    const g = new THREE.Group();
    const skin = coatMat('rhinoSkin', 1.05, { uRepeat: 2, sheen: 0.1, sheenColor: '#c9c2b2', bumpScale: 1.0 });
    const skinHead = coatMat('rhinoSkin', 0.8, { uRepeat: 2, sheen: 0.1, bumpScale: 1.0 });
    const skinLeg = coatMat('rhinoSkin', 0.85, { uRepeat: 2, sheen: 0.08, bumpScale: 0.95 });
    const hornMat = coatMat('horn', 1.8, { uRepeat: 2, sheen: 0.12, tint: '#d8cbb2', bumpScale: 0.55, roughness: 0.66 });
    // Corps massif, bosse d'epaule, dos creuse, ventre bas
    const chest = add(g, 0.72, 0.78, 1.28, skin, [0, 1.62, 0.1], null,
      { ridge: 0.1, sag: 0.12, flatBottom: 0.64, taperBack: 0.12, noise: 0.02 });
    add(g, 0.68, 0.82, 0.64, skin, [0, 1.78, -0.7], null, { ridge: 0.14, noise: 0.02 });
    add(g, 0.66, 0.74, 0.58, skin, [0, 1.7, 0.84], null, { taperBack: 0.2, noise: 0.02 });
    add(g, 0.64, 0.6, 0.96, skin, [0, 1.3, 0.06], null, { sag: 0.12, noise: 0.02 });
    add(g, 0.5, 0.42, 0.9, skin, [0, 2.24, 0.08], null, { ridge: 0.16, noise: 0.018 });
    for (const s of [-1, 1]) {
      add(g, 0.36, 0.64, 0.56, skin, [s * 0.56, 1.5, -0.68], [0.16, 0, s * 0.08], { noise: 0.02 });
      add(g, 0.4, 0.68, 0.6, skin, [s * 0.54, 1.52, 0.8], [0.22, 0, s * -0.06], { noise: 0.02 });
    }
    // Plis de peau profonds : anneaux partiels derriere l'epaule et la cuisse,
    // avec un bourrelet sombre dans le creux.
    for (const [z, r, y] of [[-0.34, 0.76, 1.66], [0.48, 0.74, 1.64]]) {
      const fold = new THREE.Mesh(new THREE.TorusGeometry(r, 0.075, 12, 42), skin);
      fold.position.set(0, y, z); fold.scale.set(0.93, 1.05, 1);
      fold.castShadow = true; fold.receiveShadow = true; g.add(fold);
      const crease = new THREE.Mesh(new THREE.TorusGeometry(r * 0.99, 0.035, 8, 42),
        M({ color: '#4e4b44', roughness: 1 }));
      crease.position.set(0, y, z + 0.085); crease.scale.set(0.93, 1.05, 1);
      crease.receiveShadow = true; g.add(crease);
    }
    // Grand pli de peau derriere la tete
    const neckFold = new THREE.Mesh(new THREE.TorusGeometry(0.62, 0.09, 10, 36), skin);
    neckFold.position.set(0, 1.78, -1.08); neckFold.scale.set(0.92, 1.08, 1);
    neckFold.castShadow = true; neckFold.receiveShadow = true; g.add(neckFold);
    const head = new THREE.Group(); head.position.set(0, 1.64, -1.52); head.rotation.x = 0.16;
    add(head, 0.42, 0.5, 0.62, skinHead, [0, 0, 0], [0.3, 0, 0], { taperFront: 0.34, noise: 0.02 });
    add(head, 0.3, 0.34, 0.46, skinHead, [0, -0.36, -0.54], [0.4, 0, 0], { taperFront: 0.42, ridge: 0.2 });
    add(head, 0.2, 0.15, 0.18, M({ color: '#6b675e', roughness: 0.8 }), [0, -0.66, -0.8], [0.4, 0, 0]);
    for (const s of [-1, 1]) {
      add(head, 0.16, 0.24, 0.3, skinHead, [s * 0.3, -0.28, -0.24], [0.3, 0, s * 0.1], { noise: 0.02 });
    }
    nostrils(head, { at: [0, -0.54, -0.9], spread: 0.13, r: 0.052, mat: M({ color: '#2c2a26', roughness: 0.55 }), wingMat: skinHead, tilt: 0.55 });
    mouth(head, { at: [0, -0.74, -0.82], width: 0.14, mat: M({ color: '#3a3833', roughness: 0.7 }), curve: 0.2 });
    // Levre superieure pointue prehensile (rhino noir)
    cone(head, 0.075, 0.22, M({ color: '#6b675e', roughness: 0.75 }), [0, -0.7, -0.94], [-2.25, 0, 0], 12);
    // Deux cornes de keratine, la grande courbée en arriere, anneaux visibles
    const horn1 = taperedTube([[0, -0.1, -0.74], [0, 0.4, -0.84], [0, 0.86, -0.72], [0, 1.16, -0.48]],
      0.145, 0.015, hornMat, { segs: 32, radial: 18, taperPow: 0.72, ring: 52, ringAmp: 0.03, cap: true, vRepeat: 2 });
    const horn2 = taperedTube([[0, 0.34, -0.32], [0, 0.68, -0.37], [0, 0.92, -0.26]],
      0.098, 0.013, hornMat, { segs: 24, radial: 16, taperPow: 0.72, ring: 40, ringAmp: 0.03, cap: true, vRepeat: 2 });
    head.add(horn1, horn2);
    // Base rugueuse des cornes
    add(head, 0.17, 0.13, 0.2, skinHead, [0, -0.12, -0.72], [0.4, 0, 0], { noise: 0.04 });
    const ears = [];
    for (const s of [-1, 1]) {
      eye(head, {
        at: [s * 0.37, 0.12, -0.3], r: 0.042, iris: 'irisDark', side: s, yaw: 0.95,
        lidMat: skinHead, browMat: skinHead, lashes: 4,
      });
      ears.push(ear(head, {
        at: [s * 0.34, 0.54, 0.24], side: s, rx: 0.11, ry: 0.2, mat: skinHead,
        innerMat: M({ color: '#9a8f80', roughness: 0.95 }), rot: [-0.2, 0, s * -0.52], tuftMat: skinHead,
      }));
    }
    g.add(head);
    const legs = [];
    for (const [x, z, ph, front] of [[-0.44, -0.7, 0, true], [0.44, -0.7, Math.PI, true],
      [-0.46, 0.8, Math.PI * 0.9, false], [0.46, 0.8, Math.PI * 1.9, false]]) {
      const L = leg({
        len: 1.32, upperR: 0.27, lowerR: 0.195, mat: skinLeg, hoofMat: hornMat, hoof: 'foot', front,
        nailCount: 3, foldMat: skinLeg,
      });
      L.hip.position.set(x, 1.32, z); L.phase = ph; g.add(L.hip); legs.push(L);
    }
    const tail = tailStrands(0.88, 0.04, skinLeg, M({ color: '#3d3a34', roughness: 1 }), 1.05, 6);
    tail.position.set(0, 2.08, 1.34); g.add(tail);
    return { group: g, head, legs, tail, ears, chest, rideY: 2.78, bodyY: 1.62, radius: 1.3, grip: 'horns', shadowRx: 1.22, shadowRz: 1.95 };
  },

  ostrich() {
    const g = new THREE.Group();
    const feather = coatMat('feather', 1.1, { uRepeat: 2, sheen: 0.35, sheenColor: '#9aa4b8', bumpScale: 0.85 });
    const featherLeg = coatMat('feather', 0.8, { uRepeat: 2, sheen: 0.3, bumpScale: 0.85 });
    const white = P({ color: '#f0ead9', roughness: 0.92, sheen: 0.5, sheenColor: '#ffffff' });
    const skinPink = coatMat('ostrichSkin', 2.2, { uRepeat: 2, sheen: 0.18, sheenColor: '#e8c8b0', bumpScale: 0.5, roughness: 0.9 });
    const skinLeg = coatMat('ostrichSkin', 1.4, { uRepeat: 2, sheen: 0.15, bumpScale: 0.5, roughness: 0.9 });
    // Corps ovale incline, poitrine devant, dos arrondi emplume
    const chest = add(g, 0.44, 0.5, 0.72, feather, [0, 1.62, 0.12], [-0.16, 0, 0],
      { taperBack: 0.2, ridge: 0.1, noise: 0.03 });
    add(g, 0.38, 0.42, 0.44, feather, [0, 1.56, -0.34], [-0.1, 0, 0], { noise: 0.03 });
    add(g, 0.36, 0.34, 0.58, feather, [0, 1.38, 0.18], null, { sag: 0.12, noise: 0.03 });
    // Couches de plumes directionnelles sur le dos et les flancs
    for (let i = 0; i < 52; i++) {
      const a = (rnd() - 0.5) * 2.4; // surtout dos et flancs
      const zz = -0.42 + rnd() * 1.05;
      const taper = 1 - Math.abs(zz - 0.1) * 0.32;
      add(g, 0.085, 0.21, 0.04, feather,
        [Math.sin(a) * 0.42 * taper, 1.62 + Math.cos(a) * 0.46 * taper, zz + 0.12],
        [0.78, 0, Math.sin(a) * -0.55], { seg: 10, noise: 0.05 });
    }
    // Ailes : epaules emplumees + remiges blanches en eventail
    const wings = [];
    for (const s of [-1, 1]) {
      const wing = new THREE.Group(); wing.position.set(s * 0.38, 1.82, -0.08);
      add(wing, 0.13, 0.3, 0.42, feather, [s * 0.05, -0.08, 0.08], [0.35, 0, s * 0.18], { noise: 0.04 });
      for (let i = 0; i < 10; i++) {
        add(wing, 0.042, 0.38 - i * 0.016, 0.1, i > 4 ? white : feather,
          [s * 0.09, -0.2 - i * 0.032, -0.24 + i * 0.095],
          [0.92, 0, s * (0.3 - i * 0.02)], { seg: 10, noise: 0.04 });
      }
      g.add(wing); wings.push(wing);
    }
    // Queue en panache blanc
    for (let i = 0; i < 11; i++) {
      const a = (i / 10 - 0.5) * 1.5;
      add(g, 0.05, 0.32, 0.085, white,
        [Math.sin(a) * 0.3, 1.94 + Math.cos(a) * 0.1, 0.84],
        [-0.98, 0, a * 0.85], { seg: 10, noise: 0.05 });
    }
    // Long cou nu rose, anneaux fins, base emplumee
    const neck = taperedTube([[0, 1.84, -0.4], [0, 2.48, -0.64], [0, 3.04, -0.77]],
      0.14, 0.088, skinPink, { segs: 28, radial: 16, ring: 90, ringAmp: 0.03, vRepeat: 2 });
    g.add(neck);
    add(g, 0.2, 0.3, 0.26, feather, [0, 1.92, -0.42], [0.5, 0, 0], { noise: 0.04 });
    for (let i = 0; i < 12; i++) { // col de duvet blanc a la base du cou
      const a = i / 12 * Math.PI * 2;
      add(g, 0.035, 0.11, 0.035, white,
        [Math.cos(a) * 0.15, 2.02 + Math.sin(a) * 0.03, -0.48 + Math.sin(a) * 0.13],
        [Math.sin(a) * 0.6, 0, Math.cos(a) * -0.6], { seg: 8, noise: 0.05 });
    }
    const head = new THREE.Group(); head.position.set(0, 3.18, -0.82); head.rotation.x = 0.08;
    add(head, 0.128, 0.145, 0.2, skinPink, [0, 0, 0], null, { taperFront: 0.3 });
    add(head, 0.1, 0.09, 0.13, skinPink, [0, -0.09, -0.08], null, {}); // gorge
    // Bec plat et large, pointe claire
    const beakMat = P({ color: '#d8c9a8', roughness: 0.5, sheen: 0.2 });
    add(head, 0.088, 0.037, 0.2, beakMat, [0, -0.012, -0.25], [0.1, 0, 0], { seg: 16, taperFront: 0.58 });
    add(head, 0.045, 0.028, 0.07, M({ color: '#a8906c', roughness: 0.45 }), [0, -0.03, -0.43], [0.35, 0, 0], { seg: 10 }); // pointe du bec
    add(head, 0.078, 0.027, 0.17, M({ color: '#c4b28e', roughness: 0.58 }), [0, -0.068, -0.22], [0.14, 0, 0], { seg: 14, taperFront: 0.58 });
    nostrils(head, { at: [0, 0.018, -0.31], spread: 0.034, r: 0.015, mat: M({ color: '#6e5a44', roughness: 0.6 }), wingMat: beakMat, tilt: 0.9 });
    const ears = [];
    for (const s of [-1, 1]) {
      eye(head, {
        at: [s * 0.095, 0.048, -0.06], r: 0.045, iris: 'irisDark', side: s, yaw: 0.95,
        lidMat: skinPink, browMat: skinPink, lashes: 8,
      });
      // Conduit auditif derriere l'oeil (pas de pavillon chez l'autruche)
      add(head, 0.035, 0.05, 0.05, skinPink, [s * 0.115, -0.02, 0.08], null, { seg: 12 });
    }
    for (let i = 0; i < 7; i++) {
      add(head, 0.028, 0.075, 0.028, white,
        [(rnd() - 0.5) * 0.1, 0.135, (rnd() - 0.5) * 0.12],
        [(rnd() - 0.5) * 0.5, 0, (rnd() - 0.5) * 0.5], { seg: 8, noise: 0.05 });
    }
    g.add(head);
    const legs = [];
    for (const [x, ph] of [[-0.2, 0], [0.2, Math.PI]]) {
      const L = leg({
        len: 1.42, upperR: 0.185, lowerR: 0.047, mat: featherLeg, matLower: skinLeg,
        hoofMat: skinLeg, hoof: 'toes', front: false, featherMat: feather,
      });
      L.hip.position.set(x, 1.42, 0.05); L.phase = ph; g.add(L.hip); legs.push(L);
    }
    return { group: g, head, legs, tail: null, ears, wings, chest, rideY: 2.33, bodyY: 1.62, radius: 0.72, biped: true, shadowRx: 0.72, shadowRz: 1.05 };
  },

  crocodile() {
    const g = new THREE.Group();
    const scales = coatMat('croc', 1.25, { sheen: 0.35, sheenColor: '#b8c898', bumpScale: 1.1, roughness: 0.85 });
    const scalesHead = coatMat('croc', 0.8, { sheen: 0.35, bumpScale: 1.1, roughness: 0.85 });
    const bellyMat = M({ color: '#cfc39a', roughness: 0.85 });
    const toothMat = P({ color: '#efe6cc', roughness: 0.32, sheen: 0.2 });
    // Corps bas et long, dos cuirasse, ventre clair
    const chest = add(g, 0.52, 0.4, 1.25, scales, [0, 0.62, 0.25], null,
      { taperBack: 0.3, flatBottom: 0.55, ridge: 0.08, noise: 0.015 });
    add(g, 0.47, 0.34, 0.6, scales, [0, 0.66, -0.62], null, { taperFront: 0.2, noise: 0.015 }); // epaules
    add(g, 0.46, 0.3, 1.05, bellyMat, [0, 0.4, 0.2], null, { flatBottom: 0.5 });
    for (const s of [-1, 1]) {
      add(g, 0.24, 0.3, 0.44, scales, [s * 0.42, 0.58, -0.5], [0.2, 0, s * 0.3], { noise: 0.02 });
      add(g, 0.26, 0.32, 0.48, scales, [s * 0.42, 0.58, 0.82], [0.24, 0, s * -0.28], { noise: 0.02 });
    }
    // Osteodermes : deux rangees de plaques carenees sur le dos
    for (let i = 0; i < 14; i++) {
      const t = i / 13, z = -0.78 + t * 2.35;
      const size = 0.115 * (1 - Math.abs(t - 0.32) * 0.85);
      const y = 1.0 - Math.max(0, t - 0.55) * 0.5;
      for (const s of [-1, 1]) {
        const spike = cone(g, size * 0.62, size * 1.55, scales,
          [s * 0.16 * (1 - t * 0.45), y, z], [0.38, 0, s * 0.14], 6);
        spike.scale.x = 0.55;
        const outer = cone(g, size * 0.45, size * 1.0, scales, // rangee externe plus basse
          [s * 0.34 * (1 - t * 0.4), y - 0.13, z + 0.05], [0.38, 0, s * 0.34], 6);
        outer.scale.x = 0.55;
      }
      if (i % 2 === 0) {
        const mid = cone(g, size * 0.5, size * 1.25, scales, [0, y + 0.015, z + 0.08], [0.38, 0, 0], 6);
        mid.scale.x = 0.55;
      }
    }
    // Queue musclee comprimee lateralement, crete haute qui ondule
    const tail = new THREE.Group(); tail.position.set(0, 0.64, 1.32);
    const tailMesh = taperedTube([[0, 0, 0], [0.05, -0.07, 0.85], [-0.04, -0.11, 1.65], [0.03, -0.09, 2.35]],
      0.35, 0.032, scales, { segs: 38, radial: 18, taperPow: 0.85, sx: 0.72, sy: 1.28, vRepeat: 2, cap: true });
    tail.add(tailMesh);
    for (let i = 0; i < 12; i++) {
      const t = i / 11;
      const spike = cone(tail, 0.06 * (1 - t * 0.6), 0.22 * (1 - t * 0.55), scales,
        [Math.sin(t * 5) * 0.04, 0.36 - t * 0.22, 0.14 + t * 2.08], [0.42, 0, 0], 6);
      spike.scale.x = 0.5;
    }
    g.add(tail);
    const head = new THREE.Group(); head.position.set(0, 0.72, -1.05);
    add(head, 0.42, 0.3, 0.55, scalesHead, [0, 0, 0], null, { taperFront: 0.3, flatBottom: 0.6, noise: 0.015 });
    for (const s of [-1, 1]) {
      // Muscles de la machoire, enormes chez le croco
      add(head, 0.17, 0.22, 0.34, scalesHead, [s * 0.34, -0.08, 0.18], [0, 0, s * 0.14], { noise: 0.02 });
      // Bourrelet oculaire + oeil dore a pupille verticale (iris peint)
      add(head, 0.14, 0.12, 0.17, scalesHead, [s * 0.24, 0.25, -0.1], null, { seg: 16, noise: 0.02 });
      eye(head, {
        at: [s * 0.24, 0.31, -0.13], r: 0.052, iris: 'irisCroc', side: s, yaw: 0.72,
        lidMat: scalesHead, browMat: scalesHead, lashes: 0,
      });
    }
    // Museau large et plat, narines sur le dessus au bout
    add(head, 0.34, 0.17, 0.64, scalesHead, [0, 0.03, -0.64], null,
      { taperFront: 0.36, flatBottom: 0.45, ridge: 0.14, noise: 0.012 });
    add(head, 0.2, 0.1, 0.24, scalesHead, [0, 0.13, -1.08], null, { seg: 16, noise: 0.015 });
    nostrils(head, { at: [0, 0.2, -1.16], spread: 0.085, r: 0.036, mat: M({ color: '#22291a', roughness: 0.55 }), wingMat: scalesHead, tilt: 1.15 });
    add(head, 0.3, 0.14, 0.2, bellyMat, [0, -0.3, 0.22], [0.3, 0, 0], { seg: 14 }); // pli de gorge
    const jaw = new THREE.Group(); jaw.position.set(0, -0.15, -0.08);
    add(jaw, 0.3, 0.11, 0.68, bellyMat, [0, -0.03, -0.54], null, { taperFront: 0.42, flatBottom: 0.5 });
    add(jaw, 0.24, 0.09, 0.4, scalesHead, [0, -0.09, -0.3], null, { taperFront: 0.3 });
    head.add(jaw);
    // Dents coniques irregulieres, crocs plus grands, visibles bouche fermee
    for (let i = 0; i < 10; i++) {
      const t = i / 9, z = -0.24 - t * 0.92, wdt = 0.31 - t * 0.14;
      const fang = i === 2 || i === 7;
      for (const s of [-1, 1]) {
        cone(head, 0.027, fang ? 0.17 : 0.1 + (i % 3) * 0.018, toothMat,
          [s * wdt, -0.15, z], [Math.PI + 0.12, 0, s * 0.1], 7);
        cone(jaw, 0.023, fang ? 0.14 : 0.085, toothMat,
          [s * (wdt - 0.04), 0.035, z - 0.05], [-0.1, 0, s * -0.08], 7);
      }
    }
    g.add(head);
    const legs = [];
    for (const [x, z, ph, front] of [[-0.5, -0.52, 0, true], [0.5, -0.52, Math.PI, true],
      [-0.52, 0.82, Math.PI * 0.85, false], [0.52, 0.82, Math.PI * 1.85, false]]) {
      const L = leg({
        len: 0.62, upperR: 0.17, lowerR: 0.1, mat: scales, hoofMat: toothMat, hoof: 'croc', front,
      });
      L.hip.position.set(x, 0.66, z);
      L.hip.rotation.z = Math.sign(x) * 0.48; // pattes ecartées, posture reptilienne
      L.phase = ph; g.add(L.hip); legs.push(L);
    }
    return { group: g, head, legs, tail, ears: [], jaw, chest, rideY: 1.20, bodyY: 0.62, radius: 1.25, low: true, shadowRx: 0.95, shadowRz: 2.2 };
  },
};

// rarity/zone (distance d'apparition en m)/zooValue (pieces)/visitors :
// metadonnees zoo. enclosureScale = taille relative d'enclos conseillee.
// variants = teintes multiplicatives appliquees seulement si demandees
// (createAnimal(sp, seed, { variant: 1 })) : zero cout en troupeau normal.
export const SPECIES = {
  zebra:     { name: 'Zèbre',     speed: 13.5, anger: 9,  turn: 1.5,  coins: 3,
    rarity: 'commun', zone: 0, zooValue: 120, visitors: 6, enclosureScale: 1,
    variants: [{ name: 'Classique', tint: '#ffffff' }, { name: 'Doré', tint: '#f0d9ac' }, { name: 'Sombre', tint: '#b8a894' }] },
  giraffe:   { name: 'Girafe',    speed: 12.5, anger: 10, turn: 1.0,  coins: 5,
    rarity: 'rare', zone: 1000, zooValue: 420, visitors: 16, enclosureScale: 1.6,
    variants: [{ name: 'Classique', tint: '#ffffff' }, { name: 'Claire', tint: '#f6e3bc' }, { name: 'Foncée', tint: '#c9a075' }] },
  elephant:  { name: 'Éléphant',  speed: 10.5, anger: 7,  turn: 0.75, coins: 8, smash: true,
    rarity: 'rare', zone: 0, zooValue: 650, visitors: 24, enclosureScale: 2.2,
    variants: [{ name: 'Classique', tint: '#ffffff' }, { name: 'Boue rouge', tint: '#d8a98c' }, { name: 'Gris clair', tint: '#e2ded2' }] },
  lion:      { name: 'Lion',      speed: 15,   anger: 6,  turn: 1.6,  coins: 9,
    rarity: 'épique', zone: 1000, zooValue: 800, visitors: 30, enclosureScale: 1.4,
    variants: [{ name: 'Classique', tint: '#ffffff' }, { name: 'Crinière noire', tint: '#c8a888' }, { name: 'Blanc', tint: '#f4ecd8' }] },
  buffalo:   { name: 'Buffle',    speed: 11.5, anger: 13, turn: 0.95, coins: 4,
    rarity: 'commun', zone: 0, zooValue: 160, visitors: 8, enclosureScale: 1.2,
    variants: [{ name: 'Classique', tint: '#ffffff' }, { name: 'Roux', tint: '#e0b490' }, { name: 'Noir', tint: '#9a8d80' }] },
  rhino:     { name: 'Rhinocéros',speed: 12,   anger: 8,  turn: 0.8,  coins: 8, smash: true,
    rarity: 'épique', zone: 2000, zooValue: 950, visitors: 34, enclosureScale: 1.9,
    variants: [{ name: 'Classique', tint: '#ffffff' }, { name: 'Boue claire', tint: '#ddd2ba' }] },
  ostrich:   { name: 'Autruche',  speed: 16.5, anger: 8,  turn: 1.35, coins: 6,
    rarity: 'commun', zone: 0, zooValue: 200, visitors: 10, enclosureScale: 1.1,
    variants: [{ name: 'Classique', tint: '#ffffff' }, { name: 'Grise', tint: '#cfd4da' }] },
  crocodile: { name: 'Crocodile', speed: 11,   anger: 7,  turn: 1.1,  coins: 7,
    rarity: 'légendaire', zone: 2000, zooValue: 560, visitors: 20, enclosureScale: 1.7,
    variants: [{ name: 'Classique', tint: '#ffffff' }, { name: 'Albino', tint: '#efe3c2' }, { name: 'Sombre', tint: '#a8b096' }] },
};

// Ancrage cavalier par espece, en coordonnees locales de l'animal
// (avant = -Z, sol y=0). saddleY = surface du dos a l'endroit de l'assise,
// riderY = origine conseillee du cavalier (= rideY historique, inchange),
// saddleZ/saddleX = decalage longitudinal/lateral de l'assise,
// legSpread = demi-ecart des jambes pour passer le ventre sans le traverser,
// backHalfWidth = demi-largeur du dos, scale = echelle conseillee du cavalier,
// grip/gripPoint = ou les mains se posent, clearance = hauteur de groupe
// minimale au galop pour que sabots/tronc ne traversent pas le sol.
export const RIDE_ANCHORS = {
  zebra:     { saddleY: 1.88, riderY: 2.01, saddleZ: 0.1, saddleX: 0, legSpread: 0.45, backHalfWidth: 0.42, scale: 1.0,  grip: 'back',  gripPoint: [0, 1.98, -0.92], clearance: 0.07 },
  giraffe:   { saddleY: 2.94, riderY: 3.05, saddleZ: 0.22,  saddleX: 0, legSpread: 0.48, backHalfWidth: 0.45, scale: 1.02, grip: 'back',  gripPoint: [0, 3.15, -0.82], clearance: 0.08 },
  elephant:  { saddleY: 3.5, riderY: 3.63, saddleZ: 0.12,  saddleX: 0, legSpread: 1.00, backHalfWidth: 0.95, scale: 1.18, grip: 'back',  gripPoint: [0, 3.30, -1.25], clearance: 0.13 },
  lion:      { saddleY: 1.68, riderY: 1.79, saddleZ: 0.2,  saddleX: 0, legSpread: 0.43, backHalfWidth: 0.40, scale: 0.98, grip: 'mane',  gripPoint: [0, 1.58, -0.82], clearance: 0.07 },
  buffalo:   { saddleY: 2.11, riderY: 2.22, saddleZ: 0.2,  saddleX: 0, legSpread: 0.56, backHalfWidth: 0.52, scale: 1.05, grip: 'horns', gripPoint: [0, 1.92, -1.38], clearance: 0.08 },
  rhino:     { saddleY: 2.64, riderY: 2.78, saddleZ: 0.12,  saddleX: 0, legSpread: 0.76, backHalfWidth: 0.72, scale: 1.10, grip: 'horns', gripPoint: [0, 2.05, -2.05], clearance: 0.10 },
  ostrich:   { saddleY: 2.19, riderY: 2.33, saddleZ: 0.2,  saddleX: 0, legSpread: 0.47, backHalfWidth: 0.44, scale: 0.95, grip: 'back',  gripPoint: [0, 2.35, -0.58], clearance: 0.07 },
  crocodile: { saddleY: 1.07, riderY: 1.2, saddleZ: 0.05,  saddleX: 0, legSpread: 0.56, backHalfWidth: 0.52, scale: 0.92, grip: 'back',  gripPoint: [0, 0.98, -0.85], clearance: 0.06 },
};

// Fusionne les petites pieces statiques d'un meme parent et d'un meme
// materiau (dents, meche, cretes, sous-parties de pattes...) en un seul
// mesh : le detail reste, les draw calls chutent. Les grosses pieces
// (corps, cou) gardent leurs geometries partagees, et chaque noeud anime
// (hanche, genou, tete, queue, oreille) reste independant.
function mergeStatic(node, keep) {
  for (const child of [...node.children]) {
    if (!child.isMesh) mergeStatic(child, keep);
  }
  const byMat = new Map();
  for (const child of node.children) {
    if (!child.isMesh || keep.has(child)) continue;
    const geo = child.geometry;
    if (!geo.boundingSphere) geo.computeBoundingSphere();
    if (geo.boundingSphere.radius > 0.62) continue;
    if (!byMat.has(child.material)) byMat.set(child.material, []);
    byMat.get(child.material).push(child);
  }
  for (const [mat, meshes] of byMat) {
    if (meshes.length < 2) continue;
    const geos = meshes.map(m => {
      m.updateMatrix();
      const g = m.geometry.clone();
      return g.applyMatrix4(m.matrix);
    });
    const merged = mergeGeometries(geos, false);
    if (!merged) continue;
    const mesh = new THREE.Mesh(merged, mat);
    mesh.castShadow = meshes.some(m => m.castShadow);
    mesh.receiveShadow = true;
    for (const m of meshes) node.remove(m);
    node.add(mesh);
  }
}

export function createAnimal(species, seed = 1, opts = {}) {
  setSeed(seed * 7919 + species.length * 131);
  const built = BUILDERS[species]();
  // Variante couleur zoo : clone les materiaux de CET animal seulement.
  const variant = SPECIES[species].variants?.[opts.variant || 0];
  if (variant && variant.tint !== '#ffffff') {
    const tint = new THREE.Color(variant.tint), clones = new Map();
    built.group.traverse(o => {
      if (!o.isMesh || o.material === glintMat || o.material === corneaMat) return;
      if (!clones.has(o.material)) {
        const c = o.material.clone();
        if (c.color) c.color.multiply(tint);
        clones.set(o.material, c);
      }
      o.material = clones.get(o.material);
    });
    built.variant = variant.name;
  }
  mergeStatic(built.group, new Set([built.chest]));
  // Ombre de contact douce, dans le groupe : elle suit l'animal mais
  // animateAnimal la garde collee au sol malgre les rebonds du corps.
  const shadow = contactShadow(built.shadowRx || built.radius * 0.8,
    built.shadowRz || built.radius * 1.15, built.radius * 0.12);
  built.group.add(shadow);
  built.contactShadow = shadow;
  built.species = species;
  built.info = SPECIES[species];
  built.anchor = RIDE_ANCHORS[species]; // ancrage cavalier (voir RIDE_ANCHORS)
  built.saddle = built.anchor;         // alias explicite pour l'agent physique
  built.zoo = { rarity: built.info.rarity, zone: built.info.zone,
    zooValue: built.info.zooValue, visitors: built.info.visitors,
    enclosureScale: built.info.enclosureScale, name: built.info.name };
  built.phase = rnd() * 10;
  return built;
}

// Rotation de repos capturee au premier appel (tete, oreilles, queue...),
// pour animer autour de la pose construite sans l'ecraser.
function baseRot(obj) {
  if (!obj.userData.baseRot) obj.userData.baseRot = obj.rotation.clone();
  return obj.userData.baseRot;
}

// Animation de course : galop avec suspension, pli des articulations,
// tete qui contre-balance, oreilles/queue/criniere en retard, respiration.
// anger01 : 0 calme -> 1 furieux (secousses, cabrage, tete basse, oreilles couchees).
export function animateAnimal(a, t, speed01, anger01 = 0, ridden = false) {
  const f = (a.biped ? 7.2 : a.species === 'elephant' || a.species === 'rhino' ? 4.4 : 5.6)
    * (0.55 + speed01 * 0.75);
  const ph = t * f + a.phase;
  const amp = 0.35 + speed01 * 0.65;
  const heavy = a.species === 'elephant' || a.species === 'rhino' || a.species === 'buffalo';
  for (const L of a.legs) {
    const p = ph + L.phase;
    if (a.biped) {
      L.hip.rotation.x = Math.sin(p) * 0.85 * amp;
      L.knee.rotation.x = Math.max(0, -Math.sin(p - 0.6)) * 1.15 * amp;
      if (L.ankle) L.ankle.rotation.x = -Math.sin(p - 0.4) * 0.5 * amp;
    } else if (a.low) {
      // Croco : pattes ecartées, grand balancement lateral du corps
      L.hip.rotation.x = Math.sin(p) * 0.5 * amp;
      L.knee.rotation.x = Math.max(0, Math.sin(p - 0.9)) * 0.55 * amp + 0.22;
      if (L.ankle) L.ankle.rotation.x = Math.sin(p - 1.4) * 0.3 * amp;
    } else {
      L.hip.rotation.x = Math.sin(p) * (heavy ? 0.4 : 0.54) * amp;
      L.knee.rotation.x = Math.max(0, Math.sin(p - 0.9)) * (heavy ? 0.62 : 0.95) * amp + 0.05;
      // Boulet : flechit sous la charge, se tend a la poussee
      if (L.ankle) L.ankle.rotation.x = Math.sin(p - 1.7) * 0.34 * amp - 0.06;
    }
  }
  // Rebond du corps avec phase de suspension au galop
  const bob = a.low ? Math.abs(Math.sin(ph * 0.5)) * 0.03
    : Math.pow(Math.abs(Math.sin(ph * (a.biped ? 1 : 0.5))), 1.35) * (heavy ? 0.055 : 0.1) * amp;
  a.group.position.y = (a.anchor?.clearance ?? 0.05) + bob; // sabots jamais sous le sol
  a.group.rotation.z = Math.sin(ph * 0.5) * (a.low ? 0.05 : 0.022) * amp
    + (anger01 > 0.75 ? Math.sin(t * 26) * 0.03 * anger01 : 0);
  a.group.rotation.x = Math.sin(ph * 0.5 + 1.2) * (heavy || a.low ? 0.016 : 0.03) * amp - anger01 * anger01 * 0.14;
  // Ombre de contact : reste au sol, s'attenue et grandit quand le corps monte
  if (a.contactShadow) {
    const cs = a.contactShadow, [bx, bz] = cs.userData.baseScale;
    cs.position.y = -0.03 - bob;
    const spread = 1 + bob * 1.1;
    cs.scale.set(bx * spread, bz * spread, 1);
  }
  // Respiration visible surtout a basse vitesse
  if (a.chest) {
    if (!a.chest.userData.baseScale) a.chest.userData.baseScale = a.chest.scale.clone();
    const bs = a.chest.userData.baseScale;
    const br = 1 + Math.sin(t * (1.6 + speed01 * 5.5) + a.phase) * 0.016 * (1.25 - speed01 * 0.7);
    a.chest.scale.set(bs.x * br, bs.y * (2 - br), bs.z);
  }
  if (a.head) {
    const b = baseRot(a.head);
    a.head.rotation.x = b.x + Math.sin(ph * 0.5 + 0.6) * 0.07 * amp + anger01 * 0.34
      + (anger01 > 0.6 ? Math.sin(t * 17) * 0.09 * anger01 : 0);
    a.head.rotation.y = b.y + (anger01 > 0.5 ? Math.sin(t * 11) * 0.22 * anger01
      : Math.sin(t * 0.7 + a.phase) * 0.05);
    a.head.rotation.z = b.z + (anger01 > 0.65 ? Math.sin(t * 21) * 0.1 * anger01 : 0);
  }
  if (a.tail) {
    const b = baseRot(a.tail);
    const croc = a.species === 'crocodile';
    a.tail.rotation.y = b.y + Math.sin(t * (croc ? f * 0.5 : 3.2) + a.phase) * (croc ? 0.36 : 0.42) * amp;
    a.tail.rotation.x = b.x + Math.sin(ph * 0.5 - 0.5) * 0.13 * amp - anger01 * 0.3;
  }
  if (a.ears) for (let i = 0; i < a.ears.length; i++) {
    const e = a.ears[i], b = baseRot(e);
    const flap = a.species === 'elephant' ? 0.3 : 0.15;
    e.rotation.x = b.x + Math.sin(ph + i * 2.4) * flap * amp - anger01 * 0.5;
    e.rotation.z = b.z + Math.sin(t * 2.3 + i * 3.1 + a.phase) * 0.05;
  }
  if (a.wings) for (let i = 0; i < a.wings.length; i++) {
    const b = baseRot(a.wings[i]);
    a.wings[i].rotation.z = b.z + (i === 0 ? -1 : 1) * (0.1 + Math.sin(ph) * 0.3 * amp + anger01 * 0.5);
  }
  if (a.trunk) {
    const b = baseRot(a.trunk);
    a.trunk.rotation.x = b.x + Math.sin(ph * 0.5 + 0.4) * 0.17 * amp - anger01 * 0.5;
    a.trunk.rotation.z = b.z + Math.sin(t * 2.1 + a.phase) * 0.15;
  }
  if (a.jaw) {
    const b = baseRot(a.jaw);
    a.jaw.rotation.x = b.x + 0.04 + Math.max(0, Math.sin(t * 1.7 + a.phase)) * 0.1 + anger01 * 0.42;
  }
  return ph;
}

// Animation d'enclos zoo : mode 'idle' (poids qui balance, oreilles, queue,
// respiration), 'graze' (tete qui descend brouter puis releve, machoire),
// 'rest' (calme, tete basse, respiration lente). Pattes au sol, aucun NaN,
// reutilise les poses de repos capturees par baseRot.
export function animateAnimalIdle(a, t, mode = 'idle') {
  const ph = a.phase || 0;
  a.group.position.y = 0.02;
  a.group.rotation.z = Math.sin(t * 0.45 + ph) * 0.012; // transfert de poids
  a.group.rotation.x = Math.sin(t * 0.32 + ph * 1.7) * 0.006;
  if (a.chest) {
    if (!a.chest.userData.baseScale) a.chest.userData.baseScale = a.chest.scale.clone();
    const bs = a.chest.userData.baseScale;
    const br = 1 + Math.sin(t * (mode === 'rest' ? 0.9 : 1.5) + ph) * 0.02;
    a.chest.scale.set(bs.x * br, bs.y * (2 - br), bs.z);
  }
  for (let i = 0; i < a.legs.length; i++) { // micro-ajustements, sabots poses
    const L = a.legs[i];
    L.hip.rotation.x = Math.sin(t * 0.45 + ph + i * 1.9) * 0.022;
    L.knee.rotation.x = 0.04 + Math.max(0, Math.sin(t * 0.45 + ph + i * 1.9 - 0.7)) * 0.03;
    if (L.ankle) L.ankle.rotation.x = -0.03;
  }
  if (a.head) {
    const b = baseRot(a.head);
    // Cycle de broutage : descente lente, arrachage, relevage, mastication.
    const cyc = (t * 0.14 + ph * 0.13) % 1;
    const graze = mode === 'graze'
      ? (cyc < 0.3 ? cyc / 0.3 : cyc < 0.62 ? 1 : cyc < 0.85 ? 1 - (cyc - 0.62) / 0.23 : 0)
      : mode === 'rest' ? 0.35 : 0;
    const dip = a.biped ? 0.85 : a.low ? 0.12 : 0.62;
    a.head.rotation.x = b.x + graze * dip + Math.sin(t * 1.3 + ph) * 0.02
      + (graze > 0.9 ? Math.sin(t * 6.5 + ph) * 0.045 : 0); // arrachage d'herbe
    a.head.rotation.y = b.y + Math.sin(t * 0.4 + ph) * (mode === 'idle' ? 0.16 : 0.07)
      + (graze > 0.5 ? Math.sin(t * 2.2 + ph) * 0.08 : 0);   // mastication laterale
    a.head.rotation.z = b.z + Math.sin(t * 0.55 + ph * 2) * 0.025;
  }
  if (a.jaw) { const b = baseRot(a.jaw); a.jaw.rotation.x = b.x + 0.03 + Math.max(0, Math.sin(t * 2.4 + ph)) * 0.06; }
  if (a.tail) {
    const b = baseRot(a.tail);
    const swat = Math.pow(Math.max(0, Math.sin(t * 0.9 + ph * 3)), 6); // coup de queue anti-mouches
    a.tail.rotation.y = b.y + Math.sin(t * 1.6 + ph) * 0.22 + swat * Math.sin(t * 13) * 0.5;
    a.tail.rotation.x = b.x + Math.sin(t * 1.1 + ph) * 0.05;
  }
  if (a.ears) for (let i = 0; i < a.ears.length; i++) {
    const e = a.ears[i], b = baseRot(e);
    const flick = Math.pow(Math.max(0, Math.sin(t * 0.7 + ph + i * 2.6)), 10);
    const flap = a.species === 'elephant' ? 0.16 : 0.05;
    e.rotation.x = b.x + Math.sin(t * (a.species === 'elephant' ? 0.8 : 1.4) + ph + i * 2) * flap - flick * 0.4;
    e.rotation.z = b.z + Math.sin(t * 0.9 + ph + i * 3) * 0.04;
  }
  if (a.wings) for (let i = 0; i < a.wings.length; i++) {
    const b = baseRot(a.wings[i]);
    a.wings[i].rotation.z = b.z + (i === 0 ? -1 : 1) * (0.04 + Math.sin(t * 0.8 + ph) * 0.05);
  }
  if (a.trunk) {
    const b = baseRot(a.trunk);
    a.trunk.rotation.x = b.x + Math.sin(t * 0.6 + ph) * 0.1 - (mode === 'graze' ? 0.22 : 0);
    a.trunk.rotation.z = b.z + Math.sin(t * 0.85 + ph) * 0.14;
  }
  if (a.contactShadow) {
    const [bx, bz] = a.contactShadow.userData.baseScale;
    a.contactShadow.position.y = 0.0;
    a.contactShadow.scale.set(bx, bz, 1);
  }
  return mode;
}
