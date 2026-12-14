# Système de production 3D procédurale (`src/procgen/`)

_Créé en phase 02 du studio (10 décembre 2026). **Pas encore intégré au jeu** : seules la démo et les exports l'utilisent. L'intégration dans une scène du jeu est un chantier séparé, à valider par l'auteur._

## Principes
- **Three.js r170 uniquement** : `BufferGeometry`, `InstancedMesh`, `MeshStandardMaterial` patché par `patchStandard` (brouillard, respiration, vent), `ShaderMaterial` pour l'eau et le ciel.
- **Peu d'appels de rendu.** Tout passe par un `GeometryBatch` : une géométrie fusionnée par matériau, plus un `InstancedMesh` par élément répété (fenêtres, balustres, arbres, herbes, tambours de colonne).
- **Matériaux partagés.** `MaterialLibrary.get(key)` met en cache un matériau par clé (`plaster`, `stone`, `cobble`, `marble`, `roof`, `wood`, `rock`, `plain`, `metal`, `glass`, `glow`, `foliage`, `grass`, `water`, `waterfall`, `cosmic`). La couleur vient des couleurs de sommet, et les textures CC0 sont celles du catalogue.
- **Mémoire.** Tout ce qui est créé passe par un `ResourceTracker` ; `WorldBuilder.dispose()` libère tout. Le test de fuite de la démo vérifie que les compteurs `renderer.info.memory` reviennent identiques après 3 reconstructions.
- **Déterminisme.** `Rng` (mulberry32) avec `fork(sel)` par générateur : même graine, même monde.
- **Règles artistiques, pas du hasard brut** (détail plus bas, par générateur).

## API
```js
import { WorldBuilder } from './procgen/index.js';
const wb = new WorldBuilder({ seed: 7, quality: 'medium', catalog });   // catalog : src/assets/catalog.json
const b = wb.batch();
const st = wb.streets.generate({ path: [[-24, 0], [26, 0]], right: 3 }, b);
scene.add(b.build('quartier'));
scene.add(wb.lighting.rig({ preset: 'dusk' })); wb.lighting.add(st.emitters);
scene.add(wb.environment.sky());
// chaque image : wb.update(dt, camera)      fin : wb.dispose()
```

| Générateur | Méthodes | Règles |
|---|---|---|
| `buildings` | `generate({ style, roof, floors, bays, tint, x, z, ry })` | Styles `townhouse`, `arcade`, `tower`, `workshop`, `palazzo`, plus `rotunda` (phase 04, hors tirage automatique : `ALL_STYLES`). Option `sides: true` : fenêtres sur les murs latéraux et arrière. Toits `gable`, `gable-street`, `hip`, `dome`, `terrace`, `spire`. Proportions bornées (travée 2,25–2,75 m, rez-de-chaussée 3,6–4,4 m, étages 3,0–3,3 m). Fenêtres plus hautes en bas qu'en haut, porte dans l'axe, bandeaux, corniche, chaînes d'angle, balcons sur les étages nobles |
| `streets` | `plan()`, `generate({ path, width, left, right, lamps, garlands, furniture })` | Deux voisins ne partagent ni style ni toit ; jamais trois hauteurs égales de suite ; un bâtiment repère (tour) en bout de rue ; lampadaires en quinconce ; guirlandes entre lampadaires |
| `terrain` | `terrain()` (renvoie `heightAt`), `rocks`, `cliff`, `floatingIsland`, `rockVariants` | Plateaux et creusements (rivières) ; couleur selon la pente et l'altitude ; falaise en strates dont l'épaisseur, le surplomb et la ligne de crête varient par bruit basse fréquence |
| `vegetation` | `scatterTrees`, `bushes`, `flowers`, `grass`, `forest` (option `accept(x, z)` pour exclure des zones ; renvoie `points`), `garden` | 5 espèces × 3 variantes. Forêt : Poisson plus dense au cœur, essences regroupées par bruit, clairières fleuries, chemins dégagés. Jardin à la française : symétrie, haies avec entrée, fontaine centrale, paires de couleurs harmonisées |
| `bridges` | `generate({ a, b, type: 'stone'\|'plank'\|'light', archDepth })` | Une arche tous les ~7,5 m, tablier bombé, parapets et 4 lanternes. `a`/`b` sont au **pied** des arches : le tablier est à `y + archDepth` |
| `props` | `bench`, `lampPost`, `planter`, `fountain`, `well`, `barrel`, `crate`, `marketStall`, `statue`, `garland`, `pergola`, `awning`, `banner`, `sign`, `lantern` (phase 04) | Renvoient `{ emitters }` (sources lumineuses à donner à `lighting.add`) |
| `lighting` | `rig({ preset, sunDir, shadows })`, `add(emitters)`, `update(camera)` | Préréglages `dusk`, `night`, `cosmic`, `dawn` ; ils règlent aussi le brouillard partagé. 2/4/6 `PointLight` réels (low/medium/high) réattribués chaque image aux sources les plus proches et visibles ; les autres restent émissives + bloom. Les lumières du réservoir restent toujours visibles (intensité 0 si inutilisées) : le nombre de lumières ne change jamais, donc aucun shader ne se recompile en cours de partie |
| `environment` | `sky`, `river`, `waterfall` (renvoie `mist` à ajouter), `ruins`, `cosmic` (renvoie `{ group, emitter }`), `bob`, `update` | Ruines : dégradation croissante loin de l'entrée. Îles flottantes : animées par `bob` |
| `assets` | `load(id, data)`, `instance(id, opts)`, `instanced(id, matrices)` | **Refuse tout id absent du catalogue** (droits non vérifiés) |

### Pièges connus
- `batch.build(nom, { bake: N })` fusionne dans les maillages par matériau les groupes d'instances de moins de N sommets : beaucoup moins d'appels de rendu (quartier : 216 → 128). Par défaut 0 (comportement de la phase 02).
- Une façade orientée à contre-jour du soleil du préréglage paraît noire : placer les façades principales face au soleil (`sunDir`) ou donner un `sunDir` adapté à la composition.
- `waterfall().mist` et `cosmic().group` ne sont pas dans le lot : il faut les ajouter à la scène.
- Le GLSL partagé n'a pas de `snoise` : utiliser `vnoise`, `fbm` ou `fbm3o`.

## Démonstration (hors APK)
`npm run build` produit aussi `dist/procgen.html` + `dist/procgen.js` ; l'APK ne copie que `index.html` et `game.js`.
- `procgen.html?scene=street` : 3 bâtiments différents, une rue, un jardin, un pont de pierre sur une rivière, du mobilier procédural, 2 modèles CC0 Poly Haven chargés via le catalogue, éclairage complet.
- `procgen.html?scene=nature` : terrain, falaise en amphithéâtre, cascade, rivière, forêts, rochers, ruines, 3 îles flottantes, structure cosmique.
- Paramètres : `?q=low|medium|high`, `?view=<nom>`, `?seed=<n>`, `?tour=1` (visite automatique). Glisser pour regarder.
- `npm run demo -- --scene=all --leak=3` : captures, coût par vue, test de fuite, erreurs JS/shader (sortie `demo-out/`).

## Export GLB
`npm run procgen:export -- <preset...> [--seed=7] [--catalog]` (liste : `--list`).
Chromium exécute les vrais générateurs. Ensuite :
1. les instances sont « cuites » ;
2. GLTFExporter exporte, avec des textures JPEG de 512 px au plus, et des matériaux lumineux en `KHR_materials_unlit` ;
3. gltf-transform compresse (dedup, prune, weld, quantize, meshopt) ;
4. le fichier est validé selon le profil `procgen` ou `prop` ;
5. il est rechargé dans GLTFLoader pour produire une planche de contrôle (`model-out/<id>.png`) ;
6. avec `--catalog`, le fichier va dans `src/assets/models/procgen/`, une entrée au catalogue est créée (licence `original`) et le `LICENSES.md` est régénéré.

## Générateurs de la phase 06 (`src/procgen/evolution/`)
Branchés sur `WorldBuilder` : `wb.trees`, `wb.flora`, `wb.land`, `wb.arch`. Utilisés par le laboratoire `?world=lab` seulement. **Chapitre I : `trees` et `flora.meadow` y sont utilisés depuis la phase 07 (`threshold/vegetation.js`, D-004 étape 1). Le quartier ne les utilise pas encore.**

Piège du vent : une flore fusionnée doit être générée à y = 0, dans un groupe remonté ensuite à la hauteur du sol, car les shaders de vent lisent la hauteur locale.

| Générateur | Méthodes | Règles |
|---|---|---|
| `trees` (`TreeGenerator`) | `place(b, { family, x, z, y, variant, lod, scale, tint })`, `forest(b, { points, families, heightAt, lod })` | 9 familles : `broad`, `slender`, `willow`, `blossom`, `crystal`, `biolum`, `dead`, `monumental`, `spiral`. Ramification récursive (phyllotaxie, réduction de section), évasement des racines, rosettes de feuilles en bout de rameau (jamais de boule), lianes du saule, cristaux, gousses lumineuses. Une variante par (famille, variante, lod), instanciée. `lod: 'lo'` pour le fond |
| `flora` (`FloraGenerator`) | `place(b, kind, …)`, `meadow(b, { x, z, r, heightAt, mix, density, accept })`, `vine`, `hanging` | Herbe (12 à 18 lames courbes), 5 fleurs à pétales (`starbloom`, `cupflower`, `violetbell`, `starlily`, `moonflower`), fougère, buisson de rameaux feuillus, champignons lumineux, bulbes, mousse. Prairie en grappes (jamais une grille) |
| `land` (`LandformGenerator`) | `ground`, `cliff`, `underside`, `roots`, `boulder(s)`, `island`, `riverCarve`, `river`, `pool`, `waterfall`, `mist` | Falaise en strates d'épaisseur variable, surplombs, fractures, cavités, mousse au sommet ; normale extérieure correcte pour un chemin fermé (corrigée en phase 06). Dessous étagé avec queue. Île : dessus naturel avec source, chenal et lèvre, dessous en grappe (masse principale et 2 ou 3 lobes). Cascade alimentée par une source : filets balistiques, écume, brume, bassin d'arrivée |
| `arch` (`ArchitectureKit`) | `roof` (via `roofDetail: true` de `buildings`), `pavilion`, `temple`, `observatory`, `fantasyHouse`, `interiorHouse` | Toits en rangs de tuiles creuses, faîtage, rives, gouttières ouvertes, descentes, cheminées, lucarnes. Chaque bâtiment renvoie `{ emitters, colliders }`. La maison biscornue a une tourelle, des colombages et des fenêtres sur toutes ses faces. L'intérieur a une vraie porte, un plancher, une mezzanine et des meubles qui racontent |
| `Atmosphere` | `apply(name, instant)`, `update(dt)` | 4 préréglages : `dawn`, `dusk`, `night`, `cosmic`. Ils règlent le ciel, l'hémisphère, le soleil, **une lumière d'appoint opposée au soleil** (contre-jour lisible), le brouillard, l'étalonnage, le bloom, l'intensité des lampes et la teinte de l'eau. Transition douce d'environ 2,5 s |

Nouveaux matériaux de `MaterialLibrary` : `bark`, `leaf`, `strata`, `ground`, `mist`, `cascade`, `water6` (reflet de ciel de Fresnel, scintillement, écume de berge).

### Pièges connus (phase 06)
- Des paramètres `undefined` écrasent les valeurs par défaut d'un style (`{ ...defaults, ...opts }`) : filtrer les clés `undefined` avant `buildings.generate`.
- Toute géométrie à normales calculées passe par `orient()` : sans cela, un enroulement inversé rend la surface invisible d'un côté.
- Export : le temple de la phase 06 était à 40 170 triangles (budget `procgen` de 40 000). Ses rangs de tuiles ont été élargis : il est maintenant à 32 346.
