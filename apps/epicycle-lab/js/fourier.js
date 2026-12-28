// Epicycle Lab · fourier.js
// The discrete Fourier transform of a closed curve z_k = x_k + i y_k and the sums that rebuild it. Pure, no DOM.
//   c_n = (1/M) Σ z_k e^{-2πi nk/M}      z(t) = Σ c_n e^{int}
const TAU = 2 * Math.PI;
export const MAX_TERMS = 4000;

// The order in which the terms are added: 0, 1, −1, 2, −2, … With M samples there are only M different terms; for M
// even the last one is −M/2 (the same as M/2 on the samples).
export function frequencies(M, count = M) {
  const out = [];
  const max = Math.min(M, count);
  for (let k = 0; out.length < max; k++) {
    if (k === 0) out.push(0);
    else {
      if (2 * k < M) out.push(k);
      if (out.length < max) out.push(-k);
    }
  }
  return out;
}

// Coefficients [{ n, re, im, r, phi }] in the order of frequencies(). The angles nk/M repeat with period M, so one
// table of M sines and cosines is enough; n and −n use the same four sums, so they are found together.
export function dft(pts, count = MAX_TERMS) {
  const M = pts.length;
  if (!M) return [];
  const cos = new Float64Array(M),
    sin = new Float64Array(M),
    xs = new Float64Array(M),
    ys = new Float64Array(M);
  for (let j = 0; j < M; j++) {
    cos[j] = Math.cos((TAU * j) / M);
    sin[j] = Math.sin((TAU * j) / M);
    xs[j] = pts[j].x;
    ys[j] = pts[j].y;
  }
  const coeff = (n, a, b) => {
    const re = a / M,
      im = b / M;
    return { n, re, im, r: Math.hypot(re, im), phi: Math.atan2(im, re) };
  };
  // the four sums at frequency h; the accumulators are locals of this function, which is what makes it fast
  const sums = (h) => {
    let xc = 0,
      xs1 = 0,
      yc = 0,
      ys1 = 0;
    for (let k = 0, j = 0; k < M; k++) {
      const c = cos[j],
        s = sin[j],
        x = xs[k],
        y = ys[k];
      xc += x * c;
      xs1 += x * s;
      yc += y * c;
      ys1 += y * s;
      j += h;
      if (j >= M) j -= M;
    }
    return [xc, xs1, yc, ys1];
  };
  let h = -1,
    q;
  return frequencies(M, Math.min(count, MAX_TERMS)).map((n) => {
    if (Math.abs(n) !== h) q = sums((h = Math.abs(n)));
    return n < 0 ? coeff(n, q[0] - q[3], q[2] + q[1]) : coeff(n, q[0] + q[3], q[2] - q[1]);
  });
}

// The same coefficients with the largest first; c_0, the centre, stays the first of all
export const byAmplitude = (coeffs) => coeffs.slice(0, 1).concat(coeffs.slice(1).sort((a, b) => b.r - a.r));

// How far the curve of the first N terms is from the points, on average (root mean square). By Parseval's theorem the
// mean of |z_k|² is the sum of all the |c_n|², so what is missing is the sum of the terms left out.
export function residual(pts, coeffs, N) {
  if (!pts.length) return 0;
  if (N >= pts.length) return 0;
  let left = 0;
  if (coeffs.length === pts.length) for (let i = N; i < coeffs.length; i++) left += coeffs[i].r ** 2;
  else {
    for (const p of pts) left += p.x * p.x + p.y * p.y;
    left /= pts.length;
    for (let i = 0; i < N && i < coeffs.length; i++) left -= coeffs[i].r ** 2;
  }
  return Math.sqrt(Math.max(0, left));
}

// The point drawn at angle t by the first N terms
export function evaluate(coeffs, N, t) {
  let x = 0,
    y = 0;
  for (let i = 0; i < N && i < coeffs.length; i++) {
    const a = coeffs[i].n * t + coeffs[i].phi;
    x += coeffs[i].r * Math.cos(a);
    y += coeffs[i].r * Math.sin(a);
  }
  return { x, y };
}

// The chain of circles at angle t: joints[0] is the origin, joints[i + 1] the end of the i-th vector
export function chain(coeffs, N, t) {
  const out = [{ x: 0, y: 0 }];
  let x = 0,
    y = 0;
  for (let i = 0; i < N && i < coeffs.length; i++) {
    const a = coeffs[i].n * t + coeffs[i].phi;
    x += coeffs[i].r * Math.cos(a);
    y += coeffs[i].r * Math.sin(a);
    out.push({ x, y });
  }
  return out;
}

// Fill pre-allocated Float64Arrays (jx, jy) with the chain of circles at angle t; returns the number of terms summed
export function chainInto(coeffs, N, t, jx, jy) {
  const count = Math.min(N, coeffs.length);
  let x = 0,
    y = 0;
  jx[0] = 0;
  jy[0] = 0;
  for (let i = 0; i < count; i++) {
    const c = coeffs[i],
      a = c.n * t + c.phi;
    x += c.r * Math.cos(a);
    y += c.r * Math.sin(a);
    jx[i + 1] = x;
    jy[i + 1] = y;
  }
  return count;
}

// Add (sign = 1) or subtract (sign = -1) terms [from, to) into flat Float64Arrays xs, ys of length S.
export function traceAdd(xs, ys, coeffs, from, to, dt, sign = 1) {
  const S = xs.length,
    end = Math.min(to, coeffs.length);
  for (let i = Math.max(0, from); i < end; i++) {
    const c = coeffs[i],
      cr = Math.cos(c.n * dt),
      ci = Math.sin(c.n * dt);
    let re = c.re * sign,
      im = c.im * sign;
    for (let s = 0; s < S; s++) {
      xs[s] += re;
      ys[s] += im;
      const r = re * cr - im * ci;
      im = re * ci + im * cr;
      re = r;
    }
  }
}

// The curve of the first N terms, one point every dt from t = 0 (the last one before 2π). Every vector turns by the
// same angle at each step, so it is a product and not a new sine and cosine.
export function trace(coeffs, N, dt) {
  const S = Math.max(1, Math.ceil(TAU / dt - 1e-6));
  const xs = new Float64Array(S),
    ys = new Float64Array(S);
  traceAdd(xs, ys, coeffs, 0, N, dt, 1);
  return Array.from(xs, (x, s) => ({ x, y: ys[s] }));
}

// The curve wound at frequency n: z_k e^{-2πi nk/M}. The mean of its points is c_n.
export function wind(pts, n) {
  const M = pts.length;
  return pts.map((p, k) => {
    const a = (-TAU * n * k) / M,
      c = Math.cos(a),
      s = Math.sin(a);
    return { x: p.x * c - p.y * s, y: p.x * s + p.y * c };
  });
}

// Where the pen is at angle t on the drawing itself (z) and on the wound curve (w), between two samples as well
export function windAt(pts, n, t, closed) {
  const M = pts.length,
    u = (t / TAU) * M,
    k = Math.min(M - 1, Math.floor(u)),
    f = u - k;
  const a = pts[k],
    b = pts[k + 1] || (closed ? pts[0] : a);
  const z = { x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f },
    c = Math.cos(n * t),
    s = Math.sin(n * t);
  return { k, z, w: { x: z.x * c + z.y * s, y: z.y * c - z.x * s } };
}

// ---------- sliders: fine for small numbers, coarse for large ones ----------
// u in 0…1 ↔ a number of terms in 1…max
export const termsAt = (u, max) => 1 + Math.round(Math.pow(u, 3) * (max - 1));
export const termsPos = (N, max) => (max > 1 ? Math.cbrt((N - 1) / (max - 1)) : 0);
// u in −1…1 ↔ a frequency in −max…max
export const freqAt = (u, max) => Math.sign(u) * Math.round(Math.pow(Math.abs(u), 3) * max) || 0;
export const freqPos = (n, max) => (max > 0 ? Math.sign(n) * Math.cbrt(Math.abs(n) / max) : 0);
