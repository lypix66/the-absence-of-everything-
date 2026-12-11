// Screen-space perception effects, inserted in the game's composer just before
// the final grading pass (the existing passes are untouched):
//   uDistort  heat-haze / reality wobble        uRipple  shock ring from a screen point
//   uTunnel   peripheral darkening + blur       uDouble  double vision (ghost offset)
//   uDesat    desaturation                      uShift   hue shift towards uTint
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { Vector2, Color } from 'three';

export const PerceptionShader = {
  uniforms: {
    tDiffuse: { value: null }, uTime: { value: 0 }, uDistort: { value: 0 }, uRipple: { value: 0 }, uRippleAt: { value: new Vector2(0.5, 0.5) },
    uTunnel: { value: 0 }, uDouble: { value: 0 }, uDesat: { value: 0 }, uShift: { value: 0 }, uTint: { value: new Color(0x9a6ad0) }, uAspect: { value: 1 },
  },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse; uniform float uTime, uDistort, uRipple, uTunnel, uDouble, uDesat, uShift, uAspect; uniform vec2 uRippleAt; uniform vec3 uTint; varying vec2 vUv;
    void main(){
      vec2 uv = vUv;
      uv += uDistort * 0.012 * vec2(sin(uv.y * 38.0 + uTime * 3.1), cos(uv.x * 31.0 + uTime * 2.7));
      if (uRipple > 0.0) {
        vec2 d = (uv - uRippleAt) * vec2(uAspect, 1.0); float r = length(d), front = uRipple * 1.6;
        float w = exp(-pow((r - front) * 18.0, 2.0)) * (1.0 - uRipple);
        uv += normalize(d + 1e-5) / vec2(uAspect, 1.0) * w * 0.03;
      }
      vec3 c = texture2D(tDiffuse, uv).rgb;
      if (uDouble > 0.0) c = mix(c, texture2D(tDiffuse, uv + vec2(0.012 * uDouble * sin(uTime * 0.7), 0.004 * uDouble)).rgb, 0.4 * uDouble);
      float l = dot(c, vec3(0.299, 0.587, 0.114));
      c = mix(c, vec3(l), uDesat);
      c = mix(c, l * uTint * 1.6, uShift);
      vec2 q = (vUv - 0.5) * vec2(uAspect, 1.0); float e = smoothstep(0.25, 0.85, length(q));
      c *= 1.0 - uTunnel * e;
      gl_FragColor = vec4(c, 1.0);
    }`,
};

export class PerceptionPass extends ShaderPass {
  constructor() { super(PerceptionShader); this.u = this.uniforms; this.rippleT = -1; }
  ripple(x = 0.5, y = 0.5) { this.u.uRippleAt.value.set(x, y); this.rippleT = 0; }
  // insert before the engine's final pass (grading, vignette, eyelids)
  static install(engine) {
    const p = new PerceptionPass(); const passes = engine.composer.passes, i = passes.indexOf(engine.final);
    engine.composer.insertPass(p, i < 0 ? passes.length : i);
    return p;
  }
  update(dt, aspect = 1) {
    this.u.uTime.value += dt; this.u.uAspect.value = aspect;
    if (this.rippleT >= 0) { this.rippleT += dt / 1.4; this.u.uRipple.value = Math.min(1, this.rippleT); if (this.rippleT >= 1) { this.rippleT = -1; this.u.uRipple.value = 0; } }
    // the pass costs a full-screen draw: skip it when nothing is active
    const u = this.u; this.enabled = u.uDistort.value > 0.001 || u.uRipple.value > 0 || u.uTunnel.value > 0.001 || u.uDouble.value > 0.001 || u.uDesat.value > 0.001 || u.uShift.value > 0.001;
  }
}
