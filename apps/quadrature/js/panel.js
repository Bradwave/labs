// Quadrature · panel.js
// Measure panel: result, table and actions.
import { fmtNum, t } from "../../kit/kit.js";
import { req, view } from "./canvas.js";
import { ic, shift } from "./controls.js";
import { $ } from "./dom.js";
import { f2, fN, fTrim, fmtPM } from "./format.js";
import { startManual } from "./manual.js";
import { miniLine, numberLine } from "./numberline.js";
import { record } from "./series.js";
import { st, sz, trueArea } from "./state.js";

// ---------- measure panel ----------
function mismatches() {
  const M = st.man;
  let n = 0;
  for (const k of M.list) if (M.dec.get(k) !== st.auto.cells.get(k).st) n++;
  return n;
}
function updateMeasure() {
  if (!st.auto) return;
  const s = sz(),
    s2 = s * s,
    V = view(),
    A = st.auto,
    man = st.mode === "manual" && st.man,
    done = !man || st.man.done,
    T = trueArea();
  $("#rLabel").textContent = t(man ? "meas.your" : "meas.auto");
  $("#rRel").textContent = "";
  if (!done) {
    $("#big").innerHTML = `${st.man.idx}<span class="u">${t("meas.ofBorder", { n: st.man.list.length })}</span>`;
    $("#rsub").textContent = t("meas.decideHint");
    numberLine(null);
    miniLine(null);
    $("#mBody").innerHTML = `<p class="intro">${t("meas.intro", { in: A.nMin, b: st.man.list.length })}</p>`;
    $("#mActions").innerHTML = `<button class="btn" type="button" data-a="redo">${ic("reset")}<span>${t("meas.startOver")}</span></button>`;
    return;
  }
  const avg = ((V.nMin + V.nMax) / 2) * s2,
    dl = ((V.nMax - V.nMin) / 2) * s2,
    [a, e] = fmtPM(avg, dl);
  $("#big").innerHTML = `${a}<span class="pm">±</span>${e}<span class="u">cm²</span>`;
  $("#rRel").textContent = avg ? "δ/Ā = " + fmtNum((dl / avg) * 100, 1) + "%" : "";
  $("#rsub").innerHTML = t("meas.estSub", { v: f2(V.nEst * s2) });
  numberLine({
    min: V.nMin * s2,
    max: V.nMax * s2,
    avg,
    est: V.nEst * s2,
    tru: st.reveal ? T : null,
  });
  miniLine({
    min: V.nMin * s2,
    max: V.nMax * s2,
    avg,
    est: V.nEst * s2,
    tru: st.reveal ? T : null,
  });
  const rows = [
    ["A<sub>min</sub>", t("meas.dMin"), V.nMin, A.nMin],
    ["A<sub>border</sub>", t("meas.dBorder"), V.nB, A.nB],
    ["A<sub>max</sub>", t("meas.dMax"), V.nMax, A.nMax],
    ["Ā", t("meas.dAvg"), (V.nMin + V.nMax) / 2, (A.nMin + A.nMax) / 2, "hl"],
    ["δ", t("meas.dDelta"), (V.nMax - V.nMin) / 2, (A.nMax - A.nMin) / 2, "hl"],
    [
      "A<sub>est</sub>",
      man ? t("meas.dEstMan") : t("meas.dEstAuto", { p: Math.round(st.thr * 100) }),
      V.nEst,
      A.nEst,
      "hl",
    ],
  ];
  let h = `<table class="stats"><thead><tr><th></th><th>${t("meas.thSq")}</th><th>${t("meas.thCm2")}</th>${man ? `<th>${t("meas.thAuto")}</th>` : ""}</tr></thead><tbody>`;
  for (const [l, dsc, n, an, c] of rows)
    h += `<tr${c ? ` class="${c}"` : ""}><td>${l}<small>${dsc}</small></td><td>${fN(n)}</td><td>${f2(n * s2)}</td>${man ? `<td>${f2(an * s2)}</td>` : ""}</tr>`;
  if (st.reveal)
    h += `<tr class="tr"><td>A<sub>true</sub><small>${t("meas.dTrue")}</small></td><td>${fmtNum(T / s2, 1)}</td><td>${f2(T)}</td>${man ? `<td></td>` : ""}</tr>`;
  h += `</tbody></table><p class="note">${t("meas.oneSq", { s: f2(s), a: fTrim(s2, 4) })}</p>`;
  $("#mBody").innerHTML = h;
  if (man) {
    const mm = mismatches();
    $("#mActions").innerHTML =
      `<span class="mis">${t("man.mis", { mm, tot: st.man.list.length })}</span>
      <button class="btn primary" type="button" data-a="recshift">${ic("shuffle")}<span>${t("meas.recShift")}</span></button>
      <button class="btn" type="button" data-a="rec">${ic("plus")}<span>${t("meas.recShort")}</span></button>
      <button class="btn" type="button" data-a="redo">${ic("reset")}<span>${t("meas.countAgain")}</span></button>
      ${mm ? `<label class="chk"><input type="checkbox" data-a="mis" ${st.showMis ? "checked" : ""}><span>${t("man.showMis")}</span></label>` : ""}`;
  } else
    $("#mActions").innerHTML =
      `<button class="btn primary" type="button" data-a="rec">${ic("plus")}<span>${t("meas.record")}</span></button>`;
}
$("#mActions").addEventListener("click", (e) => {
  const b = e.target.closest("[data-a]");
  if (!b) return;
  const a = b.dataset.a;
  if (a === "rec") record();
  else if (a === "recshift") {
    record();
    shift();
  } else if (a === "redo") startManual();
  else if (a === "mis") {
    st.showMis = b.checked;
    req();
  }
});

export { mismatches, updateMeasure };
