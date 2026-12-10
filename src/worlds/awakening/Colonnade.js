// A half-drowned antique arcade. Marble with an iridescent film. It bends and
// breathes in your peripheral vision, and straightens when looked at directly:
// architecture that only holds its shape under observation.
import {
  LatheGeometry, Vector2, Vector3, Shape, Path, ExtrudeGeometry, CylinderGeometry, Mesh, MeshStandardMaterial, Group, Matrix4,
} from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { mulberry32 } from '../../core/noise.js';
import { patchStandard } from '../../render/glsl.js';

export function columnGeometry(h = 12, r = 0.9) {
  const pts = [];
  // plinth + torus base
  pts.push(new Vector2(0, 0), new Vector2(r * 1.45, 0), new Vector2(r * 1.45, 0.45), new Vector2(r * 1.3, 0.5));
  for (let i = 0; i <= 6; i++) { const a = (i / 6) * Math.PI; pts.push(new Vector2(r * 1.12 + Math.sin(a) * r * 0.18, 0.5 + i * 0.07)); }
  // shaft with entasis
  const s0 = 1.0, s1 = h - 1.3;
  for (let i = 0; i <= 16; i++) {
    const t = i / 16;
    const ent = 1 + 0.06 * Math.sin(t * Math.PI) - 0.12 * t;
    pts.push(new Vector2(r * ent, s0 + t * (s1 - s0)));
  }
  // capital: echinus + abacus
  for (let i = 0; i <= 6; i++) { const a = (i / 6) * Math.PI * 0.5; pts.push(new Vector2(r * 0.9 + Math.sin(a) * r * 0.5, s1 + 0.1 + i * 0.08)); }
  pts.push(new Vector2(r * 1.5, h - 0.55), new Vector2(r * 1.5, h), new Vector2(0, h));
  const g = new LatheGeometry(pts, 40);
  // flutes on the shaft
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const y = p.getY(i);
    if (y > s0 + 0.1 && y < s1 - 0.1) {
      const x = p.getX(i), z = p.getZ(i);
      const a = Math.atan2(z, x);
      const k = 1 - 0.035 * Math.max(0, Math.cos(a * 20));
      p.setX(i, x * k); p.setZ(i, z * k);
    }
  }
  g.computeVertexNormals();
  return g;
}

export function archGeometry(span, rise, thick, depth) {
  const outer = span / 2 + thick;
  const shape = new Shape();
  shape.moveTo(-outer, 0);
  shape.lineTo(-outer, rise * 0.2);
  shape.absarc(0, rise * 0.2, outer, Math.PI, 0, true);
  shape.lineTo(outer, 0);
  shape.lineTo(outer + 0.5, 0); shape.lineTo(outer + 0.5, outer + rise * 0.2 + 1.2); shape.lineTo(-outer - 0.5, outer + rise * 0.2 + 1.2); shape.lineTo(-outer - 0.5, 0);
  shape.lineTo(-outer, 0);
  const hole = new Path();
  hole.moveTo(-span / 2, 0);
  hole.lineTo(-span / 2, rise * 0.2);
  hole.absarc(0, rise * 0.2, span / 2, Math.PI, 0, true);
  hole.lineTo(span / 2, 0);
  hole.lineTo(-span / 2, 0);
  shape.holes.push(hole);
  const g = new ExtrudeGeometry(shape, { depth, bevelEnabled: true, bevelSize: 0.08, bevelThickness: 0.08, bevelSegments: 2, curveSegments: 28 });
  g.translate(0, 0, -depth / 2);
  return g;
}

export function createColonnade(start, end) {
  const group = new Group();
  const rng = mulberry32(12);
  const colH = 13, span = 7.5;
  const col = columnGeometry(colH, 0.95);
  const arch = archGeometry(span - 1.0, 3.0, 1.1, 2.2);
  const geos = [];
  const colliders = [];
  const dir = new Vector3().subVectors(end, start);
  const len = dir.length(); dir.normalize();
  const bays = Math.round(len / span);
  const yaw = Math.atan2(dir.x, dir.z);
  const M = new Matrix4(), R = new Matrix4(), T = new Matrix4(), S = new Matrix4();
  const place = (geo, x, y, z, ry, rx = 0, rz = 0, s = 1) => {
    const g = geo.clone();
    R.makeRotationFromEuler({ x: rx, y: ry, z: rz, order: 'YXZ', isEuler: true });
    S.makeScale(s, s, s);
    T.makeTranslation(x, y, z);
    M.multiplyMatrices(T, R).multiply(S);
    g.applyMatrix4(M);
    geos.push(g);
  };
  for (let i = 0; i <= bays; i++) {
    const t = i / bays;
    const p = new Vector3().copy(start).addScaledVector(dir, len * t);
    // the arcade gently curves and sinks as it recedes
    p.x += Math.sin(t * Math.PI) * 6;
    const sink = -0.5 - t * 5.5 - (i % 4 === 3 ? 1.2 : 0);
    const tilt = (rng() - 0.5) * 0.03 + (i >= bays - 1 ? 0.12 : 0);
    place(col, p.x, sink, p.z, yaw + rng() * 0.3, tilt, (rng() - 0.5) * 0.06);
    colliders.push({ x: p.x, z: p.z, r: 1.45 });
    if (i < bays) {
      const q = new Vector3().copy(start).addScaledVector(dir, len * (t + 1 / bays * 0.5));
      q.x += Math.sin((t + 0.5 / bays) * Math.PI) * 6;
      const broken = i === 7 || i === 8;
      if (!broken) place(arch, q.x, sink + colH - 0.2, q.z, yaw + Math.PI / 2, 0, tilt * 0.5);
    }
  }
  // fallen / levitating fragments: drums of columns and blocks floating over the water
  const drum = new CylinderGeometry(1.0, 1.0, 1.3, 28, 1);
  const frags = [];
  for (let i = 0; i < 14; i++) {
    const t = rng();
    const p = new Vector3().copy(start).addScaledVector(dir, len * t);
    p.x += Math.sin(t * Math.PI) * 14 + (rng() - 0.5) * 22;
    p.z += (rng() - 0.5) * 18;
    frags.push({ p, y: 1.5 + rng() * 9, r: [rng() * 3, rng() * 3, rng() * 3], s: 0.5 + rng() * 0.9, ph: rng() * 6 });
  }
  const marble = patchStandard(new MeshStandardMaterial({ color: 0xe6d9cc, roughness: 0.42, metalness: 0.0 }), {
    key: 'marble',
    vertexBody: `
      // peripheral deformation: the further from the gaze, the more it bends
      vec4 wp4 = modelMatrix * vec4(transformed, 1.0);
      vec3 toV = normalize(wp4.xyz - cameraPosition);
      float gaze = dot(toV, uCamFwd);
      float off = smoothstep(0.97, 0.55, gaze);
      float hgt = max(transformed.y, 0.0);
      float bend = off * (0.5 + 0.5 * sin(uTime * 0.35 + wp4.x * 0.05)) * hgt * hgt * 0.012;
      transformed.x += bend * sin(uTime*0.3 + wp4.z*0.07) * 1.4;
      transformed.z += bend * cos(uTime*0.27 + wp4.x*0.06);
      transformed.y += off * sin(hgt * 0.6 - uTime * 0.8) * 0.12 * hgt * 0.1;`,
    emissive: `(marbleGlow())`,
    onShader: (s) => {
      s.fragmentShader = s.fragmentShader.replace('void main() {', `
        vec3 marbleGlow(){
          vec3 V = normalize(cameraPosition - vFogWorld);
          float ct = abs(dot(normalize(vWNormal), V));
          vec3 iri = iridescence(ct, vFogWorld.y * 0.03 + uTime * 0.02);
          float film = pow(1.0 - ct, 2.5);
          // veins of the marble, softly lit from inside
          float veins = smoothstep(0.02, 0.0, abs(fbm3o(vFogWorld * 0.15) - 0.5)) * 0.6;
          // water line glow where the stone meets the mirror
          float wl = exp(-abs(vFogWorld.y) * 2.0) * 0.8;
          return iri * film * 0.25 + vec3(1.0, 0.8, 0.6) * veins * 0.25 + vec3(0.3, 0.9, 1.0) * wl * 0.35;
        }
        void main() {`);
    },
  });
  const mesh = new Mesh(mergeGeometries(geos.map((g) => g.index ? g.toNonIndexed() : g), false), marble);
  group.add(mesh);
  const fragMeshes = frags.map((f) => {
    const m = new Mesh(f.s > 1.0 ? drum : col, marble);
    if (m.geometry === col) m.scale.setScalar(0.18 * f.s); else m.scale.setScalar(f.s);
    m.position.copy(f.p).setY(f.y);
    m.rotation.set(...f.r);
    m.userData = f;
    group.add(m);
    return m;
  });
  group.userData.update = (t) => {
    for (const m of fragMeshes) {
      const f = m.userData;
      m.position.y = f.y + Math.sin(t * 0.3 + f.ph) * 0.6;
      m.rotation.x = f.r[0] + t * 0.02; m.rotation.y = f.r[1] + t * 0.015;
    }
  };
  group.userData.colliders = colliders;
  return group;
}
