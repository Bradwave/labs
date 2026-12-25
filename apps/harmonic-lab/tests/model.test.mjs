// Harmonic Lab · tests/model.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import STRINGS from "../js/strings.js";
import { at, chain, coefficient, analyse, pack, unpack } from "../js/model.js";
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
