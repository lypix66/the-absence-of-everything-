// ABSOLUTE_VISUAL_EVOLUTION_LAB — layout (phase 06). Pure data + pure functions (tested in Node).
//
//            N  (zone A: architecture street, monumental building at its end)
//                         |
//   zone B  forest ---- HUB ---- footbridge ---- zone C: island → waterfall → pool → river
//   garden, great tree    |                      ruins at the foot of the mesa cliff,
//                         |                      cosmic arches above the mesa
//            S  (zone D: village green, Kai and the inhabitants)
//
// The whole lab is one floating landmass (irregular outline, stratified perimeter cliffs,
// layered underside). Zone E = the 4 lighting presets (keys 1–4 or ?preset=). Zone F = TOUR,
// the walking route at player height through every zone.
import { fbm } from '../../procgen/core/rng.js';

export const SEED = 6060;
const smooth = (e0, e1, x) => { const t = Math.min(1, Math.max(0, (x - e0) / (e1 - e0))); return t * t * (3 - 2 * t); };

// landmass outline (closed, counter-clockwise seen from above)
export const OUTLINE = Array.from({ length: 56 }, (_, i) => {
  const a = (i / 56) * Math.PI * 2, r = 74 * (0.9 + 0.16 * fbm(Math.cos(a) * 1.4, Math.sin(a) * 1.4, { seed: 21, octaves: 3 }));
  return [Math.round(Math.cos(a) * r * 100) / 100, Math.round(Math.sin(a) * r * 1.0 * 100) / 100];
});

// the mesa (east): its cliff runs north–south along mesaLine(z)
export const MESA = { height: 11 };
export const mesaLine = (z) => 52 + 3 * Math.sin(z * 0.09) + 2 * Math.sin(z * 0.23 + 1);

export const HUB = { x: 0, z: 0, r: 9 };
export const ZONE_A = {
  street: [[0, -9], [0, -22], [1.2, -33], [0, -44]], width: 5, end: [0, -53],
  // front-middle points on the street (side: -1 west, +1 east), style
  lots: [
    { id: 'house', side: -1, z: -14, style: 'townhouse', roof: 'gable', bays: 3, floors: 3, tint: 0xe8b4c4 },
    { id: 'interior', side: -1, z: -24.5, kind: 'interior' },
    { id: 'shop', side: -1, z: -35, style: 'workshop', roof: 'gable-street', bays: 3, floors: 2, shop: true },
    { id: 'tower', side: 1, z: -13.5, style: 'tower', roof: 'hip', bays: 2, floors: 5 },
    { id: 'townhouse', side: 1, z: -23, style: 'townhouse', roof: 'gable-street', bays: 3, floors: 3, tint: 0xc4b0e8 },
    { id: 'rotunda', side: 1, z: -34.5, style: 'rotunda' },
  ],
};
export const ZONE_B = { forest: { x: -46, z: 4, r: 22 }, garden: { x: -22, z: 14, r: 8 }, greatTree: [-30, -16] };
export const ZONE_C = {
  island: { x: 33, y: 17, z: -12, r: 7.5, depth: 11, lipAngle: 2.6 },
  river: [[22, -6], [25.5, 4], [23.5, 15], [28, 27], [33, 38], [32.5, 50], [37, 62], [40, 76]],
  ruins: { x: 42, z: -24 },
  cosmic: { x: 64, z: 6, y: 22 },
};
export const ZONE_D = { green: { x: 2, z: 36, r: 12 } };
export const BRIDGE = { x: 23.8, z: 15, ry: Math.PI / 2 - 0.1, length: 8 };

// paths (cobble ribbons) linking the zones; the tour follows them
export const PATHS = [
  { id: 'to-B', pts: [[-8, 2], [-16, 6], [-22, 8], [-30, 6], [-38, 2]], width: 2.4 },
  { id: 'garden', pts: [[-22, 8], [-22, 20]], width: 1.8 },
  { id: 'to-C', pts: [[8, 2], [14, 6], [19.5, 14.4], [28.5, 15.6], [34, 8], [38, -6], [41, -18]], width: 2.4 },
  { id: 'to-D', pts: [[0, 9], [1, 18], [2, 26]], width: 2.4 },
];

// walking route (zone F): hub → A → hub → B (garden, forest edge, great tree) → D → C (bridge, pool, ruins) → hub
export const TOUR = [
  [0, 6], [0, -10], [0, -22], [-2, -24.5], [-6, -24.5], [-2, -24.5], [1.2, -33], [0, -42], [0, -46], [1.2, -33], [0, -22], [0, -10], [-8, 2], [-16, 6], [-22, 10], [-22, 18], [-22, 10],
  [-30, 6], [-34, -8], [-30, 6], [-16, 6], [-6, 14], [1, 22], [2, 32], [8, 36], [2, 26], [1, 18], [8, 6], [14, 6], [19.5, 14.4],
  [28.5, 15.6], [34, 8], [38, -6], [41, -18], [38, -6], [34, 8], [28.5, 15.6], [19.5, 14.4], [14, 6], [6, 2],
];

export function insidePolygon(poly, x, z) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, zi] = poly[i], [xj, zj] = poly[j];
    if ((zi > z) !== (zj > z) && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) inside = !inside;
  }
  return inside;
}
// nearest point on a closed polygon's boundary
export function nearestOnPolygon(poly, x, z) {
  let best = Infinity, bx = x, bz = z;
  for (let i = 0; i < poly.length; i++) {
    const [ax, az] = poly[i], [cx, cz] = poly[(i + 1) % poly.length], vx = cx - ax, vz = cz - az, l2 = vx * vx + vz * vz || 1;
    const t = Math.max(0, Math.min(1, ((x - ax) * vx + (z - az) * vz) / l2)), px = ax + vx * t, pz = az + vz * t, d = Math.hypot(px - x, pz - z);
    if (d < best) { best = d; bx = px; bz = pz; }
  }
  return [bx, bz, best];
}
export function distToPath(pts, x, z) {
  let best = Infinity;
  for (let i = 0; i < pts.length - 1; i++) {
    const [ax, az] = pts[i], [bx, bz] = pts[i + 1], vx = bx - ax, vz = bz - az, l2 = vx * vx + vz * vz || 1;
    const t = Math.max(0, Math.min(1, ((x - ax) * vx + (z - az) * vz) / l2)); best = Math.min(best, Math.hypot(ax + vx * t - x, az + vz * t - z));
  }
  return best;
}

// flat pads: where buildings, the hub and the green stand (the terrain settles to 0 there)
function padMask(x, z) {
  let k = 1 - smooth(HUB.r, HUB.r + 7, Math.hypot(x - HUB.x, z - HUB.z));
  k = Math.max(k, 1 - smooth(13, 19, distToPath(ZONE_A.street, x, z)));
  k = Math.max(k, 1 - smooth(10, 16, Math.hypot(x - ZONE_A.end[0], z - ZONE_A.end[1])));
  k = Math.max(k, 1 - smooth(ZONE_D.green.r, ZONE_D.green.r + 6, Math.hypot(x - ZONE_D.green.x, z - ZONE_D.green.z)));
  k = Math.max(k, 1 - smooth(ZONE_B.garden.r, ZONE_B.garden.r + 5, Math.hypot(x - ZONE_B.garden.x, z - ZONE_B.garden.z)));
  k = Math.max(k, (1 - smooth(6, 10, Math.hypot(x - ZONE_C.ruins.x, z - ZONE_C.ruins.z))) * 0.8);
  return k;
}
// the low ground (everything west of the mesa), before the river is carved
export function lowHeight(x, z) {
  const base = 0.45 * fbm(x * 0.05, z * 0.05, { seed: 3, octaves: 3 });
  const west = 1 - smooth(-40, -16, x);
  const hills = west * (3.2 * Math.max(0, fbm(x * 0.03, z * 0.03, { seed: 9, octaves: 3 }) + 0.15) + 0.6 * fbm(x * 0.11, z * 0.11, { seed: 10, octaves: 2 }));
  const foot = 1.2 * smooth(mesaLine(z) - 14, mesaLine(z) - 2, x); // ground rises toward the cliff foot (scree)
  const [, , dEdge] = nearestOnPolygon(OUTLINE, x, z);
  const lip = 0.8 * (1 - smooth(1, 7, dEdge)); // a slight raised lip at the landmass edge
  const k = padMask(x, z);
  return (base + hills + foot + lip) * (1 - k) + 0.02 * k;
}
export function mesaHeight(x, z) {
  return MESA.height + 0.8 * fbm(x * 0.06, z * 0.06, { seed: 33, octaves: 3 }) + 1.4 * smooth(4, 20, x - mesaLine(z));
}
export const onMesa = (x, z) => x > mesaLine(z);
