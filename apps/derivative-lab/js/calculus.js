// Derivative Lab · calculus.js
// The maths of the three activities, pure and tested: the difference quotient, slopes recorded along x and their score,
// velocity and acceleration of a recorded motion (least squares over a short window), the motion targets.

// ---------- Secant ----------
export const quotient = (f, x, h) => (f(x + h) - f(x)) / h;
// The limits of the quotient as h → 0 from the left and from the right (numerically, at |h| = eps).
export function sideLimits(f, x, eps = 1e-6) {
  return { left: quotient(f, x, -eps), right: quotient(f, x, eps) };
}

// ---------- Tangent: slopes recorded in bins along x ----------
export class SlopeBins {
  constructor(xmin, xmax, n = 96) {
    this.xmin = xmin;
    this.xmax = xmax;
    this.n = n;
    this.m = new Float64Array(n).fill(NaN);
  }
  index(x) {
    const i = Math.floor(((x - this.xmin) / (this.xmax - this.xmin)) * this.n);
    return i >= 0 && i < this.n ? i : -1;
  }
  centre(i) {
    return this.xmin + ((i + 0.5) * (this.xmax - this.xmin)) / this.n;
  }
  get width() {
    return (this.xmax - this.xmin) / this.n;
  }
  // a new slope at x: the bin keeps a running blend, so a second pass corrects the first
  add(x, m) {
    const i = this.index(x);
    if (i < 0 || !Number.isFinite(m)) return -1;
    this.m[i] = Number.isNaN(this.m[i]) ? m : 0.5 * this.m[i] + 0.5 * m;
    return i;
  }
  // a slope taken while moving from xa to xb: every bin crossed gets it, so a quick sweep leaves no gaps
  addSpan(xa, xb, m) {
    if (!Number.isFinite(xa) || Math.abs(xb - xa) > 1) return this.add(xb, m);
    const a = this.index(Math.min(xa, xb)), b = this.index(Math.max(xa, xb));
    if (a < 0 || b < 0) return this.add(xb, m);
    for (let i = a; i <= b; i++) this.add(this.centre(i), m);
    return b;
  }
  clear() {
    this.m.fill(NaN);
  }
  get count() {
    let c = 0;
    for (const v of this.m) if (!Number.isNaN(v)) c++;
    return c;
  }
  // against the true derivative d: share of bins filled, mean absolute error, share within `tol` radians of angle
  score(d, tol = 0.1) {
    let n = 0, err = 0, hit = 0;
    for (let i = 0; i < this.n; i++) {
      const m = this.m[i], t = d(this.centre(i));
      if (Number.isNaN(m) || !Number.isFinite(t)) continue;
      n++;
      err += Math.abs(m - t);
      if (Math.abs(Math.atan(m) - Math.atan(t)) <= tol) hit++;
    }
    return { coverage: n / this.n, mae: n ? err / n : NaN, hits: n ? hit / n : 0, n };
  }
}

// ---------- Motion ----------
// samples: [{ t, s }] in time order. Fills v and a by least-squares slopes over windows of w seconds: trailing (only the
// past, while recording) from index `from`, or centred (the whole run, once it is over: less lag, less noise).
export function derive(samples, w = 0.25, centred = false, from = 0) {
  slopes(samples, "s", "v", w, centred, from);
  slopes(samples, "v", "a", w * 1.6, centred, from);
  return samples;
}
function slopes(S, key, out, w, centred, from) {
  const n = S.length;
  let lo = 0;
  for (let i = Math.max(0, from - 1); i < n; i++) {
    const t0 = centred ? S[i].t - w / 2 : S[i].t - w,
      t1 = centred ? S[i].t + w / 2 : S[i].t;
    while (lo < n && S[lo].t < t0) lo++;
    let mt = 0, mv = 0, k = 0;
    for (let j = lo; j < n && S[j].t <= t1; j++) {
      if (S[j][key] === undefined) continue;
      mt += S[j].t;
      mv += S[j][key];
      k++;
    }
    if (k < 2) {
      S[i][out] = i > 0 && S[i - 1][out] !== undefined ? S[i - 1][out] : 0;
      continue;
    }
    mt /= k;
    mv /= k;
    let num = 0, den = 0;
    for (let j = lo; j < n && S[j].t <= t1; j++) {
      if (S[j][key] === undefined) continue;
      const dt = S[j].t - mt;
      num += dt * (S[j][key] - mv);
      den += dt * dt;
    }
    S[i][out] = den > 0 ? num / den : 0;
  }
}

// Targets on a 2 m rail over 8 s. kind "s": match the position graph; "v": match the velocity graph (start anywhere).
export const RAIL = 2;
export const TARGETS = {
  free: null,
  restGo: { kind: "s", s: (t) => (t < 2 ? 0.4 : 0.4 + 0.2 * (t - 2)), v: (t) => (t < 2 ? 0 : 0.2), a: () => 0 },
  back: { kind: "s", s: (t) => (t < 4 ? 0.3 + 0.35 * t : 1.7 - 0.35 * (t - 4)), v: (t) => (t < 4 ? 0.35 : -0.35), a: () => 0 },
  accel: { kind: "s", s: (t) => 0.2 + 0.025 * t * t, v: (t) => 0.05 * t, a: () => 0.05 },
  vConst: { kind: "v", v: () => 0.15, a: () => 0 },
  vSteps: { kind: "v", v: (t) => (t < 3 ? 0.25 : t < 5 ? 0 : -0.25), a: () => 0 },
  vRamp: { kind: "v", v: (t) => -0.3 + 0.075 * t, a: () => 0.075 },
};
export const TARGET_IDS = Object.keys(TARGETS);

// Root mean square distance between a recorded series and the target, on the target's own quantity (s or v), over
// the samples after `skip` seconds (the first instants of v are unreliable).
export function matchError(samples, target, skip = 0.3) {
  if (!target) return NaN;
  const key = target.kind;
  let n = 0, e = 0;
  for (const q of samples) {
    if (q.t < skip || q[key] === undefined) continue;
    const d = q[key] - target[key](q.t);
    e += d * d;
    n++;
  }
  return n ? Math.sqrt(e / n) : NaN;
}
