# THE ABSENCE OF EVERYTHING — Rapport global et visuel

_État du jeu au 11 décembre 2026. Document de synthèse rédigé par ABSOLUTE STUDIO AI (Claude Code) pour être lu par une autre IA (ChatGPT) ou par un relecteur humain. Toutes les images sont des captures du jeu réel, rendues dans le navigateur par le moteur du jeu._

---

## 0. À l'attention de l'IA qui lit ce document

Ce document décrit **tout le projet** : vision, contenu jouable, mécaniques, personnages, direction artistique, technique, méthode de production et défauts connus. Il est volontairement honnête : ce qui n'est pas fait ou pas mesuré est signalé comme tel.

Contexte de l'auteur :
- il écrit en français et travaille surtout depuis un téléphone (Samsung S24) ;
- le jeu est produit par des agents IA dans des sessions cloud ;
- aucune étape ne doit exiger d'installer un logiciel sur un PC (ni Blender, ni Android Studio).

Les retours les plus utiles sont listés au chapitre 12.

**Règles à respecter dans toute proposition :**
- les répliques canoniques citées ici ne se reformulent jamais ;
- pas de combat, pas d'inventaire ;
- le jeu ne tranche jamais la question métaphysique ;
- aucune recréation d'un jeu existant.

---

## 1. Le jeu en une page

| | |
|---|---|
| **Titre** | THE ABSENCE OF EVERYTHING |
| **Genre** | Jeu contemplatif et narratif à la première personne, en 3D |
| **Sujet** | La mort et le néant. Question du Chapitre I : « Et si rien n'attendait après la mort ? » |
| **Principe** | Chaque monde **retire** quelque chose (couleurs, sons, repères, interface, puis contrôle). Le jeu va du plein au vide. |
| **Verbes** | Marcher, **regarder** (5 niveaux), **fermer les yeux**, **ne rien faire**. Pas de combat, pas d'inventaire, pas de quête secondaire. |
| **Plateformes** | Navigateur (PC, mobile) et **APK Android** (WebView), construit automatiquement par la CI |
| **Technique** | Moteur maison sur **Three.js r170**, empaquetage esbuild, audio 100 % procédural (Web Audio), aucune dépendance lourde |
| **Contenu jouable** | Chapitre I « Le Seuil » (6 actes, environ 25 min, 2 fins) · Monde II « La Création » (prologue) · ancien Monde I « L'Éveil » · Quartier de la Veille (démonstrateur de production, phase 04) |
| **Code** | environ 13 700 lignes de JavaScript dans `src/`, plus les outils et les tests |
| **Équipe** | un auteur humain et un studio d'agents IA : un directeur technique et 9 spécialistes (direction artistique, environnement, level design, 3D, gameplay, narration, audio, optimisation, QA) |

![Écran titre](captures/global/00-titre.jpg)

---

## 2. Vision et structure en six mondes

Le jeu apprend au joueur, doucement, **à accepter qu'il n'y ait rien à faire**. Le troisième verbe, « ne rien faire », est le cœur du jeu. Il est enseigné dès le début et devient la seule action possible dans le dernier monde.

| Monde | Nom | Variation des verbes | État |
|---|---|---|---|
| I | **Le Seuil** (Chapitre I) | regarder, fermer les yeux, rester immobile | **jouable, environ 25 min** |
| II | **La Création** | regarder fige la matière | prologue jouable |
| III | Les Dieux | l'immobilité devient prière ; le dieu qui apparaît dépend des choix du joueur | conçu, non produit |
| IV | La Mémoire | revisiter un souvenir l'abîme ; revenir en arrière coûte | conçu, non produit |
| V | Le Temps | on n'avance que pendant que le monde se détruit (boucle de 90 s) | conçu, non produit |
| VI | Le Néant | plus de verbe du tout : couleur, son, interface, caméra puis touches disparaissent | conçu, non produit |

Règles d'écriture :
- pas de réponse métaphysique définitive ;
- l'humour désamorce, il ne se moque jamais ;
- chaque choix de dialogue propose aussi **le silence**, qui a ses propres réponses ;
- une réplique fait au plus 170 caractères (deux lignes de sous-titre sur téléphone).

---

## 3. Direction artistique

**Principes** :
- la lumière vient **de l'intérieur des choses** (émission, bioluminescence) ;
- le décor réagit au joueur (il respire, se rassemble, se déforme) ;
- le style est psychédélique mais jamais illisible : des noirs profonds et une composition simple ;
- **aucune interface permanente**.

**Palette** (relevée sur les planches de l'auteur) :

| Couleur | Hex |
|---|---|
| Bleu nuit | `#223A5A` |
| Sarcelle | `#0B8FA3` |
| Indigo | `#3F2F7B` |
| Magenta-violet | `#AF3DB6` |
| Pêche-or | `#F0A56F` |

Le chaud (lanternes, fenêtres) équilibre le violet et rend les lieux habités.

Les **planches de concept de l'auteur** font foi pour l'art :

![Planche de l'auteur : la Ville du Seuil](references/01-ville-du-seuil.png)

![Planche de l'auteur : direction artistique](references/04-direction-artistique.png)

---

## 4. Chapitre I — « Le Seuil » (jouable de bout en bout)

Le joueur se réveille sur un rivage, au pied de la **Ville du Seuil**, une ville où vivent ceux qui sont morts. Il y est accompagné de **Kai**, un petit robot qui voit la mort comme une panne à réparer. Les habitants de la ville ont oublié leur nom, classent ce que les morts laissent derrière eux et regardent des étoiles déjà éteintes. Au fil des actes, la ville perd sa réalité. Une **Entité** pose enfin les questions, sans y répondre, et le joueur choisit : **accepter le néant ou continuer à chercher**.

| Acte | Lieu | Ce qui se passe |
|---|---|---|
| I. L'Éveil | Rivage, escalier de la falaise | Réveil (paupières), premier dialogue avec Kai, apprentissage du regard (la stèle) |
| II. La Ville | Marché, place, quartier résidentiel, place haute, jardin | Rencontres de l'Archiviste, du Veilleur et de l'Enfant du Seuil ; une porte qui n'existe que les yeux fermés ; la silhouette d'Elias |
| III. Les Souvenirs | Temple de la Mémoire | Statue, trois éclats à rassembler, structures de lumière, oculus ; Kai doute de ses propres souvenirs |
| IV. Le Miroir | Toute la ville | L'architecture se déforme, le ciel s'approche, les habitants s'effacent ; un pont invisible apparaît les yeux fermés |
| V. La Conversation | Observatoire | Regarder à travers la sphère armillaire change la perception ; l'Entité interroge sur la peur, les croyances, la mémoire |
| VI. Le Choix | Portail | Trois étoiles à aligner ; fin A (accepter) ou fin B (chercher) ; phrase finale ; ouverture vers La Création |

Le chapitre est vérifié par un **test automatisé qui joue la partie entière** avec les vrais systèmes (`node tools/shoot.cjs story`) : regard, yeux fermés au clavier, dialogues. Les captures ci-dessous viennent de cette partie automatique, en qualité haute. Elles montrent donc l'interface réelle (objectif en haut à gauche, sous-titres, invites).

### 4.1 Le parcours, acte par acte

![Acte I — réveil sur le rivage ; Kai flotte près de l'escalier qui monte vers la ville](captures/global/s01-eveil.jpg)

![Acte I — le premier regard prolongé : la stèle, avec une phrase « écrite à l'intérieur des paupières »](captures/global/s02-stele.jpg)

![Acte II — arrivée dans la ville : marché, habitants masqués, guirlandes](captures/global/s03-ville.jpg)

![Acte II — l'Enfant du Seuil, qui enseigne la porte cachée](captures/global/s05-enfant.jpg)

![Acte II — la porte de la maison vide, ouverte en fermant les yeux](captures/global/s06-porte.jpg)

![Acte III — le Temple de la Mémoire](captures/global/s07-temple.jpg)

![Acte III — la statue : un regard prolongé fait apparaître un texte « écrit à l'intérieur des paupières »](captures/global/s08-statue.jpg)

![Acte III — le premier souvenir, reconstruit à partir des trois éclats](captures/global/s09-souvenir.jpg)

![Acte III — les structures de lumière révélées les yeux fermés, et le souvenir du banc ; Kai à droite](captures/global/s10-structures.jpg)

![Acte IV — le Miroir : Kai, dans la salle du temple, au moment de son aveu](captures/global/s11-miroir.jpg)

![Acte IV — la place vue depuis le belvédère nord, où le pont invisible apparaît les yeux fermés](captures/global/s12-pont.jpg)

![Acte V — la sphère armillaire de l'observatoire : regarder à travers elle révèle l'Entité](captures/global/s13-entite.jpg)

![Acte VI — le portail, ouvert par l'alignement des trois étoiles](captures/global/s14-portail.jpg)

![Fin du chapitre : la phrase finale](captures/global/s15-fin.jpg)

### 4.2 La Ville du Seuil (tour des lieux)

![La place centrale, la fontaine et le grand arbre ; Kai (robot à écharpe rouge) à droite](captures/global/c-place.jpg)

![Le marché](captures/global/c-marche.jpg)

![Le temple vu de la place](captures/global/c-temple.jpg)

![La place haute](captures/global/c-place-haute.jpg)

![Le quartier résidentiel](captures/global/c-quartier.jpg)

![Le rivage](captures/global/c-rivage.jpg)

![L'observatoire](captures/global/c-observatoire.jpg)

---

## 5. Mécaniques

**Regarder (5 niveaux).** On vise un élément au centre de l'écran : un anneau discret se remplit, l'objet s'éclaire et un carillon sonne à l'alignement. Les murs bloquent le regard.

| Niveau | Rôle | Exemples |
|---|---|---|
| 1 | Observer | colonne, fontaine, arbre, étals |
| 2 | Révélation prolongée | stèle, dessin de la maison vide, visage de la statue |
| 3 | Reconstruction | trois éclats qui forment un souvenir ; l'oculus |
| 4 | Déclencher un événement | les trois étoiles ouvrent le portail |
| 5 | Changer la perception | regarder à travers la sphère armillaire : le monde bascule, l'Entité devient visible |

**Fermer les yeux** (maintenir F, Espace ou clic droit ; bouton tactile sur mobile) :
- la vision s'éteint, les sons passent au premier plan ;
- à la réouverture, au bon endroit, le monde a changé : porte invisible, silhouette d'Elias, structures du temple, pont invisible, intérieur de Kai ;
- pas de flash, pas de caméra imposée.

**Ne rien faire.** L'immobilité est mesurée en continu : vitesse inférieure à 0,08 m/s et presque aucun mouvement de regard. Rester immobile rassemble le monde : les étoiles deviennent plus vives, un chœur monte, l'Iris s'ouvre et l'escalier de pierres apparaît (ancien Monde I) ou le silence répond (Quartier de la Veille).

**Dialogues** :
- choix toujours accompagnés d'un silence possible, conditions, drapeaux ;
- pendant une conversation, le regard est guidé en douceur vers celui qui parle, mais le joueur garde le contrôle ;
- sous-titres lisibles sur téléphone.

**Sauvegarde** : 6 points de contrôle (un par acte), avec les choix. L'écran titre propose « Continuer ».

**Commandes mobiles** : stick, regard au doigt, bouton « yeux », bouton d'action contextuel, choix au toucher.

---

## 6. Personnages

- **Kai.** Robot flottant : coque émaillée usée, écran-visage, yeux cyan, écharpe rouge.
  - Il a 8 expressions dessinées en shader.
  - Il suit le joueur sans téléportation visible et parle spontanément ; il peut se tromper.
  - Son arc : de « la mort est un défaut de conception » à **« La valeur d'une vie ne dépend pas de sa longueur. »**
- **L'Archiviste** : elle classe ce que les morts laissent. Humour sec. Elle a oublié son nom (« à la lettre E »).
- **Le Veilleur** : il regarde des étoiles déjà éteintes. Mélancolie calme.
- **L'Enfant du Seuil** : franc ; il voit ce que les adultes ne voient plus.
- **La Marchande de lueurs, l'Horloger** : couleur locale.
- **L'Entité** : « ce qui reste quand on a enlevé tout ce qu'on croyait savoir ». Elle n'est pas un dieu ; elle pose des questions.
- **Elias** : la silhouette d'un souvenir, l'absent dont tout le monde parle.
- **28 habitants** : robes, capuches, masques de céramique éclairés de l'intérieur. Ils ont des routines, conversent par paires, réagissent au joueur et s'effacent à l'acte IV.

![Les expressions de Kai](captures/apres-13-kai-expressions.jpg)

Quelques répliques canoniques, à ne jamais reformuler :
- « Tu es réveillé. »
- Kai : « Si mes souvenirs sont fabriqués... est-ce que ce que je ressens est faux ? »
- L'Entité : « Pourquoi crois-tu qu'il doit exister quelque chose après la mort ? »
- Phrase finale : « Peut-être que la question n'était pas de savoir ce qui nous attend après la mort... mais ce que nous faisons du temps pendant lequel nous existons. »

---

## 7. Monde II — La Création (prologue)

Rien, puis un point. S'en approcher déclenche le premier événement : une explosion de 120 000 particules. Une galaxie à trois bras se forme alors sous le joueur, qui flotte. La mécanique à venir pour ce monde : **ce qu'on regarde se condense, ce qu'on quitte des yeux redevient gaz**.

![Le point dans le vide](captures/global/cr-point.jpg)

![Le premier événement](captures/global/cr-bang.jpg)

![La galaxie qui se forme sous le joueur](captures/global/cr-galaxie.jpg)

![La galaxie vue de loin](captures/global/cr-galaxie-loin.jpg)

---

## 8. Quartier de la Veille — démonstrateur de production (phase 04)

Ce quartier complet de la Ville du Seuil a été conçu, construit, testé et corrigé par le studio IA, **entièrement par génération procédurale** dans le moteur. Il comprend :
- une place, 6 bâtiments de styles différents, 16 maisons dont 9 commerces ;
- une rue principale et deux ruelles ;
- un jardin, un canal avec quai et barques, un pont ;
- un belvédère de contemplation ;
- 18 habitants.

Il sert de **référence de qualité et de méthode** pour les futures dimensions. Il est hors du parcours du Chapitre I et s'ouvre par `?world=quartier`.

Un test automatique de 14 contrôles le parcourt **à pied** avec le vrai contrôleur du joueur (209 m, toutes les zones). Il vérifie aussi les collisions, l'absence de chevauchements, les budgets de rendu par vue et l'absence de fuite mémoire.

![Plan du quartier, tracé à partir des données réellement construites](captures/phase-04/00-plan.png)

![Vue générale : le plateau flottant](captures/phase-04/01-vue-generale.jpg)

![La rue des Veilleurs](captures/phase-04/03-rue-des-veilleurs.jpg)

![La place, le grand arbre, la rotonde](captures/phase-04/04-place.jpg)

![La Rotonde des Échos](captures/phase-04/12-rotonde-des-echos.jpg)

![Le jardin clos](captures/global/q-jardin.jpg)

![Le quai : bancs face au canal, lampadaires, parapets (les barques, sombres, restent peu lisibles de nuit)](captures/global/q-quai.jpg)

![Le belvédère du Silence (zone de contemplation)](captures/phase-04/09-belvedere.jpg)

---

## 9. Outils de production du studio (hors jeu)

**Générateurs procéduraux** (`src/procgen/`, phase 02) :
- bâtiments (6 styles, proportions bornées), rues, terrain, falaises, végétation (forêts, jardins à la française) ;
- ponts, mobilier, éclairage, ciel, rivières, cascades, ruines, îles flottantes ;
- export en `.glb` ;
- import d'assets avec contrôle de licence.

**Couche de production** (`src/production/`, phase 03) :
- cartes et collisions ;
- personnages : squelette de 22 os aux noms Mixamo, 7 animations, 11 expressions faciales, navigation A* ;
- énigmes, graphes de dialogue, audio spatial et musique adaptative ;
- effets (dissolution, particules, perception), moniteur de performance.

Cette couche n'est pas encore branchée dans le Chapitre I.

![Démo procédurale : la rue](captures/phase-02/street-overview.jpg)

![Démo procédurale : la nature](captures/phase-02/nature-overview.jpg)

![Couche de production : bac à sable (planche)](captures/phase-03/00-planche.jpg)

---

## 10. Architecture technique

```
src/main.js            boucle, menus, choix du monde (?world=…)
src/core/              moteur de jeu (joueur, entrées, temps)
src/render/            Engine (post-traitement, bloom à double filtre, god rays, qualité adaptative)
src/systems/           dialogue, regard, yeux fermés, sauvegarde
src/actors/            Kai, habitants
src/audio/             audio 100 % procédural (Web Audio, HRTF)
src/worlds/threshold/  Chapitre I
src/worlds/creation/   Monde II
src/worlds/awakening/  ancien Monde I (modules réutilisés)
src/worlds/district/   Quartier de la Veille
src/procgen/           générateurs procéduraux
src/production/        couche de production (non branchée)
```

Contrat commun à tous les mondes : `build`, `start`, `update`, `groundHeight`, `collide`, `interact`, `dispose`.

- **Qualité** : profils `low` / `medium` / `high`, avec ajustement automatique après quelques secondes.
- **APK** : coque Android WebView, construite par GitHub Actions à chaque arrivée sur `main`.

**Performances mesurées** (rendu logiciel SwiftShader : ce sont des compteurs, pas des images/s) :

| Scène | Appels de rendu | Triangles |
|---|---|---|
| Chapitre I, place (basse) | 168 | 643 k |
| Chapitre I, marché (basse, la vue la plus chère) | 232 | 678 k |
| Quartier de la Veille (basse, pire vue) | 129 | 442 k |
| Quartier de la Veille (moyenne, pire vue) | 158 | 474 k |

La **fluidité réelle sur téléphone n'a jamais été mesurée**. Le cloud n'a pas de GPU.

---

## 11. Méthode de production et qualité

| Phase | Contenu |
|---|---|
| Reconstruction | Chapitre I complet : ville, Kai, habitants, 6 actes, systèmes, son, sauvegarde, commandes mobiles |
| Studio 01 | Infrastructure : branches, CI, scripts de contrôle (syntaxe, secrets, licences, répliques canoniques), agents et compétences, mémoire du projet (`AI_KNOWLEDGE/`) |
| Studio 02 | Générateurs procéduraux 3D, import d'assets sous licence, export GLB |
| Studio 03 | Couche de production (personnages, gameplay, narration, audio, VFX, perf) et suites de tests qui **mesurent** |
| Studio 04 | Quartier de la Veille, conçu et corrigé en 4 cycles autonomes |
| Studio 05 | Consolidation : suites navigateur en CI, retouches visuelles, ce rapport |

**Tests automatiques :**
- 33 tests unitaires ;
- 52 contrôles dans le navigateur : studio 21, audio 9, export 3, régression visuelle 5, quartier 14 ;
- test de fumée avec budgets de rendu ;
- partie complète automatisée.

Tout tourne en CI (GitHub Actions) à chaque push. Ces tests sont des mesures : positions, distances, compteurs, pixels, niveau sonore. Ils ne se contentent pas de vérifier l'absence d'erreur.

**Garde-fous :**
- une branche par chantier ;
- aucun push sur `main` sans validation de l'auteur ;
- détection de secrets ;
- licences d'assets vérifiées ;
- répliques canoniques verrouillées.

---

## 12. Défauts connus et retours utiles

**Défauts connus (honnêtes) :**
1. **Habitants** : masque blanc uni et capuche simple, sans visage modelé ni squelette animé dans le Chapitre I. C'est le défaut le plus visible de près.
2. **Végétation** : couronnes d'arbres en grosses boules low-poly ; on est loin de la richesse des planches de concept.
3. **Toits et intérieurs** : toits peu détaillés ; seuls quelques intérieurs existent (temple, maison vide).
4. **Fluidité sur téléphone jamais mesurée.** Le marché du Chapitre I est la vue la plus chère.
5. **Mondes III à VI** : conçus sur le papier seulement.
6. **La couche de production** (phase 03) n'est pas branchée dans le jeu.
7. **Français uniquement** ; pas de choix de langue.
8. **APK signé avec la clé de débogage.**
9. **Fusion vers `main`** : les phases 01 à 05 ne sont pas encore fusionnées ; l'APK publié date d'avant les phases du studio.

**Ce sur quoi un avis extérieur est le plus utile :**
- **Narration** : le Chapitre I tient-il la question « Et si rien n'attendait après la mort ? » sans trancher ? Comment donner plus de poids au choix final ?
- **Design des Mondes III à VI** : les variations des verbes (prière, mémoire qui s'abîme, cycles, plus de verbe) sont-elles assez fortes et assez différentes ?
- **Direction artistique** : d'après les captures, qu'est-ce qui éloigne le plus le rendu des planches de l'auteur ? Que faut-il corriger en priorité ?
- **Mobile** : quelles priorités de performance et d'ergonomie pour un jeu contemplatif sur téléphone ?
- **Kai et les habitants** : comment les rendre plus expressifs avec des moyens procéduraux, sans modélisation à la main ?
