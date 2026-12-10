---
name: audio
description: Créer ou mixer le son de THE ABSENCE OF EVERYTHING en Web Audio procédural — ambiances par zone, musique adaptative, cloches, chœurs, voix synthétiques, pas, sources spatiales HRTF, effet yeux fermés. À utiliser pour tout son ou toute musique.
---

# Audio procédural

## Quand l'utiliser
Nouvelle zone, nouvel événement sonore, musique d'un acte, voix d'un personnage, mixage, ou correction d'un clic ou d'une saturation.

## Prérequis à lire
`AI_KNOWLEDGE/AUDIO.md` (bus, briques, zones, niveaux cibles), `src/audio/AudioEngine.js`, `src/worlds/threshold/CityAudio.js`.

## Procédure
1. **Intention** : émotion, zone, élément qui guide le joueur (un son qui attire vers un lieu).
2. **Construire avec les briques** : `noiseBed` (lit), `pad` ou `choir` (harmonie), `bell` (événement), `spatialNoise` ou `spatialTone` (source localisée), `murmur` ou `kaiVoice` (voix). Voir `references/recipes.md`.
3. **Zone** : ajouter la zone ou son poids dans `CityAudio` (calcul depuis la position), avec un fondu entre zones.
4. **Adaptation** : relier aux états de jeu. Acte, `uReality`, yeux fermés (`setEyesClosed`), silence (`setSilence`).
5. **Mesure** : `node tools/shoot.cjs cityaudio <dossier>` donne le RMS par zone.
6. **Hygiène** :
   - toute source a un `stop()` et un `disconnect()` ;
   - les gains passent par `setTargetAtTime` ou des rampes ;
   - les sons répétés (pas, cloches) sont limités en polyphonie.

## Harmonie
Modes doux : ré dorien, la éolien, fa lydien pour la révélation. Les cloches suivent des rapports inharmoniques FM (`ratio` 3,51). Désaccord progressif à l'acte IV.

## Validation
- [ ] RMS de chaque zone entre 0,003 et 0,05 ; tableau avant et après.
- [ ] Pas de clic ni de saturation : le limiteur (`audio.limiter`) ne doit pas travailler en continu. Écoute finale sur téléphone par l'auteur, car le cloud n'a pas de haut-parleur.
- [ ] `npm test` passe.

## Références
- `references/recipes.md` : recettes de sons (mer, vent, foule, temple, cosmos, cœur).
