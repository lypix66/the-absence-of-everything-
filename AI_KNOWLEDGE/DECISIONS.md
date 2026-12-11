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

## 2026-12-10 — Production 3D procédurale dans `src/procgen/`, hors du jeu
- **Contexte.** Phase 02 : un système de génération réutilisable, sans Blender, compatible three r170 et mobile.
- **Décision.**
  - Une bibliothèque indépendante (`WorldBuilder` + 8 générateurs), validée par une démo hors APK (`dist/procgen.html`).
  - **Aucune intégration au jeu** sans validation de l'auteur.
  - Lots fusionnés par matériau, plus des instances pour tout élément répété.
  - Règles artistiques explicites dans chaque générateur.
- **Conséquences.** Le jeu est inchangé : APK et `smoke` identiques. L'intégration d'un générateur dans une scène sera un chantier à part, sur sa propre branche.

## 2026-12-10 — Pipeline d'assets avec catalogue et empreintes
- **Décision.**
  - Tout asset externe passe par `tools/studio/assets/import-asset.mjs` : licence lue à la source, optimisation meshopt, validation, entrée `src/assets/catalog.json` avec sha256.
  - Licences acceptées : CC0, CC-BY 4.0 (avec attribution), `original`. Licences refusées : SA, NC, ND, commerciales, inconnues.
  - Pas de Draco ni de KTX2, car leurs décodeurs ne sont pas embarqués.
  - Au runtime, `AssetLibrary` refuse un id hors catalogue.
- **Conséquences.** `check:assets` (CI) bloque :
  - un asset non catalogué ;
  - une licence refusée ;
  - un fichier modifié hors pipeline.

## 2026-12-10 — Profil d'asset `procgen` et budgets de la démo
- **Décision.**
  - Profil `procgen` : 40 000 triangles, 10 matériaux, textures de 512 px au plus, 3 Mo. Un bâtiment complet utilise un matériau par type de surface.
  - Budgets d'une vue de la démo (`demo-shots.cjs`) : 300 appels, 900 000 triangles, 60 programmes, soit l'ordre de grandeur des budgets *medium* du jeu (programmes : ~12 passes de post-traitement incluses).
- **Conséquences.** Les exports procéduraux pèsent surtout par leurs textures (~40 Ko par carte). Pour l'APK, préférer les générateurs au runtime aux `.glb` exportés.

## 2026-12-10 — Environnement cloud dédié
- **Décision.**
  - Environnement personnel « the-absence-of-everything », approuvé par l'auteur : hôtes Poly Haven, ambientCG (+ CDN), Sketchfab (API), Quaternius, `dl.google.com`.
  - Script d'installation : `npm ci`.
  - Aucun secret dans l'environnement : le jeton Sketchfab reste à fournir par l'auteur, via le formulaire de secrets.
- **Conséquences.**
  - Les fichiers Quaternius (itch.io) restent à importer manuellement (`manual`).
  - Téléchargements Sketchfab impossibles sans jeton.

## 2026-12-11 — Couche de production par départements, reliés par un bus d'événements
- **Décision.**
  - Nouveau code dans `src/production/`, un dossier par département. Pas d'appel direct entre départements : événements nommés `<département>.<fait>` sur un `EventBus`.
  - Les systèmes du jeu (`Player`, `DialogueSystem`, `GazeSystem`, `BlinkSystem`, `SaveSystem`, `AudioEngine`, `Engine`) **ne sont pas remplacés**. Des adaptateurs produisent leurs formats : `toSteps()`, `toGazeTarget()`, `toBlinkShift()`, interface acteur de `Character`, `CollisionWorld` au format `world` du joueur, `PerceptionPass.install(engine)`.
  - Sauvegarde v3 sous une autre clé ; l'ancienne sauvegarde est importée en lecture seule.
  - Squelette aux noms Mixamo, plus une table VRM, pour accepter des animations externes par reciblage.
- **Conséquences.** Le jeu et l'APK sont inchangés. L'intégration au Chapitre I sera un chantier séparé, validé par l'auteur.

## 2026-12-11 — Tests qui mesurent
- **Décision.** Chaque fonctionnalité est testée par une mesure, et non par l'absence d'erreur :
  - positions et distances (collisions, marche) ;
  - compteurs d'événements (énigmes, dialogues, transitions) ;
  - pixels (dissolution, régression visuelle) ;
  - RMS du son rendu hors ligne (audio).

  Les rendus et le son de test sont déterministes (graines fixées, `Math.random` remplacé pendant le rendu audio).
- **Conséquences.**
  - Les références visuelles (`tests/baselines/`, 4,2 Mo) se régénèrent seulement par `--update`, après une revue de l'Art Director.
  - La tolérance est stricte par vue : un changement d'expression faciale suffit à faire échouer le portrait.

## 2026-12-11 — Quartier de la Veille (phase 04)
- **Décision.** Le quartier est un monde séparé (`?world=quartier`). Il n'est pas inséré dans le Chapitre I, conformément à la règle de la phase 02 : aucun générateur n'entre dans la scène principale avant validation.
- **Décision.** Le plan est fait de données pures (`plan.js`) ; la construction (`build.js`) en est séparée. Les maisons sont placées automatiquement : chacune glisse le long de sa rue jusqu'à ne chevaucher ni voisin ni chaussée. Un test le vérifie deux à deux.
- **Décision.** Un quartier n'est « terminé » que si le test le parcourt à pied avec le vrai contrôleur du joueur, toutes zones atteintes, sans chute, dans les budgets de rendu de chaque vue, sans fuite mémoire.
- **Décision.** `GeometryBatch.build(..., { bake })` fusionne les petits groupes d'instances (appels : 245 → 128). L'option est désactivée par défaut.
- **Décision.** Ajout d'un style de bâtiment `rotunda`, hors tirage automatique (`ALL_STYLES`), et de l'option `sides` (fenêtres sur tous les murs).
- **Décision (moteur).** Les lumières du réservoir restent toujours visibles, à intensité 0 quand elles ne servent pas. `Engine.compile()` précompile les shaders pour le tampon du post-traitement.
  - **Pourquoi.** Deux shaders se compilaient en cours de partie (à-coup).
  - **Effet.** Programmes : 61 → 34. Rendu identique (Δ 0,000).
- **Conséquences.**
  - L'APK ne change qu'à la fusion. La seule différence visible est alors une précompilation plus juste ; le quartier lui-même n'est accessible que par l'URL.
  - Les suites navigateur (dont `district`) sont ajoutées à la CI en phase 05.

## 2026-12-11 — Suites navigateur en CI (phase 05)
- **Décision.** Le job `smoke` lance `tests/browser/run-all.cjs`.
  - Validation : l'auteur a demandé de « faire les modifications nécessaires », en réponse à la question posée sur ce point.
  - La modification est faite sur une branche de chantier ; elle n'entre dans `main` qu'à la fusion validée.
- **Conséquences.**
  - Une régression de gameplay, de son, de rendu ou de performance du quartier bloque la CI.
  - Les références visuelles sont déterministes d'une machine à l'autre (vérifié : CI verte avec les références générées dans le cloud).

## 2026-12-11 — Évolution visuelle dans un laboratoire séparé (phase 06)
- **Décision.** Les nouveaux générateurs vivent dans `src/procgen/evolution/` et ne servent qu'au monde `?world=lab`. Le Chapitre I, le quartier, `Kai.js` et `Inhabitant.js` ne sont pas modifiés.
  - **Pourquoi.** Le prompt 06 demande de valider le laboratoire avant toute intégration.
- **Décision.** Les bâtiments existants n'utilisent le toit détaillé que si l'option `roofDetail: true` est passée. Sinon, le rendu du quartier est identique.
- **Décision.** `ARM_DOWN` passe de 1,22 à 1,4 rad : les bras restent plus près du corps.
  - **Effet.** La référence visuelle `portrait-gardienne` est régénérée (écart d'avant : Δ 0,58, 0,65 % de pixels). Les 4 autres références sont inchangées.
- **Décision.** `Character.dispose()` libère le squelette.
  - **Pourquoi.** Fuite d'une texture d'os par personnage, mesurée par la suite `lab` ; elle existait depuis la phase 03.
- **Décision.** Normale extérieure des falaises fermées : `side = signedArea > 0 ? 1 : -1`.
  - **Pourquoi.** L'ancien signe montrait l'intérieur de la falaise, et faisait un trou au bord du monde.
- **Budgets de la suite `lab`** : 260 / 300 / 320 appels et 620 k / 820 k / 950 k triangles (basse / moyenne / haute), 56 programmes, 72 textures.
  - **Justification.** Mesure du 11 décembre : 79 / 82 / 86 appels, 451 k / 605 k / 662 k triangles, 48 programmes.
  - Le labo réunit volontairement toutes les zones sur un seul plateau. Ces budgets restent sous ceux du Chapitre I en triangles.
- **Le budget d'export `procgen` (40 000 triangles) est conservé.** Le temple a été allégé à 32 346.
