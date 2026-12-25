// Lattice Lab · tests/model.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import STRINGS from "../js/strings.js";
import { euclid, bezout, solve, solutionsIn, equation } from "../js/model.js";

test("Italian and English strings have the same keys", () => {
  assert.deepEqual(Object.keys(STRINGS.it).sort(), Object.keys(STRINGS.en).sort());
});
test("Euclid's steps", () => {
  const { gcd, rows } = euclid(48, -18);
  assert.equal(gcd, 6);
  assert.deepEqual(rows, [{ a: 48, b: 18, q: 2, r: 12 }, { a: 18, b: 12, q: 1, r: 6 }, { a: 12, b: 6, q: 2, r: 0 }]);
});
test("Bézout and solutions, for every a, b, c in a range, against brute force", () => {
  for (let a = -9; a <= 9; a++)
    for (let b = -9; b <= 9; b++) {
      const [g, x, y] = bezout(a, b);
      assert.equal(a * x + b * y, g);
      for (let c = -12; c <= 12; c++) {
        const s = solve(a, b, c);
        const box = { x0: -9, x1: 9, y0: -9, y1: 9 };
        const brute = [];
        for (let i = -9; i <= 9; i++) for (let j = -9; j <= 9; j++) if (a * i + b * j === c) brute.push(`${i},${j}`);
        if (s.kind === "all") assert.equal(brute.length, 361);
        else assert.deepEqual(solutionsIn(s, box).map(([i, j]) => `${i},${j}`).sort(), brute.sort(), `${a}x+${b}y=${c}`);
      }
    }
});
test("how the equation is written", () => {
  assert.equal(equation(1, -1, -3), "x − y = −3");
  assert.equal(equation(0, 4, 0), "4y = 0");
  assert.equal(equation(-2, 0, 6), "−2x = 6");
});
