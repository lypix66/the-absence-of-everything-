// First-person controller. Walking on the mirror sea, stepping onto floating
// stones, dreamlike soft gravity. Tracks *stillness* – a core mechanic:
// the world gathers itself around a player who stops moving.
import { Vector3, Euler } from 'three';
import { damp, clamp, smoothstep } from './noise.js';

export class Player {
  constructor(camera) {
    this.camera = camera;
    this.pos = new Vector3(0, 0, 0);    // feet
    this.vel = new Vector3();
    this.yaw = 0; this.pitch = 0; this.roll = 0;
    this.eye = 1.68;
    this.control = true;      // movement allowed
    this.lookEnabled = true;
    this.grounded = true;
    this.stillTime = 0;
    this.stillness = 0;
    this.moveAmount = 0;      // 0..1 smoothed speed
    this.stride = 0;
    this.bob = 0;
    this.onStep = null;       // (pos, intensity) => void
    this.onLand = null;
    this.speedMul = 1;
    this.lookDrift = new Vector3(); // cinematic look target (optional)
    this.lookTarget = null;
    this.lookTargetWeight = 0;
    this.gravity = 9.0;
    this.override = null;     // function(camera, dt) for cinematics
    this.camOffsetY = 0;
    this._fwd = new Vector3(); this._right = new Vector3(); this._wish = new Vector3();
    this._e = new Euler(0, 0, 0, 'YXZ');
  }

  update(dt, input, world) {
    const [dx, dy] = input.consumeLook();
    let lookMag = 0;
    if (this.lookEnabled) {
      this.yaw -= dx * 0.0022;
      this.pitch = clamp(this.pitch - dy * 0.0022, -1.45, 1.45);
      lookMag = Math.hypot(dx, dy);
    }

    // soft cinematic look-at (used during dialogue)
    if (this.lookTarget && this.lookTargetWeight > 0) {
      const d = this._wish.copy(this.lookTarget).sub(this.camera.position);
      const ty = Math.atan2(-d.x, -d.z);
      const tp = Math.atan2(d.y, Math.hypot(d.x, d.z));
      let dyaw = ((ty - this.yaw + Math.PI) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2) - Math.PI;
      this.yaw += dyaw * (1 - Math.exp(-this.lookTargetWeight * dt));
      this.pitch += (tp - this.pitch) * (1 - Math.exp(-this.lookTargetWeight * dt));
    }

    const ax = this.control ? input.axis() : { f: 0, s: 0, run: false };
    if (this.fly) { this.updateFly(dt, ax, lookMag); return; }
    this._fwd.set(-Math.sin(this.yaw), 0, -Math.cos(this.yaw));
    this._right.set(Math.cos(this.yaw), 0, -Math.sin(this.yaw));
    const wish = this._wish.set(0, 0, 0).addScaledVector(this._fwd, ax.f).addScaledVector(this._right, ax.s);
    if (wish.lengthSq() > 1) wish.normalize();
    const speed = (ax.run ? 9.0 : 5.2) * this.speedMul;
    const accel = this.grounded ? 9 : 1.5;
    this.vel.x = damp(this.vel.x, wish.x * speed, accel, dt);
    this.vel.z = damp(this.vel.z, wish.z * speed, accel, dt);

    // vertical: soft dream gravity, terminal velocity
    const ground = world.groundHeight(this.pos.x, this.pos.z, this.pos.y);
    if (this.pos.y > ground + 0.02) {
      this.grounded = false;
      this.vel.y = Math.max(this.vel.y - this.gravity * dt, -14);
    }
    const nx = this.pos.x + this.vel.x * dt;
    const nz = this.pos.z + this.vel.z * dt;
    const p = world.collide(nx, nz, this.pos.y, 0.45);
    this.pos.x = p.x; this.pos.z = p.z;
    this.pos.y += this.vel.y * dt;
    const g2 = world.groundHeight(this.pos.x, this.pos.z, this.pos.y);
    if (this.pos.y <= g2) {
      const impact = -this.vel.y;
      if (!this.grounded && impact > 3) this.onLand?.(this.pos, Math.min(1, impact / 14));
      // smooth step-up instead of snapping
      if (g2 - this.pos.y > 0.05 && this.grounded) {
        this.camOffsetY -= (g2 - this.pos.y);
      }
      this.pos.y = g2; this.vel.y = 0; this.grounded = true;
    }
    this.camOffsetY = damp(this.camOffsetY, 0, 8, dt);

    const hs = Math.hypot(this.vel.x, this.vel.z);
    this.moveAmount = damp(this.moveAmount, clamp(hs / 5.2, 0, 1.5), 6, dt);
    if (this.grounded && hs > 0.4) {
      this.stride += hs * dt;
      this.bob += hs * dt * 1.9;
      if (this.stride > (ax.run ? 1.7 : 1.15)) { this.stride = 0; this.onStep?.(this.pos, clamp(hs / 6, 0.3, 1)); }
    }

    // stillness: no movement + almost no looking
    if (hs < 0.08 && lookMag < 6 && this.grounded) this.stillTime += dt;
    else this.stillTime = Math.max(0, this.stillTime - dt * 6 - lookMag * 0.002);
    this.stillness = smoothstep(1.2, 7.0, this.stillTime);

    this.applyCamera(dt);
  }

  // weightless drifting (cosmic spaces)
  updateFly(dt, ax, lookMag) {
    this.camera.getWorldDirection(this._fwd);
    this._right.set(Math.cos(this.yaw), 0, -Math.sin(this.yaw));
    const wish = this._wish.set(0, 0, 0).addScaledVector(this._fwd, ax.f).addScaledVector(this._right, ax.s);
    if (wish.lengthSq() > 1) wish.normalize();
    const sp = ax.run ? 9 : 4;
    this.vel.x = damp(this.vel.x, wish.x * sp, 1.2, dt);
    this.vel.y = damp(this.vel.y, wish.y * sp, 1.2, dt);
    this.vel.z = damp(this.vel.z, wish.z * sp, 1.2, dt);
    this.pos.addScaledVector(this.vel, dt);
    const hs = this.vel.length();
    this.moveAmount = damp(this.moveAmount, Math.min(1, hs / 4), 4, dt);
    if (hs < 0.1 && lookMag < 6) this.stillTime += dt; else this.stillTime = Math.max(0, this.stillTime - dt * 6);
    this.stillness = smoothstep(1.2, 7.0, this.stillTime);
    this.moveAmount = 0;
    this.applyCamera(dt);
  }

  applyCamera(dt) {
    const cam = this.camera;
    if (this.override) { this.override(cam, dt); return; }
    const bobAmt = Math.min(1, this.moveAmount) * 0.045;
    cam.position.set(
      this.pos.x + Math.cos(this.bob * 0.5) * bobAmt * 0.5,
      this.pos.y + this.eye + this.camOffsetY + Math.abs(Math.sin(this.bob)) * bobAmt - bobAmt * 0.5,
      this.pos.z,
    );
    // gentle idle sway: you float, slightly, in this place
    const t = performance.now() * 0.001;
    const sway = 0.004 + this.stillness * 0.004;
    this._e.set(this.pitch + Math.sin(t * 0.37) * sway, this.yaw + Math.sin(t * 0.23) * sway, this.roll + Math.sin(t * 0.31) * sway * 0.6, 'YXZ');
    cam.quaternion.setFromEuler(this._e);
  }

  forward(out = new Vector3()) { return this.camera.getWorldDirection(out); }
}
