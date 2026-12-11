// Map description format (pure data, validated without WebGL so it can be
// linted in CI). A map is a list of districts assembled on one terrain, plus
// spawn points, zones (ambience, dimension, triggers) and navigation bounds.
//
// {
//   id, seed, dimension: 'threshold-dusk',
//   bounds: { x0, z0, x1, z1 },                    // playable area (navigation)
//   terrain: { size, amp, base, freq, colors },     // optional ground
//   districts: [
//     { type: 'street', path: [[x,z],...], width, left, right, seed },
//     { type: 'plaza',  x, z, w, d, props: [{ kind: 'fountain'|'well'|'statue'|'bench'|'lamp'|'stall'|'crate'|'barrel', x, z, ry }] },
//     { type: 'garden', x, z, w, d, ry, seed },
//     { type: 'forest', x, z, r, density, species },
//     { type: 'bridge', a: [x,y,z], b: [x,y,z], width },
//     { type: 'ruins',  x, z, ry, decay },
//     { type: 'island', x, y, z, r },
//     { type: 'cosmic', x, y, z, scale },
//   ],
//   spawns: { player: [x, y, z, yaw], <name>: [x, y, z, yaw] },
//   zones: [{ id, x, z, r, ambience, dimension, music }],
// }
export const DISTRICT_TYPES = ['street', 'plaza', 'garden', 'forest', 'bridge', 'ruins', 'island', 'cosmic'];
export const PROP_KINDS = ['fountain', 'well', 'statue', 'bench', 'lamp', 'stall', 'crate', 'barrel', 'planter', 'pergola'];

const num = (v) => typeof v === 'number' && Number.isFinite(v);

export function validateMap(spec, { dimensions = null } = {}) {
  const errors = [], warn = [];
  const need = (cond, msg) => { if (!cond) errors.push(msg); };
  need(spec && typeof spec.id === 'string', 'id manquant');
  need(Array.isArray(spec?.districts) && spec.districts.length > 0, 'districts vide');
  const b = spec?.bounds;
  need(b && num(b.x0) && num(b.x1) && num(b.z0) && num(b.z1) && b.x1 > b.x0 && b.z1 > b.z0, 'bounds invalides');
  const inside = (x, z) => !b || (x >= b.x0 && x <= b.x1 && z >= b.z0 && z <= b.z1);
  (spec?.districts || []).forEach((d, i) => {
    const at = `districts[${i}] (${d?.type})`;
    need(DISTRICT_TYPES.includes(d?.type), `${at} : type inconnu`);
    if (d.type === 'street') {
      need(Array.isArray(d.path) && d.path.length >= 2 && d.path.every((p) => num(p[0]) && num(p[1])), `${at} : path invalide`);
      (d.path || []).forEach((p) => { if (!inside(p[0], p[1])) warn.push(`${at} : point hors limites ${p}`); });
    } else if (d.type === 'bridge') {
      need(Array.isArray(d.a) && Array.isArray(d.b) && d.a.length === 3 && d.b.length === 3, `${at} : a/b invalides`);
    } else {
      need(num(d.x) && num(d.z), `${at} : x/z manquants`);
      // aerial pieces (islands, cosmic structures) may sit outside the walkable bounds
      if (num(d.x) && !inside(d.x, d.z) && d.type !== 'cosmic' && d.type !== 'island') warn.push(`${at} : hors limites`);
    }
    if (d.type === 'plaza') (d.props || []).forEach((p, j) => need(PROP_KINDS.includes(p.kind), `${at}.props[${j}] : kind inconnu ${p.kind}`));
  });
  const sp = spec?.spawns || {};
  need(Array.isArray(sp.player) && sp.player.length >= 3, 'spawns.player manquant');
  for (const [k, v] of Object.entries(sp)) if (Array.isArray(v) && !inside(v[0], v[2])) errors.push(`spawn ${k} hors limites`);
  const ids = new Set();
  (spec?.zones || []).forEach((z, i) => {
    need(typeof z.id === 'string' && !ids.has(z.id), `zones[${i}] : id manquant ou dupliqué`); ids.add(z.id);
    need(num(z.x) && num(z.z) && num(z.r) && z.r > 0, `zones[${i}] : géométrie invalide`);
    if (dimensions && z.dimension && !dimensions[z.dimension]) errors.push(`zones[${i}] : dimension inconnue ${z.dimension}`);
  });
  if (dimensions && spec?.dimension && !dimensions[spec.dimension]) errors.push(`dimension inconnue ${spec.dimension}`);
  return { ok: errors.length === 0, errors, warnings: warn };
}

// zone lookup (first match wins; zones are listed from specific to general)
export function zoneAt(spec, x, z) { return (spec.zones || []).find((q) => Math.hypot(x - q.x, z - q.z) <= q.r) || null; }
