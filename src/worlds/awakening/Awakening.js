// MONDE I — L'ÉVEIL
// A mirror sea at perpetual dusk. A Witness. Three echoes of a life.
// Mechanics: walking on the mirror · closing one's eyes to see what remains ·
// standing still so the world can gather itself.
import {
  Vector3, HemisphereLight, DirectionalLight, Mesh, PlaneGeometry, ShaderMaterial, AdditiveBlending, TorusGeometry,
  CircleGeometry, DoubleSide, Group,
} from 'three';
import { G, NOISE } from '../../render/glsl.js';
import { clamp, damp, smoothstep, lerp } from '../../core/noise.js';
import { createSky, createIris } from './Sky.js';
import { createOcean } from './Ocean.js';
import { createGrove } from './Trees.js';
import { createMonoliths, createIslandAndStair, rockMaterial } from './Rocks.js';
import { createColonnade } from './Colonnade.js';
import { createMotes, createJellies, createMist } from './Life.js';
import { createWitness, createEcho } from './Beings.js';
import { AwakeningScore } from './Score.js';
import * as S from './script.js';
import { NOTE } from '../../audio/AudioEngine.js';

import { gwait as wait, gtween } from '../../core/time.js';

export class Awakening {
  constructor(game) {
    this.game = game;
    this.name = 'awakening';
    this.state = 'init';
    this.colliders = [];
    this.interactables = [];
    this.t = 0;
    this.echoesTaken = 0;
    this.gather = 0;
    this.eyesT = 0;
    this.busy = false;     // a scripted sequence or dialogue is running
    this.flags = {};
    this.tl = 0;           // transition timeline
  }

  build() {
    const { engine, audio } = this.game;
    const scene = engine.scene;
    const q = engine.q;
    this.root = new Group();
    scene.add(this.root);

    G.uSunDir.value.set(0.22, 0.16, -1).normalize();
    G.uFogColor.value.set(0x24163a);
    G.uFogSun.value.set(0xe7a07c);
    G.uFogDensity.value = 0.00085;
    G.uIris.value = 0; G.uFlow.value = 0; G.uWorldGlow.value = 1;

    // ---- light ----
    const hemi = new HemisphereLight(0x6c52a8, 0x0b2a30, 1.1);
    const sun = new DirectionalLight(0xffb28a, 2.6);
    sun.position.copy(G.uSunDir.value).multiplyScalar(200);
    const fill = new DirectionalLight(0x3d6ab0, 0.5);
    fill.position.set(-0.5, 0.4, 1).multiplyScalar(200);
    this.root.add(hemi, sun, fill);

    // ---- sky & sea ----
    this.sky = createSky(); this.root.add(this.sky);
    this.iris = createIris(); this.root.add(this.iris);
    this.sea = createOcean(engine); this.root.add(this.sea);
    this.mist = createMist(); this.root.add(this.mist);

    // ---- places ----
    this.groveCenter = new Vector3(-120, 0, -150);
    this.grove = createGrove(this.groveCenter, q); this.root.add(this.grove);
    this.colliders.push(...this.grove.userData.colliders);

    this.colStart = new Vector3(100, 0, -70); this.colEnd = new Vector3(150, 0, -170);
    this.colonnade = createColonnade(this.colStart, this.colEnd); this.root.add(this.colonnade);
    this.colliders.push(...this.colonnade.userData.colliders);

    this.monoliths = createMonoliths(q); this.root.add(this.monoliths);

    this.islandCenter = new Vector3(28, 0, -340);
    this.islandTop = 36;
    this.isle = createIslandAndStair(this.islandCenter, this.islandTop, q); this.root.add(this.isle);

    this.buildThreshold();
    this.buildStairGlyph();

    this.motes = createMotes(q); this.root.add(this.motes);
    this.jellies = createJellies(16); this.root.add(this.jellies);

    // ---- beings ----
    this.witness = createWitness();
    this.witness.position.set(5, 0.12, -32);
    this.witness.rotation.y = Math.PI;
    this.root.add(this.witness);

    const cols = this.colonnade.userData.colliders;
    const e2 = new Vector3((cols[3].x + cols[4].x) / 2, 1.6, (cols[3].z + cols[4].z) / 2);
    const ePos = [
      new Vector3(this.groveCenter.x + 9, 1.4, this.groveCenter.z + 8),
      e2,
      new Vector3(this.islandCenter.x - 5, this.islandTop + 1.4, this.islandCenter.z + 7),
    ];
    const eCol = [0xffc9a0, 0xa8e6ff, 0xffe9c8];
    this.echoes = S.ECHOES.map((data, i) => {
      const e = createEcho(eCol[i]);
      e.position.copy(ePos[i]);
      this.root.add(e);
      return { obj: e, data, revealed: false, taken: false, i, tone: null, pos: ePos[i] };
    });

    // tiny details are not worth rendering twice: keep them out of the mirror
    engine.camera.layers.enable(1);
    this.sea.camera.layers.set(0);
    const detail = [this.motes, this.isle.userData.falls, this.monoliths.userData.falls];
    this.isle.traverse((o) => { if (o.isInstancedMesh && o.count > 1000) detail.push(o); });
    detail.forEach((o) => o.layers.set(1));

    // per-resolution hooks
    this.prTargets = [this.grove.userData, this.motes.userData, this.jellies.userData, this.monoliths.userData.falls.userData, this.isle.userData.falls.userData, this.witness.userData];
    this.onSize(engine.width * engine.pr, engine.height * engine.pr);

    // interactions
    this.interactables.push(
      { id: 'witness', get pos() { return this._w.position; }, _w: this.witness, r: 7, h: 3, label: 'Écouter', enabled: () => this.canTalk(), act: () => this.talk() },
      ...this.echoes.map((e) => ({ id: 'echo' + e.i, pos: e.pos, r: 3.6, h: 0, label: 'Toucher', enabled: () => e.revealed && !e.taken && !this.busy, act: () => this.takeEcho(e) })),
    );

    this.score = new AwakeningScore(audio);
    // final-pass look for this world
    const fx = engine.fx;
    fx.uExposure.value = 0.92; fx.uSat.value = 1.12; fx.uVignette.value = 0.6; fx.uChroma.value = 0.55;
    fx.uLift.value.setRGB(0.014, 0.004, 0.03); fx.uGain.value.setRGB(1.0, 0.97, 1.03);
    engine.bloom.strength = 0.6; engine.bloom.threshold = 1.05; engine.bloom.radius = 0.6;
    engine.raysStrength = 0.6;
  }

  buildThreshold() {
    const c = this.islandCenter, sd = G.uSunDir.value;
    const p = new Vector3(c.x + sd.x * 14, this.islandTop, c.z + sd.z * 14);
    const g = new Group();
    g.position.copy(p);
    g.lookAt(p.x - sd.x, p.y, p.z - sd.z);
    const ring = new Mesh(new TorusGeometry(6.5, 0.6, 24, 96), rockMaterial({ key: 'ring', veinColor: 0xffe0b0, mossColor: 0xffc890 }));
    ring.position.y = 7.2;
    g.add(ring);
    const memMat = new ShaderMaterial({
      uniforms: { ...G },
      vertexShader: `varying vec2 vUv; void main(){ vUv = uv * 2.0 - 1.0; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
      fragmentShader: /* glsl */ `uniform float uTime, uIris, uStill; varying vec2 vUv; ${NOISE}
        void main(){ float r = length(vUv); float a = atan(vUv.y, vUv.x);
          float sw = fbm(vec3(a * 1.5 + r * 4.0 - uTime * 0.2, r * 3.0, uTime * 0.05));
          float m = smoothstep(1.0, 0.85, r);
          vec3 c = mix(vec3(0.6, 0.3, 0.9), vec3(1.0, 0.85, 0.65), sw) * pow(sw, 2.0) * (0.3 + uIris * 4.0 + uStill * 0.5);
          gl_FragColor = vec4(c * m, 1.0); }`,
      transparent: true, blending: AdditiveBlending, depthWrite: false, side: DoubleSide,
    });
    const mem = new Mesh(new CircleGeometry(6.2, 64), memMat);
    mem.position.y = 7.2;
    g.add(mem);
    this.threshold = g;
    this.thresholdPos = p;
    this.root.add(g);
    this.colliders.push({ x: p.x + Math.cos(Math.atan2(sd.z, sd.x) + Math.PI / 2) * 6.5, z: p.z + Math.sin(Math.atan2(sd.z, sd.x) + Math.PI / 2) * 6.5, r: 0.9, yMin: this.islandTop - 1 });
    this.colliders.push({ x: p.x - Math.cos(Math.atan2(sd.z, sd.x) + Math.PI / 2) * 6.5, z: p.z - Math.sin(Math.atan2(sd.z, sd.x) + Math.PI / 2) * 6.5, r: 0.9, yMin: this.islandTop - 1 });
  }

  buildStairGlyph() {
    const s0 = this.isle.userData.stones[0];
    const m = new ShaderMaterial({
      uniforms: { ...G, uOn: { value: 0 } },
      vertexShader: `varying vec2 vUv; void main(){ vUv = uv * 2.0 - 1.0; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
      fragmentShader: /* glsl */ `uniform float uTime, uOn, uStill; varying vec2 vUv;
        void main(){ float r = length(vUv); float a = atan(vUv.y, vUv.x);
          float ring = exp(-abs(r - 0.8) * 60.0) + exp(-abs(r - 0.55) * 90.0) * 0.6;
          float ticks = step(0.92, fract(a * 12.0 / 6.283 + uTime * 0.01)) * smoothstep(0.75, 0.7, r) * smoothstep(0.6, 0.65, r);
          float fill = smoothstep(0.8, 0.0, r) * uStill * 0.25;
          vec3 c = vec3(0.6, 0.95, 1.0) * (ring + ticks * 0.8 + fill) * uOn * (1.0 + uStill * 3.0);
          gl_FragColor = vec4(c, 1.0); }`,
      transparent: true, blending: AdditiveBlending, depthWrite: false,
    });
    const glyph = new Mesh(new PlaneGeometry(16, 16), m);
    glyph.rotation.x = -Math.PI / 2;
    glyph.position.set(s0.x + (s0.x - this.islandCenter.x) * 0.25, 0.03, s0.z + (s0.z - this.islandCenter.z) * 0.25);
    this.glyph = glyph; this.root.add(glyph);
  }

  onSize(w, h) {
    this.sea?.userData.resize(w, h);
    this.witness?.userData.setRes(w, h);
    const pr = this.game.engine.pr;
    this.prTargets?.forEach((t) => t.setPR?.(pr * (h / pr / 900)));
  }

  // ------------------------------------------------------------------ physics
  groundHeight(x, z, y) {
    let h = 0;
    const step = 1.55;
    for (const s of this.isle.userData.stones) {
      if (s.mat < 0.5) continue;
      const dx = x - s.x, dz = z - s.z;
      if (dx * dx + dz * dz < s.r * s.r && s.top <= y + step) h = Math.max(h, s.top);
    }
    const c = this.islandCenter;
    const dx = x - c.x, dz = z - c.z;
    if (dx * dx + dz * dz < (this.isle.userData.R * 0.9) ** 2 && y >= this.islandTop - step) h = Math.max(h, this.islandTop);
    return h;
  }
  collide(x, z, y, rad) {
    for (const c of this.colliders) {
      if (c.yMin !== undefined && y < c.yMin) continue;
      if (y > 20 && c.yMin === undefined) continue;
      const dx = x - c.x, dz = z - c.z;
      const d = Math.hypot(dx, dz), m = c.r + rad;
      if (d < m && d > 1e-4) { x = c.x + (dx / d) * m; z = c.z + (dz / d) * m; }
    }
    // the world has no walls, but the dream thins out far away and turns you around
    const R = Math.hypot(x, z + 150);
    if (R > 620) { x = x / R * 620; z = (z + 150) / R * 620 - 150; }
    return { x, z };
  }

  // ------------------------------------------------------------------ flow
  async start({ skipIntro = false } = {}) {
    const { player, engine, audio, ui } = this.game;
    player.pos.set(0, 0, 0); player.yaw = 0.05; player.pitch = 0;
    if (skipIntro) {
      engine.fx.uLids.value = 1; engine.fx.uFade.value = 0;
      this.score.start();
      this.state = 'explore';
      return;
    }
    this.state = 'intro';
    this.busy = true;
    player.control = false; player.lookEnabled = false;
    engine.fx.uLids.value = 0; engine.fx.uFade.value = 1; engine.fx.uFadeColor.value.setRGB(0, 0, 0);
    // lying on the water, face to the sky
    let lie = { y: 0.28, pitch: 1.3, roll: 0.22, yaw: 0.4 };
    player.override = (cam) => {
      cam.position.set(player.pos.x, lie.y, player.pos.z);
      cam.rotation.set(lie.pitch, lie.yaw, lie.roll, 'YXZ');
    };
    await wait(1200);
    audio.heartbeat(audio.now + 0.2, 1);
    await ui.center(S.INTRO[0].text, { hold: S.INTRO[0].hold });
    audio.heartbeat(audio.now + 0.1, 0.6);
    await ui.center(S.INTRO[1].text, { hold: S.INTRO[1].hold });
    await wait(2400); // the silence after the last heartbeat
    await ui.center(S.INTRO[2].text, { hold: S.INTRO[2].hold, cls: 'soft' });
    // eyes open: blinks
    engine.fx.uFade.value = 0;
    this.score.start();
    audio.bell(NOTE(74), { gain: 0.06, decay: 9 });
    const lids = engine.fx.uLids;
    await this.tween((k) => (lids.value = k * 0.32), 1600);
    await this.tween((k) => (lids.value = 0.32 - k * 0.28), 380);
    await wait(500);
    await this.tween((k) => (lids.value = 0.04 + k * 0.6), 1800);
    await wait(900);
    await this.tween((k) => (lids.value = 0.64 - k * 0.3), 300);
    await this.tween((k) => (lids.value = 0.34 + k * 0.66), 2200);
    await wait(3500); // let them look at the sky
    // sit up, stand
    const from = { ...lie };
    await this.tween((k) => {
      const e = k * k * (3 - 2 * k);
      lie.y = lerp(from.y, 1.68, e); lie.pitch = lerp(from.pitch, 0.02, e); lie.roll = lerp(from.roll, 0, e); lie.yaw = lerp(from.yaw, 0.05, e);
    }, 6500);
    player.yaw = 0.05; player.pitch = 0.02;
    player.override = null;
    player.control = true; player.lookEnabled = true;
    this.busy = false;
    this.state = 'explore';
    ui.hint(S.HINTS.move, 9000);
    wait(26000).then(() => { if (!this.flags.met) ui.hint(S.HINTS.talk, 6000); });
  }

  tween(fn, ms) { return gtween(fn, ms); }

  canTalk() {
    if (this.busy) return false;
    if (!this.flags.met) return true;
    if (this.echoesTaken >= 2 && this.flags.moved && !this.flags.second) return true;
    return false;
  }

  async lines(list, speaker = S.W) {
    const { ui } = this.game;
    for (const l of list) {
      if (typeof l === 'object' && l.pause) { await ui.silence(l.pause); continue; }
      this.witness.userData.uSpeak.value = 1;
      await ui.say(speaker, l, { pitch: 84 });
      this.witness.userData.uSpeak.value = 0;
    }
  }

  async exchange(node, choicesKey = 'choices', silenceKey = 'silence') {
    const { ui } = this.game;
    if (!this.flags.choiceHint) { ui.hint(S.HINTS.choose, 7000); this.flags.choiceHint = true; }
    const r = await ui.choose(node[choicesKey].map((c) => ({ text: c.text })), { silenceAfter: 12000 });
    if (r.silence) {
      await this.lines(node[silenceKey]);
    } else {
      await ui.say('', node[choicesKey][r.index].text, { style: 'self', murmur: false, hold: 1900 });
      await ui.silence(700);
      await this.lines(node[choicesKey][r.index].reply);
    }
    return r;
  }

  beginConversation() {
    const { player } = this.game;
    this.busy = true;
    player.control = false;
    player.lookTarget = this.witness.position.clone().add(new Vector3(0, 3.3, 0));
    player.lookTargetWeight = 1.6;
    this.game.ui.prompt(null);
  }
  endConversation() {
    const { player } = this.game;
    player.control = true;
    player.lookTarget = null;
    this.busy = false;
  }

  async talk() {
    const { ui } = this.game;
    if (!this.flags.met) {
      this.flags.met = true;
      this.beginConversation();
      await this.lines(S.MEET.open);
      await this.exchange(S.MEET);
      await ui.silence(900);
      await this.lines(S.MEET.close);
      this.endConversation();
      ui.hint(S.HINTS.eyes, 12000);
      this.flags.eyesTaught = true;
    } else if (this.echoesTaken >= 2 && !this.flags.second) {
      this.flags.second = true;
      this.beginConversation();
      await this.lines(S.SECOND.open);
      await this.exchange(S.SECOND);
      await ui.silence(800);
      await this.lines(S.SECOND.close);
      this.endConversation();
      this.flags.stairs = true;
      ui.hint(S.HINTS.still, 9000);
    }
  }

  async takeEcho(e) {
    const { ui, audio, player } = this.game;
    if (e.taken) return;
    e.taken = true;
    this.busy = true;
    player.control = false;
    player.lookTarget = e.pos.clone(); player.lookTargetWeight = 2.5;
    ui.prompt(null);
    audio.revelation(e.i === 2 ? 69 : 74);
    e.tone?.stop(2);
    await this.tween((k) => (e.obj.userData.uTake.value = k), 2200);
    e.obj.visible = false;
    this.echoesTaken++;
    this.score.setProgress(this.echoesTaken);
    // the world remembers too: each echo changes it
    if (e.i === 0) this.flags.groveBloom = true;
    G.uIris.value = Math.max(G.uIris.value, this.echoesTaken * 0.12);
    player.lookTarget = null;
    await ui.fragment(e.data.lines, { hold: 5200 });
    player.control = true;
    this.busy = false;
    if (this.echoesTaken === 2) this.moveWitness();
    if (this.echoesTaken === 3) this.awaitThreshold();
  }

  async moveWitness() {
    const { ui } = this.game;
    const wd = this.witness.userData.uDissolve;
    await this.tween((k) => (wd.value = k), 2500);
    const s0 = this.isle.userData.stones[0];
    const c = this.islandCenter;
    this.witness.position.set(s0.x + (s0.x - c.x) * 0.32 + 3, 0.12, s0.z + (s0.z - c.z) * 0.32);
    await wait(1200);
    await this.tween((k) => (wd.value = 1 - k), 3000);
    this.flags.moved = true;
    ui.hint(S.HINTS.witnessMoved, 8000);
  }

  async awaitThreshold() {
    const { ui, audio } = this.game;
    // the Witness waits by the Threshold
    const wd = this.witness.userData.uDissolve;
    await this.tween((k) => (wd.value = k), 2000);
    const sd = G.uSunDir.value, c = this.islandCenter;
    this.witness.position.set(c.x + sd.x * 7, this.islandTop + 0.05, c.z + sd.z * 7);
    await this.tween((k) => (G.uIris.value = lerp(0.36, 0.6, k)), 6000);
    await this.tween((k) => (wd.value = 1 - k), 2500);
    audio.boom(0.25);
    this.flags.last = true;
    this.beginConversation();
    await this.lines(S.LAST.open);
    await this.exchange(S.LAST, 'choices', 'silence');
    await ui.silence(1500);
    await this.lines(S.LAST.confess);
    await this.exchange(S.LAST, 'choices2', 'silence2');
    await this.lines(S.LAST.end);
    this.endConversation();
    this.game.player.control = true;
    this.state = 'final-wait';
    this.flags.finalT = 0;
    this.game.player.stillTime = 0; // the stillness asked for must be chosen, not inherited from listening
    // stillness now has a single meaning
  }

  async transition() {
    const { player, engine, audio, ui } = this.game;
    this.state = 'transition';
    this.busy = true;
    player.control = false;
    this.score.crescendo(16);
    const start = { y: player.pos.y + player.eye, pitch: player.pitch, yaw: player.yaw };
    const tgtYaw = Math.atan2(-G.uSunDir.value.x, -G.uSunDir.value.z);
    const sd = G.uSunDir.value.clone();
    const fx = engine.fx, U = this.sea.userData.uniforms;
    const origin = player.pos.clone();
    let T = 0;
    player.override = (cam, dt) => {
      T += dt;
      const k = clamp(T / 18, 0, 1);
      const lift = smoothstep(2, 18, T);
      const yawD = Math.atan2(Math.sin(tgtYaw - start.yaw), Math.cos(tgtYaw - start.yaw));
      cam.position.set(origin.x, start.y + lift * lift * 60, origin.z).addScaledVector(sd, smoothstep(9, 19, T) ** 2 * 900);
      const e = smoothstep(0, 6, T);
      // gravity inverts: the sea becomes the sky
      cam.rotation.set(lerp(start.pitch, Math.asin(sd.y), e), start.yaw + yawD * e, smoothstep(6, 15, T) * Math.PI, 'YXZ');
      G.uIris.value = lerp(0.6, 1.0, smoothstep(0, 10, T));
      U.uSurge.value = smoothstep(1, 9, T);
      G.uFlow.value = smoothstep(3, 12, T);
      fx.uWarp.value = smoothstep(2, 12, T) * 1.2;
      fx.uExposure.value = 1 + smoothstep(10, 17, T) * 5;
      engine.raysStrength = 0.6 + smoothstep(2, 12, T) * 2.5;
      if (T > 14.5) { fx.uFadeColor.value.setRGB(1, 0.96, 0.92); fx.uFade.value = smoothstep(14.5, 17.5, T); }
    };
    await wait(17800);
    // absolute silence. black.
    audio.setSilence(0, 0.25);
    this.score.stop(0.5);
    fx.uFadeColor.value.setRGB(0, 0, 0); fx.uFade.value = 1;
    fx.uExposure.value = 1; fx.uWarp.value = 0;
    player.override = null;
    await wait(4200);
    this.game.nextWorld();
  }

  // ------------------------------------------------------------------ frame
  update(dt) {
    const { player, input, audio, ui, engine } = this.game;
    this.t += dt;
    const t = this.t;
    const cam = engine.camera;
    this.sea.userData.follow(cam.position.x, cam.position.z);
    G.uBreath.value = Math.sin(t * (Math.PI * 2 / 11));
    G.uStill.value = damp(G.uStill.value, player.stillness, 2, dt);
    G.uPlayer.value.copy(player.pos);

    this.sky.userData.update(cam);
    this.iris.userData.update(cam, t);
    this.mist.userData.update(cam);
    this.monoliths.userData.update(t);
    this.colonnade.userData.update(t);
    this.jellies.userData.update(t);
    this.witness.userData.face(cam.position, dt);
    this.witness.position.y = (this.witness.position.y > 10 ? this.islandTop + 0.05 : 0.12) + Math.sin(t * 0.6) * 0.06;
    this.grove.userData.sporeMat.uniforms.uBloom.value = damp(this.grove.userData.sporeMat.uniforms.uBloom.value, this.flags.groveBloom ? 1 : 0, 0.4, dt);

    // ---- eyes ----
    const eyesWanted = input.eyesHeld() && !ui.choosing && this.state !== 'intro' && this.state !== 'transition' ? 1 : 0;
    G.uEyes.value = damp(G.uEyes.value, eyesWanted, eyesWanted ? 3.5 : 5, dt);
    engine.fx.uEyes.value = G.uEyes.value;
    if (this.state !== 'intro' && this.state !== 'transition') engine.fx.uLids.value = damp(engine.fx.uLids.value, 1 - G.uEyes.value * 0.92, 10, dt);
    audio.setEyesClosed(G.uEyes.value);
    if (G.uEyes.value > 0.8) this.eyesT += dt; else this.eyesT = 0;
    if (this.eyesT > 1.1) this.revealEchoes();
    for (const e of this.echoes) {
      if (e.taken) continue;
      const eligible = e.i < 2 || this.flags.second;
      e.obj.visible = eligible;
      if (!eligible) continue;
      if (!e.tone && audio.ready) e.tone = audio.spatialTone(e.pos, NOTE([81, 76, 85][e.i]), { gain: 0.3 });
      e.tone?.set(G.uEyes.value * 1.0 + (e.revealed ? 0.06 : 0.0));
      e.obj.userData.uReveal.value = damp(e.obj.userData.uReveal.value, e.revealed ? 1 : 0, 0.8, dt);
      e.obj.userData.knot.rotation.y += dt * 0.4; e.obj.userData.knot.rotation.x = Math.sin(t * 0.3) * 0.4;
      e.obj.position.y = e.pos.y + Math.sin(t * 0.9 + e.i) * 0.12;
    }

    // ---- the stair that exists only for the still ----
    const dI = Math.hypot(player.pos.x - this.islandCenter.x, player.pos.z - this.islandCenter.z);
    const near = dI < 130;
    const cap = this.flags.stairs ? 1.25 : 0.12;
    if (near && player.stillness > 0.2 && this.state !== 'transition') this.gather = Math.min(cap, this.gather + dt * 0.16 * player.stillness);
    else if (player.moveAmount > 0.1 || !near) this.gather = Math.max(0, this.gather - dt / (this.flags.stairs ? 160 : 12));
    const N = this.isle.userData.stones.length;
    for (const s of this.isle.userData.stones) {
      const target = clamp((this.gather * (N + 6) - s.i) / 3, 0, 1);
      s.mat = damp(s.mat, target, 2.2, dt);
    }
    this.isle.userData.sync(t);
    this.glyph.material.uniforms.uOn.value = damp(this.glyph.material.uniforms.uOn.value, this.flags.stairs ? 1 : 0, 0.6, dt);

    // ---- footsteps write on the mirror ----
    if (!this._stepBound) {
      this._stepBound = true;
      player.onStep = (p, k) => {
        if (p.y < 0.2) { this.sea.userData.ripple(p.x, p.z, 0.6 + k * 0.6); audio.footstep(k); }
        else audio.tick(220 + Math.random() * 60, 0.025 * k);
      };
      player.onLand = (p, k) => { if (p.y < 0.2) { this.sea.userData.ripple(p.x, p.z, 2.5); audio.boom(0.12 * k); } };
    }
    // idle ripples: drops of light falling from the sky now and then
    if (Math.random() < dt * 0.6) {
      const a = Math.random() * 6.283, r = 6 + Math.random() * 50;
      this.sea.userData.ripple(player.pos.x + Math.cos(a) * r, player.pos.z + Math.sin(a) * r, 0.5);
    }

    // ---- interactions ----
    if (!this.busy && this.state !== 'intro' && this.state !== 'init' && this.game.mode === 'play') this.updateFocus();
    else ui.prompt(null);

    // ---- score ----
    const dw = cam.position.distanceTo(this.witness.position);
    this.score.update(dt, { still: player.stillness, eyes: G.uEyes.value, nearWitness: smoothstep(30, 5, dw) });

    // ---- ending ----
    if (this.state === 'final-wait') {
      this.flags.finalT += dt;
      if (player.stillness > 0.97) this.transition();
      else if (this.flags.finalT > 25 && !this.flags.nothingHint) { this.flags.nothingHint = true; ui.hint(S.HINTS.nothing, 6000); }
    }

    // safety: if the player is lost far away a long time, a hint
    if (this.state === 'explore' && this.flags.eyesTaught && !this.flags.anyReveal && this.t > 0) {
      this.flags.noRevealT = (this.flags.noRevealT || 0) + dt;
      if (this.flags.noRevealT > 70) { this.flags.noRevealT = -200; ui.hint(S.HINTS.eyes, 8000); }
    }
  }

  revealEchoes() {
    let any = false;
    for (const e of this.echoes) {
      if (e.taken || e.revealed) continue;
      if (e.i === 2 && !this.flags.second) continue;
      e.revealed = true; any = true;
    }
    if (any && !this.flags.anyReveal) {
      this.flags.anyReveal = true;
      setTimeout(() => this.game.ui.toast('Quelque chose est resté.'), 900);
    }
  }

  updateFocus() {
    const { player, ui, engine } = this.game;
    const cam = engine.camera;
    const fwd = G.uCamFwd.value;
    let best = null, bestScore = -1;
    const tmp = new Vector3();
    for (const it of this.interactables) {
      if (!it.enabled()) continue;
      tmp.copy(it.pos); tmp.y += it.h * 0.5;
      const d = tmp.distanceTo(cam.position);
      if (d > it.r + (it.id === 'witness' ? 0 : 1.5)) continue;
      const dir = tmp.sub(cam.position).normalize();
      const dot = dir.dot(fwd);
      if (dot < 0.8 && d > 2.2) continue;
      const sc = dot - d * 0.01;
      if (sc > bestScore) { bestScore = sc; best = it; }
    }
    this.focus = best;
    ui.prompt(best ? `<kbd>E</kbd> ${best.label}` : null);
    // walking right up to the Witness the first time starts the conversation
    if (!this.flags.met && !this.busy) {
      const d = Math.hypot(player.pos.x - this.witness.position.x, player.pos.z - this.witness.position.z);
      if (d < 4.2) this.talk();
    }
  }

  interact() {
    if (this.focus && !this.busy) this.focus.act();
  }

  dispose() {
    this.score.stop(0.2);
    this.echoes.forEach((e) => e.tone?.stop(0.2));
    this.game.engine.scene.remove(this.root);
    this.root.traverse((o) => { o.geometry?.dispose?.(); if (o.material) [].concat(o.material).forEach((m) => m.dispose()); });
    this.sea.getRenderTarget().dispose();
  }

  // debug helpers (used by automated tests)
  debug(cmd) {
    const { player } = this.game;
    if (cmd === 'meet') { this.flags.met = true; this.flags.eyesTaught = true; }
    if (cmd === 'echoes2') { this.flags.met = true; this.echoes.slice(0, 2).forEach((e) => { e.taken = true; e.obj.visible = false; }); this.echoesTaken = 2; this.score.setProgress(2); this.moveWitness(); }
    if (cmd === 'stairs') { this.flags.second = true; this.flags.stairs = true; this.gather = 1.25; }
    if (cmd === 'island') { player.pos.set(this.islandCenter.x, this.islandTop, this.islandCenter.z + 12); }
    if (cmd === 'final') { this.transition(); }
  }
}
