// Material effects that plug onto any MeshStandardMaterial (including the
// game's patched ones: the previous onBeforeCompile is chained, never lost).
//   dissolve(material)        noise dissolve with a glowing edge (uDissolve 0..1)
//   transform(material)       environmental transformation: a wave front from an
//                             origin lifts, twists and recolours the world (uTransform 0..1)
//   fresnelMaterial()         additive rim glow for auras, portals, spirits
import { ShaderMaterial, Color, Vector3, AdditiveBlending, DoubleSide } from 'three';
import { NOISE } from '../../render/glsl.js';

function chain(material, key, fn) {
  const prev = material.onBeforeCompile, prevKey = material.customProgramCacheKey?.bind(material);
  material.onBeforeCompile = (shader, r) => { prev?.call(material, shader, r); fn(shader); };
  material.customProgramCacheKey = () => (prevKey ? prevKey() : '') + '|' + key;
  material.needsUpdate = true;
  return material;
}
const hasNoise = (src) => src.includes('fbm3o') || src.includes('float hash');

export function dissolve(material, { edge = 0x40e0ff, width = 0.08, scale = 4 } = {}) {
  const u = { uDissolve: { value: 0 }, uEdgeColor: { value: new Color(edge) }, uEdgeWidth: { value: width }, uDissolveScale: { value: scale } };
  material.userData.dissolve = u;
  return chain(material, 'dissolve', (s) => {
    Object.assign(s.uniforms, u);
    if (!s.vertexShader.includes('vDisPos')) {
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vDisPos;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvDisPos = position;');
    }
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      uniform float uDissolve, uEdgeWidth, uDissolveScale; uniform vec3 uEdgeColor; varying vec3 vDisPos;
      ${hasNoise(s.fragmentShader) ? '' : NOISE}`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
      // fbm3o (render/glsl.js) spans 0..0.875 and clusters around 0.44: spread it over 0..1
      float dn = clamp((fbm3o(vDisPos * uDissolveScale) - 0.12) / 0.64, 0.0, 1.0);
      float dcut = uDissolve * 1.08 - 0.04;
      if (dn < dcut) discard;
      totalEmissiveRadiance += uEdgeColor * 4.0 * (1.0 - smoothstep(0.0, uEdgeWidth, dn - dcut)) * step(0.001, uDissolve);`);
  });
}

export function transform(material, { origin = new Vector3(), radius = 60, lift = 2.5, tint = 0x9a6ad0 } = {}) {
  const u = { uTransform: { value: 0 }, uTOrigin: { value: origin.clone() }, uTRadius: { value: radius }, uTLift: { value: lift }, uTTint: { value: new Color(tint) } };
  material.userData.transform = u;
  return chain(material, 'transform', (s) => {
    Object.assign(s.uniforms, u);
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>
      uniform float uTransform, uTRadius, uTLift; uniform vec3 uTOrigin; varying float vTK;`)
      .replace('#include <project_vertex>', `
      vec4 tw = modelMatrix * vec4(transformed, 1.0);
      #ifdef USE_INSTANCING
        tw = modelMatrix * instanceMatrix * vec4(transformed, 1.0);
      #endif
      float front = uTransform * uTRadius * 1.3;
      float tk = smoothstep(front, front - uTRadius * 0.3, distance(tw.xz, uTOrigin.xz));
      vTK = tk;
      float a = tk * 0.6 * sin(tw.x * 0.21 + tw.z * 0.17);
      transformed.y += tk * uTLift * (0.5 + 0.5 * sin(tw.x * 0.37 + tw.z * 0.23));
      transformed.xz = mat2(cos(a), -sin(a), sin(a), cos(a)) * transformed.xz;
      #include <project_vertex>`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec3 uTTint; varying float vTK;')
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
      diffuseColor.rgb = mix(diffuseColor.rgb, uTTint, vTK * 0.6);
      totalEmissiveRadiance += uTTint * vTK * 0.35;`);
  });
}

export function fresnelMaterial({ color = 0x40e0ff, power = 2.5, intensity = 1.5 } = {}) {
  return new ShaderMaterial({
    uniforms: { uColor: { value: new Color(color) }, uPower: { value: power }, uIntensity: { value: intensity }, uTime: { value: 0 } },
    transparent: true, depthWrite: false, blending: AdditiveBlending, side: DoubleSide,
    vertexShader: 'varying vec3 vN; varying vec3 vV; void main(){ vec4 mv = modelViewMatrix * vec4(position,1.0); vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }',
    fragmentShader: 'uniform vec3 uColor; uniform float uPower, uIntensity, uTime; varying vec3 vN; varying vec3 vV; void main(){ float f = pow(1.0 - abs(dot(normalize(vN), normalize(vV))), uPower); gl_FragColor = vec4(uColor * f * uIntensity * (0.85 + 0.15 * sin(uTime * 2.0)), f); }',
  });
}
