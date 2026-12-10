# Audit de reconstruction (prompt 02)

*Phase 1 — état du projet avant la reconstruction du chapitre 1 « Le Seuil ».*

## 1. Moteur et version

| | |
|---|---|
| Rendu | **Three.js r170** (WebGL2), HDR demi-flottant, post-traitement via `EffectComposer` |
| Langage | JavaScript ES2020, modules ES, bundle **esbuild 0.24** → `dist/game.js` (≈ 670 Ko) |
| Audio | Web Audio API, 100 % procédural (aucun fichier son) |
| Plateformes | Navigateur (bureau), **APK Android** (WebView plein écran, `android/`, Gradle 8.14 / AGP 8.7), artefact claude.ai |
| CI | GitHub Actions : construit l'APK à chaque push et le publie dans la release `latest` |
| Tests | Playwright + Chromium sans tête (WebGL2 logiciel SwiftShader) : `tools/shoot.cjs`, `tools/touch.cjs` |

## 2. Architecture existante (≈ 4 100 lignes)

```
core/     Input (clavier, souris, tactile), Player (FPS, gravité, marches, immobilité), time (attentes en temps de jeu), noise
render/   Engine (qualités, composer), passes (god rays, clamp HDR, lentille finale), glsl (bus d'uniformes G, brouillard, patch matériaux)
audio/    AudioEngine (bus, réverbération, instruments synthétiques, HRTF)
ui/       UI (sous-titres, choix + silence, fragments, chapitres, indices, prompt)
worlds/   awakening/ (Monde I : 10 modules), creation/ (prologue Monde II)
```

**Ce qui fonctionne et sera conservé :**
- moteur de rendu et qualités, bus d'uniformes, brouillard directionnel ;
- mer-miroir, ciel-nébuleuse, Iris, arbres procéduraux, roches flottantes, méduses, particules ;
- contrôleur de joueur, entrées clavier/souris/tactile, pause, temps de jeu ;
- moteur audio et ses instruments ;
- UI des sous-titres et des choix (option du silence) ;
- prologue de La Création (devient l'ouverture du monde suivant) ;
- le chemin APK et la CI.

**Ce qui manque au regard du prompt 02 :**
- pas de système de dialogue réutilisable : les dialogues sont codés en dur dans `Awakening.js` ;
- pas de sauvegarde ;
- pas de PNJ, pas de compagnon ;
- pas de mécanique de regard (seul « l'élément le plus centré » est désigné pour la touche E) ;
- le clignement révèle des objets, mais ne transforme pas le monde ;
- toute la logique de jeu, d'histoire et de construction du Monde I vit dans une seule classe de 640 lignes.

## 3. Bugs identifiés

### 3.1 « Bloc » parasite lors des rotations de caméra — **deux causes réelles**

Méthode : balayage à 360° en deux points, puis activation et désactivation de chaque passe et de chaque
groupe d'objets, puis lecture directe de la texture de réflexion (`tools/shoot.cjs` scénarios `bloc*`).

**(a) Carrés lumineux translucides sur la mer.**
- Ils disparaissent sans le bloom.
- Cause : `UnrealBloomPass` réduit l'image par un **seul échantillon bilinéaire** par niveau, puis ré-agrandit bilinéairement ses niveaux très basse résolution (1/16, 1/32). Un point HDR très lumineux et plus petit qu'un pixel (étincelle de plancton, spore) tombe dans un seul texel d'un niveau bas, qui s'agrandit en pyramide à contours carrés. Le point scintille d'une image à l'autre, donc le carré apparaît et disparaît quand on tourne la tête.
- Correction : nouveau bloom à double filtrage (`render/Bloom.js`). Réduction sur 13 échantillons, avec **moyenne de Karis** au premier niveau (un point isolé ne peut plus dominer), puis agrandissement par filtre en tente 3×3. Les étincelles du plancton sont aussi anti-crénelées : jamais plus petites que ~1 px, à énergie constante.
- Coût : 11 passes plein-écran réduites, contre 21 pour l'ancien bloom.

**(b) Traînées colorées étirées dans le reflet, au bas de l'écran.**
- Elles disparaissent quand on masque la mer. La texture de réflexion lue directement est propre. Un shader de diagnostic (rouge si la coordonnée sort de [0,1]) montre que **le bas de l'écran échantillonne hors de la texture**.
- Cause : la mer était **un seul quadrilatère de 12 km**. Pour deux triangles aussi immenses vus à 1,7 m de hauteur, l'interpolation de la coordonnée projective `textureMatrix · position` perd sa précision près de la caméra. La texture, en mode « clamp », répète alors sa dernière ligne le long des lignes de fuite.
- Correction : la mer devient un **disque radial** (72 anneaux × 96 segments, du rayon 0,6 m au rayon 7 km) centré sous la caméra, recalé par pas de 4 m pour ne jamais « nager ». Après correction, le shader de diagnostic ne montre plus aucun pixel hors limites.

Captures : `docs/captures/avant-02-*`, `avant-03-*` / `apres-02-*`, `apres-03-*`.

### 3.2 Autres problèmes
| Problème | Cause | Traitement prévu |
|---|---|---|
| Déplacements lents | marche 4,2 m/s pour des distances de 200 à 340 m (80 s pour atteindre l'île) | marche 5,2 m/s, course 9 m/s, accélération plus vive, et surtout des distances divisées par 5 |
| Carte trop grande pour son contenu | monde de 620 m de rayon, 4 lieux d'intérêt | ville compacte d'environ 140 × 160 m, un point d'intérêt tous les 10–20 m |
| Reflet basse résolution | texture minimum 256×256, carrée | conservé (le coût de la réflexion double la scène) ; qualité basse : reflet à 30 % |
| Ralentissement du chargement | ~180 k particules et 20 k feuilles générées au démarrage, même hors de vue | la ville n'instancie que le contenu proche ; particules par qualité |
| Le texte `<kbd>E</kbd>` apparaissait sur mobile | prompt pensé pour le clavier | corrigé avant l'audit (bouton tactile) |

## 4. Performances mesurées (avant)
Chromium logiciel, 1280×720, qualité moyenne, vue de départ, réflexion comprise :
**116 appels de dessin, 727 k triangles, 179 k points** ; ~1,5 i/s en rendu logiciel (non représentatif d'un GPU).
Les mesures « après » sont dans le rapport final.

## 5. Analyse artistique (par rapport aux planches de référence)
- **Accord** : mer-miroir, nébuleuse, îles renversées, cascades, arbres magenta, anneau cosmique, arches antiques.
- **Écarts** :
  - aucun lieu habité ;
  - aucune source chaude (lanternes, fenêtres) ;
  - des espaces vides entre les groupes d'objets ;
  - pas de premier plan détaillé : le joueur marche sur un plan nu ;
  - des matériaux unis, sans texture ;
  - pas de compagnon.
- Les planches exigent une **composition en 5 à 6 plans** et une palette où l'orange doré équilibre le violet.

## 6. Plan de reconstruction

| Phase | Contenu | Fichiers |
|---|---|---|
| 2 | Corrections ci-dessus. Systèmes : `DialogueSystem` (graphe de nœuds, conditions, déclencheurs, choix, réactions), `GazeSystem` (5 niveaux), `BlinkSystem` (couches de réalité), `SaveSystem` (localStorage, checkpoints), `Zones` audio | `systems/*` |
| 3 | La Ville du Seuil, monde `threshold/` : îlot de l'éveil, place, quartier résidentiel (maison accessible), marché, temple de la mémoire (salle intérieure), passerelles et cascades, observatoire, portail. Matériaux PBR CC0 (Poly Haven) et géométrie procédurale (maisons à ouvertures réelles, toits à débord, balcons, colonnes) | `worlds/threshold/*` |
| 4 | Kai (robot flottant, écran facial à 7 expressions, suivi naturel, regards, gestes, répliques spontanées) et habitants (silhouettes animées, routines, conversations entre eux, réactions) | `actors/*` |
| 5–6 | Regard et clignement intégrés aux énigmes, puis les 6 actes complets, dialogues écrits intégralement, choix final A/B | `worlds/threshold/story.js` |
| 7–8 | Ambiances sonores par zone, éclairage, transitions, optimisation, parcours complets automatisés, rapport final | — |

Les assets externes se limitent aux **textures PBR CC0 de Poly Haven**, réduites en 512 px et intégrées
au bundle pour fonctionner aussi dans l'APK. Pas de modèles 3D externes : un modèle téléchargé aurait
un style différent du reste du jeu, et Sketchfab, Quaternius et Kenney ne sont pas joignables depuis
l'environnement de développement. Bâtiments, personnages et robot sont donc construits en géométrie procédurale.
