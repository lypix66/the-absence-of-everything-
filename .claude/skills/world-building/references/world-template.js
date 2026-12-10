// Squelette de monde conforme au contrat (AI_KNOWLEDGE/ARCHITECTURE.md).
// Copier dans src/worlds/<nom>/<Nom>.js, renommer la classe, ajouter à worldList (src/main.js).
import { Group, Mesh, CircleGeometry, MeshStandardMaterial, HemisphereLight } from 'three';
import { G, patchStandard } from '../../render/glsl.js';
import { gwait } from '../../core/time.js';

export class NewWorld {
  constructor(game) { this.game = game; this.name = 'newworld'; this.t = 0; this.root = new Group(); }

  build() {
    const { scene } = this.game.engine;
    G.uFogDensity.value = 0.002; // atmosphère d'abord
    const ground = new Mesh(new CircleGeometry(60, 64).rotateX(-Math.PI / 2),
      patchStandard(new MeshStandardMaterial({ color: 0x241638, roughness: 0.9 }), { key: 'nw-ground' }));
    this.root.add(ground, new HemisphereLight(0xb8a6ff, 0x2a1438, 0.8));
    scene.add(this.root);
  }

  async start({ skipIntro = false } = {}) {
    const p = this.game.player; p.pos.set(0, 0, 10); p.yaw = 0;
    if (!skipIntro) await gwait(1000);
  }

  update(dt) { this.t += dt; }
  groundHeight() { return 0; }
  collide(nx, nz) { const r = Math.hypot(nx, nz); return r > 58 ? { x: nx * 58 / r, z: nz * 58 / r } : { x: nx, z: nz }; }
  interact() {}
  dispose() {
    this.root.traverse((o) => { o.geometry?.dispose(); [].concat(o.material || []).forEach((m) => m.dispose()); });
    this.root.removeFromParent();
  }
}
