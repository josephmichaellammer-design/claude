// Procedural canvas textures. Everything is generated in code (no external art assets),
// so the output is original and license-clean.
import * as THREE from 'three';

const cache = new Map();
export function canvasTex(key, w, h, draw, { repeat = null, srgb = true, aniso = 4, nearest = false } = {}) {
  const k = key + (repeat ? `@${repeat.join('x')}` : '');
  if (cache.has(k)) return cache.get(k);
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const g = c.getContext('2d');
  draw(g, w, h);
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = aniso;
  if (nearest) { t.magFilter = THREE.NearestFilter; }
  if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(repeat[0], repeat[1]); }
  cache.set(k, t);
  return t;
}

// ---------- deterministic RNG ----------
export function rng(seed = 1) {
  let s = (seed >>> 0) || 1;
  return () => { s ^= s << 13; s >>>= 0; s ^= s >> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; };
}
export function hashStr(str) { let h = 2166136261; for (const ch of str) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619); } return h >>> 0; }

// ---------- color helpers ----------
export function shade(hex, amt) { // amt -1..1
  const c = new THREE.Color(hex); const hsl = {}; c.getHSL(hsl);
  c.setHSL(hsl.h, hsl.s, Math.max(0, Math.min(1, hsl.l + amt)));
  return '#' + c.getHexString();
}
export function mix(a, b, t) { return '#' + new THREE.Color(a).lerp(new THREE.Color(b), t).getHexString(); }

function noise(g, w, h, base, amt, n, r, seed = 7) {
  const R = rng(seed); g.fillStyle = base; g.fillRect(0, 0, w, h);
  for (let i = 0; i < n; i++) {
    g.fillStyle = Math.random() < 0.5 ? shade(base, -amt * R()) : shade(base, amt * R());
    g.globalAlpha = 0.35 + R() * 0.4;
    const s = r * (0.4 + R());
    g.beginPath(); g.arc(R() * w, R() * h, s, 0, Math.PI * 2); g.fill();
  }
  g.globalAlpha = 1;
}
function stitches(g, pts, color = 'rgba(255,255,255,0.35)', dash = [7, 6], width = 2.2) {
  g.save(); g.strokeStyle = color; g.lineWidth = width; g.setLineDash(dash); g.beginPath();
  g.moveTo(pts[0][0], pts[0][1]); for (const p of pts.slice(1)) g.lineTo(p[0], p[1]); g.stroke(); g.restore();
}
function ribbing(g, x, y, w, h, color) {
  g.fillStyle = color; g.fillRect(x, y, w, h);
  g.strokeStyle = shade(color, -0.12); g.lineWidth = 2;
  for (let i = x + 4; i < x + w; i += 7) { g.beginPath(); g.moveTo(i, y); g.lineTo(i, y + h); g.stroke(); }
}

// ---------- clothing ----------
// Each returns a THREE.Texture for one box face. size 256.
export function torsoTex(o, face) {
  const key = `torso:${JSON.stringify(o)}:${face}`;
  return canvasTex(key, 256, 256, (g, W, H) => {
    const st = o.style || 'hoodie', base = o.color || '#1FA7C0', acc = o.accent || '#E8B92A';
    g.fillStyle = base; g.fillRect(0, 0, W, H);
    // subtle fabric shading
    const grd = g.createLinearGradient(0, 0, 0, H); grd.addColorStop(0, 'rgba(255,255,255,0.06)'); grd.addColorStop(1, 'rgba(0,0,0,0.08)');
    g.fillStyle = grd; g.fillRect(0, 0, W, H);
    if (st === 'hoodie') {
      ribbing(g, 0, H * 0.86, W, H * 0.14, acc);
      if (face === 'front') {
        // hood collar
        g.fillStyle = shade(base, -0.06); g.beginPath(); g.moveTo(W * 0.22, 0); g.quadraticCurveTo(W * 0.5, H * 0.16, W * 0.78, 0); g.fill();
        g.strokeStyle = shade(base, -0.18); g.lineWidth = 3; g.beginPath(); g.moveTo(W * 0.22, 0); g.quadraticCurveTo(W * 0.5, H * 0.16, W * 0.78, 0); g.stroke();
        // zipper
        g.strokeStyle = shade(base, -0.22); g.lineWidth = 4; g.beginPath(); g.moveTo(W * 0.5, H * 0.08); g.lineTo(W * 0.5, H * 0.86); g.stroke();
        // drawstrings
        for (const x of [0.4, 0.6]) {
          g.fillStyle = acc; g.fillRect(W * x - 4, H * 0.06, 8, H * 0.36);
          g.fillStyle = '#F4F1EA'; g.beginPath(); g.arc(W * x, H * 0.44, 7, 0, 7); g.fill();
        }
        // kangaroo pocket
        g.fillStyle = shade(base, -0.07);
        g.beginPath(); g.moveTo(W * 0.2, H * 0.84); g.lineTo(W * 0.28, H * 0.58); g.lineTo(W * 0.72, H * 0.58); g.lineTo(W * 0.8, H * 0.84); g.closePath(); g.fill();
        stitches(g, [[W * 0.22, H * 0.83], [W * 0.29, H * 0.6], [W * 0.71, H * 0.6], [W * 0.78, H * 0.83]]);
      } else if (face === 'back') {
        g.fillStyle = shade(base, -0.05); g.beginPath(); g.ellipse(W * 0.5, 0, W * 0.32, H * 0.3, 0, 0, Math.PI); g.fill();
        stitches(g, [[W * 0.18, H * 0.02], [W * 0.3, H * 0.25], [W * 0.7, H * 0.25], [W * 0.82, H * 0.02]]);
      }
      stitches(g, [[0, H * 0.85], [W, H * 0.85]], 'rgba(0,0,0,0.25)');
    } else if (st === 'tshirt' || st === 'tank') {
      if (face === 'front' || face === 'back') {
        g.fillStyle = shade(base, -0.15); g.beginPath(); g.ellipse(W * 0.5, 0, W * 0.2, H * (face === 'front' ? 0.12 : 0.06), 0, 0, Math.PI); g.fill();
        if (face === 'front' && o.logo) { g.fillStyle = acc; g.beginPath(); g.arc(W * 0.5, H * 0.42, W * 0.14, 0, 7); g.fill(); }
        if (face === 'front' && o.stripe) { g.fillStyle = acc; g.fillRect(0, H * 0.38, W, H * 0.12); }
      }
      stitches(g, [[0, H * 0.94], [W, H * 0.94]], 'rgba(0,0,0,0.2)');
    } else if (st === 'suit' || st === 'tuxedo') {
      const shirt = o.shirt || '#F4F4F2', tie = o.tie || acc;
      if (face === 'front') {
        g.fillStyle = shirt; g.beginPath(); g.moveTo(W * 0.3, 0); g.lineTo(W * 0.5, H * 0.62); g.lineTo(W * 0.7, 0); g.fill();
        g.fillStyle = tie; g.beginPath(); g.moveTo(W * 0.46, H * 0.02); g.lineTo(W * 0.54, H * 0.02); g.lineTo(W * 0.56, H * 0.52); g.lineTo(W * 0.5, H * 0.6); g.lineTo(W * 0.44, H * 0.52); g.fill();
        // lapels
        g.fillStyle = shade(base, -0.08);
        g.beginPath(); g.moveTo(W * 0.3, 0); g.lineTo(W * 0.5, H * 0.62); g.lineTo(W * 0.36, H * 0.32); g.lineTo(W * 0.2, H * 0.26); g.lineTo(W * 0.24, 0); g.fill();
        g.beginPath(); g.moveTo(W * 0.7, 0); g.lineTo(W * 0.5, H * 0.62); g.lineTo(W * 0.64, H * 0.32); g.lineTo(W * 0.8, H * 0.26); g.lineTo(W * 0.76, 0); g.fill();
        g.strokeStyle = shade(base, 0.18); g.lineWidth = 2;
        g.beginPath(); g.moveTo(W * 0.3, 0); g.lineTo(W * 0.5, H * 0.62); g.lineTo(W * 0.7, 0); g.stroke();
        // pocket + square
        g.fillStyle = shade(base, 0.1); g.fillRect(W * 0.12, H * 0.36, W * 0.16, 4);
        g.fillStyle = '#FFFFFF'; g.fillRect(W * 0.15, H * 0.31, W * 0.1, H * 0.05);
        stitches(g, [[W * 0.08, H * 0.6], [W * 0.3, H * 0.6], [W * 0.3, H * 0.78], [W * 0.08, H * 0.78], [W * 0.08, H * 0.6]], 'rgba(255,255,255,0.22)');
        stitches(g, [[W * 0.7, H * 0.6], [W * 0.92, H * 0.6], [W * 0.92, H * 0.78], [W * 0.7, H * 0.78], [W * 0.7, H * 0.6]], 'rgba(255,255,255,0.22)');
        g.fillStyle = '#C9A227'; for (const y of [0.7, 0.84]) { g.beginPath(); g.arc(W * 0.5, H * y, 6, 0, 7); g.fill(); }
      }
    } else if (st === 'coat') { // lab coat / long coat
      const inner = o.shirt || '#D8327E';
      if (face === 'front') {
        g.fillStyle = inner; g.fillRect(W * 0.36, 0, W * 0.28, H);
        g.fillStyle = shade(base, -0.06); g.beginPath(); g.moveTo(W * 0.36, 0); g.lineTo(W * 0.36, H * 0.4); g.lineTo(W * 0.26, H * 0.25); g.lineTo(W * 0.26, 0); g.fill();
        g.beginPath(); g.moveTo(W * 0.64, 0); g.lineTo(W * 0.64, H * 0.4); g.lineTo(W * 0.74, H * 0.25); g.lineTo(W * 0.74, 0); g.fill();
        stitches(g, [[W * 0.1, H * 0.7], [W * 0.3, H * 0.7], [W * 0.3, H * 0.9], [W * 0.1, H * 0.9], [W * 0.1, H * 0.7]], 'rgba(0,0,0,0.25)');
        stitches(g, [[W * 0.7, H * 0.7], [W * 0.9, H * 0.7], [W * 0.9, H * 0.9], [W * 0.7, H * 0.9], [W * 0.7, H * 0.7]], 'rgba(0,0,0,0.25)');
      }
    } else if (st === 'uniform') {
      if (face === 'front') {
        g.fillStyle = shade(base, -0.12); g.beginPath(); g.moveTo(W * 0.3, 0); g.lineTo(W * 0.5, H * 0.18); g.lineTo(W * 0.7, 0); g.fill();
        g.fillStyle = acc; g.beginPath(); g.moveTo(W * 0.68, H * 0.24); g.lineTo(W * 0.84, H * 0.24); g.lineTo(W * 0.84, H * 0.36); g.lineTo(W * 0.76, H * 0.42); g.lineTo(W * 0.68, H * 0.36); g.fill();
        stitches(g, [[W * 0.5, H * 0.18], [W * 0.5, H]], 'rgba(0,0,0,0.3)');
        g.fillStyle = '#E8E8E8'; for (const y of [0.32, 0.5, 0.68, 0.86]) { g.beginPath(); g.arc(W * 0.5 + 8, H * y, 4.5, 0, 7); g.fill(); }
      }
      if (o.stripes) { g.fillStyle = o.stripes; g.fillRect(0, H * 0.62, W, H * 0.06); g.fillStyle = '#DDE3E6'; g.fillRect(0, H * 0.635, W, H * 0.03); }
      g.fillStyle = shade(base, -0.25); g.fillRect(0, H * 0.88, W, H * 0.12);
    } else if (st === 'sweater') {
      g.fillStyle = acc; for (let y = 0.3; y < 0.5; y += 0.1) g.fillRect(0, H * y, W, H * 0.04);
      ribbing(g, 0, H * 0.88, W, H * 0.12, shade(base, -0.1));
    } else if (st === 'dress') {
      g.fillStyle = shade(base, 0.08); g.fillRect(0, H * 0.48, W, H * 0.05);
      if (face === 'front') { g.fillStyle = shade(base, -0.12); g.beginPath(); g.ellipse(W * 0.5, 0, W * 0.22, H * 0.14, 0, 0, Math.PI); g.fill(); }
    }
  });
}

export function armTex(o, face, skin) {
  const key = `arm:${JSON.stringify(o)}:${face}:${skin}`;
  return canvasTex(key, 128, 256, (g, W, H) => {
    const st = o.style || 'hoodie', base = o.color || '#1FA7C0', acc = o.accent || '#E8B92A';
    const handH = 0.16;
    if (st === 'tshirt') { g.fillStyle = skin; g.fillRect(0, 0, W, H); g.fillStyle = base; g.fillRect(0, 0, W, H * 0.34); g.fillStyle = shade(base, -0.12); g.fillRect(0, H * 0.31, W, H * 0.03); return; }
    if (st === 'tank') { g.fillStyle = skin; g.fillRect(0, 0, W, H); return; }
    g.fillStyle = base; g.fillRect(0, 0, W, H);
    const grd = g.createLinearGradient(0, 0, 0, H); grd.addColorStop(0, 'rgba(255,255,255,0.05)'); grd.addColorStop(1, 'rgba(0,0,0,0.08)');
    g.fillStyle = grd; g.fillRect(0, 0, W, H);
    if (st === 'hoodie' || st === 'sweater') ribbing(g, 0, H * (1 - handH - 0.15), W, H * 0.15, st === 'hoodie' ? acc : shade(base, -0.1));
    if (st === 'suit' || st === 'tuxedo') { g.fillStyle = o.shirt || '#F4F4F2'; g.fillRect(0, H * (1 - handH - 0.05), W, H * 0.05); }
    if (st === 'coat' || st === 'uniform') { g.fillStyle = shade(base, -0.1); g.fillRect(0, H * (1 - handH - 0.06), W, H * 0.06); }
    if (st === 'uniform' && o.stripes) { g.fillStyle = o.stripes; g.fillRect(0, H * 0.55, W, H * 0.06); }
    stitches(g, [[W * 0.5, 0], [W * 0.5, H * 0.66]], 'rgba(255,255,255,0.18)');
    g.fillStyle = skin; g.fillRect(0, H * (1 - handH), W, H * handH);
  });
}

export function legTex(o, face, skin) {
  const key = `leg:${JSON.stringify(o)}:${face}:${skin}`;
  return canvasTex(key, 128, 256, (g, W, H) => {
    const base = o.color || '#2F4F9A', shoe = o.shoes || '#DA2629', st = o.style || 'jeans';
    g.fillStyle = base; g.fillRect(0, 0, W, H);
    if (st === 'jeans') {
      noise(g, W, H, base, 0.05, 260, 2.5, 3);
      stitches(g, [[W * 0.82, 0], [W * 0.82, H * 0.86]], 'rgba(230,190,90,0.55)', [6, 5], 2);
      if (face === 'front') stitches(g, [[W * 0.15, H * 0.02], [W * 0.55, H * 0.2], [W * 0.9, H * 0.05]], 'rgba(230,190,90,0.55)', [6, 5], 2);
    }
    if (st === 'shorts') { g.fillStyle = skin; g.fillRect(0, H * 0.42, W, H * 0.44); }
    if (st === 'skirt') { g.fillStyle = skin; g.fillRect(0, H * 0.35, W, H * 0.51); }
    // shoe
    g.fillStyle = shoe; g.fillRect(0, H * 0.86, W, H * 0.14);
    g.fillStyle = o.sole || '#F2F2F2'; g.fillRect(0, H * 0.955, W, H * 0.045);
    g.fillStyle = 'rgba(0,0,0,0.12)'; g.fillRect(0, H * 0.86, W, 3);
  });
}

export function hairTex(color) {
  return canvasTex(`hair:${color}`, 128, 128, (g, W, H) => noise(g, W, H, color, 0.12, 380, 4, hashStr(color)), { repeat: [1, 1] });
}

// ---------- environment ----------
export function woodFloorTex(color = '#9A5236', plank = 6) {
  return canvasTex(`wood:${color}:${plank}`, 512, 512, (g, W, H) => {
    const R = rng(11); const ph = H / plank;
    for (let i = 0; i < plank; i++) {
      const off = R() * W;
      for (let k = -1; k < 2; k++) {
        const c = shade(color, (R() - 0.5) * 0.12);
        g.fillStyle = c; g.fillRect(off + k * W * 0.7, i * ph, W * 0.7, ph);
        g.strokeStyle = 'rgba(0,0,0,0.25)'; g.lineWidth = 2; g.strokeRect(off + k * W * 0.7, i * ph, W * 0.7, ph);
        g.strokeStyle = 'rgba(0,0,0,0.07)'; g.lineWidth = 1;
        for (let j = 0; j < 4; j++) { const y = i * ph + ph * (0.2 + 0.6 * R()); g.beginPath(); g.moveTo(off + k * W * 0.7, y); g.bezierCurveTo(off + k * W * 0.7 + W * 0.2, y + 3, off + k * W * 0.7 + W * 0.5, y - 3, off + k * W * 0.7 + W * 0.7, y); g.stroke(); }
      }
    }
  }, { repeat: [1, 1] });
}
export function tileTex(color = '#DCDDE2', line = '#B8BAC2', n = 8) {
  return canvasTex(`tile:${color}:${line}:${n}`, 256, 256, (g, W, H) => {
    g.fillStyle = color; g.fillRect(0, 0, W, H); const R = rng(5);
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { g.fillStyle = shade(color, (R() - 0.5) * 0.04); g.fillRect(i * W / n + 1, j * H / n + 1, W / n - 2, H / n - 2); }
    g.strokeStyle = line; g.lineWidth = 2; for (let i = 0; i <= n; i++) { g.beginPath(); g.moveTo(i * W / n, 0); g.lineTo(i * W / n, H); g.stroke(); g.beginPath(); g.moveTo(0, i * H / n); g.lineTo(W, i * H / n); g.stroke(); }
  }, { repeat: [1, 1] });
}
export function grassTex(color = '#4FA63A') {
  return canvasTex(`grass:${color}`, 256, 256, (g, W, H) => noise(g, W, H, color, 0.08, 900, 3, 21), { repeat: [1, 1] });
}
export function sandTex(color = '#E9D7A6') { return canvasTex(`sand:${color}`, 256, 256, (g, W, H) => noise(g, W, H, color, 0.05, 900, 2, 9), { repeat: [1, 1] }); }
export function asphaltTex(color = '#2E3646') { return canvasTex(`asph:${color}`, 256, 256, (g, W, H) => noise(g, W, H, color, 0.06, 1400, 1.6, 33), { repeat: [1, 1] }); }
export function brickTex(color = '#8E2E2A') {
  return canvasTex(`brick:${color}`, 256, 256, (g, W, H) => {
    g.fillStyle = '#C9B9A6'; g.fillRect(0, 0, W, H); const R = rng(4); const bh = 16, bw = 42;
    for (let y = 0, r = 0; y < H; y += bh, r++) for (let x = (r % 2) * -bw / 2; x < W; x += bw) { g.fillStyle = shade(color, (R() - 0.5) * 0.1); g.fillRect(x + 1.5, y + 1.5, bw - 3, bh - 3); }
  }, { repeat: [1, 1] });
}
export function wallTex(color = '#E9EEF5') {
  return canvasTex(`wall:${color}`, 256, 256, (g, W, H) => {
    g.fillStyle = color; g.fillRect(0, 0, W, H);
    const grd = g.createLinearGradient(0, H, 0, 0); grd.addColorStop(0, 'rgba(0,0,0,0.14)'); grd.addColorStop(0.18, 'rgba(0,0,0,0.0)');
    g.fillStyle = grd; g.fillRect(0, 0, W, H);
  });
}
export function stripeTex(a, b, n = 8, vertical = true) {
  return canvasTex(`stripe:${a}:${b}:${n}:${vertical}`, 256, 256, (g, W, H) => {
    for (let i = 0; i < n; i++) { g.fillStyle = i % 2 ? b : a; if (vertical) g.fillRect(i * W / n, 0, W / n + 1, H); else g.fillRect(0, i * H / n, W, H / n + 1); }
  });
}
// A building facade: wall colour + window grid + optional door/shopfront.
export function facadeTex(color, { cols = 3, rows = 4, shop = true, seed = 1, trim = '#FFFFFF', glass = '#9CC7E8' } = {}) {
  return canvasTex(`facade:${color}:${cols}:${rows}:${shop}:${seed}:${trim}`, 256, 512, (g, W, H) => {
    g.fillStyle = color; g.fillRect(0, 0, W, H);
    noise(g, W, H, color, 0.025, 120, 6, seed);
    g.fillStyle = color; g.globalAlpha = 0.6; g.fillRect(0, 0, W, H); g.globalAlpha = 1;
    const top = 0.05, bottom = shop ? 0.24 : 0.06;
    const ch = (1 - top - bottom) / rows, cw = 1 / cols;
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
      const x = (c + 0.2) * cw * W, y = (top + (r + 0.18) * ch) * H, w = cw * 0.6 * W, h = ch * 0.62 * H;
      g.fillStyle = trim; g.fillRect(x - 5, y - 5, w + 10, h + 10);
      const grd = g.createLinearGradient(x, y, x + w, y + h); grd.addColorStop(0, shade(glass, 0.15)); grd.addColorStop(1, shade(glass, -0.15));
      g.fillStyle = grd; g.fillRect(x, y, w, h);
      g.fillStyle = trim; g.fillRect(x + w / 2 - 2, y, 4, h); g.fillRect(x, y + h * 0.45, w, 4);
      g.fillStyle = 'rgba(255,255,255,0.35)'; g.beginPath(); g.moveTo(x + 4, y + h * 0.4); g.lineTo(x + w * 0.35, y + 4); g.lineTo(x + w * 0.45, y + 4); g.lineTo(x + 4, y + h * 0.55); g.fill();
    }
    g.fillStyle = trim; g.fillRect(0, 0, W, H * 0.03);
    if (shop) {
      g.fillStyle = shade(color, -0.25); g.fillRect(0, H * (1 - bottom), W, H * bottom);
      g.fillStyle = shade(glass, 0.05); g.fillRect(W * 0.08, H * (1 - bottom + 0.03), W * 0.52, H * (bottom - 0.05));
      g.fillStyle = '#5B3A29'; g.fillRect(W * 0.68, H * (1 - bottom + 0.03), W * 0.22, H * (bottom - 0.03));
      g.fillStyle = '#E8C94A'; g.beginPath(); g.arc(W * 0.86, H * (1 - bottom / 2), 4, 0, 7); g.fill();
    }
  });
}
export function windowGridTex(glass = '#7FA9D6', frame = '#E8EEF6', cols = 4, rows = 8) {
  return canvasTex(`wgrid:${glass}:${frame}:${cols}:${rows}`, 256, 512, (g, W, H) => {
    g.fillStyle = frame; g.fillRect(0, 0, W, H); const R = rng(cols * 31 + rows);
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
      g.fillStyle = shade(glass, (R() - 0.5) * 0.12);
      g.fillRect(c * W / cols + 5, r * H / rows + 6, W / cols - 10, H / rows - 12);
    }
  });
}
// grayscale facade for instanced houses (multiplied by instance colour)
export function houseTex() {
  return canvasTex('houseGray', 128, 128, (g, W, H) => {
    g.fillStyle = '#FFFFFF'; g.fillRect(0, 0, W, H);
    g.fillStyle = '#5E6E86';
    for (const [x, y] of [[0.15, 0.2], [0.6, 0.2], [0.15, 0.55], [0.6, 0.55]]) g.fillRect(W * x, H * y, W * 0.25, H * 0.2);
    g.fillStyle = '#4A3A30'; g.fillRect(W * 0.42, H * 0.7, W * 0.16, H * 0.3);
  });
}
export function towerTex() {
  return canvasTex('towerGray', 128, 256, (g, W, H) => {
    g.fillStyle = '#F3F6FA'; g.fillRect(0, 0, W, H);
    g.fillStyle = '#7C93B8';
    for (let r = 0; r < 16; r++) for (let c = 0; c < 4; c++) g.fillRect(c * W / 4 + 4, r * H / 16 + 3, W / 4 - 8, H / 16 - 6);
  });
}

// ---------- screens / signs ----------
export function signTex(text, bg = '#E23B3B', fg = '#FFFFFF', w = 512, h = 160) {
  return canvasTex(`sign:${text}:${bg}:${fg}:${w}:${h}`, w, h, (g, W, H) => {
    g.fillStyle = bg; g.fillRect(0, 0, W, H);
    g.fillStyle = fg; g.textAlign = 'center'; g.textBaseline = 'middle';
    let fs = H * 0.62; g.font = `900 ${fs}px Outfit, Arial`;
    while (g.measureText(text).width > W * 0.9 && fs > 10) { fs -= 2; g.font = `900 ${fs}px Outfit, Arial`; }
    g.fillText(text, W / 2, H / 2 + fs * 0.04);
  });
}
// Phone / app screens. spec = {kind, title, value, value_color, lines:[..], name, accent}
export function screenTex(spec = {}) {
  const key = 'screen:' + JSON.stringify(spec);
  return canvasTex(key, 512, 1024, (g, W, H) => {
    const kind = spec.kind || 'balance', accent = spec.accent || '#1E6FD9';
    g.fillStyle = '#F4F5F7'; g.fillRect(0, 0, W, H);
    g.fillStyle = accent; g.fillRect(0, 0, W, H * 0.09);
    g.textAlign = 'center'; g.textBaseline = 'middle';
    if (kind === 'balance') {
      g.fillStyle = '#4A4F59'; g.font = `600 ${H * 0.045}px Inter, Arial`; g.fillText(spec.title || 'BALANCE', W / 2, H * 0.24);
      g.fillStyle = spec.value_color || '#D62F2F'; let fs = H * 0.1; g.font = `800 ${fs}px Inter, Arial`;
      while (g.measureText(spec.value || '$0.00').width > W * 0.9) { fs -= 4; g.font = `800 ${fs}px Inter, Arial`; }
      g.fillText(spec.value || '$0.00', W / 2, H * 0.37);
      g.fillStyle = '#D3D6DC'; g.fillRect(W * 0.1, H * 0.52, W * 0.8, H * 0.045); g.fillRect(W * 0.1, H * 0.6, W * 0.8, H * 0.045);
      g.fillRect(W * 0.1, H * 0.68, W * 0.55, H * 0.045);
    } else if (kind === 'call') {
      g.fillStyle = '#20232A'; g.fillRect(0, 0, W, H);
      g.fillStyle = '#FFFFFF'; g.font = `500 ${H * 0.035}px Inter, Arial`; g.fillText(spec.title || 'Incoming call', W / 2, H * 0.18);
      g.font = `800 ${H * 0.06}px Inter, Arial`; g.fillText(spec.name || 'Unknown', W / 2, H * 0.26);
      g.fillStyle = '#8B93A1'; g.beginPath(); g.arc(W / 2, H * 0.45, W * 0.17, 0, 7); g.fill();
      g.fillStyle = '#E0434B'; g.beginPath(); g.arc(W * 0.28, H * 0.82, W * 0.1, 0, 7); g.fill();
      g.fillStyle = '#2DBE60'; g.beginPath(); g.arc(W * 0.72, H * 0.82, W * 0.1, 0, 7); g.fill();
    } else if (kind === 'message') {
      g.fillStyle = '#1F2430'; g.font = `700 ${H * 0.038}px Inter, Arial`; g.fillText(spec.name || 'Message', W / 2, H * 0.045);
      let y = H * 0.16;
      for (const line of (spec.lines || [spec.value || 'Hey!'])) {
        g.font = `500 ${H * 0.034}px Inter, Arial`; const tw = Math.min(W * 0.78, g.measureText(line).width + 40);
        g.fillStyle = '#E4E7EC'; roundRect(g, W * 0.06, y - H * 0.035, tw, H * 0.07, 24); g.fill();
        g.fillStyle = '#1F2430'; g.textAlign = 'left'; g.fillText(line, W * 0.06 + 20, y); g.textAlign = 'center'; y += H * 0.1;
      }
    } else { // generic big text card
      g.fillStyle = '#1F2430'; g.font = `700 ${H * 0.045}px Inter, Arial`; g.fillText(spec.title || '', W / 2, H * 0.25);
      g.fillStyle = spec.value_color || accent; let fs = H * 0.09; g.font = `800 ${fs}px Inter, Arial`;
      while (g.measureText(spec.value || '').width > W * 0.9 && fs > 10) { fs -= 4; g.font = `800 ${fs}px Inter, Arial`; }
      g.fillText(spec.value || '', W / 2, H * 0.4);
    }
  });
}
function roundRect(g, x, y, w, h, r) { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); }

export function skyTex(top, mid, horizon, { stars = false } = {}) {
  return canvasTex(`sky:${top}:${mid}:${horizon}:${stars}`, 16, 512, (g, W, H) => {
    const grd = g.createLinearGradient(0, 0, 0, H);
    grd.addColorStop(0, top); grd.addColorStop(0.42, mid); grd.addColorStop(0.5, horizon); grd.addColorStop(1, shade(horizon, -0.1));
    g.fillStyle = grd; g.fillRect(0, 0, W, H);
  });
}
export function starTex() {
  return canvasTex('stars', 1024, 512, (g, W, H) => {
    g.fillStyle = '#000'; g.fillRect(0, 0, W, H); const R = rng(99);
    for (let i = 0; i < 700; i++) { g.fillStyle = `rgba(255,255,255,${0.3 + R() * 0.7})`; const s = R() < 0.9 ? 1 : 2; g.fillRect(R() * W, R() * H * 0.55, s, s); }
  });
}
export function waterTex(color = '#0A86CC') {
  return canvasTex(`water:${color}`, 256, 256, (g, W, H) => {
    g.fillStyle = color; g.fillRect(0, 0, W, H);
    // voronoi-ish caustic network
    const R = rng(77); const pts = []; for (let i = 0; i < 24; i++) pts.push([R() * W, R() * H]);
    const img = g.getImageData(0, 0, W, H); const d = img.data; const base = new THREE.Color(color);
    for (let y = 0; y < H; y += 1) for (let x = 0; x < W; x += 1) {
      let a = 1e9, b = 1e9;
      for (const p of pts) for (const ox of [-W, 0, W]) for (const oy of [-H, 0, H]) {
        const dd = (x - p[0] - ox) ** 2 + (y - p[1] - oy) ** 2; if (dd < a) { b = a; a = dd; } else if (dd < b) b = dd;
      }
      const e = Math.sqrt(b) - Math.sqrt(a); const v = Math.max(0, 1 - e / 4) ** 2 * 0.55;
      const i = (y * W + x) * 4; d[i] = Math.min(255, base.r * 255 + v * 160); d[i + 1] = Math.min(255, base.g * 255 + v * 190); d[i + 2] = Math.min(255, base.b * 255 + v * 200);
    }
    g.putImageData(img, 0, 0);
  }, { repeat: [1, 1] });
}
export function oceanTex(color = '#1C6FB5') { return canvasTex(`ocean:${color}`, 256, 256, (g, W, H) => { noise(g, W, H, color, 0.07, 700, 4, 55); g.strokeStyle = 'rgba(255,255,255,0.25)'; g.lineWidth = 2; const R = rng(8); for (let i = 0; i < 40; i++) { const x = R() * W, y = R() * H; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + 8, y - 3, x + 16, y); g.stroke(); } }, { repeat: [1, 1] }); }
export function roadGridTex(grass = '#4FA63A', road = '#3A4256', block = 8) {
  // one tile = one city block with road on two edges
  return canvasTex(`roadgrid:${grass}:${road}`, 256, 256, (g, W, H) => {
    g.fillStyle = grass; g.fillRect(0, 0, W, H);
    noise(g, W, H, grass, 0.05, 200, 4, 2);
    const rw = W * 0.16;
    g.fillStyle = '#C9CDD6'; g.fillRect(0, 0, W, rw + 10); g.fillRect(0, 0, rw + 10, H);
    g.fillStyle = road; g.fillRect(0, 0, W, rw); g.fillRect(0, 0, rw, H);
    g.strokeStyle = '#F2D04A'; g.lineWidth = 2; g.setLineDash([10, 10]);
    g.beginPath(); g.moveTo(rw, rw / 2); g.lineTo(W, rw / 2); g.stroke(); g.beginPath(); g.moveTo(rw / 2, rw); g.lineTo(rw / 2, H); g.stroke();
  }, { repeat: [1, 1] });
}
