---
name: world-building
description: Créer un nouveau monde ou chapitre jouable de THE ABSENCE OF EVERYTHING (classe World, ciel, sol, atmosphère, enchaînement des mondes), ou refondre l'ambiance générale d'un monde existant. À utiliser au début de tout nouveau monde (III à VI) ou d'une refonte d'atmosphère.
---

# Création de monde

## Quand l'utiliser
- Démarrer un nouveau monde : `src/worlds/<nom>/`.
- Changer l'atmosphère d'ensemble d'un monde : ciel, brouillard, lumière, palette, sol, mer.
- Pas pour une rue ou un quartier : c'est le skill `city-generation`.

## Prérequis à lire
`AI_KNOWLEDGE/ARCHITECTURE.md` (contrat d'un monde), `ENGINE.md`, `ART-BIBLE.md`, `NARRATIVE-CANON.md` (le verbe propre à ce monde).

## Procédure
1. **Fiche de monde** (`docs/NN-MONDE-<nom>.md`) :
   - thème philosophique en une phrase ;
   - variation des verbes (voir le tableau de NARRATIVE-CANON) ;
   - palette (sous-ensemble de la bible) ;
   - 3 à 5 zones avec leur rôle ;
   - durée cible ;
   - entrée et sortie.
2. **Squelette** : copie `references/world-template.js` dans `src/worlds/<nom>/<Nom>.js`. Il respecte le contrat : `build`, `start`, `update`, `groundHeight`, `collide`, `interact`, `dispose`.
3. **Branchement** : ajoute la classe dans `worldList` (`src/main.js`). La transition se fait par `game.nextWorld()` depuis le monde précédent.
4. **Atmosphère d'abord** : ciel, brouillard (`G.uFogColor`, `uFogDensity`), direction de l'Iris (`G.uSunDir`), sol. Fais une capture avant d'ajouter le moindre décor, pour valider la lumière.
5. **Zones** : chaque zone reçoit un repère lointain, une source de lumière et un élément vivant (ART-BIBLE, « densité »).
6. **Son** : une ambiance par zone (skill `audio`) dès le premier jet. Jamais de monde muet.
7. **Points de contrôle** : `SaveSystem` et `?cp=` pour tester chaque zone directement.

## Pièges
- `dispose()` doit libérer géométries, matériaux, textures et sources audio : on enchaîne les mondes sans recharger la page.
- Pas de `setTimeout` : utilise `gwait` et `gtween` (temps de jeu).
- Le monde doit fonctionner au toucher et en qualité Basse dès le premier jet.

## Validation
- [ ] `npm test` passe (ajoute les vues du monde dans `tools/studio/budgets.json` avec l'Optimization Engineer).
- [ ] Captures de chaque zone validées par l'Art Director.
- [ ] Parcours de bout en bout automatisé (scénario ajouté à `tools/shoot.cjs`).

## Références
- `references/world-template.js` : squelette minimal conforme au contrat.
- `references/atmosphere-recipes.md` : réglages de ciel et de brouillard par intention.

## Environnements procéduraux (phase 02)
Terrain (plateaux, rivières creusées), falaises en strates, cascades, rivières, forêts à règles (cœur dense, essences groupées, clairières), jardins à la française, ruines (dégradation dirigée), îles flottantes, structures cosmiques, ciel : `src/procgen/`, voir `AI_KNOWLEDGE/PROCGEN.md`. Composer pour la lumière : les surfaces importantes font face au soleil du préréglage (`sunDir`).
