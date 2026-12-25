// Parabola Lab · main.js
import { initBox } from "../../kit/box.js";
import { sound, haptic } from "../../kit/kit.js";
import STRINGS from "./strings.js";
import { facts, fromVertex, fromRoots, value, standard, vertexForm, factored, target, same } from "./model.js";

const num = (id, group, show, o = {}) => ({ id, type: "slider", label: `p.${id}`, min: -6, max: 6, step: 0.25, decimals: 2, default: 0, group, showWhen: show, ...o });
const is = (f) => (s) => s.form === f;
const schema = [
  { id: "form", type: "seg", label: "p.form", options: ["std", "ver", "fac"].map((v) => ({ v, label: `f.${v}` })), default: "std" },
  { id: "a", type: "slider", label: "p.a", min: -3, max: 3, step: 0.25, decimals: 2, default: 1 },
  num("b", undefined, is("std"), { min: -12, max: 12, default: -2 }),
  num("c", undefined, is("std"), { min: -9, max: 9, default: -3 }),
  num("h", undefined, is("ver")),
  num("k", undefined, is("ver"), { min: -9, max: 9 }),
  num("r1", undefined, is("fac")),
  num("r2", undefined, is("fac")),
  { id: "roots", type: "toggle", label: "lg.roots", default: true },
  { id: "axis", type: "toggle", label: "lg.axis", default: true },
  { id: "focus", type: "toggle", label: "lg.focus", default: false },
  { id: "game", type: "seg", label: "p.game", options: ["off", "see", "read"].map((v) => ({ v, label: `m.${v}` })), default: "off" },
  { id: "level", type: "seg", label: "p.level", options: [0, 1, 2].map((v) => ({ v, label: `l.${v}` })), default: 0, showWhen: (s) => s.game !== "off" },
];
let goal = null,
  streak = 0,
  px = 2.5, // x of the point that shows the property of the focus
  won = 0;
const half = (v) => Math.round(v * 2) / 2,
  quarter = (v) => Math.round(v * 4) / 4;
const $ = (id) => document.getElementById(id);

// puts a, b, c in the state, and the numbers of the other two forms with them
function put(S, p) {
  Object.assign(S, p);
  const { h, k, roots } = facts(S);
  Object.assign(S, { h, k, r1: roots[0] ?? h, r2: roots.at(-1) ?? h });
}
function deal(box) {
  const old = goal;
  do goal = target(box.S.level);
  while ((old && same(old, goal)) || same(goal, box.S));
  won = 0;
  box.sync();
  box.redraw();
}
function check(box) {
  if (!goal || won || !same(box.S, goal)) return;
  won = 1;
  streak++;
  sound("done");
  haptic("on");
  setTimeout(() => goal && deal(box), 1300);
}

initBox({
  slug: "parabola-lab",
  name: "Parabola Lab",
  strings: STRINGS,
  schema,
  plane: { x0: -7, x1: 7, y0: -6, y1: 7 },
  init(box) {
    $("newBtn").addEventListener("click", () => {
      if (!won) streak = 0;
      deal(box);
    });
  },
  change(id, box) {
    const { S } = box;
    if (!S.a) S.a = 0.25; // flat: not a parabola any more
    if (id === "h" || id === "k" || (id === "a" && S.form === "ver")) put(S, fromVertex(S.a, S.h, S.k));
    else if (id === "r1" || id === "r2" || (id === "a" && S.form === "fac")) {
      const { r1, r2 } = S;
      put(S, fromRoots(S.a, r1, r2));
      Object.assign(S, { r1, r2 });
    } else if (id === null || ["a", "b", "c", "form"].includes(id)) put(S, { a: S.a, b: S.b, c: S.c });
    if (id === "game" || id === "level" || id === null) {
      streak = 0;
      goal = null;
      if (S.game !== "off") deal(box);
    }
    check(box);
  },
  handles({ S }) {
    const { h, k, roots } = facts(S);
    const out = [{ id: "v", x: h, y: k, r: 9 }, { id: "a", x: h + 1, y: k + S.a, r: 7 }];
    if (S.roots) roots.forEach((r, i) => Math.abs(r - h) > 0.05 && out.push({ id: `r${i}`, x: r, y: 0, r: 7 }));
    if (S.focus) out.push({ id: "p", x: px, y: value(S, px), r: 7 });
    return out;
  },
  move(id, x, y, box) {
    const { S } = box,
      { h, k, roots } = facts(S);
    if (id === "v") put(S, fromVertex(S.a, Math.max(-6, Math.min(6, half(x))), Math.max(-9, Math.min(9, half(y)))));
    else if (id === "a") {
      const a = Math.max(-3, Math.min(3, quarter(y - k)));
      if (a) put(S, fromVertex(a, h, k));
    } else if (id === "p") px = x;
    else {
      const other = roots[id === "r0" ? 1 : 0],
        r = Math.max(-6, Math.min(6, half(x)));
      if (r === other || (id === "r0") !== r < other) return;
      put(S, fromRoots(S.a, r, other));
    }
    if (id !== "p") box.changed("a_");
  },
  sync({ S, fmtNum, t }) {
    const n = (v) => fmtNum(v, 3).replace(/([.,]\d*?)0+$/, "$1").replace(/[.,]$/, "");
    const secret = S.game === "read";
    $("game").hidden = S.game === "off";
    $("newBtn").hidden = S.game === "off";
    $("ask").textContent = S.game === "read" ? t("g.read") : t("g.see");
    $("target").textContent = goal && secret ? `y = ${[standard, vertexForm][goal.b % 2 ? 0 : 1](goal, n)}` : "";
    for (const [f, write] of [["std", standard], ["ver", vertexForm], ["fac", factored]]) {
      const el = $(`eq-${f}`);
      el.classList.toggle("on", S.form === f);
      const w = write(S, n);
      el.textContent = secret && !won ? "y = ?" : w ? `y = ${w}` : t("f.none");
    }
  },
  readout({ S, t, fmtNum }) {
    const { h, k, delta, focus } = facts(S);
    if (S.game !== "off") return [[t("g.streak"), streak], ...(won ? [["", t("g.yes"), "full"]] : [])];
    return [
      [t("r.vertex"), `(${fmtNum(h, 2)}; ${fmtNum(k, 2)})`],
      ["Δ", fmtNum(delta, 2)],
      ...(S.focus ? [[t("r.dist"), fmtNum(Math.hypot(px - focus[0], value(S, px) - focus[1]), 2)]] : []),
    ];
  },
  draw(g, { S, hot, fmtNum }) {
    const { h, k, roots, focus, directrix } = facts(S);
    g.grid({ dx: 1, dy: 1 });
    if (goal && S.game === "see") g.curve((x) => value(goal, x), { color: "force", width: 7, alpha: 0.45 });
    if (S.axis) g.line([[h, g.y0], [h, g.y1]], { color: "muted", dash: [6, 5], width: 1.5 });
    if (S.focus) {
      const y = value(S, px);
      g.line([[g.x0, directrix], [g.x1, directrix]], { color: "ep", width: 2.5 });
      g.line([focus, [px, y]], { color: "ek", width: 2.5 });
      g.line([[px, y], [px, directrix]], { color: "ek", width: 2.5 });
      g.dot(...focus, { r: 6, fill: "ep" });
      g.text("F", ...focus, { dx: 10, dy: 4, size: 14 });
      g.dot(px, y, { r: 7, fill: "ek" });
    }
    g.curve((x) => value(S, x), { color: won ? "vel" : "accent", width: 4 });
    if (S.roots) for (const r of roots) g.dot(r, 0, { r: 7, fill: "surface" });
    g.dot(h + 1, k + S.a, { r: hot === "a" ? 9 : 7, fill: "tile2" });
    g.dot(h, k, { r: hot === "v" ? 11 : 9, fill: "accent" });
    // from the vertex, one step across and a steps up
    g.line([[h, k], [h + 1, k], [h + 1, k + S.a]], { color: "ink", width: 1.5, dash: [3, 3] });
    if (S.game === "off") g.text(`a = ${fmtNum(S.a, 2)}`, h + 1, k + S.a / 2, { dx: 8, dy: 4, size: 12 });
  },
});
