# Pipeline de production

## Commandes
| Commande | Rôle | Durée (cloud) |
|---|---|---|
| `npm ci` | installe three et esbuild | ~5 s |
| `npm run build` | empaquette `dist/` | ~1 s |
| `npm run check` | syntaxe et imports, secrets, licences d'assets, narration | ~3 s |
| `npm run smoke` | navigateur : chargement, erreurs JS et shader, budgets, captures | ~20 s |
| `npm test` | `check`, puis `build`, puis `smoke` | ~25 s |
| `npm run model -- <modele.js> --out=<dir>` | modèle procédural vers `.glb` et planche 4 vues | ~10 s |
| `node tools/shoot.cjs story <dir>` | partie complète automatisée (actes I à VI) | 10 à 25 min |
| `node tools/touch.cjs`, `node tools/continue.cjs` | tactile, sauvegarde et reprise | ~2 min |
| `npm run test:unit` | tests unitaires des départements (`tests/unit/*.test.mjs`, 33 tests ; inclus dans `check`) | ~1 s |
| `npm run check:production` | valide carte, dialogues (canon), progression, énigmes de `src/production/content` (inclus dans `check`) | <1 s |
| `npm run test:studio` | suites navigateur sur `dist/studio.html` : studio (21), audio (9), export (5), régression visuelle (5), quartier (14), laboratoire (12) ; rapport `studio-out/SUMMARY.md` | ~30 s |
| `npm run test:lab` | laboratoire visuel (12 contrôles : chargement, déterminisme par empreinte, contenu des zones, promenade complète à pied, collisions sous 8 angles, chevauchements, intérieur, réactions de la zone D et 8 expressions de Kai, luminance des 4 préréglages, budgets par vue, mémoire) ; `--q=medium`, `--shots` ; aussi lancé par `run-all` | ~20 s |
| `npm run test:district` | quartier de la Veille (14 contrôles : plan, chevauchements, parcours complet à pied, collisions, canal, pont, habitants, contemplation, budgets par vue, mémoire) ; `--q=medium` pour l'autre profil ; aussi lancé par `test:studio` | ~20 s |
| `npm run studio` | idem, avec les captures de documentation | ~45 s |
| `node tests/browser/visual.test.cjs --update` | régénère `tests/baselines/*.png` (vérifie d'abord que deux rendus sont identiques) | ~15 s |

Depuis la phase 05, le job `smoke` de la CI lance aussi `tests/browser/run-all.cjs` (studio, audio, export, visuel, quartier, puis laboratoire depuis la phase 06 : 66 contrôles). Les rapports sont dans l'artefact `smoke-<sha>`, sous `studio/`.

`python3 tools/report-pdf.py <rapport.md> <sortie.pdf>` produit un PDF autonome (images intégrées) à partir d'un rapport Markdown de `docs/` ; il demande `pip install markdown pillow`.

`smoke` et `shoot` exigent Playwright : il est préinstallé dans le cloud et installé à la volée en CI.

## Branches
- `main` doit être **protégée** : pas de push direct ni de push forcé, pas de suppression ; fusion par pull request seulement, avec `checks` et `smoke` verts. La configuration attendue est dans `tools/studio/main-protection.json`.
  - **L'activation se fait par l'auteur.** Le proxy GitHub des sessions cloud refuse les écritures de paramètres de dépôt, avec ou sans validation.
  - Depuis le téléphone (github.com dans le navigateur, en mode « site pour ordinateur ») : dépôt, puis **Settings**, **Branches**, **Add branch protection rule** (ou **Add classic branch protection rule**). Remplir :
    - Branch name pattern : `main` ;
    - cocher **Require a pull request before merging**, avec « Required approvals » à 0 ;
    - cocher **Require status checks to pass before merging**, puis chercher et ajouter `checks` et `smoke` ;
    - cocher **Do not allow bypassing the above settings** ;
    - laisser décochés « Allow force pushes » et « Allow deletions » ;
    - **Create**.
  - Vérifier : `gh api repos/lypix66/the-absence-of-everything-/branches/main/protection`. Lecture autorisée ; une erreur 404 signifie que la protection n'est pas active.
  - En attendant, et en plus de cette protection, le hook `guard.mjs` et les permissions de `.claude/settings.json` empêchent Claude de committer ou de pousser sur `main`.
- **Une branche par chantier** : `studio/<phase-ou-chantier>` (ex. `studio/phase-02-ville`), ou `claude/<sujet>` pour les sessions ponctuelles.
- **Commits réguliers.** Un commit par étape qui compile et passe `npm run check`. Messages à l'impératif, en anglais ou en français, cohérents dans un même chantier.
- **Fusion = publication.** Chaque push sur `main` publie un APK sur la release `latest`, donc **une fusion exige la validation explicite de l'auteur.**

## Points de restauration
- À chaque arrivée sur `main`, le workflow `restore-point.yml` crée un tag `restore/<date>-<sha>`.
- Avant une opération risquée sur une branche : `git tag restore/wip-<sujet>-<date>` en local, ou un commit WIP poussé sur la branche de chantier.
- Revenir à un état : `git switch -c rescue/<x> restore/<tag>`. On ne réécrit jamais l'historique de `main`.

## CI (`.github/workflows/`)
| Workflow | Déclencheur | Rôle |
|---|---|---|
| `ci.yml` | push sur toute branche sauf main, PR vers main | `checks` (npm ci, check, build), puis `smoke` (Playwright, budgets low et medium, captures en artefact) |
| `android.yml` | push sur main, manuel | `check`, build, APK Gradle, release `latest` |
| `restore-point.yml` | push sur main | tag de restauration |

## Garde-fous locaux (Claude Code)
- `.claude/settings.json` : liste de permissions (développement et tests sans confirmation ; publication et destruction sur demande ; secrets refusés).
- `.claude/hooks/guard.mjs` : hook `PreToolUse` qui refuse un commit ou un push sur main, un push forcé, `--no-verify`, l'écriture de secrets, un commit contenant un secret, et qui fait demander validation pour une fusion, une release, `reset --hard`, `rm -rf` hors des dossiers de build et les appels API GitHub en écriture.

## Secrets
- Jamais dans le dépôt. Les clés vont dans les **secrets GitHub** (Settings, Secrets and variables, Actions) ou dans les secrets réseau de l'environnement cloud.
- `npm run check:secrets` analyse tout le dépôt, en local comme en CI.
