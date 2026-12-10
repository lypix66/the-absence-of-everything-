// Progress persistence (localStorage). Checkpoints are named story beats; the
// world knows how to rebuild its state from them. Flags and choices are kept
// so dialogue conditions and the ending survive a reload.
const VERSION = 2;

export class SaveSystem {
  constructor(key = 'aoe.save.chapter1') {
    this.key = key;
    this.state = this.fresh();
  }
  fresh() { return { version: VERSION, checkpoint: null, flags: {}, choices: {}, playTime: 0, savedAt: 0 }; }
  load() {
    try {
      const raw = localStorage.getItem(this.key);
      if (!raw) return false;
      const s = JSON.parse(raw);
      if (s.version !== VERSION) return false;
      this.state = { ...this.fresh(), ...s };
      return !!this.state.checkpoint;
    } catch (e) { return false; }
  }
  exists() { try { const s = JSON.parse(localStorage.getItem(this.key) || 'null'); return !!(s && s.version === VERSION && s.checkpoint); } catch (e) { return false; } }
  save(checkpoint) {
    if (checkpoint) this.state.checkpoint = checkpoint;
    this.state.savedAt = Date.now();
    try { localStorage.setItem(this.key, JSON.stringify(this.state)); return true; } catch (e) { return false; }
  }
  reset() { this.state = this.fresh(); try { localStorage.removeItem(this.key); } catch (e) { /* ignore */ } }
  get flags() { return this.state.flags; }
  has(f) { return !!this.state.flags[f]; }
  get(f, d) { return f in this.state.flags ? this.state.flags[f] : d; }
  set(f, v = true) { this.state.flags[f] = v; }
  inc(f, n = 1) { this.state.flags[f] = (this.state.flags[f] || 0) + n; return this.state.flags[f]; }
  choice(id, v) { if (v !== undefined) this.state.choices[id] = v; return this.state.choices[id]; }
}
