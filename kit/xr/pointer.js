// Labs kit · xr/pointer.js
// Pointing from a distance (DESIGN.md §17): the beam of a controller or of a hand, its cursor, and the gesture that
// turns a hand into a pointer. The gesture is the headset's own: thumb and index held close to each other show the
// beam, closing them is the click, keeping them closed drags. The direction is the one the headset gives the hand
// (WebXR target ray space: on a Quest, the same ray as in its menus), lightly smoothed.
//
// A pinch already does other things, so the beam gives way (AimGate): it is off while the hand touches or nearly
// touches something (a pinch or a fingertip there acts on that thing), while the palm faces the eyes (the palm menu), in
// a fist, while the hand holds something, and while the other hand holds the stage or the window (then a pinch scales).
// A pinch that starts without the beam never turns into a click, and one that starts with it stays a click until it opens.

// does this source point from a distance now? (a controller always; a hand while its beam is on: s.aim)
export const hasRay = (s) => s.kind === "controller" || !!s.aim;

// metres between the fingertips, cosines, seconds
export const AIM = { gapOn: 0.055, gapOff: 0.075, curlOn: 1.12, curlOff: 0.98, faceOn: 0.3, faceOff: 0.5, dwell: 0.08, grace: 0.12 };

export class AimGate {
  constructor(o) {
    this.o = Object.assign({}, AIM, o);
    this.on = false;
    this.t = 0; // time spent ready (off) or not ready (on)
  }
  reset() {
    this.on = false;
    this.t = 0;
  }
  // f: { ray (the headset gives a direction), gap, pinch, curl (index tip to its base / knuckle to base: under 1 in a
  //      fist), facing (palm normal · direction to the eyes), block (this hand is busy or must not point), held (a click
  //      in progress) } → is the beam on
  update(dt, f) {
    const o = this.o;
    if (this.on && f.held) {
      this.t = 0;
      return true;
    }
    if (f.block) {
      this.reset();
      return false;
    }
    if (this.on) {
      const ok = f.ray && f.gap < o.gapOff && f.curl > o.curlOff && f.facing < o.faceOff;
      this.t = ok ? 0 : this.t + dt;
      if (this.t >= o.grace) this.reset();
      return this.on;
    }
    const ready = f.ray && !f.pinch && f.gap < o.gapOn && f.curl > o.curlOn && f.facing < o.faceOn;
    this.t = ready ? this.t + dt : 0;
    if (this.t >= o.dwell) {
      this.on = true;
      this.t = 0;
    }
    return this.on;
  }
}

// one hand as a pointer: reads the joints and the target ray, writes s.rayO, s.rayD (smoothed) and s.aim
export class HandPointer {
  constructor(THREE, o) {
    const V = () => new THREE.Vector3();
    this.gate = new AimGate(o);
    this.o = V();
    this.d = V();
    this.has = false;
    this._f = { ray: false, gap: 1, pinch: false, curl: 0, facing: 0, block: false, held: false };
    this._a = V();
    this._b = V();
    this._n = V();
  }
  reset(s) {
    this.gate.reset();
    this.has = false;
    s.aim = false;
  }
  // the direction first (so that the caller can ask what it meets): ctrl = renderer.xr.getController(i)
  read(s, ctrl, J, dt) {
    const f = this._f, th = J["thumb-tip"], ix = J["index-finger-tip"];
    f.ray = ctrl.visible !== false;
    f.gap = th.position.distanceTo(ix.position);
    f.pinch = !!s.pinch;
    if (!f.ray) {
      this.has = false; // the last direction is kept in s
      return;
    }
    ctrl.getWorldPosition(this._a);
    this._b.set(0, 0, -1).transformDirection(ctrl.matrixWorld);
    if (!this.has) {
      this.o.copy(this._a);
      this.d.copy(this._b);
      this.has = true;
    } else {
      // steadier while the fingers close (the click moves the hand) and while they open again after a drag; the
      // faster the hand turns, the less smoothing (no lag)
      const rate = f.pinch ? (f.gap > 0.027 ? 5 : 18) : f.gap < 0.035 ? 9 : 26;
      const turn = 1 - this.d.dot(this._b); // about angle² / 2
      const k = 1 - Math.exp(-dt * (rate + 900 * turn));
      this.o.lerp(this._a, k);
      this.d.lerp(this._b, k).normalize();
    }
    s.rayO.copy(this.o);
    s.rayD.copy(this.d);
  }
  // then the gate. eye: the head's position; block: something else has this hand; held: a click by beam in progress
  update(s, J, eye, dt, block, held) {
    const f = this._f, wr = J["wrist"], im = J["index-finger-metacarpal"], pm = J["pinky-finger-metacarpal"], mm = J["middle-finger-metacarpal"],
      kn = J["index-finger-phalanx-proximal"], ix = J["index-finger-tip"];
    const all = wr && im && pm && mm && kn && wr.visible && im.visible && pm.visible && mm.visible && kn.visible;
    f.curl = all ? ix.position.distanceTo(im.position) / Math.max(1e-4, kn.position.distanceTo(im.position)) : 0;
    f.facing = 1;
    if (all) {
      // the palm normal, as in menu.js
      this._n.crossVectors(this._a.copy(im.position).sub(pm.position), this._b.copy(mm.position).sub(wr.position)).normalize();
      if (s.handed === "left") this._n.negate();
      f.facing = this._n.dot(this._a.copy(eye).sub(mm.position).normalize());
    }
    f.block = block;
    f.held = held;
    s.aim = this.gate.update(dt, f);
    return s.aim;
  }
}

// ---------- the beam ----------
// A thin tube with an ink edge and a coloured core (it reads on light and dark walls, also in AR), fading in from the
// hand; it fades out when it meets nothing and ends in a round cursor when it meets something. The cursor shrinks and
// both turn yellow while pressed. Two draw calls while it shows, no textures.
const LEN = 1.2; // the tube's own length: scale.z = length / LEN
const TUBE_V = `
uniform float uLen;
varying vec3 vN, vP, vAx;
varying float vT;
void main() {
  vT = -position.z / ${LEN.toFixed(1)} * uLen;
  float r = mix(0.0034, 0.0018 + 0.0008 * uLen, clamp(vT / uLen, 0.0, 1.0));
  vec4 p = modelViewMatrix * vec4(position.xy * r, position.z, 1.0);
  vP = p.xyz;
  vN = normalize((modelViewMatrix * vec4(position.xy, 0.0, 0.0)).xyz);
  vAx = normalize((modelViewMatrix * vec4(0.0, 0.0, -1.0, 0.0)).xyz);
  gl_Position = projectionMatrix * p;
}`;
const TUBE_F = `
uniform vec3 uCore, uInk;
uniform float uLen, uK, uHit;
varying vec3 vN, vP, vAx;
varying float vT;
void main() {
  vec3 v = -vP;
  v -= vAx * dot(v, vAx);
  float rim = abs(dot(normalize(vN), v / max(1e-5, length(v))));
  float t = clamp(vT / uLen, 0.0, 1.0);
  float a = smoothstep(0.0, 0.05, vT) * mix(1.0 - smoothstep(0.12, 1.0, t), 1.0 - 0.35 * t, uHit);
  gl_FragColor = vec4(mix(uInk, uCore, smoothstep(0.62, 0.78, rim)), a * uK * 0.95);
}`;
const DOT_V = `
varying vec2 vQ;
void main() { vQ = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;
const DOT_F = `
uniform vec3 uCore, uInk;
uniform float uK;
varying vec2 vQ;
void main() {
  float r = length(vQ);
  gl_FragColor = vec4(mix(uCore, uInk, smoothstep(0.60, 0.68, r)), uK * (1.0 - smoothstep(0.93, 1.0, r)));
}`;
let tubeGeo = null, dotGeo = null;

export class Beam {
  constructor(THREE, parent) {
    if (!tubeGeo) {
      tubeGeo = new THREE.CylinderBufferGeometry(1, 1, LEN, 10, 8, true);
      tubeGeo.rotateX(-Math.PI / 2).translate(0, 0, -LEN / 2);
      dotGeo = new THREE.CircleBufferGeometry(1, 28);
    }
    this.idle = new THREE.Color(0x2b6ce6);
    this.lit = new THREE.Color(0xf2b705);
    const core = { value: new THREE.Color(0x2b6ce6) }, ink = { value: new THREE.Color(0x15161a) }, uK = { value: 0 };
    this.u = { uCore: core, uInk: ink, uK, uLen: { value: LEN }, uHit: { value: 0 } };
    const mat = (vertexShader, fragmentShader, uniforms) => new THREE.ShaderMaterial({ vertexShader, fragmentShader, uniforms, transparent: true, depthWrite: false });
    this.mesh = new THREE.Mesh(tubeGeo, mat(TUBE_V, TUBE_F, this.u));
    this.dot = new THREE.Mesh(dotGeo, mat(DOT_V, DOT_F, { uCore: core, uInk: ink, uK }));
    this.mesh.name = "kit-beam";
    this.mesh.renderOrder = 6;
    this.dot.renderOrder = 7;
    this.mesh.frustumCulled = this.dot.frustumCulled = false;
    this.mesh.visible = this.dot.visible = false;
    if (parent) parent.add(this.mesh, this.dot);
    this.k = 0; // shown, 0–1
    this.hit = false;
    this.end = new THREE.Vector3();
    this.dir = new THREE.Vector3(0, 0, -1);
    this._z = new THREE.Vector3(0, 0, -1);
  }
  paint(c) {
    if (c.dot) this.idle.set(c.dot);
    if (c.lit) this.lit.set(c.lit);
    if (c.ink) this.u.uInk.value.set(c.ink);
  }
  // every frame. on: shown; from: where it leaves the hand or controller; o, d: the ray; dist: the distance along it of
  // what it meets, or 0 (then it is `free` metres long); down: pressed; eye: the head's position (the cursor faces it)
  update(dt, on, from, o, d, dist, down, eye, free) {
    this.k = on ? Math.min(1, this.k + dt * 11) : Math.max(0, this.k - dt * 14);
    const vis = this.k > 0.01;
    this.mesh.visible = vis;
    if (!vis) {
      this.dot.visible = false;
      return;
    }
    this.u.uK.value = this.k;
    if (!on) return; // fading: where it was
    this.hit = dist > 0;
    this.end.copy(o).addScaledVector(d, this.hit ? Math.max(0.02, dist - 0.006) : free || LEN);
    const len = Math.max(0.02, this.dir.copy(this.end).sub(from).length());
    this.dir.multiplyScalar(1 / len);
    this.mesh.position.copy(from);
    this.mesh.quaternion.setFromUnitVectors(this._z, this.dir);
    this.mesh.scale.z = len / LEN;
    this.u.uLen.value = len;
    this.u.uHit.value += ((this.hit ? 1 : 0) - this.u.uHit.value) * Math.min(1, dt * 18);
    this.u.uCore.value.copy(down ? this.lit : this.idle);
    this.dot.visible = this.hit;
    if (this.hit) {
      this.dot.position.copy(this.end);
      const r = 0.0105 * Math.min(2.5, Math.max(0.35, eye ? this.end.distanceTo(eye) : 1)) * (down ? 0.72 : 1);
      this.dot.scale.set(r, r, r);
      if (eye) this.dot.lookAt(eye);
    }
  }
  hide() {
    this.k = 0;
    this.mesh.visible = this.dot.visible = false;
  }
  dispose() {
    for (const m of [this.mesh, this.dot]) {
      if (m.parent) m.parent.remove(m);
      m.material.dispose();
    }
  }
}
