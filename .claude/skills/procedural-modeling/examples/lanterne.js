// Exemple de modèle procédural : lanterne suspendue du Seuil.
// Lancer : node tools/studio/model-lab.cjs .claude/skills/procedural-modeling/examples/lanterne.js --out=<dossier>
export default function build(THREE, { rand }) {
  const g = new THREE.Group(); g.name = 'Lanterne';
  const bronze = new THREE.MeshStandardMaterial({ name: 'bronze', color: 0x6a4a2e, metalness: 0.8, roughness: 0.35 });
  const glass = new THREE.MeshStandardMaterial({ name: 'verre', color: 0xffc87a, emissive: 0xff9a3c, emissiveIntensity: 2.2, roughness: 0.2, transparent: true, opacity: 0.9 });
  // body: lathe profile, slightly irregular so no two lanterns match
  const pts = [[0, 0], [0.11, 0.02], [0.16, 0.12], [0.18, 0.3], [0.15, 0.46], [0.08, 0.52], [0.03, 0.6]].map(([x, y]) => new THREE.Vector2(x * (0.95 + rand() * 0.1), y));
  const cage = new THREE.Mesh(new THREE.LatheGeometry(pts, 8), bronze); cage.name = 'cage';
  cage.material = bronze.clone(); cage.material.wireframe = true; g.add(cage);
  const core = new THREE.Mesh(new THREE.SphereGeometry(0.12, 20, 14).scale(1, 1.5, 1), glass); core.position.y = 0.26; core.name = 'flamme'; g.add(core);
  const cap = new THREE.Mesh(new THREE.ConeGeometry(0.2, 0.14, 8), bronze); cap.position.y = 0.58; cap.name = 'chapeau'; g.add(cap);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.045, 0.012, 8, 16), bronze); ring.position.y = 0.68; ring.name = 'anneau'; g.add(ring);
  const foot = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.13, 0.04, 8), bronze); foot.name = 'pied'; g.add(foot);
  return g;
}
