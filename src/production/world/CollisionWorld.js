// Static collision for assembled maps. Implements the exact interface the
// game's Player expects from a world (src/core/Player.js):
//   groundHeight(x, z, y) -> floor height under the feet (walkable surfaces at
//                            or below y + step, the highest wins)
//   collide(x, z, y, r)   -> {x, z} pushed out of solid boxes and cylinders
// so the existing first-person controller walks in a generated map unchanged.
// Shapes: boxes (oriented by ry), cylinders, and height functions (terrain).
// raycast() serves line-of-sight (gaze occlusion, NPC perception).
const STEP = 0.45;

export class CollisionWorld {
  constructor({ floor = -Infinity, killY = -60 } = {}) {
    this.boxes = []; this.cylinders = []; this.heights = []; this.floor = floor; this.killY = killY;
  }
  // solid box: center, half sizes, rotation around Y. walkable top unless walkable=false
  addBox({ x, y, z, hx, hy, hz, ry = 0, walkable = true, solid = true, tag = null }) {
    const b = { x, y, z, hx, hy, hz, ry, c: Math.cos(ry), s: Math.sin(ry), walkable, solid, tag };
    this.boxes.push(b); return b;
  }
  addCylinder({ x, z, y0 = -Infinity, y1 = Infinity, r, tag = null }) { const c = { x, z, y0, y1, r, tag }; this.cylinders.push(c); return c; }
  // fn(x, z) -> height or null (outside); bounds optional {x0,z0,x1,z1}
  addHeightfield(fn, bounds = null, tag = null) { const h = { fn, bounds, tag }; this.heights.push(h); return h; }
  remove(shape) { for (const a of [this.boxes, this.cylinders, this.heights]) { const i = a.indexOf(shape); if (i >= 0) a.splice(i, 1); } }

  local(b, x, z) { const dx = x - b.x, dz = z - b.z; return [dx * b.c - dz * b.s, dx * b.s + dz * b.c]; }

  groundHeight(x, z, y = Infinity) {
    let best = this.floor;
    const lim = y + STEP;
    for (const h of this.heights) {
      const bd = h.bounds;
      if (bd && (x < bd.x0 || x > bd.x1 || z < bd.z0 || z > bd.z1)) continue;
      const v = h.fn(x, z);
      if (v != null && v <= lim && v > best) best = v;
    }
    for (const b of this.boxes) {
      if (!b.walkable) continue;
      const [lx, lz] = this.local(b, x, z);
      if (Math.abs(lx) > b.hx || Math.abs(lz) > b.hz) continue;
      const top = b.y + b.hy;
      if (top <= lim && top > best) best = top;
    }
    return best;
  }

  // slide out of solids whose vertical span overlaps the body [y + STEP, y + 1.8]
  collide(x, z, y, r) {
    const lo = y + STEP, hi = y + 1.8;
    for (let it = 0; it < 3; it++) {
      for (const b of this.boxes) {
        if (!b.solid || b.y + b.hy <= lo || b.y - b.hy >= hi) continue;
        const [lx, lz] = this.local(b, x, z);
        const px = Math.max(-b.hx, Math.min(b.hx, lx)), pz = Math.max(-b.hz, Math.min(b.hz, lz));
        let dx = lx - px, dz = lz - pz; const d = Math.hypot(dx, dz);
        if (d >= r) continue;
        let nx, nz;
        if (d > 1e-6) { nx = px + (dx / d) * r; nz = pz + (dz / d) * r; }
        else { // centre inside: exit through the nearest face
          const ex = b.hx - Math.abs(lx), ez = b.hz - Math.abs(lz);
          if (ex < ez) { nx = Math.sign(lx || 1) * (b.hx + r); nz = lz; } else { nx = lx; nz = Math.sign(lz || 1) * (b.hz + r); }
        }
        // back to world
        x = b.x + nx * b.c + nz * b.s; z = b.z - nx * b.s + nz * b.c;
      }
      for (const c of this.cylinders) {
        if (c.y1 <= lo || c.y0 >= hi) continue;
        const dx = x - c.x, dz = z - c.z, d = Math.hypot(dx, dz), m = c.r + r;
        if (d >= m) continue;
        if (d < 1e-6) { x = c.x + m; continue; }
        x = c.x + (dx / d) * m; z = c.z + (dz / d) * m;
      }
    }
    return { x, z };
  }

  // is the point inside a solid at height y (navigation rasterisation)
  blocked(x, z, y, r = 0.3) { const p = this.collide(x, z, y, r); return Math.abs(p.x - x) > 1e-4 || Math.abs(p.z - z) > 1e-4; }

  // segment test against boxes and cylinders (sampled, adequate for LOS at game scale)
  raycast(a, b, step = 0.25) {
    const dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z, len = Math.hypot(dx, dy, dz), n = Math.max(1, Math.ceil(len / step));
    for (let i = 1; i < n; i++) {
      const t = i / n, x = a.x + dx * t, y = a.y + dy * t, z = a.z + dz * t;
      for (const bx of this.boxes) {
        if (!bx.solid || y < bx.y - bx.hy || y > bx.y + bx.hy) continue;
        const [lx, lz] = this.local(bx, x, z);
        if (Math.abs(lx) <= bx.hx && Math.abs(lz) <= bx.hz) return { hit: true, t, x, y, z, tag: bx.tag };
      }
      for (const c of this.cylinders) if (y >= c.y0 && y <= c.y1 && Math.hypot(x - c.x, z - c.z) <= c.r) return { hit: true, t, x, y, z, tag: c.tag };
    }
    return { hit: false };
  }
  fellOut(y) { return y < this.killY; }
}
