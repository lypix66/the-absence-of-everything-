// The mirror sea. Perfectly still until touched: every footstep writes rings
// of light into it, and luminous plankton gathers under the walker.
import { BufferGeometry, Float32BufferAttribute, Vector4, Color } from 'three';
import { Reflector } from 'three/examples/jsm/objects/Reflector.js';
import { G, NOISE, FOG_PARS } from '../../render/glsl.js';

const MAX_RIPPLES = 24;

export function createOcean(engine) {
  const ripples = [];
  for (let i = 0; i < MAX_RIPPLES; i++) ripples.push(new Vector4(0, 0, -1000, 0));
  const shader = {
    name: 'MirrorSea',
    uniforms: {
      color: { value: null }, tDiffuse: { value: null }, textureMatrix: { value: null },
      uRipples: { value: ripples },
      uDeep: { value: new Color(0x050414) },
      uGlowCol: { value: new Color(0x3ff2e0) },
      uGlowCol2: { value: new Color(0xb070ff) },
      uSurge: { value: 0 }, // transition: the sea lights up
      ...G,
    },
    vertexShader: /* glsl */ `
      uniform mat4 textureMatrix; varying vec4 vUvR; varying vec3 vWorld;
      void main(){ vUvR = textureMatrix * vec4(position, 1.0); vWorld = (modelMatrix * vec4(position,1.0)).xyz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: /* glsl */ `
      uniform sampler2D tDiffuse; uniform vec3 color; uniform vec4 uRipples[${MAX_RIPPLES}];
      uniform vec3 uDeep, uGlowCol, uGlowCol2, uPlayer; uniform float uTime, uStill, uBreath, uSurge, uIris, uWorldGlow;
      varying vec4 vUvR; varying vec3 vWorld;
      ${NOISE}
      ${FOG_PARS}
      // height field: almost flat swell + ripple rings. returns (h, crest glow)
      vec2 field(vec2 p){
        float h = 0.0;
        h += sin(dot(p, vec2(0.021, 0.013)) + uTime*0.25) * 0.03;
        h += sin(dot(p, vec2(-0.017, 0.031)) + uTime*0.31) * 0.025;
        h += (vnoise(vec3(p*0.05, uTime*0.04)) - 0.5) * 0.025;
        float glow = 0.0;
        for(int i=0;i<${MAX_RIPPLES};i++){
          vec4 r = uRipples[i];
          float age = uTime - r.z; if(age < 0.0 || age > 9.0) continue;
          float d = length(p - r.xy);
          float front = age * 2.6;
          float env = exp(-age*0.45) * r.w * smoothstep(front + 0.2, front - 0.6, d) * smoothstep(0.0, 1.2, front - d + 1.2);
          float w = sin((d - front) * 5.5) * env / (1.0 + d*0.3);
          h += w * 0.12;
          glow += max(w, 0.0) * exp(-abs(d-front)*1.5);
        }
        return vec2(h, glow);
      }
      void main(){
        vec2 p = vWorld.xz;
        float e = 0.08;
        vec2 f0 = field(p);
        float hx = field(p + vec2(e,0.0)).x, hz = field(p + vec2(0.0,e)).x;
        vec3 N = normalize(vec3(-(hx - f0.x)/e, 1.0, -(hz - f0.x)/e));
        vec3 V = normalize(cameraPosition - vWorld);
        float dist = length(cameraPosition - vWorld);
        // reflection (distortion fades with distance to keep the horizon a perfect mirror)
        vec2 uv = vUvR.xy / vUvR.w;
        uv += clamp(N.xz * 0.025, -0.012, 0.012) * (1.0 / (1.0 + dist*0.03));
        uv = clamp(uv, vec2(0.001), vec2(0.999));
        vec3 refl = texture2D(tDiffuse, uv).rgb;
        float fres = 0.42 + 0.58 * pow(1.0 - max(dot(N, V), 0.0), 4.0);
        vec3 col = mix(uDeep, refl, fres);
        // luminous plankton: speckles that wake around the player and along ripples
        float dp = length(p - uPlayer.xz);
        // sparse point-like plankton: one candidate per 0.4 m cell, twinkling
        vec2 cp = p * 2.5; vec2 ci = floor(cp); vec2 cf = fract(cp) - 0.5;
        vec3 hr = hash33(vec3(ci, 7.0));
        // Anti-aliased: a speck never shrinks below ~1 px (energy kept constant)
        // and fades out where a cell is smaller than a couple of pixels.
        // Sub-pixel HDR specks used to flicker into the bloom mips as squares.
        float fw = max(fwidth(cp.x), fwidth(cp.y));
        float rad = max(0.13, fw * 0.9);
        float sz = smoothstep(rad, 0.0, length(cf - (hr.xy - 0.5) * 0.7)) * (0.0169 / (rad * rad)) * smoothstep(0.45, 0.2, fw);
        float speck = sz * step(0.72, hr.z) * (0.5 + 0.5 * sin(uTime * (1.0 + hr.x * 3.0) + hr.y * 40.0)) * 6.0;
        float near = exp(-dp*dp / 90.0) * (0.25 + uStill * 1.4);
        float plankton = speck * (near + f0.y * 4.0) + f0.y * 0.35;
        vec3 pc = mix(uGlowCol, uGlowCol2, vnoise(vec3(p*0.05, uTime*0.03)));
        col += pc * plankton * (1.0 + uBreath * 0.2) * uWorldGlow;
        // the surge: the whole sea fills with light at the end
        col += mix(uGlowCol, vec3(1.0, 0.85, 0.7), 0.5) * uSurge * (0.4 + speck * 0.6) * (0.5 + 0.5*sin(dp*0.15 - uTime*2.0));
        col = applyFog(col, vWorld);
        gl_FragColor = vec4(col, 1.0);
      }`,
  };
  // A single 12 km quad made the projective reflection coordinates lose
  // precision near the camera (the bottom of the screen sampled outside the
  // reflection texture -> stretched streaks). The sea is now a radial mesh,
  // dense under the player and following them.
  const radialDisc = (rings = 72, segs = 96, r0 = 0.6, r1 = 7000) => {
    const pos = [0, 0, 0], idx = [];
    for (let i = 1; i <= rings; i++) {
      const r = r0 * Math.pow(r1 / r0, (i - 1) / (rings - 1));
      for (let j = 0; j < segs; j++) { const a = (j / segs) * Math.PI * 2; pos.push(Math.cos(a) * r, Math.sin(a) * r, 0); }
    }
    for (let j = 0; j < segs; j++) idx.push(0, 1 + j, 1 + ((j + 1) % segs));
    for (let i = 0; i < rings - 1; i++) for (let j = 0; j < segs; j++) {
      const a = 1 + i * segs + j, b = 1 + i * segs + ((j + 1) % segs), c = a + segs, d = b + segs;
      idx.push(a, c, b, b, c, d);
    }
    const g = new BufferGeometry();
    g.setAttribute('position', new Float32BufferAttribute(pos, 3));
    g.setIndex(idx);
    g.computeBoundingSphere();
    return g;
  };
  const q = engine.q;
  const w = Math.max(256, Math.floor(engine.width * engine.pr * q.reflection));
  const h = Math.max(256, Math.floor(engine.height * engine.pr * q.reflection));
  const sea = new Reflector(radialDisc(), { shader, textureWidth: w, textureHeight: h, clipBias: 0.002, multisample: 0 });
  // Reflector clones the uniforms: re-link the shared global bus and ripple buffer.
  for (const k of Object.keys(G)) sea.material.uniforms[k] = G[k];
  sea.material.uniforms.uRipples = { value: ripples };
  sea.rotation.x = -Math.PI / 2;
  sea.position.y = 0;
  sea.renderOrder = -1;
  sea.userData.resize = (W, H) => {
    const s = engine.q.reflection;
    sea.getRenderTarget().setSize(Math.max(256, Math.floor(W * s)), Math.max(256, Math.floor(H * s)));
  };
  let ri = 0;
  sea.userData.ripple = (x, z, strength = 1) => {
    ripples[ri].set(x, z, G.uTime.value, strength);
    ri = (ri + 1) % MAX_RIPPLES;
  };
  sea.userData.uniforms = sea.material.uniforms;
  // keep the dense centre under the camera (snapped so the mesh never swims)
  sea.userData.follow = (x, z) => { sea.position.x = Math.round(x / 4) * 4; sea.position.z = Math.round(z / 4) * 4; };
  return sea;
}
