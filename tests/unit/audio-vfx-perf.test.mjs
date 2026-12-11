import { test } from 'node:test';
import assert from 'node:assert/strict';
import { MeshStandardMaterial, ShaderLib, Scene, Mesh, BoxGeometry, InstancedMesh, Texture, MeshBasicMaterial, DirectionalLight } from 'three';
import { MOODS, layerGains, nextBeat, degree, phrase, LAYER_WINDOWS } from '../../src/production/audio/MusicPlan.js';
import { SFX } from '../../src/production/audio/AudioDirector.js';
import { dissolve, transform, fresnelMaterial } from '../../src/production/vfx/Shaders.js';
import { ParticleSystem, PARTICLE_PRESETS } from '../../src/production/vfx/Particles.js';
import { PerceptionShader } from '../../src/production/vfx/PerceptionPass.js';
import { PerfMonitor, PROFILES } from '../../src/production/perf/PerfMonitor.js';
import { auditGeometry, auditTextures } from '../../src/production/perf/SceneAudit.js';
import { patchStandard } from '../../src/render/glsl.js';
import { Rng } from '../../src/procgen/core/rng.js';

test('musique adaptative : couches selon l\'intensité, grille de temps, gammes, phrases', () => {
  assert.deepEqual(layerGains(0), { pad: 0, pulse: 0, melody: 0, choir: 0 });
  assert.deepEqual(layerGains(1), { pad: 1, pulse: 1, melody: 1, choir: 1 });
  const g = layerGains(0.5); assert.equal(g.pad, 1); assert.equal(g.pulse, 1); assert.ok(g.melody > 0 && g.melody < 1); assert.equal(g.choir, 0);
  let prev = layerGains(0); for (let k = 0; k <= 1; k += 0.01) { const c = layerGains(k); for (const l of Object.keys(LAYER_WINDOWS)) assert.ok(c[l] >= prev[l] - 1e-12, 'monotone'); prev = c; }
  assert.ok(Math.abs(nextBeat(10.2, 10, 60) - 11) < 1e-9); assert.ok(Math.abs(nextBeat(10.2, 10, 60, 4) - 14) < 1e-9); assert.ok(nextBeat(11, 10, 60) > 11, 'strictement après');
  for (const [name, m] of Object.entries(MOODS)) {
    for (let d = -3; d < 12; d++) assert.ok(m.scale.includes(((degree(m, d) - m.root) % 12 + 12) % 12), `${name} degré ${d} dans la gamme`);
    const ph = phrase(m, new Rng(3), 8); assert.equal(ph.length, 8);
    assert.equal(((ph.at(-1).note - m.root) % 12 + 12) % 12, 0, `${name} : la phrase se résout sur la tonique`);
  }
  assert.deepEqual(phrase(MOODS.dawn, new Rng(5)), phrase(MOODS.dawn, new Rng(5)), 'déterministe');
  for (const k of ['chime', 'step', 'door', 'whoosh', 'solve', 'fail', 'blink', 'pulse', 'transition']) assert.equal(typeof SFX[k], 'function');
});

// compile a patched material against three's real shader sources (what WebGLProgram receives)
function compile(mat) {
  const src = ShaderLib.standard; const shader = { uniforms: {}, vertexShader: src.vertexShader, fragmentShader: src.fragmentShader };
  mat.onBeforeCompile(shader, null); return shader;
}

test('shaders : dissolution et transformation se chaînent au patch du jeu sans le perdre', () => {
  const m = patchStandard(new MeshStandardMaterial(), { key: 'test', emissive: 'vec3(0.1)' });
  dissolve(m); transform(m);
  const s = compile(m);
  assert.ok(s.fragmentShader.includes('applyFog('), 'brouillard du jeu conservé');
  assert.ok(s.fragmentShader.includes('discard') && s.fragmentShader.includes('uDissolve'), 'dissolution');
  assert.ok(s.vertexShader.includes('uTransform') && s.fragmentShader.includes('uTTint'), 'transformation');
  assert.ok(s.uniforms.uTime && s.uniforms.uDissolve && s.uniforms.uTransform, 'uniforms partagés + nouveaux');
  assert.equal((s.fragmentShader.match(/float fbm3o/g) || []).length, 1, 'bruit déclaré une seule fois');
  assert.equal((s.vertexShader.match(/#include <project_vertex>/g) || []).length, 1, 'project_vertex conservé une seule fois');
  assert.ok(m.customProgramCacheKey().includes('dissolve') && m.customProgramCacheKey().includes('transform'));
  const plain = dissolve(new MeshStandardMaterial()); const s2 = compile(plain);
  assert.ok(s2.fragmentShader.includes('float fbm3o'), 'bruit ajouté sur un matériau non patché');
  assert.ok(fresnelMaterial().fragmentShader.includes('pow('));
  assert.ok(PerceptionShader.fragmentShader.includes('uTunnel') && PerceptionShader.uniforms.uRipple);
});

test('particules : presets, quantité selon la qualité, cycle de vie des salves', () => {
  for (const k of Object.keys(PARTICLE_PRESETS)) { const p = new ParticleSystem(k, { quality: 0.5 }); assert.equal(p.count, Math.max(8, Math.round(PARTICLE_PRESETS[k].count * 0.5))); assert.ok(p.points.geometry.attributes.aVel); p.dispose(); }
  const b = new ParticleSystem('sparks'); b.update(0.1); assert.equal(b.active, false, 'inactive avant burst');
  b.burst(); assert.equal(b.active, true); for (let i = 0; i < 20; i++) b.update(0.1); assert.equal(b.active, false, 'finie après sa durée de vie');
  const d = new ParticleSystem('dust'); for (let i = 0; i < 1000; i++) d.update(0.1); assert.equal(d.active, true, 'les émetteurs continus bouclent');
});

test('moniteur de performance : moyenne, p95, 1 % bas, pics, verdict par profil', () => {
  const info = { autoReset: true, render: { calls: 0, triangles: 0, points: 0, lines: 0 }, memory: { geometries: 10, textures: 5 }, programs: new Array(12), reset() { this.render.calls = 0; this.render.triangles = 0; } };
  const pm = new PerfMonitor({ info }); assert.equal(info.autoReset, false, 'compte toutes les passes d\'une image');
  for (let i = 0; i < 100; i++) { info.render.calls = i === 50 ? 400 : 120; info.render.triangles = 300000; pm.frame(i % 10 === 0 ? 0.05 : 0.02); assert.equal(info.render.calls, 0, 'remis à zéro après lecture'); }
  const s = pm.stats();
  assert.equal(s.frames, 100); assert.ok(Math.abs(s.avgMs - 23) < 0.01); assert.equal(s.p95Ms, 50); assert.ok(Math.abs(s.low1Fps - 20) < 0.01); assert.equal(s.peak.calls, 400);
  const v = pm.evaluate('mobile-mid'); assert.equal(v.ok, false); assert.equal(v.results.find((r) => r.metric === 'calls').ok, false);
  assert.equal(pm.evaluate('desktop', { measuredOnGPU: false }).ok, true); assert.equal(pm.evaluate('desktop', { measuredOnGPU: false }).fpsReliable, false);
  assert.ok(PROFILES['mobile-low'].calls < PROFILES['mobile-mid'].calls);
});

test('audit de scène : triangles dessinés, instanciation, textures et doublons', () => {
  const scene = new Scene(), g = new BoxGeometry(1, 1, 1), mat = new MeshBasicMaterial();
  for (let i = 0; i < 5; i++) scene.add(new Mesh(g, mat));
  const inst = new InstancedMesh(new BoxGeometry(), mat, 100); scene.add(inst);
  const img = { width: 4096, height: 1000 }; const t1 = new Texture(img), t2 = new Texture(img); t2.source = t1.source;
  scene.add(new Mesh(new BoxGeometry(), new MeshBasicMaterial({ map: t1 }))); scene.add(new Mesh(new BoxGeometry(), new MeshBasicMaterial({ map: t2 })));
  const l = new DirectionalLight(); l.castShadow = true; scene.add(l);
  const a = auditGeometry(scene);
  assert.equal(a.meshes, 8); assert.equal(a.drawnTriangles, 12 * 5 + 12 * 100 + 24); assert.equal(a.instancingCandidates, 1); assert.equal(a.shadowCasters, 1);
  assert.equal(a.top[0].instances, 100);
  const t = auditTextures(scene);
  assert.equal(t.count, 2); assert.equal(t.oversize, 2); assert.equal(t.nonPOT, 2); assert.equal(t.duplicatedSources, 1);
  assert.ok(Math.abs(t.totalMB - 2 * 4096 * 1000 * 4 * (4 / 3) / 1048576) < 1e-6);
});
