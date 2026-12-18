// Rodeo Realiste — gameplay type Rodeo Stampede, animations comme le vrai jeu.
import * as THREE from 'three';
import { buildTextures, rnd } from './textures.js';
import { createAnimal, animateAnimal, animateAnimalIdle, SPECIES } from './animals.js';
import { createRider, poseRider, createLasso, anchorForSpecies, RIDER_ANCHORS } from './rider.js';
import { createWorld } from './world.js';


// === PHYSIQUE PURE DEBUT (teste par Node, sans THREE ni DOM) ===
// Constantes calibrees pour le ressenti du vrai jeu sur iPhone :
// arc de saut fini ~0,8-0,95 s, direction pleine a ~118 px de glissement,
// vitesse laterale toujours inferieure a la vitesse d'avance.
const PHYS = {
  gravity: 22,          // m/s2, gravite arcade franche (pas de flottement)
  jumpVy: 9.0,          // m/s, montee ~1,84 m au-dessus du dos
  jumpBoost: 2.4,       // m/s d'avance en plus de la monture
  jumpMaxTime: 1.7,     // s, garde-fou anti-etat aerien infini
  groundY: 0.34,        // hauteur du bassin au contact du sol
  corridorX: 8.6,       // demi-largeur jouable
  steerDeadzonePx: 7,   // px ignores (tremblement du doigt)
  steerFullPx: 118,     // px de glissement pour direction pleine
  steerCurve: 0.82,     // reponse douce au centre, franche aux extremes
  airSteerSpeed: 5.2,   // m/s lateral max en l'air
  lassoArmTime: 0.5,    // s de fenetre apres re-appui (aim assist)
};
const clampN = (v, a, b) => v < a ? a : v > b ? b : v;
const finiteOr = (v, d) => Number.isFinite(v) ? v : d;
// Glissement du doigt (px depuis le point d'appui) -> direction -1..1.
function steerFromDragPx(px) {
  const a = Math.abs(px);
  if (!(a > PHYS.steerDeadzonePx)) return 0;
  const u = Math.min(1, (a - PHYS.steerDeadzonePx) /
    (PHYS.steerFullPx - PHYS.steerDeadzonePx));
  return Math.sign(px) * Math.pow(u, PHYS.steerCurve);
}
// Vitesse laterale montee : proportionnelle, plafonnee par espece via turn.
function lateralSpeed(steer, turn) {
  return clampN(steer, -1, 1) * (3.3 + clampN(finiteOr(turn, 1), 0.5, 1.8) * 1.55);
}
// Vitesse initiale du saut : herite de la monture, jamais de teleportation.
function jumpVelocity(mountSpeed, mountVx, steer) {
  return {
    x: finiteOr(mountVx, 0) * 0.85 + clampN(steer, -1, 1) * 1.1,
    y: PHYS.jumpVy,
    z: -(Math.max(6, finiteOr(mountSpeed, 12)) * 0.97 + PHYS.jumpBoost),
  };
}
// Integration balistique semi-implicite, sous-passee par l'appelant.
function stepBallistic(pos, vel, dt) {
  vel.y -= PHYS.gravity * dt;
  pos.x += vel.x * dt; pos.y += vel.y * dt; pos.z += vel.z * dt;
  return pos;
}
// Cercle lasso : avance devant le cavalier puis se stabilise.
function reticleAhead(jumpT) { return 5.2 + Math.min(1, Math.max(0, jumpT)) * 6.2; }
// Zone de capture elliptique genereuse, a la taille de l'animal vise.
// score < 1 : capture ; score < 1,55 : cible proche (magnetisme + surbrillance).
function captureEllipse(radius) {
  const r = clampN(finiteOr(radius, 1), 0.6, 1.7);
  return { rx: 1.65 + r * 0.45, rz: 2.6 + r * 0.6 };
}
function captureScore(dx, dz, radius) {
  const e = captureEllipse(radius);
  const qx = dx / e.rx, qz = dz / e.rz;
  return Math.sqrt(qx * qx + qz * qz);
}
// Lissage exponentiel independant du framerate (30/60/120 Hz identiques).
function smoothK(rate, dt) { return 1 - Math.exp(-rate * Math.max(0, dt)); }
// === PHYSIQUE PURE FIN ===

const params = new URLSearchParams(location.search);
const TEST = params.get('test'); // ride | jump | menu | over | gallery
const container = document.getElementById('game');
const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
const PR_MAX = Math.min(devicePixelRatio, 1.5); // cap perf iPhone
renderer.setPixelRatio(params.has('low') ? 1 : PR_MAX);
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
  a.group.rotation.set(0, 0, 0);
  a.x = x; a.z = z; a.vx = 0;
  a.gallery = false; // un animal recycle depuis la galerie ne doit pas rester fige
  a.currentSpeed = a.info.speed;
  a.speed = a.info.speed * (0.9 + rnd() * 0.2);
  a.wander = rnd() * 10;
  scene.add(a.group);
  herd.push(a);
  return a;
}
// Point d'assise monde : ancre par espece tournee avec l'animal
// (lacet + tangage + roulis + rebond du groupe), donc aucun glissement
// ni penetration quand l'animal cabre, secoue ou tourne.
const _seatV = new THREE.Vector3();
function seatWorld(a, out = new THREE.Vector3()) {
  const an = anchorForSpecies(a.species, a.rideY);
  return out.set(0, an.seatY, an.seatZ)
    .applyEuler(a.group.rotation).add(a.group.position);
}
function neckWorld(a, out = new THREE.Vector3()) {
  const an = anchorForSpecies(a.species, a.rideY);
  return out.set(0, an.neckY, an.neckZ)
    .applyEuler(a.group.rotation).add(a.group.position);
}
function snapRiderToMount(a) {
  seatWorld(a, rider.root.position);
  rider.root.rotation.order = 'YXZ';
  rider.root.rotation.set(a.group.rotation.x * 0.75, a.group.rotation.y,
    a.group.rotation.z * 0.8);
  G.riderPos.copy(rider.root.position);
  G.riderVel.set(0, 0, 0);
}
// Zones comme le vrai jeu : savane de depart, girafe/lion apres 1000 m,
// especes rares et troupeau plus dense ensuite, difficulte progressive.
function speciesForDistance(d) {
  const pool = [['buffalo', 30], ['zebra', 30], ['elephant', 14], ['ostrich', 16]];
  if (d > 1000) pool.push(['giraffe', 16], ['lion', 13]);
  if (d > 2000) pool.push(['rhino', 8], ['crocodile', 7]);
  if (d > 2400) pool.push(['lion', 8], ['rhino', 6]);
  let total = 0; for (const [, w] of pool) total += w;
  let r = rnd() * total;
  for (const [sp, w] of pool) { r -= w; if (r <= 0) return sp; }
  return 'zebra';
}
function fillHerd(playerZ) {
  // 11 + la monture de départ = 12 animaux max (~55k tris chacun :
  // au-delà, draw calls et triangles explosent sur iPhone).
  const want = ['zebra', 'buffalo', 'ostrich', 'zebra', 'elephant', 'buffalo',
    'zebra', 'ostrich', 'buffalo', 'elephant', 'zebra'];
  want.forEach((sp, i) => {
    spawnAnimal(sp, (rnd() - 0.5) * 10, playerZ - 13 - i * 10.5 - rnd() * 6);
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

function loadBest() {
  try { return +(localStorage.getItem('rodeoRealisteBest') || 0) || 0; }
  catch { return 0; } // navigation privee iOS : pas de crash
}
const G = {
  state: 'menu', // menu | riding | jumping | landing | falling | overWait | over | paused
  mount: null, mountSpeed: 0, anger: 0, angerMax: 9, coins: 0, distance: 0, mounts: 0,
  holding: false, steer: 0, steerTarget: 0, balance: 0,
  jumpT: 0, jumpFrom: new THREE.Vector3(),
  riderPos: new THREE.Vector3(0, 0, 0), riderVel: new THREE.Vector3(),
  aimTarget: null, aimScore: Infinity, lassoArmed: 0, bouncedOn: null,
  landTarget: null, landT: 0, landDur: 0.4,
  landFrom: new THREE.Vector3(), landVel: new THREE.Vector3(),
  spin: 0, fallT: 0, groundBounced: false, reactT: 0, overT: 0, hoofT: 0, time: 0,
  overReason: 'miss', bangPlayed: false, prevState: null,
  best: loadBest(),
};
const $ = id => document.getElementById(id);
const dotsEl = $('angerDots');
for (let i = 0; i < 8; i++) dotsEl.appendChild(document.createElement('span'));

function resetRun() {
  for (const a of herd) {
    scene.remove(a.group);
    a.gallery = false;
    (animalPool[a.species] ||= []).push(a);
  }
  herd.length = 0;
  G.coins = 0; G.distance = 0; G.mounts = 0; G.anger = 0;
  G.holding = false; G.steer = 0; G.steerTarget = 0; G.balance = 0;
  G.banked = false;
  G.awaitingHold = true; G.graceT = 0;
  G.jumpT = 0; G.lassoArmed = 0; G.aimTarget = null; G.aimScore = Infinity;
  G.landTarget = null; G.spin = 0; G.fallT = 0; G.reactT = 0; G.bangPlayed = false;
  pointerId = null; keysDown.clear();
  $('coinCount').textContent = '0';
  dotsEl.style.display = 'none';
  bang.visible = false;
  fillHerd(0);
  // Monture de depart : un zebre juste devant, cavalier pose SUR le dos
  // des la premiere frame (position + rotation reinitialisees : avant,
  // la rotation de chute -PI/2 survivait au retry, cavalier couche
  // dans l'animal).
  const start = spawnAnimal('zebra', 0, -6);
  mountOn(start, true);
  G.state = 'riding';
  poseRider(rider, 'ride', G.time, riderPoseOpts(start));
  // Camera directement derriere : pas de balayage depuis le menu.
  camera.position.set(rider.root.position.x * 0.78 + 1.35,
    rider.root.position.y + 5.6, rider.root.position.z + 10.2);
  camTarget.set(rider.root.position.x * 0.9,
    rider.root.position.y - 0.4, rider.root.position.z - 13);
  $('menu').classList.add('hidden');
  $('gameover').classList.add('hidden');
  $('pausePanel').classList.add('hidden');
  $('hud').style.display = 'block';
}
function riderPoseOpts(a, extra = {}) {
  const an = anchorForSpecies(a.species, a.rideY);
  return Object.assign({
    anger: G.angerMax ? G.anger / G.angerMax : 0,
    balance: G.balance, grip: a.grip || an.grip,
    legSpread: an.legSpread, lean: an.lean,
    bouncePhase: G.time * 11 + (a.phase || 0),
  }, extra);
}
function mountOn(a, instant = false) {
  G.mount = a;
  G.mountSpeed = a.currentSpeed || a.speed || a.info.speed;
  G.anger = 0;
  G.angerMax = a.info.anger;
  G.bangPlayed = false;
  G.reactT = instant ? 0 : 0.85; // l'animal se cabre/secoue a l'atterrissage
  G.mounts++;
  G.aimTarget = null; G.aimScore = Infinity; G.lassoArmed = 0;
  G.landTarget = null; G.bouncedOn = null;
  reticle.visible = reticleDots.visible = false;
  lasso.hide();
  if (instant) { G.steer = 0; G.steerTarget = 0; G.balance = 0; }
  snapRiderToMount(a);
  if (!instant) {
    SFX.land();
    if (navigator.vibrate && navigator.userActivation?.hasBeenActive) navigator.vibrate(12);
    // Le doigt est toujours pose : on re-ancre la direction ici pour
    // que continuer a tenir ne fasse pas tourner d'un coup.
    rebaseSteering();
  }
}
function eject(reason) {
  if (['falling', 'overWait', 'over'].includes(G.state)) return;
  const wasAirborne = G.state === 'jumping' || G.state === 'landing';
  G.state = 'falling';
  G.spin = 0; G.fallT = 0; G.groundBounced = false;
  G.riderPos.copy(rider.root.position);
  if (wasAirborne) {
    // On garde la vitesse reelle, juste un rebond vers le haut.
    G.riderVel.y = Math.max(G.riderVel.y, 4.5);
  } else if (reason === 'anger') {
    // Ejection arriere : l'animal rue, le cavalier part vers la camera.
    G.riderVel.set(G.steer * 2.2 + (rnd() - 0.5) * 1.6, 8.2, 5.8);
  } else { // crash : l'elan avant continue, freine par l'obstacle
    G.riderVel.set(G.steer * 2.6, 6.0, -(G.mountSpeed || 11) * 0.38);
  }
  G.overReason = reason;
  if (typeof zooCancelTame === 'function') zooCancelTame();
  G.lassoArmed = 0; G.aimTarget = null;
  bang.visible = false;
  dotsEl.style.display = 'none';
  lasso.hide(); reticle.visible = reticleDots.visible = false;
  SFX.eject();
}
// Contact sol definitif (saut rate ou fin de chute) : pas de revive,
// direction directe vers l'ecran de fin apres une courte pause.
function crashToGround(reason) {
  if (G.state === 'overWait' || G.state === 'over') return;
  G.state = 'overWait';
  G.overReason = reason;
  G.riderPos.y = PHYS.groundY;
  G.riderVel.set(0, 0, 0);
  rider.root.position.copy(G.riderPos);
  rider.root.rotation.order = 'YXZ';
  rider.root.rotation.set(-Math.PI / 2 + 0.24, 0.4, 0);
  poseRider(rider, 'land', G.time, { k: 0.85 });
  world.emitDust(G.riderPos.x, 0.1, G.riderPos.z, 22, 1.8);
  bang.visible = false;
  dotsEl.style.display = 'none';
  lasso.hide(); reticle.visible = reticleDots.visible = false;
  SFX.thud();
  if (navigator.vibrate && navigator.userActivation?.hasBeenActive) navigator.vibrate(30);
  G.overT = 0;
}
function gameOver() {
  if (G.state === 'over') return;
  G.state = 'over';
  if (typeof zooBankRun === 'function') zooBankRun();
  const dist = Math.round(G.distance);
  if (dist > G.best) {
    G.best = dist;
    try { localStorage.setItem('rodeoRealisteBest', G.best); } catch { /* prive */ }
  }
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
// Modele du vrai jeu : la direction depend de la position du doigt par
// rapport a son point d'appui (glisser a droite = tourner a droite,
// revenir au centre = aller droit), pas d'une accumulation de deltas
// qui saturait en quelques evenements sur iPhone.
let pointerId = null, pointerStartX = 0, pointerLastX = 0, steerBase = 0;
const keysDown = new Set();
function rebaseSteering() {
  steerBase = G.steerTarget;
  pointerStartX = pointerLastX;
}
const el = renderer.domElement;
el.addEventListener('pointerdown', e => {
  audio();
  if (pointerId !== null) return; // un seul doigt pilote, les autres ignores
  if (!['riding', 'jumping', 'landing'].includes(G.state)) return;
  e.preventDefault();
  pointerId = e.pointerId;
  pointerStartX = pointerLastX = e.clientX;
  steerBase = G.steerTarget;
  G.holding = true;
  try { el.setPointerCapture(e.pointerId); } catch { /* Safari ancien */ }
  if (G.state === 'jumping') tryLasso();
});
el.addEventListener('pointermove', e => {
  if (e.pointerId !== pointerId || !G.holding) return;
  e.preventDefault();
  pointerLastX = e.clientX;
  G.steerTarget = clampN(steerBase + steerFromDragPx(e.clientX - pointerStartX), -1, 1);
});
function releasePointer(e) {
  if (e.pointerId !== pointerId) return;
  pointerId = null; G.holding = false;
  if (G.state === 'riding') startJump();
  else if (G.state === 'jumping') G.lassoArmed = 0; // relacher annule le lasso arme
}
el.addEventListener('pointerup', releasePointer);
el.addEventListener('pointercancel', releasePointer);
function keyboardSteer() {
  if (pointerId !== null) return;
  const l = keysDown.has('ArrowLeft') || keysDown.has('KeyA');
  const r = keysDown.has('ArrowRight') || keysDown.has('KeyD');
  G.steerTarget = (r ? 0.9 : 0) - (l ? 0.9 : 0);
}
addEventListener('keydown', e => {
  if (['ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
  if (e.repeat) return;
  audio();
  keysDown.add(e.code);
  keyboardSteer();
  if (e.code === 'Space') {
    G.holding = true;
    if (G.state === 'jumping') tryLasso();
    else if (G.state === 'menu') resetRun();
    else if (G.state === 'over') resetRun();
  }
  if (e.code === 'KeyP' || e.code === 'Escape') togglePause();
});
addEventListener('keyup', e => {
  keysDown.delete(e.code);
  keyboardSteer();
  if (e.code === 'Space') {
    G.holding = false;
    if (G.state === 'riding') startJump();
    else if (G.state === 'jumping') G.lassoArmed = 0;
  }
});

function startJump() {
  if (G.state !== 'riding' || !G.mount) return;
  const m = G.mount;
  G.state = 'jumping';
  G.jumpT = 0;
  G.jumpFrom.copy(rider.root.position);
  G.riderPos.copy(rider.root.position);
  const v = jumpVelocity(G.mountSpeed || m.currentSpeed || m.speed, m.vx || 0, G.steer);
  G.riderVel.set(v.x, v.y, v.z);
  G.lassoArmed = 0; G.aimTarget = null; G.aimScore = Infinity; G.bouncedOn = null;
  if (typeof zooCancelTame === 'function') zooCancelTame();
  bang.visible = false;
  dotsEl.style.display = 'none';
  reticle.visible = reticleDots.visible = true;
  world.emitDust(m.group.position.x, 0.12, m.group.position.z, 10, 1.1);
  SFX.jump();
}
// Position brute du cercle lasso (avant aim assist visuel).
const _reticleRaw = new THREE.Vector3();
function reticlePos(out = new THREE.Vector3()) {
  return out.set(
    clampN(G.riderPos.x + G.steer * 2.3, -PHYS.corridorX, PHYS.corridorX),
    0.06,
    G.riderPos.z - reticleAhead(G.jumpT));
}
// Choix de la cible la plus pertinente : meilleur score elliptique,
// devant le cavalier, jamais l'ancienne monture.
function updateAim() {
  reticlePos(_reticleRaw);
  let best = null, bestScore = Infinity;
  for (const a of herd) {
    if (a === G.mount || a.gallery) continue;
    const az = a.group.position.z;
    if (az > G.riderPos.z + 0.5 || az < G.riderPos.z - 27) continue;
    const bonus = typeof zooCaptureBonus === 'function' ? zooCaptureBonus() : 1;
    const score = captureScore(
      a.group.position.x - _reticleRaw.x, az - _reticleRaw.z, a.radius) / bonus *
      (1 + Math.max(0, (G.riderPos.z - az) - 16) * 0.02); // leger malus tres loin
    if (score < bestScore) { bestScore = score; best = a; }
  }
  G.aimTarget = bestScore < 1.55 ? best : null;
  G.aimScore = bestScore;
  return G.aimTarget;
}
function tryLasso() {
  if (G.state !== 'jumping') return;
  // Re-tenir arme le lasso pendant une courte fenetre : si le cercle
  // arrive sur un animal dans les 0,5 s, la capture part toute seule.
  // C'est l'aim assist qui rend l'atterrissage faisable au doigt.
  G.lassoArmed = PHYS.lassoArmTime;
  SFX.lasso();
  updateAim();
  if (G.aimTarget && G.aimScore < 1) beginLanding(G.aimTarget);
}
function beginLanding(a) {
  if (!a || G.state !== 'jumping') return;
  G.state = 'landing';
  G.landTarget = a;
  G.landT = 0;
  G.landFrom.copy(G.riderPos);
  G.landVel.copy(G.riderVel);
  const seat = seatWorld(a, _seatV);
  const dist = G.riderPos.distanceTo(seat);
  G.landDur = clampN(dist / 24, 0.3, 0.48);
  G.lassoArmed = 0;
  reticle.visible = reticleDots.visible = false;
  SFX.lasso();
}

// ---------- Feedback visee + garde-fous ----------
const _neckV = new THREE.Vector3(), _handV = new THREE.Vector3();
const _reticleShow = new THREE.Vector3();
function handPos(out = new THREE.Vector3()) {
  return out.copy(rider.root.position).add(_seatV.set(0.34, 1.08, -0.05));
}
function sanitizePhysics() {
  let bad = false;
  for (const v of [G.riderPos, G.riderVel]) {
    if (!Number.isFinite(v.x) || !Number.isFinite(v.y) || !Number.isFinite(v.z)) bad = true;
  }
  if (!Number.isFinite(G.steer) || !Number.isFinite(G.steerTarget) ||
      !Number.isFinite(G.balance) || !Number.isFinite(G.distance)) bad = true;
  if (bad) {
    console.warn('[rodeo] etat physique invalide, recuperation sur la monture');
    G.steer = 0; G.steerTarget = 0; G.balance = 0;
    G.distance = finiteOr(G.distance, 0);
    if (G.mount && herd.includes(G.mount)) {
      G.state = 'riding';
      snapRiderToMount(G.mount);
    } else {
      G.riderPos.set(0, PHYS.groundY, 0); G.riderVel.set(0, 0, 0);
      if (['jumping', 'landing', 'falling'].includes(G.state)) crashToGround('miss');
    }
  }
  G.steer = clampN(G.steer, -1.2, 1.2);
  G.steerTarget = clampN(G.steerTarget, -1, 1);
  G.riderVel.x = clampN(G.riderVel.x, -14, 14);
  G.riderVel.y = clampN(G.riderVel.y, -26, 14);
  G.riderVel.z = clampN(G.riderVel.z, -34, 16);
}
function updateReticleVisual(t) {
  reticlePos(_reticleShow);
  const aim = G.aimTarget;
  const locked = aim && G.aimScore < 1;
  const near = aim && !locked;
  let rx = 1.98, rz = 2.87; // ellipse par defaut (zebre)
  if (aim) {
    const e = captureEllipse(aim.radius);
    const bonus = typeof zooCaptureBonus === 'function' ? zooCaptureBonus() : 1;
    rx = e.rx * bonus; rz = e.rz * bonus;
    if (near || locked) {
      // Le cercle se colle visiblement a l'animal vise : on comprend
      // d'un coup d'oeil quand re-tenir.
      _reticleShow.x += (aim.group.position.x - _reticleShow.x) * (locked ? 0.72 : 0.42);
      _reticleShow.z += (aim.group.position.z - _reticleShow.z) * (locked ? 0.72 : 0.42);
    }
    const an = anchorForSpecies(aim.species, aim.rideY);
    _reticleShow.y = locked || near
      ? an.backTopY + aim.group.position.y + 0.05 : 0.06;
  }
  reticle.position.copy(_reticleShow);
  reticleDots.position.copy(_reticleShow);
  reticleDots.rotation.y += 0.045;
  const pulse = locked ? 1 + Math.sin(t * 11) * 0.055 : 1;
  // Anneau unitaire de rayon ~1,04 : on l'etire a la vraie zone.
  reticle.scale.set(rx / 1.04 * pulse, rz / 1.04 * pulse, 1);
  reticleDots.scale.set(rx / 1.04 * pulse, 1, rz / 1.04 * pulse);
  const color = locked ? 0x7dff6a : near ? 0xffe45e :
    G.lassoArmed > 0 ? 0xffa63e : 0xffffff;
  reticle.material.color.setHex(color);
  reticle.material.opacity = locked ? 0.98 : 0.82;
  for (const d of reticleDots.children) d.material.color.setHex(color);
  // Lasso : enroule au cou si cible verrouillee, sinon boucle en main.
  if (locked || (near && G.lassoArmed > 0)) {
    const an = anchorForSpecies(aim.species, aim.rideY);
    neckWorld(aim, _neckV);
    lasso.update(handPos(_handV), _neckV, 0.3, an.lassoScale);
  } else {
    _neckV.copy(rider.root.position).add(_seatV.set(0.42, 1.72, -0.42));
    lasso.update(handPos(_handV), _neckV, 0.14, 0.52);
  }
}

function togglePause() {
  if (G.state === 'paused') {
    G.state = G.prevState || 'riding';
    $('pausePanel').classList.add('hidden');
  } else if (['riding', 'jumping', 'landing', 'falling'].includes(G.state)) {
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
// Appel / arriere-plan iOS : pause propre, jamais de saut dans le temps.
document.addEventListener('visibilitychange', () => {
  if (document.hidden &&
      ['riding', 'jumping', 'landing', 'falling'].includes(G.state)) togglePause();
});
function toMenu() {
  if (typeof zooBankRun === 'function' &&
      ['riding', 'jumping', 'landing', 'falling', 'paused'].includes(G.state)) zooBankRun();
  if (typeof zooCancelTame === 'function') zooCancelTame();
  G.state = 'menu';
  G.holding = false; G.steer = 0; G.steerTarget = 0; G.balance = 0;
  G.lassoArmed = 0; G.aimTarget = null; pointerId = null; keysDown.clear();
  bang.visible = false;
  lasso.hide(); reticle.visible = reticleDots.visible = false;
  rider.root.rotation.set(0, -0.35, 0);
  $('menuBest').textContent = G.best > 0 ? `🏆 Record : ${G.best} m` : '';
  $('menu').classList.remove('hidden');
  $('gameover').classList.add('hidden');
  $('pausePanel').classList.add('hidden');
  $('hud').style.display = 'none';
  // Recentrer le monde sur le menu : sinon après une course lointaine,
  // la caméra du menu regarde un vide (chunks restés à -1000 m).
  for (const a of herd) {
    scene.remove(a.group);
    a.gallery = false;
    (animalPool[a.species] ||= []).push(a);
  }
  herd.length = 0;
  G.distance = 0;
  fillHerd(0);
  G.mount = herd[0];
  if (typeof zooRefreshMenu === 'function') zooRefreshMenu();
}


// === ZOO PUR DEBUT (teste par Node, sans THREE ni DOM) ===
// Capture au lasso -> dressage en tenant sur le dos -> enclos du zoo.
// Les visiteurs generent des pieces au fil du temps, missions et
// ameliorations depensent la banque. Tout est persistant.
const SPECIES_META = {
  zebra:     { rarity: 'Commun',     rarityRank: 0, tameSec: 3.2, income: 0.5, tameBonus: 8,   color: '#e8e2d2', zone: 'Savane' },
  buffalo:   { rarity: 'Commun',     rarityRank: 0, tameSec: 3.6, income: 0.5, tameBonus: 10,  color: '#8a6a4a', zone: 'Savane' },
  ostrich:   { rarity: 'Commun',     rarityRank: 0, tameSec: 3.4, income: 0.8, tameBonus: 12,  color: '#9aa4b8', zone: 'Savane' },
  elephant:  { rarity: 'Rare',       rarityRank: 1, tameSec: 4.2, income: 1.6, tameBonus: 30,  color: '#a8a29a', zone: 'Savane' },
  giraffe:   { rarity: 'Rare',       rarityRank: 1, tameSec: 4.4, income: 1.6, tameBonus: 34,  color: '#e0aa4e', zone: 'Dès 1 000 m' },
  lion:      { rarity: 'Épique',     rarityRank: 2, tameSec: 3.7, income: 3.2, tameBonus: 60,  color: '#d99a3c', zone: 'Dès 1 000 m' },
  rhino:     { rarity: 'Épique',     rarityRank: 2, tameSec: 4.6, income: 3.2, tameBonus: 64,  color: '#8f8c82', zone: 'Dès 2 000 m' },
  crocodile: { rarity: 'Légendaire', rarityRank: 3, tameSec: 4.3, income: 5.5, tameBonus: 110, color: '#5f7a3a', zone: 'Rivière · 2 000 m' },
};
const ZOO_UPGRADES = {
  lasso: { name: 'Lasso renforcé', desc: 'Zone de capture +9 % par niveau', costs: [120, 300, 650] },
  calm:  { name: 'Main douce', desc: 'Colère des animaux −9 % par niveau', costs: [100, 260, 560] },
  coins: { name: 'Aimant à pièces', desc: 'Ramassage des pièces +18 % par niveau', costs: [90, 240, 520] },
};
const ZOO_MISSIONS = [
  { id: 'dist500',   name: 'Première chevauchée', desc: 'Parcourir 500 m au total', goal: 500, reward: 60, stat: 'distance' },
  { id: 'tame5',     name: 'Nouveau gardien', desc: 'Dresser 5 animaux', goal: 5, reward: 120, stat: 'tamed' },
  { id: 'capture10', name: 'Main sûre', desc: 'Réussir 10 captures au lasso', goal: 10, reward: 150, stat: 'captures' },
  { id: 'species4',  name: 'Collectionneur', desc: 'Avoir 4 espèces au zoo', goal: 4, reward: 200, stat: 'species' },
  { id: 'mounts6',   name: 'Sans toucher terre', desc: 'Enchaîner 6 montures en une course', goal: 6, reward: 220, stat: 'bestMounts' },
  { id: 'dist3000',  name: 'Grand voyageur', desc: 'Parcourir 3 000 m au total', goal: 3000, reward: 300, stat: 'distance' },
  { id: 'coins300',  name: 'Trésor de savane', desc: 'Ramasser 300 pièces en course', goal: 300, reward: 260, stat: 'coinsEarned' },
  { id: 'tame15',    name: 'Zoo vivant', desc: 'Dresser 15 animaux', goal: 15, reward: 450, stat: 'tamed' },
  { id: 'species8',  name: 'Savane complète', desc: 'Avoir les 8 espèces au zoo', goal: 8, reward: 900, stat: 'species' },
];
function createZooState(now = 0) {
  const counts = {};
  for (const k of Object.keys(SPECIES_META)) counts[k] = k === 'zebra' ? 1 : 0;
  return {
    v: 1, counts, bank: 0, pendingIncome: 0, lastIncomeAt: now,
    upgrades: { lasso: 0, calm: 0, coins: 0 }, missionsClaimed: {},
    stats: { captures: 0, tamed: 0, distance: 0, coinsEarned: 0,
      runs: 0, bestMounts: 0, speciesTamed: [] },
  };
}
function normalizeZooState(raw, now = 0) {
  const base = createZooState(now);
  if (!raw || typeof raw !== 'object') return base;
  for (const k of Object.keys(SPECIES_META)) {
    const n = Math.floor(raw.counts?.[k]);
    if (Number.isFinite(n) && n >= 0) base.counts[k] = Math.min(n, 9999);
  }
  base.bank = Math.max(0, Math.floor(finiteOr(raw.bank, 0)));
  base.pendingIncome = Math.max(0, finiteOr(raw.pendingIncome, 0));
  base.lastIncomeAt = finiteOr(raw.lastIncomeAt, now) || now;
  for (const k of Object.keys(ZOO_UPGRADES)) {
    base.upgrades[k] = clampN(Math.floor(finiteOr(raw.upgrades?.[k], 0)), 0, 3);
  }
  if (raw.missionsClaimed && typeof raw.missionsClaimed === 'object') {
    for (const m of ZOO_MISSIONS) if (raw.missionsClaimed[m.id]) base.missionsClaimed[m.id] = true;
  }
  for (const k of ['captures', 'tamed', 'distance', 'coinsEarned', 'runs', 'bestMounts']) {
    base.stats[k] = Math.max(0, finiteOr(raw.stats?.[k], 0));
  }
  if (Array.isArray(raw.stats?.speciesTamed)) {
    base.stats.speciesTamed = raw.stats.speciesTamed
      .filter(k => SPECIES_META[k]).slice(0, 8);
  }
  return base;
}
function zooTotalAnimals(z) {
  return Object.values(z.counts).reduce((a, b) => a + b, 0);
}
function zooSpeciesOwned(z) {
  return Object.values(z.counts).filter(n => n > 0).length;
}
function zooEnclosureLevel(count) {
  if (count <= 0) return 0;
  if (count >= 10) return 4;
  if (count >= 6) return 3;
  if (count >= 3) return 2;
  return 1;
}
// Revenu visiteurs / minute : chaque animal attire, rendements decroissants.
function zooIncomePerMin(z) {
  let sum = 0;
  for (const [k, meta] of Object.entries(SPECIES_META)) {
    const n = z.counts[k] || 0;
    if (n > 0) sum += meta.income * Math.pow(n, 0.85);
  }
  return Math.round(sum * 10) / 10;
}
function zooAccrueIncome(z, now) {
  const last = Number.isFinite(z.lastIncomeAt) ? z.lastIncomeAt : now;
  const elapsedMin = clampN((now - last) / 60000, 0, 480); // plafond 8 h
  z.pendingIncome = Math.min(
    z.pendingIncome + zooIncomePerMin(z) * elapsedMin,
    200 + zooTotalAnimals(z) * 30); // caisse d'entree plafonnee
  z.lastIncomeAt = now;
  return z.pendingIncome;
}
function zooCollectIncome(z, now) {
  zooAccrueIncome(z, now);
  const gain = Math.floor(z.pendingIncome);
  z.pendingIncome -= gain;
  z.bank += gain;
  return gain;
}
function zooUpgradeCost(z, key) {
  const def = ZOO_UPGRADES[key];
  if (!def) return null;
  const lvl = z.upgrades[key] || 0;
  return lvl >= def.costs.length ? null : def.costs[lvl];
}
function zooBuyUpgrade(z, key) {
  const cost = zooUpgradeCost(z, key);
  if (cost === null || z.bank < cost) return false;
  z.bank -= cost;
  z.upgrades[key]++;
  return true;
}
function zooMissionProgress(z, m) {
  const value = m.stat === 'species' ? zooSpeciesOwned(z) : (z.stats[m.stat] || 0);
  return { value: Math.min(value, m.goal), goal: m.goal,
    done: value >= m.goal, claimed: !!z.missionsClaimed[m.id] };
}
function zooClaimMission(z, id) {
  const m = ZOO_MISSIONS.find(x => x.id === id);
  if (!m) return 0;
  const prog = zooMissionProgress(z, m);
  if (!prog.done || prog.claimed) return 0;
  z.missionsClaimed[id] = true;
  z.bank += m.reward;
  return m.reward;
}
function zooTameNeed(species, angerMax) {
  const meta = SPECIES_META[species];
  const base = meta ? meta.tameSec : 3.5;
  // Toujours dressable avant l'ejection, meme au taux de colere max
  // (1,8/s loin dans la course : lion 6 pts = 3,3 s avant ejection).
  return Math.min(base, Math.max(2.0, (finiteOr(angerMax, 9)) * 0.47));
}
// === ZOO PUR FIN ===

// ---------- Zoo : etat, persistance, interface ----------
// Interface injectee depuis game.js (index.html appartient a un autre
// chantier) : navigation dans #menu, panneaux par-dessus, aucun texte
// de debug. Etat lisible par world.js via window.__rodeoZoo (voir
// NOTES-PHYSIQUE.md pour le contrat).
const ZOO_KEY = 'rodeoRealisteZooV1';
let zoo = (() => {
  try { return normalizeZooState(JSON.parse(localStorage.getItem(ZOO_KEY)), Date.now()); }
  catch { return createZooState(Date.now()); }
})();
zooAccrueIncome(zoo, Date.now());
let zooSaveT = 0;
function zooSave() {
  const now = performance.now();
  if (now - zooSaveT < 400) return;
  zooSaveT = now;
  try { localStorage.setItem(ZOO_KEY, JSON.stringify(zoo)); } catch { /* prive */ }
}
function zooSaveNow() { zooSaveT = 0; zooSave(); }
const zooCaptureBonus = () => 1 + (zoo.upgrades.lasso || 0) * 0.09;
const zooAngerFactor = () => 1 - (zoo.upgrades.calm || 0) * 0.09;
const zooCoinMagnet = () => 1 + (zoo.upgrades.coins || 0) * 0.18;
const zooCoinValue = () => 1;

let pendingTame = null; // {species, t, need}
function zooOnCapture(a) {
  zoo.stats.captures++;
  const isNew = !(zoo.counts[a.species] > 0) &&
    !zoo.stats.speciesTamed.includes(a.species);
  pendingTame = { species: a.species, t: 0, need: zooTameNeed(a.species, a.info.anger) };
  zooToast(isNew
    ? `Nouvelle espèce : ${a.info.name} ! Tiens bon pour la dresser`
    : `${a.info.name} attrapé — tiens bon pour le zoo`);
  zooTameMeter(0, a.info.name);
  zooSave();
}
function zooCancelTame() {
  if (pendingTame) { pendingTame = null; zooTameMeter(null); }
}
function zooRideTick(dt, m) {
  if (!pendingTame || pendingTame.species !== m.species) return;
  pendingTame.t += dt;
  const k = clampN(pendingTame.t / pendingTame.need, 0, 1);
  zooTameMeter(k, m.info.name);
  if (k >= 1) {
    const sp = pendingTame.species;
    pendingTame = null;
    zooTameMeter(null);
    zoo.counts[sp]++;
    zoo.stats.tamed++;
    if (!zoo.stats.speciesTamed.includes(sp)) zoo.stats.speciesTamed.push(sp);
    const bonus = SPECIES_META[sp].tameBonus;
    zoo.bank += bonus;
    zooToast(`${m.info.name} rejoint ton zoo · +${bonus} pièces`);
    SFX.coin();
    if (navigator.vibrate && navigator.userActivation?.hasBeenActive) navigator.vibrate([14, 40, 14]);
    zooSaveNow();
    zooRefreshMenu();
  }
}
function zooBankRun() {
  if (G.banked || (G.distance < 1 && G.coins === 0)) return;
  G.banked = true;
  zoo.stats.runs++;
  zoo.stats.distance += Math.round(G.distance);
  zoo.stats.coinsEarned += G.coins;
  zoo.stats.bestMounts = Math.max(zoo.stats.bestMounts, G.mounts);
  zoo.bank += G.coins;
  const el = document.getElementById('overZoo');
  if (el) el.textContent =
    `+${G.coins} pièces en banque · Zoo : ${zooTotalAnimals(zoo)} animal${zooTotalAnimals(zoo) > 1 ? 'aux' : ''} · ${zooSpeciesOwned(zoo)}/8 espèces`;
  zooSaveNow();
  zooRefreshMenu();
}

// ----- Interface premium (injectee, coordonnee aux IDs existants) -----
const zooStyle = document.createElement('style');
zooStyle.textContent = `
#zooNav{display:flex;gap:8px;justify-content:center;flex-wrap:wrap;margin-top:18px;pointer-events:auto}
.zooNavBtn{border:1.5px solid rgba(255,233,196,.55);background:rgba(43,26,12,.5);color:#ffe9c4;
 font:800 15px -apple-system,'Segoe UI',Roboto,sans-serif;padding:11px 18px;border-radius:999px;
 backdrop-filter:blur(8px);cursor:pointer;transition:transform .16s,background .16s;position:relative}
.zooNavBtn:active{transform:scale(.94);background:rgba(224,106,20,.65)}
.zooBadge{position:absolute;top:-7px;right:-5px;background:#ff3b26;color:#fff;font-size:11px;font-weight:900;
 min-width:20px;height:20px;border-radius:999px;display:flex;align-items:center;justify-content:center;padding:0 5px}
#zooBankPill{margin-top:12px;color:#ffe9a8;font-weight:900;font-size:16px;text-shadow:0 2px 8px rgba(0,0,0,.7)}
#zooOverlay{position:fixed;inset:0;z-index:12;display:none;align-items:flex-end;justify-content:center;
 background:rgba(16,9,3,.45);backdrop-filter:blur(3px)}
#zooOverlay.open{display:flex}
#zooSheet{width:min(560px,100vw);max-height:88dvh;display:flex;flex-direction:column;
 background:linear-gradient(180deg,rgba(58,36,16,.96),rgba(32,19,8,.97));
 border:1.5px solid rgba(255,220,150,.4);border-bottom:none;border-radius:26px 26px 0 0;
 box-shadow:0 -18px 60px rgba(0,0,0,.55);color:#fff3d6;overflow:hidden;
 animation:zooUp .34s cubic-bezier(.22,1.2,.36,1)}
@keyframes zooUp{from{transform:translateY(46px);opacity:0}to{transform:none;opacity:1}}
#zooHead{display:flex;align-items:center;gap:10px;padding:calc(14px + env(safe-area-inset-top)) 18px 10px}
#zooTitle{font-size:24px;font-weight:950;letter-spacing:.3px;flex:1}
#zooBank{font-weight:900;color:#ffe9a8;background:rgba(0,0,0,.28);padding:7px 13px;border-radius:999px;
 border:1.5px solid rgba(255,220,140,.6)}
#zooClose{width:38px;height:38px;border-radius:12px;border:1.5px solid rgba(255,240,210,.5);
 background:rgba(0,0,0,.25);color:#ffe9c4;font-size:17px;font-weight:900;cursor:pointer}
#zooTabs{display:flex;gap:7px;padding:4px 16px 12px}
.zooTab{flex:1;border:none;cursor:pointer;padding:11px 4px;border-radius:14px;font:850 14.5px inherit;
 font-family:-apple-system,'Segoe UI',Roboto,sans-serif;background:rgba(255,243,214,.12);color:#ffe9c4;
 transition:background .18s,transform .16s}
.zooTab.on{background:linear-gradient(180deg,#ffb02e,#e06a14);color:#fff8e6;box-shadow:0 4px 14px rgba(224,106,20,.45)}
.zooTab:active{transform:scale(.96)}
#zooBody{overflow-y:auto;-webkit-overflow-scrolling:touch;padding:2px 16px calc(20px + env(safe-area-inset-bottom))}
.zooSummary{display:flex;gap:8px;margin-bottom:14px}
.zooStat{flex:1;background:rgba(255,243,214,.09);border:1px solid rgba(255,220,150,.22);
 border-radius:16px;padding:11px 6px;text-align:center}
.zooStat b{display:block;font-size:20px;color:#ffe9a8}
.zooStat span{font-size:11.5px;font-weight:700;opacity:.82}
.zooGrid{display:grid;grid-template-columns:1fr 1fr;gap:10px}
.zooCard{background:rgba(255,243,214,.08);border:1px solid rgba(255,220,150,.2);border-radius:18px;padding:13px}
.zooCard.locked{opacity:.62}
.zooMedal{width:46px;height:46px;border-radius:50%;display:flex;align-items:center;justify-content:center;
 font-size:21px;font-weight:950;color:#2a1a08;margin-bottom:8px;box-shadow:inset 0 -6px 12px rgba(0,0,0,.25),0 4px 10px rgba(0,0,0,.35)}
.zooName{font-weight:900;font-size:16.5px}
.zooRarity{font-size:11px;font-weight:900;letter-spacing:.8px;text-transform:uppercase}
.zooMeta{font-size:12.5px;font-weight:650;opacity:.88;line-height:1.55;margin-top:3px}
.zooRow{display:flex;align-items:center;gap:12px;background:rgba(255,243,214,.08);
 border:1px solid rgba(255,220,150,.2);border-radius:18px;padding:13px;margin-bottom:10px}
.zooRowMain{flex:1;min-width:0}
.zooBar{height:9px;border-radius:999px;background:rgba(0,0,0,.35);overflow:hidden;margin-top:8px}
.zooBar i{display:block;height:100%;border-radius:999px;background:linear-gradient(90deg,#ffb02e,#ff7a1a);
 transition:width .45s cubic-bezier(.22,1,.36,1)}
.zooBtn{border:none;cursor:pointer;border-radius:999px;padding:11px 17px;font:900 14px -apple-system,sans-serif;
 background:linear-gradient(180deg,#ffb02e,#e06a14);color:#fff8e6;box-shadow:0 4px 0 #8a3d08;
 transition:transform .15s,opacity .15s;white-space:nowrap}
.zooBtn:active{transform:translateY(3px);box-shadow:0 1px 0 #8a3d08}
.zooBtn:disabled{opacity:.42;box-shadow:none}
.zooPips{letter-spacing:3px;color:#ffb02e;font-size:13px}
#zooToast{position:fixed;left:50%;bottom:calc(26px + env(safe-area-inset-bottom));transform:translate(-50%,18px);
 z-index:14;background:rgba(43,26,12,.88);color:#ffe9c4;font:800 14.5px -apple-system,sans-serif;
 padding:12px 20px;border-radius:999px;border:1.5px solid rgba(255,220,150,.55);backdrop-filter:blur(8px);
 opacity:0;pointer-events:none;transition:opacity .28s,transform .28s;max-width:92vw;text-align:center;
 box-shadow:0 12px 34px rgba(0,0,0,.45)}
#zooToast.show{opacity:1;transform:translate(-50%,0)}
#tameMeter{position:fixed;top:calc(64px + env(safe-area-inset-top));left:50%;transform:translateX(-50%);
 z-index:6;display:none;align-items:center;gap:8px;background:rgba(43,26,12,.55);border:1.5px solid rgba(255,180,200,.65);
 padding:7px 14px 7px 11px;border-radius:999px;backdrop-filter:blur(6px);color:#ffe3ec;
 font:850 13px -apple-system,sans-serif;pointer-events:none}
#tameBar{width:92px;height:8px;border-radius:999px;background:rgba(0,0,0,.4);overflow:hidden}
#tameFill{height:100%;width:0%;border-radius:999px;background:linear-gradient(90deg,#ff8fb2,#ff4d7a);transition:width .18s linear}
#overZoo{margin-top:8px;color:#ffd98a;font-weight:800;font-size:min(4.2vw,17px);text-shadow:0 2px 8px rgba(0,0,0,.8)}
`;
document.head.appendChild(zooStyle);

const zooNav = document.createElement('div');
zooNav.id = 'zooNav';
zooNav.innerHTML = `
  <button class="zooNavBtn" data-zoo-open="zoo">Zoo<span class="zooBadge" id="zooBadgeAnimals"></span></button>
  <button class="zooNavBtn" data-zoo-open="missions">Missions<span class="zooBadge" id="zooBadgeMissions" style="display:none"></span></button>
  <button class="zooNavBtn" data-zoo-open="shop">Boutique</button>`;
const zooBankPill = document.createElement('div');
zooBankPill.id = 'zooBankPill';
const menuEl = $('menu');
menuEl.insertBefore(zooBankPill, menuEl.querySelector('.howto'));
menuEl.insertBefore(zooNav, menuEl.querySelector('.howto'));

const zooOverlay = document.createElement('div');
zooOverlay.id = 'zooOverlay';
zooOverlay.innerHTML = `
  <div id="zooSheet" role="dialog" aria-modal="true">
    <div id="zooHead"><div id="zooTitle">Zoo</div><div id="zooBank"></div>
      <button id="zooClose" aria-label="Fermer">✕</button></div>
    <div id="zooTabs">
      <button class="zooTab" data-zoo-tab="zoo">Zoo</button>
      <button class="zooTab" data-zoo-tab="missions">Missions</button>
      <button class="zooTab" data-zoo-tab="shop">Boutique</button>
    </div>
    <div id="zooBody"></div>
  </div>`;
document.body.appendChild(zooOverlay);

const zooToastEl = document.createElement('div');
zooToastEl.id = 'zooToast';
document.body.appendChild(zooToastEl);
let zooToastT = null;
function zooToast(msg) {
  zooToastEl.textContent = msg;
  zooToastEl.classList.add('show');
  clearTimeout(zooToastT);
  zooToastT = setTimeout(() => zooToastEl.classList.remove('show'), 2600);
}
const tameEl = document.createElement('div');
tameEl.id = 'tameMeter';
tameEl.innerHTML = `<span>♥</span><span id="tameName"></span><div id="tameBar"><div id="tameFill"></div></div>`;
document.body.appendChild(tameEl);
function zooTameMeter(k, name) {
  if (k === null) { tameEl.style.display = 'none'; return; }
  tameEl.style.display = 'flex';
  document.getElementById('tameName').textContent = name || '';
  document.getElementById('tameFill').style.width = Math.round(k * 100) + '%';
}
const overZooEl = document.createElement('div');
overZooEl.id = 'overZoo';
$('gameover').insertBefore(overZooEl, $('btnRetry'));

let zooTab = 'zoo';
const RARITY_COLORS = ['#cfe3b8', '#8fd0ff', '#d9a7ff', '#ffd24d'];
function zooRefreshMenu() {
  zooAccrueIncome(zoo, Date.now());
  zooBankPill.textContent =
    `🪙 ${zoo.bank} pièces · Zoo : ${zooTotalAnimals(zoo)} animal${zooTotalAnimals(zoo) > 1 ? 'aux' : ''}`;
  const badge = document.getElementById('zooBadgeAnimals');
  if (badge) badge.textContent = zooTotalAnimals(zoo);
  const claimable = ZOO_MISSIONS.filter(m => {
    const p = zooMissionProgress(zoo, m); return p.done && !p.claimed;
  }).length;
  const mb = document.getElementById('zooBadgeMissions');
  if (mb) { mb.style.display = claimable ? 'flex' : 'none'; mb.textContent = claimable; }
}
function zooRender() {
  zooAccrueIncome(zoo, Date.now());
  document.getElementById('zooBank').textContent = `🪙 ${zoo.bank}`;
  document.getElementById('zooTitle').textContent =
    zooTab === 'zoo' ? 'Ton zoo' : zooTab === 'missions' ? 'Missions' : 'Boutique';
  for (const b of zooOverlay.querySelectorAll('.zooTab')) {
    b.classList.toggle('on', b.dataset.zooTab === zooTab);
  }
  const body = document.getElementById('zooBody');
  if (zooTab === 'zoo') {
    const pending = Math.floor(zoo.pendingIncome);
    let html = `<div class="zooSummary">
      <div class="zooStat"><b>${zooTotalAnimals(zoo)}</b><span>animaux</span></div>
      <div class="zooStat"><b>${zooSpeciesOwned(zoo)}/8</b><span>espèces</span></div>
      <div class="zooStat"><b>${String(zooIncomePerMin(zoo)).replace('.', ',')}</b><span>pièces / min</span></div></div>`;
    if (pending > 0) {
      html += `<div class="zooRow"><div class="zooRowMain"><div class="zooName">Visiteurs du zoo</div>
        <div class="zooMeta">${pending} pièces t'attendent à l'entrée</div></div>
        <button class="zooBtn" data-zoo-action="collect">Récupérer</button></div>`;
    }
    html += '<div class="zooGrid">';
    for (const [key, meta] of Object.entries(SPECIES_META)) {
      const n = zoo.counts[key] || 0;
      const lvl = zooEnclosureLevel(n);
      html += `<div class="zooCard${n ? '' : ' locked'}">
        <div class="zooMedal" style="background:${n ? meta.color : '#6b5a44'}">${n ? SPECIES[key].name[0] : '?'}</div>
        <div class="zooName">${n ? SPECIES[key].name : 'À découvrir'}</div>
        <div class="zooRarity" style="color:${RARITY_COLORS[meta.rarityRank]}">${meta.rarity}</div>
        <div class="zooMeta">${n
          ? `${n} dans l'enclos · niveau ${lvl}<br>+${String(Math.round(meta.income * Math.pow(n, 0.85) * 10) / 10).replace('.', ',')} pièces/min`
          : `Attrape-en un au lasso<br>${meta.zone}`}</div></div>`;
    }
    body.innerHTML = html + '</div>';
  } else if (zooTab === 'missions') {
    body.innerHTML = ZOO_MISSIONS.map(m => {
      const p = zooMissionProgress(zoo, m);
      const pct = Math.round(p.value / p.goal * 100);
      const btn = p.claimed
        ? '<button class="zooBtn" disabled>Réussi</button>'
        : p.done
          ? `<button class="zooBtn" data-zoo-action="claim" data-id="${m.id}">+${m.reward} 🪙</button>`
          : `<button class="zooBtn" disabled>+${m.reward} 🪙</button>`;
      return `<div class="zooRow"><div class="zooRowMain">
        <div class="zooName">${m.name}</div>
        <div class="zooMeta">${m.desc} · ${Math.floor(p.value)}/${m.goal}</div>
        <div class="zooBar"><i style="width:${pct}%"></i></div></div>${btn}</div>`;
    }).join('');
  } else {
    body.innerHTML = Object.entries(ZOO_UPGRADES).map(([key, def]) => {
      const lvl = zoo.upgrades[key] || 0;
      const cost = zooUpgradeCost(zoo, key);
      const pips = '●'.repeat(lvl) + '○'.repeat(3 - lvl);
      const btn = cost === null
        ? '<button class="zooBtn" disabled>Maximum</button>'
        : `<button class="zooBtn" data-zoo-action="buy" data-id="${key}" ${zoo.bank < cost ? 'disabled' : ''}>${cost} 🪙</button>`;
      return `<div class="zooRow"><div class="zooRowMain">
        <div class="zooName">${def.name} <span class="zooPips">${pips}</span></div>
        <div class="zooMeta">${def.desc}</div></div>${btn}</div>`;
    }).join('') +
    '<div class="zooMeta" style="text-align:center;padding:6px">Les pièces de course et du zoo alimentent la même banque.</div>';
  }
}
function zooOpen(tab) {
  audio();
  zooTab = tab || 'zoo';
  zooOverlay.classList.add('open');
  zooRender();
  tone(620, 0.09, 'sine', 0.07, 180);
}
function zooClose() {
  zooOverlay.classList.remove('open');
  zooRefreshMenu();
  zooSaveNow();
}
zooNav.addEventListener('click', e => {
  const b = e.target.closest('[data-zoo-open]');
  if (b) zooOpen(b.dataset.zooOpen);
});
zooOverlay.addEventListener('click', e => {
  if (e.target === zooOverlay || e.target.id === 'zooClose') { zooClose(); return; }
  const tab = e.target.closest('[data-zoo-tab]');
  if (tab) { zooTab = tab.dataset.zooTab; zooRender(); tone(540, 0.07, 'sine', 0.05, 120); return; }
  const act = e.target.closest('[data-zoo-action]');
  if (!act || act.disabled) return;
  audio();
  if (act.dataset.zooAction === 'collect') {
    const gain = zooCollectIncome(zoo, Date.now());
    zooToast(`+${gain} pièces des visiteurs`);
    SFX.coin();
  } else if (act.dataset.zooAction === 'buy') {
    if (zooBuyUpgrade(zoo, act.dataset.id)) {
      zooToast(`${ZOO_UPGRADES[act.dataset.id].name} amélioré`);
      SFX.coin();
      if (navigator.vibrate && navigator.userActivation?.hasBeenActive) navigator.vibrate(16);
    }
  } else if (act.dataset.zooAction === 'claim') {
    const gain = zooClaimMission(zoo, act.dataset.id);
    if (gain) { zooToast(`Mission réussie · +${gain} pièces`); SFX.coin(); }
  }
  zooSaveNow();
  zooRender();
  zooRefreshMenu();
});
setInterval(() => { zooAccrueIncome(zoo, Date.now()); zooSave(); }, 20000);
zooRefreshMenu();
$('menuBest').textContent = G.best > 0 ? `🏆 Record : ${G.best} m` : '';
if (Math.floor(zoo.pendingIncome) >= 10) {
  setTimeout(() => zooToast(
    `Les visiteurs ont laissé ${Math.floor(zoo.pendingIncome)} pièces au zoo`), 900);
}
// Contrat public pour world.js / autres ecrans : lecture seule conseillee.
window.__rodeoZoo = {
  version: 1,
  meta: SPECIES_META,
  getState: () => JSON.parse(JSON.stringify(zoo)),
  totalAnimals: () => zooTotalAnimals(zoo),
  speciesOwned: () => zooSpeciesOwned(zoo),
  incomePerMin: () => zooIncomePerMin(zoo),
  enclosureLevel: sp => zooEnclosureLevel(zoo.counts[sp] || 0),
  open: zooOpen,
};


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
  // dt borne : un retour d'arriere-plan iOS ne teleporte jamais le jeu.
  const dt = clampN(clock.getDelta(), 0, 0.05) || 0.0001;
  const t = G.time += dt;
  const playerZ = (G.state === 'jumping' || G.state === 'landing' ||
    G.state === 'falling') ? G.riderPos.z
    : G.mount ? G.mount.group.position.z : G.riderPos.z;
  const paused = G.state === 'paused';

  if (!paused) {
    // --- Troupeau : course naturelle, errance, recyclage ---
    for (let hi = 0; hi < herd.length; hi++) {
      const a = herd[hi];
      if (a.gallery) { animateAnimal(a, t, 0.55, 0); continue; }
      if (G.state === 'menu' && hi === 0) {
        // Héros du menu : broute calmement à côté du cavalier.
        a.group.position.set(-2.5, a.group.position.y, -8.6);
        a.group.rotation.y = -0.55;
        if (a._shadowOn !== true) {
          a._shadowOn = true;
          a.group.traverse(o => { if (o.isMesh) o.castShadow = o !== a.contactShadow; });
        }
        animateAnimalIdle(a, t, 'graze');
        continue;
      }
      const isMount = a === G.mount && (G.state === 'riding' || G.state === 'landing');
      let speed = a.speed;
      if (isMount) {
        const anger01 = G.anger / G.angerMax;
        speed = a.speed * (1 + anger01 * 0.55 + Math.min(0.35, G.distance / 6000)) + (G.reactT > 0 ? 2.2 : 0);
        if (world.rivers && world.rivers.some(z => Math.abs(a.group.position.z - z) < (world.riverHalfWidth || 3.4))) {
          speed *= a.species === 'crocodile' ? 1.25 : 0.62;
          if (world.emitSplash && rnd() > 0.4) world.emitSplash(a.group.position.x, 0.12, a.group.position.z + 0.7, 4);
        }
        G.steer += (G.steerTarget - G.steer) * smoothK(9, dt);
        a.vx = lateralSpeed(G.steer, a.info.turn);
        // Mur doux du corridor : on ralentit lateralement avant le bord.
        const ax = a.group.position.x;
        if (ax > 7.9 && a.vx > 0) a.vx *= Math.max(0, (PHYS.corridorX - ax) / 0.7);
        if (ax < -7.9 && a.vx < 0) a.vx *= Math.max(0, (PHYS.corridorX + ax) / 0.7);
        G.balance += (G.steer * 0.9 - G.balance) * smoothK(6, dt);
        G.mountSpeed = speed;
      } else {
        a.wander += dt * 0.35;
        a.vx = Math.sin(a.wander) * 0.55;
        if (a.group.position.z > playerZ + 24 &&
            a !== G.aimTarget && a !== G.landTarget) {
          // recycle loin devant avec une espece variee
          const sp = speciesForDistance(G.distance + 200);
          if (sp !== a.species) {
            // Remplacement propre : l'ancien part au pool intact, le
            // nouveau prend sa place dans herd (jamais de doublon).
            const fresh = obtainAnimal(sp);
            fresh.gallery = false;
            fresh.group.rotation.set(0, 0, 0);
            fresh.group.position.copy(a.group.position);
            fresh.x = a.x; fresh.z = a.z; fresh.vx = 0; fresh.wander = a.wander;
            fresh.currentSpeed = fresh.info.speed;
            fresh.speed = fresh.info.speed * (0.9 + rnd() * 0.2);
            scene.remove(a.group);
            (animalPool[a.species] ||= []).push(a);
            scene.add(fresh.group);
            herd[hi] = fresh;
            fresh.group.position.z = playerZ - (G.distance > 1000 ? 145 : 165) - rnd() * 25;
            fresh.group.position.x = (rnd() - 0.5) * 11.5;
            continue;
          }
          a.group.position.z = playerZ - (G.distance > 1000 ? 145 : 165) - rnd() * 25;
          a.group.position.x = (rnd() - 0.5) * 11.5;
        }
      }
      a.currentSpeed = speed;
      a.group.position.x = clampN(a.group.position.x + a.vx * dt,
        -PHYS.corridorX, PHYS.corridorX);
      a.group.position.z -= speed * dt;
      // Lacet coherent avec la trajectoire reelle (vecteur vitesse).
      a.group.rotation.y = clampN(-Math.atan2(a.vx, Math.max(4, speed)) * 0.9, -0.42, 0.42);
      const anger01 = isMount ? G.anger / G.angerMax : 0;
      animateAnimal(a, t, speed / 16, anger01, isMount);
      // LOD iPhone : ombre coupée hors caméra d'ombre, détails fins
      // masqués au-delà de 42 m, animal entier masqué au-delà de 90 m
      // (minuscule dans le brouillard, jamais cible de lasso à cette
      // distance). ~55k tris/animal : c'est ce qui rend 12 animaux
      // tenables sur iPhone.
      const dzAbs = Math.abs(a.group.position.z - playerZ);
      const wantShadow = dzAbs < 55;
      if (a._shadowOn !== wantShadow) {
        a._shadowOn = wantShadow;
        a.group.traverse(o => { if (o.isMesh) o.castShadow = wantShadow && o !== a.contactShadow; });
      }
      const wantVisible = isMount || dzAbs < 90;
      if (a.group.visible !== wantVisible) a.group.visible = wantVisible;
      const wantDetail = dzAbs < 42;
      if (a._detailOn !== wantDetail) {
        a._detailOn = wantDetail;
        if (!a._detailMeshes) {
          a._detailMeshes = [];
          a.group.traverse(o => {
            if (!o.isMesh || o === a.contactShadow) return;
            if (!o.geometry.boundingSphere) o.geometry.computeBoundingSphere();
            if (o.geometry.boundingSphere.radius < 0.38) a._detailMeshes.push(o);
          });
        }
        for (const m of a._detailMeshes) m.visible = wantDetail;
      }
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
    sanitizePhysics();
    if (G.state === 'riding' && G.mount) {
      const m = G.mount;
      const an = anchorForSpecies(m.species, m.rideY);
      G.distance += (G.mountSpeed || m.currentSpeed || m.speed) * dt;
      // Colere en points : montee reguliere, un peu plus vite loin/plus tard.
      // Grace de depart : la colere ne monte qu'une fois le doigt pose
      // (ou apres 4 s), comme le vrai jeu qui attend le maintien.
      if (G.awaitingHold) {
        G.graceT += dt;
        if (G.holding || G.graceT > 4) G.awaitingHold = false;
      }
      const angerRate = Math.min(1.8, 1 + G.distance / 1400 + G.mounts * 0.012) *
        (typeof zooAngerFactor === 'function' ? zooAngerFactor() : 1);
      if (!G.awaitingHold) G.anger += dt * angerRate;
      const anger01 = clampN(G.anger / G.angerMax, 0, 1);
      if (anger01 > 0.78 && !G.bangPlayed) { G.bangPlayed = true; SFX.angry(); }
      // Cavalier ancre sur le dos : suit rebond, cabrage, roulis, lacet.
      seatWorld(m, rider.root.position);
      rider.root.rotation.order = 'YXZ';
      rider.root.rotation.set(
        m.group.rotation.x * 0.75 - 0.02,
        m.group.rotation.y,
        m.group.rotation.z * 0.8 - G.balance * 0.32);
      G.riderPos.copy(rider.root.position);
      poseRider(rider, 'ride', t, riderPoseOpts(m));
      updateAngerDots(m, anger01);
      bang.visible = anger01 > 0.78;
      if (bang.visible) {
        bang.position.set(m.group.position.x + 0.9,
          an.seatY + m.group.position.y + 0.95 + Math.sin(t * 14) * 0.09,
          m.group.position.z);
        bang.scale.setScalar(0.8 + Math.sin(t * 14) * 0.14);
      }
      G.hoofT -= dt * (G.mountSpeed || m.speed);
      if (G.hoofT <= 0) { G.hoofT = 3.4; SFX.hoof(); }
      if (typeof zooRideTick === 'function') zooRideTick(dt, m);
      checkPickupsAndObstacles(m.group.position, m);
      if (G.state === 'riding' && G.anger >= G.angerMax) eject('anger');
      if (world.rivers) for (const rz of world.rivers) {
        if (Math.abs(rz - m.group.position.z) < 2.6 && rnd() > 0.35 && world.emitSplash) {
          world.emitSplash(m.group.position.x + (rnd() - 0.5) * 1.4, 0.22, m.group.position.z + 0.6, 3);
        }
      }
    } else if (G.state === 'jumping') {
      // Direction en l'air : le doigt vise, sans doigt ca se recentre.
      if (!G.holding) G.steerTarget += (0 - G.steerTarget) * smoothK(2.6, dt);
      G.steer += (G.steerTarget - G.steer) * smoothK(7.5, dt);
      G.balance += (G.steer * 0.8 - G.balance) * smoothK(6, dt);
      updateAim();
      // Magnetisme doux vers le dos vise (jamais vertical : la gravite
      // reste maitresse, l'arc reste lisible et fini).
      const aim = G.aimTarget;
      if (aim && G.jumpT > 0.1) {
        seatWorld(aim, _seatV);
        const pull = G.aimScore < 1 ? 1 : 0.45;
        G.riderVel.x += clampN((_seatV.x - G.riderPos.x) * 3.0, -7, 7) * pull * dt;
        G.riderVel.z += clampN((_seatV.z - G.riderPos.z) * 1.6, -4, 4) * pull * dt;
      }
      // Vitesse laterale pilotee, avance conservee, gravite reelle.
      const latTarget = G.steer * PHYS.airSteerSpeed;
      G.riderVel.x += (latTarget - G.riderVel.x) * smoothK(2.4, dt);
      const steps = Math.max(1, Math.ceil(dt / (1 / 120)));
      const h = dt / steps;
      for (let k = 0; k < steps && G.state === 'jumping'; k++) {
        G.jumpT += h;
        stepBallistic(G.riderPos, G.riderVel, h);
        G.riderPos.x = clampN(G.riderPos.x, -PHYS.corridorX, PHYS.corridorX);
        if (G.riderPos.y > 9) G.riderVel.y = Math.min(G.riderVel.y, 0);
      }
      G.distance += Math.max(0, -G.riderVel.z) * dt;
      if (G.lassoArmed > 0) {
        G.lassoArmed -= dt;
        updateAim();
        if (G.aimTarget && G.aimScore < 1) beginLanding(G.aimTarget);
      }
      if (G.state === 'jumping') {
        // Contact physique avec un dos sans lasso arme : rebond, pas
        // de traversee de l'animal. Lasso arme + cible proche : capture.
        if (G.riderVel.y < 0) {
          for (const a of herd) {
            if (a === G.mount || a.gallery || a === G.bouncedOn) continue;
            const an2 = anchorForSpecies(a.species, a.rideY);
            const seatY = an2.seatY + a.group.position.y;
            if (G.riderPos.y > seatY + 0.12 || G.riderPos.y < an2.backTopY - 0.45) continue;
            const q = captureScore(G.riderPos.x - a.group.position.x,
              G.riderPos.z - (a.group.position.z + an2.seatZ), a.radius * 0.72);
            if (q >= 1) continue;
            if (G.lassoArmed > 0) { beginLanding(a); break; }
            G.bouncedOn = a;
            G.riderPos.y = seatY + 0.12;
            G.riderVel.y = 3.1;
            G.riderVel.x += Math.sign(G.riderPos.x - a.group.position.x || G.steer || 1) * 2.4;
            SFX.land();
            world.emitDust(a.group.position.x, 0.1, a.group.position.z, 8, 1.0);
            break;
          }
        }
      }
      if (G.state === 'jumping' &&
          (G.riderPos.y <= PHYS.groundY && G.riderVel.y < 0 ||
           G.jumpT >= PHYS.jumpMaxTime)) {
        crashToGround('miss');
      }
      if (G.state === 'jumping') {
        rider.root.position.copy(G.riderPos);
        rider.root.rotation.order = 'YXZ';
        rider.root.rotation.set(
          clampN(-G.riderVel.y * 0.016, -0.15, 0.24),
          -G.steer * 0.2,
          -G.steer * 0.26);
        const tuck = clampN(0.5 - G.riderVel.y / (PHYS.jumpVy * 2), 0, 1);
        poseRider(rider, 'jump', t, {
          k: clampN(G.jumpT / 0.85, 0, 1), tuck, balance: G.steer * 0.5,
          legSpread: 0.62,
        });
        updateReticleVisual(t);
        checkPickupsAndObstacles(G.riderPos, null);
      }
    } else if (G.state === 'landing') {
      const a = G.landTarget;
      if (!a || !herd.includes(a)) {
        eject('miss');
      } else {
        G.landT += dt;
        G.steer += (G.steerTarget - G.steer) * smoothK(9, dt);
        G.balance += (G.steer * 0.9 - G.balance) * smoothK(6, dt);
        G.distance += (a.currentSpeed || a.speed) * dt;
        const k = clampN(G.landT / G.landDur, 0, 1);
        // Hermite : vitesse d'arrivee du saut -> vitesse de l'animal,
        // visee sur le point d'assise prevu a la fin (animal en course).
        const remain = Math.max(0, G.landDur - G.landT);
        seatWorld(a, _seatV);
        _seatV.x += (a.vx || 0) * remain;
        _seatV.z -= (a.currentSpeed || a.speed) * remain;
        const k2 = k * k, k3 = k2 * k;
        const h00 = 2 * k3 - 3 * k2 + 1, h10 = k3 - 2 * k2 + k;
        const h01 = -2 * k3 + 3 * k2, h11 = k3 - k2;
        rider.root.position.set(
          h00 * G.landFrom.x + h10 * G.landDur * G.landVel.x +
            h01 * _seatV.x + h11 * G.landDur * (a.vx || 0),
          h00 * G.landFrom.y + h10 * G.landDur * G.landVel.y +
            h01 * _seatV.y + Math.sin(k * Math.PI) * 0.22,
          h00 * G.landFrom.z + h10 * G.landDur * G.landVel.z +
            h01 * _seatV.z + h11 * G.landDur * (-(a.currentSpeed || a.speed)));
        G.riderPos.copy(rider.root.position);
        rider.root.rotation.order = 'YXZ';
        rider.root.rotation.set(
          a.group.rotation.x * 0.75 * k - 0.02 * k,
          a.group.rotation.y * k + (-G.steer * 0.2) * (1 - k),
          a.group.rotation.z * 0.8 * k - G.balance * 0.3 * k);
        const an = anchorForSpecies(a.species, a.rideY);
        poseRider(rider, k < 0.72 ? 'jump' : 'land', t,
          riderPoseOpts(a, { k, tuck: 0.55 + k * 0.45, onAnimal: true }));
        neckWorld(a, _neckV);
        lasso.update(handPos(_handV), _neckV, 0.22, an.lassoScale * (1.12 - k * 0.12));
        if (k >= 1) {
          mountOn(a);
          G.state = 'riding';
          if (typeof zooOnCapture === 'function') zooOnCapture(a);
          world.emitDust(a.group.position.x, 0.1, a.group.position.z, 16, 1.6);
        }
      }
    } else if (G.state === 'falling') {
      G.fallT += dt;
      const steps = Math.max(1, Math.ceil(dt / (1 / 120)));
      const h = dt / steps;
      for (let k = 0; k < steps; k++) stepBallistic(G.riderPos, G.riderVel, h);
      G.riderPos.x = clampN(G.riderPos.x, -PHYS.corridorX - 1, PHYS.corridorX + 1);
      G.spin += dt * 7.5;
      rider.root.position.copy(G.riderPos);
      poseRider(rider, 'fall', t, { spin: G.spin });
      if (G.riderPos.y <= PHYS.groundY && G.riderVel.y < 0) {
        if (G.riderVel.y < -7.5 && !G.groundBounced) {
          // Un rebond amorti, puis on reste au sol.
          G.groundBounced = true;
          G.riderPos.y = PHYS.groundY;
          G.riderVel.y *= -0.26;
          G.riderVel.x *= 0.55; G.riderVel.z *= 0.55;
          G.spin *= 0.35;
          world.emitDust(G.riderPos.x, 0.1, G.riderPos.z, 14, 1.4);
          SFX.thud();
        } else {
          crashToGround(G.overReason || 'miss');
        }
      } else if (G.fallT > 3) {
        crashToGround(G.overReason || 'miss'); // anti-blocage
      }
    } else if (G.state === 'overWait') {
      G.overT += dt;
      if (G.overT > 0.85) gameOver();
    } else if (G.state === 'menu') {
      // Vitrine : cavalier debout (pieds au sol) pres du zebre.
      const hero = herd[0];
      if (hero) {
        rider.root.position.set(2.1, 0.92, -7.8);
        rider.root.rotation.order = 'YXZ';
        rider.root.rotation.set(0, -0.35, 0);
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
    const portrait = camera.aspect < 1;
    camera.position.lerp(new THREE.Vector3(0, portrait ? 5.2 : 3.6, portrait ? 7.5 : 1.5), 0.08);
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
  // Visite zoo 3D ouverte : elle a son propre renderer, on ne paie pas
  // le rendu de la course derrière (batterie + fluidité iPhone).
  if (!document.getElementById('zooVisit')?.classList.contains('open')) {
    renderer.render(scene, camera);
  }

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
        if (fps < 26) { world.setQuality(0); renderer.setPixelRatio(1); }
        else if (fps < 34) { world.setQuality(1); if (pr > 1.01) renderer.setPixelRatio(Math.max(1, pr - 0.25)); }
        else if (fps < 42 && pr > 1.01) renderer.setPixelRatio(Math.max(1, pr - 0.25));
        else if (fps > 57 && pr < PR_MAX) {
          renderer.setPixelRatio(Math.min(PR_MAX, pr + 0.25));
          world.setQuality(2);
        }
      }
    }
    fpsFrames = 0; fpsTime = 0;
  }
}

function updateAngerDots(m, anger01) {
  const an = anchorForSpecies(m.species, m.rideY);
  const v = new THREE.Vector3(m.group.position.x,
    an.seatY + m.group.position.y + 1.62, m.group.position.z).project(camera);
  const x = (v.x * 0.5 + 0.5) * innerWidth, y = (-v.y * 0.5 + 0.5) * innerHeight;
  dotsEl.style.display = anger01 > 0.12 ? 'flex' : 'none';
  dotsEl.style.top = (y - 8) + 'px';
  dotsEl.style.left = x + 'px';
  const lit = Math.round(anger01 * 8);
  [...dotsEl.children].forEach((d, i) => {
    d.className = i < lit ? (anger01 > 0.78 ? 'hot' : 'on') : '';
  });
}
// Pieces ramassables monte ou en l'air ; obstacles seulement au niveau
// du corps (sauter par-dessus un rocher bas est legitime, un arbre non).
function checkPickupsAndObstacles(pos, mount) {
  const magnet = typeof zooCoinMagnet === 'function' ? zooCoinMagnet() : 1;
  for (const c of world.coins) {
    if (c.taken || !c.obj.visible) continue;
    if (Math.abs(c.obj.position.z - pos.z) < 1.5 * magnet &&
        Math.abs(c.obj.position.x - pos.x) < 1.35 * magnet &&
        (mount || pos.y < 3.4)) {
      c.taken = true; c.obj.visible = false;
      const gain = (mount && mount.info.coins > 6 ? 2 : 1) *
        (typeof zooCoinValue === 'function' ? zooCoinValue() : 1);
      G.coins += gain;
      $('coinCount').textContent = G.coins;
      SFX.coin();
    }
  }
  for (const o of world.obstacles) {
    const dz = o.obj.position.z - pos.z;
    if (dz > 2.4 || dz < -2.4) continue;
    const dx = o.obj.position.x - pos.x;
    const bodyR = mount ? mount.radius * 0.55 : 0.42;
    if (Math.hypot(dx, dz) >= o.r + bodyR) continue;
    if (!mount && o.kind === 'rock' && pos.y > 1.55) continue; // saute par-dessus
    if (mount && mount.info.smash && o.kind === 'rock') {
      o.obj.position.x += Math.sign(dx || 1) * 7;
      o.obj.rotation.z += 1.2;
      world.emitDust(pos.x, 0.3, pos.z - 1, 26, 2.2);
      SFX.smash();
    } else {
      eject('crash');
    }
    break;
  }
}
window.__rodeo = { G, herd, world, PHYS, RIDER_ANCHORS, seatWorld, neckWorld,
  resetRun, startJump, tryLasso, beginLanding, eject, togglePause, gameOver, toMenu,
  spawnAnimal, mountOn, renderer, scene, camera, rider,
  get pendingTame() { return pendingTame; },
  zoo: window.__rodeoZoo };
animate();
