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
  const cx = c[0],
    cy = c[1],
    r0 = Math.sqrt(cx * cx + cy * cy),
    R = r0 > 2 ? r0 : 2,
    R2 = R * R;
  let zx = z[0],
    zy = z[1];
  if (d === 2) {
    for (let i = 0; i <= n; i++) {
      const x2 = zx * zx,
        y2 = zy * zy;
      if (x2 + y2 > R2) return i;
      zy = 2 * zx * zy + cy;
      zx = x2 - y2 + cx;
    }
    return -1;
  }
  for (let i = 0; i <= n; i++) {
    if (zx * zx + zy * zy > R2) return i;
    let u = zx,
      v = zy;
    for (let j = 1; j < d; j++) {
      const nu = u * zx - v * zy;
      v = u * zy + v * zx;
      u = nu;
    }
    zx = u + cx;
    zy = v + cy;
  }
  return -1;
}

/** Length of the cycle the critical orbit (z = 0) settles on: 1, 2, 3, …; 0 if it escapes, null if none shows up. */
export function period(c, d = 2, max = 64) {
  const cx = c[0],
    cy = c[1];
  if (d === 2) {
    // analytic main cardioid and period-2 bulb early-outs
    const xm = cx - 0.25,
      y2 = cy * cy,
      q = xm * xm + y2;
    if (q * (q + xm) < 0.25 * y2 - 1e-12) return 1;
    const x1 = cx + 1;
    if (x1 * x1 + y2 < 0.0625 - 1e-12) return 2;
  }
  let zx = 0,
    zy = 0,
    done = 0;
  const stages = [128, 512, 3000];
  for (let si = 0; si < stages.length; si++) {
    const target = stages[si];
    if (d === 2) {
      while (done < target) {
        const x2 = zx * zx,
          y2 = zy * zy;
        zy = 2 * zx * zy + cy;
        zx = x2 - y2 + cx;
        if (zx * zx + zy * zy > 16) return 0;
        done++;
      }
    } else {
      while (done < target) {
        let u = zx,
          v = zy;
        for (let j = 1; j < d; j++) {
          const nu = u * zx - v * zy;
          v = u * zy + v * zx;
          u = nu;
        }
        zx = u + cx;
        zy = v + cy;
        if (zx * zx + zy * zy > 16) return 0;
        done++;
      }
    }
    const wx = zx,
      wy = zy,
      tol2 = si < 2 ? 1e-14 : 1e-12;
    for (let p = 1; p <= max; p++) {
      if (d === 2) {
        const x2 = zx * zx,
          y2 = zy * zy;
        zy = 2 * zx * zy + cy;
        zx = x2 - y2 + cx;
      } else {
        let u = zx,
          v = zy;
        for (let j = 1; j < d; j++) {
          const nu = u * zx - v * zy;
          v = u * zy + v * zx;
          u = nu;
        }
        zx = u + cx;
        zy = v + cy;
      }
      done++;
      if (zx * zx + zy * zy > 16) return 0;
      const dx = zx - wx,
        dy = zy - wy;
      if (dx * dx + dy * dy < tol2) return p;
    }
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
