# Extraits GLSL du projet

## Émissif qui respire (lanternes, runes)
```js
patchStandard(mat, { key: 'rune', emissive: 'vec3(0.25,0.88,1.0) * (1.2 + 0.4 * uBreath)' });
```
`uBreath` est déclaré par `patchStandard` dans le fragment.

## Vent sur la végétation (vertexBody)
```glsl
float h = clamp(position.y, 0.0, 1.0);
transformed.x += sin(uTime * 1.3 + vFogWorld.x * 0.3) * 0.05 * h;
```
Attention : `vFogWorld` n'est calculé qu'après `project_vertex`. Pour la phase, utiliser plutôt `instanceMatrix[3].xyz` ou `modelMatrix[3].xyz`.

## Irréalité (acte IV) : `REALITY_WARP` (`src/worlds/threshold/materials.js`)
Déformation de sommets pilotée par `uReality` et par la hauteur ; déjà injectée par `pbr()`.

## Couche cachée visible yeux fermés
```glsl
// fragment : n'apparaît que lorsque uEyes et uLayer montent ; HDR > 2.6 pour rester visible en vision intérieure
float k = uEyes * uLayer;
gl_FragColor = vec4(col * (3.0 * k), k);
```

## Fondu en tramage (acteurs, sans tri de transparence)
```glsl
float d = fract(dot(gl_FragCoord.xy, vec2(0.0671, 0.00584)) * 52.98);
if (d < uFade) discard;
```
Voir `KAI_FADE` dans `src/actors/Kai.js`.
