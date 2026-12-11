// Studio audio layer on top of the game's AudioEngine (never replacing it):
// it reuses its context, buses, reverb and instruments, and adds
//  - an event table: bus events -> sounds (optionally quantised to the beat)
//  - ambience scenes crossfaded by zone
//  - spatial emitters (HRTF panner, distance roll-off, occlusion low-pass)
//  - adaptive music: layered stems whose gains follow an intensity value,
//    scheduled on a beat grid with look-ahead, mood changes by dimension
//  - procedural sound effects and dialogue ducking.
// Everything is synthesised: no audio files, nothing to license.
import { MOODS, layerGains, nextBeat, beatLength, degree, midi, phrase } from './MusicPlan.js';
import { Rng } from '../../procgen/core/rng.js';

export class AudioDirector {
  constructor(engine, { bus = null, seed = 7 } = {}) {
    this.e = engine; this.bus = bus; this.rng = new Rng(seed);
    this.table = new Map(); this.offs = [];
    this.ambiences = {}; this.currentAmb = null; this.emitters = new Set();
    this.music = null; this.intensity = 0; this.targetIntensity = 0; this.played = [];
  }
  get ctx() { return this.e.ctx; }
  // ---------------------------------------------------------------- events
  map(event, sound, { quantize = 0, filter = null } = {}) {
    this.table.set(event, { sound, quantize, filter });
    this.offs.push(this.bus.on(event, (p) => {
      if (filter && !filter(p)) return;
      const when = quantize && this.music ? nextBeat(this.ctx.currentTime, this.music.t0, this.music.mood.bpm, quantize) : this.ctx.currentTime;
      this.play(typeof sound === 'function' ? sound(p) : sound, { when, payload: p });
    }));
  }
  play(name, { when = 0, gain = 1, pos = null, payload = null } = {}) {
    const fx = SFX[name]; if (!fx) throw new Error(`son inconnu : ${name}`);
    const t = Math.max(this.ctx.currentTime, when || 0);
    const out = this.ctx.createGain(); out.gain.value = gain;
    if (pos) { const p = this.panner(pos); out.connect(p).connect(this.e.buses.spatial); } else out.connect(this.e.buses.sfx);
    fx(this, out, t, payload);
    this.played.push({ name, t }); if (this.played.length > 200) this.played.shift();
    this.bus?.emit('audio.played', { name, t });
    return t;
  }
  panner(pos, { ref = 4, rolloff = 1.2 } = {}) {
    const p = this.ctx.createPanner();
    p.panningModel = 'HRTF'; p.distanceModel = 'inverse'; p.refDistance = ref; p.rolloffFactor = rolloff; p.maxDistance = 500;
    p.positionX.value = pos.x; p.positionY.value = pos.y; p.positionZ.value = pos.z;
    return p;
  }
  // ---------------------------------------------------------------- spatial emitters
  // a continuous source in the world: kind 'tone' | 'noise' | 'drone'
  emitter({ pos, kind = 'tone', freq = 440, gain = 0.2, ref = 4, occluder = null }) {
    const ctx = this.ctx, pan = this.panner(pos, { ref }), lp = ctx.createBiquadFilter(), g = ctx.createGain();
    lp.type = 'lowpass'; lp.frequency.value = 18000; g.gain.value = gain;
    const srcs = [];
    if (kind === 'noise') { const s = this.e.noiseSource(true); const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = freq; bp.Q.value = 0.8; s.connect(bp).connect(lp); s.start(); srcs.push(s); }
    else for (const [m, a] of kind === 'drone' ? [[1, 0.5], [1.5, 0.25], [2, 0.2]] : [[1, 0.6], [2, 0.15]]) { const o = ctx.createOscillator(); o.frequency.value = freq * m; const og = ctx.createGain(); og.gain.value = a; o.connect(og).connect(lp); o.start(); srcs.push(o); }
    lp.connect(g).connect(pan).connect(this.e.buses.spatial);
    const em = { pos: { ...pos }, pan, lp, g, srcs, occluder, occluded: false, gain,
      move: (p) => { em.pos = { ...p }; pan.positionX.value = p.x; pan.positionY.value = p.y; pan.positionZ.value = p.z; },
      set: (v, time = 0.3) => g.gain.setTargetAtTime(v, ctx.currentTime, time),
      stop: () => { srcs.forEach((s) => { try { s.stop(); } catch (e) { /* stopped */ } }); g.disconnect(); this.emitters.delete(em); } };
    this.emitters.add(em); return em;
  }
  // per frame: listener + occlusion (walls muffle sources)
  updateSpatial(listenerPos) {
    for (const em of this.emitters) {
      if (!em.occluder) continue;
      const occ = em.occluder(listenerPos, em.pos);
      if (occ !== em.occluded) { em.occluded = occ; em.lp.frequency.setTargetAtTime(occ ? 650 : 18000, this.ctx.currentTime, 0.15); this.bus?.emit('audio.occlusion', { occluded: occ }); }
    }
  }
  // ---------------------------------------------------------------- ambiences
  defineAmbience(id, layers) { this.ambiences[id] = { layers, nodes: null }; }
  setAmbience(id, fade = 2.5) {
    if (this.currentAmb === id) return;
    const prev = this.ambiences[this.currentAmb];
    if (prev?.nodes) prev.nodes.forEach((n) => n.set(0, fade / 3));
    const a = this.ambiences[id];
    if (a) {
      a.nodes ||= a.layers.map((L) => L.kind === 'drone' ? this.e.pad(L.freqs, { gain: L.gain, cutoff: L.cutoff ?? 600, bus: 'amb', type: 'sine' }) : this.e.noiseBed({ ...L, bus: 'amb' }));
      a.nodes.forEach((n) => n.set(1, fade / 3));
    }
    const from = this.currentAmb; this.currentAmb = id;
    this.bus?.emit('audio.ambience', { id, from });
  }
  // ---------------------------------------------------------------- adaptive music
  startMusic(moodName = 'threshold', { intensity = 0.2 } = {}) {
    const ctx = this.ctx, mood = MOODS[moodName];
    const gains = {};
    // each layer is a sub-bus of 'music' registered on the engine, so its instruments (bell...) can target it
    for (const L of mood.layers) { const g = ctx.createGain(); g.gain.value = 0; g.connect(this.e.buses.music); gains[L] = g; this.e.buses[`music.${L}`] = g; }
    const pad = this.e.pad([midi(degree(mood, 0, -1)), midi(degree(mood, 2, -1)), midi(degree(mood, 4, -1))], { gain: 0.25, cutoff: 700, bus: 'music', type: 'sawtooth' }); // the bed stays under the layers
    pad.out.disconnect(); pad.out.connect(gains.pad); pad.set(1, 0.5);
    this.music = { mood, moodName, gains, pad, t0: ctx.currentTime + 0.1, nextT: ctx.currentTime + 0.1, beat: 0, phrase: phrase(mood, this.rng), pi: 0, nextNote: 0 };
    this.intensity = this.targetIntensity = intensity;
    this.applyLayers(0.01);
    this.bus?.emit('music.start', { mood: moodName });
  }
  setIntensity(k) { this.targetIntensity = Math.max(0, Math.min(1, k)); }
  setMood(moodName) {
    const m = this.music; if (!m || m.moodName === moodName) return;
    const mood = MOODS[moodName]; m.mood = mood; m.moodName = moodName; m.phrase = phrase(mood, this.rng); m.pi = 0;
    m.pad.retune([midi(degree(mood, 0, -1)), midi(degree(mood, 2, -1)), midi(degree(mood, 4, -1))], 3);
    this.bus?.emit('music.mood', { mood: moodName });
  }
  applyLayers(time = 1.2) {
    const g = layerGains(this.intensity), t = this.ctx.currentTime;
    for (const [k, node] of Object.entries(this.music.gains)) node.gain.setTargetAtTime(g[k] * LAYER_LEVEL[k], t, time);
  }
  // call every frame; schedules notes up to `ahead` seconds in advance
  update(dt, { ahead = 0.25 } = {}) {
    const m = this.music; if (!m) return;
    const prev = this.intensity;
    this.intensity += (this.targetIntensity - this.intensity) * (1 - Math.exp(-dt / 1.5));
    if (Math.abs(prev - this.intensity) > 0.002) this.applyLayers(0.6);
    const L = beatLength(m.mood.bpm), until = this.ctx.currentTime + ahead;
    while (m.nextT < until) {
      const t = m.nextT, b = m.beat;
      // pulse: soft low bell on every beat, accent each bar
      this.e.bell(midi(degree(m.mood, b % 4 === 0 ? 0 : 4, -1)), { when: t, gain: b % 4 === 0 ? 0.05 : 0.03, decay: 1.6, ratio: 2, index: 0.6, bus: 'music.pulse', delay: false });
      // melody: phrase notes on their own rhythm
      if (b >= m.nextNote) {
        const ph = m.phrase[m.pi];
        if (!ph.rest) this.e.bell(midi(ph.note), { when: t, gain: 0.06, decay: 4, ratio: 3.51, index: 1.6, bus: 'music.melody', delay: false });
        m.nextNote = b + ph.beats; m.pi++;
        if (m.pi >= m.phrase.length) { m.pi = 0; m.phrase = phrase(m.mood, this.rng); }
      }
      // choir: a chord swell every two bars
      if (b % 8 === 0) this.swell(m, t, L * 8);
      this.bus?.emit('music.beat', { beat: b, t });
      m.beat++; m.nextT += L;
    }
  }
  swell(m, t, dur) {
    const ctx = this.ctx, out = ctx.createGain(); out.gain.setValueAtTime(0.0001, t); out.gain.exponentialRampToValueAtTime(0.5, t + dur * 0.4); out.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    out.connect(m.gains.choir);
    for (const d of [0, 2, 4]) for (const det of [-7, 6]) { const o = ctx.createOscillator(); o.type = 'triangle'; o.frequency.value = midi(degree(m.mood, d)); o.detune.value = det; const g = ctx.createGain(); g.gain.value = 0.06; o.connect(g).connect(out); o.start(t); o.stop(t + dur + 0.1); }
  }
  stinger(name = 'solve', { bars = 1 } = {}) {
    const m = this.music; const t = m ? nextBeat(this.ctx.currentTime, m.t0, m.mood.bpm, 4 * bars) : this.ctx.currentTime;
    return this.play(name, { when: t });
  }
  // dialogue ducking: music and ambience step back while someone speaks
  duck(on, { depth = 0.45, time = 0.25 } = {}) {
    const t = this.ctx.currentTime;
    for (const b of ['music', 'amb']) this.e.buses[b].gain.setTargetAtTime(on ? depth : 1, t, time);
    this.bus?.emit('audio.duck', { on });
  }
  stopMusic() { const m = this.music; if (!m) return; m.pad.stop(1); Object.values(m.gains).forEach((g) => g.gain.setTargetAtTime(0, this.ctx.currentTime, 0.3)); this.music = null; }
  dispose() { this.offs.forEach((f) => f()); this.stopMusic(); for (const em of [...this.emitters]) em.stop(); for (const a of Object.values(this.ambiences)) a.nodes?.forEach((n) => n.stop(0.5)); }
}

const LAYER_LEVEL = { pad: 0.5, pulse: 2.0, melody: 1.6, choir: 1.4 };
// procedural sound effects: (director, out, t, payload)
const env = (ctx, g, t, a, d, peak) => { g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(peak, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + a + d); };
export const SFX = {
  chime: (D, out, t) => { const c = D.ctx; for (const [f, dt] of [[1318, 0], [1975, 0.08]]) { const o = c.createOscillator(), g = c.createGain(); o.frequency.value = f; env(c, g, t + dt, 0.005, 1.6, 0.12); o.connect(g).connect(out); o.start(t + dt); o.stop(t + dt + 1.8); } },
  step: (D, out, t) => { const c = D.ctx, s = D.e.noiseSource(false), f = c.createBiquadFilter(), g = c.createGain(); f.type = 'bandpass'; f.frequency.value = 1500; env(c, g, t, 0.004, 0.08, 0.2); s.connect(f).connect(g).connect(out); s.start(t); s.stop(t + 0.15); },
  door: (D, out, t) => { const c = D.ctx, o = c.createOscillator(), g = c.createGain(); o.type = 'sawtooth'; o.frequency.setValueAtTime(90, t); o.frequency.exponentialRampToValueAtTime(55, t + 0.8); const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 400; env(c, g, t, 0.05, 0.9, 0.25); o.connect(f).connect(g).connect(out); o.start(t); o.stop(t + 1.1); },
  whoosh: (D, out, t) => { const c = D.ctx, s = D.e.noiseSource(true), f = c.createBiquadFilter(), g = c.createGain(); f.type = 'bandpass'; f.Q.value = 2; f.frequency.setValueAtTime(300, t); f.frequency.exponentialRampToValueAtTime(3000, t + 0.6); env(c, g, t, 0.3, 0.5, 0.35); s.connect(f).connect(g).connect(out); s.start(t); s.stop(t + 1); },
  solve: (D, out, t) => { const c = D.ctx; [72, 76, 79, 84].forEach((n, i) => { const o = c.createOscillator(), g = c.createGain(); o.type = 'triangle'; o.frequency.value = midi(n); env(c, g, t + i * 0.12, 0.01, 2.2, 0.1); o.connect(g).connect(out); o.start(t + i * 0.12); o.stop(t + i * 0.12 + 2.4); }); },
  fail: (D, out, t) => { const c = D.ctx; for (const n of [50, 51]) { const o = c.createOscillator(), g = c.createGain(); o.type = 'sine'; o.frequency.value = midi(n); env(c, g, t, 0.02, 0.9, 0.12); o.connect(g).connect(out); o.start(t); o.stop(t + 1); } },
  blink: (D, out, t) => { const c = D.ctx, o = c.createOscillator(), g = c.createGain(); o.frequency.setValueAtTime(220, t); o.frequency.exponentialRampToValueAtTime(440, t + 0.8); env(c, g, t, 0.4, 0.6, 0.08); o.connect(g).connect(out); o.start(t); o.stop(t + 1.1); },
  pulse: (D, out, t) => { const c = D.ctx, o = c.createOscillator(), g = c.createGain(); o.frequency.value = 55; env(c, g, t, 0.01, 0.4, 0.4); o.connect(g).connect(out); o.start(t); o.stop(t + 0.5); },
  transition: (D, out, t) => { SFX.whoosh(D, out, t); SFX.chime(D, out, t + 0.5); },
};
