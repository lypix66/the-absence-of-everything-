# Rapport — Studio, phase 04 : le quartier de la Veille

_11 décembre 2026. Branche `studio/phase-04-quartier`, **non fusionnée**. Accès : `index.html?world=quartier`. Le Chapitre I n'est pas modifié._

## En une phrase
Le studio a conçu, construit, testé et corrigé seul un quartier complet et jouable de la Ville du Seuil. Tout est généré par code dans le moteur du jeu : aucun Blender, aucun asset externe. Une suite de 14 contrôles prouve qu'on peut le parcourir de bout en bout. Elle ne se contente pas de vérifier qu'il se charge.

## Le quartier (plan : `docs/captures/phase-04/00-plan.png`)
| Élément demandé | Ce qui est construit |
|---|---|
| Place centrale | Place ronde (r 12 m) : grand arbre sur jardinière avec banc circulaire, anneau de runes lumineuses, fontaine, 2 étals, bancs, lampadaires, guirlandes |
| Six bâtiments différents | Tour de la Veille (tour, dôme) · Rotonde des Échos (**nouveau style rotonde** : tambour, portique à colonnes, coupole nervurée) · Palais des Archives (palazzo, terrasse) · Galerie marchande (arcades praticables) · Atelier du Verrier (atelier, escalier extérieur) · Maison aux volets (maison de ville) |
| Habitations et commerces | 16 maisons (22 bâtiments au total), dont 9 commerces avec auvents ou enseignes |
| Rue principale | Rue des Veilleurs (5,4 m + trottoirs) : de la porte sud à la place |
| Deux ruelles | Ruelle des Tisserands (ouest, passage couvert, vers le jardin) · Ruelle du Canal (est, vers le quai) |
| Petit jardin | Jardin clos à la française (haies, pergola, fontaine) |
| Pont | Pont de pierre à arches et tablier bombé sur le canal, qui tombe en cascade du plateau |
| Végétation, lanternes, mobilier | 15 bosquets, herbe, fleurs, lierre ; 70 sources de lumière ; bancs, jardinières, tonneaux, caisses, bannières |
| Habitants | 18 habitants : promeneurs, couples qui se parlent, marchands. 8 ont des répliques originales (non canoniques) quand on les écoute |
| Zone de contemplation | Belvédère du Silence : miroir d'eau, 7 pierres levées, lanternes, sphère armillaire. Rester immobile ouvre l'Iris, assombrit le monde et fait apparaître « Le silence répond. » |

Plateau flottant bordé de falaises, îles flottantes, ciel et Iris du jeu. Collisions partout : façades, murets, parapets, troncs, bord du monde.

## Méthode (cycles réellement faits)
1. **Plan** en données pures (`plan.js`), puis construction (`build.js`) et intégration au moteur (`District.js`, contrat de monde standard).
2. **Cycle 1** (captures, puis analyse). Défauts trouvés et corrigés :
   - dalle de terrain flottant hors du plateau ;
   - plateau vide ;
   - canal fluo ;
   - bassin blanc ;
   - côtés des ruelles vides.
3. **Cycle 2** (tests) :
   - 7 bâtiments se chevauchaient, 2 empiétaient sur la chaussée ; corrigé par un placement automatique qui fait glisser chaque maison le long de sa rue jusqu'à ce qu'elle soit libre ;
   - trois hauteurs égales de suite ;
   - 245 appels de rendu ramenés à 128, grâce à la fusion des petits groupes d'instances ;
   - fuite mémoire à la destruction corrigée.
4. **Cycle 3** (captures haute qualité) :
   - murs latéraux et arrière aveugles : ils ont maintenant des fenêtres ;
   - grand arbre trop massif ;
   - cadrages des vues de bâtiments.
5. **Cycle 4** (performance en qualité moyenne) : 2 shaders se compilaient en pleine partie, ce qui fait un à-coup. Deux causes :
   - le nombre de lumières variait ;
   - la précompilation visait la mauvaise cible.

   Ces deux corrections touchent le moteur (voir « Changements hors du quartier »). Il y avait 61 programmes de shader, il en reste 34. Plus aucune compilation n'a lieu en cours de partie.

## Ce qui est testé (`npm run test:district`, 14 contrôles)
| Contrôle | Résultat (q=low) |
|---|---|
| Chargement, contrat de monde | construit en ~0,6 à 0,9 s · 22 bâtiments · 70 lumières · 229 collisions |
| 6 styles de bâtiments principaux | tower, rotunda, palazzo, arcade, workshop, townhouse · 9 commerces |
| Aucun chevauchement (bâtiments, chaussée) | 22 emprises vérifiées deux à deux |
| Pas de répétition | 22 combinaisons style/toit/teinte distinctes ; jamais trois hauteurs égales |
| **Parcours complet à pied** avec le vrai contrôleur du joueur | porte → rue → place → ruelle → jardin → ruelle est → quai → pont → belvédère : 209 m, 23 étapes, toutes les zones atteintes, aucune chute |
| Chaque façade principale arrête le joueur | oui (la galerie couverte est praticable, c'est voulu) |
| Impossible de tomber (canal, bord du plateau) | 6 essais, tous arrêtés |
| Pont | tablier bombé 0,08 → 0,46 → 0,08 m au-dessus de l'eau |
| Habitants | se déplacent, jamais dans un mur, parlent quand on les écoute |
| Contemplation | Iris : 0,15 sur la place, 0,75 au belvédère |
| Vraies touches clavier | Z/W fait avancer le joueur |
| Budgets par vue (9 vues) | voir « Performances » |
| Mémoire | détruire puis reconstruire deux fois : rien ne reste |
| Erreurs | 0 erreur JavaScript ou shader |

Autres suites, relancées après les changements :
```
npm run test:studio  → studio 21/21 · audio 9/9 · export 3/3 · visual 5/5 · district 14/14
npm test             → check + build + smoke : OK
```

## Performances (SwiftShader, 960×540 ; ce ne sont pas des images/s de téléphone)
| Profil | Appels max / budget | Triangles max / budget | Programmes | Textures |
|---|---|---|---|---|
| Basse | 128 / 200 | 408 k / 700 k | 32 | 22 |
| Moyenne | 158 / 230 | 474 k / 850 k | 34 | 30 |

Appels de rendu par vue (basse) : porte 128, rue 128, place 94, ruelle ouest 71, ruelle est 111, pont 100, belvédère 88, jardin 63, place vers le sud 108.

Pourquoi ces chiffres :
- environ 50 des appels viennent des 18 habitants ;
- les autres viennent d'un maillage fusionné par matériau et par zone ;
- les petits objets répétés sont fusionnés, les grands sont instanciés.

Les habitants au-delà de 30 m (basse) ou de 46 m sont masqués. Les lumières réelles sont 2, 4 ou 6 selon le profil, réattribuées chaque image aux sources les plus proches. Les autres sources brillent par émission et bloom.

**Non mesuré : la fluidité réelle sur le S24.** Le cloud n'a pas de GPU.

## Changements hors du quartier (à valider)
Les fichiers ci-dessous sont sur la branche. La plupart n'ajoutent que des options, désactivées par défaut :
- `BuildingGenerator` : style `rotunda` et option `sides`. Les 5 styles existants ne changent pas.
- `PropGenerator` : `awning`, `banner`, `sign`, `lantern`.
- `VegetationGenerator.forest` : `accept`, `points`.
- `GeometryBatch.build` : `bake`, 0 par défaut.
- `main.js` : `?world=quartier`.

Deux corrections touchent aussi le jeu actuel :
- **`Engine.compile()`.** Les shaders sont précompilés pour la cible réelle du rendu (le tampon du post-traitement) au lieu du canvas. Effet attendu : moins d'à-coups au premier regard sur un objet, y compris dans le Chapitre I. Cela n'a pas été mesuré sur téléphone.
- **`LightingGenerator`.** Les lumières du réservoir restent visibles, à intensité 0 quand elles ne servent pas. Le rendu est identique (la régression visuelle donne Δ 0,000).

## Défauts restants (constatés sur les captures, non corrigés)
1. **Pergola du jardin** : ses feuilles sont des gemmes géantes à facettes, trop grosses.
2. **Fleurs** : elles ressemblent à des bâtonnets surmontés d'une boule ; vues de près, c'est pauvre.
3. **Grand arbre et bosquets** : couronnes en grosses boules low-poly. Le style tient de loin, mais on est loin des planches de référence.
4. **Habitants** : masque blanc uni et capuche simple, sans visage modelé (défaut hérité du Chapitre I).
5. **Vue aérienne** : le dessous du plateau montre des blocs de falaise en marches, et le rebord est mince.
6. **Toits** : sombres vus d'en haut, avec peu de détails (pas de tuiles modélisées).
7. **Quai** : encore un peu vide et sombre (pas de barques, peu de mobilier).
8. **Guirlandes** : les ampoules sont grosses et très lumineuses, elles dominent certaines vues.
9. **Intérieurs** : aucun. Les portes sont fermées et les commerces ne s'ouvrent pas.
10. **Son** : le quartier n'a pas d'ambiance sonore dédiée (aucun mixage de zone n'a été fait).
11. Les **répliques** des habitants sont originales mais **non validées** par l'auteur, donc hors canon.

## Limites réelles du studio constatées
- **Je juge l'art sur des captures**, avec mes propres yeux de modèle. Je repère les gros défauts (chevauchements, vides, éléments flottants), mais je suis moins sûr du goût, des proportions fines et de l'émotion. Un œil humain reste nécessaire.
- **Le rendu cloud est logiciel (SwiftShader)** : les images/s ne valent rien, seuls les compteurs (appels, triangles, programmes, mémoire) sont fiables.
- **Tout est procédural** : formes géométriques, aucune texture peinte ni sculpture. On obtient un style « maquette lumineuse » cohérent, pas le niveau de détail d'un artiste 3D.
- **Le nombre de cycles est limité par le temps de calcul** : une capture haute qualité prend environ 1 minute, une suite complète environ 3 minutes.

## Fichiers
- `src/worlds/district/` : `plan.js`, `build.js`, `District.js`
- `tests/browser/district.test.cjs`, intégré à `run-all.cjs`, plus le script `npm run test:district`
- `docs/captures/phase-04/` : plan, 2 vues générales, 3 rues, quai, place, pont, belvédère, jardin, 6 bâtiments
- AI_KNOWLEDGE : `STATUS`, `DECISIONS`, `ARCHITECTURE`, `PROCGEN`, `PIPELINE`, `PERFORMANCE`, `OWNERSHIP`
