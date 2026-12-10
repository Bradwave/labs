// Labs · tests/kit-xr.test.mjs — kit/xr: grab (the same behaviour as the copy the labs used, without allocations),
// instanced hand joints, renderer settings, the floating window. Three r128 from an XR lab's bundle; instance matrices
// are Float32 (tolerances 1e-6).
import { test } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { GrabController, pinchUpdate } from "../kit/xr/grab.js";
import { HandJoints, JOINTS } from "../kit/xr/hands.js";
import { rendererOptions, startSession, setFoveation } from "../kit/xr/renderer.js";

const require = createRequire(import.meta.url);
const THREE = require("../attractor-lab-xr/js/three.min.js");
const Old = require("../surface-lab-xr/grab.js"); // the copy the XR labs used (identical in all eight)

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

test("hand joints: one InstancedMesh, instances on the joints, hidden where there is no pose", () => {
  const hand = new THREE.Group();
  const mat = new THREE.MeshBasicMaterial();
  const hj = new HandJoints(THREE, hand, mat);
  assert.equal(hj.mesh.parent, hand);
  assert.equal(hj.mesh.count, 25);
  assert.equal(JOINTS.length, 25);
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
  assert.equal(hj.update(), 24);
  assert.equal(hj.mesh.visible, true);
  const m = new THREE.Matrix4(), p = new THREE.Vector3(), q = new THREE.Quaternion(), s = new THREE.Vector3();
  hj.mesh.getMatrixAt(9, m); m.decompose(p, q, s);
  assert.ok(p.distanceTo(new THREE.Vector3(0.09, 1, -0.3)) < 1e-6);
  assert.ok(Math.abs(s.x - 0.008) < 1e-7, "default radius");
  hj.mesh.getMatrixAt(4, m); m.decompose(p, q, s);
  assert.ok(Math.abs(s.x - 0.005) < 1e-7, "the headset's jointRadius");
  hj.mesh.getMatrixAt(3, m); m.decompose(p, q, s);
  assert.equal(s.x, 0, "a joint without a pose");
  // the joint's rotation reaches the instance
  hand.joints.wrist.quaternion.setFromAxisAngle(new THREE.Vector3(0, 1, 0), 0.7);
  hj.update(); hj.mesh.getMatrixAt(0, m); m.decompose(p, q, s);
  assert.ok(Math.abs(Math.abs(q.dot(hand.joints.wrist.quaternion)) - 1) < 1e-6);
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

function makeWindow(extra) {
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
  });
  win.visible = true;
  win.group.updateMatrixWorld(true);
  return { win, log, state, srcs };
}
// a canvas pixel (x, y) on the window, z metres in front of it, in world coordinates
const onWin = (win, x, y, z) => win.mesh.localToWorld(new THREE.Vector3((x / XRW.W - 0.5) * win.PM, (0.5 - y / XRW.H) * win.PMH, z));
const mid = (b) => [b.x + b.w / 2, b.y + b.h / 2];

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
  s.tip.copy(onWin(win, 2000, y, 0.02)); // beyond the window: kept inside the area
  win.handle(s);
  assert.deepEqual(touches, [200, 300, area.x + area.w]);
  s.tip.copy(onWin(win, 300, y, 0.06));
  win.handle(s);
  assert.equal(s.eng, null, "let go 4 cm off the window");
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
