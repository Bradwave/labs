// Parabola Lab · model.js
// One parabola, three ways to write it: a x² + b x + c, a (x − h)² + k, a (x − r₁)(x − r₂). Focus and directrix, and the
// targets of the game. No page here: tested by tests/model.test.mjs.
const tidy = (v) => Math.round(v * 1e6) / 1e6 || 0;

export function facts({ a, b, c }) {
  const h = tidy(-b / (2 * a)),
    k = tidy(c - (b * b) / (4 * a)),
    delta = tidy(b * b - 4 * a * c),
    s = delta >= 0 ? Math.sqrt(delta) / (2 * Math.abs(a)) : null;
  return { h, k, delta, roots: s === null ? [] : s === 0 ? [h] : [tidy(h - s), tidy(h + s)], focus: [h, tidy(k + 1 / (4 * a))], directrix: tidy(k - 1 / (4 * a)) };
}
export const fromVertex = (a, h, k) => ({ a, b: tidy(-2 * a * h), c: tidy(a * h * h + k) });
export const fromRoots = (a, r1, r2) => ({ a, b: tidy(-a * (r1 + r2)), c: tidy(a * r1 * r2) });
export const value = ({ a, b, c }, x) => (a * x + b) * x + c;

// ---- how it is written; num formats a number without its sign
const signed = (v, num, first) => (first ? (v < 0 ? "−" : "") : v < 0 ? " − " : " + ") + num(Math.abs(v));
const lead = (a, num) => (a === 1 ? "" : a === -1 ? "−" : (a < 0 ? "−" : "") + num(Math.abs(a)));
export function standard({ a, b, c }, num = String) {
  let out = `${lead(a, num)}x²`;
  if (b) out += (b < 0 ? " − " : " + ") + (Math.abs(b) === 1 ? "" : num(Math.abs(b))) + "x";
  if (c) out += signed(c, num);
  return out;
}
export function vertexForm(p, num = String) {
  const { h, k } = facts(p);
  return `${lead(p.a, num)}${h ? `(x${signed(-h, num)})` : "x"}²${k ? signed(k, num) : ""}`;
}
export function factored(p, num = String) {
  const { roots } = facts(p);
  if (!roots.length) return null;
  const f = (r) => (r ? `(x${signed(-r, num)})` : "x");
  if (roots.length === 1) return `${lead(p.a, num)}${f(roots[0])}²`;
  const [r, s] = roots[1] === 0 ? [0, roots[0]] : roots; // x first: x(x + 3), not (x + 3)x
  return lead(p.a, num) + f(r) + f(s);
}

/** A target of the game with whole-number vertex; level 0: a = ±1, 1: also ±2 and ±1/2, 2: the vertex on half units too. */
export function target(level, random = Math.random) {
  const pick = (list) => list[Math.floor(random() * list.length)];
  const a = pick(level ? [1, -1, 2, -2, 0.5, -0.5] : [1, -1]);
  const s = level > 1 ? 2 : 1;
  const h = (Math.floor(random() * (6 * s + 1)) - 3 * s) / s,
    k = (Math.floor(random() * (6 * s + 1)) - 3 * s) / s;
  return fromVertex(a, h, k);
}
export const same = (p, q) => ["a", "b", "c"].every((u) => Math.abs(p[u] - q[u]) < 1e-3);
