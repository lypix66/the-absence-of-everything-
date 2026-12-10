// Automated playtest: loads the build, drives the game through its debug API,
// collects console errors and screenshots. Usage: node tools/shoot.cjs <scenario> [outdir]
const { chromium } = require('playwright');
const http = require('http'); const fs = require('fs'); const path = require('path');
const root = path.resolve(__dirname, '../dist');
const scenario = process.argv[2] || 'title';
const out = process.argv[3] || '/tmp/claude-0/s/283099319370/scratchpad/shots';
fs.mkdirSync(out, { recursive: true });
const types = { '.html': 'text/html', '.js': 'text/javascript' };
const srv = http.createServer((req, res) => {
  const f = path.join(root, decodeURIComponent(req.url.split('?')[0]).replace(/^\/$/, '/index.html'));
  fs.readFile(f, (e, d) => { if (e) { res.writeHead(404); res.end(); return; } res.writeHead(200, { 'Content-Type': types[path.extname(f)] || 'application/octet-stream' }); res.end(d); });
}).listen(0);
const port = srv.address().port;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const page = await browser.newPage({ viewport: { width: Number(process.env.W || 1280), height: Number(process.env.H || 720) } });
  const errors = [];
  page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') errors.push(m.type() + ': ' + m.text()); });
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
  const q = process.env.Q || 'medium';
  const debug = process.env.DEBUG ?? (scenario === 'title' ? '' : 'autostart,skipintro');
  const extra = process.env.EXTRA || '';
  const t0 = Date.now();
  await page.goto(`http://localhost:${port}/?q=${q}&debug=${debug}${extra}`);
  await page.waitForFunction(() => document.getElementById('loading').classList.contains('gone'), null, { timeout: 180000 });
  console.log('loaded in', Date.now() - t0, 'ms');
  const fps = async (ms = 4000) => page.evaluate((ms) => new Promise((r) => { let n = 0; const s = performance.now(); const f = () => { n++; if (performance.now() - s < ms) requestAnimationFrame(f); else r(n / (ms / 1000)); }; requestAnimationFrame(f); }), ms);
  const shot = async (name) => { await page.screenshot({ path: `${out}/${name}.png` }); console.log('shot', name); };
  const tp = (x, y, z, yaw, pitch) => page.evaluate(([x, y, z, yaw, pitch]) => { const g = window.__game; g.player.pos.set(x, y, z); g.player.vel.set(0,0,0); g.player.yaw = yaw; g.player.pitch = pitch; }, [x, y, z, yaw, pitch]);
  const ev = (fn, arg) => page.evaluate(fn, arg);
  // wait for N seconds of *game* time (software rendering is far slower than real time)
  const gsleep = async (sec) => { const t0 = await ev(() => window.__G.uTime.value); while ((await ev(() => window.__G.uTime.value)) - t0 < sec) await sleep(150); };
  if (scenario === 'perf') {
    await gsleep(2);
    for (const v of [[0,0,0,0.05,0.02],[-100,0,-128,0.7,0.35],[28,36,-325,0,0]]) {
      await tp(...v); await gsleep(1);
      console.log('view', v.join(','), JSON.stringify(await ev(async () => { const i = window.__game.engine.renderer.info; i.autoReset = false; await new Promise((r) => requestAnimationFrame(r)); i.reset(); await new Promise((r) => requestAnimationFrame(r)); return { calls: i.render.calls, tris: i.render.triangles, points: i.render.points, lines: i.render.lines, geoms: i.memory.geometries, tex: i.memory.textures, progs: i.programs.length }; })));
    }
  }
  if (scenario === 'audio') {
    await gsleep(1);
    const rms = () => ev(() => { const a = window.__game.audio; if (!a._an) { a._an = a.ctx.createAnalyser(); a._an.fftSize = 2048; a.limiter.connect(a._an); } const d = new Float32Array(2048); a._an.getFloatTimeDomainData(d); let s = 0; for (const v of d) s += v * v; return { state: a.ctx.state, rms: Math.sqrt(s / d.length).toFixed(4) }; });
    await rms(); await sleep(500);
    await gsleep(4); console.log('ambient', JSON.stringify(await rms()), await ev(() => { const s = window.__game.world.score; return s.running + ' ' + Object.keys(s.layers).join(',') + ' ' + window.__game.world.state; }));
    await ev(() => window.__game.audio.murmur('Tu t es réveillé plus tôt que les autres', { pitch: 84 })); await sleep(600); console.log('murmur', JSON.stringify(await rms()));
    await page.keyboard.down('KeyF'); await gsleep(2); console.log('eyes closed', JSON.stringify(await rms())); await page.keyboard.up('KeyF');
    await ev(() => window.__game.audio.revelation(74)); await sleep(500); console.log('revelation', JSON.stringify(await rms()));
    await ev(() => window.__game.audio.setSilence(0, 0.2)); await sleep(1500); console.log('silence', JSON.stringify(await rms()));
  }
  if (scenario === 'cityaudio') {
    // per-zone loudness of the Threshold (must never be silent), zone weights
    const rms = () => ev(() => { const a = window.__game.audio; if (!a._an) { a._an = a.ctx.createAnalyser(); a._an.fftSize = 4096; a.limiter.connect(a._an); } const d = new Float32Array(4096); let s = 0; a._an.getFloatTimeDomainData(d); for (const v of d) s += v * v; return Math.sqrt(s / d.length).toFixed(4); });
    await gsleep(2); await rms();
    for (const [name, x, y, z] of [['shore', 2, 0.5, 80], ['market', 0, 10, 27], ['plaza', 4, 10, 4], ['garden', -30, 10, 18], ['temple', 36, 12.4, 0], ['lookout', -62, 9, 34], ['bridge', 0, 13, -33], ['observatory', 0, 17, -56]]) {
      await tp(x, y, z, 0, 0); await gsleep(5);
      const r = []; for (let i = 0; i < 4; i++) { r.push(Number(await rms())); await sleep(300); }
      const w = await ev(() => Object.entries(window.__game.world.cityAudio.w).filter(([, v]) => v > 0.2).map(([k, v]) => k + ':' + v.toFixed(2)).join(' '));
      console.log(name.padEnd(12), 'rms', (r.reduce((a, b) => a + b) / r.length).toFixed(4), 'min', Math.min(...r).toFixed(4), '|', w);
    }
    await page.keyboard.down('KeyF'); await gsleep(2); console.log('eyes closed  rms', await rms()); await page.keyboard.up('KeyF');
  }
  if (scenario === 'title') {
    await sleep(3000); console.log('fps', (await fps()).toFixed(1)); await shot('title');
  }
  if (scenario === 'views') {
    await sleep(2500);
    console.log('fps', (await fps()).toFixed(1));
    const views = JSON.parse(process.env.VIEWS || '[]');
    for (const v of views) { await tp(...v.p); await sleep(v.wait || 2500); if (v.still) { await sleep(v.still); } await shot(v.name); }
  }
  if (scenario === 'eyes') {
    await sleep(2000); await tp(-60, 0, -90, 0.9, 0.0); await sleep(1500);
    await page.keyboard.down('KeyF'); await sleep(2500); await shot('eyes-closed'); await page.keyboard.up('KeyF'); await sleep(2500); await shot('eyes-reopened');
    console.log(await ev(() => window.__game.world.echoes.map((e) => e.revealed)));
  }
  if (scenario === 'flow') {
    // walk to the witness, talk, choose, etc.
    await sleep(1500);
    await tp(5, 0, -27, 0, 0.05);
    await sleep(1500); await shot('flow-0-witness');
    await sleep(5000); await shot('flow-1-dialogue');
    console.log('choosing?', await ev(() => window.__game.ui.choosing));
    for (let i = 0; i < 40 && !(await ev(() => window.__game.ui.choosing)); i++) { await page.keyboard.press('KeyE'); await sleep(400); }
    await shot('flow-2-choices');
    await page.keyboard.press('Digit2'); await sleep(1500);
    for (let i = 0; i < 60 && (await ev(() => window.__game.world.busy)); i++) { await page.keyboard.press('KeyE'); await sleep(500); }
    console.log('met', await ev(() => window.__game.world.flags.met));
    // close eyes -> reveal
    await page.keyboard.down('KeyF'); await gsleep(2.2); await page.keyboard.up('KeyF'); await gsleep(1);
    console.log('revealed', await ev(() => window.__game.world.echoes.map((e) => e.revealed)));
    // go to echo 1
    const e = await ev(() => { const p = window.__game.world.echoes[0].pos; return [p.x, p.z]; });
    await tp(e[0] + 2.5, 0, e[1] + 0.5, Math.atan2(2.5, 0.5), -0.1); await gsleep(1.5); await shot('flow-3-echo');
    console.log('prompt', await ev(() => document.getElementById('prompt').className + ' ' + document.getElementById('prompt').textContent));
    await page.keyboard.press('KeyE'); await sleep(3500); await shot('flow-4-fragment');
    for (let i = 0; i < 40 && (await ev(() => window.__game.world.busy)); i++) await sleep(500);
    console.log('taken', await ev(() => window.__game.world.echoesTaken));
    // echo 2
    const e2 = await ev(() => { const p = window.__game.world.echoes[1].pos; return [p.x, p.z]; });
    await tp(e2[0] + 2.5, 0, e2[1], Math.atan2(2.5, 0), 0); await gsleep(1.5);
    await page.keyboard.press('KeyE'); await sleep(2000);
    for (let i = 0; i < 40 && (await ev(() => window.__game.world.busy)); i++) await sleep(500);
    console.log('taken', await ev(() => window.__game.world.echoesTaken));
    for (let i = 0; i < 80 && !(await ev(() => window.__game.world.flags.moved)); i++) await sleep(500);
    console.log('moved', await ev(() => window.__game.world.flags.moved));
    const w = await ev(() => { const p = window.__game.world.witness.position; return [p.x, p.z]; });
    await tp(w[0], 0, w[1] + 6, 0, 0.1); await gsleep(1.5); await shot('flow-5-witness2');
    await page.keyboard.press('KeyE'); await sleep(1000);
    for (let i = 0; i < 80 && (await ev(() => window.__game.world.busy)); i++) { if (await ev(() => window.__game.ui.choosing)) { await sleep(500); continue; } await page.keyboard.press('KeyE'); await sleep(400); }
    // silence choice happens on timeout automatically
    console.log('stairs', await ev(() => window.__game.world.flags.stairs));
    // stand still to gather
    const s0 = await ev(() => { const s = window.__game.world.isle.userData.stones[0]; return [s.x, s.z]; });
    const c = await ev(() => [window.__game.world.islandCenter.x, window.__game.world.islandCenter.z]);
    await tp(s0[0] + (s0[0] - c[0]) * 0.4, 0, s0[1] + (s0[1] - c[1]) * 0.4, Math.atan2(-(c[0]-s0[0]), -(c[1]-s0[1])) , 0.35);
    await gsleep(16); await shot('flow-6-stairs');
    console.log('gather', await ev(() => window.__game.world.gather.toFixed(2)));
    // climb: walk along stones
    const stones = await ev(() => window.__game.world.isle.userData.stones.map((s) => [s.x, s.z, s.top, s.mat]));
    console.log('mats', stones.map((s) => s[3].toFixed(1)).join(' '));
    for (let i = 0; i < stones.length; i++) {
      const st = stones[i];
      for (let k = 0; k < 12; k++) {
        const pp = await ev(() => { const p = window.__game.player.pos; return [p.x, p.y, p.z]; });
        const dx = st[0] - pp[0], dz = st[1] - pp[2];
        if (Math.hypot(dx, dz) < 1.2) break;
        await ev((yaw) => { window.__game.player.yaw = yaw; }, Math.atan2(-dx, -dz));
        await page.keyboard.down('KeyW'); await gsleep(0.25); await page.keyboard.up('KeyW');
      }
      const pp = await ev(() => { const p = window.__game.player.pos; return [p.x, p.y, p.z]; });
      if (i % 5 === 0 || i === stones.length - 1) console.log('climb', i, 'top', st[2].toFixed(1), 'player', pp.map((v) => v.toFixed(1)).join(','));
    }
    // step onto the island
    const cc = await ev(() => [window.__game.world.islandCenter.x, window.__game.world.islandCenter.z]);
    for (let k = 0; k < 12; k++) {
      const pp = await ev(() => { const p = window.__game.player.pos; return [p.x, p.y, p.z]; });
      await ev((yaw) => { window.__game.player.yaw = yaw; window.__game.player.pitch = 0.05; }, Math.atan2(-(cc[0] - pp[0]), -(cc[1] - pp[2])));
      await page.keyboard.down('KeyW'); await gsleep(0.3); await page.keyboard.up('KeyW');
    }
    console.log('on island', await ev(() => { const p = window.__game.player.pos; return [p.x, p.y, p.z].map((v) => v.toFixed(1)).join(','); }));
    await shot('flow-7-climb');
  }
  if (scenario === 'final') {
    await gsleep(1);
    await ev(() => { const w = window.__game.world; w.debug('meet'); w.debug('stairs'); w.debug('island'); w.flags.second = true; });
    await gsleep(2); await shot('final-0-island');
    await ev(() => { const w = window.__game.world; w.echoes.forEach((e)=>{e.revealed=true;}); w.echoesTaken = 2; w.echoes[0].taken = w.echoes[1].taken = true; w.echoes[0].obj.visible = w.echoes[1].obj.visible = false; });
    const e3 = await ev(() => { const p = window.__game.world.echoes[2].pos; return [p.x, p.y, p.z]; });
    await tp(e3[0] + 2.5, e3[1] - 1.4, e3[2], Math.atan2(2.5, 0), -0.1); await gsleep(1.5);
    await page.keyboard.press('KeyE');
    for (let i = 0; i < 200 && !(await ev(() => window.__game.world.flags.last)); i++) await sleep(300);
    await gsleep(1); await shot('final-1-threshold');
    for (let i = 0; i < 300 && (await ev(() => !['final-wait', 'transition'].includes(window.__game.world.state) && window.__game.world.name === 'awakening')); i++) { if (!(await ev(() => window.__game.ui.choosing))) await page.keyboard.press('KeyE'); else await page.keyboard.press('Digit1'); await sleep(400); }
    console.log('state', await ev(() => window.__game.world.state));
    await gsleep(9); console.log('state', await ev(() => window.__game.world.state));
    await gsleep(7); await shot('final-2-transition');
    await gsleep(5.5); await shot('final-3-transition');
    for (let i = 0; i < 200 && (await ev(() => window.__game.world.name)) !== 'creation'; i++) await sleep(300);
    console.log('world', await ev(() => window.__game.world.name));
    for (let i = 0; i < 200 && (await ev(() => window.__game.world.state)) !== 'point'; i++) await sleep(300);
    await gsleep(2); await shot('final-4-creation');
    await tp(0, 1, -36, 0, 0); await gsleep(1);
    for (let i = 0; i < 100 && (await ev(() => window.__game.world.state)) !== 'bang'; i++) await sleep(300);
    await gsleep(6); await shot('final-5-bang');
    await gsleep(25); await shot('final-6-galaxy');
    await ev(() => { window.__game.player.pos.set(0, 200, 300); window.__game.player.yaw = 0; window.__game.player.pitch = -0.5; });
    await gsleep(3); await shot('final-7-galaxy-far');
    for (let i = 0; i < 300 && !(await ev(() => document.getElementById('end').classList.contains('show'))); i++) await sleep(500);
    console.log('end shown', await ev(() => document.getElementById('end').classList.contains('show')));
  }
  if (scenario === 'creation') {
    await gsleep(1);
    await ev(() => window.__game.nextWorld());
    for (let i = 0; i < 400 && (await ev(() => window.__game.world.state)) !== 'point'; i++) await sleep(300);
    await gsleep(2); await shot('cr-point');
    await tp(0, 0.5, -36, 0, 0.03);
    for (let i = 0; i < 100 && (await ev(() => window.__game.world.state)) !== 'bang'; i++) await sleep(300);
    console.log('t/bang', await ev(() => [window.__G.uTime.value.toFixed(1), window.__game.world.bang.toFixed(1)].join(' ')));
    await gsleep(3); await shot('cr-bang');
    console.log('t/bang', await ev(() => [window.__G.uTime.value.toFixed(1), window.__game.world.bang.toFixed(1)].join(' ')));
    await gsleep(15); await shot('cr-early');
    await gsleep(25); await shot('cr-galaxy');
    await ev(() => { const p = window.__game.player; p.pos.set(0, 820, 900); p.yaw = 0; p.pitch = -0.68; });
    await gsleep(2); await shot('cr-galaxy-far');
    console.log('uBang', await ev(() => window.__game.world.uBang.value.toFixed(1)), 'cam', await ev(() => window.__game.engine.camera.position.toArray().map(v=>v.toFixed(0)).join(',')));
  }
  if (scenario === 'island') {
    await gsleep(1);
    await ev(() => { const w = window.__game.world; w.debug('meet'); w.debug('stairs'); w.flags.second = true; });
    const c = await ev(() => [window.__game.world.islandCenter.x, window.__game.world.islandCenter.z]);
    await tp(c[0] - 8, 36, c[1] + 20, 0.25, 0.05); await gsleep(2); await shot('is-top');
    await tp(c[0] + 40, 0, c[1] + 50, 0.55, 0.32); await gsleep(2); await shot('is-stairs');
  }
  if (scenario === 'isolate') {
    await gsleep(1);
    await ev(() => window.__game.nextWorld());
    for (let i = 0; i < 400 && (await ev(() => window.__game.world.state)) !== 'point'; i++) await sleep(300);
    await gsleep(1.5); await shot('iso-all');
    await ev(() => { window.__game.engine.bloom.enabled = false; }); await gsleep(0.5); await shot('iso-nobloom');
    await ev(() => { window.__game.engine.bloom.enabled = true; window.__game.engine.final.enabled = false; window.__game.engine.bloom.renderToScreen = true; }); await gsleep(0.5); await shot('iso-nofinal');
  }
  if (scenario === 'bloc') {
    // isolate the square blocks / reflection streaks seen while turning
    await gsleep(1.5);
    const views = { A: [0, 0, 0, 5 * Math.PI / 4, 0.08], B: [-110, 0, -120, 7 * Math.PI / 4, 0.15] };
    for (const [k, v] of Object.entries(views)) {
      await tp(...v); await gsleep(1.2); await shot('bloc' + k + '-all');
      await ev(() => { window.__game.engine.bloom.enabled = false; }); await gsleep(0.4); await shot('bloc' + k + '-nobloom');
      await ev(() => { const e = window.__game.engine; e.bloom.enabled = true; e.rays.enabled = false; }); await gsleep(0.4); await shot('bloc' + k + '-norays');
      await ev(() => { const e = window.__game.engine; e.rays.enabled = true; window.__game.world.sea.visible = false; }); await gsleep(0.4); await shot('bloc' + k + '-nosea');
      await ev(() => { window.__game.world.sea.visible = true; }); 
    }
  }
  if (scenario === 'city') {
    // tour of the City of the Threshold: [name, x, y, z, yaw, pitch]
    const views = JSON.parse(process.env.VIEWS || 'null') || [
      ['c-plaza', 0, 10, 12, 0, 0.05], ['c-market', 0, 10, 39, 0, 0.02], ['c-resid', -16, 10, 0, Math.PI / 2, 0.05],
      ['c-temple', 8, 10, 2, -Math.PI / 2, 0.08], ['c-hall', 29, 12.4, 0, -Math.PI / 2, 0.1], ['c-upper', -30, 12, -13, 0, 0.05],
      ['c-shore', 3, 0.5, 84, 0.1, 0.12], ['c-obs', 0, 17, -47, 0, 0.1], ['c-garden', -19, 10, 14.5, Math.PI / 2 - 0.35, 0.05],
    ];
    await gsleep(1.5);
    for (const [name, x, y, z, yaw, pitch] of views) {
      await tp(x, y, z, yaw, pitch); await gsleep(1.2); await shot(name);
      if (process.env.PERF) console.log(name, JSON.stringify(await ev(async () => { const i = window.__game.engine.renderer.info; i.autoReset = false; await new Promise((r) => requestAnimationFrame(r)); i.reset(); await new Promise((r) => requestAnimationFrame(r)); const o = { calls: i.render.calls, tris: i.render.triangles, points: i.render.points }; i.autoReset = true; return o; })));
    }
  }

  if (scenario === 'story') {
    // Full chapter playthrough driven through the real systems. Dialogue lines are
    // skipped and the first option chosen (or OPT env), as a hurried player would.
    const W = () => ev(() => { const w = window.__game.world; if (!w.save) return { name: w.name }; return { act: w.act, obj: w.save.get('objective'), cp: w.save.state.checkpoint, busy: w.dialog.busy, flags: Object.keys(w.save.flags).filter((k) => !k.startsWith('poi.')).join(','), name: w.name }; });
    await ev((opt) => { window.__auto = setInterval(() => { const ui = window.__game.ui; if (ui.choosing) ui.resolveChoice(Math.min(opt, ui.choiceState.all.length - 1)); else ui.skip(); }, 150); }, Number(process.env.OPT || 0));
    const until = async (fn, label, max = 400) => { for (let i = 0; i < max; i++) { if (await ev(fn)) return true; await sleep(250); } console.log('TIMEOUT', label, JSON.stringify(await W())); if (process.env.STRICT) { console.log('ERRORS', errors.length); errors.filter((e) => !e.includes('GPU stall')).slice(0, 20).forEach((e) => console.log('  ', e.slice(0, 300))); process.exit(2); } return false; };
    const log = async (l) => console.log(l, JSON.stringify(await W()));
    const look = (x, y, z) => ev(([x, y, z]) => { const g = window.__game, c = g.engine.camera.position; const dx = x - c.x, dy = y - c.y, dz = z - c.z; g.player.yaw = Math.atan2(-dx, -dz); g.player.pitch = Math.atan2(dy, Math.hypot(dx, dz)); }, [x, y, z]);
    const gazeHold = async (id) => { const p = await ev((id) => { const t = window.__game.world.gaze.get(id); const p = typeof t.pos === 'function' ? t.pos() : t.pos; return [p.x, p.y, p.z]; }, id); for (let i = 0; i < 60; i++) { await look(...p); if (await ev((id) => window.__game.world.gaze.get(id).done, id)) return true; await sleep(200); } console.log('GAZE FAIL', id, JSON.stringify(await ev((id) => { const g = window.__game.world.gaze; return { focus: g.focus?.id, prog: g.progress }; }, id))); return false; };
    const blinkHold = async (sec = 2.2) => { await page.keyboard.down('KeyF'); await gsleep(sec); await page.keyboard.up('KeyF'); await gsleep(1); };
    if (!process.env.FROM) {
    await until(() => window.__game.world.act === 1 && !window.__game.world.cinematic, 'wake');
    await log('ACT1 after wake'); await shot('s01-wake');
    await tp(-3.4, 0.5, 72.5, 0.2, 0); await gazeHold('stele'); await log('stele (gaze L2 real)'); await shot('s02-stele');
    await tp(0, 10, 45, 0, 0); await gsleep(1); await tp(0, 10, 40, 0, 0); await until(() => window.__game.world.act === 2, 'gate');
    await log('ACT2 gate'); await shot('s03-city');
    const talk = async (id, at, yaw) => { await tp(...at, yaw, 0); await gsleep(0.6); await until((id) => !window.__game.world.dialog.busy, 'free'); const p = await ev((id) => { const h = window.__game.world.npc[id].headPosition(); return [h.x, h.y, h.z]; }, id); await look(...p); await gsleep(0.5); await ev((id) => { window.__game.world.gaze.get('talk-' + id).act(); }, id); await gsleep(0.5); await until(() => !window.__game.world.dialog.busy, 'dlg ' + id); };
    await talk('arch', [12.5, 10, 4.2], -Math.PI / 2); await log('arch'); await shot('s04-arch');
    await talk('veil', [1.6, 10, -18.5], 0); await log('veil');
    await tp(-29, 12, -13, 0, 0); await gsleep(1); await talk('enfant', [-27.6, 12, -12.8], 0); await log('enfant'); await shot('s05-enfant');
    await tp(-30, 12, -17.5, 0, 0); await blinkHold(); await log('door blink'); await shot('s06-door');
    await tp(-29.2, 12.9, -23.2, 0, 0); await gazeHold('drawing'); await gsleep(3); await log('drawing');
    }
    if (process.env.FROM !== 'choice') {
    await until(() => window.__game.world.act === 3, 'temple open'); await log('ACT3 temple open');
    await tp(30, 12.4, 0, -Math.PI / 2, 0); await gsleep(2); await until(() => window.__game.world.save.has('templeArch') && !window.__game.world.dialog.busy, 'temple arch');
    await shot('s07-hall'); await gazeHold('statue'); await until(() => !window.__game.world.dialog.busy && window.__game.world.save.has('statue'), 'statue'); await log('statue'); await shot('s08-statue');
    for (const i of [0, 1, 2]) { await tp(36, 12.4, 0, 0, 0); await gazeHold('shard' + i); }
    await until(() => window.__game.world.save.has('mem1') && !window.__game.world.dialog.busy, 'mem1', 600); await log('mem1'); await shot('s09-mem1');
    await gsleep(3); await blinkHold(2.4); await until(() => window.__game.world.save.has('mem2'), 'mem2'); await shot('s10-structures'); await until(() => !window.__game.world.dialog.busy, 'mem2 dlg'); await log('mem2');
    await tp(33, 12.4, 0, 0, 0); await gazeHold('oculus'); await until(() => window.__game.world.act === 4, 'act4', 800); await log('ACT4');
    await tp(22, 11.5, 0, Math.PI / 2, 0); await gsleep(2); await until(() => window.__game.world.save.has('mirrorTalk') && !window.__game.world.dialog.busy, 'mirror talk'); await gsleep(20); await shot('s11-mirror'); await log('mirror');
    await tp(0, 10, -19.5, Math.PI, 0); await gsleep(1); await blinkHold(2.4); await gsleep(8); await log('bridge'); await shot('s12-bridge');
    await tp(0, 17, -47, 0, 0); await gsleep(1); await gazeHold('armillary'); await until(() => window.__game.world.act === 5, 'act5', 400); await log('ACT5');
    await tp(0, 17, -57, 0, 0); await gsleep(4); await shot('s13-entity'); await until(() => window.__game.world.save.has('conversationDone'), 'conversation', 1500); await log('conversation done');
    for (const i of [0, 1, 2]) await gazeHold('star' + i);
    }
    await until(() => window.__game.world.act === 6, 'act6', 400); await shot('s14-portal');
    await until(() => window.__game.world.awaitPortal, 'choice made', 1200); await log('ACT6 choice'); 
    await tp(0, 17, -69.4, 0, 0); await gsleep(1); await tp(0, 17, -70, 0, 0);
    await until(() => window.__game.world.finished, 'finale'); await gsleep(6); await shot('s15-final');
    await until(() => window.__game.world.name !== 'threshold', 'next world', 1200); await log('NEXT WORLD');
    console.log('ending', await ev(() => JSON.stringify(JSON.parse(localStorage.getItem('aoe.save.chapter1')).flags.ending)));
    console.log('gametime', await ev(() => window.__G.uTime.value.toFixed(0)));
  }
  console.log('ERRORS', errors.length); errors.slice(0, 30).forEach((e) => console.log('  ', e.slice(0, 300)));
  await browser.close(); srv.close();
})().catch((e) => { console.error(e); process.exit(1); });
