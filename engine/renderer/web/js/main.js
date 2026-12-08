// Frame-accurate renderer driven by timeline.json. Exposes window.renderFrame(i) -> JPEG data URL.
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { BokehPass } from 'three/addons/postprocessing/BokehPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { World, Weather } from './world.js';
import { Avatar } from './characters.js';
import { buildProp, sparkleGroup } from './props.js';
import { planCamera, subjectFocus } from './camera.js';
import { Captions } from './captions.js';
import { canvasTex } from './textures.js';

const qs = new URLSearchParams(location.search);
const TL = await (await fetch(qs.get('timeline') || '/project/timeline.json')).json();
const STYLE = TL.style; const Q = STYLE.render_quality[TL.quality || 'standard'];
const W = TL.width, H = TL.height, FPS = TL.fps;
const RW = Math.round(W * Q.scale / 2) * 2, RH = Math.round(H * Q.scale / 2) * 2;

await document.fonts.load(`${STYLE.captions.font_weight} 92px Outfit`); await document.fonts.load('800 40px Inter');

const renderer = new THREE.WebGLRenderer({ antialias: false, preserveDrawingBuffer: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(1); renderer.setSize(RW, RH);
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.outputColorSpace = THREE.SRGBColorSpace;
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(40, RW / RH, 0.1, 3000);
const world = new World(scene, renderer, Q);

const rt = new THREE.WebGLRenderTarget(RW, RH, { type: THREE.HalfFloatType, samples: Q.msaa ? 4 : 0 });
const composer = new EffectComposer(renderer, rt); composer.setPixelRatio(1); composer.setSize(RW, RH);
composer.addPass(new RenderPass(scene, camera));
const bokeh = new BokehPass(scene, camera, { focus: 10, aperture: 0.0003, maxblur: 0.008 }); composer.addPass(bokeh);
const PP = STYLE.post || {}; const bloom = new UnrealBloomPass(new THREE.Vector2(RW / 2, RH / 2), PP.bloom_strength ?? 0.16, PP.bloom_radius ?? 0.45, PP.bloom_threshold ?? 0.9); composer.addPass(bloom);
composer.addPass(new OutputPass());
bloom.enabled = Q.bloom;

const out = document.createElement('canvas'); out.width = W; out.height = H; document.body.appendChild(out);
const octx = out.getContext('2d'); octx.imageSmoothingQuality = 'high';
const captions = new Captions(STYLE.captions, FPS, W, H, TL.captions);
const G0 = STYLE.grade || {}; const GRADE = `saturate(${G0.saturate ?? 1}) contrast(${G0.contrast ?? 1}) brightness(${G0.brightness ?? 1})`;

// warm soft-light tint + vignette (the references' golden, dark-cornered look)
const VIG = (() => { const c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d');
  const r = g.createRadialGradient(W / 2, H * 0.46, Math.min(W, H) * 0.32, W / 2, H * 0.46, Math.hypot(W, H) * 0.56);
  r.addColorStop(0, 'rgba(0,0,0,0)'); r.addColorStop(1, `rgba(10,6,20,${G0.vignette ?? 0})`); g.fillStyle = r; g.fillRect(0, 0, W, H); return c; })();
function finishGrade(g) {
  if (G0.warm_alpha) { g.save(); g.globalCompositeOperation = 'soft-light'; g.globalAlpha = G0.warm_alpha; g.fillStyle = G0.warm_tint || '#FFB066'; g.fillRect(0, 0, W, H); g.restore(); }
  if (G0.vignette) g.drawImage(VIG, 0, 0);
}
const stage = new THREE.Group(); scene.add(stage);
const avatarCache = new Map(), propCache = new Map();
function getAvatar(id, outfit, k) {
  const key = `${id}|${outfit || 'default'}|${k}`;
  if (!avatarCache.has(key)) {
    const c = TL.cast[id] || {}; const look = { ...c, ...(outfit && c.outfits ? c.outfits[outfit] || {} : {}) };
    for (const part of ['top', 'bottom', 'hair']) if (c[part] || (outfit && c.outfits?.[outfit]?.[part])) look[part] = { ...(c[part] || {}), ...((outfit && c.outfits?.[outfit]?.[part]) || {}) };
    if (outfit && c.outfits?.[outfit]?.accessories) look.accessories = c.outfits[outfit].accessories;
    avatarCache.set(key, new Avatar(look, id));
  }
  return avatarCache.get(key);
}
function getProp(name, opts, k) {
  const key = `${name}|${JSON.stringify(opts || {})}|${k}`;
  if (!propCache.has(key)) propCache.set(key, buildProp(name, opts || {}, TL.prop_defs || {}));
  return propCache.get(key);
}
const GRIP = {
  phone: { rx: Math.PI / 2, s: 0.7 }, cocktail: { rx: Math.PI / 2, s: 0.42, y: -0.25 }, juice_glass: { rx: Math.PI / 2, s: 0.5, y: -0.25 }, mug: { rx: Math.PI / 2, s: 0.6 },
  magnifying_glass: { rx: Math.PI / 2, s: 0.8, z: 0.1, y: -0.9 }, lottery_ticket: { rx: Math.PI / 2, s: 1.2 }, coin: { rx: Math.PI, s: 1.6 }, book: { rx: Math.PI / 2, s: 0.9 },
  bucket: { rx: 0, s: 0.6, y: -0.9 }, briefcase: { rx: 0, s: 0.8, y: -1.4 }, mop: { rx: Math.PI / 2, s: 0.9, y: -1.6 }, broom: { rx: Math.PI / 2, s: 0.9, y: -1.6 }, shovel: { rx: Math.PI / 2, s: 0.9, y: -1.6 },
  money_stack: { rx: Math.PI / 2, s: 0.5 }, gift: { rx: Math.PI / 2, s: 0.8 }, trophy: { rx: Math.PI / 2, s: 0.8 }, metal_detector: { rx: Math.PI / 2, s: 1, y: -1.0 }, pizza: { rx: Math.PI / 2, s: 0.6 }, burger: { rx: Math.PI / 2, s: 0.6 },
};
const SEAT_OFF = { sit: 1.0, sit_phone: 1.0, sit_talk: 1.0, type: 1.0, drive: 1.0, lounge: 0.4, sleep: 0.0, lie_awake: 0.0, fall: 0 };

function fxSprite(char, color = '#FFFFFF') {
  return new THREE.Sprite(new THREE.SpriteMaterial({ map: canvasTex(`fx:${char}:${color}`, 128, 128, (g, w, h) => { g.font = '900 100px Outfit'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineWidth = 12; g.strokeStyle = '#141414'; g.strokeText(char, w / 2, h / 2); g.fillStyle = color; g.fillText(char, w / 2, h / 2); }), depthWrite: false, toneMapped: false }));
}
function particleFX(kind, center) {
  const G = new THREE.Group(); const N = kind === 'confetti' ? 160 : 70; const items = [];
  const colors = ['#F2C230', '#E2453A', '#3E7BE6', '#5DBB63', '#E26BA0', '#FFFFFF'];
  for (let i = 0; i < N; i++) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(kind === 'money_rain' ? 1.1 : 0.35, kind === 'money_rain' ? 0.5 : 0.2), new THREE.MeshStandardMaterial({ color: kind === 'money_rain' ? '#6CC56A' : colors[i % colors.length], side: THREE.DoubleSide, roughness: 0.7 }));
    const b = [(Math.random() - 0.5) * 24, Math.random() * 22, (Math.random() - 0.5) * 16, Math.random() * 6, 1 + Math.random()]; items.push([m, b]); G.add(m);
  }
  G.userData.update = t => items.forEach(([m, b]) => { m.position.set(center.x + b[0] + Math.sin(t * b[4] + b[3]) * 0.8, center.y - 4 + ((b[1] - t * 3.2 * b[4]) % 22 + 22) % 22, center.z + b[2]); m.rotation.set(t * 3 * b[4] + b[3], t * 2 + b[3], 0); });
  return G;
}

let cur = null;
function setupShot(shot) {
  while (stage.children.length) stage.remove(stage.children[0]);
  const setSpec = TL.sets[shot.set] || { type: 'studio' };
  const S = world.getSet(shot.set, setSpec);
  stage.add(S.group);
  const lighting = shot.lighting || setSpec.lighting || S.lighting || 'day';
  const feature = shot.sky_feature ?? setSpec.sky_feature ?? TL.world?.sky_feature ?? 'none';
  if (feature && feature !== 'none' && !S.interior && !S.noSky) stage.add(world.getFeature(feature, lighting));
  const wk = shot.weather ?? setSpec.weather ?? null; const weather = wk && wk !== 'none' ? new Weather(wk) : null; if (weather) stage.add(weather.obj);

  // ---- props
  const props = {}; const counts = {};
  for (const p of shot.props || []) {
    counts[p.name] = (counts[p.name] || 0) + 1;
    const o = getProp(p.name, p.opts, counts[p.name]); o.position.set(...(p.pos || [0, 0, 0]).concat([0, 0, 0]).slice(0, 3)); o.rotation.set(0, (p.rot || 0) * Math.PI / 180, 0); o.scale.setScalar(p.scale || 1);
    o.userData.explicit = !!p.pos; props[p.id || p.name] = o; stage.add(o);
    o.traverse(m => { if (m.isMesh) { m.castShadow = m.castShadow !== false; m.receiveShadow = true; } });
  }
  // ---- actors
  const actors = []; const ac = {}; const n = (shot.actors || []).length;
  (shot.actors || []).forEach((a, i) => {
    ac[a.id] = (ac[a.id] || 0) + 1;
    const av = getAvatar(a.id, a.outfit, ac[a.id]); av.setExpression(a.expression || 'neutral');
    const slots = n === 1 ? [0] : n === 2 ? [-2.1, 2.1] : [-3.4, 0, 3.4, -6.5, 6.5];
    let x = a.pos ? a.pos[0] : slots[i] ?? 0, y = a.pos && a.pos.length === 3 ? a.pos[1] : 0, z = a.pos ? a.pos[a.pos.length - 1] : 0;
    let ry = typeof a.facing === 'number' ? a.facing : (n === 2 && a.facing === 'partner' ? (i === 0 ? 35 : -35) : 0);
    const seat = a.on && props[a.on];
    if (seat) {
      const sd = seat.userData.seat; const off = sd instanceof THREE.Vector3 ? sd.clone() : new THREE.Vector3(0, sd || 1.0, 0);
      off.multiplyScalar(seat.scale.x).applyAxisAngle(new THREE.Vector3(0, 1, 0), seat.rotation.y);
      x = seat.position.x + off.x; z = seat.position.z + off.z; y = seat.position.y + off.y - (SEAT_OFF[a.action] ?? 1.0) * 1; ry = typeof a.facing === 'number' ? a.facing : seat.rotation.y * 180 / Math.PI;
    }
    av.root.position.set(x, y, z); av.root.rotation.set(0, ry * Math.PI / 180, 0); av.root.scale.setScalar(a.scale || 1);
    // telescope: place the scope in front of the actor's face if the storyboard did not position it
    if (a.action === 'telescope') { const tp = Object.values(props).find(o => o.userData.eyepiece && !o.userData.explicit); if (tp) { const f = new THREE.Vector3(0, 0, 2.95).applyAxisAngle(new THREE.Vector3(0, 1, 0), ry * Math.PI / 180); tp.position.set(x + f.x, y, z + f.z); tp.rotation.y = ry * Math.PI / 180; } }
    if (a.holding) { const hp = typeof a.holding === 'string' ? { name: a.holding } : a.holding; const o = getProp(hp.name, hp.opts, 'held' + i); const g = GRIP[hp.name] || { rx: Math.PI / 2, s: 0.8 }; o.scale.setScalar(g.s); av.hold(o, 'r', g); } else av.hold(null);
    av.update(a.action || 'idle', 0); stage.add(av.root);
    actors.push({ spec: a, av, start: new THREE.Vector3(x, y, z), phase: i * 0.37 });
  });
  for (const p of shot.props || []) if (p.near && ac[p.near]) { const A = actors.find(q => q.spec.id === p.near); const o = props[p.id || p.name]; if (A && o && !p.pos) { const side = p.side === 'left' ? 1 : p.side === 'front' ? 0 : -1; const v = new THREE.Vector3(side * 2.6, 0, p.side === 'front' ? 2.5 : 0.6).applyAxisAngle(new THREE.Vector3(0, 1, 0), A.av.root.rotation.y); o.position.copy(A.av.root.position).add(v).setY(p.y ?? 0); } }
  // ---- camera
  scene.updateMatrixWorld(true);
  const cam = shot.camera || {}; const subjName = cam.subject;
  const subjActor = actors.find(q => q.spec.id === subjName) || (subjName ? null : actors[0]);
  const subjProp = !subjActor && subjName ? props[subjName] : null;
  let focus, subjectSize = null;
  if (subjActor) focus = subjectFocus({ avatar: subjActor.av }, cam.size);
  else if (subjProp) { const b = new THREE.Box3().setFromObject(subjProp); focus = new THREE.Vector3(); b.getCenter(focus); const sz = new THREE.Vector3(); b.getSize(sz); subjectSize = Math.max(sz.y, sz.x * 0.6, 0.5); }
  else focus = new THREE.Vector3(0, 2.7, 0);
  const facing = subjActor ? subjActor.av.root.rotation.y * 180 / Math.PI : (subjProp ? subjProp.rotation.y * 180 / Math.PI : 0);
  let anchor = null; if (subjActor) { anchor = new THREE.Vector3(); subjActor.av.head.getWorldPosition(anchor); }
  const camFn = planCamera(cam, { lying: !!(subjActor && ['sleep', 'lie_awake', 'lie'].includes(subjActor.spec.action)), seed: TL.shots.indexOf(shot), ceilY: S.interior ? S.ceilY : null, style: STYLE, duration: shot.end - shot.start, focus, anchor, subjectFacing: facing, subjectSize, views: S.views, interiorCeil: S.interior });
  for (const A of actors) if (A.spec.facing === 'camera') { const p0 = camFn(0).pos; A.av.root.rotation.y = Math.atan2(p0.x - A.start.x, p0.z - A.start.z); }
  // ---- fx
  const fx = [];
  for (const f0 of shot.fx || []) {
    const f = typeof f0 === 'string' ? { type: f0 } : f0; const tgt = actors.find(q => q.spec.id === f.on) || subjActor || actors[0];
    if (['confetti', 'money_rain'].includes(f.type)) { const g = particleFX(f.type, focus); stage.add(g); fx.push(g); }
    else if (f.type === 'sparkle') { const g = sparkleGroup(f.scale || 1.6); const o = props[f.on]; if (o) { const b = new THREE.Box3().setFromObject(o); b.getCenter(g.position); } else g.position.copy(focus); stage.add(g); fx.push(g); }
    else if (f.type === 'fire') { const g = buildProp('fire', { scale: f.scale || 1 }); g.position.set(...(f.pos || [0, 0, -6])); stage.add(g); fx.push(g); }
    else if (tgt && ['zzz', 'question', 'exclamation', 'hearts', 'anger', 'idea'].includes(f.type)) {
      const ch = { zzz: 'Z', question: '?', exclamation: '!', hearts: '♥', anger: '#', idea: '💡' }[f.type]; const col = { zzz: '#BFE3FF', question: '#FFFFFF', exclamation: '#F2C230', hearts: '#FF5A7A', anger: '#FF4A3A', idea: '#FFE36A' }[f.type];
      const g = new THREE.Group(); const sp = []; for (let i = 0; i < (f.type === 'zzz' ? 3 : 1); i++) { const s = fxSprite(ch, col); g.add(s); sp.push(s); }
      const hp = new THREE.Vector3(); tgt.av.head.getWorldPosition(hp);
      g.userData.update = t => sp.forEach((s, i) => { const k = f.type === 'zzz' ? ((t * 0.6 + i / 3) % 1) : 0; s.position.set(hp.x + 0.6 + k * 1.2, hp.y + 1.0 + k * 1.6 + (f.type === 'zzz' ? 0 : 0.08 * Math.sin(t * 6)), hp.z); const sc = f.type === 'zzz' ? 0.4 + k * 0.5 : 0.9; s.scale.set(sc, sc, sc); s.material.opacity = f.type === 'zzz' ? 1 - k : 1; });
      stage.add(g); fx.push(g);
    }
  }
  // ---- post: DOF on close shots (the reference uses shallow focus on CU / inserts)
  const dofOn = Q.dof && (shot.dof ?? STYLE.camera.dof_sizes.includes(cam.size));
  const uiInsert = (shot.props || []).some(p => p.name === 'big_screen') && cam.size === 'INSERT';
  bokeh.enabled = !!dofOn && !uiInsert; bloom.enabled = Q.bloom && !uiInsert;
  bokeh.uniforms.aperture.value = (STYLE.camera.dof_aperture || {})[cam.size] ?? 0.0004;
  bokeh.uniforms.maxblur.value = STYLE.camera.dof_maxblur ?? 0.0075;
  const setBed = S.group.getObjectByName('set_bed'); if (setBed) setBed.visible = !(shot.props || []).some(p => p.name === 'bed');
  world.applyLighting(lighting, focus, S);
  if (subjActor && ['sleep', 'lie_awake', 'lie'].includes(subjActor.spec.action)) world.gobo.intensity *= 0.35;
  world.fitShadow(focus, S.shadowRadius || (cam.size === 'EWS' ? 90 : cam.size === 'WS' ? 32 : 18));
  cur = { shot, S, actors, props, camFn, focus, weather, fx, ui: uiInsert };
}

function updateShot(t) {
  const { shot, S, actors, props, camFn, focus, weather, fx } = cur;
  const tau = t - shot.start, dur = shot.end - shot.start, p = Math.min(1, Math.max(0, tau / dur));
  for (const A of actors) {
    A.av.update(A.spec.action || 'idle', tau + A.phase);
    if (A.spec.move_to) { const to = A.spec.move_to; const k = p; A.av.root.position.set(A.start.x + (to[0] - A.start.x) * k, A.start.y, A.start.z + (to[to.length - 1] - A.start.z) * k); }
  }
  for (const e of S.extras || []) { e.a.update(e.act, t + e.ph); if (e.act === 'walk') { e.a.root.translateZ(0); } }
  S.group.userData.update?.(t);
  for (const o of Object.values(props)) o.traverse(m => m.userData.update?.(t));
  for (const g of fx) g.userData.update?.(tau);
  const c = camFn(p);
  camera.position.copy(c.pos); camera.lookAt(c.target); camera.fov = c.fov; camera.aspect = RW / RH; camera.updateProjectionMatrix();
  const cm = cur.shot.camera || {}, si = TL.shots.indexOf(cur.shot);
  const roll = cm.roll ?? ((cm.angle === 'low' || cm.angle === 'worm') ? (si % 2 ? 1 : -1) * (STYLE.camera.low_angle_roll_deg || 0) : 0);
  if (roll) camera.rotateZ(roll * Math.PI / 180);
  if (weather) weather.update(tau, c.target);
  if (bokeh.enabled) bokeh.uniforms.focus.value = c.focusDist;
}

window.renderFrame = (i) => {
  const t = i / FPS;
  const shot = TL.shots.find(s => t >= s.start && t < s.end) || TL.shots[TL.shots.length - 1];
  if (!cur || cur.shot !== shot) setupShot(shot);
  updateShot(t);
  composer.render();
  octx.filter = GRADE; octx.drawImage(renderer.domElement, 0, 0, W, H); octx.filter = 'none';
  if (!cur.shot.no_grade && !cur.ui) finishGrade(octx);
  captions.draw(octx, t);
  return out.toDataURL('image/jpeg', TL.jpeg_quality || 0.94);
};
window.TOTAL_FRAMES = Math.ceil(TL.duration * FPS);

window.READY = true;
