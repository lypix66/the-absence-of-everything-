// Geometry kit for the city. Pieces are added per material in world space and
// merged into one mesh per material at the end (a handful of draw calls for
// the whole city). UVs are computed in each piece's local space, in metres, so
// textures keep a constant scale and follow the orientation of the piece.
import {
  BoxGeometry, CylinderGeometry, LatheGeometry, BufferGeometry, Float32BufferAttribute, Matrix4, Vector3, Vector2, Quaternion, Euler,
  Mesh, InstancedMesh, PlaneGeometry, Object3D, Color, InstancedBufferAttribute, ExtrudeGeometry, Shape, Path, TorusGeometry, SphereGeometry,
} from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

// metres per texture repeat, per material
export const UV_SCALE = { plaster: 3, stone: 2.4, cobble: 3.2, marble: 4, roof: 2.2, wood: 2.2, rock: 9, metal: 2, gold: 2 };

const _m = new Matrix4(), _q = new Quaternion(), _e = new Euler(), _s = new Vector3(), _p = new Vector3();

export function localUV(geo, scale) {
  const p = geo.attributes.position, n = geo.attributes.normal;
  const uv = new Float32Array(p.count * 2);
  for (let i = 0; i < p.count; i++) {
    const ax = Math.abs(n.getX(i)), ay = Math.abs(n.getY(i)), az = Math.abs(n.getZ(i));
    let u, v;
    if (ay >= ax && ay >= az) { u = p.getX(i); v = p.getZ(i); }
    else if (ax >= az) { u = p.getZ(i); v = p.getY(i); }
    else { u = p.getX(i); v = p.getY(i); }
    uv[i * 2] = u / scale; uv[i * 2 + 1] = v / scale;
  }
  geo.setAttribute('uv', new Float32BufferAttribute(uv, 2));
  return geo;
}

export function mat4(x, y, z, ry = 0, rx = 0, rz = 0, sx = 1, sy = 1, sz = 1) {
  _e.set(rx, ry, rz, 'YXZ'); _q.setFromEuler(_e);
  return new Matrix4().compose(_p.set(x, y, z), _q, _s.set(sx, sy, sz));
}

// Shape helpers -----------------------------------------------------------
export function gablePrism(w, h, d) {
  // triangular prism (gable end walls), base centred at origin, ridge along z
  const hw = w / 2, hd = d / 2;
  const v = [
    // front triangle (z+)
    -hw, 0, hd, hw, 0, hd, 0, h, hd,
    // back (z-)
    hw, 0, -hd, -hw, 0, -hd, 0, h, -hd,
  ];
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(v, 3));
  g.computeVertexNormals();
  return g;
}

export function archFrame(span, rise, thick, depth, segs = 16) {
  const s = new Shape();
  const o = span / 2 + thick;
  s.moveTo(-o, 0); s.lineTo(-o, rise); s.absarc(0, rise, o, Math.PI, 0, true); s.lineTo(o, 0); s.lineTo(span / 2, 0);
  s.lineTo(span / 2, rise); s.absarc(0, rise, span / 2, 0, Math.PI, false); s.lineTo(-span / 2, 0); s.lineTo(-o, 0);
  const g = new ExtrudeGeometry(s, { depth, bevelEnabled: false, curveSegments: segs });
  g.translate(0, 0, -depth / 2);
  return g;
}

// A slightly irregular box: hand-built walls are never perfectly straight.
export function wobblyBox(w, h, d, rng, amt = 0.04, segs = 2) {
  const g = new BoxGeometry(w, h, d, segs, segs, segs);
  const p = g.attributes.position;
  const lean = (rng() - 0.5) * amt * 0.6;
  for (let i = 0; i < p.count; i++) {
    const y = p.getY(i) / h + 0.5;
    p.setX(i, p.getX(i) + lean * y * h + (rng() - 0.5) * amt * 0.3);
    p.setZ(i, p.getZ(i) + (rng() - 0.5) * amt * 0.3);
  }
  g.computeVertexNormals();
  return g;
}

// The kit --------------------------------------------------------------------
export class Kit {
  constructor(M) {
    this.M = M;
    this.parts = {};
    this.glows = [];       // { m: Matrix4, c: [r,g,b], k }
    this.boxes = [];       // oriented colliders
    this.circles = [];
    this.lights = [];      // warm light anchor points (lanterns)
    this.flowers = [];     // { p: Vector3, s, hue }
  }
  add(mat, geo, m = null, { uv = true } = {}) {
    if (uv) localUV(geo, UV_SCALE[mat] || 2.5);
    if (m) geo.applyMatrix4(m);
    // drop attributes not shared by every piece of a material (merge needs identical layouts)
    for (const k of Object.keys(geo.attributes)) if (!['position', 'normal', 'uv'].includes(k)) geo.deleteAttribute(k);
    if (geo.index) geo = geo.toNonIndexed();
    (this.parts[mat] ||= []).push(geo);
    return geo;
  }
  box(mat, w, h, d, x, y, z, ry = 0, opt = {}) {
    // (x, y, z) = centre of the bottom face
    const g = opt.rng ? wobblyBox(w, h, d, opt.rng, opt.wobble ?? 0.04) : new BoxGeometry(w, h, d);
    g.translate(0, h / 2, 0);
    this.add(mat, g, mat4(x, y, z, ry, opt.rx || 0, opt.rz || 0));
    if (opt.solid) this.solid(x, z, w, d, ry, y, y + h);
  }
  cyl(mat, r0, r1, h, x, y, z, seg = 10, opt = {}) {
    const g = new CylinderGeometry(r1, r0, h, seg, 1, opt.open);
    g.translate(0, h / 2, 0);
    this.add(mat, g, mat4(x, y, z, opt.ry || 0, opt.rx || 0, opt.rz || 0));
  }
  lathe(mat, pts, x, y, z, seg = 24, ry = 0, s = 1) {
    const g = new LatheGeometry(pts.map(([a, b]) => new Vector2(a, b)), seg);
    this.add(mat, g, mat4(x, y, z, ry, 0, 0, s, s, s));
  }
  glow(w, h, m, color, intensity = 2, kind = 0) {
    const c = new Color(color).multiplyScalar(intensity);
    this.glows.push({ m: m.clone().multiply(new Matrix4().makeScale(w, h, 1)), c: [c.r, c.g, c.b], k: kind });
  }
  solid(x, z, w, d, ry = 0, y0 = -10, y1 = 100) { this.boxes.push({ x, z, hw: w / 2, hd: d / 2, c: Math.cos(ry), s: Math.sin(ry), y0, y1 }); }
  post(x, z, r, y0 = -10, y1 = 100) { this.circles.push({ x, z, r, y0, y1 }); }

  build(group) {
    for (const [name, geos] of Object.entries(this.parts)) {
      if (!geos.length) continue;
      const merged = mergeGeometries(geos, false);
      merged.computeBoundingSphere();
      const mesh = new Mesh(merged, this.M[name]);
      mesh.name = 'city-' + name;
      group.add(mesh);
    }
    if (this.cloth?.length) {
      const g = mergeGeometries(this.cloth.map((c) => (c.index ? c.toNonIndexed() : c)), false);
      const mesh = new Mesh(g, this.M.cloth); mesh.name = 'city-cloth'; group.add(mesh);
    }
    if (this.glows.length) {
      const q = new PlaneGeometry(1, 1); q.translate(0, 0.5, 0);
      const inst = new InstancedMesh(q, this.M.glow, this.glows.length);
      const a = new Float32Array(this.glows.length * 4);
      this.glows.forEach((g, i) => { inst.setMatrixAt(i, g.m); a.set([...g.c, g.k], i * 4); });
      q.setAttribute('aGlow', new InstancedBufferAttribute(a, 4));
      inst.computeBoundingSphere();
      inst.name = 'city-glow';
      group.add(inst);
    }
    return group;
  }
}
