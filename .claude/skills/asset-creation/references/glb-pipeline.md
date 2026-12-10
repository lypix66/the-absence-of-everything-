# Pipeline .glb sans Blender

- **Produire :** `node tools/studio/model-lab.cjs <modele.js> --out=<dossier>` construit le modèle, rend une planche 4 vues et exporte le `.glb` (GLTFExporter).
- **Inspecter un .glb tiers :** écrire un module modèle qui le charge.

  ```js
  import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
  ```

  Comme `model-lab` attend un `build` synchrone, le plus simple est de passer par un script Playwright ad hoc, ou par `GLTFLoader.parse` sur un `ArrayBuffer` lu avec `fs` puis injecté. Vérifier les triangles, les matériaux et l'échelle (1 unité = 1 m).
- **Alléger :**
  - `BufferGeometryUtils.mergeVertices` puis `toCreasedNormals` ;
  - `SimplifyModifier` (three/examples/jsm/modifiers) pour réduire les triangles ;
  - fusionner par matériau (`mergeGeometries`).
- **Intégrer :** charger au build (dataurl) et instancier ; jamais de chargement réseau à l'exécution, car l'APK fonctionne hors ligne.
