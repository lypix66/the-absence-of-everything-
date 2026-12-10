---
name: narrative
description: Écrire, réviser ou vérifier des dialogues, choix, répliques ambiantes et objectifs de THE ABSENCE OF EVERYTHING au format DialogueSystem, en protégeant les répliques canoniques de l'auteur. À utiliser pour tout texte en jeu ou toute structure d'acte.
---

# Narration

## Quand l'utiliser
Tout texte visible en jeu : dialogues, choix, répliques ambiantes des habitants, commentaires de Kai, objectifs, narration intérieure. Également pour restructurer un acte.

## Prérequis à lire
- `AI_KNOWLEDGE/NARRATIVE-CANON.md` ;
- l'en-tête de `src/systems/DialogueSystem.js` (format) ;
- `src/worlds/threshold/story.js` (style existant) ;
- `references/dialogue-format.md`.

## Procédure
1. **Intention.** Ce que la scène doit faire ressentir ou comprendre, en une phrase, et sa place dans l'arc de Kai.
2. **Écriture** dans `story.js` :
   - répliques courtes, de 170 caractères au plus ;
   - choix de 2 à 4 options avec un `id` stable et une branche `silence` ;
   - expressions de Kai (`expr`) qui accompagnent le texte.
3. **Contrôle :** `npm run check:story`. Il vérifie les locuteurs, la forme des étapes, les expressions, la longueur, les `id` dupliqués, et la présence mot pour mot des répliques canoniques (`tools/studio/canon-lines.json`).
4. **Branchement** (Gameplay Developer) : les nouveaux `call` et drapeaux sont décrits dans le rapport.
5. **Lecture à voix haute :** relire la séquence entière de chaque personnage dans l'ordre. Rythme, répétitions, cohérence de voix.
6. **Test en jeu :** `node tools/shoot.cjs story <dossier>` (le sauteur automatique choisit l'option `OPT`, 0 par défaut).

## Règles du canon
- **Jamais** reformuler, déplacer hors de son acte ou supprimer une réplique de `canon-lines.json`. Seul l'auteur ajoute une ligne canonique.
- Le jeu pose la question sans y répondre. Ni prêche ni dogme.
- Français : guillemets « », points de suspension « ... » (comme dans le canon), tutoiement Kai et joueur.

## Validation
- [ ] `npm run check:story` : 0 erreur.
- [ ] `story` passe jusqu'à `NEXT WORLD` si la structure a changé.
- [ ] Extrait des répliques modifiées (avant et après) dans le rapport.

## Références
- `references/dialogue-format.md` : format complet, avec exemples.
- `references/voices.md` : voix de chaque personnage.
