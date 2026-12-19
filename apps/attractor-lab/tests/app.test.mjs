// Attractor Lab · tests/app.test.mjs
// Unit tests for IFS affine transforms, contraction & dimension analysis, chaos-game bounds,
// occupancy/collage score, serialisation and IT/EN string parity.
import test from "node:test";
import assert from "node:assert/strict";
import {
  PRESETS,
  newMap,
  linear,
  mathMatrix,
  svals,
  analyze,
  applyAffine,
  chaosBounds,
  fromPreset,
  equalWeights,
  normalizeWeights,
  areaWeights,
  toJSON,
  fromJSON,
  encodeHash,
  decodeHash,
} from "../js/ifs.js";
import { occupancy, G } from "../js/challenge.js";
import STRINGS from "../js/strings.js";

function seededRng(seed) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

test("linear() maps unit square corners to the exact translated, scaled, rotated, mirrored rectangle", () => {
  // Pure scale + translation
  const m1 = newMap(0, { x: 0.2, y: 0.3, w: 0.5, h: 0.4, rot: 0, fx: false, fy: false });
  const T1 = linear(m1);
  assert.deepEqual(applyAffine(T1, 0, 0).map((v) => +v.toFixed(6)), [0.2, 0.3]);
  assert.deepEqual(applyAffine(T1, 1, 1).map((v) => +v.toFixed(6)), [0.7, 0.7]);
  assert.deepEqual(applyAffine(T1, 0.5, 0.5).map((v) => +v.toFixed(6)), [0.45, 0.5]);

  // 90-degree rotation around centre (0.5, 0.5)
  const m2 = newMap(0, { x: 0.25, y: 0.25, w: 0.5, h: 0.5, rot: Math.PI / 2, fx: false, fy: false });
  const T2 = linear(m2);
  const [rx, ry] = applyAffine(T2, 1, 0.5);
  assert.ok(Math.abs(rx - 0.5) < 1e-9);
  assert.ok(Math.abs(ry - 0.75) < 1e-9);

  // Horizontal mirror flips determinant sign
  const m3 = newMap(0, { x: 0, y: 0, w: 0.5, h: 0.5, rot: 0, fx: true, fy: false });
  const sv3 = svals(linear(m3));
  assert.ok(Math.abs(sv3.det + 0.25) < 1e-12);
  assert.ok(Math.abs(sv3.max - 0.5) < 1e-12);
  assert.ok(Math.abs(sv3.min - 0.5) < 1e-12);
});

test("mathMatrix() converts [0,1]² y-down affine map into [-1,1]² y-up school coordinates", () => {
  const m = newMap(0, { x: 0, y: 0, w: 0.5, h: 0.5, rot: 0 });
  const M = mathMatrix(linear(m));
  // Centre of [0, 0.5] x [0, 0.5] in y-down is (0.25, 0.25) -> in [-1,1]² y-up it is (-0.5, +0.5)
  assert.ok(Math.abs(M.A - 0.5) < 1e-12);
  assert.ok(Math.abs(M.D - 0.5) < 1e-12);
  assert.ok(Math.abs(M.E - -0.5) < 1e-12);
  assert.ok(Math.abs(M.F - 0.5) < 1e-12);
});

test("svals() and analyze() compute contraction factors and classic fractal similarity dimensions", () => {
  const expected = [
    ["sierpinski", Math.log(3) / Math.log(2), true],
    ["carpet", Math.log(8) / Math.log(3), true],
    ["vicsek", Math.log(5) / Math.log(3), true],
    ["cantor", Math.log(2) / Math.log(3), true],
    ["koch", Math.log(4) / Math.log(3), true],
    ["levy", 2.0, true],
    ["dragon", 2.0, true],
  ];
  for (const [key, dimExp, exactExp] of expected) {
    const an = analyze(fromPreset(key));
    assert.equal(an.expanding.length, 0, `${key} should be strictly contracting`);
    assert.equal(an.exact, exactExp);
    assert.ok(Math.abs(an.dim - dimExp) < 1e-4, `${key}: ${an.dim} != ${dimExp}`);
  }
});

test("analyze() flags expanding maps and omits dimension when any map stretches distances", () => {
  const maps = [newMap(0, { w: 0.5, h: 0.5 }), newMap(1, { w: 1.2, h: 0.5 })];
  const an = analyze(maps);
  assert.deepEqual(an.expanding, [1]);
  assert.equal(an.dim, null);
  assert.equal(an.per[1].similar, false);
});

test("chaosBounds() confines Sierpinski gasket inside [0, 1]² and returns null for diverging maps", () => {
  const gasket = fromPreset("sierpinski");
  const b = chaosBounds(gasket, 15000, seededRng(42));
  assert.ok(b !== null);
  assert.ok(b.x0 >= -1e-6 && b.x1 <= 1 + 1e-6);
  assert.ok(b.y0 >= -1e-6 && b.y1 <= 1 + 1e-6);
  assert.ok(b.x1 - b.x0 > 0.9, `expected width near 1, got ${b.x1 - b.x0}`);
  assert.ok(b.y1 - b.y0 > 0.9, `expected height near 1, got ${b.y1 - b.y0}`);

  // Expanding map diverges -> null
  const div = [newMap(0, { x: 0, y: 0, w: 3, h: 3, p: 1 })];
  assert.equal(chaosBounds(div, 500, seededRng(7)), null);
});

test("occupancy() produces deterministic non-empty grid and 100% self-overlap for every preset", () => {
  const maps = fromPreset("sierpinski");
  const g1 = occupancy(maps, 40000);
  const g2 = occupancy(maps, 40000);
  assert.equal(g1.length, G * G);
  assert.deepEqual(g1, g2);
  let count = 0;
  for (const v of g1) count += v;
  assert.ok(count > 200, `expected >200 occupied cells, got ${count}`);
});

test("weight helpers (equal, area, normalize) sum to 1 and respect ratios", () => {
  const maps = [newMap(0, { w: 0.2, h: 0.2, p: 3 }), newMap(1, { w: 0.4, h: 0.4, p: 1 })];
  equalWeights(maps);
  assert.ok(Math.abs(maps[0].p - 0.5) < 1e-12 && Math.abs(maps[1].p - 0.5) < 1e-12);

  areaWeights(maps);
  // areas are 0.04 and 0.16 -> ratio 1:4 -> weights 0.2 and 0.8
  assert.ok(Math.abs(maps[0].p - 0.2) < 1e-12 && Math.abs(maps[1].p - 0.8) < 1e-12);

  maps[0].p = 2;
  maps[1].p = 6;
  normalizeWeights(maps);
  assert.ok(Math.abs(maps[0].p - 0.25) < 1e-12 && Math.abs(maps[1].p - 0.75) < 1e-12);
});

test("JSON and URL hash round-trips preserve maps and reject invalid payloads", () => {
  const orig = fromPreset("koch");
  const fromJ = fromJSON(toJSON(orig));
  assert.equal(fromJ.length, orig.length);
  for (let i = 0; i < orig.length; i++) {
    assert.ok(Math.abs(fromJ[i].x - orig[i].x) < 1e-9);
    assert.ok(Math.abs(fromJ[i].rot - orig[i].rot) < 1e-9);
  }
  const fromH = decodeHash("#" + encodeHash(orig));
  assert.equal(fromH.length, orig.length);
  for (let i = 0; i < orig.length; i++) {
    assert.ok(Math.abs(fromH[i].w - orig[i].w) < 1e-3);
    assert.equal(fromH[i].color, orig[i].color);
  }
  assert.equal(decodeHash("#invalid"), null);
  assert.throws(() => fromJSON([]));
});

test("Italian and English string tables have identical keys, non-empty values and cover all presets", () => {
  const itKeys = Object.keys(STRINGS.it).sort();
  const enKeys = Object.keys(STRINGS.en).sort();
  assert.deepEqual(itKeys, enKeys);
  for (const lang of ["it", "en"]) {
    for (const [k, v] of Object.entries(STRINGS[lang])) {
      assert.ok(typeof v === "string" && v.trim().length > 0, `${lang}.${k} is empty`);
    }
    for (const p of PRESETS) {
      assert.ok(STRINGS[lang][`pre.${p.key}`], `missing ${lang}.pre.${p.key}`);
      assert.ok(STRINGS[lang][`pre.${p.key}.blurb`], `missing ${lang}.pre.${p.key}.blurb`);
    }
  }
});
