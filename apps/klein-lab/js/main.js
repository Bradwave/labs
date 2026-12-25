// Klein Lab · main.js
import { initBox } from "../../kit/box.js";
import { compile, EXPR_STRINGS } from "../../kit/expr.js";
import STRINGS from "./strings.js";
import { NUMBERS, quotients, threads, corners, between, show, denominators, surely } from "./model.js";

const schema = [
  { id: "num", type: "select", label: "p.num", options: [...Object.keys(NUMBERS), "own"].map((v) => ({ v, label: `n.${v}` })), default: "phi" },
  { id: "k", type: "stepper", label: "p.k", min: 1, max: 9, step: 1, decimals: 0, default: 4 },
  { id: "view", type: "seg", label: "p.view", options: [{ v: "grid", label: "v.grid" }, { v: "gap", label: "v.gap" }], default: "grid" },
  { id: "nails", type: "toggle", label: "lg.nails", default: true },
  { id: "mids", type: "toggle", label: "lg.mids", default: true },
  { id: "names", type: "toggle", label: "lg.names", default: true },
];
const START = "√7";
let own = START, // the number typed, as it was written
  bad = null, // what is wrong with it: a key of the strings
  mine = Math.sqrt(7);
function read(text) {
  own = text;
  try {
    const e = compile(text, []),
      v = e.f({});
    if (e.names.length || !Number.isFinite(v)) bad = "x.num";
    else if (v < 0.02 || v > 50) bad = "x.far";
    else [bad, mine] = [null, v];
  } catch (e) {
    bad = `ex.${e.code}`;
  }
}
const TOP = 200; // denominators in the chart
let al = NUMBERS.phi,
  cf = [],
  all = [];
const last = () => corners(cf).at(-1);

initBox({
  slug: "klein-lab",
  name: "Klein Lab",
  strings: { it: { ...EXPR_STRINGS.it, ...STRINGS.it }, en: { ...EXPR_STRINGS.en, ...STRINGS.en } },
  extra: { x: { get: () => (own === START ? "" : own), set: (s) => read(s || START) } },
  schema,
  plane: { x0: -0.6, x1: 10, y0: -0.6, y1: 9, min: 0.3, max: 40 },
  // the home view holds the corners up to the chosen one; seen as gaps, the line is the horizontal axis
  home({ S }) {
    const [q, p] = last();
    if (S.view === "gap") return { x0: -q * 0.06, x1: Math.max(2, q) * 1.12, y0: -1.1, y1: Math.max(1.1, 1.1 * Math.min(1.5, al)), equal: false };
    const w = Math.max(3, q),
      h = Math.max(3, p);
    return { x0: -w * 0.07, x1: w * 1.1, y0: -h * 0.06, y1: h * 1.1, equal: true };
  },
  init(box) {
    document.getElementById("own").addEventListener("input", (e) => {
      read(e.target.value);
      box.S.num = "own";
      box.changed("x");
    });
  },
  change(id, box) {
    const { S } = box;
    al = S.num === "own" ? mine : NUMBERS[S.num];
    all = quotients(al, 10);
    cf = all.slice(0, S.k);
    if (["num", "k", "view", "x"].includes(id)) box.fit();
  },
  sync({ S, t, fmtNum }) {
    const el = document.getElementById("own");
    document.getElementById("ownbox").hidden = S.num !== "own";
    if (document.activeElement !== el && el.value !== own) el.value = own;
    el.toggleAttribute("aria-invalid", !!bad);
    document.getElementById("bad").textContent = bad ? t(bad) : "";
    const v = corners(cf).slice(2);
    document.getElementById("table").innerHTML = v.map(([q, p], i) => `<tr><td>${cf[i]}</td><td><b>${p}/${q}</b></td><td>${fmtNum(p / q - al, 7)}</td><td>${fmtNum(q * q * Math.abs(p / q - al), 3)}</td></tr>`).join("");
  },
  // every denominator up to 200: how far its best fraction is, on logarithmic axes
  charts: {
    all: {
      range({ t }) {
        return { x0: 0, x1: Math.log10(TOP) + 0.05, y0: -7, y1: 0, logX: true, logY: true, labelX: t("c.q"), labelY: t("c.err") };
      },
      draw(f) {
        f.line([[0, -Math.log10(2)], [3, -Math.log10(2) - 6]], { color: "ek", width: 2, dash: [6, 4] });
        const list = denominators(al, TOP).filter((d) => d.err > 1e-12);
        for (const d of list) if (!surely(d)) f.dot(Math.log10(d.q), Math.log10(d.err), { r: 2, fill: "muted", width: 0 });
        for (const d of list)
          if (surely(d)) {
            const [x, y] = [Math.log10(d.q), Math.log10(d.err)];
            f.dot(x, y, { r: 5, fill: "accent", width: 1.5 });
            f.text(`${d.p}/${d.q}`, x, Math.max(y, -6.8), { dx: x > 1.7 ? -9 : 9, dy: 5, align: x > 1.7 ? "right" : "left", size: 11 });
          }
      },
    },
  },
  readout({ S, fmtNum }) {
    const [q, p] = last();
    return [
      ["α", fmtNum(al, 6)],
      ["", show(cf) + (all.length > cf.length ? " …" : ""), "full"],
      [`${p}/${q}`, fmtNum(p / q, 6)],
      ["qα − p", fmtNum(q * al - p, 5)],
    ];
  },
  draw(g, { S, C }) {
    const { ctx } = g,
      gap = S.view === "gap",
      at = ([q, p]) => [q, gap ? p - al * q : p];
    g.grid({ axes: true, labels: true, y: true });
    if (S.nails) {
      ctx.fillStyle = C.muted;
      const x0 = Math.max(0, Math.ceil(g.x0)), x1 = Math.floor(g.x1);
      const skip = Math.max(1, Math.ceil(9 / g.sx));
      for (let q = x0; q <= x1; q += skip) {
        const a = gap ? g.y0 + al * q : g.y0,
          b = gap ? g.y1 + al * q : g.y1,
          s2 = gap ? 1 : skip;
        for (let p = Math.max(0, Math.ceil(a / s2) * s2); p <= b; p += s2) {
          const [x, y] = at([q, p]);
          ctx.fillRect(g.X(x) - 1.5, g.Y(y) - 1.5, 3, 3);
        }
      }
    }
    g.line([at([0, 0]), at([1e4 * last()[0], 1e4 * last()[0] * al])], { color: "ink", width: 2 });
    const { below, above } = threads(cf);
    for (const [pts, color] of [[below, "pos"], [above, "force"]]) g.line(pts.map(at), { color, width: 3.5 });
    if (S.mids) for (const v of between(cf)) g.dot(...at(v), { r: 3.5, fill: "surface", width: 1.5 });
    const v = corners(cf);
    v.forEach((c, i) => {
      const [x, y] = at(c),
        up = i % 2 === 1,
        tip = i === v.length - 1;
      g.dot(x, y, { r: tip ? 8 : 6, fill: tip ? "tile2" : up ? "force" : "pos" });
      const next = v[i + 2] || v[i - 2];
      if (S.names && i > 1 && (tip || i === v.length - 2 || Math.hypot((c[0] - next[0]) * g.sx, (c[1] - next[1]) * (gap ? 0 : g.sy)) > 34))
        g.text(`${c[1]}/${c[0]}`, x, y, { dx: up ? -10 : 10, dy: up ? -10 : 18, align: up ? "right" : "left", size: 12 });
    });
  },
});
