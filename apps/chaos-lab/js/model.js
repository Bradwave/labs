// Chaos Lab · model.js
// The chaos game: from a point, jump a fraction r of the way to a vertex picked at random; repeat. Rules can forbid some
// vertices depending on the ones just used. No page and no canvas here: tested by tests/model.test.mjs.

/** Vertices of a regular polygon in the unit circle, one on top (or a flat side, for even n), then midpoints and centre. */
export function vertices(n, { mid = false, centre = false } = {}) {
  const v = [];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * 2 * Math.PI + (n % 2 ? Math.PI / 2 : Math.PI / n);
    v.push([Math.cos(a), Math.sin(a)]);
  }
  if (mid) for (let i = 0; i < n; i++) v.push([(v[i][0] + v[(i + 1) % n][0]) / 2, (v[i][1] + v[(i + 1) % n][1]) / 2]);
  if (centre) v.push([0, 0]);
  return v;
}

export const RULES = ["free", "norepeat", "gap", "double"];
/**
 * May vertex i come after the history h (h[0] is the last one used)?
 * norepeat: never the same twice running · gap: never the one d places away, either side · double: the same, but only
 * after a vertex came up twice running.
 */
export function allowed(rule, i, h, n, d) {
  if (rule === "free" || !h.length) return true;
  if (rule === "norepeat") return i !== h[0];
  const away = Math.abs(i - h[0]) % n;
  const isGap = away === d % n || n - away === d % n || (d % n === 0 && away === 0);
  if (rule === "gap") return !isGap;
  return !(h.length > 1 && h[0] === h[1] && isGap);
}

export function pick(rule, h, n, d, random = Math.random) {
  const ok = [];
  for (let i = 0; i < n; i++) if (allowed(rule, i, h, n, d)) ok.push(i);
  return ok.length ? ok[Math.floor(random() * ok.length)] : Math.floor(random() * n);
}

export const jump = (p, v, r) => [p[0] + (v[0] - p[0]) * r, p[1] + (v[1] - p[1]) * r];

/** Similarity dimension of the free game: n copies, each scaled by 1 − r (when they don't overlap; never more than 2). */
export const dimension = (n, r) => Math.min(2, Math.log(n) / -Math.log(1 - r));

/**
 * Box counting: the square [−1.25, 1.25]² is cut into 2^k × 2^k boxes, k = 1…most, and those holding a point are counted.
 * xy: x₀, y₀, x₁, y₁…; n points. Returns [{ k, full }]; NaN points are skipped.
 */
export function boxes(xy, n, most = 9) {
  const top = 1 << most;
  let grid = new Uint8Array(top * top);
  for (let i = 0; i < n; i++) {
    const a = Math.floor(((xy[2 * i] + 1.25) / 2.5) * top),
      b = Math.floor(((xy[2 * i + 1] + 1.25) / 2.5) * top);
    if (a >= 0 && b >= 0 && a < top && b < top) grid[b * top + a] = 1;
  }
  const out = [];
  for (let k = most, s = top; k >= 1; k--, s >>= 1) {
    let full = 0;
    for (let i = 0; i < s * s; i++) full += grid[i];
    out.unshift({ k, full });
    // four boxes into one: the coarser grid
    const next = new Uint8Array((s * s) / 4);
    for (let y = 0; y < s; y++) for (let x = 0; x < s; x++) if (grid[y * s + x]) next[(y >> 1) * (s >> 1) + (x >> 1)] = 1;
    grid = next;
  }
  return out;
}
/**
 * The dimension from the counts: slope of log₂(full) against k. Left out: the two coarsest grids, and those so fine that the
 * n points are too few to fill their boxes. null when fewer than three are left.
 */
export function measured(counts, n) {
  const ok = counts.filter((c) => c.k > 2 && c.full > 0 && c.full * 12 < n);
  if (ok.length < 3) return null;
  const mx = ok.reduce((s, c) => s + c.k, 0) / ok.length,
    ys = ok.map((c) => Math.log2(c.full)),
    my = ys.reduce((a, b) => a + b, 0) / ok.length,
    slope = ok.reduce((s, c, i) => s + (c.k - mx) * (ys[i] - my), 0) / ok.reduce((s, c) => s + (c.k - mx) ** 2, 0);
  return { slope, at: (k) => my + slope * (k - mx), from: ok[0].k, to: ok.at(-1).k };
}
