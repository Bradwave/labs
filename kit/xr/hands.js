// Labs kit · xr/hands.js
// Hand joints drawn as one InstancedMesh per hand (DESIGN.md §17): 1 draw call instead of 25.
// Three r128 creates hand.joints[name] (a Group with matrixAutoUpdate = false, its matrix from the pose, jointRadius)
// on the first frame with the hand and sets joint.visible = false when the pose is missing; the whole hand has
// visible = false when it is not tracked. The InstancedMesh is a child of the hand, so it follows its transform and
// its visibility.

// the 25 joints of WebXR Hand Input, in the specification's order
export const JOINTS = [
  "wrist",
  "thumb-metacarpal", "thumb-phalanx-proximal", "thumb-phalanx-distal", "thumb-tip",
  "index-finger-metacarpal", "index-finger-phalanx-proximal", "index-finger-phalanx-intermediate", "index-finger-phalanx-distal", "index-finger-tip",
  "middle-finger-metacarpal", "middle-finger-phalanx-proximal", "middle-finger-phalanx-intermediate", "middle-finger-phalanx-distal", "middle-finger-tip",
  "ring-finger-metacarpal", "ring-finger-phalanx-proximal", "ring-finger-phalanx-intermediate", "ring-finger-phalanx-distal", "ring-finger-tip",
  "pinky-finger-metacarpal", "pinky-finger-phalanx-proximal", "pinky-finger-phalanx-intermediate", "pinky-finger-phalanx-distal", "pinky-finger-tip",
];

let sharedGeo = null;

// hand: renderer.xr.getHand(i); material: the joints' material (changing it, for example to colour the hand near
// something, changes the whole hand). opts.radius: the radius when the headset gives none (8 mm).
export class HandJoints {
  constructor(THREE, hand, material, opts) {
    opts = opts || {};
    if (!sharedGeo) sharedGeo = new THREE.SphereBufferGeometry(1, 8, 6);
    this.hand = hand;
    this.radius = opts.radius || 0.008;
    this.mesh = new THREE.InstancedMesh(sharedGeo, material, JOINTS.length);
    this.mesh.frustumCulled = false; // the instances are far from the geometry's origin
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.visible = false;
    this.mesh.name = "kit-hand-joints";
    hand.add(this.mesh);
    this._m = new THREE.Matrix4();
    this._sv = new THREE.Vector3();
    this._q0 = new THREE.Quaternion();
    this._zero = new THREE.Matrix4().makeScale(0, 0, 0);
  }

  // call on every frame the hand is read; returns how many joints are shown
  update() {
    const J = this.hand.joints, mesh = this.mesh;
    if (!J) { mesh.visible = false; return 0; }
    let shown = 0;
    for (let k = 0; k < JOINTS.length; k++) {
      const jt = J[JOINTS[k]];
      if (jt && jt.visible) {
        const r = jt.jointRadius || this.radius;
        // from position and rotation (r128 takes them from the pose; the fake joints of tests have at least a position)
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
