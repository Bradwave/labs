// Debt Lab · model.js
// Pure math for public debt-to-GDP dynamics as an iterated affine function (all values in %).

export const DEFAULTS = Object.freeze({
  d0: 130,
  r: 5,
  g: 2,
  s: 3,
  years: 20,
});

export const PRESETS = Object.freeze({
  A: Object.freeze({ id: "A", d0: 130, r: 5, g: 2, s: 3 }),
  B: Object.freeze({ id: "B", d0: 130, r: 4, g: 1, s: 5 }),
  C: Object.freeze({ id: "C", d0: 130, r: 5, g: 7, s: -1 }),
  Cstar: Object.freeze({ id: "Cstar", d0: 130, r: 5, g: 3, s: -1 }),
});

/** Multiplicative factor a = (1 + r%) / (1 + g%). */
export function factor(r, g) {
  return (1 + r / 100) / (1 + g / 100);
}

/** One annual iteration: d_{n+1} = a * d_n - s (d and s in % of GDP). */
export function step(d, r, g, s) {
  return factor(r, g) * d - s;
}

/** Compose f k times: d_{n+k} = f^(k)(d_n). Shares the exact same fixed point as f. */
export function stepK(d, r, g, s, k = 1) {
  let v = d;
  const a = factor(r, g);
  for (let i = 0; i < k; i++) v = a * v - s;
  return v;
}

/** Fixed point d* = f(d*) and its stability. */
export function fixedPoint(r, g, s) {
  if (Math.abs(r - g) < 1e-9) {
    return { value: null, kind: "none" };
  }
  const value = (s * (100 + g)) / (r - g);
  const kind = g > r ? "attracting" : "repelling";
  return { value, kind };
}

/** Minimum primary surplus s (in % of GDP) so that d_1 <= d_0. */
export function minSurplus(d0, r, g) {
  return ((r - g) / (100 + g)) * d0;
}

/** Simulate years 0..years and return the array [d_0, d_1, ..., d_years]. */
export function simulate({ d0, r, g, s, years = 20 }) {
  const n = Math.max(1, Math.round(years));
  const out = new Array(n + 1);
  out[0] = d0;
  const a = factor(r, g);
  for (let i = 0; i < n; i++) {
    out[i + 1] = a * out[i] - s;
  }
  return out;
}

/** Classify the trajectory for readout badges and semantic colouring. */
export function classify(series, fp) {
  const first = series[0];
  const last = series[series.length - 1];
  if (last > 180) return "crisis";
  if (last > first + 0.5) return "diverges";
  if (Math.abs(last - first) <= 0.5) return "steady";
  if (fp.kind === "attracting") return "converges";
  return "falls";
}

/** Format the simulated table as CSV (semicolon + comma in Italian, comma + dot in English). */
export function toCSV(series, lang = "it") {
  const sep = lang === "it" ? ";" : ",";
  const fmt = (x) => {
    const s = x.toFixed(2);
    return lang === "it" ? s.replace(".", ",") : s;
  };
  const header =
    lang === "it"
      ? ["Anno", "Debito/PIL (%)", "Variazione (p.p.)"].join(sep)
      : ["Year", "Debt/GDP (%)", "Change (p.p.)"].join(sep);
  const rows = [header];
  for (let i = 0; i < series.length; i++) {
    const delta = i === 0 ? 0 : series[i] - series[i - 1];
    rows.push([String(i), fmt(series[i]), i === 0 ? "" : fmt(delta)].join(sep));
  }
  return rows.join("\n");
}
