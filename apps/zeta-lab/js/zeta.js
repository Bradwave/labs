// Zeta Lab · zeta.js
// Riemann zeta function for complex s = [re, im] (pure module, no DOM).
// Re s ≥ ½: Dirichlet eta series with Borwein's acceleration, ζ = η / (1 − 2^(1−s)).
// Re s < ½: functional equation ζ(s) = 2^s π^(s−1) sin(πs/2) Γ(1−s) ζ(1−s), Γ by Lanczos.
// Accurate to about 1e-10 for |Im s| ≤ MAX_T; beyond that (or at the pole s = 1) the result is [NaN, NaN].

export const MAX_T = 150;

const mul = (a, b) => [a[0] * b[0] - a[1] * b[1], a[0] * b[1] + a[1] * b[0]];
const div = (a, b) => {
  const d = b[0] * b[0] + b[1] * b[1];
  return [(a[0] * b[0] + a[1] * b[1]) / d, (a[1] * b[0] - a[0] * b[1]) / d];
};
const exp = (a) => {
  const r = Math.exp(a[0]);
  return [r * Math.cos(a[1]), r * Math.sin(a[1])];
};
const sin = (a) => [Math.sin(a[0]) * Math.cosh(a[1]), Math.cos(a[0]) * Math.sinh(a[1])];

const LG = 7;
const LC = [
  0.99999999999980993, 676.5203681218851, -1259.1392167224028, 771.32342877765313, -176.61502916214059,
  12.507343278686905, -0.13857109526572012, 9.9843695780195716e-6, 1.5056327351493116e-7,
];
// Γ(z) for complex z (Lanczos, reflection for Re z < ½)
export function gamma(z) {
  if (z[0] < 0.5) {
    const s = sin([Math.PI * z[0], Math.PI * z[1]]);
    return div([Math.PI, 0], mul(s, gamma([1 - z[0], -z[1]])));
  }
  const x = [z[0] - 1, z[1]];
  let a = [LC[0], 0];
  for (let i = 1; i < LG + 2; i++) {
    const d = div([LC[i], 0], [x[0] + i, x[1]]);
    a = [a[0] + d[0], a[1] + d[1]];
  }
  const tt = [x[0] + LG + 0.5, x[1]];
  // sqrt(2π) · tt^(x+½) · e^(−tt) · a
  const lnT = [Math.log(Math.hypot(tt[0], tt[1])), Math.atan2(tt[1], tt[0])];
  const p = exp(mul([x[0] + 0.5, x[1]], lnT));
  const e = exp([-tt[0], -tt[1]]);
  const r = mul(mul(p, e), a);
  const k = Math.sqrt(2 * Math.PI);
  return [k * r[0], k * r[1]];
}

// cache of the Borwein weights per n: w_k = (d_n − d_k)/d_n, k = 0..n−1
const wCache = new Map();
function weights(n) {
  let w = wCache.get(n);
  if (w) return w;
  const t = new Float64Array(n + 1);
  t[0] = 1;
  for (let i = 0; i < n; i++) t[i + 1] = (t[i] * 4 * (n + i) * (n - i)) / ((2 * i + 1) * (2 * i + 2));
  let D = 0;
  for (let i = 0; i <= n; i++) D += t[i];
  w = new Float64Array(n);
  let acc = 0; // Σ_{i≤k} t_i
  for (let k = 0; k < n; k++) {
    acc += t[k];
    w[k] = (D - acc) / D;
  }
  wCache.set(n, w);
  return w;
}
const LN = new Float64Array(2000);
for (let k = 1; k < LN.length; k++) LN[k] = Math.log(k);

function zetaRight(sr, si) {
  const n = Math.min(400, Math.ceil(2.1 * Math.abs(si)) + 34);
  const w = weights(n);
  let er = 0,
    ei = 0;
  for (let k = 0; k < n; k++) {
    // (−1)^k w_k (k+1)^(−s)
    const L = LN[k + 1],
      m = Math.exp(-sr * L) * w[k] * (k & 1 ? -1 : 1),
      ph = -si * L;
    er += m * Math.cos(ph);
    ei += m * Math.sin(ph);
  }
  // η(s) = Σ (−1)^k /(k+1)^s with weights normalised so that the first weight is 1; η = −(1/d_n)Σ … → sign handled by w
  const eta = [er, ei];
  const l2 = Math.LN2 * (1 - sr),
    ph = -Math.LN2 * si;
  const den = [1 - Math.exp(l2) * Math.cos(ph), -Math.exp(l2) * Math.sin(ph)];
  return div(eta, den);
}

export function zeta(s) {
  const sr = s[0],
    si = s[1];
  if (!Number.isFinite(sr) || !Number.isFinite(si) || Math.abs(si) > MAX_T) return [NaN, NaN];
  if (sr === 1 && si === 0) return [NaN, NaN];
  if (sr === 0 && si === 0) return [-0.5, 0];
  if (sr >= 0.5) return zetaRight(sr, si);
  const z = zetaRight(1 - sr, -si);
  const f = exp([Math.LN2 * sr + (sr - 1) * Math.log(Math.PI), si * Math.LN2 + si * Math.log(Math.PI)]);
  const sn = sin([(Math.PI * sr) / 2, (Math.PI * si) / 2]);
  const g = gamma([1 - sr, -si]);
  return mul(mul(mul(f, sn), g), z);
}

// imaginary parts of the first non-trivial zeros (on Re s = ½)
export const ZEROS = [
  14.134725142, 21.02203964, 25.010857580, 30.424876126, 32.935061588, 37.586178159, 40.918719012, 43.327073281,
  48.005150881, 49.773832478,
];

// modulus and argument helpers for the colour map
export const abs = (a) => Math.hypot(a[0], a[1]);
export const arg = (a) => Math.atan2(a[1], a[0]);
