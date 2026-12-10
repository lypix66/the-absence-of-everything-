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

## Sources (environnement cloud « the-absence-of-everything », vérifié le 10 décembre 2026)
| Source | Licence | Accès depuis le cloud | Adaptateur |
|---|---|---|---|
| Poly Haven (textures, modèles, HDRI) | CC0 | **oui** (`api.polyhaven.com`, `dl.polyhaven.org`) | API officielle, fichiers vérifiés par md5 |
| ambientCG (textures) | CC0 | **oui** (`ambientcg.com`, `acg-download.struffelproductions.com`) | API v2, archive zip décompressée sans danger |
| Sketchfab (modèles) | variable, modèle par modèle | métadonnées **oui** (`api.sketchfab.com`) ; téléchargement : **jeton requis** (non configuré) | seules CC0 et CC-BY sont acceptées ; CC-BY-SA, -NC, -ND et licences commerciales sont refusées automatiquement |
| Quaternius (modèles) | CC0 | page **oui** (`quaternius.com`) ; fichiers distribués via itch.io, **non autorisé** | contrôle de la mention CC0 sur la page du pack, puis import manuel d'une archive |
| Kenney, Freesound | CC0 / variable | non | |

## Pipeline d'import : `npm run asset:import -- <source> <id> [options]`
1. **Droits.** La licence est lue depuis l'API de la source, jamais supposée. Une licence refusée arrête l'import avant tout téléchargement.
2. **Téléchargement** dans un dossier temporaire neuf, avec une taille plafonnée (80 Mo) et une empreinte vérifiée quand la source la fournit. Rien de l'archive n'est exécuté.
3. **Optimisation.**
   - Textures redimensionnées (Pillow, `python3 -I`), en 1024 px au plus.
   - Modèles traités par gltf-transform : dedup, prune, weld, simplification si nécessaire, quantize, compression **meshopt** (décodeur three r170 embarqué).
4. **Validation** (`tools/studio/assets/validate.mjs`) :
   - glTF 2.0 autonome ;
   - extensions décodables par le jeu (ni Draco ni KTX2) ;
   - triangles, matériaux, taille des textures, poids et échelle comparés aux limites du profil (`policy.mjs` : `model`, `prop`, `procgen`, `texture`).
5. **Catalogue** `src/assets/catalog.json` : source, URL, auteur, licence et preuve de licence, date, format et résolution d'origine, statistiques après traitement, **sha256**.
6. **Licences.** Le `LICENSES.md` du dossier est régénéré.

`--dry-run` vérifie les droits et les métadonnées sans rien écrire.

`npm run check:assets`, lancé en CI, échoue dans quatre cas :
- un fichier n'est pas licencié ;
- un modèle n'est pas au catalogue ;
- une licence a été changée pour une licence refusée ;
- un fichier a été modifié hors pipeline (empreinte différente).

Au runtime, `AssetLibrary` refuse de charger un id absent du catalogue.

## Modèles 3D sans Blender
`tools/studio/model-lab.cjs` construit un modèle à partir d'un module JS (Three.js). Il produit :
- une planche 4 vues (`.png`) à vérifier ;
- un `.glb` standard, réimportable partout (y compris dans Blender plus tard, si l'auteur le souhaite) ;
- les statistiques (`.json`).

Voir le skill `procedural-modeling`. Blender **n'est pas installé** et n'est pas nécessaire. Les générateurs de `src/procgen/` s'exportent aussi en `.glb` : `npm run procgen:export` (voir `PROCGEN.md`).

## Existant
- Textures : 7 jeux Poly Haven CC0 et 1 jeu ambientCG CC0 (`Ground037`), tous au catalogue.
- Modèles importés : `painted_wooden_bench`, `barrel_03` (Poly Haven, CC0).
- Modèles procéduraux exportés (licence `original`, `src/assets/models/procgen/`) : maison de ville, pont de pierre, lampadaire, étal, saule, arbre en fleurs. Voir `PROCGEN.md`.
- `docs/references/` : planches de l'auteur, non embarquées.
