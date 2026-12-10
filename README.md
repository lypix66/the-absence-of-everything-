# THE ABSENCE OF EVERYTHING

*Et si la réponse était simplement : rien ?*

Jeu 3D contemplatif à la première personne sur la mort et le néant. Six mondes prévus ;
cette version contient le **Chapitre I — Le Seuil** (environ 25 minutes, jouable du début à la fin) :
la Ville du Seuil, Kai, ses habitants, le regard, les yeux fermés, six actes et deux fins, puis l'ouverture
vers le Monde II (La Création). L'ancien prototype du Monde I (L'Éveil) reste accessible avec `?world=awakening`.

## Jouer

```bash
npm install
node tools/build.mjs        # → dist/index.html + dist/game.js
npx http-server dist        # ou n'importe quel serveur statique
```

Casque recommandé. Durée : environ 25 minutes. La progression est sauvegardée à chaque acte (« Continuer » sur l'écran titre).

| Action | Commande |
|---|---|
| Marcher | ZQSD / WASD / flèches (Maj : courir) |
| Regarder | souris |
| Parler / toucher | E, Entrée ou clic gauche (quand l'invite apparaît) |
| Regarder longuement | garder le point sur un élément : l'anneau se remplit |
| Fermer les yeux | maintenir F, Espace ou clic droit |
| Choisir une réponse | 1–4, flèches, molette |
| Ne rien dire | attendre |
| Pause | Échap ou P |

Paramètres d'URL : `?q=low|medium|high` (qualité), `?debug=skipintro`, `?cp=city|temple|mirror|conversation|choice` (aller à un acte), `?world=awakening` (ancien prototype).

## Tests

```bash
npm test                                          # contrôles + build + smoke (obligatoire avant tout push)
DEBUG=autostart,fast node tools/shoot.cjs story   # partie complète du Chapitre I (6 actes)
node tools/shoot.cjs city      # visite photographique de la ville (+ PERF=1)
node tools/shoot.cjs flow      # ancien parcours du Monde I (?world=awakening)
node tools/shoot.cjs final     # transition et Monde II
node tools/shoot.cjs audio     # niveaux sonores
node tools/shoot.cjs perf      # coût de rendu
```
Variables : `Q` (qualité), `W`/`H` (résolution).

## ABSOLUTE STUDIO AI (production assistée par IA)

Le dépôt est organisé pour être développé par Claude Code, y compris depuis un téléphone, dans le cloud :
- [CLAUDE.md](CLAUDE.md) — règles du studio et orchestration (agent principal)
- [AI_KNOWLEDGE/](AI_KNOWLEDGE/README.md) — mémoire du projet (architecture, moteur, art, canon, audio, performance, pipeline)
- `.claude/agents/` — 9 spécialistes ; `.claude/skills/` — 11 compétences
- `.claude/settings.json` + `.claude/hooks/guard.mjs` — autonomie pour le développement, garde-fous pour la publication et les secrets
- CI : `ci.yml` (contrôles + smoke sur chaque branche et PR), `android.yml` (APK sur `main`), `restore-point.yml` (tags de restauration)
- `main` est réservée aux pull requests testées et validées. La protection GitHub s'active une fois dans les paramètres : voir `AI_KNOWLEDGE/PIPELINE.md`.

## Documentation

- [docs/references/](docs/references/) — **planches de concept de référence** et leur analyse
- [docs/01-AUDIT.md](docs/01-AUDIT.md) — état initial, choix du moteur, limites
- [docs/02-DIRECTION-ARTISTIQUE.md](docs/02-DIRECTION-ARTISTIQUE.md) — bible visuelle des six mondes
- [docs/03-GAME-DESIGN.md](docs/03-GAME-DESIGN.md) — mécaniques, déroulé, écriture
- [docs/04-TECHNIQUE.md](docs/04-TECHNIQUE.md) — architecture, rendu, tests, bugs corrigés
- [docs/05-AUDIT-RECONSTRUCTION.md](docs/05-AUDIT-RECONSTRUCTION.md) — audit du prompt 02 et plan de reconstruction
- [docs/06-CHAPITRE-1-LE-SEUIL.md](docs/06-CHAPITRE-1-LE-SEUIL.md) — le chapitre : actes, regard, yeux fermés, Kai, habitants, systèmes
- [docs/07-RAPPORT-FINAL.md](docs/07-RAPPORT-FINAL.md) — rapport de reconstruction (fait, partiel, bugs, performances)

Géométrie, shaders et musique sont procéduraux. Seules exceptions : 7 jeux de textures PBR CC0 (Poly Haven),
listés dans `src/assets/textures/LICENSES.md`. Dépendance : Three.js (MIT).

## Android (APK)

Le dossier `android/` emballe le jeu dans une application plein écran (WebView, paysage).
Sur téléphone, les commandes deviennent tactiles : pouce gauche pour marcher, glisser à droite
pour regarder, bouton « Fermer les yeux » à maintenir, bouton d'interaction qui s'allume près
d'une cible, ❚❚ pour la pause (ou le bouton retour).

```bash
node tools/build.mjs
cd android && ./gradlew assembleRelease   # → app/build/outputs/apk/release/app-release.apk
```

Chaque push sur `main` déclenche `.github/workflows/android.yml`, qui construit l'APK et le
publie dans la release **latest** du dépôt GitHub.
Test des commandes tactiles en émulation : `node tools/touch.cjs`.
