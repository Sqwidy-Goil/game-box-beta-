// Textures procedurales peintes sur canvas — aucun asset telecharge.
//
// Convention UV des animaux (voir animals.js) :
//   u = tour du corps (0.5 = dos, 0 et 1 = couture sous le ventre)
//   v = le long du corps, 1 = avant/tete/haut de patte, 0 = arriere/bas
// Sur le canvas, le haut (y=0) correspond donc a l'avant de l'animal et
// la fourrure peignee vers l'arriere se dessine vers le bas du canvas.
// Chaque pelage a ses cartes derivees : TEX.<nom>Bump et TEX.<nom>Rough.
import * as THREE from 'three';

let seed = 7;
export function rnd() { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; }
export function setSeed(s) { seed = s % 2147483646 + 1; }

function makeCanvas(w, h) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  return c;
}
function texFrom(canvas, { srgb = true, repeat = true } = {}) {
  const t = new THREE.CanvasTexture(canvas);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}
function canvasTex(w, h, draw, repeat = true) {
  const c = makeCanvas(w, h);
  draw(c.getContext('2d'), w, h);
  return texFrom(c, { repeat });
}
// Dessine un trait en le recopiant de l'autre cote quand il touche un bord,
// pour que la texture boucle sans couture visible.
function wrapped(ctx, w, h, x, y, margin, draw) {
  draw(x, y);
  if (x < margin) draw(x + w, y); else if (x > w - margin) draw(x - w, y);
  if (y < margin) draw(x, y + h); else if (y > h - margin) draw(x, y - h);
}

// Fourrure peignee : traits fins courbes, direction dominante = vers le bas
// du canvas (vers l'arriere du corps / vers le bas des pattes), avec une
// legere derive laterale et des meche plus longues par endroits.
function furStrokes(ctx, w, h, colors, n = 5200, len = 14, spread = 0.34, alpha = 0.3) {
  ctx.lineCap = 'round';
  for (let i = 0; i < n; i++) {
    const x = rnd() * w, y = rnd() * h;
    const a = Math.PI / 2 + (rnd() - 0.5) * 2 * spread + Math.sin(y / h * 6.28 + x / w * 3) * 0.08;
    const l = len * (0.45 + rnd() * 1.15);
    const bend = (rnd() - 0.5) * l * 0.35;
    ctx.strokeStyle = colors[(rnd() * colors.length) | 0];
    ctx.globalAlpha = alpha * (0.45 + rnd() * 0.9);
    ctx.lineWidth = 0.45 + rnd() * 0.95;
    const mx = x + Math.cos(a) * l * 0.55 - Math.sin(a) * bend;
    const my = y + Math.sin(a) * l * 0.55 + Math.cos(a) * bend;
    const ex = x + Math.cos(a) * l, ey = y + Math.sin(a) * l;
    wrapped(ctx, w, h, x, y, l + 4, (ox, oy) => {
      const dx = ox - x, dy = oy - y;
      ctx.beginPath(); ctx.moveTo(ox, oy);
      ctx.quadraticCurveTo(mx + dx, my + dy, ex + dx, ey + dy); ctx.stroke();
    });
  }
  ctx.globalAlpha = 1;
}
// Grandes taches molles de variation de teinte (zones d'ombre du pelage).
function blotches(ctx, w, h, colors, n, rMin, rMax, alpha) {
  for (let i = 0; i < n; i++) {
    const x = rnd() * w, y = rnd() * h;
    const rx = rMin + rnd() * (rMax - rMin), ry = rx * (0.45 + rnd() * 0.6), rot = rnd() * 3;
    ctx.fillStyle = colors[(rnd() * colors.length) | 0];
    ctx.globalAlpha = alpha * (0.4 + rnd() * 0.8);
    wrapped(ctx, w, h, x, y, rx + 4, (ox, oy) => {
      ctx.beginPath(); ctx.ellipse(ox, oy, rx, ry, rot, 0, 7); ctx.fill();
    });
  }
  ctx.globalAlpha = 1;
}
// Carte de relief generique : meme peignage en niveaux de gris.
function furBump(w, h, len = 12, n = 6500) {
  return canvasTex(w, h, (ctx) => {
    ctx.fillStyle = '#808080'; ctx.fillRect(0, 0, w, h);
    furStrokes(ctx, w, h, ['#5a5a5a', '#a8a8a8', '#6e6e6e', '#969696'], n, len, 0.34, 0.5);
  });
}
// Carte de rugosite : base + variations douces (zones plus mates/brillantes).
function roughMap(w, h, base, spread = 46) {
  return canvasTex(w, h, (ctx) => {
    const g = Math.round(base * 255);
    ctx.fillStyle = `rgb(${g},${g},${g})`; ctx.fillRect(0, 0, w, h);
    const lo = Math.max(0, g - spread), hi = Math.min(255, g + spread);
    blotches(ctx, w, h, [`rgb(${lo},${lo},${lo})`, `rgb(${hi},${hi},${hi})`], 260, 26, 130, 0.16);
    furStrokes(ctx, w, h, [`rgb(${lo},${lo},${lo})`, `rgb(${hi},${hi},${hi})`], 2600, 11, 0.34, 0.22);
  });
}
// Peau epaisse ridee (elephant, rhino) : reseau de craquelures polygonales,
// plis horizontaux (anneaux autour du corps) et pores. Retourne aussi le
// relief aligne sur les memes plis.
function wrinkledSkin(base, dark, light, foldStrength = 1) {
  const W = 1024, H = 1024;
  const colorC = makeCanvas(W, H), bumpC = makeCanvas(512, 512);
  const ctx = colorC.getContext('2d'), bctx = bumpC.getContext('2d');
  ctx.fillStyle = base; ctx.fillRect(0, 0, W, H);
  bctx.fillStyle = '#8a8a8a'; bctx.fillRect(0, 0, 512, 512);
  blotches(ctx, W, H, [dark, light], 340, 24, 150, 0.13);
  blotches(ctx, W, H, ['#a68d64', '#8a7350', '#bfa87c'], 150, 30, 170, 0.10); // poussiere/boue seche
  // Craquelures : petits segments anguleux qui se rejoignent en reseau.
  for (let i = 0; i < 2100; i++) {
    let x = rnd() * W, y = rnd() * H;
    let a = rnd() * Math.PI * 2;
    const steps = 2 + ((rnd() * 4) | 0);
    const pts = [[x, y]];
    for (let s = 0; s < steps; s++) {
      a += (rnd() - 0.5) * 1.5;
      x += Math.cos(a) * (16 + rnd() * 30); y += Math.sin(a) * (16 + rnd() * 30);
      pts.push([x, y]);
    }
    const lw = 1 + rnd() * 2.6;
    for (const [c2, style, al, sc] of [[ctx, dark, 0.32 + rnd() * 0.36, 1], [bctx, '#2e2e2e', 0.75, 0.5]]) {
      c2.strokeStyle = style; c2.globalAlpha = al; c2.lineWidth = lw * sc; c2.lineCap = 'round';
      c2.beginPath(); c2.moveTo(pts[0][0] * sc, pts[0][1] * sc);
      for (let s = 1; s < pts.length; s++) c2.lineTo(pts[s][0] * sc, pts[s][1] * sc);
      c2.stroke();
    }
    // Liseré clair sous la craquelure (bord de peau qui accroche la lumiere)
    ctx.strokeStyle = light; ctx.globalAlpha = 0.2; ctx.lineWidth = lw;
    ctx.beginPath(); ctx.moveTo(pts[0][0] + 2, pts[0][1] + 3);
    for (let s = 1; s < pts.length; s++) ctx.lineTo(pts[s][0] + 2, pts[s][1] + 3);
    ctx.stroke();
  }
  ctx.globalAlpha = 1; bctx.globalAlpha = 1;
  // Plis annulaires horizontaux, ondules, plus marques par endroits.
  for (let i = 0; i < 46 * foldStrength; i++) {
    const y0 = rnd() * H, amp = 4 + rnd() * 14, ph = rnd() * 6.28, lw = 2 + rnd() * 5;
    for (const [c2, style, al, sc, dy] of [
      [ctx, dark, 0.3 + rnd() * 0.3, 1, 0], [ctx, light, 0.16, 1, lw * 0.9],
      [bctx, '#262626', 0.8, 0.5, 0], [bctx, '#c8c8c8', 0.5, 0.5, lw * 0.45],
    ]) {
      c2.strokeStyle = style; c2.globalAlpha = al; c2.lineWidth = lw * sc;
      c2.beginPath();
      for (let x = -8; x <= W + 8; x += 32) {
        const y = (y0 + Math.sin(x / W * 9 + ph) * amp + dy) * sc;
        x === -8 ? c2.moveTo(x * sc, y) : c2.lineTo(x * sc, y);
      }
      c2.stroke();
    }
  }
  ctx.globalAlpha = 1; bctx.globalAlpha = 1;
  // Pores et petits poils rares
  for (let i = 0; i < 5200; i++) {
    ctx.fillStyle = rnd() > 0.5 ? dark : light;
    ctx.globalAlpha = 0.08 + rnd() * 0.16;
    ctx.beginPath(); ctx.arc(rnd() * W, rnd() * H, 0.8 + rnd() * 2.2, 0, 7); ctx.fill();
  }
  ctx.globalAlpha = 1;
  furStrokes(ctx, W, H, [dark], 700, 9, 0.5, 0.18);
  return { color: texFrom(colorC), bump: texFrom(bumpC, { srgb: false }) };
}
// Iris peint : fibres radiales, anneau limbique sombre, pupille.
function irisTex(inner, mid, outer, slit = false) {
  return canvasTex(256, 256, (ctx, w, h) => {
    const cx = w / 2, cy = h / 2, R = w / 2;
    ctx.fillStyle = '#120b06'; ctx.fillRect(0, 0, w, h);
    const grad = ctx.createRadialGradient(cx, cy, R * 0.18, cx, cy, R);
    grad.addColorStop(0, inner); grad.addColorStop(0.55, mid); grad.addColorStop(0.92, outer);
    grad.addColorStop(1, '#140d07');
    ctx.fillStyle = grad; ctx.beginPath(); ctx.arc(cx, cy, R, 0, 7); ctx.fill();
    for (let i = 0; i < 340; i++) {
      const a = rnd() * Math.PI * 2, r0 = R * (0.2 + rnd() * 0.25), r1 = R * (0.62 + rnd() * 0.36);
      ctx.strokeStyle = rnd() > 0.5 ? inner : outer;
      ctx.globalAlpha = 0.16 + rnd() * 0.34; ctx.lineWidth = 1 + rnd() * 2;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0);
      ctx.lineTo(cx + Math.cos(a + (rnd() - 0.5) * 0.12) * r1, cy + Math.sin(a + (rnd() - 0.5) * 0.12) * r1);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
    ctx.strokeStyle = inner; ctx.globalAlpha = 0.55; ctx.lineWidth = R * 0.045;
    ctx.beginPath(); ctx.arc(cx, cy, R * 0.52, 0, 7); ctx.stroke(); ctx.globalAlpha = 1;
    ctx.fillStyle = '#050403';
    ctx.beginPath();
    if (slit) ctx.ellipse(cx, cy, R * 0.11, R * 0.42, 0, 0, 7);
    else ctx.arc(cx, cy, R * 0.34, 0, 7);
    ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,0.85)'; ctx.lineWidth = R * 0.07;
    ctx.beginPath(); ctx.arc(cx, cy, R * 0.965, 0, 7); ctx.stroke();
  }, false);
}

export const TEX = {};
export function buildTextures() {
  // ---------- Pelages unis ----------
  TEX.lionFur = canvasTex(768, 768, (ctx, w, h) => {
    ctx.fillStyle = '#c69a5e'; ctx.fillRect(0, 0, w, h);
    blotches(ctx, w, h, ['#b3874c', '#d9b277', '#a87c42'], 200, 40, 170, 0.14);
    furStrokes(ctx, w, h, ['#a87c42', '#dbb478', '#8f6836', '#e8c88f', '#77552c'], 15000, 17, 0.3, 0.34);
    furStrokes(ctx, w, h, ['#e8c88f', '#f2dcab'], 2600, 22, 0.24, 0.2);
    blotches(ctx, w, h, ['#a87c42', '#8f6836'], 260, 8, 26, 0.07); // rosettes fantomes
  });
  TEX.lionFurBump = furBump(512, 512, 13);
  TEX.lionFurRough = roughMap(512, 512, 0.9, 40);

  TEX.buffaloFur = canvasTex(768, 768, (ctx, w, h) => {
    ctx.fillStyle = '#584636'; ctx.fillRect(0, 0, w, h);
    blotches(ctx, w, h, ['#463626', '#6b543e', '#382a1e', '#7a5f45'], 240, 36, 160, 0.16);
    // Poil plus grossier et emmele que le lion, meche par paquets.
    furStrokes(ctx, w, h, ['#443324', '#715a42', '#33261a', '#86684e'], 17000, 24, 0.46, 0.4);
    furStrokes(ctx, w, h, ['#2c2016', '#8f7254'], 3600, 34, 0.4, 0.26);
    blotches(ctx, w, h, ['#7d6444', '#5d4a30'], 130, 26, 120, 0.13); // boue seche sur les flancs
  });
  TEX.buffaloFurBump = furBump(512, 512, 18, 8000);
  TEX.buffaloFurRough = roughMap(512, 512, 0.95, 30);

  TEX.maneFur = canvasTex(768, 768, (ctx, w, h) => {
    ctx.fillStyle = '#6e4a26'; ctx.fillRect(0, 0, w, h);
    blotches(ctx, w, h, ['#573a1e', '#845a30', '#3f2a14'], 200, 36, 150, 0.18);
    furStrokes(ctx, w, h, ['#4c3016', '#8a5f30', '#2e1c0c', '#a87a42', '#c49a58'], 20000, 38, 0.3, 0.42);
    furStrokes(ctx, w, h, ['#241708', '#b98d4e'], 4000, 52, 0.22, 0.3);
  });
  TEX.maneFurBump = furBump(512, 512, 26, 9000);
  TEX.maneFurRough = roughMap(512, 512, 0.96, 26);

  // ---------- Zebre ----------
  // Rayures transversales : bandes horizontales sur le canvas (v = longueur).
  // Fines et serrees vers la tete (haut du canvas), larges sur le corps,
  // chevrons sur la croupe, rayures d'ombre brunes entre les noires,
  // fourches occasionnelles sur les flancs, ventre ou elles se rejoignent.
  TEX.zebra = canvasTex(1024, 1024, (ctx, w, h) => {
    ctx.fillStyle = '#efe8d8'; ctx.fillRect(0, 0, w, h);
    blotches(ctx, w, h, ['#e2d7bf', '#f7f2e4', '#d8cbae'], 180, 40, 170, 0.15);
    furStrokes(ctx, w, h, ['#ddd3bd', '#f7f2e6', '#cfc2a6'], 7000, 13, 0.26, 0.3);
    // Profil d'une rayure : decalage vertical selon u (dos au centre).
    // Les flancs (u .25/.75) tirent vers l'arriere, le ventre remonte.
    const profile = (u, chevron) => {
      const side = Math.pow(Math.abs(Math.sin(u * Math.PI * 2)), 1.4); // 1 sur les flancs
      const belly = Math.pow(Math.abs(u - 0.5) * 2, 6);                 // 1 au ventre
      return side * 40 * chevron - belly * 26;
    };
    let y = -30;
    while (y < h + 40) {
      const t = y / h; // 0 = tete, 1 = croupe
      const width = 24 + Math.sin(Math.min(1, t * 1.15) * Math.PI * 0.72) * 52 + rnd() * 14;
      const gap = 34 + rnd() * 30 - t * 8;
      const chevron = 0.55 + t * 1.5; // chevrons marques sur la croupe
      const wob = 1.5 + rnd() * 4, ph = rnd() * 6.28;
      const darkStripe = rnd() > 0.14;
      ctx.fillStyle = darkStripe ? '#201b17' : '#453526';
      ctx.beginPath();
      for (let x = -6; x <= w + 6; x += 16) {
        const u = x / w;
        const yy = y + profile(u, chevron) + Math.sin(u * 22 + ph) * wob * 0.35;
        x === -6 ? ctx.moveTo(x, yy) : ctx.lineTo(x, yy);
      }
      for (let x = w + 6; x >= -6; x -= 16) {
        const u = x / w;
        // Epaisseur qui s'affine sur le ventre et les flancs bas
        const taper = 1 - Math.pow(Math.abs(u - 0.5) * 2, 3) * 0.45;
        const yy = y + width * taper + profile(u, chevron) + Math.sin(u * 22 + ph) * wob * 0.35;
        ctx.lineTo(x, yy);
      }
      ctx.closePath(); ctx.fill();
      // Fourche : une rayure secondaire qui nait sur un flanc
      if (rnd() > 0.55) {
        const s = rnd() > 0.5 ? 0.25 : 0.75;
        ctx.globalAlpha = 0.85; ctx.fillStyle = '#26211c';
        ctx.beginPath();
        const fx = s * w, fy = y + width + gap * 0.4;
        ctx.moveTo(fx - w * 0.16, fy + 16);
        ctx.quadraticCurveTo(fx, fy - 6, fx + w * 0.16, fy + 16);
        ctx.quadraticCurveTo(fx, fy + 9, fx - w * 0.16, fy + 16);
        ctx.fill(); ctx.globalAlpha = 1;
      }
      // Rayure d'ombre brune entre deux noires (zebre des plaines)
      if (t > 0.35 && rnd() > 0.4) {
        ctx.globalAlpha = 0.34; ctx.fillStyle = '#8a6a48';
        const sy = y + width + gap * 0.52;
        ctx.beginPath();
        for (let x = -6; x <= w + 6; x += 24) {
          const yy = sy + profile(x / w, chevron);
          x === -6 ? ctx.moveTo(x, yy) : ctx.lineTo(x, yy);
        }
        for (let x = w + 6; x >= -6; x -= 24) ctx.lineTo(x, sy + 6 + profile(x / w, chevron));
        ctx.closePath(); ctx.fill(); ctx.globalAlpha = 1;
      }
      y += width + gap;
    }
    // Peignage par-dessus tout : le poil traverse les rayures.
    furStrokes(ctx, w, h, ['rgba(30,24,18,0.5)', 'rgba(255,250,238,0.55)'], 5200, 12, 0.24, 0.16);
    // Museau/ventre plus chauds vers le bas du dos... (teinte generale basse)
    const grad = ctx.createLinearGradient(0, 0, w, 0);
    grad.addColorStop(0, 'rgba(120,96,64,0.20)');
    grad.addColorStop(0.22, 'rgba(120,96,64,0)');
    grad.addColorStop(0.78, 'rgba(120,96,64,0)');
    grad.addColorStop(1, 'rgba(120,96,64,0.20)');
    ctx.fillStyle = grad; ctx.fillRect(0, 0, w, h);
  });
  TEX.zebraBump = furBump(512, 512, 11, 8000);
  TEX.zebraRough = roughMap(512, 512, 0.86, 44);

  // ---------- Girafe ----------
  // Taches polygonales a bords irreguliers, reseau creme entre elles,
  // plus petites vers la tete et le bas (haut et bas du canvas = extremites
  // selon la piece), degrade de teinte dans chaque tache.
  TEX.giraffe = canvasTex(1024, 1024, (ctx, w, h) => {
    ctx.fillStyle = '#ead9ac'; ctx.fillRect(0, 0, w, h);
    blotches(ctx, w, h, ['#dec794', '#f4e7c4'], 160, 40, 170, 0.15);
    furStrokes(ctx, w, h, ['#dcc794', '#f2e5c2'], 6000, 11, 0.26, 0.3);
    const cells = [];
    const cols = 7, rows = 9;
    for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++) {
      cells.push([(i + 0.5 + (rnd() - 0.5) * 0.72) / cols * w,
                  (j + 0.5 + (rnd() - 0.5) * 0.72) / rows * h]);
    }
    for (const [cx, cy] of cells) {
      const edge = Math.min(cy / h, 1 - cy / h) * 2; // 0 aux extremites
      const r = (44 + rnd() * 40) * (0.6 + edge * 0.58);
      const n = 7 + ((rnd() * 4) | 0);
      const tone = ['#b06a30', '#9c5c28', '#bd7838', '#8a5224', '#a8642e'][(rnd() * 5) | 0];
      const pts = [];
      for (let k = 0; k < n; k++) {
        const a = k / n * Math.PI * 2 + rnd() * 0.3;
        const rr = r * (0.78 + rnd() * 0.34);
        pts.push([cx + Math.cos(a) * rr, cy + Math.sin(a) * rr * 0.92]);
      }
      const drawPatch = (ox, oy) => {
        const g = ctx.createRadialGradient(cx + ox, cy + oy, r * 0.1, cx + ox, cy + oy, r * 1.15);
        g.addColorStop(0, tone); g.addColorStop(0.78, tone); g.addColorStop(1, '#7e471c');
        ctx.fillStyle = g;
        ctx.beginPath();
        // Bords courbes entre sommets (pas de polygone dur)
        for (let k = 0; k < n; k++) {
          const [px, py] = pts[k], [qx, qy] = pts[(k + 1) % n];
          const mx = (px + qx) / 2 + ox, my = (py + qy) / 2 + oy;
          if (k === 0) ctx.moveTo(mx, my);
          ctx.quadraticCurveTo(px + ox, py + oy, mx, my);
        }
        ctx.closePath(); ctx.fill();
      };
      wrapped(ctx, w, h, cx, cy, r + 6, (ox, oy) => drawPatch(ox - cx, oy - cy));
    }
    furStrokes(ctx, w, h, ['rgba(90,50,20,0.5)', 'rgba(255,246,220,0.5)'], 5200, 10, 0.24, 0.15);
  });
  TEX.giraffeBump = furBump(512, 512, 10, 7500);
  TEX.giraffeRough = roughMap(512, 512, 0.88, 40);

  // ---------- Peaux epaisses ----------
  const ele = wrinkledSkin('#968d80', '#5d564c', '#ada294', 1);
  TEX.elephantSkin = ele.color; TEX.elephantSkinBump = ele.bump;
  TEX.elephantSkinRough = roughMap(512, 512, 0.94, 34);
  const rhi = wrinkledSkin('#7e7a70', '#4e4b44', '#9d988c', 0.7);
  TEX.rhinoSkin = rhi.color; TEX.rhinoSkinBump = rhi.bump;
  TEX.rhinoSkinRough = roughMap(512, 512, 0.95, 30);

  // ---------- Crocodile ----------
  // Ecailles en rangees decalees le long du corps, osteodermes plus
  // grossiers au centre du dos (u ~ 0.5), flancs plus fins et plus clairs.
  const crocDraw = (ctx, w, h, bumpOnly) => {
    ctx.fillStyle = bumpOnly ? '#6a6a6a' : '#46543a'; ctx.fillRect(0, 0, w, h);
    if (!bumpOnly) blotches(ctx, w, h, ['#3a482c', '#57683f', '#6b7a4a'], 200, 36, 150, 0.18);
    const rows = 19, rh = h / rows;
    for (let j = 0; j < rows; j++) {
      const cols = 16, cw = w / cols;
      for (let i = -1; i < cols + 1; i++) {
        const px = i * cw + (j % 2) * cw * 0.5, py = j * rh;
        const u = ((px + cw / 2) / w % 1 + 1) % 1;
        const dorsal = 1 - Math.abs(u - 0.5) * 2; // 1 sur le dos
        const inset = 2.5 + (1 - dorsal) * 2;
        if (bumpOnly) {
          const g = ctx.createRadialGradient(px + cw / 2, py + rh / 2, 2, px + cw / 2, py + rh / 2, cw * 0.62);
          g.addColorStop(0, '#d8d8d8'); g.addColorStop(0.75, '#8a8a8a'); g.addColorStop(1, '#2a2a2a');
          ctx.fillStyle = g;
        } else {
          const tones = dorsal > 0.55
            ? ['#4c5c38', '#3d4c2e', '#57683f', '#5d6136']
            : ['#5f7047', '#6d7f52', '#54663e', '#7a8a5c'];
          ctx.fillStyle = tones[(rnd() * tones.length) | 0];
        }
        ctx.beginPath();
        ctx.moveTo(px + inset, py + inset);
        ctx.lineTo(px + cw - inset, py + inset);
        ctx.lineTo(px + cw - inset * 1.6, py + rh - inset * 0.4);
        ctx.quadraticCurveTo(px + cw / 2, py + rh + inset, px + inset * 1.6, py + rh - inset * 0.4);
        ctx.closePath(); ctx.fill();
        if (!bumpOnly) {
          ctx.strokeStyle = 'rgba(18,26,12,0.7)'; ctx.lineWidth = 3; ctx.stroke();
          ctx.fillStyle = 'rgba(255,255,225,0.12)';
          ctx.beginPath();
          ctx.ellipse(px + cw * 0.5, py + rh * 0.3, cw * 0.24, rh * 0.16, 0, 0, 7); ctx.fill();
          // Carene centrale sur les ecailles du dos
          if (dorsal > 0.5) {
            ctx.strokeStyle = 'rgba(24,32,16,0.55)'; ctx.lineWidth = 4;
            ctx.beginPath(); ctx.moveTo(px + cw / 2, py + 4); ctx.lineTo(px + cw / 2, py + rh - 2); ctx.stroke();
            ctx.strokeStyle = 'rgba(240,240,210,0.2)'; ctx.lineWidth = 2;
            ctx.beginPath(); ctx.moveTo(px + cw / 2 + 3, py + 4); ctx.lineTo(px + cw / 2 + 3, py + rh - 2); ctx.stroke();
          }
        }
      }
    }
    if (!bumpOnly) {
      // Ventre clair (couture u=0/1) et taches sombres irregulieres
      const grad = ctx.createLinearGradient(0, 0, w, 0);
      grad.addColorStop(0, 'rgba(206,196,150,0.85)');
      grad.addColorStop(0.14, 'rgba(206,196,150,0)');
      grad.addColorStop(0.86, 'rgba(206,196,150,0)');
      grad.addColorStop(1, 'rgba(206,196,150,0.85)');
      ctx.fillStyle = grad; ctx.fillRect(0, 0, w, h);
      blotches(ctx, w, h, ['#2e3a22', '#24301a'], 120, 20, 90, 0.2);
    }
  };
  TEX.croc = canvasTex(1024, 1024, (ctx, w, h) => crocDraw(ctx, w, h, false));
  TEX.crocBump = canvasTex(512, 512, (ctx, w, h) => crocDraw(ctx, w, h, true));
  TEX.crocBump.colorSpace = THREE.NoColorSpace;
  TEX.crocRough = roughMap(512, 512, 0.62, 70);

  // ---------- Plumes d'autruche ----------
  // Barbes fines qui descendent en eventail, reflets bleutes sur le noir.
  const featherDraw = (ctx, w, h, bumpOnly) => {
    ctx.fillStyle = bumpOnly ? '#707070' : '#35312d'; ctx.fillRect(0, 0, w, h);
    if (!bumpOnly) blotches(ctx, w, h, ['#2a2724', '#443f39', '#3d4148'], 160, 30, 130, 0.2);
    // Rangees de plumes imbriquees (bord clair + rachis central)
    for (let row = 0; row < 9; row++) for (let col = -1; col < 7; col++) {
      const fx = col * w / 6 + (row % 2) * w / 12, fy = row * h / 8;
      ctx.globalAlpha = bumpOnly ? 0.5 : 0.34;
      ctx.strokeStyle = bumpOnly ? '#b8b8b8' : '#7a7268'; ctx.lineWidth = 2.4;
      ctx.beginPath(); ctx.ellipse(fx + w / 12, fy, w / 11, h / 9.5, 0, 0.15, Math.PI - 0.15); ctx.stroke();
      ctx.globalAlpha = bumpOnly ? 0.4 : 0.28;
      ctx.strokeStyle = bumpOnly ? '#909090' : '#5d564e'; ctx.lineWidth = 1.6;
      ctx.beginPath(); ctx.moveTo(fx + w / 12, fy - h / 14); ctx.lineTo(fx + w / 12, fy + h / 10); ctx.stroke();
    }
    ctx.globalAlpha = 1;
    for (let i = 0; i < 900; i++) {
      const x = rnd() * w, y = rnd() * h, l = 34 + rnd() * 62;
      const sway = (rnd() - 0.5) * 22;
      ctx.strokeStyle = bumpOnly
        ? (rnd() > 0.5 ? '#a8a8a8' : '#4c4c4c')
        : ['#554e47', '#2a2724', '#6b6259', '#171512', '#4a4e57'][(rnd() * 5) | 0];
      ctx.globalAlpha = 0.4 + rnd() * 0.55;
      ctx.lineWidth = 1.6 + rnd() * 2.6;
      wrapped(ctx, w, h, x, y, l, (ox, oy) => {
        ctx.beginPath(); ctx.moveTo(ox, oy);
        ctx.quadraticCurveTo(ox + sway * 0.4, oy + l * 0.55, ox + sway, oy + l);
        ctx.stroke();
      });
    }
    ctx.globalAlpha = 1;
  };
  TEX.feather = canvasTex(768, 768, (ctx, w, h) => featherDraw(ctx, w, h, false));
  TEX.featherBump = canvasTex(512, 512, (ctx, w, h) => featherDraw(ctx, w, h, true));
  TEX.featherBump.colorSpace = THREE.NoColorSpace;
  TEX.featherRough = roughMap(512, 512, 0.92, 36);

  // Peau nue rose (cou/pattes autruche) : anneaux fins + pores.
  TEX.ostrichSkin = canvasTex(512, 512, (ctx, w, h) => {
    ctx.fillStyle = '#c4a08d'; ctx.fillRect(0, 0, w, h);
    blotches(ctx, w, h, ['#b28d78', '#d4b29c', '#a87f6c'], 160, 24, 110, 0.18);
    for (let y = 0; y < h; y += 9 + rnd() * 8) {
      ctx.strokeStyle = '#9a7765'; ctx.globalAlpha = 0.28 + rnd() * 0.25; ctx.lineWidth = 1.6;
      ctx.beginPath();
      for (let x = 0; x <= w; x += 24) {
        const yy = y + Math.sin(x / w * 12 + y) * 2.4;
        x === 0 ? ctx.moveTo(x, yy) : ctx.lineTo(x, yy);
      }
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
    for (let i = 0; i < 2600; i++) {
      ctx.fillStyle = rnd() > 0.5 ? '#a87f6c' : '#dcbda6';
      ctx.globalAlpha = 0.1 + rnd() * 0.18;
      ctx.beginPath(); ctx.arc(rnd() * w, rnd() * h, 0.8 + rnd() * 1.8, 0, 7); ctx.fill();
    }
    ctx.globalAlpha = 1;
    for (let row = 0; row < 14; row++) for (let col = -1; col < 9; col++) {
      const fx = col * w / 8 + (row % 2) * w / 16, fy = row * h / 13;
      ctx.globalAlpha = 0.2; ctx.strokeStyle = '#8f6f5c'; ctx.lineWidth = 1.6;
      ctx.beginPath(); ctx.ellipse(fx + w / 16, fy, w / 15, h / 17, 0, 0.2, Math.PI - 0.2); ctx.stroke();
    }
    ctx.globalAlpha = 1;
  });
  TEX.ostrichSkinBump = TEX.ostrichSkin; // les anneaux suffisent en relief
  TEX.ostrichSkinRough = roughMap(256, 256, 0.78, 40);

  // Keratine (cornes, sabots) : fibres longitudinales + anneaux de croissance.
  TEX.horn = canvasTex(512, 512, (ctx, w, h) => {
    ctx.fillStyle = '#b3a284'; ctx.fillRect(0, 0, w, h);
    blotches(ctx, w, h, ['#9c8a6c', '#c8b898', '#87755c'], 140, 26, 120, 0.2);
    furStrokes(ctx, w, h, ['#8f7c60', '#d2c2a2', '#77664e'], 5200, 30, 0.1, 0.32);
    for (let y = 6; y < h; y += 16 + rnd() * 22) {
      ctx.strokeStyle = '#7d6c54'; ctx.globalAlpha = 0.3 + rnd() * 0.3; ctx.lineWidth = 2 + rnd() * 3;
      ctx.beginPath();
      for (let x = 0; x <= w; x += 24) {
        const yy = y + Math.sin(x / w * 9 + y * 0.4) * 3;
        x === 0 ? ctx.moveTo(x, yy) : ctx.lineTo(x, yy);
      }
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
    for (let i = 0; i < 90; i++) {
      const x = rnd() * w; ctx.strokeStyle = '#6b5a44'; ctx.globalAlpha = 0.25 + rnd() * 0.3; ctx.lineWidth = 1 + rnd() * 1.6;
      ctx.beginPath(); ctx.moveTo(x, rnd() * h * 0.4); ctx.lineTo(x + (rnd() - 0.5) * 14, h * (0.55 + rnd() * 0.45)); ctx.stroke();
    }
    ctx.globalAlpha = 1;
  });
  TEX.hornBump = furBump(256, 256, 22, 3600);
  TEX.hornRough = roughMap(256, 256, 0.55, 60);

  // Iris des yeux
  TEX.irisAmber = irisTex('#d9a441', '#a8721f', '#5e3c10');   // lion, croco
  TEX.irisBrown = irisTex('#7a5230', '#4a2e18', '#241408');   // zebre, girafe, buffle
  TEX.irisDark = irisTex('#4a3826', '#2c1e12', '#120b06');    // elephant, rhino, autruche
  TEX.irisCroc = irisTex('#e3c15c', '#a87f26', '#4e3a10', true); // croco : pupille verticale

  // Ombre de contact douce (disque a degrade radial, alpha)
  TEX.contactShadow = canvasTex(256, 256, (ctx, w, h) => {
    const g = ctx.createRadialGradient(w / 2, h / 2, 4, w / 2, h / 2, w / 2);
    g.addColorStop(0, 'rgba(38,28,16,0.52)');
    g.addColorStop(0.55, 'rgba(38,28,16,0.34)');
    g.addColorStop(0.82, 'rgba(38,28,16,0.13)');
    g.addColorStop(1, 'rgba(38,28,16,0)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
  }, false);

  // ---------- Decor (world.js) : inchange dans l'esprit ----------
  TEX.ground = canvasTex(1024, 1024, (ctx, w, h) => {
    ctx.fillStyle = '#b99a5e'; ctx.fillRect(0, 0, w, h);
    blotches(ctx, w, h, ['#a8894e', '#c9ac6e', '#9a7c44', '#d3ba7e', '#8f9a52'], 420, 24, 150, 0.2);
    furStrokes(ctx, w, h, ['#8a6f3c', '#d9c184', '#77813f', '#c2a35f'], 15000, 11, 0.9, 0.34);
    for (let i = 0; i < 900; i++) {
      ctx.fillStyle = rnd() > 0.5 ? '#7d6438' : '#e2cb92'; ctx.globalAlpha = 0.35 + rnd() * 0.4;
      ctx.beginPath(); ctx.arc(rnd() * w, rnd() * h, 1 + rnd() * 2.6, 0, 7); ctx.fill();
    }
    ctx.globalAlpha = 1;
  });
  TEX.ground.repeat.set(88, 88);
  TEX.bark = canvasTex(512, 512, (ctx, w, h) => {
    ctx.fillStyle = '#5d4630'; ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 240; i++) {
      ctx.strokeStyle = ['#42301f', '#755a3d', '#2f2114', '#86684a'][(rnd() * 4) | 0];
      ctx.globalAlpha = 0.4 + rnd() * 0.5; ctx.lineWidth = 2 + rnd() * 6;
      const x = rnd() * w; ctx.beginPath(); ctx.moveTo(x, -10);
      ctx.bezierCurveTo(x + (rnd() - 0.5) * 36, h * 0.33, x + (rnd() - 0.5) * 36, h * 0.66, x + (rnd() - 0.5) * 24, h + 10);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  });
  TEX.leaves = canvasTex(512, 512, (ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);
    for (let i = 0; i < 5600; i++) {
      const a = rnd() * Math.PI * 2, r = Math.pow(rnd(), 0.5) * w * 0.49;
      const x = w / 2 + Math.cos(a) * r, y = h / 2 + Math.sin(a) * r * 0.82;
      ctx.fillStyle = ['#5d7a33', '#6f8f3d', '#4c6629', '#84a44c', '#97b25a'][(rnd() * 5) | 0];
      ctx.globalAlpha = 0.75 + rnd() * 0.25;
      ctx.beginPath(); ctx.ellipse(x, y, 7 + rnd() * 12, 3.2 + rnd() * 5, rnd() * 3, 0, 7); ctx.fill();
    }
    ctx.globalAlpha = 1;
  }, false);
  TEX.grass = canvasTex(256, 256, (ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);
    for (let i = 0; i < 58; i++) {
      const x = w * 0.5 + (rnd() - 0.5) * w * 0.72;
      ctx.strokeStyle = ['#c2a35f', '#d9c184', '#9aa855', '#b5bd6a', '#e8d49a'][(rnd() * 5) | 0];
      ctx.lineWidth = 2.4 + rnd() * 2.6; ctx.globalAlpha = 0.85;
      ctx.beginPath(); ctx.moveTo(x, h);
      ctx.quadraticCurveTo(x + (rnd() - 0.5) * 22, h * 0.5, x + (rnd() - 0.5) * 74, h * (0.02 + rnd() * 0.34));
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }, false);
  TEX.rock = canvasTex(512, 512, (ctx, w, h) => {
    ctx.fillStyle = '#8a7c68'; ctx.fillRect(0, 0, w, h);
    blotches(ctx, w, h, ['#776852', '#9c8c74', '#655741', '#ada084'], 1600, 5, 40, 0.3);
  });
  return TEX;
}
