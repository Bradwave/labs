// Relative Motion Lab · controls.js
// Toolbar, view switch, quick chips, kit tabs, transport, relabelling and keyboard shortcuts.
import { t, icon, fmtNum, initTabs, slide } from "../../kit/kit.js";
import { $, $$ } from "./dom.js";
import { PRESETS } from "./presets.js";
import { ui, st, loadPreset, dispUnit } from "./state.js";
import { layout, resizeAll } from "./layout.js";
import { updateFrameMsg } from "./compare.js";
import { relabelSetup } from "./setup.js";
import { updatePredPrompt } from "./predict.js";

const SPEEDS = [0.1, 0.25, 0.5, 1, 2];
const STEP_BACK_SVG = '<path class="f" d="M19 4l-10 8 10 8z"/><path class="f" d="M5 4h3v16H5z"/>';

function populatePresets() {
  const sel = $("#presetSel");
  sel.innerHTML = Object.keys(PRESETS)
    .map((k) => `<option value="${k}">${t(`pre.${k}.title`)}</option>`)
    .join("");
  sel.value = st.id;
}

function populateInfoExtras() {
  const tok = $("#tokens");
  if (tok) tok.innerHTML = Object.keys(PRESETS).map((k) => `<code>#${k}</code>`).join(", ");
  const lg2 = $("#legend2");
  const lg1 = $("#legend");
  if (lg2 && lg1) lg2.innerHTML = lg1.innerHTML;
}

export function syncSpeedUI() {
  const sel = $("#speedSel");
  if (sel) sel.value = String(st.speed);
  const btn = $("#speedBtn");
  if (btn) btn.textContent = fmtNum(st.speed, st.speed < 1 ? (st.speed === 0.25 ? 2 : 1) : 0) + "×";
}

export function syncUI() {
  const fromS = t(`pre.${st.id}.fromS`),
    fromP = t(`pre.${st.id}.fromP`),
    shortS = t(`pre.${st.id}.shortS`),
    shortP = t(`pre.${st.id}.shortP`);
  $("#tS").textContent = t("panel.seen", { from: fromS });
  $("#tP").textContent = t("panel.seen", { from: fromP });
  $("#note").innerHTML = `<b>${t("note.lead")}</b> ${t(`pre.${st.id}.note`)}`;
  $('#inSeg button[data-in="S"]').textContent = shortS ? `S, ${shortS}` : "S";
  $('#inSeg button[data-in="P"]').textContent = shortP ? `S′, ${shortP}` : "S′";
  updateFrameMsg();
  updatePlay();
  updateScrub();
  syncSpeedUI();
}

export function updatePlay() {
  $("#playIcon").innerHTML = icon(st.playing ? "pause" : "play");
  const lbl = t(st.playing ? "pause" : "play");
  $("#playLbl").textContent = lbl;
  $("#playBtn").setAttribute("aria-label", lbl);
}

export function updateScrub() {
  const scrub = $("#scrub");
  if (scrub) scrub.value = Math.round((st.t / st.T) * 1000);
  $("#tRead").textContent = `t = ${fmtNum(st.t, 2, dispUnit(st.units[1]))}`;
}

export function togglePlay() {
  if (!st.playing && st.t >= st.T - 1e-9) st.t = 0;
  st.playing = !st.playing;
  ui.last = 0;
  updatePlay();
  ui.dirty = true;
}

export function resetTime() {
  st.playing = false;
  st.t = 0;
  updatePlay();
  ui.dirty = true;
}

export function stepT(d) {
  st.playing = false;
  updatePlay();
  st.t = Math.min(st.T, Math.max(0, st.t + (d * st.T) / 100));
  ui.dirty = true;
}

export function relabel() {
  populatePresets();
  relabelSetup();
  populateInfoExtras();
  syncUI();
  if (st.pred.on) updatePredPrompt();
  ui.dirty = true;
}

export function initControls() {
  for (const b of $$("[data-ic]")) b.insertAdjacentHTML("afterbegin", icon(b.dataset.ic));
  $("#backBtn").innerHTML = icon(STEP_BACK_SVG);

  populatePresets();
  populateInfoExtras();

  $("#presetSel").addEventListener("change", (e) => loadPreset(e.target.value));
  $("#note").addEventListener("click", (e) => e.currentTarget.classList.toggle("open"));

  $("#viewSeg").addEventListener("click", (e) => {
    const b = e.target.closest("button");
    if (!b || st.pred.on) return;
    st.view = b.dataset.v;
    $$("#viewSeg button").forEach((x) => {
      const on = x === b;
      x.classList.toggle("on", on);
      x.setAttribute("aria-pressed", String(on));
    });
    $("#panels").dataset.view = st.view;
    requestAnimationFrame(resizeAll);
  });

  $("#quick").addEventListener("click", (e) => {
    const b = e.target.closest(".lg[data-k]");
    if (!b) return;
    const k = b.dataset.k;
    st.show[k] = !st.show[k];
    b.classList.toggle("on", st.show[k]);
    b.setAttribute("aria-pressed", String(st.show[k]));
    if (k === "same") layout();
    ui.dirty = true;
  });
  slide($("#quick"));

  $("#trailSel").addEventListener("change", (e) => {
    st.trail = e.target.value;
    ui.dirty = true;
  });

  $("#vecSeg").addEventListener("click", (e) => {
    const b = e.target.closest("button");
    if (!b) return;
    st.vq = b.dataset.q;
    $$("#vecSeg button").forEach((x) => {
      const on = x === b;
      x.classList.toggle("on", on);
      x.setAttribute("aria-pressed", String(on));
    });
    ui.dirty = true;
  });

  $("#grSeg").addEventListener("click", (e) => {
    const b = e.target.closest("button");
    if (!b) return;
    st.gq = b.dataset.g;
    $$("#grSeg button").forEach((x) => {
      const on = x === b;
      x.classList.toggle("on", on);
      x.setAttribute("aria-pressed", String(on));
    });
    ui.dirty = true;
  });

  initTabs(document, (id) => {
    st.tab = id;
    requestAnimationFrame(resizeAll);
  });

  $("#speedSel").addEventListener("change", (e) => {
    st.speed = +e.target.value;
    syncSpeedUI();
  });
  $("#speedBtn").addEventListener("click", () => {
    const i = SPEEDS.indexOf(st.speed);
    st.speed = SPEEDS[(i + 1) % SPEEDS.length];
    syncSpeedUI();
  });

  $("#playBtn").addEventListener("click", togglePlay);
  $("#backBtn").addEventListener("click", () => stepT(-1));
  $("#fwdBtn").addEventListener("click", () => stepT(1));
  $("#resetBtn").addEventListener("click", resetTime);

  $("#scrub").addEventListener("input", (e) => {
    st.playing = false;
    updatePlay();
    st.t = (+e.target.value / 1000) * st.T;
    ui.dirty = true;
  });

  document.addEventListener("keydown", (e) => {
    const info = $("#info");
    if ((info && info.open) || e.target.matches("input,select,textarea")) return;
    if (e.key === " ") {
      if (e.target.closest("button")) return;
      e.preventDefault();
      togglePlay();
    } else if (e.key === "ArrowRight") {
      e.preventDefault();
      stepT(1);
    } else if (e.key === "ArrowLeft") {
      e.preventDefault();
      stepT(-1);
    } else if (e.key === "Home" || e.key === "r" || e.key === "R") {
      e.preventDefault();
      resetTime();
    }
  });
}
