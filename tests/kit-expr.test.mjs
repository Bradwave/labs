// tests/kit-expr.test.mjs: kit/expr.js, formulas typed by the user
import { test } from "node:test";
import assert from "node:assert/strict";
import { compile, EXPR_STRINGS } from "../kit/expr.js";
const at = (s, x = 2, more = {}) => compile(s, ["x"]).f({ x, ...more });
const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-12, `${a} ≠ ${b}`);

test("written as in class", () => {
  near(at("2x"), 4);
  near(at("3(x+1)"), 9);
  near(at("(x+1)(x-1)"), 3);
  near(at("x²/2"), 2);
  near(at("-x^2"), -4);
  near(at("2^-1"), 0.5);
  near(at("2^3^2"), 512);
  near(at("1/2x"), 1); // (1/2) x, read from the left
  near(at("x − 0,5"), 1.5);
  near(at("|x - 5| + 1"), 4);
  near(at("2|x|"), 4);
  near(at("√(x+2)"), 2);
  near(at("√x"), Math.SQRT2);
  near(at("2 sin 30°"), 1);
  near(at("x cos(x°)"), 2 * Math.cos(Math.PI / 90));
});
test("functions without brackets take the product that follows", () => {
  near(at("sin 2x"), Math.sin(4));
  near(at("sin x + 1"), Math.sin(2) + 1);
  near(at("sin²x"), Math.sin(2) ** 2);
  near(at("x sin x"), 2 * Math.sin(2));
  near(at("sin(x) cos(x)"), Math.sin(2) * Math.cos(2));
  near(at("2 cos πx"), 2);
  near(at("sin(x)/x"), Math.sin(2) / 2);
  near(at("e^x"), Math.exp(2));
  near(at("max(x; 3)"), 3);
  near(at("atan2(1; x)"), Math.atan2(1, 2));
  near(at("sin +x"), Math.sin(2));
  near(at("sin^-1(x)"), 1 / Math.sin(2));
});
test("odd roots of negative numbers", () => near(at("x^(1/3)", -8), -2));
test("parameters, in the order they appear", () => {
  const e = compile("A cos(w t) + v t", ["t"]);
  assert.deepEqual(e.names, ["A", "w", "v"]);
  near(e.f({ t: 0, A: 3, w: 1, v: 9 }), 3);
});
test("errors have a code and a position, and a message in both languages", () => {
  for (const [s, code] of [["", "empty"], ["2 $ 3", "char"], ["1 +", "end"], ["(x", "close"], ["max(1)", "arg"], ["x)", "extra"], ["2..3", "extra"], ["* 3", "extra"], ["(".repeat(200) + "x" + ")".repeat(200), "extra"]]) {
    let e = null;
    try { compile(s); } catch (q) { e = q; }
    assert.ok(e, s);
    if (s !== "2..3") assert.equal(e.code, code, s);
    assert.ok(Number.isFinite(e.at) && EXPR_STRINGS.it[`ex.${e.code}`] && EXPR_STRINGS.en[`ex.${e.code}`], s);
  }
});
test("nothing from the page can be reached", () => {
  for (const s of ["constructor", "x.constructor", "alert(1)", "`x`", "x[0]"]) {
    try {
      const v = compile(s, ["x"]).f({ x: 1 });
      assert.ok(typeof v === "number", s);
    } catch (e) {
      assert.ok(e.code, s);
    }
  }
});
