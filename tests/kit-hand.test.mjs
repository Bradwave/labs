// Labs · tests/kit-hand.test.mjs — kit/hand: the One Euro filter, velocity by least squares, hand features (pinch with
// hysteresis, open / fist / pointing, the hand's axis) and the tracker's mapping and hand matching, without a camera.
// The camera, the worker and MediaPipe itself are checked in a browser by tools/hand-smoke.mjs.
import { test } from "node:test";
import assert from "node:assert/strict";
import { OneEuro, Velocity, lsSlope } from "../kit/hand/filters.js";
import { features, axisOf, screenSlope, PINCH_ON, PINCH_OFF, BONES } from "../kit/hand/pose.js";
import { HandTracker } from "../kit/hand/tracker.js";

const near = (a, b, eps = 1e-9, msg) => assert.ok(Math.abs(a - b) <= eps, msg || `${a} ≉ ${b}`);

test("OneEuro: holds a constant, smooths noise at rest, follows a fast ramp closely", () => {
  const f = new OneEuro(1, 0.007);
  for (let i = 0; i < 50; i++) near(f.filter(5, i / 30), 5);
  // noise at rest: the output moves much less than the input
  const g = new OneEuro(1, 0.007);
  let maxIn = 0, maxOut = 0;
  for (let i = 0; i < 300; i++) {
    const x = 100 + (i % 2 ? 3 : -3);
    const y = g.filter(x, i / 30);
    if (i > 30) {
      maxIn = Math.max(maxIn, Math.abs(x - 100));
      maxOut = Math.max(maxOut, Math.abs(y - 100));
    }
  }
  assert.ok(maxOut < maxIn / 3, `jitter ${maxOut} from ${maxIn}`);
  // a fast ramp (600 px/s): the lag stays under 2 frames of motion
  const h = new OneEuro(1, 0.007);
  let y = 0;
  for (let i = 0; i < 60; i++) y = h.filter(20 * i, i / 30);
  assert.ok(20 * 59 - y < 40, `lag ${20 * 59 - y}`);
  // same timestamp twice: no division by zero
  near(h.filter(9999, 59 / 30), y);
});

test("Velocity and lsSlope: exact on uniform motion, window respected", () => {
  const v = new Velocity(0.12);
  for (let i = 0; i < 20; i++) v.push(i / 60, 3 + 250 * (i / 60), 7 - 40 * (i / 60));
  near(v.vx, 250, 1e-6);
  near(v.vy, -40, 1e-6);
  // a change of speed shows once the window has passed
  for (let i = 20; i < 40; i++) v.push(i / 60, 3 + 250 * (20 / 60) + 100 * ((i - 20) / 60), 0);
  near(v.vx, 100, 1e-6);
  const s = Array.from({ length: 10 }, (_, i) => ({ t: i * 0.1, s: 2 * i * 0.1 + 1 }));
  near(lsSlope(s, "s"), 2, 1e-12);
  assert.equal(lsSlope(s.slice(0, 1), "s"), 0);
});

// a right hand held up, palm to the camera, in pixels (y down): wrist at the bottom, fingers up
function hand({ fold = [false, false, false, false], pinch = false, tilt = 0 } = {}) {
  const P = [];
  const at = (x, y) => P.push({ x, y });
  at(500, 800); // 0 wrist
  at(450, 760), at(420, 720), at(400, 690), at(385, 660); // 1–4 thumb
  const xs = [460, 500, 540, 575];
  for (let f = 0; f < 4; f++) {
    const x = xs[f];
    at(x, 640); // MCP
    if (fold[f]) at(x, 590), at(x, 620), at(x, 660); // PIP, DIP, tip curled back towards the palm
    else at(x, 580), at(x, 540), at(x, 500); // PIP, DIP, tip
  }
  if (pinch) {
    P[4] = { x: P[8].x - 8, y: P[8].y + 6 };
    P[3] = { x: P[8].x - 30, y: P[8].y + 40 };
  }
  if (tilt) {
    const c = Math.cos(tilt), s = Math.sin(tilt);
    return P.map((p) => ({ x: 500 + (p.x - 500) * c - (p.y - 800) * s, y: 800 + (p.x - 500) * s + (p.y - 800) * c }));
  }
  return P;
}

test("features: open hand, fist, pointing, palm and the axis from wrist to fingers", () => {
  const open = features(hand());
  assert.equal(open.open, true);
  assert.equal(open.fist, false);
  assert.equal(open.pinch, false);
  assert.equal(open.axis.uy < -0.95, true, "fingers up: the axis points up the screen");
  assert.equal(screenSlope(open.axis.ux, open.axis.uy) === Infinity || Math.abs(screenSlope(open.axis.ux, open.axis.uy)) > 10, true);
  const fist = features(hand({ fold: [true, true, true, true] }));
  assert.equal(fist.fist, true);
  assert.equal(fist.open, false);
  const point = features(hand({ fold: [false, true, true, true] }));
  assert.equal(point.pointing, true);
  near(open.tip.x, 460);
  near(open.tip.y, 500);
  // a hand turned 90° clockwise lies flat, fingers to the right: slope 0
  const flat = features(hand({ tilt: Math.PI / 2 }));
  near(flat.axis.ux, 1, 0.02);
  near(screenSlope(flat.axis.ux, flat.axis.uy), 0, 0.1);
  // turned 45° less: fingers up and to the right, slope +1 in graph terms (y up)
  const up = features(hand({ tilt: Math.PI / 4 }));
  near(screenSlope(up.axis.ux, up.axis.uy), 1, 0.15);
  assert.equal(BONES.length, 21);
});

test("features: the pinch has hysteresis", () => {
  const P = hand({ pinch: true });
  const a = features(P, false);
  assert.ok(a.pinchRatio < PINCH_ON);
  assert.equal(a.pinch, true);
  // opened a little, between the two thresholds: stays pinched only if it was pinched
  const size = a.size;
  const mid = ((PINCH_ON + PINCH_OFF) / 2) * size;
  P[4] = { x: P[8].x - mid, y: P[8].y };
  assert.equal(features(P, true).pinch, true);
  assert.equal(features(P, false).pinch, false);
  P[4] = { x: P[8].x - PINCH_OFF * size * 1.2, y: P[8].y };
  assert.equal(features(P, true).pinch, false);
});

test("axisOf: oriented from the first point to the last", () => {
  const P = [{ x: 0, y: 0 }, { x: 1, y: 1 }, { x: 2, y: 2 }];
  const a = axisOf(P, [2, 1, 0]);
  near(a.ux, -Math.SQRT1_2);
  near(a.uy, -Math.SQRT1_2);
});

// the tracker without a camera: results fed in as the worker would send them
function frame(ts, hands) {
  const pts = new Float32Array(hands.length * 42);
  hands.forEach((h, k) => h.forEach((p, j) => ((pts[k * 42 + 2 * j] = p.x), (pts[k * 42 + 2 * j + 1] = p.y))));
  return { ts, n: hands.length, pts, labels: hands.map(() => "Right") };
}
const norm = (P, dx = 0) => P.map((p) => ({ x: p.x / 1000 + dx, y: p.y / 1000 }));

test("HandTracker: equal-scale mapping, mirror, and hands keep their identity", () => {
  const tr = new HandTracker({ video: { videoWidth: 640, videoHeight: 480 }, numHands: 2 });
  tr.setTarget(800, 600);
  // the centre of the frame lands in the centre; a step in x and the same step in y (in camera pixels) are equal on screen
  near(tr.mapX(0.5), 400, 1e-9);
  const sx = tr.mapX(0.5) - tr.mapX(0.5 + 0.1), // mirrored: right in the frame is left on screen
    sy = tr.mapY(0.5 + 0.1 * (640 / 480)) - tr.mapY(0.5);
  near(sx, sy, 1e-6);
  // two hands, then the same two moved a little: each keeps its object
  tr.running; // no camera: state stays off, hands still apply
  tr._result = frame(1000, [norm(hand()), norm(hand(), -0.3)]);
  tr.state = "ready";
  let hs = tr.update(1000);
  assert.equal(hs.length, 2);
  const [a, b] = hs.map((h) => h.id);
  const ax = hs[0].pts[0].x;
  tr._result = frame(1033, [norm(hand(), -0.31), norm(hand(), 0.01)]); // order swapped
  hs = tr.update(1033);
  const ha = hs.find((h) => h.id === a), hb = hs.find((h) => h.id === b);
  assert.ok(Math.abs(ha.pts[0].x - ax) < 30, "the first hand stays the first");
  assert.ok(hb.pts[0].x < ha.pts[0].x === hs[1].pts[0].x < hs[0].pts[0].x);
  // a pinch starts and ends once
  tr._result = frame(1066, [norm(hand({ pinch: true }))]);
  hs = tr.update(1066);
  assert.equal(hs.filter((h) => h.pinchStart).length, 1);
  // the hand vanishes: kept for the grace period, then the pinch ends, then it goes
  hs = tr.update(1100);
  assert.equal(hs.filter((h) => h.source === "camera").length, 2);
  hs = tr.update(1500);
  assert.equal(hs.filter((h) => h.pinchEnd).length, 1);
  hs = tr.update(1520);
  assert.equal(hs.length, 0);
});
