// Procedural animation clips for the humanoid skeleton (standard three.js
// AnimationClips: QuaternionKeyframeTracks on bones, root position on Hips).
// They export to glTF with the model and can be replaced one by one by
// authored clips (Mixamo/VRM, via retargetClip) without changing any caller.
import { BONE_NAMES } from './Skeleton.js';
import { AnimationClip, QuaternionKeyframeTrack, VectorKeyframeTrack, Quaternion, Euler } from 'three';

const TAU = Math.PI * 2;
const ARM_DOWN = 1.22; // rotation that brings the T-pose arms down along the body

// rest pose: arms down, elbows slightly bent
function rest(p = {}) {
  return {
    ...Object.fromEntries(BONE_NAMES.filter((b) => b !== 'Hips').map((b) => [b, [0, 0, 0]])), // every bone is keyed: no drift
    LeftArm: [0, 0, -ARM_DOWN], RightArm: [0, 0, ARM_DOWN],
    LeftForeArm: [0, -0.15, 0], RightForeArm: [0, 0.15, 0],
    ...p,
  };
}

// specs: name -> { duration, loop, speed (m/s for locomotion), pose(t01) -> { bone: [rx, ry, rz] }, hips(t01) -> dy, lean }
export const CLIPS = {
  idle: { duration: 4, loop: true, pose: (t) => { const b = Math.sin(t * TAU); return rest({
    Spine1: [0.015 * b, 0, 0], Spine2: [0.01 * b, 0, 0], Head: [-0.02 * b, 0.04 * Math.sin(t * TAU * 0.5), 0],
    LeftArm: [0.02 * b, 0, -ARM_DOWN + 0.02 * b], RightArm: [0.02 * b, 0, ARM_DOWN - 0.02 * b] }); }, hips: (t) => -0.004 * Math.sin(t * TAU) },
  walk: { duration: 1.05, loop: true, speed: 1.3, pose: (t) => { const f = t * TAU, s = Math.sin(f), c = Math.cos(f); return rest({
    LeftUpLeg: [-0.42 * s, 0, 0], RightUpLeg: [0.42 * s, 0, 0],
    LeftLeg: [0.08 + 0.55 * Math.max(0, c), 0, 0], RightLeg: [0.08 + 0.55 * Math.max(0, -c), 0, 0],
    LeftFoot: [0.15 * s, 0, 0], RightFoot: [-0.15 * s, 0, 0],
    LeftArm: [0.32 * s, 0, -ARM_DOWN], RightArm: [-0.32 * s, 0, ARM_DOWN],
    LeftForeArm: [-0.15 - 0.15 * Math.max(0, -s), -0.15, 0], RightForeArm: [-0.15 - 0.15 * Math.max(0, s), 0.15, 0],
    Spine: [0.03, 0.06 * s, 0], Spine2: [0, -0.08 * s, 0], Head: [-0.02, 0.03 * s, 0] }); }, hips: (t) => -0.03 * Math.abs(Math.sin(t * TAU)) },
  run: { duration: 0.66, loop: true, speed: 3.4, pose: (t) => { const f = t * TAU, s = Math.sin(f), c = Math.cos(f); return rest({
    LeftUpLeg: [-0.75 * s - 0.1, 0, 0], RightUpLeg: [0.75 * s - 0.1, 0, 0],
    LeftLeg: [0.25 + 1.0 * Math.max(0, c), 0, 0], RightLeg: [0.25 + 1.0 * Math.max(0, -c), 0, 0],
    LeftArm: [0.6 * s, 0, -ARM_DOWN + 0.15], RightArm: [-0.6 * s, 0, ARM_DOWN - 0.15],
    LeftForeArm: [-1.1, -0.1, 0], RightForeArm: [-1.1, 0.1, 0],
    Spine: [0.18, 0.1 * s, 0], Spine2: [0, -0.12 * s, 0], Head: [-0.12, 0, 0] }); }, hips: (t) => -0.06 * Math.abs(Math.sin(t * TAU)) + 0.02 },
  wave: { duration: 2.4, loop: false, pose: (t) => { const up = Math.min(1, t * 5, (1 - t) * 5), w = Math.sin(t * TAU * 3) * 0.45 * up; return rest({
    RightArm: [0, 0, ARM_DOWN - up * 2.3], RightForeArm: [0, 0.15, -0.35 * up + w], Head: [0, -0.15 * up, 0.05 * up], Spine2: [0, -0.05 * up, 0] }); } },
  talk: { duration: 3.2, loop: true, pose: (t) => { const a = Math.sin(t * TAU), b = Math.sin(t * TAU * 2 + 1); return rest({
    LeftForeArm: [-0.7 - 0.2 * a, -0.4, 0], RightForeArm: [-0.6 - 0.25 * b, 0.4, 0], LeftArm: [-0.15, 0, -ARM_DOWN + 0.12], RightArm: [-0.1, 0, ARM_DOWN - 0.12 - 0.1 * b],
    LeftHand: [0, 0, 0.3 * a], RightHand: [0, 0, -0.3 * b], Head: [0.06 * Math.sin(t * TAU * 3), 0.08 * a, 0], Spine2: [0.02 * b, 0.03 * a, 0] }); } },
  bow: { duration: 3, loop: false, pose: (t) => { const k = Math.sin(Math.min(1, t * 1.25) * Math.PI) ** 0.7; return rest({
    Spine: [0.25 * k, 0, 0], Spine1: [0.2 * k, 0, 0], Spine2: [0.12 * k, 0, 0], Neck: [0.2 * k, 0, 0], Head: [0.15 * k, 0, 0],
    LeftArm: [0.1 * k, 0, -ARM_DOWN - 0.05 * k], RightArm: [0.1 * k, 0, ARM_DOWN + 0.05 * k], LeftForeArm: [-0.9 * k, -0.6 * k, 0], RightForeArm: [-0.9 * k, 0.6 * k, 0] }); }, hips: (t) => -0.03 * Math.sin(Math.min(1, t * 1.25) * Math.PI) },
  // phase 06: expressive loops for the lab's inhabitants
  tend: { duration: 4.5, loop: true, pose: (t) => { const a = Math.sin(t * TAU), b = Math.sin(t * TAU * 2); return rest({ // crouched over a flower bed, hands working
    Spine: [0.35, 0, 0], Spine1: [0.25, 0.05 * a, 0], Spine2: [0.15, 0, 0], Neck: [0.25, 0, 0], Head: [0.2, 0.15 * a, 0],
    LeftUpLeg: [-1.1, 0.1, 0], RightUpLeg: [-1.0, -0.1, 0], LeftLeg: [1.6, 0, 0], RightLeg: [1.5, 0, 0], LeftFoot: [-0.4, 0, 0], RightFoot: [-0.4, 0, 0],
    LeftArm: [-0.6 + 0.15 * b, 0, -ARM_DOWN + 0.3], RightArm: [-0.7 - 0.15 * b, 0, ARM_DOWN - 0.3], LeftForeArm: [-0.6, -0.3, 0], RightForeArm: [-0.5 + 0.2 * a, 0.3, 0] }); }, hips: () => -0.42 },
  gaze: { duration: 7, loop: true, pose: (t) => { const a = Math.sin(t * TAU), b = Math.sin(t * TAU * 0.5); return rest({ // looking up at the sky, hands joined behind
    Spine1: [-0.06, 0.08 * b, 0], Spine2: [-0.1, 0, 0], Neck: [-0.3, 0.15 * b, 0], Head: [-0.35 + 0.05 * a, 0.25 * b, 0.05 * a],
    LeftArm: [0.35, 0, -ARM_DOWN + 0.05], RightArm: [0.35, 0, ARM_DOWN - 0.05], LeftForeArm: [-0.4, -0.9, 0], RightForeArm: [-0.4, 0.9, 0] }); } },
  sway: { duration: 3.6, loop: true, pose: (t) => { const a = Math.sin(t * TAU), c = Math.cos(t * TAU); return rest({ // humming, weight shifting, a lantern held out
    Hips: [0, 0, 0], Spine: [0, 0, 0.05 * a], Spine1: [0, 0.05 * c, 0.03 * a], Head: [0.04 * c, 0.1 * a, -0.06 * a],
    RightArm: [-0.55, 0, ARM_DOWN - 0.45], RightForeArm: [-0.5, 0.2, 0], LeftArm: [0.05 * a, 0, -ARM_DOWN + 0.05], LeftUpLeg: [0, 0, 0.04 * a], RightUpLeg: [0, 0, 0.04 * a] }); }, hips: (t) => -0.01 * Math.abs(Math.sin(t * TAU)) },
  lookAround: { duration: 5, loop: true, pose: (t) => { const y = Math.sin(t * TAU) * 0.6; return rest({ Neck: [0, y * 0.4, 0], Head: [-0.05, y * 0.6, 0.04 * y], Spine2: [0, y * 0.15, 0] }); } },
};

const _q = new Quaternion(), _e = new Euler();

export function buildClip(name, rig, spec = CLIPS[name], { fps = 30 } = {}) {
  const n = Math.max(2, Math.round(spec.duration * fps) + 1);
  const times = new Float32Array(n);
  const tracks = {};
  const hipsY = rig.bones.Hips.position.y;
  const hipsPos = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    const t01 = i / (n - 1); times[i] = t01 * spec.duration;
    const pose = spec.pose(spec.loop && i === n - 1 ? 0 : t01); // loops close exactly
    for (const [bone, r] of Object.entries(pose)) {
      if (!rig.bones[bone]) continue;
      (tracks[bone] ||= new Float32Array(n * 4));
      _q.setFromEuler(_e.set(r[0], r[1], r[2], 'XYZ'));
      _q.toArray(tracks[bone], i * 4);
    }
    const dy = spec.hips ? spec.hips(spec.loop && i === n - 1 ? 0 : t01) : 0;
    hipsPos.set([rig.bones.Hips.position.x, hipsY + dy * rig.scale, rig.bones.Hips.position.z], i * 3);
  }
  // every clip drives the full rest set so cross-fades never leave a bone behind
  const list = Object.entries(tracks).map(([bone, v]) => new QuaternionKeyframeTrack(`${bone}.quaternion`, times, v));
  list.push(new VectorKeyframeTrack('Hips.position', times, hipsPos));
  const clip = new AnimationClip(name, spec.duration, list);
  clip.userData = { loop: !!spec.loop, speed: spec.speed ?? 0 };
  return clip;
}

export function buildLibrary(rig, names = Object.keys(CLIPS)) {
  return Object.fromEntries(names.map((n) => [n, buildClip(n, rig)]));
}
