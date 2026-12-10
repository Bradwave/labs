// Labs kit · xr/hands.js
// Giunti della mano disegnati con un solo InstancedMesh per mano (DESIGN.md §17): 1 draw call invece di 25.
// Three r128 crea hand.joints[nome] (Group con matrixAutoUpdate = false, matrix dalla posa, jointRadius) al primo
// fotogramma con la mano e mette joint.visible = false quando la posa manca; la mano intera ha visible = false
// quando non è tracciata. L'InstancedMesh è figlio della mano, quindi ne segue la trasformazione e la visibilità.

// i 25 giunti di WebXR Hand Input, nell'ordine della specifica
export const JOINTS = [
  "wrist",
  "thumb-metacarpal", "thumb-phalanx-proximal", "thumb-phalanx-distal", "thumb-tip",
  "index-finger-metacarpal", "index-finger-phalanx-proximal", "index-finger-phalanx-intermediate", "index-finger-phalanx-distal", "index-finger-tip",
  "middle-finger-metacarpal", "middle-finger-phalanx-proximal", "middle-finger-phalanx-intermediate", "middle-finger-phalanx-distal", "middle-finger-tip",
  "ring-finger-metacarpal", "ring-finger-phalanx-proximal", "ring-finger-phalanx-intermediate", "ring-finger-phalanx-distal", "ring-finger-tip",
  "pinky-finger-metacarpal", "pinky-finger-phalanx-proximal", "pinky-finger-phalanx-intermediate", "pinky-finger-phalanx-distal", "pinky-finger-tip",
];

let sharedGeo = null;

// hand: renderer.xr.getHand(i); material: quello dei giunti (chi lo cambia, per esempio per colorare la mano
// vicino a qualcosa, cambia tutta la mano). opts.radius: raggio quando il visore non lo dà (8 mm).
export class HandJoints {
  constructor(THREE, hand, material, opts) {
    opts = opts || {};
    if (!sharedGeo) sharedGeo = new THREE.SphereBufferGeometry(1, 8, 6);
    this.hand = hand;
    this.radius = opts.radius || 0.008;
    this.mesh = new THREE.InstancedMesh(sharedGeo, material, JOINTS.length);
    this.mesh.frustumCulled = false; // le istanze sono lontane dall'origine della geometria
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.visible = false;
    this.mesh.name = "kit-hand-joints";
    hand.add(this.mesh);
    this._m = new THREE.Matrix4();
    this._sv = new THREE.Vector3();
    this._q0 = new THREE.Quaternion();
    this._zero = new THREE.Matrix4().makeScale(0, 0, 0);
  }

  // da chiamare a ogni fotogramma in cui la mano è letta; restituisce quanti giunti si vedono
  update() {
    const J = this.hand.joints, mesh = this.mesh;
    if (!J) { mesh.visible = false; return 0; }
    let shown = 0;
    for (let k = 0; k < JOINTS.length; k++) {
      const jt = J[JOINTS[k]];
      if (jt && jt.visible) {
        const r = jt.jointRadius || this.radius;
        // da posizione e rotazione (r128 le ricava dalla posa; i giunti finti dei test hanno almeno la posizione)
        mesh.setMatrixAt(k, this._m.compose(jt.position, jt.quaternion || this._q0, this._sv.set(r, r, r)));
        shown++;
      } else mesh.setMatrixAt(k, this._zero);
    }
    mesh.instanceMatrix.needsUpdate = true;
    mesh.visible = shown > 0;
    return shown;
  }

  hide() { this.mesh.visible = false; }

  dispose() {
    this.hand.remove(this.mesh);
    this.mesh.dispose && this.mesh.dispose();
  }
}
