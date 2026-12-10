# ABSOLUTE STUDIO AI — rapport de la phase 01

**Infrastructure et orchestration**, 10 décembre 2026. Branche `studio/phase-01-infrastructure`.

Aucune scène jouable n'a été modifiée. La reconstruction de la ville n'est pas commencée.

## Audit (détail : `AI_KNOWLEDGE/00-AUDIT-PHASE-01.md`)
| Élément | Constat vérifié |
|---|---|
| Moteur | Three.js **0.170.0 (r170)**, et non r128 ; moteur maison, WebGL2, post-traitement HDR |
| Langages | JavaScript ES2020 (~7 800 lignes), GLSL, HTML/CSS, Java/Gradle (coque Android), Python, Node |
| Dépendances | `three` 0.170.0, `esbuild` 0.24.0 ; Playwright 1.63 (cloud, CI) ; JDK 17 et Gradle (CI) |
| Build | esbuild vers `dist/`, puis WebView Android (minSdk 26, targetSdk 34, signature debug) |
| Assets | 21 textures CC0 Poly Haven ; aucun modèle importé, aucun fichier son (tout est procédural) |
| Tests | scripts Playwright manuels ; `npm test` n'existait pas |
| CI | `android.yml` seul, sans contrôle qualité ; `main` non protégée |
| Mobile | commandes tactiles testées, qualité Basse par défaut, descente de qualité automatique ; fluidité réelle jamais mesurée sur appareil |

## Composants installés
- **Mémoire.**
  - `CLAUDE.md` : règles et orchestration du studio.
  - `AI_KNOWLEDGE/` : 14 fiches (audit, architecture, moteur, art, canon, audio, performance, pipeline, assets, propriété des fichiers, limites cloud, décisions, état).
- **Agents** (`.claude/agents/`) : `art-director`, `environment-artist`, `level-designer`, `artist-3d`, `gameplay-developer`, `narrative-designer`, `audio-designer`, `optimization-engineer`, `qa-engineer`. Chacun a :
  - un rôle ;
  - ses compétences ;
  - ses limites ;
  - ses outils autorisés ;
  - ses critères de validation ;
  - un format de rapport.
- **Skills** (`.claude/skills/`) : `world-building`, `city-generation`, `asset-creation`, `procedural-modeling`, `shaders`, `characters`, `animation`, `narrative`, `audio`, `optimization`, `visual-testing`. Chacun a son `SKILL.md`, ses références et ses scripts ou exemples si nécessaire.
- **Outils** (`tools/studio/`) :

  | Outil | Rôle |
  |---|---|
  | `secret-scan.mjs` | détection de secrets |
  | `check-assets.mjs` | contrôle des licences d'assets |
  | `lint-story.mjs` et `canon-lines.json` | format des dialogues et répliques imposées |
  | `check-syntax.mjs` | syntaxe et imports |
  | `smoke.cjs` et `budgets.json` | navigateur, erreurs, budgets de rendu, captures |
  | `model-lab.cjs` | modélisation procédurale vers `.glb` et planche 4 vues, sans Blender |
  | `main-protection.json` | configuration de protection attendue |

- **Scripts npm** : `build`, `check` (et `check:*`), `smoke`, `test`, `model`.

## Automatisations actives
| Automatisation | Où | Effet |
|---|---|---|
| CI `checks` | `.github/workflows/ci.yml`, toute branche sauf main, et PR | syntaxe, secrets, licences, narration, build |
| CI `smoke` | idem | Chromium et SwiftShader en low et medium, budgets, captures en artefact |
| Contrôle avant APK | `android.yml` | `npm run check` avant la construction de l'APK |
| Points de restauration | `restore-point.yml` | tag `restore/<date>-<sha>` à chaque arrivée sur main |
| Permissions | `.claude/settings.json` | développement et tests sans confirmation ; fusion, release, workflow, `reset --hard`, `npm install` sur confirmation ; secrets et pushs forcés refusés |
| Garde-fou | `.claude/hooks/guard.mjs` (PreToolUse) | refuse : commit ou push sur main, push forcé, `--no-verify`, écriture de secrets, commit contenant un secret. Demande validation : fusion, release, appels API GitHub en écriture, suppressions |

## Tests réalisés
| Test | Résultat |
|---|---|
| `npm test` (local) | OK : syntaxe (jeu et 12 scripts), secrets (0), assets (21 licenciés), narration (33 dialogues, 286 répliques, 7 répliques canoniques), build, smoke low |
| `smoke.cjs --q=medium` (local) | OK : 0 erreur ; place 180/230 appels, marché 274/310, temple 119/135, observatoire 100/120 |
| CI sur la branche | 1er run (48608795222) : `checks` et `smoke` OK. 2e run : `smoke` en échec sur un dépassement de délai de **capture d'écran** (rendu logiciel lent sur le runner GitHub), sans erreur de jeu. Corrigé : délai de 90 s, nouvel essai, capture manquée signalée comme avertissement. 3e run (48610658417) : `checks` et `smoke` OK, mêmes mesures qu'en local |
| Contrôles négatifs | réplique canonique modifiée : détectée ; jeton GitHub factice dans une modification : refusé |
| Garde-fou (19 cas simulés) | push main, push forcé, `--no-verify`, commit sur main, `.env`, secret : refusés ; merge, `rm -rf src`, `reset --hard`, API en écriture : validation demandée ; push de branche, tests, édition normale : autorisés |
| `model-lab` sur `examples/lanterne.js` | `.glb` de 30 Ko, planche 4 vues correcte, 920 triangles, 3 matériaux |
| Squelette de monde (`world-template.js`) | s'empaquette sans erreur |

## Limitations cloud (détail : `AI_KNOWLEDGE/CLOUD-LIMITS.md`)
- **Pas de GPU.** Rendu logiciel, donc pas de mesure d'images/s représentative. On mesure les appels de rendu et les triangles.
- **Blender, Android SDK et Gradle non installés.** Modélisation par `model-lab` ; APK construit seulement en CI.
- **`/plugin` indisponible dans le cloud** : le plugin `game-pipeline` n'a pas pu être installé. Son rôle est couvert par les agents et skills du dépôt.
- **Écriture des paramètres GitHub refusée par le proxy (HTTP 403).** La protection de `main` n'a pas pu être activée depuis la session ; l'auteur doit l'activer (procédure dans `AI_KNOWLEDGE/PIPELINE.md`).
- Réseau limité aux registres de paquets, à Poly Haven, ambientCG et `dl.google.com`.
- Conteneur éphémère : tout doit être poussé.

## Restant à faire par l'auteur
1. **Activer la protection de `main`** dans GitHub (5 cases, voir PIPELINE.md).
2. **Valider la fusion** de `studio/phase-01-infrastructure` vers `main`. Cette fusion reconstruira l'APK ; le jeu, lui, est inchangé.
