// Lattice Lab · main.js
import { initBox } from "../../kit/box.js";
import STRINGS from "./strings.js";
import { euclid, solve, solutionsIn, equation } from "./model.js";

const schema = [
  { id: "a", type: "slider", label: "a", min: -20, max: 20, step: 1, decimals: 0, default: 3 },
  { id: "b", type: "slider", label: "b", min: -20, max: 20, step: 1, decimals: 0, default: 5 },
  { id: "c", type: "slider", label: "c", min: -60, max: 60, step: 1, decimals: 0, default: 7 },
  { id: "all", type: "toggle", label: "lg.all", default: false },
  { id: "step", type: "toggle", label: "lg.step", default: true },
  { id: "names", type: "toggle", label: "lg.names", default: true },
];
let sol = solve(3, 5, 7),
  over = null;
const pt = ([x, y]) => `(${String(x).replace("-", "−")}, ${String(y).replace("-", "−")})`;

initBox({
  slug: "lattice-lab",
  name: "Lattice Lab",
  strings: STRINGS,
  schema,
  plane: { x0: -10.5, x1: 10.5, y0: -8, y1: 8, min: 0.2, max: 8 },
  change: (id, { S }) => (sol = solve(S.a, S.b, S.c)),
  sync({ S, t }) {
    const { gcd, rows } = euclid(S.a, S.b);
    document.getElementById("eq").textContent = equation(S.a, S.b, S.c);
    document.getElementById("euclid").innerHTML = rows.map((r) => `<li>${r.a} = ${r.q} · ${r.b} + <b${r.r ? "" : ' class="zero"'}>${r.r}</b></li>`).join("") || `<li>${t("eu.zero")}</li>`;
    document.getElementById("verdict").textContent =
      sol.kind === "all" ? t("vd.all") : sol.kind === "none" ? t(sol.g ? "vd.none" : "vd.never", { g: gcd, c: S.c }) : t("vd.line", { g: gcd, c: S.c, p: pt(sol.p), v: pt(sol.v) });
  },
  // a tap on a point of the lattice makes the line pass through it
  tap(x, y, box) {
    const c = box.S.a * Math.round(x) + box.S.b * Math.round(y);
    if (Math.abs(c) > 60) return;
    box.S.c = c;
    box.changed("c");
  },
  hover(x, y, box) {
    const p = x == null ? null : [Math.round(x), Math.round(y)],
      q = p && Math.hypot(x - p[0], y - p[1]) < 0.35 ? p : null;
    if (String(q) !== String(over)) {
      over = q;
      box.redraw();
    }
  },
  readout: ({ S, t }) => [
    ["", equation(S.a, S.b, S.c), "full"],
    ["gcd".replace("gcd", t("r.gcd")), sol.g],
    ...(over ? [[pt(over), `${S.a * over[0] + S.b * over[1]}`.replace("-", "−")]] : []),
  ],
  draw(g, { S, C }) {
    const { ctx } = g,
      { a, b, c } = S;
    g.grid({ dx: 1, dy: 1 });
    const along = (k, o) => {
      // the line a x + b y = k across the whole view
      if (b) g.line([[g.x0, (k - a * g.x0) / b], [g.x1, (k - a * g.x1) / b]], o);
      else if (a) g.line([[k / a, g.y0], [k / a, g.y1]], o);
    };
    if (S.all && (a || b)) {
      const corner = [a * g.x0 + b * g.y0, a * g.x0 + b * g.y1, a * g.x1 + b * g.y0, a * g.x1 + b * g.y1],
        n0 = Math.ceil(Math.min(...corner) / sol.g),
        n1 = Math.floor(Math.max(...corner) / sol.g);
      if (n1 - n0 < 600) for (let k = n0; k <= n1; k++) along(k * sol.g, { color: "ink", width: 1, alpha: 0.28 });
    }
    ctx.fillStyle = C.muted;
    const x0 = Math.ceil(g.x0), x1 = Math.floor(g.x1), y0 = Math.ceil(g.y0), y1 = Math.floor(g.y1), r = Math.min(3, g.sx * 0.12);
    for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) ctx.fillRect(g.X(x) - r / 2, g.Y(y) - r / 2, r, r);
    along(c, { color: "accent", width: 3 });
    const pts = solutionsIn(sol, g);
    if (S.step && sol.kind === "line") g.arrow(...sol.p, sol.p[0] + sol.v[0], sol.p[1] + sol.v[1], { color: "ek", width: 3 });
    for (const [x, y, k] of pts) g.dot(x, y, { r: k ? 6 : 8, fill: k ? "accent" : "tile2" });
    if (S.names && g.sx > 18) for (const [x, y] of pts) if (pts.length < 24) g.text(pt([x, y]), x, y, { dx: 9, dy: -9, size: 11 });
    if (over) g.circle(...over, 9 / g.sx, { color: "ink", width: 2 });
  },
});
