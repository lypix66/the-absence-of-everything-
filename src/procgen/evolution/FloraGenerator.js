// Phase 06 — flora: everything that grows below the trees, built from real plant parts
// (curved blades, petals, fronds, leaf rosettes), never from cubes or balls.
//
//   grass clumps   7–12 curved tapered blades, dark at the base, light at the tip
//   flowers        stem + 2 leaves + a corolla of 5–14 cupped petals + heart (5 species)
//   ferns          arching fronds with paired leaflets that shrink toward the tip
//   bushes         irregular masses of leaf rosettes on short woody stems (no ico, no box)
//   glow plants    luminescent mushrooms (gills glow) and lantern-bulb stalks
//   moss           flat irregular cushions that hug the ground / rocks
//   vines, hanging plants along a given path (walls, cliff edges, island undersides)
//
// Each prototype is built once per (kind, variant) and INSTANCED. Determinism: the RNG of a
// prototype is seeded from its key, the RNG of a placement from the caller's seed.
//
//   wb.flora.meadow(batch, { x, z, r, heightAt, mix: { grass: 6, flower: 2, fern: 1 }, seed })
//   wb.flora.place(batch, 'flower', { x, y, z, variant, scale })
import { Vector3, BufferGeometry, Float32BufferAttribute, Color } from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { Rng, fbm } from '../core/rng.js';
import { mat, lathe, taperedTube } from '../core/geometry.js';
import { rosette } from './TreeGenerator.js';

const hashStr = (s) => { let h = 2166136261; for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return h >>> 0; };
const UP = new Vector3(0, 1, 0);

// small helper: accumulate triangles with per-vertex colours
class Mesher {
  constructor() { this.pos = []; this.col = []; }
  tri(a, b, c, ca, cb = ca, cc = cb) { this.pos.push(...a, ...b, ...c); this.col.push(...ca, ...cb, ...cc); }
  quad(a, b, c, d, ca, cb = ca, cc = cb, cd = cc) { this.tri(a, b, c, ca, cb, cc); this.tri(a, c, d, ca, cc, cd); }
  geo() {
    const g = new BufferGeometry();
    g.setAttribute('position', new Float32BufferAttribute(this.pos, 3)); g.setAttribute('color', new Float32BufferAttribute(this.col, 3));
    g.computeVertexNormals(); return g;
  }
}
const rgb = (c, k = 1) => { const x = new Color(c); return [x.r * k, x.g * k, x.b * k]; };
const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const merge = (list) => { const l = list.filter(Boolean).map((g) => (g.index ? g.toNonIndexed() : g)); for (const g of l) { if (!g.attributes.color) g.setAttribute('color', new Float32BufferAttribute(new Float32Array(g.attributes.position.count * 3).fill(1), 3)); for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'color'].includes(k)) g.deleteAttribute(k); } const m = mergeGeometries(l); l.forEach((g) => g.dispose()); return m; };
const colorize = (g, c) => { const x = new Color(c), a = new Float32Array(g.attributes.position.count * 3); for (let i = 0; i < a.length; i += 3) { a[i] = x.r; a[i + 1] = x.g; a[i + 2] = x.b; } g.setAttribute('color', new Float32BufferAttribute(a, 3)); return g; };

// a curved, tapered blade from the origin: n segments, bends along +x as it rises
function blade(m, { h, w, bend, yaw, cBase, cTip, segs = 3, lean = 0 }) {
  const ca = Math.cos(yaw), sa = Math.sin(yaw);
  const P = (t, side) => {
    const y = h * t * (1 - 0.25 * bend * t), x = bend * h * t * t + lean * t * h, ww = w * (1 - t) * side;
    return [x * ca - ww * sa, y, x * sa + ww * ca];
  };
  for (let i = 0; i < segs; i++) {
    const t0 = i / segs, t1 = (i + 1) / segs, c0 = mix(cBase, cTip, t0), c1 = mix(cBase, cTip, t1);
    if (i === segs - 1) m.tri(P(t0, -1), P(t0, 1), P(1, 0), c0, c0, c1);
    else m.quad(P(t0, -1), P(t0, 1), P(t1, 1), P(t1, -1), c0, c0, c1, c1);
  }
}

// one petal: a cupped spoon shape, local frame (length along +z, cup toward +y)
function petal(m, { L, W, cup, tilt, yaw, cIn, cOut, pointed = false }) {
  const ct = Math.cos(tilt), st = Math.sin(tilt), cy = Math.cos(yaw), sy = Math.sin(yaw);
  const T = ([x, y, z]) => { const y1 = y * ct + z * st, z1 = -y * st + z * ct; return [x * cy + z1 * sy, y1, -x * sy + z1 * cy]; };
  const rows = [[0, 0.15], [0.35, 0.85], [0.7, 1], [1, pointed ? 0.02 : 0.45]];
  const ring = rows.map(([t, wk]) => [T([-W * wk, cup * wk * 0.6 + cup * t * t, L * t]), T([0, cup * t * t, L * t]), T([W * wk, cup * wk * 0.6 + cup * t * t, L * t])]);
  for (let i = 0; i < rows.length - 1; i++) {
    const c0 = mix(cIn, cOut, rows[i][0]), c1 = mix(cIn, cOut, rows[i + 1][0]);
    m.quad(ring[i][0], ring[i][1], ring[i + 1][1], ring[i + 1][0], c0, c0, c1, c1);
    m.quad(ring[i][1], ring[i][2], ring[i + 1][2], ring[i + 1][1], c0, c0, c1, c1);
  }
}

export const FLOWER_SPECIES = {
  // petals, petal length/width, cup, tilt from vertical (rad), colours (inner → outer), heart colour, stem height
  starbloom: { n: 12, L: 0.1, W: 0.025, cup: 0.01, tilt: 1.35, inner: 0xfff0f6, outer: 0xffb8dc, heart: 0xffc84a, h: [0.3, 0.5] },
  cupflower: { n: 6, L: 0.09, W: 0.05, cup: 0.04, tilt: 0.45, inner: 0xff9a3c, outer: 0xff5a8a, heart: 0x3a1a2a, h: [0.35, 0.55] },
  violetbell: { n: 5, L: 0.08, W: 0.04, cup: 0.03, tilt: 2.4, inner: 0x5b3a8c, outer: 0xaf3db6, heart: 0xfff0f6, h: [0.4, 0.6], droop: true },
  starlily: { n: 6, L: 0.13, W: 0.035, cup: 0.02, tilt: 1.05, inner: 0xfff4e8, outer: 0x0b8fa3, heart: 0xf0a56f, h: [0.45, 0.7], pointed: true },
  moonflower: { n: 8, L: 0.11, W: 0.045, cup: 0.03, tilt: 0.95, inner: 0xd0f4ff, outer: 0x6a8aff, heart: 0x40e0ff, h: [0.35, 0.55], glowHeart: true },
};

export class FloraGenerator {
  constructor(builder) { this.b = builder; }
  shared(kind, v, make) { return this.b.shared(`flora6-${kind}-${v}`, () => make(new Rng(hashStr(`${kind}:${v}`)))); }

  // ---------------------------------------------------------------- prototypes (local, base at origin)
  grass(v = 0) {
    return this.shared('grass', v, (rng) => {
      const m = new Mesher(), n = rng.int(12, 18), base = rgb(0x2a5a4a), tips = [0x5ac8a0, 0x8ae0b0, 0x4bb894, 0xa08ad0];
      for (let k = 0; k < n; k++) {
        const yaw = rng.range(0, 6.28), r = rng.range(0, 0.14);
        const g0 = m.pos.length;
        blade(m, { h: rng.range(0.3, 0.7), w: rng.range(0.03, 0.05), bend: rng.range(0.15, 0.6), yaw, cBase: base, cTip: rgb(rng.pick(tips), rng.range(0.8, 1.1)), lean: rng.range(0, 0.2) });
        for (let i = g0; i < m.pos.length; i += 3) { m.pos[i] += Math.cos(yaw + 1) * r; m.pos[i + 2] += Math.sin(yaw + 1) * r; }
      }
      return { grass: m.geo() };
    });
  }

  flower(species = 'starbloom', v = 0) {
    return this.shared('flower-' + species, v, (rng) => {
      const S = FLOWER_SPECIES[species], stem = new Mesher(), head = new Mesher(), glow = new Mesher();
      const H = rng.range(...S.h), lean = rng.range(-0.06, 0.06);
      const top = S.droop ? [lean + 0.06, H, 0] : [lean, H, 0];
      // stem: thin 3-sided tapered tube, curved (bends over for drooping species)
      const pts = [new Vector3(0, 0, 0), new Vector3(lean * 0.3, H * 0.5, 0), new Vector3(...top)];
      if (S.droop) pts.push(new Vector3(top[0] + 0.05, H - 0.04, 0));
      const tube = taperedTube(pts, 0.008, 0.005, 3); colorize(tube, 0x2f6a4a);
      // two leaves on the stem
      for (let k = 0; k < 2; k++) blade(stem, { h: rng.range(0.12, 0.2), w: 0.025, bend: 0.9, yaw: k * Math.PI + rng.range(-0.4, 0.4), cBase: rgb(0x245a44), cTip: rgb(0x4bb894), segs: 3 });
      // corolla at the stem tip (hanging bells point down)
      const tip = pts[pts.length - 1], cIn = rgb(S.inner), cOut = rgb(S.outer);
      const g0 = head.pos.length;
      for (let k = 0; k < S.n; k++) petal(head, { L: S.L * 1.7 * rng.range(0.9, 1.1), W: S.W * 1.7, cup: S.cup, tilt: S.tilt + rng.range(-0.1, 0.1), yaw: (k / S.n) * Math.PI * 2 + rng.range(-0.08, 0.08), cIn, cOut, pointed: S.pointed });
      // a second, inner ring for many-petalled species
      if (S.n >= 8) for (let k = 0; k < Math.round(S.n * 0.6); k++) petal(head, { L: S.L * 1.0, W: S.W * 1.5, cup: S.cup, tilt: S.tilt * 0.6, yaw: ((k + 0.5) / Math.round(S.n * 0.6)) * Math.PI * 2, cIn, cOut: mix(cIn, cOut, 0.5) });
      for (let i = g0; i < head.pos.length; i += 3) { head.pos[i] += tip.x; head.pos[i + 1] += tip.y; head.pos[i + 2] += tip.z; }
      // heart: small faceted dome (glowing for moonflowers)
      const heart = lathe([[0.0001, 0.045], [0.03, 0.028], [0.036, 0]], 6); heart.translate(tip.x, tip.y - 0.005, tip.z);
      if (S.droop) { // bell: the corolla hangs, the heart is a pendant stamen
        heart.rotateZ(Math.PI); heart.translate(2 * tip.x, 2 * tip.y - 0.03, 0);
      }
      const hc = colorize(heart, S.heart);
      const out = { grass: merge([tube, stem.geo(), head.geo(), S.glowHeart ? null : hc]) };
      if (S.glowHeart) { const c = hc.attributes.color; for (let i = 0; i < c.count; i++) c.setXYZ(i, c.getX(i) * 2.4, c.getY(i) * 2.4, c.getZ(i) * 2.4); out.glow = hc; }
      glow.pos.length && (out.glow = merge([out.glow, glow.geo()]));
      return out;
    });
  }

  fern(v = 0) {
    return this.shared('fern', v, (rng) => {
      const m = new Mesher(), n = rng.int(6, 9), base = rgb(0x1a4a3a), tip = rgb(rng.pick([0x3aa890, 0x4bb894, 0x2ec8b4]));
      for (let f = 0; f < n; f++) {
        const yaw = (f / n) * Math.PI * 2 + rng.range(-0.25, 0.25), L = rng.range(0.55, 0.95), rise = rng.range(0.5, 0.9);
        const ca = Math.cos(yaw), sa = Math.sin(yaw), segs = 9;
        const spine = (t) => { const r = L * t, y = L * rise * Math.sin(t * Math.PI * 0.75) * (1 - 0.35 * t); return [ca * r, y, sa * r]; };
        for (let i = 1; i < segs; i++) {
          const t = i / segs, p = spine(t), q = spine(t + 1 / segs), c = mix(base, tip, t);
          const lw = 0.13 * Math.sin(Math.PI * (0.15 + 0.85 * t)) * (1 - t * 0.6);
          for (const s of [-1, 1]) { // a leaflet: thin triangle angled forward and slightly down
            const o = [p[0] - sa * s * lw + ca * lw * 0.4, p[1] - lw * 0.25, p[2] + ca * s * lw + sa * lw * 0.4];
            m.tri(p, q, o, c, c, mix(c, tip, 0.5));
          }
          m.tri(spine(t - 1 / segs), p, [p[0], p[1] + 0.01, p[2]], base, c, c); // spine
        }
      }
      return { grass: m.geo() };
    });
  }

  // irregular bush: 3–5 short woody stems, rosettes clustered on them with gaps (never a ball)
  bush(v = 0, palette = 'green') {
    return this.shared('bush-' + palette, v, (rng) => {
      const cols = { green: [0x1f6a5e, 0x2f9a82, 0x4bb894], violet: [0x3f2f7b, 0x5b3a8c, 0x8a4ab8], rose: [0xaf3db6, 0xd05ab8, 0xff8ac8], teal: [0x0b8fa3, 0x2ec8b4, 0x6ae0c8] }[palette];
      const leaves = [], wood = [];
      const H = rng.range(0.7, 1.2), W = rng.range(0.7, 1.2), stems = rng.int(5, 7);
      for (let s = 0; s < stems; s++) {
        const a = rng.range(0, 6.28), r = W * rng.range(0.25, 0.55), h = H * rng.range(0.6, 1);
        const pts = [new Vector3(0, -0.05, 0), new Vector3(Math.cos(a) * r * 0.4, h * 0.5, Math.sin(a) * r * 0.4), new Vector3(Math.cos(a) * r, h, Math.sin(a) * r)];
        wood.push(colorize(taperedTube(pts, 0.035, 0.012, 4), 0x4a3a40));
        const nc = rng.int(9, 13);
        for (let k = 0; k < nc; k++) {
          const t = rng.range(0, 1), p = (t < 0.5 ? pts[0].clone().lerp(pts[1], 0.5 + t) : pts[1].clone().lerp(pts[2], t)), sc = rng.range(0.2, 0.3) * (0.7 + t * 0.4);
          const g = rosette('round', 6, rng, cols);
          g.applyMatrix4(mat(p.x + rng.range(-0.15, 0.15), p.y + rng.range(-0.1, 0.12), p.z + rng.range(-0.15, 0.15), rng.range(0, 6.28), rng.range(-0.5, 0.5), rng.range(-0.5, 0.5), sc, sc, sc));
          leaves.push(g);
        }
      }
      return { wood: merge(wood), leaves: merge(leaves), height: H, radius: W };
    });
  }

  // luminescent mushroom cluster: lathe caps on curved stems, glowing gills under the cap
  mushrooms(v = 0) {
    return this.shared('mushroom', v, (rng) => {
      const body = [], glow = [], n = rng.int(3, 6), hue = rng.pick([0x40e0ff, 0xb070ff, 0xff7ac0, 0x6affd0]);
      for (let k = 0; k < n; k++) {
        const a = rng.range(0, 6.28), d = k ? rng.range(0.06, 0.22) : 0, h = rng.range(0.08, 0.3) * (k ? 1 : 1.4), r = h * rng.range(0.45, 0.8);
        const x = Math.cos(a) * d, z = Math.sin(a) * d;
        const stem = lathe([[r * 0.22, 0], [r * 0.16, h * 0.6], [r * 0.18, h]], 6); colorize(stem, 0xe8dcf0); stem.translate(x, 0, z);
        const cap = lathe([[r * 0.18, h], [r, h + r * 0.12], [r * 0.85, h + r * 0.4], [r * 0.4, h + r * 0.62], [0.0001, h + r * 0.68]], 8); colorize(cap, rng.pick([0x3f2f7b, 0x5b3a8c, 0x223a5a])); cap.translate(x, 0, z);
        const gill = lathe([[r * 0.95, h + r * 0.1], [r * 0.2, h + 0.004]], 8); colorize(gill, new Color(hue).multiplyScalar(2.2)); gill.translate(x, 0, z);
        // spots on the cap glow faintly
        body.push(stem, cap); glow.push(gill);
      }
      return { body: merge(body), glow: merge(glow) };
    });
  }

  // lantern-bulb stalks: thin arching stems ending in a glowing bulb (night garden light)
  bulbs(v = 0) {
    return this.shared('bulb', v, (rng) => {
      const stems = [], glow = [], n = rng.int(3, 5), hue = rng.pick([0xf0a56f, 0x40e0ff, 0xff7ac0]);
      for (let k = 0; k < n; k++) {
        const a = rng.range(0, 6.28), L = rng.range(0.4, 0.9), e = new Vector3(Math.cos(a) * L * 0.35, L, Math.sin(a) * L * 0.35);
        const pts = [new Vector3(0, 0, 0), new Vector3(e.x * 0.2, L * 0.7, e.z * 0.2), e.clone().add(new Vector3(e.x * 0.3, 0.05, e.z * 0.3)), e.clone().add(new Vector3(e.x * 0.45, -0.06, e.z * 0.45))];
        stems.push(colorize(taperedTube(pts, 0.012, 0.006, 3), 0x2a4a44));
        const end = pts[3], bulb = lathe([[0.0001, 0], [0.04, -0.03], [0.05, -0.08], [0.03, -0.12], [0.0001, -0.13]], 6);
        bulb.translate(end.x, end.y, end.z); glow.push(colorize(bulb, new Color(hue).multiplyScalar(2.4)));
      }
      const leaves = new Mesher(); for (let k = 0; k < 5; k++) blade(leaves, { h: rng.range(0.15, 0.3), w: 0.04, bend: 1.1, yaw: rng.range(0, 6.28), cBase: rgb(0x1f4a44), cTip: rgb(0x3aa890) });
      return { grass: merge([...stems, leaves.geo()]), glow: merge(glow) };
    });
  }

  // moss cushion: irregular flattened disc (noise outline), domed, two greens + violet
  moss(v = 0) {
    return this.shared('moss', v, (rng) => {
      const m = new Mesher(), seg = 14, R = rng.range(0.5, 1.0), seed = rng.int(1, 999);
      const rim = Array.from({ length: seg }, (_, i) => { const a = (i / seg) * Math.PI * 2, r = R * (0.65 + 0.45 * (fbm(Math.cos(a) * 1.5, Math.sin(a) * 1.5, { seed, octaves: 2 }) * 0.5 + 0.5)); return [Math.cos(a) * r, 0.0, Math.sin(a) * r]; });
      const mid = rim.map(([x, , z]) => [x * 0.55, 0.06 + rng.range(0, 0.03), z * 0.55]);
      const top = [0, 0.1, 0], cA = rgb(0x2f6a4a), cB = rgb(0x4b9a6a), cC = rgb(0x5a4a7a);
      for (let i = 0; i < seg; i++) {
        const j = (i + 1) % seg, cm = mix(cA, cC, rng.range(0, 0.4));
        m.quad(rim[i], mid[i], mid[j], rim[j], cA, cm, cm, cA); m.tri(mid[i], top, mid[j], cm, cB, cm);
      }
      // the cushion is seen from above: flip if computeVertexNormals made it face down
      const g = m.geo(); if (g.attributes.normal.getY(0) < 0) { const p = g.attributes.position; for (let i = 0; i < p.count; i += 3) { const t = [p.getX(i + 1), p.getY(i + 1), p.getZ(i + 1)]; p.setXYZ(i + 1, p.getX(i + 2), p.getY(i + 2), p.getZ(i + 2)); p.setXYZ(i + 2, ...t); } g.computeVertexNormals(); }
      return { grass: g };
    });
  }

  // ---------------------------------------------------------------- free-form (not instanced)
  // a vine along a polyline (wall, column, branch): woody tube + alternating leaves + rare blossoms
  vine(batch, points, { seed = 1, leafEvery = 0.18, colors = [0x1f6a5e, 0x2f9a82, 0x4bb894], flowers = 0.15 } = {}) {
    const rng = new Rng(seed), pts = points.map((p) => (p.isVector3 ? p : new Vector3(...p)));
    batch.add('bark', colorize(taperedTube(pts, 0.03, 0.012, 4), 0x4a3a40), null, { uv: 'keep' });
    const m = new Mesher(), petals = new Mesher();
    let acc = 0;
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i], b = pts[i + 1], seg = b.clone().sub(a), len = seg.length(); seg.normalize();
      for (let d = (leafEvery - acc); d < len; d += leafEvery) {
        const p = a.clone().addScaledVector(seg, d), side = new Vector3().crossVectors(seg, Math.abs(seg.y) > 0.9 ? new Vector3(1, 0, 0) : UP).normalize().multiplyScalar(rng.chance(0.5) ? 1 : -1);
        const L = rng.range(0.08, 0.14), tip = p.clone().addScaledVector(side, L).add(new Vector3(0, -L * 0.3, 0)), w = seg.clone().multiplyScalar(L * 0.35);
        const c = rgb(rng.pick(colors), rng.range(0.85, 1.1));
        m.quad(p.toArray(), p.clone().add(side.clone().multiplyScalar(L * 0.5)).add(w).toArray(), tip.toArray(), p.clone().add(side.clone().multiplyScalar(L * 0.5)).sub(w).toArray(), mix(c, [0, 0, 0], 0.4), c, c, c);
        if (rng.chance(flowers)) { const p0 = petals.pos.length; for (let k = 0; k < 5; k++) petal(petals, { L: 0.04, W: 0.018, cup: 0.01, tilt: 1.2, yaw: k * 1.2566, cIn: rgb(0xfff0f6), cOut: rgb(0xff8ac8) }); for (let j = p0; j < petals.pos.length; j += 3) { petals.pos[j] += tip.x; petals.pos[j + 1] += tip.y; petals.pos[j + 2] += tip.z; } }
        acc = 0;
      }
      acc = (acc + len) % leafEvery;
    }
    if (m.pos.length) batch.add('leaf', m.geo(), null, { uv: 'keep' });
    if (petals.pos.length) batch.add('leaf', petals.geo(), null, { uv: 'keep' });
  }

  // hanging plants under a ledge: strands of leaves and glowing beads, lengths varied
  hanging(batch, { x, y, z, count = 6, spread = 1.2, len = [0.8, 2.4], seed = 1, glow = 0.3 }) {
    const rng = new Rng(seed), m = new Mesher(), beads = [];
    for (let k = 0; k < count; k++) {
      const sx = x + rng.range(-spread, spread), sz = z + rng.range(-spread, spread) * 0.5, L = rng.range(...len), n = Math.round(L / 0.12), sway = rng.range(-0.2, 0.2);
      for (let i = 0; i < n; i++) {
        const t = i / n, py = y - t * L, px = sx + Math.sin(t * 2.5) * sway * t, side = i % 2 ? 1 : -1, c = rgb(rng.pick([0x2f9a82, 0x4bb894, 0x8a4ab8]), 0.6 + 0.5 * t);
        m.tri([px, py, sz], [px + side * 0.08, py - 0.05, sz + 0.03], [px + side * 0.03, py - 0.14, sz], c);
        m.tri([px, py, sz], [px + side * 0.03, py - 0.14, sz], [px + side * 0.08, py - 0.05, sz + 0.03], c);
      }
      if (rng.chance(glow)) { const b = lathe([[0.0001, 0], [0.03, -0.03], [0.0001, -0.07]], 5); b.translate(sx + Math.sin(2.5) * sway, y - L - 0.02, sz); beads.push(colorize(b, new Color(rng.pick([0x40e0ff, 0xf0a56f, 0xff7ac0])).multiplyScalar(2.4))); }
    }
    batch.add('leaf', m.geo(), null, { uv: 'keep' });
    if (beads.length) batch.add('glow', merge(beads), null, { uv: 'keep' });
  }

  // ---------------------------------------------------------------- placement
  // put one prototype at a point; parts map to materials (grass sways, wood is bark, glow emits)
  place(batch, kind, { x = 0, y = 0, z = 0, ry = null, scale = 1, variant = 0, species = 'starbloom', palette = 'green', tint = 1, rng = null }) {
    const proto = kind === 'flower' ? this.flower(species, variant) : kind === 'bush' ? this.bush(variant, palette) : this[kind](variant);
    const r = rng || new Rng(hashStr(`${x.toFixed(2)},${z.toFixed(2)}`)), m = mat(x, y, z, ry ?? r.range(0, 6.28), 0, 0, scale, scale, scale);
    const key = `f6-${kind}-${kind === 'flower' ? species : kind === 'bush' ? palette : ''}-${variant}`;
    const c = new Color(1, 1, 1).multiplyScalar(tint);
    if (proto.grass) batch.instance(key + '-g', proto.grass, 'grass', m, c);
    if (proto.body) batch.instance(key + '-b', proto.body, 'plain', m, c);
    if (proto.wood) batch.instance(key + '-w', proto.wood, 'bark', m, 0xffffff);
    if (proto.leaves) batch.instance(key + '-l', proto.leaves, 'leaf', m, c);
    if (proto.glow) batch.instance(key + '-e', proto.glow, 'glow', m, 0xffffff);
    return proto;
  }

  // natural grouping: cluster centres, then plants scattered around each with a falloff;
  // species stay together (drifts of one flower, rings of mushrooms near trees, ferns in shade)
  meadow(batch, { x = 0, z = 0, r = 10, heightAt = () => 0, mix: weights = { grass: 6, flower: 2, fern: 1 }, density = 1, accept = () => true, seed = 1, variants = 3, flowers = Object.keys(FLOWER_SPECIES), palettes = ['green', 'violet', 'teal'] }) {
    const rng = new Rng(seed), placed = { total: 0 };
    const clusters = Math.max(1, Math.round(r * r * 0.3 * density));
    for (let c = 0; c < clusters; c++) {
      const a = rng.range(0, 6.28), d = r * Math.sqrt(rng.next()), cx = x + Math.cos(a) * d, cz = z + Math.sin(a) * d;
      const kind = rng.weighted(weights), species = rng.pick(flowers), palette = rng.pick(palettes), v = rng.int(0, variants - 1);
      const n = kind === 'grass' ? rng.int(10, 20) : kind === 'flower' ? rng.int(5, 12) : kind === 'bush' ? rng.int(1, 3) : rng.int(2, 5);
      const spread = kind === 'bush' ? 1.6 : kind === 'grass' ? 1.4 : 1.0;
      for (let i = 0; i < n; i++) {
        const aa = rng.range(0, 6.28), dd = spread * Math.abs(rng.range(-1, 1) * rng.range(0, 1)) * 1.6, px = cx + Math.cos(aa) * dd, pz = cz + Math.sin(aa) * dd;
        if (Math.hypot(px - x, pz - z) > r || !accept(px, pz, kind)) continue;
        this.place(batch, kind, { x: px, y: heightAt(px, pz) - 0.02, z: pz, scale: rng.range(0.75, 1.25), variant: (v + i) % variants, species, palette, tint: rng.range(0.85, 1.1), rng });
        placed[kind] = (placed[kind] || 0) + 1; placed.total++;
      }
    }
    return placed;
  }
}
