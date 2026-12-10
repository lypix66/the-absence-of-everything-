// Public entry of the procedural production system (src/procgen).
export { WorldBuilder } from './WorldBuilder.js';
export { Rng, poissonDisk, fbm, valueNoise } from './core/rng.js';
export { MaterialLibrary, PALETTE } from './core/MaterialLibrary.js';
export { GeometryBatch, bakeInstances, projectUV } from './core/GeometryBatch.js';
export { ResourceTracker } from './core/ResourceTracker.js';
export { STYLES, ROOFS } from './generators/BuildingGenerator.js';
export { SPECIES } from './generators/VegetationGenerator.js';
export { LIGHT_PRESETS } from './generators/LightingGenerator.js';
export { AssetLibrary } from './assets/AssetLibrary.js';
