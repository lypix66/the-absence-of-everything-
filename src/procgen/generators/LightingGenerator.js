// Lighting rig: sky/ground hemisphere, a directional "Iris" sun, and a small
// pool of real PointLights reassigned every frame to the emitters nearest the
// camera (lanterns, lamps, windows stay emissive + bloom). Presets set the
// shared fog/sun uniforms so every patched material agrees with the sky.
import { HemisphereLight, DirectionalLight, PointLight, Color, Vector3, Group } from 'three';
import { G } from '../../render/glsl.js';

export const LIGHT_PRESETS = {
  dusk: { sky: 0xb8a6ff, ground: 0x3a1f48, hemi: 1.1, sun: 0xffc89a, sunI: 2.2, sunDir: [0.35, 0.22, -1], fog: 0x3a2350, fogSun: 0xf0a080, density: 0.006 },
  night: { sky: 0x5a4a9a, ground: 0x1a1030, hemi: 0.7, sun: 0x9ab8ff, sunI: 0.6, sunDir: [-0.2, 0.5, -1], fog: 0x1a1236, fogSun: 0x6a5ab0, density: 0.008 },
  cosmic: { sky: 0x7a6ae0, ground: 0x200a30, hemi: 0.9, sun: 0xa0f0ff, sunI: 1.4, sunDir: [0.1, 0.4, -1], fog: 0x180c30, fogSun: 0x40c0e0, density: 0.004 },
  dawn: { sky: 0xffc0d8, ground: 0x4a3050, hemi: 1.3, sun: 0xffe0b0, sunI: 2.6, sunDir: [-0.5, 0.18, -1], fog: 0x6a4a70, fogSun: 0xffc090, density: 0.005 },
};
const POOL = { low: 2, medium: 4, high: 6 };

export class LightingGenerator {
  constructor(builder) { this.b = builder; this.emitters = []; this.pool = []; this.group = null; this._v = new Vector3(); }

  // sunDir: optional override [x, y, z] (direction towards the sun) to light a composition from the front
  rig({ preset = 'dusk', quality = this.b.quality, shadows = false, sunDir = null } = {}) {
    const P = { ...LIGHT_PRESETS[preset], ...(sunDir ? { sunDir } : {}) };
    const g = new Group(); g.name = 'lighting';
    this.hemi = new HemisphereLight(P.sky, P.ground, P.hemi); g.add(this.hemi);
    const dir = new Vector3(...P.sunDir).normalize();
    this.sun = new DirectionalLight(P.sun, P.sunI); this.sun.position.copy(dir).multiplyScalar(80); g.add(this.sun); g.add(this.sun.target);
    if (shadows && quality === 'high') { this.sun.castShadow = true; this.sun.shadow.mapSize.set(1024, 1024); }
    G.uSunDir.value.copy(dir); G.uFogColor.value.set(P.fog); G.uFogSun.value.set(P.fogSun); G.uFogDensity.value = P.density;
    // pool lights stay visible (intensity 0 when unused): a constant light count never
    // forces every lit shader to recompile mid-game
    for (let i = 0; i < (POOL[quality] ?? 4); i++) { const l = new PointLight(0xffffff, 0, 10, 2); this.pool.push(l); g.add(l); }
    this.group = g; this.preset = P;
    return g;
  }
  add(emitters) { for (const e of emitters) this.emitters.push({ ...e, pos: e.pos.clone(), color: new Color(e.color) }); return this; }

  // nearest emitters (slightly favouring those in front of the camera) get the real lights
  update(camera) {
    if (!this.pool.length || !this.emitters.length) return;
    const cp = camera.position, fwd = camera.getWorldDirection(this._v);
    for (const e of this.emitters) {
      const dx = e.pos.x - cp.x, dy = e.pos.y - cp.y, dz = e.pos.z - cp.z, d = Math.hypot(dx, dy, dz) || 1;
      e.score = d * (1.25 - 0.45 * Math.max(0, (dx * fwd.x + dy * fwd.y + dz * fwd.z) / d));
    }
    const best = [...this.emitters].sort((a, b) => a.score - b.score).slice(0, this.pool.length);
    this.pool.forEach((l, i) => {
      const e = best[i];
      if (!e) { l.intensity = 0; return; }
      l.position.copy(e.pos); l.color.copy(e.color); l.intensity = e.intensity; l.distance = e.range;
    });
  }
  get count() { return this.emitters.length; }
}
