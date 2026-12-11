// ABSOLUTE STUDIO — production sandbox (dist/studio.html, never in the APK).
// One page where every department's system runs together on the game's own
// engine, player controller and audio engine:
//   world (assembled map, dimensions) · characters (skinned NPCs, animation,
//   faces, navigation, behaviours) · gameplay (interactions, gaze, eyes,
//   puzzles, progression, saves) · narration (dialogue graph, personalities,
//   conversations, triggers) · audio (ambiences, spatial, adaptive music,
//   events) · VFX (particles, dissolve, transformation, perception) · perf.
// Params: ?q=low|medium|high  ?manual=1 (tests step the simulation)  ?audio=1  ?fresh=1 (new save)
// window.__studio is the test API used by tests/browser/studio.test.cjs.
import { Mesh, BoxGeometry, CylinderGeometry, MeshStandardMaterial, Vector3, Color, SphereGeometry } from 'three';
import { Engine } from '../../render/Engine.js';
import { G } from '../../render/glsl.js';
import { tickTime } from '../../core/time.js';
import { Player } from '../../core/Player.js';
import { Input } from '../../core/Input.js';
import { AudioEngine } from '../../audio/AudioEngine.js';
import { EventBus } from '../core/EventBus.js';
import { assembleMap } from '../world/MapAssembler.js';
import { DimensionManager } from '../world/Dimensions.js';
import { NavGrid } from '../characters/Navigation.js';
import { Character } from '../characters/Character.js';
import { sel, seq, cond, act, notice, wander, stepAside, follow } from '../characters/Behavior.js';
import { InteractionSystem } from '../gameplay/InteractionSystem.js';
import { PuzzleSystem } from '../gameplay/PuzzleSystem.js';
import { Progression } from '../gameplay/Progression.js';
import { SaveStore, MemoryStorage } from '../gameplay/SaveStore.js';
import { DialogueGraph, ConversationRunner } from '../narrative/DialogueGraph.js';
import { ConversationManager } from '../narrative/ConversationManager.js';
import { Personality } from '../narrative/Personality.js';
import { TriggerSystem } from '../narrative/TriggerSystem.js';
import { AudioDirector } from '../audio/AudioDirector.js';
import { PerceptionPass } from '../vfx/PerceptionPass.js';
import { VFXDirector } from '../vfx/VFXDirector.js';
import { dissolve, transform, fresnelMaterial } from '../vfx/Shaders.js';
import { PerfMonitor } from '../perf/PerfMonitor.js';
import { auditGeometry, auditTextures, LoadTracker } from '../perf/SceneAudit.js';
import { GLTFExporter } from 'three/examples/jsm/exporters/GLTFExporter.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { createCharacter } from '../characters/CharacterFactory.js';
import { buildLibrary } from '../characters/AnimationLibrary.js';
import { leakCheck } from '../perf/SceneAudit.js';
import { MAP, STONES, PUZZLES, BEATS, PERSONALITIES, DIALOGUES, TRIGGERS } from '../content/demo-content.js';

const qs = new URLSearchParams(location.search);
const quality = ['low', 'medium', 'high'].includes(qs.get('q')) ? qs.get('q') : 'medium';
const manual = qs.has('manual');
const $ = (id) => document.getElementById(id);
const errors = [];
addEventListener('error', (e) => errors.push(String(e.message)));

async function main() {
  const load = new LoadTracker();
  const engine = new Engine($('stage'), quality); engine.autoChecked = true;
  const bus = new EventBus();
  const save = new SaveStore({ prefix: 'aoe.studio.sandbox', bus, storage: qs.has('fresh') ? new MemoryStorage() : (globalThis.localStorage ?? new MemoryStorage()) });
  if (!qs.has('fresh')) save.load();

  // ---------------------------------------------------------------- world
  const map = await load.step('carte', () => assembleMap(MAP, { quality }));
  engine.scene.add(map.group);
  const player = new Player(engine.camera);
  const sp = map.spawn('player'); player.pos.copy(sp.pos); player.yaw = sp.yaw;
  player.pos.y = map.collision.groundHeight(player.pos.x, player.pos.z, 5);
  const input = new Input(engine.canvas); input.enabled = true;
  const dims = new DimensionManager({ bus, initial: MAP.dimension }).bind({ G, fx: engine.fx, player, sky: map.skyMaterial });
  // environmental transformation on every map material (driven during the vision)
  const transformed = [];
  map.group.traverse((o) => { if (o.isMesh && o.material?.isMeshStandardMaterial && !o.material.userData.transform) { transform(o.material, { origin: new Vector3(9.5, 0, 6), radius: 70 }); transformed.push(o.material); } });
  const setTransform = (k) => transformed.forEach((m) => (m.userData.transform.uTransform.value = k));

  // ---------------------------------------------------------------- characters
  const grid = await load.step('navigation', () => new NavGrid(map.collision, { bounds: MAP.bounds, cell: 0.5 }));
  const personalities = Object.fromEntries(Object.entries(PERSONALITIES).map(([k, v]) => [k, new Personality({ ...v, seed: k.length })]));
  const mk = (id, look, seed) => { const s = map.spawn(id); const c = new Character({ id, look, grid, pos: s.pos.toArray(), yaw: s.yaw, seed, bus, personality: personalities[id] }); engine.scene.add(c.group); return c; };
  const chars = { keeper: mk('keeper', 'keeper', 3), walker: mk('walker', 'inhabitant', 5), traveller: mk('traveller', 'traveller', 9) };
  const plazaArea = { x0: -4, z0: -7, x1: 13, z1: 7 };
  chars.keeper.setBehavior(sel(notice({ range: 5 }), act((c) => { c.animator.lookAt(null); c.faceTowards({ x: 4, z: 0 }, 1); return 'running'; })));
  chars.walker.setBehavior(sel(stepAside({ range: 1.8 }), wander({ area: plazaArea, pause: [1.5, 4] })));
  chars.traveller.setBehavior(sel(seq(cond(() => save.has('keeper.met')), follow({ target: (c) => c.player, distance: 3 })), notice({ range: 4 })));
  for (const c of Object.values(chars)) c.agent.neighbours = [...Object.values(chars).filter((o) => o !== c).map((o) => o.agent), { pos: player.pos, radius: 0.45 }];

  // ---------------------------------------------------------------- gameplay
  const occluder = (a, b) => map.collision.raycast(a, b).hit;
  const inter = new InteractionSystem({ bus, occluder });
  const stoneMeshes = {};
  for (const s of STONES) {
    const m = new Mesh(new BoxGeometry(0.7, 2.4, 0.35), dissolve(new MeshStandardMaterial({ color: 0xd8c0a8, emissive: new Color(s.color), emissiveIntensity: 0.05, roughness: 0.8 })));
    m.position.set(s.pos[0], map.collision.groundHeight(s.pos[0], s.pos[2], 3) + 1.2, s.pos[2]); m.name = s.id;
    m.lookAt(4, m.position.y, 0); engine.scene.add(m); stoneMeshes[s.id] = m;
    map.collision.addBox({ x: m.position.x, y: m.position.y, z: m.position.z, hx: 0.45, hy: 1.2, hz: 0.3, ry: m.rotation.y, walkable: false, tag: s.id });
    inter.add({ id: s.id, kind: 'gaze', label: s.label, pos: m.position.clone().setY(m.position.y + 0.3), radius: 0.6, range: 14, dwell: 1.2,
      onFocus: () => (m.material.emissiveIntensity = 0.6), onBlur: () => (m.material.emissiveIntensity = 0.05), enabled: () => !save.has('puzzle.stones.solved') });
  }
  const wellPos = new Vector3(9.5, 0.5, 6);
  inter.add({ id: 'well.listen', kind: 'blink', radius: 2.6, pos: wellPos, minClosed: 1.2, enabled: () => save.has('puzzle.stones.solved') && !save.has('puzzle.well.solved') });
  inter.add({ id: 'keeper.talk', kind: 'use', label: 'Parler', radius: 0.5, range: 3.5, pos: () => chars.keeper.headPosition(), enabled: () => !convs.busy });
  const aura = new Mesh(new SphereGeometry(1.4, 24, 16), fresnelMaterial({ color: 0x40e0ff })); aura.position.copy(wellPos).setY(1.2); aura.visible = false; engine.scene.add(aura);

  const puzzles = new PuzzleSystem({ bus, save });
  PUZZLES.forEach((p) => puzzles.add(p));
  const story = new Progression({ bus, save, beats: BEATS });

  // ---------------------------------------------------------------- narration
  const ui = makeUI();
  const convs = new ConversationManager({ bus, clock: () => G.uTime.value });
  const talk = (id, priority = 'main') => {
    const runner = new ConversationRunner(DIALOGUES[id], { adapters: ui, save, personalities, bus, actors: { keeper: chars.keeper } });
    return convs.request({ id, priority, run: () => runner.run(), cancel: () => runner.cancel(), cooldown: 2 });
  };
  bus.on('interact.use', (p) => { if (p.id === 'keeper.talk') talk('keeper-intro'); });
  const dimensionVision = async (id, a) => {
    aura.visible = true;
    await dims.go(id, a.duration ?? 3);
    for (let k = 0; k <= 1; k += 0.05) { setTransform(k); await wait(0.05); }
    await wait(2); await dims.go(MAP.dimension, 3);
    for (let k = 1; k >= 0; k -= 0.05) { setTransform(k); await wait(0.05); }
    setTransform(0); aura.visible = false;
  };
  const triggers = new TriggerSystem({ bus, save, handlers: { dialogue: (id) => talk(id), dimension: (id, a) => dimensionVision(id, a) } });
  TRIGGERS.forEach((t) => triggers.add(t));
  // stones dissolve away once the sequence is right
  bus.on('puzzle.solved', async (p) => { if (p.id !== 'stones') return; for (let k = 0; k <= 1.0001; k += 0.04) { for (const m of Object.values(stoneMeshes)) m.material.userData.dissolve.uDissolve.value = k; await wait(0.05); } });
  bus.on('puzzle.progress', (p) => { if (p.id === 'stones') Object.values(stoneMeshes)[Math.round(p.k * 3) - 1]?.material.emissive.multiplyScalar(1.6); });
  bus.on('dialogue.line', () => audio.director?.duck(true)); bus.on('dialogue.end', () => audio.director?.duck(false));

  // ---------------------------------------------------------------- audio
  const audio = { engine: new AudioEngine(), director: null, started: false };
  audio.start = async () => {
    if (audio.started) return; audio.started = true;
    await audio.engine.resume();
    const D = (audio.director = new AudioDirector(audio.engine, { bus }));
    D.defineAmbience('street', [{ type: 'bandpass', freq: 500, q: 0.5, gain: 0.04 }]);
    D.defineAmbience('plaza', [{ type: 'bandpass', freq: 900, q: 0.7, gain: 0.03 }, { kind: 'drone', freqs: [110, 165], gain: 0.02 }]);
    D.defineAmbience('garden', [{ type: 'highpass', freq: 2500, q: 0.4, gain: 0.02 }]);
    D.defineAmbience('well', [{ kind: 'drone', freqs: [55, 82.5], gain: 0.05, cutoff: 300 }]);
    D.emitter({ pos: { x: 4, y: 0.8, z: 0 }, kind: 'noise', freq: 1800, gain: 0.25, ref: 3, occluder: (a, b) => map.collision.raycast(a, b).hit }); // fountain
    D.map('interact.aligned', 'chime');
    D.map('puzzle.failed', 'fail');
    D.map('puzzle.solved', 'solve', { quantize: 4 });
    D.map('player.eyesReopened', 'blink');
    D.map('dimension.leave', 'transition');
    D.map('npc.stepAside', 'step');
    D.startMusic('threshold', { intensity: 0.2 });
    bus.on('dimension.enter', (p) => D.setMood(dims.defs[p.id].music));
  };
  if (qs.has('audio')) audio.start();

  // ---------------------------------------------------------------- VFX
  const pp = PerceptionPass.install(engine);
  const vfx = new VFXDirector({ bus, scene: engine.scene, camera: engine.camera, perception: pp, quality: engine.q.particles,
    positions: (id) => (id === 'stones' ? new Vector3(4, 2, 0) : id === 'well' ? wellPos.clone().setY(1.5) : null) });
  vfx.emitter('dust', { position: new Vector3(4, 2.5, 0) });
  vfx.emitter('motes', { position: wellPos.clone().setY(1.5) });
  vfx.emitter('embers', { position: new Vector3(4, 0.6, -21) });

  // ---------------------------------------------------------------- perf
  const perf = new PerfMonitor(engine.renderer);

  // ---------------------------------------------------------------- frame
  let zone = null, eyesForced = null;
  function step(dt) {
    G.uTime.value += dt; tickTime(); bus.tick(dt);
    if (!manual || driving) player.update(dt, input, map.world);
    else player.applyCamera(dt);
    if (map.collision.fellOut(player.pos.y)) { const s = map.spawn('player'); player.pos.copy(s.pos); player.vel.set(0, 0, 0); bus.emit('player.respawn', {}); }
    const want = eyesForced ?? (input.eyesHeld() && !ui.choosing ? 1 : 0);
    G.uEyes.value += (want - G.uEyes.value) * (1 - Math.exp(-dt * (want ? 3.2 : 5)));
    if (eyesForced !== null) G.uEyes.value = eyesForced;
    engine.fx.uEyes.value = G.uEyes.value * 0.94; engine.fx.uLids.value = 1 - G.uEyes.value * 0.9;
    audio.engine.ready && audio.engine.setEyesClosed(G.uEyes.value);
    G.uPlayer.value.copy(player.pos);
    const fwd = engine.camera.getWorldDirection(new Vector3());
    inter.update(dt, { eye: engine.camera.position, forward: fwd, player: player.pos, eyes: G.uEyes.value, speed: Math.hypot(player.vel.x, player.vel.z) });
    const ring = $('ring'); ring.style.borderColor = inter.focus ? `rgba(64,224,255,${0.25 + inter.progress * 0.75})` : 'rgba(64,224,255,.15)';
    $('prompt').textContent = inter.focus?.kind === 'use' ? `E — ${inter.focus.label}` : inter.focus?.label || '';
    const pv = { x: player.vel.x, z: player.vel.z };
    for (const c of Object.values(chars)) { c.update(dt, { player: player.pos, playerVel: pv }); c.personality?.update(dt); }
    triggers.update(dt, { player: player.pos });
    const z = map.zoneAt(player.pos.x, player.pos.z);
    if ((z?.id ?? null) !== zone) { if (zone) bus.emit('zone.exit', { id: zone }); zone = z?.id ?? null; if (z) { bus.emit('zone.enter', { id: z.id }); audio.director?.setAmbience(z.ambience); if (z.music != null) audio.director?.setIntensity(z.music); } }
    dims.update(dt);
    if (audio.director) { audio.engine.updateListener(engine.camera); audio.director.updateSpatial(engine.camera.position); audio.director.update(dt); }
    vfx.setEyes(G.uEyes.value); vfx.update(dt);
    map.update(dt, engine.camera);
    for (const m of Object.values(stoneMeshes)) m.visible = m.material.userData.dissolve.uDissolve.value < 1;
    aura.material.uniforms.uTime.value = G.uTime.value;
    save.tick(dt);
  }
  function render(dt) {
    engine.render(dt);
    perf.frame(dt);
    if (!manual || qs.has('hud')) perf.overlay($('hud'));
  }
  let driving = false;
  const waiters = [];
  function wait(sec) { return new Promise((r) => waiters.push({ t: G.uTime.value + sec, r })); }
  function flushWaits() { for (let i = waiters.length - 1; i >= 0; i--) if (G.uTime.value >= waiters[i].t) { waiters[i].r(); waiters.splice(i, 1); } }

  $('loading').classList.add('gone');
  if (!manual) {
    $('start').classList.remove('gone');
    $('start').onclick = () => { $('start').classList.add('gone'); audio.start(); engine.canvas.requestPointerLock?.(); };
    input.on?.('interact', () => inter.use());
    let last = performance.now();
    const loop = (now) => { const dt = Math.min(0.05, (now - last) / 1000); last = now; step(dt); flushWaits(); render(dt); requestAnimationFrame(loop); };
    requestAnimationFrame(loop);
  }

  // ---------------------------------------------------------------- test API
  window.__studio = {
    bus, save, player, map, chars, inter, puzzles, story, dims, convs, ui, audio, vfx, perf, pp, grid, engine, personalities, errors,
    load: load.report(),
    // advance the simulation by `sec` seconds at a fixed rate; render the last frame only
    async advance(sec, { fps = 30, render: r = true, drive = false } = {}) {
      driving = drive; const dt = 1 / fps; const n = Math.max(1, Math.round(sec * fps));
      // yield to scripted coroutines (waits resolved this frame) before the next frame
      for (let i = 0; i < n; i++) { step(dt); flushWaits(); for (let k = 0; k < 4; k++) await Promise.resolve(); }
      await new Promise((res) => setTimeout(res, 0)); flushWaits();
      if (r) render(dt);
      driving = false;
    },
    render(dt = 1 / 30) { render(dt); },
    teleport(x, z, yaw = player.yaw, pitch = 0) { player.pos.set(x, map.collision.groundHeight(x, z, 5), z); player.vel.set(0, 0, 0); player.yaw = yaw; player.pitch = pitch; player.applyCamera(0); },
    lookAt(p) { const e = engine.camera.position; const dx = p.x - e.x, dy = p.y - e.y, dz = p.z - e.z; player.yaw = Math.atan2(-dx, -dz); player.pitch = Math.atan2(dy, Math.hypot(dx, dz)); player.applyCamera(0); },
    camera(pos, look) { player.override = (cam) => { cam.position.set(...pos); cam.lookAt(...look); }; player.applyCamera(0); },
    freeCamera(off) { if (off) player.override = null; },
    setEyes(v) { eyesForced = v; },
    keys(codes, on = true) { for (const c of [].concat(codes)) (on ? input.keys.add(c) : input.keys.delete(c)); },
    use: () => inter.use(),
    talk, setTransform, stones: stoneMeshes,
    // classes for tests that build their own objects (offline audio, GLB export, leak checks)
    lib: { AudioEngine, AudioDirector, EventBus, createCharacter, buildLibrary, GLTFExporter, GLTFLoader, assembleMap, leakCheck, MAP },
    audit: () => ({ geometry: auditGeometry(engine.scene), textures: (({ list, ...r }) => r)(auditTextures(engine.scene)) }),
    state: () => ({ pos: player.pos.toArray(), y: player.pos.y, yaw: player.yaw, zone, eyes: G.uEyes.value, dimension: dims.current, beats: BEATS.map((b) => [b.id, story.done(b.id)]),
      stones: puzzles.isSolved('stones'), well: puzzles.isSolved('well'), flags: { ...save.flags }, events: bus.history.length, errors: [...errors] }),
  };
  window.__studioReady = true;
}

// minimal on-screen dialogue adapter (subtitles + choices). In manual mode tests answer via ui.answer()
function makeUI() {
  const ui = { choosing: false, pending: null, lines: [], instant: manual };
  ui.say = async (who, text, node) => {
    const name = node?.speakerName || who;
    $('sub').innerHTML = `<b>${name === 'keeper' ? 'La Gardienne des stèles' : name}</b>${text.replace(/</g, '&lt;')}`; $('sub').classList.add('on');
    ui.lines.push(text);
    await new Promise((r) => (ui.instant ? setTimeout(r, 0) : setTimeout(r, 900 + text.length * 45)));
    $('sub').classList.remove('on');
  };
  ui.choose = (options, { timeout = 16, allowSilence = true } = {}) => new Promise((resolve) => {
    ui.choosing = true; const box = $('choices'); box.innerHTML = '';
    const done = (r) => { ui.choosing = false; box.innerHTML = ''; ui.pending = null; clearTimeout(timer); resolve(r); };
    options.forEach((o, i) => { const b = document.createElement('button'); b.textContent = `${i + 1}. ${o}`; b.onclick = () => done({ index: i }); box.appendChild(b); });
    const timer = allowSilence && !manual ? setTimeout(() => done({ silence: true }), timeout * 1000) : null;
    ui.pending = { options, done, allowSilence };
  });
  ui.answer = (r) => ui.pending?.done(typeof r === 'number' ? { index: r } : r);
  ui.wait = (s) => new Promise((r) => setTimeout(r, manual ? 0 : s * 1000));
  ui.call = () => {};
  return ui;
}

main().catch((e) => { console.error(e); const l = document.getElementById('loading'); l.textContent = 'Erreur : ' + e.message; window.__studioError = String(e.stack || e); });
