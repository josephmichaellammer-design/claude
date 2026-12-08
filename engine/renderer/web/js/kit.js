// Shared geometry/material helpers. Everything in the world is assembled from these primitives,
// which is what gives the series its consistent "blocky toy" look.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

const matCache = new Map();
export function mat(color = '#FFFFFF', o = {}) {
  const key = JSON.stringify([color, o.rough, o.metal, o.emissive, o.ei, o.map?.uuid, o.transparent, o.opacity, o.side, o.flat, o.vc, o.env]);
  if (matCache.has(key)) return matCache.get(key);
  const m = new THREE.MeshStandardMaterial({
    color: new THREE.Color(color), roughness: o.rough ?? 0.78, metalness: o.metal ?? 0,
    map: o.map || null, transparent: !!o.transparent, opacity: o.opacity ?? 1,
    side: o.side ?? THREE.FrontSide, flatShading: !!o.flat, vertexColors: !!o.vc,
  });
  if (o.emissive) { m.emissive = new THREE.Color(o.emissive); m.emissiveIntensity = o.ei ?? 1; }
  if (o.env != null) m.envMapIntensity = o.env;
  matCache.set(key, m);
  return m;
}
const geoCache = new Map();
function g(key, make) { if (!geoCache.has(key)) geoCache.set(key, make()); return geoCache.get(key); }
export function rboxGeo(w, h, d, r = 0.08, seg = 2) { return g(`rb:${w}:${h}:${d}:${r}:${seg}`, () => new RoundedBoxGeometry(w, h, d, seg, Math.min(r, w / 2, h / 2, d / 2))); }
export function boxGeo(w, h, d) { return g(`b:${w}:${h}:${d}`, () => new THREE.BoxGeometry(w, h, d)); }
export function cylGeo(rt, rb, h, s = 20) { return g(`c:${rt}:${rb}:${h}:${s}`, () => new THREE.CylinderGeometry(rt, rb, h, s)); }
export function sphGeo(r, ws = 20, hs = 14) { return g(`s:${r}:${ws}:${hs}`, () => new THREE.SphereGeometry(r, ws, hs)); }
export function icoGeo(r, d = 1) { return g(`i:${r}:${d}`, () => new THREE.IcosahedronGeometry(r, d)); }
export function coneGeo(r, h, s = 16) { return g(`k:${r}:${h}:${s}`, () => new THREE.ConeGeometry(r, h, s)); }
export function torusGeo(r, t, rs = 10, ts = 28) { return g(`t:${r}:${t}:${rs}:${ts}`, () => new THREE.TorusGeometry(r, t, rs, ts)); }
export function prismGeo(w, h, d) { // triangular roof prism, ridge along X
  return g(`p:${w}:${h}:${d}`, () => {
    const s = new THREE.Shape(); s.moveTo(-d / 2, 0); s.lineTo(d / 2, 0); s.lineTo(0, h); s.closePath();
    const geo = new THREE.ExtrudeGeometry(s, { depth: w, bevelEnabled: false }); geo.translate(0, 0, -w / 2); geo.rotateY(Math.PI / 2); return geo;
  });
}

export function mesh(geo, material, { cast = true, receive = true } = {}) {
  const m = new THREE.Mesh(geo, material); m.castShadow = cast; m.receiveShadow = receive; return m;
}
export function rbox(w, h, d, color, o = {}) { return mesh(rboxGeo(w, h, d, o.r ?? Math.min(0.08, w * 0.12, h * 0.12, d * 0.12)), Array.isArray(color) ? color : (color instanceof THREE.Material ? color : mat(color, o)), o); }
export function box(w, h, d, color, o = {}) { return mesh(boxGeo(w, h, d), color instanceof THREE.Material || Array.isArray(color) ? color : mat(color, o), o); }
export function cyl(rt, rb, h, color, o = {}) { return mesh(cylGeo(rt, rb, h, o.seg ?? 20), color instanceof THREE.Material ? color : mat(color, o), o); }
export function sph(r, color, o = {}) { return mesh(sphGeo(r, o.ws ?? 20, o.hs ?? 14), color instanceof THREE.Material ? color : mat(color, o), o); }
export function at(obj, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) { obj.position.set(x, y, z); obj.rotation.set(rx, ry, rz); return obj; }
export function grp(...children) { const G = new THREE.Group(); for (const c of children) if (c) G.add(c); return G; }
export const DEG = Math.PI / 180;

// A "blob" tree like the reference: lumpy sphere cluster on a short trunk.
export function blobTree(scale = 1, leaf = '#3F9B3A', trunk = '#7A5232', seed = 1) {
  const G = new THREE.Group();
  G.add(at(cyl(0.22 * scale, 0.3 * scale, 2.2 * scale, trunk, { seg: 8 }), 0, 1.1 * scale, 0));
  const lm = mat(leaf, { rough: 0.9, flat: true });
  let s = seed;
  const R = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
  for (let i = 0; i < 6; i++) {
    const r = (0.9 + R() * 0.6) * scale;
    const b = mesh(icoGeo(1, 1), lm); b.scale.setScalar(r);
    b.position.set((R() - 0.5) * 1.6 * scale, (2.6 + R() * 1.4) * scale, (R() - 0.5) * 1.6 * scale); G.add(b);
  }
  return G;
}
export function palmTree(scale = 1) {
  const G = new THREE.Group(); const tm = mat('#9C7A4E');
  for (let i = 0; i < 6; i++) { const seg = cyl(0.22 * scale, 0.26 * scale, 1.2 * scale, tm, { seg: 8 }); seg.position.set(i * 0.08 * scale, (0.6 + i * 1.15) * scale, 0); seg.rotation.z = -i * 0.03; G.add(seg); }
  const lm = mat('#3E9A45', { rough: 0.85 });
  for (let i = 0; i < 7; i++) {
    const leaf = rbox(3.2 * scale, 0.12 * scale, 0.8 * scale, lm); const a = i / 7 * Math.PI * 2;
    leaf.position.set(0.5 * scale + Math.cos(a) * 1.4 * scale, 7.1 * scale, Math.sin(a) * 1.4 * scale); leaf.rotation.set(0, -a, -0.45); G.add(leaf);
  }
  return G;
}
export function cloud(scale = 1) { // v2: big cumulus clusters (the references' puffy, sun-shaded, warm-white clouds)
  const G = new THREE.Group(); const m = mat('#FFF9F2', { rough: 1, emissive: '#FFE6CF', ei: 0.16 });
  const P = [[0, 0.2, 0, 1.5], [1.5, -0.1, 0.2, 1.15], [-1.55, -0.15, 0.1, 1.1], [2.8, -0.35, 0, 0.85], [-2.8, -0.4, 0.1, 0.8], [0.7, 1.15, -0.2, 1.05], [-0.8, 1.0, 0.25, 0.95], [0.1, 1.9, 0, 0.8],
    [1.9, 0.75, -0.3, 0.8], [-1.9, 0.6, -0.2, 0.75], [0.4, -0.3, 0.9, 1.0], [-0.6, -0.35, -0.9, 1.0]];
  for (const [x, y, z, r] of P) { const s = mesh(sphGeo(r * scale, 20, 14), m, { cast: false, receive: false }); s.position.set(x * scale, y * scale, z * scale); s.scale.y = 0.92; G.add(s); }
  const base = mesh(sphGeo(2.9 * scale, 24, 10), m, { cast: false, receive: false }); base.scale.set(1.25, 0.28, 0.6); base.position.y = -0.55 * scale; G.add(base);
  return G;
}
