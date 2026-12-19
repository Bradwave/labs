// Quadrature · format.js
// Pure number formatting, rounding with uncertainty, statistics and SVG axis helpers.

let curLang = "it";
function setFormatLang(lang) {
  if (lang === "it" || lang === "en") curLang = lang;
}

function loc(s, lang = curLang) {
  let out = String(s).replace(/-/g, "−");
  if (lang === "it") out = out.replace(/\./g, ",");
  return out;
}

// Round value and uncertainty e together (2 sig figs if leading digit < 2, else 1 sig fig).
function fmtPM(v, e, lang = curLang) {
  if (!(e > 0)) return [loc(v.toFixed(2), lang), "0"];
  const ex = Math.floor(Math.log10(e)),
    lead = e / Math.pow(10, ex),
    dec = (lead < 2 ? 1 : 0) - ex,
    f = Math.pow(10, dec);
  const d = Math.max(0, dec);
  return [loc((Math.round(v * f) / f).toFixed(d), lang), loc((Math.round(e * f) / f).toFixed(d), lang)];
}

const f2 = (v, lang = curLang) => loc((+v).toFixed(2), lang);
const f3 = (v, lang = curLang) => loc((+v).toFixed(3), lang);
const fN = (n, lang = curLang) => (Number.isInteger(n) ? loc(String(n), lang) : loc(n.toFixed(1), lang));
const fTrim = (v, maxDec = 4, lang = curLang) =>
  loc((+v).toFixed(maxDec).replace(/0+$/, "").replace(/\.$/, ""), lang);
const sub = (a, b) => `${a}<tspan baseline-shift="sub" font-size="8">${b}</tspan>`;

function niceTicks(lo, hi, n) {
  const span = hi - lo;
  if (!(span > 0)) return { ticks: [lo], step: 1 };
  const raw = span / n,
    p = Math.pow(10, Math.floor(Math.log10(raw))),
    m = raw / p,
    step = (m < 1.5 ? 1 : m < 3.5 ? 2 : m < 7.5 ? 5 : 10) * p,
    t = [];
  for (let v = Math.ceil(lo / step) * step; v <= hi + 1e-9; v += step) t.push(+v.toFixed(10));
  return { ticks: t, step };
}

const fT = (v, step, lang = curLang) =>
  loc(v.toFixed(Math.max(0, -Math.floor(Math.log10(step) + 1e-9))), lang);

function placeLabels(items, rows, top) {
  items.sort((a, b) => a.x - b.x);
  const ends = rows.map(() => -Infinity);
  let h = "";
  for (const it of items) {
    let r = ends.findIndex((e) => e < it.x - it.w / 2 - 4);
    if (r < 0) r = rows.length - 1;
    ends[r] = it.x + it.w / 2;
    const y = rows[r];
    h += `<line class="lead" x1="${it.x}" x2="${it.x}" y1="${y + 3}" y2="${top}"/><text class="lab${it.c ? " " + it.c : ""}" x="${it.x}" y="${y}">${it.t}</text>`;
  }
  return h;
}

function stats(a) {
  const n = a.length;
  if (!n) return { n: 0, mean: NaN, sd: 0, sem: 0, min: NaN, max: NaN, half: 0 };
  const m = a.reduce((x, y) => x + y, 0) / n;
  const sd = n > 1 ? Math.sqrt(a.reduce((x, y) => x + (y - m) * (y - m), 0) / (n - 1)) : 0;
  const mn = Math.min(...a),
    mx = Math.max(...a);
  return { n, mean: m, sd, sem: sd / Math.sqrt(n), min: mn, max: mx, half: (mx - mn) / 2 };
}

function uncertaintySummary(m) {
  const s2 = m.s * m.s;
  const min = m.nMin * s2;
  const max = m.nMax * s2;
  const avg = ((m.nMin + m.nMax) / 2) * s2;
  const delta = ((m.nMax - m.nMin) / 2) * s2;
  const est = m.nEst * s2;
  const rel = avg > 0 ? delta / avg : 0;
  return { min, max, avg, delta, est, rel };
}

export { setFormatLang, fmtPM, f2, f3, fN, fTrim, sub, niceTicks, fT, placeLabels, stats, uncertaintySummary };
