// Labs kit · hand/filters.js
// Pure helpers for noisy tracked points (no DOM, no allocation per call): the One Euro filter, which smooths jitter at
// rest and follows fast moves with little lag, and a velocity estimate by least squares over a short window.

// One Euro filter (Casiez, Roussel, Vogel 2012). minCutoff (Hz): smoothing at rest, lower = steadier; beta: how fast the
// cutoff rises with speed (per unit of the signal per second), higher = less lag on fast moves.
export class OneEuro {
  constructor(minCutoff = 1.2, beta = 0.01, dCutoff = 1) {
    this.minCutoff = minCutoff;
    this.beta = beta;
    this.dCutoff = dCutoff;
    this.reset();
  }
  reset() {
    this.x = null;
    this.dx = 0;
    this.t = 0;
  }
  // t in seconds; returns the filtered value
  filter(x, t) {
    if (this.x === null) {
      this.x = x;
      this.dx = 0;
      this.t = t;
      return x;
    }
    const dt = t - this.t;
    if (!(dt > 0)) return this.x;
    this.t = t;
    this.dx += alpha(this.dCutoff, dt) * ((x - this.x) / dt - this.dx);
    this.x += alpha(this.minCutoff + this.beta * Math.abs(this.dx), dt) * (x - this.x);
    return this.x;
  }
}
function alpha(cutoff, dt) {
  const tau = 1 / (2 * Math.PI * cutoff);
  return 1 / (1 + tau / dt);
}

// Velocity of a 2D point: the least-squares slope of x(t) and y(t) over the samples of the last `window` seconds.
// A fixed ring of `cap` samples, so pushing never allocates.
export class Velocity {
  constructor(window = 0.12, cap = 24) {
    this.window = window;
    this.cap = cap;
    this.t = new Float64Array(cap);
    this.x = new Float64Array(cap);
    this.y = new Float64Array(cap);
    this.n = 0;
    this.i = 0; // next slot
    this.vx = 0;
    this.vy = 0;
  }
  reset() {
    this.n = this.i = 0;
    this.vx = this.vy = 0;
  }
  push(t, x, y) {
    this.t[this.i] = t;
    this.x[this.i] = x;
    this.y[this.i] = y;
    this.i = (this.i + 1) % this.cap;
    if (this.n < this.cap) this.n++;
    this._solve(t);
  }
  _solve(now) {
    let n = 0, mt = 0, mx = 0, my = 0;
    for (let k = 0; k < this.n; k++) {
      const j = (this.i - 1 - k + this.cap) % this.cap;
      if (k > 1 && now - this.t[j] > this.window) break;
      mt += this.t[j];
      mx += this.x[j];
      my += this.y[j];
      n++;
    }
    if (n < 2) return void (this.vx = this.vy = 0);
    mt /= n;
    mx /= n;
    my /= n;
    let stt = 0, stx = 0, sty = 0;
    for (let k = 0; k < n; k++) {
      const j = (this.i - 1 - k + this.cap) % this.cap,
        dt = this.t[j] - mt;
      stt += dt * dt;
      stx += dt * (this.x[j] - mx);
      sty += dt * (this.y[j] - my);
    }
    this.vx = stt > 0 ? stx / stt : 0;
    this.vy = stt > 0 ? sty / stt : 0;
  }
}

// Least-squares slope of the values v[key] against v.t over an array of samples (for recorded series).
export function lsSlope(samples, key, from = 0, to = samples.length) {
  const n = to - from;
  if (n < 2) return 0;
  let mt = 0, mv = 0;
  for (let i = from; i < to; i++) {
    mt += samples[i].t;
    mv += samples[i][key];
  }
  mt /= n;
  mv /= n;
  let num = 0, den = 0;
  for (let i = from; i < to; i++) {
    const dt = samples[i].t - mt;
    num += dt * (samples[i][key] - mv);
    den += dt * dt;
  }
  return den > 0 ? num / den : 0;
}
