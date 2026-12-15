# Registre des décisions du projet

_Tenu selon l'article 6 de la constitution (`GOVERNANCE.md`), depuis le 11 décembre 2026._

## Règles du registre
- Une entrée par décision importante, avec les 7 champs de l'article 6.
- **On ne réécrit jamais une entrée.** Pour changer une décision, on ajoute une entrée qui la remplace, et on marque l'ancienne `Remplacée par D-xxx`. Le texte d'origine reste en place.
- Le journal court `DECISIONS.md` (9 au 11 décembre 2026) est conservé tel quel, comme historique. Les décisions qu'il contient sont reprises ci-dessous, en résumé, avec leur statut de validation.

## Statuts de validation
| Statut | Sens |
|---|---|
| **VALIDÉE** | L'auteur l'a approuvée explicitement. La preuve est citée |
| **DEMANDÉE** | Exécution directe d'une consigne écrite de l'auteur |
| **EN ATTENTE** | Proposée ou appliquée sur une branche ; pas encore jugée par l'auteur |
| **TECHNIQUE** | Décision réversible, sans effet sur la vision. Prise seule (article 7), documentée |
| **NON TRACÉE** | Antérieure au registre ; l'approbation de l'auteur n'a pas été consignée |
| **OUVERTE** | Question posée à l'auteur, sans réponse |

---

## Décisions ouvertes (attendent l'auteur)

### D-001 — Fusion des branches du studio dans `main`
- **Date :** question posée le 11/12/2026, en fin des phases 05 et 06.
- **Problème :** les phases 01 à 06 sont empilées sur des branches. `main`, donc l'APK publié, n'en contient rien.
- **Solutions étudiées :**
  1. Fusion de toute la pile par PR.
  2. Fusion phase par phase.
  3. Statu quo.
- **Solution choisie :** aucune. Fusionner publie l'APK : cela demande l'accord de l'auteur.
- **Justification :** article 7 (publication) ; règle 4 de `CLAUDE.md`.
- **Conséquences :** l'APK reste celui de la reconstruction du Chapitre I.
- **Statut :** OUVERTE.

### D-002 — Protection de la branche `main` sur GitHub
- **Date :** constatée inactive le 10/12/2026, puis encore le 11/12/2026 (`gh api …/branches/main/protection` → 404).
- **Problème :** rien n'empêche côté GitHub un push direct sur `main`. Seul le garde-fou local `.claude/hooks/guard.mjs` le bloque.
- **Solutions étudiées :**
  1. L'auteur active la protection dans les paramètres du dépôt.
  2. L'agent l'active lui-même. Impossible : le proxy cloud refuse l'écriture des paramètres (HTTP 403, 10/12/2026), et c'est une modification de paramètres GitHub, qui demande validation.
- **Solution choisie :** la 1, à faire par l'auteur (modèle : `tools/studio/main-protection.json`).
- **13/12/2026 :** l'auteur valide l'activation (« 3 oui »). Nouvel essai par `gh api -X PUT …/branches/main/protection` : refusé par le proxy (HTTP 403, « Write access to this GitHub API path is not permitted through this proxy »). L'activation doit donc être faite par l'auteur dans GitHub (procédure : `AI_KNOWLEDGE/PIPELINE.md`).
- **Statut :** VALIDÉE, NON APPLIQUÉE (bloquée par le proxy ; action de l'auteur).

### D-003 — Comment mesurer le laboratoire sur le Samsung S24
- **Date :** 11/12/2026.
- **Problème :** l'APK n'est construit que sur `main` (`android.yml`). On ne peut pas lui passer `?world=lab`. Aucune mesure d'images/s n'est donc possible aujourd'hui sur le téléphone.
- **Solutions étudiées :**
  1. APK de test construit depuis la branche : modification du workflow.
  2. Page web de la branche, par exemple GitHub Pages : modification des paramètres du dépôt.
  3. Fusion dans `main` : publication, prématurée.
- **Décision de l'auteur (13/12/2026) :** « Pas besoin d'APK de test, on reste sur l'APK officiel. »
  - Pas de voie 1 ni de voie 2.
  - Les mesures sur téléphone se feront sur l'APK officiel, donc sur ce qui sera fusionné dans `main`.
- **Conséquences :**
  - Le laboratoire `?world=lab` n'est pas atteignable depuis l'APK officiel ; sa compatibilité mobile reste **non vérifiée** (article 5).
  - La mesure sur S24 portera sur les éléments de la phase 06 une fois intégrés au jeu (D-004). Chaque intégration est d'abord gardée par les budgets de rendu des tests.
  - Si l'auteur veut un jour mesurer le labo lui-même dans l'APK, il faudra un accès en jeu (entrée de menu cachée). C'est une modification de gameplay et d'interface, qui demande sa validation.
- **Statut :** VALIDÉE.

### D-004 — Intégration des générateurs de la phase 06 dans le jeu
- **Date :** 11/12/2026.
- **Problème :** le prompt 06 prévoit l'intégration au Chapitre I et au quartier « après validation » du laboratoire.
- **Solutions étudiées :**
  1. Intégration par étapes, chacune sur sa branche : végétation dans le quartier, puis toits, puis eau, puis masques des habitants du Chapitre I. Les masques demandent de modifier `Inhabitant.js`, donc une validation, car c'est une modification importante des personnages.
  2. Tout d'un bloc.
- **Solution proposée :** la 1, après la validation du laboratoire par l'auteur et une mesure sur le S24 (D-003).
- **Décision de l'auteur (14/12/2026) :** « Oui » à l'intégration de ce que l'AD juge intégrable : B, E et l'extérieur de A.
  - Pour E : **crépuscule seulement**. Le Chapitre I garde son crépuscule et ses variations d'actes, et ne reçoit que le rendu du crépuscule du labo.
  - La mesure sur le S24 se fera sur l'APK officiel, après fusion (D-003).
- **Étape 1, faite sur `studio/phase-07-integration` :** arbres `TreeGenerator` et prairies dans le Chapitre I, aux 8 emplacements des anciens bosquets (`vegetation.js`). Smoke en qualité basse (v1) : moins d'appels et de triangles dans les 4 vues. *Correction QA : en v3, la vue du marché monte, de 232 à 234 appels en basse et de 269 à 277 en moyenne (89 % du budget), avec 4 programmes de plus.* Partie complète : OK.
  - Perte signalée : les feuillages cristallins aux spores lumineuses des anciens bosquets disparaissent, et l'ambiance devient plus naturelle, moins « magique ». Revue de l'AD demandée.
- **Revue AD de l'étape 1 :** 6,5/10, ACCEPTÉ avec réserves. La fusion est bloquée par 4 corrections : perles lumineuses, spores, grand arbre rose, biolum lisible.
- **Étape 1 v2 :** corrections 1 à 6 faites. Points lumineux par vue : 0,49 à 2,23 %, contre 0,03 à 0,27 % en v1 (objectif de l'AD : 0,5 %).
  - `npm test` : 33/33, smoke sans erreur ni dépassement.
  - Partie complète en qualité basse : EXIT 0, actes I à VI, fin « accept ».
  - Re-revue de l'AD demandée.
- **Étape 2, faite :** rendu crépuscule du labo.
  - Rebond violet `0x3a1f48`, appoint teal `0x5aa8c8` à 0,8.
  - Flaques chaudes `lightpool` sous les 20 lampadaires.
  - L'étalonnage par défaut était déjà celui du crépuscule du labo.
- **Revue AD de la forêt v2 :** 7/10. Les perles étaient trop grosses et en chapelets, les spores trop denses.
- **Forêt v3 :** perles petites, variées et irrégulières, à cœur lumineux ; spores proportionnées.
  - **Revue AD : ACCEPTÉ avec réserves, 7,5/10.** L'AD retire son seuil de 0,5 % de pixels lumineux, qui récompensait les grosses taches. Nouveau critère : à l'œil en 640×360, plus 1,5 fois les points lumineux de la version sans magie. Les 8 vues le tiennent.
  - Le nuage de points sur le petit arbre lointain est corrigé.
  - Le tronc du monumental n'est pas traité (non bloquant).
- **Étape 3, pilote de l'extérieur de A** (immeubles BuildingGenerator dans le quartier résidentiel) : **REFUSÉ en l'état, 5,5/10**.
  - Plus de structure, mais moins de lumière colorée.
  - Façades aveugles visibles depuis le jardin.
  - Vitrines mortes au rez-de-chaussée.
  - Jardinières en série.
  - **Solution :** le pilote est sorti sur la branche `studio/phase-07-rue`. `townhouse.js` et `docs/reports/phase-07/rue/` restent aussi sur la branche d'intégration, comme code mort non importé et absent de `game.js` (vérifié par la QA). Leur retrait avant fusion est soumis à l'auteur. Les rangées faites à la main sont restaurées.
  - Corrections demandées avant toute reprise :
    1. fenêtres sur toutes les faces visibles ;
    2. vitres de couleurs variées ;
    3. jardinières variées et lumineuses ;
    4. vitrines garnies ;
    5. vitres en dégradé.
  - Le marché reste fait à la main.
- **Statut :** VALIDÉE par l'auteur.
  - La branche d'intégration porte les étapes 1 (forêt) et 2 (crépuscule).
  - L'étape 3 est reportée sur `studio/phase-07-rue`. Ce report est une décision du Directeur sur l'avis de l'AD ; il reste à confirmer par l'auteur.
  - L'étape 2 n'a pas eu de revue AD propre : le changement est discret, et seules les captures de la forêt le montrent.
- **Verdict QA (15/12/2026) : PRÊT, sous conditions.**
  - La fusion emporte 45 commits (phases 01 à 07), 414 fichiers, en avance rapide.
  - `game.js` passe de 2,31 à 2,66 Mo.
  - Le risque pour l'APK est modéré et non mesuré : jamais testé dans une WebView, ni sur le S24.
  - Il n'existe aucun point de restauration : il faut taguer `main` (`57eb6a0`) avant la fusion, avec l'accord de l'auteur.
  - `main` n'est pas protégée.
  - Remarque non bloquante : les matériaux des perles et des spores ne sont pas libérés au `dispose` (même défaut que les anciens bosquets ; une destruction par session).

---

## Phase 06 — évolution visuelle (11/12/2026)

### D-010 — Laboratoire séparé `?world=lab`
- **Problème :** il faut faire évoluer toute la production visuelle sans risquer le Chapitre I.
- **Solutions étudiées :**
  1. Modifier directement les générateurs utilisés par le quartier.
  2. Nouveaux générateurs dans `src/procgen/evolution/`, validés dans un monde séparé.
- **Solution choisie :** la 2. Le Chapitre I, le quartier, `Kai.js` et `Inhabitant.js` ne sont pas modifiés.
- **Justification :** consigne du prompt 06 (« le laboratoire d'abord ; l'intégration ensuite, après validation ») ; décision de la phase 02 (pas d'intégration sans validation).
- **Conséquences :** l'APK et le jeu sont inchangés. Il existe deux familles de générateurs tant que l'intégration n'est pas faite.
- **Statut :** DEMANDÉE (prompt 06). Le résultat est EN ATTENTE de jugement par l'auteur.

### D-011 — Direction artistique des générateurs v2
Arbres ramifiés en 9 familles, flore à pétales, falaises stratifiées, île en grappe, toits en tuiles, maison biscornue, 4 préréglages de lumière.
- **Problème :** les défauts listés dans `docs/reports/PHASE_06_AUDIT.md`.
- **Solutions étudiées :**
  1. Assets importés : catalogue limité aux sources CC0 accessibles.
  2. Génération procédurale guidée par des règles artistiques.
- **Solution choisie :** la 2, dans la palette imposée par le prompt 06.
- **Conséquences :** le style reste cohérent et sans risque de licence. De près, les feuilles et les mains restent simples.
- **Statut :** EN ATTENTE. C'est une évolution majeure de l'apparence : l'auteur la juge sur les captures de `docs/reports/phase-06/apres/`.

### D-012 — Masques et costumes v2 des personnages de la couche de production
- **Problème :** il n'existait qu'une seule forme de masque (un ellipsoïde pâle).
- **Solution choisie :** `Wardrobe.js`, avec :
  - 4 formes, du relief, 5 motifs, des fissures dorées et un éclat lumineux ;
  - des décorations, des costumes et des accessoires ;
  - 3 nouveaux personnages de démonstration : gardienne des lampes, jardinier, astronome.

  Ils n'existent que dans le labo, avec des répliques non canoniques.
- **Conséquences :** le Chapitre I garde ses habitants actuels (`Inhabitant.js`).
- **Statut :** EN ATTENTE. C'est une modification importante de l'apparence des personnages (article 7).

### D-013 — Bras plus près du corps (`ARM_DOWN` 1,22 → 1,4 rad)
- **Problème :** les bras des personnages de la couche de production s'écartaient d'environ 45°, ce qui donnait une pose raide.
- **Conséquences :**
  - La référence visuelle `portrait-gardienne` a été régénérée (écart Δ 0,58, 0,65 % de pixels).
  - **Écart de procédure :** la décision « Tests qui mesurent » exige une revue de l'Art Director avant toute régénération. Elle n'a pas été faite au moment du changement ; elle a été demandée a posteriori le 11/12/2026.
- **Revue de l'Art Director (11/12/2026, a posteriori) :** ACCEPTÉ sur le fond. Environ 2 % des pixels changent, tous dans les épaules et les bras ; la silhouette est moins en « A », sans régression de visage ni de palette. Procédure jugée NON CONFORME ; cette revue vaut régularisation pour cette seule image.
- **Règle pour la suite :** aucune régénération de référence sans capture avant/après soumise à l'Art Director.
- **Statut :** TECHNIQUE (régularisée par l'AD). Reste à porter à la connaissance de l'auteur, puisque cela change la pose de tous les personnages de la couche de production.

### D-014 — Correction de la fuite de texture d'os (`Character.dispose`)
- **Problème :** chaque personnage détruit laissait une texture sur le GPU. Mesuré par la suite `lab` (+3 textures par reconstruction).
- **Solution choisie :** libérer le squelette dans `dispose()`.
- **Conséquences :** la mémoire est stable sur 3 reconstructions ; la correction profite aussi aux phases 03 à 05.
- **Statut :** TECHNIQUE.

### D-015 — Normale extérieure des falaises fermées
- **Problème :** les falaises d'un contour fermé étaient orientées vers l'intérieur, ce qui laissait un trou visible au bord du monde.
- **Solution choisie :** `side = signedArea > 0 ? 1 : -1`.
- **Statut :** TECHNIQUE.

### D-016 — Budgets de la suite `lab`
- **Première version :** 260 / 300 / 320 appels et 620 k / 820 k / 950 k triangles, présentés comme « environ 15 % au-dessus des mesures ».
- **Problème relevé par la revue QA :** c'était faux. La marge réelle était de ×3,3 sur les appels et de ×2 à ×2,8 sur les textures, ce qui ne détectait rien.
- **Solutions étudiées :**
  - garder les budgets en corrigeant seulement le commentaire ;
  - resserrer à environ 20 % au-dessus des mesures.
- **Solution choisie (C10) :** resserrer.
  - Basse : 96 appels, 560 k triangles, 52 programmes, 32 textures.
  - Moyenne : 100 appels, 740 k triangles, 54 programmes, 40 textures.
  - Haute : 104 appels, 800 k triangles, 54 programmes, 40 textures.
  - Toutes qualités : 400 géométries.
- **Conséquence :** la passe C10 a d'abord dépassé 790 k triangles en haute. Le coût a été réduit (couvert du sol allégé, galets à 80 triangles), sans élargir le budget. Mesures finales : 81/459 k, 84/641 k, 86/697 k.
- **Statut :** TECHNIQUE. Ces budgets ne remplacent pas une mesure sur téléphone (D-003).

### D-017 — Allègement du LOD de la forêt en qualité moyenne
- **Changement :** 859 k → 737 k triangles sur la scène.
- **Statut :** TECHNIQUE.

### D-018 — Revues indépendantes de la phase 06 (constitution, art. 8)
- **Date :** 11/12/2026.
- **Art Director :** 5,5/10 contre environ 7 en auto-évaluation.
  - A refusé (6), B accepté avec réserves (6,5), C refusé (4,5), D refusé (5), E accepté avec réserves (6,5), F refusé (5).
  - Défauts majeurs :
    - bord du monde « en pile de crêpes » ;
    - sol en dalle vide ;
    - cascade en rideau plat ;
    - rivière plus claire que le chemin, et chemin invisible la nuit ;
    - façade arrière aveugle et cella du temple en boîte.
- **QA :** BLOQUÉ pour la qualité des preuves, sans défaut de jeu observé.
  - Test Z/W du quartier instable en CI (2 échecs sur 3).
  - Tests du labo plus faibles que leur titre : intérieur, zone D, budgets, déterminisme.
  - Écarts entre le rapport et les mesures.
- **Solution choisie :** passe corrective C10 (D-019), puis nouvelle revue indépendante. Le rapport de phase est corrigé pour donner les notes de l'AD, pas seulement l'auto-évaluation.
- **Nouvelle revue après C10 (13/12/2026) :**
  - **QA : PRÊT.** Les 5 conditions sont levées ; 2 runs CI complets verts consécutifs (C10a, C10d) ; Chapitre I intact. 6 remarques non bloquantes.
  - **Art Director : 6/10** (contre 5,5). B et E restent acceptés avec réserves ; A, C, D et F restent refusés.
    - Bord du monde partiellement levé.
    - Sol non levé.
    - Cascade non levée.
    - Rivière partiellement levée : elle reste plus claire que le chemin (71 contre 58).
    - Façade et cella levées.
    - Nouveaux défauts introduits par C10 : galets presque blancs, liseré blanc des berges, bornes à pas fixe, dents de scie, couture sur les colonnes du temple.
    - L'AD ne voit pas sur les captures trois corrections annoncées : terre battue, écume en deux anneaux, taches de sol.
- **Revues v3 (après C11) et v4 (après C12) :** l'AD reste à 6/10.
  - v4 : E monte à 7, avec la nuit exclue et l'aube admise.
  - Régression de C12 : le chemin redevient illisible la nuit.
  - Écume et fins de chemin : partiellement levées.
  - Passe C13 sur ces 4 priorités (rapport §13).
- **Revue v5 (après C13) :** 4 priorités levées. E passe à 7,5, nuit comprise. Note globale de l'AD : 6/10.
  - Intégrable selon l'AD : B, E, l'extérieur de A, et des éléments isolés de C et F.
  - L'intégration reste soumise à la décision de l'auteur (D-004).
- **Statut :** TECHNIQUE (application de la constitution).

### D-019 — Passe corrective C10
- **Tests :**
  - Z/W déterministe : la touche est tenue jusqu'à 1 m parcouru.
  - Intérieur gravi jusqu'à la mezzanine.
  - Les 3 habitants testés : réaction sous 5 m, aucune au-delà, texte de la réplique.
  - Gestes de Kai vérifiés.
  - Nuit la plus sombre dans les 2 vues, préréglages distincts, transition progressive.
  - Budgets resserrés (D-016) ; déterminisme sans échantillonnage, monde chargé compris.
  - Tous les bâtiments testés en collision.
- **Défaut réel trouvé par les nouveaux tests :** le collider de l'observatoire n'était pas ajouté au monde, qui était donc traversable. Corrigé.
- **Visuel :**
  - falaise du bord en blocs, avec joints et strates qui plongent ;
  - dessous sans paliers, avec nervures verticales et 5 masses suspendues ;
  - sol à taches de palette, terre battue autour des chemins, couvert épars et galets ;
  - eau plus sombre que le chemin ;
  - bornes et halos lumineux le long des chemins, plus forts la nuit ;
  - fenêtres ambrées à meneaux (option `warm`, labo seulement : le Chapitre I ne change pas) ;
  - fenêtres arrière et latérales de la maison-intérieur ;
  - cascade en volume avec écume teintée ;
  - cella du temple articulée ;
  - toit de la maison biscornue entièrement tuilé.
- **Hors périmètre de C10, signalé :**
  - corps des personnages (cou, mains) ;
  - feuilles en quads ;
  - ruines encore « colonnes sur dalles » ;
  - pont au niveau de l'eau ;
  - aube hors palette ;
  - aberration chromatique ;
  - intérieur sombre ;
  - façade unie de la maison biscornue.
- **Statut :** TECHNIQUE (réversible). La validation artistique reste à l'AD (nouvelle revue), puis à l'auteur.

---

## Gouvernance

### D-020 — Adoption de la constitution du studio
- **Date :** 11/12/2026.
- **Problème :** il faut des règles permanentes d'autonomie, de qualité et de traçabilité.
- **Solution choisie :**
  - texte de l'auteur enregistré tel quel dans `AI_KNOWLEDGE/GOVERNANCE.md` ;
  - ce registre créé ;
  - premier contrôle indépendant (article 8), par le QA et l'Art Director, lancé sur la phase 06.
- **Contradiction relevée (article 2) :** l'article 6 demande `PROJECT_DECISIONS.md`, alors que `DECISIONS.md` existait déjà.
  - **Résolution proposée :** ce registre devient la référence ; `DECISIONS.md` reste l'historique et n'est plus complété.
- **Point qui demande l'auteur :** pour que chaque session et chaque agent lisent la constitution, il faudrait la citer dans `CLAUDE.md` et dans `.claude/agents/*.md`. Ces fichiers ne se modifient qu'avec l'accord de l'auteur (règle 7 de `CLAUDE.md`, `OWNERSHIP.md`).
- **Statut :** DEMANDÉE (enregistrement). La référence dans `CLAUDE.md` et dans les 9 fiches `.claude/agents/*.md` est VALIDÉE par l'auteur le 13/12/2026 (« 2 oui si c'est utile »), puis faite : une section « Constitution » dans `CLAUDE.md`, un encadré par agent.

---

## Décisions antérieures au registre (résumé de `DECISIONS.md`)

| Id | Date | Décision | Statut |
|---|---|---|---|
| D-100 | 09/12 | Rester sur Three.js r170, moteur maison, APK WebView | NON TRACÉE ; le prompt 06 la confirme (« ne remplace pas le moteur ») |
| D-101 | 09/12 | Bloom Kawase et mer radiale (correction d'artefacts) | TECHNIQUE |
| D-102 | 10/12 | Procédural d'abord ; imports CC0 / CC-BY seulement | NON TRACÉE ; conforme aux consignes de l'auteur sur les droits |
| D-103 | 10/12 | Studio d'agents, CLAUDE.md, CI, garde-fous | DEMANDÉE (phase 01) |
| D-104 | 10/12 | Budgets de rendu dans la CI | TECHNIQUE |
| D-105 | 10/12 | Générateurs dans `src/procgen/`, hors du jeu | DEMANDÉE (phase 02) |
| D-106 | 10/12 | Pipeline d'assets avec licences et empreintes | DEMANDÉE (phase 02) |
| D-107 | 10/12 | Environnement cloud dédié et ses hôtes réseau | VALIDÉE : approbation de l'auteur dans l'invite de l'outil d'environnement |
| D-108 | 11/12 | Couche de production par départements | DEMANDÉE (phase 03) |
| D-109 | 11/12 | Tests qui mesurent ; références régénérées seulement après revue de l'Art Director | TECHNIQUE ; non respectée une fois en phase 06 (voir D-013) |
| D-110 | 11/12 | Quartier de la Veille en monde séparé | DEMANDÉE (phase 04) |
| D-111 | 11/12 | Suites navigateur en CI | VALIDÉE : « fait les modifications qui te semblent nécessaires », en réponse à la question posée |
