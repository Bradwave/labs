// tests/kit-scenes.test.mjs: kit/scenes.js, kit/predict.js and kit/particles.js, the parts that need no page
import { test } from "node:test";
import assert from "node:assert/strict";
import { judgeWay, judgeArrow, judgeMark, judgeSketch, valueAt, strokeInto, PREDICT_STRINGS } from "../kit/predict.js";
import { Trace, rangeOf, SCENE_STRINGS } from "../kit/scenes.js";
import { discOf, rodOf, chainOf, triangleOf, inertiaOf } from "../kit/particles.js";
const curve = (f, n = 40, x1 = 4) => Array.from({ length: n + 1 }, (_, i) => [(x1 * i) / n, f((x1 * i) / n)]);

test("Italian and English have the same keys", () => {
  for (const S of [PREDICT_STRINGS, SCENE_STRINGS]) assert.deepEqual(Object.keys(S.it).sort(), Object.keys(S.en).sort());
});
test("an arrow along a line: its way, or none", () => {
  assert.equal(judgeWay(1, 3.2), "ok");
  assert.equal(judgeWay(-1, 3.2), "no");
  assert.equal(judgeWay(0, 0.01, 0.05), "ok");
  assert.equal(judgeWay(1, 0.01, 0.05), "no");
});
test("an arrow in the plane: its direction, not its length", () => {
  assert.equal(judgeArrow([2, 0.1], [0.3, 0]), "ok");
  assert.equal(judgeArrow([1, 0.6], [1, 0]), "near");
  assert.equal(judgeArrow([-1, 0], [1, 0]), "no");
  assert.equal(judgeArrow([0, 0], [0, 0]), "ok");
  assert.equal(judgeArrow([0, 0], [1, 0]), "no");
});
test("a mark: right, almost, wrong", () => {
  assert.deepEqual([0.52, 0.6, 0.9].map((u) => judgeMark(u, 0.5)), ["ok", "near", "no"]);
});
test("a sketch counts by its shape", () => {
  const real = curve((t) => Math.min(t, 2));
  assert.equal(judgeSketch(real, real), "ok");
  assert.equal(judgeSketch(curve((t) => 1.7 * Math.min(t, 2)), real), "ok", "taller, same shape");
  assert.notEqual(judgeSketch(curve((t) => 1.7 * Math.min(t, 2)), real, true), "ok", "unless the numbers count");
  assert.equal(judgeSketch(curve((t) => 4 - t), real), "no");
  assert.equal(judgeSketch(curve((t) => -Math.min(t, 2)), real), "no", "upside down");
  assert.equal(judgeSketch([], real), "no");
});
test("values between points, and a stroke that fills the bins it passes", () => {
  assert.equal(valueAt([[0, 0], [2, 4]], 0.5), 1);
  assert.equal(valueAt([[0, 0], [2, 4]], 3), null);
  assert.deepEqual(strokeInto([], [3, 6], [0, 0]).map((v) => Math.round(v)), [0, 2, 4, 6]);
});
test("a trace never forgets its start, and starts again when the time goes back", () => {
  const tr = new Trace(100);
  for (let i = 0; i <= 5000; i++) tr.push(i / 60, { a: i });
  const rows = tr.of("a");
  assert.ok(rows.length <= 101 && rows.length > 40);
  assert.deepEqual(rows[0], [0, 0]);
  tr.push(0, { a: 7 });
  assert.deepEqual(tr.of("a"), [[0, 7]]);
});
test("the range of a chart holds zero and is never flat", () => {
  assert.deepEqual(rangeOf([], 2).map((v) => Math.round(v * 10) / 10), [0, 2.2]);
  const [a, b] = rangeOf([-3, 5]);
  assert.ok(a < -3 && b > 5);
});
test("bodies of particles: Σmr² comes close to the formulas", () => {
  const near = (a, b, t) => assert.ok(Math.abs(a - b) < t * b, `${a} ≈ ${b}`);
  near(inertiaOf(discOf(8).pts), 0.5, 0.02);
  near(inertiaOf(chainOf(200).pts), 1 / 3, 0.02);
  near(inertiaOf(triangleOf(1).pts), 1, 1e-9);
  for (const { pts, links } of [discOf(4), rodOf(6), triangleOf()]) {
    assert.ok(links.length >= 2 * pts.length - 3, "enough links to be stiff");
    assert.ok(links.every(([i, j]) => i !== j && pts[i] && pts[j]));
  }
});
