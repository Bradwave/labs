// Klein Lab · tests/model.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import STRINGS from "../js/strings.js";
import { NUMBERS, quotients, corners, threads, between, show, denominators, surely } from "../js/model.js";

test("Italian and English strings have the same keys", () => {
  assert.deepEqual(Object.keys(STRINGS.it).sort(), Object.keys(STRINGS.en).sort());
});
test("known continued fractions", () => {
  assert.deepEqual(quotients(Math.PI, 5), [3, 7, 15, 1, 292]);
  assert.deepEqual(quotients(NUMBERS.phi, 10), Array(10).fill(1));
  assert.deepEqual(quotients(NUMBERS.fifth, 7), [0, 1, 1, 2, 2, 3, 1]);
  assert.deepEqual(quotients(1.4, 10), [1, 2, 2], "a rational number ends");
  assert.deepEqual(quotients(3, 10), [3]);
  assert.equal(show([3, 7, 15]), "[3; 7, 15]");
});
test("corners are the convergents, alternately below and above, and neighbours have determinant ±1", () => {
  const v = corners(quotients(Math.PI, 4));
  assert.deepEqual(v.at(-1), [113, 355]);
  for (const [q, p] of threads(quotients(Math.PI, 5)).below) assert.ok(p <= Math.PI * q);
  for (const [q, p] of threads(quotients(Math.PI, 5)).above) assert.ok(p >= Math.PI * q);
  for (let i = 1; i < v.length; i++) assert.equal(Math.abs(v[i][0] * v[i - 1][1] - v[i][1] * v[i - 1][0]), 1);
});
test("no nail lies between the threads and the line", () => {
  const al = NUMBERS.e,
    cf = quotients(al, 7),
    { below } = threads(cf);
  for (let i = 1; i < below.length; i++) {
    const [q0, p0] = below[i - 1], [q1, p1] = below[i];
    if (q0 === q1) continue; // the first side is vertical
    for (let q = Math.ceil(q0); q <= Math.min(q1, 200); q++) {
      const thread = p0 + ((p1 - p0) * (q - q0)) / (q1 - q0),
        nail = Math.floor(al * q - 1e-12);
      assert.ok(nail <= thread + 1e-9, `q = ${q}`);
    }
  }
});
test("intermediate fractions: a[n] − 1 for each quotient", () => {
  assert.equal(between([3, 7, 15]).length, 2 + 6 + 14);
});
test("under 1/(2q²) there are only convergents (Legendre)", () => {
  for (const x of [Math.PI, Math.E, Math.SQRT2, Math.sqrt(7), 0.37]) {
    const v = corners(quotients(x, 12)).map(([q, p]) => `${p}/${q}`);
    const good = denominators(x, 200).filter((d) => surely(d) && d.err > 1e-12);
    assert.ok(good.length > 1);
    assert.ok(good.every((d) => v.includes(`${d.p}/${d.q}`)), `${x}: ${good.map((d) => `${d.p}/${d.q}`)}`);
  }
});
