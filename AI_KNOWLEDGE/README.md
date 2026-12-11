# AI_KNOWLEDGE — mémoire persistante d'ABSOLUTE STUDIO AI

Ce dossier est la mémoire du studio. Chaque session Claude, et chaque agent spécialiste, la lit avant de travailler. C'est ce qui permet de reprendre le projet depuis un téléphone, dans une session cloud neuve, sans rien réexpliquer.

| Fichier | Contenu | Agent responsable |
|---|---|---|
| [GOVERNANCE.md](GOVERNANCE.md) | **Constitution du studio** (texte de l'auteur) : autorité de l'auteur, hiérarchie des instructions, définition de « terminé ». À lire en premier | Tous |
| [PROJECT_DECISIONS.md](PROJECT_DECISIONS.md) | Registre des décisions (article 6) : problème, options, choix, justification, conséquences, **statut de validation par l'auteur** | Directeur (ajout seulement) |
| [00-AUDIT-PHASE-01.md](00-AUDIT-PHASE-01.md) | État vérifié du dépôt (moteur, dépendances, CI, mobile) | Directeur technique |
| [ARCHITECTURE.md](ARCHITECTURE.md) | Carte des modules, flux d'une image, API internes | Gameplay Developer |
| [ENGINE.md](ENGINE.md) | Three.js r170 tel qu'utilisé ici : shaders patchés, uniforms, calques, post-traitement | Gameplay Developer / 3D Artist |
| [ART-BIBLE.md](ART-BIBLE.md) | Palette, formes, règles visuelles, interdits | Art Director |
| [NARRATIVE-CANON.md](NARRATIVE-CANON.md) | Thèmes, personnages, arc de Kai, répliques imposées | Narrative Designer |
| [AUDIO.md](AUDIO.md) | Moteur audio procédural, zones, mixage | Audio Designer |
| [PERFORMANCE.md](PERFORMANCE.md) | Budgets mesurés, profils de qualité, règles mobiles | Optimization Engineer |
| [PIPELINE.md](PIPELINE.md) | Build, tests, CI, APK, branches, points de restauration | QA Engineer |
| [ASSETS.md](ASSETS.md) | Politique de licences, sources autorisées, pipeline d'import, catalogue | 3D Artist / Environment Artist |
| [PROCGEN.md](PROCGEN.md) | Système de production 3D procédurale (`src/procgen/`) : générateurs, règles, démo, export GLB | Environment Artist / Level Designer / 3D Artist |
| [DEPARTMENTS.md](DEPARTMENTS.md) | Couche de production (`src/production/`) : contrats d'événements, comment chaque département utilise les autres, recette d'ajout de contenu | Directeur |
| [OWNERSHIP.md](OWNERSHIP.md) | Qui modifie quels fichiers, règles de parallélisme | Directeur (agent principal) |
| [CLOUD-LIMITS.md](CLOUD-LIMITS.md) | Ce que l'environnement cloud permet ou non | Tous |
| [DECISIONS.md](DECISIONS.md) | Ancien journal des décisions, historique du 9 au 11/12/2026 (remplacé par PROJECT_DECISIONS.md) | — |
| [STATUS.md](STATUS.md) | Où en est le jeu, prochaines étapes | Directeur |

## Règles d'écriture
- **Vérité vérifiée uniquement.** Une affirmation sur le code cite le fichier. Une mesure cite la commande qui l'a produite et la date.
- **Court et à jour.** Quand le code change, l'agent qui l'a changé met à jour la fiche concernée dans le même commit.
- **PROJECT_DECISIONS.md ne se réécrit pas** : on ajoute une entrée qui remplace l'ancienne et on conserve l'historique (article 6). DECISIONS.md n'est plus complété.
- La documentation destinée à l'auteur (design, rapports, captures) reste dans `docs/` ; ce dossier-ci sert d'abord aux agents.
