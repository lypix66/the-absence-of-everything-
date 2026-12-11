import { test } from 'node:test';
import assert from 'node:assert/strict';
import { EventBus } from '../../src/production/core/EventBus.js';
import { CollisionWorld } from '../../src/production/world/CollisionWorld.js';
import { validateMap, zoneAt } from '../../src/production/world/MapSpec.js';
import { DIMENSIONS, DimensionManager, blend } from '../../src/production/world/Dimensions.js';
import { MAP } from '../../src/production/content/demo-content.js';
import { Player } from '../../src/core/Player.js';
import { G } from '../../src/render/glsl.js';
import { PerspectiveCamera } from 'three';

test('EventBus : ordre, jokers, once, wait, historique', async () => {
  const bus = new EventBus(), got = [];
  bus.on('a.b', (p) => got.push(['exact', p.v]));
  bus.on('a.*', (p, n) => got.push(['ns', n]));
  bus.on('*', (p, n) => got.push(['all', n]));
  bus.once('a.b', () => got.push(['once']));
  bus.emit('a.b', { v: 1 }); bus.emit('a.b', { v: 2 });
  assert.deepEqual(got.slice(0, 4), [['exact', 1], ['once'], ['ns', 'a.b'], ['all', 'a.b']]);
  assert.equal(got.filter((g) => g[0] === 'once').length, 1);
  const w = bus.wait('x', (p) => p.k === 2); bus.emit('x', { k: 1 }); bus.emit('x', { k: 2 });
  assert.equal((await w).k, 2);
  assert.equal(bus.count('a.b'), 2); assert.equal(bus.last('x').k, 2);
  bus.on('boom', () => { throw new Error('listener cassé'); }); const orig = console.error; console.error = () => {};
  bus.emit('boom'); console.error = orig; // a broken listener never breaks the emitter
});

test('CollisionWorld : sol, marche, boîtes orientées, cylindres, rayon', () => {
  const c = new CollisionWorld({ killY: -20 });
  c.addHeightfield((x) => (x > 10 ? null : 0));
  c.addBox({ x: 0, y: 0.15, z: 5, hx: 2, hy: 0.15, hz: 2 });            // walkable step 0.3 m
  c.addBox({ x: 0, y: 2, z: -5, hx: 2, hy: 2, hz: 0.5, ry: Math.PI / 4, walkable: false }); // rotated wall
  c.addCylinder({ x: 6, z: 0, r: 1 });
  assert.equal(c.groundHeight(0, 0, 0), 0);
  assert.equal(c.groundHeight(0, 5, 0), 0.3, 'marche franchissable');
  assert.equal(c.groundHeight(0, 5, -0.2), 0, 'marche trop haute depuis plus bas : reste au sol');
  assert.equal(c.groundHeight(20, 0, 0), -Infinity, 'vide hors du terrain');
  const p = c.collide(6.2, 0, 0, 0.4); assert.ok(Math.hypot(p.x - 6, p.z) >= 1.4 - 1e-6, 'repoussé du cylindre');
  const q = c.collide(0, -5, 0, 0.4); assert.ok(c.blocked(0, -5, 0, 0.4)); assert.ok(Math.hypot(q.x, q.z + 5) > 0.5, 'sorti du mur tourné');
  assert.equal(c.raycast({ x: 0, y: 1, z: -10 }, { x: 0, y: 1, z: 0 }).hit, true);
  assert.equal(c.raycast({ x: -9, y: 1, z: 9 }, { x: 9, y: 1, z: 9 }).hit, false);
  assert.ok(c.fellOut(-25));
});

test('le Player du jeu marche dans un CollisionWorld sans adaptation (collisions réelles)', () => {
  const c = new CollisionWorld();
  c.addHeightfield(() => 0);
  c.addBox({ x: 0, y: 1.5, z: -6, hx: 4, hy: 1.5, hz: 0.5, walkable: false }); // wall ahead
  c.addBox({ x: 16, y: 0.2, z: 0, hx: 12, hy: 0.2, hz: 2 }); // a 0.4 m platform to climb (x 4..28)
  const cam = new PerspectiveCamera(); const pl = new Player(cam);
  const input = { f: 1, consumeLook: () => [0, 0], axis: () => ({ f: input.f, s: 0, run: false }) };
  const world = { groundHeight: (x, z, y) => c.groundHeight(x, z, y), collide: (x, z, y, r) => c.collide(x, z, y, r) };
  for (let i = 0; i < 240; i++) { G.uTime.value += 1 / 60; pl.update(1 / 60, input, world); }
  assert.ok(pl.pos.z > -5.5 - 0.46 && pl.pos.z < -4.9, `arrêté devant le mur (z=${pl.pos.z.toFixed(2)})`);
  pl.pos.set(0, 0, 0); pl.vel.set(0, 0, 0); pl.yaw = -Math.PI / 2;
  for (let i = 0; i < 120; i++) pl.update(1 / 60, input, world);
  assert.ok(pl.pos.x > 5, 'avance vers +x'); assert.equal(pl.pos.y, 0.4, 'monte sur le bloc');
});

test('MapSpec : la carte de démonstration est valide ; les erreurs sont détectées', () => {
  const v = validateMap(MAP, { dimensions: DIMENSIONS });
  assert.ok(v.ok, v.errors.join(' ; '));
  const bad = validateMap({ id: 'x', bounds: { x0: 0, z0: 0, x1: 10, z1: 10 }, districts: [{ type: 'tower', x: 1, z: 1 }, { type: 'plaza', x: 1, z: 1, props: [{ kind: 'tv' }] }], spawns: { player: [50, 0, 50] }, zones: [{ id: 'a', x: 1, z: 1, r: 1 }, { id: 'a', x: 1, z: 1, r: 1 }], dimension: 'nope' }, { dimensions: DIMENSIONS });
  assert.equal(bad.ok, false);
  for (const s of ['type inconnu', 'kind inconnu', 'spawn player hors limites', 'dupliqué', 'dimension inconnue']) assert.ok(bad.errors.some((e) => e.includes(s)), s);
  assert.equal(zoneAt(MAP, 9.5, 6).id, 'well'); assert.equal(zoneAt(MAP, 0, 0).id, 'plaza'); assert.equal(zoneAt(MAP, 40, 38), null);
});

test('Dimensions : mélange continu et transition complète avec événements', async () => {
  const a = DIMENSIONS['threshold-dusk'], b = DIMENSIONS['cosmic-void'];
  assert.equal(blend(a, b, 0).density, a.density); assert.equal(blend(a, b, 1).density, b.density);
  const mid = blend(a, b, 0.5); assert.ok(mid.density > Math.min(a.density, b.density) && mid.density < Math.max(a.density, b.density));
  const bus = new EventBus(), player = { gravity: 9, fly: false };
  const dm = new DimensionManager({ bus, initial: 'threshold-dusk' }).bind({ G, player });
  const done = dm.go('cosmic-void', 2);
  for (let i = 0; i < 70; i++) dm.update(1 / 30);
  await done;
  assert.equal(dm.current, 'cosmic-void'); assert.equal(player.fly, true); assert.equal(player.gravity, 3);
  assert.ok(Math.abs(G.uFogDensity.value - b.density) < 1e-9);
  assert.deepEqual([bus.count('dimension.leave'), bus.count('dimension.enter')], [1, 1]); assert.ok(bus.count('dimension.progress') >= 59);
  assert.throws(() => dm.go('inexistante'));
});
