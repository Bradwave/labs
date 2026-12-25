// Wave Lab · tests/model.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import STRINGS from "../js/strings.js";
import { motionAt, Charge, Ripples, follow, phi, wave, polarise, passed, ellipse, project, polarise2, passed2 } from "../js/model.js";
const near = (a, b, e = 1e-3) => assert.ok(Math.abs(a - b) <= e * (1 + Math.abs(b)), `${a} ≠ ${b}`);
const run = (kind, T, beta = 0.6, A = 0.4, dt = 1 / 400) => {
  const q = new Charge(16, 12);
  q.start(...motionAt(kind, 0, beta, A));
  for (let i = 1; i * dt <= T; i++) q.push(i * dt, ...motionAt(kind, i * dt, beta, A));
  return q;
};

test("Italian and English strings have the same keys", () => assert.deepEqual(Object.keys(STRINGS.it).sort(), Object.keys(STRINGS.en).sort()));
test("the ready-made motions reach the speed asked and no more", () => {
  for (const kind of ["osc", "circ", "kick"]) {
    let top = 0;
    for (let t = 0; t < 12; t += 1e-3) {
      const [a, b] = motionAt(kind, t, 0.6, 0.4),
        [c, d] = motionAt(kind, t + 1e-3, 0.6, 0.4);
      top = Math.max(top, Math.hypot(c - a, d - b) / 1e-3);
    }
    near(top, 0.6, 2e-3);
  }
});
test("the probes feel what the exact field says, for a slow charge", () => {
  const q = new Charge(0, 12),
    w = new Ripples(1 / 200, 12),
    T = 14,
    [beta, A] = [0.03, 0.02];
  q.start(...motionAt("osc", 0, beta, A));
  for (let i = 1; i <= T * 200; i++) {
    q.push(i / 200, ...motionAt("osc", i / 200, beta, A));
    w.push(q.now.x, q.now.y, q.now.ax, q.now.ay);
  }
  for (const [x, y] of [[2, 0.5], [-3, 1], [1, -4], [-0.8, -0.9]]) {
    const [ex, ey] = q.field(x, y).far,
      R = Math.hypot(x, y);
    near(w.at(x, y), (ey * x - ex * y) / R, 2e-3);
  }
  assert.equal(new Ripples().at(3, 1), 0);
});
test("the probes hear a charge that outruns its own light, and one that stops goes silent", () => {
  const w = new Ripples(),
    p = { x: 0, y: 0, vx: 0, vy: 0 };
  let top = 0;
  for (let i = 0; i < 400; i++) {
    const a = follow(p, 3, 0, w.dt);
    top = Math.max(top, Math.hypot(p.vx, p.vy));
    w.push(p.x, p.y, ...a);
    if (i === 60) assert.ok(Math.abs(w.at(1, 1.2)) + Math.abs(w.at(3, 1)) > 0);
  }
  assert.ok(top > 1 && top <= Ripples.TOP + 1e-9, `${top}`);
  near(p.x, 3, 1e-3);
  assert.ok(Math.abs(w.at(1, 1)) < 1e-3);
});
test("a still charge: straight lines and 1/r²", () => {
  const q = new Charge(8);
  q.start(0, 0);
  const { near: n, far } = q.field(3, 4);
  near(Math.hypot(...n), 1 / 25);
  near(Math.hypot(...far), 0);
  for (const [x, y] of q.line(0)) near(Math.atan2(y, x) || 0, Math.PI / 8, x ? 1e-9 : 9);
});
test("at constant velocity the field points at the present position, squeezed sideways by γ", () => {
  const q = new Charge(8, 30);
  q.past = [];
  for (let i = 0; i <= 3000; i++) q.past.push({ t: i / 100, x: 0.6 * (i / 100 - 30), y: 0, bx: 0.6, by: 0, ax: 0, ay: 0, n: new Float64Array(8) });
  const { near: e } = q.field(2, 1.5);
  near(e[1] / e[0], 1.5 / 2, 1e-2);
  const along = Math.hypot(...q.field(2, 0).near),
    side = Math.hypot(...q.field(0, 2).near);
  near(side / along, 1.25 ** 3, 2e-2); // E⊥/E∥ = γ³
});
test("the lines are lines of the field: their direction is the direction of E", () => {
  for (const kind of ["osc", "circ"]) {
    const q = run(kind, 5);
    let seen = 0;
    for (let i = 0; i < 16; i += 3) {
      const l = q.line(i);
      for (let k = 150; k < l.length - 1; k += 170) {
        const [x, y] = l[k],
          [u, v] = [l[k + 2][0] - l[k - 2][0], l[k + 2][1] - l[k - 2][1]];
        if (Math.hypot(x, y) < 0.7 || Math.hypot(x, y) > 4) continue;
        const f = q.field(x, y),
          e = [f.near[0] + f.far[0], f.near[1] + f.far[1]];
        const sin = Math.abs(u * e[1] - v * e[0]) / Math.hypot(u, v) / Math.hypot(...e);
        assert.ok(sin < 0.06, `${kind} line ${i} at ${x.toFixed(2)}, ${y.toFixed(2)}: ${sin}`);
        seen++;
      }
    }
    assert.ok(seen > 10);
  }
});
test("the news travels at c: beyond t nothing has changed", () => {
  const q = run("osc", 2);
  assert.equal(q.retarded(2.1, 0).t < 0.001, true);
  assert.ok(q.retarded(1.5, 0).t > 0.4);
});
test("plane wave: E ⟂ B, same size, Malus' law", () => {
  const w = wave({ ax: 1, ay: 0.5, delta: 40 }, 0.7);
  near(w.ex * w.bx + w.ey * w.by, 0);
  near(Math.hypot(w.ex, w.ey), Math.hypot(w.bx, w.by));
  near(passed({ ax: 1, ay: 0, delta: 0 }, 60), 0.25);
  near(passed({ ax: 1, ay: 1, delta: 90 }, 17), 0.5);
  near(phi(3, 1, 3), 0);
  const p = polarise({ ax: 1, ay: 0, delta: 0 }, 0, 45);
  near(p.ex, 0.5);
  near(p.ey, 0.5);
});
test("names of the polarisation, and half axes", () => {
  assert.equal(ellipse({ ax: 1, ay: 1, delta: 0 }).kind, "linear");
  near(ellipse({ ax: 1, ay: 1, delta: 0 }).angle, 45);
  assert.equal(ellipse({ ax: 1, ay: 1, delta: 90 }).kind, "circular");
  const e = ellipse({ ax: 1, ay: 0.5, delta: 90 });
  assert.equal(e.kind, "elliptic");
  near(e.b, 0.5);
});
test("the projection keeps lengths", () => near(Math.hypot(...project([1, 2, 3], 0.7, 0.4)), Math.sqrt(14)));
test("two polarisers: 45° and then 90° let a quarter through, 90° alone nothing", () => {
  const w = { ax: 1, ay: 0, delta: 0 };
  assert.ok(Math.abs(passed2(w, 45, 90) - 0.25) < 1e-12);
  assert.ok(passed(w, 90) < 1e-12);
  // the intensity is the mean square of the field
  let s = 0;
  for (let i = 0; i < 360; i++) s += (({ ex, ey }) => ex * ex + ey * ey)(polarise2(w, (i * Math.PI) / 180, 30, 75));
  assert.ok(Math.abs(s / 180 - passed2(w, 30, 75)) < 1e-9);
});
