# Courbes d'easing

| Nom | Formule (k de 0 à 1) | Usage |
|---|---|---|
| smooth | `k*k*(3-2k)` | défaut |
| out-cubic | `1-(1-k)^3` | apparitions |
| in-out-sine | `0.5-0.5*cos(πk)` | transitions de caméra, fondus |
| out-back léger | `1+2.2*(k-1)^3+1.2*(k-1)^2` | gestes vivants (Kai) |
| bell | `sin(πk)` | pulsation unique |
