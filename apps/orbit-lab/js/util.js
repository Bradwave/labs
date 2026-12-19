// Orbit Lab · util.js
// DOM helpers and locale-aware number formatting.
import { fmtNum } from "../../kit/kit.js";
export const $ = (s, r = document) => r.querySelector(s);
export const $$ = (s, r = document) => [...r.querySelectorAll(s)];
export const fmt = (v, d = 3) => (!Number.isFinite(v) ? "∞" : Math.abs(v) < 5e-4 && d >= 3 ? "0" : fmtNum(v, d));
