import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Vector3 } from 'three';
import { EventBus } from '../../src/production/core/EventBus.js';
import { InteractionSystem } from '../../src/production/gameplay/InteractionSystem.js';
import { PuzzleSystem } from '../../src/production/gameplay/PuzzleSystem.js';
import { Progression } from '../../src/production/gameplay/Progression.js';
import { SaveStore, MemoryStorage, STORE_VERSION } from '../../src/production/gameplay/SaveStore.js';
import { CollisionWorld } from '../../src/production/world/CollisionWorld.js';
import { BEATS, PUZZLES } from '../../src/production/content/demo-content.js';
import './dom-stub.mjs';
import { GazeSystem } from '../../src/systems/GazeSystem.js';
import { BlinkSystem } from '../../src/systems/BlinkSystem.js';
import { SaveSystem } from '../../src/systems/SaveSystem.js';

const eye = { x: 0, y: 1.7, z: 0 }, fwd = { x: 0, y: 0, z: -1 }, feet = { x: 0, y: 0, z: 0 };
const frame = (s, n, o = {}) => { for (let i = 0; i < n; i++) s.update(1 / 30, { eye, forward: fwd, player: feet, eyes: 0, speed: 0, ...o }); };

test('regard : focus par angle, maintien (dwell), occultation, yeux fermés', () => {
  const bus = new EventBus(), wall = new CollisionWorld();
  const s = new InteractionSystem({ bus, occluder: (a, b) => wall.raycast(a, b).hit });
  s.add({ id: 'stele', kind: 'gaze', pos: { x: 0, y: 1.7, z: -6 }, radius: 0.5, dwell: 1 });
  s.add({ id: 'aside', kind: 'gaze', pos: { x: 3, y: 1.7, z: -6 }, radius: 0.5, dwell: 1, range: 10 });
  frame(s, 1); assert.equal(s.focus.id, 'stele');
  frame(s, 15); assert.ok(s.progress > 0.45 && s.progress < 0.6);
  frame(s, 15); assert.equal(bus.count('interact.aligned'), 1);
  frame(s, 1, { eyes: 1 }); assert.equal(s.focus, null, 'rien n\'est vu les yeux fermés');
  wall.addBox({ x: 0, y: 1.5, z: -3, hx: 1, hy: 1.5, hz: 0.2, walkable: false });
  frame(s, 2); assert.equal(s.focus, null, 'occulté par le mur');
  frame(s, 2, { forward: new Vector3(3, 0, -6).normalize() }); assert.equal(s.focus.id, 'aside');
});

test('utilisation, proximité, immobilité, yeux fermés près d\'un lieu', () => {
  const bus = new EventBus(), s = new InteractionSystem({ bus });
  let used = 0;
  s.add({ id: 'door', kind: 'use', pos: { x: 0, y: 1.6, z: -2 }, radius: 0.5, onInteract: () => used++, once: true });
  s.add({ id: 'zone', kind: 'proximity', pos: { x: 0, y: 0, z: 0 }, radius: 2 });
  s.add({ id: 'still', kind: 'still', pos: { x: 0, y: 0, z: 0 }, radius: 2, duration: 2 });
  s.add({ id: 'well', kind: 'blink', pos: { x: 0, y: 0, z: 0 }, radius: 2, minClosed: 1.2 });
  frame(s, 1); assert.equal(s.use(), true); assert.equal(used, 1); assert.equal(s.use(), false, 'une seule fois');
  assert.equal(bus.count('interact.enter'), 1);
  frame(s, 70); assert.equal(bus.count('interact.still'), 1);
  frame(s, 20, { eyes: 1 }); frame(s, 2, { eyes: 0 }); assert.equal(bus.count('interact.blink'), 0, 'yeux fermés trop peu longtemps');
  frame(s, 45, { eyes: 1 }); frame(s, 2, { eyes: 0 }); assert.equal(bus.count('interact.blink'), 1);
  frame(s, 1, { player: { x: 9, y: 0, z: 0 } }); assert.equal(bus.count('interact.exit'), 3);
});

test('adaptateurs vers les GazeSystem et BlinkSystem du jeu (inchangés)', () => {
  const bus = new EventBus(), s = new InteractionSystem({ bus });
  s.add({ id: 'stele', kind: 'gaze', pos: { x: 0, y: 1.7, z: -6 }, radius: 0.5, dwell: 0.5 });
  s.add({ id: 'well', kind: 'blink', pos: { x: 0, y: 0, z: 0 }, radius: 2, minClosed: 1 });
  const game = { audio: { tick() {}, alignChime() {} }, ui: { prompt() {} } };
  const gaze = new GazeSystem(game); gaze.add(s.toGazeTarget('stele'));
  const cam = { position: new Vector3(0, 1.7, 0), getWorldDirection: (v) => v.set(0, 0, -1) };
  for (let i = 0; i < 20; i++) gaze.update(1 / 30, cam);
  assert.equal(bus.count('interact.aligned'), 1, 'le GazeSystem du jeu déclenche l\'interaction studio');
  const blink = new BlinkSystem(game); blink.add(s.toBlinkShift('well'));
  for (let i = 0; i < 40; i++) blink.update(1 / 30, 1, { x: 0, z: 0 }); blink.update(1 / 30, 0, { x: 0, z: 0 });
  assert.equal(bus.count('interact.blink'), 1, 'le BlinkSystem du jeu déclenche l\'interaction studio');
});

test('énigmes : séquence avec erreur, ensemble, interrupteurs, prérequis, persistance', () => {
  const bus = new EventBus(), save = new SaveStore({ storage: new MemoryStorage() });
  const P = new PuzzleSystem({ bus, save });
  P.add({ id: 'seq', type: 'sequence', steps: ['a', 'b', 'c'], on: 'hit' });
  P.add({ id: 'set', type: 'set', items: ['x', 'y'], on: 'hit' });
  P.add({ id: 'sw', type: 'toggles', items: ['l1', 'l2', 'l3'], target: [1, 0, 1], on: 'hit' });
  P.add({ id: 'after', type: 'event', when: 'bell', requires: ['seq'] });
  const hit = (id) => bus.emit('hit', { id });
  bus.emit('bell', {}); assert.equal(P.isSolved('after'), false, 'prérequis non rempli');
  hit('a'); hit('c'); assert.equal(bus.count('puzzle.failed'), 1); assert.equal(bus.count('puzzle.reset'), 1);
  hit('a'); hit('b'); hit('c'); assert.ok(P.isSolved('seq'));
  hit('y'); hit('y'); hit('x'); assert.ok(P.isSolved('set'));
  hit('l1'); hit('l2'); hit('l3'); assert.equal(P.isSolved('sw'), false); hit('l2'); assert.ok(P.isSolved('sw'));
  bus.emit('bell', {}); assert.ok(P.isSolved('after'));
  assert.equal(bus.count('puzzle.solved'), 4);
  // progress survives a reload
  const save2 = new SaveStore({ storage: new MemoryStorage() }), bus2 = new EventBus();
  const P2 = new PuzzleSystem({ bus: bus2, save: save2 }); P2.add({ id: 'seq', type: 'sequence', steps: ['a', 'b', 'c'], on: 'hit' });
  bus2.emit('hit', { id: 'a' }); bus2.emit('hit', { id: 'b' }); save2.save('x');
  const save3 = new SaveStore({ storage: save2.storage }); save3.load();
  const bus3 = new EventBus(), P3 = new PuzzleSystem({ bus: bus3, save: save3 }); P3.add({ id: 'seq', type: 'sequence', steps: ['a', 'b', 'c'], on: 'hit' });
  bus3.emit('hit', { id: 'c' }); assert.ok(P3.isSolved('seq'), 'reprise à l\'étape sauvegardée');
});

test('progression : graphe valide, déroulé complet, fin, refus des graphes cassés', () => {
  assert.ok(Progression.validate(BEATS).ok, Progression.validate(BEATS).errors.join(';'));
  const broken = Progression.validate([{ id: 'a', requires: ['b'] }, { id: 'b', requires: ['a'] }, { id: 'c', requires: ['zz'] }]);
  assert.equal(broken.ok, false); assert.ok(broken.errors.some((e) => e.includes('inatteignable'))); assert.ok(broken.errors.some((e) => e.includes('aucune fin')));
  const bus = new EventBus(), save = new SaveStore({ storage: new MemoryStorage() });
  const P = new PuzzleSystem({ bus, save }); PUZZLES.forEach((p) => P.add(p));
  const story = new Progression({ bus, save, beats: BEATS });
  bus.emit('dialogue.end', { id: 'keeper-intro' }); assert.equal(story.done('meet-keeper'), false, 'pas avant l\'arrivée');
  bus.emit('zone.enter', { id: 'plaza' }); bus.emit('dialogue.end', { id: 'keeper-intro' });
  for (const id of ['stone.dawn', 'stone.noon', 'stone.dusk']) bus.emit('interact.aligned', { id });
  bus.emit('interact.blink', { id: 'well.listen' });
  assert.deepEqual(BEATS.map((b) => story.done(b.id)), [true, true, true, true]);
  assert.equal(bus.count('story.ending'), 1); assert.equal(save.state.checkpoint, 'well');
});

test('sauvegarde : emplacements, intégrité, migrations, import de la sauvegarde du jeu', () => {
  const storage = new MemoryStorage(), s = new SaveStore({ storage });
  s.set('a', 1); s.choice('c1', 2); assert.ok(s.save('cp1')); assert.ok(s.save('cp1', '2'));
  const r = new SaveStore({ storage }); assert.equal(r.load(), 'ok'); assert.equal(r.get('a'), 1); assert.equal(r.choice('c1'), 2);
  assert.deepEqual(r.slots().map((x) => x.slot), ['auto', '2']);
  const raw = JSON.parse(storage.getItem('aoe.studio.auto')); raw.body = raw.body.replace('"a":1', '"a":9'); storage.setItem('aoe.studio.auto', JSON.stringify(raw));
  assert.equal(new SaveStore({ storage }).load(), 'corrupt', 'altération détectée');
  storage.setItem('aoe.studio.3', 'pas du json'); assert.equal(new SaveStore({ storage }).load('3'), 'corrupt');
  assert.equal(new SaveStore({ storage }).load('1'), 'empty');
  const fut = new SaveStore({ storage }); fut.state.version = STORE_VERSION + 1; fut.save(null, '1'); assert.equal(new SaveStore({ storage }).load('1'), 'future');
  // the game's own save (SaveSystem v2) is imported read-only
  globalThis.localStorage = storage;
  const legacy = new SaveSystem(); legacy.set('kai.trust', 3); legacy.save('city');
  const imp = new SaveStore({ storage }); assert.equal(imp.importLegacy(), true);
  assert.equal(imp.get('kai.trust'), 3); assert.equal(imp.state.checkpoint, 'city'); assert.equal(imp.state.meta.migratedFrom, 2);
  assert.ok(new SaveSystem().load(), 'la sauvegarde du jeu reste intacte');
  const auto = new SaveStore({ storage: new MemoryStorage() }); auto.set('x'); auto.tick(10, 20); assert.equal(auto.slots().length, 0); auto.tick(11, 20); assert.equal(auto.slots().length, 1);
});
