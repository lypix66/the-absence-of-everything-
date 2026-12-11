// QUARTIER DE LA VEILLE — plan of a compact district of the City of the Threshold.
// Pure data (no three.js): read by District.js to build the scene, by
// tools/studio/district-plan.mjs to draw the plan, and by the tests.
//
// Units: metres. x = east, z = south (north is -z). Ground level y = 0.
// The quarter sits on a floating plateau; the Iris (sun) is low in the EAST,
// so the belvedere (contemplation zone) looks east over the void.
//
//                      N (-z)
//          forest   [tower]  rotunda      forest
//   garden ── west alley ── PLAZA ── east alley ── quay ═ bridge ═ BELVEDERE → void, Iris
//                   arcade │ workshop          canal
//                    main street (south)
//                     gate, spawn (z = 50)
//
// Design rules applied (AI_KNOWLEDGE/ART-BIBLE.md):
//  - density over size: every street is short and lined, nothing wider than 5.5 m;
//  - at every point of the walk: a light source, something alive, a far landmark
//    (the tower's lit dome and the rotunda's lantern are seen from every street);
//  - no two neighbours alike (style, roof, tint, height), never three equal heights;
//  - organic shapes: rotunda, domes, arches, a great tree at the centre.

export const SEED = 404;

// plateau outline (clockwise), cliffs are built along it; the void is outside
export const PLATEAU = [[-60, -30], [-34, -38], [-2, -36], [30, -40], [52, -36], [68, -22], [70, 10], [64, 34], [46, 52], [14, 60], [-18, 60], [-44, 50], [-62, 26], [-66, -4], [-60, -30]];

export const PLAZA = { x: 0, z: 0, r: 12, tree: { x: 0, z: 0, planter: 2.7 }, fountain: { x: 6.2, z: -5.6, r: 1.7 } };

// street centre lines; width = paving, sidewalk = raised side walks (0 for alleys)
export const STREETS = {
  main: { name: 'Rue des Veilleurs', path: [[0, 11.5], [0.6, 22], [-0.6, 34], [0, 45], [0, 53]], width: 5.4, sidewalk: 1.4 },
  west: { name: 'Ruelle des Tisserands', path: [[-11.5, 1], [-20, 2.6], [-28, 0.6], [-36, -2.4], [-42, -3.6]], width: 3.4, sidewalk: 0 },
  east: { name: 'Ruelle du Canal', path: [[11.5, -0.8], [18.5, -2.8], [24.5, -1.8], [30.5, 0]], width: 3.4, sidewalk: 0 },
};

// the six hero buildings around the plaza and at the head of the main street:
// x, z = middle of the front facade at ground level; face = point the facade looks at
export const HEROES = [
  { id: 'tour', name: 'Tour de la Veille', role: 'repère', at: [0, -13.6], face: [0, 0], p: { style: 'tower', bays: 3, floors: 5, roof: 'dome', tint: 0xf2e6d8, lit: 0.7, seed: 11 } },
  { id: 'rotonde', name: 'Rotonde des Échos', role: 'salle commune', at: [9.6, -9.6], face: [0, 0], p: { style: 'rotunda', radius: 4.6, floors: 2, tint: 0xc4b0e8, roofTint: 0x5aa8a0, lit: 0.55, seed: 12 } },
  { id: 'palais', name: 'Palais des Archives', role: 'habitation noble', at: [-9.8, -9.8], face: [0, 0], p: { style: 'palazzo', bays: 5, bayW: 2.4, floors: 3, roof: 'terrace', lit: 0.5, seed: 13 } },
  { id: 'galerie', name: 'Galerie marchande', role: 'commerces', at: [-9.7, 9.7], face: [0, 0], p: { style: 'arcade', bays: 4, floors: 3, roof: 'hip', roofTint: 0xd88a6a, lit: 0.55, seed: 14 } },
  { id: 'atelier', name: 'Atelier du Verrier', role: 'artisan', at: [9.7, 9.7], face: [0, 0], p: { style: 'workshop', bays: 3, floors: 3, roof: 'gable-street', tint: 0xe8c89a, lit: 0.6, seed: 15 } },
  { id: 'volets', name: 'Maison aux volets', role: 'habitation', street: 'main', side: 'west', s: 9.9, p: { style: 'townhouse', bays: 3, floors: 3, roof: 'gable', tint: 0xe8b4c4, shutterColor: 0x2ec8b4, balcony: 1, lit: 0.6, seed: 16 } },
];

// houses and shops along the streets, in order from the plaza; s = distance along the path
export const HOUSES = [
  // main street, west side (after the hero townhouse)
  { street: 'main', side: 'west', s: 17.0, shop: 'awning', p: { style: 'workshop', facade: 'plaster', bays: 2, floors: 3, roof: 'gable', tint: 0xc4b0e8, shutters: true, seed: 21 } },
  { street: 'main', side: 'west', s: 22.4, p: { style: 'townhouse', bays: 2, floors: 4, roof: 'hip', tint: 0xe8c89a, seed: 22 } },
  { street: 'main', side: 'west', s: 29.3, shop: 'sign', p: { style: 'townhouse', bays: 3, floors: 2, roof: 'gable-street', tint: 0x9cd6d0, seed: 23 } },
  // main street, east side
  { street: 'main', side: 'east', s: 10.2, shop: 'awning', p: { style: 'townhouse', bays: 3, floors: 2, roof: 'gable-street', tint: 0xf2e6d8, shutterColor: 0xd43a8a, seed: 31 } },
  { street: 'main', side: 'east', s: 17.2, shop: 'sign', p: { style: 'workshop', bays: 2, floors: 3, roof: 'gable', tint: 0xe8b4c4, seed: 32 } },
  { street: 'main', side: 'east', s: 24.0, p: { style: 'palazzo', bays: 3, floors: 3, roof: 'hip', balcony: 1, seed: 33 } },
  { street: 'main', side: 'east', s: 31.0, shop: 'awning', p: { style: 'townhouse', bays: 2, floors: 4, roof: 'gable', tint: 0xc4b0e8, shutterColor: 0xffb347, seed: 34 } },
  // west alley (narrow, lived-in)
  { street: 'west', side: 'north', s: 6.9, p: { style: 'townhouse', bays: 2, floors: 3, depth: 6, roof: 'gable', tint: 0x9cd6d0, seed: 41 } },
  { street: 'west', side: 'north', s: 12.6, p: { style: 'workshop', bays: 2, floors: 2, roof: 'gable-street', seed: 42 } },
  { street: 'west', side: 'north', s: 19.8, p: { style: 'townhouse', bays: 3, floors: 3, roof: 'hip', tint: 0xe8c89a, seed: 43 } },
  { street: 'west', side: 'south', s: 10.2, shop: 'sign', p: { style: 'workshop', facade: 'plaster', bays: 3, floors: 2, roof: 'gable', tint: 0xe8b4c4, stair: 'side', seed: 44 } },
  { street: 'west', side: 'south', s: 17.2, p: { style: 'townhouse', bays: 2, floors: 3, roof: 'gable', tint: 0xf2e6d8, shutterColor: 0x5b3a8c, seed: 45 } },
  { street: 'west', side: 'south', s: 23.0, p: { style: 'townhouse', bays: 2, floors: 2, roof: 'hip', tint: 0xc4b0e8, seed: 46 } },
  // east alley
  { street: 'east', side: 'south', s: 5.4, p: { style: 'townhouse', bays: 2, floors: 2, roof: 'hip', tint: 0x9cd6d0, seed: 51 } },
  { street: 'east', side: 'south', s: 12.6, shop: 'awning', p: { style: 'workshop', bays: 2, floors: 3, roof: 'gable', seed: 52 } },
  { street: 'east', side: 'north', s: 12.4, p: { style: 'townhouse', bays: 2, floors: 3, roof: 'gable-street', tint: 0xe8c89a, seed: 53 } },
];

// a covered passage: a room bridging the west alley between two houses
export const PASSAGE = { street: 'west', s: 12.4, span: 3.8 };

export const GARDEN = { name: 'Jardin clos', x: -49.5, z: -4.4, w: 14, d: 14, ry: Math.PI / 2 };

// canal (north–south), water level, quays; the bridge crosses it on the east alley's axis
export const CANAL = { x0: 33, x1: 43, z0: -40, z1: 60, water: -2.2, bed: -3.6 };
export const QUAYS = { west: { x0: 28.5, x1: 33 }, east: { x0: 43, x1: 46 }, z0: -26, z1: 48 };
export const BRIDGE = { a: [30.6, 0], b: [45.4, 0], width: 3.4, base: -2.6 };

// zone of contemplation: a round terrace at the cliff edge facing the Iris
export const BELVEDERE = { name: 'Belvédère du Silence', x: 55, z: 0, r: 8.5, pool: 2.2, stones: 7 };

// entrance gate at the south end of the main street; spawn just inside, looking north
export const GATE = { x: 0, z: 51.5 };
export const SPAWN = { x: 0, z: 48.5, yaw: 0 };

// vegetation masses (avoid streets): keep every view framed, never an empty field
export const GROVES = [
  { x: -8, z: -27, r: 12, species: { blossom: 1, violet: 1, cypress: 0.7 }, seed: 61 },
  { x: -27, z: 26, r: 14, species: { violet: 1, blossom: 0.8, amber: 0.4 }, seed: 62 },
  { x: 18, z: 33, r: 10, species: { blossom: 1, cypress: 0.8 }, seed: 63 },
  { x: 55, z: 31, r: 10, species: { willow: 0.6, violet: 1 }, seed: 64 },
  { x: 54, z: -22, r: 10, species: { cypress: 1, blossom: 0.6 }, seed: 65 },
  { x: -46, z: 20, r: 9, species: { amber: 0.5, violet: 1 }, seed: 66 },
  { x: 20, z: -26, r: 8, species: { cypress: 0.8, violet: 1 }, seed: 67 },
  { x: -40, z: -22, r: 10, species: { blossom: 1, violet: 0.7 }, seed: 68 },
  { x: -46, z: 36, r: 9, species: { violet: 1, cypress: 0.5 }, seed: 69 },
  { x: 60, z: 18, r: 7, species: { blossom: 1, willow: 0.5 }, seed: 70 },
  { x: 17, z: 50, r: 7, species: { amber: 0.6, blossom: 1 }, seed: 76 },
  { x: -20, z: 47, r: 8, species: { violet: 1, blossom: 0.6 }, seed: 77 },
  { x: 24, z: 14, r: 6, species: { cypress: 1, violet: 0.6 }, seed: 78 },
  { x: -30, z: 12, r: 7, species: { blossom: 1, amber: 0.4 }, seed: 79 },
  { x: -22, z: -14, r: 6, species: { cypress: 0.8, blossom: 1 }, seed: 80 },
];

// floating islands seen from the belvedere and the gate (decor, not walkable)
export const ISLANDS = [
  { x: 92, y: -4, z: -12, r: 7, trees: 3, seed: 71 },
  { x: 116, y: 6, z: 22, r: 5, trees: 2, seed: 72 },
  { x: 80, y: -14, z: 30, r: 4, trees: 1, seed: 73 },
  { x: 10, y: -10, z: 96, r: 6, trees: 2, seed: 74 },
  { x: -70, y: 2, z: -56, r: 5, trees: 2, seed: 75 },
];

// inhabitants (the game's Inhabitant actors): routines are paths [x, z] or a still post
export const PEOPLE = [
  // plaza
  { id: 'p1', pos: [-3.6, 4.2], face: 2.6, palette: 1, partner: 'p2', pair: 0, talkSide: 0 },
  { id: 'p2', pos: [-2.4, 5.4], face: -0.6, palette: 4, partner: 'p1', talkSide: 1 },
  { id: 'p3', pos: [8, 2], palette: 7, path: [[8, 2], [3, 8.5], [-6, 8], [-8.5, -1], [-3, -8], [5, -9.5]], pause: 2.5 },
  { id: 'p4', pos: [4.8, -3.9], face: 0.7, kind: 'elder', palette: 5, hat: true, look: [6.2, 1, -5.6] },
  { id: 'p5', pos: [-1, 9], kind: 'child', palette: 6, path: [[-1, 9], [4, 4], [6.5, -2.5], [3.5, -4.5], [-4, 4]], pause: 0.8 },
  // market stalls (in front of the gallery)
  { id: 'm1', pos: [-6.4, 7.9], face: -2.36, palette: 3 },
  { id: 'm2', pos: [-3.4, 10.6], face: -2.36, palette: 8, kind: 'elder' },
  // main street
  { id: 'r1', pos: [1.4, 40], palette: 2, path: [[1.6, 44], [1.4, 30], [0.8, 18], [1.6, 12], [-1.2, 14], [-1.6, 30], [-1.0, 44]], pause: 3 },
  { id: 'r2', pos: [-1.6, 26.2], face: 1.57, palette: 9, partner: 'r3', pair: 1, talkSide: 0 },
  { id: 'r3', pos: [-0.2, 26.4], face: -1.57, palette: 0, partner: 'r2', talkSide: 1 },
  { id: 'r4', pos: [2.4, 33], kind: 'elder', palette: 5, face: -1.57 },
  // west alley and garden
  { id: 'w1', pos: [-22, 2.4], palette: 4, path: [[-14, 1.2], [-22, 2.6], [-30, 0.2], [-40, -3.2], [-48, -4.4], [-40, -3.2], [-28, 0.6]], pause: 4 },
  { id: 'w2', pos: [-52.5, -7.2], kind: 'elder', palette: 1, face: 0.8, look: [-49.5, 0.8, -4.4] },
  { id: 'w3', pos: [-47.6, -0.8], kind: 'child', palette: 6, path: [[-47.6, -0.8], [-51.6, -0.8], [-51.6, -8], [-47.6, -8]], pause: 1.5 },
  // east alley, quay, belvedere
  { id: 'e1', pos: [20, -2.6], palette: 8, path: [[13, -1], [24.5, -1.8], [30.6, 0.2], [30.8, 14], [30.8, -12], [30.6, 0.2], [24.5, -1.8]], pause: 3 },
  { id: 'e2', pos: [31.2, 9], palette: 3, face: 1.57, look: [38, -2, 9] },
  { id: 'b1', pos: [59.6, -2.2], palette: 2, face: 1.57, look: [200, 18, -40] },
  { id: 'b2', pos: [58.4, 3.4], palette: 9, kind: 'elder', face: 1.57, look: [200, 18, -40] },
];

// short barks (original, non-canonical demo lines) by inhabitant id
export const BARKS = {
  p4: ['L\'eau ne coule que quand personne ne la regarde.', 'Reste un peu. La place se souvient des pas.'],
  m1: ['Des lueurs, des lueurs encore chaudes.', 'Tout se vend ici, sauf le temps.'],
  m2: ['Prends ce qui te parle. Le reste attendra.'],
  r4: ['La tour veille depuis plus longtemps que nous.'],
  w2: ['Ce jardin pousse dans le silence.', 'Assieds-toi. Il n\'y a rien à faire ici.'],
  e2: ['Le canal descend vers le vide, et le vide ne déborde jamais.'],
  b1: ['…'],
  b2: ['Regarde sans chercher.'],
};

// zones (for audio, hints, tests): first match wins
export const ZONES = [
  { id: 'belvedere', kind: 'circle', x: BELVEDERE.x, z: BELVEDERE.z, r: BELVEDERE.r + 1 },
  { id: 'garden', kind: 'rect', x0: GARDEN.x - 8, x1: GARDEN.x + 8, z0: GARDEN.z - 8, z1: GARDEN.z + 8 },
  { id: 'plaza', kind: 'circle', x: 0, z: 0, r: PLAZA.r + 1 },
  { id: 'bridge', kind: 'rect', x0: CANAL.x0 - 2.5, x1: CANAL.x1 + 2.5, z0: -2.5, z1: 2.5 },
  { id: 'quay', kind: 'rect', x0: QUAYS.west.x0, x1: QUAYS.east.x1, z0: QUAYS.z0, z1: QUAYS.z1 },
  { id: 'main', kind: 'path', street: 'main', r: 6 },
  { id: 'west', kind: 'path', street: 'west', r: 4 },
  { id: 'east', kind: 'path', street: 'east', r: 4 },
];

// a walk through every part of the quarter (tests, captures): [x, z]
export const TOUR = [[0, 48.5], [0, 30], [0, 13], [-5, 4], [-12, 1.2], [-20, 2.6], [-28, 0.6], [-36, -2.4], [-42.5, -3.8], [-46, -4.4], [-49.5, 0], [-46, -4.4], [-36, -2.4], [-20, 2.6], [-11, 1], [0, -5.5], [11.5, -0.8], [18.5, -2.8], [24.5, -1.8], [30.6, 0], [38, 0], [45.4, 0], [52, 0], [58.5, 0]];
