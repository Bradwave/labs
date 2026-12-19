// Motus 1D Lab · tests/model.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { compileExpr, pretty } from "../js/parser.js";
import { compileSections, buildEqModel, freeFallModel } from "../js/model.js";
import { riemann, intervalStats } from "../js/analysis.js";
import STRINGS from "../js/strings.js";

test("motus1d parser: compiles algebraic and trig expressions with implicit multiplication", () => {
  const c = compileExpr("2t^2 + 3t - 1");
  assert.equal(c.err, null);
  assert.equal(c.fn({ t: 2 }), 13);
  const p = compileExpr("A sin(w t)");
  assert.equal(p.err, null);
  assert.ok(p.vars.includes("A") && p.vars.includes("w"));
  assert.ok(Math.abs(p.fn({ t: Math.PI / 2, A: 3, w: 1 }) - 3) < 1e-9);
  assert.ok(pretty("2*t").length > 0);
});

test("motus1d model: uniform acceleration s(t) = s0 + v0*t + 0.5*a*t^2 and Riemann/intervalStats", () => {
  const secs = [{ kind: "u", f: "", end: "4", s0: { inh: false, e: "1" }, v0: { inh: false, e: "2" }, a: "3", blend: false }];
  const comp = compileSections(secs, {});
  assert.equal(comp.ok, true);
  const M = buildEqModel(comp, Object.create(null), { blendW: 0.4 });
  assert.equal(M.ok, true);
  // At t = 4: s = 1 + 2*4 + 0.5*3*16 = 33, v = 2 + 3*4 = 14, a = 3
  assert.ok(Math.abs(M.S(4) - 33) < 1e-6);
  assert.ok(Math.abs(M.V(4) - 14) < 1e-6);
  assert.ok(Math.abs(M.A(4) - 3) < 1e-6);

  const st = intervalStats(M, 0, 4);
  assert.ok(Math.abs(st.ds - 32) < 1e-4);
  assert.ok(Math.abs(st.intV - 32) < 1e-3);
  assert.ok(Math.abs(st.dv - 12) < 1e-4);
  const r = riemann(M.V, 0, 4, 20, "trap");
  assert.ok(Math.abs(r.sum - 32) < 1e-2);
});

test("motus1d model: free fall bounces cleanly off floor y = 0", () => {
  const M = freeFallModel({ on: true, w0: 5, v0: 0, g: 9.81, floor: true, e: 0.7, T: 4 });
  assert.ok(M && M.ok && M.T > 0);
  assert.ok(M.S(0) >= 4.99);
  for (let t = 0; t <= M.T; t += 0.1) {
    assert.ok(M.S(t) >= -1e-3, `free-fall ball should stay above floor at t=${t}`);
  }
});

test("motus1d strings: IT and EN have identical non-empty keys", () => {
  const it = Object.keys(STRINGS.it).sort();
  const en = Object.keys(STRINGS.en).sort();
  assert.deepEqual(it, en);
  for (const k of it) {
    assert.ok(STRINGS.it[k].length > 0, `empty it.${k}`);
    assert.ok(STRINGS.en[k].length > 0, `empty en.${k}`);
  }
});
