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
