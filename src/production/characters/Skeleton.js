// Humanoid skeleton shared by every studio character. Bone names follow the
// Mixamo convention (without the "mixamorig:" prefix), so animations from
// Mixamo-rigged files retarget by name, and a VRM humanoid map is provided
// for VRM/VRoid models. Units: metres, T-pose, +Y up, character faces +Z.
import { Bone, Skeleton, Vector3 } from 'three';

// [name, parent, offset from parent (for a 1.75 m figure)]
export const HUMANOID = [
  ['Hips', null, [0, 0.95, 0]],
  ['Spine', 'Hips', [0, 0.1, 0]],
  ['Spine1', 'Spine', [0, 0.14, 0]],
  ['Spine2', 'Spine1', [0, 0.14, 0]],
  ['Neck', 'Spine2', [0, 0.14, 0]],
  ['Head', 'Neck', [0, 0.09, 0]],
  ['LeftShoulder', 'Spine2', [0.05, 0.1, 0]],
  ['LeftArm', 'LeftShoulder', [0.12, 0, 0]],
  ['LeftForeArm', 'LeftArm', [0.27, 0, 0]],
  ['LeftHand', 'LeftForeArm', [0.25, 0, 0]],
  ['RightShoulder', 'Spine2', [-0.05, 0.1, 0]],
  ['RightArm', 'RightShoulder', [-0.12, 0, 0]],
  ['RightForeArm', 'RightArm', [-0.27, 0, 0]],
  ['RightHand', 'RightForeArm', [-0.25, 0, 0]],
  ['LeftUpLeg', 'Hips', [0.09, -0.05, 0]],
  ['LeftLeg', 'LeftUpLeg', [0, -0.42, 0]],
  ['LeftFoot', 'LeftLeg', [0, -0.42, 0]],
  ['LeftToeBase', 'LeftFoot', [0, -0.06, 0.12]],
  ['RightUpLeg', 'Hips', [-0.09, -0.05, 0]],
  ['RightLeg', 'RightUpLeg', [0, -0.42, 0]],
  ['RightFoot', 'RightLeg', [0, -0.42, 0]],
  ['RightToeBase', 'RightFoot', [0, -0.06, 0.12]],
];
export const BONE_NAMES = HUMANOID.map((b) => b[0]);

export const VRM_MAP = {
  hips: 'Hips', spine: 'Spine', chest: 'Spine1', upperChest: 'Spine2', neck: 'Neck', head: 'Head',
  leftShoulder: 'LeftShoulder', leftUpperArm: 'LeftArm', leftLowerArm: 'LeftForeArm', leftHand: 'LeftHand',
  rightShoulder: 'RightShoulder', rightUpperArm: 'RightArm', rightLowerArm: 'RightForeArm', rightHand: 'RightHand',
  leftUpperLeg: 'LeftUpLeg', leftLowerLeg: 'LeftLeg', leftFoot: 'LeftFoot', leftToes: 'LeftToeBase',
  rightUpperLeg: 'RightUpLeg', rightLowerLeg: 'RightLeg', rightFoot: 'RightFoot', rightToes: 'RightToeBase',
};

// strip known rig prefixes ("mixamorig:Hips", "mixamorig1:Hips", "Armature|Hips") to our names
export function canonicalBoneName(name) {
  const n = name.replace(/^mixamorig\d*[:_]?/i, '').replace(/^.*[|]/, '');
  if (BONE_NAMES.includes(n)) return n;
  for (const [vrm, ours] of Object.entries(VRM_MAP)) if (vrm.toLowerCase() === n.toLowerCase()) return ours;
  return null;
}

// retarget an AnimationClip authored for another humanoid rig to ours (by name)
export function retargetClip(clip) {
  const c = clip.clone();
  c.tracks = c.tracks.filter((t) => {
    const i = t.name.lastIndexOf('.'); const bone = canonicalBoneName(t.name.slice(0, i));
    if (!bone) return false;
    const prop = t.name.slice(i + 1);
    if (prop === 'position' && bone !== 'Hips') return false; // keep proportions: only the root translates
    t.name = `${bone}.${prop}`; return true;
  });
  return c;
}

export function buildSkeleton({ height = 1.75 } = {}) {
  const s = height / 1.75, bones = {}, list = [];
  for (const [name, parent, off] of HUMANOID) {
    const b = new Bone(); b.name = name; b.position.set(off[0] * s, off[1] * s, off[2] * s);
    if (parent) bones[parent].add(b);
    bones[name] = b; list.push(b);
  }
  bones.Hips.updateMatrixWorld(true);
  const world = {}; for (const b of list) world[b.name] = b.getWorldPosition(new Vector3());
  return { root: bones.Hips, bones, list, skeleton: new Skeleton(list), world, index: Object.fromEntries(list.map((b, i) => [b.name, i])), scale: s };
}
