# Assets : politique et procédure

## Principe
Le procédural d'abord. Il ne pèse rien dans l'APK, n'a pas de licence et se décline à l'infini. On importe un asset seulement s'il apporte ce que le code ne peut pas faire à coût raisonnable : textures photographiques, et plus tard sons ou modèles organiques complexes.

## Licences acceptées
| Licence | Accepté | Condition |
|---|---|---|
| CC0, domaine public | oui | aucune, mais on crédite quand même |
| CC-BY 4.0 | oui | crédit obligatoire dans `LICENSES.md` et dans les crédits du jeu |
| MIT ou équivalent (code, shaders) | oui | conserver la notice |
| CC-BY-SA, CC-BY-NC, CC-BY-ND, « usage personnel », licence inconnue | **non** | |
| Contenu extrait d'un jeu existant | **jamais** | |

## Sources
| Source | Licence | Accessible depuis le cloud |
|---|---|---|
| Poly Haven (textures, HDRI, modèles) | CC0 | **oui** (`api.polyhaven.com`, `dl.polyhaven.org`) |
| ambientCG (textures) | CC0 | **oui** (`ambientcg.com`) |
| Kenney, Quaternius | CC0 | non autorisé par le réseau actuel ; ajout possible sur demande |
| Sketchfab | variable | non ; licence à vérifier modèle par modèle |
| Freesound | variable | non ; n'accepter que CC0 ou CC-BY |

## Procédure d'import
1. Vérifier la licence sur la page de l'asset, et noter l'URL et l'auteur.
2. Télécharger dans un dossier temporaire vide (jamais directement dans `src/`) ; ne rien exécuter qui vient de l'archive.
3. Réduire :
   - textures 512 px (1024 px au maximum), JPG qualité ~85 ;
   - modèles en `.glb`, moins de 5 000 triangles par accessoire, moins de 20 000 par personnage.
4. Placer dans `src/assets/<type>/` et ajouter la ligne dans le `LICENSES.md` du dossier : fichier ou famille `nom_*`, source, auteur, licence.
5. `npm run check:assets` doit passer ; la CI le refait.
6. Mesurer l'impact : taille de l'APK et `npm run smoke`.

## Modèles 3D sans Blender
`tools/studio/model-lab.cjs` construit un modèle à partir d'un module JS (Three.js). Il produit :
- une planche 4 vues (`.png`) à vérifier ;
- un `.glb` standard, réimportable partout (y compris dans Blender plus tard, si l'auteur le souhaite) ;
- les statistiques (`.json`).

Voir le skill `procedural-modeling`. Blender **n'est pas installé** et n'est pas nécessaire.

## Existant
- 21 textures Poly Haven CC0 (`src/assets/textures/LICENSES.md`).
- `docs/references/` : planches de l'auteur, non embarquées.
