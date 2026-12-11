// Phase 06 — organic trees. Each tree is GROWN, not assembled from blobs:
// a wandering trunk with a root flare, recursive branches placed by phyllotaxis
// (golden angle) that bend toward the light or droop, and foliage made of leaf
// rosettes clustered on the twigs (each rosette = 5–7 folded leaves, vertex
// coloured dark at the heart, light at the tips). Families give silhouettes that
// read from far away; leaves, roots and bark furrows give detail up close.
//
// A variant is built once per (family, variant, lod) and INSTANCED: a forest
// costs 2–3 draw calls per variant. lod 'hi' for hero trees and paths, 'lo'
// (fewer, larger rosettes, 4-sided branches, one level less) for masses.
//
//   const t = wb.trees.place(batch, { family: 'willow', x, z, y, variant: 1 });
//   wb.trees.forest(batch, { points, families: { broad: 2, slender: 1 }, heightAt });
import { Vector3, BufferGeometry, Float32BufferAttribute, Color, Quaternion, Matrix4 } from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { Rng } from '../core/rng.js';
import { mat } from '../core/geometry.js';

// height in metres; branches[l] = children per branch at level l; len[l] = child length / parent length;
// up: gravitropism (+ toward the sky, - droop); spread: branching angle (rad); leaf: rosette shape
export const TREE_FAMILIES = {
  broad: { height: [8, 10], trunkR: 0.34, trunkLen: 0.42, levels: 3, branches: [0, 6, 4, 3], len: [1, 0.62, 0.55, 0.5], spread: 0.95, up: 0.22, wander: 0.22,
    leaf: { shape: 'round', size: 0.62, per: 7, colors: [0x1f7a6e, 0x2f9a82, 0x4bb894] }, bark: 0x5a4648, roots: 5 },
  slender: { height: [10, 13], trunkR: 0.22, trunkLen: 0.2, levels: 2, branches: [0, 12, 3], len: [1, 0.26, 0.5], spread: 0.55, up: 0.75, wander: 0.12,
    leaf: { shape: 'narrow', size: 0.5, per: 6, colors: [0x1a6a6a, 0x228a7a, 0x3aa890] }, bark: 0x5a4a44, roots: 3 },
  willow: { height: [7, 9], trunkR: 0.38, trunkLen: 0.45, levels: 2, branches: [0, 7, 4], len: [1, 0.6, 0.5], spread: 1.05, up: 0.1, wander: 0.25, droop: true,
    leaf: { shape: 'strand', size: 0.4, per: 3, colors: [0x2ea898, 0x5ad0b8, 0x7ae0c8] }, bark: 0x4e4448, roots: 6 },
  blossom: { height: [6, 8], trunkR: 0.26, trunkLen: 0.38, levels: 3, branches: [0, 5, 4, 3], len: [1, 0.66, 0.55, 0.45], spread: 1.1, up: 0.3, wander: 0.3,
    leaf: { shape: 'petal', size: 0.55, per: 7, colors: [0xff8ac8, 0xffb8dc, 0xe0508e, 0xfff0f6] }, bark: 0x5e4452, roots: 4 },
  crystal: { height: [6, 8], trunkR: 0.24, trunkLen: 0.5, levels: 2, branches: [0, 5, 3], len: [1, 0.55, 0.5], spread: 0.8, up: 0.45, wander: 0.05, angular: true,
    leaf: { shape: 'crystal', size: 0.5, per: 3, colors: [0x40e0ff, 0xb070ff, 0xff7ac0] }, bark: 0x3a3450, roots: 4 },
  biolum: { height: [7, 9], trunkR: 0.3, trunkLen: 0.45, levels: 3, branches: [0, 5, 3, 3], len: [1, 0.6, 0.55, 0.45], spread: 1.0, up: 0.05, wander: 0.3,
    leaf: { shape: 'round', size: 0.6, per: 5, colors: [0x1a2a5a, 0x223a6a, 0x2a4a7a] }, pods: true, bark: 0x2e2a40, roots: 5 },
  dead: { height: [6, 8], trunkR: 0.3, trunkLen: 0.4, levels: 3, branches: [0, 4, 3, 3], len: [1, 0.6, 0.55, 0.5], spread: 0.9, up: 0.15, wander: 0.45,
    leaf: null, bark: 0x6a6060, roots: 5 },
  monumental: { height: [16, 19], trunkR: 1.0, trunkLen: 0.36, levels: 3, branches: [0, 7, 4, 3], len: [1, 0.6, 0.52, 0.5], spread: 1.05, up: 0.18, wander: 0.2,
    leaf: { shape: 'round', size: 0.95, per: 7, colors: [0x7a3a9a, 0x9a4ab8, 0xc070d8, 0xff8ac8] }, pods: true, bark: 0x4a3a44, roots: 9 },
  spiral: { height: [7, 9], trunkR: 0.28, trunkLen: 0.7, levels: 2, branches: [0, 6, 3], len: [1, 0.45, 0.5], spread: 1.25, up: -0.1, wander: 0.1, helix: true,
    leaf: { shape: 'narrow', size: 0.45, per: 3, colors: [0x8a4ab8, 0x5b3a8c, 0x2ec8b4] }, pods: true, bark: 0x3e3050, roots: 4 },
};

const UP = new Vector3(0, 1, 0), _q = new Quaternion(), _m = new Matrix4();
const hashStr = (s) => { let h = 2166136261; for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return h >>> 0; };

// tube along points with one radius per point; parallel-transported frames (no twisting);
// vertex colour: bark darker in the furrows of the base, lighter on young wood
function branchTube(pts, radii, radial, base, young) {
  const pos = [], nor = [], col = [], idx = [];
  const T = new Vector3(), N = new Vector3(), B = new Vector3(), v = new Vector3(), c = new Color();
  for (let i = 0; i < pts.length; i++) {
    const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)];
    const t0 = T.clone(); T.subVectors(b, a).normalize();
    if (i === 0) { N.crossVectors(Math.abs(T.y) > 0.9 ? new Vector3(1, 0, 0) : UP, T).normalize(); }
    else { _q.setFromUnitVectors(t0, T); N.applyQuaternion(_q).normalize(); }
    B.crossVectors(T, N);
    const k = i / (pts.length - 1);
    c.set(base).lerp(new Color(young), k * k * 0.6);
    for (let j = 0; j <= radial; j++) {
      const ang = (j / radial) * Math.PI * 2;
      // furrowed bark: radius modulated around the circumference (stronger on thick wood)
      const furrow = 1 + (radii[i] > 0.12 ? 0.07 * Math.sin(ang * 5 + i * 0.7) : 0);
      v.copy(N).multiplyScalar(Math.cos(ang)).addScaledVector(B, Math.sin(ang));
      const r = radii[i] * furrow;
      pos.push(pts[i].x + v.x * r, pts[i].y + v.y * r, pts[i].z + v.z * r); nor.push(v.x, v.y, v.z);
      const sh = 0.82 + 0.18 * Math.sin(ang * 5 + i * 0.7);
      col.push(c.r * sh, c.g * sh, c.b * sh);
    }
  }
  for (let i = 0; i < pts.length - 1; i++) for (let j = 0; j < radial; j++) {
    const a = i * (radial + 1) + j, b = a + radial + 1;
    idx.push(a, b, a + 1, b, b + 1, a + 1);
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new Float32BufferAttribute(nor, 3));
  g.setAttribute('color', new Float32BufferAttribute(col, 3)); g.setIndex(idx);
  return g;
}

// a rosette of K folded leaves around +Y (the twig axis), local size ~1
export function rosette(shape, K, rng, colors) {
  const pos = [], col = [];
  const cBase = new Color(colors[0]).multiplyScalar(0.55);
  for (let k = 0; k < K; k++) {
    const yaw = (k / K) * Math.PI * 2 + rng.range(-0.3, 0.3), pitch = rng.range(0.35, 1.0);
    const L = shape === 'narrow' ? rng.range(0.7, 1.0) : rng.range(0.55, 0.8), W = shape === 'narrow' ? 0.11 : shape === 'petal' ? 0.24 : 0.2;
    const tip = new Color(rng.pick(colors)).multiplyScalar(rng.range(0.9, 1.15));
    // leaf in its own frame: x across, z along, y up; midrib folded upward
    const P = [[0, 0, 0], [-W, 0.02, L * 0.45], [0, 0.07, L * 0.5], [0, 0.02, L], [W, 0.02, L * 0.45]];
    const ca = Math.cos(yaw), sa = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch);
    const tr = ([x, y, z]) => { const y1 = y * cp + z * sp, z1 = -y * sp + z * cp; return [x * ca + z1 * sa, y1 + 0.05, -x * sa + z1 * ca]; };
    const Q = P.map(tr);
    const tri = (a, b, c2, ca2, cb, cc) => { pos.push(...Q[a], ...Q[b], ...Q[c2]); col.push(...ca2, ...cb, ...cc); };
    const cb = [cBase.r, cBase.g, cBase.b], ct = [tip.r, tip.g, tip.b], cm = [(cBase.r + tip.r) / 2, (cBase.g + tip.g) / 2, (cBase.b + tip.b) / 2];
    tri(0, 1, 2, cb, cm, cm); tri(0, 2, 4, cb, cm, cm); tri(1, 3, 2, cm, ct, cm); tri(2, 3, 4, cm, ct, cm);
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(pos, 3)); g.setAttribute('color', new Float32BufferAttribute(col, 3));
  g.computeVertexNormals();
  // foliage normals point outward from the rosette centre (soft, volumetric shading instead of facets)
  const p = g.attributes.position, n = g.attributes.normal;
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i) + 0.25, z = p.getZ(i), l = Math.hypot(x, y, z) || 1; n.setXYZ(i, (n.getX(i) * 0.3 + x / l * 0.7), (n.getY(i) * 0.3 + y / l * 0.7), (n.getZ(i) * 0.3 + z / l * 0.7)); }
  return g;
}

// a hanging strand of small leaves (willow), length L downward from origin with a slight sway curve
function strand(L, rng, colors) {
  const pos = [], col = [], n = Math.max(4, Math.round(L / 0.16));
  const bend = rng.range(-0.25, 0.25);
  for (let i = 0; i < n; i++) {
    const t = i / n, y = -t * L, x = Math.sin(t * 2.2) * bend * t, side = i % 2 ? 1 : -1;
    const c = new Color(colors[Math.min(colors.length - 1, Math.floor(t * colors.length))]).multiplyScalar(0.7 + 0.4 * t);
    const w = 0.09 * (1 - t * 0.4), l = 0.2;
    const a = [x, y, 0], b = [x + side * w, y - l * 0.4, side * 0.03], d = [x + side * w * 0.35, y - l, 0];
    pos.push(...a, ...b, ...d, ...a, ...d, ...b); for (let k = 0; k < 6; k++) col.push(c.r, c.g, c.b);
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(pos, 3)); g.setAttribute('color', new Float32BufferAttribute(col, 3));
  g.computeVertexNormals();
  return g;
}

// crystal cluster: 3–5 hexagonal prisms with pointed tips (emissive)
function crystalCluster(rng, colors, s) {
  const parts = [];
  const n = rng.int(3, 5);
  for (let k = 0; k < n; k++) {
    const h = s * rng.range(0.6, 1.4), r = s * rng.range(0.08, 0.14), pos = [], col = [];
    const c = new Color(rng.pick(colors)).multiplyScalar(rng.range(1.1, 1.8));
    const ring = (y, rr) => Array.from({ length: 6 }, (_, j) => [Math.cos(j * Math.PI / 3) * rr, y, Math.sin(j * Math.PI / 3) * rr]);
    const r0 = ring(0, r), r1 = ring(h * 0.75, r), tip = [0, h, 0];
    for (let j = 0; j < 6; j++) { const a = r0[j], b = r0[(j + 1) % 6], cc = r1[(j + 1) % 6], d = r1[j]; pos.push(...a, ...b, ...cc, ...a, ...cc, ...d, ...d, ...cc, ...tip); }
    for (let k2 = 0; k2 < pos.length / 3; k2++) col.push(c.r, c.g, c.b);
    const g = new BufferGeometry(); g.setAttribute('position', new Float32BufferAttribute(pos, 3)); g.setAttribute('color', new Float32BufferAttribute(col, 3)); g.computeVertexNormals();
    g.applyMatrix4(mat(rng.range(-0.1, 0.1) * s, 0, rng.range(-0.1, 0.1) * s, rng.range(0, 6), rng.range(-0.6, 0.6), rng.range(-0.6, 0.6)));
    parts.push(g);
  }
  const m = mergeGeometries(parts); parts.forEach((g) => g.dispose()); return m;
}

function pod(s, color) { // glowing hanging fruit: stalk-less teardrop
  const pos = [], col = [], seg = 6, rings = [[0, 0.02], [0.45, 0.13], [0.8, 0.16], [1.0, 0.1], [1.15, 0.0]].map(([y, r]) => [-y * s, r * s]);
  const c = new Color(color);
  for (let i = 0; i < rings.length - 1; i++) for (let j = 0; j < seg; j++) {
    const a0 = (j / seg) * Math.PI * 2, a1 = ((j + 1) / seg) * Math.PI * 2;
    const P = (r, a) => [Math.cos(a) * r[1], r[0], Math.sin(a) * r[1]];
    const p00 = P(rings[i], a0), p01 = P(rings[i], a1), p10 = P(rings[i + 1], a0), p11 = P(rings[i + 1], a1);
    pos.push(...p00, ...p10, ...p01, ...p01, ...p10, ...p11);
  }
  for (let k = 0; k < pos.length / 3; k++) col.push(c.r, c.g, c.b);
  const g = new BufferGeometry(); g.setAttribute('position', new Float32BufferAttribute(pos, 3)); g.setAttribute('color', new Float32BufferAttribute(col, 3)); g.computeVertexNormals();
  return g;
}

export class TreeGenerator {
  constructor(builder) { this.b = builder; }

  // build one variant: { wood, leaves, glow, height, crown, trunkR, stats }
  variant(family, v = 0, lod = 'hi') {
    return this.b.shared(`tree6-${family}-${v}-${lod}`, () => this.grow(family, v, lod));
  }

  grow(family, v, lod) {
    const F = TREE_FAMILIES[family]; if (!F) throw new Error(`TreeGenerator : famille inconnue « ${family} »`);
    const rng = new Rng(hashStr(`${family}:${v}`)), hi = lod === 'hi';
    const H = rng.range(...F.height), wood = [], leafPts = [], glow = [], tips = [];
    const radial = (r) => (hi ? (r > 0.25 ? 9 : r > 0.08 ? 6 : 4) : (r > 0.25 ? 6 : 4));
    const levels = hi ? F.levels : Math.max(1, F.levels - 1);

    // grow one branch from p along d; returns its polyline and radii
    const grow = (p0, d0, length, r0, level, phase) => {
      const segs = level === 0 ? (hi ? 9 : 6) : level === 1 ? (hi ? 6 : 4) : 3;
      const pts = [p0.clone()], radii = [r0], d = d0.clone(), p = p0.clone();
      const rEnd = level === 0 ? r0 * 0.42 : r0 * 0.3;
      for (let i = 1; i <= segs; i++) {
        const t = i / segs;
        if (F.helix && level === 0) d.applyAxisAngle(UP, 0.55).add(new Vector3(0, 0.9, 0)).normalize();
        if (!F.angular || i % 2 === 0) d.add(new Vector3(rng.range(-1, 1), rng.range(-0.4, 0.6), rng.range(-1, 1)).multiplyScalar(F.wander * (level === 0 ? 0.5 : 1)));
        const grav = F.droop && level >= 1 ? -0.35 * t * t * level : F.up * (level === 0 ? 0.6 : 0.35);
        d.y += grav; d.normalize();
        p.addScaledVector(d, length / segs); pts.push(p.clone());
        radii.push(r0 + (rEnd - r0) * Math.pow(t, 0.8));
      }
      wood.push(branchTube(pts, radii, radial(r0), F.bark, new Color(F.bark).offsetHSL(0, 0, 0.12).getHex()));
      if (level < levels) {
        const n = F.branches[level + 1] + (hi ? 0 : -1);
        for (let k = 0; k < n; k++) {
          // phyllotaxis: golden angle around the parent axis, children start in the upper part of the parent
          const t = level === 0 ? F.trunkLen + (1 - F.trunkLen) * ((k + 0.5) / n) : 0.35 + 0.6 * ((k + 0.5) / n);
          const i = Math.min(pts.length - 2, Math.floor(t * (pts.length - 1)));
          const axis = pts[i + 1].clone().sub(pts[i]).normalize();
          const side = new Vector3().crossVectors(axis, Math.abs(axis.y) > 0.9 ? new Vector3(1, 0, 0) : UP).normalize();
          side.applyAxisAngle(axis, phase + k * 2.39996);
          const cd = axis.clone().multiplyScalar(Math.cos(F.spread)).addScaledVector(side, Math.sin(F.spread)).normalize();
          const len = length * F.len[level + 1] * rng.range(0.8, 1.15) * (level === 0 ? (1.2 - 0.5 * t) : 1);
          grow(pts[i], cd, len, Math.max(0.025, radii[i] * 0.62), level + 1, rng.range(0, 6.28));
        }
      }
      if (level >= levels - 1 && level > 0) tips.push({ p: pts[pts.length - 1], d: d.clone(), mid: pts[Math.floor(pts.length / 2)], level });
      return pts;
    };

    const trunkDir = new Vector3(rng.range(-0.08, 0.08), 1, rng.range(-0.08, 0.08)).normalize();
    const trunk = grow(new Vector3(0, -0.2, 0), trunkDir, H * (F.leaf ? 0.75 : 0.85), F.trunkR, 0, rng.range(0, 6.28));

    // root flare: roots leave the trunk, dive, then crawl on the ground
    for (let k = 0; k < (hi ? F.roots : Math.ceil(F.roots / 2)); k++) {
      const a = (k / F.roots) * Math.PI * 2 + rng.range(-0.3, 0.3), L = F.trunkR * rng.range(3.5, 6.5);
      const pts = [], radii = [];
      for (let i = 0; i <= 5; i++) {
        const t = i / 5, r = F.trunkR * (0.15 + t * 0.95) + t * t * L * 0.6;
        pts.push(new Vector3(Math.cos(a + t * 0.3) * r, F.trunkR * 1.2 * (1 - t) * (1 - t) - 0.05 - t * 0.12, Math.sin(a + t * 0.3) * r));
        radii.push(F.trunkR * (0.55 - 0.5 * t));
      }
      wood.push(branchTube(pts, radii, hi ? 6 : 4, new Color(F.bark).multiplyScalar(0.85).getHex(), F.bark));
    }

    // foliage
    const leaves = [];
    if (F.leaf) {
      const L = F.leaf, rosK = L.shape === 'narrow' ? 7 : 6;
      const proto = rosette(L.shape === 'strand' ? 'narrow' : L.shape === 'crystal' ? 'round' : L.shape, rosK, rng, L.colors);
      const per = hi ? L.per : Math.max(1, Math.ceil(L.per / 2));
      for (const tip of tips) {
        if (L.shape === 'crystal') { const c = crystalCluster(rng, L.colors, L.size * 1.4); c.translate(tip.p.x, tip.p.y, tip.p.z); glow.push(c); continue; }
        if (L.shape === 'strand') { // willow: curtains of strands hanging from the drooping twigs
          for (let k = 0; k < (hi ? 7 : 3); k++) {
            const s = strand(rng.range(1.6, 3.4) * (hi ? 1 : 1.2), rng, L.colors);
            const at = tip.mid.clone().lerp(tip.p, rng.range(0.3, 1));
            s.applyMatrix4(mat(at.x + rng.range(-0.2, 0.2), at.y, at.z + rng.range(-0.2, 0.2), rng.range(0, 6.28)));
            leaves.push(s);
          }
        }
        for (let k = 0; k < per; k++) {
          const g = proto.clone(), s = L.size * rng.range(0.75, 1.3) * (hi ? 1 : 1.55);
          const at = tip.p.clone().lerp(tip.mid, rng.range(0, 0.55)).add(new Vector3(rng.range(-1, 1), rng.range(-0.4, 0.8), rng.range(-1, 1)).multiplyScalar(L.size * 0.6));
          _q.setFromUnitVectors(UP, tip.d.clone().lerp(UP, 0.5).normalize());
          _m.compose(at, _q, new Vector3(s, s, s)); g.applyMatrix4(mat(0, 0, 0, rng.range(0, 6.28))); g.applyMatrix4(_m);
          leaves.push(g);
        }
        if (F.pods && rng.chance(hi ? 0.45 : 0.3)) { // glowing pods hanging under the twigs
          const pd = pod(rng.range(0.18, 0.3) * (family === 'monumental' ? 1.6 : 1), rng.pick([0x40e0ff, 0xffb347, 0xff7ac0]));
          const c = pd.attributes.color; for (let i = 0; i < c.count; i++) c.setXYZ(i, c.getX(i) * 2.2, c.getY(i) * 2.2, c.getZ(i) * 2.2);
          pd.translate(tip.p.x, tip.p.y - 0.15, tip.p.z); glow.push(pd);
        }
      }
      proto.dispose();
    } else { // dead tree: a few glowing moth-lights or nothing; twig ends only
      for (const tip of tips) if (rng.chance(0.12)) { const pd = pod(0.12, 0xffb347); pd.translate(tip.p.x, tip.p.y, tip.p.z); glow.push(pd); }
    }

    const merge = (list) => { if (!list.length) return null; const nonIdx = list.map((g) => (g.index ? g.toNonIndexed() : g)); const m = mergeGeometries(nonIdx); list.forEach((g) => g.dispose()); nonIdx.forEach((g) => g.dispose()); return m; };
    const out = { wood: merge(wood), leaves: merge(leaves), glow: merge(glow), height: H, trunkR: F.trunkR, family };
    out.crown = Math.max(...tips.map((t) => Math.hypot(t.p.x, t.p.z)), 1);
    out.tris = ['wood', 'leaves', 'glow'].reduce((s, k) => s + (out[k] ? out[k].attributes.position.count / 3 : 0), 0) | 0;
    for (const k of ['wood', 'leaves', 'glow']) if (out[k]) out[k].computeBoundingSphere();
    out.dispose = () => { out.wood?.dispose(); out.leaves?.dispose(); out.glow?.dispose(); };
    return out;
  }

  // place one tree (instanced); returns the variant (height, trunk radius for colliders)
  place(batch, { family = 'broad', x = 0, z = 0, y = 0, ry = null, scale = 1, variant = 0, lod = 'hi', tint = 1 }) {
    const t = this.variant(family, variant, lod), rng = new Rng(hashStr(`${x.toFixed(2)},${z.toFixed(2)}`));
    const m = mat(x, y, z, ry ?? rng.range(0, 6.28), 0, 0, scale, scale, scale);
    const key = `t6-${family}-${variant}-${lod}`;
    batch.instance(key + '-w', t.wood, 'bark', m, 0xffffff);
    if (t.leaves) batch.instance(key + '-l', t.leaves, 'leaf', m, new Color(1, 1, 1).multiplyScalar(tint * rng.range(0.88, 1.12)));
    if (t.glow) batch.instance(key + '-g', t.glow, 'glow', m, 0xffffff);
    return t;
  }

  // a forest: families weighted, variants cycled, scale varied, lod chosen by the caller (near paths: 'hi')
  forest(batch, { points, families = { broad: 1 }, heightAt = () => 0, variants = 3, lod = () => 'lo', seed = 1 }) {
    const rng = new Rng(seed), placed = [];
    for (const [x, z, s = 1] of points) {
      const family = typeof families === 'function' ? families(x, z) : rng.weighted(families);
      const v = rng.int(0, variants - 1), sc = s * rng.range(0.8, 1.15);
      const t = this.place(batch, { family, x, z, y: heightAt(x, z) - 0.1, scale: sc, variant: v, lod: lod(x, z), tint: rng.range(0.85, 1.1) });
      placed.push({ x, z, r: t.trunkR * sc, family });
    }
    return placed;
  }
}
