// Quadrature · tests/app.test.mjs
// Unit tests for grid square counting, lower/upper bounds, uncertainty estimation,
// geometry/shape validation, series statistics and IT/EN string parity.
import test from "node:test";
import assert from "node:assert/strict";
import { CX, CY, NS } from "../js/constants.js";
import { ringArea, bbox, clipArea, signsOf, pip } from "../js/geometry.js";
import { measure } from "../js/measure.js";
import { LIB, validAdd } from "../js/shapes.js";
import { fmtPM, stats, uncertaintySummary, niceTicks } from "../js/format.js";
import STRINGS from "../js/strings.js";

function toWorldRings(rings, tx = 0, ty = 0, ang = 0) {
  const signs = signsOf(rings);
  const c = Math.cos(ang),
    s = Math.sin(ang);
  return rings.map((r, i) => {
    const pts = r.map(([x, y]) => [c * x - s * y + CX + tx, s * x + c * y + CY + ty]);
    return { pts, sign: signs[i], bb: bbox(pts) };
  });
}

function exactArea(rings) {
  const signs = signsOf(rings);
  return rings.reduce((a, r, i) => a + signs[i] * Math.abs(ringArea(r)), 0);
}

test("grid-aligned square has zero border squares and exact A_min = A_max = A_est = true area", () => {
  // 4 cm x 4 cm square aligned to s = 1 cm grid: [3, 7] x [3, 7]
  const sq = [
    [
      [-2, -2],
      [2, -2],
      [2, 2],
      [-2, 2],
    ],
  ];
  const wr = toWorldRings(sq);
  const m = measure(wr, 1, 0.5);
  const u = uncertaintySummary(m);
  assert.equal(m.nMin, 16);
  assert.equal(m.nB, 0);
  assert.equal(m.nMax, 16);
  assert.equal(m.nEst, 16);
  assert.ok(Math.abs(u.avg - 16) < 1e-9);
  assert.equal(u.delta, 0);
  assert.ok(Math.abs(u.est - 16) < 1e-9);
});

test("half-shifted square yields exact lower/upper bounds, border count and threshold sensitivity", () => {
  // 2 cm x 2 cm square shifted by 0.5 cm on a 1 cm grid: covers [4.5, 6.5] x [4.5, 6.5]
  // Inner cell: (5,5) -> 1 full square (coverage 1.0)
  // Edge cells: 4 cells with coverage 0.5; Corner cells: 4 cells with coverage 0.25
  const sq = [
    [
      [-1, -1],
      [1, -1],
      [1, 1],
      [-1, 1],
    ],
  ];
  const wr = toWorldRings(sq, 0.5, 0.5);
  const m50 = measure(wr, 1, 0.5);
  assert.equal(m50.nMin, 1);
  assert.equal(m50.nB, 8);
  assert.equal(m50.nMax, 9);
  // At 50% threshold: 1 inner + 4 edge cells (0.5) = 5
  assert.equal(m50.nEst, 5);

  const u = uncertaintySummary(m50);
  assert.equal(u.min, 1);
  assert.equal(u.max, 9);
  assert.equal(u.avg, 5);
  assert.equal(u.delta, 4);
  assert.ok(Math.abs(u.rel - 0.8) < 1e-12);

  // At 20% threshold: all 4 corner cells (0.25) also count -> 1 + 4 + 4 = 9
  const m20 = measure(wr, 1, 0.2);
  assert.equal(m20.nEst, 9);

  // At 75% threshold: no border cells count -> 1
  const m75 = measure(wr, 1, 0.75);
  assert.equal(m75.nEst, 1);
});

test("true area is always bracketed by [A_min, A_max] and uncertainty shrinks as grid gets finer", () => {
  for (const name of ["Leaf", "Star", "Donut", "Lake and island", "Square frame"]) {
    const rings = LIB[name]();
    const T = exactArea(rings);
    const wr = toWorldRings(rings);
    let prevDelta = Infinity;
    for (const n of [5, 10, 20, 40]) {
      const m = measure(wr, 10 / n, 0.5);
      const u = uncertaintySummary(m);
      assert.ok(u.min <= T + 1e-6, `${name} n=${n}: A_min ${u.min} > T ${T}`);
      assert.ok(u.max >= T - 1e-6, `${name} n=${n}: A_max ${u.max} < T ${T}`);
      assert.ok(u.delta < prevDelta, `${name} n=${n}: delta ${u.delta} did not shrink from ${prevDelta}`);
      prevDelta = u.delta;
    }
  }
});

test("Square frame with hole subtracts hole area and excludes hole cells from inside count", () => {
  const rings = LIB["Square frame"]();
  // Outer 7x7 = 49, inner 3.4x3.4 = 11.56 -> exact = 37.44
  const T = exactArea(rings);
  assert.ok(Math.abs(T - (49 - 3.4 * 3.4)) < 1e-9);
  const signs = signsOf(rings);
  assert.deepEqual(signs, [1, -1]);
  assert.equal(pip([0, 0], rings[0]), true);
  assert.equal(pip([0, 0], rings[1]), true);

  const m = measure(toWorldRings(rings), 0.5, 0.5);
  const u = uncertaintySummary(m);
  assert.ok(u.min <= T + 1e-6 && T <= u.max + 1e-6);
  // Outer 7x7 aligns exactly to 0.5 cm grid (196 cells); inner hole [3.3, 6.7] removes 36 full cells
  // and clips 24 edge cells to 60% (>=50%) and 4 corner cells to 84% (>=50%) -> nEst = 160 -> 40 cm²
  assert.equal(m.nEst, 160);
  assert.ok(Math.abs(u.est - 40) < 1e-9);
  // On a finer 0.1 cm grid, exact alignment gives zero error
  const fine = uncertaintySummary(measure(toWorldRings(rings), 0.1, 0.5));
  assert.ok(Math.abs(fine.est - T) < 1e-6);
});

test("clipArea() computes exact intersection area of a polygon with a grid square", () => {
  const tri = [
    [0, 0],
    [2, 0],
    [0, 2],
  ];
  assert.ok(Math.abs(clipArea(tri, 0, 0, 1, 1) - 1) < 1e-12);
  assert.ok(Math.abs(clipArea(tri, 1, 0, 2, 1) - 0.5) < 1e-12);
  assert.equal(clipArea(tri, 1, 1, 2, 2), 0);
});

test("validAdd() accepts valid holes and parts and rejects crossing or misplaced rings", () => {
  const outer = [
    [-3, -3],
    [3, -3],
    [3, 3],
    [-3, 3],
  ];
  const innerHole = [
    [-1, -1],
    [1, -1],
    [1, 1],
    [-1, 1],
  ];
  const outsidePart = [
    [4, 4],
    [5, 4],
    [5, 5],
    [4, 5],
  ];
  const crossing = [
    [2, -1],
    [4, -1],
    [4, 1],
    [2, 1],
  ];

  assert.equal(validAdd(innerHole, [outer], "hole"), null);
  assert.equal(validAdd(outsidePart, [outer], "part"), null);
  assert.equal(validAdd(outsidePart, [outer], "hole"), "err.holeOutside");
  assert.equal(validAdd(innerHole, [outer], "part"), "err.partInside");
  assert.equal(validAdd(crossing, [outer], "part"), "err.cross");
});

test("fmtPM() rounds uncertainty cleanly and respects Italian/English decimal separators", () => {
  assert.deepEqual(fmtPM(12.345, 0.14, "en"), ["12.35", "0.14"]);
  assert.deepEqual(fmtPM(12.345, 0.14, "it"), ["12,35", "0,14"]);
  assert.deepEqual(fmtPM(12.345, 0.36, "en"), ["12.3", "0.4"]);
  assert.deepEqual(fmtPM(12.345, 0, "it"), ["12,35", "0"]);
});

test("stats() and niceTicks() compute sample mean, SD, SEM and half-range", () => {
  const s = stats([10, 12, 14, 16]);
  assert.equal(s.n, 4);
  assert.equal(s.mean, 13);
  assert.equal(s.min, 10);
  assert.equal(s.max, 16);
  assert.equal(s.half, 3);
  assert.ok(Math.abs(s.sd - Math.sqrt(20 / 3)) < 1e-12);
  assert.ok(Math.abs(s.sem - s.sd / 2) < 1e-12);

  const { ticks, step } = niceTicks(0, 23, 5);
  assert.ok(step > 0 && ticks.length >= 3);
  assert.ok(NS.length === 10);
});

test("Italian and English string tables share exact keys, non-empty values and cover all LIB shapes", () => {
  const itKeys = Object.keys(STRINGS.it).sort();
  const enKeys = Object.keys(STRINGS.en).sort();
  assert.deepEqual(itKeys, enKeys);
  for (const lang of ["it", "en"]) {
    for (const [k, v] of Object.entries(STRINGS[lang])) {
      assert.ok(typeof v === "string" && v.trim().length > 0, `${lang}.${k} is empty`);
    }
    for (const shapeName of Object.keys(LIB)) {
      assert.ok(STRINGS[lang][`shape.${shapeName}`], `missing ${lang}.shape.${shapeName}`);
    }
  }
});

test("the guide says true things of the leaf: half the side, half the uncertainty, twice the border; 50 × 50 is the first under 10%", () => {
  const wr = toWorldRings(LIB.Leaf());
  const at = NS.map((n) => ({ n, ...measure(wr, 10 / n, 0.5) }));
  const half = ({ n, nB }) => ((10 / n) ** 2 * nB) / 2;
  const [a, b] = [8, 16].map((n) => at.find((m) => m.n === n));
  assert.equal(b.nB, 2 * a.nB);
  assert.ok(Math.abs(half(b) / half(a) - 0.5) < 1e-9);
  assert.equal(at.find((m) => m.nB / (m.nMin + m.nMax) < 0.1).n, 50);
});
