// QUARTIER DE LA VEILLE — a playable district of the City of the Threshold,
// built entirely by the studio's procedural tools (no Blender, no external model).
// Reached with ?world=quartier ; it is NOT part of the chapter flow (validation first).
//
// World contract (AI_KNOWLEDGE/ARCHITECTURE.md): build, start, update, groundHeight,
// collide, interact, dispose, onSize, titleCamera.
//
// Gameplay here is quiet on purpose: walk, listen to the inhabitants (E near
// someone), and the belvedere — stand still there and the Iris answers.
import { Vector3, Color } from 'three';
import { G } from '../../render/glsl.js';
import { damp } from '../../core/noise.js';
import { IS_TOUCH } from '../../core/Input.js';
import { createSky, createIris } from '../awakening/Sky.js';
import { createMotes } from '../awakening/Life.js';
import { Inhabitant } from '../../actors/Inhabitant.js';
import { buildDistrict } from './build.js';
import * as PLAN from './plan.js';

const V = (x, y, z) => new Vector3(x, y, z);
const ZONE_NAMES = { plaza: 'Place de la Veille', main: PLAN.STREETS.main.name, west: PLAN.STREETS.west.name, east: PLAN.STREETS.east.name, garden: PLAN.GARDEN.name, quay: 'Quai du canal', bridge: 'Pont du canal', belvedere: PLAN.BELVEDERE.name };

export class District {
  constructor(game) {
    this.game = game; this.name = 'quartier'; this.t = 0; this.zone = null; this.contemplation = 0; this.barkCD = 0; this.seen = new Set();
  }

  build() {
    const { engine } = this.game, q = engine.qualityKey || 'medium';
    const t0 = performance.now();
    this.d = buildDistrict({ quality: q });
    engine.scene.add(this.d.root);
    // atmosphere: the game's own sky and Iris (as in Chapter I), sun low in the east
    const lit = this.d.builder.lighting.rig({ preset: 'dusk', sunDir: [1, 0.2, -0.32] });
    this.d.root.add(lit);
    G.uFogColor.value.set(0x2a1a44); G.uFogSun.value.set(0xf0a080); G.uFogDensity.value = 0.0042;
    G.uIris.value = 0.15; G.uFlow.value = 0; G.uWorldGlow.value = 1; G.uReality.value = 0; G.uLayer.value = 0;
    this.d.builder.lighting.hemi.intensity = 1.25; this.d.builder.lighting.sun.intensity = 2.0;
    this.sky = createSky(); this.d.root.add(this.sky);
    this.iris = createIris(); this.d.root.add(this.iris);
    this.motes = createMotes(engine.q); this.d.root.add(this.motes);
    this.d.builder.lighting.add(this.d.emitters);
    // the canal reads as water at dusk, not as a neon strip
    const water = this.d.builder.lib.mats.get('water');
    if (water) { water.uniforms.uDeep.value.set(0x0c1238); water.uniforms.uShallow.value.set(0x1f5a72); }
    this.buildPeople();
    engine.bloom.strength = 0.7; engine.bloom.threshold = 1.0; engine.bloom.radius = 0.6;
    engine.raysStrength = 0.4;
    engine.fx.uSat.value = 1.05; engine.fx.uVignette.value = 0.55;
    this.buildMs = Math.round(performance.now() - t0);
    this.onSize(engine.width * engine.pr, engine.height * engine.pr);
  }

  buildPeople() {
    Inhabitant.cullDistance = this.game.engine.qualityKey === 'low' ? 30 : 46;
    const h = (x, z) => this.d.collision.groundHeight(x, z, 5);
    this.people = PLAN.PEOPLE.map((p) => {
      const i = new Inhabitant({ notice: 5, ...p, pos: V(p.pos[0], h(p.pos[0], p.pos[1]), p.pos[1]), path: p.path ? p.path.map(([x, z]) => V(x, h(x, z), z)) : undefined, barks: PLAN.BARKS[p.id] ? { default: PLAN.BARKS[p.id] } : undefined });
      if (p.look) i.lookAtPos = V(...p.look);
      this.d.root.add(i.root); return i;
    });
    const byId = Object.fromEntries(this.people.map((r) => [r.id, r]));
    for (const r of this.people) if (r.def.partner) r.partner = byId[r.def.partner];
    this.ground = { height: (x, z, y) => this.d.collision.groundHeight(x, z, y) };
  }

  start({ skipIntro } = {}) {
    const { player, ui } = this.game;
    this.spawn();
    player.control = true; player.lookEnabled = true;
    ui.hint(IS_TOUCH ? 'Explore le quartier. Touche une personne pour l\'écouter.' : 'Explore le quartier. <kbd>E</kbd> près d\'une personne pour l\'écouter.', skipIntro ? 2500 : 7000);
  }
  spawn() {
    const { player } = this.game, S = PLAN.SPAWN;
    player.pos.set(S.x, this.d.collision.groundHeight(S.x, S.z, 5), S.z); player.vel.set(0, 0, 0);
    player.yaw = S.yaw; player.pitch = 0.02;
  }

  groundHeight(x, z, y) { return this.d.collision.groundHeight(x, z, y); }
  collide(x, z, y, r) { return this.d.collision.collide(x, z, y, r); }

  nearestPerson(max = 3.2) {
    const pp = this.game.player.pos; let best = null, bd = max;
    for (const p of this.people) { const d = p.pos.distanceTo(pp); if (d < bd && p.def.barks) { bd = d; best = p; } }
    return best;
  }
  interact() {
    const p = this.nearestPerson(); if (!p) return false;
    const lines = p.def.barks.default, k = (p._bi = ((p._bi ?? -1) + 1) % lines.length);
    this.game.ui.bark('', lines[k]); p.gestureDo?.('open', 1.4); this.game.audio.tick?.(900, 0.02);
    return true;
  }

  update(dt) {
    const { player, engine, ui, mode } = this.game, cam = engine.camera;
    this.t += dt; const t = this.t;
    this.sky.userData.update(cam); this.iris.userData.update(cam, t);
    this.motes.userData?.update?.(t, cam);
    this.d.builder.update(dt, cam);
    for (const p of this.people) p.update(dt, t, { player, ground: this.ground, conversing: false });
    if (mode !== 'play') return;
    // respawn if something went wrong (the edge colliders should make this impossible)
    if (this.d.collision.fellOut(player.pos.y)) { this.spawn(); this.respawns = (this.respawns || 0) + 1; }
    // zone names, once each (the city introduces itself)
    const z = this.d.zoneAt(player.pos.x, player.pos.z);
    if (z !== this.zone) { this.zone = z; if (ZONE_NAMES[z] && !this.seen.has(z)) { this.seen.add(z); ui.toast(ZONE_NAMES[z], 2600); } }
    // prompt near someone who speaks
    const near = this.nearestPerson();
    ui.prompt(near ? (IS_TOUCH ? 'Écouter' : '<kbd>E</kbd> Écouter') : null);
    // contemplation: standing still on the belvedere opens the Iris and calms the image
    const target = z === 'belvedere' ? player.stillness : 0;
    this.contemplation = damp(this.contemplation, target, 1.2, dt);
    const k = this.contemplation;
    G.uIris.value = 0.15 + k * 0.6;
    G.uFogDensity.value = 0.0042 - k * 0.0018;
    engine.fx.uVignette.value = 0.55 + k * 0.25;
    engine.fx.uSat.value = 1.05 + k * 0.15;
    if (k > 0.85 && !this.contemplated) { this.contemplated = true; ui.toast('Le silence répond.', 3200); }
  }

  onSize() { this.motes?.userData?.setPR?.(this.game.engine.pr); }

  titleCamera(t, cam) {
    // slow drift over the plaza towards the belvedere and the Iris
    const a = t * 0.02;
    cam.position.set(-18 + Math.sin(a) * 6, 16 + Math.sin(t * 0.05) * 1.5, 34 - Math.cos(a) * 4);
    cam.lookAt(12, 4, -4);
  }

  dispose() {
    // free GPU buffers of everything not owned by the procedural builder (sky, Iris, motes, people);
    // a cached geometry that is reused later is simply uploaded again
    const owned = new Set(); this.d.builder.tracker.items?.forEach?.((o) => owned.add(o));
    for (const o of [this.sky, this.iris, this.motes, ...this.people.map((p) => p.root)]) o.traverse((m) => { if (!owned.has(m.geometry)) m.geometry?.dispose?.(); if (m.material && !m.material.userData?.shared) [].concat(m.material).forEach((x) => x.dispose?.()); });
    for (const p of this.people) p.root.parent?.remove(p.root);
    this.d.dispose();
    this.game.ui.prompt(null);
  }
}
