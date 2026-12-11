// Personalities: stable traits, a relationship with the player and a mood that
// moves with events and slowly returns to the character's baseline. The mood
// chooses the face (expression), the barks (short lines) and how the
// character reacts; dialogue choices change trust/affinity through `react`.
import { Rng } from '../../procgen/core/rng.js';

export const TRAITS = ['warmth', 'openness', 'melancholy', 'curiosity', 'reserve'];

// reaction kinds -> mood change (valence: sad..glad, arousal: calm..stirred)
export const REACTIONS = {
  kindness: { valence: 0.35, arousal: 0.05, trust: 1, affinity: 1 },
  honesty: { valence: 0.1, arousal: 0.1, trust: 1 },
  coldness: { valence: -0.3, arousal: 0.1, affinity: -1 },
  silence: { valence: -0.05, arousal: -0.1 },
  surprise: { valence: 0, arousal: 0.6 },
  loss: { valence: -0.6, arousal: 0.2 },
  wonder: { valence: 0.3, arousal: 0.4 },
  intrusion: { valence: -0.2, arousal: 0.4, trust: -1 },
};

export class Personality {
  constructor({ id, traits = {}, baseline = null, barks = [], seed = 1 }) {
    this.id = id;
    this.traits = Object.fromEntries(TRAITS.map((t) => [t, traits[t] ?? 0.5]));
    const T = this.traits;
    this.baseline = baseline || { valence: (T.warmth - T.melancholy) * 0.6, arousal: (T.curiosity - T.reserve) * 0.4 };
    this.mood = { ...this.baseline };
    this.rel = { trust: 0, affinity: 0 };
    this.barks = barks; this.recent = []; this.rng = new Rng(seed); this.history = [];
  }
  // traits scale the impact: warm characters feel kindness more, reserved ones show less
  react(kind, intensity = 1) {
    const r = REACTIONS[kind]; if (!r) throw new Error(`réaction inconnue : ${kind}`);
    const T = this.traits;
    const feel = intensity * (kind === 'kindness' ? 0.6 + T.warmth * 0.8 : kind === 'loss' ? 0.6 + T.melancholy * 0.8 : kind === 'wonder' || kind === 'surprise' ? 0.6 + T.curiosity * 0.8 : 1);
    const show = 1 - T.reserve * 0.5;
    this.mood.valence = clamp(this.mood.valence + r.valence * feel * show, -1, 1);
    this.mood.arousal = clamp(this.mood.arousal + r.arousal * feel * show, -1, 1);
    if (r.trust) this.rel.trust += r.trust;
    if (r.affinity) this.rel.affinity += r.affinity;
    this.history.push(kind);
    return this.expression();
  }
  update(dt) { // mood relaxes towards the baseline (half-life ~ 20 s)
    const k = 1 - Math.exp(-dt / 29);
    this.mood.valence += (this.baseline.valence - this.mood.valence) * k;
    this.mood.arousal += (this.baseline.arousal - this.mood.arousal) * k;
  }
  expression() {
    const { valence: v, arousal: a } = this.mood;
    if (a > 0.45 && Math.abs(v) < 0.25) return 'surprised';
    if (v > 0.35) return a > 0.2 ? 'happy' : 'serene';
    if (v < -0.35) return a > 0.25 ? 'worried' : 'sad';
    if (a > 0.2) return 'curious';
    if (v < -0.12) return 'thoughtful';
    return 'neutral';
  }
  // bark: { text, mood?: 'glad'|'sad'|'calm'|'stirred', minTrust?, trait? } -> best match, no immediate repeats
  bark(context = {}) {
    const m = this.mood;
    const tag = m.valence > 0.25 ? 'glad' : m.valence < -0.25 ? 'sad' : m.arousal > 0.25 ? 'stirred' : 'calm';
    const pool = this.barks.filter((b) => (b.minTrust ?? -Infinity) <= this.rel.trust && (!b.when || b.when === context.when) && !this.recent.includes(b.text));
    if (!pool.length) return null;
    const w = Object.fromEntries(pool.map((b, i) => [i, (b.mood === tag ? 4 : b.mood ? 0.3 : 1) * (b.trait ? 0.5 + this.traits[b.trait] : 1)]));
    const pick = pool[Number(this.rng.weighted(w))];
    this.recent.push(pick.text); if (this.recent.length > Math.min(3, this.barks.length - 1)) this.recent.shift();
    return pick.text;
  }
  // values exposed to conditions: trust.<id>, affinity.<id>, mood.<id>.valence ...
  resolve(name) {
    const [k, id, sub] = name.split('.');
    if (id !== this.id) return undefined;
    if (k === 'trust' || k === 'affinity') return this.rel[k];
    if (k === 'mood') return this.mood[sub];
    if (k === 'trait') return this.traits[sub];
    return undefined;
  }
}
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
