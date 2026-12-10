// Close-ups of Kai's expressions and of an inhabitant (report captures).
const { chromium } = require('playwright'); const http = require('http'); const fs = require('fs'); const path = require('path');
const root = path.resolve(__dirname, '../dist'); const out = process.argv[2] || 'docs/captures';
const srv = http.createServer((q, r) => { const f = path.join(root, q.url.split('?')[0].replace(/^\/$/, '/index.html')); fs.readFile(f, (e, d) => { if (e) { r.writeHead(404); r.end(); return; } r.writeHead(200, { 'Content-Type': f.endsWith('.js') ? 'text/javascript' : 'text/html' }); r.end(d); }); }).listen(0);
(async () => {
  const b = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const p = await b.newPage({ viewport: { width: 960, height: 540 } });
  await p.goto(`http://localhost:${srv.address().port}/?q=medium&debug=autostart,skipintro&cp=city`);
  await p.waitForFunction(() => document.getElementById('loading').classList.contains('gone'), null, { timeout: 180000 });
  const ev = (f, a) => p.evaluate(f, a);
  const gs = async (s) => { const t0 = await ev(() => window.__G.uTime.value); while ((await ev(() => window.__G.uTime.value)) - t0 < s) await new Promise((r) => setTimeout(r, 150)); };
  await ev(() => { const g = window.__game, w = g.world; g.player.pos.set(-1.5, 10, 6); g.player.yaw = 0.35; g.player.pitch = -0.08; g.player.control = false; w.kai.mode = 'idle'; });
  const shots = [];
  for (const e of ['happy', 'curious', 'sad', 'surprised', 'thoughtful', 'worried', 'perplexed']) {
    await ev((e) => { const w = window.__game.world; const c = window.__game.engine.camera; const f = c.getWorldDirection(c.position.clone()); const p = c.position.clone().addScaledVector(f, 1.6); p.y -= 0.35; w.kai.place(p); w.kai.target.copy(p); w.kai.setExpression(e); }, e);
    await gs(1.2); const f = `${out}/kai-${e}.png`; await p.screenshot({ path: f, clip: { x: 330, y: 110, width: 300, height: 300 } }); shots.push(f);
  }
  await ev(() => { const g = window.__game; g.player.pos.set(12.3, 10, 5.0); g.player.yaw = -Math.PI / 2 - 0.25; g.player.pitch = 0.05; });
  await gs(2); await p.screenshot({ path: `${out}/apres-12-archiviste.png` });
  console.log(shots.join('\n')); await b.close(); srv.close();
})();
