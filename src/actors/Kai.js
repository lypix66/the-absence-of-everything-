// KAI — the companion. A small floating robot: cream enamel worn by time,
// a dark screen for a face with two cyan eyes, a red scarf, ivy that grew on
// it while it waited. It follows at a natural distance, stops to look at
// things, gestures, and its face carries what it feels.
//
// With the eyes closed (from act III on) the player perceives it differently:
// the shell fades and what is inside shows — a small constellation, beating.
import {
  Group, Mesh, LatheGeometry, Vector2, Vector3, SphereGeometry, CylinderGeometry, TorusGeometry, BoxGeometry, PlaneGeometry,
  MeshStandardMaterial, ShaderMaterial, Color, AdditiveBlending, DoubleSide, Points, BufferGeometry, Float32BufferAttribute, Quaternion, Euler, Matrix4,
  CapsuleGeometry, InstancedMesh, Object3D,
} from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { G, patchStandard } from '../render/glsl.js';
import { damp, clamp, lerp } from '../core/noise.js';

// Expression = per-eye [height, width, lid slope (+ = sad/outer down), smile arc, pupil size] + tilt + eye gap
const EXPR = {
  neutral:  { l: [1.0, 1.0, 0.0, 0.0], r: [1.0, 1.0, 0.0, 0.0], tilt: 0.0, y: 0.0 },
  curious:  { l: [1.15, 1.05, -0.1, 0.0], r: [0.85, 0.95, 0.15, 0.0], tilt: 0.12, y: 0.03 },
  happy:    { l: [0.55, 1.1, 0.0, 1.0], r: [0.55, 1.1, 0.0, 1.0], tilt: 0.0, y: 0.02 },
  perplexed:{ l: [0.55, 1.0, -0.35, 0.0], r: [1.1, 1.0, 0.1, 0.0], tilt: -0.1, y: 0.0 },
  sad:      { l: [0.75, 1.0, 0.55, -0.2], r: [0.75, 1.0, 0.55, -0.2], tilt: 0.0, y: -0.05 },
  surprised:{ l: [1.35, 1.25, 0.0, 0.0], r: [1.35, 1.25, 0.0, 0.0], tilt: 0.0, y: 0.04 },
  thoughtful:{ l: [0.5, 1.0, 0.1, 0.0], r: [0.5, 1.0, 0.1, 0.0], tilt: 0.06, y: 0.07 },
  worried:  { l: [0.95, 0.95, 0.35, -0.1], r: [0.95, 0.95, 0.35, -0.1], tilt: 0.0, y: -0.03 },
};
export const KAI_EXPRESSIONS = Object.keys(EXPR);

function enamel(color, key) {
  return patchStandard(new MeshStandardMaterial({ color, roughness: 0.42, metalness: 0.35 }), {
    key,
    fragHead: 'uniform float uKaiFade;',
    uniforms: { uKaiFade: KAI_FADE },
    onShader: (s) => {
      // wear: darker scuffs and rust in the hollows
      s.fragmentShader = s.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
        float wear = fbm3o(vObjPos * 14.0);
        diffuseColor.rgb *= mix(1.0, 0.6, smoothstep(0.55, 0.75, wear));
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.45, 0.25, 0.15), smoothstep(0.72, 0.85, wear) * 0.5);`);
      // perceived with closed eyes: the shell thins out
      s.fragmentShader = s.fragmentShader.replace('#include <dithering_fragment>', `#include <dithering_fragment>
        if (uKaiFade > 0.01) { float h = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453); if (h < uKaiFade) discard; }`);
    },
  });
}
const KAI_FADE = { value: 0 };

function faceMaterial() {
  return new ShaderMaterial({
    uniforms: {
      uTime: G.uTime, uL: { value: new Float32Array(4) }, uR: { value: new Float32Array(4) }, uTilt: { value: 0 }, uY: { value: 0 },
      uLook: { value: new Vector2() }, uBlink: { value: 0 }, uTalk: { value: 0 }, uFade: KAI_FADE, uGlow: { value: 1 },
    },
    vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: /* glsl */`
      uniform float uTime; uniform float uL[4]; uniform float uR[4]; uniform float uTilt; uniform float uY; uniform vec2 uLook;
      uniform float uBlink; uniform float uTalk; uniform float uFade; uniform float uGlow;
      varying vec2 vUv;
      float sdRoundBox(vec2 p, vec2 b, float r){ vec2 q = abs(p) - b + r; return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r; }
      float eye(vec2 p, float e[4], float side){
        float h = e[0] * (1.0 - uBlink), w = e[1];
        vec2 b = vec2(0.085 * w, max(0.004, 0.115 * h));
        float d = sdRoundBox(p, b, min(b.x, b.y) * 0.95);
        // lid: a slanted cut from above (sad: outer corner down; worried: inner up)
        float lid = (p.y - b.y * 0.9) + p.x * side * e[2] * 0.9;
        d = max(d, lid);
        // happy: an arc instead of a filled eye
        float arc = abs(length(p - vec2(0.0, -0.09)) - 0.11) - 0.022;
        arc = max(arc, -(p.y + 0.02));
        d = mix(d, arc, clamp(e[3], 0.0, 1.0));
        return d;
      }
      void main(){
        vec2 p = vUv - 0.5; p.x *= 1.35;
        float c = cos(uTilt), s = sin(uTilt); p = mat2(c, -s, s, c) * p;
        p.y -= uY; p -= uLook * 0.035;
        float dl = eye(p - vec2(-0.16, 0.0), uL, -1.0);
        float dr = eye(p - vec2(0.16, 0.0), uR, 1.0);
        float d = min(dl, dr);
        float core = smoothstep(0.008, -0.004, d);
        float halo = exp(-max(d, 0.0) * 38.0) * 0.45;
        // the screen: deep blue-black glass with scanlines and a faint vignette
        vec3 bg = vec3(0.006, 0.012, 0.02) * (1.0 - length(vUv - 0.5) * 0.8);
        bg += vec3(0.0, 0.02, 0.03) * step(0.5, fract(vUv.y * 90.0)) * 0.3;
        vec3 cyan = vec3(0.35, 0.95, 1.0);
        // talking: a soft waveform under the eyes
        float wave = smoothstep(0.012, 0.0, abs(p.y + 0.2 - sin(p.x * 40.0 + uTime * 20.0) * 0.015 * uTalk)) * step(abs(p.x), 0.12) * uTalk;
        vec3 col = bg + cyan * (core * 2.6 + halo + wave * 1.4) * uGlow;
        gl_FragColor = vec4(col * (1.0 - uFade * 0.85), 1.0);
      }`,
  });
}

// Fewer draw calls: merge a group's direct mesh children that share a material.
export function mergeByMaterial(group) {
  const by = new Map();
  for (const c of group.children) if (c.isMesh && !c.isInstancedMesh) { if (!by.has(c.material)) by.set(c.material, []); by.get(c.material).push(c); }
  for (const [mat, list] of by) {
    if (list.length < 2) continue;
    const geos = list.map((m) => { m.updateMatrix(); let g = m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone(); for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(k)) g.deleteAttribute(k); return g.applyMatrix4(m.matrix); });
    const merged = new Mesh(mergeGeometries(geos), mat);
    for (const m of list) group.remove(m);
    group.add(merged);
  }
}

export class Kai {
  constructor(game) {
    this.game = game;
    this.root = new Group(); this.root.name = 'kai';
    this.pos = new Vector3(); this.vel = new Vector3();
    this.mode = 'idle';       // idle | follow | goto | observe | lead
    this.target = new Vector3();
    this.lookAt = null;       // Vector3 to look at (else the player)
    this.expr = 'neutral'; this.exprCur = JSON.parse(JSON.stringify(EXPR.neutral));
    this.speaking = false; this.talkT = 0;
    this.gesture = null; this.gestureT = 0;
    this.side = 1;
    this.hover = 1.25;
    this.yaw = 0; this.headPitch = 0;
    this.blinkT = 2 + Math.random() * 3; this.blinkK = 0;
    this.pois = [];           // points of interest: { pos, r, line, done, look }
    this.build();
  }

  build() {
    const cream = enamel(0xe9dfcc, 'kai-shell'), grey = enamel(0x6a6460, 'kai-grey');
    const body = new Group(); this.root.add(body); this.body = body;
    // torso: a soft egg
    const pts = []; for (let i = 0; i <= 16; i++) { const t = i / 16, a = t * Math.PI; pts.push(new Vector2(Math.sin(a) * 0.2 * (1 - 0.25 * t), -Math.cos(a) * 0.24)); }
    const torso = new Mesh(new LatheGeometry(pts, 28), cream); body.add(torso);
    const belt = new Mesh(new TorusGeometry(0.19, 0.018, 8, 32), grey); belt.rotation.x = Math.PI / 2; belt.position.y = -0.02; body.add(belt);
    // chest light
    this.heartMat = new ShaderMaterial({ uniforms: { uTime: G.uTime, uFade: KAI_FADE }, vertexShader: 'void main(){ gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }', fragmentShader: 'uniform float uTime; void main(){ gl_FragColor = vec4(vec3(1.0, 0.55, 0.3) * (1.6 + 0.6 * sin(uTime * 2.4)), 1.0); }' });
    const heart = new Mesh(new SphereGeometry(0.035, 12, 8), this.heartMat); heart.position.set(0, 0.03, 0.19); body.add(heart);
    // thruster glow beneath
    const thr = new Mesh(new SphereGeometry(0.06, 12, 8), new ShaderMaterial({ transparent: true, blending: AdditiveBlending, depthWrite: false, uniforms: { uTime: G.uTime }, vertexShader: 'varying vec3 vN; void main(){ vN = normal; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }', fragmentShader: 'uniform float uTime; varying vec3 vN; void main(){ gl_FragColor = vec4(vec3(0.4, 0.9, 1.0) * (0.8 + 0.3 * sin(uTime * 13.0)) * (0.6 + 0.4 * -vN.y), 1.0); }' }));
    thr.position.y = -0.26; thr.scale.set(1, 0.5, 1); body.add(thr);
    // head: a large rounded box, screen in front, round "ears" (one is a lens)
    const head = new Group(); head.position.y = 0.42; this.root.add(head); this.head = head;
    const hg = new SphereGeometry(0.3, 32, 24); const hp = hg.attributes.position;
    for (let i = 0; i < hp.count; i++) { const x = hp.getX(i), y = hp.getY(i), z = hp.getZ(i); const k = 1 + 0.18 * Math.pow(Math.abs(x * y * z) * 30, 0.5); hp.setXYZ(i, x * 1.22 * Math.min(k, 1.12), y * 0.88 * Math.min(k, 1.1), z * 0.95); }
    hg.computeVertexNormals();
    head.add(new Mesh(hg, cream));
    const screenG = new SphereGeometry(0.3, 32, 16, -0.75 + Math.PI / 2, 1.5, Math.PI / 2 - 0.42, 0.84);
    this.faceMat = faceMaterial();
    const screen = new Mesh(screenG, this.faceMat); screen.scale.set(1.2, 0.86, 0.97); screen.position.z = 0.012; head.add(screen);
    // fix the screen UVs to a flat 0..1 projection
    { const p = screenG.attributes.position, uv = screenG.attributes.uv; for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) / 0.52 + 0.5, p.getY(i) / 0.36 + 0.5); }
    for (const sx of [-1, 1]) {
      const ear = new Mesh(new CylinderGeometry(0.11, 0.12, 0.08, 24), grey); ear.rotation.z = Math.PI / 2; ear.position.set(sx * 0.37, 0, 0); head.add(ear);
      const rim = new Mesh(new TorusGeometry(0.085, 0.014, 8, 24), cream); rim.rotation.y = Math.PI / 2; rim.position.set(sx * 0.415, 0, 0); head.add(rim);
    }
    this.lensMat = new ShaderMaterial({ uniforms: { uTime: G.uTime }, vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }', fragmentShader: 'uniform float uTime; varying vec2 vUv; void main(){ float r = length(vUv - 0.5) * 2.0; vec3 c = mix(vec3(1.0, 0.6, 0.15) * 2.2, vec3(0.2, 0.08, 0.02), smoothstep(0.2, 0.9, r)); c += vec3(1.0) * smoothstep(0.12, 0.0, length(vUv - vec2(0.38, 0.62))) * 2.0; gl_FragColor = vec4(c, 1.0); }' });
    const lens = new Mesh(new SphereGeometry(0.07, 16, 12, 0, Math.PI * 2, 0, Math.PI / 2), this.lensMat); lens.rotation.z = Math.PI / 2; lens.position.set(-0.42, 0, 0); head.add(lens);
    // antenna
    const ant = new Mesh(new CylinderGeometry(0.008, 0.012, 0.16, 6), grey); ant.position.set(0.12, 0.3, -0.04); ant.rotation.z = -0.3; head.add(ant);
    const tip = new Mesh(new SphereGeometry(0.022, 10, 8), this.heartMat); tip.position.set(0.155, 0.38, -0.04); head.add(tip);
    // red scarf: a soft ring and a tail that trails in the wind
    const scarfMat = patchStandard(new MeshStandardMaterial({ color: 0xa8202a, roughness: 0.9, side: DoubleSide }), {
      key: 'kai-scarf', vertexHead: 'uniform vec3 uKaiVel;', uniforms: { uKaiVel: { value: new Vector3() } },
      vertexBody: `float k = clamp(-position.y * 2.5, 0.0, 1.0); transformed.x += sin(uTime * 3.0 + position.y * 9.0) * 0.03 * k; transformed.z -= k * 0.08 + sin(uTime * 2.1 + position.y * 7.0) * 0.02 * k;`,
    });
    const ring = new Mesh(new TorusGeometry(0.17, 0.045, 10, 32), scarfMat); ring.rotation.x = Math.PI / 2; ring.position.y = 0.2; ring.scale.set(1, 1, 0.8); this.root.add(ring);
    const tail = new Mesh(new PlaneGeometry(0.11, 0.42, 1, 8).translate(0, -0.21, 0), scarfMat); tail.position.set(0.1, 0.2, -0.14); tail.rotation.set(0.25, 0.4, -0.15); this.root.add(tail);
    // ivy: a few winding stems with small leaves
    const ivyMat = patchStandard(new MeshStandardMaterial({ color: 0x2f5a2c, roughness: 0.8 }), { key: 'kai-ivy', emissive: 'vec3(0.05, 0.25, 0.12) * (0.6 + 0.4 * uBreath)' });
    const leaves = new InstancedMesh(new PlaneGeometry(0.05, 0.035).translate(0.025, 0, 0), ivyMat, 46);
    const o = new Object3D(); let li = 0;
    const stems = [];
    for (let s = 0; s < 3; s++) {
      const curve = [];
      for (let i = 0; i <= 10; i++) {
        const t = i / 10, a = s * 2.1 + t * 2.6;
        curve.push(new Vector3(Math.cos(a) * 0.31 * (s === 2 ? 0.66 : 1), 0.42 + (s === 2 ? -0.45 : 0.22) - t * 0.42 + (s === 2 ? t * 0.3 : 0), Math.sin(a) * 0.29 * (s === 2 ? 0.66 : 1) - 0.02));
      }
      for (let i = 0; i < curve.length - 1; i++) {
        const a = curve[i], b = curve[i + 1], m = new Matrix4().lookAt(a, b, new Vector3(0, 1, 0)); m.setPosition(a.clone().add(b).multiplyScalar(0.5));
        stems.push(new CylinderGeometry(0.006, 0.006, a.distanceTo(b), 4).rotateX(Math.PI / 2).applyMatrix4(m));
        for (let k = 0; k < 2 && li < 46; k++) {
          o.position.copy(a).lerp(b, k * 0.5); o.rotation.set(Math.random() * 3, Math.random() * 6, Math.random() * 3); o.scale.setScalar(0.8 + Math.random() * 0.6);
          o.updateMatrix(); leaves.setMatrixAt(li++, o.matrix);
        }
      }
    }
    leaves.count = li;
    this.root.add(leaves, new Mesh(mergeGeometries(stems), ivyMat));
    // arms: small floating hands for gestures
    this.arms = [];
    for (const sx of [-1, 1]) {
      const pivot = new Group(); pivot.position.set(sx * 0.23, 0.08, 0); this.root.add(pivot);
      const arm = new Mesh(new CapsuleGeometry(0.035, 0.16, 4, 8).translate(0, -0.11, 0), cream); pivot.add(arm);
      const hand = new Mesh(new SphereGeometry(0.045, 12, 8), grey); hand.position.y = -0.22; pivot.add(hand);
      pivot.rotation.z = sx * 0.25;
      this.arms.push(pivot);
    }
    // the inner constellation, seen with the eyes closed
    const n = 140, pp = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { const r = Math.cbrt(Math.random()) * 0.32, th = Math.random() * 6.28, ph = Math.acos(2 * Math.random() - 1); pp.set([r * Math.sin(ph) * Math.cos(th), 0.2 + r * Math.cos(ph) * 1.3, r * Math.sin(ph) * Math.sin(th)], i * 3); }
    const sg = new BufferGeometry(); sg.setAttribute('position', new Float32BufferAttribute(pp, 3));
    this.soul = new Points(sg, new ShaderMaterial({
      uniforms: { uTime: G.uTime, uFade: KAI_FADE }, transparent: true, depthWrite: false, blending: AdditiveBlending,
      vertexShader: 'uniform float uTime; uniform float uFade; varying float vA; void main(){ vec4 mv = modelViewMatrix * vec4(position * (1.0 + 0.08 * sin(uTime * 2.4)), 1.0); vA = uFade; gl_PointSize = clamp(14.0 / -mv.z, 1.0, 6.0); gl_Position = projectionMatrix * mv; }',
      fragmentShader: 'varying float vA; void main(){ float d = length(gl_PointCoord - 0.5); if (d > 0.5 || vA < 0.01) discard; gl_FragColor = vec4(mix(vec3(1.0,0.7,0.4), vec3(0.5,0.9,1.0), gl_PointCoord.x) * vA * 1.8 * smoothstep(0.5, 0.0, d), 1.0); }',
    }));
    this.root.add(this.soul);
    for (const g of [this.body, this.head, this.root]) mergeByMaterial(g);
    this.setExpression('neutral');
  }

  // --- API used by the dialogue system and the story ---
  setExpression(e) { if (EXPR[e]) this.expr = e; }
  setSpeaking(v) { this.speaking = v; }
  headPosition() { return this._hp || (this._hp = new Vector3()); }
  gestureDo(name, dur = 1.6) { this.gesture = name; this.gestureT = 0; this.gestureDur = dur; }
  follow() { this.mode = 'follow'; }
  goTo(p, { then = 'idle' } = {}) { this.mode = 'goto'; this.target.copy(p); this.after = then; }
  idleAt(p) { this.mode = 'idle'; this.target.copy(p); }
  place(p) { this.pos.copy(p); this.vel.set(0, 0, 0); this.root.position.copy(p); }
  get arrived() { return this.mode !== 'goto'; }

  update(dt, { player, camera, world, eyes, perceive }) {
    const t = G.uTime.value;
    const pp = player.pos;
    // ---- locomotion ----
    let goal = null;
    if (this.mode === 'follow') {
      const fwd = new Vector3(-Math.sin(player.yaw), 0, -Math.cos(player.yaw));
      const right = new Vector3(Math.cos(player.yaw), 0, -Math.sin(player.yaw));
      const d = this.pos.distanceTo(pp);
      // keep to one side, slightly ahead when walking, behind when standing
      const ahead = clamp(player.moveAmount, 0, 1) * 1.2 - 0.6;
      goal = pp.clone().addScaledVector(right, this.side * 1.9).addScaledVector(fwd, ahead);
      // switch sides if the player turns towards Kai's side for long
      if (d < 1.2) this.side *= -1;
      // a poi nearby? drift towards it and observe
      if (this.poi && this.poi.pos.distanceTo(pp) < 14) goal.lerp(this.poi.pos, 0.35);
    } else if (this.mode === 'goto' || this.mode === 'idle') goal = this.target.clone();
    if (goal) {
      const gy = world.groundHeight(goal.x, goal.z, goal.y + 2);
      const hoverY = (gy > -40 ? gy : goal.y) + this.hover + Math.sin(t * 1.6) * 0.06;
      const to = new Vector3(goal.x - this.pos.x, 0, goal.z - this.pos.z);
      const dist = to.length();
      const far = this.pos.distanceTo(pp) > 22;
      const maxV = this.mode === 'goto' ? 4.2 : (far ? 9.5 : 5.8);
      const want = dist > 0.25 ? to.multiplyScalar(Math.min(maxV, dist * 1.6) / dist) : to.set(0, 0, 0);
      this.vel.x = damp(this.vel.x, want.x, 3.2, dt); this.vel.z = damp(this.vel.z, want.z, 3.2, dt);
      let nx = this.pos.x + this.vel.x * dt, nz = this.pos.z + this.vel.z * dt;
      // avoid walls the way the player does (Kai never phases through houses)
      const c = world.ground.collide(this.pos.x, this.pos.z, nx, nz, hoverY - this.hover, 0.35);
      if (Math.abs(c.x - nx) + Math.abs(c.z - nz) > 0.001) { this.vel.multiplyScalar(0.7); }
      this.pos.x = c.x; this.pos.z = c.z;
      this.pos.y = damp(this.pos.y, hoverY, 3, dt);
      if (this.mode === 'goto' && dist < 0.4) this.mode = this.after || 'idle';
      // stuck far behind (lost behind a house): reappear behind the player, never on screen
      if (this.mode === 'follow' && this.pos.distanceTo(pp) > 30) {
        const toKai = this.pos.clone().sub(camera.position).normalize();
        const f = new Vector3(); camera.getWorldDirection(f);
        if (toKai.dot(f) < 0.2) { const back = pp.clone().addScaledVector(new Vector3(Math.sin(player.yaw), 0, Math.cos(player.yaw)), 3); back.y = pp.y + this.hover; this.place(back); }
      }
    }
    this.root.position.copy(this.pos);
    // ---- orientation: body follows velocity, head looks at the subject ----
    const look = this.lookAt || (this.poi && this.poi.pos.distanceTo(this.pos) < 9 && !this.speaking ? this.poi.pos : camera.position);
    const dl = look.clone().sub(this.pos);
    const sp = Math.hypot(this.vel.x, this.vel.z);
    const bodyYaw = sp > 0.6 ? Math.atan2(this.vel.x, this.vel.z) : Math.atan2(dl.x, dl.z);
    this.yaw = this.yaw + (((bodyYaw - this.yaw + Math.PI) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2) - Math.PI) * (1 - Math.exp(-4 * dt));
    this.root.rotation.y = this.yaw;
    this.root.rotation.z = damp(this.root.rotation.z, -this.vel.x * 0.03, 4, dt);
    this.root.rotation.x = damp(this.root.rotation.x, sp * 0.05, 4, dt);
    const headYaw = Math.atan2(dl.x, dl.z) - this.yaw;
    const hy = ((headYaw + Math.PI) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2) - Math.PI;
    this.head.rotation.y = damp(this.head.rotation.y, clamp(hy, -1.1, 1.1), 6, dt);
    this.head.rotation.x = damp(this.head.rotation.x, clamp(-Math.atan2(dl.y - 0.4, Math.hypot(dl.x, dl.z)), -0.5, 0.5) + (this.expr === 'thoughtful' ? -0.15 : this.expr === 'sad' ? 0.2 : 0), 5, dt);
    this.head.rotation.z = damp(this.head.rotation.z, (this.expr === 'curious' || this.expr === 'perplexed') ? 0.22 : 0, 4, dt);
    this.headPosition().set(0, 0.42, 0).applyMatrix4(this.root.matrixWorld);
    // ---- arms & gestures ----
    const [la, ra] = this.arms;
    let lz = 0.25 + Math.sin(t * 1.3) * 0.05, rz = -0.25 - Math.sin(t * 1.3 + 1) * 0.05, lx = sp * 0.4, rx = sp * 0.4;
    if (this.gesture) {
      this.gestureT += dt; const k = Math.sin(Math.min(1, this.gestureT / this.gestureDur) * Math.PI);
      if (this.gesture === 'wave') { rz = -0.25 - k * 2.2 + Math.sin(this.gestureT * 12) * 0.3 * k; }
      if (this.gesture === 'point') { rx = -1.5 * k; rz = -0.1; }
      if (this.gesture === 'shrug') { lz = 0.25 + k * 1.0; rz = -0.25 - k * 1.0; }
      if (this.gesture === 'hold') { lx = -1.1 * k; rx = -1.1 * k; lz = -0.3 * k + 0.25; rz = 0.3 * k - 0.25; }
      if (this.gestureT > this.gestureDur) this.gesture = null;
    } else if (this.speaking) { rz -= 0.3 + Math.sin(t * 5) * 0.2; lx = -0.3 - Math.sin(t * 4) * 0.15; }
    la.rotation.z = damp(la.rotation.z, lz, 8, dt); ra.rotation.z = damp(ra.rotation.z, rz, 8, dt);
    la.rotation.x = damp(la.rotation.x, lx, 8, dt); ra.rotation.x = damp(ra.rotation.x, rx, 8, dt);
    // ---- face ----
    const E = EXPR[this.expr], C = this.exprCur, k = 1 - Math.exp(-6 * dt);
    for (let i = 0; i < 4; i++) { C.l[i] = lerp(C.l[i], E.l[i], k); C.r[i] = lerp(C.r[i], E.r[i], k); }
    C.tilt = lerp(C.tilt, E.tilt, k); C.y = lerp(C.y, E.y, k);
    this.blinkT -= dt; if (this.blinkT < 0) { this.blinkK = 1; this.blinkT = 2.5 + Math.random() * 4; }
    this.blinkK = Math.max(0, this.blinkK - dt * 7);
    const u = this.faceMat.uniforms;
    u.uL.value.set(C.l); u.uR.value.set(C.r); u.uTilt.value = C.tilt; u.uY.value = C.y;
    u.uBlink.value = Math.sin(this.blinkK * Math.PI) * 0.95;
    this.talkT = damp(this.talkT, this.speaking ? 1 : 0, 8, dt); u.uTalk.value = this.talkT;
    u.uLook.value.set(clamp(hy * 0.6, -1, 1), 0);
    // ---- perception through closed eyes ----
    KAI_FADE.value = damp(KAI_FADE.value, perceive ? eyes : 0, 4, dt);
    // ---- points of interest: observe, and sometimes comment ----
    this.poi = null;
    for (const p of this.pois) {
      if (p.done || (p.enabled && !p.enabled())) continue;
      if (p.pos.distanceTo(pp) < p.r) { this.poi = p; break; }
    }
  }
}
