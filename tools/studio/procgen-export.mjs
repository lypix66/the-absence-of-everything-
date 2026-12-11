// Exports procedural generator output to validated, compressed .glb files —
// in the cloud, no Blender. Runs the real generators in Chromium (SwiftShader),
// bakes instances, exports with GLTFExporter (textures as JPEG ≤ 512 px,
// glow materials as KHR_materials_unlit), then compresses with gltf-transform
// (dedup, prune, weld, quantize, meshopt), validates against the asset policy
// and, with --catalog, writes src/assets/models/procgen/<id>.glb + a catalogue
// entry (licence "original": made in this repository).
//   node tools/studio/procgen-export.mjs <preset...> [--seed=7] [--out=model-out] [--catalog]
//   node tools/studio/procgen-export.mjs --list
import { createRequire } from 'module';
import { mkdirSync, writeFileSync, readFileSync } from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { Logger } from '@gltf-transform/core';
import { dedup, prune, weld, quantize, meshopt } from '@gltf-transform/functions';
import { MeshoptEncoder } from 'meshoptimizer';
import { makeIO, validateGlb } from './assets/validate.mjs';
import { upsert, sha256, writeLicenses } from './assets/catalog.mjs';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright'); const esbuild = require('esbuild');
const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const arg = (k, d) => (process.argv.find((a) => a.startsWith(`--${k}=`)) || '').split('=')[1] || d;
const seed = Number(arg('seed', 7)), toCatalog = process.argv.includes('--catalog');
const out = toCatalog ? 'src/assets/models/procgen' : arg('out', 'model-out');

// preset → generator call (runs in the page; `wb` WorldBuilder, `b` batch, `V` Vector3)
const PRESETS = {
  'building-townhouse': `wb.buildings.generate({ style: 'townhouse', roof: 'gable', x: 0, z: 0 }, b)`,
  'building-arcade': `wb.buildings.generate({ style: 'arcade', roof: 'hip', x: 0, z: 0 }, b)`,
  'building-tower': `wb.buildings.generate({ style: 'tower', roof: 'spire', x: 0, z: 0 }, b)`,
  'building-workshop': `wb.buildings.generate({ style: 'workshop', roof: 'gable-street', x: 0, z: 0 }, b)`,
  'building-palazzo': `wb.buildings.generate({ style: 'palazzo', roof: 'dome', x: 0, z: 0 }, b)`,
  'bridge-stone': `wb.bridges.generate({ a: new V(0, 0, -7), b: new V(0, 0, 7), type: 'stone' }, b)`,
  'bridge-plank': `wb.bridges.generate({ a: new V(0, 0, -6), b: new V(0, 0, 6), type: 'plank' }, b)`,
  'prop-bench': `wb.props.bench(b, { x: 0, z: 0 })`,
  'prop-lamppost': `wb.props.lampPost(b, { x: 0, z: 0 })`,
  'prop-fountain': `wb.props.fountain(b, { x: 0, z: 0 })`,
  'prop-well': `wb.props.well(b, { x: 0, z: 0 })`,
  'prop-market-stall': `wb.props.marketStall(b, { x: 0, z: 0 })`,
  'prop-statue': `wb.props.statue(b, { x: 0, z: 0 })`,
  'tree-blossom': `wb.vegetation.scatterTrees({ points: [[0, 0]], species: { blossom: 1 } }, b)`,
  'tree-cypress': `wb.vegetation.scatterTrees({ points: [[0, 0]], species: { cypress: 1 } }, b)`,
  'tree-willow': `wb.vegetation.scatterTrees({ points: [[0, 0]], species: { willow: 1 } }, b)`,
  // phase 06 generators (src/procgen/evolution)
  'tree6-monumental': `wb.trees.place(b, { family: 'monumental', x: 0, z: 0, lod: 'hi' })`,
  'tree6-willow': `wb.trees.place(b, { family: 'willow', x: 0, z: 0, lod: 'hi' })`,
  'tree6-crystal': `wb.trees.place(b, { family: 'crystal', x: 0, z: 0, lod: 'hi' })`,
  'island6': `wb.land.island(b, { x: 0, y: 0, z: 0, r: 7.5, depth: 11, seed: 5 })`,
  'arch6-temple': `wb.arch.temple(b, { x: 0, z: 0 })`,
  'arch6-pavilion': `wb.arch.pavilion(b, { x: 0, z: 0 })`,
  'arch6-observatory': `wb.arch.observatory(b, { x: 0, z: 0 })`,
  'arch6-fantasy-house': `wb.arch.fantasyHouse(b, { x: 0, z: 0 })`,
};
const PROFILE = (id) => (id.startsWith('prop-') || id.startsWith('tree-') ? 'prop' : 'procgen');
const names = process.argv.slice(2).filter((a) => !a.startsWith('--'));
if (process.argv.includes('--list') || !names.length) { console.log('presets : ' + Object.keys(PRESETS).join(', ')); process.exit(names.length ? 0 : 2); }
for (const n of names) if (!PRESETS[n]) { console.error(`preset inconnu : ${n}`); process.exit(2); }

const entry = `
import * as THREE from 'three';
import { Vector3 as V, MeshBasicMaterial } from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { GLTFExporter } from 'three/examples/jsm/exporters/GLTFExporter.js';
import { WorldBuilder } from './src/procgen/index.js';
import { bakeInstances } from './src/procgen/core/GeometryBatch.js';
const PRESETS = { ${Object.entries(PRESETS).map(([k, v]) => `${JSON.stringify(k)}: (wb, b) => ${v}`).join(',\n')} };
window.__export = async (id, seed, maxTextureSize) => {
  const wb = new WorldBuilder({ seed, quality: 'high' }); const b = wb.batch();
  PRESETS[id](wb, b);
  const g = b.build(id); bakeInstances(g); g.updateMatrixWorld(true);
  const texs = new Set(), unlit = new Map();
  g.traverse((o) => { if (!o.isMesh) return;
    if (o.material.name === 'pg-glow' || o.material.isShaderMaterial) { // emissive look → unlit vertex colours
      if (!unlit.has(o.material)) unlit.set(o.material, new MeshBasicMaterial({ vertexColors: true, name: o.material.name, transparent: o.material.transparent }));
      o.material = unlit.get(o.material); }
    for (const k of ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'aoMap', 'emissiveMap']) if (o.material[k]) texs.add(o.material[k]); });
  const t0 = performance.now();
  for (const t of texs) { while (!(t.image && t.image.complete && t.image.naturalWidth) && performance.now() - t0 < 15000) await new Promise((r) => setTimeout(r, 50)); t.userData.mimeType = 'image/jpeg'; }
  const glb = await new GLTFExporter().parseAsync(g, { binary: true, maxTextureSize });
  const bytes = new Uint8Array(glb); let bin = ''; for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
  wb.dispose(); unlit.forEach((m) => m.dispose());
  return btoa(bin);
};
// reload the COMPRESSED file exactly as the game would (GLTFLoader + meshopt) and draw a 2-view sheet
window.__preview = async (b64, size) => {
  const bin = atob(b64), u8 = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
  const loader = new GLTFLoader(); loader.setMeshoptDecoder(MeshoptDecoder);
  const gltf = await loader.parseAsync(u8.buffer, ''); const obj = gltf.scene;
  const box = new THREE.Box3().setFromObject(obj), dim = box.getSize(new THREE.Vector3()), mid = box.getCenter(new THREE.Vector3());
  const r = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true }); r.setSize(size * 2, size); r.outputColorSpace = THREE.SRGBColorSpace; r.toneMapping = THREE.ACESFilmicToneMapping;
  const scene = new THREE.Scene(); scene.background = new THREE.Color(0x1a1230);
  scene.add(new THREE.HemisphereLight(0xc8b8ff, 0x2a1438, 1.6)); const key = new THREE.DirectionalLight(0xffe2c0, 2.6); key.position.set(4, 6, 5); scene.add(key);
  scene.add(obj); const rad = Math.max(dim.length() / 2, 0.01), cam = new THREE.PerspectiveCamera(35, 1, rad / 100, rad * 50);
  r.setScissorTest(true);
  [[0.35, 0.18], [-0.9, 0.5]].forEach(([az, el], i) => { const d = rad * 3; cam.position.set(mid.x + Math.sin(az) * Math.cos(el) * d, mid.y + Math.sin(el) * d, mid.z + Math.cos(az) * Math.cos(el) * d); cam.lookAt(mid);
    r.setViewport(i * size, 0, size, size); r.setScissor(i * size, 0, size, size); r.render(scene, cam); });
  const png = r.domElement.toDataURL('image/png'); r.dispose(); return png;
};`;

const bundle = await esbuild.build({ stdin: { contents: entry, resolveDir: repo, loader: 'js' }, bundle: true, write: false, format: 'iife', logLevel: 'error', loader: { '.jpg': 'dataurl' } });
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await browser.newPage(); const errors = [];
page.on('pageerror', (e) => errors.push(e.message)); page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
await page.setContent('<html><body></body></html>'); await page.addScriptTag({ content: bundle.outputFiles[0].text });
mkdirSync(out, { recursive: true }); mkdirSync('model-out', { recursive: true });
const io = (await makeIO()).registerDependencies({ 'meshopt.encoder': MeshoptEncoder });
let failed = 0;
for (const id of names) {
  const raw = Buffer.from(await page.evaluate(([id, seed]) => window.__export(id, seed, 512), [id, seed]), 'base64');
  const doc = await io.readBinary(new Uint8Array(raw)); doc.setLogger(new Logger(Logger.Verbosity.WARN));
  await doc.transform(dedup(), prune(), weld(), quantize(), meshopt({ encoder: MeshoptEncoder, level: 'medium' }));
  const file = path.join(out, `${id}.glb`); writeFileSync(file, await io.writeBinary(doc));
  const e = toCatalog ? {
    id: `procgen-${id}`, name: `${id} (procédural)`, source: 'ABSOLUTE STUDIO AI — générateurs src/procgen', sourceUrl: 'src/procgen', author: 'ce dépôt (génération procédurale)',
    license: 'original', licenseUrl: null, licenseEvidence: 'généré par tools/studio/procgen-export.mjs à partir du code du dépôt ; textures : jeux Poly Haven / ambientCG CC0 du catalogue',
    retrieved: new Date().toISOString().slice(0, 10), importedWith: 'tools/studio/procgen-export.mjs', generator: { preset: id, seed, call: PRESETS[id] },
    type: 'model', profile: PROFILE(id), file,
  } : undefined;
  const r = await validateGlb(file, { profile: PROFILE(id), entry: e ? { ...e, sha256: sha256(file) } : undefined });
  if (e && r.ok) upsert({ ...e, sha256: sha256(file), processed: { ...r.info, compression: 'EXT_meshopt_compression + KHR_mesh_quantization' } });
  console.log(`${r.ok ? '✓' : '✗'} ${id}: ${r.info.triangles} tri, ${r.info.materials} matériaux, ${(r.info.bytes / 1024).toFixed(0)} Ko (brut ${(raw.length / 1024).toFixed(0)} Ko), ${r.info.size?.join(' × ')} m, textures ${r.info.textures.join(', ') || '—'}${r.ok ? '' : '\n   ' + r.errors.join('\n   ')}`);
  if (!r.ok) failed++;
  const png = await page.evaluate(([b, s]) => window.__preview(b, s), [readFileSync(file).toString('base64'), 384]);
  writeFileSync(path.join(toCatalog ? 'model-out' : out, `${id}.png`), Buffer.from(png.split(',')[1], 'base64'));
}
if (toCatalog) writeLicenses(out, 'Modèles procéduraux exportés (licence : original)');
await browser.close();
if (errors.length) { errors.forEach((e) => console.log('! ' + e)); }
process.exit(failed || errors.length ? 1 : 0);
