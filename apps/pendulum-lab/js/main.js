// Pendulum Lab · main.js
// Entry point: kit (language, theme, settings, info), animation loop and start-up.
import { initKit, onLang, markDefaults } from '../../kit/kit.js';
import { initCompositions } from '../../kit/phone.js';
import { onStageRoom } from '../../kit/stage.js';
import STRINGS from './strings.js';
import { periodTrack, sample } from './data.js';
import { fluidStep, liquidAdvance } from './fluid.js';
import { initPendulumGuide } from './guide.js';
import { initInteraction, releaseAngle } from './interaction.js';
import { initPictures } from './pictures.js';
import { drawGraph, updatePeriod, updateReadout } from './panels.js';
import { cur, step } from './physics.js';
import { draw } from './render.js';
import { LY, P, S } from './state.js';
import { initUI, relabel, setModel, syncG, syncLayers, syncSetup, updateHint } from './ui.js';
import { TAU, clamp } from './util.js';
import { initView, readColors, resize, setOnResized } from './view.js';

// ---------- main loop ----------
let last = performance.now(), uiAcc = 0, rafId = 0, settledFrames = 0;
function wake() {
  settledFrames = 0;
  if (!rafId && !document.hidden) {
    last = performance.now();
    rafId = requestAnimationFrame(frame);
  }
}
function frame(now) {
  rafId = 0;
  if (document.hidden) return;
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  let A;
  const active = S.playing || S.held >= 0;
  if (S.playing && S.held < 0) {
    const simT = dt * S.speed, hmax = LY.drive ? Math.min(0.0005, 0.06 / (TAU * P.dF)) : 0.0005, n = Math.min(4000, Math.max(1, Math.ceil(simT / hmax))), h = simT / n;
    for (let i = 0; i < n; i++) {
      A = step(h);
      if (P.liquid === "simple" && LY.fluid) fluidStep(h, A[0].geff);
      if (P.model !== "elastic") for (const o of A) periodTrack(o, h);
      S.samp += h; if (S.samp >= 0.01) { S.samp = 0; sample(A); }
    }
    if (P.liquid === "particles") liquidAdvance(simT, A[0].geff);
    S.flash = S.flash.map((f) => Math.max(0, f - dt * 3));
    if (LY.trail) for (const o of A) { o.p.trail.push([o.x, o.y]); if (o.p.trail.length > 240) o.p.trail.shift(); }
  } else if (S.held >= 0) liquidAdvance(dt, [0, -P.g]);
  A = cur();
  const vtT = S.view === "ball" ? 1 : 0, prevVt = S.vt;
  S.vt += clamp(vtT - S.vt, -dt / 0.7, dt / 0.7);
  const rkT = S.view === "ball" && LY.rotate ? 1 : 0, prevRk = S.rotK;
  S.rotK += clamp(rkT - S.rotK, -dt / 0.6, dt / 0.6);
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) { S.vt = vtT; S.rotK = rkT; }
  const animating = active || S.vt !== prevVt || S.rotK !== prevRk || S.flash.some((f) => f > 0);
  if (animating || settledFrames < 2) {
    draw(A);
    uiAcc += dt; if (uiAcc > 0.07 || !animating) { uiAcc = 0; updateReadout(A); updatePeriod(); }
    drawGraph();
    settledFrames = animating ? 0 : settledFrames + 1;
  }
  if (animating || settledFrames < 2) rafId = requestAnimationFrame(frame);
}

// ---------- start ----------
export const VERSION = "2.0.0";
initKit({ slug: "pendulum-lab", name: "Pendulum Lab", version: VERSION, strings: STRINGS });
onLang(() => { relabel(); updatePeriod(); updateReadout(cur()); wake(); });
setOnResized(() => { draw(cur()); drawGraph(); wake(); });
initView(); initInteraction(); initUI();
readColors(); resize(); setModel("rod"); syncLayers(); syncG(); syncSetup(); updateHint();
document.fonts && document.fonts.ready.then(() => { resize(); wake(); });
releaseAngle(40, 0, 0);
// the starting values are the defaults: an arrow under each slider marks them
markDefaults();
// phones in portrait: Watch, Work, Edit; the pendulum needs a little more room than the graph
initCompositions({ rest: "watch", split: 0.5 });
initPictures();
onStageRoom(() => { draw(cur()); wake(); });
{ const A = cur(); S.psi = Math.atan2(A[0].geff[1], A[0].geff[0]); }
for (const ev of ["pointerdown", "pointerup", "input", "change", "click", "keydown", "wheel"]) {
  document.addEventListener(ev, wake, { passive: true, capture: true });
}
initPendulumGuide(wake);
document.addEventListener("visibilitychange", () => { if (!document.hidden) wake(); });
wake();
