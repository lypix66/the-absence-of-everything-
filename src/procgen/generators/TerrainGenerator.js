// Terrain, rocks, cliffs and floating islands.
// Art rules: rocks come in clusters (one dominant stone, smaller ones leaning
// on it, partly buried); cliffs are stratified (horizontal bands of colour and
// overhang); terrain colour follows slope and height, never pure noise.
import { PlaneGeometry, CircleGeometry, Color, Vector3, Matrix4, Group, Float32BufferAttribute } from 'three';
import { fbm, Rng } from '../core/rng.js';
import { ico, lathe, roughen, taperedTube, mat, box } from '../core/geometry.js';
import { PALETTE } from '../core/MaterialLibrary.js';
import { projectUV } from '../core/GeometryBatch.js';

export class TerrainGenerator {
  constructor(builder) { this.b = builder; }

  // heightfield: base + fbm hills, flattened plateaus and carved channels
  terrain({ size = 120, res = 96, cx = 0, cz = 0, base = 0, amp = 3, freq = 0.025, seed = 3, plateaus = [], carves = [], colors = {} }, batch) {
    const C = { low: new Color(colors.low ?? 0x3a5a6a), grass: new Color(colors.grass ?? 0x4a8a7a), high: new Color(colors.high ?? 0x7a6aa0), rock: new Color(colors.rock ?? 0x6a5a6a) };
    const heightAt = (x, z) => {
      let h = base + fbm(x * freq, z * freq, { seed, octaves: 4 }) * amp;
      for (const p of plateaus) { const d = Math.hypot(x - p.x, z - p.z), k = smooth(p.r + (p.fade ?? 6), p.r, d); h = h * (1 - k) + p.h * k; }
      for (const c of carves) { const d = distToPath(c.path, x, z), k = smooth(c.width / 2 + (c.bank ?? 3), c.width / 2, d); h -= c.depth * k; }
      return h;
    };
    const g = new PlaneGeometry(size, size, res, res).rotateX(-Math.PI / 2).translate(cx, 0, cz);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) p.setY(i, heightAt(p.getX(i), p.getZ(i)));
    g.computeVertexNormals();
    const n = g.attributes.normal, col = new Float32Array(p.count * 3), c = new Color();
    for (let i = 0; i < p.count; i++) {
      const slope = 1 - n.getY(i), h = p.getY(i), v = fbm(p.getX(i) * 0.2, p.getZ(i) * 0.2, { seed: seed + 9, octaves: 2 }) * 0.5 + 0.5;
      c.copy(C.low).lerp(C.grass, smooth(base - amp, base + amp * 0.2, h)).lerp(C.high, smooth(base + amp * 0.3, base + amp * 1.2, h));
      c.lerp(C.rock, Math.min(1, slope * 3.2)).multiplyScalar(0.85 + v * 0.3);
      col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b;
    }
    g.setAttribute('color', new Float32BufferAttribute(col, 3));
    batch.add('plain', g, null, { uv: 'keep' });
    return { heightAt };
  }

  rockVariants(n = 4) {
    return Array.from({ length: n }, (_, i) => this.b.shared('rock-' + i, () => {
      const g = roughen(ico(1, 2), 0.32, 1.3, 11 + i * 7);
      g.scale(1, 0.62 + (i % 3) * 0.12, 0.85 + (i % 2) * 0.2);
      projectUV(g, 1.2);
      return g;
    }));
  }
  // clusters of rocks around given centres (or scattered in a disc)
  rocks({ centers, size = 1.6, heightAt = () => 0, seed = 5, tint = 0xffffff }, batch) {
    const rng = this.b.rng.fork(seed), vars = this.rockVariants();
    for (const [x, z] of centers) {
      const s = size * rng.range(0.8, 1.3), y = heightAt(x, z);
      const put = (px, pz, sc) => batch.instance('rock-' + rng.int(0, 3), vars[rng.int(0, 3)], 'rock',
        mat(px, heightAt(px, pz) + y * 0 - sc * 0.25, pz, rng.range(0, 6), rng.range(-0.15, 0.15), rng.range(-0.15, 0.15), sc, sc, sc), new Color(tint).multiplyScalar(rng.range(0.8, 1.05)));
      put(x, z, s);
      const k = rng.int(2, 5);
      for (let i = 0; i < k; i++) { const a = rng.range(0, 6.28), d = s * rng.range(0.9, 1.6); put(x + Math.cos(a) * d, z + Math.sin(a) * d, s * rng.range(0.25, 0.5)); }
    }
  }

  // stratified cliff along a polyline: stacked, offset rock bands, grass lip, scree
  // cliff along a path: stacked strata whose thickness, overhang and top line vary with
  // low-frequency noise (no two chunks alike), strongly roughened, crowned with a grass lip.
  // The strata face the side the path turns from (outer side of an arc), depth straddles the path.
  cliff({ path, height = 14, depth = 5, y = 0, seed = 7, bands = [PALETTE.stoneWarm, 0x8a6a8a, PALETTE.stoneCool, 0xb09080] }, batch) {
    const rng = this.b.rng.fork(seed); let along = 0;
    for (let i = 0; i < path.length - 1; i++) {
      const [ax, az] = path[i], [bx, bz] = path[i + 1], len = Math.hypot(bx - ax, bz - az), ry = Math.atan2(bx - ax, bz - az);
      const chunks = Math.max(1, Math.round(len / 3.2)), cl = len / chunks;
      for (let c = 0; c < chunks; c++) {
        const t = (c + 0.5) / chunks, x = ax + (bx - ax) * t, z = az + (bz - az) * t; along += cl;
        const top = height * (1 + fbm(along * 0.06, 0, { seed, octaves: 2 }) * 0.28 + rng.range(-0.04, 0.04));
        let ly = 0, L = 0;
        while (ly < top - 0.3) {
          const th = Math.min(top - ly, (1.4 + (fbm(along * 0.05, L * 0.9, { seed: seed + 5, octaves: 2 }) * 0.5 + 0.5) * 2.6)); // strata thickness
          const out = fbm(along * 0.08, L * 1.3, { seed: seed + 9, octaves: 2 }) * 1.4; // ledges and recesses
          const g = roughen(box(depth + out, th * 1.12, cl + 0.9, 3, 2, 3), 0.55, 0.45, seed + L * 13 + i * 31 + c);
          batch.add('rock', g, mat(x, y + ly, z, ry + Math.PI / 2, 0, 0), { color: new Color(bands[L % bands.length]).multiplyScalar(rng.range(0.9, 1.12)), uvScale: 0.35 });
          ly += th; L++;
        }
        batch.add('foliage', roughen(box(depth + 1.2, 0.6, cl + 0.6, 2, 1, 2), 0.25, 1.2, seed + c + i * 17), mat(x, y + top - 0.15, z, ry + Math.PI / 2, 0, 0), { color: 0x3f7a5e });
      }
    }
  }

  // floating island: grassy cap + stratified inverted cone + hanging roots
  floatingIsland({ x, y, z, r = 6, depth = 9, seed = 11, trees = 2 }, batch) {
    const rng = this.b.rng.fork(seed);
    const top = new CircleGeometry(r, 28, 0).rotateX(-Math.PI / 2);
    const p = top.attributes.position;
    for (let i = 0; i < p.count; i++) { const px = p.getX(i), pz = p.getZ(i), e = Math.hypot(px, pz) / r; p.setY(i, (1 - e * e) * 0.8 + fbm(px * 0.3, pz * 0.3, { seed }) * 0.4); }
    top.computeVertexNormals();
    batch.add('foliage', top, mat(x, y, z), { color: 0x5aa890 });
    const prof = []; for (let k = 0; k <= 8; k++) { const t = k / 8; prof.push([r * (1 - t ** 1.6) * (0.92 + 0.1 * Math.sin(k * 2.1)), -depth * t]); }
    const under = roughen(lathe(prof.reverse(), 18), 0.5, 0.45, seed);
    const col = new Float32Array(under.attributes.position.count * 3), cc = new Color();
    for (let i = 0; i < under.attributes.position.count; i++) {
      const band = Math.floor(-under.attributes.position.getY(i) / 1.4) % 3;
      cc.set([PALETTE.stoneWarm, 0x8a6a8a, PALETTE.stoneCool][band]); col.set([cc.r, cc.g, cc.b], i * 3);
    }
    under.setAttribute('color', new Float32BufferAttribute(col, 3));
    batch.add('rock', under, mat(x, y + 0.05, z));
    for (let k = 0; k < 7; k++) {
      const a = rng.range(0, 6.28), d = r * rng.range(0.3, 0.8), sx = x + Math.cos(a) * d, sz = z + Math.sin(a) * d, sy = y - depth * (1 - d / r) * 0.8;
      const pts = [new Vector3(sx, sy, sz)]; for (let j = 1; j < 5; j++) pts.push(new Vector3(sx + rng.range(-0.3, 0.3), sy - j * rng.range(0.6, 1.1), sz + rng.range(-0.3, 0.3)));
      batch.add('plain', taperedTube(pts, 0.12, 0.02, 5), null, { color: 0x6a4a5a, uv: 'keep' });
    }
    if (trees) this.b.vegetation.scatterTrees({ points: Array.from({ length: trees }, () => { const a = rng.range(0, 6.28), d = r * rng.range(0, 0.45); return [x + Math.cos(a) * d, z + Math.sin(a) * d]; }), heightAt: () => y + 0.5, species: { blossom: 1, violet: 1 }, scale: [0.7, 0.9] }, batch);
    return { top: new Vector3(x, y + 0.8, z) };
  }
}

export function smooth(e0, e1, x) { const t = Math.min(1, Math.max(0, (x - e0) / (e1 - e0))); return t * t * (3 - 2 * t); }
export function distToPath(path, x, z) {
  let best = Infinity;
  for (let i = 0; i < path.length - 1; i++) {
    const [ax, az] = path[i], [bx, bz] = path[i + 1], vx = bx - ax, vz = bz - az, l2 = vx * vx + vz * vz || 1;
    const t = Math.max(0, Math.min(1, ((x - ax) * vx + (z - az) * vz) / l2));
    best = Math.min(best, Math.hypot(ax + vx * t - x, az + vz * t - z));
  }
  return best;
}
