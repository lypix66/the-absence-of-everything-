// Browser smoke test (Chromium + SwiftShader, no GPU needed): loads dist/, starts
// the chapter at a checkpoint, checks there is no JS/shader error, measures the
// render cost of the budget views and saves one screenshot per view.
// Usage: node tools/studio/smoke.cjs [--q=low|medium] [--cp=city] [--out=dir] [--no-budget]
// Exit 1 on error or budget overrun. Build first: node tools/build.mjs
const { chromium } = require('playwright');
const http = require('http'); const fs = require('fs'); const path = require('path');
const arg = (k, d) => (process.argv.find((a) => a.startsWith(`--${k}=`)) || '').split('=')[1] || d;
const q = arg('q', 'low'), cp = arg('cp', 'city');
const out = arg('out', process.env.SMOKE_OUT || 'smoke-out');
const checkBudget = !process.argv.includes('--no-budget');
const budgets = JSON.parse(fs.readFileSync(path.join(__dirname, 'budgets.json'), 'utf8'))[q] || {};
const root = path.resolve(__dirname, '../../dist');
if (!fs.existsSync(path.join(root, 'game.js'))) { console.error('dist/game.js absent : lance d\'abord node tools/build.mjs'); process.exit(2); }
fs.mkdirSync(out, { recursive: true });
const types = { '.html': 'text/html', '.js': 'text/javascript' };
const srv = http.createServer((req, res) => {
  const f = path.join(root, decodeURIComponent(req.url.split('?')[0]).replace(/^\/$/, '/index.html'));
  fs.readFile(f, (e, d) => { if (e) { res.writeHead(404); res.end(); return; } res.writeHead(200, { 'Content-Type': types[path.extname(f)] || 'application/octet-stream' }); res.end(d); });
}).listen(0);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required'] });
  const page = await browser.newPage({ viewport: { width: 640, height: 360 } });
  const errors = [];
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
  page.on('console', (m) => {
    const t = m.text();
    if (m.type() === 'error' && !/ReadPixels|GPU stall/.test(t)) errors.push('console: ' + t);
    if (/THREE\.WebGLProgram|Shader Error|ERROR: \d+:\d+/.test(t)) errors.push('shader: ' + t.slice(0, 400));
  });
  const t0 = Date.now();
  await page.goto(`http://localhost:${srv.address().port}/?q=${q}&debug=autostart,skipintro,fast&cp=${cp}`);
  await page.waitForFunction(() => document.getElementById('loading').classList.contains('gone'), null, { timeout: 240000 });
  console.log(`chargé en ${Date.now() - t0} ms (q=${q}, cp=${cp})`);
  const ev = (fn, a) => page.evaluate(fn, a);
  const gsleep = async (sec) => { const s = await ev(() => window.__G.uTime.value); while ((await ev(() => window.__G.uTime.value)) - s < sec) await sleep(150); };
  await gsleep(2);
  let over = 0;
  const report = {};
  for (const [name, v] of Object.entries(budgets)) {
    await ev((v) => { const g = window.__game; g.player.pos.set(v.x, v.y, v.z); g.player.vel.set(0, 0, 0); g.player.yaw = v.yaw; g.player.pitch = v.pitch; }, v);
    await gsleep(1.2);
    const info = await ev(async () => {
      const i = window.__game.engine.renderer.info; i.autoReset = false;
      await new Promise((r) => requestAnimationFrame(r)); i.reset(); await new Promise((r) => requestAnimationFrame(r));
      const r = { calls: i.render.calls, tris: i.render.triangles, programs: i.programs.length, textures: i.memory.textures }; i.autoReset = true; return r;
    });
    // a software-rendered frame can take seconds on a busy CI runner: captures are evidence, not the
    // pass criterion (errors and budgets are), so a capture that times out twice is only a warning
    let shot = false;
    for (let k = 0; k < 2 && !shot; k++) {
      try { await page.screenshot({ path: path.join(out, `${q}-${name}.png`), timeout: 90000 }); shot = true; }
      catch (e) { console.log(`! capture ${name} : ${e.message.split('\n')[0]}`); }
    }
    const ok = !checkBudget || (info.calls <= v.calls && info.tris <= v.tris);
    if (!ok) over++;
    report[name] = { ...info, budgetCalls: v.calls, budgetTris: v.tris, ok, screenshot: shot };
    console.log(`${ok ? '✓' : '✗'} ${name}: ${info.calls}/${v.calls} appels, ${(info.tris / 1000).toFixed(0)}k/${(v.tris / 1000).toFixed(0)}k triangles, ${info.programs} shaders`);
  }
  fs.writeFileSync(path.join(out, `report-${q}.json`), JSON.stringify({ q, cp, errors, views: report }, null, 2));
  await browser.close(); srv.close();
  errors.forEach((e) => console.log('✗ ' + e));
  console.log(`smoke: ${errors.length} erreur(s), ${over} budget(s) dépassé(s)`);
  process.exit(errors.length || over ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
