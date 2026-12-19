// Zeta Lab · main.js
// Entry point: kit setup, state, the colour map of ζ(s) (left), the image of ζ(σ + it) (right).
import { initKit, initTabs, t, icon, readColors, onTheme, onLang, fmtNum, fmtSci, niceTicks, store, toast, markDefaults } from "../../kit/kit.js";
import { initCompositions } from "../../kit/phone.js";
import STRINGS from "./strings.js";
import { zeta, abs, arg, ZEROS, MAX_T } from "./zeta.js";

const VERSION = "0.1.0";
const $ = (id) => document.getElementById(id);
const FONT = '11px "Space Mono", ui-monospace, monospace';

initKit({
  slug: "zeta-lab",
  name: "Zeta Lab",
  version: VERSION,
  strings: STRINGS,
  menu: [
    { icon: "link", label: "menu.share", onClick: () => navigator.clipboard?.writeText(location.href).then(() => toast(t("copied"))) },
    { icon: "reset", label: "menu.reset", onClick: () => { store.remove("state"); location.reload(); } },
  ],
});
for (const b of document.querySelectorAll("[data-ic]")) b.insertAdjacentHTML("afterbegin", icon(b.dataset.ic));

// ---------- state ----------
const saved = store.getJSON("state", {}) || {};
const S = { s: [0.5, ZEROS[0]], T: 40, cx: 0.5, cy: 12, sc: 0, line: true, zeros: true, bands: true, ...saved };
const save = () => store.setJSON("state", S);
let C = readColors();
const cv = $("cv"),
  img = $("img");

// ---------- the map ----------
function hslToRgb(h, s, l) {
  const a = s * Math.min(l, 1 - l),
    f = (n) => {
      const k = (n + h * 12) % 12;
      return l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1));
    };
  return [f(0) * 255, f(8) * 255, f(4) * 255];
}
let shown = null, // last complete image { canvas, cx, cy, sc, W, H }
  job = null, // progressive high resolution pass
  gen = 0;

function paintRows(j, budgetMs) {
  const t0 = performance.now();
  const { cols, rows, cell, v, data } = j;
  while (j.row < rows) {
    const im = v.cy - ((j.row + 0.5) * cell - v.H / 2) / v.sc;
    for (let i = 0; i < cols; i++) {
      const re = v.cx + ((i + 0.5) * cell - v.W / 2) / v.sc;
      const z = zeta([re, im]);
      const p = 4 * (j.row * cols + i);
      let rgb = null;
      if (Number.isNaN(z[0])) {
        if (Math.abs(im) < 1e-9 || (re - 1) ** 2 + im * im < 0.02) rgb = [255, 255, 255]; // the pole
        else { data[p + 3] = 0; continue; }
      } else {
        const m = abs(z);
        const hue = (arg(z) / (2 * Math.PI) + 1) % 1;
        let l = 0.06 + 0.86 * (m / (m + 1));
        if (S.bands) l *= 0.9 + 0.1 * (Math.log2(m + 1e-300) - Math.floor(Math.log2(m + 1e-300)));
        rgb = hslToRgb(hue, 0.85, l);
      }
      data[p] = rgb[0];
      data[p + 1] = rgb[1];
      data[p + 2] = rgb[2];
      data[p + 3] = 255;
    }
    j.row++;
    if (performance.now() - t0 > budgetMs) break;
  }
  return j.row >= rows;
}
function makeJob(cell, W, H) {
  const cols = Math.ceil(W / cell),
    rows = Math.ceil(H / cell);
  const c = document.createElement("canvas");
  c.width = cols;
  c.height = rows;
  const ctx = c.getContext("2d");
  const id = ctx.createImageData(cols, rows);
  return { cols, rows, cell, row: 0, canvas: c, ctx, id, data: id.data, v: { cx: S.cx, cy: S.cy, sc: S.sc, W, H }, bands: S.bands };
}
function finish(j) {
  j.ctx.putImageData(j.id, 0, 0);
  shown = { canvas: j.canvas, ...j.v, smooth: j.cell < 3 };
}
function scheduleMap() {
  const r = cv.getBoundingClientRect();
  if (r.width < 2 || r.height < 2) return;
  gen++;
  const coarse = makeJob(8, r.width, r.height);
  paintRows(coarse, 1e9);
  finish(coarse);
  job = makeJob(2, r.width, r.height);
  job.gen = gen;
  draw();
  requestAnimationFrame(pump);
}
function pump() {
  if (!job || job.gen !== gen) return;
  if (paintRows(job, 10)) {
    finish(job);
    job = null;
    draw();
  } else requestAnimationFrame(pump);
}

// ---------- view <-> plane ----------
let W = 0, H = 0;
const X = (re) => W / 2 + (re - S.cx) * S.sc;
const Y = (im) => H / 2 - (im - S.cy) * S.sc;
const reOf = (x) => S.cx + (x - W / 2) / S.sc;
const imOf = (y) => S.cy - (y - H / 2) / S.sc;
function homeView() {
  const r = cv.getBoundingClientRect();
  S.cx = 0.5;
  S.cy = 11;
  S.sc = Math.max(8, r.height / 24);
}

const tick = (v) => {
  const s = fmtNum(v, 6);
  return /[.,]/.test(s) ? s.replace(/[.,]?0+$/, "") : s;
};
// ---------- drawing: the map ----------
function label(ctx, str, x, y, align = "left") {
  ctx.font = FONT;
  ctx.textAlign = align;
  ctx.lineWidth = 3;
  ctx.strokeStyle = C.surface;
  ctx.strokeText(str, x, y);
  ctx.fillStyle = C.ink;
  ctx.fillText(str, x, y);
}
function haloLine(ctx, x0, y0, x1, y1, w, dash) {
  ctx.setLineDash(dash || []);
  ctx.lineWidth = w + 3;
  ctx.strokeStyle = C.surface;
  ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke();
  ctx.lineWidth = w;
  ctx.strokeStyle = C.ink;
  ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke();
  ctx.setLineDash([]);
}
function ring(ctx, x, y, r) {
  ctx.lineWidth = 4; ctx.strokeStyle = C.surface;
  ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.stroke();
  ctx.lineWidth = 1.75; ctx.strokeStyle = C.ink;
  ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.stroke();
}
function drawMap() {
  const r = cv.getBoundingClientRect(),
    dpr = Math.min(devicePixelRatio || 1, 2);
  if (r.width < 2 || r.height < 2) return;
  W = r.width; H = r.height;
  const pw = Math.round(W * dpr), ph = Math.round(H * dpr);
  if (cv.width !== pw || cv.height !== ph) { cv.width = pw; cv.height = ph; }
  const ctx = cv.getContext("2d");
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.fillStyle = C.surface;
  ctx.fillRect(0, 0, W, H);
  if (shown) {
    const x0 = X(shown.cx - shown.W / (2 * shown.sc)),
      y0 = Y(shown.cy + shown.H / (2 * shown.sc));
    ctx.imageSmoothingEnabled = shown.smooth;
    ctx.drawImage(shown.canvas, x0, y0, (shown.W / shown.sc) * S.sc, (shown.H / shown.sc) * S.sc);
  }
  const reMin = reOf(0), reMax = reOf(W), imMax = imOf(0), imMin = imOf(H);
  // axes
  ctx.globalAlpha = 0.55;
  if (reMin < 0 && reMax > 0) haloLine(ctx, X(0), 0, X(0), H, 1);
  if (imMin < 0 && imMax > 0) haloLine(ctx, 0, Y(0), W, Y(0), 1);
  ctx.globalAlpha = 1;
  if (S.line) {
    haloLine(ctx, X(0), 0, X(0), H, 1.25, [3, 5]);
    haloLine(ctx, X(1), 0, X(1), H, 1.25, [3, 5]);
    haloLine(ctx, X(0.5), 0, X(0.5), H, 2.25, [8, 5]);
  }
  if (S.zeros) {
    for (const g of ZEROS) for (const sg of [1, -1]) {
      const y = Y(sg * g);
      if (y > -8 && y < H + 8) ring(ctx, X(0.5), y, 5);
    }
    for (let k = 2; k <= 40; k += 2) if (X(-k) > -8 && X(-k) < W + 8 && imMin < 1 && imMax > -1) ring(ctx, X(-k), Y(0), 5);
  }
  // pole
  if (X(1) > 0 && X(1) < W && Y(0) > 0 && Y(0) < H) label(ctx, t("pole"), X(1) + 8, Y(0) - 8);
  // ticks and labels on the edges
  for (const v of niceTicks(reMin, reMax, Math.max(3, W / 90))) {
    ctx.fillStyle = C.ink; ctx.fillRect(X(v) - 0.75, H - 6, 1.5, 6);
    label(ctx, tick(v), X(v), H - 10, "center");
  }
  for (const v of niceTicks(imMin, imMax, Math.max(3, H / 60))) {
    ctx.fillStyle = C.ink; ctx.fillRect(0, Y(v) - 0.75, 6, 1.5);
    label(ctx, tick(v) + "i", 9, Y(v) + 4);
  }
  label(ctx, "σ", W - 10, H - 24, "right");
  label(ctx, "t", 12, 14);
  if (shown && job) label(ctx, "…", W - 12, 16, "right");
  // selected s
  const sx = X(S.s[0]), sy = Y(S.s[1]);
  ctx.lineWidth = 4; ctx.strokeStyle = C.surface; ctx.strokeRect(sx - 6, sy - 6, 12, 12);
  ctx.lineWidth = 2; ctx.strokeStyle = C.ink; ctx.strokeRect(sx - 6, sy - 6, 12, 12);
  label(ctx, "s", sx + 10, sy - 8);
}

// ---------- drawing: image of ζ(σ + it) ----------
let curveKey = "", curve = null;
function getCurve() {
  const tLo = Math.min(0, S.s[1]), tHi = Math.max(S.T, S.s[1]), sg = S.s[0];
  const key = [sg, tLo, tHi].join();
  if (key === curveKey) return curve;
  const n = Math.min(3000, Math.ceil((tHi - tLo) / 0.02)),
    pts = [];
  for (let i = 0; i <= n; i++) pts.push(zeta([sg, tLo + ((tHi - tLo) * i) / n]));
  const ms = pts.map(abs).filter(Number.isFinite).sort((a, b) => a - b);
  const cap = (ms[Math.floor(ms.length * 0.97)] || 1) * 1.6;
  let x0 = 0, x1 = 0, y0 = 0, y1 = 0;
  for (const p of pts) if (abs(p) <= cap) { x0 = Math.min(x0, p[0]); x1 = Math.max(x1, p[0]); y0 = Math.min(y0, p[1]); y1 = Math.max(y1, p[1]); }
  curveKey = key;
  curve = { pts, box: [x0, x1, y0, y1] };
  return curve;
}
function drawImage() {
  const r = img.getBoundingClientRect(), dpr = Math.min(devicePixelRatio || 1, 2);
  if (r.width < 2 || r.height < 2) return;
  const pw = Math.round(r.width * dpr), ph = Math.round(r.height * dpr);
  if (img.width !== pw || img.height !== ph) { img.width = pw; img.height = ph; }
  const ctx = img.getContext("2d");
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  const w = r.width, h = r.height, pad = 22;
  const { pts, box } = getCurve();
  const dx = (box[1] - box[0]) * 1.1 || 1, dy = (box[3] - box[2]) * 1.1 || 1;
  const sc = Math.min((w - 2 * pad) / dx, (h - 2 * pad) / dy);
  const mx = (box[0] + box[1]) / 2, my = (box[2] + box[3]) / 2;
  const px = (re) => w / 2 + (re - mx) * sc, py = (im) => h / 2 - (im - my) * sc;
  ctx.clearRect(0, 0, w, h);
  ctx.save();
  ctx.beginPath(); ctx.rect(0, 0, w, h); ctx.clip();
  // axes
  ctx.strokeStyle = C.muted; ctx.lineWidth = 1;
  ctx.beginPath(); ctx.moveTo(0, py(0)); ctx.lineTo(w, py(0)); ctx.moveTo(px(0), 0); ctx.lineTo(px(0), h); ctx.stroke();
  for (const v of niceTicks((0 - w / 2) / sc + mx, (w - w / 2) / sc + mx, 5)) if (v) { ctx.fillStyle = C.muted; ctx.fillRect(px(v) - 0.5, py(0) - 3, 1, 6); ctx.font = FONT; ctx.textAlign = "center"; ctx.fillText(tick(v), px(v), py(0) + 16); }
  // curve
  ctx.strokeStyle = C.accent; ctx.lineWidth = 2; ctx.lineJoin = "round";
  ctx.beginPath();
  let pen = false;
  for (const p of pts) {
    if (!Number.isFinite(p[0]) || abs(p) > 1e6) { pen = false; continue; }
    if (pen) ctx.lineTo(px(p[0]), py(p[1])); else ctx.moveTo(px(p[0]), py(p[1]));
    pen = true;
  }
  ctx.stroke();
  // origin and the current value
  ctx.fillStyle = C.ink; ctx.beginPath(); ctx.arc(px(0), py(0), 3, 0, 7); ctx.fill();
  const z = zeta(S.s);
  if (Number.isFinite(z[0])) {
    ctx.strokeStyle = C.force; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(px(0), py(0)); ctx.lineTo(px(z[0]), py(z[1])); ctx.stroke();
    ctx.fillStyle = C.force; ctx.strokeStyle = C.ink; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.arc(px(z[0]), py(z[1]), 5, 0, 7); ctx.fill(); ctx.stroke();
  }
  ctx.restore();
  ctx.font = FONT; ctx.fillStyle = C.muted; ctx.textAlign = "right";
  ctx.fillText("Re ζ", w - 6, py(0) < h - 14 ? Math.min(py(0) - 6, h - 6) : h - 6);
  ctx.textAlign = "left"; ctx.fillText("Im ζ", 6, 14);
}

// ---------- controls ----------
const fmtC = (re, im, d = 4) => `${fmtNum(re, d)} ${im < 0 ? "−" : "+"} ${fmtNum(Math.abs(im), d)} i`;
function syncUI() {
  const s = S.s, z = zeta(s);
  $("sOut").textContent = "s = " + fmtC(s[0], s[1], 4);
  $("sig").value = s[0]; $("tt").value = Math.abs(s[1]); $("TT").value = S.T;
  $("sigOut").textContent = fmtNum(s[0], 3);
  $("tOut").textContent = fmtNum(s[1], 4);
  $("TOut").textContent = fmtNum(S.T, 0);
  let txt;
  if (Number.isNaN(z[0])) txt = s[0] === 1 && s[1] === 0 ? t("pole") : t("nodata");
  else {
    const m = abs(z);
    txt = `ζ(s) = ${m < 1e-6 ? "0" : fmtC(z[0], z[1], 5)}<br>|ζ| = ${m < 1e-6 ? fmtSci(m, 1) : fmtNum(m, 5)} · arg = ${m < 1e-6 ? "—" : fmtNum((arg(z) * 180) / Math.PI, 1) + "°"}`;
  }
  $("val").innerHTML = txt;
  document.querySelectorAll("#zeros .lg").forEach((b, i) => b.classList.toggle("on", s[0] === 0.5 && Math.abs(s[1] - ZEROS[i]) < 1e-6));
  for (const [id, k] of [["tgLine", "line"], ["tgZeros", "zeros"], ["tgBands", "bands"]]) $(id).setAttribute("aria-pressed", String(S[k]));
}
function draw() {
  drawMap();
  drawImage();
}
function setS(re, im, recenter = false) {
  S.s = [re, im];
  if (recenter) {
    const half = H / 2 / S.sc;
    if (Math.abs(im - S.cy) > half * 0.8) { S.cy = im; scheduleMap(); }
  }
  save(); syncUI(); draw();
}
$("zeros").innerHTML = ZEROS.map((g, i) => `<button type="button" class="lg" data-i="${i}">${fmtNum(g, 4)}</button>`).join("");
$("zeros").addEventListener("click", (e) => {
  const b = e.target.closest(".lg");
  if (b) setS(0.5, ZEROS[+b.dataset.i], true);
});
$("zeroBtn").addEventListener("click", () => {
  const next = ZEROS.find((g) => g > S.s[1] + 1e-6) ?? ZEROS[0];
  setS(0.5, next, true);
});
$("homeBtn").addEventListener("click", () => { homeView(); save(); scheduleMap(); });
$("sig").addEventListener("input", (e) => setS(+e.target.value, S.s[1]));
$("tt").addEventListener("input", (e) => setS(S.s[0], +e.target.value, true));
$("TT").addEventListener("input", (e) => { S.T = +e.target.value; save(); syncUI(); draw(); });
for (const [id, k] of [["tgLine", "line"], ["tgZeros", "zeros"], ["tgBands", "bands"]])
  $(id).addEventListener("click", () => { S[k] = !S[k]; save(); if (k === "bands") scheduleMap(); else { syncUI(); draw(); } syncUI(); });

// ---------- canvas interaction: click = choose s, drag = pan, wheel = zoom ----------
let drag = null;
cv.addEventListener("pointerdown", (e) => {
  cv.setPointerCapture(e.pointerId);
  drag = { x: e.clientX, y: e.clientY, cx: S.cx, cy: S.cy, moved: false };
});
cv.addEventListener("pointermove", (e) => {
  if (!drag) return;
  const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
  if (!drag.moved && Math.hypot(dx, dy) < 5) return;
  drag.moved = true;
  S.cx = drag.cx - dx / S.sc;
  S.cy = drag.cy + dy / S.sc;
  scheduleMap();
});
cv.addEventListener("pointerup", (e) => {
  if (drag && !drag.moved) {
    const r = cv.getBoundingClientRect();
    setS(reOf(e.clientX - r.left), imOf(e.clientY - r.top));
  } else save();
  drag = null;
});
cv.addEventListener("wheel", (e) => {
  e.preventDefault();
  const r = cv.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top;
  const re = reOf(x), im = imOf(y), k = Math.exp(-e.deltaY * 0.0015);
  S.sc = Math.min(6000, Math.max(5, S.sc * k));
  S.cx = re - (x - W / 2) / S.sc;
  S.cy = im + (y - H / 2) / S.sc;
  scheduleMap();
}, { passive: false });

initTabs(document, (id) => { if (id === "curve") drawImage(); });
let rsz = 0;
new ResizeObserver(() => {
  if (cv.getBoundingClientRect().height < 2) return;
  if (!S.sc) homeView();
  drawMap();
  cancelAnimationFrame(rsz);
  rsz = requestAnimationFrame(() => { if (cv.getBoundingClientRect().height < 2) return; scheduleMap(); });
}).observe(cv);
new ResizeObserver(() => drawImage()).observe(img);
onTheme(() => { C = readColors(); draw(); });
onLang(() => { syncUI(); draw(); });
syncUI();
markDefaults();
initCompositions({ rest: "watch", split: 0.5 });
