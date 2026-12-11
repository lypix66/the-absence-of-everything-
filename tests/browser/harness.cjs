// Shared browser harness for the studio test suites: serves dist/, launches
// Chromium with SwiftShader (no GPU), collects page/console/shader errors.
const { chromium } = require('playwright');
const http = require('http'); const fs = require('fs'); const path = require('path');

const root = path.resolve(__dirname, '../../dist');
const types = { '.html': 'text/html', '.js': 'text/javascript', '.png': 'image/png', '.json': 'application/json' };

function serve(dir = root) {
  return new Promise((res) => {
    const srv = http.createServer((req, r) => {
      const f = path.join(dir, decodeURIComponent(req.url.split('?')[0]).replace(/^\/$/, '/index.html'));
      if (!f.startsWith(dir)) { r.writeHead(403); r.end(); return; }
      fs.readFile(f, (e, d) => { if (e) { r.writeHead(404); r.end(); return; } r.writeHead(200, { 'Content-Type': types[path.extname(f)] || 'application/octet-stream' }); r.end(d); });
    }).listen(0, () => res(srv));
  });
}

async function open(url, { width = 960, height = 540, audio = false } = {}) {
  if (!fs.existsSync(path.join(root, 'studio.js'))) throw new Error('dist/studio.js absent : lance d\'abord npm run build');
  const srv = await serve();
  const args = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'];
  if (audio) args.push('--autoplay-policy=no-user-gesture-required');
  const browser = await chromium.launch({ args });
  const page = await browser.newPage({ viewport: { width, height } });
  const errors = [];
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
  page.on('console', (m) => {
    const t = m.text();
    if (m.type() === 'error' && !/ReadPixels|GPU stall|AudioContext/.test(t)) errors.push('console: ' + t.slice(0, 400));
    if (/THREE\.WebGLProgram|Shader Error|ERROR: \d+:\d+/.test(t)) errors.push('shader: ' + t.slice(0, 600));
  });
  await page.goto(`http://localhost:${srv.address().port}/${url}`);
  return { page, browser, srv, errors, close: async () => { await browser.close(); srv.close(); } };
}

// tiny test runner: named checks, timings, a JSON report, exit code
function suite(name) {
  const results = []; const t0 = Date.now();
  return {
    results,
    async check(label, fn) {
      const t = Date.now();
      try { const detail = await fn(); results.push({ label, ok: true, ms: Date.now() - t, detail }); console.log(`  ✓ ${label}${detail !== undefined ? ' — ' + (typeof detail === 'string' ? detail : JSON.stringify(detail)) : ''}`); }
      catch (e) { results.push({ label, ok: false, ms: Date.now() - t, error: e.message }); console.log(`  ✗ ${label} — ${e.message}`); }
    },
    done(outDir) {
      const failed = results.filter((r) => !r.ok).length;
      const rep = { suite: name, passed: results.length - failed, failed, ms: Date.now() - t0, results };
      if (outDir) { fs.mkdirSync(outDir, { recursive: true }); fs.writeFileSync(path.join(outDir, `${name}.json`), JSON.stringify(rep, null, 1)); }
      console.log(`${failed ? '✗' : '✓'} ${name} : ${rep.passed}/${results.length} en ${(rep.ms / 1000).toFixed(0)} s`);
      return rep;
    },
  };
}
const assert = (c, msg) => { if (!c) throw new Error(msg); };
const near = (a, b, tol, msg) => assert(Math.abs(a - b) <= tol, `${msg} : ${a} au lieu de ${b} ± ${tol}`);
module.exports = { open, serve, suite, assert, near, root };
