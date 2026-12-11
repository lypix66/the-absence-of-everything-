// Procedural World Builder — facade over the independent generators.
// Usage:
//   const wb = new WorldBuilder({ seed: 7, quality: 'medium' });
//   const batch = wb.batch();
//   wb.buildings.generate({ style: 'townhouse', x: 0, z: 0 }, batch);
//   scene.add(batch.build('quartier'));
//   ... each frame: wb.update(dt, camera);   at the end: wb.dispose();
// Nothing here touches the game's scenes: integration is a separate, validated step.
import { Rng } from './core/rng.js';
import { ResourceTracker } from './core/ResourceTracker.js';
import { MaterialLibrary } from './core/MaterialLibrary.js';
import { GeometryBatch } from './core/GeometryBatch.js';
import { BuildingGenerator } from './generators/BuildingGenerator.js';
import { StreetGenerator } from './generators/StreetGenerator.js';
import { TerrainGenerator } from './generators/TerrainGenerator.js';
import { VegetationGenerator } from './generators/VegetationGenerator.js';
import { BridgeGenerator } from './generators/BridgeGenerator.js';
import { PropGenerator } from './generators/PropGenerator.js';
import { LightingGenerator } from './generators/LightingGenerator.js';
import { EnvironmentGenerator } from './generators/EnvironmentGenerator.js';
import { AssetLibrary } from './assets/AssetLibrary.js';
import { TreeGenerator } from './evolution/TreeGenerator.js';
import { FloraGenerator } from './evolution/FloraGenerator.js';
import { LandformGenerator } from './evolution/LandformGenerator.js';
import { ArchitectureKit } from './evolution/ArchitectureKit.js';

export class WorldBuilder {
  constructor({ seed = 1, quality = 'medium', lib = null, catalog = null } = {}) {
    this.seed = seed; this.quality = quality; this.rng = new Rng(seed);
    this.tracker = new ResourceTracker();
    this.ownsLib = !lib; this.lib = lib || new MaterialLibrary({ quality });
    this.sharedGeo = new Map();
    this.buildings = new BuildingGenerator(this);
    this.streets = new StreetGenerator(this);
    this.terrain = new TerrainGenerator(this);
    this.vegetation = new VegetationGenerator(this);
    this.bridges = new BridgeGenerator(this);
    this.props = new PropGenerator(this);
    this.lighting = new LightingGenerator(this);
    this.environment = new EnvironmentGenerator(this);
    this.assets = new AssetLibrary(this.tracker, catalog);
    // phase 06 (src/procgen/evolution/)
    this.trees = new TreeGenerator(this);
    this.flora = new FloraGenerator(this);
    this.land = new LandformGenerator(this);
    this.arch = new ArchitectureKit(this);
  }
  batch() { return new GeometryBatch(this.lib, this.tracker); }
  // geometry built once and reused (instancing, repeated details)
  shared(key, make) {
    if (!this.sharedGeo.has(key)) { const g = make(); this.sharedGeo.set(key, g); this.tracker.track(g); }
    return this.sharedGeo.get(key);
  }
  update(dt, camera) { this.environment.update(dt, camera); this.lighting.update(camera); }
  dispose() {
    this.tracker.dispose(); this.sharedGeo.clear();
    if (this.ownsLib) this.lib.dispose();
    this.environment.animators = []; this.lighting.emitters = []; this.lighting.pool = [];
  }
}
