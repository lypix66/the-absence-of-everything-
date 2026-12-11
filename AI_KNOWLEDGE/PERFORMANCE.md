# Performance

## Cible
60 images/s sur Samsung S24 (Snapdragon 8 Gen 3 / Exynos 2400, WebView Chrome). Au minimum 30 images/s stables sur un téléphone d'entrée de gamme en qualité Basse.

**Limite honnête :** l'environnement cloud rend en logiciel (SwiftShader, 1 à 2 images/s). Les images par seconde réelles **ne peuvent pas** y être mesurées. On mesure donc des coûts déterministes (appels de rendu, triangles, nombre de shaders). La fluidité réelle se vérifie sur l'appareil : l'auteur installe l'APK et lit le compteur, qui reste à ajouter (voir STATUS.md).

## Profils (`src/render/Engine.js`, `QUALITY`)
| Profil | pixelRatio | reflet | bloom | particules | god rays |
|---|---|---|---|---|---|
| Basse (défaut tactile) | 0,7 | 0,3 | 0,5 | 0,45 | non |
| Moyenne | 1,0 | 0,45 | 0,5 | 0,75 | oui |
| Haute | 1,5 | 0,6 | 1,0 | 1,0 | oui |

Descente automatique : après la phase de chauffe, si la moyenne des images dépasse 1/26 s, on passe de high à medium puis à low.

## Budgets (font échouer la CI)
Fichier de référence : `tools/studio/budgets.json`, vérifié par `node tools/studio/smoke.cjs --q=low|medium`.

| Vue | Basse : appels / triangles | Moyenne : appels / triangles |
|---|---|---|
| Place | ≤ 215 / 760 k | ≤ 230 / 850 k |
| Marché | ≤ 270 / 790 k | ≤ 310 / 900 k |
| Temple | ≤ 135 / 600 k | ≤ 135 / 680 k |
| Observatoire | ≤ 115 / 600 k | ≤ 120 / 680 k |

Mesure du 10 décembre 2026 en Basse : place 168 / 643 k, marché 232 / 678 k, temple 119 / 506 k, observatoire 98 / 507 k.

## Règles
1. Toute géométrie statique passe par le `Kit` (fusion par matériau). Un élément répété passe par `InstancedMesh`.
2. Au plus 4 lumières dynamiques (pool réattribué).
3. Les acteurs sont masqués au-delà de `Inhabitant.cullDistance` : 26 m en Basse, 42 m sinon.
4. Les détails fins sont sur le calque 1 (hors reflet).
5. Textures en 512 px, 3 cartes par matériau (diffuse, normale, ARM). Pas de nouvelle texture au-delà de 1024 px.
6. Pas d'allocation dans `update()` : réutiliser les `Vector3` et `Color` temporaires.
7. Un nouveau programme de shader coûte une compilation au chargement. Surveiller `programs` dans le rapport de `smoke.cjs` (environ 120 aujourd'hui).

## Méthode de l'Optimization Engineer
1. **Mesurer avant.** `smoke.cjs` (rapport JSON) et `PERF=1 node tools/shoot.cjs city <dossier>`.
2. **Trouver la cause.** Appels de rendu (matériaux non fusionnés), triangles (LOD), surcharge de fragments (transparences, pixelRatio).
3. **Corriger, puis re-mesurer avec la même commande.**
4. **Consigner** dans DECISIONS.md tout changement de budget.

## Démo procédurale (`npm run demo`, 10 décembre 2026, medium, 1280×720, SwiftShader)
| Scène | Appels de rendu par vue | Triangles | Programmes | Géométries / textures | Construction |
|---|---|---|---|---|---|
| Rue (6 vues) | 41 à 66 | 126k à 153k | 45 | 48 / 35 | 1,6 à 4,1 s |
| Nature (5 vues) | 47 à 99 | 190k à 215k | 21 | 59 / 17 | ~2,3 s |

- Le comptage inclut les passes de post-traitement.
- Budgets par vue : 300 appels, 900k triangles, 60 programmes.
- Test de fuite : 3 cycles `dispose()` + reconstruction, compteurs identiques (48g/35t et 59g/17t) ; il reste 1 géométrie et 8 textures après `dispose()`, celles du post-traitement de l'`Engine`.
- La durée de construction (2 à 4 s sous SwiftShader, CPU) est à mesurer sur le S24 avant toute intégration en jeu.
- En *low*, les compteurs sont les mêmes, sauf moins de textures (pas de cartes normales).

## Outils de contrôle de la couche de production (`src/production/perf/`, phase 03)
- `PerfMonitor` : temps d'image (moyenne, p95, 1 % bas, pics), appels, triangles, programmes, textures, géométries, mémoire JS, par image. Il met `renderer.info.autoReset` à `false` pour compter toutes les passes d'une image. `overlay()` affiche un compteur à l'écran (`dist/studio.html?hud=1`).
- `evaluate(profil, { measuredOnGPU })` compare à `PROFILES` (`mobile-low`, `mobile-mid`, `desktop`). Sans GPU, les images/s sont **exclues** du verdict, et le rapport le dit.
- `SceneAudit` : `auditTextures` (mémoire estimée, tailles non puissance de 2), `auditGeometry` (maillages, matériaux, triangles, skinned), `LoadTracker` (durée de chaque étape de chargement), `leakCheck` (construire puis libérer N fois, puis comparer les géométries et textures restantes).

Mesures du 11/12/2026 (`npm run test:studio`, carte de démo, q=low, 960×540, SwiftShader) :
- rue : 80 appels, 78 k triangles, 30 programmes, 28 textures ;
- place : 51 appels, 68 k triangles ;
- jardin : 45 appels, 63 k triangles ;
- vue : 39 appels, 58 k triangles ;
- audit : 82 maillages, 29 matériaux, 18,7 Mo de textures, 0 non puissance de 2 ;
- fuite : 0 géométrie, 0 texture après 3 cycles ; construction de la carte 59 à 67 ms ; chargement initial ~255 ms.

## Quartier de la Veille (`npm run test:district`, 11 décembre 2026, 960×540, SwiftShader)
| Profil | Appels max / budget | Triangles max / budget | Programmes | Textures |
|---|---|---|---|---|
| Basse | 129 / 200 | 442 k / 700 k (408 k avant les fleurs à corolle de la phase 05) | 32 | 22 |
| Moyenne | 158 / 230 | 474 k / 850 k | 34 | 30 |

- Environ 50 appels viennent des 18 habitants ; ils sont masqués au-delà de 30 m (basse) ou 46 m.
- Les petits objets répétés sont fusionnés (`bake: 24000`) ; les grands sont instanciés.
- **Règle.** Un nombre de lumières variable recompile tous les shaders éclairés. Le réservoir de `LightingGenerator` garde donc ses lumières visibles.
- **Règle.** Précompiler avec `engine.compile()`, et non `renderer.compile()`, qui vise le canvas.
- Budget de 40 programmes de shader dans le test : une recompilation en cours de visite le ferait dépasser.

## Laboratoire visuel (`npm run test:lab`, 11 décembre 2026, 960×540, SwiftShader, phase 06)
| Profil | Appels max / budget | Triangles max / budget | Programmes | Textures | Construction |
|---|---|---|---|---|---|
| Basse | 79 / 260 | 451 k / 620 k | 45 | 26 | ~0,77 s |
| Moyenne | 82 / 300 | 605 k / 820 k | 48 | 34 | ~1,0 s |
| Haute | 86 / 320 | 662 k / 950 k | 48 | 34 | ~1,0 s |

- Forêt en `lo` à plus de 4,5 m d'un chemin en moyenne (9 m en haute) : 859 k → 737 k triangles sur la scène entière.
- Personnages v2 : au plus 5 998 triangles pour le corps et le visage (budget de 6 000), plus 664 à 832 pour les parties lumineuses (`MeshBasicMaterial`, un appel).
- Mémoire : 3 reconstructions, compteurs stables, depuis la correction de la texture d'os.
- **Aucune image/s mesurée sur téléphone.** Protocole S24 : `docs/reports/PHASE_06_VISUAL_EVOLUTION.md`, §6.
