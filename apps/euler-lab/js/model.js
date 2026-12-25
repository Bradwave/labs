// Euler Lab · model.js
// e^z two ways: the series 1 + z + z²/2! + …, and the limit (1 + z/n)^n. Points of the plane are [x, y].
export const mul = ([a, b], [c, d]) => [a * c - b * d, a * d + b * c];
export const exp = ([x, y]) => [Math.exp(x) * Math.cos(y), Math.exp(x) * Math.sin(y)];

/** Partial sums of the series, from 0: n + 1 points for n terms (0, 1, 1 + z, …). */
export function series(z, n) {
  const out = [[0, 0]];
  let term = [1, 0];
  for (let k = 0; k < n; k++) {
    const p = out[k];
    out.push([p[0] + term[0], p[1] + term[1]]);
    term = mul(term, [z[0] / (k + 1), z[1] / (k + 1)]);
  }
  return out;
}
/** The powers 1, w, w², …, wⁿ of w = 1 + z/n. */
export function limit(z, n) {
  const w = [1 + z[0] / n, z[1] / n],
    out = [[1, 0]];
  for (let k = 0; k < n; k++) out.push(mul(out[k], w));
  return out;
}
export const gap = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1]);
