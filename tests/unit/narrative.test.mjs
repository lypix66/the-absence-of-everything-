import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { EventBus } from '../../src/production/core/EventBus.js';
import { parse, evaluate, check, identifiers } from '../../src/production/narrative/Condition.js';
import { DialogueGraph, ConversationRunner, similarity } from '../../src/production/narrative/DialogueGraph.js';
import { Personality } from '../../src/production/narrative/Personality.js';
import { ConversationManager } from '../../src/production/narrative/ConversationManager.js';
import { TriggerSystem } from '../../src/production/narrative/TriggerSystem.js';
import { SaveStore, MemoryStorage } from '../../src/production/gameplay/SaveStore.js';
import { DIALOGUES, PERSONALITIES, TRIGGERS } from '../../src/production/content/demo-content.js';
import { EXPRESSIONS } from '../../src/production/characters/FaceController.js';
import './dom-stub.mjs';
import { DialogueSystem } from '../../src/systems/DialogueSystem.js';

const canon = Object.entries(JSON.parse(readFileSync(new URL('../../tools/studio/canon-lines.json', import.meta.url)))).filter(([k]) => !k.startsWith('_')).flatMap(([, v]) => v);
const store = () => new SaveStore({ storage: new MemoryStorage() });
// scripted UI: answers choices from a list (number = option, 's' = silence)
const scripted = (answers) => { const said = []; return { said, say: async (w, t) => { said.push(t); }, choose: async (opts) => { const a = answers.shift(); return a === 's' ? { silence: true } : { index: a }; } }; };

test('langage de conditions : priorités, comparaisons, négation, erreurs', () => {
  const vars = { a: true, b: false, n: 3, s: 'silence' };
  const r = (k) => vars[k];
  assert.equal(check('a && !b', r), true); assert.equal(check('b || n >= 3', r), true);
  assert.equal(check('!(a && n < 2)', r), true); assert.equal(check("s == 'silence'", r), true);
  assert.equal(check('missing > 0', r), false, 'variable absente = 0');
  assert.deepEqual(identifiers('trust.keeper >= 1 && puzzle.stones.solved'), ['trust.keeper', 'puzzle.stones.solved']);
  for (const bad of ['a &&', '(a', 'a b', 'a ; b']) assert.throws(() => parse(bad), bad);
  assert.equal(evaluate(parse('1 < 2 && 2 <= 2 && 3 != 4'), r), true);
});

test('graphe de dialogue de démonstration : valide, tout atteignable, canon protégé', () => {
  const g = new DialogueGraph(DIALOGUES['keeper-intro']);
  const v = g.validate({ canon, expressions: Object.keys(EXPRESSIONS) });
  assert.ok(v.ok, v.errors.join(' ; ')); assert.equal(v.warnings.length, 0, v.warnings.join(' ; ')); assert.equal(v.reachable, v.nodes);
  // a reformulated canonical line is rejected, the exact one is accepted
  const re = new DialogueGraph({ id: 't', start: 'a', speakers: { k: {} }, nodes: { a: { say: ['k', 'Je pensais bien que tu ne reviendrais pas.'], next: 'b' }, b: { say: ['k', canon[1]] } } }).validate({ canon });
  assert.equal(re.errors.length, 1); assert.ok(re.errors[0].includes('reformulation'));
  assert.ok(similarity(canon[1], canon[1]) === 1 && similarity('Bonjour.', canon[1]) < 0.2);
  const broken = new DialogueGraph({ id: 'x', start: 'a', speakers: {}, nodes: { a: { say: ['ghost', ''], next: 'zz' }, orphan: { say: ['narrator', 'Seul.'] } } }).validate();
  for (const s of ['non déclaré', 'texte vide', 'inexistant']) assert.ok(broken.errors.some((e) => e.includes(s)), s);
  assert.ok(broken.warnings.some((w) => w.includes('inatteignable')));
});

test('conversation : chemins, silence, réactions de personnalité, conditions de confiance, revisite', async () => {
  const run = async (answers, save = store(), p = { keeper: new Personality(PERSONALITIES.keeper) }) => {
    const bus = new EventBus(), ui = scripted(answers), exprs = [];
    const actor = { setExpression: (e) => exprs.push(e), setSpeaking() {} };
    const r = await new ConversationRunner(DIALOGUES['keeper-intro'], { adapters: ui, save, personalities: p, bus, actors: { keeper: actor } }).run();
    return { r, ui, save, p, bus, exprs };
  };
  const kind = await run([1]);           // "Je vous ai dérangée." -> kindness -> trust 1 -> hint
  assert.equal(kind.p.keeper.rel.trust, 1); assert.ok(kind.save.has('hint.well'));
  assert.ok(kind.ui.said.some((t) => t.includes('puits')));
  assert.equal(kind.bus.count('quest.stones'), 1); assert.equal(kind.bus.count('dialogue.react'), 1);
  const cold = await run([2]);           // coldness -> no hint
  assert.equal(cold.save.has('hint.well'), false); assert.equal(cold.p.keeper.rel.affinity, -1);
  const quiet = await run(['s']);        // silence
  assert.equal(quiet.save.choice('keeper-intro.ask'), 'silence'); assert.equal(quiet.save.get('silences'), 1);
  assert.ok(quiet.ui.said.includes('Tu te tais. C\'est une réponse aussi.'));
  const again = await run([], kind.save, kind.p); // second visit, stones not solved
  assert.deepEqual(again.ui.said, ['L\'aube, le midi, le soir. Prends ton temps.']);
  kind.save.set('puzzle.stones.solved', true);
  const after = await run([], kind.save, kind.p);
  assert.ok(after.ui.said[0].startsWith('Tu les as entendues')); assert.ok(after.exprs.includes('happy'));
});

test('compatibilité : le graphe compilé tourne dans le DialogueSystem du jeu (inchangé)', async () => {
  const g = new DialogueGraph(DIALOGUES['keeper-intro']);
  const steps = g.toSteps();
  const save = store(); const said = []; const calls = [];
  const game = { save, player: { speedMul: 1 }, ui: { say: async (n, t) => said.push(t), choose: async () => ({ index: 0 }) } };
  const ds = new DialogueSystem(game);
  ds.speaker('keeper', { name: 'La Gardienne' }); ds.on('react', (a) => calls.push(['react', a])); ds.on('emit', (a) => calls.push(['emit', a]));
  await ds.run(steps, { focus: false });
  assert.equal(said[0], 'Tu marches doucement. Peu de gens marchent doucement, ici.');
  assert.ok(said.includes('Va. Je reste.')); assert.ok(save.has('keeper.met'));
  assert.deepEqual(calls, [['react', { keeper: 'honesty' }], ['emit', 'quest.stones']]);
  assert.equal(save.choice('keeper-intro.ask'), 0);
  assert.throws(() => new DialogueGraph({ id: 'loop', start: 'a', speakers: { k: {} }, nodes: { a: { say: ['k', 'x'], next: 'a' } } }).toSteps(), /cycle/);
});

test('personnalités : traits, humeur, retour au calme, répliques choisies selon l\'humeur', () => {
  const warm = new Personality({ id: 'w', traits: { warmth: 0.9, reserve: 0.1 } }), cold = new Personality({ id: 'c', traits: { warmth: 0.1, reserve: 0.9 } });
  const dw = warm.react('kindness').valueOf(), dc = cold.react('kindness');
  assert.ok(warm.mood.valence - warm.baseline.valence > (cold.mood.valence - cold.baseline.valence) * 2, 'la chaleur amplifie la réaction');
  assert.equal(dw, 'happy'); assert.equal(typeof dc, 'string');
  const p = new Personality(PERSONALITIES.keeper);
  p.react('loss'); p.react('loss'); assert.ok(['sad', 'worried'].includes(p.expression()) && p.mood.valence < -0.35, 'deuil : humeur sombre');
  for (let i = 0; i < 300; i++) p.update(1);
  assert.ok(Math.abs(p.mood.valence - p.baseline.valence) < 0.01, 'retour à l\'humeur de base');
  const seen = new Set(); for (let i = 0; i < 12; i++) seen.add(p.bark());
  assert.ok(!seen.has('Tu reviens. Bien.'), 'réplique réservée à la confiance'); p.rel.trust = 2;
  const seen2 = new Set(); for (let i = 0; i < 20; i++) seen2.add(p.bark()); assert.equal(seen2.size, 3);
  let prev = null; for (let i = 0; i < 20; i++) { const b = p.bark(); assert.notEqual(b, prev, 'pas de répétition immédiate'); prev = b; }
  assert.equal(p.resolve('trust.keeper'), 2); assert.equal(p.resolve('trust.other'), undefined);
});

test('gestion des conversations : priorités, interruption, file, cooldown', async () => {
  let now = 0; const bus = new EventBus(), m = new ConversationManager({ bus, clock: () => now });
  const gate = () => { let open; const p = new Promise((r) => (open = r)); return { p, open }; };
  const bark = gate(); let barkCancelled = false;
  const pb = m.request({ id: 'bark', priority: 'bark', run: () => bark.p, cancel: () => { barkCancelled = true; bark.open(); } });
  const main = gate(); const pm = m.request({ id: 'main', priority: 'main', run: () => main.p });
  assert.equal(barkCancelled, true, 'une remarque cède la place à la conversation principale');
  assert.equal((await pb).status, 'interrupted');
  assert.equal((await m.request({ id: 'bark2', priority: 'bark', run: async () => {} })).status, 'dropped');
  const amb = m.request({ id: 'amb', priority: 'ambient', run: async () => 'ok' });
  main.open(); assert.equal((await pm).status, 'done'); assert.equal((await amb).status, 'done', 'mise en file puis jouée');
  await m.request({ id: 'k', priority: 'main', run: async () => {}, cooldown: 5 });
  assert.equal((await m.request({ id: 'k', priority: 'main', run: async () => {} })).status, 'cooldown');
  now = 6; assert.equal((await m.request({ id: 'k', priority: 'main', run: async () => {} })).status, 'done');
  assert.deepEqual(bus.names().filter((n) => n === 'conversation.interrupted'), ['conversation.interrupted']);
});

test('déclencheurs : zone (front montant), événement filtré, drapeau, temps, combinaisons, actions', () => {
  const bus = new EventBus(), save = store(), log = [];
  const T = new TriggerSystem({ bus, save, handlers: { dialogue: (id) => log.push(['dlg', id]), dimension: (id) => log.push(['dim', id]), ring: (a) => log.push(['call', a]) } });
  TRIGGERS.forEach((t) => T.add(t));
  T.add({ id: 'gate', when: { all: [{ flag: 'stones.done' }, { zone: { x: 20, z: 0, r: 2 } }] }, do: [{ dialogue: 'end' }] });
  T.add({ id: 'tick', when: { time: 3 }, do: [{ call: 'ring', arg: 1 }] });
  T.add({ id: 'pace', when: { zone: { x: 0, z: 0, r: 1 } }, once: false, cooldown: 1, do: [{ emit: 'paced' }] });
  const at = (x, z, n = 1) => { for (let i = 0; i < n; i++) T.update(0.1, { player: { x, z } }); };
  at(4, 0, 2); assert.equal(bus.count('zone.enter'), 1, 'entrée sur la place, une fois');
  bus.emit('puzzle.solved', { id: 'other' }); at(4, 0); assert.equal(save.has('stones.done'), false, 'filtre sur l\'id');
  bus.emit('puzzle.solved', { id: 'stones' }); at(4, 0); assert.ok(save.has('stones.done')); assert.equal(bus.count('vfx.ripple'), 1);
  bus.emit('puzzle.solved', { id: 'well' }); at(4, 0); assert.deepEqual(log[0], ['dim', 'inner-sight']);
  at(20, 0); assert.deepEqual(log.at(-1), ['dlg', 'end']);
  at(20, 0, 30); assert.deepEqual(log.filter((l) => l[0] === 'call'), [['call', 1]]);
  at(0, 0); at(9, 9); at(0, 0); assert.equal(bus.count('paced'), 1, 'cooldown respecté'); at(9, 9, 12); at(0, 0); assert.equal(bus.count('paced'), 2);
});
