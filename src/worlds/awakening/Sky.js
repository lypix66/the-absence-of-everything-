// The sky of the Awakening: a slow nebula at perpetual dusk, and the Iris —
// a colossal eye of concentric rings low over the horizon, closed at first.
import { Mesh, SphereGeometry, ShaderMaterial, BackSide, Group, PlaneGeometry, TorusGeometry, AdditiveBlending, Vector3, Color, DoubleSide } from 'three';
import { G, NOISE } from '../../render/glsl.js';

export function createSky() {
  const mat = new ShaderMaterial({
    uniforms: { ...G, uZenith: { value: new Color(0x04020c) }, uMid: { value: new Color(0x1a0c38) }, uHorizon: { value: new Color(0xd88a78) }, uOpp: { value: new Color(0x1a6c7a) } },
    vertexShader: /* glsl */ `varying vec3 vDir; void main(){ vDir = normalize(position); vec4 p = projectionMatrix * modelViewMatrix * vec4(position,1.0); gl_Position = p.xyww; }`,
    fragmentShader: /* glsl */ `
      uniform float uTime, uStill, uFlow, uIris, uBreath; uniform vec3 uSunDir, uZenith, uMid, uHorizon, uOpp, uFogColor;
      varying vec3 vDir;
      ${NOISE}
      void main(){
        vec3 d = normalize(vDir);
        float h = d.y;
        float sunD = max(dot(d, uSunDir), 0.0);
        // ---- base gradient ----
        float hp = max(h, 0.0);
        vec3 col = mix(uMid, uZenith, smoothstep(0.05, 0.75, hp));
        float side = dot(normalize(d.xz + 1e-4), normalize(uSunDir.xz))*0.5 + 0.5;
        vec3 hor = mix(uOpp*0.8, uHorizon, pow(side, 2.2));
        col = mix(col, hor, exp(-hp * 7.0) * 0.95);
        // ---- the sky flows down over the horizon (transition) ----
        vec3 p = d * 2.2;
        p.y += uTime * 0.004 + uFlow * uTime * 0.05;
        p.xz *= 1.0 + uFlow * 0.6 * (1.0 - hp);
        // ---- domain-warped nebula along a tilted galactic band ----
        float band = exp(-pow(dot(d, normalize(vec3(0.35, 0.82, 0.45))) * 2.4, 2.0));
        vec3 q = vec3(fbm(p + vec3(0.0, uTime*0.002, 0.0)), fbm(p + vec3(5.2, 1.3, 2.8)), fbm(p + vec3(1.7, 9.2, 4.1)));
        float n = fbm(p * 1.4 + q * 2.4);
        float n2 = fbm(p * 3.1 - q * 1.3 + 7.0);
        vec3 neb = mix(vec3(0.62, 0.12, 0.42), vec3(0.08, 0.62, 0.66), smoothstep(0.35, 0.7, q.x));
        neb = mix(neb, vec3(0.95, 0.55, 0.3), smoothstep(0.55, 0.8, n2) * 0.6);
        float dens = smoothstep(0.38, 0.85, n) * (0.25 + band * 1.1);
        // dark dust lanes
        float dust = smoothstep(0.45, 0.7, fbm(p * 2.5 + q * 3.0 + 3.0));
        col += neb * dens * (0.9 + uStill * 0.6) * (1.0 - dust * 0.75) * smoothstep(-0.05, 0.25, h);
        col *= 1.0 - dust * band * 0.4;
        // ---- stars ----
        vec3 sp = d * 380.0;
        vec3 cell = floor(sp); vec3 f = fract(sp) - 0.5;
        float rnd = hash13(cell);
        float star = smoothstep(0.08, 0.0, length(f + (hash33(cell) - 0.5) * 0.6)) * step(0.985, rnd);
        float tw = 0.6 + 0.4 * sin(uTime * (1.5 + rnd * 4.0) + rnd * 60.0);
        vec3 sc = mix(vec3(0.7, 0.8, 1.0), vec3(1.0, 0.8, 0.6), hash13(cell + 3.1));
        col += sc * star * tw * (2.5 + band * 4.0) * (1.0 + uStill * 1.8) * smoothstep(0.0, 0.2, h);
        // sparse bright stars
        vec3 sp2 = d * 90.0; vec3 c2 = floor(sp2); vec3 f2 = fract(sp2) - 0.5;
        float big = smoothstep(0.05, 0.0, length(f2)) * step(0.996, hash13(c2));
        col += vec3(1.0, 0.92, 0.85) * big * 9.0 * smoothstep(0.0, 0.2, h);
        // ---- the Iris' radiance ----
        col += uHorizon * pow(sunD, 5.0) * (0.3 + uIris * 0.6);
        col += vec3(1.0, 0.8, 0.65) * pow(sunD, 40.0) * (0.35 + uIris * 3.0);
        col *= 1.0 + uBreath * 0.04;
        // below horizon (only seen at grazing angles): fog colour
        col = mix(col, mix(uFogColor, uHorizon * 0.6, pow(sunD, 3.0)), smoothstep(0.0, -0.04, h));
        gl_FragColor = vec4(col, 1.0);
      }`,
    side: BackSide, depthWrite: false, depthTest: true,
  });
  const sky = new Mesh(new SphereGeometry(5000, 64, 32), mat);
  sky.frustumCulled = false;
  sky.renderOrder = -10;
  sky.userData.update = (cam) => sky.position.copy(cam.position);
  return sky;
}

// The Iris: concentric segmented rings + halo + a pupil that slowly opens.
export function createIris() {
  const group = new Group();
  const dist = 3200;
  const radius = 330;
  const ringMat = (color, seg, speed, phase) => new ShaderMaterial({
    uniforms: { ...G, uColor: { value: new Color(color) }, uSeg: { value: seg }, uSpeed: { value: speed }, uPhase: { value: phase } },
    vertexShader: /* glsl */ `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
    fragmentShader: /* glsl */ `
      uniform vec3 uColor; uniform float uSeg, uSpeed, uPhase, uTime, uIris, uBreath; varying vec2 vUv;
      void main(){
        float a = fract(vUv.x * uSeg + uTime * uSpeed + uPhase);
        float gap = smoothstep(0.0, 0.04, a) * smoothstep(1.0, 0.82 - uIris*0.3, a);
        float pulse = 0.8 + 0.2 * sin(uTime * 0.6 + uPhase * 12.0) + uBreath*0.1;
        gl_FragColor = vec4(uColor * gap * pulse * (1.1 + uIris * 2.4), 1.0);
      }`,
    blending: AdditiveBlending, transparent: true, depthWrite: false, side: DoubleSide, fog: false,
  });
  const rings = [];
  const specs = [
    [1.0, 0.03, 0xffd2a8, 48, 0.004, 0.0],
    [0.86, 0.016, 0xff9fb8, 96, -0.006, 0.3],
    [0.74, 0.04, 0xfff0d8, 12, 0.002, 0.6],
    [0.62, 0.014, 0x9fe8ff, 160, 0.009, 0.1],
    [0.5, 0.025, 0xffc890, 24, -0.003, 0.8],
    [1.22, 0.009, 0xc8b8ff, 220, 0.001, 0.5],
  ];
  for (const [r, t, c, seg, sp, ph] of specs) {
    const m = new Mesh(new TorusGeometry(radius * r, radius * t, 6, 256), ringMat(c, seg, sp, ph));
    m.userData.baseRot = [Math.random() * 0.4 - 0.2, Math.random() * 0.4 - 0.2];
    m.userData.speed = (Math.random() * 0.5 + 0.2) * (Math.random() < 0.5 ? -1 : 1);
    m.frustumCulled = false;
    rings.push(m); group.add(m);
  }
  // halo + pupil on a camera-facing plane
  const haloMat = new ShaderMaterial({
    uniforms: { ...G },
    vertexShader: /* glsl */ `varying vec2 vUv; void main(){ vUv = uv*2.0-1.0; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
    fragmentShader: /* glsl */ `
      uniform float uTime, uIris, uBreath; varying vec2 vUv;
      ${NOISE}
      void main(){
        float r = length(vUv); float a = atan(vUv.y, vUv.x);
        float halo = exp(-r * 4.0) * 0.45 + exp(-r * 14.0) * 0.5;
        // radial filaments, like an iris' stroma
        float fil = fbm3o(vec3(a * 6.0, r * 3.0 - uTime * 0.02, uTime*0.01));
        float stroma = smoothstep(0.18, 0.42, r) * smoothstep(0.46, 0.3, r) * (0.4 + fil * 1.6);
        float pupilR = mix(0.13, 0.34, uIris);
        float pupil = smoothstep(pupilR, pupilR - 0.02, r);
        vec3 col = vec3(1.0, 0.72, 0.55) * halo * 0.9 + vec3(1.0, 0.8, 0.65) * stroma * 0.7;
        // pupil: closed = dark eclipse with burning rim; opening reveals white light
        float rim = exp(-abs(r - pupilR) * 120.0) * 2.6;
        col = mix(col, mix(vec3(0.01, 0.0, 0.02), vec3(4.0, 3.6, 3.3), smoothstep(0.55, 1.0, uIris)), pupil);
        col += vec3(1.0, 0.75, 0.5) * rim * (0.7 + 0.3 * sin(uTime * 0.7));
        col *= 1.0 + uBreath * 0.05;
        float alpha = smoothstep(1.0, 0.6, r);
        gl_FragColor = vec4(col * alpha, 1.0);
      }`,
    blending: AdditiveBlending, transparent: true, depthWrite: false, fog: false,
  });
  // the pupil must occlude the sky behind it when closed: draw a dark disc first
  const occMat = new ShaderMaterial({
    uniforms: { ...G },
    vertexShader: /* glsl */ `varying vec2 vUv; void main(){ vUv = uv*2.0-1.0; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
    fragmentShader: /* glsl */ `uniform float uIris; varying vec2 vUv; void main(){ float r = length(vUv); float pr = mix(0.13,0.34,uIris); if (r > pr) discard; gl_FragColor = vec4(vec3(0.003,0.0,0.008), 1.0); }`,
    depthWrite: false, fog: false,
  });
  const occ = new Mesh(new PlaneGeometry(radius * 2.6, radius * 2.6), occMat);
  const halo = new Mesh(new PlaneGeometry(radius * 2.6, radius * 2.6), haloMat);
  occ.renderOrder = -5; halo.renderOrder = -4;
  occ.frustumCulled = halo.frustumCulled = false;
  group.add(occ, halo);
  rings.forEach((r) => (r.renderOrder = -3));

  const tmp = new Vector3();
  group.userData.update = (cam, t) => {
    group.position.copy(cam.position).addScaledVector(G.uSunDir.value, dist);
    halo.lookAt(cam.position); occ.lookAt(cam.position);
    occ.position.set(0, 0, 0); halo.position.set(0, 0, 0);
    tmp.copy(cam.position);
    rings.forEach((m, i) => {
      m.lookAt(tmp);
      m.rotateX(m.userData.baseRot[0] + Math.sin(t * 0.03 * m.userData.speed + i) * 0.25 * (1 - G.uIris.value * 0.8));
      m.rotateY(m.userData.baseRot[1] + Math.cos(t * 0.025 * m.userData.speed + i * 2.0) * 0.25 * (1 - G.uIris.value * 0.8));
      m.rotateZ(t * 0.01 * m.userData.speed);
      const s = 1 + G.uIris.value * (0.15 + i * 0.05);
      m.scale.setScalar(s);
    });
  };
  return group;
}
