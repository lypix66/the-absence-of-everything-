// Asset catalogue (src/assets/catalog.json): provenance, licence, technical
// facts and checksum of every imported or exported asset. LICENSES.md files
// for the model folder are regenerated from it.
import { readFileSync, writeFileSync, existsSync } from 'fs';
import { createHash } from 'crypto';
import { CATALOG, LICENSES } from './policy.mjs';

export function readCatalog() { return existsSync(CATALOG) ? JSON.parse(readFileSync(CATALOG, 'utf8')) : { version: 1, assets: [] }; }
export function writeCatalog(c) { c.assets.sort((a, b) => a.id.localeCompare(b.id)); writeFileSync(CATALOG, JSON.stringify(c, null, 2) + '\n'); }
export const sha256 = (file) => createHash('sha256').update(readFileSync(file)).digest('hex');
export function upsert(entry) {
  const c = readCatalog(); const i = c.assets.findIndex((a) => a.id === entry.id);
  if (i >= 0) c.assets[i] = entry; else c.assets.push(entry);
  writeCatalog(c); return c;
}
export function writeLicenses(dir, title) {
  const c = readCatalog(); const here = (f) => f.startsWith(dir + '/') && !f.slice(dir.length + 1).includes('/'); // direct children only
  const rows = c.assets.filter((a) => (a.files || [a.file]).some(here));
  const lines = [`# ${title}`, '', 'Fichier généré par les outils `tools/studio/assets/import-asset.mjs` et `tools/studio/procgen-export.mjs` depuis `src/assets/catalog.json`. Ne pas éditer à la main.', '',
    '| Fichier | Source | Auteur | Licence | Récupéré le |', '|---|---|---|---|---|'];
  for (const a of rows) for (const f of a.files || [a.file]) if (here(f))
    lines.push(`| \`${f.slice(dir.length + 1)}\` | ${/^https?:/.test(a.sourceUrl) ? `[${a.source}](${a.sourceUrl})` : `${a.source} (\`${a.sourceUrl}\`)`} | ${a.author} | ${a.license}${LICENSES[a.license]?.url ? ` ([texte](${LICENSES[a.license].url}))` : ''} | ${a.retrieved} |`);
  writeFileSync(`${dir}/LICENSES.md`, lines.join('\n') + '\n');
}
