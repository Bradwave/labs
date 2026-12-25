// Dynagraph · model.js
// A function seen as a rule that moves points: x on one axis, f(x) on the axis below. Pure functions, tested.

/** Slope of the map at x: how much it stretches there (negative: it also flips). */
export function stretch(f, x, h = 1e-4) {
  const d = (f(x + h) - f(x - h)) / (2 * h);
  return Number.isFinite(d) ? d : NaN;
}

/** If f is a straight line a x + b: { a, b }, else null. */
export function linear(f) {
  const xs = [-3.1, -1.3, 0, 0.7, 2.9],
    b = f(0),
    a = f(1) - b;
  return Number.isFinite(a) && Number.isFinite(b) && xs.every((x) => Math.abs(f(x) - (a * x + b)) < 1e-6 * (1 + Math.abs(b))) ? { a: +a.toFixed(6), b: +b.toFixed(6) } : null;
}

/**
 * Where all the segments (x, 1) → (a x + b, 0) of a line meet: { x, y } with y = 1 on the input axis and 0 on the
 * output axis (outside 0…1 the segments must be prolonged); null when a = 1 and they are parallel.
 */
export function focus({ a, b }) {
  if (Math.abs(a - 1) < 1e-9) return null;
  return { x: b / (1 - a), y: -a / (1 - a) };
}

/** x with f(x) = x in [lo, hi], by sign changes and bisection. */
export function fixedPoints(f, lo = -20, hi = 20, n = 800) {
  const g = (x) => f(x) - x,
    out = [];
  let a = lo,
    ga = g(a);
  for (let i = 1; i <= n; i++) {
    const b = lo + ((hi - lo) * i) / n,
      gb = g(b);
    if (ga === 0) out.push(a);
    else if (ga * gb < 0 && Math.abs(ga - gb) < 50) {
      let [p, q, gp] = [a, b, ga];
      for (let k = 0; k < 60; k++) {
        const m = (p + q) / 2,
          gm = g(m);
        if (gm * gp > 0) [p, gp] = [m, gm];
        else q = m;
      }
      if (Math.abs(g(p)) < 1e-6) out.push(+p.toFixed(6) || 0);
    }
    [a, ga] = [b, gb];
  }
  return Math.abs(ga) < 1e-12 ? [...out, a] : out;
}

// ---------- the hidden function: guess it from how it moves the points
/** A formula to guess. Level 0: a shift or a stretch; 1: lines and |x|; 2: curves. */
export function mystery(level, random = Math.random) {
  const one = (list) => list[Math.floor(random() * list.length)],
    shift = (b) => (b ? ` ${b < 0 ? "-" : "+"} ${Math.abs(b)}` : ""),
    b = one([-4, -3, -2, -1, 1, 2, 3, 4]);
  if (level === 0) return one([`x${shift(b)}`, one(["2x", "3x", "x/2", "-x"])]);
  if (level === 1) return one([`${one(["2x", "-x", "x/2", "3x", "-2x"])}${shift(b)}`, `|x|${shift(b)}`, `|x${shift(b)}|`]);
  return one([`x²${shift(-Math.abs(b))}`, `x²/2${shift(b)}`, `${Math.abs(b)}/x`, `-x²${shift(b)}`, `2|x|${shift(-Math.abs(b))}`, "x³/4", `(x${shift(one([-2, -1, 1, 2]))})²`]);
}
/** Where two functions differ first, trying easy numbers before the others; null if they always agree. */
export function differ(f, g) {
  const xs = [0, 1, 2, -1, -2, 3, -3, 0.5, -0.5, 5, -5, 1.7, -1.3, 7.3, -6.1];
  for (const x of xs) {
    const [a, b] = [f(x), g(x)];
    if (Number.isFinite(a) !== Number.isFinite(b) || (Number.isFinite(a) && Math.abs(a - b) > 1e-6 * (1 + Math.abs(a)))) return x;
  }
  return null;
}
/** x, f(x), f(f(x)), …: n + 1 numbers, fewer if one of them doesn't exist or runs away. */
export function repeat(f, x, n = 12) {
  const out = [x];
  for (let i = 0; i < n; i++) {
    x = f(x);
    if (!Number.isFinite(x) || Math.abs(x) > 1e9) break;
    out.push(x);
  }
  return out;
}
