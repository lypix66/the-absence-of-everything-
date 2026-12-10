// Narrative lint: validates every dialogue exported by a story module against
// the DialogueSystem step format, checks speakers, choice shape, subtitle length
// and the author's canonical lines (canon-lines.json).
// Usage: node tools/studio/lint-story.mjs [story.js ...]     Exit 1 on errors.
import { build } from 'esbuild';
import { readFileSync } from 'fs';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';

const here = dirname(fileURLToPath(import.meta.url));
const canon = JSON.parse(readFileSync(join(here, 'canon-lines.json'), 'utf8'));
const files = process.argv.slice(2).length ? process.argv.slice(2) : Object.keys(canon).filter((k) => !k.startsWith('_'));
const MAX = 170; // characters per subtitle line: two lines on a phone in landscape
const EXPR = new Set(['neutral', 'happy', 'sad', 'curious', 'surprised', 'perplexed', 'thoughtful', 'worried']);
let errors = 0, warnings = 0;
const AMBIENT = new Set(['PAIR_TALK']); // ambient formats that are not DialogueSystem steps

for (const file of files) {
  const out = await build({ entryPoints: [file], bundle: true, format: 'esm', write: false, platform: 'neutral', logLevel: 'silent' });
  const mod = await import('data:text/javascript;base64,' + Buffer.from(out.outputFiles[0].text).toString('base64'));
  const speakers = mod.SPEAKERS || {};
  const texts = [];
  const err = (where, msg) => { console.log(`✗ ${file} ${where}: ${msg}`); errors++; };
  const warn = (where, msg) => { console.log(`! ${file} ${where}: ${msg}`); warnings++; };
  const line = (where, t) => { texts.push(t); if (t.length > MAX) warn(where, `réplique de ${t.length} caractères (> ${MAX}), trop longue pour un sous-titre mobile`); };
  const ids = new Set();
  const walk = (steps, where) => {
    if (!Array.isArray(steps)) return err(where, 'une suite d\'étapes doit être un tableau');
    steps.forEach((s, i) => {
      const w = `${where}[${i}]`;
      if (typeof s === 'string') return line(w, s); // narration (no speaker)
      if (Array.isArray(s)) {
        const [who, text, opt] = s;
        if (!(who in speakers)) err(w, `locuteur inconnu « ${who} »`);
        if (typeof text !== 'string' || !text.trim()) err(w, 'texte vide');
        else line(w, text);
        if (opt?.expr && !EXPR.has(opt.expr)) err(w, `expression inconnue « ${opt.expr} »`);
        return;
      }
      if (s && typeof s === 'object') {
        if (s.choice) {
          if (!Array.isArray(s.choice) || s.choice.length < 2 || s.choice.length > 4) err(w, 'un choix doit proposer 2 à 4 options');
          if (s.id) { if (ids.has(s.id)) err(w, `id de choix dupliqué « ${s.id} »`); ids.add(s.id); } else warn(w, 'choix sans id (non sauvegardé)');
          s.choice.forEach((c, j) => { if (!c.text) err(`${w}.choice[${j}]`, 'option sans texte'); else line(`${w}.choice[${j}]`, c.text); if (c.then) walk(c.then, `${w}.choice[${j}]`); });
          if (s.silence) walk(s.silence, `${w}.silence`);
          return;
        }
        if ('if' in s) { if (s.then) walk(s.then, `${w}.then`); if (s.else) walk(s.else, `${w}.else`); return; }
        if (s.expr && !EXPR.has(s.expr)) err(w, `expression inconnue « ${s.expr} »`);
        const known = ['set', 'inc', 'expr', 'call', 'arg', 'wait', 'pause'];
        const extra = Object.keys(s).filter((k) => !known.includes(k));
        if (extra.length) err(w, `clé(s) inconnue(s) : ${extra.join(', ')}`);
        return;
      }
      err(w, 'étape invalide');
    });
  };
  let dialogues = 0;
  for (const [name, v] of Object.entries(mod)) {
    if (name === 'SPEAKERS' || name === 'OBJECTIVES') continue;
    if (AMBIENT.has(name)) { // exchanges between anonymous inhabitants: [[label, text], ...]
      v.forEach((ex, i) => ex.forEach(([who, t], j) => { if (!who || !t) err(`${name}[${i}][${j}]`, 'échange ambiant mal formé'); else line(`${name}[${i}][${j}]`, t); }));
      continue;
    }
    if (Array.isArray(v)) { walk(v, name); dialogues++; }
    else if (typeof v === 'string') line(name, v);
    else if (v && typeof v === 'object') for (const [k, x] of Object.entries(v)) {
      if (Array.isArray(x)) walk(x, `${name}.${k}`); else if (typeof x === 'string') line(`${name}.${k}`, x);
    }
  }
  const all = texts.join('\n');
  for (const c of canon[file] || []) if (!all.includes(c)) err('canon', `réplique imposée absente ou modifiée : « ${c} »`);
  console.log(`${file}: ${dialogues} dialogues, ${texts.length} répliques, ${(canon[file] || []).length} répliques canoniques vérifiées`);
}
console.log(`lint-story: ${errors} erreur(s), ${warnings} avertissement(s)`);
process.exit(errors ? 1 : 0);
