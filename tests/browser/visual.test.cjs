// Visual regression: fixed scenes of the sandbox rendered deterministically
// (fixed time step, seeded content, scripted camera) and compared pixel by
// pixel with the PNG baselines in tests/baselines/. Each view is rendered in
// a fresh page twice when a baseline is (re)created, to prove determinism.
// Usage: node tests/browser/visual.test.cjs [--update] [--out=dir]
//   pass criteria: mean |Δ| <= 1.5 / 255 and <= 1 % of pixels differing by more than 24 / 255
//   (per-view `tol` for detail views: the portrait fails on a changed facial expression)
const { open, suite, assert } = require('./harness.cjs');
const fs = require('fs'); const path = require('path');
const arg = (k, d) => (process.argv.find((a) => a.startsWith(`--${k}=`)) || '').split('=')[1] || d;
const out = arg('out', 'studio-out'), update = process.argv.includes('--update');
const BASE = path.resolve(__dirname, '../baselines');

// each view: setup run in the page after load, then camera [pos, look]
const VIEWS = {
  'rue': { t: 2, cam: [[-34, 1.7, -2], [-10, 2.5, 1]] },
  'place-personnages': { t: 3, cam: [[0.5, 1.6, 8.5], [3.5, 1.2, 2]] },
  // small details (a facial expression) change few pixels: this view uses a strict tolerance
  'portrait-gardienne': { t: 1.5, setup: 'S.chars.keeper.setExpression("happy");', cam: 'keeper', tol: { mean: 0.05, bad: 0.01 } },
  'steles-et-puits': { t: 2, cam: [[-2, 2.2, 10], [8, 1, -2]] },
  'vision-transformation': { t: 2, setup: 'S.dims.go("inner-sight", 0.5); S.setTransform(0.6); S.setEyes(0.4);', cam: [[-12, 6, 16], [6, 1, -4]] },
};

const COMPARE = async ([a, b]) => {
  const load = (b64) => new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = 'data:image/png;base64,' + b64; });
  const [A, B] = await Promise.all([load(a), load(b)]);
  if (A.width !== B.width || A.height !== B.height) return { sizeMismatch: true };
  const px = (img) => { const c = document.createElement('canvas'); c.width = img.width; c.height = img.height; const x = c.getContext('2d'); x.drawImage(img, 0, 0); return x.getImageData(0, 0, img.width, img.height).data; };
  const p = px(A), q = px(B); let sum = 0, bad = 0; const n = p.length / 4;
  for (let i = 0; i < p.length; i += 4) { const d = (Math.abs(p[i] - q[i]) + Math.abs(p[i + 1] - q[i + 1]) + Math.abs(p[i + 2] - q[i + 2])) / 3; sum += d; if (d > 24) bad++; }
  return { mean: sum / n, badPct: bad / n * 100 };
};

async function render(name, v) {
  const h = await open('studio.html?manual=1&fresh=1&q=medium', { width: 960, height: 540 });
  try {
    await h.page.waitForFunction(() => window.__studioReady, null, { timeout: 240000 });
    await h.page.evaluate(async ([v]) => {
      const S = window.__studio;
      if (v.setup) new Function('S', v.setup)(S);
      await S.advance(v.t, { render: false });
      if (v.cam === 'keeper') { const k = S.chars.keeper, hp = k.headPosition(); const f = { x: Math.sin(k.yaw), z: Math.cos(k.yaw) }; S.camera([hp.x + f.x * 0.6, hp.y, hp.z + f.z * 0.6], [hp.x, hp.y - 0.05, hp.z]); }
      else S.camera(v.cam[0], v.cam[1]);
      S.render(1 / 30); S.render(1 / 30);
    }, [v]);
    const png = await h.page.screenshot({ timeout: 180000 });
    if (h.errors.length) throw new Error(h.errors.join(' | '));
    return { png, compare: (b) => h.page.evaluate(COMPARE, [png.toString('base64'), b.toString('base64')]), close: h.close };
  } catch (e) { await h.close(); throw e; }
}

(async () => {
  const s = suite('visual');
  fs.mkdirSync(BASE, { recursive: true }); fs.mkdirSync(out, { recursive: true });
  for (const [name, v] of Object.entries(VIEWS)) {
    await s.check(`régression visuelle : ${name}`, async () => {
      const file = path.join(BASE, `${name}.png`);
      const r = await render(name, v);
      try {
        fs.writeFileSync(path.join(out, `visual-${name}.png`), r.png);
        if (update || !fs.existsSync(file)) {
          const r2 = await render(name, v); const det = await r.compare(r2.png); await r2.close();
          assert(det.mean <= 0.5 && det.badPct <= 0.2, `rendu non déterministe : ${JSON.stringify(det)}`);
          fs.writeFileSync(file, r.png);
          return `référence créée (déterminisme vérifié : Δ moyen ${det.mean.toFixed(3)}, ${det.badPct.toFixed(3)} % de pixels)`;
        }
        const d = await r.compare(fs.readFileSync(file));
        assert(!d.sizeMismatch, 'taille différente de la référence');
        const tol = v.tol || { mean: 1.5, bad: 1 };
        assert(d.mean <= tol.mean && d.badPct <= tol.bad, `écart Δ moyen ${d.mean.toFixed(2)}, ${d.badPct.toFixed(2)} % de pixels > 24 (voir ${out}/visual-${name}.png)`);
        return `Δ moyen ${d.mean.toFixed(3)}, ${d.badPct.toFixed(3)} % de pixels différents`;
      } finally { await r.close(); }
    });
  }
  const rep = s.done(out); process.exit(rep.failed ? 1 : 0);
})();
