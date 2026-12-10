// Technical + rights validation of assets.
//   node tools/studio/assets/validate.mjs [file.glb|image ...]   (default: everything in the catalogue)
// Checks: catalogue entry with accepted licence and complete provenance, sha256,
// glTF 2.0, supported extensions only, triangles/materials/texture size/file
// size within limits, real-world scale, embedded resources.
import { NodeIO, ImageUtils } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { getBounds } from '@gltf-transform/functions';
import { MeshoptDecoder } from 'meshoptimizer';
import { readFileSync, statSync, existsSync } from 'fs';
import { LICENSES, SUPPORTED_EXTENSIONS, LIMITS } from './policy.mjs';
import { readCatalog, sha256 } from './catalog.mjs';

export async function makeIO() { await MeshoptDecoder.ready; return new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder }); }

export function checkRights(entry, file) {
  const errs = [];
  if (!entry) return [`${file}: absent du catalogue (droits non vérifiés)`];
  if (!LICENSES[entry.license]) errs.push(`${entry.id}: licence « ${entry.license} » non acceptée`);
  for (const k of ['source', 'sourceUrl', 'author', 'retrieved']) if (!entry[k]) errs.push(`${entry.id}: provenance incomplète (${k})`);
  if (LICENSES[entry.license]?.attribution && !entry.attribution) errs.push(`${entry.id}: CC-BY exige un texte d'attribution`);
  if (existsSync(file) && entry.sha256 && entry.sha256 !== sha256(file)) errs.push(`${entry.id}: empreinte sha256 différente du catalogue (fichier modifié hors pipeline)`);
  return errs;
}

export async function validateGlb(file, { profile = 'model', entry } = {}) {
  const L = { ...LIMITS.model, ...(LIMITS[profile] || {}) }, errs = [], info = {};
  const io = await makeIO(); const doc = await io.read(file); const root = doc.getRoot();
  info.bytes = statSync(file).size;
  if (info.bytes > L.maxBytes) errs.push(`taille ${(info.bytes / 1024).toFixed(0)} Ko > ${(L.maxBytes / 1024).toFixed(0)} Ko`);
  const json = JSON.parse(readFileSync(file).subarray(20, 20 + readFileSync(file).readUInt32LE(12)).toString());
  if (json.asset?.version !== '2.0') errs.push(`version glTF ${json.asset?.version} (2.0 attendue)`);
  info.extensions = json.extensionsUsed || [];
  for (const e of info.extensions) if (!SUPPORTED_EXTENSIONS.has(e)) errs.push(`extension non supportée par le jeu : ${e}`);
  if ((json.buffers || []).some((b) => b.uri) || (json.images || []).some((i) => i.uri)) errs.push('ressources externes (le GLB doit être autonome)');
  let tris = 0;
  for (const m of root.listMeshes()) for (const p of m.listPrimitives()) { const idx = p.getIndices(), pos = p.getAttribute('POSITION'); if (p.getMode() === 4) tris += (idx ? idx.getCount() : pos.getCount()) / 3; }
  info.triangles = Math.round(tris); info.materials = root.listMaterials().length; info.textures = [];
  if (info.triangles > L.maxTriangles) errs.push(`${info.triangles} triangles > ${L.maxTriangles}`);
  if (info.materials > L.maxMaterials) errs.push(`${info.materials} matériaux > ${L.maxMaterials}`);
  for (const t of root.listTextures()) {
    const size = ImageUtils.getSize(t.getImage(), t.getMimeType()) || [0, 0]; info.textures.push(`${size[0]}×${size[1]} ${t.getMimeType()}`);
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(t.getMimeType())) errs.push(`texture ${t.getMimeType()} non supportée`);
    if (Math.max(...size) > L.maxTexture) errs.push(`texture ${size[0]}×${size[1]} > ${L.maxTexture}`);
  }
  const scene = root.getDefaultScene() || root.listScenes()[0];
  if (scene) { const b = getBounds(scene); info.size = b.max.map((v, i) => +(v - b.min[i]).toFixed(3)); const m = Math.max(...info.size);
    if (m < L.minSize || m > L.maxSize) errs.push(`échelle suspecte : ${info.size.join(' × ')} m`); }
  if (entry !== undefined) errs.push(...checkRights(entry, file));
  return { file, ok: errs.length === 0, errors: errs, info };
}

export function validateImage(file, { entry, max = LIMITS.texture.maxTexture } = {}) {
  const buf = readFileSync(file), mime = file.endsWith('.png') ? 'image/png' : 'image/jpeg';
  const size = ImageUtils.getSize(new Uint8Array(buf), mime) || [0, 0], errs = [];
  if (Math.max(...size) > max) errs.push(`${size[0]}×${size[1]} > ${max}`);
  if (buf.length > LIMITS.texture.maxBytes) errs.push(`taille ${(buf.length / 1024).toFixed(0)} Ko > ${LIMITS.texture.maxBytes / 1024} Ko`);
  if (entry !== undefined) errs.push(...checkRights(entry, file).filter((e) => !e.includes('sha256')));
  return { file, ok: !errs.length, errors: errs, info: { size, bytes: buf.length } };
}

export async function validateCatalog() {
  const c = readCatalog(); const results = [];
  for (const e of c.assets) for (const f of e.files || [e.file]) {
    if (!existsSync(f)) { results.push({ file: f, ok: false, errors: [`${e.id}: fichier manquant`] }); continue; }
    if (f.endsWith('.glb')) results.push(await validateGlb(f, { profile: e.profile || 'model', entry: e }));
    else if (/\.(jpe?g|png)$/.test(f)) { const r = validateImage(f, { entry: e }); if (e.files && e.sha256s?.[f] && e.sha256s[f] !== sha256(f)) { r.ok = false; r.errors.push('empreinte sha256 différente'); } results.push(r); }
  }
  return results;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const files = process.argv.slice(2); const cat = readCatalog();
  const results = files.length ? await Promise.all(files.map((f) => {
    const e = cat.assets.find((a) => (a.files || [a.file]).includes(f)) ?? null;
    return f.endsWith('.glb') ? validateGlb(f, { profile: e?.profile, entry: e }) : validateImage(f, { entry: e });
  })) : await validateCatalog();
  let bad = 0;
  for (const r of results) { console.log(`${r.ok ? '✓' : '✗'} ${r.file}${r.info ? ' ' + JSON.stringify(r.info) : ''}`); r.errors.forEach((e) => console.log('   - ' + e)); if (!r.ok) bad++; }
  console.log(`validate: ${results.length - bad}/${results.length} conformes`);
  process.exit(bad ? 1 : 0);
}
