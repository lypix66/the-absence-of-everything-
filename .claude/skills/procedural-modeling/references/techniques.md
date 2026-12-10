# Techniques de géométrie organique (Three.js r170)

## Profil tourné (vases, colonnes, robes, lanternes)
```js
const pts = [[0,0],[0.3,0.05],[0.35,0.6],[0.2,1]].map(([x,y]) => new THREE.Vector2(x, y));
new THREE.LatheGeometry(pts, 24);
```

## Déformation par bruit (pierre, rocher, tronc)
```js
const p = geo.attributes.position, v = new THREE.Vector3();
for (let i = 0; i < p.count; i++) {
  v.fromBufferAttribute(p, i);
  const n = Math.sin(v.x * 3.1 + seed) * Math.sin(v.y * 2.7) * Math.sin(v.z * 3.7);
  v.addScaledVector(v.clone().normalize(), n * 0.06);
  p.setXYZ(i, v.x, v.y, v.z);
}
geo.computeVertexNormals();
```
Dans le jeu, utiliser `Simplex` (`src/core/noise.js`) plutôt que des sinus.

## Tubes (racines, lierre, câbles, cornes)
```js
const curve = new THREE.CatmullRomCurve3([...points]);
new THREE.TubeGeometry(curve, 32, 0.03, 6, false);
```

## Extrusion (arches, frises, ornements)
```js
const s = new THREE.Shape(); s.moveTo(0, 0); s.absarc(0, 1, 1, Math.PI, 0, true); /* ... */
new THREE.ExtrudeGeometry(s, { depth: 0.4, bevelEnabled: true, bevelSize: 0.03, bevelThickness: 0.03, bevelSegments: 2 });
```

## Fusion et instanciation
- `mergeGeometries([...])` (`three/examples/jsm/utils/BufferGeometryUtils.js`) : un seul appel de rendu par matériau.
- `InstancedMesh(geo, mat, n)` et `setMatrixAt` : feuilles, pierres, fleurs.

## Facettes douces
`toCreasedNormals(geo, Math.PI / 5)` donne un aspect « taillé » sans paraître bas de gamme.
