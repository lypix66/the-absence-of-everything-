// GPU particles: the CPU uploads seeds once; the vertex shader computes each
// particle's position, size and fade from time (no per-frame buffer upload),
// so thousands of motes cost one draw call. Continuous emitters loop; bursts
// play once from the moment burst() is called.
import { Points, BufferGeometry, Float32BufferAttribute, ShaderMaterial, AdditiveBlending, NormalBlending, Color, Vector3 } from 'three';
import { Rng } from '../../procgen/core/rng.js';

export const PARTICLE_PRESETS = {
  dust: { count: 400, life: 9, box: [14, 5, 14], vel: [0.05, 0.04, 0.05], gravity: 0, size: 2.2, color: 0xf4e8d8, alpha: 0.45, swirl: 0.25, additive: false },
  motes: { count: 300, life: 7, box: [10, 4, 10], vel: [0.1, 0.25, 0.1], gravity: -0.02, size: 3.2, color: 0x40e0ff, alpha: 0.9, swirl: 0.6, additive: true },
  embers: { count: 220, life: 4, box: [1.2, 0.3, 1.2], vel: [0.3, 1.4, 0.3], gravity: -0.1, size: 2.8, color: 0xff9a3c, alpha: 1, swirl: 0.8, additive: true },
  souls: { count: 120, life: 10, box: [12, 1, 12], vel: [0.05, 0.6, 0.05], gravity: -0.01, size: 4.5, color: 0xd8c8ff, alpha: 0.8, swirl: 0.4, additive: true },
  sparks: { count: 160, life: 1.6, box: [0.2, 0.2, 0.2], vel: [3, 3.5, 3], gravity: 4, size: 3, color: 0xffe0a0, alpha: 1, swirl: 0, additive: true, burst: true },
  shards: { count: 260, life: 2.6, box: [0.5, 0.5, 0.5], vel: [2.2, 2.8, 2.2], gravity: 1.2, size: 3.6, color: 0x9a6ad0, alpha: 1, swirl: 0.3, additive: true, burst: true },
};

export class ParticleSystem {
  constructor(preset = 'dust', { position = new Vector3(), seed = 1, quality = 1, ...over } = {}) {
    const P = { ...PARTICLE_PRESETS[preset], ...over };
    this.P = P; this.preset = preset;
    const n = Math.max(8, Math.round(P.count * quality)), rng = new Rng(seed);
    const pos = new Float32Array(n * 3), vel = new Float32Array(n * 3), seedA = new Float32Array(n * 2);
    for (let i = 0; i < n; i++) {
      pos.set([rng.range(-0.5, 0.5) * P.box[0], rng.range(-0.5, 0.5) * P.box[1], rng.range(-0.5, 0.5) * P.box[2]], i * 3);
      vel.set([rng.range(-1, 1) * P.vel[0], P.burst ? rng.range(0.3, 1) * P.vel[1] : rng.range(-0.3, 1) * P.vel[1], rng.range(-1, 1) * P.vel[2]], i * 3);
      seedA.set([rng.next(), rng.next()], i * 2);
    }
    const g = new BufferGeometry();
    g.setAttribute('position', new Float32BufferAttribute(pos, 3));
    g.setAttribute('aVel', new Float32BufferAttribute(vel, 3));
    g.setAttribute('aSeed', new Float32BufferAttribute(seedA, 2));
    this.uniforms = {
      uTime: { value: 0 }, uStart: { value: P.burst ? -1e4 : 0 }, uLife: { value: P.life }, uGravity: { value: P.gravity }, uSize: { value: P.size },
      uColor: { value: new Color(P.color) }, uAlpha: { value: P.alpha }, uSwirl: { value: P.swirl }, uBurst: { value: P.burst ? 1 : 0 }, uPixelRatio: { value: 1 }, uIntensity: { value: 1 },
    };
    const m = new ShaderMaterial({
      uniforms: this.uniforms, transparent: true, depthWrite: false, blending: P.additive ? AdditiveBlending : NormalBlending,
      vertexShader: `uniform float uTime, uStart, uLife, uGravity, uSize, uSwirl, uBurst, uPixelRatio; attribute vec3 aVel; attribute vec2 aSeed; varying float vA;
        void main(){
          float t = uTime - uStart;
          float age = uBurst > 0.5 ? t / uLife : fract(t / uLife + aSeed.x);
          float alive = uBurst > 0.5 ? step(0.0, t) * step(age, 1.0) : 1.0;
          float s = age * uLife;
          vec3 p = position + aVel * s - vec3(0.0, 0.5 * uGravity * s * s, 0.0);
          p.x += sin(s * 1.3 + aSeed.y * 6.283) * uSwirl; p.z += cos(s * 1.1 + aSeed.x * 6.283) * uSwirl;
          vA = alive * smoothstep(0.0, 0.12, age) * (1.0 - smoothstep(0.65, 1.0, age));
          vec4 mv = modelViewMatrix * vec4(p, 1.0);
          gl_PointSize = uSize * uPixelRatio * (0.6 + aSeed.y * 0.8) * (10.0 / max(1.0, -mv.z));
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: `uniform vec3 uColor; uniform float uAlpha, uIntensity; varying float vA;
        void main(){ float d = length(gl_PointCoord - 0.5); float k = smoothstep(0.5, 0.05, d); if (k * vA < 0.01) discard; gl_FragColor = vec4(uColor * uIntensity, k * vA * uAlpha); }`,
    });
    this.points = new Points(g, m); this.points.position.copy(position); this.points.frustumCulled = false; this.points.name = `particles:${preset}`;
    this.count = n; this.time = 0;
  }
  burst(at = null) { if (at) this.points.position.copy(at); this.uniforms.uStart.value = this.time; }
  get active() { return !this.P.burst || (this.time - this.uniforms.uStart.value) < this.P.life; }
  update(dt) { this.time += dt; this.uniforms.uTime.value = this.time; }
  dispose() { this.points.parent?.remove(this.points); this.points.geometry.dispose(); this.points.material.dispose(); }
}
