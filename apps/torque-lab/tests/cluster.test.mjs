// Torque Lab · tests/cluster.test.mjs
// The laws of rotation come out of F = ma on particles.
import { test } from "node:test";
import assert from "node:assert/strict";
import { Cluster, STEP, M, R, L, fullInertia, pinOf } from "../js/cluster.js";
import { discOf, rodOf, chainOf, triangleOf, inertiaOf } from "../../../kit/particles.js";

const near = (a, b, tol, msg) => assert.ok(Math.abs(a - b) <= tol, `${msg || ""} ${a} ≈ ${b}`);
const pair = (m2 = 1, len = 1) => new Cluster({ pts: [[-len / 2, 0], [len / 2, 0]], links: [[0, 1, "side"]] }, [1, m2]);
const body = (s, pin) => {
  const c = new Cluster(s, Array(s.pts.length).fill(M / s.pts.length));
  const p = pinOf("", pin);
  if (p) c.setPin(...p);
  return c;
};

test("a sideways push on one of two particles at rest: the other does not accelerate at first", () => {
  const c = pair();
  c.forces([{ i: 0, fx: 0, fy: 3 }]);
  near(Math.hypot(c.ax[0], c.ay[0]), 3, 1e-9);
  near(Math.hypot(c.ax[1], c.ay[1]), 0, 1e-9);
});

test("two particles spin freely: the link pulls mω²r, momentum and L stay", () => {
  const c = pair(2);
  c.spin(3);
  const { L: L0 } = c.sums();
  let mean = 0,
    n = 0;
  for (let i = 0; i < 2 / STEP; i++) {
    c.step(STEP);
    if (i > 1 / STEP) (mean += c.links[0].pull), n++;
  }
  // r1 = 2/3 of the length for the lighter one
  near(mean / n, 1 * 9 * (2 / 3), 0.05, "pull");
  near(c.sums().L, L0, 1e-9, "L");
});

test("a shorter link: ω grows as 1/ℓ², from forces alone", () => {
  const c = pair();
  c.spin(2);
  const q = c.links[0];
  while (q.l > 0.5) {
    q.l -= 0.5 * STEP;
    c.step(STEP);
  }
  for (let i = 0; i < 1000; i++) c.step(STEP);
  near(c.sums().w, 8, 0.05);
});

for (const [name, s] of [["disc", discOf(4, R)], ["rod", rodOf(8, L)], ["triangle", triangleOf(R)]])
  for (const pin of ["free", "mid", "end"]) {
    if (name === "triangle" && pin !== "free") continue;
    test(`${name}, ${pin}: the particles add up to τ = Iα`, () => {
      const c = body(s, pin),
        i = s.pts.reduce((b, p, j) => (p[0] > s.pts[b][0] ? j : b), 0),
        { I } = c.sums(),
        push = () => {
          const a = c.angle();
          return [{ i, fx: -2 * Math.sin(a), fy: 2 * Math.cos(a) }];
        },
        { out } = c.torques(push());
      for (let k = 0; k < 0.8 / STEP; k++) c.step(STEP, push);
      near(c.sums().w, (out / I) * 0.8, 0.03 * (out / I), "ω");
      const q = c.torques(push());
      assert.ok(q.size > 1, "the inner forces are there");
      assert.ok(Math.abs(q.inner) < 1e-9 * q.size, "and their torques cancel");
    });
  }

test("a chain folds, a rod does not", () => {
  const bend = (s) => {
    const c = body(s, "free"),
      last = s.pts.length - 1;
    for (let k = 0; k < 1.6 / STEP; k++) c.step(STEP, [{ i: last, fx: 0, fy: 4 }]);
    return Math.hypot(c.x[0] - c.x[last], c.y[0] - c.y[last]) / Math.hypot(c.x0[0] - c.x0[last], c.y0[0] - c.y0[last]);
  };
  near(bend(rodOf(6, L)), 1, 0.01);
  assert.ok(bend(chainOf(6, L)) < 0.9);
});

test("Σmr² goes to the value of the full body as the particles become many", () => {
  let was = 1;
  for (const k of [1, 2, 4, 8]) {
    const e = Math.abs(inertiaOf(discOf(k, R).pts, M) / fullInertia("disc", "free") - 1);
    assert.ok(e < was);
    was = e;
  }
  assert.ok(was < 0.01);
  near(inertiaOf(rodOf(16, L).pts, M) / fullInertia("rod", "free"), 1, 0.02);
  near(inertiaOf(discOf(8, R).pts, M, -R, 0) / fullInertia("disc", "end"), 1, 0.01);
});
