// Harmonic Lab · tests/model.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import STRINGS from "../js/strings.js";
import { at, chain, coefficient, analyse, pack, unpack, cut, symmetry, distance } from "../js/model.js";
const near = (a, b, e = 1e-9) => a.forEach((v, i) => assert.ok(Math.abs(v - b[i]) < e, `${a} ≠ ${b}`));

test("Italian and English strings have the same keys", () => {
  assert.deepEqual(Object.keys(STRINGS.it).sort(), Object.keys(STRINGS.en).sort());
});
test("equal arrows k = ±1 give a cosine on the x axis", () => {
  for (let t = 0; t < 6; t += 0.5) near(at({ 1: [0.5, 0], "-1": [0.5, 0] }, t), [Math.cos(t), 0]);
});
test("the chain ends where the sum is, and a dragged tip gives back its coefficient", () => {
  const c = { 0: [0.2, 0.1], 1: [1, 0.3], "-2": [0, 0.5], 3: [0.2, -0.1] },
    t = 0.7,
    l = chain(c, t);
  near(l.at(-1).to, at(c, t));
  for (const { k, from, to } of l) near(coefficient(k, t, to[0] - from[0], to[1] - from[1]), c[k]);
});
test("analysis finds the arrows of a curve", () => {
  const c = { 0: [0.2, 0.1], 1: [1, 0.3], "-2": [0, 0.5], 5: [0.2, -0.1] };
  const pts = Array.from({ length: 64 }, (_, i) => at(c, (i / 64) * 2 * Math.PI));
  const d = analyse(pts);
  assert.deepEqual(Object.keys(d).sort(), Object.keys(c).sort());
  for (const k in c) near(d[k], c[k]);
});
test("links: pack and unpack, bad pieces ignored", () => {
  assert.equal(pack(unpack("1:1,0;-2:0.5,-0.25")), "1:1,0;-2:0.5,-0.25");
  assert.deepEqual(unpack("99:1,1;x;1:a,b"), {});
});
test("symmetry: from the differences between the k in use", () => {
  assert.equal(symmetry({ 1: [1, 0], "-2": [0.5, 0] }), 3);
  assert.equal(symmetry({ 0: [3, 0], 1: [1, 0], "-3": [0.5, 0], 5: [0.1, 0] }), 4);
  assert.equal(symmetry({ 1: [1, 0], 2: [1, 0] }), 1);
  assert.equal(symmetry({ 2: [1, 0] }), Infinity);
  // k = 2 and −4: the deltoid walked twice
  assert.equal(symmetry({ 2: [1, 0], "-4": [0.5, 0] }), 3);
  for (const c of [{ 1: [1, 0.2], "-4": [0.3, 0.1] }, { 2: [1, 0], "-4": [0.5, 0] }]) {
    const m = symmetry(c),
      pts = Array.from({ length: 720 }, (_, i) => at(c, (i * Math.PI) / 360)),
      a = (2 * Math.PI) / m;
    for (const [x, y] of pts.filter((_, i) => i % 90 === 0)) {
      const p = [x * Math.cos(a) - y * Math.sin(a), x * Math.sin(a) + y * Math.cos(a)];
      assert.ok(Math.min(...pts.map((q) => Math.hypot(q[0] - p[0], q[1] - p[1]))) < 0.02);
    }
  }
});
test("more arrows never get further from the drawing", () => {
  const sq = Array.from({ length: 256 }, (_, i) => ((s) => (s < 1 ? [s, 0] : s < 2 ? [1, s - 1] : s < 3 ? [3 - s, 1] : [0, 4 - s]))(i / 64)),
    c = analyse(sq),
    e = [1, 2, 3, 4, 5, 6].map((k) => distance(sq, cut(c, k)));
  assert.ok(e.every((v, i) => !i || v <= e[i - 1] + 1e-9), String(e));
  assert.ok(e[5] < 0.05 && e[0] > e[5]);
});
