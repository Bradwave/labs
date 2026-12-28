// Labs kit · xr/hands.js
// The tracked hands (DESIGN.md §17): a see-through paper glove with a soft ink outline that dissolves at the wrist, and
// a dot on each of the 25 tracked joints, so what the headset sees stays visible. Two draw calls per hand, of one
// geometry (depth, then colour): every piece (a bone, a web of the palm, a dot) is an instance of the same capsule, stretched between two points in the vertex shader; the outline is a second, slightly
// larger capsule turned inside out, in the same geometry, so pieces that touch share one outline (no lines inside).
// Per frame the CPU writes 9 floats per piece (under 2 KB) and allocates nothing. No lights, no textures.
//
// Three r128 creates hand.joints[name] (a Group with matrixAutoUpdate = false, its matrix from the pose, jointRadius)
// on the first frame with the hand and sets joint.visible = false when the pose is missing; the whole hand has
// visible = false when it is not tracked. The mesh is a child of the hand, so it follows its transform and visibility.

// the 25 joints of WebXR Hand Input, in the specification's order
export const JOINTS = [
  "wrist",
  "thumb-metacarpal", "thumb-phalanx-proximal", "thumb-phalanx-distal", "thumb-tip",
  "index-finger-metacarpal", "index-finger-phalanx-proximal", "index-finger-phalanx-intermediate", "index-finger-phalanx-distal", "index-finger-tip",
  "middle-finger-metacarpal", "middle-finger-phalanx-proximal", "middle-finger-phalanx-intermediate", "middle-finger-phalanx-distal", "middle-finger-tip",
  "ring-finger-metacarpal", "ring-finger-phalanx-proximal", "ring-finger-phalanx-intermediate", "ring-finger-phalanx-distal", "ring-finger-tip",
  "pinky-finger-metacarpal", "pinky-finger-phalanx-proximal", "pinky-finger-phalanx-intermediate", "pinky-finger-phalanx-distal", "pinky-finger-tip",
];
const N = JOINTS.length;
export const THUMB_TIP = 4, INDEX_TIP = 9;
const MIDDLE = 11; // the middle finger's knuckle

// the flesh: pairs of joints. The 24 bones, then 4 webs that close the palm (between the knuckles, thumb to index)
const BONES = [];
for (const base of [1, 5, 10, 15, 20]) {
  BONES.push([0, base]);
  for (let k = base; k < (base === 1 ? 4 : base + 4); k++) BONES.push([k, k + 1]);
}
const WEBS = [[6, 11], [11, 16], [16, 21], [2, 5]];
export const PIECES = BONES.concat(WEBS);
const PALM = PIECES.map(([a, b]) => a >= 5 && a % 5 === 0 && b === a + 1); // metacarpal to knuckle, the four fingers
export const HAND_INSTANCES = PIECES.length + N; // 28 pieces of flesh and 25 dots
const STRIDE = 9; // a: xyz, radius · b: xyz, radius · kind (0 flesh, 1 dot, 2 lit dot)

// radii in metres when the headset gives none (an adult hand)
const RADII = JOINTS.map((n, k) => (k === 0 ? 0.016 : /metacarpal/.test(n) ? 0.0125 : /proximal/.test(n) ? 0.0105 : /tip/.test(n) ? 0.0065 : 0.0085));

const RAD = 12; // sides of a capsule
let base = null; // the capsule and its inside-out copy, shared by every hand
function capsule(THREE) {
  if (base) return base;
  const pos = [], end = [], hull = [], idx = [];
  const a = Math.cos(0.5), b = Math.sin(0.5), c = Math.cos(1.05), d = Math.sin(1.05);
  // rings from pole to pole: [height on the unit sphere, its radius, which end]
  const rings = [[-d, c, 0], [-b, a, 0], [0, 1, 0], [0, 1, 1], [b, a, 1], [d, c, 1]];
  for (let h = 0; h < 2; h++) {
    const o = pos.length / 3;
    const tri = (a, b, d) => (h ? idx.push(o + a, o + d, o + b) : idx.push(o + a, o + b, o + d));
    const add = (x, y, z, e) => { pos.push(x, y, z); end.push(e); hull.push(h); };
    add(0, -1, 0, 0);
    for (const [y, r, e] of rings) for (let k = 0; k < RAD; k++) {
      const a = (k / RAD) * Math.PI * 2;
      add(r * Math.sin(a), y, r * Math.cos(a), e);
    }
    add(0, 1, 0, 1);
    const top = 1 + rings.length * RAD;
    for (let k = 0; k < RAD; k++) {
      const n = (k + 1) % RAD;
      tri(0, 1 + n, 1 + k);
      for (let j = 0; j + 1 < rings.length; j++) {
        const p = 1 + j * RAD, q = p + RAD;
        tri(p + k, p + n, q + n);
        tri(p + k, q + n, q + k);
      }
      tri(top - RAD + k, top - RAD + n, top);
    }
  }
  base = {
    position: new THREE.Float32BufferAttribute(pos, 3),
    aEnd: new THREE.Float32BufferAttribute(end, 1),
    aHull: new THREE.Float32BufferAttribute(hull, 1),
    index: idx,
  };
  return base;
}

const VERT = `
attribute float aEnd, aHull, iK;
attribute vec4 iA, iB;
uniform float uLine;
uniform vec3 uWrist;
uniform vec4 uAlong;
varying vec3 vN;
varying float vHull, vK, vT;
void main() {
  vHull = aHull;
  vK = iK;
  vec4 e = mix(iA, iB, aEnd);
  if (iA.w <= 0.0 || (iK > 0.5 && aHull > 0.5)) { // no pose; and the dots have no outline
    vN = vec3(0.0); vT = 1.0; gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return;
  }
  vec3 ax = iB.xyz - iA.xyz;
  float L = length(ax);
  ax = L > 1e-5 ? ax / L : vec3(0.0, 1.0, 0.0);
  vec3 u = normalize(cross(ax, abs(ax.y) < 0.9 ? vec3(0.0, 1.0, 0.0) : vec3(1.0, 0.0, 0.0)));
  vec3 d = u * position.x + ax * position.y + cross(u, ax) * position.z;
  vN = d;
  vec3 o = e.xyz + d * (e.w + aHull * uLine);
  vT = dot(o - uWrist, uAlong.xyz) + uAlong.w; // 0 at the wrist, 1 at the knuckles
  vec4 p = modelViewMatrix * vec4(o, 1.0);
  gl_Position = projectionMatrix * p;
  // in depth only: the outline a little behind (where two pieces join no ink comes through), the dots 2 cm in front (whole,
  // never half sunk in the finger's own flesh; another finger in front still hides them)
  p.xyz *= 1.0 - ((iK > 0.5 ? 0.02 : 0.0) - aHull * 0.011) / max(0.05, length(p.xyz));
  vec4 q = projectionMatrix * p;
  gl_Position.z = q.z / q.w * gl_Position.w;
}`;
// A see-through glove: the hand must not shout over the scene it works on. The flesh is a veil, the outline a soft line,
// and both dissolve towards the wrist; only the dots stay clear. Output is premultiplied, as WebXR layers are.
const FRAG = `
uniform vec3 uFill, uInk, uDot, uLit;
uniform float uAlpha, uEdge, uSpot;
varying vec3 vN;
varying float vHull, vK, vT;
void main() {
  float t = smoothstep(-0.12, 0.42, vT);
  vec3 c = uInk;
  float a = uEdge * t;
  if (vK > 0.5) {
    c = vK > 1.5 ? uLit : uDot;
    a = vK > 1.5 ? 1.0 : uSpot * mix(0.55, 1.0, t);
  } else if (vHull < 0.5) {
    float s = dot(normalize(vN), vec3(0.28, 0.90, 0.33));
    c = mix(uFill, uInk, 0.12 * (1.0 - smoothstep(-0.7, 0.1, s)));
    a = uAlpha * t;
  }
  gl_FragColor = vec4(c * a, a);
}`;
// how much of what is behind each part covers: flesh, outline, dots
export const GLOVE = { fill: 0.48, edge: 0.65, dot: 0.9 };

// the glove itself, fed joint by joint: begin(), joint(k, x, y, z, r) for the joints that have a pose, end(eye, lit)
export class HandSkin {
  constructor(THREE, opts) {
    opts = opts || {};
    const B = capsule(THREE), g = new THREE.InstancedBufferGeometry();
    g.setIndex(B.index);
    g.setAttribute("position", B.position);
    g.setAttribute("aEnd", B.aEnd);
    g.setAttribute("aHull", B.aHull);
    this.data = new Float32Array(HAND_INSTANCES * STRIDE);
    this.buf = new THREE.InstancedInterleavedBuffer(this.data, STRIDE, 1);
    this.buf.setUsage(THREE.DynamicDrawUsage);
    g.setAttribute("iA", new THREE.InterleavedBufferAttribute(this.buf, 4, 0));
    g.setAttribute("iB", new THREE.InterleavedBufferAttribute(this.buf, 4, 4));
    g.setAttribute("iK", new THREE.InterleavedBufferAttribute(this.buf, 1, 8));
    g.instanceCount = HAND_INSTANCES;
    const col = (c, d) => (c && c.isColor ? c : new THREE.Color(c === undefined ? d : c));
    this.uniforms = {
      uFill: { value: col(opts.fill, 0xffffff) },
      uInk: { value: col(opts.ink, 0x15161a) },
      uDot: { value: col(opts.dot, 0x2b6ce6) }, // a THREE.Color is kept, not copied: changing it changes the dots
      uLit: { value: col(opts.lit, 0xf2b705) },
      uAlpha: { value: GLOVE.fill },
      uEdge: { value: opts.edge || GLOVE.edge },
      uSpot: { value: GLOVE.dot },
      uLine: { value: opts.line || 0.001 }, // the outline, about 3 pixels on a Quest 3 at arm's length
      uWrist: { value: new THREE.Vector3() },
      uAlong: { value: new THREE.Vector4(0, 0, 0, 1) }, // wrist to middle knuckle, over its length squared
    };
    // two passes of the same geometry: the first writes only depth, the second colours the nearest surface alone, so the
    // veil is even where pieces overlap. Both hands write their depth before either is coloured. They come after the
    // scene, its glass and the beams (6, 7), which show through, and before the labels (8 and up), which stay on top.
    const mat = (o) => new THREE.ShaderMaterial(Object.assign({ uniforms: this.uniforms, vertexShader: VERT, fragmentShader: FRAG, transparent: true }, o));
    this.mesh = new THREE.Mesh(g, mat({ depthWrite: false, premultipliedAlpha: true }));
    this.mesh.renderOrder = 7.5;
    this.depth = new THREE.Mesh(g, mat({ colorWrite: false }));
    this.depth.renderOrder = 7.4;
    this.mesh.add(this.depth);
    this.mesh.frustumCulled = this.depth.frustumCulled = false; // the pieces are far from the geometry's origin
    this.mesh.visible = false;
    this.p = new Float32Array(N * 4); // joints of this frame: xyz, radius (0 = no pose)
  }
  // colours by role: { fill, ink, dot, lit } (any can be missing); alpha: how much the flesh covers what is behind it (GLOVE.fill)
  paint(c, alpha) {
    const u = this.uniforms;
    if (c.fill) u.uFill.value.set(c.fill);
    if (c.ink) u.uInk.value.set(c.ink);
    if (c.dot) u.uDot.value.set(c.dot);
    if (c.lit) u.uLit.value.set(c.lit);
    if (alpha !== undefined) u.uAlpha.value = alpha;
  }
  begin() {
    this.p.fill(0);
    this.n = 0;
  }
  joint(k, x, y, z, r) {
    const p = this.p, i = k * 4;
    p[i] = x;
    p[i + 1] = y;
    p[i + 2] = z;
    p[i + 3] = r > 0 ? r : RADII[k];
    this.n++;
  }
  // eye: the viewer's head in the mesh's parent coordinates, or null: the dots sit on the side of the hand it sees
  // (chosen once for both eyes, so they fuse); lit: the thumb and index dots light up (a closed pinch)
  end(eye, lit) {
    const p = this.p, d = this.data;
    let o = 0;
    for (let k = 0; k < PIECES.length; k++, o += STRIDE) {
      const a = PIECES[k][0] * 4, b = PIECES[k][1] * 4;
      if (!p[a + 3] || !p[b + 3]) { d[o + 3] = 0; continue; }
      const web = k >= BONES.length ? 0.86 : PALM[k] ? 1.13 : 1; // a fuller palm: its bones close up, with no slits between
      for (let j = 0; j < 3; j++) { d[o + j] = p[a + j]; d[o + 4 + j] = p[b + j]; }
      d[o + 3] = p[a + 3] * web;
      d[o + 7] = p[b + 3] * web;
      d[o + 8] = 0;
    }
    for (let k = 0; k < N; k++, o += STRIDE) {
      const a = k * 4, r = p[a + 3];
      if (!r) { d[o + 3] = 0; continue; }
      let x = 0, y = 1, z = 0;
      if (eye) {
        x = eye.x - p[a];
        y = eye.y - p[a + 1];
        z = eye.z - p[a + 2];
        const l = Math.sqrt(x * x + y * y + z * z) || 1;
        x /= l; y /= l; z /= l;
      }
      d[o] = d[o + 4] = p[a] + x * r;
      d[o + 1] = d[o + 5] = p[a + 1] + y * r;
      d[o + 2] = d[o + 6] = p[a + 2] + z * r;
      const on = lit && (k === THUMB_TIP || k === INDEX_TIP);
      d[o + 3] = d[o + 7] = Math.min(0.0042, r * 0.44) * (on ? 1.35 : 1);
      d[o + 8] = on ? 2 : 1;
    }
    // where the wrist is and which way the hand goes, for the fade (no fade while one of the two joints is missing)
    const w = this.uniforms.uWrist.value, g = this.uniforms.uAlong.value, m = MIDDLE * 4;
    const x = p[m] - p[0], y = p[m + 1] - p[1], z = p[m + 2] - p[2], l = x * x + y * y + z * z;
    w.set(p[0], p[1], p[2]);
    if (p[3] && p[m + 3] && l > 1e-6) g.set(x / l, y / l, z / l, 0);
    else g.set(0, 0, 0, 1);
    this.buf.needsUpdate = true;
    this.mesh.visible = this.n > 0;
    return this.n;
  }
  dispose() {
    if (this.mesh.parent) this.mesh.parent.remove(this.mesh);
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
    this.depth.material.dispose();
  }
}

// the glove on a Three hand. hand: renderer.xr.getHand(i); material: its colour is the dots' colour (changing it, for
// example while the hand holds something, changes them at once). opts.radius: one radius for all the joints when the
// headset gives none; opts.fill, ink, lit: the other colours, also through paint().
export class HandJoints {
  constructor(THREE, hand, material, opts) {
    opts = opts || {};
    this.hand = hand;
    this.radius = opts.radius || 0;
    this.skin = new HandSkin(THREE, Object.assign({ dot: material && material.color }, opts));
    this.mesh = this.skin.mesh;
    this.mesh.name = "kit-hand-joints";
    hand.add(this.mesh);
    this._e = new THREE.Vector3();
  }
  paint(c, alpha) { this.skin.paint(c, alpha); }

  // call on every frame the hand is read; returns how many joints are shown.
  // eye: the head's position in the world (optional); lit: the pinch is closed
  update(eye, lit) {
    const J = this.hand.joints, k = this.skin;
    if (!J) { this.mesh.visible = false; return 0; }
    k.begin();
    for (let i = 0; i < N; i++) {
      const jt = J[JOINTS[i]];
      if (jt && jt.visible) k.joint(i, jt.position.x, jt.position.y, jt.position.z, jt.jointRadius || this.radius);
    }
    return k.end(eye ? this.hand.worldToLocal(this._e.copy(eye)) : null, lit);
  }

  hide() { this.mesh.visible = false; }

  dispose() { this.skin.dispose(); }
}
