# Phase 06 — Évolution visuelle absolue

_11 décembre 2026. Branche `studio/phase-06-visual-evolution`, au sommet de `studio/phase-05-consolidation`. Rien n'est fusionné dans `main` : l'APK publié est inchangé._

## En bref
- Un laboratoire jouable, **ABSOLUTE_VISUAL_EVOLUTION_LAB** : `index.html?world=lab`. C'est un plateau flottant unique où les zones A à F se succèdent sur une promenade.
- De nouveaux générateurs :
  - arbres ramifiés (9 familles) ;
  - flore à pétales et à lames ;
  - falaises stratifiées, île en grappe, cascade alimentée, rivière à berges ;
  - toits en tuiles, temple, pavillon, observatoire, maison biscornue, intérieur visitable ;
  - 4 préréglages de lumière, avec une lumière d'appoint contre le contre-jour ;
  - masques et costumes v2 des personnages.
- Tout est mesuré par une suite navigateur de 12 contrôles (`npm run test:lab`), qui passe en qualité basse, moyenne et haute.
- **Revues indépendantes** (constitution, art. 8) :
  - Art Director : **5,5/10**, contre environ 7 en auto-évaluation ; zones A, C, D et F refusées.
  - QA : **BLOQUÉ**, pour la qualité des preuves (test instable, assertions trop faibles), sans défaut de jeu observé.

  Une **passe corrective C10** a suivi (§10), puis une nouvelle revue (§11).
- **Rien n'est intégré au Chapitre I ni au quartier.** Le prompt demande cette intégration après validation du laboratoire : elle attend la décision de l'auteur.

## 1. Défauts de départ
Ils sont détaillés dans `PHASE_06_AUDIT.md`, avec les captures « avant » dans `phase-06/avant/`.

| Domaine | Défaut |
|---|---|
| Arbres | Couronnes en boules ; cyprès en bonhomme de neige |
| Buissons | Une icosphère |
| Fleurs | Gemmes sur des boules |
| Falaises | Mur circulaire à strates régulières |
| Îles | Cône sous un disque |
| Cascade | Plan unique, sans source |
| Rivière | Ruban plat |
| Toits | Un plan texturé |
| Lumière | Contre-jour noir |
| Masques | Ellipsoïde blanc unique |

## 2. Ce qui a changé

| Domaine | Après | Fichiers |
|---|---|---|
| Arbres | Ramification récursive (phyllotaxie), évasement des racines, rosettes de feuilles en bout de rameau, lianes du saule, cristaux, gousses lumineuses. 9 familles × variantes, instanciées ; LOD `lo` loin des chemins | `procgen/evolution/TreeGenerator.js` |
| Flore | Herbe en lames courbes, 5 espèces de fleurs à pétales, fougères, buissons de rameaux, champignons lumineux, bulbes, mousse, lianes et plantes pendantes. Prairies en grappes | `FloraGenerator.js` |
| Terrain | Sol continu à couleur par bruit, berges creusées, rochers fracturés instanciés | `LandformGenerator.js` |
| Falaises | Strates d'épaisseur variable, surplombs, fractures, cavités, mousse au sommet, rebords fleuris. Bord du plateau en falaise continue, prolongée par un dessous étagé avec racines | idem |
| Île flottante | Dessus naturel avec source, chenal et lèvre ; dessous en grappe (masse principale et 2 ou 3 lobes) ; racines, plantes pendantes, rochers suspendus | idem |
| Eau | Cascade alimentée par la source de l'île : filets balistiques, écume, brume, bassin. Rivière à berges. Seconde cascade au bord du monde. Matériaux `water6` (reflet de ciel de Fresnel, scintillement, écume de berge) et `cascade` | idem, `MaterialLibrary.js` |
| Architecture | Toits en rangs de tuiles creuses, faîtage, rives, gouttières, descentes, cheminées, lucarnes. Façades sur les 4 faces. Temple périptère, pavillon octogonal, observatoire, maison biscornue (tourelle, colombages, fenêtres sur toutes les faces, perron, lanterne). Intérieur visitable : porte réelle, plancher, mezzanine, bureau avec lettres, horloge arrêtée, étagères | `ArchitectureKit.js`, option `roofDetail` de `BuildingGenerator` |
| Lumière | 4 préréglages (`dawn`, `dusk`, `night`, `cosmic`) : ciel, hémisphère, soleil, **lumière d'appoint opposée au soleil**, brouillard, étalonnage, bloom, lampes, teinte de l'eau. Transition d'environ 2,5 s ; touches 1 à 4 | `Atmosphere.js` |
| Personnages | Masques v2 : 4 formes, relief (nez, arcades, pommettes, bouche), 5 motifs, fissures dorées lumineuses (kintsugi), anneaux lumineux autour des yeux, couronne, perles, fleur ou cornes. Costumes : manteau, ourlets à losanges, ceinture à pans. Accessoires : lanterne ouverte avec flamme, bâton à orbe, besace, livre. 3 nouvelles animations (`tend`, `gaze`, `sway`). Capuchon rejeté en arrière pour dégager le masque ; bras plus près du corps | `Wardrobe.js`, `CharacterFactory.js`, `AnimationLibrary.js` |
| Kai | Fichier **inchangé**. Dans le labo, un directeur le fait circuler entre 4 points ; il prend ses 8 expressions, fait ses 4 gestes, regarde les habitants puis le joueur. Aucune réplique canonique n'est touchée | `worlds/lab/ZoneD.js` |

## 3. Le laboratoire (`?world=lab`)

| Zone | Contenu |
|---|---|
| A | Rue pavée : maison, maison de ville, échoppe d'artisan (auvent, enseigne), tour, rotonde, maison visitable ; temple au bout ; lampadaires, jardinières |
| B | Forêt de Poisson (8 familles), jardin fleuri et pavillon, grand arbre monumental avec un cercle de champignons |
| C | Île flottante, source, cascade, bassin, rivière, pont de planches, cascade au bord du monde, ruines (colonnes, arche, tambours), mesa à strates, observatoire, structure cosmique animée |
| D | Place du village : puits, bancs, lampadaire, maison biscornue, Kai et 3 habitants (gardienne des lampes, jardinier, astronome) qui réagissent à l'approche et répondent à `E` |
| E | 4 préréglages : `&preset=…` ou touches 1 à 4 |
| F | Parcours `TOUR` de 40 étapes (396 m), à hauteur de joueur, qui passe dans l'intérieur |

Captures du jeu réel (Chromium, SwiftShader, qualité haute, 1280×720) : `phase-06/apres/`. Ce sont des images du moteur, sans retouche.
- `01` à `20` : les zones.
- `E-*` : les 4 préréglages sur la même vue.
- `glb-*` : planches des fichiers exportés puis rechargés.

## 4. Tests

| Commande | Résultat |
|---|---|
| `npm run check` | 33 réussis, 0 échec (dont le budget de 6 000 triangles par personnage) |
| `npm test` (check + build + smoke) | OK : 0 erreur, 0 budget dépassé sur le Chapitre I |
| `node tests/browser/run-all.cjs` | studio 21/21 · audio 9/9 · export 5/5 · visuel 5/5 · quartier 14/14 · laboratoire 12/12 (après C10, avec les tests renforcés) |
| `npm run test:lab -- --q=medium` et `--q=high` | 12/12 et 12/12 |
| `npm run procgen:export -- tree6-monumental tree6-willow tree6-crystal island6 arch6-temple arch6-pavilion arch6-observatory arch6-fantasy-house` | 8 exports valides (profils `procgen`/`prop`), rechargés dans GLTFLoader |

La suite `lab` contrôle, **après le renforcement C10 demandé par la QA** :
1. **Chargement** : contrat de monde complet, 0 erreur.
2. **Déterminisme** : toutes les positions et matrices d'instance entrent dans l'empreinte, sans échantillonnage. Elle est identique pour le monde chargé et pour 2 reconstructions.
3. **Contenu** : les 11 bâtiments nommés, dont temple, intérieur, pavillon, observatoire, maison biscornue et puits. Au moins 25 arbres de 8 familles, les groupes de zones, 3 habitants et Kai, la structure cosmique, la cascade.
4. **Navigation** : la promenade complète à pied, sans mur ni chute de plus de 3 m (plus haute marche 0,23 m).
5. **Collisions** : tous les bâtiments, le puits et les habitants, approchés sous 8 angles. Le temple et l'intérieur ne sont franchis qu'une fois, **par l'angle de leur porte**. Le pavillon, ouvert, est exclu : ses colonnes sont des obstacles.
6. **Chevauchements** : arbres, habitants et Kai, ni dans un bâtiment, ni dans un obstacle cylindrique, ni sur un chemin.
7. **Intérieur** : un marcheur entre par la porte, marche sur le plancher (au moins 0,15 m au-dessus du sol extérieur), gravit l'escalier et atteint la mezzanine (y = 2,81). Sous la mezzanine, on reste au plancher.
8. **Zone D** : pour chacun des 3 habitants, aucune réaction à 6,5 m, une réaction à 1,4 m, et **le texte** de sa réplique. Kai parcourt ses 8 expressions et ses 4 gestes.
9. **Préréglages** :
   - ni noir ni brûlé ;
   - la nuit est la plus sombre **dans les 2 vues** ;
   - les 4 ambiances diffèrent deux à deux d'au moins 3 niveaux ;
   - la transition est progressive : à mi-transition, la vue est entre les deux ambiances.
10. **Budgets** de rendu sur 8 vues, resserrés à environ 20 % au-dessus des mesures (§5).
11. **Mémoire** : 3 reconstructions, géométries et textures stables.
12. **Aucune erreur** JavaScript ni de shader.

Le test Z/W du quartier était **instable en CI** : 2 échecs sur 3 runs (0,47 m et 0,43 m pour un seuil de 0,5 m), parce qu'il dépendait d'une fenêtre d'horloge de 2,5 s. Le premier rapport ne le disait pas. La touche est maintenant tenue jusqu'à 1 m parcouru, avec 20 s au maximum.

Exports des personnages : la gardienne et l'astronome sont exportés en glTF puis réimportés. On retrouve 22 os, 10 animations, 11 morphs faciaux et les parties lumineuses (3 maillages skinnés).

### Défauts trouvés par les tests et corrigés pendant la phase
- **Fuite mémoire** : chaque personnage détruit laissait sa texture d'os sur le GPU (+1 texture). Cela concernait aussi la couche de production des phases 03 à 05. `Character.dispose()` libère maintenant le squelette.
- **Normale extérieure inversée** des falaises fermées : vu de l'extérieur, le bord du monde montrait un trou entre la falaise et le dessous.
- **Nuit plus claire que le crépuscule** en vue ouverte. Corrigé ; c'est maintenant vérifié par le test.
- **Capuchon** qui cachait les yeux des masques v2.
- **Lanterne** fermée qui cachait sa flamme.
- **Temple** à 40 170 triangles pour un budget d'export de 40 000. Ramené à 32 346 en élargissant les rangs de tuiles ; 33 710 après la cella articulée de C10.
- **Observatoire traversable** (trouvé en C10 par le test de collisions élargi) : son collider n'était pas ajouté au monde.
- **Référence `portrait-gardienne` régénérée sans revue préalable de l'Art Director**, à cause du changement des bras (`ARM_DOWN`). C'est un écart de procédure. L'AD l'a accepté a posteriori sur le fond (voir `AI_KNOWLEDGE/PROJECT_DECISIONS.md`, D-013).

## 5. Performance (mesurée, pas estimée)
Mesures sous SwiftShader (rendu logiciel, sans GPU), à 960×540. Les compteurs (appels, triangles, programmes, textures) sont déterministes. **Aucune image/s n'est donnée** : SwiftShader n'est pas représentatif, et aucune mesure n'a été faite sur téléphone.

| Profil | Appels max / budget | Triangles max / budget | Programmes | Textures | Construction (CPU du conteneur) |
|---|---|---|---|---|---|
| Basse | 81 / 96 | 459 k / 560 k | 45 | 26 | ~0,8 s |
| Moyenne | 84 / 100 | 641 k / 740 k | 48 | 34 | ~1,0 s |
| Haute | 86 / 104 | 697 k / 800 k | 48 | 34 | ~1,0 s |

Ces chiffres sont mesurés après C10. Les premiers budgets (260 à 320 appels, 620 k à 950 k triangles) étaient annoncés comme « environ 15 % au-dessus des mesures » : c'était faux. La marge était de ×3,3 sur les appels. Ils ont été resserrés. Pendant C10, la haute qualité a d'abord atteint 793 k : le coût a été réduit, le budget n'a pas été élargi.

- Triangles totaux de la scène, avant élimination hors champ et **avant C10** : 532 k en basse, 737 k en moyenne (contre 859 k avant l'allègement du LOD de la forêt), 864 k en haute. Ils n'ont pas été remesurés après C10 ; les budgets par vue ci-dessus le sont.
- Personnages (corps et visage) :
  - habitant ordinaire : 4 330 triangles ;
  - gardienne : 5 998, plus 664 de parties lumineuses ;
  - jardinier : 5 814 ;
  - astronome : 5 344, plus 832.
- Comparaison : les vues du Chapitre I sont à 506 à 678 k triangles et 98 à 232 appels en basse. Le labo est dans le même ordre de grandeur, avec **moins** d'appels.

## 6. Protocole de mesure sur Samsung S24 (à faire par l'auteur ; aucun chiffre n'est inventé ici)
1. **Préalable, qui demande la décision de l'auteur.** Aujourd'hui, l'APK n'est construit que sur `main` (`android.yml`), et l'APK ne permet pas de passer `?world=lab` dans une adresse. Deux voies :
   - un APK de test construit depuis la branche, ce qui suppose de modifier le workflow ;
   - une page web de la branche (GitHub Pages par exemple), ce qui suppose de modifier les paramètres du dépôt.

   Ces deux voies touchent la CI ou les paramètres de GitHub, donc elles ne sont pas faites sans accord.
2. Ouvrir `?world=lab&q=low`, puis `q=medium`, puis `q=high`.
3. Pour chaque profil, rester 30 s immobile sur 3 vues : la place centrale au départ, la rue A, la place D. Puis marcher la promenade jusqu'à l'île.
4. Mesurer les images/s avec `chrome://inspect` (Performance, depuis un PC), ou avec l'option développeur Android « Profil de rendu HWUI ». Noter la moyenne, le 1 % bas, la chauffe après 5 minutes et la durée de chargement jusqu'au contrôle.
5. Seuils :
   - 60 images/s visées en moyenne ;
   - 30 images/s au minimum en Basse ;
   - chargement sous 3 s.
6. Si un seuil n'est pas tenu, dans cet ordre :
   - forêt en `lo` partout ;
   - densité des prairies × 0,6 ;
   - tuiles `segs: 2` ;
   - masquage des personnages au-delà de 26 m.

   Les tests de budget restent la garde.

## 7. Limites honnêtes
- **Pas d'intégration** au Chapitre I ni au quartier. C'est l'étape suivante, à valider.
- Les **feuillages** sont des rosettes de quads pliés : de près, la feuille reste anguleuse.
- Le **sol** a maintenant des taches de couleur, de la terre battue et un couvert épars (C10). Il reste moins dense qu'une vraie prairie.
- La **maison biscornue** a son toit tuilé (C10), mais ses murs restent unis.
- **L'intérieur** visitable est sombre (une seule lampe). La mezzanine est maintenant atteinte par le test.
- **Personnages** :
  - les vêtements restent des volumes lisses ;
  - pas de tissu simulé ;
  - les mains sont des cylindres ;
  - le jardinier accroupi a une pose un peu raide.
- L'ancien look `keeper` (phase 03) garde son capuchon bas, qui couvre les yeux ; seuls les looks v2 ont le capuchon rejeté en arrière.
- Le **dessous de l'île** flottante (pas le plateau) reste une masse qui s'effile, en grappe.
- **Aucune mesure sur téléphone** (voir le protocole).

## 8. Notes : auto-évaluation et revue indépendante de l'Art Director (première version)
La première version de ce rapport ne donnait que l'auto-évaluation. La revue indépendante de l'Art Director, faite sur les captures `apres/`, est nettement plus sévère :

| Zone | Verdict AD | Note AD | Auto-évaluation |
|---|---|---|---|
| A — rue, toits, temple, intérieur | REFUSÉ | 6 | Architecture 7,5 |
| B — forêt, grand arbre, jardin | ACCEPTÉ avec réserves | 6,5 (flore 5) | Arbres 7 ; flore 6,5 |
| C — île, cascade, rivière, ruines, falaises, bord | REFUSÉ | 4,5 | Falaises 7 ; île et eau 6,5 |
| D — place, habitants, Kai, maison biscornue | REFUSÉ | 5 | Personnages 6,5 |
| E — 4 préréglages | ACCEPTÉ avec réserves | 6,5 | Lumière 7 |
| F — promenade et cohérence | REFUSÉ | 5 | Cohérence 7 |
| **Global** | | **5,5** | environ 7 |

Autres constats de l'AD :
- la capture `20-F-promenade` montrait en réalité la place D : la légende était trompeuse ;
- les captures « avant » viennent de la démo procédurale et les « après » du labo, donc avant et après ne montrent pas les mêmes vues. La comparaison n'est qu'indicative ; cette limite demeure.

L'ancienne grille d'auto-évaluation est conservée ci-dessous pour l'historique.

### 8 bis. Auto-évaluation initiale (sur 10)

| Domaine | Avant | Après | Pourquoi |
|---|---|---|---|
| Arbres | 3 | 7 | Ramification vraie et silhouettes distinctes par famille (`08`, `09`) ; feuilles encore anguleuses de près |
| Flore | 3 | 6,5 | Pétales, lames, fougères ; prairies encore clairsemées par endroits |
| Falaises et bord du monde | 3 | 7 | Strates irrégulières, surplombs, bord continu et dessous étagé (`14`, `15`) |
| Île et eau | 3 | 6,5 | Source, chenal, cascade alimentée, bassin, reflets (`11`, `12`) ; le dessous reste un peu conique de loin |
| Architecture | 5 | 7,5 | Tuiles, gouttières, 4 faces travaillées, 4 nouveaux styles, intérieur (`02` à `07`, `18`) |
| Lumière | 4 | 7 | Contre-jour lisible, 4 ambiances mesurées et distinctes (`E-planche`) |
| Personnages | 4 | 6,5 | Masques expressifs, accessoires lumineux (`17`) ; corps et mains encore simples |
| Cohérence d'ensemble | — | 7 | Un seul plateau, des chemins qui relient les zones, la palette tenue (`01`, `20`) |

## 10. Passe corrective C10 (après les revues)
Captures dans `docs/reports/phase-06/apres-v2/`. Ce sont les mêmes points de vue que `apres/`, plus 4 vraies vues de promenade, 2 vues de nuit, le bord ouest et le flanc du temple.

| Défaut signalé par l'AD | Ce qui a changé | Capture |
|---|---|---|
| Bord du monde en pile de crêpes | Falaise en blocs (joints, retraits, saillies), strates qui plongent, relief horizontal réduit, fractures verticales. Dessous sans paliers ni collerette, avec nervures verticales et 5 masses rocheuses suspendues | `15`, `23` |
| Sol en dalle vide | Taches violettes et teal ; terre battue autour des chemins, qui fond les fins de chemin dans l'herbe ; couvert épars et galets sur tout le plateau | `08`, `13`, `20-*` |
| Cascade en rideau plat | Filets en demi-tubes, voile arrière, écume en deux anneaux, brume plus large ; écume teintée par l'ambiance | `11`, `22` |
| Rivière plus claire que le chemin ; chemin invisible la nuit | Reflets plafonnés et ponctuels, écume de berge réduite ; pavé du chemin éclairci ; bornes lumineuses tous les 8 m, avec un halo au sol plus fort la nuit | `12`, `21`, `22` |
| Façade arrière aveugle | Fenêtres arrière et latérales de la maison-intérieur (dont celle de la mezzanine) | `04` |
| Cella du temple en boîte | Soubassement, bandeaux, pilastres à chapiteau, portail à double encadrement, corniche, clef, deux lanternes | `06`, `24` |
| Fenêtres blanc pur | Vitres ambrées avec meneau et traverse (option `warm`, labo seulement) | `02`, `03` |
| Toit de la maison biscornue | Le toit porteur passe sous les tuiles affaissées : tout le toit est tuilé | `18` |
| `20-F` montrait la place D | 4 vues prises sur le parcours F | `20-F-promenade-1` à `4` |

**Non traité dans C10**, et toujours vrai :
- corps des personnages (cou-cylindre, mains en moufles) ;
- feuilles en grands quads ;
- ruines « colonnes sur dalles » ;
- pont au niveau de l'eau ;
- aube hors palette ;
- aberration chromatique en basse qualité ;
- intérieur sombre et peu meublé ;
- mur uni de la maison biscornue ;
- la place D n'a ni pavage ni foule.

## 11. Deuxième revue indépendante (après C10), puis passe C11
**QA : PRÊT.**
- Les 5 conditions de levée sont remplies.
- 2 runs CI complets verts consécutifs depuis la correction du test Z/W.
- Chapitre I intact : aucun changement dans `threshold/`, `Kai.js`, `Inhabitant.js` ni `canon-lines.json`.
- Remarques non bloquantes :
  - seuil de 5 m encadré seulement par 1,4 m et 6,5 m ;
  - nuit en vue rue à peine plus sombre que le crépuscule ;
  - libellé « transition à 24 % » ambigu (c'est l'avancement du mélange, pas la luminance) ;
  - les triangles varient d'environ 1 % d'un run à l'autre ;
  - baisse de géométries 117 → 63 après la première reconstruction : non expliquée.

**Art Director : 6/10** (contre 5,5).

| Zone | Verdict | Note v1 → v2 |
|---|---|---|
| A | REFUSÉ (extérieur acceptable avec réserves, intérieur inchangé) | 6 → 6,5 |
| B | ACCEPTÉ avec réserves | 6,5 → 6,5 |
| C | REFUSÉ | 4,5 → 5 |
| D | REFUSÉ | 5 → 5 |
| E | ACCEPTÉ avec réserves | 6,5 → 6,5 |
| F | REFUSÉ | 5,5 |

L'AD a relevé des défauts **introduits par C10** :
- galets presque blancs ;
- liseré blanc des berges (« route avec marquage » la nuit) ;
- bornes à pas fixe ;
- dents de scie sur la falaise ;
- couture claire sur les colonnes du temple.

Il ne voyait pas sur les captures trois corrections annoncées en §10 : les taches de sol, la terre battue aux fins de chemin et l'écume au pied. **C'était exact.** Le code existait, mais le contraste était trop faible pour être visible : ces corrections étaient donc annoncées à tort.

**Passe C11** (captures `docs/reports/phase-06/apres-v3/`) :
- galets et pierres de bordure teintés comme les rochers violets, et moins nombreux ;
- berges en eau peu profonde, sans ligne blanche ;
- valeurs mesurées sur la vue 12 et sa version de nuit (luminance 0–255) :

  | Ambiance | Chemin | Rivière | Herbe |
  |---|---|---|---|
  | Crépuscule | 64 | 49 | 47 |
  | Nuit | 48 | 30 | 25 |

  De jour, le chemin est désormais la valeur la plus claire du sol. **De nuit, seulement dans les flaques des bornes** : entre deux bornes, il ne se distingue pas de l'herbe. La mesure de nuit ci-dessus a été prise dans une flaque, et l'affirmation « de jour comme de nuit » de la première version de cette section était trop large (correction de l'AD).
- bornes à pas variable, halos plus larges et plus forts la nuit ;
- taches de sol et terre battue nettement contrastées (visibles vue de dessus et au sol) ;
- écume du pied de cascade au-dessus de l'eau, cascade teintée et assombrie selon l'ambiance ;
- falaise : blocs moins saillants. L'AD ne voit **pas** la différence sur `15` et `23` : non levé.
- Budgets : basse 81 appels / 463 k triangles, haute 87 / 705 k. Labo 12/12.

**Toujours non traité :**
- couture des colonnes du temple ;
- corps des personnages ;
- feuilles ;
- ruines ;
- pont ;
- aube hors palette ;
- intérieur ;
- place D ;
- strates encore régulières sur la face du bord du monde.

## 12. Troisième revue de l'AD (après C11), puis passe C12
**AD : 6/10** (moyenne des zones 6,1).

| Zone | Verdict | Note v2 → v3 |
|---|---|---|
| A | REFUSÉ (extérieur accepté avec réserves) | 6,5 → 6,5 |
| B | ACCEPTÉ avec réserves | 6,5 → 7 |
| C | REFUSÉ | 5 → 5,5 |
| D | REFUSÉ | 5 → 5 |
| E | ACCEPTÉ avec réserves, aube exclue | 6,5 → 6,5 |
| F | REFUSÉ | 5,5 → 6 |

- **Levés par C11 :**
  - galets ;
  - liseré des berges ;
  - hiérarchie chemin, rivière et herbe de jour (82 / 64 / 65) ;
  - pas variable des bornes ;
  - cascade teintée ;
  - taches de sol vues de dessus.
- **Nouveaux défauts de C11 :**
  - halos trop larges : un voile beige hors palette, des bornes brûlées ;
  - écume plus brillante que la cascade la nuit (201 contre 154).

**Passe C12**, qui traite les 4 corrections peu coûteuses demandées par l'AD :
- **Halos :** petite flaque chaude dans la palette, presque éteinte à l'aube. Les lanternes des bornes sont moins brillantes.
- **Écume :** atténuée (201 → 160 la nuit). *Correction après la revue v4 : elle restait plus claire que la cascade la nuit (160 contre 109). L'affirmation « ramenée sous la cascade » n'était vraie qu'à l'aube.*
- **Nuit en rue :** lampes moins dominantes. Mesure : rue 55,4 de nuit contre 59,6 au crépuscule (64 contre 67 avant). En vue ouverte : 40,1 contre 76,3.
- **Aube :** rebond violet (#3F2F7B), saturation réduite. L'herbe n'est plus vert pré.
- **Fins de chemin :** arrondies par un disque pavé.
- **Tests :** `npm test` OK ; labo 12/12 en qualité basse et haute.
- **Revue de l'AD sur C12 :** voir §13.

**Chantiers lourds restants** (hors C12) :
- face du bord du monde encore en strates régulières ;
- plateau en disque avec de grands vides ;
- intérieur ;
- place D ;
- corps des personnages ;
- ruines et pont ;
- couture des colonnes du temple ;
- chemin entre deux bornes, la nuit.

## 13. Quatrième revue de l'AD (après C12), puis passe C13
**AD : 6/10** (moyenne des zones 6,2). E passe de 6,5 à 7 ; les autres notes sont inchangées.

| Zone | Verdict |
|---|---|
| A | REFUSÉ (extérieur accepté avec réserves) |
| B | ACCEPTÉ avec réserves (pas de borne près de la caméra) |
| C, D, F | REFUSÉ |
| E | ACCEPTÉ avec réserves ; nuit exclue (aube admise) |

**Levés :**
- halos ;
- aube (herbe teal, falaise rose-magenta).

**Partiellement levés :**
- écume ;
- fins de chemin : une fin restait en trapèze en `20-F-4`.

**Régression introduite par C12 :** le chemin était redevenu illisible la nuit. En réduisant les flaques des bornes, C12 avait retiré la seule chose qui le rendait visible (54 → 35 dans l'ancienne flaque, rivière 34, herbe 29). Le §12 présentait ce point comme « restant », à tort.

**Passe C13**, qui traite les quatre priorités de l'AD :

| Priorité | Correction | Mesure |
|---|---|---|
| 1. Pavé lisible la nuit sans compter sur les bornes | Un « clair de lune » sur le pavé : une part de sa propre couleur, bleuie, reste visible quand la scène est sombre. Réglé par le préréglage : 0 à l'aube, 0,08 la nuit. Matériau `cobble`, uniforme à 0 par défaut : le Chapitre I ne change pas. | Visible sur `apres-c13/21-nuit-chemin-pont.jpg`. Pas de mesure isolée du pavé. |
| 2. Écume sous la cascade, sans couronne | L'écume n'est plus émissive. Matériau éclairé : elle suit l'ambiance, et la nuit l'amplifiait jusque-là (lueur du monde × 1,15). Monticules bas, irréguliers et à plusieurs lobes. | Écume sombre de nuit, blanche à l'aube. |
| 3. Fin de chemin en `20-F-4` | Le disque d'extrémité suit le terrain sommet par sommet. Le disque plat de C12 s'enfonçait dans la pente. | Contrôlé sur `20-F-4`. |
| 4. Capture de la rue de nuit | Nuit assombrie : ambiance 0,42, lune 0,4, remplissage 0,3, lueur 0,95, halo de lune réduit (iris 0,1). Les lampes et les fenêtres ne changent pas. | Rue, image entière : 59,0 de nuit contre 70,4 au crépuscule (−16 %). Sol de la rue : 67,6 contre 94,4 (−28 %). Vue ouverte : 37,4. |

**Limite.** Dans la vue de rue, le ciel de nuit (79) est plus clair qu'au crépuscule (71). La nébuleuse vient du ciel partagé avec le Chapitre I (`Sky.js`), que je n'ai pas modifié.

**Tests :**
- `npm test` : 33 réussis sur 33, smoke à 0 erreur ;
- labo : 12/12 en qualité basse (82 appels / 465 k triangles) et haute (88 / 706 k) ;
- suites `visual`, `export`, `district` : 5/5, 5/5, 14/14.

**Méthode de mesure :** moyenne de la luminance (niveaux de gris PIL, mode « L », de 0 à 255) sur la capture `lview` en qualité haute.
- Sol de la rue : tiers inférieur de l'image, moitié centrale en largeur.
- L'AD mesure avec sa propre méthode. Ses valeurs absolues diffèrent (57,4 / 67,0), mais les écarts relatifs concordent (−14 % contre −16 % ; sol −28 %).

**« Le Chapitre I ne change pas » :** *correction (phase 07).* J'avais écrit que la suite `visual` le vérifiait : c'est faux. Elle ne rend que le bac à sable du studio, jamais le Chapitre I. Ce qui le soutient réellement :
- l'uniforme `uPave` vaut 0 par défaut ;
- le Chapitre I a ses propres matériaux (`threshold/materials.js`) ;
- la smoke du Chapitre I passe, mais elle ne compare pas d'images.

Ce n'est donc pas une preuve par l'image.

### Cinquième revue de l'AD (après C13)
**Note globale : 6/10** (moyenne des zones 6,25). E passe de 7 à 7,5 et devient « ACCEPTÉ avec réserves, nuit comprise ». Les autres notes sont inchangées : A 6,5, B 7, C 5,5, D 5, F 6.

**Les 4 priorités :**
- Écume : levé. 160 → 81, contre 135 pour la cascade. Réserve : les monticules évoquent des galets.
- Fin de chemin : levé.
- Rue de nuit : levé avec réserve, à cause du ciel plus clair et de l'anneau visible en `23`. Le halo de lune « réduit » n'est pas visible.
- Pavé de nuit : levé en `21` (environ 40 contre 29 pour l'herbe), partiel au loin en `22`.

**Intégrable au Chapitre I selon l'AD :**
- B ;
- E avec ses 4 préréglages ;
- l'extérieur de A ;
- des éléments isolés de C et F.

C, D et F ne le sont pas en tant que zones.

**Réserves avant intégration :**
- vérification sur le S24 (qualité basse) ;
- ciel de nuit de `Sky.js`, chantier séparé à valider, car le fichier est partagé avec le Chapitre I ;
- chemin lointain en vue ouverte.


## 9. Recommandations
1. **Mesurer sur le S24** avec le protocole du §6, avant toute intégration. Il faut d'abord choisir la voie de l'étape 1 : un APK de test ou une page web.
2. Si l'auteur valide le laboratoire, **intégrer par étapes**, chacune sur sa branche avec ses tests :
   - les arbres et la flore dans le quartier ;
   - puis les toits ;
   - puis l'eau ;
   - puis les masques v2 pour les habitants du Chapitre I. Cela demandera de toucher `Inhabitant.js`, donc une validation.
3. Ajouter un compteur d'images en jeu (`?debug=fps`) pour que l'auteur mesure seul.
4. Une passe « détail de près » : feuilles découpées, pierres au sol, mains à doigts.
5. Activer la protection de `main` sur GitHub : elle est toujours inactive.
