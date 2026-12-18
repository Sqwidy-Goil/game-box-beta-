// Rodeo Realiste — gameplay type Rodeo Stampede, animations comme le vrai jeu.
import * as THREE from 'three';
import { buildTextures, rnd } from './textures.js';
import { createAnimal, animateAnimal, SPECIES } from './animals.js';
import { createRider, poseRider, createLasso } from './rider.js';
import { createWorld } from './world.js';

const params = new URLSearchParams(location.search);
const TEST = params.get('test'); // ride | jump | menu | over | gallery
const container = document.getElementById('game');
const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(params.has('low') ? 1 : Math.min(devicePixelRatio, 1.75));
renderer.setSize(innerWidth, innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.1;
renderer.outputColorSpace = THREE.SRGBColorSpace;
container.appendChild(renderer.domElement);

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(62, innerWidth / innerHeight, 0.1, 900);
camera.position.set(2.2, 4.4, 10);
addEventListener('resize', () => {
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight);
});

buildTextures();
const world = await createWorld(scene);

// ---------- Sons synthetises (demarrent apres geste) ----------
let AC = null;
function audio() {
  if (!AC) AC = new (window.AudioContext || window.webkitAudioContext)();
  if (AC.state === 'suspended') AC.resume();
  return AC;
}
function tone(freq, dur, type = 'sine', vol = 0.16, slide = 0) {
  if (!AC) return;
  const o = AC.createOscillator(), g = AC.createGain();
  o.type = type; o.frequency.value = freq;
  if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), AC.currentTime + dur);
  g.gain.setValueAtTime(vol, AC.currentTime);
  g.gain.exponentialRampToValueAtTime(0.001, AC.currentTime + dur);
  o.connect(g).connect(AC.destination); o.start(); o.stop(AC.currentTime + dur);
}
function noiseBurst(dur, vol, freq = 900) {
  if (!AC) return;
  const len = AC.sampleRate * dur, buf = AC.createBuffer(1, len, AC.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = AC.createBufferSource(); src.buffer = buf;
  const f = AC.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = freq;
  const g = AC.createGain(); g.gain.value = vol;
  src.connect(f).connect(g).connect(AC.destination); src.start();
}
const SFX = {
  hoof: () => noiseBurst(0.07, 0.1, 240),
  jump: () => { noiseBurst(0.28, 0.14, 1400); tone(320, 0.24, 'sine', 0.06, 260); },
  lasso: () => noiseBurst(0.2, 0.12, 2400),
  land: () => { noiseBurst(0.16, 0.22, 300); tone(90, 0.2, 'sine', 0.18, -40); },
  coin: () => { tone(1320, 0.09, 'square', 0.05); setTimeout(() => tone(1760, 0.16, 'square', 0.05), 60); },
  angry: () => tone(160, 0.34, 'sawtooth', 0.1, -70),
  eject: () => { tone(520, 0.5, 'sine', 0.12, -380); noiseBurst(0.4, 0.12, 1000); },
  thud: () => { noiseBurst(0.24, 0.3, 180); tone(62, 0.32, 'sine', 0.26, -24); },
  smash: () => { noiseBurst(0.3, 0.3, 500); tone(70, 0.3, 'triangle', 0.22, -30); },
};

// ---------- Troupeau ----------
const SPECIES_KEYS = Object.keys(SPECIES);
const herd = [];
const animalPool = {}; // reutilisation par espece : zero micro-saccade au recyclage
let seedCounter = 3;
function obtainAnimal(species) {
  const pooled = animalPool[species]?.pop();
  return pooled || createAnimal(species, seedCounter++);
}
function spawnAnimal(species, x, z) {
  const a = obtainAnimal(species);
  a.group.position.set(x, 0, z);
  a.x = x; a.z = z; a.vx = 0;
  a.speed = a.info.speed * (0.9 + rnd() * 0.2);
  a.wander = rnd() * 10;
  scene.add(a.group);
  herd.push(a);
  return a;
}
// Zones comme le vrai jeu : savane de depart, girafe/lion apres 1000 m,
// especes rares et troupeau plus dense ensuite, difficulte progressive.
function speciesForDistance(d) {
  const pool = [['buffalo', 30], ['zebra', 30], ['elephant', 14], ['ostrich', 16]];
  if (d > 350) pool.push(['giraffe', 6]);
  if (d > 1000) pool.push(['giraffe', 16], ['lion', 13]);
  if (d > 1600) pool.push(['rhino', 8], ['crocodile', 7]);
  if (d > 2400) pool.push(['lion', 8], ['rhino', 6]);
  let total = 0; for (const [, w] of pool) total += w;
  let r = rnd() * total;
  for (const [sp, w] of pool) { r -= w; if (r <= 0) return sp; }
  return 'zebra';
}
function fillHerd(playerZ) {
  const want = ['zebra', 'buffalo', 'zebra', 'ostrich', 'buffalo', 'zebra',
    'elephant', 'ostrich', 'buffalo', 'zebra', 'elephant', 'buffalo', 'zebra', 'ostrich', 'buffalo', 'zebra'];
  want.forEach((sp, i) => {
    spawnAnimal(sp, (rnd() - 0.5) * 10, playerZ - 12 - i * 9.5 - rnd() * 6);
  });
}

// ---------- Etat du jeu ----------
const rider = createRider();
scene.add(rider.root);
const lasso = createLasso();
scene.add(lasso.group);
// Cercle cible au sol pendant le saut
const reticle = new THREE.Mesh(
  new THREE.RingGeometry(0.95, 1.12, 40),
  new THREE.MeshBasicMaterial({ color: 0xffe9a8, transparent: true, opacity: 0.85, side: THREE.DoubleSide, depthWrite: false }));
reticle.rotation.x = -Math.PI / 2; reticle.visible = false;
scene.add(reticle);
const reticleDots = new THREE.Group();
for (let i = 0; i < 14; i++) {
  const d = new THREE.Mesh(new THREE.CircleGeometry(0.09, 10),
    new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.95, depthWrite: false }));
  const a = i / 14 * Math.PI * 2;
  d.position.set(Math.cos(a) * 1.04, 0, Math.sin(a) * 1.04);
  d.rotation.x = -Math.PI / 2;
  reticleDots.add(d);
}
reticleDots.visible = false;
scene.add(reticleDots);
// Point d'exclamation de colere
function makeBang() {
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const ctx = c.getContext('2d');
  ctx.font = '950 104px sans-serif'; ctx.textAlign = 'center';
  ctx.lineWidth = 16; ctx.strokeStyle = '#ffffff';
  ctx.strokeText('!', 64, 102);
  ctx.fillStyle = '#ff2e1f'; ctx.fillText('!', 64, 102);
  const tex = new THREE.CanvasTexture(c);
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false }));
  sp.scale.setScalar(0.85); sp.visible = false;
  scene.add(sp);
  return sp;
}
const bang = makeBang();

const G = {
  state: 'menu', // menu | riding | jumping | falling | over | paused
  mount: null, anger: 0, angerMax: 9, coins: 0, distance: 0, mounts: 0,
  holding: false, steer: 0, steerTarget: 0, balance: 0,
  jumpT: 0, jumpFrom: new THREE.Vector3(), jumpVel: new THREE.Vector3(),
  riderPos: new THREE.Vector3(0, 0, 0), riderVel: new THREE.Vector3(),
  spin: 0, reactT: 0, landT: 0, overT: 0, hoofT: 0, time: 0,
  best: +(localStorage.getItem('rodeoRealisteBest') || 0),
};
const $ = id => document.getElementById(id);
const dotsEl = $('angerDots');
for (let i = 0; i < 8; i++) dotsEl.appendChild(document.createElement('span'));

function resetRun() {
  for (const a of herd) {
    scene.remove(a.group);
    (animalPool[a.species] ||= []).push(a);
  }
  herd.length = 0;
  G.coins = 0; G.distance = 0; G.mounts = 0; G.anger = 0;
  $('coinCount').textContent = '0';
  fillHerd(0);
  // Monture de depart : un zebre juste devant
  const start = spawnAnimal('zebra', 0, -6);
  mountOn(start, true);
  G.state = 'riding';
  $('menu').classList.add('hidden');
  $('gameover').classList.add('hidden');
  $('hud').style.display = 'block';
}
function mountOn(a, instant = false) {
  G.mount = a;
  G.anger = 0;
  G.angerMax = a.info.anger;
  G.reactT = instant ? 0 : 0.85; // l'animal se cabre/secoue a l'atterrissage
  G.mounts++;
  reticle.visible = reticleDots.visible = false;
  lasso.hide();
  if (!instant) SFX.land();
}
function eject(reason) {
  if (G.state === 'falling' || G.state === 'over') return;
  G.state = 'falling';
  G.spin = 0;
  const m = G.mount;
  G.riderPos.copy(rider.root.position);
  G.riderVel.set((rnd() - 0.5) * 3, reason === 'anger' ? 8.5 : 5.5, reason === 'anger' ? 6.5 : -2);
  G.overReason = reason;
  bang.visible = false;
  lasso.hide(); reticle.visible = reticleDots.visible = false;
  SFX.eject();
}
function gameOver() {
  G.state = 'over';
  const dist = Math.round(G.distance);
  if (dist > G.best) { G.best = dist; localStorage.setItem('rodeoRealisteBest', G.best); }
  const reasons = {
    anger: 'Ton animal en avait marre !',
    crash: 'Aïe, l\'obstacle !',
    miss: 'Le lasso a raté sa cible…',
  };
  $('overStats').innerHTML =
    `${reasons[G.overReason] || ''}<br>🏃 ${dist} m &nbsp;·&nbsp; 🐾 ${G.mounts} montures<br>` +
    `🪙 ${G.coins} pièces &nbsp;·&nbsp; 🏆 Record : ${G.best} m`;
  $('gameover').classList.remove('hidden');
  $('hud').style.display = 'none';
}

// ---------- Controles : tenir / glisser / relacher / re-tenir ----------
let pointerId = null, lastX = 0;
const el = renderer.domElement;
el.addEventListener('pointerdown', e => {
  audio();
  if (G.state !== 'riding' && G.state !== 'jumping') return;
  pointerId = e.pointerId; lastX = e.clientX;
  G.holding = true;
  if (G.state === 'jumping') tryLasso();
});
el.addEventListener('pointermove', e => {
  if (e.pointerId !== pointerId || !G.holding) return;
  const dx = e.clientX - lastX; lastX = e.clientX;
  G.steerTarget = THREE.MathUtils.clamp(G.steerTarget + dx * 0.012, -1.6, 1.6);
});
function release(e) {
  if (e.pointerId !== pointerId) return;
  pointerId = null; G.holding = false; G.steerTarget = 0;
  if (G.state === 'riding') startJump();
}
el.addEventListener('pointerup', release);
el.addEventListener('pointercancel', release);
addEventListener('keydown', e => {
  if (e.repeat) return;
  audio();
  if (e.code === 'ArrowLeft' || e.code === 'KeyA') G.steerTarget = -1.3;
  if (e.code === 'ArrowRight' || e.code === 'KeyD') G.steerTarget = 1.3;
  if (e.code === 'Space') {
    G.holding = true;
    if (G.state === 'jumping') tryLasso();
    else if (G.state === 'menu') resetRun();
  }
  if (e.code === 'KeyP' || e.code === 'Escape') togglePause();
});
addEventListener('keyup', e => {
  if (e.code === 'ArrowLeft' || e.code === 'KeyA' || e.code === 'ArrowRight' || e.code === 'KeyD') G.steerTarget = 0;
  if (e.code === 'Space') { G.holding = false; if (G.state === 'riding') startJump(); }
});

function startJump() {
  if (!G.mount) return;
  G.state = 'jumping';
  G.jumpT = 0;
  G.jumpFrom.copy(rider.root.position);
  const m = G.mount;
  G.jumpVel.set(G.steer * 3.2, 7.6, -(m.speed * 0.92 + 4.5));
  G.riderPos.copy(rider.root.position);
  reticle.visible = reticleDots.visible = true;
  SFX.jump();
}
function reticlePos() {
  // Le cercle avance devant le cavalier, comme dans le vrai jeu
  const ahead = 5.2 + G.jumpT * 7;
  return new THREE.Vector3(
    G.riderPos.x + G.steer * 2.4, 0.06, G.riderPos.z - ahead);
}
function tryLasso() {
  const rp = reticlePos();
  let bestA = null, bestD = 2.6;
  for (const a of herd) {
    if (a === G.mount) continue;
    const d = Math.hypot(a.group.position.x - rp.x, a.group.position.z - rp.z);
    if (d < bestD) { bestD = d; bestA = a; }
  }
  SFX.lasso();
  if (bestA) {
    // Le lasso vole et s'enroule autour du cou, le cavalier atterrit sur le dos
    const neck = bestA.group.position.clone(); neck.y = bestA.rideY + 0.35; neck.z -= bestA.radius * 0.55;
    lasso.update(rider.root.position.clone().add(new THREE.Vector3(0.3, 1.1, 0)), neck, 0.35, 1.15);
    G.state = 'landing';
    G.landTarget = bestA; G.landT = 0;
    G.landFrom = rider.root.position.clone();
    reticle.visible = reticleDots.visible = false;
  }
}
function togglePause() {
  if (G.state === 'paused') {
    G.state = G.prevState || 'riding';
    $('pausePanel').classList.add('hidden');
  } else if (['riding', 'jumping', 'landing'].includes(G.state)) {
    G.prevState = G.state; G.state = 'paused';
    $('pausePanel').classList.remove('hidden');
  }
}
$('btnPlay').onclick = () => { audio(); resetRun(); };
$('btnRetry').onclick = () => { audio(); resetRun(); };
$('btnResume').onclick = togglePause;
$('btnPause').onclick = e => { e.stopPropagation(); togglePause(); };
$('btnMenu').onclick = e => { e.stopPropagation(); toMenu(); };
$('btnMenu2').onclick = toMenu;
$('btnPauseMenu').onclick = () => { audio(); toMenu(); };
function toMenu() {
  G.state = 'menu';
  $('menuBest').textContent = G.best > 0 ? `🏆 Record : ${G.best} m` : '';
  $('menu').classList.remove('hidden');
  $('gameover').classList.add('hidden');
  $('pausePanel').classList.add('hidden');
  $('hud').style.display = 'none';
  if (!herd.length) fillHerd(0);
}

// ---------- Boucle ----------
const clock = new THREE.Clock();
const camTarget = new THREE.Vector3();
let fpsFrames = 0, fpsTime = 0;
if (params.has('fps')) $('fps').style.display = 'block';
fillHerd(0);
// Monture de menu pour la vitrine
G.mount = herd[0];
if (TEST === 'gallery') {
  for (const a of herd) { scene.remove(a.group); (animalPool[a.species] ||= []).push(a); }
  herd.length = 0;
  SPECIES_KEYS.forEach((sp, i) => {
    const a = spawnAnimal(sp, (i - 3.5) * 2.3, -16 - (i % 2) * 2.5);
    a.group.rotation.y = -1.15;
    a.gallery = true;
  });
  G.state = 'gallery';
  $('menu').classList.add('hidden');
}
if (TEST === 'ride' || TEST === 'jump' || TEST === 'over' || TEST === 'pause') {
  resetRun();
  if (params.has('dist')) {
    G.distance = +params.get('dist') || 0;
    for (const a of herd) a.group.position.z -= G.distance;
    rider.root.position.z -= G.distance;
    camera.position.z -= G.distance;
    camTarget.z -= G.distance;
  }
  if (TEST === 'jump') setTimeout(() => { if (G.state === 'riding') startJump(); }, 900);
  if (TEST === 'over') setTimeout(() => eject('anger'), 700);
  if (TEST === 'pause') setTimeout(() => togglePause(), 700);
}
document.getElementById('loading').style.display = 'none';

function animate() {
  requestAnimationFrame(animate);
  const dt = Math.min(clock.getDelta(), 0.05);
  const t = G.time += dt;
  const playerZ = G.mount ? G.mount.group.position.z : G.riderPos.z;
  const paused = G.state === 'paused';

  if (!paused) {
    // --- Troupeau : course naturelle, errance, recyclage ---
    for (const a of herd) {
      if (a.gallery) { animateAnimal(a, t, 0.55, 0); continue; }
      const isMount = a === G.mount && (G.state === 'riding' || G.state === 'landing');
      let speed = a.speed;
      if (isMount) {
        const anger01 = G.anger / G.angerMax;
        speed = a.speed * (1 + anger01 * 0.55 + Math.min(0.35, G.distance / 6000)) + (G.reactT > 0 ? 2.2 : 0);
        if (world.rivers && world.rivers.some(z => Math.abs(a.group.position.z - z) < (world.riverHalfWidth || 3.4))) {
          speed *= a.species === 'crocodile' ? 1.25 : 0.62;
          if (world.emitSplash && rnd() > 0.4) world.emitSplash(a.group.position.x, 0.12, a.group.position.z + 0.7, 4);
        }
        G.steer += (G.steerTarget - G.steer) * Math.min(1, dt * 7);
        a.vx = G.steer * 6.4 * a.info.turn;
        G.balance += ((G.steerTarget - G.steer) * 1.4 - G.balance) * Math.min(1, dt * 5);
      } else {
        a.wander += dt * 0.35;
        a.vx = Math.sin(a.wander) * 0.55;
        if (a.group.position.z > playerZ + 24) {
          // recycle loin devant avec une espece variee
          const sp = speciesForDistance(G.distance + 200);
          if (sp !== a.species) {
            const fresh = obtainAnimal(sp);
            fresh.group.position.copy(a.group.position);
            scene.remove(a.group);
            (animalPool[a.species] ||= []).push(a);
            scene.add(fresh.group);
            Object.assign(a, fresh, { x: a.x, z: a.z, vx: 0, wander: a.wander });
            a.speed = a.info.speed * (0.9 + rnd() * 0.2);
          }
          a.group.position.z = playerZ - (G.distance > 1000 ? 185 : 215) - rnd() * 30;
          a.group.position.x = (rnd() - 0.5) * 11.5;
        }
      }
      a.group.position.x = THREE.MathUtils.clamp(a.group.position.x + a.vx * dt, -8.6, 8.6);
      a.group.position.z -= speed * dt;
      a.group.rotation.y = THREE.MathUtils.clamp(-a.vx * 0.045, -0.4, 0.4);
      const anger01 = isMount ? G.anger / G.angerMax : 0;
      animateAnimal(a, t, speed / 16, anger01, isMount);
      // Poussiere aux sabots
      if (Math.abs(a.group.position.z - playerZ) < 42 && rnd() > 0.55) {
        world.emitDust(a.group.position.x + (rnd() - 0.5) * 0.7, 0.06,
          a.group.position.z + a.radius * 0.7, isMount ? 2 : 1, 0.7);
      }
      // Reaction a l'atterrissage : cabrage + secousse de tete
      if (isMount && G.reactT > 0) {
        const k = G.reactT / 0.85;
        a.group.rotation.x -= Math.sin(k * Math.PI) * 0.17;
        a.group.position.y += Math.sin(k * Math.PI) * 0.16;
        if (a.head) a.head.rotation.y += Math.sin(t * 24) * 0.3 * k;
      }
    }
    if (G.reactT > 0) G.reactT -= dt;

    // --- Etats joueur ---
    if (G.state === 'riding' && G.mount) {
      const m = G.mount;
      G.distance += m.speed * dt;
      G.anger += dt * (1 + G.distance / 650);
      const anger01 = G.anger / G.angerMax;
      if (anger01 > 0.78 && !G.bangPlayed) { G.bangPlayed = true; SFX.angry(); }
      if (G.anger >= G.angerMax) { G.bangPlayed = false; eject('anger'); }
      // Cavalier sur le dos, balance avec la direction
      rider.root.position.set(
        m.group.position.x, m.rideY + m.group.position.y, m.group.position.z + m.radius * 0.08);
      rider.root.rotation.y = m.group.rotation.y;
      rider.root.rotation.z = -G.balance * 0.35;
      poseRider(rider, 'ride', t, { anger: anger01, balance: G.balance, grip: m.grip || (m.species === 'lion' ? 'mane' : 'back') });
      // Points de colere projetes au-dessus de l'animal
      updateAngerDots(m, anger01);
      bang.visible = anger01 > 0.78;
      if (bang.visible) {
        bang.position.set(m.group.position.x + 0.85, m.rideY + 1.15 + Math.sin(t * 14) * 0.09, m.group.position.z);
        bang.scale.setScalar(0.8 + Math.sin(t * 14) * 0.14);
      }
      // Bruits de sabots
      G.hoofT -= dt * m.speed;
      if (G.hoofT <= 0) { G.hoofT = 3.4; SFX.hoof(); }
      checkCoinsAndObstacles(m);
      if (world.rivers) for (const rz of world.rivers) {
        if (Math.abs(rz - m.group.position.z) < 2.6 && rnd() > 0.35) {
          world.emitDust(m.group.position.x + (rnd() - 0.5) * 1.4, 0.22, m.group.position.z + 0.6, 3, 1.1);
        }
      }
    } else if (G.state === 'jumping') {
      G.jumpT += dt;
      G.riderVel.y -= 19 * dt;
      G.riderPos.addScaledVector(G.jumpVel, dt);
      G.steer += (G.steerTarget - G.steer) * Math.min(1, dt * 6);
      G.riderPos.x = THREE.MathUtils.clamp(G.riderPos.x + G.steer * dt * 5, -8.6, 8.6);
      rider.root.position.copy(G.riderPos);
      poseRider(rider, 'jump', t, { k: Math.min(1, G.jumpT / 0.85), balance: G.steer * 0.4 });
      const rp = reticlePos();
      reticle.position.copy(rp); reticleDots.position.copy(rp);
      reticleDots.rotation.y += dt * 2.6;
      const shrink = Math.max(0.55, 1 - G.mounts * 0.02);
      reticle.scale.setScalar(shrink); reticleDots.scale.setScalar(shrink);
      // Lasso pret dans la main
      lasso.update(
        rider.root.position.clone().add(new THREE.Vector3(0.34, 1.15, 0)),
        rp.clone().setY(1.1), 0.8, 0.75);
      if (G.riderPos.y <= 0.12) {
        G.riderPos.y = 0.12;
        eject('miss');
      }
    } else if (G.state === 'landing') {
      G.landT += dt * 2.6;
      const a = G.landTarget, k = Math.min(1, G.landT);
      const target = new THREE.Vector3(a.group.position.x, a.rideY, a.group.position.z + a.radius * 0.08);
      rider.root.position.lerpVectors(G.landFrom, target, k);
      rider.root.position.y += Math.sin(k * Math.PI) * 0.55;
      poseRider(rider, k < 0.75 ? 'jump' : 'land', t, { k });
      const neck = a.group.position.clone(); neck.y = a.rideY + 0.35; neck.z -= a.radius * 0.55;
      lasso.update(rider.root.position.clone().add(new THREE.Vector3(0.3, 1.1, 0)), neck, 0.25, 1.15 - k * 0.35);
      if (k >= 1) {
        mountOn(a);
        G.state = 'riding';
        G.bangPlayed = false;
        world.emitDust(a.group.position.x, 0.1, a.group.position.z, 16, 1.6);
      }
    } else if (G.state === 'falling') {
      G.riderVel.y -= 21 * dt;
      G.riderPos.addScaledVector(G.riderVel, dt);
      G.spin += dt * 7.5;
      rider.root.position.copy(G.riderPos);
      poseRider(rider, 'fall', t, { spin: G.spin });
      if (G.riderPos.y <= 0.32) {
        G.riderPos.y = 0.32;
        rider.root.position.copy(G.riderPos);
        rider.root.rotation.set(-Math.PI / 2 + 0.24, 0.4, 0);
        poseRider(rider, 'land', t, { k: 0.85 });
        world.emitDust(G.riderPos.x, 0.1, G.riderPos.z, 22, 1.8);
        SFX.thud();
        G.overT = 0;
        G.state = 'overWait';
      }
    } else if (G.state === 'overWait') {
      G.overT += dt;
      if (G.overT > 0.85) gameOver();
    } else if (G.state === 'menu') {
      // Vitrine : cavalier debout pres du zebre, troupeau au loin
      const hero = herd[0];
      if (hero) {
        hero.group.position.set(-1.7, hero.group.position.y, -6.2);
        hero.group.rotation.y = -0.5;
        rider.root.position.set(1.5, 0.62, -5.4);
        rider.root.rotation.y = -0.35;
        poseRider(rider, 'idle', t);
      }
      dotsEl.style.display = 'none';
      bang.visible = false;
    }
    world.update(playerZ, dt, t, G.distance);
  }

  // --- Camera 3e personne legerement a droite ---
  let focus;
  if (G.state === 'gallery') {
    camera.position.lerp(new THREE.Vector3(0, 3.6, 1.5), 0.08);
    camTarget.lerp(new THREE.Vector3(0, 1.35, -16), 0.08);
  } else if (G.state === 'menu') {
    const a = Math.sin(t * 0.13) * 0.62;
    camera.position.lerp(new THREE.Vector3(Math.sin(a) * 7.5 + 1.2, 2.1 + Math.sin(t * 0.24) * 0.3, 1.6 + Math.cos(a) * 2.4), 0.035);
    camTarget.lerp(new THREE.Vector3(-0.4, 1.9, -8.5), 0.05);
    if (Math.abs(camera.fov - 56) > 0.05) { camera.fov += (56 - camera.fov) * 0.04; camera.updateProjectionMatrix(); }
  } else {
    const rp = rider.root.position;
    const airborne = G.state === 'jumping' || G.state === 'landing';
    const back = airborne ? 11.5 : 10.2;
    const height = airborne ? 6.4 : 5.6;
    camera.position.lerp(new THREE.Vector3(
      rp.x * 0.78 + 1.35, rp.y + height, rp.z + back), Math.min(1, dt * 5.5));
    camTarget.lerp(new THREE.Vector3(rp.x * 0.9, rp.y - 0.4, rp.z - 13), Math.min(1, dt * 7));
    const targetFov = 62 + (airborne ? 5 : Math.min(6, G.distance / 500));
    if (Math.abs(camera.fov - targetFov) > 0.05) {
      camera.fov += (targetFov - camera.fov) * Math.min(1, dt * 2.5);
      camera.updateProjectionMatrix();
    }
  }
  camera.lookAt(camTarget);
  renderer.render(scene, camera);

  fpsFrames++; fpsTime += dt;
  if (fpsTime >= 0.5) {
    const fps = fpsFrames / fpsTime;
    if (params.has('fps')) $('fps').textContent = Math.round(fps) + ' fps';
    // Qualite auto iPhone : descend par paliers si ca rame, remonte si ca va
    if (!params.has('low') && G.state !== 'menu' && G.state !== 'gallery') {
      G.qTime = (G.qTime || 0) + fpsTime;
      if (G.qTime > 2.5) {
        G.qTime = 0;
        const pr = renderer.getPixelRatio();
        if (fps < 42 && pr > 1.01) renderer.setPixelRatio(Math.max(1, pr - 0.25));
        else if (fps < 34) world.setQuality(1);
        else if (fps < 26) world.setQuality(0);
        else if (fps > 57 && pr < Math.min(devicePixelRatio, 1.75)) {
          renderer.setPixelRatio(Math.min(Math.min(devicePixelRatio, 1.75), pr + 0.25));
          world.setQuality(2);
        }
      }
    }
    fpsFrames = 0; fpsTime = 0;
  }
}

function updateAngerDots(m, anger01) {
  const v = new THREE.Vector3(m.group.position.x, m.rideY + 1.5, m.group.position.z).project(camera);
  const x = (v.x * 0.5 + 0.5) * innerWidth, y = (-v.y * 0.5 + 0.5) * innerHeight;
  dotsEl.style.display = anger01 > 0.12 ? 'flex' : 'none';
  dotsEl.style.top = (y - 8) + 'px';
  dotsEl.style.left = x + 'px';
  const lit = Math.round(anger01 * 8);
  [...dotsEl.children].forEach((d, i) => {
    d.className = i < lit ? (anger01 > 0.78 ? 'hot' : 'on') : '';
  });
}
function checkCoinsAndObstacles(m) {
  const p = m.group.position;
  for (const c of world.coins) {
    if (c.taken || !c.obj.visible) continue;
    if (Math.abs(c.obj.position.z - p.z) < 1.5 && Math.abs(c.obj.position.x - p.x) < 1.35) {
      c.taken = true; c.obj.visible = false;
      G.coins += m.info.coins > 6 ? 2 : 1;
      $('coinCount').textContent = G.coins;
      SFX.coin();
    }
  }
  for (const o of world.obstacles) {
    const dz = o.obj.position.z - p.z;
    if (dz > 2.2 || dz < -2.2) continue;
    const dx = o.obj.position.x - p.x;
    if (Math.hypot(dx, dz) < o.r + m.radius * 0.55) {
      if (m.info.smash && o.kind === 'rock') {
        o.obj.position.x += Math.sign(dx || 1) * 7;
        o.obj.rotation.z += 1.2;
        world.emitDust(p.x, 0.3, p.z - 1, 26, 2.2);
        SFX.smash();
      } else {
        eject('crash');
      }
      break;
    }
  }
}
window.__rodeo = { G, herd, world, resetRun, startJump, tryLasso, eject, togglePause, gameOver };
animate();
