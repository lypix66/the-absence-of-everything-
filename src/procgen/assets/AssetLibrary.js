// Runtime side of the asset pipeline: loads validated GLB files (embedded in
// the bundle, so the APK works offline) with GLTFLoader + meshopt decoding,
// keeps one template per asset and hands out cheap copies (shared geometry
// and materials) or InstancedMeshes for repeated props. Everything it creates
// is tracked and disposed with the library.
import { Group, InstancedMesh, Matrix4, Box3, Vector3 } from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';

export class AssetLibrary {
  constructor(tracker, catalog = null) {
    this.tracker = tracker; this.catalog = catalog; this.templates = new Map();
    this.loader = new GLTFLoader(); this.loader.setMeshoptDecoder(MeshoptDecoder);
  }
  entry(id) { return this.catalog?.assets?.find((a) => a.id === id) || null; }

  // data: Uint8Array | ArrayBuffer (esbuild 'binary' loader) or a URL string
  async load(id, data) {
    if (this.templates.has(id)) return this.templates.get(id);
    const e = this.entry(id);
    if (this.catalog && !e) throw new Error(`AssetLibrary: « ${id} » absent du catalogue (licence non vérifiée) : refusé`);
    const gltf = typeof data === 'string'
      ? await this.loader.loadAsync(data)
      : await this.loader.parseAsync(data instanceof ArrayBuffer ? data : data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength), '');
    const scene = gltf.scene; scene.name = id;
    scene.traverse((o) => { if (o.isMesh) { o.matrixAutoUpdate = true; } });
    this.tracker.track(scene);
    const size = new Box3().setFromObject(scene).getSize(new Vector3());
    const t = { scene, size, meshes: [] };
    scene.updateMatrixWorld(true);
    scene.traverse((o) => { if (o.isMesh) t.meshes.push({ geometry: o.geometry, material: o.material, matrix: o.matrixWorld.clone() }); });
    this.templates.set(id, t);
    return t;
  }

  // a copy sharing GPU resources (cheap); scale: metres wanted for the largest dimension (optional)
  instance(id, { position, ry = 0, scale = 1 } = {}) {
    const t = this.templates.get(id); if (!t) throw new Error(`AssetLibrary: « ${id} » non chargé`);
    const g = new Group(); const c = t.scene.clone(true); g.add(c);
    if (position) g.position.copy(position); g.rotation.y = ry; g.scale.setScalar(scale);
    return g;
  }
  // many copies in one draw call per sub-mesh
  instanced(id, matrices) {
    const t = this.templates.get(id); if (!t) throw new Error(`AssetLibrary: « ${id} » non chargé`);
    const g = new Group(); g.name = id + '-instanced'; const m = new Matrix4();
    for (const part of t.meshes) {
      const im = new InstancedMesh(part.geometry, part.material, matrices.length);
      matrices.forEach((M, i) => im.setMatrixAt(i, m.multiplyMatrices(M, part.matrix)));
      im.instanceMatrix.needsUpdate = true; im.computeBoundingSphere(); g.add(im);
      this.tracker.track({ dispose: () => im.dispose() });
    }
    return g;
  }
}
