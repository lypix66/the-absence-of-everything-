// Secret scanner (no dependency). Scans tracked files, or only the staged
// content with --staged, for credentials that must never reach the repo.
// Usage: node tools/studio/secret-scan.mjs [--staged] [files...]
// Exit 1 when something is found. Used by CI, the Claude guard hook and humans.
import { execFileSync } from 'child_process';
import { readFileSync, statSync } from 'fs';

export const PATTERNS = [
  ['GitHub token', /\b(gh[pousr]_[A-Za-z0-9]{36,}|github_pat_[A-Za-z0-9_]{40,})\b/],
  ['Anthropic key', /\bsk-ant-[A-Za-z0-9_-]{20,}/],
  ['OpenAI-style key', /\bsk-(proj-)?[A-Za-z0-9]{32,}\b/],
  ['AWS access key', /\b(AKIA|ASIA)[0-9A-Z]{16}\b/],
  ['Google API key', /\bAIza[0-9A-Za-z_-]{35}\b/],
  ['Slack token', /\bxox[abposr]-[A-Za-z0-9-]{10,}/],
  ['Private key', /-----BEGIN (RSA |EC |OPENSSH |DSA |PGP )?PRIVATE KEY-----/],
  ['Android keystore password', /\b(storePassword|keyPassword)\s*[=:]\s*['"][^'"$]{4,}['"]/],
  ['Generic secret assignment', /\b(api[_-]?key|secret|token|password)\s*[=:]\s*['"][A-Za-z0-9_\-+/=]{24,}['"]/i],
];
const FORBIDDEN_FILES = /(^|\/)(\.env(\..*)?|.*\.(jks|keystore|p12|pem|key)|credentials\.json|\.claude\/settings\.local\.json)$/;
const SKIP = /(^|\/)(node_modules|dist|android\/build|android\/app\/build)\/|\.(jpg|jpeg|png|webp|glb|gltf|bin|apk|jar|ogg|mp3|wav)$|package-lock\.json$/;

export function scanText(text) {
  const hits = [];
  text.split('\n').forEach((line, i) => {
    for (const [name, re] of PATTERNS) if (re.test(line)) hits.push({ line: i + 1, name });
  });
  return hits;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const args = process.argv.slice(2);
  const staged = args.includes('--staged');
  let files = args.filter((a) => !a.startsWith('--'));
  const git = (...a) => execFileSync('git', a, { encoding: 'utf8', maxBuffer: 64 << 20 });
  if (!files.length) files = (staged ? git('diff', '--cached', '--name-only', '--diff-filter=ACMR') : git('ls-files')).split('\n').filter(Boolean);
  let found = 0;
  for (const f of files) {
    if (FORBIDDEN_FILES.test(f) && !f.endsWith('.example')) { console.log(`✗ ${f}: fichier sensible, ne doit pas être versionné`); found++; continue; }
    if (SKIP.test(f)) continue;
    let text;
    try {
      text = staged ? git('show', `:${f}`) : (statSync(f).size < 4 << 20 ? readFileSync(f, 'utf8') : '');
    } catch { continue; }
    for (const h of scanText(text)) { console.log(`✗ ${f}:${h.line}: ${h.name}`); found++; }
  }
  if (found) { console.log(`\n${found} secret(s) potentiel(s). Retire-les avant de committer.`); process.exit(1); }
  console.log(`secret-scan: OK (${files.length} fichiers)`);
}
