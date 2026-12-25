// Orbit Lab · main.js
// Entry point: kit integration, animation loop and start-up.
import { initKit, onLang, onTheme, t, toast, initTabs, markDefaults, showQR } from "../../kit/kit.js";
import { initCompositions } from "../../kit/phone.js";
import { onStageRoom } from "../../kit/stage.js";
import { initPictures } from "./pictures.js";
import STRINGS from "./strings.js";
import { chaseNow, chasePar } from "./chase.js";
import { H } from "./core/history.js";
import { CORE } from "./core/index.js";
import { drawBars } from "./render/bars.js";
import { V, drawMain, readColors, resize, setOnSize } from "./render/canvas-view.js";
import { drawPlots, drawProg } from "./render/plots.js";
import { drawCam } from "./render/ship-cam.js";
import { S, atEnd, burnImpulse, launch, resetFlight, stepSim, viewState } from "./state.js";
import {
  autoFit,
  bindCanvas,
  bindChase,
  bindLaunch,
  bindProg,
  bindShow,
  bindThrust,
  bindTime,
  doReset,
  rebuildShow,
  setTab,
  setTabsApi,
  syncChaseUI,
  syncFollow,
  syncLaunchUI,
  syncPlay,
  syncShow,
  syncSpeed,
} from "./ui/controls.js";
import { mountIcons } from "./ui/icons.js";
import { applyFeatures, setLevel } from "./ui/levels.js";
import { checkMission, renderMissions } from "./ui/missions-ui.js";
import { bindSetup, rebuildPlanets, resetPanelCache, updateChasePane, updateReadout } from "./ui/panels.js";
import { loadSaved, shareURL } from "./ui/persist.js";
import { $ } from "./util.js";

export const VERSION = "2.0.0";

export let frameN = 0,
  lastT = performance.now();

let shown = null; // what the last frame was drawn from (pictures.js)
export function loop(now) {
  if (document.hidden) {
    lastT = now;
    requestAnimationFrame(loop);
    return;
  }
  const dtReal = Math.min(0.1, (now - lastT) / 1000);
  lastT = now;
  frameN++;
  if (S.playing) {
    stepSim(dtReal * S.speed);
    if (!S.playing) syncPlay();
  }
  const q = viewState(),
    I = CORE.info(q.x, q.y, q.vx, q.vy, q.pad);
  let Io = I;
  if (S.phase === "prep" && S.mode === "program" && S.preview) {
    const e = S.preview.end;
    Io = CORE.info(e.x, e.y, e.vx, e.vy, e.pad);
  }
  const K = CORE.conic(Io, Io.type === "hyperbola" || Io.type === "parabola" ? 20 : 40);
  const E0 = H.get(0),
    F = { q, I, Io, K, cmd: q.cmd.k && q.cmd.a > 0 ? q.cmd : null, atEnd: atEnd() };
  shown = F;
  F.E0 = CORE.energy(E0.x, E0.y, E0.vx, E0.vy).E;
  if (V.follow) {
    const dx = q.x - V.cx,
      dy = q.y - V.cy;
    if (Math.hypot(dx, dy) * V.s > 60) {
      const k = 1 - Math.exp(-dtReal * 10);
      V.cx += dx * k;
      V.cy += dy * k;
    } else {
      V.cx = q.x;
      V.cy = q.y;
    }
  }
  // one view at a time: the other is drawn by its picture
  if (V.main === "ship") drawCam(F, dtReal);
  else drawMain(F);
  if (S.show.bars) drawBars(q);
  updateReadout(F);
  if (S.chase.on) {
    if (S.phase === "flying" && !S.chase.res && chaseNow(q).docked) {
      S.chase.res = { t: q.t, dv: q.dv };
      S.playing = false;
      syncPlay();
      toast(t("toast.docked"), { kind: "ok" });
    }
    if ($("#pane-chase").offsetParent) updateChasePane(q);
  }
  if (frameN % 5 === 0) {
    if ($("#pane-plots").offsetParent) drawPlots();
  }
  if ($("#pane-launch").offsetParent && S.mode === "program" && !$("#progBox").hidden) drawProg();
  if (frameN % 8 === 0) checkMission();
  requestAnimationFrame(loop);
}

function relabel() {
  rebuildShow();
  rebuildPlanets();
  applyFeatures();
  syncChaseUI();
  syncPlay();
  syncSpeed();
  renderMissions();
  resetPanelCache();
}

export function init() {
  initKit({
    slug: "orbit-lab",
    name: "Orbit Lab",
    version: VERSION,
    strings: STRINGS,
    menu: [
      {
        icon: "level",
        label: "menu.level",
        value: () => `L${S.level}`,
        keepOpen: true,
        onClick: () => setLevel((S.level % 3) + 1),
      },
      {
        icon: "link",
        label: "menu.link",
        onClick: async () => {
          const u = shareURL(false);
          try {
            await navigator.clipboard.writeText(u);
            toast(t("toast.linkCopied"), { kind: "ok" });
          } catch (e) {
            toast(u);
          }
        },
      },
      {
        icon: "qr",
        label: "kit.qr",
        onClick: () => showQR(shareURL(false)),
      },
      {
        icon: "reset",
        label: "menu.reset",
        onClick: () => doReset(),
      },
    ],
  });

  mountIcons();
  loadSaved();
  readColors();
  onTheme(readColors);
  onLang(relabel);

  const tabsApi = initTabs(document, () => resize());
  setTabsApi(tabsApi);

  bindShow();
  bindChase();
  bindLaunch();
  bindProg();
  bindTime();
  bindThrust();
  bindSetup();
  bindCanvas();

  syncSpeed();
  syncShow();
  syncFollow();
  resetFlight(false);
  applyFeatures();

  markDefaults();
  initCompositions({ rest: "watch", split: 0.5 });

  for (const el of [$("#wrap"), $(".panel")]) new ResizeObserver(resize).observe(el);
  addEventListener("resize", resize);
  resize();
  autoFit();
  renderMissions();
  syncPlay();

  window.OrbitLab = { S, H, CORE, launch, resetFlight, stepSim, burnImpulse, viewState, setTab, chaseNow, chasePar };
  // a new size of the view: fit again, or keep in sight what was chosen by hand
  setOnSize((k) => (V.userView ? (V.s *= k) : autoFit()));
  onStageRoom(resize);
  initPictures(() => shown);
  requestAnimationFrame(loop);
}

init();
