// Field Lab · model.js
// Point charges in a plane: field, potential, field lines, equipotential lines, and a test charge let go in the field.
// Lengths in metres, charges in nanocoulombs: the field comes out in N/C and the potential in volts. Tested in Node.
export const K = 8.9875; // N·m²/C², with q in nC (the 10⁹ and the 10⁻⁹ cancel)
export const SPECIFIC = 0.2; // charge per unit mass of the test charge, C/kg
export const HIT = 0.12; // m: closer than this the test charge has reached the other charge

let _ex = 0,
  _ey = 0,
  _ni = -1,
  _nd2 = Infinity;

function evalField(ch, x, y) {
  let ex = 0,
    ey = 0;
  for (let i = 0, len = ch.length; i < len; i++) {
    const c = ch[i],
      dx = x - c.x,
      dy = y - c.y,
      r2 = dx * dx + dy * dy || 1e-9,
      f = (K * c.q) / (r2 * Math.sqrt(r2));
    ex += f * dx;
    ey += f * dy;
  }
  _ex = ex;
  _ey = ey;
}

export function field(ch, x, y) {
  evalField(ch, x, y);
  return [_ex, _ey];
}

export function potential(ch, x, y) {
  let v = 0;
  for (let i = 0, len = ch.length; i < len; i++) {
    const c = ch[i],
      dx = x - c.x,
      dy = y - c.y,
      r = Math.sqrt(dx * dx + dy * dy);
    v += (K * c.q) / (r > 1e-4 ? r : 1e-4);
  }
  return v;
}

function evalNearest(ch, x, y) {
  let idx = -1,
    best = Infinity;
  for (let j = 0, len = ch.length; j < len; j++) {
    const c = ch[j];
    if (!c.q) continue;
    const dx = x - c.x,
      dy = y - c.y,
      d2 = dx * dx + dy * dy;
    if (d2 < best) {
      best = d2;
      idx = j;
    }
  }
  _ni = idx;
  _nd2 = best;
}

/** A field line from (x, y), along the field (dir 1) or against it (−1), until a charge or far away: { pts, end }. */
export function trace(ch, x, y, dir = 1, far = 40) {
  const pts = [[x, y]],
    far2 = far * far;
  for (let n = 0; n < 6000; n++) {
    evalNearest(ch, x, y);
    if (_ni < 0) break;
    if (_nd2 < 0.0025 && (ch[_ni].q > 0 ? 1 : -1) === -dir) {
      pts.push([ch[_ni].x, ch[_ni].y]);
      return { pts, end: _ni };
    }
    const d = Math.sqrt(_nd2),
      rawH = d * 0.12,
      h = rawH > 0.3 ? 0.3 : rawH < 0.01 ? 0.01 : rawH,
      hh = h * 0.5;
    evalField(ch, x, y);
    let m2 = _ex * _ex + _ey * _ey;
    if (!(m2 > 1e-18)) break; // the field is zero here: the line ends
    let inv = dir / Math.sqrt(m2);
    const a0 = _ex * inv,
      a1 = _ey * inv;
    evalField(ch, x + a0 * hh, y + a1 * hh);
    m2 = _ex * _ex + _ey * _ey;
    if (!(m2 > 1e-18)) break;
    inv = dir / Math.sqrt(m2);
    const b0 = _ex * inv,
      b1 = _ey * inv;
    evalField(ch, x + b0 * hh, y + b1 * hh);
    m2 = _ex * _ex + _ey * _ey;
    if (!(m2 > 1e-18)) break;
    inv = dir / Math.sqrt(m2);
    const c0 = _ex * inv,
      c1 = _ey * inv;
    evalField(ch, x + c0 * h, y + c1 * h);
    m2 = _ex * _ex + _ey * _ey;
    if (!(m2 > 1e-18)) break;
    inv = dir / Math.sqrt(m2);
    const e0 = _ex * inv,
      e1 = _ey * inv;
    x += (h * (a0 + 2 * b0 + 2 * c0 + e0)) / 6;
    y += (h * (a1 + 2 * b1 + 2 * c1 + e1)) / 6;
    pts.push([x, y]);
    if (x * x + y * y > far2) break;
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

/** Marching squares on a grid of values v[j][i] (or flat typed array v[j * xs.length + i]) at xs, ys: the segments where the value is a whole multiple of dv. */
export function contours(v, xs, ys, dv, max = 40) {
  const out = [],
    nx = xs.length,
    ny = ys.length,
    flat = ArrayBuffer.isView(v),
    invDv = 1 / dv;
  for (let j = 0; j + 1 < ny; j++) {
    const y0 = ys[j],
      y1 = ys[j + 1],
      dy = y1 - y0,
      row0 = flat ? j * nx : v[j],
      row1 = flat ? (j + 1) * nx : v[j + 1];
    for (let i = 0; i + 1 < nx; i++) {
      const q0 = flat ? v[row0 + i] : row0[i],
        q1 = flat ? v[row0 + i + 1] : row0[i + 1],
        q2 = flat ? v[row1 + i + 1] : row1[i + 1],
        q3 = flat ? v[row1 + i] : row1[i];
      let minQ = q0,
        maxQ = q0;
      if (q1 < minQ) minQ = q1;
      else if (q1 > maxQ) maxQ = q1;
      if (q2 < minQ) minQ = q2;
      else if (q2 > maxQ) maxQ = q2;
      if (q3 < minQ) minQ = q3;
      else if (q3 > maxQ) maxQ = q3;
      const loRaw = Math.ceil(minQ * invDv),
        hiRaw = Math.floor(maxQ * invDv),
        lo = loRaw > -max ? loRaw : -max,
        hi = hiRaw < max ? hiRaw : max;
      if (hi < lo || hi - lo > 12) continue; // on top of a charge: too steep to draw
      const x0 = xs[i],
        x1 = xs[i + 1],
        dx = x1 - x0;
      for (let n = lo; n <= hi; n++) {
        const L = n * dv;
        let cnt = 0,
          cx0 = 0,
          cy0 = 0,
          cx1 = 0,
          cy1 = 0,
          cx2 = 0,
          cy2 = 0,
          cx3 = 0,
          cy3 = 0;
        if ((q0 > L) !== (q1 > L)) {
          cx0 = x0 + ((L - q0) / (q1 - q0)) * dx;
          cy0 = y0;
          cnt = 1;
        }
        if ((q1 > L) !== (q2 > L)) {
          const px = x1,
            py = y0 + ((L - q1) / (q2 - q1)) * dy;
          if (cnt === 0) {
            cx0 = px;
            cy0 = py;
          } else {
            cx1 = px;
            cy1 = py;
          }
          cnt++;
        }
        if ((q2 > L) !== (q3 > L)) {
          const px = x1 - ((L - q2) / (q3 - q2)) * dx,
            py = y1;
          if (cnt === 0) {
            cx0 = px;
            cy0 = py;
          } else if (cnt === 1) {
            cx1 = px;
            cy1 = py;
          } else {
            cx2 = px;
            cy2 = py;
          }
          cnt++;
        }
        if ((q3 > L) !== (q0 > L)) {
          const px = x0,
            py = y1 - ((L - q3) / (q0 - q3)) * dy;
          if (cnt === 1) {
            cx1 = px;
            cy1 = py;
          } else if (cnt === 2) {
            cx2 = px;
            cy2 = py;
          } else if (cnt === 3) {
            cx3 = px;
            cy3 = py;
          }
          cnt++;
        }
        if (cnt >= 2) out.push([[cx0, cy0], [cx1, cy1], n]);
        if (cnt >= 4) out.push([[cx2, cy2], [cx3, cy3], n]);
      }
    }
  }
  return out;
}

/** The test charge { x, y, vx, vy } moved on by dt, sign s = ±1; steps shorten near a charge. Returns false when it stops. */
export function move(ch, p, dt, s = 1) {
  let left = dt;
  const k = SPECIFIC * s,
    hit2 = HIT * HIT;
  if (!(left > 1e-9)) return p.x * p.x + p.y * p.y < 3600;
  evalNearest(ch, p.x, p.y);
  if (_ni >= 0 && _nd2 < hit2) return false;
  evalField(ch, p.x, p.y);
  let ax = _ex * k,
    ay = _ey * k;
  for (let n = 0; left > 1e-9 && n < 4000; n++) {
    if (n > 0) {
      evalNearest(ch, p.x, p.y);
      if (_ni >= 0 && _nd2 < hit2) return false;
    }
    const d = Math.sqrt(_nd2),
      amag = Math.sqrt(ax * ax + ay * ay),
      vmag = Math.sqrt(p.vx * p.vx + p.vy * p.vy),
      h1 = left < 0.004 ? left : 0.004,
      h2 = 0.02 * Math.sqrt(d / (amag + 1e-9)),
      h3 = (0.01 * d) / (vmag + 1e-9),
      h = h1 < h2 ? (h1 < h3 ? h1 : h3) : h2 < h3 ? h2 : h3,
      hh = h * 0.5;
    p.vx += ax * hh;
    p.vy += ay * hh;
    p.x += p.vx * h;
    p.y += p.vy * h;
    evalField(ch, p.x, p.y);
    const bx = _ex * k,
      by = _ey * k;
    p.vx += bx * hh;
    p.vy += by * hh;
    ax = bx;
    ay = by;
    left -= h;
  }
  return p.x * p.x + p.y * p.y < 3600;
}
/** Kinetic energy for each unit of charge, in volts: together with the potential it stays constant. */
export const kinetic = (p) => (p.vx * p.vx + p.vy * p.vy) / 2 / SPECIFIC;

/** Gauss: the flux of E out of the sphere of centre (x, y) and radius r depends only on the charge inside: { inside, flux }. */
export function gauss(ch, { x, y, r }) {
  const r2 = r * r;
  let inside = 0;
  for (let i = 0, len = ch.length; i < len; i++) {
    const c = ch[i],
      dx = c.x - x,
      dy = c.y - y;
    if (dx * dx + dy * dy < r2) inside += c.q;
  }
  return { inside, flux: 4 * Math.PI * K * inside };
}
/** The outward component of E on the circle where the sphere cuts the plane, at angle a. */
export function outward(ch, { x, y, r }, a) {
  const u = Math.cos(a),
    v = Math.sin(a);
  evalField(ch, x + r * u, y + r * v);
  return _ex * u + _ey * v;
}

/**
 * The velocity of a finger that lets go: from its last places { x, y, t } (t in ms), those of the last 90 ms, or the
 * last two when a slow device tells fewer. Slow drags
 * count as they are; a flick is squeezed under `top`, or the charge would be gone before the field could bend it.
 * [0, 0] when the finger had stopped.
 */
export function fling(places, now, top = 5, least = 0.4) {
  let p = places.filter((q) => now - q.t < 90);
  if (p.length === 1) p = places.slice(-2).filter((q) => now - q.t < 250);
  if (p.length < 2) return [0, 0];
  const a = p[0],
    b = p.at(-1),
    dt = Math.max(8, now - a.t) / 1000,
    v = Math.hypot(b.x - a.x, b.y - a.y) / dt;
  if (v < least) return [0, 0];
  const k = (top * Math.tanh(v / top)) / v / dt;
  return [(b.x - a.x) * k, (b.y - a.y) * k];
}
