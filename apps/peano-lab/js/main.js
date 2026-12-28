// Peano Lab · main.js
import { initBox } from "../../kit/box.js";
import STRINGS from "./strings.js";
import { CURVES, curve, curveStats, snake, pointAt, nearest, reach, nearness } from "./model.js";

const schema = [
  { id: "kind", type: "select", label: "p.kind", options: Object.keys(CURVES).map((v) => ({ v, label: `c.${v}` })), default: "hilbert" },
  { id: "n", type: "stepper", label: "p.n", min: 1, max: 7, step: 1, decimals: 0, default: 3 },
  {
    id: "piece", type: "band", label: "p.piece", min: 0, max: 1, step: 0.001, decimals: 3, gap: 0, ids: ["s", "w"],
    get: (s) => [s.s, Math.min(1, s.s + s.w)],
    put: (s, from, to) => Object.assign(s, { s: from, w: Math.min(0.5, +(to - from).toFixed(3)) }),
  },
  { id: "s", within: "piece", type: "slider", label: "p.s", min: 0, max: 1, step: 0.001, decimals: 3, default: 0.25 },
  { id: "w", within: "piece", type: "slider", label: "p.w", min: 0, max: 0.5, step: 0.005, decimals: 3, default: 0.1 },
  { id: "color", type: "toggle", label: "lg.color", default: true },
  { id: "cells", type: "toggle", label: "lg.cells", default: true },
  { id: "before", type: "toggle", label: "lg.before", default: false },
  { id: "rows", type: "toggle", label: "p.rows", default: false, showWhen: (s) => !!CURVES[s.kind].cells },
];
let now = null,
  prev = null,
  grown = 1, // how much of the curve is drawn
  order = 3,
  close = null, // the chart of the distances: { it, rows }, made when the curve changes
  curveVer = 0,
  lastOrdersKey = "",
  alongVer = -1,
  alongX = null,
  alongY = null,
  reachKey = "",
  reachVal = 0;
const SEG = -0.12; // height of the segment 0…1, under the square

// Offscreen cache for previous order + main curve, drawn incrementally during `grown` animation
const curveCv = document.createElement("canvas"),
  curveCtx = curveCv.getContext("2d");
let cacheKey = "",
  cachedGrown = -1;

function alongLines() {
  if (alongVer === curveVer) return { alongX, alongY };
  alongVer = curveVer;
  const pts = now.pts,
    m = pts.length - 1,
    every = Math.max(1, Math.floor(m / 2400)),
    len = Math.floor(m / every) + 1;
  alongX = new Array(len);
  alongY = new Array(len);
  for (let idx = 0, i = 0; i <= m; i += every, idx++) {
    const t = i / m;
    alongX[idx] = [t, pts[i][0]];
    alongY[idx] = [t, pts[i][1]];
  }
  return { alongX, alongY };
}

function cachedReach(s, w) {
  const k = `${curveVer}|${s}|${w}`;
  if (reachKey !== k) {
    reachKey = k;
    reachVal = reach(now.pts, s, w);
  }
  return reachVal;
}

function paintCurveCache(g, box, isDark) {
  const { S, C, w, h, dpr } = box,
    W = Math.round(w * dpr),
    H = Math.round(h * dpr);
  if (W <= 0 || H <= 0) return;
  if (curveCv.width !== W || curveCv.height !== H) {
    curveCv.width = W;
    curveCv.height = H;
    cacheKey = "";
  }
  const key = `${W}x${H}|${g.x0}|${g.y1}|${g.sx}|${g.sy}|${curveVer}|${S.color ? 1 : 0}|${S.before ? 1 : 0}|${C.surface}|${C.accent}|${C.muted}`;
  const fullReset = cacheKey !== key || grown < cachedGrown;
  if (!fullReset && grown === cachedGrown) return;
  const { pts, step } = now,
    m = pts.length - 1,
    width = Math.max(1.2, Math.min(5, step * g.sx * 0.22)),
    lit = isDark ? 64 : 45,
    hue = (s) => `hsl(${200 + 320 * s} 75% ${lit}%)`;
  curveCtx.save();
  curveCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
  let fromGrown = cachedGrown;
  if (fullReset) {
    curveCtx.clearRect(0, 0, w, h);
    if (S.before && prev) {
      curveCtx.save();
      curveCtx.globalAlpha = 0.35;
      curveCtx.strokeStyle = C.muted;
      curveCtx.lineWidth = Math.max(2, Math.min(9, step * g.sx * 0.35));
      curveCtx.lineJoin = "round";
      curveCtx.beginPath();
      const pp = prev.pts;
      curveCtx.moveTo(g.X(pp[0][0]), g.Y(pp[0][1]));
      for (let i = 1; i < pp.length; i++) curveCtx.lineTo(g.X(pp[i][0]), g.Y(pp[i][1]));
      curveCtx.stroke();
      curveCtx.restore();
    }
    cacheKey = key;
    fromGrown = 0;
  }
  const prevLast = fromGrown * m,
    last = grown * m;
  if (last > prevLast || (fullReset && grown === 0)) {
    const startFloor = Math.floor(prevLast),
      endFloor = Math.floor(last);
    curveCtx.lineWidth = width;
    curveCtx.lineJoin = "round";
    if (!S.color) {
      curveCtx.strokeStyle = C.accent;
      curveCtx.beginPath();
      curveCtx.moveTo(g.X(pts[startFloor][0]), g.Y(pts[startFloor][1]));
      for (let i = startFloor + 1; i <= endFloor; i++) curveCtx.lineTo(g.X(pts[i][0]), g.Y(pts[i][1]));
      const tip = pointAt(pts, grown);
      curveCtx.lineTo(g.X(tip[0]), g.Y(tip[1]));
      curveCtx.stroke();
    } else {
      const parts = Math.min(m, 360),
        kStart = Math.max(0, Math.floor((startFloor * parts) / m) - 1);
      curveCtx.lineCap = "square";
      for (let k = kStart; k < parts; k++) {
        const a = Math.floor((k * m) / parts),
          b = Math.floor(((k + 1) * m) / parts);
        if (b <= startFloor && !fullReset) continue;
        if (a >= last) break;
        const i0 = fullReset ? a : Math.max(a, startFloor),
          i1 = Math.min(b, endFloor);
        curveCtx.strokeStyle = hue(k / parts);
        curveCtx.beginPath();
        curveCtx.moveTo(g.X(pts[i0][0]), g.Y(pts[i0][1]));
        for (let i = i0 + 1; i <= i1; i++) curveCtx.lineTo(g.X(pts[i][0]), g.Y(pts[i][1]));
        if (b > last) {
          const tip = pointAt(pts, grown);
          curveCtx.lineTo(g.X(tip[0]), g.Y(tip[1]));
        }
        curveCtx.stroke();
      }
      curveCtx.lineCap = "butt";
    }
  }
  curveCtx.restore();
  cachedGrown = grown;
}

initBox({
  slug: "peano-lab",
  name: "Peano Lab",
  strings: STRINGS,
  schema,
  plane: { x0: -0.08, x1: 1.08, y0: -0.24, y1: 1.04, max: 60 },
  // on a wide stage the square leaves the corner on the right to the legend
  home: ({ w, h }) => ({ x0: -0.08, x1: w > 600 && w / h < 1.7 ? 1.6 : 1.08, y0: -0.24, y1: 1.04 }),
  change(id, box) {
    const { S } = box,
      top = CURVES[S.kind].max;
    // the slider of the order goes as far as this curve allows (the dragon needs 14, Peano's own only 4)
    order = Math.max(1, Math.min(top, S.kind === "dragon" ? S.n * 2 : S.n));
    const make = (n) => {
      if (n < 1) return null;
      if (S.rows && CURVES[S.kind].cells) {
        const st = curveStats(S.kind, n);
        return { pts: snake(Math.round(1 / st.step)), ...st };
      }
      return curve(S.kind, n);
    };
    if (["kind", "n", "rows", null].includes(id)) {
      now = make(order);
      prev = make(order - 1);
      grown = 1;
      close = null;
      curveVer++;
    }
  },
  sync({ S, t, fmtNum, getLang }) {
    if (document.getElementById("pane-data")?.hidden) return;
    const key = `${S.kind}|${order}|${getLang()}`;
    if (lastOrdersKey === key) return;
    lastOrdersKey = key;
    const max = CURVES[S.kind].max;
    let rows = "";
    for (let i = 1; i <= max; i++) {
      const o = curveStats(S.kind, i);
      rows += `<tr${i === order ? ' class="cur"' : ""}><td>${i}</td><td>${fmtNum(o.steps, 0)}</td><td>${fmtNum(o.step, 4)}</td><td>${fmtNum(o.length, 2)}</td></tr>`;
    }
    document.getElementById("orders").innerHTML =
      `<thead><tr><th>${t("th.n")}</th><th>${t("r.steps")}</th><th>${t("th.step")}</th><th>${t("r.len")}</th></tr></thead><tbody>${rows}</tbody>`;
  },
  charts: {
    // how far apart two points are when a fraction w of the way lies between them
    near: {
      key: ({ S }) => `${curveVer}|${S.kind}|${order}|${S.rows ? 1 : 0}`,
      range({ S, t, fmtNum }) {
        const cells = CURVES[S.kind].cells && !S.rows;
        close ||= { it: nearness(now.pts), rows: cells ? nearness(snake(Math.round(1 / now.step))) : null };
        const says = document.getElementById("near-says"),
          { it } = close,
          text = !it ? t("nr.few") : S.rows ? t("nr.rows", { p: fmtNum(it.slope, 2) }) : t("nr.says", { p: fmtNum(it.slope, 2), d: fmtNum(1 / it.slope, 2), e: fmtNum(CURVES[S.kind].dim, 2) });
        if (says.textContent !== text) says.textContent = text;
        if (!it) return null;
        const ys = [...it.list, ...(close.rows?.list || [])].map((p) => p[1]);
        return { x0: it.list[0][0] - 0.1, x1: -0.9, y0: Math.min(...ys) - 0.15, y1: Math.max(...ys, -0.5) + 0.15, logX: true, logY: true, labelX: t("nr.w"), labelY: t("nr.d") };
      },
      draw(f, { t }) {
        const { it, rows } = close;
        if (rows) {
          f.line(rows.list, { color: "muted", width: 2.5 });
          f.text(t("nr.byrows"), ...rows.list[9], { dy: -10, align: "center", size: 12, color: "muted" });
        }
        f.line([[f.x0, it.at(f.x0)], [f.x1, it.at(f.x1)]], { color: "ink", width: 1.5, dash: [5, 4] });
        for (const p of it.list) f.dot(...p, { r: 4, fill: "accent", width: 1.5 });
      },
    },
    // x along the way: another curve with details at every scale; a press moves the point
    along: {
      key: ({ S }) => `${curveVer}|${S.s}`,
      range: () => ({ x0: 0, x1: 1, y0: 0, y1: 1, dy: 0.5, labelX: "s", labelY: "x(s), y(s)" }),
      draw(f, { S }) {
        const { alongX: xs, alongY: ys } = alongLines();
        f.line(ys, { color: "muted", width: 1.2, alpha: 0.7 });
        f.line(xs, { color: "accent", width: 1.8 });
        const p = pointAt(now.pts, S.s);
        f.line([[S.s, 0], [S.s, 1]], { color: "ink", width: 1.2 });
        f.dot(S.s, p[0], { r: 6, fill: "accent" });
        f.dot(S.s, p[1], { r: 5, fill: "muted" });
      },
      pick(x, y, box) {
        box.S.s = Math.max(0, Math.min(1, x));
        box.changed("s");
      },
    },
  },
  press(box) {
    if (!box.running && grown >= 1) grown = 0;
    box.play();
  },
  step(dt, box) {
    grown = Math.min(1, grown + dt / 6);
    if (grown >= 1) box.play(false);
  },
  handles: ({ S }) => [{ id: "s", x: S.s, y: SEG, r: 9 }, { id: "e", x: Math.min(1, S.s + S.w), y: SEG, r: 6 }],
  move(id, x, y, box) {
    const { S } = box;
    if (id === "s") S.s = Math.max(0, Math.min(1, x));
    else S.w = Math.max(0, Math.min(0.5, x - S.s));
    box.sync();
  },
  tap(x, y, box) {
    if (y < SEG / 2) box.S.s = Math.max(0, Math.min(1, x));
    else box.S.s = nearest(now.pts, x, y);
    box.changed("s");
  },
  readout({ S, t, fmtNum }) {
    const p = pointAt(now.pts, S.s);
    return [
      [t("r.steps"), fmtNum(now.steps, 0)],
      [t("r.len"), fmtNum(now.length, 2)],
      [t("r.dim"), fmtNum(CURVES[S.kind].dim, 3)],
      [`s = ${fmtNum(S.s, 3)}`, `(${fmtNum(p[0], 2)}; ${fmtNum(p[1], 2)})`],
      ...(S.w ? [[t("r.reach"), fmtNum(cachedReach(S.s, S.w), 2)]] : []),
    ];
  },
  draw(g, box) {
    const { S, C } = box,
      { ctx } = g,
      { pts, step } = now,
      m = pts.length - 1,
      isDark = dark(C),
      lit = isDark ? 64 : 45,
      hue = (s) => `hsl(${200 + 320 * s} 75% ${lit}%)`;
    g.line([[0, 0], [1, 0], [1, 1], [0, 1]], { color: "ink", width: 2, close: true });
    if (S.cells && CURVES[S.kind].cells && step * g.sx > 5) {
      const n = Math.round(1 / step),
        x0 = g.X(0),
        x1 = g.X(1),
        y0 = g.Y(0),
        y1 = g.Y(1);
      ctx.save();
      ctx.strokeStyle = C.gridline;
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (let i = 1; i < n; i++) {
        const gx = g.X(i * step),
          gy = g.Y(i * step);
        ctx.moveTo(gx, y0);
        ctx.lineTo(gx, y1);
        ctx.moveTo(x0, gy);
        ctx.lineTo(x1, gy);
      }
      ctx.stroke();
      ctx.restore();
    }
    // the piece between s and s + w: its cells filled
    if (S.w) {
      const a = Math.floor(S.s * m),
        b = Math.min(m, Math.ceil((S.s + S.w) * m));
      if (CURVES[S.kind].cells) {
        ctx.fillStyle = C.tile2;
        const cw = step * g.sx + 0.5,
          ch = step * g.sy + 0.5,
          half = step / 2;
        for (let i = a; i <= b; i++) ctx.fillRect(g.X(pts[i][0] - half), g.Y(pts[i][1] + half), cw, ch);
      } else {
        ctx.save();
        ctx.strokeStyle = C.tile2;
        ctx.lineWidth = Math.max(8, Math.min(22, step * g.sx * 0.8));
        ctx.lineJoin = "round";
        ctx.beginPath();
        ctx.moveTo(g.X(pts[a][0]), g.Y(pts[a][1]));
        for (let i = a + 1; i <= b; i++) ctx.lineTo(g.X(pts[i][0]), g.Y(pts[i][1]));
        ctx.stroke();
        ctx.restore();
      }
    }
    paintCurveCache(g, box, isDark);
    if (curveCv.width && curveCv.height) ctx.drawImage(curveCv, 0, 0, box.w, box.h);
    // the segment 0…1, with the same colours
    const y = SEG,
      sx0 = g.X(0),
      sx1 = g.X(1),
      py = g.Y(y);
    ctx.save();
    ctx.lineWidth = 6;
    if (S.color) {
      const grad = ctx.createLinearGradient(sx0, py, sx1, py);
      for (let k = 0; k <= 12; k++) grad.addColorStop(k / 12, hue(k / 12));
      ctx.strokeStyle = grad;
    } else ctx.strokeStyle = C.accent;
    ctx.beginPath();
    ctx.moveTo(sx0, py);
    ctx.lineTo(sx1, py);
    ctx.stroke();
    ctx.restore();
    if (S.w) g.line([[S.s, y], [Math.min(1, S.s + S.w), y]], { color: "tile2", width: 14 });
    g.text("0", 0, y, { dx: -14, dy: 5 });
    g.text("1", 1, y, { dx: 8, dy: 5 });
    if (S.w) g.dot(Math.min(1, S.s + S.w), y, { r: 6, fill: "tile2" });
    g.dot(S.s, y, { r: 9, fill: "accent" });
    g.dot(...pointAt(pts, S.s), { r: 8, fill: "accent" });
  },
});

function dark(C) {
  const m = C.surface.match(/^#(..)(..)(..)/);
  return m ? parseInt(m[1], 16) + parseInt(m[2], 16) + parseInt(m[3], 16) < 380 : false;
}
