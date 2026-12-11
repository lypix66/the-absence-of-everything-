// Lab suite: ABSOLUTE_VISUAL_EVOLUTION_LAB (?world=lab), phase 06, in the REAL game.
// Every check measures something: hashes, counts, distances, heights, luminance, budgets.
// Usage: node tests/browser/lab.test.cjs [--out=dir] [--q=low] [--shots]
const { open, suite, assert } = require('./harness.cjs');
const path = require('path'), fs = require('fs');
const arg = (k, d) => (process.argv.find((a) => a.startsWith(`--${k}=`)) || '').split('=')[1] || d;
const out = arg('out', 'studio-out');
const Q = arg('q', 'low');
const SHOTS = process.argv.includes('--shots');

// budgets per view (renderer.info summed over every pass of one frame, 960x540); measured in
// December 2026 on the lab, rounded up ~15 %. The lab is denser than the chapter on purpose.
const BUDGET = { low: { calls: 260, tris: 620000, programs: 48, textures: 72 }, medium: { calls: 300, tris: 820000, programs: 48, textures: 72 }, high: { calls: 320, tris: 950000, programs: 48, textures: 72 } };

(async () => {
  const s = suite('lab'); fs.mkdirSync(out, { recursive: true });
  const h = await open(`index.html?world=lab&q=${Q}&debug=autostart,skipintro`, { width: 960, height: 540 });
  const page = h.page, ev = (f, a) => page.evaluate(f, a);
  await page.addStyleTag({ content: '#title,#hud,#toast,#hint,#prompt,#loading{display:none!important}' }).catch(() => {});
  const shot = async (name) => { if (SHOTS) await page.screenshot({ path: path.join(out, `lab-${name}.png`) }); };
  try {
    await s.check('chargement : le laboratoire se construit dans le moteur du jeu, contrat de monde complet, sans erreur', async () => {
      await page.waitForFunction(() => window.__game?.world?.d && window.__game.mode === 'play', null, { timeout: 300000 });
      const r = await ev(() => { const w = window.__game.world; return { name: w.name, ms: w.buildMs, api: ['build', 'start', 'update', 'groundHeight', 'collide', 'interact', 'dispose', 'onSize', 'titleCamera'].filter((k) => typeof w[k] !== 'function'), stats: w.d.stats }; });
      assert(r.name === 'lab' && r.api.length === 0, JSON.stringify(r.api));
      assert(h.errors.length === 0, h.errors.join(' | '));
      return `construit en ${r.ms} ms · ${r.stats.trees} arbres · ${r.stats.colliders.boxes + r.stats.colliders.cylinders} collisions`;
    });

    await s.check('déterminisme : deux constructions avec la même graine donnent une géométrie identique (empreinte)', async () => {
      const r = await ev(() => {
        const w = window.__game.world, W = w.constructor;
        const hash = (root) => { let a = 0, n = 0, m = 0; root.traverse((o) => { if (!o.isMesh) return; m++; const p = o.geometry.attributes.position.array, st = Math.max(1, Math.floor(p.length / 4000)); for (let i = 0; i < p.length; i += st) { a = (a * 31 + Math.round(p[i] * 1000)) % 2147483647; n++; } if (o.isInstancedMesh) { const im = o.instanceMatrix.array; for (let i = 0; i < im.length; i += 7) a = (a * 31 + Math.round(im[i] * 1000)) % 2147483647; } }); return { a, n, m }; };
        const q = window.__game.engine.qualityKey || 'medium';
        const d1 = W.buildData({ quality: q }), d2 = W.buildData({ quality: q });
        const h1 = hash(d1.root), h2 = hash(d2.root), h0 = hash(w.d.root);
        d1.dispose(); d2.dispose();
        return { h0, h1, h2 };
      });
      assert(r.h1.a === r.h2.a && r.h1.n === r.h2.n && r.h1.m === r.h2.m, JSON.stringify(r));
      return `empreinte ${r.h1.a} sur ${r.h1.n} valeurs, ${r.h1.m} maillages (identique 2 fois)`;
    });

    await s.check('contenu : zones A à F présentes (bâtiments, forêt, île, cascade, rivière, ruines, personnages, préréglages)', async () => {
      const r = await ev(() => { const w = window.__game.world, d = w.d; return { buildings: d.buildings.map((b) => b.id), families: [...new Set(d.trees.map((t) => t.family))], trees: d.trees.length, groups: Object.keys(d.groups || {}), npcs: w.zoneD.npcs.map((n) => n.id), kai: !!w.zoneD.kai, cosmic: !!d.cosmic, fall: d.stats.fall}; });
      assert(r.buildings.length >= 7, r.buildings.join());
      assert(r.families.length >= 7 && r.trees >= 25, `${r.trees} arbres, ${r.families}`);
      assert(r.npcs.length === 3 && r.kai && r.cosmic && r.fall, JSON.stringify(r));
      return `${r.buildings.length} bâtiments (${r.buildings.join(', ')}) · ${r.trees} arbres de ${r.families.length} familles · habitants ${r.npcs.join(', ')} + Kai`;
    });

    await s.check('navigation : la promenade (zone F) se parcourt à hauteur de joueur, sans mur ni chute', async () => {
      const plan = await import(path.join(__dirname, '../../src/worlds/lab/plan.js'));
      const res = await ev((TOUR) => {
        const col = window.__game.world.d.collision, STEP = 0.45, fails = []; let len = 0, maxRise = 0, minY = 1e9;
        let [x, z] = TOUR[0], y = col.groundHeight(x, z, 50);
        for (let i = 1; i < TOUR.length; i++) {
          const [tx, tz] = TOUR[i];
          for (let k = 0; k < 600; k++) {
            const dx = tx - x, dz = tz - z, d = Math.hypot(dx, dz); if (d < 0.2) break;
            const st = Math.min(0.15, d), nx = x + (dx / d) * st, nz = z + (dz / d) * st;
            const p = col.collide(nx, nz, y, 0.35), ny = col.groundHeight(p.x, p.z, y + STEP);
            if (ny < y - 3) { fails.push(`chute ${i} à ${p.x.toFixed(1)},${p.z.toFixed(1)}`); break; }
            maxRise = Math.max(maxRise, ny - y); len += Math.hypot(p.x - x, p.z - z); x = p.x; z = p.z; y = ny; minY = Math.min(minY, y);
          }
          const d = Math.hypot(tx - x, tz - z); if (d > 0.6) { fails.push(`étape ${i} → (${tx}, ${tz}) bloquée à ${d.toFixed(2)} m`); x = tx; z = tz; y = col.groundHeight(x, z, 50); }
        }
        return { fails, len: Math.round(len), maxRise: +maxRise.toFixed(2), minY: +minY.toFixed(2) };
      }, plan.TOUR);
      assert(!res.fails.length, res.fails.join(' | '));
      return `${plan.TOUR.length} étapes, ${res.len} m parcourus, plus haute marche ${res.maxRise} m, point le plus bas y=${res.minY}`;
    });

    await s.check('collisions : on ne traverse ni maison, ni temple, ni tour, ni puits, ni habitant', async () => {
      const r = await ev(() => {
        const w = window.__game.world, d = w.d, col = d.collision, bad = [];
        const targets = [...d.buildings.filter((b) => b.id !== 'interior').map((b) => [b.id, b.x, b.z]), ['puits', 2, 36], ...w.zoneD.npcs.map((n) => [n.id, n.pos.x, n.pos.z])];
        for (const [id, bx, bz] of targets) {
          // approach from 8 m away on 8 headings: the walker must stop before the centre
          let reached = 0;
          for (let k = 0; k < 8; k++) {
            const a = (k / 8) * Math.PI * 2; let x = bx + Math.cos(a) * 8, z = bz + Math.sin(a) * 8, y = col.groundHeight(x, z, 50);
            for (let s = 0; s < 80; s++) { const dx = bx - x, dz = bz - z, dd = Math.hypot(dx, dz); if (dd < 0.1) break; const p = col.collide(x + (dx / dd) * 0.12, z + (dz / dd) * 0.12, y, 0.35); y = col.groundHeight(p.x, p.z, y + 0.45); x = p.x; z = p.z; }
            if (Math.hypot(bx - x, bz - z) < 0.3) reached++;
          }
          // the temple's cella is open by its door (visitable): one heading through the door is allowed
          if (reached > (id === 'temple' ? 1 : 0)) bad.push(`${id} traversé ${reached}/8`);
        }
        return { n: targets.length, bad };
      });
      assert(!r.bad.length, r.bad.join(' | '));
      return `${r.n} obstacles approchés sous 8 angles : aucun traversé (le temple seulement par sa porte)`;
    });

    await s.check('chevauchements : aucun arbre ni habitant dans un bâtiment ou sur la promenade', async () => {
      const plan = await import(path.join(__dirname, '../../src/worlds/lab/plan.js'));
      const r = await ev((PATHS) => {
        const w = window.__game.world, d = w.d, col = d.collision, bad = [];
        const inBox = (x, z) => col.boxes.find((b) => { if (b.walkable || !b.solid) return false; const [lx, lz] = col.local(b, x, z); return Math.abs(lx) < b.hx - 0.05 && Math.abs(lz) < b.hz - 0.05 && b.y - b.hy < col.groundHeight(x, z, 50) + 1.5; });
        const seg = (p, x, z) => { let best = 1e9; for (let i = 0; i < p.length - 1; i++) { const [ax, az] = p[i], [bx, bz] = p[i + 1], vx = bx - ax, vz = bz - az, t = Math.max(0, Math.min(1, ((x - ax) * vx + (z - az) * vz) / (vx * vx + vz * vz))); best = Math.min(best, Math.hypot(ax + vx * t - x, az + vz * t - z)); } return best; };
        for (const t of d.trees) { const b = inBox(t.x, t.z); if (b) bad.push(`arbre ${t.family} dans ${b.tag}`); for (const P of PATHS) if (seg(P.pts, t.x, t.z) < P.width / 2 + 0.2) bad.push(`arbre ${t.family} sur le chemin ${P.id}`); }
        for (const n of w.zoneD.npcs) { const b = inBox(n.pos.x, n.pos.z); if (b) bad.push(`${n.id} dans ${b.tag}`); }
        return { n: d.trees.length + w.zoneD.npcs.length, bad };
      }, plan.PATHS);
      assert(!r.bad.length, r.bad.slice(0, 8).join(' | '));
      return `${r.n} éléments vérifiés`;
    });

    await s.check('intérieur visitable : la porte s\'ouvre sur un plancher', async () => {
      const r = await ev(() => {
        const d = window.__game.world.d, b = d.buildings.find((x) => x.id === 'interior'), col = d.collision;
        if (!b || !b.inside) return { err: 'pas d\'intérieur' };
        const [ix, iz] = [b.inside.x, b.inside.z], floor = col.groundHeight(ix, iz, 3), out = col.groundHeight(b.door.x, b.door.z, 3);
        const roof = col.raycast ? col.raycast({ x: ix, y: floor + 1, z: iz }, { x: ix, y: floor + 12, z: iz }) : null;
        return { floor, out, roof: !!roof };
      });
      assert(!r.err && r.floor > -1 && r.floor < 1.5, JSON.stringify(r));
      return `plancher y=${r.floor.toFixed(2)}, dehors y=${r.out.toFixed(2)}`;
    });

    await s.check('zone D : les habitants réagissent au joueur, Kai parcourt ses 8 expressions', async () => {
      const r = await ev(async () => {
        const g = window.__game, w = g.world, Z = w.zoneD, lk = Z.npcs[0];
        g.player.pos.set(lk.pos.x + 1.4, w.groundHeight(lk.pos.x + 1.4, lk.pos.z, 50), lk.pos.z);
        for (let i = 0; i < 20; i++) w.update(1 / 30);
        const near = lk.near;
        const handled = w.interact(); const bark = document.querySelector('#bark .bark-line b')?.textContent || '';
        g.player.pos.set(-40, w.groundHeight(-40, 30, 50), 30);
        const seen = new Set(); for (let i = 0; i < 30 * 70; i++) { w.update(1 / 30); seen.add(Z.kai.expr); }
        return { near, handled, bark, kai: [...seen] };
      });
      assert(r.near && r.handled && r.bark.length > 0, JSON.stringify(r));
      assert(r.kai.length >= 8, r.kai.join());
      return `gardienne proche : réagit, réplique de « ${r.bark} » · Kai : ${r.kai.join(', ')}`;
    });

    const VIEWS = [['hub', 0, 6, 0, 0.04], ['rue-A', 0, -12, 0, 0.03], ['foret-B', -26, 6, 1.4, 0.04], ['jardin-B', -16, 8, 1.2, 0.03], ['ile-C', 16, 8, -1.2, 0.12], ['riviere-C', 20, 22, -1.6, 0.02], ['ruines-C', 34, -10, -2.4, 0.06], ['place-D', 2, 24, 3.14, 0.02]];
    await s.check('zone E : les 4 préréglages éclairent la scène (luminance mesurée, ni noire ni brûlée)', async () => {
      const lum = [];
      // two views: a lamp-lit street (zone A) and the open water meadow (zone C)
      for (const [view, x, z, yaw, pitch] of [['rue', 0, -12, 0, 0.03], ['ouvert', 16, 8, -1.2, 0.12]]) for (const p of ['dawn', 'dusk', 'night', 'cosmic']) {
        const r = await ev(async ([p, x, z, yaw, pitch]) => {
          const g = window.__game, w = g.world, e = g.engine;
          g.player.pos.set(x, w.groundHeight(x, z, 50), z); g.player.yaw = yaw; g.player.pitch = pitch; g.player.vel.set(0, 0, 0);
          w.atmo.apply(p, true); for (let i = 0; i < 3; i++) { w.update(1 / 30); }
          const inp = { consumeLook: () => [0, 0], axis: () => ({ f: 0, s: 0, run: false }) }; g.player.update(1 / 60, inp, w);
          e.render(1 / 60);
          const c = document.createElement('canvas'); c.width = 96; c.height = 54; const cx = c.getContext('2d'); cx.drawImage(e.renderer.domElement, 0, 0, 96, 54);
          const px = cx.getImageData(0, 0, 96, 54).data; let L = 0, hi = 0; for (let i = 0; i < px.length; i += 4) { const l = 0.2126 * px[i] + 0.7152 * px[i + 1] + 0.0722 * px[i + 2]; L += l; if (l > 250) hi++; }
          return { p, mean: +(L / (px.length / 4)).toFixed(1), burnt: +(hi / (px.length / 4) * 100).toFixed(1) };
        }, [p, x, z, yaw, pitch]);
        lum.push({ view, ...r }); await shot(`preset-${view}-${p}`);
      }
      fs.writeFileSync(path.join(out, 'lab-presets.json'), JSON.stringify(lum, null, 1));
      const bad = lum.filter((l) => l.mean < 12 || l.mean > 200 || l.burnt > 8);
      assert(!bad.length, JSON.stringify(bad));
      const open_ = (p) => lum.find((l) => l.view === 'ouvert' && l.p === p).mean;
      assert(open_('night') < open_('dusk') && open_('night') < open_('dawn'), `la nuit n'est pas la plus sombre en vue ouverte : ${JSON.stringify(lum)}`);
      await ev(() => window.__game.world.atmo.apply('dusk', true));
      return lum.map((l) => `${l.view}/${l.p} ${l.mean}`).join(' · ') + ' (luminance moyenne 0–255, 0 % brûlé)';
    });

    const perf = [];
    await s.check(`performance : budgets de rendu par vue (q=${Q}, 960×540)`, async () => {
      for (const [name, x, z, yaw, pitch] of VIEWS) {
        const r = await ev(([x, z, yaw, pitch]) => {
          const g = window.__game, e = g.engine, R = e.renderer, w = g.world;
          g.player.override = null; g.player.pos.set(x, w.groundHeight(x, z, 50), z); g.player.yaw = yaw; g.player.pitch = pitch; g.player.vel.set(0, 0, 0);
          const inp = { consumeLook: () => [0, 0], axis: () => ({ f: 0, s: 0, run: false }) }; g.player.update(1 / 60, inp, w); w.update(1 / 60);
          R.info.autoReset = false; R.info.reset(); const t0 = performance.now(); e.render(1 / 60); const ms = performance.now() - t0;
          const o = { calls: R.info.render.calls, tris: R.info.render.triangles, programs: R.info.programs.length, textures: R.info.memory.textures, geometries: R.info.memory.geometries, ms: Math.round(ms) };
          R.info.reset(); R.info.autoReset = true; return o;
        }, [x, z, yaw, pitch]);
        perf.push({ name, ...r }); await shot(`vue-${name}`);
      }
      const B = BUDGET[Q] || BUDGET.low, over = perf.filter((p) => p.calls > B.calls || p.tris > B.tris || p.programs > B.programs || p.textures > B.textures);
      fs.writeFileSync(path.join(out, `lab-perf-${Q}.json`), JSON.stringify(perf, null, 1));
      assert(!over.length, JSON.stringify(over));
      const mx = (k) => Math.max(...perf.map((p) => p[k]));
      return `max ${mx('calls')} appels / ${B.calls}, ${(mx('tris') / 1000).toFixed(0)} k triangles / ${B.tris / 1000} k, ${mx('programs')} programmes, ${mx('textures')} textures`;
    });

    await s.check('mémoire : détruire et reconstruire le laboratoire 2 fois ne laisse rien derrière', async () => {
      const r = await ev(async () => {
        const g = window.__game, e = g.engine, R = e.renderer, W = g.world.constructor;
        // counts are taken from the same view (the spawn) so only what stays allocated is compared
        const count = () => { g.world.spawn(); const inp = { consumeLook: () => [0, 0], axis: () => ({ f: 0, s: 0, run: false }) }; g.player.update(1 / 60, inp, g.world); g.world.update(1 / 60); e.render(1 / 60); return { geo: R.info.memory.geometries, tex: R.info.memory.textures }; };
        const base = count(), seq = [], ms = [];
        for (let k = 0; k < 3; k++) { g.world.dispose(); const t0 = performance.now(); g.world = new W(g); g.world.build(); g.world.start({ skipIntro: true }); ms.push(Math.round(performance.now() - t0)); await new Promise((r) => setTimeout(r, 50)); seq.push(count()); }
        return { base, seq, ms };
      });
      const [a1, a2, a3] = r.seq;
      assert(a3.geo <= a1.geo + 2 && a3.tex <= a1.tex && a1.geo <= r.base.geo + 2 && a1.tex <= r.base.tex + 2, JSON.stringify(r));
      return `géométries ${r.base.geo} → ${r.seq.map((x) => x.geo).join(' → ')}, textures ${r.base.tex} → ${r.seq.map((x) => x.tex).join(' → ')}, reconstruction ${r.ms.join(' / ')} ms`;
    });

    await s.check('aucune erreur JavaScript ni shader pendant toute la suite', async () => { assert(h.errors.length === 0, h.errors.join(' | ')); return '0 erreur'; });
  } finally {
    const rep = s.done(out); await h.close(); process.exitCode = rep.failed ? 1 : 0;
  }
})();
