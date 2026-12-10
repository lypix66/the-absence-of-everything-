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
