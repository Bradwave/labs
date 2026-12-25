// Dynagraph · tests/model.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import STRINGS from "../js/strings.js";
import { stretch, linear, focus, fixedPoints } from "../js/model.js";

test("Italian and English strings have the same keys", () => {
  assert.deepEqual(Object.keys(STRINGS.it).sort(), Object.keys(STRINGS.en).sort());
});
test("stretch is the derivative", () => {
  assert.ok(Math.abs(stretch((x) => x * x, 3) - 6) < 1e-6);
  assert.ok(Number.isNaN(stretch((x) => Math.sqrt(x), -1)));
});
test("lines are recognised, and their segments meet in the focus", () => {
  assert.deepEqual(linear((x) => 2 * x - 1), { a: 2, b: -1 });
  assert.equal(linear((x) => x * x), null);
  assert.equal(linear((x) => 1 / x), null);
  for (const l of [{ a: 2, b: 0 }, { a: -1, b: 3 }, { a: 0.5, b: 1 }]) {
    const p = focus(l);
    for (const x of [-3, 0, 5]) {
      const y = l.a * x + l.b; // the segment from (x, 1) to (y, 0) at height p.y
      assert.ok(Math.abs(y + (x - y) * p.y - p.x) < 1e-9);
    }
  }
  assert.equal(focus({ a: 1, b: 4 }), null);
});
test("fixed points", () => {
  assert.deepEqual(fixedPoints((x) => x * x), [0, 1]);
  assert.deepEqual(fixedPoints((x) => x + 1), []);
  assert.deepEqual(fixedPoints((x) => 1 / x).map((v) => Math.round(v * 1e4) / 1e4), [-1, 1]);
});
