// Ambient life: motes of light that gather around the still player, sky
// jellyfish drifting through the air, and layered mist over the mirror.
import {
  BufferGeometry, Float32BufferAttribute, Points, ShaderMaterial, AdditiveBlending, SphereGeometry, InstancedMesh,
  Object3D, Vector3, Mesh, PlaneGeometry, Group, DoubleSide,
} from 'three';
import { mulberry32 } from '../../core/noise.js';
import { G, NOISE, FOG_PARS } from '../../render/glsl.js';

export function createMotes(quality) {
  const n = Math.floor(2600 * quality.particles);
  const rng = mulberry32(8);
  const pos = [], seed = [];
  for (let i = 0; i < n; i++) { pos.push(rng() * 120 - 60, rng() * 40, rng() * 120 - 60); seed.push(rng(), rng(), rng(), rng()); }
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(pos, 3));
  g.setAttribute('aSeed', new Float32BufferAttribute(seed, 4));
  const m = new ShaderMaterial({
    uniforms: { ...G, uPR: { value: 1 }, uGatherPt: { value: new Vector3() } },
    vertexShader: /* glsl */ `
      attribute vec4 aSeed; uniform float uTime, uStill, uPR, uBreath; uniform vec3 uPlayer; varying float vA; varying vec3 vC;
      ${NOISE}
      void main(){
        // a box of motes wrapped around the camera so they are always near
        vec3 p = position;
        p += vec3(sin(uTime*0.07 + aSeed.x*40.0), uTime*0.15*(aSeed.y-0.3), cos(uTime*0.06 + aSeed.z*40.0)) * 6.0;
        vec3 c = cameraPosition;
        p.xz = mod(p.xz - c.xz + 60.0, 120.0) - 60.0 + c.xz;
        p.y = mod(p.y - c.y + 8.0, 40.0) - 8.0 + c.y;
        p.y = max(p.y, 0.2);
        // stillness: motes slowly orbit and converge towards the player
        vec3 toP = (uPlayer + vec3(0.0, 1.6, 0.0)) - p;
        float d = length(toP);
        float pull = uStill * smoothstep(40.0, 4.0, d);
        float ang = uTime * 0.3 * (0.5 + aSeed.w);
        vec3 orbit = normalize(cross(toP, vec3(0.0, 1.0, 0.0)) + 1e-4);
        p += toP * pull * 0.55 + orbit * pull * 3.0 * sin(ang);
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_PointSize = min(uPR * (0.6 + aSeed.w * 1.4) * (70.0 / -mv.z), 5.0 * uPR);
        gl_Position = projectionMatrix * mv;
        float tw = 0.5 + 0.5 * sin(uTime * (1.0 + aSeed.x * 3.0) + aSeed.y * 50.0);
        vA = tw * smoothstep(60.0, 20.0, length(p.xz - c.xz)) * (0.6 + uStill * 1.4 + uBreath*0.15);
        vC = mix(vec3(1.0, 0.85, 0.6), vec3(0.6, 0.95, 1.0), aSeed.z);
      }`,
    fragmentShader: /* glsl */ `varying float vA; varying vec3 vC;
      void main(){ float r = length(gl_PointCoord - 0.5); float a = smoothstep(0.5, 0.0, r); gl_FragColor = vec4(vC * a * a * vA * 1.4, 1.0); }`,
    transparent: true, depthWrite: false, blending: AdditiveBlending,
  });
  const pts = new Points(g, m);
  pts.frustumCulled = false;
  pts.userData.setPR = (pr) => (m.uniforms.uPR.value = pr);
  return pts;
}

// Sky jellyfish: translucent pulsing bells with trailing luminous filaments.
export function createJellies(count = 16) {
  const group = new Group();
  const rng = mulberry32(31);
  const bell = new SphereGeometry(1, 32, 16, 0, Math.PI * 2, 0, Math.PI * 0.55);
  const bellMat = new ShaderMaterial({
    uniforms: { ...G },
    vertexShader: /* glsl */ `
      uniform float uTime; varying vec3 vN; varying vec3 vV; varying float vY; varying float vPh; varying vec3 vW;
      void main(){
        vec3 p = position;
        float ph = instanceMatrix[3].x * 0.13 + instanceMatrix[3].z * 0.07;
        float pulse = sin(uTime * 1.3 + ph);
        float rim = 1.0 - p.y;
        p.xz *= 1.0 + pulse * 0.12 * rim;
        p.y *= 1.0 - pulse * 0.08;
        p.xz *= 1.0 + 0.05 * sin(atan(p.z, p.x) * 8.0 + uTime * 2.0) * rim;
        vec4 w = modelMatrix * instanceMatrix * vec4(p, 1.0);
        vN = normalize(mat3(modelMatrix * instanceMatrix) * normal);
        vV = normalize(cameraPosition - w.xyz); vY = position.y; vPh = ph; vW = w.xyz;
        gl_Position = projectionMatrix * viewMatrix * w;
      }`,
    fragmentShader: /* glsl */ `
      uniform float uTime, uStill; varying vec3 vN; varying vec3 vV; varying float vY; varying float vPh; varying vec3 vW;
      ${NOISE}
      ${FOG_PARS}
      void main(){
        float ct = abs(dot(vN, vV));
        float fres = pow(1.0 - ct, 2.0);
        vec3 iri = iridescence(ct, vPh + uTime*0.05);
        float bands = pow(0.5 + 0.5 * sin(vY * 14.0 - uTime * 2.0 + vPh), 2.0);
        float rimGlow = smoothstep(0.25, 0.0, vY);
        vec3 c = (iri * fres * 0.9 + vec3(0.5, 0.9, 1.0) * bands * 0.12 + vec3(0.6, 0.9, 1.0) * rimGlow * 0.8 + vec3(1.0,0.5,0.8) * smoothstep(0.85, 1.0, vY) * 0.6) * (0.7 + uStill*0.5);
        vec3 dd = vW - cameraPosition; float f = 1.0 - exp(-pow(uFogDensity*length(dd), 2.0));
        gl_FragColor = vec4(c * (1.0 - f), 1.0);
      }`,
    transparent: true, depthWrite: false, blending: AdditiveBlending, side: DoubleSide,
  });
  const inst = new InstancedMesh(bell, bellMat, count);
  inst.frustumCulled = false;
  group.add(inst);
  const jellies = [];
  for (let i = 0; i < count; i++) {
    const a = rng() * Math.PI * 2, r = 40 + rng() * 260;
    jellies.push({ c: new Vector3(Math.cos(a) * r - 20, 10 + rng() * 45, Math.sin(a) * r - 130), s: 2.0 + rng() * 5.0, ph: rng() * 10, sp: 0.02 + rng() * 0.03, rad: 10 + rng() * 30, p: new Vector3() });
  }
  // tentacles: points strung below each bell, positions computed in shader from uniforms
  const per = 260;
  const tpos = [], tseed = [];
  for (let i = 0; i < count; i++) for (let k = 0; k < per; k++) { tpos.push(0, 0, 0); tseed.push(i, k / per, rng(), Math.floor(rng() * 7)); }
  const tg = new BufferGeometry();
  tg.setAttribute('position', new Float32BufferAttribute(tpos, 3));
  tg.setAttribute('aSeed', new Float32BufferAttribute(tseed, 4));
  const centers = jellies.map(() => new Vector3());
  const tMat = new ShaderMaterial({
    uniforms: { ...G, uC: { value: centers }, uS: { value: jellies.map((j) => j.s) }, uPR: { value: 1 } },
    vertexShader: /* glsl */ `
      attribute vec4 aSeed; uniform vec3 uC[${count}]; uniform float uS[${count}]; uniform float uTime, uPR; varying float vA; varying vec3 vW;
      void main(){
        int i = int(aSeed.x + 0.5);
        vec3 c = uC[i]; float s = uS[i];
        float t = aSeed.y;
        float a = aSeed.w / 7.0 * 6.283;
        vec3 p = c + vec3(cos(a), 0.0, sin(a)) * s * 0.7 * (1.0 - t * 0.5);
        p.y -= t * s * 7.0;
        p.x += sin(uTime * 0.9 + t * 8.0 + a) * t * s * 0.9;
        p.z += cos(uTime * 0.8 + t * 7.0 + a) * t * s * 0.9;
        vW = p;
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_PointSize = uPR * (1.0 - t * 0.7) * s * (40.0 / -mv.z);
        gl_Position = projectionMatrix * mv;
        vA = (1.0 - t) * (0.5 + 0.5 * sin(t * 40.0 - uTime * 4.0));
      }`,
    fragmentShader: /* glsl */ `varying float vA; varying vec3 vW;
      ${FOG_PARS}
      void main(){ float r = length(gl_PointCoord - 0.5); float a = smoothstep(0.5, 0.0, r);
        vec3 dd = vW - cameraPosition; float f = 1.0 - exp(-pow(uFogDensity*length(dd), 2.0));
        gl_FragColor = vec4(vec3(0.5, 0.9, 1.0) * a * vA * 1.6 * (1.0 - f), 1.0); }`,
    transparent: true, depthWrite: false, blending: AdditiveBlending,
  });
  const tent = new Points(tg, tMat);
  tent.frustumCulled = false;
  group.add(tent);
  const o = new Object3D();
  group.userData.update = (t) => {
    jellies.forEach((j, i) => {
      const k = t * j.sp + j.ph;
      j.p.set(j.c.x + Math.cos(k) * j.rad, j.c.y + Math.sin(t * 0.25 + j.ph) * 3 + Math.sin(k * 0.7) * 4, j.c.z + Math.sin(k * 1.1) * j.rad);
      centers[i].copy(j.p);
      o.position.copy(j.p); o.scale.setScalar(j.s); o.rotation.set(Math.sin(t * 0.2 + j.ph) * 0.15, 0, Math.cos(t * 0.17 + j.ph) * 0.15);
      o.updateMatrix(); inst.setMatrixAt(i, o.matrix);
    });
    inst.instanceMatrix.needsUpdate = true;
  };
  group.userData.setPR = (pr) => (tMat.uniforms.uPR.value = pr);
  return group;
}

// Layered mist sheets: cheap volumetric impression, fading near the camera.
export function createMist() {
  const group = new Group();
  const layers = [[0.5, 0.16, 0.012], [2.5, 0.1, 0.008], [7, 0.06, 0.005], [16, 0.04, 0.003]];
  for (const [y, a, sc] of layers) {
    const m = new ShaderMaterial({
      uniforms: { ...G, uA: { value: a }, uSc: { value: sc }, uY: { value: y } },
      vertexShader: /* glsl */ `varying vec3 vW; void main(){ vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
      fragmentShader: /* glsl */ `
        uniform float uTime, uA, uSc, uY, uStill, uFlow; uniform vec3 uFogColor, uFogSun, uSunDir; varying vec3 vW;
        ${NOISE}
        void main(){
          vec2 p = vW.xz * uSc;
          float n = fbm(vec3(p + vec2(uTime*0.01, uTime*0.006), uTime*0.02 + uY));
          n = smoothstep(0.42, 0.85, n);
          float d = length(vW - cameraPosition);
          float near = smoothstep(20.0, 120.0, d) * smoothstep(3000.0, 900.0, d);
          vec3 v = normalize(vW - cameraPosition);
          float sun = pow(max(dot(v, uSunDir), 0.0), 4.0);
          vec3 c = mix(uFogColor * 1.3, uFogSun * 1.1, sun);
          float a = n * uA * near * (1.0 - uStill * 0.4);
          gl_FragColor = vec4(c, a);
        }`,
      transparent: true, depthWrite: false, side: DoubleSide,
    });
    const plane = new Mesh(new PlaneGeometry(6000, 6000, 1, 1), m);
    plane.rotation.x = -Math.PI / 2; plane.position.y = y;
    plane.renderOrder = 2;
    group.add(plane);
  }
  group.userData.update = (cam) => { group.position.x = cam.position.x; group.position.z = cam.position.z; };
  return group;
}
