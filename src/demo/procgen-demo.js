// Procedural production system — validation scene (NOT part of the game).
// Builds two showcase scenes with the WorldBuilder generators, using the
// game's own Engine (post-processing, fog, quality levels):
//   ?scene=street : three distinct buildings on a short street, a formal
//                   garden, a stone bridge over a river, street furniture
//                   (procedural + two CC0 Poly Haven models from the
//                   catalogue), full lighting rig with emitters.
//   ?scene=nature : terrain, cliff + waterfall, river, forest, rocks, ruins,
//                   floating islands, cosmic structure.
// Params: ?q=low|medium|high  ?view=<name>  ?seed=<n>  ?tour=1
// window.__demo exposes views / setView / stats / rebuild for tools/studio/demo-shots.cjs
import { Vector3, Matrix4, Euler, Quaternion } from 'three';
import { Engine } from '../render/Engine.js';
import { G } from '../render/glsl.js';
import { WorldBuilder } from '../procgen/index.js';
import { box } from '../procgen/core/geometry.js';
import catalog from '../assets/catalog.json';
import benchGlb from '../assets/models/painted_wooden_bench.glb';
import barrelGlb from '../assets/models/barrel_03.glb';

const qs = new URLSearchParams(location.search);
const sceneName = qs.get('scene') === 'nature' ? 'nature' : 'street';
const quality = ['low', 'medium', 'high'].includes(qs.get('q')) ? qs.get('q') : 'medium';
const engine = new Engine(document.getElementById('stage'), quality);
engine.autoChecked = true; // no adaptive downgrade during measurements
const cam = engine.camera;
let wb = null, root = [], seed = Number(qs.get('seed') || 7);

const VIEWS = {
  street: {
    overview: { pos: [-28, 24, -36], look: [10, 0, 2] },
    street: { pos: [-21, 1.7, -1.4], look: [10, 3.4, 1.8] },
    facades: { pos: [1, 2.0, -6.5], look: [1, 6.5, 6] },
    garden: { pos: [-4, 8, -31], look: [-4, 0, -13] },
    bridge: { pos: [29, 1.6, -15], look: [35, -0.5, 0] },
    props: { pos: [42.5, 1.7, -7], look: [48, 0.4, 0] },
  },
  nature: {
    overview: { pos: [-55, 34, 62], look: [0, 8, -24] },
    waterfall: { pos: [5, 3.5, -8], look: [0, 8, -36] },
    forest: { pos: [-20, 4, 22], look: [-40, 4, 6] },
    ruins: { pos: [22, 3, 34], look: [32, 2, 18] },
    sky: { pos: [0, 6, 10], look: [0, 34, -50] },
  },
}[sceneName];

// ---------------------------------------------------------------- scenes
async function buildStreet(wb, add) {
  const b = wb.batch(), emitters = [];
  // ground: gentle terrain kept just under the paving, carved by the river (x = 34)
  const river = [[34, -80], [33, -30], [34.5, 0], [33.5, 30], [34, 80]];
  const t = wb.terrain.terrain({ size: 420, res: 150, cx: 10, cz: 0, base: -0.32, amp: 0.22, freq: 0.05,
    plateaus: [[-70, 60, 30, 9], [80, -70, 36, 12], [-90, -60, 34, 7], [110, 70, 40, 10]].map(([x, z, r, h]) => ({ x, z, r, h, fade: 40 })),
    carves: [{ path: river, width: 9, depth: 3, bank: 2.5 }], colors: { low: 0x355a4c, grass: 0x4c8060, high: 0x6a7a90 } }, b);
  wb.environment.river({ path: river, width: 8.5, y: -1.9, heightAt: t.heightAt }, b);
  // the street: three different buildings on the south side, facades lit by the low sun (plan() enforces the variety rules)
  const st = wb.streets.generate({ path: [[-24, 0], [-4, -0.4], [26, 0.6]], width: 6, left: 0, right: 3, seed, lamps: 11 }, b);
  emitters.push(...st.emitters);
  // formal garden north of the street, entrance facing it
  emitters.push(...wb.vegetation.garden({ x: -4, z: -14, w: 16, d: 13, ry: 0, seed: seed + 3 }, b).emitters);
  // stone bridge over the river, continuing the street
  emitters.push(...wb.bridges.generate({ a: new Vector3(27.5, -2.75, 0.6), b: new Vector3(40.5, -2.75, 0.6), width: 3.4, type: 'stone', archDepth: 2.9 }, b).emitters);
  // small square beyond the bridge: procedural furniture
  b.add('cobble', box(12, 0.12, 12), new Matrix4().makeTranslation(47, 0.03, 0), { color: 0xe8e0f0 });
  emitters.push(...wb.props.lampPost(b, { x: 42.5, z: 5, height: 3.4 }).emitters);
  emitters.push(...wb.props.lampPost(b, { x: 51.5, z: -5, height: 3.4 }).emitters);
  emitters.push(...wb.props.marketStall(b, { x: 49, z: -3.2, ry: 0 }).emitters);
  wb.props.well(b, { x: 47, z: 2 });
  wb.props.crate(b, { x: 51.2, z: -1.2, ry: 0.4 }); wb.props.crate(b, { x: 51.6, z: -0.4, ry: 1.1, s: 0.45 });
  wb.props.planter(b, { x: 43, z: -5, w: 1.6 });
  wb.props.statue(b, { x: 52, z: 4, ry: -2.2 });
  // trees behind the houses and across the river
  wb.vegetation.forest({ x: 0, z: 30, r: 16, heightAt: t.heightAt, species: { blossom: 1, violet: 1, cypress: 0.7 }, seed: seed + 5, density: 0.7 }, b);
  wb.vegetation.forest({ x: 58, z: -14, r: 12, heightAt: t.heightAt, species: { amber: 1, willow: 0.6, cypress: 0.5 }, seed: seed + 6, density: 0.7 }, b);
  const rng = wb.rng.fork(404), tufts = [];
  while (tufts.length < 700) {
    const x = rng.range(-30, 62), z = rng.range(-36, 36);
    if (Math.abs(z) < 5.5 && x < 27) continue; // street + sidewalks
    if (x > -13 && x < 5 && z > -21.5 && z < -7) continue; // garden
    if (Math.abs(x - 34) < 6) continue; // river
    if (x > 40.5 && x < 53.5 && Math.abs(z) < 6.5) continue; // square
    if (z > 5 && x > -26 && x < 28 && z < 18) continue; // houses
    tufts.push([x, z]);
  }
  wb.vegetation.grass({ points: tufts, heightAt: t.heightAt, color: 0x5aa07a }, b);
  add(b.build('street-demo'));
  // imported CC0 models (catalogue-gated): bench in the square, barrels by the stall
  await wb.assets.load('painted_wooden_bench', benchGlb);
  await wb.assets.load('barrel_03', barrelGlb);
  add(wb.assets.instance('painted_wooden_bench', { position: new Vector3(45, 0.09, -2.4), ry: 0.25 }));
  add(wb.assets.instance('painted_wooden_bench', { position: new Vector3(44.2, 0.09, 3.6), ry: Math.PI - 0.4 }));
  const m = (x, z, r) => new Matrix4().compose(new Vector3(x, 0.09, z), new Quaternion().setFromEuler(new Euler(0, r, 0)), new Vector3(1, 1, 1));
  add(wb.assets.instanced('barrel_03', [m(50.4, -1.4, 0), m(50.9, -0.6, 1), m(47.8, -4.6, 2), m(-6.5, 4.1, 0.5)]));
  return { emitters, preset: 'dusk', sky: { zenith: 0x1a1440, horizon: 0xd88ab0 } };
}

async function buildNature(wb, add) {
  const b = wb.batch(), emitters = [];
  // a cliff amphitheatre: the plateau edge and the cliff follow the same arc, the waterfall drops at its centre
  const C = { x: 0, z: -92, r: 56 }, arc = [];
  for (let a = 5; a <= 175; a += 10) arc.push([C.x + Math.cos(a * Math.PI / 180) * C.r, C.z + Math.sin(a * Math.PI / 180) * C.r]);
  const river = [[0, -33], [2, -12], [-4, 10], [3, 30], [0, 90]];
  const t = wb.terrain.terrain({ size: 260, res: 150, cx: 0, cz: 0, base: 0.4, amp: 2.2, freq: 0.02, seed,
    plateaus: [{ x: C.x, z: C.z, r: C.r - 1, h: 16, fade: 2 }], carves: [{ path: river, width: 8, depth: 2.6, bank: 4 }],
    colors: { low: 0x3a6a5c, grass: 0x56925f, high: 0x6f8a70, rock: 0x6a5a70 } }, b);
  wb.environment.river({ path: river, width: 7, y: -1.5, heightAt: t.heightAt }, b);
  wb.terrain.cliff({ path: arc, height: 16.5, depth: 5, y: -1, seed }, b);
  // the plateau is crowned with trees, set back from the edge so the cliff line reads (art rule)
  wb.vegetation.forest({ x: C.x, z: C.z, r: C.r - 6, heightAt: t.heightAt, species: { cypress: 1, violet: 0.8, blossom: 0.5 }, seed: seed + 4, density: 0.6 }, b);
  const wf = wb.environment.waterfall({ x: 0, y: 15.6, z: -34.2, drop: 16.6, width: 4 }, b); add(wf.mist);
  wb.vegetation.forest({ x: -38, z: 12, r: 22, heightAt: t.heightAt, avoid: [river], seed: seed + 1, density: 0.85 }, b);
  wb.vegetation.forest({ x: 40, z: -12, r: 16, heightAt: t.heightAt, species: { amber: 1, willow: 1 }, seed: seed + 2, density: 0.8 }, b);
  wb.terrain.rocks({ centers: [[10, -20], [-12, -24], [18, 4], [-16, 40], [24, 50]], size: 1.4, heightAt: t.heightAt, seed }, b);
  wb.environment.ruins({ x: 32, z: 18, y: t.heightAt(32, 18) - 0.2, ry: -0.6, decay: 0.55, seed }, b);
  add(b.build('nature-demo'));
  for (const [x, y, z, r, s] of [[-26, 28, -18, 6, 1], [26, 34, -28, 5, 2], [6, 42, -62, 8, 3]]) {
    const ib = wb.batch(); wb.terrain.floatingIsland({ x: 0, y: 0, z: 0, r, depth: r * 1.4, seed: seed + s, trees: 2 }, ib);
    const g = ib.build('island-' + s); g.position.set(x, y, z); add(g); wb.environment.bob(g, { phase: s * 1.7 });
  }
  const c = wb.environment.cosmic({ x: 0, y: 46, z: -95, scale: 2.2 }); add(c.group); emitters.push(c.emitter);
  return { emitters, preset: 'cosmic', sunDir: [-0.45, 0.35, 0.8], sky: { zenith: 0x120c34, horizon: 0x9a6ad0, nebula: 0.9 } };
}

// ---------------------------------------------------------------- build / dispose
async function build() {
  const t0 = performance.now();
  wb = new WorldBuilder({ seed, quality, catalog });
  const add = (o) => { engine.scene.add(o); root.push(o); };
  const info = await (sceneName === 'nature' ? buildNature : buildStreet)(wb, add);
  add(wb.lighting.rig({ preset: info.preset, sunDir: info.sunDir }));
  wb.lighting.add(info.emitters);
  add(wb.environment.sky(info.sky));
  const buildMs = performance.now() - t0;
  return { buildMs, emitters: info.emitters.length };
}
function dispose() {
  for (const o of root) engine.scene.remove(o);
  root = []; wb?.dispose(); wb = null;
  engine.renderer.renderLists.dispose();
}

// ---------------------------------------------------------------- camera
let yaw = 0, pitch = 0;
function setView(name) {
  const v = VIEWS[name]; if (!v) return false;
  cam.position.set(...v.pos);
  const d = new Vector3(...v.look).sub(cam.position).normalize();
  yaw = Math.atan2(-d.x, -d.z); pitch = Math.asin(d.y);
  return true;
}
let drag = null;
engine.canvas.addEventListener('pointerdown', (e) => { drag = { x: e.clientX, y: e.clientY }; });
addEventListener('pointerup', () => { drag = null; });
addEventListener('pointermove', (e) => {
  if (!drag) return;
  yaw -= (e.clientX - drag.x) * 0.004; pitch = Math.max(-1.4, Math.min(1.4, pitch - (e.clientY - drag.y) * 0.004));
  drag = { x: e.clientX, y: e.clientY };
});

// ---------------------------------------------------------------- loop + stats
const frames = []; let last = performance.now(), buildInfo = null;
function stats() {
  const i = engine.renderer.info, avg = frames.length ? frames.reduce((a, b) => a + b, 0) / frames.length : 0;
  return {
    scene: sceneName, quality, calls: i.render.calls, triangles: i.render.triangles, points: i.render.points,
    geometries: i.memory.geometries, textures: i.memory.textures, programs: i.programs?.length ?? 0,
    frameMs: +avg.toFixed(2), fps: avg ? +(1000 / avg).toFixed(1) : 0, lights: wb?.lighting.count ?? 0, ...buildInfo,
  };
}
const statsEl = document.getElementById('stats');
function frame() {
  const now = performance.now(), dt = Math.min(0.1, (now - last) / 1000); last = now;
  frames.push(dt * 1000); if (frames.length > 60) frames.shift();
  G.uTime.value += dt; G.uBreath.value = Math.sin(G.uTime.value * (Math.PI * 2 / 11));
  cam.rotation.set(pitch, yaw, 0);
  G.uPlayer.value.copy(cam.position);
  wb?.update(dt, cam);
  engine.render(dt);
  if ((frames.length & 15) === 0 && statsEl) { const s = stats(); statsEl.textContent = `${s.calls} draws · ${(s.triangles / 1000).toFixed(0)}k tri · ${s.programs} prog · ${s.fps} i/s`; }
  requestAnimationFrame(frame);
}

document.getElementById('scene').textContent = sceneName;
const viewsEl = document.getElementById('views');
for (const name of Object.keys(VIEWS)) { const bt = document.createElement('button'); bt.textContent = name; bt.onclick = () => setView(name); viewsEl.appendChild(bt); }
setView(qs.get('view') in VIEWS ? qs.get('view') : 'overview');
if (qs.has('shot')) document.body.classList.add('shot');

window.__demo = {
  ready: false, error: null, views: Object.keys(VIEWS), setView, stats, renderer: engine.renderer,
  // free camera for comparison captures (phase 06 « avant » shots)
  setCam(pos, look) { VIEWS.__free = { pos, look }; return setView('__free'); },
  async rebuild() { dispose(); buildInfo = await build(); return stats(); },
  dispose,
};
build().then((info) => { buildInfo = info; window.__demo.ready = true; })
  .catch((e) => { window.__demo.error = String(e?.stack || e); console.error(e); });
if (qs.has('tour')) { let k = 0; setInterval(() => setView(window.__demo.views[++k % window.__demo.views.length]), 6000); }
requestAnimationFrame(frame);
