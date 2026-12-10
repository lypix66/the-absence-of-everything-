# Recettes d'atmosphère (valeurs de départ, à ajuster sur capture)

| Intention | uFogColor | uFogSun | uFogDensity | Iris (uSunDir.y) | Remarque |
|---|---|---|---|---|---|
| Crépuscule doux (Le Seuil, actes I à III) | `#2a1a3c` | `#e9a37f` | 0.0009 à 0.002 | 0.18 | émissifs dorés, bloom 0,5 |
| Irréel (acte IV) | dérive vers `#3a1f5a` | `#ff7ac0` | ×1,6 | inchangé | `uReality` 0 → 0,85, `uWarp` léger |
| Cosmique (observatoire, Entité) | `#120a24` | `#40e0ff` | 0.0006 | 0.35 | étoiles, cyan dominant |
| Création (Monde II) | `#1a1440` | `#ffb347` | 0.0012 | 0.1 | matière qui se fige au regard |
| Néant doux (fin A) | vers `#0d0818` | `#f4f0ff` | ×2 | | silence 0,45, jamais de noir total |

Règles :
- une seule direction de lumière dominante ;
- le brouillard porte la couleur du ciel à l'horizon ;
- les transitions durent au moins 3 s (`gtween`).
