// Touch-control test: emulates a phone in landscape, drives the virtual stick,
// look-drag and buttons through CDP touch events.
const { chromium } = require('playwright');
const http = require('http'); const fs = require('fs'); const path = require('path');
const root = path.resolve(__dirname, '../dist');
const out = process.argv[2] || '/tmp/claude-0/s/283099319370/scratchpad/shots';
fs.mkdirSync(out, { recursive: true });
const srv = http.createServer((req, res) => {
  const f = path.join(root, decodeURIComponent(req.url.split('?')[0]).replace(/^\/$/, '/index.html'));
  fs.readFile(f, (e, d) => { if (e) { res.writeHead(404); res.end(); return; } res.writeHead(200, { 'Content-Type': f.endsWith('.js') ? 'text/javascript' : 'text/html' }); res.end(d); });
}).listen(0);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const ctx = await browser.newContext({ viewport: { width: 800, height: 380 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto(`http://localhost:${srv.address().port}/?debug=skipintro,fast&cp=city`);
  await page.waitForFunction(() => document.getElementById('loading').classList.contains('gone'), null, { timeout: 180000 });
  const cdp = await ctx.newCDPSession(page);
  const touch = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y, id]) => ({ x, y, id })) });
  const ev = (fn) => page.evaluate(fn);
  const gsleep = async (sec) => { const t0 = await ev(() => window.__G.uTime.value); while ((await ev(() => window.__G.uTime.value)) - t0 < sec) await sleep(150); };
  console.log('touch mode', await ev(() => [document.body.className, window.__game.input.touch, window.__game.engine.qualityKey]));
  await page.tap('#btn-start');
  await gsleep(3);
  console.log('playing', await ev(() => [document.body.className, getComputedStyle(document.getElementById('touch')).display, window.__game.mode]));
  const p0 = await ev(() => window.__game.player.pos.toArray().map((v) => +v.toFixed(2)));
  const y0 = await ev(() => window.__game.player.yaw);
  // stick forward with thumb at left
  await touch('touchStart', [[120, 280, 1]]);
  await touch('touchMove', [[120, 220, 1]]);
  await gsleep(2);
  // simultaneously look with right thumb
  await touch('touchStart', [[120, 220, 1], [600, 200, 2]]);
  await touch('touchMove', [[120, 220, 1], [660, 200, 2]]);
  await gsleep(0.5);
  await page.screenshot({ path: out + '/touch-move.png' });
  await touch('touchEnd', []);
  const p1 = await ev(() => window.__game.player.pos.toArray().map((v) => +v.toFixed(2)));
  const y1 = await ev(() => window.__game.player.yaw);
  console.log('moved', p0, '->', p1, 'yaw', y0.toFixed(3), '->', y1.toFixed(3), 'stick reset', await ev(() => JSON.stringify(window.__game.input.stick)));
  // eyes button
  const b = await page.locator('#t-eyes').boundingBox();
  await touch('touchStart', [[b.x + b.width / 2, b.y + b.height / 2, 3]]);
  await gsleep(1.5);
  console.log('eyes held', await ev(() => [window.__game.input.eyesHeld(), window.__G.uEyes.value.toFixed(2)]));
  await page.screenshot({ path: out + '/touch-eyes.png' });
  await touch('touchEnd', []);
  await gsleep(1);
  console.log('eyes released', await ev(() => [window.__game.input.eyesHeld(), window.__G.uEyes.value.toFixed(2)]));
  // walk up to the Archiviste and talk to her with the button
  await ev(() => { const g = window.__game; g.player.pos.set(12.6, 10, 4.2); g.player.vel.set(0, 0, 0); g.player.yaw = -Math.PI / 2; g.player.pitch = -0.02; });
  await gsleep(1.5);
  console.log('act ready', await ev(() => [document.getElementById('t-act').className, document.getElementById('t-act').textContent]));
  const a = await page.locator('#t-act').boundingBox();
  await touch('touchStart', [[a.x + a.width / 2, a.y + a.height / 2, 4]]); await touch('touchEnd', []);
  await page.waitForFunction(() => document.getElementById('choices').classList.contains('show'), null, { timeout: 240000 });
  await page.screenshot({ path: out + '/touch-choice.png' });
  await page.tap('#choices button >> nth=0');
  await gsleep(1);
  console.log('choice tapped', await ev(() => [document.getElementById('choices').classList.contains('show'), window.__game.world.save.state.choices]));
  // pause
  const pz = await page.locator('#t-pause').boundingBox();
  await touch('touchStart', [[pz.x + 20, pz.y + 20, 5]]); await touch('touchEnd', []);
  await sleep(800);
  console.log('paused', await ev(() => window.__game.paused));
  await page.tap('#btn-resume'); await sleep(800);
  console.log('resumed', await ev(() => !window.__game.paused));
  console.log('ERRORS', errors.length, errors.slice(0, 5));
  await browser.close(); srv.close();
})();
