// Inhabitants of the City of the Threshold: robed figures with pale ceramic
// masks. Each has a body (one merged mesh), a head that turns, sleeves that
// gesture, a routine (idle, wander along a path, talk with a partner) and
// barks — short lines heard when the player passes close.
//
// They notice the player: heads turn, a walker steps aside, a talker pauses.
// They react to the story: barks change per act, and in act IV they fade.
import {
  Group, Mesh, LatheGeometry, SphereGeometry, CapsuleGeometry, ConeGeometry, TorusGeometry, Vector2, Vector3,
  MeshStandardMaterial, ShaderMaterial, Float32BufferAttribute, Color,
} from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { G, patchStandard } from '../render/glsl.js';
import { damp, clamp } from '../core/noise.js';
import { mergeByMaterial } from './Kai.js';

const _v = new Vector3();

function colored(g, color) {
  g = g.index ? g.toNonIndexed() : g;
  for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal') g.deleteAttribute(k);
  const c = new Color(color), n = g.attributes.position.count, a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) a.set([c.r, c.g, c.b], i * 3);
  g.setAttribute('color', new Float32BufferAttribute(a, 3));
  return g;
}

// body geometry cache by look
const geoCache = {};
function bodyGeometry(kind, robe, trim) {
  const key = kind + robe + trim;
  if (geoCache[key]) return geoCache[key];
  const s = kind === 'child' ? 0.62 : kind === 'elder' ? 0.97 : 1;
  const parts = [];
  // robe: a bell that narrows to the shoulders
  const prof = [];
  const H = 1.42 * s;
  for (let i = 0; i <= 14; i++) {
    const t = i / 14;
    const r = (0.36 - 0.17 * Math.pow(t, 0.8) + 0.05 * Math.sin(t * 3.1)) * (kind === 'child' ? 0.75 : 1);
    prof.push(new Vector2(Math.max(0.05, r), t * H));
  }
  prof.push(new Vector2(0.001, H + 0.02));
  parts.push(colored(new LatheGeometry(prof, 18), robe));
  // hem and belt trims
  parts.push(colored(new TorusGeometry(0.355 * (kind === 'child' ? 0.75 : 1), 0.025, 6, 22).rotateX(Math.PI / 2).translate(0, 0.04, 0), trim));
  parts.push(colored(new TorusGeometry(0.235 * (kind === 'child' ? 0.75 : 1), 0.03, 6, 20).rotateX(Math.PI / 2).translate(0, H * 0.58, 0), trim));
  // shoulders / mantle
  parts.push(colored(new SphereGeometry(0.25 * (kind === 'child' ? 0.75 : 1), 16, 8, 0, Math.PI * 2, 0, Math.PI / 2).scale(1.15, 0.6, 0.85).translate(0, H - 0.02, 0), trim));
  const g = mergeGeometries(parts);
  g.computeBoundingSphere();
  return (geoCache[key] = { g, H, s });
}

const sleeveCache = {};
const sleeveGeo = (c) => sleeveCache[c] || (sleeveCache[c] = colored(new CapsuleGeometry(0.065, 0.42, 3, 8).translate(0, -0.25, 0), c));

function inhabitantMaterial(fade, walk, sway) {
  const m = patchStandard(new MeshStandardMaterial({ vertexColors: true, roughness: 0.85, metalness: 0.0 }), {
    key: sway ? 'inhabitant' : 'inhabitant-part',
    uniforms: { uFade: fade, uWalk: walk },
    vertexHead: 'uniform float uWalk;',
    vertexBody: !sway ? '' : `float hem = clamp(1.0 - position.y * 1.4, 0.0, 1.0);
      transformed.x += sin(uTime * 5.5 + position.z * 3.0) * 0.025 * hem * uWalk;
      transformed.z += (sin(uTime * 1.3 + position.x * 4.0) * 0.012 - 0.05 * uWalk) * hem;`,
    fragHead: 'uniform float uFade;',
    emissive: 'vColor.rgb * 0.05 * (1.0 + uBreath * 0.3)',
    onShader: (s) => {
      // act IV: they don't walk away, they thin out like a memory losing focus
      s.fragmentShader = s.fragmentShader.replace('#include <dithering_fragment>', `#include <dithering_fragment>
        if (uFade > 0.001) { float h = fract(sin(dot(floor(gl_FragCoord.xy * 0.5), vec2(12.9898, 78.233))) * 43758.5453);
          float band = fbm3o(vFogWorld * 2.0 + vec3(0.0, uTime * 0.6, 0.0)); if (h * 0.6 + band * 0.4 < uFade) discard; }`);
    },
  });
  return m;
}

function maskMaterial(hue) {
  const c = new Color().setHSL(hue, 0.6, 0.6);
  return new ShaderMaterial({
    uniforms: { uTime: G.uTime, uTint: { value: c }, uFade: { value: 0 }, uTalk: { value: 0 }, uWorldGlow: G.uWorldGlow },
    vertexShader: `varying vec3 vN; varying vec3 vP; void main(){ vN = normalize(normalMatrix * normal); vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `uniform float uTime; uniform vec3 uTint; uniform float uFade; uniform float uTalk; uniform float uWorldGlow; varying vec3 vN; varying vec3 vP;
      void main(){
        if (uFade > 0.001 && fract(sin(dot(floor(gl_FragCoord.xy * 0.5), vec2(12.9898, 78.233))) * 43758.5453) < uFade) discard;
        vec3 n = normalize(vN); float l = 0.35 + 0.65 * clamp(dot(n, normalize(vec3(0.3, 0.6, 0.7))), 0.0, 1.0);
        vec3 c = vec3(0.92, 0.88, 0.84) * l * 0.55;
        // two slit eyes and a soft mouth line, glowing from inside
        vec2 p = vP.xy / 0.13; float front = smoothstep(0.0, 0.08, vP.z);
        float eyes = smoothstep(0.1, 0.0, abs(p.y - 0.12) - 0.02) * smoothstep(0.42, 0.3, abs(abs(p.x) - 0.36));
        float mouth = smoothstep(0.06, 0.0, abs(p.y + 0.38 + uTalk * 0.03 * sin(uTime * 18.0))) * smoothstep(0.22, 0.12, abs(p.x)) * (0.3 + uTalk);
        c += uTint * (eyes * 2.4 + mouth) * front * uWorldGlow;
        gl_FragColor = vec4(c, 1.0); }`,
  });
}

const PALETTES = [
  [0x5a2f6e, 0xd8a050], [0x2c4f6e, 0xe0c090], [0x7a2f4a, 0xe6b070], [0x2f5a58, 0xd8c8a0], [0x4a3a7a, 0xa0e0e8],
  [0x6e4a2f, 0xe8d0a0], [0x3a2a4e, 0xf0a0c0], [0x83562e, 0x502030], [0x24364f, 0xf0b060], [0x5e2a2a, 0xe0c070],
];

export class Inhabitant {
  static cullDistance = 42;
  // def: { id, name, kind ('adult'|'child'|'elder'), pos, face (yaw), palette index, hue,
  //        path: [Vector3...] (wander), pause, partner, barks: { default: [...], act2: [...] }, talk (lines with partner) }
  constructor(def) {
    this.def = def;
    this.id = def.id;
    this.root = new Group(); this.root.name = 'inhabitant:' + def.id;
    const [robe, trim] = PALETTES[(def.palette ?? 0) % PALETTES.length];
    const { g, H, s } = bodyGeometry(def.kind || 'adult', def.robe ?? robe, def.trim ?? trim);
    this.H = H; this.scale = s;
    this.fadeU = { value: 0 }; this.walkU = { value: 0 };
    this.mat = inhabitantMaterial(this.fadeU, this.walkU, true);
    this.partMat = inhabitantMaterial(this.fadeU, this.walkU, false);
    this.body = new Mesh(g, this.mat); this.root.add(this.body);
    // head: hood + mask
    const head = new Group(); head.position.y = H + 0.17 * s; this.root.add(head); this.head = head;
    const hood = new Mesh(colored(new SphereGeometry(0.2 * (s < 0.7 ? 0.85 : 1), 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.75).rotateX(-0.35).translate(0, 0.02, -0.03), def.robe ?? robe), this.partMat);
    head.add(hood);
    if (def.hat) { const hat = new Mesh(colored(new ConeGeometry(0.2, 0.55, 12).translate(0, 0.42, -0.03).rotateX(-0.12), trim), this.partMat); head.add(hat); }
    this.maskMat = maskMaterial(def.hue ?? (def.palette ?? 0) * 0.13 % 1);
    const mask = new Mesh(new SphereGeometry(0.15 * (s < 0.7 ? 0.9 : 1), 16, 12, 0, Math.PI, 0.25, Math.PI * 0.62).scale(0.95, 1.12, 0.9).translate(0, 0, 0.035), this.maskMat);
    head.add(mask);
    mergeByMaterial(head);
    // sleeves (arms)
    this.arms = [];
    for (const sx of [-1, 1]) {
      const p = new Group(); p.position.set(sx * 0.24 * (s < 0.7 ? 0.75 : 1), H - 0.06, 0.02); this.root.add(p);
      const sl = new Mesh(sleeveGeo(def.robe ?? robe), this.partMat); sl.scale.setScalar(s < 0.7 ? 0.7 : 1); p.add(sl);
      p.rotation.z = sx * 0.12; this.arms.push(p);
    }
    this.pos = def.pos.clone(); this.root.position.copy(this.pos);
    this.yaw = def.face ?? 0; this.root.rotation.y = this.yaw;
    this.headYaw = 0;
    this.path = def.path || null; this.pi = 0; this.wait = (def.pause ?? 2) * Math.random();
    this.speed = def.kind === 'child' ? 1.6 : def.kind === 'elder' ? 0.75 : 1.05;
    this.walk = 0; this.speaking = false; this.talk = 0;
    this.gesture = null; this.gT = 0;
    this.barkCD = 4 + Math.random() * 6;
    this.fade = 0; this.fadeTarget = 0;
    this.phase = Math.random() * 10;
    this.lookAtPos = null;
  }

  // --- actor API (dialogue system) ---
  headPosition() { return this._hp || (this._hp = new Vector3()); }
  setSpeaking(v) { this.speaking = v; if (v) this.gestureDo(Math.random() < 0.5 ? 'open' : 'raise', 1.4); }
  setExpression() {}
  gestureDo(name, dur = 1.5) { this.gesture = name; this.gT = 0; this.gDur = dur; }
  get visible() { return this.fade < 0.98; }

  update(dt, t, { player, ground, conversing }) {
    const pp = player.pos;
    const d = this.pos.distanceTo(pp);
    // ---- locomotion along the path ----
    let moving = false;
    if (this.path && !conversing && !this.hold) {
      if (this.wait > 0) this.wait -= dt;
      else {
        const target = this.path[this.pi];
        _v.set(target.x - this.pos.x, 0, target.z - this.pos.z);
        const dist = _v.length();
        if (dist < 0.3) { if (this.pathOnce && this.pi === this.path.length - 1) { this.path = null; this.pathOnce = false; } else { this.pi = (this.pi + 1) % this.path.length; this.wait = this.def.pause ?? 2 + Math.random() * 3; } }
        else {
          _v.multiplyScalar(1 / dist);
          // step aside if the player stands in the way
          const toP = new Vector3(pp.x - this.pos.x, 0, pp.z - this.pos.z), dp = toP.length();
          if (dp < 2.4 && toP.dot(_v) > 0) { const side = new Vector3(-_v.z, 0, _v.x); const sgn = Math.sign(side.dot(toP)) || 1; _v.addScaledVector(side, -sgn * (2.4 - dp) * 0.8).normalize(); }
          const sp = this.speed * (dp < 1.2 ? 0.3 : 1);
          this.pos.x += _v.x * sp * dt; this.pos.z += _v.z * sp * dt;
          const gy = ground.height(this.pos.x, this.pos.z, this.pos.y + 1.5);
          if (gy > -1e8) this.pos.y = damp(this.pos.y, gy, 10, dt);
          const want = Math.atan2(_v.x, _v.z);
          this.yaw += wrap(want - this.yaw) * (1 - Math.exp(-5 * dt));
          moving = true;
        }
      }
    }
    // the player pushes gently through crowds
    if (d < 0.7) { const push = new Vector3(this.pos.x - pp.x, 0, this.pos.z - pp.z).normalize().multiplyScalar((0.7 - d) * 2 * dt); this.pos.add(push); }
    this.walk = damp(this.walk, moving ? 1 : 0, 5, dt);
    // ---- facing / head ----
    let look = this.lookAtPos;
    const noticing = d < (this.def.notice ?? 6) && this.fade < 0.5;
    if (!look && noticing) look = player.camera ? player.camera.position : pp;
    if (!look && this.partner) look = this.partner.headPosition();
    if (!moving && this.def.face !== undefined && !look) this.yaw += wrap(this.def.face - this.yaw) * (1 - Math.exp(-2 * dt));
    if (!moving && (conversing || this.lookAtPos)) { const l = conversing ? (player.camera?.position || pp) : this.lookAtPos; const want = Math.atan2(l.x - this.pos.x, l.z - this.pos.z); this.yaw += wrap(want - this.yaw) * (1 - Math.exp(-3 * dt)); }
    let hy = 0, hp = 0;
    if (look) {
      hy = clamp(wrap(Math.atan2(look.x - this.pos.x, look.z - this.pos.z) - this.yaw), -1.2, 1.2);
      hp = clamp(-Math.atan2(look.y - (this.pos.y + this.H), Math.hypot(look.x - this.pos.x, look.z - this.pos.z)), -0.5, 0.5);
    }
    // body turns when the head would have to twist too far
    if (!moving && Math.abs(hy) > 0.9) this.yaw += Math.sign(hy) * dt * 1.2;
    this.head.rotation.y = damp(this.head.rotation.y, hy, 5, dt);
    this.head.rotation.x = damp(this.head.rotation.x, hp + Math.sin(t * 0.7 + this.phase) * 0.04, 5, dt);
    this.root.position.set(this.pos.x, this.pos.y + Math.abs(Math.sin(t * 5.5 + this.phase)) * 0.035 * this.walk, this.pos.z);
    this.root.rotation.y = this.yaw;
    this.root.rotation.z = Math.sin(t * 2.75 + this.phase) * 0.02 * this.walk;
    // ---- arms ----
    const [la, ra] = this.arms;
    let lx = Math.sin(t * 5.5 + this.phase) * 0.35 * this.walk, rx = -lx, lz = 0.12, rz = -0.12;
    if (this.partner && !moving && !conversing) {
      // animated conversation between two inhabitants
      const turn = Math.floor((t + this.phase) / 4) % 2 === (this.def.talkSide || 0);
      if (turn) { rx = -0.6 - Math.sin(t * 3 + this.phase) * 0.25; rz = -0.3; }
    }
    if (this.gesture) {
      this.gT += dt; const k = Math.sin(Math.min(1, this.gT / this.gDur) * Math.PI);
      if (this.gesture === 'open') { lx = -0.5 * k; rx = -0.5 * k; lz = 0.12 + 0.5 * k; rz = -0.12 - 0.5 * k; }
      if (this.gesture === 'raise') { rx = -1.3 * k; rz = -0.2; }
      if (this.gesture === 'wave') { rx = -2.6 * k; rz = -0.25 - Math.sin(this.gT * 10) * 0.3 * k; }
      if (this.gesture === 'bow') { this.head.rotation.x += 0.4 * k; }
      if (this.gT > this.gDur) this.gesture = null;
    }
    la.rotation.x = damp(la.rotation.x, lx, 8, dt); ra.rotation.x = damp(ra.rotation.x, rx, 8, dt);
    la.rotation.z = damp(la.rotation.z, lz, 8, dt); ra.rotation.z = damp(ra.rotation.z, rz, 8, dt);
    this.talk = damp(this.talk, this.speaking ? 1 : 0, 8, dt);
    this.maskMat.uniforms.uTalk.value = this.talk;
    // ---- fade (act IV) ----
    this.fade = damp(this.fade, this.fadeTarget, 0.6, dt);
    this.fadeU.value = this.fade;
    this.maskMat.uniforms.uFade.value = this.fade;
    this.root.visible = this.fade < 0.985 && d < (this.def.cull ?? Inhabitant.cullDistance);
    this.headPosition().set(this.pos.x, this.pos.y + this.H + 0.17 * this.scale, this.pos.z);
    this.walkU.value = this.walk;
    return d;
  }
}

function wrap(a) { return ((a + Math.PI) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2) - Math.PI; }

