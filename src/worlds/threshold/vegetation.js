// Vegetation of the City of the Threshold (phase 07, D-004 step 1): the grown trees and the
// flora of the lab's zone B (src/procgen/evolution), brought into Chapter I without the lab's
// whole WorldBuilder. Only what the two generators need is set up here:
//   - a MaterialLibrary (materials patched by patchStandard: same fog, breath and time uniforms
//     as the rest of the chapter), one per quality, kept for the session so that reloading the
//     chapter never creates new materials or shader programs;
//   - a per-build geometry cache (one variant per family / lod, instanced);
//   - two GeometryBatch per stand: the trees stay instanced (leaf sway phase = tree position),
//     the ground flora is baked into one mesh per material (2–3 draw calls per stand).
// A stand is generated around y = 0 and its group is lifted to the stand's height: the wind
// shaders read the height above the ground from the local position (grass roots stay put).
// Deterministic: tree placement hashes its position, the meadow uses the stand's seed.
import { Group, Color } from 'three';
import { CircleGeometry, InstancedMesh, Matrix4 } from 'three';
import { BufferGeometry, Float32BufferAttribute, Points, ShaderMaterial, Vector3, AdditiveBlending, NormalBlending } from 'three';
import { G, FOG_PARS } from '../../render/glsl.js';
import { MaterialLibrary } from '../../procgen/core/MaterialLibrary.js';
import { GeometryBatch } from '../../procgen/core/GeometryBatch.js';
import { TreeGenerator, TREE_FAMILIES } from '../../procgen/evolution/TreeGenerator.js';
import { FloraGenerator } from '../../procgen/evolution/FloraGenerator.js';
import { Rng } from '../../procgen/core/rng.js';
import { mat } from '../../procgen/core/geometry.js';

// Chapter I variants of two phase-06 families (AD review of step 1, corrections 3 to 5), registered as
// NEW keys of TREE_FAMILIES: the lab's families are untouched. Same growth rules, palette of the plates:
//   'seuil-great'  the plaza's great tree of plate 01: rose-magenta crown (#d43a8a, glints #ff7ac0),
//                  violet-brown trunk that reads against the sky;
//   'seuil-biolum' a lighter biolum (#5b3a8c masses) whose leaf tips are cyan (#40e0ff): no dark silhouette.
TREE_FAMILIES['seuil-great'] ||= { ...TREE_FAMILIES.monumental, bark: 0x3a2434,
  leaf: { ...TREE_FAMILIES.monumental.leaf, colors: [0xd43a8a, 0xc22e7c, 0xe8559e, 0xff7ac0] } };
TREE_FAMILIES['seuil-biolum'] ||= { ...TREE_FAMILIES.biolum, bark: 0x3a3050,
  leaf: { ...TREE_FAMILIES.biolum.leaf, colors: [0x5b3a8c, 0x6e4aa6, 0x7a58b8, 0x40e0ff] } };

// same orientation as TreeGenerator.place when no ry is given (FNV hash of the position)
const hashStr = (s) => { let h = 2166136261; for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return h >>> 0; };
const placeRy = (x, z) => new Rng(hashStr(`${x.toFixed(2)},${z.toFixed(2)}`)).range(0, 6.28);

const LIBS = {};
export const library = (quality) => (LIBS[quality] ||= new MaterialLibrary({ quality }));

// stands: [{ id, y, trees: [{ family, x, z, scale, variant, r, lod, lodLow, ry, tint, sink, bark }], meadow: { x, z, r, mix, density, seed, accept, flowers, palettes } }]
// returns { group, colliders: [{ x, z, r }] (one per trunk, never thinner than the old grove's), stats }
export function buildVegetation(stands, { quality = 'medium' } = {}) {
  const lib = library(quality), cache = new Map(), low = quality === 'low';
  const host = { lib, shared: (key, make) => { if (!cache.has(key)) cache.set(key, make()); return cache.get(key); } };
  const trees = new TreeGenerator(host), flora = new FloraGenerator(host);
  const group = new Group(); group.name = 'vegetation';
  const colliders = [], stats = { trees: 0, plants: 0, tris: 0 }, lives = [];
  for (const s of stands) {
    const g = new Group(); g.name = 'veg:' + s.id; g.position.y = s.y;
    const tb = new GeometryBatch(lib, null), life = { pos: [], seed: [] }, spores = { pos: [], seed: [] };
    for (const t of s.trees) {
      const lod = (low && t.lodLow) || t.lod || 'hi';
      const ry = t.ry ?? placeRy(t.x, t.z), y = -(t.sink ?? 0.1);
      const v = trees.place(tb, { family: t.family, x: t.x, z: t.z, y, ry, scale: t.scale, variant: t.variant ?? 0, lod, tint: t.tint ?? 1 });
      if (t.life) lifeOf(life, spores, v, mat(t.x, y, t.z, ry, 0, 0, t.scale, t.scale, t.scale), t.life, quality, hashStr(`${s.id}:${t.family}:${t.x}`));
      colliders.push({ x: t.x, z: t.z, r: Math.max(t.r ?? 0, v.trunkR * t.scale * 1.15) });
      stats.trees++; stats.tris += v.tris;
    }
    if (s.trees.length) {
      const built = tb.build(s.id + ':trees');
      // night palette of Chapter I: bark darker than in the lab (lit by warm lamps, it read as pale wood)
      for (const t of s.trees) if (t.bark && t.bark !== 1) built.traverse((o) => {
        if (!o.isInstancedMesh || !o.name.includes(`t6-${t.family}-`) || !o.name.endsWith('-w')) return;
        const c = new Color(t.bark, t.bark, t.bark); for (let i = 0; i < o.count; i++) o.setColorAt(i, c);
        o.instanceColor.needsUpdate = true;
      });
      g.add(built);
    }
    for (const [data, sp] of [[life, false], [spores, true]]) if (data.pos.length) {
      const p = lifePoints(data, sp); p.name = (sp ? 'veg-spores:' : 'veg-beads:') + s.id; g.add(p); lives.push(p.userData);
      stats[sp ? 'spores' : 'beads'] = (stats[sp ? 'spores' : 'beads'] || 0) + data.pos.length / 3;
    }
    if (s.meadow) {
      const m = s.meadow, fb = new GeometryBatch(lib, null);
      const placed = flora.meadow(fb, { variants: 2, ...m, heightAt: () => 0, density: (m.density ?? 0.3) * (low ? 0.6 : 1) });
      if (placed.total) {
        const mesh = fb.build(s.id + ':flora', { bake: Infinity });
        mesh.traverse((o) => { o.layers.set(1); if (o.geometry) stats.tris += (o.geometry.index ? o.geometry.index.count : o.geometry.attributes.position.count) / 3 | 0; });
        g.add(mesh);
      }
      stats.plants += placed.total;
    }
    group.add(g);
  }
  return { group, colliders, stats, prTargets: lives };
}

// ---------------------------------------------------------------- living light (AD corrections 1 and 2)
// The old groves' spores and luminous bead strands (awakening/Trees.js), rebuilt for the grown trees:
// that system lives inside createGrove and is not exported, so its shader is re-expressed here
// (same breathing, drift, fog fade and point size law). Anchors are taken on the tree's own leaves,
// so the strands hang from the foliage and the spores float in the crown.
//   life: { beads: strands, spores: count, len: [min, max], colors: [hex...] }
const PART = { bead: 0, tip: 1, spore: 2 };
function lifeOf(out, sporesOut, v, m, L, quality, seed) {
  if (!v.leaves) return;
  const rng = new Rng(seed), lp = v.leaves.attributes.position, k = quality === 'low' ? 0.6 : quality === 'high' ? 1 : 0.8;
  const at = () => { const i = rng.int(0, lp.count - 1); return new Vector3(lp.getX(i), lp.getY(i), lp.getZ(i)).applyMatrix4(m); };
  const cols = (L.colors || [0x40e0ff, 0x40e0ff, 0xff7ac0]).map((c) => new Color(c));
  const push = (p, t, len, ph, kind, c, o = out) => { o.pos.push(p.x, p.y, p.z); o.seed.push(t, len, ph, kind, c.r, c.g, c.b); };
  for (let s = 0, n = Math.round((L.beads || 0) * k); s < n; s++) { // a strand of beads hanging under the foliage, a brighter drop at its end
    const a = at(), len = rng.range(...(L.len || [0.6, 1.8])), ph = rng.next(), c = rng.pick(cols), nb = Math.max(3, Math.round(len / 0.32));
    for (let i = 0; i <= nb; i++) { if (i < nb && i > 0 && rng.chance(0.3)) continue; push(a, i === nb ? 1 : Math.min(0.97, (i + rng.range(-0.35, 0.35)) / nb), len, i === nb ? ph : rng.next(), i === nb ? PART.tip : PART.bead, c); }
  }
  // spores: in the crown volume around the leaves, drifting; soft additive specks as in the old groves, about a third
  // of their density (old plaza grove: 90 canopy tips x 82 = 7380 at medium quality; here 3000 x 0.8 = 2400)
  const warm = new Color(1, 0.8, 0.5);
  for (let i = 0, n = Math.round((L.spores || 0) * k); i < n; i++) {
    const a = at(); a.x += rng.range(-1, 1) * 1.4; a.y += rng.range(-0.8, 1) * 1.2; a.z += rng.range(-1, 1) * 1.4;
    const big = rng.chance(0.015);
    push(a, rng.next(), big ? 1 : 0, rng.next(), PART.spore, big ? warm : rng.pick(cols), sporesOut);
  }
}

function lifePoints({ pos, seed }, spores = false) {
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(pos, 3));
  const sd = [], col = []; for (let i = 0; i < seed.length; i += 7) { sd.push(seed[i], seed[i + 1], seed[i + 2], seed[i + 3]); col.push(seed[i + 4], seed[i + 5], seed[i + 6]); }
  g.setAttribute('aSeed', new Float32BufferAttribute(sd, 4)); g.setAttribute('aCol', new Float32BufferAttribute(col, 3));
  g.computeBoundingSphere(); g.boundingSphere.radius += 3; // strands hang and spores drift beyond their anchors
  const m = new ShaderMaterial({
    uniforms: { ...G, uPR: { value: 1 } }, transparent: true, depthWrite: false, defines: spores ? { SPORES: 1 } : {},
    blending: spores ? AdditiveBlending : NormalBlending,
    vertexShader: /* glsl */ `
      attribute vec4 aSeed; attribute vec3 aCol; uniform float uTime, uBreath, uStill, uPR; uniform vec3 uPlayer;
      varying vec3 vC; varying float vA; varying vec3 vW;
      void main(){
        float t = aSeed.x, len = aSeed.y, ph = aSeed.z * 6.2832, kind = aSeed.w;
        vec3 p = position; float size;
        if (kind < 1.5) { // bead strand: hangs, sways more at its end
          p.y -= t * len;
          p.x += sin(uTime * 0.5 + ph) * t * t * 0.35; p.z += cos(uTime * 0.43 + ph * 1.3) * t * t * 0.3;
          size = (kind > 0.5 ? 0.3 : 0.2) * (0.6 + 0.8 * fract(aSeed.z * 7.13)); // AD v2: half the size, ±40 %
        } else { // spore: slow drift around its anchor
          p += vec3(sin(uTime * 0.4 + ph), sin(uTime * 0.33 + ph * 1.3) * 0.6, cos(uTime * 0.37 + ph)) * (0.4 + t * 0.6);
          size = mix(0.18, 0.45, t) + len * 1.6; // len = 1: one of the rare big warm motes
        }
        vW = (modelMatrix * vec4(p, 1.0)).xyz;
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        #ifdef SPORES
        gl_PointSize = min(size * uPR * (420.0 / -mv.z), 9.0 * uPR);
        #else
        gl_PointSize = clamp(size * uPR * (420.0 / -mv.z), 2.0 * uPR, 14.0 * uPR);
        #endif
        gl_Position = projectionMatrix * mv;
        // breathing: each strand pulses along its length, the whole forest follows uBreath
        float pulse = kind < 1.5 ? 0.7 + 0.3 * pow(0.5 + 0.5 * sin(t * 9.0 - uTime * 1.3 + ph * 3.0), 2.0) : 0.6 + 0.4 * sin(uTime * (0.7 + t * 1.6) + ph * 3.0);
        float d = length(vW.xz - uPlayer.xz);
        vA = pulse * (1.0 + uBreath * 0.35 + uStill * 0.5) * (0.85 + 0.5 * exp(-d * d / 400.0)) * (kind > 0.5 && kind < 1.5 ? 1.25 : 1.0);
        vC = aCol;
      }`,
    fragmentShader: /* glsl */ `
      varying vec3 vC; varying float vA; varying vec3 vW;
      ${FOG_PARS}
      void main(){
        float r = length(gl_PointCoord - 0.5); if (r > 0.5) discard;
        vec3 dd = vW - cameraPosition; float f = 1.0 - exp(-pow(uFogDensity * length(dd), 2.0));
        #ifdef SPORES
        float s = smoothstep(0.5, 0.0, r); gl_FragColor = vec4(vC * vA * s * s * 1.6 * (1.0 - f), 1.0); return;
        #endif
        float a = smoothstep(0.5, 0.12, r); // AD v2: soft edge, a bright core rather than a flat disc
        // coloured core (normal blending): a bead keeps its hue against a bright sky; the bloom adds the halo
        vec3 c = vC * vA * (1.5 + 1.6 * (1.0 - smoothstep(0.0, 0.3, r))); // AD v2: smaller beads, brightness compensates: above 1 the core feeds the bloom, which draws a coloured halo
        gl_FragColor = vec4(c, a * (1.0 - f));
      }`,
  });
  const pts = new Points(g, m);
  pts.userData.setPR = (pr) => (m.uniforms.uPR.value = pr);
  return pts;
}

// phase 07 (D-004 step 2, dusk rendering of the lab): the warm pool each street lantern throws on the paving.
// One instanced additive disc per lantern, the lab's 'lightpool' material (uLamps stays 1: Chapter I is dusk).
export function lampPools(points, { quality = 'medium', r = 2.6 } = {}) {
  const lib = library(quality), m = lib.get('lightpool');
  const geo = new CircleGeometry(r, 20).rotateX(-Math.PI / 2);
  const mesh = new InstancedMesh(geo, m, points.length), mx = new Matrix4();
  points.forEach(([x, y, z], i) => mesh.setMatrixAt(i, mx.makeTranslation(x, y + 0.06, z)));
  mesh.instanceMatrix.needsUpdate = true; mesh.name = 'lamp-pools'; mesh.renderOrder = 1; mesh.frustumCulled = false; mesh.layers.set(1);
  return mesh;
}
