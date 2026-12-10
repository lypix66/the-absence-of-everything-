// Walkable surfaces and obstacles of the city.
// Surfaces: discs, oriented rectangles and ramps, each with a height and a tag
// (stone, wood, marble, water, grass) used for footsteps and zones.
// The player steps up at most STEP metres; a ledge higher than DROP below the
// destination blocks movement (no accidental falls off the floating city).
const STEP = 0.7, DROP = 1.1;

export class Ground {
  constructor() { this.prims = []; this.boxes = []; this.circles = []; }

  disc(x, z, r, h, tag = 'stone', opt = {}) { this.prims.push({ t: 0, x, z, r, h, tag, ...opt }); return this; }
  rect(x, z, w, d, ry, h, tag = 'stone', opt = {}) { this.prims.push({ t: 1, x, z, hw: w / 2, hd: d / 2, c: Math.cos(ry), s: Math.sin(ry), h, tag, ...opt }); return this; }
  // ramp from (x0, z0, h0) to (x1, z1, h1), width w
  ramp(x0, z0, x1, z1, w, h0, h1, tag = 'stone', opt = {}) {
    const dx = x1 - x0, dz = z1 - z0, L = Math.hypot(dx, dz);
    this.prims.push({ t: 2, x0, z0, ux: dx / L, uz: dz / L, L, hw: w / 2, h0, h1, tag, ...opt });
    return this;
  }

  // height of the surface under (x, z) reachable from height y
  sample(x, z, y = 1e9) {
    let best = -1e9, tag = null;
    for (const p of this.prims) {
      if (p.enabled && !p.enabled()) continue;
      let h = null;
      if (p.t === 0) { const dx = x - p.x, dz = z - p.z; if (dx * dx + dz * dz <= p.r * p.r) h = p.h; }
      else if (p.t === 1) {
        const dx = x - p.x, dz = z - p.z;
        const lx = dx * p.c - dz * p.s, lz = dx * p.s + dz * p.c;
        if (Math.abs(lx) <= p.hw && Math.abs(lz) <= p.hd) h = p.h;
      } else {
        const dx = x - p.x0, dz = z - p.z0;
        const along = dx * p.ux + dz * p.uz, across = -dx * p.uz + dz * p.ux;
        if (along >= 0 && along <= p.L && Math.abs(across) <= p.hw) h = p.h0 + (p.h1 - p.h0) * (along / p.L);
      }
      if (h !== null && h <= y + STEP && h > best) { best = h; tag = p.tag; }
    }
    return { h: best, tag };
  }
  height(x, z, y) { const s = this.sample(x, z, y); return s.h; }

  solid(b) { this.boxes.push(b); }
  post(c) { this.circles.push(c); }

  collide(px, pz, nx, nz, y, r) {
    let x = nx, z = nz;
    for (const c of this.circles) {
      if (c.enabled && !c.enabled()) continue;
      if (y > (c.y1 ?? 1e9) || y + 1.7 < (c.y0 ?? -1e9)) continue;
      const dx = x - c.x, dz = z - c.z, d = Math.hypot(dx, dz), m = c.r + r;
      if (d < m && d > 1e-5) { x = c.x + dx / d * m; z = c.z + dz / d * m; }
    }
    for (const b of this.boxes) {
      if (b.enabled && !b.enabled()) continue;
      if (y > b.y1 - 0.4 || y + 1.7 < b.y0) continue;
      const dx = x - b.x, dz = z - b.z;
      let lx = dx * b.c - dz * b.s, lz = dx * b.s + dz * b.c;
      const ex = b.hw + r, ez = b.hd + r;
      if (Math.abs(lx) < ex && Math.abs(lz) < ez) {
        const px2 = ex - Math.abs(lx), pz2 = ez - Math.abs(lz);
        if (px2 < pz2) lx = Math.sign(lx || 1) * ex; else lz = Math.sign(lz || 1) * ez;
        x = b.x + lx * b.c + lz * b.s; z = b.z - lx * b.s + lz * b.c;
      }
    }
    // ledge guard: never walk off an edge (try sliding along each axis first)
    const ok = (tx, tz) => { const h = this.height(tx, tz, y); return h > -1e8 && y - h <= DROP; };
    if (!ok(x, z)) {
      if (ok(x, pz)) z = pz;
      else if (ok(px, z)) x = px;
      else { x = px; z = pz; }
    }
    return { x, z };
  }
}
