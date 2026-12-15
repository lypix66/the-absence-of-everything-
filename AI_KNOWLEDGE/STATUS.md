# État du projet

_Mis à jour : 15 décembre 2026, phase 07 du studio._

## Jouable
- **Chapitre I « Le Seuil ».** 6 actes, 2 fins, ~25 min, testé de bout en bout par `tools/shoot.cjs story`. Rapport : `docs/07-RAPPORT-FINAL.md`.
- **Monde II « La Création ».** Court.
- **Ancien Monde I « L'Éveil ».** Conservé (`?world=awakening`).

## Outils de production (phase 02, branche `studio/phase-02-procedural-3d`, non fusionnée)
- Générateurs procéduraux `src/procgen/` + démo `dist/procgen.html` (rue, nature). Voir `PROCGEN.md`.
- Import d'assets avec contrôle de licence et catalogue, export GLB des générateurs. Voir `ASSETS.md`.
- **Pas encore utilisés par le jeu.**

## Couche de production (phase 03, branche `studio/phase-03-production`, non fusionnée)
- `src/production/` : monde (cartes, quartiers, dimensions, collisions), personnages (squelette de 22 os aux noms Mixamo, skinning, 7 animations, 11 expressions faciales, navigation A*, comportements), gameplay (interactions, énigmes, progression, sauvegarde v3), narration (graphes de dialogue, personnalités, choix, réactions, déclencheurs, conversations), audio (événements, spatial, ambiances, musique adaptative), VFX (dissolution, transformation, particules, passe de perception), performance (moniteur, audit, fuites).
- Bac à sable `dist/studio.html` (hors APK). Contrats entre départements : `DEPARTMENTS.md`.
- Tests : 33 unitaires (dans `npm run check`), 38 contrôles navigateur (`npm run test:studio`), dont 5 références visuelles.
- **Rien n'est branché dans le Chapitre I.** Contenu de démo non canonique.

## Quartier de la Veille (phase 04, branche `studio/phase-04-quartier`, non fusionnée)
- Quartier complet et jouable de la Ville du Seuil : `index.html?world=quartier`. Il comprend :
  - une place ;
  - 6 bâtiments principaux de styles différents et 16 maisons, dont 9 commerces ;
  - une rue et deux ruelles ;
  - un jardin, un canal avec quai, un pont ;
  - un belvédère de contemplation ;
  - 18 habitants.
- Entièrement procédural (`src/worlds/district/`). Testé par `npm run test:district` (14 contrôles, dont le parcours complet à pied). Rapport : `docs/11-RAPPORT-STUDIO-PHASE-04.md`.
- **Hors du parcours du Chapitre I.** Il sert de référence pour les futures dimensions.

## Consolidation (phase 05, branche `studio/phase-05-consolidation`, non fusionnée)
- Les suites navigateur tournent en CI (`ci.yml`, job `smoke`).
- Retouches visuelles :
  - fleurs à corolle ;
  - feuillage de pergola en petites feuilles ;
  - ampoules de guirlande plus petites ;
  - quai du quartier avec barques, bancs et caisses.
- Rapport global et visuel du jeu entier, destiné à un relecteur extérieur (ChatGPT) : `docs/12-RAPPORT-GLOBAL.md` et `docs/12-RAPPORT-GLOBAL.pdf`.

## Évolution visuelle (phase 06, branche `studio/phase-06-visual-evolution`, non fusionnée)
- Laboratoire jouable **ABSOLUTE_VISUAL_EVOLUTION_LAB** : `index.html?world=lab` (`&preset=dawn|dusk|night|cosmic`, touches 1 à 4). Zones A (architecture et intérieur), B (forêt et jardin), C (île, cascade, rivière, ruines, observatoire, cosmique), D (Kai et 3 habitants v2), E (4 préréglages), F (promenade).
- Nouveaux générateurs dans `src/procgen/evolution/` : arbres, flore, reliefs et eau, kit d'architecture, atmosphère. Masques et costumes v2 : `src/production/characters/Wardrobe.js`. Voir `PROCGEN.md`.
- Tests : `npm run test:lab` (12 contrôles, basse, moyenne et haute), exports GLB des nouveaux générateurs. Rapport : `docs/reports/PHASE_06_VISUAL_EVOLUTION.md`.
- **Intégration au Chapitre I :** voir la phase 07. La forêt et le rendu crépuscule y sont intégrés ; le quartier ne l'est pas.

## Intégration au Chapitre I (phase 07, branche `studio/phase-07-integration`, non fusionnée)
- Étape 1 : forêt de la phase 06 (arbres, prairies, perles et spores lumineuses) dans le Chapitre I. Revue AD : 7,5/10, accepté avec réserves.
- Étape 2 : rendu crépuscule du labo dans le Chapitre I. Faite.
- Étape 3 : extérieur de A dans le Chapitre I. Pilote refusé en l'état par l'AD (5,5/10), sorti sur `studio/phase-07-rue`, à corriger.

## Points faibles connus (repris du rapport final)
- Habitants stylisés, simples de près.
- Salle du temple sobre.
- Pas de zone de forêt dédiée.
- Fluidité réelle jamais mesurée sur téléphone.
- APK signé avec la clé debug.

## Prochaines phases (proposées, non commencées)
1. **Brancher la couche de production dans le Chapitre I**, système par système (dialogues compilés via `toSteps`, puis interactions, puis audio et VFX), chaque étape sur sa branche.
1. **Reconstruction de la ville** avec les générateurs de `src/procgen/`, après validation de la démo par l'auteur.
2. **Compteur de performance en jeu** (`?debug=fps`), pour mesurer sur le S24.
3. **Signature de release** avec une clé stockée dans les secrets GitHub (si publication sur le Play Store).
4. **Monde III.**
