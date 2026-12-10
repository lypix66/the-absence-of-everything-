// Captures + performance + leak test for the procedural demo (dist/procgen.html).
// Chromium + SwiftShader: frame times are NOT representative of a phone GPU;
// draw calls, triangles, shader programs and memory counts are.
// Usage: node tools/studio/demo-shots.cjs [--scene=street|nature|all] [--q=medium] [--out=demo-out] [--w=1280 --h=720] [--leak=3]
// Exit 1 on JS/shader error, leak, or budget overrun. Build first: node tools/build.mjs
const { chromium } = require('playwright');
const http = require('http'); const fs = require('fs'); const path = require('path');
const arg = (k, d) => (process.argv.find((a) => a.startsWith(`--${k}=`)) || '').split('=')[1] || d;
const q = arg('q', 'medium'), out = arg('out', 'demo-out'), W = +arg('w', 1280), H = +arg('h', 720), leakRounds = +arg('leak', 3);
const scenes = arg('scene', 'all') === 'all' ? ['street', 'nature'] : [arg('scene')];
// budgets for one validation view (whole frame incl. post-processing passes)
const BUDGET = { calls: 300, triangles: 900000, programs: 60 }; // same order as the game's medium budgets (smoke budgets.json); programs include ~12 post-processing passes
const root = path.resolve(__dirname, '../../dist');
if (!fs.existsSync(path.join(root, 'procgen.js'))) { console.error('dist/procgen.js absent : lance d\'abord node tools/build.mjs'); process.exit(2); }
fs.mkdirSync(out, { recursive: true });
const types = { '.html': 'text/html', '.js': 'text/javascript' };
const srv = http.createServer((req, res) => {
  const f = path.join(root, decodeURIComponent(req.url.split('?')[0]));
  fs.readFile(f, (e, d) => { if (e) { res.writeHead(404); res.end(); return; } res.writeHead(200, { 'Content-Type': types[path.extname(f)] || 'application/octet-stream' }); res.end(d); });
}).listen(0);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const report = { quality: q, viewport: [W, H], note: 'SwiftShader (CPU) : les ms/image ne sont pas représentatives d\'un GPU mobile', scenes: {} };
  let failures = 0;
  for (const scene of scenes) {
    const page = await browser.newPage({ viewport: { width: W, height: H } });
    const errors = [];
    page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
    page.on('console', (m) => {
      const t = m.text();
      if (m.type() === 'error' && !/ReadPixels|GPU stall/.test(t)) errors.push('console: ' + t.slice(0, 400));
      if (/THREE\.WebGLProgram|Shader Error|ERROR: \d+:\d+/.test(t)) errors.push('shader: ' + t.slice(0, 400));
    });
    const t0 = Date.now();
    await page.goto(`http://localhost:${srv.address().port}/procgen.html?scene=${scene}&q=${q}&shot=1`);
    await page.waitForFunction(() => window.__demo && (window.__demo.ready || window.__demo.error), null, { timeout: 240000 });
    const err = await page.evaluate(() => window.__demo.error);
    if (err) { errors.push('build: ' + err); }
    console.log(`[${scene}] construit en ${Date.now() - t0} ms`);
    const frame = () => page.evaluate(async () => {
      const r = window.__demo.renderer.info; r.autoReset = false;
      await new Promise((ok) => requestAnimationFrame(ok)); r.reset();
      const t = performance.now(); await new Promise((ok) => requestAnimationFrame(ok)); const ms = performance.now() - t;
      const s = { calls: r.render.calls, triangles: r.render.triangles, points: r.render.points, programs: r.programs.length, geometries: r.memory.geometries, textures: r.memory.textures, frameMs: +ms.toFixed(0) };
      r.autoReset = true; return s;
    });
    const views = await page.evaluate(() => window.__demo.views);
    const st0 = await page.evaluate(() => window.__demo.stats()); const res = { buildMs: Math.round(st0.buildMs), emitters: st0.emitters, views: {} };
    for (const v of views) {
      await page.evaluate((v) => window.__demo.setView(v), v);
      await sleep(1500);
      const s = await frame();
      const over = s.calls > BUDGET.calls || s.triangles > BUDGET.triangles || s.programs > BUDGET.programs;
      if (over) failures++;
      res.views[v] = { ...s, ok: !over };
      let shot = false;
      for (let k = 0; k < 2 && !shot; k++) {
        try { await page.screenshot({ path: path.join(out, `${scene}-${v}.png`), timeout: 120000 }); shot = true; } catch (e) { console.log(`! capture ${v}: ${e.message.split('\n')[0]}`); }
      }
      console.log(`${over ? '✗' : '✓'} ${scene}/${v}: ${s.calls} appels, ${(s.triangles / 1000).toFixed(0)}k tri, ${s.programs} programmes, ${s.geometries} géométries, ${s.textures} textures, ${s.frameMs} ms${shot ? '' : ' (pas de capture)'}`);
    }
    // leak test: dispose + rebuild N times, GPU memory counts must come back to the same values
    if (leakRounds > 0) {
      const mem = [];
      for (let k = 0; k <= leakRounds; k++) {
        if (k > 0) await page.evaluate(() => window.__demo.rebuild());
        await page.evaluate((v) => window.__demo.setView(v), views[0]);
        await sleep(400); const s = await frame(); mem.push({ geometries: s.geometries, textures: s.textures, programs: s.programs });
      }
      await page.evaluate(() => window.__demo.dispose()); await sleep(300);
      const empty = await frame();
      const leak = mem.some((m) => m.geometries !== mem[0].geometries || m.textures !== mem[0].textures);
      if (leak) failures++;
      res.leak = { rounds: mem, afterDispose: { geometries: empty.geometries, textures: empty.textures }, ok: !leak };
      console.log(`${leak ? '✗' : '✓'} ${scene} fuite mémoire : ${mem.map((m) => `${m.geometries}g/${m.textures}t`).join(' → ')} ; après dispose ${empty.geometries}g/${empty.textures}t`);
    }
    res.errors = errors; if (errors.length) { failures++; console.log(errors.join('\n')); }
    report.scenes[scene] = res;
    await page.close();
  }
  fs.writeFileSync(path.join(out, 'report.json'), JSON.stringify(report, null, 2));
  await browser.close(); srv.close();
  console.log(failures ? `ÉCHEC : ${failures} problème(s)` : 'OK');
  process.exit(failures ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
