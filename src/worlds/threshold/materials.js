// PBR materials of the City of the Threshold. Textures: Poly Haven, CC0
// (see src/assets/textures/LICENSES.md). They are bundled as data URLs so the
// game also works from file:// (Android WebView) without tainting WebGL.
//
// Geometry uses world-space UVs (see geo.js), so every surface gets a correct
// texel density without hand-made UV layouts. All materials go through
// patchStandard: shared fog, breathing, and a few living emissive details.
import { TextureLoader, RepeatWrapping, SRGBColorSpace, MeshStandardMaterial, Color, ShaderMaterial, AdditiveBlending, DoubleSide } from 'three';
import { patchStandard, NOISE, FOG_PARS, G } from '../../render/glsl.js';

import cobbleD from '../../assets/textures/mossy_cobblestone_diff.jpg';
import cobbleN from '../../assets/textures/mossy_cobblestone_nor.jpg';
import cobbleA from '../../assets/textures/mossy_cobblestone_arm.jpg';
import marbleD from '../../assets/textures/marble_tiles_diff.jpg';
import marbleN from '../../assets/textures/marble_tiles_nor.jpg';
import marbleA from '../../assets/textures/marble_tiles_arm.jpg';
import plasterD from '../../assets/textures/plastered_stone_wall_diff.jpg';
import plasterN from '../../assets/textures/plastered_stone_wall_nor.jpg';
import plasterA from '../../assets/textures/plastered_stone_wall_arm.jpg';
import sandD from '../../assets/textures/large_sandstone_blocks_diff.jpg';
import sandN from '../../assets/textures/large_sandstone_blocks_nor.jpg';
import sandA from '../../assets/textures/large_sandstone_blocks_arm.jpg';
import roofD from '../../assets/textures/clay_roof_tiles_02_diff.jpg';
import roofN from '../../assets/textures/clay_roof_tiles_02_nor.jpg';
import roofA from '../../assets/textures/clay_roof_tiles_02_arm.jpg';
import woodD from '../../assets/textures/wood_planks_diff.jpg';
import woodN from '../../assets/textures/wood_planks_nor.jpg';
import woodA from '../../assets/textures/wood_planks_arm.jpg';
import rockD from '../../assets/textures/mossy_rock_diff.jpg';
import rockN from '../../assets/textures/mossy_rock_nor.jpg';
import rockA from '../../assets/textures/mossy_rock_arm.jpg';

// Act IV: the city stops being sure of itself. Geometry is merged in world
// space, so object space = world space: tall things lean and breathe, edges
// drift, more with height (the ground the player walks on stays put).
export const REALITY_WARP = `
  if (uReality > 0.001) {
    float hgt = clamp((transformed.y - 10.5) / 12.0, 0.0, 1.0);
    vec3 wp = transformed;
    transformed.x += uReality * hgt * hgt * (sin(wp.z * 0.11 + uTime * 0.35) * 1.6 + sin(wp.y * 0.7 + uTime * 0.9) * 0.25);
    transformed.z += uReality * hgt * hgt * (cos(wp.x * 0.09 + uTime * 0.3) * 1.6);
    transformed.y += uReality * hgt * (sin(wp.x * 0.2 + wp.z * 0.15 + uTime * 0.5) * 0.9 + 0.6);
  }`;

const loader = new TextureLoader();
const cache = {};
function tex(url, srgb, anisotropy) {
  if (cache[url]) return cache[url];
  const t = loader.load(url);
  t.wrapS = t.wrapT = RepeatWrapping;
  t.anisotropy = anisotropy;
  if (srgb) t.colorSpace = SRGBColorSpace;
  return (cache[url] = t);
}

function pbr(name, d, n, a, { color = 0xffffff, normalScale = 1, emissive = null, key, rough = 1, vertexBody = '', fragHead = '', onShader } = {}, aniso = 4) {
  const arm = tex(a, false, aniso);
  const m = new MeshStandardMaterial({
    map: tex(d, true, aniso), normalMap: tex(n, false, aniso),
    roughnessMap: arm, metalnessMap: arm, aoMap: arm, aoMapIntensity: 0.9,
    color: new Color(color), roughness: rough, metalness: 1.0,
  });
  m.normalScale.set(normalScale, normalScale);
  m.name = name;
  return patchStandard(m, { key: 'city-' + name, emissive, vertexBody: REALITY_WARP + vertexBody, vertexHead: 'uniform float uReality;', fragHead, onShader });
}

export function cityMaterials(quality) {
  const aniso = quality.pixelRatio >= 1 ? 4 : 2;
  const M = {};
  // pale warm plaster, faintly iridescent where the light grazes it
  M.plaster = pbr('plaster', plasterD, plasterN, plasterA, { color: 0xf0e0d4, normalScale: 0.8 }, aniso);
  // honey sandstone for plinths, stairs, temple
  M.stone = pbr('stone', sandD, sandN, sandA, { color: 0xe8d2bc, normalScale: 0.9 }, aniso);
  M.cobble = pbr('cobble', cobbleD, cobbleN, cobbleA, {
    color: 0xd8c8c8, normalScale: 1.1,
    // the moss between the stones glows faintly, more around the player
    emissive: `vec3(0.1, 0.9, 0.8) * smoothstep(0.35, 0.6, texture2D(map, vMapUv).g - texture2D(map, vMapUv).r) * (0.05 + 0.25 * exp(-pow(length(vFogWorld.xz - uPlayer.xz), 2.0) / 30.0))`,
  }, aniso);
  M.marble = pbr('marble', marbleD, marbleN, marbleA, { color: 0xf4eef4, normalScale: 0.6 }, aniso);
  M.roof = pbr('roof', roofD, roofN, roofA, { color: 0xb87a8c, normalScale: 1.0 }, aniso); // tiles tinted rose-violet
  M.wood = pbr('wood', woodD, woodN, woodA, { color: 0x9a7466, normalScale: 0.9 }, aniso);
  M.rock = pbr('rock', rockD, rockN, rockA, {
    color: 0x8a7a96, normalScale: 1.2,
    emissive: `vec3(0.2, 1.0, 0.85) * smoothstep(0.62, 0.9, texture2D(map, vMapUv).g * 1.4 - texture2D(map, vMapUv).b) * (0.25 + 0.15 * uBreath)`,
  }, aniso);
  M.metal = patchStandard(new MeshStandardMaterial({ color: 0x3a2e2a, roughness: 0.45, metalness: 0.85 }), { key: 'city-metal' });
  M.gold = patchStandard(new MeshStandardMaterial({ color: 0xd8a860, roughness: 0.3, metalness: 1.0, emissive: new Color(0x3a2008) }), { key: 'city-gold' });
  M.cloth = clothMaterial();
  // crystals sold at the market, memory shards: iridescent, lit from inside
  M.crystal = patchStandard(new MeshStandardMaterial({ color: 0xc8b8ff, roughness: 0.15, metalness: 0.2, transparent: false }), {
    key: 'city-crystal',
    emissive: `iridescence(dot(vWNormal, normalize(cameraPosition - vFogWorld)), vFogWorld.y * 0.3 + uTime * 0.05) * (0.9 + 0.4 * sin(uTime * 1.7 + vFogWorld.x * 3.0))`,
  });
  M.glow = glowMaterial();
  return M;
}

// Market awnings and banners: dyed cloth with woven stripes and a glyph, swaying.
function clothMaterial() {
  const m = new MeshStandardMaterial({ color: 0xffffff, roughness: 0.85, metalness: 0, side: DoubleSide, vertexColors: true });
  return patchStandard(m, {
    key: 'city-cloth',
    vertexHead: 'attribute float aSway;',
    vertexBody: `transformed += vec3(sin(uTime * 1.3 + position.x * 0.9 + position.z * 0.7), 0.0, cos(uTime * 1.1 + position.x * 0.6)) * aSway * 0.08;`,
    emissive: `vColor.rgb * 0.06`,
  });
}

// Emissive panels: windows, lantern glass, runes. Instanced; per-instance colour
// and flicker. Windows get an arched top and a cross mullion drawn in shader.
function glowMaterial() {
  return new ShaderMaterial({
    uniforms: { ...G },
    vertexShader: /* glsl */`
      attribute vec4 aGlow; // rgb colour * intensity, w = kind (0 window, 1 plain, 2 rune)
      varying vec2 vUv; varying vec4 vGlow; varying vec3 vW;
      void main(){
        vUv = uv; vGlow = aGlow;
        vec4 w = modelMatrix * instanceMatrix * vec4(position, 1.0);
        vW = w.xyz;
        gl_Position = projectionMatrix * viewMatrix * w;
      }`,
    fragmentShader: /* glsl */`
      uniform float uTime; varying vec2 vUv; varying vec4 vGlow; varying vec3 vW;
      ${NOISE}
      ${FOG_PARS}
      void main(){
        vec2 p = vUv;
        float k = vGlow.w;
        vec3 c = vGlow.rgb;
        float a = 1.0;
        if (k < 0.5) {
          // arched window: rectangle + half disc, mullions, warm depth gradient
          vec2 q = vec2(p.x - 0.5, p.y);
          float arch = step(q.y, 0.72) + step(length(vec2(q.x, q.y - 0.72) * vec2(1.0, 1.75)), 0.5);
          if (arch < 0.5) discard;
          float mull = step(abs(q.x), 0.03) + step(abs(q.y - 0.45), 0.025);
          float flick = 0.88 + 0.12 * sin(uTime * (2.0 + hash12(vW.xz) * 3.0) + hash12(vW.zx) * 30.0);
          c *= (0.55 + 0.6 * smoothstep(0.0, 0.8, p.y)) * flick * (1.0 - 0.85 * clamp(mull, 0.0, 1.0));
        } else if (k > 1.5) {
          float r = length(p - 0.5);
          c *= smoothstep(0.5, 0.1, r) * (0.7 + 0.3 * sin(uTime * 1.5 + vW.y));
        }
        gl_FragColor = vec4(applyFog(c, vW), a);
      }`,
  });
}
