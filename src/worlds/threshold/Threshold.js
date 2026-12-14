// Chapter 1 — LE SEUIL : « Et si rien n'attendait après la mort ? »
// World logic: builds the city, wires the systems (gaze, blink, dialogue,
// save), the companion and the inhabitants, and runs the six acts.
//
//   I   L'Éveil         shore islet → cliff stairs             checkpoint 'shore'
//   II  La Ville        market, plaza, quarters, 3 encounters  'city'
//   III Les Souvenirs   Temple of Memory: gaze + eyes closed   'temple'
//   IV  Le Miroir       the city comes undone, hidden bridge   'mirror'
//   V   La Conversation the observatory, the Entity           'conversation'
//   VI  Le Choix        three stars, the portal, A or B        'choice'
import { Group, HemisphereLight, DirectionalLight, PointLight, Vector3, Color, Mesh, BoxGeometry, PlaneGeometry, ShaderMaterial, AdditiveBlending, DoubleSide } from 'three';
import { G } from '../../render/glsl.js';
import { damp } from '../../core/noise.js';
import { gwait as wait, gtween as tween } from '../../core/time.js';
import { IS_TOUCH } from '../../core/Input.js';
import { createSky, createIris } from '../awakening/Sky.js';
import { createOcean } from '../awakening/Ocean.js';
import { createMonoliths } from '../awakening/Rocks.js';
import { createJellies, createMotes } from '../awakening/Life.js';
import { cityMaterials } from './materials.js';
import { buildCity, P, Y } from './City.js';
import { Kai } from '../../actors/Kai.js';
import { Inhabitant } from '../../actors/Inhabitant.js';
import { DialogueSystem } from '../../systems/DialogueSystem.js';
import { GazeSystem } from '../../systems/GazeSystem.js';
import { BlinkSystem } from '../../systems/BlinkSystem.js';
import { SaveSystem } from '../../systems/SaveSystem.js';
import { createStatue, createShard, updateShard, createLightStructures, createStars, createEntity, lightPoints, sampleShapes, figureShapes } from './props.js';
import { CityAudio } from './CityAudio.js';
import * as S from './story.js';

const V = (x, y, z) => new Vector3(x, y, z);
const T = Y.temple, O = Y.obs, R = Y.city;
const HALL = V(36, T, 0);

export class Threshold {
  constructor(game) {
    this.game = game;
    this.name = 'threshold';
    this.t = 0;
    this.act = 0;
    this.cinematic = true;
    this.save = new SaveSystem();
    game.save = this.save;
    this.pois = [];
    this.barkCD = 0;
    this.kaiQuietT = 0;
    this.progressT = 0;
  }

  // ================================================================== BUILD
  build() {
    const { engine } = this.game;
    const scene = engine.scene, q = engine.q;
    this.root = new Group(); scene.add(this.root);

    G.uSunDir.value.set(0.12, 0.2, -1).normalize();
    G.uFogColor.value.set(0x2a1a44);
    G.uFogSun.value.set(0xf0a080);
    G.uFogDensity.value = 0.0021;
    G.uIris.value = 0.15; G.uFlow.value = 0; G.uWorldGlow.value = 1; G.uReality.value = 0; G.uLayer.value = 0;
    this.fogBase = new Color(0x2a1a44); this.fogMirror = new Color(0x3a1440); this.fogLayer = new Color(0x0e2a3e);

    // phase 07 (D-004 step 2): the lab's dusk rig: violet ground bounce (#3F2F7B family) and a teal fill opposite the sun
    const hemi = new HemisphereLight(0x8a70d0, 0x3a1f48, 1.25);
    const sun = new DirectionalLight(0xffc29a, 2.2); sun.position.copy(G.uSunDir.value).multiplyScalar(200);
    const fill = new DirectionalLight(0x5aa8c8, 0.8); fill.position.set(-0.6, 0.5, 0.8).multiplyScalar(200);
    this.root.add(hemi, sun, fill);
    this.hemi = hemi; this.sun = sun;
    this.pool = [];
    for (let i = 0; i < 4; i++) { const l = new PointLight(0xffb070, 0, 13, 1.6); this.root.add(l); this.pool.push(l); }

    this.sky = createSky(); this.root.add(this.sky);
    this.iris = createIris(); this.root.add(this.iris);
    this.sea = createOcean(engine); this.root.add(this.sea);
    this.monoliths = createMonoliths(q); this.root.add(this.monoliths);
    this.jellies = createJellies(10); this.jellies.position.set(0, 0, -60); this.root.add(this.jellies);
    this.motes = createMotes(q); this.root.add(this.motes);

    this.M = cityMaterials(q);
    this.city = buildCity(this.game, this.M);
    this.root.add(this.city.group);
    this.ground = this.city.ground;

    this.buildProps();
    this.buildActors();
    this.buildSystems();

    engine.camera.layers.enable(1);
    this.sea.camera.layers.set(0);
    for (const o of [this.motes]) o.layers.set(1);
    this.root.traverse((o) => { if (o.name === 'flowers' || o.name === 'grass' || o.isPoints || o.isLineSegments) o.layers.set(1); });
    // actors stay out of the sea reflection too (it only shows the city's silhouette): halves their cost
    for (const a of [this.kai.root, ...this.everyone.map((n) => n.root), this.statue, ...this.shards]) a.traverse((o) => o.layers.set(1));

    engine.bloom.strength = 0.75; engine.bloom.threshold = 1.0; engine.bloom.radius = 0.65;
    engine.raysStrength = 0.45;
    this.prTargets = [this.motes.userData, this.jellies.userData, this.monoliths.userData.falls.userData, ...this.city.prTargets, ...this.pointProps.map((p) => p.userData)];
    this.onSize(engine.width * engine.pr, engine.height * engine.pr);
  }

  buildProps() {
    const M = this.M, root = this.root;
    this.pointProps = [];
    const addPts = (p) => { root.add(p); this.pointProps.push(p); return p; };
    // act I: the inscribed stele at the foot of the stairs
    const stele = new Mesh(new BoxGeometry(1.0, 1.9, 0.35), M.stone); stele.position.set(-3.4, Y.shore + 0.95, 68.6); stele.rotation.y = 0.35; root.add(stele);
    this.ground.post({ x: -3.4, z: 68.6, r: 0.6 });
    this.steleGlow = new Mesh(new PlaneGeometry(0.7, 1.2), new ShaderMaterial({
      uniforms: { uTime: G.uTime, uK: { value: 0.15 } }, transparent: true, depthWrite: false, blending: AdditiveBlending,
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
      fragmentShader: `uniform float uTime; uniform float uK; varying vec2 vUv;
        float h(vec2 p){ return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5); }
        void main(){ vec2 g = vec2(floor(vUv.x * 6.0), floor(vUv.y * 11.0)); vec2 f = fract(vec2(vUv.x * 6.0, vUv.y * 11.0));
          float glyph = step(0.5, h(g)) * step(abs(f.x - 0.5), 0.3) * step(abs(f.y - 0.5), 0.12) + step(0.7, h(g + 3.1)) * step(abs(f.x - 0.5), 0.07) * step(abs(f.y - 0.5), 0.35);
          gl_FragColor = vec4(vec3(1.0, 0.75, 0.45) * glyph * uK * 3.0, 1.0); }`,
    }));
    this.steleGlow.position.set(-3.4 + Math.sin(0.35) * 0.18, Y.shore + 1.05, 68.6 + Math.cos(0.35) * 0.18); this.steleGlow.rotation.y = 0.35; root.add(this.steleGlow);

    // the temple doorway veil (closed until the city has been heard)
    this.veil = new Mesh(new PlaneGeometry(3.4, 4.4), new ShaderMaterial({
      uniforms: { uTime: G.uTime, uOpen: { value: 0 } }, transparent: true, depthWrite: false, blending: AdditiveBlending, side: DoubleSide,
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
      fragmentShader: `uniform float uTime; uniform float uOpen; varying vec2 vUv;
        void main(){ float w = sin(vUv.y * 40.0 + sin(vUv.x * 9.0 + uTime) * 2.0 - uTime * 1.5) * 0.5 + 0.5;
          float edge = smoothstep(0.0, 0.15, vUv.x) * smoothstep(1.0, 0.85, vUv.x) * smoothstep(1.0, 0.8, vUv.y);
          gl_FragColor = vec4(vec3(0.5, 0.85, 1.0) * (0.12 + w * 0.2) * edge * (1.0 - uOpen), 1.0); }`,
    }));
    this.veil.position.set(26.9, T + 2.2, 0); this.veil.rotation.y = Math.PI / 2; root.add(this.veil);
    this.ground.solid({ x: 26.9, z: 0, hw: 0.3, hd: 1.9, c: 1, s: 0, y0: T - 1, y1: T + 5, enabled: () => !this.save.has('templeOpen') });

    // the hidden door of the empty house: a wall that is not there
    const dz = -22.6 + 2.5 + 0.06;
    this.doorWall = new Mesh(new PlaneGeometry(1.5, 2.6), M.plaster); this.doorWall.position.set(-30, Y.upper + 1.6, dz); root.add(this.doorWall);
    this.ground.solid({ x: -30, z: dz, hw: 0.85, hd: 0.2, c: 1, s: 0, y0: Y.upper - 1, y1: Y.upper + 4, enabled: () => !this.save.has('doorOpen') });

    // the statue and the shards of the Temple of Memory
    this.statue = createStatue(M, P.statue.clone().add(V(-0.6, 0, 0)), -Math.PI / 2); root.add(this.statue);
    this.statue.userData.face.userData.show.value = 0;
    this.pointProps.push(this.statue.userData.face);
    this.ground.post({ x: P.statue.x - 0.6, z: P.statue.z, r: 1.6 });
    this.shards = [V(31, T + 2.1, -8.75), V(36, T + 2.1, 8.75), V(41, T + 2.1, -8.75)].map((p) => { const s = createShard(p); root.add(s); return s; });
    this.shardCenter = V(36, T + 2.4, 0);
    // memory scenes, drawn in light
    this.memChild = addPts(lightPoints(sampleShapes([
      ...figureShapes(35.2, -0.6, { y: T, arm: 0.6 }), ...figureShapes(35.9, 0.3, { y: T, s: 0.6, arm: 0.6 }),
      ['line', 36.0, T + 0.85, 0.35, 37.8, T + 5.2, 2.0, 120], ['line', 37.8, T + 5.6, 2.0, 38.3, T + 5.0, 2.2, 30], ['line', 38.3, T + 5.0, 2.2, 37.8, T + 4.4, 2.0, 30], ['line', 37.8, T + 4.4, 2.0, 37.3, T + 5.0, 1.8, 30], ['line', 37.3, T + 5.0, 1.8, 37.8, T + 5.6, 2.0, 30],
    ]), { color: 0xffd2a0, color2: 0x9fe8ff }));
    this.memLost = addPts(lightPoints(sampleShapes([
      ['box', 33.0, T + 0.45, 4.6, 2.4, 0.1, 0.7, 220], ['line', 31.9, T, 4.4, 31.9, T + 0.45, 4.4, 20], ['line', 34.1, T, 4.4, 34.1, T + 0.45, 4.4, 20],
      ...figureShapes(32.4, 4.6, { y: T, sit: true }),
    ]), { color: 0x9fe8ff, color2: 0xc8b8ff }));
    const table = [['box', 39.2, T + 0.8, -3.2, 2.6, 0.08, 1.4, 260]];
    for (const [x, z] of [[38.2, -4.4], [40.2, -4.4], [38.2, -2.0]]) table.push(...figureShapes(x, z, { y: T, sit: true, s: 0.95 }));
    this.memHappy = addPts(lightPoints(sampleShapes(table), { color: 0xffc890, color2: 0xff9fc8 }));
    this.memHappyEmpty = addPts(lightPoints(sampleShapes(figureShapes(40.2, -2.0, { y: T, sit: true, s: 0.95 })), { color: 0xffffff, color2: 0x9fe8ff, size: 16 }));
    this.structures = createLightStructures(HALL.x, T + 0.02, HALL.z); root.add(this.structures);
    // the silhouette that stands behind the Archiviste
    this.elias = addPts(lightPoints(sampleShapes(figureShapes(0, 0, { arm: 0.15 })), { color: 0x9fe8ff, color2: 0xffffff, size: 22 }));
    // the observatory: three stars and the Entity
    this.stars = createStars(V(0, O + 2, -58), [V(-0.55, 0.5, -1), V(0.12, 0.72, -1), V(0.62, 0.42, -1)]);
    this.stars.visible = false; root.add(this.stars);
    this.entity = createEntity(V(0, O + 3.4, -64)); this.entity.visible = false; root.add(this.entity);
    this.pointProps.push(this.entity.userData.dust);
  }

  buildActors() {
    const root = this.root;
    this.kai = new Kai(this.game); root.add(this.kai.root);
    Inhabitant.cullDistance = this.game.engine.q.label === 'Basse' || this.game.engine.qualityKey === 'low' ? 26 : 42;
    this.kai.place(P.kaiStart);
    this.kai.idleAt(P.kaiStart);
    const I = (d) => { const i = new Inhabitant(d); root.add(i.root); return i; };
    const path = (...pts) => pts.map(([x, z, y = R]) => V(x, y, z));
    this.npc = {
      arch: I({ id: 'arch', kind: 'elder', pos: V(15.2, R, 4.2), face: -Math.PI / 2 + 0.3, palette: 1, hue: 0.55, notice: 7 }),
      veil: I({ id: 'veil', kind: 'adult', pos: V(1.6, R, -21.0), face: Math.PI, palette: 4, hue: 0.6, hat: true, notice: 4 }),
      enfant: I({ id: 'enfant', kind: 'child', pos: V(-27.6, Y.upper, -15.2), face: 0.6, palette: 6, hue: 0.9, notice: 8 }),
      lueurs: I({ id: 'lueurs', kind: 'adult', pos: V(-6.1, R, 26.5), face: Math.PI / 2, palette: 2, hue: 0.08, notice: 6 }),
      horloger: I({ id: 'horloger', kind: 'elder', pos: V(6.1, R, 33), face: -Math.PI / 2, palette: 5, hue: 0.12, hat: true, notice: 6 }),
    };
    this.npc.veil.lookAtPos = V(0, O + 8, -58);
    const residents = [
      // market: merchants and shoppers
      { id: 'm1', pos: V(-6.1, R, 20), face: Math.PI / 2, palette: 3, pool: 'merchant' },
      { id: 'm2', pos: V(6.1, R, 20), face: -Math.PI / 2, palette: 8, pool: 'merchant' },
      { id: 'm3', pos: V(6.1, R, 26.5), face: -Math.PI / 2, palette: 0, pool: 'merchant' },
      { id: 'm4', pos: V(-6.1, R, 33), face: Math.PI / 2, palette: 9, pool: 'merchant' },
      { id: 's1', pos: V(-2, R, 36), palette: 7, path: path([-2.4, 36], [-2.6, 27], [-1.8, 18], [2.2, 14], [2.4, 24], [2.0, 34]), pause: 3, pool: 'resident' },
      { id: 's2', pos: V(2, R, 22), palette: 2, path: path([2.4, 22], [2.0, 31], [-2.0, 33], [-2.4, 24]), pause: 4, pool: 'resident' },
      { id: 's3', pos: V(-3, R, 27), kind: 'child', palette: 6, path: path([-3, 27], [-1, 19], [3, 13], [1, 27]), pause: 1, pool: 'child' },
      { id: 'p1', pos: V(-1.3, R, 30.2), face: Math.PI / 2, palette: 1, partner: 'p2', pair: 5, talkSide: 0 },
      { id: 'p2', pos: V(0.2, R, 30.4), face: -Math.PI / 2, palette: 4, partner: 'p1', talkSide: 1 },
      // plaza
      { id: 'q1', pos: V(5.4, R, 5.4), face: -2.4, kind: 'elder', palette: 5, partner: 'q2', pair: 4, talkSide: 0, pool: 'elder' },
      { id: 'q2', pos: V(6.8, R, 3.9), face: -2.2, kind: 'elder', palette: 9, partner: 'q1', talkSide: 1, pool: 'elder' },
      { id: 'q3', pos: V(-12, R, 8), palette: 0, path: path([-12, 8], [-4, 11.5], [8, 11], [12, 2], [9, -9], [-2, -11.5], [-11, -4]), pause: 2.5, pool: 'resident' },
      { id: 'q4', pos: V(10, R, -6), palette: 3, path: path([10, -6], [12.5, 6], [3, 12], [-9, 10], [-12, -2], [-4, -11], [7, -11]), pause: 3.5, pool: 'resident' },
      { id: 'q5', pos: V(-5.6, R, -5.0), face: 0.8, palette: 8, partner: 'q6', pair: 0, talkSide: 0 },
      { id: 'q6', pos: V(-4.4, R, -6.4), face: 2.4, palette: 2, partner: 'q5', talkSide: 1 },
      { id: 'q7', pos: V(-2, R, 13), kind: 'child', palette: 7, path: path([-2, 13], [4, 8.5], [8, 13], [2, 15]), pause: 0.8, pool: 'child' },
      // residential quarter, upper square, garden, temple steps
      { id: 'r1', pos: V(-24, R, -2), palette: 6, path: path([-22, -2.5], [-44, -2.5], [-44, 2.6], [-22, 2.6]), pause: 4, pool: 'resident' },
      { id: 'r2', pos: V(-38, R, 1), face: 0, kind: 'elder', palette: 1, partner: 'r3', pair: 1, talkSide: 0, pool: 'elder' },
      { id: 'r3', pos: V(-38, R, 2.4), face: Math.PI, palette: 3, partner: 'r2', talkSide: 1 },
      { id: 'u1', pos: V(-33.5, Y.upper, -14), palette: 9, path: path([-33.5, -14, Y.upper], [-25, -13, Y.upper], [-25, -17.5, Y.upper], [-34, -17.5, Y.upper]), pause: 5, pool: 'resident' },
      { id: 'g1', pos: V(-22.4, R, 20.2), face: Math.PI, palette: 4, partner: 'g2', pair: 2, talkSide: 0 },
      { id: 'g2', pos: V(-21.4, R, 20.4), face: Math.PI, palette: 0, partner: 'g1', talkSide: 1 },
      { id: 't1', pos: V(14.6, R, -3.8), face: -Math.PI / 2, kind: 'elder', palette: 7, pool: 'elder' },
    ];
    this.residents = residents.map((d) => { const i = I({ notice: 5, ...d }); i.pool = d.pool || null; i.pair = d.pair; return i; });
    const byId = Object.fromEntries(this.residents.map((r) => [r.id, r]));
    for (const r of this.residents) if (r.def.partner) r.partner = byId[r.def.partner];
    this.everyone = [...Object.values(this.npc), ...this.residents];
  }

  buildSystems() {
    const g = this.game;
    this.dialog = new DialogueSystem(g);
    this.gaze = new GazeSystem(g);
    this.blink = new BlinkSystem(g);
    for (const [id, def] of Object.entries(S.SPEAKERS)) this.dialog.speaker(id, { ...def });
    this.dialog.speakers.kai.actor = this.kai;
    for (const id of ['arch', 'veil', 'enfant', 'lueurs', 'horloger']) this.dialog.speakers[id].actor = this.npc[id];
    this.dialog.speakers.entite.actor = this.entity.userData;
    this.dialog.on('kaiGesture', (a) => this.kai.gestureDo(a));
    // line of sight for the gaze: houses and walls block it
    this.gaze.blocked = (from, to) => this.occluded(from, to);
    const sv = this.save;
    const talk = (id, label, pick) => this.gaze.add({
      id: 'talk-' + id, pos: () => this.npc[id].headPosition(), radius: 0.75, range: 5.5, label, once: false,
      enabled: () => this.npc[id].visible && !this.dialog.busy && this.act >= 2,
      act: () => this.talkTo(id, pick()),
    });
    talk('arch', 'Parler à l\'Archiviste', () => (sv.has('sawElias') && !sv.has('elias') ? ['elias', S.ARCH_ELIAS] : !sv.has('metArch') ? ['first', S.ARCH_1] : this.act === 3 ? ['temple', S.TEMPLE_ARCH] : ['again', S.ARCH_AGAIN]));
    talk('veil', 'Parler au Veilleur', () => (!sv.has('metVeil') ? ['first', S.VEIL_1] : this.act >= 4 ? ['mirror', S.MIRROR_VEIL] : ['again', S.VEIL_AGAIN]));
    talk('enfant', 'Parler à l\'Enfant', () => (!sv.has('metEnfant') ? ['first', S.ENFANT_1] : sv.has('doorOpen') && !sv.has('enfantAfter') ? ['after', S.ENFANT_AFTER] : ['again', S.ENFANT_AGAIN]));
    talk('lueurs', 'Parler à la marchande', () => ['m', S.LUEURS]);
    talk('horloger', 'Parler à l\'horloger', () => ['h', S.HORLOGER]);

    // ---- gaze, level 1: observing ----
    const observe = (id, pos, label, opt = {}) => this.gaze.add({ id, pos, radius: opt.radius || 1.2, range: opt.range || 16, dwell: 1.2, level: 1, label, enabled: opt.enabled, onAligned: opt.onAligned });
    this.gaze.add({ id: 'column', pos: V(-7, Y.shore + 1.6, 74), radius: 1.0, range: 18, dwell: 1.1, level: 1, label: 'Une colonne qui ne soutient plus rien.', onAligned: () => this.dialog.run(S.SHORE_COLUMN, { focus: false }), onFocus: () => this.teachGaze() });
    observe('fountain-obs', V(0, R + 4.6, 0), 'L\'eau monte, et ne retombe pas.', { radius: 1.8, range: 22 });
    observe('tree-obs', V(-9.5, R + 9, -9.5), 'Un arbre plus vieux que la ville.', { radius: 4, range: 30 });
    observe('obs-far', V(0, O + 6, -58), 'L\'observatoire. Le pont s\'arrête avant.', { radius: 5, range: 60, enabled: () => !this.city.bridgeOn.v });
    observe('waterfall-obs', V(-50, R - 3, -8), 'Une cascade qui tombe dans le ciel.', { radius: 2.5, range: 20 });
    observe('clocks', V(4.9, R + 1.4, 33), 'Des horloges sans aiguilles.', { radius: 1.2, range: 8 });
    observe('lights', V(-4.9, R + 1.4, 26.5), 'Des lueurs en bocal. Certaines battent.', { radius: 1.2, range: 8 });
    // ---- gaze, level 2: the stele (prolonged reveal) ----
    this.gaze.add({ id: 'stele', pos: this.steleGlow.position, radius: 0.8, range: 10, dwell: 2.2, level: 2, label: 'Une inscription effacée',
      glow: (k) => (this.steleGlow.material.uniforms.uK.value = 0.15 + k),
      onAligned: async () => { this.steleGlow.material.uniforms.uK.value = 1.6; this.game.audio.revelation(74); await this.game.ui.fragment(['ICI, PERSONNE N\'EST ARRIVÉ PAR HASARD.'], { hold: 4200 }); this.dialog.run(S.SHORE_STONE, { focus: false }); } });
    // ---- the drawing in the empty house ----
    this.gaze.add({ id: 'drawing', pos: V(-28.4, Y.upper + 1.68, -24.3), radius: 0.4, range: 4, dwell: 2.0, level: 2, label: 'Un dessin',
      enabled: () => sv.has('doorOpen'),
      onAligned: async () => { sv.set('drawing'); this.game.audio.revelation(72); await this.game.ui.fragment(S.DRAWING, { hold: 5200 }); this.dialog.run(S.DRAWING_KAI, { focus: false }); } });
    // ---- act III: the statue (level 2), the shards (level 3), the oculus (level 3) ----
    const su = this.statue.userData;
    this.gaze.add({ id: 'statue', pos: su.headPos, radius: 0.8, range: 20, dwell: 2.6, level: 2, label: 'Le visage effacé',
      enabled: () => this.act === 3 && !this.dialog.busy,
      glow: (k) => { su.face.userData.show.value = Math.max(su.face.userData.show.value, k * 0.45); su.orbK.value = k; },
      onAligned: () => this.onStatue() });
    this.shards.forEach((s, i) => this.gaze.add({ id: 'shard' + i, pos: s.position, radius: 0.5, range: 12, dwell: 1.6, level: 3, label: 'Un éclat de souvenir',
      enabled: () => this.act === 3 && sv.has('statue') && !s.userData.target,
      glow: (k) => (s.userData.k.value = k),
      onAligned: () => this.onShard(s) }));
    this.gaze.add({ id: 'oculus', pos: V(36, T + 8.6, 0), radius: 1.8, range: 16, dwell: 2.4, level: 3, label: 'La lumière qui tombe',
      enabled: () => this.act === 3 && sv.has('mem2') && !sv.has('mem3') && !this.dialog.busy,
      onAligned: () => this.onMemHappy() });
    // ---- act IV/V: the armillary (level 5), the stars (level 4) ----
    this.gaze.add({ id: 'armillary', pos: V(0, O + 5.2, -58), radius: 1.4, range: 26, dwell: 3.0, level: 5, label: 'Regarder à travers',
      enabled: () => this.act === 4 && this.city.bridgeOn.v && this.game.player.pos.z < -45 && !this.dialog.busy,
      onAligned: () => this.onPerception() });
    this.stars.userData.stars.forEach((st, i) => this.gaze.add({ id: 'star' + i, pos: st.position, radius: 9, range: 400, dwell: 1.8, level: 4, label: 'Une étoile',
      enabled: () => this.act === 5 && sv.has('conversationDone') && !st.userData.lit,
      glow: (k) => (st.material.uniforms.uK.value = Math.max(st.userData.lit ? 1 : 0, k * 0.6)),
      onAligned: () => this.onStar(st) }));

    // ---- closing the eyes: shifts ----
    const near = (p, r) => (pos) => pos.distanceTo(p) < r;
    this.blink.add({ id: 'door', zone: near(V(-30, Y.upper, -19.5), 6), minClosed: 1.2, enabled: () => this.act >= 2, onReopen: () => this.onDoor() });
    this.blink.add({ id: 'elias', zone: (pos) => this.npc.arch.visible && pos.distanceTo(this.npc.arch.pos) < 7, minClosed: 1.2, enabled: () => sv.has('metArch') && this.act <= 3, onReopen: () => this.onElias() });
    this.blink.add({ id: 'structures', zone: (pos) => this.inHall(pos), minClosed: 1.5, enabled: () => this.act === 3 && sv.has('mem1') && !this.dialog.busy, onReopen: () => this.onStructures() });
    this.blink.add({ id: 'kai', zone: (pos) => pos.distanceTo(this.kai.pos) < 6, minClosed: 1.3, enabled: () => this.act >= 3 && this.act <= 5 && !this.dialog.busy, onReopen: () => this.dialog.run(S.KAI_SEEN, { id: 'kaiSeen' }) });
    this.blink.add({ id: 'bridge', zone: near(V(0, R, -20.5), 6.5), minClosed: 1.4, enabled: () => this.act === 4 && sv.has('mirrorTalk'), onReopen: () => this.onBridge() });

    // ---- Kai, thinking aloud ----
    const poi = (key, pos, r, enabled) => this.pois.push({ key, pos, r, enabled });
    poi('stairs', V(0, 5, 55), 5, () => this.act === 1);
    poi('gate', V(0, R, 43), 4, () => this.act <= 2);
    poi('market', V(0, R, 27), 6, () => this.act === 2);
    poi('fountain', V(0, R, 0), 9, () => this.act === 2);
    poi('elder', V(6, R, 4.5), 4.5, () => this.act === 2);
    poi('well', V(-30, Y.upper, -15.8), 4, () => this.act >= 2 && this.act <= 3);
    poi('garden', V(-30, R, 18), 7, () => this.act >= 2 && this.act <= 3);
    poi('lookout', V(-62, Y.look, 34), 6, () => this.act >= 2 && this.act <= 3);
    poi('calc', V(-30, R, 0), 6, () => this.act === 2 && this.save.has('metArch'));
    poi('heard', V(10, R, 2), 6, () => this.act === 2 && this.save.get('archView') === 'copy');
    poi('temple', V(31, T, 0), 3.5, () => this.act === 3);
    this.kai.pois = this.pois.map((p) => ({ pos: p.pos, r: p.r * 1.6, enabled: () => !this.saidPoi(p.key) && p.enabled() }));

    this.cityAudio = new CityAudio(this.game.audio);
    this.game.player.onStep = (pos, k) => {
      const tag = this.ground.sample(pos.x, pos.z, pos.y + 0.3).tag;
      if (tag === 'water') this.game.audio.footstep(k);
      else this.game.audio.stoneStep(tag === 'grass' ? k * 0.4 : k, tag === 'wood');
    };
  }

  // ================================================================== HELPERS
  onSize(w, h) {
    for (const t of this.prTargets) t?.setPR?.(this.game.engine.pr);
    this.sea?.userData.resize(w, h);
  }
  groundHeight(x, z, y) { const h = this.ground.height(x, z, y); return h > -1e8 ? h : -50; }
  collide(nx, nz, y, r) { const p = this.game.player.pos; return this.ground.collide(p.x, p.z, nx, nz, y, r); }
  inHall(p) { return p.x > 27.6 && p.x < 44.5 && Math.abs(p.z) < 9.5 && p.y > T - 0.5; }
  saidPoi(k) { return !!this.save.get('poi.' + k); }
  occluded(from, to) {
    // a cheap test against the city's oriented boxes (houses, walls)
    const steps = Math.min(24, Math.ceil(from.distanceTo(to) / 0.8));
    for (let i = 2; i < steps - 1; i++) {
      const t = i / steps, x = from.x + (to.x - from.x) * t, z = from.z + (to.z - from.z) * t, y = from.y + (to.y - from.y) * t;
      for (const b of this.ground.boxes) {
        if (b.enabled && !b.enabled()) continue;
        if (y < b.y0 || y > b.y1 || b.y1 - b.y0 < 2.5) continue;
        const dx = x - b.x, dz = z - b.z, lx = dx * b.c - dz * b.s, lz = dx * b.s + dz * b.c;
        if (Math.abs(lx) < b.hw - 0.1 && Math.abs(lz) < b.hd - 0.1) return true;
      }
    }
    return false;
  }
  objective(key) {
    this.save.set('objective', key);
    const el = document.getElementById('objective');
    if (el) { el.textContent = S.OBJECTIVES[key] || ''; el.classList.remove('show'); void el.offsetWidth; el.classList.add('show'); }
  }
  checkpoint(name) { this.save.state.playTime = this.t; this.save.save(name); if (name !== 'shore') { const el = document.getElementById('saved'); if (el) { el.classList.add('show'); clearTimeout(this._svT); this._svT = setTimeout(() => el.classList.remove('show'), 2600); } } }
  kaiSay(text, expr = 'curious', ms) {
    if (!text) return;
    this.kai.setExpression(expr);
    this.kai.setSpeaking(true);
    this.game.ui.bark('Kai', text, { ms });
    this.game.audio.kaiVoice?.(text, { gain: 0.035 });
    this.kaiQuietT = 0;
    wait(Math.min(4000, 800 + text.length * 40)).then(() => { if (!this.dialog.busy) this.kai.setSpeaking(false); });
  }
  teachGaze() {
    if (this.save.has('taughtGaze')) return;
    this.save.set('taughtGaze');
    this.game.ui.hint('Regarder longtemps fait quelque chose. Garde le regard sur ce qui t\'intrigue : l\'anneau se remplit.', 7000);
  }
  async talkTo(id, [variant, steps]) {
    if (this.dialog.busy) return;
    const n = this.npc[id];
    n.hold = true; const prevLook = n.lookAtPos; n.lookAtPos = null;
    this.kai.lookAt = n.headPosition();
    if (variant === 'after') this.save.set('enfantAfter');
    await this.dialog.run(steps, { id: id + '.' + variant });
    n.hold = false; this.kai.lookAt = null;
    if (id === 'veil' && this.act < 4) n.lookAtPos = prevLook;
    if (id === 'enfant' && variant === 'first') this.game.ui.hint(IS_TOUCH ? 'Maintenir « Fermer les yeux », puis rouvrir.' : 'Maintenir <kbd>F</kbd> (ou Espace, clic droit) pour fermer les yeux, puis relâcher.', 7000);
    this.checkMet();
  }
  checkMet() {
    const s = this.save;
    if (this.act === 2 && s.has('metArch') && s.has('metVeil') && s.has('metEnfant') && !s.has('templeOpen')) this.openTemple();
  }
  async onDoor() {
    this.save.set('doorOpen');
    this.doorWall.visible = false;
    this.game.audio.revelation(71);
    await wait(900);
    this.kaiSay('Une porte qu\'on ne voit qu\'en ne regardant pas. L\'enfant avait raison. Je déteste quand les enfants ont raison.', 'surprised');
  }
  onElias() {
    this.save.set('sawElias');
    this.game.audio.revelation(66);
    wait(1200).then(() => this.kaiSay('Il y a quelqu\'un derrière elle. Il était là depuis le début.', 'surprised'));
  }

  // ================================================================== START / RESUME
  start({ skipIntro = false } = {}) {
    const g = this.game;
    this.cityAudio.start();
    this.cityAudio.addSpatial(V(0, R + 3, 0), { type: 'bandpass', freq: 1500, q: 0.6, gain: 0.12, ref: 5, lfoRate: 0.5, lfoDepth: 0.2 });
    for (const [x, y, z] of [[20, R - 3, 31], [-50, R - 3, -8], [-46, R - 3, 27], [9, O - 3, -68], [47.5, T - 3, 8]]) this.cityAudio.addSpatial(V(x, y, z), { type: 'lowpass', freq: 1100, q: 0.3, gain: 0.14, ref: 6, lfoRate: 0.2, lfoDepth: 0.2 });
    const cp = new URLSearchParams(location.search).get('cp');
    let resume = null;
    if (cp) { this.save.reset(); this.prefillFlags(cp); resume = cp; }
    else if (g.continueGame && this.save.load()) resume = this.save.state.checkpoint;
    else this.save.reset();
    if (!resume || resume === 'shore') return this.actOne(skipIntro);
    this.resumeAt(resume);
  }
  // flags implied by reaching a checkpoint (debug jumps)
  prefillFlags(cp) {
    const order = ['shore', 'city', 'temple', 'mirror', 'conversation', 'choice'];
    const k = order.indexOf(cp), s = this.save;
    if (k >= 2) ['metArch', 'metVeil', 'metEnfant', 'templeOpen'].forEach((f) => s.set(f));
    if (k >= 3) ['statue', 'mem1', 'mem2', 'mem3', 'kaiMemories', 'templeArch'].forEach((f) => s.set(f));
    if (k >= 4) ['mirrorTalk', 'bridge', 'layer'].forEach((f) => s.set(f));
    if (k >= 5) ['conversationDone', 'portalOpen'].forEach((f) => s.set(f));
  }

  resumeAt(cp) {
    const { player, engine, audio } = this.game;
    const s = this.save;
    engine.fx.uLids.value = 1; engine.fx.uFade.value = 0; audio.setSilence(1, 2);
    const place = (p, yaw) => { player.pos.copy(p); player.yaw = yaw; player.pitch = 0; player.vel.set(0, 0, 0); this.kai.place(p.clone().add(V(1.8, 1.2, 0.8))); };
    if (s.has('templeOpen')) { this.veil.material.uniforms.uOpen.value = 1; }
    if (s.has('doorOpen')) this.doorWall.visible = false;
    if (s.has('statue')) this.statue.userData.face.userData.show.value = 1;
    if (s.has('mem1')) { this.shards.forEach((sh) => { sh.visible = false; sh.userData.target = sh.position.clone(); }); this.memChild.userData.show.value = 0.35; }
    if (s.has('bridge')) this.revealBridge(true);
    this.kai.follow();
    this.cinematic = false; player.control = true;
    if (cp === 'city') { this.act = 2; place(V(0, R, 39), 0); this.objective('city'); }
    if (cp === 'temple') { this.act = 3; place(V(20, R + 1.2, 0), -Math.PI / 2); this.npc.arch.pos.copy(V(31, T, -5.2)); this.npc.arch.def.face = Math.PI / 2 + 0.4; this.objective('temple'); }
    if (cp === 'mirror') { place(V(25.5, T, 0), Math.PI / 2); this.beginMirror(true); }
    if (cp === 'conversation') { place(V(0, O, -47), 0); this.act = 4; this.applyPerception(true); this.beginConversation(); }
    if (cp === 'choice') { place(V(0, O, -57), 0); this.act = 5; this.applyPerception(true); this.openPortal(true); this.beginChoice(); }
    if (this.act >= 4) for (const n of this.everyone) if (n.id !== 'veil') { n.fadeTarget = 1; n.fade = 1; }
    this.game.ui.toast('Reprise : ' + (S.OBJECTIVES[s.get('objective')] || ''), 3000);
  }

  // ================================================================== ACT I — L'ÉVEIL
  async actOne(skipIntro) {
    const { player, engine, audio, ui } = this.game;
    this.act = 1; this.cinematic = true;
    player.pos.copy(P.wake); player.yaw = 0.25; player.pitch = -0.2; player.control = false;
    this.kai.place(P.kaiStart); this.kai.idleAt(P.kaiStart);
    this.checkpoint('shore');
    if (!skipIntro) {
      engine.fx.uLids.value = 0; audio.setSilence(0.3, 1);
      await wait(1800);
      audio.setSilence(1, 6);
      // eyes opening: two heavy blinks, then the light
      await tween((k) => (engine.fx.uLids.value = k * 0.35), 1800);
      await tween((k) => (engine.fx.uLids.value = 0.35 - k * 0.3), 700);
      await tween((k) => (engine.fx.uLids.value = 0.05 + k * 0.95), 2600);
      this.kai.gestureDo('wave', 2);
      await this.dialog.run(S.WAKE, { id: 'wake' });
    } else { audio.setSilence(1, 1); }
    engine.fx.uLids.value = 1;
    player.control = true; this.cinematic = false;
    this.kai.follow();
    this.objective('shore');
    ui.hint(IS_TOUCH ? 'Glisser à gauche pour marcher, à droite pour regarder.' : 'Souris pour regarder · ZQSD / WASD pour marcher · Maj pour aller plus vite', 7000);
    if (!skipIntro) await ui.chapter('I', 'Le Seuil', 'Et si rien n\'attendait après la mort ?', { hold: 5600 });
  }

  // ================================================================== ACT II — LA VILLE
  enterCity() {
    this.act = 2;
    this.objective('city');
    this.checkpoint('city');
    this.progressT = 0;
  }
  async openTemple() {
    const s = this.save; if (s.has('templeOpen')) return;
    s.set('templeOpen');
    await wait(1200);
    this.kaiSay(S.KAI_POI.allMet, 'thoughtful');
    await wait(3500);
    this.game.audio.revelation(69); this.game.audio.boom(0.25);
    await tween((k) => (this.veil.material.uniforms.uOpen.value = k), 3000);
    this.act = 3;
    // the Archiviste goes ahead into the hall
    const a = this.npc.arch;
    a.path = [V(20, R + 1.2, 1), V(26, T, 0.5), V(29.5, T, -2), V(31, T, -5.2)]; a.pi = 0; a.wait = 0;
    a.def.pause = 0; a.pathOnce = true; a.speed = 1.5; a.def.face = Math.PI / 2 + 0.4;
    this.objective('temple');
    this.checkpoint('temple');
  }

  // ================================================================== ACT III — LES SOUVENIRS
  async onStatue() {
    const s = this.save, su = this.statue.userData, { ui, audio } = this.game;
    s.set('statue'); audio.revelation(72);
    tween((k) => (su.face.userData.show.value = 0.45 + k * 0.55), 2500);
    await ui.fragment(S.STATUE, { hold: 5200 });
    await this.dialog.run(S.STATUE_KAI, { focus: false });
    this.objective('temple2');
    ui.hint('Des éclats de souvenirs flottent dans les niches.', 5000);
  }
  async onShard(sh) {
    const u = sh.userData; u.from = sh.position.clone(); u.target = this.shardCenter.clone(); u.t = 0;
    this.game.audio.bell(880 * (1 + this.shards.filter((x) => x.userData.target).length * 0.25), { gain: 0.05, decay: 4 });
    if (this.shards.every((x) => x.userData.target)) {
      await wait(2600);
      this.shards.forEach((x) => (x.visible = false));
      this.save.set('mem1');
      this.game.audio.revelation(74);
      tween((k) => (this.memChild.userData.show.value = k), 3500);
      await this.game.ui.fragment(S.MEM_CHILDHOOD, { hold: 6000 });
      await this.dialog.run(S.MEM_CHILDHOOD_KAI, { id: 'mem1' });
      tween((k) => (this.memChild.userData.show.value = 1 - k * 0.65), 6000);
      await wait(1500);
      this.game.ui.hint(IS_TOUCH ? 'Il reste des choses qu\'on ne voit qu\'en fermant les yeux.' : 'Il reste des choses qu\'on ne voit qu\'en fermant les yeux. <kbd>F</kbd>', 6500);
    }
  }
  async onStructures() {
    this.save.set('mem2');
    this.structuresPersist = 1;
    this.game.audio.revelation(70);
    tween((k) => (this.memLost.userData.show.value = k), 3000);
    await this.game.ui.fragment(S.MEM_LOST, { hold: 6000 });
    await this.dialog.run(S.MEM_LOST_KAI, { id: 'mem2', focus: false });
    tween((k) => (this.memLost.userData.show.value = 1 - k * 0.7), 6000);
    this.game.ui.hint('La lumière de l\'oculus tombe toujours au même endroit.', 5000);
  }
  async onMemHappy() {
    const s = this.save; s.set('mem3');
    this.game.audio.revelation(76);
    tween((k) => { this.memHappy.userData.show.value = k; this.memHappyEmpty.userData.show.value = k; }, 3000);
    await this.game.ui.fragment(S.MEM_HAPPY, { hold: 6500 });
    // the memory stops: the empty chair goes out first
    tween((k) => (this.memHappyEmpty.userData.show.value = 1 - k), 2500);
    await this.dialog.run(S.MEM_HAPPY_KAI, { focus: false });
    tween((k) => (this.memHappy.userData.show.value = 1 - k * 0.7), 5000);
    await wait(2500);
    await this.dialog.run(S.KAI_MEMORIES, { id: 'kaiMemories' });
    s.set('kaiMemories');
    await wait(1200);
    const a = this.npc.arch;
    if (a.pos.distanceTo(this.game.player.pos) > 12) a.pos.copy(this.game.player.pos.clone().add(V(-2.5, 0, 2)));
    await this.dialog.run(S.TEMPLE_END, { id: 'templeEnd' });
    this.beginMirror(false);
  }

  // ================================================================== ACT IV — LE MIROIR
  beginMirror(instant) {
    this.act = 4;
    this.objective('mirror');
    this.checkpoint('mirror');
    const g = this.game;
    if (!instant) g.audio.riser?.(8);
    // the city comes undone: reality slips, the sky comes closer, people fade
    const r0 = G.uReality.value;
    if (instant) G.uReality.value = 0.85; else tween((k) => (G.uReality.value = r0 + (0.85 - r0) * k), 26000);
    this.everyone.forEach((n, i) => {
      if (n.id === 'veil') return;
      if (instant) { n.fadeTarget = 1; n.fade = 1; return; }
      wait(1500 + i * 900 + Math.random() * 3000).then(() => {
        if (n.visible && n.pos.distanceTo(g.player.pos) < 14 && Math.random() < 0.6) g.ui.bark('…', S.BARKS.act4[i % S.BARKS.act4.length]);
        n.fadeTarget = 1;
      });
    });
    this.npc.veil.fadeTarget = 0.45;
  }
  async onBridge() {
    this.save.set('bridge');
    this.game.audio.revelation(67); this.game.audio.boom(0.3);
    this.revealBridge(false);
    await wait(2200);
    await this.dialog.run(S.BRIDGE_KAI, { focus: false });
    this.objective('obs');
  }
  revealBridge(instant) {
    const b = this.city.bridge;
    if (!b.userData.pivoted) { b.userData.pivoted = true; b.position.set(0, R, -22); b.children.forEach((c) => c.position.add(V(0, -R, 22))); }
    b.visible = true;
    this.city.bridgeOn.v = true;
    if (instant) b.scale.set(1, 1, 1);
    else { b.scale.set(1, 0.01, 0.01); tween((k) => { const e = k * k * (3 - 2 * k); b.scale.set(1, Math.max(0.01, e), Math.max(0.01, e)); }, 5000); }
  }
  async onPerception() {
    this.save.set('layer');
    this.game.audio.revelation(62);
    this.applyPerception(false);
    await wait(2600);
    await this.dialog.run(S.LAYER_KAI, { focus: false });
    this.beginConversation();
  }
  applyPerception(instant) {
    const r0 = G.uReality.value;
    this.entity.visible = true; this.stars.visible = true;
    if (instant) { G.uLayer.value = 1; G.uReality.value = 0.2; this.entity.userData.show.value = 1; return; }
    tween((k) => { G.uLayer.value = k; G.uReality.value = r0 + (0.2 - r0) * k; this.entity.userData.show.value = k; }, 5000);
  }

  // ================================================================== ACT V — LA CONVERSATION
  async beginConversation() {
    this.act = 5;
    this.objective('conversation');
    this.checkpoint('conversation');
    this.kai.goTo(V(2.2, O, -59.5), { then: 'idle' });
    while (this.game.player.pos.distanceTo(V(0, O, -62)) > 9) await wait(300);
    this.kai.lookAt = this.entity.userData.headPosition();
    await this.dialog.run(S.CONVERSATION, { id: 'conversation' });
    this.kai.lookAt = null; this.kai.follow();
    this.save.set('conversationDone');
    this.objective('stars');
    this.game.ui.hint('Les trois étoiles, au-dessus du portail. Une à une.', 6000);
  }
  onStar(st) {
    st.userData.lit = true; st.material.uniforms.uK.value = 1;
    const lit = this.stars.userData.stars.filter((x) => x.userData.lit).length;
    this.game.audio.bell(440 * [1, 1.25, 1.5][lit - 1], { gain: 0.07, decay: 6 });
    if (lit === 3) this.openPortal(false);
  }
  async openPortal(instant) {
    this.save.set('portalOpen');
    const m = this.city.membrane.material.uniforms.uOpen;
    if (instant) { m.value = 1; this.stars.userData.lines.value = 1; this.stars.userData.stars.forEach((s) => { s.userData.lit = true; s.material.uniforms.uK.value = 1; }); return; }
    this.game.audio.revelation(69);
    tween((k) => (this.stars.userData.lines.value = k), 2500);
    await tween((k) => (m.value = k), 4000);
    this.checkpoint('choice');
    this.beginChoice();
  }

  // ================================================================== ACT VI — LE CHOIX
  async beginChoice() {
    this.act = 6;
    this.objective('choice');
    while (this.game.player.pos.distanceTo(V(0, O, -66)) > 12) await wait(300);
    this.kai.lookAt = this.entity.userData.headPosition();
    await this.dialog.run(S.CHOICE, { id: 'choice' });
    this.kai.lookAt = null;
    const ending = this.save.get('ending');
    const m = this.city.membrane.material.uniforms.uOpen;
    if (ending === 'accept') {
      // calm: the Entity dims, the score falls to almost nothing, Kai stays close
      tween((k) => (this.entity.userData.show.value = 1 - k * 0.7), 6000);
      this.game.audio.setSilence(0.45, 6);
      this.kai.follow();
    } else {
      // onward: Kai goes first, bells answer
      tween((k) => (m.value = 1 + k * 0.6), 4000);
      this.kai.goTo(V(0, O, -70.5), { then: 'idle' });
      for (let i = 0; i < 5; i++) this.game.audio.bell(523 * [1, 1.125, 1.25, 1.5, 2][i], { when: i * 0.5, gain: 0.04, decay: 6 });
    }
    this.save.save('choice');
    this.awaitPortal = true;
    this.game.ui.hint('Le portail est ouvert.', 5000);
  }
  async finale() {
    if (this.finished) return; this.finished = true;
    const { player, engine, audio, ui } = this.game;
    player.control = false; this.cinematic = true;
    this.save.set('completed'); this.save.save('choice');
    for (const id of ['objective', 'hint', 'saved', 'bark', 'prompt', 'blink-hint']) document.getElementById(id)?.classList.remove('show', 'on');
    document.getElementById('bark')?.replaceChildren();
    this.gaze.setFocus(null);
    // no flash: the eyes close slowly, the world goes quiet
    await tween((k) => (engine.fx.uLids.value = 1 - k), 3500);
    audio.setSilence(0.08, 4);
    this.cityAudio.stop();
    await wait(2500);
    await ui.center(S.FINAL_LINE, { hold: 11000, cls: 'final' });
    await wait(1500);
    engine.fx.uFadeColor.value.setRGB(0, 0, 0); engine.fx.uFade.value = 1;
    engine.fx.uLids.value = 1;
    G.uReality.value = 0; G.uLayer.value = 0;
    this.game.nextWorld();
  }

  // ================================================================== UPDATE
  update(dt) {
    const g = this.game, { engine, player, input, ui, audio } = g;
    this.t += dt;
    const t = this.t, cam = engine.camera;
    G.uBreath.value = Math.sin(t * (Math.PI * 2 / 11));
    G.uPlayer.value.copy(player.pos);
    G.uStill.value = player.stillness;
    this.sea.userData.follow(cam.position.x, cam.position.z);
    this.sky.userData.update(cam);
    this.iris.userData.update(cam, t);
    this.monoliths.userData.update(t);
    this.jellies.userData.update(t);
    for (const f of this.city.anim) f(t, dt);
    if (g.mode !== 'play') { this.updateActors(dt, t, false); this.updateLights(dt, cam); return; }

    // ---- eyes ----
    const want = input.eyesHeld() && !ui.choosing && !this.cinematic ? 1 : 0;
    G.uEyes.value = damp(G.uEyes.value, want, want ? 3.2 : 5, dt);
    engine.fx.uEyes.value = G.uEyes.value * 0.94;
    if (!this.cinematic) engine.fx.uLids.value = damp(engine.fx.uLids.value, 1 - G.uEyes.value * 0.9, 10, dt);
    audio.setEyesClosed(G.uEyes.value * 0.3); // sounds come forward: only the brightest highs dim
    const eyes = G.uEyes.value;

    // ---- systems ----
    this.gaze.update(dt, cam, { suspended: eyes > 0.5 || this.cinematic || ui.choosing });
    this.blink.update(dt, eyes, player.pos);
    this.updateActors(dt, t, true);
    this.updateProps(dt, t, eyes);
    this.updateLights(dt, cam);
    this.cityAudio.update(dt, player.pos, { act: this.act, reality: G.uReality.value, eyes, silence: this.finished });
    this.updateStory(dt);

    // ---- act IV atmosphere: the sky comes closer; act V: the colours turn ----
    const r = G.uReality.value, L = G.uLayer.value;
    G.uIris.value = 0.15 + r * 0.9 + L * 0.3;
    G.uFogColor.value.copy(this.fogBase).lerp(this.fogMirror, r).lerp(this.fogLayer, L);
    G.uFogDensity.value = 0.0021 + r * 0.004 - L * 0.001;
    this.iris.scale.setScalar(1 - r * 0.45);
    this.hemi.color.setRGB(0.54 - L * 0.25, 0.44 + L * 0.2, 0.82 + L * 0.1);
    engine.fx.uWarp.value = r * 0.35;
  }

  updateActors(dt, t, barks) {
    const { player, engine } = this.game;
    player.camera = engine.camera;
    this.kai.update(dt, { player, camera: engine.camera, world: this, eyes: G.uEyes.value, perceive: this.act >= 3 });
    const conv = this.dialog.active;
    for (const n of this.everyone) {
      const d = n.update(dt, t, { player, ground: this.ground, conversing: !!(conv && n.hold) });
      if (!barks || n.fade > 0.5 || this.dialog.busy || this.act >= 4) continue;
      // the city talks: pairs among themselves, others to the passer-by
      n.barkCD -= dt;
      if (n.pair !== undefined && d < 7 && n.barkCD <= 0 && this.barkCD <= 0) {
        n.barkCD = 45; this.barkCD = 9;
        const lines = S.PAIR_TALK[n.pair % S.PAIR_TALK.length];
        lines.forEach(([who, text], i) => wait(i * 3200).then(() => { if (!this.dialog.busy) { this.game.ui.bark(who, text); (i % 2 ? n.partner : n)?.gestureDo('open', 1.2); } }));
      } else if (n.pool && d < 3.4 && n.barkCD <= 0 && this.barkCD <= 0) {
        n.barkCD = 40; this.barkCD = 6;
        const pool = this.act === 3 && Math.random() < 0.5 ? S.BARKS.act3 : S.BARKS[n.pool];
        const text = pool[Math.floor(Math.random() * pool.length)];
        this.game.ui.bark(n.def.kind === 'child' ? 'Un enfant' : n.def.kind === 'elder' ? 'Une voix âgée' : 'Un habitant', text);
        n.gestureDo(Math.random() < 0.5 ? 'wave' : 'bow', 1.4);
        if (text === S.BARKS.child[0]) wait(2600).then(() => this.kaiSay(S.KAI_REPLY_CHILD, 'happy'));
      }
    }
    this.barkCD -= dt;
  }

  updateProps(dt, t, eyes) {
    for (const s of this.shards) if (s.visible) updateShard(s, t, dt);
    // light structures: fully visible while the eyes are closed, then linger
    this.structuresPersist = Math.max(0, (this.structuresPersist || 0) - dt / 40);
    const inHall = this.inHall(this.game.player.pos);
    const sw = this.act === 3 && inHall ? Math.max(eyes * (this.save.has('mem1') ? 1 : 0.35), this.structuresPersist * 0.8) : 0;
    this.structures.userData.show.value = damp(this.structures.userData.show.value, sw, 3, dt);
    this.structures.visible = this.structures.userData.show.value > 0.003;
    // memories live behind the lids: they swell when the eyes close
    for (const p of [this.memChild, this.memLost, this.memHappy, this.memHappyEmpty]) { p.visible = p.userData.show.value > 0.003 && this.act <= 4; p.material.uniforms.uSize.value = (p === this.memHappyEmpty ? 16 : 26) * (1 + eyes * 0.6); }
    // Elias, behind the Archiviste
    const a = this.npc.arch, e = this.elias;
    e.position.set(a.pos.x - Math.sin(a.yaw) * 0.9 + Math.cos(a.yaw) * 0.5, a.pos.y, a.pos.z - Math.cos(a.yaw) * 0.9 - Math.sin(a.yaw) * 0.5);
    e.rotation.y = a.yaw;
    const eliasT = this.save.has('sawElias') && !this.save.has('elias') ? 1 : (this.save.has('metArch') && this.act <= 3 ? eyes * 0.9 : 0);
    e.userData.show.value = damp(e.userData.show.value, eliasT * (1 - a.fade), 2, dt);
    e.visible = e.userData.show.value > 0.003;
    if (this.entity.visible) this.entity.userData.update(t, dt);
    this.statue.userData.face.visible = this.statue.userData.face.userData.show.value > 0.003;
    this.veil.visible = this.veil.material.uniforms.uOpen.value < 0.999;
  }

  updateLights(dt, cam) {
    if ((this._lp = (this._lp || 0) - dt) <= 0) {
      this._lp = 0.25;
      const lights = this.city.lights;
      const sorted = lights.map((l) => [l, l.p.distanceToSquared(cam.position) * (l.strong ? 0.25 : 1)]).sort((a, b) => a[1] - b[1]);
      this.pool.forEach((pl, i) => {
        const e = sorted[i]; if (!e) { pl.userData.target = 0; return; }
        pl.position.copy(e[0].p); pl.color.copy(e[0].c); pl.userData.target = e[0].strong ? 26 : 9;
      });
    }
    for (const pl of this.pool) pl.intensity = damp(pl.intensity, (pl.userData.target || 0) * (1 - G.uReality.value * 0.5), 3, dt);
  }

  updateStory(dt) {
    const { player } = this.game, p = player.pos, s = this.save;
    // act I → II: the gate
    if (this.act === 1 && !this.cinematic && p.z < 44 && p.y > R - 1) this.enterCity();
    // Kai thinks aloud at points of interest (not in act IV: he has gone quiet)
    this.kaiQuietT += dt; this.progressT += dt;
    if (!this.dialog.busy && this.act !== 4 && this.kaiQuietT > 9 && !this.cinematic) {
      for (const poi of this.pois) {
        if (this.saidPoi(poi.key) || !poi.enabled() || p.distanceTo(poi.pos) > poi.r) continue;
        s.set('poi.' + poi.key, true);
        this.kaiSay(S.KAI_POI[poi.key], poi.key === 'elder' ? 'perplexed' : poi.key === 'calc' ? 'thoughtful' : 'curious');
        break;
      }
      if (this.act === 2 && this.progressT > 160 && !s.has('poi.idle2')) { s.set('poi.idle2', true); this.kaiSay(S.KAI_POI.idle2, 'happy'); }
    }
    // act III: entering the hall
    if (this.act === 3 && this.inHall(p) && !s.has('templeArch') && !this.dialog.busy && this.npc.arch.pos.x > 28) {
      s.set('templeArch');
      this.npc.arch.hold = true;
      this.dialog.run(S.TEMPLE_ARCH, { id: 'templeArch' }).then(() => { this.npc.arch.hold = false; });
    }
    // act IV: Kai's confession once out of the temple
    if (this.act === 4 && !s.has('mirrorTalk') && p.x < 24 && !this.dialog.busy) {
      s.set('mirrorTalk');
      this.dialog.run(S.MIRROR_KAI, { id: 'mirror' }).then(() => this.objective('mirror'));
    }
    if (this.act === 4 && s.has('mirrorTalk') && !s.has('bridge') && p.distanceTo(V(0, R, -20)) < 7 && s.get('objective') !== 'bridge') this.objective('bridge');
    // act VI: through the portal
    if (this.awaitPortal && Math.abs(p.x) < 3.2 && p.z < -68.6 && p.y > O - 1) { this.awaitPortal = false; this.finale(); }
  }

  interact() { if (this.dialog.busy) return; this.gaze.interact(); }

  titleCamera(t, cam) {
    cam.position.set(-26 + Math.sin(t * 0.03) * 4, 22 + Math.sin(t * 0.05) * 1.2, 70 - t * 0.15);
    cam.lookAt(0, 14, -10);
  }

  dispose() {
    this.cityAudio?.stop();
    this.root.traverse((o) => { o.geometry?.dispose?.(); });
    this.game.engine.scene.remove(this.root);
    G.uReality.value = 0; G.uLayer.value = 0;
    document.getElementById('objective')?.classList.remove('show');
  }
}
