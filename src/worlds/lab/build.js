// ABSOLUTE_VISUAL_EVOLUTION_LAB — build (phase 06). Grows with each cycle.
import { Group, PlaneGeometry, Color, Float32BufferAttribute } from 'three';
import { WorldBuilder } from '../../procgen/index.js';
import { fbm } from '../../procgen/core/rng.js';
import { CollisionWorld } from '../../production/world/CollisionWorld.js';
import { TREE_FAMILIES } from '../../procgen/evolution/TreeGenerator.js';

export const LAB_SEED = 6060;
const smooth = (e0, e1, x) => { const t = Math.min(1, Math.max(0, (x - e0) / (e1 - e0))); return t * t * (3 - 2 * t); };

export function buildLab({ quality = 'medium' } = {}) {
  const wb = new WorldBuilder({ seed: LAB_SEED, quality });
  const col = new CollisionWorld({ killY: -40 });
  const root = new Group(); root.name = 'absolute-visual-evolution-lab';
  const areas = {}, batch = (k) => (areas[k] ||= wb.batch());
  const heightAt = (x, z) => 0.6 * fbm(x * 0.04, z * 0.04, { seed: 3, octaves: 3 }) + 1.2 * smooth(40, 70, Math.hypot(x, z));
  {
    const x0 = -80, x1 = 80, z0 = -80, z1 = 80, step = 1.2;
    const g = new PlaneGeometry(x1 - x0, z1 - z0, Math.round((x1 - x0) / step), Math.round((z1 - z0) / step)).rotateX(-Math.PI / 2);
    const p = g.attributes.position; for (let i = 0; i < p.count; i++) p.setY(i, heightAt(p.getX(i), p.getZ(i)));
    g.computeVertexNormals();
    const c = new Color(), a = new Float32Array(p.count * 3);
    for (let i = 0; i < p.count; i++) { const v = fbm(p.getX(i) * 0.2, p.getZ(i) * 0.2, { seed: 4, octaves: 2 }) * 0.5 + 0.5; c.set(0x3f6e5a).lerp(new Color(0x2f5a52), v).multiplyScalar(0.85 + v * 0.3); a.set([c.r, c.g, c.b], i * 3); }
    g.setAttribute('color', new Float32BufferAttribute(a, 3));
    batch('ground').add('plain', g, null, { uv: 'keep' });
    col.addHeightfield(heightAt, { x0, z0, x1, z1 }, 'terrain');
  }
  // tree row: every family, hi LOD
  const fams = Object.keys(TREE_FAMILIES), trees = [];
  fams.forEach((f, i) => {
    const x = -48 + i * 12, z = -12;
    const t = wb.trees.place(batch('trees'), { family: f, x, z, y: heightAt(x, z), variant: 0, lod: 'hi' });
    trees.push({ family: f, x, z, tris: t?.tris });
    col.addCylinder({ x, z, r: 0.5, y0: -2, y1: 6, tag: 'tree' });
  });
  // flora sampler: each prototype in a row, then a natural meadow
  {
    const b = batch('flora'), z = 8;
    const kinds = [['grass'], ['fern'], ['bush', { palette: 'green' }], ['bush', { palette: 'rose' }], ['mushrooms'], ['bulbs'], ['moss'],
      ...['starbloom', 'cupflower', 'violetbell', 'starlily', 'moonflower'].map((s) => ['flower', { species: s }])];
    kinds.forEach(([k, o = {}], i) => { const x = -13 + i * 2; for (let j = 0; j < 3; j++) wb.flora.place(b, k, { x: x + (j - 1) * 0.5, z: z + (j % 2) * 0.6, y: heightAt(x, z), variant: j, ...o }); });
    wb.flora.meadow(b, { x: 0, z: 22, r: 10, heightAt, mix: { grass: 6, flower: 3, fern: 1.5, bush: 1, mushrooms: 0.6, moss: 1, bulbs: 0.4 }, seed: 11 });
  }
  const groups = {};
  for (const [k, b] of Object.entries(areas)) { const g = b.build(k, { bake: 24000 }); g.name = 'area:' + k; root.add(g); groups[k] = g; }
  return { root, groups, collision: col, heightAt, builder: wb, emitters: [], trees, stats: { trees }, dispose() { root.parent?.remove(root); wb.dispose(); } };
}
