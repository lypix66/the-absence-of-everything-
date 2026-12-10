// Dual-filter HDR bloom (13-tap downsample with Karis average on the first
// level, 9-tap tent upsample), as in Jimenez, "Next Generation Post Processing
// in Call of Duty: Advanced Warfare" (SIGGRAPH 2014).
//
// Replaces three's UnrealBloomPass, whose single-tap downsampling and bilinear
// upsampling of very low mips turned small, very bright highlights (sea
// plankton, spores) into visible soft squares. Also cheaper on mobile GPUs.
import { ShaderMaterial, WebGLRenderTarget, HalfFloatType, LinearFilter, Vector2, AdditiveBlending, NoBlending } from 'three';
import { Pass, FullScreenQuad } from 'three/examples/jsm/postprocessing/Pass.js';

const VS = /* glsl */ `varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`;

const DOWN = /* glsl */ `
  uniform sampler2D tSrc; uniform vec2 uTexel; uniform float uFirst, uThreshold, uKnee; varying vec2 vUv;
  vec3 s(vec2 o){ return texture2D(tSrc, vUv + o * uTexel).rgb; }
  float luma(vec3 c){ return dot(c, vec3(0.2126, 0.7152, 0.0722)); }
  // Karis average: weight each 2x2 group by 1/(1+luma) so a lone firefly cannot dominate
  vec3 kw(vec3 c){ return c / (1.0 + luma(c)); }
  vec3 prefilter(vec3 c){
    float br = max(c.r, max(c.g, c.b));
    float rq = clamp(br - uThreshold + uKnee, 0.0, 2.0 * uKnee);
    rq = rq * rq / (4.0 * uKnee + 1e-4);
    return c * max(rq, br - uThreshold) / max(br, 1e-4);
  }
  void main(){
    vec3 a = s(vec2(-2.0, 2.0)), b = s(vec2(0.0, 2.0)), c = s(vec2(2.0, 2.0));
    vec3 d = s(vec2(-2.0, 0.0)), e = s(vec2(0.0, 0.0)), f = s(vec2(2.0, 0.0));
    vec3 g = s(vec2(-2.0, -2.0)), h = s(vec2(0.0, -2.0)), i = s(vec2(2.0, -2.0));
    vec3 j = s(vec2(-1.0, 1.0)), k = s(vec2(1.0, 1.0)), l = s(vec2(-1.0, -1.0)), m = s(vec2(1.0, -1.0));
    vec3 col;
    if (uFirst > 0.5) {
      vec3 g0 = (a + b + d + e) * 0.25, g1 = (b + c + e + f) * 0.25, g2 = (d + e + g + h) * 0.25, g3 = (e + f + h + i) * 0.25, g4 = (j + k + l + m) * 0.25;
      vec3 w0 = kw(g0), w1 = kw(g1), w2 = kw(g2), w3 = kw(g3), w4 = kw(g4);
      float n = 0.125 * (1.0/(1.0+luma(g0)) + 1.0/(1.0+luma(g1)) + 1.0/(1.0+luma(g2)) + 1.0/(1.0+luma(g3))) + 0.5/(1.0+luma(g4));
      col = ((w0 + w1 + w2 + w3) * 0.125 + w4 * 0.5) / max(n, 1e-4);
      col = prefilter(col);
    } else {
      col = e * 0.125 + (a + c + g + i) * 0.03125 + (b + d + f + h) * 0.0625 + (j + k + l + m) * 0.125;
    }
    gl_FragColor = vec4(max(col, 0.0), 1.0);
  }`;

const UP = /* glsl */ `
  uniform sampler2D tSrc; uniform vec2 uTexel; uniform float uRadius, uWeight; varying vec2 vUv;
  vec3 s(vec2 o){ return texture2D(tSrc, vUv + o * uTexel * uRadius).rgb; }
  void main(){
    vec3 c = s(vec2(0.0)) * 4.0
      + (s(vec2(-1.0, 0.0)) + s(vec2(1.0, 0.0)) + s(vec2(0.0, -1.0)) + s(vec2(0.0, 1.0))) * 2.0
      + (s(vec2(-1.0, -1.0)) + s(vec2(1.0, -1.0)) + s(vec2(-1.0, 1.0)) + s(vec2(1.0, 1.0)));
    gl_FragColor = vec4(c / 16.0 * uWeight, 1.0);
  }`;

const COMPOSE = /* glsl */ `
  uniform sampler2D tDiffuse, tBloom; uniform float uStrength; varying vec2 vUv;
  void main(){ vec4 b = texture2D(tDiffuse, vUv); gl_FragColor = vec4(b.rgb + texture2D(tBloom, vUv).rgb * uStrength, b.a); }`;

export class DualBloomPass extends Pass {
  constructor({ strength = 0.6, radius = 0.6, threshold = 1.0, levels = 6 } = {}) {
    super();
    this.strength = strength; this.radius = radius; this.threshold = threshold;
    this.levels = levels; this.scale = 0.5;
    const opt = { type: HalfFloatType, minFilter: LinearFilter, magFilter: LinearFilter, depthBuffer: false };
    this.mips = Array.from({ length: levels }, () => new WebGLRenderTarget(1, 1, opt));
    this.down = new ShaderMaterial({ uniforms: { tSrc: { value: null }, uTexel: { value: new Vector2() }, uFirst: { value: 0 }, uThreshold: { value: 1 }, uKnee: { value: 0.5 } }, vertexShader: VS, fragmentShader: DOWN, depthTest: false, depthWrite: false, blending: NoBlending });
    this.up = new ShaderMaterial({ uniforms: { tSrc: { value: null }, uTexel: { value: new Vector2() }, uRadius: { value: 1 }, uWeight: { value: 1 } }, vertexShader: VS, fragmentShader: UP, depthTest: false, depthWrite: false, blending: AdditiveBlending, transparent: true });
    this.compose = new ShaderMaterial({ uniforms: { tDiffuse: { value: null }, tBloom: { value: null }, uStrength: { value: 1 } }, vertexShader: VS, fragmentShader: COMPOSE, depthTest: false, depthWrite: false });
    this.quad = new FullScreenQuad(null);
    this.size = new Vector2(1, 1);
  }

  setSize(w, h) {
    this.size.set(w, h);
    let x = Math.max(1, Math.round(w * this.scale)), y = Math.max(1, Math.round(h * this.scale));
    for (const rt of this.mips) { rt.setSize(x, y); x = Math.max(1, x >> 1); y = Math.max(1, y >> 1); }
  }

  render(renderer, writeBuffer, readBuffer) {
    const ac = renderer.autoClear; renderer.autoClear = false;
    const d = this.down.uniforms, u = this.up.uniforms;
    d.uThreshold.value = this.threshold; d.uKnee.value = Math.max(0.05, this.threshold * 0.5);
    // downsample chain
    let src = readBuffer.texture, sw = this.size.x, sh = this.size.y;
    this.quad.material = this.down;
    for (let i = 0; i < this.levels; i++) {
      d.tSrc.value = src; d.uTexel.value.set(1 / sw, 1 / sh); d.uFirst.value = i === 0 ? 1 : 0;
      renderer.setRenderTarget(this.mips[i]); renderer.clear(); this.quad.render(renderer);
      src = this.mips[i].texture; sw = this.mips[i].width; sh = this.mips[i].height;
    }
    // upsample chain, accumulated additively into the next larger level
    this.quad.material = this.up;
    const r = 0.6 + this.radius * 1.4;
    for (let i = this.levels - 1; i > 0; i--) {
      const s = this.mips[i];
      u.tSrc.value = s.texture; u.uTexel.value.set(1 / s.width, 1 / s.height); u.uRadius.value = r;
      u.uWeight.value = 0.55 + 0.45 * this.radius;
      renderer.setRenderTarget(this.mips[i - 1]); this.quad.render(renderer);
    }
    // composite onto the frame
    const c = this.compose.uniforms;
    c.tDiffuse.value = readBuffer.texture; c.tBloom.value = this.mips[0].texture; c.uStrength.value = this.strength / this.levels * 2.0;
    this.quad.material = this.compose;
    renderer.setRenderTarget(this.renderToScreen ? null : writeBuffer);
    if (this.clear) renderer.clear();
    this.quad.render(renderer);
    renderer.autoClear = ac;
  }

  dispose() { this.mips.forEach((m) => m.dispose()); this.down.dispose(); this.up.dispose(); this.compose.dispose(); this.quad.dispose(); }
}
