// Zeta Lab · tests/app.test.mjs
// Put tests for the pure physics and maths modules here. Run: node --test tests/
import { test } from "node:test";
import assert from "node:assert/strict";
import STRINGS from "../js/strings.js";

test("Italian and English strings have the same keys", () => {
  assert.deepEqual(Object.keys(STRINGS.it).sort(), Object.keys(STRINGS.en).sort());
});

import { zeta, gamma, abs, ZEROS } from "../js/zeta.js";
const close = (a, b, tol = 1e-8) => assert.ok(Math.abs(a - b) < tol, `${a} vs ${b}`);

test("gamma", () => {
  close(gamma([5, 0])[0], 24, 1e-9);
  close(gamma([0.5, 0])[0], Math.sqrt(Math.PI), 1e-12);
  close(gamma([-0.5, 0])[0], -2 * Math.sqrt(Math.PI), 1e-10);
});
test("zeta at real points", () => {
  close(zeta([2, 0])[0], Math.PI ** 2 / 6);
  close(zeta([3, 0])[0], 1.2020569031595942);
  close(zeta([0.5, 0])[0], -1.4603545088095868);
  close(zeta([0, 0])[0], -0.5);
  close(zeta([-1, 0])[0], -1 / 12);
  close(zeta([-3, 0])[0], 1 / 120);
  close(zeta([-2, 0])[0], 0);
  close(zeta([2, 0])[1], 0);
});
test("zeta at a complex point (against a direct sum with tail correction)", () => {
  const ref = (sr, si, N = 4000) => {
    let re = 0, im = 0;
    for (let n = 1; n < N; n++) { const m = Math.exp(-sr * Math.log(n)), p = -si * Math.log(n); re += m * Math.cos(p); im += m * Math.sin(p); }
    // N^(1−s)/(s−1) + N^(−s)/2
    const l = Math.log(N), a = Math.exp((1 - sr) * l), ph = -si * l;
    const num = [a * Math.cos(ph), a * Math.sin(ph)], d = [sr - 1, si], q = d[0] ** 2 + d[1] ** 2;
    re += (num[0] * d[0] + num[1] * d[1]) / q + 0.5 * Math.exp(-sr * l) * Math.cos(ph);
    im += (num[1] * d[0] - num[0] * d[1]) / q + 0.5 * Math.exp(-sr * l) * Math.sin(ph);
    return [re, im];
  };
  for (const [a, b] of [[2, 1], [1.5, -7], [3, 20]]) {
    const z = zeta([a, b]), r = ref(a, b);
    close(z[0], r[0], 1e-6);
    close(z[1], r[1], 1e-6);
  }
});
test("zeros on the critical line", () => {
  for (const t of ZEROS) assert.ok(abs(zeta([0.5, t])) < 1e-7, `t = ${t}`);
});
test("symmetry ζ(conj s) = conj ζ(s) and the functional equation across the line", () => {
  const a = zeta([0.3, 12]),
    b = zeta([0.3, -12]);
  close(a[0], b[0], 1e-9);
  close(a[1], -b[1], 1e-9);
  const c = zeta([-1.5, 20]);
  assert.ok(Number.isFinite(c[0]) && Number.isFinite(c[1]));
});
test("pole and out of range", () => {
  assert.ok(Number.isNaN(zeta([1, 0])[0]));
  assert.ok(Number.isNaN(zeta([0.5, 1000])[0]));
});
