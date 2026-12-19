// Relative Motion Lab · canvas.js
// Canvases, theme colours via kit.readColors(), zero-flicker resize and coordinate maps between frames.
import { readColors as kitReadColors } from "../../kit/kit.js";
import { $ } from "./dom.js";
import { add, sub, rot } from "./vec.js";
import { ui } from "./state.js";

export const pan = { S: { cv: null }, P: { cv: null } },
  vec = { cv: null },
  gph = { cv: null };

export const C = {};
const EXTRA_TOKENS = ["sC", "pC", "fC", "pale", "body"];

export function readColors() {
  Object.assign(C, kitReadColors(EXTRA_TOKENS));
}

// A canvas is cleared whenever its pixel size is assigned: only assign when it changes.
export function sizeCanvas(o) {
  if (!o.cv) return false;
  const w = o.cv.clientWidth,
    h = o.cv.clientHeight;
  if (!w || !h) return false;
  ui.dpr = Math.min(window.devicePixelRatio || 1, 2);
  const pw = Math.round(w * ui.dpr),
    ph = Math.round(h * ui.dpr);
  const changed = o.cv.width !== pw || o.cv.height !== ph || o.w !== w || o.h !== h;
  o.w = w;
  o.h = h;
  if (o.cv.width !== pw) o.cv.width = pw;
  if (o.cv.height !== ph) o.cv.height = ph;
  return changed;
}

export const mapPtoS = (q, F) => add(F.r, rot(q, F.th)),
  mapStoP = (q, F) => rot(sub(q, F.r), -F.th);

export function initCanvas() {
  pan.S.cv = $("#cvS");
  pan.P.cv = $("#cvP");
  vec.cv = $("#cvV");
  gph.cv = $("#cvG");
  for (const o of [pan.S, pan.P, vec, gph]) {
    o.ctx = o.cv.getContext("2d");
    o.w = 300;
    o.h = 200;
  }
}
