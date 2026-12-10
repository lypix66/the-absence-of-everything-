# API du kit de ville (src/worlds/threshold/)

## `Kit` (`geo.js`) : fusion par matériau
```js
const kit = new Kit(M);            // M = cityMaterials(quality) (materials.js)
kit.box(mat, w, h, d, x, y, z, ry, opt)    // boîte (UV locales)
kit.cyl(mat, r0, r1, h, x, y, z, seg, opt) // cylindre ou cône tronqué
kit.lathe(mat, pts, x, y, z, seg, ry, s)   // profil tourné (Vector2[])
kit.add(mat, geometry, matrix4, { uv })    // géométrie quelconque (mat4(x,y,z,ry,rx,rz,sx,sy,sz))
kit.glow(w, h, m, color, intensity, kind)  // plan émissif (fenêtre, rune)
kit.solid(x, z, w, d, ry, y0, y1)          // collision boîte
kit.post(x, z, r, y0, y1)                  // collision cylindre
kit.build(group)                           // fusionne et ajoute au groupe : à appeler une fois
```
Primitives organiques : `wobblyBox(w, h, d, rng, amt, segs)`, `archFrame(span, rise, thick, depth, segs)`, `gablePrism(w, h, d)`.
Clés de matériaux (`UV_SCALE`) : `plaster`, `stone`, `cobble`, `marble`, `roof`, `wood`, `rock`, `metal`…

## Bâtiments (`buildings.js`)
```js
house(kit, { x, y, z, ry, w = 5, d = 4.5, floors = 2, rng, door, ... }) // maison complète (toit, fenêtres, fleurs)
stall(kit, x, y, z, ry, rng, palette)   // étal de marché
lampPost(kit, x, y, z, ry, rng)         // réverbère avec lanterne
bench(kit, x, y, z, ry)
lantern(kit, matrix, { scale, color, rng })
```

## Sol (`Ground.js`)
```js
ground.disc(x, z, r, h, tag)               // plateau circulaire à la hauteur h
ground.rect(x, z, w, d, ry, h, tag)
ground.ramp(x0, z0, x1, z1, w, h0, h1, tag) // escaliers et rampes
ground.height(x, z, y)   ground.collide(px, pz, nx, nz, y, r)
```
`tag` règle le son des pas : `stone`, `wood`, `grass`.

## Nature (`nature.js`)
`createFlowers(list, quality)`, `createGrass(patches, quality, rng)`, `createWaterfalls(list)`. Arbres : `createGrove` (`awakening/Trees.js`).
