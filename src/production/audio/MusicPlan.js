// Pure music logic (testable without Web Audio): moods (scale, tempo, layers),
// layer gains from intensity, the beat grid, and phrase generation.
export const MOODS = {
  threshold: { root: 62, scale: [0, 2, 3, 5, 7, 9, 10], bpm: 66, layers: ['pad', 'pulse', 'melody', 'choir'] },
  night: { root: 57, scale: [0, 2, 3, 5, 7, 8, 10], bpm: 58, layers: ['pad', 'pulse', 'melody', 'choir'] },
  dawn: { root: 64, scale: [0, 2, 4, 7, 9], bpm: 72, layers: ['pad', 'pulse', 'melody', 'choir'] },
  cosmic: { root: 50, scale: [0, 2, 4, 6, 7, 9, 11], bpm: 54, layers: ['pad', 'pulse', 'melody', 'choir'] },
  inner: { root: 45, scale: [0, 1, 5, 7, 8], bpm: 48, layers: ['pad', 'pulse', 'melody', 'choir'] },
};
// each layer enters over an intensity window [start, full]
export const LAYER_WINDOWS = { pad: [0, 0.05], pulse: [0.2, 0.4], melody: [0.45, 0.65], choir: [0.7, 0.9] };

export function layerGains(intensity) {
  const out = {};
  for (const [k, [a, b]] of Object.entries(LAYER_WINDOWS)) out[k] = Math.max(0, Math.min(1, (intensity - a) / (b - a)));
  return out;
}
export const beatLength = (bpm) => 60 / bpm;
// first beat strictly after t on a grid starting at t0 (quantisation of stingers, events)
export function nextBeat(t, t0, bpm, every = 1) { const L = beatLength(bpm) * every; return t0 + Math.floor((t - t0) / L + 1) * L; }
export const midi = (n) => 440 * Math.pow(2, (n - 69) / 12);
export function degree(mood, d, octave = 0) {
  const s = mood.scale, n = s.length, o = Math.floor(d / n), i = ((d % n) + n) % n;
  return mood.root + s[i] + 12 * (o + octave);
}
// deterministic melodic phrase: a gentle random walk on the scale, resolving to the root
export function phrase(mood, rng, length = 8) {
  const out = []; let d = rng.int(0, 4);
  for (let i = 0; i < length; i++) {
    if (i === length - 1) d = Math.round(d / mood.scale.length) * mood.scale.length;
    else d += rng.pick([-2, -1, -1, 1, 1, 2, 0]);
    d = Math.max(-3, Math.min(9, d));
    out.push({ note: degree(mood, d, 1), beats: rng.pick([1, 1, 2, 2, 3]), rest: rng.chance(0.2) });
  }
  return out;
}
