// Chaos Lab · main.js
// Points of the game are kept in units and painted on an offscreen image, so panning and zooming never lose them.
import { initBox } from "../../kit/box.js";
import STRINGS from "./strings.js";
import { RULES, vertices, pick, jump, dimension } from "./model.js";

const MAX = 400000;
const xy = new Float32Array(MAX * 2),
  who = new Uint8Array(MAX);
let count = 0,
  now = [0.1, 0.2],
  history = [],
  verts = [],
  last = null, // the last jump { from, to, v }
  wait = 0;

const schema = [
  { id: "n", type: "slider", label: "p.n", min: 3, max: 12, step: 1, decimals: 0, default: 3 },
  { id: "r", type: "slider", label: "p.r", min: 0.3, max: 0.8, step: 0.005, decimals: 3, default: 0.5 },
  { id: "rule", type: "select", label: "p.rule", options: RULES.map((v) => ({ v, label: `rule.${v}` })), default: "free" },
  { id: "d", type: "slider", label: "p.d", min: 0, max: 6, step: 1, decimals: 0, default: 1, showWhen: (s) => s.rule === "gap" || s.rule === "double" },
  { id: "mid", type: "toggle", label: "p.mid", default: false },
  { id: "centre", type: "toggle", label: "p.centre", default: false },
  { id: "speed", type: "seg", label: "p.speed", options: [{ v: 1, label: "sp.one" }, { v: 60, label: "sp.some" }, { v: 3000, label: "sp.many" }], default: 60 },
  { id: "size", type: "slider", label: "p.size", min: 1, max: 4, step: 1, decimals: 0, default: 1, level: "more" },
  { id: "color", type: "toggle", label: "lg.color", default: true },
  { id: "jumps", type: "toggle", label: "lg.jumps", default: true },
];
let moved = ""; // vertices moved by hand, "x,y;x,y;…"

function clear() {
  count = 0;
  history = [];
  last = null;
  now = [0.1, 0.2];
}
function play1(S) {
  const v = pick(S.rule, history, verts.length, S.d);
  history = [v, ...history.slice(0, 1)];
  const from = now;
  now = jump(now, verts[v], S.r);
  last = { from, to: now, v };
  const i = count < MAX ? count : Math.floor(Math.random() * MAX);
  // the first dozen jumps may still be outside the figure
  if (++count > 12) {
    xy[i * 2] = now[0];
    xy[i * 2 + 1] = now[1];
    who[i] = v;
  } else xy[i * 2] = NaN;
}

const img = document.createElement("canvas"),
  ictx = img.getContext("2d");
const probe = document.createElement("canvas").getContext("2d", { willReadFrequently: true });
const rgb = (css) => {
  probe.fillStyle = css;
  probe.fillRect(0, 0, 1, 1);
  return probe.getImageData(0, 0, 1, 1).data;
};
const hue = (i, n, dark) => `hsl(${(i * 360) / n + 205} 85% ${dark ? 66 : 42}%)`;

function paint(g, box) {
  const { S, dpr } = box,
    W = Math.round(box.w * dpr),
    H = Math.round(box.h * dpr);
  if (img.width !== W || img.height !== H) Object.assign(img, { width: W, height: H });
  const data = ictx.createImageData(W, H),
    px = new Uint32Array(data.data.buffer),
    dark = lightness(box.C.surface) < 0.5,
    ink = verts.map((_, i) => rgb(S.color ? hue(i, verts.length, dark) : box.C.accent)).map(([r, gg, b]) => (255 << 24) | (b << 16) | (gg << 8) | r);
  const n = Math.min(count, MAX),
    s = Math.max(1, Math.round((S.size * dpr) / 1.6)),
    kx = g.sx * dpr,
    ky = g.sy * dpr;
  for (let i = 0; i < n; i++) {
    const x = Math.floor((xy[2 * i] - g.x0) * kx),
      y = Math.floor((g.y1 - xy[2 * i + 1]) * ky);
    if (!(x >= 0 && y >= 0 && x < W - s && y < H - s)) continue;
    for (let a = 0; a < s; a++) for (let b = 0; b < s; b++) px[(y + a) * W + x + b] = ink[who[i]];
  }
  ictx.putImageData(data, 0, 0);
  g.ctx.drawImage(img, 0, 0, box.w, box.h);
}
const lightness = (css) => rgb(css).slice(0, 3).reduce((a, b) => a + b, 0) / 765;

initBox({
  slug: "chaos-lab",
  name: "Chaos Lab",
  strings: STRINGS,
  schema,
  extra: { v: { get: () => moved, set: (s) => (moved = s) } },
  plane: { x0: -1.15, x1: 1.15, y0: -1.1, y1: 1.15, max: 5000 },
  playing: true,
  change(id, box) {
    const { S } = box;
    if (["size", "color", "jumps", "speed"].includes(id)) return;
    if (id === "n" || id === "mid" || id === "centre") moved = "";
    verts = vertices(S.n, S);
    const m = moved.split(";").map((p) => p.split(",").map(Number));
    if (m.length === verts.length && m.every((p) => p.length === 2 && p.every(Number.isFinite))) verts = m;
    clear();
  },
  restart: clear,
  step(dt, { S }) {
    if (S.speed === 1) {
      wait += dt;
      if (wait < 0.45) return;
      wait = 0;
      play1(S);
    } else if (count < MAX) for (let i = 0; i < S.speed; i++) play1(S);
  },
  stepOnce: ({ S }) => play1(S),
  handles: () => verts.map(([x, y], id) => ({ id, x, y, r: 8 })),
  move(id, x, y) {
    verts[id] = [x, y];
    moved = verts.map((p) => p.map((c) => +c.toFixed(3)).join(",")).join(";");
    clear();
  },
  tap(x, y) {
    now = [x, y];
    history = [];
    last = null;
  },
  readout({ S, fmtNum, t }) {
    const rows = [[t("r.points"), fmtNum(count, 0)]];
    if (S.rule === "free" && !moved) rows.push([t("r.dim"), fmtNum(dimension(verts.length, S.r), 3)]);
    return rows;
  },
  draw(g, box) {
    paint(g, box);
    const { S } = box,
      dark = lightness(box.C.surface) < 0.5;
    if (S.jumps && last && (S.speed === 1 || !box.running)) {
      const v = verts[last.v];
      g.line([last.from, v], { color: "muted", width: 1.5, dash: [4, 4] });
      g.arrow(...last.from, ...last.to, { color: "ink", width: 2.5 });
      g.dot(...last.to, { r: 5, fill: "tile2" });
    }
    verts.forEach(([x, y], i) => g.dot(x, y, { r: box.hot === i ? 10 : 7, fill: S.color ? hue(i, verts.length, dark) : "accent" }));
  },
});
