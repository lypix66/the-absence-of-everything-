// THE ABSENCE OF EVERYTHING — entry point.
import { Clock, Vector3 } from 'three';
import { Engine } from './render/Engine.js';
import { G } from './render/glsl.js';
import { AudioEngine } from './audio/AudioEngine.js';
import { Input, IS_TOUCH } from './core/Input.js';
import { HINTS, HINTS_TOUCH } from './worlds/awakening/script.js';
if (IS_TOUCH) Object.assign(HINTS, HINTS_TOUCH);
import { Player } from './core/Player.js';
import { UI } from './ui/UI.js';
import { Awakening } from './worlds/awakening/Awakening.js';
import { Threshold } from './worlds/threshold/Threshold.js';
import { Creation } from './worlds/creation/Creation.js';
import { District } from './worlds/district/District.js';
import { tickTime } from './core/time.js';
import { SaveSystem } from './systems/SaveSystem.js';

const $ = (id) => document.getElementById(id);
const store = {
  get(k, d) { try { const v = localStorage.getItem('aoe.' + k); return v === null ? d : JSON.parse(v); } catch (e) { return d; } },
  set(k, v) { try { localStorage.setItem('aoe.' + k, JSON.stringify(v)); } catch (e) { /* private mode */ } },
};

class Game {
  constructor() {
    const params = new URLSearchParams(location.search);
    this.debugFlags = params.get('debug') || '';
    const quality = params.get('q') || store.get('quality', IS_TOUCH ? 'low' : 'medium');
    this.engine = new Engine($('stage'), quality);
    this.audio = new AudioEngine();
    this.audio.volume = store.get('volume', 0.85);
    this.input = new Input(this.engine.canvas);
    this.input.sensitivity = store.get('sens', 1);
    this.ui = new UI(this.audio);
    this.player = new Player(this.engine.camera);
    this.clock = new Clock();
    this.mode = 'title';
    this.paused = false;
    // ?world=quartier : the district built by the studio (phase 04), outside the chapter flow
    const worlds = { awakening: [Awakening, Creation], quartier: [District] };
    this.worldList = worlds[params.get('world')] || [Threshold, Creation];
    this.worldIndex = 0;
    this.titleT = 0;

    this.engine.onSizeChange = (w, h) => this.world?.onSize?.(w, h);
    this.engine.onAutoDowngrade = (k) => { this.ui.toast(`Qualité ajustée automatiquement : ${this.engine.q.label}`); $('opt-quality').value = k; };
    this.bindUI();
    this.bindInput();
  }

  async load() {
    $('loading').textContent = 'Le monde se forme…';
    await new Promise((r) => setTimeout(r, 30));
    this.world = new this.worldList[this.worldIndex](this);
    this.world.build();
    // compile shaders before showing anything
    this.titleCamera(0);
    try { this.engine.renderer.compile(this.engine.scene, this.engine.camera); } catch (e) { /* optional */ }
    $('loading').classList.add('gone');
    $('title').classList.add('ready');
    this.loop();
    if (this.debugFlags.includes('autostart')) this.begin();
  }

  bindUI() {
    // settings exist twice (title + pause); both stay in sync
    const pair = (a, b, init, apply) => {
      for (const id of [a, b]) {
        const el = $(id); if (!el) continue;
        el.value = init;
        el.addEventListener(el.tagName === 'SELECT' ? 'change' : 'input', (e) => { apply(e.target.value); for (const o of [a, b]) if ($(o) && o !== id) $(o).value = e.target.value; });
      }
    };
    pair('opt-quality', 'opt-quality2', this.engine.qualityKey, (v) => { this.engine.setQuality(v); store.set('quality', v); this.world?.onSize?.(this.engine.width * this.engine.pr, this.engine.height * this.engine.pr); });
    pair('opt-volume', 'opt-volume2', this.audio.volume, (v) => { this.audio.setVolume(Number(v)); store.set('volume', Number(v)); });
    pair('opt-sens', 'opt-sens2', this.input.sensitivity, (v) => { this.input.sensitivity = Number(v); store.set('sens', Number(v)); });
    const sv = new SaveSystem();
    if (sv.exists() && !sv.state.flags.completed) $('btn-continue')?.classList.add('on');
    $('btn-continue')?.addEventListener('click', () => { this.continueGame = true; this.begin(); });
    $('btn-start').addEventListener('click', () => { this.continueGame = false; this.begin(); });
    $('btn-title')?.addEventListener('click', () => location.reload());
    // Mobile: silence everything while the app/tab is in the background.
    document.addEventListener('visibilitychange', () => {
      const ctx = this.audio.ctx; if (!ctx) return;
      if (document.hidden) { if (this.mode === 'play') this.pause(); ctx.suspend().catch(() => {}); }
      else if (this.mode !== 'title') ctx.resume().catch(() => {});
    });
    $('btn-resume').addEventListener('click', () => this.resume());
    $('btn-restart').addEventListener('click', () => { new SaveSystem().reset(); location.reload(); });
    $('btn-again')?.addEventListener('click', () => location.reload());
  }

  bindInput() {
    const inp = this.input;
    inp.on('interact', () => {
      if (this.paused) return;
      if (this.ui.choosing) return this.ui.confirm();
      if ($('subtitle').classList.contains('show')) return this.ui.skip();
      this.world?.interact?.();
    });
    inp.on('choose', (i) => { if (this.ui.choosing) this.ui.resolveChoice(i); });
    inp.on('choiceNav', (d) => this.ui.nav(d));
    inp.on('pause', () => { if (this.mode === 'play') this.pause(); });
  }

  async begin() {
    if (this.mode !== 'title') return;
    this.mode = 'play';
    await this.audio.resume();
    this.input.enabled = true;
    this.input.lock();
    $('title').classList.add('gone');
    $('hud').classList.add('on');
    const skip = this.debugFlags.includes('skipintro');
    this.world.start({ skipIntro: skip });
  }

  pause() {
    if (this.paused) return;
    this.paused = true;
    this.input.enabled = false;
    this.audio.suspend();
    $('pause').classList.add('show');
  }
  async resume() {
    this.paused = false;
    $('pause').classList.remove('show');
    this.input.enabled = true;
    await this.audio.resume();
    this.input.lock();
    this.clock.getDelta();
  }

  async nextWorld() {
    this.world.dispose();
    this.worldIndex++;
    this.player.override = null;
    this.player.lookTarget = null;
    this.world = new this.worldList[this.worldIndex](this);
    this.world.build();
    try { this.engine.renderer.compile(this.engine.scene, this.engine.camera); } catch (e) { /* optional */ }
    this.world.start();
  }

  endOfSlice() {
    this.input.enabled = false;
    this.input.unlock();
    $('end').classList.add('show');
    this.audio.setSilence(0.4, 6);
  }

  titleCamera(dt) {
    // a slow drift over the mirror, towards the Iris
    this.titleT += dt;
    const t = this.titleT;
    const cam = this.engine.camera;
    if (this.world?.titleCamera) { this.world.titleCamera(t, cam); this.player.pos.set(cam.position.x, 0, cam.position.z); return; }
    cam.position.set(-34 + Math.sin(t * 0.03) * 10, 5.5 + Math.sin(t * 0.05) * 1.5, 46 - t * 0.4);
    cam.rotation.set(0.07 + Math.sin(t * 0.04) * 0.02, -0.12 + Math.sin(t * 0.02) * 0.08, 0, 'YXZ');
    this.player.pos.set(cam.position.x, 0, cam.position.z);
  }

  loop() {
    const tick = () => {
      requestAnimationFrame(tick);
      let dt = Math.min(this.clock.getDelta(), 1 / 20);
      if (this.debugFlags.includes('fast')) dt = 0.25; // automated tests: game time decoupled from the slow software renderer
      if (this.paused) dt = 0;
      G.uTime.value += dt;
      tickTime();
      if (this.mode === 'title') {
        this.titleCamera(dt);
        this.world.update(dt);
      } else if (!this.paused) {
        this.player.update(dt, this.input, this.world);
        this.world.update(dt);
        this.audio.updateListener(this.engine.camera);
      }
      this.engine.render(dt);
    };
    tick();
  }
}

window.addEventListener('DOMContentLoaded', async () => {
  const game = new Game();
  window.__game = game; // used by automated tests
  window.__G = G;
  try { await game.load(); } catch (e) { $('loading').textContent = 'Erreur : ' + e.message; console.error(e); }
});
