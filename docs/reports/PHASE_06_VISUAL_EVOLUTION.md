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
| `node tests/browser/run-all.cjs` | studio 21/21 · audio 9/9 · export 5/5 · visuel 5/5 · quartier 14/14 · laboratoire 12/12 |
| `npm run test:lab -- --q=medium` et `--q=high` | 12/12 et 12/12 |
| `npm run procgen:export -- tree6-monumental tree6-willow tree6-crystal island6 arch6-temple arch6-pavilion arch6-observatory arch6-fantasy-house` | 8 exports valides (profils `procgen`/`prop`), rechargés dans GLTFLoader |

La suite `lab` contrôle :
1. **Chargement** : contrat de monde complet, 0 erreur.
2. **Déterminisme** : deux constructions donnent la même empreinte de géométrie.
3. **Contenu** : 7 bâtiments, au moins 25 arbres de 8 familles, 3 habitants et Kai, structure cosmique, cascade.
4. **Navigation** : la promenade complète à pied, sans mur ni chute (plus haute marche 0,23 m).
5. **Collisions** : chaque bâtiment, le puits et chaque habitant, approchés sous 8 angles, ne sont jamais traversés. Le temple n'est accessible que par sa porte.
6. **Chevauchements** : aucun arbre ni habitant dans un bâtiment ou sur un chemin.
7. **Intérieur** : on passe la porte et on marche sur le plancher.
8. **Zone D** : les habitants réagissent à moins de 5 m et répondent ; Kai parcourt ses 8 expressions.
9. **Préréglages** : luminance mesurée sur une rue éclairée et sur une vue ouverte, ni noire ni brûlée, la nuit la plus sombre.
10. **Budgets** de rendu sur 8 vues.
11. **Mémoire** : 3 reconstructions, compteurs stables.
12. **Aucune erreur** JavaScript ni de shader.

Exports des personnages : la gardienne et l'astronome sont exportés en glTF puis réimportés. On retrouve 22 os, 10 animations, 11 morphs faciaux et les parties lumineuses (3 maillages skinnés).

### Défauts trouvés par les tests et corrigés pendant la phase
- **Fuite mémoire** : chaque personnage détruit laissait sa texture d'os sur le GPU (+1 texture). Cela concernait aussi la couche de production des phases 03 à 05. `Character.dispose()` libère maintenant le squelette.
- **Normale extérieure inversée** des falaises fermées : vu de l'extérieur, le bord du monde montrait un trou entre la falaise et le dessous.
- **Nuit plus claire que le crépuscule** en vue ouverte. Corrigé ; c'est maintenant vérifié par le test.
- **Capuchon** qui cachait les yeux des masques v2.
- **Lanterne** fermée qui cachait sa flamme.
- **Temple** à 40 170 triangles pour un budget d'export de 40 000. Ramené à 32 346 en élargissant les rangs de tuiles.

## 5. Performance (mesurée, pas estimée)
Mesures sous SwiftShader (rendu logiciel, sans GPU), à 960×540. Les compteurs (appels, triangles, programmes, textures) sont déterministes. **Aucune image/s n'est donnée** : SwiftShader n'est pas représentatif, et aucune mesure n'a été faite sur téléphone.

| Profil | Appels max / budget | Triangles max / budget | Programmes | Textures | Construction (CPU du conteneur) |
|---|---|---|---|---|---|
| Basse | 79 / 260 | 451 k / 620 k | 45 | 26 | ~0,77 s |
| Moyenne | 82 / 300 | 605 k / 820 k | 48 | 34 | ~1,0 s |
| Haute | 86 / 320 | 662 k / 950 k | 48 | 34 | ~1,0 s |

- Triangles totaux de la scène (avant élimination hors champ) : 532 k en basse, 737 k en moyenne (contre 859 k avant l'allègement du LOD de la forêt), 864 k en haute.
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
- Le **sol** est uni entre les prairies : il n'y a ni petites pierres ni herbe rase continue.
- La **maison biscornue** a un toit encore simple.
- **L'intérieur** visitable est sombre (une seule lampe) ; la mezzanine n'est pas vérifiée par un test.
- **Personnages** :
  - les vêtements restent des volumes lisses ;
  - pas de tissu simulé ;
  - les mains sont des cylindres ;
  - le jardinier accroupi a une pose un peu raide.
- L'ancien look `keeper` (phase 03) garde son capuchon bas, qui couvre les yeux ; seuls les looks v2 ont le capuchon rejeté en arrière.
- Le **dessous de l'île** reste lisible comme une masse qui s'effile, désormais en grappe ; il n'y a pas encore d'érosion verticale fine.
- **Aucune mesure sur téléphone** (voir le protocole).

## 8. Notes internes (sur 10, justifiées par les captures et les tests)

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
