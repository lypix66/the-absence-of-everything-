---
name: optimization
description: Mesurer et réduire le coût de rendu et de mémoire de THE ABSENCE OF EVERYTHING pour mobile (appels de rendu, triangles, shaders, surcharge de pixels, textures), régler les profils de qualité et tenir les budgets CI. À utiliser dès qu'un budget saute, qu'une zone rame sur téléphone ou avant d'ajouter du contenu lourd.
---

# Optimisation

## Quand l'utiliser
- `npm run smoke` signale un budget dépassé.
- L'auteur signale un ralentissement sur son S24.
- Avant d'ajouter beaucoup de contenu dans une zone.

## Prérequis à lire
`AI_KNOWLEDGE/PERFORMANCE.md` (budgets, règles), `ENGINE.md`, `CLOUD-LIMITS.md` (**pas de mesure d'images/s dans le cloud**).

## Mesurer
```
npm run build
node tools/studio/smoke.cjs --q=low --out=<dossier>      # budgets des 4 vues, rapport JSON
node tools/studio/smoke.cjs --q=medium --out=<dossier>
PERF=1 node tools/shoot.cjs city <dossier>                # 9 vues de la ville
```
Dans la page (scénario ad hoc) :
- `renderer.info` avec `autoReset = false`, puis `reset()`, une image, et lecture de `render.calls`, `render.triangles`, `programs.length`, `memory.textures` ;
- `scene.traverse` pour compter les maillages visibles par matériau.

## Diagnostiquer (ordre de rentabilité)
| Symptôme | Cause probable | Remède |
|---|---|---|
| Trop d'appels | maillages non fusionnés, matériaux uniques par objet | `Kit` ou `mergeByMaterial`, matériau partagé, `InstancedMesh` |
| Appels doublés près de la mer | objets rendus aussi dans le reflet | calque 1 pour les détails et les acteurs |
| Trop de triangles | segments excessifs, objets lointains détaillés | réduire `seg`, LOD simple (deux versions avec bascule par distance), masquage |
| Coût en pixels (cloud invisible, téléphone lent) | transparences empilées, particules, pixelRatio | réduire les couches additives, `QUALITY.particles`, pixelRatio |
| Saccades au premier passage | compilation de shader tardive | `renderer.compile` au chargement (déjà fait), moins de variantes |
| Mémoire | textures trop grandes | 512 px, partage, `dispose()` au changement de monde |

## Règles
- Mesurer avant et après **avec la même commande**, et mettre le tableau dans le rapport.
- Ne baisser la qualité visuelle qu'en dernier recours, avec l'accord de l'Art Director (captures).
- Changer `budgets.json` : baisser librement après un gain ; monter seulement avec une entrée dans `DECISIONS.md`.

## Validation
- [ ] `npm test` passe en low ; `smoke --q=medium` passe.
- [ ] Tableau avant et après, et captures avant et après.

## Références
- `references/mobile-checklist.md` : liste de contrôle mobile (WebView Android).
