// Trees, bushes, flowers, grass, forests and gardens.
// Trees are built as a few variants per species (tapered trunk + branches +
// foliage clusters with vertex-colour gradients) and INSTANCED: a forest of
// hundreds of trees costs ~2 draw calls per variant.
// Art rules: forests have a dense core with large trees and a lighter edge of
// small trees and bushes; species form clusters (noise bands), clearings carry
// flowers; gardens are composed (axes, symmetric beds, a centre, hedged border).
import { Vector3, Color, Float32BufferAttribute, Matrix4, BufferGeometry, SphereGeometry } from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { ico, taperedTube, roughen, mat, box, cyl, lathe, plane, ribbon } from '../core/geometry.js';
import { poissonDisk, fbm } from '../core/rng.js';
import { PALETTE } from '../core/MaterialLibrary.js';
import { distToPath } from './TerrainGenerator.js';

export const SPECIES = {
  blossom: { height: [5, 7], spread: 2.6, trunk: 0x6a4a5a, leaves: [0xff7ac0, 0xffb0d8, 0xd43a8a], shape: 'round' },
  violet: { height: [6, 9], spread: 3.0, trunk: 0x4a3a4a, leaves: [0x7a4ab0, 0x5b3a8c, 0x9a6ad0], shape: 'round' },
  cypress: { height: [7, 10], spread: 1.1, trunk: 0x4a3a3a, leaves: [0x2ec8b4, 0x1e8a7a, 0x3aa898], shape: 'column' },
  amber: { height: [5, 8], spread: 2.8, trunk: 0x5a4030, leaves: [0xffb347, 0xe08a3a, 0xd4603a], shape: 'round' },
  willow: { height: [6, 8], spread: 3.2, trunk: 0x5a4a4a, leaves: [0x40e0c0, 0x7ad8c8, 0x2ea898], shape: 'weeping' },
};
const VARIANTS = 3;

export class VegetationGenerator {
  constructor(builder) { this.b = builder; }

  // one tree variant: { trunk, crown } geometries in local space (base at origin, height ~1 → scaled by instance)
  variant(species, v) {
    return this.b.shared(`tree-${species}-${v}`, () => {
      const S = SPECIES[species], rng = this.b.rng.fork(v * 97 + species.length * 13);
      const H = 1; // normalised height; instances scale to S.height
      const lean = new Vector3(rng.range(-0.06, 0.06), 0, rng.range(-0.06, 0.06));
      const trunkTop = S.shape === 'column' ? 0.25 : 0.55;
      const pts = Array.from({ length: 5 }, (_, i) => new Vector3(lean.x * i * i * 0.2, (i / 4) * trunkTop * H, lean.z * i * i * 0.2));
      const parts = [taperedTube(pts, 0.05, 0.028, 7)];
      const tips = [];
      const nb = S.shape === 'column' ? 0 : rng.int(3, 5);
      for (let k = 0; k < nb; k++) {
        const a = (k / nb) * Math.PI * 2 + rng.range(-0.4, 0.4), from = pts[4].clone().multiplyScalar(rng.range(0.75, 1));
        const to = from.clone().add(new Vector3(Math.cos(a) * 0.22 * S.spread / 2.6, rng.range(0.12, 0.25), Math.sin(a) * 0.22 * S.spread / 2.6));
        parts.push(taperedTube([from, from.clone().lerp(to, 0.5).add(new Vector3(0, 0.04, 0)), to], 0.022, 0.01, 5)); tips.push(to);
      }
      tips.push(pts[4].clone().add(new Vector3(0, S.shape === 'column' ? 0.05 : 0.12, 0)));
      const trunk = mergeGeometries(parts.map(stripUv)); parts.forEach((g) => g.dispose());
      // foliage: clusters of roughened icospheres, darker at the bottom/inside, lighter on top
      const blobs = [];
      const crownColor = (g, base) => {
        const p = g.attributes.position, c = new Float32Array(p.count * 3), col = new Color();
        for (let i = 0; i < p.count; i++) { const k = Math.min(1, Math.max(0, (p.getY(i) - 0.35) / 0.65)); col.set(base).multiplyScalar(0.55 + 0.6 * k); c.set([col.r, col.g, col.b], i * 3); }
        g.setAttribute('color', new Float32BufferAttribute(c, 3)); return g;
      };
      if (S.shape === 'column') {
        for (let k = 0; k < 6; k++) { const y = 0.25 + k * 0.12, r = 0.13 * (1 - k / 7) + 0.03; blobs.push(roughen(ico(r, 1), r * 0.25, 9, v + k).translate(rng.range(-0.02, 0.02), y, rng.range(-0.02, 0.02))); }
      } else {
        for (const t of tips) for (let k = 0; k < 2; k++) { const r = rng.range(0.13, 0.19) * S.spread / 2.6; blobs.push(roughen(ico(r, 1), r * 0.3, 7, v * 5 + k).translate(t.x + rng.range(-0.06, 0.06), t.y + rng.range(-0.03, 0.08), t.z + rng.range(-0.06, 0.06))); }
        if (S.shape === 'weeping') for (let k = 0; k < 16; k++) { const a = rng.range(0, 6.28), d = rng.range(0.15, 0.3); blobs.push(box(0.025, 0.35, 0.012).translate(Math.cos(a) * d, 0.42 + rng.range(0, 0.15), Math.sin(a) * d)); }
      }
      const base = rng.pick(S.leaves);
      const crown = mergeGeometries(blobs.map((g) => crownColor(stripUv(g), base))); blobs.forEach((g) => g.dispose());
      return { trunk, crown, dispose() { trunk.dispose(); crown.dispose(); } };
    });
  }

  // place trees at points; species: { name: weight } or a function(x, z) → name
  scatterTrees({ points, heightAt = () => 0, species = { blossom: 1 }, scale = [0.85, 1.15], seed = 21 }, batch) {
    const rng = this.b.rng.fork(seed);
    for (const pt of points) {
      const [x, z, sMul = 1] = pt;
      const sp = typeof species === 'function' ? species(x, z) : rng.weighted(species), S = SPECIES[sp], v = rng.int(0, VARIANTS - 1);
      const t = this.variant(sp, v), h = rng.range(...S.height) * rng.range(...scale) * sMul;
      const m = mat(x, heightAt(x, z) - 0.05, z, rng.range(0, 6.28), 0, 0, h, h, h);
      batch.instance(`trunk-${sp}-${v}`, t.trunk, 'plain', m, S.trunk);
      batch.instance(`crown-${sp}-${v}`, t.crown, 'foliage', m, new Color(1, 1, 1).multiplyScalar(rng.range(0.85, 1.15)));
    }
  }

  bushes({ points, heightAt = () => 0, colors = [PALETTE.turquoise, PALETTE.violet], size = [0.5, 0.9], seed = 31 }, batch) {
    const rng = this.b.rng.fork(seed);
    const g = this.b.shared('bush', () => stripUv(roughen(ico(1, 1), 0.25, 1.6, 4)).translate(0, 0.55, 0));
    for (const [x, z] of points) { const s = rng.range(...size); batch.instance('bush', g, 'foliage', mat(x, heightAt(x, z) - 0.1, z, rng.range(0, 6), 0, 0, s * 1.2, s, s * 1.2), new Color(rng.pick(colors)).multiplyScalar(rng.range(0.6, 0.9))); }
  }

  flowers({ points, heightAt = () => 0, colors = [PALETTE.pink, PALETTE.gold], seed = 41, glow = 0 }, batch) {
    const rng = this.b.rng.fork(seed);
    const g = this.b.shared('flower', () => {
      // stem, one leaf, a corolla of five tilted petals around a small heart
      const lo = (r) => new SphereGeometry(r, 4, 2); // 8 triangles: flower beds hold thousands of these
      const parts = [box(0.012, 0.32, 0.012), lo(0.04).scale(1, 0.2, 2.2).translate(0, 0, 0.07).rotateX(-0.5).translate(0, 0.12, 0), lo(0.024).translate(0, 0.335, 0)];
      for (let k = 0; k < 5; k++) parts.push(lo(0.042).scale(1.0, 0.28, 1.7).translate(0, 0, 0.055).rotateX(-0.3).rotateY(k * Math.PI * 0.4).translate(0, 0.33, 0));
      // vertex colour: dark green-grey stem and leaf (the instance colour tints only the corolla)
      const tinted = parts.map(stripUv).map((g, i) => {
        const n = g.attributes.position.count, c = new Float32Array(n * 3).fill(1);
        if (i < 2) for (let v = 0; v < n; v++) c.set([0.22, 0.42, 0.3], v * 3);
        if (i === 2) for (let v = 0; v < n; v++) c.set([1.6, 1.4, 0.6], v * 3);
        g.setAttribute('color', new Float32BufferAttribute(c, 3)); return g;
      });
      return mergeGeometries(tinted);
    });
    for (const [x, z] of points) {
      const c = new Color(rng.pick(colors)); if (glow) c.multiplyScalar(1 + glow);
      batch.instance(glow ? 'flower-glow' : 'flower', g, glow ? 'glow' : 'plain', mat(x, heightAt(x, z), z, rng.range(0, 6), 0, 0, 1, rng.range(0.7, 1.3), 1), c);
    }
  }

  grass({ points, heightAt = () => 0, color = 0x5ab09a, seed = 51 }, batch) {
    const rng = this.b.rng.fork(seed);
    const g = this.b.shared('grass-clump', () => {
      // a tuft of 7 tapered, slightly leaning blades (pointed tips: no alpha texture needed);
      // vertex colour darker at the root so tufts sit in the ground
      const pos = [], col = [];
      for (let k = 0; k < 7; k++) {
        const a = k * 2.399, r = 0.05 + (k % 3) * 0.04, h = 0.3 + ((k * 37) % 5) * 0.06, w = 0.045, lean = 0.12;
        const cx = Math.cos(a) * r, cz = Math.sin(a) * r, tx = -Math.sin(a) * w, tz = Math.cos(a) * w;
        pos.push(cx - tx, 0, cz - tz, cx + tx, 0, cz + tz, cx + Math.cos(a) * lean, h, cz + Math.sin(a) * lean);
        col.push(0.7, 0.7, 0.7, 0.7, 0.7, 0.7, 1.2, 1.2, 1.1);
      }
      const g = new BufferGeometry(); g.setAttribute('position', new Float32BufferAttribute(pos, 3)); g.setAttribute('color', new Float32BufferAttribute(col, 3));
      g.setAttribute('normal', new Float32BufferAttribute(new Array(pos.length / 3).fill([0, 1, 0]).flat(), 3)); return g; // up-facing normals: tufts lit like the ground
    });
    for (const [x, z] of points) batch.instance('grass', g, 'grass', mat(x, heightAt(x, z), z, rng.range(0, 6), 0, 0, rng.range(0.7, 1.3)), new Color(color).multiplyScalar(rng.range(0.75, 1.1)));
  }

  // forest inside a circle: core/edge rule, species clusters, undergrowth, clearings with flowers, path clearance
  // accept: optional extra filter (px, pz) => bool (e.g. keep trees out of building footprints)
  forest({ x, z, r, heightAt = () => 0, species = { blossom: 1, violet: 1, cypress: 0.6 }, avoid = [], clearance = 3, seed = 61, density = 1, accept = null }, batch) {
    const rng = this.b.rng.fork(seed), names = Object.keys(species);
    const edge = (px, pz) => 1 - Math.hypot(px - x, pz - z) / r; // 1 at centre, 0 at edge
    const open = (px, pz) => avoid.every((p) => distToPath(p, px, pz) > clearance) && (!accept || accept(px, pz));
    const clearing = (px, pz) => fbm(px * 0.06, pz * 0.06, { seed: seed + 3 }) > 0.32;
    const pts = poissonDisk(rng, { x0: x - r, z0: z - r, x1: x + r, z1: z + r, radius: (px, pz) => (3.2 + (1 - Math.max(0, edge(px, pz))) * 2.4) / density,
      accept: (px, pz) => (edge(px, pz) > 0 && open(px, pz) && !clearing(px, pz) ? 1 : 0) });
    const pick = (px, pz) => { const n = fbm(px * 0.035, pz * 0.035, { seed: seed + 1 }) * 0.5 + 0.5; return names[Math.min(names.length - 1, Math.floor(n * names.length))]; };
    this.scatterTrees({ points: pts.map((p) => [p.x, p.z, 0.6 + 0.55 * Math.max(0, edge(p.x, p.z))]), heightAt, species: pick, seed: seed + 5 }, batch);
    const under = pts.filter(() => rng.chance(0.45)).map((p) => { const a = rng.range(0, 6.28); return [p.x + Math.cos(a) * 1.6, p.z + Math.sin(a) * 1.6]; }).filter(([a, b]) => open(a, b));
    this.bushes({ points: under, heightAt, seed: seed + 7 }, batch);
    // flowers in clearings
    const fl = poissonDisk(rng, { x0: x - r, z0: z - r, x1: x + r, z1: z + r, radius: 0.7, accept: (px, pz) => (edge(px, pz) > 0.05 && clearing(px, pz) && open(px, pz) ? 0.8 : 0), max: 1200 });
    this.flowers({ points: fl.map((p) => [p.x, p.z]), heightAt, colors: [PALETTE.pink, PALETTE.gold, 0xf4f0ff], seed: seed + 9 }, batch);
    return { trees: pts.length, bushes: under.length, flowers: fl.length, points: pts.map((p) => ({ x: p.x, z: p.z })) };
  }

  // formal garden: cross paths, central fountain, symmetric beds with harmonised colours, hedged border, corner trees, benches
  garden({ x, z, w = 16, d = 16, y = 0, ry = 0, seed = 71, entry = 'south' }, batch) {
    const rng = this.b.rng.fork(seed), root = mat(x, y, z, ry), emitters = [];
    const W = (lx, lz) => new Vector3(lx, 0, lz).applyMatrix4(root);
    const add = (mk, geo, lx, ly, lz, lry = 0, color = 0xffffff) => batch.add(mk, geo, new Matrix4().multiplyMatrices(root, mat(lx, ly, lz, lry)), { color });
    add('plain', box(w, 0.08, d), 0, 0, 0, 0, 0x4a7a6a); // lawn
    const pathW = 1.8;
    add('stone', box(pathW, 0.1, d), 0, 0.01, 0, 0, 0xe0d0c0);
    add('stone', box(w, 0.1, pathW), 0, 0.01, 0, 0, 0xe0d0c0);
    // hedge border with an opening on the entry side
    const hedge = (lx, lz, len, rot) => add('foliage', roughen(box(len, 1.0, 0.8, Math.max(2, Math.round(len * 2)), 3, 2), 0.16, 1.8, Math.round(lx * 7 + lz)), lx, 0.05, lz, rot, 0x2f6a56); // clipped box hedge: deep green, irregular surface
    hedge(0, -d / 2, w, 0); hedge(-w / 2, 0, d, Math.PI / 2); hedge(w / 2, 0, d, Math.PI / 2);
    const gap = pathW + 1.2; hedge(-(w + gap) / 4, d / 2, (w - gap) / 2, 0); hedge((w + gap) / 4, d / 2, (w - gap) / 2, 0);
    // centre
    const f = this.b.props.fountain(batch, { x: W(0, 0).x, y, z: W(0, 0).z, r: 1.6 }); emitters.push(...f.emitters);
    // four beds, colours from two harmonised pairs, mirrored across the axes
    const pairs = rng.shuffle([[PALETTE.pink, 0xf4f0ff], [PALETTE.gold, PALETTE.magenta], [PALETTE.cyan, 0x9a6ad0], [PALETTE.ember, PALETTE.pink]]).slice(0, 2);
    const bw = (w - pathW) / 2 - 2.2, bd = (d - pathW) / 2 - 2.2;
    [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(([sx, sz], i) => {
      const cx = sx * ((w + pathW) / 4), cz = sz * ((d + pathW) / 4), cols = pairs[(sx * sz > 0) ? 0 : 1];
      add('stone', box(bw + 0.3, 0.3, bd + 0.3), cx, 0, cz, 0, PALETTE.stoneWarm);
      add('plain', box(bw, 0.06, bd), cx, 0.3, cz, 0, 0x3a2a2a);
      const pts = []; for (let a = 0; a < bw - 0.2; a += 0.38) for (let b = 0; b < bd - 0.2; b += 0.38) pts.push(W(cx - bw / 2 + 0.2 + a + rng.range(-0.08, 0.08), cz - bd / 2 + 0.2 + b + rng.range(-0.08, 0.08)));
      this.flowers({ points: pts.map((p) => [p.x, p.z]), heightAt: () => y + 0.34, colors: cols, seed: seed + i }, batch);
      // corner tree outside each bed (towards the garden corner)
      const tp = W(sx * (w / 2 - 1.4), sz * (d / 2 - 1.4));
      this.scatterTrees({ points: [[tp.x, tp.z]], heightAt: () => y, species: { blossom: 1, cypress: 0.5 }, seed: seed + 10 + i, scale: [0.7, 0.85] }, batch);
    });
    // benches at the end of the cross paths, facing the fountain
    for (const [lx, lz, r] of [[-w / 2 + 1.4, 0, Math.PI / 2], [w / 2 - 1.4, 0, -Math.PI / 2], [0, -d / 2 + 1.4, 0]]) { const p = W(lx, lz); this.b.props.bench(batch, { x: p.x, y, z: p.z, ry: ry + r }); }
    // pergola over the entry and two lamps
    const pe = W(0, d / 2 - 0.2); this.b.props.pergola(batch, { x: pe.x, y, z: pe.z, ry, w: pathW + 1, d: 1.2 });
    for (const s of [-1, 1]) { const lp = W(s * (pathW / 2 + 1.0), d / 2 + 0.6); emitters.push(...this.b.props.lampPost(batch, { x: lp.x, y, z: lp.z, ry, height: 3 }).emitters); }
    return { emitters, entry: W(0, d / 2 + 1) };
  }
}

function stripUv(g) { for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'color'].includes(k)) g.deleteAttribute(k); if (g.index) { const n = g.toNonIndexed(); g.dispose(); return n; } return g; }
