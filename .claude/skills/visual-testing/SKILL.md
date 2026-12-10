---
name: visual-testing
description: Tester visuellement et fonctionnellement THE ABSENCE OF EVERYTHING dans le cloud sans GPU (Playwright + SwiftShader) — captures de vues, parcours complet automatisé, tests tactiles, sauvegarde, budgets, comparaison avant/après. À utiliser pour prouver qu'une modification marche avant de la déclarer finie ou de fusionner.
---

# Tests visuels et fonctionnels

## Quand l'utiliser
Toujours, avant de dire « c'est fait » : toute modification de `src/` passe par au moins `npm test`. Ce skill dit quoi lancer en plus, et comment lire les résultats.

## Prérequis
- Playwright est préinstallé dans le cloud : `require('playwright')`. **Ne jamais lancer `playwright install` dans le cloud.** En CI, il est installé par le workflow.
- `npm run build` avant tout test navigateur (les tests lisent `dist/`).
- Lire `AI_KNOWLEDGE/PIPELINE.md` et `CLOUD-LIMITS.md`.

## Les tests
| Commande | Vérifie | Durée |
|---|---|---|
| `npm test` | check (syntaxe, secrets, licences, narration), build, smoke low | ~25 s |
| `node tools/studio/smoke.cjs --q=medium --out=<dossier>` | erreurs JS et shader, budgets medium, 4 captures | ~20 s |
| `node tools/shoot.cjs city <dossier>` | 9 captures de la ville (`VIEWS='[[nom,x,y,z,yaw,pitch],...]'` pour d'autres vues ; `PERF=1` ajoute les coûts) | ~1 min |
| `DEBUG=autostart,fast node tools/shoot.cjs story <dossier>` | partie complète, actes I à VI, jusqu'à `NEXT WORLD` | 10 à 25 min |
| `FROM=1 DEBUG=autostart,fast EXTRA='&cp=temple' node tools/shoot.cjs story <dossier>` | depuis un point de contrôle | plus court |
| `FROM=choice OPT=1 ...story` | fin B | court |
| `node tools/touch.cjs` | commandes tactiles (stick, regard, yeux, action, choix, pause) | ~2 min |
| `node tools/continue.cjs` | Continuer, reprise, Recommencer | ~2 min |
| `node tools/portraits.cjs <dossier>` | gros plans des expressions de Kai et de l'Archiviste | ~1 min |
| `node tools/shoot.cjs cityaudio <dossier>` | RMS audio par zone | ~2 min |

Les longues commandes se lancent en arrière-plan, avec la sortie redirigée vers un fichier (`> log.txt 2>&1`). On lit le fichier ensuite. Ne pas passer la sortie dans un pipe `| tail` d'un processus tué par un timeout : la sortie serait perdue.

## Lire les résultats
- **Erreurs :** `pageerror` et `shader:` sont bloquantes. « GPU stall due to ReadPixels » est bénin (dû aux captures).
- **Captures : les regarder** (Read sur le `.png`). Un test qui passe avec une image noire ou vide est un échec.
- **Temps :** SwiftShader fait 1 à 2 images/s. Les attentes se font en temps de jeu (`gsleep`), et `debug=fast` fixe `dt` à 0,25.

## Avant et après
1. `git stash`, ou `git worktree add ../base origin/main`, pour construire l'état de base.
2. Mêmes vues et même qualité, dans deux dossiers `avant/` et `apres/`.
3. Joindre les paires au rapport ; captures définitives dans `docs/captures/` en `.jpg` (`avant-NN-*.jpg`, `apres-NN-*.jpg`).

## Validation
- [ ] Commandes lancées et extraits de sortie (copiés, pas résumés) dans le rapport.
- [ ] Captures examinées.
- [ ] CI verte sur la branche.

## Références
- `references/writing-a-scenario.md` : ajouter un scénario à `tools/shoot.cjs`.
