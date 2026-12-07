// Face decals: 2D vector expressions painted onto the front of the cube head.
// Proportions are tuned to the reference close-ups: eyes ~12% of head width at ~52% height.
import { canvasTex } from './textures.js';

export const EXPRESSIONS = ['neutral', 'happy', 'excited', 'starry', 'worried', 'shocked', 'smug', 'sad', 'angry',
  'determined', 'sleepy', 'thinking', 'disappointed', 'laughing', 'scared', 'crying', 'love', 'confused', 'blink', 'evil'];

const INK = '#141414';

function eyeOval(g, x, y, w, h, { glint = true, glint2 = true, color = INK } = {}) {
  g.fillStyle = color; g.beginPath(); g.ellipse(x, y, w, h, 0, 0, Math.PI * 2); g.fill();
  if (glint) { g.fillStyle = '#FFFFFF'; g.beginPath(); g.ellipse(x + w * 0.32, y - h * 0.38, w * 0.36, w * 0.36, 0, 0, Math.PI * 2); g.fill(); }
  if (glint2) { g.fillStyle = '#FFFFFF'; g.beginPath(); g.arc(x - w * 0.3, y + h * 0.42, w * 0.16, 0, Math.PI * 2); g.fill(); }
}
function ringEye(g, x, y, r, pupil = 0.42, dx = 0, dy = 0) {
  g.fillStyle = '#FFFFFF'; g.strokeStyle = INK; g.lineWidth = r * 0.22;
  g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill(); g.stroke();
  g.fillStyle = INK; g.beginPath(); g.arc(x + dx * r, y + dy * r, r * pupil, 0, Math.PI * 2); g.fill();
  g.fillStyle = '#FFFFFF'; g.beginPath(); g.arc(x + dx * r + r * 0.14, y + dy * r - r * 0.16, r * 0.13, 0, Math.PI * 2); g.fill();
}
function line(g, pts, w = 9, color = INK) {
  g.strokeStyle = color; g.lineWidth = w; g.lineCap = 'round'; g.lineJoin = 'round';
  g.beginPath(); g.moveTo(pts[0][0], pts[0][1]);
  for (const p of pts.slice(1)) g.lineTo(p[0], p[1]); g.stroke();
}
function curve(g, x0, y0, cx, cy, x1, y1, w = 9, color = INK) {
  g.strokeStyle = color; g.lineWidth = w; g.lineCap = 'round';
  g.beginPath(); g.moveTo(x0, y0); g.quadraticCurveTo(cx, cy, x1, y1); g.stroke();
}
function blush(g, W, H, a = 0.5) {
  g.fillStyle = `rgba(255,120,140,${a})`;
  for (const x of [0.25, 0.75]) { g.beginPath(); g.ellipse(W * x, H * 0.66, W * 0.075, H * 0.035, 0, 0, Math.PI * 2); g.fill(); }
  g.strokeStyle = `rgba(255,255,255,${a})`; g.lineWidth = 3;
  for (const x of [0.25, 0.75]) for (const o of [-0.03, 0, 0.03]) { g.beginPath(); g.moveTo(W * (x + o) - 3, H * 0.645); g.lineTo(W * (x + o) + 3, H * 0.675); g.stroke(); }
}
function sweat(g, W, H) {
  const x = W * 0.86, y = H * 0.3;
  g.fillStyle = '#7CC8F2'; g.beginPath(); g.moveTo(x, y - H * 0.06); g.quadraticCurveTo(x + W * 0.05, y + H * 0.02, x, y + H * 0.035); g.quadraticCurveTo(x - W * 0.05, y + H * 0.02, x, y - H * 0.06); g.fill();
  g.fillStyle = 'rgba(255,255,255,0.8)'; g.beginPath(); g.arc(x - W * 0.012, y + H * 0.005, W * 0.01, 0, 7); g.fill();
}
function openMouth(g, cx, cy, w, h, { tongue = true, teeth = false } = {}) {
  g.fillStyle = '#3B1418'; g.beginPath();
  g.moveTo(cx - w, cy); g.quadraticCurveTo(cx, cy + h * 2.1, cx + w, cy); g.closePath(); g.fill();
  if (teeth) { g.fillStyle = '#FFFFFF'; g.fillRect(cx - w * 0.7, cy, w * 1.4, h * 0.28); }
  if (tongue) { g.save(); g.beginPath(); g.moveTo(cx - w, cy); g.quadraticCurveTo(cx, cy + h * 2.1, cx + w, cy); g.closePath(); g.clip();
    g.fillStyle = '#F06A84'; g.beginPath(); g.ellipse(cx, cy + h * 1.15, w * 0.55, h * 0.5, 0, 0, Math.PI * 2); g.fill(); g.restore(); }
}
function star(g, x, y, r, color = '#FFFFFF') {
  g.fillStyle = color; g.beginPath();
  for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4 - Math.PI / 2, rr = i % 2 ? r * 0.38 : r; g.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr); }
  g.closePath(); g.fill();
}

export function drawFace(g, W, H, expr, skin) {
  g.fillStyle = skin; g.fillRect(0, 0, W, H);
  const ex = [W * 0.33, W * 0.67], ey = H * 0.52, ew = W * 0.052, eh = H * 0.078;
  const brow = (dl, dr, y = H * 0.37, w = W * 0.1, th = 8) => { // dl/dr: inner-end vertical offset
    line(g, [[ex[0] - w / 2, y], [ex[0] + w / 2, y + dl]], th); line(g, [[ex[1] - w / 2, y + dr], [ex[1] + w / 2, y]], th);
  };
  switch (expr) {
    case 'happy':
      for (const x of ex) curve(g, x - W * 0.06, ey + H * 0.015, x, ey - H * 0.06, x + W * 0.06, ey + H * 0.015, 10);
      openMouth(g, W * 0.5, H * 0.68, W * 0.085, H * 0.05); blush(g, W, H, 0.55); break;
    case 'laughing':
      line(g, [[ex[0] - W * 0.06, ey - H * 0.04], [ex[0] + W * 0.05, ey], [ex[0] - W * 0.06, ey + H * 0.04]], 10);
      line(g, [[ex[1] + W * 0.06, ey - H * 0.04], [ex[1] - W * 0.05, ey], [ex[1] + W * 0.06, ey + H * 0.04]], 10);
      openMouth(g, W * 0.5, H * 0.66, W * 0.12, H * 0.07, { teeth: true }); blush(g, W, H, 0.6); break;
    case 'excited':
      for (const x of ex) eyeOval(g, x, ey, ew * 1.15, eh * 1.15);
      brow(-6, -6, H * 0.34); openMouth(g, W * 0.5, H * 0.68, W * 0.08, H * 0.055); blush(g, W, H, 0.4); break;
    case 'starry':
      for (const x of ex) {
        const gr = g.createLinearGradient(0, ey - eh * 1.3, 0, ey + eh * 1.3); gr.addColorStop(0, '#0E2A6B'); gr.addColorStop(1, '#2E8BFF');
        g.fillStyle = gr; g.beginPath(); g.ellipse(x, ey, ew * 1.35, eh * 1.3, 0, 0, Math.PI * 2); g.fill();
        g.strokeStyle = INK; g.lineWidth = 5; g.stroke();
        star(g, x + ew * 0.35, ey - eh * 0.4, ew * 0.75); g.fillStyle = '#FFFFFF'; g.beginPath(); g.arc(x - ew * 0.45, ey + eh * 0.5, ew * 0.22, 0, 7); g.fill();
      }
      openMouth(g, W * 0.5, H * 0.69, W * 0.075, H * 0.05); blush(g, W, H, 0.6); break;
    case 'worried':
      for (const x of ex) ringEye(g, x, ey + H * 0.01, W * 0.065, 0.4);
      brow(-10, -10, H * 0.37); line(g, [[W * 0.42, H * 0.72], [W * 0.45, H * 0.7], [W * 0.48, H * 0.72], [W * 0.52, H * 0.7], [W * 0.55, H * 0.72], [W * 0.58, H * 0.7]], 6);
      sweat(g, W, H); break;
    case 'scared':
      for (const x of ex) ringEye(g, x, ey, W * 0.072, 0.3);
      brow(-14, -14, H * 0.34); line(g, [[W * 0.4, H * 0.73], [W * 0.44, H * 0.7], [W * 0.48, H * 0.73], [W * 0.52, H * 0.7], [W * 0.56, H * 0.73], [W * 0.6, H * 0.7]], 6);
      sweat(g, W, H); g.save(); g.translate(-W * 0.72, 0); sweat(g, W, H); g.restore(); break;
    case 'shocked':
      for (const x of ex) ringEye(g, x, ey, W * 0.07, 0.36);
      brow(0, 0, H * 0.33); g.fillStyle = '#3B1418'; g.beginPath(); g.ellipse(W * 0.5, H * 0.72, W * 0.045, H * 0.055, 0, 0, Math.PI * 2); g.fill();
      g.fillStyle = '#F06A84'; g.beginPath(); g.ellipse(W * 0.5, H * 0.745, W * 0.028, H * 0.022, 0, 0, Math.PI * 2); g.fill(); break;
    case 'smug':
      for (const x of ex) { eyeOval(g, x, ey + H * 0.01, ew, eh * 0.8, { glint2: false }); g.fillStyle = skin; g.fillRect(x - ew * 1.3, ey - eh * 1.2, ew * 2.6, eh * 0.95); line(g, [[x - ew * 1.2, ey - eh * 0.25], [x + ew * 1.2, ey - eh * 0.25]], 7); }
      line(g, [[ex[0] - W * 0.06, H * 0.38], [ex[0] + W * 0.05, H * 0.4]], 8); line(g, [[ex[1] - W * 0.05, H * 0.36], [ex[1] + W * 0.06, H * 0.33]], 8);
      curve(g, W * 0.44, H * 0.71, W * 0.52, H * 0.73, W * 0.58, H * 0.68, 7); break;
    case 'evil':
      for (const x of ex) eyeOval(g, x, ey + H * 0.01, ew, eh * 0.9, { glint2: false });
      brow(12, 12, H * 0.38); curve(g, W * 0.4, H * 0.68, W * 0.5, H * 0.76, W * 0.6, H * 0.68, 7); break;
    case 'sad':
      for (const x of ex) eyeOval(g, x, ey + H * 0.02, ew, eh * 0.9);
      brow(-12, -12, H * 0.39); curve(g, W * 0.43, H * 0.74, W * 0.5, H * 0.69, W * 0.57, H * 0.74, 7); break;
    case 'crying':
      for (const x of ex) { curve(g, x - W * 0.06, ey, x, ey + H * 0.04, x + W * 0.06, ey, 9); g.fillStyle = '#7CC8F2'; g.fillRect(x - W * 0.02, ey + H * 0.03, W * 0.04, H * 0.3); }
      brow(-12, -12, H * 0.4); openMouth(g, W * 0.5, H * 0.72, W * 0.07, -H * 0.025, { tongue: false }); break;
    case 'angry':
      for (const x of ex) eyeOval(g, x, ey + H * 0.01, ew, eh * 0.85);
      brow(14, 14, H * 0.38, W * 0.12, 10); line(g, [[W * 0.43, H * 0.73], [W * 0.47, H * 0.71], [W * 0.53, H * 0.73], [W * 0.57, H * 0.71]], 7); break;
    case 'determined':
      for (const x of ex) eyeOval(g, x, ey, ew, eh * 0.9);
      brow(9, 9, H * 0.38, W * 0.11, 9); line(g, [[W * 0.45, H * 0.71], [W * 0.56, H * 0.7]], 7); break;
    case 'disappointed':
      for (const x of ex) { eyeOval(g, x, ey + H * 0.015, ew, eh * 0.75, { glint2: false }); g.fillStyle = skin; g.fillRect(x - ew * 1.3, ey - eh * 1.2, ew * 2.6, eh * 0.9); line(g, [[x - ew * 1.25, ey - eh * 0.3], [x + ew * 1.25, ey - eh * 0.3]], 7); }
      brow(-4, -4, H * 0.39); line(g, [[W * 0.45, H * 0.72], [W * 0.55, H * 0.72]], 7); break;
    case 'sleepy': case 'blink':
      for (const x of ex) curve(g, x - W * 0.055, ey, x, ey + H * 0.025, x + W * 0.055, ey, 8);
      if (expr === 'sleepy') line(g, [[W * 0.47, H * 0.71], [W * 0.53, H * 0.71]], 6); else curve(g, W * 0.45, H * 0.7, W * 0.5, H * 0.73, W * 0.55, H * 0.7, 7);
      break;
    case 'thinking':
      for (const x of ex) eyeOval(g, x + W * 0.02, ey - H * 0.02, ew * 0.9, eh * 0.9);
      line(g, [[ex[0] - W * 0.05, H * 0.37], [ex[0] + W * 0.05, H * 0.37]], 8); line(g, [[ex[1] - W * 0.05, H * 0.34], [ex[1] + W * 0.05, H * 0.31]], 8);
      line(g, [[W * 0.47, H * 0.72], [W * 0.56, H * 0.7]], 7); break;
    case 'confused':
      eyeOval(g, ex[0], ey, ew, eh); eyeOval(g, ex[1], ey, ew * 0.8, eh * 0.8);
      line(g, [[ex[0] - W * 0.05, H * 0.38], [ex[0] + W * 0.05, H * 0.36]], 8); line(g, [[ex[1] - W * 0.05, H * 0.31], [ex[1] + W * 0.05, H * 0.35]], 8);
      line(g, [[W * 0.43, H * 0.72], [W * 0.47, H * 0.7], [W * 0.52, H * 0.72], [W * 0.57, H * 0.7]], 6); break;
    case 'love':
      for (const x of ex) { g.fillStyle = '#E8344A'; g.beginPath(); const s = W * 0.06; g.moveTo(x, ey + s * 0.9); g.bezierCurveTo(x - s * 1.6, ey - s * 0.2, x - s * 0.6, ey - s * 1.3, x, ey - s * 0.4); g.bezierCurveTo(x + s * 0.6, ey - s * 1.3, x + s * 1.6, ey - s * 0.2, x, ey + s * 0.9); g.fill(); }
      openMouth(g, W * 0.5, H * 0.69, W * 0.07, H * 0.045); blush(g, W, H, 0.6); break;
    default: // neutral
      for (const x of ex) eyeOval(g, x, ey, ew, eh);
      brow(0, 0, H * 0.375, W * 0.085, 7); curve(g, W * 0.45, H * 0.7, W * 0.5, H * 0.73, W * 0.55, H * 0.7, 7);
  }
}

export function faceTexture(expr, skin) {
  return canvasTex(`face:${expr}:${skin}`, 512, 512, (g, W, H) => drawFace(g, W, H, expr, skin), { aniso: 8 });
}
export function hasOpenEyes(expr) { return !['happy', 'laughing', 'sleepy', 'blink', 'crying', 'love'].includes(expr); }
