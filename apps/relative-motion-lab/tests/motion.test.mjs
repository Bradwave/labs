// Relative Motion Lab · tests/motion.test.mjs
// Unit tests for 2D vector helpers, motion models, Galilean & rotating frame transforms, and presets.
import test from "node:test";
import assert from "node:assert/strict";
import { D2R, add, sub, neg, len, scl, rot, cr } from "../js/vec.js";
import { TYPES, ev, toP, fromP, frameState, kinematics, isRotating, isFrameInertial } from "../js/motion.js";
import { PRESETS } from "../js/presets.js";

function assertClose(actual, expected, tol = 1e-9, msg = "") {
  assert.ok(
    Math.abs(actual - expected) <= tol,
    `${msg ? msg + ": " : ""}expected ${expected}, got ${actual} (diff ${Math.abs(actual - expected)})`,
  );
}

function assertVecClose(actual, expected, tol = 1e-9, msg = "") {
  assertClose(actual[0], expected[0], tol, `${msg}[0]`);
  assertClose(actual[1], expected[1], tol, `${msg}[1]`);
}

test("vec helpers perform exact 2D vector operations and rotations", () => {
  assertVecClose(add([1, -2], [3, 5]), [4, 3]);
  assertVecClose(sub([4, 3], [1, -2]), [3, 5]);
  assertVecClose(neg([2, -7]), [-2, 7]);
  assertClose(len([3, 4]), 5);
  assertVecClose(scl([2, -3], -2.5), [-5, 7.5]);
  assertVecClose(rot([1, 0], Math.PI / 2), [0, 1], 1e-12);
  assertVecClose(rot([1, 0], -Math.PI / 2), [0, -1], 1e-12);
  assertVecClose(rot([3, 4], 90 * D2R), [-4, 3], 1e-12);
  assertVecClose(cr(2, [3, 5]), [-10, 6]);
  // rotation preserves vector length
  const v = [2.7, -4.1];
  assertClose(len(rot(v, 1.234)), len(v), 1e-12);
});

test("ev() evaluates all motion models consistently with numerical derivatives", () => {
  const models = [
    { type: "rest", p: { x0: 2, y0: -3 } },
    { type: "uniform", p: { x0: 1, y0: -2, vx: 3.5, vy: -1.5 } },
    { type: "accel", p: { x0: 0.5, y0: 2, vx: -1, vy: 4, ax: 2.2, ay: -9.8 } },
    { type: "circular", p: { cx: 1, cy: -2, R: 3, w: 1.7, phi: 35 } },
    { type: "harmonic", p: { cx: -1, cy: 0.5, Ax: 2.5, Ay: -1.2, w: 2.3, phi: 20 } },
  ];
  const t = 1.35;
  const h = 1e-5;
  for (const m of models) {
    assert.ok(TYPES[m.type], `unknown type ${m.type}`);
    const q = ev(m, t);
    const qPlus = ev(m, t + h);
    const qMinus = ev(m, t - h);
    const numV = [(qPlus.r[0] - qMinus.r[0]) / (2 * h), (qPlus.r[1] - qMinus.r[1]) / (2 * h)];
    const numA = [(qPlus.v[0] - qMinus.v[0]) / (2 * h), (qPlus.v[1] - qMinus.v[1]) / (2 * h)];
    assertVecClose(q.v, numV, 1e-6, `${m.type} v`);
    assertVecClose(q.a, numA, 1e-5, `${m.type} a`);
  }
});

test("Galilean frame transforms satisfy r = R + r', v = V + v', a = A + a'", () => {
  const F = { r: [10, -4], v: [6, 2], a: [0, 0], Om: 0, th: 0 };
  const P = { r: [-3, 5], v: [1.5, -2.5], a: [0, -9.8] };
  const S = fromP(P, F);
  assertVecClose(S.r, [7, 1], 1e-12, "r");
  assertVecClose(S.v, [7.5, -0.5], 1e-12, "v");
  assertVecClose(S.a, [0, -9.8], 1e-12, "a (inertial invariance)");

  const backP = toP(S, F);
  assertVecClose(backP.r, P.r, 1e-12, "round-trip r'");
  assertVecClose(backP.v, P.v, 1e-12, "round-trip v'");
  assertVecClose(backP.a, P.a, 1e-12, "round-trip a'");
});

test("Accelerating translating frame shifts acceleration by -A", () => {
  const F = { r: [4, 0], v: [4, 0], a: [2, -1], Om: 0, th: 0 };
  const S = { r: [4, 1], v: [0, 0], a: [0, 0] };
  const P = toP(S, F);
  assertVecClose(P.r, [0, 1], 1e-12);
  assertVecClose(P.v, [-4, 0], 1e-12);
  assertVecClose(P.a, [-2, 1], 1e-12);
  const backS = fromP(P, F);
  assertVecClose(backS.r, S.r, 1e-12);
  assertVecClose(backS.v, S.v, 1e-12);
  assertVecClose(backS.a, S.a, 1e-12);
});

test("Rotating frame transforms include Coriolis and centripetal terms and invert exactly", () => {
  const Om = 1.4;
  const F = frameState(
    { type: "accel", p: { x0: 1, y0: -2, vx: 3, vy: -1, ax: 0.5, ay: -0.7 } },
    { Om, th0: 25 },
    1.2,
  );
  const P = { r: [2.1, -1.3], v: [-0.8, 1.9], a: [0.4, -2.2] };
  const S = fromP(P, F);
  const backP = toP(S, F);
  assertVecClose(backP.r, P.r, 1e-11, "rot round-trip r'");
  assertVecClose(backP.v, P.v, 1e-11, "rot round-trip v'");
  assertVecClose(backP.a, P.a, 1e-11, "rot round-trip a'");

  // Stationary object in S seen from purely rotating S' traces a circle of radius r0 with a' = -Omega^2 r'
  const cfg = {
    frame: { type: "rest", p: { x0: 0, y0: 0 } },
    rot: { Om: 2, th0: 0 },
    obj: { in: "S", type: "rest", p: { x0: 3, y0: 0 } },
  };
  const k = kinematics(cfg, 0.5);
  assertClose(len(k.P.r), 3, 1e-12, "radius in S'");
  assertClose(len(k.P.v), 2 * 3, 1e-12, "speed in S'");
  assertClose(len(k.P.a), 4 * 3, 1e-12, "centripetal |a'| in S'");
  // Sum of velocity and acceleration terms in S axes must reproduce S exactly
  assertVecClose(add(add(k.F.v, k.T.vP), k.T.tr), k.S.v, 1e-11, "v decomposition");
  assertVecClose(add(add(add(k.F.a, k.T.aP), k.T.cor), k.T.cen), k.S.a, 1e-11, "a decomposition");
});

test("isRotating and isFrameInertial classify frames accurately", () => {
  assert.equal(isRotating({ Om: 0, th0: 0 }), false);
  assert.equal(isRotating({ Om: 0.5, th0: 0 }), true);

  assert.equal(isFrameInertial({ type: "rest", p: { x0: 0, y0: 0 } }, { Om: 0, th0: 0 }), true);
  assert.equal(isFrameInertial({ type: "uniform", p: { x0: 0, y0: 0, vx: 5, vy: -2 } }, { Om: 0, th0: 0 }), true);
  assert.equal(isFrameInertial({ type: "uniform", p: { x0: 0, y0: 0, vx: 5, vy: 0 } }, { Om: 1, th0: 0 }), false);
  assert.equal(isFrameInertial({ type: "accel", p: { ax: 0, ay: 0 } }, { Om: 0, th0: 0 }), true);
  assert.equal(isFrameInertial({ type: "accel", p: { ax: 2, ay: 0 } }, { Om: 0, th0: 0 }), false);
  assert.equal(isFrameInertial({ type: "circular", p: { R: 0, w: 2 } }, { Om: 0, th0: 0 }), true);
  assert.equal(isFrameInertial({ type: "circular", p: { R: 2, w: 1 } }, { Om: 0, th0: 0 }), false);
  assert.equal(isFrameInertial({ type: "harmonic", p: { Ax: 0, Ay: 0, w: 2 } }, { Om: 0, th0: 0 }), true);
  assert.equal(isFrameInertial({ type: "harmonic", p: { Ax: 1, Ay: 0, w: 2 } }, { Om: 0, th0: 0 }), false);
});

test("all built-in presets produce finite consistent kinematics and match physical expectations", () => {
  for (const [id, p] of Object.entries(PRESETS)) {
    const cfg = { frame: p.frame, obj: p.obj, rot: p.rot || { Om: 0, th0: 0 } };
    for (const frac of [0, 0.5, 1]) {
      const k = kinematics(cfg, p.T * frac);
      for (const vec of [k.S.r, k.S.v, k.S.a, k.P.r, k.P.v, k.P.a, k.F.r, k.F.v, k.F.a]) {
        assert.ok(Number.isFinite(vec[0]) && Number.isFinite(vec[1]), `${id} non-finite at frac=${frac}`);
      }
      const reconstructedS = fromP(k.P, k.F);
      assertVecClose(reconstructedS.r, k.S.r, 1e-10, `${id} r consistency`);
      assertVecClose(reconstructedS.v, k.S.v, 1e-10, `${id} v consistency`);
      assertVecClose(reconstructedS.a, k.S.a, 1e-10, `${id} a consistency`);
    }
  }

  // Walking on a train: v_S = (8 + 1.5, 0) = (9.5, 0)
  const walkK = kinematics({ ...PRESETS.walk, rot: { Om: 0, th0: 0 } }, 2);
  assertVecClose(walkK.S.v, [9.5, 0], 1e-12, "walk v_S");
  assert.equal(isFrameInertial(PRESETS.walk.frame, { Om: 0, th0: 0 }), true);

  // Crossing a river: v_S = (1.5, 2), speed = 2.5, lands at (15, 20) at t = 10
  const riverEnd = kinematics({ ...PRESETS.river, rot: { Om: 0, th0: 0 } }, PRESETS.river.T);
  assertVecClose(riverEnd.S.v, [1.5, 2], 1e-12, "river v_S");
  assertClose(len(riverEnd.S.v), 2.5, 1e-12, "river speed");
  assertVecClose(riverEnd.S.r, [15, 20], 1e-12, "river landing");

  // Rain on a car window: v_P = (-10, -6)
  const rainK = kinematics({ ...PRESETS.rain, rot: { Om: 0, th0: 0 } }, 0.5);
  assertVecClose(rainK.P.v, [-10, -6], 1e-12, "rain v_P");

  // Ball tossed up on a train: identical gravity acceleration in S and S'
  const tossK = kinematics({ ...PRESETS.toss, rot: { Om: 0, th0: 0 } }, 0.6);
  assertVecClose(tossK.S.a, [0, -9.8], 1e-12, "toss a_S");
  assertVecClose(tossK.P.a, [0, -9.8], 1e-12, "toss a_P");

  // Ball on an accelerating train: a_S = 0, a_P = (-2, 0)
  const accK = kinematics({ ...PRESETS.accel, rot: { Om: 0, th0: 0 } }, 1.5);
  assertVecClose(accK.S.a, [0, 0], 1e-12, "accel a_S");
  assertVecClose(accK.P.a, [-2, 0], 1e-12, "accel a_P");

  // Rolling wheel without slipping: bottom contact point has v_S = (0, 0), top has v_S = (4, 0)
  const wheelBot = kinematics({ ...PRESETS.wheel, rot: { Om: 0, th0: 0 } }, 0);
  assertVecClose(wheelBot.S.v, [0, 0], 1e-12, "wheel contact point v_S");
  const wheelTop = kinematics({ ...PRESETS.wheel, rot: { Om: 0, th0: 0 } }, Math.PI / 2);
  assertVecClose(wheelTop.S.v, [4, 0], 1e-12, "wheel top point v_S");

  // Rotating scenarios
  assert.equal(isRotating(PRESETS.merry.rot), true);
  assert.equal(isRotating(PRESETS.turntable.rot), true);
  assert.equal(isFrameInertial(PRESETS.mars.frame, { Om: 0, th0: 0 }), false);
});
