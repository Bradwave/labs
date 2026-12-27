// Turing Lab · model.js
// Two systems where things react and diffuse. Ring: Turing's 1952 model, a circle of cells with two or three morphogens whose
// reactions are linear near equilibrium. Tissue: the Gray–Scott model on a square that wraps around. Tested in Node.

/**
 * The six kinds of behaviour in Turing's paper. m: the reactions (rows x, y, z), D: how fast each morphogen diffuses,
 * I: what is added to the diagonal to start the instability.
 */
export const CASES = {
  uniform: { m: [[-1, 1], [1, -1]], D: [0.25, 0.25], I: 0.1 },
  beat: { m: [[0, 1], [-1, 0]], D: [0.25, 0.25], I: 0.1 },
  short: { m: [[-1, 1], [-1, 0]], D: [1, 0], I: 0.28 },
  spots: { m: [[-2, 2.5], [-1.25, 1.5]], D: [1, 0.5], I: 0.1 },
  waves: { m: [[-10 / 3, 3, -1], [-2, 7 / 3, 0], [3, -4, 0]], D: [2 / 3, 1 / 3, 0], I: 0.08 },
  alternate: { m: [[-1, -1, 0], [1, 0, -1], [0, 1, 0]], D: [1, 0, 0], I: 0.12 },
};

/** Growth rate and frequency of the wave with s bumps around a ring of n cells: the eigenvalue with the largest real part. */
export function growth({ m, D, I }, s, n) {
  const U = 4 * Math.sin((Math.PI * s) / n) ** 2,
    a = m.map((row, i) => row.map((v, j) => v + (i === j ? I - D[i] * U : 0)));
  if (a.length === 2) {
    const t = (a[0][0] + a[1][1]) / 2,
      q = t * t - a[0][0] * a[1][1] + a[0][1] * a[1][0];
    return q >= 0 ? { re: t + Math.sqrt(q), im: 0 } : { re: t, im: Math.sqrt(-q) };
  }
  // λ³ − t λ² + p λ − d = 0
  const [[a1, a2, a3], [b1, b2, b3], [c1, c2, c3]] = a,
    t = a1 + b2 + c3,
    p = a1 * b2 - a2 * b1 + a1 * c3 - a3 * c1 + b2 * c3 - b3 * c2,
    d = a1 * (b2 * c3 - b3 * c2) - a2 * (b1 * c3 - b3 * c1) + a3 * (b1 * c2 - b2 * c1);
  // one real root by bisection, the other two from the quadratic that is left
  const f = (l) => ((l - t) * l + p) * l - d;
  let lo = -60,
    hi = 60;
  for (let i = 0; i < 80; i++) {
    const c = (lo + hi) / 2;
    f(c) > 0 ? (hi = c) : (lo = c);
  }
  const r = (lo + hi) / 2,
    h = (t - r) / 2,
    q = h * h - (p - r * (t - r));
  const pair = q >= 0 ? { re: h + Math.sqrt(q), im: 0 } : { re: h, im: Math.sqrt(-q) };
  return pair.re > r ? pair : { re: r, im: 0 };
}
/** The wave that grows fastest: { s, re, im }. */
export function fastest(sys, n) {
  let best = { s: 0, re: -Infinity, im: 0 };
  for (let s = 0; s <= n / 2; s++) {
    const g = growth(sys, s, n);
    if (g.re > best.re + 1e-9) best = { s, ...g };
  }
  return best;
}

export class Ring {
  constructor(n = 100, random = Math.random) {
    this.random = random;
    this.reset(n);
  }
  reset(n = this.n) {
    this.n = n;
    this.t = 0;
    this.u = [0, 1, 2].map(() => Float64Array.from({ length: n }, () => (this.random() - 0.5) * 0.05));
    this.v = this.u.map((a) => a.slice());
  }
  // −x³ keeps the size finite: without it a pattern that starts to grow never stops
  step({ m, D, I }, dt, noise = 0) {
    const { n, u, v } = this,
      k = m.length;
    for (let i = 0; i < k; i++) {
      const w = u[i],
        o = v[i];
      for (let r = 0; r < n; r++) {
        const x = w[r];
        let f = I * x - x * x * x + D[i] * (w[r ? r - 1 : n - 1] - 2 * x + w[r + 1 < n ? r + 1 : 0]);
        for (let j = 0; j < k; j++) f += m[i][j] * u[j][r];
        o[r] = x + dt * f + (noise ? Math.sqrt(dt) * noise * (this.random() - 0.5) : 0);
      }
    }
    this.v = u;
    this.u = v;
    this.t += dt;
  }
}
/** How many bumps a ring of values has: the strongest wave in its Fourier series, or 0 when it is almost flat. */
export function bumps(x) {
  const n = x.length;
  let best = 0,
    top = 0;
  for (let s = 0; s <= n / 2; s++) {
    let re = 0,
      im = 0;
    for (let r = 0; r < n; r++) {
      const a = (2 * Math.PI * ((s * r) % n)) / n;
      re += x[r] * Math.cos(a);
      im += x[r] * Math.sin(a);
    }
    const m = Math.hypot(re, im) * (s === 0 || 2 * s === n ? 0.5 : 1);
    if (m > top + 1e-9) [top, best] = [m, s];
  }
  return best;
}

// feed and kill for well-known patterns (names after what they look like)
export const TISSUES = {
  coral: [0.055, 0.062],
  mitosis: [0.0367, 0.0649],
  maze: [0.029, 0.057],
  holes: [0.039, 0.058],
  worms: [0.078, 0.061],
  chaos: [0.026, 0.051],
  pulses: [0.018, 0.051],
};
/** Above this kill rate, for a given feed, the only state that is the same everywhere is x = 1, y = 0. */
export const edge = (feed) => Math.sqrt(feed) / 2 - feed;

export class Tissue {
  constructor(n = 192, random = Math.random) {
    this.n = n;
    this.random = random;
    this.x = new Float32Array(n * n);
    this.y = new Float32Array(n * n);
    this.p = new Float32Array(n * n);
    this.q = new Float32Array(n * n);
    this.reset();
  }
  reset(seeds = 14) {
    const { n, random } = this;
    this.x.fill(1);
    this.y.fill(0);
    this.t = 0;
    this.drop(n / 2, n / 2, 7);
    for (let i = 1; i < seeds; i++) this.drop(random() * n, random() * n, 3 + random() * 4);
  }
  drop(cx, cy, r) {
    const { n } = this;
    for (let j = Math.floor(cy - r); j <= cy + r; j++)
      for (let i = Math.floor(cx - r); i <= cx + r; i++) {
        if ((i - cx) ** 2 + (j - cy) ** 2 > r * r) continue;
        const k = (((j % n) + n) % n) * n + (((i % n) + n) % n);
        this.x[k] = 0.5;
        this.y[k] = 0.25 + this.random() * 0.1;
      }
  }
  step({ feed, kill, dx, dy }) {
    const { n, x, y, p, q } = this,
      out = feed + kill,
      n1 = n - 1;
    for (let j = 0; j < n; j++) {
      const c = j * n,
        a = (j ? j - 1 : n1) * n,
        b = (j < n1 ? j + 1 : 0) * n;
      // column 0 (l = n - 1, r = 1)
      {
        const u = x[c],
          v = y[c],
          lu = 0.2 * (x[a] + x[b] + x[c + n1] + x[c + 1]) + 0.05 * (x[a + n1] + x[a + 1] + x[b + n1] + x[b + 1]) - u,
          lv = 0.2 * (y[a] + y[b] + y[c + n1] + y[c + 1]) + 0.05 * (y[a + n1] + y[a + 1] + y[b + n1] + y[b + 1]) - v,
          w = u * v * v;
        p[c] = u + dx * lu - w + feed * (1 - u);
        q[c] = v + dy * lv + w - out * v;
      }
      // interior columns 1 .. n - 2 (branchless)
      for (let i = 1; i < n1; i++) {
        const k = c + i,
          ai = a + i,
          bi = b + i,
          u = x[k],
          v = y[k],
          lu = 0.2 * (x[ai] + x[bi] + x[k - 1] + x[k + 1]) + 0.05 * (x[ai - 1] + x[ai + 1] + x[bi - 1] + x[bi + 1]) - u,
          lv = 0.2 * (y[ai] + y[bi] + y[k - 1] + y[k + 1]) + 0.05 * (y[ai - 1] + y[ai + 1] + y[bi - 1] + y[bi + 1]) - v,
          w = u * v * v;
        p[k] = u + dx * lu - w + feed * (1 - u);
        q[k] = v + dy * lv + w - out * v;
      }
      // column n - 1 (l = n - 2, r = 0)
      if (n > 1) {
        const k = c + n1,
          ai = a + n1,
          bi = b + n1,
          u = x[k],
          v = y[k],
          lu = 0.2 * (x[ai] + x[bi] + x[k - 1] + x[c]) + 0.05 * (x[ai - 1] + x[a] + x[bi - 1] + x[b]) - u,
          lv = 0.2 * (y[ai] + y[bi] + y[k - 1] + y[c]) + 0.05 * (y[ai - 1] + y[a] + y[bi - 1] + y[b]) - v,
          w = u * v * v;
        p[k] = u + dx * lu - w + feed * (1 - u);
        q[k] = v + dy * lv + w - out * v;
      }
    }
    this.x = p;
    this.y = q;
    this.p = x;
    this.q = y;
    this.t++;
  }
}

/** Size of the wave with s bumps in a ring of values. */
export function mode(x, s) {
  const n = x.length;
  let re = 0,
    im = 0;
  for (let r = 0; r < n; r++) {
    const a = (2 * Math.PI * ((s * r) % n)) / n;
    re += x[r] * Math.cos(a);
    im += x[r] * Math.sin(a);
  }
  return (Math.hypot(re, im) * (s === 0 || 2 * s === n ? 1 : 2)) / n;
}

let _mN = 0,
  _mW = 0,
  _mc = null,
  _ms = null,
  _mA = null,
  _mB = null,
  _mDown = null,
  _mPow = null;

/**
 * The pattern of a square of n × n cells in numbers: share (of cells where the substance is above `cut`) and the spectrum:
 * power[k] is how much of the pattern repeats k times across the square, whatever the direction. wave: the mean distance
 * from one spot or stripe to the next, in cells (null when there is no pattern).
 */
export function measure(y, n, cut = 0.2, most = 40) {
  let over = 0,
    mean = 0;
  const len = y.length;
  for (let i = 0; i < len; i++) {
    const v = y[i];
    if (v > cut) over++;
    mean += v;
  }
  mean /= len;
  const downsample = n === 192 && most <= 44,
    m = downsample ? 96 : n,
    w = most + 1;
  let src = y;
  if (downsample) {
    if (!_mDown || _mDown.length !== m * m) _mDown = new Float32Array(m * m);
    for (let j = 0; j < m; j++) {
      const r0 = (j << 1) * n,
        r1 = r0 + n,
        dst = j * m;
      for (let i = 0; i < m; i++) {
        const i2 = i << 1;
        _mDown[dst + i] = 0.25 * (y[r0 + i2] + y[r0 + i2 + 1] + y[r1 + i2] + y[r1 + i2 + 1]) - mean;
      }
    }
    src = _mDown;
  }
  if (_mN !== m) {
    _mN = m;
    _mc = new Float32Array(m);
    _ms = new Float32Array(m);
    const step = (2 * Math.PI) / m;
    for (let i = 0; i < m; i++) {
      _mc[i] = Math.cos(step * i);
      _ms[i] = Math.sin(step * i);
    }
  }
  if (!_mA || _mA.length < m * w) {
    _mA = new Float32Array(m * w);
    _mB = new Float32Array(m * w);
  }
  if (_mW !== w) {
    _mW = w;
    _mPow = new Float64Array(w);
  } else _mPow.fill(0);
  const c = _mc,
    s = _ms,
    A = _mA,
    B = _mB,
    power = _mPow,
    subMean = downsample ? 0 : mean;
  for (let j = 0; j < m; j++) {
    const row = j * m,
      outRow = j * w;
    for (let k = 0; k < w; k++) {
      let re = 0,
        im = 0;
      for (let i = 0, a = 0; i < m; i++) {
        const v = src[row + i] - subMean;
        re += v * c[a];
        im -= v * s[a];
        if ((a += k) >= m) a -= m;
      }
      A[outRow + k] = re;
      B[outRow + k] = im;
    }
  }
  let all = 0,
    sum = 0;
  const most2 = most * most;
  for (let k = 0; k < w; k++) {
    const k2 = k * k,
      weight = k ? 2 : 1;
    for (let q = -most; q <= most; q++) {
      const d2 = k2 + q * q;
      if (d2 < 0.25 || d2 > most2) continue;
      const d = Math.sqrt(d2);
      let re = 0,
        im = 0;
      const h = ((q % m) + m) % m;
      for (let j = 0, a = 0, off = k; j < m; j++, off += w) {
        const u = A[off],
          v = B[off],
          ca = c[a],
          sa = s[a];
        re += u * ca + v * sa;
        im += v * ca - u * sa;
        if ((a += h) >= m) a -= m;
      }
      power[Math.round(d)] += (re * re + im * im) * weight;
    }
  }
  // repeats longer than a fifth of the square are the shape of the patch while it spreads, not its pattern
  let top = 5;
  for (let k = 1; k < w; k++) {
    all += power[k];
    if (k > 5 && power[k] > power[top]) top = k;
  }
  // the centre of the highest hill, not only its highest step
  for (let k = Math.max(1, top - 2); k <= Math.min(most, top + 2); k++) sum += power[k];
  let at = 0;
  for (let k = Math.max(1, top - 2); k <= Math.min(most, top + 2); k++) at += (k * power[k]) / (sum || 1);
  const flat = all / m ** 4 < 1e-6;
  return { share: over / len, power: Array.from(power, (p) => (all ? p / all : 0)), wave: flat || !at ? null : n / at };
}
