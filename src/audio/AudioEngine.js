// Procedural sound engine (Web Audio). No samples: everything is synthesised,
// so the score can respond continuously to the player's state.
//
// Graph:  sources -> buses (music / amb / sfx / voice) -> dry + reverb send
//         -> eyesFilter (lowpass when eyes are closed) -> master -> limiter -> out
export const NOTE = (n) => 440 * Math.pow(2, (n - 69) / 12); // midi -> Hz

export class AudioEngine {
  constructor() {
    this.ctx = null;
    this.ready = false;
    this.volume = 0.85;
  }

  init() {
    if (this.ctx) return;
    const AC = window.AudioContext || window.webkitAudioContext;
    const ctx = (this.ctx = new AC({ latencyHint: 'playback' }));
    this.limiter = ctx.createDynamicsCompressor();
    this.limiter.threshold.value = -10; this.limiter.knee.value = 8; this.limiter.ratio.value = 6;
    this.limiter.attack.value = 0.01; this.limiter.release.value = 0.3;
    this.master = ctx.createGain(); this.master.gain.value = 0;
    this.eyesFilter = ctx.createBiquadFilter(); this.eyesFilter.type = 'lowpass';
    this.eyesFilter.frequency.value = 20000; this.eyesFilter.Q.value = 0.4;
    this.silence = ctx.createGain(); // global "absence" control
    this.eyesFilter.connect(this.silence).connect(this.master).connect(this.limiter).connect(ctx.destination);

    this.reverb = ctx.createConvolver();
    this.reverb.buffer = this.makeImpulse(7.5, 2.6);
    this.reverbReturn = ctx.createGain(); this.reverbReturn.gain.value = 0.9;
    this.reverb.connect(this.reverbReturn).connect(this.eyesFilter);

    // long ping-pong delay for bells
    this.delayIn = ctx.createGain(); this.delayIn.gain.value = 0.35;
    const dl = ctx.createDelay(3), dr = ctx.createDelay(3);
    dl.delayTime.value = 0.75; dr.delayTime.value = 1.125;
    const fb = ctx.createGain(); fb.gain.value = 0.42;
    const dlf = ctx.createBiquadFilter(); dlf.type = 'lowpass'; dlf.frequency.value = 3200;
    const merger = ctx.createChannelMerger(2);
    this.delayIn.connect(dl); dl.connect(dlf).connect(dr); dr.connect(fb).connect(dl);
    dl.connect(merger, 0, 0); dr.connect(merger, 0, 1);
    const delayOut = ctx.createGain(); delayOut.gain.value = 0.6;
    merger.connect(delayOut); delayOut.connect(this.eyesFilter); delayOut.connect(this.reverb);

    this.buses = {};
    for (const [name, dry, wet] of [['music', 0.8, 0.55], ['amb', 0.9, 0.35], ['sfx', 0.8, 0.4], ['voice', 0.5, 0.8], ['spatial', 1.0, 0.25]]) {
      const g = ctx.createGain();
      const d = ctx.createGain(); d.gain.value = dry;
      const w = ctx.createGain(); w.gain.value = wet;
      g.connect(d).connect(this.eyesFilter); g.connect(w).connect(this.reverb);
      this.buses[name] = g;
    }
    this.noise = this.makeNoise(4);
    this.pink = this.makePink(6);
    this.ready = true;
  }

  async resume() {
    this.init();
    if (this.ctx.state !== 'running') { try { await this.ctx.resume(); } catch (e) { /* ignore */ } }
    this.master.gain.setTargetAtTime(this.volume, this.ctx.currentTime, 0.8);
  }
  suspend() { if (this.ctx) this.master.gain.setTargetAtTime(0, this.ctx.currentTime, 0.15); }
  setVolume(v) { this.volume = v; if (this.ctx) this.master.gain.setTargetAtTime(v, this.ctx.currentTime, 0.1); }
  get now() { return this.ctx ? this.ctx.currentTime : 0; }

  makeImpulse(seconds, decay) {
    const ctx = this.ctx, rate = ctx.sampleRate, len = Math.floor(rate * seconds);
    const buf = ctx.createBuffer(2, len, rate);
    for (let ch = 0; ch < 2; ch++) {
      const d = buf.getChannelData(ch);
      let lp = 0;
      for (let i = 0; i < len; i++) {
        const t = i / len;
        // diffuse tail, slightly darker over time, with early swell (cathedral-like)
        lp += (Math.random() * 2 - 1 - lp) * (0.9 - t * 0.75);
        const env = Math.pow(1 - t, decay) * Math.min(1, i / (rate * 0.03));
        d[i] = lp * env;
      }
    }
    return buf;
  }
  makeNoise(sec) {
    const b = this.ctx.createBuffer(1, this.ctx.sampleRate * sec, this.ctx.sampleRate);
    const d = b.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    return b;
  }
  makePink(sec) {
    const b = this.ctx.createBuffer(2, this.ctx.sampleRate * sec, this.ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const d = b.getChannelData(ch);
      let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
      for (let i = 0; i < d.length; i++) {
        const w = Math.random() * 2 - 1;
        b0 = 0.99886 * b0 + w * 0.0555179; b1 = 0.99332 * b1 + w * 0.0750759; b2 = 0.969 * b2 + w * 0.153852;
        b3 = 0.8665 * b3 + w * 0.3104856; b4 = 0.55 * b4 + w * 0.5329522; b5 = -0.7616 * b5 - w * 0.016898;
        d[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362) * 0.11; b6 = w * 0.115926;
      }
    }
    return b;
  }
  noiseSource(pink = false) {
    const s = this.ctx.createBufferSource();
    s.buffer = pink ? this.pink : this.noise; s.loop = true;
    s.loopStart = Math.random(); // decorrelate
    return s;
  }

  // ---------- global states ----------
  setEyesClosed(v) {
    if (!this.ctx) return;
    const f = 20000 * Math.pow(600 / 20000, v);
    this.eyesFilter.frequency.setTargetAtTime(f, this.ctx.currentTime, 0.08);
  }
  setSilence(level, time = 1.5) { // 1 = normal, 0 = absolute silence
    if (!this.ctx) return;
    this.silence.gain.cancelScheduledValues(this.ctx.currentTime);
    this.silence.gain.setTargetAtTime(level, this.ctx.currentTime, time / 3);
  }
  updateListener(cam) {
    if (!this.ctx) return;
    const L = this.ctx.listener, p = cam.position, t = this.ctx.currentTime;
    const f = cam.getWorldDirection(this._f || (this._f = cam.position.clone()));
    if (L.positionX) {
      L.positionX.setTargetAtTime(p.x, t, 0.02); L.positionY.setTargetAtTime(p.y, t, 0.02); L.positionZ.setTargetAtTime(p.z, t, 0.02);
      L.forwardX.setTargetAtTime(f.x, t, 0.02); L.forwardY.setTargetAtTime(f.y, t, 0.02); L.forwardZ.setTargetAtTime(f.z, t, 0.02);
      L.upX.value = 0; L.upY.value = 1; L.upZ.value = 0;
    } else {
      L.setPosition(p.x, p.y, p.z); L.setOrientation(f.x, f.y, f.z, 0, 1, 0);
    }
  }

  // ---------- instruments ----------
  // FM bell: inharmonic, glassy; the main melodic voice of the Awakening.
  bell(freq, { when = 0, gain = 0.12, decay = 5, pan = 0, ratio = 3.51, index = 2.2, bus = 'music', delay = true } = {}) {
    if (!this.ready) return;
    const ctx = this.ctx, t = Math.max(ctx.currentTime, when || ctx.currentTime);
    const car = ctx.createOscillator(), mod = ctx.createOscillator(), mg = ctx.createGain(), amp = ctx.createGain();
    const p = ctx.createStereoPanner(); p.pan.value = pan;
    car.frequency.value = freq; mod.frequency.value = freq * ratio;
    mg.gain.setValueAtTime(freq * index, t); mg.gain.exponentialRampToValueAtTime(freq * 0.05, t + decay * 0.6);
    amp.gain.setValueAtTime(0.0001, t); amp.gain.exponentialRampToValueAtTime(gain, t + 0.006);
    amp.gain.exponentialRampToValueAtTime(0.0001, t + decay);
    mod.connect(mg).connect(car.frequency);
    car.connect(amp).connect(p).connect(this.buses[bus]);
    if (delay) amp.connect(this.delayIn);
    // a soft sine partial an octave below gives warmth
    const sub = ctx.createOscillator(), sg = ctx.createGain();
    sub.type = 'sine'; sub.frequency.value = freq / 2;
    sg.gain.setValueAtTime(0.0001, t); sg.gain.exponentialRampToValueAtTime(gain * 0.35, t + 0.02); sg.gain.exponentialRampToValueAtTime(0.0001, t + decay * 0.8);
    sub.connect(sg).connect(p);
    for (const o of [car, mod, sub]) { o.start(t); o.stop(t + decay + 0.1); }
  }

  // Sustained pad voice (detuned saws -> lowpass). Returns a handle.
  pad(freqs, { gain = 0.05, cutoff = 700, bus = 'music', type = 'sawtooth', detune = 9 } = {}) {
    const ctx = this.ctx;
    const out = ctx.createGain(); out.gain.value = 0;
    const filt = ctx.createBiquadFilter(); filt.type = 'lowpass'; filt.frequency.value = cutoff; filt.Q.value = 0.7;
    filt.connect(out).connect(this.buses[bus]);
    const oscs = [];
    freqs.forEach((f, i) => {
      for (const d of [-detune, detune * 0.3, detune]) {
        const o = ctx.createOscillator(); o.type = type; o.frequency.value = f; o.detune.value = d + (Math.random() - 0.5) * 4;
        const pg = ctx.createStereoPanner(); pg.pan.value = ((i % 2) ? 1 : -1) * (0.2 + Math.random() * 0.5) * Math.sign(d || 1);
        const g = ctx.createGain(); g.gain.value = 1 / (freqs.length * 3);
        o.connect(g).connect(pg).connect(filt); o.start(); oscs.push(o);
      }
    });
    // slow filter LFO
    const lfo = ctx.createOscillator(), lg = ctx.createGain();
    lfo.frequency.value = 0.03 + Math.random() * 0.04; lg.gain.value = cutoff * 0.35;
    lfo.connect(lg).connect(filt.frequency); lfo.start(); oscs.push(lfo);
    return {
      out, filt, oscs,
      set: (g, time = 2) => out.gain.setTargetAtTime(g * gain, ctx.currentTime, time),
      cutoff: (c, time = 2) => filt.frequency.setTargetAtTime(c, ctx.currentTime, time),
      retune: (fs, time = 4) => { let k = 0; fs.forEach((f) => { for (let j = 0; j < 3; j++) oscs[k++]?.frequency.setTargetAtTime(f, ctx.currentTime, time); }); },
      stop: (time = 3) => { out.gain.setTargetAtTime(0, ctx.currentTime, time / 3); setTimeout(() => oscs.forEach((o) => { try { o.stop(); } catch (e) {} }), time * 1000 + 500); },
    };
  }

  // Distant choir: saw ensemble through vowel formants. "Voix lointaines".
  choir(freqs, { gain = 0.04, vowel = 'a', bus = 'music' } = {}) {
    const ctx = this.ctx;
    const F = { a: [800, 1150, 2900], o: [450, 800, 2830], u: [325, 700, 2700], e: [400, 1600, 2700], i: [270, 1850, 2900] }[vowel];
    const out = ctx.createGain(); out.gain.value = 0;
    const sum = ctx.createGain();
    const filters = F.map((f, i) => {
      const b = ctx.createBiquadFilter(); b.type = 'bandpass'; b.frequency.value = f; b.Q.value = 9 + i * 3;
      const g = ctx.createGain(); g.gain.value = [1, 0.6, 0.25][i];
      sum.connect(b).connect(g).connect(out); return b;
    });
    out.connect(this.buses[bus]);
    const oscs = [];
    freqs.forEach((f) => {
      for (let v = 0; v < 4; v++) {
        const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = f;
        o.detune.value = (Math.random() - 0.5) * 22;
        const vib = ctx.createOscillator(), vg = ctx.createGain();
        vib.frequency.value = 4.5 + Math.random() * 1.5; vg.gain.value = 3 + Math.random() * 3;
        vib.connect(vg).connect(o.detune);
        const pn = ctx.createStereoPanner(); pn.pan.value = Math.random() * 1.6 - 0.8;
        const g = ctx.createGain(); g.gain.value = 0.5 / freqs.length;
        o.connect(g).connect(pn).connect(sum); o.start(); vib.start(); oscs.push(o, vib);
      }
    });
    return {
      out, filters,
      set: (g, time = 3) => out.gain.setTargetAtTime(g * gain, ctx.currentTime, time),
      retune: (fs, time = 3) => { let k = 0; fs.forEach((f) => { for (let v = 0; v < 4; v++) { oscs[k]?.frequency.setTargetAtTime(f, ctx.currentTime, time); k += 2; } }); },
      stop: (time = 3) => { out.gain.setTargetAtTime(0, ctx.currentTime, time / 3); setTimeout(() => oscs.forEach((o) => { try { o.stop(); } catch (e) {} }), time * 1000 + 500); },
    };
  }

  // Filtered noise bed (sea breath, wind, cosmic hiss).
  noiseBed({ type = 'bandpass', freq = 400, q = 0.6, gain = 0.05, pink = true, bus = 'amb', lfoRate = 0.07, lfoDepth = 0.6 } = {}) {
    const ctx = this.ctx;
    const src = this.noiseSource(pink);
    const f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
    const g = ctx.createGain(); g.gain.value = 0;
    const am = ctx.createGain(); am.gain.value = 1 - lfoDepth * 0.5;
    const lfo = ctx.createOscillator(), lg = ctx.createGain(); lfo.frequency.value = lfoRate; lg.gain.value = lfoDepth * 0.5;
    lfo.connect(lg).connect(am.gain);
    src.connect(f).connect(am).connect(g).connect(this.buses[bus]);
    src.start(); lfo.start();
    return {
      g, f,
      set: (v, time = 2) => g.gain.setTargetAtTime(v * gain, ctx.currentTime, time),
      freq: (v, time = 2) => f.frequency.setTargetAtTime(v, ctx.currentTime, time),
      stop: (time = 2) => { g.gain.setTargetAtTime(0, ctx.currentTime, time / 3); setTimeout(() => { try { src.stop(); lfo.stop(); } catch (e) {} }, time * 1000 + 500); },
    };
  }

  // Positional shimmering tone (echo beacons heard with closed eyes).
  spatialTone(pos, freq, { gain = 0.25 } = {}) {
    const ctx = this.ctx;
    const pan = ctx.createPanner();
    pan.panningModel = 'HRTF'; pan.distanceModel = 'inverse'; pan.refDistance = 8; pan.rolloffFactor = 0.9; pan.maxDistance = 2000;
    if (pan.positionX) { pan.positionX.value = pos.x; pan.positionY.value = pos.y; pan.positionZ.value = pos.z; } else pan.setPosition(pos.x, pos.y, pos.z);
    const g = ctx.createGain(); g.gain.value = 0;
    const oscs = [];
    for (const [m, d, a] of [[1, -4, 0.5], [1, 5, 0.5], [2, 0, 0.18], [3.01, 0, 0.06]]) {
      const o = ctx.createOscillator(); o.type = 'sine'; o.frequency.value = freq * m; o.detune.value = d;
      const og = ctx.createGain(); og.gain.value = a;
      o.connect(og).connect(g); o.start(); oscs.push(o);
    }
    const trem = ctx.createOscillator(), tg = ctx.createGain(), tamp = ctx.createGain();
    trem.frequency.value = 0.4 + Math.random() * 0.3; tg.gain.value = 0.4; tamp.gain.value = 0.6;
    trem.connect(tg).connect(tamp.gain); trem.start(); oscs.push(trem);
    g.connect(tamp).connect(pan).connect(this.buses.spatial);
    return {
      set: (v, time = 0.4) => g.gain.setTargetAtTime(v * gain, ctx.currentTime, time),
      move: (p) => { if (pan.positionX) { pan.positionX.value = p.x; pan.positionY.value = p.y; pan.positionZ.value = p.z; } },
      stop: (time = 1) => { g.gain.setTargetAtTime(0, ctx.currentTime, time / 3); setTimeout(() => oscs.forEach((o) => { try { o.stop(); } catch (e) {} }), time * 1000 + 400); },
    };
  }


  // Kai's voice: short filtered sine "syllables" with a slight digital glide,
  // warm rather than beepy. Never words: the subtitles carry the meaning.
  kaiVoice(text, { gain = 0.05 } = {}) {
    if (!this.ready) return;
    const ctx = this.ctx; let t = ctx.currentTime + 0.04;
    const n = Math.min(26, Math.max(3, Math.round(text.length / 4.5)));
    const base = 520 + Math.random() * 40;
    const out = ctx.createGain(); out.gain.value = gain; out.connect(this.buses.voice);
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 2400; lp.connect(out);
    const q = /\?\s*$/.test(text);
    for (let i = 0; i < n; i++) {
      if (Math.random() < 0.14) { t += 0.09; continue; }
      const d = 0.05 + Math.random() * 0.07;
      const o = ctx.createOscillator(); o.type = i % 3 ? 'sine' : 'triangle';
      const f0 = base * Math.pow(2, (Math.floor(Math.random() * 5) - 2) / 12) * (q && i > n - 3 ? 1.25 : 1);
      o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f0 * (0.93 + Math.random() * 0.14), t + d);
      const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(1, t + 0.012); g.gain.exponentialRampToValueAtTime(0.0001, t + d);
      o.connect(g).connect(lp); o.start(t); o.stop(t + d + 0.02);
      t += d + 0.025 + Math.random() * 0.03;
    }
  }

  // Gaze alignment confirmation: a soft crystalline pair, brighter for deeper levels.
  alignChime(level = 1) {
    if (!this.ready) return;
    const t = this.ctx.currentTime;
    const roots = [0, 74, 76, 79, 81, 86];
    const m = roots[Math.max(1, Math.min(5, level))];
    this.bell(NOTE(m), { when: t, gain: 0.05, decay: 3.5, ratio: 2.0, index: 1.2, pan: -0.2 });
    this.bell(NOTE(m + 7), { when: t + 0.09, gain: 0.04, decay: 4, ratio: 2.0, index: 1.0, pan: 0.2 });
  }

  // Footsteps on stone / wood (the city), the water version stays for the sea.
  stoneStep(intensity = 0.6, wood = false) {
    if (!this.ready) return;
    const ctx = this.ctx, t = ctx.currentTime;
    const s = this.noiseSource(false), f = ctx.createBiquadFilter(), g = ctx.createGain();
    f.type = 'bandpass'; f.frequency.value = wood ? 380 + Math.random() * 120 : 1400 + Math.random() * 600; f.Q.value = wood ? 2.5 : 0.9;
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime((wood ? 0.07 : 0.035) * intensity, t + 0.006); g.gain.exponentialRampToValueAtTime(0.0001, t + (wood ? 0.16 : 0.09));
    s.connect(f).connect(g).connect(this.buses.sfx); s.start(t); s.stop(t + 0.2);
  }

  // A positional noise source (fountain, waterfall, crowd murmur bed).
  spatialNoise(pos, { type = 'bandpass', freq = 1800, q = 0.5, gain = 0.1, ref = 6, lfoRate = 0.3, lfoDepth = 0.3 } = {}) {
    const ctx = this.ctx;
    const pan = ctx.createPanner();
    pan.panningModel = 'HRTF'; pan.distanceModel = 'inverse'; pan.refDistance = ref; pan.rolloffFactor = 1.2; pan.maxDistance = 400;
    if (pan.positionX) { pan.positionX.value = pos.x; pan.positionY.value = pos.y; pan.positionZ.value = pos.z; }
    const bed = this.noiseBed({ type, freq, q, gain, bus: 'spatial', lfoRate, lfoDepth });
    bed.g.disconnect(); bed.g.connect(pan).connect(this.buses.spatial);
    return bed;
  }

  // ---------- one-shots ----------
  footstep(intensity = 0.6) {
    if (!this.ready) return;
    const ctx = this.ctx, t = ctx.currentTime;
    // a soft "plip" on still water + a brushed hiss
    const s = this.noiseSource(false), f = ctx.createBiquadFilter(), g = ctx.createGain();
    f.type = 'bandpass'; f.frequency.value = 900 + Math.random() * 900; f.Q.value = 1.2;
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.05 * intensity, t + 0.015); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.35);
    s.connect(f).connect(g).connect(this.buses.sfx); s.start(t); s.stop(t + 0.4);
    const o = ctx.createOscillator(), og = ctx.createGain();
    o.frequency.setValueAtTime(700 + Math.random() * 300, t); o.frequency.exponentialRampToValueAtTime(240, t + 0.12);
    og.gain.setValueAtTime(0.0001, t); og.gain.exponentialRampToValueAtTime(0.03 * intensity, t + 0.01); og.gain.exponentialRampToValueAtTime(0.0001, t + 0.18);
    o.connect(og).connect(this.buses.sfx); o.start(t); o.stop(t + 0.2);
  }

  heartbeat(when = 0, strength = 1) {
    if (!this.ready) return;
    const ctx = this.ctx, t0 = Math.max(ctx.currentTime, when);
    [[0, 1], [0.28, 0.7]].forEach(([off, a]) => {
      const t = t0 + off;
      const o = ctx.createOscillator(), g = ctx.createGain(), f = ctx.createBiquadFilter();
      f.type = 'lowpass'; f.frequency.value = 160;
      o.frequency.setValueAtTime(62, t); o.frequency.exponentialRampToValueAtTime(38, t + 0.25);
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.5 * a * strength, t + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.4);
      o.connect(f).connect(g).connect(this.buses.sfx); o.start(t); o.stop(t + 0.45);
    });
  }

  // Ghostly murmur under subtitles: formant-filtered syllables, never words.
  murmur(text, { pitch = 98, gain = 0.06, duration = null, pan = 0 } = {}) {
    if (!this.ready) return;
    const ctx = this.ctx, t0 = ctx.currentTime + 0.05;
    const words = text.split(/\s+/).filter(Boolean);
    const total = duration ?? Math.min(6, words.length * 0.26);
    const vowels = [[800, 1150], [400, 1600], [270, 1850], [450, 800], [325, 700]];
    let t = t0;
    const per = total / Math.max(1, words.length * 1.6);
    const out = ctx.createStereoPanner(); out.pan.value = pan; out.connect(this.buses.voice);
    const n = Math.max(1, Math.floor(words.length * 1.6));
    for (let i = 0; i < n; i++) {
      if (Math.random() < 0.12) { t += per * 1.5; continue; }
      const dur = per * (0.7 + Math.random() * 0.8);
      const v = vowels[Math.floor(Math.random() * vowels.length)];
      const o = ctx.createOscillator(); o.type = 'sawtooth';
      const p = pitch * (1 + (Math.random() - 0.5) * 0.08) * (i === n - 1 ? 0.9 : 1);
      o.frequency.setValueAtTime(p, t); o.frequency.linearRampToValueAtTime(p * (0.96 + Math.random() * 0.06), t + dur);
      const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(gain, t + dur * 0.3); g.gain.exponentialRampToValueAtTime(0.0001, t + dur * 1.1);
      for (const [k, fq] of v.entries()) {
        const b = ctx.createBiquadFilter(); b.type = 'bandpass'; b.frequency.value = fq; b.Q.value = 7;
        const bg = ctx.createGain(); bg.gain.value = k ? 0.5 : 1;
        o.connect(b).connect(bg).connect(g);
      }
      // breath
      const s = this.noiseSource(false), sf = ctx.createBiquadFilter(), sg = ctx.createGain();
      sf.type = 'highpass'; sf.frequency.value = 2500; sg.gain.value = 0.25;
      s.connect(sf).connect(sg).connect(g);
      g.connect(out);
      o.start(t); o.stop(t + dur * 1.2); s.start(t); s.stop(t + dur * 1.2);
      t += dur;
    }
  }

  // Rising shimmer arpeggio when a fragment is recovered.
  revelation(baseMidi = 74) {
    if (!this.ready) return;
    const t = this.ctx.currentTime;
    [0, 7, 11, 14, 18, 21, 26].forEach((iv, i) => this.bell(NOTE(baseMidi + iv), { when: t + i * 0.14, gain: 0.07, decay: 6, pan: (i % 2 ? 0.5 : -0.5) }));
    const sw = this.noiseBed({ type: 'bandpass', freq: 2000, q: 3, gain: 0.08, bus: 'sfx', lfoDepth: 0 });
    sw.set(1, 0.6); sw.freq(6000, 2); setTimeout(() => sw.stop(3), 2200);
  }

  // Long riser for the final transition.
  riser(seconds = 12) {
    const ctx = this.ctx, t = ctx.currentTime;
    const n = this.noiseSource(true), f = ctx.createBiquadFilter(), g = ctx.createGain();
    f.type = 'bandpass'; f.Q.value = 2; f.frequency.setValueAtTime(200, t); f.frequency.exponentialRampToValueAtTime(7000, t + seconds);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.25, t + seconds);
    n.connect(f).connect(g).connect(this.buses.sfx); n.start(t); n.stop(t + seconds + 0.1);
    const o = ctx.createOscillator(), og = ctx.createGain(); o.type = 'sawtooth';
    o.frequency.setValueAtTime(NOTE(38), t); o.frequency.exponentialRampToValueAtTime(NOTE(62), t + seconds);
    const of = ctx.createBiquadFilter(); of.type = 'lowpass'; of.frequency.setValueAtTime(300, t); of.frequency.exponentialRampToValueAtTime(5000, t + seconds);
    og.gain.setValueAtTime(0.0001, t); og.gain.exponentialRampToValueAtTime(0.12, t + seconds);
    o.connect(of).connect(og).connect(this.buses.music); o.start(t); o.stop(t + seconds + 0.1);
  }

  // Deep impact / bloom (big events).
  boom(gain = 0.5) {
    if (!this.ready) return;
    const ctx = this.ctx, t = ctx.currentTime;
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.frequency.setValueAtTime(90, t); o.frequency.exponentialRampToValueAtTime(28, t + 3);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(gain, t + 0.05); g.gain.exponentialRampToValueAtTime(0.0001, t + 6);
    o.connect(g).connect(this.buses.sfx); o.start(t); o.stop(t + 6);
    const n = this.noiseSource(true), f = ctx.createBiquadFilter(), ng = ctx.createGain();
    f.type = 'lowpass'; f.frequency.setValueAtTime(3000, t); f.frequency.exponentialRampToValueAtTime(120, t + 5);
    ng.gain.setValueAtTime(0.0001, t); ng.gain.exponentialRampToValueAtTime(gain * 0.8, t + 0.03); ng.gain.exponentialRampToValueAtTime(0.0001, t + 7);
    n.connect(f).connect(ng).connect(this.buses.sfx); n.start(t); n.stop(t + 7);
  }

  // UI tick
  tick(freq = 1200, gain = 0.03) {
    if (!this.ready) return;
    this.bell(freq, { gain, decay: 1.2, ratio: 2, index: 0.6, bus: 'sfx', delay: false });
  }
}
