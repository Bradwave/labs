// Condition Lab XR · tests/prob.test.mjs
// Test unitari per il modulo matematico puro js/prob.js (Bayes, indipendenza, incompatibilità,
// paradosso di Simpson, Bernstein, conservazione del volume elastico e particelle di Gigerenzer).
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  PRESETS,
  getPreset,
  paramsFromPreset,
  evaluateModel,
  checkSimpson,
  editParams,
  computeBlockLayout,
  generateParticles,
} from "../js/prob.js";

const approx = (a, b, tol = 1e-6, msg = "") =>
  assert.ok(Math.abs(a - b) <= tol, `${msg}: expected ${a} ≈ ${b} (tol ${tol})`);

test("all 6 presets exist and produce elementary probabilities summing to 1", () => {
  assert.equal(PRESETS.length, 6);
  const ids = PRESETS.map((p) => p.id);
  assert.deepEqual(ids, ["bayes", "bayes1", "indep", "disjoint", "simpson", "bernstein"]);
  for (const p of PRESETS) {
    const m = evaluateModel(paramsFromPreset(p.id));
    const sum = m.cells.reduce((s, c) => s + c.prob, 0);
    approx(sum, 1, 1e-12, `sum of cells for ${p.id}`);
    approx(m.pA + m.p_nA, 1, 1e-12, `pA + p_nA for ${p.id}`);
    approx(m.pB + m.p_nB, 1, 1e-12, `pB + p_nB for ${p.id}`);
    assert.equal(m.cells.length, p.mode === "3d" ? 8 : 4);
  }
});

test("Bayes base preset (10% prevalence, Se=90%, Sp=90%) yields exact P(A|B) = 0.50", () => {
  const m = evaluateModel(paramsFromPreset("bayes"));
  approx(m.pA, 0.1, 1e-12);
  approx(m.pAB, 0.09, 1e-12);
  approx(m.pnAB, 0.09, 1e-12);
  approx(m.pB, 0.18, 1e-12);
  approx(m.pA_given_B, 0.5, 1e-12, "P(A|B)");
  assert.equal(m.isIndependent, false);
  assert.equal(m.isDisjoint, false);
});

test("Bayes rare disease preset (1% prevalence, Se=95%, Sp=95%) yields P(A|B) ≈ 16.10%", () => {
  const m = evaluateModel(paramsFromPreset("bayes1"));
  approx(m.pAB, 0.0095, 1e-12);
  approx(m.pnAB, 0.0495, 1e-12);
  approx(m.pB, 0.059, 1e-12);
  approx(m.pA_given_B, 0.0095 / 0.059, 1e-12);
  approx(m.pA_given_B, 0.1610169, 1e-6);
});

test("Independence preset has zero indepDelta, zero stepHeight, isIndependent = true, isDisjoint = false", () => {
  const m = evaluateModel(paramsFromPreset("indep"));
  approx(m.indepDelta, 0, 1e-12);
  approx(m.stepHeight, 0, 1e-12);
  approx(m.pA_given_B, m.pA, 1e-12);
  approx(m.pB_given_A, m.pB, 1e-12);
  assert.equal(m.isIndependent, true);
  assert.equal(m.isDisjoint, false);
});

test("Disjoint preset has P(A∩B) = 0, isDisjoint = true, isIndependent = false (negative dependence)", () => {
  const m = evaluateModel(paramsFromPreset("disjoint"));
  approx(m.pAB, 0, 1e-12);
  assert.equal(m.isDisjoint, true);
  assert.equal(m.isIndependent, false);
  assert.ok(m.indepDelta < -0.1, "disjoint events with positive marginals are negatively dependent");
  assert.ok(m.stepHeight < -0.5);
});

test("Simpson's paradox preset: A beats ¬A in BOTH strata yet loses in the aggregate", () => {
  const m = evaluateModel(paramsFromPreset("simpson"));
  const s = checkSimpson(m);
  assert.equal(s.isSimpson, true);
  assert.equal(s.directionC, 1, "A > ¬A in stratum C");
  assert.equal(s.directionNC, 1, "A > ¬A in stratum ¬C");
  assert.equal(s.directionAgg, -1, "A < ¬A in aggregate");
  approx(m.pB_given_A_C, 0.93, 1e-12);
  approx(m.pB_given_nA_C, 0.87, 1e-12);
  approx(m.pB_given_A_nC, 0.73, 1e-12);
  approx(m.pB_given_nA_nC, 0.69, 1e-12);
  approx(m.pB_given_A, 0.77, 1e-12);
  approx(m.pB_given_nA, 0.834, 1e-12);
  assert.ok(s.diffC > 0 && s.diffNC > 0 && s.diffAgg < 0);
});

test("Bernstein preset: pairwise independent on all 3 pairs, NOT mutually independent", () => {
  const m = evaluateModel(paramsFromPreset("bernstein"));
  approx(m.pA, 0.5, 1e-12);
  approx(m.pB, 0.5, 1e-12);
  approx(m.pC, 0.5, 1e-12);
  approx(m.pAB, 0.25, 1e-12);
  approx(m.pAC, 0.25, 1e-12);
  approx(m.pBC, 0.25, 1e-12);
  approx(m.pABC, 0, 1e-12);
  assert.equal(m.pairwiseIndep, true);
  assert.equal(m.mutualIndep, false);
  assert.equal(m.isPairwiseNotMutual, true);
  assert.equal(m.simpson.isSimpson, false);
});

test("Elastic block layout conserves total volume = 1 in Ω and every conditioned mode (2D & 3D, stratified & squashed)", () => {
  const totalVol = (blocks) => blocks.reduce((s, b) => s + (b.visible ? b.w * b.h * b.d : 0), 0);

  // 2D presets
  for (const id of ["bayes", "bayes1", "indep", "disjoint"]) {
    const m = evaluateModel(paramsFromPreset(id));
    for (const cond of ["omega", "givenA", "givenB"]) {
      const b0 = computeBlockLayout(m, cond, 0, 0);
      const b1 = computeBlockLayout(m, cond, 1, 0);
      approx(totalVol(b0), 1, 1e-9, `${id} ${cond} morphT=0`);
      approx(totalVol(b1), 1, 1e-9, `${id} ${cond} morphT=1`);
      // Check Bayes posterior width in givenB
      if (cond === "givenB") {
        const ab = b1.find((x) => x.key === "AB");
        approx(ab.w, m.pA_given_B, 1e-9, `${id} givenB AB width === P(A|B)`);
        if (m.pAB > 0) approx(ab.h, 1, 1e-9, `${id} givenB AB height === 1`);
      }
      // Check P(B|A) height in givenA
      if (cond === "givenA") {
        const ab = b1.find((x) => x.key === "AB");
        approx(ab.h, m.pB_given_A, 1e-9, `${id} givenA AB height === P(B|A)`);
        if (m.pAB > 0) approx(ab.w, 1, 1e-9, `${id} givenA AB width === 1`);
      }
    }
  }

  // 3D presets (both zSquash = 0 and zSquash = 1)
  for (const id of ["simpson", "bernstein"]) {
    const m = evaluateModel(paramsFromPreset(id));
    for (const sq of [0, 1]) {
      for (const cond of ["omega", "givenA", "givenB", "givenC", "givenNC"]) {
        const b0 = computeBlockLayout(m, cond, 0, sq);
        const b1 = computeBlockLayout(m, cond, 1, sq);
        approx(totalVol(b0), 1, 1e-9, `${id} ${cond} sq=${sq} morphT=0`);
        approx(totalVol(b1), 1, 1e-9, `${id} ${cond} sq=${sq} morphT=1`);
      }
    }
    // In squashed Ω, each cell's volume equals its exact probability
    const bSq = computeBlockLayout(m, "omega", 0, 1);
    for (const b of bSq) {
      approx(b.w * b.h * b.d, b.prob, 1e-9, `${id} squashed volume === prob for ${b.key}`);
    }
  }
});

test("Safe handling of degenerate zero-probability events (no NaN)", () => {
  const m = evaluateModel({ mode: "2d", pA: 0.5, pB_given_A: 0, pB_given_nA: 0 });
  assert.equal(Number.isFinite(m.pA_given_B), true);
  assert.equal(m.pA_given_B, 0);
  const blocks = computeBlockLayout(m, "givenB", 1, 0);
  for (const b of blocks) {
    assert.ok(Number.isFinite(b.x) && Number.isFinite(b.w) && Number.isFinite(b.h));
  }
});

test("generateParticles allocates exact N = 1000 deterministic particles conserving sums", () => {
  for (const p of PRESETS) {
    const m = evaluateModel(paramsFromPreset(p.id));
    const res1 = generateParticles(m, 1000, 42);
    const res2 = generateParticles(m, 1000, 42);

    assert.equal(res1.total, 1000);
    assert.equal(res1.particles.length, 1000, `${p.id} particle count`);
    assert.equal(res1.nAB + res1.nAnB + res1.nnAB + res1.nnAnB, 1000, `${p.id} 2x2 sum`);
    assert.equal(res1.nA, res1.nAB + res1.nAnB);
    assert.equal(res1.nB, res1.nAB + res1.nnAB);
    assert.equal(res1.bayesNum, res1.nAB);
    assert.equal(res1.bayesDen, res1.nB);

    // Determinismo esatto
    assert.deepEqual(res1.counts, res2.counts);
    assert.deepEqual(res1.particles[0], res2.particles[0]);
    assert.deepEqual(res1.particles[999], res2.particles[999]);

    // Coordinate locali sempre strettamente dentro (0, 1)
    for (const pt of res1.particles) {
      assert.ok(pt.u > 0 && pt.u < 1 && pt.v > 0 && pt.v < 1 && pt.w > 0 && pt.w < 1);
    }
  }

  // Verifica frequenze naturali esatte per Bayes 10%
  const bayesFreq = generateParticles(evaluateModel(paramsFromPreset("bayes")), 1000, 42);
  assert.equal(bayesFreq.nA, 100);
  assert.equal(bayesFreq.nAB, 90);
  assert.equal(bayesFreq.nAnB, 10);
  assert.equal(bayesFreq.nnAB, 90);
  assert.equal(bayesFreq.nnAnB, 810);
  assert.equal(bayesFreq.bayesNum, 90);
  assert.equal(bayesFreq.bayesDen, 180);
});

test("editParams updates 2D and 3D parameters cleanly", () => {
  const p2 = editParams(paramsFromPreset("bayes"), "pA", 0.35);
  approx(p2.pA, 0.35, 1e-12);
  const p3C = editParams(paramsFromPreset("simpson"), "pB_given_A", 0.5, "givenC");
  approx(p3C.pB_AC, 0.5, 1e-12);
  approx(p3C.pB_AnC, 0.73, 1e-12, "editing in givenC leaves stratum ¬C untouched");
  const p3Agg = editParams(paramsFromPreset("simpson"), "pC", 0.7);
  approx(p3Agg.pC, 0.7, 1e-12);
  assert.equal(getPreset("unknown").id, "bayes");
});
