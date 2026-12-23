// Epicycle Lab · curve.js
// Curves as lists of points { x, y } (sheet units, origin at the centre, y up): the lazy brush, closing, sampling,
// erasing, moving. Pure, no DOM.
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

// ---------- lazy brush ----------
// The brush is pulled by the pointer on a string of length radius: it moves only when the string is taut, by a share
// `follow` (0…1, per 1/60 s) of what is missing.
export function pull(brush, pointer, radius, follow, dt = 1 / 60) {
  const d = dist(brush, pointer);
  if (d <= radius || d === 0) return brush;
  const k = (1 - radius / d) * (1 - Math.pow(1 - Math.min(follow, 0.9999), dt * 60));
  return { x: brush.x + (pointer.x - brush.x) * k, y: brush.y + (pointer.y - brush.y) * k };
}

// ---------- closing ----------
// A Fourier series is periodic, so the pen has to go back to the start: the gap is filled with points on a straight
// line, as far apart as the others are on average. A closed curve comes back unchanged.
export function close(pts) {
  const n = pts.length;
  if (n < 3) return pts;
  let sum = 0;
  for (let i = 1; i < n; i++) sum += dist(pts[i], pts[i - 1]);
  const mean = sum / (n - 1),
    a = pts[n - 1],
    b = pts[0];
  if (!mean) return pts;
  const extra = Math.min(2000, Math.round(dist(a, b) / mean) - 1);
  if (extra < 1) return pts;
  const out = pts.slice();
  for (let i = 1; i <= extra; i++) {
    const f = i / (extra + 1);
    out.push({ x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f });
  }
  return out;
}

// n points at regular intervals of index, the first and the last included
export function sample(pts, n) {
  const M = pts.length;
  if (n >= M) return pts.slice();
  if (n < 1) return [];
  if (n === 1) return [pts[0]];
  return Array.from({ length: n }, (_, i) => pts[Math.round((i * (M - 1)) / (n - 1))]);
}

// ---------- editing ----------
// The eraser eats a curve from its two ends only, so what is left is still one stroke. Returns the same array when
// nothing was touched.
export function eraseEnds(pts, at, radius) {
  let a = 0,
    b = pts.length;
  while (a < b && dist(pts[a], at) <= radius) a++;
  while (b > a && dist(pts[b - 1], at) <= radius) b--;
  return a === 0 && b === pts.length ? pts : pts.slice(a, b);
}
export function bounds(pts) {
  if (!pts.length) return null;
  let x0 = Infinity,
    y0 = Infinity,
    x1 = -Infinity,
    y1 = -Infinity;
  for (const p of pts) {
    if (p.x < x0) x0 = p.x;
    if (p.x > x1) x1 = p.x;
    if (p.y < y0) y0 = p.y;
    if (p.y > y1) y1 = p.y;
  }
  return { x0, y0, x1, y1 };
}
export const move = (pts, dx, dy) => pts.map((p) => ({ x: p.x + dx, y: p.y + dy }));
// stretch by sx, sy keeping the point (ox, oy) where it is
export const stretch = (pts, ox, oy, sx, sy) => pts.map((p) => ({ x: ox + (p.x - ox) * sx, y: oy + (p.y - oy) * sy }));
export function distanceTo(pts, at) {
  let best = pts.length === 1 ? dist(pts[0], at) : Infinity;
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1],
      b = pts[i],
      dx = b.x - a.x,
      dy = b.y - a.y,
      l2 = dx * dx + dy * dy;
    const f = l2 ? Math.max(0, Math.min(1, ((at.x - a.x) * dx + (at.y - a.y) * dy) / l2)) : 0;
    best = Math.min(best, Math.hypot(a.x + f * dx - at.x, a.y + f * dy - at.y));
  }
  return best;
}

// ---------- outlines from a file ----------
// cut wherever two points in a row are further apart than `gap`
export function splitJumps(pts, gap) {
  const out = [];
  let piece = [];
  for (const p of pts) {
    if (piece.length && dist(piece[piece.length - 1], p) > gap) {
      out.push(piece);
      piece = [];
    }
    piece.push(p);
  }
  out.push(piece);
  return out.filter((q) => q.length > 2);
}
// all the strokes together, centred on the origin and as large as a w × h box allows
export function fitTo(strokes, w, h) {
  const b = bounds(strokes.flat());
  if (!b) return [];
  const k = Math.min(w / Math.max(1e-9, b.x1 - b.x0), h / Math.max(1e-9, b.y1 - b.y0)),
    cx = (b.x0 + b.x1) / 2,
    cy = (b.y0 + b.y1) / 2;
  return strokes.map((q) => q.map((p) => ({ x: (p.x - cx) * k, y: (p.y - cy) * k })));
}

// ---------- ready-made drawings ----------
// "x,y C x,y x,y x,y …": cubic Bézier pieces, the last one ends at the first point; `per` points on each piece
export function fromBezier(text, scale, per = 10) {
  const P = text
    .replace(/C/g, " ")
    .trim()
    .split(/\s+/)
    .map((s) => s.split(",").map(Number));
  const out = [];
  for (let i = 0; i + 2 < P.length; i += 3) {
    const [a, b, c] = [P[i], P[i + 1], P[i + 2]],
      d = P[(i + 3) % P.length];
    for (let k = 0; k < per; k++) {
      const t = k / per,
        u = 1 - t;
      const at = (j) => u * u * u * a[j] + 3 * u * u * t * b[j] + 3 * u * t * t * c[j] + t * t * t * d[j];
      out.push({ x: at(0) * scale, y: -at(1) * scale });
    }
  }
  return out;
}
