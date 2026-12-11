// Phase 06 — masks and outfits for the studio characters (opt-in: a look with `mask6` / `outfit6`).
//
// MASKS — a ceramic face, never a plain ball:
//   shape     'oval' | 'long' (chin point) | 'round' | 'moon' (one cheek cut away)
//   relief    brow ridge, nose bridge, eye sockets, cheekbones, mouth groove (vertex displacement)
//   motif     'tears' | 'dots' | 'band' | 'half' | 'spiral' | 'none' (painted into vertex colours)
//   cracks    0..n kintsugi seams: dark grooves in the glaze filled with glowing gold
//   glow      inner light around the eye openings (colour) — read through the bloom
//   deco      'crown' | 'beads' | 'flower' | 'horns' | 'none'
// OUTFITS — layered clothing that follows the skeleton (skinned with the body):
//   mantle (shoulder cape), embroidered hem bands, a sash with hanging tails, and one accessory:
//   'lantern' (glowing, in the right hand) | 'satchel' | 'staff' | 'book' | 'none'
//
// Output: geometry pieces in rig space, already vertex-coloured; the factory skins them.
// `accent` pieces are unlit and may exceed 1.0 (they glow through the bloom).
import { SphereGeometry, CylinderGeometry, BoxGeometry, LatheGeometry, TorusGeometry, Vector2, Vector3, Color, Float32BufferAttribute, BufferGeometry } from 'three';
import { Rng } from '../../procgen/core/rng.js';

const lathe = (pts, seg = 16) => new LatheGeometry(pts.map(([r, y]) => new Vector2(Math.max(0.001, r), y)), seg);
function paint(g, color) {
  if (g.attributes.uv) g.deleteAttribute('uv');
  const c = new Color(color), n = g.attributes.position.count, a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) a.set([c.r, c.g, c.b], i * 3);
  g.setAttribute('color', new Float32BufferAttribute(a, 3)); return g;
}
function ribbonGeo(pts, w, normalHint = new Vector3(0, 0, 1)) { // flat strip along points (cloth tails, crack seams)
  const pos = [], idx = [];
  for (let i = 0; i < pts.length; i++) {
    const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)], t = b.clone().sub(a).normalize(), side = new Vector3().crossVectors(t, normalHint).normalize().multiplyScalar(w / 2);
    pos.push(...pts[i].clone().add(side).toArray(), ...pts[i].clone().sub(side).toArray());
    if (i) { const k = (i - 1) * 2; idx.push(k, k + 2, k + 1, k + 1, k + 2, k + 3, k, k + 1, k + 2, k + 1, k + 3, k + 2); }
  }
  const g = new BufferGeometry(); g.setAttribute('position', new Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); return g;
}

export const MASK_SHAPES = ['oval', 'long', 'round', 'moon'];
export const MASK_MOTIFS = ['tears', 'dots', 'band', 'half', 'spiral', 'none'];
export const MASK_DECOS = ['crown', 'beads', 'flower', 'horns', 'none'];

// returns { mask, deco: [geos], accent: [geos] } — mask replaces the plain ellipsoid of buildFace
export function buildMask(hc, s, M, base = 0xf4ece4) {
  const rng = new Rng(M.seed ?? 1), R = 0.105 * s;
  const sc = { oval: [1, 1.22, 1.08], long: [0.92, 1.42, 1.05], round: [1.1, 1.1, 1.12], moon: [1, 1.22, 1.08] }[M.shape || 'oval'];
  const g = new SphereGeometry(R, 32, 24); const p = g.attributes.position, n = new Vector3(), v = new Vector3();
  const col = new Float32Array(p.count * 3), cBase = new Color(base), cMotif = new Color(M.motifColor ?? 0x3f2f7b), c = new Color();
  // kintsugi paths in (u, v) face space, drawn later on the displaced surface
  const cracks = Array.from({ length: M.cracks || 0 }, () => { let u = rng.range(-0.6, 0.6), w = rng.range(0.6, 0.9); const pts = [[u, w]]; for (let k = 0; k < 9; k++) { u += rng.range(-0.14, 0.14); w -= rng.range(0.1, 0.2); pts.push([u, w]); } return pts; });
  const crackDist = (u, w) => { let best = 9; for (const cr of cracks) for (let i = 0; i < cr.length - 1; i++) { const [ax, ay] = cr[i], [bx, by] = cr[i + 1], vx = bx - ax, vy = by - ay, l2 = vx * vx + vy * vy, t = Math.max(0, Math.min(1, ((u - ax) * vx + (w - ay) * vy) / l2)); best = Math.min(best, Math.hypot(ax + vx * t - u, ay + vy * t - w)); } return best; };
  const G = (x, m, sd) => Math.exp(-(((x - m) / sd) ** 2));
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i); n.copy(v).normalize();
    const u = v.x / R, w = v.y / R, front = Math.max(0, n.z);
    let d = 0;
    if (front > 0.05) {
      const au = Math.abs(u);
      d += 0.13 * G(u, 0, 0.11) * G(w, -0.12, 0.28) * front;                   // nose bridge
      d += 0.07 * G(w - 0.08 * u * u, 0.34, 0.08) * (au < 0.75 ? 1 : 0) * front; // brow ridge
      d -= 0.11 * G(au, 0.38, 0.16) * G(w, 0.18, 0.11) * front;                   // eye sockets
      d += 0.06 * G(au, 0.48, 0.2) * G(w, -0.18, 0.16) * front;                   // cheekbones
      d -= 0.03 * G(w, -0.55, 0.05) * G(u, 0, 0.25) * front;                      // mouth groove
      if (M.shape === 'long') d += 0.12 * G(w, -0.95, 0.2) * G(u, 0, 0.3);       // chin point
      if (M.shape === 'moon' && u < -0.25 && n.z > 0.2) d -= 0.25 * (u + 0.25) * -1; // the cut cheek
    }
    const cd = cracks.length ? crackDist(u, w) : 9;
    if (front > 0.1 && cd < 0.035) d -= 0.025;                                     // seams are grooves
    v.copy(n).multiplyScalar(R * (1 + d)); v.x *= sc[0]; v.y *= sc[1]; v.z *= sc[2];
    p.setXYZ(i, v.x + hc.x, v.y + hc.y, v.z + hc.z);
    // glaze: base colour, slightly warmer in the hollows, cooler on the ridges; motifs on the front
    c.copy(cBase).multiplyScalar(0.92 + d * 0.9);
    if (front > 0.15) {
      const au = Math.abs(u), m = M.motif || 'none';
      let k = 0;
      if (m === 'tears') k = G(au, 0.38, 0.04) * (w < 0.05 && w > -0.75 ? 1 : 0);
      if (m === 'dots') k = (w > 0.5 && w < 0.66 && Math.cos(u * 26) > 0.6) ? 1 : 0;
      if (m === 'band') k = (w > 0.08 && w < 0.3) ? 0.85 : 0;
      if (m === 'half') k = u > 0.02 ? 0.75 : 0;
      if (m === 'spiral') { const a = Math.atan2(w + 0.25, u - 0.42), r = Math.hypot(u - 0.42, w + 0.25); k = r < 0.3 && Math.abs(Math.sin(a * 1 - r * 28)) < 0.35 ? 1 : 0; }
      c.lerp(cMotif, k);
    }
    if (cd < 0.035) c.multiplyScalar(0.4);
    col.set([c.r, c.g, c.b], i * 3);
  }
  g.setAttribute('color', new Float32BufferAttribute(col, 3)); g.deleteAttribute('uv'); g.computeVertexNormals();
  // accent (unlit, glowing): gold seams on the surface, light around the eyes
  const accent = [], deco = [];
  const surf = (u, w) => { // point on the displaced front surface at (u, w)
    const z = Math.sqrt(Math.max(0.02, 1 - u * u - w * w)), q = new Vector3(u, w, z).normalize(); let best = null, bd = 9;
    for (let i = 0; i < p.count; i += 3) { const dx = p.getX(i) - hc.x - q.x * R * sc[0], dy = p.getY(i) - hc.y - q.y * R * sc[1], dz = p.getZ(i) - hc.z - q.z * R * sc[2], dd = dx * dx + dy * dy + dz * dz; if (dd < bd) { bd = dd; best = i; } }
    return new Vector3(p.getX(best), p.getY(best), p.getZ(best)).sub(hc).multiplyScalar(1.006).add(hc);
  };
  for (const cr of cracks) { const pts = cr.map(([u, w]) => surf(u, w)); accent.push(paint(ribbonGeo(pts, 0.006 * s), new Color(2.6, 1.8, 0.6))); }
  if (M.glow) for (const x of [-0.4, 0.4]) { const ring = new TorusGeometry(0.03 * s, 0.006 * s, 6, 18); ring.scale(1.2, 0.75, 1); const at = surf(x, 0.2); ring.translate(at.x, at.y, at.z - 0.004 * s); accent.push(paint(ring, new Color(M.glow).multiplyScalar(2.4))); }
  // decorations (lit, part of the face mesh)
  const top = new Vector3(hc.x, hc.y + R * sc[1], hc.z);
  if (M.deco === 'crown') for (let k = 0; k < 7; k++) { const a = (k / 6 - 0.5) * 1.6, ray = new CylinderGeometry(0.002 * s, 0.006 * s, (0.05 + 0.03 * Math.cos(a * 2)) * s, 4).translate(0, 0.025 * s, 0); ray.rotateZ(-a * 0.8); ray.translate(top.x + Math.sin(a) * R * 0.75, top.y - (1 - Math.cos(a)) * R * 0.6, top.z + 0.04 * s); deco.push(paint(ray, M.decoColor ?? 0xf0a56f)); }
  if (M.deco === 'beads') for (const sd of [-1, 1]) for (let k = 0; k < 6; k++) { const b = new SphereGeometry(0.009 * s, 6, 4); b.translate(hc.x + sd * R * sc[0] * 0.98, hc.y - k * 0.022 * s, hc.z + 0.02 * s); (k === 5 ? accent : deco).push(paint(b, k === 5 ? new Color(0.4, 1.6, 1.9) : (M.decoColor ?? 0xaf3db6))); }
  if (M.deco === 'flower') for (let k = 0; k < 6; k++) { const a = (k / 6) * Math.PI * 2, pt = new SphereGeometry(0.016 * s, 6, 4).scale(1.6, 0.5, 0.8); pt.rotateZ(a); pt.translate(hc.x + R * 0.8 + Math.cos(a) * 0.02 * s, hc.y + R * 0.55 + Math.sin(a) * 0.02 * s, hc.z + 0.03 * s); deco.push(paint(pt, M.decoColor ?? 0xff8ac8)); }
  if (M.deco === 'horns') for (const sd of [-1, 1]) { const pts = Array.from({ length: 6 }, (_, k) => new Vector3(hc.x + sd * (R * 0.6 + k * 0.012 * s), top.y - 0.02 * s + k * 0.018 * s - k * k * 0.002 * s, hc.z - k * 0.01 * s)); const tube = new CylinderGeometry(0.004 * s, 0.014 * s, 0.1 * s, 6).translate(0, 0.05 * s, 0); tube.rotateZ(-sd * 0.7); tube.translate(pts[0].x, pts[0].y, pts[0].z); deco.push(paint(tube, M.decoColor ?? 0xe8dcc8)); }
  return { mask: g, deco, accent };
}

// outfit pieces: [{ geo, bones }] for the factory to skin; accent pieces glow
export function buildOutfit(rig, L, O) {
  const W = rig.world, s = rig.scale, out = [], accent = [];
  const add = (geo, bones) => out.push({ geo, bones });
  // mantle over the shoulders (a short cape, longer at the back)
  if (O.mantle) {
    const m = lathe([[0.07, 0.1], [0.17, 0.04], [0.25, -0.08], [0.29, -0.24], [0.3, -0.32]].map(([r, y]) => [r * s, y * s]), 22);
    const pp = m.attributes.position; for (let i = 0; i < pp.count; i++) { const z = pp.getZ(i); if (z < 0) pp.setY(i, pp.getY(i) - (-z / (0.3 * s)) * 0.12 * s * Math.min(1, -pp.getY(i) / (0.1 * s))); }
    m.computeVertexNormals(); m.translate(0, W.Neck.y - 0.04 * s, -0.01 * s);
    add(paint(m, O.mantle), ['Spine2', 'Neck', 'LeftShoulder', 'RightShoulder']);
    const clasp = new SphereGeometry(0.018 * s, 8, 6); clasp.translate(0, W.Neck.y - 0.05 * s, 0.13 * s); accent.push({ geo: paint(clasp, new Color(O.glow ?? 0xf0a56f).multiplyScalar(1.8)), bones: ['Spine2'] });
  }
  // embroidered hem: two bands near the bottom of the robe, a row of small motifs between them
  if (L.style === 'robed' && O.hem) {
    for (const [y, r] of [[0.1, 0.305], [0.17, 0.295]]) { const b = new CylinderGeometry(r * s + 0.004, r * s + 0.006, 0.025 * s, 22, 1, true); b.translate(0, y * s, 0); add(paint(b, O.hem), ['Hips', 'LeftUpLeg', 'RightUpLeg', 'LeftLeg', 'RightLeg']); }
    for (let k = 0; k < 14; k++) { const a = (k / 14) * Math.PI * 2, d = new BoxGeometry(0.018 * s, 0.03 * s, 0.004 * s); d.rotateZ(Math.PI / 4); d.rotateY(a); d.translate(Math.sin(a) * 0.302 * s, 0.135 * s, Math.cos(a) * 0.302 * s); add(paint(d, O.hem), ['Hips', 'LeftLeg', 'RightLeg']); }
  }
  // sash tied at the hip with two hanging tails
  if (O.sash) {
    const k = new SphereGeometry(0.035 * s, 8, 6).scale(1, 0.8, 0.6); k.translate(0.12 * s, W.Hips.y + 0.03 * s, 0.13 * s); add(paint(k, O.sash), ['Hips', 'Spine']);
    for (const dx of [0.1, 0.14]) { const pts = Array.from({ length: 6 }, (_, i) => new Vector3(dx * s + i * 0.004 * s, W.Hips.y - i * 0.07 * s, 0.155 * s + i * 0.008 * s)); add(paint(ribbonGeo(pts, 0.045 * s), O.sash), ['Hips', 'RightUpLeg']); }
  }
  // accessory
  const hand = (side) => W[`${side}Hand`].clone().add(new Vector3(Math.sign(W[`${side}Hand`].x) * 0.06 * s, 0, 0));
  if (O.accessory === 'lantern') {
    const h = hand('Right'), pole = new CylinderGeometry(0.008 * s, 0.008 * s, 0.32 * s, 5); pole.translate(h.x, h.y - 0.16 * s, h.z + 0.02 * s); add(paint(pole, 0x4a3a30), ['RightHand']);
    // an open cage (base, four bars, a pointed cap and ring) so the flame inside shows
    const ly = h.y - 0.45 * s, lz = h.z + 0.02 * s;
    const base = new CylinderGeometry(0.05 * s, 0.045 * s, 0.018 * s, 8); base.translate(h.x, ly + 0.009 * s, lz); add(paint(base, 0x6a4a2e), ['RightHand']);
    for (let k = 0; k < 4; k++) { const a = (k / 4) * Math.PI * 2 + 0.4, bar = new CylinderGeometry(0.004 * s, 0.004 * s, 0.1 * s, 3); bar.translate(h.x + Math.cos(a) * 0.045 * s, ly + 0.065 * s, lz + Math.sin(a) * 0.045 * s); add(paint(bar, 0x8a6a3e), ['RightHand']); }
    const cap = lathe([[0.058, 0], [0.035, 0.03], [0.006, 0.05]].map(([r, y]) => [r * s, y * s]), 8); cap.translate(h.x, ly + 0.115 * s, lz); add(paint(cap, 0x8a6a3e), ['RightHand']);
    const flame = new SphereGeometry(0.036 * s, 8, 6).scale(1, 1.3, 1); flame.translate(h.x, ly + 0.06 * s, lz); accent.push({ geo: paint(flame, new Color(O.glow ?? 0xf0a56f).multiplyScalar(2.6)), bones: ['RightHand'] });
  }
  if (O.accessory === 'staff') { const h = hand('Left'), st = new CylinderGeometry(0.014 * s, 0.018 * s, 1.7 * s, 6); st.translate(h.x, h.y - 0.75 * s + 0.6 * s, h.z + 0.03 * s); add(paint(st, 0x5a4048), ['LeftHand']); const orb = new SphereGeometry(0.04 * s, 10, 8); orb.translate(h.x, h.y + 0.7 * s, h.z + 0.03 * s); accent.push({ geo: paint(orb, new Color(O.glow ?? 0x40e0ff).multiplyScalar(2.2)), bones: ['LeftHand'] }); }
  if (O.accessory === 'satchel') { const bag = new BoxGeometry(0.16 * s, 0.13 * s, 0.06 * s); bag.translate(-0.2 * s, W.Hips.y - 0.02 * s, 0.05 * s); add(paint(bag, 0x6a4a3a), ['Hips', 'LeftUpLeg']); const strap = ribbonGeo([new Vector3(-0.19 * s, W.Hips.y + 0.05 * s, 0.11 * s), new Vector3(0, W.Spine1.y, 0.17 * s), new Vector3(0.13 * s, W.Spine2.y + 0.08 * s, 0.13 * s)], 0.025 * s); add(paint(strap, 0x4a3428), ['Spine', 'Spine1', 'Spine2']); }
  if (O.accessory === 'book') { const h = hand('Left'), bk = new BoxGeometry(0.15 * s, 0.03 * s, 0.2 * s); bk.translate(h.x - 0.02 * s, h.y + 0.01 * s, h.z + 0.08 * s); add(paint(bk, 0x3f2f7b), ['LeftHand']); }
  return { pieces: out, accent };
}
