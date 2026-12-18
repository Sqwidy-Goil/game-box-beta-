// Monde savane "version GTA" facon Rodeo Stampede :
// couloir delimite par de hauts murs en gradins stratifies, plaine jusqu'a
// l'horizon, generation procedurale deterministe par chunks de 40 m
// (densite croissante, rocher geant central indestructible, paires de
// rochers decales), rivieres horizontales periodiques, zones qui
// s'assombrissent vers 1000 m puis 2000 m, soleil bas dore, ombres
// longues, herbe instanciee animee au vent (shader), acacias a canopee
// volumetrique, kopjes lointains, nuages, poussiere ambiante, oiseaux.
// Modeles Sculta GLB (rocher / acacia / piece) charges et utilises en
// InstancedMesh. Toutes les textures sont generees ici (canvas).
//
// API : createWorld(scene) -> {
//   update(playerZ, dt, t, distance),   // distance optionnelle (= -playerZ)
//   obstacles: [{obj, r, kind}],        // kind: 'rock' | 'giantrock' | 'tree'
//   coins: [{obj, taken}],
//   emitDust(x, y, z, n, spread), emitSplash(x, y, z, n),
//   sun, rivers: [z, ...], riverHalfWidth, corridorHalfWidth }
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { scultaArrayBuffer } from './modeles-sculta-data.js';

const CORRIDOR = 9.5;          // demi-largeur du couloir (murs a +-9.5)
const CHUNK = 40;              // longueur d'un chunk procedural
const NCHUNK = 9;              // chunks actifs (360 m)
const TREES_PER = 3, ROCKS_PER = 3, COINS_PER = 5, BUSH_PER = 7, PEB_PER = 8;
const WALL_SEG = 20, WALL_POOL = 18;   // segments de mur par cote
const GRASS_N = 1500, GRASS_SPAN = 252;
const RIVER_HALF = 3.4;        // demi-largeur d'eau (z)

// --- RNG deterministes (independants de textures.js) ---
function mulberry32(a) {
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const hash01 = (n) => {
  let x = Math.imul(n ^ 0x9E3779B9, 2654435761);
  x ^= x >>> 15; x = Math.imul(x, 2246822519); x ^= x >>> 13;
  return (x >>> 0) / 4294967296;
};
const chunkRng = (ci) => mulberry32((Math.imul(ci + 1013904223, 2654435761) ^ 0x85EBCA6B) >>> 0);
const clamp = THREE.MathUtils.clamp;
const smooth = (a, b, x) => { const k = clamp((x - a) / (b - a), 0, 1); return k * k * (3 - 2 * k); };

export async function createWorld(scene) {
  const timeU = { value: 0 };            // uniform temps partage (vent, eau)
  const sunDir = new THREE.Vector3(-52, 38, -49).normalize();

  // ============================================================ textures
  const texRng = mulberry32(1234567);
  function canvasTex(w, h, draw, repeat = true, aniso = 4) {
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    draw(c.getContext('2d'), w, h);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = aniso;
    if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
    return t;
  }
  const pick = (arr) => arr[(texRng() * arr.length) | 0];
  function blotches(ctx, w, h, colors, n, rMin, rMax, aMin, aMax) {
    for (let i = 0; i < n; i++) {
      ctx.fillStyle = pick(colors);
      ctx.globalAlpha = aMin + texRng() * (aMax - aMin);
      ctx.beginPath();
      ctx.ellipse(texRng() * w, texRng() * h, rMin + texRng() * (rMax - rMin),
        (rMin + texRng() * (rMax - rMin)) * 0.55, texRng() * 3, 0, 7);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }
  function strokes(ctx, w, h, colors, n, len, vertical = true) {
    for (let i = 0; i < n; i++) {
      ctx.strokeStyle = pick(colors);
      ctx.globalAlpha = 0.14 + texRng() * 0.32;
      ctx.lineWidth = 1 + texRng() * 1.8;
      const x = texRng() * w, y = texRng() * h;
      const a = (vertical ? Math.PI / 2 : 0) + (texRng() - 0.5) * 0.6;
      const l = len * (0.5 + texRng());
      ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }

  // Sol savane doree-verte : plaques d'herbe seche/verte, terre, cailloux
  const groundTex = canvasTex(1024, 1024, (ctx, w, h) => {
    ctx.fillStyle = '#b59a63'; ctx.fillRect(0, 0, w, h);
    blotches(ctx, w, h, ['#a98a52', '#c8ad72', '#9aa05e', '#d3bd8a', '#8b9558', '#a07d4c'], 620, 18, 110, 0.06, 0.18);
    blotches(ctx, w, h, ['#8a6a38', '#e0c88c'], 240, 8, 42, 0.1, 0.3);
    strokes(ctx, w, h, ['#9a7f4c', '#dec894', '#8a9254', '#cdb276', '#b3ba74'], 22000, 8);
    for (let i = 0; i < 1100; i++) { // cailloux / grains
      ctx.fillStyle = texRng() > 0.5 ? '#7d6438' : '#e6d096';
      ctx.globalAlpha = 0.3 + texRng() * 0.45;
      ctx.beginPath(); ctx.arc(texRng() * w, texRng() * h, 0.8 + texRng() * 2.4, 0, 7); ctx.fill();
    }
    ctx.globalAlpha = 1;
  }, true, 8);
  groundTex.repeat.set(92, 92);

  // Detail clair pour les murs (multiplie par les couleurs de strates)
  const cliffTex = canvasTex(512, 512, (ctx, w, h) => {
    ctx.fillStyle = '#d8c8b2'; ctx.fillRect(0, 0, w, h);
    blotches(ctx, w, h, ['#c4ae90', '#e8dbc4', '#b39a78', '#efe2cc'], 900, 6, 54, 0.12, 0.34);
    for (let i = 0; i < 130; i++) { // trainées verticales d'erosion
      ctx.strokeStyle = pick(['#a8906e', '#8f7757', '#e2d2b6']);
      ctx.globalAlpha = 0.16 + texRng() * 0.3; ctx.lineWidth = 1.5 + texRng() * 5;
      const x = texRng() * w, y = texRng() * h;
      ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + (texRng() - 0.5) * 14, y + 40 + texRng() * 130); ctx.stroke();
    }
    ctx.globalAlpha = 1;
    strokes(ctx, w, h, ['#9a8464', '#f0e4cc'], 2600, 7);
  });
  const rockTex = canvasTex(512, 512, (ctx, w, h) => {
    ctx.fillStyle = '#8d7d66'; ctx.fillRect(0, 0, w, h);
    blotches(ctx, w, h, ['#776852', '#9f8f74', '#655741', '#b2a386', '#84755e'], 1500, 5, 46, 0.14, 0.36);
    for (let i = 0; i < 90; i++) { // fissures
      ctx.strokeStyle = '#4e4232'; ctx.globalAlpha = 0.3 + texRng() * 0.4; ctx.lineWidth = 1 + texRng() * 1.6;
      let x = texRng() * w, y = texRng() * h; const a = texRng() * 6.28;
      ctx.beginPath(); ctx.moveTo(x, y);
      for (let s = 0; s < 4; s++) { x += Math.cos(a + (texRng() - 0.5)) * 30; y += Math.sin(a + (texRng() - 0.5)) * 30; ctx.lineTo(x, y); }
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  });
  const barkTex = canvasTex(256, 512, (ctx, w, h) => {
    ctx.fillStyle = '#5d4630'; ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 190; i++) {
      ctx.strokeStyle = pick(['#42301f', '#755a3d', '#2f2114', '#8a6c4c']);
      ctx.globalAlpha = 0.4 + texRng() * 0.5; ctx.lineWidth = 2 + texRng() * 6;
      const x = texRng() * w; ctx.beginPath(); ctx.moveTo(x, -10);
      ctx.bezierCurveTo(x + (texRng() - 0.5) * 30, h * 0.33, x + (texRng() - 0.5) * 30, h * 0.66, x + (texRng() - 0.5) * 20, h + 10);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  });
  // Feuillage alpha : amas de petites feuilles, bord irregulier
  const leafTex = canvasTex(256, 256, (ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);
    for (let i = 0; i < 3400; i++) {
      const a = texRng() * 6.283, r = Math.pow(texRng(), 0.45) * w * 0.5;
      const x = w / 2 + Math.cos(a) * r, y = h / 2 + Math.sin(a) * r;
      ctx.fillStyle = pick(['#5c6e38', '#6b7f42', '#7d8f4c', '#8fa35c', '#4e6030', '#a3b06a']);
      ctx.globalAlpha = 0.8 + texRng() * 0.2;
      ctx.beginPath(); ctx.ellipse(x, y, 4 + texRng() * 7, 2 + texRng() * 3.4, texRng() * 3, 0, 7); ctx.fill();
    }
    ctx.globalAlpha = 1;
  }, false);
  function bladeTex(colors, n, cattails) {
    return canvasTex(256, 256, (ctx, w, h) => {
      ctx.clearRect(0, 0, w, h);
      for (let i = 0; i < n; i++) {
        const x = w * 0.5 + (texRng() - 0.5) * w * 0.8;
        const topY = h * (0.02 + texRng() * 0.36), bend = (texRng() - 0.5) * 80;
        ctx.strokeStyle = pick(colors);
        ctx.lineWidth = 1.3 + texRng() * 1.7; ctx.globalAlpha = 0.9;
        ctx.beginPath(); ctx.moveTo(x, h);
        ctx.quadraticCurveTo(x + bend * 0.3, h * 0.55, x + bend, topY); ctx.stroke();
        if (cattails && texRng() > 0.78) { // massette de roseau
          ctx.fillStyle = '#6b4a26'; ctx.globalAlpha = 1;
          ctx.beginPath(); ctx.ellipse(x + bend * 0.92, topY + 16, 4.5, 17, bend * 0.004, 0, 7); ctx.fill();
        }
      }
      ctx.globalAlpha = 1;
    }, false);
  }
  const grassTex = bladeTex(['#c9ad6d', '#dfc98f', '#a9ad68', '#bfc078', '#ecd9a4', '#979f5c'], 110, false);
  const reedTex = bladeTex(['#66784a', '#778a54', '#55663e', '#8a9a5e', '#9aa468'], 60, true);
  // Berge sableuse/boueuse, alpha fondu sur les bords (v = travers de la bande)
  const sandTex = canvasTex(256, 256, (ctx, w, h) => {
    const g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, 'rgba(196,164,110,0)');
    g.addColorStop(0.22, 'rgba(198,166,112,0.95)');
    g.addColorStop(0.72, 'rgba(160,128,84,0.98)');
    g.addColorStop(1, 'rgba(112,88,58,0)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
    blotches(ctx, w, h, ['#a8845a', '#d8bc88', '#8a6c44'], 260, 4, 30, 0.1, 0.3);
    strokes(ctx, w, h, ['#8a6c44', '#e2cc98'], 900, 6, false);
  });
  sandTex.repeat.set(10, 1);
  const cloudTex = canvasTex(256, 128, (ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);
    for (let i = 0; i < 46; i++) {
      const x = w * 0.5 + (texRng() - 0.5) * w * 0.78;
      const y = h * 0.58 + (texRng() - 0.5) * h * 0.42 - Math.abs(x - w / 2) * 0.12;
      const r = 14 + texRng() * 30;
      const g = ctx.createRadialGradient(x, y, 1, x, y, r);
      const warm = y > h * 0.62;
      g.addColorStop(0, warm ? 'rgba(255,226,196,0.55)' : 'rgba(255,252,248,0.6)');
      g.addColorStop(1, 'rgba(255,240,220,0)');
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill();
    }
  }, false);
  const dustTex = canvasTex(64, 64, (ctx) => {
    const g = ctx.createRadialGradient(32, 32, 2, 32, 32, 30);
    g.addColorStop(0, 'rgba(255,242,214,0.9)');
    g.addColorStop(0.55, 'rgba(232,202,152,0.38)');
    g.addColorStop(1, 'rgba(232,202,152,0)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, 64, 64);
  }, false);

  // ============================================================ ciel + lumiere
  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { sunDir: { value: sunDir }, uDark: { value: 0 } },
    vertexShader: `varying vec3 vDir;
      void main(){ vDir = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `varying vec3 vDir; uniform vec3 sunDir; uniform float uDark;
      void main(){
        float h = clamp(vDir.y, -0.06, 1.0);
        vec3 horizon = mix(vec3(0.96, 0.78, 0.56), vec3(0.76, 0.55, 0.38), uDark);
        vec3 mid     = mix(vec3(0.66, 0.76, 0.9),  vec3(0.45, 0.52, 0.68), uDark);
        vec3 zenith  = mix(vec3(0.2, 0.42, 0.78),  vec3(0.13, 0.26, 0.52), uDark);
        vec3 col = mix(horizon, mid, smoothstep(0.0, 0.2, h));
        col = mix(col, zenith, smoothstep(0.18, 0.72, h));
        float s = max(dot(vDir, sunDir), 0.0);
        col += vec3(1.0, 0.74, 0.44) * pow(s, 350.0) * 2.4;   // disque
        col += vec3(1.0, 0.66, 0.36) * pow(s, 24.0) * 0.55;   // halo proche
        col += vec3(1.0, 0.6, 0.34) * pow(s, 5.0) * 0.3;      // halo large
        // brume chaude a l'horizon + fines bandes de nuages hauts
        col = mix(col, horizon * 1.02, smoothstep(0.14, 0.0, h) * 0.65);
        float ang = atan(vDir.z, vDir.x);
        float band = smoothstep(0.72, 0.98, sin(ang * 3.0 + h * 26.0) * 0.5 + 0.5)
                   * smoothstep(0.42, 0.14, h) * smoothstep(0.015, 0.07, h);
        col += vec3(1.0, 0.85, 0.7) * band * 0.1;
        gl_FragColor = vec4(col, 1.0);
      }`
  });
  const sky = new THREE.Mesh(new THREE.SphereGeometry(620, 36, 20), skyMat);
  sky.frustumCulled = false;
  scene.add(sky);
  scene.fog = new THREE.Fog(0xe9cf9f, 52, 248);

  const sun = new THREE.DirectionalLight(0xffe0b4, 3.1);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -36, right: 36, top: 36, bottom: -36, near: 15, far: 190 });
  sun.shadow.radius = 4;
  sun.shadow.camera.updateProjectionMatrix();
  sun.shadow.bias = -0.0005; sun.shadow.normalBias = 0.035;
  scene.add(sun, sun.target);
  const hemi = new THREE.HemisphereLight(0xcfe0f2, 0xc0a06a, 0.95);
  scene.add(hemi);
  const bounce = new THREE.DirectionalLight(0xffe6c4, 0.5); // rebond chaud oppose
  bounce.position.set(42, 16, 46);
  scene.add(bounce);

  // ============================================================ sol
  const groundMat = new THREE.MeshStandardMaterial({
    map: groundTex, bumpMap: groundTex, bumpScale: 0.6, roughness: 1 });
  groundMat.onBeforeCompile = (sh) => {
    sh.vertexShader = 'varying vec3 vWPos;\n' + sh.vertexShader.replace(
      '#include <begin_vertex>',
      '#include <begin_vertex>\n vWPos = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    sh.fragmentShader = (`varying vec3 vWPos;
      float whash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float wnoise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
        return mix(mix(whash(i), whash(i + vec2(1, 0)), f.x),
                   mix(whash(i + vec2(0, 1)), whash(i + vec2(1, 1)), f.x), f.y); }
    `) + sh.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>
      { // grandes plaques de couleur + piste de terre battue au centre
        float n = wnoise(vWPos.xz * 0.045) * 0.65 + wnoise(vWPos.xz * 0.012) * 0.35;
        diffuseColor.rgb *= 0.86 + 0.28 * n;
        float green = smoothstep(0.56, 0.82, wnoise(vWPos.xz * 0.02 + 7.3));
        diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.7, 0.98, 0.52), green * 0.5);
        float track = 1.0 - smoothstep(6.2, 9.6, abs(vWPos.x));
        diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(1.06, 0.94, 0.78), track * 0.55);
        float edge = smoothstep(8.6, 9.7, abs(vWPos.x)) * (1.0 - smoothstep(10.5, 13.0, abs(vWPos.x)));
        diffuseColor.rgb *= 1.0 - edge * 0.16; // ombre de contact au pied des murs
      }`);
  };
  const GROUND_SIZE = 760, GROUND_TILE = GROUND_SIZE / 92;
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(GROUND_SIZE, GROUND_SIZE), groundMat);
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  scene.add(ground);

  // ============================================================ murs en gradins
  // Profil haut et en gradins (x depuis l'axe, y) : 3 terrasses stratifiees
  // puis retombe vers la plaine. Couleurs par bande de strate, herbe sur
  // les replats (tread = 1).
  const PROFILE = [
    [9.25, -0.5, 0], [9.5, 0.85, 0], [9.72, 1.78, 0.25], [11.3, 1.92, 1],
    [11.62, 3.38, 0.15], [13.6, 3.52, 1], [13.98, 5.08, 0.15], [16.8, 5.28, 1],
    [19.6, 3.3, 0.35], [23.6, 1.15, 0.6], [28.5, 0.05, 0.85], [35, -0.25, 1],
  ];
  const STRATA = [0xa87c50, 0xb98f5e, 0x9d744a, 0xc4a26e, 0xaf8456, 0xcbb07e, 0xa37a4e]
    .map((c) => new THREE.Color(c));
  const TREAD_COL = new THREE.Color(0xa3a05f), TREAD_COL2 = new THREE.Color(0xbcae6d);
  function wallGeometry(variant, mirror) {
    const rng = mulberry32(9000 + variant * 131);
    const SUB = 5, P = PROFILE.length;
    const pos = [], col = [], uv = [], idx = [];
    const cTmp = new THREE.Color();
    for (let j = 0; j <= SUB; j++) {
      const s = j / SUB, z = -s * WALL_SEG;
      const env = Math.sin(s * Math.PI); // jitter nul aux raccords
      for (let i = 0; i < P; i++) {
        const [px, py, tread] = PROFILE[i];
        const jx = (hash01(variant * 977 + j * 31 + i * 7) - 0.5) * 0.34 * env;
        const jy = (hash01(variant * 613 + j * 17 + i * 11) - 0.5) * 0.2 * env * (py > 0 ? 1 : 0);
        pos.push(px + jx, py + jy, z);
        const band = Math.abs(Math.floor((py + hash01(i * 3 + j) * 0.5) * 1.35)) % STRATA.length;
        cTmp.copy(STRATA[band]);
        if (tread > 0) cTmp.lerp(hash01(j * 13 + i) > 0.5 ? TREAD_COL : TREAD_COL2, tread * 0.75);
        const shade = 0.93 + hash01(variant * 71 + j * 19 + i * 5) * 0.14;
        col.push(cTmp.r * shade, cTmp.g * shade, cTmp.b * shade);
        uv.push(px / 5.5, -z / 5.5);
      }
    }
    for (let j = 0; j < SUB; j++) for (let i = 0; i < P - 1; i++) {
      const a = j * P + i, b = a + P;
      if (mirror) idx.push(a, b, a + 1, a + 1, b, b + 1);
      else idx.push(a, a + 1, b, a + 1, b + 1, b);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx);
    if (mirror) { const p = g.attributes.position; for (let i = 0; i < p.count; i++) p.setX(i, -p.getX(i)); }
    g.computeVertexNormals();
    void rng;
    return g;
  }
  const wallMat = new THREE.MeshStandardMaterial({
    map: cliffTex, bumpMap: cliffTex, bumpScale: 0.55, vertexColors: true, roughness: 1, emissive: 0x2e1e10, emissiveIntensity: 0.32 });
  const wallGeos = [0, 1, 2].map((v) => [wallGeometry(v, false), wallGeometry(v, true)]);
  const walls = []; // {mesh, side, seg}
  for (const side of [1, -1]) for (let i = 0; i < WALL_POOL; i++) {
    const mesh = new THREE.Mesh(wallGeos[i % 3][side > 0 ? 0 : 1], wallMat);
    mesh.castShadow = mesh.receiveShadow = true;
    scene.add(mesh);
    walls.push({ mesh, side, seg: null });
  }
  function assignWall(w, seg) {
    w.seg = seg;
    w.mesh.position.set(0, 0, -seg * WALL_SEG);
    w.mesh.scale.y = 0.96 + hash01(seg * 7 + (w.side > 0 ? 3 : 41)) * 0.1; // hauteur variee
    const v = Math.abs(seg) % 3;
    w.mesh.geometry = wallGeos[v][w.side > 0 ? 0 : 1];
  }

  // ============================================================ modeles Sculta
  const loader = new GLTFLoader();
  const load = (name) => new Promise((res, rej) => loader.parse(scultaArrayBuffer(name), '', (g) => res(g.scene), rej));
  let rockGeo = null, trunkGeo = null, coinGeo = null;
  try {
    const [rockP, acaciaP, coinP] = await Promise.all([
      load('rocher'), load('acacia'), load('piece')]);
    const extract = (proto) => {
      let geo = null;
      proto.traverse((o) => { if (o.isMesh && !geo) geo = o.geometry.clone(); });
      return geo;
    };
    rockGeo = extract(rockP); trunkGeo = extract(acaciaP); coinGeo = extract(coinP);
  } catch (e) { console.warn('GLB Sculta non charges, repli procedural', e); }
  if (!rockGeo) { // replis proceduraux (memes proportions approximatives)
    rockGeo = new THREE.IcosahedronGeometry(1, 2); rockGeo.scale(1.33, 0.78, 1.0);
  }
  if (!trunkGeo) {
    const t = new THREE.CylinderGeometry(0.13, 0.26, 3.1, 9); t.translate(0, 1.55, 0);
    const parts = [t];
    for (let i = 0; i < 5; i++) {
      const b = new THREE.CylinderGeometry(0.045, 0.09, 1.9, 7);
      b.translate(0, 0.95, 0);
      b.applyMatrix4(new THREE.Matrix4().makeRotationZ(0.75)
        .premultiply(new THREE.Matrix4().makeRotationY(i / 5 * 6.283)));
      b.translate(0, 2.2, 0); parts.push(b);
    }
    trunkGeo = mergeGeometries(parts);
  }
  if (!coinGeo) {
    coinGeo = new THREE.CylinderGeometry(0.5, 0.5, 0.12, 28);
    coinGeo.rotateX(Math.PI / 2);
  } else coinGeo.rotateX(Math.PI / 2); // face vers le joueur
  // AO douce au pied du rocher via couleurs de sommets
  {
    const p = rockGeo.attributes.position, cols = new Float32Array(p.count * 3);
    for (let i = 0; i < p.count; i++) {
      const k = 0.62 + 0.38 * clamp((p.getY(i) + 0.77) / 1.54, 0, 1);
      cols.set([k, k * 0.98, k * 0.94], i * 3);
    }
    rockGeo.setAttribute('color', new THREE.BufferAttribute(cols, 3));
  }

  // Canopee parapluie volumetrique : amas de spheres feuillage aplaties
  function foliageBlob(r, x, y, z, squash, rng) {
    const g = new THREE.SphereGeometry(r, 11, 8);
    const p = g.attributes.position, cols = new Float32Array(p.count * 3);
    const cTop = new THREE.Color(0xffffff), cBot = new THREE.Color(0x51603a), c = new THREE.Color();
    for (let i = 0; i < p.count; i++) {
      const nx = p.getX(i), ny = p.getY(i), nz = p.getZ(i);
      const d = 1 + (hash01(i * 7 + ((x + z) * 91 | 0)) - 0.5) * 0.3;
      p.setXYZ(i, nx * d, ny * squash * d, nz * d);
      c.lerpColors(cBot, cTop, clamp(ny / r * 0.5 + 0.62, 0, 1));
      cols.set([c.r, c.g, c.b], i * 3);
    }
    g.setAttribute('color', new THREE.BufferAttribute(cols, 3));
    g.translate(x, y, z);
    void rng;
    return g;
  }
  const canopyGeo = (() => {
    const rng = mulberry32(4242), parts = [];
    parts.push(foliageBlob(1.62, 0, 3.12, 0, 0.34, rng));
    for (let i = 0; i < 7; i++) {
      const a = i / 7 * 6.283 + rng() * 0.5;
      parts.push(foliageBlob(0.92 + rng() * 0.3, Math.cos(a) * 1.42, 2.88 + rng() * 0.22, Math.sin(a) * 1.42, 0.4, rng));
    }
    for (let i = 0; i < 5; i++) {
      const a = i / 5 * 6.283 + 0.6;
      parts.push(foliageBlob(0.68 + rng() * 0.2, Math.cos(a) * 0.82, 3.42 + rng() * 0.16, Math.sin(a) * 0.82, 0.42, rng));
    }
    for (let i = 0; i < 4; i++) { // touffes pendantes
      const a = rng() * 6.283;
      parts.push(foliageBlob(0.5, Math.cos(a) * 1.7, 2.58, Math.sin(a) * 1.7, 0.55, rng));
    }
    return mergeGeometries(parts);
  })();
  const bushGeo = mergeGeometries([
    foliageBlob(0.62, 0, 0.42, 0, 0.72), foliageBlob(0.45, 0.5, 0.3, 0.18, 0.7),
    foliageBlob(0.4, -0.48, 0.28, -0.14, 0.7), foliageBlob(0.36, 0.05, 0.66, -0.3, 0.68),
  ]);

  const rockMat = new THREE.MeshStandardMaterial({
    map: rockTex, bumpMap: rockTex, bumpScale: 0.7, vertexColors: true, roughness: 0.98, flatShading: true });
  const barkMat = new THREE.MeshStandardMaterial({
    map: barkTex, bumpMap: barkTex, bumpScale: 0.5, roughness: 0.97 });
  const leafMat = new THREE.MeshStandardMaterial({
    map: leafTex, alphaTest: 0.3, side: THREE.DoubleSide, vertexColors: true,
    roughness: 0.95, emissive: 0x2c3a18, emissiveIntensity: 0.16 });
  const coinMat = new THREE.MeshStandardMaterial({
    color: 0xe8bc4a, metalness: 0.78, roughness: 0.34, emissive: 0x8a6200, emissiveIntensity: 0.18 });

  // ============================================================ pools instancies
  function makeIM(geo, mat, count, cast, receive) {
    const im = new THREE.InstancedMesh(geo, mat, count);
    im.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    im.castShadow = cast; im.receiveShadow = receive;
    im.frustumCulled = false;
    const white = new THREE.Color(1, 1, 1);
    for (let i = 0; i < count; i++) im.setColorAt(i, white);
    scene.add(im);
    return im;
  }
  const trunkIM = makeIM(trunkGeo, barkMat, NCHUNK * TREES_PER, true, true);
  const canopyIM = makeIM(canopyGeo, leafMat, NCHUNK * TREES_PER, true, false);
  const rockIM = makeIM(rockGeo, rockMat, NCHUNK * ROCKS_PER, true, true);
  const coinIM = makeIM(coinGeo, coinMat, NCHUNK * COINS_PER, false, false);
  const bushIM = makeIM(bushGeo, leafMat, NCHUNK * BUSH_PER, true, false);
  const pebIM = makeIM(rockGeo, rockMat, NCHUNK * PEB_PER, false, true);

  const dummy = new THREE.Object3D();
  const tmpColor = new THREE.Color();
  const obstacles = [], coins = [], slots = [];
  function newDummy() {
    const d = new THREE.Object3D();
    d.position.set(0, -60, 100000); d.scale.setScalar(0.001);
    return d;
  }
  for (let s = 0; s < NCHUNK; s++) {
    const slot = { ci: null, trees: [], rocks: [], coins: [] };
    for (let i = 0; i < TREES_PER; i++) {
      const e = { obj: newDummy(), r: 0, kind: 'tree', idx: s * TREES_PER + i };
      slot.trees.push(e); obstacles.push(e);
    }
    for (let i = 0; i < ROCKS_PER; i++) {
      const e = { obj: newDummy(), r: 0, kind: 'rock', idx: s * ROCKS_PER + i };
      slot.rocks.push(e); obstacles.push(e);
    }
    for (let i = 0; i < COINS_PER; i++) {
      const e = { obj: newDummy(), taken: true, idx: s * COINS_PER + i, baseY: 1.05 };
      e.obj.visible = false;
      slot.coins.push(e); coins.push(e);
    }
    slots.push(slot);
  }
  function syncEntry(im, e) { e.obj.updateMatrix(); im.setMatrixAt(e.idx, e.obj.matrix); }
  function syncTree(e) { syncEntry(trunkIM, e); syncEntry(canopyIM, e); }
  function park(e) { e.obj.position.set(0, -60, 100000); e.obj.scale.setScalar(0.001); e.r = 0; }
  function place(e, x, y, z, scale, rotY, scaleY) {
    e.obj.position.set(x, y, z);
    e.obj.rotation.set(0, rotY, 0);
    e.obj.scale.set(scale, scaleY || scale, scale);
  }

  // ============================================================ chunks proceduraux
  const LANES = [-6.2, -3.1, 0, 3.1, 6.2];
  function assignChunk(slot, ci) {
    slot.ci = ci;
    const rng = chunkRng(ci);
    const z0 = -ci * CHUNK;                       // bord proche du chunk
    const dist = Math.max(0, ci * CHUNK);
    const k = clamp(dist / 2200, 0, 1);          // densite croissante
    const sIdx = slots.indexOf(slot);
    slot.trees.forEach((e) => { park(e); syncTree(e); });
    slot.rocks.forEach((e) => { park(e); e.kind = 'rock'; syncEntry(rockIM, e); });
    slot.coins.forEach((e) => { park(e); e.taken = true; e.obj.visible = false; syncEntry(coinIM, e); });

    // --- motif d'obstacles du vrai jeu ---
    const roll = rng();
    const giant = ci >= 3 && roll < 0.07 + 0.07 * k;          // rocher geant central
    const pair = !giant && ci >= 2 && roll < 0.22 + 0.06 * k; // paire decalee
    let coinLane = LANES[(rng() * LANES.length) | 0];
    if (giant) {
      const e = slot.rocks[0], sc = 1.85 + rng() * 0.3;
      place(e, (rng() - 0.5) * 2.2, 0.82 * sc, z0 - 18 - rng() * 6, sc, rng() * 6.28, sc * 1.22);
      e.r = 2.2; e.kind = 'giantrock';                     // indestructible, comme un mur
      rockIM.setColorAt(e.idx, tmpColor.setHSL(0.08, 0.16, 0.55 + rng() * 0.1));
      for (let i = 1; i < ROCKS_PER; i++) {                 // petits satellites sur les cotes
        if (rng() < 0.35) continue;
        const s2 = slot.rocks[i], sc2 = 0.5 + rng() * 0.4;
        place(s2, (i === 1 ? -1 : 1) * (5.6 + rng() * 1.6), 0.34 * sc2,
          e.obj.position.z + (rng() - 0.5) * 13, sc2, rng() * 6.28);
        s2.r = 1.02 * sc2;
        rockIM.setColorAt(s2.idx, tmpColor.setHSL(0.08, 0.15, 0.56 + rng() * 0.1));
      }
      coinLane = rng() > 0.5 ? 5.4 : -5.4;                  // pieces en arc sur le cote libre
    } else if (pair) {
      const zA = z0 - 12 - rng() * 5, scA = 1.12 + rng() * 0.22, scB = 1.12 + rng() * 0.22;
      place(slot.rocks[0], -3.7 + (rng() - 0.5), 0.36 * scA, zA, scA, rng() * 6.28, scA * 1.1);
      slot.rocks[0].r = 1.28;
      place(slot.rocks[1], 3.5 + (rng() - 0.5), 0.36 * scB, zA - 11 - rng() * 5, scB, rng() * 6.28, scB * 1.1);
      slot.rocks[1].r = 1.28;
      rockIM.setColorAt(slot.rocks[0].idx, tmpColor.setHSL(0.08, 0.15, 0.55 + rng() * 0.1));
      rockIM.setColorAt(slot.rocks[1].idx, tmpColor.setHSL(0.08, 0.15, 0.55 + rng() * 0.1));
      if (rng() < 0.3 + 0.5 * k) {
        const sc = 0.55 + rng() * 0.4;
        place(slot.rocks[2], (rng() - 0.5) * 13, 0.34 * sc, z0 - 33 - rng() * 5, sc, rng() * 6.28);
        slot.rocks[2].r = 1.02 * sc;
      }
      coinLane = 0;
    } else {
      // rochers par voies distinctes : toujours un passage libre
      let n = ci < 1 ? (rng() < 0.6 ? 1 : 0) : 1;
      if (ci >= 1 && rng() < 0.35 + 0.55 * k) n++;
      if (ci >= 2 && rng() < 0.12 + 0.5 * k) n++;
      const lanes = LANES.slice();
      for (let i = lanes.length - 1; i > 0; i--) { const j = (rng() * (i + 1)) | 0; [lanes[i], lanes[j]] = [lanes[j], lanes[i]]; }
      for (let i = 0; i < Math.min(n, ROCKS_PER); i++) {
        const e = slot.rocks[i], sc = 0.55 + rng() * (0.5 + 0.25 * k);
        const x = ci < 1 && lanes[i] === 0 ? 3.1 : lanes[i] + (rng() - 0.5) * 1.2;
        place(e, x, 0.34 * sc, z0 - 7 - i * 11 - rng() * 6, sc, rng() * 6.28, sc * (0.95 + rng() * 0.3));
        e.r = 1.02 * sc;
        rockIM.setColorAt(e.idx, tmpColor.setHSL(0.08, 0.15, 0.55 + rng() * 0.11));
      }
    }
    slot.rocks.forEach((e) => syncEntry(rockIM, e));

    // --- acacias : bord du couloir (obstacle), terrasses, plaine ---
    const nTrees = 2 + (rng() < 0.3 + 0.65 * k ? 1 : 0);
    for (let i = 0; i < Math.min(nTrees, TREES_PER); i++) {
      const e = slot.trees[i], side = rng() > 0.5 ? 1 : -1, zone = rng();
      let x, y, sc;
      if (zone < 0.34 && ci >= 1) {           // dans le couloir, pres du mur
        x = side * (6.9 + rng() * 1.3); y = 0; sc = 1.35 + rng() * 0.45; e.r = 0.55;
      } else if (zone < 0.68) {               // sur la terrasse haute du mur
        x = side * (14.6 + rng() * 1.8); y = 5.05; sc = 1.55 + rng() * 0.7; e.r = 0;
      } else {                                // plaine au-dela des murs
        x = side * (25 + rng() * 20); y = 0; sc = 1.8 + rng() * 0.9; e.r = 0;
      }
      place(e, x, y, z0 - 3 - rng() * 34, sc, rng() * 6.28, sc * (0.92 + rng() * 0.2));
      canopyIM.setColorAt(e.idx, tmpColor.setHSL(0.21 + rng() * 0.04, 0.34, 0.62 + rng() * 0.14));
      trunkIM.setColorAt(e.idx, tmpColor.setHSL(0.07, 0.3, 0.42 + rng() * 0.14));
      syncTree(e);
    }

    // --- buissons (replis, pied des murs, plaine) ---
    for (let i = 0; i < BUSH_PER; i++) {
      const idx = sIdx * BUSH_PER + i, side = rng() > 0.5 ? 1 : -1, zone = rng();
      let x, y;
      if (zone < 0.4) { x = side * (8.1 + rng() * 1.1); y = 0; }
      else if (zone < 0.75) {
        const t = (rng() * 3) | 0;
        x = side * [10.5, 12.6, 15.4][t] + (rng() - 0.5) * 0.8;
        y = [1.82, 3.42, 5.12][t];
      } else { x = side * (24 + rng() * 18); y = 0; }
      dummy.position.set(x, y, z0 - rng() * CHUNK);
      dummy.rotation.set(0, rng() * 6.28, 0);
      const sc = 0.5 + rng() * 0.7;
      dummy.scale.set(sc, sc * (0.8 + rng() * 0.4), sc);
      dummy.updateMatrix(); bushIM.setMatrixAt(idx, dummy.matrix);
      bushIM.setColorAt(idx, tmpColor.setHSL(0.2 + rng() * 0.05, 0.32, 0.55 + rng() * 0.16));
    }
    // --- cailloux au sol ---
    for (let i = 0; i < PEB_PER; i++) {
      const idx = sIdx * PEB_PER + i;
      const sc = 0.1 + rng() * 0.24;
      dummy.position.set((rng() - 0.5) * 17.6, 0.05 * sc * 4, z0 - rng() * CHUNK);
      dummy.rotation.set(0, rng() * 6.28, 0);
      dummy.scale.set(sc, sc * 0.7, sc);
      dummy.updateMatrix(); pebIM.setMatrixAt(idx, dummy.matrix);
      pebIM.setColorAt(idx, tmpColor.setHSL(0.08, 0.14, 0.4 + rng() * 0.2));
    }
    // --- pieces : ligne ou arc ---
    if (rng() < 0.72 || ci === 0) {
      const arc = rng() < 0.4, zStart = z0 - 6 - rng() * 12;
      for (let i = 0; i < COINS_PER; i++) {
        const e = slot.coins[i];
        const x = arc ? coinLane + Math.sin(i / (COINS_PER - 1) * Math.PI) * 1.6 * Math.sign(coinLane || 1)
                      : coinLane;
        e.baseY = 1.05 + (arc ? Math.sin(i / (COINS_PER - 1) * Math.PI) * 0.35 : 0);
        place(e, clamp(x, -7.8, 7.8), e.baseY, zStart - i * 2.3, 0.34, rng() * 6.28);
        e.taken = false; e.obj.visible = true;
        syncEntry(coinIM, e);
      }
    }
    for (const im of [trunkIM, canopyIM, rockIM, coinIM, bushIM, pebIM]) {
      im.instanceMatrix.needsUpdate = true;
      if (im.instanceColor) im.instanceColor.needsUpdate = true;
    }
  }

  // ============================================================ herbe au vent
  function windPatch(mat, height, strength) {
    mat.onBeforeCompile = (sh) => {
      sh.uniforms.uTime = timeU;
      sh.vertexShader = 'uniform float uTime;\n' + sh.vertexShader.replace(
        '#include <begin_vertex>', `#include <begin_vertex>
        #ifdef USE_INSTANCING
          vec2 ip = vec2(instanceMatrix[3][0], instanceMatrix[3][2]);
          float sway = sin(uTime * 1.9 + ip.x * 0.35 + ip.y * 0.45)
                     + 0.5 * sin(uTime * 3.2 + ip.y * 0.9 + ip.x * 0.2);
          float bendK = clamp(position.y / ${height.toFixed(2)}, 0.0, 1.0);
          bendK *= bendK;
          transformed.x += sway * ${strength.toFixed(3)} * bendK;
          transformed.z += sway * ${(strength * 0.55).toFixed(3)} * bendK;
        #endif`);
    };
    return mat;
  }
  const crossGeo = (w, h) => {
    const a = new THREE.PlaneGeometry(w, h, 1, 2); a.translate(0, h / 2, 0);
    // pointe retrecie : silhouette de touffe, pas de rectangle carton
    const pa = a.attributes.position;
    for (let i = 0; i < pa.count; i++) {
      const k = pa.getY(i) / h;
      pa.setX(i, pa.getX(i) * (1 - k * 0.45));
    }
    const b = a.clone(); b.rotateY(Math.PI / 3);
    const c = a.clone(); c.rotateY(-Math.PI / 3);
    return mergeGeometries([a, b, c]);
  };
  const grassMat = windPatch(new THREE.MeshStandardMaterial({
    map: grassTex, alphaTest: 0.34, side: THREE.DoubleSide, roughness: 1,
    emissive: 0x38300f, emissiveIntensity: 0.1 }), 0.58, 0.045);
  const grassIM = makeIM(crossGeo(0.85, 0.58), grassMat, GRASS_N, false, true);
  const gX = new Float32Array(GRASS_N), gY = new Float32Array(GRASS_N),
        gZ = new Float32Array(GRASS_N), gS = new Float32Array(GRASS_N),
        gR = new Float32Array(GRASS_N);
  const grassRng = mulberry32(777);
  const treadY = (ax) => ax < 11.3 ? 1.8 : ax < 13.6 ? 3.4 : ax < 16.8 ? 5.1 : 0;
  function placeGrass(i, z) {
    const r = grassRng(), side = grassRng() > 0.5 ? 1 : -1;
    if (r < 0.44) {                        // couloir, plus dense vers les bords
      let x = (grassRng() * 2 - 1) * 9.2;
      if (Math.abs(x) < 5.4 && grassRng() < 0.78) x = Math.sign(x || side) * (5.4 + grassRng() * 3.8);
      gX[i] = x; gY[i] = 0; gS[i] = 0.7 + grassRng() * 0.65;
    } else if (r < 0.74) {                 // replats des murs
      const ax = 10.1 + grassRng() * 6.2;
      gX[i] = side * ax; gY[i] = treadY(ax) - 0.06; gS[i] = 0.55 + grassRng() * 0.5;
    } else {                               // plaine
      gX[i] = side * (23.5 + grassRng() * 30); gY[i] = 0; gS[i] = 0.8 + grassRng() * 0.9;
    }
    gZ[i] = z; gR[i] = grassRng() * Math.PI;
    dummy.position.set(gX[i], gY[i], gZ[i]);
    dummy.rotation.set(0, gR[i], 0);
    dummy.scale.setScalar(gS[i]);
    dummy.updateMatrix(); grassIM.setMatrixAt(i, dummy.matrix);
    grassIM.setColorAt(i, tmpColor.setHSL(0.12 + grassRng() * 0.05, 0.38, 0.66 + grassRng() * 0.16));
  }
  function fillGrass(playerZ) {
    for (let i = 0; i < GRASS_N; i++) placeGrass(i, playerZ + 16 - grassRng() * GRASS_SPAN);
    grassIM.instanceMatrix.needsUpdate = true;
    if (grassIM.instanceColor) grassIM.instanceColor.needsUpdate = true;
  }

  // ============================================================ rivieres
  const riverDistances = [];
  { let d = 340, i = 0; while (d < 40000) { riverDistances.push(d); d += 360 + hash01(i++ * 31 + 7) * 130; } }
  const waterMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, fog: false,
    uniforms: { uTime: timeU, uDark: { value: 0 }, sunDir: { value: sunDir },
      uFog: { value: new THREE.Vector2(58, 272) }, uFogColor: { value: new THREE.Color(0xecc794) } },
    vertexShader: `varying vec2 vUv; varying vec3 vWPos; uniform float uTime;
      void main(){ vUv = uv;
        vec3 p = position;
        vec4 wp = modelMatrix * vec4(p, 1.0);
        wp.y += sin(wp.x * 1.4 + uTime * 2.2) * 0.022 + cos(wp.z * 2.6 - uTime * 1.7) * 0.018;
        vWPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp; }`,
    fragmentShader: `varying vec2 vUv; varying vec3 vWPos;
      uniform float uTime; uniform float uDark; uniform vec3 sunDir;
      uniform vec2 uFog; uniform vec3 uFogColor;
      void main(){
        vec2 p = vWPos.xz;
        float w1 = sin(p.x * 2.1 + uTime * 1.6 + sin(p.y * 3.4) * 1.2);
        float w2 = sin(p.x * 5.3 - uTime * 2.4 + p.y * 6.1);
        float w3 = sin((p.x + p.y) * 9.0 + uTime * 3.1);
        vec3 deep = mix(vec3(0.07, 0.28, 0.27), vec3(0.04, 0.17, 0.18), uDark);
        vec3 shallow = mix(vec3(0.2, 0.52, 0.46), vec3(0.11, 0.34, 0.32), uDark);
        vec3 col = mix(deep, shallow, 0.5 + 0.28 * w1 + 0.14 * w2);
        vec3 viewDir = normalize(cameraPosition - vWPos);
        float fres = pow(1.0 - max(viewDir.y, 0.0), 2.2);
        col = mix(col, mix(vec3(0.72, 0.83, 0.88), vec3(0.45, 0.52, 0.62), uDark), fres * 0.75);
        vec3 nrm = normalize(vec3(w1 * 0.14 + w3 * 0.05, 1.0, w2 * 0.12));
        float spec = pow(max(dot(reflect(-sunDir, nrm), viewDir), 0.0), 110.0);
        col += vec3(1.0, 0.8, 0.55) * spec * 1.5;
        float glint = pow(max(0.0, sin(p.x * 23.0 + uTime * 4.0) * sin(p.y * 19.0 - uTime * 3.0)), 6.0);
        col += vec3(1.0, 0.9, 0.7) * glint * 0.35;
        float edge = smoothstep(0.4, 0.5, abs(vUv.y - 0.5));
        float foam = edge * smoothstep(0.25, 0.9, sin(vUv.x * 260.0 + uTime * 2.0 + sin(vUv.x * 40.0) * 3.0) * 0.5 + 0.5);
        col = mix(col, vec3(0.94, 0.96, 0.92), foam * 0.55);
        float alpha = mix(0.88, 0.96, edge);
        float fogF = smoothstep(uFog.x, uFog.y, distance(cameraPosition, vWPos));
        col = mix(col, uFogColor, fogF);
        gl_FragColor = vec4(col, alpha);
      }`
  });
  const bankMat = new THREE.MeshStandardMaterial({
    map: sandTex, transparent: true, depthWrite: false, roughness: 1 });
  const wetMat = new THREE.MeshStandardMaterial({
    color: 0x5e4a30, transparent: true, opacity: 0.5, depthWrite: false, roughness: 0.65 });
  const reedMat = windPatch(new THREE.MeshStandardMaterial({
    map: reedTex, alphaTest: 0.26, side: THREE.DoubleSide, roughness: 1,
    emissive: 0x243414, emissiveIntensity: 0.14 }), 1.35, 0.04);
  const reedGeo = crossGeo(0.9, 1.35);
  const padGeo = new THREE.CircleGeometry(0.34, 12); padGeo.rotateX(-Math.PI / 2);
  const padMat = new THREE.MeshStandardMaterial({ color: 0x5f7f46, roughness: 0.85, side: THREE.DoubleSide });

  const riverPools = [], rivers = [];
  for (let r = 0; r < 3; r++) {
    const group = new THREE.Group();
    const water = new THREE.Mesh(new THREE.PlaneGeometry(66, RIVER_HALF * 2, 40, 4), waterMat);
    water.rotation.x = -Math.PI / 2; water.position.y = 0.07; water.renderOrder = 3;
    group.add(water);
    for (const s of [1, -1]) {
      const bank = new THREE.Mesh(new THREE.PlaneGeometry(66, 3.0), bankMat);
      bank.rotation.x = -Math.PI / 2;
      bank.rotation.z = s > 0 ? 0 : Math.PI;
      bank.position.set(0, 0.035, s * (RIVER_HALF + 1.25));
      bank.renderOrder = 1; bank.receiveShadow = true;
      group.add(bank);
      const wet = new THREE.Mesh(new THREE.PlaneGeometry(66, 1.5), wetMat);
      wet.rotation.x = -Math.PI / 2;
      wet.position.set(0, 0.05, s * (RIVER_HALF + 0.35));
      wet.renderOrder = 2;
      group.add(wet);
    }
    const reeds = new THREE.InstancedMesh(reedGeo, reedMat, 96);
    reeds.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    reeds.frustumCulled = false;
    group.add(reeds);
    const pads = new THREE.InstancedMesh(padGeo, padMat, 14);
    pads.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    pads.frustumCulled = false;
    group.add(pads);
    const rocksIn = [];
    for (let i = 0; i < 3; i++) {
      const m = new THREE.Mesh(rockGeo, rockMat);
      m.castShadow = m.receiveShadow = true;
      group.add(m); rocksIn.push(m);
    }
    group.visible = false;
    scene.add(group);
    riverPools.push({ group, reeds, pads, rocksIn, dist: null });
  }
  function assignRiver(pool, dist, riverIndex) {
    pool.dist = dist;
    pool.group.visible = true;
    pool.group.position.z = -dist;
    const rng = mulberry32(5000 + riverIndex * 977);
    for (let i = 0; i < 96; i++) {
      const side = rng() > 0.5 ? 1 : -1;
      const inWater = rng() < 0.3;
      const x = (rng() * 2 - 1) * (rng() < 0.72 ? 11.5 : 26);
      dummy.position.set(x, -0.05, side * (inWater ? 2.5 + rng() * 0.9 : RIVER_HALF + 0.5 + rng() * 1.5));
      dummy.rotation.set(0, rng() * Math.PI, 0);
      dummy.scale.setScalar(0.75 + rng() * 0.75);
      dummy.updateMatrix(); pool.reeds.setMatrixAt(i, dummy.matrix);
    }
    pool.reeds.instanceMatrix.needsUpdate = true;
    for (let i = 0; i < 14; i++) {
      dummy.position.set((rng() * 2 - 1) * 12, 0.1, (rng() * 2 - 1) * 2.4);
      dummy.rotation.set(0, rng() * 6.28, 0);
      dummy.scale.setScalar(0.7 + rng() * 1.1);
      dummy.updateMatrix(); pool.pads.setMatrixAt(i, dummy.matrix);
    }
    pool.pads.instanceMatrix.needsUpdate = true;
    pool.rocksIn.forEach((m, i) => {
      const sc = 0.45 + rng() * 0.5;
      m.position.set((i - 1) * (5.5 + rng() * 4), 0.16 * sc, (rng() - 0.5) * 3.4);
      m.rotation.y = rng() * 6.28;
      m.scale.set(sc, sc * 0.85, sc);
    });
  }
  function updateRivers(dist) {
    let p = 0;
    rivers.length = 0;
    for (let i = 0; i < riverDistances.length && p < riverPools.length; i++) {
      const d = riverDistances[i];
      if (d < dist - 70) continue;
      if (d > dist + 335) break;
      const pool = riverPools[p++];
      if (pool.dist !== d) assignRiver(pool, d, i);
      rivers.push(-d);
    }
    for (; p < riverPools.length; p++) {
      riverPools[p].dist = null;
      riverPools[p].group.visible = false;
    }
  }

  // ============================================================ kopjes lointains
  function kopjeGeo(seed) {
    const rng = mulberry32(seed), parts = [];
    const blobs = [[0, 0, 0, 1], [0.75, -0.12, 0.2, 0.68], [-0.8, -0.18, -0.15, 0.6],
                   [0.25, 0.22, -0.4, 0.55], [-0.3, 0.16, 0.45, 0.5]];
    for (const [bx, by, bz, br] of blobs) {
      const g = new THREE.IcosahedronGeometry(br, 2);
      const p = g.attributes.position, cols = new Float32Array(p.count * 3);
      const c = new THREE.Color();
      for (let i = 0; i < p.count; i++) {
        let x = p.getX(i), y = p.getY(i), z = p.getZ(i);
        const n = 1 + (hash01(seed + i * 13 + ((bx * 10) | 0)) - 0.5) * 0.42;
        x *= n; z *= n; y *= 0.52 * n;
        p.setXYZ(i, x, y, z);
        const band = Math.abs(Math.floor((y + by + 0.6) * 3.2)) % STRATA.length;
        c.copy(STRATA[band]).lerp(TREAD_COL, clamp(y * 0.7, 0, 0.45));
        cols.set([c.r, c.g, c.b], i * 3);
      }
      g.setAttribute('color', new THREE.BufferAttribute(cols, 3));
      g.translate(bx, by, bz);
      parts.push(g);
    }
    void rng;
    return mergeGeometries(parts);
  }
  const kopjeMat = new THREE.MeshStandardMaterial({
    map: cliffTex, vertexColors: true, roughness: 1, flatShading: true });
  const kopjeGeos = [kopjeGeo(11), kopjeGeo(23), kopjeGeo(37)];
  const kopjes = [];
  const kopjeRng = mulberry32(2024);
  for (let i = 0; i < 12; i++) {
    const m = new THREE.Mesh(kopjeGeos[i % 3], kopjeMat);
    scene.add(m); kopjes.push(m);
  }
  function placeKopje(m, z) {
    const side = kopjeRng() > 0.5 ? 1 : -1;
    const sx = 20 + kopjeRng() * 34;
    m.position.set(side * (85 + kopjeRng() * 165), -1.5, z);
    m.scale.set(sx, 13 + kopjeRng() * 20, sx * (0.7 + kopjeRng() * 0.5));
    m.rotation.y = kopjeRng() * 6.28;
  }
  kopjes.forEach((m, i) => placeKopje(m, 30 - i * 48 - kopjeRng() * 24));

  // ============================================================ nuages + oiseaux
  const clouds = [];
  const cloudRng = mulberry32(555);
  for (let i = 0; i < 15; i++) {
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({
      map: cloudTex, transparent: true, depthWrite: false, fog: false,
      opacity: 0.34 + cloudRng() * 0.24 }));
    const w = 70 + cloudRng() * 90;
    sp.scale.set(w, w * 0.34, 1);
    sp.position.set((cloudRng() - 0.5) * 460, 66 + cloudRng() * 58, 40 - cloudRng() * 430);
    scene.add(sp); clouds.push(sp);
  }
  const birdGeo = new THREE.BufferGeometry();
  birdGeo.setAttribute('position', new THREE.Float32BufferAttribute([
    0, 0, 0.28, -1.05, 0.22, -0.3, -0.14, 0, -0.34,
    0, 0, 0.28, -0.14, 0, -0.34, 1.05, 0.22, -0.3,
    0, 0, 0.34, 0.14, 0, -0.4, -0.14, 0, -0.4,
  ], 3));
  birdGeo.computeVertexNormals();
  const birdIM = new THREE.InstancedMesh(birdGeo,
    new THREE.MeshBasicMaterial({ color: 0x4a3d2e, transparent: true, opacity: 0.55, side: THREE.DoubleSide }), 16);
  birdIM.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  birdIM.frustumCulled = false;
  scene.add(birdIM);

  // ============================================================ particules
  function makePoints(n, color, size, opacity, blending) {
    const pos = new Float32Array(n * 3);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const pts = new THREE.Points(geo, new THREE.PointsMaterial({
      map: dustTex, color, size, transparent: true, opacity,
      depthWrite: false, sizeAttenuation: true, blending: blending || THREE.NormalBlending }));
    pts.frustumCulled = false;
    scene.add(pts);
    return { pts, pos, vel: new Float32Array(n * 3), life: new Float32Array(n), n, idx: 0, geo };
  }
  const dust = makePoints(460, 0xdcc08e, 0.46, 0.22);
  const splash = makePoints(260, 0xd8f2f4, 0.34, 0.85);
  const dustRng = mulberry32(31337);
  function emitDust(x, y, z, n = 2, spread = 0.5) {
    for (let i = 0; i < n; i++) {
      const k = dust.idx = (dust.idx + 1) % dust.n;
      dust.pos.set([x + (dustRng() - 0.5) * spread, y + dustRng() * 0.16,
        z + (dustRng() - 0.5) * spread], k * 3);
      dust.vel.set([(dustRng() - 0.5) * 1.5, 0.7 + dustRng() * 1.4,
        1.7 + dustRng() * 2.3], k * 3);
      dust.life[k] = 0.75 + dustRng() * 0.65;
    }
  }
  function emitSplash(x, y, z, n = 10) {
    for (let i = 0; i < n; i++) {
      const k = splash.idx = (splash.idx + 1) % splash.n;
      splash.pos.set([x + (dustRng() - 0.5) * 0.9, y + 0.08, z + (dustRng() - 0.5) * 0.9], k * 3);
      splash.vel.set([(dustRng() - 0.5) * 2.6, 1.8 + dustRng() * 2.4,
        (dustRng() - 0.5) * 2.6], k * 3);
      splash.life[k] = 0.45 + dustRng() * 0.35;
    }
  }
  function stepPoints(P, dt, gravity, drag) {
    for (let k = 0; k < P.n; k++) {
      if (P.life[k] <= 0) { P.pos[k * 3 + 1] = -30; continue; }
      P.life[k] -= dt;
      P.pos[k * 3] += P.vel[k * 3] * dt;
      P.pos[k * 3 + 1] += P.vel[k * 3 + 1] * dt;
      P.pos[k * 3 + 2] += P.vel[k * 3 + 2] * dt;
      P.vel[k * 3 + 1] -= gravity * dt;
      P.vel[k * 3] *= drag; P.vel[k * 3 + 2] *= drag;
    }
    P.geo.attributes.position.needsUpdate = true;
  }
  // Poussiere ambiante flottante dans la lumiere (boite autour du joueur)
  const MOTES_N = 130;
  const motePos = new Float32Array(MOTES_N * 3);
  for (let i = 0; i < MOTES_N; i++) {
    motePos.set([(dustRng() - 0.5) * 56, 0.3 + dustRng() * 11, (dustRng() - 0.5) * 130], i * 3);
  }
  const moteGeo = new THREE.BufferGeometry();
  moteGeo.setAttribute('position', new THREE.BufferAttribute(motePos, 3));
  const motes = new THREE.Points(moteGeo, new THREE.PointsMaterial({
    map: dustTex, color: 0xffe4b0, size: 0.2, transparent: true, opacity: 0.13,
    depthWrite: false, sizeAttenuation: true, blending: THREE.AdditiveBlending }));
  motes.frustumCulled = false;
  scene.add(motes);

  // ============================================================ zones par distance
  const ZONE = {
    fogA: new THREE.Color(0xe9cf9f), fogB: new THREE.Color(0xa87f58),
    sunA: new THREE.Color(0xffd9a8), sunB: new THREE.Color(0xffab6e),
    hemiA: new THREE.Color(0xc4daf4), hemiB: new THREE.Color(0x8fa3c4),
    gndA: new THREE.Color(0xffffff), gndB: new THREE.Color(0x9aa184),
    grassA: new THREE.Color(0xffffff), grassB: new THREE.Color(0xa8ad7c),
  };

  // ============================================================ etat + update
  let lastZ = null;
  function layout(playerZ) { // (re)place tout autour du joueur
    const dist = Math.max(0, -playerZ);
    const ciMin = Math.floor((dist - CHUNK) / CHUNK);
    slots.forEach((slot, i) => assignChunk(slot, ciMin + i));
    const segMin = Math.floor((dist - WALL_SEG) / WALL_SEG);
    let wi = 0;
    for (const side of [1, -1]) for (let i = 0; i < WALL_POOL; i++) {
      assignWall(walls[wi++], segMin + i);
      void side;
    }
    fillGrass(playerZ);
    kopjes.forEach((m, i) => placeKopje(m, playerZ + 30 - i * 48 - kopjeRng() * 24));
    clouds.forEach((sp) => { sp.position.z = playerZ + 40 - cloudRng() * 430; });
    riverPools.forEach((p) => { p.dist = null; });
    updateRivers(dist);
  }
  layout(0);
  lastZ = 0;

  function update(playerZ, dt, t, distance) {
    const dist = distance !== undefined && distance !== null
      ? Math.max(0, distance) : Math.max(0, -playerZ);
    timeU.value = t;
    if (lastZ === null || playerZ > lastZ + 8 || playerZ < lastZ - 80) layout(playerZ); // reset / teleport
    lastZ = playerZ;

    // --- chunks : recycle celui qui passe derriere, loin devant ---
    const ciMin = Math.floor((dist - CHUNK) / CHUNK);
    for (const slot of slots) {
      if (slot.ci < ciMin || slot.ci > ciMin + NCHUNK - 1) {
        // cherche le premier chunk manquant dans la fenetre
        outer: for (let ci = ciMin; ci < ciMin + NCHUNK; ci++) {
          for (const s2 of slots) if (s2.ci === ci) continue outer;
          assignChunk(slot, ci);
          break;
        }
      }
    }
    // --- murs ---
    const segMin = Math.floor((dist - WALL_SEG) / WALL_SEG);
    for (const w of walls) {
      if (w.seg < segMin || w.seg > segMin + WALL_POOL - 1) {
        outer2: for (let seg = segMin; seg < segMin + WALL_POOL; seg++) {
          for (const w2 of walls) if (w2.side === w.side && w2.seg === seg) continue outer2;
          assignWall(w, seg);
          break;
        }
      }
    }
    updateRivers(dist);

    // --- pieces qui tournent, rochers synchronises (ecrasement elephant) ---
    let coinDirty = false, rockDirty = false;
    for (const slot of slots) {
      for (const e of slot.coins) {
        if (e.taken || !e.obj.visible) continue;
        e.obj.rotation.y += dt * 3.4;
        e.obj.position.y = e.baseY + Math.sin(t * 3 + e.obj.position.z * 0.7) * 0.12;
        syncEntry(coinIM, e); coinDirty = true;
      }
      for (const e of slot.rocks) {
        if (e.r > 0) { syncEntry(rockIM, e); rockDirty = true; }
      }
    }
    if (coinDirty) coinIM.instanceMatrix.needsUpdate = true;
    if (rockDirty) rockIM.instanceMatrix.needsUpdate = true;

    // --- herbe recyclee (le vent est dans le shader) ---
    let grassDirty = false;
    for (let i = 0; i < GRASS_N; i++) {
      if (gZ[i] > playerZ + 18) { placeGrass(i, gZ[i] - GRASS_SPAN); grassDirty = true; }
    }
    if (grassDirty) {
      grassIM.instanceMatrix.needsUpdate = true;
      if (grassIM.instanceColor) grassIM.instanceColor.needsUpdate = true;
    }

    // --- ciel, sol, soleil suivent le joueur (accroches pour eviter le tremblement) ---
    sky.position.set(0, 0, playerZ - 40);
    ground.position.z = Math.round((playerZ - 140) / GROUND_TILE) * GROUND_TILE;
    const focusZ = Math.round((playerZ - 12) * 2) / 2;
    sun.position.set(sunDir.x * 95, sunDir.y * 95, focusZ + sunDir.z * 95);
    sun.target.position.set(0, 0, focusZ);
    bounce.position.set(42, 16, playerZ + 46);
    motes.position.set(0, 0, playerZ - 45);
    for (let i = 0; i < MOTES_N; i++) {
      motePos[i * 3] += Math.sin(t * 0.4 + i) * dt * 0.35;
      motePos[i * 3 + 1] += Math.cos(t * 0.3 + i * 1.7) * dt * 0.12;
      motePos[i * 3 + 2] += dt * 1.1;
      if (motePos[i * 3 + 2] > 65) motePos[i * 3 + 2] -= 130;
      if (motePos[i * 3 + 1] < 0.15) motePos[i * 3 + 1] = 0.15;
      if (motePos[i * 3 + 1] > 12) motePos[i * 3 + 1] = 12;
    }
    moteGeo.attributes.position.needsUpdate = true;

    for (const m of kopjes) if (m.position.z > playerZ + 70) placeKopje(m, m.position.z - 576);
    for (const sp of clouds) {
      sp.position.x += dt * 0.7;
      if (sp.position.x > 260) sp.position.x = -260;
      if (sp.position.z > playerZ + 70) sp.position.z -= 440;
    }
    // --- oiseaux lointains en V ---
    const flockX = Math.sin(t * 0.045) * 55, flockZ = playerZ - 135 + Math.cos(t * 0.045) * 26;
    for (let i = 0; i < 16; i++) {
      const row = Math.ceil(i / 2), sgn = i % 2 ? 1 : -1;
      dummy.position.set(
        flockX + sgn * row * 2.6 + Math.sin(t * 0.8 + i) * 0.4,
        33 + Math.sin(t * 0.6 + i * 0.7) * 1.6 + row * 0.22,
        flockZ + row * 3.1);
      dummy.rotation.set(0, Math.cos(t * 0.045) * 0.5, Math.sin(t * 7 + i * 1.3) * 0.38);
      dummy.scale.setScalar(0.8);
      dummy.updateMatrix(); birdIM.setMatrixAt(i, dummy.matrix);
    }
    birdIM.instanceMatrix.needsUpdate = true;

    stepPoints(dust, dt, 0.55, 0.985);
    stepPoints(splash, dt, 7.5, 0.99);

    // --- zones : assombrissement progressif vers 1000 m puis 2000 m ---
    const zone = smooth(650, 1000, dist) * 0.45 + smooth(1550, 2000, dist) * 0.55;
    scene.fog.color.lerpColors(ZONE.fogA, ZONE.fogB, zone);
    scene.fog.near = 52 - zone * 12;
    scene.fog.far = 248 - zone * 44;
    sun.color.lerpColors(ZONE.sunA, ZONE.sunB, zone);
    sun.intensity = 3.1 - zone * 0.85;
    hemi.color.lerpColors(ZONE.hemiA, ZONE.hemiB, zone);
    hemi.intensity = 0.95 - zone * 0.3;
    bounce.intensity = 0.5 - zone * 0.16;
    groundMat.color.lerpColors(ZONE.gndA, ZONE.gndB, zone);
    grassMat.color.lerpColors(ZONE.grassA, ZONE.grassB, zone);
    skyMat.uniforms.uDark.value = zone;
    waterMat.uniforms.uDark.value = zone;
    waterMat.uniforms.uFogColor.value.copy(scene.fog.color);
    waterMat.uniforms.uFog.value.set(scene.fog.near, scene.fog.far);
  }

  function setQuality(level) { // 2 = plein, 1 = ombres reduites, 0 = leger iPhone
    const size = level >= 2 ? 2048 : level === 1 ? 1024 : 512;
    if (sun.shadow.mapSize.x !== size) {
      sun.shadow.mapSize.set(size, size);
      if (sun.shadow.map) { sun.shadow.map.dispose(); sun.shadow.map = null; }
    }
    grassIM.count = level >= 2 ? GRASS_N : level === 1 ? 1100 : 750;
    motes.visible = level > 0;
  }
  return {
    update, obstacles, coins, emitDust, emitSplash, sun, setQuality,
    rivers, riverHalfWidth: RIVER_HALF, corridorHalfWidth: CORRIDOR,
  };
}
