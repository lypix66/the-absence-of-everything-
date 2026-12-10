// Story props of the Threshold: the statue of the Temple of Memory, memory
// shards, memory scenes drawn in light, the temple's hidden light structures,
// the ghost silhouettes, the three stars of the observatory and the Entity.
import {
  Group, Mesh, Points, LineSegments, BufferGeometry, Float32BufferAttribute, LatheGeometry, SphereGeometry, OctahedronGeometry,
  TorusGeometry, CylinderGeometry, Vector2, Vector3, ShaderMaterial, AdditiveBlending, Color, IcosahedronGeometry,
} from 'three';
import { G, NOISE } from '../../render/glsl.js';

// ---------------------------------------------------------------- point clouds drawn in light
const POINT_VS = /* glsl */`
  attribute float aSeed; uniform float uTime; uniform float uShow; uniform float uPR; uniform float uSize; varying float vA; varying float vS;
  void main(){
    vec3 p = position;
    float k = clamp(uShow * 1.6 - aSeed * 0.6, 0.0, 1.0);           // points arrive one by one
    p += (vec3(fract(aSeed * 31.7), fract(aSeed * 17.3), fract(aSeed * 7.1)) - 0.5) * (1.0 - k) * 3.0;
    p += vec3(sin(uTime * 1.3 + aSeed * 40.0), cos(uTime * 1.1 + aSeed * 30.0), sin(uTime * 0.9 + aSeed * 20.0)) * 0.02;
    vec4 mv = modelViewMatrix * vec4(p, 1.0);
    vA = k * (0.6 + 0.4 * sin(uTime * 2.0 + aSeed * 60.0)); vS = aSeed;
    gl_PointSize = clamp(uSize * uPR / -mv.z, 1.0, 7.0);
    gl_Position = projectionMatrix * mv;
  }`;
const POINT_FS = /* glsl */`
  uniform vec3 uColor; uniform vec3 uColor2; varying float vA; varying float vS;
  void main(){ float d = length(gl_PointCoord - 0.5); if (d > 0.5 || vA < 0.01) discard;
    gl_FragColor = vec4(mix(uColor, uColor2, vS) * vA * smoothstep(0.5, 0.0, d) * 1.6, 1.0); }`;

export function lightPoints(positions, { color = 0x9fe8ff, color2 = 0xffc890, size = 26 } = {}) {
  const n = positions.length / 3, seed = new Float32Array(n);
  for (let i = 0; i < n; i++) seed[i] = Math.random();
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(positions, 3));
  g.setAttribute('aSeed', new Float32BufferAttribute(seed, 1));
  const m = new ShaderMaterial({
    uniforms: { uTime: G.uTime, uShow: { value: 0 }, uPR: { value: 1 }, uSize: { value: size }, uColor: { value: new Color(color) }, uColor2: { value: new Color(color2) } },
    vertexShader: POINT_VS, fragmentShader: POINT_FS, transparent: true, depthWrite: false, blending: AdditiveBlending,
  });
  const p = new Points(g, m);
  p.frustumCulled = false;
  p.userData.show = m.uniforms.uShow;
  p.userData.setPR = (pr) => (m.uniforms.uPR.value = pr);
  return p;
}

// sample points on simple shapes: ['sphere', cx, cy, cz, r, n] ['cone', cx, cy, cz, r0, r1, h, n] ['line', ax..bz, n]
export function sampleShapes(shapes) {
  const out = [];
  for (const s of shapes) {
    const [kind] = s;
    if (kind === 'sphere') { const [, x, y, z, r, n] = s; for (let i = 0; i < n; i++) { const u = Math.random() * 2 - 1, a = Math.random() * 6.283, q = Math.sqrt(1 - u * u); out.push(x + q * Math.cos(a) * r, y + u * r, z + q * Math.sin(a) * r); } }
    if (kind === 'cone') { const [, x, y, z, r0, r1, h, n] = s; for (let i = 0; i < n; i++) { const t = Math.random(), r = r0 + (r1 - r0) * t, a = Math.random() * 6.283; out.push(x + Math.cos(a) * r, y + t * h, z + Math.sin(a) * r); } }
    if (kind === 'line') { const [, ax, ay, az, bx, by, bz, n] = s; for (let i = 0; i < n; i++) { const t = Math.random(); out.push(ax + (bx - ax) * t + (Math.random() - 0.5) * 0.03, ay + (by - ay) * t, az + (bz - az) * t + (Math.random() - 0.5) * 0.03); } }
    if (kind === 'box') { const [, x, y, z, w, h, d, n] = s; for (let i = 0; i < n; i++) { const f = Math.floor(Math.random() * 3); const p = [Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5]; p[f] = Math.sign(p[f]) * 0.5; out.push(x + p[0] * w, y + p[1] * h, z + p[2] * d); } }
  }
  return new Float32Array(out);
}

// a robed figure in points, standing at the origin, facing +z. scale 1 = 1.75 m
export function figureShapes(x, z, { s = 1, sit = false, arm = 0, y = 0 } = {}) {
  const k = s, base = y + (sit ? 0.45 * k : 0);
  const sh = [
    ['cone', x, base, z, 0.34 * k, 0.17 * k, (sit ? 0.85 : 1.42) * k, Math.round(260 * k)],
    ['sphere', x, base + (sit ? 1.05 : 1.6) * k, z, 0.15 * k, Math.round(90 * k)],
  ];
  if (sit) sh.push(['line', x - 0.15 * k, base + 0.1, z, x - 0.15 * k, base + 0.1, z + 0.5 * k, 30], ['line', x + 0.15 * k, base + 0.1, z, x + 0.15 * k, base + 0.1, z + 0.5 * k, 30], ['line', x - 0.15 * k, base + 0.1, z + 0.5 * k, x - 0.15 * k, y, z + 0.5 * k, 25], ['line', x + 0.15 * k, base + 0.1, z + 0.5 * k, x + 0.15 * k, y, z + 0.5 * k, 25]);
  const top = base + (sit ? 0.85 : 1.38) * k;
  sh.push(['line', x - 0.22 * k, top, z, x - 0.3 * k - arm * 0.3, top - 0.55 * k, z + arm * 0.35, 40], ['line', x + 0.22 * k, top, z, x + 0.3 * k + arm * 0.3, top - 0.55 * k, z + arm * 0.35, 40]);
  return sh;
}

// ---------------------------------------------------------------- the statue
// A robed woman holding a sphere, her face worn smooth by time. Holding the gaze
// on her makes the face come back, in light (gaze level 2).
export function createStatue(M, pos, ry = -Math.PI / 2) {
  const g = new Group(); g.position.copy(pos); g.rotation.y = ry;
  const ped = new Mesh(new CylinderGeometry(1.25, 1.45, 1.2, 8), M.stone); ped.position.y = 0.6; g.add(ped);
  const prof = [];
  for (let i = 0; i <= 20; i++) { const t = i / 20; prof.push(new Vector2(Math.max(0.02, 0.95 - 0.52 * Math.pow(t, 0.7) + 0.08 * Math.sin(t * 9) * (1 - t)), t * 3.4)); }
  prof.push(new Vector2(0.001, 3.42));
  const robe = new Mesh(new LatheGeometry(prof, 28), M.marble); robe.position.y = 1.2; g.add(robe);
  const shoulders = new Mesh(new SphereGeometry(0.6, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2), M.marble); shoulders.scale.set(1.2, 0.55, 0.8); shoulders.position.y = 4.55; g.add(shoulders);
  // the head, worn to an egg
  const head = new Mesh(new SphereGeometry(0.34, 20, 16), M.marble); head.scale.set(0.9, 1.12, 0.95); head.position.set(0, 5.05, 0); g.add(head);
  // arms holding the sphere forward
  for (const sx of [-1, 1]) { const a = new Mesh(new CylinderGeometry(0.12, 0.15, 1.3, 10), M.marble); a.position.set(sx * 0.42, 4.0, 0.35); a.rotation.set(1.0, 0, sx * 0.25); g.add(a); }
  const orbMat = new ShaderMaterial({
    uniforms: { uTime: G.uTime, uK: { value: 0 } },
    vertexShader: 'varying vec3 vN; varying vec3 vV; void main(){ vN = normalize(normalMatrix * normal); vec4 mv = modelViewMatrix * vec4(position,1.0); vV = -mv.xyz; gl_Position = projectionMatrix * mv; }',
    fragmentShader: 'uniform float uTime; uniform float uK; varying vec3 vN; varying vec3 vV; void main(){ float f = pow(1.0 - abs(dot(normalize(vN), normalize(vV))), 2.0); vec3 c = mix(vec3(0.5, 0.9, 1.0), vec3(1.0, 0.7, 0.45), f) * (0.4 + uK * 2.5 + f) ; gl_FragColor = vec4(c, 1.0); }',
  });
  const orb = new Mesh(new SphereGeometry(0.42, 24, 16), orbMat); orb.position.set(0, 3.55, 0.85); g.add(orb);
  // the face that comes back: points on the head's front
  const pts = [];
  for (let i = 0; i < 700; i++) {
    const u = Math.random() * 2 - 1, a = Math.random() * Math.PI - Math.PI / 2, q = Math.sqrt(1 - u * u);
    const x = q * Math.sin(a) * 0.31, y = u * 0.38, z = q * Math.cos(a) * 0.33;
    // features: brows, closed eyes, nose bridge, lips — denser points there
    const fy = y / 0.38, fx = x / 0.31;
    const feat = Math.exp(-Math.pow((fy - 0.18) * 9, 2)) * Math.exp(-Math.pow((Math.abs(fx) - 0.38) * 5, 2)) + Math.exp(-Math.pow(fx * 9, 2)) * (fy > -0.3 && fy < 0.2 ? 1 : 0) + Math.exp(-Math.pow((fy + 0.48) * 10, 2)) * Math.exp(-Math.pow(fx * 3, 2));
    if (Math.random() < 0.25 + feat) pts.push(x * 1.04, y * 1.04 + 5.05, z * 1.06);
  }
  const face = lightPoints(new Float32Array(pts), { color: 0xffe0b8, color2: 0x9fe8ff, size: 20 });
  g.add(face);
  g.userData = { head, orb, face, orbK: orbMat.uniforms.uK, headPos: new Vector3() };
  g.updateMatrixWorld(true);
  head.getWorldPosition(g.userData.headPos);
  return g;
}

// ---------------------------------------------------------------- memory shards
const shardMat = () => new ShaderMaterial({
  uniforms: { uTime: G.uTime, uK: { value: 0 }, uHue: { value: Math.random() } },
  vertexShader: 'varying vec3 vN; varying vec3 vV; varying vec3 vP; void main(){ vN = normalize(normalMatrix * normal); vP = position; vec4 mv = modelViewMatrix * vec4(position,1.0); vV = -mv.xyz; gl_Position = projectionMatrix * mv; }',
  fragmentShader: `uniform float uTime; uniform float uK; uniform float uHue; varying vec3 vN; varying vec3 vV; varying vec3 vP;
    vec3 hue(float h){ return clamp(abs(mod(h*6.0+vec3(0,4,2),6.0)-3.0)-1.0, 0.0, 1.0); }
    void main(){ float f = 1.0 - abs(dot(normalize(vN), normalize(vV)));
      vec3 c = hue(fract(uHue + f * 0.5 + vP.y * 0.4 + uTime * 0.03)) * (0.35 + f * 1.4) + vec3(1.0, 0.95, 0.9) * pow(f, 4.0) * 1.5;
      c *= 0.7 + uK * 2.0 + 0.2 * sin(uTime * 2.0 + uHue * 20.0);
      gl_FragColor = vec4(c, 1.0); }`,
});
export function createShard(pos) {
  const m = new Mesh(new OctahedronGeometry(0.28, 0), shardMat());
  m.scale.set(0.7, 1.5, 0.7);
  m.position.copy(pos);
  m.userData = { home: pos.clone(), k: m.material.uniforms.uK, phase: Math.random() * 6, target: null, t: 0 };
  return m;
}
export function updateShard(s, t, dt) {
  const u = s.userData;
  if (u.target) {
    u.t = Math.min(1, u.t + dt / 2.4);
    const e = u.t * u.t * (3 - 2 * u.t);
    s.position.lerpVectors(u.from, u.target, e); s.position.y += Math.sin(e * Math.PI) * 1.2;
    s.scale.setScalar(1 - e * 0.85); s.scale.y *= 2.1;
  } else s.position.y = u.home.y + Math.sin(t * 1.1 + u.phase) * 0.12;
  s.rotation.y += dt * 0.6;
}

// ---------------------------------------------------------------- light structures (temple, seen eyes closed)
export function createLightStructures(cx, y, cz) {
  const seg = [];
  const ring = (r, h, n, rot = 0) => { for (let i = 0; i < n; i++) { const a = rot + (i / n) * Math.PI * 2, b = rot + ((i + 1) / n) * Math.PI * 2; seg.push(cx + Math.cos(a) * r, y + h, cz + Math.sin(a) * r, cx + Math.cos(b) * r, y + h, cz + Math.sin(b) * r); } };
  ring(7.6, 0.05, 6); ring(7.6, 0.05, 6, Math.PI / 6); ring(4.4, 0.05, 3); ring(4.4, 0.05, 3, Math.PI);
  ring(2.6, 4.5, 64); ring(1.8, 6.2, 48); ring(3.4, 3.0, 5);
  // verticals rising to the oculus
  for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; seg.push(cx + Math.cos(a) * 7.6, y, cz + Math.sin(a) * 7.6, cx + Math.cos(a) * 2.3, y + 8.6, cz + Math.sin(a) * 2.3); }
  // a tree of branching lines (the "family" structure)
  const branch = (x, yy, z, dx, dy, dz, d) => { const ex = x + dx, ey = yy + dy, ez = z + dz; seg.push(x, yy, z, ex, ey, ez); if (d > 0) for (const s of [-1, 1]) branch(ex, ey, ez, dx * 0.6 + s * dz * 0.5, dy * 0.75, dz * 0.6 - s * dx * 0.5, d - 1); };
  branch(cx, y, cz, 0, 1.8, 0.0001, 0);
  branch(cx, y + 1.8, cz, 1.0, 1.2, 0.3, 4); branch(cx, y + 1.8, cz, -1.0, 1.2, -0.3, 4);
  const g = new BufferGeometry(); g.setAttribute('position', new Float32BufferAttribute(seg, 3));
  const m = new ShaderMaterial({
    uniforms: { uTime: G.uTime, uShow: { value: 0 } }, transparent: true, depthWrite: false, blending: AdditiveBlending,
    vertexShader: 'varying vec3 vW; void main(){ vec4 w = modelMatrix * vec4(position,1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
    fragmentShader: `uniform float uTime; uniform float uShow; varying vec3 vW; void main(){ float run = 0.5 + 0.5 * sin(vW.y * 2.0 - uTime * 2.0 + length(vW.xz) * 0.8);
      float rise = smoothstep(uShow * 11.0 - 1.0, uShow * 11.0 - 3.0, vW.y - ${y.toFixed(2)});
      gl_FragColor = vec4(mix(vec3(0.45, 0.95, 1.0), vec3(1.0, 0.75, 0.5), run) * (0.5 + run) * uShow * rise * 1.4, 1.0); }`,
  });
  const ls = new LineSegments(g, m); ls.frustumCulled = false;
  ls.userData.show = m.uniforms.uShow;
  return ls;
}

// ---------------------------------------------------------------- the three stars (observatory, gaze level 4)
export function createStars(center, dirs) {
  const g = new Group();
  const stars = dirs.map((d, i) => {
    const m = new Mesh(new SphereGeometry(1, 12, 8), new ShaderMaterial({
      uniforms: { uTime: G.uTime, uK: { value: 0 }, uI: { value: i } },
      vertexShader: 'varying vec3 vN; varying vec3 vV; void main(){ vN = normalize(normalMatrix * normal); vec4 mv = modelViewMatrix * vec4(position,1.0); vV = -mv.xyz; gl_Position = projectionMatrix * mv; }',
      fragmentShader: 'uniform float uTime; uniform float uK; uniform float uI; varying vec3 vN; varying vec3 vV; void main(){ float f = abs(dot(normalize(vN), normalize(vV))); vec3 c = mix(vec3(0.6, 0.85, 1.0), vec3(1.0, 0.8, 0.55), uK) * (0.6 + 0.3 * sin(uTime * 3.0 + uI * 2.0) + uK * 3.0) * pow(f, 1.5); gl_FragColor = vec4(c, 1.0); }',
      blending: AdditiveBlending, transparent: true, depthWrite: false,
    }));
    m.position.copy(center).addScaledVector(d.clone().normalize(), 140);
    m.scale.setScalar(2.2);
    g.add(m);
    return m;
  });
  // the lines that join them once aligned
  const lg = new BufferGeometry(); const lp = [];
  for (let i = 0; i < stars.length; i++) { const a = stars[i].position, b = stars[(i + 1) % stars.length].position; lp.push(a.x, a.y, a.z, b.x, b.y, b.z); }
  lg.setAttribute('position', new Float32BufferAttribute(lp, 3));
  const lm = new ShaderMaterial({ uniforms: { uShow: { value: 0 } }, vertexShader: 'void main(){ gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }', fragmentShader: 'uniform float uShow; void main(){ gl_FragColor = vec4(vec3(1.0, 0.85, 0.6) * uShow * 1.5, 1.0); }', blending: AdditiveBlending, transparent: true, depthWrite: false });
  const lines = new LineSegments(lg, lm); lines.frustumCulled = false; g.add(lines);
  g.userData = { stars, lines: lm.uniforms.uShow };
  return g;
}

// ---------------------------------------------------------------- the Entity
// Not a god, not a face. A slow knot of light and dust that brightens when it
// speaks and leans towards whoever it listens to.
export function createEntity(pos) {
  const g = new Group(); g.position.copy(pos);
  const coreMat = new ShaderMaterial({
    uniforms: { uTime: G.uTime, uSpeak: { value: 0 }, uShow: { value: 0 } }, transparent: true, depthWrite: false, blending: AdditiveBlending,
    vertexShader: `uniform float uTime; uniform float uSpeak; varying vec3 vN; varying vec3 vV; varying vec3 vP; ${NOISE}
      void main(){ vP = position; vec3 p = position * (1.0 + 0.25 * (fbm(position * 1.8 + uTime * 0.25) - 0.5) + uSpeak * 0.06 * sin(uTime * 12.0));
        vN = normalize(normalMatrix * normal); vec4 mv = modelViewMatrix * vec4(p, 1.0); vV = -mv.xyz; gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `uniform float uTime; uniform float uSpeak; uniform float uShow; varying vec3 vN; varying vec3 vV; varying vec3 vP;
      void main(){ float f = pow(1.0 - abs(dot(normalize(vN), normalize(vV))), 2.2);
        vec3 c = mix(vec3(0.35, 0.2, 0.75), vec3(0.5, 1.0, 0.95), f) * f * (1.2 + uSpeak * 1.5) + vec3(1.0, 0.8, 0.6) * pow(1.0 - f, 6.0) * (0.15 + uSpeak * 0.4);
        gl_FragColor = vec4(c * uShow, 1.0); }`,
  });
  const core = new Mesh(new IcosahedronGeometry(1.3, 5), coreMat); g.add(core);
  const rings = [];
  for (let i = 0; i < 3; i++) {
    const r = new Mesh(new TorusGeometry(2.0 + i * 0.55, 0.012, 4, 128), new ShaderMaterial({ uniforms: { uShow: coreMat.uniforms.uShow }, vertexShader: 'void main(){ gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }', fragmentShader: 'uniform float uShow; void main(){ gl_FragColor = vec4(vec3(0.7, 0.9, 1.0) * uShow * 0.9, 1.0); }', blending: AdditiveBlending, transparent: true, depthWrite: false }));
    r.rotation.set(Math.random() * 3, Math.random() * 3, 0); r.userData.spin = (i % 2 ? 1 : -1) * (0.1 + i * 0.07); g.add(r); rings.push(r);
  }
  const dust = lightPoints(sampleShapes([['sphere', 0, 0, 0, 3.4, 500], ['sphere', 0, 0, 0, 2.2, 300]]), { color: 0xb8a0ff, color2: 0x9fe8ff, size: 22 });
  g.add(dust);
  g.userData = {
    core, rings, dust, speak: coreMat.uniforms.uSpeak, show: coreMat.uniforms.uShow,
    speaking: false, _hp: new Vector3(),
    headPosition() { return this._hp; },
    setSpeaking(v) { this.speaking = v; },
    setExpression() {},
    update(t, dt) {
      this.speak.value += ((this.speaking ? 1 : 0) - this.speak.value) * Math.min(1, dt * 6);
      for (const r of rings) { r.rotation.y += r.userData.spin * dt; r.rotation.x += r.userData.spin * 0.5 * dt; }
      g.position.y = pos.y + Math.sin(t * 0.5) * 0.25;
      dust.userData.show.value = this.show.value;
      dust.rotation.y += dt * 0.05;
      g.getWorldPosition(this._hp);
    },
  };
  return g;
}
