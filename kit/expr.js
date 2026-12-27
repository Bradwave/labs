// lab-kit · expr.js (Kit 1.3)
// Formulas typed by the user, turned into functions without eval: compile("a sin(2t) + 1", ["t"]) gives { f, names, tree }.
// f({ t: 1, a: 2 }) is the value; names are the other letters used (parameters), in the order they appear.
// Written as in class: 2x, 3(x+1), sin 2x, sin²x, |x|, √x, x², 30°, decimal comma or point (in max(1; 2) arguments are split by ;).
// Errors are thrown as Error objects with .code ("empty" "char" "number" "end" "close" "arg" "extra") and .at (position).

const F1 = {
  sin: Math.sin, cos: Math.cos, tan: Math.tan, asin: Math.asin, acos: Math.acos, atan: Math.atan, arcsin: Math.asin, arccos: Math.acos, arctan: Math.atan,
  sinh: Math.sinh, cosh: Math.cosh, tanh: Math.tanh, exp: Math.exp, ln: Math.log, log: Math.log10, sqrt: Math.sqrt, cbrt: Math.cbrt,
  abs: Math.abs, sign: Math.sign, floor: Math.floor, ceil: Math.ceil, round: Math.round,
};
const F2 = { min: Math.min, max: Math.max, atan2: Math.atan2, mod: (a, b) => a - b * Math.floor(a / b) };
const CONST = { pi: Math.PI, π: Math.PI, tau: 2 * Math.PI, τ: 2 * Math.PI, e: Math.E };
const WORDS = [...Object.keys(F1), ...Object.keys(F2), "pi", "tau"].sort((a, b) => b.length - a.length);
const SUP = { "⁰": 0, "¹": 1, "²": 2, "³": 3, "⁴": 4, "⁵": 5, "⁶": 6, "⁷": 7, "⁸": 8, "⁹": 9 };

function fail(code, at) {
  throw Object.assign(new Error(code), { code, at });
}

function tokens(src) {
  const s = String(src).replace(/[−–—]/g, "-").replace(/[×·]/g, "*").replace(/[÷:]/g, "/").replace(/√/g, "sqrt ").replace(/\*\*/g, "^");
  const out = [];
  for (let i = 0; i < s.length; ) {
    const c = s[i];
    if (/\s/.test(c)) i++;
    else if (/[\d.]/.test(c)) {
      const m = s.slice(i).match(/^(\d+([.,]\d+)?|\.\d+)/);
      if (!m) fail("number", i);
      out.push({ k: "num", v: parseFloat(m[0].replace(",", ".")), at: i });
      i += m[0].length;
    } else if (c in SUP) {
      let v = 0;
      const at = i;
      while (s[i] in SUP) v = v * 10 + SUP[s[i++]];
      out.push({ k: "^", at }, { k: "num", v, at });
    } else if (/[a-zA-Zα-ωΑ-Ω]/.test(c)) {
      const rest = s.slice(i),
        w = WORDS.find((q) => rest.toLowerCase().startsWith(q));
      if (w) out.push(w in CONST ? { k: "num", v: CONST[w], at: i } : { k: "fn", v: w, at: i });
      else if (c in CONST) out.push({ k: "num", v: CONST[c], at: i });
      else out.push({ k: "name", v: c, at: i });
      i += w ? w.length : 1;
    } else if ("+-*/^();|°".includes(c)) out.push({ k: c, at: i++ });
    else fail("char", i);
  }
  return out;
}

export function compile(src, vars = ["x"]) {
  const ts = tokens(src);
  if (!ts.length) fail("empty", 0);
  let i = 0,
    bars = 0;
  const names = [];
  const peek = () => ts[i]?.k,
    end = () => String(src).length;
  const eat = (k) => (peek() === k ? ts[i++] : null);
  const need = (k, code) => eat(k) || fail(code, ts[i]?.at ?? end());
  // a factor may follow without a sign: 2x, 3(x + 1), x sin x
  const starts = () => ["num", "name", "fn", "("].includes(peek()) || (peek() === "|" && !bars);

  function sum() {
    let a = product();
    for (;;) {
      if (eat("+")) a = bin("+", a, product());
      else if (eat("-")) a = bin("-", a, product());
      else return a;
    }
  }
  function product() {
    let a = unary();
    for (;;) {
      if (eat("*")) a = bin("*", a, unary());
      else if (eat("/")) a = bin("/", a, unary());
      else if (starts()) a = bin("*", a, power());
      else return a;
    }
  }
  let depth = 0;
  function guard(fn) {
    if (++depth > 128) fail("extra", ts[i]?.at ?? end());
    try {
      return fn();
    } finally {
      depth--;
    }
  }
  function unary() {
    if (eat("-")) return guard(() => ({ op: "neg", a: unary() }));
    if (eat("+")) return guard(unary);
    return power();
  }
  function power() {
    let a = atom();
    if (eat("°")) a = bin("*", a, { op: "num", v: Math.PI / 180 });
    return eat("^") ? bin("^", a, unary()) : a;
  }
  // sin 2x is sin(2x): without brackets the argument is the product that follows, up to the next sign or function
  function bare() {
    let a = peek() === "-" || peek() === "+" ? unary() : power();
    while (["num", "name"].includes(peek()) || (peek() === "(" && ts[i - 1]?.k === "num")) a = bin("*", a, power());
    return a;
  }
  function atom() {
    const t = ts[i];
    if (!t) fail("end", end());
    if (eat("num")) return { op: "num", v: t.v };
    if (eat("name")) {
      if (!vars.includes(t.v) && !names.includes(t.v)) names.push(t.v);
      return { op: "var", v: t.v };
    }
    if (eat("(")) {
      return guard(() => {
        const was = bars;
        bars = 0;
        const a = sum();
        bars = was;
        need(")", "close");
        return a;
      });
    }
    if (eat("|")) {
      return guard(() => {
        bars++;
        const a = sum();
        bars--;
        need("|", "close");
        return { op: "fn", v: "abs", a };
      });
    }
    if (eat("fn")) {
      return guard(() => {
        const two = t.v in F2;
        let up = null;
        if (!two && eat("^")) up = eat("-") ? { op: "neg", a: atom() } : (eat("+"), atom()); // sin²x, sin^-1(x)
        let a, b;
        if (eat("(")) {
          a = sum();
          if (two) {
            need(";", "arg");
            b = sum();
          }
          need(")", "close");
        } else if (two) fail("arg", t.at);
        else a = bare();
        const f = two ? { op: "fn2", v: t.v, a, b } : { op: "fn", v: t.v, a };
        return up ? bin("^", f, up) : f;
      });
    }
    return fail("extra", t.at);
  }
  const tree = sum();
  if (i < ts.length) fail("extra", ts[i].at);
  const go = build(tree);
  return { f: go, names, tree };
}
const bin = (op, a, b) => ({ op, a, b });

function build(n) {
  if (n.op === "num") {
    const fn = () => n.v;
    fn._c = true;
    fn._v = n.v;
    return fn;
  }
  if (n.op === "var") return (s) => s[n.v] ?? NaN;
  const a = build(n.a);
  const fold = (v) => {
    const fn = () => v;
    fn._c = true;
    fn._v = v;
    return fn;
  };
  if (n.op === "neg") return a._c ? fold(-a._v) : (s) => -a(s);
  if (n.op === "fn") {
    const f = F1[n.v];
    return a._c ? fold(f(a._v)) : (s) => f(a(s));
  }
  const b = build(n.b);
  switch (n.op) {
    case "+": return a._c && b._c ? fold(a._v + b._v) : (s) => a(s) + b(s);
    case "-": return a._c && b._c ? fold(a._v - b._v) : (s) => a(s) - b(s);
    case "*": return a._c && b._c ? fold(a._v * b._v) : (s) => a(s) * b(s);
    case "/": return a._c && b._c ? fold(a._v / b._v) : (s) => a(s) / b(s);
    case "^": return a._c && b._c ? fold(power(a._v, b._v)) : (s) => power(a(s), b(s));
    default: {
      const f = F2[n.v];
      return a._c && b._c ? fold(f(a._v, b._v)) : (s) => f(a(s), b(s));
    }
  }
}
// odd roots of negative numbers are real: (−8)^(1/3) = −2
function power(x, y) {
  if (x < 0 && !Number.isInteger(y)) {
    const q = 1 / y;
    if (Math.abs(q - Math.round(q)) < 1e-9 && Math.round(q) % 2) return -Math.pow(-x, y);
  }
  return Math.pow(x, y);
}

export const EXPR_STRINGS = {
  it: { "ex.empty": "Scrivi una formula", "ex.char": "Questo simbolo non si può usare", "ex.number": "Numero scritto male", "ex.end": "La formula è incompleta", "ex.close": "Manca una parentesi", "ex.arg": "Servono due valori, separati da ;", "ex.extra": "Qui c'è qualcosa di troppo" },
  en: { "ex.empty": "Write a formula", "ex.char": "This symbol can't be used", "ex.number": "Badly written number", "ex.end": "The formula is incomplete", "ex.close": "A bracket is missing", "ex.arg": "Two values are needed, separated by ;", "ex.extra": "There is something extra here" },
};
