// Euler Lab · tests/model.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import STRINGS from "../js/strings.js";
import { exp, series, limit, gap } from "../js/model.js";

test("Italian and English strings have the same keys", () => {
  assert.deepEqual(Object.keys(STRINGS.it).sort(), Object.keys(STRINGS.en).sort());
});
test("e^{iπ} = −1", () => assert.ok(gap(exp([0, Math.PI]), [-1, 0]) < 1e-12));
test("the series converges to e^z, and starts 0, 1, 1 + z", () => {
  const z = [0.5, 3];
  const p = series(z, 40);
  assert.deepEqual(p.slice(0, 3), [[0, 0], [1, 0], [1.5, 3]]);
  assert.ok(gap(p.at(-1), exp(z)) < 1e-12);
});
test("the product converges too, much more slowly: the error halves when n doubles", () => {
  const z = [0, 1],
    e = (n) => gap(limit(z, n).at(-1), exp(z));
  assert.equal(limit(z, 7).length, 8);
  assert.ok(Math.abs(e(2000) / e(4000) - 2) < 0.01);
});
test("each step of the product is at a right angle to the radius when z = iy", () => {
  const p = limit([0, 2], 9);
  for (let k = 0; k < 9; k++) assert.ok(Math.abs(p[k][0] * (p[k + 1][0] - p[k][0]) + p[k][1] * (p[k + 1][1] - p[k][1])) < 1e-12);
});
