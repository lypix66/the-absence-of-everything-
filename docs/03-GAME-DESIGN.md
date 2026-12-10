# Game design

## Trois verbes, pas plus

Le jeu n'a ni combat, ni inventaire, ni quête secondaire. Le joueur dispose de trois actions, chacune
portant une idée :

| Verbe | Commande | Sens |
|---|---|---|
| **Marcher** | ZQSD / WASD, souris | On marche *sur* le miroir. Le monde garde la trace de chaque pas (anneaux de lumière). |
| **Fermer les yeux** | maintenir F, Espace ou clic droit | L'écran s'éteint, des phosphènes apparaissent, le son s'assourdit — et l'on *entend* et *voit* ce qui reste de soi (les Échos), spatialisés. |
| **Ne rien faire** | rester immobile, ne plus regarder ailleurs | Le monde se rassemble : étoiles plus vives, chœur qui monte, poussières qui convergent, et l'escalier de pierres qui apparaît. |

Le troisième verbe est le cœur du jeu : il est enseigné au Monde I et devient, au Monde VI, la seule
action possible. Le jeu apprend au joueur, doucement, à accepter qu'il n'y ait rien à faire.

**Immobilité** : mesurée en continu (vitesse < 0,08 m/s et presque aucun mouvement de souris).
Elle monte de 0 à 1 entre 1,2 s et 7 s d'immobilité ; bouger la fait chuter rapidement.

## Monde I — déroulé (~15–20 min)

1. **Intro** — noir, battements de cœur, trois lignes. Les paupières s'ouvrent en clignant ; on est allongé sur la mer, face à la nébuleuse ; on se relève.
2. **Le Témoin** — visible devant, en silhouette contre l'Iris. S'en approcher déclenche la première conversation. Il enseigne : *fermer les yeux*.
3. **Deux Échos** (dans le bosquet, sous l'arcade) — invisibles les yeux ouverts. Les yeux fermés, on les voit briller et on les entend dans l'espace (son binaural HRTF). Une fois révélés, ils restent visibles (faisceau vertical). Les toucher libère un souvenir en plein écran ; chaque souvenir change le monde (le bosquet fleurit, l'Iris s'entrouvre, la musique gagne une couche).
4. **Le Témoin se déplace** au pied de l'île et enseigne : *rester immobile*.
5. **L'escalier** — trente pierres flottantes en spirale, qui se matérialisent de bas en haut quand on s'immobilise près de l'île, et s'effacent très lentement (de haut en bas) quand on bouge. Si on tombe, on retombe doucement sur la mer ; on peut se rassembler à nouveau, y compris *sur* l'escalier.
6. **Le troisième Écho** sur l'île (révélé les yeux fermés).
7. **Le Seuil** — l'Iris s'ouvre ; dernière conversation ; « Reste. Ne fais rien. »
8. **La transition** — quand le joueur choisit l'immobilité : la mer s'illumine, le ciel coule sur l'horizon, la gravité s'inverse (la mer devient le ciel), on est aspiré vers l'Iris ; blanc ; puis **silence et noir absolus**.
9. **Prologue du Monde II** — un point dans le vide ; s'en approcher provoque le premier événement ; une galaxie se forme sous le joueur, qui flotte.

Garde-fous : rappels discrets si le joueur n'a pas trouvé le Témoin (26 s), n'a jamais fermé les yeux
(70 s après l'avoir appris), ou ne s'immobilise pas à la fin (25 s). Le monde est borné par un rayon
de 620 m, sans mur visible.

## Écriture

- Le Témoin n'a pas de visage, seulement une fente lumineuse qui s'intensifie quand il parle.
  Sa voix est un murmure synthétique (formants, jamais de mots) sous les sous-titres.
- **Règles** : pas de citations, pas d'aphorismes gratuits. Il répond souvent par les habitudes du
  joueur (« l'habitude que tu en avais »). Il se contredit et admet pouvoir se tromper
  (« je ne suis que ce qui reste de ta façon de penser »). Il ne tranche jamais : le néant est
  peut-être la fin, ou peut-être le cerveau qui ralentit.
- **Le silence est une réponse.** Chaque choix propose « Ne rien dire », et une fine barre se remplit :
  attendre ~12 s choisit le silence, auquel le Témoin répond toujours (souvent avec plus de respect qu'aux mots).
- Les souvenirs sont anonymes, sensoriels, à la deuxième personne (« Ta main, toute petite, dans
  une main plus grande. »), pour que chaque joueur y mette les siens.

## Progression des mondes suivants

Chaque monde ajoute une variation des trois verbes plutôt qu'un nouveau système :
- **II** : regarder fige la matière (fermer les yeux la libère).
- **III** : l'immobilité devient prière — et ce qui apparaît dépend de ce que le joueur a dit.
- **IV** : revisiter un souvenir l'abîme ; marcher en arrière a un coût.
- **V** : l'immobilité est la seule façon de traverser les cycles.
- **VI** : plus de verbe du tout.
