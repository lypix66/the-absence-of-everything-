---
name: city-generation
description: Générer ou densifier une ville, un quartier, une rue, une place, un marché ou un intérieur avec le kit procédural du Seuil (Kit, house, stall, lampPost, lantern, Ground). À utiliser pour tout travail d'urbanisme ou de décor bâti dans src/worlds/*/City.js.
---

# Génération de ville

## Quand l'utiliser
Ajouter ou refaire un quartier, une rue, une place, un marché, un intérieur visitable ou un balcon. Pas pour un objet isolé unique (skill `procedural-modeling`).

## Prérequis à lire
- `AI_KNOWLEDGE/ART-BIBLE.md` (interdits, densité) et `PERFORMANCE.md` (budgets).
- L'en-tête de `src/worlds/threshold/City.js` (plan de la ville, constantes `Y` et `P`).
- `references/kit-api.md`.

## Procédure
1. **Plan au sol.** Dessine la zone en coordonnées monde (tableau ou ASCII) : emprise, hauteur `Y`, accès, repère lointain visible, chemin principal. Fais-le valider par le Level Designer s'il y a un enjeu de parcours.
2. **Sol et collisions.** `ground.disc`, `ground.rect` ou `ground.ramp`, avec l'étiquette de surface (`stone`, `wood`, `grass`) pour les pas. Puis `kit.solid` (boîtes) et `kit.post` (cercles) pour tout obstacle.
3. **Masses.** `house(kit, { x, y, z, ry, w, d, floors, rng, door, ... })`, en variant `w`, `d`, `floors` et `ry` à chaque maison. Graine fixe `mulberry32(seed)` : la ville doit être identique à chaque lancement.
4. **Détails denses.** Fenêtres et fleurs (dans `house`), `stall` (marché), `bench`, `lampPost`, `lantern`, balustrades, `createFlowers`, `createGrass`.
5. **Lumière.** Les lanternes sont émissives et entrent dans le pool de 4 lumières. Le chemin principal est plus clair que les côtés.
6. **Vie.** Prévois les emplacements des habitants (routines dans `Threshold.js`, côté Gameplay Developer) et un son (skill `audio`).
7. **Fusion.** Tout passe par le `kit` de la zone, puis `kit.build(group)`. Vérifie le nombre d'appels avec `npm run smoke`.

## Règles anti-répétition
- Jamais plus de 3 maisons identiques visibles ensemble : fais varier les dimensions, la toiture, la couleur d'enduit (palette), les balcons, l'orientation.
- Un alignement parfait est interdit. Décale de ±0,3 à 0,8 m et tourne de ±4°.
- Chaque place a un « centre » (fontaine, arbre, statue, puits).

## Validation
- [ ] `npm test` passe (budgets).
- [ ] 3 captures ou plus de la zone (`VIEWS='[...]' node tools/shoot.cjs city <dossier>`), validées par l'Art Director.
- [ ] Collisions : marche contre chaque façade sans traverser ni rester bloqué.
- [ ] `story` depuis le point de contrôle de la zone passe.

## Références
- `references/kit-api.md` : API du kit, de `house` et de `Ground`, avec exemples.
- `references/district-recipes.md` : recettes de quartiers (résidentiel, marché, sacré, belvédère).

## Outils procéduraux (phase 02)
`src/procgen/` fournit `streets.generate` (règles de variété), `buildings.generate` (5 styles, 6 toits, proportions bornées), `props`, `lighting` (pool de lumières réattribué). Fiche : `AI_KNOWLEDGE/PROCGEN.md`. Prototyper un quartier dans `src/demo/procgen-demo.js`, le valider avec `npm run demo` (captures, coûts, fuite mémoire), puis seulement proposer son intégration au jeu à l'auteur.
