// Labs · home/map-art.js
// How the map of the labs is drawn (home/map.js): the pixel lines, the wiped board, the smart one. Only numbers in and out, no page.

export const hash = (s) => {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
};
export const random = (seed) => () => {
  seed = (seed + 0x6d2b79f5) >>> 0;
  let t = seed;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

// 8 × 8 ordered dither, 0–1
const BAYER8 = Float32Array.from({ length: 64 }, (_, i) => {
  let v = 0;
  for (let b = 0; b < 3; b++) {
    const x = (i >> b) & 1,
      y = (i >> (b + 3)) & 1;
    v += (((x ^ y) << 1) | y) << (2 * (2 - b));
  }
  return (v + 0.5) / 64;
});

const SLACK = 0.5; // how far, in pixels, putting the steps in order may move the line
const WINDOW = 14; // how many steps are put in order at a time

/**
 * The pixels of a gentle curve from (x0, y0) to (x1, y1), as a pixel artist draws them; `bow` is how far its middle is
 * from the straight line. Rounding points along a curve gives steps of 3, 2, 3, 2 pixels and doubled corners. Here every
 * pixel comes once, touches the next one by a side or a corner, and the steps (runs of pixels in a row) are put in order
 * of length, so they grow or shrink steadily (after Inglis & Kaplan, "Pixelating Vector Line Art", 2012).
 */
export function pixelCurve(x0, y0, x1, y1, bow) {
  const dx = x1 - x0,
    dy = y1 - y0,
    len = Math.hypot(dx, dy) || 1,
    cx = (x0 + x1) / 2 - (dy / len) * bow * 2,
    cy = (y0 + y1) / 2 + (dx / len) * bow * 2,
    n = Math.ceil((len + Math.abs(bow) * 2) * 4),
    pts = [];
  for (let i = 0; i <= n; i++) {
    const u = i / n || 0,
      a = (1 - u) * (1 - u),
      b = 2 * u * (1 - u),
      c = u * u,
      x = Math.round(a * x0 + b * cx + c * x1),
      y = Math.round(a * y0 + b * cy + c * y1),
      k = pts.length;
    if (k && pts[k - 1][0] === x && pts[k - 1][1] === y) continue;
    // a corner: the last pixel is not needed, the one before it already touches this one
    if (k > 1 && Math.abs(pts[k - 2][0] - x) < 2 && Math.abs(pts[k - 2][1] - y) < 2) pts.pop();
    pts.push([x, y, u]);
  }

  // the slope against an axis (0 = x, 1 = y) at a point of the curve
  const lean = (u, axis) => {
    const tx = (1 - u) * (cx - x0) + u * (x1 - cx),
      ty = (1 - u) * (cy - y0) + u * (y1 - cy);
    return Math.abs(axis ? tx / (ty || 1e-9) : ty / (tx || 1e-9));
  };
  const moves = pts.slice(1).map((p, k) => [p[0] - pts[k][0], p[1] - pts[k][1]]),
    out = [[pts[0][0], pts[0][1]]];
  for (let i = 0; i < moves.length; ) {
    // a stretch: moves along one axis, in the same directions; each diagonal starts a new step
    let axis = -1,
      j = i,
      sx = 0,
      sy = 0;
    for (; j < moves.length; j++) {
      const [mx, my] = moves[j],
        a = !my ? 0 : !mx ? 1 : -1;
      if ((mx && sx && mx !== sx) || (my && sy && my !== sy) || (a >= 0 && axis >= 0 && a !== axis)) break;
      if (a >= 0) axis = a;
      sx ||= mx;
      sy ||= my;
    }
    const runs = [0];
    for (let k = i; k < j; k++) {
      if (moves[k][0] && moves[k][1]) runs.push(0);
      else runs[runs.length - 1]++;
    }
    if (axis >= 0) sortRuns(runs, lean(pts[j][2], axis) < lean(pts[i][2], axis));
    let [x, y] = out[out.length - 1];
    runs.forEach((run, q) => {
      if (q) out.push([(x += sx), (y += sy)]);
      for (let k = 0; k < run; k++) out.push(axis ? [x, (y += sy)] : [(x += sx), y]);
    });
    i = j;
  }
  return out;
}

/** Puts steps in order, as many at a time as keep the line within SLACK of the curve: all of them at once would gather
 * the steps of 1 and those of 2 at two ends and bend the line into an elbow. The first and the last are cut: left out. */
function sortRuns(runs, longer) {
  const last = runs.length - 1;
  for (let from = 1; from < last; ) {
    let to = Math.min(last, from + WINDOW);
    for (; to > from + 1; to--) {
      const own = runs.slice(from, to),
        put = own.slice().sort((a, b) => (longer ? a - b : b - a));
      let off = 0,
        worst = 0;
      for (let k = 0; k < own.length; k++) worst = Math.max(worst, Math.abs((off += put[k] - own[k])) / (1 + own[k]));
      if (worst > SLACK) continue;
      runs.splice(from, put.length, ...put);
      break;
    }
    from = Math.max(to, from + 1);
  }
}

/** Where the eraser goes over a w × h board: rows of long sweeps from the top down, then a few careless ones over them.
 * Each is an arc around an elbow: centre, radius, angle of its middle, half its angle, half its thickness. */
export function eraserSweeps(w, h, r) {
  const size = Math.min(w, h),
    half = size * 0.085,
    rows = Math.ceil(h / (half * 1.55)),
    across = Math.max(1, Math.round(w / (size * 1.25))),
    sweeps = [];
  const add = (x, y, len, slope, bend, t) => {
    const R = w * bend,
      a = -Math.PI / 2 + slope;
    sweeps.push({ cx: x - Math.cos(a) * R, cy: y - Math.sin(a) * R, R, a, reach: len / R, t, seed: r() * 60, back: r() < 0.5 });
  };
  for (let k = 0; k < rows; k++) {
    for (let c = 0; c < across; c++) {
      const x = ((c + 0.5 + (r() - 0.5) * 0.35) * w) / across,
        y = (k + 0.5 + (r() - 0.5) * 0.4) * (h / rows);
      add(x, y, (w / across) * (0.5 + r() * 0.16), (r() - 0.5) * 0.24, 0.9 + r() * 0.9, half * (0.85 + r() * 0.35));
    }
  }
  for (let k = 0; k < 4 + across; k++) {
    add(r() * w, h * (0.12 + r() * 0.76), size * (0.28 + r() * 0.3), (r() - 0.5) * 0.9, 0.5 + r() * 0.6, half * (0.7 + r() * 0.4));
  }
  return sweeps;
}

/**
 * A board that has just been wiped, as RGBA pixels. Each sweep takes away most of what is under it and leaves the streaks
 * of the felt, with a line of dust along its edges; the dust is what was written there (`lum`, 0–1 per pixel), dragged
 * along until nothing can be read. `when`, if given (a byte per pixel), is filled with the moment the eraser gets
 * to each pixel, 0–254, its edge dithered. A generator: it stops now and then, so the page can go on (home/map.js runs it).
 */
export function* wipedBoard({ w, h, lum, sweeps, ground, depth, r, when = null }) {
  const grid = Float32Array.from({ length: 4096 }, r);
  const at = (p, q) => grid[(p & 63) + (q & 63) * 64];
  // smooth noise, for what is uneven: the pressure of the hand, the dust in the air
  const noise = (x, y) => {
    const X = Math.floor(x),
      Y = Math.floor(y),
      a = x - X,
      b = y - Y,
      u = a * a * (3 - 2 * a),
      v = b * b * (3 - 2 * b);
    return (at(X, Y) * (1 - u) + at(X + 1, Y) * u) * (1 - v) + (at(X, Y + 1) * (1 - u) + at(X + 1, Y + 1) * u) * v;
  };
  const v = new Float32Array(w * h);
  for (let y = 0, i = 0; y < h; y++) {
    for (let x = 0; x < w; x++, i++) v[i] = 0.25 + 0.5 * noise(x / 46, y / 34);
    if (y % 60 === 59) yield;
  }
  // no scrap is left behind: what the sweeps miss goes a little after its row
  if (when) for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x++, i++) when[i] = (0.22 + (y / h) * 0.52 + BAYER8[(y & 7) * 8 + (x & 7)] * 0.15) * 254;
  yield;

  const DRAG = 26, // how far the dust is pulled along, in five samples
    PULL = 5;
  for (const [turn, s] of sweeps.entries()) {
    const start = (turn / sweeps.length) * 0.66; // each sweep takes a quarter of the time, and they overlap
    const lo = Math.max(0, s.R - s.t),
      hi = s.R + s.t,
      lo2 = lo * lo,
      hi2 = hi * hi,
      dir = s.back ? 1 : -1;
    // the part of the board it covers
    let x0 = w,
      x1 = 0,
      y0 = h,
      y1 = 0;
    for (let k = -6; k <= 6; k++) {
      const a = s.a + (s.reach * k) / 6;
      for (const d of [lo, hi]) {
        const x = s.cx + Math.cos(a) * d,
          y = s.cy + Math.sin(a) * d;
        x0 = Math.min(x0, x);
        x1 = Math.max(x1, x);
        y0 = Math.min(y0, y);
        y1 = Math.max(y1, y);
      }
    }
    // between two of the points above the arc goes out by less than this
    const sag = hi * (1 - Math.cos(s.reach / 12)) + 1;
    x0 = Math.max(0, Math.floor(x0 - sag));
    x1 = Math.min(w, Math.ceil(x1 + sag));
    y0 = Math.max(0, Math.floor(y0 - sag));
    y1 = Math.min(h, Math.ceil(y1 + sag));
    for (let y = y0; y < y1; y++) {
      if (y % 24 === 23) yield;
      const py = y - s.cy;
      for (let x = x0; x < x1; x++) {
        const px = x - s.cx,
          d2 = px * px + py * py;
        if (d2 < lo2 || d2 > hi2) continue;
        let a = Math.atan2(py, px) - s.a;
        if (a > Math.PI) a -= 2 * Math.PI;
        else if (a < -Math.PI) a += 2 * Math.PI;
        const far = Math.abs(a) / s.reach;
        if (far > 1) continue;
        const d = Math.sqrt(d2),
          k = (d - s.R) / s.t,
          side = Math.abs(k),
          along = a * s.R,
          i = y * w + x;
        if (when) {
          const t = (start + (1 - (dir * a) / s.reach) * 0.125 + side * side * 0.03 + BAYER8[(y & 7) * 8 + (x & 7)] * 0.06) * 254;
          if (t < when[i]) when[i] = t;
        }
        let dust = 0;
        if (lum) {
          const ox = ((-py / d) * dir * DRAG) / PULL,
            oy = ((px / d) * dir * DRAG) / PULL;
          for (let q = 1; q <= PULL; q++) {
            const X = Math.round(x + ox * q),
              Y = Math.round(y + oy * q);
            if (X >= 0 && Y >= 0 && X < w && Y < h) dust += lum[Y * w + X] * (1 - q / 7);
          }
        }
        // the felt: streaks along the sweep, that change slowly on the way; and the dust it pushes to its sides
        const felt = noise(k * 9 + s.seed, along / 70) * 0.65 + noise(k * 23 + s.seed, along / 34) * 0.35,
          rim = side > 0.888 ? (1 - (1 - side) * 9) * noise(along / 16, s.seed + (k > 0 ? 7 : 0)) : 0,
          press = Math.min(1, (1 - far) * 5) * Math.min(1, (1 - side) * 7),
          own = 0.02 + felt * felt * 0.95 + dust * 0.16 + rim * 0.55 + (far > 0.86 ? 0.25 * noise(k * 12, s.seed) : 0);
        v[i] += (own - v[i]) * press * 0.82 + rim * 0.12;
      }
    }
    yield;
  }

  // a few flat tones; the grain between one and the next is uneven, like chalk on slate
  const data = new Uint8ClampedArray(w * h * 4);
  for (let y = 0, i = 0; y < h; y++) {
    const fallen = Math.max(0, (y / h - 0.9) * 1.25); // dust, just above the tray
    for (let x = 0; x < w; x++, i++) {
      const tone = (Math.round(Math.min(1.15, v[i] + fallen) * 7 + (r() - 0.5) * 0.9) / 7) * depth;
      data[i * 4] = ground[0] + tone;
      data[i * 4 + 1] = ground[1] + tone;
      data[i * 4 + 2] = ground[2] + tone;
      data[i * 4 + 3] = 255;
    }
    if (y % 40 === 39) yield;
  }
  return data;
}

/** When a w × h screen turns to its next page at (x, y), 0–1: from the middle outwards. */
export const turnsAt = (x, y, w, h) => 0.04 + 0.72 * (Math.hypot(x / w - 0.5, y / h - 0.5) / Math.SQRT1_2);

/**
 * An empty page of a smart board, as RGBA pixels: a grid of dots on a ground a little lighter in the middle. `when` as in
 * wipedBoard(): the screen turns over in tiles of 4 × 4 pixels. A generator, like the other.
 */
export function* screenPage({ w, h, ground, dots, r, when = null }) {
  const data = new Uint8ClampedArray(w * h * 4),
    GRID = 16,
    ox = Math.floor((w % GRID) / 2) + GRID / 2,
    oy = Math.floor((h % GRID) / 2) + GRID / 2;
  const tiles = Float32Array.from({ length: Math.ceil(w / 4) }, r);
  for (let y = 0, i = 0; y < h; y++) {
    if (y % 4 === 0) for (let k = 0; k < tiles.length; k++) tiles[k] = r();
    for (let x = 0; x < w; x++, i++) {
      const grain = BAYER8[(y & 7) * 8 + (x & 7)],
        far = Math.hypot(x / w - 0.5, y / h - 0.5) / Math.SQRT1_2,
        tone = Math.floor((1 - far) * 4 + grain) * 2, // four tones, dithered
        gx = (x + GRID * 4 - ox) % GRID,
        gy = (y + GRID * 4 - oy) % GRID,
        dot = gx === 0 && gy === 0;
      for (let k = 0; k < 3; k++) data[i * 4 + k] = dot ? dots[k] : ground[k] + tone * (k === 2 ? 1.5 : 1);
      data[i * 4 + 3] = 255;
      if (when) when[i] = Math.min(0.96, turnsAt((x & ~3) + 2, (y & ~3) + 2, w, h) + tiles[x >> 2] * 0.17) * 254;
    }
    if (y % 30 === 29) yield;
  }
  return data;
}
