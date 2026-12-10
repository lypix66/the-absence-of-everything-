// Monumental bioluminescent trees, grown procedurally: tapered tubes along
// wandering curves, recursive branching, mangrove roots arching into the mirror,
// spore canopies that breathe, and hanging luminous lianas.
import {
  BufferGeometry, Float32BufferAttribute, CatmullRomCurve3, Vector3, Mesh, MeshStandardMaterial,
  Points, ShaderMaterial, AdditiveBlending, Group, Color, PlaneGeometry, InstancedMesh, Object3D, DoubleSide,
} from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { mulberry32, Simplex } from '../../core/noise.js';
import { G, NOISE, FOG_PARS, patchStandard } from '../../render/glsl.js';

const noise = new Simplex(7);

// Tube with a radius profile and knotted surface. aTube = (u, v, level)
export function taperedTube(points, { segs = 18, radial = 10, r0 = 1, r1 = 0.1, level = 0, vOffset = 0, vScale = 1 }) {
  const curve = new CatmullRomCurve3(points, false, 'centripetal');
  const frames = curve.computeFrenetFrames(segs, false);
  const pos = [], nor = [], tube = [], idx = [];
  const P = new Vector3(), N = new Vector3();
  for (let i = 0; i <= segs; i++) {
    const t = i / segs;
    curve.getPointAt(t, P);
    const r = r0 + (r1 - r0) * Math.pow(t, 0.8);
    for (let j = 0; j <= radial; j++) {
      const a = (j / radial) * Math.PI * 2;
      const s = Math.sin(a), c = -Math.cos(a);
      N.set(0, 0, 0).addScaledVector(frames.normals[i], c).addScaledVector(frames.binormals[i], s).normalize();
      // knots & ridges in the bark
      const k = 1 + 0.16 * noise.noise3(P.x * 0.25, P.y * 0.25 + a, P.z * 0.25) + 0.07 * Math.sin(a * 7 + t * 9);
      pos.push(P.x + N.x * r * k, P.y + N.y * r * k, P.z + N.z * r * k);
      nor.push(N.x, N.y, N.z);
      tube.push(j / radial, vOffset + t * vScale, level);
    }
  }
  for (let i = 0; i < segs; i++) for (let j = 0; j < radial; j++) {
    const a = i * (radial + 1) + j, b = a + radial + 1;
    idx.push(a, b, a + 1, b, b + 1, a + 1);
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new Float32BufferAttribute(nor, 3));
  g.setAttribute('aTube', new Float32BufferAttribute(tube, 3));
  g.setIndex(idx);
  return { geo: g, curve };
}

function wander(start, dir, length, n, rng, curl, up) {
  const pts = [start.clone()];
  const d = dir.clone().normalize();
  const p = start.clone();
  for (let i = 1; i <= n; i++) {
    d.x += (rng() - 0.5) * curl; d.z += (rng() - 0.5) * curl; d.y += (rng() - 0.5) * curl * 0.5 + up;
    d.normalize();
    p.addScaledVector(d, length / n);
    pts.push(p.clone());
  }
  return pts;
}

export function growTree(origin, height, seed) {
  const rng = mulberry32(seed);
  const geos = [];
  const tips = [];      // canopy clusters {p, r}
  const hangs = [];     // liana anchor points
  const baseR = height * 0.045;

  // trunk: slightly leaning, twisting
  const trunkPts = wander(origin.clone().setY(-3), new Vector3((rng() - 0.5) * 0.3, 1, (rng() - 0.5) * 0.3), height * 0.62, 7, rng, 0.35, 0.25);
  const trunk = taperedTube(trunkPts, { segs: 26, radial: 14, r0: baseR, r1: baseR * 0.35, level: 0 });
  geos.push(trunk.geo);

  function branch(curve, tFrom, tTo, count, len, r, level) {
    for (let i = 0; i < count; i++) {
      const t = tFrom + (tTo - tFrom) * (count === 1 ? 0.5 : i / (count - 1)) + (rng() - 0.5) * 0.06;
      const p = curve.getPointAt(Math.min(1, Math.max(0, t)));
      const tan = curve.getTangentAt(Math.min(1, Math.max(0, t)));
      const ang = rng() * Math.PI * 2 + i * 2.4;
      const out = new Vector3(Math.cos(ang), 0, Math.sin(ang));
      const dir = tan.clone().multiplyScalar(0.6).add(out.multiplyScalar(1.0)).add(new Vector3(0, 0.55 - level * 0.12, 0)).normalize();
      const L = len * (0.75 + rng() * 0.5);
      const pts = wander(p, dir, L, 5, rng, 0.6, level >= 2 ? -0.06 : 0.05);
      const b = taperedTube(pts, { segs: 12 - level * 2, radial: Math.max(5, 9 - level * 2), r0: r, r1: r * 0.25, level: level, vOffset: t, vScale: 0.5 });
      geos.push(b.geo);
      if (level < 3) branch(b.curve, 0.35, 0.95, level === 1 ? 3 : 2, L * 0.62, r * 0.42, level + 1);
      if (level >= 2) {
        const tip = pts[pts.length - 1];
        tips.push({ p: tip, r: L * (level === 3 ? 0.55 : 0.7) });
        tips.push({ p: pts[Math.floor(pts.length / 2)], r: L * 0.45 });
        if (rng() < 0.7) hangs.push(pts[Math.floor(pts.length * 0.7)]);
        if (rng() < 0.6) hangs.push(tip);
      }
    }
  }
  branch(trunk.curve, 0.45, 0.98, 5, height * 0.38, baseR * 0.42, 1);

  // mangrove roots: many uneven arcs, some splitting, plunging into the mirror
  const nRoots = 11 + Math.floor(rng() * 6);
  const roots = [];
  for (let i = 0; i < nRoots; i++) {
    const a = (i / nRoots) * Math.PI * 2 + (rng() - 0.5) * 0.6;
    const h0 = height * (0.02 + rng() * rng() * 0.14);
    const reach = baseR * (1.8 + rng() * rng() * 7);
    const lift = baseR * (0.2 + rng() * 1.1);
    const out = new Vector3(Math.cos(a), 0, Math.sin(a));
    const side = new Vector3(-out.z, 0, out.x).multiplyScalar((rng() - 0.5) * reach * 0.5);
    const p0 = origin.clone().setY(h0).addScaledVector(out, baseR * 0.55);
    const pts = [
      p0,
      p0.clone().addScaledVector(out, reach * 0.25).setY(h0 + lift).addScaledVector(side, 0.3),
      p0.clone().addScaledVector(out, reach * 0.55).setY(h0 * 0.8 + lift * 0.6).addScaledVector(side, 0.7),
      p0.clone().addScaledVector(out, reach * 0.85).setY(h0 * 0.25).add(side),
      p0.clone().addScaledVector(out, reach).setY(-2.5).add(side),
    ];
    const r0 = baseR * (0.14 + rng() * 0.22);
    const r = taperedTube(pts, { segs: 16, radial: 7, r0, r1: r0 * 0.3, level: 1.5 });
    geos.push(r.geo);
    if (rng() < 0.45) { // a secondary root splitting off and dropping
      const q0 = r.curve.getPointAt(0.45);
      const out2 = out.clone().applyAxisAngle(new Vector3(0, 1, 0), (rng() - 0.5) * 1.6);
      const q = [q0, q0.clone().addScaledVector(out2, reach * 0.2).setY(q0.y * 0.9), q0.clone().addScaledVector(out2, reach * 0.45).setY(q0.y * 0.4), q0.clone().addScaledVector(out2, reach * 0.55).setY(-2.5)];
      geos.push(taperedTube(q, { segs: 10, radial: 6, r0: r0 * 0.55, r1: r0 * 0.2, level: 1.5 }).geo);
    }
    roots.push({ x: pts[2].x, z: pts[2].z, r: r0 });
  }
  return { geo: mergeGeometries(geos, false), tips, hangs, baseR, roots };
}

export const GROVE_LAYOUT = [
  [0, 0, 92], [34, -18, 58], [-30, 22, 64], [-44, -30, 48], [40, 34, 52],
  [8, 52, 44], [-62, 2, 40], [66, -2, 38], [14, -58, 50], [-18, -66, 36],
];

// layout: [dx, dz, height, seed?] per tree, relative to center
export function createGrove(center, quality, layout = GROVE_LAYOUT) {
  const group = new Group();
  const rng = mulberry32(41);
  const all = [], tips = [], hangs = [], colliders = [];
  layout.forEach(([dx, dz, h, seed], i) => {
    const o = new Vector3(center.x + dx, 0, center.z + dz);
    const t = growTree(o, h, seed ?? 100 + i * 17);
    all.push(t.geo);
    tips.push(...t.tips);
    hangs.push(...t.hangs);
    colliders.push({ x: o.x, z: o.z, r: t.baseR * 1.05 });
  });
  const bark = patchStandard(new MeshStandardMaterial({ color: 0x120c18, roughness: 0.7, metalness: 0.05 }), {
    key: 'bark',
    vertexHead: 'attribute vec3 aTube; varying vec3 vTube;',
    vertexBody: `vTube = aTube;
      // the giants sway very slowly, more at their crowns
      float sw = smoothstep(10.0, 90.0, transformed.y);
      transformed.x += sin(uTime*0.21 + transformed.z*0.02) * sw * 0.9;
      transformed.z += cos(uTime*0.17 + transformed.x*0.02) * sw * 0.7;`,
    fragHead: 'varying vec3 vTube;',
    emissive: `(function_bark())`,
    onShader: (s) => {
      s.fragmentShader = s.fragmentShader.replace('void main() {', `
        vec3 function_bark(){
          float u = vTube.x, v = vTube.y;
          float wob = fbm3o(vObjPos * 0.12) * 3.0;
          float vein = pow(max(0.0, sin(u * 6.2832 * 3.0 + wob + v * 4.0)), 48.0) * (vTube.z > 1.2 ? 0.45 : 1.0);
          float sap = pow(0.5 + 0.5 * sin(v * 26.0 - uTime * 0.9 + u * 3.0), 6.0);
          float d = length(vFogWorld.xz - uPlayer.xz);
          float prox = 0.25 + 1.1 * exp(-d * d / 900.0);
          vec3 c = mix(vec3(0.1, 0.9, 0.85), vec3(0.65, 0.3, 1.0), smoothstep(0.0, 70.0, vFogWorld.y));
          float moss = smoothstep(0.55, 0.95, vWNormal.y) * pow(vnoise(vObjPos * 1.7), 3.0) * 2.0;
          return c * (vein * (0.4 + sap * 2.2) * prox * (1.0 + uBreath * 0.3 + uStill*0.8) + moss * 0.25);
        }
        void main() {`);
    },
  });
  bark.name = 'bark';
  const mesh = new Mesh(mergeGeometries(all, false), bark);
  group.add(mesh);

  // ---- spore canopies ----
  const per = Math.floor(110 * quality.particles);
  const pPos = [], pCen = [], pSeed = [];
  for (const t of tips) {
    for (let i = 0; i < per; i++) {
      // gaussian-ish blob, flattened, slightly drooping
      const u = rng(), v = rng(), w = rng();
      const r = t.r * Math.cbrt(u) * 0.9;
      const th = v * Math.PI * 2, ph = Math.acos(2 * w - 1);
      const x = r * Math.sin(ph) * Math.cos(th), y = r * Math.cos(ph) * 0.55 - r * 0.15, z = r * Math.sin(ph) * Math.sin(th);
      pPos.push(t.p.x + x, t.p.y + y, t.p.z + z);
      pCen.push(t.p.x, t.p.y, t.p.z);
      pSeed.push(rng(), rng(), rng(), rng() < 0.015 ? 1 : 0);
    }
  }
  const pg = new BufferGeometry();
  pg.setAttribute('position', new Float32BufferAttribute(pPos, 3));
  pg.setAttribute('aCenter', new Float32BufferAttribute(pCen, 3));
  pg.setAttribute('aSeed', new Float32BufferAttribute(pSeed, 4));
  const sporeMat = new ShaderMaterial({
    uniforms: { ...G, uPR: { value: 1 }, uBloom: { value: 0 } },
    vertexShader: /* glsl */ `
      attribute vec3 aCenter; attribute vec4 aSeed; uniform float uTime, uBreath, uStill, uPR, uBloom; uniform vec3 uPlayer;
      varying vec3 vCol; varying float vA; varying vec3 vW;
      ${NOISE}
      void main(){
        vec3 p = position;
        vec3 rel = p - aCenter;
        // breathing canopy + a slow, unreal drift
        p = aCenter + rel * (1.0 + uBreath * 0.06 + uBloom * 0.35);
        float s = aSeed.x * 6.283;
        p += vec3(sin(uTime*0.4 + s), sin(uTime*0.33 + s*1.3)*0.6, cos(uTime*0.37 + s)) * (0.6 + aSeed.y);
        p.x += sin(uTime*0.21 + p.z*0.02) * smoothstep(10.0, 90.0, p.y) * 0.9;
        vW = p;
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        float big = aSeed.w;
        gl_PointSize = min((mix(0.18, 0.45, aSeed.z) + big * 1.6) * uPR * (420.0 / -mv.z), 9.0 * uPR);
        gl_Position = projectionMatrix * mv;
        float h = fract(0.45 + aSeed.y * 0.42);
        vCol = mix(hue2rgb(h) * vec3(0.9, 1.0, 1.0), vec3(1.0, 0.8, 0.5), big);
        float tw = 0.55 + 0.45 * sin(uTime * (0.7 + aSeed.z * 2.0) + s * 3.0);
        float d = length(p.xz - uPlayer.xz);
        vA = tw * (0.9 + big * 4.0) * (0.6 + uStill * 0.8 + uBloom * 1.2 + exp(-d*d/2500.0) * 0.6);
      }`,
    fragmentShader: /* glsl */ `
      varying vec3 vCol; varying float vA; varying vec3 vW;
      ${FOG_PARS}
      void main(){
        vec2 c = gl_PointCoord - 0.5; float r = length(c);
        float a = smoothstep(0.5, 0.0, r); a *= a;
        vec3 col = vCol * vA * a;
        // fade with fog instead of tinting (additive)
        vec3 dd = vW - cameraPosition; float f = 1.0 - exp(-pow(uFogDensity*length(dd), 2.0));
        gl_FragColor = vec4(col * (1.0 - f), 1.0);
      }`,
    transparent: true, depthWrite: false, blending: AdditiveBlending,
  });
  const spores = new Points(pg, sporeMat);
  spores.frustumCulled = false;
  group.add(spores);

  // ---- living foliage: translucent bioluminescent leaves (instanced cut-outs) ----
  const leafGeo = new PlaneGeometry(1, 1, 1, 3);
  leafGeo.translate(0, -0.5, 0); // pivot at the stem: leaves hang
  const leavesPer = Math.max(8, Math.floor(30 * quality.particles));
  const nLeaves = tips.length * leavesPer;
  const leafMat = new ShaderMaterial({
    uniforms: { ...G },
    vertexShader: /* glsl */ `
      uniform float uTime, uBreath; varying vec2 vUv; varying vec3 vW; varying float vR; varying vec3 vN;
      ${NOISE}
      void main(){
        vUv = uv;
        vec3 p = position;
        p.z += sin(uv.y * 3.0 + uTime) * 0.05;
        vec4 w = instanceMatrix * vec4(p, 1.0);
        vec3 base = instanceMatrix[3].xyz;
        float hang = 1.0 - uv.y;
        w.x += (sin(uTime * 0.8 + base.x * 0.3 + base.y * 0.2) * 0.25 + sin(uTime*0.21 + base.z*0.02) * smoothstep(10.0, 90.0, base.y) * 0.9) * (0.3 + hang);
        w.z += cos(uTime * 0.7 + base.z * 0.3) * 0.2 * (0.3 + hang) + cos(uTime*0.17 + base.x*0.02) * smoothstep(10.0, 90.0, base.y) * 0.7;
        vW = (modelMatrix * w).xyz;
        vR = hash12(base.xz + base.y);
        vN = normalize(mat3(modelMatrix) * mat3(instanceMatrix) * vec3(0.0, 0.0, 1.0));
        gl_Position = projectionMatrix * viewMatrix * modelMatrix * w;
      }`,
    fragmentShader: /* glsl */ `
      uniform float uTime, uBreath, uStill, uBloom; uniform vec3 uPlayer; varying vec2 vUv; varying vec3 vW; varying float vR; varying vec3 vN;
      ${FOG_PARS}
      vec3 hue2rgb2(float h){ return clamp(abs(mod(h*6.0+vec3(0,4,2),6.0)-3.0)-1.0, 0.0, 1.0); }
      void main(){
        // willow-leaf silhouette
        float x = (vUv.x - 0.5) * 2.0, y = vUv.y;
        float w = sin(y * 3.1416) * (0.75 + 0.25 * y);
        if (abs(x) > w) discard;
        float edge = smoothstep(w - 0.18, w, abs(x));
        float rib = smoothstep(0.08, 0.0, abs(x)) * (1.0 - y * 0.3);
        float veins = smoothstep(0.06, 0.0, abs(fract(y * 6.0 - abs(x) * 1.8) - 0.5) - 0.42) * (1.0 - edge);
        vec3 hue = hue2rgb2(fract(0.47 + vR * 0.38));
        vec3 body = vec3(0.012, 0.01, 0.03) + hue * 0.02;
        float d = length(vW.xz - uPlayer.xz);
        float glow = (0.5 + 0.5 * sin(uTime * 0.9 + vR * 40.0 + vW.y * 0.2)) * (0.7 + uStill * 0.8 + uBloom * 1.2 + exp(-d*d/1600.0) * 0.6) * (1.0 + uBreath * 0.15);
        vec3 col = body + hue * (edge * 0.7 + rib * 0.45 + veins * 0.25) * glow * (0.55 + 0.45 * vR);
        // light from the Iris through the membrane
        float through = pow(max(dot(normalize(vW - cameraPosition), uSunDir), 0.0), 3.0);
        col += vec3(1.0, 0.6, 0.45) * through * 0.25 * (1.0 - edge);
        gl_FragColor = vec4(applyFog(col, vW), 1.0);
      }`,
    side: DoubleSide,
  });
  leafMat.uniforms.uBloom = sporeMat.uniforms.uBloom;
  const leaves = new InstancedMesh(leafGeo, leafMat, nLeaves);
  const o = new Object3D();
  let li = 0;
  for (const t of tips) {
    for (let i = 0; i < leavesPer; i++) {
      const u = rng(), v = rng(), w = rng();
      const r = t.r * Math.cbrt(u) * 0.95;
      const th = v * Math.PI * 2, ph = Math.acos(2 * w - 1);
      o.position.set(t.p.x + r * Math.sin(ph) * Math.cos(th), t.p.y + r * Math.cos(ph) * 0.5 - r * 0.1, t.p.z + r * Math.sin(ph) * Math.sin(th));
      o.rotation.set((rng() - 0.5) * 0.9, rng() * Math.PI * 2, (rng() - 0.5) * 0.9);
      const sz = 0.9 + rng() * 1.4;
      o.scale.set(sz * 0.42, sz * (1.6 + rng()), 1);
      o.updateMatrix();
      leaves.setMatrixAt(li++, o.matrix);
    }
  }
  leaves.frustumCulled = false;
  group.add(leaves);

  // ---- hanging strands of luminous beads ----
  const bPos = [], bSeed = [];
  for (const h of hangs) {
    if (rng() < 0.6) continue;
    const len = 5 + rng() * 18, n = 22, ph = rng();
    for (let i = 0; i < n; i++) { bPos.push(h.x, h.y, h.z); bSeed.push(i / n, len, ph, rng()); }
  }
  const bg = new BufferGeometry();
  bg.setAttribute('position', new Float32BufferAttribute(bPos, 3));
  bg.setAttribute('aSeed', new Float32BufferAttribute(bSeed, 4));
  const beadMat = new ShaderMaterial({
    uniforms: { ...G, uPR: sporeMat.uniforms.uPR },
    vertexShader: /* glsl */ `
      attribute vec4 aSeed; uniform float uTime, uPR, uBreath; varying float vA; varying vec3 vW; varying float vT;
      void main(){ float t = aSeed.x; vec3 p = position; p.y -= t * aSeed.y;
        p.x += sin(uTime*0.5 + position.x*0.3 + aSeed.z*6.0) * t * t * 1.2 + sin(uTime*0.21 + p.z*0.02) * smoothstep(10.0, 90.0, position.y) * 0.9;
        p.z += cos(uTime*0.43 + position.z*0.3 + aSeed.z*5.0) * t * t * 1.0;
        vW = p; vT = t;
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_PointSize = min(uPR * (0.18 + aSeed.w * 0.12 + step(0.95, t) * 0.4) * (420.0 / -mv.z), 7.0 * uPR);
        gl_Position = projectionMatrix * mv;
        vA = (0.35 + 0.65 * pow(0.5 + 0.5 * sin(t * 14.0 - uTime * 1.4 + aSeed.z * 20.0), 3.0)) * (1.0 - t * 0.5) * (1.0 + uBreath * 0.2); }`,
    fragmentShader: /* glsl */ `varying float vA; varying vec3 vW; varying float vT;
      ${FOG_PARS}
      void main(){ float r = length(gl_PointCoord - 0.5); float a = smoothstep(0.5, 0.0, r);
        vec3 c = mix(vec3(0.3, 1.0, 0.85), vec3(1.0, 0.55, 0.85), vT) * a * a * vA * 1.3;
        vec3 dd = vW - cameraPosition; float f = 1.0 - exp(-pow(uFogDensity*length(dd), 2.0));
        gl_FragColor = vec4(c * (1.0 - f), 1.0); }`,
    transparent: true, depthWrite: false, blending: AdditiveBlending,
  });
  const beads = new Points(bg, beadMat);
  beads.frustumCulled = false;
  group.add(beads);

  group.userData = { colliders, sporeMat, setPR: (pr) => (sporeMat.uniforms.uPR.value = pr) };
  return group;
}
