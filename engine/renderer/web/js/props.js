// Procedural prop library + "kitbash" builder (LLM-defined props from primitives).
// Convention: origin at the base centre, +Y up, +Z = front. Units match the avatar (~5.4 tall).
import * as THREE from 'three';
import { mat, rbox, box, cyl, sph, mesh, at, grp, rboxGeo, cylGeo, torusGeo, coneGeo, sphGeo, prismGeo, blobTree, palmTree, DEG } from './kit.js';
import { screenTex, signTex, stripeTex, woodFloorTex, canvasTex, shade } from './textures.js';

const GOLD = () => mat('#E3B33A', { metal: 0.95, rough: 0.22 });
const CHROME = () => mat('#D9DEE6', { metal: 0.95, rough: 0.15 });
const GLASS = (c = '#DDEEFF', o = 0.35) => new THREE.MeshPhysicalMaterial({ color: c, roughness: 0.05, metalness: 0, transmission: 0, transparent: true, opacity: o });

export const PROPS = {
  telescope: (o = {}) => {
    const c = o.color || '#D6262C', G = new THREE.Group(), leg = mat('#1E1F24', { rough: 0.5 });
    const MH = o.mount ?? 5.75; for (let i = 0; i < 3; i++) { const a = i / 3 * Math.PI * 2 + 0.5; const l = cyl(0.07, 0.07, MH + 0.2, leg, { seg: 8 }); l.position.set(Math.cos(a) * 0.75, MH / 2, Math.sin(a) * 0.75 + 0.3); l.rotation.set(Math.sin(a) * 0.18, 0, -Math.cos(a) * 0.18); G.add(l); }
    const head = new THREE.Group(); head.position.set(0, MH, 0); G.add(head);
    const tube = cyl(0.42, 0.34, 4.4, mat(c, { rough: 0.35, metal: 0.1 })); tube.rotation.x = Math.PI / 2; head.add(tube);
    for (const z of [-1.4, 1.5]) { const r = cyl(0.47, 0.47, 0.28, mat('#C9A227', { metal: 0.7, rough: 0.3 })); r.rotation.x = Math.PI / 2; r.position.z = z; head.add(r); }
    const ep = cyl(0.18, 0.18, 0.6, leg); ep.rotation.x = Math.PI / 2; ep.position.z = -2.45; head.add(ep);
    const finder = cyl(0.1, 0.1, 1.4, leg); finder.rotation.x = Math.PI / 2; finder.position.set(0.0, 0.55, -0.2); head.add(finder);
    head.rotation.x = -(o.tilt ?? 32) * DEG; G.userData.eyepiece = new THREE.Vector3(0, MH - 1.27, -2.03);
    return G;
  },
  phone: (o = {}) => {
    const G = new THREE.Group(); const body = rbox(0.62, 1.2, 0.08, mat(o.color || '#1D1F25', { rough: 0.35 }), { r: 0.06 }); G.add(body);
    const scr = new THREE.Mesh(new THREE.PlaneGeometry(0.54, 1.1), new THREE.MeshBasicMaterial({ map: screenTex(o.screen || {}), toneMapped: false }));
    scr.position.z = 0.045; G.add(scr); G.userData.centerY = 0; return G;
  },
  big_screen: (o = {}) => { // giant phone for insert shots (fills frame), standing on its edge
    const G = new THREE.Group(); const body = rbox(3.2, 6.2, 0.3, mat('#E9EAEE', { rough: 0.3 }), { r: 0.3 }); body.position.y = 3.1; G.add(body);
    const scr = new THREE.Mesh(new THREE.PlaneGeometry(2.95, 5.9), new THREE.MeshBasicMaterial({ map: screenTex(o.screen || {}), toneMapped: false }));
    scr.position.set(0, 3.1, 0.16); G.add(scr); G.userData.centerY = 3.1; return G;
  },
  sports_car: (o = {}) => {
    const c = o.color || '#E3B33A', metal = o.metallic ?? (c.toLowerCase() === '#e3b33a' || o.gold) ? 0.9 : 0.35;
    const G = new THREE.Group(), bm = mat(c, { metal, rough: 0.25 });
    const body = rbox(3.4, 1.0, 7.0, bm, { r: 0.35 }); body.position.y = 1.0; G.add(body);
    const nose = rbox(3.2, 0.5, 2.0, bm, { r: 0.22 }); nose.position.set(0, 1.45, 2.3); nose.rotation.x = 0.12; G.add(nose);
    const cab = rbox(2.8, 0.9, 2.8, mat('#1B2230', { metal: 0.6, rough: 0.1 }), { r: 0.3 }); cab.position.set(0, 1.85, -0.5); cab.rotation.x = -0.08; G.add(cab);
    const wm = mat('#141518', { rough: 0.6 }), rim = o.rims === 'gold' || metal > 0.8 ? GOLD() : CHROME();
    for (const [x, z] of [[-1.55, 2.2], [1.55, 2.2], [-1.55, -2.3], [1.55, -2.3]]) {
      const w = cyl(0.78, 0.78, 0.55, wm, { seg: 24 }); w.rotation.z = Math.PI / 2; w.position.set(x, 0.78, z); G.add(w);
      const r = cyl(0.45, 0.45, 0.58, rim, { seg: 6 }); r.rotation.z = Math.PI / 2; r.position.set(x, 0.78, z); G.add(r);
    }
    const hl = mat('#FFFFFF', { emissive: '#FFF6DA', ei: 3 });
    for (const x of [-1.1, 1.1]) { const l = rbox(0.9, 0.16, 0.12, hl); l.position.set(x, 1.35, 3.48); l.rotation.y = x > 0 ? -0.15 : 0.15; G.add(l); }
    const tl = mat('#FF2A2A', { emissive: '#FF2A2A', ei: 2 }); const t = rbox(2.8, 0.14, 0.1, tl); t.position.set(0, 1.35, -3.5); G.add(t);
    G.userData.seat = new THREE.Vector3(0, 1.0, -0.6); return G;
  },
  car: (o = {}) => { // everyday hatchback
    const c = o.color || '#E8C94A', G = new THREE.Group(), bm = mat(c, { rough: 0.4, metal: 0.2 });
    const body = rbox(3.0, 1.4, 5.6, bm, { r: 0.3 }); body.position.y = 1.2; G.add(body);
    const cab = rbox(2.8, 1.3, 3.0, bm, { r: 0.3 }); cab.position.set(0, 2.4, -0.4); G.add(cab);
    for (const [x, z] of [[-1.42, 0.8], [1.42, 0.8], [-1.42, -1.6], [1.42, -1.6]]) { const win = box(0.04, 0.9, 1.2, mat('#2B3A55', { rough: 0.1, metal: 0.5 })); win.position.set(x, 2.45, z * 0.6 - 0.2); G.add(win); }
    const ws = box(2.5, 0.9, 0.04, mat('#2B3A55', { rough: 0.1, metal: 0.5 })); ws.position.set(0, 2.45, 1.12); ws.rotation.x = -0.25; G.add(ws);
    const wm = mat('#141518', { rough: 0.6 });
    for (const [x, z] of [[-1.4, 1.8], [1.4, 1.8], [-1.4, -1.8], [1.4, -1.8]]) { const w = cyl(0.62, 0.62, 0.5, wm, { seg: 20 }); w.rotation.z = Math.PI / 2; w.position.set(x, 0.62, z); G.add(w); }
    const hl = mat('#FFFFFF', { emissive: '#FFF6DA', ei: 1.5 }); for (const x of [-1.0, 1.0]) { const l = rbox(0.6, 0.3, 0.1, hl); l.position.set(x, 1.4, 2.82); G.add(l); }
    return G;
  },
  coin: (o = {}) => { const k = { gold: '#E3B33A', silver: '#C9CED6', copper: '#B8703A' }[o.metal || 'gold'] || o.color; const c = cyl(0.28, 0.28, 0.06, mat(k, { metal: 0.9, rough: 0.3 }), { seg: 24 }); c.position.y = 0.03; return grp(c); },
  coins: (o = {}) => { const G = new THREE.Group(); let s = 3; const R = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
    const ms = ['#E3B33A', '#C9CED6', '#B8703A', '#5E8AC9', '#6B4A33'].map(c => mat(c, { metal: 0.7, rough: 0.35 }));
    for (let i = 0; i < (o.count || 60); i++) { const c = cyl(0.26, 0.26, 0.05, ms[Math.floor(R() * ms.length)], { seg: 20 }); c.position.set((R() - 0.5) * (o.spread || 5), 0.03 + R() * 0.02, (R() - 0.5) * (o.spread || 5)); c.rotation.set((R() - 0.5) * 0.2, 0, (R() - 0.5) * 0.2); G.add(c); }
    for (let k = 0; k < 4; k++) { const x = (R() - 0.5) * 4, z = (R() - 0.5) * 4; for (let j = 0; j < 5; j++) { const c = cyl(0.26, 0.26, 0.05, ms[k % 3], { seg: 20 }); c.position.set(x, 0.03 + j * 0.055, z); G.add(c); } }
    return G; },
  money_stack: (o = {}) => { const G = new THREE.Group(); const m = mat('#5DAA5B', { rough: 0.8 }), band = mat('#F2EEDC');
    for (let i = 0; i < (o.count || 3); i++) { const s = rbox(1.6, 0.6, 0.8, m, { r: 0.04 }); s.position.set((i - (o.count || 3) / 2 + 0.5) * 1.7, 0.3, 0); G.add(s); const b = box(0.3, 0.62, 0.82, band); b.position.copy(s.position); G.add(b); }
    return G; },
  treasure_chest: (o = {}) => { const G = new THREE.Group(); const w = mat('#8A5A2B'), g = GOLD();
    const b = rbox(2.4, 1.3, 1.5, w); b.position.y = 0.65; G.add(b); const lid = rbox(2.45, 0.6, 1.55, w, { r: 0.25 }); lid.position.set(0, 1.55, o.open ? -0.5 : 0); lid.rotation.x = o.open ? -1.1 : 0; G.add(lid);
    for (const x of [-1.0, 1.0]) { const s = box(0.18, 1.35, 1.55, g); s.position.set(x, 0.68, 0); G.add(s); }
    if (o.open) for (let i = 0; i < 14; i++) { const c = cyl(0.22, 0.22, 0.05, g, { seg: 16 }); c.position.set((Math.random() - 0.5) * 2, 1.3 + Math.random() * 0.2, (Math.random() - 0.5) * 1.2); G.add(c); }
    return G; },
  lottery_ticket: (o = {}) => { const t = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 0.55), new THREE.MeshStandardMaterial({ map: canvasTex('ticket', 256, 160, (g, W, H) => { g.fillStyle = '#F7E36A'; g.fillRect(0, 0, W, H); g.fillStyle = '#E2453A'; g.fillRect(0, 0, W, H * 0.25); g.fillStyle = '#FFF'; g.font = '800 30px Outfit'; g.textAlign = 'center'; g.fillText('LOTTO', W / 2, H * 0.19); g.fillStyle = '#333'; g.font = '700 26px Inter'; g.fillText('07 12 23 31 44', W / 2, H * 0.6); g.fillStyle = '#B9B9B9'; g.fillRect(W * 0.1, H * 0.72, W * 0.8, H * 0.18); }), side: THREE.DoubleSide, roughness: 0.6 })); return grp(t); },
  magnifying_glass: () => { const G = new THREE.Group(); const r = mesh(torusGeo(0.5, 0.08, 10, 28), mat('#2A2C33')); G.add(r); const l = new THREE.Mesh(new THREE.CircleGeometry(0.48, 28), GLASS('#CFE6FF', 0.4)); G.add(l); const h = cyl(0.09, 0.09, 1.2, mat('#7A4A26'), { seg: 10 }); h.position.y = -1.1; G.add(h); return G; },
  cocktail: (o = {}) => { const G = new THREE.Group(); const glass = cyl(0.55, 0.45, 2.2, GLASS('#FFFFFF', 0.55), { seg: 24 }); glass.position.y = 1.1; G.add(glass);
    const liq = cyl(0.5, 0.42, 1.7, mat(o.liquid || '#F6F2EA', { rough: 0.2 }), { seg: 24 }); liq.position.y = 0.95; G.add(liq);
    const sl = cyl(0.42, 0.42, 0.1, mat('#F29A1F'), { seg: 24 }); sl.rotation.x = Math.PI / 2; sl.position.set(0.45, 2.15, 0.1); sl.scale.set(1, 1, 1); G.add(sl);
    const st = cyl(0.05, 0.05, 1.6, mat('#D63A8F'), { seg: 8 }); st.position.set(-0.15, 2.4, 0); st.rotation.z = 0.25; G.add(st);
    const um = mesh(coneGeo(0.55, 0.3, 10), mat('#2FA3E8')); um.position.set(-0.4, 3.2, 0); um.rotation.z = 0.4; G.add(um); return G; },
  juice_glass: (o = {}) => { const G = new THREE.Group(); const glass = cyl(0.5, 0.45, 1.8, GLASS('#FFFFFF', 0.5), { seg: 24 }); glass.position.y = 0.9; G.add(glass); const liq = cyl(0.46, 0.42, 1.5, mat(o.liquid || '#F4A21E', { rough: 0.25 }), { seg: 24 }); liq.position.y = 0.78; G.add(liq); return G; },
  mug: (o = {}) => { const G = new THREE.Group(); const m = cyl(0.4, 0.4, 0.8, mat(o.color || '#FFFFFF'), { seg: 20 }); m.position.y = 0.4; G.add(m); const h = mesh(torusGeo(0.22, 0.06, 8, 16), mat(o.color || '#FFFFFF')); h.position.set(0.45, 0.42, 0); h.rotation.y = 0; G.add(h); return G; },
  bucket: (o = {}) => { const G = new THREE.Group(); const b = cyl(0.75, 0.6, 1.2, mat(o.color || '#2E7BE6', { rough: 0.4 }), { seg: 24 }); b.position.y = 0.6; G.add(b); const w = cyl(0.68, 0.68, 0.05, mat('#BFE6FF', { rough: 0.1 }), { seg: 24 }); w.position.y = 1.1; G.add(w); const h = mesh(torusGeo(0.72, 0.04, 6, 24, Math.PI), mat('#C9CED6', { metal: 0.6 })); h.position.y = 1.2; G.add(h); return G; },
  mop: () => { const G = new THREE.Group(); const p = cyl(0.06, 0.06, 4.5, mat('#C9A227'), { seg: 8 }); p.position.y = 2.6; G.add(p); const h = rbox(1.0, 0.4, 0.5, mat('#EDEDED', { rough: 1 })); h.position.y = 0.25; G.add(h); return G; },
  broom: () => { const G = new THREE.Group(); const p = cyl(0.06, 0.06, 4.0, mat('#8A5A2B'), { seg: 8 }); p.position.y = 2.4; G.add(p); const h = rbox(0.9, 0.7, 0.3, mat('#D9B65A', { rough: 1 })); h.position.y = 0.35; G.add(h); return G; },
  shovel: () => { const G = new THREE.Group(); const p = cyl(0.07, 0.07, 3.4, mat('#8A5A2B'), { seg: 8 }); p.position.y = 2.2; G.add(p); const b = rbox(0.8, 0.9, 0.08, mat('#9AA1AB', { metal: 0.7, rough: 0.3 })); b.position.y = 0.45; G.add(b); return G; },
  metal_detector: () => { const G = new THREE.Group(); const p = cyl(0.05, 0.05, 3.6, mat('#2A2C33'), { seg: 8 }); p.position.set(0, 1.9, 0.6); p.rotation.x = 0.35; G.add(p); const d = cyl(0.55, 0.55, 0.1, mat('#2A2C33'), { seg: 24 }); d.position.set(0, 0.15, 1.2); G.add(d); return G; },
  watch: (o = {}) => { const G = new THREE.Group(); const band = rbox(0.9, 1.6, 0.5, mat('#C9A227', { metal: 0.9, rough: 0.3 }), { r: 0.1 }); G.add(band);
    const face = cyl(0.55, 0.55, 0.16, mat('#EEF3FA', { rough: 0.15, metal: 0.2 }), { seg: 32 }); face.rotation.x = Math.PI / 2; face.position.z = 0.3; G.add(face);
    const dm = mat('#FFFFFF', { emissive: '#DDEEFF', ei: 0.6, rough: 0.05, metal: 0.3 });
    for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2; const d = mesh(sphGeo(0.08, 8, 6), dm); d.position.set(Math.cos(a) * 0.58, Math.sin(a) * 0.58, 0.36); G.add(d); }
    G.userData.sparkle = true; return G; },
  book: (o = {}) => { const b = rbox(1.0, 0.25, 1.4, mat(o.color || '#2F6FD6'), { r: 0.04 }); b.position.y = 0.125; const p = box(0.92, 0.2, 1.36, mat('#F4F1E8')); p.position.set(0.05, 0.125, 0); return grp(b, p); },
  laptop: (o = {}) => { const G = new THREE.Group(); const base = rbox(2.0, 0.1, 1.4, mat('#C9CED6', { metal: 0.6, rough: 0.3 })); base.position.y = 0.05; G.add(base);
    const lid = new THREE.Group(); lid.position.set(0, 0.1, -0.7); lid.rotation.x = -0.25; const l = rbox(2.0, 1.35, 0.07, mat('#C9CED6', { metal: 0.6, rough: 0.3 })); l.position.y = 0.675; lid.add(l);
    const s = new THREE.Mesh(new THREE.PlaneGeometry(1.85, 1.2), new THREE.MeshBasicMaterial({ map: screenTex(o.screen || { kind: 'card', title: '', value: '' }), toneMapped: false })); s.position.set(0, 0.675, 0.04); lid.add(s); G.add(lid); return G; },
  desk: (o = {}) => { const G = new THREE.Group(); const top = rbox(4.2, 0.22, 2.4, mat(o.color || '#8A5A3B'), { r: 0.04 }); top.position.y = 2.6; G.add(top);
    for (const [x, z] of [[-1.9, -1.0], [1.9, -1.0], [-1.9, 1.0], [1.9, 1.0]]) { const l = box(0.18, 2.5, 0.18, mat('#2A2C33')); l.position.set(x, 1.25, z); G.add(l); } G.userData.surface = 2.71; return G; },
  table: (o = {}) => { const G = PROPS.desk(o); return G; },
  chair: (o = {}) => { const G = new THREE.Group(); const c = mat(o.color || '#3FBF7A');
    const seat = rbox(2.0, 0.2, 2.0, c); seat.position.y = 1.0; G.add(seat); const back = rbox(2.0, 2.0, 0.2, c); back.position.set(0, 2.0, -0.95); G.add(back);
    for (const [x, z] of [[-0.85, -0.85], [0.85, -0.85], [-0.85, 0.85], [0.85, 0.85]]) { const l = box(0.12, 1.0, 0.12, mat('#2A2C33')); l.position.set(x, 0.5, z); G.add(l); } G.userData.seat = 1.1; return G; },
  bed: (o = {}) => { const G = new THREE.Group();
    // o.color tints the frame; a gold colour (or o.gold) makes a solid-gold bed: frame, pillow and blanket
    const gold = o.gold || ['#d9a92b', '#e3b33a', 'gold'].includes(String(o.color || '').toLowerCase());
    const frame = () => gold ? GOLD() : mat(o.frame || o.color || '#F2F2F2');
    const fr = rbox(4.6, 1.0, 7.2, frame(), { r: 0.15 }); fr.position.y = 0.5; G.add(fr);
    const mt = rbox(4.3, 0.6, 6.9, mat(gold ? '#F3D27A' : '#FFFFFF'), { r: 0.2 }); mt.position.y = 1.25; G.add(mt);
    const bl = rbox(4.4, 0.35, 4.4, gold ? mat('#E8C24A', { metal: 0.7, rough: 0.3 }) : mat(o.blanket || '#1FA7A0'), { r: 0.15 }); bl.position.set(0, 1.55, 1.2); G.add(bl);
    const pl = rbox(3.0, 0.5, 1.2, gold ? GOLD() : mat('#FFFFFF'), { r: 0.22 }); pl.position.set(0, 1.75, -2.6); G.add(pl);
    const hb = rbox(4.6, 2.6, 0.4, frame(), { r: 0.15 }); hb.position.set(0, 1.3, -3.6); G.add(hb); G.userData.seat = 1.6; return G; },
  sofa: (o = {}) => { const G = new THREE.Group(); const c = mat(o.color || '#5B7BD6'); const b = rbox(6, 1.2, 2.4, c); b.position.y = 0.9; G.add(b); const bk = rbox(6, 2.0, 0.7, c); bk.position.set(0, 2.0, -0.85); G.add(bk);
    for (const x of [-2.85, 2.85]) { const a = rbox(0.7, 1.6, 2.4, c); a.position.set(x, 1.3, 0); G.add(a); } G.userData.seat = 1.5; return G; },
  lounge_chair: (o = {}) => { const G = new THREE.Group(); const c = mat(o.color || '#F4F4F2'); const b = rbox(2.4, 0.8, 5.5, c, { r: 0.2 }); b.position.set(0, 0.6, 0.6); G.add(b);
    const bk = rbox(2.4, 0.5, 2.6, c, { r: 0.2 }); bk.position.set(0, 1.7, -2.0); bk.rotation.x = 0.75; G.add(bk); G.userData.seat = 1.0; return G; },
  tv: (o = {}) => { const G = new THREE.Group(); const f = rbox(5.2, 3.1, 0.25, mat('#16181D', { rough: 0.3 })); f.position.y = 4; G.add(f);
    const s = new THREE.Mesh(new THREE.PlaneGeometry(4.9, 2.8), new THREE.MeshBasicMaterial({ map: screenTex(o.screen || { kind: 'card', title: '', value: '' }), toneMapped: false })); s.position.set(0, 4, 0.14); G.add(s); return G; },
  lamp: (o = {}) => { const G = new THREE.Group(); const p = cyl(0.08, 0.08, 3.6, mat('#2A2C33'), { seg: 8 }); p.position.y = 1.8; G.add(p); const sh = cyl(0.45, 0.8, 0.9, mat('#F4EBD0', { emissive: '#FFE9B0', ei: o.on ? 1.2 : 0.2 }), { seg: 20 }); sh.position.y = 3.8; G.add(sh); return G; },
  plant: () => { const G = new THREE.Group(); const p = cyl(0.55, 0.45, 1.0, mat('#C8643B'), { seg: 16 }); p.position.y = 0.5; G.add(p); const lm = mat('#3E9A45', { flat: true }); for (let i = 0; i < 4; i++) { const b = mesh(sphGeo(0.55, 7, 5), lm); b.position.set((i % 2 - 0.5) * 0.5, 1.4 + i * 0.25, ((i >> 1) - 0.5) * 0.5); G.add(b); } return G; },
  tree: (o = {}) => blobTree(o.scale || 1, o.leaf || '#3F9B3A'),
  palm: (o = {}) => palmTree(o.scale || 1),
  bench: () => { const G = new THREE.Group(); const w = mat('#9A5A33'); for (const y of [1.0]) { const s = rbox(4, 0.18, 1.2, w); s.position.y = y; G.add(s); } const b = rbox(4, 1.0, 0.18, w); b.position.set(0, 1.7, -0.55); G.add(b); for (const x of [-1.7, 1.7]) { const l = box(0.15, 1.0, 1.2, mat('#2A2C33')); l.position.set(x, 0.5, 0); G.add(l); } G.userData.seat = 1.1; return G; },
  trophy: () => { const G = new THREE.Group(); const g = GOLD(); const b = rbox(1.0, 0.4, 1.0, mat('#3A2A1E')); b.position.y = 0.2; G.add(b); const s = cyl(0.12, 0.12, 0.8, g); s.position.y = 0.8; G.add(s); const c = cyl(0.7, 0.3, 1.1, g, { seg: 24 }); c.position.y = 1.7; G.add(c); return G; },
  gift: (o = {}) => { const G = new THREE.Group(); const b = rbox(1.4, 1.4, 1.4, mat(o.color || '#E2453A'), { r: 0.06 }); b.position.y = 0.7; G.add(b); const r1 = box(0.25, 1.42, 1.42, mat('#F2C230')); r1.position.y = 0.7; G.add(r1); const r2 = box(1.42, 1.42, 0.25, mat('#F2C230')); r2.position.y = 0.7; G.add(r2); return G; },
  pizza: () => { const G = new THREE.Group(); const b = cyl(1.2, 1.2, 0.12, mat('#E8B04A'), { seg: 32 }); b.position.y = 0.06; G.add(b); const s = cyl(1.05, 1.05, 0.13, mat('#D9452F'), { seg: 32 }); s.position.y = 0.08; G.add(s); for (let i = 0; i < 7; i++) { const p = cyl(0.16, 0.16, 0.14, mat('#9E2A22'), { seg: 12 }); const a = i / 7 * 6.28; p.position.set(Math.cos(a) * 0.6, 0.1, Math.sin(a) * 0.6); G.add(p); } return G; },
  burger: () => { const G = new THREE.Group(); const layers = [['#D99A4E', 0.35, 1.0], ['#6B3A22', 0.3, 1.05], ['#F2C230', 0.08, 1.1], ['#4FA63A', 0.1, 1.15], ['#D99A4E', 0.5, 1.0]]; let y = 0; for (const [c, h, r] of layers) { const m = cyl(r, r, h, mat(c), { seg: 24 }); m.position.y = y + h / 2; y += h; G.add(m); } return G; },
  cake: () => { const G = new THREE.Group(); const b = cyl(1.2, 1.2, 1.0, mat('#F7D6E0'), { seg: 32 }); b.position.y = 0.5; G.add(b); const t = cyl(0.9, 0.9, 0.7, mat('#F7F0F3'), { seg: 32 }); t.position.y = 1.35; G.add(t); for (let i = 0; i < 5; i++) { const c = cyl(0.05, 0.05, 0.5, mat('#5BB4F0'), { seg: 6 }); const a = i / 5 * 6.28; c.position.set(Math.cos(a) * 0.5, 1.95, Math.sin(a) * 0.5); G.add(c); } return G; },
  briefcase: () => { const G = new THREE.Group(); const b = rbox(1.8, 1.3, 0.5, mat('#4A2E1E'), { r: 0.08 }); b.position.y = 0.65; G.add(b); const h = mesh(torusGeo(0.3, 0.06, 6, 16, Math.PI), mat('#2A1A10')); h.position.y = 1.3; G.add(h); return G; },
  crate: (o = {}) => { const b = rbox(2, 2, 2, mat(o.color || '#B5864E'), { r: 0.05 }); b.position.y = 1; return grp(b); },
  umbrella: (o = {}) => { const G = new THREE.Group(); const p = cyl(0.08, 0.08, 5, mat('#E8E8E8'), { seg: 8 }); p.position.y = 2.5; G.add(p); const c = mesh(coneGeo(3.4, 1.0, 16), mat(o.color || '#F4F4F2')); c.position.y = 5.2; G.add(c); return G; },
  rocket: (o = {}) => { const G = new THREE.Group(); const b = cyl(0.8, 0.8, 4, mat(o.color || '#F2F2F2'), { seg: 20 }); b.position.y = 2.5; G.add(b); const n = mesh(coneGeo(0.8, 1.6, 20), mat('#E2453A')); n.position.y = 5.3; G.add(n); for (let i = 0; i < 3; i++) { const f = rbox(0.12, 1.4, 1.0, mat('#E2453A')); const a = i / 3 * 6.28; f.position.set(Math.cos(a) * 0.85, 0.9, Math.sin(a) * 0.85); f.rotation.y = -a; G.add(f); } return G; },
  sign: (o = {}) => { const G = new THREE.Group(); const w = o.width || 6, h = o.height || 1.8;
    const p = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ map: signTex(o.text || 'SIGN', o.bg || '#E23B3B', o.fg || '#FFFFFF', 512, Math.round(512 * h / w)), roughness: 0.6, emissive: new THREE.Color('#FFFFFF'), emissiveMap: signTex(o.text || 'SIGN', o.bg || '#E23B3B', o.fg || '#FFFFFF', 512, Math.round(512 * h / w)), emissiveIntensity: o.glow ?? 0.25 }));
    p.position.y = o.y ?? h / 2; G.add(p); const back = box(w + 0.1, h + 0.1, 0.12, mat(shade(o.bg || '#E23B3B', -0.2))); back.position.set(0, p.position.y, -0.07); G.add(back); return G; },
  yacht: (o = {}) => { const G = new THREE.Group(); const w = mat('#F6F7F9', { rough: 0.35 }), d = mat('#1D2533', { rough: 0.1, metal: 0.5 });
    const hull = rbox(7, 2.6, 22, w, { r: 0.8 }); hull.position.y = 1.3; G.add(hull); const bow = mesh(prismGeo(7, 2.6, 7), w); bow.rotation.set(Math.PI / 2, 0, 0); bow.position.set(0, 1.3, 11); G.add(bow);
    const l2 = rbox(6, 2.2, 15, w, { r: 0.4 }); l2.position.set(0, 3.6, -2); G.add(l2); const win2 = box(6.05, 0.9, 13, d); win2.position.set(0, 3.7, -2); G.add(win2);
    const l3 = rbox(4.6, 1.8, 9, w, { r: 0.4 }); l3.position.set(0, 5.5, -3.5); G.add(l3); const win3 = box(4.65, 0.8, 8, d); win3.position.set(0, 5.6, -3.5); G.add(win3);
    const deck = box(5.6, 0.12, 7, mat('#9A5A33')); deck.position.set(0, 4.75, 7.2); G.add(deck); const stripe = box(7.05, 0.3, 20, mat('#9A5A33')); stripe.position.set(0, 0.6, 0); G.add(stripe);
    G.userData.seat = new THREE.Vector3(0, 6.4, -1); return G; },
  fire: (o = {}) => { const G = new THREE.Group(); const s = o.scale || 1; const ms = [mat('#FF6A00', { emissive: '#FF5A00', ei: 3 }), mat('#FFC21A', { emissive: '#FFB000', ei: 3.5 })];
    const flames = []; for (let i = 0; i < 7; i++) { const f = mesh(coneGeo(0.6 * s, 2.2 * s, 7), ms[i % 2], { cast: false }); f.position.set((Math.random() - 0.5) * 1.6 * s, 1.0 * s, (Math.random() - 0.5) * 1.6 * s); G.add(f); flames.push(f); }
    const L = new THREE.PointLight('#FF8A2A', 30 * s, 18 * s, 2); L.position.y = 2 * s; G.add(L);
    G.userData.update = t => { flames.forEach((f, i) => { const k = 0.75 + 0.35 * Math.sin(t * 13 + i * 1.7); f.scale.set(k, 0.8 + 0.45 * Math.sin(t * 9 + i), k); }); L.intensity = (26 + 8 * Math.sin(t * 17)) * s; };
    return G; },
  clock: () => { const G = new THREE.Group(); const f = cyl(1.2, 1.2, 0.2, mat('#FFFFFF'), { seg: 32 }); f.rotation.x = Math.PI / 2; G.add(f); const r = mesh(torusGeo(1.2, 0.1, 8, 32), mat('#2A2C33')); G.add(r);
    const h1 = box(0.08, 0.7, 0.05, mat('#2A2C33')); h1.position.set(0, 0.3, 0.12); G.add(h1); const h2 = box(0.06, 0.95, 0.05, mat('#2A2C33')); h2.position.set(0.3, 0, 0.13); h2.rotation.z = -1.2; G.add(h2); G.position.y = 1.2; return grp(G); },
  door: (o = {}) => { const G = new THREE.Group(); const d = rbox(2.6, 5.4, 0.25, mat(o.color || '#7A4A2B')); d.position.y = 2.7; G.add(d); const k = sph(0.13, GOLD()); k.position.set(0.95, 2.7, 0.2); G.add(k); return G; },
  fence: (o = {}) => { const G = new THREE.Group(); const w = mat(o.color || '#E9E2D3'); const n = o.length || 10; for (let i = 0; i < n; i++) { const p = rbox(0.5, 2.6, 0.2, w); p.position.set(i * 0.8 - n * 0.4, 1.3, 0); G.add(p); } const r = box(n * 0.8, 0.25, 0.15, w); r.position.set(-0.4, 1.9, -0.15); G.add(r); return G; },
  sparkle: () => sparkleGroup(1),
};
export const PROP_NAMES = Object.keys(PROPS);

// floating 4-point sparkles (diamonds, magic, money)
export function sparkleGroup(scale = 1) {
  const G = new THREE.Group(); const tex = canvasTex('sparkle', 64, 64, (g, W, H) => { const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.2, 'rgba(255,255,255,0.8)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.beginPath(); g.moveTo(32, 0); g.lineTo(37, 27); g.lineTo(64, 32); g.lineTo(37, 37); g.lineTo(32, 64); g.lineTo(27, 37); g.lineTo(0, 32); g.lineTo(27, 27); g.fill(); });
  const sm = new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false, toneMapped: false });
  const sp = []; for (let i = 0; i < 6; i++) { const s = new THREE.Sprite(sm); s.position.set((Math.random() - 0.5) * 2 * scale, (Math.random() - 0.3) * 1.5 * scale, (Math.random()) * 0.6 * scale); G.add(s); sp.push([s, Math.random() * 6]); }
  G.userData.update = t => sp.forEach(([s, ph]) => { const k = Math.max(0, Math.sin(t * 4 + ph)) * 0.55 * scale; s.scale.set(k, k, k); });
  return G;
}

// Kitbash: build a prop from an LLM-supplied list of primitive parts.
// part: {shape: box|rbox|cyl|cone|sphere|torus|plane|sign, size:[...], pos:[x,y,z], rot:[deg...], color, metal, rough, emissive, text}
export function kitbash(def = {}) {
  const G = new THREE.Group();
  for (const p of def.parts || []) {
    const s = p.size || [1, 1, 1], c = p.color || '#CCCCCC';
    const m = mat(c, { metal: p.metal ?? 0, rough: p.rough ?? 0.7, emissive: p.emissive, ei: p.emissive ? 1.5 : undefined });
    let o;
    switch (p.shape) {
      case 'box': o = box(s[0], s[1], s[2], m); break;
      case 'cyl': case 'cylinder': o = cyl(s[0], s[1] ?? s[0], s[2] ?? 1, m, { seg: 24 }); break;
      case 'cone': o = mesh(coneGeo(s[0], s[1] ?? 1, 20), m); break;
      case 'sphere': o = sph(s[0], m); break;
      case 'torus': o = mesh(torusGeo(s[0], s[1] ?? 0.1, 10, 28), m); break;
      case 'plane': o = new THREE.Mesh(new THREE.PlaneGeometry(s[0], s[1]), mat(c, { side: THREE.DoubleSide })); break;
      case 'sign': o = PROPS.sign({ text: p.text, bg: c, fg: p.text_color || '#FFFFFF', width: s[0], height: s[1], y: 0 }); break;
      default: o = rbox(s[0], s[1], s[2], m, { r: Math.min(...s) * 0.12 });
    }
    const r = p.rot || [0, 0, 0];
    at(o, ...(p.pos || [0, 0, 0]), r[0] * DEG, r[1] * DEG, r[2] * DEG); G.add(o);
  }
  if (def.scale) G.scale.setScalar(def.scale);
  return G;
}

export function buildProp(name, opts = {}, defs = {}) {
  if (defs[name]) return kitbash(defs[name]);
  if (PROPS[name]) return PROPS[name](opts);
  console.warn('unknown prop', name); return kitbash({ parts: [{ shape: 'rbox', size: [1, 1, 1], pos: [0, 0.5, 0], color: '#E2453A' }] });
}
