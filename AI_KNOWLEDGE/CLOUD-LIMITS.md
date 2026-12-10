# Limites de l'environnement cloud (vérifiées le 10 décembre 2026)

| Élément | État | Conséquence |
|---|---|---|
| Node 22, npm | disponibles | build et outils |
| Python 3.13 | disponible | scripts d'assets |
| Chromium et Playwright 1.63 | préinstallés (`require('playwright')`) | tests navigateur. **Ne jamais lancer `playwright install` dans le cloud.** |
| GPU | **absent** : rendu logiciel SwiftShader, 1 à 2 images/s | les images par seconde réelles ne se mesurent pas ; on mesure des coûts déterministes et on teste sur le téléphone |
| Audio | contexte Web Audio sans haut-parleur | on mesure des niveaux (RMS), on n'écoute pas |
| Blender | **non installé** | modélisation par `tools/studio/model-lab.cjs` (Three.js vers `.glb`) |
| Android SDK, Gradle | **absents** | l'APK se construit seulement en CI GitHub Actions |
| Réseau | limité : registres de paquets, Poly Haven, ambientCG, `dl.google.com`, GitHub via proxy | autres sources d'assets indisponibles sans modifier l'environnement (validation de l'auteur) |
| `gh` (GitHub CLI) | disponible, API REST ; GraphQL indisponible | utiliser `gh api repos/...` (REST) |
| Paramètres du dépôt GitHub (protection de branche, secrets, règles) | **écriture refusée par le proxy** (HTTP 403) | l'auteur les modifie dans GitHub ; Claude peut seulement les lire et les vérifier |
| Commandes `/plugin` | **indisponibles** dans le cloud | les plugins (ex. `game-pipeline`) ne s'installent pas ; leur rôle est couvert par `.claude/agents` et `.claude/skills` du dépôt |
| Disque | quota par session | supprimer `smoke-out/`, `model-out/` et les captures temporaires après usage |
| Conteneur | éphémère | **tout ce qui compte est commité et poussé**, sinon c'est perdu à la fin de la session |

## Travailler depuis le Samsung S24
- Lancer une session Claude Code (application Claude ou claude.ai/code) sur ce dépôt. CLAUDE.md, les agents et les skills se chargent seuls.
- Suivre la CI et télécharger les captures : application GitHub, onglet Actions, puis le run, puis Artifacts.
- Valider une fusion : application GitHub, pull request, bouton Merge (seulement quand `checks` et `smoke` sont verts).
- Tester : télécharger l'APK depuis la release `latest` et l'installer.
