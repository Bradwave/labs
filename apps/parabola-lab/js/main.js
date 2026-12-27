// Parabola Lab · main.js
import { initBox } from "../../kit/box.js";
import { sound, haptic, store, fmtNum, t } from "../../kit/kit.js";
import STRINGS from "./strings.js";
import { facts, fromVertex, fromRoots, value, standard, vertexForm, factored, target, same, against, where, writeWhere } from "./model.js";

const num = (id, within, o = {}) => ({ id, within, type: "slider", label: `p.${id}`, min: -6, max: 6, step: 0.25, fmt: short, decimals: 2, default: 0, ...o });
// numbers without useless zeros
const short = (v) => fmtNum(v, 3).replace(/([.,]\d*?)0+$/, "$1").replace(/[.,]$/, "");
const hidden = (s) => s.game === "read" && !won;
// the same parabola written in three ways, all alive: the form whose number you move is the one that holds still the others
const FORMS = {
  std: () => ["y = ", { id: "a" }, "x² ", { id: "b", sign: true }, "x ", { id: "c", sign: true }],
  ver: () => ["y = ", { id: "a" }, "(x ", { id: "h", neg: true }, ")² ", { id: "k", sign: true }],
  fac: (s) => (facts(s).roots.length ? ["y = ", { id: "a" }, "(x ", { id: "r1", neg: true }, ")(x ", { id: "r2", neg: true }, ")"] : [{ text: t("f.none"), dim: true }]),
};
const schema = [
  ...Object.entries(FORMS).map(([f, parts]) => ({ id: f, type: "formula", label: `f.${f}`, parts: (s) => (hidden(s) ? [{ text: "y = ?", dim: true }] : parts(s)) })),
  { id: "form", within: "std", type: "seg", label: "p.form", options: ["std", "ver", "fac"].map((v) => ({ v, label: `f.${v}` })), default: "std" },
  { id: "a", within: "std", type: "slider", label: "p.a", min: -3, max: 3, step: 0.25, fmt: short, decimals: 2, default: 1 },
  num("b", "std", { min: -12, max: 12, default: -2 }),
  num("c", "std", { min: -9, max: 9, default: -3 }),
  num("h", "ver"),
  num("k", "ver", { min: -9, max: 9 }),
  num("r1", "fac"),
  num("r2", "fac"),
  { id: "roots", type: "toggle", label: "lg.roots", default: true },
  { id: "axis", type: "toggle", label: "lg.axis", default: true },
  { id: "focus", type: "toggle", label: "lg.focus", default: false },
  { id: "line", type: "toggle", label: "lg.line", default: false },
  { id: "eqline", type: "formula", group: "line", showWhen: (s) => s.line, parts: () => ["y = ", { id: "m", color: "pos" }, "x ", { id: "q", sign: true, color: "pos" }] },
  num("m", "eqline", { min: -6, max: 6, default: 1 }),
  num("q", "eqline", { min: -9, max: 9, step: 0.5, default: 0 }),
  { id: "ineq", type: "seg", label: "p.ineq", options: ["off", "gt", "lt"].map((v) => ({ v, label: `i.${v}` })), default: "off", group: "line" },
  { id: "game", type: "seg", label: "p.game", options: ["off", "see", "read"].map((v) => ({ v, label: `m.${v}` })), default: "off" },
  { id: "level", type: "seg", label: "p.level", options: [0, 1, 2].map((v) => ({ v, label: `l.${v}` })), default: 0, showWhen: (s) => s.game !== "off" },
];
let goal = null,
  streak = 0,
  record = [0, 0, 0], // the best streak of each level, on this device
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
let nextDeal = 0;
function deal(box) {
  clearTimeout(nextDeal);
  nextDeal = 0;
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
  if (streak > record[box.S.level]) {
    record[box.S.level] = streak;
    store.setJSON("record", record);
  }
  sound("done");
  haptic("on");
  clearTimeout(nextDeal);
  nextDeal = setTimeout(() => goal && deal(box), 1300);
}

initBox({
  slug: "parabola-lab",
  name: "Parabola Lab",
  strings: STRINGS,
  schema,
  plane: { x0: -7, x1: 7, y0: -6, y1: 7, min: 0.15, max: 20 },
  init(box) {
    const old = store.getJSON("record", []);
    record = record.map((_, i) => +old[i] || 0);
    $("newBtn").addEventListener("click", () => {
      if (!won) streak = 0;
      deal(box);
    });
  },
  change(id, box, from) {
    const { S } = box;
    if (from in FORMS) S.form = from;
    if (!S.a) S.a = 0.25; // flat: not a parabola any more
    if (id === "h" || id === "k" || (id === "a" && S.form === "ver")) put(S, fromVertex(S.a, S.h, S.k));
    else if (id === "r1" || id === "r2" || (id === "a" && S.form === "fac")) {
      const { r1, r2 } = S;
      put(S, fromRoots(S.a, r1, r2));
      Object.assign(S, { r1, r2 });
    } else if (id === null || ["a", "b", "c", "form"].includes(id)) put(S, { a: S.a, b: S.b, c: S.c });
    if (id === "game" || id === "level" || id === null) {
      clearTimeout(nextDeal);
      nextDeal = 0;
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
    if (S.line && S.game === "off") out.push({ id: "lq", x: 0, y: S.q, r: 7 }, { id: "lm", x: 3, y: S.q + 3 * S.m, r: 7 });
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
    else if (id === "lq") S.q = Math.max(-9, Math.min(9, half(y)));
    else if (id === "lm") S.m = Math.max(-6, Math.min(6, quarter((y - S.q) / 3)));
    else {
      const other = roots[id === "r0" ? 1 : 0],
        r = Math.max(-6, Math.min(6, half(x)));
      if (r === other || (id === "r0") !== r < other) return;
      put(S, fromRoots(S.a, r, other));
    }
    if (id === "lq" || id === "lm") box.changed("m");
    else if (id !== "p") box.changed("a_");
  },
  sync({ S, fmtNum, t }) {
    const n = (v) => fmtNum(v, 3).replace(/([.,]\d*?)0+$/, "$1").replace(/[.,]$/, "");
    const secret = S.game === "read";
    for (const f of Object.keys(FORMS)) document.querySelector(`[data-ctl-id="${f}"]`).classList.toggle("on", S.form === f);
    $("game").hidden = S.game === "off";
    $("newBtn").hidden = S.game === "off";
    $("ask").textContent = S.game === "read" ? t("g.read") : t("g.see");
    $("target").textContent = goal && secret ? `y = ${[standard, vertexForm][goal.b % 2 ? 0 : 1](goal, n)}` : "";
    $("lines").hidden = S.game !== "off";
    $("solved").textContent = S.game === "off" ? answer(S, n, t) : "";
  },
  readout({ S, t, fmtNum }) {
    const { h, k, delta, focus } = facts(S);
    if (S.game !== "off") return [[t("g.streak"), streak], [t("g.record"), record[S.level]], ...(won ? [["", t("g.yes"), "full"]] : [])];
    return [
      [t("r.vertex"), `(${fmtNum(h, 2)}; ${fmtNum(k, 2)})`],
      ["Δ", fmtNum(delta, 2)],
      ...(S.line ? [[t("r.dline"), fmtNum(against(S, S.m, S.q).delta, 2)]] : []),
      ...(S.focus ? [[t("r.dist"), fmtNum(Math.hypot(px - focus[0], value(S, px) - focus[1]), 2)]] : []),
    ];
  },
  draw(g, { S, hot, fmtNum }) {
    const { h, k, roots, focus, directrix } = facts(S);
    g.grid({ dx: g.sx < 14 ? undefined : 1, dy: g.sy < 14 ? undefined : 1 });
    if (goal && S.game === "see") drawParabola(g, goal, { color: "force", width: 7, alpha: 0.45 });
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
    const free = S.game === "off",
      [m, q] = S.line ? [S.m, S.q] : [0, 0],
      r = (x) => m * x + q;
    if (free && S.ineq !== "off") {
      // the strip between the two curves where the answer is yes, and the answer itself on the x axis
      const { ctx } = g;
      for (const [from, to] of where(S, m, q, S.ineq === "gt" ? 1 : -1)) {
        const u = Math.max(from, g.x0),
          v = Math.min(to, g.x1);
        if (v <= u) continue;
        const cx = (u + v) / 2,
          cy = S.a * u * v + S.b * cx + S.c;
        ctx.save();
        ctx.globalAlpha = 0.22;
        ctx.fillStyle = g.color("vel");
        ctx.beginPath();
        ctx.moveTo(g.X(u), g.Y(value(S, u)));
        ctx.quadraticCurveTo(g.X(cx), g.Y(cy), g.X(v), g.Y(value(S, v)));
        ctx.lineTo(g.X(v), g.Y(r(v)));
        ctx.lineTo(g.X(u), g.Y(r(u)));
        ctx.closePath();
        ctx.fill();
        ctx.restore();
        g.line([[u, 0], [v, 0]], { color: "vel", width: 7 });
        for (const e of [from, to]) if (Number.isFinite(e)) g.dot(e, 0, { r: 6, fill: "surface", stroke: "vel", width: 2.5 });
      }
    }
    if (free && S.line) g.line([[g.x0, r(g.x0)], [g.x1, r(g.x1)]], { color: "pos", width: 3 });
    drawParabola(g, S, { color: won ? "vel" : "accent", width: 4 });
    if (S.roots) for (const r of roots) g.dot(r, 0, { r: 7, fill: "surface" });
    if (free && S.line) {
      for (const x of against(S, S.m, S.q).roots) {
        if (S.ineq !== "off") g.line([[x, 0], [x, r(x)]], { color: "vel", width: 1.5, dash: [4, 4] });
        g.dot(x, r(x), { r: 7, fill: "ek" });
      }
      g.dot(0, S.q, { r: 7, fill: "pos" });
      g.dot(3, r(3), { r: 7, fill: "pos" });
    }
    g.dot(h + 1, k + S.a, { r: hot === "a" ? 9 : 7, fill: "tile2" });
    g.dot(h, k, { r: hot === "v" ? 11 : 9, fill: "accent" });
    // from the vertex, one step across and a steps up
    g.line([[h, k], [h + 1, k], [h + 1, k + S.a]], { color: "ink", width: 1.5, dash: [3, 3] });
    if (S.game === "off") g.text(`a = ${fmtNum(S.a, 2)}`, h + 1, k + S.a / 2, { dx: 8, dy: 4, size: 12 });
  },
});

// Exact parabola y = ax² + bx + c as one quadratic Bézier per visible branch, clamped analytically to visible y bounds
function drawParabola(g, p, { color = "accent", width = 4, alpha = 1 } = {}) {
  const { a, b, c } = p,
    h = -b / (2 * a),
    k = c - (b * b) / (4 * a),
    pad = Math.max(0.5, (g.y1 - g.y0) * 0.15),
    yLo = g.y0 - pad,
    yHi = g.y1 + pad;
  let spans;
  if (a > 0) {
    if (k > yHi) return;
    const dOut = Math.sqrt(Math.max(0, (yHi - k) / a));
    if (k >= yLo) spans = [[Math.max(g.x0, h - dOut), Math.min(g.x1, h + dOut)]];
    else {
      const dIn = Math.sqrt((yLo - k) / a);
      spans = [[Math.max(g.x0, h - dOut), Math.min(g.x1, h - dIn)], [Math.max(g.x0, h + dIn), Math.min(g.x1, h + dOut)]];
    }
  } else {
    if (k < yLo) return;
    const dOut = Math.sqrt(Math.max(0, (k - yLo) / -a));
    if (k <= yHi) spans = [[Math.max(g.x0, h - dOut), Math.min(g.x1, h + dOut)]];
    else {
      const dIn = Math.sqrt((k - yHi) / -a);
      spans = [[Math.max(g.x0, h - dOut), Math.min(g.x1, h - dIn)], [Math.max(g.x0, h + dIn), Math.min(g.x1, h + dOut)]];
    }
  }
  const { ctx } = g;
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.strokeStyle = g.color(color);
  ctx.lineWidth = width;
  ctx.lineJoin = "round";
  ctx.beginPath();
  let any = false;
  for (const [u, v] of spans) {
    if (!(v > u)) continue;
    const cx = (u + v) / 2,
      cy = a * u * v + b * cx + c;
    ctx.moveTo(g.X(u), g.Y(value(p, u)));
    ctx.quadraticCurveTo(g.X(cx), g.Y(cy), g.X(v), g.Y(value(p, v)));
    any = true;
  }
  if (any) ctx.stroke();
  ctx.restore();
}

// what the line and the parabola have in common, in words and numbers
function answer(S, n, t) {
  const [m, q] = S.line ? [S.m, S.q] : [0, 0],
    d = against(S, m, q),
    neg = (v) => (v < 0 ? "−" : "") + n(Math.abs(v)),
    pts = d.roots.map((x) => `(${neg(x)}; ${neg(m * x + q)})`).join(", ");
  const out = [];
  if (S.line) out.push(t(["ln.none", "ln.one", "ln.two"][d.roots.length], { p: pts }));
  if (S.ineq !== "off") {
    const right = S.line ? [m ? `${Math.abs(m) === 1 ? (m < 0 ? "−" : "") : neg(m)}x` : "", q || !m ? (m ? (q < 0 ? " − " : " + ") + n(Math.abs(q)) : neg(q)) : ""].join("") : "0";
    out.push(`${standard(S, n)} ${S.ineq === "gt" ? ">" : "<"} ${right}:  ${writeWhere(where(S, m, q, S.ineq === "gt" ? 1 : -1), n, t("i.all"), t("i.none"))}`);
  }
  return out.join("\n");
}
