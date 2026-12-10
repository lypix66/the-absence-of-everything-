# Chapitre I — Le Seuil

> « Et si rien n'attendait après la mort ? »

Ce document décrit le chapitre jouable (environ 25 minutes) : sa structure, ses mécaniques, ses systèmes et les fichiers qui les portent.

## Structure en six actes

| Acte | Lieu | Durée visée | Ce qui se passe | Sauvegarde |
|---|---|---|---|---|
| I — L'Éveil | Îlot du rivage, escalier de la falaise | 0–4 min | Réveil (paupières), première conversation avec Kai, apprentissage du regard (colonne, stèle), montée vers la ville | `shore` |
| II — La Ville | Marché, place, quartier résidentiel, place haute, jardin, belvédère | 4–10 min | Rencontres de l'Archiviste, du Veilleur et de l'Enfant du Seuil ; marchands ; porte cachée (yeux fermés) ; silhouette d'Elias | `city` |
| III — Les Souvenirs | Temple de la Mémoire | 10–15 min | Statue (regard prolongé), trois éclats (reconstruction), structures de lumière (yeux fermés), table inachevée (oculus), Kai : « Si mes souvenirs sont fabriqués… » | `temple` |
| IV — Le Miroir | Toute la ville | 15–20 min | L'architecture se déforme (`uReality`), le ciel s'approche, les habitants s'effacent ; aveu de Kai ; le pont timide apparaît en fermant les yeux | `mirror` |
| V — La Conversation | Observatoire | 20–25 min | Regarder à travers la sphère (changement de perception) ; l'Entité ; peur, croyances, mémoire, néant ; arc de Kai | `conversation` |
| VI — Le Choix | Portail | 25–30 min | Trois étoiles à aligner ; A (accepter le néant) ou B (continuer à chercher) ; phrase finale ; ouverture vers La Création | `choice` |

Tous les dialogues sont écrits en entier dans `src/worlds/threshold/story.js`.

## Le regard (cinq niveaux)

Le `GazeSystem` sélectionne l'élément visé par score angulaire, avec une portée et une ligne de vue : les maisons et les murs bloquent le regard. Un anneau discret se remplit autour du point central. Il s'accompagne d'une lueur sur l'objet visé et d'un carillon quand l'alignement est atteint, plus aigu et cyan pour les niveaux 4 et 5.

| Niveau | Rôle | Exemples |
|---|---|---|
| 1 | Observer | Colonne, fontaine, arbre, cascade, étals (libellé) |
| 2 | Révélation prolongée | Stèle, dessin de la maison vide, visage de la statue |
| 3 | Reconstruction multi-éléments | Trois éclats qui se rassemblent en souvenir d'enfance ; l'oculus |
| 4 | Déclencher un événement | Les trois étoiles ouvrent le portail |
| 5 | Changer la perception | Regarder à travers la sphère armillaire : le monde bascule (`uLayer`), l'Entité devient visible |

## Fermer les yeux

L'action est maintenue par le joueur, qui garde toujours le contrôle. Il n'y a ni flash, ni mouvement de caméra imposé.

- La vision s'éteint ; seules les lumières les plus intenses restent, avec des phosphènes.
- Les sons passent au premier plan : on n'atténue plus que les aigus extrêmes.
- Le `BlinkSystem` déclenche des « bascules » à la réouverture si les yeux sont restés fermés assez longtemps dans la bonne zone. Un indicateur discret signale qu'une bascule est disponible.

| Bascule | Lieu | Effet à la réouverture |
|---|---|---|
| Porte invisible | Maison vide (place haute) | Le mur n'est plus là, la maison devient accessible |
| Silhouette | Derrière l'Archiviste | Elias apparaît ; un nouveau dialogue s'ouvre |
| Structures de lumière | Temple | Une géométrie de lumière, puis le souvenir du banc |
| Kai autrement | Près de Kai (acte III et suivants) | Sa coque s'efface et laisse voir une constellation intérieure ; Kai demande ce que tu as vu |
| Chemin invisible | Belvédère nord (acte IV) | Le pont vers l'observatoire se forme |

## Kai

Fichier : `src/actors/Kai.js`.

- **Apparence.** Robot flottant, coque émaillée usée, écran-visage, yeux cyan, écharpe rouge, lierre.
- **Expressions.** Sept expressions plus le neutre, dessinées en shader : curious, happy, perplexed, sad, surprised, thoughtful, worried. Kai cligne des yeux, et une onde passe sur son écran quand il parle.
- **Déplacement.** Il suit le joueur à environ deux mètres, sur le côté, un peu devant quand le joueur marche et derrière quand il s'arrête. Il contourne les maisons grâce aux mêmes collisions que le joueur. S'il est perdu, il ne réapparaît que hors du champ de vision.
- **Attention.** Sa tête suit le sujet du moment ; il dérive vers les points d'intérêt et les observe.
- **Gestes.** Saluer, montrer, hausser les épaules, tenir.
- **Paroles spontanées.** Une douzaine de pensées à voix haute, sans bloquer le joueur. Il peut se tromper (son « calcul » non terminé). Il se tait à l'acte IV.
- **Arc.** Il voit d'abord la mort comme une panne à réparer (« un défaut de conception »). À l'acte III, ses souvenirs sont peut-être fabriqués. À l'acte V, il comprend : « La valeur d'une vie ne dépend pas de sa longueur. » Ses répliques dépendent des choix du joueur.

## Habitants

Fichier : `src/actors/Inhabitant.js`. Ce sont des silhouettes en robe avec un masque de céramique éclairé de l'intérieur, en trois gabarits : adulte, enfant, aîné. On en compte 28 au total.

- **Routines.** Immobiles, promeneurs sur des chemins, ou en conversation par paires (gestes en alternance).
- **Réactions au joueur.** Ils tournent la tête, s'écartent du chemin, et lancent des répliques au passage selon leur rôle (habitant, aîné, enfant, marchand).
- **Réactions au récit.** Leurs répliques changent à l'acte III ; à l'acte IV, ils s'effacent comme un souvenir qui perd sa netteté.
- **Personnages.** Cinq ont des dialogues complets : l'Archiviste, le Veilleur, l'Enfant du Seuil, la Marchande de lueurs et l'Horloger.

## Dialogues

Fichier : `src/systems/DialogueSystem.js`. Un dialogue est une liste de données imbriquées contenant :

- des répliques avec expression ;
- des choix, toujours avec la possibilité de garder le silence (le silence est enregistré et a des réponses écrites) ;
- des conditions sur des drapeaux ou des fonctions ;
- des drapeaux, des appels à des événements et des silences écrits.

Pendant une conversation, le joueur ralentit et son regard est guidé en douceur vers celui qui parle ; il garde le contrôle. Les sous-titres sont lisibles, avec une couleur propre à Kai. Les répliques d'ambiance s'affichent dans une pile discrète et ne bloquent jamais.

## Sauvegarde

Fichier : `src/systems/SaveSystem.js` (clé `localStorage` `aoe.save.chapter1`). Le jeu enregistre un point de contrôle à chaque acte, ainsi que les drapeaux et tous les choix. L'écran titre propose « Continuer », et la pause propose « Recommencer le chapitre ». En test, `?cp=temple` (ou `mirror`, `conversation`…) saute directement à une étape.

## Son

Fichier : `src/worlds/threshold/CityAudio.js`. Chaque zone a son identité, et les zones se fondent les unes dans les autres selon la position du joueur :

- **Rivage :** souffle de la mer.
- **Ville :** nappe chaude, foule murmurée, fontaine spatialisée.
- **Marché :** voix plus denses, cloches.
- **Jardin :** feuillage, pépiements.
- **Temple :** chœur lointain, cloches cristallines, longue réverbération.
- **Belvédères :** quasi-silence, vent fin.
- **Observatoire :** basse cosmique, souffle.

La musique suit les actes : elle se désaccorde à l'acte IV, laisse les voix s'éteindre, puis tombe presque au silence pour la fin. Les cascades et la fontaine sont des sources HRTF. Les pas changent selon la surface : pierre, bois ou herbe.

## Fichiers

```
src/worlds/threshold/
  Threshold.js   monde : construction, actes, déclencheurs, reprise
  City.js        la ville (place, marché, quartiers, temple, observatoire, ponts)
  buildings.js   maisons, étals, lanternes, bancs
  geo.js         kit de géométrie fusionnée (UV en mètres)
  materials.js   matériaux PBR (textures CC0) + déformation de l'acte IV
  nature.js      fleurs, herbe, cascades
  Ground.js      sols marchables et collisions
  props.js       statue, éclats, souvenirs en lumière, structures, étoiles, Entité
  story.js       tous les textes
  CityAudio.js   ambiances et musique adaptative
src/actors/      Kai.js, Inhabitant.js
src/systems/     DialogueSystem, GazeSystem, BlinkSystem, SaveSystem
```
