// Tuning Lab · model.js
// Twelve notes in an octave, each with its place in cents (1200 to the octave), and what happens between two of them. Tested in Node.
export const cents = (ratio) => 1200 * Math.log2(ratio);
export const ratio = (c) => 2 ** (c / 1200);
export const FIFTH = cents(3 / 2);
export const BLACK = [1, 3, 6, 8, 10];
export const isBlack = (i) => BLACK.includes(i % 12);

// a chain of equal fifths from E♭ (−3) to G♯ (+8), folded into one octave
const chain = (fifth) =>
  Array.from({ length: 12 }, (_, i) => {
    const k = ((i * 7 + 3) % 12) - 3; // how many fifths from C
    return (((k * fifth) % 1200) + 1200) % 1200;
  });
const JUST = [1, 16 / 15, 9 / 8, 6 / 5, 5 / 4, 4 / 3, 45 / 32, 3 / 2, 8 / 5, 5 / 3, 9 / 5, 15 / 8];
/** Cents of the 12 notes C, C♯, … B in each temperament. */
export const TEMPERAMENTS = {
  equal: Array.from({ length: 12 }, (_, i) => i * 100),
  pyth: chain(FIFTH),
  just: JUST.map(cents),
  mean: chain(cents(5 ** 0.25)), // four fifths make a pure major third
  well: [0, 90.225, 192.18, 294.135, 390.225, 498.045, 588.27, 696.09, 792.18, 888.27, 996.09, 1092.18], // Werckmeister III
};
export function shuffled(random = Math.random) {
  return TEMPERAMENTS.equal.map((c, i) => (i ? c + (random() - 0.5) * 90 : 0));
}

// simple ratios to compare with, from the smoothest
export const SIMPLE = [[1, 1], [2, 1], [3, 2], [4, 3], [5, 4], [5, 3], [6, 5], [8, 5], [9, 8], [7, 4], [9, 5], [15, 8], [16, 15], [45, 32]];
const SIMPLE_INFO = SIMPLE.map(([p, q]) => ({ p, q, c: cents(p / q), pen: Math.log2(p * q) * 2 }));
const THIRD = cents(5 / 4);
/** The simple ratio nearest to an interval of c cents (0 to 1200), within 50 cents: { p, q, off }. */
export function nearest(c) {
  let best = null;
  for (let i = 0; i < SIMPLE_INFO.length; i++) {
    const s = SIMPLE_INFO[i],
      off = c - s.c,
      aoff = Math.abs(off);
    if (aoff > 50) continue;
    // a rougher ratio must be clearly nearer to win
    const cost = aoff + s.pen;
    if (!best || cost < best.cost) best = { p: s.p, q: s.q, off, cost };
  }
  return best;
}
/** Beats each second between two notes near the ratio p/q: the harmonics q of the high one and p of the low one almost meet. */
export const beats = (low, high, { p, q }) => Math.abs(q * high - p * low);

/** The fifth above each note, in the order of the circle from C: { from, to, off } with off in cents from the pure 3/2. */
export function fifths(tune) {
  return Array.from({ length: 12 }, (_, k) => {
    const from = (k * 7) % 12,
      to = (from + 7) % 12;
    return { from, to, off: ((tune[to] - tune[from] + 2400) % 1200) - FIFTH };
  });
}
/** How far the major third on each note is from the pure 5/4, in cents. */
export const thirds = (tune) => tune.map((c, i) => ((tune[(i + 4) % 12] - c + 2400) % 1200) - THIRD);

// ---------- something to play: [semitones from the key note, beats]; a list of semitones is a chord
export const TUNES = {
  ode: [[4, 1], [4, 1], [5, 1], [7, 1], [7, 1], [5, 1], [4, 1], [2, 1], [0, 1], [0, 1], [2, 1], [4, 1], [4, 1.5], [2, 0.5], [2, 2], [4, 1], [4, 1], [5, 1], [7, 1], [7, 1], [5, 1], [4, 1], [2, 1], [0, 1], [0, 1], [2, 1], [4, 1], [2, 1.5], [0, 0.5], [0, 2]],
  cadence: [[[0, 4, 7], 2], [[0, 5, 9], 2], [[-1, 2, 7], 2], [[0, 4, 7], 4]],
  scale: [0, 2, 4, 5, 7, 9, 11, 12, 11, 9, 7, 5, 4, 2, 0].map((n, i) => [n, i === 7 ? 1.5 : 1]),
};
/** Cents from the low C of a note i semitones above it, in any octave. */
export const place = (tune, i) => tune[((i % 12) + 12) % 12] + 1200 * Math.floor(i / 12);

const STATIC_QUALITY = new Map();
/** How good a tuning is: the worst and the mean distance of fifths and major thirds from 3/2 and 5/4, and the keys that can be used. */
export function quality(tune) {
  const cached = STATIC_QUALITY.get(tune);
  if (cached) return cached;
  const f = fifths(tune).map((q) => Math.abs(q.off)),
    t = thirds(tune).map(Math.abs),
    mean = (a) => a.reduce((s, v) => s + v, 0) / a.length;
  return { fifth: mean(f), wolf: Math.max(...f), third: mean(t), worst: Math.max(...t), good: tune.filter((_, i) => t[i] < 16 && Math.abs(((tune[(i + 7) % 12] - tune[i] + 2400) % 1200) - FIFTH) < 8).length };
}
for (const t of Object.values(TEMPERAMENTS)) STATIC_QUALITY.set(t, quality(t));
// ---------- tuning by ear
export const EAR = [[2, 1], [3, 2], [4, 3], [5, 4], [6, 5]];
/** A question: a low note and an interval p/q that starts out of tune by `off` cents, 12 to 45 above or below. */
export function question(kind, random = Math.random) {
  const [p, q] = kind === "mix" ? EAR[Math.floor(random() * EAR.length)] : EAR.find((r) => r.join("/") === kind) || EAR[1];
  return { p, q, low: 165 * 2 ** (random() * 0.8), off: (random() < 0.5 ? -1 : 1) * (12 + random() * 33) };
}
/** Attempts { r: "3/2", e: error in cents } summed up by interval: number, mean of the sizes, best, and the lean (mean with its sign). */
export function progress(list) {
  return EAR.map((r) => r.join("/"))
    .map((r) => ({ r, e: list.filter((a) => a.r === r).map((a) => a.e) }))
    .filter((g) => g.e.length)
    .map(({ r, e }) => ({ r, n: e.length, mean: e.reduce((s, v) => s + Math.abs(v), 0) / e.length, best: Math.min(...e.map(Math.abs)), lean: e.reduce((s, v) => s + v, 0) / e.length }));
}
