// Julia Lab · tests/model.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import STRINGS from "../js/strings.js";
import { next, orbit, escape, period, cardioid } from "../js/model.js";

test("Italian and English strings have the same keys", () => {
  assert.deepEqual(Object.keys(STRINGS.it).sort(), Object.keys(STRINGS.en).sort());
});
test("powers of complex numbers", () => {
  assert.deepEqual(next([1, 1], [0, 0], 2), [0, 2]);
  assert.deepEqual(next([1, 1], [1, -1], 3), [-1, 1]);
  assert.deepEqual(next([0, 1], [0, 0], 4), [1, 0]);
});
test("orbits: the critical point of c = −1 swings between 0 and −1; of c = 1 it escapes", () => {
  assert.deepEqual(orbit([0, 0], [-1, 0], 2, 4).map((p) => p[0]), [0, -1, 0, -1, 0]);
  assert.equal(escape([0, 0], [1, 0]), 3); // 0, 1, 2, 5
  assert.equal(escape([0, 0], [-2, 0]), -1);
});
test("cycles in the bulbs of the Mandelbrot set", () => {
  assert.equal(period([0, 0]), 1);
  assert.equal(period([-1, 0]), 2);
  assert.equal(period([-0.1226, 0.7449]), 3);
  assert.equal(period([0.5, 0.5]), 0);
});
test("the walk stays just outside the cardioid", () => {
  for (let t = 0.3; t < 6; t += 0.37) {
    assert.equal(period(cardioid(t, 0.9)), 1);
    const [x, y] = cardioid(t, 1); // on the edge the fixed point has |2z| = 1
    const z = [Math.cos(t) / 2, Math.sin(t) / 2];
    const w = next(z, [x, y]);
    assert.ok(Math.hypot(w[0] - z[0], w[1] - z[1]) < 1e-12);
  }
});
