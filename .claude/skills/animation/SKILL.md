---
name: animation
description: Animer en code — marche, flottement, gestes, expressions, respiration du monde, transitions de caméra et cinématiques douces, tweens en temps de jeu. À utiliser pour tout mouvement de personnage, d'objet ou de caméra (pas de squelette ni de fichier d'animation dans ce projet).
---

# Animation procédurale

## Quand l'utiliser
Faire bouger un acteur, un objet ou la caméra : marche, gestes, apparition, révélation, transition. Le projet n'a **ni squelette ni clip importé**. Tout est procédural, ce qui le garde léger et facile à modifier depuis un téléphone.

## Prérequis à lire
`AI_KNOWLEDGE/ARCHITECTURE.md` (temps de jeu), `src/core/time.js`, `src/core/noise.js` (`damp`, `smoothstep`, `lerp`).

## Outils
| Besoin | Outil |
|---|---|
| Suivre une cible en douceur, indépendamment des images/s | `x = damp(x, cible, lambda, dt)` |
| Transition scriptée (révélation, fondu) | `await gtween((k) => { ... }, ms)`, avec `k` de 0 à 1 en temps de jeu |
| Attendre | `await gwait(ms)` : la pause fige l'attente. **Jamais `setTimeout`** |
| Cycle (marche, respiration, flottement) | `sin(t * f + phase)` avec une phase par instance |
| Animation de masse (feuilles, herbe, robes) | dans le vertex shader (skill `shaders`), via `uTime` |

## Recettes
- **Marche d'habitant :** balancement de robe (vertex, `walkU`), oscillation verticale `abs(sin(t * 2π * cadence)) * 0.03`, rotation de la tête vers le joueur avec `damp`.
- **Flottement de Kai :** `y = base + sin(t * 1.3) * 0.06`, inclinaison selon la vitesse, écharpe en retard.
- **Geste :** une enveloppe `smoothstep(0, 0.2, k) * (1 - smoothstep(0.8, 1, k))` appliquée à un pivot de bras.
- **Révélation :** `gtween` de 2 à 4 s sur l'échelle ou `uShow`, avec un easing en sortie (`1 - (1 - k)^3`).

## Confort (obligatoire)
- Jamais de rotation de caméra imposée au joueur sans qu'il l'ait déclenchée.
- Un cadrage de dialogue se fait par une aide de visée douce (`damp`), jamais par un saut.
- Pas de secousse d'écran ; pas de fondu plus rapide que 250 ms.

## Validation
- [ ] Capture ou séquence de captures (`shoot.cjs` avec `gsleep` entre les vues).
- [ ] Le comportement est identique en `debug=fast` (dt = 0,25), ce qui prouve que l'animation dépend de `dt` et non du nombre d'images.
- [ ] `npm test` passe.

## Références
- `references/easing.md` : courbes d'easing utilisées.
