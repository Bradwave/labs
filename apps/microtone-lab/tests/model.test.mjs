// Microtone Lab · tests/model.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import STRINGS from "../js/strings.js";
import { cents, continued, convergents, best, scale, gaps, rows, snap, lattice, fifthName, PRESETS, GENERATORS, PERIODS } from "../js/model.js";
const near = (a, b, e = 0.01) => assert.ok(Math.abs(a - b) <= e, `${a} ≠ ${b}`);
const F = cents(3 / 2);

test("Italian and English strings have the same keys", () => assert.deepEqual(Object.keys(STRINGS.it).sort(), Object.keys(STRINGS.en).sort()));
test("continued fraction of log₂(3/2)", () => {
  assert.deepEqual(continued(F / 1200, 9), [0, 1, 1, 2, 2, 3, 1, 5, 2]);
  assert.deepEqual(continued(0.4), [0, 2, 2]);
  const full = convergents(continued(F / 1200)).filter((c) => c.full).map((c) => `${c.p}/${c.q}`);
  assert.deepEqual(full, ["1/1", "1/2", "3/5", "7/12", "24/41", "31/53"]);
});
test("each convergent is the best so far", () => {
  let e = Infinity;
  for (const c of convergents(continued(F / 1200)).filter((q) => q.full)) {
    const off = Math.abs(c.p / c.q - F / 1200);
    assert.ok(off < e);
    e = off;
  }
});
test("errors of the known divisions", () => {
  near(best(12, F).off, -1.955);
  near(best(53, F).off, -0.068);
  near(best(31, cents(5 / 4)).off, 0.783);
  near(best(13, cents(5 / 3), cents(3)).off, -6.53, 0.1);
});
test("equal scales have equal steps, also where the chain closes too soon", () => {
  for (let n = 5; n <= 60; n++) {
    const s = scale({ n, g: F, equal: true });
    s.notes.forEach((c, i) => near(c, (i * 1200) / n, 1e-6));
    assert.equal(new Set(s.rank).size, n);
  }
  assert.equal(scale({ n: 24, g: F, equal: true }).loop, 12);
});
test("three-gap theorem", () => {
  for (const g of [F, cents(5 / 4), 741.6, 333.3]) for (let n = 5; n <= 60; n++) assert.ok(gaps(scale({ n, g, equal: false }).notes).sizes.length <= 3, `${g} ${n}`);
});
test("seven pure fifths make the major scale, with tones and semitones", () => {
  const s = scale({ n: 7, g: F, equal: false });
  assert.deepEqual(s.rank.map((r) => fifthName(r)), ["C", "D", "E", "F", "G", "A", "B"]);
  const { sizes, kind } = gaps(s.notes);
  near(sizes[1], cents(9 / 8));
  assert.deepEqual(kind, [1, 1, 0, 1, 1, 1, 0]);
});
test("rows of keys: 7 long and 5 short on the piano, then 19 and 31", () => {
  const r = (n) => rows(n, scale({ n, g: F, equal: true }).g);
  assert.deepEqual([r(12), r(19), r(31), r(53)], [[7, 12], [7, 12, 19], [7, 12, 19, 31], [7, 12, 17, 29, 53]]);
});
test("snap finds the nearest note in any period", () => {
  const { notes } = scale({ n: 12, g: F, equal: true });
  near(snap(notes, F), 700);
  near(snap(notes, 1190), 1200);
  near(snap(notes, -130), -100);
});
test("the hexagons: right a tone, up right a fifth, up left a fourth", () => {
  near(lattice(1, 0, F), cents(9 / 8));
  near(lattice(0, 1, F), F);
  near(lattice(-1, 1, F), cents(4 / 3));
  near(lattice(-3, 2, F), 2 * F - 3 * cents(9 / 8)); // the octave is not far
});
test("names go on along the chain of fifths", () => {
  assert.deepEqual([0, 1, 7, 13, 14, -1].map((r) => fifthName(r)), ["F", "C", "F♯", "B♯", "Fx", "B♭"]);
  assert.equal(fifthName(8, true), "Do♯");
});
test("the ready-made instruments exist", () => {
  for (const [n, g, p] of Object.values(PRESETS)) assert.ok(n >= 5 && GENERATORS[g] && PERIODS[p] && GENERATORS[g] < PERIODS[p]);
});
