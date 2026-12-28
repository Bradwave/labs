// Signal Lab · model.js
// A signal made of a few pieces, sampled over 4 s around t = 0, and the ways to look at it: Fourier transform, filter, winding,
// time–frequency distributions. Frequencies in Hz, low enough to see the oscillations; the sound multiplies them. Tested in Node.
export const T = 4; // s, from −2 to 2
export const N = 512;
export const FS = N / T;
export const FMAX = 24; // Hz, the highest frequency shown
const TOP = 48; // Hz: harmonics above this are left out, so nothing folds back
const TAU = 2 * Math.PI;
export const times = Float64Array.from({ length: N }, (_, i) => (i - N / 2) / FS);

/** The harmonics of a shape: [k, amplitude]. */
export function harmonics(kind, f) {
  if (kind === "sine" || kind === "chirp") return [[1, 1]];
  const out = [];
  for (let k = 1; k * f <= TOP && k < 200; k++) {
    if (kind === "square" && k % 2) out.push([k, 4 / Math.PI / k]);
    if (kind === "tri" && k % 2) out.push([k, ((k % 4 === 1 ? 1 : -1) * 8) / Math.PI ** 2 / (k * k)]);
    if (kind === "saw") out.push([k, ((k % 2 ? 1 : -1) * 2) / Math.PI / k]);
  }
  return out;
}
/**
 * How loud a piece { env, t0, w } is at time t: always, a Gaussian of standard deviation w/2, on for a time w, or a note:
 * struck at t0, it is down to 6% after w.
 */
export function envelope({ env, t0, w }, t) {
  if (env === "gauss") return Math.exp(-((t - t0) ** 2) / (2 * (w / 2) ** 2));
  if (env === "box") return Math.abs(t - t0) <= w / 2 ? 1 : 0;
  if (env === "note") {
    const u = (t - t0) / w;
    return u < 0 ? 0 : u < RISE ? u / RISE : Math.exp(-3 * (u - RISE));
  }
  return 1;
}
/** The part of w in which a note reaches its top. */
export const RISE = 0.06;
/** Height of the main peak that a piece makes in the spectrum by itself: its share of time × its first harmonic × a. */
export function peakOf(c) {
  let sum = 0;
  for (const t of times) sum += envelope(c, t);
  return (c.a * Math.abs(harmonics(c.kind, c.f)[0][1]) * sum) / N;
}
/** Phase in turns and frequency at t; ph is the phase in degrees at t = 0. A chirp goes from f to f2 over the whole duration. */
export function phase({ kind, f, f2, ph = 0 }, t) {
  if (kind !== "chirp") return [f * t + ph / 360, f];
  const s = (f2 - f) / T;
  return [((f + f2) / 2) * t + (s * t * t) / 2 + ph / 360, (f + f2) / 2 + s * t];
}
export const valueAt = (c, t) => {
  const e = envelope(c, t);
  if (!e) return 0;
  const [p] = phase(c, t);
  return c.a * e * harmonics(c.kind, c.f).reduce((s, [k, b]) => s + b * Math.sin(TAU * k * p), 0);
};
// noise that is the same every time, so a link shows the same picture
function noiseSource(seed = 7) {
  let s = seed;
  const u = () => ((s = (s * 48271) % 2147483647), s / 2147483647);
  return () => Math.sqrt(-2 * Math.log(u())) * Math.cos(TAU * u());
}
/** The pieces as a string for the link, and back. What has its usual value at the end of a piece is left out. */
export const KINDS = ["sine", "square", "tri", "saw", "chirp"];
export const ENVS = ["all", "gauss", "box", "note"];
export const MOST = 6; // pieces
export const FIELDS = ["kind", "f", "a", "env", "t0", "w", "f2", "ph", "off"];
export const USUAL = { kind: "sine", f: 5, a: 1, env: "all", t0: 0, w: 1, f2: 15, ph: 0, off: 0 };
export const write = (parts) =>
  parts
    .map((c) => {
      const p = FIELDS.map((k) => (typeof c[k] === "string" ? c[k] : +(+c[k]).toFixed(2)));
      while (p.length > 4 && p.at(-1) === USUAL[FIELDS[p.length - 1]]) p.pop();
      return p.join(",");
    })
    .join(";");
export const read = (s) =>
  s
    .split(";")
    .map((p) => p.split(","))
    .filter((p) => KINDS.includes(p[0]) && Number.isFinite(+p[1]))
    .slice(0, MOST)
    .map((p) => {
      const c = { ...USUAL, kind: p[0], env: ENVS.includes(p[3]) ? p[3] : "all" };
      FIELDS.forEach((k, i) => typeof USUAL[k] === "number" && p[i] !== undefined && Number.isFinite(+p[i]) && (c[k] = +p[i]));
      c.w = Math.max(0.05, c.w);
      return c;
    });
export function build(parts, noise = 0) {
  const x = new Float64Array(N),
    rnd = noiseSource();
  for (const c of parts) {
    const H = harmonics(c.kind, c.f);
    times.forEach((t, i) => {
      const e = envelope(c, t);
      if (!e) return;
      const [p] = phase(c, t);
      let v = 0;
      for (const [k, b] of H) v += b * Math.sin(TAU * k * p);
      x[i] += c.a * e * v;
    });
  }
  if (noise) for (let i = 0; i < N; i++) x[i] += noise * rnd();
  return x;
}

/** ∫ x(t) e^(−2πi f t) dt × 2/T, so a sine of amplitude a that lasts all the time gives |F| = a at its frequency. */
export function transform(x, f) {
  const c = Math.cos(TAU * f / FS),
    s = -Math.sin(TAU * f / FS);
  let pr = Math.cos(TAU * f * times[0]),
    pi = -Math.sin(TAU * f * times[0]),
    re = 0,
    im = 0;
  for (let i = 0; i < N; i++) {
    re += x[i] * pr;
    im += x[i] * pi;
    [pr, pi] = [pr * c - pi * s, pr * s + pi * c];
  }
  const k = 2 / N;
  return [re * k, im * k];
}
/** The signal wound around the origin f times a second, clockwise from its beginning: FINE points a sample, so it stays round. */
export const FINE = 4;
export function wound(x, f) {
  const pts = [];
  for (let i = 0; i < N; i++) {
    const [p, a, b, q] = [x[i - 1] ?? x[i], x[i], x[i + 1] ?? x[i], x[i + 2] ?? x[i + 1] ?? x[i]];
    for (let k = 0; k < FINE; k++) {
      const s = k / FINE,
        v = a + (s / 2) * (b - p + s * (2 * p - 5 * a + 4 * b - q + s * (3 * (a - b) + q - p))), // Catmull–Rom
        u = -TAU * f * (times[i] + T / 2 + s / FS);
      pts.push([v * Math.cos(u), v * Math.sin(u)]);
    }
  }
  return pts;
}
/** With the clock started at the beginning of the signal (t = −2) the same number turns by 4πf: the one the winding shows. */
export function turned([re, im], f) {
  const a = -TAU * f * (T / 2);
  return [re * Math.cos(a) - im * Math.sin(a), re * Math.sin(a) + im * Math.cos(a)];
}
const SP_FFT = 8192;
const spRe = new Float64Array(SP_FFT);
const spIm = new Float64Array(SP_FFT);
export function spectrum(x, n = 480, fmax = FMAX) {
  const half = N >> 1,
    mask = SP_FFT - 1,
    scale = 2 / N;
  spRe.fill(0);
  spIm.fill(0);
  // center t = 0 at index 0 so the zero-padded FFT matches transform(x, f) smoothly across bins
  for (let i = 0; i < half; i++) {
    spRe[i] = x[half + i];
    spRe[SP_FFT - half + i] = x[i];
  }
  fft(spRe, spIm);
  const out = new Array(n + 1);
  for (let i = 0; i <= n; i++) {
    const f = (i / n) * fmax,
      u = (f * SP_FFT) / FS,
      k = Math.floor(u),
      t = u - k,
      t1 = t - 1,
      t2 = t - 2,
      tp = t + 1,
      w0 = (-t * t1 * t2) / 6,
      w1 = (tp * t1 * t2) / 2,
      w2 = (-tp * t * t2) / 2,
      w3 = (tp * t * t1) / 6,
      k0 = (k - 1) & mask,
      k1 = k & mask,
      k2 = (k + 1) & mask,
      k3 = (k + 2) & mask,
      re = scale * (w0 * spRe[k0] + w1 * spRe[k1] + w2 * spRe[k2] + w3 * spRe[k3]),
      im = scale * (w0 * spIm[k0] + w1 * spIm[k1] + w2 * spIm[k2] + w3 * spIm[k3]);
    out[i] = { f, re, im, m: Math.hypot(re, im) };
  }
  return out;
}

const twiddles = new Map();
const bitRev = new Map();
/** In-place FFT of a length that is a power of two. */
export function fft(re, im, inverse = false) {
  const n = re.length;
  let rev = bitRev.get(n);
  if (!rev) {
    rev = new Int32Array(n);
    for (let i = 1, j = 0; i < n; i++) {
      let bit = n >> 1;
      for (; j & bit; bit >>= 1) j ^= bit;
      j ^= bit;
      rev[i] = j;
    }
    bitRev.set(n, rev);
  }
  for (let i = 1; i < n; i++) {
    const j = rev[i];
    if (i < j) {
      let tmp = re[i];
      re[i] = re[j];
      re[j] = tmp;
      tmp = im[i];
      im[i] = im[j];
      im[j] = tmp;
    }
  }
  for (let len = 2; len <= n; len <<= 1) {
    const half = len >> 1;
    let tw = twiddles.get(half);
    if (!tw) {
      const c = new Float64Array(half),
        s = new Float64Array(half),
        si = new Float64Array(half),
        a = -TAU / len;
      for (let k = 0; k < half; k++) {
        c[k] = Math.cos(a * k);
        s[k] = Math.sin(a * k);
        si[k] = -s[k];
      }
      twiddles.set(half, (tw = { c, s, si }));
    }
    const tc = tw.c,
      ts = inverse ? tw.si : tw.s;
    for (let i = 0; i < n; i += len) {
      for (let k = 0; k < half; k++) {
        const c = tc[k],
          s = ts[k],
          p = i + k,
          q = p + half,
          rq = re[q],
          iq = im[q],
          x = rq * c - iq * s,
          y = rq * s + iq * c;
        re[q] = re[p] - x;
        im[q] = im[p] - y;
        re[p] += x;
        im[p] += y;
      }
    }
  }
  if (inverse) {
    const invN = 1 / n;
    for (let i = 0; i < n; i++) {
      re[i] *= invN;
      im[i] *= invN;
    }
  }
}
/** How much of a frequency goes through: filter { shape: "gauss" | "box", fc, fw, stop }. */
export function gain({ shape, fc, fw, stop }, f) {
  const d = Math.abs(Math.abs(f) - fc),
    g = shape === "box" ? (d <= fw / 2 ? 1 : 0) : Math.exp(-(d * d) / (2 * (fw / 2) ** 2));
  return stop ? 1 - g : g;
}
/** The filtered signal, and the share of the energy that is left. */
export function filtered(x, flt) {
  const re = Float64Array.from(x),
    im = new Float64Array(N);
  fft(re, im);
  let all = 0,
    kept = 0;
  for (let i = 0; i < N; i++) {
    const f = (i <= N / 2 ? i : i - N) / T,
      g = gain(flt, f),
      e = re[i] ** 2 + im[i] ** 2;
    all += e;
    kept += g * g * e;
    re[i] *= g;
    im[i] *= g;
  }
  fft(re, im, true);
  return { x: re, kept: all ? kept / all : 0 };
}
/** The analytic signal: same thing without its negative frequencies. */
export function analytic(x) {
  const re = Float64Array.from(x),
    im = new Float64Array(N);
  fft(re, im);
  for (let i = 1; i < N; i++) {
    const g = i < N / 2 ? 2 : i === N / 2 ? 1 : 0;
    re[i] *= g;
    im[i] *= g;
  }
  fft(re, im, true);
  return [re, im];
}

/** Standard deviation of the window at frequency f: fixed, or (wavelet) shorter for high frequencies, equal to sigma at 6 Hz. */
export const sigmaAt = (how, sigma, f) => (how === "wave" ? Math.min(1.2, (sigma * 6) / Math.max(f, 0.5)) : sigma);
/** |transform| of what a Gaussian window centred at tw lets see, at frequency f. */
export function shortTime(x, tw, f, sigma) {
  const a = Math.max(0, Math.ceil((tw - 3.2 * sigma) * FS + N / 2)),
    b = Math.min(N - 1, Math.floor((tw + 3.2 * sigma) * FS + N / 2));
  const c = Math.cos(TAU * f / FS),
    s = -Math.sin(TAU * f / FS);
  let pr = 1,
    pi = 0,
    re = 0,
    im = 0;
  for (let i = a; i <= b; i++) {
    const w = x[i] * Math.exp(-((times[i] - tw) ** 2) / (2 * sigma * sigma));
    re += w * pr;
    im += w * pi;
    const npr = pr * c - pi * s;
    pi = pr * s + pi * c;
    pr = npr;
  }
  return (2 * Math.hypot(re, im)) / FS / (sigma * Math.sqrt(TAU));
}

const TF_FFT = 1024;
const WIG_FFT = 512;
const WAVE_FFT = 1024;
const tfRe = new Float64Array(TF_FFT);
const tfIm = new Float64Array(TF_FFT);
const wigRe = new Float64Array(WIG_FFT);
const wigIm = new Float64Array(WIG_FFT);
const waveXRe = new Float64Array(WAVE_FFT);
const waveXIm = new Float64Array(WAVE_FFT);
const waveBufRe = new Float64Array(WAVE_FFT);
const waveBufIm = new Float64Array(WAVE_FFT);
const SQRT_TAU = Math.sqrt(TAU);

function lagrangeGrid(rows, fftSize, scaleF = 1) {
  const mask = fftSize - 1,
    k0 = new Int32Array(rows),
    k1 = new Int32Array(rows),
    k2 = new Int32Array(rows),
    k3 = new Int32Array(rows),
    w0 = new Float64Array(rows),
    w1 = new Float64Array(rows),
    w2 = new Float64Array(rows),
    w3 = new Float64Array(rows);
  for (let j = 0; j < rows; j++) {
    const f = ((j + 0.5) / rows) * FMAX,
      u = (scaleF * f * fftSize) / FS,
      k = Math.floor(u),
      t = u - k,
      t1 = t - 1,
      t2 = t - 2,
      tp = t + 1;
    k0[j] = (k - 1) & mask;
    k1[j] = k & mask;
    k2[j] = (k + 1) & mask;
    k3[j] = (k + 2) & mask;
    w0[j] = (-t * t1 * t2) / 6;
    w1[j] = (tp * t1 * t2) / 2;
    w2[j] = (-tp * t * t2) / 2;
    w3[j] = (tp * t * t1) / 6;
  }
  return { k0, k1, k2, k3, w0, w1, w2, w3 };
}

function stftColumn(x, tw, sig, grid, dst) {
  const a = Math.max(0, Math.ceil((tw - 3.2 * sig) * FS + N / 2)),
    b = Math.min(N - 1, Math.floor((tw + 3.2 * sig) * FS + N / 2)),
    rows = dst.length;
  if (a > b) {
    dst.fill(0);
    return;
  }
  const mid = (a + b) >> 1,
    mask = TF_FFT - 1,
    inv2s2 = 1 / (2 * sig * sig),
    scale = 2 / (FS * sig * SQRT_TAU);
  tfRe.fill(0);
  tfIm.fill(0);
  for (let m = a; m <= b; m++) {
    const dt = times[m] - tw;
    tfRe[(m - mid) & mask] = x[m] * Math.exp(-dt * dt * inv2s2);
  }
  fft(tfRe, tfIm);
  const { k0, k1, k2, k3, w0, w1, w2, w3 } = grid;
  for (let j = 0; j < rows; j++) {
    const vr = w0[j] * tfRe[k0[j]] + w1[j] * tfRe[k1[j]] + w2[j] * tfRe[k2[j]] + w3[j] * tfRe[k3[j]],
      vi = w0[j] * tfIm[k0[j]] + w1[j] * tfIm[k1[j]] + w2[j] * tfIm[k2[j]] + w3[j] * tfIm[k3[j]];
    dst[j] = scale * Math.hypot(vr, vi);
  }
}

/**
 * A picture of time (columns) and frequency (rows, from 0 to FMAX): how = "gabor", "double" (the geometric mean of a long and a
 * short window), "wave" (window shorter where the frequency is high) or "wigner" (Wigner–Ville, smoothed by the window; it has
 * negative values). Values divided by the largest one.
 */
export function timeFrequency(x, how, sigma, cols = 150, rows = 110) {
  const out = new Float32Array(cols * rows);
  let top = 1e-9;
  if (how === "wigner") {
    const z = analytic(x),
      z0 = z[0],
      z1 = z[1],
      maxM = Math.min(Math.ceil(2.5 * sigma * FS), 110),
      win = new Float64Array(maxM + 1),
      inv2s2 = 1 / (2 * sigma * sigma);
    for (let m = 0; m <= maxM; m++) {
      const dt = m / FS;
      win[m] = Math.exp(-dt * dt * inv2s2);
    }
    const { k0, k1, k2, k3, w0, w1, w2, w3 } = lagrangeGrid(rows, WIG_FFT, 2);
    for (let i = 0; i < cols; i++) {
      const tw = ((i + 0.5) / cols - 0.5) * T,
        n0 = Math.round(tw * FS + N / 2),
        M = Math.min(maxM, n0, N - 1 - n0);
      if (M < 0) continue;
      wigRe.fill(0);
      wigIm.fill(0);
      wigRe[0] = (z0[n0] * z0[n0] + z1[n0] * z1[n0]) * win[0];
      for (let m = 1; m <= M; m++) {
        const p = n0 + m,
          q = n0 - m,
          w = win[m],
          zp0 = z0[p],
          zp1 = z1[p],
          zq0 = z0[q],
          zq1 = z1[q],
          kr = (zp0 * zq0 + zp1 * zq1) * w,
          ki = (zp1 * zq0 - zp0 * zq1) * w;
        wigRe[m] = kr;
        wigIm[m] = ki;
        wigRe[WIG_FFT - m] = kr;
        wigIm[WIG_FFT - m] = -ki;
      }
      fft(wigRe, wigIm);
      for (let j = 0; j < rows; j++) {
        const v = w0[j] * wigRe[k0[j]] + w1[j] * wigRe[k1[j]] + w2[j] * wigRe[k2[j]] + w3[j] * wigRe[k3[j]];
        out[j * cols + i] = v;
        const av = Math.abs(v);
        if (av > top) top = av;
      }
    }
  } else if (how === "wave") {
    waveXRe.fill(0);
    waveXIm.fill(0);
    for (let i = 0; i < N; i++) waveXRe[i] = x[i];
    fft(waveXRe, waveXIm);
    const colN0 = new Int32Array(cols),
      colN1 = new Int32Array(cols),
      colF = new Float64Array(cols),
      dfBin = FS / WAVE_FFT,
      half = WAVE_FFT >> 1,
      mask = WAVE_FFT - 1;
    for (let i = 0; i < cols; i++) {
      const u = Math.max(0, Math.min(N - 1, ((i + 0.5) / cols) * N)),
        n0 = Math.min(N - 1, Math.floor(u));
      colN0[i] = n0;
      colN1[i] = Math.min(N - 1, n0 + 1);
      colF[i] = u - n0;
    }
    for (let j = 0; j < rows; j++) {
      const f = ((j + 0.5) / rows) * FMAX,
        sj = sigmaAt("wave", sigma, f),
        c2 = 2 * Math.PI * Math.PI * sj * sj,
        rad = Math.min(half, Math.ceil(0.95 / (sj * dfBin)) + 2),
        kc = Math.round(f / dfBin);
      waveBufRe.fill(0);
      waveBufIm.fill(0);
      for (let d = -rad; d <= rad; d++) {
        const b = kc + d;
        if (b <= -half || b > half) continue;
        const k = b & mask,
          df = b * dfBin - f,
          g = 2 * Math.exp(-c2 * df * df);
        waveBufRe[k] = waveXRe[k] * g;
        waveBufIm[k] = waveXIm[k] * g;
      }
      fft(waveBufRe, waveBufIm, true);
      const rowOff = j * cols;
      for (let i = 0; i < cols; i++) {
        const n0 = colN0[i],
          n1 = colN1[i],
          v0 = Math.hypot(waveBufRe[n0], waveBufIm[n0]),
          v1 = Math.hypot(waveBufRe[n1], waveBufIm[n1]),
          v = v0 + colF[i] * (v1 - v0);
        out[rowOff + i] = v;
        if (v > top) top = v;
      }
    }
  } else {
    const grid = lagrangeGrid(rows, TF_FFT, 1),
      colA = new Float64Array(rows),
      colB = how === "double" ? new Float64Array(rows) : null;
    for (let i = 0; i < cols; i++) {
      const tw = ((i + 0.5) / cols - 0.5) * T;
      if (colB) {
        stftColumn(x, tw, sigma * 2, grid, colA);
        stftColumn(x, tw, sigma / 2, grid, colB);
        for (let j = 0; j < rows; j++) {
          const v = Math.sqrt(colA[j] * colB[j]);
          out[j * cols + i] = v;
          if (v > top) top = v;
        }
      } else {
        stftColumn(x, tw, sigma, grid, colA);
        for (let j = 0; j < rows; j++) {
          const v = colA[j];
          out[j * cols + i] = v;
          if (v > top) top = v;
        }
      }
    }
  }
  for (let i = 0; i < out.length; i++) out[i] /= top;
  return { cols, rows, v: out, top };
}

const WAVE_TBL = 2048;
/** The sound: the same pieces with every frequency × mult, through the filter if there is one (piece by piece). */
export function render(parts, noise, flt, mult = 55, rate = 22050) {
  const n = Math.round(T * rate),
    y = new Float32Array(n),
    rnd = noiseSource(),
    tab = new Float32Array(WAVE_TBL + 1);
  for (const c of parts) {
    const H = harmonics(c.kind, c.f);
    if (c.kind === "chirp") {
      const s = (c.f2 - c.f) / T,
        fmid = (c.f + c.f2) / 2,
        ph0 = (c.ph || 0) / 360,
        a = c.a;
      for (let i = 0; i < n; i++) {
        const t = i / rate - T / 2,
          e = envelope(c, t);
        if (!e) continue;
        const p = fmid * t + 0.5 * s * t * t + ph0,
          g = flt ? gain(flt, fmid + s * t) : 1;
        if (g) y[i] += a * e * g * Math.sin(TAU * ((p * mult) % 1));
      }
      continue;
    }
    const weights = [];
    for (let h = 0; h < H.length; h++) {
      const [k, b] = H[h],
        w = c.a * b * (flt ? gain(flt, k * c.f) : 1);
      if (w) weights.push([k, w]);
    }
    if (!weights.length) continue;
    for (let j = 0; j < WAVE_TBL; j++) {
      const a = (TAU * j) / WAVE_TBL;
      let v = 0;
      for (let h = 0; h < weights.length; h++) v += weights[h][1] * Math.sin(weights[h][0] * a);
      tab[j] = v;
    }
    tab[WAVE_TBL] = tab[0];
    const du = (c.f * mult) / rate,
      step = (du - Math.floor(du)) * WAVE_TBL,
      ph0 = (c.ph || 0) / 360;
    let i0 = 0,
      i1 = n - 1;
    if (c.env === "box") {
      i0 = Math.max(0, Math.ceil((c.t0 - c.w / 2 + T / 2) * rate));
      i1 = Math.min(n - 1, Math.floor((c.t0 + c.w / 2 + T / 2) * rate));
    } else if (c.env === "note") {
      i0 = Math.max(0, Math.ceil((c.t0 + T / 2) * rate));
    }
    if (i0 > i1) continue;
    const u0 = (c.f * (i0 / rate - T / 2) + ph0) * mult;
    let pos = (((u0 % 1) + 1) % 1) * WAVE_TBL;
    if (c.env === "all" || c.env === "box") {
      for (let i = i0; i <= i1; i++) {
        const idx = pos | 0;
        y[i] += tab[idx] + (pos - idx) * (tab[idx + 1] - tab[idx]);
        pos += step;
        if (pos >= WAVE_TBL) pos -= WAVE_TBL;
      }
    } else {
      for (let i = i0; i <= i1; i++) {
        const e = envelope(c, i / rate - T / 2);
        if (e) {
          const idx = pos | 0;
          y[i] += e * (tab[idx] + (pos - idx) * (tab[idx + 1] - tab[idx]));
        }
        pos += step;
        if (pos >= WAVE_TBL) pos -= WAVE_TBL;
      }
    }
  }
  if (noise && !flt) for (let i = 0; i < n; i++) y[i] += noise * rnd() * 0.5;
  let top = 1;
  for (let i = 0; i < n; i++) {
    const av = Math.abs(y[i]);
    if (av > top) top = av;
  }
  // soft ends, no clicks
  for (let i = 0; i < n; i++) y[i] *= Math.min(1, i / 400, (n - i) / 400) / top;
  return y;
}

/** Orthographic projection: yaw around the vertical axis, then pitch. [right, up, towards us] */
export function project([x, y, z], yaw, pitch) {
  const a = x * Math.cos(yaw) - z * Math.sin(yaw),
    b = x * Math.sin(yaw) + z * Math.cos(yaw);
  return [a, y * Math.cos(pitch) - b * Math.sin(pitch), y * Math.sin(pitch) + b * Math.cos(pitch)];
}

/**
 * The peaks of a spectrum, highest first: { f, m }. A signal that lasts 4 s spreads each frequency into a comb of small side
 * lobes, 1/(πTΔf) of the peak at most: what is not clearly above the lobes of a higher peak is left out.
 */
export function peaks(sp, most = 8) {
  const top = Math.max(...sp.map((q) => q.m)),
    out = [];
  for (let i = 1; i < sp.length - 1; i++) {
    const [a, b, c] = [sp[i - 1].m, sp[i].m, sp[i + 1].m];
    if (b < 0.06 * top || b < 1e-3 || b < a || b <= c) continue;
    const s = (a - c) / (2 * (a - 2 * b + c) || 1);
    out.push({ f: sp[i].f + s * (sp[1].f - sp[0].f), m: b - ((a - c) * s) / 4 });
  }
  out.sort((a, b) => b.m - a.m);
  const good = [];
  // the lobes of all the higher peaks (and of their mirror images below zero) can add up
  for (const q of out) if (q.m > good.reduce((sum, p) => sum + (1.15 * p.m * (1 / Math.max(0.05, Math.abs(q.f - p.f)) + 1 / (q.f + p.f))) / (Math.PI * T), 0)) good.push(q);
  return good.slice(0, most);
}
/** The value of the samples x between two of them, at time t: a sum of windowed sinc functions. */
export function resample(x, t) {
  const u = (t - times[0]) * FS,
    i = Math.floor(u);
  let s = 0;
  for (let j = i - 7; j <= i + 8; j++) {
    const d = u - j;
    s += (x[Math.min(N - 1, Math.max(0, j))] || 0) * sinc(d) * (Math.abs(d) < 8 ? sinc(d / 8) : 0);
  }
  return s;
}
const sinc = (d) => (Math.abs(d) < 1e-9 ? 1 : Math.sin(Math.PI * d) / (Math.PI * d));
/** The signal measured `rate` times a second only: [[t, value]]. */
export const sampled = (x, rate) => Array.from({ length: Math.floor(T * rate) }, (_, n) => -T / 2 + n / rate).map((t) => [t, resample(x, t)]);
/** The smoothest signal through those samples, with no frequency above rate/2. */
export function rebuilt(samples, rate) {
  return Float64Array.from(times, (t) => {
    let s = 0;
    for (const [q, v] of samples) s += v * sinc((t - q) * rate);
    return s;
  });
}
/** |F| computed from the samples alone: the spectrum and all its copies, one every `rate`. */
export function sampledSpectrum(samples, rate, n = 300) {
  return Array.from({ length: n + 1 }, (_, i) => {
    const f = (i / n) * FMAX;
    let re = 0,
      im = 0;
    for (const [t, v] of samples) {
      re += v * Math.cos(TAU * f * t);
      im -= v * Math.sin(TAU * f * t);
    }
    return [f, (2 * Math.hypot(re, im)) / (rate * T)];
  });
}
/** The frequency below rate/2 with the same samples as f. */
export const alias = (f, rate) => Math.abs(f - rate * Math.round(f / rate));
