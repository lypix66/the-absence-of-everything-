// Geometry helpers (BufferGeometry only). All pieces are built in metres,
// with origin conventions documented per function.
import {
  BufferGeometry, Float32BufferAttribute, BoxGeometry, CylinderGeometry, LatheGeometry, ExtrudeGeometry, Shape, Vector2, Vector3,
  Matrix4, Quaternion, Euler, IcosahedronGeometry, SphereGeometry, TorusGeometry, ConeGeometry, PlaneGeometry,
} from 'three';
import { noise3 } from './rng.js';

const _p = new Vector3(), _q = new Quaternion(), _e = new Euler(), _s = new Vector3();
export function mat(x = 0, y = 0, z = 0, ry = 0, rx = 0, rz = 0, sx = 1, sy = sx, sz = sx) {
  _e.set(rx, ry, rz, 'YXZ'); _q.setFromEuler(_e);
  return new Matrix4().compose(_p.set(x, y, z), _q, _s.set(sx, sy, sz));
}

// box with its base at y = 0 (easier to stack architecture)
export function box(w, h, d, sx = 1, sy = 1, sz = 1) { return new BoxGeometry(w, h, d, sx, sy, sz).translate(0, h / 2, 0); }
export function cyl(r0, r1, h, seg = 12) { return new CylinderGeometry(r1, r0, h, seg).translate(0, h / 2, 0); }
export function lathe(points, seg = 16) { return new LatheGeometry(points.map(([x, y]) => new Vector2(Math.max(0, x), y)), seg); }
export const ico = (r, detail = 1) => new IcosahedronGeometry(r, detail);
export const sphere = (r, ws = 12, hs = 8, ...a) => new SphereGeometry(r, ws, hs, ...a);
export const torus = (R, r, rs = 8, ts = 32, arc) => new TorusGeometry(R, r, rs, ts, arc);
export const cone = (r, h, seg = 8) => new ConeGeometry(r, h, seg).translate(0, h / 2, 0);
export const plane = (w, h) => new PlaneGeometry(w, h);

// gable roof: prism, ridge along x, base at y = 0, overhang included by caller
export function gableRoof(w, d, h) {
  const hw = w / 2, hd = d / 2;
  const P = [
    [-hw, 0, hd], [hw, 0, hd], [hw, h, 0], [-hw, h, 0], // front slope
    [hw, 0, -hd], [-hw, 0, -hd], [-hw, h, 0], [hw, h, 0], // back slope
  ];
  const tris = [[0, 1, 2], [0, 2, 3], [4, 5, 6], [4, 6, 7]];
  const ends = [[[-hw, 0, -hd], [-hw, 0, hd], [-hw, h, 0]], [[hw, 0, hd], [hw, 0, -hd], [hw, h, 0]]];
  const pos = [];
  for (const t of tris) for (const i of t) pos.push(...P[i]);
  for (const e of ends) for (const v of e) pos.push(...v);
  return withNormals(pos);
}
// hip roof: four slopes, ridge along x of length w - d (pyramid if square)
export function hipRoof(w, d, h) {
  const hw = w / 2, hd = d / 2, r = Math.max(0, hw - hd);
  const A = [-hw, 0, hd], B = [hw, 0, hd], C = [hw, 0, -hd], D = [-hw, 0, -hd], R1 = [-r, h, 0], R2 = [r, h, 0];
  const pos = [...A, ...B, ...R2, ...A, ...R2, ...R1, ...C, ...D, ...R1, ...C, ...R1, ...R2, ...B, ...C, ...R2, ...D, ...A, ...R1];
  return withNormals(pos);
}
function withNormals(pos) {
  const g = new BufferGeometry(); g.setAttribute('position', new Float32BufferAttribute(pos, 3)); g.computeVertexNormals();
  g.setAttribute('uv', new Float32BufferAttribute(new Float32Array(pos.length / 3 * 2), 2));
  return g;
}

// arch opening frame: an extruded ring section (span, springing height, thickness), base y = 0, centred on x, depth along z
export function archFrame(span, rise, thick, depth, segs = 12) {
  const s = new Shape(), o = span / 2 + thick;
  s.moveTo(-o, 0); s.lineTo(-o, rise); s.absarc(0, rise, o, Math.PI, 0, true); s.lineTo(o, 0); s.lineTo(span / 2, 0);
  s.lineTo(span / 2, rise); s.absarc(0, rise, span / 2, 0, Math.PI, false); s.lineTo(-span / 2, 0); s.closePath();
  return new ExtrudeGeometry(s, { depth, bevelEnabled: false, curveSegments: segs }).translate(0, 0, -depth / 2);
}
// solid wall with an arched hole (bridge spandrel, arcade): width w, height h, hole span/rise
export function archWall(w, h, span, rise, depth, segs = 12) {
  const s = new Shape();
  s.moveTo(-w / 2, 0); s.lineTo(-span / 2, 0); s.lineTo(-span / 2, rise); s.absarc(0, rise, span / 2, Math.PI, 0, true);
  s.lineTo(span / 2, 0); s.lineTo(w / 2, 0); s.lineTo(w / 2, h); s.lineTo(-w / 2, h); s.closePath();
  return new ExtrudeGeometry(s, { depth, bevelEnabled: false, curveSegments: segs }).translate(0, 0, -depth / 2);
}
// window with an arched top as a flat shape (for glass panes)
export function archPane(w, h, segs = 10) {
  const s = new Shape(), r = w / 2, hs = h - r;
  s.moveTo(-r, 0); s.lineTo(r, 0); s.lineTo(r, hs); s.absarc(0, hs, r, 0, Math.PI, false); s.closePath();
  return new ExtrudeGeometry(s, { depth: 0.02, bevelEnabled: false, curveSegments: segs });
}

// tapered tube along points (trunks, roots, branches): radius r0 → r1
export function taperedTube(points, r0, r1, radial = 6) {
  const pts = points.map((p) => (p.isVector3 ? p : new Vector3(...p)));
  const pos = [], nor = [], uv = [], idx = [];
  const T = new Vector3(), N = new Vector3(), B = new Vector3(), up = new Vector3(0, 1, 0), v = new Vector3();
  for (let i = 0; i < pts.length; i++) {
    const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)];
    T.subVectors(b, a).normalize();
    N.crossVectors(Math.abs(T.y) > 0.95 ? new Vector3(1, 0, 0) : up, T).normalize(); B.crossVectors(T, N);
    const t = i / (pts.length - 1), r = r0 + (r1 - r0) * t;
    for (let j = 0; j <= radial; j++) {
      const ang = (j / radial) * Math.PI * 2;
      v.copy(N).multiplyScalar(Math.cos(ang)).addScaledVector(B, Math.sin(ang));
      pos.push(pts[i].x + v.x * r, pts[i].y + v.y * r, pts[i].z + v.z * r); nor.push(v.x, v.y, v.z); uv.push(j / radial, t * 2);
    }
  }
  for (let i = 0; i < pts.length - 1; i++) for (let j = 0; j < radial; j++) {
    const a = i * (radial + 1) + j, b = a + radial + 1;
    idx.push(a, b, a + 1, b, b + 1, a + 1);
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new Float32BufferAttribute(uv, 2)); g.setIndex(idx);
  return g;
}

// ribbon along a polyline on the XZ plane (rivers, paths, decks): uv.x across (0..1), uv.y along in metres
export function ribbon(points, width, { y = 0, heightAt = null, lift = 0 } = {}) {
  const pos = [], uv = [], idx = []; let along = 0;
  for (let i = 0; i < points.length; i++) {
    const [x, z] = points[i], [ax, az] = points[Math.max(0, i - 1)], [bx, bz] = points[Math.min(points.length - 1, i + 1)];
    let tx = bx - ax, tz = bz - az; const l = Math.hypot(tx, tz) || 1; tx /= l; tz /= l;
    const w = typeof width === 'function' ? width(i / (points.length - 1)) : width;
    if (i > 0) along += Math.hypot(x - points[i - 1][0], z - points[i - 1][1]);
    for (const side of [-1, 1]) {
      const px = x - tz * w / 2 * side, pz = z + tx * w / 2 * side;
      pos.push(px, (heightAt ? heightAt(px, pz) : y) + lift, pz); uv.push(side < 0 ? 0 : 1, along);
    }
  }
  // wind triangles so the surface faces up whatever the path direction
  const up = (() => { if (points.length < 2) return true; const [x0, , z0] = pos, x1 = pos[3], z1 = pos[5], x2 = pos[6], z2 = pos[8];
    return (z2 - z0) * (x1 - x0) - (x2 - x0) * (z1 - z0) > 0; })();
  for (let i = 0; i < points.length - 1; i++) { const a = i * 2; if (up) idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); else idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new Float32BufferAttribute(uv, 2));
  g.setIndex(idx); g.computeVertexNormals();
  return g;
}

// displace vertices along their normal with 3D noise (stone, rock, foliage); welds first so cracks don't open
export function roughen(geo, amount, freq = 1, seed = 0) {
  // weld coincident vertices (box faces, lathe seam) so displaced surfaces stay closed
  const g = weldPositions(geo.index ? geo.toNonIndexed() : geo);
  if (g !== geo) geo.dispose();
  const p = g.attributes.position, n = g.attributes.normal;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const d = noise3(x * freq, y * freq, z * freq, seed) * amount;
    p.setXYZ(i, x + n.getX(i) * d, y + n.getY(i) * d, z + n.getZ(i) * d);
  }
  g.computeVertexNormals();
  return g;
}
// merge duplicated vertices of non-indexed geometry (positions only, keeps uv of first occurrence)
export function weldPositions(geo) {
  const p = geo.attributes.position, map = new Map(), pos = [], idx = [], uv = [];
  const hasUv = !!geo.attributes.uv;
  for (let i = 0; i < p.count; i++) {
    const k = `${p.getX(i).toFixed(4)},${p.getY(i).toFixed(4)},${p.getZ(i).toFixed(4)}`;
    let j = map.get(k);
    if (j === undefined) { j = pos.length / 3; map.set(k, j); pos.push(p.getX(i), p.getY(i), p.getZ(i)); if (hasUv) uv.push(geo.attributes.uv.getX(i), geo.attributes.uv.getY(i)); }
    idx.push(j);
  }
  const g = new BufferGeometry(); g.setAttribute('position', new Float32BufferAttribute(pos, 3));
  if (hasUv) g.setAttribute('uv', new Float32BufferAttribute(uv, 2));
  g.setIndex(idx); g.computeVertexNormals(); geo.dispose();
  return g;
}
// catenary sag between two points (garlands, ropes)
export function catenary(a, b, sag, n = 12) {
  const out = [];
  for (let i = 0; i <= n; i++) { const t = i / n; out.push(new Vector3().lerpVectors(a, b, t).add(new Vector3(0, -sag * 4 * t * (1 - t), 0))); }
  return out;
}
