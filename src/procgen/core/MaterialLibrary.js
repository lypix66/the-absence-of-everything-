// Reusable, shared materials for every generator. One material per surface
// family; per-object variation comes from vertex colours or instance colours,
// so a whole street renders in a handful of draw calls. Materials are patched
// with the game's shader bus (fog, breathing, time) via patchStandard.
import {
  MeshStandardMaterial, TextureLoader, RepeatWrapping, SRGBColorSpace, Color, ShaderMaterial, DoubleSide, AdditiveBlending, BackSide,
} from 'three';
import { G, FOG_PARS, NOISE, patchStandard } from '../../render/glsl.js';

import plasterD from '../../assets/textures/plastered_stone_wall_diff.jpg';
import plasterN from '../../assets/textures/plastered_stone_wall_nor.jpg';
import plasterA from '../../assets/textures/plastered_stone_wall_arm.jpg';
import stoneD from '../../assets/textures/large_sandstone_blocks_diff.jpg';
import stoneN from '../../assets/textures/large_sandstone_blocks_nor.jpg';
import stoneA from '../../assets/textures/large_sandstone_blocks_arm.jpg';
import cobbleD from '../../assets/textures/mossy_cobblestone_diff.jpg';
import cobbleN from '../../assets/textures/mossy_cobblestone_nor.jpg';
import cobbleA from '../../assets/textures/mossy_cobblestone_arm.jpg';
import marbleD from '../../assets/textures/marble_tiles_diff.jpg';
import marbleN from '../../assets/textures/marble_tiles_nor.jpg';
import marbleA from '../../assets/textures/marble_tiles_arm.jpg';
import roofD from '../../assets/textures/clay_roof_tiles_02_diff.jpg';
import roofN from '../../assets/textures/clay_roof_tiles_02_nor.jpg';
import roofA from '../../assets/textures/clay_roof_tiles_02_arm.jpg';
import woodD from '../../assets/textures/wood_planks_diff.jpg';
import woodN from '../../assets/textures/wood_planks_nor.jpg';
import woodA from '../../assets/textures/wood_planks_arm.jpg';
import rockD from '../../assets/textures/mossy_rock_diff.jpg';
import rockN from '../../assets/textures/mossy_rock_nor.jpg';
import rockA from '../../assets/textures/mossy_rock_arm.jpg';

// Art bible palette (AI_KNOWLEDGE/ART-BIBLE.md)
export const PALETTE = {
  night: 0x120a24, deep: 0x1a1440, violet: 0x5b3a8c, violetDark: 0x3a2266, magenta: 0xd43a8a, pink: 0xff7ac0,
  cyan: 0x40e0ff, turquoise: 0x2ec8b4, gold: 0xffb347, ember: 0xff9a3c, pearl: 0xf4f0ff,
  // surface tints (multiplied over textures): plaster colours of the city
  plasterRose: 0xe8b4c4, plasterLilac: 0xc4b0e8, plasterOchre: 0xe8c89a, plasterCream: 0xf2e6d8, plasterTeal: 0x9cd6d0,
  stoneWarm: 0xd8c0a8, stoneCool: 0xb0a8c8, roofTerracotta: 0xd88a6a, roofViolet: 0x8a6ab0, roofTeal: 0x5aa8a0,
  woodDark: 0x6a4a3a, bronze: 0x8a6a3e,
};

const TEX = {
  plaster: [plasterD, plasterN, plasterA, 3], stone: [stoneD, stoneN, stoneA, 2.4], cobble: [cobbleD, cobbleN, cobbleA, 2.2],
  marble: [marbleD, marbleN, marbleA, 3.5], roof: [roofD, roofN, roofA, 2.2], wood: [woodD, woodN, woodA, 2.0], rock: [rockD, rockN, rockA, 6],
};

export class MaterialLibrary {
  constructor({ quality = 'medium' } = {}) {
    this.quality = quality;
    this.loader = new TextureLoader();
    this.mats = new Map();
    this.textures = [];
    this.uWind = { value: 1 };
    // moonlight on the paving: a share of the stones' own colour stays visible when the scene is dark
    // (0 by default: only the lab's night preset raises it; AD v4: the path must read between the lanterns)
    this.uPave = { value: 0 };
  }
  tex(url, srgb) {
    const t = this.loader.load(url);
    t.wrapS = t.wrapT = RepeatWrapping; t.anisotropy = this.quality === 'low' ? 1 : 4;
    if (srgb) t.colorSpace = SRGBColorSpace;
    t.userData.shared = true; this.textures.push(t);
    return t;
  }
  // metres per texture repeat for projected UVs (GeometryBatch)
  uvScale(key) { return TEX[key]?.[3] ?? ({ strata: 4, ground: 3 })[key] ?? 2; }
  get(key) {
    if (this.mats.has(key)) return this.mats.get(key);
    const m = this.create(key);
    m.userData.shared = true; m.name = 'pg-' + key;
    this.mats.set(key, m);
    return m;
  }
  create(key) {
    const lowNormals = this.quality === 'low';
    if (TEX[key]) {
      const [d, n, a] = TEX[key];
      const arm = this.tex(a, false);
      const m = new MeshStandardMaterial({ map: this.tex(d, true), roughnessMap: arm, metalnessMap: arm, aoMap: arm, aoMapIntensity: 0.8, vertexColors: true, roughness: 1, metalness: key === 'wood' ? 0 : 0.02 });
      if (!lowNormals) m.normalMap = this.tex(n, false);
      if (key === 'cobble') return patchStandard(m, { key: 'pg-cobble', uniforms: { uPave: this.uPave }, fragHead: 'uniform float uPave;', emissive: 'diffuseColor.rgb * vec3(0.78, 0.84, 1.1) * uPave' });
      return patchStandard(m, { key: 'pg-' + key });
    }
    switch (key) {
      case 'plain': // untextured surfaces tinted by vertex colour (fabric, painted wood, flowers)
        return patchStandard(new MeshStandardMaterial({ vertexColors: true, roughness: 0.85 }), { key: 'pg-plain' });
      case 'metal':
        return patchStandard(new MeshStandardMaterial({ vertexColors: true, color: 0xffffff, metalness: 0.75, roughness: 0.38 }), { key: 'pg-metal' });
      case 'glass': // dark, slightly reflective unlit window
        return patchStandard(new MeshStandardMaterial({ color: 0x1a1440, metalness: 0.2, roughness: 0.12, vertexColors: true }), { key: 'pg-glass' });
      case 'glow': { // emissive from vertex/instance colour (values > 1 feed the bloom), breathing
        const m = new MeshStandardMaterial({ color: 0x000000, vertexColors: true, roughness: 1 });
        return patchStandard(m, { key: 'pg-glow', emissive: 'vColor * (1.0 + 0.12 * uBreath)' });
      }
      case 'foliage': case 'grass': { // vertex-coloured, swaying with the wind (instanced or merged)
        const m = new MeshStandardMaterial({ vertexColors: true, roughness: 0.9, side: key === 'grass' ? DoubleSide : 0 });
        return patchStandard(m, {
          key: 'pg-' + key, uniforms: { uWind: this.uWind },
          vertexHead: 'uniform float uWind;',
          vertexBody: `
            #ifdef USE_INSTANCING
              vec3 ip = instanceMatrix[3].xyz;
            #else
              vec3 ip = vec3(modelMatrix[3].x, 0.0, modelMatrix[3].z) + position * 0.15;
            #endif
            float hw = clamp(position.y * ${key === 'grass' ? '1.6' : '0.12'}, 0.0, 1.0);
            float ph = uTime * ${key === 'grass' ? '2.1' : '0.9'} + ip.x * 0.37 + ip.z * 0.23;
            transformed.x += sin(ph) * ${key === 'grass' ? '0.12' : '0.08'} * uWind * hw;
            transformed.z += cos(ph * 0.8) * ${key === 'grass' ? '0.08' : '0.05'} * uWind * hw;`,
        });
      }
      case 'strata': { // phase 06 cliffs / island undersides: band colours from vertices, rock normal detail,
        // fine grain and fissures from world noise (never stretched), moss on upward ledges
        const m = new MeshStandardMaterial({ vertexColors: true, roughness: 0.93 });
        if (!lowNormals) { m.normalMap = this.tex(TEX.rock[1], false); m.normalScale.set(0.8, 0.8); }
        return patchStandard(m, { key: 'pg-strata', onShader: (s) => { s.fragmentShader = s.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
          float gr = vnoise(vObjPos * 3.1) * 0.6 + vnoise(vObjPos * 11.0) * 0.4;
          float fis = smoothstep(0.47, 0.5, vnoise(vec3(vObjPos.x * 0.9, vObjPos.y * 0.25, vObjPos.z * 0.9))) * (1.0 - smoothstep(0.5, 0.53, vnoise(vec3(vObjPos.x * 0.9, vObjPos.y * 0.25, vObjPos.z * 0.9))));
          diffuseColor.rgb *= (0.78 + 0.34 * gr) * (1.0 - 0.45 * fis);
          float moss = smoothstep(0.62, 0.92, vWNormal.y) * smoothstep(0.3, 0.65, vnoise(vObjPos * 1.7));
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.2, 0.44, 0.34), moss * 0.8);`); } });
      }
      case 'ground': { // phase 06 terrain: vertex colours (grass / soil / rock by slope) + mottling at 3 scales
        const m = new MeshStandardMaterial({ vertexColors: true, roughness: 0.96 });
        return patchStandard(m, { key: 'pg-ground', onShader: (s) => { s.fragmentShader = s.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
          float a = vnoise(vObjPos * 0.35), b = vnoise(vObjPos * 2.3), c = vnoise(vObjPos * 9.0);
          diffuseColor.rgb *= 0.74 + 0.22 * a + 0.2 * b + 0.12 * c;
          diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(1.15, 0.95, 1.2), smoothstep(0.62, 0.8, a) * 0.5);`); } });
      }
      case 'cascade': { // phase 06 falling water: streaks along the flow, thin translucent edges, white crests
        const m = waterMaterial(true);
        m.fragmentShader = m.fragmentShader.replace(/gl_FragColor = vec4\(applyFog\(col, vFogWorld\),[^;]*;/, `
          float st = vnoise(vec3(vUv.x * 9.0, vUv.y * 0.12 - t * 0.35, 3.0)), st2 = vnoise(vec3(vUv.x * 23.0, vUv.y * 0.3 - t * 0.6, 7.0));
          float fade = smoothstep(0.0, 0.18, vUv.x) * smoothstep(1.0, 0.82, vUv.x);
          col = mix(uShallow * 0.8, uFoam * 1.05, smoothstep(0.45, 0.85, st * 0.7 + st2 * 0.5));
          gl_FragColor = vec4(applyFog(col, vFogWorld), (0.25 + 0.6 * smoothstep(0.3, 0.8, st)) * fade);`);
        return m;
      }
      case 'water6': { // phase 06 still / running water: dark depth, sky reflection by fresnel (fog colours),
        // fine moving ripples that catch the sun, foam only along the banks
        const m = waterMaterial(false);
        m.fragmentShader = m.fragmentShader.replace(/float foam = [^;]*;[\s\S]*gl_FragColor = vec4\(applyFog\(col, vFogWorld\), 0.88\);/, `
          float rip = vnoise(vec3(vFogWorld.x * 1.7, vFogWorld.z * 1.7 - t * 0.8, uTime * 0.3)) * 0.6 + vnoise(vec3(vFogWorld.xz * 5.0, uTime * 0.6)) * 0.4;
          vec3 V = normalize(cameraPosition - vFogWorld);
          vec3 N = normalize(vec3((rip - 0.5) * 0.35, 1.0, (vnoise(vec3(vFogWorld.zx * 2.3, uTime * 0.4)) - 0.5) * 0.35));
          // reflection capped and darkened: water must stay DARKER than the path it runs beside
          // (art-director review C.4: a pale river reads as the main path on a phone)
          float fr = 0.04 + 0.32 * pow(1.0 - max(dot(V, N), 0.0), 5.0);
          vec3 sky = mix(uFogColor, uFogSun * 0.7, 0.25 + 0.35 * max(dot(reflect(-V, N), normalize(uSunDir)), 0.0)) * 0.6;
          vec3 body = mix(uDeep, uShallow, 0.15 + 0.25 * n);
          col = mix(body, sky, fr);
          // glints: sparse, tinted by the sun colour of the preset (not white sheets across the surface)
          col += uFogSun * smoothstep(0.55, 0.9, rip) * pow(max(dot(reflect(-V, N), normalize(uSunDir)), 0.0), 160.0) * 0.35;
          // banks: a slightly lighter shallow band, never a white line (AD review: read as road markings at night)
          col = mix(col, uShallow * 0.9, smoothstep(0.42, 0.5, abs(vUv.x - 0.5)) * 0.5);
          gl_FragColor = vec4(applyFog(col, vFogWorld), 0.9);`);
        return m;
      }
      case 'lightpool': { // phase 06: the warm pool a lantern throws on the ground (additive radial disc,
        // instanced). uLamps follows the lighting preset (strong at night, faint at dawn): no real light needed
        const m = new ShaderMaterial({
          uniforms: { ...G, uLamps: { value: 1 }, uTint: { value: new Color(0.94, 0.55, 0.34) } }, transparent: true, depthWrite: false, blending: AdditiveBlending,
          vertexShader: `varying vec2 vUv; varying vec3 vFogWorld; void main() { vUv = uv; vec4 lp = vec4(position, 1.0);
            #ifdef USE_INSTANCING
              lp = instanceMatrix * lp;
            #endif
            vec4 w = modelMatrix * lp; vFogWorld = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
          fragmentShader: `uniform float uLamps; uniform vec3 uTint; varying vec2 vUv; varying vec3 vFogWorld; ${FOG_PARS}
            void main() { float r = length(vUv - 0.5) * 2.0; // AD v3: the halos were too wide and greyed a third of the frame; a tight warm pool, mostly at night
              float a = pow(max(0.0, 1.0 - r), 2.4) * 0.5 * max(0.0, uLamps - 0.35);
              gl_FragColor = vec4(applyFog(uTint, vFogWorld) * a, a); }` });
        return m;
      }
      case 'mist': { // soft additive puffs (waterfall spray): radial fade, slow drift, fog-aware
        const m = new ShaderMaterial({
          uniforms: { ...G }, transparent: true, depthWrite: false, blending: AdditiveBlending, side: DoubleSide,
          vertexShader: `varying vec2 vUv; varying vec3 vFogWorld; uniform float uTime; void main() { vUv = uv; vec3 p = position; p.y += sin(uTime * 0.7 + position.x * 0.5) * 0.15; vec4 w = modelMatrix * vec4(p, 1.0); vFogWorld = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
          fragmentShader: `uniform float uTime; varying vec2 vUv; varying vec3 vFogWorld; ${NOISE} ${FOG_PARS}
            void main() { float r = length(vUv - 0.5) * 2.0; float n = vnoise(vec3(vUv * 3.0, uTime * 0.3)); float a = pow(max(0.0, 1.0 - r), 2.0) * (0.5 + 0.5 * n) * 0.22;
              gl_FragColor = vec4(applyFog(vec3(0.85, 0.92, 1.0), vFogWorld) * a, a); }` });
        return m;
      }
      case 'bark': { // phase 06: vertex-coloured wood, vertical furrows and moss on the upward faces
        const m = new MeshStandardMaterial({ vertexColors: true, roughness: 0.95 });
        return patchStandard(m, {
          key: 'pg-bark',
          onShader: (s) => { s.fragmentShader = s.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
            float fur = vnoise(vec3(vObjPos.x * 9.0, vObjPos.y * 1.3, vObjPos.z * 9.0));
            float fine = vnoise(vObjPos * 22.0);
            diffuseColor.rgb *= 0.62 + 0.5 * fur + 0.18 * fine;
            float moss = smoothstep(0.55, 0.9, vWNormal.y) * smoothstep(0.35, 0.7, vnoise(vObjPos * 3.0));
            diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.18, 0.42, 0.34), moss * 0.7);`); },
        });
      }
      case 'leaf': { // phase 06: double-sided leaves, wind sway growing with height, per-leaf flutter, soft translucency
        const m = new MeshStandardMaterial({ vertexColors: true, roughness: 0.75, side: DoubleSide });
        return patchStandard(m, {
          key: 'pg-leaf', uniforms: { uWind: this.uWind },
          vertexHead: 'uniform float uWind;',
          vertexBody: `
            #ifdef USE_INSTANCING
              vec3 ip = instanceMatrix[3].xyz;
            #else
              vec3 ip = modelMatrix[3].xyz;
            #endif
            float hw = clamp((position.y - 1.2) * 0.12, 0.0, 1.0);
            float ph = uTime * 0.8 + ip.x * 0.31 + ip.z * 0.27;
            float fl = sin(uTime * 3.1 + dot(position, vec3(3.1, 1.7, 2.3))) * 0.025;
            transformed.x += (sin(ph) * 0.12 + fl) * uWind * hw;
            transformed.z += (cos(ph * 0.83) * 0.09 + fl) * uWind * hw;
            transformed.y += fl * 0.6 * hw;`,
          emissive: 'vColor * 0.07',
        });
      }
      case 'water': return waterMaterial();
      case 'waterfall': return waterMaterial(true);
      case 'cosmic': { // iridescent emissive structures: colour from vertex, shimmer along height
        const m = new MeshStandardMaterial({ color: 0x0a0618, vertexColors: true, metalness: 0.6, roughness: 0.3 });
        return patchStandard(m, { key: 'pg-cosmic', emissive: 'vColor * (0.9 + 0.5 * sin(uTime * 0.8 + vObjPos.y * 1.7 + vObjPos.x * 0.6)) * (1.0 + 0.2 * uBreath)' });
      }
      default: throw new Error(`MaterialLibrary: matériau inconnu « ${key} »`);
    }
  }
  dispose() { for (const m of this.mats.values()) m.dispose(); for (const t of this.textures) t.dispose(); this.mats.clear(); this.textures = []; }
}

// Flowing water: scrolling noise bands, fresnel tint, foam at edges (uv.x
// across the river, uv.y along the flow in metres). Includes the game's fog.
function waterMaterial(fall = false) {
  const m = new ShaderMaterial({
    uniforms: { ...G, uDeep: { value: new Color(0x1a2a6a) }, uShallow: { value: new Color(0x2ec8b4) }, uFoam: { value: new Color(0xf4f0ff) }, uSpeed: { value: fall ? 3.2 : 0.7 } },
    transparent: true, depthWrite: false, side: DoubleSide,
    vertexShader: /* glsl */`
      varying vec2 vUv; varying vec3 vFogWorld; varying vec3 vN;
      void main() { vUv = uv; vec4 lp = vec4(position, 1.0); vec3 ln = normal;
        #ifdef USE_INSTANCING
          lp = instanceMatrix * lp; ln = mat3(instanceMatrix) * ln;
        #endif
        vec4 w = modelMatrix * lp; vFogWorld = w.xyz; vN = normalize(mat3(modelMatrix) * ln);
        gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: /* glsl */`
      uniform float uTime; uniform float uSpeed; uniform vec3 uDeep, uShallow, uFoam;
      varying vec2 vUv; varying vec3 vFogWorld; varying vec3 vN;
      ${NOISE}
      ${FOG_PARS}
      void main() {
        float t = uTime * uSpeed;
        float n = (vnoise(vec3(vUv.x * 2.0, vUv.y * 0.6 - t, uTime * 0.15)) - 0.5) + (vnoise(vec3(vUv.x * 6.0, vUv.y * 1.8 - t * 1.6, 1.0)) - 0.5) * 0.5;
        float edge = smoothstep(0.42, 0.5, abs(vUv.x - 0.5));
        vec3 col = mix(uDeep, uShallow, 0.35 + 0.35 * n);
        float foam = smoothstep(0.55, 0.9, n + edge * 0.8) * ${fall ? '1.2' : '0.6'};
        col = mix(col, uFoam * 1.4, foam);
        vec3 V = normalize(cameraPosition - vFogWorld);
        float fr = pow(1.0 - abs(dot(V, normalize(vN))), 3.0);
        col += vec3(0.6, 0.4, 0.9) * fr * 0.6;
        gl_FragColor = vec4(applyFog(col, vFogWorld), ${fall ? '0.82 + 0.15 * foam' : '0.88'});
      }`,
  });
  m.userData.shared = true;
  return m;
}
