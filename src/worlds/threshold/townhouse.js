// Phase 07 (D-004 step 3, the lab's zone A exterior in Chapter I): townhouses from the procedural
// BuildingGenerator (amber windows with mullions, shutters, cornices, side and back windows, roof details)
// in place of the hand-built house() of buildings.js, on the same footprint and with the same collider.
// Only the street rows that the player sees from outside use it; houses with an opening (openDoor) or a
// role in the story stay hand-built.
//   - geometry: one GeometryBatch over the vegetation's MaterialLibrary (shared materials, no new program
//     per reload);
//   - scale: floors of Chapter I (plinth + 2.85 m storeys) so roof lines and stairs keep their reading;
//   - deterministic: one seed per house from its position.
import { Group } from 'three';
import { GeometryBatch } from '../../procgen/core/GeometryBatch.js';
import { BuildingGenerator } from '../../procgen/generators/BuildingGenerator.js';
import { Rng } from '../../procgen/core/rng.js';
import { library } from './vegetation.js';

export class TownhouseRow {
  constructor(quality = 'medium') {
    this.lib = library(quality); this.cache = new Map(); this.list = [];
    this.host = { lib: this.lib, rng: new Rng(907), shared: (k, make) => { if (!this.cache.has(k)) this.cache.set(k, make()); return this.cache.get(k); } };
    this.gen = new BuildingGenerator(this.host);
    this.batch = new GeometryBatch(this.lib, null);
  }
  // same signature as house() for the fields it uses; the facade is on +z (local), like house()
  add(kit, { x, y, z, ry = 0, w = 5, d = 4.5, floors = 2, balcony = false }) {
    const bays = Math.max(2, Math.round(w / 2.5)), seed = Math.round(x * 31 + z * 17 + 1000);
    // BuildingGenerator: facade at local z = 0, depth towards -z; house(): centred, facade at +d/2
    const fx = x + Math.sin(ry) * d / 2, fz = z + Math.cos(ry) * d / 2;
    const info = this.gen.generate({
      style: 'townhouse', bays, bayW: w / bays, depth: d, floors, plinth: 0.45, groundH: 3.15, floorH: 2.85,
      balcony: balcony ? 0.7 : 0, x: fx, y, z: fz, ry, seed, sides: true, roofDetail: true, warm: true, lit: 0.55,
    }, this.batch);
    kit.solid(x, z, w + 0.4, d + 0.4, ry, y - 1, y + 40); // the collider of house() (no upper-floor overhang here)
    this.list.push({ x, z, h: info.height });
    return info;
  }
  build() { const g = this.batch.build('townhouses'); const grp = new Group(); grp.name = 'townhouses'; grp.add(g); return grp; }
}
