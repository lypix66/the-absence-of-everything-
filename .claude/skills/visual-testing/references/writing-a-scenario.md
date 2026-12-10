# Ajouter un scénario à tools/shoot.cjs

```js
if (scenario === 'mon-scenario') {
  await gsleep(1.5);                                   // temps de JEU, pas réel
  await tp(x, y, z, yaw, pitch);                       // téléporter le joueur
  await gsleep(1.2);
  await shot('nom-vue');                               // capture <out>/nom-vue.png
  const etat = await ev(() => ({ act: window.__game.world.act, flags: window.__game.save.state.flags }));
  console.log('état', JSON.stringify(etat));
}
```

## Aides disponibles
- `ev(fn, arg)` : exécute dans la page.
- `tp(...)` : téléporte le joueur.
- `shot(nom)` : capture.
- `gsleep(s)` : attente en temps de jeu.
- `fps(ms)` : images/s **du rendu logiciel**, non représentatif.

## Accès dans la page
- `window.__game` : `player`, `world`, `save`, `engine`, `audio`, `ui`. Les systèmes du chapitre sont sur le monde : `world.dialog`, `world.gaze`, `world.blink`, `world.save`.
- `window.__G` : uniforms.

## Règles
- Toujours une condition d'échec explicite : `process.exitCode = 1` et un message clair.
- Les attentes ont un délai maximal ; un scénario ne doit pas pouvoir tourner à l'infini.
- Ne dépendre que de l'API exposée et des paramètres d'URL, jamais de délais réels.
