// Streets: paving, raised sidewalks with kerbs, buildings placed along the
// sides by an art-directed sequence (no two neighbours alike, height rhythm,
// landmark at the end), lamps alternating sides, garlands across, furniture in
// the gaps. The street follows a polyline on the XZ plane.
import { Vector3, Matrix4 } from 'three';
import { box, ribbon, mat } from '../core/geometry.js';
import { PALETTE } from '../core/MaterialLibrary.js';
import { STYLES } from './BuildingGenerator.js';

const ROOF_FOR = { townhouse: ['gable', 'hip'], arcade: ['hip', 'terrace'], tower: ['dome', 'spire'], workshop: ['gable-street', 'gable'], palazzo: ['terrace', 'hip'] };

export class StreetGenerator {
  constructor(builder) { this.b = builder; }

  // sequence of building params obeying the variety rules
  plan(count, rng, { landmarkLast = true, styles = STYLES } = {}) {
    const out = []; let prev = null, prev2 = null;
    const tints = rng.shuffle([0, 1, 2, 3, 4]);
    for (let i = 0; i < count; i++) {
      const pool = styles.filter((s) => s !== prev?.style && (s !== 'tower' || (landmarkLast && i === count - 1) || !landmarkLast));
      let style = landmarkLast && i === count - 1 && styles.includes('tower') ? 'tower' : rng.pick(pool.length ? pool : styles);
      const roofs = ROOF_FOR[style].filter((r) => r !== prev?.roof);
      const p = { style, roof: rng.pick(roofs.length ? roofs : ROOF_FOR[style]), seed: rng.int(1, 1e6), tintIndex: tints[i % tints.length] };
      // height rhythm: never three equal heights in a row
      const base = { townhouse: 3, arcade: 3, tower: 5, workshop: 2, palazzo: 3 }[style];
      p.floors = base + (prev && prev2 && prev.floors === prev2.floors && prev.floors === base ? (rng.chance(0.5) ? 1 : -1) : rng.int(-1, 1) * (style === 'tower' ? 0 : 1));
      p.floors = Math.max(2, Math.min(style === 'tower' ? 6 : 4, p.floors));
      out.push(p); prev2 = prev; prev = p;
    }
    return out;
  }

  generate({ path, width = 6, sidewalk = 1.6, y = 0, left = 3, right = 0, seed = 1, lamps = 10, garlands = true, furniture = true }, batch) {
    const rng = this.b.rng.fork(seed);
    const emitters = [], buildings = [], colliders = [];
    // paving + sidewalks + kerbs
    batch.add('cobble', ribbon(path, width, { y: y + 0.01 }), null, { color: 0xe8e0f0 });
    for (const side of [-1, 1]) {
      const off = offsetPath(path, side * (width / 2 + sidewalk / 2));
      batch.add('stone', ribbon(off, sidewalk, { y: y + 0.15 }), null, { color: PALETTE.stoneWarm });
      const kerb = offsetPath(path, side * (width / 2 + 0.06));
      for (let i = 0; i < kerb.length - 1; i++) {
        const [ax, az] = kerb[i], [bx, bz] = kerb[i + 1], len = Math.hypot(bx - ax, bz - az);
        batch.add('stone', box(0.14, 0.16, len), mat((ax + bx) / 2, y, (az + bz) / 2, Math.atan2(bx - ax, bz - az)), { color: 0xfff4e8 });
      }
    }
    // buildings
    const segs = segments(path);
    const total = segs.reduce((a, s) => a + s.len, 0);
    for (const [side, count] of [[-1, left], [1, right]]) {
      if (!count) continue;
      const plan = this.plan(count, rng);
      const widths = plan.map((p) => this.b.buildings.resolve({ ...p }).width);
      const gaps = plan.map(() => rng.range(0.4, 1.6));
      const used = widths.reduce((a, b) => a + b, 0) + gaps.reduce((a, b) => a + b, 0);
      let s = Math.max(0.5, (total - used) / 2);
      plan.forEach((p, i) => {
        const at = s + widths[i] / 2, f = frameAt(segs, at);
        const setback = width / 2 + sidewalk + rng.range(0.05, 0.4);
        const pos = new Vector3(f.x + f.nx * side * setback, y, f.z + f.nz * side * setback);
        // facade faces the street: local +z must point towards the axis
        const ry = Math.atan2(-f.nx * side, -f.nz * side);
        const tints = [PALETTE.plasterRose, PALETTE.plasterLilac, PALETTE.plasterOchre, PALETTE.plasterCream, PALETTE.plasterTeal];
        const info = this.b.buildings.generate({ ...p, tint: p.style === 'arcade' || p.style === 'palazzo' ? undefined : tints[p.tintIndex], x: pos.x, y: pos.y, z: pos.z, ry }, batch);
        buildings.push(info); emitters.push(...info.emitters); colliders.push(info.collider);
        s += widths[i] + gaps[i];
      });
    }
    // lamps alternating sides, garlands across, furniture in between
    let lampSide = 1; const lampPos = [];
    for (let d = lamps / 2; d < total; d += lamps) {
      const f = frameAt(segs, d), off = width / 2 + 0.45;
      const x = f.x + f.nx * lampSide * off, z = f.z + f.nz * lampSide * off;
      emitters.push(...this.b.props.lampPost(batch, { x, y: y + 0.15, z, ry: Math.atan2(f.nx * lampSide, f.nz * lampSide) + Math.PI / 2 }).emitters);
      lampPos.push(new Vector3(x, y + 0.15, z)); lampSide = -lampSide;
      if (furniture) {
        const g = frameAt(segs, Math.min(total - 1, d + lamps / 2)), o2 = width / 2 + sidewalk - 0.5, sd = -lampSide;
        const bx = g.x + g.nx * sd * (width / 2 + 0.55), bz = g.z + g.nz * sd * (width / 2 + 0.55);
        const face = Math.atan2(-g.nx * sd, -g.nz * sd);
        if (rng.chance(0.55)) this.b.props.bench(batch, { x: bx, y: y + 0.15, z: bz, ry: face });
        else this.b.props.planter(batch, { x: bx, y: y + 0.15, z: bz, ry: face + Math.PI / 2, w: 1.4, d: 0.6 });
        void o2;
      }
    }
    if (garlands) for (let i = 0; i + 1 < lampPos.length; i++) {
      const a = lampPos[i].clone().setY(y + 3.6), b = lampPos[i + 1].clone().setY(y + 3.6);
      this.b.props.garland(batch, { a, b, sag: 0.7 });
    }
    return { emitters, buildings, colliders, length: total };
  }
}

export function segments(path) {
  const out = []; let acc = 0;
  for (let i = 0; i < path.length - 1; i++) {
    const [ax, az] = path[i], [bx, bz] = path[i + 1], len = Math.hypot(bx - ax, bz - az);
    out.push({ ax, az, bx, bz, len, start: acc, tx: (bx - ax) / len, tz: (bz - az) / len }); acc += len;
  }
  return out;
}
// position and left-normal at distance d along the path
export function frameAt(segs, d) {
  const s = segs.find((g) => d <= g.start + g.len) || segs[segs.length - 1], t = Math.max(0, d - s.start);
  return { x: s.ax + s.tx * t, z: s.az + s.tz * t, tx: s.tx, tz: s.tz, nx: -s.tz, nz: s.tx };
}
export function offsetPath(path, off) {
  return path.map(([x, z], i) => {
    const [ax, az] = path[Math.max(0, i - 1)], [bx, bz] = path[Math.min(path.length - 1, i + 1)];
    const l = Math.hypot(bx - ax, bz - az) || 1, nx = -(bz - az) / l, nz = (bx - ax) / l;
    return [x + nx * off, z + nz * off];
  });
}
