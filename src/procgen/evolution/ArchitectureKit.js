// Phase 06 — architecture kit: the details that make a building read as built, not modelled.
//
//   roof(p, put, ...)       tiled roofs (BuildingGenerator option `roofDetail: true`): rows of barrel
//                           tiles that overlap like real courses, ridge caps, barge boards with a
//                           finial, fascia, half-round gutters with downpipes, chimneys with pots,
//                           dormers with their own tiled roof. Gable, street-gable and hip roofs.
//   pavilion(batch, o)      octagonal garden pavilion: stepped base, 8 columns, flared tiled roof, lantern
//   temple(batch, o)        peristyle temple: stylobate, colonnade, cella with a lit door, pediment with
//                           a glowing relief, tiled roof
//   observatory(batch, o)   coursed stone drum, ribbed dome with an open slit and a telescope, outer stair
//   fantasyHouse(batch, o)  crooked house: leaning walls, sagging tiled roof, round windows, twisted chimney
//   interiorHouse(batch, o) a visitable house: real door opening, floor boards, beams, stair to a
//                           mezzanine, furniture that tells a story (a writing table, letters, a clock
//                           that stopped, shelves of jars), warm lamps; returns colliders
//
// All builders take a world placement { x, y, z, ry } and return { emitters, colliders } where
// colliders are plain descriptions ({ box: {...} } | { cyl: {...} }) the world adds to its collision.
import { Vector3, Matrix4, Color, Quaternion, CylinderGeometry, BufferGeometry, Float32BufferAttribute } from 'three';
import { box, cyl, lathe, gableRoof, hipRoof, archPane, archFrame, archWall, mat, plane, cone, sphere, taperedTube } from '../core/geometry.js';
import { PALETTE } from '../core/MaterialLibrary.js';
import { Rng } from '../core/rng.js';

const LAMP = new Color(1.8, 0.86, 0.3); // amber, stays coloured after tone mapping (AD review: windows read white)

// ---------------------------------------------------------------------------- tiles
// one roof slope of overlapping barrel-tile courses, in slope space: x across (centred, length
// rowLen(u)), u down the slope from 0 (ridge) to L (eave), y = out of the roof. Vertex colours vary
// per tile (fired clay is never uniform) and moss creeps in the lower courses.
export function tileSlope(L, rowLen, { rowH = 0.34, tile = 0.27, segs = 3, rise = 0.045, thick = 0.03, color = 0xd88a6a, seed = 1, moss = 0.25, xOff = () => 0 } = {}) {
  const rng = new Rng(seed), pos = [], col = [], base = new Color(color), c = new Color(), mossC = new Color(0x4a7a5a);
  const rows = Math.max(1, Math.ceil(L / rowH));
  for (let r = 0; r < rows; r++) {
    const u0 = r * rowH, u1 = Math.min(L, u0 + rowH + 0.06), len = rowLen((u0 + u1) / 2), n = Math.max(1, Math.round(len / tile)), tw = len / n, x0 = -len / 2 + xOff((u0 + u1) / 2);
    const lift = thick * 0.9; // each course sits on the one below it: the lower edge is raised
    for (let t = 0; t < n; t++) {
      c.copy(base).multiplyScalar(rng.range(0.78, 1.12)); c.offsetHSL(rng.range(-0.015, 0.015), 0, 0);
      if (rng.chance(moss * (u0 / L))) c.lerp(mossC, rng.range(0.3, 0.7));
      const cc = [c.r, c.g, c.b], cd = [c.r * 0.55, c.g * 0.55, c.b * 0.55];
      for (let s = 0; s < segs; s++) {
        const xa = x0 + tw * t + (tw * s) / segs, xb = x0 + tw * t + (tw * (s + 1)) / segs;
        const ya = rise * Math.sin((Math.PI * s) / segs), yb = rise * Math.sin((Math.PI * (s + 1)) / segs);
        const A = [xa, ya, u0], B = [xb, yb, u0], Cc = [xb, yb + lift, u1], D = [xa, ya + lift, u1];
        pos.push(...A, ...D, ...Cc, ...A, ...Cc, ...B); for (let k = 0; k < 6; k++) col.push(...cc);
        // the tile's visible lower lip
        const E = [xa, ya + lift - thick, u1], F = [xb, yb + lift - thick, u1];
        pos.push(...D, ...E, ...F, ...D, ...F, ...Cc); col.push(...cc, ...cd, ...cd, ...cc, ...cd, ...cc);
      }
    }
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(pos, 3)); g.setAttribute('color', new Float32BufferAttribute(col, 3));
  g.computeVertexNormals();
  return g;
}
// basis that maps slope space (x, y = out, z = u down-slope) into the building frame
function slopeMatrix(origin, xAxis, outAxis, downAxis) { return new Matrix4().makeBasis(xAxis, outAxis, downAxis).setPosition(origin); }

export class ArchitectureKit {
  constructor(builder) { this.b = builder; }
  get lowQ() { return this.b.quality === 'low'; }
  tileOpts(extra) { return this.lowQ ? { rowH: 0.5, tile: 0.42, segs: 2, ...extra } : extra; }

  // ---------------------------------------------------------------------------- detailed roofs
  // called by BuildingGenerator.roof when p.roofDetail is set; returns false to fall back
  roof(p, put, inst, W, D, top, ov, pitch, emitters, world) {
    const { rng } = p, kind = p.roof;
    if (!['gable', 'gable-street', 'hip'].includes(kind)) return false;
    const street = kind === 'gable-street';
    // the roof frame: ridge along local x', building centre at (0, top, -D/2)
    const ry = street ? Math.PI / 2 : 0, w = street ? D : W, d = street ? W : D, half = d / 2 + ov;
    const h = (kind === 'hip' ? Math.min(W, D) / 2 + ov : half) * pitch, th = Math.atan2(h, half), L = Math.hypot(half, h);
    const F = new Matrix4().multiplyMatrices(new Matrix4().makeTranslation(0, top, p.roofZ ?? -D / 2), new Matrix4().makeRotationY(ry));
    const putF = (mk, geo, M, color, uv) => put(mk, geo.applyMatrix4(new Matrix4().multiplyMatrices(F, M)), 0, 0, 0, 0, color, 0, 0, uv);
    const c = Math.cos(th), s = Math.sin(th);
    // underlay (sarking) so no light shows between courses, gable walls under it
    putF('roof', (kind === 'hip' ? hipRoof : gableRoof)(w + 2 * ov, d + 2 * ov, h), new Matrix4(), new Color(p.roofTint).multiplyScalar(0.45));
    if (kind !== 'hip') putF(p.facade === 'stone' ? 'stone' : 'plaster', gableRoof(w - 0.02, d, h * (d / (d + 2 * ov))), new Matrix4().makeTranslation(0, -0.12, 0), p.tint);
    const tint = new Color(p.roofTint).getHex(), seed = Math.round(p.x * 7 + p.z * 13);
    const ridgeLen = kind === 'hip' ? Math.max(0, w - d) : w + 2 * ov;
    for (const side of [1, -1]) {
      const origin = new Vector3(0, h + 0.03, 0), X = new Vector3(side, 0, 0), O = new Vector3(0, c, s * side), Dn = new Vector3(0, -s, c * side);
      const rowLen = kind === 'hip' ? (u) => ridgeLen + (w + 2 * ov - ridgeLen) * (u / L) : () => w + 2 * ov + 0.1;
      putF('plain', tileSlope(L, rowLen, this.tileOpts({ color: tint, seed: seed + side })), slopeMatrix(origin, X, O, Dn), 0xffffff);
      if (kind === 'hip') { // the two triangular end slopes
        const Le = Math.hypot((w + 2 * ov) / 2 - ridgeLen / 2, h), the = Math.atan2(h, (w + 2 * ov) / 2 - ridgeLen / 2), ce = Math.cos(the), se = Math.sin(the);
        const o2 = new Vector3(side * ridgeLen / 2, h + 0.03, 0), X2 = new Vector3(0, 0, -side), O2 = new Vector3(se * side, ce, 0), D2 = new Vector3(ce * side, -se, 0);
        putF('plain', tileSlope(Le, (u) => (d + 2 * ov) * (u / Le), this.tileOpts({ color: tint, seed: seed + 5 + side })), slopeMatrix(o2, X2, O2, D2), 0xffffff);
        // hip caps along the two hips of this end
        for (const sz of [1, -1]) {
          const a = new Vector3(side * ridgeLen / 2, h + 0.07, 0), b = new Vector3(side * (w / 2 + ov), 0.07, sz * (d / 2 + ov));
          putF('plain', taperedTube([a, b], 0.075, 0.075, 6), new Matrix4(), new Color(tint).multiplyScalar(0.8));
        }
      }
    }
    // ridge cap: half-round tiles with rings at each joint
    if (ridgeLen > 0.1) {
      const cap = new CylinderGeometry(0.11, 0.11, ridgeLen + 0.1, 8, 1, false, 0, Math.PI).rotateZ(Math.PI / 2);
      putF('plain', cap, new Matrix4().makeTranslation(0, h + 0.05, 0), new Color(tint).multiplyScalar(0.85));
      for (let x = -ridgeLen / 2; x <= ridgeLen / 2 + 0.01; x += 0.42) putF('plain', new CylinderGeometry(0.125, 0.125, 0.05, 8, 1, false, 0, Math.PI).rotateZ(Math.PI / 2), new Matrix4().makeTranslation(x, h + 0.05, 0), new Color(tint).multiplyScalar(0.7));
    }
    // gable ends: barge boards along both rakes, a finial at the apex
    if (kind !== 'hip') for (const ex of [-1, 1]) {
      for (const sz of [1, -1]) {
        const a = new Vector3(ex * (w / 2 + ov + 0.06), h + 0.02, 0), b = new Vector3(ex * (w / 2 + ov + 0.06), -0.08, sz * half), len = a.distanceTo(b);
        const dir = b.clone().sub(a).normalize(), q = new Quaternion().setFromUnitVectors(new Vector3(0, -1, 0), dir);
        const M = new Matrix4().compose(a, q, new Vector3(1, 1, 1));
        putF('wood', box(0.06, len, 0.24).translate(0, -len, 0), M, PALETTE.woodDark);
      }
      putF('wood', lathe([[0.0001, 0], [0.06, 0.05], [0.03, 0.3], [0.05, 0.42], [0.0001, 0.55]], 6), new Matrix4().makeTranslation(ex * (w / 2 + ov + 0.06), h, 0), PALETTE.woodDark);
    }
    // eaves: fascia board + half-round gutter + downpipes at the corners down to the plinth
    for (const sz of [1, -1]) {
      const eaveY = -0.05, len = w + 2 * ov;
      putF('wood', box(len, 0.2, 0.05), new Matrix4().makeTranslation(0, eaveY - 0.18, sz * (half + 0.02)), PALETTE.woodDark);
      const gut = new CylinderGeometry(0.09, 0.09, len, 8, 1, true, Math.PI, Math.PI).rotateZ(Math.PI / 2);
      putF('metal', gut, new Matrix4().makeTranslation(0, eaveY - 0.12, sz * (half + 0.12)), PALETTE.bronze);
      if (!street) for (const ex of [-1, 1]) {
        const px = ex * (w / 2 - 0.1), pz = sz * (d / 2 + 0.08), down = top - 0.25;
        putF('metal', cyl(0.05, 0.05, down, 6), new Matrix4().makeTranslation(px, -down - 0.12, pz), PALETTE.bronze);
        const a = new Vector3(ex * (w / 2 + ov - 0.25), eaveY - 0.14, sz * (half + 0.12)), b = new Vector3(px, -0.5, pz), q = new Quaternion().setFromUnitVectors(new Vector3(0, 1, 0), a.clone().sub(b).normalize());
        putF('metal', cyl(0.05, 0.05, a.distanceTo(b), 6), new Matrix4().compose(b, q, new Vector3(1, 1, 1)), PALETTE.bronze);
      }
    }
    // chimneys: banded stack, oversailing cap, two pots, at a ridge-side position
    const nCh = rng.int(1, 2);
    for (let k = 0; k < nCh; k++) {
      const x = (k ? 1 : -1) * w * rng.range(0.15, 0.3), z = -rng.range(0.4, 1.2), surf = h - Math.abs(z) * Math.tan(th);
      putF('stone', box(0.62, h + 1.6 - surf, 0.62), new Matrix4().makeTranslation(x, surf - 0.6, z), PALETTE.stoneWarm);
      putF('stone', box(0.7, 0.08, 0.7), new Matrix4().makeTranslation(x, surf + 0.1, z), new Color(PALETTE.stoneWarm).multiplyScalar(0.8));
      putF('stone', box(0.82, 0.12, 0.82), new Matrix4().makeTranslation(x, h + 1.0, z), p.trim);
      for (const dx of [-0.16, 0.16]) putF('plain', lathe([[0.09, 0], [0.11, 0.08], [0.07, 0.28], [0.09, 0.34]], 8), new Matrix4().makeTranslation(x + dx, h + 1.12, z), 0xb0603a);
    }
    // dormers on the street slope (gable roofs, few floors)
    if (kind === 'gable' && p.floors <= 3) {
      const n = W > 7 ? 2 : 1;
      for (let k = 0; k < n; k++) this.dormer(putF, (n === 1 ? 0 : (k - 0.5) * W * 0.45), half, h, th, ov, p, tint);
    }
    return true;
  }

  // a dormer sitting on the +z slope: cheeks, framed window with mullion, its own small tiled roof
  dormer(putF, x, half, h, th, ov, p, tint) {
    const zf = half * 0.28, yb = h - (zf / half) * h + 0.02 - (ov * Math.tan(th)) * 0, dw = 1.3, dh = 1.25, dd = 1.5;
    const front = zf + 0.1;
    putF(p.facade === 'stone' ? 'stone' : 'plaster', box(dw, dh, dd), new Matrix4().makeTranslation(x, yb - 0.25, front - dd / 2), p.tint);
    putF('glass', plane(0.7, 0.8).translate(0, 0.4, 0), new Matrix4().makeTranslation(x, yb + 0.05, front + 0.012), 0xffffff);
    putF('glow', plane(0.66, 0.76).translate(0, 0.4, 0), new Matrix4().makeTranslation(x, yb + 0.07, front + 0.006), LAMP.clone().multiplyScalar(0.8));
    for (const [w2, h2, xx, yy] of [[0.86, 0.08, 0, -0.04], [0.86, 0.08, 0, 0.82], [0.08, 0.9, -0.39, -0.04], [0.08, 0.9, 0.39, -0.04], [0.05, 0.8, 0, 0], [0.7, 0.04, 0, 0.42]])
      putF('wood', box(w2, h2, 0.07), new Matrix4().makeTranslation(x + xx, yb + 0.05 + yy, front + 0.03), p.trim);
    const rh = 0.6, rl = Math.hypot(dw / 2 + 0.15, rh);
    putF('roof', gableRoof(dd + 0.2, dw + 0.3, rh).rotateY(Math.PI / 2), new Matrix4().makeTranslation(x, yb + dh - 0.25, front - dd / 2 + 0.1), new Color(tint).multiplyScalar(0.45));
    const a = Math.atan2(rh, dw / 2 + 0.15), ridge = new Vector3(x, yb + dh - 0.25 + rh + 0.03, front - dd / 2 + 0.1);
    for (const sd of [1, -1]) {
      const X = new Vector3(0, 0, -sd), O = new Vector3(sd * Math.sin(a), Math.cos(a), 0), Dn = new Vector3(sd * Math.cos(a), -Math.sin(a), 0);
      putF('plain', tileSlope(rl, () => dd + 0.2, this.tileOpts({ color: tint, seed: 77 + sd, rowH: 0.3, tile: 0.25 })), slopeMatrix(ridge, X, O, Dn), 0xffffff);
    }
  }

  // ---------------------------------------------------------------------------- helpers for standalone buildings
  frame(batch, { x = 0, y = 0, z = 0, ry = 0 }) {
    const root = mat(x, y, z, ry);
    const put = (mk, geo, lx = 0, ly = 0, lz = 0, lry = 0, color = 0xffffff, rx = 0, rz = 0, sx = 1, sy = 1, sz = 1) => batch.add(mk, geo, new Matrix4().multiplyMatrices(root, mat(lx, ly, lz, lry, rx, rz, sx, sy, sz)), { color });
    const putM = (mk, geo, M, color = 0xffffff) => batch.add(mk, geo, new Matrix4().multiplyMatrices(root, M), { color });
    const world = (lx, ly, lz) => new Vector3(lx, ly, lz).applyMatrix4(root);
    return { root, put, putM, world };
  }
  // stepped base of n steps (rectangular or polygonal)
  steps(put, n, w, d, rise = 0.18, tread = 0.35, color = PALETTE.stoneWarm) {
    for (let k = 0; k < n; k++) put('stone', box(w + 2 * tread * (n - k), rise, d + 2 * tread * (n - k)), 0, k * rise, 0, 0, new Color(color).multiplyScalar(1 - k * 0.04));
    return n * rise;
  }
  column(put, x, y, z, h, r = 0.24, color = 0xfff4e8, fluted = true) {
    put('stone', box(r * 2.6, 0.18, r * 2.6), x, y, z, 0, color);                                  // plinth
    put('stone', lathe([[r * 1.2, 0], [r * 1.05, 0.1], [r, 0.18]], 16), x, y + 0.18, z, 0, color);  // base moulding
    const shaft = lathe([[r, 0], [r * 0.97, h * 0.35], [r * 0.86, h - 0.56]], fluted ? 16 : 12);
    if (fluted) { const p = shaft.attributes.position; for (let i = 0; i < p.count; i++) { const a = Math.atan2(p.getZ(i), p.getX(i)), k = 1 - 0.06 * Math.max(0, Math.cos(a * 8)); p.setX(i, p.getX(i) * k); p.setZ(i, p.getZ(i) * k); } shaft.computeVertexNormals(); }
    put('stone', shaft, x, y + 0.36, z, 0, color);
    put('stone', lathe([[r * 0.86, 0], [r * 1.25, 0.12], [r * 1.25, 0.2]], 16), x, y + h - 0.2, z, 0, color); // echinus
    put('stone', box(r * 2.8, 0.14, r * 2.8), x, y + h - 0.0, z, 0, color);                          // abacus
  }

  // a column broken at height h: base, shaft whose top ring is jagged (fracture), no capital
  brokenColumn(put, x, y, z, h, r = 0.3, seed = 1, color = 0xe8dcc8) {
    const rng = new Rng(seed);
    put('stone', box(r * 2.6, 0.18, r * 2.6), x, y, z, 0, color);
    put('stone', lathe([[r * 1.2, 0], [r * 1.05, 0.1], [r, 0.18]], 16), x, y + 0.18, z, 0, color);
    const shaft = lathe([[r, 0], [r * 0.98, h * 0.5], [r * 0.95, h], [r * 0.5, h + 0.12], [0.0001, h + 0.05]], 14), p = shaft.attributes.position;
    for (let i = 0; i < p.count; i++) if (p.getY(i) > h - 0.01) { const a = Math.atan2(p.getZ(i), p.getX(i)); p.setY(i, p.getY(i) - Math.abs(Math.sin(a * 2.3 + seed)) * 0.35 - rng.range(0, 0.12)); }
    shaft.computeVertexNormals(); put('stone', shaft, x, y + 0.36, z, 0, color);
  }
  // a column drum (fallen piece): short fluted cylinder, lying axis = y (caller rotates)
  drum(r, h, seed = 1) { const g = lathe([[0.0001, 0], [r, 0], [r * 0.98, h], [0.0001, h]], 14); g.translate(0, -h / 2, 0); return g; }

  // ---------------------------------------------------------------------------- pavilion
  pavilion(batch, { x, y = 0, z, ry = 0, r = 3.2, h = 3.0, seed = 3, tint = PALETTE.roofTeal }) {
    const { put, putM, world } = this.frame(batch, { x, y, z, ry }), emitters = [], colliders = [];
    const base = 0;
    // octagonal stepped platform (lathe with 8 segments = true octagon)
    for (let k = 0; k < 3; k++) put('stone', cyl(r + 0.9 - k * 0.3, r + 0.9 - k * 0.3, 0.17, 8), 0, k * 0.17, 0, Math.PI / 8, PALETTE.stoneWarm);
    put('marble', cyl(r + 0.3, r + 0.3, 0.02, 8), 0, 0.5, 0, Math.PI / 8, 0xfff4e8);
    const fy = 0.51 + base;
    for (let k = 0; k < 8; k++) { const a = (k / 8) * Math.PI * 2; this.column(put, Math.cos(a) * r, fy, Math.sin(a) * r, h, 0.17); colliders.push({ cyl: { ...this.xz(world(Math.cos(a) * r, 0, Math.sin(a) * r)), r: 0.26, y0: y - 1, y1: y + h + 1 } }); }
    // low balustrade between columns except the entrance (front, +z)
    for (let k = 0; k < 8; k++) {
      const a0 = (k / 8) * Math.PI * 2, a1 = ((k + 1) / 8) * Math.PI * 2, am = (a0 + a1) / 2;
      if (Math.abs(Math.sin(am) - 1) < 0.1) continue;
      const len = 2 * r * Math.sin(Math.PI / 8);
      put('wood', box(len - 0.3, 0.08, 0.1), Math.cos(am) * r * Math.cos(Math.PI / 8), fy + 0.85, Math.sin(am) * r * Math.cos(Math.PI / 8), Math.PI / 2 - am, PALETTE.woodDark);
      for (let b = 1; b < 6; b++) { const t = b / 6 - 0.5; put('wood', box(0.05, 0.8, 0.05), Math.cos(am) * r * Math.cos(Math.PI / 8) + Math.cos(am + Math.PI / 2) * t * (len - 0.3), fy + 0.05, Math.sin(am) * r * Math.cos(Math.PI / 8) + Math.sin(am + Math.PI / 2) * t * (len - 0.3), 0, PALETTE.woodDark); }
    }
    // ring beam, flared roof (8 tiled faces, concave profile), lantern
    put('wood', cyl(r + 0.35, r + 0.35, 0.3, 8), 0, fy + h, 0, Math.PI / 8, PALETTE.woodDark);
    const rt = fy + h + 0.3, R = r + 1.0, H = 2.2;
    for (let k = 0; k < 8; k++) {
      const a = (k / 8) * Math.PI * 2 + Math.PI / 8, am = a + Math.PI / 8, edge = 2 * R * Math.sin(Math.PI / 8);
      const apothem = R * Math.cos(Math.PI / 8), Ls = Math.hypot(apothem, H), th = Math.atan2(H, apothem);
      const out = new Vector3(Math.cos(am) * Math.sin(th), Math.cos(th), Math.sin(am) * Math.sin(th)), dn = new Vector3(Math.cos(am) * Math.cos(th), -Math.sin(th), Math.sin(am) * Math.cos(th));
      const xa = new Vector3().crossVectors(out, dn).normalize();
      const M = slopeMatrix(new Vector3(0, rt + H, 0), xa, out, dn);
      putM('plain', tileSlope(Ls, (u) => edge * (u / Ls), this.tileOpts({ color: new Color(tint).getHex(), seed: seed + k, rowH: 0.3 })), M);
      putM('plain', taperedTube([new Vector3(0, rt + H + 0.05, 0), new Vector3(Math.cos(a) * R, rt + 0.02, Math.sin(a) * R), new Vector3(Math.cos(a) * (R + 0.3), rt + 0.3, Math.sin(a) * (R + 0.3))], 0.08, 0.05, 6), new Matrix4(), new Color(tint).multiplyScalar(0.75));
    }
    putM('roof', cone(R + 0.05, H, 8).rotateY(Math.PI / 8), new Matrix4().makeTranslation(0, rt - 0.03, 0), new Color(tint).multiplyScalar(0.4));
    put('metal', lathe([[0.3, 0], [0.34, 0.3], [0.18, 0.5], [0.05, 1.0], [0.0001, 1.3]], 8), 0, rt + H - 0.05, 0, 0, PALETTE.bronze);
    // a hanging lantern inside
    put('metal', cyl(0.01, 0.01, 0.9, 4), 0, rt - 0.9, 0, 0, PALETTE.bronze);
    put('glow', lathe([[0.0001, 0], [0.14, 0.05], [0.16, 0.25], [0.08, 0.38], [0.0001, 0.4]], 8), 0, rt - 1.3, 0, 0, LAMP);
    emitters.push({ pos: world(0, rt - 1.1, 0), color: 0xffb070, intensity: 7, range: 9 });
    for (let k = 0; k < 3; k++) { const hr = (r + 0.9 - k * 0.3) * 0.92, top = (k + 1) * 0.17; colliders.push({ box: { ...this.xz(world(0, 0, 0)), y: y + top / 2, hx: hr, hy: top / 2, hz: hr, ry, walkable: true, solid: false } }); }
    return { emitters, colliders, floorY: y + fy };
  }
  xz(v) { return { x: v.x, z: v.z }; }

  // ---------------------------------------------------------------------------- temple (monumental)
  temple(batch, { x, y = 0, z, ry = 0, cols = 6, sideCols = 9, colH = 6.2, seed = 5 }) {
    const { put, putM, world } = this.frame(batch, { x, y, z, ry }), emitters = [], colliders = [];
    const sp = 2.1, W = (cols - 1) * sp, D = (sideCols - 1) * sp, st = this.steps(put, 3, W + 1.6, D + 1.6, 0.3, 0.45);
    // colonnade
    for (let i = 0; i < cols; i++) for (const zz of [D / 2, -D / 2]) { const cx = -W / 2 + i * sp; this.column(put, cx, st, zz, colH, 0.36); colliders.push({ cyl: { ...this.xz(world(cx, 0, zz)), r: 0.45, y0: y - 1, y1: y + st + colH } }); }
    for (let j = 1; j < sideCols - 1; j++) for (const xx of [W / 2, -W / 2]) { const cz = -D / 2 + j * sp; this.column(put, xx, st, cz, colH, 0.36); colliders.push({ cyl: { ...this.xz(world(xx, 0, cz)), r: 0.45, y0: y - 1, y1: y + st + colH } }); }
    // cella: walls with a tall lit doorway (front), pilasters
    const cw = W - 2 * sp + 0.6, cd = D - 2 * sp, top = st + colH;
    put('stone', archWall(cw, colH, 1.8, 3.2, 0.6), 0, st, cd / 2, 0, PALETTE.stoneWarm);
    put('stone', box(cw, colH, 0.6), 0, st, -cd / 2, 0, PALETTE.stoneWarm);
    for (const sx of [-1, 1]) put('stone', box(0.6, colH, cd), sx * (cw / 2 - 0.3), st, 0, 0, PALETTE.stoneWarm);
    put('glow', archPane(1.8, 4.1), 0, st, -cd / 2 + 0.35, 0, new Color(1.6, 1.1, 2.2));
    // articulated cella (art-director review, view 06: "a smooth box"): base course, dado and frieze bands
    // all round, pilasters with capitals on the sides and back, a framed monumental portal with two lamps
    const ow = cw / 2, od = cd / 2 + 0.3, ch = colH;
    for (const [hh, yy, dd] of [[0.45, 0, 0.14], [0.14, ch * 0.34, 0.07], [0.5, ch - 0.5, 0.12]]) {
      put('stone', box(cw + 2 * dd, hh, 0.08 + dd), 0, st + yy, -od - dd / 2 + 0.04, 0, 0xfff4e8);
      for (const sx of [-1, 1]) put('stone', box(0.08 + dd, hh, cd + 0.6 + 2 * dd), sx * (ow + dd / 2 - 0.04), st + yy, 0, 0, 0xfff4e8);
      for (const sx of [-1, 1]) put('stone', box((cw - 1.8) / 2 - 0.5, hh, 0.08 + dd), sx * (0.9 + 0.25 + ((cw - 1.8) / 2 - 0.5) / 2), st + yy, od + dd / 2 - 0.04, 0, 0xfff4e8);
    }
    const pil = (px, pz, rot) => { put('stone', box(0.55, ch - 0.95, 0.14).translate(0, 0, 0.07), px, st + 0.45, pz, rot, 0xf4ece4); put('stone', box(0.75, 0.22, 0.24).translate(0, 0, 0.12), px, st + ch - 0.72, pz, rot, 0xfff4e8); };
    for (let k = 0, n = Math.max(2, Math.round(cd / 2.1)); k <= n; k++) for (const sx of [-1, 1]) pil(sx * ow, -cd / 2 - 0.3 + (cd + 0.6) * (k / n), sx * Math.PI / 2);
    for (let k = 0, n = Math.max(2, Math.round(cw / 2.1)); k <= n; k++) pil(-ow + cw * (k / n), -od, Math.PI);
    // portal: stepped frame around the arch, a lintel cornice with a keystone, lamps on brackets
    put('stone', archFrame(1.8, 3.2 - 0.9, 0.32, 0.8), 0, st, cd / 2, 0, 0xfff4e8);
    put('stone', archFrame(2.3, 3.2 - 0.9, 0.2, 0.7), 0, st, cd / 2 + 0.05, 0, PALETTE.stoneWarm);
    put('stone', box(3.4, 0.24, 0.5), 0, st + 3.75, od + 0.2, 0, 0xfff4e8);
    put('stone', box(0.4, 0.55, 0.3), 0, st + 3.2, od + 0.1, 0, 0xfff4e8);
    for (const sx of [-1, 1]) {
      put('metal', box(0.06, 0.06, 0.5), sx * 1.75, st + 2.6, od + 0.25, 0, 0x2a2030);
      put('glow', sphere(0.16, 10, 8).scale(1, 1.3, 1), sx * 1.75, st + 2.42, od + 0.5, 0, LAMP);
      emitters.push({ pos: world(sx * 1.75, st + 2.4, od + 0.8), color: 0xffa860, intensity: 4, range: 7 });
    }
    emitters.push({ pos: world(0, st + 2, cd / 2 - 1), color: 0xc890ff, intensity: 8, range: 12 });
    for (const c of [{ box: { ...this.xz(world(0, 0, -cd / 2 + 0.3)), y: y + st + colH / 2, hx: cw / 2, hy: colH / 2, hz: 0.3, ry } }, ...[-1, 1].map((sx) => ({ box: { ...this.xz(world(sx * (cw / 2 - 0.3), 0, 0)), y: y + st + colH / 2, hx: 0.3, hy: colH / 2, hz: cd / 2, ry } })), ...[-1, 1].map((sx) => ({ box: { ...this.xz(world(sx * (cw / 4 + 0.45), 0, cd / 2 - 0.3)), y: y + st + colH / 2, hx: cw / 4 - 0.45, hy: colH / 2, hz: 0.3, ry } }))]) colliders.push(c);
    // entablature: architrave, frieze with glowing triglyph rhythm, cornice
    put('stone', box(W + 1.0, 0.7, D + 1.0), 0, top, 0, 0, 0xfff4e8);
    put('stone', box(W + 1.1, 0.6, D + 1.1), 0, top + 0.7, 0, 0, PALETTE.stoneWarm);
    for (let i = 0; i < cols * 2 - 1; i++) for (const zz of [D / 2 + 0.56, -D / 2 - 0.56]) put('glow', box(0.08, 0.4, 0.02), -W / 2 + i * sp / 2, top + 0.8, zz, 0, new Color(0.5, 1.6, 1.9).multiplyScalar(0.6));
    put('stone', box(W + 1.5, 0.22, D + 1.5), 0, top + 1.3, 0, 0, 0xfff4e8);
    // pediments with a relief (an eye in a ring of rays, glowing) and a tiled roof
    const ph = 1.9, rt = top + 1.52;
    putM('stone', gableRoof(D + 1.5, W + 1.5, ph).rotateY(Math.PI / 2), new Matrix4().makeTranslation(0, rt, 0), 0xfff4e8);
    for (const sz of [1, -1]) {
      putM('glow', new CylinderGeometry(0.55, 0.55, 0.06, 24, 1, true).rotateX(Math.PI / 2), new Matrix4().makeTranslation(0, rt + 0.7, sz * (D / 2 + 0.78)), new Color(1.4, 1.0, 2.0));
      putM('glow', sphere(0.2, 10, 8).scale(1, 1, 0.3), new Matrix4().makeTranslation(0, rt + 0.7, sz * (D / 2 + 0.8)), new Color(2.6, 1.8, 0.8));
      for (let k = 0; k < 9; k++) { const a = Math.PI * (k / 8); putM('stone', box(0.08, 0.5, 0.06).translate(0, 0.75, 0), new Matrix4().makeTranslation(0, rt + 0.55, sz * (D / 2 + 0.8)).multiply(new Matrix4().makeRotationZ(a - Math.PI / 2)), 0xfff4e8); }
    }
    const L = Math.hypot((W + 1.9) / 2, ph + 0.05), th = Math.atan2(ph, (W + 1.9) / 2);
    for (const side of [1, -1]) {
      const M = slopeMatrix(new Vector3(0, rt + ph + 0.05, 0), new Vector3(0, 0, -side), new Vector3(side * Math.sin(th), Math.cos(th), 0), new Vector3(side * Math.cos(th), -Math.sin(th), 0));
      putM('plain', tileSlope(L, () => D + 1.9, this.tileOpts({ color: PALETTE.roofViolet, seed: seed + side, rowH: 0.4, tile: 0.3 })), M);
    }
    putM('plain', new CylinderGeometry(0.13, 0.13, D + 1.9, 8, 1, false, 0, Math.PI).rotateX(Math.PI / 2).rotateZ(Math.PI / 2), new Matrix4().makeTranslation(0, rt + ph + 0.06, 0), new Color(PALETTE.roofViolet).multiplyScalar(0.8));
    // braziers flanking the steps
    for (const sx of [-1, 1]) {
      put('metal', lathe([[0.25, 0], [0.12, 0.2], [0.1, 0.9], [0.4, 1.1], [0.45, 1.25]], 10), sx * (W / 2 + 1.6), 0, D / 2 + 2.2, 0, PALETTE.bronze);
      put('glow', lathe([[0.36, 0], [0.2, 0.3], [0.0001, 0.45]], 8), sx * (W / 2 + 1.6), 1.2, D / 2 + 2.2, 0, new Color(2.8, 1.4, 0.5));
      emitters.push({ pos: world(sx * (W / 2 + 1.6), 1.7, D / 2 + 2.2), color: 0xff9a4a, intensity: 6, range: 9 });
      colliders.push({ cyl: { ...this.xz(world(sx * (W / 2 + 1.6), 0, D / 2 + 2.2)), r: 0.45, y0: y - 1, y1: y + 1.5 } });
    }
    for (let k = 0; k < 3; k++) { const top = (k + 1) * 0.3; colliders.push({ box: { ...this.xz(world(0, 0, 0)), y: y + top / 2, hx: (W + 1.6) / 2 + 0.45 * (3 - k - 1), hy: top / 2, hz: (D + 1.6) / 2 + 0.45 * (3 - k - 1), ry, walkable: true, solid: false } }); }
    return { emitters, colliders, floorY: y + st, width: W + 3, depth: D + 3 };
  }

  // ---------------------------------------------------------------------------- observatory
  observatory(batch, { x, y = 0, z, ry = 0, r = 4, h = 7, seed = 9 }) {
    const { put, putM, world } = this.frame(batch, { x, y, z, ry }), emitters = [], colliders = [];
    const rng = new Rng(seed);
    put('stone', lathe([[r + 0.5, 0], [r + 0.4, 0.6], [r + 0.1, 0.7]], 24), 0, 0, 0, 0, PALETTE.stoneCool);
    // coursed drum: alternating course heights and slight tone shifts
    for (let yy = 0.7, k = 0; yy < h; k++) { const ch = rng.range(0.45, 0.7); put('stone', cyl(r, r, Math.min(ch, h - yy), 28), 0, yy, 0, 0, new Color(PALETTE.stoneWarm).multiplyScalar(k % 2 ? 0.92 : 1.02)); yy += ch; }
    // slit windows and a door
    for (let k = 0; k < 6; k++) { const a = (k / 6) * Math.PI * 2 + 0.5; put('glow', archPane(0.35, 1.3), Math.sin(a) * (r + 0.01), 3.6 + (k % 2) * 1.6, Math.cos(a) * (r + 0.01), a, LAMP.clone().multiplyScalar(0.7)); put('stone', archFrame(0.35, 1.12, 0.1, 0.12, 8), Math.sin(a) * (r + 0.03), 3.6 + (k % 2) * 1.6, Math.cos(a) * (r + 0.03), a, 0xfff4e8); }
    put('wood', archPane(1.3, 2.3), 0, 0.7, r + 0.02, 0, PALETTE.woodDark); put('stone', archFrame(1.3, 1.65, 0.18, 0.2, 10), 0, 0.7, r + 0.05, 0, 0xfff4e8);
    // gallery ring with railing
    put('stone', cyl(r + 0.9, r + 0.7, 0.25, 32), 0, h, 0, 0, 0xfff4e8);
    for (let k = 0; k < 32; k++) { const a = (k / 32) * Math.PI * 2; put('metal', cyl(0.03, 0.03, 0.9, 4), Math.cos(a) * (r + 0.8), h + 0.25, Math.sin(a) * (r + 0.8), 0, PALETTE.bronze); }
    putM('metal', new CylinderGeometry(r + 0.8, r + 0.8, 0.05, 32, 1, true), new Matrix4().makeTranslation(0, h + 1.15, 0), PALETTE.bronze);
    // ribbed dome with an open slit, and the telescope pointing through it
    const R = r - 0.2, slitA = 0.42;
    const dome = lathe(Array.from({ length: 10 }, (_, i) => { const a = (i / 9) * Math.PI / 2; return [Math.cos(a) * R, Math.sin(a) * R]; }), 32);
    { const p = dome.attributes.position, idx = []; const g2 = dome.toNonIndexed(), q = g2.attributes.position; void p; void idx;
      // remove the triangles of the slit (a band of angles around +z)
      const keep = []; for (let i = 0; i < q.count; i += 3) { let cx = 0, cz = 0, cy = 0; for (let k = 0; k < 3; k++) { cx += q.getX(i + k); cy += q.getY(i + k); cz += q.getZ(i + k); } const a = Math.atan2(cx, cz); if (!(Math.abs(a) < slitA / 2 && cy > 0.2)) for (let k = 0; k < 3; k++) keep.push(q.getX(i + k), q.getY(i + k), q.getZ(i + k)); }
      const g3 = new BufferGeometry(); g3.setAttribute('position', new Float32BufferAttribute(keep, 3)); g3.computeVertexNormals();
      put('metal', g3, 0, h + 0.25, 0, 0, 0x5aa8a0); }
    for (let k = 0; k < 16; k++) { const a = (k / 16) * Math.PI * 2; if (Math.abs(Math.atan2(Math.sin(a), Math.cos(a))) < 0.01) continue;
      const pts = Array.from({ length: 8 }, (_, i) => { const t = (i / 7) * Math.PI / 2; return new Vector3(Math.sin(a) * Math.cos(t) * (R + 0.04), h + 0.25 + Math.sin(t) * (R + 0.04), Math.cos(a) * Math.cos(t) * (R + 0.04)); });
      putM('metal', taperedTube(pts, 0.05, 0.05, 4), new Matrix4(), PALETTE.bronze); }
    const tel = new Matrix4().makeTranslation(0, h + 1.4, 0).multiply(new Matrix4().makeRotationX(-0.8));
    putM('metal', cyl(0.32, 0.26, R + 1.6, 14), tel, PALETTE.bronze);
    putM('glow', cyl(0.27, 0.27, 0.04, 14), tel.clone().multiply(new Matrix4().makeTranslation(0, R + 1.6, 0)), new Color(0.6, 1.8, 2.4));
    emitters.push({ pos: world(0, h + 1.2, 0), color: 0x60e8ff, intensity: 6, range: 10 });
    // external spiral stair up to the gallery
    const n = Math.round(h / 0.22);
    for (let k = 0; k < n; k++) { const a = -Math.PI * 0.2 - (k / n) * Math.PI * 1.15, yy = 0.7 + (k + 1) * (h - 0.7) / n; put('stone', box(1.0, 0.16, 0.42), Math.sin(a) * (r + 0.55), yy - 0.16, Math.cos(a) * (r + 0.55), a + Math.PI / 2, PALETTE.stoneWarm); }
    colliders.push({ cyl: { ...this.xz(world(0, 0, 0)), r: r + 0.2, y0: y - 1, y1: y + h + 3 } });
    return { emitters, colliders };
  }

  // ---------------------------------------------------------------------------- fantasy house
  fantasyHouse(batch, { x, y = 0, z, ry = 0, seed = 13, tint = PALETTE.plasterTeal, roofTint = PALETTE.roofViolet }) {
    const { putM, world } = this.frame(batch, { x, y, z, ry }), emitters = [], colliders = [], rng = new Rng(seed);
    const W = 4.6, D = 4.2, H = 5.2, lean = 0.12;
    // leaning, slightly twisted walls: a box sheared by a matrix; floors bulge outward (jettied upper floor)
    const shear = (sx, sz) => new Matrix4().set(1, sx, 0, 0, 0, 1, 0, 0, 0, sz, 1, 0, 0, 0, 0, 1);
    putM('stone', box(W + 0.4, 0.5, D + 0.4), new Matrix4(), PALETTE.stoneWarm);
    putM('plaster', box(W, 2.6, D), new Matrix4().makeTranslation(0, 0.5, 0).multiply(shear(lean * 0.4, 0.05)), tint);
    putM('wood', box(W + 0.5, 0.22, D + 0.5), new Matrix4().makeTranslation(0.15, 3.1, 0), PALETTE.woodDark);
    putM('plaster', box(W + 0.4, 2.2, D + 0.3), new Matrix4().makeTranslation(0.3, 3.3, 0).multiply(shear(lean, -0.06)), new Color(tint).offsetHSL(0.03, 0, 0.04));
    // timber posts and braces on the upper floor
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) putM('wood', box(0.16, 2.2, 0.16), new Matrix4().makeTranslation(0.3 + sx * (W / 2 + 0.17) + lean * 1.1, 3.3, sz * (D / 2 + 0.12)).multiply(shear(lean, 0)), PALETTE.woodDark);
    // round windows (glowing) with thick frames, a round-topped crooked door
    for (const [wx, wy, wz, a] of [[-1.2, 1.6, D / 2 + 0.01, 0], [1.3, 4.3, D / 2 + 0.16, 0], [-0.9, 4.4, D / 2 + 0.16, 0], [W / 2 + 0.01, 1.7, 0.6, Math.PI / 2], [W / 2 + 0.36, 4.3, -0.5, Math.PI / 2], [-W / 2 - 0.0, 1.8, -0.8, -Math.PI / 2]]) {
      putM('glow', new CylinderGeometry(0.38, 0.38, 0.02, 14).rotateX(Math.PI / 2), new Matrix4().makeTranslation(wx + (wy > 3 ? lean * (wy - 3.3) : 0), wy, wz).multiply(new Matrix4().makeRotationY(a)), LAMP.clone().multiplyScalar(rng.range(0.6, 1)));
      putM('wood', new CylinderGeometry(0.48, 0.48, 0.1, 14, 1, true).rotateX(Math.PI / 2), new Matrix4().makeTranslation(wx + (wy > 3 ? lean * (wy - 3.3) : 0), wy, wz).multiply(new Matrix4().makeRotationY(a)), PALETTE.woodDark);
    }
    putM('wood', archPane(1.1, 2.0), new Matrix4().makeTranslation(1.0, 0.5, D / 2 + 0.02).multiply(new Matrix4().makeRotationZ(-0.05)), 0x6a3a5a);
    putM('glow', sphere(0.06, 6, 4), new Matrix4().makeTranslation(1.35, 1.5, D / 2 + 0.08), LAMP);
    // sagging, steep tiled roof: each slope bends (the ridge dips in the middle)
    const rh = 3.0, half = D / 2 + 0.55, L = Math.hypot(half, rh), th = Math.atan2(rh, half), rlen = W + 1.3;
    const base = new Matrix4().makeTranslation(0.3 + lean * 2.4, 5.5, 0);
    // the sagging tile layer dips up to 0.35 m: the bearing roof sits 0.45 m lower so no tile sinks into it
    // (art-director review, view 18: only the eave fringe of tiles showed over a flat red plane)
    putM('roof', gableRoof(rlen - 0.1, 2 * half - 0.2, rh - 0.1), base.clone().multiply(new Matrix4().makeTranslation(0, -0.45, 0)), new Color(roofTint).multiplyScalar(0.35));
    putM('plaster', gableRoof(W + 0.3, D + 0.3, rh * 0.85), base.clone().multiply(new Matrix4().makeTranslation(0, -0.1, 0)), tint);
    for (const side of [1, -1]) {
      const g = tileSlope(L, () => rlen, this.tileOpts({ color: new Color(roofTint).getHex(), seed: seed + side, moss: 0.6 }));
      const p = g.attributes.position; for (let i = 0; i < p.count; i++) { const xx = p.getX(i), u = p.getZ(i); p.setY(i, p.getY(i) - 0.35 * Math.cos((xx / rlen) * Math.PI) * (1 - u / L)); }
      g.computeVertexNormals();
      putM('plain', g, base.clone().multiply(slopeMatrix(new Vector3(0, rh + 0.03, 0), new Vector3(side, 0, 0), new Vector3(0, Math.cos(th), side * Math.sin(th)), new Vector3(0, -Math.sin(th), side * Math.cos(th)))));
    }
    // twisted chimney (stacked rotated blocks) leaning the other way, with a glowing top
    for (let k = 0; k < 9; k++) putM('stone', box(0.6 - k * 0.025, 0.32, 0.6 - k * 0.025), base.clone().multiply(new Matrix4().makeTranslation(-1.2 - k * 0.04, rh * 0.5 + k * 0.3, -0.6).multiply(new Matrix4().makeRotationY(k * 0.12))), new Color(PALETTE.stoneWarm).multiplyScalar(0.9 + (k % 2) * 0.1));
    putM('glow', box(0.35, 0.05, 0.35), base.clone().multiply(new Matrix4().makeTranslation(-1.56, rh * 0.5 + 2.75, -0.6)), new Color(2.4, 1.0, 1.8));
    // ground-floor timber framing on every face (the back is as worked as the front): corner posts,
    // a sill and a head rail, crossed braces between the windows
    const frameFace = (ax, az, a, len) => {
      const R = new Matrix4().makeRotationY(a), at = (u, yy) => new Matrix4().makeTranslation(ax, yy, az).multiply(R).multiply(new Matrix4().makeTranslation(u, 0, 0.03));
      for (const yy of [0.62, 2.95]) putM('wood', box(len, 0.13, 0.08), at(0, yy), PALETTE.woodDark);
      for (const u of [-len / 2 + 0.08, len / 2 - 0.08]) putM('wood', box(0.13, 2.4, 0.08), at(u, 0.6), PALETTE.woodDark);
      for (const sgn of [-1, 1]) { const d = box(0.1, 2.5, 0.07); d.translate(0, -1.25, 0).rotateZ(sgn * 0.62).translate(0, 1.25, 0); putM('wood', d, at(sgn * len * 0.3, 0.6), PALETTE.woodDark); }
    };
    frameFace(0, -D / 2 - 0.01, Math.PI, W); frameFace(W / 2 + 0.02, -0.9, Math.PI / 2, 1.9); frameFace(-W / 2 - 0.01, 0.9, -Math.PI / 2, 1.9);
    // the back: two round windows with shutters and a glowing hatch under the eave
    for (const [wx, wy] of [[1.1, 1.7], [-1.3, 4.3]]) {
      const zz = -D / 2 - (wy > 3 ? 0.16 : 0.01), xx = wx + (wy > 3 ? lean * (wy - 3.3) : 0);
      putM('glow', new CylinderGeometry(0.34, 0.34, 0.02, 14).rotateX(Math.PI / 2), new Matrix4().makeTranslation(xx, wy, zz), LAMP.clone().multiplyScalar(rng.range(0.5, 0.9)));
      putM('wood', new CylinderGeometry(0.44, 0.44, 0.1, 14, 1, true).rotateX(Math.PI / 2), new Matrix4().makeTranslation(xx, wy, zz), PALETTE.woodDark);
      for (const sd of [-1, 1]) putM('wood', box(0.36, 0.8, 0.04), new Matrix4().makeTranslation(xx + sd * 0.66, wy - 0.4, zz - 0.04).multiply(new Matrix4().makeRotationY(sd * 0.5)), 0x5a3a6a);
    }
    // a round turret grafted on the front-left corner: coursed stone drum, slit windows, a tall
    // witch-hat roof of tiles that twists as it rises, a glowing finial
    {
      const tx = -W / 2 - 0.2, tz = D / 2 - 0.3, tr = 0.95, th = 6.4;
      putM('stone', cyl(tr + 0.12, tr, 0.5, 16), new Matrix4().makeTranslation(tx, 0, tz), PALETTE.stoneWarm);
      for (let k = 0; k < 8; k++) putM('stone', cyl(tr - k * 0.012, tr - (k + 1) * 0.012, th / 8 - 0.02, 16), new Matrix4().makeTranslation(tx, 0.5 + (k * (th - 0.5)) / 8, tz).multiply(new Matrix4().makeRotationY(k * 0.2)), new Color(PALETTE.stoneWarm).multiplyScalar(0.86 + (k % 3) * 0.07));
      for (const [a, yy] of [[0.4, 2.0], [-1.2, 3.6], [2.2, 5.2]]) putM('glow', box(0.14, 0.6, 0.04), new Matrix4().makeTranslation(tx + Math.sin(a) * (tr - 0.06), yy, tz + Math.cos(a) * (tr - 0.06)).multiply(new Matrix4().makeRotationY(a)), LAMP.clone().multiplyScalar(0.8));
      putM('wood', cyl(tr + 0.28, tr + 0.24, 0.16, 16), new Matrix4().makeTranslation(tx, th + 0.4, tz), PALETTE.woodDark);
      const hat = cone(tr + 0.36, 3.4, 16); const hp = hat.attributes.position;
      for (let i = 0; i < hp.count; i++) { const yy = hp.getY(i) / 3.4, xx = hp.getX(i), zz = hp.getZ(i), a = yy * 0.9, c = Math.cos(a), s = Math.sin(a); hp.setXYZ(i, xx * c - zz * s + yy * yy * 0.35, hp.getY(i) - Math.sin(yy * Math.PI) * 0.12, xx * s + zz * c); }
      hat.computeVertexNormals();
      putM('roof', hat, new Matrix4().makeTranslation(tx, th + 0.5, tz), new Color(roofTint).multiplyScalar(0.8));
      putM('glow', sphere(0.12, 8, 6), new Matrix4().makeTranslation(tx + 0.35, th + 3.95, tz), new Color(1.0, 1.8, 2.2));
      colliders.push({ cyl: { ...this.xz(world(tx, 0, tz)), r: tr + 0.1, y0: y - 1, y1: y + th + 2 } });
    }
    // porch: three worn steps and a lantern hanging from a bracket by the door
    for (let k = 0; k < 3; k++) putM('stone', box(1.6 - k * 0.15, 0.17, 0.42), new Matrix4().makeTranslation(1.0, k * 0.17, D / 2 + 0.2 + (2 - k) * 0.32 - 0.3), new Color(PALETTE.stoneWarm).multiplyScalar(0.9 + k * 0.04));
    putM('wood', box(0.06, 0.06, 0.55), new Matrix4().makeTranslation(1.85, 2.45, D / 2 + 0.28), PALETTE.woodDark);
    putM('glow', sphere(0.11, 8, 6), new Matrix4().makeTranslation(1.85, 2.15, D / 2 + 0.5), LAMP);
    emitters.push({ pos: world(1.0, 2.2, D / 2 + 1.2), color: 0xffb070, intensity: 5, range: 8 });
    emitters.push({ pos: world(0.6, 1.9, -D / 2 - 1.0), color: 0xffa060, intensity: 2.5, range: 6 });
    colliders.push({ box: { ...this.xz(world(0.2, 0, 0)), y: y + 2.8, hx: W / 2 + 0.4, hy: 2.8, hz: D / 2 + 0.3, ry } });
    return { emitters, colliders };
  }

  // ---------------------------------------------------------------------------- visitable interior
  // a small house you can enter: the walls are real slabs with a door gap; inside, the room of
  // someone who left mid-sentence: an unfinished letter on the desk under a lamp, a clock stopped,
  // shelves of jars and books, a stair to a sleeping mezzanine, a window seat. Front faces +z.
  interiorHouse(batch, { x, y = 0, z, ry = 0, seed = 17, tint = PALETTE.plasterRose }) {
    const { put, putM, world } = this.frame(batch, { x, y, z, ry }), emitters = [], colliders = [], rng = new Rng(seed);
    const W = 7, D = 6, H = 4.6, t = 0.3, doorW = 1.4, doorH = 2.3, pl = 0.25;
    const wallBox = (lx, lz, hx, hz, h = H, y0 = pl) => colliders.push({ box: { ...this.xz(world(lx, 0, lz)), y: y + y0 + h / 2, hx, hy: h / 2, hz, ry } });
    put('stone', box(W + 0.3, pl, D + 0.3), 0, 0, 0, 0, PALETTE.stoneWarm);
    // floor boards inside (planks with individual tones)
    for (let i = 0; i < 16; i++) put('wood', box(W - 2 * t, 0.04, (D - 2 * t) / 16 - 0.01), 0, pl, -D / 2 + t + (i + 0.5) * (D - 2 * t) / 16, 0, new Color(0xa07a5a).multiplyScalar(rng.range(0.8, 1.1)));
    // walls: back, sides, front with door and two windows (window openings as glowing glass)
    put('plaster', box(W, H, t), 0, pl, -D / 2 + t / 2, 0, tint); wallBox(0, -D / 2 + t / 2, W / 2, t / 2);
    for (const sx of [-1, 1]) { put('plaster', box(t, H, D), sx * (W / 2 - t / 2), pl, 0, 0, tint); wallBox(sx * (W / 2 - t / 2), 0, t / 2, D / 2); }
    const side = (W - doorW) / 2;
    for (const sx of [-1, 1]) { put('plaster', box(side, H, t), sx * (doorW / 2 + side / 2), pl, D / 2 - t / 2, 0, tint); wallBox(sx * (doorW / 2 + side / 2), D / 2 - t / 2, side / 2, t / 2); }
    put('plaster', box(doorW, H - doorH, t), 0, pl + doorH, D / 2 - t / 2, 0, tint);
    put('stone', archFrame(doorW - 0.05, doorH - 0.6, 0.16, t + 0.12, 10), 0, pl, D / 2 - t / 2, 0, 0xfff4e8);
    // the door stands open, inward
    putM('wood', box(doorW - 0.1, doorH - 0.1, 0.07).translate((doorW - 0.1) / 2, 0, 0), new Matrix4().makeTranslation(-doorW / 2 + 0.05, pl, D / 2 - t - 0.04).multiply(new Matrix4().makeRotationY(-1.9)), 0x6a3a5a);
    for (const sx of [-1, 1]) { // windows on the front, and their glass seen from inside and outside
      const wx = sx * (doorW / 2 + side / 2);
      put('glass', plane(1.0, 1.3).translate(0, 0.65, 0), wx, pl + 1.0, D / 2 + 0.005, 0, 0xffffff); put('glass', plane(1.0, 1.3).translate(0, 0.65, 0), wx, pl + 1.0, D / 2 - t - 0.005, Math.PI, 0xffffff);
      for (const [w2, h2, xx, yy] of [[1.2, 0.1, 0, -0.05], [1.2, 0.1, 0, 1.3], [0.1, 1.4, -0.55, -0.05], [0.1, 1.4, 0.55, -0.05], [0.06, 1.3, 0, 0]]) put('wood', box(w2, h2, 0.08), wx + xx, pl + 1.0 + yy, D / 2 + 0.03, 0, 0xfff4e8);
    }
    // back and side walls get windows too (art-director review, view 04: the back wall was blind).
    // Outside: framed pane with mullion, sill and shutters, lit amber or dark; inside: the matching dark glass.
    const outWin = (lx, ly, lz, rot, ww, wh, lit) => {
      put(lit ? 'glow' : 'glass', plane(ww, wh).translate(0, wh / 2, 0.005), lx, ly, lz, rot, lit ? LAMP.clone().multiplyScalar(0.75) : 0xffffff);
      put('glass', plane(ww, wh).rotateY(Math.PI).translate(0, wh / 2, -t - 0.01), lx, ly, lz, rot, 0xffffff);
      for (const [w2, h2, xx, yy] of [[ww + 0.2, 0.1, 0, -0.05], [ww + 0.2, 0.12, 0, wh], [0.1, wh + 0.1, -ww / 2 - 0.05, -0.05], [0.1, wh + 0.1, ww / 2 + 0.05, -0.05], [0.05, wh, 0, 0], [ww, 0.05, 0, wh * 0.6]])
        put('wood', box(w2, h2, 0.08).translate(xx, yy, 0.03), lx, ly, lz, rot, 0xfff4e8);
      put('stone', box(ww + 0.36, 0.07, 0.22).translate(0, -0.1, 0.1), lx, ly, lz, rot, 0xfff4e8);
      for (const s2 of [-1, 1]) put('wood', box(ww * 0.5, wh, 0.05).translate(s2 * (ww * 0.75 + 0.12), 0, 0.06), lx, ly, lz, rot, 0x3f2f7b);
    };
    outWin(-1.6, pl + 1.1, -D / 2, Math.PI, 0.9, 1.1, false);        // back, ground floor
    outWin(1.6, pl + 1.1, -D / 2, Math.PI, 0.9, 1.1, true);
    outWin(0, pl + 3.0, -D / 2, Math.PI, 1.1, 1.0, true);            // back, at the mezzanine (the bed's window)
    for (const sx of [-1, 1]) { outWin(sx * W / 2, pl + 1.1, -0.4, sx * Math.PI / 2, 0.9, 1.2, sx > 0); outWin(sx * W / 2, pl + 3.0, -1.6, sx * Math.PI / 2, 0.7, 0.8, sx < 0); }
    // ceiling: beams and boards; a gable roof above (detailed tiles)
    for (let k = 0; k < 6; k++) put('wood', box(W - 2 * t, 0.22, 0.18), 0, pl + H - 0.22, -D / 2 + t + 0.4 + k * (D - 2 * t - 0.8) / 5, 0, PALETTE.woodDark);
    put('wood', box(W - 2 * t, 0.06, D - 2 * t), 0, pl + H, 0, 0, 0x8a6a5a);
    const p = { roof: 'gable', roofTint: PALETTE.roofTerracotta, facade: 'plaster', tint, trim: 0xfff4e8, floors: 1, x, z, y, roofZ: 0, rng: new Rng(seed + 1) };
    this.roof(p, (mk, geo, lx, ly, lz, lry, color) => put(mk, geo, lx, ly, lz, lry, color), null, W, D, pl + H + 0.06, 0.4, 0.68, emitters, world);
    // (the roof frame puts the building centre at z = -D/2: shift it back over this footprint)
    // mezzanine along the back wall with a stair
    const mz = 2.2, my = pl + 2.4;
    put('wood', box(W - 2 * t, 0.16, mz), 0, my, -D / 2 + t + mz / 2, 0, 0x8a6a5a);
    for (let k = 0; k < 9; k++) put('wood', box(0.05, 0.9, 0.05), -W / 2 + t + 0.4 + k * (W - 2 * t - 1.6) / 8, my + 0.16, -D / 2 + t + mz, 0, PALETTE.woodDark);
    put('wood', box(W - 2 * t - 1.4, 0.06, 0.08), -0.7, my + 1.06, -D / 2 + t + mz, 0, PALETTE.woodDark);
    const n = 11; for (let k = 0; k < n; k++) { const sy = pl + (k + 1) * (my + 0.16 - pl) / n, sz = -D / 2 + t + mz + 0.15 + (n - 1 - k) * 0.27; put('wood', box(0.9, 0.06, 0.3), W / 2 - t - 0.5, sy - 0.06, sz, 0, 0xa07a5a); put('wood', box(0.05, sy - pl, 0.3), W / 2 - t - 0.04, pl, sz, 0, PALETTE.woodDark); colliders.push({ box: { ...this.xz(world(W / 2 - t - 0.5, 0, sz)), y: (y + sy) / 2 + 0.0, hx: 0.45, hy: (sy - y) / 2, hz: 0.15, ry, walkable: true, solid: false } }); }
    colliders.push({ box: { ...this.xz(world(0, 0, -D / 2 + t + mz / 2)), y: y + my + 0.08, hx: W / 2 - t, hy: 0.08, hz: mz / 2, ry, walkable: true } });
    // a bed with a folded blanket on the mezzanine
    put('wood', box(2.0, 0.4, 1.1), -1.6, my + 0.16, -D / 2 + t + 0.65, 0, PALETTE.woodDark); put('plain', box(1.9, 0.15, 1.0), -1.6, my + 0.56, -D / 2 + t + 0.65, 0, 0xe8dcf0); put('plain', box(0.8, 0.12, 1.0), -1.0, my + 0.71, -D / 2 + t + 0.65, 0, PALETTE.violet);
    // the writing table: an unfinished letter, ink, a lamp; a chair pushed back
    const tx = -1.8, tz = 0.6;
    put('wood', box(1.6, 0.06, 0.8), tx, pl + 0.76, tz, 0, 0x8a5a3a); for (const [lx, lz] of [[-0.7, -0.32], [0.7, -0.32], [-0.7, 0.32], [0.7, 0.32]]) put('wood', box(0.07, 0.76, 0.07), tx + lx, pl, tz + lz, 0, PALETTE.woodDark);
    for (let k = 0; k < 4; k++) put('plain', box(0.24, 0.005, 0.32), tx - 0.3 + k * 0.08, pl + 0.82 + k * 0.004, tz + 0.05 + (k % 2) * 0.05, rng.range(-0.3, 0.3), 0xf4ecdc);
    put('glass', cyl(0.04, 0.035, 0.08, 8), tx + 0.35, pl + 0.82, tz - 0.15, 0, 0x203060);
    put('metal', lathe([[0.1, 0], [0.03, 0.05], [0.02, 0.35], [0.14, 0.42], [0.08, 0.55]], 10), tx + 0.6, pl + 0.82, tz - 0.2, 0, PALETTE.bronze);
    put('glow', sphere(0.07, 8, 6), tx + 0.6, pl + 1.28, tz - 0.2, 0, LAMP); emitters.push({ pos: world(tx + 0.6, pl + 1.4, tz - 0.2), color: 0xffb070, intensity: 5, range: 6 });
    putM('wood', box(0.45, 0.05, 0.45).translate(0, 0.45, 0), new Matrix4().makeTranslation(tx + 0.2, pl, tz + 0.75).multiply(new Matrix4().makeRotationY(0.4)), 0x8a5a3a);
    putM('wood', box(0.45, 0.6, 0.05).translate(0, 0.5, 0.2), new Matrix4().makeTranslation(tx + 0.2, pl, tz + 0.75).multiply(new Matrix4().makeRotationY(0.4)), 0x8a5a3a);
    colliders.push({ box: { ...this.xz(world(tx, 0, tz)), y: y + pl + 0.4, hx: 0.85, hy: 0.4, hz: 0.45, ry, walkable: false } });
    // shelves with jars and books along the left wall; a clock stopped at the same hour
    for (let s = 0; s < 3; s++) {
      put('wood', box(0.3, 0.04, 2.4), -W / 2 + t + 0.17, pl + 0.9 + s * 0.55, -0.6, 0, PALETTE.woodDark);
      for (let k = 0; k < 9; k++) {
        const zz = -1.7 + k * 0.26 + rng.range(-0.04, 0.04);
        if (rng.chance(0.5)) put('plain', box(0.2, rng.range(0.22, 0.34), 0.06), -W / 2 + t + 0.17, pl + 0.94 + s * 0.55, zz, rng.range(-0.15, 0.15), rng.pick([0x5b3a8c, 0xaf3db6, 0x0b8fa3, 0x8a5a3a, 0x3a6a9a]));
        else put(rng.chance(0.3) ? 'glow' : 'glass', lathe([[0.06, 0], [0.07, 0.12], [0.04, 0.17], [0.045, 0.2]], 8), -W / 2 + t + 0.17, pl + 0.94 + s * 0.55, zz, 0, rng.chance(0.5) ? new Color(0.4, 1.4, 1.2) : 0x6a8aaa);
      }
    }
    put('wood', lathe([[0.3, 0], [0.3, 0.1]], 24).rotateX(Math.PI / 2), 0, pl + 3.2, -D / 2 + t + 0.06, 0, 0xfff4e8);
    for (const [len, a] of [[0.2, 2.2], [0.26, -0.6]]) putM('metal', box(0.025, len, 0.01), new Matrix4().makeTranslation(0, pl + 3.2, -D / 2 + t + 0.13).multiply(new Matrix4().makeRotationZ(a)), 0x2a2030);
    // a window seat with cushions; a rug; a low stove with a warm glow
    put('wood', box(1.2, 0.45, 0.5), W / 2 - t - 1.5, pl, D / 2 - t - 0.25, 0, PALETTE.woodDark); put('plain', box(1.1, 0.1, 0.45), W / 2 - t - 1.5, pl + 0.45, D / 2 - t - 0.25, 0, PALETTE.magenta);
    put('plain', lathe([[1.2, 0], [1.2, 0.01]], 24).scale(1, 1, 0.7), 0.4, pl + 0.03, 0.4, 0, PALETTE.violet);
    put('metal', box(0.7, 0.8, 0.6), W / 2 - t - 0.5, pl, -0.6, 0, 0x2a2030); put('glow', plane(0.4, 0.25), W / 2 - t - 0.85, pl + 0.3, -0.6, -Math.PI / 2, new Color(2.8, 1.2, 0.4));
    emitters.push({ pos: world(W / 2 - t - 1.2, pl + 0.6, -0.6), color: 0xff8a3a, intensity: 4, range: 5 });
    colliders.push({ box: { ...this.xz(world(W / 2 - t - 0.5, 0, -0.6)), y: y + pl + 0.4, hx: 0.35, hy: 0.4, hz: 0.3, ry, walkable: false } });
    colliders.push({ box: { ...this.xz(world(0, 0, 0)), y: y + pl / 2, hx: W / 2 + 0.15, hy: pl / 2, hz: D / 2 + 0.15, ry, walkable: true, solid: false } });
    // stairWalk: a walk from the stair foot up to the mezzanine (tests climb it), mezz: a point on the mezzanine
    const sx = W / 2 - t - 0.5, stairWalk = [[sx, D / 2 - t - 0.5], [sx, -D / 2 + t + mz + 0.1], [sx - 0.2, -D / 2 + t + mz / 2], [0, -D / 2 + t + mz / 2]].map(([lx, lz]) => this.xz(world(lx, 0, lz)));
    return { emitters, colliders, door: world(0, pl, D / 2 + 1.2), inside: world(0, pl, 0), floorY: y + pl, mezzY: y + my + 0.16, mezz: world(0, my + 0.16, -D / 2 + t + mz / 2), stairWalk };
  }
}
