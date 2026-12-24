// Debt Lab · main.js
// Entry point: kit setup, controls, presets, animation loop, pointer interaction and CSV export.
import {
  initKit,
  initTabs,
  t,
  icon,
  readColors,
  onTheme,
  onLang,
  getLang,
  fmtNum,
  toast,
  showQR,
  sound,
  markDefaults,
} from "../../kit/kit.js";
import { initCompositions } from "../../kit/phone.js";
import { stageViews } from "../../kit/stage.js";
import STRINGS from "./strings.js";
import { DEFAULTS, PRESETS, factor, fixedPoint, minSurplus, simulate, classify, toCSV } from "./model.js";
import { drawStage, computeCobwebBounds } from "./plot.js";

const VERSION = "1.0.0";

const S = {
  d0: DEFAULTS.d0,
  r: DEFAULTS.r,
  g: DEFAULTS.g,
  s: DEFAULTS.s,
  years: DEFAULTS.years,
  shown: DEFAULTS.years,
  speed: 5,
  running: false,
  view: "time",
  activePreset: "A",
  showCompare: false,
  showFixed: true,
  showRefs: false,
  cobwebStep5: true,
  cobwebAutoZoom: true,
  hoverYear: null,
  hintDismissed: false,
  cobwebView: null,
  cobwebTarget: null,
};

const $ = (id) => document.getElementById(id);

function readHash() {
  const raw = location.hash.replace(/^#/, "");
  if (!raw) return;
  const p = new URLSearchParams(raw);
  const num = (k, lo, hi) => {
    if (!p.has(k)) return null;
    const v = Number(p.get(k));
    return Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : null;
  };
  const d0 = num("d0", 20, 200);
  const r = num("r", 0, 10);
  const g = num("g", -4, 10);
  const s = num("s", -6, 8);
  const y = num("y", 10, 50);
  if (d0 !== null) S.d0 = d0;
  if (r !== null) S.r = r;
  if (g !== null) S.g = g;
  if (s !== null) S.s = s;
  if (y !== null && [10, 20, 30, 50].includes(y)) S.years = y;
  if (p.get("v") === "cobweb") S.view = "cobweb";
  S.shown = S.years;
  S.activePreset = detectPreset();
}

function writeHash() {
  const p = new URLSearchParams();
  if (S.d0 !== DEFAULTS.d0) p.set("d0", String(S.d0));
  if (S.r !== DEFAULTS.r) p.set("r", String(S.r));
  if (S.g !== DEFAULTS.g) p.set("g", String(S.g));
  if (S.s !== DEFAULTS.s) p.set("s", String(S.s));
  if (S.years !== DEFAULTS.years) p.set("y", String(S.years));
  if (S.view !== "time") p.set("v", S.view);
  const next = p.toString() ? `#${p.toString()}` : "";
  if (location.hash !== next) history.replaceState(null, "", next || location.pathname + location.search);
}

function detectPreset() {
  for (const [id, p] of Object.entries(PRESETS)) {
    if (S.d0 === p.d0 && S.r === p.r && S.g === p.g && S.s === p.s) return id;
  }
  return null;
}

function pct(x, digits = 1, signed = false) {
  const sign = signed && x > 0 ? "+" : "";
  return `${sign}${fmtNum(x, digits)}%`;
}

initKit({
  slug: "debt-lab",
  name: "Debt Lab",
  version: VERSION,
  strings: STRINGS,
  menu: [
    {
      icon: "link",
      label: "menu.share",
      onClick: () => {
        writeHash();
        navigator.clipboard?.writeText(location.href).then(() => toast(t("copied"), { kind: "ok" }));
      },
    },
    {
      icon: "qr",
      label: "menu.qr",
      onClick: () => {
        writeHash();
        showQR(location.href);
      },
    },
    {
      icon: "reset",
      label: "menu.reset",
      onClick: () => applyPreset("A", false),
    },
  ],
});

for (const b of document.querySelectorAll("[data-ic]")) b.insertAdjacentHTML("afterbegin", icon(b.dataset.ic));

readHash();

// ---------- DOM refs ----------
const cv = $("cv");
const d0R = $("d0R");
const rR = $("rR");
const gR = $("gR");
const sR = $("sR");
let C = readColors();
let lastFrame = null;

function syncInputs() {
  d0R.value = String(S.d0);
  rR.value = String(S.r);
  gR.value = String(S.g);
  sR.value = String(S.s);
  for (const b of document.querySelectorAll("#presets button")) {
    b.classList.toggle("on", b.dataset.pre === S.activePreset);
  }
  for (const b of document.querySelectorAll("#viewSeg button")) {
    b.classList.toggle("on", b.dataset.view === S.view);
  }
  for (const b of document.querySelectorAll("#yearsSeg button")) {
    b.classList.toggle("on", Number(b.dataset.v) === S.years);
  }
  for (const b of document.querySelectorAll("#speedSeg button")) {
    b.classList.toggle("on", Number(b.dataset.v) === S.speed);
  }
  const cmp = $("chipCompare");
  cmp.classList.toggle("na", S.view === "cobweb");
  cmp.classList.toggle("on", S.showCompare);
  cmp.setAttribute("aria-pressed", String(S.showCompare));
  $("chipFixed").classList.toggle("on", S.showFixed);
  $("chipFixed").setAttribute("aria-pressed", String(S.showFixed));
  const refs = $("chipRefs");
  refs.classList.toggle("na", S.view === "cobweb");
  refs.classList.toggle("on", S.showRefs);
  refs.setAttribute("aria-pressed", String(S.showRefs));
  const step5 = $("chipStep5");
  step5.classList.toggle("na", S.view !== "cobweb");
  step5.classList.toggle("on", S.cobwebStep5);
  step5.setAttribute("aria-pressed", String(S.cobwebStep5));
  const zoom = $("chipZoom");
  zoom.hidden = S.view !== "cobweb";
  zoom.classList.toggle("on", S.cobwebAutoZoom);
  zoom.setAttribute("aria-pressed", String(S.cobwebAutoZoom));
}

function updateLabelsAndPanels(series, fp, status) {
  $("d0Out").textContent = pct(S.d0, 0);
  $("rOut").textContent = pct(S.r, 1);
  $("gOut").textContent = pct(S.g, 1);
  const sNote = S.s < 0 ? ` (${t("p.sDeficit")})` : S.s > 0 ? ` (${t("p.sSurplus")})` : "";
  $("sOut").textContent = `${pct(S.s, 1, true)}${sNote}`;
  $("yearsOut").textContent = `${S.years} ${t("p.yearsUnit")}`;
  $("clock").textContent = t("clock", { n: S.shown });

  $("playIcon").innerHTML = icon(S.running ? "pause" : "play");
  $("playLbl").textContent = t(S.running ? "pause" : "play");
  $("playBtn").setAttribute("aria-label", t(S.running ? "pause" : "play"));

  // Dynamics box
  const a = factor(S.r, S.g);
  const dynF = $("dynFactor");
  const dynKind = S.g > S.r ? "dyn.stable" : S.r > S.g ? "dyn.unstable" : "dyn.neutral";
  dynF.textContent = `${fmtNum(a, 3)} · ${t(dynKind)}`;
  dynF.className = S.g > S.r ? "ok" : S.r > S.g ? "bad" : "";

  const dynFp = $("dynFixed");
  if (fp.value === null) {
    dynFp.textContent = t("dyn.none");
    dynFp.className = "";
  } else {
    dynFp.textContent = `${pct(fp.value, 1)} · ${t(fp.kind === "attracting" ? "dyn.attracting" : "dyn.repelling")}`;
    dynFp.className = fp.kind === "attracting" ? "ok" : "bad";
  }

  const smin = minSurplus(S.d0, S.r, S.g);
  $("dynSmin").textContent = pct(smin, 1, true);

  // Stage readout
  const curVal = series[S.shown];
  const badgeClass = status === "converges" ? "ok" : status === "falls" || status === "steady" ? "mid" : "bad";
  $("readout").innerHTML =
    `<span>d<sub>0</sub></span><b>${pct(S.d0, 0)}</b>` +
    `<span>d<sub>${S.shown}</sub></span><b>${pct(curVal, 1)}</b>` +
    `<span>d*</span><b>${fp.value === null ? "—" : pct(fp.value, 1)}</b>` +
    `<p class="badge ${badgeClass}">${t(`status.${status}`)}</p>`;

  // Hint
  const hint = $("hint");
  hint.textContent = t(S.view === "cobweb" ? "hint.cobweb" : "hint.time");
  hint.classList.toggle("away", S.hintDismissed);

  // Values table
  const tb = $("tbody");
  let html = "";
  for (let i = 0; i < series.length; i++) {
    const d = series[i];
    const delta = i === 0 ? null : d - series[i - 1];
    const cls = delta === null ? "" : delta > 0.05 ? "pos" : delta < -0.05 ? "neg" : "";
    const cur = i === S.shown ? ' class="cur"' : "";
    html += `<tr${cur}><td>${i}</td><td>${pct(d, 1)}</td><td class="${cls}">${delta === null ? "—" : `${delta > 0 ? "+" : ""}${fmtNum(delta, 1)}`}</td></tr>`;
  }
  tb.innerHTML = html;
}

let zoomRaf = 0;
let zoomLast = 0;
let draggingD0 = false;

function reducedMotion() {
  return window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

function updateCobwebTarget(snap = false) {
  if (S.view !== "cobweb") return;
  const series = simulate(S);
  const fp = fixedPoint(S.r, S.g, S.s);
  const target = computeCobwebBounds(S, series, fp);
  S.cobwebTarget = target;
  if (snap || !S.cobwebView || reducedMotion()) {
    S.cobwebView = { ...target };
    return;
  }
  if (!zoomRaf) {
    zoomLast = 0;
    zoomRaf = requestAnimationFrame(stepCobwebZoom);
  }
}

function stepCobwebZoom(now) {
  zoomRaf = 0;
  if (S.view !== "cobweb" || !S.cobwebView || !S.cobwebTarget) return;
  const dt = zoomLast ? Math.min(0.05, (now - zoomLast) / 1000) : 1 / 60;
  zoomLast = now;
  const k = 1 - Math.exp(-dt * 11);
  S.cobwebView.min += (S.cobwebTarget.min - S.cobwebView.min) * k;
  S.cobwebView.max += (S.cobwebTarget.max - S.cobwebView.max) * k;
  const done =
    Math.abs(S.cobwebTarget.min - S.cobwebView.min) < 0.12 &&
    Math.abs(S.cobwebTarget.max - S.cobwebView.max) < 0.12;
  if (done) {
    S.cobwebView = { ...S.cobwebTarget };
  }
  lastFrame = drawStage(cv, S, C);
  if (!done) {
    zoomRaf = requestAnimationFrame(stepCobwebZoom);
  }
}

function render(snapZoom = false) {
  syncInputs();
  if (S.view === "cobweb" && !draggingD0) {
    updateCobwebTarget(snapZoom);
  }
  lastFrame = drawStage(cv, S, C);
  if (lastFrame) {
    updateLabelsAndPanels(lastFrame.series, lastFrame.fp, lastFrame.status);
  }
  writeHash();
}

function applyPreset(id, announce = true) {
  const p = PRESETS[id];
  if (!p) return;
  S.d0 = p.d0;
  S.r = p.r;
  S.g = p.g;
  S.s = p.s;
  S.activePreset = id;
  S.running = false;
  S.shown = S.years;
  S.hoverYear = null;
  render();
  if (announce) {
    sound("done");
    toast(t("pre.toast", { name: t(`pre.${id}`) }), { title: t(`pre.${id}`), kind: "ok" });
  }
}

// ---------- Controls ----------
function onParamChange() {
  S.d0 = Number(d0R.value);
  S.r = Number(rR.value);
  S.g = Number(gR.value);
  S.s = Number(sR.value);
  S.activePreset = detectPreset();
  if (!S.running) S.shown = S.years;
  render();
}
for (const el of [d0R, rR, gR, sR]) el.addEventListener("input", onParamChange);

for (const b of document.querySelectorAll("#presets button")) {
  b.addEventListener("click", () => applyPreset(b.dataset.pre, true));
}

for (const b of document.querySelectorAll("#viewSeg button")) {
  b.addEventListener("click", () => {
    S.view = b.dataset.view;
    S.hoverYear = null;
    S.hintDismissed = false;
    S.cobwebView = null;
    render(true);
  });
}

for (const b of document.querySelectorAll("#yearsSeg button")) {
  b.addEventListener("click", () => {
    S.years = Number(b.dataset.v);
    S.shown = S.years;
    S.running = false;
    S.hoverYear = null;
    render();
  });
}

for (const b of document.querySelectorAll("#speedSeg button")) {
  b.addEventListener("click", () => {
    S.speed = Number(b.dataset.v);
    render();
  });
}

$("chipCompare").addEventListener("click", () => {
  S.showCompare = !S.showCompare;
  render();
});
$("chipFixed").addEventListener("click", () => {
  S.showFixed = !S.showFixed;
  render();
});
$("chipRefs").addEventListener("click", () => {
  S.showRefs = !S.showRefs;
  render();
});
$("chipStep5").addEventListener("click", () => {
  S.cobwebStep5 = !S.cobwebStep5;
  render();
});
$("chipZoom").addEventListener("click", () => {
  S.cobwebAutoZoom = !S.cobwebAutoZoom;
  render();
});

$("moreBtn").addEventListener("click", () => {
  const box = $("moreBox");
  const open = box.hidden;
  box.hidden = !open;
  $("moreBtn").setAttribute("aria-expanded", String(open));
});

$("csvBtn").addEventListener("click", () => {
  const csv = toCSV(simulate(S), getLang());
  navigator.clipboard?.writeText(csv).then(() => {
    sound("done");
    toast(t("csv.copied"), { kind: "ok", at: $("pane-table") });
  });
});

// ---------- Animation loop (year by year) ----------
let lastTime = 0;
let acc = 0;

function tick(now) {
  if (!S.running) {
    lastTime = 0;
    return;
  }
  if (lastTime) {
    const dt = Math.min(0.1, (now - lastTime) / 1000);
    acc += dt * S.speed;
    if (acc >= 1) {
      const steps = Math.floor(acc);
      acc -= steps;
      S.shown = Math.min(S.years, S.shown + steps);
      if (S.shown >= S.years) {
        S.running = false;
        sound("done");
      }
      render();
    }
  }
  lastTime = now;
  if (S.running) requestAnimationFrame(tick);
}

function togglePlay() {
  if (S.running) {
    S.running = false;
    render();
    return;
  }
  if (S.shown >= S.years) S.shown = 0;
  S.running = true;
  acc = 0;
  lastTime = 0;
  render();
  requestAnimationFrame(tick);
}

function stepOne() {
  S.running = false;
  S.shown = S.shown >= S.years ? 1 : S.shown + 1;
  render();
}

function resetSim() {
  S.running = false;
  S.shown = 0;
  S.hoverYear = null;
  render();
}

$("playBtn").addEventListener("click", togglePlay);
$("stepBtn").addEventListener("click", stepOne);
$("resetBtn").addEventListener("click", resetSim);

window.addEventListener("keydown", (e) => {
  if (e.target && /INPUT|TEXTAREA|SELECT/.test(e.target.tagName)) return;
  if (document.querySelector("dialog[open]")) return;
  if (e.code === "Space") {
    e.preventDefault();
    togglePlay();
  } else if (e.key === "ArrowRight") {
    e.preventDefault();
    stepOne();
  } else if (e.key === "r" || e.key === "R") {
    e.preventDefault();
    resetSim();
  }
});

// ---------- Canvas pointer interaction (hover in time view, drag d0 in cobweb) ----------

function canvasPos(e) {
  const rect = cv.getBoundingClientRect();
  return { x: e.clientX - rect.left, y: e.clientY - rect.top };
}

function nearD0(pt) {
  if (!lastFrame || S.view !== "cobweb") return false;
  const L = lastFrame.layout;
  const dx = pt.x - L.toX(S.d0);
  const dy = pt.y - L.toY(S.d0);
  return dx * dx + dy * dy <= 22 * 22;
}

cv.addEventListener("pointerdown", (e) => {
  const pt = canvasPos(e);
  if (S.view === "cobweb" && nearD0(pt)) {
    draggingD0 = true;
    S.hintDismissed = true;
    if (zoomRaf) {
      cancelAnimationFrame(zoomRaf);
      zoomRaf = 0;
    }
    S.cobwebView = { min: lastFrame.layout.xMin, max: lastFrame.layout.xMax };
    cv.setPointerCapture(e.pointerId);
    cv.classList.add("dragging");
  }
});

cv.addEventListener("pointermove", (e) => {
  if (!lastFrame) return;
  const pt = canvasPos(e);
  const L = lastFrame.layout;
  if (draggingD0) {
    const raw = L.fromX(pt.x);
    const snapped = Math.round(Math.min(200, Math.max(20, raw)) / 5) * 5;
    if (snapped !== S.d0) {
      S.d0 = snapped;
      S.activePreset = detectPreset();
      render();
    }
    return;
  }
  if (S.view === "cobweb") {
    cv.classList.toggle("grabbable", nearD0(pt));
    return;
  }
  cv.classList.remove("grabbable");
  if (pt.x >= L.x0 && pt.x <= L.x0 + L.pw && pt.y >= L.y0 && pt.y <= L.y0 + L.ph) {
    const yr = Math.max(0, Math.min(S.years, Math.round(L.fromX(pt.x))));
    if (yr !== S.hoverYear) {
      S.hoverYear = yr;
      S.hintDismissed = true;
      render();
    }
  } else if (S.hoverYear !== null) {
    S.hoverYear = null;
    render();
  }
});

function stopDrag() {
  if (!draggingD0) return;
  draggingD0 = false;
  cv.classList.remove("dragging");
  render();
}
cv.addEventListener("pointerup", stopDrag);
cv.addEventListener("pointercancel", stopDrag);
cv.addEventListener("pointerleave", () => {
  if (S.hoverYear !== null) {
    S.hoverYear = null;
    render();
  }
});

// ---------- Lifecycle ----------
initTabs(document, () => render());
new ResizeObserver(() => render()).observe(cv);
onTheme(() => {
  C = readColors();
  render();
});
onLang(() => render());

render();
markDefaults();
initCompositions({ rest: "watch", split: 0.5 });

// ---------- the other view as a picture (kit: stageViews), cut to the plot ----------
const shot = document.createElement("canvas");
stageViews({
  playing: () => S.running,
  inks: { time: [1.7, ["--force", "--vel", "--pos", "--ek"]], cobweb: [1.7, ["--force", "--vel", "--pos", "--ek"]] },
  draw(view, to) {
    const size = { width: to.clientWidth * 2.4 + 64, height: to.clientHeight * 2.4 + 66 },
      f = drawStage(shot, { ...S, view, hoverYear: null, cobwebView: null, cobwebAutoZoom: true }, C, size);
    if (!f) return null;
    const { x0, y0, pw, ph } = f.layout,
      k = shot.width / size.width,
      c = document.createElement("canvas");
    // as wide as the picture, on the middle of the plot
    c.width = Math.max(pw, (ph * to.clientWidth) / to.clientHeight) * k;
    c.height = ph * k;
    c.getContext("2d").drawImage(shot, c.width / 2 - (x0 + pw / 2) * k, -y0 * k);
    return c;
  },
});
