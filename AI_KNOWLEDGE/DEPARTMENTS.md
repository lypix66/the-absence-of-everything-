# Départements : qui utilise quoi, et comment

_Phase 03 du studio, 11 décembre 2026. Code : `src/production/`. Bac à sable : `dist/studio.html`._

## Principe
Les départements ne s'appellent pas directement. Ils communiquent par **un bus d'événements** (`src/production/core/EventBus.js`) et par **des adaptateurs** vers les systèmes du jeu, qui restent inchangés (`Player`, `Input`, `DialogueSystem`, `GazeSystem`, `BlinkSystem`, `SaveSystem`, `AudioEngine`, `Engine`).

- Un événement est nommé `<département>.<fait>` : `puzzle.solved`, `dimension.enter`…
- On écoute un espace entier avec `bus.on('puzzle.*', f)`, ou tout avec `'*'`.
- Un écouteur qui plante est isolé : les autres sont quand même appelés.
- `bus.history`, `bus.count(nom)`, `bus.last(nom)` et `await bus.wait(nom)` servent aux tests.

Conséquence : on peut retirer l'audio ou les VFX sans casser le gameplay. Les tests le font d'ailleurs : la suite unitaire construit chaque département seul.

## Carte des modules
| Département | Modules | Propriétaire |
|---|---|---|
| Monde | `world/MapSpec.js` (format + validation), `MapAssembler.js` (carte → scène + collisions), `CollisionWorld.js`, `Dimensions.js` | Level Designer, Environment Artist |
| Personnages | `characters/Skeleton.js`, `CharacterFactory.js`, `AnimationLibrary.js`, `Animator.js`, `FaceController.js`, `Navigation.js`, `Behavior.js`, `Character.js` | 3D Artist (modèle, rig), Gameplay Developer (animation, IA) |
| Gameplay | `gameplay/InteractionSystem.js`, `PuzzleSystem.js`, `Progression.js`, `SaveStore.js` | Gameplay Developer |
| Narration | `narrative/DialogueGraph.js`, `Condition.js`, `Personality.js`, `ConversationManager.js`, `TriggerSystem.js`, `content/dialogues/*.json` | Narrative Designer |
| Audio | `audio/AudioDirector.js`, `MusicPlan.js` | Audio Designer |
| VFX | `vfx/Shaders.js`, `Particles.js`, `PerceptionPass.js`, `VFXDirector.js` | 3D Artist (shaders), Optimization Engineer (coût) |
| Performance | `perf/PerfMonitor.js`, `SceneAudit.js` | Optimization Engineer |
| Tests | `tests/unit/*`, `tests/browser/*`, `tests/baselines/*` | QA Engineer |
| Contenu de démo | `content/demo-content.js` (non canonique) | Level Designer + Narrative Designer |

## Contrats d'événements
| Événement | Émis par | Utilisé par |
|---|---|---|
| `zone.enter` / `zone.exit` `{id}` | intégration (via `map.zoneAt`) | Triggers (`zone`), Audio (`setAmbience`) |
| `interact.focus` / `blur` / `exit` / `gazeProgress {k}` | InteractionSystem | VFX (lueur), UI |
| `interact.use` / `aligned` / `blink` / `still` / `enter` `{id}` | InteractionSystem | Puzzles (`feed`), Narration (ouvrir un dialogue), Audio (`chime`) |
| `puzzle.progress {id,k}` / `failed` / `reset` / `solved` | PuzzleSystem | Progression (`completeOn`), VFX (étincelles, ondulation, vision double), Audio (`solve` sur la mesure, `fail`), Monde (dissolution) |
| `story.beat` / `available` / `ending` | Progression | Sauvegarde (point de contrôle), Triggers, Audio (intensité) |
| `dialogue.start` / `line` / `choice` / `react` / `end` | ConversationRunner | Audio (`duck`), Personnages (bouche, expression), Progression |
| `conversation.start` / `interrupted` / `end` | ConversationManager | Personnages, UI |
| `npc.expression` / `npc.stepAside` | Character, Personality | Audio (pas), VFX |
| `trigger.fired {id}` | TriggerSystem | tests, journal |
| `dimension.leave` / `progress {k}` / `enter {id}` | DimensionManager | VFX (distorsion), Audio (`transition`, `setMood`) |
| `player.eyesReopened`, `player.respawn` | intégration (BlinkSystem, `map.fellOut`) | Audio (`blink`), Interactions (`blink`) |
| `save.flag` / `written` / `loaded` / `error` | SaveStore | Puzzles, Narration (conditions) |
| `music.start` / `beat` / `mood`, `audio.*` | AudioDirector | VFX (synchro au tempo), tests |
| `vfx.burst` / `vfx.ripple` (entrée), `vfx.played` (sortie) | n'importe qui / VFXDirector | tests |

## Comment chaque département utilise les autres
**Monde.**
- Fournit à tous `collision` (au format `world` du `Player` : `groundHeight`, `collide`), `heightAt`, `zoneAt`, `spawn()`, `emitters` (sources sonores) et `doors`.
- Les Dimensions écrivent dans les uniforms `G`, `engine.fx`, le ciel et la gravité du joueur.
- Le Monde n'appelle aucun autre département.

**Personnages.**
- Utilisent la grille de navigation construite depuis `CollisionWorld` (`new NavGrid(map.collision, { bounds, cell: 0.5 })`). Le sol vient de `heightAt`.
- Les comportements lisent les positions (joueur, cibles) et émettent `npc.*`.
- Un `Character` expose l'interface acteur du `DialogueSystem` du jeu (`headPosition`, `setSpeaking`, `setExpression`). Les dialogues existants peuvent donc l'utiliser sans modification.

**Gameplay.**
- `InteractionSystem` lit la caméra et `collision.raycast` (occlusion).
- `toGazeTarget()` et `toBlinkShift()` produisent les formats du `GazeSystem` et du `BlinkSystem` du jeu.
- `PuzzleSystem` et `Progression` écrivent leurs états dans `SaveStore` (drapeaux `puzzle.<id>.*`, `beat.<id>`).
- `SaveStore` lit l'ancienne sauvegarde `aoe.save.chapter1` en lecture seule (`importLegacy`) : il ne l'écrase jamais.

**Narration.**
- Les conditions des dialogues et des déclencheurs lisent `SaveStore` (drapeaux), `Personality` (`trust.<id>`) et `Progression`.
- `DialogueGraph.toSteps()` compile un graphe vers le format du `DialogueSystem` du jeu. C'est la voie d'intégration dans le Chapitre I.
- `ConversationRunner` est la voie du bac à sable.
- Les réactions (`react`) changent l'humeur (`Personality`) puis l'expression du visage (`FaceController`).
- `TriggerSystem` peut lancer un dialogue, changer de dimension, poser un drapeau ou émettre un événement.

**Audio.**
- N'écoute que le bus (`D.map(événement, son, {quantize})`) et les positions des émetteurs du Monde.
- L'occlusion vient de `collision.raycast`.
- Tout passe par l'`AudioEngine` du jeu : mêmes bus, mêmes instruments, aucun fichier audio.

**VFX.**
- N'écoute que le bus (`VFXDirector`) et l'état des yeux (`setEyes`).
- `PerceptionPass.install(engine)` s'insère juste avant la passe finale du compositeur du jeu ; elle est désactivée quand rien n'est actif (coût nul).
- `dissolve()` et `transform()` s'ajoutent aux matériaux sans casser un `onBeforeCompile` existant.

**Performance.**
- Lit `renderer.info`, la scène et la mémoire ; ne modifie rien.
- `evaluate(profil)` compare aux budgets `mobile-low`, `mobile-mid` et `desktop`.

**Tests.**
- Les tests unitaires utilisent les modules directement.
- Les tests navigateur pilotent `window.__studio` : `advance`, `teleport`, `lookAt`, `keys`, `use`, `talk`, `setEyes`, `audit`, `state`…

## Recette : ajouter un contenu
1. **Carte.** Écrire une `MapSpec` (voir `content/demo-content.js`), puis `npm run check:production` pour la valider.
2. **Énigme.** Déclarer les interactions (`kind: 'gaze' | 'use' | 'blink' | 'still' | 'proximity'`), puis l'énigme (`sequence`, `set`, `toggles`, `event`, `still`) avec ses `requires`.
3. **Récit.** Ajouter un beat de `Progression` avec `completeOn: 'puzzle.solved'` et `match: { id }`.
4. **Dialogue.** Écrire un graphe JSON dans `content/dialogues/`. La validation refuse :
   - une réplique canonique reformulée (similarité > 0,75) ;
   - une réplique de plus de 170 caractères ;
   - un nœud inaccessible ;
   - une expression inconnue.
5. **Son et image.** `D.map('puzzle.solved', 'solve', { quantize: 4 })`. Les VFX suivent automatiquement.
6. **Test.** Ajouter un `s.check(...)` dans `tests/browser/studio.test.cjs`, qui mesure un résultat (position, compteur d'événements, pixels, RMS).

## Limites (vraies, au 11/12/2026)
- **Images/s non mesurables** ici : le rendu est SwiftShader, sur CPU. Les budgets de rendu (appels, triangles, textures, programmes) sont mesurés ; la fluidité devra l'être sur le S24.
- **Rien n'est branché dans le Chapitre I.** L'intégration passe par les adaptateurs ci-dessus, sur une branche dédiée, après validation de l'auteur.
- **Contenu de démo non canonique** (« quartier des lanternes », la gardienne).
- **Visages et capuches simples** : les morphs fonctionnent, mais le modelé reste rudimentaire.
