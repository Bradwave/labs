// Relative Motion Lab · main.js
// Entry point: kit initialisation, phone compositions, animation loop, resizing and start-up.
import { initKit, onLang, onTheme, markDefaults, showQR, toast, t, store } from "../../kit/kit.js";
import { initCompositions } from "../../kit/phone.js";
import STRINGS from "./strings.js";
import { $$ } from "./dom.js";
import { PRESETS } from "./presets.js";
import { ui, st, loadPreset } from "./state.js";
import { readColors, initCanvas } from "./canvas.js";
import { resizeAll, setOnResized } from "./layout.js";
import { drawPanel } from "./panels.js";
import { drawVec } from "./vectors.js";
import { drawGraph } from "./graphs.js";
import { updateTable } from "./compare.js";
import { updatePlay, updateScrub, initControls, relabel, resetTime } from "./controls.js";
import { initSetup } from "./setup.js";
import { initPredict } from "./predict.js";

export const VERSION = "2.0.0";

function drawNow() {
  drawPanel("S");
  drawPanel("P");
  if (st.tab === "vec") drawVec();
  else if (st.tab === "gr") drawGraph();
  else if (st.tab === "cmp") updateTable();
  updateScrub();
}

export function frame(ts) {
  if (document.hidden) {
    ui.last = 0;
    requestAnimationFrame(frame);
    return;
  }
  if (st.playing) {
    if (ui.last) {
      st.t += Math.min(0.1, (ts - ui.last) / 1000) * st.rate * st.speed;
      if (st.t >= st.T) {
        st.t = st.T;
        st.playing = false;
        updatePlay();
      }
    }
    ui.last = ts;
    ui.dirty = true;
  } else ui.last = 0;
  if (ui.dirty) {
    ui.dirty = false;
    drawNow();
  }
  requestAnimationFrame(frame);
}

async function copyLink() {
  try {
    await navigator.clipboard.writeText(location.href);
    toast(t("toast.copied"), { kind: "ok" });
  } catch (e) {
    toast(t("toast.copyFail"), { kind: "warn" });
  }
}

// ---------- start ----------
initKit({
  slug: "relative-motion-lab",
  name: "Relative Motion Lab",
  version: VERSION,
  strings: STRINGS,
  menu: [
    { icon: "link", label: "menu.share", onClick: copyLink },
    { icon: "qr", label: "kit.qr", onClick: () => showQR() },
    {
      icon: "reset",
      label: "menu.restore",
      hidden: () => !st.edited,
      onClick: () => {
        loadPreset(st.id);
        toast(t("toast.restored"), { kind: "ok" });
      },
    },
    { icon: "reset", label: "menu.resetTime", onClick: resetTime },
  ],
});

onTheme(() => {
  readColors();
  ui.dirty = true;
});
onLang(() => relabel());
setOnResized(() => {
  ui.dirty = false;
  drawNow();
});

initCanvas();
initSetup();
initPredict();
initControls();

const ro = new ResizeObserver(() => resizeAll());
$$(".cv,.vcv,.gcv").forEach((el) => ro.observe(el));
addEventListener("resize", () => requestAnimationFrame(resizeAll));
addEventListener("hashchange", () => {
  const h = location.hash.slice(1);
  if (PRESETS[h] && h !== st.id) loadPreset(h);
});

readColors();
const h0 = location.hash.slice(1);
const savedPreset = store.get("preset");
const initial = PRESETS[h0] ? h0 : PRESETS[savedPreset] ? savedPreset : "walk";
loadPreset(initial);
markDefaults();
initCompositions({ rest: "watch", split: 0.5 });
resizeAll();
if (document.fonts)
  document.fonts.ready.then(() => {
    ui.dirty = true;
  });
requestAnimationFrame(frame);
