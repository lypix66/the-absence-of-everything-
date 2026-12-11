// Bundles the game into dist/ (game.js + index.html), the procedural demo
// (procgen.js + procgen.html) and the studio sandbox (studio.js + studio.html);
// only index.html and game.js are copied into the APK (android/app/build.gradle). Usage: node tools/build.mjs [--dev]
import { build } from 'esbuild';
import { copyFileSync, mkdirSync } from 'fs';
const dev = process.argv.includes('--dev');
mkdirSync('dist', { recursive: true });
const common = { bundle: true, format: 'iife', minify: !dev, sourcemap: dev ? 'inline' : false, target: ['es2020'], legalComments: 'none' };
await build({ ...common, entryPoints: ['src/main.js'], outfile: 'dist/game.js', loader: { '.jpg': 'dataurl' } });
copyFileSync('src/index.html', 'dist/index.html');
await build({ ...common, entryPoints: ['src/demo/procgen-demo.js'], outfile: 'dist/procgen.js', loader: { '.jpg': 'dataurl', '.glb': 'binary' } });
copyFileSync('src/demo/procgen.html', 'dist/procgen.html');
// studio production sandbox (phase 03): every department's systems together; never copied into the APK
await build({ ...common, entryPoints: ['src/production/sandbox/studio.js'], outfile: 'dist/studio.js', loader: { '.jpg': 'dataurl', '.glb': 'binary' } });
copyFileSync('src/production/sandbox/studio.html', 'dist/studio.html');
console.log('built dist/');
