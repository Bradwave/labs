// Limit Lab XR · tests/limit.test.mjs
// Suite di test per il modulo matematico puro js/limit.js. Esecuzione: node --test tests/
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  PRESETS,
  EPS_MIN,
  EPS_MAX,
  MAX_DELTA,
  getPreset,
  evalPreset,
  trueLimitOf,
  computeWallEps,
  computeDeltaMax,
  evaluateCorridor,
  hasEscape,
  findEscapes,
  computeReach,
  nextChallengeEps,
} from "../js/limit.js";

const approx = (a, b, tol = 1e-6) => assert.ok(Math.abs(a - b) <= tol, `expected ${a} ≈ ${b} (tol ${tol})`);

test("all 8 presets exist with valid metadata and IT/EN names", () => {
  const ids = PRESETS.map((p) => p.id);
  assert.deepEqual(ids, ["linear", "square", "removable", "jump", "hyperbola", "osc", "damped", "exp"]);
  for (const p of PRESETS) {
    assert.ok(p.name.it && p.name.en, `${p.id} names`);
    assert.ok(p.formula, `${p.id} formula`);
    assert.ok(Array.isArray(p.domain) && p.domain[0] < p.domain[1], `${p.id} domain`);
    assert.ok(p.defaultEps > 0 && p.defaultDelta > 0, `${p.id} defaults`);
    assert.equal(getPreset(p.id), p);
  }
});

test("linear f(x) = 2x - 1: exact deltaMax = eps / 2 and wrong-L rejection", () => {
  approx(evalPreset("linear", 1), 1);
  approx(evalPreset("linear", 2.5), 4);
  approx(computeDeltaMax("linear", 1, 1, 0.6), 0.3);
  approx(computeDeltaMax("linear", 1, 1, 0.1), 0.05);

  // Dentro il corridoio vince, fuori scappa
  const win = evaluateCorridor("linear", 1, 1, 0.6, 0.25);
  assert.equal(win.ok, true);
  assert.equal(win.reason, "trapped");
  assert.equal(win.escapePoints.length, 0);

  const wide = evaluateCorridor("linear", 1, 1, 0.6, 0.45);
  assert.equal(wide.ok, false);
  assert.equal(wide.reason, "too_wide");
  assert.ok(wide.escapePoints.length > 0);

  // Candidato L sbagliato (L = 1.5, limite vero = 1): muro a eps = 0.5
  approx(computeWallEps("linear", 1, 1.5), 0.5);
  assert.equal(computeDeltaMax("linear", 1, 1.5, 0.5), 0);
  assert.equal(computeDeltaMax("linear", 1, 1.5, 0.3), 0);
  const wrong = evaluateCorridor("linear", 1, 1.5, 0.3, 0.01);
  assert.equal(wrong.ok, false);
  assert.equal(wrong.reason, "wrong_L");
  approx(computeDeltaMax("linear", 1, 1.5, 0.9), 0.2);
});

test("square f(x) = x²: asymmetric non-linear sensitivity when moving x0", () => {
  const eps = 0.5;
  const d1 = computeDeltaMax("square", 1.0, 1.0, eps);
  const d2 = computeDeltaMax("square", 1.5, 2.25, eps);
  approx(d1, Math.sqrt(1 + eps) - 1);
  approx(d2, Math.sqrt(2.25 + eps) - 1.5);
  assert.ok(d2 < d1, "moving x0 further right forces smaller delta for same eps");

  // Caso x0 = 0, L = 0: deltaMax = sqrt(eps)
  approx(computeDeltaMax("square", 0, 0, 0.25), 0.5);

  const resOk = evaluateCorridor("square", 1.2, 1.44, 0.5, d2);
  assert.equal(resOk.ok, true);
  const resFail = evaluateCorridor("square", 1.2, 1.44, 0.5, 0.4);
  assert.equal(resFail.ok, false);
  assert.equal(resFail.reason, "too_wide");
});

test("removable hole (x²-1)/(x-1): punctuated neighborhood ignores f(x0) = c completely", () => {
  // f(1) = 0.5, ma lim_{x->1} f(x) = 2
  approx(evalPreset("removable", 1, 0.5), 0.5);
  approx(evalPreset("removable", 1, -5.0), -5.0);
  approx(evalPreset("removable", 1.2, 0.5), 2.2);
  assert.equal(trueLimitOf("removable", 1), 2);

  // Anche con c = -5 (molto fuori dalla fascia [1.8, 2.2]), il limite L = 2 riesce!
  for (const c of [-5, 0.5, 2, 10]) {
    approx(computeDeltaMax("removable", 1, 2, 0.2, c), 0.2);
    const res = evaluateCorridor("removable", 1, 2, 0.2, 0.15, c);
    assert.equal(res.ok, true, `should trap regardless of holeVal=${c}`);
    assert.equal(res.reason, "trapped");
    assert.equal(res.escapePoints.length, 0);
  }

  // Ma se qualcuno sceglie L = f(1) = 0.5 invece del limite 2, per eps <= 1.5 fallisce!
  const wrongAtDot = evaluateCorridor("removable", 1, 0.5, 0.4, 0.01, 0.5);
  assert.equal(wrongAtDot.ok, false);
  assert.equal(wrongAtDot.reason, "wrong_L");
  assert.equal(wrongAtDot.deltaMax, 0);
});

test("jump discontinuity: impossibility wall at eps = Delta / 2 = 0.6", () => {
  assert.equal(trueLimitOf("jump", 0), null);
  approx(computeWallEps("jump", 0, 0), 0.6);

  // Sopra 0.6 qualsiasi delta vince
  approx(computeDeltaMax("jump", 0, 0, 0.65), MAX_DELTA);
  const above = evaluateCorridor("jump", 0, 0, 0.85, 0.6);
  assert.equal(above.ok, true);
  assert.equal(above.reason, "trapped");

  // A 0.6 e sotto 0.6 nessun delta > 0 vince (anche delta = 1e-6)
  assert.equal(computeDeltaMax("jump", 0, 0, 0.6), 0);
  assert.equal(computeDeltaMax("jump", 0, 0, 0.3), 0);
  const atWall = evaluateCorridor("jump", 0, 0, 0.6, 1e-6);
  assert.equal(atWall.ok, false);
  assert.equal(atWall.reason, "no_limit_jump");
  assert.ok(atWall.escapePoints.length >= 2);

  // Spostare L alza il muro a 0.6 + |L|
  approx(computeWallEps("jump", 0, 0.3), 0.9);
  assert.equal(computeDeltaMax("jump", 0, 0.3, 0.85), 0);
  approx(computeDeltaMax("jump", 0, 0.3, 0.95), MAX_DELTA);
});

test("hyperbola 1/x: shrinks dramatically near pole and catches pole escape", () => {
  const d07 = computeDeltaMax("hyperbola", 0.7, 1 / 0.7, 0.5);
  const d04 = computeDeltaMax("hyperbola", 0.4, 1 / 0.4, 0.5);
  approx(d07, 0.7 - 1 / (1 / 0.7 + 0.5));
  approx(d04, 0.4 - 1 / (1 / 0.4 + 0.5));
  assert.ok(d04 < d07 * 0.5, "deltaMax shrinks sharply closer to pole");
  assert.ok(d07 < 0.7, "deltaMax stays strictly before pole");

  // Se delta >= x0 il corridoio include il polo: deve scappare con maxErr = Infinity
  const poleRes = evaluateCorridor("hyperbola", 0.7, 1 / 0.7, 0.5, 0.8);
  assert.equal(poleRes.ok, false);
  assert.equal(poleRes.maxErr, Infinity);
  assert.ok(poleRes.escapePoints.length > 0);
});

test("oscillation sin(2/x): analytic detection catches escape at eps <= 1 even for delta = 1e-6", () => {
  assert.equal(trueLimitOf("osc", 0), null);
  approx(computeWallEps("osc", 0, 0), 1);

  // Sopra 1: sin(2/x) ∈ [-1, 1] è intrappolato per qualsiasi delta
  approx(computeDeltaMax("osc", 0, 0, 1.25), MAX_DELTA);
  assert.equal(hasEscape("osc", 0, 0, 1.25, 0.5), false);

  // A 1 e sotto 1: IMPOSSIBILE anche con delta microscopico 1e-6!
  assert.equal(computeDeltaMax("osc", 0, 0, 1.0), 0);
  assert.equal(computeDeltaMax("osc", 0, 0, 0.5), 0);

  const tiny = evaluateCorridor("osc", 0, 0, 0.8, 1e-6);
  assert.equal(tiny.ok, false);
  assert.equal(tiny.reason, "no_limit_osc");
  assert.equal(tiny.deltaMax, 0);
  assert.ok(tiny.escapePoints.length > 0, "must synthesize exact escape peaks inside 1e-6");
  for (const pt of tiny.escapePoints) {
    assert.ok(Math.abs(pt.x) > 0 && Math.abs(pt.x) < 1e-6, `peak x=${pt.x} inside (-1e-6, 1e-6)`);
    assert.ok(Math.abs(Math.sin(2 / pt.x) - pt.y) < 1e-4, "peak really attains ±1");
  }
});

test("exp f(x) = e^x - 1: exact asymmetric upper exit", () => {
  const x0 = 0.5;
  const L = Math.exp(x0) - 1;
  const eps = 0.5;
  const expected = Math.log(1 + L + eps) - x0;
  approx(computeDeltaMax("exp", x0, L, eps), expected);
  assert.equal(hasEscape("exp", x0, L, eps, expected * 0.9), false);
  assert.equal(hasEscape("exp", x0, L, eps, expected * 1.15), true);
});

test("damped x·sin(2/x): the limit exists though it oscillates; δ_max is the first exit, checked by brute force", () => {
  assert.equal(computeWallEps("damped", 0, 0), 0);
  for (const eps of [1.2, 0.6, 0.3, 0.1, 0.03, 0.01, 0.002]) {
    const d = computeDeltaMax("damped", 0, 0, eps);
    assert.ok(d >= Math.min(MAX_DELTA, eps) - 1e-9, `|x sin| ≤ |x|, so δ = ε always works (ε ${eps}, δ ${d})`);
    if (d >= MAX_DELTA) continue;
    let first = null;
    for (let i = 0; i <= 400000 && first === null; i++) {
      const u = 2 / (eps * 0.99) - (i / 400000) * (2 / (eps * 0.99) - 2 / MAX_DELTA);
      if (Math.abs((2 * Math.sin(u)) / u) >= eps) first = 2 / u;
    }
    approx(d, first, first * 2e-3);
    assert.equal(evaluateCorridor("damped", 0, 0, eps, d * 0.999).ok, true);
    const out = evaluateCorridor("damped", 0, 0, eps, Math.min(MAX_DELTA, d * 1.2));
    assert.equal(out.ok, false);
    for (const e of out.escapePoints) assert.ok(Math.abs(e.y) >= eps - 1e-9 && Math.abs(e.x) < d * 1.2 + 1e-9);
  }
});

test("computeReach: the smaller side is δ_max; the two sides differ where f bends; a jump has one-sided limits", () => {
  for (const p of PRESETS)
    for (const eps of [0.003, 0.05, 0.3, 0.7, 1.1, 1.5]) {
      const r = computeReach(p, p.x0, p.defaultL, eps, p.defaultHoleVal);
      approx(Math.min(r.left, r.right), computeDeltaMax(p, p.x0, p.defaultL, eps, p.defaultHoleVal), 1e-9);
    }
  const sq = computeReach("square", 1.2, 1.44, 0.5);
  assert.ok(sq.right < sq.left, "x² climbs faster on the right");
  const right = computeReach("jump", 0, 0.6, 0.2);
  assert.equal(right.left, 0);
  assert.equal(right.right, MAX_DELTA);
});

test("δ_max never decreases as ε grows", () => {
  for (const p of PRESETS) {
    let last = -1;
    for (let i = 0; i < 80; i++) {
      const d = computeDeltaMax(p, p.x0, p.defaultL, EPS_MIN + ((EPS_MAX - EPS_MIN) * i) / 79, p.defaultHoleVal);
      assert.ok(d >= last - 1e-9, p.id);
      last = d;
    }
  }
});

test("nextChallengeEps halves cleanly and drops below impossibility wall", () => {
  approx(nextChallengeEps(0.8, 0), 0.4);
  approx(nextChallengeEps(EPS_MIN * 1.5, 0), EPS_MIN);
  // Con muro a 0.6 e eps = 1.2, metà sarebbe 0.6 (sul muro): scende sotto il muro!
  const drop = nextChallengeEps(1.2, 0.6);
  assert.ok(drop < 0.6 && drop >= EPS_MIN, `expected drop below wall 0.6, got ${drop}`);
  // Con muro a 1.0 e eps = 1.25, metà è 0.625 (già ben sotto il muro)
  approx(nextChallengeEps(1.25, 1.0), 0.625);
});

test("findEscapes returns empty array when trapped and non-empty when breached", () => {
  assert.deepEqual(findEscapes("linear", 1, 1, 0.6, 0.2), []);
  assert.ok(findEscapes("linear", 1, 1, 0.6, 0.5).length > 0);
});
