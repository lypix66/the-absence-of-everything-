// Syntax and import gate: bundles the game entry with esbuild (no output) so a
// syntax error, a missing import or a typo in an export name fails fast, then
// checks every tool script parses. Usage: node tools/studio/check-syntax.mjs
import { build } from 'esbuild';
import { readdirSync } from 'fs';
import { execFileSync } from 'child_process';
const r = await build({ entryPoints: ['src/main.js'], bundle: true, write: false, logLevel: 'silent', loader: { '.jpg': 'dataurl' } })
  .catch((e) => { e.errors.forEach((m) => console.log(`✗ ${m.location?.file}:${m.location?.line}: ${m.text}`)); process.exit(1); });
r.warnings.forEach((w) => console.log(`! ${w.location?.file}:${w.location?.line}: ${w.text}`));
// studio production sandbox (phase 03): every production module is reachable from it
await build({ entryPoints: ['src/production/sandbox/studio.js'], bundle: true, write: false, logLevel: 'silent', loader: { '.jpg': 'dataurl', '.glb': 'binary' } })
  .catch((e) => { e.errors.forEach((m) => console.log(`✗ ${m.location?.file}:${m.location?.line}: ${m.text}`)); process.exit(1); });
let n = 0;
for (const dir of ['tools', 'tools/studio', 'tools/studio/assets', '.claude/hooks', 'tests/browser']) for (const f of readdirSync(dir)) if (/\.(mjs|cjs|js)$/.test(f)) {
  try { execFileSync('node', ['--check', `${dir}/${f}`], { stdio: 'pipe' }); n++; } catch (e) { console.log(`✗ ${dir}/${f}: ${e.stderr}`); process.exit(1); }
}
console.log(`check-syntax: OK (jeu et bac à sable studio empaquetés, ${n} scripts outils)`);
