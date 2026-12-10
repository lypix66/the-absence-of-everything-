# Journal des décisions

Format : `## AAAA-MM-JJ — titre`, puis Contexte, Décision, Conséquences. On ajoute en bas, on ne réécrit pas.

## 2026-12-09 — Rester sur Three.js r170, moteur maison
- **Contexte.** Le jeu est en Three.js et doit tourner dans une WebView Android, sans installation locale.
- **Décision.** Pas de changement de moteur. Three.js 0.170.0, esbuild, APK WebView.
- **Conséquences.** Tout le pipeline est en JS et tourne dans le cloud et en CI. Un moteur natif (Godot, Unity) est exclu tant que l'auteur n'a pas de PC régulier.

## 2026-12-09 — Bloom double filtre et mer radiale
- **Contexte.** Des carrés et des traînées apparaissaient en tournant la caméra.
- **Décision.** Remplacer UnrealBloom par un bloom Kawase anti-scintillement. Remplacer le quad de mer par un maillage radial qui suit la caméra.
- **Conséquences.** L'artefact a disparu (captures avant et après dans `docs/captures/`).

## 2026-12-10 — Géométrie et audio procéduraux par défaut
- **Contexte.** L'APK pèse 1,37 Mo, et le réseau cloud ne donne accès qu'à Poly Haven et ambientCG.
- **Décision.** Le procédural d'abord ; les imports seulement en CC0 ou CC-BY, contrôlés par `check-assets`.
- **Conséquences.** Le style reste cohérent et sans risque juridique. Les modèles organiques complexes sont plus coûteux à produire.

## 2026-12-10 — ABSOLUTE STUDIO AI, phase 01
- **Contexte.** L'auteur veut un studio d'agents autonome, utilisable depuis un téléphone.
- **Décision.**
  - CLAUDE.md, 9 agents et 11 skills dans le dépôt.
  - Garde-fou `PreToolUse` et permissions.
  - CI `checks` et `smoke` obligatoire.
  - `main` protégée, fusion seulement par PR validée. Activation dans GitHub par l'auteur : le proxy cloud refuse l'écriture de paramètres (vérifié le 10 décembre 2026, HTTP 403).
  - Tags de restauration.
- **Conséquences.** Plus de commit direct sur main. Chaque chantier se fait sur sa branche avec une PR. L'APK n'est publié qu'après la validation de l'auteur.

## 2026-12-10 — Budgets de rendu dans la CI
- **Décision.** `tools/studio/budgets.json` : environ 15 % de marge au-dessus des mesures du 10 décembre 2026, en low et medium.
- **Conséquences.** Une régression d'appels de rendu fait échouer la PR. Augmenter un budget demande une entrée ici.
