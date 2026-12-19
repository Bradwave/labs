// Quadrature · controls.js
// Toolbar, sliders, mode switching, icons and kit toast re-export.
import { icon, t, toast } from "../../kit/kit.js";
import { cv, fitCam, req, view, wrap } from "./canvas.js";
import { NS, TAU } from "./constants.js";
import { $, $$ } from "./dom.js";
import { fTrim } from "./format.js";
import { signsOf } from "./geometry.js";
import { renderCard, startManual } from "./manual.js";
import { updateMeasure } from "./panel.js";
import { updateSeries } from "./series.js";
import { LIB, randomShape } from "./shapes.js";
import { remeasure, setRings, st, syncSelect, sz } from "./state.js";

const APP_ICONS = {
  dice: '<rect x="4" y="4" width="16" height="16"/><rect class="f" x="8" y="8" width="2.5" height="2.5"/><rect class="f" x="13.5" y="13.5" width="2.5" height="2.5"/><rect class="f" x="13.5" y="8" width="2.5" height="2.5"/><rect class="f" x="8" y="13.5" width="2.5" height="2.5"/>',
  shuffle: '<path d="M4 7h4l8 10h4M17 14l3 3-3 3M4 17h4l2.5-3M14 9l2-2h4M17 4l3 3-3 3"/>',
  eye: '<path d="M2 12s4-6 10-6 10 6 10 6-4 6-10 6-10-6-10-6z"/><circle class="f" cx="12" cy="12" r="2.5"/>',
  eyeOff: '<path d="M2 12s4-6 10-6 10 6 10 6-4 6-10 6-10-6-10-6zM4 4l16 16"/>',
  move: '<path d="M12 3v18M3 12h18M9 6l3-3 3 3M9 18l3 3 3-3M6 9l-3 3 3 3M18 9l3 3-3 3"/>',
  undo: '<path d="M9 14L4 9l5-5"/><path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11"/>',
  back: '<path d="M19 12H5M11 6l-6 6 6 6"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  trash: '<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v6M14 11v6"/>',
  ruler: '<rect x="3" y="8" width="18" height="8"/><path d="M7 8v4M11 8v3M15 8v4M19 8v3"/>',
  check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
};
const ic = (name) => icon(APP_ICONS[name] || name);

// ---------- controls ----------
function shift() {
  st.prevBand = null;
  const s = sz();
  st.tx = (Math.random() - 0.5) * s;
  st.ty = (Math.random() - 0.5) * s;
  st.ang = Math.random() * TAU;
  remeasure(true);
  if (st.mode !== "manual" || st.man.done) fitCam();
}
function setMode(m) {
  st.mode = m;
  st.prevBand = null;
  $$("#modeSeg button").forEach((b) => {
    const on = b.dataset.mode === m;
    b.classList.toggle("on", on);
    b.setAttribute("aria-pressed", String(on));
  });
  $$("#toolGroup button,#undoBtn").forEach((b) => (b.disabled = m === "manual"));
  cv.classList.toggle("locked", m === "manual");
  if (m === "manual") {
    startManual();
    const r = wrap.getBoundingClientRect();
    if (r.top < 0 || r.bottom > innerHeight)
      wrap.scrollIntoView({ block: "start", behavior: "smooth" });
  } else {
    st.man = null;
    fitCam();
    updateMeasure();
    renderCard();
    req();
  }
  setHint();
}
function setHint() {
  const key = st.mode === "manual" ? "hint.manual" : `hint.${st.tool}`;
  $("#hint").textContent = t(key);
  cv.classList.toggle("pen", st.tool !== "move");
}
function syncTrueBtn() {
  $("#trueBtn").classList.toggle("on", st.reveal);
  $("#trueBtn").setAttribute("aria-pressed", String(st.reveal));
  $("#trueIcon").innerHTML = ic(st.reveal ? "eye" : "eyeOff");
}
function toggleTrue() {
  st.reveal = !st.reveal;
  syncTrueBtn();
  updateMeasure();
  updateSeries();
  toast(t(st.reveal ? "toast.trueShown" : "toast.trueHidden"), { kind: "info" });
}
function pickRandomShape() {
  st.tx = st.ty = st.ang = 0;
  setRings(randomShape(), "Random");
}
function updN() {
  const n = NS[st.nIdx];
  $("#nLbl").textContent = t("grid.val", { n, s: fTrim(10 / n, 3) });
}

$("#modeSeg").addEventListener("click", (e) => {
  const b = e.target.closest("button");
  if (b && b.dataset.mode !== st.mode && !st.running) setMode(b.dataset.mode);
});
$("#toolGroup").addEventListener("click", (e) => {
  const b = e.target.closest(".tool");
  if (!b) return;
  st.tool = b.dataset.tool;
  $$(".tool").forEach((x) => {
    const on = x === b;
    x.classList.toggle("on", on);
    x.setAttribute("aria-pressed", String(on));
  });
  setHint();
});
$("#undoBtn").addEventListener("click", () => {
  const u = st.undo.pop();
  if (!u) return toast(t("toast.noUndo"), { kind: "warn" });
  st.photo = u.photo || null;
  $("#lgPhoto").hidden = !st.photo;
  st.rings = u.rings;
  st.signs = signsOf(u.rings);
  st.scaleMax = null;
  st.prevBand = null;
  st.shape = u.shape;
  syncSelect();
  remeasure(true);
  fitCam();
});
$("#randBtn").addEventListener("click", pickRandomShape);
$("#shapeSel").addEventListener("change", (e) => {
  const v = e.target.value;
  if (LIB[v]) {
    st.tx = st.ty = st.ang = 0;
    setRings(LIB[v](), v);
  }
});
$("#shiftBtn").addEventListener("click", () => {
  if (!st.running) shift();
});
$("#trueBtn").addEventListener("click", toggleTrue);
$("#nRange").addEventListener("input", (e) => {
  if (!(st.mode === "manual" && st.man && !st.man.done)) {
    const V = view(),
      s2 = sz() * sz();
    st.prevBand = { min: V.nMin * s2, max: V.nMax * s2 };
  }
  st.nIdx = +e.target.value;
  updN();
  remeasure(true);
});
$("#thrRange").addEventListener("input", (e) => {
  st.thr = +e.target.value / 100;
  $("#thrLbl").textContent = e.target.value + "%";
  remeasure(false);
});
$("#legend").addEventListener("click", (e) => {
  const b = e.target.closest(".lg");
  if (!b) return;
  const l = b.dataset.l;
  st.layers[l] = !st.layers[l];
  b.classList.toggle("on", st.layers[l]);
  b.setAttribute("aria-pressed", String(st.layers[l]));
  req();
});

export { ic, shift, setMode, setHint, toast, updN, toggleTrue, syncTrueBtn, pickRandomShape };
