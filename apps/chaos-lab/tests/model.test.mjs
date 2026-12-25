// Chaos Lab · tests/model.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import STRINGS from "../js/strings.js";
import { vertices, allowed, pick, jump, dimension, RULES } from "../js/model.js";

test("Italian and English strings have the same keys", () => {
  assert.deepEqual(Object.keys(STRINGS.it).sort(), Object.keys(STRINGS.en).sort());
});
test("vertices are on the unit circle, midpoints and centre inside", () => {
  assert.equal(vertices(5).length, 5);
  for (const [x, y] of vertices(7)) assert.ok(Math.abs(Math.hypot(x, y) - 1) < 1e-12);
  const v = vertices(4, { mid: true, centre: true });
  assert.equal(v.length, 9);
  assert.deepEqual(v[8], [0, 0]);
});
test("the rules forbid the right vertices", () => {
  assert.ok(allowed("free", 2, [2, 2], 5, 1));
  assert.ok(!allowed("norepeat", 2, [2], 5, 1));
  assert.ok(!allowed("gap", 3, [2], 5, 1) && !allowed("gap", 1, [2], 5, 1) && allowed("gap", 2, [2], 5, 1));
  assert.ok(!allowed("gap", 0, [4], 5, 1), "neighbours wrap round");
  assert.ok(allowed("double", 3, [2, 1], 5, 1) && !allowed("double", 3, [2, 2], 5, 1));
  assert.ok(!allowed("gap", 2, [2], 5, 0), "distance 0 is the vertex itself");
});
test("pick always returns a vertex, even when every one is forbidden", () => {
  for (const rule of RULES) for (let i = 0; i < 200; i++) assert.ok([0, 1, 2].includes(pick(rule, [i % 3, i % 3], 3, i % 4)));
});
test("the Sierpinski game never lands in the middle hole", () => {
  const v = vertices(3);
  let p = [v[0][0], v[0][1]];
  for (let i = 0; i < 5000; i++) {
    p = jump(p, v[pick("free", [], 3, 1)], 0.5);
    assert.ok(Math.hypot(p[0], p[1]) > 0.2499, "the hole holds the circle of radius 1/4 around the centre");
  }
});
test("dimensions: Sierpinski triangle, carpet, and never above 2", () => {
  assert.ok(Math.abs(dimension(3, 0.5) - 1.58496) < 1e-4);
  assert.ok(Math.abs(dimension(8, 2 / 3) - 1.89279) < 1e-4);
  assert.equal(dimension(6, 0.5), 2);
});
