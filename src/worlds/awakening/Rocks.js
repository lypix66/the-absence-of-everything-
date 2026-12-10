// Floating monoliths and mountains: displaced icospheres with stalactite
// undersides, glowing veins, luminous moss on their crowns, and cascades of
// light that fall *upwards* from their edges.
import {
  IcosahedronGeometry, Mesh, MeshStandardMaterial, Vector3, Group, BufferGeometry, Float32BufferAttribute,
  Points, ShaderMaterial, AdditiveBlending, InstancedMesh, Object3D, PlaneGeometry, DoubleSide, Color,
} from 'three';
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { Simplex, mulberry32 } from '../../core/noise.js';
import { G, NOISE, FOG_PARS, patchStandard } from '../../render/glsl.js';

export function rockGeometry(seed, { detail = 5, flatTop = 0.25, spike = 1.6, rough = 0.35, topSquash = 0.12, dome = 0.45 } = {}) {
  const n = new Simplex(seed);
  let g = new IcosahedronGeometry(1, detail);
  g.deleteAttribute('normal'); g.deleteAttribute('uv');
  g = mergeVertices(g);
  const p = g.attributes.position;
  const v = new Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    const ang = Math.atan2(v.z, v.x);
    const d = 1 + rough * n.fbm3(v.x * 1.3, v.y * 1.3, v.z * 1.3, 5) + 0.12 * n.ridged3(v.x * 3, v.y * 3, v.z * 3, 3);
    v.multiplyScalar(d);
    if (v.y > 0) {
      // crown: a low lens, levelled into a plateau
      v.y *= dome;
      if (v.y > flatTop) v.y = flatTop + (v.y - flatTop) * topSquash;
    } else {
      // inverted mountain: a fluted carrot of rock hanging from the crown
      const k = Math.min(1, -v.y);
      const flute = 1 + 0.22 * n.ridged3(Math.cos(ang) * 2.2, k * 1.5, Math.sin(ang) * 2.2, 3) - 0.11;
      const taper = Math.pow(1 - k, 1.25) * 0.94 + 0.06;
      const r = Math.hypot(v.x, v.z);
      const target = (1 - k * 0.15) * taper * flute;
      const sc = r > 1e-4 ? target / Math.max(r, 0.2) * Math.min(1, r / 0.2) : 0;
      v.x *= sc * (0.95 + 0.1 * n.noise3(v.x, k * 3, v.z));
      v.z *= sc * (0.95 + 0.1 * n.noise3(v.z, k * 3 + 5, v.x));
      v.y = -Math.pow(k, 0.9) * spike * (1 + 0.35 * n.noise3(v.x * 2, 7, v.z * 2));
    }
    p.setXYZ(i, v.x, v.y, v.z);
  }
  g.computeVertexNormals();
  return g;
}

export function rockMaterial({ veinColor = 0xffb070, mossColor = 0x40ffd0, base = 0x2a2334, key = 'rock' } = {}) {
  const m = patchStandard(new MeshStandardMaterial({ color: base, roughness: 0.92, metalness: 0.0, flatShading: false }), {
    key,
    uniforms: { uVein: { value: new Color(veinColor) }, uMoss: { value: new Color(mossColor) }, uGather: { value: 1 } },
    fragHead: 'uniform vec3 uVein; uniform vec3 uMoss; uniform float uGather;',
    emissive: `(rockGlow())`,
    onShader: (s) => {
      s.fragmentShader = s.fragmentShader.replace('void main() {', `
        vec3 rockGlow(){
          vec3 wp = vObjPos * vec3(4.0, 1.6, 4.0);
          float n = fbm3o(wp);
          float n2 = vnoise(vObjPos * 9.0);
          float vein = smoothstep(0.007, 0.0, abs(n - 0.5) - n2 * 0.003) * smoothstep(0.05, -0.5, vObjPos.y);
          float pulse = 0.55 + 0.45 * sin(uTime * 0.5 - vObjPos.y * 4.0);
          float moss = smoothstep(0.6, 0.95, vWNormal.y) * pow(vnoise(vFogWorld * 0.35), 2.0);
          vec2 sc = vFogWorld.xz * 3.0; vec3 sh = hash33(vec3(floor(sc), 3.0));
          float speck = smoothstep(0.12, 0.0, length(fract(sc) - 0.5 - (sh.xy - 0.5) * 0.6)) * step(0.85, sh.z) * 3.0 * smoothstep(0.6, 0.95, vWNormal.y);
          return (uVein * vein * pulse * 1.1 + uMoss * (moss * 0.18 + speck * 0.5)) * (1.0 + uBreath * 0.2) * uGather;
        }
        void main() {`);
    },
  });
  m.name = key;
  return m;
}

// Cascades of light falling upward from the rim of a floating mass.
export function upwardFalls(sources, quality) {
  const pos = [], seed = [];
  const rng = mulberry32(5);
  const per = Math.floor(1400 * quality.particles);
  for (const s of sources) {
    for (let i = 0; i < per; i++) {
      const a = rng() * Math.PI * 2;
      const rr = s.r * (0.35 + rng() * 0.3);
      pos.push(s.x + Math.cos(a) * rr, s.y, s.z + Math.sin(a) * rr);
      seed.push(rng(), rng(), s.h, rng());
    }
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(pos, 3));
  g.setAttribute('aSeed', new Float32BufferAttribute(seed, 4));
  const m = new ShaderMaterial({
    uniforms: { ...G, uPR: { value: 1 } },
    vertexShader: /* glsl */ `
      attribute vec4 aSeed; uniform float uTime, uPR, uStill; varying float vA; varying vec3 vW;
      void main(){
        float H = aSeed.z;
        float t = fract(aSeed.x + uTime * (0.025 + aSeed.y * 0.03));
        vec3 p = position;
        p.y += t * t * H;                                // accelerating upward "fall"
        p.x += sin(t * 6.0 + aSeed.w * 30.0) * 2.0 * t;
        p.z += cos(t * 5.0 + aSeed.w * 20.0) * 2.0 * t;
        vW = p;
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_PointSize = min(uPR * (0.6 + aSeed.w * 1.4) * (380.0 / -mv.z), 6.0 * uPR);
        gl_Position = projectionMatrix * mv;
        vA = smoothstep(0.0, 0.1, t) * smoothstep(1.0, 0.6, t) * (1.0 + uStill);
      }`,
    fragmentShader: /* glsl */ `
      varying float vA; varying vec3 vW;
      ${FOG_PARS}
      void main(){ float r = length(gl_PointCoord - 0.5); float a = smoothstep(0.5, 0.0, r);
        vec3 dd = vW - cameraPosition; float f = 1.0 - exp(-pow(uFogDensity*length(dd)*0.8, 2.0));
        gl_FragColor = vec4(vec3(1.0, 0.82, 0.6) * a * vA * 1.6 * (1.0 - f), 1.0); }`,
    transparent: true, depthWrite: false, blending: AdditiveBlending,
  });
  const pts = new Points(g, m);
  pts.frustumCulled = false;
  pts.userData.setPR = (pr) => (m.uniforms.uPR.value = pr);
  return pts;
}

// Distant constellation of floating mountains — the silhouettes that give the
// world its scale. Returns group + fall sources.
export function createMonoliths(quality) {
  const group = new Group();
  const rng = mulberry32(99);
  const mat = rockMaterial({ key: 'mono' });
  const geos = [rockGeometry(11), rockGeometry(23, { flatTop: 0.12, spike: 2.6 }), rockGeometry(37, { flatTop: 0.3, spike: 1.5, rough: 0.45, dome: 0.6 })];
  const falls = [];
  const specs = [
    // [angle(deg, 0 = -Z), distance, size, altitude]
    [-42, 1100, 90, 260], [46, 1500, 190, 420], [68, 700, 45, 150], [92, 2000, 300, 620], [120, 1050, 90, 230],
    [152, 1500, 170, 380], [188, 900, 70, 210], [222, 1800, 260, 560], [258, 1150, 110, 300], [295, 760, 40, 140],
    [322, 1400, 140, 330], [-68, 620, 32, 95], [2, 2600, 140, 820], [328, 2300, 260, 640], [30, 900, 26, 300], [-24, 1700, 55, 470],
  ];
  specs.forEach(([deg, d, s, alt], i) => {
    const a = (deg * Math.PI) / 180;
    const m = new Mesh(geos[i % 3], mat);
    m.position.set(Math.sin(a) * d, alt, -Math.cos(a) * d);
    s *= 0.7;
    m.scale.set(s, s * (0.8 + rng() * 0.5), s * (0.75 + rng() * 0.4));
    m.rotation.z = (rng() - 0.5) * 0.12;
    m.rotation.y = rng() * Math.PI * 2;
    m.userData.bob = rng() * 10;
    m.userData.baseY = alt;
    group.add(m);
    if (i % 2 === 0) falls.push({ x: m.position.x, y: alt + s * 0.2, z: m.position.z, r: s, h: 500 + s * 2 });
  });
  group.userData.update = (t) => {
    group.children.forEach((m, i) => { m.position.y = m.userData.baseY + Math.sin(t * 0.05 + m.userData.bob) * 6; m.rotation.y += 0.00004 * (i % 2 ? 1 : -1); });
  };
  const fallPts = upwardFalls(falls, quality);
  group.add(fallPts);
  group.userData.falls = fallPts;
  return group;
}

// The island of the Threshold + the stair of stones that only exists for the still.
export function createIslandAndStair(center, islandTop, quality) {
  const group = new Group();
  const mat = rockMaterial({ key: 'island', veinColor: 0xffc890, mossColor: 0x2a8f80 });
  const island = new Mesh(rockGeometry(71, { flatTop: 0.16, spike: 1.4, rough: 0.22, topSquash: 0.01, dome: 0.5 }), mat);
  const R = 26;
  island.scale.set(R, R * 0.6, R);
  island.position.set(center.x, islandTop - 0.16 * R * 0.6 - 0.05, center.z);
  group.add(island);

  // stair: a spiral of floating stones around the island's axis
  const stoneGeo = rockGeometry(5, { detail: 3, flatTop: 0.15, spike: 1.6, rough: 0.25, topSquash: 0.02, dome: 0.6 });
  const stoneMat = rockMaterial({ key: 'stone', veinColor: 0x9fe8ff, mossColor: 0xffd0a0 });
  stoneMat.transparent = false;
  const N = 30;
  const stones = [];
  const inst = new InstancedMesh(stoneGeo, stoneMat, N);
  const o = new Object3D();
  const spiralR = R + 9;
  const startAng = Math.PI * 0.62; // first stone faces the open sea / the player's approach
  for (let i = 0; i < N; i++) {
    const t = i / (N - 1);
    const a = startAng - t * Math.PI * 1.7;
    const top = 0.9 + t * (islandTop - 0.6);
    const r = spiralR - t * t * 11;
    stones.push({ x: center.x + Math.cos(a) * r, z: center.z + Math.sin(a) * r, top, r: 3.0, mat: 0, i });
  }
  inst.userData.stones = stones;
  inst.instanceMatrix.setUsage(35048); // DynamicDrawUsage
  inst.frustumCulled = false;
  group.add(inst);

  // gather factor drives emissive & visibility per stone through matrices
  const sync = (t) => {
    for (const s of stones) {
      const m = s.mat;
      const vis = Math.min(1, m * 1.4);
      const scale = 2.9 * (0.05 + 0.95 * vis);
      o.position.set(s.x, s.top - 0.15 * scale * 0.8 - 0.03 + Math.sin(t * 0.7 + s.i) * 0.05 * vis - (1 - vis) * 3, s.z);
      o.rotation.set(0, s.i * 1.7 + (1 - vis) * 2.0, 0);
      o.scale.set(scale, scale * 0.8, scale);
      o.updateMatrix();
      inst.setMatrixAt(s.i, o.matrix);
    }
    inst.instanceMatrix.needsUpdate = true;
  };
  sync(0);

  // luminous grass on the island's crown
  const blade = new PlaneGeometry(0.035, 1, 1, 4); blade.translate(0, 0.5, 0);
  const nBlades = Math.floor(5000 * quality.particles);
  const grassMat = new ShaderMaterial({
    uniforms: { ...G },
    vertexShader: /* glsl */ `
      uniform float uTime, uBreath; uniform vec3 uPlayer; varying float vH; varying vec3 vW; varying float vR;
      ${NOISE}
      void main(){
        vec3 p = position; vH = uv.y;
        vec4 w = instanceMatrix * vec4(p, 1.0);
        float s = sin(uTime * 1.2 + w.x * 0.4 + w.z * 0.3) * 0.25 + (vnoise(vec3(w.xz*0.1, uTime*0.2))-0.5)*0.8;
        vec2 away = w.xz - uPlayer.xz; float d = length(away);
        w.xz += normalize(away + 1e-3) * smoothstep(2.5, 0.0, d) * 0.6 * vH;
        w.x += s * vH * vH; w.z += s * 0.6 * vH * vH;
        vW = (modelMatrix * w).xyz; vR = hash12(instanceMatrix[3].xz);
        gl_Position = projectionMatrix * viewMatrix * modelMatrix * w;
      }`,
    fragmentShader: /* glsl */ `
      uniform float uTime, uBreath, uStill; varying float vH; varying vec3 vW; varying float vR;
      ${FOG_PARS}
      void main(){
        vec3 base = vec3(0.02, 0.03, 0.05);
        vec3 tip = mix(vec3(0.3, 1.0, 0.85), vec3(1.0, 0.75, 0.45), vR);
        vec3 c = mix(base, tip * (0.45 + uStill * 0.5 + 0.25*sin(uTime*2.0 + vR*30.0)), pow(vH, 4.0));
        gl_FragColor = vec4(applyFog(c, vW), 1.0);
      }`,
    side: DoubleSide,
  });
  const grass = new InstancedMesh(blade, grassMat, nBlades);
  const rng = mulberry32(3);
  for (let i = 0; i < nBlades; i++) {
    const a = rng() * Math.PI * 2, r = Math.sqrt(rng()) * (R * 0.78);
    o.position.set(center.x + Math.cos(a) * r, islandTop, center.z + Math.sin(a) * r);
    o.rotation.set((rng() - 0.5) * 0.4, rng() * Math.PI, (rng() - 0.5) * 0.4);
    const h = 0.25 + rng() * rng() * 0.9;
    o.scale.set(1, h, 1);
    o.updateMatrix();
    grass.setMatrixAt(i, o.matrix);
  }
  grass.frustumCulled = false;
  group.add(grass);

  const falls = upwardFalls([{ x: center.x, y: islandTop - 14, z: center.z, r: R * 0.5, h: 400 }], { particles: quality.particles * 0.5 });
  group.add(falls);

  group.userData = { stones, sync, island, R, islandTop, center, stoneMat, falls };
  return group;
}
