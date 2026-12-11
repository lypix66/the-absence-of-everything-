// Street furniture and small props. Every prop writes into a GeometryBatch
// (merged or instanced) and may return light emitters for the LightingGenerator.
import { Vector3, Color, Matrix4, TorusGeometry } from 'three';
import { box, cyl, lathe, sphere, ico, torus, cone, mat, catenary, taperedTube } from '../core/geometry.js';
import { PALETTE } from '../core/MaterialLibrary.js';

const WARM = new Color(3.0, 1.8, 0.75), CYAN = new Color(0.9, 2.6, 3.0);

export class PropGenerator {
  constructor(builder) { this.b = builder; }
  M(x, y, z, ry = 0, s = 1) { return mat(x, y, z, ry, 0, 0, s, s, s); }
  put(batch, mk, geo, root, lx, ly, lz, ry = 0, color = 0xffffff) { batch.add(mk, geo, new Matrix4().multiplyMatrices(root, mat(lx, ly, lz, ry)), { color }); }

  bench(batch, { x, y = 0, z, ry = 0, color = PALETTE.woodDark }) {
    const r = this.M(x, y, z, ry);
    for (const s of [-0.7, 0.7]) { this.put(batch, 'metal', box(0.08, 0.45, 0.45), r, s, 0, 0, 0, PALETTE.bronze); this.put(batch, 'metal', box(0.08, 0.5, 0.06), r, s, 0.45, -0.2, 0, PALETTE.bronze); }
    for (let k = 0; k < 3; k++) this.put(batch, 'wood', box(1.7, 0.05, 0.13), r, 0, 0.45, -0.17 + k * 0.15, 0, color);
    for (let k = 0; k < 2; k++) this.put(batch, 'wood', box(1.7, 0.12, 0.04), r, 0, 0.6 + k * 0.17, -0.24, 0, color);
    return { emitters: [] };
  }

  lampPost(batch, { x, y = 0, z, ry = 0, height = 3.6, color = WARM, arms = 1 }) {
    const r = this.M(x, y, z, ry);
    this.put(batch, 'metal', lathe([[0.22, 0], [0.2, 0.12], [0.1, 0.25], [0.07, 0.4], [0.055, height], [0.09, height + 0.08], [0, height + 0.12]], 8), r, 0, 0, 0, 0, 0x3a2a3a);
    const lamp = this.b.shared('lamp-globe', () => sphere(0.17, 10, 8).scale(1, 1.25, 1));
    const em = [];
    const tips = arms === 2 ? [-0.5, 0.5] : [0.5];
    for (const dx of tips) {
      this.put(batch, 'metal', box(Math.abs(dx) + 0.05, 0.05, 0.05), r, dx / 2, height - 0.1, 0, 0, 0x3a2a3a);
      const w = new Vector3(dx, height - 0.42, 0).applyMatrix4(r);
      batch.instance('lamp-globe', lamp, 'glow', new Matrix4().multiplyMatrices(r, mat(dx, height - 0.42, 0)), color);
      this.put(batch, 'metal', cone(0.22, 0.18, 8), r, dx, height - 0.24, 0, 0, 0x3a2a3a);
      em.push({ pos: w, color: color === CYAN ? 0x70e8ff : 0xffb070, intensity: 9, range: 11 });
    }
    return { emitters: em };
  }

  planter(batch, { x, y = 0, z, ry = 0, w = 1.2, d = 0.6, flowers = [PALETTE.pink, PALETTE.gold] }) {
    const r = this.M(x, y, z, ry), rng = this.b.rng.fork(Math.round(x * 13 + z * 7));
    this.put(batch, 'stone', box(w, 0.55, d), r, 0, 0, 0, 0, PALETTE.stoneWarm);
    this.put(batch, 'plain', box(w - 0.1, 0.05, d - 0.1), r, 0, 0.52, 0, 0, 0x3a2a2a);
    const bush = this.b.shared('planter-bush', () => ico(0.28, 1));
    const bloom = this.b.shared('bloom', () => ico(0.09, 0));
    const n = Math.max(2, Math.round(w / 0.45));
    for (let k = 0; k < n; k++) {
      const lx = -w / 2 + (k + 0.5) * w / n;
      batch.instance('planter-bush', bush, 'foliage', new Matrix4().multiplyMatrices(r, mat(lx, 0.7, 0, rng.range(0, 6), 0, 0, 1, 0.8, 1)), new Color(PALETTE.turquoise).multiplyScalar(rng.range(0.5, 0.8)));
      for (let j = 0; j < 4; j++) batch.instance('bloom', bloom, 'plain', new Matrix4().multiplyMatrices(r, mat(lx + rng.range(-0.2, 0.2), 0.85 + rng.range(0, 0.15), rng.range(-0.2, 0.2))), rng.pick(flowers));
    }
    return { emitters: [] };
  }

  fountain(batch, { x, y = 0, z, r: R = 2.2 }) {
    const root = this.M(x, y, z);
    this.put(batch, 'stone', lathe([[R, 0], [R + 0.15, 0.1], [R + 0.15, 0.55], [R - 0.05, 0.6], [R - 0.15, 0.2], [0, 0.2]], 28), root, 0, 0, 0, 0, PALETTE.stoneWarm);
    this.put(batch, 'stone', lathe([[0.35, 0], [0.25, 0.4], [0.2, 1.2], [0.9, 1.35], [0.95, 1.5], [0.25, 1.45], [0.15, 2.1], [0.3, 2.2], [0, 2.3]], 18), root, 0, 0.2, 0, 0, 0xfff4e8);
    const water = this.b.shared('fountain-water', () => cyl(R - 0.12, R - 0.12, 0.02, 28));
    batch.instance('fountain-water', water, 'water', new Matrix4().multiplyMatrices(root, mat(0, 0.45, 0)), 0xffffff);
    const glow = this.b.shared('fountain-glow', () => sphere(0.22, 12, 8));
    batch.instance('fountain-glow', glow, 'glow', new Matrix4().multiplyMatrices(root, mat(0, 2.45, 0)), CYAN);
    return { emitters: [{ pos: new Vector3(x, y + 2.5, z), color: 0x60e8ff, intensity: 10, range: 12 }] };
  }

  well(batch, { x, y = 0, z }) {
    const r = this.M(x, y, z);
    this.put(batch, 'stone', lathe([[0.9, 0], [0.95, 0.85], [0.7, 0.9], [0.65, 0.1], [0, 0.1]], 16), r, 0, 0, 0, 0, PALETTE.stoneWarm);
    for (const s of [-1, 1]) this.put(batch, 'wood', box(0.12, 2.0, 0.12), r, s * 0.8, 0.8, 0, 0, PALETTE.woodDark);
    this.put(batch, 'roof', (() => { const g = box(2.1, 0.08, 1.4); return g; })(), r, 0, 2.75, 0, 0, PALETTE.roofTerracotta);
    return { emitters: [] };
  }

  barrel(batch, { x, y = 0, z, ry = 0 }) {
    this.put(batch, 'wood', lathe([[0.3, 0], [0.36, 0.2], [0.38, 0.45], [0.36, 0.7], [0.3, 0.9], [0, 0.9]], 12), this.M(x, y, z, ry), 0, 0, 0, 0, 0x9a6a4a);
    for (const h of [0.15, 0.75]) this.put(batch, 'metal', cyl(0.375, 0.375, 0.05, 12), this.M(x, y, z, ry), 0, h, 0, 0, 0x4a3a3a);
    return { emitters: [] };
  }
  crate(batch, { x, y = 0, z, ry = 0, s = 0.6 }) {
    this.put(batch, 'wood', box(s, s, s), this.M(x, y, z, ry), 0, 0, 0, 0, 0xb08a5a);
    return { emitters: [] };
  }

  marketStall(batch, { x, y = 0, z, ry = 0, color = PALETTE.magenta, w = 2.6 }) {
    const r = this.M(x, y, z, ry), em = [];
    for (const sx of [-1, 1]) for (const sz of [0, -1.4]) this.put(batch, 'wood', box(0.1, 2.4, 0.1), r, sx * (w / 2 - 0.1), 0, sz, 0, PALETTE.woodDark);
    this.put(batch, 'wood', box(w, 0.9, 0.7), r, 0, 0, -0.2, 0, 0x8a5a3a);
    // striped awning: alternating colours along x, tilted towards the street
    const n = 6;
    for (let k = 0; k < n; k++) {
      const g = box(w / n, 0.04, 1.9);
      batch.add('plain', g, new Matrix4().multiplyMatrices(r, mat(-w / 2 + (k + 0.5) * w / n, 2.45, -0.55, 0, 0.18)), { color: k % 2 ? 0xf4f0ff : color });
    }
    const goods = this.b.shared('goods', () => ico(0.11, 0));
    const rng = this.b.rng.fork(Math.round(x * 31 + z));
    for (let k = 0; k < 9; k++) batch.instance('goods', goods, 'glow', new Matrix4().multiplyMatrices(r, mat(-w / 2 + 0.3 + rng.next() * (w - 0.6), 0.98, -0.2 + rng.range(-0.2, 0.2))), new Color(rng.pick([PALETTE.gold, PALETTE.cyan, PALETTE.pink])).multiplyScalar(1.6));
    em.push({ pos: new Vector3(0, 2.1, -0.3).applyMatrix4(r), color: 0xffa860, intensity: 5, range: 7 });
    return { emitters: em };
  }

  statue(batch, { x, y = 0, z, ry = 0, s = 1 }) {
    const r = this.M(x, y, z, ry, s);
    this.put(batch, 'stone', box(1.2, 1.1, 1.2), r, 0, 0, 0, 0, PALETTE.stoneWarm);
    this.put(batch, 'marble', lathe([[0.45, 0], [0.5, 0.2], [0.42, 1.0], [0.3, 1.6], [0.18, 1.9], [0.22, 2.05], [0.2, 2.3], [0, 2.4]], 16), r, 0, 1.1, 0, 0, 0xf4f0ff);
    const orb = this.b.shared('statue-orb', () => sphere(0.16, 12, 8));
    batch.instance('statue-orb', orb, 'glow', new Matrix4().multiplyMatrices(r, mat(0.35, 2.75, 0.2)), new Color(2.6, 1.7, 0.8));
    return { emitters: [] };
  }

  // string of glowing bulbs between two points (the city's signature)
  garland(batch, { a, b, sag = 0.6, spacing = 0.7, colors = [WARM, new Color(2.6, 1.1, 1.9), CYAN] }) {
    const pts = catenary(a, b, sag, Math.max(6, Math.round(a.distanceTo(b) / spacing)));
    batch.add('metal', taperedTube(pts, 0.012, 0.012, 3), null, { color: 0x3a2a3a, uv: 'keep' });
    const bulb = this.b.shared('bulb', () => sphere(0.045, 6, 4));
    pts.slice(1, -1).forEach((p, i) => batch.instance('bulb', bulb, 'glow', mat(p.x, p.y - 0.05, p.z), colors[i % colors.length]));
    return { emitters: [] };
  }

  pergola(batch, { x, y = 0, z, ry = 0, w = 2.6, d = 1.4, h = 2.6 }) {
    const r = this.M(x, y, z, ry), rng = this.b.rng.fork(Math.round(x * 3 + z * 11));
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) this.put(batch, 'wood', box(0.12, h, 0.12), r, sx * w / 2, 0, sz * d / 2, 0, 0xe8dcc8);
    for (let k = 0; k < 6; k++) this.put(batch, 'wood', box(w + 0.4, 0.08, 0.1), r, 0, h, -d / 2 + k * d / 5, 0, 0xe8dcc8);
    // vine: clusters of small flattened leaves along the beams, a few trailing down the posts
    const leaf = this.b.shared('vine-leaf', () => ico(0.075, 0).scale(1, 0.45, 1.3));
    const rest = (lx, ly, lz) => mat(lx, ly, lz, rng.range(0, 6), rng.range(-0.6, 0.6), rng.range(-0.6, 0.6));
    for (let k = 0; k < 120; k++) {
      const trail = rng.chance(0.22), sx = rng.chance(0.5) ? -1 : 1, sz = rng.chance(0.5) ? -1 : 1;
      const p = trail ? [sx * w / 2 + rng.range(-0.12, 0.12), h - rng.range(0, h * 0.75), sz * d / 2 + rng.range(-0.12, 0.12)] : [rng.range(-w / 2 - 0.15, w / 2 + 0.15), h + 0.06 + rng.range(-0.08, 0.1), -d / 2 + rng.int(0, 5) * d / 5 + rng.range(-0.1, 0.1)];
      const c = rng.chance(0.2) ? PALETTE.pink : PALETTE.turquoise;
      batch.instance('vine-leaf', leaf, 'foliage', new Matrix4().multiplyMatrices(r, rest(...p)), new Color(c).multiplyScalar(rng.range(0.55, 0.8)));
    }
    return { emitters: [] };
  }

  // shop awning fixed to a facade (local +z = street): striped cloth sloping down, two iron brackets
  awning(batch, { x, y = 0, z, ry = 0, w = 2.4, depth = 1.3, h = 2.95, color = PALETTE.magenta, alt = 0xf4f0ff }) {
    const r = this.M(x, y, z, ry), n = Math.max(4, Math.round(w / 0.42)), tilt = 0.32;
    for (let k = 0; k < n; k++)
      batch.add('plain', box(w / n + 0.005, 0.035, depth), new Matrix4().multiplyMatrices(r, mat(-w / 2 + (k + 0.5) * w / n, h - Math.sin(tilt) * depth / 2, depth / 2 * Math.cos(tilt), 0, tilt)), { color: k % 2 ? alt : color });
    // scalloped valance
    for (let k = 0; k < n * 2; k++) this.put(batch, 'plain', box(w / (n * 2) - 0.02, 0.16, 0.02), r, -w / 2 + (k + 0.5) * w / (n * 2), h - Math.sin(tilt) * depth - 0.16, depth * Math.cos(tilt), 0, k % 2 ? alt : color);
    for (const s of [-1, 1]) {
      const len = Math.hypot(depth * 0.9, 0.6);
      batch.add('metal', box(0.04, 0.04, len), new Matrix4().multiplyMatrices(r, mat(s * (w / 2 - 0.1), h - 0.75, depth * 0.42, 0, -Math.atan2(0.6, depth * 0.9))), { color: PALETTE.bronze });
    }
    return { emitters: [] };
  }

  // vertical cloth banner on a wall bracket, with a glowing glyph (circle, crescent or eye)
  banner(batch, { x, y = 0, z, ry = 0, h = 2.4, w = 0.8, top = 6, color = PALETTE.violet, glyph = 0, glow = new Color(1.0, 2.2, 2.6) }) {
    const r = this.M(x, y, z, ry);
    this.put(batch, 'metal', box(0.05, 0.05, 0.55), r, 0, top + 0.05, 0.27, 0, PALETTE.bronze);
    this.put(batch, 'metal', box(w + 0.2, 0.05, 0.05), r, 0, top, 0.5, 0, PALETTE.bronze);
    // cloth: slight wave, pointed tail
    const seg = 6;
    for (let k = 0; k < seg; k++) {
      const t = k / seg, wk = w * (k === seg - 1 ? 0.6 : 1);
      this.put(batch, 'plain', box(wk, h / seg + 0.01, 0.025), r, 0, top - (k + 1) * h / seg, 0.5 + Math.sin(t * 3) * 0.04, 0, color);
    }
    this.put(batch, 'plain', cone(w * 0.3, h * 0.12, 4).rotateX(Math.PI).rotateY(Math.PI / 4), r, 0, top - h, 0.5, 0, color);
    const ring = this.b.shared('glyph-ring', () => new TorusGeometry(0.2, 0.025, 6, 20));
    const dot = this.b.shared('glyph-dot', () => sphere(0.06, 8, 6));
    const cy = top - h * 0.38;
    batch.instance('glyph-ring', ring, 'glow', new Matrix4().multiplyMatrices(r, mat(0, cy, 0.53)), glow);
    if (glyph % 3 === 1) batch.instance('glyph-ring', ring, 'glow', new Matrix4().multiplyMatrices(r, mat(0.08, cy + 0.02, 0.535, 0, 0, 0, 0.7, 0.7, 0.7)), glow);
    batch.instance('glyph-dot', dot, 'glow', new Matrix4().multiplyMatrices(r, mat(0, cy - (glyph % 3 === 2 ? 0.45 : 0), 0.54)), glow);
    if (glyph % 3 !== 1) this.put(batch, 'plain', box(0.03, 0.5, 0.01), r, 0, cy - 0.75, 0.535, 0, 0xf4f0ff);
    return { emitters: [] };
  }

  // hanging shop sign on an iron arm: a wooden board with a coloured emblem
  sign(batch, { x, y = 0, z, ry = 0, h = 3.3, color = PALETTE.gold }) {
    const r = this.M(x, y, z, ry);
    this.put(batch, 'metal', box(0.05, 0.05, 0.95), r, 0, h, 0.47, 0, PALETTE.bronze);
    this.put(batch, 'metal', box(0.03, 0.4, 0.03), r, 0, h - 0.4, 0.9, 0, PALETTE.bronze);
    this.put(batch, 'wood', box(0.08, 0.55, 0.75), r, 0, h - 0.95, 0.8, 0, PALETTE.woodDark);
    const em = this.b.shared('sign-emblem', () => sphere(0.14, 10, 8).scale(0.3, 1, 1));
    for (const s of [-1, 1]) batch.instance('sign-emblem', em, 'glow', new Matrix4().multiplyMatrices(r, mat(s * 0.05, h - 0.68, 0.8)), new Color(color).multiplyScalar(1.8));
    return { emitters: [] };
  }

  // standing lantern (low, for gardens and the belvedere): stone foot, glass cage
  lantern(batch, { x, y = 0, z, h = 1.3, color = WARM }) {
    const r = this.M(x, y, z);
    this.put(batch, 'stone', lathe([[0.22, 0], [0.18, 0.15], [0.09, 0.3], [0.08, h - 0.35], [0.16, h - 0.3]], 10), r, 0, 0, 0, 0, PALETTE.stoneWarm);
    const g = this.b.shared('lantern-cage', () => cyl(0.14, 0.12, 0.34, 6));
    batch.instance('lantern-cage', g, 'glow', new Matrix4().multiplyMatrices(r, mat(0, h - 0.3, 0)), color);
    this.put(batch, 'metal', cone(0.2, 0.22, 6), r, 0, h + 0.04, 0, 0, PALETTE.bronze);
    return { emitters: [{ pos: new Vector3(0, h - 0.1, 0).applyMatrix4(r), color: 0xffb070, intensity: 4, range: 6 }] };
  }
}
