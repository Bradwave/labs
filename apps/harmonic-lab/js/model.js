// Harmonic Lab · model.js
// Trigonometric polynomials z(t) = Σ c_k e^{ikt}, k = −N…N: a sum of arrows, each turning k times per lap.
export const N = 6;
export const KS = [0];
for (let k = 1; k <= N; k++) KS.push(k, -k);

/** Coefficients as a Map-like object { k: [re, im] }; missing ones are 0. */
export function at(c, t, upto = KS.length) {
  let x = 0,
    y = 0;
  for (const k of KS.slice(0, upto)) {
    const q = c[k];
    if (!q) continue;
    const a = Math.cos(k * t),
      b = Math.sin(k * t);
    x += q[0] * a - q[1] * b;
    y += q[0] * b + q[1] * a;
  }
  return [x, y];
}
/** The chain of arrows at time t, in the order 0, 1, −1, 2, −2, …: [{ k, from, to }]. */
export function chain(c, t) {
  const out = [];
  let p = [0, 0];
  for (const k of KS) {
    if (!c[k] || Math.hypot(...c[k]) < 1e-9) continue;
    const a = Math.cos(k * t),
      b = Math.sin(k * t),
      to = [p[0] + c[k][0] * a - c[k][1] * b, p[1] + c[k][0] * b + c[k][1] * a];
    out.push({ k, from: p, to });
    p = to;
  }
  return out;
}
/** The coefficient whose arrow, at time t, is the vector (x, y). */
export const coefficient = (k, t, x, y) => [x * Math.cos(k * t) + y * Math.sin(k * t), y * Math.cos(k * t) - x * Math.sin(k * t)];

/** Coefficients of a closed curve given by points equally spaced in time (the discrete Fourier transform). */
export function analyse(points) {
  const n = points.length,
    c = {};
  for (const k of KS) {
    let x = 0,
      y = 0;
    points.forEach(([u, v], j) => {
      const a = (-2 * Math.PI * k * j) / n;
      x += u * Math.cos(a) - v * Math.sin(a);
      y += u * Math.sin(a) + v * Math.cos(a);
    });
    if (Math.hypot(x, y) / n > 1e-3) c[k] = [x / n, y / n];
  }
  return c;
}

const r3 = (v) => +v.toFixed(3);
export const pack = (c) => KS.filter((k) => c[k] && Math.hypot(...c[k]) > 1e-9).map((k) => `${k}:${r3(c[k][0])},${r3(c[k][1])}`).join(";");
export function unpack(s) {
  const c = {};
  for (const part of String(s).split(";")) {
    const m = part.match(/^(-?\d+):(-?[\d.]+),(-?[\d.]+)$/);
    if (m && Math.abs(m[1]) <= N && Number.isFinite(+m[2]) && Number.isFinite(+m[3])) c[m[1]] = [+m[2], +m[3]];
  }
  return c;
}
