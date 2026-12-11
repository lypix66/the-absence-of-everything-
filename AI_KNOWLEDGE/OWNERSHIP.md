# Propriété des fichiers et parallélisme

L'agent principal (le **Directeur**, défini dans CLAUDE.md) découpe le travail et confie chaque tâche à un spécialiste.

## Règles de parallélisme
1. Deux tâches tournent en parallèle **seulement si leurs ensembles de fichiers modifiés sont disjoints**. Le Directeur écrit la liste des fichiers dans la consigne de chaque agent.
2. Un fichier a **un propriétaire principal** (table ci-dessous). Un autre agent peut proposer une modification dans son rapport, mais il ne l'écrit pas, sauf si le Directeur lui attribue explicitement ce fichier pour cette tâche.
3. Les fichiers « carrefour » (`Threshold.js`, `main.js`, `index.html`, `story.js`) ne sont jamais modifiés par deux agents dans la même vague. Le Directeur les sérialise.
4. Les agents en lecture seule (QA, revue de l'Art Director, audit de l'Optimization Engineer) peuvent toujours tourner en parallèle.
5. Pour un travail parallèle lourd, chaque agent utilise un **worktree isolé** (option `isolation: "worktree"`). Le Directeur fusionne les résultats l'un après l'autre et relance `npm test` après chaque fusion.

## Propriétaires principaux
| Fichiers | Propriétaire | Contributeurs fréquents |
|---|---|---|
| `src/worlds/*/City.js`, `buildings.js`, `nature.js`, `Ground.js` | Environment Artist | Level Designer (implantation), 3D Artist |
| `src/worlds/*/geo.js`, `props.js`, `materials.js`, `examples` de modèles | 3D Artist | Environment Artist |
| Implantation, parcours, collisions, points de contrôle (sections layout de `Threshold.js`) | Level Designer | Gameplay Developer |
| `src/core/*`, `src/systems/*`, `src/main.js`, logique de `Threshold.js`, `src/ui/*`, `src/index.html` | Gameplay Developer | |
| `src/actors/*` (code), animations | Gameplay Developer | 3D Artist (formes), Narrative Designer (comportements) |
| `src/worlds/*/story.js`, `docs/06-*`, `tools/studio/canon-lines.json` (ajouts seulement, sur ordre de l'auteur) | Narrative Designer | |
| `src/audio/*`, `src/worlds/*/*Audio.js` | Audio Designer | |
| `src/render/*`, `tools/studio/budgets.json` | Optimization Engineer | 3D Artist (shaders) |
| `tools/*.cjs`, `tools/studio/*` (hors budgets et canon), `.github/workflows/*` | QA Engineer | |
| `AI_KNOWLEDGE/ART-BIBLE.md`, `docs/02-*`, `docs/references/*` | Art Director | |
| `src/production/world/*`, `content/demo-content.js` (carte) | Level Designer | Environment Artist |
| `src/production/characters/Skeleton.js`, `CharacterFactory.js` | 3D Artist | Gameplay Developer |
| `src/production/characters/` (animation, visage, navigation, comportements), `gameplay/*` | Gameplay Developer | Narrative Designer (comportements) |
| `src/production/narrative/*`, `content/dialogues/*` | Narrative Designer | |
| `src/production/audio/*` | Audio Designer | |
| `src/production/vfx/*` | 3D Artist | Optimization Engineer (coût) |
| `src/production/perf/*` | Optimization Engineer | |
| `src/production/core/EventBus.js`, `sandbox/*` (fichiers carrefour de la couche de production) | Directeur | sérialisés |
| `src/worlds/district/plan.js` | Level Designer | Environment Artist, Narrative Designer (répliques) |
| `src/worlds/district/build.js` | Environment Artist | Level Designer (collisions), 3D Artist |
| `src/worlds/district/District.js` | Gameplay Developer | Optimization Engineer |
| `src/procgen/evolution/TreeGenerator.js`, `FloraGenerator.js` | Environment Artist | 3D Artist |
| `src/procgen/evolution/LandformGenerator.js` | Environment Artist | Level Designer (collisions) |
| `src/procgen/evolution/ArchitectureKit.js` | 3D Artist | Environment Artist |
| `src/procgen/evolution/Atmosphere.js` | Art Director (valeurs) | Optimization Engineer (coût) |
| `src/production/characters/Wardrobe.js` | 3D Artist | Art Director |
| `src/worlds/lab/plan.js` | Level Designer | Environment Artist |
| `src/worlds/lab/build.js` | Environment Artist | Level Designer, 3D Artist |
| `src/worlds/lab/Lab.js`, `ZoneD.js` | Gameplay Developer | Narrative Designer (répliques du labo) |
| `tests/unit/*`, `tests/browser/*`, `tests/baselines/*` | QA Engineer | chaque département ajoute ses tests |
| `CLAUDE.md`, `.claude/settings.json`, `.claude/hooks/*`, `.claude/agents/*` | Directeur, après validation de l'auteur | |

## Rapport de fin de tâche (tous les agents)
```
FAIT : ...
FICHIERS MODIFIÉS : ...
TESTS LANCÉS : commande, résultat (copié, pas résumé)
NON FAIT / RISQUES : ...
DOCUMENTATION MISE À JOUR : ...
```
