# Audit — ABSOLUTE STUDIO AI, phase 01 (10 décembre 2026)

Audit fait en lisant le dépôt et en lançant les outils, sur `main` au commit `57eb6a0`. Aucune scène jouable n'a été modifiée.

## Moteur et version
- **Three.js 0.170.0 (r170)**, vérifié dans `node_modules/three/package.json`. `package.json` demande `^0.170.0`. **Ce n'est pas r128.**
- Aucun moteur tiers (ni Unity, ni Godot, ni Babylon) : moteur maison sur Three.js (`src/render/Engine.js`).
- Rendu WebGL2, post-traitement `EffectComposer` en HDR, bloom à double filtre maison (`src/render/Bloom.js`), god rays et passe finale (`src/render/passes.js`).

## Langages
- JavaScript ES modules (ES2020) pour tout le jeu : environ 7 800 lignes dans `src/`.
- GLSL dans des chaînes JS (shaders patchés, voir ENGINE.md).
- HTML/CSS : `src/index.html` contient toute l'interface.
- Java/Gradle : coque Android (`android/`).
- Python 3 : `tools/fetch_textures.py`.
- Node (CJS/ESM) : outils de test (`tools/`).

## Architecture (résumé, détail dans ARCHITECTURE.md)
- `src/main.js` : jeu, boucle, menus, réglages, paramètres d'URL.
- `src/core/` : entrées, joueur, bruit, temps de jeu.
- `src/render/` : moteur de rendu.
- `src/systems/` : dialogue, regard, yeux fermés, sauvegarde.
- `src/actors/` : Kai, habitants.
- `src/worlds/` : `threshold` (Chapitre I, la Cité du Seuil), `creation` (Monde II), `awakening` (ancien Monde I, conservé et accessible par `?world=awakening`).
- `src/audio/AudioEngine.js` : audio 100 % procédural en Web Audio, sans aucun fichier son.

## Dépendances
| Paquet | Version | Rôle |
|---|---|---|
| `three` | 0.170.0 | moteur 3D |
| `esbuild` | 0.24.0 | empaquetage |

Outils externes utilisés, mais pas déclarés comme dépendances du projet :
- **Playwright 1.63.0** (préinstallé dans le conteneur cloud ; installé à la volée en CI) ;
- **Node 22** ;
- **JDK 17 et Gradle** (en CI seulement, pour l'APK).

## Pipeline de compilation
1. `node tools/build.mjs` : esbuild empaquette `src/main.js` en `dist/game.js` (IIFE minifiée, textures `.jpg` incluses en dataURL) et copie `src/index.html`.
2. Gradle (`android/app/build.gradle`) copie `dist/index.html` et `dist/game.js` dans les assets d'une WebView Android. Paramètres : minSdk 26, targetSdk 34, release signée avec la **clé debug**.
3. GitHub Actions (`.github/workflows/android.yml`) : à chaque push sur `main`, construit l'APK et le publie sur la release `latest`. Le dernier run est un succès ; APK de 1,37 Mo.

## Assets
- 21 textures CC0 de Poly Haven (7 matériaux × diffuse/normale/ARM, 512 px, 1,2 Mo) dans `src/assets/textures/`, avec `LICENSES.md`.
- Aucun modèle 3D importé : toute la géométrie est procédurale. Aucun fichier audio.
- `docs/references/` : 5 planches de concept fournies par l'auteur, qui servent de référence et ne sont pas embarquées dans le jeu.

## Tests existants
Il n'y avait aucun `npm test` : le script renvoyait une erreur. Les tests étaient des scripts Playwright à lancer à la main.

| Script | Ce qu'il teste |
|---|---|
| `tools/shoot.cjs <scénario>` | scénarios `story`, `city`, `cityaudio`, `perf`, etc. |
| `tools/touch.cjs` | commandes tactiles |
| `tools/continue.cjs` | sauvegarde et reprise |
| `tools/portraits.cjs` | gros plans de Kai et de l'Archiviste |

Tous passaient lors de la reconstruction du Chapitre I (voir `docs/07-RAPPORT-FINAL.md`).

## Workflows GitHub Actions (avant la phase 01)
- Un seul workflow : `android.yml`, déclenché par un push sur `main` ou à la main.
- Aucun contrôle qualité avant le build.
- `main` n'était pas protégée ; les commits arrivaient directement dessus.

## Compatibilité mobile
- Cible : Android (Samsung S24 de l'auteur) via APK WebView ; le jeu tourne aussi dans un navigateur mobile.
- Commandes tactiles :
  - stick virtuel ;
  - glisser pour regarder ;
  - bouton yeux fermés ;
  - bouton d'action contextuel ;
  - choix de dialogue au toucher.

  Validées par `tools/touch.cjs`.
- Qualité par défaut **Basse** sur écran tactile, et descente de qualité automatique si une image dépasse 1/26 s (`Engine.js`).
- La fluidité réelle n'a **jamais été mesurée sur un appareil physique** : le rendu cloud est logiciel (SwiftShader).

## Risques relevés
1. **APK signé avec la clé debug.** Suffisant pour l'installation manuelle, insuffisant pour le Play Store (il faudra une clé dans les secrets GitHub, jamais dans le dépôt).
2. **`main` sans protection**, et chaque push publie l'APK. En phase 01 : garde-fou local, CI obligatoire et procédure d'activation (PIPELINE.md). L'activation sur GitHub revient à l'auteur, car le proxy refuse l'écriture des paramètres.
3. **Pas de mesure de fluidité sur appareil réel.**
4. **`tools/shoot.cjs` écrit par défaut dans un chemin propre à une session cloud.** Il faut passer un dossier de sortie en argument.
