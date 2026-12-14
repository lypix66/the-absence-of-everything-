// Phase 06 — cinematic lighting presets (dawn, dusk, night, cosmic) and smooth transitions.
//
// A preset sets, together: the sky gradient (zenith / mid / horizon / opposite), the hemisphere
// light, the key light (the Iris-sun), a FILL light from the opposite side (the cure for
// backlighting: faces turned away from the sun keep a cool readable value instead of going black),
// fog colour / density, post-processing (exposure gain, saturation, lift, vignette), bloom, how much
// the lamps give (lamps matter more at night), the water tint and the world glow.
// Palette of the art direction: #223A5A, #0B8FA3, #3F2F7B, #AF3DB6, #F0A56F (+ warm lamps).
//
//   const atmo = new Atmosphere({ engine, lighting: wb.lighting, sky, lib: wb.lib, root });
//   atmo.apply('night');            // blends over ~2 s
//   atmo.apply('dawn', true);       // instant
//   atmo.update(dt);                // each frame
import { Color, DirectionalLight, Vector3 } from 'three';
import { G } from '../../render/glsl.js';

export const PRESETS_V2 = {
  dawn: {
    label: 'Aube', zenith: 0x1c2c58, mid: 0x6a5a9a, horizon: 0xf0a56f, opp: 0x3a6a8a,
    hemiSky: 0xf0c8e8, hemiGround: 0x3f2f7b, hemi: 1.3, sun: 0xffc8a8, sunI: 2.3, sunDir: [-0.7, 0.22, -0.55],
    fill: 0x7ab8d8, fillI: 0.6, fog: 0x6a5a82, fogSun: 0xffb890, density: 0.0040,
    sat: 0.94, gain: [1.04, 0.95, 1.04], lift: [0.03, 0.012, 0.04], vignette: 0.45, bloom: 0.5, bloomT: 1.0,
    lamps: 0.55, pave: 0, deep: 0x1a2c5a, shallow: 0x4a8a9a, glow: 0.9, iris: 0.12,
  },
  dusk: {
    label: 'Crépuscule', zenith: 0x0c0a26, mid: 0x3f2f7b, horizon: 0xe07a6a, opp: 0x0b8fa3,
    hemiSky: 0xb8a6ff, hemiGround: 0x3a1f48, hemi: 1.25, sun: 0xffb88a, sunI: 2.2, sunDir: [0.8, 0.2, -0.45],
    fill: 0x5aa8c8, fillI: 0.85, fog: 0x2a1a44, fogSun: 0xf0a080, density: 0.0040,
    sat: 1.06, gain: [1.0, 0.98, 1.0], lift: [0.012, 0.004, 0.03], vignette: 0.5, bloom: 0.7, bloomT: 1.0,
    lamps: 1.0, pave: 0.02, deep: 0x0c1a40, shallow: 0x2a7a8a, glow: 1.0, iris: 0.15,
  },
  night: {
    label: 'Nuit', zenith: 0x02020c, mid: 0x0e1236, horizon: 0x223a5a, opp: 0x1a2a4a,
    hemiSky: 0x5a6ab0, hemiGround: 0x140c28, hemi: 0.42, sun: 0xa8c0ff, sunI: 0.4, sunDir: [-0.35, 0.6, -0.7],
    fill: 0x5b3a8c, fillI: 0.3, fog: 0x0c0e26, fogSun: 0x3a4a8a, density: 0.0055,
    sat: 1.08, gain: [0.9, 0.93, 1.0], lift: [0.008, 0.012, 0.035], vignette: 0.6, bloom: 0.8, bloomT: 0.95,
    lamps: 0.95, pave: 0.08, deep: 0x060c26, shallow: 0x1a4a6a, glow: 0.95, iris: 0.1,
  },
  cosmic: {
    label: 'Cosmique', zenith: 0x0a0420, mid: 0x3f2f7b, horizon: 0xaf3db6, opp: 0x0b8fa3,
    hemiSky: 0x9a8af0, hemiGround: 0x22103a, hemi: 1.1, sun: 0xa0f0ff, sunI: 1.7, sunDir: [0.15, 0.55, -0.8],
    fill: 0xaf3db6, fillI: 0.55, fog: 0x180c30, fogSun: 0x40c0e0, density: 0.0032,
    sat: 1.12, gain: [1.0, 0.98, 1.05], lift: [0.03, 0.01, 0.05], vignette: 0.5, bloom: 1.0, bloomT: 0.95,
    lamps: 1.1, pave: 0.04, deep: 0x140a40, shallow: 0x3a5aaa, glow: 1.35, iris: 0.5,
  },
};
export const PRESET_ORDER = ['dawn', 'dusk', 'night', 'cosmic'];

const COLORS = ['zenith', 'mid', 'horizon', 'opp', 'hemiSky', 'hemiGround', 'sun', 'fill', 'fog', 'fogSun', 'deep', 'shallow'];
const NUMS = ['hemi', 'sunI', 'fillI', 'density', 'sat', 'vignette', 'bloom', 'bloomT', 'lamps', 'glow', 'iris', 'pave'];

export class Atmosphere {
  constructor({ engine, lighting, sky = null, lib = null, root = null }) {
    this.engine = engine; this.lighting = lighting; this.sky = sky; this.lib = lib;
    this.fillLight = new DirectionalLight(0xffffff, 0); root?.add(this.fillLight); root?.add(this.fillLight.target);
    this.cur = null; this.target = null; this.name = null; this.k = 1;
    for (const e of lighting.emitters) e.base ??= e.intensity;
  }
  state(P) {
    const s = { sunDir: new Vector3(...P.sunDir).normalize(), gain: new Color(...P.gain), lift: new Color(...P.lift) };
    for (const k of COLORS) s[k] = new Color(P[k]);
    for (const k of NUMS) s[k] = P[k];
    return s;
  }
  apply(name, instant = false) {
    const P = PRESETS_V2[name]; if (!P) return false;
    this.name = name; this.target = this.state(P);
    if (instant || !this.cur) { this.cur = this.state(P); this.k = 1; this.write(); } else this.k = 0;
    return true;
  }
  update(dt) {
    if (!this.target || this.k >= 1) return;
    const a = 1 - Math.exp(-dt * 2.2); this.k = Math.min(1, this.k + dt / 2.5);
    const c = this.cur, t = this.target;
    for (const k of COLORS) c[k].lerp(t[k], a);
    for (const k of NUMS) c[k] += (t[k] - c[k]) * a;
    c.sunDir.lerp(t.sunDir, a).normalize(); c.gain.lerp(t.gain, a); c.lift.lerp(t.lift, a);
    if (this.k >= 1) this.cur = this.state(PRESETS_V2[this.name]);
    this.write();
  }
  write() {
    const c = this.cur, L = this.lighting, e = this.engine;
    const su = this.sky?.material?.uniforms;
    if (su) { su.uZenith?.value.copy(c.zenith); su.uMid?.value.copy(c.mid); su.uHorizon?.value.copy(c.horizon); su.uOpp?.value.copy(c.opp); }
    if (L.hemi) { L.hemi.color.copy(c.hemiSky); L.hemi.groundColor.copy(c.hemiGround); L.hemi.intensity = c.hemi; }
    if (L.sun) { L.sun.color.copy(c.sun); L.sun.intensity = c.sunI; L.sun.position.copy(c.sunDir).multiplyScalar(80); }
    // the fill comes from the side opposite the sun, a little from above: no black backlit faces
    this.fillLight.color.copy(c.fill); this.fillLight.intensity = c.fillI;
    this.fillLight.position.set(-c.sunDir.x * 60, 40, -c.sunDir.z * 60);
    G.uSunDir.value.copy(c.sunDir); G.uFogColor.value.copy(c.fog); G.uFogSun.value.copy(c.fogSun); G.uFogDensity.value = c.density;
    G.uWorldGlow.value = c.glow; G.uIris.value = c.iris;
    if (e?.fx) { e.fx.uSat.value = c.sat; e.fx.uVignette.value = c.vignette; e.fx.uGain?.value.copy(c.gain); e.fx.uLift?.value.copy(c.lift); }
    if (e?.bloom) { e.bloom.strength = c.bloom; e.bloom.threshold = c.bloomT; }
    for (const em of L.emitters) em.intensity = (em.base ?? em.intensity) * c.lamps;
    // falling water and foam take a little of the preset's light (not pure white in every ambience)
    const cs = this.lib?.mats.get('cascade'); if (cs?.uniforms?.uFoam) cs.uniforms.uFoam.value.set(0xf4f0ff).lerp(c.fogSun, 0.25).lerp(c.hemiSky, 0.35).multiplyScalar(0.55 + 0.45 * Math.min(1, c.hemi));
    if (this.lib?.uPave) this.lib.uPave.value = c.pave;
    const lp = this.lib?.mats.get('lightpool'); if (lp?.uniforms?.uLamps) lp.uniforms.uLamps.value = c.lamps;
    for (const k of ['water', 'water6', 'cascade']) { const w = this.lib?.mats.get(k); if (w?.uniforms?.uDeep) { w.uniforms.uDeep.value.copy(c.deep); w.uniforms.uShallow.value.copy(c.shallow); } }
  }
  dispose() { this.fillLight.parent?.remove(this.fillLight); this.fillLight.target.parent?.remove(this.fillLight.target); this.fillLight.dispose?.(); }
}
