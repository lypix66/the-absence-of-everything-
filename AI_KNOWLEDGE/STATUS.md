# État du projet

_Mis à jour : 10 décembre 2026, phase 02 du studio._

## Jouable
- **Chapitre I « Le Seuil ».** 6 actes, 2 fins, ~25 min, testé de bout en bout par `tools/shoot.cjs story`. Rapport : `docs/07-RAPPORT-FINAL.md`.
- **Monde II « La Création ».** Court.
- **Ancien Monde I « L'Éveil ».** Conservé (`?world=awakening`).

## Outils de production (phase 02, branche `studio/phase-02-procedural-3d`, non fusionnée)
- Générateurs procéduraux `src/procgen/` + démo `dist/procgen.html` (rue, nature). Voir `PROCGEN.md`.
- Import d'assets avec contrôle de licence et catalogue, export GLB des générateurs. Voir `ASSETS.md`.
- **Pas encore utilisés par le jeu.**

## Points faibles connus (repris du rapport final)
- Habitants stylisés, simples de près.
- Salle du temple sobre.
- Pas de zone de forêt dédiée.
- Fluidité réelle jamais mesurée sur téléphone.
- APK signé avec la clé debug.

## Prochaines phases (proposées, non commencées)
1. **Reconstruction de la ville** avec les générateurs de `src/procgen/`, après validation de la démo par l'auteur.
2. **Compteur de performance en jeu** (`?debug=fps`), pour mesurer sur le S24.
3. **Signature de release** avec une clé stockée dans les secrets GitHub (si publication sur le Play Store).
4. **Monde III.**
