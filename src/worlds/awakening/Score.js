// Generative score for the Awakening. Key: D lydian (wonder) with a borrowed
// B-flat (melancholy) that appears more often as memories return.
// Layers: drone · sea breath · bells · choir (swells with stillness) · arpeggio
// (after echoes) · final crescendo, then near-absolute silence.
import { NOTE } from '../../audio/AudioEngine.js';

export class AwakeningScore {
  constructor(audio) {
    this.a = audio;
    this.layers = {};
    this.nextBell = 0;
    this.progress = 0;     // 0..3 echoes
    this.running = false;
    this.intensity = 1;
    this.arpStep = 0; this.nextArp = 0;
  }

  start() {
    const a = this.a;
    if (!a.ready || this.running) return;
    this.running = true;
    this.layers.drone = a.pad([NOTE(38), NOTE(45), NOTE(52), NOTE(54)], { gain: 0.11, cutoff: 520 });
    this.layers.drone.set(1, 6);
    this.layers.sub = a.pad([NOTE(26)], { gain: 0.07, cutoff: 120, type: 'sine', detune: 2 });
    this.layers.sub.set(1, 8);
    this.layers.sea = a.noiseBed({ type: 'lowpass', freq: 520, q: 0.3, gain: 0.07, lfoRate: 0.09, lfoDepth: 0.85 });
    this.layers.sea.set(1, 4);
    this.layers.air = a.noiseBed({ type: 'bandpass', freq: 5200, q: 0.8, gain: 0.012, lfoRate: 0.05, lfoDepth: 0.7 });
    this.layers.air.set(1, 6);
    this.layers.choir = a.choir([NOTE(57), NOTE(62), NOTE(66)], { gain: 0.06, vowel: 'o' });
    this.layers.choir.set(0.0);
    this.layers.high = a.pad([NOTE(74), NOTE(81), NOTE(88)], { gain: 0.03, cutoff: 2400, type: 'triangle', detune: 6 });
    this.layers.high.set(0);
    this.nextBell = a.now + 4;
  }

  setProgress(n) {
    this.progress = n;
    const L = this.layers;
    if (!L.drone) return;
    if (n >= 1) { L.high.set(0.7, 8); }
    if (n >= 2) { L.drone.retune([NOTE(38), NOTE(45), NOTE(50), NOTE(57)], 10); L.drone.cutoff(800, 8); }
    if (n >= 3) { L.choir.retune([NOTE(57), NOTE(64), NOTE(69)], 6); }
  }

  // called every frame
  update(dt, { still = 0, eyes = 0, nearWitness = 0 } = {}) {
    if (!this.running) return;
    const a = this.a, now = a.now, L = this.layers;
    if (this.final) return;
    // the choir rises from stillness: the world answers when you stop
    L.choir.set((0.08 + still * 1.0) * this.intensity, 1.5);
    L.drone.cutoff(520 + still * 900 + this.progress * 120, 2);
    L.sea.set((1 - eyes * 0.5) * this.intensity, 1);
    if (now >= this.nextBell && this.intensity > 0.05) this.playPhrase(still);
    if (this.progress >= 1 && now >= this.nextArp && this.intensity > 0.05) {
      // slow arpeggio pulse: memory returning
      const arp = [62, 69, 74, 76, 78, 76, 74, 69];
      const n = arp[this.arpStep++ % arp.length] + (this.progress >= 2 && this.arpStep % 16 > 8 ? -2 : 0);
      a.bell(NOTE(n + 12), { gain: 0.018 + still * 0.02, decay: 2.6, ratio: 2.0, index: 0.8, pan: Math.sin(this.arpStep) * 0.6 });
      this.nextArp = now + 0.75;
    }
  }

  playPhrase(still) {
    const a = this.a, now = a.now;
    // scale degrees in D lydian (+ borrowed Bb = 70)
    const scale = [62, 64, 66, 68, 69, 71, 73, 74, 76, 78, 81];
    const melancholy = Math.random() < 0.12 + this.progress * 0.08;
    const len = 1 + Math.floor(Math.random() * 3 + still * 2);
    let idx = Math.floor(Math.random() * scale.length);
    for (let i = 0; i < len; i++) {
      idx = Math.max(0, Math.min(scale.length - 1, idx + (Math.floor(Math.random() * 5) - 2)));
      let n = scale[idx];
      if (melancholy && i === len - 1) n = 70;
      const oct = Math.random() < 0.3 ? 12 : 0;
      a.bell(NOTE(n + oct), { when: now + i * (0.45 + Math.random() * 0.5), gain: 0.05 + still * 0.03, decay: 6 + Math.random() * 3, pan: Math.random() * 1.4 - 0.7 });
    }
    this.nextBell = now + 3.5 + Math.random() * 6 - still * 2;
  }

  crescendo(seconds = 14) {
    const L = this.layers;
    this.a.riser(seconds);
    L.choir.retune([NOTE(62), NOTE(69), NOTE(74)], seconds * 0.6);
    L.choir.set(2.2, seconds * 0.4);
    L.high.set(1.6, seconds * 0.4);
    L.drone.cutoff(3000, seconds * 0.5);
    this.intensity = 1.5;
    this.final = true;
  }

  stop(time = 2) {
    if (!this.running) return;
    this.running = false;
    Object.values(this.layers).forEach((l) => l.stop(time));
    this.layers = {};
  }
}
