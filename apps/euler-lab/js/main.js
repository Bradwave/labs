// Euler Lab · main.js
import { initBox } from "../../kit/box.js";
import STRINGS from "./strings.js";
import { exp, series, limit, gap } from "./model.js";

const PI = Math.PI;
const MOST = 40; // steps, as in the slider
const errors = (z) => [series, limit].map((way) => Array.from({ length: MOST }, (_, i) => gap(exp(z), way(z, i + 1).at(-1))));
const schema = [
  { id: "way", type: "seg", label: "p.way", options: ["ser", "lim"].map((v) => ({ v, label: `w.${v}` })), default: "ser" },
  { id: "z", type: "formula", parts: () => ["z = ", { id: "x" }, { id: "y", sign: true }, " i"] },
  {
    id: "sum", type: "formula",
    parts: (s) =>
      s.way === "ser"
        ? ["e", { sup: ["z"] }, " ≈ 1 + z + … + ", { frac: [["z", { sup: [{ id: "n" }] }], [{ id: "n" }, "!"]] }]
        : ["e", { sup: ["z"] }, " ≈ ( 1 + ", { frac: [["z"], [{ id: "n" }]] }, " )", { sup: [{ id: "n" }] }],
  },
  { id: "y", within: "z", type: "slider", label: "p.y", min: -7, max: 7, step: 0.01, decimals: 2, default: 2.2 },
  { id: "x", within: "z", type: "slider", label: "p.x", min: -2, max: 1.5, step: 0.01, decimals: 2, default: 0 },
  { id: "n", type: "stepper", label: "p.n", min: 1, max: 40, step: 1, decimals: 0, default: 8 },
  { id: "circle", type: "toggle", label: "lg.circle", default: true },
  { id: "parts", type: "toggle", label: "lg.parts", default: true },
  { id: "tri", type: "toggle", label: "lg.tri", default: true },
];

initBox({
  slug: "euler-lab",
  name: "Euler Lab",
  strings: STRINGS,
  schema,
  playing: true,
  plane: { x0: -2.6, x1: 2.6, y0: -2.2, y1: 2.6 },
  home: ({ S }) => {
    const r = Math.max(1, Math.exp(S.x)) * 1.9;
    return { x0: -r, x1: r, y0: -r, y1: r };
  },
  step(dt, box) {
    let y = box.S.y + dt * 0.6;
    if (y > 2 * PI) y -= 2 * PI;
    box.S.y = y;
    box.sync();
  },
  handles: ({ S }) => {
    const [x, y] = exp([S.x, S.y]);
    return [{ id: "z", x, y, r: 10 }];
  },
  // the point e^z is dragged around: the angle follows, the distance only when it is not 1
  move(id, x, y, box) {
    box.play(false);
    const { S } = box;
    const a = Math.atan2(y, x),
      was = Math.atan2(Math.sin(S.y), Math.cos(S.y));
    let d = a - was;
    if (d > PI) d -= 2 * PI;
    if (d < -PI) d += 2 * PI;
    S.y = Math.max(-7, Math.min(7, S.y + d));
    const r = Math.log(Math.max(0.05, Math.hypot(x, y)));
    S.x = Math.abs(r) < 0.06 ? 0 : Math.max(-2, Math.min(1.5, r));
    box.sync();
  },
  sync({ S, fmtNum, getLang }) {
    const [a, b] = errors([S.x, S.y]),
      f = (v) => (v < 5e-13 ? "0" : v < 1e-3 ? v.toExponential(0).replace("e-", "·10⁻").replace(/\d+$/, (n) => n.replace(/\d/g, (d) => "⁰¹²³⁴⁵⁶⁷⁸⁹"[d])) : fmtNum(v, 3));
    document.getElementById("rows").innerHTML = [1, 2, 3, 5, 8, 12, 20, 40].map((n) => `<tr${n === S.n ? ' class="cur"' : ""}><td>${n}</td><td>${f(a[n - 1])}</td><td>${f(b[n - 1])}</td></tr>`).join("");
  },
  charts: {
    // how far the sum and the product are from e^z after n steps; a press chooses n
    err: {
      range: ({ t }) => ({ x0: 0, x1: MOST + 1, y0: -8, y1: 3, logY: true, dx: 10, labelX: "n", labelY: t("c.err") }),
      draw(f, { S }) {
        const [a, b] = errors([S.x, S.y]).map((list) => list.map((e, i) => [i + 1, Math.log10(Math.max(e, 1e-14))]));
        f.line([[S.n, f.y0], [S.n, f.y1]], { color: "muted", width: 1.5 });
        f.line(b, { color: "force", width: 3 });
        f.line(a, { color: "accent", width: 3 });
        for (const [list, color] of [[b, "force"], [a, "accent"]]) f.dot(S.n, list[S.n - 1][1], { r: 5, fill: color });
      },
      pick(x, y, box) {
        const n = Math.max(1, Math.min(MOST, Math.round(x)));
        if (n === box.S.n) return;
        box.S.n = n;
        box.changed("n");
      },
    },
    // the two coordinates of e^{iy} as y grows; a press moves y
    waves: {
      range: () => ({ x0: -7, x1: 7, y0: -1.15, y1: 1.15, dy: 0.5, labelX: "y" }),
      draw(f, { S }) {
        f.line([[-7, 0], [7, 0]], { width: 1.2 });
        for (const k of [-2, -1, 1, 2]) {
          f.line([[k * PI, -1.15], [k * PI, 1.15]], { color: "muted", width: 1, dash: [4, 4] });
          f.text(`${k === 1 ? "" : k === -1 ? "−" : String(k).replace("-", "−")}π`, k * PI, 1.15, { dx: 4, dy: 12, size: 11, color: "muted" });
        }
        f.curve(Math.cos, { color: "pos", width: 3 });
        f.curve(Math.sin, { color: "force", width: 3 });
        f.line([[S.y, -1.15], [S.y, 1.15]], { color: "ek", width: 2 });
        f.dot(S.y, Math.cos(S.y), { r: 5, fill: "pos" });
        f.dot(S.y, Math.sin(S.y), { r: 5, fill: "force" });
      },
      pick(x, y, box) {
        box.play(false);
        box.S.y = Math.max(-7, Math.min(7, +x.toFixed(2)));
        box.changed("y");
      },
    },
  },
  readout({ S, fmtNum, t }) {
    const z = [S.x, S.y],
      e = exp(z),
      p = S.way === "ser" ? series(z, S.n).at(-1) : limit(z, S.n).at(-1);
    const c = ([a, b]) => `${fmtNum(a, 3)} ${b < 0 ? "−" : "+"} ${fmtNum(Math.abs(b), 3)}i`;
    return [["z", `${S.x ? fmtNum(S.x, 2) + " + " : ""}${fmtNum(S.y / PI, 2)}πi`], ["e^z".replace("^z", "ᶻ"), c(e)], [t(`r.${S.way}`), c(p)], [t("r.err"), fmtNum(gap(e, p), 4)]];
  },
  draw(g, { S, hot }) {
    const z = [S.x, S.y],
      e = exp(z);
    g.grid({ n: 6 });
    if (S.circle) g.circle(0, 0, Math.exp(S.x), { color: "muted", width: 2, dash: S.x ? [6, 5] : [] });
    // the angle y as an arc, wound more than once if need be
    const arc = [];
    for (let i = 0; i <= 120; i++) {
      const a = (S.y * i) / 120,
        r = 0.22 + 0.012 * Math.abs(a);
      arc.push([r * Math.cos(a), r * Math.sin(a)]);
    }
    g.line(arc, { color: "ek", width: 3 });
    if (S.parts) {
      g.line([e, [e[0], 0]], { color: "force", width: 4 });
      g.line([[0, 0], [e[0], 0]], { color: "pos", width: 5 });
      g.text(S.x ? "Re" : "cos y", e[0] / 2, 0, { dy: e[1] < 0 ? -8 : 18, align: "center", color: "pos", size: 13 });
      g.text(S.x ? "Im" : "sin y", e[0], e[1] / 2, { dx: e[0] < 0 ? -8 : 8, align: e[0] < 0 ? "right" : "left", color: "force", size: 13 });
    }
    g.line([[0, 0], e], { color: "ink", width: 2 });
    if (S.way === "ser") {
      const p = series(z, S.n);
      for (let k = 1; k < p.length; k++) if (gap(p[k], p[k - 1]) * g.sx > 1) g.arrow(...p[k - 1], ...p[k], { color: k % 2 ? "accent" : "vel", width: 3 });
      const names = ["1", "z", "z²/2!", "z³/3!", "z⁴/4!", "z⁵/5!"];
      names.slice(0, S.n).forEach((s, k) => {
        if (gap(p[k], p[k + 1]) * g.sx > 34) g.text(s, (p[k][0] + p[k + 1][0]) / 2, (p[k][1] + p[k + 1][1]) / 2, { dx: 8, dy: -6, size: 13 });
      });
      g.dot(...p.at(-1), { r: 5, fill: "surface" });
    } else {
      const p = limit(z, S.n);
      if (S.tri) for (let k = 0; k < p.length - 1; k++) g.line([[0, 0], p[k], p[k + 1]], { color: "accent", width: 1, close: true, fill: "accent", alpha: k % 2 ? 0.14 : 0.26 });
      g.line(p, { color: "accent", width: 3 });
      if (S.n < 31) p.forEach((q, k) => k && g.dot(...q, { r: 4, fill: "surface", width: 1.5 }));
      g.dot(1, 0, { r: 4, fill: "ink" });
    }
    g.dot(...e, { r: hot ? 11 : 9, fill: "tile2" });
    g.text("eᶻ", ...e, { dx: 13, dy: -10, size: 15 });
  },
});
