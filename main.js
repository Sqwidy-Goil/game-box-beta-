import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.165.0/build/three.module.js';
import { createBrainrot, createRider, createObstacle, createTargetRing } from './models.js';
import { startAudio, stopMusic, toggleMute, sfx } from './audio.js';

const canvas = document.querySelector('#game-canvas');
const shell = document.querySelector('#game-shell');
const loading = document.querySelector('#loading');
const startPanel = document.querySelector('#start-panel');
const endPanel = document.querySelector('#end-panel');
const pausePanel = document.querySelector('#pause-panel');
const soundButton = document.querySelector('#sound-button');
const pauseButton = document.querySelector('#pause-button');
const resumeButton = document.querySelector('#resume-button');
const quitButton = document.querySelector('#quit-button');
const hud = document.querySelector('#hud');
const startButton = document.querySelector('#start-button');
const retryButton = document.querySelector('#retry-button');
const distanceEl = document.querySelector('#distance');
const mountNameEl = document.querySelector('#mount-name');
const capturedEl = document.querySelector('#captured');
const dangerFill = document.querySelector('#danger-fill');
const dangerLabel = document.querySelector('#danger-label');
const dangerTime = document.querySelector('#danger-time');
const messageEl = document.querySelector('#message');
const tapHint = document.querySelector('#tap-hint');
const finalDistance = document.querySelector('#final-distance');
const finalCaptured = document.querySelector('#final-captured');

const scene = new THREE.Scene();
scene.background = new THREE.Color('#a9c9d7');
scene.fog = new THREE.Fog('#c8d8ae', 34, 145);
const camera = new THREE.PerspectiveCamera(54, 1, .1, 260);
camera.position.set(0, 8.6, 12.5);
camera.lookAt(0, .8, -9);
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.7));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.12;

scene.add(new THREE.HemisphereLight('#f4f4d8', '#777d58', 2.05));
const sun = new THREE.DirectionalLight('#fff0ce', 2.55);
sun.position.set(-7, 14, 8);
sun.castShadow = true;
sun.shadow.mapSize.set(1024,1024);
sun.shadow.camera.left=-18; sun.shadow.camera.right=18; sun.shadow.camera.top=20; sun.shadow.camera.bottom=-20;
sun.shadow.bias=-.0002;
scene.add(sun);

const mats = {
  sand: new THREE.MeshStandardMaterial({color:'#d9d59b',roughness:1,flatShading:true}),
  sandAlt: new THREE.MeshStandardMaterial({color:'#c6c88e',roughness:1,flatShading:true}),
  cliff: new THREE.MeshStandardMaterial({color:'#a96f51',roughness:1,flatShading:true}),
  cliffLight: new THREE.MeshStandardMaterial({color:'#c78d65',roughness:1,flatShading:true}),
  grass: new THREE.MeshStandardMaterial({color:'#9dbd69',roughness:1,flatShading:true}),
  stripe: new THREE.MeshStandardMaterial({color:'#f0e2b4',roughness:1}),
};

// Long canyon floor and layered walls give the run a readable 3D corridor.
const floor = new THREE.Mesh(new THREE.PlaneGeometry(17,260), mats.sand);
floor.rotation.x=-Math.PI/2; floor.position.set(0,-.08,-105); floor.receiveShadow=true; scene.add(floor);
const floorPatch = new THREE.Mesh(new THREE.PlaneGeometry(13,260), mats.sandAlt);
floorPatch.rotation.x=-Math.PI/2; floorPatch.position.set(0,-.065,-105); floorPatch.receiveShadow=true; scene.add(floorPatch);
// Small 3D ground fragments scroll past the rider to reinforce the sense of speed.
const groundTiles=[];
for(let i=0;i<58;i++) {
  const tile=new THREE.Mesh(new THREE.BoxGeometry(.22+Math.random()*.42,.035,.2+Math.random()*.42), i%3===0?mats.sandAlt:mats.stripe);
  tile.position.set((Math.random()-.5)*12,-.015,-i*4.4-3);
  tile.rotation.y=Math.random()*Math.PI;
  tile.receiveShadow=true;
  scene.add(tile);
  groundTiles.push(tile);
}
for (const side of [-1,1]) {
  const wall = new THREE.Mesh(new THREE.BoxGeometry(3.2,5.7,240), mats.cliff);
  wall.position.set(side*9.1,2.55,-105); wall.receiveShadow=true; wall.castShadow=true; scene.add(wall);
  const ledge = new THREE.Mesh(new THREE.BoxGeometry(3.4,.62,240), mats.grass);
  ledge.position.set(side*9.1,5.25,-105); ledge.castShadow=true; ledge.receiveShadow=true; scene.add(ledge);
  for(let i=0;i<19;i++) {
    const layer = new THREE.Mesh(new THREE.BoxGeometry(3.3,.34,12.5), i%2?mats.cliffLight:mats.cliff);
    layer.position.set(side*9.1,.65+i%3*.55,-i*12-3);
    layer.castShadow=true; layer.receiveShadow=true; scene.add(layer);
  }
}
// Soft distant clouds (simple 3D clusters).
const cloudMat = new THREE.MeshStandardMaterial({color:'#edf3e6',roughness:1,flatShading:true});
for(let i=0;i<10;i++) {
  const g=new THREE.Group();
  for(let j=0;j<4;j++) {
    const p=new THREE.Mesh(new THREE.BoxGeometry(2.4+Math.random(),.55,.9),cloudMat);
    p.position.set((j-1.5)*1.25,Math.random()*.25,Math.random()*.3); g.add(p);
  }
  g.position.set((i%2?1:-1)*(12+Math.random()*18),13+Math.random()*4,-20-i*18);
  scene.add(g);
}

const TYPES = ['tung','cappu','shark','croc'];
const TARGET_NAMES = {tung:'Bûche Beat',cappu:'Cappu Ballerina',shark:'Requin Turbo',croc:'Crocodilo Jet'};
let targets = [];
let obstacles = [];
let currentMount = null;
let rider = null;
let held = false;
let pointerId = null;
let lastPointerX = 0;
let playerX = 0;
let playerY = 0;
let jumpTimer = 0;
let rideTimer = 0;
let rideLimit = 7.5;
let distance = 0;
let captured = 1;
let speed = 10;
let elapsed = 0;
let spawnCursor = -100;
let gameState = 'menu'; // menu, mounted, airborne, ended
let messageTimer = 0;
let pausedFrom = 'mounted';
let invulnerable = 0;
let tamedCount = 0;
let lastTime = 0;
let worldTime = 0;
const clock = new THREE.Clock();
const laneXs = [-4.3,0,4.3];

function addMount(type, x=0, z=0, isTarget=false) {
  const group = createBrainrot(type);
  group.position.set(x,0,z);
  group.rotation.y = (Math.random()-.5)*.13;
  scene.add(group);
  let ring = null;
  if (isTarget) {
    ring = createTargetRing();
    ring.position.set(x,.04,z);
    scene.add(ring);
  }
  return { type, group, ring, x, z, phase:Math.random()*6.28, target:isTarget };
}
function addObstacle(kind,x,z) {
  const group=createObstacle(kind);
  group.position.set(x,0,z);
  group.rotation.y=(Math.random()-.5)*.4;
  group.scale.setScalar(kind==='tree'?1:kind==='log'?1.12:1);
  scene.add(group);
  obstacles.push({group,kind});
}
function spawnWave(z) {
  const shuffled=[...laneXs].sort(()=>Math.random()-.5);
  const count=2 + (Math.random()>.62 ? 1:0);
  for(let i=0;i<count;i++) {
    const type=TYPES[Math.floor(Math.random()*TYPES.length)];
    const x=shuffled[i];
    const t=addMount(type,x,z-i*1.35,true);
    targets.push(t);
  }
  const kinds=['rock','tree','crystal','log'];
  // Keep the obstacle in a lane that is not always the same as the nearest target.
  const obstacleLane=laneXs[Math.floor(Math.random()*laneXs.length)];
  addObstacle(kinds[Math.floor(Math.random()*kinds.length)],obstacleLane,z+7.5);
  if(Math.random()>.48) {
    const other=laneXs.filter(v=>v!==obstacleLane)[Math.floor(Math.random()*2)];
    addObstacle(Math.random()>.5?'rock':'crystal',other,z+15);
  }
}

function createCurrentMount(type, x=0, z=0) {
  currentMount=addMount(type,x,z,false);
  rider=createRider();
  rider.position.set(0,currentMount.group.userData.seatY,.11);
  currentMount.group.add(rider);
  mountNameEl.textContent=currentMount.group.userData.displayName;
}
function clearWorld() {
  if(currentMount) scene.remove(currentMount.group);
  if(rider) rider=null;
  for(const t of targets) { scene.remove(t.group); if(t.ring) scene.remove(t.ring); }
  for(const o of obstacles) scene.remove(o.group);
  targets=[]; obstacles=[]; currentMount=null;
}
function resetGame() {
  startAudio();
  clearWorld();
  hud.style.opacity='1';
  playerX=0; playerY=0; held=false; pointerId=null; jumpTimer=0; rideTimer=0;
  distance=0; captured=1; speed=10; elapsed=0; spawnCursor=-100; messageTimer=0; invulnerable=0; tamedCount=0;
  createCurrentMount('tung');
  for(let i=0;i<5;i++) spawnWave(-20-i*22);
  spawnCursor=-128;
  gameState='mounted';
  updateHud();
  message('Maintiens pour chevaucher · relâche pour bondir',2.4);
  startPanel.classList.add('hidden'); endPanel.classList.add('hidden'); pausePanel.classList.add('hidden');
  tapHint.textContent='MAINTIENS POUR CHEVAUCHER';
  tapHint.classList.remove('hidden');
}
function message(text, seconds=1.6) {
  messageEl.textContent=text; messageTimer=seconds;
}
function updateHud() {
  distanceEl.textContent=`${Math.floor(distance)} m`;
  capturedEl.textContent=String(captured);
  if(currentMount) mountNameEl.textContent=currentMount.group.userData.displayName;
  const pct=Math.min(100,rideTimer/rideLimit*100);
  dangerFill.style.width=`${pct}%`;
  const remaining=Math.max(0,rideLimit-rideTimer);
  dangerTime.textContent=`${remaining.toFixed(1)} s`;
  dangerLabel.textContent=remaining>4?'CALME':remaining>1.8?'ATTENTION':'ÇA S'ÉNERVE !';
  dangerFill.style.background=remaining>4?'linear-gradient(90deg,#c8ed70,#e9d45d)':remaining>1.8?'linear-gradient(90deg,#f3d15c,#ed9b55)':'linear-gradient(90deg,#ee9861,#e45d58)';
}
function endGame(reason='Obstacle !') {
  if(gameState==='ended' || gameState==='menu') return;
  gameState='ended'; held=false; stopMusic(); if(reason.includes('obstacle')) sfx('hit');
  finalDistance.textContent=`${Math.floor(distance)} m`;
  finalCaptured.textContent=String(captured);
  endPanel.classList.remove('hidden');
  tapHint.classList.add('hidden');
  message(reason,3);
}
function jump() {
  if(gameState!=='mounted') return;
  gameState='airborne'; jumpTimer=0; sfx('jump');
  tapHint.textContent='RETouche POUR ATTRAPER UN BRAINROT';
  message('BONDIS ! Retouche pour attraper une créature',2.2);
}
function tryCatch() {
  if(gameState!=='airborne') return false;
  let best=null, bestScore=Infinity;
  for(const t of targets) {
    const z=t.group.position.z;
    if(z>1 || z< -27) continue;
    const dx=Math.abs(t.group.position.x-playerX);
    if(dx>3.7) continue;
    const score=Math.abs(z+11)+dx*1.35;
    if(score<bestScore){bestScore=score;best=t;}
  }
  if(!best || bestScore>13.5) { message('Vise une créature proche pour l’attraper !',1.8); return false; }
  // Lasso snap: a short leap carries the rider to the chosen creature.
  const index=targets.indexOf(best);
  if(index>=0) targets.splice(index,1);
  if(best.ring) scene.remove(best.ring);
  if(currentMount) scene.remove(currentMount.group);
  currentMount=best;
  currentMount.target=false;
  currentMount.group.position.set(playerX,0,0);
  currentMount.group.rotation.y=0;
  rider=createRider();
  rider.position.set(0,currentMount.group.userData.seatY,.11);
  currentMount.group.add(rider);
  currentMount.phase=Math.random()*6.28;
  gameState='mounted'; rideTimer=0; captured++; invulnerable=.85; sfx('catch');
  playerY=0;
  mountNameEl.textContent=currentMount.group.userData.displayName;
  tapHint.textContent='MAINTIENS POUR CHEVAUCHER';
  message(`ATTRAPÉ : ${currentMount.group.userData.displayName.toUpperCase()} !`,1.5);
  return true;
}

function onPointerDown(e) {
  if(gameState!=='mounted' && gameState!=='airborne') return;
  e.preventDefault();
  if(pointerId!==null) return;
  pointerId=e.pointerId;
  lastPointerX=e.clientX;
  if(gameState==='airborne') {
    // Catching is a tap action: do not let the same touch immediately release and jump again.
    if(tryCatch()) held=false;
  } else {
    held=true;
  }
  try { canvas.setPointerCapture(e.pointerId); } catch {}
}
function onPointerMove(e) {
  if(pointerId!==e.pointerId || !held || gameState!=='mounted') return;
  e.preventDefault();
  const dx=e.clientX-lastPointerX;
  lastPointerX=e.clientX;
  playerX=THREE.MathUtils.clamp(playerX+dx*.022,-5.15,5.15);
}
function onPointerUp(e) {
  if(pointerId!==e.pointerId) return;
  e.preventDefault();
  pointerId=null;
  if(held && gameState==='mounted') { held=false; jump(); }
  else held=false;
}
canvas.addEventListener('pointerdown',onPointerDown,{passive:false});
canvas.addEventListener('pointermove',onPointerMove,{passive:false});
canvas.addEventListener('pointerup',onPointerUp,{passive:false});
canvas.addEventListener('pointercancel',onPointerUp,{passive:false});

const keys={left:false,right:false};
window.addEventListener('keydown',e=>{
  if(e.code==='ArrowLeft'||e.code==='KeyA') keys.left=true;
  if(e.code==='ArrowRight'||e.code==='KeyD') keys.right=true;
  if(e.code==='Space') { e.preventDefault(); if(gameState==='mounted') jump(); else if(gameState==='airborne') tryCatch(); }
});
window.addEventListener('keyup',e=>{
  if(e.code==='ArrowLeft'||e.code==='KeyA') keys.left=false;
  if(e.code==='ArrowRight'||e.code==='KeyD') keys.right=false;
});

function update(dt) {
  if(gameState!=='mounted' && gameState!=='airborne') return;
  elapsed+=dt;
  invulnerable=Math.max(0,invulnerable-dt);
  speed=Math.min(17.5,10+distance*.006);
  distance+=speed*dt;
  worldTime+=dt;
  if(messageTimer>0) { messageTimer-=dt; if(messageTimer<=0 && gameState!=='ended') messageEl.textContent=gameState==='mounted'?'Maintiens et glisse pour diriger · relâche pour bondir':'Retouche pour attraper un Brainrot'; }
  if(keys.left) playerX-=dt*5.7;
  if(keys.right) playerX+=dt*5.7;
  playerX=THREE.MathUtils.clamp(playerX,-5.15,5.15);

  // Scroll all forward scenery toward the rider.
  for(const tile of groundTiles) {
    tile.position.z+=speed*dt;
    if(tile.position.z>4) {
      tile.position.z=-245-Math.random()*12;
      tile.position.x=(Math.random()-.5)*12;
      tile.rotation.y=Math.random()*Math.PI;
    }
  }
  for(const t of targets) {
    t.group.position.z+=speed*dt;
    t.z=t.group.position.z;
    if(t.ring) {
      t.ring.position.set(t.group.position.x,.05,t.group.position.z);
      t.ring.rotation.z+=dt*.7;
      t.ring.scale.setScalar(1+Math.sin(worldTime*4+t.phase)*.055);
    }
    t.group.position.y=.05+Math.sin(worldTime*3+t.phase)*.06;
    t.group.rotation.z=Math.sin(worldTime*2+t.phase)*.035;
  }
  for(let i=targets.length-1;i>=0;i--) {
    if(targets[i].group.position.z>7) {
      scene.remove(targets[i].group); if(targets[i].ring) scene.remove(targets[i].ring); targets.splice(i,1);
    }
  }
  for(const o of obstacles) o.group.position.z+=speed*dt;
  for(let i=obstacles.length-1;i>=0;i--) {
    const o=obstacles[i], z=o.group.position.z;
    if(z>7){scene.remove(o.group);obstacles.splice(i,1);continue;}
    if(z>-.9 && z<1.15 && Math.abs(o.group.position.x-playerX)<1.25 && playerY<.82 && invulnerable<=0) { endGame('BOUM ! Tu as heurté un obstacle.'); return; }
  }
  spawnCursor+=speed*dt;
  if(spawnCursor>-82) { spawnWave(-125); spawnCursor=-125; }

  if(gameState==='mounted') {
    rideTimer+=dt;
    currentMount.group.position.x=THREE.MathUtils.damp(currentMount.group.position.x,playerX,8,dt);
    currentMount.group.position.y=playerY+Math.sin(worldTime*10+currentMount.phase)*.045;
    currentMount.group.rotation.z=THREE.MathUtils.damp(currentMount.group.rotation.z,-(playerX-currentMount.group.position.x)*.025,5,dt);
    currentMount.group.rotation.x=Math.sin(worldTime*9+currentMount.phase)*.025;
    if(rider) {
      rider.rotation.z=Math.sin(worldTime*10+currentMount.phase)*.055;
      rider.position.y=currentMount.group.userData.seatY+Math.sin(worldTime*8)*.025;
    }
    if(rideTimer>rideLimit+2.1) { endGame('Ta monture t’a éjecté !'); return; }
    if(rideTimer>rideLimit*.78 && rideTimer-dt<=rideLimit*.78) sfx('warning');
    if(rideTimer>4.5 && rideTimer-dt<=4.5) { tamedCount++; sfx('tame'); message('BRAINROT APPRIVOISÉ !',1.5); }
    if(rideTimer>rideLimit) { currentMount.group.rotation.z += Math.sin(worldTime*28)*.012; }
  } else if(gameState==='airborne') {
    jumpTimer+=dt;
    playerY=Math.max(0,Math.sin(Math.min(1,jumpTimer/1.05)*Math.PI)*1.65);
    if(currentMount) {
      currentMount.group.position.y=playerY;
      currentMount.group.position.x=playerX;
      currentMount.group.rotation.x=-.3+Math.min(.3,jumpTimer*.2);
    }
    if(jumpTimer>2.65) { endGame('Tu as raté ton atterrissage !'); return; }
  }

  // Camera smoothly tracks the rider while keeping the route visible.
  camera.position.x=THREE.MathUtils.damp(camera.position.x,playerX*.27,2.8,dt);
  camera.lookAt(playerX*.22,.65,-10.5);
  updateHud();
}

function pauseGame(){
  if(gameState!=='mounted' && gameState!=='airborne') return;
  pausedFrom=gameState; gameState='paused'; held=false; pointerId=null; stopMusic(); pausePanel.classList.remove('hidden'); tapHint.classList.add('hidden');
}
function resumeGame(){if(gameState!=='paused')return;gameState=pausedFrom;pausePanel.classList.add('hidden');tapHint.classList.remove('hidden');startAudio();}
pauseButton.addEventListener('click',pauseGame);
resumeButton.addEventListener('click',resumeGame);
quitButton.addEventListener('click',()=>{pausePanel.classList.add('hidden');endGame('Fin de la partie.');});
soundButton.addEventListener('click',()=>{const off=toggleMute();soundButton.textContent=off?'♫ MUET':'♫ SON';});
window.addEventListener('keydown',e=>{if(e.code==='Escape'){if(gameState==='paused')resumeGame();else pauseGame();}});

function resize() {
  const w=shell.clientWidth, h=shell.clientHeight;
  camera.aspect=w/h; camera.fov=w<h?56:48; camera.updateProjectionMatrix();
  renderer.setSize(w,h,false);
}
window.addEventListener('resize',resize);
window.addEventListener('orientationchange',()=>setTimeout(resize,160));
resize();

function animate(now=0) {
  requestAnimationFrame(animate);
  const dt=Math.min(.035,(now-lastTime)/1000 || 0); lastTime=now;
  update(dt);
  renderer.render(scene,camera);
}

startButton.addEventListener('click',()=>resetGame());
retryButton.addEventListener('click',()=>resetGame());
for(const btn of [startButton,retryButton]) {
  btn.addEventListener('pointerdown',e=>e.stopPropagation());
  btn.addEventListener('pointerup',e=>e.stopPropagation());
}

// Prepare a visible 3D world behind the opening panel.
createCurrentMount('tung');
for(let i=0;i<5;i++) spawnWave(-24-i*23);
gameState='menu';
loading.classList.add('hidden');
hud.style.opacity='.72';
animate();
