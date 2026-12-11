# Rapport — Studio, phase 03 : capacités de production du jeu complet

_11 décembre 2026. Branche `studio/phase-03-production`, **non fusionnée**. Le jeu et l'APK ne changent pas._

## En une phrase
Le studio dispose maintenant d'une couche de production (`src/production/`) qui couvre chaque système du jeu. Ses départements sont reliés par un bus d'événements, et chaque fonctionnalité est vérifiée par un test qui **mesure** un résultat. Les systèmes existants du jeu n'ont pas été remplacés : des adaptateurs produisent leurs formats.

## Ce qui est fait et testé
| Département | Capacités | Preuve (test) |
|---|---|---|
| Environnements | cartes déclaratives validées, quartiers (rue, place, jardin, forêt, pont, ruines, île, cosmique), terrain, collisions, zones, 5 dimensions avec transitions | marche le long de la rue sans traverser les façades (15,1 m) ; fontaine, stèles et PNJ solides ; sortie de carte → réapparition ; zones rue → place |
| Personnages | squelette de 22 os aux noms Mixamo (+ table VRM, reciblage), skinning automatique, 7 animations, 11 expressions faciales et clignement, synchro labiale, regard vers le joueur, navigation A*, comportements (errer, suivre, remarquer, s'écarter) | le promeneur marche 5,3 m en 10 s sans entrer dans les solides ; la gardienne tourne la tête (erreur 0 rad) ; export `.glb` puis réimport : 22 os, 7 clips, 11 morphs |
| Gameplay | interactions (utiliser, regarder, proximité, clignement, immobilité) avec occlusion, énigmes (séquence, ensemble, interrupteurs, événement, immobilité), progression par étapes, sauvegarde v3 (somme de contrôle, migration, emplacements) | stèles dans le mauvais ordre → échec et remise à zéro ; bon ordre → résolue ; sauvegarde puis rechargement du point de contrôle |
| Narration | graphes de dialogue (choix, conditions, silences, réactions), personnalités (confiance, humeur, répliques courtes), gestion des conversations (priorités, interruption), déclencheurs | choix « dérangée » → réaction, confiance, indice ; revisite → réplique conditionnelle ; la validation refuse une réplique canonique reformulée |
| Audio | événements → sons (calés sur la mesure), sons spatialisés HRTF avec occlusion, ambiances en fondu, musique adaptative en 4 couches, ducking pendant les dialogues | rendu hors ligne mesuré : intensité 0,05 / 0,5 / 1 → RMS 0,0215 / 0,0298 / 0,0479 ; source à droite : gauche 0,0068, droite 0,0192 ; mur : aigus 0,0176 → 0,0065 |
| VFX | dissolution, transformation de l'environnement, particules GPU (poussière, lucioles, braises, âmes, étincelles, éclats), passe de perception (distorsion, onde, tunnel, vision double, désaturation) | dissolution mesurée à l'image : pierre 100 % → 72 % → 0 % ; énigme résolue → étincelles + onde ; yeux fermés → vision → retour ; dimension cosmique → vol et distorsion |
| Optimisation | moniteur (temps d'image, appels, triangles, programmes, textures, mémoire), budgets mobile-low / mobile-mid / desktop, audit de scène, suivi des chargements, détection de fuites | rue : 80 appels, 78 k triangles ; budget mobile-mid respecté ; 0 fuite après 3 constructions ; chargement ~255 ms |
| Tests | 33 tests unitaires, 38 contrôles navigateur, 5 références visuelles | voir ci-dessous |

### Commandes et résultats (11/12/2026)
```
npm run check          → OK (dont 33 tests unitaires, 0 échec)
npm run test:studio    → studio 21/21 · audio 9/9 · export 3/3 · visual 5/5
npm test               → check + build + smoke : OK
```
La régression visuelle est stricte : changer seulement l'expression de la gardienne fait échouer le portrait (essai fait).

## Documentation
- `AI_KNOWLEDGE/DEPARTMENTS.md` : **comment chaque département utilise les autres** (contrats d'événements, adaptateurs, recette pour ajouter une énigme ou un dialogue).
- Mises à jour : `ARCHITECTURE`, `OWNERSHIP` (propriétaires de `src/production/`), `PIPELINE` (commandes), `PERFORMANCE`, `AUDIO`, `STATUS`, `DECISIONS`.
- Captures : `docs/captures/phase-03/` (planche `00-planche.jpg`).

## Ce qui n'est pas fait
- **Rien n'est branché dans le Chapitre I.** C'est voulu : l'intégration se fera système par système, sur une branche dédiée, après votre accord.
- **Fluidité réelle non mesurée** : le cloud rend sans GPU. Le compteur existe (`studio.html?hud=1`) ; il faudra le lire sur le S24.
- **Visages et capuches simples** (aspect « casque »). Les morphs fonctionnent, mais le modelé reste à faire.
- **Contenu de démo non canonique** : quartier des lanternes, la gardienne.
- **Les suites navigateur ne sont pas en CI** : les ajouter demande de modifier un workflow, donc votre accord.
- La protection de `main` n'est toujours pas active sur GitHub.
