# Phase 1 — Audit technique et artistique

## 1. État du projet existant

Le répertoire de travail était **vide** : aucun moteur, aucun code, aucune ressource, aucun historique Git.
Il n'y avait donc ni fonctionnalité à préserver, ni dette technique à reprendre. Le projet part de zéro.

## 2. Environnement disponible

| Élément | Constat | Conséquence |
|---|---|---|
| Godot | Non installé, pas de GPU dans le conteneur | Impossible de *tester réellement* un projet Godot ici (le rendu sans tête de Godot ne produit pas d'image). |
| Node.js 22 + npm | Disponible (après ouverture du registre npm) | Chaîne de build JavaScript possible. |
| Chromium + Playwright | Disponible, WebGL2 via SwiftShader (rendu logiciel) | Je peux lancer le jeu, piloter des scénarios, capturer des images et lire la console. |
| Réseau | CDN et hébergeurs d'assets (Poly Haven, Sketchfab, jsDelivr…) bloqués ; seuls les registres de paquets sont ouverts | Pas de téléchargement de modèles ou de textures : tout l'art est **procédural**. |
| Audio | Pas de sortie son dans le conteneur | Le son est vérifié par mesure (niveau RMS du signal de sortie), pas à l'écoute. |

## 3. Décision de moteur

**Three.js r170 (WebGL2) + Web Audio, livré comme jeu web.**

Raisons :
1. **Testable ici.** C'est la condition posée (« ne pas déclarer une fonctionnalité terminée sans l'avoir testée »). Avec Godot, je n'aurais rien pu vérifier visuellement.
2. **Jouable immédiatement** dans n'importe quel navigateur, sans installation, et partageable par un lien.
3. **Shaders sur mesure partout** : le ciel, la mer, les feuillages, les entités sont des shaders écrits pour ce projet. C'est là que se joue une direction artistique singulière, plus que dans des assets génériques.
4. **Son génératif** : Web Audio permet une partition qui réagit en continu au joueur (immobilité, yeux fermés, progression) — impossible avec des pistes figées.

Le coût : pas d'éditeur visuel, pas de lightmaps ni d'ombres précalculées, et le rendu de la réflexion
double le coût de la scène. Si le projet doit passer sur Godot plus tard, toute la conception
(systèmes, shaders GLSL, écriture, sons) est portable : les shaders se traduisent presque ligne à ligne
en langage de shader Godot.

## 4. Pourquoi tout est procédural

Ce n'est pas seulement une contrainte réseau. Pour ce jeu, c'est le bon choix :
- un **langage visuel unique** (aucun mélange d'assets de sources différentes) ;
- le décor peut **respirer et réagir** (chaque vertex et chaque pixel connaît le temps, la position du joueur, son immobilité) ;
- poids minime (≈ 670 Ko pour tout le jeu), aucune question de licence.

Ce qui est généré : arbres (troncs effilés récursifs, racines de mangrove, feuilles instanciées),
montagnes flottantes (icosphères déplacées par bruit), colonnade antique (tour + extrusion, cannelures),
ciel (nébuleuse à domaine déformé + étoiles), mer-miroir, entités, galaxie, et toute la musique.

## 5. Limites identifiées

- **Performances réelles non mesurées sur GPU.** Le conteneur rend en logiciel (≈ 1,5–2 images/s).
  Le budget mesuré par image est d'environ 80–120 appels de dessin, 0,4–0,75 M de triangles et
  180 k particules (réflexion comprise) : confortable pour une carte graphique récente, à surveiller
  sur un GPU intégré. Une qualité adaptative descend automatiquement d'un cran si la moyenne passe
  sous ~26 images/s.
- **Pas d'ombres portées** (choix assumé : le monde est éclairé par l'émission, la brume et la lumière de l'Iris).
- **Pas de sauvegarde** : la tranche verticale dure ~20 minutes.
- **Mobile non pris en charge** (clavier + souris requis).
