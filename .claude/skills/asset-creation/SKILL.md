---
name: asset-creation
description: Trouver, vérifier la licence, télécharger, optimiser et intégrer un asset externe (texture, HDRI, modèle glb, son) dans THE ABSENCE OF EVERYTHING, ou en produire un en procédural. À utiliser dès qu'un fichier binaire doit entrer dans src/assets.
---

# Création et import d'assets

## Quand l'utiliser
Tout ajout de fichier dans `src/assets/` : textures, modèles, sons, HDRI. Ou pour décider entre produire en procédural et importer.

## Prérequis à lire
`AI_KNOWLEDGE/ASSETS.md` (licences acceptées et refusées, sources, budgets), `CLOUD-LIMITS.md` (hôtes accessibles).

## Arbre de décision
1. Le code peut-il le faire à qualité égale ? Formes, motifs, ciels, sons synthétiques : **oui**, donc procédural (skills `procedural-modeling`, `shaders`, `audio`).
2. Sinon (textures photographiques de matière) : Poly Haven ou ambientCG en **CC0**. Ces deux sources sont accessibles depuis le cloud.
3. Autre source : licence CC0 ou CC-BY 4.0 vérifiée **sur la page de l'asset**. L'hôte n'est pas autorisé dans le cloud tant que l'auteur ne l'a pas validé.

## Procédure (texture Poly Haven)
1. Choisir l'identifiant sur polyhaven.com (catégorie, rendu dans la palette).
2. `python3 tools/fetch_textures.py` : télécharge en 1K diffuse, normale GL et ARM, puis réduit à 512 px. Ajouter l'identifiant dans la liste du script.
   - Il faut un User-Agent navigateur : Poly Haven refuse celui de urllib (erreur 403). Le script passe par `curl -A`.
3. Compléter `src/assets/textures/LICENSES.md` : fichier ou famille `nom_*`, lien, auteur, licence.
4. `npm run check:assets` doit passer.
5. Déclarer le matériau dans `materials.js` (`cityMaterials`) avec son `UV_SCALE`.
6. `npm run smoke` : taille du bundle et budgets.

## Procédure (modèle .glb tiers, si un hôte est autorisé)
1. Licence vérifiée, URL et auteur notés.
2. Téléchargement dans un dossier temporaire neuf (`mktemp -d`). Ne rien exécuter depuis l'archive.
3. Moins de 5 000 triangles pour un accessoire. Sinon, simplifier par code (voir `references/glb-pipeline.md`).
4. Placer dans `src/assets/models/`, avec un `LICENSES.md` dans ce dossier.
5. Ajouter le loader `.glb` à `tools/build.mjs` (`loader: { '.glb': 'dataurl' }` ou `'binary'`). C'est un changement d'infrastructure, à faire valider.

## Interdits
Contenu extrait d'un jeu existant, licence inconnue, NC, ND ou SA, fichier plus lourd que 1 Mo sans justification.

## Validation
- [ ] `npm run check:assets` OK.
- [ ] `LICENSES.md` complet (source, auteur, licence, lien).
- [ ] Impact mesuré : taille de `dist/game.js` avant et après (`ls -l dist/game.js`), `npm run smoke`.

## Références
- `references/sources.md` : sources, licences et accessibilité.
- `references/glb-pipeline.md` : charger, inspecter et alléger un `.glb` avec Three.js, sans Blender.

## Import et catalogue (phase 02)
Tout asset externe passe par `npm run asset:import -- <polyhaven|ambientcg|sketchfab|quaternius|manual> <id>` (contrôle de licence, optimisation meshopt, validation, entrée au catalogue avec sha256). Jamais de copie manuelle dans `src/assets/`. Détails : `AI_KNOWLEDGE/ASSETS.md`. Au runtime, charger par `AssetLibrary` (refuse les id hors catalogue).
