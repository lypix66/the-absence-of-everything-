// ABSOLUTE STUDIO AI — safety guard (Claude Code PreToolUse hook).
// Autonomy is granted for development and tests; this guard keeps the hard
// limits that no permission mode may lift:
//   deny : commit or push on main/master, force-push, --no-verify, deleting
//          main, writing secrets or secret files, commits whose staged content
//          contains a credential (tools/studio/secret-scan.mjs).
//   ask  : publication and destructive actions (merge, release, workflow run,
//          GitHub settings changes, hard reset, clean, rm -rf outside build dirs).
// Reads the hook event on stdin, answers with a permission decision on stdout.
import { execFileSync } from 'child_process';
import { readFileSync } from 'fs';
import { join } from 'path';
import { scanText } from '../../tools/studio/secret-scan.mjs';

const root = process.env.CLAUDE_PROJECT_DIR || process.cwd();
let ev = {};
try { ev = JSON.parse(readFileSync(0, 'utf8') || '{}'); } catch { /* no input */ }
const tool = ev.tool_name || '';
const input = ev.tool_input || {};
const decide = (decision, reason) => {
  process.stdout.write(JSON.stringify({ hookSpecificOutput: { hookEventName: 'PreToolUse', permissionDecision: decision, permissionDecisionReason: `[studio-guard] ${reason}` } }));
  process.exit(0);
};
const branch = () => { try { return execFileSync('git', ['-C', root, 'branch', '--show-current'], { encoding: 'utf8' }).trim(); } catch { return ''; } };
const PROTECTED = /^(main|master)$/;
const SECRET_FILE = /(^|\/)(\.env(\.(?!example)[^/]*)?|[^/]*\.(jks|keystore|p12|pem|key)|credentials\.json|settings\.local\.json)$/;

if (tool === 'Bash') {
  const cmd = String(input.command || '');
  // split chained commands so `cd x && git push` is seen
  for (const part of cmd.split(/&&|\|\||;|\n/).map((s) => s.trim()).filter(Boolean)) {
    const words = part.split(/\s+/);
    const git = words[0] === 'git' ? words.slice(1).filter((w, i, a) => !(a[i - 1] === '-C') && w !== '-C') : null;
    if (git) {
      const sub = git[0];
      if (git.includes('--no-verify')) decide('deny', 'git --no-verify est interdit : les vérifications ne se contournent pas.');
      if (sub === 'commit' && PROTECTED.test(branch())) decide('deny', `commit direct sur ${branch()} interdit : crée une branche de chantier (git switch -c studio/<chantier>).`);
      if (sub === 'commit') {
        try { execFileSync('node', [join(root, 'tools/studio/secret-scan.mjs'), '--staged'], { cwd: root, encoding: 'utf8' }); }
        catch (e) { decide('deny', 'secret détecté dans les fichiers indexés :\n' + (e.stdout || e.message)); }
      }
      if (sub === 'push') {
        const args = git.slice(1);
        if (args.some((a) => a === '--force' || a === '-f' || /^\+/.test(a) || a.includes(':+'))) decide('deny', 'push forcé interdit (utilise --force-with-lease sur ta branche, avec validation).');
        if (args.some((a) => a === '--delete' || a === '-d' || /^:/.test(a))) decide('ask', 'suppression d\'une branche distante : validation requise.');
        const refs = args.filter((a) => !a.startsWith('-')).slice(1);
        const targets = refs.length ? refs.map((r) => r.split(':').pop()) : [branch()];
        if (targets.some((t) => PROTECTED.test(t.replace(/^refs\/heads\//, '')) || (t === 'HEAD' && PROTECTED.test(branch())))) decide('deny', 'push vers main interdit : main ne reçoit que des fusions de PR testées, validées par l\'utilisateur.');
        if (args.includes('--force-with-lease')) decide('ask', 'réécriture d\'historique distant : validation requise.');
        if (args.includes('--tags') || args.some((a) => a.startsWith('refs/tags') || /^v\d/.test(a))) decide('ask', 'publication de tags : validation requise.');
      }
      if (sub === 'branch' && /-D|--delete/.test(part) && /\b(main|master)\b/.test(part)) decide('deny', 'suppression de main interdite.');
      if (sub === 'reset' && git.includes('--hard')) decide('ask', 'git reset --hard efface du travail : validation requise (crée d\'abord un point de restauration).');
      if (sub === 'clean' && /-[a-z]*f/.test(part)) decide('ask', 'git clean supprime des fichiers non suivis : validation requise.');
      if (sub === 'checkout' && git.includes('--') && git.includes('.')) decide('ask', 'git checkout -- . jette les modifications locales : validation requise.');
      if (sub === 'config' && /core\.hooksPath|credential\./.test(part)) decide('ask', 'modification de configuration git sensible : validation requise.');
    }
    if (/^gh\b/.test(part)) {
      if (/\bgh\s+pr\s+merge\b/.test(part)) decide('ask', 'fusion vers main = publication (CI publie l\'APK) : validation de l\'utilisateur requise.');
      if (/\bgh\s+release\b/.test(part) && !/\b(view|list|download)\b/.test(part)) decide('ask', 'publication d\'une release : validation requise.');
      if (/\bgh\s+repo\s+(delete|edit|rename|archive)\b/.test(part)) decide('ask', 'modification du dépôt GitHub : validation requise.');
      if (/\bgh\s+workflow\s+(run|enable|disable)\b/.test(part)) decide('ask', 'déclenchement ou modification de workflow : validation requise.');
      if (/\bgh\s+secret\b/.test(part)) decide('ask', 'gestion des secrets GitHub : validation requise.');
      if (/\bgh\s+api\b/.test(part) && /(-X|--method)\s*(POST|PUT|PATCH|DELETE)|\s-f\s|\s-F\s|--field|--raw-field|--input/.test(part)) decide('ask', 'appel API GitHub en écriture : validation requise.');
    }
    if (/^(sudo\s+)?rm\s/.test(part) && /\s-[a-zA-Z]*r/.test(part)) {
      const paths = words.slice(1).filter((w) => !w.startsWith('-'));
      const safe = (p) => /^(\.\/)?(dist|node_modules|smoke-out|model-out|shots|android\/(app\/)?build)(\/|$)/.test(p) || p.startsWith('/tmp/');
      if (!paths.length || !paths.every(safe)) decide('ask', `suppression récursive de ${paths.join(' ') || '?'} : validation requise.`);
    }
    if (/^npm\s+publish\b/.test(part)) decide('ask', 'publication npm : validation requise.');
    if (/\b(cat|less|head|tail|more)\s+[^|]*(\.env\b|\.keystore|\.jks|credentials\.json)/.test(part)) decide('deny', 'lecture d\'un fichier de secrets interdite.');
  }
}

if (['Write', 'Edit', 'MultiEdit'].includes(tool)) {
  const file = String(input.file_path || '');
  if (SECRET_FILE.test(file)) decide('deny', `${file} est un fichier de secrets : les clés passent par les secrets GitHub ou l'environnement, jamais par le dépôt.`);
  const text = [input.content, input.new_string, ...(input.edits || []).map((e) => e.new_string)].filter(Boolean).join('\n');
  const hits = scanText(text);
  if (hits.length) decide('deny', `contenu ressemblant à un secret (${hits.map((h) => h.name).join(', ')}) : n'écris jamais de clé dans le code.`);
}
process.exit(0); // no opinion: normal permission rules apply
