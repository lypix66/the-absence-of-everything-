// "Regarder devient une action." The gaze system finds the interactive element
// the player is precisely looking at (angular distance, range, line of sight)
// and drives a discreet synchronisation ring around the reticle.
//
// Target: { id, pos: Vector3 | () => Vector3, radius, range, label,
//           dwell (s, hold the gaze; 0 = observation only),
//           act (press E / tap: immediate action), onAligned, onFocus, onBlur,
//           enabled: () => bool, once, level (1..5, for documentation/HUD tint),
//           glow(k) (optional feedback on the object) }
import { Vector3 } from 'three';
import { G } from '../render/glsl.js';

const _d = new Vector3(), _f = new Vector3();

export class GazeSystem {
  constructor(game) {
    this.game = game;
    this.targets = [];
    this.focus = null;
    this.progress = 0;
    this.blocked = null; // (from, to) => bool  line-of-sight test from the world
    const $ = (id) => document.getElementById(id);
    this.el = { ring: $('gaze'), arc: $('gaze-arc'), label: $('gaze-label') };
    this.C = 2 * Math.PI * 15;
    if (this.el.arc) { this.el.arc.style.strokeDasharray = this.C; this.el.arc.style.strokeDashoffset = this.C; }
  }
  add(t) { this.targets.push({ radius: 1, range: 14, dwell: 0, once: true, level: 1, ...t, done: false }); return t; }
  remove(id) { this.targets = this.targets.filter((t) => t.id !== id); if (this.focus?.id === id) this.setFocus(null); }
  get(id) { return this.targets.find((t) => t.id === id); }
  posOf(t) { return typeof t.pos === 'function' ? t.pos() : t.pos; }

  update(dt, camera, { suspended = false } = {}) {
    let best = null, bestScore = 1;
    if (!suspended) {
      camera.getWorldDirection(_f);
      for (const t of this.targets) {
        if (t.done || (t.enabled && !t.enabled())) continue;
        const p = this.posOf(t);
        _d.copy(p).sub(camera.position);
        const dist = _d.length();
        if (dist > t.range || dist < 0.2) continue;
        const ang = Math.acos(Math.min(1, _d.dot(_f) / dist));
        const angR = Math.atan(t.radius / dist) + 0.03;
        const score = ang / angR;
        if (score < bestScore) { best = t; bestScore = score; }
      }
      if (best && this.blocked && this.blocked(camera.position, this.posOf(best))) best = null;
    }
    if (best !== this.focus) this.setFocus(best);
    const t = this.focus;
    if (t && t.dwell > 0) {
      this.progress = Math.min(1, this.progress + dt / t.dwell);
      if (this.progress >= 1) this.align(t);
    } else this.progress = Math.max(0, this.progress - dt * 2);
    if (t?.glow) t.glow(0.35 + this.progress * 0.65);
    this.draw();
  }

  setFocus(t) {
    const prev = this.focus;
    if (prev) { prev.onBlur?.(); prev.glow?.(0); }
    this.focus = t; this.progress = 0;
    if (t) { t.onFocus?.(); this.game.audio.tick(1900, 0.008); }
    const { ui } = this.game;
    ui.prompt(t && t.act ? `<kbd>E</kbd> ${t.label}` : null);
    if (this.el.label) {
      this.el.label.textContent = t ? (t.act ? '' : (t.label || '')) : '';
      this.el.label.classList.toggle('show', !!(t && !t.act && t.label));
    }
    if (this.el.ring) {
      this.el.ring.classList.toggle('on', !!t);
      this.el.ring.dataset.level = t ? t.level : 0;
    }
  }

  align(t) {
    this.game.audio.alignChime?.(t.level);
    if (t.once) t.done = true;
    this.progress = 0;
    this.el.ring?.classList.add('flash');
    setTimeout(() => this.el.ring?.classList.remove('flash'), 600);
    const cb = t.onAligned;
    if (t.once) this.setFocus(null);
    cb?.(t);
  }

  interact() {
    const t = this.focus;
    if (t && t.act) { t.act(t); if (t.once && !t.dwell) { t.done = true; this.setFocus(null); } return true; }
    return false;
  }

  draw() {
    if (!this.el.arc) return;
    this.el.arc.style.strokeDashoffset = this.C * (1 - this.progress);
    G.uGaze && (G.uGaze.value = this.progress);
  }
}
