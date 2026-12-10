// Tracks every GPU resource a generator creates (geometries, materials,
// textures) so a generated world can be disposed completely and rebuilt
// without leaks. Shared library materials are owned by MaterialLibrary and
// are only disposed with it.
export class ResourceTracker {
  constructor() { this.items = new Set(); }
  track(r) {
    if (!r) return r;
    if (Array.isArray(r)) { r.forEach((x) => this.track(x)); return r; }
    if (r.dispose) this.items.add(r);
    if (r.isObject3D) {
      r.traverse((o) => {
        if (o.geometry) this.items.add(o.geometry);
        if (o.isInstancedMesh) this.items.add({ dispose: () => o.dispose() });
        if (o.material && !o.material.userData?.shared) [].concat(o.material).forEach((m) => this.trackMaterial(m));
      });
    }
    return r;
  }
  trackMaterial(m) {
    this.items.add(m);
    for (const v of Object.values(m)) if (v && v.isTexture && !v.userData?.shared) this.items.add(v);
    if (m.uniforms) for (const u of Object.values(m.uniforms)) if (u?.value?.isTexture && !u.value.userData?.shared) this.items.add(u.value);
  }
  get size() { return this.items.size; }
  dispose() { for (const r of this.items) r.dispose(); this.items.clear(); }
}
