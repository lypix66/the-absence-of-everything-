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
import { MaterialLibrary } from '../../procgen/core/MaterialLibrary.js';
import { GeometryBatch } from '../../procgen/core/GeometryBatch.js';
import { TreeGenerator } from '../../procgen/evolution/TreeGenerator.js';
import { FloraGenerator } from '../../procgen/evolution/FloraGenerator.js';

const LIBS = {};
const library = (quality) => (LIBS[quality] ||= new MaterialLibrary({ quality }));

// stands: [{ id, y, trees: [{ family, x, z, scale, variant, r, lod, lodLow, ry, tint, sink, bark }], meadow: { x, z, r, mix, density, seed, accept, flowers, palettes } }]
// returns { group, colliders: [{ x, z, r }] (one per trunk, never thinner than the old grove's), stats }
export function buildVegetation(stands, { quality = 'medium' } = {}) {
  const lib = library(quality), cache = new Map(), low = quality === 'low';
  const host = { lib, shared: (key, make) => { if (!cache.has(key)) cache.set(key, make()); return cache.get(key); } };
  const trees = new TreeGenerator(host), flora = new FloraGenerator(host);
  const group = new Group(); group.name = 'vegetation';
  const colliders = [], stats = { trees: 0, plants: 0, tris: 0 };
  for (const s of stands) {
    const g = new Group(); g.name = 'veg:' + s.id; g.position.y = s.y;
    const tb = new GeometryBatch(lib, null);
    for (const t of s.trees) {
      const lod = (low && t.lodLow) || t.lod || 'hi';
      const v = trees.place(tb, { family: t.family, x: t.x, z: t.z, y: -(t.sink ?? 0.1), ry: t.ry ?? null, scale: t.scale, variant: t.variant ?? 0, lod, tint: t.tint ?? 1 });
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
  return { group, colliders, stats };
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
