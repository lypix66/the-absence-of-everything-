// District suite: the Quartier de la Veille (?world=quartier), in the REAL game
// (Engine, Player, Input, UI, Inhabitants). A map is not "done" because it loads:
// every check below measures something (distances, heights, events, counts, budgets).
// Usage: node tests/browser/district.test.cjs [--out=dir] [--q=low]
const { open, suite, assert } = require('./harness.cjs');
const arg = (k, d) => (process.argv.find((a) => a.startsWith(`--${k}=`)) || '').split('=')[1] || d;
const out = arg('out', 'studio-out');
const Q = arg('q', 'low');

// budgets per view (renderer.info summed over every pass of one frame, 960x540)
const BUDGET = { low: { calls: 200, tris: 700000, programs: 40, textures: 64 }, medium: { calls: 230, tris: 850000, programs: 40, textures: 64 } };

// OBB / circle overlap in the XZ plane (footprints from build.js)
function corners(f) {
  const c = Math.cos(f.ry), s = Math.sin(f.ry);
  return [[-f.hw, -f.hd], [f.hw, -f.hd], [f.hw, f.hd], [-f.hw, f.hd]].map(([lx, lz]) => [f.x + lx * c + lz * s, f.z - lx * s + lz * c]);
}
function overlap(a, b, margin = 0.05) {
  if (a.round && b.round) return Math.hypot(a.x - b.x, a.z - b.z) < a.round + b.round - margin;
  if (a.round || b.round) {
    const [c, o] = a.round ? [a, b] : [b, a];
    const dx = c.x - o.x, dz = c.z - o.z, co = Math.cos(o.ry), si = Math.sin(o.ry);
    const lx = dx * co - dz * si, lz = dx * si + dz * co;
    const qx = Math.max(-o.hw, Math.min(o.hw, lx)), qz = Math.max(-o.hd, Math.min(o.hd, lz));
    return Math.hypot(lx - qx, lz - qz) < c.round - margin;
  }
  const A = corners(a), B = corners(b);
  for (const P of [A, B]) for (let i = 0; i < 4; i++) {
    const [x1, z1] = P[i], [x2, z2] = P[(i + 1) % 4], nx = z2 - z1, nz = x1 - x2;
    const pa = A.map(([x, z]) => x * nx + z * nz), pb = B.map(([x, z]) => x * nx + z * nz), L = Math.hypot(nx, nz);
    if (Math.max(...pa) < Math.min(...pb) + margin * L || Math.max(...pb) < Math.min(...pa) + margin * L) return false;
  }
  return true;
}

(async () => {
  const s = suite('district'); require('fs').mkdirSync(out, { recursive: true });
  const h = await open(`index.html?world=quartier&q=${Q}&debug=autostart,skipintro`, { width: 960, height: 540 });
  const page = h.page, ev = (f, a) => page.evaluate(f, a);
  try {
    await s.check('chargement : le quartier se construit dans le moteur du jeu, sans erreur, avec le contrat de monde complet', async () => {
      await page.waitForFunction(() => window.__game?.world?.d && window.__game.mode === 'play', null, { timeout: 240000 });
      const r = await ev(() => { const w = window.__game.world; return { name: w.name, ms: w.buildMs, api: ['build', 'start', 'update', 'groundHeight', 'collide', 'interact', 'dispose', 'onSize', 'titleCamera'].filter((k) => typeof w[k] !== 'function'), stats: w.d.stats }; });
      assert(r.name === 'quartier' && r.api.length === 0, JSON.stringify(r.api));
      assert(h.errors.length === 0, h.errors.join(' | '));
      return `construit en ${r.ms} ms · ${r.stats.buildings} bâtiments · ${r.stats.emitters} sources de lumière · ${r.stats.colliders.boxes + r.stats.colliders.cylinders} collisions`;
    });

    const data = await ev(() => { const d = window.__game.world.d; return { buildings: d.buildings.map((b) => ({ id: b.id, hero: b.hero, style: b.style, roof: b.roof, floors: b.floors, tint: b.tint, height: b.height, street: b.street, fp: b.footprint, door: [b.door.x, b.door.z] })) }; });
    const P = await import('../../src/worlds/district/plan.js');

    await s.check('plan : six bâtiments principaux de styles tous différents, habitations et commerces', async () => {
      const heroes = data.buildings.filter((b) => b.hero), styles = new Set(heroes.map((b) => b.style));
      const shops = P.HOUSES.filter((x) => x.shop).length + 2; // + gallery and workshop
      assert(heroes.length === 6 && styles.size === 6, [...styles].join());
      assert(data.buildings.length >= 20 && shops >= 8, `${data.buildings.length} bâtiments, ${shops} commerces`);
      return `héros : ${heroes.map((b) => b.style).join(', ')} · ${data.buildings.length} bâtiments dont ${shops} commerces`;
    });

    await s.check('plan : aucun bâtiment ne chevauche un autre ni la chaussée', async () => {
      const bad = [];
      for (let i = 0; i < data.buildings.length; i++) for (let j = i + 1; j < data.buildings.length; j++) if (overlap(data.buildings[i].fp, data.buildings[j].fp)) bad.push(`${data.buildings[i].id}×${data.buildings[j].id}`);
      const onStreet = [];
      for (const [id, st] of Object.entries(P.STREETS)) {
        const pts = []; for (let i = 0; i < st.path.length - 1; i++) { const [ax, az] = st.path[i], [bx, bz] = st.path[i + 1], n = Math.ceil(Math.hypot(bx - ax, bz - az) / 0.5); for (let k = 0; k <= n; k++) pts.push([ax + (bx - ax) * k / n, az + (bz - az) * k / n]); }
        for (const [x, z] of pts) for (const b of data.buildings) if (overlap({ x, z, round: st.width / 2 - 0.1 }, b.fp, 0)) { onStreet.push(`${b.id}@${id}`); break; }
      }
      assert(bad.length === 0, 'chevauchements : ' + bad.join(', '));
      assert(onStreet.length === 0, 'sur la chaussée : ' + [...new Set(onStreet)].join(', '));
      return `${data.buildings.length} emprises vérifiées deux à deux`;
    });

    await s.check('plan : pas de répétition (deux voisins de rue jamais identiques en style, toit et teinte)', async () => {
      const bad = [];
      for (const st of ['main', 'west', 'east']) for (const side of ['west', 'east', 'north', 'south']) {
        const row = P.HOUSES.map((x, i) => ({ ...x, i })).filter((x) => x.street === st && x.side === side).sort((a, b) => a.s - b.s);
        for (let i = 1; i < row.length; i++) { const a = row[i - 1].p, b = row[i].p; if (a.style === b.style && a.roof === b.roof && a.tint === b.tint) bad.push(`${st}/${side}#${i}`); }
      }
      const eq3 = []; // never three equal heights in a row
      for (const st of ['main', 'west']) for (const side of ['west', 'east', 'north', 'south']) {
        const row = P.HOUSES.filter((x) => x.street === st && x.side === side).sort((a, b) => a.s - b.s);
        for (let i = 2; i < row.length; i++) if (row[i].p.floors === row[i - 1].p.floors && row[i].p.floors === row[i - 2].p.floors) eq3.push(`${st}/${side}#${i}`);
      }
      assert(!bad.length && !eq3.length, JSON.stringify({ bad, eq3 }));
      const keys = new Set(data.buildings.map((b) => `${b.style}/${b.roof}/${b.floors}/${b.tint}`));
      return `${keys.size} combinaisons distinctes pour ${data.buildings.length} bâtiments`;
    });

    // ---------------------------------------------------------------- walking (the real Player on the real world)
    const walk = async (tour, { maxT = 40 } = {}) => ev(async ([tour, maxT]) => {
      const g = window.__game, w = g.world, pl = g.player, dt = 1 / 30;
      const input = { f: 1, consumeLook: () => [0, 0], axis() { return { f: this.f, s: 0, run: false }; } };
      const zones = new Set(), log = []; let t = 0, minY = Infinity, maxY = -Infinity;
      pl.override = null; pl.pos.set(tour[0][0], w.groundHeight(tour[0][0], tour[0][1], 50), tour[0][1]); pl.vel.set(0, 0, 0);
      for (let i = 1; i < tour.length; i++) {
        const [tx, tz] = tour[i]; let best = Infinity, since = 0, tt = 0, ok = false;
        while (tt < maxT) {
          const dx = tx - pl.pos.x, dz = tz - pl.pos.z, d = Math.hypot(dx, dz);
          if (d < 0.7) { ok = true; break; }
          pl.yaw = Math.atan2(-dx, -dz); input.f = Math.min(1, d / 1.5 + 0.3);
          pl.update(dt, input, w); w.update(dt); tt += dt; t += dt;
          zones.add(w.d.zoneAt(pl.pos.x, pl.pos.z)); minY = Math.min(minY, pl.pos.y); maxY = Math.max(maxY, pl.pos.y);
          if (d < best - 0.05) { best = d; since = 0; } else if ((since += dt) > 4) break;
        }
        log.push({ to: [tx, tz], ok, at: [+pl.pos.x.toFixed(2), +pl.pos.z.toFixed(2)], t: +tt.toFixed(1) });
        if (!ok) break;
      }
      return { log, zones: [...zones], t: +t.toFixed(1), minY: +minY.toFixed(2), maxY: +maxY.toFixed(2), respawns: w.respawns || 0 };
    }, [tour, maxT]);

    await s.check('jouabilité : parcours complet à pied (porte → rue → place → ruelle → jardin → ruelle est → quai → pont → belvédère)', async () => {
      const r = await walk(P.TOUR);
      const fail = r.log.find((l) => !l.ok);
      assert(!fail, `bloqué vers ${JSON.stringify(fail?.to)} à ${JSON.stringify(fail?.at)}`);
      const need = ['main', 'plaza', 'west', 'garden', 'east', 'quay', 'bridge', 'belvedere'];
      const miss = need.filter((z) => !r.zones.includes(z));
      assert(!miss.length && r.respawns === 0 && r.minY > -0.5, JSON.stringify({ miss, respawns: r.respawns, minY: r.minY }));
      const len = P.TOUR.slice(1).reduce((a, p, i) => a + Math.hypot(p[0] - P.TOUR[i][0], p[1] - P.TOUR[i][1]), 0);
      return `${P.TOUR.length - 1} étapes, ${len.toFixed(0)} m en ${r.t} s de jeu · zones : ${r.zones.filter((z) => z !== 'outskirts').join(', ')} · hauteur ${r.minY}…${r.maxY} m (pont)`;
    });

    await s.check('collisions : chaque bâtiment principal arrête le joueur à sa façade', async () => {
      const r = await ev(() => {
        const g = window.__game, w = g.world, pl = g.player, input = { consumeLook: () => [0, 0], axis: () => ({ f: 1, s: 0, run: true }) };
        return w.d.buildings.filter((b) => b.hero).map((b) => {
          // start 6 m in front of the facade, 1.4 m off the door axis, run straight at the building's centre for 4 s
          const fx = Math.sin(b.ry), fz = Math.cos(b.ry), sx = b.x + fx * 6 + fz * 1.4, sz = b.z + fz * 6 - fx * 1.4, f = b.footprint;
          pl.pos.set(sx, w.groundHeight(sx, sz, 50), sz); pl.vel.set(0, 0, 0);
          let minC = Infinity;
          for (let i = 0; i < 120; i++) { pl.yaw = Math.atan2(-(f.x - pl.pos.x), -(f.z - pl.pos.z)); pl.update(1 / 30, input, w); minC = Math.min(minC, Math.hypot(pl.pos.x - f.x, pl.pos.z - f.z)); }
          const into = (pl.pos.x - b.x) * fx + (pl.pos.z - b.z) * fz; // signed distance in front of the facade line
          // a round hall stops you at its wall; the arcade lets you into its covered gallery (2.2 m), not further
          const ok = f.round ? minC > f.round + 0.3 : b.style === 'arcade' ? into > -2.2 + 0.3 : into > 0.2;
          return { id: b.id, into: +into.toFixed(2), centre: +minC.toFixed(2), ok };
        });
      });
      const bad = r.filter((x) => !x.ok);
      assert(!bad.length, JSON.stringify(bad));
      return r.map((x) => `${x.id} ${x.into} m`).join(' · ') + ' (devant la façade ; la galerie couverte est praticable)';
    });

    await s.check('collisions : impossible de tomber dans le canal ou du plateau (parapets, bord du monde)', async () => {
      const tries = [
        { name: 'quai ouest → canal', from: [31, 12], dir: [1, 0] }, { name: 'quai est → canal', from: [45, -14], dir: [-1, 0] },
        { name: 'belvédère → vide', from: [57, 1], dir: [1, 0] }, { name: 'porte → vide', from: [0, 55], dir: [0, 1] },
        { name: 'forêt nord → vide', from: [-8, -26], dir: [0, -1] }, { name: 'jardin → vide (ouest)', from: [-46, -4], dir: [-1, 0] },
      ];
      const r = await ev((tries) => {
        const g = window.__game, w = g.world, pl = g.player, input = { consumeLook: () => [0, 0], axis: () => ({ f: 1, s: 0, run: true }) };
        return tries.map((t) => {
          pl.pos.set(t.from[0], w.groundHeight(t.from[0], t.from[1], 50), t.from[1]); pl.vel.set(0, 0, 0); pl.yaw = Math.atan2(-t.dir[0], -t.dir[1]);
          let minY = Infinity; for (let i = 0; i < 300; i++) { pl.update(1 / 30, input, w); minY = Math.min(minY, pl.pos.y); }
          return { name: t.name, y: +minY.toFixed(2), at: [+pl.pos.x.toFixed(1), +pl.pos.z.toFixed(1)], zone: w.d.zoneAt(pl.pos.x, pl.pos.z) };
        });
      }, tries);
      const bad = r.filter((x) => x.y < -0.6 || x.zone === 'void');
      assert(!bad.length, JSON.stringify(bad));
      return r.map((x) => `${x.name} : arrêté en ${x.at.join(',')}`).join(' · ');
    });

    await s.check('pont : le tablier est praticable et bombé au-dessus de l\'eau', async () => {
      const r = await ev(() => { const w = window.__game.world; return [30.4, 34, 38, 42, 45.6].map((x) => +w.groundHeight(x, 0, 5).toFixed(2)); });
      assert(r[2] > r[0] + 0.2 && r.every((y) => y > -0.1), JSON.stringify(r));
      return `hauteur du tablier : ${r.join(' → ')} m (eau à ${P.CANAL.water} m)`;
    });

    await s.check('habitants : ils vivent (déplacements), restent hors des murs, et parlent quand on les écoute', async () => {
      const r = await ev(async () => {
        const g = window.__game, w = g.world, people = w.people, before = people.map((p) => p.pos.clone());
        for (let i = 0; i < 600; i++) for (const p of people) p.update(1 / 30, i / 30, { player: g.player, ground: w.ground, conversing: false });
        const moved = people.filter((p, i) => p.pos.distanceTo(before[i]) > 1).length;
        const inside = people.filter((p) => w.d.buildings.some((b) => { const f = b.footprint; if (f.round) return Math.hypot(p.pos.x - f.x, p.pos.z - f.z) < f.round - 0.3; const c = Math.cos(f.ry), s = Math.sin(f.ry), dx = p.pos.x - f.x, dz = p.pos.z - f.z; return Math.abs(dx * c - dz * s) < f.hw - 0.3 && Math.abs(dx * s + dz * c) < f.hd - 0.3; })).map((p) => p.id);
        // talk to the elder by the fountain
        const p4 = people.find((p) => p.id === 'p4'); g.player.pos.set(p4.pos.x + 1.2, 0, p4.pos.z + 1.2);
        const said = w.interact(); await new Promise((r) => setTimeout(r, 300));
        const text = document.getElementById('subtitle')?.textContent || document.querySelector('.bark, #bark')?.textContent || '';
        return { n: people.length, moved, inside, said, text };
      });
      assert(r.n >= 15 && r.moved >= 5 && r.inside.length === 0 && r.said, JSON.stringify(r));
      assert(P.BARKS.p4.some((l) => r.text.includes(l.slice(0, 12))), 'réplique affichée : ' + r.text);
      return `${r.n} habitants, ${r.moved} en mouvement après 20 s, aucun dans un mur · « ${r.text.trim()} »`;
    });

    await s.check('contemplation : rester immobile au belvédère ouvre l\'Iris (et pas ailleurs)', async () => {
      const r = await ev(() => {
        const g = window.__game, w = g.world, pl = g.player, G = window.__G, still = { consumeLook: () => [0, 0], axis: () => ({ f: 0, s: 0, run: false }) };
        const stay = (x, z, sec) => { pl.pos.set(x, w.groundHeight(x, z, 50), z); pl.vel.set(0, 0, 0); pl.stillTime = 0; w.contemplation = 0; for (let i = 0; i < sec * 30; i++) { pl.update(1 / 30, still, w); w.update(1 / 30); } return +G.uIris.value.toFixed(2); };
        const plaza = stay(3, 7, 12), belv = stay(58.5, 0, 12);
        return { plaza, belv, toast: w.contemplated };
      });
      assert(r.belv > 0.6 && r.plaza < 0.2 && r.toast, JSON.stringify(r));
      return `Iris : place ${r.plaza}, belvédère ${r.belv}`;
    });

    await s.check('commandes réelles : la touche Z/W fait avancer le joueur dans ce monde (boucle du jeu)', async () => {
      await ev(() => { const g = window.__game, w = g.world; g.player.override = null; g.player.pos.set(0, w.groundHeight(0, 40, 50), 40); g.player.yaw = 0; g.player.vel.set(0, 0, 0); });
      const z0 = await ev(() => window.__game.player.pos.z);
      // the key is held until the player has moved 1 m (or 20 s pass): the assertion no longer depends on
      // how many frames the slow software renderer manages in a fixed wall-clock window (it failed 2 runs out
      // of 3 in CI with a 2.5 s window: 0.47 m and 0.43 m for a 0.5 m threshold)
      const t0 = Date.now();
      await page.keyboard.down('KeyW');
      await page.waitForFunction((z0) => z0 - window.__game.player.pos.z > 1, z0, { timeout: 20000, polling: 100 }).catch(() => {});
      await page.keyboard.up('KeyW');
      const z1 = await ev(() => window.__game.player.pos.z), sec = (Date.now() - t0) / 1000;
      assert(z0 - z1 > 1, `${z0} → ${z1} en ${sec.toFixed(1)} s`);
      return `avancé de ${(z0 - z1).toFixed(2)} m vers le nord, touche tenue ${sec.toFixed(1)} s (rendu logiciel lent)`;
    });

    // ---------------------------------------------------------------- performance
    const VIEWS = [['porte', 0, 48.5, 0, 0.03], ['rue', 0.5, 30, 0, 0.03], ['place', 1, 10, 0, 0.08], ['ruelle-ouest', -13, 1.2, 1.45, 0.04], ['ruelle-est', 12.5, -1, -1.35, 0.04], ['pont', 29, 0, -1.5708, 0.02], ['belvedere', 49, 1, -1.5708, 0.05], ['jardin', -40.5, -3.6, 1.5, 0.1], ['place-vers-sud', 0, -6, 3.14, 0.05]];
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
        perf.push({ name, ...r });
      }
      const B = BUDGET[Q] || BUDGET.low, over = perf.filter((p) => p.calls > B.calls || p.tris > B.tris || p.programs > B.programs || p.textures > B.textures);
      require('fs').writeFileSync(require('path').join(out, `district-perf-${Q}.json`), JSON.stringify(perf, null, 1));
      assert(!over.length, JSON.stringify(over));
      const mx = (k) => Math.max(...perf.map((p) => p[k]));
      return `max ${mx('calls')} appels / ${B.calls}, ${(mx('tris') / 1000).toFixed(0)} k triangles / ${B.tris / 1000} k, ${mx('programs')} programmes, ${mx('textures')} textures · ${perf.map((p) => `${p.name} ${p.calls}`).join(', ')}`;
    });

    await s.check('mémoire : détruire et reconstruire le quartier 2 fois ne laisse rien derrière', async () => {
      const r = await ev(async () => {
        const g = window.__game, e = g.engine, R = e.renderer, W = g.world.constructor;
        const count = () => { e.render(1 / 60); return { geo: R.info.memory.geometries, tex: R.info.memory.textures }; };
        const base = count(), ms = [];
        for (let k = 0; k < 2; k++) { g.world.dispose(); const t0 = performance.now(); g.world = new W(g); g.world.build(); g.world.start({ skipIntro: true }); ms.push(Math.round(performance.now() - t0)); await new Promise((r) => setTimeout(r, 50)); }
        const after = count();
        return { base, after, ms };
      });
      assert(r.after.geo <= r.base.geo + 2 && r.after.tex <= r.base.tex, JSON.stringify(r));
      return `géométries ${r.base.geo} → ${r.after.geo}, textures ${r.base.tex} → ${r.after.tex}, reconstruction ${r.ms.join(' / ')} ms`;
    });

    await s.check('aucune erreur JavaScript ni shader pendant toute la suite', async () => { assert(h.errors.length === 0, h.errors.join(' | ')); return '0 erreur'; });
  } finally {
    const rep = s.done(out); await h.close(); process.exitCode = rep.failed ? 1 : 0;
  }
})();
