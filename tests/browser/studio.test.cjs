// Functional browser suite on the studio sandbox (dist/studio.html, manual
// stepping): interactions, animations, dialogues, collisions, transitions and
// performance, on the real engine (Chromium + SwiftShader).
// Usage: node tests/browser/studio.test.cjs [--out=dir] [--shots]
const { open, suite, assert } = require('./harness.cjs');
const path = require('path');
const arg = (k, d) => (process.argv.find((a) => a.startsWith(`--${k}=`)) || '').split('=')[1] || d;
const out = arg('out', 'studio-out'), shots = process.argv.includes('--shots');

(async () => {
  const s = suite('studio');
  const h = await open('studio.html?manual=1&fresh=1&q=low', { width: 960, height: 540 });
  const { page } = h;
  const ev = (fn, a) => page.evaluate(fn, a);
  const adv = (sec, o = {}) => ev(([sec, o]) => window.__studio.advance(sec, o), [sec, o]);
  const shot = async (name) => { if (shots) await page.screenshot({ path: path.join(out, `${name}.png`), timeout: 120000 }); };
  try {
    await page.waitForFunction(() => window.__studioReady || window.__studioError, null, { timeout: 240000 });
    const err = await ev(() => window.__studioError); if (err) throw new Error(err);
    await adv(0.5);

    // ------------------------------------------------------------ COLLISIONS
    await s.check('collisions : le joueur marche le long de la rue sans traverser les façades', async () => {
      await ev(() => window.__studio.teleport(-30, -2, Math.PI / 2 + 0.9, 0)); // facing the buildings (north-west)
      await ev(() => window.__studio.keys('KeyW'));
      const track = [];
      for (let i = 0; i < 6; i++) { await adv(0.5, { drive: true, render: false }); track.push(await ev(() => { const S = window.__studio, p = S.player.pos; return { x: p.x, y: p.y, z: p.z, inside: S.map.collision.blocked(p.x, p.z, p.y, 0.3) }; })); }
      await ev(() => window.__studio.keys('KeyW', false));
      assert(track.every((t) => !t.inside), 'le joueur est entré dans un solide');
      assert(track.every((t) => t.y > -0.5 && t.y < 0.5), `hauteur anormale ${track.map((t) => t.y.toFixed(2))}`);
      const moved = Math.hypot(track[5].x + 30, track[5].z + 2); assert(moved > 1, 'n\'a pas bougé');
      return `${moved.toFixed(1)} m parcourus, bloqué contre la façade à z=${track[5].z.toFixed(2)}`;
    });
    await s.check('collisions : fontaine, stèles et PNJ ne se traversent pas', async () => {
      await ev(() => window.__studio.teleport(4, 7, 0, 0)); await ev(() => window.__studio.keys('KeyW'));
      await adv(4, { drive: true, render: false }); await ev(() => window.__studio.keys('KeyW', false));
      const d = await ev(() => { const p = window.__studio.player.pos; return Math.hypot(p.x - 4, p.z); });
      assert(d >= 2.4 + 0.45 - 0.05, `dans la fontaine (d=${d.toFixed(2)})`);
      return `arrêté à ${d.toFixed(2)} m du centre de la fontaine (rayon 2,4 + corps 0,45)`;
    });
    await s.check('collisions : sortie de la carte → réapparition au point de départ', async () => {
      await ev(() => { const S = window.__studio; S.player.pos.set(80, 5, 80); S.player.vel.set(0, 0, 0); });
      await adv(8, { drive: true, render: false });
      const r = await ev(() => ({ respawn: window.__studio.bus.count('player.respawn'), x: window.__studio.player.pos.x }));
      assert(r.respawn >= 1 && Math.abs(r.x + 30) < 1, JSON.stringify(r)); return r;
    });

    // ------------------------------------------------------------ ANIMATIONS
    await s.check('animations : le promeneur marche (pieds animés, vitesse cohérente), sans entrer dans les solides', async () => {
      await ev(() => window.__studio.teleport(-20, 14, 0, 0));
      const samples = [];
      for (let i = 0; i < 10; i++) {
        await adv(1, { render: false });
        samples.push(await ev(() => { const c = window.__studio.chars.walker, a = c.animator.actions; return { x: c.pos.x, z: c.pos.z, sp: c.agent.currentSpeed, walk: a.walk.getEffectiveWeight(), leg: c.model.rig.bones.LeftUpLeg.quaternion.x, inside: window.__studio.map.collision.blocked(c.pos.x, c.pos.z, c.pos.y, 0.25) }; }));
      }
      const dist = samples.slice(1).reduce((a, q, i) => a + Math.hypot(q.x - samples[i].x, q.z - samples[i].z), 0);
      assert(dist > 3, `a parcouru ${dist.toFixed(1)} m`);
      assert(samples.some((q) => q.walk > 0.5 && q.sp > 0.5), 'jamais en marche');
      assert(new Set(samples.map((q) => q.leg.toFixed(3))).size > 5, 'jambes figées');
      assert(samples.every((q) => !q.inside), 'PNJ dans un solide');
      return `${dist.toFixed(1)} m en 10 s, poids de marche max ${Math.max(...samples.map((q) => q.walk)).toFixed(2)}`;
    });
    await s.check('animations : la gardienne remarque le joueur et tourne la tête vers lui', async () => {
      await ev(() => { const S = window.__studio, k = S.chars.keeper.pos; S.teleport(k.x + 2.6, k.z - 2.2, 0, 0); });
      await adv(2.5, { render: false });
      const r = await ev(() => { const c = window.__studio.chars.keeper; return { err: c.animator.lookError(), w: c.animator.look.weight, blinks: c.face.blinks }; });
      assert(r.err !== null && r.err < 0.35, `erreur de regard ${r.err}`); assert(r.w > 0.8);
      return { erreurRegardRad: +r.err.toFixed(3), clignements: r.blinks };
    });

    // ------------------------------------------------------------ INTERACTIONS + DIALOGUES
    await s.check('dialogue : parler à la gardienne (E), choix « dérangée », réaction et indice', async () => {
      await ev(() => { const S = window.__studio; S.teleport(4, 4, 0, 0); S.bus.emit('zone.enter', { id: 'plaza' }); });
      await ev(() => { const S = window.__studio, k = S.chars.keeper; S.teleport(k.pos.x + 1.4, k.pos.z - 1.4); S.lookAt(k.headPosition()); });
      await adv(0.3, { render: false });
      const focus = await ev(() => window.__studio.inter.focus?.id); assert(focus === 'keeper.talk', `cible : ${focus}`);
      await ev(() => window.__studio.use());
      await page.waitForFunction(() => window.__studio.ui.pending, null, { timeout: 10000 });
      await shot('dialogue-choix');
      const opts = await ev(() => window.__studio.ui.pending.options); assert(opts.length === 3, JSON.stringify(opts));
      await ev(() => window.__studio.ui.answer(1));
      await page.waitForFunction(() => window.__studio.bus.count('dialogue.end') >= 1, null, { timeout: 10000 });
      const r = await ev(() => { const S = window.__studio; return { trust: S.personalities.keeper.rel.trust, hint: S.save.has('hint.well'), lines: S.ui.lines.length, beat: S.story.done('meet-keeper'), expr: S.chars.keeper.face.expression }; });
      assert(r.trust === 1 && r.hint && r.beat, JSON.stringify(r));
      return r;
    });
    await s.check('interactions : regard sur les stèles dans le mauvais ordre → échec et remise à zéro', async () => {
      await ev(() => window.__studio.teleport(4, 4.5, 0, 0));
      const c0 = await ev(() => ({ failed: window.__studio.bus.count('puzzle.failed'), reset: window.__studio.bus.count('puzzle.reset') }));
      const look = (id) => ev((id) => { const S = window.__studio; S.lookAt(S.inter.get(id).pos); }, id);
      await look('stone.noon'); await adv(1.6, { render: false });
      const c1 = await ev(() => ({ failed: window.__studio.bus.count('puzzle.failed'), reset: window.__studio.bus.count('puzzle.reset') }));
      const r = { failed: c1.failed - c0.failed, reset: c1.reset - c0.reset };
      assert(r.failed === 1 && r.reset === 1, JSON.stringify(r)); return r;
    });
    await s.check('interactions : stèles dans l\'ordre aube → midi → soir → énigme résolue, stèles dissoutes', async () => {
      const a0 = await ev(() => window.__studio.bus.count('interact.aligned'));
      for (const id of ['stone.dawn', 'stone.noon', 'stone.dusk']) {
        await ev((id) => { const S = window.__studio; S.lookAt(S.inter.get(id).pos); }, id);
        await adv(1.6, { render: false });
      }
      await shot('stele-resolue');
      await adv(3, { render: false });
      const r = await ev(() => { const S = window.__studio; return { solved: S.puzzles.isSolved('stones'), aligned: S.bus.count('interact.aligned'), dissolve: S.stones['stone.dawn'].material.userData.dissolve.uDissolve.value, visible: S.stones['stone.dawn'].visible, beat: S.story.done('stones'), vfx: S.vfx.log }; });
      assert(r.solved && r.beat && r.dissolve >= 1 && !r.visible, JSON.stringify(r));
      assert(r.vfx.includes('burst:sparks') && r.vfx.includes('ripple'), 'effets non joués');
      assert(r.aligned - a0 === 3, `${r.aligned - a0} alignements`);
      return { alignements: r.aligned - a0, effets: [...new Set(r.vfx)].join(',') };
    });
    await s.check('VFX : la dissolution retire réellement des pixels de la stèle (mesure à l\'image)', async () => {
      // Render the stele at k = 0 (intact), 0.5 and 1 (gone: background only). Inside the stele's
      // column, a pixel counts as "stone" when it is closer to the intact frame than to the background.
      const grab = async (k) => {
        await ev((k) => { const S = window.__studio, m = S.stones['stone.noon']; m.visible = true; m.material.userData.dissolve.uDissolve.value = k; S.camera([4, 1.4, -5.6], [4, 1.4, -8.2]); S.render(); }, k);
        const png = await page.screenshot({ clip: { x: 330, y: 60, width: 300, height: 420 } });
        if (shots) require('fs').writeFileSync(path.join(out, `dissolution-${k}.png`), png);
        return png.toString('base64');
      };
      const frames = { k0: await grab(0), k50: await grab(0.5), k95: await grab(0.95), k100: await grab(1.0) };
      await ev(() => { const S = window.__studio; S.freeCamera(true); for (const m of Object.values(S.stones)) { m.material.userData.dissolve.uDissolve.value = 1; m.visible = false; } });
      const r = await ev(async (fr) => {
        const px = async (b64) => { const i = new Image(); await new Promise((r) => { i.onload = r; i.src = 'data:image/png;base64,' + b64; }); const c = document.createElement('canvas'); c.width = i.width; c.height = i.height; const x = c.getContext('2d'); x.drawImage(i, 0, 0); return { w: c.width, d: x.getImageData(0, 0, c.width, c.height).data }; };
        const [A, H, N, Z] = await Promise.all([fr.k0, fr.k50, fr.k95, fr.k100].map(px));
        const share = (F) => { let n = 0, t = 0; for (let y = 50; y < 400; y++) for (let x = 100; x < 200; x++) { if (y > 140 && y < 180 && x > 130 && x < 170) continue; /* crosshair */ const j = (y * A.w + x) * 4; let da = 0, dz = 0; for (let q = 0; q < 3; q++) { da += Math.abs(F.d[j + q] - A.d[j + q]); dz += Math.abs(F.d[j + q] - Z.d[j + q]); } const sep = (() => { let s = 0; for (let q = 0; q < 3; q++) s += Math.abs(A.d[j + q] - Z.d[j + q]); return s; })(); if (sep < 30) continue; t++; if (da < dz) n++; } return { f: n / Math.max(1, t), t }; };
        return { k0: share(A), k50: share(H), k95: share(N) };
      }, frames);
      assert(r.k0.t > 20000 && r.k0.f > 0.99 && r.k50.f > 0.15 && r.k50.f < 0.85 && r.k95.f < 0.1, JSON.stringify(r));
      return `pixels encore « pierre » dans la colonne de la stèle : 0 % → ${(r.k0.f * 100).toFixed(0)} %, 50 % → ${(r.k50.f * 100).toFixed(0)} %, 95 % → ${(r.k95.f * 100).toFixed(0)} %`;
    });
    await s.check('dialogue : revisite après l\'énigme → réplique conditionnelle', async () => {
      const before = await ev(() => window.__studio.ui.lines.length);
      await ev(() => window.__studio.talk('keeper-intro'));
      await page.waitForFunction(() => window.__studio.bus.count('dialogue.end') >= 2, null, { timeout: 10000 });
      const said = await ev((b) => window.__studio.ui.lines.slice(b), before);
      assert(said.length === 1 && said[0].startsWith('Tu les as entendues'), JSON.stringify(said)); return said[0];
    });

    // ------------------------------------------------------------ TRANSITIONS
    await s.check('transitions : yeux fermés près du puits → vision (dimension inner-sight, transformation) → retour', async () => {
      await ev(() => window.__studio.teleport(8.5, 4.2, 0.6, -0.1));
      await adv(0.5, { render: false });
      await ev(() => window.__studio.setEyes(1)); await adv(1.6, { render: false });
      await ev(() => window.__studio.setEyes(0)); await adv(0.6, { render: false });
      const mid = []; for (let i = 0; i < 8; i++) { await adv(0.5, { render: i === 5 && shots }); if (i === 5) await shot('vision-transformation'); mid.push(await ev(() => ({ dim: window.__studio.dims.current, to: window.__studio.dims.to, tr: window.__studio.map.group.children.length }))); }
      await adv(9, { render: false });
      const r = await ev(() => { const S = window.__studio; return { well: S.puzzles.isSolved('well'), ending: S.bus.count('story.ending'), enters: S.bus.history.filter((h) => h.name === 'dimension.enter').map((h) => h.payload.id), cp: S.save.state.checkpoint, dim: S.dims.current }; });
      assert(r.well && r.ending === 1, JSON.stringify(r));
      assert(r.enters.join() === 'inner-sight,threshold-dusk' && r.dim === 'threshold-dusk', JSON.stringify(r.enters));
      return r;
    });
    await s.check('transitions : dimension cosmique (vol, brouillard, distorsion), puis retour', async () => {
      const r = await ev(async () => {
        const S = window.__studio, G0 = S.engine.fx.uChroma.value; if (S.dims.current !== 'threshold-dusk') throw new Error('dimension de départ ' + S.dims.current); const p = S.dims.go('cosmic-void', 2);
        await S.advance(1, { render: false }); const mid = { distort: S.pp.u.uDistort.value, chroma: S.engine.fx.uChroma.value };
        await S.advance(1.2, { render: false }); await p; const end = { fly: S.player.fly, g: S.player.gravity };
        const q = S.dims.go('threshold-dusk', 1); await S.advance(1.2, { render: false }); await q;
        return { G0, mid, end, back: { fly: S.player.fly, chroma: S.engine.fx.uChroma.value } };
      });
      assert(r.mid.distort > 0.5 && r.mid.chroma > r.G0 && r.end.fly && r.end.g === 3 && !r.back.fly && Math.abs(r.back.chroma - r.G0) < 1e-6, JSON.stringify(r));
      return r;
    });
    await s.check('transitions : zones (rue → place) et sauvegarde/rechargement du point de contrôle', async () => {
      const r = await ev(async () => {
        const S = window.__studio; S.teleport(-24, -2); await S.advance(0.2, { render: false });
        S.teleport(2, 2); await S.advance(0.2, { render: false });
        const z = S.bus.history.filter((h) => h.name.startsWith('zone.')).slice(-3).map((h) => `${h.name}:${h.payload.id}`);
        S.save.save(); const copy = new S.save.constructor({ prefix: S.save.prefix, storage: S.save.storage }); const st = copy.load();
        return { z, st, cp: copy.state.checkpoint, flags: Object.keys(copy.flags).length };
      });
      assert(r.z.includes('zone.enter:plaza') && r.z.includes('zone.exit:street'), JSON.stringify(r.z));
      assert(r.st === 'ok' && r.cp === 'well', JSON.stringify(r)); return r;
    });

    // ------------------------------------------------------------ PERFORMANCE
    const views = { rue: [-30, -2, -Math.PI / 2, 0], place: [-6, 0, -Math.PI / 2, -0.05], jardin: [4, -12, 0, -0.1], vue: [-20, 18, -2.4, -0.05] };
    const perf = {};
    for (const [name, v] of Object.entries(views)) {
      await s.check(`performance : vue ${name} (appels, triangles, shaders, textures)`, async () => {
        await ev((v) => window.__studio.teleport(...v), v);
        await adv(0.2, { render: true }); await adv(0.1, { render: true });
        const st = await ev(() => window.__studio.perf.last);
        await shot(`perf-${name}`);
        perf[name] = st;
        assert(st.calls > 20 && st.calls < 400 && st.tris < 1500000, JSON.stringify(st));
        return `${st.calls} appels, ${(st.tris / 1000).toFixed(0)}k triangles, ${st.programs} shaders, ${st.textures} textures`;
      });
    }
    await s.check('performance : budget « mobile-mid » (hors images/s, non mesurables sans GPU)', async () => {
      const r = await ev(() => window.__studio.perf.evaluate('mobile-mid', { measuredOnGPU: false }));
      const bad = r.results.filter((x) => !x.ok);
      assert(r.ok, 'dépassements : ' + JSON.stringify(bad)); return r.results.map((x) => `${x.metric} ${Math.round(x.value)}/${x.limit}`).join(', ');
    });
    await s.check('performance : audit de scène (géométrie, textures)', async () => {
      const a = await ev(() => window.__studio.audit());
      assert(a.textures.oversize === 0, `${a.textures.oversize} textures > 2048`);
      return { maillages: a.geometry.meshes, materiaux: a.geometry.materials, trianglesDessines: a.geometry.drawnTriangles, skinned: a.geometry.skinned, texturesMo: +a.textures.totalMB.toFixed(1), nonPOT: a.textures.nonPOT };
    });
    await s.check('performance : chargement et fuite mémoire (construire puis libérer une carte 3 fois)', async () => {
      const r = await ev(async () => {
        const S = window.__studio, R = S.engine.renderer, L = S.lib;
        const run = async () => { const m = await L.assembleMap(L.MAP, { quality: 'low' }); S.engine.scene.add(m.group); S.engine.render(1 / 30); const ms = m.buildMs; m.dispose(); R.renderLists.dispose(); S.engine.render(1 / 30); return ms; };
        await run(); const before = { ...R.info.memory }; const ms = []; for (let i = 0; i < 3; i++) ms.push(await run());
        return { ...L.leakCheck(R, before), ms, load: S.load };
      });
      assert(r.ok, `fuite : ${r.geometries} géométries, ${r.textures} textures`);
      return { fuiteGeometries: r.geometries, fuiteTextures: r.textures, constructionMs: r.ms.map((x) => Math.round(x)), chargementInitialMs: Math.round(r.load.totalMs) };
    });
    await s.check('aucune erreur JavaScript ni shader', async () => { const e = [...h.errors, ...(await ev(() => window.__studio.errors))]; assert(e.length === 0, e.join(' | ')); return '0 erreur'; });
  } catch (e) { s.results.push({ label: 'chargement', ok: false, error: e.message }); console.log('✗', e.message); }
  finally { await h.close(); }
  const rep = s.done(out); process.exit(rep.failed ? 1 : 0);
})();
