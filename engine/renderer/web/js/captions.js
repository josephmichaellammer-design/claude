// Single-word captions with the measured spring "pop" (keyframes sampled frame-by-frame from the reference).
export class Captions {
  constructor(style, fps, W, H, words) {
    this.c = style; this.fps = fps; this.W = W; this.H = H; this.words = words || [];
    this.lead = (style.lead_frames ?? 1) / fps;
  }
  current(t) {
    let lo = 0, hi = this.words.length - 1, idx = -1;
    while (lo <= hi) { const m = (lo + hi) >> 1; if (this.words[m].t - this.lead <= t) { idx = m; lo = m + 1; } else hi = m - 1; }
    return idx;
  }
  draw(ctx, t) {
    const i = this.current(t); if (i < 0) return;
    const w = this.words[i]; if (w.hide_after != null && t > w.hide_after) return;
    const c = this.c, kf = c.pop_keyframes_measured;
    const age = (t - (w.t - this.lead)) * this.fps;
    let s = 1; if (age < kf.length - 1) { const k = Math.max(0, Math.floor(age)), f = age - k; s = kf[k] + (kf[Math.min(k + 1, kf.length - 1)] - kf[k]) * f; }
    let fs = c.font_px * (this.W / 1080);
    ctx.font = `${c.font_weight} ${fs}px ${c.font_family}`;
    const maxW = this.W * c.max_width_frac; const mw = ctx.measureText(w.text).width;
    if (mw > maxW) { fs *= maxW / mw; ctx.font = `${c.font_weight} ${fs}px ${c.font_family}`; }
    const x = this.W / 2, y = this.H * c.center_y_frac_measured;
    ctx.save(); ctx.translate(x, y); ctx.scale(s, s);
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round'; ctx.miterLimit = 2;
    const sw = c.stroke_px * (this.W / 1080) * 2;
    ctx.shadowColor = c.shadow.color; ctx.shadowBlur = c.shadow.blur; ctx.shadowOffsetX = c.shadow.offset_x; ctx.shadowOffsetY = c.shadow.offset_y;
    ctx.lineWidth = sw; ctx.strokeStyle = c.stroke; ctx.strokeText(w.text, 0, 0);
    ctx.shadowColor = 'transparent';
    ctx.fillStyle = c.fill_measured; ctx.fillText(w.text, 0, 0);
    ctx.restore();
  }
}
