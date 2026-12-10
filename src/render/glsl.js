// Shared GLSL snippets and the global uniform bus.
// Every custom material references the SAME uniform objects from `G`,
// so updating G.uTime.value once per frame animates the whole world.
import { Vector3, Color } from 'three';

export const G = {
  uTime: { value: 0 },
  uBreath: { value: 0 },        // -1..1 slow world breathing (≈ 11 s period)
  uStill: { value: 0 },         // 0..1 how long the player has been motionless
  uEyes: { value: 0 },          // 0..1 eyes closed
  uPlayer: { value: new Vector3() },
  uSunDir: { value: new Vector3(0.25, 0.18, -1).normalize() }, // direction of the Iris
  uFogColor: { value: new Color(0x2a1a3c) },
  uFogSun: { value: new Color(0xe9a37f) },
  uFogDensity: { value: 0.0009 },
  uCamFwd: { value: new Vector3(0, 0, -1) },
  uFlow: { value: 0 },          // sky flowing down the horizon (transition)
  uIris: { value: 0 },          // 0..1 how open the Iris is
  uWorldGlow: { value: 1 },     // global emissive multiplier
  uGaze: { value: 0 },          // 0..1 gaze synchronisation progress
  uReality: { value: 0 },       // 0..1 how unreal the city has become (act IV)
  uLayer: { value: 0 },         // 0..1 the hidden layer revealed by closing the eyes
};

export const NOISE = /* glsl */ `
float hash11(float p){ p = fract(p*.1031); p *= p + 33.33; p *= p + p; return fract(p); }
float hash12(vec2 p){ vec3 p3 = fract(vec3(p.xyx)*.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y)*p3.z); }
float hash13(vec3 p3){ p3 = fract(p3*.1031); p3 += dot(p3, p3.zyx + 31.32); return fract((p3.x + p3.y)*p3.z); }
vec3 hash33(vec3 p3){ p3 = fract(p3*vec3(.1031,.1030,.0973)); p3 += dot(p3, p3.yxz+33.33); return fract((p3.xxy + p3.yxx)*p3.zyx); }
float vnoise(vec3 x){
  vec3 i = floor(x); vec3 f = fract(x); f = f*f*(3.0-2.0*f);
  return mix(mix(mix(hash13(i+vec3(0,0,0)),hash13(i+vec3(1,0,0)),f.x),
                 mix(hash13(i+vec3(0,1,0)),hash13(i+vec3(1,1,0)),f.x),f.y),
             mix(mix(hash13(i+vec3(0,0,1)),hash13(i+vec3(1,0,1)),f.x),
                 mix(hash13(i+vec3(0,1,1)),hash13(i+vec3(1,1,1)),f.x),f.y),f.z);
}
float fbm(vec3 p){ float a=.5, s=0.; for(int i=0;i<5;i++){ s+=a*vnoise(p); p=p*2.03+vec3(1.7,9.2,3.1); a*=.5; } return s; }
float fbm3o(vec3 p){ float a=.5, s=0.; for(int i=0;i<3;i++){ s+=a*vnoise(p); p=p*2.03+vec3(1.7,9.2,3.1); a*=.5; } return s; }
vec3 hue2rgb(float h){ return clamp(abs(mod(h*6.0+vec3(0,4,2),6.0)-3.0)-1.0, 0.0, 1.0); }
// Thin-film style iridescence: view angle -> spectral tint
vec3 iridescence(float cosT, float shift){ return 0.5 + 0.5*cos(6.28318*(vec3(0.0,0.33,0.67) + cosT*1.7 + shift)); }
`;

// Directional + height-aware fog, shared between custom and patched standard materials.
export const FOG_PARS = /* glsl */ `
uniform vec3 uFogColor; uniform vec3 uFogSun; uniform float uFogDensity; uniform vec3 uSunDir;
vec3 applyFog(vec3 col, vec3 worldPos){
  vec3 d = worldPos - cameraPosition;
  float dist = length(d);
  vec3 v = d / max(dist, 1e-4);
  float f = 1.0 - exp(-pow(uFogDensity*dist, 2.0));
  f *= mix(1.0, 0.8, smoothstep(10.0, 400.0, worldPos.y));
  float sun = pow(max(dot(v, uSunDir), 0.0), 6.0);
  vec3 fc = mix(uFogColor, uFogSun, sun*0.85);
  return mix(col, fc, clamp(f, 0.0, 1.0));
}
`;

// Patch a MeshStandardMaterial so it uses our fog and exposes hooks.
// opts.vertexHead / vertexBody (after begin_vertex: modify `transformed`)
// opts.fragHead / emissive (string expression added to totalEmissiveRadiance)
export function patchStandard(material, opts = {}) {
  material.fog = false;
  material.onBeforeCompile = (shader) => {
    for (const k of Object.keys(G)) shader.uniforms[k] = G[k];
    if (opts.uniforms) Object.assign(shader.uniforms, opts.uniforms);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>
        uniform float uTime; uniform float uBreath; uniform float uStill; uniform vec3 uPlayer; uniform vec3 uCamFwd;
        varying vec3 vFogWorld; varying vec3 vObjPos; varying vec3 vWNormal;
        ${NOISE}
        ${opts.vertexHead || ''}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vObjPos = position;
        ${opts.vertexBody || ''}`)
      .replace('#include <project_vertex>', `#include <project_vertex>
        vec4 fw = vec4(transformed, 1.0);
        #ifdef USE_INSTANCING
          fw = instanceMatrix * fw;
        #endif
        vFogWorld = (modelMatrix * fw).xyz;
        vWNormal = normalize(mat3(modelMatrix) * objectNormal);`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
        uniform float uTime; uniform float uBreath; uniform float uStill; uniform vec3 uPlayer; uniform float uWorldGlow; uniform float uIris;
        varying vec3 vFogWorld; varying vec3 vObjPos; varying vec3 vWNormal;
        ${NOISE}
        ${FOG_PARS}
        ${opts.fragHead || ''}`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        ${opts.emissive ? `totalEmissiveRadiance += (${opts.emissive}) * uWorldGlow;` : ''}`)
      .replace('#include <fog_fragment>', `gl_FragColor.rgb = applyFog(gl_FragColor.rgb, vFogWorld);`);
    if (opts.onShader) opts.onShader(shader);
  };
  material.customProgramCacheKey = () => (opts.key || 'std') + (material.name || '');
  return material;
}

export const shared = (extra = {}) => ({ ...G, ...extra });
