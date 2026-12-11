// A complete studio character: model + skeleton + animator + face + navigation
// agent + behaviour tree, exposed with the same small actor interface the
// game's DialogueSystem already uses (setSpeaking, headPosition, setExpression),
// so a studio character can be registered as a speaker without adapters.
import { Vector3 } from 'three';
import { createCharacter } from './CharacterFactory.js';
import { Animator } from './Animator.js';
import { FaceController } from './FaceController.js';
import { NavAgent } from './Navigation.js';
import { Rng } from '../../procgen/core/rng.js';

const _v = new Vector3();

export class Character {
  constructor({ id, look = 'inhabitant', height = 1.75, grid = null, pos = [0, 0, 0], yaw = 0, seed = 1, bus = null, personality = null }) {
    this.id = id; this.bus = bus; this.rng = new Rng(seed); this.time = 0; this.personality = personality;
    this.model = createCharacter({ look, height, name: id });
    this.group = this.model.group;
    this.animator = new Animator(this.model);
    this.face = new FaceController(this.model.face, { seed });
    this.pos = new Vector3(...pos);
    this.agent = grid ? new NavAgent(grid, this.pos, { speed: 1.3 }) : null;
    if (this.agent) { this.agent.yaw = yaw; this.pos.y = grid.col.groundHeight(this.pos.x, this.pos.z, this.pos.y + 1); }
    this.yaw = yaw; this.behavior = null; this.player = null; this.playerVel = null; this.playerEye = 1.68;
    this.speaking = false; this.facing = null;
    this.sync();
  }
  // ---- actor interface used by the game's DialogueSystem
  headPosition(out = new Vector3()) { this.model.rig.bones.Head.getWorldPosition(out); out.y += 0.1 * this.model.rig.scale; return out; }
  setSpeaking(on, text = null) {
    this.speaking = on;
    if (on) { this.animator.play('talk'); if (text) this.face.speak(text); }
    else { this.animator.stopLoop(); this.face.stopSpeaking(); }
    this.bus?.emit(on ? 'npc.speak' : 'npc.silent', { id: this.id, text });
  }
  setExpression(name, k = 1) { this.face.set(name, k); this.bus?.emit('npc.expression', { id: this.id, name }); }
  // ---- helpers for behaviours
  distanceTo(p) { return Math.hypot(p.x - this.pos.x, p.z - this.pos.z); }
  playerHead() { return _v.set(this.player.x, this.player.y + this.playerEye, this.player.z); }
  playerSpeed() { return this.playerVel ? Math.hypot(this.playerVel.x, this.playerVel.z) : 0; }
  faceTowards(p, k = 1) { this.facing = { p, k }; }
  setBehavior(tree) { this.behavior = tree; }

  update(dt, { player = null, playerVel = null } = {}) {
    this.time += dt; this.player = player; this.playerVel = playerVel;
    if (this.behavior) this.behavior.tick(this, dt);
    if (this.agent) {
      this.agent.update(dt);
      if (this.agent.currentSpeed > 0.05) this.yaw = this.agent.yaw;
    }
    if (this.facing && (!this.agent || this.agent.currentSpeed < 0.1)) {
      const ty = Math.atan2(this.facing.p.x - this.pos.x, this.facing.p.z - this.pos.z);
      let d = ty - this.yaw; d = Math.atan2(Math.sin(d), Math.cos(d));
      // the head covers small angles; the body turns for the rest
      if (Math.abs(d) > 0.6 * this.facing.k) this.yaw += d * (1 - Math.exp(-dt * 3));
      if (this.agent) this.agent.yaw = this.yaw;
    }
    this.facing = null;
    this.animator.setSpeed(this.agent ? this.agent.currentSpeed : 0);
    this.sync();
    this.animator.update(dt);
    this.face.update(dt);
  }
  sync() { this.group.position.copy(this.pos); this.group.rotation.y = this.yaw; this.group.updateMatrixWorld(true); }
  dispose() {
    this.animator.dispose();
    this.model.body.geometry.dispose(); this.model.face.geometry.dispose();
    this.model.body.material.dispose(); this.model.face.material.dispose();
    if (this.model.accent) { this.model.accent.geometry.dispose(); this.model.accent.material.dispose(); }
    // the skeleton owns a bone texture on the GPU (shared by body, face and accent)
    new Set([this.model.body, this.model.face, this.model.accent].filter(Boolean).map((m) => m.skeleton)).forEach((sk) => sk?.dispose());
    this.group.parent?.remove(this.group);
  }
}
