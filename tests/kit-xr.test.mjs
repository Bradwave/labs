// Labs · tests/kit-xr.test.mjs — kit/xr: grab (the same behaviour as the copy the labs used, without allocations),
// instanced hand joints, renderer settings, the floating window. Three r128 from an XR lab's bundle; instance matrices
// are Float32 (tolerances 1e-6).
import { test } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { GrabController, pinchUpdate } from "../kit/xr/grab.js";
import { HandJoints, JOINTS, PIECES, HAND_INSTANCES } from "../kit/xr/hands.js";
import { AimGate, AIM, Beam, HandPointer, hasRay } from "../kit/xr/pointer.js";
import { rendererOptions, startSession, setFoveation } from "../kit/xr/renderer.js";

const require = createRequire(import.meta.url);
const THREE = require("../kit/three.min.js");
const Old = require("./fixtures/grab-legacy.js"); // the copy the XR labs used before the kit (identical in all eight), frozen here

// a repeatable generator
function rng(seed) {
  let s = seed >>> 0;
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
}

// a scene: a turned and scaled parent, two grabbable objects (one scalable within limits, one not)
function world() {
  const scene = new THREE.Scene(), parent = new THREE.Group();
  parent.position.set(0.1, 1.2, -0.4);
  parent.rotation.set(0.3, -0.7, 0.2);
  parent.scale.setScalar(0.6);
  scene.add(parent);
  const a = new THREE.Group(), b = new THREE.Group();
  a.position.set(0.2, 0, 0);
  a.userData.grab = { scalable: true, min: 0.5, max: 3 };
  b.position.set(-0.3, 0.1, 0.2);
  b.userData.grab = { scalable: false };
  parent.add(a, b);
  scene.updateMatrixWorld(true);
  const wp = new THREE.Vector3();
  const pick = (pos) => {
    for (const o of [a, b]) { o.getWorldPosition(wp); if (wp.distanceTo(pos) < 0.12) return o; }
    return null;
  };
  return { scene, a, b, pick };
}

test("pinchUpdate: hysteresis", () => {
  assert.equal(pinchUpdate(false, 0.02), true);
  assert.equal(pinchUpdate(false, 0.03), false);
  assert.equal(pinchUpdate(true, 0.03), true);
  assert.equal(pinchUpdate(true, 0.04), false);
  assert.equal(pinchUpdate(false, 0.05, 0.06, 0.08), true);
});

test("grab: the same result as the old copy, frame by frame", () => {
  for (const seed of [1, 2, 3, 4, 5, 6, 7, 8]) {
    const r = rng(seed), W0 = world(), W1 = world();
    const g0 = new Old.GrabController(THREE, {}), g1 = new GrabController(THREE, {});
    // two sources moving around the objects, pinching and letting go
    const src = ["s0", "s1"].map((id) => ({ id, active: true, pinching: false, pos: new THREE.Vector3(), quat: new THREE.Quaternion() }));
    const e = new THREE.Euler();
    let grabs = 0, twos = 0;
    for (let f = 0; f < 900; f++) {
      for (const s of src) {
        if (r() < 0.04) s.pinching = !s.pinching;
        if (r() < 0.01) s.active = !s.active;
        // near an object or away from it
        const near = (r() < 0.5 ? W0.a : W0.b);
        const wp = near.getWorldPosition(new THREE.Vector3());
        s.pos.set(wp.x + (r() - 0.5) * 0.3, wp.y + (r() - 0.5) * 0.3, wp.z + (r() - 0.5) * 0.3);
        s.quat.setFromEuler(e.set(r() * 6, r() * 6, r() * 6));
      }
      // source s1 sometimes disappears (hand not tracked)
      const list = r() < 0.05 ? [src[0]] : src;
      const dt = 1 / 72 + r() * 0.01;
      g0.update(list.map((s) => ({ ...s, pos: s.pos.clone(), quat: s.quat.clone() })), dt, W0.pick);
      g1.update(list, dt, W1.pick); // the new one can be given the same objects every frame
      if (g1.target) grabs++;
      if (g1.holding.length === 2) twos++;
      assert.deepEqual([...g1.holding], [...g0.holding], `holding, seed ${seed} fotogramma ${f}`);
      assert.equal(g1.target && g1.target === W1.a, g0.target && g0.target === W0.a);
      for (const k of ["a", "b"]) {
        const o0 = W0[k], o1 = W1[k];
        assert.ok(o1.position.distanceTo(o0.position) < 1e-9, `pos ${k}, seed ${seed} f ${f}`);
        assert.ok(Math.abs(o1.quaternion.dot(o0.quaternion)) > 1 - 1e-12, `quat ${k}, seed ${seed} f ${f}`);
        assert.ok(Math.abs(o1.scale.x - o0.scale.x) < 1e-9, `scale ${k}, seed ${seed} f ${f}`);
      }
      for (const id in g0.s) for (const key of ["pinch", "just", "grab"]) assert.equal(g1.s[id][key], g0.s[id][key]);
    }
    assert.ok(grabs > 50 && twos > 5, `the run must grab and use two hands (seed ${seed}: ${grabs}, ${twos})`);
  }
});

test("grab: no allocation after the first grab", () => {
  let made = 0;
  class V extends THREE.Vector3 { constructor(...a) { super(...a); made++; } }
  class Q extends THREE.Quaternion { constructor(...a) { super(...a); made++; } }
  class M extends THREE.Matrix4 { constructor(...a) { super(...a); made++; } }
  const T = { ...THREE, Vector3: V, Quaternion: Q, Matrix4: M };
  const W = world(), g = new GrabController(T, {});
  const wp = W.a.getWorldPosition(new THREE.Vector3());
  const src = [
    { id: "s0", active: true, pinching: true, pos: wp.clone(), quat: new THREE.Quaternion() },
    { id: "s1", active: true, pinching: false, pos: wp.clone().add(new THREE.Vector3(0.2, 0, 0)), quat: new THREE.Quaternion() },
  ];
  g.update(src, 1 / 72, W.pick);
  src[1].pinching = true;
  g.update(src, 1 / 72, W.pick);
  assert.equal(g.holding.length, 2);
  const after = made;
  for (let f = 0; f < 200; f++) {
    src[0].pos.x += 0.001; src[1].pos.x -= 0.0007;
    if (f === 100) src[1].pinching = false; // down to one hand: a new anchor
    if (f === 150) src[1].pinching = true;
    g.update(src, 1 / 72, W.pick);
  }
  assert.equal(made, after, "vectors, quaternions or matrices made while holding");
});

test("hands: one draw call, a dot on every tracked joint, flesh only between joints with a pose", () => {
  const hand = new THREE.Group();
  const mat = new THREE.MeshBasicMaterial();
  const hj = new HandJoints(THREE, hand, mat);
  assert.equal(hj.mesh.parent, hand);
  assert.equal(JOINTS.length, 25);
  assert.equal(PIECES.length, 28, "24 bones and 4 webs of the palm");
  assert.equal(hj.mesh.geometry.instanceCount, HAND_INSTANCES);
  // see-through: a depth pass of the same geometry, just before the colour, after the beams (7) and before the labels (8)
  const { mesh, depth } = hj.skin;
  assert.equal(depth.parent, mesh);
  assert.equal(depth.geometry, mesh.geometry);
  assert.equal(depth.material.uniforms, mesh.material.uniforms);
  assert.ok(!depth.material.colorWrite && depth.material.depthWrite && !mesh.material.depthWrite && mesh.material.transparent && depth.material.transparent);
  assert.ok(depth.renderOrder > 7 && mesh.renderOrder > depth.renderOrder && mesh.renderOrder < 8);
  assert.equal(hj.update(), 0, "no joints");
  assert.equal(hj.mesh.visible, false);
  hand.joints = {};
  JOINTS.forEach((n, i) => {
    const j = new THREE.Group();
    j.position.set(i * 0.01, 1, -0.3);
    j.visible = i !== 3;
    if (i === 4) j.jointRadius = 0.005;
    hand.joints[n] = j;
  });
  const eye = new THREE.Vector3(0.09, 1, 1);
  assert.equal(hj.update(eye, true), 24);
  assert.equal(hj.mesh.visible, true);
  const at = (k) => hj.skin.data.subarray(k * 9, k * 9 + 9);
  const dot = (k) => at(PIECES.length + k);
  // the dot of the index tip: on the joint, moved towards the eyes by the finger's radius, lit by the pinch
  assert.ok(Math.abs(dot(9)[0] - 0.09) < 1e-6 && Math.abs(dot(9)[2] - (-0.3 + 0.0065)) < 1e-6);
  assert.equal(dot(9)[8], 2);
  assert.equal(dot(8)[8], 1);
  assert.equal(dot(3)[3], 0, "no dot on a joint without a pose");
  PIECES.forEach(([a, b], k) => assert.equal(at(k)[3] > 0, a !== 3 && b !== 3, `piece ${a}-${b}`));
  // the fade: 0 at the wrist, 1 at the middle knuckle; none while one of the two is missing
  const along = (k) => { const w = hj.skin.uniforms.uWrist.value, g = hj.skin.uniforms.uAlong.value, q = hand.joints[JOINTS[k]].position; return (q.x - w.x) * g.x + (q.y - w.y) * g.y + (q.z - w.z) * g.z + g.w; };
  assert.ok(Math.abs(along(0)) < 1e-5 && Math.abs(along(11) - 1) < 1e-5);
  hand.joints.wrist.visible = false;
  hj.update(eye, true);
  assert.equal(along(0), 1);
  hand.joints.wrist.visible = true;
  hj.update(eye, true);
  assert.ok(Math.abs(at(PIECES.findIndex(([a, b]) => a === 8 && b === 9))[7] - 0.0065) < 1e-7, "the usual radius");
  hand.joints["thumb-phalanx-distal"].visible = true;
  hj.update(eye, false);
  assert.ok(Math.abs(at(PIECES.findIndex(([a, b]) => a === 3 && b === 4))[7] - 0.005) < 1e-7, "the headset's jointRadius");
  assert.equal(dot(9)[8], 1);
  // the material's colour is the dots' colour, live
  mat.color.set("#ff0000");
  assert.equal(hj.skin.uniforms.uDot.value.getHex(), 0xff0000);
  hj.dispose();
  assert.equal(hand.children.includes(hj.mesh), false);
});

test("renderer: options and foveation", async () => {
  assert.deepEqual(rendererOptions({ antialias: true }), { powerPreference: "high-performance", stencil: false, antialias: true });
  assert.equal(rendererOptions({ stencil: true }).stencil, true, "the lab's options win");
  const bl = { fixedFoveation: 0 };
  const session = { renderState: { baseLayer: bl } };
  let set = null;
  await startSession({ xr: { setSession: async (s) => { set = s; } } }, session);
  assert.equal(set, session);
  assert.equal(bl.fixedFoveation, 1);
  assert.equal(setFoveation(session, 0.5), true);
  assert.equal(bl.fixedFoveation, 0.5);
  assert.equal(setFoveation({ renderState: { baseLayer: {} } }, 1), false, "a browser without foveation");
});

// ---------- kit/xr/window.js ----------
import * as XRW from "../kit/xr/window.js";

// a canvas stand-in: the window only sizes canvases here (drawing needs a browser)
const fakeCanvas = () => ({ width: 0, height: 0, getContext: () => null });
const PALETTE = { C: { card: "#ffffff", ink: "#111111", bg: "#eeeeee", muted: "#777777", accent: "#00aa88", onaccent: "#ffffff", tile2: "#ffcc00" }, name: "light" };

function makeWindow(extra, more) {
  const log = { sounds: [], buzz: [], pressed: [] };
  const state = { on: false, v: 5, off: false };
  const srcs = [0, 1].map((i) => ({
    i, kind: "hand", active: true, down: false, prevDown: false, pinch: false,
    pos: new THREE.Vector3(), tip: new THREE.Vector3(), rayO: new THREE.Vector3(), rayD: new THREE.Vector3(0, 0, -1),
    eng: null, sl: null, tipZ: 1,
  }));
  const items = [
    { id: "go", focal: true, box: XRW.at(0, 0, 2), label: "Go" },
    { id: "tog", box: XRW.at(2, 0), label: "T", on: () => state.on },
    { id: "dim", box: XRW.at(3, 0), label: "D", off: () => state.off },
    { id: "quiet", tab: "b", box: XRW.at(0, 1), label: "Q", silent: true },
    { id: "lbl", tab: "a", kind: "label", box: XRW.at(1, 1, 3), label: "name" },
    { id: "sl", kind: "slider", tab: "a", box: XRW.half(1, 2), slider: { lbl: "s", min: 0, max: 10, step: 1, def: 5, get: () => state.v, set: (v) => (state.v = v), fmt: String } },
  ];
  const win = new XRW.XRWindow(THREE, {
    makeCanvas: fakeCanvas,
    palette: () => PALETTE,
    icon: () => "",
    t: (k) => k,
    sound: (n) => log.sounds.push(n),
    buzz: (s, k, ms) => log.buzz.push([k, ms]),
    tabs: [{ id: "a", icon: "x", label: "A" }, { id: "b", icon: "y", label: "B" }],
    items,
    extra: extra || [],
    sig: () => "",
    onPress: (it) => { log.pressed.push(it.id); return it.id === "tog" ? ((state.on = !state.on) ? "on" : "off") : "tap"; },
    sources: srcs,
    ...(more || {}),
  });
  win.visible = true;
  win.group.updateMatrixWorld(true);
  return { win, log, state, srcs };
}
// a canvas pixel (x, y) on the window, z metres in front of it, in world coordinates
const onWin = (win, x, y, z) => win.mesh.localToWorld(new THREE.Vector3((x / XRW.W - 0.5) * win.PM, (0.5 - y / XRW.H) * win.PMH, z));
const mid = (b) => [b.x + b.w / 2, b.y + b.h / 2];
const W0 = XRW.W;

test("window: the grid of the 4-column body", () => {
  assert.deepEqual(XRW.at(0, 0), { x: 28, y: 188, w: 230, h: 74 });
  assert.deepEqual(XRW.at(0, 0, 2), { x: 28, y: 188, w: 476, h: 74 });
  assert.deepEqual(XRW.at(3, 3), { x: 766, y: 458, w: 230, h: 74 });
  assert.equal(XRW.at(0, 1, 4).x + XRW.at(0, 1, 4).w, XRW.W - 28, "4 columns fill the body");
  assert.deepEqual([XRW.half(0, 2).x, XRW.half(1, 2).x, XRW.half(1, 2).w], [28, 536, 460]);
  assert.deepEqual([XRW.seg(0, 0, 1).x, XRW.seg(1, 0, 1).x, XRW.seg(1, 0, 1).w], [28, 262, 238]);
  // hit targets at least 4 cm at the default size (DESIGN.md §17)
  assert.ok(XRW.L.bh * (0.72 / XRW.W) >= 0.04 * 1.2);
  assert.ok(XRW.at(0, 3).y + XRW.L.bh <= XRW.L.footY, "the last row ends above the footer");
});

test("window: hit-testing (tabs, items of the open tab, labels never, extras)", () => {
  const extra = [{ tab: "b", draw() {}, hit: (px, py) => (px > 500 && py > 460 && py < 530 ? { id: "tile", px } : null) }];
  const { win } = makeWindow(extra);
  const at = (x, y) => win.itemAt(x / XRW.W, 1 - y / XRW.H);
  assert.equal(at(...mid(XRW.at(0, 0, 2))).id, "go");
  assert.equal(at(28 + 160, 104 + 32).id, "tab:a");
  assert.equal(at(28 + 320 + 160, 104 + 32).id, "tab:b");
  assert.equal(at(...mid(XRW.at(1, 1, 3))), null, "a label is not pressable");
  assert.equal(at(...mid(XRW.at(0, 1))), null, "an item of a closed tab");
  assert.equal(at(600, 500), null, "an extra of a closed tab");
  win.tab = "b";
  assert.equal(at(...mid(XRW.at(0, 1))).id, "quiet");
  assert.equal(at(600, 500).id, "tile");
  assert.equal(at(600, 40), null, "the header has no items");
  assert.ok(win.inHead({ u: 0.5, v: 1 - 40 / XRW.H }));
  assert.ok(!win.inHead({ u: 0.5, v: 1 - 300 / XRW.H }));
});

test("window: presses play the kit sound; tabs switch; off items do nothing; silent items leave the sound to the page", () => {
  const { win, log, state } = makeWindow();
  assert.equal(win.press(win.byId("go")), "tap");
  assert.equal(win.press(win.byId("tog")), "on");
  assert.equal(win.press(win.byId("tog")), "off");
  state.off = true;
  assert.equal(win.press(win.byId("dim")), null);
  assert.equal(win.press(win.tabItems[0]), null, "the open tab");
  assert.equal(win.press(win.tabItems[1]), "page");
  assert.equal(win.tab, "b");
  assert.equal(win.press(win.byId("quiet")), "tap");
  assert.deepEqual(log.pressed, ["go", "tog", "tog", "quiet"]);
  assert.deepEqual(log.sounds, ["tap", "on", "off", "page"]);
});

test("window: a fingertip presses by crossing the window, not by resting on it", () => {
  const { win, log, srcs } = makeWindow();
  const s = srcs[0], [x, y] = mid(XRW.at(0, 0, 2));
  for (const z of [0.07, 0.05, 0.03, 0.02, 0.01, 0.0]) { s.tip.copy(onWin(win, x, y, z)); win.handle(s); }
  assert.deepEqual(log.pressed, [], "slowly: tipZ never jumps from above 2.5 cm to 1.5 cm or less");
  for (const z of [0.1, 0.04]) { s.tip.copy(onWin(win, x, y, z)); win.handle(s); }
  s.tip.copy(onWin(win, x, y, 0.01));
  win.hover = null;
  const r = win.handle(s);
  assert.equal(r.it.id, "go");
  assert.equal(win.hover, "go");
  assert.deepEqual(log.pressed, ["go"]);
  s.tip.copy(onWin(win, x, y, 0.005));
  win.handle(s);
  assert.deepEqual(log.pressed, ["go"], "staying pressed does not repeat");
});

test("window: a slider is taken by a fingertip, moves only after 5 mm, never jumps, and lets go 4 cm off the window", () => {
  const { win, log, state, srcs } = makeWindow();
  const s = srcs[0], b = win.byId("sl"), y = b.y + b.h - 30;
  // touched at 30 % of the slider while the value is 50 %
  const x = b.x + b.w * 0.3;
  for (const z of [0.1, 0.04, 0.01]) { s.tip.copy(onWin(win, x, y, z)); win.handle(s); }
  assert.equal(s.eng, "sl");
  assert.equal(win.held, "sl");
  assert.equal(state.v, 5, "no jump to where it was touched");
  s.tip.copy(onWin(win, x + 4, y, 0.005)); // 4 px ≈ 2.8 mm
  assert.equal(win.handle(s).busy, true);
  assert.equal(state.v, 5, "less than 5 mm sideways");
  const g = XRW.Slider.geom(b), run = g.x1 - g.x0;
  s.tip.copy(onWin(win, x + run * 0.2, y, 0.005));
  win.handle(s);
  assert.equal(state.v, 7, "moves with the hand from where it was");
  assert.ok(log.sounds.includes("tick"));
  s.tip.copy(onWin(win, x + run, y, 0.005));
  win.handle(s);
  assert.equal(state.v, 10);
  assert.ok(log.sounds.includes("stop"), "a clunk at the end");
  s.tip.copy(onWin(win, x + run, y, 0.05));
  win.handle(s);
  assert.equal(s.eng, null);
  assert.equal(win.held, null);
});

test("window: a pinch takes a slider close by, and a pinch on the header is returned for grabbing", () => {
  const { win, state, srcs } = makeWindow();
  const s = srcs[0], b = win.byId("sl"), y = b.y + b.h - 30, x = b.x + b.w * 0.5;
  s.pos.copy(onWin(win, x, y, 0.02));
  s.pinch = s.down = true;
  win.handle(s);
  assert.equal(s.eng, "sl");
  const g = XRW.Slider.geom(b);
  s.prevDown = true;
  s.pos.copy(onWin(win, x - (g.x1 - g.x0) * 0.3, y, 0.02));
  win.handle(s);
  assert.equal(state.v, 2);
  s.pinch = s.down = false;
  win.handle(s);
  assert.equal(s.eng, null);
  // the header
  const h = srcs[1];
  h.pos.copy(onWin(win, 600, 40, 0.02));
  h.pinch = h.down = true;
  const r = win.handle(h);
  assert.ok(r.hit && win.inHead(r.hit) && !r.it && r.rising);
  // a pinch on the body is not a header hit
  h.prevDown = false;
  h.pos.copy(onWin(win, 600, 300, 0.02));
  assert.equal(win.handle(h).hit, null);
});

test("window: a controller ray presses on the rising edge and pulses", () => {
  const { win, log, srcs } = makeWindow();
  const s = srcs[0];
  s.kind = "controller";
  const [x, y] = mid(XRW.at(2, 0));
  const p = onWin(win, x, y, 0);
  s.rayO.copy(p).add(new THREE.Vector3(0, 0, 0.5));
  s.rayD.set(0, 0, -1);
  s.down = true;
  win.handle(s);
  assert.deepEqual(log.pressed, ["tog"]);
  assert.equal(s.eng, "ui");
  assert.deepEqual(log.buzz.at(-1), [0.6, 35], "firmer for on");
  s.prevDown = true;
  win.handle(s);
  assert.deepEqual(log.pressed, ["tog"], "held trigger does not repeat");
});

test("window: the beam of a hand + a pinch presses, drags sliders and the header like a controller; without the beam nothing changes", () => {
  const { win, log, state, srcs } = makeWindow();
  const s = srcs[0];
  const step = (x, y, pinch) => {
    s.prevDown = s.down;
    s.down = s.pinch = pinch;
    s.rayO.copy(onWin(win, x, y, 0.5));
    s.rayD.set(0, 0, -1).transformDirection(win.mesh.matrixWorld);
    s.pos.copy(s.rayO);
    s.tip.copy(s.rayO);
    win.hover = null;
    const r = win.handle(s);
    if (!s.down && s.eng === "ui") s.eng = null;
    return r;
  };
  const go = win.byId("go"), [gx, gy] = mid(go);
  step(gx, gy, false);
  step(gx, gy, true);
  assert.deepEqual(log.pressed, [], "a pinch in the air, no beam");
  assert.equal(s.eng, null);
  step(gx, gy, false);
  s.aim = true;
  const r = step(gx, gy, false);
  assert.ok(r.hit && Math.abs(r.hit.d - 0.5) < 1e-6);
  assert.equal(win.hover, "go");
  step(gx, gy, true);
  step(gx, gy, true);
  assert.deepEqual(log.pressed, ["go"], "once per pinch");
  assert.equal(s.eng, "ui");
  step(gx, gy, false);
  // a slider: taken by the pinch, follows the beam, let go when the pinch opens
  const sl = win.byId("sl"), y = sl.y + sl.h / 2, x = sl.x + sl.w / 2;
  step(x, y, false);
  step(x, y, true);
  assert.equal(s.eng, "sl");
  assert.equal(state.v, 5, "no jump");
  step(x + sl.w * 0.3, y, true);
  assert.ok(state.v > 5);
  step(x + sl.w * 0.3, y, false);
  assert.equal(s.eng, null);
  // the header comes back as a hit without an item (the shell grabs the window)
  step(W0 / 2, 20, false);
  const h = step(W0 / 2, 20, true);
  assert.ok(h.rising && !h.it && win.inHead(h.hit));
  // close to the window the hand touches
  s.tip.copy(onWin(win, gx, gy, 0.05));
  assert.equal(win.touching(s), true);
  s.tip.copy(s.pos.copy(onWin(win, gx, gy, 0.3)));
  assert.equal(win.touching(s), false);
});

test("aim gate: thumb and index close by turn the beam on; direct touch, a fist, the palm menu and a pinch already closed do not", () => {
  const ok = { ray: true, gap: 0.045, pinch: false, curl: 1.4, facing: -0.2, block: false, held: false };
  const run = (g, f, n = 20) => { let r; for (let i = 0; i < n; i++) r = g.update(0.02, { ...ok, ...f }); return r; };
  const g = new AimGate();
  assert.equal(g.update(0.02, ok), false, "not at once");
  assert.equal(run(g, {}), true);
  assert.equal(run(g, { gap: 0.065 }), true, "hysteresis");
  assert.equal(run(g, { gap: 0.09 }, 3), true, "a short grace");
  assert.equal(run(g, { gap: 0.09 }), false, "open hand");
  for (const [why, f] of Object.entries({ "no direction": { ray: false }, open: { gap: 0.07 }, fist: { curl: 0.8 }, palm: { facing: 0.8 }, touching: { block: true }, "pinch first": { pinch: true, gap: 0.015 } }))
    assert.equal(run(new AimGate(), f), false, why);
  // the click: the beam is on, the fingers close, and it stays on while it holds, whatever happens
  const h = new AimGate();
  run(h, {});
  assert.equal(run(h, { pinch: true, gap: 0.015 }), true);
  assert.equal(run(h, { pinch: true, gap: 0.015, held: true, block: true, facing: 0.9, ray: false }), true);
  assert.equal(h.update(0.02, { ...ok, block: true }), false, "at once when something is within reach");
  assert.ok(AIM.gapOn < AIM.gapOff);
  assert.equal(hasRay({ kind: "controller" }), true);
  assert.equal(hasRay({ kind: "hand", aim: false }), false);
  assert.equal(hasRay({ kind: "hand", aim: true }), true);
});

test("hand pointer and beam: the headset's direction, smoothed; the cursor where it meets something; no allocation per frame", () => {
  let made = 0;
  class V extends THREE.Vector3 { constructor(...a) { super(...a); made++; } }
  const T = { ...THREE, Vector3: V };
  const ctrl = new THREE.Group(), J = {}, eye = new THREE.Vector3(0, 1.6, 0);
  // a right hand, palm down, fingers forwards, thumb and index 4 cm apart
  const at = { wrist: [0, 0, 0], "thumb-tip": [-0.03, -0.03, -0.1], "index-finger-metacarpal": [-0.015, 0, -0.03], "middle-finger-metacarpal": [0, 0, -0.03], "pinky-finger-metacarpal": [0.02, 0, -0.03],
    "index-finger-phalanx-proximal": [-0.024, 0, -0.094], "index-finger-tip": [-0.024, -0.03, -0.14] };
  for (const n in at) { J[n] = new THREE.Group(); J[n].position.set(...at[n]).add(new THREE.Vector3(0.2, 1.2, -0.3)); J[n].visible = true; }
  const s = { kind: "hand", handed: "right", pinch: false, rayO: new THREE.Vector3(), rayD: new THREE.Vector3(), aim: false };
  const p = new HandPointer(T), b = new Beam(T, new THREE.Group()), from = new THREE.Vector3(0.2, 1.2, -0.4);
  const frame = (dist) => { p.read(s, ctrl, J, 0.014); p.update(s, J, eye, 0.014, false, false); b.update(0.014, s.aim, from, s.rayO, s.rayD, dist, s.pinch, eye, 0.7); };
  ctrl.position.set(0.2, 1.2, -0.35);
  ctrl.updateMatrixWorld(true);
  for (let i = 0; i < 10; i++) frame(0);
  assert.equal(s.aim, true);
  assert.ok(s.rayD.distanceTo(new THREE.Vector3(0, 0, -1)) < 1e-6);
  const before = made;
  for (let i = 0; i < 30; i++) frame(0.5);
  assert.equal(made, before);
  assert.equal(b.mesh.visible, true);
  assert.equal(b.dot.visible, true);
  assert.ok(Math.abs(b.dot.position.z - (-0.35 - 0.494)) < 1e-6, "just before what it meets");
  frame(0);
  assert.equal(b.dot.visible, false, "no cursor in the air");
  // a small turn arrives a little later, steadier when the fingers are closing
  const lag = (gap) => { J["index-finger-tip"].position.copy(J["thumb-tip"].position).x += gap; ctrl.rotation.y = 0; ctrl.updateMatrixWorld(true); p.reset(s); p.read(s, ctrl, J, 0.014); ctrl.rotation.y = 0.02; ctrl.updateMatrixWorld(true); p.read(s, ctrl, J, 0.014); return Math.abs(s.rayD.x) / 0.02; };
  const wide = lag(0.05), closing = lag(0.03);
  assert.ok(wide > closing && closing > 0 && wide < 1);
  // the palm towards the eyes: the menu's gesture, not a pointer
  p.reset(s);
  for (let i = 0; i < 10; i++) { p.read(s, ctrl, J, 0.014); p.update(s, J, new THREE.Vector3(0.2, 0.2, -0.33), 0.014, false, false); }
  assert.equal(s.aim, false);
  b.hide();
  assert.equal(b.mesh.visible, false);
});

test("window: the grab bar zone and its hot colour", () => {
  const { win } = makeWindow();
  const bp = win.bar.getWorldPosition(new THREE.Vector3());
  assert.ok(win.nearBar(bp));
  assert.ok(win.nearBar(bp.clone().add(new THREE.Vector3(0.15, 0.05, 0))));
  assert.ok(!win.nearBar(bp.clone().add(new THREE.Vector3(0, 0.1, 0))));
  win.setBarHot(true);
  assert.equal("#" + win.barMat.color.getHexString(), PALETTE.C.tile2);
  win.setBarHot(false);
  assert.equal("#" + win.barMat.color.getHexString(), PALETTE.C.ink);
  win.visible = false;
  assert.ok(!win.nearBar(bp), "a hidden window has no bar");
});

test("window: four tabs fit across the window; three keep the 320 px pitch", () => {
  const mk = (n) => new XRW.XRWindow(THREE, {
    makeCanvas: fakeCanvas, palette: () => PALETTE, icon: () => "", t: (k) => k, sound() {}, buzz() {}, items: [], sig: () => "", onPress: () => "tap", sources: [],
    tabs: Array.from({ length: n }, (_, i) => ({ id: "t" + i, icon: "x", label: "T" + i })),
  });
  const three = mk(3).tabItems, four = mk(4).tabItems;
  assert.deepEqual(three.map((t) => [t.x, t.w]), [[28, 324], [348, 324], [668, 324]]);
  const last = four[3];
  assert.equal(last.x + last.w, XRW.W - 28, "the fourth tab ends at the right margin");
  assert.equal(four[1].x, four[0].x + four[0].w - 4, "neighbours share their border");
});

test("window: an area is pressed and dragged by a fingertip or a ray; one without onTouch is not pressable", () => {
  const touches = [];
  const { win, srcs } = makeWindow();
  const area = { id: "plot", kind: "area", tab: "b", box: XRW.at(0, 2, 4, 164), draw() {}, onTouch: (px, py) => touches.push(Math.round(px)) };
  const still = { id: "still", kind: "area", tab: "b", box: XRW.at(1, 1, 3), draw() {} };
  win.items.push(area, still);
  Object.assign(area, area.box);
  Object.assign(still, still.box);
  win.tab = "b";
  assert.equal(win.itemAt((still.x + 50) / XRW.W, 1 - (still.y + 30) / XRW.H), null);
  // fingertip: crossing starts the drag at the touched point, then it follows until 4 cm off the window
  const s = srcs[0], y = area.y + 80;
  for (const z of [0.1, 0.04, 0.01]) { s.tip.copy(onWin(win, 200, y, z)); win.handle(s); }
  assert.equal(s.eng, "area");
  assert.deepEqual(touches, [200]);
  s.tip.copy(onWin(win, 300, y, 0.02));
  assert.equal(win.handle(s).busy, true);
  assert.equal(win.hover, "plot");
  s.tip.copy(onWin(win, area.x + area.w + 40, y, 0.02)); // just past the edge: kept inside the area
  win.handle(s);
  assert.deepEqual(touches, [200, 300, area.x + area.w]);
  s.tip.copy(onWin(win, area.x + area.w + 200, y, 0.02)); // well off the area: the drag ends (it used to stay stuck)
  win.handle(s);
  assert.equal(s.eng, null, "let go off the area");
  // again, then let go 4 cm in front of the window, and pushed 4 cm through it
  for (const z0 of [0.06, -0.06]) {
    for (const z of [0.1, 0.04, 0.01]) { s.tip.copy(onWin(win, 300, y, z)); win.handle(s); }
    assert.equal(s.eng, "area");
    s.tip.copy(onWin(win, 300, y, z0));
    win.handle(s);
    assert.equal(s.eng, null, `let go at ${z0} m`);
  }
  // controller: trigger on the area, drag along the ray, release
  const c = srcs[1];
  c.kind = "controller";
  const aim = (x) => { const p = onWin(win, x, y, 0); c.rayO.copy(p).add(new THREE.Vector3(0, 0, 0.5)); c.rayD.set(0, 0, -1); };
  aim(400); c.down = true; c.prevDown = false; win.handle(c);
  assert.equal(c.eng, "area");
  aim(500); c.prevDown = true; win.handle(c);
  c.down = false; win.handle(c);
  assert.equal(c.eng, null);
  assert.deepEqual(touches.slice(-2), [400, 500]);
});

test("window: the hide button hides it by ray + trigger or a fingertip crossing, and only when asked for", () => {
  assert.equal(makeWindow().win.hideBtn, null, "no button without hide");
  let hidden = 0;
  const { win, log, srcs } = makeWindow(null, { hide: true, onHide: () => hidden++ });
  const s = srcs[0];
  const p = win.hideBtn.getWorldPosition(new THREE.Vector3());
  s.kind = "controller";
  s.rayO.copy(p).add(new THREE.Vector3(0, 0, 0.5));
  s.rayD.set(0, 0, -1);
  const r = win.handle(s);
  assert.ok(r && r.hit && r.hit.d > 0.4 && !r.it, "the ray stops on the button");
  assert.equal(win.inHead(r.hit), false, "not a header grab");
  assert.equal(win.visible, true, "pointing alone does not hide");
  s.down = true;
  win.handle(s);
  assert.equal(win.visible, false);
  assert.equal(hidden, 1);
  assert.equal(log.sounds.at(-1), "off");
  // a fingertip: resting in front does nothing, crossing the face hides
  win.visible = true;
  const h = srcs[1];
  for (const z of [0.05, 0.03]) { h.tip.copy(p).add(new THREE.Vector3(0, 0, 0.008 + z)); win.handle(h); }
  assert.equal(win.visible, true);
  h.tip.copy(p).add(new THREE.Vector3(0, 0, 0.012));
  win.handle(h);
  assert.equal(win.visible, false);
  assert.equal(hidden, 2);
});

// ---------- kit/xr/menu.js ----------
import { PalmGate, HoldButton, StickMap, XRMenu, UNDO_MS, HOLD_MS, CW, CH, listLayout } from "../kit/xr/menu.js";
import { arrivalMode } from "../kit/xr/app.js";
import { XR_LABS } from "../kit/xr/labs.js";

test("palm gate: opens after 0.3 s facing and looked at; the timer is capped; hysteresis; closes on away, busy and lost", () => {
  const up = { tracked: true, facing: 0.9, look: 0.9, busy: false };
  const run = (g, f, secs) => { let o; for (let t = 0; t < secs - 1e-9; t += 0.05) o = g.update(0.05, f); return o; };
  let g = new PalmGate();
  assert.equal(run(g, up, 0.25), false);
  assert.equal(run(g, up, 0.1), true);
  assert.equal(run(new PalmGate(), { ...up, look: 0.5 }, 2), false, "palm up but not looked at");
  assert.equal(run(new PalmGate(), { ...up, busy: true }, 2), false, "a pinching hand does not open it");
  // ten seconds up, then away: closed within 0.15 s, not twenty seconds
  g = new PalmGate();
  run(g, up, 10);
  assert.equal(run(g, { ...up, facing: 0.6 }, 2), true, "between the thresholds it stays open");
  assert.equal(run(g, { ...up, facing: 0.3 }, 0.1), true);
  assert.equal(run(g, { ...up, facing: 0.3 }, 0.1), false);
  // the hand leaves the view: closed after 0.3 s, not frozen
  g = new PalmGate();
  run(g, up, 1);
  assert.equal(run(g, { tracked: false }, 0.25), true);
  assert.equal(run(g, { tracked: false }, 0.1), false);
  // pinching closes it at once
  g = new PalmGate();
  run(g, up, 1);
  assert.equal(g.update(0.016, { ...up, busy: true }), false);
  // closed by an action: it reopens only after the palm has turned away
  g = new PalmGate();
  run(g, up, 1);
  g.close();
  assert.equal(run(g, up, 2), false, "latched while the palm stays up");
  run(g, { ...up, facing: 0.2 }, 0.1);
  assert.equal(run(g, up, 0.4), true);
});

test("hold button: a tap, one hold at 600 ms, progress while held", () => {
  const b = new HoldButton(600);
  assert.deepEqual(b.update(true, 0), { tap: false, hold: false, progress: 0 });
  assert.equal(b.update(true, 300).progress, 0.5);
  assert.equal(b.update(false, 400).tap, true);
  b.update(true, 1000);
  const h = b.update(true, 1600);
  assert.equal(h.hold, true);
  assert.equal(b.update(true, 2500).hold, false, "once");
  assert.equal(b.update(false, 2600).tap, false, "a hold is not also a tap");
});

test("stick: a dead zone, up is +, a sideways flick once until it comes back", () => {
  const st = new StickMap();
  assert.equal(st.update(0, -0.1).v, 0);
  assert.ok(st.update(0, -1).v > 0.99, "pushed up (axis −1) is +1");
  assert.ok(st.update(0, 0.6).v < 0);
  assert.equal(st.update(0.9, 0.3).v, 0, "a sideways push does not move the parameter");
  assert.equal(st.update(0.9, 0).flick, 0, "still held: no second flick");
  st.update(0, 0);
  assert.equal(st.update(-0.8, 0).flick, -1);
});

// a menu with two controllers and two hands, and the lab's actions counted
function makeMenu(more) {
  const log = { sounds: [], focal: 0, reset: 0, undone: 0, recentre: 0, end: 0, param: [], preset: [] };
  const btn = () => ({ pressed: false });
  const srcs = [0, 1].map((i) => ({
    i, kind: "controller", handed: i ? "right" : "left", active: true, down: false, prevDown: false, pinch: false, eng: null,
    gp: { buttons: [0, 1, 2, 3, 4, 5].map(btn), axes: [0, 0, 0, 0] },
    pos: new THREE.Vector3(i ? 0.2 : -0.2, 1, -0.3), tip: new THREE.Vector3(), rayO: new THREE.Vector3(), rayD: new THREE.Vector3(0, 0, -1),
  }));
  const win = { visible: true };
  const hands = [{ joints: {} }, { joints: {} }];
  const menu = new XRMenu(THREE, {
    makeCanvas: fakeCanvas, palette: () => PALETTE, icon: () => "", t: (k) => k,
    sound: (n) => log.sounds.push(n), buzz: () => {},
    sources: srcs, hands, window: win,
    focal: { label: "Play", icon: "play", run: () => { log.focal++; return "on"; } },
    reset: () => { log.reset++; return () => log.undone++; },
    recentre: () => log.recentre++, end: () => log.end++,
    param: (v, dt) => log.param.push(v), preset: (d) => log.preset.push(d),
    ...(more || {}),
  });
  const head = { pos: new THREE.Vector3(0, 1.6, 0), quat: new THREE.Quaternion() };
  return { menu, log, srcs, win, hands, head };
}
const B = 5, A = 4;
const press = (s, k, on) => (s.gp.buttons[k].pressed = on);

test("menu: B/Y tap resets with Undo for 5 s; a second tap undoes; a lab without undo always resets", () => {
  const { menu, log, srcs, head } = makeMenu();
  const s = srcs[1];
  let now = 0;
  const tapB = () => { press(s, B, true); menu.update((now += 50), 0.05, head); press(s, B, false); menu.update((now += 50), 0.05, head); };
  tapB();
  assert.equal(log.reset, 1);
  assert.equal(menu.undoLeft(now), 5);
  tapB();
  assert.equal(log.undone, 1, "within 5 s the second press undoes");
  tapB();
  assert.equal(log.reset, 2);
  now += UNDO_MS;
  tapB();
  assert.equal(log.reset, 3, "after 5 s it resets again");
  const m2 = makeMenu({ reset: () => { m2.log.reset++; return null; } });
  for (let k = 0; k < 3; k++) { press(m2.srcs[1], B, true); m2.menu.update(k * 100, 0.05, head); press(m2.srcs[1], B, false); m2.menu.update(k * 100 + 50, 0.05, head); }
  assert.equal(m2.log.reset, 3, "Force's retry: every press retries");
});

test("menu: A/X runs the focal action; B/Y held opens the card above that controller and B/Y closes it", () => {
  const { menu, log, srcs, head } = makeMenu();
  const s = srcs[0];
  press(s, A, true); menu.update(0, 0.016, head); press(s, A, false); menu.update(50, 0.016, head);
  assert.equal(log.focal, 1);
  press(s, B, true);
  for (let t = 0; t <= HOLD_MS + 20; t += 20) menu.update(100 + t, 0.02, head);
  assert.equal(menu.isOpen, true);
  assert.equal(menu.owner, s);
  assert.equal(log.reset, 0, "a hold is not a reset");
  assert.ok(menu.card.position.distanceTo(s.pos.clone().add(new THREE.Vector3(0, 0.14, 0))) < 1e-6, "14 cm above the controller");
  press(s, B, false); menu.update(800, 0.02, head);
  press(s, B, true); menu.update(850, 0.02, head); press(s, B, false); menu.update(900, 0.02, head);
  assert.equal(menu.isOpen, false, "B/Y again closes it");
  assert.equal(log.reset, 0);
});

// the card's item centre in world coordinates, z metres in front of it
const onCard = (menu, id, z) => {
  const it = menu.items.find((i) => i.id === id);
  menu.card.updateMatrixWorld(true);
  return menu.mesh.localToWorld(new THREE.Vector3(((it.x + it.w / 2) / CW - 0.5) * CW * menu.MPP, (0.5 - (it.y + it.h / 2) / CH) * CH * menu.MPP, z));
};

test("menu: presses by ray; Window keeps it open, Recentre closes it; Exit needs a 0.6 s hold", () => {
  const { menu, log, srcs, win, head } = makeMenu();
  const s = srcs[1];
  menu.open(srcs[0]);
  menu.update(0, 0.016, head);
  const aim = (id) => { const p = onCard(menu, id, 0); s.rayO.copy(p).add(new THREE.Vector3(0, 0, 0.4).applyQuaternion(menu.card.quaternion)); s.rayD.copy(p).sub(s.rayO).normalize(); };
  const click = (id, t) => { aim(id); s.prevDown = false; s.down = true; const r = menu.handle(s, t); s.prevDown = true; s.down = false; menu.handle(s, t + 10); s.prevDown = false; return r; };
  const r = click("window", 100);
  assert.ok(r && r.hit.d > 0.3, "the ray stops on the card");
  assert.equal(win.visible, false);
  assert.equal(menu.isOpen, true, "Window keeps the menu open");
  click("reset", 200);
  assert.equal(log.reset, 1);
  assert.equal(menu.isOpen, true, "Reset keeps it open, for Undo");
  // Exit: let go after 0.3 s → nothing; hold 0.6 s → the session ends
  aim("exit"); s.down = true; menu.handle(s, 300); s.prevDown = true;
  menu.update(450, 0.016, head); menu.handle(s, 450);
  menu.update(600, 0.016, head);
  s.down = false; menu.handle(s, 610); s.prevDown = false;
  menu.update(1000, 0.016, head);
  assert.equal(log.end, 0, "released early");
  aim("exit"); s.down = true; menu.handle(s, 1100); s.prevDown = true;
  for (let t = 1100; t <= 1100 + HOLD_MS + 40; t += 40) { menu.handle(s, t); menu.update(t, 0.04, head); }
  assert.equal(menu.isOpen, false, "held 0.6 s: the menu closes and the session ends (next test)");
  s.down = false;
  // recentre closes
  menu.open(srcs[0]); menu.update(2000, 0.016, head);
  click("recentre", 2100);
  assert.equal(log.recentre, 1);
  assert.equal(menu.isOpen, false);
});

test("menu: the exit hold ends the session", async () => {
  const { menu, log, srcs, head } = makeMenu();
  const s = srcs[1];
  menu.open(srcs[0]); menu.update(0, 0.016, head);
  const p = onCard(menu, "exit", 0);
  s.rayO.copy(p).add(new THREE.Vector3(0, 0, 0.4).applyQuaternion(menu.card.quaternion)); s.rayD.copy(p).sub(s.rayO).normalize();
  s.down = true;
  for (let t = 0; t <= HOLD_MS + 40; t += 40) { menu.handle(s, t); s.prevDown = true; menu.update(t, 0.04, head); }
  await new Promise((r) => setTimeout(r, 0));
  assert.equal(log.end, 1);
});

test("menu: the left palm opens it; the same hand's fingertip is ignored, the other one pokes", () => {
  const { menu, log, srcs, hands, head } = makeMenu();
  const L = srcs[0], R = srcs[1];
  L.kind = R.kind = "hand";
  // a left palm 45 cm in front of the eyes and 30 cm below, turned towards them
  const J = {};
  for (const n of ["wrist", "index-finger-metacarpal", "pinky-finger-metacarpal", "middle-finger-metacarpal"]) J[n] = { visible: true, position: new THREE.Vector3() };
  hands[0].joints = J;
  const c = new THREE.Vector3(0, 1.3, -0.45), toEye = head.pos.clone().sub(c).normalize();
  const side = new THREE.Vector3(1, 0, 0), fwd = new THREE.Vector3().crossVectors(toEye, side).normalize(); // fingers away from the body
  J["wrist"].position.copy(c).addScaledVector(fwd, -0.05);
  J["middle-finger-metacarpal"].position.copy(c).addScaledVector(fwd, 0.05);
  // a left hand palm up: the thumb (index side) points left
  J["index-finger-metacarpal"].position.copy(c).addScaledVector(side, -0.03).addScaledVector(fwd, 0.04);
  J["pinky-finger-metacarpal"].position.copy(c).addScaledVector(side, 0.03).addScaledVector(fwd, 0.04);
  head.quat.setFromUnitVectors(new THREE.Vector3(0, 0, -1), c.clone().sub(head.pos).normalize());
  let t = 0;
  for (; t < 400; t += 20) menu.update(t, 0.02, head);
  assert.equal(menu.isOpen, true);
  assert.equal(menu.owner, L);
  // the owner's own fingertip on the card does nothing
  L.tip.copy(onCard(menu, "recentre", 0.04)); menu.handle(L, t);
  L.tip.copy(onCard(menu, "recentre", 0.0)); assert.equal(menu.handle(L, t), null);
  assert.equal(log.recentre, 0);
  // the right fingertip crossing the card presses
  for (const z of [0.05, 0.03, 0.01]) { R.tip.copy(onCard(menu, "recentre", z)); menu.handle(R, t); }
  assert.equal(log.recentre, 1);
  assert.equal(menu.isOpen, false, "an action closes it");
  // the palm turned away and back: it opens again
  hands[0].joints = {};
  for (let k = 0; k < 20; k++) menu.update((t += 20), 0.02, head);
  hands[0].joints = J;
  for (let k = 0; k < 20; k++) menu.update((t += 20), 0.02, head);
  assert.equal(menu.isOpen, true);
});

test("menu: the stick moves the main parameter and flicks presets; not while the controller holds something", () => {
  const { menu, log, srcs, head } = makeMenu();
  const s = srcs[1];
  s.gp.axes[3] = -1; menu.update(0, 0.02, head);
  assert.ok(log.param.at(-1) > 0.99);
  s.gp.axes[3] = 0; s.gp.axes[2] = 0.9; menu.update(20, 0.02, head); menu.update(40, 0.02, head);
  assert.deepEqual(log.preset, [1]);
  s.eng = "handle"; s.gp.axes[2] = 0; s.gp.axes[3] = -1; const n = log.param.length; menu.update(60, 0.02, head);
  assert.equal(log.param.length, n);
});

// ---------- the lab switcher (menu.js "labs" page) and the arrival hint (app.js) ----------
const LABS = [{ slug: "a-xr", name: "A Lab XR", bg: "#fff", ink: "#000" }, { slug: "b-xr", name: "B XR", bg: "#eee", ink: "#111" }];
const onPage = (menu, id) => {
  const P = menu.cur(), it = P.items.find((i) => i.id === id);
  menu.card.updateMatrixWorld(true);
  return P.mesh.localToWorld(new THREE.Vector3(((it.x + it.w / 2) / P.W - 0.5) * P.W * P.mpp, (0.5 - (it.y + it.h / 2) / P.H) * P.H * P.mpp, 0));
};

test("labs list: generated from apps.json, every XR lab once, with its colours", () => {
  assert.ok(XR_LABS.length >= 6);
  assert.equal(new Set(XR_LABS.map((l) => l.slug)).size, XR_LABS.length);
  for (const l of XR_LABS) assert.match(l.bg + l.ink, /^#[0-9a-fA-F]{6}#[0-9a-fA-F]{6}$/);
  const lay = listLayout(XR_LABS);
  assert.equal(lay.items.filter((i) => i.id.startsWith("go:")).length, XR_LABS.length);
  assert.ok(lay.items.some((i) => i.id === "home") && lay.items.some((i) => i.id === "back"));
});

test("menu: Labs opens the list; a lab ends the session and opens it with ?xr=; this lab and Back stay", async () => {
  const went = [];
  let mode = "vr";
  const { menu, log, srcs, head } = makeMenu({ labs: LABS, here: "a-xr", mode: () => mode, navigate: (u) => went.push(u) });
  const s = srcs[1];
  const click = (id, t) => { const p = onPage(menu, id); s.rayO.copy(p).add(new THREE.Vector3(0, 0, 0.4).applyQuaternion(menu.card.quaternion)); s.rayD.copy(p).sub(s.rayO).normalize(); s.prevDown = false; s.down = true; menu.handle(s, t); s.prevDown = true; s.down = false; menu.handle(s, t + 10); s.prevDown = false; };
  menu.open(srcs[0]); menu.update(0, 0.016, head);
  click("labs", 100);
  assert.equal(menu.page, "labs");
  assert.equal(menu.isOpen, true);
  click("back", 200);
  assert.equal(menu.page, "menu");
  click("labs", 300);
  click("go:a-xr", 400);
  assert.equal(menu.isOpen, true, "this lab: nothing to switch to");
  assert.equal(menu.page, "menu");
  click("labs", 500);
  click("go:b-xr", 600);
  await new Promise((r) => setTimeout(r, 0));
  assert.equal(menu.isOpen, false);
  assert.equal(log.end, 1);
  assert.deepEqual(went, ["../b-xr/?xr=vr"]);
  mode = null;
  menu.open(srcs[0]); menu.update(1000, 0.016, head);
  click("labs", 1100); click("home", 1200);
  await new Promise((r) => setTimeout(r, 0));
  assert.equal(went[1], "../", "All labs: the landing page");
  menu.open(srcs[0]);
  assert.equal(menu.page, "menu", "the menu always opens on its first page");
});

test("arrival hint: ?xr=ar or ?xr=vr, nothing else", () => {
  assert.equal(arrivalMode("?xr=vr"), "vr");
  assert.equal(arrivalMode("?monitor=1&xr=ar"), "ar");
  assert.equal(arrivalMode("?xr=xx"), null);
  assert.equal(arrivalMode(""), null);
});
