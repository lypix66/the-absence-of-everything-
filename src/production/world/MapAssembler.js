// Assembles a complete map (city quarter, garden, nature, dimension pieces)
// from a MapSpec with the phase-02 generators, and returns everything the
// other departments need: render group, collision world (compatible with the
// game's Player), height function, spawns, zones, light emitters, building
// footprints and door positions (navigation, NPC destinations).
// The game's own chapters are NOT built with this: it is the studio tool used
// for new maps, prototypes and tests (integration is a validated step).
import { Group, Vector3, Matrix4 } from 'three';
import { WorldBuilder } from '../../procgen/index.js';
import { box } from '../../procgen/core/geometry.js';
import { CollisionWorld } from './CollisionWorld.js';
import { validateMap, zoneAt } from './MapSpec.js';
import { DIMENSIONS } from './Dimensions.js';

export async function assembleMap(spec, { quality = 'medium', catalog = null, lighting = true, sky = true } = {}) {
  const v = validateMap(spec, { dimensions: DIMENSIONS });
  if (!v.ok) throw new Error('MapSpec invalide : ' + v.errors.join(' ; '));
  const t0 = performance.now();
  const wb = new WorldBuilder({ seed: spec.seed ?? 1, quality, catalog });
  const group = new Group(); group.name = `map:${spec.id}`;
  const col = new CollisionWorld({ floor: spec.floor ?? -Infinity, killY: spec.killY ?? -60 });
  const emitters = [], buildings = [], doors = [], floors = [];
  const b = wb.batch();
  const dim = DIMENSIONS[spec.dimension || 'threshold-dusk'];

  // ground: terrain flattened under every built district so paving sits on it
  let heightAt = () => 0;
  if (spec.terrain) {
    const flat = [];
    for (const d of spec.districts) {
      if (d.type === 'street') for (let i = 0; i < d.path.length; i++) {
        const [ax, az] = d.path[i], [bx, bz] = d.path[Math.min(i + 1, d.path.length - 1)], n = Math.max(1, Math.ceil(Math.hypot(bx - ax, bz - az) / 4));
        for (let k = 0; k <= n; k++) flat.push({ x: ax + (bx - ax) * k / n, z: az + (bz - az) * k / n, r: (d.width ?? 6) / 2 + 13, h: -0.08, fade: 4 });
      }
      if (d.type === 'plaza' || d.type === 'garden') flat.push({ x: d.x, z: d.z, r: Math.hypot(d.w ?? 12, d.d ?? 12) / 2 + 1, h: -0.08, fade: 5 });
    }
    const T = spec.terrain;
    heightAt = wb.terrain.terrain({ size: T.size ?? 160, res: T.res ?? 96, cx: T.cx ?? 0, cz: T.cz ?? 0, base: T.base ?? 0.3, amp: T.amp ?? 2.5, freq: T.freq ?? 0.025, seed: spec.seed ?? 1, plateaus: flat, colors: T.colors }, b).heightAt;
    const half = (T.size ?? 160) / 2, cx = T.cx ?? 0, cz = T.cz ?? 0;
    col.addHeightfield(heightAt, { x0: cx - half, z0: cz - half, x1: cx + half, z1: cz + half }, 'terrain');
  }

  for (const d of spec.districts) {
    switch (d.type) {
      case 'street': {
        const r = wb.streets.generate({ path: d.path, width: d.width ?? 6, left: d.left ?? 3, right: d.right ?? 0, seed: d.seed ?? 1, lamps: d.lamps ?? 10, garlands: d.garlands ?? true }, b);
        emitters.push(...r.emitters);
        for (const info of r.buildings) addBuilding(info);
        // paving and sidewalks are walkable at their real heights
        const w = d.width ?? 6, sw = 1.6;
        for (let i = 0; i < d.path.length - 1; i++) {
          const [ax, az] = d.path[i], [bx, bz] = d.path[i + 1], len = Math.hypot(bx - ax, bz - az), ry = Math.atan2(bx - ax, bz - az);
          floors.push(col.addBox({ x: (ax + bx) / 2, y: 0.005, z: (az + bz) / 2, hx: w / 2, hy: 0.005, hz: len / 2 + 0.5, ry, solid: false, tag: 'street' }));
          floors.push(col.addBox({ x: (ax + bx) / 2, y: 0.075, z: (az + bz) / 2, hx: w / 2 + sw, hy: 0.075, hz: len / 2, ry, solid: false, tag: 'sidewalk' }));
        }
        break;
      }
      case 'plaza': {
        const w = d.w ?? 12, dd = d.d ?? 12;
        b.add('cobble', box(w, 0.12, dd), new Matrix4().makeTranslation(d.x, 0.0, d.z), { color: 0xe8e0f0 });
        floors.push(col.addBox({ x: d.x, y: 0.06, z: d.z, hx: w / 2, hy: 0.06, hz: dd / 2, solid: false, tag: 'plaza' }));
        for (const p of d.props || []) prop(p, 0.12);
        break;
      }
      case 'garden': {
        const r = wb.vegetation.garden({ x: d.x, z: d.z, w: d.w ?? 16, d: d.d ?? 16, ry: d.ry ?? 0, seed: d.seed ?? 71 }, b);
        emitters.push(...r.emitters);
        col.addCylinder({ x: d.x, z: d.z, r: 1.9, y0: -1, y1: 1.2, tag: 'fountain' });
        floors.push(col.addBox({ x: d.x, y: 0.05, z: d.z, hx: (d.w ?? 16) / 2, hy: 0.05, hz: (d.d ?? 16) / 2, ry: d.ry ?? 0, solid: false, tag: 'garden' }));
        break;
      }
      case 'forest':
        wb.vegetation.forest({ x: d.x, z: d.z, r: d.r ?? 14, heightAt, species: d.species, seed: d.seed ?? 61, density: d.density ?? 0.7, avoid: d.avoid ?? [] }, b);
        break;
      case 'bridge': {
        const a = new Vector3(...d.a), bb = new Vector3(...d.b);
        emitters.push(...wb.bridges.generate({ a, b: bb, width: d.width ?? 3.2, type: d.style ?? 'stone', archDepth: d.archDepth ?? 3 }, b).emitters);
        // deck height as built by BridgeGenerator (stone): base + |dy|/2 + archDepth, with a central hump
        const span = Math.hypot(bb.x - a.x, bb.z - a.z), ux = (bb.x - a.x) / span, uz = (bb.z - a.z) / span, hw = (d.width ?? 3.2) / 2;
        const base = Math.min(a.y, bb.y) + Math.abs(bb.y - a.y) / 2 + (d.archDepth ?? 3), hump = Math.min(0.8, span * 0.03);
        floors.push(col.addHeightfield((x, z) => {
          const rx = x - a.x, rz = z - a.z, t = (rx * ux + rz * uz) / span, s = Math.abs(-rx * uz + rz * ux);
          if (t < 0 || t > 1 || s > hw) return null;
          return base + hump * (1 - (2 * t - 1) ** 2);
        }, null, 'bridge'));
        break;
      }
      case 'ruins': {
        const y = heightAt(d.x, d.z) - 0.2;
        wb.environment.ruins({ x: d.x, z: d.z, y, ry: d.ry ?? 0, decay: d.decay ?? 0.5, seed: d.seed ?? 101 }, b);
        break;
      }
      case 'island': {
        const ib = wb.batch(); wb.terrain.floatingIsland({ x: 0, y: 0, z: 0, r: d.r ?? 6, depth: (d.r ?? 6) * 1.4, seed: d.seed ?? 11, trees: d.trees ?? 2 }, ib);
        const g = ib.build(`island`); g.position.set(d.x, d.y, d.z); group.add(g);
        if (d.bob !== false) wb.environment.bob(g, { phase: d.x * 0.1 });
        col.addCylinder({ x: d.x, z: d.z, r: d.r ?? 6, y0: d.y - (d.r ?? 6) * 1.4, y1: d.y - 0.6, tag: 'island' });
        floors.push(col.addHeightfield((x, z) => (Math.hypot(x - d.x, z - d.z) < (d.r ?? 6) * 0.9 ? g.position.y + 0.3 : null), null, 'island-top'));
        break;
      }
      case 'cosmic': {
        const c = wb.environment.cosmic({ x: d.x, y: d.y, z: d.z, scale: d.scale ?? 1 }); group.add(c.group); emitters.push(c.emitter);
        break;
      }
    }
  }
  group.add(b.build(`map-${spec.id}`));
  let light = null, skyGroup = null;
  if (lighting) { light = wb.lighting.rig({ preset: dim.light }); group.add(light); wb.lighting.add(emitters); }
  if (sky) { skyGroup = wb.environment.sky(dim.sky); group.add(skyGroup); }

  function addBuilding(info) {
    buildings.push({ footprint: info.footprint, door: info.door.clone(), height: info.height, style: info.params.style });
    doors.push(info.door.clone());
    const c = info.collider;
    col.addBox({ x: c.center.x, y: (info.params.y ?? 0) + info.height / 2, z: c.center.z, hx: c.w / 2, hy: info.height / 2, hz: c.d / 2, ry: c.ry, walkable: false, tag: 'building' });
  }
  function prop(p, y) {
    const o = { x: p.x, y, z: p.z, ry: p.ry ?? 0 };
    const solid = (r, h = 1.2) => col.addCylinder({ x: p.x, z: p.z, r, y0: y - 1, y1: y + h, tag: p.kind });
    switch (p.kind) {
      case 'fountain': emitters.push(...wb.props.fountain(b, { ...o, r: p.r ?? 2.2 }).emitters); solid((p.r ?? 2.2) + 0.2); break;
      case 'well': wb.props.well(b, o); solid(0.9); break;
      case 'statue': wb.props.statue(b, o); solid(0.8, 3); break;
      case 'bench': wb.props.bench(b, o); col.addBox({ x: p.x, y: y + 0.25, z: p.z, hx: 0.85, hy: 0.25, hz: 0.3, ry: o.ry, walkable: false, tag: 'bench' }); break;
      case 'lamp': emitters.push(...wb.props.lampPost(b, o).emitters); solid(0.2, 3.5); break;
      case 'stall': emitters.push(...wb.props.marketStall(b, o).emitters); col.addBox({ x: p.x, y: y + 0.5, z: p.z, hx: 1.4, hy: 0.5, hz: 0.7, ry: o.ry, walkable: false, tag: 'stall' }); break;
      case 'crate': wb.props.crate(b, o); col.addBox({ x: p.x, y: y + 0.3, z: p.z, hx: 0.32, hy: 0.3, hz: 0.32, ry: o.ry, tag: 'crate' }); break;
      case 'barrel': wb.props.barrel(b, o); solid(0.4); break;
      case 'planter': wb.props.planter(b, o); col.addBox({ x: p.x, y: y + 0.3, z: p.z, hx: 0.6, hy: 0.3, hz: 0.3, ry: o.ry, walkable: false, tag: 'planter' }); break;
      case 'pergola': wb.props.pergola(b, o); break;
    }
  }

  const map = {
    spec, group, collision: col, heightAt, emitters, buildings, doors, light, sky: skyGroup, builder: wb,
    skyMaterial: skyGroup?.children[0]?.material ?? null,
    buildMs: performance.now() - t0,
    spawn(name = 'player') { const s = spec.spawns[name]; return s ? { pos: new Vector3(s[0], s[1], s[2]), yaw: s[3] ?? 0 } : null; },
    zoneAt: (x, z) => zoneAt(spec, x, z),
    // the world object the game's Player.update() expects
    world: { groundHeight: (x, z, y) => col.groundHeight(x, z, y), collide: (x, z, y, r) => col.collide(x, z, y, r) },
    update(dt, camera) { wb.update(dt, camera); },
    dispose() { group.parent?.remove(group); wb.dispose(); },
  };
  return map;
}
