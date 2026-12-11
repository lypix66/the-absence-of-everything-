// Character export suite: each studio character is exported to glTF binary
// (GLTFExporter) and re-imported (GLTFLoader) to prove the rig is standard:
// skin + 22 joints, 7 animation clips, 11 facial morph targets, and that an
// imported clip still moves the imported bones. Writes the .glb files.
// Usage: node tests/browser/export.test.cjs [--out=dir]
const { open, suite, assert } = require('./harness.cjs');
const fs = require('fs'); const path = require('path');
const arg = (k, d) => (process.argv.find((a) => a.startsWith(`--${k}=`)) || '').split('=')[1] || d;
const out = arg('out', 'studio-out');

(async () => {
  const s = suite('export');
  const h = await open('studio.html?manual=1&fresh=1&q=low', { width: 320, height: 180 });
  try {
    await h.page.waitForFunction(() => window.__studioReady, null, { timeout: 240000 });
    for (const look of ['inhabitant', 'traveller', 'keeper', 'lampkeeper', 'astronomer']) {
      await s.check(`export glTF : ${look} (squelette, poids, animations, morphs) puis réimport`, async () => {
        const r = await h.page.evaluate(async (look) => {
          const L = window.__studio.lib;
          const c = L.createCharacter({ look, name: look });
          const clips = Object.values(L.buildLibrary(c.rig)), nClips = clips.length;
          const glb = await new L.GLTFExporter().parseAsync(c.group, { binary: true, animations: clips });
          const gltf = await new Promise((res, rej) => new L.GLTFLoader().parse(glb, '', res, rej));
          const skinned = []; gltf.scene.traverse((o) => o.isSkinnedMesh && skinned.push(o));
          const face = skinned.find((m) => m.morphTargetDictionary);
          // play the imported walk clip on the imported rig: the thigh must move
          const mixer = new (window.__studio.chars.keeper.animator.mixer.constructor)(gltf.scene);
          const walk = gltf.animations.find((a) => a.name === 'walk'); mixer.clipAction(walk).play();
          const thigh = gltf.scene.getObjectByName('LeftUpLeg'); const q = [];
          for (let i = 0; i < 8; i++) { mixer.update(0.13); q.push(thigh.quaternion.x); }
          const bytes = new Uint8Array(glb); let bin = ''; for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
          return { nClips, accent: !!c.accent, size: glb.byteLength, skinned: skinned.length, joints: skinned[0].skeleton.bones.length, clips: gltf.animations.map((a) => a.name), morphs: Object.keys(face?.morphTargetDictionary || {}), swing: Math.max(...q) - Math.min(...q), b64: btoa(bin) };
        }, look);
        fs.mkdirSync(out, { recursive: true }); fs.writeFileSync(path.join(out, `character_${look}.glb`), Buffer.from(r.b64, 'base64'));
        assert(r.skinned === (r.accent ? 3 : 2) && r.joints === 22, `${r.skinned} maillages skinnés, ${r.joints} os`);
        assert(r.clips.length === r.nClips && r.nClips >= 10 && r.morphs.length === 11, `${r.clips} / ${r.morphs}`);
        assert(r.swing > 0.15, `cuisse immobile après réimport (${r.swing})`);
        return `${(r.size / 1024).toFixed(0)} Ko, 22 os, ${r.nClips} clips, 11 morphs${r.accent ? ', parties lumineuses' : ''}, la marche réimportée bouge la cuisse`;
      });
    }
    if (h.errors.length) throw new Error(h.errors.join(' | '));
  } finally { await h.close(); }
  const rep = s.done(out); process.exit(rep.failed ? 1 : 0);
})();
