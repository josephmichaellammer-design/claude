// Blocky avatar builder + procedural rigid-limb animation library.
// Rig proportions (units): legs 2.0, torso 2.0x2.0x1.0, arms 0.96x2.0, head 1.3 cube => ~5.4 tall.
import * as THREE from 'three';
import { mat, rboxGeo, mesh, rbox, sph, cyl, at, grp, torusGeo, coneGeo, sphGeo } from './kit.js';
import { torsoTex, armTex, legTex, hairTex } from './textures.js';
import { faceTexture, hasOpenEyes } from './faces.js';

const HEAD = 1.3, H2 = HEAD / 2;
export const RIG = { neckY: 4.0, headCenter: 0.7, shoulderX: 1.48, shoulderY: 3.86, hipX: 0.5, hipY: 2.0, height: 5.4 };

function texMat(tex, o = {}) { return new THREE.MeshStandardMaterial({ map: tex, roughness: o.rough ?? 0.85, metalness: 0 }); }

export const DEFAULT_LOOK = {
  skin: '#F1E7DD',
  hair: { style: 'quiff', color: '#8A4A26' },
  top: { style: 'hoodie', color: '#1FA7C0', accent: '#E8B92A' },
  bottom: { style: 'jeans', color: '#2F4F9A', shoes: '#DA2629' },
  accessories: [],
};

export class Avatar {
  constructor(spec = {}, id = 'actor') {
    this.id = id;
    this.spec = {
      ...DEFAULT_LOOK, ...spec,
      hair: { ...DEFAULT_LOOK.hair, ...(spec.hair || {}) },
      top: { ...DEFAULT_LOOK.top, ...(spec.top || {}) },
      bottom: { ...DEFAULT_LOOK.bottom, ...(spec.bottom || {}) },
    };
    this.root = new THREE.Group(); this.root.name = id;
    this.body = new THREE.Group(); this.root.add(this.body);
    this.expression = 'neutral';
    this.blinkSeed = (id.length * 1.37) % 3;
    this.build();
  }
  build() {
    const s = this.spec, skin = s.skin;
    const top = s.top, bot = s.bottom;
    // torso
    const tside = texMat(torsoTex(top, 'side')), tfront = texMat(torsoTex(top, 'front')), tback = texMat(torsoTex(top, 'back'));
    const tplain = mat(top.color);
    this.torso = mesh(rboxGeo(2, 2, 1, 0.07), [tside, tside, tplain, tplain, tfront, tback]);
    this.torso.position.y = 3.0; this.body.add(this.torso);
    // neck + head
    this.neck = new THREE.Group(); this.neck.position.y = RIG.neckY; this.body.add(this.neck);
    this.headGroup = new THREE.Group(); this.headGroup.position.y = RIG.headCenter; this.neck.add(this.headGroup);
    const sk = mat(skin, { rough: 0.6 });
    this.faceMats = {};
    this.head = mesh(rboxGeo(HEAD, HEAD, HEAD, 0.17, 3), [sk, sk, sk, sk, this.faceMat('neutral'), sk]);
    this.headGroup.add(this.head);
    this.buildHair();
    // arms
    const armSide = texMat(armTex(top, 'side', skin));
    const armMats = [armSide, armSide, mat(top.style === 'tank' ? skin : top.color), sk, armSide, armSide];
    for (const side of ['l', 'r']) {
      const sgn = side === 'l' ? 1 : -1;
      const pivot = new THREE.Group(); pivot.position.set(sgn * RIG.shoulderX, RIG.shoulderY, 0);
      const arm = mesh(rboxGeo(0.96, 2.0, 0.96, 0.07), armMats); arm.position.y = -0.9; pivot.add(arm);
      const hand = new THREE.Group(); hand.position.set(0, -1.85, 0.05); pivot.add(hand);
      this.body.add(pivot); this[side + 'Arm'] = pivot; this[side + 'Hand'] = hand;
    }
    // legs
    const legSide = texMat(legTex(bot, 'side', skin)), legFront = texMat(legTex(bot, 'front', skin));
    const legMats = [legSide, legSide, mat(bot.color), mat(bot.sole || '#F2F2F2'), legFront, legSide];
    for (const side of ['l', 'r']) {
      const sgn = side === 'l' ? 1 : -1;
      const pivot = new THREE.Group(); pivot.position.set(sgn * RIG.hipX, RIG.hipY, 0);
      const leg = mesh(rboxGeo(0.98, 2.0, 0.98, 0.06), legMats); leg.position.y = -1.0; pivot.add(leg);
      this.body.add(pivot); this[side + 'Leg'] = pivot;
    }
    this.buildAccessories();
    // soft contact shadow (cheap ambient occlusion under feet)
    const cs = new THREE.Mesh(new THREE.CircleGeometry(1.7, 32), new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.22, depthWrite: false }));
    cs.rotation.x = -Math.PI / 2; cs.position.y = 0.02; cs.scale.set(1, 0.7, 1); this.contact = cs; this.root.add(cs);
    this.root.traverse(o => { if (o.isMesh && o !== cs) { o.castShadow = true; o.receiveShadow = true; } });
  }
  faceMat(expr) {
    if (!this.faceMats[expr]) this.faceMats[expr] = new THREE.MeshStandardMaterial({ map: faceTexture(expr, this.spec.skin), roughness: 0.6 });
    return this.faceMats[expr];
  }
  setExpression(expr) { this.expression = expr || 'neutral'; this.head.material[4] = this.faceMat(this.expression); }
  buildHair() {
    const h = this.spec.hair, style = h.style || 'quiff', col = h.color || '#8A4A26';
    const hm = new THREE.MeshStandardMaterial({ color: col, map: hairTex('#F4F4F4'), roughness: 0.95 });
    const G = new THREE.Group(); const S = HEAD;
    const add = (w, hh, d, x, y, z, rx = 0, ry = 0, rz = 0, r = 0.12) => { const m = mesh(rboxGeo(w, hh, d, r), hm); at(m, x, y, z, rx, ry, rz); G.add(m); return m; };
    if (style === 'quiff') {
      add(S + 0.12, 0.36, S + 0.1, 0, H2 + 0.1, -0.02);
      add(S + 0.12, S * 0.72, 0.24, 0, 0.22, -H2 - 0.04);
      for (const x of [-1, 1]) add(0.17, S * 0.42, S * 0.75, x * (H2 + 0.04), 0.33, -0.15);
      add(S + 0.08, 0.24, 0.34, 0, H2 - 0.04, H2 - 0.1, -0.1);
      add(S * 0.92, 0.42, 0.62, 0, H2 + 0.36, H2 - 0.28, -0.42);
      add(S * 0.66, 0.34, 0.5, 0.06, H2 + 0.58, H2 - 0.42, -0.6, 0.08);
    } else if (style === 'short' || style === 'spiky' || style === 'bun' || style === 'ponytail') {
      add(S + 0.08, 0.24, S + 0.08, 0, H2 + 0.06, 0);
      add(S + 0.08, S * 0.58, 0.18, 0, 0.28, -H2 - 0.02);
      for (const x of [-1, 1]) add(0.13, S * 0.36, S * 0.7, x * (H2 + 0.02), 0.38, -0.15);
      add(S + 0.08, 0.18, 0.2, 0, H2 - 0.02, H2 - 0.04);
      if (style === 'spiky') for (let i = 0; i < 6; i++) { const c = mesh(coneGeo(0.24, 0.55, 5), hm); at(c, (i % 3 - 1) * 0.4, H2 + 0.42, (i < 3 ? 0.18 : -0.25), (i < 3 ? 0.35 : -0.25), 0, (i % 3 - 1) * -0.35); G.add(c); }
      if (style === 'bun') { const b = mesh(sphGeo(0.4, 16, 12), hm); b.position.set(0, H2 + 0.38, -0.32); G.add(b); }
      if (style === 'ponytail') add(0.42, 1.1, 0.42, 0, -0.1, -H2 - 0.3, 0.35);
    } else if (style === 'long' || style === 'bob') {
      const long = style === 'long';
      add(S + 0.14, 0.3, S + 0.12, 0, H2 + 0.08, 0);
      add(S + 0.16, long ? S * 1.45 : S * 0.95, 0.26, 0, long ? -0.2 : 0.08, -H2 - 0.06);
      for (const x of [-1, 1]) add(0.2, long ? S * 1.15 : S * 0.82, S * 0.78, x * (H2 + 0.06), long ? -0.08 : 0.1, -0.12);
      add(S + 0.1, 0.26, 0.24, 0, H2 - 0.06, H2 - 0.06, -0.08);
    } else if (style === 'afro') {
      const m = mesh(rboxGeo(S + 0.7, S * 0.85, S + 0.5, 0.4, 3), hm); m.position.set(0, H2 + 0.3, -0.22); G.add(m);
    } else if (style === 'fluffy' || style === 'fluffy_white') {
      for (const [x, y, z, r] of [[0, 0.78, 0, 0.5], [0.4, 0.7, 0.2, 0.38], [-0.4, 0.7, 0.2, 0.38], [0.45, 0.62, -0.35, 0.4], [-0.45, 0.62, -0.35, 0.4], [0, 0.6, -0.55, 0.42], [0.6, 0.35, -0.2, 0.3], [-0.6, 0.35, -0.2, 0.3], [0, 0.85, 0.35, 0.34]]) {
        const b = mesh(sphGeo(r, 14, 10), hm); b.position.set(x, y, z); G.add(b);
      }
    } else if (style === 'mohawk') {
      add(0.34, 0.6, S * 0.95, 0, H2 + 0.28, 0);
    } else if (style === 'balding') {
      for (const x of [-1, 1]) add(0.15, S * 0.3, S * 0.75, x * (H2 + 0.03), 0.12, -0.15);
      add(S + 0.08, S * 0.3, 0.16, 0, 0.12, -H2 - 0.02);
    } // 'bald' => nothing
    this.headGroup.add(G); this.hair = G;
  }
  buildAccessories() {
    const acc = this.spec.accessories || [];
    const S = HEAD, fz = H2 + 0.02, eyeY = H2 - 0.52 * S, eyeX = 0.17 * S + 0.0;
    for (const a0 of acc) {
      const a = typeof a0 === 'string' ? { type: a0 } : a0; const c = a.color;
      if (a.type === 'glasses' || a.type === 'round_glasses') {
        const fm = mat(c || '#C9A227', { metal: 0.6, rough: 0.35 });
        for (const x of [-1, 1]) {
          const ring = mesh(torusGeo(0.2, 0.035, 10, 28), fm); ring.position.set(x * 0.29, eyeY, fz + 0.04); this.headGroup.add(ring);
          if (a.lens) { const l = new THREE.Mesh(new THREE.CircleGeometry(0.19, 24), new THREE.MeshStandardMaterial({ color: a.lens, transparent: true, opacity: 0.5, roughness: 0.2 })); l.position.set(x * 0.29, eyeY, fz + 0.035); this.headGroup.add(l); }
        }
        const br = rbox(0.18, 0.04, 0.04, fm); br.position.set(0, eyeY + 0.05, fz + 0.05); this.headGroup.add(br);
      } else if (a.type === 'sunglasses') {
        const gm = mat('#16181D', { rough: 0.2, metal: 0.3 });
        for (const x of [-1, 1]) { const l = rbox(0.42, 0.26, 0.06, gm); l.position.set(x * 0.27, eyeY + 0.02, fz + 0.04); this.headGroup.add(l); }
        const br = rbox(0.2, 0.05, 0.05, gm); br.position.set(0, eyeY + 0.08, fz + 0.04); this.headGroup.add(br);
      } else if (a.type === 'mustache') {
        const m = mat(c || '#F4F4F4', { rough: 0.95 });
        for (const x of [-1, 1]) { const p = rbox(0.34, 0.13, 0.1, m, { r: 0.05 }); p.position.set(x * 0.17, -0.2, fz + 0.04); p.rotation.z = x * -0.18; this.headGroup.add(p);
          const curl = sph(0.08, m); curl.position.set(x * 0.36, -0.15, fz + 0.04); this.headGroup.add(curl); }
      } else if (a.type === 'beard') {
        const b = rbox(S * 0.95, 0.55, 0.22, mat(c || '#6B4226', { rough: 0.95 }), { r: 0.1 }); b.position.set(0, -0.46, fz - 0.06); this.headGroup.add(b);
      } else if (a.type === 'bushy_brows') {
        const m = mat(c || '#F4F4F4', { rough: 0.95 });
        for (const x of [-1, 1]) { const p = rbox(0.34, 0.1, 0.08, m, { r: 0.04 }); p.position.set(x * 0.29, eyeY + 0.29, fz + 0.03); this.headGroup.add(p); }
      } else if (a.type === 'cap') {
        const m = mat(c || '#D8342E');
        const dome = mesh(rboxGeo(S + 0.14, 0.42, S + 0.14, 0.18, 3), m); dome.position.set(0, H2 + 0.12, 0); this.headGroup.add(dome);
        const brim = rbox(S * 0.85, 0.07, 0.62, m); brim.position.set(0, H2 - 0.04, H2 + 0.25); this.headGroup.add(brim);
      } else if (a.type === 'top_hat') {
        const m = mat(c || '#1B1B1F'); const b = cyl(0.55, 0.55, 1.0, m, { seg: 24 }); b.position.set(0, H2 + 0.6, 0); this.headGroup.add(b);
        const br = cyl(0.9, 0.9, 0.06, m, { seg: 24 }); br.position.set(0, H2 + 0.1, 0); this.headGroup.add(br);
      } else if (a.type === 'helmet') {
        const m = mat(c || '#E8B92A', { rough: 0.4 }); const d = mesh(rboxGeo(S + 0.2, 0.55, S + 0.2, 0.25, 3), m); d.position.set(0, H2 + 0.15, 0); this.headGroup.add(d);
        const br = rbox(S + 0.5, 0.06, S + 0.6, m); br.position.set(0, H2 - 0.08, -0.05); this.headGroup.add(br);
      } else if (a.type === 'crown') {
        const m = mat('#F2C230', { metal: 0.8, rough: 0.3 }); const b = cyl(0.62, 0.62, 0.3, m, { seg: 8 }); b.position.set(0, H2 + 0.25, 0); this.headGroup.add(b);
        for (let i = 0; i < 8; i++) { const k = mesh(coneGeo(0.12, 0.3, 4), m); k.position.set(Math.cos(i / 8 * 6.283) * 0.55, H2 + 0.52, Math.sin(i / 8 * 6.283) * 0.55); this.headGroup.add(k); }
      } else if (a.type === 'headphones') {
        const m = mat(c || '#1E1F24'); const band = mesh(torusGeo(0.78, 0.07, 8, 24), m); band.position.set(0, 0.2, 0); band.scale.set(1, 1.05, 1); band.rotation.y = Math.PI / 2; this.headGroup.add(band);
        for (const x of [-1, 1]) { const cup = cyl(0.28, 0.28, 0.18, m); cup.rotation.z = Math.PI / 2; cup.position.set(x * (H2 + 0.1), 0, 0); this.headGroup.add(cup); }
      } else if (a.type === 'chain') {
        const m = mat('#E0B23A', { metal: 0.9, rough: 0.3 });
        for (let i = 0; i < 11; i++) { const t = i / 10, x = (t - 0.5) * 0.9, y = 3.55 - Math.sin(t * Math.PI) * 0.6; const b = sph(0.07, m, { ws: 8, hs: 6 }); b.position.set(x, y + 0.4, 0.53); this.body.add(b); }
      } else if (a.type === 'backpack') {
        const b = rbox(1.6, 1.8, 0.6, mat(c || '#E25B3A')); b.position.set(0, 3.1, -0.8); this.body.add(b);
      } else if (a.type === 'watch') {
        this._watch = rbox(1.0, 0.24, 1.0, mat(c || '#E0B23A', { metal: 0.9, rough: 0.25 })); this._watch.position.set(0, -1.55, 0); this.lArm.add(this._watch);
      } else if (a.type === 'cape') {
        const cp = rbox(2.1, 3.2, 0.12, mat(c || '#C8262F')); cp.position.set(0, 2.6, -0.62); cp.rotation.x = 0.08; this.body.add(cp);
      } else if (a.type === 'tie') {
        const t = rbox(0.28, 1.1, 0.06, mat(c || '#C8262F')); t.position.set(0, 3.35, 0.52); this.body.add(t);
      }
    }
  }
  // Attach a prop object to the right (default) or left hand.
  hold(obj, hand = 'r', grip = {}) {
    const H = hand === 'l' ? this.lHand : this.rHand;
    while (H.children.length) H.remove(H.children[0]);
    if (!obj) return;
    obj.rotation.set(grip.rx ?? Math.PI / 2, grip.ry ?? 0, grip.rz ?? 0);
    obj.position.set(0, grip.y ?? 0, grip.z ?? 0.1);
    H.add(obj);
  }
  pose(p) {
    const set = (o, v) => o.rotation.set(v?.[0] || 0, v?.[1] || 0, v?.[2] || 0);
    set(this.neck, p.neck); set(this.lArm, p.lArm); set(this.rArm, p.rArm); set(this.lLeg, p.lLeg); set(this.rLeg, p.rLeg);
    this.body.position.set(p.x || 0, p.y || 0, p.z || 0);
    this.body.rotation.set(p.rx || 0, p.ry || 0, p.rz || 0);
    this.contact.visible = !p.noContact;
    if (p.y > 0) { const k = Math.max(0.45, 1 - p.y / 3); this.contact.scale.set(k, 0.7 * k, 1); this.contact.material.opacity = 0.22 * k; }
    else { this.contact.scale.set(1, 0.7, 1); this.contact.material.opacity = 0.22; }
  }
  update(action, t, opts = {}) {
    const fn = ACTIONS[action] || ACTIONS.idle;
    this.pose(fn(t, opts));
    // blinks (3 frames every ~3.4 s) only for open-eyed expressions
    if (hasOpenEyes(this.expression)) {
      const ph = (t + this.blinkSeed) % 3.4;
      this.head.material[4] = ph > 3.3 ? this.faceMat('blink') : this.faceMat(this.expression);
    }
  }
}

// ---------------- animation library ----------------
// Each returns a pose: joint euler angles (radians). Arms: -x = forward, +z = outward for LEFT arm (negate for right).
const S = Math.sin, C = Math.cos, PI = Math.PI;
const breathe = t => 0.025 * S(t * 2.1);
export const ACTIONS = {
  idle: t => ({ lArm: [0, 0, 0.05 + breathe(t)], rArm: [0, 0, -0.05 - breathe(t)], neck: [0.02 * S(t * 0.9), 0.05 * S(t * 0.5), 0] }),
  stand: t => ({ lArm: [0, 0, 0.04], rArm: [0, 0, -0.04] }),
  talk: t => ({ lArm: [-0.15, 0, 0.08], rArm: [-0.55 - 0.25 * Math.abs(S(t * 3.2)), 0, -0.15 + 0.1 * S(t * 1.6)], neck: [0.06 * S(t * 5.3), 0.08 * S(t * 1.3), 0] }),
  wave: t => ({ lArm: [0, 0, 0.06], rArm: [0, 0, -2.55 - 0.32 * S(t * 9)], neck: [0, 0, 0.06] }),
  point: t => ({ lArm: [0, 0, 0.05], rArm: [-1.55 + 0.03 * S(t * 2), -0.15, 0], neck: [0, -0.15, 0] }),
  point_up: t => ({ lArm: [0, 0, 0.05], rArm: [-2.75, 0, -0.15], neck: [-0.35, 0, 0] }),
  celebrate: t => { const p = (t % 0.75) / 0.75; const j = Math.abs(S(p * PI)) * 0.55;
    return { y: j, lArm: [-2.75, 0, 0.45], rArm: [-2.75, 0, -0.45], lLeg: [0, 0, 0.12 * j], rLeg: [0, 0, -0.12 * j], neck: [-0.1, 0, 0] }; },
  cheer: t => { const a = S(t * 8); return { y: Math.max(0, a) * 0.25, lArm: [0, 0, 2.6 + 0.3 * a], rArm: [0, 0, -2.6 + 0.3 * a], neck: [-0.15, 0, 0] }; },
  arms_out: t => ({ lArm: [-0.35, 0, 1.0 + 0.05 * S(t * 3)], rArm: [-0.35, 0, -1.0 - 0.05 * S(t * 3)], neck: [-0.08, 0, 0], rx: -0.04 }),
  walk: t => { const a = S(t * 2 * PI / 0.9); return { y: Math.abs(C(t * 2 * PI / 0.9)) * 0.12, lArm: [0.55 * a, 0, 0.05], rArm: [-0.55 * a, 0, -0.05], lLeg: [-0.6 * a, 0, 0], rLeg: [0.6 * a, 0, 0] }; },
  run: t => { const a = S(t * 2 * PI / 0.55); return { y: Math.abs(C(t * 2 * PI / 0.55)) * 0.3, rx: 0.18, lArm: [1.0 * a, 0, 0.1], rArm: [-1.0 * a, 0, -0.1], lLeg: [-0.95 * a, 0, 0], rLeg: [0.95 * a, 0, 0] }; },
  sit: t => ({ y: -1.0, lLeg: [-PI / 2, 0, 0], rLeg: [-PI / 2, 0, 0], lArm: [-0.5, 0, 0.05], rArm: [-0.5, 0, -0.05], neck: [0.03 * S(t), 0, 0] }),
  sit_phone: t => ({ y: -1.0, lLeg: [-PI / 2, 0, 0], rLeg: [-PI / 2, 0, 0], lArm: [-0.5, 0, 0.05], rArm: [-1.45, 0.35, 0.1], neck: [0.18, 0, 0] }),
  sit_talk: t => ({ y: -1.0, lLeg: [-PI / 2, 0, 0], rLeg: [-PI / 2, 0, 0], lArm: [-0.5, 0, 0.05], rArm: [-0.8 - 0.2 * Math.abs(S(t * 3)), 0, -0.1], neck: [0.05 * S(t * 4), 0.08 * S(t), 0] }),
  drive: t => ({ y: -1.0, lLeg: [-PI / 2, 0, 0], rLeg: [-PI / 2, 0, 0], lArm: [-1.25, 0, -0.12 + 0.05 * S(t * 1.3)], rArm: [-1.25, 0, 0.12 + 0.05 * S(t * 1.3)], neck: [0, 0.05 * S(t * 0.7), 0] }),
  lounge: t => ({ y: -0.6, rx: -0.75, lLeg: [-PI / 2 + 0.75, 0, 0], rLeg: [-PI / 2 + 0.75, 0, 0], lArm: [-0.2, 0, 0.15], rArm: [-2.0 + 0.4 * Math.max(0, S(t * 1.2)), 0, 0.2], neck: [0.45, 0, 0] }),
  sleep: t => ({ rx: -PI / 2, y: 0.5, z: 0, lArm: [0, 0, 0.05], rArm: [0, 0, -0.05], neck: [0, 0, 0.02 * S(t)], noContact: true }),
  lie_awake: t => ({ rx: -PI / 2, y: 0.5, lArm: [0, 0, 0.05], rArm: [-1.4, 0, 0], neck: [0.25, 0, 0], noContact: true }),
  telescope: t => ({ rx: 0.12, lArm: [-1.75, 0, 0.42], rArm: [-1.6, 0, -0.42], neck: [0.05, 0, 0.02 * S(t)] }),
  hold_phone: t => ({ lArm: [0, 0, 0.05], rArm: [-1.4, 0.25, 0.22], neck: [0.22, 0, 0] }),
  show_phone: t => ({ lArm: [0, 0, 0.05], rArm: [-1.5, -0.1, -0.05], neck: [0.05, 0, 0] }),
  phone_call: t => ({ lArm: [0, 0, 0.05], rArm: [-0.25, 0, -2.55], neck: [0, 0, -0.1], }),
  think: t => ({ lArm: [-0.9, 0, -0.35], rArm: [-2.35, 0.2, -0.05], neck: [-0.12, 0.15, 0.06 * S(t)] }),
  shrug: t => { const a = 0.5 + 0.5 * S(t * 2.6); return { lArm: [-0.4, 0, 0.55 + 0.2 * a], rArm: [-0.4, 0, -0.55 - 0.2 * a], neck: [0, 0, 0.18 * a] }; },
  facepalm: t => ({ lArm: [0, 0, 0.05], rArm: [-2.62, 0.25, 0.05], neck: [0.22, 0, 0], rx: 0.06 }),
  panic: t => ({ lArm: [0, 0, 2.3 + 0.6 * S(t * 14)], rArm: [0, 0, -2.3 + 0.6 * S(t * 14 + 1)], neck: [0, 0.25 * S(t * 9), 0], y: Math.abs(S(t * 7)) * 0.15 }),
  scrub: t => ({ rx: 0.1, lArm: [-1.1 + 0.15 * S(t * 9), 0, 0.3 * C(t * 9)], rArm: [-1.1 - 0.15 * S(t * 9), 0, -0.3 * C(t * 9)], neck: [0.2, 0, 0] }),
  dig: t => { const a = S(t * 4.5); return { rx: 0.25 + 0.15 * a, lArm: [-0.6 - 0.45 * a, 0, 0.12], rArm: [-0.6 - 0.45 * a, 0, -0.12], neck: [0.25, 0, 0] }; },
  sweep: t => ({ rx: 0.12, lArm: [-0.9, 0, 0.2], rArm: [-0.75 - 0.35 * S(t * 4), 0.3 * S(t * 4), -0.1], neck: [0.2, 0, 0] }),
  type: t => ({ y: -1.0, lLeg: [-PI / 2, 0, 0], rLeg: [-PI / 2, 0, 0], lArm: [-1.25 + 0.06 * S(t * 22), 0, -0.1], rArm: [-1.25 + 0.06 * S(t * 19 + 2), 0, 0.1], neck: [0.15, 0, 0] }),
  type_stand: t => ({ lArm: [-1.25 + 0.06 * S(t * 22), 0, -0.1], rArm: [-1.25 + 0.06 * S(t * 19 + 2), 0, 0.1], neck: [0.2, 0, 0] }),
  drink: t => { const a = Math.max(0, S(t * 1.6)); return { lArm: [0, 0, 0.05], rArm: [-1.3 - 1.0 * a, 0.15, 0.25], neck: [-0.15 * a, 0, 0] }; },
  carry: t => ({ lArm: [-1.35, 0, -0.08], rArm: [-1.35, 0, 0.08], y: 0.02 * S(t * 6) }),
  give: t => ({ lArm: [0, 0, 0.05], rArm: [-1.45, 0, 0], neck: [0.05, 0, 0], rx: 0.05 }),
  present: t => ({ lArm: [-0.9, 0, 0.75], rArm: [-0.9, 0, -0.75], neck: [-0.05, 0, 0] }),
  nod: t => ({ lArm: [0, 0, 0.05], rArm: [0, 0, -0.05], neck: [0.18 * Math.abs(S(t * 5)), 0, 0] }),
  shake_head: t => ({ lArm: [0, 0, 0.05], rArm: [0, 0, -0.05], neck: [0, 0.35 * S(t * 8), 0] }),
  look_up: t => ({ lArm: [0, 0, 0.06], rArm: [0, 0, -0.06], neck: [-0.55, 0.06 * S(t * 0.8), 0], rx: -0.05 }),
  look_around: t => ({ lArm: [0, 0, 0.05], rArm: [0, 0, -0.05], neck: [-0.05, 0.6 * S(t * 1.6), 0] }),
  dance: t => { const a = S(t * 2 * PI / 0.5); return { y: Math.abs(a) * 0.18, rz: 0.08 * a, lArm: [0, 0, 1.6 + 0.8 * a], rArm: [0, 0, -1.6 + 0.8 * a], lLeg: [0, 0, 0.15 * a], rLeg: [0, 0, 0.15 * a], neck: [0, 0, -0.12 * a] }; },
  cry: t => ({ lArm: [-2.55, -0.2, 0], rArm: [-2.55, 0.2, 0], neck: [0.25, 0, 0], y: 0.03 * S(t * 18) }),
  sneak: t => { const a = S(t * 2 * PI / 1.3); return { rx: 0.2, y: -0.2, lArm: [-0.9, 0, 0.2], rArm: [-0.9, 0, -0.2], lLeg: [-0.4 * a, 0, 0], rLeg: [0.4 * a, 0, 0] }; },
  jump: t => { const p = (t % 0.9) / 0.9; return { y: Math.abs(S(p * PI)) * 1.0, lArm: [0, 0, 2.5], rArm: [0, 0, -2.5], lLeg: [0.3, 0, 0], rLeg: [-0.3, 0, 0] }; },
  fall: t => ({ rx: -PI / 2 + 0.05 * S(t * 8), y: 0.5, lArm: [0, 0, 1.4], rArm: [0, 0, -1.4], lLeg: [0, 0, 0.4], rLeg: [0, 0, -0.4], noContact: true }),
  hug_self: t => ({ lArm: [-1.3, 0.6, -0.4], rArm: [-1.3, -0.6, 0.4], y: 0.02 * S(t * 20) }),
  fist_pump: t => { const a = Math.max(0, S(t * 7)); return { lArm: [0, 0, 0.05], rArm: [-1.2 - 1.4 * a, 0, -0.2], neck: [-0.1 * a, 0, 0], y: 0.1 * a }; },
  read: t => ({ lArm: [-1.3, 0, -0.22], rArm: [-1.3, 0, 0.22], neck: [0.32, 0, 0] }),
  examine: t => ({ rx: 0.3, lArm: [-1.0, 0, 0.1], rArm: [-1.15 + 0.08 * S(t * 2), 0.2, 0], neck: [0.4, 0, 0] }),
};
export const ACTION_NAMES = Object.keys(ACTIONS);
