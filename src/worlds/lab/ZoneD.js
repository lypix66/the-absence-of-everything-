// Zone D of the visual lab: Kai and three inhabitants with the phase 06 masks,
// clothes and loops. A small director drives them so every expression,
// animation and reaction can be seen without the chapter's story.
// Kai's file is NOT modified: the lab only calls his public API.
// The inhabitants speak no canonical line; their barks are lab-only.
import { Vector3 } from 'three';
import { G } from '../../render/glsl.js';
import { Kai } from '../../actors/Kai.js';
import { Character } from '../../production/characters/Character.js';
import { ZONE_D, ZONE_C } from './plan.js';

const KAI_EXPR = ['neutral', 'curious', 'happy', 'perplexed', 'surprised', 'thoughtful', 'worried', 'sad'];
const KAI_GEST = ['wave', 'point', 'shrug', 'hold'];

export class ZoneD {
  constructor(game, { root, collision }) {
    this.game = game; this.col = collision; this.t = 0;
    const g = ZONE_D.green, gh = (x, z) => collision.groundHeight(x, z, 6);
    const cos = ZONE_C.cosmic;
    const spec = [
      { id: 'lampkeeper', name: 'La gardienne des lampes', look: 'lampkeeper', x: g.x + 3.2, z: g.z - 5.4, loop: 'sway', near: 'happy', idle: 'serene', bark: 'Les lampes ne s\'éteignent pas ici. Elles attendent.', face: [g.x, g.z] },
      { id: 'gardener', name: 'Le jardinier', look: 'gardener', x: g.x + 6.4, z: g.z + 3.6, loop: 'tend', near: 'curious', idle: 'serene', bark: 'Celles-ci poussent vers la lumière qu\'on ne voit pas.', face: [g.x + 9, g.z + 5] },
      { id: 'astronomer', name: 'L\'astronome', look: 'astronomer', x: g.x + 8.2, z: g.z - 3.8, loop: 'gaze', near: 'surprised', idle: 'thoughtful', bark: 'Elle tourne. Je compte ses tours depuis toujours.', face: [cos.x, cos.z] },
    ];
    this.npcs = spec.map((s, i) => {
      const c = new Character({ id: s.id, look: s.look, pos: [s.x, gh(s.x, s.z), s.z], yaw: Math.atan2(s.face[0] - s.x, s.face[1] - s.z), seed: 60 + i });
      c.spec = s; c.restYaw = c.yaw; c.animator.play(s.loop); c.setExpression(s.idle); c.near = false;
      root.add(c.group);
      this.col.addCylinder({ x: s.x, z: s.z, r: 0.4, y0: -2, y1: 4, tag: 'npc' });
      return c;
    });
    // Kai: a loop around the green; at each stop a new expression and a gesture
    this.kai = new Kai(game); root.add(this.kai.root);
    this.stops = [[-1.5, -2.5], [3, 1.8], [-2.8, 3.4], [1.2, -5]].map(([dx, dz]) => new Vector3(g.x + dx, gh(g.x + dx, g.z + dz), g.z + dz));
    this.kai.place(this.stops[0].clone().setY(this.stops[0].y + 1.25)); this.kai.idleAt(this.stops[0]);
    this.stop = 0; this.kaiT = 2.5; this.exprI = 0; this.gestI = 0;
    // Kai's update expects world.ground.collide(px, pz, nx, nz, y, r) as in the chapter
    this.shim = { groundHeight: (x, z, y) => collision.groundHeight(x, z, y), ground: { collide: (px, pz, nx, nz, y, r) => collision.collide(nx, nz, y, r) } };
  }

  nearest(p, max = 2.8) {
    let best = null, bd = max;
    for (const n of this.npcs) { const d = n.distanceTo(p); if (d < bd) { bd = d; best = n; } }
    return best;
  }

  interact() {
    const p = this.game.player.pos, n = this.nearest(p);
    if (n) {
      n.setExpression(n.spec.near); n.animator.play('wave');
      this.game.ui.bark(n.spec.name, n.spec.bark, { ms: 4200 });
      return true;
    }
    if (this.kai.pos.distanceTo(p) < 3.5) {
      this.kai.setExpression('happy'); this.kai.gestureDo('wave', 2);
      return true;
    }
    return false;
  }

  update(dt) {
    const { player, engine } = this.game;
    this.t += dt;
    const head = new Vector3(player.pos.x, player.pos.y + 1.6, player.pos.z);
    for (const n of this.npcs) {
      const d = n.distanceTo(player.pos), near = d < 5;
      if (near !== n.near) {
        n.near = near;
        n.setExpression(near ? n.spec.near : n.spec.idle);
        // the gardener stands up from the flower bed; the others keep their loop and turn
        if (n.spec.loop === 'tend') { if (near) n.animator.stopLoop(); else n.animator.play('tend'); }
      }
      if (near) { n.faceTowards(head, 1); n.animator.lookAt(head, 1); }
      else { n.animator.lookAt(null, 0); n.yaw += Math.atan2(Math.sin(n.restYaw - n.yaw), Math.cos(n.restYaw - n.yaw)) * (1 - Math.exp(-dt * 1.5)); }
      n.update(dt, { player: player.pos });
    }
    // Kai: walk to the next stop, show the next expression, gesture, wait
    const k = this.kai, playerNear = k.pos.distanceTo(player.pos) < 4.5;
    if (k.arrived && !playerNear) {
      this.kaiT -= dt;
      if (this.kaiT < 0) {
        this.stop = (this.stop + 1) % this.stops.length;
        k.goTo(this.stops[this.stop]);
        this.kaiT = 4.5;
      } else if (this.kaiT < 3.6 && !this.shown) {
        this.shown = true;
        k.setExpression(KAI_EXPR[this.exprI++ % KAI_EXPR.length]);
        k.gestureDo(KAI_GEST[this.gestI++ % KAI_GEST.length], 1.8);
      }
    } else this.shown = false;
    if (playerNear && !this.wasNear) k.setExpression('curious');
    this.wasNear = playerNear;
    k.lookAt = playerNear ? null : (this.npcs[(this.stop) % 3].headPosition());
    k.update(dt, { player, camera: engine.camera, world: this.shim, eyes: G.uEyes.value, perceive: false });
  }

  dispose() {
    for (const n of this.npcs) n.dispose();
    this.kai.root.parent?.remove(this.kai.root);
    this.kai.root.traverse((o) => { o.geometry?.dispose?.(); [].concat(o.material || []).forEach((m) => m.dispose?.()); });
  }
}
