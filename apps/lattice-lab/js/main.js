// Lattice Lab · main.js
import { initBox } from "../../kit/box.js";
import STRINGS from "./strings.js";
import { euclid, solve, solutionsIn, equation, natural, largestImpossible, squares } from "./model.js";

const schema = [
  { id: "eq", type: "formula", parts: () => [{ id: "a" }, "x ", { id: "b", sign: true }, "y = ", { id: "c" }] },
  { id: "a", within: "eq", type: "slider", label: "a", min: -20, max: 20, step: 1, decimals: 0, default: 3 },
  { id: "b", within: "eq", type: "slider", label: "b", min: -20, max: 20, step: 1, decimals: 0, default: 5 },
  { id: "c", within: "eq", type: "slider", label: "c", min: -60, max: 60, step: 1, decimals: 0, default: 7 },
  { id: "all", type: "toggle", label: "lg.all", default: false },
  { id: "step", type: "toggle", label: "lg.step", default: true },
  { id: "pos", type: "toggle", label: "lg.pos", default: false },
  { id: "names", type: "toggle", label: "lg.names", default: true },
];
let sol = solve(3, 5, 7),
  over = null;
const SUMS = 60; // the sums shown in the chart of the coins, like the slider of c
const TONES = ["accent", "tile2", "ek", "vel", "mom", "force", "pos"];
const $ = (id) => document.getElementById(id);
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
    document.getElementById("euclid").innerHTML = rows.map((r) => `<li>${r.a} = ${r.q} · ${r.b} + <b${r.r ? "" : ' class="zero"'}>${r.r}</b></li>`).join("") || `<li>${t("eu.zero")}</li>`;
    document.getElementById("verdict").textContent =
      sol.kind === "all" ? t("vd.all") : sol.kind === "none" ? t(sol.g ? "vd.none" : "vd.never", { g: gcd, c: S.c }) : t("vd.line", { g: gcd, c: S.c, p: pt(sol.p), v: pt(sol.v) });
    // the solutions around the yellow one, those with x, y ≥ 0 in bold
    const minus = (v) => String(v).replace("-", "−");
    $("rows").innerHTML =
      sol.kind !== "line"
        ? `<tbody><tr><td>${t(sol.kind === "all" ? "vd.all" : "tb.none")}</td></tr></tbody>`
        : `<thead><tr><th>k</th><th>x</th><th>y</th><th>${minus(S.a)}x</th><th>${minus(S.b)}y</th></tr></thead><tbody>` +
          Array.from({ length: 11 }, (_, i) => i - 5)
            .map((k) => {
              const x = sol.p[0] + k * sol.v[0],
                y = sol.p[1] + k * sol.v[1],
                w = x >= 0 && y >= 0 ? "b" : "span";
              return `<tr${k ? "" : ' class="cur"'}><td>${minus(k)}</td><td><${w}>${minus(x)}</${w}></td><td><${w}>${minus(y)}</${w}></td><td>${minus(S.a * x)}</td><td>${minus(S.b * y)}</td></tr>`;
            })
            .join("") +
          "</tbody>";
    const ways = natural(S.a, S.b, S.c),
      top = largestImpossible(S.a, S.b);
    $("coins").textContent = !ways ? t("cn.sign") : `${ways.length ? t(ways.length === 1 ? "cn.one" : "cn.many", { c: S.c, a: S.a, b: S.b, n: ways.length }) : t("cn.no", { c: S.c, a: S.a, b: S.b })} ${top === null ? t("cn.gcd", { g: gcd }) : top < 0 ? t("cn.all") : t("cn.top", { top, n: ((S.a - 1) * (S.b - 1)) / 2 })}`;
  },
  charts: {
    // in how many ways each sum can be paid with coins of a and b; a press chooses the sum
    ways: {
      range({ S, t }) {
        if (!natural(S.a, S.b, 0)) return null;
        const most = Math.max(...Array.from({ length: SUMS + 1 }, (_, c) => natural(S.a, S.b, c).length));
        return { x0: -0.6, x1: SUMS + 0.6, y0: 0, y1: most + 0.4, dy: Math.ceil(most / 4), dx: 10, labelX: t("cn.sum"), labelY: t("cn.ways") };
      },
      draw(f, { S }) {
        for (let c = 0; c <= SUMS; c++) {
          const n = natural(S.a, S.b, c).length,
            here = c === S.c;
          if (n) f.line([[c - 0.38, 0], [c - 0.38, n], [c + 0.38, n], [c + 0.38, 0]], { close: true, fill: here ? "tile2" : "accent", width: here ? 1.5 : 0 });
          else f.line([[c - 0.38, 0.06], [c + 0.38, 0.06]], { color: here ? "ink" : "err", width: here ? 6 : 3 });
        }
      },
      pick(x, y, box) {
        const c = Math.max(0, Math.min(SUMS, Math.round(x)));
        if (c === box.S.c) return;
        box.S.c = c;
        box.changed("c");
      },
    },
    // the rectangle |a| × |b| filled with the largest squares: Euclid's algorithm seen
    tiles: {
      range({ S }) {
        const m = Math.max(Math.abs(S.a), Math.abs(S.b)),
          n = Math.min(Math.abs(S.a), Math.abs(S.b));
        if (!n) return null;
        const el = $("tiles"),
          W = (el.parentElement.clientWidth || 380) - 37 - 28,
          high = Math.min(250, (W * n) / m),
          tall = `${Math.round(high) + 26}px`;
        if (el.style.height !== tall) el.style.height = tall;
        return { x0: 0, x1: (W * n) / high, y0: 0, y1: n, noY: true };
      },
      draw(f, { S }) {
        for (const q of squares(S.a, S.b)) {
          f.line([[q.x, q.y], [q.x + q.s, q.y], [q.x + q.s, q.y + q.s], [q.x, q.y + q.s]], { close: true, fill: TONES[q.step % TONES.length], width: 2 });
          if (q.s * f.sx > 22) f.text(String(q.s), q.x + q.s / 2, q.y + q.s / 2, { dy: 5, align: "center", size: 14 });
        }
      },
    },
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
    if (S.pos) {
      // what lies outside the quarter x, y ≥ 0 is out of play
      const [px, py] = [Math.max(0, Math.min(g.w, g.X(0))), Math.max(0, Math.min(g.h, g.Y(0)))];
      ctx.save();
      ctx.globalAlpha = 0.14;
      ctx.fillStyle = C.ink;
      ctx.fillRect(0, 0, px, g.h);
      ctx.fillRect(px, py, g.w - px, g.h - py);
      ctx.restore();
    }
    along(c, { color: "accent", width: 3 });
    const pts = solutionsIn(sol, g);
    if (S.step && sol.kind === "line") g.arrow(...sol.p, sol.p[0] + sol.v[0], sol.p[1] + sol.v[1], { color: "ek", width: 3 });
    for (const [x, y, k] of pts) S.pos && (x < 0 || y < 0) ? g.dot(x, y, { r: 4, fill: "surface", width: 1.5 }) : g.dot(x, y, { r: k ? 6 : 8, fill: k ? "accent" : "tile2" });
    if (S.names && g.sx > 18) for (const [x, y] of pts) if (pts.length < 24) g.text(pt([x, y]), x, y, { dx: 9, dy: -9, size: 11 });
    if (over) g.circle(...over, 9 / g.sx, { color: "ink", width: 2 });
  },
});
