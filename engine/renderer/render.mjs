// Headless renderer driver: serves the web renderer, steps frames in Chromium (software WebGL),
// and pipes JPEG frames into ffmpeg. Usage:
//   node render.mjs --project <dir> [--out video.mp4] [--workers 1] [--from 0 --to N] [--stills 0,45,90]
import http from 'http'; import fs from 'fs'; import path from 'path'; import { spawn } from 'child_process';
import { createRequire } from 'module'; import { fileURLToPath } from 'url';
const require = createRequire(import.meta.url); const { chromium } = require('playwright');
const HERE = path.dirname(fileURLToPath(import.meta.url));
const args = Object.fromEntries(process.argv.slice(2).reduce((a, v, i, arr) => (v.startsWith('--') ? a.concat([[v.slice(2), arr[i + 1] && !arr[i + 1].startsWith('--') ? arr[i + 1] : true]]) : a), []));
const project = path.resolve(args.project);
const timeline = JSON.parse(fs.readFileSync(path.join(project, 'timeline.json'), 'utf8'));
const total = Math.ceil(timeline.duration * timeline.fps);
const THREE_DIR = path.join(HERE, 'node_modules', 'three');
const MIME = { '.js': 'text/javascript', '.html': 'text/html', '.json': 'application/json', '.ttf': 'font/ttf', '.css': 'text/css' };

function serve() {
  return new Promise(res => {
    const srv = http.createServer((q, s) => {
      const u = decodeURIComponent(q.url.split('?')[0]);
      let f = u.startsWith('/three/') ? path.join(THREE_DIR, u.slice(7)) : u.startsWith('/project/') ? path.join(project, u.slice(9)) : path.join(HERE, 'web', u === '/' ? 'index.html' : u);
      if (!f.startsWith(THREE_DIR) && !f.startsWith(project) && !f.startsWith(path.join(HERE, 'web'))) { s.writeHead(403); return s.end(); }
      fs.readFile(f, (e, d) => { if (e) { s.writeHead(404); return s.end(); } s.writeHead(200, { 'Content-Type': MIME[path.extname(f)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); s.end(d); });
    }).listen(0, '127.0.0.1', () => res(srv));
  });
}
async function openPage(browser, port) {
  const page = await browser.newPage({ viewport: { width: 540, height: 960 } });
  page.on('pageerror', e => console.error('[page error]', e.message));
  page.on('console', m => { if (m.type() === 'error' || m.type() === 'warning') { const t = m.text(); if (!t.includes('GPU stall') && !t.includes('GL Driver')) console.error('[page]', t); } });
  await page.goto(`http://127.0.0.1:${port}/index.html`);
  await page.waitForFunction('window.READY === true', null, { timeout: 180000 });
  return page;
}
const browserArgs = ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--disable-gpu-sandbox'];

async function renderRange(port, from, to, outFile, label) {
  const browser = await chromium.launch({ args: browserArgs });
  const page = await openPage(browser, port);
  const v = timeline.video || {};
  const ff = spawn('ffmpeg', ['-y', '-v', 'error', '-f', 'image2pipe', '-framerate', String(timeline.fps), '-c:v', 'mjpeg', '-i', '-',
    '-c:v', 'libx264', '-preset', v.preset || 'medium', '-crf', String(v.crf ?? 18), '-pix_fmt', 'yuv420p', '-profile:v', 'high',
    '-color_primaries', 'bt709', '-color_trc', 'bt709', '-colorspace', 'bt709', '-r', String(timeline.fps), outFile], { stdio: ['pipe', 'inherit', 'inherit'] });
  const t0 = Date.now();
  for (let i = from; i < to; i++) {
    const url = await page.evaluate(`renderFrame(${i})`);
    const buf = Buffer.from(url.slice(url.indexOf(',') + 1), 'base64');
    if (!ff.stdin.write(buf)) await new Promise(r => ff.stdin.once('drain', r));
    if ((i - from) % 30 === 0) { const el = (Date.now() - t0) / 1000, done = i - from + 1; process.stdout.write(`[${label}] frame ${i}/${to}  ${(el / done).toFixed(2)} s/frame  eta ${((to - i) * el / done / 60).toFixed(1)} min\n`); }
  }
  ff.stdin.end(); await new Promise(r => ff.on('close', r)); await browser.close();
}

const srv = await serve(); const port = srv.address().port;
if (args.stills) {
  const browser = await chromium.launch({ args: browserArgs }); const page = await openPage(browser, port);
  const dir = path.join(project, 'stills'); fs.mkdirSync(dir, { recursive: true });
  for (const f of String(args.stills).split(',').map(Number)) { const url = await page.evaluate(`renderFrame(${f})`); fs.writeFileSync(path.join(dir, `frame_${String(f).padStart(5, '0')}.jpg`), Buffer.from(url.split(',')[1], 'base64')); console.log('still', f); }
  await browser.close(); srv.close(); process.exit(0);
}
const from = Number(args.from || 0), to = Math.min(total, Number(args.to || total));
const workers = Math.max(1, Number(args.workers || 1));
const outFile = path.resolve(args.out || path.join(project, 'video_silent.mp4'));
if (workers === 1) await renderRange(port, from, to, outFile, 'w0');
else {
  const per = Math.ceil((to - from) / workers); const parts = [];
  await Promise.all(Array.from({ length: workers }, (_, k) => { const a = from + k * per, b = Math.min(to, a + per); const f = outFile.replace(/\.mp4$/, `.part${k}.mp4`); parts.push(f); return renderRange(port, a, b, f, 'w' + k); }));
  const list = outFile + '.txt'; fs.writeFileSync(list, parts.map(p => `file '${p}'`).join('\n'));
  await new Promise(r => spawn('ffmpeg', ['-y', '-v', 'error', '-f', 'concat', '-safe', '0', '-i', list, '-c', 'copy', outFile], { stdio: 'inherit' }).on('close', r));
  for (const p of parts) fs.unlinkSync(p); fs.unlinkSync(list);
}
srv.close(); console.log('wrote', outFile);
