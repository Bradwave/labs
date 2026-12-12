// Debt Lab · tests/app.test.mjs
// Unit tests for the debt-to-GDP iterated model and i18n string parity.
import test from "node:test";
import assert from "node:assert/strict";
import { PRESETS, factor, step, stepK, fixedPoint, minSurplus, simulate, classify, toCSV } from "../js/model.js";
import STRINGS from "../js/strings.js";

test("factor and one-step iteration match the textbook recurrence", () => {
  assert.ok(Math.abs(factor(5, 2) - 1.05 / 1.02) < 1e-12);
  const d1 = step(130, 5, 2, 3);
  assert.ok(Math.abs(d1 - 130.8235294) < 1e-4);
});

test("presets A, B, C, C* produce expected fixed points and 20-year debt ratios", () => {
  const cases = [
    ["A", 102.0, "repelling", 152.0, "diverges"],
    ["B", 168.3333, "repelling", 99.5, "falls"],
    ["C", 53.5, "attracting", 105.95, "converges"],
    ["Cstar", -51.5, "repelling", 215.14, "crisis"],
  ];
  for (const [id, fpExp, kindExp, d20Exp, statusExp] of cases) {
    const p = PRESETS[id];
    const fp = fixedPoint(p.r, p.g, p.s);
    assert.equal(fp.kind, kindExp);
    assert.ok(Math.abs(fp.value - fpExp) < 0.05, `${id} fp ${fp.value} != ${fpExp}`);
    const s = simulate({ ...p, years: 20 });
    assert.equal(s.length, 21);
    assert.ok(Math.abs(s[20] - d20Exp) < 0.05, `${id} d20 ${s[20]} != ${d20Exp}`);
    assert.equal(classify(s, fp), statusExp);
  }
});

test("fixedPoint handles r == g without division by zero", () => {
  const fp = fixedPoint(4, 4, 2);
  assert.equal(fp.value, null);
  assert.equal(fp.kind, "none");
});

test("minSurplus gives exact threshold for d_1 == d_0", () => {
  const smin = minSurplus(130, 4, 1);
  assert.ok(Math.abs(smin - 3.861386) < 1e-4);
  assert.ok(Math.abs(step(130, 4, 1, smin) - 130) < 1e-9);
});

test("toCSV formats Italian with semicolon/comma and English with comma/dot", () => {
  const s = simulate({ ...PRESETS.A, years: 2 });
  const itCsv = toCSV(s, "it");
  const enCsv = toCSV(s, "en");
  assert.ok(itCsv.startsWith("Anno;Debito/PIL (%);Variazione (p.p.)\n"));
  assert.ok(itCsv.includes("130,82"));
  assert.ok(enCsv.startsWith("Year,Debt/GDP (%),Change (p.p.)\n"));
  assert.ok(enCsv.includes("130.82"));
});

test("stepK matches repeated iteration and preserves the fixed point", () => {
  const s = simulate({ ...PRESETS.A, years: 10 });
  assert.ok(Math.abs(stepK(130, 5, 2, 3, 5) - s[5]) < 1e-9);
  const fp = fixedPoint(5, 2, 3).value;
  assert.ok(Math.abs(stepK(fp, 5, 2, 3, 5) - fp) < 1e-9);
});

test("Italian and English string tables share the exact same keys", () => {
  const itKeys = Object.keys(STRINGS.it).sort();
  const enKeys = Object.keys(STRINGS.en).sort();
  assert.deepEqual(itKeys, enKeys);
});
