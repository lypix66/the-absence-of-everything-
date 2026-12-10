---
name: procedural-modeling
description: Modéliser en code un objet 3D (accessoire, sculpture, architecture, créature, forme de personnage) avec Three.js r170, le prévisualiser en planche 4 vues et l'exporter en .glb, entièrement dans le cloud, sans Blender. À utiliser pour toute nouvelle forme 3D.
---

# Modélisation procédurale (sans Blender)

## Quand l'utiliser
Créer une forme nouvelle : lanterne, statue, arbre stylisé, arche, robot, créature. Tester une forme isolément avant de l'implanter dans un monde.

## Outil
```
node tools/studio/model-lab.cjs <modele.js> --out=<dossier> [--seed=1] [--size=512]
npm run model -- <modele.js> --out=<dossier>
```
Il produit :
- `<nom>.png` : planche 4 vues (face, trois-quarts, profil, dessus), sur un fond et une lumière de la palette ;
- `<nom>.glb` : glTF binaire standard ;
- `<nom>.json` : statistiques (maillages, triangles, matériaux, taille en m).

Il tourne sous Chromium et SwiftShader, sans GPU. Durée : environ 10 s.

## Format d'un modèle
```js
export default function build(THREE, { seed, rand }) {
  const g = new THREE.Group();
  // ... géométrie ; rand() est un aléatoire reproductible (graine --seed)
  return g; // origine au sol, 1 unité = 1 mètre, avant = +z
}
```
Exemple complet et testé : `examples/lanterne.js` (920 triangles, 3 matériaux).

## Procédure
1. **Silhouette d'abord.** Profil 2D (`LatheGeometry`, `Shape` puis `ExtrudeGeometry`, `TubeGeometry` sur une `CatmullRomCurve3`). La silhouette doit se lire à 10 m.
2. **Variation.** Toute dimension passe par `rand()`, avec une variation de ±5 à 10 %. Deux graines donnent deux objets cousins.
3. **Organique.** Déformation des sommets par bruit (`references/techniques.md`). Pas d'arêtes parfaitement droites sur la pierre ou le bois.
4. **Matériaux.** Au plus 3. Dans le jeu, on réutilise `cityMaterials` ou un matériau patché (`patchStandard`) ; l'export `.glb` utilise des `MeshStandardMaterial` simples.
5. **Contrôle.** Lancer `model-lab`, **regarder la planche** (Read sur le `.png`), corriger, recommencer.
6. **Intégration.** Porter la fonction dans `props.js` (ou un module dédié) en acceptant le kit et les matériaux de la ville, puis implanter (Environment Artist).

## Budgets
- Accessoire : moins de 5 000 triangles, 3 matériaux au plus.
- Pièce d'architecture unique : moins de 15 000 triangles.
- Personnage : moins de 20 000 triangles.

## Validation
- [ ] La planche 4 vues a été examinée et jointe au rapport.
- [ ] Statistiques dans le budget, `.glb` produit sans erreur (code de sortie 0).
- [ ] Une fois intégré : `npm test` et capture en contexte.

## Références
- `references/techniques.md` : recettes de géométrie organique en Three.js r170.
- `examples/lanterne.js` : modèle d'exemple.

## Générateurs réutilisables (phase 02)
Avant d'écrire un modèle à la main, vérifier si un générateur de `src/procgen/` le produit déjà (bâtiment, pont, mobilier, arbre, rocher, île). Fiche : `AI_KNOWLEDGE/PROCGEN.md`.
- Export `.glb` validé et catalogué : `npm run procgen:export -- <preset> --catalog`, puis vérifier la planche `model-out/<preset>.png`.
- Nouveau générateur : passer par `GeometryBatch` (fusion par matériau + instances), `MaterialLibrary.get()`, `ResourceTracker`, et une graine `rng.fork()`.
