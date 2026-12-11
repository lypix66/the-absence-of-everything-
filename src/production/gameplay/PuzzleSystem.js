// Puzzles as small state machines fed by bus events. Each puzzle declares
// what it listens to and how it advances; the system persists progress in
// the save (flags 'puzzle.<id>.*'), emits 'puzzle.progress', 'puzzle.solved',
// 'puzzle.failed', 'puzzle.reset', and never needs code in the world.
//
//   { id, type: 'sequence', steps: ['stone.a', 'stone.c', 'stone.b'], on: 'interact.aligned', resetOnError: true }
//   { id, type: 'set', items: ['lamp.1', 'lamp.2', 'lamp.3'], on: 'interact.use' }          (any order, all needed)
//   { id, type: 'toggles', items: [...], target: [1, 0, 1], on: 'interact.use' }            (switches to a pattern)
//   { id, type: 'event', when: 'interact.blink', match: { id: 'mirror' } }                  (a single gesture)
//   { id, type: 'still', when: 'interact.still', match: { id: 'well' }, times: 1 }
//   requires: ['puzzle.other']  (solved first, else events are ignored)
export class PuzzleSystem {
  constructor({ bus, save = null }) {
    this.bus = bus; this.save = save; this.puzzles = new Map(); this.offs = [];
  }
  add(def) {
    const p = { resetOnError: true, requires: [], ...def, state: { i: 0, got: new Set(), toggles: def.target ? def.target.map(() => 0) : null, times: 0 }, solved: false };
    if (this.save?.has(`puzzle.${p.id}.solved`)) p.solved = true;
    const saved = this.save?.get(`puzzle.${p.id}.state`);
    if (saved && !p.solved) { p.state.i = saved.i ?? 0; p.state.got = new Set(saved.got || []); if (saved.toggles) p.state.toggles = saved.toggles; p.state.times = saved.times ?? 0; }
    this.puzzles.set(p.id, p);
    const ev = p.on || p.when;
    this.offs.push(this.bus.on(ev, (payload) => this.feed(p, payload)));
    return p;
  }
  ready(p) { return p.requires.every((r) => this.puzzles.get(r.replace(/^puzzle\./, ''))?.solved); }
  feed(p, payload) {
    if (p.solved || !this.ready(p)) return;
    const id = payload?.id, s = p.state;
    switch (p.type) {
      case 'sequence': {
        if (!p.steps.includes(id)) return;
        if (id === p.steps[s.i]) { s.i++; this.progress(p, s.i / p.steps.length); if (s.i >= p.steps.length) this.solve(p); }
        else { this.bus.emit('puzzle.failed', { id: p.id, got: id, expected: p.steps[s.i] }); if (p.resetOnError) this.reset(p); }
        break;
      }
      case 'set': if (p.items.includes(id) && !s.got.has(id)) { s.got.add(id); this.progress(p, s.got.size / p.items.length); if (s.got.size === p.items.length) this.solve(p); } break;
      case 'toggles': {
        const k = p.items.indexOf(id); if (k < 0) return;
        s.toggles[k] = 1 - s.toggles[k];
        const okN = s.toggles.filter((v, i) => v === p.target[i]).length;
        this.progress(p, okN / p.target.length, { toggles: [...s.toggles] });
        if (okN === p.target.length) this.solve(p);
        break;
      }
      case 'event': case 'still':
        if (p.match && !Object.entries(p.match).every(([k, v]) => payload?.[k] === v)) return;
        s.times++; this.progress(p, Math.min(1, s.times / (p.times ?? 1)));
        if (s.times >= (p.times ?? 1)) this.solve(p);
        break;
    }
    this.persist(p);
  }
  progress(p, k, extra = {}) { this.bus.emit('puzzle.progress', { id: p.id, k, ...extra }); }
  solve(p) { p.solved = true; this.save?.set(`puzzle.${p.id}.solved`, true); this.bus.emit('puzzle.solved', { id: p.id }); p.onSolved?.(p); }
  reset(p) { p.state = { i: 0, got: new Set(), toggles: p.target ? p.target.map(() => 0) : null, times: 0 }; this.bus.emit('puzzle.reset', { id: p.id }); this.persist(p); }
  persist(p) { if (this.save && !p.solved) this.save.set(`puzzle.${p.id}.state`, { i: p.state.i, got: [...p.state.got], toggles: p.state.toggles, times: p.state.times }); }
  isSolved(id) { return !!this.puzzles.get(id)?.solved; }
  dispose() { this.offs.forEach((f) => f()); this.offs = []; }
}
