// Sequence Lab · expr.js
// Parser and evaluator for complex expressions in z, p (previous term), n, c, a (pure module, no DOM).
// Complex numbers are [re, im]. compile("z^2 + c") → { fn(ctx) → [re, im], names }.

export class ExprError extends Error {
  constructor(code, params = {}) {
    super(code);
    this.code = code;
    this.params = params;
  }
}

// ---------- complex arithmetic ----------
const add = (a, b) => [a[0] + b[0], a[1] + b[1]];
const sub = (a, b) => [a[0] - b[0], a[1] - b[1]];
const mul = (a, b) => [a[0] * b[0] - a[1] * b[1], a[0] * b[1] + a[1] * b[0]];
function div(a, b) {
  if (b[1] === 0) return [a[0] / b[0], a[1] / b[0]];
  if (Math.abs(b[0]) >= Math.abs(b[1])) {
    const r = b[1] / b[0],
      d = b[0] + b[1] * r;
    return [(a[0] + a[1] * r) / d, (a[1] - a[0] * r) / d];
  }
  const r = b[0] / b[1],
    d = b[0] * r + b[1];
  return [(a[0] * r + a[1]) / d, (a[1] * r - a[0]) / d];
}
const abs = (a) => Math.hypot(a[0], a[1]);
const exp = (a) => {
  const m = Math.exp(a[0]);
  return a[1] === 0 ? [m, 0] : [m * Math.cos(a[1]), m * Math.sin(a[1])];
};
const ln = (a) => [Math.log(abs(a)), Math.atan2(a[1], a[0])];
const sqrt = (a) => {
  if (a[1] === 0) return a[0] >= 0 ? [Math.sqrt(a[0]), 0] : [0, Math.sqrt(-a[0])];
  const m = abs(a),
    re = Math.sqrt((m + a[0]) / 2),
    im = Math.sqrt((m - a[0]) / 2);
  return [re, a[1] < 0 ? -im : im];
};
const sin = (a) => [Math.sin(a[0]) * Math.cosh(a[1]), Math.cos(a[0]) * Math.sinh(a[1])];
const cos = (a) => [Math.cos(a[0]) * Math.cosh(a[1]), -Math.sin(a[0]) * Math.sinh(a[1])];
const sinh = (a) => [Math.sinh(a[0]) * Math.cos(a[1]), Math.cosh(a[0]) * Math.sin(a[1])];
const cosh = (a) => [Math.cosh(a[0]) * Math.cos(a[1]), Math.sinh(a[0]) * Math.sin(a[1])];

function pow(a, b) {
  if (b[1] === 0) {
    const k = b[0];
    if (a[1] === 0 && (a[0] > 0 || Number.isInteger(k))) return [Math.pow(a[0], k), 0];
    if (Number.isInteger(k) && Math.abs(k) <= 4096) {
      let r = [1, 0],
        base = a,
        e = Math.abs(k);
      while (e > 0) {
        if (e & 1) r = mul(r, base);
        base = mul(base, base);
        e = Math.floor(e / 2);
      }
      return k < 0 ? div([1, 0], r) : r;
    }
  }
  if (a[0] === 0 && a[1] === 0) return b[0] > 0 ? [0, 0] : b[0] === 0 && b[1] === 0 ? [1, 0] : [NaN, NaN];
  return exp(mul(b, ln(a)));
}

const FACT = [1];
for (let k = 1; k <= 170; k++) FACT[k] = FACT[k - 1] * k;
function fact(a) {
  if (a[1] !== 0 || a[0] < 0 || !Number.isInteger(a[0])) return [NaN, NaN];
  return [a[0] > 170 ? Infinity : FACT[a[0]], 0];
}

const FUNCS = {
  exp,
  ln,
  log: ln,
  sin,
  cos,
  tan: (a) => div(sin(a), cos(a)),
  sinh,
  cosh,
  tanh: (a) => div(sinh(a), cosh(a)),
  sqrt,
  abs: (a) => [abs(a), 0],
  re: (a) => [a[0], 0],
  im: (a) => [a[1], 0],
  conj: (a) => [a[0], -a[1]],
  arg: (a) => [Math.atan2(a[1], a[0]), 0],
  fact,
};
const CONSTS = { i: [0, 1], pi: [Math.PI, 0], π: [Math.PI, 0], e: [Math.E, 0] };
const VARS = new Set(["n", "z", "p", "c", "a"]);
export const FUNCTION_NAMES = Object.keys(FUNCS);

// ---------- tokens ----------
function tokenize(src) {
  const s = String(src).replace(/[−–]/g, "-").replace(/[×·]/g, "*").replace(/[[{]/g, "(").replace(/[\]}]/g, ")");
  const out = [];
  let i = 0;
  while (i < s.length) {
    const ch = s[i];
    if (/\s/.test(ch)) {
      i++;
      continue;
    }
    let m;
    if ((m = /^(\d+([.,]\d+)?|[.,]\d+)(e[+-]?\d+)?/i.exec(s.slice(i)))) {
      out.push({ k: "num", v: Number(m[0].replace(",", ".")), pos: i });
      i += m[0].length;
    } else if ((m = /^[A-Za-zπ_][A-Za-z0-9π_]*/.exec(s.slice(i)))) {
      out.push({ k: "id", v: m[0], pos: i });
      i += m[0].length;
    } else if (s.startsWith("**", i)) {
      out.push({ k: "op", v: "^", pos: i });
      i += 2;
    } else if ("+-*/^()!".includes(ch)) {
      out.push({ k: "op", v: ch, pos: i });
      i++;
    } else throw new ExprError("char", { ch, pos: i + 1 });
  }
  return out;
}

// ---------- parser: builds closures (ctx) → complex ----------
export function compile(src) {
  const toks = tokenize(src);
  if (!toks.length) throw new ExprError("empty");
  const names = new Set();
  let p = 0;
  const peek = () => toks[p];
  const isOp = (v) => toks[p] && toks[p].k === "op" && toks[p].v === v;
  const expect = (v) => {
    if (!isOp(v)) throw new ExprError(toks[p] ? "expected" : "unexpectedEnd", { what: v, ch: toks[p]?.v });
    p++;
  };

  function expr() {
    let l = term();
    while (isOp("+") || isOp("-")) {
      const minus = toks[p++].v === "-",
        a = l,
        b = term();
      l = minus ? (ctx) => sub(a(ctx), b(ctx)) : (ctx) => add(a(ctx), b(ctx));
    }
    return l;
  }
  const startsOperand = () => {
    const t = peek();
    return t && (t.k === "num" || t.k === "id" || (t.k === "op" && t.v === "("));
  };
  function term() {
    let l = unary();
    for (;;) {
      if (isOp("*") || isOp("/")) {
        const slash = toks[p++].v === "/",
          a = l,
          b = unary();
        l = slash ? (ctx) => div(a(ctx), b(ctx)) : (ctx) => mul(a(ctx), b(ctx));
      } else if (startsOperand()) {
        const a = l,
          b = unary();
        l = (ctx) => mul(a(ctx), b(ctx));
      } else return l;
    }
  }
  function unary() {
    if (isOp("-")) {
      p++;
      const a = unary();
      return (ctx) => [-a(ctx)[0], -a(ctx)[1]];
    }
    if (isOp("+")) {
      p++;
      return unary();
    }
    return power();
  }
  function power() {
    const base = postfix();
    if (isOp("^")) {
      p++;
      const a = base,
        b = unary();
      return (ctx) => pow(a(ctx), b(ctx));
    }
    return base;
  }
  function postfix() {
    let a = atom();
    while (isOp("!")) {
      p++;
      const f = a;
      a = (ctx) => fact(f(ctx));
    }
    return a;
  }
  function atom() {
    const t = peek();
    if (!t) throw new ExprError("unexpectedEnd");
    if (t.k === "num") {
      p++;
      const v = [t.v, 0];
      return () => v;
    }
    if (t.k === "id") {
      p++;
      const name = t.v;
      const low = name.toLowerCase();
      if (FUNCS[low] && !VARS.has(name)) {
        if (!isOp("(")) throw new ExprError("needParens", { name });
        p++;
        const arg = expr();
        expect(")");
        const f = FUNCS[low];
        return (ctx) => f(arg(ctx));
      }
      if (VARS.has(name)) {
        names.add(name);
        if (name === "n") return (ctx) => [ctx.n, 0];
        if (name === "z") return (ctx) => ctx.z;
        if (name === "p") return (ctx) => ctx.p;
        if (name === "c") return (ctx) => ctx.c;
        return (ctx) => ctx.a;
      }
      if (CONSTS[name] || CONSTS[low]) {
        const v = CONSTS[name] || CONSTS[low];
        return () => v;
      }
      throw new ExprError("unknown", { name });
    }
    if (isOp("(")) {
      p++;
      const a = expr();
      expect(")");
      return a;
    }
    throw new ExprError("unexpected", { ch: t.v, pos: t.pos + 1 });
  }

  const root = expr();
  if (p < toks.length) throw new ExprError("unexpected", { ch: toks[p].v, pos: toks[p].pos + 1 });
  return {
    names,
    fn(ctx) {
      return root(ctx);
    },
  };
}
