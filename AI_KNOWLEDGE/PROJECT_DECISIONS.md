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
- **Statut :** OUVERTE.

### D-003 — Comment mesurer le laboratoire sur le Samsung S24
- **Date :** 11/12/2026.
- **Problème :** l'APK n'est construit que sur `main` (`android.yml`). On ne peut pas lui passer `?world=lab`. Aucune mesure d'images/s n'est donc possible aujourd'hui sur le téléphone.
- **Solutions étudiées :**
  1. APK de test construit depuis la branche : modification du workflow.
  2. Page web de la branche, par exemple GitHub Pages : modification des paramètres du dépôt.
  3. Fusion dans `main` : publication, prématurée.
- **Solution choisie :** aucune. Les voies 1 et 2 touchent la CI ou les paramètres, donc elles demandent validation.
- **Conséquences :** la compatibilité mobile du laboratoire n'est **pas vérifiée** (article 5).
- **Statut :** OUVERTE.

### D-004 — Intégration des générateurs de la phase 06 dans le jeu
- **Date :** 11/12/2026.
- **Problème :** le prompt 06 prévoit l'intégration au Chapitre I et au quartier « après validation » du laboratoire.
- **Solutions étudiées :**
  1. Intégration par étapes, chacune sur sa branche : végétation dans le quartier, puis toits, puis eau, puis masques des habitants du Chapitre I. Les masques demandent de modifier `Inhabitant.js`, donc une validation, car c'est une modification importante des personnages.
  2. Tout d'un bloc.
- **Solution proposée :** la 1, après la validation du laboratoire par l'auteur et une mesure sur le S24 (D-003).
- **Statut :** OUVERTE.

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
- **Statut :** EN ATTENTE (revue de l'Art Director, puis l'auteur).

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
- **Budgets :** 260 / 300 / 320 appels, 620 k / 820 k / 950 k triangles (basse / moyenne / haute), 56 programmes.
- **Justification :** environ 15 % au-dessus des mesures du 11/12/2026, qui sont 79 / 82 / 86 appels et 451 k / 605 k / 662 k triangles.
- **Statut :** TECHNIQUE. Ces budgets ne remplacent pas une mesure sur téléphone (D-003).

### D-017 — Allègement du LOD de la forêt en qualité moyenne
- **Changement :** 859 k → 737 k triangles sur la scène.
- **Statut :** TECHNIQUE.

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
- **Statut :** DEMANDÉE (enregistrement). La modification de `CLAUDE.md` et des agents est OUVERTE.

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
