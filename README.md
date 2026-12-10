# THE ABSENCE OF EVERYTHING

*Et si la réponse était simplement : rien ?*

Jeu 3D contemplatif à la première personne sur la mort et le néant. Six mondes prévus ;
cette version contient la **tranche verticale** : le Monde I (L'Éveil) complet, et le prologue du Monde II (La Création).

## Jouer

```bash
npm install
node tools/build.mjs        # → dist/index.html + dist/game.js
npx http-server dist        # ou n'importe quel serveur statique
```

Casque recommandé. Durée : environ 20 minutes.

| Action | Commande |
|---|---|
| Marcher | ZQSD / WASD / flèches (Maj : courir) |
| Regarder | souris |
| Toucher / parler | E, Entrée ou clic gauche |
| Fermer les yeux | maintenir F, Espace ou clic droit |
| Choisir une réponse | 1–4, flèches, molette |
| Ne rien dire | attendre |
| Pause | Échap ou P |

Paramètres d'URL : `?q=low|medium|high` (qualité), `?debug=skipintro`.

## Tests

```bash
node tools/shoot.cjs flow      # parcours complet du Monde I
node tools/shoot.cjs final     # transition et Monde II
node tools/shoot.cjs audio     # niveaux sonores
node tools/shoot.cjs perf      # coût de rendu
```
Variables : `Q` (qualité), `W`/`H` (résolution).

## Documentation

- [docs/references/](docs/references/) — **planches de concept de référence** et leur analyse
- [docs/01-AUDIT.md](docs/01-AUDIT.md) — état initial, choix du moteur, limites
- [docs/02-DIRECTION-ARTISTIQUE.md](docs/02-DIRECTION-ARTISTIQUE.md) — bible visuelle des six mondes
- [docs/03-GAME-DESIGN.md](docs/03-GAME-DESIGN.md) — mécaniques, déroulé, écriture
- [docs/04-TECHNIQUE.md](docs/04-TECHNIQUE.md) — architecture, rendu, tests, bugs corrigés

Tout est procédural (géométrie, shaders, musique) : aucun asset externe, aucune question de licence.
Dépendance : Three.js (MIT).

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
