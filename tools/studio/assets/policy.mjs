// Asset rights & technical policy — single source of truth for import and validation.
export const LICENSES = {
  'CC0': { attribution: false, url: 'https://creativecommons.org/publicdomain/zero/1.0/' },
  'CC-BY-4.0': { attribution: true, url: 'https://creativecommons.org/licenses/by/4.0/' },
  'original': { attribution: false, url: null }, // made in this repository (procedural export)
};
export const REFUSED = ['CC-BY-SA', 'CC-BY-NC', 'CC-BY-ND', 'standard', 'editorial', 'unknown'];
// glTF extensions three r170 GLTFLoader decodes with what the game ships (no Draco/KTX2 decoders bundled)
export const SUPPORTED_EXTENSIONS = new Set([
  'KHR_materials_emissive_strength', 'KHR_materials_ior', 'KHR_materials_specular', 'KHR_materials_transmission', 'KHR_materials_volume',
  'KHR_materials_clearcoat', 'KHR_materials_sheen', 'KHR_materials_unlit', 'KHR_texture_transform', 'KHR_mesh_quantization',
  'EXT_meshopt_compression', 'EXT_texture_webp', 'KHR_lights_punctual', 'EXT_mesh_gpu_instancing',
]);
export const LIMITS = {
  model: { maxTriangles: 20000, maxMaterials: 6, maxTexture: 1024, maxBytes: 3 * 1024 * 1024, minSize: 0.01, maxSize: 500 },
  prop: { maxTriangles: 5000, maxMaterials: 4, maxTexture: 512, maxBytes: 1024 * 1024 },
  // procedural exports (whole buildings, bridges): more materials (one per surface type), textures capped at 512
  procgen: { maxTriangles: 40000, maxMaterials: 10, maxTexture: 512, maxBytes: 3 * 1024 * 1024 },
  texture: { maxTexture: 1024, maxBytes: 600 * 1024 },
  download: { maxBytes: 80 * 1024 * 1024 },
};
export const CATALOG = 'src/assets/catalog.json';
