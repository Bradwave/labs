// Chaos Lab · main.js
// Points of the game are kept in units and painted on an offscreen image, so panning and zooming never lose them.
import { initBox } from "../../kit/box.js";
import STRINGS from "./strings.js";
import { RULES, vertices, pick, dimension, boxes, measured } from "./model.js";

const MAX = 400000;
const xy = new Float32Array(MAX * 2),
  who = new Uint8Array(MAX),
  hist = [];
let count = 0,
  nowX = 0.1,
  nowY = 0.2,
  h0 = -1,
  h1 = -1,
  verts = [],
  last = null, // the last jump { from, to, v }
  wait = 0,
  tally = null, // the box counting, done again when the points have grown by a fifth
  dirtyImg = true,
  gen = 0;
const counted = () => {
  const n = Math.min(count, MAX);
  if (!tally || n < tally.n || n > tally.n * 1.2) {
    const list = boxes(xy, n);
    tally = { n, list, fit: measured(list, n) };
  }
  return tally;
};

const schema = [
  { id: "n", type: "stepper", label: "p.n", min: 3, max: 12, step: 1, decimals: 0, default: 3 },
  { id: "r", type: "slider", label: "p.r", min: 0.3, max: 0.8, step: 0.005, decimals: 3, default: 0.5 },
  { id: "rule", type: "select", label: "p.rule", options: RULES.map((v) => ({ v, label: `rule.${v}` })), default: "free" },
  { id: "d", type: "stepper", label: "p.d", min: 0, max: 6, step: 1, decimals: 0, default: 1, showWhen: (s) => s.rule === "gap" || s.rule === "double" },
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
  tally = null;
  h0 = -1;
  h1 = -1;
  hist.length = 0;
  last = null;
  nowX = 0.1;
  nowY = 0.2;
  dirtyImg = true;
  gen++;
}
function runJumps(S, steps, capMax) {
  const nVerts = verts.length,
    r = S.r,
    rule = S.rule,
    d = S.d;
  let prevX = nowX,
    prevY = nowY,
    lastV = -1;
  for (let k = 0; k < steps && (!capMax || count < MAX); k++) {
    const v = pick(rule, hist, nVerts, d);
    h1 = h0;
    h0 = v;
    hist[0] = h0;
    if (h1 >= 0) hist[1] = h1;
    prevX = nowX;
    prevY = nowY;
    const vert = verts[v];
    nowX += (vert[0] - nowX) * r;
    nowY += (vert[1] - nowY) * r;
    lastV = v;
    const overwrite = count >= MAX;
    const i = overwrite ? Math.floor(Math.random() * MAX) : count;
    if (overwrite) dirtyImg = true;
    // the first dozen jumps may still be outside the figure
    if (++count > 12) {
      xy[i * 2] = nowX;
      xy[i * 2 + 1] = nowY;
      who[i] = v;
    } else xy[i * 2] = NaN;
  }
  if (lastV >= 0) last = { from: [prevX, prevY], to: [nowX, nowY], v: lastV };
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
const lightness = (css) => rgb(css).slice(0, 3).reduce((a, b) => a + b, 0) / 765;

let imgW = 0,
  imgH = 0,
  imgData = null,
  imgPx = null,
  drawnCount = 0,
  cX0 = NaN,
  cY1 = NaN,
  cKx = NaN,
  cKy = NaN,
  cSize = -1,
  cPaletteKey = "",
  surfaceKey = "",
  cachedDark = false,
  paletteKey = "",
  cachedInk = new Uint32Array(0),
  cachedHues = [];

function ensurePalette(box) {
  const { S, C } = box;
  if (surfaceKey !== C.surface) {
    surfaceKey = C.surface;
    cachedDark = lightness(C.surface) < 0.5;
  }
  const key = `${verts.length}|${S.color ? 1 : 0}|${cachedDark ? 1 : 0}|${C.accent}`;
  if (key !== paletteKey) {
    paletteKey = key;
    const n = verts.length;
    cachedInk = new Uint32Array(n);
    cachedHues = new Array(n);
    const accentData = S.color ? null : rgb(C.accent);
    const accentPacked = accentData ? (255 << 24) | (accentData[2] << 16) | (accentData[1] << 8) | accentData[0] : 0;
    for (let i = 0; i < n; i++) {
      const h = hue(i, n, cachedDark);
      cachedHues[i] = h;
      if (S.color) {
        const d = rgb(h);
        cachedInk[i] = (255 << 24) | (d[2] << 16) | (d[1] << 8) | d[0];
      } else {
        cachedInk[i] = accentPacked;
      }
    }
  }
}

function paint(g, box) {
  ensurePalette(box);
  const { S, dpr } = box,
    W = Math.round(box.w * dpr),
    H = Math.round(box.h * dpr);
  if (W <= 0 || H <= 0) return;
  if (imgW !== W || imgH !== H) {
    imgW = W;
    imgH = H;
    img.width = W;
    img.height = H;
    imgData = ictx.createImageData(W, H);
    imgPx = new Uint32Array(imgData.data.buffer);
    dirtyImg = true;
  }
  const n = Math.min(count, MAX),
    s = Math.max(1, Math.round((S.size * dpr) / 1.6)),
    kx = g.sx * dpr,
    ky = g.sy * dpr;
  const sameView = !dirtyImg && cX0 === g.x0 && cY1 === g.y1 && cKx === kx && cKy === ky && cSize === s && cPaletteKey === paletteKey && n >= drawnCount;
  if (!sameView) {
    imgPx.fill(0);
    drawnCount = 0;
    cX0 = g.x0;
    cY1 = g.y1;
    cKx = kx;
    cKy = ky;
    cSize = s;
    cPaletteKey = paletteKey;
    dirtyImg = false;
  }
  if (!sameView || n > drawnCount) {
    const ink = cachedInk,
      px = imgPx,
      maxX = W - s,
      maxY = H - s;
    for (let i = drawnCount; i < n; i++) {
      const x = Math.floor((xy[2 * i] - g.x0) * kx),
        y = Math.floor((g.y1 - xy[2 * i + 1]) * ky);
      if (!(x >= 0 && y >= 0 && x < maxX && y < maxY)) continue;
      const col = ink[who[i]];
      for (let a = 0; a < s; a++) {
        const row = (y + a) * W + x;
        for (let b = 0; b < s; b++) px[row + b] = col;
      }
    }
    drawnCount = n;
    ictx.putImageData(imgData, 0, 0);
  }
  g.ctx.drawImage(img, 0, 0, box.w, box.h);
}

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
  step(dt, box) {
    const { S } = box;
    if (count >= MAX) return box.play(false);
    if (S.speed === 1) {
      wait += dt;
      if (wait < 0.45) return;
      wait = 0;
      runJumps(S, 1, true);
    } else runJumps(S, S.speed, true);
    if (count >= MAX) box.play(false);
  },
  stepOnce: ({ S }) => runJumps(S, 1, false),
  handles: () => verts.map(([x, y], id) => ({ id, x, y, r: 8 })),
  move(id, x, y) {
    verts[id] = [x, y];
    moved = verts.map((p) => p.map((c) => +c.toFixed(3)).join(",")).join(";");
    clear();
  },
  tap(x, y) {
    nowX = x;
    nowY = y;
    h0 = -1;
    h1 = -1;
    hist.length = 0;
    last = null;
  },
  charts: {
    count: {
      key: () => `${gen}|${counted().n}`,
      range(box) {
        const { t, fmtNum, S } = box;
        const { fit, n } = counted(),
          exact = S.rule === "free" && !moved ? dimension(verts.length, S.r) : null;
        const says = document.getElementById("found"),
          text = fit ? `${t("bc.found", { d: fmtNum(fit.slope, 2) })}${exact ? " " + t("bc.exact", { d: fmtNum(exact, 3) }) : ""}` : t("bc.few");
        if (says.textContent !== text) says.textContent = text;
        return n < 200 ? null : { x0: 0.5, x1: 9.5, y0: 0, y1: 18.5, dx: 1, dy: 4, labelX: t("bc.x"), labelY: t("bc.y") };
      },
      draw(f) {
        const { list, fit } = counted();
        f.line([[0, 0], [9.5, 19]], { color: "muted", width: 1.2, dash: [4, 4] });
        f.line([[0, 0], [9.5, 9.5]], { color: "muted", width: 1.2, dash: [4, 4] });
        f.text("D = 2", 7, 14, { dx: -8, align: "right", dy: -6, size: 11, color: "muted" });
        f.text("D = 1", 8, 8, { dx: 2, dy: 18, size: 11, color: "muted" });
        if (fit) f.line([[0, fit.at(0)], [9.5, fit.at(9.5)]], { color: "accent", width: 2.5 });
        for (const c of list) f.dot(c.k, Math.log2(Math.max(1, c.full)), { r: 5, fill: fit && c.k >= fit.from && c.k <= fit.to ? "accent" : "surface" });
      },
    },
  },
  readout({ S, fmtNum, t }) {
    const rows = [[t("r.points"), fmtNum(count, 0)]];
    if (S.rule === "free" && !moved) rows.push([t("r.dim"), fmtNum(dimension(verts.length, S.r), 3)]);
    return rows;
  },
  draw(g, box) {
    paint(g, box);
    const { S } = box;
    if (S.jumps && last && (S.speed === 1 || !box.running)) {
      const v = verts[last.v];
      g.line([last.from, v], { color: "muted", width: 1.5, dash: [4, 4] });
      g.arrow(...last.from, ...last.to, { color: "ink", width: 2.5 });
      g.dot(...last.to, { r: 5, fill: "tile2" });
    }
    verts.forEach(([x, y], i) => g.dot(x, y, { r: box.hot === i ? 10 : 7, fill: S.color ? cachedHues[i] : "accent" }));
  },
});
