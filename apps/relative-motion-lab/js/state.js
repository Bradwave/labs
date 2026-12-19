// Relative Motion Lab · state.js
// Application state, localised units, kinematic helpers bound to state, and loading a scenario.
import { t, store } from "../../kit/kit.js";
import { $ } from "./dom.js";
import { frameState, kinematics, isRotating, isFrameInertial } from "./motion.js";
import { PRESETS } from "./presets.js";
import { refit } from "./layout.js";
import { buildSetup } from "./setup.js";
import { endPredict } from "./predict.js";
import { syncUI } from "./controls.js";

export const ui = { dirty: true, last: 0, dpr: 1 };
export const st = {
  id: "walk",
  t: 0,
  playing: false,
  speed: 1,
  view: "both",
  show: { dr: true, v: true, a: false, frame: true, grid: true, same: false },
  trail: "line",
  vq: "v",
  gq: "x",
  tab: "vec",
  edited: false,
  pred: { on: false, panel: "S", strokes: [] },
};

export const clone = (o) => JSON.parse(JSON.stringify(o));

export const frameAt = (time) => frameState(st.frame, st.rot, time);
export const kin = (time) => kinematics(st, time);
export const rotating = () => isRotating(st.rot);
export const frameInertial = () => isFrameInertial(st.frame, st.rot);

export function dispUnit(u) {
  if (u === "AU") return t("unit.AU");
  if (u === "yr") return t("unit.yr");
  return u;
}

export const U = (k) => {
  const L = dispUnit(st.units[0]),
    T = dispUnit(st.units[1]);
  return { L, V: L + "/" + T, A: L + "/" + T + "²", W: "rad/" + T, D: "°", T }[k];
};

export function loadPreset(id) {
  const P = PRESETS[id] || PRESETS.walk;
  st.id = PRESETS[id] ? id : "walk";
  st.units = (P.units || ["m", "s"]).slice();
  st.T = P.T;
  st.rate = P.rate;
  st.frame = clone(P.frame);
  st.obj = clone(P.obj);
  st.rot = clone(P.rot || { Om: 0, th0: 0 });
  st.ground = clone(P.ground || []);
  st.bodiesS = clone(P.bodiesS || []);
  st.bodiesP = clone(P.bodiesP || []);
  st.t = 0;
  st.playing = false;
  st.edited = false;
  endPredict(true);
  const sel = $("#presetSel");
  if (sel) sel.value = st.id;
  store.set("preset", st.id);
  try {
    history.replaceState(null, "", "#" + st.id);
  } catch (e) {}
  syncUI();
  buildSetup();
  refit();
}
