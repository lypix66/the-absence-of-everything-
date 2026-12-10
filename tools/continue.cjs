const { chromium } = require('playwright'); const http = require('http'); const fs = require('fs'); const path = require('path');
const root = path.resolve(__dirname, '../dist');
const srv = http.createServer((q, r) => { const f = path.join(root, q.url.split('?')[0].replace(/^\/$/, '/index.html')); fs.readFile(f, (e, d) => { if (e) { r.writeHead(404); r.end(); return; } r.writeHead(200, { 'Content-Type': f.endsWith('.js') ? 'text/javascript' : 'text/html' }); r.end(d); }); }).listen(0);
(async () => {
  const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const p = await b.newPage({ viewport: { width: 640, height: 360 } });
  const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  const url = `http://localhost:${srv.address().port}/?q=low&debug=fast`;
  await p.goto(url);
  await p.evaluate(() => localStorage.setItem('aoe.save.chapter1', JSON.stringify({ version: 2, checkpoint: 'temple', flags: { metArch: true, metVeil: true, metEnfant: true, templeOpen: true, doorOpen: true, elias: true, objective: 'temple' }, choices: { 'arch.2': 1 }, playTime: 400, savedAt: 1 })));
  await p.reload();
  await p.waitForFunction(() => document.getElementById('loading').classList.contains('gone'), null, { timeout: 180000 });
  console.log('continue visible', await p.evaluate(() => getComputedStyle(document.getElementById('btn-continue')).display));
  await p.click('#btn-continue');
  await p.waitForTimeout(8000);
  console.log('resumed', await p.evaluate(() => { const w = window.__game.world; const pp = window.__game.player.pos; return { act: w.act, obj: w.save.get('objective'), elias: w.save.has('elias'), door: w.doorWall.visible, veil: w.veil.material.uniforms.uOpen.value, pos: [pp.x.toFixed(1), pp.y.toFixed(1), pp.z.toFixed(1)], choice: w.save.choice('arch.2') }; }));
  // "Recommencer le chapitre" clears the save
  await p.evaluate(() => window.__game.pause()); await p.waitForTimeout(1500); await p.screenshot({ path: process.env.OUT || '/tmp/pause.png' }); console.log('btn box', await p.locator('#btn-restart').boundingBox(), await p.evaluate(() => { const r = document.getElementById('btn-restart').getBoundingClientRect(); const e = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2); return e && (e.id || e.tagName); })); await p.evaluate(() => document.getElementById('btn-restart').click());
  await p.waitForFunction(() => document.getElementById('loading').classList.contains('gone'), null, { timeout: 180000 });
  console.log('after restart: save exists', await p.evaluate(() => !!localStorage.getItem('aoe.save.chapter1')), 'continue', await p.evaluate(() => getComputedStyle(document.getElementById('btn-continue')).display));
  console.log('errors', errs);
  await b.close(); srv.close();
})();
