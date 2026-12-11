// Declarative triggers: when a condition becomes true, run actions.
//   { id, when: { zone: { x, z, r } } | { event: 'puzzle.solved', match: { id } } | { flag: 'cond expr' }
//               | { time: 12 } (seconds since start) | { all: [when...] } | { any: [when...] },
//     once: true, cooldown: 0,
//     do: [{ emit: 'name', payload }, { set: { flag: v } }, { dialogue: 'graph-id', priority }, { dimension: 'id', duration },
//          { call: 'handler', arg }] }
// Edge-triggered: a zone fires on entry, a flag condition on becoming true.
import { check } from './Condition.js';

export class TriggerSystem {
  constructor({ bus, save, handlers = {} }) { this.bus = bus; this.save = save; this.handlers = handlers; this.list = []; this.t = 0; this.events = new Map(); this.offs = []; }
  add(def) {
    const tr = { once: true, cooldown: 0, ...def, fired: 0, last: -Infinity, prev: false };
    this.list.push(tr);
    for (const ev of eventsOf(tr.when)) if (!this.events.has(ev)) {
      this.events.set(ev, []);
      this.offs.push(this.bus.on(ev, (p) => { this.events.get(ev).push(p); }));
    }
    return tr;
  }
  update(dt, { player }) {
    this.t += dt;
    for (const tr of this.list) {
      if (tr.once && tr.fired) continue;
      const now = this.test(tr.when, player);
      if (now && !tr.prev && this.t - tr.last >= tr.cooldown) this.fire(tr);
      tr.prev = now && !hasEvent(tr.when); // events are instantaneous: they can fire again next time
    }
    for (const q of this.events.values()) q.length = 0;
  }
  test(w, player) {
    if (w.all) return w.all.every((x) => this.test(x, player));
    if (w.any) return w.any.some((x) => this.test(x, player));
    if (w.zone) return !!player && Math.hypot(player.x - w.zone.x, player.z - w.zone.z) <= w.zone.r;
    if (w.flag) return check(w.flag, (k) => this.save.get(k));
    if (w.time !== undefined) return this.t >= w.time;
    if (w.event) return (this.events.get(w.event) || []).some((p) => !w.match || Object.entries(w.match).every(([k, v]) => p?.[k] === v));
    return false;
  }
  fire(tr) {
    tr.fired++; tr.last = this.t;
    this.bus.emit('trigger.fired', { id: tr.id });
    for (const a of tr.do || []) {
      if (a.emit) this.bus.emit(a.emit, a.payload || {});
      if (a.set) for (const [k, v] of Object.entries(a.set)) this.save.set(k, v);
      if (a.dialogue) this.handlers.dialogue?.(a.dialogue, a);
      if (a.dimension) this.handlers.dimension?.(a.dimension, a);
      if (a.call) this.handlers[a.call]?.(a.arg, a);
    }
  }
  dispose() { this.offs.forEach((f) => f()); }
}
const eventsOf = (w) => (w.event ? [w.event] : [...(w.all || []), ...(w.any || [])].flatMap(eventsOf));
const hasEvent = (w) => eventsOf(w).length > 0;
