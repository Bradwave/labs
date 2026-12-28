// Wheel Lab · tests/wheel.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { g, BODIES, pointVelocity, onGround, groundStep, endSpeed, onSlope, buildRun, kFrom, contact, pressure, coast } from "../js/wheel.js";
import { Car, CAR, grip } from "../js/car.js";
import STRINGS from "../js/strings.js";

const near = (a, b, tol = 1e-9, msg) => assert.ok(Math.abs(a - b) <= tol, `${msg || ""} ${a} ≈ ${b}`);

test("Italian and English strings have the same keys", () => {
  assert.deepEqual(Object.keys(STRINGS.it).sort(), Object.keys(STRINGS.en).sort());
});

test("a rolling wheel: the bottom is still, the top goes at 2v", () => {
  assert.deepEqual(pointVelocity(3, 6, 0.5, -Math.PI / 2).map((v) => Math.abs(Math.round(v * 1e9) / 1e9)), [0, 0]);
  near(pointVelocity(3, 6, 0.5, Math.PI / 2)[0], 6);
});

const run = (p, T) => {
  let q = { ...p },
    t = 0;
  while (t < T) {
    const s = groundStep(q, 1 / 2000);
    q = { ...q, v: s.v, w: s.w };
    t += 1 / 2000;
  }
  return q;
};
test("a ball thrown without spin ends at 5/7 of its speed, a disc at 2/3, whatever the friction", () => {
  for (const mu of [0.1, 0.5])
    for (const [k, part] of [[0.4, 5 / 7], [0.5, 2 / 3]]) {
      const q = run({ m: 5, R: 0.2, k, mu, v: 6, w: 0 }, 4);
      near(q.v, 6 * part, 1e-6);
      near(q.w * 0.2, q.v, 1e-9);
      near(endSpeed(6, 0, k), 6 * part);
    }
});

test("friction pushes a driven wheel forwards, a braked one backwards, a coasting one not at all", () => {
  const p = { m: 10, R: 0.3, k: 0.5, mu: 0.8, v: 3, w: 10 };
  assert.ok(onGround({ ...p, tau: 5 }).f > 0);
  assert.ok(onGround({ ...p, tau: -5 }).f < 0);
  near(onGround(p).f, 0);
  // pulled by the axle, a wheel needs a push backwards to start turning
  assert.ok(onGround({ ...p, F: 20 }).f < 0);
  const q = onGround({ ...p, tau: 200 });
  near(q.f, 0.8 * 10 * g);
  assert.equal(q.rolls, false);
});

test("on a slope only the shape counts, and energy adds up", () => {
  for (const [name, k] of Object.entries(BODIES)) {
    const r = buildRun({ h: 0.8, angle: 0.4, k, mu: 0.9, D: 0.5, H: 0.9, R: 0.05 });
    near(r.v1 ** 2, (2 * g * 0.8) / (1 + k), 1e-9, name);
    near(r.land - 0.5, 2 * Math.sqrt((0.8 * 0.9) / (1 + k)), 1e-9, name);
    near(kFrom(0.8, 0.9, r.land - 0.5), k, 1e-9);
    // no jumps from one piece to the next
    for (const t of [r.t1, r.tEdge, r.tFly, r.tLand]) {
      const a = r.at(t - 1e-7),
        b = r.at(t + 1e-7);
      near(a.a, b.a, 1e-4, `${name} angle`);
      near(a.x, b.x, 1e-4, `${name} x`);
    }
  }
  const o = Object.entries(BODIES).map(([n, k]) => [buildRun({ h: 0.8, angle: 0.4, k, mu: 0.9, D: 0.5, H: 0.9, R: 0.05 }).t1, n]).sort((a, b) => a[0] - b[0]);
  assert.deepEqual(o.map((q) => q[1]), ["block", "sphere", "disc", "hollow", "hoop"]);
});

test("a steep slope with little friction makes it slip", () => {
  assert.ok(onSlope(0.4, 0.4, 0.3).rolls);
  assert.ok(!onSlope(1, 1, 0.3).rolls);
  near(onSlope(Math.atan(1.05), 0.4, 0.3).needs, 0.3, 1e-9);
  const r = buildRun({ h: 0.8, angle: 1, k: 1, mu: 0.2, D: 3, H: 0.9, R: 0.05 });
  near(r.wEdge * 0.05, r.vEdge, 1e-9);
  near(r.vEdge, endSpeed(r.v1, r.w1 * 0.05, 1), 1e-9);
});

test("a slow ball tips over the edge: it leaves with more than it came with, energy kept", () => {
  const R = 0.1,
    k = 0.4,
    r = buildRun({ h: 0.01, angle: 0.3, k, mu: 0.9, D: 0.3, H: 0.9, R }),
    v = Math.hypot(r.leave.vx, r.leave.vy);
  assert.ok(r.tips);
  near(0.5 * (1 + k) * v * v, 0.5 * (1 + k) * r.vEdge ** 2 + g * R * (1 - (r.leave.y - 0.9) / R), 2e-3);
  assert.ok(!buildRun({ h: 0.5, angle: 0.3, k, mu: 0.9, D: 0.3, H: 0.9, R }).tips);
});

test("the real wheel: no loss, no resistance; the numbers of trains, bicycles and cars", () => {
  assert.equal(contact({ R: 0.3, dent: 0.05, loss: 0 }).crr, 0);
  const crr = (dent, loss) => contact({ R: 0.3, dent, loss }).crr;
  assert.ok(crr(1e-4, 0.3) > 5e-4 && crr(1e-4, 0.3) < 2e-3);
  assert.ok(crr(0.005, 0.2) > 3e-3 && crr(0.005, 0.2) < 6e-3);
  assert.ok(crr(0.06, 0.15) > 8e-3 && crr(0.06, 0.15) < 0.02);
  assert.ok(crr(0.1, 0.95) > 0.08);
  // the pressure is even without loss, and leans forwards with it
  let m = 0,
    n = 0;
  for (let s = -0.9995; s < 1; s += 0.001) (n += pressure(s, 0.6)), (m += s * pressure(s, 0.6));
  assert.ok(m / n > 0);
  near(pressure(0.4, 0), pressure(-0.4, 0));
  // forces and torques of a coasting wheel agree with rolling
  const q = coast({ m: 8, R: 0.3, k: 0.5, crr: 0.02, v: 4 });
  near((q.up - q.down) / (0.5 * 8 * 0.09), q.a / 0.3, 1e-9);
  near(q.far, -(16 / (2 * q.a)), 1e-9);
});

const drive = (o, gas, brake, T, until) => {
  const c = new Car(o);
  while (c.time < T && !(until && until(c))) c.step(1 / 4000, gas, brake);
  return c;
};
test("the car: friction points forwards when it speeds up, backwards when it brakes; energy adds up", () => {
  const a = drive({ drive: "front" }, 0.7, 0, 3);
  assert.ok(a.f[0] > 0 && a.f[1] < 0, "driven forwards, the free axle a little backwards");
  near(a.engine, a.K - a.K0 + a.air + a.tyres + a.brakes + a.slipHeat, 0.01 * a.engine);
  const b = drive({ v: 20 }, 0, 0.6, 1);
  assert.ok(b.f[0] < 0 && b.f[1] < 0);
  near(b.K0 - b.K, b.air + b.tyres + b.brakes + b.slipHeat, 0.01 * b.K0);
  assert.ok(b.N[0] > a.N[0]);
});
test("steady speed: the friction of the road balances air and rolling", () => {
  const c = drive({ v: 25, cruise: true }, 0, 0, 12);
  near(c.v, 25, 0.3);
  near(c.f[0] + c.f[1], c.D, 6);
  assert.ok(c.f[0] > 0);
});
test("ABS stops the car in less road, and on ice it takes far more", () => {
  const stop = (o) => drive({ v: 20, ...o }, 0, 1, 60, (c) => c.v === 0).x,
    on = stop({ abs: true }),
    off = stop({ abs: false });
  near(grip(0.12), 1);
  near(off, 400 / (2 * 0.9 * 0.75 * g), 4);
  assert.ok(on < 0.9 * off, `${on} ${off}`);
  assert.ok(stop({ mu: 0.1 }) > 5 * on);
});
test("a loose plank under the driven wheels flies backwards, and the car starts less", () => {
  const c = drive({ drive: "front", plank: true }, 0.6, 0, 0.3),
    d = drive({ drive: "front" }, 0.6, 0, 0.3);
  assert.ok(c.plank.v < -1, `${c.plank.v}`);
  assert.ok(c.v < d.v);
});

test("strings shown as plain text hold no formula commands", () => {
  for (const S of Object.values(STRINGS)) for (const [k, v] of Object.entries(S)) if (/^(n|p|lg|how|h|idea|info|tb|stage)(\.|$)/.test(k)) assert.ok(!v.includes("\\"), k);
});
