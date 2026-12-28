// Euler Lab · main.js
import { initBox } from "../../kit/box.js";
import STRINGS from "./strings.js";
import { exp, series, limit, gap } from "./model.js";

const PI = Math.PI;
const MOST = 40; // steps, as in the slider
const $ = (id) => document.getElementById(id);

let errCache = { x: NaN, y: NaN, val: null };
function errors(x, y) {
  if (errCache.x === x && errCache.y === y) return errCache.val;
  const ex = Math.exp(x) * Math.cos(y),
    ey = Math.exp(x) * Math.sin(y);
  const ser = new Array(MOST),
    lim = new Array(MOST);
  let sx = 0,
    sy = 0,
    tx = 1,
    ty = 0;
  for (let i = 0; i < MOST; i++) {
    const n = i + 1;
    sx += tx;
    sy += ty;
    ser[i] = Math.hypot(ex - sx, ey - sy);
    const ntx = (tx * x - ty * y) / n,
      nty = (tx * y + ty * x) / n;
    tx = ntx;
    ty = nty;
    const wr = 1 + x / n,
      wi = y / n,
      rn = Math.pow(Math.hypot(wr, wi), n),
      th = Math.atan2(wi, wr);
    lim[i] = Math.hypot(ex - rn * Math.cos(n * th), ey - rn * Math.sin(n * th));
  }
  errCache = { x, y, val: [ser, lim] };
  return errCache.val;
}

let ptsCache = { x: NaN, y: NaN, n: -1, way: "", e: null, p: null };
function current(S) {
  if (ptsCache.x === S.x && ptsCache.y === S.y && ptsCache.n === S.n && ptsCache.way === S.way) return ptsCache;
  const z = [S.x, S.y];
  ptsCache = { x: S.x, y: S.y, n: S.n, way: S.way, e: exp(z), p: S.way === "ser" ? series(z, S.n) : limit(z, S.n) };
  return ptsCache;
}

const WAVE_N = 360;
const COS_PTS = Array.from({ length: WAVE_N + 1 }, (_, i) => {
  const x = -7 + (14 * i) / WAVE_N;
  return [x, Math.cos(x)];
});
const SIN_PTS = Array.from({ length: WAVE_N + 1 }, (_, i) => {
  const x = -7 + (14 * i) / WAVE_N;
  return [x, Math.sin(x)];
});

const SUP = "⁰¹²³⁴⁵⁶⁷⁸⁹";
const ROW_NS = [1, 2, 3, 5, 8, 12, 20, 40];
function syncRows({ S, fmtNum }) {
  if ($("pane-data")?.hidden) return;
  const [a, b] = errors(S.x, S.y),
    f = (v) => (v < 5e-13 ? "0" : v < 1e-3 ? v.toExponential(0).replace("e-", "·10⁻").replace(/\d+$/, (n) => n.replace(/\d/g, (d) => SUP[d])) : fmtNum(v, 3));
  $("rows").innerHTML = ROW_NS.map((n) => `<tr${n === S.n ? ' class="cur"' : ""}><td>${n}</td><td>${f(a[n - 1])}</td><td>${f(b[n - 1])}</td></tr>`).join("");
}
function syncZTokens(S, fmtNum) {
  const root = document.querySelector('[data-ctl-id="z"]');
  if (!root) return;
  const tx = root.querySelector('.tok[data-id="x"]'),
    ty = root.querySelector('.tok[data-id="y"]');
  if (tx) {
    const s = fmtNum(S.x, 2);
    if (tx.textContent !== s) tx.textContent = s;
  }
  if (ty) {
    const s = `${S.y < 0 ? "− " : "+ "}${fmtNum(Math.abs(S.y), 2)}`;
    if (ty.textContent !== s) ty.textContent = s;
  }
}
let stepTick = 0;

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
    syncZTokens(box.S, box.fmtNum);
    if (++stepTick >= 6) {
      stepTick = 0;
      syncRows(box);
    }
  },
  handles: ({ S }) => {
    const [x, y] = current(S).e;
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
    syncZTokens(S, box.fmtNum);
    syncRows(box);
  },
  sync(box) {
    syncRows(box);
  },
  charts: {
    // how far the sum and the product are from e^z after n steps; a press chooses n
    err: {
      key: ({ S }) => `${S.x}|${S.y}|${S.n}`,
      range: ({ t }) => ({ x0: 0, x1: MOST + 1, y0: -8, y1: 3, logY: true, dx: 10, labelX: "n", labelY: t("c.err") }),
      draw(f, { S }) {
        const [a, b] = errors(S.x, S.y).map((list) => list.map((e, i) => [i + 1, Math.log10(Math.max(e, 1e-14))]));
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
      key: ({ S }) => String(S.y),
      range: () => ({ x0: -7, x1: 7, y0: -1.15, y1: 1.15, dy: 0.5, labelX: "y" }),
      draw(f, { S }) {
        f.line([[-7, 0], [7, 0]], { width: 1.2 });
        for (const k of [-2, -1, 1, 2]) {
          f.line([[k * PI, -1.15], [k * PI, 1.15]], { color: "muted", width: 1, dash: [4, 4] });
          f.text(`${k === 1 ? "" : k === -1 ? "−" : String(k).replace("-", "−")}π`, k * PI, 1.15, { dx: 4, dy: 12, size: 11, color: "muted" });
        }
        f.line(COS_PTS, { color: "pos", width: 3 });
        f.line(SIN_PTS, { color: "force", width: 3 });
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
    const { e, p } = current(S),
      last = p.at(-1);
    const c = ([a, b]) => `${fmtNum(a, 3)} ${b < 0 ? "−" : "+"} ${fmtNum(Math.abs(b), 3)}i`;
    return [["z", `${S.x ? fmtNum(S.x, 2) + " + " : ""}${fmtNum(S.y / PI, 2)}πi`], ["e^z".replace("^z", "ᶻ"), c(e)], [t(`r.${S.way}`), c(last)], [t("r.err"), fmtNum(gap(e, last), 4)]];
  },
  draw(g, { S, hot }) {
    const { e, p } = current(S);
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
      for (let k = 1; k < p.length; k++) if (gap(p[k], p[k - 1]) * g.sx > 1) g.arrow(...p[k - 1], ...p[k], { color: k % 2 ? "accent" : "vel", width: 3 });
      const names = ["1", "z", "z²/2!", "z³/3!", "z⁴/4!", "z⁵/5!"];
      names.slice(0, S.n).forEach((s, k) => {
        if (gap(p[k], p[k + 1]) * g.sx > 34) g.text(s, (p[k][0] + p[k + 1][0]) / 2, (p[k][1] + p[k + 1][1]) / 2, { dx: 8, dy: -6, size: 13 });
      });
      g.dot(...p.at(-1), { r: 5, fill: "surface" });
    } else {
      if (S.tri) {
        const { ctx } = g,
          ox = g.X(0),
          oy = g.Y(0),
          col = g.color("accent");
        ctx.save();
        ctx.fillStyle = ctx.strokeStyle = col;
        ctx.lineWidth = 1;
        ctx.lineJoin = "round";
        for (let parity = 0; parity < 2; parity++) {
          ctx.globalAlpha = parity ? 0.14 : 0.26;
          ctx.beginPath();
          let any = false;
          for (let k = parity; k < p.length - 1; k += 2) {
            ctx.moveTo(ox, oy);
            ctx.lineTo(g.X(p[k][0]), g.Y(p[k][1]));
            ctx.lineTo(g.X(p[k + 1][0]), g.Y(p[k + 1][1]));
            ctx.closePath();
            any = true;
          }
          if (any) {
            ctx.fill();
            ctx.stroke();
          }
        }
        ctx.restore();
      }
      g.line(p, { color: "accent", width: 3 });
      if (S.n < 31) p.forEach((q, k) => k && g.dot(...q, { r: 4, fill: "surface", width: 1.5 }));
      g.dot(1, 0, { r: 4, fill: "ink" });
    }
    g.dot(...e, { r: hot ? 11 : 9, fill: "tile2" });
    g.text("eᶻ", ...e, { dx: 13, dy: -10, size: 15 });
  },
});
