# Rapport de reconstruction — Prompt 02

Ce rapport décrit l'état du jeu après la reconstruction, et ce qu'il reste à faire. Tout ce qui est marqué « vérifié » l'a été par un test automatisé exécuté dans le navigateur (Chromium, rendu logiciel SwiftShader). La commande de chaque test est donnée.

## 1. Fonctionnalités terminées

| Domaine | État | Vérification |
|---|---|---|
| Chapitre I « Le Seuil » jouable du début à la fin (6 actes, 2 fins, transition vers La Création) | Terminé | `DEBUG=autostart,fast node tools/shoot.cjs story`. Actes I–II vérifiés depuis le début, actes III–VI depuis le point de contrôle `temple`, fin B depuis `choice` (`FROM=choice OPT=1`). Chaque étape est franchie par les vrais systèmes (regard, yeux fermés au clavier, dialogues). |
| Ville du Seuil : rivage, escalier, porte, marché, place, quartier résidentiel, place haute, maison vide accessible, jardin, belvédère sur îlot, temple avec salle intérieure, balcon nord, pont caché, observatoire, portail | Terminé | `node tools/shoot.cjs city` (captures `apres-04` à `apres-11`) |
| Kai : robot flottant, écran-visage, 7 expressions, suivi naturel sans téléportation visible, gestes, paroles spontanées, arc narratif | Terminé | capture `apres-13-kai-expressions`, parcours `story` |
| 28 habitants : routines, conversations entre eux, réactions au joueur, répliques par acte, disparition à l'acte IV | Terminé | captures `apres-04`, `05`, `12` |
| Dialogues : système réutilisable (choix, silence, conditions, drapeaux, événements), 5 personnages parlants + Kai + l'Entité ; toutes les répliques imposées sont intégrées mot pour mot | Terminé | `story` (drapeaux `archView`, `enfantView`, `kaiAnswer`, `fear`, `belief`, `ending` enregistrés) |
| Regard, 5 niveaux (observer, révélation, reconstruction, événement, perception) avec anneau, lueur et son | Terminé | `story` : la stèle, la statue, les éclats, l'oculus, la sphère armillaire et les étoiles sont alignés en orientant réellement la caméra |
| Fermer les yeux : 5 bascules (porte invisible, silhouette d'Elias, structures du temple, pont invisible, Kai autrement) ; les sons passent au premier plan ; pas de flash | Terminé | `story` (touche F maintenue), `touch.cjs` (bouton tactile) |
| Sauvegarde : 6 points de contrôle, drapeaux et choix ; « Continuer » ; « Recommencer le chapitre » efface la partie | Terminé | `node tools/continue.cjs` |
| Son par zone, musique adaptative par acte, sources spatialisées (fontaine, 5 cascades), pas selon la surface | Terminé | `node tools/shoot.cjs cityaudio` (aucune zone silencieuse, voir §4) |
| Interface : écran titre (Continuer), pause avec réglages graphiques, audio et sensibilité, objectif discret, indicateur de sauvegarde, sous-titres, anneau du regard, indice « yeux fermés » | Terminé | captures, `continue.cjs` |
| Commandes mobiles dans la ville : stick, regard, bouton yeux, bouton d'action contextuel (« Parler à l'Archiviste »), choix au toucher, pause | Terminé | `node tools/touch.cjs` : 0 erreur |
| Déplacement plus rapide et confortable (marche 5,2 m/s, course 9 m/s) | Terminé | — |

## 2. Fonctionnalités partielles ou à améliorer

- **Les habitants sont stylisés et simples.** Robes, capuches, masques éclairés : ils sont lisibles de loin, mais assez sommaires de près. Il n'y a pas de squelette animé ; les bras et la tête sont articulés.
- **La salle du temple reste sobre.** J'ai ajouté des pilastres, une frise de runes et des lampes suspendues, mais elle reste moins riche que l'extérieur de la ville.
- **Les assets externes se limitent à 7 jeux de textures CC0 (Poly Haven).** Je n'ai intégré aucun modèle 3D de Sketchfab, Quaternius ou Kenney. Le réseau de l'environnement n'autorise que Poly Haven et ambientCG, et la règle « densité plutôt que taille » est tenue par la géométrie procédurale.
- **Pas de zone de forêt dédiée.** Le spec citait une forêt ; la végétation existe (grand arbre de la place, jardin, îlots, herbe, fleurs), sans forêt séparée. L'identité sonore « forêt » est portée par le jardin.
- **Pas d'interface de choix de langue**, et les sous-titres n'existent qu'en français.

## 3. Bugs

**Corrigés (cause trouvée à la source).**
- **Le « bloc » parasite en tournant la caméra.** Il avait deux causes :
  - des carrés flous venaient du bloom (sous-échantillonnage d'un seul texel). Correction : nouveau bloom à double filtre et anti-crénelage des points brillants ;
  - des traînées venaient de la mer, un quadrilatère unique de 12 km qui perdait la précision des UV projectives. Correction : un maillage radial qui suit la caméra.

  Captures `avant-02`, `avant-03` et `apres-02`, `apres-03`.
- **Masques des habitants tournés de 90°.** L'hémisphère n'était pas orienté vers l'avant.
- **Expression « inquiet » de Kai lisible comme de la colère.** L'inclinaison des paupières était inversée.
- **L'Archiviste restait bloquée à l'entrée du temple.** La pause s'appliquait à chaque point de son trajet ; elle a maintenant un trajet unique.
- **Le panneau de pause débordait sur les petits écrans.** Il défile désormais, et son contenu se réduit sur les écrans bas.
- **Le texte final était recouvert par l'objectif et les indices.** L'interface est maintenant masquée pendant la fin.
- **Le rendu des acteurs était doublé dans le reflet de la mer.** Les acteurs sont exclus de la réflexion.

**Restants ou non vérifiés.**
- **Fluidité réelle sur téléphone non mesurée.** Elle n'est pas mesurable ici : le rendu logiciel tourne à 1–2 images/s quel que soit le contenu.
- **Rendu sur un vrai GPU non vu.** Les captures viennent de SwiftShader, dont l'éclairage peut différer légèrement.
- **Aucun bug bloquant connu.** Les quatre seuls messages de la console sont des avertissements de performance du pilote logiciel (« GPU stall due to ReadPixels »), provoqués par les captures d'écran du test.

## 4. Mesures

**Coût de rendu (`PERF=1 node tools/shoot.cjs city`, 640×360, ville peuplée avec Kai).**

| Vue | Basse : appels / triangles | Moyenne : appels / triangles | Haute : appels / triangles |
|---|---|---|---|
| Place | 185 / 651 k | 197 / 734 k | 204 / 806 k |
| Marché | 232 / 678 k | 269 / 774 k | 298 / 855 k* |
| Rivage | 194 / 689 k | 196 / 768 k | 232 / 849 k* |
| Temple (extérieur) | 115 / 505 k | 114 / 583 k | 114 / 653 k* |
| Observatoire | 98 / 507 k | 100 / 585 k | — |

\* Mesures en qualité Haute prises avant deux optimisations : exclusion des acteurs du reflet, et fusion des pièces de Kai et des capuches.

Pour comparaison, l'ancien monde (avant) : 116 appels, 727 k triangles.

**Optimisations appliquées.**
- Géométrie de la ville fusionnée par matériau.
- Fenêtres et runes instanciées.
- 4 lumières réelles réattribuées aux lanternes les plus proches.
- Acteurs exclus du reflet.
- Habitants masqués au-delà de 26 m en Basse et de 42 m sinon.
- Pièces de Kai fusionnées.
- Petits détails sur un calque hors reflet.

**Les 60 images/s ne sont pas vérifiées.** Le marché reste la vue la plus chère, à environ 270 appels de rendu en Moyenne. C'est le premier endroit à surveiller sur un téléphone d'entrée de gamme ; le profil Basse et l'ajustement automatique de qualité existent pour ce cas.

**Niveaux sonores (`cityaudio`, valeur RMS en sortie).**

| Zone | RMS |
|---|---|
| Rivage | 0,0034 (relevé ensuite) |
| Marché | 0,0076 |
| Place | 0,0093 |
| Jardin | 0,0093 |
| Temple | 0,0192 |
| Belvédère | 0,0064 |
| Observatoire | 0,0098 |
| Yeux fermés | 0,0151 |

Aucune zone n'est silencieuse.

## 5. Fichiers

**Créés.**
- `src/worlds/threshold/` : `Threshold.js`, `City.js`, `buildings.js`, `geo.js`, `materials.js`, `nature.js`, `Ground.js`, `props.js`, `story.js`, `CityAudio.js`
- `src/actors/` : `Kai.js`, `Inhabitant.js`
- `src/systems/` : `DialogueSystem.js`, `GazeSystem.js`, `BlinkSystem.js`, `SaveSystem.js`
- `src/render/Bloom.js`
- `src/assets/textures/` (21 images et `LICENSES.md`)
- `tools/fetch_textures.py`, `tools/continue.cjs`, `tools/portraits.cjs`
- `docs/05-AUDIT-RECONSTRUCTION.md`, `docs/06-CHAPITRE-1-LE-SEUIL.md`, ce rapport, `docs/captures/`

**Modifiés.**
- `src/main.js` (Continuer, réglages dans la pause, mode de test `fast`)
- `src/index.html` (interface)
- `src/ui/UI.js`
- `src/audio/AudioEngine.js` (voix de Kai, carillons, pas, sources spatiales)
- `src/core/Player.js` (vitesse)
- `src/render/Engine.js`, `src/render/glsl.js`
- `src/worlds/awakening/Ocean.js`, `Awakening.js`, `Trees.js`, `Colonnade.js` (réutilisation)
- `tools/shoot.cjs`, `tools/touch.cjs`, `tools/build.mjs`
- `README.md`

**Conservés.** Le Monde I d'origine (`?world=awakening`), le Monde II (La Création), la coque Android et la chaîne de construction de l'APK.

## 6. Captures

**Avant.**
- `docs/captures/avant-01-mer.jpg`
- `docs/captures/avant-02-bosquet-trainees.jpg`
- `docs/captures/avant-03-carres-bloom.jpg`

**Après.**
- `apres-02` et `apres-03` : artefacts corrigés
- `apres-04` à `apres-11` : place, marché, quartier, temple, place haute, observatoire, rivage, jardin
- `apres-12` : l'Archiviste
- `apres-13` : les expressions de Kai
- `apres-14` : parcours des actes III à VI (temple, souvenirs, structures, miroir, pont, Entité, portail, phrase finale)
