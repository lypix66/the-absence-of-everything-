// Game-time scheduling. Every scripted wait/tween in the game runs on game
// time (G.uTime), so pausing freezes dialogues and cinematics too, and slow
// machines stay in sync with the simulation.
import { G } from '../render/glsl.js';

const waiters = new Set();
const tweens = new Set();

export function gwait(ms) {
  return new Promise((res) => waiters.add({ t: G.uTime.value + ms / 1000, res }));
}

export function gtween(fn, ms) {
  return new Promise((res) => {
    const t0 = G.uTime.value, dur = Math.max(1e-3, ms / 1000);
    const tw = {
      tick() {
        const k = Math.min(1, (G.uTime.value - t0) / dur);
        fn(k);
        if (k >= 1) { tweens.delete(tw); res(); }
      },
    };
    tweens.add(tw);
  });
}

export function tickTime() {
  for (const w of waiters) if (G.uTime.value >= w.t) { waiters.delete(w); w.res(); }
  for (const tw of tweens) tw.tick();
}
