// Quadrature · series.js
// Repeated measurements: table, statistics, histogram with Gaussian, dot strip, CSV and kit.store persistence.
import { fmtNum, getLang, parseNum, sound, store, t } from "../../kit/kit.js";
import { fitCam, req, view } from "./canvas.js";
import { NS, TAU } from "./constants.js";
import { setMode, toast } from "./controls.js";
import { $, $$ } from "./dom.js";
import { f2, f3, fT, fTrim, fmtPM, niceTicks, stats, sub } from "./format.js";
import { measure } from "./measure.js";
import { buildWorld, remeasure, st, sz, trueArea } from "./state.js";

const STORE_KEY = "series.v1";

// ---------- series ----------
function rowFrom(V, mode) {
  const s = sz(),
    s2 = s * s;
  return {
    mode,
    shape: st.shape,
    n: NS[st.nIdx],
    s,
    min: V.nMin * s2,
    max: V.nMax * s2,
    avg: ((V.nMin + V.nMax) / 2) * s2,
    d: ((V.nMax - V.nMin) / 2) * s2,
    est: V.nEst * s2,
  };
}
function record() {
  const man = st.mode === "manual" && st.man;
  if (man && !st.man.done) return;
  st.series.push(rowFrom(view(), man ? "manual" : "auto"));
  save();
  updateSeries();
  sound("done");
  toast(t("toast.recorded", { n: st.series.length }), { kind: "ok" });
}
function save() {
  store.setJSON(STORE_KEY, st.series);
}
function load() {
  const v = store.getJSON(STORE_KEY, []);
  if (Array.isArray(v)) st.series = v;
}
const VARN = { est: sub("A", "est"), avg: "Ā", min: sub("A", "min"), max: sub("A", "max") };
const VARH = { est: "A<sub>est</sub>", avg: "Ā", min: "A<sub>min</sub>", max: "A<sub>max</sub>" };

function updateSeries() {
  const S = st.series,
    n = S.length;
  $("#sCount").textContent = n ? `(${n})` : "";
  const vals = S.map((r) => r[st.sVar]);
  const T = st.reveal ? trueArea() : null;
  const sameS = n && S.every((r) => r.s === S[0].s),
    unit = sameS ? (st.sVar === "avg" ? (S[0].s * S[0].s) / 2 : S[0].s * S[0].s) : null;
  drawHist(vals, unit, T);
  drawStrip(vals, T);
  if (n < 2) {
    $("#sSummary").innerHTML = "";
  } else {
    const s = stats(vals),
      dm = stats(S.map((r) => r.d)).mean,
      [a1, e1] = fmtPM(s.mean, s.sem),
      [a2, e2] = fmtPM(s.mean, s.half);
    const shapes = new Set(S.map((r) => r.shape)).size,
      grids = new Set(S.map((r) => r.n)).size;
    $("#sSummary").innerHTML = `<div class="res">${a1} ± ${e1} cm² <span>${t("ser.meanSem")}</span></div>
      <div class="res">${a2} ± ${e2} cm² <span>${t("ser.meanHalf")}</span></div>
      <div class="g2"><span>N</span><span>${n}${shapes > 1 ? t("ser.mixShapes", { n: shapes }) : ""}${grids > 1 ? t("ser.mixGrids", { n: grids }) : ""}</span>
      <span>${t("ser.meanOf", { v: VARH[st.sVar] })}</span><span>${f3(s.mean)} cm²</span>
      <span>σ</span><span>${f3(s.sd)} cm²</span>
      <span>σ/√N</span><span>${f3(s.sem)} cm²</span>
      <span>(max − min)/2</span><span>${f3(s.half)} cm²</span>
      <span>${t("ser.meanSingleD")}</span><span>${f3(dm)} cm²${s.sd > 0 ? `, ${fmtNum(dm / s.sd, 1)} σ` : ""}</span>
      ${T != null ? `<span>A<sub>true</sub></span><span>${f3(T)} cm²</span>` : ""}</div>`;
  }
  let h = `<thead><tr><th>#</th><th></th><th>${t("ser.thGrid")}</th><th>A<sub>min</sub></th><th>A<sub>max</sub></th><th>Ā ± δ</th><th>A<sub>est</sub></th></tr></thead><tbody>`;
  for (let i = n - 1; i >= 0 && i >= n - 300; i--) {
    const r = S[i];
    h += `<tr><td>${i + 1}</td><td>${r.mode === "manual" ? "M" : "A"}</td><td>${r.n}²</td><td>${f2(r.min)}</td><td>${f2(r.max)}</td><td>${f2(r.avg)} ± ${f2(r.d)}</td><td>${f2(r.est)}</td></tr>`;
  }
  $("#sTbl").innerHTML = h + "</tbody>";
}
function drawHist(vals, unit, T) {
  const svg = $("#hist"),
    N = vals.length;
  if (N < 2) {
    svg.innerHTML = `<rect x="1" y="1" width="398" height="198" fill="none" stroke="var(--gridline)" stroke-dasharray="4 4"/><text class="empty" x="200" y="96">${t("ser.empty1")}</text><text class="empty" x="200" y="114">${t("ser.empty2")}</text>`;
    return;
  }
  const s = stats(vals);
  let start, w;
  if (unit) {
    w = unit;
    start = (Math.round(s.min / w) - 0.5) * w;
  } else {
    const k = Math.ceil(Math.log2(N)) + 1;
    w = (s.max - s.min) / k || 1;
    start = s.min;
  }
  const nb = Math.max(1, Math.floor((s.max - start) / w + 1e-6) + 1),
    cnt = new Array(nb).fill(0);
  for (const v of vals) cnt[Math.min(nb - 1, Math.max(0, Math.floor((v - start) / w + 1e-6)))]++;
  let lo = start,
    hi = start + nb * w;
  if (s.sd > 0) {
    lo = Math.min(lo, s.mean - 3.3 * s.sd);
    hi = Math.max(hi, s.mean + 3.3 * s.sd);
  }
  if (T != null) {
    lo = Math.min(lo, T - w);
    hi = Math.max(hi, T + w);
  }
  const peak = s.sd > 0 ? (N * w) / (s.sd * Math.sqrt(TAU)) : 0,
    ym = Math.max(...cnt, peak) * 1.12;
  const L = 26,
    R = 390,
    TT = 8,
    B = 172,
    X = (v) => L + ((v - lo) / (hi - lo)) * (R - L),
    Y = (c) => B - (c / ym) * (B - TT);
  let h = "";
  for (let k = 0; k < nb; k++)
    if (cnt[k]) {
      const x0 = X(start + k * w),
        x1 = X(start + (k + 1) * w);
      h += `<rect class="hb" x="${x0}" y="${Y(cnt[k])}" width="${Math.max(1, x1 - x0)}" height="${B - Y(cnt[k])}"/>`;
    }
  if (s.sd > 0) {
    let p = "";
    for (let k = 0; k <= 160; k++) {
      const x = lo + ((hi - lo) * k) / 160,
        g = peak * Math.exp(-0.5 * Math.pow((x - s.mean) / s.sd, 2));
      p += (k ? "L" : "M") + X(x).toFixed(1) + " " + Y(g).toFixed(1);
    }
    h += `<path class="gauss" d="${p}"/>`;
  }
  h += `<line class="mean" x1="${X(s.mean)}" x2="${X(s.mean)}" y1="${TT}" y2="${B}"/>`;
  if (T != null) h += `<line class="tru" x1="${X(T)}" x2="${X(T)}" y1="${TT}" y2="${B}"/>`;
  h += `<line class="ax" x1="${L}" x2="${R}" y1="${B}" y2="${B}"/><line class="ax" x1="${L}" x2="${L}" y1="${TT}" y2="${B}"/>`;
  const { ticks, step } = niceTicks(lo, hi, 5);
  for (const v of ticks)
    h += `<line class="tk" x1="${X(v)}" x2="${X(v)}" y1="${B}" y2="${B + 5}"/><text class="tl" x="${X(v)}" y="${B + 17}">${fT(v, step)}</text>`;
  const mc = Math.max(...cnt);
  h += `<text class="tl" x="${L - 6}" y="${Y(mc) + 3}" text-anchor="end" style="text-anchor:end">${mc}</text><text class="tl" x="${L - 6}" y="${B}" style="text-anchor:end">0</text>`;
  h += `<text class="tl" x="${R}" y="${TT + 10}" style="text-anchor:end">${t("ser.bin", { v: VARN[st.sVar], w: fTrim(w, 4) })}</text>`;
  svg.innerHTML = h;
}
function drawStrip(vals, T) {
  const svg = $("#strip"),
    N = vals.length;
  if (N < 2) {
    svg.innerHTML = "";
    return;
  }
  const s = stats(vals);
  let lo = s.min,
    hi = s.max;
  if (s.sd > 0) {
    lo = Math.min(lo, s.mean - 1.3 * s.sd);
    hi = Math.max(hi, s.mean + 1.3 * s.sd);
  }
  if (T != null) {
    lo = Math.min(lo, T);
    hi = Math.max(hi, T);
  }
  const sp = hi - lo || 1;
  lo -= sp * 0.08;
  hi += sp * 0.08;
  const L = 18,
    R = 382,
    X = (v) => L + ((v - lo) / (hi - lo)) * (R - L),
    yA = 66;
  let h = "";
  if (s.sd > 0)
    h += `<rect class="sigband" x="${X(s.mean - s.sd)}" y="${yA - 40}" width="${X(s.mean + s.sd) - X(s.mean - s.sd)}" height="40"/>`;
  h += `<path class="rng" d="M${X(s.min)} 14V22M${X(s.min)} 18H${X(s.max)}M${X(s.max)} 14V22"/>`;
  for (let i = 0; i < N; i++) {
    const j = (((Math.sin(i * 12.9898 + 78.233) * 43758.5453) % 1) + 1) % 1;
    h += `<circle class="dot" cx="${X(vals[i])}" cy="${yA - 6 - j * 30}" r="${N > 300 ? 2.2 : 3}"/>`;
  }
  h += `<line class="mean" x1="${X(s.mean)}" x2="${X(s.mean)}" y1="${yA - 42}" y2="${yA}"/>`;
  if (T != null)
    h += `<line class="tru" x1="${X(T)}" x2="${X(T)}" y1="${yA - 42}" y2="${yA + 4}"/>`;
  h += `<line class="ax" x1="${L}" x2="${R}" y1="${yA}" y2="${yA}"/>`;
  const { ticks, step } = niceTicks(lo, hi, 6);
  for (const v of ticks)
    h += `<line class="tk" x1="${X(v)}" x2="${X(v)}" y1="${yA}" y2="${yA + 5}"/><text class="tl" x="${X(v)}" y="${yA + 17}">${fT(v, step)}</text>`;
  h += `<text class="tl" x="${X(s.max) + 4}" y="21" style="text-anchor:start">max − min</text>`;
  if (s.sd > 0)
    h += `<text class="tl" x="${X(s.mean + s.sd) + 4}" y="${yA - 32}" style="text-anchor:start">±σ</text>`;
  svg.innerHTML = h;
}
async function runSeries() {
  if (st.running) return;
  const rawN = parseNum($("#nRuns").value);
  const N = Math.max(2, Math.min(2000, Number.isFinite(rawN) ? Math.round(rawN) : 100));
  const rot = $("#rotChk").checked;
  if (st.mode === "manual") setMode("auto");
  st.running = true;
  const btn = $("#runBtn");
  btn.disabled = true;
  const lbl = $("#runLbl");
  const s = sz();
  for (let k = 0; k < N; k++) {
    st.tx = (Math.random() - 0.5) * s;
    st.ty = (Math.random() - 0.5) * s;
    if (rot) st.ang = Math.random() * TAU;
    buildWorld();
    const m = measure(st.wr, s, st.thr);
    st.series.push(rowFrom(m, "auto"));
    if (k % 15 === 14) {
      lbl.textContent = k + 1 + "/" + N;
      st.auto = m;
      req();
      await new Promise((r) => setTimeout(r, 0));
    }
  }
  lbl.textContent = t("ser.run");
  btn.disabled = false;
  st.running = false;
  save();
  remeasure(false);
  fitCam();
  updateSeries();
  sound("done");
  toast(t("toast.addedAuto", { n: N }), { kind: "ok", at: $("#pane-series") });
}
function clearSeriesNow() {
  if (!st.series.length) return toast(t("toast.seriesEmpty"), { kind: "warn", at: $("#pane-series") });
  st.series = [];
  save();
  updateSeries();
  $("#csvOut").hidden = true;
  toast(t("toast.seriesCleared"), { kind: "ok", at: $("#pane-series") });
}
$("#runBtn").addEventListener("click", runSeries);
$("#varSeg").addEventListener("click", (e) => {
  const b = e.target.closest("button");
  if (!b) return;
  st.sVar = b.dataset.v;
  $$("#varSeg button").forEach((x) => {
    const on = x === b;
    x.classList.toggle("on", on);
    x.setAttribute("aria-pressed", String(on));
  });
  updateSeries();
});
let clearArm = 0;
$("#clearBtn").addEventListener("click", () => {
  const lbl = $("#clearLbl");
  if (!st.series.length) return toast(t("toast.seriesEmpty"), { kind: "warn", at: $("#pane-series") });
  if (!clearArm) {
    lbl.textContent = t("ser.clearConfirm");
    clearArm = setTimeout(() => {
      clearArm = 0;
      lbl.textContent = t("ser.clear");
    }, 3000);
    return;
  }
  clearTimeout(clearArm);
  clearArm = 0;
  lbl.textContent = t("ser.clear");
  clearSeriesNow();
});
$("#copyBtn").addEventListener("click", () => {
  const it = getLang() === "it";
  const sep = it ? ";" : ",";
  const fmt = (v) => {
    if (typeof v !== "number") return v;
    const s = String(+v.toFixed(6));
    return it ? s.replace(".", ",") : s;
  };
  const header = it
    ? "n;modo;figura;quadretti_lato;lato_cm;A_min;A_max;A_media;delta;A_est"
    : "n,mode,shape,squares_per_side,side_cm,A_min,A_max,A_avg,delta,A_est";
  const csv = [header]
    .concat(
      st.series.map((r, i) =>
        [i + 1, r.mode, '"' + r.shape + '"', r.n, r.s, r.min, r.max, r.avg, r.d, r.est]
          .map(fmt)
          .join(sep),
      ),
    )
    .join("\n");
  const ta = $("#csvOut");
  ta.value = csv;
  const fallback = () => {
    ta.hidden = false;
    ta.focus();
    ta.select();
    toast(t("toast.csvFallback"), { at: $("#pane-series") });
  };
  if (navigator.clipboard && navigator.clipboard.writeText)
    navigator.clipboard.writeText(csv).then(() => toast(t("toast.csvCopied"), { kind: "ok", at: $("#pane-series") }), fallback);
  else fallback();
});

export {
  rowFrom,
  record,
  save,
  load,
  stats,
  VARN,
  VARH,
  updateSeries,
  drawHist,
  drawStrip,
  runSeries,
  clearSeriesNow,
  clearArm,
};
