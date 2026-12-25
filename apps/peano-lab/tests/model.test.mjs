// Peano Lab · tests/model.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import STRINGS from "../js/strings.js";
import { CURVES, curve, snake, pointAt, nearest, reach, apart, nearness } from "../js/model.js";
const near = (a, b, e = 1e-9) => assert.ok(Math.abs(a - b) < e, `${a} ≠ ${b}`);

test("Italian and English strings have the same keys", () => {
  assert.deepEqual(Object.keys(STRINGS.it).sort(), Object.keys(STRINGS.en).sort());
});
test("Hilbert, Peano and Moore visit every cell once, one step at a time", () => {
  for (const [kind, n, side] of [["hilbert", 4, 16], ["peano", 3, 27], ["moore", 4, 16]]) {
    const { pts, step } = curve(kind, n),
      open = CURVES[kind].closed ? pts.slice(0, -1) : pts;
    near(step, 1 / side);
    const cells = new Set(open.map(([x, y]) => `${Math.round(x * side - 0.5)},${Math.round(y * side - 0.5)}`));
    assert.equal(open.length, side * side, kind);
    assert.equal(cells.size, side * side, kind);
    for (let i = 1; i < pts.length; i++) near(Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]), step);
  }
});
test("Moore's curve is closed", () => {
  const { pts } = curve("moore", 3);
  assert.deepEqual(pts[0], pts.at(-1));
});
test("Koch's curve gets 4/3 longer at every order", () => {
  for (let n = 1; n < 6; n++) near(curve("koch", n + 1).length / curve("koch", n).length, 4 / 3, 1e-6);
});
test("every curve stays in the square, at every order it allows", () => {
  for (const k in CURVES) for (const n of [1, CURVES[k].max]) for (const [x, y] of curve(k, n).pts) assert.ok(x > -1e-9 && x < 1 + 1e-9 && y > -1e-9 && y < 1 + 1e-9, k);
});
test("position along the curve and back", () => {
  const { pts } = curve("hilbert", 3);
  for (const i of [0, 7, 40, 63]) near(nearest(pts, ...pointAt(pts, i / 63)), i / 63);
});
test("a tenth of Hilbert's curve is more compact than a tenth of the rows", () => {
  const h = curve("hilbert", 5).pts,
    r = snake(32);
  let a = 0, b = 0;
  for (let s = 0; s < 0.9; s += 0.05) [a, b] = [a + reach(h, s, 0.1), b + reach(r, s, 0.1)];
  assert.ok(a < 0.7 * b);
});
test("the distance goes like the way to the power 1/D", () => {
  for (const [kind, n] of [["hilbert", 6], ["koch", 6], ["dragon", 12], ["peano", 3]]) {
    const { slope } = nearness(curve(kind, n).pts);
    assert.ok(Math.abs(1 / slope - CURVES[kind].dim) < 0.16, `${kind}: ${1 / slope}`);
  }
  assert.equal(nearness(curve("hilbert", 1).pts), null);
  assert.ok(apart(snake(32), 0.02) > 1.5 * apart(curve("hilbert", 5).pts, 0.02));
});
