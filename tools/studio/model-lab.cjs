// Model lab — procedural 3D modelling without Blender, entirely in the cloud.
// Builds a model from a JS module, renders a 4-view contact sheet (front, 3/4,
// side, top) and exports a binary glTF (.glb) usable by any engine.
//   node tools/studio/model-lab.cjs <model.js> [--out=dir] [--seed=1] [--size=512]
// The module: `export default function build(THREE, { seed, rand }) { return object3D }`
// It may import from 'three' and three/examples/jsm. Output: <name>.png, <name>.glb, <name>.json
const { chromium } = require('playwright');
const esbuild = require('esbuild');
const fs = require('fs'); const path = require('path');
const arg = (k, d) => (process.argv.find((a) => a.startsWith(`--${k}=`)) || '').split('=')[1] || d;
const model = process.argv[2];
if (!model || model.startsWith('--')) { console.error('usage: node tools/studio/model-lab.cjs <model.js> [--out=dir] [--seed=1] [--size=512]'); process.exit(2); }
const name = path.basename(model).replace(/\.[^.]+$/, '');
const out = arg('out', 'model-out'); const seed = Number(arg('seed', 1)); const size = Number(arg('size', 512));
fs.mkdirSync(out, { recursive: true });
const repo = path.resolve(__dirname, '../..');
const entry = `
import * as THREE from 'three';
import { GLTFExporter } from 'three/examples/jsm/exporters/GLTFExporter.js';
import build from ${JSON.stringify(path.resolve(model))};
window.__run = async ({ seed, size }) => {
  let s = seed >>> 0 || 1; const rand = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
  const obj = build(THREE, { seed, rand });
  obj.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(obj), dim = box.getSize(new THREE.Vector3()), mid = box.getCenter(new THREE.Vector3());
  let meshes = 0, tris = 0; const mats = new Set();
  obj.traverse((o) => { if (o.isMesh) { meshes++; const g = o.geometry; tris += (g.index ? g.index.count : g.attributes.position.count) / 3 * (o.isInstancedMesh ? o.count : 1); [].concat(o.material).forEach((m) => mats.add(m.uuid)); } });
  const r = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
  r.setSize(size * 2, size * 2); r.toneMapping = THREE.ACESFilmicToneMapping; r.outputColorSpace = THREE.SRGBColorSpace;
  document.body.appendChild(r.domElement);
  const scene = new THREE.Scene(); scene.background = new THREE.Color(0x120a24);
  scene.add(new THREE.HemisphereLight(0xb8a6ff, 0x2a1438, 1.4));
  const key = new THREE.DirectionalLight(0xffe2c0, 2.4); key.position.set(3, 5, 4); scene.add(key);
  const rim = new THREE.DirectionalLight(0x40e0ff, 1.6); rim.position.set(-4, 2, -3); scene.add(rim);
  const floor = new THREE.Mesh(new THREE.CircleGeometry(Math.max(dim.x, dim.z) * 1.2 + 0.5, 48), new THREE.MeshStandardMaterial({ color: 0x241638, roughness: 0.9 }));
  floor.rotation.x = -Math.PI / 2; floor.position.y = box.min.y - 0.001; scene.add(floor); scene.add(obj);
  const radius = Math.max(dim.length() * 0.5, 0.01);
  const cam = new THREE.PerspectiveCamera(35, 1, radius / 100, radius * 50);
  const views = [[0, 0.15], [Math.PI / 4, 0.35], [Math.PI / 2, 0.1], [0.001, 1.5]];
  r.setScissorTest(true);
  views.forEach(([az, el], i) => {
    const d = radius * 3.1; cam.position.set(mid.x + Math.sin(az) * Math.cos(el) * d, mid.y + Math.sin(el) * d, mid.z + Math.cos(az) * Math.cos(el) * d);
    cam.lookAt(mid); const x = (i % 2) * size, y = (1 - Math.floor(i / 2)) * size;
    r.setViewport(x, y, size, size); r.setScissor(x, y, size, size); r.render(scene, cam);
  });
  scene.remove(obj);
  const glb = await new GLTFExporter().parseAsync(obj, { binary: true });
  const bytes = new Uint8Array(glb); let bin = ''; for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
  return { png: r.domElement.toDataURL('image/png'), glb: btoa(bin), stats: { meshes, triangles: Math.round(tris), materials: mats.size, size: dim.toArray().map((v) => +v.toFixed(3)) } };
};`;
(async () => {
  const bundle = await esbuild.build({ stdin: { contents: entry, resolveDir: repo, loader: 'js' }, bundle: true, write: false, format: 'iife', logLevel: 'error', nodePaths: [path.join(repo, 'node_modules')] });
  const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const page = await browser.newPage();
  const errors = []; page.on('pageerror', (e) => errors.push(e.message)); page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  await page.setContent('<html><body style="margin:0"></body></html>');
  await page.addScriptTag({ content: bundle.outputFiles[0].text });
  const res = await page.evaluate((o) => window.__run(o), { seed, size });
  await browser.close();
  fs.writeFileSync(path.join(out, `${name}.png`), Buffer.from(res.png.split(',')[1], 'base64'));
  fs.writeFileSync(path.join(out, `${name}.glb`), Buffer.from(res.glb, 'base64'));
  fs.writeFileSync(path.join(out, `${name}.json`), JSON.stringify({ model, seed, ...res.stats }, null, 2));
  console.log(`${name}: ${res.stats.meshes} maillages, ${res.stats.triangles} triangles, ${res.stats.materials} matériaux, taille ${res.stats.size.join(' × ')} m`);
  console.log(`→ ${out}/${name}.png  ${out}/${name}.glb (${(Buffer.from(res.glb, 'base64').length / 1024).toFixed(1)} Ko)`);
  if (errors.length) { errors.forEach((e) => console.log('✗ ' + e)); process.exit(1); }
})().catch((e) => { console.error(e.message || e); process.exit(1); });
