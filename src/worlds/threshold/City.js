// The City of the Threshold — layout. Compact (≈ 130 × 160 m) and dense.
//
//   N (-z)                      Observatory island (y 17) + Portal
//                                   ║  suspended bridge (revealed in act IV)
//   Residential  ═══  Plaza (y 10)  ═══  Temple of Memory (y 12.4)
//   upper square     fountain, tree
//   garden ──bridge── lookout islet
//                     Market street
//                     Gate
//                     stairs down the cliff
//   S (+z)            Shore islet (y 0.5): the awakening, on the mirror sea
import {
  Group, Mesh, Vector3, Color, CylinderGeometry, BoxGeometry, TorusGeometry, SphereGeometry, CircleGeometry, RingGeometry,
  ShaderMaterial, AdditiveBlending, DoubleSide, Points, BufferGeometry, Float32BufferAttribute, MeshStandardMaterial, ConeGeometry, Matrix4,
} from 'three';
import { mulberry32 } from '../../core/noise.js';
import { G, NOISE, FOG_PARS, patchStandard } from '../../render/glsl.js';
import { Kit, mat4, archFrame, gablePrism } from './geo.js';
import { house, stall, lampPost, bench, lantern } from './buildings.js';
import { createFlowers, createGrass, createWaterfalls } from './nature.js';
import { Ground } from './Ground.js';
import { rockGeometry, rockMaterial } from '../awakening/Rocks.js';
import { buildVegetation, lampPools } from './vegetation.js';
import { TownhouseRow } from './townhouse.js';
import { columnGeometry } from '../awakening/Colonnade.js';

export const Y = { city: 10, temple: 12.4, upper: 12, obs: 17, shore: 0.5, look: 9 };
export const P = {
  wake: new Vector3(2.5, Y.shore, 83), kaiStart: new Vector3(-1.5, Y.shore + 1.1, 76),
  shore: new Vector3(0, Y.shore, 78), gate: new Vector3(0, Y.city, 40.5),
  plaza: new Vector3(0, Y.city, 0), fountain: new Vector3(0, Y.city, 0),
  temple: new Vector3(36, Y.temple, 0), templeDoor: new Vector3(27, Y.temple, 0), statue: new Vector3(43, Y.temple, 0),
  upper: new Vector3(-30, Y.upper, -18.5), emptyHouse: new Vector3(-30, Y.upper, -22.5),
  garden: new Vector3(-30, Y.city, 18.5), lookout: new Vector3(-62, Y.look, 34),
  bridgeStart: new Vector3(0, Y.city, -17), obs: new Vector3(0, Y.obs, -58), portal: new Vector3(0, Y.obs, -69.5),
};

export function buildCity(game, M) {
  const { engine } = game;
  const q = engine.q;
  const rng = mulberry32(2026);
  const group = new Group(); group.name = 'city';
  const kit = new Kit(M);
  const ground = new Ground();
  const anim = [];
  const R = Y.city;

  // ---------------------------------------------------------------- rocks
  const rockMat = rockMaterial({ key: 'cityrock', veinColor: 0xffa070, mossColor: 0x50ffd8, base: 0x2c2436 });
  const rock = (seed, x, top, z, sx, sy, sz, opt = {}) => {
    const g = rockGeometry(seed, { detail: 5, flatTop: 0.2, dome: 0.3, topSquash: 0.05, spike: 1.8, ...opt });
    g.computeBoundingBox();
    const m = new Mesh(g, rockMat);
    m.scale.set(sx, sy, sz);
    m.position.set(x, top - g.boundingBox.max.y * sy - 0.15, z);
    m.rotation.y = rng() * 6;
    group.add(m);
    return m;
  };
  rock(301, -4, R, -2, 60, 30, 54);                  // the city
  rock(302, 34, Y.temple - 0.2, 0, 17, 14, 19);      // temple shelf
  rock(303, 0, Y.obs, -58, 16, 22, 16, { spike: 2.2 }); // observatory island
  rock(304, 0, Y.shore, 78, 13, 7, 12, { spike: 1.0 }); // shore islet
  rock(305, -62, Y.look, 34, 7.5, 10, 7.5, { spike: 2.4 }); // lookout

  // ---------------------------------------------------------------- shore islet (act I)
  ground.disc(0, 80, 36, 0, 'water');               // the mirror sea around the islet
  ground.disc(0, 78, 11.5, Y.shore, 'grass');
  // broken columns and a fallen arch: the first ruins you see
  const col = columnGeometry(5, 0.45);
  for (const [x, z, h, tilt] of [[-7, 74, 1, 0.05], [-8.5, 78.5, 0.55, 0.0], [7.5, 75, 0.8, -0.08], [6, 85, 0.35, 0.2]]) {
    const g = col.clone(); g.scale(1, h, 1);
    kit.add('marble', g, mat4(x, Y.shore - 0.1, z, rng() * 6, tilt, 0));
    ground.post({ x, z, r: 0.75 });
  }
  kit.add('marble', archFrame(3.2, 1.2, 0.5, 0.9), mat4(4.5, Y.shore - 0.6, 88, 0.6, 0, 0.35));
  for (let i = 0; i < 26; i++) { const a = rng() * Math.PI * 2, r = 3 + rng() * 7.5; kit.flowers.push({ p: new Vector3(Math.cos(a) * r, Y.shore, 78 + Math.sin(a) * r), s: 0.8 + rng() * 0.7, hue: rng() }); }

  // ---------------------------------------------------------------- the cliff stairs
  ground.ramp(0, 67.5, 0, 42, 3.8, Y.shore, R, 'stone');
  {
    const n = 38, L = 25.5;
    for (let i = 0; i < n; i++) {
      const t = i / n, z = 67.5 - t * L, y = Y.shore + t * (R - Y.shore);
      kit.box('stone', 3.8, (R - Y.shore) / n + 0.25, L / n + 0.05, 0, y - 0.25, z - L / n / 2, 0);
    }
    // parapets
    for (const sx of [-1, 1]) {
      for (let i = 0; i < 9; i++) {
        const t0 = i / 9, t1 = (i + 1) / 9;
        const z0 = 67.5 - t0 * L, z1 = 67.5 - t1 * L, y0 = Y.shore + t0 * (R - Y.shore), y1 = Y.shore + t1 * (R - Y.shore);
        const len = Math.hypot(z1 - z0, y1 - y0), ang = Math.atan2(y1 - y0, z0 - z1);
        kit.add('stone', new BoxGeometry(0.4, 0.9, len), mat4(sx * 2.1, (y0 + y1) / 2 + 0.2, (z0 + z1) / 2, 0, -ang));
        if (i % 2 === 0) lantern(kit, mat4(sx * 2.1, y0 + 0.7, z0), { scale: 0.9, rng });
      }
    }
  }

  // ---------------------------------------------------------------- gate
  for (const sx of [-1, 1]) {
    kit.box('stone', 1.3, 5.2, 1.4, sx * 3.4, R, 41, 0, { solid: true });
    kit.box('stone', 1.6, 0.4, 1.7, sx * 3.4, R + 5.2, 41);
  }
  kit.add('stone', archFrame(5.5, 4.4, 0.6, 1.3), mat4(0, R, 41));
  kit.glow(1.1, 1.1, mat4(0, R + 7.1, 41.67), 0x9fe8ff, 2.2, 2); // rune of the gate
  lantern(kit, mat4(-2.2, R + 3.4, 42.0), { rng }); lantern(kit, mat4(2.2, R + 3.4, 42.0), { rng });

  // ---------------------------------------------------------------- market street
  ground.rect(0, 26.5, 16.5, 30, 0, R, 'stone');
  kit.box('cobble', 17, 0.6, 30.5, 0, R - 0.6, 26.5);
  const awnings = [[0x7a2a6a, 0xe8c27a], [0x2a5a7a, 0xf0d8b0], [0x8a3a3a, 0xf0c090], [0x4a2a7a, 0x90e0e0], [0x6a1e4e, 0xffd0a0], [0x2a6a5a, 0xf5e0c0]];
  [33, 26.5, 20].forEach((z, i) => {
    stall(kit, -4.9, R, z, Math.PI / 2, rng, awnings[i * 2]);
    stall(kit, 4.9, R, z, -Math.PI / 2, rng, awnings[i * 2 + 1]);
  });
  const mkt = [[35.5, 5.5, 3], [29.5, 5.8, 2], [23.5, 5.6, 3], [17.5, 5.2, 2]];
  mkt.forEach(([z, w, fl], i) => {
    house(kit, { x: -10.6, y: R, z, ry: Math.PI / 2, w, d: 4.6, floors: fl, rng, balcony: i % 2 === 0 });
    house(kit, { x: 10.6, y: R, z, ry: -Math.PI / 2, w, d: 4.6, floors: fl === 3 ? 2 : 3, rng, balcony: i % 2 === 1 });
  });
  for (const z of [38, 30, 23, 15.5]) for (const sx of [-1, 1]) lampPost(kit, sx * 7.3, R, z, sx > 0 ? Math.PI : 0, rng);

  // ---------------------------------------------------------------- plaza
  ground.rect(0, 0, 34, 34, 0, R, 'marble');
  kit.box('marble', 34.4, 0.6, 34.4, 0, R - 0.6, 0);
  kit.box('stone', 35, 0.3, 35, 0, R - 0.75, 0);
  ground.disc(0, 0, 3.6, R + 0.6, 'stone', { enabled: () => false }); // fountain basin (not walkable)
  ground.post({ x: 0, z: 0, r: 3.5 });
  for (const [x, z] of [[18.5, 18.5], [-18.5, 18.5], [18.5, -18.5], [-18.5, -18.5]]) {
    const ry = Math.atan2(-x, -z);
    if (x < 0 && z < 0) continue; // NW corner: the great tree
    house(kit, { x, y: R, z, ry, w: 6.5, d: 5, floors: 3, rng, balcony: true });
  }
  for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2 + Math.PI / 4; bench(kit, Math.cos(a) * 7, R, Math.sin(a) * 7, -a + Math.PI / 2 + Math.PI); }
  for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4 + Math.PI / 8; lampPost(kit, Math.cos(a) * 13.2, R, Math.sin(a) * 13.2, -a - Math.PI / 2, rng); }
  // planters with luminous flowers around the plaza
  for (let i = 0; i < 12; i++) {
    const a = i * Math.PI / 6, x = Math.cos(a) * 10.2, z = Math.sin(a) * 10.2;
    if (i % 3 === 1) continue;
    kit.add('stone', new CylinderGeometry(0.7, 0.55, 0.6, 12).translate(0, 0.3, 0), mat4(x, R, z));
    ground.post({ x, z, r: 0.75 });
    for (let k = 0; k < 9; k++) kit.flowers.push({ p: new Vector3(x + (rng() - 0.5) * 0.9, R + 0.62, z + (rng() - 0.5) * 0.9), s: 0.8 + rng() * 0.6, hue: rng() });
  }
  // inlaid luminous rings on the plaza floor
  const ringMat = new ShaderMaterial({
    uniforms: { ...G }, transparent: true, depthWrite: false, blending: AdditiveBlending,
    vertexShader: `varying vec2 vUv; varying vec3 vW; void main(){ vUv = uv; vec4 w = modelMatrix * vec4(position,1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: `uniform float uTime; uniform float uBreath; uniform float uLayer; uniform float uWorldGlow; varying vec2 vUv; varying vec3 vW;
      ${NOISE} ${FOG_PARS}
      void main(){ vec2 p = vW.xz; float r = length(p); float a = atan(p.y, p.x);
        float ring = smoothstep(0.06, 0.0, abs(r - 4.6)) + smoothstep(0.05, 0.0, abs(r - 8.4)) + smoothstep(0.04, 0.0, abs(r - 11.8));
        float glyph = smoothstep(0.05, 0.0, abs(r - 6.5)) * step(0.5, fract(a * 6.0 / 3.14159 + 0.25)) ;
        float wave = 0.5 + 0.5 * sin(r * 0.8 - uTime * 0.9);
        vec3 c = mix(vec3(1.0, 0.65, 0.35), vec3(0.4, 0.9, 1.0), uLayer) * (ring * (0.25 + 0.35 * wave) + glyph * 0.3) * (1.0 + uBreath * 0.2);
        gl_FragColor = vec4(applyFog(c * uWorldGlow, vW), 1.0); }`,
  });
  const ringDisc = new Mesh(new CircleGeometry(13, 64).rotateX(-Math.PI / 2), ringMat);
  ringDisc.position.set(0, R + 0.03, 0); group.add(ringDisc);

  // fountain: stone basin, a still luminous pool, and an armillary sphere of gold rings
  kit.lathe('stone', [[0, 0], [3.5, 0], [3.7, 0.15], [3.6, 0.75], [3.2, 0.8], [3.15, 0.35], [0.9, 0.35], [0.7, 1.4], [0.55, 2.4], [0.9, 2.6], [0.95, 2.75], [0, 2.8]], 0, R, 0, 36);
  const pool = new Mesh(new RingGeometry(0.75, 3.15, 48, 2).rotateX(-Math.PI / 2), new ShaderMaterial({
    uniforms: { ...G },
    vertexShader: `varying vec3 vW; void main(){ vec4 w = modelMatrix * vec4(position,1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: `uniform float uTime; uniform float uWorldGlow; varying vec3 vW; ${NOISE} ${FOG_PARS}
      void main(){ float r = length(vW.xz); float w = sin(r * 7.0 - uTime * 2.2) * 0.5 + 0.5; float n = fbm(vec3(vW.xz * 1.5, uTime * 0.2));
        vec3 c = mix(vec3(0.05, 0.25, 0.35), vec3(0.4, 1.0, 0.95), w * 0.4 + n * 0.5) * 0.9;
        gl_FragColor = vec4(applyFog(c * uWorldGlow, vW), 1.0); }`,
  }));
  pool.position.set(0, R + 0.62, 0); group.add(pool);
  const arm = new Group(); arm.position.set(0, R + 4.6, 0); group.add(arm);
  for (let i = 0; i < 4; i++) {
    const t = new Mesh(new TorusGeometry(1.5 - i * 0.18, 0.045, 8, 64), M.gold);
    t.rotation.set(i * 0.7, i * 1.1, i * 0.4); t.userData.spin = (i % 2 ? 1 : -1) * (0.12 + i * 0.05);
    arm.add(t);
  }
  const coreMat = new ShaderMaterial({
    uniforms: { ...G },
    vertexShader: `varying vec3 vN; varying vec3 vV; void main(){ vN = normalize(normalMatrix * normal); vec4 mv = modelViewMatrix * vec4(position,1.0); vV = -mv.xyz; gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `uniform float uTime; uniform float uBreath; uniform float uWorldGlow; varying vec3 vN; varying vec3 vV;
      void main(){ float f = pow(1.0 - abs(dot(normalize(vN), normalize(vV))), 2.0); vec3 c = mix(vec3(1.0, 0.75, 0.45), vec3(0.6, 0.95, 1.0), f) * (2.2 + uBreath * 0.5 + f * 2.0); gl_FragColor = vec4(c * uWorldGlow, 1.0); }`,
  });
  const core = new Mesh(new SphereGeometry(0.42, 24, 16), coreMat); arm.add(core);
  anim.push((t, dt) => { arm.children.forEach((c) => { if (c.userData.spin) { c.rotation.y += c.userData.spin * dt; c.rotation.x += c.userData.spin * 0.4 * dt; } }); arm.position.y = R + 4.6 + Math.sin(t * 0.6) * 0.12; });
  kit.lights.push({ p: new Vector3(0, R + 4.6, 0), c: new Color(0xffc890), strong: true });
  // water jets: arcs of droplets from the basin to the pool
  {
    const n = Math.floor(900 * q.particles), pos = new Float32Array(n * 3), seed = new Float32Array(n);
    for (let i = 0; i < n; i++) { seed[i] = Math.random(); pos[i * 3] = (i % 8); }
    const g = new BufferGeometry(); g.setAttribute('position', new Float32BufferAttribute(pos, 3)); g.setAttribute('aSeed', new Float32BufferAttribute(seed, 1));
    const m = new ShaderMaterial({
      uniforms: { ...G, uPR: { value: 1 } }, transparent: true, depthWrite: false, blending: AdditiveBlending,
      vertexShader: `attribute float aSeed; uniform float uTime; uniform float uPR; varying float vA;
        void main(){ float jet = position.x; float a = jet / 8.0 * 6.2832; float t = fract(uTime * 0.45 + aSeed);
          vec3 p = vec3(0.0, 2.7, 0.0) + vec3(cos(a), 0.0, sin(a)) * (0.3 + t * 2.4) + vec3(0.0, 1.0, 0.0) * (t * 2.2 - t * t * 4.2);
          p.xz += (vec2(fract(aSeed * 13.1), fract(aSeed * 7.7)) - 0.5) * 0.15;
          vec4 mv = modelViewMatrix * vec4(p, 1.0); vA = 1.0 - t; gl_PointSize = clamp(40.0 * uPR / -mv.z, 1.0, 6.0); gl_Position = projectionMatrix * mv; }`,
      fragmentShader: `varying float vA; void main(){ float d = length(gl_PointCoord - 0.5); if (d > 0.5) discard; gl_FragColor = vec4(vec3(0.6, 0.95, 1.0) * vA * 0.7 * smoothstep(0.5, 0.0, d), 1.0); }`,
    });
    const pts = new Points(g, m); pts.position.set(0, R, 0); pts.frustumCulled = false; group.add(pts);
    pts.userData.setPR = (pr) => (m.uniforms.uPR.value = pr);
    anim.prTargets = [pts];
  }

  // ---------------------------------------------------------------- residential quarter (west)
  ground.rect(-31.5, 1, 33, 50, 0, R, 'stone');
  kit.box('cobble', 33, 0.6, 37, -31.5, R - 0.6, -5.5);
  const rowA = [[-19.8, 5], [-25.2, 5], [-36, 6], [-42.6, 6]];
  // phase 07 (D-004 step 3): the residential rows take the lab's procedural townhouses (zone A exterior)
  const town = new TownhouseRow(engine.qualityKey);
  // the hand-built house is still generated into a throwaway kit: the city's rng sequence stays the same, so every
  // later random choice (window colours, flowers, props) is unchanged
  const ghost = new Kit(M);
  rowA.forEach(([x, w], i) => { house(ghost, { x, y: R, z: -6.6, ry: 0, w, d: 5, floors: 2 + (i % 2), rng, balcony: i % 2 === 0 }); town.add(kit, { x, y: R, z: -6.6, ry: 0, w, d: 5, floors: 2 + (i % 2), balcony: i % 2 === 0 }); });
  const rowC = [[-20, 5.5], [-26.5, 5.5], [-33, 5.5], [-41.2, 6]];
  rowC.forEach(([x, w], i) => { house(ghost, { x, y: R, z: 6.6, ry: Math.PI, w, d: 5, floors: 2 + ((i + 1) % 2), rng, balcony: i === 1 }); town.add(kit, { x, y: R, z: 6.6, ry: Math.PI, w, d: 5, floors: 2 + ((i + 1) % 2), balcony: i === 1 }); });
  for (const geos of Object.values(ghost.parts)) for (const g of geos) g.dispose();
  group.add(town.build());
  for (const x of [-17, -29.5, -38.5, -46]) lampPost(kit, x, R, -3.1, 0, rng);
  // the upper square (y 12), reached by a stair through the gap in row A
  ground.ramp(-30, -3.5, -30, -11.5, 3.2, R, Y.upper, 'stone');
  for (let i = 0; i < 10; i++) kit.box('stone', 3.2, 0.2 + (Y.upper - R) * (i + 1) / 10, 0.8, -30, R, -3.9 - i * 0.8);
  ground.rect(-30, -18.5, 22, 14, 0, Y.upper, 'stone');
  kit.box('stone', 22, Y.upper - R + 0.3, 14, -30, R - 0.3, -18.5); // terrace
  kit.box('cobble', 22.2, 0.3, 14.2, -30, Y.upper - 0.29, -18.5);
  kit.box('stone', 22.6, 0.5, 0.6, -30, Y.upper, -25.6);
  house(kit, { x: -30, y: Y.upper, z: -22.6, ry: 0, w: 6.2, d: 5, floors: 2, rng, openDoor: true, chimney: true });
  house(kit, { x: -22.2, y: Y.upper, z: -19.5, ry: -Math.PI / 2, w: 5.5, d: 4.4, floors: 2, rng });
  house(kit, { x: -37.8, y: Y.upper, z: -19.5, ry: Math.PI / 2, w: 5.5, d: 4.4, floors: 3, rng, balcony: true });
  // empty house interior: a room someone left
  ground.rect(-30, -22.6, 5.6, 4.4, 0, Y.upper + 0.9, 'wood');
  ground.ramp(-30, -19.4, -30, -20.4, 1.4, Y.upper, Y.upper + 0.9, 'stone');
  kit.box('wood', 1.9, 0.45, 0.95, -31.6, Y.upper + 0.9, -24.1);           // bed
  kit.box('wood', 1.1, 0.75, 0.7, -28.4, Y.upper + 0.9, -24.3);            // table
  kit.box('wood', 0.45, 0.45, 0.45, -28.5, Y.upper + 0.9, -23.3);          // stool
  kit.glow(0.35, 0.25, mat4(-28.4, Y.upper + 1.67, -24.3, 0, -Math.PI / 2), 0xffe0b0, 1.4, 1); // a drawing on the table
  lantern(kit, mat4(-30, Y.upper + 3.0, -22.6), { scale: 0.7, rng });
  // well in the upper square
  kit.lathe('stone', [[0, 0], [1.0, 0], [1.05, 0.9], [0.8, 0.95], [0.8, 0.2], [0, 0.2]], -30, Y.upper, -15.8, 20);
  ground.post({ x: -30, z: -15.8, r: 1.1 });
  for (const sx of [-1, 1]) kit.box('wood', 0.14, 1.9, 0.14, -30 + sx * 0.9, Y.upper + 0.9, -15.8);
  kit.box('wood', 2.0, 0.14, 0.14, -30, Y.upper + 2.75, -15.8);
  // garden behind row C, through a narrow passage, then the lookout bridge
  ground.rect(-31, 18.5, 30, 13, 0, R, 'grass');
  kit.box('rock', 33, 0.6, 13.5, -31.5, R - 0.62, 18.5);
  for (const [x, z] of [[-22, 21], [-37, 22.5]]) bench(kit, x, R, z, Math.PI);
  for (let i = 0; i < 60; i++) kit.flowers.push({ p: new Vector3(-44 + rng() * 26, R, 13 + rng() * 11), s: 0.8 + rng() * 0.8, hue: rng() });
  // contemplation lookout on its islet
  ground.ramp(-45.5, 21.5, -57, 30.5, 2.2, R, Y.look, 'wood');
  ground.disc(-62, 34, 6.6, Y.look, 'grass');
  plankBridge(kit, new Vector3(-45.5, R, 21.5), new Vector3(-57, Y.look, 30.5), 2.2, rng);
  bench(kit, -63.5, Y.look, 36.5, Math.PI * 0.8);

  // ---------------------------------------------------------------- temple of memory (east)
  ground.ramp(16.8, 0, 23.2, 0, 8.5, R, Y.temple, 'stone');
  for (let i = 0; i < 9; i++) kit.box('stone', 0.75, 0.25 + (Y.temple - R) * (i + 1) / 9, 8.6, 17.2 + i * 0.72, R - 0.1, 0);
  ground.rect(35, 0, 24, 30, 0, Y.temple, 'marble');
  kit.box('stone', 24, 0.6, 30, 35, Y.temple - 0.62, 0);
  kit.box('marble', 23.6, 0.1, 29.6, 35, Y.temple - 0.1, 0);
  const T = Y.temple, TH = 9;
  // walls with the doorway facing west
  kit.box('stone', 18, TH, 0.9, 36, T, -10, 0, { solid: true });
  kit.box('stone', 18, TH, 0.9, 36, T, 10, 0, { solid: true });
  kit.box('stone', 0.9, TH, 20.9, 45, T, 0, 0, { solid: true });
  kit.box('stone', 0.9, TH, 8.2, 27, T, -5.95, 0, { solid: true });
  kit.box('stone', 0.9, TH, 8.2, 27, T, 5.95, 0, { solid: true });
  kit.box('stone', 0.9, TH - 4.6, 3.8, 27, T + 4.6, 0);
  kit.add('stone', archFrame(3.6, 3.0, 0.45, 1.1), mat4(26.95, T, 0, Math.PI / 2));
  // roof with an oculus
  kit.box('stone', 19, 0.8, 8, 36, T + TH, -6.5); kit.box('stone', 19, 0.8, 8, 36, T + TH, 6.5);
  kit.box('stone', 7.25, 0.8, 5, 30.1, T + TH, 0); kit.box('stone', 7.25, 0.8, 5, 41.9, T + TH, 0);
  kit.box('stone', 21, 0.5, 23, 36, T + TH + 0.8, 0, 0, {});
  // portico: fluted columns + entablature + pediment
  const tcol = columnGeometry(TH, 0.55);
  for (let i = 0; i < 6; i++) { const z = -7.5 + i * 3; kit.add('marble', tcol.clone(), mat4(24.6, T, z)); ground.post({ x: 24.6, z, r: 0.8 }); }
  kit.box('stone', 3.8, 1.1, 18.5, 25.2, T + TH, 0);
  kit.add('stone', gablePrism(18.5, 2.8, 4), mat4(25.2, T + TH + 1.1, 0, 0, 0, 0));
  kit.glow(1.3, 1.3, mat4(23.25, T + TH + 1.45, 0, -Math.PI / 2), 0x9fe8ff, 2.4, 2);
  // interior: marble floor, niches with memory shards, braziers
  kit.box('marble', 17.2, 0.06, 19.2, 36, T, 0);
  for (const sz of [-1, 1]) for (let i = 0; i < 3; i++) {
    const x = 31 + i * 5;
    kit.add('stone', archFrame(1.8, 1.8, 0.3, 0.6), mat4(x, T + 0.8, sz * 9.35, 0));
    kit.box('stone', 2.4, 0.8, 0.9, x, T, sz * 9.2);
    lantern(kit, mat4(x + 1.6 * (i % 2 ? 1 : -1), T + 2.2, sz * 9.3), { scale: 0.8, rng, color: 0x9fe8ff });
  }
  // pilasters, a frieze of runes, hanging lamps: the hall must feel inhabited by memory
  for (const sz of [-1, 1]) for (let i = 0; i < 4; i++) {
    const x = 28.5 + i * 5;
    kit.box('marble', 0.7, TH - 0.2, 0.35, x, T, sz * 9.4);
    kit.box('stone', 1.0, 0.4, 0.55, x, T + TH - 1.0, sz * 9.35);
    kit.glow(0.5, 0.5, mat4(x + 2.5, T + 6.2, sz * 9.53, sz > 0 ? Math.PI : 0), i % 2 ? 0x9fe8ff : 0xffc890, 1.8, 2);
  }
  for (let i = 0; i < 5; i++) kit.glow(0.55, 0.55, mat4(44.5, T + 2.2 + i * 1.3, -3 + (i % 2) * 6, -Math.PI / 2), 0x9fe8ff, 1.6, 2);
  kit.box('stone', 17.4, 0.5, 0.4, 36, T + 6.9, -9.3); kit.box('stone', 17.4, 0.5, 0.4, 36, T + 6.9, 9.3);
  for (const [x, z] of [[31, -4.5], [31, 4.5], [41, -4.5], [41, 4.5]]) {
    kit.cyl('metal', 0.02, 0.02, 3.4, x, T + TH - 3.4, z, 4);
    lantern(kit, mat4(x, T + TH - 4.2, z), { scale: 0.9, rng, color: 0xffd0a0 });
    kit.lights.push({ p: new Vector3(x, T + TH - 4.4, z), c: new Color(0xffc890) });
  }
  kit.lights.push({ p: new Vector3(36, T + 4, 0), c: new Color(0x9fd8ff), strong: true });
  // the light shaft from the oculus
  const shaftMat = new ShaderMaterial({
    uniforms: { ...G }, transparent: true, depthWrite: false, blending: AdditiveBlending, side: DoubleSide,
    vertexShader: `varying vec2 vUv; varying vec3 vW; void main(){ vUv = uv; vec4 w = modelMatrix * vec4(position,1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: `uniform float uTime; uniform float uLayer; varying vec2 vUv; varying vec3 vW; ${NOISE}
      void main(){ float n = fbm(vec3(vW.x * 0.6, vW.y * 0.25 - uTime * 0.15, vW.z * 0.6));
        // brighter where the view crosses more of the beam (centre of the silhouette)
        vec2 rel = vW.xz - vec2(36.0, 0.0); vec3 V = normalize(cameraPosition - vW); float cross = abs(dot(normalize(vec3(rel.x, 0.0, rel.y)), V));
        float a = (0.012 + 0.03 * n) * pow(cross, 2.5) * smoothstep(0.0, 0.25, vUv.y) * (1.0 - vUv.y * 0.3);
        gl_FragColor = vec4(mix(vec3(1.0, 0.85, 0.6), vec3(0.5, 0.9, 1.0), uLayer) * a, 1.0); }`,
  });
  const shaft = new Mesh(new CylinderGeometry(2.3, 3.4, TH, 24, 1, true), shaftMat);
  shaft.position.set(36, T + TH / 2, 0); group.add(shaft);
  // temple edge balustrade
  balustrade(kit, new Vector3(23.4, T, -15), new Vector3(47, T, -15));
  balustrade(kit, new Vector3(23.4, T, 15), new Vector3(47, T, 15));
  balustrade(kit, new Vector3(47, T, -15), new Vector3(47, T, 15));

  // ---------------------------------------------------------------- north lookout & observatory
  ground.rect(0, -19.5, 7, 5, 0, R, 'stone');
  kit.box('stone', 7, 0.5, 5, 0, R - 0.5, -19.5);
  balustrade(kit, new Vector3(-17, R, -17), new Vector3(-3.5, R, -17));
  balustrade(kit, new Vector3(3.5, R, -17), new Vector3(17, R, -17));
  balustrade(kit, new Vector3(-3.5, R, -22), new Vector3(3.5, R, -22), { gapCenter: true });
  // observatory island
  ground.disc(0, -58, 13.5, Y.obs, 'marble');
  kit.lathe('marble', [[0, -0.4], [13.6, -0.4], [13.8, 0], [0, 0.02]], 0, Y.obs, -58, 48);
  const O = Y.obs;
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2;
    // dome ribs: arched beams meeting above the armillary
    const pts = []; for (let k = 0; k <= 12; k++) { const t = k / 12; pts.push(new Vector3(Math.cos(a) * 10 * (1 - t * t * 0.95), O + Math.sin(t * Math.PI / 2) * 11, -58 + Math.sin(a) * 10 * (1 - t * t * 0.95))); }
    for (let k = 0; k < 12; k++) {
      const p0 = pts[k], p1 = pts[k + 1], mid = p0.clone().add(p1).multiplyScalar(0.5), len = p0.distanceTo(p1);
      const g = new BoxGeometry(0.35, 0.35, len + 0.05);
      const m = new Matrix4().lookAt(p0, p1, new Vector3(0, 1, 0)); m.setPosition(mid);
      kit.add('gold', g, m);
    }
    kit.box('stone', 0.9, 1.0, 0.9, Math.cos(a) * 10, O, -58 + Math.sin(a) * 10);
    ground.post({ x: Math.cos(a) * 10, z: -58 + Math.sin(a) * 10, r: 0.6 });
  }
  // great armillary + telescope
  const arm2 = new Group(); arm2.position.set(0, O + 5.2, -58); group.add(arm2);
  for (let i = 0; i < 5; i++) { const t = new Mesh(new TorusGeometry(3.6 - i * 0.35, 0.08, 8, 96), M.gold); t.rotation.set(i * 0.6 + 0.3, i * 0.9, 0); t.userData.spin = (i % 2 ? 1 : -1) * (0.05 + i * 0.03); arm2.add(t); }
  const core2 = new Mesh(new SphereGeometry(0.7, 24, 16), coreMat); arm2.add(core2);
  anim.push((t, dt) => arm2.children.forEach((c) => { if (c.userData.spin) { c.rotation.y += c.userData.spin * dt; c.rotation.z += c.userData.spin * 0.3 * dt; } }));
  kit.lathe('stone', [[0, 0], [1.4, 0], [1.2, 0.5], [0.5, 0.8], [0.4, 1.4], [0, 1.4]], 0, O, -58, 20);
  ground.post({ x: 0, z: -58, r: 1.5 });
  kit.cyl('metal', 0.35, 0.22, 5.5, 5.5, O + 1.2, -52.5, 16, { rx: -0.9, ry: 0.6 });
  kit.box('stone', 1.2, 1.2, 1.2, 5.5, O, -52.5, 0, { solid: true });
  kit.lights.push({ p: new Vector3(0, O + 5, -58), c: new Color(0xb0e0ff), strong: true });
  for (const [x, z, ry] of [[-6.5, -51, 2.6], [6.5, -63, -0.6]]) bench(kit, x, O, z, ry);
  ringBalustrade(kit, 0, O, -58, 13.4, [Math.PI / 2 - 0.15, Math.PI / 2 + 0.15, -Math.PI / 2 - 0.2, -Math.PI / 2 + 0.2]);
  // constellation floor (gaze puzzle: align the three stars)
  const floorStars = new Mesh(new CircleGeometry(7.5, 48).rotateX(-Math.PI / 2), ringMat);
  floorStars.position.set(0, O + 0.04, -58); floorStars.scale.setScalar(0.62); group.add(floorStars);
  // the portal
  const portal = new Group(); portal.position.copy(P.portal); group.add(portal);
  const ringG = new TorusGeometry(4.2, 0.55, 16, 96); const ringM = new Mesh(ringG, M.stone); ringM.position.y = 4.7; portal.add(ringM);
  kit.box('stone', 2.2, 0.8, 3, 0, O, -69.5); kit.box('stone', 1.4, 0.9, 1.4, -3.6, O, -69.5); kit.box('stone', 1.4, 0.9, 1.4, 3.6, O, -69.5);
  ground.post({ x: -4.2, z: -69.5, r: 0.8 }); ground.post({ x: 4.2, z: -69.5, r: 0.8 });
  const membrane = new Mesh(new CircleGeometry(3.7, 64), new ShaderMaterial({
    uniforms: { ...G, uOpen: { value: 0 } }, transparent: true, depthWrite: false, blending: AdditiveBlending, side: DoubleSide,
    vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
    fragmentShader: `uniform float uTime; uniform float uOpen; varying vec2 vUv; ${NOISE}
      void main(){ vec2 p = vUv - 0.5; float r = length(p) * 2.0; float a = atan(p.y, p.x);
        float swirl = fbm(vec3(cos(a) * r * 2.0, sin(a) * r * 2.0 - uTime * 0.2, uTime * 0.1 + r));
        vec3 c = mix(vec3(0.5, 0.2, 0.9), vec3(0.4, 1.0, 0.95), swirl) * (0.25 + uOpen * 1.6) * smoothstep(1.0, 0.7, r);
        c += vec3(1.0, 0.85, 0.7) * smoothstep(0.25, 0.0, r) * uOpen * 2.0;
        gl_FragColor = vec4(c, 1.0); }`,
  }));
  membrane.position.y = 4.7; portal.add(membrane);
  portal.userData.membrane = membrane;
  // the suspended bridge to the observatory (exists only once revealed)
  const bridge = new Group(); group.add(bridge);
  const bridgeKit = new Kit(M);
  plankBridge(bridgeKit, new Vector3(0, R, -22), new Vector3(0, O, -44.8), 3.0, rng, { lanterns: true });
  bridgeKit.build(bridge);
  bridge.visible = false;
  const bridgeOn = { v: false };
  ground.ramp(0, -21.8, 0, -45.2, 3.0, R, O, 'wood', { enabled: () => bridgeOn.v });
  // broken stubs before the reveal
  for (let i = 0; i < 3; i++) kit.box('wood', 2.8, 0.12, 0.5, 0, R - 0.1 - i * 0.05, -22.4 - i * 0.7, (rng() - 0.5) * 0.2, { rz: (rng() - 0.5) * 0.2 });

  // ---------------------------------------------------------------- city edge balustrades
  balustrade(kit, new Vector3(-48, R, -24), new Vector3(-48, R, 25));
  balustrade(kit, new Vector3(-48, R, -24), new Vector3(-41, R, -24));
  balustrade(kit, new Vector3(-48, R, 25), new Vector3(-16, R, 25), { skip: [[-47, -44]] });
  balustrade(kit, new Vector3(8.3, R, 41.6), new Vector3(3.9, R, 41.6));
  balustrade(kit, new Vector3(-8.3, R, 41.6), new Vector3(-3.9, R, 41.6));

  // ---------------------------------------------------------------- trees and ground flora (phase 07, D-004 step 1)
  // The grown trees of the lab's zone B replace the old groves at the same places, same footprint.
  // `r` is the old grove's trunk collider (height × 0.045 × 1.05): a collider is never thinner.
  // Each meadow keeps the walking lines clear (`away` from the path polylines and the furniture).
  const away = (x, z, lines, d) => lines.every((pts) => distPolyline(pts, x, z) > d);
  const far = (x, z, spots) => spots.every(([px, pz, r]) => Math.hypot(x - px, z - pz) > r);
  const vegetation = buildVegetation([
    { id: 'plaza', y: R, // the great tree in the plaza's NW corner: monumental, rose-magenta as on plate 01
      trees: [{ family: 'seuil-great', x: -9.5, z: -9.5, scale: 1.2, r: 1.13, sink: 0.2, bark: 0.55, tint: 1.45, life: { beads: 120, spores: 1700, len: [0.8, 2.4] } }],
      meadow: { x: -9.5, z: -9.5, r: 4.6, mix: { moss: 3, fern: 3, grass: 2, mushrooms: 1, flower: 0.6 }, density: 0.55, seed: 701, flowers: ['moonflower', 'violetbell'], palettes: ['violet', 'teal'],
        accept: (x, z) => far(x, z, [[-9.5, -9.5, 1.7], [-4.95, -4.95, 1.4], [-5.1, -8.83, 1.0], [-12.2, -5.05, 0.6], [-5.05, -12.2, 0.6]]) && x > -16.6 && z > -16.6 } },
    { id: 'garden', y: R,
      trees: [
        { family: 'blossom', x: -24, z: 20.5, scale: 1.3, r: 0.43, variant: 1, bark: 0.75, tint: 1.2, life: { beads: 30, colors: [0xff7ac0, 0x40e0ff] } },
        { family: 'seuil-biolum', x: -38.5, z: 16.5, scale: 1.3, r: 0.47, life: { beads: 44, spores: 800, colors: [0x40e0ff, 0x40e0ff, 0xff7ac0] } },
        { family: 'slender', x: -14, z: 22, scale: 0.75, r: 0.33, variant: 2, life: { beads: 12, colors: [0x40e0ff] } }, // narrow crown: the market houses are 1 m behind
      ],
      meadow: { x: -31, z: 18.5, r: 15, mix: { grass: 4, fern: 2, moss: 2, flower: 1.5 }, density: 0.16, seed: 702, flowers: ['starbloom', 'moonflower', 'violetbell', 'starlily'], palettes: ['violet', 'teal'],
        accept: (x, z) => x > -45.4 && x < -16.6 && z > 12.6 && z < 24.4 && away(x, z, [[[-16, 14.5], [-24, 16], [-36, 18.5], [-45.5, 21.5]]], 1.6) && far(x, z, [[-22, 21, 1.4], [-37, 22.5, 1.4], [-24, 20.5, 0.8], [-38.5, 16.5, 0.8], [-14, 22, 0.6]]) } },
    { id: 'shore', y: Y.shore, // the awakening islet: a willow leaning over the mirror sea
      trees: [{ family: 'willow', x: -4.5, z: 81.5, scale: 1.6, r: 0.61, bark: 0.75, life: { beads: 40, len: [0.8, 2.6], colors: [0x40e0ff, 0x40e0ff, 0xff7ac0] } }],
      meadow: { x: 0, z: 78, r: 10.5, mix: { grass: 4, moss: 2, fern: 1.5, flower: 1 }, density: 0.12, seed: 703, flowers: ['starbloom', 'moonflower'], palettes: ['teal'],
        accept: (x, z) => away(x, z, [[[2.5, 84], [1, 76], [0, 67.5]]], 1.5) && far(x, z, [[-4.5, 81.5, 0.9], [-7, 74, 1], [-8.5, 78.5, 1], [7.5, 75, 1], [6, 85, 1], [2.5, 83, 1.6], [-1.5, 76, 1.2]]) } },
    { id: 'observatory', y: O, // at the island's rim, outside the ring of posts: a blossom, the view's coloured mass
      trees: [{ family: 'blossom', x: 8.5, z: -66, scale: 1.1, r: 0.33, variant: 2, bark: 0.75, tint: 1.2, life: { beads: 64, colors: [0xff7ac0, 0x40e0ff] } }],
      meadow: { x: 8.5, z: -66, r: 2.4, mix: { moss: 3, fern: 2, flower: 1 }, density: 0.6, seed: 704, flowers: ['moonflower'], palettes: ['violet'],
        accept: (x, z) => far(x, z, [[8.5, -66, 0.7]]) && Math.hypot(x, z + 58) > 10.8 && Math.hypot(x, z + 58) < 13.2 } },
    { id: 'lookout', y: Y.look,
      trees: [{ family: 'seuil-biolum', x: -64.5, z: 31.5, scale: 0.8, r: 0.28, variant: 2, life: { beads: 24, spores: 450, colors: [0x40e0ff, 0x40e0ff, 0xff7ac0] } }],
      meadow: { x: -62, z: 34, r: 6, mix: { grass: 4, moss: 2, fern: 1, flower: 1.2 }, density: 0.2, seed: 705, flowers: ['starbloom', 'violetbell'], palettes: ['teal'],
        accept: (x, z) => away(x, z, [[[-57, 30.5], [-62, 34], [-63.5, 36.5]]], 1.3) && far(x, z, [[-64.5, 31.5, 0.6], [-63.5, 36.5, 1.4]]) } },
    { id: 'upper', y: Y.upper, // the upper square: a broad tree by the house with the balcony
      trees: [{ family: 'broad', x: -38, z: -14.5, scale: 0.8, r: 0.28, variant: 1, bark: 0.75, life: { beads: 44, colors: [0x40e0ff, 0xff7ac0] } }],
      meadow: { x: -38, z: -14.5, r: 2.2, mix: { moss: 3, fern: 2, grass: 1 }, density: 0.6, seed: 706, palettes: ['green', 'teal'],
        accept: (x, z) => x > -40.8 && z > -16.5 && z < -11.8 && far(x, z, [[-38, -14.5, 0.6]]) } },
  ], { quality: engine.qualityKey });
  group.add(vegetation.group);
  vegetation.colliders.forEach((c) => ground.post(c));

  // ---------------------------------------------------------------- living details
  const grass = createGrass([
    { x: 0, y: Y.shore, z: 78, r: 10.5, n: 1800 }, { x: -31, y: R, z: 18.5, r: 9, n: 1200 }, { x: -62, y: Y.look, z: 34, r: 6, n: 500 },
    { x: -9.5, y: R, z: -9.5, r: 4.5, n: 500 }, { x: 0, y: O, z: -58, r: 0, n: 0 },
  ], q, rng);
  if (grass) group.add(grass);
  const waterfalls = createWaterfalls([
    { x: 20, y: R - 0.3, z: 31, dx: 0.6, dz: 0.8, h: R - 0.3, width: 2.6, out: 3 },
    { x: -50, y: R - 0.3, z: -8, dx: -1, dz: 0, h: R - 0.3, width: 3.4, out: 3 },
    { x: -46, y: R - 0.3, z: 27, dx: -0.6, dz: 0.8, h: R - 0.3, width: 2.0, out: 2.5 },
    { x: 9, y: O - 0.3, z: -68, dx: 0.6, dz: -0.8, h: O - 0.3, width: 2.4, out: 3 },
    { x: 47.5, y: T - 0.3, z: 8, dx: 1, dz: 0.2, h: T - 0.3, width: 2.2, out: 2.5 },
  ]);
  group.add(waterfalls);
  // fairy lights strung across the market street
  {
    const pts = [], seeds = [];
    for (const z of [32, 25.5, 19]) {
      const a = new Vector3(-8.2, R + 6.2, z), b = new Vector3(8.2, R + 6.0, z + 1.2);
      for (let i = 0; i <= 28; i++) { const t = i / 28; const p = a.clone().lerp(b, t); p.y -= Math.sin(t * Math.PI) * 1.4; pts.push(p.x, p.y, p.z); seeds.push(Math.random()); }
    }
    const g = new BufferGeometry(); g.setAttribute('position', new Float32BufferAttribute(pts, 3)); g.setAttribute('aSeed', new Float32BufferAttribute(seeds, 1));
    const m = new ShaderMaterial({
      uniforms: { ...G, uPR: { value: 1 } }, transparent: true, depthWrite: false, blending: AdditiveBlending,
      vertexShader: `attribute float aSeed; uniform float uTime; uniform float uPR; varying vec3 vC;
        void main(){ vec4 mv = modelViewMatrix * vec4(position, 1.0); gl_PointSize = clamp(90.0 * uPR / -mv.z, 1.5, 10.0);
          vC = mix(vec3(1.0, 0.7, 0.4), vec3(1.0, 0.45, 0.8), step(0.7, aSeed)) * (1.6 + 0.6 * sin(uTime * 2.0 + aSeed * 30.0)); gl_Position = projectionMatrix * mv; }`,
      fragmentShader: `varying vec3 vC; void main(){ float d = length(gl_PointCoord - 0.5); if (d > 0.5) discard; gl_FragColor = vec4(vC * smoothstep(0.5, 0.05, d), 1.0); }`,
    });
    const fl = new Points(g, m); fl.userData.setPR = (pr) => (m.uniforms.uPR.value = pr); group.add(fl); anim.prTargets.push(fl);
  }

  // ---------------------------------------------------------------- build
  kit.build(group);
  const flowers = createFlowers(kit.flowers, q); if (flowers) group.add(flowers);
  if (kit.lamps?.length) group.add(lampPools(kit.lamps, { quality: engine.qualityKey }));
  for (const b of kit.boxes) ground.solid(b);
  for (const c of kit.circles) ground.post(c);

  return {
    group, ground, anim, lights: kit.lights, portal, bridge, bridgeOn, membrane, vegetation: vegetation.stats,
    prTargets: [...anim.prTargets, ...vegetation.prTargets],
  };
}

// distance from (x, z) to a polyline [[x, z], ...]
function distPolyline(pts, x, z) {
  let best = Infinity;
  for (let i = 0; i < pts.length - 1; i++) {
    const [ax, az] = pts[i], [bx, bz] = pts[i + 1], dx = bx - ax, dz = bz - az;
    const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1)));
    best = Math.min(best, Math.hypot(x - ax - dx * t, z - az - dz * t));
  }
  return best;
}

// A gently sagging plank bridge between two points.
function plankBridge(kit, a, b, width, rng, { lanterns = false } = {}) {
  const L = a.distanceTo(b), n = Math.ceil(L / 0.55);
  const dir = b.clone().sub(a); const ry = Math.atan2(dir.x, dir.z);
  const flat = Math.hypot(dir.x, dir.z), pitch = Math.atan2(dir.y, flat);
  for (let i = 0; i < n; i++) {
    const t = (i + 0.5) / n, p = a.clone().lerp(b, t);
    p.y -= Math.sin(t * Math.PI) * 0.25 + 0.1;
    kit.add('wood', new BoxGeometry(width, 0.09, 0.48), mat4(p.x, p.y, p.z, ry, -pitch + (rng() - 0.5) * 0.04, (rng() - 0.5) * 0.04));
  }
  for (const s of [-1, 1]) {
    const side = new Vector3(Math.cos(ry), 0, -Math.sin(ry)).multiplyScalar(s * (width / 2 + 0.05));
    let prev = null;
    for (let i = 0; i <= 8; i++) {
      const t = i / 8, p = a.clone().lerp(b, t).add(side); p.y -= Math.sin(t * Math.PI) * 0.25;
      kit.add('wood', new BoxGeometry(0.1, 1.05, 0.1).translate(0, 0.52, 0), mat4(p.x, p.y - 0.1, p.z));
      if (lanterns && i % 3 === 0) lantern(kit, mat4(p.x, p.y + 1.05, p.z), { scale: 0.7, rng });
      const top = p.clone(); top.y += 1.0;
      if (prev) { const mid = prev.clone().add(top).multiplyScalar(0.5), len = prev.distanceTo(top); const m = new Matrix4().lookAt(prev, top, new Vector3(0, 1, 0)); m.setPosition(mid); kit.add('wood', new BoxGeometry(0.06, 0.06, len), m); }
      prev = top;
    }
  }
}

function balustrade(kit, a, b, { skip = [], gapCenter = false } = {}) {
  const L = a.distanceTo(b), n = Math.max(2, Math.round(L / 0.42));
  const dir = b.clone().sub(a); const ry = Math.atan2(dir.x, dir.z);
  for (let i = 0; i <= n; i++) {
    const p = a.clone().lerp(b, i / n);
    if (skip.some(([u, v]) => p.x >= u && p.x <= v)) continue;
    if (i % 6 === 0) kit.box('stone', 0.34, 1.0, 0.34, p.x, p.y, p.z, ry);
    else kit.lathe('stone', [[0, 0], [0.11, 0], [0.13, 0.15], [0.07, 0.3], [0.12, 0.62], [0.06, 0.8], [0.11, 0.86], [0, 0.86]], p.x, p.y, p.z, 6);
  }
  const mid = a.clone().add(b).multiplyScalar(0.5);
  kit.add('stone', new BoxGeometry(0.28, 0.14, L + 0.3), mat4(mid.x, mid.y + 0.92, mid.z, ry));
  kit.solid(mid.x, mid.z, 0.3, L, ry, a.y - 1, a.y + 1.2);
}

function ringBalustrade(kit, cx, y, cz, r, gaps = []) {
  const n = 120;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    const inGap = gaps.length && ((a > gaps[0] && a < gaps[1]) || (a > gaps[2] + Math.PI * 2 && a < gaps[3] + Math.PI * 2) || (a - Math.PI * 2 > gaps[2] && a - Math.PI * 2 < gaps[3]));
    const x = cx + Math.cos(a) * r, z = cz + Math.sin(a) * r;
    if (inGap) continue;
    kit.lathe('stone', [[0, 0], [0.11, 0], [0.13, 0.15], [0.07, 0.3], [0.12, 0.62], [0.06, 0.8], [0.11, 0.86], [0, 0.86]], x, y, z, 6);
    const a2 = ((i + 1) / n) * Math.PI * 2, x2 = cx + Math.cos(a2) * r, z2 = cz + Math.sin(a2) * r;
    kit.add('stone', new BoxGeometry(0.26, 0.12, Math.hypot(x2 - x, z2 - z) + 0.05), mat4((x + x2) / 2, y + 0.9, (z + z2) / 2, Math.atan2(x2 - x, z2 - z)));
    kit.solid((x + x2) / 2, (z + z2) / 2, 0.3, Math.hypot(x2 - x, z2 - z) + 0.1, Math.atan2(x2 - x, z2 - z), y - 1, y + 1.2);
  }
}
