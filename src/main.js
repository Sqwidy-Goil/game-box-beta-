import * as THREE from 'three';
import { SPECIES, buildAnimal, animateAnimal, buildRider, mat } from './characters.js';
import { audio } from './audio.js';

const $ = id => document.getElementById(id);
const dom = {
  hud: $('hud'), dist: $('dist'), best: $('best'), coins: $('coins'),
  muteBtn: $('muteBtn'), pauseBtn: $('pauseBtn'),
  mountCard: $('mountCard'), mountName: $('mountName'), mountTag: $('mountTag'),
  mountDot: $('mountDot'), rageFill: $('rageFill'), rageLabel: $('rageLabel'),
  toast: $('toast'), hint: $('hint'), vignette: $('vignette'),
  menu: $('menu'), playBtn: $('playBtn'), menuBest: $('menuBest'), roster: $('roster'),
  over: $('over'), overTitle: $('overTitle'), overScore: $('overScore'),
  overDist: $('overDist'), overCoins: $('overCoins'), overRides: $('overRides'),
  overBest: $('overBest'), recordBadge: $('recordBadge'),
  retryBtn: $('retryBtn'), menuBtn: $('menuBtn'),
  pauseScr: $('pauseScr'), resumeBtn: $('resumeBtn'), restartBtn: $('restartBtn'), quitBtn: $('quitBtn'),
  loading: $('loading'), fatal: $('fatal'),
};

const rand = (a, b) => a + Math.random() * (b - a);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const pick = arr => arr[Math.floor(Math.random() * arr.length)];
const n2 = (x, z) => (Math.sin(x * 0.35 + z * 0.21) + Math.sin(x * 0.11 - z * 0.43 + 1.7) + Math.sin(x * 0.71 + z * 0.53 + 4.2)) / 3;

let renderer;
try {
  renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
} catch (e) {
  dom.loading.style.display = 'none';
  dom.fatal.style.display = 'flex';
  throw e;
}
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.12;
renderer.outputColorSpace = THREE.SRGBColorSpace;
$('game').appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.fog = new THREE.Fog(0xf7d9a4, 70, 230);
const camera = new THREE.PerspectiveCamera(68, window.innerWidth / window.innerHeight, 0.1, 600);
camera.position.set(0, 6, 11);

const hemi = new THREE.HemisphereLight(0xcfe8ff, 0x9a7a40, 1.15);
scene.add(hemi);
const sun = new THREE.DirectionalLight(0xfff2c8, 2.6);
sun.castShadow = true;
sun.shadow.mapSize.set(1024, 1024);
sun.shadow.camera.left = -20; sun.shadow.camera.right = 20;
sun.shadow.camera.top = 20; sun.shadow.camera.bottom = -20;
sun.shadow.camera.near = 1; sun.shadow.camera.far = 110;
sun.shadow.bias = -0.002;
scene.add(sun, sun.target);

function canvasTex(draw, size = 128) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  draw(c.getContext('2d'), size);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
const dustTex = canvasTex((g, s) => {
  const gr = g.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
  gr.addColorStop(0, 'rgba(255,240,210,0.9)');
  gr.addColorStop(0.5, 'rgba(230,200,150,0.4)');
  gr.addColorStop(1, 'rgba(230,200,150,0)');
  g.fillStyle = gr; g.fillRect(0, 0, s, s);
});
const sunTex = canvasTex((g, s) => {
  const gr = g.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
  gr.addColorStop(0, 'rgba(255,250,230,1)');
  gr.addColorStop(0.25, 'rgba(255,225,160,0.9)');
  gr.addColorStop(0.6, 'rgba(255,190,110,0.25)');
  gr.addColorStop(1, 'rgba(255,190,110,0)');
  g.fillStyle = gr; g.fillRect(0, 0, s, s);
}, 256);
const cloudTex = canvasTex((g, s) => {
  g.fillStyle = 'rgba(0,0,0,0)';
  for (const [x, y, r] of [[0.3, 0.6, 0.22], [0.5, 0.5, 0.28], [0.7, 0.6, 0.2], [0.45, 0.65, 0.24], [0.6, 0.66, 0.18]]) {
    const gr = g.createRadialGradient(x * s, y * s, 0, x * s, y * s, r * s);
    gr.addColorStop(0, 'rgba(255,250,240,0.85)');
    gr.addColorStop(1, 'rgba(255,250,240,0)');
    g.fillStyle = gr; g.fillRect(0, 0, s, s);
  }
}, 256);

const skyGeo = new THREE.SphereGeometry(420, 20, 14);
const skyMat = new THREE.ShaderMaterial({
  side: THREE.BackSide, depthWrite: false, fog: false,
  uniforms: {
    top: { value: new THREE.Color(0x2f9fd8) },
    mid: { value: new THREE.Color(0x7fc8e8) },
    hor: { value: new THREE.Color(0xffe3ae) },
  },
  vertexShader: 'varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
  fragmentShader: `varying vec3 vP; uniform vec3 top; uniform vec3 mid; uniform vec3 hor;
    void main(){ float h = normalize(vP).y;
      vec3 c = mix(hor, mid, smoothstep(0.0, 0.18, h));
      c = mix(c, top, smoothstep(0.18, 0.65, h));
      gl_FragColor = vec4(c, 1.0); }`,
});
const sky = new THREE.Mesh(skyGeo, skyMat);
scene.add(sky);
const sunSprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: sunTex, fog: false, depthWrite: false, transparent: true }));
sunSprite.scale.set(110, 110, 1);
scene.add(sunSprite);

function makeGroundGeo() {
  const geo = new THREE.PlaneGeometry(260, 240, 52, 60);
  geo.rotateX(-Math.PI / 2);
  const pos = geo.attributes.position;
  const colors = new Float32Array(pos.count * 3);
  const grassA = new THREE.Color(0xa8c04a), grassB = new THREE.Color(0x7fa03a);
  const dirtA = new THREE.Color(0xc98d4e), dirtB = new THREE.Color(0xb0763c);
  const c = new THREE.Color();
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), z = pos.getZ(i);
    const n = n2(x, z) * 0.5 + 0.5;
    const path = 1 - clamp((Math.abs(x) - 6.2 + n * 2.5) / 4, 0, 1);
    c.copy(grassA).lerp(grassB, n);
    const d = dirtA.clone().lerp(dirtB, n2(x * 2.3, z * 1.7) * 0.5 + 0.5);
    c.lerp(d, path);
    colors[i * 3] = c.r; colors[i * 3 + 1] = c.g; colors[i * 3 + 2] = c.b;
    const outside = clamp((Math.abs(x) - 10) / 8, 0, 1);
    pos.setY(i, outside * (Math.round((n2(x * 0.5, z * 0.3) * 0.5 + 0.5) * 3) / 3) * 1.6);
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  return geo;
}
const groundGeo = makeGroundGeo();
const groundMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 0 });
const tiles = [];
for (let i = 0; i < 2; i++) {
  const m = new THREE.Mesh(groundGeo, groundMat);
  m.receiveShadow = true;
  m.position.z = -100 - i * 240;
  scene.add(m);
  tiles.push(m);
}

function mergeGeos(geos) {
  let total = 0;
  const nis = geos.map(g => g.toNonIndexed());
  nis.forEach(g => total += g.attributes.position.count);
  const p = new Float32Array(total * 3), nrm = new Float32Array(total * 3);
  let o = 0;
  for (const g of nis) {
    p.set(g.attributes.position.array, o * 3);
    nrm.set(g.attributes.normal.array, o * 3);
    o += g.attributes.position.count;
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(p, 3));
  out.setAttribute('normal', new THREE.BufferAttribute(nrm, 3));
  return out;
}
const tuftGeo = mergeGeos([0, 1, 2].map(i => {
  const g = new THREE.ConeGeometry(0.07, 0.55, 4);
  g.translate((i - 1) * 0.09, 0.27, (i % 2) * 0.08);
  g.rotateZ((i - 1) * 0.22);
  return g;
}));
const GRASS_N = 820;
const grass = new THREE.InstancedMesh(tuftGeo, new THREE.MeshStandardMaterial({ roughness: 1, flatShading: true }), GRASS_N);
grass.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
const grassData = [];
const dummy = new THREE.Object3D();
const gc = new THREE.Color();
for (let i = 0; i < GRASS_N; i++) {
  const d = { x: (Math.random() < 0.6 ? rand(-22, 22) : rand(-75, 75)), z: rand(-200, 25), s: rand(0.9, 2.0), r: rand(0, Math.PI * 2) };
  grassData.push(d);
  dummy.position.set(d.x, 0, d.z);
  dummy.rotation.set(0, d.r, 0);
  dummy.scale.setScalar(d.s);
  dummy.updateMatrix();
  grass.setMatrixAt(i, dummy.matrix);
  gc.setHSL(0.17 + Math.random() * 0.07, 0.55, 0.34 + Math.random() * 0.16);
  grass.setColorAt(i, gc);
}
grass.instanceColor.needsUpdate = true;
scene.add(grass);

const FLOWER_N = 150;
const flowers = new THREE.InstancedMesh(
  new THREE.SphereGeometry(0.1, 6, 5),
  new THREE.MeshStandardMaterial({ roughness: 0.7, flatShading: true }),
  FLOWER_N
);
flowers.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
const flowerData = [];
const FLOWER_COLORS = [0xff2e88, 0xffc93c, 0xfff3dc, 0xe63946, 0x37a0f2];
for (let i = 0; i < FLOWER_N; i++) {
  const d = { x: (Math.random() < 0.5 ? -1 : 1) * rand(8.5, 45), z: rand(-200, 25), s: rand(0.7, 1.5) };
  flowerData.push(d);
  dummy.position.set(d.x, 0.14, d.z);
  dummy.rotation.set(0, 0, 0);
  dummy.scale.setScalar(d.s);
  dummy.updateMatrix();
  flowers.setMatrixAt(i, dummy.matrix);
  gc.setHex(pick(FLOWER_COLORS));
  flowers.setColorAt(i, gc);
}
flowers.instanceColor.needsUpdate = true;
scene.add(flowers);

function buildAcacia() {
  const g = new THREE.Group();
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.32, 2.8, 7), mat(0x8a6a3a));
  trunk.position.y = 1.4;
  trunk.rotation.z = rand(-0.12, 0.12);
  g.add(trunk);
  for (const s of [-1, 1]) {
    const br = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.12, 1.6, 6), mat(0x8a6a3a));
    br.position.set(s * 0.7, 2.9, 0);
    br.rotation.z = s * 0.8;
    g.add(br);
  }
  for (const [x, y, z, r] of [[0, 3.7, 0, 2.7], [-1.5, 3.4, 0.4, 1.6], [1.6, 3.5, -0.3, 1.7]]) {
    const c = new THREE.Mesh(new THREE.SphereGeometry(r, 9, 6), mat(0x6fa03c));
    c.position.set(x, y, z);
    c.scale.y = 0.3;
    g.add(c);
  }
  const top = new THREE.Mesh(new THREE.SphereGeometry(1.9, 9, 6), mat(0x8ab84a));
  top.position.set(0.2, 4.05, 0);
  top.scale.y = 0.26;
  g.add(top);
  const blob = new THREE.Mesh(new THREE.CircleGeometry(2.6, 14), new THREE.MeshBasicMaterial({ color: 0x1a1006, transparent: true, opacity: 0.14, depthWrite: false }));
  blob.rotation.x = -Math.PI / 2; blob.position.y = 0.02;
  g.add(blob);
  return g;
}
const trees = [];
for (let i = 0; i < 22; i++) {
  const g = buildAcacia();
  const s = rand(0.8, 1.7);
  g.scale.setScalar(s);
  g.rotation.y = rand(0, Math.PI * 2);
  const side = Math.random() < 0.5 ? -1 : 1;
  g.position.set(side * rand(13, 68), 0, rand(-210, 25));
  scene.add(g);
  trees.push(g);
}

const hills = [];
for (let i = 0; i < 9; i++) {
  const h = new THREE.Mesh(new THREE.ConeGeometry(rand(26, 48), rand(9, 20), 7), mat(0xa9b060));
  const side = i % 2 ? -1 : 1;
  h.position.set(side * rand(70, 120), -1, -i * 20 - rand(0, 25));
  h.rotation.y = rand(0, 3);
  scene.add(h);
  hills.push(h);
}

const clouds = [];
for (let i = 0; i < 8; i++) {
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: cloudTex, transparent: true, opacity: rand(0.65, 0.95), fog: false, depthWrite: false }));
  s.scale.set(rand(30, 54), rand(11, 19), 1);
  s.position.set(rand(-120, 120), rand(34, 60), rand(-240, 20));
  scene.add(s);
  clouds.push(s);
}

const birds = [];
for (let i = 0; i < 4; i++) {
  const b = new THREE.Group();
  const wingGeo = new THREE.PlaneGeometry(0.9, 0.22);
  const wm = new THREE.MeshBasicMaterial({ color: 0x3a2f22, side: THREE.DoubleSide });
  const w1 = new THREE.Mesh(wingGeo, wm); w1.position.x = -0.45;
  const w2 = new THREE.Mesh(wingGeo, wm); w2.position.x = 0.45;
  b.add(w1, w2);
  b.userData = { w1, w2, cx: rand(-25, 25), cz: -rand(60, 150), r: rand(6, 14), sp: rand(0.3, 0.6), ph: rand(0, 6), y: rand(16, 26) };
  scene.add(b);
  birds.push(b);
}

const obstacles = [];
function buildObstacle(type) {
  const g = new THREE.Group();
  let r = 1;
  if (type === 0) {
    const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(rand(0.75, 1.15), 0), mat(0x8a7a66));
    rock.scale.y = 0.8;
    rock.rotation.set(rand(0, 3), rand(0, 3), rand(0, 3));
    rock.position.y = 0.55;
    rock.castShadow = true;
    g.add(rock);
    r = 1.0;
  } else if (type === 1) {
    const mound = new THREE.Mesh(new THREE.ConeGeometry(0.95, 1.7, 8), mat(0x9a5f35));
    mound.position.y = 0.85;
    mound.castShadow = true;
    g.add(mound);
    const tip = new THREE.Mesh(new THREE.ConeGeometry(0.3, 0.5, 6), mat(0x7a4a28));
    tip.position.y = 1.8;
    g.add(tip);
    r = 0.95;
  } else {
    for (const [x, y, z, rr] of [[0, 0.5, 0, 0.6], [-0.4, 0.4, 0.2, 0.45], [0.4, 0.42, -0.15, 0.42]]) {
      const b = new THREE.Mesh(new THREE.SphereGeometry(rr, 8, 6), mat(0x6a7a30));
      b.position.set(x, y, z);
      b.castShadow = true;
      g.add(b);
    }
    r = 0.9;
  }
  g.userData.r = r;
  return g;
}
for (let i = 0; i < 24; i++) {
  const g = buildObstacle(i % 3);
  g.position.set(rand(-8, 8), 0, -rand(45, 210));
  scene.add(g);
  obstacles.push({ g, x: g.position.x, z: g.position.z, r: g.userData.r });
}

const coins = [];
const coinGeo = new THREE.TorusGeometry(0.34, 0.11, 8, 18);
const coinMat = new THREE.MeshStandardMaterial({ color: 0xffc93c, roughness: 0.25, metalness: 0.7, emissive: 0x664400, emissiveIntensity: 0.4 });
for (let i = 0; i < 18; i++) {
  const m = new THREE.Mesh(coinGeo, coinMat);
  m.position.set(rand(-6.5, 6.5), 1.1, -rand(35, 200));
  scene.add(m);
  coins.push({ m, x: m.position.x, z: m.position.z, ph: rand(0, 6), taken: false });
}

const dustPool = [];
for (let i = 0; i < 30; i++) {
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: dustTex, transparent: true, opacity: 0, depthWrite: false }));
  s.visible = false;
  scene.add(s);
  dustPool.push({ s, life: 0, max: 1, vx: 0, vy: 0, vz: 0, sc: 1 });
}
function spawnDust(x, y, z, n, spread = 0.5, tint = 0xd9b45b, sc = 1) {
  for (let i = 0; i < n; i++) {
    const d = dustPool.find(p => p.life <= 0);
    if (!d) return;
    d.life = d.max = rand(0.4, 0.8);
    d.s.visible = true;
    d.s.position.set(x + rand(-spread, spread), y + rand(0, 0.3), z + rand(-spread, spread));
    d.vx = rand(-1, 1); d.vy = rand(0.8, 2.2); d.vz = rand(0.5, 2);
    d.sc = sc * rand(0.6, 1.3);
    d.s.material.color.setHex(tint);
    d.s.material.opacity = 0.7;
  }
}
function updateDust(dt) {
  for (const d of dustPool) {
    if (d.life <= 0) continue;
    d.life -= dt;
    if (d.life <= 0) { d.s.visible = false; continue; }
    d.s.position.x += d.vx * dt;
    d.s.position.y += d.vy * dt;
    d.s.position.z += d.vz * dt;
    d.vy -= 1.5 * dt;
    const k = d.life / d.max;
    d.s.material.opacity = 0.65 * k;
    const s = d.sc * (1.6 - k);
    d.s.scale.set(s, s, 1);
  }
}

const wildPool = [];
const activeWilds = [];
for (let i = 0; i < 18; i++) {
  const sp = SPECIES[i % SPECIES.length];
  const a = buildAnimal(sp.id);
  a.species = sp;
  a.phase = rand(0, 6);
  a.baseY = sp.fly ? 1.05 : 0;
  a.x = 0; a.z = 0; a.speed = sp.speed * 0.55; a.angry = false; a.cool = 0;
  a.group.visible = false;
  scene.add(a.group);
  wildPool.push(a);
}
function spawnWild(zMin = 35, zMax = 95) {
  const a = wildPool.find(w => !activeWilds.includes(w) && w !== mount);
  if (!a) return null;
  a.z = player.z - rand(zMin, zMax);
  a.x = rand(-7.5, 7.5);
  a.angry = false;
  a.cool = 0;
  a.speed = a.species.speed * 0.55 * rand(0.92, 1.08);
  a.group.visible = true;
  a.group.rotation.set(0, 0, 0);
  activeWilds.push(a);
  return a;
}

const demo = buildAnimal('tralalero');
demo.species = SPECIES[0];
demo.phase = 0;
demo.baseY = 0;
demo.x = 0; demo.z = 0;
scene.add(demo.group);

const rider = buildRider();
scene.add(rider.group);

const ring = new THREE.Mesh(
  new THREE.TorusGeometry(1.15, 0.08, 8, 28),
  new THREE.MeshBasicMaterial({ color: 0xffc93c, transparent: true, opacity: 0.95 })
);
ring.rotation.x = -Math.PI / 2;
ring.visible = false;
scene.add(ring);
const rope = new THREE.Mesh(
  new THREE.CylinderGeometry(0.045, 0.045, 1, 6),
  new THREE.MeshBasicMaterial({ color: 0xffc93c })
);
rope.visible = false;
rope.frustumCulled = false;
scene.add(rope);
const airBlob = new THREE.Mesh(
  new THREE.CircleGeometry(0.6, 16),
  new THREE.MeshBasicMaterial({ color: 0x1a1006, transparent: true, opacity: 0.25, depthWrite: false })
);
airBlob.rotation.x = -Math.PI / 2;
airBlob.visible = false;
scene.add(airBlob);

const player = { x: 0, y: 0, z: 0, vy: 0, vz: 0, targetX: 0 };
let mount = null;
const G = {
  mode: 'menu', paused: false, sub: 'ride',
  dist: 0, coins: 0, rides: 0,
  best: parseInt(localStorage.getItem('brainrot-best') || '0', 10),
  speed: 10, rage: 0, rageGrace: 2, lastLasso: 6.6,
  holding: false, lassoHold: false, target: null,
  crashT: 0, crashSpin: 0, tween: null,
  shake: 0, time: 0, stride: 0, hintT: 0,
  discovered: new Set(),
};

function setMount(a) {
  mount = a;
  a.group.traverse(o => { if (o.isMesh && o !== a.blob) o.castShadow = true; });
}
function releaseMount(angry) {
  if (!mount) return;
  mount.group.traverse(o => { if (o.isMesh) o.castShadow = false; });
  mount.angry = angry;
  mount.cool = 0.9;
  mount.speed = mount.species.speed * (angry ? 1.5 : 0.6);
  if (activeWilds.length < 16) activeWilds.push(mount);
  else mount.group.visible = false;
  mount = null;
}

function resetGame() {
  player.x = 0; player.y = 0; player.z = 0; player.vy = 0; player.vz = 0; player.targetX = 0;
  G.dist = 0; G.coins = 0; G.rides = 0; G.rage = 0; G.speed = 10; G.rageGrace = 2;
  G.sub = 'ride'; G.holding = false; G.lassoHold = false; G.target = null;
  G.tween = null; G.shake = 0; G.crashT = 0; G.hintT = 6;
  for (const w of activeWilds) w.group.visible = false;
  activeWilds.length = 0;
  if (mount) { mount.group.visible = false; mount = null; }
  const start = wildPool.find(w => w.species.id === 'tralalero');
  start.x = 0; start.z = 0; start.angry = false;
  start.group.visible = true;
  start.group.rotation.set(0, 0, 0);
  setMount(start);
  for (let i = 0; i < 10; i++) spawnWild(30, 110);
  for (const o of obstacles) {
    o.z = -rand(70, 215); o.x = rand(-8, 8);
    o.g.position.set(o.x, 0, o.z);
  }
  for (const c of coins) {
    c.z = -rand(35, 205); c.x = rand(-6.5, 6.5); c.taken = false;
    c.m.visible = true;
    c.m.position.set(c.x, 1.1, c.z);
  }
  for (const t of tiles) t.position.z = -100 - tiles.indexOf(t) * 240;
  rider.group.rotation.set(0, 0, 0);
  ring.visible = false; rope.visible = false;
  updateMountCard();
}

function toast(text, color = '#ffc93c') {
  dom.toast.textContent = text;
  dom.toast.style.setProperty('--toast-c', color);
  dom.toast.classList.remove('show');
  void dom.toast.offsetWidth;
  dom.toast.classList.add('show');
}

function updateMountCard() {
  if (!mount) return;
  dom.mountName.textContent = mount.species.name;
  dom.mountTag.textContent = mount.species.tag;
  dom.mountDot.style.background = mount.species.css;
}

function doJump() {
  if (G.sub !== 'ride' || !mount) return;
  G.sub = 'air';
  G.lastLasso = mount.species.lasso * Math.max(0.75, 1 - 0.03 * G.rides);
  player.y = mount.group.position.y + mount.species.ride;
  player.vy = 9.6;
  player.vz = -(G.speed * 1.25 + 4);
  releaseMount(false);
  G.holding = false;
  audio.jump();
  spawnDust(player.x, 0.2, player.z, 5, 0.6);
}

function buck() {
  G.sub = 'air';
  G.lastLasso = mount.species.lasso * Math.max(0.75, 1 - 0.03 * G.rides);
  player.y = mount.group.position.y + mount.species.ride;
  player.vy = 10.5;
  player.vz = -(G.speed * 1.3 + 4);
  releaseMount(true);
  G.shake = 0.55;
  audio.buck();
  audio.rage();
  toast('ÉJECTÉ ! Attrape une nouvelle monture !', '#ff4d5e');
  dom.vignette.classList.add('rage');
  setTimeout(() => dom.vignette.classList.remove('rage'), 700);
  spawnDust(player.x, 0.3, player.z, 8, 0.8, 0xe08a5a);
}

function startMount(w) {
  const idx = activeWilds.indexOf(w);
  if (idx >= 0) activeWilds.splice(idx, 1);
  G.tween = { t: 0, fx: player.x, fy: player.y, fz: player.z, w };
  G.sub = 'mount';
  G.lassoHold = false;
  G.target = null;
  ring.visible = false; rope.visible = false;
  setMount(w);
  G.rage = 0;
  G.rageGrace = 0.8;
  G.rides++;
  updateMountCard();
  audio.mount(1 + SPECIES.indexOf(w.species) * 0.08);
  spawnWild();
  if (!G.discovered.has(w.species.id)) {
    G.discovered.add(w.species.id);
    toast(w.species.name + ' dompté !', w.species.css);
  }
}

function crash() {
  if (G.sub === 'crash') return;
  G.sub = 'crash';
  G.crashT = 1.15;
  G.crashSpin = rand(6, 10) * (Math.random() < 0.5 ? -1 : 1);
  player.vy = 5;
  player.vz = -G.speed * 0.4;
  G.shake = 0.9;
  releaseMount(true);
  audio.crash();
  spawnDust(player.x, 0.4, player.z, 14, 1.1, 0xd9a05a, 1.5);
  dom.vignette.classList.add('crash');
  setTimeout(() => dom.vignette.classList.remove('crash'), 900);
}

function gameOver() {
  G.mode = 'over';
  const score = Math.floor(G.dist) + G.coins * 25;
  const isRecord = score > G.best;
  if (isRecord) {
    G.best = score;
    localStorage.setItem('brainrot-best', String(score));
    audio.record();
  }
  dom.overScore.textContent = score.toLocaleString('fr-FR');
  dom.overDist.textContent = Math.floor(G.dist) + ' m';
  dom.overCoins.textContent = String(G.coins);
  dom.overRides.textContent = String(G.rides);
  dom.overBest.textContent = G.best.toLocaleString('fr-FR');
  dom.recordBadge.style.display = isRecord ? 'inline-block' : 'none';
  dom.overTitle.textContent = pick(['PERCUTÉ !', 'MAMMA MIA !', 'CHE CADUTA !', 'AÏE AÏE AÏE !']);
  dom.hud.classList.add('hidden');
  dom.mountCard.classList.add('hidden');
  dom.hint.classList.add('hidden');
  dom.over.classList.remove('hidden');
}

function startGame() {
  audio.init();
  audio.click();
  resetGame();
  G.mode = 'play';
  G.paused = false;
  dom.menu.classList.add('hidden');
  dom.over.classList.add('hidden');
  dom.pauseScr.classList.add('hidden');
  dom.hud.classList.remove('hidden');
  dom.mountCard.classList.remove('hidden');
  dom.hint.classList.remove('hidden');
  demo.group.visible = false;
}

function toMenu() {
  G.mode = 'menu';
  G.paused = false;
  dom.over.classList.add('hidden');
  dom.pauseScr.classList.add('hidden');
  dom.hud.classList.add('hidden');
  dom.mountCard.classList.add('hidden');
  dom.hint.classList.add('hidden');
  dom.menu.classList.remove('hidden');
  dom.menuBest.textContent = G.best.toLocaleString('fr-FR');
  demo.group.visible = true;
  if (mount) { mount.group.visible = false; mount = null; }
  for (const w of activeWilds) w.group.visible = false;
  activeWilds.length = 0;
  for (let i = 0; i < 6; i++) {
    const w = wildPool[i];
    const ang = (i / 6) * Math.PI * 2;
    w.x = Math.sin(ang) * rand(7, 12);
    w.z = Math.cos(ang) * rand(7, 12);
    w.group.visible = true;
    w.group.position.set(w.x, w.baseY, w.z);
    w.group.rotation.y = ang + Math.PI;
    activeWilds.push(w);
  }
  ring.visible = false; rope.visible = false;
}

function setPaused(p) {
  if (G.mode !== 'play') return;
  G.paused = p;
  dom.pauseScr.classList.toggle('hidden', !p);
}

let pointerId = null, lastPX = 0;
const keys = { left: false, right: false };
const canvas = renderer.domElement;
canvas.addEventListener('pointerdown', e => {
  audio.init();
  if (G.mode !== 'play' || G.paused) return;
  pointerId = e.pointerId;
  lastPX = e.clientX;
  try { canvas.setPointerCapture(e.pointerId); } catch (_) {}
  if (G.sub === 'ride') G.holding = true;
  else if (G.sub === 'air') { G.lassoHold = true; audio.lasso(); }
});
canvas.addEventListener('pointermove', e => {
  if (e.pointerId !== pointerId || G.mode !== 'play' || G.paused) return;
  const dx = e.clientX - lastPX;
  lastPX = e.clientX;
  if (G.sub === 'ride' && G.holding) player.targetX = clamp(player.targetX + dx * 0.045, -8.2, 8.2);
});
function pointerRelease(e) {
  if (e.pointerId !== pointerId) return;
  pointerId = null;
  if (G.mode !== 'play' || G.paused) { G.holding = false; G.lassoHold = false; return; }
  if (G.sub === 'ride' && G.holding) doJump();
  else if (G.sub === 'air' && G.lassoHold) {
    G.lassoHold = false;
    if (G.target) startMount(G.target);
  }
  G.holding = false;
}
canvas.addEventListener('pointerup', pointerRelease);
canvas.addEventListener('pointercancel', pointerRelease);
canvas.addEventListener('contextmenu', e => e.preventDefault());

window.addEventListener('keydown', e => {
  if (e.repeat) return;
  if (e.code === 'ArrowLeft' || e.code === 'KeyA') keys.left = true;
  if (e.code === 'ArrowRight' || e.code === 'KeyD') keys.right = true;
  if (e.code === 'Space') {
    e.preventDefault();
    audio.init();
    if (G.mode === 'menu') { startGame(); return; }
    if (G.mode === 'over') { startGame(); return; }
    if (G.mode !== 'play' || G.paused) return;
    if (G.sub === 'ride') G.holding = true;
    else if (G.sub === 'air') { G.lassoHold = true; audio.lasso(); }
  }
  if (e.code === 'Escape' && G.mode === 'play') setPaused(!G.paused);
});
window.addEventListener('keyup', e => {
  if (e.code === 'ArrowLeft' || e.code === 'KeyA') keys.left = false;
  if (e.code === 'ArrowRight' || e.code === 'KeyD') keys.right = false;
  if (e.code === 'Space') {
    if (G.mode !== 'play' || G.paused) { G.holding = false; G.lassoHold = false; return; }
    if (G.sub === 'ride' && G.holding) doJump();
    else if (G.sub === 'air' && G.lassoHold) {
      G.lassoHold = false;
      if (G.target) startMount(G.target);
    }
    G.holding = false;
  }
});

dom.playBtn.addEventListener('click', startGame);
dom.retryBtn.addEventListener('click', startGame);
dom.menuBtn.addEventListener('click', () => { audio.click(); toMenu(); });
dom.pauseBtn.addEventListener('click', () => { audio.click(); setPaused(true); });
dom.resumeBtn.addEventListener('click', () => { audio.click(); setPaused(false); });
dom.restartBtn.addEventListener('click', startGame);
dom.quitBtn.addEventListener('click', () => { audio.click(); toMenu(); });
dom.muteBtn.addEventListener('click', () => {
  audio.init();
  audio.setMuted(!audio.muted);
  dom.muteBtn.classList.toggle('muted', audio.muted);
  dom.muteBtn.setAttribute('aria-label', audio.muted ? 'Activer le son' : 'Couper le son');
  $('soundOn').style.display = audio.muted ? 'none' : 'block';
  $('soundOff').style.display = audio.muted ? 'block' : 'none';
});
document.addEventListener('visibilitychange', () => {
  if (document.hidden && G.mode === 'play' && !G.paused) setPaused(true);
});

function findTarget() {
  let best = null, bestD = Infinity;
  for (const w of activeWilds) {
    if (w.cool > 0) continue;
    const dz = w.z - player.z;
    if (dz > 3.5 || dz < -20) continue;
    const d = Math.hypot(w.x - player.x, dz);
    if (d < G.lastLasso && d < bestD) { bestD = d; best = w; }
  }
  return best;
}

const _ropeDir = new THREE.Vector3();
const _ropeUp = new THREE.Vector3(0, 1, 0);
function updateRope() {
  if (G.sub === 'air' && G.lassoHold && G.target) {
    const t = G.target;
    ring.visible = true;
    ring.position.set(t.x, 0.08, t.z);
    const pulse = 1 + Math.sin(G.time * 10) * 0.1;
    ring.scale.set(pulse, pulse, 1);
    rope.visible = true;
    const sx = player.x + 0.25, sy = player.y + 0.5, sz = player.z;
    const ex = t.x, ey = t.group.position.y + t.species.ride * 0.7, ez = t.z;
    const mx = (sx + ex) / 2, my = (sy + ey) / 2 + 0.5, mz = (sz + ez) / 2;
    const dir = _ropeDir.set(ex - sx, ey - sy, ez - sz);
    const len = dir.length();
    rope.position.set(mx, my, mz);
    rope.scale.set(1, len, 1);
    rope.quaternion.setFromUnitVectors(_ropeUp, dir.normalize());
    rider.parts.armR.rotation.z = -2.4;
  } else {
    ring.visible = false;
    rope.visible = false;
    rider.parts.armR.rotation.z = -0.6;
  }
  if (G.sub === 'air' || G.sub === 'mount') {
    airBlob.visible = true;
    airBlob.position.set(player.x, 0.045, player.z);
    const k = clamp(1 - player.y * 0.09, 0.35, 1);
    airBlob.scale.setScalar(clamp(1.25 - player.y * 0.1, 0.5, 1.25));
    airBlob.material.opacity = 0.26 * k;
  } else {
    airBlob.visible = false;
  }
}

function collectCoins() {
  for (const c of coins) {
    if (c.taken) continue;
    const dz = c.z - player.z;
    if (Math.abs(dz) > 2.5) continue;
    if (Math.hypot(c.x - player.x, dz) < 1.5 && Math.abs(player.y + 0.8 - c.m.position.y) < 2.2) {
      c.taken = true;
      c.m.visible = false;
      G.coins++;
      audio.coin();
      spawnDust(c.x, 1.1, c.z, 4, 0.3, 0xffc93c, 0.7);
    }
  }
}

function updatePlay(dt) {
  G.time += dt;
  if (G.hintT > 0) {
    G.hintT -= dt;
    if (G.hintT <= 0) dom.hint.classList.add('hidden');
  }
  const steer = (keys.right ? 1 : 0) - (keys.left ? 1 : 0);
  if (steer) player.targetX = clamp(player.targetX + steer * 13 * dt, -8.2, 8.2);

  if (G.sub === 'ride' && mount) {
    G.speed = mount.species.speed + Math.min(9, G.dist * 0.005);
    player.z -= G.speed * dt;
    player.x += (player.targetX - player.x) * Math.min(1, dt * 8);
    mount.x = player.x; mount.z = player.z;
    animateAnimal(mount, G.time, true);
    mount.group.position.x = mount.x;
    mount.group.position.z = mount.z;
    mount.group.rotation.z = (player.targetX - player.x) * -0.06;
    player.y = mount.group.position.y + mount.species.ride;
    G.dist += G.speed * dt;
    if (G.rageGrace > 0) G.rageGrace -= dt;
    else G.rage += dt / mount.species.rage;
    G.stride -= dt * G.speed * 0.5;
    if (G.stride <= 0) {
      G.stride = 1;
      audio.hoof(mount.species.fly ? 0.4 : 1);
      spawnDust(player.x + rand(-0.4, 0.4), 0.1, player.z + 0.8, 2, 0.3);
    }
    if (G.rage >= 1) buck();
    else if (G.rage > 0.72 && Math.floor(G.time * 3) % 2 === 0) {
      mount.group.position.x += rand(-0.05, 0.05);
    }
    for (const o of obstacles) {
      const dz = o.z - player.z;
      if (Math.abs(dz) < 3 && Math.hypot(o.x - player.x, dz) < o.r + 0.55) { crash(); break; }
    }
  } else if (G.sub === 'air') {
    player.vy -= 24 * dt;
    player.y += player.vy * dt;
    player.z += player.vz * dt;
    player.vz *= 1 - 0.12 * dt;
    player.x += (player.targetX - player.x) * Math.min(1, dt * 3);
    G.dist += Math.abs(player.vz) * dt;
    G.target = G.lassoHold ? findTarget() : null;
    for (const w of activeWilds) {
      if (w.cool <= 0 && Math.hypot(w.x - player.x, w.z - player.z) < 1.9 && player.y < w.group.position.y + w.species.ride + 1.0 && player.y > 0.2) {
        startMount(w);
        break;
      }
    }
    if (G.sub === 'air' && player.y <= 0.08) { player.y = 0; crash(); }
  } else if (G.sub === 'mount' && G.tween) {
    const tw = G.tween;
    tw.t += dt / 0.22;
    const w = tw.w;
    w.z -= w.species.speed * 0.55 * dt;
    animateAnimal(w, G.time, true);
    w.group.position.x = w.x; w.group.position.z = w.z;
    const k = Math.min(1, tw.t);
    const e = 1 - (1 - k) * (1 - k);
    const tx = w.x, ty = w.group.position.y + w.species.ride, tz = w.z;
    player.x = tw.fx + (tx - tw.fx) * e;
    player.y = tw.fy + (ty - tw.fy) * e + Math.sin(k * Math.PI) * 1.1;
    player.z = tw.fz + (tz - tw.fz) * e;
    G.dist += G.speed * dt * 0.6;
    if (k >= 1) {
      G.sub = 'ride';
      G.tween = null;
      player.targetX = w.x;
      spawnDust(player.x, 0.15, player.z, 5, 0.5);
    }
  } else if (G.sub === 'crash') {
    G.crashT -= dt;
    player.vy -= 20 * dt;
    player.y = Math.max(0.15, player.y + player.vy * dt);
    if (player.y <= 0.15 && player.vy < 0) player.vy = Math.abs(player.vy) * 0.3;
    player.z += player.vz * dt;
    player.vz *= 1 - 2.5 * dt;
    rider.group.rotation.x += G.crashSpin * dt;
    rider.group.rotation.z += G.crashSpin * 0.6 * dt;
    if (G.crashT <= 0) gameOver();
  }

  collectCoins();

  for (let i = activeWilds.length - 1; i >= 0; i--) {
    const w = activeWilds[i];
    if (w.cool > 0) w.cool -= dt;
    w.z -= w.speed * (w.angry ? 1.6 : 1) * dt;
    w.x = clamp(w.x + Math.sin(G.time * 0.6 + w.phase) * dt * 0.7, -8, 8);
    animateAnimal(w, G.time, true);
    w.group.position.x = w.x;
    w.group.position.z = w.z;
    w.group.rotation.z = Math.sin(G.time * 0.6 + w.phase) * 0.04;
    if (w.z > player.z + 28 || w.z < player.z - 240) {
      if (w.angry && w.z > player.z + 28) {
        w.group.visible = false;
        activeWilds.splice(i, 1);
        spawnWild();
      } else {
        w.z = player.z - rand(40, 110);
        w.x = rand(-7.5, 7.5);
        w.angry = false;
        w.speed = w.species.speed * 0.55 * rand(0.92, 1.08);
      }
    }
  }

  for (const o of obstacles) {
    if (o.z > player.z + 25) {
      const span = Math.max(80, 130 - G.dist * 0.04);
      o.z = player.z - rand(span, span + 95);
      o.x = rand(-8, 8);
      o.g.position.set(o.x, 0, o.z);
    }
  }
  for (const c of coins) {
    if (c.z > player.z + 20) {
      c.z = player.z - rand(90, 205);
      c.x = rand(-6.5, 6.5);
      c.taken = false;
      c.m.visible = true;
    }
    if (!c.taken) {
      c.m.position.set(c.x, 1.1 + Math.sin(G.time * 2.5 + c.ph) * 0.15, c.z);
      c.m.rotation.y += dt * 3;
    }
  }

  if (mount && G.sub === 'ride') {
    rider.group.position.set(player.x, player.y, player.z + 0.1);
    rider.group.rotation.set(0, 0, (player.targetX - player.x) * -0.05);
    rider.parts.body.position.y = Math.abs(Math.sin(G.time * mount.species.freq * 0.5)) * 0.06;
  } else {
    rider.group.position.set(player.x, player.y, player.z);
    if (G.sub !== 'crash') rider.group.rotation.set(clamp(-player.vy * 0.03, -0.4, 0.5), 0, 0);
  }
  updateRope();

  dom.dist.textContent = Math.floor(G.dist) + ' m';
  dom.coins.textContent = String(G.coins);
  dom.best.textContent = 'Record ' + G.best.toLocaleString('fr-FR');
  const rp = clamp(G.rage, 0, 1) * 100;
  dom.rageFill.style.width = rp + '%';
  dom.rageFill.classList.toggle('hot', G.rage > 0.72);
  dom.rageLabel.textContent = G.rage > 0.72 ? 'FURIEUX !' : 'Colère';
  dom.mountCard.classList.toggle('danger', G.rage > 0.72);
}

function updateMenu(dt) {
  G.time += dt;
  animateAnimal(demo, G.time, true);
  demo.group.position.x = 7.2; demo.group.position.z = 1.2;
  rider.group.position.set(7.2, demo.group.position.y + demo.species.ride, 1.3);
  rider.group.rotation.set(0, 0, 0);
  rider.parts.body.position.y = Math.abs(Math.sin(G.time * 5.5)) * 0.06;
  G.stride -= dt * 6;
  if (G.stride <= 0) {
    G.stride = 1;
    spawnDust(7.2 + rand(-0.5, 0.5), 0.1, 1.2 + rand(0.5, 1.2), 2, 0.3);
  }
  for (const w of activeWilds) animateAnimal(w, G.time, true);
  const ang = G.time * 0.22;
  camera.position.set(1.2 + Math.sin(ang) * 7.2, 3.3 + Math.sin(G.time * 0.4) * 0.3, 0.4 + Math.cos(ang) * 7.2);
  camera.lookAt(1.2, 1.5, 0.4);
}

function updateCamera(dt) {
  if (G.mode === 'menu') return;
  const tx = player.x * 0.55;
  const ty = player.y + 4.9;
  const tz = player.z + 8.6;
  const k = Math.min(1, dt * 6);
  camera.position.x += (tx - camera.position.x) * k;
  camera.position.y += (ty - camera.position.y) * k;
  camera.position.z += (tz - camera.position.z) * Math.min(1, dt * 10);
  if (G.shake > 0) {
    G.shake = Math.max(0, G.shake - dt * 1.8);
    camera.position.x += rand(-1, 1) * G.shake * 0.35;
    camera.position.y += rand(-1, 1) * G.shake * 0.35;
  }
  camera.lookAt(player.x * 0.7, player.y + 1.0, player.z - 6.5);
  const roll = clamp((player.targetX - player.x) * -0.02, -0.06, 0.06);
  camera.rotateZ(roll);
  const baseFov = camera.aspect < 0.75 ? 72 : 66;
  const kick = G.mode === 'play' ? clamp((G.speed - 10) / 12, 0, 1) * 5 : 0;
  const targetFov = baseFov + kick;
  if (Math.abs(camera.fov - targetFov) > 0.05) {
    camera.fov += (targetFov - camera.fov) * Math.min(1, dt * 4);
    camera.updateProjectionMatrix();
  }
}

function updateWorld(dt) {
  const pz = G.mode === 'menu' ? 0 : player.z;
  for (const t of tiles) {
    if (t.position.z > pz + 140) t.position.z -= 480;
  }
  let grassDirty = false;
  for (let i = 0; i < GRASS_N; i++) {
    const d = grassData[i];
    if (d.z > pz + 25) {
      d.z = pz - rand(30, 200);
      d.x = Math.random() < 0.6 ? rand(-22, 22) : rand(-75, 75);
      dummy.position.set(d.x, 0, d.z);
      dummy.rotation.set(0, d.r, 0);
      dummy.scale.setScalar(d.s);
      dummy.updateMatrix();
      grass.setMatrixAt(i, dummy.matrix);
      grassDirty = true;
    }
  }
  if (grassDirty) grass.instanceMatrix.needsUpdate = true;
  let flowerDirty = false;
  for (let i = 0; i < FLOWER_N; i++) {
    const d = flowerData[i];
    if (d.z > pz + 25) {
      d.z = pz - rand(30, 200);
      d.x = (Math.random() < 0.5 ? -1 : 1) * rand(8.5, 45);
      dummy.position.set(d.x, 0.14, d.z);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.setScalar(d.s);
      dummy.updateMatrix();
      flowers.setMatrixAt(i, dummy.matrix);
      flowerDirty = true;
    }
  }
  if (flowerDirty) flowers.instanceMatrix.needsUpdate = true;
  for (const t of trees) {
    if (t.position.z > pz + 30) {
      t.position.z = pz - rand(150, 230);
      const side = Math.random() < 0.5 ? -1 : 1;
      t.position.x = side * rand(13, 68);
    }
  }
  for (const h of hills) {
    if (h.position.z > pz + 80) h.position.z = pz - rand(100, 190);
  }
  for (const c of clouds) {
    c.position.x += dt * 0.6;
    if (c.position.x > 140) c.position.x = -140;
    if (c.position.z > pz + 40) c.position.z = pz - rand(180, 260);
  }
  for (const b of birds) {
    const u = b.userData;
    if (u.cz > pz + 30) u.cz = pz - rand(80, 180);
    const a = G.time * u.sp + u.ph;
    b.position.set(u.cx + Math.sin(a) * u.r, u.y + Math.sin(a * 2) * 0.8, u.cz + Math.cos(a) * u.r);
    b.rotation.y = a + Math.PI / 2;
    const flap = Math.sin(G.time * 9 + u.ph) * 0.6;
    u.w1.rotation.y = flap;
    u.w2.rotation.y = -flap;
  }
  sky.position.z = pz;
  sunSprite.position.set(38, 52, pz - 230);
  sun.position.set(player.x + 24, 34, pz - 14);
  sun.target.position.set(player.x, 0, pz - 6);
  updateDust(dt);
}

function resize() {
  const w = window.innerWidth, h = window.innerHeight;
  renderer.setSize(w, h);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  camera.aspect = w / h;
  camera.fov = camera.aspect < 0.75 ? 72 : 66;
  camera.updateProjectionMatrix();
}
window.addEventListener('resize', resize);
window.addEventListener('orientationchange', () => setTimeout(resize, 250));

for (const sp of SPECIES) {
  const chip = document.createElement('div');
  chip.className = 'chip';
  chip.style.setProperty('--chip-c', sp.css);
  chip.innerHTML = '<span class="chip-dot"></span>' + sp.name;
  dom.roster.appendChild(chip);
}
dom.menuBest.textContent = G.best.toLocaleString('fr-FR');
dom.muteBtn.classList.toggle('muted', audio.muted);
$('soundOn').style.display = audio.muted ? 'none' : 'block';
$('soundOff').style.display = audio.muted ? 'block' : 'none';

toMenu();
resize();
dom.loading.classList.add('hidden');

const clock = new THREE.Clock();
window.__BR = { G, player, wilds: activeWilds, get mount() { return mount; }, crash, startGame, toMenu, setPaused };
window.addEventListener('br-cmd', e => {
  const d = e.detail || {};
  if (d.cmd === 'state') {
    window.dispatchEvent(new CustomEvent('br-state', { detail: {
      mode: G.mode, sub: G.sub, dist: Math.floor(G.dist), coins: G.coins, rides: G.rides,
      rage: +G.rage.toFixed(2), mount: mount && mount.species.id, paused: G.paused, best: G.best,
      wilds: activeWilds.length, y: +player.y.toFixed(2), target: G.target && G.target.species.id,
      wildList: activeWilds.map(w => ({ id: w.species.id, dz: +(w.z - player.z).toFixed(1), dx: +(w.x - player.x).toFixed(1), cool: +w.cool.toFixed(2) })),
    } }));
  } else if (d.cmd === 'pause') setPaused(true);
  else if (d.cmd === 'resume') setPaused(false);
  else if (d.cmd === 'steer') player.targetX = clamp(d.x, -8.2, 8.2);
  else if (d.cmd === 'jump') doJump();
  else if (d.cmd === 'lasso' && G.sub === 'air') { G.lassoHold = true; audio.lasso(); }
  else if (d.cmd === 'release' && G.sub === 'air' && G.lassoHold) { G.lassoHold = false; if (G.target) startMount(G.target); }
  else if (d.cmd === 'crash' && G.mode === 'play' && G.sub !== 'crash') crash();
});
function loop() {
  requestAnimationFrame(loop);
  const dt = Math.min(0.05, clock.getDelta());
  audio.tick(dt);
  if (G.mode === 'menu') updateMenu(dt);
  else if (G.mode === 'play' && !G.paused) updatePlay(dt);
  else if (G.mode === 'over') {
    G.time += dt;
    for (const w of activeWilds) {
      w.z -= w.speed * dt;
      animateAnimal(w, G.time, true);
      w.group.position.x = w.x; w.group.position.z = w.z;
    }
  }
  updateWorld(dt);
  updateCamera(dt);
  renderer.render(scene, camera);
}
loop();