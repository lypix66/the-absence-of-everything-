// Procedural characters: a skinned body bound to the humanoid skeleton
// (automatic weights: inverse-distance to bone segments, 4 influences) and a
// face mesh with morph targets (eyelids, brows, mouth) for expressions,
// blinking and lip-sync. Two silhouettes in the city's vocabulary:
//   'robed'   robed figure with a pale ceramic mask and a hood (inhabitants)
//   'plain'   long coat, visible legs (travellers, guides)
// The result is a standard three.js SkinnedMesh pair: it exports to glTF
// (bones, weights, morph targets, clips) and accepts Mixamo/VRM clips through
// retargetClip() (Skeleton.js).
import {
  Group, SkinnedMesh, MeshStandardMaterial, MeshBasicMaterial, CapsuleGeometry, SphereGeometry, CylinderGeometry, BoxGeometry, LatheGeometry,
  Vector2, Vector3, Float32BufferAttribute, Uint16BufferAttribute, Color, Matrix4, Quaternion, Euler,
} from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { buildSkeleton } from './Skeleton.js';
import { buildMask, buildOutfit } from './Wardrobe.js';

export const MORPHS = ['blink_L', 'blink_R', 'eyeWide', 'browUp', 'browDown', 'browSad', 'smile', 'frown', 'mouthOpen', 'mouthRound', 'mouthWide'];

const _v = new Vector3(), _a = new Vector3(), _b = new Vector3();

function prep(g, color) {
  if (g.attributes.uv) g.deleteAttribute('uv');
  if (!g.index) { const n = g.attributes.position.count, idx = new Uint16Array(n); for (let i = 0; i < n; i++) idx[i] = i; g.setIndex([...idx]); }
  if (color === null && g.attributes.color) return g; // already painted (phase 06 wardrobe)
  const c = new Color(color), n = g.attributes.position.count, a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) a.set([c.r, c.g, c.b], i * 3);
  g.setAttribute('color', new Float32BufferAttribute(a, 3));
  return g;
}
const place = (g, x, y, z, rx = 0, ry = 0, rz = 0) => g.applyMatrix4(new Matrix4().compose(new Vector3(x, y, z), new Quaternion().setFromEuler(new Euler(rx, ry, rz)), new Vector3(1, 1, 1)));
const lathe = (pts, seg = 16) => new LatheGeometry(pts.map(([r, y]) => new Vector2(Math.max(0.001, r), y)), seg);

// capsule from world point a to world point b
function limb(a, b, r, color, seg = 8) {
  const len = a.distanceTo(b);
  const g = new CapsuleGeometry(r, Math.max(0.001, len - r * 0.5), 3, seg);
  const q = new Quaternion().setFromUnitVectors(new Vector3(0, 1, 0), _v.copy(b).sub(a).normalize());
  g.applyMatrix4(new Matrix4().compose(_a.copy(a).add(b).multiplyScalar(0.5), q, new Vector3(1, 1, 1)));
  return prep(g, color);
}

// automatic skinning: weights from the distance to each candidate bone segment
function skin(geo, rig, candidates, { falloff = 4 } = {}) {
  const segs = candidates.map((name) => {
    const b = rig.bones[name], start = rig.world[name];
    const child = b.children.find((c) => c.isBone);
    const end = child ? rig.world[child.name] : start.clone().add(LEAF[name] ? new Vector3(...LEAF[name]).multiplyScalar(rig.scale) : new Vector3(0, 0.1, 0));
    return { i: rig.index[name], a: start, b: end };
  });
  const p = geo.attributes.position, n = p.count, si = new Uint16Array(n * 4), sw = new Float32Array(n * 4);
  for (let v = 0; v < n; v++) {
    _v.fromBufferAttribute(p, v);
    const ws = segs.map((s) => {
      _a.copy(s.b).sub(s.a); const l2 = _a.lengthSq();
      const t = l2 > 0 ? Math.max(0, Math.min(1, _b.copy(_v).sub(s.a).dot(_a) / l2)) : 0;
      const d = _b.copy(s.a).addScaledVector(_a, t).distanceTo(_v);
      return [s.i, 1 / Math.pow(d + 0.02, falloff)];
    }).sort((x, y) => y[1] - x[1]).slice(0, 4);
    const tot = ws.reduce((a, w) => a + w[1], 0);
    for (let k = 0; k < 4; k++) { si[v * 4 + k] = ws[k] ? ws[k][0] : 0; sw[v * 4 + k] = ws[k] ? ws[k][1] / tot : 0; }
  }
  geo.setAttribute('skinIndex', new Uint16BufferAttribute(si, 4));
  geo.setAttribute('skinWeight', new Float32BufferAttribute(sw, 4));
  return geo;
}
const LEAF = { Head: [0, 0.22, 0], LeftHand: [0.09, 0, 0], RightHand: [-0.09, 0, 0], LeftToeBase: [0, 0, 0.06], RightToeBase: [0, 0, 0.06] };

export const LOOKS = {
  inhabitant: { style: 'robed', robe: 0x8a6ab0, trim: 0xf2e6d8, skin: 0xe8dcd0, mask: 0xf4ece4, eyes: 0x1a1030, accent: 0xffb347 },
  traveller: { style: 'plain', robe: 0x3a5a6a, trim: 0xd8c0a8, skin: 0xd8b8a0, mask: 0xf0e4d8, eyes: 0x0a0a1a, accent: 0x40e0ff },
  // phase 06 looks: varied masks and layered outfits (lab first, ?world=lab zone D)
  lampkeeper: { style: 'robed', robe: 0x3f2f7b, trim: 0xf0a56f, skin: 0xe8dcd0, mask: 0xf4ece4, eyes: 0x1a1030, accent: 0xf0a56f,
    mask6: { shape: 'oval', motif: 'tears', motifColor: 0x0b8fa3, cracks: 2, glow: 0xf0a56f, deco: 'crown', seed: 3 },
    outfit6: { mantle: 0x223a5a, hem: 0xf0a56f, sash: 0xaf3db6, accessory: 'lantern', glow: 0xf0a56f } },
  gardener: { style: 'robed', robe: 0x2e6a64, trim: 0xe8dcc8, skin: 0xd8b8a0, mask: 0xe8dcc8, eyes: 0x200a20, accent: 0xaf3db6,
    mask6: { shape: 'round', motif: 'dots', motifColor: 0xaf3db6, cracks: 0, glow: 0, deco: 'flower', decoColor: 0xff8ac8, seed: 5 },
    outfit6: { mantle: 0, hem: 0xe8dcc8, sash: 0xf0a56f, accessory: 'satchel' } },
  astronomer: { style: 'plain', robe: 0x223a5a, trim: 0xd8c0a8, skin: 0xd8b8a0, mask: 0xd0d8f0, eyes: 0x0a0a1a, accent: 0x0b8fa3,
    mask6: { shape: 'long', motif: 'half', motifColor: 0x3f2f7b, cracks: 3, glow: 0x40e0ff, deco: 'beads', decoColor: 0x0b8fa3, seed: 9 },
    outfit6: { mantle: 0x3f2f7b, hem: 0, sash: 0, accessory: 'staff', glow: 0x40e0ff } },
  keeper: { style: 'robed', robe: 0x2e6a64, trim: 0xffb347, skin: 0xe8dcd0, mask: 0xfff4e8, eyes: 0x200a20, accent: 0xff7ac0 },
};

export function createCharacter({ look = 'inhabitant', height = 1.75, name = 'character' } = {}) {
  const L = typeof look === 'string' ? LOOKS[look] : look;
  const rig = buildSkeleton({ height });
  const W = rig.world, s = rig.scale;
  const parts = [];
  const add = (geo, candidates) => parts.push(skin(geo, rig, candidates));
  const spine = ['Hips', 'Spine', 'Spine1', 'Spine2', 'Neck'];

  // torso
  add(prep(lathe([[0.15, 0], [0.17, 0.1], [0.15, 0.2], [0.17, 0.34], [0.19, 0.44], [0.13, 0.52], [0.05, 0.56]].map(([r, y]) => [r * s, y * s]), 16).translate(0, W.Hips.y - 0.04 * s, 0), L.robe), spine);
  add(limb(W.Neck, W.Head, 0.045 * s, L.skin), ['Neck', 'Head', 'Spine2']);
  for (const side of ['Left', 'Right']) {
    const sh = W[`${side}Arm`], el = W[`${side}ForeArm`], wr = W[`${side}Hand`];
    add(limb(W[`${side}Shoulder`].clone().setY(sh.y), sh, 0.06 * s, L.robe), [`${side}Shoulder`, `${side}Arm`, 'Spine2']);
    add(limb(sh, el, 0.055 * s, L.robe), [`${side}Arm`, `${side}ForeArm`, `${side}Shoulder`]);
    add(limb(el, wr, 0.05 * s, L.style === 'robed' ? L.robe : L.trim), [`${side}ForeArm`, `${side}Arm`, `${side}Hand`]);
    // wide sleeve cuff for robed figures
    if (L.style === 'robed') { const g = prep(new CylinderGeometry(0.075 * s, 0.1 * s, 0.12 * s, 10, 1, true), L.trim); place(g, (el.x + wr.x) / 2 + Math.sign(wr.x) * 0.06 * s, wr.y, wr.z, 0, 0, Math.PI / 2); add(g, [`${side}ForeArm`, `${side}Hand`]); }
    const hand = prep(new SphereGeometry(0.05 * s, 8, 6).scale(1.3, 0.6, 1), L.skin); place(hand, wr.x + Math.sign(wr.x) * 0.05 * s, wr.y, wr.z); add(hand, [`${side}Hand`, `${side}ForeArm`]);
    const hip = W[`${side}UpLeg`], kn = W[`${side}Leg`], an = W[`${side}Foot`], toe = W[`${side}ToeBase`];
    add(limb(hip, kn, 0.075 * s, L.style === 'robed' ? L.robe : 0x2a2a3a), [`${side}UpLeg`, `${side}Leg`, 'Hips']);
    add(limb(kn, an, 0.06 * s, L.style === 'robed' ? L.robe : 0x2a2a3a), [`${side}Leg`, `${side}UpLeg`, `${side}Foot`]);
    const foot = prep(new BoxGeometry(0.1 * s, 0.07 * s, 0.24 * s), 0x3a2a2a); place(foot, an.x, an.y - 0.05 * s, an.z + 0.06 * s); add(foot, [`${side}Foot`, `${side}ToeBase`, `${side}Leg`]);
    void toe;
  }
  if (L.style === 'robed') {
    // robe skirt: weighted to hips and both legs so it follows the stride
    const robe = prep(lathe([[0.31, 0.08], [0.27, 0.3], [0.21, 0.6], [0.17, 0.85], [0.155, 0.98]].map(([r, y]) => [r * s, y * s]), 20), L.robe);
    add(robe, ['Hips', 'LeftUpLeg', 'RightUpLeg', 'LeftLeg', 'RightLeg']);
    const belt = prep(new CylinderGeometry(0.165 * s, 0.17 * s, 0.05 * s, 18), L.accent); place(belt, 0, W.Hips.y + 0.03 * s, 0); add(belt, ['Hips', 'Spine']);
    // with a v2 mask the hood is thrown back so it frames the mask instead of hiding its eyes
    const hood = prep(new SphereGeometry(0.15 * s, 14, 10, 0, Math.PI * 2, 0, Math.PI * (L.mask6 ? 0.55 : 0.62)).scale(1, 1.08, 1.05), L.robe); place(hood, 0, W.Head.y + 0.1 * s, (L.mask6 ? -0.05 : -0.025) * s, L.mask6 ? -0.8 : -0.25); add(hood, ['Head', 'Neck']);
  } else {
    const coat = prep(lathe([[0.22, 0.45], [0.19, 0.7], [0.17, 0.98]].map(([r, y]) => [r * s, y * s]), 16), L.robe);
    add(coat, ['Hips', 'LeftUpLeg', 'RightUpLeg']);
    const scarf = prep(new CylinderGeometry(0.07 * s, 0.11 * s, 0.07 * s, 14), L.accent); place(scarf, 0, W.Neck.y, 0); add(scarf, ['Neck', 'Spine2']);
  }
  // phase 06 outfit (opt-in): mantle, hem, sash, accessory — skinned with the body
  const accentParts = [];
  if (L.outfit6) { const o = buildOutfit(rig, L, L.outfit6); for (const pc of o.pieces) add(pc.geo, pc.bones); for (const a of o.accent) accentParts.push(skin(a.geo, rig, a.bones)); }
  const bodyGeo = mergeGeometries(parts.map((g) => { for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'color', 'skinIndex', 'skinWeight'].includes(k)) g.deleteAttribute(k); return g; }), false);
  for (const g of parts) g.dispose();

  const face = buildFace(rig, L);
  const matBody = new MeshStandardMaterial({ vertexColors: true, roughness: 0.75, metalness: 0.02, name: `${name}-body` });
  const matFace = new MeshStandardMaterial({ vertexColors: true, roughness: 0.35, metalness: 0.05, name: `${name}-face` });
  const body = new SkinnedMesh(bodyGeo, matBody); body.name = `${name}-body`;
  const faceMesh = new SkinnedMesh(face.geometry, matFace); faceMesh.name = `${name}-face`;
  faceMesh.morphTargetDictionary = Object.fromEntries(MORPHS.map((m, i) => [m, i]));
  faceMesh.morphTargetInfluences = MORPHS.map(() => 0);
  const group = new Group(); group.name = name;
  group.add(rig.root); group.add(body); group.add(faceMesh);
  body.bind(rig.skeleton); faceMesh.bind(rig.skeleton);
  body.frustumCulled = faceMesh.frustumCulled = false; // skinned bounds move with the animation
  // glowing details (kintsugi seams, eye light, lantern flame, clasps): unlit, read through the bloom
  let accent = null;
  for (const g of face.accent) accentParts.push(skin(g, rig, ['Head']));
  if (accentParts.length) {
    const ag = mergeGeometries(accentParts.map((g) => { for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'color', 'skinIndex', 'skinWeight'].includes(k)) g.deleteAttribute(k); if (!g.index) { const n = g.attributes.position.count; g.setIndex([...Array(n).keys()]); } return g; }), false);
    accentParts.forEach((g) => g.dispose());
    accent = new SkinnedMesh(ag, new MeshBasicMaterial({ vertexColors: true, toneMapped: false, name: `${name}-accent` })); accent.name = `${name}-accent`;
    group.add(accent); accent.bind(rig.skeleton); accent.frustumCulled = false;
  }
  return { group, body, face: faceMesh, accent, rig, look: L, height, eyes: face.eyes };
}

// mask + eyes + brows + mouth, all bound to Head; morph targets move parts of it
function buildFace(rig, L) {
  const s = rig.scale, hc = rig.world.Head.clone().add(new Vector3(0, 0.1 * s, 0));
  const pieces = [], ranges = {};
  let count = 0;
  const push = (key, g) => { ranges[key] = [count, count + g.attributes.position.count]; count += g.attributes.position.count; pieces.push(g); };
  const fz = hc.z + (L.mask6 ? 0.106 : 0.115) * s; // front of the mask (the v2 mask has eye sockets)
  let accent = [];
  if (L.mask6) { // phase 06 ceramic mask: shape, relief, motif, kintsugi, inner light, decoration
    const m = buildMask(hc, s, L.mask6, L.mask); push('mask', prep(m.mask, null)); m.deco.forEach((g, i) => push('deco' + i, prep(g, null))); accent = m.accent;
  } else push('mask', prep(new SphereGeometry(0.105 * s, 20, 16).scale(1, 1.22, 1.08).translate(hc.x, hc.y, hc.z), L.mask));
  for (const [side, x] of [['L', 0.04], ['R', -0.04]]) {
    push(`eye${side}`, prep(new SphereGeometry(0.024 * s, 12, 8).scale(1, 0.62, 0.35).translate(hc.x + x * s, hc.y + 0.025 * s, fz - 0.002 * s), L.eyes));
    push(`brow${side}`, prep(new BoxGeometry(0.045 * s, 0.008 * s, 0.01 * s).translate(hc.x + x * s, hc.y + 0.06 * s, fz - 0.006 * s), L.eyes));
  }
  push('mouth', prep(new SphereGeometry(0.028 * s, 12, 8).scale(1, 0.18, 0.3).translate(hc.x, hc.y - 0.06 * s, fz - 0.012 * s), L.eyes));
  const geo = mergeGeometries(pieces.map((g) => { if (g.attributes.uv) g.deleteAttribute('uv'); return g; }), false);
  pieces.forEach((g) => g.dispose());
  skin(geo, rig, ['Head']);
  const base = geo.attributes.position.array;
  const morph = (fn) => { const a = new Float32Array(base); fn(a); return new Float32BufferAttribute(a, 3); };
  const each = (a, key, f) => { const [i0, i1] = ranges[key]; for (let i = i0; i < i1; i++) f(a, i * 3); };
  const centre = (key) => { const [i0, i1] = ranges[key]; const c = [0, 0, 0]; for (let i = i0; i < i1; i++) for (let k = 0; k < 3; k++) c[k] += base[i * 3 + k] / (i1 - i0); return c; };
  const scaleY = (a, key, k, dy = 0) => { const c = centre(key); each(a, key, (a, j) => { a[j + 1] = c[1] + (a[j + 1] - c[1]) * k + dy; }); };
  const scaleXY = (a, key, kx, ky) => { const c = centre(key); each(a, key, (a, j) => { a[j] = c[0] + (a[j] - c[0]) * kx; a[j + 1] = c[1] + (a[j + 1] - c[1]) * ky; }); };
  const curve = (a, key, amt) => { const c = centre(key), w = 0.028 * s; each(a, key, (a, j) => { const u = (a[j] - c[0]) / w; a[j + 1] += amt * s * (u * u); }); };
  const tilt = (a, key, amt, inner) => { const c = centre(key); each(a, key, (a, j) => { const u = (a[j] - c[0]) * Math.sign(inner - c[0]); a[j + 1] += amt * u * 1.0; }); };
  const targets = {
    blink_L: morph((a) => scaleY(a, 'eyeL', 0.08, -0.004 * s)),
    blink_R: morph((a) => scaleY(a, 'eyeR', 0.08, -0.004 * s)),
    eyeWide: morph((a) => { scaleXY(a, 'eyeL', 1.2, 1.55); scaleXY(a, 'eyeR', 1.2, 1.55); }),
    browUp: morph((a) => { scaleY(a, 'browL', 1, 0.014 * s); scaleY(a, 'browR', 1, 0.014 * s); }),
    browDown: morph((a) => { scaleY(a, 'browL', 1, -0.01 * s); scaleY(a, 'browR', 1, -0.01 * s); tilt(a, 'browL', -0.25, hc.x); tilt(a, 'browR', -0.25, hc.x); }),
    browSad: morph((a) => { tilt(a, 'browL', 0.35, hc.x); tilt(a, 'browR', 0.35, hc.x); }),
    smile: morph((a) => { curve(a, 'mouth', 0.018); scaleXY(a, 'mouth', 1.15, 1); }),
    frown: morph((a) => curve(a, 'mouth', -0.014)),
    mouthOpen: morph((a) => scaleY(a, 'mouth', 4.2, -0.004 * s)),
    mouthRound: morph((a) => scaleXY(a, 'mouth', 0.6, 3.4)),
    mouthWide: morph((a) => scaleXY(a, 'mouth', 1.35, 1.8)),
  };
  geo.morphAttributes.position = MORPHS.map((m) => { const t = targets[m]; t.name = m; return t; });
  return { geometry: geo, eyes: { L: centre('eyeL'), R: centre('eyeR') }, accent };
}
