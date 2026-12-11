// Wires visual effects to studio events so no gameplay code calls VFX directly:
//   puzzle.solved -> sparks burst + screen ripple      puzzle.failed -> short double vision
//   dimension.progress -> reality distortion           player eyes -> tunnel + desaturation
//   interact.gazeProgress -> glow on the target        custom: vfx.burst / vfx.ripple events
import { ParticleSystem } from './Particles.js';

export class VFXDirector {
  constructor({ bus, scene, camera, perception = null, quality = 1, positions = () => null }) {
    this.bus = bus; this.scene = scene; this.camera = camera; this.pp = perception; this.quality = quality; this.positions = positions;
    this.systems = new Set(); this.offs = []; this.k = { distort: 0, double: 0 }; this.eyes = 0; this.log = [];
    const on = (e, f) => this.offs.push(bus.on(e, f));
    on('puzzle.solved', (p) => { this.burst('sparks', this.positions(p.id)); this.ripple(this.positions(p.id)); });
    on('puzzle.failed', () => { this.k.double = 1; this.log.push('double'); });
    on('dimension.progress', (p) => { this.k.distort = Math.sin(p.k * Math.PI); });
    on('dimension.enter', () => { this.k.distort = 0; });
    on('vfx.burst', (p) => this.burst(p.preset || 'sparks', p.pos));
    on('vfx.ripple', (p) => this.ripple(p.pos));
  }
  add(ps) { this.systems.add(ps); this.scene.add(ps.points); return ps; }
  emitter(preset, opts) { return this.add(new ParticleSystem(preset, { quality: this.quality, ...opts })); }
  burst(preset, pos) {
    const ps = this.add(new ParticleSystem(preset, { quality: this.quality, seed: this.log.length + 1 }));
    ps.burst(pos || this.camera.position.clone().add(this.camera.getWorldDirection(ps.points.position.clone()).multiplyScalar(4)));
    ps.oneShot = true; this.log.push(`burst:${preset}`); this.bus.emit('vfx.played', { kind: 'burst', preset });
    return ps;
  }
  ripple(pos) {
    if (!this.pp) return;
    let x = 0.5, y = 0.5;
    if (pos) { const v = pos.clone().project(this.camera); if (v.z < 1) { x = v.x * 0.5 + 0.5; y = v.y * 0.5 + 0.5; } }
    this.pp.ripple(x, y); this.log.push('ripple'); this.bus.emit('vfx.played', { kind: 'ripple' });
  }
  setEyes(v) { this.eyes = v; }
  update(dt) {
    for (const ps of this.systems) { ps.update(dt); if (ps.oneShot && !ps.active) { ps.dispose(); this.systems.delete(ps); } }
    this.k.double = Math.max(0, this.k.double - dt * 1.5);
    if (this.pp) {
      const u = this.pp.u;
      u.uDistort.value = this.k.distort; u.uDouble.value = this.k.double;
      u.uTunnel.value = this.eyes * 0.6; u.uDesat.value = this.eyes * 0.5;
      this.pp.update(dt, this.camera.aspect);
    }
  }
  dispose() { this.offs.forEach((f) => f()); for (const ps of this.systems) ps.dispose(); this.systems.clear(); }
}
