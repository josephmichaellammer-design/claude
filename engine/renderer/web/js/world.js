// Environments ("sets"), lighting presets, sky features and weather.
// Convention: the stage (where actors stand) is at the origin; the default camera sits at +Z looking toward -Z,
// so every set dresses its background toward -Z.
import * as THREE from 'three';
import { mat, rbox, box, cyl, sph, mesh, at, grp, prismGeo, boxGeo, icoGeo, sphGeo, cylGeo, blobTree, palmTree, cloud, DEG } from './kit.js';
import * as TX from './textures.js';
import { PROPS, buildProp } from './props.js';
import { Avatar } from './characters.js';

// ---------------- lighting ----------------
export const LIGHTING = {
  day:      { sun: '#FFEBD2', sunI: 3.3, sunDir: [30, 55, 22], hemiSky: '#CFE4FF', hemiGround: '#A99F8E', hemiI: 1.05, sky: ['#3F7FD0', '#7FB2EC', '#D6E6F6'], fog: '#C9D3E2', fogNear: 90, fogFar: 520, exposure: 1.0 },
  overcast: { sun: '#E6EEF8', sunI: 1.4, sunDir: [10, 60, 20], hemiSky: '#C9D6E6', hemiGround: '#8C929C', hemiI: 1.5, sky: ['#7F93AE', '#A9B7CA', '#C6CFDB'], fog: '#AEB6C4', fogNear: 50, fogFar: 300, exposure: 1.0 },
  sunset:   { sun: '#FFB07A', sunI: 2.5, sunDir: [-45, 14, -30], hemiSky: '#9A86D8', hemiGround: '#7A5160', hemiI: 1.05, sky: ['#3B3D8F', '#B57BB8', '#FF9F63'], fog: '#C99AB2', fogNear: 60, fogFar: 380, exposure: 1.05 },
  night:    { sun: '#A9BEFF', sunI: 0.7, sunDir: [20, 45, 10], hemiSky: '#3A4C86', hemiGround: '#151A2A', hemiI: 0.6, sky: ['#040A1F', '#10204A', '#24366A'], fog: '#18213D', fogNear: 40, fogFar: 320, exposure: 1.1, stars: true, practicals: true },
  interior: { sun: '#FFE9CF', sunI: 1.7, sunDir: [-30, 40, 25], hemiSky: '#FFF4E6', hemiGround: '#B59878', hemiI: 1.0, sky: ['#7FB0E6', '#A9CBF0', '#DCE8F6'], fog: null, exposure: 1.02, gobo: '#FFD9A6', goboI: 4.2 },
  interior_night: { sun: '#8FA6FF', sunI: 0.5, sunDir: [-30, 40, 25], hemiSky: '#5A6CA8', hemiGround: '#1C2136', hemiI: 0.55, sky: ['#040A1F', '#10204A', '#24366A'], fog: null, exposure: 1.15, practicals: true, stars: true },
};

export class World {
  constructor(scene, renderer, quality) {
    this.scene = scene; this.renderer = renderer; this.q = quality;
    this.hemi = new THREE.HemisphereLight('#fff', '#888', 1); scene.add(this.hemi);
    this.sun = new THREE.DirectionalLight('#fff', 2.5); this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(quality.shadow_map, quality.shadow_map); this.sun.shadow.bias = -0.0004; this.sun.shadow.normalBias = 0.03;
    scene.add(this.sun); scene.add(this.sun.target);
    this.skyDome = new THREE.Mesh(new THREE.SphereGeometry(1400, 32, 16), new THREE.MeshBasicMaterial({ side: THREE.BackSide, fog: false, depthWrite: false }));
    this.skyDome.renderOrder = -10; scene.add(this.skyDome);
    this.stars = new THREE.Mesh(new THREE.SphereGeometry(1350, 32, 16), new THREE.MeshBasicMaterial({ map: TX.starTex(), side: THREE.BackSide, fog: false, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
    scene.add(this.stars);
    // sun-through-window light for interiors: a spot projecting a soft window-pane pattern (casts character shadows on the wall)
    this.gobo = new THREE.SpotLight('#FFD9A6', 0, 0, 0.5, 0.45, 0); this.gobo.castShadow = true;
    this.gobo.shadow.mapSize.set(1024, 1024); this.gobo.shadow.bias = -0.0006; this.gobo.shadow.normalBias = 0.04;
    this.gobo.map = TX.canvasTex('gobo:v2', 256, 256, (g, W, H) => { g.fillStyle = '#000'; g.fillRect(0, 0, W, H); g.filter = 'blur(5px)'; g.fillStyle = '#FFF';
      const m = 14, cw = (W - 2 * 40 - m) / 2, ch = (H - 2 * 30 - 2 * m) / 3; for (let c = 0; c < 2; c++) for (let r = 0; r < 3; r++) g.fillRect(40 + c * (cw + m), 30 + r * (ch + m), cw, ch); });
    scene.add(this.gobo); scene.add(this.gobo.target);
    this.setCache = new Map(); this.current = null; this.featureCache = new Map();
    this.weather = null;
  }
  applyLighting(name, focus = new THREE.Vector3(), set = null) {
    const L = LIGHTING[name] || LIGHTING.day; this.L = L;
    const gob = !!(L.gobo && set && set.interior && set.gobo !== false);
    this.gobo.visible = gob; this.gobo.intensity = gob ? L.goboI : 0;
    if (gob) { const gp = set.gobo || {}; const sx = gp.side ?? -1;
      this.gobo.color.set(L.gobo); this.gobo.position.set(focus.x + sx * 7.5, 9.6, focus.z + 4.5);
      this.gobo.target.position.set(focus.x - sx * 2.2, 2.6, Math.max(focus.z - 6.5, (set.backZ ?? -99) + 0.4)); this.gobo.target.updateMatrixWorld(); }
    this.hemi.color.set(L.hemiSky); this.hemi.groundColor.set(L.hemiGround); this.hemi.intensity = L.hemiI;
    this.sun.color.set(L.sun); this.sun.intensity = L.sunI;
    const d = new THREE.Vector3(...L.sunDir).normalize();
    this.sun.position.copy(focus).addScaledVector(d, 80); this.sun.target.position.copy(focus);
    this.skyDome.material.map = TX.skyTex(...L.sky); this.skyDome.material.needsUpdate = true;
    this.stars.visible = !!L.stars;
    this.scene.fog = L.fog ? new THREE.Fog(L.fog, L.fogNear, L.fogFar) : null;
    this.renderer.toneMappingExposure = L.exposure;
  }
  // Fit the shadow frustum around the area the camera is looking at.
  fitShadow(focus, radius = 22) {
    const c = this.sun.shadow.camera; c.left = -radius; c.right = radius; c.top = radius; c.bottom = -radius; c.near = 1; c.far = 260; c.updateProjectionMatrix();
    const d = new THREE.Vector3(...this.L.sunDir).normalize();
    this.sun.position.copy(focus).addScaledVector(d, 120); this.sun.target.position.copy(focus);
  }
  getSet(key, spec, ctx) {
    const ck = key + JSON.stringify(spec);
    if (!this.setCache.has(ck)) {
      const builder = SETS[spec.type] || SETS.studio;
      const s = builder(spec, ctx); s.group.name = 'set:' + key; s.type = spec.type; if (s.backZ == null) s.backZ = s.group.userData.backZ; if (s.ceilY == null) s.ceilY = s.group.userData.ceilY;
      s.group.traverse(o => { if (o.isMesh && o.castShadow === undefined) o.castShadow = true; });
      this.setCache.set(ck, s);
    }
    return this.setCache.get(ck);
  }
  getFeature(name, lighting) {
    const k = name + ':' + lighting;
    if (!this.featureCache.has(k)) this.featureCache.set(k, buildSkyFeature(name, lighting));
    return this.featureCache.get(k);
  }
}

// ---------------- city generator (instanced) ----------------
const HOUSE_COLORS = ['#F1A7C3', '#9EC9F0', '#F5E08A', '#B9E3A8', '#F7B98A', '#C7B6F0', '#F2F2F2', '#E87C7C', '#7FD1C7', '#FFFFFF', '#F6C8D8', '#A8C4E8'];
const ROOF_COLORS = ['#C9443F', '#3E5C9A', '#5A5F6E', '#8A4A3A', '#2F7A6A', '#E07A3A'];
export function cityGrid({ tiles = 12, tile = 24, seed = 3, downtown = true, emissive = 0, trees = true, palette = HOUSE_COLORS } = {}) {
  const G = new THREE.Group(); const R = TX.rng(seed);
  const size = tiles * tile;
  const gt = TX.roadGridTex('#58AE45', '#3A4256'); const gtex = gt.clone(); gtex.needsUpdate = true; gtex.repeat.set(tiles, tiles); gtex.wrapS = gtex.wrapT = THREE.RepeatWrapping;
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(size, size), new THREE.MeshStandardMaterial({ map: gtex, roughness: 0.95, emissive: emissive ? new THREE.Color('#58AE45') : new THREE.Color(0), emissiveIntensity: emissive * 0.5, emissiveMap: emissive ? gtex : null }));
  ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true; G.add(ground);
  const houses = [], towers = [], treesP = [];
  const rw = tile * 0.16 + 1.2;
  for (let i = 0; i < tiles; i++) for (let j = 0; j < tiles; j++) {
    const x0 = -size / 2 + i * tile + rw, z0 = -size / 2 + j * tile + rw, inner = tile - rw - 1;
    const dc = Math.hypot(i - tiles / 2, j - tiles / 2);
    if (downtown && dc < tiles * 0.16) {
      const n = 2; const w = inner / n;
      for (let a = 0; a < n; a++) for (let b = 0; b < n; b++) towers.push([x0 + (a + 0.5) * w, z0 + (b + 0.5) * w, w * 0.8, 18 + R() * 45 * (1 - dc / (tiles * 0.2))]);
    } else {
      const n = 3; const w = inner / n;
      for (let a = 0; a < n; a++) for (let b = 0; b < n; b++) {
        if (R() < 0.18) { if (trees) treesP.push([x0 + (a + 0.5) * w, z0 + (b + 0.5) * w]); continue; }
        houses.push([x0 + (a + 0.5) * w, z0 + (b + 0.5) * w, w * 0.72, 3.2 + R() * 2.5, Math.floor(R() * palette.length), Math.floor(R() * ROOF_COLORS.length), R() < 0.5]);
      }
    }
  }
  const dummy = new THREE.Object3D(), col = new THREE.Color();
  const hm = new THREE.MeshStandardMaterial({ map: TX.houseTex(), roughness: 0.85, emissive: new THREE.Color('#FFFFFF'), emissiveIntensity: emissive * 0.35, emissiveMap: emissive ? TX.houseTex() : null });
  const hI = new THREE.InstancedMesh(boxGeo(1, 1, 1), hm, houses.length);
  const rI = new THREE.InstancedMesh(prismGeo(1, 1, 1), new THREE.MeshStandardMaterial({ roughness: 0.8, emissive: new THREE.Color('#FFFFFF'), emissiveIntensity: emissive * 0.2 }), houses.length);
  houses.forEach(([x, z, w, h, ci, ri, rot], k) => {
    dummy.position.set(x, h / 2, z); dummy.scale.set(w, h, w); dummy.rotation.set(0, rot ? Math.PI / 2 : 0, 0); dummy.updateMatrix(); hI.setMatrixAt(k, dummy.matrix); hI.setColorAt(k, col.set(palette[ci]));
    dummy.position.set(x, h, z); dummy.scale.set(w * 1.06, w * 0.45, w * 1.06); dummy.updateMatrix(); rI.setMatrixAt(k, dummy.matrix); rI.setColorAt(k, col.set(ROOF_COLORS[ri]));
  });
  hI.castShadow = hI.receiveShadow = true; rI.castShadow = true; G.add(hI, rI);
  if (towers.length) {
    const tm = new THREE.MeshStandardMaterial({ map: TX.towerTex(), roughness: 0.35, metalness: 0.2, emissive: new THREE.Color('#FFFFFF'), emissiveIntensity: emissive * 0.35, emissiveMap: emissive ? TX.towerTex() : null });
    const tI = new THREE.InstancedMesh(boxGeo(1, 1, 1), tm, towers.length);
    towers.forEach(([x, z, w, h], k) => { dummy.position.set(x, h / 2, z); dummy.scale.set(w, h, w); dummy.rotation.set(0, 0, 0); dummy.updateMatrix(); tI.setMatrixAt(k, dummy.matrix); tI.setColorAt(k, col.set(['#BFD8F2', '#A9C6EA', '#D6E4F3', '#9FBBE0'][k % 4])); });
    tI.castShadow = tI.receiveShadow = true; G.add(tI);
  }
  if (treesP.length) {
    const lm = new THREE.MeshStandardMaterial({ color: '#3F9B3A', roughness: 0.9, flatShading: true, emissive: new THREE.Color('#3F9B3A'), emissiveIntensity: emissive * 0.3 });
    const tI = new THREE.InstancedMesh(icoGeo(1, 1), lm, treesP.length * 3);
    let k = 0; treesP.forEach(([x, z]) => { for (let q = 0; q < 3; q++) { dummy.position.set(x + (q - 1) * 1.4, 2.4 + (q % 2) * 0.8, z + (q % 2 - 0.5) * 1.2); dummy.scale.setScalar(1.6 + R() * 0.6); dummy.updateMatrix(); tI.setMatrixAt(k++, dummy.matrix); } });
    tI.castShadow = true; G.add(tI);
  }
  return G;
}

// ---------------- sky features ----------------
function buildSkyFeature(name, lighting) {
  const G = new THREE.Group();
  if (name === 'mirror_town') {
    const c = cityGrid({ tiles: 20, tile: 24, seed: 11, emissive: lighting === 'night' ? 0.2 : 0.55 });
    c.rotation.x = Math.PI; c.position.y = 150; c.traverse(o => { o.castShadow = false; o.receiveShadow = false; }); G.add(c);
    if (lighting === 'night') { // lit windows up there
      const pm = new THREE.PointsMaterial({ color: '#FFD98A', size: 1.4, sizeAttenuation: true, fog: true }); const pts = []; const R = TX.rng(4);
      for (let i = 0; i < 1600; i++) pts.push((R() - 0.5) * 480, 146 - R() * 10, (R() - 0.5) * 480);
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3)); G.add(new THREE.Points(g, pm));
    }
  } else if (name === 'giant_moon') {
    const m = new THREE.Mesh(new THREE.SphereGeometry(160, 48, 32), new THREE.MeshStandardMaterial({ color: '#E8E4DA', roughness: 1, emissive: '#C9C4BA', emissiveIntensity: 0.55, map: TX.canvasTex('moon', 256, 128, (g, W, H) => { g.fillStyle = '#E8E4DA'; g.fillRect(0, 0, W, H); const R = TX.rng(6); for (let i = 0; i < 60; i++) { g.fillStyle = `rgba(150,145,135,${0.2 + R() * 0.4})`; g.beginPath(); g.arc(R() * W, R() * H, 2 + R() * 12, 0, 7); g.fill(); } }) }));
    m.position.set(-120, 260, -700); m.material.fog = false; G.add(m);
  } else if (name === 'floating_islands') {
    const R = TX.rng(9);
    for (let i = 0; i < 9; i++) {
      const I = new THREE.Group(); const top = rbox(26, 4, 22, mat('#58AE45', { rough: 0.9 }), { r: 1.5 }); I.add(top);
      const rock = new THREE.Mesh(new THREE.ConeGeometry(12, 22, 7), mat('#8A6A4E', { flat: true })); rock.rotation.x = Math.PI; rock.position.y = -13; I.add(rock);
      for (let k = 0; k < 3; k++) { const t = blobTree(1.4, '#3F9B3A', '#7A5232', i * 7 + k); t.position.set((R() - 0.5) * 16, 2, (R() - 0.5) * 12); I.add(t); }
      const h = rbox(6, 5, 6, mat(HOUSE_COLORS[i % HOUSE_COLORS.length])); h.position.set(4, 4.5, 2); I.add(h);
      I.position.set((R() - 0.5) * 500, 70 + R() * 90, -100 - R() * 400); I.scale.setScalar(0.8 + R()); I.traverse(o => { o.castShadow = false; }); G.add(I);
    }
  } else if (name === 'ringed_planet') {
    const p = new THREE.Mesh(new THREE.SphereGeometry(140, 48, 32), new THREE.MeshStandardMaterial({ color: '#E7A86B', roughness: 1, emissive: '#B9784A', emissiveIntensity: 0.5, fog: false }));
    p.position.set(160, 300, -800); G.add(p);
    const ring = new THREE.Mesh(new THREE.RingGeometry(190, 280, 64), new THREE.MeshBasicMaterial({ color: '#F3D3A6', side: THREE.DoubleSide, transparent: true, opacity: 0.75, fog: false }));
    ring.position.copy(p.position); ring.rotation.set(1.2, 0.3, 0.2); G.add(ring);
  } else if (name === 'two_suns') {
    const glowTex = TX.canvasTex('sunglow', 256, 256, (g, W, H) => { const r = g.createRadialGradient(W / 2, H / 2, 0, W / 2, H / 2, W / 2); r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.22, 'rgba(255,250,220,0.95)'); r.addColorStop(0.4, 'rgba(255,220,140,0.35)'); r.addColorStop(1, 'rgba(255,200,120,0)'); g.fillStyle = r; g.fillRect(0, 0, W, H); });
    for (const [x, y, c, k] of [[-120, 330, '#FFF4C8', 1.0], [105, 250, '#FFC27A', 0.8]]) {
      const s = new THREE.Mesh(new THREE.SphereGeometry(42 * k, 24, 16), new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(2.2), fog: false, toneMapped: false })); s.position.set(x, y, -900); G.add(s);
      const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: c, transparent: true, depthWrite: false, fog: false, toneMapped: false, blending: THREE.AdditiveBlending })); halo.scale.set(300 * k, 300 * k, 1); halo.position.set(x, y, -880); G.add(halo);
    }
  }
  return G;
}

// ---------------- weather ----------------
export class Weather {
  constructor(kind) {
    this.kind = kind; const N = kind === 'rain' ? 2200 : 1400; this.N = N; const R = TX.rng(12);
    this.base = new Float32Array(N * 3); for (let i = 0; i < N; i++) { this.base[i * 3] = (R() - 0.5) * 70; this.base[i * 3 + 1] = R() * 60; this.base[i * 3 + 2] = (R() - 0.5) * 70; }
    const g = new THREE.BufferGeometry();
    if (kind === 'rain') { g.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(N * 6), 3)); this.obj = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: '#D9E4F2', transparent: true, opacity: 0.55, fog: true })); }
    else { g.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(N * 3), 3)); this.obj = new THREE.Points(g, new THREE.PointsMaterial({ color: '#FFFFFF', size: 0.35, transparent: true, opacity: 0.9 })); }
    this.obj.frustumCulled = false;
  }
  update(t, center) {
    const p = this.obj.geometry.attributes.position.array, sp = this.kind === 'rain' ? 42 : 4;
    for (let i = 0; i < this.N; i++) {
      const x = center.x + this.base[i * 3] + (this.kind === 'snow' ? Math.sin(t + i) * 1.2 : 0);
      const y = center.y - 10 + ((this.base[i * 3 + 1] - t * sp) % 60 + 60) % 60, z = center.z + this.base[i * 3 + 2];
      if (this.kind === 'rain') { p.set([x, y, z, x + 0.05, y + 1.3, z], i * 6); } else p.set([x, y, z], i * 3);
    }
    this.obj.geometry.attributes.position.needsUpdate = true;
  }
}

// ---------------- set builders ----------------
function ground(w, d, texture, rep, color = '#FFFFFF', o = {}) {
  const t = texture.clone(); t.needsUpdate = true; t.repeat.set(rep[0], rep[1]); t.wrapS = t.wrapT = THREE.RepeatWrapping;
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), new THREE.MeshStandardMaterial({ map: t, color, roughness: o.rough ?? 0.9, metalness: o.metal ?? 0 }));
  m.rotation.x = -Math.PI / 2; m.receiveShadow = true; return m;
}
function texBox(w, h, d, faceTex, plain, faceIndex = 4, rough = 0.85) {
  const pm = mat(plain), fm = new THREE.MeshStandardMaterial({ map: faceTex, roughness: rough });
  const mats = [pm, pm, pm, pm, pm, pm]; mats[faceIndex] = fm; return mesh(boxGeo(w, h, d), mats);
}
function extras(G, n, seed, area, ctx, actions = ['walk', 'idle', 'talk', 'look_up']) {
  const R = TX.rng(seed); const list = [];
  const tops = ['#E26BA0', '#3E7BE6', '#F2C230', '#5DBB63', '#E2453A', '#8E6CC9', '#F08A3C', '#FFFFFF'];
  const hairs = ['short', 'long', 'bob', 'spiky', 'bun', 'afro', 'ponytail'];
  for (let i = 0; i < n; i++) {
    const a = new Avatar({ skin: ['#F1E7DD', '#E8C4A0', '#C68E62', '#8D5A3B', '#F5D7C0'][Math.floor(R() * 5)], hair: { style: hairs[Math.floor(R() * hairs.length)], color: ['#2B1D14', '#8A4A26', '#D9B65A', '#1A1A1A', '#B5482A'][Math.floor(R() * 5)] },
      top: { style: R() < 0.5 ? 'tshirt' : 'hoodie', color: tops[Math.floor(R() * tops.length)], accent: '#FFFFFF' }, bottom: { color: ['#2F4F9A', '#2A2C33', '#6B4A33', '#3E6E5A'][Math.floor(R() * 4)], shoes: '#F2F2F2' } }, 'extra' + i);
    const [x0, x1, z0, z1] = area; a.root.position.set(x0 + R() * (x1 - x0), 0, z0 + R() * (z1 - z0)); a.root.rotation.y = R() * Math.PI * 2;
    a.root.scale.setScalar(1); a.setExpression(['neutral', 'happy', 'neutral', 'excited'][Math.floor(R() * 4)]);
    G.add(a.root); list.push({ a, act: actions[Math.floor(R() * actions.length)], ph: R() * 5 });
  }
  return list;
}

function room(G, { w = 22, d = 16, h = 11, wall = '#E9EEF5', floor = 'wood', floorColor, windows = [], back = true, decor = true, trim, curtain, frames, stripes = true } = {}) {
  const floorTex = floor === 'wood' ? TX.woodFloorTex(floorColor || '#9A5236') : floor === 'tile' ? TX.tileTex(floorColor || '#DCDDE2') : floor === 'marble' ? TX.tileTex(floorColor || '#F2F2F4', '#D9DADF', 4) : TX.grassTex(floorColor || '#7A7FA8');
  G.add(at(ground(w, d + 20, floorTex, floor === 'wood' ? [w / 8, (d + 20) / 8] : [w / 6, (d + 20) / 6], '#FFFFFF', { rough: floor === 'marble' ? 0.3 : 0.75 }), 0, 0, 0, -Math.PI / 2));
  const wt = stripes ? TX.canvasTex(`wallpaper:${wall}`, 512, 512, (g, W, H) => { g.fillStyle = wall; g.fillRect(0, 0, W, H);
    g.fillStyle = TX.shade(wall, 0.05); for (let i = 0; i < 64; i += 2) g.fillRect(i * W / 64, 0, W / 64, H);
    g.fillStyle = 'rgba(0,0,0,0.05)'; for (let i = 1; i < 64; i += 2) g.fillRect(i * W / 64, 0, 1.5, H);
    const grd = g.createLinearGradient(0, H, 0, 0); grd.addColorStop(0, 'rgba(0,0,0,0.12)'); grd.addColorStop(0.2, 'rgba(0,0,0,0)'); grd.addColorStop(0.85, 'rgba(0,0,0,0)'); grd.addColorStop(1, 'rgba(0,0,0,0.1)'); g.fillStyle = grd; g.fillRect(0, 0, W, H); }) : TX.wallTex(wall);
  const wm = new THREE.MeshStandardMaterial({ map: wt, roughness: 0.95 });
  if (back) { const b = mesh(boxGeo(w + 2, h, 0.6), wm); b.position.set(0, h / 2, -d / 2); G.add(b); }
  for (const s of [-1, 1]) { const sw = mesh(boxGeo(0.6, h, d + 14), wm); sw.position.set(s * w / 2, h / 2, 7 - 0); G.add(sw); }
  const ceil = mesh(boxGeo(w + 2, 0.4, d + 14), mat('#F4F6FA')); ceil.position.set(0, h, 7); ceil.castShadow = false; G.add(ceil);
  const base = mat(TX.shade(wall, -0.15));
  for (const s of [-1, 1]) { const b = box(0.2, 0.5, d + 14, base); b.position.set(s * (w / 2 - 0.35), 0.25, 7); G.add(b); }
  if (back) { const b = box(w, 0.5, 0.2, base); b.position.set(0, 0.25, -d / 2 + 0.35); G.add(b); }
  const panel = box(4, 0.08, 2.2, mat('#FFFFFF', { emissive: '#FFFFFF', ei: 1.6 })); panel.position.set(0, h - 0.25, 0); panel.castShadow = false; G.add(panel);
  G.userData.backZ = -d / 2; G.userData.ceilY = h;
  for (const wd of windows) addWindow(G, wd, w, d, h);
  if (decor) roomDecor(G, { w, d, h, wall, windows, back, trim, curtain, frames });
}
// v2 set dressing shared by every interior: wainscot + chair rail, crown moulding, curtains, framed pictures
function roomDecor(G, { w, d, h, wall, windows, back, trim = '#F7F3EA', curtain, frames = true }) {
  const tm = mat(trim, { rough: 0.6 }), wh = 2.7, R = TX.rng(Math.round(w * 7 + d));
  const lower = mat(TX.shade(wall, -0.1), { rough: 0.8 });
  if (back) { const p = box(w, wh, 0.12, lower); p.position.set(0, wh / 2, -d / 2 + 0.36); G.add(p); const r = box(w, 0.18, 0.26, tm); r.position.set(0, wh, -d / 2 + 0.4); G.add(r);
    const c = box(w, 0.35, 0.4, tm); c.position.set(0, h - 0.4, -d / 2 + 0.45); c.castShadow = false; G.add(c); }
  for (const sx of [-1, 1]) { const p = box(0.12, wh, d + 14, lower); p.position.set(sx * (w / 2 - 0.36), wh / 2, 7); G.add(p); const r = box(0.26, 0.18, d + 14, tm); r.position.set(sx * (w / 2 - 0.4), wh, 7); G.add(r);
    const c = box(0.4, 0.35, d + 14, tm); c.position.set(sx * (w / 2 - 0.45), h - 0.4, 7); c.castShadow = false; G.add(c); }
  const cc = curtain || TX.shade(wall, -0.32);
  for (const wd of windows) { const width = wd.width || 6, height = wd.height || 5, y = wd.y || 4.5;
    for (const k of [-1, 1]) { const cu = rbox(1.1, height + 1.6, 0.35, mat(cc, { rough: 1 }), { r: 0.15 });
      if (wd.wall === 'back') cu.position.set((wd.x || 0) + k * (width / 2 + 0.5), y + 0.2, -d / 2 + 0.6);
      else { const s = wd.wall === 'left' ? -1 : 1; cu.position.set(s * (w / 2 - 0.6), y + 0.2, (wd.z || 0) + k * (width / 2 + 0.5)); cu.rotation.y = Math.PI / 2; }
      G.add(cu); }
    const rod = box(wd.wall === 'back' ? width + 3 : 0.12, 0.14, wd.wall === 'back' ? 0.12 : width + 3, mat('#3A2A20', { rough: 0.5 }));
    if (wd.wall === 'back') rod.position.set(wd.x || 0, y + height / 2 + 1.0, -d / 2 + 0.7); else rod.position.set((wd.wall === 'left' ? -1 : 1) * (w / 2 - 0.7), y + height / 2 + 1.0, wd.z || 0);
    G.add(rod); }
  if (back && frames) { const pal = ['#E8A87C', '#85C1E9', '#F7DC6F', '#A9DFBF', '#D7BDE2', '#F1948A'];
    for (const fx of [-w * 0.3, w * 0.3, -w * 0.12]) { if (windows.some(wd => wd.wall === 'back' && Math.abs((wd.x || 0) - fx) < (wd.width || 6) / 2 + 2.2)) continue;
      const fw = 2.2 + R() * 1.2, fh = 1.6 + R() * 1.4; const fr = box(fw + 0.3, fh + 0.3, 0.15, mat('#4A3426', { rough: 0.5 })); fr.position.set(fx, 6.2 + R() * 0.8, -d / 2 + 0.38); G.add(fr);
      const art = TX.canvasTex(`art:${fx}:${w}`, 128, 128, (g, Wc, Hc) => { const a = pal[Math.floor(R() * 6)], b = pal[Math.floor(R() * 6)]; const grd = g.createLinearGradient(0, 0, 0, Hc); grd.addColorStop(0, a); grd.addColorStop(1, b); g.fillStyle = grd; g.fillRect(0, 0, Wc, Hc);
        g.fillStyle = 'rgba(255,255,255,0.55)'; g.beginPath(); g.arc(Wc * (0.3 + R() * 0.4), Hc * 0.35, 14 + R() * 10, 0, 7); g.fill(); g.fillStyle = 'rgba(40,70,60,0.45)'; g.beginPath(); g.moveTo(0, Hc); g.lineTo(Wc * 0.4, Hc * 0.55); g.lineTo(Wc, Hc); g.fill(); });
      const pic = new THREE.Mesh(new THREE.PlaneGeometry(fw, fh), new THREE.MeshStandardMaterial({ map: art, roughness: 0.7 })); pic.position.set(fx, fr.position.y, -d / 2 + 0.47); G.add(pic); } }
}
function addWindow(G, { wall = 'left', x = 0, z = 0, width = 6, height = 5, y = 4.5, night = false }, w, d) {
  const tex = TX.canvasTex(`win:${width}:${height}:${night}`, 256, 256, (g, W, H) => {
    const grd = g.createLinearGradient(0, 0, 0, H); if (night) { grd.addColorStop(0, '#0A1538'); grd.addColorStop(1, '#2A3A6A'); } else { grd.addColorStop(0, '#6FA8E8'); grd.addColorStop(1, '#D6E8FA'); }
    g.fillStyle = grd; g.fillRect(0, 0, W, H);
    g.fillStyle = night ? 'rgba(255,220,140,0.8)' : 'rgba(255,255,255,0.85)'; const R = TX.rng(width * 10 + height);
    for (let i = 0; i < 8; i++) { const bw = 20 + R() * 30, bh = 40 + R() * 90; g.fillStyle = night ? '#1B2440' : `rgba(170,190,215,${0.6 + R() * 0.3})`; g.fillRect(R() * W, H - bh, bw, bh); }
    g.strokeStyle = '#FFFFFF'; g.lineWidth = 14; g.strokeRect(0, 0, W, H); g.lineWidth = 8; g.beginPath(); g.moveTo(W / 2, 0); g.lineTo(W / 2, H); g.moveTo(0, H / 2); g.lineTo(W, H / 2); g.stroke();
  });
  const m = new THREE.Mesh(new THREE.PlaneGeometry(width, height), new THREE.MeshBasicMaterial({ map: tex, toneMapped: false, fog: false }));
  if (wall === 'back') { m.position.set(x, y, -d / 2 + 0.32); }
  else { const s = wall === 'left' ? -1 : 1; m.position.set(s * (w / 2 - 0.32), y, z); m.rotation.y = -s * Math.PI / 2; }
  G.add(m);
}

export const SETS = {
  studio: (o = {}) => {
    const G = new THREE.Group(); const c = o.color || '#DDE6F2';
    const floor = mesh(new THREE.PlaneGeometry(300, 300), mat(c, { rough: 0.9 })); floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; G.add(floor);
    const back = mesh(new THREE.CylinderGeometry(60, 60, 80, 48, 1, true, Math.PI * 0.5, Math.PI), mat(TX.shade(c, 0.04), { side: THREE.BackSide, rough: 1 })); back.position.set(0, 40, 0); back.rotation.y = 0; G.add(back);
    return { group: G, lighting: o.lighting || 'interior', noSky: true, views: {} };
  },
  town_aerial: (o = {}) => {
    const G = new THREE.Group(); G.add(cityGrid({ tiles: 18, tile: 24, seed: o.seed || 5 }));
    for (let i = 0; i < 8; i++) { const c = cloud(5 + i % 3); c.position.set((i - 4) * 60, 90 + (i % 3) * 12, -80 - (i % 4) * 50); G.add(c); }
    return { group: G, lighting: o.lighting || 'day', views: { aerial: { pos: [70, 95, 110], target: [0, 0, -20], fov: 50 }, between: { pos: [0, 75, 120], target: [0, 75, -100], fov: 55 }, low: { pos: [10, 18, 40], target: [0, 30, -60], fov: 55 } }, shadowRadius: 120 };
  },
  street: (o = {}) => {
    const G = new THREE.Group(); const R = TX.rng(o.seed || 7); const wet = o.weather === 'rain';
    const roadTex = TX.canvasTex('roadlane', 128, 256, (g, W, H) => { g.fillStyle = '#343C4E'; g.fillRect(0, 0, W, H); const r = TX.rng(2); for (let i = 0; i < 500; i++) { g.fillStyle = `rgba(255,255,255,${r() * 0.05})`; g.fillRect(r() * W, r() * H, 2, 2); } g.fillStyle = '#F2C230'; g.fillRect(W / 2 - 3, 0, 6, H * 0.5); });
    const road = ground(12, 320, roadTex, [1, 40], wet ? '#9AA6BF' : '#FFFFFF', { rough: wet ? 0.18 : 0.85, metal: wet ? 0.2 : 0 }); road.position.z = -130; G.add(road);
    for (let i = 0; i < 7; i++) { const s = box(1.0, 0.03, 5, mat('#F4F4F4', { rough: 0.6 })); s.position.set(-4.5 + i * 1.5, 0.02, 7); s.receiveShadow = true; G.add(s); }
    const swTex = TX.tileTex('#CDD1DA', '#AEB3BE', 4);
    for (const s of [-1, 1]) { const sw = ground(7, 320, swTex, [2, 90]); sw.position.set(s * 9.5, 0.3, -130); G.add(sw); const curb = box(0.4, 0.3, 320, mat('#B8BDC7')); curb.position.set(s * 6.1, 0.15, -130); G.add(curb);
      const under = box(7, 0.3, 320, mat('#B8BDC7')); under.position.set(s * 9.5, 0.15, -130); under.castShadow = false; G.add(under); }
    if (wet) for (let i = 0; i < 9; i++) { const p = new THREE.Mesh(new THREE.CircleGeometry(1.5 + R() * 2.5, 24), mat('#1A2236', { rough: 0.02, metal: 0.6 })); p.rotation.x = -Math.PI / 2; p.scale.set(1.6, 1, 1); p.position.set((R() - 0.5) * 9, 0.03, 10 - i * 9); G.add(p); }
    // building rows
    const cols = o.colors || ['#E26BA0', '#2A70B3', '#C9343A', '#E8C94A', '#3BB0A8', '#8E6CC9', '#F08A3C', '#7BC4E8', '#5DBB63'];
    for (const s of [-1, 1]) {
      let z = 22;
      while (z > -230) {
        const w = 7 + R() * 3, h = 11 + R() * 10, c = cols[Math.floor(R() * cols.length)];
        const ft = TX.facadeTex(c, { cols: 3, rows: Math.round(h / 4), shop: true, seed: Math.floor(R() * 99) });
        const b = texBox(9, h, w, ft, c, s < 0 ? 0 : 1); b.position.set(s * 17.5, h / 2, z - w / 2); G.add(b);
        const cor = box(9.6, 0.6, w + 0.2, mat(TX.shade(c, -0.15))); cor.position.set(s * 17.4, h + 0.3, z - w / 2); G.add(cor);
        if (R() < 0.45) { const aw = mesh(prismGeo(w * 0.9, 1.2, 2.2), new THREE.MeshStandardMaterial({ map: TX.stripeTex('#FFFFFF', TX.shade(c, -0.05), 10), roughness: 0.8 })); aw.rotation.set(0, 0, s * Math.PI / 2 * 0.6); aw.position.set(s * 12.6, 4.6, z - w / 2); G.add(aw); }
        z -= w + 0.15;
      }
      for (let zz = 14; zz > -220; zz -= 16) {
        const pole = cyl(0.12, 0.15, 7, mat('#2A2C33'), { seg: 8 }); pole.position.set(s * 6.9, 3.8, zz); G.add(pole);
        const arm = box(1.6, 0.12, 0.12, mat('#2A2C33')); arm.position.set(s * 6.2, 7.2, zz); G.add(arm);
        const lamp = sph(0.35, mat('#FFE9B0', { emissive: '#FFD27A', ei: o.lighting === 'night' ? 3 : 0.4 })); lamp.position.set(s * 5.5, 7.0, zz); G.add(lamp);
        if (o.lighting === 'night' && zz > -60) { const L = new THREE.PointLight('#FFD27A', 40, 20, 2); L.position.set(s * 5.5, 6.6, zz); G.add(L); }
        if (R() < 0.6) { const t = blobTree(0.9, '#3F9B3A', '#7A5232', Math.floor(R() * 99)); t.position.set(s * 8.6, 0.3, zz - 8); G.add(t); }
      }
    }
    const carCols = ['#E8C94A', '#E2453A', '#3E7BE6', '#F2F2F2', '#5DBB63', '#F08A3C'];
    for (let i = 0; i < 6; i++) { const c = PROPS.car({ color: carCols[i % carCols.length] }); const s = i % 2 ? 1 : -1; c.position.set(s * 4.2, 0, -14 - i * 13); c.rotation.y = s > 0 ? Math.PI : 0; c.scale.setScalar(0.85); G.add(c); }
    // skyline at the end of the street
    for (let i = 0; i < 9; i++) { const h = 30 + R() * 50; const t = texBox(14, h, 14, TX.windowGridTex('#86AEDD', '#E8EEF6', 5, Math.round(h / 4)), '#C9D6E6', 4, 0.4); t.position.set((i - 4) * 16, h / 2, -250 - R() * 40); G.add(t); }
    const ex = o.extras === 0 ? [] : extras(G, o.extras ?? 6, 21, [6.5, 12, -40, -6], null);
    const ex2 = o.extras === 0 ? [] : extras(G, Math.max(0, (o.extras ?? 6) - 3), 22, [-12, -6.5, -45, -10], null);
    return { group: G, lighting: o.lighting || 'day', extras: [...ex, ...ex2], views: { establishing: { pos: [0, 4, 26], target: [0, 9, -60], fov: 50 }, low: { pos: [3, 1.2, 18], target: [0, 14, -40], fov: 55 } }, ground: 0 };
  },
  building_front: (o = {}) => {
    const s = SETS.street({ ...o, extras: o.extras ?? 2 }); const G = s.group;
    const c = o.color || '#8E2E2A';
    const facade = texBox(28, 16, 4, o.brick !== false ? TX.brickTex(c) : TX.facadeTex(c, { cols: 5, rows: 3, shop: false }), TX.shade(c, -0.1), 4);
    facade.position.set(0, 8, -16); G.add(facade);
    const sign = PROPS.sign({ text: o.sign || 'BUILDING', bg: o.sign_bg || '#FFFFFF', fg: o.sign_fg || c, width: 14, height: 2, y: 0 }); sign.position.set(0, 12.5, -13.9); G.add(sign);
    if (o.garage !== false) for (const x of [-7, 0, 7]) { const d = box(5.5, 7, 0.2, new THREE.MeshStandardMaterial({ map: TX.stripeTex('#E9ECF1', '#CDD2DA', 10, false), roughness: 0.6 })); d.position.set(x, 3.5, -13.95); G.add(d); }
    const apron = ground(30, 10, TX.tileTex('#D5D8DE', '#B8BCC6', 6), [4, 2]); apron.position.set(0, 0.31, -9); G.add(apron);
    return s;
  },
  house_front: (o = {}) => { // suburban front porch: clapboard house, front door, shuttered windows, lawn, hedges, trees
    const G = new THREE.Group(); const c = o.color || '#A8C8E8', R = TX.rng(o.seed || 13);
    G.add(ground(260, 260, TX.grassTex('#5DAE45'), [26, 26]));
    const walk = ground(4, 16, TX.tileTex('#D8D2C6', '#BDB5A6', 6), [1, 4]); walk.position.set(0, 0.03, 4); G.add(walk);
    const side = ground(200, 4, TX.tileTex('#CDD1DA', '#AEB3BE', 4), [40, 1]); side.position.set(0, 0.04, 13); G.add(side);
    const clap = TX.canvasTex(`clap:${c}`, 256, 256, (g, W, H) => { g.fillStyle = c; g.fillRect(0, 0, W, H); for (let i = 0; i < 16; i++) { g.fillStyle = 'rgba(0,0,0,0.13)'; g.fillRect(0, i * H / 16 + H / 16 - 3, W, 3); g.fillStyle = 'rgba(255,255,255,0.12)'; g.fillRect(0, i * H / 16, W, 2); } });
    clap.wrapS = clap.wrapT = THREE.RepeatWrapping; clap.repeat.set(3, 3);
    const wallM = new THREE.MeshStandardMaterial({ map: clap, roughness: 0.85 }), trim = mat('#FAF8F2', { rough: 0.6 });
    const body = mesh(boxGeo(28, 13, 12), wallM); body.position.set(0, 6.5, -12); G.add(body);
    const roof = mesh(prismGeo(30, 6, 13.5), mat(o.roof || '#4A4F5E', { rough: 0.8 })); roof.position.set(0, 13 + 3, -12); G.add(roof);
    const porch = box(12, 0.6, 5, mat('#B9A58C', { rough: 0.8 })); porch.position.set(0, 0.3, -3.5); G.add(porch);
    for (const s of [0.6, 1.2]) { const st = box(4, 0.3, 0.8, mat('#CFC3B2')); st.position.set(0, 0.15 * s, -0.6 + (s - 0.6) * 1.3); G.add(st); }
    const proof = box(13, 0.5, 5.6, trim); proof.position.set(0, 6.8, -3.4); G.add(proof);
    for (const x of [-5.6, 5.6]) { const col = cyl(0.25, 0.25, 6.3, trim, { seg: 12 }); col.position.set(x, 3.6, -1.4); G.add(col); }
    const df = box(3.6, 6.2, 0.3, trim); df.position.set(0, 3.4, -5.95); G.add(df);
    const door = rbox(2.8, 5.5, 0.3, mat(o.door || '#B23A34', { rough: 0.45 }), { r: 0.06 }); door.position.set(0, 3.35, -5.8); G.add(door);
    for (const [y, h] of [[4.5, 1.6], [2.2, 1.6]]) { const pnl = box(1.9, h, 0.08, mat(TX.shade(o.door || '#B23A34', -0.12))); pnl.position.set(0, y, -5.62); G.add(pnl); }
    const knob = sph(0.14, mat('#E3B33A', { metal: 0.9, rough: 0.25 })); knob.position.set(0.95, 3.2, -5.55); G.add(knob);
    const lampW = sph(0.32, mat('#FFF1C8', { emissive: '#FFD98A', ei: 1.4 })); lampW.position.set(2.4, 5.0, -5.7); G.add(lampW);
    const winTex = TX.canvasTex('hwin', 128, 160, (g, W, H) => { const gr = g.createLinearGradient(0, 0, W, H); gr.addColorStop(0, '#CFE6F7'); gr.addColorStop(0.5, '#86B4DA'); gr.addColorStop(1, '#5D86B0'); g.fillStyle = gr; g.fillRect(0, 0, W, H);
      g.fillStyle = 'rgba(255,255,255,0.35)'; g.beginPath(); g.moveTo(0, H * 0.6); g.lineTo(W * 0.6, 0); g.lineTo(W * 0.8, 0); g.lineTo(0, H * 0.8); g.fill(); g.strokeStyle = '#FAF8F2'; g.lineWidth = 8; g.strokeRect(0, 0, W, H); g.beginPath(); g.moveTo(W / 2, 0); g.lineTo(W / 2, H); g.moveTo(0, H / 2); g.lineTo(W, H / 2); g.stroke(); });
    for (const [x, y] of [[-8.5, 3.8], [8.5, 3.8], [-8.5, 9.6], [8.5, 9.6], [0, 9.6]]) {
      const w = new THREE.Mesh(new THREE.PlaneGeometry(3, 3.6), new THREE.MeshStandardMaterial({ map: winTex, roughness: 0.15, metalness: 0.2 })); w.position.set(x, y, -5.93); G.add(w);
      const fr = box(3.5, 4.1, 0.15, trim); fr.position.set(x, y, -6.02); G.add(fr); const sill = box(3.9, 0.25, 0.5, trim); sill.position.set(x, y - 2.1, -5.8); G.add(sill);
      for (const s of [-1, 1]) { const sh = box(1.1, 3.9, 0.15, mat(o.shutter || '#2F4A6E')); sh.position.set(x + s * 2.35, y, -5.85); G.add(sh); } }
    const hedge = mat('#2F7D32', { rough: 1 });
    for (const s of [-1, 1]) { const h = rbox(7, 1.7, 1.8, hedge, { r: 0.6 }); h.position.set(s * 9.5, 0.85, -4.6); G.add(h);
      for (let i = 0; i < 3; i++) { const f = sph(0.28, mat(['#F28DB2', '#FFFFFF', '#F7D35B'][i])); f.position.set(s * (7.5 + i * 2), 1.75, -3.8); G.add(f); } }
    const mb = new THREE.Group(); const post = box(0.25, 3, 0.25, mat('#6B4A33')); post.position.y = 1.5; mb.add(post); const boxm = rbox(0.9, 0.9, 1.6, mat('#3E5C9A'), { r: 0.3 }); boxm.position.y = 3.2; mb.add(boxm); mb.position.set(4.5, 0, 10.5); G.add(mb);
    for (const [x, z, sc] of [[-17, -2, 1.5], [17, -4, 1.4], [-24, 6, 1.2], [23, 7, 1.3]]) { const tr = blobTree(sc, '#3F9B3A', '#7A5232', Math.round(x * z)); tr.position.set(x, 0, z); G.add(tr); }
    for (const s of [-1, 1]) { const nc = ['#F5E08A', '#F1A7C3'][s > 0 ? 1 : 0]; const nb = texBox(18, 11, 12, TX.facadeTex(nc, { cols: 3, rows: 2, shop: false, seed: s + 5 }), nc, 4); nb.position.set(s * 34, 5.5, -10); G.add(nb);
      const nr = mesh(prismGeo(20, 5, 13), mat('#8A4A3A')); nr.position.set(s * 34, 13.5, -10); G.add(nr); }
    for (let i = 0; i < 6; i++) { const cl = cloud(5 + (i % 3)); cl.position.set((i - 2.5) * 55, 60 + (i % 2) * 14, -170 - (i % 3) * 40); G.add(cl); }
    return { group: G, lighting: o.lighting || 'day', views: { establishing: { pos: [7, 4.5, 22], target: [0, 5, -6], fov: 46 } }, ground: 0 };
  },
  rooftop: (o = {}) => {
    const G = new THREE.Group(); const w = 26;
    const deck = ground(w, w, TX.woodFloorTex(o.deck || '#9A5236', 10), [3, 3]); deck.position.y = 0; G.add(deck);
    const wallC = o.wall || '#E9B47E';
    for (const [x, z, ww, dd] of [[0, -w / 2, w, 0.8], [-w / 2, 0, 0.8, w], [w / 2, 0, 0.8, w]]) { const p = rbox(ww, 2.6, dd, mat(wallC), { r: 0.1 }); p.position.set(x, 1.3, z); G.add(p); const cap = box(ww + 0.3, 0.25, dd + 0.3, mat(TX.shade(wallC, 0.1))); cap.position.set(x, 2.7, z); G.add(cap); }
    const below = cityGrid({ tiles: 16, tile: 24, seed: o.seed || 9 }); below.position.y = -46; G.add(below);
    const bld = box(w + 2, 46, w + 2, mat(wallC)); bld.position.y = -23.1; G.add(bld);
    for (let i = 0; i < 5; i++) { const h = 30 + i * 6; const n = texBox(18, h, 18, TX.facadeTex(['#F1A7C3', '#9EC9F0', '#F5E08A', '#B9E3A8', '#C7B6F0'][i], { cols: 4, rows: 8, shop: false, seed: i }), '#DDD', 4); n.position.set(-60 + i * 30, -46 + h / 2, -60 - (i % 2) * 20); G.add(n); }
    for (let i = 0; i < 6; i++) { const c = cloud(4 + i % 3); c.position.set((i - 3) * 45, 45 + (i % 3) * 10, -150 - (i % 2) * 60); G.add(c); }
    return { group: G, lighting: o.lighting || 'day', views: { establishing: { pos: [8, 6, 22], target: [0, 4, -10], fov: 46 } }, ground: 0 };
  },
  bedroom: (o = {}) => {
    const G = new THREE.Group(); const night = (o.lighting || '').includes('night');
    room(G, { wall: o.wall || '#E6EEF8', floor: 'wood', windows: [{ wall: 'left', z: -2, width: 7, height: 5.5, y: 5, night }, { wall: 'back', x: 6, width: 5, height: 4.5, y: 5.5, night }] });
    const bed = PROPS.bed({ blanket: o.blanket || '#1FA7A0' }); bed.position.set(-2, 0, -3.4); bed.name = 'set_bed'; G.add(bed);
    const ns = rbox(1.8, 1.8, 1.8, mat('#F2F2F2')); ns.position.set(1.6, 0.9, -6.2); G.add(ns);
    const lamp = PROPS.lamp({ on: night }); lamp.position.set(1.6, 1.8, -6.2); lamp.scale.setScalar(0.5); G.add(lamp);
    if (night) { const L = new THREE.PointLight('#FFD9A0', 25, 16, 2); L.position.set(1.6, 4, -5.5); G.add(L); }
    const rug = mesh(new THREE.PlaneGeometry(7, 5), mat(o.rug || '#E7D4F0', { rough: 1 })); rug.rotation.x = -Math.PI / 2; rug.position.set(2, 0.02, 2); G.add(rug);
    const poster = mesh(new THREE.PlaneGeometry(3, 4), new THREE.MeshStandardMaterial({ map: TX.stripeTex('#F2C230', '#E2453A', 6, false) })); poster.position.set(-6.5, 6, -7.65); G.add(poster);
    return { group: G, lighting: o.lighting || 'interior', interior: true, views: { establishing: { pos: [7, 7.5, 13], target: [-1, 2.5, -3], fov: 46 } }, anchors: { bed: [-2, 0, -3.4] } };
  },
  classroom: (o = {}) => {
    const G = new THREE.Group();
    room(G, { w: 26, d: 18, wall: o.wall || '#F1EDE4', floor: 'tile', floorColor: '#E3E3E6', windows: [{ wall: 'right', z: -3, width: 8, height: 5.5, y: 5 }, { wall: 'right', z: 6, width: 8, height: 5.5, y: 5 }] });
    const wb = mesh(new THREE.PlaneGeometry(12, 5), mat('#2F4A3A', { rough: 0.6 })); wb.position.set(-2, 5.5, -8.65); G.add(wb);
    const fr = box(12.4, 5.4, 0.15, mat('#9A6A3A')); fr.position.set(-2, 5.5, -8.75); G.add(fr);
    for (const [dx, dz] of [[-8, -3], [8, -3], [-8, 5], [8, 5], [0, -5.5]]) { const r = dz > 0 ? 1 : 0, c = 1; const d = PROPS.desk({ color: '#8A5A3B' }); d.scale.set(0.6, 0.75, 0.7); d.position.set(dx, 0, dz); G.add(d); const ch = PROPS.chair({ color: '#3FBF7A' }); ch.scale.setScalar(0.85); ch.position.set(dx, 0, dz + 2.2); ch.rotation.y = Math.PI; G.add(ch); }
    return { group: G, lighting: 'interior', interior: true, views: { establishing: { pos: [8, 8, 16], target: [-2, 2.5, -3], fov: 48 } } };
  },
  office: (o = {}) => {
    const G = new THREE.Group();
    room(G, { w: 26, d: 18, wall: o.wall || '#EEF1F5', floor: 'tile', floorColor: '#C9CED8', windows: [{ wall: 'back', x: -5, width: 9, height: 6, y: 5.5 }, { wall: 'back', x: 6, width: 9, height: 6, y: 5.5 }] });
    for (const x of [-7, 7]) { const d = PROPS.desk({ color: '#F2F2F2' }); d.position.set(x, 0, -4); G.add(d); const l = PROPS.laptop(); l.position.set(x, 2.71, -4.3); G.add(l); const p = PROPS.plant(); p.position.set(x + 4, 0, -6); G.add(p); }
    return { group: G, lighting: 'interior', interior: true, views: {} };
  },
  shop: (o = {}) => {
    const G = new THREE.Group();
    room(G, { w: 24, d: 16, wall: o.wall || '#E8EEF8', floor: 'tile', floorColor: '#E9EAEE', windows: [{ wall: 'back', x: 6, width: 8, height: 6, y: 4.5 }] });
    const cnt = rbox(10, 3.2, 2.4, mat(o.counter || '#E24A2E'), { r: 0.1 }); cnt.position.set(3, 1.6, -2.5); G.add(cnt);
    const top = box(10.4, 0.25, 2.8, mat('#F2F2F2')); top.position.set(3, 3.3, -2.5); G.add(top);
    const sign = PROPS.sign({ text: o.sign || 'SNACKS', bg: o.sign_bg || '#E24A2E', width: 6, height: 1.6, y: 0, glow: 0.5 }); sign.position.set(3, 8.6, -7.6); sign.rotation.y = 0; G.add(sign);
    const shelfC = ['#F2C230', '#3E7BE6', '#E2453A', '#5DBB63', '#E26BA0'];
    for (let r = 0; r < 3; r++) { const sh = box(9, 0.2, 1.4, mat('#F2F2F2')); sh.position.set(-6, 1.6 + r * 2.0, -7.2); G.add(sh); for (let i = 0; i < 8; i++) { const it = rbox(0.8, 1.2, 0.8, mat(shelfC[(i + r) % 5])); it.position.set(-9.8 + i * 1.05, 2.3 + r * 2.0, -7.1); G.add(it); } }
    const clerk = new Avatar({ hair: { style: 'short', color: '#1A1A1A' }, skin: '#8D5A3B', top: { style: 'uniform', color: '#5A4FD6', accent: '#F2C230' }, bottom: { color: '#2A2C33', shoes: '#1A1A1A' } }, 'clerk');
    clerk.root.position.set(5.5, 0, -5.2); clerk.setExpression('happy'); G.add(clerk.root);
    return { group: G, lighting: 'interior', interior: true, extras: [{ a: clerk, act: 'idle', ph: 0 }], views: {} };
  },
  living_room: (o = {}) => {
    const G = new THREE.Group(); const night = (o.lighting || '').includes('night');
    room(G, { wall: o.wall || '#F3EBDD', floor: 'wood', floorColor: '#A0643F', windows: [{ wall: 'right', z: -2, width: 7, height: 5, y: 5, night }] });
    const s = PROPS.sofa({ color: o.sofa || '#5B7BD6' }); s.position.set(-2, 0, -5.5); G.add(s);
    const t = rbox(4, 1.0, 2, mat('#8A5A3B')); t.position.set(-2, 0.5, -1.5); G.add(t);
    const rug = mesh(new THREE.PlaneGeometry(9, 6), mat('#D9C2A0', { rough: 1 })); rug.rotation.x = -Math.PI / 2; rug.position.set(-2, 0.02, -2); G.add(rug);
    const p = PROPS.plant(); p.position.set(5, 0, -6); G.add(p); const l = PROPS.lamp({ on: night }); l.position.set(-7.5, 0, -6.5); G.add(l);
    return { group: G, lighting: o.lighting || 'interior', interior: true, views: {} };
  },
  kitchen: (o = {}) => {
    const G = new THREE.Group();
    room(G, { wall: o.wall || '#EAF2EE', floor: 'tile', floorColor: '#E4E0D8', windows: [{ wall: 'back', x: -2, width: 6, height: 4, y: 6.2 }] });
    const c = rbox(18, 3.0, 2.4, mat('#FFFFFF')); c.position.set(0, 1.5, -6.6); G.add(c); const top = box(18.2, 0.25, 2.6, mat('#5A5F6E', { rough: 0.3 })); top.position.set(0, 3.1, -6.6); G.add(top);
    const fr = rbox(3, 7.5, 2.6, mat('#D9DEE6', { metal: 0.5, rough: 0.3 })); fr.position.set(8, 3.75, -6.4); G.add(fr);
    const tb = PROPS.table({ color: '#C08A5A' }); tb.position.set(-2, 0, 0); tb.scale.set(0.8, 0.8, 0.8); G.add(tb);
    return { group: G, lighting: 'interior', interior: true, views: {} };
  },
  mansion_hall: (o = {}) => {
    const G = new THREE.Group();
    room(G, { w: 30, d: 22, h: 16, wall: o.wall || '#F4F4F6', floor: 'marble', windows: [{ wall: 'back', x: -8, width: 7, height: 10, y: 7 }, { wall: 'back', x: 8, width: 7, height: 10, y: 7 }] });
    for (const x of [-12, 12]) for (const z of [-8, 0]) { const c = cyl(0.8, 0.8, 16, mat('#FFFFFF'), { seg: 20 }); c.position.set(x, 8, z); G.add(c); }
    const ch = new THREE.Group(); const ring = mesh(new THREE.TorusGeometry(3.2, 0.15, 8, 40), mat('#D9C48A', { metal: 0.8, rough: 0.3 })); ring.rotation.x = Math.PI / 2; ch.add(ring);
    const cone = mesh(new THREE.ConeGeometry(3.4, 1.5, 32, 1, true), mat('#D9C48A', { metal: 0.6, rough: 0.4, side: THREE.DoubleSide })); cone.position.y = 0.7; ch.add(cone);
    for (let i = 0; i < 16; i++) { const a = i / 16 * Math.PI * 2; const b = sph(0.22, mat('#FFFFFF', { emissive: '#FFE7B0', ei: 3 }), { ws: 10, hs: 8 }); b.position.set(Math.cos(a) * 3.2, -0.2, Math.sin(a) * 3.2); ch.add(b); }
    ch.position.set(0, 12.5, -2); G.add(ch); const L = new THREE.PointLight('#FFE2A8', 60, 30, 2); L.position.set(0, 11, -2); G.add(L);
    const rug = mesh(new THREE.PlaneGeometry(10, 18), mat('#9C2B3A', { rough: 1 })); rug.rotation.x = -Math.PI / 2; rug.position.set(0, 0.02, -1); G.add(rug);
    return { group: G, lighting: 'interior', interior: true, views: {} };
  },
  backyard: (o = {}) => {
    const G = new THREE.Group(); G.add(ground(200, 200, TX.grassTex('#4FA63A'), [20, 20]));
    const fence = PROPS.fence({ length: 40, color: o.fence || '#E9E2D3' }); fence.position.set(0, 0, -14); G.add(fence);
    const house = texBox(18, 12, 14, TX.facadeTex(o.house || '#E9B47E', { cols: 2, rows: 2, shop: false }), o.house || '#E9B47E', 0); house.position.set(-17, 6, -4); G.add(house);
    const roof = mesh(prismGeo(14, 4, 19), mat('#8A4A3A')); roof.rotation.y = Math.PI / 2; roof.position.set(-17, 12, -4); G.add(roof);
    for (const [x, z, s] of [[8, -10, 1.3], [12, -4, 1.0], [-4, -11, 1.1], [16, -12, 1.4]]) { const t = blobTree(s, '#3F9B3A', '#7A5232', x * 3 + z); t.position.set(x, 0, z); G.add(t); }
    for (let i = 0; i < 6; i++) { const b = mesh(icoGeo(0.9, 1), mat('#3B8F3A', { flat: true })); b.position.set(-8 + i * 4, 0.6, -12.6); G.add(b); }
    for (let i = 0; i < 5; i++) { const c = cloud(4 + i % 2); c.position.set((i - 2) * 50, 50 + (i % 2) * 10, -160); G.add(c); }
    return { group: G, lighting: o.lighting || 'day', views: {} };
  },
  park: (o = {}) => {
    const G = new THREE.Group(); G.add(ground(300, 300, TX.grassTex('#55AD41'), [30, 30]));
    const path = ground(6, 200, TX.sandTex('#E3CFA0'), [1, 30]); path.position.set(0, 0.02, -80); G.add(path);
    for (let i = 0; i < 18; i++) { const t = blobTree(1 + (i % 3) * 0.3, ['#3F9B3A', '#4FAE45', '#2F8A3A'][i % 3], '#7A5232', i); t.position.set((i % 2 ? 1 : -1) * (8 + (i * 7) % 20), 0, -8 - i * 9); G.add(t); }
    for (const z of [-6, -26]) { const b = PROPS.bench(); b.position.set(-5, 0, z); b.rotation.y = Math.PI / 2; G.add(b); }
    for (let i = 0; i < 6; i++) { const c = cloud(5); c.position.set((i - 3) * 55, 55, -180); G.add(c); }
    return { group: G, lighting: o.lighting || 'day', views: {} };
  },
  pool_deck: (o = {}) => {
    const G = new THREE.Group(); const deck = ground(60, 60, TX.woodFloorTex('#8A4A32', 12), [5, 5]); G.add(deck);
    const wt = TX.waterTex('#0A86CC'); const wtex = wt.clone(); wtex.needsUpdate = true; wtex.repeat.set(2, 3); wtex.wrapS = wtex.wrapT = THREE.RepeatWrapping;
    const water = new THREE.Mesh(new THREE.PlaneGeometry(22, 14), new THREE.MeshStandardMaterial({ map: wtex, roughness: 0.08, metalness: 0.1, emissive: '#0A5C9A', emissiveIntensity: 0.25 }));
    water.rotation.x = -Math.PI / 2; water.position.set(0, 0.05, 9); G.add(water);
    const rim = mat('#F2F2F2'); for (const [x, z, w, d] of [[0, 2, 23, 0.6], [0, 16, 23, 0.6], [-11.3, 9, 0.6, 14.6], [11.3, 9, 0.6, 14.6]]) { const r = box(w, 0.2, d, rim); r.position.set(x, 0.1, z); G.add(r); }
    // glass mansion facade behind
    const fac = new THREE.Group(); const white = mat('#F6F7F9'); const glass = mat('#2E5C8A', { rough: 0.05, metal: 0.6 });
    const g1 = box(40, 7, 0.3, glass); g1.position.set(0, 3.5, -12); fac.add(g1);
    for (let i = 0; i < 9; i++) { const f = box(0.35, 7, 0.5, white); f.position.set(-20 + i * 5, 3.5, -11.8); fac.add(f); }
    const slab = box(44, 1.2, 12, white); slab.position.set(0, 7.6, -9); fac.add(slab); const up = box(30, 6, 0.3, glass); up.position.set(4, 11, -13); fac.add(up); const slab2 = box(32, 1, 10, white); slab2.position.set(4, 14.4, -10); fac.add(slab2);
    G.add(fac);
    const lc = PROPS.lounge_chair(); lc.position.set(-2, 0, -4); G.add(lc);
    const um = PROPS.umbrella(); um.position.set(2.8, 0, -5); G.add(um);
    for (const [x, z] of [[-16, -6], [16, -6], [20, 4]]) { const p = palmTree(1.2); p.position.set(x, 0, z); G.add(p); }
    G.userData.update = t => { wtex.offset.set(Math.sin(t * 0.3) * 0.05, t * 0.02); };
    return { group: G, lighting: o.lighting || 'day', views: { establishing: { pos: [6, 5, 24], target: [-1, 2.5, -4], fov: 44 } } };
  },
  mansion_aerial: (o = {}) => {
    const G = new THREE.Group(); G.add(ground(500, 500, TX.grassTex('#4FA63A'), [60, 60]));
    const town = cityGrid({ tiles: 14, tile: 24, seed: 21, downtown: false }); town.position.set(0, -0.05, 230); G.add(town);
    const sand = ground(600, 60, TX.sandTex(), [40, 4]); sand.position.set(0, 0.03, -110); G.add(sand);
    const sea = ground(1400, 700, TX.oceanTex('#1C6FB5'), [70, 35], '#FFFFFF', { rough: 0.2 }); sea.position.set(0, -0.2, -480); G.add(sea);
    const drive = ground(14, 40, TX.tileTex('#D9C8B8', '#C2AE9C', 8), [3, 8]); drive.position.set(-14, 0.04, 22); G.add(drive);
    const W = mat('#F6F7F9'), Gl = mat('#2E4E73', { rough: 0.05, metal: 0.6 });
    const m1 = box(36, 7, 20, W); m1.position.set(0, 3.5, 0); G.add(m1); const gl1 = box(34, 4.5, 20.2, Gl); gl1.position.set(0, 3.4, 0); G.add(gl1);
    const m2 = box(28, 1.2, 22, W); m2.position.set(-2, 7.6, 0); G.add(m2); const m3 = box(20, 5, 14, W); m3.position.set(4, 10.4, -2); G.add(m3); const gl3 = box(18.5, 3.2, 14.2, Gl); gl3.position.set(4, 10.4, -2); G.add(gl3);
    const roof = box(24, 0.8, 18, W); roof.position.set(4, 13.3, -2); G.add(roof);
    for (const x of [-12, -4, 4]) { const gd = box(6, 4, 0.2, mat('#2A2C33')); gd.position.set(x - 2, 2, 10.1); G.add(gd); }
    const wt = TX.waterTex('#18A0E0');
    const deck = ground(24, 46, TX.tileTex('#E9E2D6', '#D6CCBC', 6), [4, 8]); deck.position.set(31, 0.05, 2); G.add(deck);
    const wood = box(5, 0.12, 30, mat('#A8693F', { rough: 0.8 })); wood.position.set(21.5, 0.1, -2); G.add(wood);
    for (const [x, z, w, d] of [[31, -4, 11, 26], [31, 16, 7, 7]]) {
      const rim = box(w + 1.4, 0.3, d + 1.4, mat('#F2EFEA')); rim.position.set(x, 0.12, z); G.add(rim);
      const p = new THREE.Mesh(new THREE.PlaneGeometry(w, d), new THREE.MeshStandardMaterial({ map: wt, roughness: 0.06, emissive: '#0A86D0', emissiveIntensity: 0.45 })); p.rotation.x = -Math.PI / 2; p.position.set(x, 0.3, z); p.receiveShadow = true; G.add(p);
    }
    for (let i = 0; i < 5; i++) { const l = PROPS.lounge_chair({ color: '#FFFFFF' }); l.position.set(39.5, 0.1, -14 + i * 4.2); l.rotation.y = -Math.PI / 2; G.add(l); }
    for (const z of [-8, 6]) { const u = PROPS.umbrella({ color: z < 0 ? '#F2F2F2' : '#E2453A' }); u.position.set(40, 0.1, z); G.add(u); }
    const acc = mat('#B5784A', { rough: 0.7 }); const wp = box(0.3, 5, 9, acc); wp.position.set(-6.2, 10.4, -2); G.add(wp);
    const glass = mat('#BFE3F2', { transparent: true, opacity: 0.35, rough: 0.05 }); const rail = box(28, 1.1, 0.1, glass); rail.position.set(-2, 8.75, 11); G.add(rail);
    const hedge = mat('#2F7D32', { rough: 1 });
    for (const [x, z, w, d] of [[0, -32, 100, 2], [-50, 2, 2, 68], [50, 2, 2, 68]]) { const h = rbox(w, 2.4, d, hedge, { r: 0.6 }); h.position.set(x, 1.2, z); G.add(h); }
    for (const sx of [-1, 1]) { const h = rbox(40, 2.4, 2, hedge, { r: 0.6 }); h.position.set(sx * 30, 1.2, 36); G.add(h); }
    const court = ground(18, 32, TX.canvasTex('court', 256, 512, (g, Wc, Hc) => { g.fillStyle = '#3D8F5A'; g.fillRect(0, 0, Wc, Hc); g.fillStyle = '#4C6FB8'; g.fillRect(24, 40, Wc - 48, Hc - 80); g.strokeStyle = '#FFFFFF'; g.lineWidth = 5; g.strokeRect(24, 40, Wc - 48, Hc - 80); g.beginPath(); g.moveTo(24, Hc / 2); g.lineTo(Wc - 24, Hc / 2); g.moveTo(Wc / 2, 120); g.lineTo(Wc / 2, Hc - 120); g.moveTo(24, 120); g.lineTo(Wc - 24, 120); g.moveTo(24, Hc - 120); g.lineTo(Wc - 24, Hc - 120); g.stroke(); }), [1, 1]); court.position.set(-36, 0.05, -10); G.add(court);
    for (const [x, z] of [[14, 26], [22, 30], [-42, 20], [44, 28], [-26, 28]]) { const b = sph(2.2, mat('#3E9B3A', { rough: 1 })); b.scale.set(1, 0.7, 1); b.position.set(x, 1.2, z); G.add(b); }
    for (let i = 0; i < 10; i++) { const p = palmTree(1.1); p.position.set(-24 + i * 6, 0, -24 - (i % 2) * 3); G.add(p); }
    for (let i = 0; i < 12; i++) { const t = blobTree(1.2, '#3F9B3A', '#7A5232', i); t.position.set(-40 + (i % 4) * 9, 0, 20 + Math.floor(i / 4) * 10); G.add(t); }
    const car = PROPS.sports_car({ color: '#E3B33A' }); car.position.set(-14, 0, 26); car.rotation.y = Math.PI; G.add(car);
    return { group: G, lighting: o.lighting || 'day', views: { aerial: { pos: [76, 92, 80], target: [13, 0, 1], fov: 42 }, aerial2: { pos: [-60, 88, 70], target: [4, 0, 0], fov: 42 }, top: { pos: [8, 150, 18], target: [8, 0, 0], fov: 40 } }, shadowRadius: 80 };
  },
  beach: (o = {}) => {
    const G = new THREE.Group(); G.add(ground(400, 200, TX.sandTex(), [40, 20]));
    const sea = ground(1400, 700, TX.oceanTex('#1C6FB5'), [70, 35], '#FFFFFF', { rough: 0.2 }); sea.position.set(0, -0.15, -380); G.add(sea);
    for (const [x, z] of [[-12, -8], [14, -12], [22, -2]]) { const p = palmTree(1.3); p.position.set(x, 0, z); G.add(p); }
    const um = PROPS.umbrella({ color: '#E2453A' }); um.position.set(6, 0, -6); G.add(um);
    for (let i = 0; i < 6; i++) { const c = cloud(5); c.position.set((i - 3) * 60, 50, -220); G.add(c); }
    return { group: G, lighting: o.lighting || 'day', views: {} };
  },
  sea: (o = {}) => {
    const G = new THREE.Group(); const sea = ground(2000, 2000, TX.oceanTex('#1A69B0'), [140, 140], '#FFFFFF', { rough: 0.15, metal: 0.1 }); G.add(sea);
    const coast = cityGrid({ tiles: 10, tile: 24, seed: 31, downtown: false }); coast.position.set(-60, 0.5, -320); G.add(coast);
    const beach = ground(240, 30, TX.sandTex(), [20, 3]); beach.position.set(-60, 0.4, -195); G.add(beach);
    return { group: G, lighting: o.lighting || 'day', views: { aerial: { pos: [60, 50, 80], target: [0, 0, 0], fov: 46 } }, shadowRadius: 50 };
  },
};
export const SET_TYPES = Object.keys(SETS);
