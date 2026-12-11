// Headless interaction layer: one registry for every way the player acts on
// the world, evaluated from the camera each frame without touching the DOM.
//   kind 'use'       press E / tap while the object is targeted
//   kind 'gaze'      hold the gaze on it for `dwell` seconds (gaze alignment)
//   kind 'proximity' fires when the player enters `radius`
//   kind 'blink'     fires when the eyes reopen after `minClosed` s inside `radius`
//   kind 'still'     stay motionless `duration` s inside `radius`
// Every event goes to the bus ('interact.focus', 'interact.use', 'interact.aligned'...)
// The game's GazeSystem/BlinkSystem are left untouched: toGazeTarget() and
// toBlinkShift() convert a studio interactable into their own formats.
const v3 = () => ({ x: 0, y: 0, z: 0 });

export class InteractionSystem {
  constructor({ bus = null, occluder = null } = {}) {
    this.bus = bus; this.items = new Map(); this.focus = null; this.progress = 0;
    this.occluder = occluder; // (from, to) => bool   line of sight (CollisionWorld.raycast)
    this.eyes = 0; this.closedT = 0; this.wasClosed = false; this.inside = new Set(); this.stillT = 0;
  }
  add(def) {
    const it = { kind: 'use', radius: 0.8, range: 6, dwell: 1.2, minClosed: 1.2, duration: 3, once: false, enabled: () => true, ...def, done: false, count: 0 };
    if (!it.id) throw new Error('interactable sans id');
    this.items.set(it.id, it); return it;
  }
  remove(id) { this.items.delete(id); if (this.focus?.id === id) this.setFocus(null); this.inside.delete(id); }
  get(id) { return this.items.get(id); }
  pos(it) { return typeof it.pos === 'function' ? it.pos() : it.pos; }
  active(it) { return !it.done && it.enabled(); }

  // camera: { position, forward } (plain objects or three Vector3); player: feet position; dt seconds
  update(dt, { eye, forward, player, eyes = 0, speed = 0 }) {
    // --- targeting (use + gaze): smallest angular distance inside the object's apparent radius
    let best = null, bestScore = 1;
    for (const it of this.items.values()) {
      if ((it.kind !== 'use' && it.kind !== 'gaze') || !this.active(it)) continue;
      const p = this.pos(it), dx = p.x - eye.x, dy = p.y - eye.y, dz = p.z - eye.z, dist = Math.hypot(dx, dy, dz);
      if (dist > it.range || dist < 0.1) continue;
      const dot = (dx * forward.x + dy * forward.y + dz * forward.z) / dist;
      const ang = Math.acos(Math.max(-1, Math.min(1, dot))), angR = Math.atan(it.radius / dist) + 0.03;
      const score = ang / angR;
      if (score < bestScore && !this.occluded(eye, p, dist, it.radius)) { best = it; bestScore = score; }
    }
    if (eyes > 0.9) best = null; // nothing is seen with the eyes closed
    if (best !== this.focus) this.setFocus(best);
    if (this.focus?.kind === 'gaze') {
      this.progress = Math.min(1, this.progress + dt / this.focus.dwell);
      this.bus?.emit('interact.gazeProgress', { id: this.focus.id, k: this.progress });
      if (this.progress >= 1) this.fire(this.focus, 'aligned');
    } else this.progress = Math.max(0, this.progress - dt * 2);

    // --- proximity / stillness
    this.stillT = speed < 0.08 ? this.stillT + dt : 0;
    for (const it of this.items.values()) {
      if (!this.active(it) || (it.kind !== 'proximity' && it.kind !== 'still' && it.kind !== 'blink')) continue;
      const p = this.pos(it), d = Math.hypot(p.x - player.x, p.z - player.z), inside = d <= it.radius;
      const was = this.inside.has(it.id);
      if (inside && !was) { this.inside.add(it.id); if (it.kind === 'proximity') this.fire(it, 'enter'); }
      if (!inside && was) { this.inside.delete(it.id); this.bus?.emit('interact.exit', { id: it.id }); it.onExit?.(it); }
      if (it.kind === 'still' && inside && this.stillT >= it.duration && !it._stillFired) { it._stillFired = true; this.fire(it, 'still'); }
      if (it.kind === 'still' && (!inside || this.stillT < it.duration)) it._stillFired = false;
    }
    // --- eyes: blink interactions fire on reopening
    const closed = eyes > 0.92;
    if (closed) { this.closedT += dt; this.wasClosed = true; }
    else if (this.wasClosed && eyes < 0.5) {
      const c = this.closedT; this.closedT = 0; this.wasClosed = false;
      this.bus?.emit('player.eyesReopened', { closed: c });
      for (const it of this.items.values()) if (it.kind === 'blink' && this.active(it) && this.inside.has(it.id) && c >= it.minClosed) this.fire(it, 'blink', { closed: c });
    }
    this.eyes = eyes;
  }
  // line of sight to the object's surface, not its centre: an object never hides itself
  occluded(eye, p, dist, radius) {
    if (!this.occluder) return false;
    const k = Math.max(0, (dist - radius * 1.3) / dist);
    return this.occluder(eye, { x: eye.x + (p.x - eye.x) * k, y: eye.y + (p.y - eye.y) * k, z: eye.z + (p.z - eye.z) * k });
  }
  setFocus(it) {
    if (this.focus) { this.bus?.emit('interact.blur', { id: this.focus.id }); this.focus.onBlur?.(this.focus); }
    this.focus = it; this.progress = 0;
    if (it) { this.bus?.emit('interact.focus', { id: it.id, kind: it.kind, label: it.label }); it.onFocus?.(it); }
  }
  // the "use" button
  use() {
    const it = this.focus;
    if (!it || it.kind !== 'use') return false;
    this.fire(it, 'use'); return true;
  }
  fire(it, how, extra = {}) {
    it.count++;
    if (it.once) it.done = true;
    if (how === 'aligned') this.progress = 0;
    this.bus?.emit(`interact.${how}`, { id: it.id, ...extra });
    it.onInteract?.(it, how, extra);
    if (it.done && this.focus === it) this.setFocus(null);
  }
  // ---- adapters to the game's existing systems (no replacement)
  toGazeTarget(id) {
    const it = this.items.get(id);
    return { id: it.id, pos: () => this.pos(it), radius: it.radius, range: it.range, label: it.label, dwell: it.kind === 'gaze' ? it.dwell : 0,
      act: it.kind === 'use' ? () => this.fire(it, 'use') : undefined, onAligned: it.kind === 'gaze' ? () => this.fire(it, 'aligned') : undefined, once: it.once, enabled: () => this.active(it) };
  }
  toBlinkShift(id) {
    const it = this.items.get(id);
    return { id: it.id, minClosed: it.minClosed, once: it.once, zone: (p) => Math.hypot(p.x - this.pos(it).x, p.z - this.pos(it).z) <= it.radius, enabled: () => this.active(it), onReopen: (c) => this.fire(it, 'blink', { closed: c }) };
  }
}
export { v3 };
