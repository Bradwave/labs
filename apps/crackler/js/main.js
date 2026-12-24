// Crackler: Entry point: wires the shared kit, language, theme, tabs, toolbar and UI modules together.
import { initKit, initTabs as kitInitTabs, onLang, onTheme, markDefaults, showQR, store as kitStore } from "../../kit/kit.js";
import { initCompositions } from "../../kit/phone.js";
import "./ui/icons.js";
import STRINGS from "./strings.js";
import { setStorage } from "./util.js";
setStorage(kitStore);
import { $, $$ } from "./dom.js";
import { applyI18n, onLangChange, setLang, t } from "./i18n.js";
import { canRedo, canUndo, emit, finishCollect, on, redo, setTool, st, undo } from "./state.js";
import { segBind, segSet } from "./ui/controls.js";
import * as autosave from "./ui/autosave.js";
import * as autotrack from "./ui/autotrack.js";
import * as loader from "./ui/loader.js";
import * as panelCalib from "./ui/panel-calib.js";
import * as panelClip from "./ui/panel-clip.js";
import * as panelCustom from "./ui/panel-custom.js";
import * as panelOverlay from "./ui/panel-overlay.js";
import * as panelPlot from "./ui/panel-plot.js";
import * as panelTable from "./ui/panel-table.js";
import * as panelTracks from "./ui/panel-tracks.js";
import * as pointer from "./ui/pointer.js";
import * as sessions from "./ui/sessions.js";
import * as shortcuts from "./ui/shortcuts.js";
import * as stage from "./ui/stage.js";
import * as transport from "./ui/transport.js";

// ---------- kit ----------
const kit = initKit({
  slug: "crackler",
  name: "Crackler",
  version: "2.0.0",
  strings: STRINGS,
  menu: [
    { icon: "upload", label: "openVideo", onClick: () => $("#openBtn")?.click() },
    { icon: "play", label: "demo", onClick: () => $("[data-demo]")?.click() },
    { icon: "layers", label: "sessions", onClick: () => $("#sessBtn")?.click() },
    { icon: "download", label: "saveProject", onClick: () => $("#saveProjBtn")?.click() },
    { icon: "upload", label: "loadProject", onClick: () => $("#loadProjBtn")?.click() },
    { icon: "qr", label: "kit.qr", onClick: () => showQR() },
  ],
});

// ---------- language & theme ----------
setLang(kit.getLang());
onLang((l) => setLang(l));
onLangChange(() => {
  updateHint();
  emit("lang");
});
onTheme(() => emit("tab"));
applyI18n();

// ---------- tabs and tools ----------
function showTab(name) {
  $$(".tab").forEach((x) => {
    const on = x.dataset.tab === name;
    x.classList.toggle("on", on);
    x.setAttribute("aria-selected", String(on));
  });
  $$(".tabpane").forEach((p) => (p.hidden = p.id !== "pane-" + name));
  emit("tab");
}
function initTools() {
  segBind($("#toolSeg"), (v) => setTool(v, v === "calib" && !st.cal.stick ? "stickA" : null));
  on("tool", () => {
    segSet($("#toolSeg"), st.tool === "collect" ? "calib" : st.tool);
    renderCollect();
    const cv = stage.cv;
    cv.classList.toggle("calib", st.tool === "calib");
    cv.classList.toggle("view", st.tool === "view");
    if (st.tool === "calib" && st.calibStep) showTab("calib");
    updateHint();
  });
  on("source", updateHint);
  $("#collectDone").onclick = () => finishCollect();
  $("#collectCancel").onclick = () => finishCollect(true);
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && st.collect) finishCollect(true);
  });
  $("#zoomInBtn").onclick = () => stage.zoomAt(stage.viewSize()[0] / 2, stage.viewSize()[1] / 2, 1.4);
  $("#zoomOutBtn").onclick = () => stage.zoomAt(stage.viewSize()[0] / 2, stage.viewSize()[1] / 2, 1 / 1.4);
  $("#zoomFitBtn").onclick = stage.fitCam;
}
function renderCollect() {
  const c = st.collect;
  $("#collectBar").hidden = !c;
  if (!c) return;
  $("#collectText").textContent = t("collect_" + c.kind, { n: c.pts.length + 1, of: c.need });
  $("#collectDone").hidden = c.need !== 0;
  $("#collectDone").disabled = c.pts.length < 3;
}
function updateHint() {
  const touch = matchMedia("(pointer: coarse)").matches;
  let key = "hintNoVideo";
  if (st.src) {
    if (st.tool === "mark") key = touch ? "hintMarkTouch" : "hintMark";
    else if (st.tool === "view") key = "hintView";
    else if (st.tool === "collect") key = "hintCollect";
    else key = st.calibStep ? { stickA: "hintStickA", stickB: "hintStickB", origin: "hintOrigin" }[st.calibStep] : "hintCalib";
  }
  $("#hint").textContent = t(key);
}

// ---------- undo and redo ----------
function initUndo() {
  $("#undoBtn").onclick = undo;
  $("#redoBtn").onclick = redo;
  const sync = () => {
    $("#undoBtn").disabled = !st.src || !canUndo();
    $("#redoBtn").disabled = !st.src || !canRedo();
  };
  on("history", sync);
  on("source", sync);
  sync();
  document.addEventListener("keydown", (e) => {
    if (!(e.ctrlKey || e.metaKey) || e.target.matches("input,select,textarea") || document.querySelector("dialog[open]")) return;
    const k = e.key.toLowerCase();
    if (k === "z") (e.shiftKey ? redo : undo)();
    else if (k === "y") redo();
    else return;
    e.preventDefault();
  });
}

// ---------- start ----------
kitInitTabs(document, showTab);
initUndo();
stage.init();
pointer.init();
transport.init();
panelClip.init();
panelCalib.init();
panelTracks.init();
panelTable.init();
panelCustom.init();
panelOverlay.init();
panelPlot.init();
loader.init();
sessions.init({ open: loader.openStored });
shortcuts.init();
autosave.init();
autotrack.init();
initTools();
updateHint();
markDefaults();
initCompositions({ rest: "watch", split: 0.5 });
