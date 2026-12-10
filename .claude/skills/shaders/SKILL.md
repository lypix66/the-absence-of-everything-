---
name: shaders
description: Écrire ou modifier un shader GLSL pour THE ABSENCE OF EVERYTHING (matériau patché avec patchStandard, ShaderMaterial, effet de post-traitement, uniforms globaux G). À utiliser pour tout effet visuel : eau, émissif vivant, distorsion d'irréalité, couche cachée yeux fermés, dissolution, ciel.
---

# Shaders

## Quand l'utiliser
Effet visuel qui ne se fait pas avec un `MeshStandardMaterial` de base : respiration lumineuse, vent, irréalité, couche révélée, dissolution, ciel, post-traitement.

## Prérequis à lire
`AI_KNOWLEDGE/ENGINE.md` (bus `G`, `patchStandard`, calques, post-traitement), puis l'implémentation de `src/render/glsl.js`.

## Choisir l'outil
| Besoin | Outil |
|---|---|
| Matière éclairée (pierre, bois, tissu) avec un effet en plus | `patchStandard(new MeshStandardMaterial(...), { key, vertexHead, vertexBody, fragHead, emissive, uniforms })` |
| Objet entièrement stylisé (écran de Kai, masques, étoiles, Entité) | `ShaderMaterial` avec `uniforms: shared({...})` (bus `G` inclus) |
| Effet plein écran | uniform de `FinalShader` (`passes.js`) ou nouvelle `Pass`, avec l'accord de l'Optimization Engineer |

## Règles
1. **Clé de cache.** Chaque variante a un `key` unique dans `patchStandard` ; sinon Three.js partage le programme compilé et l'effet « saute » d'un matériau à l'autre.
2. **Uniforms partagés.** Lire `uTime`, `uEyes`, `uReality`, `uLayer`, `uBreath`… depuis `G`. Ne jamais dupliquer un uniform global par matériau.
3. **Brouillard.** `patchStandard` remplace le brouillard par `applyFog`. Un `ShaderMaterial` doit inclure `FOG_PARS` et appeler `applyFog` lui-même, sinon l'objet « flotte » hors de l'atmosphère.
4. **HDR.** La sortie est en HDR : un émissif supérieur à 1 déclenche le bloom. En vision yeux fermés, seule une luminance supérieure à ~2,6 reste visible : c'est le moyen de rendre un objet visible yeux fermés.
5. **Mobile.**
   - `mediump` suffit pour les couleurs, `highp` pour les positions monde.
   - Pas de boucle de plus de 8 itérations dans un fragment shader.
   - Pas de `discard` sur de grandes surfaces (on l'utilise seulement pour les fondus en tramage des acteurs).
6. **Confort.** Pas de clignotement au-dessus de 3 Hz ; distorsions lentes (`uWarp` faible).

## Procédure
1. Prototyper sur un objet isolé, par exemple avec le skill `procedural-modeling` et un matériau patché.
2. Intégrer et rebuild : `npm run check`, qui attrape les erreurs JS mais pas le GLSL.
3. **`npm run smoke`**, qui attrape les erreurs de compilation GLSL dans la console (`THREE.WebGLProgram` ou `ERROR: 0:NN`).
4. Capture de l'effet (`node tools/shoot.cjs city <dossier>` ou une vue dédiée), puis validation par l'Art Director.

## Validation
- [ ] `npm run smoke` : 0 erreur de shader en low **et** en medium (les defines diffèrent).
- [ ] Nombre de `programs` dans le rapport de `smoke` : +1 par matériau nouveau au plus, justifié.
- [ ] Capture jointe.

## Références
- `references/glsl-snippets.md` : extraits testés dans le projet (respiration, vent, couche cachée, fondu en tramage, irréalité).
