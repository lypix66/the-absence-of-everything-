// Content lint for the studio production layer (phase 03): validates every map
// spec, dialogue graph, progression graph and puzzle declared in
// src/production/content/, including the protection of canonical lines.
// Usage: node tools/studio/lint-production.mjs      Exit 1 on errors.
import { readFileSync, readdirSync } from 'fs';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
import { validateMap } from '../../src/production/world/MapSpec.js';
import { DIMENSIONS } from '../../src/production/world/Dimensions.js';
import { DialogueGraph } from '../../src/production/narrative/DialogueGraph.js';
import { Progression } from '../../src/production/gameplay/Progression.js';
import { EXPRESSIONS } from '../../src/production/characters/FaceController.js';
import * as demo from '../../src/production/content/demo-content.js';

const here = dirname(fileURLToPath(import.meta.url));
const canon = Object.entries(JSON.parse(readFileSync(join(here, 'canon-lines.json'), 'utf8'))).filter(([k]) => !k.startsWith('_')).flatMap(([, v]) => v);
let errors = 0, warnings = 0;
const report = (what, r) => {
  for (const e of r.errors) { console.log(`✗ ${what} : ${e}`); errors++; }
  for (const w of r.warnings || []) { console.log(`! ${what} : ${w}`); warnings++; }
};
report(`carte ${demo.MAP.id}`, validateMap(demo.MAP, { dimensions: DIMENSIONS }));
const dir = join(here, '../../src/production/content/dialogues');
const ids = new Set();
for (const f of readdirSync(dir).filter((x) => x.endsWith('.json'))) {
  const def = JSON.parse(readFileSync(join(dir, f), 'utf8'));
  if (ids.has(def.id)) { console.log(`✗ ${f} : id ${def.id} dupliqué`); errors++; } ids.add(def.id);
  const g = new DialogueGraph(def);
  report(`dialogue ${f}`, g.validate({ canon, expressions: Object.keys(EXPRESSIONS) }));
  try { g.toSteps(); } catch (e) { console.log(`! dialogue ${f} : ${e.message}`); warnings++; }
}
report('progression', Progression.validate(demo.BEATS));
const puzzleIds = new Set(demo.PUZZLES.map((p) => p.id));
for (const b of demo.BEATS) for (const r of b.requires) if (r.startsWith('puzzle:') && !puzzleIds.has(r.slice(7))) { console.log(`✗ progression ${b.id} : énigme inconnue ${r}`); errors++; }
for (const p of demo.PUZZLES) for (const r of p.requires || []) if (!puzzleIds.has(r)) { console.log(`✗ énigme ${p.id} : prérequis inconnu ${r}`); errors++; }
console.log(`${errors ? '✗' : '✓'} contenu de production : ${errors} erreur(s), ${warnings} avertissement(s) (${ids.size} dialogue(s), ${demo.BEATS.length} étapes, ${demo.PUZZLES.length} énigmes)`);
process.exit(errors ? 1 : 0);
