// Procedural architecture of the City of the Threshold: houses with stone
// plinths, jettied plaster floors, timber beams, arched glowing windows,
// shutters, balconies and overhanging tiled roofs; market stalls; lanterns.
// Everything is added to a Kit (merged per material) – see geo.js.
import { BoxGeometry, CylinderGeometry, OctahedronGeometry, Matrix4, Vector3, Color, BufferGeometry, Float32BufferAttribute, PlaneGeometry } from 'three';
import { mat4, gablePrism, archFrame, wobblyBox } from './geo.js';

const WARM = [0xffb36b, 0xffa060, 0xffc890, 0xff9a7a, 0xffd2a0];
const COOL = [0x8fe8ff, 0xd59cff];

// Child transform helper: piece placed in the local frame of a building.
function frame(x, y, z, ry) {
  const M = mat4(x, y, z, ry);
  return (lx, ly, lz, lry = 0, rx = 0, rz = 0) => M.clone().multiply(mat4(lx, ly, lz, lry, rx, rz));
}

export function lantern(kit, m, { scale = 1, color = null, rng = Math.random } = {}) {
  // m: Matrix4 of the lantern's bottom centre
  const s = scale;
  const add = (mat, geo, lm) => kit.add(mat, geo, m.clone().multiply(lm));
  add('metal', new CylinderGeometry(0.16 * s, 0.2 * s, 0.06 * s, 8).translate(0, 0.03 * s, 0), new Matrix4());
  add('metal', new CylinderGeometry(0.02 * s, 0.24 * s, 0.16 * s, 8).translate(0, 0.52 * s, 0), new Matrix4());
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
    add('metal', new BoxGeometry(0.025 * s, 0.4 * s, 0.025 * s).translate(Math.cos(a) * 0.16 * s, 0.25 * s, Math.sin(a) * 0.16 * s), new Matrix4());
  }
  const c = color ?? WARM[Math.floor(rng() * WARM.length)];
  for (let i = 0; i < 2; i++) kit.glow(0.26 * s, 0.38 * s, m.clone().multiply(mat4(0, 0.06 * s, 0, i * Math.PI / 2)), c, 3.2, 1);
  const p = new Vector3(0, 0.3 * s, 0).applyMatrix4(m);
  kit.lights.push({ p, c: new Color(c) });
  return p;
}

export function lampPost(kit, x, y, z, ry = 0, rng = Math.random) {
  const f = frame(x, y, z, ry);
  kit.add('stone', new CylinderGeometry(0.22, 0.28, 0.35, 8).translate(0, 0.175, 0), f(0, 0, 0));
  kit.add('metal', new CylinderGeometry(0.06, 0.08, 3.1, 8).translate(0, 1.9, 0), f(0, 0, 0));
  kit.add('metal', new BoxGeometry(0.06, 0.06, 0.7).translate(0, 3.35, 0.3), f(0, 0, 0));
  kit.add('metal', new CylinderGeometry(0.012, 0.012, 0.3, 4).translate(0, 3.2, 0.62), f(0, 0, 0));
  lantern(kit, f(0, 2.62, 0.62), { scale: 1.1, rng });
  kit.post(x, z, 0.3);
  // phase 07: where the lantern hangs, for the warm pool it throws on the paving (lampPools in vegetation.js)
  (kit.lamps ||= []).push([x + Math.sin(ry) * 0.62, y, z + Math.cos(ry) * 0.62]);
}

export function bench(kit, x, y, z, ry = 0) {
  const f = frame(x, y, z, ry);
  kit.add('stone', new BoxGeometry(0.35, 0.42, 0.5).translate(0, 0.21, 0), f(-0.75, 0, 0));
  kit.add('stone', new BoxGeometry(0.35, 0.42, 0.5).translate(0, 0.21, 0), f(0.75, 0, 0));
  kit.add('wood', new BoxGeometry(2.0, 0.08, 0.55).translate(0, 0.46, 0), f(0, 0, 0));
  kit.add('wood', new BoxGeometry(2.0, 0.4, 0.06).translate(0, 0.72, -0.26), f(0, 0, 0, 0, -0.18));
  kit.solid(x, z, 2.1, 0.6, ry, y, y + 0.9);
}

function windowUnit(kit, f, wx, wy, wz, ry, rng, { flowers = false, cool = false } = {}) {
  const W = 0.78, H = 1.3;
  const m = f(wx, wy, wz, ry);
  const L = (lx, ly, lz, lry = 0) => m.clone().multiply(mat4(lx, ly, lz, lry));
  const lit = rng() < 0.82;
  const col = cool && rng() < 0.4 ? COOL[Math.floor(rng() * 2)] : WARM[Math.floor(rng() * WARM.length)];
  kit.glow(W, H, L(0, 0, 0.012), lit ? col : 0x30243a, lit ? 2.0 + rng() * 1.2 : 1, 0);
  // frame + lintel + sill
  kit.add('wood', new BoxGeometry(0.08, H + 0.1, 0.12).translate(0, H / 2, 0), L(-W / 2 - 0.04, 0, 0));
  kit.add('wood', new BoxGeometry(0.08, H + 0.1, 0.12).translate(0, H / 2, 0), L(W / 2 + 0.04, 0, 0));
  kit.add('stone', new BoxGeometry(W + 0.36, 0.12, 0.24).translate(0, 0, 0.06), L(0, -0.06, 0));
  kit.add('stone', new BoxGeometry(W + 0.3, 0.18, 0.16).translate(0, 0, 0), L(0, H + 0.12, 0));
  // open shutters
  const a = 0.5 + rng() * 1.0;
  for (const sgn of [-1, 1]) {
    const hinge = L(sgn * (W / 2 + 0.06), 0, 0.04, -sgn * a);
    kit.add('wood', new BoxGeometry(0.4, H, 0.04).translate(sgn * 0.2, H / 2, 0), hinge);
  }
  if (flowers) {
    kit.add('wood', new BoxGeometry(W + 0.2, 0.2, 0.26).translate(0, 0.1, 0.16), L(0, -0.2, 0));
    for (let i = 0; i < 5; i++) kit.flowers.push({ p: new Vector3(-W / 2 + 0.1 + i * (W - 0.2) / 4, 0.05, 0.16).applyMatrix4(L(0, 0, 0)), s: 0.5 + rng() * 0.4, hue: rng() });
  }
}

// w along local x (façade width), d along z (depth); front = +z.
export function house(kit, { x, y, z, ry = 0, w = 5, d = 4.5, floors = 2, rng, door = true, balcony = false, chimney = true, frontOnly = false, openDoor = false }) {
  const f = frame(x, y, z, ry);
  const plinthH = 0.9, FH = 2.85;
  kit.add('stone', wobblyBox(w + 0.3, plinthH, d + 0.3, rng, 0.03).translate(0, plinthH / 2, 0), f(0, 0, 0));
  let topO = 0;
  for (let fl = 0; fl < floors; fl++) {
    const y0 = plinthH + fl * FH;
    const o = fl > 0 ? 0.32 : 0; topO = o;
    if (!openDoor || fl > 0) kit.add('plaster', wobblyBox(w, FH, d + 2 * o, rng, 0.05).translate(0, FH / 2, 0), f(0, y0, 0));
    else {
      // ground floor with a real opening: four walls around a hollow room
      const t = 0.25, dw = 1.3;
      kit.add('plaster', new BoxGeometry(w, FH, t).translate(0, FH / 2, 0), f(0, y0, -d / 2 + t / 2));
      kit.add('plaster', new BoxGeometry(t, FH, d).translate(0, FH / 2, 0), f(-w / 2 + t / 2, y0, 0));
      kit.add('plaster', new BoxGeometry(t, FH, d).translate(0, FH / 2, 0), f(w / 2 - t / 2, y0, 0));
      const side = (w - dw) / 2;
      kit.add('plaster', new BoxGeometry(side, FH, t).translate(0, FH / 2, 0), f(-w / 2 + side / 2, y0, d / 2 - t / 2));
      kit.add('plaster', new BoxGeometry(side, FH, t).translate(0, FH / 2, 0), f(w / 2 - side / 2, y0, d / 2 - t / 2));
      kit.add('plaster', new BoxGeometry(dw, FH - 2.3, t).translate(0, (FH - 2.3) / 2, 0), f(0, y0 + 2.3, d / 2 - t / 2));
      kit.add('wood', new BoxGeometry(w - 0.5, 0.06, d - 0.5).translate(0, 0.03, 0), f(0, y0, 0)); // floor boards
      kit.add('wood', new BoxGeometry(w - 0.5, 0.12, d - 0.5).translate(0, 0, 0), f(0, y0 + FH - 0.06, 0)); // ceiling
    }
    if (fl === 0) for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) kit.add('stone', new BoxGeometry(0.34, FH, 0.34).translate(0, FH / 2, 0), f(sx * (w / 2 - 0.1), y0, sz * (d / 2 - 0.1)));
    kit.add('wood', new BoxGeometry(w + 0.14, 0.22, d + 2 * o + 0.14).translate(0, 0, 0), f(0, y0 + FH - 0.05, 0));
    if (o > 0) for (let i = 0; i <= 3; i++) {
      const bx = -w / 2 + 0.2 + i * (w - 0.4) / 3;
      kit.add('wood', new BoxGeometry(0.14, 0.16, 0.5).translate(0, 0, 0), f(bx, y0 - 0.05, d / 2 + o - 0.2));
      kit.add('wood', new BoxGeometry(0.14, FH - 0.1, 0.1).translate(0, FH / 2, 0), f(bx, y0, d / 2 + o + 0.02));
    }
    // windows
    const n = Math.max(1, Math.floor((w - 0.6) / 1.7));
    for (let i = 0; i < n; i++) {
      const wx = -w / 2 + (i + 0.5) * w / n;
      if (fl === 0 && door && Math.abs(wx) < 0.9) continue;
      windowUnit(kit, f, wx, y0 + 0.75, d / 2 + o, 0, rng, { flowers: fl > 0 && rng() < 0.6, cool: true });
      if (!frontOnly) windowUnit(kit, f, wx, y0 + 0.75, -d / 2 - o, Math.PI, rng, {});
    }
    if (d > 3.6 && !frontOnly) {
      windowUnit(kit, f, w / 2, y0 + 0.75, 0, Math.PI / 2, rng);
      windowUnit(kit, f, -w / 2, y0 + 0.75, 0, -Math.PI / 2, rng);
    }
  }
  // roof: ridge along x, overhanging
  const top = plinthH + floors * FH;
  const D2 = (d + 2 * topO) / 2 + 0.45, pitch = 0.62 + rng() * 0.2, rise = D2 * pitch;
  const slope = Math.hypot(D2, rise), ang = Math.atan2(rise, D2);
  for (const sgn of [-1, 1]) {
    const m = f(0, top + rise / 2 + 0.05, sgn * D2 / 2, 0, sgn * ang);
    kit.add('roof', new BoxGeometry(w + 1.0, 0.14, slope).translate(0, 0, 0), m);
    kit.add('wood', new BoxGeometry(w + 1.04, 0.2, 0.12).translate(0, 0, sgn * slope / 2), m);
  }
  kit.add('plaster', gablePrism(d + 2 * topO, rise, w), f(0, top, 0, Math.PI / 2));
  kit.add('wood', new BoxGeometry(w + 1.1, 0.2, 0.24), f(0, top + rise + 0.1, 0));
  // gable window (attic)
  if (rise > 1.6) for (const sgn of [-1, 1]) kit.glow(0.45, 0.7, f(sgn * (w / 2 + 0.02), top + 0.35, 0, sgn * Math.PI / 2), WARM[Math.floor(rng() * WARM.length)], 1.8, 0);
  if (chimney) {
    const cx = (rng() - 0.5) * w * 0.6;
    kit.add('stone', new BoxGeometry(0.6, rise + 1.2, 0.6).translate(0, (rise + 1.2) / 2, 0), f(cx, top, -D2 * 0.35));
    kit.add('stone', new BoxGeometry(0.8, 0.12, 0.8), f(cx, top + rise + 1.25, -D2 * 0.35));
  }
  // door
  if (door) {
    const dz = d / 2;
    if (!openDoor) kit.add('wood', new BoxGeometry(1.1, 2.15, 0.1).translate(0, 1.075, 0), f(0, plinthH - 0.02, dz + 0.02));
    kit.add('stone', archFrame(1.15, 1.6, 0.22, 0.34), f(0, plinthH - 0.02, dz + 0.05));
    kit.glow(0.6, 0.35, f(0, plinthH + 1.9, dz + 0.03), WARM[0], 1.6, 0);
    // step
    kit.add('stone', new BoxGeometry(1.6, plinthH * 0.5, 0.5).translate(0, plinthH * 0.25, 0), f(0, 0, dz + 0.4));
    kit.add('stone', new BoxGeometry(1.6, plinthH, 0.35).translate(0, plinthH * 0.5, 0), f(0, 0, dz + 0.12));
    lantern(kit, f(0.95, plinthH + 1.75, dz + 0.22), { scale: 0.8, rng });
    kit.add('metal', new BoxGeometry(0.05, 0.05, 0.3), f(0.95, plinthH + 2.35, dz + 0.1));
  }
  if (balcony && floors > 1) {
    const by = plinthH + FH, bw = Math.min(w * 0.7, 3.2), bz = d / 2 + 0.32;
    kit.add('wood', new BoxGeometry(bw, 0.12, 0.95).translate(0, 0, 0.47), f(0, by + 0.05, bz));
    for (let i = 0; i <= 8; i++) kit.add('wood', new BoxGeometry(0.05, 0.85, 0.05).translate(0, 0.42, 0), f(-bw / 2 + i * bw / 8, by + 0.1, bz + 0.9));
    kit.add('wood', new BoxGeometry(bw + 0.06, 0.08, 0.1), f(0, by + 0.95, bz + 0.9));
    for (const sx of [-1, 1]) kit.add('wood', new BoxGeometry(0.1, 0.9, 0.1).translate(0, 0, 0), f(sx * bw / 2.2, by - 0.4, bz + 0.45, 0, sx * 0, 0));
    for (let i = 0; i < 6; i++) kit.flowers.push({ p: new Vector3(-bw / 2 + 0.2 + i * (bw - 0.4) / 5, 0.15, 0.75).applyMatrix4(f(0, by + 0.1, bz)), s: 0.6 + rng() * 0.5, hue: rng() });
  }
  // plants at the foot of the walls
  for (let i = 0; i < 3; i++) if (rng() < 0.6) {
    const px = (rng() - 0.5) * (w - 1), m = f(px, 0, d / 2 + 0.55);
    kit.add('stone', new CylinderGeometry(0.28, 0.2, 0.42, 9).translate(0, 0.21, 0), m);
    for (let k = 0; k < 4; k++) kit.flowers.push({ p: new Vector3((rng() - 0.5) * 0.3, 0.45, (rng() - 0.5) * 0.3).applyMatrix4(m), s: 0.7 + rng() * 0.6, hue: rng() });
  }
  if (!openDoor) kit.solid(x, z, w + 0.4, d + 0.4 + 2 * topO, ry, y - 1, y + 40);
  else {
    // hollow house: wall colliders with a doorway at the front
    const c = Math.cos(ry), s = Math.sin(ry);
    const toW = (lx, lz) => [x + lx * c + lz * s, z - lx * s + lz * c];
    const wall = (lx, lz, ww, dd) => { const [wx, wz] = toW(lx, lz); kit.solid(wx, wz, ww, dd, ry, y - 1, y + 40); };
    wall(0, -d / 2, w + 0.4, 0.5); wall(-w / 2, 0, 0.5, d + 0.4); wall(w / 2, 0, 0.5, d + 0.4);
    const side = (w - 1.3) / 2;
    wall(-w / 2 + side / 2, d / 2, side + 0.2, 0.5); wall(w / 2 - side / 2, d / 2, side + 0.2, 0.5);
  }
  return { top, rise };
}

// Market stall: wooden frame, counter, striped awning, hanging lanterns, goods.
export function stall(kit, x, y, z, ry, rng, palette) {
  const f = frame(x, y, z, ry);
  const W = 2.8, D = 1.6;
  for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) kit.add('wood', new BoxGeometry(0.12, 2.6, 0.12).translate(0, 1.3, 0), f(sx * W / 2, 0, sz * D / 2));
  kit.add('wood', new BoxGeometry(W + 0.1, 0.9, 0.6).translate(0, 0.45, 0), f(0, 0, D / 2 - 0.3));
  kit.add('wood', new BoxGeometry(W + 0.3, 0.07, 0.75).translate(0, 0, 0), f(0, 0.92, D / 2 - 0.3));
  kit.add('wood', new BoxGeometry(W, 0.06, 0.4), f(0, 1.5, -D / 2 + 0.25));
  // awning (cloth: vertex-coloured stripes, swaying)
  const segs = 10, g = new PlaneGeometry(W + 0.5, D + 0.9, segs, 4);
  const p = g.attributes.position, col = [], sway = [];
  const c1 = new Color(palette[0]), c2 = new Color(palette[1]);
  for (let i = 0; i < p.count; i++) {
    const u = (p.getX(i) / (W + 0.5) + 0.5), v = p.getY(i) / (D + 0.9) + 0.5;
    const z2 = (v - 0.5) * (D + 0.9);
    p.setXYZ(i, p.getX(i), 2.75 + 0.35 - v * 0.55 - Math.sin(u * Math.PI * segs) * 0.03 + (v > 0.95 ? 0 : 0), z2);
    const c = Math.floor(u * 7) % 2 ? c1 : c2;
    col.push(c.r, c.g, c.b); sway.push(v * 1.0);
  }
  g.setAttribute('color', new Float32BufferAttribute(col, 3));
  g.setAttribute('aSway', new Float32BufferAttribute(sway, 1));
  g.computeVertexNormals();
  g.applyMatrix4(f(0, 0, 0));
  (kit.cloth ||= []).push(g);
  // hanging lanterns
  lantern(kit, f(-W / 2 + 0.3, 2.05, D / 2 + 0.25), { scale: 0.7, rng });
  if (rng() < 0.6) lantern(kit, f(W / 2 - 0.3, 2.1, D / 2 + 0.25), { scale: 0.6, rng, color: COOL[Math.floor(rng() * 2)] });
  // goods: jars, crystals, books
  for (let i = 0; i < 7; i++) {
    const gx = -W / 2 + 0.3 + i * (W - 0.6) / 6, k = rng();
    const m = f(gx, 0.96, D / 2 - 0.3 + (rng() - 0.5) * 0.25, rng() * 3);
    if (k < 0.4) kit.add('stone', new CylinderGeometry(0.09, 0.12, 0.28 + rng() * 0.2, 9).translate(0, 0.16, 0), m);
    else if (k < 0.7) kit.add('crystal', new OctahedronGeometry(0.11 + rng() * 0.08, 0).scale(0.7, 1.6, 0.7).translate(0, 0.18, 0), m);
    else kit.add('wood', new BoxGeometry(0.22, 0.06 + rng() * 0.1, 0.3).translate(0, 0.05, 0), m);
  }
  for (let i = 0; i < 5; i++) {
    const m = f(-W / 2 + 0.3 + i * 0.55, 1.53, -D / 2 + 0.25);
    if (rng() < 0.5) kit.add('crystal', new OctahedronGeometry(0.1, 0).scale(0.8, 1.5, 0.8).translate(0, 0.14, 0), m);
    else kit.add('stone', new CylinderGeometry(0.08, 0.08, 0.22, 8).translate(0, 0.11, 0), m);
  }
  kit.solid(x, z, W + 0.3, D + 0.2, ry, y, y + 3);
}
