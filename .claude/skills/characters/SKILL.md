---
name: characters
description: Créer ou modifier un personnage (Kai, habitants, PNJ nommés, Entité) — silhouette procédurale, visage, matériaux, comportement, routines, réactions au joueur, branchement dialogue. À utiliser pour tout acteur de src/actors ou tout PNJ ajouté à un monde.
---

# Personnages

## Quand l'utiliser
Nouveau PNJ, refonte de l'apparence ou du comportement de Kai ou des habitants, nouvel acteur scénarisé.

## Prérequis à lire
- `AI_KNOWLEDGE/NARRATIVE-CANON.md` (qui est qui) et `ART-BIBLE.md` (section Personnages).
- `src/actors/Kai.js` et `src/actors/Inhabitant.js`.
- `references/actor-contract.md`.

## Procédure
1. **Fiche personnage** : rôle dans l'histoire, voix (`pitch` de `murmur`), silhouette distinctive, couleur dominante, routine, 3 réactions au joueur.
2. **Silhouette** (skill `procedural-modeling`) : la silhouette doit être reconnaissable en ombre chinoise à 10 m. Habitants : robe, capuche, masque ; jamais de visage humain réaliste.
3. **Contrat d'acteur** : `headPosition()`, `setSpeaking(v)`, `setExpression(e)`, `update(dt, ctx)`. C'est ce qui permet au `DialogueSystem` de cadrer la caméra et d'animer la parole.
4. **Comportement** : routine (chemin ou pause, `pathOnce`, `hold`), réaction de proximité (tourner la tête, s'écarter), gestes (`gestureDo`). Tout se fait en temps de jeu.
5. **Dialogue** : enregistrer le locuteur (`this.dialog.speaker(id, { name, actor, ... })` dans le monde), écrire les répliques (skill `narrative`), ajouter une cible « Parler » au `GazeSystem`.
6. **Performance** : `mergeByMaterial`, calque 1 (hors reflet), masquage au-delà de `cullDistance`, 2 matériaux au plus.

## Kai : règles spécifiques
- **8 expressions :** `neutral`, `curious`, `happy`, `perplexed`, `sad`, `surprised`, `thoughtful`, `worried`. Chacune est définie par œil `[hauteur, largeur, pente de paupière, sourire]` dans `EXPR`. Une nouvelle expression doit être testée en gros plan avec `node tools/portraits.cjs <dossier>`.
- Il suit le joueur sur le côté. Il ne se téléporte que hors champ et à plus de 30 m.
- Il peut se tromper, et il est drôle sans le vouloir. Il ne fait jamais la morale.

## Validation
- [ ] Capture en gros plan (`tools/portraits.cjs`) et en situation (`shoot.cjs city`).
- [ ] `npm test` passe (budgets : un acteur coûte au plus 4 appels de rendu).
- [ ] Le dialogue fonctionne (`shoot.cjs story` sur la zone).

## Références
- `references/actor-contract.md` : interface et cycle de vie d'un acteur.
