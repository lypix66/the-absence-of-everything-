// Runs every studio browser suite in sequence and writes a combined report.
// Usage: node tests/browser/run-all.cjs [--out=studio-out] [--shots] [--only=studio,audio]
// Build first (npm run build). Exit 1 if any check fails.
const { spawnSync } = require('child_process');
const fs = require('fs'); const path = require('path');
const arg = (k, d) => (process.argv.find((a) => a.startsWith(`--${k}=`)) || '').split('=')[1] || d;
const out = arg('out', 'studio-out'), only = arg('only', '').split(',').filter(Boolean);
const SUITES = ['studio', 'audio', 'export', 'visual', 'district', 'lab'].filter((s) => !only.length || only.includes(s));
fs.mkdirSync(out, { recursive: true });
const t0 = Date.now(); const summary = [];
for (const s of SUITES) {
  console.log(`\n=== ${s} ===`);
  const extra = s === 'studio' && process.argv.includes('--shots') ? ['--shots'] : [];
  const r = spawnSync('node', [path.join(__dirname, `${s}.test.cjs`), `--out=${out}`, ...extra], { stdio: 'inherit', timeout: 30 * 60 * 1000 });
  let rep = null; try { rep = JSON.parse(fs.readFileSync(path.join(out, `${s}.json`), 'utf8')); } catch (e) { /* crashed */ }
  summary.push({ suite: s, exit: r.status, passed: rep?.passed ?? 0, failed: rep ? rep.failed : 'plantage' });
}
const md = ['| Suite | Réussis | Échecs |', '|---|---|---|', ...summary.map((x) => `| ${x.suite} | ${x.passed} | ${x.failed} |`)].join('\n');
fs.writeFileSync(path.join(out, 'SUMMARY.md'), `# Tests navigateur du studio\n\n${md}\n\nDurée : ${((Date.now() - t0) / 1000).toFixed(0)} s\n`);
console.log('\n' + md);
process.exit(summary.every((x) => x.exit === 0) ? 0 : 1);
