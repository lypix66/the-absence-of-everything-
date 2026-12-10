// Custom post-processing passes: screen-space god rays and the final "dream lens".
import { ShaderMaterial, WebGLRenderTarget, HalfFloatType, Vector2, Color, LinearFilter } from 'three';
import { Pass, FullScreenQuad } from 'three/examples/jsm/postprocessing/Pass.js';
import { NOISE } from './glsl.js';

const VS = /* glsl */ `varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`;

// Volumetric light scattering approximation (radial blur of the bright parts
// of the frame towards the light's screen position). Rendered at half res.
export class GodRaysPass extends Pass {
  constructor(w, h) {
    super();
    this.rt = new WebGLRenderTarget(Math.max(1, w >> 1), Math.max(1, h >> 1), { type: HalfFloatType, minFilter: LinearFilter, magFilter: LinearFilter });
    this.rayMat = new ShaderMaterial({
      uniforms: {
        tDiffuse: { value: null },
        uLight: { value: new Vector2(0.5, 0.5) },
        uThreshold: { value: 1.7 },
        uDensity: { value: 0.92 },
        uDecay: { value: 0.965 },
      },
      vertexShader: VS,
      fragmentShader: /* glsl */ `
        uniform sampler2D tDiffuse; uniform vec2 uLight; uniform float uThreshold, uDensity, uDecay; varying vec2 vUv;
        ${NOISE}
        void main(){
          const int N = 56;
          vec2 delta = (vUv - uLight) * (uDensity / float(N));
          vec2 uv = vUv;
          float illum = 1.0; vec3 acc = vec3(0.0);
          uv -= delta * hash12(gl_FragCoord.xy) * 0.5; // dither to hide banding
          for(int i=0;i<N;i++){
            uv -= delta;
            vec3 s = texture2D(tDiffuse, clamp(uv, 0.001, 0.999)).rgb;
            float l = dot(s, vec3(0.299,0.587,0.114));
            acc += s * smoothstep(uThreshold, uThreshold*2.5, l) * illum;
            illum *= uDecay;
          }
          gl_FragColor = vec4(acc / float(N), 1.0);
        }`,
      depthTest: false, depthWrite: false,
    });
    this.compMat = new ShaderMaterial({
      uniforms: {
        tDiffuse: { value: null }, tRays: { value: this.rt.texture },
        uIntensity: { value: 1.0 }, uTint: { value: new Color(1.0, 0.82, 0.7) },
      },
      vertexShader: VS,
      fragmentShader: /* glsl */ `
        uniform sampler2D tDiffuse, tRays; uniform float uIntensity; uniform vec3 uTint; varying vec2 vUv;
        void main(){ vec3 c = texture2D(tDiffuse, vUv).rgb; vec3 r = texture2D(tRays, vUv).rgb; gl_FragColor = vec4(c + r*uTint*uIntensity*2.2, 1.0); }`,
      depthTest: false, depthWrite: false,
    });
    this.rayQuad = new FullScreenQuad(this.rayMat);
    this.compQuad = new FullScreenQuad(this.compMat);
    this.intensity = 1;
  }
  setSize(w, h) { this.rt.setSize(Math.max(1, w >> 1), Math.max(1, h >> 1)); }
  render(renderer, writeBuffer, readBuffer) {
    this.rayMat.uniforms.tDiffuse.value = readBuffer.texture;
    renderer.setRenderTarget(this.rt);
    this.rayQuad.render(renderer);
    this.compMat.uniforms.tDiffuse.value = readBuffer.texture;
    this.compMat.uniforms.uIntensity.value = this.intensity;
    renderer.setRenderTarget(this.renderToScreen ? null : writeBuffer);
    this.compQuad.render(renderer);
  }
  dispose() { this.rt.dispose(); this.rayMat.dispose(); this.compMat.dispose(); }
}

// Final lens: breathing warp, chromatic aberration, closed-eye vision with
// phosphenes, eyelids, ACES tone mapping, grading, vignette, grain, fades.
export const FinalShader = {
  uniforms: {
    tDiffuse: { value: null },
    uTime: { value: 0 },
    uRes: { value: new Vector2(1, 1) },
    uExposure: { value: 1.0 },
    uSat: { value: 1.08 },
    uLift: { value: new Color(0.012, 0.004, 0.03) },
    uGain: { value: new Color(1.0, 0.98, 1.02) },
    uVignette: { value: 0.55 },
    uChroma: { value: 1.0 },
    uGrain: { value: 0.028 },
    uWarp: { value: 0.0 },
    uEyes: { value: 0.0 },       // eyes closed (inner sight)
    uLids: { value: 1.0 },       // eyelid openness (1 open, 0 shut)
    uFade: { value: 0.0 },
    uFadeColor: { value: new Color(0, 0, 0) },
    uStill: { value: 0.0 },
  },
  vertexShader: VS,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse; uniform float uTime, uExposure, uSat, uVignette, uChroma, uGrain, uWarp, uEyes, uLids, uFade, uStill;
    uniform vec2 uRes; uniform vec3 uLift, uGain, uFadeColor; varying vec2 vUv;
    ${NOISE}
    vec3 aces(vec3 x){ const float a=2.51,b=0.03,c=2.43,d=0.59,e=0.14; return clamp((x*(a*x+b))/(x*(c*x+d)+e),0.0,1.0); }
    vec3 toSRGB(vec3 c){ return mix(c*12.92, 1.055*pow(c, vec3(1.0/2.4)) - 0.055, step(0.0031308, c)); }
    void main(){
      vec2 uv = vUv;
      vec2 c = uv - 0.5; c.x *= uRes.x/uRes.y;
      float r = length(c);
      // the world "breathes": a slow radial undulation, stronger in transitions
      uv += (uv-0.5) * uWarp * 0.012 * sin(uTime*0.8 - r*7.0);
      uv += vec2(sin(uv.y*9.0+uTime*0.6), cos(uv.x*7.0-uTime*0.5)) * uWarp * 0.0025;
      vec2 off = (uv-0.5) * uChroma * (0.0015 + r*r*0.006);
      vec3 col;
      col.r = texture2D(tDiffuse, uv + off).r;
      col.g = texture2D(tDiffuse, uv).g;
      col.b = texture2D(tDiffuse, uv - off).b;

      // --- inner sight (eyes closed) ---
      float lum = dot(col, vec3(0.3,0.59,0.11));
      vec3 inner = col * 0.03 + col * smoothstep(2.6, 6.5, lum) * 0.55;
      // phosphenes: slow luminous swirls behind the eyelids
      float t = uTime*0.05;
      float ph = fbm(vec3(c*2.2 + vec2(sin(t*3.0), cos(t*2.0)), t));
      float ph2 = fbm(vec3(c*4.0 - ph, t*1.7 + 4.0));
      vec3 phos = hue2rgb(fract(ph*1.3 + t)) * pow(ph2, 3.0) * 0.16;
      inner += phos * smoothstep(0.85, 0.1, r);
      col = mix(col, inner, uEyes);

      col *= uExposure;
      col = aces(col);
      // grading
      float l2 = dot(col, vec3(0.2126,0.7152,0.0722));
      col = mix(vec3(l2), col, uSat + uStill*0.12);
      col = col * uGain + uLift * (1.0 - col);

      // vignette (tightens slightly with stillness: focus)
      float vig = smoothstep(0.95, 0.25, r * (1.0 + uStill*0.15));
      col *= mix(1.0, vig, uVignette);

      // eyelids: curved upper/lower lid with soft, warm (blood-lit) edge
      float lidShape = abs(vUv.y - 0.5) * 2.0 / max(1.0 - 0.45*pow((vUv.x-0.5)*2.0, 2.0), 0.001);
      float L = mix(-0.15, 1.95, uLids);
      float open = smoothstep(L + 0.04, L - 0.12, lidShape);
      vec3 lidCol = vec3(0.05, 0.008, 0.01) * (1.0 - r);
      col = mix(lidCol, col, open);

      col = mix(col, uFadeColor, uFade);
      col = toSRGB(clamp(col, 0.0, 1.0));
      // grain
      float g = hash12(gl_FragCoord.xy + fract(uTime*7.13)*317.0) - 0.5;
      col += g * uGrain * (1.0 - 0.6*l2);
      gl_FragColor = vec4(col, 1.0);
    }`,
};

// Soft-clamps extreme HDR peaks before bloom: the bloom kernel is truncated,
// and tiny super-bright sources otherwise bloom into visible squares.
export const SoftClampShader = {
  uniforms: { tDiffuse: { value: null }, uKnee: { value: 2.0 } },
  vertexShader: VS,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse; uniform float uKnee; varying vec2 vUv;
    void main(){
      vec3 c = texture2D(tDiffuse, vUv).rgb;
      float l = max(c.r, max(c.g, c.b));
      if (l > uKnee) c *= (uKnee + log(1.0 + l - uKnee)) / l;
      gl_FragColor = vec4(c, 1.0);
    }`,
};
