// Sequence Lab · app.test.mjs
// Unit tests for expr.js, sequence.js, mapfield.js, field.js and strings.js.
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { compile, ExprError } from "../js/expr.js";
import { computeSequence, detectBehavior, PRESETS, encodeState, decodeState, toCSV } from "../js/sequence.js";
import { MapField } from "../js/mapfield.js";
import { Field, maxSide } from "../js/field.js";
import STRINGS from "../js/strings.js";

const near = (a, b, eps = 1e-9) => assert.ok(Math.abs(a - b) <= eps, `expected ${a} ≈ ${b}`);

describe("expr.js", () => {
  it("evaluates quadratic recurrence z^2 + c", () => {
    const { fn, names } = compile("z^2 + c");
    assert.deepEqual([...names].sort(), ["c", "z"]);
    const [re, im] = fn({ n: 0, z: [1, 2], p: [0, 0], c: [-0.5, 0.25], a: [1, 0] });
    // (1+2i)^2 = -3 + 4i; + (-0.5 + 0.25i) = -3.5 + 4.25i
    near(re, -3.5);
    near(im, 4.25);
  });

  it("supports parameters a, c, previous term p, and implicit multiplication", () => {
    const { fn, names } = compile("2a*z + p + c");
    assert.deepEqual([...names].sort(), ["a", "c", "p", "z"]);
    const [re, im] = fn({ n: 1, z: [1, 0], p: [0, 1], c: [0.5, 0], a: [0, 1] });
    // 2 * i * 1 + i + 0.5 = 0.5 + 3i
    near(re, 0.5);
    near(im, 3);
  });

  it("rejects unknown identifiers with ExprError", () => {
    assert.throws(() => compile("z + foo"), (e) => e instanceof ExprError && e.code === "unknown");
  });
});

describe("sequence.js", () => {
  it("detects Mandelbrot period-2 cycle at c = -1", () => {
    const { fn } = compile("z^2 + c");
    const seq = computeSequence(fn, { mode: "recurrence", nMax: 20, z0: [0, 0], c: [-1, 0], escapeR: 2 });
    assert.equal(seq.escapedAt, null);
    near(seq.zRe[0], 0);
    near(seq.zRe[1], -1);
    near(seq.zRe[2], 0);
    const beh = detectBehavior(seq, 20, 2);
    assert.equal(beh?.kind, "cycle");
    assert.equal(beh?.period, 2);
  });

  it("detects escape for c = 1", () => {
    const { fn } = compile("z^2 + c");
    const seq = computeSequence(fn, { mode: "recurrence", nMax: 20, z0: [0, 0], c: [1, 0], escapeR: 2 });
    // z0=0, z1=1, z2=2, z3=5 (> 2)
    assert.equal(seq.escapedAt, 3);
    const beh = detectBehavior(seq, 5, 2);
    assert.equal(beh?.kind, "escaped");
    assert.equal(beh?.at, 3);
  });

  it("detects fixed-point convergence for Heron's method", () => {
    const { fn } = compile("(z + c/z)/2");
    const seq = computeSequence(fn, { mode: "recurrence", nMax: 20, z0: [1, 0], c: [2, 0], escapeR: 0 });
    const beh = detectBehavior(seq, 15, 0);
    assert.equal(beh?.kind, "limit");
    near(beh.value[0], Math.SQRT2, 1e-6);
    near(beh.value[1], 0, 1e-6);
  });

  it("computes explicit sequences like (1 + c/n)^n", () => {
    const { fn } = compile("(1 + c/n)^n");
    const seq = computeSequence(fn, { mode: "explicit", n0: 1, nMax: 200, c: [1, 0], escapeR: 0 });
    assert.equal(seq.count, 200);
    near(seq.zRe[199], Math.pow(1 + 1 / 200, 200), 1e-9);
  });

  it("all presets compile and compute cleanly", () => {
    for (const p of PRESETS) {
      const { fn, names } = compile(p.expr);
      const seq = computeSequence(fn, { mode: p.mode, n0: p.n0, nMax: p.nMax, z0: p.z0, c: p.c, a: p.a, escapeR: p.escapeR, hasP: names.has("p") });
      assert.ok(seq.count >= 2, `preset ${p.id} produced ${seq.count} terms`);
    }
  });

  it("round-trips URL hash state and exports CSV", () => {
    const state = { mode: "recurrence", expr: "z^2 + c", n0: 0, nMax: 60, z0: [0.1, -0.2], c: [-0.5, 0.5], a: [1, 0], escapeR: 2, sweep: "z0", N: 30, fc: [0, 0], fr: 1.5 };
    const dec = decodeState(encodeState(state));
    assert.equal(dec.expr, state.expr);
    assert.deepEqual(dec.z0, state.z0);
    assert.deepEqual(dec.c, state.c);
    assert.equal(dec.sweep, "z0");
    assert.equal(dec.N, 30);

    const { fn } = compile("z^2 + c");
    const seq = computeSequence(fn, { mode: "recurrence", nMax: 3, z0: [0, 0], c: [0.5, 0], escapeR: 2 });
    const csvIt = toCSV(seq, "it", 2);
    assert.ok(csvIt.includes(";"));
    assert.ok(csvIt.includes("0,5"));
  });
});

describe("mapfield.js & field.js", () => {
  it("classifies Mandelbrot interior (c=0) vs exterior (c=2) in MapField", () => {
    const { fn } = compile("z^2 + c");
    const mf = new MapField();
    // 3x1 grid at x = 0, 1, 2 (cx=1, dx=1)
    mf.configure(fn, { mode: "recurrence", sweep: "c", n0: 0, escapeR: 2, z0: [0, 0], c: [0, 0], a: [1, 0] }, { cols: 3, rows: 1, cx: 1, cy: 0, dx: 1 }, "test1");
    assert.equal(mf.advance(20, 1000), true);
    assert.equal(mf.esc[0], -1); // c = 0 stays bounded
    assert.ok(mf.esc[1] >= 0); // c = 1 escapes
    assert.ok(mf.esc[2] >= 0); // c = 2 escapes
  });

  it("computes grid orbits in Field", () => {
    const { fn } = compile("z^2 + c");
    const f = new Field();
    f.configure(fn, { mode: "recurrence", sweep: "c", n0: 0, escapeR: 2, z0: [0, 0], c: [0, 0], a: [1, 0] }, { side: 3, cx: 0, cy: 0, r: 1, len: 10 }, "test2");
    assert.equal(f.advance(9, 1000), true);
    assert.equal(f.isBounded(4, 9), true); // centre c = 0 is bounded
    assert.ok(maxSide(100) <= 21);
  });
});

describe("strings.js", () => {
  it("has identical keys in Italian and English", () => {
    assert.deepEqual(Object.keys(STRINGS.it).sort(), Object.keys(STRINGS.en).sort());
  });
});
