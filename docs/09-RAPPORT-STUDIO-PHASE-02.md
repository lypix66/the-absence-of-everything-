# Rapport — Studio, phase 02 : système de production 3D procédurale

_10 décembre 2026. Branche `studio/phase-02-procedural-3d`, **non fusionnée**. Le jeu et l'APK ne changent pas._

## Ce qui est fait et testé

### 1. Procedural World Builder (`src/procgen/`)
Les générateurs sont compatibles avec Three.js r170, le moteur installé. Les ressources partagées sont les suivantes :
- `GeometryBatch` : une géométrie fusionnée par matériau et des `InstancedMesh` pour les éléments répétés ;
- `MaterialLibrary` : matériaux réutilisables, shaders de l'eau, du vent et des sources lumineuses ;
- `ResourceTracker` : libération de toute la mémoire ;
- `AssetLibrary` : GLTFLoader avec meshopt, qui refuse les assets non catalogués.

Huit générateurs indépendants et paramétrables : **bâtiments, rues, terrain, végétation, ponts, mobilier, éclairage, environnements**. Fiche technique : `AI_KNOWLEDGE/PROCGEN.md`.

### 2. Bâtiments modulaires
- **5 styles :** maison de ville, arcades, tour, atelier, palais.
- **6 toits :** deux pans, deux pans sur rue, quatre pans, dôme, terrasse avec pergola, flèche.
- **Détails :** fenêtres droites, cintrées, rondes ou géminées (avec volets, frontons et jardinières), balcons à balustres, arcades, escaliers, bandeaux, corniches, chaînes d'angle, colombages, cheminées, lucarnes.
- **Proportions bornées :** travée de 2,25 à 2,75 m, étages de 3 à 3,3 m.
- **Règles de rue contre la répétition :**
  - deux voisins n'ont jamais le même style ni le même toit ;
  - jamais trois hauteurs égales de suite ;
  - un bâtiment repère ferme la rue.

### 3. Environnements
Forêts, jardins, rochers, falaises, cascades, rivières, ruines, îles flottantes, structures cosmiques et ciel. Chacun suit des règles artistiques :
- **forêt :** dense au cœur, essences regroupées, clairières fleuries ;
- **jardin :** à la française, symétrique, couleurs par paires harmonisées ;
- **ruines :** plus dégradées loin de l'entrée ;
- **falaise :** strates dont l'épaisseur, les surplombs et la crête varient, puis couronnement d'arbres.

### 4. Bibliothèque d'assets (`npm run asset:import`)
| Source | État |
|---|---|
| Poly Haven | import réel testé |
| ambientCG | import réel testé |
| Sketchfab | contrôle de licence testé : CC0 accepté, BY-SA et BY-NC refusés |
| Quaternius | contrôle de la mention CC0 sur la page du pack |

Chaque import vérifie la licence, le format, la résolution, la taille, la compatibilité avec le jeu et la provenance, puis enregistre une empreinte sha256 dans `src/assets/catalog.json`.

Importés :
- banc et tonneau Poly Haven (CC0) ;
- texture de sol ambientCG `Ground037` (CC0).

Tests négatifs :
- une licence remplacée par CC-BY-SA est détectée ;
- un fichier modifié d'un octet est détecté.

### 5. Export GLB (`npm run procgen:export`)
Les vrais générateurs passent par cette chaîne :
1. export `.glb` ;
2. compression meshopt ;
3. validation ;
4. rechargement dans GLTFLoader et planche de contrôle ;
5. entrée au catalogue, avec la licence « original ».

Six modèles exportés (`src/assets/models/procgen/`) :
| Modèle | Poids |
|---|---|
| maison de ville | 696 Ko |
| pont de pierre | 369 Ko |
| étal | 111 Ko |
| lampadaire | 5 Ko |
| saule | 14 Ko |
| arbre en fleurs | 14 Ko |

### 6. Scène de démonstration (hors APK)
Fichier : `dist/procgen.html`.
- `?scene=street` : 3 bâtiments différents, une petite rue, un jardin, un pont de pierre sur une rivière, du mobilier procédural et importé, et un éclairage complet (soleil, ciel, 4 lumières réelles réattribuées parmi 19 sources lumineuses).
- `?scene=nature` : environnements.

Captures dans `docs/captures/phase-02/`.

### 7. Performances (`npm run demo -- --scene=all --leak=3`)
| Scène | Appels de rendu | Triangles | Programmes | Fuite mémoire |
|---|---|---|---|---|
| Rue | 41 à 66 | 126k à 153k | 45 | aucune (3 reconstructions) |
| Nature | 47 à 99 | 190k à 215k | 21 | aucune (3 reconstructions) |

À titre de comparaison, la ville actuelle du jeu fait 98 à 232 appels de rendu par vue (`npm run smoke`, *low*). Les images par seconde sous SwiftShader ne sont pas représentatives : il faut mesurer sur le S24.

### Tests
| Commande | Résultat |
|---|---|
| `npm test` (check, build, smoke du jeu) | OK : 0 erreur, budgets respectés |
| `npm run check:assets` | 16 entrées au catalogue, 32 assets licenciés |
| `npm run demo` | 0 erreur JS ou shader, 11 vues dans les budgets |

## Ce qui n'est pas fait
- **Pas d'intégration au jeu**, comme demandé. Elle viendra après la validation de l'auteur.
- **Sketchfab :** les téléchargements demandent un jeton de l'auteur.
- **Quaternius :** les fichiers sont hébergés sur itch.io, qui n'est pas autorisé. Import manuel seulement.
- Pas d'HDRI ni de Draco/KTX2 : les décodeurs ne sont pas embarqués, par choix.
- **Limites visuelles connues :**
  - le plateau de la scène nature se lit comme une mesa ronde ;
  - les façades restent sombres au crépuscule ;
  - les touffes d'herbe sont simples.
- Le script d'installation de l'environnement cloud (`npm ci`) n'a pas encore été éprouvé sur une session neuve.
