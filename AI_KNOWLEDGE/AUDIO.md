# Audio

**Tout est procédural** (Web Audio API) : aucun fichier son dans le dépôt. Moteur : `src/audio/AudioEngine.js`. Chapitre I : `src/worlds/threshold/CityAudio.js`.

## Bus
`master` regroupe `music`, `amb` (ambiances) et `sfx`, avec une réverbération à convolution (impulsion générée). Volume réglable dans la pause ; il est mémorisé.

## Briques
| Méthode | Usage |
|---|---|
| `bell(freq, opts)` | cloche FM (événements, carillons) |
| `pad(freqs, opts)` | nappe de dents de scie filtrées, désaccordées |
| `choir(freqs, opts)` | chœur à formants (voyelles) |
| `noiseBed(opts)` | lit de bruit filtré (mer, vent, foule) |
| `spatialNoise(pos, opts)`, `spatialTone(pos, freq)` | sources HRTF positionnées (fontaine, cascades) |
| `kaiVoice(text)` | voix de Kai : bips modulés par le texte |
| `murmur(text, opts)` | voix des habitants : formants sans mots |
| `footstep`, `stoneStep` | pas selon la surface |
| `setEyesClosed(v)` | yeux fermés : filtre passe-bas, et les sons proches passent devant |
| `setSilence(level, t)` | vers le silence (finale) |

## Zones du Chapitre I (`CityAudio.js`)
- Zones : `shore`, `city`, `market`, `garden`, `temple`, `void`, `obs`. Leurs poids sont calculés depuis la position du joueur et fondus en continu.
- La musique dépend de l'acte : nappe `warm`, désaccordée par `uReality` à l'acte IV, puis `cosmic` et `choir`.
- **Règle : jamais de silence total**, sauf le silence voulu de la fin A.

## Niveaux mesurés (`node tools/shoot.cjs cityaudio`, RMS de sortie, décembre 2026)
| Zone | RMS |
|---|---|
| Rivage | 0,0034 (gain de la mer relevé ensuite) |
| Belvédère | 0,0064 |
| Marché | 0,0076 |
| Place, jardin | 0,0093 |
| Observatoire | 0,0098 |
| Yeux fermés | 0,0151 |
| Temple | 0,0192 |

Cible : rester entre 0,004 et 0,03 en ambiance. Les dialogues doivent rester intelligibles, la musique s'abaisse pendant les répliques.

## Validation (Audio Designer)
1. `shoot.cjs cityaudio` : aucune zone sous 0,003, aucune au-dessus de 0,05.
2. Aucun clic audible : toujours utiliser `setTargetAtTime` ou des rampes, jamais de saut de gain.
3. Le nombre de nœuds reste borné : toute source créée est arrêtée et déconnectée.

## Couche de production (`src/production/audio/`, phase 03)
`AudioDirector` s'appuie sur l'`AudioEngine` du jeu, sans le modifier.
- **Événements → sons :** `map('puzzle.solved', 'solve', { quantize: 4 })`. Table `SFX` procédurale : chime, step, door, whoosh, solve, fail, blink, pulse, transition. `quantize` cale le son sur la mesure suivante.
- **Spatial :** `emitter({ pos, kind: 'tone'|'noise'|'drone', occluder })`, panner HRTF. Un occluder vrai ferme un passe-bas à 650 Hz.
- **Ambiances :** `defineAmbience` et `setAmbience`, avec fondu enchaîné.
- **Musique adaptative :** `startMusic(mood)`, couches pad, pulse, melody et choir ouvertes selon l'intensité (`LAYER_WINDOWS` dans `MusicPlan.js`), `setMood`, `stinger`, `duck` pendant les répliques. Planificateur à anticipation, appelé par `update()`.
- **Tests :** `tests/browser/audio.test.cjs` rend le son hors ligne (OfflineAudioContext, hasard fixé) et **mesure** :
  - intensité 0,05 / 0,5 / 1 : RMS 0,0215 / 0,0298 / 0,0479 ;
  - source à droite : gauche 0,0068, droite 0,0192 ;
  - occlusion : aigus 0,0176 → 0,0065 ;
  - ducking : 0,0248 → 0,0158.
