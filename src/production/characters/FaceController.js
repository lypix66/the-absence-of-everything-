// Facial animation on the face morph targets: named expressions (same names
// as Kai's, so dialogue data drives both), automatic blinking with natural
// timing, and lip-sync from the text being spoken (French vowels -> visemes).
import { Rng } from '../../procgen/core/rng.js';

export const EXPRESSIONS = {
  neutral: {},
  happy: { smile: 1, browUp: 0.25 },
  sad: { frown: 0.8, browSad: 1, blink_L: 0.2, blink_R: 0.2 },
  surprised: { eyeWide: 1, browUp: 1, mouthRound: 0.5, mouthOpen: 0.3 },
  curious: { browUp: 0.5, eyeWide: 0.3 },
  perplexed: { browDown: 0.35, browSad: 0.4, mouthWide: 0.2 },
  thoughtful: { browDown: 0.4, blink_L: 0.35, blink_R: 0.35 },
  worried: { browSad: 0.75, frown: 0.35 },
  stern: { browDown: 1, frown: 0.4 },
  serene: { smile: 0.35, blink_L: 0.45, blink_R: 0.45 },
};

// visemes as morph weights
const V = { A: { mouthOpen: 0.85 }, E: { mouthWide: 0.75, mouthOpen: 0.3 }, O: { mouthRound: 0.9, mouthOpen: 0.35 }, M: {}, C: { mouthOpen: 0.22 }, rest: {} };
export function visemeOf(ch) {
  const c = ch.toLowerCase();
  if ('aàâ'.includes(c)) return 'A';
  if ('eéèêëiîïy'.includes(c)) return 'E';
  if ('oôuùûœ'.includes(c)) return 'O';
  if ('mbp'.includes(c)) return 'M';
  if (/[a-zç]/.test(c)) return 'C';
  return 'rest';
}
// timeline [{ t, v }] for a line; punctuation holds the mouth closed longer
export function lipTimeline(text, { rate = 0.065 } = {}) {
  const out = []; let t = 0;
  for (const ch of text) {
    const v = visemeOf(ch);
    out.push({ t, v });
    t += /[.,;:!?…—]/.test(ch) ? rate * 4 : ch === ' ' ? rate * 1.3 : rate;
  }
  out.push({ t, v: 'rest' });
  return { keys: out, duration: t };
}

export class FaceController {
  constructor(faceMesh, { seed = 1, blinkEvery = [2.2, 5.5] } = {}) {
    this.mesh = faceMesh; this.dict = faceMesh.morphTargetDictionary; this.inf = faceMesh.morphTargetInfluences;
    this.rng = new Rng(seed);
    this.current = {}; this.goal = {}; this.expression = 'neutral';
    this.blinkEvery = blinkEvery; this.nextBlink = this.rng.range(...blinkEvery); this.blinkT = -1; this.blinks = 0;
    this.autoBlink = true; this.lip = null; this.mouth = {};
  }
  set(name, intensity = 1) {
    const e = EXPRESSIONS[name]; if (!e) throw new Error(`expression inconnue : ${name}`);
    this.expression = name; this.goal = Object.fromEntries(Object.entries(e).map(([k, v]) => [k, v * intensity]));
  }
  blink() { if (this.blinkT < 0) { this.blinkT = 0; this.blinks++; } }
  speak(text, opt) { this.lip = { ...lipTimeline(text, opt), t: 0 }; return this.lip.duration; }
  get speaking() { return !!this.lip; }
  stopSpeaking() { this.lip = null; }

  update(dt) {
    // expression easing
    const k = 1 - Math.exp(-dt * 8);
    for (const key of Object.keys(this.dict)) this.current[key] = (this.current[key] || 0) + ((this.goal[key] || 0) - (this.current[key] || 0)) * k;
    // blinking: close 0.07 s, open 0.1 s; sometimes a double blink
    if (this.autoBlink) { this.nextBlink -= dt; if (this.nextBlink <= 0) { this.blink(); this.nextBlink = this.rng.chance(0.15) ? 0.32 : this.rng.range(...this.blinkEvery); } }
    let lid = 0;
    if (this.blinkT >= 0) { this.blinkT += dt; const t = this.blinkT; lid = t < 0.07 ? t / 0.07 : Math.max(0, 1 - (t - 0.07) / 0.1); if (t > 0.17) this.blinkT = -1; }
    // lip-sync
    let mouth = {};
    if (this.lip) {
      this.lip.t += dt; const { keys } = this.lip, t = this.lip.t;
      let i = 0; while (i + 1 < keys.length && keys[i + 1].t <= t) i++;
      const a = keys[i], b = keys[Math.min(i + 1, keys.length - 1)], u = b.t > a.t ? Math.min(1, (t - a.t) / (b.t - a.t)) : 1;
      const va = V[a.v], vb = V[b.v];
      for (const key of new Set([...Object.keys(va), ...Object.keys(vb)])) mouth[key] = (va[key] || 0) * (1 - u) + (vb[key] || 0) * u;
      if (t >= this.lip.duration) this.lip = null;
    }
    const mk = 1 - Math.exp(-dt * 25);
    for (const key of ['mouthOpen', 'mouthRound', 'mouthWide']) this.mouth[key] = (this.mouth[key] || 0) + ((mouth[key] || 0) - (this.mouth[key] || 0)) * mk;
    for (const [key, i] of Object.entries(this.dict)) {
      let w = this.current[key] || 0;
      if (key === 'blink_L' || key === 'blink_R') w = Math.max(w, lid);
      if (key in this.mouth) w = Math.min(1, w + this.mouth[key]);
      this.inf[i] = w;
    }
  }
}
