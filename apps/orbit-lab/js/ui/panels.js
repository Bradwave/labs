// Orbit Lab · ui/panels.js
// Readouts, chase panel, CSV export and the setup tab.
import { t, toast, fmtNum, getLang } from "../../../kit/kit.js";
import { chaseNow, chasePar } from "../chase.js";
import { H } from "../core/history.js";
import { CORE } from "../core/index.js";
import { PLANETS } from "../data/planets.js";
import { C, orbitColor } from "../render/canvas-view.js";
import { thrustDir } from "../render/vectors.js";
import { S, feat, planetInfo } from "../state.js";
import { segBind, segSet, syncLaunchUI } from "./controls.js";
import { applyFeatures, setLevel } from "./levels.js";
import { persist, shareURL } from "./persist.js";
import { $, fmt } from "../util.js";

export function typeLabel(I) {
  if (I.type === "stay") return t("type.stay");
  const base = t("type." + I.type);
  return I.crash ? base + " → " + t("type.crash") : base;
}

export function readoutHTML(F) {
  const { q, I, Io } = F,
    p = planetInfo(),
    real = feat("realUnits") && p.R,
    col = orbitColor(Io);
  const loc = getLang() === "it" ? "it-IT" : "en-US";
  const row = (k, v, w) => `<span${w ? ' class="wide"' : ""}>${k}</span><b${w ? ' class="wide"' : ""}>${v}</b>`;
  const out = [`<b class="full" style="color:${col}">${typeLabel(Io)}</b>`];
  if (S.chase.on) {
    const c = chaseNow(q);
    const s = S.chase.res
      ? t("chase.dockedShort")
      : c.verdict === "gaining"
        ? t("chase.gainingShort")
        : c.verdict === "losing"
          ? t("chase.losingShort")
          : t("chase.sameShort");
    out.push(`<b class="full" style="color:${C["c-parab"]}">${t("ro.target", { s })}</b>`);
  }
  if (q.cmd && q.cmd.k && q.cmd.a > 0) {
    const td = thrustDir(q, CORE.thrustAcc(q.x, q.y, q.vx, q.vy, q.cmd));
    if (td) out.push(`<b class="full" style="color:${C.thr}">${t("ro.thrust", { s: td.text })}</b>`);
  }
  if (!feat("readFull")) {
    out.push(row(t("ro.closest"), Io.crash ? t("ro.ground") : t("ro.above", { v: fmt(Io.rp - 1, 2) })));
    out.push(row(t("ro.farthest"), Io.ra === Infinity ? t("ro.escapes") : t("ro.above", { v: fmt(Io.ra - 1, 2) })));
    return out.join("");
  }
  const alt = I.r - 1;
  out.push(row(t("ro.alt"), fmt(alt, 3) + " R" + (real ? " · " + Math.round(alt * p.R).toLocaleString(loc) + " km" : "")));
  out.push(row("r", fmt(I.r, 3) + " R", true));
  out.push(row(t("ro.speed"), fmt(I.v, 3) + (real ? " · " + fmtNum(I.v * p.v0, 2) + " km/s" : "")));
  out.push(row("e", fmt(Io.e, 3)));
  out.push(row("a", Io.a === Infinity ? "∞" : fmt(Io.a, 3) + " R", true));
  out.push(row("r_p", Io.crash ? t("ro.belowGround", { v: fmt(Io.rp, 3) }) : fmt(Io.rp, 3) + " R", true));
  out.push(row("r_a", Io.ra === Infinity ? "∞" : fmt(Io.ra, 3) + " R", true));
  out.push(row("T", Io.T === Infinity ? "∞" : fmt(Io.T, 2) + (real ? " · " + fmtNum((Io.T * p.tau) / 60, 1) + " min" : ""), true));
  out.push(row(t("ro.dv"), fmt(q.dv, 3)));
  return out.join("");
}

export function ptableHTML(F) {
  const { I, q } = F,
    Eu = 0.5,
    en = CORE.energy(q.x, q.y, q.vx, q.vy);
  const r = (k, v) => `<tr><td>${k}</td><td>${v}</td></tr>`;
  return (
    r("L = x·v_y − y·v_x", fmt(I.hz, 4)) +
    r(t("ro.eccVec"), `(${fmt(I.ex, 3)}, ${fmt(I.ey, 3)})`) +
    r("vis-viva  v² − (2/r − 1/a)", I.bound || I.type === "parabola" || I.type === "hyperbola" ? (I.eps < -1e-12 ? I.visviva.toExponential(1) : "(a = ∞)") : "—") +
    r(t("ro.workT"), fmt(q.W / Eu, 3)) +
    r("E − E₀ − W_T", (en.E - F.E0 - q.W).toExponential(1))
  );
}

export let lastRo = "",
  lastPt = "";
export function resetPanelCache() {
  lastRo = "";
  lastPt = "";
  lastCh = "";
}
export function updateReadout(F) {
  const a = readoutHTML(F);
  if (a !== lastRo) {
    $("#readout").innerHTML = a;
    lastRo = a;
  }
  if (feat("advread") && $("#pane-plots").offsetParent) {
    const b = ptableHTML(F);
    if (b !== lastPt) {
      $("#ptable").innerHTML = b;
      lastPt = b;
    }
  }
  const q = F.q,
    p = planetInfo();
  $("#tLabel").textContent = "t = " + fmtNum(q.t, 2) + (feat("realUnits") && p.R ? " · " + fmtNum((q.t * p.tau) / 60, 1) + " min" : "");
  const st = $("#status");
  if (S.chase.res) {
    st.hidden = false;
    st.textContent = t("st.docked", { t: fmtNum(S.chase.res.t, 2), dv: fmtNum(S.chase.res.dv, 3) });
  } else if (S.crashed && F.atEnd) {
    st.hidden = false;
    st.textContent = t("st.landed", { t: fmtNum(S.crashed.t, 2) });
  } else if (q.pad && S.phase === "flying") {
    st.hidden = false;
    st.textContent = t("st.pad");
  } else st.hidden = true;
  $("#hint").textContent = S.phase === "prep" ? t("hint.prep") : t("hint.fly");
  const sc = $("#scrub");
  if (document.activeElement !== sc) {
    sc.max = Math.max(0, H.n - 1);
    sc.value = S.cur;
  }
  $("#dvUsed").textContent =
    S.budget < 2 && feat("budget")
      ? t("ro.dvOf", { v: fmt(q.dv, 3), max: fmtNum(S.budget, 2) })
      : t("ro.dvUsed", { v: fmt(q.dv, 3) });
}

/* ---- chase panel ---- */
export let lastCh = "";
export function updateChasePane(q) {
  const c = chaseNow(q),
    num = feat("numbers"),
    r = (k, v) => `<tr><td>${k}</td><td>${v}</td></tr>`,
    side = c.lead >= 0 ? t("chase.sideAhead") : t("chase.sideBehind");
  let h = r(t("chase.target"), num ? fmtNum(Math.abs(c.lead), 0) + "° " + side : t("chase.isSide", { side }));
  if (num) {
    h += r(t("chase.dist"), fmt(c.dist, 3) + " R") + r(t("chase.rel"), fmt(c.rel, 3));
  }
  h += r(
    t("chase.yourT"),
    num
      ? Number.isFinite(c.Tc)
        ? fmtNum(c.Tc, 2)
        : "∞"
      : !Number.isFinite(c.Tc)
        ? t("chase.noClosed")
        : c.Tc < c.Tt * 0.99
          ? t("chase.shorter")
          : c.Tc > c.Tt * 1.01
            ? t("chase.longer")
            : t("chase.equal"),
  );
  if (num) h += r(t("chase.targetT"), fmtNum(c.Tt, 2));
  h += r(t("chase.verdict"), `<b>${c.verdict === "gaining" ? t("chase.gaining") : c.verdict === "losing" ? t("chase.losing") : t("chase.same")}</b>`);
  if (h !== lastCh) {
    $("#chTable").innerHTML = h;
    lastCh = h;
  }
  const res = S.chase.res,
    par = chasePar();
  $("#chRes").innerHTML = res
    ? `<p class="goal ok" style="font-weight:700;color:var(--vel)">${t("chase.res", { t: fmtNum(res.t, 2), dv: fmtNum(res.dv, 3) })}</p>` +
      (par
        ? `<p class="note">${t("chase.par", { dv: fmtNum(par.dv, 3), laps: par.laps, unit: par.laps > 1 ? t("chase.lapN") : t("chase.lap1") })}</p>`
        : "")
    : "";
}

/* ---- setup panel ---- */
export function buildCSV() {
  const sep = getLang() === "it" ? ";" : ",";
  const dec = getLang() === "it";
  const cols = ["t", "x", "y", "vx", "vy", "r", "v", "K", "U", "E", "L"];
  const rows = [cols.join(sep)],
    n = H.n,
    stride = Math.max(1, Math.ceil(n / 8000));
  const add = (i) => {
    const s = H.get(i),
      r = Math.hypot(s.x, s.y),
      v = Math.hypot(s.vx, s.vy),
      e = CORE.energy(s.x, s.y, s.vx, s.vy);
    rows.push(
      [s.t, s.x, s.y, s.vx, s.vy, r, v, e.K, e.U, e.E, s.x * s.vy - s.y * s.vx]
        .map((x) => {
          const str = (+x).toPrecision(8);
          return dec ? str.replace(".", ",") : str;
        })
        .join(sep),
    );
  };
  for (let i = 0; i < n; i += stride) add(i);
  if ((n - 1) % stride) add(n - 1);
  return rows.join("\n");
}

export function rebuildPlanets() {
  const pl = $("#plSeg");
  pl.innerHTML = "";
  PLANETS.forEach((p) => {
    const b = document.createElement("button");
    b.type = "button";
    b.dataset.v = p.id;
    b.textContent = t("pl." + p.id);
    pl.appendChild(b);
  });
  segBind("#plSeg", (v) => {
    S.planet = v;
    segSet("#plSeg", v);
    $("#plNote").textContent = v === "none" ? "" : t("pl.note");
    syncLaunchUI();
    persist();
  });
  segSet("#plSeg", S.planet);
  $("#plNote").textContent = S.planet === "none" ? "" : t("pl.note");
}

export function bindSetup() {
  segBind("#lvSeg", (v) => setLevel(+v));
  rebuildPlanets();
  $("#csvBtn").onclick = async () => {
    const txt = buildCSV(),
      o = $("#csvOut");
    o.value = txt;
    o.hidden = false;
    try {
      await navigator.clipboard.writeText(txt);
      toast(t("toast.csvCopied"), { kind: "ok", at: $("#pane-setup") });
    } catch (e) {
      o.select();
      toast(t("toast.csvSelect"), { at: $("#pane-setup") });
    }
  };
  $("#csvDl").onclick = () => {
    try {
      const a = document.createElement("a");
      a.href = URL.createObjectURL(new Blob([buildCSV()], { type: "text/csv" }));
      a.download = "orbit-lab.csv";
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 2000);
    } catch (e) {
      toast(t("toast.dlFail"), { kind: "error", at: $("#pane-setup") });
    }
  };
  $("#teachReset").onclick = () => {
    S.ovr = {};
    applyFeatures();
    persist();
  };
  $("#linkBtn").onclick = async () => {
    const u = shareURL(false);
    try {
      await navigator.clipboard.writeText(u);
      toast(t("toast.linkCopied"), { kind: "ok" });
    } catch (e) {
      toast(u);
    }
  };
}
