// Tuning Lab · tests/model.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import STRINGS from "../js/strings.js";
import { TEMPERAMENTS as T, cents, ratio, FIFTH, nearest, beats, fifths, thirds, shuffled, place, TUNES, quality, EAR, question, progress } from "../js/model.js";
const near = (a, b, e = 0.01) => assert.ok(Math.abs(a - b) <= e, `${a} ≠ ${b}`);
const COMMA = cents(531441 / 524288); // Pythagorean, 23.46 cents

test("Italian and English strings have the same keys", () => assert.deepEqual(Object.keys(STRINGS.it).sort(), Object.keys(STRINGS.en).sort()));
test("every temperament goes up, from C, inside one octave", () => {
  for (const [k, t] of Object.entries(T)) {
    assert.equal(t.length, 12, k);
    assert.equal(t[0], 0);
    for (let i = 1; i < 12; i++) assert.ok(t[i] > t[i - 1] && t[i] < 1200, `${k} ${i}`);
  }
});
test("Pythagorean notes are 3ⁿ/2ᵐ: the ratios of the original app", () => {
  const n = [[0, 0], [7, 4], [2, 1], null, [4, 2], null, [6, 3], [1, 0], [8, 4], [3, 1], null, [5, 2]];
  n.forEach((q, i) => q && near(T.pyth[i], cents(3 ** q[0] / 2 ** (q[0] + q[1]))));
  near(T.pyth[5], cents(4 / 3));
  near(T.pyth[3], cents(32 / 27));
});
test("the twelve fifths always miss seven octaves by the Pythagorean comma", () => {
  for (const t of Object.values(T)) near(fifths(t).reduce((s, q) => s + q.off, 0), -COMMA);
  near(fifths(shuffled(() => 0.3)).reduce((s, q) => s + q.off, 0), -COMMA);
});
test("where each one puts it: all in one wolf, or spread evenly", () => {
  const wolf = (t) => fifths(t).filter((q) => Math.abs(q.off) > 15);
  assert.equal(wolf(T.pyth).length, 1);
  assert.deepEqual([wolf(T.mean).length, wolf(T.mean)[0].from], [1, 8]);
  near(wolf(T.mean)[0].off, 35.7, 0.1);
  fifths(T.equal).forEach((q) => near(q.off, -COMMA / 12));
  assert.equal(wolf(T.well).length, 0);
});
test("pure thirds in meantone and just, wide ones in Pythagorean", () => {
  near(thirds(T.mean)[0], 0);
  near(thirds(T.just)[0], 0);
  near(thirds(T.pyth)[0], cents(81 / 80));
  near(thirds(T.equal)[7], 13.69);
});
test("nearest simple ratio and beats", () => {
  const n = nearest(700);
  assert.deepEqual([n.p, n.q], [3, 2]);
  near(n.off, -1.955);
  near(beats(220, 220 * ratio(700), n), 0.745, 0.01);
  near(beats(200, 300, nearest(FIFTH)), 0);
  assert.deepEqual([nearest(400).p, nearest(400).q], [5, 4]);
});
test("notes of other octaves, and tunes that stay close to the keyboard", () => {
  near(place(T.equal, 13), 1300);
  near(place(T.equal, -1), -100);
  for (const l of Object.values(TUNES)) for (const [k] of l) for (const i of [].concat(k)) assert.ok(i >= -1 && i <= 12);
});
test("quality: equal has no wolf, meantone has good thirds and a wolf", () => {
  const e = quality(T.equal),
    m = quality(T.mean);
  assert.ok(Math.abs(e.fifth - 1.955) < 0.01 && Math.abs(e.wolf - e.fifth) < 1e-6 && Math.abs(e.third - 13.686) < 0.01);
  assert.equal(e.good, 12);
  assert.equal(m.good, 8);
  assert.ok(m.wolf > 35);
});
test("by ear: a question starts clearly out of tune, and attempts are summed by interval", () => {
  let s = 9;
  const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 100; i++) {
    const q = question("mix", rnd);
    assert.ok(Math.abs(q.off) >= 12 && Math.abs(q.off) <= 45 && EAR.some(([p, r]) => p === q.p && r === q.q));
  }
  assert.equal(question("5/4", rnd).p, 5);
  assert.deepEqual(progress([{ r: "3/2", e: -2 }, { r: "3/2", e: 6 }, { r: "2/1", e: 1 }]), [{ r: "2/1", n: 1, mean: 1, best: 1, lean: 1 }, { r: "3/2", n: 2, mean: 4, best: 2, lean: 2 }]);
});
