# Format DialogueSystem

```js
export const EXEMPLE = [
  ['kai', 'Réplique.', { expr: 'curious', hold: 3000 }],    // locuteur (clé de SPEAKERS), texte, options
  'Narration intérieure, sans locuteur.',                    // chaîne seule
  { pause: 1200 },                                            // silence écrit
  { choice: [
      { text: 'Option A', set: { flagA: true }, then: [['kai', 'Réponse A.']] },
      { text: 'Option B', then: [['kai', 'Réponse B.']] },
    ], silence: [['kai', 'Tu ne dis rien. D\'accord.']], id: 'scene.1', timeout: 12000 },
  { if: 'flagA', then: [['kai', '...']], else: [] },          // condition : 'flag', '!flag' ou (save) => bool
  { set: { metX: true } }, { inc: 'compteur' },
  { call: 'kaiGesture', arg: 'point' },                       // événement de script, branché dans world.dialogueCall
  { expr: 'sad' },                                            // change l'expression de Kai sans réplique
  { wait: 500 },
];
```

## Répliques ambiantes
- `PAIR_TALK` : `[[étiquette, texte], ...]` par échange.
- `BARKS` : `{ catégorie: [texte, ...] }`.
- `KAI_POI` : `{ lieu: texte }`.

Ces formats sont vérifiés par `lint-story`.

## Expressions valides
`neutral`, `curious`, `happy`, `perplexed`, `sad`, `surprised`, `thoughtful`, `worried`.
