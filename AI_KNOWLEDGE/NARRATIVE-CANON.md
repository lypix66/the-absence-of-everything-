# Canon narratif

Sources qui font foi :
- le prompt 02 de l'auteur ;
- `docs/06-CHAPITRE-1-LE-SEUIL.md` ;
- `docs/03-GAME-DESIGN.md` ;
- `src/worlds/threshold/story.js`, qui contient toutes les répliques en jeu.

## Le jeu
**THE ABSENCE OF EVERYTHING** : jeu contemplatif à la première personne sur la mort et le néant. Pas de combat, pas d'inventaire. Les verbes sont : marcher, regarder (5 niveaux), fermer les yeux, ne rien faire.

Six mondes sont prévus :

| Monde | Nom | Variation des verbes | État |
|---|---|---|---|
| Chapitre I | Le Seuil | | jouable, ~25 min |
| II | La Création | regarder fige la matière | jouable, court |
| III | | l'immobilité devient prière | à venir |
| IV | | revisiter un souvenir l'abîme | à venir |
| V | | l'immobilité traverse les cycles | à venir |
| VI | | plus de verbe | à venir |

## Chapitre I — « LE SEUIL : ET SI RIEN N'ATTENDAIT APRÈS LA MORT ? »
| Acte | Contenu |
|---|---|
| I. L'Éveil | Rivage. Kai réveille le joueur. Montée vers la ville. |
| II. La Ville | L'Archiviste, le Veilleur et l'Enfant du Seuil. Porte cachée (yeux fermés), dessin, Temple ouvert. |
| III. Le Temple de la Mémoire | Statue, 3 éclats, structures de lumière, oculus. Trois souvenirs : l'enfance, la perte, le bonheur interrompu. Kai doute de ses souvenirs. |
| IV. Le Miroir | La ville perd sa réalité, les habitants s'effacent. Le pont invisible, l'observatoire. |
| V. La Conversation | L'ENTITÉ pose des questions, sans donner de réponses. |
| VI. Le Choix | A, accepter le néant, ou B, continuer à chercher. Phrase finale, ouverture vers La Création. |

## Personnages
- **Kai** : robot compagnon, curieux, drôle sans le vouloir, peut se tromper. Il a 8 états de visage : `neutral`, `curious`, `happy`, `perplexed`, `sad`, `surprised`, `thoughtful`, `worried`.
  - **Son arc :** il part de « la mort est une anomalie, un défaut de conception » et arrive à « La valeur d'une vie ne dépend pas de sa longueur. »
  - Il ne fait pas la morale ; il découvre en même temps que le joueur.
- **L'Archiviste** : classe ce que les morts laissent ; humour sec ; a oublié son propre nom (« à la lettre E »).
- **Le Veilleur** : regarde les étoiles déjà éteintes ; mélancolie calme.
- **L'Enfant du Seuil** : franc, joueur, voit ce que les adultes ne voient plus ; c'est lui qui enseigne la porte cachée.
- **La Marchande de lueurs, l'Horloger** : couleur locale.
- **L'ENTITÉ** : « ce qui reste quand on a enlevé tout ce qu'on croyait savoir ». Elle n'est pas un dieu. Elle pose des questions.
- **Elias** : silhouette d'un souvenir, l'absent dont tout le monde parle.

## Répliques imposées — à ne JAMAIS reformuler
La liste exécutable est dans `tools/studio/canon-lines.json`, vérifiée par `npm run check:story`. Extraits :
- « Tu es réveillé. » / « Je pensais que tu ne reviendrais pas. » / « C'est étrange... Je sais que tu es là, mais je ne sais pas qui tu es. »
- Kai : « Si mes souvenirs sont fabriqués... est-ce que ce que je ressens est faux ? »
- ENTITÉ : « Pourquoi crois-tu qu'il doit exister quelque chose après la mort ? »
- Kai : « La valeur d'une vie ne dépend pas de sa longueur. »
- Finale : « Peut-être que la question n'était pas de savoir ce qui nous attend après la mort... mais ce que nous faisons du temps pendant lequel nous existons. »

## Règles d'écriture
- Français, tutoiement entre le joueur et Kai, vouvoiement des habitants envers le joueur (sauf l'Enfant).
- **Réplique ≤ 170 caractères** (deux lignes de sous-titre sur téléphone). `lint-story` avertit au-delà.
- Chaque choix a **2 à 4 options**, un `id` stable (la sauvegarde y fait référence) et, si possible, une branche `silence` : ne pas répondre est une réponse.
- L'humour désamorce, il ne moque jamais la mort ni la tristesse du joueur.
- Pas de réponse métaphysique définitive. Le jeu pose la question, il ne tranche pas.
