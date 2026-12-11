// Studio event bus: the contract between departments. Gameplay, narration,
// audio and VFX never call each other directly: they emit and listen to named
// events ("puzzle.solved", "dialogue.line", "zone.enter"...). A listener on
// "puzzle.*" receives every puzzle event; "*" receives everything.
// The bus keeps a bounded history so tests can assert what happened, in order.
export class EventBus {
  constructor({ historySize = 500 } = {}) { this.map = new Map(); this.history = []; this.historySize = historySize; this.time = 0; }
  on(name, fn) {
    if (!this.map.has(name)) this.map.set(name, new Set());
    this.map.get(name).add(fn);
    return () => this.off(name, fn);
  }
  once(name, fn) { const off = this.on(name, (p, n) => { off(); fn(p, n); }); return off; }
  off(name, fn) { this.map.get(name)?.delete(fn); }
  // resolves with the payload of the next matching event
  wait(name, filter = () => true) { return new Promise((res) => { const off = this.on(name, (p) => { if (filter(p)) { off(); res(p); } }); }); }
  emit(name, payload = {}) {
    this.history.push({ name, payload, t: this.time });
    if (this.history.length > this.historySize) this.history.shift();
    const dot = name.indexOf('.');
    const keys = [name, dot > 0 ? name.slice(0, dot) + '.*' : null, '*'];
    for (const k of keys) {
      const set = k && this.map.get(k);
      if (!set) continue;
      for (const fn of [...set]) {
        try { fn(payload, name); } catch (e) { console.error(`[bus] ${name}:`, e); }
      }
    }
  }
  tick(dt) { this.time += dt; }
  count(name) { return this.history.filter((h) => h.name === name).length; }
  last(name) { for (let i = this.history.length - 1; i >= 0; i--) if (this.history[i].name === name) return this.history[i].payload; return undefined; }
  names() { return this.history.map((h) => h.name); }
}
