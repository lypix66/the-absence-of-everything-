// Lab suite: ABSOLUTE_VISUAL_EVOLUTION_LAB (?world=lab), phase 06, in the REAL game.
// Every check measures something: hashes, counts, distances, heights, luminance, budgets.
// Usage: node tests/browser/lab.test.cjs [--out=dir] [--q=low] [--shots]
const { open, suite, assert } = require('./harness.cjs');
const path = require('path'), fs = require('fs');
const arg = (k, d) => (process.argv.find((a) => a.startsWith(`--${k}=`)) || '').split('=')[1] || d;
const out = arg('out', 'studio-out');
const Q = arg('q', 'low');
const SHOTS = process.argv.includes('--shots');

// budgets per view (renderer.info summed over every pass of one frame, 960x540). Measured in
// December 2026 on the lab (max over the 8 views: low 79 calls / 451 k tris / 45 programs / 26 textures,
// medium 82 / 605 k / 48 / 34, high 86 / 662 k / 48 / 34), then given ~20 % headroom on calls and
// triangles and a few slots on programs and textures (QA review: the first budgets were 2 to 3 times
// too wide to catch anything). The lab is denser than the chapter on purpose.
const BUDGET = { low: { calls: 96, tris: 560000, programs: 52, textures: 32 }, medium: { calls: 100, tris: 740000, programs: 54, textures: 40 }, high: { calls: 104, tris: 800000, programs: 54, textures: 40 } };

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
        // every position value and every instance matrix value enters the hash (no sampling)
        const hash = (root) => { let a = 0, n = 0, m = 0; root.traverse((o) => { if (!o.isMesh) return; m++; const p = o.geometry.attributes.position.array; for (let i = 0; i < p.length; i++) { a = (a * 31 + Math.round(p[i] * 1000)) % 2147483647; n++; } if (o.isInstancedMesh) { const im = o.instanceMatrix.array; for (let i = 0; i < o.count * 16; i++) { a = (a * 31 + Math.round(im[i] * 1000)) % 2147483647; n++; } } }); return { a, n, m }; };
        const q = window.__game.engine.qualityKey || 'medium';
        const d1 = W.buildData({ quality: q }), d2 = W.buildData({ quality: q });
        // the loaded world is compared on its built areas (d.groups + cosmic): its root also holds the zone D
        // characters and Kai, added after the build, which the bare buildData() does not create
        const areas = (d) => ({ traverse: (f) => { for (const g of Object.values(d.groups)) g.traverse(f); d.root.getObjectByName('cosmic')?.traverse(f); } });
        const h1 = hash(areas(d1)), h2 = hash(areas(d2)), h0 = hash(areas(w.d));
        d1.dispose(); d2.dispose();
        return { h0, h1, h2 };
      });
      assert(r.h1.a === r.h2.a && r.h1.n === r.h2.n && r.h1.m === r.h2.m, JSON.stringify(r));
      assert(r.h0.a === r.h1.a && r.h0.n === r.h1.n, 'le monde chargé diffère d\'une reconstruction : ' + JSON.stringify(r));
      return `empreinte ${r.h1.a} sur ${r.h1.n} valeurs, ${r.h1.m} maillages (identique 3 fois : monde chargé + 2 reconstructions)`;
    });

    await s.check('contenu : zones A à F présentes (bâtiments, forêt, île, cascade, rivière, ruines, personnages, préréglages)', async () => {
      const r = await ev(() => { const w = window.__game.world, d = w.d; return { buildings: d.buildings.map((b) => b.id), families: [...new Set(d.trees.map((t) => t.family))], trees: d.trees.length, groups: Object.keys(d.groups || {}), npcs: w.zoneD.npcs.map((n) => n.id), kai: !!w.zoneD.kai, cosmic: !!d.cosmic, fall: d.stats.fall}; });
      const need = ['temple', 'interior', 'pavilion', 'observatory', 'fantasy'], miss = need.filter((id) => !r.buildings.includes(id));
      assert(!miss.length && r.buildings.length >= 10, 'bâtiments manquants : ' + miss.join() + ' / ' + r.buildings.join());
      assert(r.families.length >= 8 && r.trees >= 25, `${r.trees} arbres, ${r.families}`);
      const groupsNeed = ['A', 'B', 'C-ruins', 'D', 'paths', 'cliffs', 'mesa'], gmiss = groupsNeed.filter((k) => !r.groups.includes(k));
      assert(!gmiss.length, 'groupes manquants : ' + gmiss.join() + ' / ' + r.groups.join());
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
        // every building (the open pavilion excepted: its columns are tested as obstacles), the well, the inhabitants
        const targets = [...d.buildings.filter((b) => !b.open).map((b) => [b.id, b.x, b.z]), ...w.zoneD.npcs.map((n) => [n.id, n.pos.x, n.pos.z])];
        const doors = {};
        for (const [id, bx, bz] of targets) {
          // approach from 8 m away on 8 headings: the walker must stop before the centre
          let reached = 0;
          for (let k = 0; k < 8; k++) {
            const a = (k / 8) * Math.PI * 2; let x = bx + Math.cos(a) * 8, z = bz + Math.sin(a) * 8, y = col.groundHeight(x, z, 50);
            for (let s = 0; s < 80; s++) { const dx = bx - x, dz = bz - z, dd = Math.hypot(dx, dz); if (dd < 0.1) break; const p = col.collide(x + (dx / dd) * 0.12, z + (dz / dd) * 0.12, y, 0.35); y = col.groundHeight(p.x, p.z, y + 0.45); x = p.x; z = p.z; }
            if (Math.hypot(bx - x, bz - z) < 0.3) { reached++; doors[id] = (doors[id] || []).concat(+(a * 180 / Math.PI).toFixed(0)); }
          }
          // the temple cella and the interior house are visitable by their door: at most one heading, and it
          // must be the one facing the door (the temple opens to the street, -z side = heading 90°; the
          // interior's door is measured from its recorded door point)
          const b = d.buildings.find((q) => q.id === id), doorA = b?.door ? (Math.atan2(b.door.z - bz, b.door.x - bx) * 180 / Math.PI + 360) % 360 : id === 'temple' ? 90 : null;
          const ok = (deg) => doorA !== null && Math.abs(((deg - doorA + 540) % 360) - 180) <= 46;
          if (reached > (doorA !== null ? 1 : 0) || (reached && !doors[id].every(ok))) bad.push(`${id} traversé ${reached}/8 (${(doors[id] || []).join('°, ')}°, porte ${doorA}°)`);
        }
        return { n: targets.length, bad, doors };
      });
      assert(!r.bad.length, r.bad.join(' | '));
      return `${r.n} obstacles approchés sous 8 angles : aucun traversé, sauf par une porte (${Object.entries(r.doors).map(([k, v]) => k + ' ' + v.join('/') + '°').join(', ') || 'aucune'})`;
    });

    await s.check('chevauchements : aucun arbre ni habitant dans un bâtiment ou sur la promenade', async () => {
      const plan = await import(path.join(__dirname, '../../src/worlds/lab/plan.js'));
      const r = await ev((PATHS) => {
        const w = window.__game.world, d = w.d, col = d.collision, bad = [];
        const inBox = (x, z) => col.boxes.find((b) => { if (b.walkable || !b.solid) return false; const [lx, lz] = col.local(b, x, z); return Math.abs(lx) < b.hx - 0.05 && Math.abs(lz) < b.hz - 0.05 && b.y - b.hy < col.groundHeight(x, z, 50) + 1.5; });
        const seg = (p, x, z) => { let best = 1e9; for (let i = 0; i < p.length - 1; i++) { const [ax, az] = p[i], [bx, bz] = p[i + 1], vx = bx - ax, vz = bz - az, t = Math.max(0, Math.min(1, ((x - ax) * vx + (z - az) * vz) / (vx * vx + vz * vz))); best = Math.min(best, Math.hypot(ax + vx * t - x, az + vz * t - z)); } return best; };
        for (const t of d.trees) { const b = inBox(t.x, t.z); if (b) bad.push(`arbre ${t.family} dans ${b.tag}`); for (const P of PATHS) if (seg(P.pts, t.x, t.z) < P.width / 2 + 0.2) bad.push(`arbre ${t.family} sur le chemin ${P.id}`); }
        const inCyl = (x, z, self) => col.cylinders.find((c) => c.tag !== 'npc' && c.tag !== self && Math.hypot(c.x - x, c.z - z) < c.r + 0.25);
        for (const n of [...w.zoneD.npcs, { id: 'kai', pos: w.zoneD.kai.pos }]) {
          const b = inBox(n.pos.x, n.pos.z); if (b) bad.push(`${n.id} dans ${b.tag}`);
          const c = inCyl(n.pos.x, n.pos.z); if (c) bad.push(`${n.id} dans ${c.tag}`);
          for (const P of PATHS) if (seg(P.pts, n.pos.x, n.pos.z) < P.width / 2) bad.push(`${n.id} sur le chemin ${P.id}`);
        }
        return { n: d.trees.length + w.zoneD.npcs.length + 1, bad };
      }, plan.PATHS);
      assert(!r.bad.length, r.bad.slice(0, 8).join(' | '));
      return `${r.n} éléments vérifiés`;
    });

    await s.check('intérieur visitable : on entre par la porte, on marche sur le plancher, on monte à la mezzanine', async () => {
      const r = await ev(() => {
        const d = window.__game.world.d, b = d.buildings.find((x) => x.id === 'interior'), col = d.collision;
        if (!b || !b.inside || !b.stairWalk) return { err: 'pas d\'intérieur' };
        // a walker with the player's radius and step: door point → centre of the room → stair → mezzanine
        let x = b.door.x, z = b.door.z, y = col.groundHeight(x, z, 3); const out = y, trace = [], fails = [];
        const walk = (tx, tz, label) => { for (let k = 0; k < 400; k++) { const dx = tx - x, dz = tz - z, dd = Math.hypot(dx, dz); if (dd < 0.15) break; const st = Math.min(0.12, dd), p = col.collide(x + (dx / dd) * st, z + (dz / dd) * st, y, 0.3); y = col.groundHeight(p.x, p.z, y + 0.45); x = p.x; z = p.z; } const left = Math.hypot(tx - x, tz - z); if (left > 0.5) fails.push(`${label} bloqué à ${left.toFixed(2)} m`); trace.push(`${label} y=${y.toFixed(2)}`); };
        walk(b.inside.x, b.inside.z, 'centre'); const floor = y;
        for (const [i, p] of b.stairWalk.entries()) walk(p.x, p.z, i === 0 ? 'pied de l\'escalier' : i === b.stairWalk.length - 1 ? 'mezzanine' : 'marche ' + i);
        const mezz = y, under = col.groundHeight(b.mezz.x, b.mezz.z, floor + 1);
        return { out, floor, mezz, under, mezzY: b.mezzY, fails, trace };
      });
      assert(!r.err && !r.fails.length, JSON.stringify(r));
      assert(r.floor - r.out > 0.15, `le plancher (y=${r.floor}) n'est pas au-dessus du sol extérieur (y=${r.out})`);
      assert(r.mezz - r.floor > 2 && Math.abs(r.mezz - r.mezzY) < 0.3, `mezzanine non atteinte : ${JSON.stringify(r)}`);
      assert(Math.abs(r.under - r.floor) < 0.1, `sous la mezzanine, on doit rester au plancher : ${JSON.stringify(r)}`);
      return `dehors y=${r.out.toFixed(2)} → plancher y=${r.floor.toFixed(2)} → mezzanine y=${r.mezz.toFixed(2)} (escalier gravi)`;
    });

    await s.check('zone D : chaque habitant réagit sous 5 m et pas au-delà, dit sa réplique ; Kai parcourt ses 8 expressions et 4 gestes', async () => {
      const r = await ev(async () => {
        const g = window.__game, w = g.world, Z = w.zoneD, res = [];
        const at = (x, z) => { g.player.pos.set(x, w.groundHeight(x, z, 50), z); for (let i = 0; i < 20; i++) w.update(1 / 30); };
        for (const n of Z.npcs) {
          const ux = 1, far = 6.5, near = 1.4;
          at(n.pos.x + ux * far, n.pos.z); const farState = { near: n.near };
          at(n.pos.x + ux * near, n.pos.z); const nearState = { near: n.near };
          document.querySelectorAll('#bark .bark-line').forEach((e) => e.remove());
          const handled = w.interact(), line = document.querySelector('#bark .bark-line');
          const text = line ? line.textContent.replace(line.querySelector('b')?.textContent || '', '').trim() : '';
          res.push({ id: n.id, farReacts: farState.near, nearReacts: nearState.near, handled, text, expected: n.spec.bark });
          at(n.pos.x + 12, n.pos.z + 12);
        }
        g.player.pos.set(-40, w.groundHeight(-40, 30, 50), 30);
        const seen = new Set(), gest = new Set(); const orig = Z.kai.gestureDo.bind(Z.kai); Z.kai.gestureDo = (k, s) => { gest.add(k); return orig(k, s); };
        for (let i = 0; i < 30 * 80; i++) { w.update(1 / 30); seen.add(Z.kai.expr); }
        Z.kai.gestureDo = orig;
        return { res, kai: [...seen], gest: [...gest] };
      });
      for (const n of r.res) {
        assert(!n.farReacts, `${n.id} réagit à 6,5 m`);
        assert(n.nearReacts && n.handled, `${n.id} ne réagit pas à 1,4 m : ${JSON.stringify(n)}`);
        assert(n.text.includes(n.expected.slice(0, 20)), `${n.id} : réplique « ${n.text} » au lieu de « ${n.expected} »`);
      }
      assert(r.kai.length >= 8, r.kai.join());
      assert(['wave', 'point', 'shrug', 'hold'].every((k) => r.gest.includes(k)), 'gestes de Kai : ' + r.gest.join());
      return r.res.map((n) => `${n.id} : rien à 6,5 m, réagit à 1,4 m, « ${n.text.slice(0, 32)}… »`).join(' · ') + ` · Kai : ${r.kai.length} expressions, gestes ${r.gest.join(', ')}`;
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
      const m = (v, p) => lum.find((l) => l.view === v && l.p === p).mean;
      // night is the darkest preset in BOTH views (the lamp-lit street included)
      for (const v of ['rue', 'ouvert']) assert(m(v, 'night') < m(v, 'dusk') && m(v, 'night') < m(v, 'dawn') && m(v, 'night') < m(v, 'cosmic'), `la nuit n'est pas la plus sombre en vue ${v} : ${JSON.stringify(lum)}`);
      // the 4 presets are distinct: each pair differs by at least 3 luminance levels in at least one view
      const P4 = ['dawn', 'dusk', 'night', 'cosmic'];
      for (let i = 0; i < 4; i++) for (let j = i + 1; j < 4; j++) assert(Math.max(...['rue', 'ouvert'].map((v) => Math.abs(m(v, P4[i]) - m(v, P4[j])))) >= 3, `${P4[i]} et ${P4[j]} indiscernables : ${JSON.stringify(lum)}`);
      // the transition is gradual: halfway through a dusk → night blend, the open view sits between the two
      const mid = await ev(async ([x, z, yaw, pitch]) => {
        const g = window.__game, w = g.world, e = g.engine; g.player.pos.set(x, w.groundHeight(x, z, 50), z); g.player.yaw = yaw; g.player.pitch = pitch;
        w.atmo.apply('dusk', true); w.atmo.apply('night'); for (let i = 0; i < 18; i++) w.atmo.update(1 / 30);
        const k = w.atmo.k; const inp = { consumeLook: () => [0, 0], axis: () => ({ f: 0, s: 0, run: false }) }; g.player.update(1 / 60, inp, w); e.render(1 / 60);
        const c = document.createElement('canvas'); c.width = 96; c.height = 54; const cx = c.getContext('2d'); cx.drawImage(e.renderer.domElement, 0, 0, 96, 54);
        const px = cx.getImageData(0, 0, 96, 54).data; let L = 0; for (let i = 0; i < px.length; i += 4) L += 0.2126 * px[i] + 0.7152 * px[i + 1] + 0.0722 * px[i + 2];
        return { k: +k.toFixed(2), mean: +(L / (px.length / 4)).toFixed(1) };
      }, [16, 8, -1.2, 0.12]);
      assert(mid.k > 0.05 && mid.k < 1 && mid.mean < m('ouvert', 'dusk') - 1 && mid.mean > m('ouvert', 'night') + 1, `transition non progressive : ${JSON.stringify(mid)}`);
      await ev(() => window.__game.world.atmo.apply('dusk', true));
      const maxBurnt = Math.max(...lum.map((l) => l.burnt));
      return lum.map((l) => `${l.view}/${l.p} ${l.mean}`).join(' · ') + ` (luminance moyenne 0–255, brûlé max ${maxBurnt} %) · transition crépuscule→nuit à ${Math.round(mid.k * 100)} % : ${mid.mean}`;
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
      const B = BUDGET[Q] || BUDGET.low, over = perf.filter((p) => p.calls > B.calls || p.tris > B.tris || p.programs > B.programs || p.textures > B.textures || p.geometries > 400);
      fs.writeFileSync(path.join(out, `lab-perf-${Q}.json`), JSON.stringify(perf, null, 1));
      assert(!over.length, JSON.stringify(over));
      const mx = (k) => Math.max(...perf.map((p) => p[k]));
      return `max ${mx('calls')} appels / ${B.calls}, ${(mx('tris') / 1000).toFixed(0)} k triangles / ${B.tris / 1000} k, ${mx('programs')} programmes, ${mx('textures')} textures`;
    });

    await s.check('mémoire : détruire et reconstruire le laboratoire 3 fois ne laisse rien derrière', async () => {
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
