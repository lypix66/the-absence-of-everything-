// Frame-level performance monitor: frame times (avg, p95, 1 % low FPS),
// renderer.info (draw calls, triangles, points, programs, geometries,
// textures), JS heap when the browser exposes it, and a budget verdict for a
// device profile. Works with any WebGLRenderer, including the game's Engine
// (pass engine.renderer). Counts are read once per frame after rendering.
export const PROFILES = {
  // mid-range Android phone (WebView, ~Adreno 610 / Mali-G57 class): the APK target
  'mobile-low': { fps: 30, calls: 180, tris: 450000, textures: 48, textureMB: 96, heapMB: 220, programs: 40 },
  'mobile-mid': { fps: 30, calls: 260, tris: 800000, textures: 64, textureMB: 160, heapMB: 300, programs: 50 },
  desktop: { fps: 60, calls: 600, tris: 2500000, textures: 128, textureMB: 512, heapMB: 800, programs: 80 },
};

export class PerfMonitor {
  constructor(renderer, { window: win = 240 } = {}) {
    this.r = renderer; this.win = win; this.frames = []; this.samples = []; this.last = null; this.peak = {};
    // a frame is several render() calls (scene + post passes): count them all, reset after reading
    renderer.info.autoReset = false;
  }
  // call once per frame after rendering, with the frame's dt in seconds
  frame(dt) {
    this.frames.push(dt * 1000); if (this.frames.length > this.win) this.frames.shift();
    const i = this.r.info;
    const s = { calls: i.render.calls, tris: i.render.triangles, points: i.render.points, lines: i.render.lines, geometries: i.memory.geometries, textures: i.memory.textures, programs: i.programs?.length ?? 0 };
    const mem = globalThis.performance?.memory;
    if (mem) s.heapMB = mem.usedJSHeapSize / 1048576;
    this.r.info.reset();
    this.last = s; this.samples.push(s); if (this.samples.length > this.win) this.samples.shift();
    for (const [k, v] of Object.entries(s)) this.peak[k] = Math.max(this.peak[k] ?? 0, v);
    return s;
  }
  stats() {
    const f = [...this.frames].sort((a, b) => a - b), n = f.length;
    if (!n) return null;
    const avg = f.reduce((a, b) => a + b, 0) / n, p95 = f[Math.min(n - 1, Math.floor(n * 0.95))], worst1 = f.slice(Math.floor(n * 0.99)).reduce((a, b) => a + b, 0) / Math.max(1, n - Math.floor(n * 0.99));
    return { frames: n, avgMs: avg, p95Ms: p95, fps: 1000 / avg, low1Fps: 1000 / worst1, ...this.last, peak: { ...this.peak } };
  }
  // budget verdict for a profile; fps is only meaningful on real hardware (flagged)
  evaluate(profile = 'mobile-mid', { textureMB = null, measuredOnGPU = true } = {}) {
    const P = PROFILES[profile], s = this.stats(); if (!s) return null;
    const checks = [
      ['calls', s.peak.calls, P.calls], ['tris', s.peak.tris, P.tris], ['textures', s.peak.textures, P.textures], ['programs', s.peak.programs, P.programs],
    ];
    if (textureMB != null) checks.push(['textureMB', textureMB, P.textureMB]);
    if (s.peak.heapMB != null) checks.push(['heapMB', s.peak.heapMB, P.heapMB]);
    if (measuredOnGPU) checks.push(['fps', s.fps, P.fps, 'min']);
    const results = checks.map(([k, v, lim, dir]) => ({ metric: k, value: v, limit: lim, ok: dir === 'min' ? v >= lim : v <= lim }));
    return { profile, ok: results.every((r) => r.ok), results, fpsReliable: measuredOnGPU };
  }
  overlay(el) { // optional text HUD
    const s = this.stats(); if (!s || !el) return;
    el.textContent = `${s.fps.toFixed(0)} fps (p95 ${s.p95Ms.toFixed(1)} ms) · ${s.calls} appels · ${(s.tris / 1000).toFixed(0)}k tri · ${s.textures} tex · ${s.programs} shaders${s.heapMB ? ` · ${s.heapMB.toFixed(0)} Mo` : ''}`;
  }
}
