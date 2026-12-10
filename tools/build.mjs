// Bundles the game into dist/ (game.js + index.html). Usage: node tools/build.mjs [--dev]
import { build } from 'esbuild';
import { copyFileSync, mkdirSync } from 'fs';
const dev = process.argv.includes('--dev');
mkdirSync('dist', { recursive: true });
await build({
  entryPoints: ['src/main.js'], bundle: true, format: 'iife', outfile: 'dist/game.js',
  minify: !dev, sourcemap: dev ? 'inline' : false, target: ['es2020'], legalComments: 'none', loader: { '.jpg': 'dataurl' },
});
copyFileSync('src/index.html', 'dist/index.html');
console.log('built dist/');
