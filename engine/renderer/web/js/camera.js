// Shot framing + camera moves. Encodes the measured camera language of the reference:
// centre-framed subjects, low-angle bias, slow push-ins (~2.7%/s), rare pans, punch-ins for drama.
import * as THREE from 'three';
import { RIG } from './characters.js';

const SIDE_AZ = { front: 0, three_quarter_left: 32, three_quarter_right: -32, left: 32, right: -32, profile_left: 85, profile_right: -85, back: 180, ots_left: 155, ots_right: -155 };
const ANGLE_EL = { eye: 3, low: -13, worm: -30, high: 24, top: 68, overhead: 88 };

export function subjectFocus(subject, size) {
  if (!subject) return new THREE.Vector3(0, 2.7, 0);
  if (subject.avatar) { // uses live world positions so sitting / lying / leaning poses frame correctly
    const a = subject.avatar; a.root.updateMatrixWorld(true);
    const head = new THREE.Vector3(), torso = new THREE.Vector3(), feet = a.root.position.clone();
    a.head.getWorldPosition(head); a.torso.getWorldPosition(torso);
    switch (size) {
      case 'ECU': return head.clone().add(new THREE.Vector3(0, 0.02, 0));
      case 'CU': return head.clone().lerp(torso, 0.18);
      case 'MCU': return head.clone().lerp(torso, 0.5);
      case 'MS': return head.clone().lerp(torso, 0.78);
      default: return head.clone().lerp(feet, 0.5);
    }
  }
  if (subject.object) { const b = new THREE.Box3().setFromObject(subject.object); const c = new THREE.Vector3(); b.getCenter(c); return c; }
  return new THREE.Vector3(0, 2.7, 0);
}

// Build a function p(0..1) -> {pos, target, fov} for this shot.
export function planCamera(cam, ctx) {
  const st = ctx.style.camera; const T = Math.max(0.3, ctx.duration);
  const size = cam.size || 'MS';
  let fov = cam.fov || st.fov_deg[size] || 40;
  let pos, target;
  const facing = ctx.subjectFacing || 0;
  if (cam.view && ctx.views && ctx.views[cam.view]) {
    const v = ctx.views[cam.view]; pos = new THREE.Vector3(...v.pos); target = new THREE.Vector3(...v.target); fov = cam.fov || v.fov || fov;
    if (ctx.origin) { pos.add(ctx.origin); target.add(ctx.origin); }
  } else {
    const focus = ctx.focus.clone();
    if (size === 'INSERT' && ctx.subjectSize) fov = st.fov_deg.INSERT;
    const hf = (size === 'INSERT' && ctx.subjectSize) ? ctx.subjectSize * 1.3 * (cam.dist_mult || 1) : (st.frame_height_units[size] || 6.6) * (cam.dist_mult || 1);
    const D = (hf / 2) / Math.tan(fov * Math.PI / 360);
    // v2: un-specified shots get the references' variety: a slight low angle and a 3/4 azimuth that changes cut to cut
    const seed = ctx.seed || 0, cyc = st.default_az_cycle || [0];
    const azVar = (cam.side == null && cam.az_offset == null && ['ECU', 'CU', 'MCU', 'MS'].includes(size)) ? cyc[seed % cyc.length] : 0;
    const az = ((SIDE_AZ[cam.side] ?? 0) + facing + (cam.az_offset || 0) + azVar) * Math.PI / 180;
    const el = (cam.elevation ?? (ctx.lying && cam.angle === 'high' && st.sleep_elevation ? st.sleep_elevation : null) ?? (cam.angle ? ANGLE_EL[cam.angle] : (st.default_elevation?.[size] ?? 3)) ?? 3) * Math.PI / 180;
    const dir = new THREE.Vector3(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el));
    // composition: actor subjects are anchored by the head (keeps the face clear of the caption at 74%)
    let look;
    if (ctx.anchor && size !== 'EWS' && size !== 'INSERT') {
      const hy = cam.screen_y ?? (cam.look_up ? st.look_up_head_screen_y : (st.head_screen_y[size] ?? 0.33));
      look = ctx.anchor.clone(); look.y -= (0.5 - hy) * hf;
    } else {
      const sy = cam.screen_y ?? (cam.look_up ? 0.62 : 0.5);
      look = focus.clone(); look.y -= (0.5 - sy) * hf;
    }
    pos = look.clone().addScaledVector(dir, D);
    if (ctx.ceilY && pos.y > ctx.ceilY - 0.7 && dir.y > 0.05) { // stay under the ceiling: come closer and widen the lens to keep the framing
      const D2 = Math.max(1.5, (ctx.ceilY - 0.7 - look.y) / dir.y); fov = Math.min(100, 2 * Math.atan((hf / 2) / D2) * 180 / Math.PI); pos = look.clone().addScaledVector(dir, D2); }
    if (pos.y < 0.35) pos.y = 0.35;
    target = look;
    if (cam.look_up) { target.y += hf * 0.12; }
    if (cam.offset) { pos.add(new THREE.Vector3(...cam.offset)); target.add(new THREE.Vector3(...cam.offset)); }
  }
  const move = cam.move || 'push_in';
  const rate = cam.rate ?? ({ push_in: st.push_in_rate_per_s_measured, punch_in: st.punch_in_rate_per_s_measured, pull_out: st.pull_out_rate_per_s, slow_push: 0.015 }[move] ?? 0);
  const startPos = pos.clone(), startTarget = target.clone();
  const offsetVec = startPos.clone().sub(startTarget);
  const dist0 = offsetVec.length();
  const right = new THREE.Vector3().crossVectors(offsetVec.clone().normalize(), new THREE.Vector3(0, 1, 0)).normalize();
  return p => {
    const tt = p * T; const P = startPos.clone(), Tg = startTarget.clone();
    switch (move) {
      case 'push_in': case 'punch_in': case 'slow_push': { const d = dist0 / Math.pow(1 + rate, tt); P.copy(Tg).addScaledVector(offsetVec.clone().normalize(), d); break; }
      case 'pull_out': { const d = dist0 * Math.pow(1 + rate, tt); P.copy(Tg).addScaledVector(offsetVec.clone().normalize(), d); break; }
      case 'orbit_left': case 'orbit_right': { const a = (move === 'orbit_left' ? 1 : -1) * (cam.deg_per_s ?? st.orbit_deg_per_s * 1.4) * tt * Math.PI / 180; const o = offsetVec.clone().applyAxisAngle(new THREE.Vector3(0, 1, 0), a); P.copy(Tg).add(o); P.addScaledVector(offsetVec.clone().normalize(), -dist0 * 0.012 * tt); break; }
      case 'crane_up': case 'crane_down': { const s = move === 'crane_up' ? 1 : -1; P.y += s * dist0 * 0.06 * tt; Tg.y += s * dist0 * 0.03 * tt; break; }
      case 'tilt_up': case 'tilt_down': { const s = move === 'tilt_up' ? 1 : -1; Tg.y += s * dist0 * (cam.tilt_speed ?? 0.09) * tt; break; }
      case 'truck_left': case 'truck_right': { const s = move === 'truck_left' ? 1 : -1; const k = dist0 * 0.035 * tt * s; P.addScaledVector(right, k); Tg.addScaledVector(right, k); break; }
      case 'drift': { P.addScaledVector(right, dist0 * 0.02 * tt); P.addScaledVector(offsetVec.clone().normalize(), -dist0 * 0.01 * tt); break; }
      default: break; // static
    }
    if (ctx.ceilY && P.y > ctx.ceilY - 0.5) P.y = ctx.ceilY - 0.5;
    return { pos: P, target: Tg, fov, focusDist: P.distanceTo(ctx.anchor || ctx.focus || Tg) };
  };
}
