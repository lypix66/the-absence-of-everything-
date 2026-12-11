// Demonstration content for the studio sandbox (dist/studio.html). Original,
// non-canonical: it exercises every department and is NOT part of Chapter I.
import keeperDialogue from './dialogues/keeper.json' with { type: 'json' };

export const MAP = {
  id: 'quartier-des-lanternes', seed: 12, dimension: 'threshold-dusk',
  bounds: { x0: -44, z0: -40, x1: 44, z1: 40 },
  terrain: { size: 110, amp: 2.2, base: 0.2, freq: 0.03, colors: { low: 0x3f6b4f, grass: 0x4f8a58, high: 0x6f8a70, rock: 0x6a5a70 } },
  districts: [
    { type: 'street', path: [[-38, -2], [-20, -2], [-8, 0]], width: 6, left: 3, right: 0, seed: 4, lamps: 9 },
    { type: 'plaza', x: 4, z: 0, w: 20, d: 18, props: [
      { kind: 'fountain', x: 4, z: 0, r: 2.2 }, { kind: 'bench', x: -2, z: 6, ry: 2.6 }, { kind: 'lamp', x: 12, z: 7.5 }, { kind: 'lamp', x: -4, z: -7.5 },
      { kind: 'stall', x: 11, z: -6, ry: -0.4 }, { kind: 'crate', x: 13, z: -4.2, ry: 0.3 }, { kind: 'barrel', x: 9, z: -8 }, { kind: 'well', x: 9.5, z: 6 },
    ] },
    { type: 'garden', x: 4, z: -21, w: 14, d: 12, seed: 5 },
    { type: 'forest', x: 28, z: 18, r: 12, density: 0.6, seed: 6 },
    { type: 'forest', x: -24, z: 22, r: 11, density: 0.5, seed: 7, species: { cypress: 1, violet: 0.6 } },
    { type: 'ruins', x: 30, z: -14, ry: 0.4, decay: 0.6 },
    { type: 'island', x: -6, y: 26, z: -34, r: 6, seed: 3 },
    { type: 'cosmic', x: 20, y: 40, z: -50, scale: 1.4 },
  ],
  spawns: { player: [-30, 0.2, -2, -Math.PI / 2], keeper: [1.5, 0.12, 4], walker: [8, 0.12, -3], traveller: [-14, 0.2, 2] },
  zones: [
    { id: 'well', x: 9.5, z: 6, r: 2.6, ambience: 'well' },
    { id: 'plaza', x: 4, z: 0, r: 12, ambience: 'plaza', music: 0.35 },
    { id: 'street', x: -24, z: -2, r: 16, ambience: 'street', music: 0.2 },
    { id: 'garden', x: 4, z: -21, r: 9, ambience: 'garden', music: 0.15 },
  ],
};

// stèles on the plaza edge: dawn (east), noon (south), dusk (west)
export const STONES = [
  { id: 'stone.dawn', label: 'Stèle de l\'aube', pos: [13.5, 1.4, 1.5], color: 0xffc090 },
  { id: 'stone.noon', label: 'Stèle du midi', pos: [4, 1.4, -8.2], color: 0xfff4e8 },
  { id: 'stone.dusk', label: 'Stèle du soir', pos: [-5.5, 1.4, -1.5], color: 0xd88ab0 },
];

export const PUZZLES = [
  { id: 'stones', type: 'sequence', steps: STONES.map((s) => s.id), on: 'interact.aligned', resetOnError: true },
  { id: 'well', type: 'event', when: 'interact.blink', match: { id: 'well.listen' }, requires: ['stones'] },
];

export const BEATS = [
  { id: 'arrive', requires: [], completeOn: 'zone.enter', match: { id: 'plaza' }, checkpoint: 'plaza' },
  { id: 'meet-keeper', requires: ['arrive'], completeOn: 'dialogue.end', match: { id: 'keeper-intro' } },
  { id: 'stones', requires: ['meet-keeper', 'puzzle:stones'], completeOn: 'puzzle.solved', match: { id: 'stones' }, checkpoint: 'stones' },
  { id: 'listen', requires: ['stones'], completeOn: 'puzzle.solved', match: { id: 'well' }, checkpoint: 'well', ending: true },
];

export const PERSONALITIES = {
  keeper: { id: 'keeper', traits: { warmth: 0.7, openness: 0.6, melancholy: 0.55, curiosity: 0.6, reserve: 0.5 },
    barks: [
      { text: 'Le vent tourne toujours vers la place.', mood: 'calm' },
      { text: 'Tu reviens. Bien.', mood: 'glad', minTrust: 1 },
      { text: 'Certaines pierres se souviennent mieux que nous.', mood: 'sad', trait: 'melancholy' },
    ] },
  walker: { id: 'walker', traits: { warmth: 0.4, curiosity: 0.3, reserve: 0.8 },
    barks: [{ text: 'Pardon.', mood: 'calm' }, { text: 'On se croise souvent, toi et moi.', mood: 'stirred' }] },
};

export const DIALOGUES = { 'keeper-intro': keeperDialogue };

export const TRIGGERS = [
  { id: 'enter-plaza', when: { zone: { x: 4, z: 0, r: 12 } }, once: true, do: [{ emit: 'zone.enter', payload: { id: 'plaza' } }] },
  { id: 'stones-done', when: { event: 'puzzle.solved', match: { id: 'stones' } }, do: [{ set: { 'stones.done': true } }, { emit: 'vfx.ripple', payload: {} }] },
  { id: 'well-vision', when: { event: 'puzzle.solved', match: { id: 'well' } }, do: [{ dimension: 'inner-sight', duration: 3 }] },
];
