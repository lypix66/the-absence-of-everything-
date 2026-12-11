# Phase 06 — Audit de référence (avant modification)

_11 décembre 2026. Branche `studio/phase-06-visual-evolution`, créée au sommet de `studio/phase-05-consolidation`._

## Dépôt
- `main` est à `57eb6a0` : reconstruction du Chapitre I. **Aucune phase du studio n'y est fusionnée.**
- Les branches du studio forment une pile linéaire :
  - `phase-01` : +5 commits ;
  - `phase-02` : +8 ;
  - `phase-03` : +11 ;
  - `phase-04` : +14 ;
  - `phase-05` : +17.
- La phase 06 part de `phase-05`, qui contient les générateurs (phase 02), la couche de production (phase 03), le quartier (phase 04) et la CI étendue (phase 05).
- **L'APK publié ne contient rien de tout cela.**
- Fichiers réellement utilisés par le jeu publié :
  - `src/worlds/threshold`, `src/actors`, `src/systems`, `src/render`, `src/audio` ;
  - **pas** `src/procgen` ni `src/production`, qui ne servent qu'à la démo procédurale, au bac à sable et au quartier `?world=quartier`.

## Tests de référence (avant toute modification)
```
npm test                          → OK (check, build, smoke : 0 erreur, 0 budget dépassé)
node tests/browser/run-all.cjs    → studio 21/21 · audio 9/9 · export 3/3 · visual 5/5 · district 14/14
```

## Défauts reproductibles des générateurs
Constatés sur les captures haute qualité de la démo procédurale (`docs/reports/phase-06/avant/`), produites par le moteur réel.

| Catégorie | Défaut observé | Capture | Cause dans le code |
|---|---|---|---|
| Arbres | Couronnes de 2 à 10 grosses boules par arbre ; 3 à 5 branches droites, sans ramification ; cyprès en « bonhomme de neige » | `avant-foret`, `avant-arbre-proche` | `VegetationGenerator.variant` : icosphères rugueuses sur 3 à 5 pointes |
| Buissons | Une seule icosphère étirée | `avant-etal-props` | `bushes()` |
| Fleurs de jardinière | Icosaèdres-gemmes posés sur des boules | `avant-etal-props` | `PropGenerator.planter` |
| Herbe | Touffes à 7 lames identiques, éparses | `avant-foret` | `grass()` |
| Falaises | Mur circulaire de blocs, strates horizontales régulières, sommet plat, aucune végétation | `avant-cascade`, `avant-ile` | `TerrainGenerator.cliff` (extrusion de chemin) |
| Îles flottantes | Cône renversé sous un disque, sans racines ni détails | `avant-ruines`, `avant-ile` | `floatingIsland` |
| Rivière | Ruban plat cyan clair, sans profondeur ni berges, bords nets | `avant-pont`, `avant-cascade` | `river()` (ruban) |
| Cascade | Un plan mince qui sort du mur ; pas de bassin source, pas de bassin d'arrivée | `avant-cascade` | `waterfall()` |
| Terrain | Grandes nappes vertes uniformes, collines lisses, peu de micro-relief | toutes | `terrain()` : bruit faible, couleurs à 3 paliers |
| Architecture | Façades riches, mais murs latéraux pleins (corrigé en partie en phase 04 avec l'option `sides`) ; toits en un seul plan texturé, sans rive, sans gouttière, sans faîtage ; aucun intérieur | `avant-batiment-cote`, `avant-toits` | `roof()` : un `gableRoof` texturé |
| Lumière | Ensemble sombre et en contre-jour ; violet dominant, peu de chaud hors des fenêtres ; pas de lumière d'appoint | toutes | `LightingGenerator.rig` : soleil + hémisphère seulement |
| Ruines | Colonnes isolées sur une dalle | `avant-ruines` | `ruins()` |
| Personnages (Chapitre I) | Masque blanc uni, capuche simple, aucun visage modelé | `docs/captures/apres-12-archiviste.jpg` | `src/actors/Inhabitant.js` |
| Personnages (couche de production) | Squelette 22 os, 11 morphs, 7 animations, mais une seule forme de masque (ellipsoïde pâle) | `docs/captures/phase-03/04-portrait-*` | `CharacterFactory` |

Autres défauts cités par l'auteur, vérifiés dans le code :
- **Pont** : l'arche fait `archDepth` 1,2 m pour 7,5 m de portée par défaut, ce qui donne une arche très surbaissée.
- **Statue** : un tour de lathe et un orbe, sans figure.
- **Étal** : son auvent est une simple boîte ; l'alignement est à revoir dans le labo.

## Défauts des mondes existants (hors périmètre immédiat)
Ils ne seront **pas** corrigés en phase 06 : l'intégration viendra après la validation du laboratoire.

| Défaut | Monde |
|---|---|
| Feuillage traversant la caméra (cristaux du grand saule) | Chapitre I |
| Habitants à masque blanc uniforme | Chapitre I |
| Intérieurs sobres (temple) | Chapitre I |
| Barques peu lisibles de nuit ; arbres en boules | Quartier de la Veille |

## Systèmes à améliorer (ordre de la phase)
1. Végétation : arbres ramifiés par familles, buissons de feuilles, fleurs, fougères, mousses, lianes, plantes lumineuses.
2. Architecture : toitures en rangs de tuiles avec rives, faîtage et gouttières ; soubassements ; nouveaux styles (pavillon, temple, observatoire, maison fantastique) ; intérieur visitable.
3. Reliefs : île flottante volumique, falaise à strates irrégulières avec surplombs et cavités, rivière à berges, cascade alimentée.
4. Lumière : lumière d'appoint et contre-jour lisible pour les 4 préréglages.
5. Personnages : masques variés (formes, reliefs, fissures, motifs, lumière intérieure), vêtements et accessoires.
6. Laboratoire `ABSOLUTE_VISUAL_EVOLUTION_LAB` (`?world=lab`), tests et rapport.
