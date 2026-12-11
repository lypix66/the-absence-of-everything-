// Navigation for characters: a grid built from the CollisionWorld (cells are
// walkable if a body fits and the ground step to neighbours is small), A*
// search with diagonal moves, string-pulled paths (line of sight on the grid),
// and NavAgent steering (arrival, separation between agents, ground snap).
export class NavGrid {
  constructor(collision, { bounds, cell = 0.5, radius = 0.35, maxStep = 0.5, probeY = 50, minY = -40 }) {
    this.col = collision; this.cell = cell; this.b = bounds; this.radius = radius; this.maxStep = maxStep;
    this.w = Math.ceil((bounds.x1 - bounds.x0) / cell); this.h = Math.ceil((bounds.z1 - bounds.z0) / cell);
    this.walk = new Uint8Array(this.w * this.h); this.y = new Float32Array(this.w * this.h);
    this.probeY = probeY; this.minY = minY; this.dynamic = new Set();
    this.rebuild();
  }
  rebuild() {
    for (let j = 0; j < this.h; j++) for (let i = 0; i < this.w; i++) {
      const [x, z] = this.center(i, j), k = i + j * this.w;
      const y = this.col.groundHeight(x, z, this.probeY);
      this.y[k] = y;
      this.walk[k] = Number.isFinite(y) && y > this.minY && !this.col.blocked(x, z, y, this.radius) ? 1 : 0;
    }
  }
  center(i, j) { return [this.b.x0 + (i + 0.5) * this.cell, this.b.z0 + (j + 0.5) * this.cell]; }
  cellOf(x, z) { return [Math.floor((x - this.b.x0) / this.cell), Math.floor((z - this.b.z0) / this.cell)]; }
  inside(i, j) { return i >= 0 && j >= 0 && i < this.w && j < this.h; }
  ok(i, j) { return this.inside(i, j) && this.walk[i + j * this.w] === 1 && !this.dynamic.has(i + j * this.w); }
  // temporary obstacle (door closed, NPC standing): blocks cells within r
  block(x, z, r, on = true) {
    const [i0, j0] = this.cellOf(x - r, z - r), [i1, j1] = this.cellOf(x + r, z + r);
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) if (this.inside(i, j)) { const k = i + j * this.w; if (on) this.dynamic.add(k); else this.dynamic.delete(k); }
  }
  step(a, b) { return Math.abs(this.y[a] - this.y[b]) <= this.maxStep; }
  nearestWalkable(i, j, maxR = 8) {
    if (this.ok(i, j)) return [i, j];
    for (let r = 1; r <= maxR; r++) for (let dj = -r; dj <= r; dj++) for (let di = -r; di <= r; di++) {
      if (Math.max(Math.abs(di), Math.abs(dj)) !== r) continue;
      if (this.ok(i + di, j + dj)) return [i + di, j + dj];
    }
    return null;
  }
  // A* from world point to world point; returns [{x, y, z}] or null
  // partial: if the goal cannot be reached, go to the reachable cell closest to it
  find(ax, az, bx, bz, { smooth = true, maxNodes = 40000, partial = false } = {}) {
    const s = this.nearestWalkable(...this.cellOf(ax, az)), g = this.nearestWalkable(...this.cellOf(bx, bz));
    if (!s || !g) return null;
    const W = this.w, start = s[0] + s[1] * W, goal = g[0] + g[1] * W;
    const gs = new Float32Array(this.w * this.h).fill(Infinity), from = new Int32Array(this.w * this.h).fill(-1), closed = new Uint8Array(this.w * this.h);
    const heap = new Heap(); gs[start] = 0; heap.push(start, 0);
    const hfun = (k) => { const dx = Math.abs((k % W) - g[0]), dz = Math.abs(((k / W) | 0) - g[1]); return (dx + dz) + (Math.SQRT2 - 2) * Math.min(dx, dz); };
    let n = 0, bestK = start, bestH = hfun(start);
    while (heap.size) {
      const k = heap.pop();
      if (k === goal) break;
      if (closed[k]) continue; closed[k] = 1;
      const hk = hfun(k); if (hk < bestH) { bestH = hk; bestK = k; }
      if (++n > maxNodes) return null;
      const i = k % W, j = (k / W) | 0;
      for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
        if (!di && !dj) continue;
        const ni = i + di, nj = j + dj; if (!this.ok(ni, nj)) continue;
        if (di && dj && (!this.ok(i + di, j) || !this.ok(i, j + dj))) continue; // no corner cutting
        const nk = ni + nj * W; if (closed[nk] || !this.step(k, nk)) continue;
        const c = gs[k] + (di && dj ? Math.SQRT2 : 1);
        if (c < gs[nk]) { gs[nk] = c; from[nk] = k; heap.push(nk, c + hfun(nk)); }
      }
    }
    let end = goal;
    if (from[goal] < 0 && goal !== start) { if (!partial || bestK === start) return null; end = bestK; }
    let cells = []; for (let k = end; k >= 0; k = k === start ? -1 : from[k]) cells.push(k);
    cells.reverse();
    if (smooth) cells = this.pull(cells);
    const pts = cells.map((k) => { const [x, z] = this.center(k % W, (k / W) | 0); return { x, y: this.y[k], z }; });
    if (end === goal) pts[pts.length - 1] = { x: bx, y: this.col.groundHeight(bx, bz, this.probeY), z: bz };
    if (end !== goal || !this.ok(...this.cellOf(bx, bz))) { const k = cells[cells.length - 1]; const [x, z] = this.center(k % W, (k / W) | 0); pts[pts.length - 1] = { x, y: this.y[k], z }; }
    return pts;
  }
  // string pulling: keep a cell only if the next one is not visible from the last kept
  pull(cells) {
    if (cells.length < 3) return cells;
    const out = [cells[0]]; let a = cells[0];
    for (let i = 2; i < cells.length; i++) if (!this.los(a, cells[i])) { a = cells[i - 1]; out.push(a); }
    out.push(cells[cells.length - 1]);
    return out;
  }
  los(a, b) {
    const W = this.w; let x0 = a % W, y0 = (a / W) | 0; const x1 = b % W, y1 = (b / W) | 0;
    const dx = Math.abs(x1 - x0), dy = Math.abs(y1 - y0), sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1;
    let err = dx - dy, prev = a;
    for (;;) {
      const k = x0 + y0 * W;
      if (!this.ok(x0, y0) || !this.step(prev, k)) return false;
      // keep the body's clearance on diagonals
      if (x0 === x1 && y0 === y1) return true;
      prev = k;
      const e2 = 2 * err;
      if (e2 > -dy && e2 < dx) { if (!this.ok(x0 + sx, y0) || !this.ok(x0, y0 + sy)) return false; }
      if (e2 > -dy) { err -= dy; x0 += sx; }
      if (e2 < dx) { err += dx; y0 += sy; }
    }
  }
  stats() { let n = 0; for (const v of this.walk) n += v; return { cells: this.walk.length, walkable: n, w: this.w, h: this.h, cell: this.cell }; }
}

class Heap {
  constructor() { this.k = []; this.p = []; }
  get size() { return this.k.length; }
  push(k, p) {
    const K = this.k, P = this.p; let i = K.length; K.push(k); P.push(p);
    while (i > 0) { const q = (i - 1) >> 1; if (P[q] <= p) break; K[i] = K[q]; P[i] = P[q]; i = q; }
    K[i] = k; P[i] = p;
  }
  pop() {
    const K = this.k, P = this.p, top = K[0], k = K.pop(), p = P.pop();
    if (K.length) {
      let i = 0; const n = K.length;
      for (;;) { let c = 2 * i + 1; if (c >= n) break; if (c + 1 < n && P[c + 1] < P[c]) c++; if (P[c] >= p) break; K[i] = K[c]; P[i] = P[c]; i = c; }
      K[i] = k; P[i] = p;
    }
    return top;
  }
}

// Moves a position along a path. agent.pos is {x,y,z} (a Vector3 works).
export class NavAgent {
  constructor(grid, pos, { speed = 1.3, radius = 0.35, turnRate = 6 } = {}) {
    this.grid = grid; this.pos = pos; this.speed = speed; this.radius = radius; this.turnRate = turnRate;
    this.path = null; this.i = 0; this.vel = { x: 0, z: 0 }; this.yaw = 0; this.arrived = true; this.stuckT = 0; this.neighbours = [];
  }
  goTo(x, z, { speed } = {}) {
    if (speed) this.speed = speed;
    this.path = this.grid.find(this.pos.x, this.pos.z, x, z, { partial: true });
    this.i = this.path && this.path.length > 1 ? 1 : 0; this.arrived = !this.path || this.path.length < 2; this.goal = { x, z };
    return !!this.path;
  }
  stop() { this.path = null; this.arrived = true; }
  get currentSpeed() { return Math.hypot(this.vel.x, this.vel.z); }
  update(dt) {
    let wx = 0, wz = 0;
    if (!this.arrived && this.path) {
      const p = this.path[this.i], dx = p.x - this.pos.x, dz = p.z - this.pos.z, d = Math.hypot(dx, dz);
      const last = this.i === this.path.length - 1;
      if (d < (last ? 0.15 : 0.45)) { if (last) { this.arrived = true; } else this.i++; }
      else { const slow = last ? Math.min(1, d / 1.2) : 1; wx = dx / d * this.speed * slow; wz = dz / d * this.speed * slow; }
    }
    // separation from neighbours (other agents, the player)
    for (const n of this.neighbours) {
      const dx = this.pos.x - n.pos.x, dz = this.pos.z - n.pos.z, d = Math.hypot(dx, dz), m = this.radius + (n.radius ?? 0.35) + 0.2;
      if (d > 1e-4 && d < m) { const push = (m - d) / m * 2.2; wx += dx / d * push; wz += dz / d * push; }
    }
    const k = 1 - Math.exp(-dt * 6);
    this.vel.x += (wx - this.vel.x) * k; this.vel.z += (wz - this.vel.z) * k;
    let nx = this.pos.x + this.vel.x * dt, nz = this.pos.z + this.vel.z * dt;
    const c = this.grid.col.collide(nx, nz, this.pos.y, this.radius); nx = c.x; nz = c.z;
    const moved = Math.hypot(nx - this.pos.x, nz - this.pos.z);
    this.stuckT = !this.arrived && moved < this.speed * dt * 0.1 ? this.stuckT + dt : 0;
    if (this.stuckT > 1.5 && this.goal) { this.goTo(this.goal.x, this.goal.z); this.stuckT = 0; } // repath
    this.pos.x = nx; this.pos.z = nz;
    this.pos.y = this.grid.col.groundHeight(nx, nz, this.pos.y + 0.5);
    if (this.currentSpeed > 0.05) {
      const ty = Math.atan2(this.vel.x, this.vel.z);
      let d = ty - this.yaw; d = Math.atan2(Math.sin(d), Math.cos(d));
      this.yaw += d * (1 - Math.exp(-dt * this.turnRate));
    }
  }
}
