# Contrat d'un acteur

```js
class Actor {
  root: Object3D                 // ajouté à la scène par le monde
  headPosition(): Vector3        // cadrage caméra pendant le dialogue, bulles, regard
  setSpeaking(on: boolean)       // anime la bouche ou l'écran, déclenche des gestes
  setExpression(name: string)    // ignoré si l'acteur n'a pas de visage (habitants)
  gestureDo(name, duration)      // Kai : wave | point | shrug | hold ; habitants : open | raise | wave | bow
  update(dt, { player, camera, world, eyes, perceive })
}
```

## Cycle de vie
1. Construction dans `buildActors()` du monde.
2. Enregistrement comme locuteur et comme cible de regard.
3. `update` à chaque image, avec masquage par distance.
4. Retrait propre dans `dispose()`.

## Kai : API complète
`follow()`, `goTo(p, { then })`, `idleAt(p)`, `place(p)`, `lookAt(p)`, `pois` (lieux commentés), `soul` (constellation visible avec `perceive && eyes`).

## Habitants
- Options : `path` (avec pause), `pathOnce`, `hold`, `pair` (conversation entre deux), `fadeU` (dissolution de l'acte IV), `static cullDistance`.
