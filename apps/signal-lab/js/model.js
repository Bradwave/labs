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
export function spectrum(x, n = 480, fmax = FMAX) {
  return Array.from({ length: n + 1 }, (_, i) => {
    const f = (i / n) * fmax,
      [re, im] = transform(x, f);
    return { f, re, im, m: Math.hypot(re, im) };
  });
}

/** In-place FFT of a length that is a power of two. */
export function fft(re, im, inverse = false) {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) {
      [re[i], re[j]] = [re[j], re[i]];
      [im[i], im[j]] = [im[j], im[i]];
    }
  }
  for (let len = 2; len <= n; len <<= 1) {
    const a = ((inverse ? 1 : -1) * TAU) / len;
    for (let i = 0; i < n; i += len)
      for (let k = 0; k < len / 2; k++) {
        const c = Math.cos(a * k),
          s = Math.sin(a * k),
          p = i + k,
          q = p + len / 2,
          x = re[q] * c - im[q] * s,
          y = re[q] * s + im[q] * c;
        re[q] = re[p] - x;
        im[q] = im[p] - y;
        re[p] += x;
        im[p] += y;
      }
  }
  if (inverse)
    for (let i = 0; i < n; i++) {
      re[i] /= n;
      im[i] /= n;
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
    [pr, pi] = [pr * c - pi * s, pr * s + pi * c];
  }
  return (2 * Math.hypot(re, im)) / FS / (sigma * Math.sqrt(TAU));
}
/**
 * A picture of time (columns) and frequency (rows, from 0 to FMAX): how = "gabor", "double" (the geometric mean of a long and a
 * short window), "wave" (window shorter where the frequency is high) or "wigner" (Wigner–Ville, smoothed by the window; it has
 * negative values). Values divided by the largest one.
 */
export function timeFrequency(x, how, sigma, cols = 150, rows = 110) {
  const out = new Float32Array(cols * rows);
  const z = how === "wigner" ? analytic(x) : null;
  let top = 1e-9;
  for (let i = 0; i < cols; i++) {
    const tw = ((i + 0.5) / cols - 0.5) * T,
      n0 = Math.round(tw * FS + N / 2),
      M = z ? Math.min(Math.ceil(2.5 * sigma * FS), 110, n0, N - 1 - n0) : 0,
      kr = [],
      ki = [];
    for (let m = 0; m <= M && z; m++) {
      const p = n0 + m,
        q = n0 - m,
        w = Math.exp(-((m / FS) ** 2) / (2 * sigma * sigma));
      kr.push((z[0][p] * z[0][q] + z[1][p] * z[1][q]) * w);
      ki.push((z[1][p] * z[0][q] - z[0][p] * z[1][q]) * w);
    }
    for (let j = 0; j < rows; j++) {
      const f = ((j + 0.5) / rows) * FMAX;
      let v;
      if (z) {
        v = kr[0] || 0;
        for (let m = 1; m <= M; m++) {
          const a = (2 * TAU * f * m) / FS;
          v += 2 * (kr[m] * Math.cos(a) + ki[m] * Math.sin(a));
        }
      } else if (how === "double") v = Math.sqrt(shortTime(x, tw, f, sigma * 2) * shortTime(x, tw, f, sigma / 2));
      else v = shortTime(x, tw, f, sigmaAt(how, sigma, f));
      out[j * cols + i] = v;
      top = Math.max(top, Math.abs(v));
    }
  }
  for (let i = 0; i < out.length; i++) out[i] /= top;
  return { cols, rows, v: out, top };
}

/** The sound: the same pieces with every frequency × mult, through the filter if there is one (piece by piece). */
export function render(parts, noise, flt, mult = 55, rate = 22050) {
  const n = Math.round(T * rate),
    y = new Float32Array(n),
    rnd = noiseSource();
  for (const c of parts) {
    const H = harmonics(c.kind, c.f);
    for (let i = 0; i < n; i++) {
      const t = i / rate - T / 2,
        e = envelope(c, t);
      if (!e) continue;
      const [p, f] = phase(c, t);
      for (const [k, b] of H) y[i] += c.a * e * b * (flt ? gain(flt, k * f) : 1) * Math.sin(TAU * ((k * p * mult) % 1));
    }
  }
  if (noise && !flt) for (let i = 0; i < n; i++) y[i] += noise * rnd() * 0.5;
  let top = 1;
  for (const v of y) top = Math.max(top, Math.abs(v));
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
