// Sound of the Threshold. Each zone has its own identity, crossfaded with the
// player's position; the score follows the acts. Never totally silent.
//   shore    : sea breath, open wind
//   city     : warm pad, crowd murmur, fountain (spatial)
//   market   : denser voices, chimes from the stalls
//   garden   : leaves, small bright chirps
//   temple   : distant choir, crystalline bells, long reverb
//   void     : lookouts and bridges, almost nothing — a high thin wind
//   obs      : deep cosmic bass, slow hiss
import { Vector3 } from 'three';
import { NOTE } from '../../audio/AudioEngine.js';
import { clamp, smoothstep } from '../../core/noise.js';

const ZONES = ['shore', 'city', 'market', 'garden', 'temple', 'void', 'obs'];

export class CityAudio {
  constructor(audio) {
    this.a = audio;
    this.on = false;
    this.w = Object.fromEntries(ZONES.map((z) => [z, 0]));
    this.act = 1;
    this.reality = 0;
    this.bellT = 4; this.voiceT = 3; this.chirpT = 2;
    this.chord = 0; this.chordT = 0;
  }

  start() {
    const a = this.a; if (!a.ctx || this.on) return;
    this.on = true;
    this.sea = a.noiseBed({ type: 'lowpass', freq: 520, q: 0.4, gain: 0.07, lfoRate: 0.09, lfoDepth: 0.8 });
    this.wind = a.noiseBed({ type: 'bandpass', freq: 900, q: 0.5, gain: 0.035, lfoRate: 0.05, lfoDepth: 0.7 });
    this.thin = a.noiseBed({ type: 'bandpass', freq: 3200, q: 2.5, gain: 0.02, lfoRate: 0.11, lfoDepth: 0.9 });
    this.crowd = a.noiseBed({ type: 'bandpass', freq: 480, q: 1.4, gain: 0.05, lfoRate: 0.6, lfoDepth: 0.7 });
    this.leaves = a.noiseBed({ type: 'highpass', freq: 2600, q: 0.3, gain: 0.02, lfoRate: 0.25, lfoDepth: 0.9 });
    this.hiss = a.noiseBed({ type: 'bandpass', freq: 6000, q: 0.7, gain: 0.012, lfoRate: 0.03, lfoDepth: 0.5 });
    // music
    this.warm = a.pad([NOTE(50), NOTE(57), NOTE(62), NOTE(66)], { gain: 0.05, cutoff: 900 });
    this.cosmic = a.pad([NOTE(31), NOTE(38), NOTE(43)], { gain: 0.09, cutoff: 260, type: 'triangle', detune: 5 });
    this.choir = a.choir([NOTE(62), NOTE(66), NOTE(69)], { gain: 0.035, vowel: 'o' });
    this.sea.set(0); this.wind.set(0.4); this.thin.set(0); this.crowd.set(0); this.leaves.set(0); this.hiss.set(0);
    this.spatials = [];
  }

  // fixed spatial sources (fountain, waterfalls)
  addSpatial(pos, opt) { if (!this.a.ctx) return; const s = this.a.spatialNoise(pos, opt); s.set?.(1, 2); this.spatials.push(s); }

  zoneWeights(p) {
    const w = this.w;
    const raw = {
      shore: p.y < 5 ? 1 : 0,
      market: (p.y > 8 && p.z > 12 && p.z < 42 && Math.abs(p.x) < 9) ? 1 : 0,
      city: (p.y > 8 && p.y < 13 && p.x > -48 && p.x < 22 && p.z > -18 && p.z < 42) ? 1 : 0,
      garden: (p.x < -15 && p.z > 11 && p.z < 26 && p.y > 8) ? 1 : 0,
      temple: (p.x > 26.5 && p.x < 45 && Math.abs(p.z) < 10 && p.y > 11.5) ? 1 : 0,
      void: ((p.z < -20 && p.z > -45) || p.x < -46 || (p.y > 8.5 && p.y < 9.6 && p.x < -50)) ? 1 : 0,
      obs: (p.z < -44 && p.y > 14) ? 1 : 0,
    };
    if (raw.temple) { raw.city = 0; }
    if (raw.market) raw.city = 0.6;
    if (raw.garden) raw.city = 0.4;
    if (raw.void || raw.obs) raw.city = 0;
    return raw;
  }

  update(dt, pos, { act = 1, reality = 0, eyes = 0, silence = false } = {}) {
    if (!this.on) return;
    const a = this.a;
    const raw = this.zoneWeights(pos);
    for (const z of ZONES) this.w[z] += (raw[z] - this.w[z]) * Math.min(1, dt * 0.8);
    const w = this.w;
    const people = act >= 4 ? Math.max(0, 1 - reality * 1.4) : 1; // act IV: the voices thin out
    // beds (updated a few times a second: setTargetAtTime is smoothing anyway)
    if ((this._u = (this._u || 0) - dt) > 0) return this.events(dt, pos, act, people, eyes);
    this._u = 0.2;
    const s = silence ? 0.15 : 1;
    this.sea.set((w.shore * 1.0 + w.void * 0.25 + 0.12) * s);
    this.wind.set((0.25 + w.shore * 0.4 + w.void * 0.7 + w.obs * 0.3) * s);
    this.thin.set((w.void * 0.9 + reality * 0.6) * s);
    this.crowd.set(((w.city * 0.5 + w.market * 1.0) * people) * s);
    this.leaves.set((w.garden * 1.0 + w.city * 0.15) * s);
    this.hiss.set((w.obs * 1.0 + w.void * 0.3 + (act >= 5 ? 0.4 : 0)) * s);
    this.warm.set(((w.city + w.market * 0.8 + w.garden * 0.7) * (act >= 4 ? 0.5 : 1) * 0.9 + 0.06) * s, 3);
    this.warm.cutoff(700 + 600 * (1 - reality) - eyes * 300, 2);
    this.choir.set((w.temple * 1.0 + (act === 3 ? 0.15 : 0)) * s, 3);
    this.cosmic.set((w.obs * 1.0 + w.void * 0.35 + (act >= 4 ? 0.3 : 0)) * s, 4);
    // act IV: the warm chord slides out of tune
    const det = reality * 0.03;
    const chords = [[50, 57, 62, 66], [47, 54, 59, 62], [45, 52, 57, 61], [43, 50, 55, 59]];
    this.chordT -= 0.2;
    if (this.chordT <= 0) { this.chordT = 14; this.chord = (this.chord + 1) % chords.length; }
    this.warm.retune(chords[this.chord].map((n, i) => NOTE(n) * (1 + det * (i % 2 ? 1 : -1))), 5);
    for (const sp of this.spatials) sp.set?.(silence ? 0.2 : 1, 1);
    this.events(dt, pos, act, people, eyes);
  }

  events(dt, pos, act, people, eyes) {
    const a = this.a, w = this.w;
    // bells: temple crystalline, city warm, obs low and rare
    this.bellT -= dt;
    if (this.bellT <= 0) {
      const scale = [62, 64, 66, 69, 71, 74, 76, 78, 81];
      if (w.temple > 0.5) { a.bell(NOTE(scale[Math.floor(Math.random() * scale.length)] + 12), { gain: 0.05, decay: 7, pan: Math.random() * 1.4 - 0.7, ratio: 2.76, index: 1.2 }); this.bellT = 3 + Math.random() * 4; }
      else if (w.obs > 0.5) { a.bell(NOTE(scale[Math.floor(Math.random() * 4)] - 12), { gain: 0.06, decay: 9, ratio: 1.41, index: 0.8 }); this.bellT = 7 + Math.random() * 6; }
      else if (w.city + w.market > 0.4) { a.bell(NOTE(scale[Math.floor(Math.random() * scale.length)]), { gain: 0.025, decay: 4, pan: Math.random() * 1.6 - 0.8 }); this.bellT = 5 + Math.random() * 7; }
      else this.bellT = 4;
    }
    // murmured voices around the market and plaza (spatially panned)
    this.voiceT -= dt;
    if (this.voiceT <= 0) {
      this.voiceT = 1.4 + Math.random() * 2.5;
      const k = (w.market + w.city * 0.5) * people;
      if (k > 0.3 && Math.random() < k) a.murmur('aaa eee ooo uu ' + Math.random(), { pitch: 70 + Math.random() * 60, gain: 0.02 + 0.02 * k, duration: 0.8 + Math.random() * 1.6, pan: Math.random() * 1.8 - 0.9 });
    }
    // small chirps in the garden
    this.chirpT -= dt;
    if (this.chirpT <= 0) {
      this.chirpT = 0.8 + Math.random() * 3;
      if (w.garden > 0.4) for (let i = 0; i < 2 + Math.floor(Math.random() * 3); i++) a.tick(2600 + Math.random() * 1800, 0.008 + Math.random() * 0.006);
    }
  }

  stop() { for (const k of ['sea', 'wind', 'thin', 'crowd', 'leaves', 'hiss', 'warm', 'cosmic', 'choir']) this[k]?.stop(3); for (const s of this.spatials) s.stop?.(2); this.on = false; }
}
