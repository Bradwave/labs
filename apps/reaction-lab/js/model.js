// Reaction Lab · model.js
// Waiting times that can't be guessed, statistics of the attempts, and what a reaction time is worth in metres. Tested in Node.
export const G = 9.81;
export const MIN = 100; // ms: a press sooner than this after the signal was a guess (the limit used in athletics)
export const LATE = 1500; // ms: after this the attempt is missed

/** Seconds before the signal: 1.2 s, then exponential with mean 1.3 s, so having waited long tells nothing. Never over 6. */
export function wait(random = Math.random) {
  return Math.min(6, 1.2 - 1.3 * Math.log(1 - random() * 0.999));
}
function quantileSorted(s, p) {
  const k = (s.length - 1) * p,
    i = Math.floor(k);
  return s[i] + (k - i) * ((s[i + 1] ?? s[i]) - s[i]);
}
export function stats(xs) {
  const n = xs.length;
  if (!n) return { n: 0, mean: NaN, sd: NaN, err: NaN, best: NaN, median: NaN, q1: NaN, q3: NaN };
  let sum = 0;
  for (let i = 0; i < n; i++) sum += xs[i];
  const mean = sum / n;
  let sq = 0;
  for (let i = 0; i < n; i++) {
    const d = xs[i] - mean;
    sq += d * d;
  }
  const sd = n > 1 ? Math.sqrt(sq / (n - 1)) : NaN,
    s = [...xs].sort((a, b) => a - b);
  return {
    n,
    mean,
    sd,
    err: sd / Math.sqrt(n),
    best: s[0],
    median: quantileSorted(s, 0.5),
    q1: quantileSorted(s, 0.25),
    q3: quantileSorted(s, 0.75),
  };
}
/** The value with a fraction p of the data below it, between two data when it falls between them. */
export function quantile(xs, p) {
  return quantileSorted([...xs].sort((a, b) => a - b), p);
}
/** Far from the others: more than 1.5 interquartile ranges outside the middle half (Tukey's rule). Needs 5 data. */
export function outliers(xs) {
  if (xs.length < 5) return xs.map(() => false);
  const { q1, q3 } = stats(xs),
    d = 1.5 * (q3 - q1);
  return xs.map((x) => x < q1 - d || x > q3 + d);
}
/** Mean and its error after each attempt: how they settle. */
export function running(xs) {
  const out = new Array(xs.length);
  let mean = 0,
    m2 = 0;
  for (let i = 0; i < xs.length; i++) {
    const k = i + 1,
      x = xs[i],
      d = x - mean;
    mean += d / k;
    m2 += d * (x - mean);
    out[i] = { mean, err: k > 1 ? Math.sqrt(m2 / ((k - 1) * k)) : NaN };
  }
  return out;
}
/** Straight line through (1, x₁), (2, x₂)…: ms gained or lost at each attempt, with its error. null under 3 data. */
export function trend(xs) {
  const n = xs.length;
  if (n < 3) return null;
  const mx = (n + 1) / 2,
    my = xs.reduce((a, b) => a + b, 0) / n,
    sxx = (n * (n * n - 1)) / 12,
    slope = xs.reduce((s, x, i) => s + (i + 1 - mx) * (x - my), 0) / sxx,
    at = (i) => my + slope * (i - mx),
    rest = xs.reduce((s, x, i) => s + (x - at(i + 1)) ** 2, 0);
  return { slope, at, err: Math.sqrt(rest / (n - 2) / sxx), p: chance(slope / Math.sqrt(rest / (n - 2) / sxx), n - 2) };
}
/**
 * Two series: the difference of the means (b − a), its error, and p, how often chance alone would give a difference at
 * least as large if the true means were equal (Welch's t test). null when one has less than two data.
 */
export function compare(a, b) {
  const [s, z] = [stats(a), stats(b)];
  if (s.n < 2 || z.n < 2) return null;
  const err = Math.hypot(s.err, z.err),
    diff = z.mean - s.mean;
  if (!err) return { diff, err, p: diff ? 0 : 1 };
  const free = err ** 4 / (s.err ** 4 / (s.n - 1) + z.err ** 4 / (z.n - 1));
  return { diff, err, p: chance(diff / err, free) };
}
/** Probability of |t| or more for Student's t with nu degrees of freedom, by integrating the density in θ, t = √nu·tan θ. */
export function chance(t, nu) {
  if (!Number.isFinite(t)) return Number.isNaN(t) ? 1 : 0;
  const top = Math.atan(Math.abs(t) / Math.sqrt(nu)),
    f = (q) => Math.cos(q) ** (nu - 1),
    area = (a, b, n = 400) => {
      const h = (b - a) / n;
      let s = f(a) + f(b);
      for (let i = 1; i < n; i++) s += f(a + i * h) * (i % 2 ? 4 : 2);
      return (s * h) / 3;
    };
  // for many degrees of freedom the density is a narrow bump: integrate only where it is not negligible
  const far = Math.min(Math.PI / 2, 9 / Math.sqrt(nu)),
    all = area(0, far);
  return Math.min(1, Math.max(0, 1 - area(0, Math.min(top, far)) / all));
}
/** How many attempts fall in each bin of `width` ms between a and b; what is outside goes in the first or in the last one. */
export function histogram(xs, a = 100, b = 600, width = 20) {
  const bins = new Array(Math.round((b - a) / width)).fill(0);
  for (const x of xs) bins[Math.max(0, Math.min(bins.length - 1, Math.floor((x - a) / width)))]++;
  return bins;
}
/** The falling ruler: metres fallen in t seconds, and back. */
export const fallen = (t) => (G * t * t) / 2;
export const fallTime = (d) => Math.sqrt((2 * d) / G);
/** Metres before a car at v km/h starts to brake, and while it brakes with deceleration a (dry road about 7 m/s²). */
export const reactionDistance = (v, t) => (v / 3.6) * t;
export const brakingDistance = (v, a = 7) => (v / 3.6) ** 2 / (2 * a);

// ---------- the diary of the attempts: { m: signal, ms, at: time of day in ms (0 = unknown), who, r, off }
// r: "ok", or what went wrong ("early", "late", "wrong"); off: taken out of the statistics by hand
export const RESULTS = ["ok", "early", "late", "wrong"];
/** What was stored, cleaned; attempts of the first version (bare numbers for each signal) become entries with no time. */
export function readLog(log, old = {}) {
  if (Array.isArray(log)) return log.filter((e) => e && typeof e.m === "string" && RESULTS.includes(e.r) && (e.r !== "ok" || Number.isFinite(e.ms)));
  return Object.entries(old).flatMap(([m, xs]) => (Array.isArray(xs) ? xs : []).filter(Number.isFinite).map((ms) => ({ m, ms, at: 0, who: 0, r: "ok" })));
}
/** The times that count, in order, for a signal and a person (either may be null: any). */
export const times = (log, m = null, who = null) => log.filter((e) => e.r === "ok" && !e.off && (m === null || e.m === m) && (who === null || e.who === who)).map((e) => e.ms);
