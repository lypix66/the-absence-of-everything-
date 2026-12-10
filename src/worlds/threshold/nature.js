// Living details of the city: bioluminescent flowers, luminous grass,
// waterfalls, floating islets with ruins. Instanced or merged; one draw call
// per family.
import {
  InstancedMesh, PlaneGeometry, ShaderMaterial, Object3D, Color, InstancedBufferAttribute, DoubleSide, AdditiveBlending,
  BufferGeometry, Float32BufferAttribute, Mesh, Points, Vector3, Matrix4,
} from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { G, NOISE, FOG_PARS } from '../../render/glsl.js';

// Flowers: two crossed petal cards with a cut-out 5-petal corolla, emissive.
export function createFlowers(list, quality) {
  const n = Math.floor(list.length * Math.min(1, 0.5 + quality.particles * 0.6));
  if (!n) return null;
  const a = new PlaneGeometry(0.34, 0.34); a.rotateX(-Math.PI / 2 + 0.35); a.translate(0, 0.16, 0);
  const b = new PlaneGeometry(0.06, 0.2); b.translate(0, 0.08, 0);
  const geo = mergeGeometries([a, b], false);
  const kind = new Float32Array(geo.attributes.position.count);
  for (let i = 4; i < kind.length; i++) kind[i] = 1; // stem vertices
  geo.setAttribute('aKind', new Float32BufferAttribute(kind, 1));
  const mat = new ShaderMaterial({
    uniforms: { ...G },
    side: DoubleSide,
    vertexShader: /* glsl */`
      attribute float aKind; attribute vec2 aHue;
      uniform float uTime; uniform vec3 uPlayer; uniform float uBreath;
      varying vec2 vUv; varying float vKind; varying vec2 vHue; varying vec3 vW;
      void main(){
        vUv = uv; vKind = aKind; vHue = aHue;
        vec4 w = modelMatrix * instanceMatrix * vec4(position, 1.0);
        float d = length(w.xz - uPlayer.xz);
        // flowers open slightly as you come near, and sway
        w.x += sin(uTime * 1.3 + w.z * 2.0) * 0.02 * position.y * 5.0;
        w.y += (1.0 - aKind) * 0.04 * exp(-d * d / 20.0);
        vW = w.xyz;
        gl_Position = projectionMatrix * viewMatrix * w;
      }`,
    fragmentShader: /* glsl */`
      uniform float uTime; uniform float uBreath; uniform vec3 uPlayer; uniform float uWorldGlow;
      varying vec2 vUv; varying float vKind; varying vec2 vHue; varying vec3 vW;
      ${NOISE}
      ${FOG_PARS}
      void main(){
        vec3 c;
        if (vKind > 0.5) {
          if (abs(vUv.x - 0.5) > 0.22) discard;
          c = vec3(0.05, 0.25, 0.2);
        } else {
          vec2 p = vUv - 0.5; float r = length(p) * 2.0; float a = atan(p.y, p.x);
          float petal = 0.55 + 0.45 * cos(a * 5.0 + vHue.y * 6.0);
          if (r > petal) discard;
          vec3 pal = vHue.x < 0.33 ? vec3(1.0, 0.25, 0.75) : vHue.x < 0.66 ? vec3(0.3, 0.95, 1.0) : vec3(0.75, 0.45, 1.0);
          float core = smoothstep(0.35, 0.0, r);
          float d = length(vW.xz - uPlayer.xz);
          c = mix(pal * (0.6 + 0.4 * r / petal), vec3(1.0, 0.85, 0.6), core) * (1.2 + 0.6 * uBreath + 1.4 * exp(-d * d / 12.0));
        }
        gl_FragColor = vec4(applyFog(c * uWorldGlow, vW), 1.0);
      }`,
  });
  const inst = new InstancedMesh(geo, mat, n);
  const o = new Object3D();
  const hue = new Float32Array(n * 2);
  for (let i = 0; i < n; i++) {
    const f = list[i];
    o.position.copy(f.p); o.rotation.set(0, f.hue * 40, 0); o.scale.setScalar(f.s);
    o.updateMatrix(); inst.setMatrixAt(i, o.matrix);
    hue[i * 2] = f.hue; hue[i * 2 + 1] = (f.hue * 7.3) % 1;
  }
  geo.setAttribute('aHue', new InstancedBufferAttribute(hue, 2));
  inst.computeBoundingSphere();
  inst.name = 'flowers';
  return inst;
}

// Luminous grass tufts scattered on patches: [{x, y, z, r, n}]
export function createGrass(patches, quality, rng) {
  const blades = [];
  for (const pa of patches) {
    const n = Math.floor(pa.n * (0.4 + quality.particles * 0.6));
    for (let i = 0; i < n; i++) {
      const a = rng() * Math.PI * 2, r = Math.sqrt(rng()) * pa.r;
      blades.push([pa.x + Math.cos(a) * r, pa.y, pa.z + Math.sin(a) * r, 0.25 + rng() * 0.45, rng() * Math.PI, rng()]);
    }
  }
  if (!blades.length) return null;
  const pos = [], uv = [], seed = [];
  for (const [x, y, z, h, rot, s] of blades) {
    const c = Math.cos(rot) * 0.03, sn = Math.sin(rot) * 0.03;
    const bend = (s - 0.5) * 0.15;
    pos.push(x - c, y, z - sn, x + c, y, z + sn, x + bend * Math.cos(rot + 1.5), y + h, z + bend * Math.sin(rot + 1.5));
    uv.push(0, 0, 1, 0, 0.5, 1); seed.push(s, s, s);
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new Float32BufferAttribute(uv, 2));
  g.setAttribute('aSeed', new Float32BufferAttribute(seed, 1));
  const m = new ShaderMaterial({
    uniforms: { ...G }, side: DoubleSide,
    vertexShader: /* glsl */`
      attribute float aSeed; uniform float uTime; uniform vec3 uPlayer;
      varying vec2 vUv; varying float vS; varying vec3 vW;
      void main(){
        vUv = uv; vS = aSeed;
        vec3 p = position;
        float d = length(p.xz - uPlayer.xz);
        vec2 away = normalize(p.xz - uPlayer.xz + 1e-3) * exp(-d * d / 1.5) * 0.25;
        p.xz += (vec2(sin(uTime * 1.7 + p.x * 1.3 + aSeed * 6.0), cos(uTime * 1.3 + p.z)) * 0.05 + away) * uv.y;
        vW = p;
        gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
      }`,
    fragmentShader: /* glsl */`
      uniform float uBreath; uniform float uWorldGlow; uniform vec3 uPlayer;
      varying vec2 vUv; varying float vS; varying vec3 vW;
      ${NOISE}
      ${FOG_PARS}
      void main(){
        vec3 base = mix(vec3(0.02, 0.08, 0.1), vec3(0.04, 0.03, 0.08), vS);
        vec3 tip = mix(vec3(0.2, 1.0, 0.85), vec3(0.8, 0.4, 1.0), step(0.7, vS));
        float d = length(vW.xz - uPlayer.xz);
        vec3 c = mix(base, tip * (0.8 + 0.4 * uBreath + 1.2 * exp(-d * d / 6.0)), pow(vUv.y, 2.0));
        gl_FragColor = vec4(applyFog(c * uWorldGlow, vW), 1.0);
      }`,
  });
  const mesh = new Mesh(g, m); mesh.name = 'grass';
  return mesh;
}

// Waterfall: a curved ribbon falling from (x, y, z) along direction (dx, dz),
// with a scrolling foam/streak shader, plus mist points at the bottom.
export function createWaterfalls(list) {
  const geos = [];
  for (const w of list) {
    const segs = 24, cols = 6, pos = [], uv = [], idx = [];
    const side = new Vector3(-w.dz, 0, w.dx).normalize();
    for (let i = 0; i <= segs; i++) {
      const t = i / segs;
      const out = Math.sqrt(t) * w.out, down = t * t * 0 + t * w.h;
      for (let j = 0; j <= cols; j++) {
        const s = (j / cols - 0.5) * w.width * (1 + t * 0.6);
        pos.push(w.x + w.dx * out + side.x * s, w.y - down, w.z + w.dz * out + side.z * s);
        uv.push(j / cols, t);
      }
    }
    for (let i = 0; i < segs; i++) for (let j = 0; j < cols; j++) {
      const a = i * (cols + 1) + j, b = a + 1, c = a + cols + 1, d = c + 1;
      idx.push(a, c, b, b, c, d);
    }
    const g = new BufferGeometry();
    g.setAttribute('position', new Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new Float32BufferAttribute(uv, 2));
    g.setAttribute('aLen', new Float32BufferAttribute(new Float32Array(pos.length / 3).fill(w.h), 1));
    g.setIndex(idx);
    geos.push(g.toNonIndexed());
  }
  const m = new ShaderMaterial({
    uniforms: { ...G }, side: DoubleSide, transparent: true, depthWrite: false, blending: AdditiveBlending,
    vertexShader: /* glsl */`
      attribute float aLen; varying vec2 vUv; varying float vLen; varying vec3 vW;
      void main(){ vUv = uv; vLen = aLen; vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: /* glsl */`
      uniform float uTime; uniform float uWorldGlow;
      varying vec2 vUv; varying float vLen; varying vec3 vW;
      ${NOISE}
      ${FOG_PARS}
      void main(){
        float y = vUv.y * vLen;
        float streak = fbm(vec3(vUv.x * 9.0, y * 0.35 - uTime * 2.4, 0.0));
        float edge = smoothstep(0.0, 0.18, vUv.x) * smoothstep(1.0, 0.82, vUv.x);
        float a = edge * (0.25 + streak * 0.75) * (1.0 - smoothstep(0.75, 1.0, vUv.y) * 0.6);
        vec3 c = mix(vec3(0.5, 0.95, 1.0), vec3(0.95, 0.6, 1.0), vUv.y) * a * 0.55;
        gl_FragColor = vec4(applyFog(c * uWorldGlow, vW) * a, 1.0);
      }`,
  });
  const mesh = new Mesh(mergeGeometries(geos, false), m);
  mesh.name = 'waterfalls';
  mesh.renderOrder = 2;
  return mesh;
}
