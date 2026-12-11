import { test } from 'node:test';
import assert from 'node:assert/strict';
import { AnimationClip, QuaternionKeyframeTrack, Quaternion, Vector3 } from 'three';
import { buildSkeleton, BONE_NAMES, retargetClip, canonicalBoneName } from '../../src/production/characters/Skeleton.js';
import { createCharacter, MORPHS, LOOKS } from '../../src/production/characters/CharacterFactory.js';
import { CLIPS, buildLibrary } from '../../src/production/characters/AnimationLibrary.js';
import { Animator } from '../../src/production/characters/Animator.js';
import { FaceController, EXPRESSIONS, lipTimeline, visemeOf } from '../../src/production/characters/FaceController.js';
import { NavGrid, NavAgent } from '../../src/production/characters/Navigation.js';
import { seq, sel, cond, act, wait, not, cooldown, S, F, R, stepAside } from '../../src/production/characters/Behavior.js';
import { Character } from '../../src/production/characters/Character.js';
import { CollisionWorld } from '../../src/production/world/CollisionWorld.js';
import { EventBus } from '../../src/production/core/EventBus.js';
import { KAI_EXPRESSIONS } from '../../src/actors/Kai.js';

test('squelette humanoïde : 22 os, hiérarchie, noms Mixamo/VRM reconnus, reciblage', () => {
  const r = buildSkeleton({ height: 1.75 });
  assert.equal(r.list.length, 22); assert.deepEqual(r.list.map((b) => b.name), BONE_NAMES);
  assert.ok(Math.abs(r.world.Head.y - 1.56) < 0.01, `tête à ${r.world.Head.y}`);
  assert.equal(canonicalBoneName('mixamorig:LeftForeArm'), 'LeftForeArm');
  assert.equal(canonicalBoneName('leftLowerArm'), 'LeftForeArm');
  assert.equal(canonicalBoneName('Tail'), null);
  const clip = new AnimationClip('m', 1, [
    new QuaternionKeyframeTrack('mixamorig:Spine.quaternion', [0, 1], [0, 0, 0, 1, 0, 0.1, 0, 0.995]),
    new QuaternionKeyframeTrack('mixamorig:Tail.quaternion', [0, 1], [0, 0, 0, 1, 0, 0, 0, 1]),
  ]);
  assert.deepEqual(retargetClip(clip).tracks.map((t) => t.name), ['Spine.quaternion']);
  assert.ok(Math.abs(buildSkeleton({ height: 1.4 }).world.Head.y - 1.56 * 0.8) < 0.01, 'taille paramétrable');
});

test('modèles : poids de skinning normalisés, os valides, 11 morphs faciaux', () => {
  for (const look of Object.keys(LOOKS)) {
    const c = createCharacter({ look });
    for (const mesh of [c.body, c.face]) {
      const w = mesh.geometry.attributes.skinWeight, i = mesh.geometry.attributes.skinIndex;
      for (let v = 0; v < w.count; v++) {
        const s = w.getX(v) + w.getY(v) + w.getZ(v) + w.getW(v);
        assert.ok(Math.abs(s - 1) < 1e-4, `${look} poids ${s}`);
        for (const k of ['getX', 'getY', 'getZ', 'getW']) assert.ok(i[k](v) < 22);
      }
    }
    assert.deepEqual(c.face.geometry.morphAttributes.position.map((m) => m.name), MORPHS);
    const tris = c.body.geometry.index.count / 3 + c.face.geometry.index.count / 3;
    assert.ok(tris < 6000, `${look} : ${tris} triangles (budget mobile 6000)`);
  }
});

test('le skinning suit les os : lever le bras déplace la main, pas la tête', () => {
  const c = createCharacter();
  const pos = c.body.geometry.attributes.position, idx = c.body.geometry.attributes.skinIndex, hand = c.rig.index.RightHand;
  let v = -1; for (let k = 0; k < pos.count; k++) if (idx.getX(k) === hand) { v = k; break; }
  assert.ok(v >= 0);
  const before = c.body.getVertexPosition(v, new Vector3()).clone();
  c.body.skeleton.bones[c.rig.index.RightArm].quaternion.setFromAxisAngle(new Vector3(0, 0, 1), -1.2);
  c.group.updateMatrixWorld(true); c.body.skeleton.update();
  const after = c.body.getVertexPosition(v, new Vector3()).applyMatrix4(c.body.bindMatrix);
  assert.ok(before.distanceTo(c.body.boneTransform ? after : after) > 0.3, `main déplacée de ${before.distanceTo(after).toFixed(2)} m`);
});

test('animations : 7 clips, boucles fermées, tous les os clés', () => {
  const r = buildSkeleton(), lib = buildLibrary(r);
  assert.deepEqual(Object.keys(lib), Object.keys(CLIPS));
  for (const [name, clip] of Object.entries(lib)) {
    assert.equal(clip.validate(), true, name);
    const bones = new Set(clip.tracks.map((t) => t.name.split('.')[0]));
    assert.equal(bones.size, 22, `${name} : ${bones.size} os animés`);
    if (CLIPS[name].loop) for (const t of clip.tracks) {
      const n = t.getValueSize(), v = t.values;
      for (let k = 0; k < n; k++) assert.ok(Math.abs(v[k] - v[v.length - n + k]) < 1e-5, `${name} ${t.name} ne boucle pas`);
    }
  }
});

test('animateur : locomotion pondérée par la vitesse, action ponctuelle, regard', async () => {
  const c = createCharacter(), a = new Animator(c);
  a.setSpeed(0); a.update(0.1);
  assert.equal(a.actions.idle.getEffectiveWeight(), 1);
  a.setSpeed(1.3); a.update(0.1);
  assert.equal(a.actions.walk.getEffectiveWeight(), 1); assert.equal(a.actions.idle.getEffectiveWeight(), 0);
  a.setSpeed(3.4); a.update(0.1); assert.equal(a.actions.run.getEffectiveWeight(), 1);
  a.setSpeed(0); a.update(0.1);
  const p = a.play('wave'); let t = 0; let done = false; p.then(() => (done = true));
  while (!done && t < 4) { a.update(1 / 30); t += 1 / 30; await Promise.resolve(); }
  assert.ok(done && t > 2.3 && t < 2.6, `geste fini en ${t.toFixed(2)} s (clip 2,4 s)`);
  // walking leg actually swings (thigh rotation changes over the cycle)
  a.setSpeed(1.3); const qs = []; for (let i = 0; i < 16; i++) { a.update(1 / 30); qs.push(c.rig.bones.LeftUpLeg.quaternion.x); }
  assert.ok(Math.max(...qs) - Math.min(...qs) > 0.15, 'la cuisse oscille');
  a.setSpeed(0); a.lookAt(new Vector3(1.2, 1.65, 3));
  for (let i = 0; i < 90; i++) a.update(1 / 30);
  assert.ok(a.lookError() < 0.08, `erreur de regard ${a.lookError().toFixed(3)} rad`);
  for (let i = 0; i < 300; i++) a.update(1 / 30);
  assert.ok(a.lookError() < 0.08, 'pas de dérive dans le temps');
});

test('visage : expressions (dont celles de Kai), clignement naturel, synchronisation labiale', () => {
  for (const e of KAI_EXPRESSIONS) assert.ok(EXPRESSIONS[e], `expression de Kai ${e} disponible`);
  const c = createCharacter(), f = new FaceController(c.face, { seed: 4 });
  f.set('happy'); for (let i = 0; i < 30; i++) f.update(1 / 30);
  assert.ok(c.face.morphTargetInfluences[c.face.morphTargetDictionary.smile] > 0.95);
  f.set('neutral'); let closed = 0, opened = 0;
  for (let i = 0; i < 60 * 30; i++) { f.update(1 / 60); const w = c.face.morphTargetInfluences[0]; if (w > 0.9) closed++; else opened++; }
  const rate = f.blinks / 30 * 60; assert.ok(rate >= 8 && rate <= 30, `${rate.toFixed(1)} clignements/min`);
  assert.ok(closed / (closed + opened) < 0.06, 'yeux surtout ouverts');
  assert.deepEqual(['a', 'é', 'o', 'm', 't', ' '].map(visemeOf), ['A', 'E', 'O', 'M', 'C', 'rest']);
  const tl = lipTimeline('Va. Je reste.'); assert.ok(tl.duration > 0.8 && tl.duration < 2);
  f.speak('Ouvre'); let maxRound = 0; while (f.speaking) { f.update(1 / 60); maxRound = Math.max(maxRound, c.face.morphTargetInfluences[c.face.morphTargetDictionary.mouthRound]); }
  assert.ok(maxRound > 0.4, 'la bouche s\'arrondit sur « ou »');
  for (let i = 0; i < 30; i++) f.update(1 / 60);
  assert.ok(c.face.morphTargetInfluences[c.face.morphTargetDictionary.mouthOpen] < 0.05, 'bouche refermée après la réplique');
});

function arena() {
  const col = new CollisionWorld(); col.addHeightfield(() => 0);
  col.addBox({ x: 0, y: 1.5, z: 0, hx: 6, hy: 1.5, hz: 0.5, walkable: false });      // wall
  col.addBox({ x: 8, y: 1.5, z: 5, hx: 0.5, hy: 1.5, hz: 12, walkable: false });     // closed east side
  col.addBox({ x: -12, y: 0.4, z: 8, hx: 2, hy: 0.4, hz: 2 });                      // 0.8 m block: too high
  return { col, grid: new NavGrid(col, { bounds: { x0: -15, z0: -15, x1: 15, z1: 15 }, cell: 0.5 }) };
}

test('navigation : contournement, lissage, pas de coins coupés, cibles inaccessibles', () => {
  const { col, grid } = arena();
  const p = grid.find(0, -5, 0, 5);
  assert.ok(p && p.length >= 3 && p.length <= 6, `chemin de ${p?.length} points`);
  for (let i = 1; i < p.length; i++) assert.equal(col.raycast({ x: p[i - 1].x, y: 1, z: p[i - 1].z }, { x: p[i].x, y: 1, z: p[i].z }).hit, false, 'segment sans obstacle');
  const len = p.slice(1).reduce((a, q, i) => a + Math.hypot(q.x - p[i].x, q.z - p[i].z), 0);
  assert.ok(len < 18, `longueur ${len.toFixed(1)} m (contournement court)`);
  const onTop = grid.find(0, -5, -12, 8, { partial: true }); // goal on a block too high to climb: closest reachable cell
  assert.equal(grid.find(0, -5, -12, 8), null, 'sans partial : inaccessible');
  assert.ok(onTop && Math.hypot(onTop.at(-1).x + 12, onTop.at(-1).z - 8) < 3.2 && onTop.at(-1).y < 0.1);
  grid.block(-8, 0.5, 2.5); const blocked = grid.find(-9, -5, -9, 5); grid.block(-8, 0.5, 2.5, false);
  assert.ok(blocked, 'passage alternatif');
  // a goal enclosed by walls is unreachable: no path rather than a wrong one
  for (const [x, z, hx, hz] of [[-11, -11, 2.5, 0.25], [-11, -6, 2.5, 0.25], [-13.5, -8.5, 0.25, 2.5], [-8.5, -8.5, 0.25, 2.5]]) col.addBox({ x, y: 1.5, z, hx, hy: 1.5, hz, walkable: false });
  grid.rebuild();
  assert.equal(grid.find(0, -5, -11, -8.5), null);
});

test('agents : arrivée, séparation, pas de traversée de mur', () => {
  const { col, grid } = arena();
  const a = new NavAgent(grid, new Vector3(0, 0, -5), { speed: 1.4 }), b = new NavAgent(grid, new Vector3(1, 0, -5));
  a.neighbours = [b]; b.neighbours = [a];
  a.goTo(0, 5); b.goTo(0.5, 5);
  let minD = 9, t = 0;
  for (; t < 30 && !(a.arrived && b.arrived); t += 1 / 30) {
    a.update(1 / 30); b.update(1 / 30); minD = Math.min(minD, a.pos.distanceTo(b.pos));
    assert.equal(col.blocked(a.pos.x, a.pos.z, 0, 0.3), false, 'a dans un mur');
  }
  assert.ok(a.arrived && b.arrived, `arrivés en ${t.toFixed(1)} s`);
  assert.ok(minD > 0.6, `distance minimale ${minD.toFixed(2)} m`);
  assert.ok(Math.hypot(a.pos.x, a.pos.z - 5) < 0.9);
});

test('arbres de comportement : séquence, sélecteur réactif, attente, cooldown', () => {
  const log = [];
  let gate = true;
  const tree = sel(seq(cond(() => gate), act(() => { log.push('A'); return R; })), act(() => { log.push('B'); return R; }));
  tree.tick({}, 0.1); gate = false; tree.tick({}, 0.1); gate = true; tree.tick({}, 0.1);
  assert.deepEqual(log, ['A', 'B', 'A'], 'priorité réévaluée à chaque tick');
  const w = seq(wait(0.5), act(() => S)); let r; let n = 0; do { r = w.tick({}, 0.1); n++; } while (r === R);
  assert.equal(r, S); assert.equal(n, 5);
  assert.equal(not(cond(() => true)).tick({}, 0), F);
  const ctx = { time: 0 }; let fired = 0; const cd = cooldown(2, act(() => { fired++; return S; }));
  for (let i = 0; i < 50; i++) { ctx.time = i * 0.1; cd.tick(ctx, 0.1); }
  assert.equal(fired, 3, 'une fois toutes les 2 s sur 5 s');
});

test('personnage complet : erre, remarque le joueur, s\'écarte, interface d\'acteur du DialogueSystem', () => {
  const { grid } = arena(); const bus = new EventBus();
  const c = new Character({ id: 'npc', grid, pos: [-5, 0, -8], bus, seed: 2 });
  c.setBehavior(sel(stepAside({ range: 1.8 })));
  const player = new Vector3(-5, 0, -9.2), vel = { x: 0, z: 2 };
  for (let i = 0; i < 90; i++) c.update(1 / 30, { player, playerVel: vel });
  assert.equal(bus.count('npc.stepAside'), 1);
  assert.ok(Math.hypot(c.pos.x - player.x, c.pos.z - player.z) > 1.6, 's\'est écarté');
  assert.equal(typeof c.headPosition().y, 'number'); assert.ok(c.headPosition().y > 1.5);
  c.setSpeaking(true, 'Bonjour.'); assert.ok(c.face.speaking); c.setSpeaking(false);
  c.setExpression('sad'); assert.equal(c.face.expression, 'sad');
  assert.deepEqual(bus.names().filter((n) => n.startsWith('npc.')), ['npc.stepAside', 'npc.speak', 'npc.silent', 'npc.expression']);
  c.dispose();
});
