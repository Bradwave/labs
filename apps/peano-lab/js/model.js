// Peano Lab · model.js
// Curves grown by rewriting: a word of moves, where at every order each letter is replaced by its rule. F and G draw a
// step, + and − turn. The points are scaled into the unit square (or the width 1) so that orders can be compared.

export const CURVES = {
  hilbert: { axiom: "A", rules: { A: "+BF-AFA-FB+", B: "-AF+BFB+FA-" }, turn: 90, max: 7, cells: 4, dim: 2 },
  peano: { axiom: "X", rules: { X: "XFYFX+F+YFXFY-F-XFYFX", Y: "YFXFY-F-XFYFX+F+YFXFY" }, turn: 90, max: 4, cells: 9, dim: 2 },
  moore: { axiom: "LFL+F+LFL", rules: { L: "-RF+LFL+FR-", R: "+LF-RFR-FL+" }, turn: 90, max: 6, cells: 4, dim: 2, closed: true },
  dragon: { axiom: "FX", rules: { X: "X+YF+", Y: "-FX-Y" }, turn: 90, max: 14, dim: 2 },
  gosper: { axiom: "F", rules: { F: "F-G--G+F++FF+G-", G: "+F-GG--G-F++F+G" }, turn: 60, max: 5, dim: 2 },
  koch: { axiom: "F", rules: { F: "F+F--F+F" }, turn: 60, max: 7, dim: Math.log(4) / Math.log(3) },
};

function word({ axiom, rules }, n) {
  let w = axiom;
  for (let i = 0; i < n; i++) w = w.replace(/[A-Z]/g, (c) => rules[c] || c);
  return w;
}
/**
 * The curve at order n: { pts: [[x, y], …], steps, length } with the drawing in 0…1. Curves that visit cells start at the
 * centre of the first one; orders of Moore start from its first closed loop.
 */
export function curve(kind, n) {
  const c = CURVES[kind],
    w = word(c, kind === "moore" ? n - 1 : n);
  let x = 0,
    y = 0,
    a = 0;
  const pts = [[0, 0]];
  for (const ch of w) {
    if (ch === "F" || ch === "G") {
      x += Math.cos((a * Math.PI) / 180);
      y += Math.sin((a * Math.PI) / 180);
      pts.push([x, y]);
    } else if (ch === "+") a += c.turn;
    else if (ch === "-") a -= c.turn;
  }
  const xs = pts.map((p) => p[0]),
    ys = pts.map((p) => p[1]);
  const lo = [Math.min(...spread(xs)), Math.min(...spread(ys))],
    hi = [Math.max(...spread(xs, 1)), Math.max(...spread(ys, 1))];
  const pad = c.cells ? 0.5 : 0; // half a cell around the centres
  const size = Math.max(hi[0] - lo[0], hi[1] - lo[1]) + 2 * pad;
  const step = 1 / size,
    ox = (1 - (hi[0] - lo[0]) * step) / 2,
    oy = (1 - (hi[1] - lo[1]) * step) / 2;
  const out = pts.map(([u, v]) => [(u - lo[0]) * step + ox, (v - lo[1]) * step + oy]);
  if (c.closed) out.push(out[0]);
  // the copies of a Koch curve lose a third each time, the squares stay the same: the length tells them apart
  return { pts: out, steps: out.length - 1, step, length: (out.length - 1) * step };
}
// Math.min(...array) overflows the stack on long curves: reduce to a short list first
function spread(list, max = 0) {
  let m = list[0];
  for (const v of list) m = max ? Math.max(m, v) : Math.min(m, v);
  return [m];
}

/** Row by row, back and forth: the ordinary way to visit the same cells, to compare with. */
export function snake(side) {
  const pts = [];
  for (let j = 0; j < side; j++) for (let i = 0; i < side; i++) pts.push([((j % 2 ? side - 1 - i : i) + 0.5) / side, (j + 0.5) / side]);
  return pts;
}

/** The point at a fraction s of the way along. */
export function pointAt(pts, s) {
  const u = Math.max(0, Math.min(1, s)) * (pts.length - 1),
    i = Math.min(pts.length - 2, Math.floor(u)),
    f = u - i;
  return [pts[i][0] + f * (pts[i + 1][0] - pts[i][0]), pts[i][1] + f * (pts[i + 1][1] - pts[i][1])];
}
/** The fraction of the way along of the vertex nearest to (x, y). */
export function nearest(pts, x, y) {
  let best = 0,
    d = Infinity;
  pts.forEach(([u, v], i) => {
    const e = (u - x) ** 2 + (v - y) ** 2;
    if (e < d) [best, d] = [i, e];
  });
  return best / (pts.length - 1);
}
/** Widest distance between two points of the piece from s to s + w: small when neighbours in time are neighbours in space. */
export function reach(pts, s, w) {
  const a = Math.floor(s * (pts.length - 1)),
    b = Math.min(pts.length - 1, Math.ceil((s + w) * (pts.length - 1)));
  let x0 = 9, x1 = -9, y0 = 9, y1 = -9;
  for (let i = a; i <= b; i++) {
    x0 = Math.min(x0, pts[i][0]);
    x1 = Math.max(x1, pts[i][0]);
    y0 = Math.min(y0, pts[i][1]);
    y1 = Math.max(y1, pts[i][1]);
  }
  return Math.hypot(x1 - x0, y1 - y0);
}

/** Mean distance between two points a fraction w of the way apart, over `n` starting points. */
export function apart(pts, w, n = 240) {
  let sum = 0;
  for (let i = 0; i < n; i++) {
    const s = ((i + 0.5) / n) * (1 - w),
      [a, b] = [pointAt(pts, s), pointAt(pts, s + w)];
    sum += Math.hypot(a[0] - b[0], a[1] - b[1]);
  }
  return sum / n;
}
/**
 * How the distance grows with the way in between: { list: [[log₁₀ w, log₁₀ distance]], slope } for w from a few steps to a
 * tenth of the way. On a curve of dimension D the distance goes like w^(1/D). null if the curve has too few steps.
 */
export function nearness(pts) {
  const lo = Math.log10(3 / (pts.length - 1)),
    hi = -1;
  if (hi - lo < 0.6) return null;
  const list = Array.from({ length: 16 }, (_, i) => lo + ((hi - lo) * i) / 15).map((u) => [u, Math.log10(apart(pts, 10 ** u))]),
    mx = list.reduce((s, p) => s + p[0], 0) / 16,
    my = list.reduce((s, p) => s + p[1], 0) / 16;
  const slope = list.reduce((s, p) => s + (p[0] - mx) * (p[1] - my), 0) / list.reduce((s, p) => s + (p[0] - mx) ** 2, 0);
  return { list, slope, at: (u) => my + slope * (u - mx) };
}
