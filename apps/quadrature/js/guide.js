// Quadrature · guide.js
// The guide (kit/README.md §23): half the side of the squares, half the uncertainty, twice the work.
import { fmtNum } from "../../kit/kit.js";
import { initGuide } from "../../kit/guide.js";
import { drag, fitCam, focusCell, req, toScreen } from "./canvas.js";
import { setHint, setMode, syncTrueBtn, updN } from "./controls.js";
import { $, $$ } from "./dom.js";
import { signsOf } from "./geometry.js";
import { renderCard } from "./manual.js";
import { updateMeasure } from "./panel.js";
import { updateSeries } from "./series.js";
import { LIB } from "./shapes.js";
import { remeasure, st, syncSelect, sz, toWorld } from "./state.js";

const KEPT = ["shape", "rings", "photo", "tx", "ty", "ang", "nIdx", "thr", "tool", "reveal", "mode", "man"];
const COARSE = 2, // 8 × 8
  HALVED = 4, // 16 × 16
  ENOUGH = 8; // 50 × 50: the first grid under 10% for the leaf
const snapshot = () => ({ ...Object.fromEntries(KEPT.map((k) => [k, st[k]])), layers: { ...st.layers } });

export function initQuadratureGuide() {
  let timer = 0,
    steady = 0,
    begun = 0,
    before = null; // the measure on the coarse grid

  function put({ man, mode, ...s }) {
    if (st.mode !== "auto") setMode("auto");
    Object.assign(st, s, { layers: { ...s.layers }, signs: signsOf(s.rings), scaleMax: null, prevBand: null });
    $("#lgPhoto").hidden = !st.photo;
    $("#nRange").value = st.nIdx;
    $("#thrRange").value = st.thr * 100;
    $("#thrLbl").textContent = Math.round(st.thr * 100) + "%";
    const lit = (b, on) => (b.classList.toggle("on", on), b.setAttribute("aria-pressed", String(on)));
    for (const b of $$("#legend .lg[data-l]")) lit(b, st.layers[b.dataset.l]);
    for (const b of $$(".tool")) lit(b, b.dataset.tool === st.tool);
    syncTrueBtn();
    syncSelect();
    updN();
    remeasure(false);
    updateSeries();
    setHint();
    fitCam();
    if (mode !== "manual") return;
    setMode("manual");
    st.man = man; // the squares already decided
    renderCard();
    updateMeasure();
    man.done ? fitCam() : focusCell();
  }
  const leaf = (nIdx) => {
    clearTimeout(timer);
    steady = 0;
    put({ ...snapshot(), shape: "Leaf", rings: LIB.Leaf(), photo: null, tx: 0, ty: 0, ang: 0, thr: 0.5, tool: "move", reveal: false, mode: "auto", nIdx, layers: { in: true, count: true, skip: true, lines: true, photo: true } });
  };
  const grid = (nIdx) => {
    st.nIdx = nIdx;
    $("#nRange").value = nIdx;
    updN();
    remeasure(false);
  };
  const now = () => {
    const { nMin, nMax, nB } = st.auto,
      s2 = sz() * sz();
    return { min: nMin * s2, max: nMax * s2, mid: ((nMin + nMax) / 2) * s2, half: ((nMax - nMin) / 2) * s2, n: nB, rel: (nMax - nMin) / (nMax + nMin) };
  };
  const share = () => ({ p: fmtNum(now().rel * 100, 1), n: now().n });

  return initGuide({
    minutes: 2,
    save: snapshot,
    restore: put,
    closed: () => (clearTimeout(timer), req()),
    steps: [
      {
        title: "gd.1.t",
        text: "gd.1",
        start: () => leaf(COARSE),
        mark() {
          const [x, y] = toScreen(toWorld([0, 0])),
            [x1, y1] = toScreen(toWorld([1.6, -1.1]));
          return { x, y, r: 24, to: [x1, y1] };
        },
        tell: () => ["gd.1.now", { a: fmtNum(now().min, 0), b: fmtNum(now().max, 0) }],
        done: () => !drag && Math.hypot(st.tx, st.ty) > 0.7 * sz(),
        settle: 2000,
        show() {
          Object.assign(st, { tx: 1.1, ty: -0.7 });
          remeasure(false);
          fitCam();
        },
      },
      {
        title: "gd.2.t",
        text: "gd.2",
        start() {
          leaf(COARSE);
          before = now();
        },
        say: () => ({ m: fmtNum(now().mid, 1), d: fmtNum(now().half, 1), n: now().n }),
        ask: [["same", "gd.2.same"], ["half", "gd.2.half"], ["quarter", "gd.2.quarter"]],
      },
      {
        title: "gd.3.t",
        text: (said) => (said === "half" ? "gd.3.yes" : "gd.3.no"),
        start() {
          leaf(COARSE);
          begun = performance.now();
          timer = setTimeout(() => grid(HALVED), 900);
        },
        ready: () => performance.now() - begun > 2000,
        say: () => ({ d0: fmtNum((before || now()).half, 1), n0: (before || now()).n, d: fmtNum(now().half, 1), n: now().n }),
      },
      {
        title: "gd.4.t",
        text: "gd.4",
        start: () => leaf(HALVED),
        mark: () => ({ el: "#nRange" }),
        say: share,
        tell: () => [st.nIdx > ENOUGH ? "gd.4.over" : "gd.4.now", share()],
        // the slider goes through the right grid on its way: it has to stay there
        done() {
          if (st.nIdx > ENOUGH || now().rel >= 0.1) steady = 0;
          else steady ||= performance.now();
          return steady > 0 && performance.now() - steady > 900;
        },
        show: () => grid(ENOUGH),
        won: { title: "gd.5.t", text: "gd.5" },
      },
    ],
  });
}
