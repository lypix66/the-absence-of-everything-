// Drives a character's AnimationMixer:
//  - locomotion: idle / walk / run weights blended from the ground speed, with
//    walk and run time-scaled so feet match the actual speed;
//  - one-shot actions (wave, bow...) that take over then hand back;
//  - loops (talk, lookAround) that replace idle while active;
//  - procedural head look-at applied after the mixer (gaze alignment),
//    clamped and smoothed, split between Neck and Head.
import { AnimationMixer, LoopOnce, LoopRepeat, Vector3, Quaternion, Euler, Matrix4 } from 'three';
import { buildLibrary } from './AnimationLibrary.js';

const _v = new Vector3(), _h = new Vector3(), _q = new Quaternion(), _qi = new Quaternion(), _e = new Euler(), _m = new Matrix4();

export class Animator {
  constructor(character, { clips = null } = {}) {
    this.c = character;
    this.mixer = new AnimationMixer(character.group);
    this.clips = clips || buildLibrary(character.rig);
    this.actions = {};
    for (const [name, clip] of Object.entries(this.clips)) {
      const a = this.mixer.clipAction(clip);
      a.setLoop(clip.userData?.loop === false ? LoopOnce : LoopRepeat, Infinity);
      a.clampWhenFinished = true;
      a.enabled = true; a.setEffectiveWeight(0); a.play();
      this.actions[name] = a;
    }
    this.speed = 0; this.override = null; this.overrideW = 0; this.loopOverride = null;
    this.look = { target: null, yaw: 0, pitch: 0, weight: 0, maxYaw: 1.1, maxPitch: 0.5 };
    this.events = [];
    this.mixer.addEventListener('finished', (e) => {
      const name = Object.keys(this.actions).find((k) => this.actions[k] === e.action);
      if (name && name === this.override) { this.override = null; this.events.push({ type: 'finished', name }); this.onFinished?.(name); }
    });
  }
  // one-shot or looping overlay; returns a promise resolved when a one-shot ends
  play(name, { fade = 0.25 } = {}) {
    const a = this.actions[name];
    if (!a) throw new Error(`clip inconnu : ${name}`);
    if (this.clips[name].userData?.loop === false) {
      a.reset(); a.setEffectiveWeight(1); this.override = name; this.overrideW = 0; this.fade = fade;
      return new Promise((res) => { const prev = this.onFinished; this.onFinished = (n) => { this.onFinished = prev; prev?.(n); if (n === name) res(n); }; });
    }
    this.loopOverride = name; this.fade = fade; return Promise.resolve(name);
  }
  stopLoop() { this.loopOverride = null; }
  setSpeed(v) { this.speed = v; }
  lookAt(target, weight = 1) { this.look.target = target; this.look.goal = weight; }

  update(dt) {
    const sp = this.speed;
    const walkS = this.clips.walk?.userData.speed || 1.3, runS = this.clips.run?.userData.speed || 3.4;
    let wIdle = 0, wWalk = 0, wRun = 0;
    if (sp < 0.05) wIdle = 1;
    else if (sp < walkS) { wWalk = Math.min(1, sp / (walkS * 0.4)); wIdle = 1 - wWalk; }
    else { const k = Math.min(1, (sp - walkS) / (runS - walkS)); wWalk = 1 - k; wRun = k; }
    if (this.actions.walk) this.actions.walk.timeScale = Math.max(0.5, sp / walkS);
    if (this.actions.run) this.actions.run.timeScale = Math.max(0.6, sp / runS);
    // overlays
    const k = 1 - Math.exp(-dt / Math.max(0.01, this.fade || 0.25));
    this.overrideW += ((this.override ? 1 : 0) - this.overrideW) * k;
    this._loopW = (this._loopW || 0) + ((this.loopOverride && sp < 0.3 ? 1 : 0) - (this._loopW || 0)) * k;
    const base = 1 - this.overrideW;
    const loopW = this._loopW * base;
    for (const [name, a] of Object.entries(this.actions)) {
      let w = 0;
      if (name === 'idle') w = wIdle * base * (1 - this._loopW);
      else if (name === 'walk') w = wWalk * base;
      else if (name === 'run') w = wRun * base;
      else if (name === this.override) w = this.overrideW;
      else if (name === this.loopOverride) w = loopW;
      a.setEffectiveWeight(w);
    }
    // the mixer only writes a bone when its animated value changes: restore the
    // un-looked pose first so the look-at never accumulates over frames
    const B = this.c.rig.bones;
    if (this._base) { B.Neck.quaternion.copy(this._base[0]); B.Head.quaternion.copy(this._base[1]); }
    this.mixer.update(dt);
    (this._base ||= [new Quaternion(), new Quaternion()]);
    this._base[0].copy(B.Neck.quaternion); this._base[1].copy(B.Head.quaternion);
    this.applyLook(dt);
  }

  // procedural gaze on top of the animation
  applyLook(dt) {
    const L = this.look, head = this.c.rig.bones.Head, neck = this.c.rig.bones.Neck;
    L.weight += ((L.target ? (L.goal ?? 1) : 0) - L.weight) * (1 - Math.exp(-dt * 4));
    let yaw = 0, pitch = 0;
    if (L.target) {
      this.c.group.updateMatrixWorld(true);
      head.getWorldPosition(_h); _h.y += 0.1 * this.c.rig.scale;
      _v.copy(typeof L.target === 'function' ? L.target() : L.target).sub(_h);
      _qi.copy(this.c.group.getWorldQuaternion(_q)).invert();
      _v.applyQuaternion(_qi);
      yaw = Math.max(-L.maxYaw, Math.min(L.maxYaw, Math.atan2(_v.x, _v.z)));
      pitch = Math.max(-L.maxPitch, Math.min(L.maxPitch, -Math.atan2(_v.y, Math.hypot(_v.x, _v.z))));
    }
    const s = 1 - Math.exp(-dt * 6);
    L.yaw += (yaw - L.yaw) * s; L.pitch += (pitch - L.pitch) * s;
    if (L.weight < 0.001) return;
    _q.setFromEuler(_e.set(L.pitch * 0.4 * L.weight, L.yaw * 0.4 * L.weight, 0, 'YXZ')); neck.quaternion.premultiply(_q);
    _q.setFromEuler(_e.set(L.pitch * 0.6 * L.weight, L.yaw * 0.6 * L.weight, 0, 'YXZ')); head.quaternion.premultiply(_q);
  }
  // facing error (radians) between the head and its look target, for tests and gameplay
  lookError() {
    if (!this.look.target) return null;
    const head = this.c.rig.bones.Head; this.c.group.updateMatrixWorld(true);
    head.getWorldPosition(_h); _h.y += 0.1 * this.c.rig.scale;
    const fwd = new Vector3(0, 0, 1).applyQuaternion(head.getWorldQuaternion(_q));
    _v.copy(typeof this.look.target === 'function' ? this.look.target() : this.look.target).sub(_h).normalize();
    return Math.acos(Math.max(-1, Math.min(1, fwd.dot(_v))));
  }
  dispose() { this.mixer.stopAllAction(); this.mixer.uncacheRoot(this.c.group); }
}
