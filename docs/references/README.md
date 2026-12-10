# Planches de référence

Ces cinq planches ont été fournies par l'auteur du projet. Elles font foi pour la direction
artistique et le game design : en cas de désaccord avec un autre document, **ce sont elles qui priment**.
Ce fichier est leur lecture de travail : ce que je retiens de chacune, ce qui change par rapport au jeu actuel, et dans quel ordre l'intégrer.

| Fichier | Contenu |
|---|---|
| `01-ville-du-seuil.png` | La Ville du Seuil : vue globale, plan aérien, rue principale, place centrale, intérieur, le compagnon, les habitants, l'architecture, l'histoire de l'épisode 1, le clignement, la palette |
| `02-concept-game-design.png` | Vision, les six mondes, le hub, les personnages principaux, les mécaniques (alignement du regard, clignement), la boucle de jeu, la structure en 30 min, les objectifs techniques |
| `03-gameplay-mise-en-scene.png` | Les mécaniques en détail avec avant/après, les couches de réalité, l'interface, le robot, une mise en scène de dialogue, la caméra et les contrôles, l'évolution de la ville |
| `04-direction-artistique.png` | Six tableaux-clés (Éveil, Compagnon, Clignement, Dialogue, Mémoire, Néant), recherches caméra, composition en 5 plans, UI mobile, palette |
| `05-environnements.png` | Biomes (Petite Ville, Forêt Lumineuse, Ruines Ancestrales, Îles Flottantes, Pont du Temps, Néant), cycles de lumière, effets, matériaux, séquence d'exploration |

---

## 1. Palette (relevée sur la planche 04)

| | Hex | Rôle |
|---|---|---|
| Bleu nuit | `#223A5A` | ombres, ciel haut, eau profonde |
| Sarcelle | `#0B8FA3` | bioluminescence froide, cristaux, yeux du robot |
| Indigo | `#3F2F7B` | brume, lointains, masse du ciel |
| Magenta-violet | `#AF3DB6` | feuillages en fleurs, nébuleuses, magie |
| Pêche-or | `#F0A56F` | lanternes, fenêtres, horizon, matières chaudes |

Constat : la palette actuelle du Monde I est proche (indigo, magenta, cyan), mais il lui manque
**le chaud** : l'or des lanternes et le pêche de l'horizon sont partout sur les planches. Ils équilibrent
le violet et rendent les lieux *habités*.

## 2. Ce qui est déjà en accord avec le jeu

- **Mer-miroir infinie** au premier plan, horizon bas (planches 04 « L'Éveil », 05 « Le Néant »).
- **Îles flottantes renversées** d'où tombent des cascades lumineuses.
- **Arbres géants en fleurs magenta** (le grand arbre au centre de la ville).
- **Grand anneau / portail cosmique** dans le ciel : c'est notre Iris.
- **Arches antiques à demi ruinées**, ponts, colonnades.
- **Fermer les yeux** comme mécanique centrale, pour voir une couche cachée.
- **Le Néant** : une silhouette seule sur une eau calme, sous une lumière verticale.
- Les six mondes, dans le même ordre.
- Une interface minimale, et un bouton « Fermer les yeux » sur mobile (planche 04, déjà en place dans l'APK).

## 3. Ce qui change ou s'ajoute

### 3.1 La Ville du Seuil — un hub habité *(majeur)*
Le jeu actuel est un monde vide où l'on est seul avec une entité. Les planches demandent **une petite
ville vivante** posée sur des îles flottantes : rue marchande avec étals et lanternes, place centrale
(cercle armillaire, statue colossale au visage serein), quartier des habitants, Temple de la Mémoire,
Observatoire, un portail vers les autres mondes. Il faut aussi des intérieurs (maison du joueur).
La ville **évolue** : village calme, puis structures révélées, puis architecture flottante (planche 03).

### 3.2 Kai, le robot compagnon *(majeur)*
Petit robot crème usé, gros visage-écran noir aux yeux cyan, une écharpe rouge, envahi de lierre et de
mousse, un œil-objectif latéral orange. Il exprime des émotions : neutre, curieux, heureux, pensif,
surpris, triste, complice. Il accompagne, questionne, débat, réagit aux choix et évolue avec l'histoire.
Il parle en bulles et par gestes de lumière.
→ Il devient le **guide** du jeu. Le Témoin actuel (silhouette sans visage) peut devenir **le Veilleur**,
la présence qui « pose les questions les plus difficiles et ne donne jamais de réponse définitive ».

### 3.3 Des personnages
- **Toi** : une conscience qui se réveille après la mort.
- **Kai** : le compagnon.
- **L'Archiviste** : une femme aux cheveux argentés, qui connaît l'histoire des hommes et de leurs dieux.
- **L'Enfant (du Seuil)** : une présence lumineuse qui voit le monde autrement.
- **Le Veilleur** : capuche, visage d'ombre, un halo.

Les habitants sont en robes et capuches violettes et or, certains translucides (« Symbiote »).

### 3.4 L'alignement du regard *(nouvelle mécanique)*
Regarder précisément un élément (symbole, porte, habitant) et **maintenir** le regard : un anneau se
remplit autour du réticule. Le symbole s'active et une porte s'ouvre, ou bien l'habitant lève les yeux
et le dialogue commence. Avec le clignement, cela donne la boucle :
**explorer → aligner le regard → cligner → résoudre → dialoguer**.

### 3.5 Les couches de réalité
Le clignement ne fait plus seulement *voir* : il **bascule** le monde entre plusieurs couches
(visible, mémoire, symbolique, invisible). En pratique : une architecture qui change, des passages qui
apparaissent, la gravité qui se modifie, des âmes et des escaliers qui n'existent que les yeux fermés.

### 3.6 Une structure de 20 à 30 minutes (épisode 1)
Les planches varient légèrement ; la synthèse retenue :
1. **L'Arrivée / L'Éveil** (0–5 min) : réveil au bord de l'eau, rencontre de Kai.
2. **La Petite Ville** (5–10) : premiers habitants, apprentissage du regard et du clignement.
3. **Les Souvenirs / Les Croyances** (10–15) : les yeux fermés révèlent le passé de la ville ; premières questions sur la mort.
4. **Le Miroir / La Mémoire** (15–20) : alignements complexes, transformation majeure du décor.
5. **La Conversation** (20–25) : dialogue-clé avec Kai et le Veilleur (« Le monde a-t-il un sens ? » — *Peut-être… / Je ne sais pas. / C'est à nous de le créer. / Et si ce n'était rien ?*).
6. **Le Passage** (25–30) : la ville se dissout, le portail s'ouvre vers La Création.

### 3.7 Rendu
- Plus de **sources chaudes ponctuelles** (lanternes, fenêtres, étals), et un sol mouillé qui les reflète.
- Des **cycles de lumière** : aube, jour, crépuscule, nuit cosmique.
- Des **matériaux** : roche érodée, pierre moussue, nacre irisée, cristal lumineux, métal ancien, organique lumineux.
- Des **effets** : rayons volumétriques, brume, papillons et particules, reflets irisés, aurores, distorsion de transition.
- Une **composition en 5 plans** : premier plan détaillé, zone d'exploration, monument, silhouettes lointaines, fond cosmique.
- Un **champ de vision réglable de 80 à 100°**, de légers mouvements de tête, une visée douce.

### 3.8 Objectifs techniques (planche 02)
Niveaux de détail et occultation, chargement en streaming sans temps mort, 60 i/s visées avec des
préréglages bas / moyen / élevé, des zones plus compactes et sans trajets vides.

## 4. Plan d'intégration proposé

1. **Palette chaude et ville** : construire la Ville du Seuil (bâtiments procéduraux modulaires, lanternes, étals, pavés mouillés, grand arbre, statue, cercle armillaire) sur l'île actuelle, en gardant la mer-miroir et l'Iris autour.
2. **Kai** : modèle procédural (corps arrondi, écran-visage animé en shader avec les 7 expressions, écharpe, lierre), qui suit le joueur, réagit et parle en bulles.
3. **Alignement du regard** : réticule, anneau de progression, symboles et portes.
4. **Couches de réalité** au clignement : deux états du décor, un passage révélé.
5. **Habitants** : silhouettes en robes avec de courtes routines, et des dialogues contextuels.
6. **Réécriture de l'épisode 1** selon la structure 3.6, avec l'Archiviste, l'Enfant et le Veilleur.
7. **Optimisation mobile** : niveaux de détail et occultation, pour viser 60 i/s.

Remarque : la liste « Références d'ambiance » de la planche 02 (The Midnight Gospel, Journey, Outer
Wilds, Psychonauts, The Artful Escape) sert à situer un ton — l'émotion, le mystère, l'euphorie.
Le jeu n'en reprend ni personnage, ni lieu, ni style graphique identifiable.
