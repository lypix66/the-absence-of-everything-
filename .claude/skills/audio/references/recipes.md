# Recettes sonores

| Son | Recette |
|---|---|
| Mer | `noiseBed({ type: 'lowpass', freq: 500, gain: 0.11, lfoRate: 0.08 })`, houle par un LFO lent sur le gain |
| Vent | `noiseBed({ type: 'bandpass', freq: 900, q: 0.4, gain: 0.04 })`, fréquence modulée lentement |
| Foule (marché) | `noiseBed` bande 300 à 1200 Hz, plus des `murmur` épars en `pan` aléatoire |
| Temple | `choir([62, 69, 74], { vowel: 'o' })`, réverbération longue, cloche rare `bell(NOTE(74))` |
| Cosmos | `pad` en quintes lentes, filtre qui s'ouvre avec `uIris`, scintillements `tick` |
| Fontaine, cascade | `spatialNoise(pos, { type: 'highpass', freq: 1800, gain: 0.1, ref: 6 })` |
| Révélation | `revelation(baseMidi)` : arpège de cloches montant |
| Yeux fermés | `setEyesClosed(v)` : passe-bas sur l'ambiance, sources proches mises en avant, `heartbeat` discret |
