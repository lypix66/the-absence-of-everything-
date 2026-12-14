// ABSOLUTE_VISUAL_EVOLUTION_LAB — build (phase 06): the landmass, the zones, the colliders.
// Everything comes from the phase-06 generators (src/procgen/evolution) through WorldBuilder.
// Returns render groups split by area (frustum culling), the collision world, emitters,
// zone lookup, stats. No game state here: Lab.js wires this into the engine.
import { Group, Vector3, Color, CircleGeometry, RingGeometry, TorusGeometry, OctahedronGeometry, SphereGeometry } from 'three';
import { WorldBuilder } from '../../procgen/index.js';
import { Rng, poissonDisk } from '../../procgen/core/rng.js';
import { mat, ribbon, box, cyl, archWall, gableRoof, ico } from '../../procgen/core/geometry.js';
import { CollisionWorld } from '../../production/world/CollisionWorld.js';
import { distToPolyline, resample } from '../../procgen/evolution/LandformGenerator.js';
import * as PLAN from './plan.js';

const smooth = (e0, e1, x) => { const t = Math.min(1, Math.max(0, (x - e0) / (e1 - e0))); return t * t * (3 - 2 * t); };

export function zoneAt(x, z) {
  if (Math.hypot(x - PLAN.HUB.x, z - PLAN.HUB.z) < PLAN.HUB.r + 2) return 'hub';
  if (z < -9 && Math.abs(x) < 20) return 'A';
  if (x < -12) return 'B';
  if (x > 14) return 'C';
  if (z > 16) return 'D';
  return 'hub';
}

export function buildLab({ quality = 'medium' } = {}) {
  const T = { start: performance.now() }, mark = (k) => { T[k] = performance.now(); };
  const lowQ = quality === 'low', midQ = quality === 'medium';
  const wb = new WorldBuilder({ seed: PLAN.SEED, quality });
  const col = new CollisionWorld({ killY: -40 });
  const root = new Group(); root.name = 'ABSOLUTE_VISUAL_EVOLUTION_LAB';
  const areas = {}, batch = (k) => (areas[k] ||= wb.batch());
  const emitters = [], stats = {}, trees = [], obstacles = [];
  const C = PLAN.ZONE_C;
  // pebbles: 80-triangle icospheres, flattened and dented (the 320-triangle boulders cost 55 k triangles here);
  // the dent is a hash of the vertex position, so the duplicated vertices of a face move together (no cracks)
  const peb = [0, 1, 2].map((v) => { const g = ico(1, 1), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const h = Math.sin(p.getX(i) * 12.9898 + p.getY(i) * 78.233 + p.getZ(i) * 37.719 + v * 5.1) * 43758.5453, k = 0.8 + 0.35 * (h - Math.floor(h)); p.setXYZ(i, p.getX(i) * k, p.getY(i) * k * 0.7, p.getZ(i) * k); } g.computeVertexNormals(); return g; });

  // ------------------------------------------------------------------ terrain
  const carveRiver = wb.land.riverCarve(C.river, 3.4, 1.4, 2.6);
  const pool = { x: C.river[0][0], z: C.river[0][1], r: 3.4 };
  const carve = (x, z) => Math.max(carveRiver(x, z), 1.7 * (1 - smooth(pool.r - 0.8, pool.r + 2.4, Math.hypot(x - pool.x, z - pool.z))));
  const lowAt = (x, z) => PLAN.lowHeight(x, z) - carve(x, z);
  const heightAt = (x, z) => (PLAN.onMesa(x, z) ? PLAN.mesaHeight(x, z) : lowAt(x, z));
  const inside = (x, z) => PLAN.insidePolygon(PLAN.OUTLINE, x, z);
  const snapOutline = (x, z) => { if (inside(x, z)) return null; const [px, pz] = PLAN.nearestOnPolygon(PLAN.OUTLINE, x, z); return [px, pz]; };
  const bounds = { x0: -86, z0: -86, x1: 86, z1: 86 }, step = lowQ ? 1.7 : 1.15;
  // trodden halo around every path and the hub: the paths blend into the grass instead of ending as rectangles
  const PATHS_ALL = [...PLAN.PATHS, { id: 'A', pts: PLAN.ZONE_A.street, width: PLAN.ZONE_A.width }];
  const wear = (x, z) => { let k = 1 - smooth(PLAN.HUB.r - 0.2, PLAN.HUB.r + 2.2, Math.hypot(x - PLAN.HUB.x, z - PLAN.HUB.z)); for (const P of PATHS_ALL) { const { d } = distToPolyline(P.pts, x, z); k = Math.max(k, 1 - smooth(P.width / 2 - 0.3, P.width / 2 + 1.6, d)); } return k; };
  wb.land.ground(batch('ground'), { bounds, step, heightAt: lowAt, wear, snap: (x, z) => { let q = snapOutline(x, z); const [sx, sz] = q || [x, z]; if (PLAN.onMesa(sx, sz)) q = [PLAN.mesaLine(sz) - 0.02, sz]; return q; } });
  wb.land.ground(batch('mesa'), { bounds: { x0: 38, z0: -86, x1: 86, z1: 86 }, step: step * 1.3, heightAt: (x, z) => PLAN.mesaHeight(x, z), seed: 23,
    snap: (x, z) => { let q = null; if (!PLAN.onMesa(x, z)) q = [PLAN.mesaLine(z) + 0.02, z]; const [sx, sz] = q || [x, z]; const o = snapOutline(sx, sz); return o || q; } });
  col.addHeightfield(heightAt, bounds, 'terrain');
  mark('terrain');

  // ------------------------------------------------------------------ the landmass: perimeter cliffs + underside
  const rimTop = (x, z) => heightAt(x, z);
  const fallExit = resample(C.river, 1).find((p) => !inside(p[0], p[1])); // where the river leaves the landmass
  wb.land.cliff(batch('cliffs'), { path: PLAN.OUTLINE, closed: true, top: rimTop, bottom: -19, seed: 7, uStep: lowQ ? 2.2 : 1.5, vStep: lowQ ? 1.4 : 1.0, cavities: 14, overhang: 1.1, blocks: 1.15, dip: 3, bandAmp: 0.6, fractures: 0.7, calm: fallExit ? [fallExit] : [] });
  const under = wb.land.underside(batch('cliffs'), { outline: PLAN.OUTLINE, y: -15.5, depth: 50, mossTop: false, seed: 12, step: lowQ ? 3 : 2, inset: 0.93, taper: 1.6, lumps: 0.3, stepped: false, ridges: 0.12 });
  wb.land.roots(batch('cliffs'), under.hang.slice(0, lowQ ? 10 : 28), { seed: 4, len: [3, 9] });
  // secondary rock masses hanging under the landmass (no single cone): irregular lobes at different depths
  { const lr = new Rng(19), [ocx, ocz] = [0, 0];
    for (let k = 0; k < (lowQ ? 3 : 5); k++) {
      const a = k * 2.4 + lr.range(-0.4, 0.4), d = lr.range(38, 56), lx = ocx + Math.cos(a) * d, lz = ocz + Math.sin(a) * d, r = lr.range(10, 18);
      const ol = []; for (let j = 0; j < 14; j++) { const t = (j / 14) * Math.PI * 2, rr2 = r * (0.75 + 0.35 * lr.next()); ol.push([lx + Math.cos(t) * rr2, lz + Math.sin(t) * rr2 * 0.8]); }
      // the main underside's surface at that radius (taper 1.6, inset 0.93): the lobe hangs from it, not inside it
      const R = PLAN.OUTLINE.reduce((m, [x, z]) => m + Math.hypot(x, z), 0) / PLAN.OUTLINE.length, tt = 1 - Math.pow(Math.min(0.99, d / (R * 0.93)), 1 / 1.6), ys = -15.5 - 50 * Math.pow(tt, 0.9);
      wb.land.underside(batch('cliffs'), { outline: ol, y: ys + 3, depth: lr.range(14, 26), mossTop: false, seed: 40 + k, step: lowQ ? 3 : 2, taper: 1.3, lumps: 0.3, stepped: false, ridges: 0.15 });
    } }
  // the mesa: its western wall is the lab's showcase cliff (strata, fractures, overhang, cavities)
  const mesaPath = []; for (let z = 86; z >= -86; z -= 2) { const x = PLAN.mesaLine(z); if (inside(x, z) || inside(x - 2, z)) mesaPath.push([x, z]); }
  const mesa = wb.land.cliff(batch('mesa-cliff'), { path: mesaPath, top: (x, z) => PLAN.mesaHeight(x + 0.05, z), bottom: -1.5, side: 1, seed: 31, uStep: lowQ ? 1.6 : 1.0, vStep: lowQ ? 1.1 : 0.7, cavities: 7, overhang: 1.3, fractures: 0.6, blocks: 1.2, dip: 1.6, bandAmp: 0.8 });
  for (let i = 0; i < mesaPath.length - 1; i++) { // the cliff is a wall for the player
    const [ax, az] = mesaPath[i], [bx, bz] = mesaPath[i + 1], len = Math.hypot(bx - ax, bz - az);
    col.addBox({ x: (ax + bx) / 2 + 0.3, y: 6, z: (az + bz) / 2, hx: 0.6, hy: 8, hz: len / 2 + 0.3, ry: Math.atan2(bx - ax, bz - az), walkable: false, tag: 'mesa-cliff' });
  }
  // ledges carry tufts, ferns and hanging plants
  for (const [i, L] of mesa.ledges.entries()) {
    if (i % 2) wb.flora.place(batch('mesa-cliff'), 'fern', { x: L.x, y: L.y, z: L.z, scale: 0.8, variant: i % 3 });
    else wb.flora.hanging(batch('mesa-cliff'), { x: L.x, y: L.y, z: L.z, count: 4, spread: 0.6, len: [0.6, 2], seed: i });
  }
  // invisible edge so nobody walks off the landmass (except by the river, which falls)
  for (let i = 0; i < PLAN.OUTLINE.length; i++) {
    const [ax, az] = PLAN.OUTLINE[i], [bx, bz] = PLAN.OUTLINE[(i + 1) % PLAN.OUTLINE.length], len = Math.hypot(bx - ax, bz - az);
    col.addBox({ x: (ax + bx) / 2 * 0.985, y: 0, z: (az + bz) / 2 * 0.985, hx: 0.8, hy: 30, hz: len / 2 + 0.8, ry: Math.atan2(bx - ax, bz - az), walkable: false, tag: 'edge' });
  }
  mark('landmass');

  // ------------------------------------------------------------------ zone C: island → waterfall → pool → river → edge fall
  {
    const b = batch('C-water'), I = C.island;
    const isl = wb.land.island(b, { ...I, seed: 41 });
    wb.land.roots(b, isl.hang, { seed: 5, len: [1.5, 5] });
    // rocks still clinging under the island (it was torn from the ground, not cut out)
    { const rr = new Rng(44); for (let k = 0; k < 7; k++) { const h = isl.hang[(k * 3) % isl.hang.length]; if (!h) break; const sc = rr.range(0.7, 1.6); b.instance('boulder6-' + (k % 5), wb.land.boulder(k % 5), 'strata', mat(h.x * 0.9 + I.x * 0.1, h.y - sc * 0.3, h.z * 0.9 + I.z * 0.1, rr.range(0, 6), Math.PI + rr.range(-0.3, 0.3), 0, sc, sc * 1.6, sc), 0xffffff); } }
    for (const [k, h] of isl.hang.entries()) if (k % 2 === 0) wb.flora.hanging(b, { x: h.x, y: h.y, z: h.z, count: 3, spread: 0.4, len: [1, 3], seed: 100 + k, glow: 0.5 });
    // island top: a small grove, ferns and the spring (source pool + channel to the lip)
    const tops = [[I.x + 2.5, I.z + 2.5], [I.x - 3, I.z - 1.5], [I.x + 1, I.z - 4]];
    for (const [k, [x, z]] of tops.entries()) { const t = wb.trees.place(b, { family: k === 0 ? 'blossom' : k === 1 ? 'slender' : 'biolum', x, z, y: isl.topAt(x, z) - 0.1, variant: k, lod: 'hi', scale: 0.8 }); trees.push({ x, z, family: t.family }); }
    wb.flora.meadow(b, { x: I.x, z: I.z, r: I.r * 0.75, heightAt: isl.topAt, mix: { grass: 5, fern: 2, flower: 1.5, moss: 1 }, accept: (x, z) => distToPolyline(isl.channel, x, z).d > 1.0 && Math.hypot(x - isl.spring[0], z - isl.spring[1]) > 1.6, seed: 43, density: lowQ ? 0.6 : 1 });
    const springY = isl.topAt(isl.spring[0], isl.spring[1]) + 0.35;
    wb.land.pool(b, { x: isl.spring[0], y: springY, z: isl.spring[1], r: 1.3 });
    const lipY = I.y + 0.05;
    wb.land.river(b, { path: isl.channel, width: 0.9, surfaceAt: (s, x, z) => Math.min(springY, Math.max(lipY, isl.topAt(x, z) + 0.3)) });
    const fall = wb.land.waterfall(b, { lip: [isl.lip[0], lipY, isl.lip[1]], dir: isl.lipDir, width: 2.0, bottom: lowAt(pool.x, pool.z) + 1.0, strands: 6, seed: 9 });
    stats.fall = fall.impact && fall.impact.toArray().map((v) => Math.round(v * 10) / 10);
    // the plunge pool where the fall lands; the river leaves it
    const poolY = PLAN.lowHeight(pool.x, pool.z) - 0.45;
    wb.land.pool(b, { x: pool.x, y: poolY, z: pool.z, r: pool.r + 0.6 });
    let last = poolY;
    const riverInside = []; for (const p of resample(C.river, 1)) { riverInside.push(p); if (!inside(p[0], p[1])) break; }
    wb.land.river(b, { path: riverInside, width: 3.6, surfaceAt: (s, x, z) => (last = Math.min(last, PLAN.lowHeight(x, z) - 0.45)) });
    // the river leaves the landmass: a second waterfall falls into the void along the cliff
    const [ex, ez] = riverInside[riverInside.length - 1], [px, pz] = riverInside[riverInside.length - 2];
    const d = [ex - px, ez - pz], dl = Math.hypot(...d);
    wb.land.waterfall(b, { lip: [ex, last, ez], dir: [d[0] / dl, d[1] / dl], width: 3.2, bottom: -40, strands: 5, seed: 13, mist: false });
    // banks: boulders, reeds and ferns along the river and around the pool
    const bankPts = []; const rr = new Rng(55);
    for (const [x, z] of resample(C.river, 5).slice(0, -1)) for (const s of [-1, 1]) if (rr.chance(0.55)) bankPts.push([x + s * rr.range(2.4, 3.6), z + rr.range(-1, 1)]);
    for (let k = 0; k < 7; k++) { const a = (k / 7) * 6.28 + 0.4; bankPts.push([pool.x + Math.cos(a) * (pool.r + 1.8), pool.z + Math.sin(a) * (pool.r + 1.8)]); }
    obstacles.push(...wb.land.boulders(b, { points: bankPts.filter(([x, z]) => distToPolyline(PLAN.PATHS[2].pts, x, z).d > 2.5), heightAt: lowAt, size: [0.4, 1.1], seed: 56 }));
    wb.flora.meadow(b, { x: 28, z: 25, r: 22, heightAt: lowAt, mix: { grass: 6, fern: 2, flower: 1, moss: 0.6, bulbs: 0.3 }, seed: 57, density: lowQ ? 0.35 : midQ ? 0.45 : 0.6,
      accept: (x, z) => { const d = distToPolyline(C.river, x, z).d; return d > 1.9 && d < 9 && inside(x, z) && !PLAN.onMesa(x + 1, z) && distToPolyline(PLAN.PATHS[2].pts, x, z).d > 1.8; } });
    // a footbridge carries the path over the river
    const A = new Vector3(19.5, lowAt(19.5, 14.4) + 0.12, 14.4), B2 = new Vector3(28.5, lowAt(28.5, 15.6) + 0.12, 15.6);
    wb.bridges.generate({ a: A, b: B2, width: 2.2, type: 'plank', seed: 82 }, b);
    for (let k = 0; k < 9; k++) { // walkable deck (the planks sag a little: the boxes follow the curve)
      const t = (k + 0.5) / 9, p = A.clone().lerp(B2, t), sag = Math.sin(Math.PI * t) * A.distanceTo(B2) * 0.06 * 0.9;
      col.addBox({ x: p.x, y: p.y - sag - 0.05, z: p.z, hx: 1.1, hy: 0.05, hz: A.distanceTo(B2) / 18 + 0.1, ry: Math.atan2(B2.x - A.x, B2.z - A.z), walkable: true, solid: false, tag: 'bridge' });
    }
  }
  mark('zoneC');

  // ------------------------------------------------------------------ zone B: forest, garden, great tree
  {
    const b = batch('B'), F = PLAN.ZONE_B.forest, G = PLAN.ZONE_B.garden;
    const rng = new Rng(71);
    const clear = (x, z) => PLAN.PATHS.every((p) => distToPolyline(p.pts, x, z).d > 3) && Math.hypot(x - G.x, z - G.z) > G.r + 2 && Math.hypot(x - PLAN.ZONE_B.greatTree[0], z - PLAN.ZONE_B.greatTree[1]) > 9 && inside(x, z) && PLAN.nearestOnPolygon(PLAN.OUTLINE, x, z)[2] > 4;
    const pts = poissonDisk(rng, { x0: F.x - F.r - 10, z0: F.z - F.r - 14, x1: F.x + F.r, z1: F.z + F.r + 14, radius: lowQ ? 6.5 : 4.6, accept: (x, z) => (Math.hypot((x - F.x) * 0.8, z - F.z) < F.r + 10 && clear(x, z) ? 1 : 0) }).map((p) => [p.x, p.z]);
    const near = (x, z) => PLAN.PATHS.some((p) => distToPolyline(p.pts, x, z).d < (midQ ? 4.5 : 9));
    const placed = wb.trees.forest(b, { points: pts, heightAt, families: (x, z) => (x < -54 ? rng.weighted({ slender: 2, broad: 1, dead: 0.3 }) : rng.weighted({ broad: 2, slender: 1, biolum: 0.8, spiral: 0.4, willow: 0.4 })), lod: (x, z) => (near(x, z) && !lowQ ? 'hi' : 'lo'), seed: 72 });
    for (const t of placed) { col.addCylinder({ x: t.x, z: t.z, r: Math.max(0.3, t.r * 1.2), y0: -5, y1: 12, tag: 'tree' }); trees.push(t); }
    // understorey: ferns and moss in the shade, flowers in the clearings
    wb.flora.meadow(b, { x: F.x, z: F.z, r: F.r + 8, heightAt, mix: { fern: 4, grass: 4, moss: 2, mushrooms: 1, bush: 1.2, flower: 0.6 }, seed: 73, density: lowQ ? 0.25 : midQ ? 0.3 : 0.42, accept: (x, z) => clear(x, z) || (inside(x, z) && !PLAN.PATHS.some((p) => distToPolyline(p.pts, x, z).d < 1.6) && Math.hypot(x - G.x, z - G.z) > G.r + 1) });
    // the great tree on its knoll, with a ring of mushrooms and bulbs
    const [gx, gz] = PLAN.ZONE_B.greatTree, gt = wb.trees.place(b, { family: 'monumental', x: gx, z: gz, y: heightAt(gx, gz) - 0.2, variant: 0, lod: 'hi' });
    col.addCylinder({ x: gx, z: gz, r: gt.trunkR * 1.6, y0: -5, y1: 20, tag: 'great-tree' }); trees.push({ x: gx, z: gz, family: 'monumental' });
    for (let k = 0; k < 9; k++) { const a = (k / 9) * 6.28, r = 5 + (k % 3); wb.flora.place(b, k % 3 ? 'mushrooms' : 'bulbs', { x: gx + Math.cos(a) * r, z: gz + Math.sin(a) * r, y: heightAt(gx + Math.cos(a) * r, gz + Math.sin(a) * r), variant: k % 3 }); }
    // the garden: flower beds in drifts around a small round lawn, bushes at the back
    wb.flora.meadow(b, { x: G.x, z: G.z, r: G.r, heightAt, mix: { flower: 6, grass: 2, bush: 1.4, bulbs: 0.6 }, seed: 74, density: lowQ ? 0.7 : 1.2, accept: (x, z) => distToPolyline(PLAN.PATHS[1].pts, x, z).d > 1.3 && distToPolyline(PLAN.PATHS[0].pts, x, z).d > 1.6 });
    // rocks emerge from the hills
    obstacles.push(...wb.land.boulders(b, { points: poissonDisk(new Rng(75), { x0: -72, z0: -40, x1: -18, z1: 46, radius: 9, accept: (x, z) => (clear(x, z) ? 0.4 : 0) }).map((p) => [p.x, p.z]), heightAt, size: [0.6, 1.8], seed: 76 }));
    stats.forest = placed.length;
  }
  mark('zoneB');

  // ------------------------------------------------------------------ colliders from the architecture kit
  const addColliders = (list) => { for (const c of list) { if (c.box) col.addBox({ walkable: false, ...c.box }); else if (c.cyl) col.addCylinder(c.cyl); } };
  const buildings = [];

  // ------------------------------------------------------------------ zone A: the architecture street
  {
    const b = batch('A'), A = PLAN.ZONE_A;
    for (const L of A.lots) {
      const ry = L.side < 0 ? Math.PI / 2 : -Math.PI / 2, fx = L.side * (A.width / 2 + 0.8);
      if (L.kind === 'interior') {
        const r = wb.arch.interiorHouse(b, { x: fx + L.side * 3.15, y: 0, z: L.z, ry, seed: 17 });
        emitters.push(...r.emitters); addColliders(r.colliders); buildings.push({ id: L.id, x: fx + L.side * 3.15, z: L.z, door: r.door, inside: r.inside, floorY: r.floorY, mezzY: r.mezzY, mezz: r.mezz, stairWalk: r.stairWalk });
        continue;
      }
      const opts = Object.fromEntries(Object.entries({ style: L.style, roof: L.roof, bays: L.bays, floors: L.floors, tint: L.tint }).filter(([, v]) => v !== undefined));
      const info = wb.buildings.generate({ ...opts, x: fx, y: 0, z: L.z, ry, seed: 600 + buildings.length * 7, sides: true, roofDetail: true, warm: true, lit: 0.55 }, b);
      emitters.push(...info.emitters);
      const c = info.collider;
      if (c.round) { col.addCylinder({ x: c.center.x, z: c.center.z, r: c.round, y0: -1, y1: info.height, tag: 'building' }); for (const cp of info.portico.columns) col.addCylinder({ x: cp.x, z: cp.z, r: 0.32, y0: -1, y1: 5, tag: 'column' }); }
      else col.addBox({ x: c.center.x, y: info.height / 2, z: c.center.z, hx: c.w / 2, hy: info.height / 2, hz: c.d / 2, ry: c.ry, walkable: false, tag: 'building' });
      if (L.shop) { // awning and a hanging sign: the shop reads as a shop
        const p = info.params, M = mat(p.x, 0, p.z, p.ry), at = new Vector3(0, 0, 0.02).applyMatrix4(M);
        wb.props.awning(b, { x: at.x, y: p.plinth, z: at.z, ry: p.ry, w: Math.min(p.width - 0.6, 6.2), h: p.groundH - 0.55, color: 0xaf3db6 });
        const sg = new Vector3(-p.width / 2 + 0.4, 0, 0.05).applyMatrix4(M); wb.props.sign(b, { x: sg.x, y: 0, z: sg.z, ry: p.ry, h: p.plinth + p.groundH - 0.2, color: 0xf0a56f });
        for (const [dx, k] of [[1.6, 'crate'], [2.3, 'barrel']]) { const q = new Vector3(dx, 0, 0.9).applyMatrix4(M); wb.props[k](b, { x: q.x, y: 0, z: q.z, ry: 0.3 }); col.addCylinder({ x: q.x, z: q.z, r: 0.42, y0: -1, y1: 1, tag: k }); }
      }
      buildings.push({ id: L.id, x: c.center.x, z: c.center.z, height: info.height });
    }
    // the monumental building closes the street: a peristyle temple on its stepped platform
    const [ex, ez] = A.end, tp = wb.arch.temple(b, { x: ex, y: 0, z: ez - 1, ry: 0, cols: 6, sideCols: 7, colH: 6.0, seed: 5 });
    emitters.push(...tp.emitters); addColliders(tp.colliders); buildings.push({ id: 'temple', x: ex, z: ez - 1 });
    // street lamps on both sides, benches, planters with flowers between houses
    for (const z of [-11, -19, -28, -39]) for (const sd of [-1, 1]) { const x = sd * (A.width / 2 + 0.35); emitters.push(...wb.props.lampPost(b, { x, y: 0.04, z: z + (sd > 0 ? 3 : 0), ry: sd > 0 ? -Math.PI / 2 : Math.PI / 2, height: 3.6, arms: 1 }).emitters); col.addCylinder({ x, z: z + (sd > 0 ? 3 : 0), r: 0.2, y0: -1, y1: 4, tag: 'lamp' }); }
    for (const [x, z] of [[-3.6, -19.4], [3.6, -29], [-3.6, -40.5]]) wb.flora.meadow(b, { x, z, r: 0.9, heightAt, mix: { flower: 3, grass: 1 }, seed: Math.round(z * 3), density: 4 });
  }
  mark('zoneA');

  // ------------------------------------------------------------------ zone B: the garden pavilion
  {
    const G = PLAN.ZONE_B.garden, r = wb.arch.pavilion(batch('B'), { x: G.x, y: heightAt(G.x, G.z) - 0.02, z: G.z, ry: Math.PI, r: 2.6, h: 2.8 });
    emitters.push(...r.emitters); addColliders(r.colliders); buildings.push({ id: 'pavilion', x: G.x, z: G.z, open: true, colliders: r.colliders.length });
  }

  // ------------------------------------------------------------------ zone C: ruins at the foot of the mesa, observatory and cosmic arches above
  {
    const b = batch('C-ruins'), R = C.ruins, rng = new Rng(91), y0 = heightAt(R.x, R.z);
    const ry = -0.35, M = mat(R.x, y0, R.z, ry), at = (lx, lz) => new Vector3(lx, 0, lz).applyMatrix4(M);
    const put = (mk, g, lx, ly, lz, lry = 0, color = 0xffffff, rx = 0, rz = 0) => b.add(mk, g, M.clone().multiply(mat(lx, ly, lz, lry, rx, rz)), { color });
    // broken stylobate: slabs, some tilted and sunk, gaps where they are missing
    for (let i = -3; i <= 3; i++) for (let j = -2; j <= 2; j++) if (rng.chance(0.72)) put('stone', box(1.9, 0.35, 1.9), i * 2, -0.15 - rng.range(0, 0.15), j * 2, rng.range(-0.04, 0.04), new Color(0xd8c0a8).multiplyScalar(rng.range(0.75, 0.95)), rng.range(-0.05, 0.05), rng.range(-0.05, 0.05));
    // a row of columns: one still carries a piece of architrave, the others are broken at various heights
    const hs = [5.6, 5.6, 2.2, 3.4, 0.9, 1.6];
    hs.forEach((h, i) => { const lx = -5 + i * 2, lz = -3.2; if (h > 5) wb.arch.column(put, lx, 0.2, lz, h, 0.3); else wb.arch.brokenColumn(put, lx, 0.2, lz, h, 0.3, 50 + i); const w = at(lx, lz); col.addCylinder({ x: w.x, z: w.z, r: 0.42, y0: y0 - 1, y1: y0 + h + 0.3, tag: 'ruin' }); });
    put('stone', box(2.9, 0.6, 0.8), -4, 5.8, -3.2, 0, 0xe8dcc8);
    // fallen drums and a toppled capital in the grass
    for (const [lx, lz, a] of [[-1.5, 1.6, 0.4], [0.6, 2.4, 1.2], [3.2, 0.8, -0.3]]) put('stone', wb.arch.drum(0.3, 0.9, 60 + lx), lx, 0.3, lz, a, 0xd8c8b8, 0, Math.PI / 2);
    // an arch wall fragment with a jagged top, vines climbing it
    const aw = archWall(4.2, 4.4, 2.0, 2.4, 0.7); { const p = aw.attributes.position; for (let i = 0; i < p.count; i++) if (p.getY(i) > 3.5) p.setY(i, p.getY(i) - rng.range(0, 1.6) * Math.abs(Math.sin(p.getX(i) * 2.1))); aw.computeVertexNormals(); }
    put('stone', aw, 4.5, 0.2, 2.6, Math.PI / 2 + 0.1, 0xd8c0a8);
    const wv = (lx, ly, lz) => at(lx, lz).setY(y0 + ly);
    wb.flora.vine(b, [wv(4.2, 0.2, 1.2), wv(4.25, 1.4, 1.3), wv(4.2, 2.6, 1.0), wv(4.25, 3.4, 1.6), wv(4.2, 3.6, 2.4)], { seed: 3 });
    wb.flora.vine(b, [wv(-5.3, 0.2, -3.2), wv(-5.25, 1.6, -3.0), wv(-5.35, 3.0, -3.3), wv(-5.25, 4.6, -3.1)], { seed: 4 });
    const w = at(4.5, 2.6); col.addBox({ x: w.x, y: y0 + 2, z: w.z, hx: 0.4, hy: 2, hz: 2.1, ry: ry + Math.PI / 2 + 0.1 + Math.PI / 2, walkable: false, tag: 'ruin' });
    wb.flora.meadow(b, { x: R.x, z: R.z, r: 8, heightAt, mix: { grass: 4, fern: 2, moss: 2, flower: 1 }, seed: 92, density: 0.9, accept: (x, z) => distToPolyline(PLAN.PATHS[2].pts, x, z).d > 1.6 });
    // the observatory stands on the mesa, seen from below against the sky
    const ox = 63, oz = -18, ob = wb.arch.observatory(batch('mesa'), { x: ox, y: PLAN.mesaHeight(ox, oz) - 0.1, z: oz, ry: -1.3, r: 3.6, h: 7 });
    emitters.push(...ob.emitters); addColliders(ob.colliders); buildings.push({ id: 'observatory', x: ox, z: oz });
    for (const [x, z] of [[58, -4], [61, 8], [66, -30], [57, 20]]) { const t = wb.trees.place(batch('mesa'), { family: z > 0 ? 'crystal' : 'slender', x, z, y: PLAN.mesaHeight(x, z) - 0.1, variant: 1, lod: 'lo' }); trees.push({ x, z, family: t.family }); }
    wb.flora.meadow(batch('mesa'), { x: 62, z: 0, r: 16, heightAt: PLAN.mesaHeight, mix: { grass: 5, fern: 1, flower: 1 }, seed: 94, density: 0.3, accept: (x, z) => PLAN.onMesa(x - 1.5, z) && inside(x, z) });
  }
  // cosmic structure: a tilted halo and orbiting shards above the mesa (animated by Lab.update)
  const cosmic = new Group(); cosmic.name = 'cosmic';
  {
    const cb = wb.batch(), K = C.cosmic, rng = new Rng(97);
    cb.add('cosmic', new TorusGeometry(6.5, 0.16, 8, 96), null, { color: new Color(0.4, 1.4, 1.8) });
    cb.add('cosmic', new TorusGeometry(5.2, 0.07, 6, 80, Math.PI * 1.4), mat(0, 0, 0, 0, 0.3, 0.2), { color: new Color(1.6, 0.6, 1.7) });
    for (let k = 0; k < 14; k++) { const a = (k / 14) * Math.PI * 2, r = 6.5 + rng.range(-0.4, 0.4); cb.add('cosmic', new OctahedronGeometry(0.5, 0).scale(0.45, rng.range(1.6, 3.2), 0.45), mat(Math.cos(a) * r, rng.range(-0.6, 0.6), Math.sin(a) * r, a, rng.range(-0.3, 0.3)), { color: new Color(rng.pick([0x0b8fa3, 0xaf3db6, 0x3f2f7b, 0xf0a56f])).multiplyScalar(1.6) }); }
    cb.add('glow', new SphereGeometry(0.7, 16, 12), null, { color: new Color(2.6, 2.0, 2.8) });
    const g = cb.build('cosmic'); cosmic.add(g); cosmic.position.set(K.x, K.y, K.z); cosmic.rotation.set(0.5, 0, 0.25); root.add(cosmic);
  }
  mark('zoneC2');

  // ------------------------------------------------------------------ zone D: the village green and the fantasy house
  {
    const b = batch('D'), Gd = PLAN.ZONE_D.green;
    const fh = wb.arch.fantasyHouse(b, { x: Gd.x - 9, y: 0, z: Gd.z + 4, ry: 0.9, seed: 13 }); emitters.push(...fh.emitters); addColliders(fh.colliders); buildings.push({ id: 'fantasy', x: Gd.x - 9, z: Gd.z + 4 });
    wb.flora.meadow(b, { x: Gd.x, z: Gd.z, r: Gd.r + 6, heightAt, mix: { grass: 5, flower: 2.5, bush: 0.6, moss: 0.5 }, seed: 81, density: lowQ ? 0.3 : 0.55, accept: (x, z) => Math.hypot(x - Gd.x, z - Gd.z) > 1.8 && distToPolyline(PLAN.PATHS[3].pts, x, z).d > 1.6 && Math.hypot(x - (Gd.x - 9), z - (Gd.z + 4)) > 4.5 });
    for (const [x, z, f] of [[Gd.x + 10, Gd.z - 4, 'blossom'], [Gd.x + 7, Gd.z + 9, 'willow'], [Gd.x - 13, Gd.z - 6, 'broad']]) { wb.trees.place(b, { family: f, x, z, y: heightAt(x, z) - 0.1, variant: 2, lod: 'hi' }); col.addCylinder({ x, z, r: 0.45, y0: -2, y1: 8, tag: 'tree' }); trees.push({ x, z, family: f }); }
    for (const a of [0.6, 2.4, 4.3]) { const x = Gd.x + Math.cos(a) * 4.6, z = Gd.z + Math.sin(a) * 4.6, ryb = Math.atan2(x - Gd.x, z - Gd.z); wb.props.bench(b, { x, y: heightAt(x, z), z, ry: ryb }); col.addBox({ x, y: 0.25, z, hx: 0.85, hy: 0.25, hz: 0.3, ry: ryb, walkable: false, tag: 'bench' }); }
    emitters.push(...wb.props.lampPost(b, { x: Gd.x + 1.5, y: heightAt(Gd.x + 1.5, Gd.z - 6), z: Gd.z - 6, height: 3.4, arms: 2 }).emitters);
    // the well at the heart of the green: coursed stone drum, dark water, a little tiled roof on posts
    {
      const y0 = heightAt(Gd.x, Gd.z) - 0.05, wr = new Rng(91);
      b.add('stone', cyl(1.25, 1.2, 0.25, 20), mat(Gd.x, y0 - 0.05, Gd.z), { color: 0xb8a898 });
      for (let k = 0; k < 4; k++) b.add('stone', cyl(1.05 - k * 0.01, 1.04 - k * 0.01, 0.2, 18).scale(1, 1, 1), mat(Gd.x, y0 + 0.2 + k * 0.21, Gd.z, k * 0.3), { color: new Color(0xd0c0b0).multiplyScalar(wr.range(0.8, 1.05)).getHex() });
      b.add('stone', new TorusGeometry(1.0, 0.09, 6, 24).rotateX(Math.PI / 2), mat(Gd.x, y0 + 1.06, Gd.z), { color: 0xe0d4c4 });
      wb.land.pool(b, { x: Gd.x, y: y0 + 0.62, z: Gd.z, r: 0.92, seg: 20, rings: 2 });
      for (const sd of [-1, 1]) b.add('wood', box(0.14, 2.3, 0.14), mat(Gd.x + sd * 0.95, y0 + 0.9, Gd.z), { color: 0x5a3a30 });
      b.add('wood', box(2.2, 0.1, 0.1), mat(Gd.x, y0 + 2.75, Gd.z), { color: 0x4a2e28 });
      b.add('roof', gableRoof(2.6, 1.8, 0.8), mat(Gd.x, y0 + 3.15, Gd.z, Math.PI / 2), { color: 0x6a4a8a });
      b.add('wood', cyl(0.05, 0.05, 1.4, 6), mat(Gd.x, y0 + 2.2, Gd.z, 0, 0, Math.PI / 2).multiply(mat(0, -0.7, 0)), { color: 0x4a2e28 });
      b.add('wood', cyl(0.17, 0.2, 0.26, 10), mat(Gd.x + 0.3, y0 + 1.15, Gd.z + 0.75), { color: 0x6a4a36 });
      col.addCylinder({ x: Gd.x, z: Gd.z, r: 1.3, y0: -2, y1: 4, tag: 'well' });
      buildings.push({ id: 'well', x: Gd.x, z: Gd.z });
    }
  }
  mark('zoneD');

  // ------------------------------------------------------------------ paths and hub (zone F walks on them)
  {
    const b = batch('paths');
    const PG = { post: cyl(0.07, 0.1, 0.62, 6), cap: cyl(0.13, 0.08, 0.05, 6), light: new SphereGeometry(0.12, 8, 6).scale(1, 1.3, 1), pool: new CircleGeometry(2.6, 20).rotateX(-Math.PI / 2) };
    for (const P of [...PLAN.PATHS, { id: 'A', pts: PLAN.ZONE_A.street, width: PLAN.ZONE_A.width }]) {
      const pts = resample(P.pts, 0.8);
      // the walking path is the lightest ground surface (art-director review: the river read as the path)
      b.add('cobble', ribbon(pts, P.width, { heightAt, lift: 0.04 }), null, { color: P.id === 'A' ? new Color(1.2, 1.12, 1.18) : new Color(1.4, 1.22, 1.05), uvScale: 1.6 });
      // rounded ends: a path never stops on a hard rectangle (AD review: 13, 16, 20-F-4)
      // the cap follows the terrain vertex by vertex (C12's flat disc sank into slopes: 20-F-4 kept a straight edge)
      for (const [ex, ez] of [P.pts[0], P.pts[P.pts.length - 1]]) {
        const cap = new CircleGeometry(P.width / 2, 16).rotateX(-Math.PI / 2), cp = cap.attributes.position;
        for (let k = 0; k < cp.count; k++) { const x = ex + cp.getX(k), z = ez + cp.getZ(k); cp.setXYZ(k, x, heightAt(x, z) + 0.035, z); }
        cap.computeVertexNormals();
        b.add('cobble', cap, null, { color: P.id === 'A' ? new Color(1.2, 1.12, 1.18) : new Color(1.4, 1.22, 1.05), uvScale: 1.6 });
      }
      // low path lanterns every ~8 m, alternating sides: the path stays readable at night on a phone
      if (P.id !== 'A') {
        const lr = new Rng(P.id.length * 31 + 7); let side = 1;
        for (const [x0, z0] of resample(P.pts, 6).slice(1, -1)) { if (lr.chance(0.25)) continue; const x = x0 + lr.range(-1.2, 1.2) * 0.6, z = z0 + lr.range(-1.2, 1.2) * 0.6;
          const { i } = distToPolyline(P.pts, x, z), [ax, az] = P.pts[i], [bx, bz] = P.pts[i + 1], l = Math.hypot(bx - ax, bz - az) || 1, nx = -(bz - az) / l, nz = (bx - ax) / l;
          const px = x + nx * side * (P.width / 2 + 0.45), pz = z + nz * side * (P.width / 2 + 0.45), py = heightAt(px, pz); side = -side;
          if (col.collide(px, pz, py, 0.3).x !== px) continue; // never inside an obstacle
          b.instance('path-post', PG.post, 'stone', mat(px, py - 0.05, pz, lr.range(0, 6)), 0x8a7a8a);
          b.instance('path-cap', PG.cap, 'stone', mat(px, py + 0.57, pz), 0x6a5a6a);
          b.instance('path-light', PG.light, 'glow', mat(px, py + 0.5, pz), new Color(1.5, 0.82, 0.32)); b.instance('path-pool', PG.pool, 'lightpool', mat(px, py + 0.07, pz), 0xffffff);
          stats.pathLights = (stats.pathLights || 0) + 1;
        }
      }
      // edging stones every metre or so (not a kerb: irregular, half-buried)
      const rr = new Rng(P.id.length * 13);
      for (const [x, z] of resample(P.pts, 1.3)) for (const s of [-1, 1]) if (rr.chance(0.3)) {
        const { i } = distToPolyline(P.pts, x, z), [ax, az] = P.pts[i], [bx, bz] = P.pts[i + 1], l = Math.hypot(bx - ax, bz - az) || 1, nx = -(bz - az) / l, nz = (bx - ax) / l;
        const px = x + nx * s * (P.width / 2 + 0.25), pz = z + nz * s * (P.width / 2 + 0.25), v = rr.int(0, 4), sc = rr.range(0.16, 0.3);
        b.instance('pebble-' + (v % 3), peb[v % 3], 'strata', mat(px, heightAt(px, pz) - sc * 0.3, pz, rr.range(0, 6), 0, 0, sc * 1.1, sc, sc * 1.1), new Color(0x6a5a78).multiplyScalar(rr.range(0.8, 1.15)));
      }
    }
    const H = PLAN.HUB;
    // the hub ring carries 6 lanterns between the path mouths
    for (let k = 0; k < 6; k++) { const a = (k / 6) * Math.PI * 2 + 0.26, px = H.x + Math.cos(a) * (H.r + 0.55), pz = H.z + Math.sin(a) * (H.r + 0.55), py = heightAt(px, pz);
      if (PATHS_ALL.some((P) => distToPolyline(P.pts, px, pz).d < P.width / 2 + 0.3)) continue;
      b.instance('path-post', PG.post, 'stone', mat(px, py - 0.05, pz, a), 0x8a7a8a); b.instance('path-cap', PG.cap, 'stone', mat(px, py + 0.57, pz), 0x6a5a6a); b.instance('path-light', PG.light, 'glow', mat(px, py + 0.5, pz), new Color(1.5, 0.82, 0.32)); b.instance('path-pool', PG.pool, 'lightpool', mat(px, py + 0.07, pz), 0xffffff); stats.pathLights = (stats.pathLights || 0) + 1; }
    b.add('cobble', new CircleGeometry(H.r, 48).rotateX(-Math.PI / 2), mat(H.x, 0.05, H.z), { color: 0xf4ecf4, uvScale: 1.4 });
    b.add('marble', new RingGeometry(H.r - 0.4, H.r + 0.2, 64).rotateX(-Math.PI / 2), mat(H.x, 0.07, H.z), { color: 0xfff4e8, uvScale: 1 });
  }
  mark('paths');

  // ------------------------------------------------------------------ ground cover over the whole plateau
  // art-director review: "uniform empty slab ground" between the zones. A sparse layer of tufts, moss,
  // ferns and a few flowers, plus pebble clusters, everywhere that is not a path, water or a building.
  {
    const b = batch('cover'), rr = new Rng(131);
    const free = (x, z, m = 0.6) => {
      if (!inside(x, z) || PLAN.onMesa(x + 1, z)) return false;
      if (Math.hypot(x - PLAN.HUB.x, z - PLAN.HUB.z) < PLAN.HUB.r + m) return false;
      for (const P of PATHS_ALL) if (distToPolyline(P.pts, x, z).d < P.width / 2 + m) return false;
      if (distToPolyline(C.river, x, z).d < 2.4 || Math.hypot(x - pool.x, z - pool.z) < pool.r + 1) return false;
      const y = heightAt(x, z), q = col.collide(x, z, y, 0.4); return q.x === x && q.z === z;
    };
    stats.cover = wb.flora.meadow(b, { x: 0, z: 0, r: 78, heightAt, mix: { grass: 3, moss: 3, fern: 1, flower: 0.8 }, seed: 133, density: lowQ ? 0.028 : 0.04, accept: (x, z) => free(x, z) }).total;
    let pebbles = 0;
    for (let k = 0; k < (lowQ ? 70 : 130); k++) {
      const a = rr.range(0, 6.28), d = 76 * Math.sqrt(rr.next()), cx = Math.cos(a) * d, cz = Math.sin(a) * d;
      if (!free(cx, cz, 1)) continue;
      for (let i = 0, n = rr.int(2, 5); i < n; i++) {
        const px = cx + rr.range(-0.9, 0.9), pz = cz + rr.range(-0.9, 0.9), sc = rr.range(0.12, 0.38) * (i === 0 ? 1.6 : 1);
        b.instance('pebble-' + (i % 3), peb[i % 3], 'strata', mat(px, heightAt(px, pz) - sc * 0.35, pz, rr.range(0, 6), rr.range(-0.2, 0.2), 0, sc, sc * rr.range(0.6, 0.9), sc), new Color(0x5a4a68).multiplyScalar(rr.range(0.8, 1.2)));
        pebbles++;
      }
    }
    stats.pebbles = pebbles;
  }
  mark('cover');

  // ------------------------------------------------------------------ assemble
  const groups = {};
  for (const [k, b] of Object.entries(areas)) { const g = b.build(k, { bake: 24000 }); g.name = 'area:' + k; root.add(g); groups[k] = g; }
  mark('assemble');
  return {
    root, groups, collision: col, heightAt, lowAt, emitters, builder: wb, trees, obstacles, buildings, cosmic, zoneAt,
    stats: { ...stats, ms: Object.fromEntries(Object.entries(T).map(([k, v]) => [k, Math.round(v - T.start)])), trees: trees.length, colliders: { boxes: col.boxes.length, cylinders: col.cylinders.length } },
    dispose() { root.parent?.remove(root); wb.dispose(); },
  };
}
