// Audio suite: renders the studio AudioDirector (on the game's AudioEngine)
// through an OfflineAudioContext and MEASURES the result: adaptive layers,
// spatialisation (left/right energy), occlusion, beat-quantised event sync,
// dialogue ducking. No speakers needed: numbers, not impressions.
// Usage: node tests/browser/audio.test.cjs [--out=dir]
const { open, suite, assert } = require('./harness.cjs');
const arg = (k, d) => (process.argv.find((a) => a.startsWith(`--${k}=`)) || '').split('=')[1] || d;
const out = arg('out', 'studio-out');

// runs inside the page: builds an offline engine + director, lets `setup` schedule, renders, returns channel data stats
const RENDER = async ({ seconds, setup, args }) => {
  const S = window.__studio, L = S.lib, sr = 22050;
  const Real = window.AudioContext, realRandom = Math.random;
  // the game's AudioEngine detunes and pans with Math.random: seed it so every render is reproducible
  let seed = 12345; Math.random = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
  window.AudioContext = function () { return new OfflineAudioContext(2, Math.round(sr * seconds), sr); };
  const e = new L.AudioEngine(); e.init(); window.AudioContext = Real;
  e.master.gain.value = 1;
  const bus = new L.EventBus(), D = new L.AudioDirector(e, { bus, seed: 3 });
  let info; try { info = await (new Function('D', 'e', 'bus', 'args', `return (async () => { ${setup} })()`))(D, e, bus, args) || {}; } catch (err) { Math.random = realRandom; throw err; }
  const buf = await e.ctx.startRendering().finally(() => { Math.random = realRandom; });
  const L0 = buf.getChannelData(0), R0 = buf.getChannelData(1);
  const rms = (a, t0 = 0, t1 = seconds) => { let s = 0, n = 0; for (let i = Math.floor(t0 * sr); i < Math.min(a.length, Math.floor(t1 * sr)); i++) { s += a[i] * a[i]; n++; } return Math.sqrt(s / Math.max(1, n)); };
  const win = (t0, t1) => (rms(L0, t0, t1) + rms(R0, t0, t1)) / 2;
  // high-frequency content: RMS of the first difference (a crude high-pass)
  const hf = (a) => { let s = 0; for (let i = 1; i < a.length; i++) { const d = a[i] - a[i - 1]; s += d * d; } return Math.sqrt(s / a.length); };
  return { info, left: rms(L0, 0.5), right: rms(R0, 0.5), all: win(0.5, seconds), hf: (hf(L0) + hf(R0)) / 2, windows: (args?.windows || []).map(([a, b]) => win(a, b)), played: D.played };
};

(async () => {
  const s = suite('audio');
  const h = await open('studio.html?manual=1&fresh=1&q=low', { width: 320, height: 180 });
  const ev = (o) => h.page.evaluate(RENDER, o);
  try {
    await h.page.waitForFunction(() => window.__studioReady, null, { timeout: 240000 });
    await s.check('musique adaptative : plus d\'intensité = plus de couches = plus d\'énergie', async () => {
      const at = (k) => ev({ seconds: 8, args: { k }, setup: `D.startMusic('threshold', { intensity: args.k }); D.intensity = args.k; D.applyLayers(0.01); D.update(0, { ahead: 8 });` });
      const lo = await at(0.05), mid = await at(0.5), hi = await at(1);
      assert(lo.all > 1e-4, 'silence complet à basse intensité (la nappe doit jouer)');
      assert(mid.all > lo.all * 1.3 && hi.all > mid.all * 1.1, `RMS ${lo.all.toFixed(4)} / ${mid.all.toFixed(4)} / ${hi.all.toFixed(4)}`);
      return `RMS 0,05 → ${lo.all.toFixed(4)} · 0,5 → ${mid.all.toFixed(4)} · 1 → ${hi.all.toFixed(4)}`;
    });
    await s.check('musique : changement d\'ambiance (mood) sans coupure', async () => {
      const r = await ev({ seconds: 6, args: { windows: [[1, 2.5], [3.5, 5.5]] }, setup: `D.startMusic('threshold', { intensity: 0.6 }); D.intensity = 0.6; D.applyLayers(0.01); D.update(0, { ahead: 3 }); D.setMood('cosmic'); D.music.nextT = Math.max(D.music.nextT, 3); D.update(0, { ahead: 6 }); return { mood: D.music.moodName };` });
      assert(r.info.mood === 'cosmic' && r.windows.every((w) => w > 1e-4), JSON.stringify(r.windows)); return r.windows.map((w) => w.toFixed(4)).join(' → ');
    });
    await s.check('spatialisation : une source à droite sonne à droite, à gauche à gauche', async () => {
      const at = (x) => ev({ seconds: 2, args: { x }, setup: `D.emitter({ pos: { x: args.x, y: 0, z: -1 }, kind: 'noise', freq: 3000, gain: 0.5 });` }); // head shadow (ILD) is a high-frequency cue
      const R = await at(4), Lf = await at(-4);
      assert(R.right > R.left * 1.5 && Lf.left > Lf.right * 1.5, `droite ${R.left.toFixed(4)}/${R.right.toFixed(4)} gauche ${Lf.left.toFixed(4)}/${Lf.right.toFixed(4)}`);
      return `source à droite : G ${R.left.toFixed(4)} D ${R.right.toFixed(4)} · à gauche : G ${Lf.left.toFixed(4)} D ${Lf.right.toFixed(4)}`;
    });
    await s.check('spatialisation : la distance atténue', async () => {
      const at = (z) => ev({ seconds: 2, args: { z }, setup: `D.emitter({ pos: { x: 0, y: 0, z: args.z }, kind: 'tone', freq: 440, gain: 0.5, ref: 2 });` });
      const near = await at(-2), far = await at(-20);
      assert(far.all < near.all * 0.35, `${near.all} → ${far.all}`); return `2 m : ${near.all.toFixed(4)} · 20 m : ${far.all.toFixed(4)}`;
    });
    await s.check('occlusion : un mur étouffe les aigus d\'une source', async () => {
      const at = (occ) => ev({ seconds: 2, args: { occ }, setup: `D.emitter({ pos: { x: 0, y: 0, z: -3 }, kind: 'noise', freq: 3000, gain: 0.6, occluder: () => args.occ }); D.updateSpatial({ x: 0, y: 0, z: 0 });` });
      const clear = await at(false), occ = await at(true);
      assert(occ.hf < clear.hf * 0.5, `${clear.hf} → ${occ.hf}`); return `aigus : ${clear.hf.toFixed(4)} → ${occ.hf.toFixed(4)} (mur)`;
    });
    await s.check('synchronisation : un événement quantifié joue sur la mesure suivante', async () => {
      const r = await ev({ seconds: 6, setup: `D.startMusic('threshold', { intensity: 0 }); D.intensity = 0; D.applyLayers(0.01); D.map('puzzle.solved', 'solve', { quantize: 4 });
        bus.emit('puzzle.solved', { id: 'x' }); const m = D.music; return { t: D.played.at(-1).t, t0: m.t0, bar: 4 * 60 / m.mood.bpm };` });
      const k = (r.info.t - r.info.t0) / r.info.bar;
      assert(Math.abs(k - Math.round(k)) < 1e-6, `t=${r.info.t}, pas sur une mesure`); return `joué à ${r.info.t.toFixed(3)} s = mesure ${Math.round(k)}`;
    });
    await s.check('événements → sons : table de correspondance (alignement, échec, transition, réouverture des yeux)', async () => {
      const r = await ev({ seconds: 3, args: { windows: [[0, 0.05], [0.05, 1.5]] }, setup: `for (const [e, n] of [['interact.aligned', 'chime'], ['puzzle.failed', 'fail'], ['dimension.leave', 'transition'], ['player.eyesReopened', 'blink']]) D.map(e, n);
        for (const e of ['interact.aligned', 'puzzle.failed', 'dimension.leave', 'player.eyesReopened']) bus.emit(e, {});` });
      assert(r.played.map((p) => p.name).join() === 'chime,fail,transition,blink', JSON.stringify(r.played));
      assert(r.windows[1] > 1e-3, 'aucun son rendu'); return `${r.played.length} sons, RMS ${r.windows[1].toFixed(4)}`;
    });
    await s.check('dialogue : la musique s\'efface pendant une réplique (ducking)', async () => {
      const r = await ev({ seconds: 6, args: { windows: [[1, 2.8], [4, 6]] }, setup: `D.startMusic('threshold', { intensity: 0.4 }); D.intensity = 0.4; D.applyLayers(0.01); D.update(0, { ahead: 6 });
        e.buses.music.gain.setValueAtTime(1, 0); e.buses.music.gain.setTargetAtTime(0.45, 3, 0.1);` });
      assert(r.windows[1] < r.windows[0] * 0.8, r.windows.join(' → ')); return `RMS ${r.windows[0].toFixed(4)} → ${r.windows[1].toFixed(4)}`;
    });
    await s.check('ambiances : fondu enchaîné entre zones', async () => {
      const r = await ev({ seconds: 8, args: { windows: [[1.5, 3], [6, 8]] }, setup: `D.defineAmbience('a', [{ type: 'bandpass', freq: 400, gain: 0.08 }]); D.defineAmbience('b', [{ type: 'highpass', freq: 4000, gain: 0.08 }]);
        D.setAmbience('a', 1); return { amb: D.currentAmb, a: D.ambiences.a.nodes.length };` });
      assert(r.info.amb === 'a' && r.windows[0] > 1e-3, JSON.stringify(r)); return `ambiance « a » active, RMS ${r.windows[0].toFixed(4)}`;
    });
    if (h.errors.length) throw new Error(h.errors.join(' | '));
  } finally { await h.close(); }
  const rep = s.done(out); process.exit(rep.failed ? 1 : 0);
})();
