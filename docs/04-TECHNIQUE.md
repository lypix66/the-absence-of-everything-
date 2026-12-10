# Architecture technique

## Arborescence

```
src/
  main.js                 Boucle, états (titre / jeu / pause / fin), chargement des mondes
  index.html              Page, typographie, interface (titre, sous-titres, choix, pause, fin)
  core/
    Input.js              Clavier (codes physiques : ZQSD et WASD sans réglage), souris, pointer lock + repli « glisser pour regarder »
    Player.js             Contrôleur 1re personne, gravité douce, marches, mesure d'immobilité, mode flottant, caméra cinématique
    time.js               Attentes et interpolations en *temps de jeu* (la pause fige aussi dialogues et cinématiques)
    noise.js              Bruit simplex 3D, fBm, bruit ridgé, RNG déterministe
  render/
    Engine.js             Renderer WebGL2, composer HDR, qualité (basse/moyenne/haute) + rétrogradation automatique
    passes.js             God rays (diffusion radiale demi-résolution), compression douce HDR, « lentille de rêve » finale
    glsl.js               Bus d'uniformes global (temps, respiration, immobilité, yeux, joueur…), bruit GLSL, brouillard directionnel, patch des matériaux standard
  audio/
    AudioEngine.js        Graphe Web Audio : bus, réverbération convolutive générée, delay ping-pong, filtre « yeux fermés », instruments (cloche FM, pad, chœur à formants, lits de bruit, sons HRTF, murmure, battement, montée, impact)
  ui/
    UI.js                 Sous-titres mot à mot, choix + option du silence, fragments, cartes de chapitre, indices
  worlds/
    awakening/            Monde I : Sky, Ocean, Trees, Rocks, Colonnade, Life, Beings, Score, script, Awakening (logique)
    creation/             Monde II (prologue)
tools/
  build.mjs               Bundle esbuild → dist/
  shoot.cjs               Tests automatisés dans Chromium (scénarios, captures, console, niveaux audio, coût de rendu)
```

## Pipeline de rendu

```
Scène (HDR, demi-flottants)
  └─ Réflexion de la mer (Reflector, 30–60 % de la résolution, calque 0 seulement)
→ RenderPass
→ GodRaysPass       56 échantillons, demi-résolution, seuil HDR, orienté vers l'Iris
→ SoftClamp         compresse les pics HDR (évite les halos carrés du bloom)
→ UnrealBloomPass
→ FinalShader       ondulation « respiration », aberration chromatique, vision yeux fermés
                    (phosphènes), paupières, ACES, étalonnage, vignette, grain, fondus
```

Le **bus d'uniformes global** (`G` dans `glsl.js`) est partagé par référence entre tous les matériaux :
une seule mise à jour par image anime le monde entier (respiration, immobilité, position du joueur,
ouverture de l'Iris, écoulement du ciel…). Les matériaux standard de Three.js sont *patchés*
(`patchStandard`) pour recevoir ce bus, le brouillard directionnel et des émissions procédurales.

## Systèmes du Monde I

| Système | Implémentation |
|---|---|
| Mer-miroir | `Reflector` + shader : champ de hauteur (houle + 24 anneaux d'ondes de pas), normales par différences finies, Fresnel, plancton ponctuel scintillant |
| Ciel | Sphère au plan lointain, nébuleuse fBm à domaine déformé dans une bande galactique, poussières sombres, deux couches d'étoiles, halo de l'Iris |
| Iris | Six tores segmentés en rotation + disque d'occlusion + halo à stroma ; pupille qui s'ouvre (`uIris`) |
| Arbres | Tubes effilés le long de courbes errantes, branchement récursif à 3 niveaux, racines ramifiées, ~23 k feuilles instanciées découpées en shader, spores, chapelets de perles |
| Roches | Icosphère détail 5 déplacée (fBm + ridgé), couronne aplatie, dessous en « carotte » cannelée, fissures émissives fines, mousse lumineuse |
| Colonnade | Colonnes en tour (entase, cannelures), arcs extrudés ; *déformation dans la vision périphérique* calculée par sommet (angle au regard) |
| Escalier | `InstancedMesh` de 30 pierres ; facteur de rassemblement global → matérialisation séquentielle ; collisions seulement au-delà de 50 % |
| Physique | Sol = max(mer, pierres matérialisées, île) avec marche de 1,55 m ; collisions par cercles (troncs, colonnes) ; frontière douce |
| Interaction | Cible = élément activé le plus centré dans le regard et à portée |
| Musique | `AwakeningScore` : couches pilotées par l'immobilité, les yeux, la progression ; crescendo final puis silence |

## Tests effectués

Tous via `tools/shoot.cjs` dans Chromium sans tête (WebGL2 SwiftShader) :

- `title`, `views` : rendu de l'écran titre et de 5+ points de vue ; aucune erreur JavaScript ni de shader.
- `flow` : parcours complet du Monde I piloté au clavier — premier dialogue et choix, fermeture des yeux et révélation, deux Échos, déplacement du Témoin, deuxième dialogue (choix du silence par expiration), rassemblement de l'escalier (30/30 pierres), **ascension réelle pierre par pierre jusqu'à l'île** (y = 36).
- `final` : troisième Écho, ouverture de l'Iris, dialogue final, attente de l'immobilité, transition, silence, chargement du Monde II, big bang, galaxie, écran de fin.
- `creation`, `island`, `eyes` : captures dédiées.
- `audio` : niveau RMS de sortie — ambiance ≈ 0,028, murmure ≈ 0,042, yeux fermés ≈ 0,044, révélation ≈ 0,066, silence = 0,0000.
- `perf` : par image, réflexion comprise — 82 à 116 appels de dessin, 0,38 à 0,73 M triangles, 179 k points.

Seuls messages console restants : avertissements du pilote « GPU stall due to ReadPixels », causés par les captures d'écran elles-mêmes.

**Non vérifié** : la fluidité sur une vraie carte graphique (le conteneur n'en a pas) et l'écoute subjective du mixage.

## Bugs trouvés et corrigés pendant les tests

- Masque de paupières visible yeux ouverts → courbe de paupière recalibrée.
- Dialogues et cinématiques sur l'horloge réelle : ils **continuaient pendant la pause** → tout le scriptage passe en temps de jeu (`core/time.js`).
- La transition finale se déclenchait instantanément : l'immobilité s'était accumulée pendant le dialogue → remise à zéro, l'immobilité finale doit être *choisie*.
- Halos carrés autour des petites sources très lumineuses (noyau de flou du bloom saturé par le mappage tonal) → passe de compression douce HDR.
- Bras de la galaxie invisibles (particules sous-pixel) → taille minimale avec conservation d'énergie.
- Travées de la colonnade de 24 m pour des arcs de 7,5 m → nombre de travées calculé depuis la longueur.
- Île dont la pointe perçait la mer, escalier qui n'atteignait pas l'île → proportions et spirale recalculées.

## Pistes d'amélioration

- Profilage sur GPU réel (intégré et dédié), puis niveaux de détail pour les monolithes lointains.
- Sauvegarde de progression à chaque Écho.
- Sous-titres en anglais (le texte est isolé dans `script.js`).
- Prise en charge de la manette.
