// Klein Lab · model.js
// Continued fractions and Klein's picture: on the line y = α x drawn through the grid of integers, the convergents p/q are
// the corners (q, p) of two threads pulled tight against the nails, one below and one above.

export const NUMBERS = { phi: (1 + Math.sqrt(5)) / 2, sqrt2: Math.SQRT2, e: Math.E, pi: Math.PI, fifth: Math.log2(3 / 2) };

/** Partial quotients [a0; a1, …] of x > 0, until the double runs out of digits or x is reached exactly. */
export function quotients(x, n = 12) {
  const out = [];
  let r = x,
    q0 = 0,
    q1 = 1;
  for (let i = 0; i < n; i++) {
    const a = Math.floor(r + 1e-11);
    out.push(a);
    [q0, q1] = [q1, a * q1 + q0];
    const f = r - a;
    // what is left is rounding noise: stop instead of inventing digits
    if (f < 1e-9 * q1 || q1 > 1e6) break;
    r = 1 / f;
  }
  return out;
}

/** Corners (q, p) of the threads: v[-2] = (1, 0), v[-1] = (0, 1), v[n] = a[n] v[n−1] + v[n−2]. Returned from index −2. */
export function corners(cf) {
  const v = [[1, 0], [0, 1]];
  for (const a of cf) {
    const [m, n] = v.slice(-2);
    v.push([a * n[0] + m[0], a * n[1] + m[1]]);
  }
  return v;
}

/** The two threads: below the line start (1, 0) and the even convergents, above it (0, 1) and the odd ones. */
export function threads(cf) {
  const v = corners(cf);
  return { below: v.filter((_, i) => i % 2 === 0), above: v.filter((_, i) => i % 2 === 1) };
}

/** The integer points on the threads between two corners: v[n−2] + k v[n−1], 0 < k < a[n] (intermediate fractions). */
export function between(cf) {
  const v = corners(cf),
    out = [];
  cf.forEach((a, n) => {
    for (let k = 1; k < Math.min(a, 400); k++) out.push([v[n][0] + k * v[n + 1][0], v[n][1] + k * v[n + 1][1]]);
  });
  return out;
}

export const show = (cf) => `[${cf[0]}${cf.length > 1 ? "; " + cf.slice(1).join(", ") : ""}]`;

/** For each denominator q up to `top`, the nearest fraction p/q (only in lowest terms): { q, p, err } with err = |α − p/q|. */
export function denominators(x, top = 200) {
  const out = [],
    gcd = (a, b) => (b ? gcd(b, a % b) : a);
  for (let q = 1; q <= top; q++) {
    const p = Math.round(x * q);
    if (gcd(p, q) === 1) out.push({ q, p, err: Math.abs(x - p / q) });
  }
  return out;
}
/** A fraction with an error under 1/(2q²) can only be a convergent (Legendre). */
export const surely = ({ q, err }) => err < 1 / (2 * q * q);
