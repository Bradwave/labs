// Julia Lab · model.js
// z → z^d + c. The Mandelbrot set holds the c for which z = 0 stays bounded; the Julia set of c holds the starting points
// that stay bounded. Pure functions, tested by tests/model.test.mjs; the pictures are in render.js.

/** (x + iy)^d + c, d a positive integer. */
export function next([x, y], [a, b], d = 2) {
  let u = x,
    v = y;
  for (let i = 1; i < d; i++) [u, v] = [u * x - v * y, u * y + v * x];
  return [u + a, v + b];
}

/** The orbit from z: at most n + 1 points, ending with the first one outside the escape radius. */
export function orbit(z, c, d = 2, n = 60) {
  const out = [z];
  const R = escapeRadius(c);
  for (let i = 0; i < n && Math.hypot(...out.at(-1)) <= R; i++) out.push(next(out.at(-1), c, d));
  return out;
}
export const escapeRadius = (c) => Math.max(2, Math.hypot(...c));

/** Steps before |z| > R, or −1 if it stays inside for n steps. */
export function escape(z, c, d = 2, n = 200) {
  const R = escapeRadius(c);
  for (let i = 0; i <= n; i++) {
    if (Math.hypot(...z) > R) return i;
    z = next(z, c, d);
  }
  return -1;
}

/** Length of the cycle the critical orbit (z = 0) settles on: 1, 2, 3, …; 0 if it escapes, null if none shows up. */
export function period(c, d = 2, max = 64) {
  let z = [0, 0];
  for (let i = 0; i < 3000; i++) {
    z = next(z, c, d);
    if (Math.hypot(...z) > 4) return 0;
  }
  const w = z;
  for (let p = 1; p <= max; p++) {
    z = next(z, c, d);
    if (Math.hypot(z[0] - w[0], z[1] - w[1]) < 1e-6) return p;
  }
  return null;
}

/** Points of the path mode: c runs around the main cardioid, just outside it by the factor k. */
export function cardioid(t, k = 1.02) {
  const r = k / 2,
    q = (k * k) / 4;
  return [r * Math.cos(t) - q * Math.cos(2 * t), r * Math.sin(t) - q * Math.sin(2 * t)];
}

/** For c real and the critical orbit: where it settles, `keep` values after `skip` steps (empty if it escapes). */
export function settles(c, d = 2, skip = 300, keep = 90) {
  let x = 0;
  const out = [];
  for (let i = 0; i < skip + keep; i++) {
    x = x ** d + c;
    if (Math.abs(x) > 4) return [];
    if (i >= skip) out.push(x);
  }
  return out;
}
