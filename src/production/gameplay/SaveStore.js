// Versioned save slots with migrations and an integrity check. Same flag API
// as the game's SaveSystem (has/get/set/inc/choice/save/load), so the existing
// DialogueSystem and the studio systems both run on it. The chapter-1 save
// ('aoe.save.chapter1', version 2) is imported read-only by importLegacy():
// nothing in the shipped game changes.
export const STORE_VERSION = 3;
const MIGRATIONS = {
  // 2 -> 3: game SaveSystem format -> studio format (adds slot metadata)
  2: (s) => ({ ...s, version: 3, meta: { chapter: s.checkpoint ? 'threshold' : null, migratedFrom: 2 } }),
};

export function checksum(str) { let h = 2166136261; for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); } return (h >>> 0).toString(16); }

export class MemoryStorage { constructor() { this.m = new Map(); } getItem(k) { return this.m.has(k) ? this.m.get(k) : null; } setItem(k, v) { this.m.set(k, String(v)); } removeItem(k) { this.m.delete(k); } }

export class SaveStore {
  constructor({ prefix = 'aoe.studio', slot = 'auto', storage = (typeof localStorage !== 'undefined' ? localStorage : new MemoryStorage()), bus = null } = {}) {
    this.prefix = prefix; this.slot = slot; this.storage = storage; this.bus = bus; this.state = this.fresh(); this.dirty = false;
  }
  fresh() { return { version: STORE_VERSION, checkpoint: null, flags: {}, choices: {}, playTime: 0, savedAt: 0, meta: {} }; }
  key(slot = this.slot) { return `${this.prefix}.${slot}`; }
  has(f) { return !!this.state.flags[f]; }
  get(f, d) { return f in this.state.flags ? this.state.flags[f] : d; }
  set(f, v = true) { this.state.flags[f] = v; this.dirty = true; this.bus?.emit('save.flag', { flag: f, value: v }); }
  inc(f, n = 1) { this.set(f, (this.state.flags[f] || 0) + n); return this.state.flags[f]; }
  choice(id, v) { if (v !== undefined) { this.state.choices[id] = v; this.dirty = true; } return this.state.choices[id]; }
  get flags() { return this.state.flags; }

  save(checkpoint, slot = this.slot) {
    if (checkpoint) this.state.checkpoint = checkpoint;
    this.state.savedAt = Date.now();
    const body = JSON.stringify(this.state);
    try { this.storage.setItem(this.key(slot), JSON.stringify({ sum: checksum(body), body })); this.dirty = false; this.bus?.emit('save.written', { slot, checkpoint: this.state.checkpoint }); return true; }
    catch (e) { this.bus?.emit('save.error', { slot, error: String(e) }); return false; }
  }
  // returns 'ok' | 'empty' | 'corrupt' | 'future'
  load(slot = this.slot) {
    const raw = this.storage.getItem(this.key(slot));
    if (!raw) return 'empty';
    let env; try { env = JSON.parse(raw); } catch (e) { return 'corrupt'; }
    if (!env || typeof env.body !== 'string' || checksum(env.body) !== env.sum) return 'corrupt';
    let s; try { s = JSON.parse(env.body); } catch (e) { return 'corrupt'; }
    const r = this.migrate(s); if (!r) return 'future';
    this.state = { ...this.fresh(), ...r }; this.slot = slot;
    this.bus?.emit('save.loaded', { slot, checkpoint: this.state.checkpoint });
    return 'ok';
  }
  migrate(s) {
    let v = s.version ?? 1;
    if (v > STORE_VERSION) return null;
    while (v < STORE_VERSION) { const m = MIGRATIONS[v]; if (!m) return null; s = m(s); v = s.version; }
    return s;
  }
  slots() {
    const out = [];
    for (const slot of ['auto', '1', '2', '3']) { const raw = this.storage.getItem(this.key(slot)); if (raw) { try { const b = JSON.parse(JSON.parse(raw).body); out.push({ slot, checkpoint: b.checkpoint, savedAt: b.savedAt }); } catch (e) { out.push({ slot, corrupt: true }); } } }
    return out;
  }
  remove(slot = this.slot) { this.storage.removeItem(this.key(slot)); }
  // autosave at most every `every` seconds when something changed
  tick(dt, every = 20) { this.state.playTime += dt; this._t = (this._t || 0) + dt; if (this.dirty && this._t >= every) { this._t = 0; this.save(); } }
  importLegacy(key = 'aoe.save.chapter1') {
    try { const s = JSON.parse(this.storage.getItem(key) || 'null'); if (!s || s.version !== 2) return false; const m = this.migrate(s); if (!m) return false; this.state = { ...this.fresh(), ...m }; return true; } catch (e) { return false; }
  }
}
