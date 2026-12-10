// Bridges between two points. Rules: stone bridges get one arch per 6–9 m of
// span with piers in between, a slight hump, parapets and end lanterns;
// plank bridges sag like a catenary with rope rails; light bridges (cosmic)
// are floating glowing slabs.
import { Vector3, Color, Matrix4 } from 'three';
import { box, archWall, catenary, taperedTube, mat, sphere, cyl } from '../core/geometry.js';
import { PALETTE } from '../core/MaterialLibrary.js';

export class BridgeGenerator {
  constructor(builder) { this.b = builder; }

  generate({ a, b, width = 3.2, type = 'stone', archDepth = 3, seed = 81 }, batch) {
    const A = a.clone(), B = b.clone(), span = Math.hypot(B.x - A.x, B.z - A.z);
    const ry = Math.atan2(B.x - A.x, B.z - A.z), mid = A.clone().lerp(B, 0.5);
    const root = mat(mid.x, Math.min(A.y, B.y), mid.z, ry);
    const add = (mk, geo, lx, ly, lz, lry = 0, color = 0xffffff, rx = 0) => batch.add(mk, geo, new Matrix4().multiplyMatrices(root, mat(lx, ly, lz, lry, rx)), { color });
    const emitters = [];
    if (type === 'stone') {
      const n = Math.max(1, Math.round(span / 7.5)), seg = span / n, deckY = Math.abs(B.y - A.y) / 2 + archDepth, hump = Math.min(0.8, span * 0.03);
      // spandrel walls with arches, both faces
      for (let i = 0; i < n; i++) {
        const lz = -span / 2 + seg * (i + 0.5);
        add('stone', archWall(seg + 0.02, deckY, seg * 0.78, deckY * 0.45, width), 0, -0.01, lz, Math.PI / 2, PALETTE.stoneWarm);
        if (i > 0) add('stone', box(width + 0.5, deckY - 0.6, 1.2), 0, -0.6, -span / 2 + seg * i, 0, PALETTE.stoneCool); // pier cutwater
      }
      // humped deck in 8 pieces, parapets following it
      const pieces = 8;
      for (let k = 0; k < pieces; k++) {
        const t0 = k / pieces, t1 = (k + 1) / pieces, y0 = deckY + hump * Math.sin(Math.PI * t0), y1 = deckY + hump * Math.sin(Math.PI * t1);
        const z0 = -span / 2 - 0.6 + (span + 1.2) * t0, z1 = -span / 2 - 0.6 + (span + 1.2) * t1, len = Math.hypot(z1 - z0, y1 - y0), ang = -Math.atan2(y1 - y0, z1 - z0);
        add('cobble', box(width, 0.3, len + 0.02), 0, (y0 + y1) / 2 - 0.3, (z0 + z1) / 2, 0, 0xe8e0f0, ang);
        for (const s of [-1, 1]) add('stone', box(0.35, 0.85, len + 0.02), s * (width / 2 + 0.05), (y0 + y1) / 2, (z0 + z1) / 2, 0, 0xfff4e8, ang);
      }
      for (const s of [-1, 1]) add('stone', box(width + 0.7, 0.2, 0.5), 0, deckY - 0.1, s * (span / 2 + 0.3), 0, PALETTE.stoneWarm);
      // lanterns on the four end posts
      const lan = this.b.shared('bridge-lantern', () => sphere(0.16, 10, 8));
      for (const sz of [-1, 1]) for (const sx of [-1, 1]) {
        const lx = sx * (width / 2 + 0.05), lz = sz * (span / 2 + 0.4), ly = deckY + 0.85;
        add('stone', box(0.5, 1.2, 0.5), lx, ly - 0.85, lz, 0, 0xfff4e8);
        batch.instance('bridge-lantern', lan, 'glow', new Matrix4().multiplyMatrices(root, mat(lx, ly + 0.55, lz)), new Color(3, 1.8, 0.75));
        emitters.push({ pos: new Vector3(lx, ly + 0.6, lz).applyMatrix4(root), color: 0xffb070, intensity: 7, range: 10 });
      }
      return { emitters, deckY: Math.min(A.y, B.y) + deckY + hump };
    }
    if (type === 'plank') {
      const L = A.distanceTo(B), sag = L * 0.06, pts = catenary(new Vector3(0, A.y - root.elements[13], -span / 2), new Vector3(0, B.y - root.elements[13], span / 2), sag, Math.round(span / 0.32));
      const rng = this.b.rng.fork(seed);
      pts.forEach((p) => add('wood', box(width + rng.range(-0.1, 0.1), 0.06, 0.26), rng.range(-0.04, 0.04), p.y, p.z, rng.range(-0.04, 0.04), 0xa07a5a));
      for (const s of [-1, 1]) {
        const rail = catenary(new Vector3(s * width / 2, A.y - root.elements[13] + 1.0, -span / 2), new Vector3(s * width / 2, B.y - root.elements[13] + 1.0, span / 2), sag * 0.8, 24);
        batch.add('plain', taperedTube(rail, 0.03, 0.03, 4), root, { color: 0xc8b090, uv: 'keep' });
        for (let k = 0; k <= 6; k++) { const p = pts[Math.round(k * (pts.length - 1) / 6)]; add('wood', box(0.08, 1.05, 0.08), s * width / 2, p.y, p.z, 0, 0x6a4a3a); }
      }
      return { emitters, deckY: Math.min(A.y, B.y) };
    }
    // light bridge: floating glowing slabs with a gentle arc
    const steps = Math.round(span / 1.1), slab = this.b.shared('light-slab', () => box(1, 0.08, 1));
    for (let k = 0; k <= steps; k++) {
      const t = k / steps, y = A.y + (B.y - A.y) * t + Math.sin(Math.PI * t) * span * 0.06 - root.elements[13];
      batch.instance('light-slab', slab, 'cosmic', new Matrix4().multiplyMatrices(root, mat(0, y, -span / 2 + span * t, 0, 0, 0, width * (0.8 + 0.2 * Math.sin(k)), 1, 0.85)), new Color(0.5, 1.6, 2.0));
    }
    return { emitters, deckY: Math.max(A.y, B.y) };
  }
}
