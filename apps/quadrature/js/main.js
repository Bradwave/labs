// Quadrature · main.js
// Entry point: kit setup, phone compositions, icons, i18n relabel and responsive arrangement.
import { getLang, icon, initKit, initTabs, markDefaults, onLang, onTheme, t } from "../../kit/kit.js";
import { initCompositions } from "../../kit/phone.js";
import STRINGS from "./strings.js";
import { focusCell, readColors, req, resize, wrap } from "./canvas.js";
import { ic, pickRandomShape, setHint, syncTrueBtn, toggleTrue, updN } from "./controls.js";
import { $, $$ } from "./dom.js";
import { setFormatLang } from "./format.js";
import { signsOf } from "./geometry.js";
import { renderCard } from "./manual.js";
import { updateMeasure } from "./panel.js";
import { openPhoto, phScaleUI } from "./photo.js";
import { clearSeriesNow, load, updateSeries } from "./series.js";
import { LIB } from "./shapes.js";
import { remeasure, st, syncSelect } from "./state.js";
import "./constants.js";
import "./measure.js";
import "./numberline.js";

export const VERSION = "2.0.0";

// ---------- kit init ----------
initKit({
  slug: "quadrature",
  name: "Quadrature",
  version: VERSION,
  strings: STRINGS,
  menu: [
    {
      icon: "target",
      label: "menu.true",
      value: () => t(st.reveal ? "menu.on" : "menu.off"),
      keepOpen: true,
      onClick: toggleTrue,
    },
    { icon: "image", label: "menu.photo", onClick: openPhoto },
    { icon: "layers", label: "menu.random", onClick: pickRandomShape },
    { icon: "reset", label: "menu.clearSeries", onClick: clearSeriesNow },
  ],
});

// ---------- icons ----------
for (const b of $$("[data-ic]")) b.insertAdjacentHTML("afterbegin", icon(b.dataset.ic));
$("#randBtn").insertAdjacentHTML("afterbegin", ic("dice"));
$("#shiftBtn").insertAdjacentHTML("afterbegin", ic("shuffle"));
$("#toolGroup [data-tool='move']").insertAdjacentHTML("afterbegin", ic("move"));
$("#undoBtn").innerHTML = ic("undo");
$("#mBack").innerHTML = ic("back");
$("#clearBtn").insertAdjacentHTML("afterbegin", ic("trash"));
$("#phMark").insertAdjacentHTML("afterbegin", ic("ruler"));
$("#phUse").insertAdjacentHTML("afterbegin", ic("check"));
syncTrueBtn();

// ---------- shape select & i18n ----------
function populateShapes() {
  const sel = $("#shapeSel");
  sel.innerHTML =
    Object.keys(LIB)
      .map((k) => `<option value="${k}">${t("shape." + k)}</option>`)
      .join("") + `<option value="__custom" disabled>${t("shape.custom")}</option>`;
  syncSelect();
}

function relabel() {
  setFormatLang(getLang());
  populateShapes();
  updN();
  setHint();
  updateMeasure();
  updateSeries();
  renderCard();
  phScaleUI();
}

setFormatLang(getLang());
onLang(relabel);
onTheme(() => {
  readColors();
  req();
});

// ---------- tabs ----------
initTabs(document, (id) => {
  if (id === "series") updateSeries();
});

// ---------- init ----------
populateShapes();
$("#nRange").value = st.nIdx;
updN();
$("#thrRange").value = 50;
$("#thrLbl").textContent = "50%";
load();
readColors();
st.rings = LIB.Leaf();
st.signs = signsOf(st.rings);
syncSelect();
remeasure(false);
setHint();
updateMeasure();
updateSeries();
phScaleUI();

const mqC = matchMedia(
  "(max-width:920px) and (orientation:portrait), (max-height:600px) and (orientation:landscape)",
);
function arrange() {
  const gb = $(".gridbar"),
    gc = $("#gridCtl");
  if (mqC.matches) {
    $("#headSlot").appendChild(gc);
    $("#pane-measure").insertBefore(gb, $("#nl"));
  } else {
    gb.insertBefore(gc, gb.firstChild);
    $(".stage").appendChild(gb);
  }
  if (st.mode === "manual" && st.man && !st.man.done) focusCell(true);
}
mqC.addEventListener("change", arrange);
arrange();

markDefaults();
initCompositions({ rest: "watch", split: 0.5 });

new ResizeObserver(resize).observe(wrap);
resize();
if (document.fonts) document.fonts.ready.then(() => req());
