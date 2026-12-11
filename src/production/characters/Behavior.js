// Behaviour trees for characters. A node is ticked with (ctx, dt) and returns
// 'success' | 'failure' | 'running'. Composites keep their running child so a
// long action (walking, talking) resumes next frame. Leaves are plain
// functions, so behaviours stay readable data:
//   sel(seq(cond(c => c.playerNear(3)), act(c => c.face(c.player))), wander(...))
export const S = 'success', F = 'failure', R = 'running';

class Node { reset() {} }
class Seq extends Node {
  constructor(kids) { super(); this.kids = kids; this.i = 0; }
  tick(c, dt) {
    // guards (conditions) before the running child are re-checked every tick: a running action stops when its guard fails
    for (let j = 0; j < this.i; j++) if (this.kids[j].isCond && this.kids[j].tick(c, dt) === F) { this.reset(); return F; }
    while (this.i < this.kids.length) { const r = this.kids[this.i].tick(c, dt); if (r === R) return R; if (r === F) { this.reset(); return F; } this.i++; } this.reset(); return S; }
  reset() { this.i = 0; this.kids.forEach((k) => k.reset()); }
}
class Sel extends Node {
  // reactive selector: re-evaluates higher-priority branches every tick
  constructor(kids) { super(); this.kids = kids; this.running = -1; }
  tick(c, dt) {
    for (let i = 0; i < this.kids.length; i++) {
      const r = this.kids[i].tick(c, dt);
      if (r === F) continue;
      if (this.running >= 0 && this.running !== i) this.kids[this.running].reset();
      this.running = r === R ? i : -1;
      return r;
    }
    if (this.running >= 0) this.kids[this.running].reset();
    this.running = -1; return F;
  }
  reset() { this.running = -1; this.kids.forEach((k) => k.reset()); }
}
class Leaf extends Node { constructor(fn, onReset) { super(); this.fn = fn; this.st = {}; this.onReset = onReset; } tick(c, dt) { return this.fn(c, dt, this.st); } reset() { this.onReset?.(this.st); this.st = {}; } }
class Wait extends Node { constructor(sec) { super(); this.sec = sec; this.t = 0; } tick(c, dt) { this.t += dt; const lim = typeof this.sec === 'function' ? (this.lim ??= this.sec(c)) : this.sec; if (this.t >= lim) { this.reset(); return S; } return R; } reset() { this.t = 0; this.lim = undefined; } }
class Not extends Node { constructor(k) { super(); this.k = k; } tick(c, dt) { const r = this.k.tick(c, dt); return r === R ? R : r === S ? F : S; } reset() { this.k.reset(); } }
class Cooldown extends Node {
  constructor(sec, k) { super(); this.sec = sec; this.k = k; this.until = -Infinity; }
  tick(c, dt) { const now = c.time ?? 0; if (now < this.until) return F; const r = this.k.tick(c, dt); if (r !== R) this.until = now + this.sec; return r; }
  reset() { this.k.reset(); }
}
class Repeat extends Node { constructor(k) { super(); this.k = k; } tick(c, dt) { const r = this.k.tick(c, dt); if (r !== R) this.k.reset(); return R; } reset() { this.k.reset(); } }

export const seq = (...k) => new Seq(k);
export const sel = (...k) => new Sel(k);
export const cond = (fn) => { const l = new Leaf((c) => (fn(c) ? S : F)); l.isCond = true; return l; };
export const act = (fn, onReset) => new Leaf(fn, onReset);
export const wait = (sec) => new Wait(sec);
export const not = (k) => new Not(k);
export const cooldown = (sec, k) => new Cooldown(sec, k);
export const repeat = (k) => new Repeat(k);

// ---- reusable behaviours. ctx = Character (see Character.js): agent, animator, face, rng, player, time, bus
// walk to a destination; succeeds on arrival, fails if no path
export const goTo = (dest) => act((c, dt, st) => {
  if (!st.started) { const d = typeof dest === 'function' ? dest(c) : dest; st.started = true; if (!d || !c.agent.goTo(d.x, d.z)) return F; }
  return c.agent.arrived ? S : R;
}, () => {});
export const wander = ({ area, pause = [2, 5] }) => repeat(seq(
  goTo((c) => ({ x: c.rng.range(area.x0, area.x1), z: c.rng.range(area.z0, area.z1) })),
  act((c) => { c.animator.lookAt(null); return S; }),
  wait((c) => c.rng.range(...pause)),
));
export const follow = ({ target, distance = 2.2, repathEvery = 0.6 }) => act((c, dt, st) => {
  const t = target(c); if (!t) return F;
  const d = Math.hypot(t.x - c.agent.pos.x, t.z - c.agent.pos.z);
  st.t = (st.t ?? repathEvery) + dt;
  if (d > distance && st.t >= repathEvery) { st.t = 0; c.agent.goTo(t.x, t.z); }
  if (d <= distance) c.agent.stop();
  return R;
});
// notice the player: stop, turn the head (and the body if needed) towards them
export const notice = ({ range = 4 }) => seq(
  cond((c) => c.player && c.distanceTo(c.player) < range),
  act((c) => { c.agent.stop(); c.animator.lookAt(() => c.playerHead(), 1); c.faceTowards(c.player, 0.9); return R; }, () => {}),
);
// step aside when the player walks straight at the character
export const stepAside = ({ range = 1.6 }) => seq(
  cond((c) => c.player && c.distanceTo(c.player) < range && c.playerSpeed() > 0.5),
  act((c, dt, st) => {
    if (!st.go) { const dx = c.agent.pos.x - c.player.x, dz = c.agent.pos.z - c.player.z, d = Math.hypot(dx, dz) || 1; st.go = c.agent.goTo(c.agent.pos.x + (-dz / d) * 1.6 + dx / d * 0.5, c.agent.pos.z + (dx / d) * 1.6 + dz / d * 0.5); c.bus?.emit('npc.stepAside', { id: c.id }); }
    return c.agent.arrived ? S : R;
  }),
);
