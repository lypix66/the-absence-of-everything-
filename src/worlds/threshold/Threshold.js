// Chapter 1 — LE SEUIL : « Et si rien n'attendait après la mort ? »
// World logic: builds the city, wires the systems (gaze, blink, dialogue,
// save), the companion and the inhabitants, and runs the six acts.
import { Group, HemisphereLight, DirectionalLight, PointLight, Vector3, Color } from 'three';
import { G } from '../../render/glsl.js';
import { clamp, damp, smoothstep, lerp } from '../../core/noise.js';
import { gwait as wait, gtween as tween } from '../../core/time.js';
import { createSky, createIris } from '../awakening/Sky.js';
import { createOcean } from '../awakening/Ocean.js';
import { createMonoliths } from '../awakening/Rocks.js';
import { createJellies, createMotes } from '../awakening/Life.js';
import { cityMaterials } from './materials.js';
import { buildCity, P, Y } from './City.js';

export class Threshold {
  constructor(game) {
    this.game = game;
    this.name = 'threshold';
    this.t = 0;
    this.state = 'idle';
  }

  build() {
    const { engine } = this.game;
    const scene = engine.scene, q = engine.q;
    this.root = new Group(); scene.add(this.root);

    G.uSunDir.value.set(0.12, 0.2, -1).normalize();
    G.uFogColor.value.set(0x2a1a44);
    G.uFogSun.value.set(0xf0a080);
    G.uFogDensity.value = 0.0021;
    G.uIris.value = 0.15; G.uFlow.value = 0; G.uWorldGlow.value = 1; G.uReality.value = 0; G.uLayer.value = 0;

    const hemi = new HemisphereLight(0x8a70d0, 0x1a3a40, 1.25);
    const sun = new DirectionalLight(0xffc29a, 2.2); sun.position.copy(G.uSunDir.value).multiplyScalar(200);
    const fill = new DirectionalLight(0x5a7ad0, 0.6); fill.position.set(-0.6, 0.5, 0.8).multiplyScalar(200);
    this.root.add(hemi, sun, fill);
    this.hemi = hemi; this.sun = sun;
    // pool of warm lights re-assigned to the nearest lanterns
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

    // small details stay out of the sea reflection
    engine.camera.layers.enable(1);
    this.sea.camera.layers.set(0);
    for (const o of [this.motes]) o.layers.set(1);
    this.city.group.traverse((o) => { if (o.name === 'flowers' || o.name === 'grass' || o.isPoints) o.layers.set(1); });

    engine.bloom.strength = 0.75; engine.bloom.threshold = 1.0; engine.bloom.radius = 0.65;
    engine.raysStrength = 0.45;
    Object.assign(engine.fx, {});
    this.prTargets = [this.motes.userData, this.jellies.userData, this.monoliths.userData.falls.userData, ...this.city.prTargets];
    this.onSize(engine.width * engine.pr, engine.height * engine.pr);
  }

  onSize(w, h) {
    for (const t of this.prTargets) t?.setPR?.(this.game.engine.pr);
    this.sea?.userData.resize(w, h);
  }

  groundHeight(x, z, y) { const h = this.ground.height(x, z, y); return h > -1e8 ? h : -50; }
  collide(nx, nz, y, r) { const p = this.game.player.pos; return this.ground.collide(p.x, p.z, nx, nz, y, r); }

  titleCamera(t, cam) {
    cam.position.set(-26 + Math.sin(t * 0.03) * 4, 22 + Math.sin(t * 0.05) * 1.2, 70 - t * 0.15);
    cam.lookAt(0, 14, -10);
  }

  start() {
    const { player } = this.game;
    player.pos.copy(P.plaza).add(new Vector3(0, 0, 9));
    player.yaw = 0; player.pitch = 0;
    this.state = 'play';
  }

  update(dt) {
    const { engine, player } = this.game;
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
    // light pool: nearest lanterns get a real light
    if ((this._lp = (this._lp || 0) - dt) <= 0) {
      this._lp = 0.25;
      const lights = this.city.lights;
      const sorted = lights.map((l) => [l, l.p.distanceToSquared(cam.position) * (l.strong ? 0.25 : 1)]).sort((a, b) => a[1] - b[1]);
      this.pool.forEach((pl, i) => {
        const e = sorted[i]; if (!e) { pl.intensity = 0; return; }
        pl.position.copy(e[0].p); pl.color.copy(e[0].c); pl.userData.target = e[0].strong ? 26 : 9;
      });
    }
    for (const pl of this.pool) pl.intensity = damp(pl.intensity, pl.userData.target || 0, 3, dt);
  }

  dispose() {
    this.root.traverse((o) => { o.geometry?.dispose?.(); });
    this.game.engine.scene.remove(this.root);
  }
}
