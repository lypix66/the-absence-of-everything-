// Asset import pipeline: source metadata → licence gate → download (checksums,
// size caps, fresh temp dir) → optimisation (textures resized, dedup/weld/prune,
// optional simplify, meshopt compression) → validation → catalogue + LICENSES.md.
//
//   node tools/studio/assets/import-asset.mjs polyhaven <asset_id> [--kind=model|texture] [--tex=512] [--profile=prop|model] [--id=name]
//   node tools/studio/assets/import-asset.mjs ambientcg <AssetId> [--tex=512]
//   node tools/studio/assets/import-asset.mjs sketchfab <uid> [--tex=512]        (needs a Sketchfab token, see AI_KNOWLEDGE/ASSETS.md)
//   node tools/studio/assets/import-asset.mjs quaternius <file.glb|.gltf|.zip> --pack-url=<quaternius.com/packs/...html> [--id=name]
//   node tools/studio/assets/import-asset.mjs manual <file> --license=CC0|CC-BY-4.0 --author=.. --source-url=.. [--attribution=..] [--id=..]
//   add --dry-run to stop after the licence check.
import { execFileSync } from 'child_process';
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, existsSync, statSync, copyFileSync, readdirSync, rmSync } from 'fs';
import { join, dirname, basename, extname, resolve } from 'path';
import { tmpdir } from 'os';
import { createHash } from 'crypto';
import { dedup, prune, weld, simplify, meshopt, quantize } from '@gltf-transform/functions';
import { MeshoptEncoder, MeshoptSimplifier } from 'meshoptimizer';
import { makeIO, validateGlb, validateImage } from './validate.mjs';
import { LICENSES, LIMITS } from './policy.mjs';
import { upsert, writeLicenses, sha256 } from './catalog.mjs';

const UA = 'Mozilla/5.0 (asset-pipeline)';
const args = process.argv.slice(2), flag = (k, d) => (args.find((a) => a.startsWith(`--${k}=`)) || '').split('=').slice(1).join('=') || d;
const [source, ref] = args.filter((a) => !a.startsWith('--'));
const TEX = Number(flag('tex', 512)), PROFILE = flag('profile', 'prop'), DRY = args.includes('--dry-run');
const today = new Date().toISOString().slice(0, 10);
const here = dirname(new URL(import.meta.url).pathname);
const fail = (m) => { console.error('✗ ' + m); process.exit(1); };
const curlJson = (url, headers = []) => JSON.parse(execFileSync('curl', ['-sSfL', '-A', UA, ...headers.flatMap((h) => ['-H', h]), url], { encoding: 'utf8', maxBuffer: 64 << 20 }));
const safeRel = (p) => { if (p.startsWith('/') || p.split(/[\\/]/).includes('..')) fail(`chemin refusé : ${p}`); return p; };
function download(url, dest, { md5, size, headers = [] } = {}) {
  if (size && size > LIMITS.download.maxBytes) fail(`${basename(dest)} trop gros (${size} octets)`);
  mkdirSync(dirname(dest), { recursive: true });
  execFileSync('curl', ['-sSfL', '-A', UA, '--max-filesize', String(LIMITS.download.maxBytes), ...headers.flatMap((h) => ['-H', h]), '-o', dest, url]);
  if (md5) { const got = createHash('md5').update(readFileSync(dest)).digest('hex'); if (got !== md5) fail(`somme md5 invalide pour ${basename(dest)}`); }
  return dest;
}
const py = (...a) => execFileSync('python3', ['-I', join(here, 'textures.py'), ...a], { encoding: 'utf8' }).trim();

// ---------------------------------------------------------------- sources: metadata + licence evidence
const SOURCES = {
  polyhaven(id) {
    const info = curlJson(`https://api.polyhaven.com/info/${id}`);
    const kind = flag('kind', info.type === 2 ? 'model' : info.type === 1 ? 'texture' : 'hdri');
    return { kind, name: info.name, author: Object.keys(info.authors || {}).join(', '), license: 'CC0', sourceUrl: `https://polyhaven.com/a/${id}`, source: 'Poly Haven',
      evidence: 'Poly Haven publie tous ses assets en CC0 (https://polyhaven.com/license) ; métadonnées de l\'API api.polyhaven.com/info', polycount: info.polycount };
  },
  ambientcg(id) {
    const d = curlJson(`https://ambientcg.com/api/v2/full_json?id=${encodeURIComponent(id)}&include=downloadData`);
    const a = d.foundAssets?.[0]; if (!a) fail(`ambientCG : asset ${id} introuvable`);
    return { kind: 'texture', name: a.displayName, author: 'ambientCG (Lennart Demes)', license: 'CC0', sourceUrl: `https://ambientcg.com/view?id=${id}`, source: 'ambientCG',
      evidence: 'ambientCG publie tous ses assets en CC0 (https://docs.ambientcg.com/license/)', asset: a };
  },
  sketchfab(uid) {
    const m = curlJson(`https://api.sketchfab.com/v3/models/${uid}`);
    const slug = m.license?.slug, map = { cc0: 'CC0', by: 'CC-BY-4.0' };
    if (!map[slug]) fail(`Sketchfab : licence « ${m.license?.label || slug || 'inconnue'} » refusée (seules CC0 et CC-BY sont acceptées)`);
    if (!m.isDownloadable) fail('Sketchfab : modèle non téléchargeable');
    const author = m.user?.displayName || m.user?.username;
    return { kind: 'model', name: m.name, author, license: map[slug], sourceUrl: m.viewerUrl, source: 'Sketchfab', evidence: `API Sketchfab : license.slug=${slug} (${m.license?.label})`,
      attribution: map[slug] === 'CC-BY-4.0' ? `« ${m.name} » par ${author} (${m.viewerUrl}), sous licence CC-BY 4.0` : undefined, polycount: m.faceCount };
  },
  quaternius(file) {
    const pack = flag('pack-url'); if (!pack || !/^https:\/\/quaternius\.com\//.test(pack)) fail('Quaternius : --pack-url=https://quaternius.com/packs/<pack>.html requis (provenance)');
    const html = execFileSync('curl', ['-sSfL', '-A', UA, pack], { encoding: 'utf8' });
    if (!/CC0/.test(html)) fail('Quaternius : la page du pack ne mentionne pas CC0 : refusé');
    return { kind: 'model', name: basename(file, extname(file)), author: 'Quaternius', license: 'CC0', sourceUrl: pack, source: 'Quaternius', evidence: `Page ${pack} : « CC0 License »`, local: file };
  },
  manual(file) {
    const license = flag('license'); if (!LICENSES[license] || license === 'original') fail(`licence « ${license} » refusée ; acceptées : CC0, CC-BY-4.0`);
    const author = flag('author'), sourceUrl = flag('source-url'); if (!author || !sourceUrl) fail('--author et --source-url sont obligatoires');
    if (license === 'CC-BY-4.0' && !flag('attribution')) fail('CC-BY : --attribution="..." obligatoire');
    return { kind: /\.(jpe?g|png)$/i.test(file) ? 'texture' : 'model', name: basename(file, extname(file)), author, license, sourceUrl, source: new URL(sourceUrl).hostname, evidence: 'déclaration manuelle vérifiée par l\'opérateur', attribution: flag('attribution'), local: file };
  },
};

// ---------------------------------------------------------------- model processing
async function processModel(gltfPath, outFile) {
  await MeshoptEncoder.ready; await MeshoptSimplifier.ready;
  const io = (await makeIO()).registerDependencies({ 'meshopt.encoder': MeshoptEncoder });
  const doc = await io.read(gltfPath);
  // textures: resize through PIL (keeps format), then back into the document
  const tmp = mkdtempSync(join(tmpdir(), 'tex-'));
  doc.getRoot().listTextures().forEach((t, i) => writeFileSync(join(tmp, `${i}${t.getMimeType() === 'image/png' ? '.png' : '.jpg'}`), t.getImage()));
  console.log('  ' + py('resize', tmp, String(TEX)));
  doc.getRoot().listTextures().forEach((t, i) => t.setImage(new Uint8Array(readFileSync(join(tmp, `${i}${t.getMimeType() === 'image/png' ? '.png' : '.jpg'}`)))));
  rmSync(tmp, { recursive: true, force: true });
  const max = LIMITS[PROFILE]?.maxTriangles ?? LIMITS.model.maxTriangles;
  let tris = 0; for (const m of doc.getRoot().listMeshes()) for (const p of m.listPrimitives()) tris += (p.getIndices()?.getCount() ?? p.getAttribute('POSITION').getCount()) / 3;
  const steps = [dedup(), prune(), weld()];
  if (tris > max) { const ratio = Math.max(0.05, (max * 0.95) / tris); console.log(`  simplification ${Math.round(tris)} → ~${Math.round(tris * ratio)} triangles`); steps.push(simplify({ simplifier: MeshoptSimplifier, ratio, error: 0.01 })); }
  steps.push(quantize(), meshopt({ encoder: MeshoptEncoder, level: 'medium' }));
  await doc.transform(...steps);
  mkdirSync(dirname(outFile), { recursive: true });
  await io.write(outFile, doc);
}

async function main() {
  if (!SOURCES[source] || !ref) fail('usage : voir l\'en-tête de tools/studio/assets/import-asset.mjs');
  const meta = SOURCES[source](ref);
  if (!LICENSES[meta.license]) fail(`licence ${meta.license} refusée`);
  console.log(`✓ licence ${meta.license} — ${meta.source} — ${meta.name} — ${meta.author}\n  preuve : ${meta.evidence}`);
  if (DRY) return;
  const id = (flag('id') || (source === 'polyhaven' || source === 'ambientcg' ? ref : meta.name)).toLowerCase().replace(/[^a-z0-9_]+/g, '_');
  const work = mkdtempSync(join(tmpdir(), `asset-${id}-`));
  const base = { id, name: meta.name, source: meta.source, sourceUrl: meta.sourceUrl, author: meta.author, license: meta.license, licenseUrl: LICENSES[meta.license].url,
    licenseEvidence: meta.evidence, attribution: meta.attribution, retrieved: today, importedWith: 'tools/studio/assets/import-asset.mjs' };

  if (meta.kind === 'model') {
    let gltfPath;
    if (source === 'polyhaven') {
      const files = curlJson(`https://api.polyhaven.com/files/${ref}`);
      const res = files.gltf['1k'] ? '1k' : Object.keys(files.gltf)[0], g = files.gltf[res].gltf;
      gltfPath = download(g.url, join(work, safeRel(basename(g.url))), { md5: g.md5, size: g.size });
      for (const [rel, f] of Object.entries(files.gltf[res].gltf.include || {})) download(f.url, join(work, safeRel(rel)), { md5: f.md5, size: f.size });
      base.original = { format: 'glTF', resolution: res, triangles: meta.polycount };
    } else if (source === 'sketchfab') {
      const token = process.env.SKETCHFAB_TOKEN || 'injected-by-proxy';
      const d = curlJson(`https://api.sketchfab.com/v3/models/${ref}/download`, [`Authorization: Token ${token}`]);
      const f = d.glb || d.gltf; if (!f) fail('Sketchfab : aucun format glTF proposé');
      const dest = download(f.url, join(work, d.glb ? 'model.glb' : 'model.zip'), { size: f.size });
      if (dest.endsWith('.zip')) { py('unzip', dest, join(work, 'x')); gltfPath = findGltf(join(work, 'x')); } else gltfPath = dest;
      base.original = { format: d.glb ? 'GLB' : 'glTF', triangles: meta.polycount };
    } else {
      const src = resolve(meta.local); if (!existsSync(src)) fail(`fichier introuvable : ${src}`);
      if (src.endsWith('.zip')) { py('unzip', src, join(work, 'x')); gltfPath = findGltf(join(work, 'x')); } else gltfPath = src;
      base.original = { format: extname(src).slice(1).toUpperCase() };
    }
    const out = `src/assets/models/${id}.glb`;
    await processModel(gltfPath, out);
    const r = await validateGlb(out, { profile: PROFILE });
    r.errors.forEach((e) => console.log('   - ' + e));
    if (!r.ok) { rmSync(out); fail('validation technique échouée : asset non intégré'); }
    upsert({ ...base, type: 'model', profile: PROFILE, file: out, sha256: sha256(out), processed: { ...r.info, textureMax: TEX, compression: 'EXT_meshopt_compression + KHR_mesh_quantization' } });
    writeLicenses('src/assets/models', 'Modèles 3D');
    console.log(`✓ ${out} — ${r.info.triangles} triangles, ${r.info.materials} matériaux, ${(r.info.bytes / 1024).toFixed(0)} Ko, ${r.info.size?.join(' × ')} m`);
  } else if (meta.kind === 'texture') {
    let maps = {};
    if (source === 'polyhaven') {
      const files = curlJson(`https://api.polyhaven.com/files/${ref}`);
      for (const [k, key] of [['color', 'Diffuse'], ['normal', 'nor_gl'], ['rough', 'Rough'], ['ao', 'AO']]) {
        const f = files[key]?.['1k']?.jpg || files[key]?.['1k']?.png; if (f) maps[k] = download(f.url, join(work, `${k}${extname(f.url)}`), { md5: f.md5, size: f.size });
      }
    } else if (source === 'ambientcg') {
      const dl = meta.asset.downloadFolders.default.downloadFiletypeCategories.zip.downloads.find((x) => x.attribute === '1K-JPG');
      if (!dl) fail('ambientCG : pas de version 1K-JPG');
      const z = download(dl.downloadLink, join(work, 'a.zip'), { size: dl.size }); py('unzip', z, join(work, 'x'));
      const all = readdirSync(join(work, 'x'));
      const find = (re) => { const f = all.find((n) => re.test(n)); return f ? join(work, 'x', f) : undefined; };
      maps = { color: find(/_Color\.jpg$/i), normal: find(/_NormalGL\.jpg$/i), rough: find(/_Roughness\.jpg$/i), ao: find(/_AmbientOcclusion\.jpg$/i), metal: find(/_Metalness\.jpg$/i) };
    } else fail('textures : sources polyhaven, ambientcg ou manual uniquement');
    if (!maps.color) fail('carte de couleur introuvable');
    const outBase = `src/assets/textures/${id}`;
    console.log('  ' + py('pack', outBase, String(TEX), maps.color, maps.normal || '-', maps.rough || '-', maps.ao || '-', maps.metal || '-'));
    const files = ['diff', 'nor', 'arm'].map((s) => `${outBase}_${s}.jpg`);
    for (const f of files) { const r = validateImage(f); if (!r.ok) { files.forEach((x) => existsSync(x) && rmSync(x)); fail(`${f} : ${r.errors.join(', ')}`); } }
    upsert({ ...base, type: 'texture-set', files, sha256s: Object.fromEntries(files.map((f) => [f, sha256(f)])), processed: { size: `${TEX}×${TEX}`, maps: 'diffuse, normale OpenGL, ARM (AO/rugosité/métal)' } });
    appendTextureLicense(id, meta);
    console.log(`✓ ${files.join(', ')}`);
  } else fail(`type ${meta.kind} non géré`);
  rmSync(work, { recursive: true, force: true });
}

function findGltf(dir) {
  const walk = (d) => readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(join(d, e.name)) : [join(d, e.name)]));
  const f = walk(dir).find((p) => /\.(glb|gltf)$/i.test(p)); if (!f) fail('aucun fichier glTF/GLB dans l\'archive'); return f;
}
function appendTextureLicense(id, meta) {
  const p = 'src/assets/textures/LICENSES.md'; let s = readFileSync(p, 'utf8');
  if (s.includes(`\`${id}_*\``)) return;
  s = s.trimEnd() + `\n| \`${id}_*\` | [${meta.name}](${meta.sourceUrl}) (${meta.source}, ${meta.license}) | ${meta.author} |\n`;
  writeFileSync(p, s);
}

main().catch((e) => fail(e.stack || e.message));
