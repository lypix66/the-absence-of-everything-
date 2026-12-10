// The Witness ("le Témoin") — a tall faceless figure whose body is a window
// onto the cosmos — and the Echoes, knots of light that hold what remains.
import {
  LatheGeometry, Vector2, Vector3, Mesh, ShaderMaterial, Group, SphereGeometry, BufferGeometry, Float32BufferAttribute,
  Points, AdditiveBlending, TorusKnotGeometry, CylinderGeometry, DoubleSide, Color,
} from 'three';
import { mulberry32 } from '../../core/noise.js';
import { G, NOISE, FOG_PARS } from '../../render/glsl.js';

const cosmicBody = () => new ShaderMaterial({
  uniforms: { ...G, uDissolve: { value: 0 }, uRes: { value: new Vector2(1, 1) }, uSpeak: { value: 0 } },
  vertexShader: /* glsl */ `
    uniform float uTime; varying vec3 vN; varying vec3 vW; varying vec3 vL;
    void main(){
      vec3 p = position;
      // the robe's hem undulates like something underwater
      float hem = smoothstep(1.4, 0.0, p.y);
      p.xz *= 1.0 + hem * 0.08 * sin(atan(p.z, p.x) * 5.0 + uTime * 1.1 + p.y * 3.0);
      vec4 w = modelMatrix * vec4(p, 1.0);
      vW = w.xyz; vL = position; vN = normalize(mat3(modelMatrix) * normal);
      gl_Position = projectionMatrix * viewMatrix * w;
    }`,
  fragmentShader: /* glsl */ `
    uniform float uTime, uDissolve, uSpeak, uStill; uniform vec2 uRes; varying vec3 vN; varying vec3 vW; varying vec3 vL;
    ${NOISE}
    ${FOG_PARS}
    void main(){
      // dissolve: noise threshold with a burning edge
      float dn = vnoise(vL * 3.5 + vec3(0.0, -uTime * 0.3, 0.0)) * 0.7 + vnoise(vL * 11.0) * 0.3;
      float th = uDissolve * 1.2 - 0.1;
      if (dn < th) discard;
      float edge = smoothstep(th + 0.06, th, dn) * step(0.001, uDissolve);
      vec3 V = normalize(cameraPosition - vW);
      float ct = abs(dot(normalize(vN), V));
      // inside the body: a starfield fixed in screen space (a hole in the world)
      vec2 sp = gl_FragCoord.xy / uRes.y;
      vec3 cell = vec3(floor(sp * 140.0), 0.0);
      float st = step(0.965, hash13(cell)) * smoothstep(0.45, 0.0, length(fract(sp * 140.0) - 0.5));
      float neb = fbm(vec3(sp * 3.0, uTime * 0.02));
      vec3 inner = vec3(0.01, 0.0, 0.03) + vec3(0.25, 0.05, 0.35) * pow(neb, 3.0) * 2.0 + vec3(0.9, 0.9, 1.0) * st * 1.5;
      vec3 film = mix(vec3(1.0, 0.86, 0.72), iridescence(ct, uTime * 0.03 + vL.y * 0.2), 0.35);
      vec3 rim = film * pow(1.0 - ct, 4.0) * (1.1 + uSpeak * 2.2 + uStill * 0.6);
      vec3 col = inner + rim + vec3(1.0, 0.6, 0.3) * edge * 8.0;
      // feet dissolve into the mirror as light
      float foot = smoothstep(0.5, 0.0, vL.y);
      col += vec3(0.6, 0.9, 1.0) * foot * 0.8;
      gl_FragColor = vec4(applyFog(col, vW), 1.0);
    }`,
});

export function createWitness() {
  const g = new Group();
  // robe silhouette: wide hem, narrow shoulders, long neck — elongated, not human-sized
  const prof = [
    [0.0, 0.0], [1.05, 0.0], [0.98, 0.25], [0.82, 0.9], [0.66, 1.6], [0.52, 2.2], [0.47, 2.6], [0.5, 2.85],
    [0.42, 3.0], [0.2, 3.12], [0.11, 3.22], [0.1, 3.36], [0.0, 3.4],
  ].map(([r, y]) => new Vector2(r, y));
  const bodyMat = cosmicBody();
  const body = new Mesh(new LatheGeometry(prof, 48), bodyMat);
  body.scale.set(1, 1, 0.72);
  g.add(body);
  const head = new Mesh(new SphereGeometry(0.26, 32, 24), bodyMat);
  head.scale.set(0.85, 1.35, 0.95);
  head.position.y = 3.68;
  g.add(head);
  // a thin luminous ellipse where a face would be — not eyes: a horizon
  const slitMat = new ShaderMaterial({
    uniforms: { ...G, uSpeak: bodyMat.uniforms.uSpeak, uDissolve: bodyMat.uniforms.uDissolve },
    vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
    fragmentShader: `uniform float uTime, uSpeak, uDissolve; varying vec2 vUv; void main(){ float d = abs(vUv.y - 0.5); float l = exp(-d * 60.0) * (1.2 + uSpeak * 4.0 + 0.3*sin(uTime*2.0)); gl_FragColor = vec4(vec3(1.0, 0.85, 0.7) * l * (1.0 - uDissolve), 1.0); }`,
    transparent: true, blending: AdditiveBlending, depthWrite: false,
  });
  const slit = new Mesh(new CylinderGeometry(0.235, 0.235, 0.05, 32, 1, true), slitMat);
  slit.scale.set(0.9, 1, 1.0);
  slit.position.y = 3.72;
  g.add(slit);

  // particles shed upward from the figure
  const n = 700, rng = mulberry32(2);
  const pos = [], seed = [];
  for (let i = 0; i < n; i++) { const a = rng() * 6.283; pos.push(Math.cos(a) * 0.7, rng() * 3.4, Math.sin(a) * 0.5); seed.push(rng(), rng(), rng(), 0); }
  const pg = new BufferGeometry();
  pg.setAttribute('position', new Float32BufferAttribute(pos, 3));
  pg.setAttribute('aSeed', new Float32BufferAttribute(seed, 4));
  const pm = new ShaderMaterial({
    uniforms: { ...G, uPR: { value: 1 }, uDissolve: bodyMat.uniforms.uDissolve, uSpeak: bodyMat.uniforms.uSpeak },
    vertexShader: /* glsl */ `attribute vec4 aSeed; uniform float uTime, uPR, uDissolve, uSpeak; varying float vA;
      void main(){ float t = fract(aSeed.x + uTime * (0.05 + aSeed.y * 0.05));
        vec3 p = position * (1.0 + t * 1.5); p.y += t * 6.0 + uDissolve * t * 10.0;
        p.x += sin(uTime + aSeed.z * 30.0) * t; vec4 mv = modelViewMatrix * vec4(p,1.0);
        gl_PointSize = uPR * (1.0 + aSeed.z) * (30.0 / -mv.z); gl_Position = projectionMatrix * mv;
        vA = sin(t * 3.1416) * (1.0 + uSpeak + uDissolve * 3.0); }`,
    fragmentShader: `varying float vA; void main(){ float r = length(gl_PointCoord - 0.5); gl_FragColor = vec4(vec3(1.0, 0.8, 0.6) * smoothstep(0.5, 0.0, r) * vA * 1.5, 1.0); }`,
    transparent: true, blending: AdditiveBlending, depthWrite: false,
  });
  const pts = new Points(pg, pm);
  pts.frustumCulled = false;
  g.add(pts);

  g.userData = {
    mat: bodyMat,
    uSpeak: bodyMat.uniforms.uSpeak,
    uDissolve: bodyMat.uniforms.uDissolve,
    setRes: (w, h) => bodyMat.uniforms.uRes.value.set(w, h),
    setPR: (pr) => (pm.uniforms.uPR.value = pr),
    face: (target, dt) => {
      const a = Math.atan2(target.x - g.position.x, target.z - g.position.z);
      let d = a - g.rotation.y; d = Math.atan2(Math.sin(d), Math.cos(d));
      g.rotation.y += d * (1 - Math.exp(-1.5 * dt));
    },
  };
  return g;
}

// Echo: a knot of light that holds a memory. Hidden to open eyes until revealed.
export function createEcho(color = 0xffd7a8) {
  const g = new Group();
  const mat = new ShaderMaterial({
    uniforms: { ...G, uColor: { value: new Color(color) }, uReveal: { value: 0 }, uTake: { value: 0 } },
    vertexShader: /* glsl */ `uniform float uTime, uTake; varying vec3 vN; varying vec3 vW; varying vec3 vL;
      void main(){ vec3 p = position * (1.0 + uTake * 2.5); p += normal * sin(uTime * 3.0 + position.y * 8.0) * 0.03;
        vec4 w = modelMatrix * vec4(p,1.0); vW = w.xyz; vL = position; vN = normalize(mat3(modelMatrix) * normal); gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: /* glsl */ `uniform vec3 uColor; uniform float uTime, uReveal, uTake, uEyes; varying vec3 vN; varying vec3 vW; varying vec3 vL;
      void main(){ vec3 V = normalize(cameraPosition - vW); float ct = abs(dot(normalize(vN), V));
        float flow = pow(0.5 + 0.5 * sin(vL.x * 9.0 + vL.y * 7.0 - uTime * 3.0), 3.0);
        float vis = max(uReveal, uEyes);
        // with closed eyes it burns very bright so it survives the inner darkness
        float hdr = mix(2.0, 60.0, uEyes);
        vec3 c = uColor * (0.4 + flow * 1.6 + pow(1.0 - ct, 2.0) * 2.0) * hdr * vis * (1.0 - uTake);
        gl_FragColor = vec4(c, 1.0); }`,
    transparent: true, blending: AdditiveBlending, depthWrite: false,
  });
  const knot = new Mesh(new TorusKnotGeometry(0.45, 0.07, 160, 12, 2, 5), mat);
  g.add(knot);
  // faint vertical beam once revealed so it can be found from afar
  const beamMat = new ShaderMaterial({
    uniforms: { ...G, uColor: mat.uniforms.uColor, uReveal: mat.uniforms.uReveal, uTake: mat.uniforms.uTake },
    vertexShader: `varying vec2 vUv; varying vec3 vW; void main(){ vUv = uv; vW = (modelMatrix*vec4(position,1.0)).xyz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
    fragmentShader: `uniform vec3 uColor; uniform float uReveal, uTake, uTime, uEyes; varying vec2 vUv; varying vec3 vW;
      void main(){ float e = abs(vUv.x - 0.5) * 2.0; float a = pow(1.0 - e, 3.0) * pow(1.0 - vUv.y, 1.5) * (0.6 + 0.4 * sin(vUv.y * 40.0 - uTime * 2.0));
        float d = length(vW - cameraPosition); float near = smoothstep(4.0, 30.0, d);
        gl_FragColor = vec4(uColor * a * (uReveal * 0.9 + uEyes * 6.0) * (1.0 - uTake) * near, 1.0); }`,
    transparent: true, blending: AdditiveBlending, depthWrite: false, side: DoubleSide,
  });
  const beam = new Mesh(new CylinderGeometry(0.6, 0.6, 140, 16, 1, true), beamMat);
  beam.position.y = 70;
  g.add(beam);
  g.userData = { mat, knot, uReveal: mat.uniforms.uReveal, uTake: mat.uniforms.uTake };
  return g;
}
