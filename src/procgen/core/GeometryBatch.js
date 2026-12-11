// Collects generated pieces and turns them into very few draw calls:
//  - add(): static pieces, merged into ONE mesh per material (world-space
//    projected UVs in metres, per-piece colour in a vertex attribute);
//  - instance(): repeated pieces (leaves, flowers, lamps, glowing windows)
//    rendered with one InstancedMesh per (geometry, material) pair.
import { Mesh, InstancedMesh, BufferAttribute, Float32BufferAttribute, Color, Matrix4, Vector3, Group, Box3 } from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

const _c = new Color(), _n = new Vector3(), _v = new Vector3();
const KEEP = new Set(['position', 'normal', 'uv', 'color']);

export class GeometryBatch {
  constructor(lib, tracker) { this.lib = lib; this.tracker = tracker; this.pieces = new Map(); this.inst = new Map(); this.stats = { pieces: 0, instances: 0 }; }

  // geometry is consumed (transformed in place, then disposed after merge)
  add(matKey, geometry, matrix = null, { color = 0xffffff, uv = 'project', uvScale } = {}) {
    let g = geometry.index ? geometry : geometry; // keep as is; normalised below
    if (matrix) g.applyMatrix4(matrix);
    if (!g.attributes.normal) g.computeVertexNormals();
    for (const k of Object.keys(g.attributes)) if (!KEEP.has(k)) g.deleteAttribute(k);
    if (uv === 'project' || !g.attributes.uv) projectUV(g, uvScale ?? this.lib.uvScale(matKey));
    const n = g.attributes.position.count, col = new Float32Array(n * 3); _c.set(color);
    // optional per-vertex colour already present (e.g. terrain): multiply
    const pre = g.attributes.color;
    for (let i = 0; i < n; i++) {
      col[i * 3] = _c.r * (pre ? pre.getX(i) : 1); col[i * 3 + 1] = _c.g * (pre ? pre.getY(i) : 1); col[i * 3 + 2] = _c.b * (pre ? pre.getZ(i) : 1);
    }
    g.setAttribute('color', new Float32BufferAttribute(col, 3));
    if (!g.index) { const idx = new (n > 65535 ? Uint32Array : Uint16Array)(n); for (let i = 0; i < n; i++) idx[i] = i; g.setIndex(new BufferAttribute(idx, 1)); }
    if (!this.pieces.has(matKey)) this.pieces.set(matKey, []);
    this.pieces.get(matKey).push(g); this.stats.pieces++;
    return this;
  }

  // shared geometry (built once per variant) placed many times
  instance(key, geometry, matKey, matrix, color = 0xffffff) {
    let e = this.inst.get(key);
    if (!e) {
      // vertex-coloured materials need a colour attribute: white = neutral, the instance colour tints
      if (!geometry.attributes.color) geometry.setAttribute('color', new Float32BufferAttribute(new Float32Array(geometry.attributes.position.count * 3).fill(1), 3));
      e = { geometry, matKey, mats: [], cols: [] }; this.inst.set(key, e);
    }
    e.mats.push(matrix.clone()); e.cols.push(new Color(color)); this.stats.instances++;
    return this;
  }

  // bake: instance groups whose total vertex count is at most `bake` are merged into the
  // per-material meshes (fewer draw calls when a batch has many small instance groups).
  build(name = 'batch', { bake = 0 } = {}) {
    const group = new Group(); group.name = name;
    if (bake > 0) for (const [key, e] of [...this.inst]) {
      const n = e.geometry.attributes.position.count;
      if (n * e.mats.length > bake) continue;
      for (let i = 0; i < e.mats.length; i++) {
        const g = (e.geometry.index ? e.geometry.toNonIndexed() : e.geometry.clone());
        g.applyMatrix4(e.mats[i]);
        for (const k of Object.keys(g.attributes)) if (!KEEP.has(k)) g.deleteAttribute(k);
        if (!g.attributes.normal) g.computeVertexNormals();
        if (!g.attributes.uv) projectUV(g, this.lib.uvScale(e.matKey));
        const c = e.cols[i], pre = g.attributes.color, m = g.attributes.position.count, col = new Float32Array(m * 3);
        for (let j = 0; j < m; j++) { col[j * 3] = c.r * (pre ? pre.getX(j) : 1); col[j * 3 + 1] = c.g * (pre ? pre.getY(j) : 1); col[j * 3 + 2] = c.b * (pre ? pre.getZ(j) : 1); }
        g.setAttribute('color', new Float32BufferAttribute(col, 3));
        const idx = new (m > 65535 ? Uint32Array : Uint16Array)(m); for (let j = 0; j < m; j++) idx[j] = j; g.setIndex(new BufferAttribute(idx, 1));
        if (!this.pieces.has(e.matKey)) this.pieces.set(e.matKey, []);
        this.pieces.get(e.matKey).push(g);
      }
      this.inst.delete(key); this.stats.baked = (this.stats.baked || 0) + e.mats.length;
    }
    for (const [key, list] of this.pieces) {
      const merged = mergeGeometries(list, false);
      list.forEach((g) => g.dispose());
      if (!merged) throw new Error(`GeometryBatch: fusion impossible pour « ${key} » (attributs incohérents)`);
      merged.computeBoundingSphere();
      const m = new Mesh(merged, this.lib.get(key)); m.name = `${name}:${key}`;
      m.matrixAutoUpdate = false; group.add(m); this.tracker?.track(merged);
    }
    for (const [key, e] of this.inst) {
      const im = new InstancedMesh(e.geometry, this.lib.get(e.matKey), e.mats.length); im.name = `${name}:${key}`;
      e.mats.forEach((m, i) => { im.setMatrixAt(i, m); im.setColorAt(i, e.cols[i]); });
      im.instanceMatrix.needsUpdate = true; if (im.instanceColor) im.instanceColor.needsUpdate = true;
      im.computeBoundingSphere(); im.matrixAutoUpdate = false;
      group.add(im); this.tracker?.track(e.geometry); this.tracker?.track({ dispose: () => im.dispose() });
    }
    this.pieces.clear(); this.inst.clear();
    return group;
  }
}

// world-space box projection, metres / scale: continuous texture across merged pieces
export function projectUV(g, scale) {
  if (!g.attributes.normal) g.computeVertexNormals();
  const p = g.attributes.position, n = g.attributes.normal, uv = new Float32Array(p.count * 2);
  for (let i = 0; i < p.count; i++) {
    const ax = Math.abs(n.getX(i)), ay = Math.abs(n.getY(i)), az = Math.abs(n.getZ(i));
    let u, v;
    if (ay >= ax && ay >= az) { u = p.getX(i); v = p.getZ(i); } else if (ax >= az) { u = p.getZ(i); v = p.getY(i); } else { u = p.getX(i); v = p.getY(i); }
    uv[i * 2] = u / scale; uv[i * 2 + 1] = v / scale;
  }
  g.setAttribute('uv', new Float32BufferAttribute(uv, 2));
}

// bake InstancedMeshes into plain merged meshes (portable GLB export)
export function bakeInstances(root) {
  const todo = []; root.traverse((o) => { if (o.isInstancedMesh) todo.push(o); });
  const m = new Matrix4();
  for (const im of todo) {
    const list = [];
    for (let i = 0; i < im.count; i++) {
      const g = im.geometry.clone(); im.getMatrixAt(i, m); g.applyMatrix4(m);
      if (im.instanceColor) { // instance colour × the geometry's own vertex colours (crown gradients, blade roots)
        const c = new Color(); im.getColorAt(i, c); const n = g.attributes.position.count, a = new Float32Array(n * 3), own = g.attributes.color;
        for (let k = 0; k < n; k++) { a[k * 3] = c.r * (own ? own.getX(k) : 1); a[k * 3 + 1] = c.g * (own ? own.getY(k) : 1); a[k * 3 + 2] = c.b * (own ? own.getZ(k) : 1); }
        g.setAttribute('color', new Float32BufferAttribute(a, 3)); }
      for (const k of Object.keys(g.attributes)) if (!KEEP.has(k)) g.deleteAttribute(k);
      if (!g.index) { const n = g.attributes.position.count, idx = new Uint32Array(n); for (let k = 0; k < n; k++) idx[k] = k; g.setIndex(new BufferAttribute(idx, 1)); }
      list.push(g);
    }
    const merged = mergeGeometries(list, false); list.forEach((g) => g.dispose());
    const mesh = new Mesh(merged, im.material); mesh.name = im.name; mesh.applyMatrix4(im.matrix);
    im.parent.add(mesh); im.removeFromParent();
  }
  return root;
}

export function bounds(obj) { return new Box3().setFromObject(obj); }
