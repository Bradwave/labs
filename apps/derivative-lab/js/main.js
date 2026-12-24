// Derivative Lab · main.js
// Entry point: kit set-up, the hand tracker (kit/hand), the three activities, the frame loop and the controls.
// The loop draws only when something changed (a hand moved, a control, a resize), so an idle lab costs nothing.
import { initKit, initTabs, t, icon, readColors, onTheme, onLang, fmtNum, store, toast, showQR } from "../../kit/kit.js";
import { initCompositions } from "../../kit/phone.js";
import { stageViews } from "../../kit/stage.js";
import { toHTML } from "../../kit/mathtext.js";
import { HandTracker } from "../../kit/hand/tracker.js";
import { cameraButton, cameraPreview, handSettings, drawHands } from "../../kit/hand/ui.js";
import STRINGS from "./strings.js";
import { S, fromHash, toHash } from "./state.js";
import { FUNCS, FUNC_IDS } from "./functions.js";
import { TARGET_IDS } from "./calculus.js";
import { Secant } from "./secant.js";
import { Tangent } from "./tangent.js";
import { Motion } from "./motion.js";

export const VERSION = "1.0.0";

initKit({
  slug: "derivative-lab",
  name: "Derivative Lab",
  version: VERSION,
  strings: STRINGS,
  menu: [
    { icon: "link", label: "menu.share", onClick: () => navigator.clipboard?.writeText(location.href).then(() => toast(t("copied"), { kind: "ok" })) },
    { icon: "qr", label: "kit.qr", onClick: () => showQR() },
    { icon: "reset", label: "menu.reset", onClick: () => { location.hash = ""; location.reload(); } },
  ],
});

const $ = (id) => document.getElementById(id);
const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];
for (const b of $$("[data-ic]")) b.insertAdjacentHTML("afterbegin", icon(b.dataset.ic));
initTabs();

const ACTS = { sec: Secant, tan: Tangent, mot: Motion };
fromHash(location.hash, { act: Object.keys(ACTS), fn: FUNC_IDS, mode: ["guide", "test"], target: TARGET_IDS });
const act = () => ACTS[S.act];

// ---------- hands ----------
const cv = $("cv"), wrap = $("wrap"), ctx = cv.getContext("2d");
const tracker = new HandTracker({ numHands: 1 });
tracker.attachPointer(cv);
const preview = cameraPreview(wrap, tracker);
const hands = handSettings($("handBox"), tracker, { preview });
cameraButton($("camBtn"), tracker, {
  onChange: (state) => {
    hands.sync();
    hint();
    if (state === "ready") cv.focus({ preventScroll: true });
    dirty = true;
  },
});

// ---------- controls ----------
function buildPresets() {
  $("fnPresets").innerHTML = FUNC_IDS.map(
    (id) => `<button class="btn${id === S.fn ? " on" : ""}" type="button" data-fn="${id}"><span class="m">${toHTML(FUNCS[id].label)}</span></button>`,
  ).join("");
}
$("fnPresets").addEventListener("click", (e) => {
  const b = e.target.closest("[data-fn]");
  if (!b) return;
  S.fn = b.dataset.fn;
  for (const x of $$("[data-fn]")) x.classList.toggle("on", x === b);
  Secant.reset();
  Tangent.reset();
  layout();
  save();
  toast(t("fn." + S.fn), { title: b.textContent, at: $("pane-act") });
});
function buildTargets() {
  $("target").innerHTML = TARGET_IDS.map((id) => `<option value="${id}"${id === S.target ? " selected" : ""}>${t("tg." + id)}</option>`).join("");
}
$("target").addEventListener("change", (e) => {
  S.target = e.target.value;
  Motion.reset();
  layout();
  save();
});
$("actSeg").addEventListener("click", (e) => {
  const b = e.target.closest("[data-act]");
  if (b) setAct(b.dataset.act);
});
$("modeSeg").addEventListener("click", (e) => {
  const b = e.target.closest("[data-mode]");
  if (!b) return;
  S.mode = b.dataset.mode;
  for (const x of $("modeSeg").children) x.classList.toggle("on", x === b);
  Tangent.reset();
  sync();
  save();
});
// switches and chips that only flip a flag in S
for (const b of $$("[data-sw]"))
  b.addEventListener("click", () => {
    const k = b.dataset.sw;
    S[k] = !S[k];
    store.set("sw." + k, S[k] ? "1" : "0");
    sync();
    layout();
  });
$("shrinkBtn").addEventListener("click", () => Secant.shrink());
$("revealBtn").addEventListener("click", () => {
  if (!Tangent.count) return toast(t("tan.empty"), { kind: "warn" });
  const sc = Tangent.reveal();
  toast(t("tan.score", { c: Math.round(sc.coverage * 100), h: Math.round(sc.hits * 100), e: fmtNum(sc.mae, 2) }), { kind: "ok", title: t("tan.reveal"), ms: 6000 });
  sync();
});
$("clearBtn").addEventListener("click", () => {
  Tangent.reset();
  sync();
});
$("recBtn").addEventListener("click", () => {
  Motion.record(performance.now());
  dirty = true;
});
Motion.onDone = (err, n) => {
  if (n < 5) return toast(t("mot.none"), { kind: "warn" });
  const unit = S.target !== "free" && ["vConst", "vSteps", "vRamp"].includes(S.target) ? "m/s" : "m";
  toast(Number.isFinite(err) ? t("mot.score", { e: fmtNum(err, 2, unit) }) : t("mot.done"), { kind: "ok", ms: 5000 });
};
// the arrows act on the graph when it has the focus
cv.addEventListener("keydown", (e) => {
  if (act().key?.(e)) {
    e.preventDefault();
    dirty = true;
  }
});

function setAct(id) {
  S.act = id;
  save();
  sync();
  layout();
}
function sync() {
  for (const b of $("actSeg").children) b.classList.toggle("on", b.dataset.act === S.act);
  for (const el of $$("[data-only]")) el.hidden = !el.dataset.only.split(" ").includes(S.act);
  for (const b of $$("[data-sw]")) {
    b.setAttribute("aria-pressed", String(!!S[b.dataset.sw]));
    b.classList.toggle("on", !!S[b.dataset.sw]);
  }
  $("revealBtn").hidden = S.act !== "tan" || S.mode !== "test";
  $("revealBtn").disabled = Tangent.revealed;
  $("recBtn").disabled = Motion.phase === "count" || Motion.phase === "rec";
  hint();
  dirty = true;
}
function hint() {
  const h = $("hint");
  h.textContent = t(`hint.${S.act}.${tracker.running ? "cam" : "ptr"}`);
  h.classList.toggle("away", act().used);
}
function save() {
  history.replaceState(null, "", location.pathname + location.search + toHash());
}

// ---------- canvas: sized only when it changes, drawn at once (DESIGN.md §4) ----------
let W = 1, H = 1, C = readColors(), dirty = true;
function layout() {
  const dpr = Math.min(2, devicePixelRatio || 1);
  W = Math.max(60, cv.clientWidth);
  H = Math.max(60, cv.clientHeight);
  const pw = Math.round(W * dpr), ph = Math.round(H * dpr);
  if (cv.width !== pw || cv.height !== ph) {
    cv.width = pw;
    cv.height = ph;
  }
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  tracker.setTarget(W, H);
  act().layout(W, H);
  draw();
}
let lastReadout = "";
function draw() {
  dirty = false;
  ctx.clearRect(0, 0, W, H);
  act().draw(ctx, C);
  drawHands(ctx, tracker.hands, C, { skeleton: hands.skeleton });
  const r = act().readout();
  if (r !== lastReadout) $("readout").innerHTML = lastReadout = r;
}
new ResizeObserver(layout).observe(cv);
onTheme(() => {
  C = readColors();
  dirty = true;
});

// ---------- the loop ----------
let last = performance.now(), nextStatus = 0;
function frame(now) {
  if (document.hidden) {
    last = now;
    requestAnimationFrame(frame);
    return;
  }
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  const hs = tracker.update(now);
  const changed = act().input(hs, tracker, dt, now);
  if (changed || dirty || hs.some((h) => h.fresh || h.pinchEnd)) {
    draw();
    if (act().used) $("hint").classList.add("away");
  }
  if (now > nextStatus) {
    nextStatus = now + 500;
    const none = tracker.running && !hs.some((h) => h.source === "camera");
    const st = none ? t("kit.hand.none") : "";
    if ($("status").textContent !== st) $("status").textContent = st;
    hands.status();
    const busy = Motion.phase === "count" || Motion.phase === "rec";
    if ($("recBtn").disabled !== busy) $("recBtn").disabled = busy;
  }
  requestAnimationFrame(frame);
}

// ---------- start ----------
for (const k of ["snap", "tan", "legs", "mh", "v", "a"]) {
  const v = store.get("sw." + k);
  if (v === "0" || v === "1") S[k] = v === "1";
}
buildPresets();
buildTargets();
Secant.reset();
Tangent.reset();
for (const b of $("modeSeg").children) b.classList.toggle("on", b.dataset.mode === S.mode);
onLang(() => {
  buildTargets();
  hint();
  lastReadout = "";
  dirty = true;
});
sync();
layout();
requestAnimationFrame(frame);
initCompositions({ rest: "watch", split: 0.55 });

// ---------- the other activities as pictures (kit: stageViews): the first graph of each, laid out small and put back ----------
const INKS = [1.7, ["--pos", "--vel", "--acc", "--accent"]];
stageViews({
  inks: { sec: INKS, tan: INKS, mot: INKS },
  draw(view, to) {
    const A = ACTS[view],
      q = 2.4,
      w = to.clientWidth * q,
      h = to.clientHeight * q,
      c = document.createElement("canvas"),
      x = c.getContext("2d"),
      keep = { mh: S.mh, v: S.v, a: S.a };
    c.width = w;
    c.height = h;
    Object.assign(S, { mh: false, v: false, a: false });
    A.layout(w + 62, view === "tan" ? (h + 8) / 0.6 + 52 : h + (view === "mot" ? 94 : 28));
    x.translate(view === "mot" ? -50 : -42, view === "mot" ? -64 : -8);
    A.draw(x, C);
    Object.assign(S, keep);
    act().layout(W, H);
    return c;
  },
});
