// Builds the Quartier de la Veille from plan.js with the procedural generators
// (src/procgen) and the studio collision world (src/production/world).
// Returns render groups split by area (so frustum culling works), the collision
// world (Player interface), light emitters, building records, zones, timings.
// No game state here: District.js wires this into the engine.
import { Group, Vector3, Matrix4, Color, PlaneGeometry, CircleGeometry, RingGeometry, Float32BufferAttribute } from 'three';
import { WorldBuilder } from '../../procgen/index.js';
import { box, cyl, lathe, mat, archWall, archFrame, gableRoof, ribbon, roughen, sphere, taperedTube as tube0 } from '../../procgen/core/geometry.js';
import { PALETTE } from '../../procgen/core/MaterialLibrary.js';
import { fbm } from '../../procgen/core/rng.js';
import { segments, frameAt, offsetPath } from '../../procgen/generators/StreetGenerator.js';
import { CollisionWorld } from '../../production/world/CollisionWorld.js';
import * as PLAN from './plan.js';

const SIDE_DIR = { west: [-1, 0], east: [1, 0], north: [0, -1], south: [0, 1] };
const smooth = (e0, e1, x) => { const t = Math.min(1, Math.max(0, (x - e0) / (e1 - e0))); return t * t * (3 - 2 * t); };

export function insidePolygon(poly, x, z) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, zi] = poly[i], [xj, zj] = poly[j];
    if ((zi > z) !== (zj > z) && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) inside = !inside;
  }
  return inside;
}
export function distToPoly(poly, x, z) {
  let best = Infinity;
  for (let i = 0; i < poly.length - 1; i++) {
    const [ax, az] = poly[i], [bx, bz] = poly[i + 1], vx = bx - ax, vz = bz - az, l2 = vx * vx + vz * vz || 1;
    const t = Math.max(0, Math.min(1, ((x - ax) * vx + (z - az) * vz) / l2));
    best = Math.min(best, Math.hypot(ax + vx * t - x, az + vz * t - z));
  }
  return best;
}

// where a building stands on a street: front-middle point, facing, frame
export function streetPlacement(streetId, side, s, width) {
  const st = PLAN.STREETS[streetId], segs = segments(st.path), f = frameAt(segs, s);
  const [dx, dz] = SIDE_DIR[side], sign = Math.sign(f.nx * dx + f.nz * dz) || 1;
  const setback = st.width / 2 + st.sidewalk + 0.25;
  const x = f.x + f.nx * sign * setback, z = f.z + f.nz * sign * setback;
  return { x, z, ry: Math.atan2(-f.nx * sign, -f.nz * sign), frame: f, sign, width };
}
const faceRy = (x, z, [fx, fz]) => Math.atan2(fx - x, fz - z);

// zone lookup (first match wins), shared with tests
export function zoneAt(x, z) {
  for (const Z of PLAN.ZONES) {
    if (Z.kind === 'circle' && Math.hypot(x - Z.x, z - Z.z) <= Z.r) return Z.id;
    if (Z.kind === 'rect' && x >= Z.x0 && x <= Z.x1 && z >= Z.z0 && z <= Z.z1) return Z.id;
    if (Z.kind === 'path') { const p = PLAN.STREETS[Z.street].path; if (distToPoly(p, x, z) <= Z.r) return Z.id; }
  }
  return insidePolygon(PLAN.PLATEAU, x, z) ? 'outskirts' : 'void';
}

export function buildDistrict({ quality = 'medium' } = {}) {
  const T = { start: performance.now() }, mark = (k) => { T[k] = performance.now(); };
  const wb = new WorldBuilder({ seed: PLAN.SEED, quality });
  const col = new CollisionWorld({ killY: -30 });
  const root = new Group(); root.name = 'quartier-de-la-veille';
  const emitters = [], buildings = [], animated = [];
  let vegStats = null;
  // one batch per area: each becomes its own set of meshes, culled separately
  const areas = {};
  const batch = (k) => (areas[k] ||= wb.batch());
  const lowQ = quality === 'low';

  // ------------------------------------------------------------------ ground
  const townMask = (x, z) => {
    let m = 0;
    m = Math.max(m, 1 - smooth(PLAN.PLAZA.r + 10, PLAN.PLAZA.r + 18, Math.hypot(x, z)));
    for (const st of Object.values(PLAN.STREETS)) m = Math.max(m, 1 - smooth(st.width / 2 + 11, st.width / 2 + 17, distToPoly(st.path, x, z)));
    m = Math.max(m, 1 - smooth(PLAN.BELVEDERE.r + 2, PLAN.BELVEDERE.r + 8, Math.hypot(x - PLAN.BELVEDERE.x, z - PLAN.BELVEDERE.z)));
    m = Math.max(m, 1 - smooth(10, 15, Math.hypot(x - PLAN.GARDEN.x, z - PLAN.GARDEN.z)));
    if (x > PLAN.QUAYS.west.x0 - 6 && x < PLAN.QUAYS.east.x1 + 6 && z > PLAN.QUAYS.z0 - 6 && z < PLAN.QUAYS.z1 + 6) m = 1;
    return m;
  };
  const C = PLAN.CANAL;
  const heightAt = (x, z) => {
    if (!insidePolygon(PLAN.PLATEAU, x, z)) return -7;
    if (x > C.x0 && x < C.x1 && z > C.z0) return C.bed;
    const edge = smooth(0, 6, distToPoly(PLAN.PLATEAU, x, z)); // rolls down to the cliff lip
    const wild = 0.45 + fbm(x * 0.045, z * 0.045, { seed: 5, octaves: 3 }) * 1.2 + Math.max(0, fbm(x * 0.02, z * 0.02, { seed: 9 })) * 3.2;
    const k = townMask(x, z);
    return (wild * (1 - k) - 0.04 * k) * edge - (1 - edge) * 0.6;
  };
  {
    const x0 = -72, x1 = 76, z0 = -46, z1 = 66, step = lowQ ? 1.6 : 1.1;
    const g = new PlaneGeometry(x1 - x0, z1 - z0, Math.round((x1 - x0) / step), Math.round((z1 - z0) / step)).rotateX(-Math.PI / 2).translate((x0 + x1) / 2, 0, (z0 + z1) / 2);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) p.setY(i, heightAt(p.getX(i), p.getZ(i)));
    g.computeVertexNormals();
    const n = g.attributes.normal, cc = new Color(), colA = new Float32Array(p.count * 3);
    const grass = new Color(0x3f6e5a), moss = new Color(0x2f5a52), violet = new Color(0x5a4a7a), rock = new Color(0x6a5a70), packed = new Color(0x6e5a68);
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), z = p.getZ(i), y = p.getY(i), slope = 1 - n.getY(i), v = fbm(x * 0.21, z * 0.21, { seed: 17, octaves: 2 }) * 0.5 + 0.5;
      cc.copy(grass).lerp(moss, v * 0.6).lerp(violet, smooth(0.9, 2.2, y) * 0.7).lerp(packed, townMask(x, z) * 0.55).lerp(rock, Math.min(1, slope * 2.6));
      cc.multiplyScalar(0.82 + v * 0.3); colA.set([cc.r, cc.g, cc.b], i * 3);
    }
    g.setAttribute('color', new Float32BufferAttribute(colA, 3));
    // keep only triangles touching the plateau (no slab floating outside the cliffs)
    const idx = g.index.array, keep = [];
    const ins = new Uint8Array(p.count); for (let i = 0; i < p.count; i++) ins[i] = insidePolygon(PLAN.PLATEAU, p.getX(i), p.getZ(i)) ? 1 : 0;
    for (let i = 0; i < idx.length; i += 3) if (ins[idx[i]] || ins[idx[i + 1]] || ins[idx[i + 2]]) keep.push(idx[i], idx[i + 1], idx[i + 2]);
    g.setIndex(keep);
    batch('ground').add('plain', g, null, { uv: 'keep' });
    col.addHeightfield(heightAt, { x0, z0, x1, z1 }, 'terrain');
  }
  mark('terrain');

  // cliffs along the plateau outline (the floating rock), and its underside
  wb.terrain.cliff({ path: PLAN.PLATEAU, height: 18, depth: 6, y: -23, seed: 7 }, batch('cliffs'));
  {
    const prof = []; for (let k = 0; k <= 8; k++) { const t = k / 8; prof.push([64 * (1 - t ** 1.5) * (0.96 + 0.06 * Math.sin(k * 2.3)), -22 - 46 * t]); }
    const under = roughen(lathe(prof.reverse(), 28), 2.2, 0.08, 3);
    under.scale(1.05, 1, 0.82);
    batch('cliffs').add('rock', under, mat(3, 0, 10), { color: 0x8a6a8a, uvScale: 0.12 });
  }
  // invisible edge: the player never falls off the plateau (except where water does)
  for (let i = 0; i < PLAN.PLATEAU.length - 1; i++) {
    const [ax, az] = PLAN.PLATEAU[i], [bx, bz] = PLAN.PLATEAU[i + 1], len = Math.hypot(bx - ax, bz - az);
    col.addBox({ x: (ax + bx) / 2, y: -10, z: (az + bz) / 2, hx: 1.2, hy: 30, hz: len / 2 + 1.2, ry: Math.atan2(bx - ax, bz - az), walkable: false, tag: 'edge' });
  }
  mark('cliffs');

  // ------------------------------------------------------------------ streets
  for (const [id, st] of Object.entries(PLAN.STREETS)) {
    const b = batch(id === 'main' ? 'main' : id);
    const path = st.path;
    b.add('cobble', ribbon(path, st.width, { y: 0.012 }), null, { color: id === 'main' ? 0xf0e4f0 : 0xe0d0e4 });
    const segs = segments(path);
    for (const sg of segs) {
      col.addBox({ x: (sg.ax + sg.bx) / 2, y: 0.006, z: (sg.az + sg.bz) / 2, hx: st.width / 2, hy: 0.006, hz: sg.len / 2 + 0.3, ry: Math.atan2(sg.tx, sg.tz), solid: false, tag: 'street' });
    }
    if (st.sidewalk) for (const side of [-1, 1]) {
      const off = offsetPath(path, side * (st.width / 2 + st.sidewalk / 2));
      b.add('stone', ribbon(off, st.sidewalk + 0.6, { y: 0.15 }), null, { color: PALETTE.stoneWarm });
      const kerb = offsetPath(path, side * (st.width / 2 + 0.06));
      for (let i = 0; i < kerb.length - 1; i++) {
        const [ax, az] = kerb[i], [bx, bz] = kerb[i + 1], len = Math.hypot(bx - ax, bz - az), ry = Math.atan2(bx - ax, bz - az);
        b.add('stone', box(0.14, 0.17, len + 0.05), mat((ax + bx) / 2, 0, (az + bz) / 2, ry), { color: 0xfff4e8 });
        const [cx, cz] = [(off[i][0] + off[i + 1][0]) / 2, (off[i][1] + off[i + 1][1]) / 2];
        col.addBox({ x: cx, y: 0.075, z: cz, hx: st.sidewalk / 2 + 0.3, hy: 0.075, hz: len / 2 + 0.2, ry, solid: false, tag: 'sidewalk' });
      }
    }
  }
  mark('streets');

  // ------------------------------------------------------------------ plaza
  {
    const P = PLAN.PLAZA, b = batch('plaza');
    const disc = new CircleGeometry(P.r + 0.6, 64).rotateX(-Math.PI / 2);
    b.add('cobble', disc, mat(P.x, 0.02, P.z), { color: 0xf4ecf4, uvScale: 0.42 });
    // two marble rings and an inlaid glowing circle of runes
    for (const [r0, r1, c] of [[P.r - 0.25, P.r + 0.6, 0xfff4e8], [5.2, 5.75, 0xf4f0ff]]) b.add('marble', new RingGeometry(r0, r1, 72).rotateX(-Math.PI / 2), mat(P.x, 0.035, P.z), { color: c, uvScale: 1 });
    const rune = wb.shared('rune-dash', () => box(0.5, 0.02, 0.08));
    for (let k = 0; k < 36; k++) { const a = (k / 36) * Math.PI * 2; b.instance('rune-dash', rune, 'glow', mat(P.x + Math.cos(a) * 5.47, 0.04, P.z + Math.sin(a) * 5.47, -a + Math.PI / 2), new Color(0.6, 1.7, 2.0).multiplyScalar(k % 3 ? 0.6 : 1.2)); }
    col.addBox({ x: P.x, y: 0.01, z: P.z, hx: P.r, hy: 0.01, hz: P.r, solid: false, tag: 'plaza' });
    // the great tree on a round stone planter with a ring bench
    const t = P.tree;
    b.add('stone', lathe([[t.planter + 0.15, 0], [t.planter, 0.55], [t.planter - 0.25, 0.62]], 40), mat(t.x, 0, t.z), { color: PALETTE.stoneWarm });
    b.add('plain', cyl(t.planter - 0.2, t.planter - 0.2, 0.58, 40), mat(t.x, 0, t.z), { color: 0x3a2a3a });
    b.add('wood', lathe([[t.planter + 0.75, 0.42], [t.planter + 0.75, 0.5], [t.planter + 0.15, 0.5], [t.planter + 0.15, 0.42]], 40), mat(t.x, 0, t.z), { color: PALETTE.woodDark });
    greatTree(wb, b, t.x, 0.55, t.z);
    col.addCylinder({ x: t.x, z: t.z, r: t.planter + 0.8, y0: -1, y1: 3, tag: 'great-tree' });
    // fountain, benches, lamps in a ring, garlands to the tree
    const F = P.fountain;
    emitters.push(...wb.props.fountain(b, { x: F.x, y: 0.02, z: F.z, r: F.r }).emitters);
    col.addCylinder({ x: F.x, z: F.z, r: F.r + 0.3, y0: -1, y1: 1.4, tag: 'fountain' });
    const lampA = [0.5, 1.55, 2.65, 3.75, 4.75, 5.75];
    const lampPos = lampA.map((a) => [Math.cos(a) * (P.r - 1.4), Math.sin(a) * (P.r - 1.4)]);
    for (const [x, z] of lampPos) { emitters.push(...wb.props.lampPost(b, { x, y: 0.02, z, ry: Math.atan2(-x, -z), height: 3.8, arms: 2 }).emitters); col.addCylinder({ x, z, r: 0.22, y0: -1, y1: 4, tag: 'lamp' }); }
    for (const [x, z] of lampPos) wb.props.garland(b, { a: new Vector3(x, 3.9, z), b: new Vector3(t.x + x * 0.18, 5.6, t.z + z * 0.18), sag: 0.5 });
    for (const a of [1.05, 3.2, 5.2]) { const x = Math.cos(a) * 7.6, z = Math.sin(a) * 7.6, ry = Math.atan2(x, z); wb.props.bench(b, { x, y: 0.02, z, ry }); col.addBox({ x, y: 0.25, z, hx: 0.85, hy: 0.25, hz: 0.3, ry, walkable: false, tag: 'bench' }); }
    // market stalls before the gallery, crates and barrels before the workshop
    for (const [x, z, c] of [[-6.4, 6.8, PALETTE.magenta], [-3.1, 9.6, PALETTE.turquoise]]) {
      const ry = Math.atan2(x, z) + Math.PI; emitters.push(...wb.props.marketStall(b, { x, y: 0.02, z, ry: ry + Math.PI, color: c, w: 2.4 }).emitters);
      col.addBox({ x, y: 0.5, z, hx: 1.3, hy: 0.5, hz: 0.75, ry, walkable: false, tag: 'stall' });
    }
    for (const [x, z, k] of [[7.4, 6.4, 'barrel'], [7.9, 5.6, 'barrel'], [6.6, 7.3, 'crate'], [5.6, 8.1, 'crate']]) {
      if (k === 'barrel') { wb.props.barrel(b, { x, y: 0.02, z }); col.addCylinder({ x, z, r: 0.4, y0: -1, y1: 1, tag: 'barrel' }); }
      else { wb.props.crate(b, { x, y: 0.02, z, ry: x }); col.addBox({ x, y: 0.3, z, hx: 0.34, hy: 0.3, hz: 0.34, ry: x, tag: 'crate' }); }
    }
    // trees in the gaps between the plaza's buildings (no blank wall between facades)
    wb.vegetation.scatterTrees({ points: [[5.6, -17.8], [-6.4, -17.6], [16.8, -4.6], [-16.2, -4.4]], heightAt: () => 0, species: { blossom: 1, cypress: 0.8 }, seed: 9, scale: [0.85, 1.05] }, b);
    for (const [x, z] of [[5.6, -17.8], [-6.4, -17.6], [16.8, -4.6], [-16.2, -4.4]]) col.addCylinder({ x, z, r: 0.4, y0: -1, y1: 4, tag: 'tree' });
  }
  mark('plaza');

  // ------------------------------------------------------------------ buildings
  const addBuilding = (rec, params, area) => {
    const info = wb.buildings.generate({ sides: true, ...params }, batch(area));
    emitters.push(...info.emitters);
    const c = info.collider, y0 = params.y ?? 0;
    if (c.round) {
      col.addCylinder({ x: c.center.x, z: c.center.z, r: c.round, y0: y0 - 1, y1: y0 + info.height, tag: 'building' });
      for (const cp of info.portico.columns) col.addCylinder({ x: cp.x, z: cp.z, r: 0.32, y0: y0 - 1, y1: y0 + 5, tag: 'column' });
      col.addBox({ x: info.portico.center.x, y: 0, z: info.portico.center.z, hx: info.portico.w / 2, hy: info.params.plinth / 2, hz: info.portico.d / 2 + 0.6, ry: c.ry, solid: true, walkable: true, tag: 'portico' });
    } else if (info.params.arcade) {
      // the arcade gallery is walkable: only the back block and the piers are solid
      const p = info.params, back = 2.2, rM = mat(p.x, p.y ?? 0, p.z, p.ry), w = (lx, lz) => new Vector3(lx, 0, lz).applyMatrix4(rM);
      const bc = w(0, -back - (p.depth - back) / 2);
      col.addBox({ x: bc.x, y: y0 + info.height / 2, z: bc.z, hx: p.width / 2 + 0.15, hy: info.height / 2, hz: (p.depth - back) / 2 + 0.15, ry: p.ry, walkable: false, tag: 'building' });
      for (let i = 0; i <= p.bays; i++) { const q = w(-p.width / 2 + i * p.bayW, -0.22); col.addCylinder({ x: q.x, z: q.z, r: i === 0 || i === p.bays ? 0.45 : 0.36, y0: y0 - 1, y1: y0 + p.groundH + 1, tag: 'pier' }); }
      // the gallery floor is the plinth, raised a little: a walkable box
      const gc = w(0, -back / 2);
      col.addBox({ x: gc.x, y: y0, z: gc.z, hx: p.width / 2, hy: p.plinth / 2 + 0.01, hz: back / 2, ry: p.ry, solid: true, walkable: true, tag: 'gallery' });
    } else {
      col.addBox({ x: c.center.x, y: y0 + info.height / 2, z: c.center.z, hx: c.w / 2, hy: info.height / 2, hz: c.d / 2, ry: c.ry, walkable: false, tag: 'building' });
    }
    buildings.push({ ...rec, style: info.params.style, roof: info.params.roof, floors: info.params.floors, tint: info.params.tint, x: params.x, z: params.z, ry: params.ry, width: info.params.width, depth: info.params.depth, height: info.height, door: info.door.clone(), footprint: footprintOf(info) });
    return info;
  };
  // placement along streets: the plan gives the wished position s; the builder slides each
  // building forward (0.25 m steps) until its footprint clears every building already placed.
  const placed = [];
  const streetPts = [];
  for (const st of Object.values(PLAN.STREETS)) for (let i = 0; i < st.path.length - 1; i++) {
    const [ax, az] = st.path[i], [bx, bz] = st.path[i + 1], n = Math.ceil(Math.hypot(bx - ax, bz - az) / 0.5);
    for (let k = 0; k <= n; k++) streetPts.push({ x: ax + (bx - ax) * k / n, z: az + (bz - az) * k / n, round: st.width / 2, hw: 0, hd: 0, ry: 0 });
  }
  const place = (street, side, s0, params) => {
    const r = wb.buildings.resolve({ ...params }), W = r.width, D = r.depth;
    let s = s0, pl = null;
    for (let k = 0; k < 80; k++, s += 0.25) {
      pl = streetPlacement(street, side, s, W);
      const f = predictFootprint(pl.x, pl.z, pl.ry, W, D);
      if (!placed.some((q) => footprintsOverlap(f, q, 0.25)) && !streetPts.some((q) => footprintsOverlap(f, q, 0))) break;
    }
    return { ...pl, s };
  };
  const heroes = [...PLAN.HEROES].sort((a, b) => (a.street ? 1 : 0) - (b.street ? 1 : 0));
  for (const h of heroes) {
    let x, z, ry, area = 'plaza', s = null;
    if (h.street) { ({ x, z, ry, s } = place(h.street, h.side, h.s, h.p)); area = h.street; }
    else { [x, z] = h.at; ry = faceRy(x, z, h.face); }
    const info = addBuilding({ id: h.id, name: h.name, role: h.role, hero: true, s }, { ...h.p, x, y: 0, z, ry }, area);
    placed.push(footprintOf(info));
  }
  const order = PLAN.HOUSES.map((h, i) => ({ h, i })).sort((a, b) => (a.h.street + a.h.side).localeCompare(b.h.street + b.h.side) || a.h.s - b.h.s);
  for (const { h, i } of order) {
    const { x, z, ry, s } = place(h.street, h.side, h.s, h.p);
    const info = addBuilding({ id: `${h.street}-${h.side}-${i}`, hero: false, shop: h.shop || null, street: h.street, side: h.side, s, sPlan: h.s }, { ...h.p, x, y: 0, z, ry }, h.street);
    placed.push(footprintOf(info));
    if (h.shop) shopFront(wb, batch(h.street), info, h.shop, i);
  }
  // banners on the hero buildings facing the plaza (the city's signature: violet cloth, glowing glyph)
  {
    const b = batch('plaza');
    PLAN.HEROES.filter((h) => !h.street && h.id !== 'rotonde').forEach((h, i) => {
      const rec = buildings.find((r) => r.id === h.id), M = mat(rec.x, 0, rec.z, rec.ry);
      for (const s of [-1, 1]) {
        const q = new Vector3(s * (rec.width / 2 - 0.55), 0, 0.05).applyMatrix4(M);
        wb.props.banner(b, { x: q.x, z: q.z, ry: rec.ry, top: Math.min(rec.height - 1.2, 8.2), h: 2.6, color: [PALETTE.violet, PALETTE.violetDark, 0x7a2a6a][i % 3], glyph: i + (s > 0 ? 1 : 0) });
      }
    });
  }
  mark('buildings');

  // covered passage across the west alley (a room on an arch, between two houses)
  {
    const st = PLAN.STREETS[PLAN.PASSAGE.street], f = frameAt(segments(st.path), PLAN.PASSAGE.s), b = batch('west');
    const ry = Math.atan2(f.tx, f.tz), span = st.width + 2 * 1.6, M = mat(f.x, 0, f.z, ry), put = (mk, g, lx, ly, lz, lry = 0, c = 0xffffff) => b.add(mk, g, new Matrix4().multiplyMatrices(M, mat(lx, ly, lz, lry)), { color: c });
    put('stone', archWall(span, 4.2, st.width + 0.2, 1.4, 1.6), 0, 0, 0, Math.PI / 2, PALETTE.stoneWarm);
    put('stone', archFrame(st.width + 0.2, 2.8, 0.22, 1.7, 14), 0, 0, 0, Math.PI / 2, 0xfff4e8);
    put('plaster', box(3.2, 2.9, span), 0, 4.2, 0, 0, PALETTE.plasterRose);
    put('stone', box(3.5, 0.2, span + 0.3), 0, 4.2, 0, 0, 0xfff4e8);
    put('roof', gableRoof(span + 0.6, 4.0, 1.5), 0, 7.1, 0, Math.PI / 2, PALETTE.roofTerracotta);
    const pane = wb.shared('passage-pane', () => box(0.9, 1.2, 0.04));
    for (const s of [-1, 1]) for (const k of [-1, 1]) b.instance('passage-pane', pane, 'glow', new Matrix4().multiplyMatrices(M, mat(s * 1.62, 5.0, k * 1.2, Math.PI / 2)), new Color(2.4, 1.4, 0.7));
    for (const s of [-1, 1]) col.addBox({ x: f.x + f.nx * s * (span / 2 - 0.5), y: 2, z: f.z + f.nz * s * (span / 2 - 0.5), hx: 0.8, hy: 2, hz: 0.9, ry, walkable: false, tag: 'passage' });
    // garlands along the alley
    const wl = PLAN.STREETS.west.path;
    for (let i = 0; i < wl.length - 1; i++) wb.props.garland(b, { a: new Vector3(wl[i][0], 4.4, wl[i][1] - 1.7), b: new Vector3(wl[i + 1][0], 4.6, wl[i + 1][1] + 1.7), sag: 0.6 });
  }

  // street lamps along the main street (alternating) and the alleys (wall lanterns are on the doors)
  {
    const st = PLAN.STREETS.main, segs = segments(st.path), total = segs.reduce((a, s) => a + s.len, 0);
    let side = 1; const lampPos = [];
    for (let d = 3; d < total - 2; d += 8.5) {
      const f = frameAt(segs, d), off = st.width / 2 + 0.45, x = f.x + f.nx * side * off, z = f.z + f.nz * side * off;
      emitters.push(...wb.props.lampPost(batch('main'), { x, y: 0.15, z, ry: Math.atan2(f.nx * side, f.nz * side) + Math.PI / 2 }).emitters);
      col.addCylinder({ x, z, r: 0.22, y0: -1, y1: 4, tag: 'lamp' }); lampPos.push(new Vector3(x, 3.75, z)); side = -side;
    }
    for (let i = 0; i + 1 < lampPos.length; i++) wb.props.garland(batch('main'), { a: lampPos[i], b: lampPos[i + 1], sag: 0.7 });
    // planters and benches on the sidewalks, between doors
    for (const [d, sd, kind] of [[11, 1, 'planter'], [19, -1, 'bench'], [26.5, 1, 'bench'], [36, -1, 'planter'], [40, 1, 'planter']]) {
      const f = frameAt(segs, d), off = st.width / 2 + 0.6, x = f.x + f.nx * sd * off, z = f.z + f.nz * sd * off, ry = Math.atan2(-f.nx * sd, -f.nz * sd);
      if (kind === 'bench') { wb.props.bench(batch('main'), { x, y: 0.15, z, ry }); col.addBox({ x, y: 0.4, z, hx: 0.85, hy: 0.25, hz: 0.3, ry, walkable: false, tag: 'bench' }); }
      else { wb.props.planter(batch('main'), { x, y: 0.15, z, ry: ry + Math.PI / 2, w: 1.4, d: 0.6 }); col.addBox({ x, y: 0.45, z, hx: 0.7, hy: 0.3, hz: 0.3, ry: ry + Math.PI / 2, walkable: false, tag: 'planter' }); }
    }
  }

  // ------------------------------------------------------------------ gate (south entrance)
  {
    const G0 = PLAN.GATE, b = batch('main'), M = mat(G0.x, 0, G0.z, 0), put = (mk, g, lx, ly, lz, lry = 0, c = 0xffffff) => b.add(mk, g, new Matrix4().multiplyMatrices(M, mat(lx, ly, lz, lry)), { color: c });
    put('stone', archWall(11, 6.2, 5.6, 2.6, 1.4), 0, 0, 0, 0, PALETTE.stoneCool);
    put('stone', archFrame(5.6, 3.6, 0.3, 1.5, 16), 0, 0, 0, 0, 0xfff4e8);
    put('stone', box(11.6, 0.5, 1.8), 0, 6.2, 0, 0, 0xfff4e8);
    const orb = wb.shared('gate-orb', () => sphere(0.35, 14, 10));
    for (const s of [-1, 1]) { put('stone', lathe([[0.5, 0], [0.42, 0.2], [0.3, 0.9], [0.4, 1.1]], 12), s * 4.4, 6.7, 0, 0, 0xfff4e8); b.instance('gate-orb', orb, 'glow', mat(G0.x + s * 4.4, 8.2, G0.z), new Color(1.0, 2.4, 2.8)); emitters.push({ pos: new Vector3(G0.x + s * 4.4, 8.2, G0.z), color: 0x60e8ff, intensity: 8, range: 14 }); }
    for (const s of [-1, 1]) col.addBox({ x: G0.x + s * 4.2, y: 3, z: G0.z, hx: 1.4, hy: 3.2, hz: 0.75, walkable: false, tag: 'gate' });
    // low walls from the gate to the plateau edges, balustrade terrace beyond (view to the void)
    for (const s of [-1, 1]) { put('stone', box(16, 1.1, 0.7), s * 13.5, 0, 0.1, 0, PALETTE.stoneWarm); col.addBox({ x: G0.x + s * 13.5, y: 0.55, z: G0.z + 0.1, hx: 8, hy: 0.55, hz: 0.4, walkable: false, tag: 'wall' }); }
    b.add('cobble', ribbon([[0, 52.5], [0, 57.5]], 9, { y: 0.012 }), null, { color: 0xe0d0e4 });
    col.addBox({ x: 0, y: 0.006, z: 55, hx: 4.5, hy: 0.006, hz: 2.6, solid: false, tag: 'street' });
    balustrade(wb, b, col, [[-4.5, 57.6], [4.5, 57.6]]);
  }

  // ------------------------------------------------------------------ canal, quays, bridge
  {
    const b = batch('canal');
    wb.environment.river({ path: [[38, C.z0], [38, 57]], width: C.x1 - C.x0, y: C.water, banks: false }, b);
    for (const [x, s] of [[C.x0, -1], [C.x1, 1]]) {
      b.add('stone', box(0.9, -C.bed + 0.05, C.z1 - C.z0), mat(x + s * 0.45 - s * 0.9, C.bed, (C.z0 + C.z1) / 2), { color: PALETTE.stoneCool, uvScale: 0.6 });
      b.add('stone', box(1.0, 0.18, C.z1 - C.z0), mat(x + s * 0.5 - s * 1.0 + s * 0.05, 0, (C.z0 + C.z1) / 2), { color: 0xfff4e8 });
    }
    const Q = PLAN.QUAYS;
    for (const [x0, x1] of [[Q.west.x0, Q.west.x1], [Q.east.x0, Q.east.x1]]) {
      b.add('stone', box(x1 - x0, 0.08, Q.z1 - Q.z0), mat((x0 + x1) / 2, 0, (Q.z0 + Q.z1) / 2), { color: 0xd8c8d8 });
      col.addBox({ x: (x0 + x1) / 2, y: 0.04, z: (Q.z0 + Q.z1) / 2, hx: (x1 - x0) / 2, hy: 0.04, hz: (Q.z1 - Q.z0) / 2, solid: false, tag: 'quay' });
    }
    // parapets on both quays, open at the bridge
    const Bz = PLAN.BRIDGE.width / 2 + 0.6;
    for (const x of [C.x0 - 0.25, C.x1 + 0.25]) {
      balustrade(wb, b, col, [[x, C.z0 + 6], [x, -Bz]]);
      balustrade(wb, b, col, [[x, Bz], [x, C.z1 - 4]]);
    }
    // lamps on the quays
    for (const z of [-20, -8, 10, 24, 38]) for (const [x, s] of [[C.x0 - 1.1, -1], [C.x1 + 1.1, 1]]) {
      if (Math.abs(z) < 6) continue;
      emitters.push(...wb.props.lampPost(b, { x, y: 0.08, z, ry: s > 0 ? Math.PI / 2 : -Math.PI / 2, height: 3.4 }).emitters);
      col.addCylinder({ x, z, r: 0.22, y0: -1, y1: 4, tag: 'lamp' });
    }
    // life on the quay: benches facing the water, crates, moored boats with a lantern
    for (const z of [-14, 17, 31]) {
      wb.props.bench(b, { x: 30.3, y: 0.08, z, ry: Math.PI / 2 }); col.addBox({ x: 30.3, y: 0.4, z, hx: 0.3, hy: 0.25, hz: 0.85, walkable: false, tag: 'bench' });
    }
    for (const [x, z, k] of [[29.2, -4.5, 'crate'], [29.3, -3.6, 'barrel'], [29.2, 4.6, 'crate'], [29.0, 22.5, 'barrel'], [44.6, 20, 'crate']]) {
      if (k === 'barrel') { wb.props.barrel(b, { x, y: 0.08, z }); col.addCylinder({ x, z, r: 0.4, y0: -1, y1: 1, tag: 'barrel' }); }
      else { wb.props.crate(b, { x, y: 0.08, z, ry: z }); col.addBox({ x, y: 0.38, z, hx: 0.34, hy: 0.3, hz: 0.34, ry: z, tag: 'crate' }); }
    }
    const hullOut = () => lathe([[0, -0.32], [0.42, -0.28], [0.62, -0.12], [0.7, 0.08], [0.72, 0.16]], 14).scale(1, 1, 3.1); // batch.add consumes its geometry: one per boat
    const hullIn = () => lathe([[0.66, 0.14], [0.64, 0.06], [0.56, -0.1], [0.38, -0.22], [0, -0.25]], 14).scale(1, 1, 3.1);
    for (const [x, z, ry, tint] of [[35.6, -16, 0.04, 0xb0606a], [40.4, 12, -0.05, 0x5a7aa8], [35.6, 27, -0.03, 0xc8a070]]) {
      const M = mat(x, C.water + 0.2, z, ry);
      b.add('wood', hullOut(), M, { color: tint });
      b.add('wood', hullIn(), M, { color: 0x4a3a30 });
      for (const lz of [-0.8, 0.6]) b.add('wood', box(1.2, 0.05, 0.26), new Matrix4().multiplyMatrices(M, mat(0, 0.02, lz)), { color: 0xb89a78 });
      b.add('metal', box(0.04, 1.0, 0.04), new Matrix4().multiplyMatrices(M, mat(0, 0.45, 1.75)), { color: PALETTE.bronze });
      b.instance('bulb-boat', wb.shared('boat-lantern', () => sphere(0.09, 8, 6)), 'glow', new Matrix4().multiplyMatrices(M, mat(0, 0.98, 1.75)), new Color(2.4, 1.5, 0.7));
    }

    // the bridge (stone arch), its deck is walkable over the water
    const BR = PLAN.BRIDGE, a = new Vector3(BR.a[0], BR.base, BR.a[1]), bb = new Vector3(BR.b[0], BR.base, BR.b[1]);
    const r = wb.bridges.generate({ a, b: bb, width: BR.width, type: 'stone', archDepth: -BR.base }, b);
    emitters.push(...r.emitters);
    const span = Math.hypot(bb.x - a.x, bb.z - a.z), hump = Math.min(0.8, span * 0.03), hw = BR.width / 2;
    col.addHeightfield((x, z) => {
      const t = (x - a.x) / span, s = Math.abs(z - a.z);
      if (t < -0.06 || t > 1.06 || s > hw + 0.1) return null;
      return Math.max(0, hump * Math.sin(Math.PI * Math.min(1, Math.max(0, t)))) + 0.02;
    }, { x0: a.x - 1, z0: a.z - hw - 0.2, x1: bb.x + 1, z1: a.z + hw + 0.2 }, 'bridge');
    for (const s of [-1, 1]) col.addBox({ x: (a.x + bb.x) / 2, y: 1, z: a.z + s * (hw + 0.25), hx: span / 2 + 0.6, hy: 1, hz: 0.2, walkable: false, tag: 'parapet' });
    // the waterfall where the canal leaves the plateau
    const wf = wb.environment.waterfall({ x: 38, y: C.water, z: 57.5, drop: 26, width: C.x1 - C.x0 - 0.6, ry: 0 }, b);
    root.add(wf.mist);
    col.addBox({ x: 38, y: -1, z: 57, hx: 5.5, hy: 4, hz: 3, walkable: false, tag: 'edge' });
  }
  mark('canal');

  // ------------------------------------------------------------------ belvedere
  {
    const B = PLAN.BELVEDERE, b = batch('belvedere');
    b.add('marble', new CircleGeometry(B.r, 56).rotateX(-Math.PI / 2), mat(B.x, 0.1, B.z), { color: 0xe8e0f4, uvScale: 0.5 });
    b.add('stone', lathe([[B.r + 0.25, -0.6], [B.r + 0.25, 0.1], [B.r - 0.05, 0.12]], 56), mat(B.x, 0, B.z), { color: PALETTE.stoneWarm });
    col.addBox({ x: B.x, y: 0.05, z: B.z, hx: B.r * 0.72, hy: 0.06, hz: B.r * 0.72, solid: false, tag: 'belvedere' });
    // path from the bridge
    b.add('cobble', ribbon([[46, 0], [B.x - B.r + 0.5, 0]], 3.2, { y: 0.03 }), null, { color: 0xe0d0e4 });
    // still pool at the centre, with a ring of light and stepping stones
    b.add('stone', lathe([[B.pool + 0.4, 0.1], [B.pool + 0.4, 0.32], [B.pool + 0.1, 0.34], [B.pool + 0.1, 0.12]], 40), mat(B.x, 0, B.z), { color: 0xfff4e8 });
    b.add('glass', new CircleGeometry(B.pool + 0.12, 40).rotateX(-Math.PI / 2), mat(B.x, 0.24, B.z), { color: 0x9a8ac8 });
    col.addCylinder({ x: B.x, z: B.z, r: B.pool + 0.5, y0: -1, y1: 0.5, tag: 'pool' });
    const ring = wb.shared('pool-glow', () => box(0.36, 0.02, 0.06));
    for (let k = 0; k < 28; k++) { const a = (k / 28) * Math.PI * 2; b.instance('pool-glow', ring, 'glow', mat(B.x + Math.cos(a) * (B.pool + 0.25), 0.35, B.z + Math.sin(a) * (B.pool + 0.25), -a + Math.PI / 2), new Color(0.9, 1.6, 2.6)); }
    // seven standing stones in an arc on the west half (back to the town), each a little different
    for (let k = 0; k < B.stones; k++) {
      const a = Math.PI * (0.62 + (k / (B.stones - 1)) * 0.76), r = B.r - 1.6, x = B.x + Math.cos(a) * r, z = B.z + Math.sin(a) * r, h = 1.5 + ((k * 7) % 5) * 0.28;
      b.add('stone', roughen(box(0.7, h, 0.38, 2, 4, 1), 0.06, 1.6, 40 + k), mat(x, 0.1, z, -a), { color: k % 2 ? PALETTE.stoneCool : PALETTE.stoneWarm });
      const g = wb.shared('stone-glyph', () => sphere(0.07, 6, 4).scale(1, 3, 0.4));
      b.instance('stone-glyph', g, 'glow', mat(x + Math.cos(a) * -0.2, 0.1 + h * 0.62, z + Math.sin(a) * -0.2, -a + Math.PI / 2), new Color(2.4, 1.3, 2.2));
      col.addCylinder({ x, z, r: 0.45, y0: -1, y1: h + 0.2, tag: 'standing-stone' });
    }
    // balustrade on the east arc (the edge of the world), benches looking at the Iris
    const arc = []; for (let k = 0; k <= 12; k++) { const a = -Math.PI * 0.42 + (k / 12) * Math.PI * 0.84; arc.push([B.x + Math.cos(a) * (B.r - 0.2), B.z + Math.sin(a) * (B.r - 0.2)]); }
    balustrade(wb, b, col, arc);
    for (const dz of [-2.6, 2.6]) { const x = B.x + 3.4, z = B.z + dz, ry = Math.PI / 2; wb.props.bench(b, { x, y: 0.1, z, ry: ry + Math.PI }); col.addBox({ x, y: 0.35, z, hx: 0.85, hy: 0.25, hz: 0.3, ry, walkable: false, tag: 'bench' }); }
    for (let k = 0; k < 6; k++) { const a = Math.PI * (0.55 + k * 0.18), x = B.x + Math.cos(a) * (B.r - 0.5), z = B.z + Math.sin(a) * (B.r - 0.5); emitters.push(...wb.props.lantern(b, { x, y: 0.1, z, color: new Color(1.0, 2.0, 2.8) }).emitters); col.addCylinder({ x, z, r: 0.25, y0: -1, y1: 1.5, tag: 'lantern' }); }
    // a single weeping tree, a cosmic armillary drifting above the void
    wb.vegetation.scatterTrees({ points: [[B.x - 4.6, B.z - 5.2]], heightAt: () => 0.1, species: { willow: 1 }, seed: 5, scale: [1.05, 1.1] }, b);
    col.addCylinder({ x: B.x - 4.6, z: B.z - 5.2, r: 0.45, y0: -1, y1: 4, tag: 'tree' });
    const cos = wb.environment.cosmic({ x: B.x + 30, y: 12, z: B.z - 6, scale: 2.2 }); root.add(cos.group); emitters.push(cos.emitter);
  }
  mark('belvedere');

  // ------------------------------------------------------------------ garden
  {
    const Gd = PLAN.GARDEN, b = batch('garden');
    const r = wb.vegetation.garden({ x: Gd.x, z: Gd.z, w: Gd.w, d: Gd.d, ry: Gd.ry, seed: 71 }, b);
    emitters.push(...r.emitters);
    col.addBox({ x: Gd.x, y: 0.04, z: Gd.z, hx: Gd.w / 2, hy: 0.04, hz: Gd.d / 2, ry: Gd.ry, solid: false, tag: 'garden' });
    col.addCylinder({ x: Gd.x, z: Gd.z, r: 1.95, y0: -1, y1: 1.3, tag: 'fountain' });
    // hedges: three full sides + the entry side split around the opening (local frame, entry = +z)
    const M = mat(Gd.x, 0, Gd.z, Gd.ry), W = (lx, lz) => new Vector3(lx, 0, lz).applyMatrix4(M), gap = 1.8 + 1.2;
    const hedges = [[0, -Gd.d / 2, Gd.w, 0.8], [-Gd.w / 2, 0, 0.8, Gd.d], [Gd.w / 2, 0, 0.8, Gd.d], [-(Gd.w + gap) / 4, Gd.d / 2, (Gd.w - gap) / 2, 0.8], [(Gd.w + gap) / 4, Gd.d / 2, (Gd.w - gap) / 2, 0.8]];
    for (const [lx, lz, w, d] of hedges) { const p = W(lx, lz); col.addBox({ x: p.x, y: 0.5, z: p.z, hx: w / 2, hy: 0.55, hz: d / 2, ry: Gd.ry, walkable: false, tag: 'hedge' }); }
    // corner trees and raised beds (solid)
    for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
      const t = W(sx * (Gd.w / 2 - 1.4), sz * (Gd.d / 2 - 1.4)); col.addCylinder({ x: t.x, z: t.z, r: 0.35, y0: -1, y1: 3, tag: 'tree' });
      const bw = (Gd.w - 1.8) / 2 - 2.2, bd = (Gd.d - 1.8) / 2 - 2.2, c = W(sx * ((Gd.w + 1.8) / 4), sz * ((Gd.d + 1.8) / 4));
      col.addBox({ x: c.x, y: 0.2, z: c.z, hx: bw / 2 + 0.15, hy: 0.2, hz: bd / 2 + 0.15, ry: Gd.ry, walkable: false, tag: 'bed' });
    }
  }
  mark('garden');

  // ------------------------------------------------------------------ alley walls
  // wherever an alley side has no facade, a garden wall closes it (no empty side, no blank field)
  for (const id of ['west', 'east']) {
    const st = PLAN.STREETS[id], segs = segments(st.path), total = segs.reduce((a, g) => a + g.len, 0), bb = batch(id);
    const fp = buildings.map((r) => r.footprint), off = st.width / 2 + 0.5;
    for (const sign of [-1, 1]) {
      let run = [];
      const flush = () => {
        if (run.length >= 3) {
          for (let i = 0; i < run.length - 1; i++) {
            const [ax, az] = run[i], [bx, bz] = run[i + 1], len = Math.hypot(bx - ax, bz - az), ry = Math.atan2(bx - ax, bz - az), cx = (ax + bx) / 2, cz = (az + bz) / 2;
            const h = 1.7 + 0.25 * Math.sin(cx * 0.7 + cz);
            bb.add('stone', box(0.45, h, len + 0.04), mat(cx, -0.1, cz, ry), { color: i % 5 === 2 ? PALETTE.stoneCool : PALETTE.stoneWarm, uvScale: 1.6 });
            bb.add('stone', box(0.6, 0.12, len + 0.08), mat(cx, h - 0.1, cz, ry), { color: 0xfff4e8 });
            col.addBox({ x: cx, y: h / 2, z: cz, hx: 0.3, hy: h / 2 + 0.1, hz: len / 2 + 0.05, ry, walkable: false, tag: 'wall' });
          }
          // ivy and flowers spilling over the wall, a bush behind it
          const leaf = wb.shared('wall-ivy', () => roughen(sphere(0.5, 8, 6), 0.2, 1.5, 4));
          for (let i = 0; i < run.length; i += 2) { const [x, z] = run[i];
            bb.instance('wall-ivy', leaf, 'foliage', mat(x, 1.55 + (i % 3) * 0.12, z, i, 0, 0, 1.1, 0.7, 1.1), new Color(i % 4 ? 0x2e8a72 : PALETTE.pink).multiplyScalar(0.85)); }
        }
        run = [];
      };
      for (let d = 0.5; d < total - 0.5; d += 1) {
        const f = frameAt(segs, d), x = f.x + f.nx * sign * off, z = f.z + f.nz * sign * off;
        const blocked = fp.some((q) => insideFootprint(q, x + f.nx * sign * 0.8, z + f.nz * sign * 0.8, 0.6)) || Math.hypot(x, z) < PLAN.PLAZA.r + 1.5
          || (id === 'east' && x > PLAN.QUAYS.west.x0 - 0.5) || (id === 'west' && Math.hypot(x - PLAN.GARDEN.x, z - PLAN.GARDEN.z) < 9.5);
        if (blocked) flush(); else run.push([x, z]);
      }
      flush();
    }
  }
  mark('walls');

  // ------------------------------------------------------------------ vegetation
  {
    const b = batch('nature');
    const avoid = [...Object.values(PLAN.STREETS).map((s) => s.path), [[PLAN.CANAL.x0 - 6, -60], [PLAN.CANAL.x0 - 6, 70]], [[PLAN.CANAL.x1 + 4, -60], [PLAN.CANAL.x1 + 4, 70]]];
    const fp = buildings.map((r) => r.footprint);
    const free = (x, z) => insidePolygon(PLAN.PLATEAU, x, z) && distToPoly(PLAN.PLATEAU, x, z) > 2.5 && !fp.some((f) => insideFootprint(f, x, z, 1.2))
      && !(x > PLAN.CANAL.x0 - 5 && x < PLAN.CANAL.x1 + 4) && Math.hypot(x - PLAN.BELVEDERE.x, z - PLAN.BELVEDERE.z) > PLAN.BELVEDERE.r + 1.5
      && Math.hypot(x - PLAN.GARDEN.x, z - PLAN.GARDEN.z) > 10.5 && Math.hypot(x, z) > PLAN.PLAZA.r + 2 && Math.hypot(x - PLAN.GATE.x, z - PLAN.GATE.z) > 9;
    let trees = 0;
    for (const g of PLAN.GROVES) {
      const res = wb.vegetation.forest({ x: g.x, z: g.z, r: g.r, heightAt, species: g.species, avoid, clearance: 3.2, seed: g.seed, density: lowQ ? 0.8 : 1.05, accept: free }, b);
      trees += res.trees;
      for (const t of res.points) col.addCylinder({ x: t.x, z: t.z, r: 0.38, y0: -5, y1: 8, tag: 'tree' });
    }
    // grass tufts and flowers along street edges and backyards
    const rng = wb.rng.fork(99), tufts = [], flowers = [];
    for (let i = 0; i < (lowQ ? 500 : 1100); i++) {
      const x = rng.range(-62, 66), z = rng.range(-36, 58);
      if (!free(x, z) && !(Math.hypot(x, z) > 14 && townMaskEdge(x, z))) continue;
      if (!insidePolygon(PLAN.PLATEAU, x, z) || (x > PLAN.CANAL.x0 - 1 && x < PLAN.CANAL.x1 + 1)) continue;
      (rng.chance(0.3) ? flowers : tufts).push([x, z]);
    }
    wb.vegetation.grass({ points: tufts, heightAt, seed: 51 }, b);
    wb.vegetation.flowers({ points: flowers, heightAt, colors: [PALETTE.pink, PALETTE.gold, 0xf4f0ff, PALETTE.cyan], seed: 52, glow: 0.4 }, b);
    // rocks at the cliff lip
    const lip = []; for (let i = 0; i < PLAN.PLATEAU.length - 1; i += 1) { const [ax, az] = PLAN.PLATEAU[i], [bx, bz] = PLAN.PLATEAU[i + 1]; const cx = (ax + bx) / 2, cz = (az + bz) / 2; const toC = Math.hypot(cx, cz) || 1; lip.push([cx - (cx / toC) * 3.5, cz - (cz / toC) * 3.5]); }
    wb.terrain.rocks({ centers: lip.filter(([x, z]) => Math.hypot(x - PLAN.BELVEDERE.x, z - PLAN.BELVEDERE.z) > 14 && Math.hypot(x - PLAN.GATE.x, z - PLAN.GATE.z) > 12), size: 1.5, heightAt, seed: 5 }, b);
    vegStats = { trees, tufts: tufts.length, flowers: flowers.length };
  }
  function townMaskEdge(x, z) { const k = townMask(x, z); return k > 0.2 && k < 0.95; }
  mark('vegetation');

  // ------------------------------------------------------------------ floating islands (decor)
  const islands = [];
  for (const I of PLAN.ISLANDS) {
    const ib = wb.batch(); wb.terrain.floatingIsland({ x: 0, y: 0, z: 0, r: I.r, depth: I.r * 1.5, seed: I.seed, trees: lowQ ? Math.min(1, I.trees) : I.trees }, ib);
    const g = ib.build('island-' + I.seed); g.position.set(I.x, I.y, I.z); root.add(g); islands.push(g);
    wb.environment.bob(g, { amp: 0.6, speed: 0.22, phase: I.x * 0.1 });
  }
  mark('islands');

  // ------------------------------------------------------------------ assemble
  const groups = {};
  // small instance groups are baked into the merged meshes: ~1 draw call per material and area
  for (const [k, b] of Object.entries(areas)) { const g = b.build(k, { bake: 24000 }); g.name = 'area:' + k; root.add(g); groups[k] = g; }
  mark('assemble');

  return {
    root, groups, islands, collision: col, heightAt, emitters, buildings, builder: wb, animated,
    stats: { ms: Object.fromEntries(Object.entries(T).map(([k, v]) => [k, Math.round(v - T.start)])), buildings: buildings.length, emitters: emitters.length, colliders: { boxes: col.boxes.length, cylinders: col.cylinders.length, heights: col.heights.length }, vegetation: vegStats },
    zoneAt,
    dispose() { root.parent?.remove(root); wb.dispose(); },
  };
}

// --------------------------------------------------------------------------- helpers
function footprintOf(info) {
  const c = info.collider;
  return { x: c.center.x, z: c.center.z, hw: c.w / 2, hd: c.d / 2, ry: c.ry, round: c.round || 0 };
}
function predictFootprint(x, z, ry, W, D) {
  return { x: x - Math.sin(ry) * D / 2, z: z - Math.cos(ry) * D / 2, hw: (W + 0.3) / 2, hd: (D + 0.3) / 2, ry, round: 0 };
}
// footprints overlap test in the XZ plane (oriented boxes, or circles for round halls)
export function footprintsOverlap(a, b, margin = 0) {
  if (a.round && b.round) return Math.hypot(a.x - b.x, a.z - b.z) < a.round + b.round + margin;
  if (a.round || b.round) {
    const [c, o] = a.round ? [a, b] : [b, a];
    const dx = c.x - o.x, dz = c.z - o.z, co = Math.cos(o.ry), si = Math.sin(o.ry), lx = dx * co - dz * si, lz = dx * si + dz * co;
    const qx = Math.max(-o.hw, Math.min(o.hw, lx)), qz = Math.max(-o.hd, Math.min(o.hd, lz));
    return Math.hypot(lx - qx, lz - qz) < c.round + margin;
  }
  const cs = (f) => { const c = Math.cos(f.ry), s = Math.sin(f.ry); return [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([u, v]) => [f.x + u * (f.hw + margin / 2) * c + v * (f.hd + margin / 2) * s, f.z - u * (f.hw + margin / 2) * s + v * (f.hd + margin / 2) * c]); };
  const A = cs(a), B = cs(b);
  for (const P of [A, B]) for (let i = 0; i < 4; i++) {
    const [x1, z1] = P[i], [x2, z2] = P[(i + 1) % 4], nx = z2 - z1, nz = x1 - x2;
    const pa = A.map(([x, z]) => x * nx + z * nz), pb = B.map(([x, z]) => x * nx + z * nz);
    if (Math.max(...pa) <= Math.min(...pb) || Math.max(...pb) <= Math.min(...pa)) return false;
  }
  return true;
}
export function insideFootprint(f, x, z, margin = 0) {
  if (f.round) return Math.hypot(x - f.x, z - f.z) < f.round + margin;
  const dx = x - f.x, dz = z - f.z, c = Math.cos(f.ry), s = Math.sin(f.ry);
  const lx = dx * c - dz * s, lz = dx * s + dz * c;
  return Math.abs(lx) < f.hw + margin && Math.abs(lz) < f.hd + margin;
}

// a great blossom tree: thick twisting trunk, layered crown of pink/violet masses, glowing fruit
function greatTree(wb, b, x, y, z) {
  const rng = wb.rng.fork(777), pts = [];
  for (let k = 0; k <= 8; k++) pts.push(new Vector3(x + Math.sin(k * 0.7) * 0.35, y + k * 1.02, z + Math.cos(k * 0.9) * 0.3));
  b.add('wood', tube(pts, 0.75, 0.32), null, { color: 0x6a4a5a });
  const crown = [];
  for (let k = 0; k < 7; k++) {
    const a = (k / 7) * Math.PI * 2 + rng.range(-0.3, 0.3), L = rng.range(3.0, 4.6), top = pts[rng.int(5, 7)];
    const end = new Vector3(top.x + Math.cos(a) * L, top.y + rng.range(1.2, 2.6), top.z + Math.sin(a) * L);
    b.add('wood', tube([top, top.clone().lerp(end, 0.5).add(new Vector3(0, 0.5, 0)), end], 0.3, 0.1), null, { color: 0x6a4a5a });
    crown.push(end);
  }
  crown.push(pts[8].clone().add(new Vector3(0, 1.4, 0)));
  const blob = wb.shared('great-crown', () => roughen(sphere(1, 14, 10), 0.22, 1.4, 3));
  const cols = [0xff7ac0, 0xffb0d8, 0xd43a8a, 0x9a6ad0];
  for (const c of crown) for (let k = 0; k < 9; k++) {
    const s = rng.range(0.9, 1.6);
    b.instance('great-crown', blob, 'foliage', mat(c.x + rng.range(-1.3, 1.3), c.y + rng.range(-0.6, 0.9), c.z + rng.range(-1.3, 1.3), rng.range(0, 6), 0, 0, s, s * 0.72, s), new Color(rng.pick(cols)));
  }
  const fruit = wb.shared('great-fruit', () => sphere(0.12, 8, 6));
  for (let k = 0; k < 40; k++) { const c = rng.pick(crown); b.instance('great-fruit', fruit, 'glow', mat(c.x + rng.range(-2, 2), c.y - rng.range(1.2, 2.2), c.z + rng.range(-2, 2)), new Color(rng.pick([[2.6, 1.2, 2.2], [1.0, 2.2, 2.6], [2.8, 1.8, 0.8]].map((v) => new Color(...v))))); }
}
function tube(pts, r0, r1) { return tube0(pts, r0, r1, 8); }

// stone balustrade along a polyline: rail, posts, balusters (instanced), solid for the player
function balustrade(wb, b, col, path) {
  const post = wb.shared('balustrade-baluster', () => lathe([[0.07, 0], [0.11, 0.12], [0.06, 0.4], [0.1, 0.62], [0.06, 0.75]], 6));
  for (let i = 0; i < path.length - 1; i++) {
    const [ax, az] = path[i], [bx, bz] = path[i + 1], len = Math.hypot(bx - ax, bz - az), ry = Math.atan2(bx - ax, bz - az), cx = (ax + bx) / 2, cz = (az + bz) / 2;
    b.add('stone', box(0.32, 0.14, len + 0.1), mat(cx, 0.86, cz, ry), { color: 0xfff4e8 });
    b.add('stone', box(0.36, 0.12, len + 0.1), mat(cx, 0, cz, ry), { color: PALETTE.stoneWarm });
    b.add('stone', box(0.4, 1.12, 0.4), mat(ax, 0, az, ry), { color: 0xfff4e8 });
    const n = Math.max(2, Math.round(len / 0.32));
    for (let k = 1; k < n; k++) { const t = k / n; b.instance('balustrade-baluster', post, 'stone', mat(ax + (bx - ax) * t, 0.12, az + (bz - az) * t), new Color(0xfff4e8)); }
    col.addBox({ x: cx, y: 0.6, z: cz, hx: 0.25, hy: 0.6, hz: len / 2 + 0.15, ry, walkable: false, tag: 'balustrade' });
  }
  const [lx, lz] = path[path.length - 1];
  b.add('stone', box(0.4, 1.12, 0.4), mat(lx, 0, lz), { color: 0xfff4e8 });
}

// shop fronts: awnings over the ground-floor windows or a hanging sign by the door
function shopFront(wb, b, info, kind, i) {
  const p = info.params, M = mat(p.x, p.y ?? 0, p.z, p.ry);
  const colors = [PALETTE.magenta, PALETTE.turquoise, PALETTE.violet, 0xff9a3c, 0x3a6a9a];
  if (kind === 'awning') {
    const at = new Vector3(0, 0, 0.02).applyMatrix4(M);
    wb.props.awning(b, { x: at.x, y: p.plinth, z: at.z, ry: p.ry, w: Math.min(p.width - 0.6, 6.2), h: p.groundH - 0.55, color: colors[i % colors.length] });
  } else {
    const q = new Vector3(info.door.x, 0, info.door.z), local = q.clone().applyMatrix4(M.clone().invert());
    const at = new Vector3(local.x - 1.35, 0, 0.05).applyMatrix4(M);
    wb.props.sign(b, { x: at.x, y: 0, z: at.z, ry: p.ry, h: p.plinth + p.groundH - 0.3, color: colors[(i + 2) % colors.length] });
  }
}
