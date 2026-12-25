// Lattice Lab · model.js
// Linear Diophantine equations a x + b y = c: gcd, Euclid's algorithm with its steps, one solution and all the others.

/** Euclid's algorithm on |a|, |b|: rows { a, b, q, r } with a = q b + r, until r = 0. */
export function euclid(a, b) {
  let m = Math.max(Math.abs(a), Math.abs(b)),
    n = Math.min(Math.abs(a), Math.abs(b));
  const rows = [];
  while (n) {
    rows.push({ a: m, b: n, q: Math.floor(m / n), r: m % n });
    [m, n] = [n, m % n];
  }
  return { gcd: m, rows };
}

/** [g, x, y] with a x + b y = g = gcd(a, b) ≥ 0 (Bézout). */
export function bezout(a, b) {
  let [r0, r1, x0, x1, y0, y1] = [a, b, 1, 0, 0, 1];
  while (r1) {
    const q = Math.trunc(r0 / r1);
    [r0, r1, x0, x1, y0, y1] = [r1, r0 - q * r1, x1, x0 - q * x1, y1, y0 - q * y1];
  }
  return r0 < 0 ? [-r0, -x0, -y0] : [r0, x0 || 0, y0 || 0];
}

/**
 * Integer solutions of a x + b y = c: { kind: "none" | "all" | "line", g, p, v }. On a line, every solution is p + k v,
 * k an integer; p is the solution nearest to the origin.
 */
export function solve(a, b, c) {
  if (!a && !b) return { kind: c ? "none" : "all", g: 0 };
  const [g, x, y] = bezout(a, b);
  if (c % g) return { kind: "none", g };
  const v = [b / g || 0, -a / g || 0];
  let p = [(x * c) / g, (y * c) / g];
  const k = -Math.round((p[0] * v[0] + p[1] * v[1]) / (v[0] ** 2 + v[1] ** 2));
  p = [p[0] + k * v[0] || 0, p[1] + k * v[1] || 0];
  return { kind: "line", g, p, v };
}

/** The solutions with |x|, |y| inside the box, in order along the line. */
export function solutionsIn({ kind, p, v }, { x0, x1, y0, y1 }, max = 400) {
  if (kind !== "line") return [];
  const size = Math.max(Math.abs(x0), Math.abs(x1), Math.abs(y0), Math.abs(y1)) + Math.hypot(...p),
    n = Math.min(max, Math.ceil(size / Math.max(Math.abs(v[0]), Math.abs(v[1])))),
    out = [];
  for (let k = -n; k <= n; k++) {
    const x = p[0] + k * v[0],
      y = p[1] + k * v[1];
    if (x >= x0 && x <= x1 && y >= y0 && y <= y1) out.push([x, y, k]);
  }
  return out;
}

const sup = (n) => String(n).replace("-", "−");
/** "3x − 5y = 1", with 1x written x and missing terms left out. */
export function equation(a, b, c) {
  const term = (k, s) => (Math.abs(k) === 1 ? "" : Math.abs(k)) + s;
  let out = "";
  if (a) out = (a < 0 ? "−" : "") + term(a, "x");
  if (b) out += out ? (b < 0 ? " − " : " + ") + term(b, "y") : (b < 0 ? "−" : "") + term(b, "y");
  return `${out || "0"} = ${sup(c)}`;
}

// ---------- only x, y ≥ 0: paying the sum c with coins of a and b
/** The solutions with x ≥ 0 and y ≥ 0 when a and b are positive (then they are finitely many), by growing x; null otherwise. */
export function natural(a, b, c) {
  if (a < 1 || b < 1) return null;
  const out = [];
  for (let x = 0; a * x <= c; x++) if ((c - a * x) % b === 0) out.push([x, (c - a * x) / b]);
  return out;
}
/** The largest sum that can't be paid with coins of a and b: a b − a − b when they have no common factor (Sylvester), else null. */
export const largestImpossible = (a, b) => (a > 0 && b > 0 && bezout(a, b)[0] === 1 ? a * b - a - b : null);
/** Euclid's algorithm as a drawing: the squares that fill a rectangle m × n (m ≥ n), each { x, y, s, step }. */
export function squares(a, b, most = 400) {
  const out = [];
  let x = 0,
    y = 0,
    across = true;
  euclid(a, b).rows.forEach(({ b: s, q }, step) => {
    for (let i = 0; i < q && out.length < most; i++) {
      out.push({ x, y, s, step });
      across ? (x += s) : (y += s);
    }
    across = !across;
  });
  return out;
}
