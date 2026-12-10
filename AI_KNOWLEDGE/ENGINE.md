# Moteur — Three.js r170 tel qu'utilisé ici

## Règles d'or
- **Version 0.170.0.** Les exemples trouvés en ligne pour r128 utilisent souvent des API disparues : `Geometry`, `outputEncoding` et `sRGBEncoding` remplacés par `outputColorSpace` et `SRGBColorSpace`, `examples/js` remplacé par `examples/jsm`, lumières physiquement correctes désormais par défaut. Vérifie toujours dans `node_modules/three/src`.
- **Imports nommés** depuis `'three'` ; extensions depuis `'three/examples/jsm/...'`.
- **Pas de matériau maison quand un `MeshStandardMaterial` patché suffit.** Utilise `patchStandard(material, opts)` (`src/render/glsl.js`). Il fournit :
  - le brouillard maison ;
  - l'accès au bus d'uniforms `G` ;
  - les variables `vFogWorld`, `vObjPos`, `vWNormal` ;
  - les points d'injection `vertexHead`, `vertexBody`, `fragHead`, `emissive`, `onShader`.
- **Clé de cache de programme.** Toute variante de shader doit avoir un `opts.key` distinct, sinon Three.js réutilise le mauvais programme.

## Bus d'uniforms `G` (`src/render/glsl.js`)
Un seul objet partagé par tous les matériaux. Le modifier une fois par image anime tout le monde.

| Uniform | Plage | Rôle |
|---|---|---|
| `uTime` | s | temps de jeu |
| `uBreath` | -1..1 | respiration lente du monde (~11 s) |
| `uStill` | 0..1 | durée d'immobilité du joueur |
| `uEyes` | 0..1 | yeux fermés |
| `uGaze` | 0..1 | progression du regard |
| `uReality` | 0..1 | irréalité de l'acte IV, utilisée par `REALITY_WARP` |
| `uLayer` | 0..1 | couche cachée révélée |
| `uIris` | 0..1 | ouverture de l'Iris |
| `uWorldGlow` | | multiplicateur d'émissif global |
| `uPlayer` | | position du joueur |
| `uCamFwd` | | direction de la caméra |
| `uSunDir` | | direction de l'Iris |
| `uFogColor`, `uFogSun`, `uFogDensity` | | brouillard |
| `uFlow` | | ciel qui coule (transition) |

## Post-traitement (`src/render/passes.js`, `Bloom.js`)
- Composer en **HDR** (HalfFloat).
- `DualBloomPass` : bloom à double filtre (Kawase), anti-scintillement. Il remplace UnrealBloom, qui provoquait les « carrés » en tournant la caméra.
- `GodRaysPass` : rayons vers l'Iris, seulement en qualité medium et high.
- `FinalShader` : tonemapping et grain, plus les uniforms suivants.

  | Uniform | Rôle |
  |---|---|
  | `uEyes` | vision intérieure : seule une luminance supérieure à ~2,6 reste visible |
  | `uLids` | paupières (1 = ouvertes) |
  | `uFade` | fondu |
  | `uWarp` | distorsion |

- **Les yeux fermés ne flashent jamais.** Tout passe par des fondus de quelques centaines de millisecondes ; pas de mouvement de caméra imposé.

## Calques
- **Calque 0** : monde normal.
- **Calque 1** : objets exclus du reflet de la mer (Kai, habitants, statue, éclats, petits détails). La caméra de reflet ne voit que le calque 0.

## Géométrie
- `Kit` (`src/worlds/threshold/geo.js`) fusionne toute la géométrie statique **par matériau** : un appel de rendu par matériau et par zone. N'ajoute jamais un `Mesh` isolé pour un élément répété ; ajoute-le au kit ou utilise `InstancedMesh`.
- `mergeByMaterial(group)` (`src/actors/Kai.js`) fusionne les pièces d'un acteur.
- Pool de **4 PointLight** réelles, réattribuées chaque image aux lanternes les plus proches. Les autres lumières sont émissives et passent par le bloom. Ne crée jamais de lumière dynamique supplémentaire sans l'accord de l'Optimization Engineer.

## Mer et reflet
- Maillage radial qui suit la caméra (`src/worlds/awakening/Ocean.js`). Il remplace un quad de 12 km qui perdait en précision.
- Le reflet est rendu à une fraction de la résolution (`QUALITY.reflection`).

## Pièges connus
- `renderer.info` se remet à zéro à chaque `render` du composer. Pour mesurer : `info.autoReset = false`, `reset()`, une image (voir `tools/studio/smoke.cjs`).
- Les tests tournent sous SwiftShader (rendu logiciel, 1 à 2 images/s). Le temps réel n'y a aucun sens ; utilise `debug=fast` et `gsleep` (temps de jeu).
