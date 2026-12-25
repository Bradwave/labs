// Field Lab · model.js
// Point charges in a plane: field, potential, field lines, equipotential lines, and a test charge let go in the field.
// Lengths in metres, charges in nanocoulombs: the field comes out in N/C and the potential in volts. Tested in Node.
export const K = 8.9875; // N·m²/C², with q in nC (the 10⁹ and the 10⁻⁹ cancel)
export const SPECIFIC = 0.2; // charge per unit mass of the test charge, C/kg
export const HIT = 0.12; // m: closer than this the test charge has reached the other charge

export function field(ch, x, y) {
  let ex = 0,
    ey = 0;
  for (const c of ch) {
    const dx = x - c.x,
      dy = y - c.y,
      r2 = dx * dx + dy * dy || 1e-9,
      f = (K * c.q) / (r2 * Math.sqrt(r2));
    ex += f * dx;
    ey += f * dy;
  }
  return [ex, ey];
}
export const potential = (ch, x, y) => ch.reduce((v, c) => v + (K * c.q) / Math.max(1e-4, Math.hypot(x - c.x, y - c.y)), 0);

const nearest = (ch, x, y) => {
  let i = -1,
    d = Infinity;
  ch.forEach((c, j) => {
    const e = c.q ? Math.hypot(x - c.x, y - c.y) : Infinity;
    if (e < d) [i, d] = [j, e];
  });
  return [i, d];
};
/** A field line from (x, y), along the field (dir 1) or against it (−1), until a charge or far away: { pts, end }. */
export function trace(ch, x, y, dir = 1, far = 40) {
  const pts = [[x, y]];
  const u = (a, b) => {
    const [ex, ey] = field(ch, a, b),
      m = Math.hypot(ex, ey);
    return m > 1e-9 ? [(dir * ex) / m, (dir * ey) / m] : null;
  };
  for (let n = 0; n < 6000; n++) {
    const [i, d] = nearest(ch, x, y);
    if (i < 0) break;
    if (d < 0.05 && Math.sign(ch[i].q) === -dir) return { pts: [...pts, [ch[i].x, ch[i].y]], end: i };
    const h = Math.min(0.3, Math.max(0.01, d * 0.12));
    const a = u(x, y),
      b = a && u(x + (a[0] * h) / 2, y + (a[1] * h) / 2),
      c = b && u(x + (b[0] * h) / 2, y + (b[1] * h) / 2),
      e = c && u(x + c[0] * h, y + c[1] * h);
    if (!e) break; // the field is zero here: the line ends
    x += (h * (a[0] + 2 * b[0] + 2 * c[0] + e[0])) / 6;
    y += (h * (a[1] + 2 * b[1] + 2 * c[1] + e[1])) / 6;
    pts.push([x, y]);
    if (Math.hypot(x, y) > far) break;
  }
  return { pts, end: -1 };
}
/** Lines out of every positive charge, `per` for each nC; then the ones negative charges still miss, traced backwards. */
export function fieldLines(ch, per = 6) {
  const lines = [],
    arrived = ch.map(() => []),
    R = 0.06;
  const count = (c) => Math.min(64, Math.round(Math.abs(c.q) * per));
  ch.forEach((c) => {
    if (c.q <= 0) return;
    const n = count(c);
    for (let k = 0; k < n; k++) {
      const a = ((k + 0.5) / n) * 2 * Math.PI,
        l = trace(ch, c.x + R * Math.cos(a), c.y + R * Math.sin(a), 1);
      lines.push({ pts: [[c.x, c.y], ...l.pts], dir: 1 });
      if (l.end >= 0) {
        const p = l.pts.at(-2);
        arrived[l.end].push(Math.atan2(p[1] - ch[l.end].y, p[0] - ch[l.end].x));
      }
    }
  });
  ch.forEach((c, i) => {
    if (c.q >= 0) return;
    const n = count(c),
      taken = arrived[i];
    for (let left = n - taken.length, k = 0; k < left; k++) {
      const a = taken.length ? widest(taken) : (0.5 / n) * 2 * Math.PI;
      if (taken.length || k === 0) taken.push(a);
      const l = trace(ch, c.x + R * Math.cos(a), c.y + R * Math.sin(a), -1);
      lines.push({ pts: [[c.x, c.y], ...l.pts], dir: -1 });
    }
  });
  return lines;
}
function widest(angles) {
  const s = [...angles].map((a) => (a + 4 * Math.PI) % (2 * Math.PI)).sort((a, b) => a - b);
  let best = 0,
    at = 0;
  s.forEach((a, i) => {
    const gap = (i + 1 < s.length ? s[i + 1] : s[0] + 2 * Math.PI) - a;
    if (gap > best + 1e-9) [best, at] = [gap, a + gap / 2];
  });
  return at;
}

/** Marching squares on a grid of values v[j][i] at xs, ys: the segments where the value is a whole multiple of dv. */
export function contours(v, xs, ys, dv, max = 40) {
  const out = [];
  for (let j = 0; j + 1 < ys.length; j++)
    for (let i = 0; i + 1 < xs.length; i++) {
      const q = [v[j][i], v[j][i + 1], v[j + 1][i + 1], v[j + 1][i]];
      const lo = Math.max(-max, Math.ceil(Math.min(...q) / dv)),
        hi = Math.min(max, Math.floor(Math.max(...q) / dv));
      if (hi - lo > 12) continue; // on top of a charge: too steep to draw
      const P = [[xs[i], ys[j]], [xs[i + 1], ys[j]], [xs[i + 1], ys[j + 1]], [xs[i], ys[j + 1]]];
      for (let n = lo; n <= hi; n++) {
        const L = n * dv,
          cut = [];
        for (let k = 0; k < 4; k++) {
          const a = q[k],
            b = q[(k + 1) % 4];
          if (a > L === b > L) continue;
          const f = (L - a) / (b - a),
            A = P[k],
            B = P[(k + 1) % 4];
          cut.push([A[0] + f * (B[0] - A[0]), A[1] + f * (B[1] - A[1])]);
        }
        for (let k = 0; k + 1 < cut.length; k += 2) out.push([cut[k], cut[k + 1], n]);
      }
    }
  return out;
}

/** The test charge { x, y, vx, vy } moved on by dt, sign s = ±1; steps shorten near a charge. Returns false when it stops. */
export function move(ch, p, dt, s = 1) {
  let left = dt;
  const acc = () => field(ch, p.x, p.y).map((e) => e * SPECIFIC * s);
  for (let n = 0; left > 1e-9 && n < 4000; n++) {
    const [i, d] = nearest(ch, p.x, p.y);
    if (i >= 0 && d < HIT) return false;
    const [ax, ay] = acc(),
      h = Math.min(left, 0.004, 0.02 * Math.sqrt(d / (Math.hypot(ax, ay) + 1e-9)), (0.01 * d) / (Math.hypot(p.vx, p.vy) + 1e-9));
    p.vx += (ax * h) / 2;
    p.vy += (ay * h) / 2;
    p.x += p.vx * h;
    p.y += p.vy * h;
    const [bx, by] = acc();
    p.vx += (bx * h) / 2;
    p.vy += (by * h) / 2;
    left -= h;
  }
  return Math.hypot(p.x, p.y) < 60;
}
/** Kinetic energy for each unit of charge, in volts: together with the potential it stays constant. */
export const kinetic = (p) => (p.vx * p.vx + p.vy * p.vy) / 2 / SPECIFIC;

/** Gauss: the flux of E out of the sphere of centre (x, y) and radius r depends only on the charge inside: { inside, flux }. */
export function gauss(ch, { x, y, r }) {
  const inside = ch.filter((c) => Math.hypot(c.x - x, c.y - y) < r).reduce((s, c) => s + c.q, 0);
  return { inside, flux: 4 * Math.PI * K * inside };
}
/** The outward component of E on the circle where the sphere cuts the plane, at angle a. */
export function outward(ch, { x, y, r }, a) {
  const [u, v] = [Math.cos(a), Math.sin(a)],
    [ex, ey] = field(ch, x + r * u, y + r * v);
  return ex * u + ey * v;
}

/**
 * The velocity of a finger that lets go: from its last places { x, y, t } (t in ms), those of the last 90 ms. Slow drags
 * count as they are; a flick is squeezed under `top`, or the charge would be gone before the field could bend it.
 * [0, 0] when the finger had stopped.
 */
export function fling(places, now, top = 5, least = 0.4) {
  const p = places.filter((q) => now - q.t < 90);
  if (p.length < 2) return [0, 0];
  const a = p[0],
    b = p.at(-1),
    dt = Math.max(8, now - a.t) / 1000,
    v = Math.hypot(b.x - a.x, b.y - a.y) / dt;
  if (v < least) return [0, 0];
  const k = (top * Math.tanh(v / top)) / v / dt;
  return [(b.x - a.x) * k, (b.y - a.y) * k];
}
