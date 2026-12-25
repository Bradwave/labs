// Reaction Lab · model.js
// Waiting times that can't be guessed, statistics of the trials, and what a reaction time is worth in metres. Tested in Node.
export const G = 9.81;
export const MIN = 100; // ms: a press sooner than this after the signal was a guess (the limit used in athletics)
export const LATE = 1500; // ms: after this the trial is missed

/** Seconds before the signal: 1.2 s, then exponential with mean 1.3 s, so having waited long tells nothing. Never over 6. */
export function wait(random = Math.random) {
  return Math.min(6, 1.2 - 1.3 * Math.log(1 - random() * 0.999));
}
export function stats(xs) {
  const n = xs.length;
  if (!n) return { n: 0, mean: NaN, sd: NaN, err: NaN, best: NaN };
  const mean = xs.reduce((a, b) => a + b, 0) / n,
    sd = n > 1 ? Math.sqrt(xs.reduce((a, b) => a + (b - mean) ** 2, 0) / (n - 1)) : NaN;
  return { n, mean, sd, err: sd / Math.sqrt(n), best: Math.min(...xs) };
}
/** How many trials fall in each bin of `width` ms between a and b; what is outside goes in the first or in the last one. */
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
