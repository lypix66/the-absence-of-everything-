# Bible artistique

Sources : `docs/02-DIRECTION-ARTISTIQUE.md`, les planches de `docs/references/` (fournies par l'auteur ; elles font foi) et le prompt 02.

## Palette (seules couleurs dominantes autorisées)
| Rôle | Couleur | Exemple hex |
|---|---|---|
| Ombres profondes | bleu nuit | `#120a24`, `#1a1440` |
| Masses | violet | `#3a2266`, `#5b3a8c` |
| Accents chauds | magenta, rose | `#d43a8a`, `#ff7ac0` |
| Lumière vivante | cyan, turquoise | `#40e0ff`, `#2ec8b4` |
| Feu, lanternes | orange doré | `#ffb347`, `#ff9a3c` |
| Sacré, révélation | blanc irisé | `#f4f0ff` avec reflets |

- Le brouillard est violet-rose (`uFogColor` `#2a1a3c`, `uFogSun` `#e9a37f`).
- Le noir pur est interdit.
- Pas de gris neutre au-dessus de 20 % de l'image.

## Formes
- **Organique d'abord.** Courbes, arcs, dômes, profils tournés (`LatheGeometry`), pierres irrégulières (`wobblyBox`). Les arêtes vives sont l'exception.
- **Interdits :**
  - cubes comme bâtiments finis ;
  - carte vide ;
  - répétition visible (même module plus de 3 fois dans le champ sans variation d'échelle, de rotation ou de couleur) ;
  - flash agressif ;
  - mouvement de caméra imposé.
- **Densité plutôt que taille.** Une rue courte et pleine vaut mieux qu'une avenue vide. À tout point du parcours, le joueur doit voir au moins :
  - 1 source lumineuse ;
  - 1 élément vivant (habitant, végétation animée, eau) ;
  - 1 repère lointain (temple, observatoire ou Iris).
- **Lisibilité mobile.** Silhouettes fortes, contraste de valeur entre le chemin et le décor, chemin principal plus clair.

## Lumière
- L'Iris (le soleil du monde) donne la direction dominante, chaude et rasante.
- Lanternes et runes : émissifs dorés ou cyan qui « respirent » (`uBreath`).
- Pas plus de 4 lumières dynamiques (voir ENGINE.md). Le reste est émissif.

## Personnages
- **Kai.**
  - Coque émaillée blanc cassé, usée.
  - Écran-visage sombre aux yeux cyan.
  - Écharpe rouge, lierre sur la coque.
  - Il est lisible à 10 m grâce aux yeux et à l'écharpe.
- **Habitants.** Robes amples, capuches, masques de céramique, couleurs de la palette ; jamais de visage humain réaliste.

## Validation (Art Director)
Une modification visuelle est acceptée si :
1. des captures avant et après existent (`tools/shoot.cjs city` ou `tools/studio/smoke.cjs`) ;
2. la palette est respectée ;
3. aucun interdit n'apparaît ;
4. les budgets de PERFORMANCE.md sont tenus.
