import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.165.0/build/three.module.js';

const mat = (color, roughness = 0.85, metalness = 0) => new THREE.MeshStandardMaterial({ color, roughness, metalness, flatShading: true });
const mats = {
  wood: mat('#9b603e'), woodLight: mat('#c18757'), woodDark: mat('#65402f'),
  cream: mat('#fff0cf'), white: mat('#fff9ec'), black: mat('#26313b'),
  pink: mat('#ef8eb0'), pinkDark: mat('#b85d83'), coffee: mat('#6b3927'),
  teal: mat('#62c6bd'), blue: mat('#3e73ad'), yellow: mat('#f3d15c'),
  lime: mat('#a6cd5b'), green: mat('#4c9864'), red: mat('#d96b5e'),
  tooth: mat('#fff4d8'), eye: mat('#17232d'), shine: mat('#ffffff', .35),
  steel: mat('#9daeb4', .4, .25), purple: mat('#8b77c7'), sole: mat('#efe5d1')
};

function mesh(geometry, material, x=0, y=0, z=0, parent) {
  const m = new THREE.Mesh(geometry, material);
  m.position.set(x,y,z);
  m.castShadow = true;
  m.receiveShadow = true;
  if (parent) parent.add(m);
  return m;
}
function box(parent, size, pos, material, bevel=0) {
  const geo = new THREE.BoxGeometry(...size);
  return mesh(geo, material, ...pos, parent);
}
function sphere(parent, radius, pos, material, width=12, height=8) {
  return mesh(new THREE.SphereGeometry(radius, width, height), material, ...pos, parent);
}
function cylinder(parent, rt, rb, h, pos, material, segments=8) {
  return mesh(new THREE.CylinderGeometry(rt, rb, h, segments), material, ...pos, parent);
}
function cone(parent, r, h, pos, material, segments=5) {
  return mesh(new THREE.ConeGeometry(r,h,segments), material, ...pos, parent);
}
function eyes(parent, y, z, spacing=.22, scale=1) {
  for (const x of [-spacing, spacing]) {
    sphere(parent, .105*scale, [x,y,z], mats.white, 10,8);
    sphere(parent, .052*scale, [x+.015,y-.005,z-.085], mats.eye, 8,6);
    sphere(parent, .018*scale, [x+.028,y+.02,z-.13], mats.shine, 6,5);
  }
}

// Four entirely procedural low-poly characters. Every part is actual 3D geometry.
export function createBrainrot(type) {
  const root = new THREE.Group();
  root.userData.type = type;
  let seatY = 1.35, name = 'Brainrot', tint = '#9b603e';

  if (type === 'tung') {
    name = 'Bûche Beat'; tint = '#b77b4f'; seatY = 1.42;
    const body = box(root, [.78,1.42,.66], [0,.92,0], mats.woodLight);
    body.rotation.z = -.06;
    box(root, [.62,.13,.69], [0,1.57,-.01], mats.woodDark);
    // bark slabs and a squared wooden crown
    for (let i=0;i<5;i++) {
      const slab = box(root, [.12,.42,.72], [-.35+i*.17,.92,.01], i%2 ? mats.wood : mats.woodDark);
      slab.rotation.z = (i-2)*.025;
    }
    box(root, [.84,.22,.74], [0,1.72,0], mats.wood);
    eyes(root,1.18,-.36,.18,.95);
    box(root,[.21,.055,.06],[0,.91,-.365],mats.woodDark);
    for (const s of [-1,1]) {
      const arm = box(root,[.19,.67,.2],[s*.52,1.05,0],mats.wood);
      arm.rotation.z = s*.34;
      const leg = box(root,[.2,.46,.25],[s*.22,.24,0],mats.woodDark);
      leg.rotation.z = -s*.12;
      box(root,[.3,.14,.42],[s*.24,.06,-.06],mats.black);
    }
    // little cymbal-like cap
    cylinder(root,.26,.26,.1,[0,1.88,0],mats.yellow,8);
    cylinder(root,.07,.07,.18,[0,2.0,0],mats.woodDark,7);
  }

  if (type === 'cappu') {
    name = 'Cappu Ballerina'; tint = '#e9c5a1'; seatY = 1.72;
    // porcelain cup + coffee surface + foam topping
    cylinder(root,.72,.56,1.12,[0,.86,0],mats.cream,10);
    cylinder(root,.69,.69,.12,[0,1.44,0],mats.white,10);
    cylinder(root,.59,.59,.06,[0,1.515,0],mats.coffee,12);
    const handle = new THREE.Mesh(new THREE.TorusGeometry(.3,.085,6,12), mats.cream);
    handle.position.set(.72,.93,.02); handle.rotation.y = Math.PI/2; handle.castShadow=true; root.add(handle);
    sphere(root,.2,[-.14,1.65,-.03],mats.white,8,6);
    sphere(root,.16,[.13,1.68,-.08],mats.white,8,6);
    sphere(root,.13,[.04,1.82,-.04],mats.white,8,6);
    // face on the front of the cup
    eyes(root,1.04,-.56,.19,.85);
    sphere(root,.055,[0,.88,-.602],mats.pinkDark,8,6);
    // tutu ring
    const tutu = new THREE.Mesh(new THREE.TorusGeometry(.74,.16,6,12),mats.pink);
    tutu.rotation.x=Math.PI/2; tutu.position.y=.57; tutu.castShadow=true; root.add(tutu);
    for(let i=0;i<7;i++) {
      const a=i/7*Math.PI*2;
      const ruffle=cone(root,.16,.28,[Math.cos(a)*.67,.51,Math.sin(a)*.67],mats.pink,5);
      ruffle.rotation.z=Math.PI;
    }
    for(const s of [-1,1]) {
      const leg=cylinder(root,.07,.09,.57,[s*.25,.22,0],mats.woodDark,7); leg.rotation.z=s*.16;
      sphere(root,.16,[s*.28,.08,-.13],mats.pinkDark,8,6);
      const arm=cylinder(root,.055,.06,.47,[s*.73,1.02,0],mats.cream,7); arm.rotation.z=s*-.8;
      sphere(root,.09,[s*.9,1.22,-.02],mats.cream,8,6);
    }
    // tiny bow
    sphere(root,.12,[-.22,1.72,-.02],mats.pink,8,6);
    sphere(root,.12,[.0,1.72,-.02],mats.pink,8,6);
  }

  if (type === 'shark') {
    name = 'Requin Turbo'; tint = '#5a9fb0'; seatY = 1.32;
    // streamlined shark body, pointed snout and upright fin
    const body = sphere(root,.72,[0,.92,0],mats.teal,10,7); body.scale.set(.74,.7,1.35);
    const snout = cone(root,.42,.78,[0,.88,-.93],mats.teal,7); snout.rotation.x=-Math.PI/2;
    // jaw and teeth
    box(root,[.5,.16,.45],[0,.48,-.77],mats.white);
    for(let i=0;i<5;i++) cone(root,.07,.15,[-.2+i*.1,.49,-.91],mats.tooth,4);
    eyes(root,1.22,-.43,.28,.8);
    const dorsal=cone(root,.35,.72,[0,1.55,.04],mats.blue,4); dorsal.rotation.z=Math.PI;
    for(const s of [-1,1]) {
      const fin=cone(root,.26,.52,[s*.48,.86,.24],mats.blue,4); fin.rotation.z=s*-.9; fin.rotation.x=Math.PI/2;
      // chunky sneakers under the shark
      box(root,[.43,.2,.65],[s*.34,.12,-.07],mats.white);
      box(root,[.45,.12,.68],[s*.34,.04,-.09],mats.red);
      box(root,[.08,.12,.26],[s*.34,.2,-.18],mats.yellow);
    }
    // tail fork
    const tail1=cone(root,.34,.78,[-.18,.92,.92],mats.blue,4); tail1.rotation.z=Math.PI/2; tail1.rotation.y=.5;
    const tail2=cone(root,.34,.78,[.18,.92,.92],mats.blue,4); tail2.rotation.z=Math.PI/2; tail2.rotation.y=-.5;
    // gill lines
    for(let i=0;i<3;i++) {
      const g=box(root,[.035,.38,.04],[-.43+i*.11,.91,-.24],mats.blue); g.rotation.z=-.12;
    }
  }

  if (type === 'croc') {
    name = 'Crocodilo Jet'; tint = '#70a95b'; seatY = 1.55;
    const body=sphere(root,.78,[0,.95,.05],mats.green,10,7); body.scale.set(.9,.65,1.28);
    box(root,[.74,.35,.92],[0,.91,-.7],mats.lime);
    box(root,[.78,.22,.8],[0,.66,-.74],mats.green);
    // long snout, nostrils, eyes on top
    for(const s of [-1,1]) {
      sphere(root,.17,[s*.27,1.42,-.45],mats.lime,8,6);
      sphere(root,.09,[s*.29,1.47,-.53],mats.white,8,6);
      sphere(root,.045,[s*.3,1.47,-.6],mats.eye,7,5);
      sphere(root,.045,[s*.22,.86,-1.12],mats.black,7,5);
    }
    for(let i=0;i<6;i++) {
      const tooth=cone(root,.065,.16,[-.28+i*.112,.56,-1.0],mats.tooth,4); tooth.rotation.x=Math.PI;
    }
    for(let i=0;i<5;i++) {
      const scute=cone(root,.14,.23,[-.28+i*.14,1.58,.22+i*.2],mats.lime,4);
    }
    // little wings and jet packs
    for(const s of [-1,1]) {
      const wing=box(root,[.75,.09,.4],[s*.75,1.17,.23],mats.yellow); wing.rotation.z=s*.36;
      cylinder(root,.16,.12,.42,[s*.45,.67,.66],mats.steel,7).rotation.x=Math.PI/2;
      const leg=cylinder(root,.1,.13,.5,[s*.4,.26,.2],mats.green,7); leg.rotation.z=s*.18;
      box(root,[.28,.13,.4],[s*.42,.08,-.02],mats.black);
    }
    const tail=cone(root,.36,.95,[0,.87,1.05],mats.green,5); tail.rotation.x=Math.PI/2;
  }

  root.userData.seatY = seatY;
  root.userData.displayName = name;
  root.userData.tint = tint;
  root.traverse(o => { if (o.isMesh) { o.castShadow=true; o.receiveShadow=true; } });
  return root;
}

export function createRider() {
  const rider = new THREE.Group();
  // Original little space-pilot mascot; deliberately not a cowboy.
  const torso = mesh(new THREE.BoxGeometry(.42,.55,.3), mats.purple, 0,.39,0,rider);
  torso.rotation.z=-.08;
  const head = sphere(rider,.31,[0,.9,-.015],mats.cream,10,8);
  sphere(rider,.25,[0,.9,-.19],mats.blue,10,8); // visor
  box(rider,[.28,.08,.08],[0,1.12,-.18],mats.yellow);
  sphere(rider,.035,[-.09,.92,-.42],mats.white,6,5);
  sphere(rider,.035,[.09,.92,-.42],mats.white,6,5);
  box(rider,[.25,.25,.25],[.28,.43,.12],mats.orange || mats.red);
  for(const s of [-1,1]) {
    const arm=cylinder(rider,.07,.09,.45,[s*.29,.38,-.01],mats.purple,7); arm.rotation.z=s*.55;
    const leg=cylinder(rider,.08,.1,.36,[s*.13,.03,.02],mats.black,7); leg.rotation.z=-s*.12;
  }
  return rider;
}

export function createObstacle(kind) {
  const root = new THREE.Group();
  if (kind === 'tree') {
    cylinder(root,.28,.38,1.7,[0,.86,0],mats.wood,7);
    const greens=[mats.lime,mats.green,mats.yellow];
    const clusters=[[0,1.9,0],[-.48,1.78,-.05],[.45,1.76,.04],[0,2.25,.1],[-.22,2.12,.3],[.3,2.08,-.25]];
    clusters.forEach((p,i)=>{
      const leaf=mesh(new THREE.DodecahedronGeometry(.63,0),greens[i%greens.length],...p,root);
      leaf.scale.set(1.05,.8,1); leaf.rotation.y=i*.55;
    });
  } else if (kind === 'crystal') {
    for(let i=0;i<4;i++) {
      const c=cone(root,.5,.95+Math.random()*.55,[(i-1.5)*.35,.55,Math.sin(i)*.2],i%2?mats.teal:mats.blue,5);
      c.rotation.z=(i-1.5)*.12;
    }
    box(root,[1.7,.18,.85],[0,.09,0],mats.steel);
  } else if (kind === 'rock') {
    for(let i=0;i<5;i++) {
      const r=mesh(new THREE.DodecahedronGeometry(.55+Math.random()*.25,0),i%2?mats.woodDark:mats.wood,...[(i-2)*.38,.35+(i%2)*.18,Math.sin(i)*.22],root);
      r.scale.set(1.1,.8,.9); r.rotation.set(i*.3,i*.7,i*.2);
    }
  } else {
    box(root,[1.6,.65,.55],[0,.35,0],mats.woodLight);
    for(let i=0;i<5;i++) {
      const peg=box(root,[.17,.8,.16],[-.6+i*.3,.72,0],mats.woodDark); peg.rotation.z=(i-2)*.09;
    }
  }
  root.traverse(o=>{if(o.isMesh){o.castShadow=true;o.receiveShadow=true;}});
  return root;
}

export function createTargetRing() {
  const ring = new THREE.Mesh(new THREE.TorusGeometry(.88,.055,7,24), mat('#ffe26c',.48));
  ring.rotation.x = Math.PI/2;
  ring.position.y = .055;
  ring.castShadow = true;
  return ring;
}
