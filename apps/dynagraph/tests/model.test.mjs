// Dynagraph · tests/model.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import STRINGS from "../js/strings.js";
import { stretch, linear, focus, fixedPoints, mystery, differ, repeat } from "../js/model.js";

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
test("the hidden functions can be read and are told apart by a number", async () => {
  const { compile } = await import("../../../kit/expr.js").catch(() => import("../../kit/expr.js"));
  const f = (s) => ((e) => (x) => e.f({ x }))(compile(s, ["x"]));
  let s = 5;
  const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
  for (const level of [0, 1, 2])
    for (let i = 0; i < 60; i++) {
      const src = mystery(level, rnd),
        q = f(src);
      assert.ok([1, 2, 3, -2].every((x) => Number.isFinite(q(x))), src);
      assert.equal(differ(q, f(src)), null);
      assert.notEqual(differ(q, (x) => q(x) + 0.5), null);
    }
  assert.equal(differ(f("2x"), f("x + x")), null);
  assert.equal(differ(f("|x|"), f("x")), -1);
  assert.equal(differ(f("1/x"), (x) => 1 / x), null);
});
test("repeating f: x/2 + 1 goes to 2, 2x runs away, 1/x − 1 from 1 stops at 0", () => {
  assert.ok(Math.abs(repeat((x) => x / 2 + 1, 7, 60).at(-1) - 2) < 1e-9);
  assert.ok(repeat((x) => 2 * x, 1, 100).length < 40);
  assert.deepEqual(repeat((x) => 1 / x - 1, 1), [1, 0]);
});
