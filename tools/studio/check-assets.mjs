// Asset licence gate: every shipped asset under src/assets/ must be listed in
// the LICENSES.md of its folder, with an accepted licence named in that file.
// Usage: node tools/studio/check-assets.mjs        Exit 1 on any unlicensed asset.
import { readdirSync, readFileSync, existsSync, statSync } from 'fs';
import { join, relative } from 'path';
import { validateCatalog } from './assets/validate.mjs';
import { readCatalog } from './assets/catalog.mjs';

const ROOT = 'src/assets';
const ACCEPTED = /\b(CC0|CC-BY 4\.0|CC BY 4\.0|domaine public|public domain|MIT|original|procédural)\b/i;
const ASSET = /\.(jpg|jpeg|png|webp|ktx2|glb|gltf|bin|ogg|mp3|wav|hdr|exr)$/i;
let bad = 0, ok = 0;

function walk(dir) {
  const entries = readdirSync(dir);
  const assets = entries.filter((e) => ASSET.test(e));
  if (assets.length) {
    const lic = join(dir, 'LICENSES.md');
    if (!existsSync(lic)) { console.log(`✗ ${relative('.', dir)}: LICENSES.md manquant (${assets.length} fichiers)`); bad += assets.length; }
    else {
      const text = readFileSync(lic, 'utf8');
      if (!ACCEPTED.test(text)) { console.log(`✗ ${lic}: aucune licence acceptée citée`); bad++; }
      for (const a of assets) {
        // a row may name the file exactly or as a family: `mossy_rock_*`
        const stem = a.replace(/\.[^.]+$/, '');
        const listed = text.includes(a) || [...text.matchAll(/`([^`]+)\*`/g)].some((m) => stem.startsWith(m[1]));
        if (listed) ok++; else { console.log(`✗ ${join(dir, a)}: absent de LICENSES.md`); bad++; }
      }
    }
  }
  for (const e of entries) { const p = join(dir, e); if (statSync(p).isDirectory()) walk(p); }
}
if (existsSync(ROOT)) walk(ROOT);
// catalogue: rights + technical validation of every catalogued asset; every model must be catalogued
const cat = readCatalog(), catalogued = new Set(cat.assets.flatMap((a) => a.files || [a.file]));
const models = (d) => readdirSync(d).flatMap((f) => (statSync(join(d, f)).isDirectory() ? models(join(d, f)) : /\.(glb|gltf)$/.test(f) ? [join(d, f)] : []));
if (existsSync('src/assets/models')) for (const f of models('src/assets/models')) if (!catalogued.has(f)) { console.log(`✗ ${f}: absent du catalogue`); bad++; }
for (const r of await validateCatalog()) if (!r.ok) { console.log(`✗ ${r.file}: ${r.errors.join(' ; ')}`); bad++; }
console.log(`catalogue: ${cat.assets.length} entrées vérifiées (droits, empreintes, limites techniques)`);
if (bad) { console.log(`\ncheck-assets: ${bad} problème(s)`); process.exit(1); }
console.log(`check-assets: OK (${ok} assets licenciés)`);
