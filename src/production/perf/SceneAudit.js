// Static audits of a scene graph (no rendering needed):
//  textures  size, estimated GPU memory (RGBA8 + mips, or compressed size),
//            non-power-of-two, oversize for mobile (> 2048), shared vs duplicated
//  geometry  vertices, triangles, attribute bytes per mesh, top offenders,
//            instancing candidates (same geometry drawn by several meshes),
//            materials count, skinned/morph meshes, lights and shadow casters
const isPOT = (n) => (n & (n - 1)) === 0;

export function auditTextures(root) {
  const seen = new Map();
  root.traverse((o) => {
    const mats = o.material ? [].concat(o.material) : [];
    for (const m of mats) {
      for (const v of Object.values(m)) if (v?.isTexture) note(v, m.name || m.type);
      if (m.uniforms) for (const u of Object.values(m.uniforms)) if (u?.value?.isTexture) note(u.value, m.name || m.type);
    }
  });
  function note(t, mat) {
    const img = t.image, w = img?.width ?? img?.data?.width ?? 0, h = img?.height ?? img?.data?.height ?? 0;
    const e = seen.get(t.uuid) || { uuid: t.uuid, name: t.name || '', w, h, users: 0, mats: new Set(), source: t.source?.uuid };
    e.users++; e.mats.add(mat); seen.set(t.uuid, e);
  }
  const list = [...seen.values()].map((e) => {
    const bytes = e.w * e.h * 4 * (1 + 1 / 3);
    return { ...e, mats: [...e.mats], mb: bytes / 1048576, pot: isPOT(e.w) && isPOT(e.h), oversize: Math.max(e.w, e.h) > 2048 };
  });
  // the same image uploaded through two Texture objects is uploaded twice
  const bySource = new Map(); for (const t of list) if (t.source) bySource.set(t.source, (bySource.get(t.source) || 0) + 1);
  return {
    count: list.length, totalMB: list.reduce((a, t) => a + t.mb, 0), nonPOT: list.filter((t) => !t.pot && t.w).length, oversize: list.filter((t) => t.oversize).length,
    duplicatedSources: [...bySource.values()].filter((n) => n > 1).length, list: list.sort((a, b) => b.mb - a.mb),
  };
}

export function auditGeometry(root, { top = 10 } = {}) {
  const meshes = [], geoUse = new Map(), geoKB = new Map(), mats = new Set(); let lights = 0, shadowCasters = 0, skinned = 0, morph = 0;
  root.traverse((o) => {
    if (o.isLight) { lights++; if (o.castShadow) shadowCasters++; }
    if (!o.geometry || !(o.isMesh || o.isPoints || o.isLine)) return;
    const g = o.geometry, pos = g.attributes.position; if (!pos) return;
    const inst = o.isInstancedMesh ? o.count : 1;
    const tris = o.isMesh ? (g.index ? g.index.count : pos.count) / 3 : 0;
    let bytes = 0; for (const a of Object.values(g.attributes)) bytes += a.array.byteLength; if (g.index) bytes += g.index.array.byteLength;
    for (const arr of Object.values(g.morphAttributes || {})) for (const a of arr) bytes += a.array.byteLength;
    [].concat(o.material).forEach((m) => mats.add(m.uuid));
    if (o.isSkinnedMesh) skinned++;
    if (g.morphAttributes?.position?.length) morph++;
    meshes.push({ name: o.name || o.type, verts: pos.count, tris, instances: inst, drawnTris: tris * inst, kb: bytes / 1024 });
    geoUse.set(g.uuid, (geoUse.get(g.uuid) || 0) + (o.isInstancedMesh ? 0 : 1)); geoKB.set(g.uuid, bytes / 1024);
  });
  return {
    meshes: meshes.length, materials: mats.size, lights, shadowCasters, skinned, morph,
    vertices: meshes.reduce((a, m) => a + m.verts, 0), drawnTriangles: meshes.reduce((a, m) => a + m.drawnTris, 0), geometryKB: [...geoKB.values()].reduce((a, b) => a + b, 0),
    instancingCandidates: [...geoUse.values()].filter((n) => n >= 4).length,
    top: [...meshes].sort((a, b) => b.drawnTris - a.drawnTris).slice(0, top),
  };
}

// load timings: wrap async steps; also hooks a three LoadingManager
export class LoadTracker {
  constructor() { this.steps = []; this.t0 = (globalThis.performance ?? Date).now(); }
  async step(name, fn) { const a = performance.now(); try { return await fn(); } finally { this.steps.push({ name, ms: performance.now() - a }); } }
  hook(manager) { const start = new Map(); manager.onStart = (url) => start.set(url, performance.now()); manager.onLoad = () => {}; const prev = manager.itemEnd.bind(manager); manager.itemEnd = (url) => { if (start.has(url)) this.steps.push({ name: url, ms: performance.now() - start.get(url) }); prev(url); }; return manager; }
  report() { return { totalMs: performance.now() - this.t0, steps: [...this.steps].sort((a, b) => b.ms - a.ms) }; }
}

// GPU memory leak check: compare renderer.info.memory before/after a build+dispose cycle
export function leakCheck(renderer, before) {
  const m = renderer.info.memory; return { geometries: m.geometries - before.geometries, textures: m.textures - before.textures, ok: m.geometries <= before.geometries && m.textures <= before.textures };
}
