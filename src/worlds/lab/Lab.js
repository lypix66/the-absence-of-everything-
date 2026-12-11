// ABSOLUTE_VISUAL_EVOLUTION_LAB (phase 06) — the visual laboratory, reached with ?world=lab.
// NOT part of the chapter flow: the new generators are validated here before any integration.
// World contract (AI_KNOWLEDGE/ARCHITECTURE.md): build, start, update, groundHeight, collide,
// interact, dispose, onSize, titleCamera.
import { G } from '../../render/glsl.js';
import { IS_TOUCH } from '../../core/Input.js';
import { createSky, createIris } from '../awakening/Sky.js';
import { createMotes } from '../awakening/Life.js';
import { buildLab } from './build.js';

export class Lab {
  constructor(game) { this.game = game; this.name = 'lab'; this.t = 0; }

  build() {
    const { engine } = this.game, q = engine.qualityKey || 'medium';
    const t0 = performance.now();
    this.d = buildLab({ quality: q });
    engine.scene.add(this.d.root);
    const lit = this.d.builder.lighting.rig({ preset: 'dusk', sunDir: [1, 0.25, -0.3] });
    this.d.root.add(lit);
    G.uFogColor.value.set(0x2a1a44); G.uFogSun.value.set(0xf0a080); G.uFogDensity.value = 0.004;
    G.uIris.value = 0.15; G.uFlow.value = 0; G.uWorldGlow.value = 1; G.uReality.value = 0; G.uLayer.value = 0;
    this.sky = createSky(); this.d.root.add(this.sky);
    this.iris = createIris(); this.d.root.add(this.iris);
    this.motes = createMotes(engine.q); this.d.root.add(this.motes);
    this.d.builder.lighting.add(this.d.emitters);
    // water reads as water at dusk (deep blue, teal shallows), not as a neon strip
    for (const k of ['water', 'cascade']) { const w = this.d.builder.lib.mats.get(k); if (w) { w.uniforms.uDeep.value.set(0x0c1a40); w.uniforms.uShallow.value.set(0x2a7a8a); } }
    engine.bloom.strength = 0.7; engine.bloom.threshold = 1.0; engine.bloom.radius = 0.6;
    engine.raysStrength = 0.4; engine.fx.uSat.value = 1.05; engine.fx.uVignette.value = 0.5;
    this.buildMs = Math.round(performance.now() - t0);
    this.onSize();
  }

  start({ skipIntro } = {}) {
    const { player, ui } = this.game;
    this.spawn(); player.control = true; player.lookEnabled = true;
    ui.hint(IS_TOUCH ? 'Laboratoire visuel.' : 'Laboratoire visuel. <kbd>E</kbd> : interagir.', skipIntro ? 2000 : 5000);
  }
  spawn() {
    const { player } = this.game;
    player.pos.set(0, this.d.collision.groundHeight(0, 6, 5), 6); player.vel.set(0, 0, 0); player.yaw = 0; player.pitch = 0.02;
  }
  groundHeight(x, z, y) { return this.d.collision.groundHeight(x, z, y); }
  collide(x, z, y, r) { return this.d.collision.collide(x, z, y, r); }
  interact() { return false; }

  update(dt) {
    const { player, engine, mode } = this.game, cam = engine.camera;
    this.t += dt;
    this.sky.userData.update(cam); this.iris.userData.update(cam, this.t);
    this.motes.userData?.update?.(this.t, cam);
    this.d.builder.update(dt, cam);
    if (mode !== 'play') return;
    if (this.d.collision.fellOut(player.pos.y)) this.spawn();
  }
  onSize() { this.motes?.userData?.setPR?.(this.game.engine.pr); }
  titleCamera(t, cam) { cam.position.set(Math.sin(t * 0.03) * 30, 14, 40); cam.lookAt(0, 4, 0); }
  dispose() {
    const owned = new Set(); this.d.builder.tracker.items?.forEach?.((o) => owned.add(o));
    for (const o of [this.sky, this.iris, this.motes]) o.traverse((m) => { if (!owned.has(m.geometry)) m.geometry?.dispose?.(); if (m.material && !m.material.userData?.shared) [].concat(m.material).forEach((x) => x.dispose?.()); });
    this.d.dispose(); this.game.ui.prompt(null);
  }
}
