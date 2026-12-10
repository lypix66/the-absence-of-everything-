// Seeded randomness with artistic helpers. Every generator takes a seed, so a
// layout is reproducible (same seed → same city) and variations are explicit.
export class Rng {
  constructor(seed = 1) { this.s = (seed >>> 0) || 1; }
  next() { // mulberry32
    let t = (this.s = (this.s + 0x6d2b79f5) >>> 0);
    t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  range(a, b) { return a + (b - a) * this.next(); }
  int(a, b) { return Math.floor(this.range(a, b + 1)); }
  chance(p) { return this.next() < p; }
  sign() { return this.next() < 0.5 ? -1 : 1; }
  pick(arr) { return arr[Math.floor(this.next() * arr.length)]; }
  // weighted pick: { key: weight }
  weighted(obj) {
    const entries = Object.entries(obj); let total = 0; for (const [, w] of entries) total += w;
    let r = this.next() * total;
    for (const [k, w] of entries) { if ((r -= w) <= 0) return k; }
    return entries[entries.length - 1][0];
  }
  // bell-shaped value around m (sum of 3 uniforms), for natural variation
  around(m, spread) { return m + ((this.next() + this.next() + this.next()) / 1.5 - 1) * spread; }
  fork(salt) { return new Rng((this.s ^ Math.imul(salt + 1, 0x9e3779b1)) >>> 0); }
  shuffle(a) { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(this.next() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }
}

// Poisson-disk sampling (Bridson) in a rectangle, with a density/accept function:
// accept(x, z) returns 0..1 (probability to keep), radius(x, z) the local spacing.
export function poissonDisk(rng, { x0, z0, x1, z1, radius = 2, accept = () => 1, k = 18, max = 5000 }) {
  const rad = typeof radius === 'function' ? radius : () => radius;
  const rmin = typeof radius === 'function' ? Math.min(rad(x0, z0), rad(x1, z1), rad((x0 + x1) / 2, (z0 + z1) / 2)) * 0.6 : radius;
  const cell = rmin / Math.SQRT2;
  const gw = Math.ceil((x1 - x0) / cell), gh = Math.ceil((z1 - z0) / cell);
  const grid = new Map(); const pts = []; const active = [];
  const key = (x, z) => Math.floor((x - x0) / cell) + Math.floor((z - z0) / cell) * gw;
  const fits = (x, z, r) => {
    const cx = Math.floor((x - x0) / cell), cz = Math.floor((z - z0) / cell), n = Math.ceil(r / cell) + 1;
    for (let j = cz - n; j <= cz + n; j++) for (let i = cx - n; i <= cx + n; i++) {
      if (i < 0 || j < 0 || i >= gw || j >= gh) continue;
      const list = grid.get(i + j * gw); if (!list) continue;
      for (const p of list) if ((p.x - x) ** 2 + (p.z - z) ** 2 < Math.max(r, p.r) ** 2) return false;
    }
    return true;
  };
  const add = (x, z) => { const p = { x, z, r: rad(x, z) }; pts.push(p); active.push(p); const kk = key(x, z); (grid.get(kk) || grid.set(kk, []).get(kk)).push(p); };
  add(rng.range(x0, x1), rng.range(z0, z1));
  while (active.length && pts.length < max) {
    const idx = Math.floor(rng.next() * active.length), p = active[idx]; let found = false;
    for (let t = 0; t < k; t++) {
      const a = rng.next() * Math.PI * 2, d = p.r * (1 + rng.next());
      const x = p.x + Math.cos(a) * d, z = p.z + Math.sin(a) * d;
      if (x < x0 || x > x1 || z < z0 || z > z1) continue;
      const r = rad(x, z);
      if (fits(x, z, r)) { add(x, z); found = true; break; }
    }
    if (!found) active.splice(idx, 1);
  }
  return pts.filter((p) => rng.next() < accept(p.x, p.z));
}

// 2D value noise + fbm (deterministic, no allocation)
function hash(x, z, s) { let h = Math.imul(x | 0, 374761393) + Math.imul(z | 0, 668265263) + Math.imul(s | 0, 1442695041); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; }
export function valueNoise(x, z, seed = 0) {
  const xi = Math.floor(x), zi = Math.floor(z), xf = x - xi, zf = z - zi;
  const u = xf * xf * (3 - 2 * xf), v = zf * zf * (3 - 2 * zf);
  const a = hash(xi, zi, seed), b = hash(xi + 1, zi, seed), c = hash(xi, zi + 1, seed), d = hash(xi + 1, zi + 1, seed);
  return (a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v) * 2 - 1;
}
export function fbm(x, z, { octaves = 4, seed = 0, lac = 2, gain = 0.5 } = {}) {
  let s = 0, amp = 1, f = 1, norm = 0;
  for (let o = 0; o < octaves; o++) { s += valueNoise(x * f, z * f, seed + o * 17) * amp; norm += amp; amp *= gain; f *= lac; }
  return s / norm;
}
export function noise3(x, y, z, seed = 0) { return (valueNoise(x + z * 0.71, y, seed) + valueNoise(y + x * 0.37, z, seed + 5)) * 0.5; }
