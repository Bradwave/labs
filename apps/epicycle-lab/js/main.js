// Epicycle Lab · main.js
// Entry point: kit setup, what is computed from the selected stroke, controls, storage, files, keyboard, animation.
import { initKit, initTabs, t, icon, onTheme, onLang, fmtNum, parseNum, store, toast, sound, markDefaults, showQR } from "../../kit/kit.js";
import { toHTML } from "../../kit/mathtext.js";
import { bindPlotScrub, exportCSV } from "../../kit/plot.js";
import { initCompositions } from "../../kit/phone.js";
import { onStageRoom, stageRoom } from "../../kit/stage.js";
import { initPictures } from "./pictures.js";
import STRINGS from "./strings.js";
import DRAWINGS from "./drawings.js";
import { S, DEFAULTS, TAU, cur, terms, maxFreq, samples, zoomAt, fit, isFit } from "./state.js";
import { close, sample, fromBezier, move, stretch } from "./curve.js";
import { dft, byAmplitude, residual, trace, traceAdd, wind, termsAt, termsPos, freqAt, freqPos } from "./fourier.js";
import { toOutput, fromOutput, array, constant, pairs, parsePoints, toFile, fromFile, packPoints, unpackPoints, packCoeffs, unpackCoeffs, p5Sketch } from "./formats.js";
import { draw, drawAmps, refreshColors, ampsMap, picture, getChain } from "./view.js";
import { fromSVG } from "./svg.js";
import { createHistory } from "./history.js";
import { initEdit } from "./edit.js";
import { addImage, saveImages, restoreImages, renderImages, put, warnFull } from "./images.js";

const VERSION = "1.1.1";
const TURN = 16; // seconds for one turn at 1×
const $ = (id) => document.getElementById(id);
const $$ = (q) => [...document.querySelectorAll(q)];
const cv = $("cv");

initKit({
  slug: "epicycle-lab",
  name: "Epicycle Lab",
  version: VERSION,
  strings: STRINGS,
  menu: [
    { icon: "link", label: "menu.share", onClick: share },
    { icon: "qr", label: "kit.qr", onClick: () => cur() ? showQR(link(true)) : toast(t("toast.empty"), { kind: "warn" }) },
    { icon: "download", label: "btn.save", onClick: () => saveFile(S.curves) },
    { icon: "folder", label: "btn.load", onClick: () => $("jsonFile").click() },
    ...(document.fullscreenEnabled ? [{ icon: "full", label: "full", onClick: () => full() }] : []),
    { icon: "reset", label: "menu.reset", onClick: startOver },
  ],
});

// ---------- icons ----------
const ICONS = {
  trash: '<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v6M14 11v6"/>',
  chev: '<path d="M5 9l7 7 7-7"/>',
};
for (const b of $$("[data-ic]")) b.insertAdjacentHTML("afterbegin", icon(b.dataset.ic));
for (const [id, name] of [["delBtn", ICONS.trash], ["addBtn", "plus"]])
  $(id).insertAdjacentHTML("afterbegin", icon(name));
for (const el of $$("[data-math]")) el.innerHTML = toHTML(el.dataset.math);
for (const b of $$(".more")) {
  b.insertAdjacentHTML("beforeend", icon(ICONS.chev));
  b.addEventListener("click", () => {
    const open = b.getAttribute("aria-expanded") !== "true";
    b.setAttribute("aria-expanded", String(open));
    $(b.getAttribute("aria-controls")).hidden = !open;
  });
}

// ---------- what follows from the selected stroke ----------
const dirty = { curve: true, terms: true, wind: true, view: true, coords: true, coeffs: true };
const pathMeta = { version: -1, dt: -1, N: 0, xs: null, ys: null };
function syncPathPoints(xs, ys) {
  const len = xs.length;
  if (S.path.length === len) {
    for (let s = 0; s < len; s++) {
      S.path[s].x = xs[s];
      S.path[s].y = ys[s];
    }
  } else {
    S.path = Array.from(xs, (x, s) => ({ x, y: ys[s] }));
  }
}
function compute() {
  if (dirty.curve) {
    const c = cur();
    S.pts = c ? (S.o.close ? close(c.points) : c.points) : [];
    S.coeffs = dft(S.pts);
    if (S.o.largest) S.coeffs = byAmplitude(S.coeffs);
    S.version++;
    S.o.freq = Math.max(-maxFreq(), Math.min(maxFreq(), S.o.freq));
    dirty.curve = false;
    dirty.terms = dirty.wind = dirty.coords = dirty.coeffs = true;
  }
  if (dirty.terms) {
    const M = S.pts.length,
      N = terms();
    S.dt = M ? Math.min(TAU / 3, Math.max(TAU / 20000, (TAU / M) * Math.pow(10, S.o.dt))) : 0.01;
    if (!M) {
      S.path = [];
      pathMeta.version = -1;
    } else {
      const len = Math.max(1, Math.ceil(TAU / S.dt - 1e-6));
      const canDelta =
        pathMeta.version === S.version &&
        pathMeta.dt === S.dt &&
        pathMeta.xs &&
        pathMeta.xs.length === len &&
        Math.abs(N - pathMeta.N) < N;
      if (canDelta) {
        if (N > pathMeta.N) traceAdd(pathMeta.xs, pathMeta.ys, S.coeffs, pathMeta.N, N, S.dt, 1);
        else if (N < pathMeta.N) traceAdd(pathMeta.xs, pathMeta.ys, S.coeffs, N, pathMeta.N, S.dt, -1);
      } else {
        if (!pathMeta.xs || pathMeta.xs.length !== len) {
          pathMeta.xs = new Float64Array(len);
          pathMeta.ys = new Float64Array(len);
        } else {
          pathMeta.xs.fill(0);
          pathMeta.ys.fill(0);
        }
        traceAdd(pathMeta.xs, pathMeta.ys, S.coeffs, 0, N, S.dt, 1);
      }
      pathMeta.version = S.version;
      pathMeta.dt = S.dt;
      pathMeta.N = N;
      syncPathPoints(pathMeta.xs, pathMeta.ys);
    }
    dirty.terms = false;
    dirty.view = dirty.coeffs = true;
    syncSeries();
  }
  if (dirty.wind) {
    S.wound = S.o.view === "wind" ? wind(S.pts, S.o.freq) : [];
    dirty.wind = false;
    dirty.view = true;
    syncFreq();
  }
}
function beginTransform() {
  compute();
  const byN = new Map();
  for (let i = 0; i < S.coeffs.length; i++) byN.set(S.coeffs[i].n, S.coeffs[i]);
  return {
    pts: S.pts,
    coeffs: S.coeffs,
    byN,
    pathXs: pathMeta.xs ? pathMeta.xs.slice() : null,
    pathYs: pathMeta.ys ? pathMeta.ys.slice() : null,
  };
}
function applyTransform(base, type, arg) {
  if (!base.coeffs.length) return;
  if (type === "move") {
    const { dx, dy } = arg;
    S.pts = move(base.pts, dx, dy);
    const next = base.coeffs.slice();
    const c0 = base.coeffs[0];
    if (c0 && c0.n === 0) {
      const re = c0.re + dx,
        im = c0.im + dy;
      next[0] = { n: 0, re, im, r: Math.hypot(re, im), phi: Math.atan2(im, re) };
    }
    S.coeffs = next;
    if (base.pathXs && pathMeta.xs && pathMeta.xs.length === base.pathXs.length) {
      for (let i = 0; i < base.pathXs.length; i++) {
        pathMeta.xs[i] = base.pathXs[i] + dx;
        pathMeta.ys[i] = base.pathYs[i] + dy;
      }
      syncPathPoints(pathMeta.xs, pathMeta.ys);
    }
  } else {
    const { ox, oy, sx, sy } = arg;
    const tx = ox * (1 - sx),
      ty = oy * (1 - sy);
    S.pts = stretch(base.pts, ox, oy, sx, sy);
    const M = base.pts.length,
      uniform = Math.abs(sx - sy) <= 1e-12;
    if (uniform) {
      S.coeffs = base.coeffs.map((c) => {
        if (c.n === 0) {
          const re = c.re * sx + tx,
            im = c.im * sx + ty;
          return { n: 0, re, im, r: Math.hypot(re, im), phi: Math.atan2(im, re) };
        }
        return { n: c.n, re: c.re * sx, im: c.im * sx, r: c.r * sx, phi: c.phi };
      });
    } else {
      const p = (sx + sy) / 2,
        q = (sx - sy) / 2,
        half = M % 2 === 0 ? -M / 2 : NaN;
      S.coeffs = base.coeffs.map((c) => {
        const m = base.byN.get(-c.n) || (c.n === half ? c : null);
        const re = p * c.re + (m ? q * m.re : 0) + (c.n === 0 ? tx : 0);
        const im = p * c.im - (m ? q * m.im : 0) + (c.n === 0 ? ty : 0);
        return { n: c.n, re, im, r: Math.hypot(re, im), phi: Math.atan2(im, re) };
      });
    }
    if (base.pathXs && pathMeta.xs && pathMeta.xs.length === base.pathXs.length) {
      for (let i = 0; i < base.pathXs.length; i++) {
        pathMeta.xs[i] = ox + (base.pathXs[i] - ox) * sx;
        pathMeta.ys[i] = oy + (base.pathYs[i] - oy) * sy;
      }
      syncPathPoints(pathMeta.xs, pathMeta.ys);
    }
  }
  S.version++;
  pathMeta.version = S.version;
  dirty.curve = dirty.terms = false;
  dirty.coords = dirty.coeffs = dirty.view = true;
  if (S.o.view === "wind") dirty.wind = true;
  syncSeries();
}
const mark = (...keys) => {
  for (const k of keys) {
    if (k === "data") dirty.coords = dirty.coeffs = true;
    else dirty[k] = true;
  }
  wake?.();
};

// ---------- controls ----------
const setText = (id, s) => {
  if ($(id).textContent !== s) $(id).textContent = s;
};
const setValue = (el, v) => {
  if (document.activeElement !== el) el.value = v;
};
const press = (sel, v) => {
  for (const b of $$(`${sel} button`)) {
    b.classList.toggle("on", b.dataset.v === String(v));
    b.setAttribute("aria-pressed", String(b.dataset.v === String(v)));
  }
};
const RANGES = {
  radius: { out: (v) => fmtNum(v, 0, "px") },
  size: { out: (v) => fmtNum(v, 0) },
  eraser: { out: (v) => fmtNum(v, 0, "px") },
  follow: { out: (v) => fmtNum(v, 2) },
};
function syncSeries() {
  const max = S.coeffs.length || 1,
    M = S.pts.length,
    N = terms();
  // the slider keeps its place while it is the one being moved
  if (termsAt(+$("terms").value, max) !== N) $("terms").value = termsPos(N, max);
  setText("termsOut", t("terms.of", { n: N, max: S.coeffs.length }));
  setText("errorOut", M ? fmtNum(residual(S.pts, S.coeffs, N), 2) : "–");
  $("termsNum").dataset.max = max;
  setValue($("termsNum"), N);
  many();
  $("dt").value = S.o.dt;
  setText("dtOut", fmtNum(S.dt, 4));
  const n = samples();
  if (termsAt(+$("points").value, Math.max(1, M)) !== n) $("points").value = termsPos(n, Math.max(1, M));
  setText("pointsOut", t("terms.of", { n, max: M }));
}
// the slider of the console: how many circles, or the frequency in the winding view
function many() {
  const w = S.o.view === "wind";
  $("terms").closest(".scrub > *").hidden = w;
  $("freq").closest(".scrub > *").hidden = !w;
  setText("manyLbl", w ? `n = ${fmtNum(S.o.freq, 0)}` : `N = ${terms()}`);
}
function syncFreq() {
  many();
  const max = maxFreq();
  if (freqAt(+$("freq").value, max) !== S.o.freq) $("freq").value = freqPos(S.o.freq, max);
  setText("freqOut", fmtNum(S.o.freq, 0));
  Object.assign($("freqNum").dataset, { min: -max, max });
  setValue($("freqNum"), fmtNum(S.o.freq, 0));
}
function sync() {
  for (const [id, r] of Object.entries(RANGES)) {
    $(id).value = S.o[id];
    setText(id + "Out", r.out(S.o[id]));
  }
  for (const b of $$("[data-opt]")) {
    const on = !!S.o[b.dataset.opt];
    b.classList.toggle("on", on && b.classList.contains("lg"));
    b.setAttribute("aria-pressed", String(on));
  }
  const windOn = S.o.view === "wind";
  for (const id of ["termsNote", "coeffsNote"]) $(id).innerHTML = (t((id === "termsNote" ? "terms.note" : "coeffs.note") + (S.o.largest ? "2" : "")));
  for (const o of ["circles", "curve", "track"]) document.querySelector(`.stage [data-opt="${o}"]`).classList.toggle("na", windOn);
  press("#modeSeg", S.mode);
  press("#viewSeg", S.o.view);
  many();
  press("#speedSeg", S.o.speed);
  press("#originSeg", S.o.origin);
  setValue($("decimals"), S.o.decimals);
  setValue($("cdecimals"), S.o.cdecimals);
  setValue($("sheetW"), S.sheet.w);
  setValue($("sheetH"), S.sheet.h);
  cv.className = S.mode;
  if (S.mode !== "select") cv.style.cursor = "";
  setText("hint", t("hint." + S.mode));
  $("hint").classList.toggle("away", !!used[S.mode]);
  $("playIcon").innerHTML = icon(S.playing ? "pause" : "play");
  setText("playLbl", t(S.playing ? "pause" : "play"));
  $("playBtn").setAttribute("aria-label", t(S.playing ? "pause" : "play"));
  syncSelection();
}
function syncSelection() {
  const c = cur();
  $("delBtn").disabled = !c && !S.images[S.img];
  $("clearBtn").disabled = !S.curves.length;
  $("undoBtn").disabled = !past.canUndo;
  $("redoBtn").disabled = !past.canRedo;
  // the width on the slider is the selected stroke's, and the next stroke has the same
  if (c && c.size !== S.o.size) {
    $("size").value = S.o.size = c.size;
    setText("sizeOut", RANGES.size.out(c.size));
  }
  $("saveOneBtn").disabled = !c;
  $("noSel").hidden = !!c;
  for (const id of ["xOut", "yOut"]) $(id).disabled = !c;
  for (const b of $$("#presets .btn")) b.classList.toggle("stamped", c?.preset === b.dataset.key);
}
const past = createHistory();
const used = {}; // gestures already tried: their hints fall off
let roMode = "",
  roVals = [];
const roSet = (i, s) => {
  if (roVals[i].textContent !== s) roVals[i].textContent = s;
};
function readout() {
  const el = $("readout");
  let mode = "",
    c = null;
  if (S.coeffs.length && !S.stroke) {
    if (S.o.view === "wind") {
      c = S.coeffs.find((q) => q.n === S.o.freq);
      if (c) mode = "wind";
    } else mode = "circles";
  }
  if (mode !== roMode) {
    roMode = mode;
    if (mode === "wind") {
      el.innerHTML = `<span>${toHTML("n")}</span><b></b><span>${toHTML("|c_n|")}</span><b></b><span>${toHTML("\\phi_n")}</span><b></b><span>${toHTML("t")}</span><b></b>`;
      roVals = [...el.querySelectorAll("b")];
    } else if (mode === "circles") {
      el.innerHTML = `<span>${toHTML("N")}</span><b></b><span>${toHTML("t")}</span><b></b>`;
      roVals = [...el.querySelectorAll("b")];
    } else {
      el.innerHTML = "";
      roVals = [];
    }
  }
  if (mode === "wind") {
    roSet(0, fmtNum(c.n, 0));
    roSet(1, fmtNum(c.r, 2));
    roSet(2, fmtNum(c.phi, 2, "rad"));
    roSet(3, fmtNum(S.t, 2, "rad"));
  } else if (mode === "circles") {
    roSet(0, String(terms()));
    roSet(1, fmtNum(S.t, 2, "rad"));
  }
}

// ---------- the Data tab ----------
const paneOpen = (id) => !$("pane-" + id).hidden && $("pane-" + id).offsetParent !== null;
function renderData(doCoords = true, doCoeffs = true) {
  const has = S.pts.length > 0;
  const fill = (id, s) => {
    // not under the fingers of someone typing in it
    if (document.activeElement !== $(id) || $(id).readOnly) $(id).value = has ? s : "";
  };
  if (doCoords) {
    const d = S.o.decimals,
      out = has ? toOutput(S.pts, S.o.origin, S.sheet) : [];
    fill("xOut", array(out.map((p) => p.x), d));
    fill("yOut", array(out.map((p) => p.y), d));
    fill("pairsOut", pairs(sample(out, samples()), d));
  }
  if (doCoeffs) {
    const c = S.coeffs.slice(0, has ? terms() : 0),
      e = S.o.cdecimals;
    fill("vOut", array(c.map((q) => q.n), 0));
    fill("rOut", array(c.map((q) => q.r), e));
    fill("phiOut", array(c.map((q) => q.phi), e));
  }
}
const NAMES = { xOut: "x", yOut: "y", vOut: "v", rOut: "R", phiOut: "phi" };
const value = (id) => $(id).value;
const COPY = {
  const: (id) => constant(NAMES[id], value(id)),
  array: value,
  all: () => ["vOut", "rOut", "phiOut"].map(COPY.const).join("\n"),
  p5: () => p5Sketch(value("vOut"), value("rOut"), value("phiOut"), S.sheet),
};
for (const b of $$("[data-as]"))
  b.addEventListener("click", async () => {
    compute();
    const at = b.closest(".tabpane"),
      id = b.dataset.copy;
    if (!cur()) return toast(t("toast.empty"), { kind: "warn", at });
    if (!id || !$(id).matches('[aria-invalid="true"]')) {
      renderData(true, true);
      dirty.coords = dirty.coeffs = false;
    }
    try {
      await navigator.clipboard.writeText(COPY[b.dataset.as](id));
      toast(t("toast.copied"), { kind: "ok", at });
    } catch (e) {
      if (id) $(id).select();
      toast(t("toast.noCopy"), { kind: "warn", at });
    }
  });
function coordsState(ok) {
  for (const id of ["xOut", "yOut"]) $(id).setAttribute("aria-invalid", String(!ok));
  setText("coordNote", t(ok ? "coords.note" : "coords.bad"));
}
for (const id of ["xOut", "yOut"]) {
  $(id).addEventListener("input", () => {
    const c = cur(),
      p = parsePoints($("xOut").value, $("yOut").value);
    coordsState(!!p);
    if (!p || !c) return;
    c.points = fromOutput(p, S.o.origin, S.sheet);
    delete c.preset;
    mark("curve");
    syncSelection();
    save();
  });
  $(id).addEventListener("blur", () => {
    // left half-written, the boxes stay red until both are right; left right, they are tidied up
    if ($(id).getAttribute("aria-invalid") !== "true") mark("coords");
  });
}
const imported = () => parsePoints($("xIn").value, $("yIn").value);
for (const id of ["xIn", "yIn"]) $(id).addEventListener("input", () => ($("addBtn").disabled = !imported()));
$("addBtn").addEventListener("click", () => {
  const p = imported();
  if (!p) return;
  addCurves([{ points: fromOutput(p, S.o.origin, S.sheet), size: S.o.size }]);
  $("xIn").value = $("yIn").value = "";
  $("addBtn").disabled = true;
});

// ---------- strokes ----------
function selected() {
  mark("curve");
  coordsState(true);
  syncSelection();
  images();
}
function addCurves(list) {
  S.curves = S.curves.filter((c) => !c.preset).concat(list);
  S.sel = S.curves.length - 1;
  S.img = -1;
  S.t = 0;
  selected();
  save();
}
const presetScale = () => (Math.min(S.sheet.w, S.sheet.h) / 600) * 135;
function loadPreset(key) {
  const k = presetScale();
  addCurves([{ points: fromBezier(DRAWINGS[key], k), size: 3, preset: key, k }]);
  sound("done");
}
function remove() {
  if (cur()) S.curves.splice(S.sel, 1);
  else if (S.images[S.img]) return removeImage(S.img);
  else return;
  S.sel = S.curves.length - 1;
  selected();
  save();
}
function images() {
  renderImages({
    pick: (i) => {
      S.img = i;
      S.sel = -1;
      setMode("select");
      selected();
    },
    change: (done) => {
      mark("view");
      if (done) save();
    },
    remove: removeImage,
  });
}
function removeImage(i) {
  S.images.splice(i, 1);
  S.img = -1;
  if (!cur()) S.sel = S.curves.length - 1;
  mark("curve");
  saveImages();
  save();
  syncSelection();
  images();
  mark("view");
}
function setMode(m) {
  S.mode = m;
  S.snap = null;
  mark("view");
  sync();
}
function setView(v) {
  if (S.o.view === v) return;
  S.o.view = v;
  mark("wind");
  sync();
  save();
}
function setTerms(n) {
  S.o.terms = Math.max(1, Math.round(n));
  if (S.o.link) {
    S.o.points = S.o.terms;
    mark("coords");
  }
  mark("terms");
  save();
}
function setPoints(n) {
  S.o.points = n >= S.pts.length ? 0 : n;
  mark("coords");
  if (S.o.link) {
    S.o.terms = Math.max(1, n);
    mark("terms");
  } else {
    syncSeries();
    mark("view");
  }
  save();
}
function setFreq(n) {
  S.o.freq = Math.max(-maxFreq(), Math.min(maxFreq(), Math.round(n)));
  mark("wind");
  save();
}

// ---------- undo ----------
// A step is recorded when a gesture ends and, for what changes little by little (sliders, typed numbers), when it is
// saved, a moment after the last change.
function record() {
  if (past.record(S)) syncSelection();
}
function travel(dir) {
  if (S.stroke) return;
  record();
  const s = past.move(dir);
  if (!s) return;
  const moved = s.images.length !== S.images.length || s.images.some((m, i) => Object.keys(m).some((k) => m[k] !== S.images[i][k]));
  const sheet = s.sheet.w !== S.sheet.w || s.sheet.h !== S.sheet.h;
  Object.assign(S, { curves: s.curves, images: s.images, sheet: s.sheet, sel: s.sel, img: s.img, snap: null });
  if (moved) S.imagesMoved = true;
  if (sheet) fit();
  mark("view", "data");
  selected();
  sync();
  save();
}
$("undoBtn").addEventListener("click", () => travel(-1));
$("redoBtn").addEventListener("click", () => travel(1));

// ---------- wiring ----------
$("presets").innerHTML = Object.keys(DRAWINGS)
  .map((k) => `<button class="btn" type="button" data-key="${k}" data-i18n="pre.${k}">${t("pre." + k)}</button>`)
  .join("");
$("presets").addEventListener("click", (e) => {
  const b = e.target.closest("[data-key]");
  if (b) loadPreset(b.dataset.key);
});
for (const [id] of Object.entries(RANGES))
  $(id).addEventListener("input", () => {
    S.o[id] = +$(id).value;
    if (id === "size" && cur()) cur().size = S.o.size;
    mark("view");
    sync();
    save();
  });
for (const b of $$("[data-opt]"))
  b.addEventListener("click", () => {
    const k = b.dataset.opt;
    S.o[k] = !S.o[k];
    if (k === "link" && S.o.link) {
      S.o.points = terms();
      mark("coords");
    }
    mark(k === "close" || k === "largest" ? "curve" : k === "link" ? "terms" : "view");
    sync();
    save();
  });
const seg = (sel, fn) => $$(`${sel} button`).forEach((b) => b.addEventListener("click", () => fn(b.dataset.v)));
seg("#modeSeg", setMode);
seg("#viewSeg", setView);
seg("#speedSeg", (v) => {
  S.o.speed = +v;
  sync();
  save();
});
seg("#originSeg", (v) => {
  S.o.origin = v;
  coordsState(true);
  mark("view", "coords");
  sync();
  save();
});
// sliders on a cubic scale; the arrow keys move the number, not the scale
function curved(id, get, set, value) {
  $(id).addEventListener("input", () => set(get(+$(id).value)));
  $(id).addEventListener("keydown", (e) => {
    const d = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1, PageUp: 10, PageDown: -10 }[e.key];
    if (!d) return;
    e.preventDefault();
    set(value() + d);
  });
}
curved("terms", (u) => termsAt(u, S.coeffs.length || 1), (n) => setTerms(Math.min(n, S.coeffs.length || 1)), terms);
curved("freq", (u) => freqAt(u, maxFreq()), setFreq, () => S.o.freq);
curved("points", (u) => termsAt(u, S.pts.length || 1), (n) => setPoints(Math.max(1, n)), samples);
$("dt").addEventListener("input", () => {
  S.o.dt = +$("dt").value;
  mark("terms");
  save();
});
const number = (id, lo, hi, set) =>
  $(id).addEventListener("change", () => {
    const v = parseNum($(id).value);
    if (Number.isNaN(v)) return;
    set(Math.max(lo(), Math.min(hi(), Math.round(v))));
    compute();
    sync();
    // what was typed may have been out of range
    $(id).value = fmtNum({ termsNum: terms(), freqNum: S.o.freq, decimals: S.o.decimals, cdecimals: S.o.cdecimals, sheetW: S.sheet.w, sheetH: S.sheet.h }[id], 0);
  });
number("termsNum", () => 1, () => S.coeffs.length || 1, setTerms);
number("freqNum", () => -maxFreq(), () => maxFreq(), setFreq);
for (const [id, flag] of [["decimals", "coords"], ["cdecimals", "coeffs"]])
  number(id, () => 0, () => 10, (v) => {
    S.o[id] = v;
    mark(flag);
    save();
  });
for (const [id, k] of [["sheetW", "w"], ["sheetH", "h"]])
  number(id, () => 50, () => 5000, (v) => {
    S.sheet[k] = v;
    fit();
    mark("view", "coords");
    save();
  });
$("delBtn").addEventListener("click", remove);
$("clearBtn").addEventListener("click", () => {
  past.record(S);
  S.curves = [];
  S.sel = -1;
  selected();
  save();
  toast(t("toast.cleared"));
});
$("zIn").addEventListener("click", () => zoom(1.25));
$("zOut").addEventListener("click", () => zoom(0.8));
$("zFit").addEventListener("click", fitView);
function zoom(f) {
  zoomAt(f);
  mark("view");
  save();
}
function fitView() {
  S.o.track = false;
  fit();
  mark("view");
  sync();
  save();
}
$("imgBtn").addEventListener("click", () => $("imgFile").click());
$("imgFile").addEventListener("change", (e) => {
  const files = [...e.target.files];
  e.target.value = "";
  addImages(files);
});

// ---------- files ----------
function download(blob, name) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
const isEmpty = () => {
  compute();
  if (cur()) return false;
  toast(t("toast.empty"), { kind: "warn" });
  return true;
};
function saveFile(curves) {
  if (!curves.length) return toast(t("toast.empty"), { kind: "warn" });
  download(new Blob([JSON.stringify(toFile(curves, S.sheet))], { type: "application/json" }), "epicycle-lab.json");
}
// the mark at the start tells Excel that the file is UTF-8
const saveCSV = (name, headers, rows, decimals) => download(new Blob(["\ufeff" + exportCSV({ headers, rows, decimals })], { type: "text/csv" }), name);
$("csvXY").addEventListener("click", () => {
  if (isEmpty()) return;
  saveCSV("epicycle-lab-xy.csv", ["x", "y"], sample(toOutput(S.pts, S.o.origin, S.sheet), samples()).map((p) => [p.x, p.y]), S.o.decimals);
});
$("csvC").addEventListener("click", () => {
  if (isEmpty()) return;
  saveCSV("epicycle-lab-c.csv", ["n", "Re", "Im", "R", "phi (rad)"], S.coeffs.slice(0, terms()).map((c) => [c.n, c.re, c.im, c.r, c.phi]), S.o.cdecimals);
});
$("pngBtn").addEventListener("click", async () => {
  compute();
  const b = await picture();
  if (b) download(b, "epicycle-lab.png");
});
$("saveBtn").addEventListener("click", () => saveFile(S.curves));
$("saveOneBtn").addEventListener("click", () => cur() && saveFile([cur()]));
$("loadBtn").addEventListener("click", () => $("jsonFile").click());
async function openFile(f) {
  try {
    const text = await f.text();
    past.record(S);
    let list;
    if (/\.svg$/i.test(f.name) || f.type === "image/svg+xml") list = fromSVG(text, S.sheet);
    else {
      const d = fromFile(JSON.parse(text));
      S.sheet = d.sheet;
      list = d.curves;
    }
    addCurves(list);
    fitView();
    toast(t("toast.loaded", { n: list.length }), { kind: "ok" });
  } catch (err) {
    toast(t("toast.badFile"), { kind: "error" });
  }
}
$("jsonFile").addEventListener("change", (e) => {
  const f = e.target.files[0];
  e.target.value = "";
  if (f) openFile(f);
});
async function addImages(files) {
  let n = 0;
  for (const f of files) if (await addImage(f)) n++;
  if (!n) return;
  saveImages();
  selected();
  save();
}
// files dropped on the sheet: drawings are opened, pictures are there to be traced
$("wrap").addEventListener("dragover", (e) => {
  if ([...e.dataTransfer.types].includes("Files")) e.preventDefault();
});
$("wrap").addEventListener("drop", async (e) => {
  const files = [...e.dataTransfer.files];
  if (!files.length) return;
  e.preventDefault();
  const drawing = (f) => /\.(json|svg)$/i.test(f.name);
  for (const f of files.filter(drawing)) await openFile(f);
  await addImages(files.filter((f) => !drawing(f)));
});

// ---------- links ----------
// #d= a ready-made drawing, #c= the points of a stroke, #f= its first coefficients (for a QR code, which holds little);
// then only what is not as usual: N, n, v (view), o (open curve), a (largest first)
const QR_ROOM = 425; // bytes, see kit/qr.js
function link(short) {
  compute();
  const c = cur(),
    q = [];
  if (S.o.terms !== DEFAULTS.terms) q.push("N=" + terms());
  if (S.o.freq !== DEFAULTS.freq) q.push("n=" + S.o.freq);
  if (S.o.view === "wind") q.push("v=w");
  if (S.o.largest) q.push("a=1");
  const base = `${location.origin}${location.pathname}#`,
    rest = (more) => [...q, ...more].map((s) => "&" + s).join("");
  if (c.preset) return `${base}d=${c.preset}${rest(S.o.close ? [] : ["o=1"])}`;
  // the sum of the series is always a closed curve
  if (short) return `${base}f=${packCoeffs(dft(S.pts, 400), QR_ROOM - base.length - 2 - rest([]).length)}${rest([])}`;
  return `${base}c=${packPoints(sample(c.points, 3000))}${rest(S.o.close ? [] : ["o=1"])}`;
}
async function share() {
  if (isEmpty()) return;
  try {
    await navigator.clipboard.writeText(link(false));
    toast(t("toast.link"), { kind: "ok" });
  } catch (e) {
    toast(t("toast.noLink"), { kind: "warn" });
  }
}
// the drawing of a link joins the ones already here; the link then leaves the address, or a reload would add it again
function openLink() {
  if (location.hash.length < 2) return false;
  const q = new URLSearchParams(location.hash.slice(1));
  let c = null;
  if (Object.hasOwn(DRAWINGS, q.get("d") ?? "")) c = { preset: q.get("d"), k: presetScale(), size: 3, points: fromBezier(DRAWINGS[q.get("d")], presetScale()) };
  else if (q.has("c")) {
    const points = unpackPoints(q.get("c"));
    if (points) c = { points, size: 3 };
  } else if (q.has("f")) {
    const f = unpackCoeffs(q.get("f"));
    if (f) c = { points: trace(f, f.length, TAU / 720), size: 3 };
  }
  history.replaceState(null, "", location.pathname + location.search);
  if (!c) {
    toast(t("toast.badLink"), { kind: "error" });
    return false;
  }
  const int = (k, or) => (/^-?\d{1,5}$/.test(q.get(k) ?? "") ? +q.get(k) : or);
  Object.assign(S.o, { terms: Math.max(1, int("N", DEFAULTS.terms)), freq: int("n", DEFAULTS.freq), view: q.get("v") === "w" ? "wind" : "circles", close: q.get("o") !== "1", largest: q.get("a") === "1" });
  addCurves([c]);
  sync();
  return true;
}
addEventListener("hashchange", () => openLink() && fitView());

// ---------- storage ----------
let saveT, wiped = false;
function save() {
  clearTimeout(saveT);
  saveT = setTimeout(saveNow, 400);
}
function saveNow() {
  clearTimeout(saveT);
  if (wiped) return;
  const r = (v) => Math.round(v * 1000) / 1000;
  record();
  const ok = put("state", {
    curves: S.curves.map((c) => (c.preset ? { preset: c.preset, k: c.k, size: c.size, points: [] } : { size: c.size, points: c.points.flatMap((p) => [r(p.x), r(p.y)]) })),
    sel: S.sel,
    sheet: S.sheet,
    o: S.o,
  });
  if (!ok) warnFull();
  if (S.imagesMoved) saveImages();
  S.imagesMoved = false;
}
addEventListener("pagehide", saveNow);
function startOver() {
  if (!confirm(t("confirm.reset"))) return;
  wiped = true;
  store.remove("state");
  store.remove("images");
  location.reload();
}
const LIMITS = { radius: [0, 100], follow: [0.05, 1], size: [1, 20], eraser: [5, 50], terms: [1, 1e6], freq: [-1e6, 1e6], dt: [-1, 1], speed: [0.25, 4], decimals: [0, 10], cdecimals: [0, 10], points: [0, 1e6] };
function restore() {
  const d = store.getJSON("state", null);
  if (!d || !Array.isArray(d.curves)) return false;
  for (const k of Object.keys(DEFAULTS)) {
    const v = d.o?.[k];
    if (typeof v !== typeof DEFAULTS[k]) continue;
    if (LIMITS[k] && !(v >= LIMITS[k][0] && v <= LIMITS[k][1])) continue;
    S.o[k] = v;
  }
  for (const k of ["w", "h"]) if (d.sheet?.[k] >= 50 && d.sheet[k] <= 5000) S.sheet[k] = d.sheet[k];
  for (const c of d.curves) {
    if (!c) continue;
    const k = c.k > 0 && c.k < 5000 ? c.k : presetScale();
    const size = c.size >= 1 && c.size <= 20 ? c.size : 3;
    if (Object.hasOwn(DRAWINGS, c.preset ?? "")) S.curves.push({ preset: c.preset, k, size, points: fromBezier(DRAWINGS[c.preset], k) });
    else {
      const p = [];
      for (let i = 0; i + 1 < (c.points?.length || 0); i += 2) if (Number.isFinite(c.points[i]) && Number.isFinite(c.points[i + 1])) p.push({ x: c.points[i], y: c.points[i + 1] });
      if (p.length > 1) S.curves.push({ size, points: p });
    }
  }
  S.sel = Number.isInteger(d.sel) && d.sel < S.curves.length ? d.sel : S.curves.length - 1;
  return true;
}

// ---------- playing ----------
function play(on = !S.playing) {
  S.playing = on;
  sync();
  mark("view");
}
// one step of dt; the playing stops
function step(dir) {
  if (S.playing) play(false);
  S.t = (((S.t + dir * S.dt) % TAU) + TAU) % TAU;
  mark("view");
}
$("playBtn").addEventListener("click", () => play());
$("resetBtn").addEventListener("click", reset);
function reset() {
  S.t = 0;
  play(false);
  mark("view");
}
// held down, a step button goes on stepping
for (const [id, dir] of [["backBtn", -1], ["stepBtn", 1]]) {
  let timer;
  const stop = () => clearInterval(timer);
  $(id).addEventListener("pointerdown", () => {
    stop();
    const from = performance.now();
    timer = setInterval(() => performance.now() - from > 350 && step(dir), 40);
  });
  for (const ev of ["pointerup", "pointerleave", "pointercancel"]) $(id).addEventListener(ev, stop);
  $(id).addEventListener("click", () => step(dir));
}

// the stage alone on the whole screen, for a projector (F; the kit's ⤢ only folds the panel)
const stage = document.querySelector(".stage");
const full = () => (document.fullscreenElement ? document.exitFullscreen() : stage.requestFullscreen())?.catch(() => {});

document.addEventListener("keydown", (e) => {
  const slider = e.target.matches("input[type=range]");
  if ((!slider && e.target.matches("input, textarea, select")) || e.altKey || document.querySelector("dialog[open]")) return;
  const k = e.key.toLowerCase();
  if ((e.metaKey || e.ctrlKey) && (k === "z" || k === "y")) {
    e.preventDefault();
    return travel(k === "y" || e.shiftKey ? 1 : -1);
  }
  if (e.metaKey || e.ctrlKey || S.stroke) return;
  if (slider && k.startsWith("arrow")) return;
  if (e.target.closest("button, [role=tab]") && (k === " " || k.startsWith("arrow"))) return; // the button's own keys
  const act = {
    " ": () => play(),
    arrowright: () => step(1),
    arrowleft: () => step(-1),
    r: reset,
    d: () => setMode("draw"),
    s: () => setMode("select"),
    e: () => setMode("erase"),
    h: () => setMode("pan"),
    g: () => document.querySelector('[data-opt="grid"]').click(),
    0: fitView,
    "+": () => zoom(1.25),
    "=": () => zoom(1.25),
    v: () => setView(S.o.view === "wind" ? "circles" : "wind"),
    f: () => document.fullscreenEnabled && full(),
    "-": () => zoom(0.8),
    delete: remove,
    backspace: remove,
  }[k];
  if (!act) return;
  e.preventDefault();
  act();
});

// ---------- the loop ----------
let last = 0,
  raf = 0;
function wake() {
  if (raf || document.hidden) return;
  last = performance.now();
  raf = requestAnimationFrame(frame);
}
document.addEventListener("visibilitychange", () => {
  if (document.hidden) {
    if (raf) {
      cancelAnimationFrame(raf);
      raf = 0;
    }
  } else if (S.playing || dirty.curve || dirty.terms || dirty.wind || dirty.view || ((dirty.coords || dirty.coeffs) && paneOpen("data"))) {
    wake();
  }
});
function frame(now) {
  raf = 0;
  if (document.hidden) return;
  const dt = Math.min(0.1, Math.max(0, (now - last) / 1000));
  last = now;
  compute();
  const circles = S.o.view === "circles";
  const running = S.playing && !S.stroke && S.coeffs.length > 0;
  if (running) {
    S.t = (S.t + (TAU / TURN) * S.o.speed * dt) % TAU;
    dirty.view = true;
  }
  if (dirty.view) {
    if (S.o.track && circles && S.coeffs.length && !S.stroke) {
      const ch = getChain(S.coeffs, terms(), S.t);
      S.view.x = ch.jx[ch.count];
      S.view.y = ch.jy[ch.count];
    }
    draw();
    readout();
    if (paneOpen("spectrum") && S._amps !== ampsKey()) {
      drawAmps();
      S._amps = ampsKey();
    }
    dirty.view = false;
  }
  if ((dirty.coords || dirty.coeffs) && paneOpen("data")) {
    renderData(dirty.coords, dirty.coeffs);
    dirty.coords = dirty.coeffs = false;
  }
  if (running || dirty.curve || dirty.terms || dirty.wind || dirty.view || ((dirty.coords || dirty.coeffs) && paneOpen("data"))) {
    raf = requestAnimationFrame(frame);
  }
}
// the graph changes with the stroke, N, n, its size and the theme, not with time
let themeN = 0;
const ampsKey = () => [S.version, terms(), S.o.freq, $("amps").clientWidth, themeN].join();

// ---------- start ----------
refreshColors();
initEdit(cv, {
  changed: () => mark("curve"),
  beginTransform,
  transform: applyTransform,
  selected,
  view: (moved) => {
    mark("view");
    if (moved && document.querySelector('.stage [data-opt="track"]').classList.contains("on") !== S.o.track) sync();
  },
  save,
  record,
  used: (m) => {
    if (used[m]) return;
    used[m] = true;
    sync();
  },
});
bindPlotScrub($("amps"), () => ampsMap, ({ x }) => {
  setView("wind");
  setFreq(x);
});
let fitted = false;
function measure() {
  const r = cv.getBoundingClientRect();
  if (r.width < 4 || r.height < 4) return;
  // the same piece of the sheet stays in sight, or the whole of it
  if (fitted && r.width === S.size.w && r.height === S.size.h && S.up === stageRoom()) return;
  const whole = !fitted || isFit();
  const k = Math.min(r.width, r.height) / Math.min(S.size.w, S.size.h);
  S.size = { w: r.width, h: r.height };
  S.up = stageRoom();
  if (whole) fit();
  else S.view.k *= k;
  fitted = true;
  draw();
}
measure();
new ResizeObserver(measure).observe(cv);
onStageRoom(measure);
new ResizeObserver(() => mark("view")).observe($("amps"));

// the arrow at a slider's default is its first value, so the saved state comes after markDefaults(); N, n and the
// points have none: their scales depend on the stroke
sync();
$("dt").value = 0;
markDefaults($("pane-draw"));
markDefaults($("dt").parentElement);
const kept = restore();
if (!openLink() && !kept) loadPreset("mole");
fit(); // the saved sheet may have another size
initTabs(document, (id) => {
  // the two tabs about the series bring their own view
  if (id === "circles") setView("circles");
  if (id === "spectrum") setView("wind");
  mark("view");
});
onTheme(() => {
  refreshColors();
  themeN++;
  mark("view");
});
onLang(() => {
  sync();
  syncSeries();
  syncFreq();
  images();
  themeN++;
  mark("view", "data");
});
sync();
images();
initCompositions({ rest: "watch", split: 0.5 });
initPictures();
past.record(S);
syncSelection();
restoreImages().then(() => {
  past.addImages(S.images);
  images();
  mark("view");
});
wake();
