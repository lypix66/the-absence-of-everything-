// MONDE II — LA CRÉATION (prologue, end of the vertical slice)
// Nothing. Then a point. Then the first event: a primordial bloom of matter
// that spirals into a young galaxy around the player. Free floating.
import { BufferGeometry, Float32BufferAttribute, Points, ShaderMaterial, AdditiveBlending, Group, Vector3, Mesh, SphereGeometry, BackSide, PlaneGeometry } from 'three';
import { G, NOISE } from '../../render/glsl.js';
import { mulberry32, damp, smoothstep, clamp } from '../../core/noise.js';
import { NOTE } from '../../audio/AudioEngine.js';

import { gwait as wait, gtween } from '../../core/time.js';

export class Creation {
  constructor(game) { this.game = game; this.name = 'creation'; this.t = 0; this.bang = -1; this.layers = {}; }

  build() {
    const { engine } = this.game;
    this.root = new Group();
    engine.scene.add(this.root);
    G.uFogDensity.value = 0.0;
    G.uIris.value = 0; G.uFlow.value = 0;
    const q = engine.q;
    const n = Math.floor(160000 * q.particles);
    const rng = mulberry32(1234);
    const pos = new Float32Array(n * 3), seed = new Float32Array(n * 4);
    for (let i = 0; i < n; i++) {
      // final positions: a log-spiral galaxy with 3 arms + halo
      const arm = Math.floor(rng() * 3);
      const r = Math.pow(rng(), 0.6) * 700 + 8;
      const a = arm * 2.094 + Math.log(r) * 2.4 + (rng() - 0.5) * (0.42 + 0.35 * Math.exp(-r / 90)) + (rng() < 0.25 ? (rng() - 0.5) * 1.2 : 0);
      const thick = (rng() - 0.5) * (12 + 90 * Math.exp(-r / 100));
      const halo = rng() < 0.06;
      pos[i * 3] = Math.cos(a) * r * (halo ? rng() * 1.4 : 1);
      pos[i * 3 + 1] = halo ? (rng() - 0.5) * 500 : thick;
      pos[i * 3 + 2] = Math.sin(a) * r * (halo ? rng() * 1.4 : 1);
      seed[i * 4] = rng(); seed[i * 4 + 1] = rng(); seed[i * 4 + 2] = r / 700; seed[i * 4 + 3] = halo ? 1 : 0;
    }
    const g = new BufferGeometry();
    g.setAttribute('position', new Float32BufferAttribute(pos, 3));
    g.setAttribute('aSeed', new Float32BufferAttribute(seed, 4));
    this.uBang = { value: 0 };
    this.uPR = { value: 1 };
    const mat = new ShaderMaterial({
      uniforms: { ...G, uBang: this.uBang, uPR: this.uPR },
      vertexShader: /* glsl */ `
        attribute vec4 aSeed; uniform float uBang, uTime, uPR; varying vec3 vC; varying float vA; varying float vSz;
        ${NOISE}
        void main(){
          float k = uBang;                          // seconds since the first event
          float e = 1.0 - exp(-k * 0.11);           // expansion
          vec3 target = position;
          // early universe: a hot isotropic sphere; later: the disc forms and rotates
          vec3 dir = normalize(hash33(vec3(aSeed.x*91.0, aSeed.y*37.0, aSeed.z*13.0)) - 0.5 + 1e-3);
          vec3 sphere = dir * (aSeed.z * 700.0 + 30.0);
          float form = smoothstep(4.0, 40.0, k);
          vec3 p = mix(sphere, target, form) * e;
          float rot = k * 0.02 * (1.4 - aSeed.z);
          p.xz = mat2(cos(rot), -sin(rot), sin(rot), cos(rot)) * p.xz;
          p += (vec3(vnoise(p*0.01 + k*0.05), vnoise(p*0.01 + 3.0), vnoise(p*0.01 - k*0.04)) - 0.5) * 40.0 * form;
          p.y -= 60.0; p.z -= 220.0;
          vec4 mv = modelViewMatrix * vec4(p, 1.0);
          float ps = uPR * (0.6 + aSeed.y * 1.6) * (260.0 / -mv.z) * (1.0 + exp(-k*0.8) * 2.0);
          vSz = min(1.0, (ps / 1.6) * (ps / 1.6));           // energy kept when sub-pixel
          gl_PointSize = clamp(ps, 1.6, 10.0 * uPR);
          gl_Position = projectionMatrix * mv;
          // colour cools with time: white -> blue/violet -> stellar golds and rose
          float temp = exp(-k * 0.09);
          vec3 young = mix(vec3(0.45, 0.6, 1.0), vec3(1.0, 0.5, 0.8), aSeed.x);
          vec3 old = mix(vec3(1.0, 0.78, 0.5), vec3(0.6, 0.8, 1.0), smoothstep(0.2, 0.8, aSeed.z));
          vC = mix(mix(old, young, 0.4 + 0.4*sin(aSeed.x*30.0)), vec3(1.0), temp);
          float core = exp(-aSeed.z * 5.0) * 1.5;
          vA = smoothstep(0.0, 0.3, k) * (0.45 + temp * 1.2 + core) * (aSeed.w > 0.5 ? 0.3 : 1.0) * (0.6 + 0.4*sin(uTime*(1.0+aSeed.y*3.0) + aSeed.x*90.0));
        }`,
      fragmentShader: /* glsl */ `varying vec3 vC; varying float vA; varying float vSz;
        void main(){ float r = length(gl_PointCoord - 0.5); float a = smoothstep(0.5, 0.0, r); gl_FragColor = vec4(vC * a * a * vA * vSz * 2.8, 1.0); }`,
      transparent: true, depthWrite: false, blending: AdditiveBlending,
    });
    this.galaxy = new Points(g, mat);
    this.galaxy.frustumCulled = false;
    this.galaxy.visible = false;
    this.root.add(this.galaxy);

    // the point: a soft billboard (never a square, at any resolution)
    const pm = new ShaderMaterial({
      uniforms: { ...G, uBang: this.uBang },
      vertexShader: `varying vec2 vUv; void main(){ vUv = uv * 2.0 - 1.0; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
      fragmentShader: `uniform float uTime; varying vec2 vUv; void main(){ float r = length(vUv);
        float core = smoothstep(0.06, 0.0, r) * 12.0; float halo = exp(-r * 7.0) * 1.2 + exp(-r * 22.0) * 2.0;
        float flick = 0.85 + 0.15 * sin(uTime * 1.7) + 0.05 * sin(uTime * 13.0);
        vec3 c = vec3(1.0, 0.95, 0.9) * (core + halo) * flick * smoothstep(1.0, 0.7, r);
        gl_FragColor = vec4(c, 1.0); }`,
      transparent: true, blending: AdditiveBlending, depthWrite: false,
    });
    this.point = new Mesh(new PlaneGeometry(6, 6), pm);
    this.point.position.set(0, 1.7, -40);
    this.root.add(this.point);

    // cosmic background that slowly appears after the bang
    const bg = new ShaderMaterial({
      uniforms: { ...G, uBang: this.uBang },
      vertexShader: `varying vec3 vD; void main(){ vD = normalize(position); vec4 p = projectionMatrix * modelViewMatrix * vec4(position,1.0); gl_Position = p.xyww; }`,
      fragmentShader: /* glsl */ `uniform float uBang, uTime; varying vec3 vD; ${NOISE}
        void main(){ vec3 d = normalize(vD); float n = fbm(d * 3.0 + uTime * 0.003); float m = fbm(d * 7.0 - n);
          vec3 c = mix(vec3(0.005, 0.0, 0.015), vec3(0.09, 0.02, 0.12), pow(n, 3.0)) + vec3(0.03, 0.07, 0.12) * pow(m, 5.0);
          gl_FragColor = vec4(c * smoothstep(2.0, 30.0, uBang), 1.0); }`,
      side: BackSide, depthWrite: false,
    });
    this.bg = new Mesh(new SphereGeometry(4000, 48, 24), bg);
    this.bg.frustumCulled = false;
    this.root.add(this.bg);

    const fx = engine.fx;
    fx.uSat.value = 1.15; fx.uVignette.value = 0.7; fx.uChroma.value = 1.2;
    fx.uLift.value.setRGB(0.0, 0.0, 0.01);
    engine.bloom.strength = 0.55; engine.bloom.threshold = 0.9; engine.bloom.radius = 0.3;
    engine.raysStrength = 0;
    this.onSize(engine.width * engine.pr, engine.height * engine.pr);
  }

  onSize(w, h) { this.uPR.value = h / 900; }
  groundHeight() { return -1e9; }
  collide(x, z) { return { x, z }; }

  async start() {
    const { player, engine, audio, ui } = this.game;
    player.pos.set(0, 0, 0); player.yaw = 0; player.pitch = 0; player.vel.set(0, 0, 0);
    player.gravity = 0; player.grounded = true;
    player.control = false;
    engine.fx.uFadeColor.value.setRGB(0, 0, 0);
    engine.fx.uFade.value = 1; engine.fx.uLids.value = 1;
    audio.setSilence(1, 2);
    await ui.chapter('II', 'La Création', 'Comment quelque chose peut-il naître de rien ?', { hold: 5600 });
    // nothing, then a point
    await this.tween((k) => (engine.fx.uFade.value = 1 - k), 4000);
    engine.fx.uFade.value = 0;
    this.tone = audio.pad([NOTE(50)], { gain: 0.05, cutoff: 900, type: 'sine', detune: 1 });
    this.tone.set(1, 6);
    player.control = true;
    player.fly = true;
    ui.hint('Approche-toi.', 6000);
    this.state = 'point';
    this.pointT = 0;
  }

  tween(fn, ms) { return gtween(fn, ms); }

  async firstEvent() {
    const { audio, engine, ui } = this.game;
    this.state = 'bang';
    this.bang = 0;
    this.galaxy.visible = true;
    this.point.visible = false;
    audio.boom(0.7);
    this.tone.retune([NOTE(38)], 3);
    this.tone.set(2.0, 2);
    const chord = audio.pad([NOTE(38), NOTE(45), NOTE(50), NOTE(57), NOTE(62), NOTE(66)], { gain: 0.09, cutoff: 300 });
    chord.set(1, 5); chord.cutoff(2200, 20);
    const ch = audio.choir([NOTE(62), NOTE(66), NOTE(69), NOTE(74)], { gain: 0.07, vowel: 'a' });
    ch.set(1, 12);
    this.layers = { chord, ch };
    engine.fx.uFadeColor.value.setRGB(1, 1, 1);
    await this.tween((k) => (engine.fx.uFade.value = 1 - k), 2500);
    engine.fx.uFadeColor.value.setRGB(0, 0, 0);
    // bells like the first stars igniting
    let starsOn = true;
    const starLoop = async () => { while (starsOn) { await wait(1400); if (!starsOn) break;
            const sc = [62, 66, 69, 71, 73, 74, 78, 81, 85];
      audio.bell(NOTE(sc[Math.floor(Math.random() * sc.length)] + (Math.random() < 0.3 ? 12 : 0)), { gain: 0.04, decay: 7, pan: Math.random() * 2 - 1 });
    } };
    starLoop();
    await wait(30000);
    await ui.center('Il a suffi d\'une asymétrie infime. Un peu plus de quelque chose que de rien.', { hold: 6500, cls: 'soft' });
    await wait(9000);
    await ui.center('Personne n\'était là pour le voir. Tu n\'es pas là non plus.', { hold: 6000, cls: 'soft' });
    await wait(6000);
    starsOn = false;
    this.game.endOfSlice();
  }

  update(dt) {
    const { player, engine } = this.game;
    this.t += dt;
    G.uBreath.value = Math.sin(this.t * 0.4);
    G.uStill.value = damp(G.uStill.value, player.stillness, 2, dt);
    if (this.bang >= 0) {
      this.bang += dt;
      // you are lifted slowly above the forming disc, so you can see it whole
      const lift = smoothstep(6, 20, this.bang) * (1 - smoothstep(45, 60, this.bang));
      player.pos.y += dt * 9 * lift;
      player.pos.z += dt * 7 * lift;
      if (lift > 0 && player.moveAmount < 0.05) player.pitch += (-0.55 - player.pitch) * (1 - Math.exp(-0.15 * dt));
    }
    this.uBang.value = Math.max(0, this.bang);
    this.bg.position.copy(engine.camera.position);
    this.point.lookAt(engine.camera.position);
    if (this.state === 'point') {
      const d = engine.camera.position.distanceTo(this.point.position);
      this.tone?.cutoff(400 + 2400 / (1 + d * 0.05), 0.5);
      this.pointT += dt;
      if (d < 8 || this.pointT > 45) this.firstEvent();
    }
  }
  interact() {}
  dispose() {
    Object.values(this.layers).forEach((l) => l.stop(2)); this.tone?.stop(2);
    this.game.engine.scene.remove(this.root);
    this.root.traverse((o) => { o.geometry?.dispose?.(); o.material?.dispose?.(); });
  }
}
