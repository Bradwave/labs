// Parabola Lab · tests/model.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import STRINGS from "../js/strings.js";
import { facts, fromVertex, fromRoots, value, standard, vertexForm, factored, target, same, against, where, writeWhere } from "../js/model.js";

test("Italian and English strings have the same keys", () => {
  assert.deepEqual(Object.keys(STRINGS.it).sort(), Object.keys(STRINGS.en).sort());
});
test("vertex, roots and discriminant of x² − 2x − 3", () => {
  const f = facts({ a: 1, b: -2, c: -3 });
  assert.deepEqual([f.h, f.k, f.delta, f.roots], [1, -4, 16, [-1, 3]]);
  assert.deepEqual(facts({ a: 1, b: 0, c: 1 }).roots, []);
  assert.deepEqual(facts({ a: 2, b: 0, c: 0 }).roots, [0]);
});
test("the three forms give the same parabola", () => {
  assert.ok(same(fromVertex(1, 1, -4), { a: 1, b: -2, c: -3 }));
  assert.ok(same(fromRoots(1, -1, 3), { a: 1, b: -2, c: -3 }));
});
test("every point is as far from the focus as from the directrix", () => {
  for (const p of [{ a: 1, b: -2, c: -3 }, { a: -0.5, b: 1, c: 2 }]) {
    const { focus, directrix } = facts(p);
    for (let x = -4; x < 5; x += 0.7) assert.ok(Math.abs(Math.hypot(x - focus[0], value(p, x) - focus[1]) - Math.abs(value(p, x) - directrix)) < 1e-5);
  }
});
test("how they are written", () => {
  const p = { a: -1, b: 2, c: 3 };
  assert.equal(standard(p), "−x² + 2x + 3");
  assert.equal(vertexForm(p), "−(x − 1)² + 4");
  assert.equal(factored(p), "−(x + 1)(x − 3)");
  assert.equal(factored({ a: 2, b: 6, c: 0 }), "2x(x + 3)");
  assert.equal(standard({ a: 0.5, b: -1, c: 0 }), "0.5x² − x");
  assert.equal(factored({ a: 1, b: 0, c: 1 }), null);
});
test("the targets of the game can be reached with the handles", () => {
  for (let i = 0; i < 300; i++) {
    const g = target(i % 3),
      { h, k } = facts(g);
    assert.ok(Math.abs(h) <= 3 && Math.abs(k) <= 3 && Number.isInteger(h * 2) && Number.isInteger(k * 2) && Number.isInteger(g.a * 4));
  }
});
test("line and parabola: crossing, tangent, apart", () => {
  const p = { a: 1, b: 0, c: 0 };
  assert.deepEqual(against(p, 1, 2).roots, [-1, 2]);
  assert.deepEqual(against(p, 2, -1).roots, [1]);
  assert.equal(against(p, 0, -1).roots.length, 0);
});
test("inequalities: every case of a, Δ and sign agrees with the values", () => {
  for (const p of [{ a: 1, b: -2, c: -3 }, { a: -0.5, b: 1, c: 2 }, { a: 1, b: -2, c: 1 }, { a: -1, b: 0, c: -1 }, { a: 2, b: 0, c: 1 }])
    for (const [m, q] of [[0, 0], [1, 2]])
      for (const sign of [1, -1]) {
        const list = where(p, m, q, sign);
        for (let x = -9.97; x < 10; x += 0.31) assert.equal(list.some(([u, v]) => x > u && x < v), sign * (value(p, x) - m * x - q) > 1e-9, `${JSON.stringify(p)} ${m} ${q} ${sign} ${x}`);
      }
  const say = (p, s) => writeWhere(where(p, 0, 0, s), String, "all", "none");
  assert.equal(say({ a: 1, b: -2, c: -3 }, 1), "x < −1 ∨ x > 3");
  assert.equal(say({ a: 1, b: -2, c: -3 }, -1), "−1 < x < 3");
  assert.equal(say({ a: 1, b: -2, c: 1 }, 1), "x ≠ 1");
  assert.equal(say({ a: 1, b: 0, c: 1 }, -1), "none");
});
