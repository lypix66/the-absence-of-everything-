# Limites de l'environnement cloud (vérifiées le 10 décembre 2026)

| Élément | État | Conséquence |
|---|---|---|
| Node 22, npm | disponibles | build et outils |
| Python 3.13 | disponible | scripts d'assets |
| Chromium et Playwright 1.63 | préinstallés (`require('playwright')`) | tests navigateur. **Ne jamais lancer `playwright install` dans le cloud.** |
| GPU | **absent** : rendu logiciel SwiftShader, 1 à 2 images/s | les images par seconde réelles ne se mesurent pas ; on mesure des coûts déterministes et on teste sur le téléphone |
| Audio | contexte Web Audio sans haut-parleur | on mesure des niveaux (RMS), on n'écoute pas |
| Blender | **non installé** (et non nécessaire) | modélisation par `tools/studio/model-lab.cjs` et export des générateurs par `tools/studio/procgen-export.mjs` (Three.js vers `.glb`) |
| Android SDK, Gradle | **absents** | l'APK se construit seulement en CI GitHub Actions |
| Réseau | environnement **« the-absence-of-everything »** (personnel, créé en phase 02 avec l'accord de l'auteur) : registres de paquets, GitHub via proxy, `dl.google.com`, `api.polyhaven.com`, `dl.polyhaven.org`, `ambientcg.com`, `acg-download.struffelproductions.com`, `api.sketchfab.com`, `quaternius.com` | itch.io (fichiers Quaternius) non autorisé ; téléchargements Sketchfab : jeton à fournir par l'auteur (secret de l'environnement, jamais dans le dépôt) |
| Script d'installation de l'environnement | `npm ci` dans le dépôt au démarrage d'une session neuve | pas encore éprouvé sur une session neuve |
| gltf-transform 4.5, meshoptimizer 1.3 | installés en devDependencies (`npm ci`) | optimisation, compression et validation des `.glb` dans le cloud |
| `gh` (GitHub CLI) | disponible, API REST ; GraphQL indisponible | utiliser `gh api repos/...` (REST) |
| Paramètres du dépôt GitHub (protection de branche, secrets, règles) | **écriture refusée par le proxy** (HTTP 403) | l'auteur les modifie dans GitHub ; Claude peut seulement les lire et les vérifier |
| Commandes `/plugin` | **indisponibles** dans le cloud | les plugins (ex. `game-pipeline`) ne s'installent pas ; leur rôle est couvert par `.claude/agents` et `.claude/skills` du dépôt |
| Disque | quota par session | supprimer `smoke-out/`, `model-out/`, `demo-out/` et les captures temporaires après usage |
| Conteneur | éphémère | **tout ce qui compte est commité et poussé**, sinon c'est perdu à la fin de la session |

## Travailler depuis le Samsung S24
- Lancer une session Claude Code (application Claude ou claude.ai/code) sur ce dépôt. CLAUDE.md, les agents et les skills se chargent seuls.
- Suivre la CI et télécharger les captures : application GitHub, onglet Actions, puis le run, puis Artifacts.
- Valider une fusion : application GitHub, pull request, bouton Merge (seulement quand `checks` et `smoke` sont verts).
- Tester : télécharger l'APK depuis la release `latest` et l'installer.
