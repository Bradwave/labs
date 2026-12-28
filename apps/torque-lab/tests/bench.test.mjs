// Torque Lab · tests/bench.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { g, torqueOf, plateInertia, beamTorques, batPieces, bodyInertia, fall, inertiaFrom, lineFit } from "../js/bench.js";
import STRINGS from "../js/strings.js";

const near = (a, b, tol = 1e-9, msg) => assert.ok(Math.abs(a - b) <= tol, `${msg || ""} ${a} ≈ ${b}`);

test("Italian and English strings have the same keys", () => {
  assert.deepEqual(Object.keys(STRINGS.it).sort(), Object.keys(STRINGS.en).sort());
});

test("a force slides along its line without changing its torque", () => {
  const f = [1.2, -2.3],
    h = [0.1, 0.2],
    a = torqueOf([0.5, 0.4], f, h);
  for (const s of [-1, 0.3, 2]) {
    const b = torqueOf([0.5 + s * f[0], 0.4 + s * f[1]], f, h);
    near(b.tau, a.tau);
    near(b.arm, a.arm);
    near(b.foot[0], a.foot[0]);
    near(b.foot[1], a.foot[1]);
  }
  near(a.tau, a.r * Math.hypot(...f) * Math.sin(a.phi));
  near(torqueOf([1, 0], [-3, 0]).tau, 0);
});

test("a plate about its corner: M(a² + b²)/3", () => near(plateInertia(3, 1.2, 0.7, [0.6, 0.35]), (3 * (1.44 + 0.49)) / 3));

test("a beam: 2 kg at 0.6 m balance 3 kg at 0.4 m", () => near(beamTorques([[-0.6, 2], [0.4, 3]], 0).net, 0, 1e-9));

test("a bat cut at its balance point: equal torques, unequal pieces", () => {
  const { centre } = batPieces(0),
    { left, right, mass } = batPieces(centre);
  near(left.m + right.m, mass, 1e-9);
  near(left.m * (centre - left.x), right.m * (right.x - centre), 2e-3);
  assert.ok(right.m > 1.25 * left.m, `${left.m} ${right.m}`);
});

test("the falling weight: energy adds up, the string pulls less than the weight", () => {
  const m = 1,
    r = 0.12,
    I = bodyInertia("masses", 0.8),
    { a, T } = fall(m, r, I),
    h = 1,
    v2 = 2 * a * h;
  near(m * g * h, 0.5 * m * v2 + (0.5 * I * v2) / (r * r), 1e-9);
  assert.ok(T < m * g && T > 0);
  near(inertiaFrom(m, r, h, Math.sqrt((2 * h) / a)), I, 1e-9);
});

test("the line I = I₀ + M d² comes out of the runs", () => {
  const f = lineFit([0.2, 0.5, 0.9].map((d) => [d * d, bodyInertia("masses", d)]));
  near(f.a, 1, 1e-9);
  near(f.b, 0.05, 1e-9);
});

test("strings shown as plain text hold no formula commands", () => {
  for (const S of Object.values(STRINGS)) for (const [k, v] of Object.entries(S)) if (/^(n|p|lg|how|h|idea|info|tb|stage)(\.|$)/.test(k)) assert.ok(!v.includes("\\"), k);
});
