// Capture tool (not a test): documentation screenshots of the studio sandbox
// at 1920x1080, quality high. Usage: node tests/browser/shots.cjs --out=dir
const { open } = require('./harness.cjs');
const fs = require('fs'); const path = require('path');
const arg = (k, d) => (process.argv.find((a) => a.startsWith(`--${k}=`)) || '').split('=')[1] || d;
const out = arg('out', 'studio-shots');
const SHOTS = [
  ['01-carte-vue-generale', 'S.camera([-38, 26, 34], [4, 0, -4]);'],
  ['02-rue-assemblee', 'S.camera([-34, 1.7, -2], [-10, 2.5, 1]);'],
  ['03-place-pnj-et-fontaine', 'S.camera([0.5, 1.6, 8.5], [3.5, 1.2, 2]);'],
  ['04-portrait-gardienne-heureuse', 'S.chars.keeper.setExpression("happy"); await S.advance(1, { render: false }); portrait();'],
  ['05-portrait-gardienne-triste', 'S.chars.keeper.setExpression("sad"); await S.advance(1, { render: false }); portrait();'],
  ['06-portrait-gardienne-surprise-parle', 'S.chars.keeper.setExpression("surprised"); S.chars.keeper.face.speak("Oh, tu es là."); await S.advance(0.25, { render: false }); portrait();'],
  ['07-trois-personnages', 'const c = S.chars; c.traveller.pos.set(2, c.keeper.pos.y, 6.2); c.walker.agent.stop(); c.walker.pos.set(3.2, c.keeper.pos.y, 5.2); c.walker.behavior = null; c.traveller.behavior = null; await S.advance(0.6, { render: false }); S.camera([1.7, 1.5, 9.8], [2.2, 1.0, 4.8]);'],
  ['08-steles-et-puits', 'S.camera([-2, 2.2, 10], [8, 1, -2]);'],
  ['09-stele-dissolution', 'for (const m of Object.values(S.stones)) m.material.userData.dissolve.uDissolve.value = 0.5; S.camera([10.5, 1.8, 4.5], [13.5, 1.4, 1.5]);'],
  ['10-vision-transformation', 'S.dims.go("inner-sight", 0.5); S.setTransform(0.6); await S.advance(1, { render: false }); S.camera([-12, 6, 16], [6, 1, -4]);'],
  ['11-dimension-cosmique', 'S.dims.go("cosmic-void", 0.5); await S.advance(1, { render: false }); S.camera([-10, 4, 14], [10, 12, -30]);'],
  ['12-yeux-fermes-perception', 'S.setEyes(0.7); await S.advance(0.5, { render: false }); S.camera([0, 1.7, 9], [6, 1, 0]);'],
  ['13-particules-braises-jardin', 'S.camera([1, 1.5, -14], [4, 0.8, -21]);'],
];
(async () => {
  fs.mkdirSync(out, { recursive: true });
  for (const [name, code] of SHOTS) {
    const h = await open('studio.html?manual=1&fresh=1&q=high&hud=1', { width: 1920, height: 1080 });
    try {
      await h.page.waitForFunction(() => window.__studioReady, null, { timeout: 240000 });
      await h.page.evaluate(async (code) => {
        const S = window.__studio; await S.advance(2, { render: false });
        const portrait = () => { const k = S.chars.keeper, hp = k.headPosition(); S.camera([hp.x + Math.sin(k.yaw) * 0.75, hp.y + 0.02, hp.z + Math.cos(k.yaw) * 0.75], [hp.x, hp.y - 0.06, hp.z]); };
        await (new Function('S', 'portrait', `return (async () => { ${code} })()`))(S, portrait);
        S.render(1 / 30); S.render(1 / 30);
      }, code);
      await h.page.screenshot({ path: path.join(out, `${name}.png`), timeout: 240000 });
      console.log(`✓ ${name}${h.errors.length ? ' ERREURS ' + h.errors.join(' | ') : ''}`);
    } finally { await h.close(); }
  }
})();
