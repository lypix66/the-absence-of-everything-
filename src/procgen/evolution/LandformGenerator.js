// Phase 06 — landforms: ground, cliffs, floating islands, rivers and FED waterfalls.
//
//   ground(batch, { bounds, step, heightAt, colorAt?, keep? })       vertex-coloured heightfield
//   cliff(batch, { path, closed, top, bottom, side, seed })          stratified wall with fractures,
//                                                                    overhanging lip, cavities, ledges
//   underside(batch, { outline, y, depth, seed })                    layered tapering underside of a
//                                                                    floating landmass (strata, lumps, tail)
//   island(batch, { x, y, z, r, depth, seed })                       a 3D floating island: irregular
//                                                                    outline, natural top, worked underside,
//                                                                    hanging roots; returns topAt() + lips
//   riverCarve(path, width, depth, bank)                             (x,z) → depth to subtract from terrain
//   river(batch, { path, width, surfaceAt })                         water ribbon with flow uv
//   waterfall(batch, { lip, dir, width, bottom, strands, seed })     multi-strand falling sheets that follow
//                                                                    a ballistic curve, lip foam, plunge
//                                                                    foam, mist; returns { impact }
//   pool(batch, { x, y, z, r })                                      round water surface with rim foam
//
// Nothing here is a flat disc, a cone or a single plane: every shape is a displaced grid whose
// displacement encodes geology (strata bands, fractures, cavities) and whose vertex colours carry
// the bands, the moss on top and darker hollows (baked ambient occlusion).
import { Vector3, BufferGeometry, Float32BufferAttribute, PlaneGeometry, Color } from 'three';
import { Rng, fbm } from '../core/rng.js';
import { taperedTube, ico, mat } from '../core/geometry.js';
import { noise3 } from '../core/rng.js';

const smooth = (e0, e1, x) => { const t = Math.min(1, Math.max(0, (x - e0) / (e1 - e0))); return t * t * (3 - 2 * t); };
const lerp = (a, b, t) => a + (b - a) * t;
export const STRATA = [0xcab0a0, 0x9a7a90, 0xd8b890, 0x7a6a88, 0xb89a8a, 0x6a5a78]; // sand, violet-grey, ochre, slate
const C = (h) => new Color(h);

// resample a polyline every ~step metres (keeps corners), optionally closed
export function resample(path, step, closed = false) {
  const pts = closed ? [...path, path[0]] : path, out = [];
  for (let i = 0; i < pts.length - 1; i++) {
    const [ax, az] = pts[i], [bx, bz] = pts[i + 1], n = Math.max(1, Math.round(Math.hypot(bx - ax, bz - az) / step));
    for (let k = 0; k < n; k++) out.push([lerp(ax, bx, k / n), lerp(az, bz, k / n)]);
  }
  if (!closed) out.push(pts[pts.length - 1]);
  return out;
}
export function distToPolyline(path, x, z) {
  let best = Infinity, at = 0, acc = 0, bestS = 0;
  for (let i = 0; i < path.length - 1; i++) {
    const [ax, az] = path[i], [bx, bz] = path[i + 1], vx = bx - ax, vz = bz - az, l2 = vx * vx + vz * vz || 1, l = Math.sqrt(l2);
    const t = Math.max(0, Math.min(1, ((x - ax) * vx + (z - az) * vz) / l2)), d = Math.hypot(ax + vx * t - x, az + vz * t - z);
    if (d < best) { best = d; bestS = acc + t * l; at = i; }
    acc += l;
  }
  return { d: best, s: bestS, i: at };
}

function geo(pos, col, idx, uv) {
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(pos, 3)); g.setAttribute('color', new Float32BufferAttribute(col, 3));
  if (uv) g.setAttribute('uv', new Float32BufferAttribute(uv, 2));
  if (idx) g.setIndex(idx); g.computeVertexNormals(); return g;
}
// grid of rows × cols (row-major), optionally wrapping columns
function gridIndex(rows, cols, wrap, flip = false) {
  const idx = [], cc = wrap ? cols : cols - 1;
  for (let r = 0; r < rows - 1; r++) for (let c = 0; c < cc; c++) {
    const c1 = (c + 1) % cols, a = r * cols + c, b = r * cols + c1, d = (r + 1) * cols + c, e = (r + 1) * cols + c1;
    if (flip) idx.push(a, b, d, b, e, d); else idx.push(a, d, b, b, d, e);
  }
  return idx;
}

// flip every triangle if the mesh's normals disagree with the expected outward direction
function orient(g, expect) {
  g.computeVertexNormals();
  const p = g.attributes.position, n = g.attributes.normal; let dot = 0;
  for (let i = 0; i < p.count; i += 7) { const e = expect(p.getX(i), p.getY(i), p.getZ(i), i); if (e) dot += n.getX(i) * e[0] + n.getY(i) * e[1] + n.getZ(i) * e[2]; }
  if (dot < 0) { const idx = g.index.array; for (let i = 0; i < idx.length; i += 3) { const t = idx[i + 1]; idx[i + 1] = idx[i + 2]; idx[i + 2] = t; } g.index.needsUpdate = true; g.computeVertexNormals(); }
  return g;
}
const centroid = (poly) => poly.reduce((s, [x, z]) => [s[0] + x / poly.length, s[1] + z / poly.length], [0, 0]);
const signedArea = (poly) => { let a = 0; for (let i = 0; i < poly.length; i++) { const [x0, z0] = poly[i], [x1, z1] = poly[(i + 1) % poly.length]; a += x0 * z1 - x1 * z0; } return a / 2; };

export class LandformGenerator {
  constructor(builder) { this.b = builder; }

  // ------------------------------------------------------------------ ground
  // heightfield from heightAt; colour from slope / height / noise unless colorAt is given;
  // keep(x,z) drops triangles outside the landmass (no slab beyond the cliffs)
  ground(batch, { bounds, step = 1.2, heightAt, colorAt = null, keep = null, snap = null, seed = 17, palette = {}, wear = null }) {
    const { x0, z0, x1, z1 } = bounds;
    const g = new PlaneGeometry(x1 - x0, z1 - z0, Math.round((x1 - x0) / step), Math.round((z1 - z0) / step)).rotateX(-Math.PI / 2).translate((x0 + x1) / 2, 0, (z0 + z1) / 2);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) { const x = p.getX(i) + (fbm(p.getX(i) * 0.7, p.getZ(i) * 0.7, { seed, octaves: 1 }) * step * 0.3), z = p.getZ(i) + (fbm(p.getZ(i) * 0.7, p.getX(i) * 0.7, { seed: seed + 1, octaves: 1 }) * step * 0.3); if (snap) { const q = snap(x, z); if (q) { p.setXYZ(i, q[0], heightAt(q[0], q[1]), q[1]); continue; } } p.setXYZ(i, x, heightAt(x, z), z); }
    g.computeVertexNormals();
    const P = { grass: 0x3f7a5e, lush: 0x2f6a56, dry: 0x6a7a5a, violet: 0x5a4a7a, soil: 0x5a4a50, rock: 0x7a6a80, ...palette };
    const n = g.attributes.normal, cc = new Color(), col = new Float32Array(p.count * 3), cG = C(P.grass), cL = C(P.lush), cD = C(P.dry), cV = C(P.violet), cS = C(P.soil), cR = C(P.rock), cT = C(P.teal ?? 0x1f5a62), cW = C(P.worn ?? 0x9a7660);
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), z = p.getZ(i), y = p.getY(i), slope = 1 - n.getY(i);
      if (colorAt) { cc.set(colorAt(x, z, y, slope)); }
      else {
        const v = fbm(x * 0.09, z * 0.09, { seed: seed + 3, octaves: 3 }) * 0.5 + 0.5, w = fbm(x * 0.4, z * 0.4, { seed: seed + 4, octaves: 2 }) * 0.5 + 0.5;
        cc.copy(cG).lerp(cL, smooth(0.35, 0.75, v)).lerp(cD, smooth(0.6, 0.9, w) * 0.4).lerp(cV, smooth(2, 6, y) * 0.35)
          .lerp(cS, smooth(0.12, 0.3, slope) * 0.8).lerp(cR, smooth(0.32, 0.6, slope));
        // large palette patches (violet heather, deep teal clover) so the ground is never one flat tint
        const pv = fbm(x * 0.045 + 7, z * 0.045, { seed: seed + 5, octaves: 2 }) * 0.5 + 0.5, pt = fbm(x * 0.06, z * 0.06 - 3, { seed: seed + 6, octaves: 2 }) * 0.5 + 0.5;
        cc.lerp(cV, smooth(0.55, 0.75, pv) * 0.8).lerp(cT, smooth(0.58, 0.78, pt) * 0.7);
        // worn soil: trodden halo around paths (optional wear(x, z) → 0..1), so paths fade into the grass
        if (wear) cc.lerp(cW, wear(x, z) * (0.7 + 0.25 * w));
        cc.multiplyScalar(0.7 + w * 0.5);
      }
      col.set([cc.r, cc.g, cc.b], i * 3);
    }
    g.setAttribute('color', new Float32BufferAttribute(col, 3));
    if (keep) {
      const idx = g.index.array, out = [], ok = new Uint8Array(p.count);
      for (let i = 0; i < p.count; i++) ok[i] = keep(p.getX(i), p.getZ(i)) ? 1 : 0;
      for (let i = 0; i < idx.length; i += 3) if (ok[idx[i]] && ok[idx[i + 1]] && ok[idx[i + 2]]) out.push(idx[i], idx[i + 1], idx[i + 2]);
      g.setIndex(out);
    }
    g.deleteAttribute('uv');
    batch.add('ground', g, null, { uv: 'keep' });
    return g;
  }

  // ------------------------------------------------------------------ cliff
  // path: [[x,z]...]; top: number | (x,z)=>y; bottom: number; side: +1 / -1 picks the outward normal
  // (auto for closed paths: away from the centroid). Returns ledges [{x,y,z,nx,nz}] for planting.
  cliff(batch, { path, closed = false, top = 10, bottom = 0, side = 1, seed = 7, uStep = 1.1, vStep = 0.75, overhang = 0.9, cavities = 3, fractures = 0.18, bands = STRATA, mossTop = true, blocks = 0, dip = 0, calm = [], bandAmp = 1.5 }) {
    const rng = new Rng(seed), P = resample(path, uStep, closed), N = P.length;
    // counter-clockwise in (x, z): (tz, -tx) already points outward
    if (closed) side = signedArea(P) > 0 ? 1 : -1;
    const topAt = typeof top === 'function' ? top : () => top;
    // per-column normal (averaged segment normals)
    const nrm = P.map((_, i) => {
      const a = P[closed ? (i - 1 + N) % N : Math.max(0, i - 1)], b = P[closed ? (i + 1) % N : Math.min(N - 1, i + 1)];
      const tx = b[0] - a[0], tz = b[1] - a[1], l = Math.hypot(tx, tz) || 1; return [(tz / l) * side, (-tx / l) * side];
    });
    const H = Math.max(...P.map(([x, z]) => topAt(x, z))) - bottom, rows = Math.max(4, Math.round(H / vStep) + 1);
    // geology: band thicknesses, offsets; fractures (u positions); cavities (u, v, radius, depth)
    const bandT = [], bandO = []; let acc = 0; while (acc < H + 4) { const t = rng.range(0.7, 2.2); bandT.push(acc); bandO.push(rng.range(-0.55, 0.45)); acc += t; }
    const fr = []; for (let i = 0; i < N; i++) if (rng.chance(fractures / 2)) fr.push({ u: i, w: rng.range(0.6, 1.4), d: rng.range(0.5, 1.4), v0: rng.range(0, 0.5), v1: rng.range(0.5, 1) });
    const cav = []; for (let k = 0; k < cavities; k++) cav.push({ u: rng.range(0, N), v: rng.range(0.25, 0.8), r: rng.range(1.2, 2.6), d: rng.range(1.0, 2.0) });
    const bandOf = (dy) => { let b = 0; while (b + 1 < bandT.length && bandT[b + 1] <= dy) b++; return b; };
    // blocks (phase 06 review: "pancake stack"): the wall is cut into irregular blocks, a few metres wide,
    // each with its own setback, how far down it reaches, and a groove at its joints. Strata dip along the
    // wall instead of running level. blocks = strength (0 = off), dip = metres of strata undulation.
    const blk = []; if (blocks > 0) { for (let i = 0; i < N;) { const w = rng.int(3, 8); blk.push({ i0: i, i1: Math.min(N, i + w), o: rng.range(-1.3, 1.0) * blocks, vEnd: rng.range(0.45, 1.0), lean: rng.range(-0.25, 0.25) }); i += w; } }
    const blockAt = (i) => { for (const b of blk) if (i >= b.i0 && i < b.i1) return b; return null; };
    const pos = [], col = [], cc = new Color(), ledges = [];
    for (let r = 0; r < rows; r++) {
      const v = r / (rows - 1);
      for (let i = 0; i < N; i++) {
        const [x, z] = P[i], [nx, nz] = nrm[i], yt = topAt(x, z), y = lerp(yt, bottom, v), dy = yt - y;
        const wob = fbm(i * 0.13, y * 0.18, { seed: seed + 2, octaves: 3 });
        const dipY = dip ? fbm(i * uStep * 0.025, 3.3, { seed: seed + 9, octaves: 2 }) * dip : 0;
        const b = bandOf(dy + wob * 0.35 + dipY), bt = bandT[b], bh = (bandT[b + 1] ?? bt + 2) - bt, inBand = (dy - bt) / bh;
        // strata: each band has its own setback; its top edge is bevelled (a ledge), its base recessed
        let d = (bandO[b] + (blocks ? 0.45 * fbm(i * uStep * 0.06, b * 1.7, { seed: seed + 4, octaves: 1 }) : 0)) * bandAmp + (blocks ? 0.06 : 0.18) * Math.sin(inBand * Math.PI) - 0.45 * smooth(0.82, 0.97, inBand) + 0.25 * smooth(0, 0.08, inBand) + wob * 0.7;
        // overhanging lip under the top edge, the face below steps back
        d += overhang * smooth(0, 0.6, dy) * (1 - smooth(0.6, 2.4, dy)) - 0.4 * smooth(2, 5, dy);
        const calmK = calm.length ? Math.min(...calm.map(([qx, qz]) => smooth(3, 7, Math.hypot(x - qx, z - qz)))) : 1;
        if (blocks && calmK > 0) { const bk = blockAt(i); if (bk) {
          const j = Math.min(i - bk.i0, bk.i1 - 1 - i), joint = Math.exp(-(j * j) / 0.5);
          d += calmK * ((bk.o + bk.lean * v * 4) * smooth(0.3, 1.2, dy) * (v < bk.vEnd ? 1 : 1 - smooth(bk.vEnd, bk.vEnd + 0.1, v)) - 0.55 * blocks * joint * smooth(0.4, 1.5, dy));
        } }
        if (r === 0) d = 0; // top row sits exactly on the terrain edge
        for (const f of fr) { const k = Math.exp(-(((i - f.u) / f.w) ** 2)); if (v > f.v0 && v < f.v1) d -= f.d * k * smooth(f.v0, f.v0 + 0.08, v) * (1 - smooth(f.v1 - 0.08, f.v1, v)); }
        let hollow = 0; for (const c of cav) { const du = (i - c.u) * uStep, dv = (v - c.v) * H, k = Math.exp(-(du * du + dv * dv) / (c.r * c.r)); hollow = Math.max(hollow, k); d -= c.d * k; }
        pos.push(x + nx * d, y, z + nz * d);
        // colour: band colour, darker in hollows and fractures, moss/grass spilling over the top
        cc.set(bands[b % bands.length]).multiplyScalar(0.85 + 0.25 * (wob * 0.5 + 0.5));
        cc.multiplyScalar(1 - 0.55 * hollow - 0.25 * smooth(0, -0.6, d - bandO[b]));
        if (mossTop) cc.lerp(C(0x3f7a5e), (1 - smooth(0.2, 1.2 + wob, dy)) * 0.85);
        col.push(cc.r, cc.g, cc.b);
        if (r > 0 && r < rows - 2 && inBand < 0.12 && rng.chance(0.03)) ledges.push({ x: x + nx * (d + 0.2), y, z: z + nz * (d + 0.2), nx, nz });
      }
    }
    const g = geo(pos, col, gridIndex(rows, N, closed, side < 0));
    // faces point away from the rock: compare with the column normals (row 1 and below)
    orient(g, (x, y, z, i) => (i >= N ? [nrm[i % N][0], 0, nrm[i % N][1]] : null));
    batch.add('strata', g, null, { uv: 'keep' });
    return { ledges, rows, cols: N };
  }

  // ------------------------------------------------------------------ underside of a floating mass
  // outline at height y; layered rings shrink downward with stepped strata and lumps, ending in a
  // tail (or several); returns hanging points for roots and vines
  underside(batch, { outline, y = 0, depth = 10, seed = 11, bands = STRATA, step = 1.4, tails = 1, mossTop = true, inset = 1, taper = 1.25, lumps = 0.18, stepped = true, ridges = 0 }) {
    const rng = new Rng(seed), P = resample(outline, step, true), N = P.length, [cx, cz] = centroid(P);
    const rows = Math.max(8, Math.round(depth / 0.9)), pos = [], col = [], cc = new Color(), hang = [];
    const steps = []; let a = 0; while (a < 1) { steps.push(a); a += rng.range(0.08, 0.16); }
    const tail = [cx + rng.range(-0.2, 0.2) * depth, cz + rng.range(-0.2, 0.2) * depth];
    for (let r = 0; r < rows; r++) {
      const t = r / (rows - 1);
      // stepped taper: within each stratum the wall is near-vertical, then it steps inward
      let s = 0; while (s + 1 < steps.length && steps[s + 1] <= t) s++;
      const st = steps[s], sn = steps[s + 1] ?? 1, k = (t - st) / (sn - st);
      const shrink = stepped ? (st + (sn - st) * smooth(0.55, 1, k)) : t, rf = Math.pow(1 - shrink, taper) * inset;
      for (let i = 0; i < N; i++) {
        const [x, z] = P[i], ang = Math.atan2(z - cz, x - cx), lump = fbm(Math.cos(ang) * 2 + t * 3, Math.sin(ang) * 2 + t * 1.5, { seed, octaves: 3 });
        // ridges: vertical buttresses and gullies (noise stretched along the height), so the underside reads
        // as an inverted mountain and not as stacked rings
        const rid = ridges ? fbm(ang * 11, t * 0.9, { seed: seed + 3, octaves: 2 }) * ridges : 0;
        // the top ring stays under the cliff (lumps and ridges grow from 0 there: no flange sticking out)
        const f = Math.max(0.02, rf * (1 + (lump * lumps * (1 - t * 0.5) + rid) * (stepped ? 1 : smooth(0, 0.18, t))));
        const bx = lerp(tail[0], cx, 1 - t * t), bz = lerp(tail[1], cz, 1 - t * t); // centre drifts toward the tail
        const yy = y - depth * Math.pow(t, 0.9) - (t > 0.97 ? 0 : 0) + lump * 0.4 * t;
        pos.push(bx + (x - cx) * f, r === 0 ? y : yy, bz + (z - cz) * f);
        cc.set(bands[(s + (lump > 0.3 ? 1 : 0)) % bands.length]).multiplyScalar((0.7 + 0.3 * (lump * 0.5 + 0.5)) * (1 - 0.35 * t) * (k > 0.6 ? 0.82 : 1));
        if (mossTop) { if (r === 0) cc.lerp(C(0x3f7a5e), 0.7); else if (r === 1) cc.lerp(C(0x5a4a50), 0.6); } // under a cliff the strata simply continue
        col.push(cc.r, cc.g, cc.b);
        if (r > 0 && r < rows * 0.5 && k > 0.7 && rng.chance(0.06)) hang.push(new Vector3(bx + (x - cx) * f * 0.97, yy, bz + (z - cz) * f * 0.97));
      }
    }
    const tip = pos.length / 3; pos.push(tail[0], y - depth - rng.range(1, 3), tail[1]); cc.set(bands[0]).multiplyScalar(0.45); col.push(cc.r, cc.g, cc.b);
    const idx = gridIndex(rows, N, true, signedArea(P) < 0);
    const last = (rows - 1) * N; for (let i = 0; i < N; i++) { const a2 = last + i, b2 = last + ((i + 1) % N); if (signedArea(P) < 0) idx.push(a2, b2, tip); else idx.push(a2, tip, b2); }
    const ug = geo(pos, col, idx);
    orient(ug, (px, py, pz) => [px - cx, -0.3, pz - cz]); // outward and down
    batch.add('strata', ug, null, { uv: 'keep' });
    return { hang, tip: new Vector3(tail[0], y - depth, tail[1]) };
  }

  // hanging roots: wandering tapered tubes that drop and curl
  roots(batch, points, { seed = 3, len = [1.5, 4] } = {}) {
    const rng = new Rng(seed);
    for (const p of points) {
      const L = rng.range(...len), pts = [p.clone()], d = new Vector3(rng.range(-0.3, 0.3), -1, rng.range(-0.3, 0.3)).normalize();
      for (let i = 1; i <= 5; i++) { d.add(new Vector3(rng.range(-0.35, 0.35), 0, rng.range(-0.35, 0.35))).normalize(); d.y = Math.min(d.y, -0.6); d.normalize(); pts.push(pts[i - 1].clone().addScaledVector(d, L / 5)); }
      const g = taperedTube(pts, rng.range(0.06, 0.14), 0.015, 4); g.deleteAttribute('uv');
      const c = new Float32Array(g.attributes.position.count * 3); const cc = C(0x4a3a44); for (let i = 0; i < c.length; i += 3) c.set([cc.r, cc.g, cc.b], i);
      g.setAttribute('color', new Float32BufferAttribute(c, 3));
      batch.add('bark', g, null, { uv: 'keep' });
    }
  }

  // ------------------------------------------------------------------ floating island
  // irregular outline; a top surface with soil rim and a hollow for the spring; worked underside;
  // returns { outline, topAt(x,z), spring, lip, hang, rim }
  island(batch, { x = 0, y = 0, z = 0, r = 8, depth = 12, seed = 11, spring = true, bands = STRATA, lipAngle = null }) {
    const rng = new Rng(seed), seg = Math.max(28, Math.round(r * 5)), outline = [];
    for (let i = 0; i < seg; i++) {
      const a = (i / seg) * Math.PI * 2, k = 0.72 + 0.38 * (fbm(Math.cos(a) * 1.3, Math.sin(a) * 1.3, { seed, octaves: 3 }) * 0.5 + 0.5) + 0.08 * Math.sin(a * 3 + seed);
      outline.push([x + Math.cos(a) * r * k, z + Math.sin(a) * r * k * 0.85]);
    }
    const radiusAt = (a) => { const i = ((a / (Math.PI * 2)) * seg + seg) % seg, i0 = Math.floor(i), t = i - i0, p0 = outline[i0], p1 = outline[(i0 + 1) % seg]; return Math.hypot(lerp(p0[0], p1[0], t) - x, lerp(p0[1], p1[1], t) - z); };
    // the spring sits in a shallow hollow off-centre; the lip is where its stream leaves the island
    const sa = lipAngle ?? rng.range(0, 6.28), springP = [x + Math.cos(sa) * r * 0.25, z + Math.sin(sa) * r * 0.25];
    const la = lipAngle ?? sa + rng.range(-0.3, 0.3), lipR = radiusAt(la), lipP = [x + Math.cos(la) * lipR, z + Math.sin(la) * lipR];
    const channel = [springP, [lerp(springP[0], lipP[0], 0.5) + rng.range(-0.6, 0.6), lerp(springP[1], lipP[1], 0.5) + rng.range(-0.6, 0.6)], lipP];
    const topAt = (px, pz) => {
      const a = Math.atan2(pz - z, px - x), R = radiusAt(a), d = Math.hypot(px - x, pz - z) / R;
      let h = 1.4 * (1 - d * d) + fbm(px * 0.25, pz * 0.25, { seed: seed + 5, octaves: 3 }) * 0.7 - smooth(0.82, 1.0, d) * 0.9;
      if (spring) { const s = Math.hypot(px - springP[0], pz - springP[1]); h -= 0.7 * (1 - smooth(0.8, 2.0, s)); const ch = distToPolyline(channel, px, pz).d; h -= 0.45 * (1 - smooth(0.4, 1.1, ch)); }
      return y + h;
    };
    // top: radial rings (centre fan) from the outline inward
    const rings = Math.max(6, Math.round(r / 1.1)), pos = [], col = [], cc = new Color(), idx = [];
    pos.push(x, topAt(x, z), z); cc.set(0x3f7a5e); col.push(cc.r, cc.g, cc.b);
    for (let k = 1; k <= rings; k++) {
      const f = k / rings;
      for (let i = 0; i < seg; i++) {
        const [ox, oz] = outline[i], px = lerp(x, ox, f), pz = lerp(z, oz, f), py = k === rings ? y : topAt(px, pz);
        pos.push(px, py, pz);
        const w = fbm(px * 0.5, pz * 0.5, { seed: seed + 9, octaves: 2 }) * 0.5 + 0.5;
        cc.set(0x3f7a5e).lerp(C(0x2f6a56), w).lerp(C(0x5a4a7a), smooth(0.4, 1, w) * 0.3).lerp(C(0x5a4a50), smooth(0.8, 1, f) * 0.85);
        col.push(cc.r, cc.g, cc.b);
      }
    }
    const ccw = signedArea(outline) > 0;
    for (let i = 0; i < seg; i++) { const a = 1 + i, b = 1 + ((i + 1) % seg); if (ccw) idx.push(0, b, a); else idx.push(0, a, b); }
    for (let k = 1; k < rings; k++) for (let i = 0; i < seg; i++) {
      const a = 1 + (k - 1) * seg + i, b = 1 + (k - 1) * seg + ((i + 1) % seg), c = a + seg, d = b + seg;
      if (ccw) idx.push(a, b, c, b, d, c); else idx.push(a, c, b, b, c, d);
    }
    batch.add('ground', geo(pos, col, idx), null, { uv: 'keep' });
    const u = this.underside(batch, { outline, y, depth, seed: seed + 1, bands, step: Math.min(1.4, r / 7) });
    // a single taper reads as a cone: two or three secondary masses grow out of the flanks at
    // different heights, each with its own strata and tail, so the silhouette becomes a cluster
    const hang = [...u.hang], lobes = 2 + (rng.next() < 0.5 ? 1 : 0);
    for (let k = 0; k < lobes; k++) {
      const a = la + Math.PI * (0.55 + (k * 2) / (lobes + 1)) + rng.range(-0.3, 0.3), off = r * rng.range(0.24, 0.34), sc = rng.range(0.4, 0.5);
      const cx2 = x + Math.cos(a) * off, cz2 = z + Math.sin(a) * off * 0.85, y2 = y - depth * rng.range(0.2, 0.32);
      const sub = outline.map(([ox, oz]) => [cx2 + (ox - x) * sc, cz2 + (oz - z) * sc]);
      const v = this.underside(batch, { outline: sub, y: y2, depth: depth * rng.range(0.45, 0.68), seed: seed + 11 + k, bands, step: Math.min(1.0, r / 9), mossTop: false });
      hang.push(...v.hang);
    }
    return { outline, topAt, spring: springP, lip: lipP, lipDir: [Math.cos(la), Math.sin(la)], channel, hang, tip: u.tip, r, y };
  }


  // ------------------------------------------------------------------ boulders
  // a boulder variant: noisy sphere cut by 3–5 fracture planes (flat facets), flattened base,
  // stratified vertex colour; instanced (material 'strata')
  boulder(v = 0) {
    return this.b.shared('boulder6-' + v, () => {
      const rng = new Rng(9100 + v * 31), g = ico(1, 3).toNonIndexed(), p = g.attributes.position, n = new Vector3();
      const planes = Array.from({ length: rng.int(3, 5) }, () => ({ n: new Vector3(rng.range(-1, 1), rng.range(-0.3, 1), rng.range(-1, 1)).normalize(), d: rng.range(0.6, 0.85) }));
      const sy = rng.range(0.55, 0.85), sx = rng.range(0.9, 1.3);
      for (let i = 0; i < p.count; i++) {
        n.set(p.getX(i), p.getY(i), p.getZ(i));
        n.multiplyScalar(1 + 0.22 * (noise3(n.x * 1.6 + v, n.y * 1.6, n.z * 1.6, 7)));
        for (const pl of planes) { const k = n.dot(pl.n) - pl.d; if (k > 0) n.addScaledVector(pl.n, -k); }
        n.y = Math.max(n.y, -0.35);
        p.setXYZ(i, n.x * sx, (n.y + 0.35) * sy, n.z);
      }
      g.computeVertexNormals();
      const col = new Float32Array(p.count * 3), c = new Color();
      for (let i = 0; i < p.count; i++) { const y = p.getY(i); c.set(STRATA[(Math.floor(y * 3.2 + v) % 4 + 4) % 4]).multiplyScalar(0.8 + 0.2 * Math.sin(y * 9)); col.set([c.r, c.g, c.b], i * 3); }
      g.setAttribute('color', new Float32BufferAttribute(col, 3)); g.deleteAttribute('uv');
      return g;
    });
  }
  boulders(batch, { points, heightAt = () => 0, size = [0.6, 1.6], seed = 5, variants = 5, cluster = true }) {
    const rng = new Rng(seed), out = [];
    for (const [x, z] of points) {
      const put = (px, pz, s) => { const v = rng.int(0, variants - 1); batch.instance('boulder6-' + v, this.boulder(v), 'strata', mat(px, heightAt(px, pz) - s * 0.15, pz, rng.range(0, 6.28), rng.range(-0.12, 0.12), rng.range(-0.12, 0.12), s, s, s), 0xffffff); out.push({ x: px, z: pz, r: s * 0.9 }); };
      const s = rng.range(...size); put(x, z, s);
      if (cluster) for (let k = rng.int(1, 4); k > 0; k--) { const a = rng.range(0, 6.28), d = s * rng.range(1.0, 1.8); put(x + Math.cos(a) * d, z + Math.sin(a) * d, s * rng.range(0.25, 0.55)); }
    }
    return out;
  }

  // ------------------------------------------------------------------ water
  // carve: depth below the terrain for a river bed with sloped banks
  riverCarve(path, width, depth, bank = 2.5) {
    return (x, z) => { const { d } = distToPolyline(path, x, z); return depth * (1 - smooth(width / 2 - 0.4, width / 2 + bank, d)); };
  }
  // flowing ribbon (uv.x across, uv.y metres along), heights from surfaceAt(s, x, z)
  river(batch, { path, width = 3, surfaceAt, step = 0.8, mat = 'water6' }) {
    const P = resample(path, step), pos = [], uv = [], col = [], idx = []; let along = 0;
    for (let i = 0; i < P.length; i++) {
      const [x, z] = P[i], [ax, az] = P[Math.max(0, i - 1)], [bx, bz] = P[Math.min(P.length - 1, i + 1)], l = Math.hypot(bx - ax, bz - az) || 1, tx = (bx - ax) / l, tz = (bz - az) / l;
      if (i) along += Math.hypot(x - P[i - 1][0], z - P[i - 1][1]);
      const w = width * (1 + 0.15 * Math.sin(along * 0.21)), y = surfaceAt(along, x, z);
      for (const s of [-1, 1]) { pos.push(x - tz * w / 2 * s, y, z + tx * w / 2 * s); uv.push(s < 0 ? 0 : 1, along); col.push(1, 1, 1); }
    }
    for (let i = 0; i < P.length - 1; i++) { const a = i * 2; idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); }
    const g = geo(pos, col, idx, uv);
    if (g.attributes.normal.getY(0) < 0) { g.setIndex(idx.map((_, k) => idx[k - (k % 3) + [0, 2, 1][k % 3]])); g.computeVertexNormals(); }
    batch.add(mat, g, null, { uv: 'keep' });
    return { length: along };
  }
  pool(batch, { x, y, z, r = 3, seg = 28, rings = 4 }) {
    const pos = [], uv = [], col = [], idx = [];
    for (let k = 0; k <= rings; k++) for (let i = 0; i <= seg; i++) {
      const f = k / rings, a = (i / seg) * Math.PI * 2, rr = r * f * (1 + 0.08 * Math.sin(a * 3 + x));
      pos.push(x + Math.cos(a) * rr, y, z + Math.sin(a) * rr); uv.push(0.5 + 0.5 * f, a * r * 0.5); col.push(1, 1, 1);
    }
    for (let k = 0; k < rings; k++) for (let i = 0; i < seg; i++) { const a = k * (seg + 1) + i, b = a + 1, c = a + seg + 1, d = c + 1; idx.push(a, c, b, b, c, d); }
    batch.add('water6', geo(pos, col, idx, uv), null, { uv: 'keep' });
  }

  // a fed waterfall: several sheets leave the lip along a ballistic curve and fall to `bottom`;
  // foam on the lip, foam ring and mist at the impact. Returns { impact: Vector3 }.
  waterfall(batch, { lip, dir = [1, 0], width = 2, bottom = 0, strands = 4, speed = 3.2, seed = 3, mist = true }) {
    const rng = new Rng(seed), L = new Vector3(...lip), D = new Vector3(dir[0], 0, dir[1]).normalize(), S = new Vector3(-D.z, 0, D.x);
    const g = 9.8, drop = L.y - bottom; let impact = null;
    for (let s = 0; s < strands; s++) {
      const off = (strands === 1 ? 0 : (s / (strands - 1) - 0.5)) * width * 0.8 + rng.range(-0.15, 0.15), w = (width / strands) * rng.range(1.4, 2.2), v0 = speed * rng.range(0.85, 1.25);
      const pos = [], uv = [], col = [], idx = []; let along = 0, prev = null, k = 0;
      for (let t = 0; ; t += 0.05) {
        const h = v0 * t, fall = 0.5 * g * t * t, y = L.y - fall;
        const c = L.clone().addScaledVector(S, off + Math.sin(t * 3 + s) * 0.05).addScaledVector(D, h); c.y = Math.max(bottom, y);
        if (prev) along += c.distanceTo(prev); prev = c;
        const ww = w * (1 + 0.35 * Math.min(1, fall / drop)) * (1 + 0.1 * Math.sin(along * 1.3 + s));
        // cross-section: a half-tube bulging forward (5 vertices), not a flat ribbon: the fall has volume
        const bulge = ww * 0.32 * (1 + 0.5 * Math.min(1, fall / drop));
        for (let j = 0; j < 5; j++) { const th = (j / 4 - 0.5) * Math.PI, sx = Math.sin(th) * ww / 2, dz = Math.cos(th) * bulge; pos.push(c.x + S.x * sx + D.x * dz, c.y, c.z + S.z * sx + D.z * dz); uv.push(j / 4, along); col.push(1, 1, 1); }
        if (k) { const a = (k - 1) * 5; for (let j = 0; j < 4; j++) idx.push(a + j, a + j + 5, a + j + 1, a + j + 1, a + j + 5, a + j + 6); }
        k++;
        if (y <= bottom) { impact = impact || c.clone(); break; }
        if (t > 8) break;
      }
      batch.add('cascade', geo(pos, col, idx, uv), null, { uv: 'keep' });
    }
    // back veil: one wide sheet a little behind the strands (slower, so it trails), gives the fall depth
    { const pos = [], uv = [], col = [], idx = []; let along = 0, prev = null, k = 0; const v0 = speed * 0.7;
      for (let t = 0; t < 8; t += 0.06) {
        const fall = 0.5 * g * t * t, c = L.clone().addScaledVector(D, v0 * t - 0.12); c.y = Math.max(bottom, L.y - fall);
        if (prev) along += c.distanceTo(prev); prev = c; const ww = width * (1.05 + 0.3 * Math.min(1, fall / drop));
        for (const sd of [-1, 1]) { pos.push(c.x + S.x * ww / 2 * sd, c.y, c.z + S.z * ww / 2 * sd); uv.push(sd < 0 ? 0 : 1, along * 0.7 + 3.1); col.push(1, 1, 1); }
        if (k) { const a = (k - 1) * 2; idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); }
        k++; if (c.y <= bottom) break;
      }
      batch.add('cascade', geo(pos, col, idx, uv), null, { uv: 'keep' }); }
    // lip foam: a short glowing white crest across the lip
    const crest = [];
    for (let i = 0; i <= 8; i++) { const p = L.clone().addScaledVector(S, (i / 8 - 0.5) * width * 1.05); crest.push(p); }
    const cg = taperedTube(crest, 0.09, 0.09, 4); cg.deleteAttribute('uv'); const cc = new Float32Array(cg.attributes.position.count * 3).fill(1.35); cg.setAttribute('color', new Float32BufferAttribute(cc, 3));
    batch.add('glow', cg, null, { uv: 'keep' });
    // impact: foam ring of lumps + mist puffs (soft additive billboards are added by the caller via 'mist')
    if (impact) {
      const lumps = [];
      // foam: two rings of white mounds (inner tall, outer low and wide) where the fall hits
      for (let i = 0; i < 14; i++) { const a = (i / 14) * Math.PI * 2, rr = width * 0.45 * rng.range(0.5, 1.0); lumps.push([impact.x + Math.cos(a) * rr, impact.z + Math.sin(a) * rr, rng.range(0.4, 0.75) * Math.min(1.4, width / 2)]); }
      for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2 + 0.2, rr = width * 0.9 * rng.range(0.8, 1.2); lumps.push([impact.x + Math.cos(a) * rr, impact.z + Math.sin(a) * rr, rng.range(0.3, 0.55)]); }
      // foam is lit by the scene (not emissive): it follows the ambience and never outshines the fall at night
      // (AD v4). Mounds are low, irregular and multi-lobed: no crown of hard spikes.
      for (const [fx, fz, s] of lumps) {
        const pos = [], col = [], idx = [], n = 9, ax = fx + rng.range(-0.3, 0.3) * s, az = fz + rng.range(-0.3, 0.3) * s;
        for (let i = 0; i <= n; i++) { const a = (i / n) * Math.PI * 2, rr = s * 1.3 * rng.range(0.75, 1.15); pos.push(fx + Math.cos(a) * rr, impact.y + 0.28, fz + Math.sin(a) * rr); col.push(0.72, 0.76, 0.82); }
        for (let i = 0; i < n; i++) { const a = ((i + 0.5) / n) * Math.PI * 2, rr = s * 0.65 * rng.range(0.7, 1.1); pos.push(fx + Math.cos(a) * rr, impact.y + 0.3 + s * rng.range(0.18, 0.3), fz + Math.sin(a) * rr); col.push(0.82, 0.86, 0.9); }
        const top = pos.length / 3; pos.push(ax, impact.y + 0.3 + s * rng.range(0.3, 0.4), az); col.push(0.9, 0.93, 0.96);
        for (let i = 0; i < n; i++) { const m = n + 1 + i, m2 = n + 1 + ((i + 1) % n); idx.push(i, m, i + 1, i + 1, m, m2, m, top, m2); }
        batch.add('plain', geo(pos, col, idx), null, { uv: 'keep' });
      }
      if (mist) this.mist(batch, { x: impact.x, y: impact.y, z: impact.z, r: width * 1.3, n: 12, seed });
    }
    return { impact };
  }
  // mist: crossed soft quads (material 'mist' fades them radially and drifts them)
  mist(batch, { x, y, z, r = 2, n = 6, seed = 1 }) {
    const rng = new Rng(seed + 77), pos = [], uv = [], col = [], idx = [];
    for (let k = 0; k < n; k++) {
      const cx = x + rng.range(-r, r) * 0.6, cz = z + rng.range(-r, r) * 0.6, cy = y + rng.range(0.4, 1.6), s = rng.range(0.8, 1.6) * r * 0.6, a = rng.range(0, 3.14);
      for (const ang of [a, a + Math.PI / 2]) {
        const dx = Math.cos(ang) * s, dz = Math.sin(ang) * s, b = pos.length / 3;
        pos.push(cx - dx, cy - s * 0.6, cz - dz, cx + dx, cy - s * 0.6, cz + dz, cx + dx, cy + s * 0.6, cz + dz, cx - dx, cy + s * 0.6, cz - dz);
        uv.push(0, 0, 1, 0, 1, 1, 0, 1); for (let i = 0; i < 4; i++) col.push(1, 1, 1);
        idx.push(b, b + 1, b + 2, b, b + 2, b + 3);
      }
    }
    batch.add('mist', geo(pos, col, idx, uv), null, { uv: 'keep' });
  }
}
