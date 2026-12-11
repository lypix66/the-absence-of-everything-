# Architecture

## Flux d'une image (`src/main.js`, `loop()`)
1. **Pas de temps.** `dt = min(getDelta, 1/20)`. Le drapeau de test `fast` force `dt = 0.25` ; en pause, `dt = 0`.
2. **Temps global.** `G.uTime.value += dt`, puis `tickTime()` fait avancer les minuteries de jeu (`gwait`, `gtween`, dans `core/time.js`). Ces minuteries suivent le temps de jeu, pas l'horloge réelle : la pause les fige.
3. **Mise à jour.**
   - Sur l'écran titre : `world.titleCamera()`.
   - En jeu : `player.update(dt, input, world)`, puis `world.update(dt)`, puis `audio.updateListener(camera)`.
4. **Rendu.** `engine.render(dt)` enchaîne le rendu, le reflet de la mer, le post-traitement et la descente de qualité automatique.

## Contrat d'un monde (`src/worlds/*/`)
Un monde est une classe construite avec `new World(game)`.

| Méthode | Obligatoire | Rôle |
|---|---|---|
| `build()` | oui | construit la scène dans `game.engine.scene` |
| `start({ skipIntro })` | oui | lance le monde |
| `update(dt)` | oui | mise à jour de chaque image |
| `groundHeight(x, z, y)` | oui | hauteur du sol |
| `collide(nx, nz, y, r)` | oui | collisions, renvoie `{x, z}` |
| `interact()` | oui | action du joueur |
| `dispose()` | oui | nettoyage |
| `onSize(w, h)` | non | redimensionnement |
| `titleCamera(t, cam)` | non | caméra de l'écran titre |

L'ordre des mondes est défini dans `main.js` (`worldList`). Un monde appelle `game.nextWorld()` pour passer au suivant.

## Modules
| Dossier | Contenu | API clé |
|---|---|---|
| `core/` | `Input` (clavier, souris, tactile, `IS_TOUCH`), `Player` (marche 5,2 m/s, course 9 m/s, gravité, collisions déléguées au monde), `noise` (Simplex, `mulberry32`, `damp`), `time` (`gwait`, `gtween`) | |
| `render/` | `Engine` (`QUALITY` low/medium/high, composer, reflet, auto-qualité), `glsl.js` (bus d'uniforms `G`, `patchStandard`, `NOISE`, `FOG_PARS`), `Bloom.js`, `passes.js` (god rays, `FinalShader` : yeux, paupières, fondu, distorsion) | voir ENGINE.md |
| `systems/` | `DialogueSystem` (dialogues sous forme de données, choix, conditions, drapeaux, appels), `GazeSystem` (cibles de regard, niveaux 1 à 5, maintien du regard), `BlinkSystem` (bascules visibles yeux fermés), `SaveSystem` (localStorage `aoe.save.chapter1`, v2) | formats en tête de chaque fichier |
| `actors/` | `Kai` (robot compagnon, 8 expressions de visage, suivi, gestes, voix), `Inhabitant` (habitants en robe, routines, masques, fondu), `mergeByMaterial` | |
| `audio/` | `AudioEngine` (bus master/music/amb/sfx, cloches FM, nappes, chœurs, bruits, sources spatiales HRTF, voix de Kai et murmures) | voir AUDIO.md |
| `ui/` | `UI` (sous-titres, choix, objectif, invites, toasts) | DOM de `index.html` |
| `worlds/threshold/` | Chapitre I : voir ci-dessous | |
| `worlds/creation/` | Monde II (La Création), plus court | |
| `worlds/awakening/` | Ancien Monde I : mer, arbres, rochers, colonnade. Plusieurs modules (`Ocean`, `Trees`) sont réutilisés par `threshold` | |

## Production procédurale (`src/procgen/`, `src/demo/`)
Bibliothèque de générateurs indépendants (bâtiments, rues, terrain, végétation, ponts, mobilier, éclairage, environnements) et chargeur d'assets catalogués. **Non branchée sur le jeu** : utilisée par la démo `dist/procgen.html` (hors APK) et par l'export GLB. Voir `PROCGEN.md`.

## Chapitre I (`src/worlds/threshold/`)
| Fichier | Rôle |
|---|---|
| `Threshold.js` | Chef d'orchestre du chapitre : construction, PNJ, cibles de regard, bascules yeux fermés, actes I à VI, points de contrôle, mise à jour |
| `City.js` | Géométrie de la ville : quartiers, temple, observatoire, pont |
| `buildings.js` | Façades et bâtiments paramétriques |
| `geo.js` | Kit de fusion de géométries par matériau, primitives (`wobblyBox`, `archFrame`, `gablePrism`), UV locales |
| `materials.js` | Matériaux PBR texturés, `REALITY_WARP` |
| `nature.js` | Végétation |
| `Ground.js` | Hauteurs, collisions (boîtes et cercles), étiquettes de sol pour les pas |
| `props.js` | Accessoires : statue, éclats, structures de lumière, étoiles, Entité |
| `story.js` | Toutes les répliques (données) |
| `CityAudio.js` | Ambiances par zone, musique selon l'acte |

## Paramètres d'URL (tests et débogage)
| Paramètre | Effet |
|---|---|
| `?q=low\|medium\|high` | qualité |
| `?world=awakening` | ancien Monde I |
| `?world=quartier` | quartier de la Veille (phase 04, hors parcours du Chapitre I) |
| `?world=lab` | laboratoire visuel ABSOLUTE_VISUAL_EVOLUTION_LAB (phase 06, hors parcours) ; `&preset=dawn`, `dusk`, `night` ou `cosmic` ; touches 1 à 4 |
| `?cp=shore\|city\|temple\|mirror\|conversation\|choice` | démarre à un point de contrôle |
| `?debug=autostart,skipintro,fast` | démarre sans menu, saute l'intro, temps accéléré |

`window.__game` et `window.__G` sont exposés pour les tests automatisés.

## Sauvegarde
Format : `{ version: 2, checkpoint, flags, choices, playTime }`. Toute modification du format **incrémente VERSION** dans `SaveSystem.js`, avec une migration ou une réinitialisation explicite.

## Couche de production (`src/production/`, phase 03)
Bibliothèque de départements indépendants, reliés par un bus d'événements, pour construire des cartes, des personnages, des énigmes, des dialogues, des sons et des effets. Ce n'est **pas encore branché dans le jeu**. Le bac à sable `dist/studio.html` (hors APK) assemble tout sur `Engine`, `Player`, `Input` et `AudioEngine`. Détail et contrats : [DEPARTMENTS.md](DEPARTMENTS.md).

## Quartier de la Veille (`src/worlds/district/`, phase 04)
- `plan.js` : données pures (plateau, place, 3 rues, 6 bâtiments principaux, 16 maisons, jardin, canal, pont, belvédère, bosquets, habitants, répliques, zones, parcours de test). On modifie le quartier ici d'abord.
- `build.js` : construit le quartier avec les générateurs de `src/procgen/` et le `CollisionWorld` de `src/production/world/`. Placement automatique : une maison glisse le long de sa rue (pas de 0,25 m) jusqu'à ne chevaucher ni voisin ni chaussée.
- `District.js` : monde au contrat standard (`build`, `start`, `update`, `groundHeight`, `collide`, `interact`, `dispose`, `titleCamera`). Habitants = `src/actors/Inhabitant`. Contemplation : immobilité au belvédère → Iris, brouillard, vignette.
- Accès : `index.html?world=quartier`. Le Chapitre I n'est pas modifié.
- `Engine.compile()` compile les shaders pour la cible réelle du rendu (tampon du composer), au chargement de chaque monde.

## Laboratoire visuel (`src/worlds/lab/`, phase 06)
- `plan.js` : données pures. Contour du plateau flottant (56 points, bruit), mesa de 11 m à l'est, place centrale, zones A (rue de 6 bâtiments et temple), B (forêt, jardin, grand arbre), C (île, cascade, rivière, pont, ruines, observatoire, structure cosmique), D (place du village), chemins, parcours `TOUR` (zone F).
- `build.js` : construit tout avec `WorldBuilder` (générateurs de la phase 02 et de `src/procgen/evolution/`) et le `CollisionWorld`. Renvoie `{ root, collision, heightAt, buildings, trees, cosmic, stats, dispose }`. `Lab.buildData` le réexpose pour les tests (déterminisme, mémoire).
- `Lab.js` : contrat de monde, `Atmosphere` (zone E), `ZoneD`.
- `ZoneD.js` : Kai (fichier `src/actors/Kai.js` **inchangé**, piloté par son API publique) et 3 `Character` de la couche de production, avec masques et costumes v2. Touche `E` près d'un habitant : réplique propre au labo (non canonique).
- Le Chapitre I et le quartier ne sont pas modifiés.
