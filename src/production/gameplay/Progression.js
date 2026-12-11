// Narrative progression as a graph of beats. A beat becomes available when
// its requirements hold (flags, solved puzzles, finished conversations) and
// completes on an event; completing a beat sets its flag, saves a checkpoint
// and emits 'story.beat'. validate() proves the graph can be finished:
// every beat reachable, no unknown requirement, no cycle, one ending at least.
//   { id: 'meet-keeper', requires: ['arrive'], completeOn: 'dialogue.end', match: { id: 'keeper-intro' }, checkpoint: 'plaza', ending: false }
export class Progression {
  constructor({ bus, save, beats = [] }) {
    this.bus = bus; this.save = save; this.beats = new Map(); this.offs = [];
    for (const b of beats) this.add(b);
  }
  add(b) {
    const beat = { requires: [], ...b };
    this.beats.set(beat.id, beat);
    if (beat.completeOn) this.offs.push(this.bus.on(beat.completeOn, (p) => {
      if (this.done(beat.id) || !this.available(beat.id)) return;
      if (beat.match && !Object.entries(beat.match).every(([k, v]) => p?.[k] === v)) return;
      this.complete(beat.id);
    }));
    return beat;
  }
  done(id) { return !!this.save.has(`beat.${id}`); }
  available(id) { const b = this.beats.get(id); return !!b && !this.done(id) && b.requires.every((r) => this.req(r)); }
  req(r) {
    if (r.startsWith('flag:')) { const f = r.slice(5); return f.startsWith('!') ? !this.save.has(f.slice(1)) : this.save.has(f); }
    if (r.startsWith('puzzle:')) return this.save.has(`puzzle.${r.slice(7)}.solved`);
    return this.done(r);
  }
  complete(id) {
    const b = this.beats.get(id); if (!b || this.done(id)) return false;
    this.save.set(`beat.${id}`, true);
    if (b.set) for (const [k, v] of Object.entries(b.set)) this.save.set(k, v);
    if (b.checkpoint && this.save.save) this.save.save(b.checkpoint);
    this.bus.emit('story.beat', { id, checkpoint: b.checkpoint || null, ending: !!b.ending });
    if (b.ending) this.bus.emit('story.ending', { id });
    for (const n of this.beats.values()) if (this.available(n.id) && n.requires.includes(id)) this.bus.emit('story.available', { id: n.id });
    return true;
  }
  current() { return [...this.beats.values()].filter((b) => this.available(b.id)).map((b) => b.id); }
  static validate(beats) {
    const ids = new Set(beats.map((b) => b.id)), errors = [];
    if (ids.size !== beats.length) errors.push('identifiants de beats dupliqués');
    for (const b of beats) for (const r of b.requires || []) if (!r.includes(':') && !ids.has(r)) errors.push(`${b.id} : requiert un beat inconnu ${r}`);
    // reachability assuming every flag/puzzle requirement can be met (they are checked by their own systems)
    const reached = new Set(); let grew = true;
    while (grew) { grew = false; for (const b of beats) if (!reached.has(b.id) && (b.requires || []).every((r) => r.includes(':') || reached.has(r))) { reached.add(b.id); grew = true; } }
    for (const b of beats) if (!reached.has(b.id)) errors.push(`${b.id} : inatteignable (cycle ou dépendance manquante)`);
    if (!beats.some((b) => b.ending)) errors.push('aucune fin');
    return { ok: errors.length === 0, errors };
  }
  dispose() { this.offs.forEach((f) => f()); }
}
