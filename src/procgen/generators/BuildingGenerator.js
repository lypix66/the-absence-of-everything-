// Modular buildings with coherent architectural proportions.
// Local frame: origin at the middle of the FRONT facade at ground level, the
// facade faces +z (the street), width along x, depth along -z.
// Rules (not just randomness):
//  - bays of 2.2–2.8 m; ground floor 3.6–4.3 m, upper floors 3.0–3.3 m;
//  - windows 0.85–1.15 m wide, ~0.58 × floor height, sill 0.85 m, aligned on bays;
//  - the door sits in the central bay; balconies on the piano nobile (1st floor),
//    symmetric around the axis; ornaments decrease with height;
//  - roof pitch 30–40°, overhang 0.35 m; gables face the street on narrow, deep houses.
import { Vector3, Color, Matrix4 } from 'three';
import { box, cyl, lathe, gableRoof, hipRoof, archFrame, archWall, archPane, mat, plane, ico, sphere, cone, taperedTube } from '../core/geometry.js';
import { PALETTE } from '../core/MaterialLibrary.js';

export const STYLES = ['townhouse', 'arcade', 'tower', 'workshop', 'palazzo'];
export const ROOFS = ['gable', 'gable-street', 'hip', 'dome', 'terrace', 'spire'];

// sensible defaults per style; any field can be overridden by params
const STYLE_DEFAULTS = {
  townhouse: { bays: 3, floors: 3, facade: 'plaster', roof: 'gable', window: 'rect', shutters: true, balcony: 0.6, ornament: 0.5, plinth: 0.45, stair: 'stoop' },
  arcade: { bays: 4, floors: 3, facade: 'stone', roof: 'hip', window: 'arched', shutters: false, balcony: 0.4, ornament: 0.7, plinth: 0.15, arcade: true, stair: 'none' },
  tower: { bays: 2, floors: 5, facade: 'plaster', roof: 'dome', window: 'arched', shutters: false, balcony: 0.3, ornament: 0.8, plinth: 0.3, stair: 'stoop' },
  workshop: { bays: 3, floors: 2, facade: 'timber', roof: 'gable-street', window: 'pair', shutters: true, balcony: 0.2, ornament: 0.2, plinth: 0.2, stair: 'side' },
  palazzo: { bays: 5, floors: 3, facade: 'stone', roof: 'terrace', window: 'arched', shutters: false, balcony: 0.9, ornament: 1, plinth: 0.6, stair: 'stoop' },
  // round hall with a portico and a ribbed dome (phase 04). Not in STYLES: the street
  // sequencer never picks it, it is placed on purpose (a plaza, a crossing).
  rotunda: { bays: 0, floors: 2, facade: 'plaster', roof: 'dome', window: 'arched', shutters: false, balcony: 0, ornament: 0.9, plinth: 0.55, stair: 'stoop', radius: 4.6 },
};
export const ALL_STYLES = [...STYLES, 'rotunda'];
const TINTS = [PALETTE.plasterRose, PALETTE.plasterLilac, PALETTE.plasterOchre, PALETTE.plasterCream, PALETTE.plasterTeal];
const SHUTTERS = [0x2ec8b4, 0x5b3a8c, 0xd43a8a, 0x3a6a9a, 0x8a5a3a];
const LIT = [new Color(2.6, 1.55, 0.7), new Color(2.4, 1.2, 0.9), new Color(1.9, 1.4, 1.0)];
// option `warm` (phase 06 lab): deeper amber panes that stay coloured after tone mapping and bloom,
// with mullions; the default LIT is kept for the chapter so its look does not change
const LIT_WARM = [new Color(1.7, 0.78, 0.26), new Color(1.5, 0.62, 0.3), new Color(1.6, 0.9, 0.4)];

export class BuildingGenerator {
  constructor(builder) { this.b = builder; }

  // resolve a full parameter set from a partial one (style rules + seed)
  resolve(params = {}) {
    const rng = this.b.rng.fork(params.seed ?? 1);
    const style = params.style || rng.pick(STYLES);
    const d = { ...STYLE_DEFAULTS[style] };
    const p = { style, ...d, ...params };
    p.bayW = p.bayW ?? rng.range(2.25, 2.75);
    p.depth = p.depth ?? (style === 'tower' ? p.bays * p.bayW : rng.range(6.5, 9));
    p.groundH = p.groundH ?? (p.arcade ? rng.range(4.1, 4.4) : rng.range(3.6, 3.9));
    p.floorH = p.floorH ?? rng.range(3.0, 3.3);
    p.tint = p.tint ?? (p.facade === 'stone' ? rng.pick([PALETTE.stoneWarm, PALETTE.stoneCool, 0xffffff]) : rng.pick(TINTS));
    p.trim = p.trim ?? (p.facade === 'stone' ? 0xfff4e8 : rng.pick([0xf2e6d8, 0xfff4e8, 0xe0d4f0]));
    p.roofTint = p.roofTint ?? rng.pick([PALETTE.roofTerracotta, PALETTE.roofViolet, PALETTE.roofTeal, 0xffffff]);
    p.shutterColor = p.shutterColor ?? rng.pick(SHUTTERS);
    p.lit = p.lit ?? rng.range(0.3, 0.6);
    p.x = p.x ?? 0; p.y = p.y ?? 0; p.z = p.z ?? 0; p.ry = p.ry ?? 0;
    p.width = style === 'rotunda' ? 2 * p.radius : p.bays * p.bayW;
    if (style === 'rotunda') p.depth = 2 * p.radius;
    p.height = p.plinth + p.groundH + (p.floors - 1) * p.floorH;
    p.rng = rng;
    return p;
  }

  // writes into `batch`; returns info for layout, lighting and collisions
  generate(params, batch) {
    const p = this.resolve(params);
    if (p.style === 'rotunda') return this.rotunda(p, batch);
    const { rng } = p;
    const W = p.width, D = p.depth, root = mat(p.x, p.y, p.z, p.ry);
    const emitters = [];
    const put = (mk, geo, lx, ly, lz, ry = 0, color = 0xffffff, rx = 0, rz = 0) => batch.add(mk, geo, new Matrix4().multiplyMatrices(root, mat(lx, ly, lz, ry, rx, rz)), { color });
    const inst = (key, geo, mk, lx, ly, lz, ry, sx, sy, sz, color) => batch.instance(key, geo, mk, new Matrix4().multiplyMatrices(root, mat(lx, ly, lz, ry, 0, 0, sx, sy, sz)), color);
    const world = (lx, ly, lz) => new Vector3(lx, ly, lz).applyMatrix4(root);
    const wallMat = p.facade === 'stone' ? 'stone' : 'plaster';
    const floorY = (f) => p.plinth + (f === 0 ? 0 : p.groundH + (f - 1) * p.floorH);
    const floorHt = (f) => (f === 0 ? p.groundH : p.floorH);
    const bayX = (i) => -W / 2 + p.bayW * (i + 0.5);
    const mid = Math.floor(p.bays / 2), odd = p.bays % 2 === 1;
    const doorBay = odd ? mid : mid - (rng.chance(0.5) ? 1 : 0);

    // --- plinth and walls
    put('stone', box(W + 0.16, p.plinth + 0.02, D + 0.16), 0, 0, -D / 2, 0, PALETTE.stoneWarm);
    if (p.arcade) {
      const back = 2.2; // arcade gallery depth
      put(wallMat, box(W, p.groundH, D - back), 0, p.plinth, -D / 2 - back / 2, 0, p.tint);
      put(wallMat, box(W, p.height - p.plinth - p.groundH, D), 0, p.plinth + p.groundH, -D / 2, 0, p.tint);
      put('stone', box(W, 0.25, back), 0, p.plinth + p.groundH - 0.25, -back / 2, 0, p.trim); // gallery ceiling
      for (let i = 0; i < p.bays; i++) {
        put('stone', archWall(p.bayW, p.groundH, p.bayW * 0.74, p.groundH * 0.55, 0.45), bayX(i), p.plinth, -0.22, 0, p.trim);
      }
    } else {
      put(wallMat, box(W, p.height - p.plinth, D), 0, p.plinth, -D / 2, 0, p.tint);
    }
    if (p.facade === 'timber') this.timber(p, put, W, D, floorY);

    // --- floor lines, cornice, corners
    for (let f = 1; f < p.floors; f++) if (p.ornament > 0.15 || f === 1)
      put('stone', box(W + 0.14, 0.16, D + 0.14), 0, floorY(f) - 0.08, -D / 2, 0, p.trim);
    put('stone', box(W + 0.32, 0.22, D + 0.32), 0, p.height - 0.22, -D / 2, 0, p.trim);
    if (p.roof !== 'terrace') put('stone', box(W + 0.5, 0.12, D + 0.5), 0, p.height, -D / 2, 0, p.trim);
    if (p.ornament > 0.45) { // quoins on stone, pilasters on plaster
      for (const sx of [-1, 1]) {
        if (p.facade === 'stone') for (let y = p.plinth, k = 0; y < p.height - 0.6; y += 0.55, k++)
          put('stone', box(k % 2 ? 0.5 : 0.8, 0.5, 0.1), sx * (W / 2 - (k % 2 ? 0.25 : 0.4) + 0.02), y, 0.04, 0, 0xfff4e8);
        else put('stone', box(0.42, p.height - p.plinth - 0.22, 0.12), sx * (W / 2 - 0.21), p.plinth, 0.06, 0, p.trim);
      }
    }

    // --- openings
    const litFloor = Array.from({ length: p.floors }, () => rng.chance(p.lit) ? rng.range(0.5, 1) : rng.range(0, 0.25));
    const balconyBays = new Set();
    if (p.floors > 1 && rng.chance(p.balcony)) {
      if (odd) balconyBays.add(mid); else { balconyBays.add(mid - 1); balconyBays.add(mid); }
      if (p.balcony > 0.75 && p.bays >= 5) { balconyBays.add(0); balconyBays.add(p.bays - 1); }
    }
    for (let f = 0; f < p.floors; f++) {
      const fy = floorY(f), fh = floorHt(f);
      for (let i = 0; i < p.bays; i++) {
        const x = bayX(i);
        if (f === 0 && i === doorBay) { this.door(p, put, inst, x, fy, emitters, world); continue; }
        if (f === 0 && p.arcade) { this.window(p, put, inst, x, fy + 0.9, 1.0, fh * 0.45, -2.2, litFloor[f], 'rect'); continue; }
        const balc = f === 1 && balconyBays.has(i);
        const ww = Math.min(1.15, Math.max(0.85, p.bayW * 0.42)), wh = fh * (balc ? 0.74 : f === 0 ? 0.52 : 0.58);
        const sill = balc ? 0.05 : f === 0 ? 1.0 : 0.85;
        this.window(p, put, inst, x, fy + sill, ww, wh, 0, litFloor[f], p.window, { balc, top: f === p.floors - 1, f });
        if (balc) this.balcony(p, put, inst, x, fy, ww + 0.9);
      }
    }

    // --- side and back walls get openings too (option `sides`): no blind wall seen from a quay or a gap
    if (p.sides) this.sideOpenings(p, batch, root, W, D, floorY, floorHt);

    // --- roof
    this.roof(p, put, inst, W, D, emitters, world);
    if (p.stair === 'side' && p.floors > 1) this.sideStair(p, put, inst, W, D, floorY(1));

    return {
      params: p, emitters,
      footprint: { x: p.x, z: p.z, w: W, d: D, ry: p.ry },
      door: world(bayX(doorBay), p.plinth, 0.6),
      collider: { center: world(0, 0, -D / 2), w: W + 0.3, d: D + 0.3, ry: p.ry },
      height: p.height,
    };
  }

  window(p, put, inst, x, y, w, h, z, lit, kind, { balc = false, top = false, f = 0 } = {}) {
    const { rng } = p;
    const pane = this.b.shared('pane-' + kind, () => (kind === 'arched' || kind === 'round' ? archPane(1, 1.6) : plane(1, 1).translate(0, 0.5, 0)));
    const isLit = rng.chance(lit);
    const glow = (p.warm ? LIT_WARM : LIT)[rng.int(0, 2)].clone().multiplyScalar(rng.range(0.7, 1.1));
    const paneH = kind === 'arched' || kind === 'round' ? h / 1.6 : h;
    const pairs = kind === 'pair' ? [-w * 0.26, w * 0.26] : [0];
    const pw = kind === 'pair' ? w * 0.46 : w;
    for (const dx of pairs) {
      const sy = kind === 'arched' || kind === 'round' ? paneH : h;
      inst('pane-' + kind + (isLit ? '-lit' : ''), pane, isLit ? 'glow' : 'glass', x + dx, y, z + 0.015, 0, pw, sy, 1, isLit ? glow : 0xffffff);
    }
    if (p.warm) { // mullion and transom: a lit window reads as a window, not a white rectangle
      const mh = kind === 'arched' || kind === 'round' ? paneH : h;
      for (const dx of pairs) { put('wood', box(0.05, mh, 0.05), x + dx, y, z + 0.04, 0, PALETTE.woodDark); put('wood', box(pw, 0.05, 0.05), x + dx, y + mh * 0.62, z + 0.04, 0, PALETTE.woodDark); }
    }
    // frame (protrudes 8 cm), sill, head
    const t = 0.1;
    put('stone', box(w + 2 * t, t, 0.12), x, y - t, z + 0.02, 0, p.trim);
    put('stone', box(t, h, 0.1), x - w / 2 - t / 2, y, z + 0.03, 0, p.trim);
    put('stone', box(t, h, 0.1), x + w / 2 + t / 2, y, z + 0.03, 0, p.trim);
    if (kind === 'arched' || kind === 'round') put('stone', archFrame(w, h - w / 2, t, 0.1, 10), x, y, z + 0.03, 0, p.trim);
    else put('stone', box(w + 2 * t + (p.ornament > 0.4 ? 0.16 : 0), p.ornament > 0.4 ? 0.2 : t, 0.14), x, y + h, z + 0.04, 0, p.trim);
    if (!balc) put('stone', box(w + 0.3, 0.07, 0.24), x, y - 0.08, z + 0.1, 0, p.trim); // sill
    if (p.ornament > 0.6 && f === 1 && !top && kind !== 'arched') // pediment on the piano nobile
      put('stone', gableRoof(w + 0.5, 0.16, 0.32), x, y + h + 0.2, z + 0.1, 0, p.trim);
    if (p.shutters && !balc && kind !== 'arched') for (const s of [-1, 1])
      put('wood', box(w * 0.5, h, 0.05), x + s * (w * 0.75 + 0.1), y, z + 0.06, 0, p.shutterColor);
    if (!balc && rng.chance(0.3)) { // flower box with blooms
      put('wood', box(w + 0.1, 0.22, 0.26), x, y - 0.02, z + 0.2, 0, 0x6a4a3a);
      const bloom = this.b.shared('bloom', () => ico(0.09, 0));
      const c = new Color(rng.pick([PALETTE.pink, PALETTE.magenta, PALETTE.gold, 0xf4f0ff]));
      for (let k = 0; k < 5; k++) inst('bloom', bloom, 'plain', x - w / 2 + 0.1 + k * (w - 0.2) / 4, y + 0.24, z + 0.22, rng.range(0, 6), 1, 0.8, 1, c);
    }
  }

  door(p, put, inst, x, y, emitters, world) {
    const w = 1.25, h = 2.45;
    put('wood', archPane(w, h), x, y, 0.01, 0, PALETTE.woodDark);
    put('stone', archFrame(w, h - w / 2, 0.16, 0.18, 12), x, y, 0.06, 0, p.trim);
    if (p.ornament > 0.5) put('stone', box(0.22, 0.3, 0.12), x, y + h - 0.05, 0.12, 0, p.trim); // keystone
    // lantern beside the door
    const lan = this.b.shared('lantern-glow', () => sphere(0.1, 8, 6).scale(1, 1.4, 1));
    const lx = x + w / 2 + 0.45, ly = y + 2.1;
    put('metal', box(0.05, 0.05, 0.3), lx, ly + 0.2, 0.15, 0, PALETTE.bronze);
    inst('lantern-glow', lan, 'glow', lx, ly, 0.3, 0, 1, 1, 1, new Color(3.2, 1.9, 0.8));
    emitters.push({ pos: world(lx, ly, 0.5), color: 0xffb070, intensity: 6, range: 9 });
    // stoop: steps up to the plinth
    if (p.stair !== 'none' && p.plinth > 0.18) {
      const n = Math.max(1, Math.round(p.plinth / 0.17)), rise = p.plinth / n;
      for (let k = 0; k < n; k++) put('stone', box(w + 0.9 - k * 0.08, rise * (k + 1), 0.3), x, 0, 0.15 + (n - 1 - k) * 0.3, 0, PALETTE.stoneWarm);
    }
  }

  balcony(p, put, inst, x, fy, w) {
    const dpt = 0.9;
    put('stone', box(w, 0.14, dpt), x, fy - 0.14, dpt / 2, 0, p.trim);
    for (const s of [-1, 1]) put('stone', box(0.16, 0.36, dpt * 0.8), x + s * (w / 2 - 0.25), fy - 0.5, dpt * 0.4, 0, p.trim);
    const post = this.b.shared('baluster', () => lathe([[0.03, 0], [0.05, 0.12], [0.03, 0.45], [0.05, 0.8], [0.03, 0.88]], 6));
    const n = Math.max(4, Math.round(w / 0.16));
    for (let k = 0; k <= n; k++) inst('baluster', post, 'metal', x - w / 2 + 0.08 + k * (w - 0.16) / n, fy, dpt - 0.08, 0, 1, 1, 1, PALETTE.bronze);
    for (const s of [-1, 1]) for (let k = 1; k < 5; k++) inst('baluster', post, 'metal', x + s * (w / 2 - 0.08), fy, dpt - 0.08 - k * dpt / 5, 0, 1, 1, 1, PALETTE.bronze);
    put('metal', box(w, 0.05, 0.07), x, fy + 0.95, dpt - 0.08, 0, PALETTE.bronze);
    // hanging plant
    if (p.rng.chance(0.6)) {
      const leaf = this.b.shared('trail-leaf', () => ico(0.12, 0).scale(1, 1.6, 1));
      for (let k = 0; k < 6; k++) inst('trail-leaf', leaf, 'foliage', x - w / 2 + 0.2 + p.rng.next() * (w - 0.4), fy - 0.2 - p.rng.next() * 0.6, dpt + 0.02, p.rng.range(0, 6), 1, 1, 1, new Color(PALETTE.turquoise).multiplyScalar(0.7));
    }
  }

  roof(p, put, inst, W, D, emitters, world) {
    const { rng } = p, top = p.height + 0.12, ov = 0.35;
    const pitch = rng.range(0.55, 0.75); // tan(29°..37°)
    // phase 06: tiled roofs with ridge, barge boards, gutters, downpipes, chimney pots and dormers (opt-in)
    if (p.roofDetail && this.b.arch?.roof(p, put, inst, W, D, top, ov, pitch, emitters, world)) return;
    switch (p.roof) {
      case 'gable': {
        const h = (D / 2 + ov) * pitch;
        put('roof', gableRoof(W + 2 * ov, D + 2 * ov, h), 0, top, -D / 2, 0, p.roofTint);
        put(p.facade === 'stone' ? 'stone' : 'plaster', gableRoof(W - 0.02, D, h * (D / (D + 2 * ov))), 0, top - 0.12, -D / 2, 0, p.tint);
        this.chimneys(p, put, W, D, top, h);
        if (p.floors <= 3 && rng.chance(0.6)) this.dormer(p, put, inst, rng.range(-W / 4, W / 4), top, -D / 2 + D * 0.22, h * 0.45);
        break;
      }
      case 'gable-street': {
        const h = (W / 2 + ov) * pitch;
        put('roof', gableRoof(D + 2 * ov, W + 2 * ov, h), 0, top, -D / 2, Math.PI / 2, p.roofTint);
        put(p.facade === 'stone' ? 'stone' : 'plaster', gableRoof(D - 0.02, W, h * (W / (W + 2 * ov))), 0, top - 0.12, -D / 2, Math.PI / 2, p.tint);
        // round window in the street gable
        const ow = this.b.shared('oculus', () => archPane(1, 1));
        inst('oculus', ow, 'glow', 0, top + h * 0.25, 0.02, 0, 0.7, 0.7, 1, new Color(2.2, 1.3, 0.6));
        put('stone', archFrame(0.7, 0.35, 0.1, 0.1, 10), 0, top + h * 0.25, 0.05, 0, p.trim);
        this.chimneys(p, put, W, D, top, h);
        break;
      }
      case 'hip': {
        const h = (Math.min(W, D) / 2 + ov) * pitch;
        put('roof', hipRoof(W + 2 * ov, D + 2 * ov, h), 0, top, -D / 2, 0, p.roofTint);
        this.chimneys(p, put, W, D, top, h * 0.7);
        break;
      }
      case 'dome': {
        const r = Math.min(W, D) * 0.42;
        put('stone', cyl(r + 0.1, r + 0.1, 1.1, 16), 0, top, -D / 2, 0, p.trim); // drum
        put('roof', hipRoof(W + 0.4, D + 0.4, 0.5), 0, top, -D / 2, 0, p.roofTint);
        put('metal', lathe(Array.from({ length: 9 }, (_, i) => { const a = (i / 8) * Math.PI / 2; return [Math.cos(a) * r, Math.sin(a) * r * 1.15]; }), 18), 0, top + 1.1, -D / 2, 0, rng.pick([0x5aa8a0, 0x8a6ab0, PALETTE.bronze]));
        const lan = this.b.shared('dome-lantern', () => cyl(0.25, 0.25, 0.6, 8));
        inst('dome-lantern', lan, 'glow', 0, top + 1.1 + r * 1.15, -D / 2, 0, 1, 1, 1, new Color(1.2, 2.6, 2.8));
        put('metal', cone(0.3, 0.6, 8), 0, top + 1.7 + r * 1.15, -D / 2, 0, PALETTE.bronze);
        emitters.push({ pos: world(0, top + 1.4 + r * 1.15, -D / 2), color: 0x60e8ff, intensity: 8, range: 14 });
        break;
      }
      case 'spire': {
        const h = Math.max(W, D) * 1.1;
        put('roof', hipRoof(W + 0.6, D + 0.6, h), 0, top, -D / 2, 0, p.roofTint);
        put('metal', cone(0.08, 1.4, 6), 0, top + h - 0.1, -D / 2, 0, PALETTE.bronze);
        break;
      }
      case 'terrace': default: {
        // parapet with balusters, planters and a pergola
        put('stone', box(W, 0.12, D), 0, top - 0.12, -D / 2, 0, p.trim);
        for (const [w, d, x, z] of [[W, 0.25, 0, -0.12], [W, 0.25, 0, -D + 0.12], [0.25, D, -W / 2 + 0.12, -D / 2], [0.25, D, W / 2 - 0.12, -D / 2]])
          put('stone', box(w, 0.9, d), x, top, z, 0, p.trim);
        for (let k = 0; k < 3; k++) {
          const px = -W / 2 + 1 + k * (W - 2) / 2;
          put('stone', box(0.7, 0.5, 0.7), px, top, -0.8, 0, PALETTE.stoneWarm);
          const bush = this.b.shared('terrace-bush', () => ico(0.45, 1));
          inst('terrace-bush', bush, 'foliage', px, top + 0.75, -0.8, rng.range(0, 6), 1, 0.8, 1, new Color(rng.pick([PALETTE.turquoise, PALETTE.violet, PALETTE.pink])));
        }
        for (const sx of [-1, 1]) for (const sz of [-1.8, -D + 1.2]) put('wood', box(0.12, 2.3, 0.12), sx * (W / 2 - 1.2), top, sz, 0, PALETTE.woodDark);
        for (let k = 0; k < 7; k++) put('wood', box(W - 2.2, 0.08, 0.1), 0, top + 2.3, -1.8 - k * (D - 3) / 6, 0, PALETTE.woodDark);
      }
    }
  }

  // windows on the back (-z) and side (±x) walls: same rules as the front (bays, sills,
  // frames), fewer lit, no door or balcony; ground floor only on long walls
  sideOpenings(p, batch, root, W, D, floorY, floorHt) {
    const walls = [[0, -D, Math.PI, W], [-W / 2, -D / 2, -Math.PI / 2, D], [W / 2, -D / 2, Math.PI / 2, D]];
    const saved = { shutters: p.shutters, ornament: p.ornament };
    p.ornament = Math.min(p.ornament, 0.4); // simpler surrounds away from the street
    for (const [wx, wz, wr, len] of walls) {
      if (p.style === 'workshop' && p.stair === 'side' && wr > 0 && wx > 0) continue; // the external stair runs along +x
      const M = new Matrix4().multiplyMatrices(root, mat(wx, 0, wz, wr));
      const put = (mk, geo, lx, ly, lz, ry = 0, color = 0xffffff, rx = 0, rz = 0) => batch.add(mk, geo, new Matrix4().multiplyMatrices(M, mat(lx, ly, lz, ry, rx, rz)), { color });
      const inst = (key, geo, mk, lx, ly, lz, ry, sx, sy, sz, color) => batch.instance(key, geo, mk, new Matrix4().multiplyMatrices(M, mat(lx, ly, lz, ry, 0, 0, sx, sy, sz)), color);
      const n = Math.max(1, Math.floor((len - 0.9) / 2.6)), step = len / n;
      for (let f = 0; f < p.floors; f++) {
        if (f === 0 && (len < 7 || p.arcade)) continue;
        const fh = floorHt(f), fy = floorY(f);
        for (let i = 0; i < n; i++) {
          if (p.rng.chance(0.18)) continue; // a few blind bays: walls are lived-in, not grids
          const x = -len / 2 + step * (i + 0.5), ww = 0.85, wh = fh * (f === 0 ? 0.5 : 0.55);
          p.shutters = saved.shutters && p.rng.chance(0.6);
          this.window(p, put, inst, x, fy + (f === 0 ? 1.0 : 0.85), ww, wh, 0, p.lit * 0.6, p.window === 'pair' ? 'rect' : p.window, { top: f === p.floors - 1, f: 0 });
        }
      }
    }
    Object.assign(p, saved);
  }

  chimneys(p, put, W, D, top, h) {
    const n = p.rng.int(1, 2);
    for (let k = 0; k < n; k++) {
      const x = (k === 0 ? -1 : 1) * W * p.rng.range(0.18, 0.32), z = -D * p.rng.range(0.3, 0.7);
      put('stone', box(0.55, h + 1.0, 0.55), x, top, z, 0, PALETTE.stoneWarm);
      put('stone', box(0.7, 0.12, 0.7), x, top + h + 1.0, z, 0, p.trim);
    }
  }

  dormer(p, put, inst, x, top, z, h) {
    put('plaster', box(1.3, 1.3, 1.4), x, top + h * 0.3, z - 0.2, 0, p.tint);
    put('roof', gableRoof(1.6, 1.9, 0.7), x, top + h * 0.3 + 1.3, z - 0.2, Math.PI / 2, p.roofTint);
    const pane = this.b.shared('pane-rect', () => plane(1, 1).translate(0, 0.5, 0));
    inst('pane-rect-lit', pane, 'glow', x, top + h * 0.3 + 0.25, z + 0.51, 0, 0.7, 0.85, 1, new Color(2.2, 1.3, 0.6));
  }

  timber(p, put, W, D, floorY) {
    const beam = PALETTE.woodDark;
    for (let f = 1; f < p.floors; f++) {
      const y0 = floorY(f), y1 = f === p.floors - 1 ? p.height : floorY(f + 1);
      put('wood', box(W + 0.04, 0.18, 0.1), 0, y0, 0.03, 0, beam);
      for (let i = 0; i <= p.bays; i++) put('wood', box(0.16, y1 - y0, 0.1), -W / 2 + i * p.bayW, y0, 0.03, 0, beam);
      for (let i = 0; i < p.bays; i++) { // braces between windows
        const x = -W / 2 + i * p.bayW + 0.35, len = Math.hypot(0.55, (y1 - y0) * 0.4);
        put('wood', box(0.1, len, 0.08), x, y0 + 0.1, 0.03, 0, beam, 0, -Math.atan2(0.55, (y1 - y0) * 0.4));
      }
    }
  }

  sideStair(p, put, inst, W, D, y1) {
    // external stair along the +x wall, from the street side to a first-floor landing at the back
    const n = Math.round(y1 / 0.18), rise = y1 / n, run = Math.min(0.3, (D - 2.2) / n);
    for (let k = 0; k < n; k++) put('stone', box(1.1, rise * (k + 1), run), W / 2 + 0.55, 0, -0.4 - k * run, 0, PALETTE.stoneWarm);
    const landZ = -0.4 - n * run - 0.6;
    put('stone', box(1.1, y1, 1.2), W / 2 + 0.55, 0, landZ, 0, PALETTE.stoneWarm);
    const len = Math.hypot(n * run, y1);
    put('metal', box(0.05, 0.05, len), W / 2 + 1.08, y1 / 2 + 0.95, -0.4 - n * run / 2, 0, PALETTE.bronze, Math.atan2(y1, n * run));
    put('wood', archPane(1.0, 2.2), W / 2 + 0.01, y1, landZ, Math.PI / 2, PALETTE.woodDark);
  }

  // Rotunda: drum of radius R behind the front line (local z = -R), arched windows
  // all around on two levels, a pilaster between each, floor band and cornice rings,
  // a tambour with oculi, a ribbed dome and a glowing lantern; a portico with two
  // columns and a pediment in front of the door.
  rotunda(p, batch) {
    const { rng } = p, R = p.radius, root = mat(p.x, p.y, p.z, p.ry), emitters = [];
    const cz = -R, world = (lx, ly, lz) => new Vector3(lx, ly, lz).applyMatrix4(root);
    const putM = (M) => (mk, geo, lx, ly, lz, ry = 0, color = 0xffffff, rx = 0, rz = 0) => batch.add(mk, geo, new Matrix4().multiplyMatrices(M, mat(lx, ly, lz, ry, rx, rz)), { color });
    const instM = (M) => (key, geo, mk, lx, ly, lz, ry, sx, sy, sz, color) => batch.instance(key, geo, mk, new Matrix4().multiplyMatrices(M, mat(lx, ly, lz, ry, 0, 0, sx, sy, sz)), color);
    const put = putM(root), inst = instM(root);
    // frame on the wall at angle a (a = 0 faces the street), local +z points outwards
    const onWall = (a, r = R) => new Matrix4().multiplyMatrices(root, mat(Math.sin(a) * r, 0, cz + Math.cos(a) * r, a));
    const ring = (r0, r1, y, h, color, mk = 'stone') => put(mk, lathe([[r0, 0], [r1, 0], [r1, h], [r0, h]], 40), 0, y, cz, 0, color);
    const floorY = (f) => p.plinth + (f === 0 ? 0 : p.groundH + (f - 1) * p.floorH);
    const top = p.height;
    // plinth, drum, bands
    put('stone', cyl(R + 0.35, R + 0.35, p.plinth, 40), 0, 0, cz, 0, PALETTE.stoneWarm);
    put('plaster', lathe([[R, 0], [R * 0.985, (top - p.plinth) * 0.5], [R * 0.97, top - p.plinth]], 40), 0, p.plinth, cz, 0, p.tint);
    for (let f = 1; f < p.floors; f++) ring(R - 0.05, R + 0.12, floorY(f) - 0.1, 0.2, p.trim);
    ring(R * 0.97 - 0.05, R * 0.97 + 0.3, top - 0.25, 0.25, p.trim);
    ring(R * 0.97 - 0.05, R * 0.97 + 0.45, top, 0.14, p.trim);
    // bays around: door at a = 0, windows elsewhere, pilasters between
    const n = Math.max(8, Math.round((2 * Math.PI * R) / 2.5));
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2, M = onWall(a), wp = putM(M), wi = instM(M);
      const ap = a + Math.PI / n, Mp = onWall(ap);
      putM(Mp)('stone', box(0.34, top - p.plinth - 0.25, 0.12), 0, p.plinth, -0.02, 0, p.trim);
      for (let f = 0; f < p.floors; f++) {
        const fy = floorY(f), fh = f === 0 ? p.groundH : p.floorH;
        if (f === 0 && i === 0) { this.door(p, wp, wi, 0, fy, emitters, (lx, ly, lz) => new Vector3(lx, ly, lz).applyMatrix4(M)); continue; }
        this.window(p, wp, wi, 0, fy + (f === 0 ? 0.95 : 0.8), 0.95, fh * 0.6, -0.04, f === 0 ? p.lit * 0.8 : p.lit, 'arched', { top: f === p.floors - 1, f });
      }
    }
    // portico: two columns, entablature, pediment
    const pw = 3.6, pd = 1.9, ph = p.groundH + 0.3;
    const col = this.b.shared('rotunda-column', () => lathe([[0.26, 0], [0.24, 0.25], [0.2, 0.3], [0.19, ph - 0.45], [0.27, ph - 0.25], [0.3, ph]], 14));
    for (const s of [-1, 1]) inst('rotunda-column', col, 'marble', s * pw / 2, p.plinth, pd, 0, 1, 1, 1, new Color(0xf4f0ff));
    put('stone', box(pw + 1.2, 0.18, pd + 0.6), 0, p.plinth - 0.18, pd / 2 + 0.05, 0, PALETTE.stoneWarm);
    put('stone', box(pw + 0.9, 0.45, pd + 0.4), 0, p.plinth + ph, pd / 2, 0, p.trim);
    put('stone', gableRoof(pw + 1.1, pd + 0.6, 1.0), 0, p.plinth + ph + 0.45, pd / 2, 0, p.trim);
    put('roof', gableRoof(pw + 1.3, pd + 0.8, 1.05).translate(0, 0.08, 0), 0, p.plinth + ph + 0.45, pd / 2, 0, p.roofTint);
    const n2 = Math.round(p.plinth / 0.17), rise = p.plinth / Math.max(1, n2);
    for (let k = 0; k < n2; k++) put('stone', box(pw + 1.2, rise * (k + 1), 0.32), 0, 0, pd + 0.45 + (n2 - 1 - k) * 0.32, 0, PALETTE.stoneWarm);
    // tambour with oculi, ribbed dome, lantern
    const tr = R * 0.78, th = 1.6, ty = top + 0.14;
    put('plaster', cyl(tr, tr, th, 32), 0, ty, cz, 0, p.tint);
    const ocu = this.b.shared('oculus', () => sphere(0.26, 10, 8).scale(1, 1, 0.3));
    for (let k = 0; k < 10; k++) { const a = (k / 10) * Math.PI * 2; batch.instance('oculus', ocu, 'glow', new Matrix4().multiplyMatrices(root, mat(Math.sin(a) * tr, ty + th / 2, cz + Math.cos(a) * tr, a)), new Color(1.2, 2.4, 2.6).multiplyScalar(rng.range(0.6, 1))); }
    ring(tr - 0.05, tr + 0.22, ty + th, 0.18, p.trim);
    const dr = tr + 0.1, dome = [];
    for (let k = 0; k <= 12; k++) { const t = k / 12, a = t * Math.PI / 2; dome.push([Math.cos(a) * dr, Math.sin(a) * dr * 1.18 * (1 + 0.08 * t)]); }
    put('roof', lathe(dome, 36), 0, ty + th + 0.18, cz, 0, p.roofTint);
    const rib = this.b.shared('dome-rib', () => taperedTube(dome.map(([x, y]) => new Vector3(0, y, x + 0.03)), 0.07, 0.04, 4));
    for (let k = 0; k < 12; k++) batch.instance('dome-rib', rib, 'metal', new Matrix4().multiplyMatrices(root, mat(0, ty + th + 0.18, cz, (k / 12) * Math.PI * 2)), new Color(PALETTE.bronze));
    const dTop = ty + th + 0.18 + dr * 1.18 * 1.08;
    put('stone', cyl(0.55, 0.45, 0.25, 12), 0, dTop - 0.1, cz, 0, p.trim);
    const lan = this.b.shared('rotunda-lantern', () => cyl(0.32, 0.32, 0.8, 10));
    inst('rotunda-lantern', lan, 'glow', 0, dTop + 0.15, cz, 0, 1, 1, 1, new Color(2.8, 1.6, 2.4));
    put('metal', cone(0.42, 0.7, 10), 0, dTop + 0.95, cz, 0, PALETTE.bronze);
    put('metal', cone(0.05, 1.1, 6), 0, dTop + 1.6, cz, 0, PALETTE.bronze);
    emitters.push({ pos: world(0, dTop + 0.6, cz), color: 0xff8ad8, intensity: 9, range: 16 });
    return {
      params: p, emitters,
      footprint: { x: p.x, z: p.z, w: 2 * R, d: 2 * R, ry: p.ry },
      door: world(0, p.plinth, pd + 1.2),
      collider: { center: world(0, 0, cz), w: 2 * R + 0.7, d: 2 * R + 0.7, ry: p.ry, round: R + 0.35 },
      portico: { center: world(0, 0, pd / 2), w: pw + 1.2, d: pd + 0.6, columns: [-1, 1].map((s) => world(s * pw / 2, 0, pd)) },
      height: dTop + 2.2,
    };
  }
}
