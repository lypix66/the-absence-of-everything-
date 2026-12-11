// Dimensions: a named set of world parameters (light, fog, sky, gravity,
// movement mode, perception, music mood). The DimensionManager blends between
// two dimensions over time, writing the shared uniforms (G), the lighting rig
// and the final pass, and emits 'dimension.*' events so audio and VFX follow.
// Pure numbers until apply(): blend() is tested headless.
export const DIMENSIONS = {
  'threshold-dusk': { light: 'dusk', sky: { zenith: 0x1a1440, horizon: 0xd88ab0 }, fog: 0x3a2350, fogSun: 0xf0a080, density: 0.006,
    gravity: 9, fly: false, perception: { sat: 1.08, vignette: 0.55, chroma: 1.0, warp: 0 }, music: 'threshold', glow: 1 },
  'threshold-night': { light: 'night', sky: { zenith: 0x0a0820, horizon: 0x5a4a9a }, fog: 0x1a1236, fogSun: 0x6a5ab0, density: 0.008,
    gravity: 9, fly: false, perception: { sat: 0.9, vignette: 0.7, chroma: 1.0, warp: 0 }, music: 'night', glow: 1.3 },
  'dawn-garden': { light: 'dawn', sky: { zenith: 0x4a3a80, horizon: 0xffc0d8 }, fog: 0x6a4a70, fogSun: 0xffc090, density: 0.005,
    gravity: 9, fly: false, perception: { sat: 1.12, vignette: 0.45, chroma: 0.8, warp: 0 }, music: 'dawn', glow: 0.8 },
  'cosmic-void': { light: 'cosmic', sky: { zenith: 0x120c34, horizon: 0x9a6ad0 }, fog: 0x180c30, fogSun: 0x40c0e0, density: 0.004,
    gravity: 3, fly: true, perception: { sat: 1.2, vignette: 0.65, chroma: 2.2, warp: 0.25 }, music: 'cosmic', glow: 1.6 },
  'inner-sight': { light: 'night', sky: { zenith: 0x02020a, horizon: 0x203050 }, fog: 0x05060f, fogSun: 0x2a6080, density: 0.012,
    gravity: 6, fly: false, perception: { sat: 0.35, vignette: 0.9, chroma: 1.6, warp: 0.4 }, music: 'inner', glow: 2 },
};

const lerp = (a, b, k) => a + (b - a) * k;
const lerpHex = (a, b, k) => {
  const r = Math.round(lerp((a >> 16) & 255, (b >> 16) & 255, k)), g = Math.round(lerp((a >> 8) & 255, (b >> 8) & 255, k)), bl = Math.round(lerp(a & 255, b & 255, k));
  return (r << 16) | (g << 8) | bl;
};
export const smooth = (k) => k * k * (3 - 2 * k);

// blended state between two dimension definitions
export function blend(A, B, k) {
  const s = smooth(Math.min(1, Math.max(0, k)));
  return {
    sky: { zenith: lerpHex(A.sky.zenith, B.sky.zenith, s), horizon: lerpHex(A.sky.horizon, B.sky.horizon, s) },
    fog: lerpHex(A.fog, B.fog, s), fogSun: lerpHex(A.fogSun, B.fogSun, s), density: lerp(A.density, B.density, s),
    gravity: lerp(A.gravity, B.gravity, s), fly: s < 0.5 ? A.fly : B.fly, glow: lerp(A.glow, B.glow, s),
    perception: Object.fromEntries(Object.keys(A.perception).map((key) => [key, lerp(A.perception[key], B.perception[key] ?? A.perception[key], s)])),
    light: s < 0.5 ? A.light : B.light, music: s < 0.5 ? A.music : B.music, k: s,
  };
}

export class DimensionManager {
  constructor({ bus = null, defs = DIMENSIONS, initial = 'threshold-dusk' } = {}) {
    this.bus = bus; this.defs = defs; this.current = initial; this.from = null; this.to = null; this.t = 0; this.dur = 0;
    this.state = blend(defs[initial], defs[initial], 1); this.targets = [];
  }
  // targets: { G, fx (final pass uniforms), player, sky (material with uZenith/uHorizon), lighting (LightingGenerator) }
  bind(targets) { this.targets.push(targets); this.apply(); return this; }
  get transitioning() { return !!this.to; }
  go(id, duration = 3) {
    if (!this.defs[id]) throw new Error(`dimension inconnue : ${id}`);
    if (id === this.current && !this.to) return Promise.resolve();
    this.from = this.current; this.to = id; this.t = 0; this.dur = Math.max(0.001, duration);
    this.bus?.emit('dimension.leave', { from: this.from, to: id, duration });
    return new Promise((res) => { this._done = res; });
  }
  update(dt) {
    if (!this.to) return;
    this.t += dt;
    const k = Math.min(1, this.t / this.dur);
    this.state = blend(this.defs[this.from], this.defs[this.to], k);
    this.bus?.emit('dimension.progress', { from: this.from, to: this.to, k: this.state.k });
    this.apply();
    if (k >= 1) {
      const from = this.from; this.current = this.to; this.to = this.from = null;
      this.bus?.emit('dimension.enter', { id: this.current, from });
      this._done?.();
    }
  }
  apply() {
    const s = this.state;
    for (const t of this.targets) {
      if (t.G) { t.G.uFogColor.value.setHex(s.fog); t.G.uFogSun.value.setHex(s.fogSun); t.G.uFogDensity.value = s.density; t.G.uWorldGlow.value = s.glow; }
      if (t.fx) { t.fx.uSat.value = s.perception.sat; t.fx.uVignette.value = s.perception.vignette; t.fx.uChroma.value = s.perception.chroma; t.fx.uWarp.value = s.perception.warp; }
      if (t.player) { t.player.gravity = s.gravity; t.player.fly = s.fly; }
      if (t.sky?.uniforms) { t.sky.uniforms.uZenith?.value.setHex(s.sky.zenith); t.sky.uniforms.uHorizon?.value.setHex(s.sky.horizon); }
      t.onApply?.(s);
    }
  }
}
