// Microtone Lab · model.js
// Scales made by stacking one interval (the generator) inside a period, usually the fifth inside the octave: how many notes
// close the circle almost exactly, the equal divisions that come from there, and keyboards to play them. Tested in Node.
export const cents = (r) => 1200 * Math.log2(r);
export const GENERATORS = { fifth: 3 / 2, third: 5 / 4, minor: 6 / 5, seventh: 7 / 4, sixth: 5 / 3 };
export const PERIODS = { octave: 2, tritave: 3 };
// ready-made instruments: [notes, generator, period, equal]
export const PRESETS = {
  piano: [12, "fifth", "octave", true],
  chinese: [5, "fifth", "octave", false],
  pyth: [12, "fifth", "octave", false],
  vicentino: [31, "fifth", "octave", true],
  quarter: [24, "fifth", "octave", true],
  mercator: [53, "fifth", "octave", true],
  bohlen: [13, "sixth", "tritave", true],
};
// chords as ratios over the key note
export const CHORDS = { one: [1], major: [1, 5 / 4, 3 / 2], minor: [1, 6 / 5, 3 / 2], seventh: [1, 5 / 4, 3 / 2, 7 / 4], bohlen: [1, 5 / 3, 7 / 3] };

/** The continued fraction of x: its first terms [a₀, a₁, …]. */
export function continued(x, n = 9) {
  const out = [];
  for (let i = 0; i < n; i++) {
    const a = Math.floor(x + 1e-9);
    out.push(a);
    if (Math.abs(x - a) < 1e-7) break;
    x = 1 / (x - a);
  }
  return out;
}
/** The fractions it gives when it is cut: { p, q, full }; full = false for the ones in between (semiconvergents). */
export function convergents(terms, top = 100) {
  const out = [];
  let [p0, q0, p1, q1] = [0, 1, 1, 0];
  terms.forEach((a, i) => {
    for (let k = 1; k <= a; k++) {
      const p = k * p1 + p0,
        q = k * q1 + q0;
      // half of the way or more, or it is not better than the one before
      if (q > 0 && q <= top && (k === a || (i > 1 && 2 * k > a))) out.push({ p, q, full: k === a });
    }
    [p0, q0, p1, q1] = [p1, q1, a * p1 + p0, a * q1 + q0];
  });
  const seen = new Map();
  for (const c of out) if (!seen.has(c.q) || c.full) seen.set(c.q, c);
  return [...seen.values()].sort((a, b) => a.q - b.q);
}

/** Steps of n equal parts of the period nearest to g cents, and the error in cents. */
export function best(n, g, period = 1200) {
  const k = Math.round((g / period) * n);
  return { k, off: (k * period) / n - g };
}
/**
 * A scale of n notes: { notes: cents from the lowest, sorted; rank: place of each in the chain of the generator; g: the generator }.
 * equal: the generator is rounded to whole steps, so the chain closes; otherwise it is pure and what is left over is visible.
 */
export function scale({ n, g, period = 1200, equal }) {
  const gen = equal ? (best(n, g, period).k * period) / n : g;
  const loop = equal ? n / gcd(best(n, g, period).k, n) : n, // 24 is two circles of 12: a new circle starts one step higher
    list = Array.from({ length: n }, (_, i) => ({ rank: i, c: mod(((i % loop) - down(n)) * gen + (Math.floor(i / loop) * period) / n, period) }));
  for (const q of list) if (period - q.c < 1e-6) q.c = 0;
  list.sort((a, b) => a.c - b.c);
  return { notes: list.map((q) => q.c), rank: list.map((q) => q.rank), g: gen, down: down(n), loop };
}
const mod = (a, b) => ((a % b) + b) % b;
// the chain starts one place before the key note, as F is before C
const down = (n) => (n > 1 ? 1 : 0);
export function gcd(a, b) {
  return b ? gcd(b, a % b) : Math.abs(a);
}
/** The different sizes of the steps, from the smallest: at most three, whatever the generator (three-gap theorem). */
export function gaps(notes, period = 1200) {
  const all = notes.map((c, i) => (i + 1 < notes.length ? notes[i + 1] : period) - c),
    sizes = [];
  for (const d of [...all].sort((a, b) => a - b)) if (!sizes.length || d - sizes.at(-1) > 1e-4) sizes.push(d);
  return { sizes, all, kind: all.map((d) => sizes.findIndex((s) => Math.abs(s - d) < 1e-3)) };
}
/**
 * Rows of a piano-like keyboard: the first notes of the chain are the long keys, the next ones shorter and shorter. The rows
 * end where the chain closes almost exactly (for fifths 7, 12, 19, 31, 53): there the steps have only two sizes.
 */
export function rows(n, g, period = 1200) {
  const stops = [];
  for (let m = 5; m * 1.4 <= n; m++) {
    const s = scale({ n: m, g, period, equal: false });
    if (gaps(s.notes, period).sizes.length === 2 && m >= (stops.at(-1) || 0) * 1.4 && (stops.length || m >= Math.min(7, n - 1))) stops.push(m);
  }
  return [...stops, n];
}
/** The note of the scale nearest to c cents, in any period: its cents. */
export function snap(notes, c, period = 1200) {
  const base = Math.floor(c / period) * period;
  let hit = base;
  for (const q of [...notes, period]) if (Math.abs(base + q - c) < Math.abs(hit - c)) hit = base + q;
  return hit;
}
/** The lattice of a hexagonal keyboard: one key to the right is two generators (minus a period), up to the right is one. */
export const lattice = (col, row, g, period = 1200) => {
  // on each row up the pitch rises by a generator, on each half key to the left it falls by what is left
  const tone = (((2 * g) % period) + period) % period;
  return col * tone + row * g;
};

const LETTERS = ["F", "C", "G", "D", "A", "E", "B"],
  SOLFA = { F: "Fa", C: "Do", G: "Sol", D: "Re", A: "La", E: "Mi", B: "Si" };
/** Name of the note at a place of a chain of fifths (0 = F, 1 = C): letters first, then sharps, double sharps… */
export function fifthName(rank, it = false) {
  const l = LETTERS[((rank % 7) + 7) % 7],
    k = Math.floor(rank / 7);
  return (it ? SOLFA[l] : l) + (k > 0 ? (k % 2 ? "♯" : "") + "x".repeat(Math.floor(k / 2)) : "♭".repeat(-k));
}

// pure intervals worth catching, inside each period
export const AIMS = { octave: [[3, 2], [5, 4], [6, 5], [7, 4], [11, 8]], tritave: [[5, 3], [7, 3], [7, 5], [9, 7], [9, 5]] };
/** Root mean square of the errors, in cents, of n equal parts of the period on some ratios [[p, q]…]. */
export const misses = (n, aims, period = 1200) => Math.sqrt(aims.reduce((s, [p, q]) => s + best(n, cents(p / q), period).off ** 2, 0) / Math.max(1, aims.length));
/** The numbers of notes that do better than all the smaller ones: [{ n, e }]. */
export function records(aims, period = 1200, from = 5, to = 60) {
  const out = [];
  for (let n = from; n <= to; n++) {
    const e = misses(n, aims, period);
    if (!out.length || e < out.at(-1).e - 1e-9) out.push({ n, e });
  }
  return out;
}
const SIMPLE = [[1, 1], [2, 1], [3, 1], [3, 2], [4, 3], [5, 3], [5, 4], [6, 5], [7, 3], [7, 4], [7, 5], [7, 6], [8, 5], [8, 7], [9, 5], [9, 7], [9, 8], [10, 7], [10, 9], [11, 8], [11, 9], [12, 7], [15, 8], [16, 9], [16, 15], [25, 24]];
const SIMPLE_META = SIMPLE.map(([p, q]) => ({ p, q, c: cents(p / q), pen: 1.5 * Math.log2(p * q) }));
/** The simple ratio nearest to c cents, within 25: { p, q, off }, or null. A more complicated one must be clearly nearer to win. */
export function nearest(c) {
  let hit = null;
  for (let i = 0; i < SIMPLE_META.length; i++) {
    const s = SIMPLE_META[i],
      off = c - s.c,
      absOff = Math.abs(off);
    if (absOff <= 25) {
      const cost = absOff + s.pen;
      if (!hit || cost < hit.cost) hit = { p: s.p, q: s.q, off, cost };
    }
  }
  return hit;
}
/** The scale as a Scala file (.scl), read by many synthesisers: the notes after the first, in cents, and the period last. */
export function scala(notes, period, name) {
  const list = [...notes.slice(1), period];
  return [`! ${name}.scl`, "!", name, ` ${list.length}`, "!", ...list.map((c) => ` ${c.toFixed(5)}`), ""].join("\n");
}
/** What is recorded, ready to go round: notes { c, at, to } in seconds inside a loop of `long` seconds, from the presses and releases. */
export function loopOf(events, end) {
  const open = new Map(),
    notes = [];
  for (const e of events) {
    if (e.on) {
      const q = { c: e.c, at: e.t, to: end };
      open.set(e.key, q);
      notes.push(q);
    } else if (open.has(e.key)) {
      open.get(e.key).to = e.t;
      open.delete(e.key);
    }
  }
  if (!notes.length) return null;
  const from = notes[0].at; // the wait before the first note is not music
  return { long: Math.max(0.4, end - from), notes: notes.map((q) => ({ c: q.c, at: q.at - from, to: Math.max(q.at + 0.05, q.to) - from })) };
}
