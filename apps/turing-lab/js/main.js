// Turing Lab · main.js
import { initBox } from "../../kit/box.js";
import { store, toast } from "../../kit/kit.js";
import STRINGS from "./strings.js";
import { CASES, growth, fastest, Ring, bumps, TISSUES, edge, Tissue, mode, measure } from "./model.js";

const num = (id, label, min, max, step, def, more = {}) => ({ id, type: "slider", label, min, max, step, decimals: String(step).split(".")[1]?.length || 0, default: def, ...more });
const pick = (id, label, list, group) => ({ id, type: "select", label, options: [...list, "own"].map((v) => ({ v, label: `${id}.${v}` })), default: list[0], group });
const two = (s) => s.view === "ring" && CASES[s.kase]?.m.length !== 3;
const schema = [
  { id: "view", type: "seg", label: "p.view", options: ["ring", "tissue"].map((v) => ({ v, label: `v.${v}` })), default: "tissue" },
  pick("kase", "p.kase", ["spots", "short", "beat", "waves", "alternate", "uniform"], "ring"),
  num("n", "p.n", 10, 160, 1, 100, { group: "ring" }),
  num("I", "p.I", -0.3, 0.6, 0.01, 0.1, { type: "dial", group: "ring" }),
  num("noise", "p.noise", 0, 0.5, 0.01, 0, { type: "dial", group: "ring" }),
  {
    id: "react", type: "formula", small: true, group: "react", showWhen: two,
    parts: () => ["x′ = (", { id: "a", color: "accent" }, " + I) x ", { id: "b", sign: true, color: "accent" }, " y − x³\ny′ = ", { id: "c", color: "ep" }, " x + (", { id: "d", color: "ep" }, " + I) y − y³"],
  },
  num("a", "a", -4, 4, 0.05, -2, { group: "react", within: "react" }),
  num("b", "b", -4, 4, 0.05, 2.5, { group: "react", within: "react" }),
  num("c", "c", -4, 4, 0.05, -1.25, { group: "react", within: "react" }),
  num("d", "d", -4, 4, 0.05, 1.5, { group: "react", within: "react" }),
  num("mu", "p.mu", 0, 2, 0.05, 1, { type: "dial", group: "react", showWhen: two }),
  num("nu", "p.nu", 0, 2, 0.05, 0.5, { type: "dial", group: "react", showWhen: two }),
  pick("mix", "p.mix", Object.keys(TISSUES), "tissue"),
  {
    // the map of the patterns: k across, f up. To the left of the curve there is another uniform state
    id: "place", type: "pad", x: "kill", y: "feed", height: 190, label: "lg.map", group: "tissue",
    draw(p) {
      const curve = Array.from({ length: 60 }, (_, i) => ((v) => [Math.max(0.03, edge(v)), v])(0.005 + (i / 59) * 0.095));
      p.line([[0.03, 0.005], ...curve, [0.03, 0.1]], "ink", 0, "gridline");
      p.line(curve, "ink", 1.5);
      for (const [f, k] of Object.values(TISSUES)) p.dot(k, f, 3, "muted");
    },
  },
  num("feed", "p.feed", 0.005, 0.1, 0.0005, 0.055, { group: "tissue", within: "place" }),
  num("kill", "p.kill", 0.03, 0.07, 0.0005, 0.062, { group: "tissue", within: "place" }),
  num("dy", "p.dy", 0.3, 1, 0.01, 0.5, { group: "tissue" }),
  num("speed", "p.speed", 1, 20, 1, 8, {}),
  { id: "disc", type: "toggle", label: "lg.disc", default: true },
  { id: "second", type: "toggle", label: "lg.second", default: true },
  { id: "map", type: "toggle", label: "lg.map", default: true },
];
const DEPTH = 80; // rings of history kept
const ring = new Ring(100);
let tissue = null, // made the first time it is seen
  history = [],
  since = 0,
  size = 0.1, // the largest value now, to scale the drawing
  seen = 0,
  frame = 0,
  chart = null,
  brush = false,
  amp = [], // the ring: [time, log₁₀ of the size of the fastest wave]
  every = 4,
  tick = 0,
  now = null, // the tissue measured: { t, share, wave, power }
  log = [], // [time, share covered in %]
  recipes = []; // measures kept on the device: { f, k, d, wave, share, t }
const RECIPES = 30;

const system = (S) => {
  const c = CASES[S.kase];
  if (c?.m.length === 3) return { m: c.m, D: c.D, I: S.I };
  return { m: [[S.a, S.b], [S.c, S.d]], D: [S.mu, S.nu], I: S.I };
};
function loadCase(S) {
  const c = CASES[S.kase];
  if (!c) return;
  S.I = c.I;
  if (c.m.length === 2) [[S.a, S.b], [S.c, S.d], [S.mu, S.nu]] = [...c.m, c.D];
}
const clean = () => ((amp = []), (every = 4), (tick = 0));
// a look at the tissue, about once a second and only when its tab is open
function look(force) {
  if (!tissue || (!force && now && Math.abs(tissue.t - now.t) < 200 && tissue.t >= now.t)) return now;
  if (now && tissue.t < now.t) log = [];
  now = { t: tissue.t, ...measure(tissue.y, tissue.n) };
  log.push([now.t, now.share * 100]);
  if (log.length > 400) log = log.filter((_, i) => i % 2);
  return now;
}
function wipe(S) {
  clean();
  ring.reset(S.n);
  history = [];
  size = 0.05;
  chart = null;
}
const soup = (S) => ({ feed: S.feed, kill: S.kill, dx: 1, dy: S.dy });
const cells = (box) => Math.max(box.w, box.h) / tissue.n; // px for each cell

const spec = {
  slug: "turing-lab",
  name: "Turing Lab",
  strings: STRINGS,
  schema,
  plane: null,
  playing: true,
  theme: () => (paints = null),
  init(box) {
    recipes = store.getJSON("recipes", []).filter((r) => r && Number.isFinite(r.f) && Number.isFinite(r.k));
    document.getElementById("note").addEventListener("click", () => {
      if (recipes.length >= RECIPES) return toast(box.t("tx.full", { n: RECIPES }));
      const m = look(true);
      recipes.push({ f: box.S.feed, k: box.S.kill, d: box.S.dy, wave: m.wave, share: m.share, t: m.t });
      store.setJSON("recipes", recipes);
      box.sync();
    });
    document.getElementById("recipes").addEventListener("click", (e) => {
      const drop = e.target.closest("[data-drop]"),
        row = e.target.closest("[data-row]");
      if (drop) {
        recipes.splice(+drop.dataset.drop, 1);
        store.setJSON("recipes", recipes);
        box.sync();
      } else if (row) {
        const r = recipes[+row.dataset.row];
        Object.assign(box.S, { feed: r.f, kill: r.k, dy: r.d ?? 0.5 });
        box.changed("feed");
      }
    });
  },
  charts: {
    // how many times the pattern repeats across the tissue
    waves: {
      range({ S, t, fmtNum }) {
        if (S.view !== "tissue" || !tissue) return null;
        const m = look(),
          says = document.getElementById("measured"),
          text = m.wave ? t("tx.says", { w: fmtNum(m.wave, 1), s: fmtNum(m.share * 100, 0) }) : t("tx.flat");
        if (says.textContent !== text) says.textContent = text;
        return { x0: 0, x1: 40.5, y0: 0, y1: Math.max(0.1, ...m.power) * 115, dx: 10, labelX: t("tx.k"), labelY: "%" };
      },
      draw(f) {
        now.power.forEach((p, k) => k && f.line([[k - 0.4, 0], [k - 0.4, p * 100], [k + 0.4, p * 100], [k + 0.4, 0]], { close: true, fill: "accent", width: 0 }));
        if (now.wave) f.line([[tissue.n / now.wave, 0], [tissue.n / now.wave, f.y1]], { width: 1.5, dash: [4, 4] });
      },
    },
    share: {
      range: ({ S, t }) => (S.view === "tissue" && log.length > 1 ? { x0: log[0][0], x1: log.at(-1)[0], y0: 0, y1: Math.max(20, ...log.map((q) => q[1])) * 1.1, labelX: t("r.time"), labelY: t("tx.share") } : null),
      draw: (f) => f.line(log, { color: "accent", width: 2.5 }),
    },
    // the fastest wave while it grows, beside the straight line that the theory foretells
    grow: {
      range({ S, t, fmtNum }) {
        if (S.view !== "ring") return null;
        const g = fastest(system(S), S.n),
          fit = slope(),
          text = g.re <= 1e-6 ? t("gr.none") : fit ? t("gr.says", { s: g.s, a: fmtNum(g.re, 2), b: fmtNum(fit.k, 2) }) : t("gr.wait", { s: g.s, a: fmtNum(g.re, 2) }),
          says = document.getElementById("grown");
        if (says.textContent !== text) says.textContent = text;
        if (amp.length < 3) return null;
        const ys = amp.map((q) => q[1]);
        return { x0: amp[0][0], x1: Math.max(amp.at(-1)[0], amp[0][0] + 5), y0: Math.min(...ys) - 0.2, y1: Math.max(...ys, -0.5) + 0.3, logY: true, labelX: t("r.time"), labelY: t("gr.y", { s: g.s }) };
      },
      draw(f, { S }) {
        const g = fastest(system(S), S.n),
          fit = slope();
        if (fit && g.re > 1e-6) {
          const y = (t) => fit.y + ((t - fit.t) * g.re) / Math.LN10;
          f.line([[f.x0, y(f.x0)], [f.x1, y(f.x1)]], { width: 1.5, dash: [5, 4] });
        }
        f.line(amp, { color: "accent", width: 2.8 });
      },
    },
  },
  change(id, { S }) {
    if (id === "kase") loadCase(S);
    if (["a", "b", "c", "d", "mu", "nu"].includes(id)) S.kase = "own";
    if (["kase", "n", null].includes(id)) wipe(S);
    if (id === "mix" && TISSUES[S.mix]) [S.feed, S.kill] = TISSUES[S.mix];
    if (id === "feed" || id === "kill") S.mix = "own";
    chart = null;
    if (["I", "noise", "a", "b", "c", "d", "mu", "nu"].includes(id)) clean();
    if (S.view === "tissue" && !tissue) tissue = grown(S);
  },
  sync({ S, t, fmtNum }) {
    for (const el of document.querySelectorAll("[data-only]")) el.hidden = el.dataset.only !== S.view;
    document.getElementById("recipes").innerHTML = recipes.length
      ? `<thead><tr><th>f</th><th>k</th><th>${t("tx.wave")}</th><th>${t("tx.cover")}</th><th></th></tr></thead><tbody>${recipes.map((r, i) => `<tr data-row="${i}"${Math.abs(r.f - S.feed) + Math.abs(r.k - S.kill) < 1e-6 ? ' class="cur"' : ""}><td>${fmtNum(r.f, 4)}</td><td>${fmtNum(r.k, 4)}</td><td>${r.wave ? fmtNum(r.wave, 1) : "–"}</td><td>${fmtNum(r.share * 100, 0)}%</td><td><button type="button" class="boxmini" data-drop="${i}" aria-label="${t("tx.drop")} ${i + 1}">✕</button></td></tr>`).join("")}</tbody>`
      : "";
  },
  restart({ S }) {
    if (S.view === "ring") wipe(S);
    else {
      tissue.reset();
      now = null;
      log = [];
    }
  },
  step(dt, { S }) {
    if (S.view === "tissue") for (let i = 0; i < S.speed; i++) tissue.step(soup(S));
    else {
      const sys = system(S);
      for (let i = 0; i < S.speed; i++) {
        ring.step(sys, 0.05, S.noise);
        if (++tick % every === 0) {
          const a = mode(ring.u[0], fastest(sys, S.n).s);
          if (a > 0) amp.push([ring.t, Math.log10(a)]);
          // a long story is kept with fewer points
          if (amp.length > 500) (amp = amp.filter((_, j) => j % 2)), (every *= 2);
        }
        if (++since >= 16) {
          since = 0;
          history.unshift(Float32Array.from(ring.u[0]));
          if (history.length > DEPTH) history.pop();
        }
      }
    }
    frame++;
  },
  stepOnce: ({ S }) => {
    if (S.view === "tissue") for (let i = 0; i < 50; i++) tissue.step(soup(S));
    else for (let i = 0; i < 20; i++) ring.step(system(S), 0.05, S.noise);
  },
  handles(box) {
    const { S } = box;
    if (S.view !== "tissue" || !S.map) return [];
    const f = mapFrame(box);
    return [{ id: "map", px: f.X(S.kill), py: f.Y(S.feed), r: 10 }];
  },
  move(id, x, y, box) {
    const f = mapFrame(box),
      lim = (v, a, b) => Math.round(Math.min(b, Math.max(a, v)) * 2000) / 2000;
    box.S.kill = lim(f.ix(x), 0.03, 0.07);
    box.S.feed = lim(f.iy(y), 0.005, 0.1);
    box.S.mix = "own";
    box.sync();
  },
  // a finger adds the second substance to the tissue, or pushes the cells of the ring
  drag(x, y, box, phase) {
    const { S } = box;
    if (phase === "start" && S.view === "tissue" && S.map) {
      const f = mapFrame(box);
      if (x > f.l - 8 && x < f.l + f.w + 8 && y > f.t - 8 && y < f.t + f.h + 8) {
        spec.move("map", x, y, box);
        brush = false;
        return true;
      }
    }
    if (phase === "start") brush = true;
    if (phase === "end") return (brush = false);
    if (!brush) return spec.move("map", x, y, box);
    if (S.view === "tissue") tissue.drop(x / cells(box), y / cells(box), 4);
    else {
      const p = place(box),
        a = Math.atan2(y - p.cy, x - p.cx) + Math.PI / 2,
        r = Math.round((((a / 2 / Math.PI) % 1) + 1) * S.n) % S.n;
      ring.u[0][r] = Math.min(1.2, ring.u[0][r] + 0.4 * Math.max(0.3, size));
    }
    return true;
  },
  readout({ S, fmtNum, t }) {
    if (S.view === "tissue")
      return [
        [t("r.time"), fmtNum(tissue.t, 0)],
        ["f; k", `${fmtNum(S.feed, 4)}; ${fmtNum(S.kill, 4)}`],
      ];
    const g = fastest(system(S), S.n);
    if (frame % 12 === 0) seen = size > 0.03 ? bumps(ring.u[0]) : 0;
    return [
      [t("r.time"), fmtNum(ring.t, 0)],
      [t("r.says"), g.re > 1e-6 ? String(g.s) : t("r.none")],
      [t("r.seen"), size > 0.03 ? String(seen) : t("r.flat")],
    ];
  },
  draw(g, box) {
    paints ||= palette(box.C);
    if (box.S.view === "tissue") drawTissue(g, box);
    else drawRing(g, box);
  },
};

// the straight part of the growth: least squares on the points below a third of the largest size, without the first ones
function slope() {
  const cut = Math.max(...amp.map((q) => q[1])) - 0.5,
    all = amp.slice(0, amp.findIndex((q) => q[1] > cut)),
    pts = all.slice(Math.floor(all.length * 0.35));
  if (pts.length < 5 || pts.at(-1)[1] - pts[0][1] < 0.2) return null;
  const t = pts.reduce((s, q) => s + q[0], 0) / pts.length,
    y = pts.reduce((s, q) => s + q[1], 0) / pts.length;
  return { t, y, k: (Math.LN10 * pts.reduce((s, q) => s + (q[0] - t) * (q[1] - y), 0)) / pts.reduce((s, q) => s + (q[0] - t) ** 2, 0) };
}

// a tissue already grown for a while: the page opens on a pattern, not on a white sheet
function grown(S) {
  const t = new Tissue(192);
  const end = performance.now() + 350;
  while (t.t < 900 && performance.now() < end) for (let i = 0; i < 20; i++) t.step(soup(S));
  return t;
}

// ---------- colours: 256 steps from the sheet, through the accent, to the ink; and from one sign to the other
let paints = null;
function palette(C) {
  const c = Object.assign(document.createElement("canvas"), { width: 1, height: 1 }).getContext("2d", { willReadFrequently: true });
  const rgb = (css) => {
    c.fillStyle = css;
    c.fillRect(0, 0, 1, 1);
    return [...c.getImageData(0, 0, 1, 1).data].slice(0, 3);
  };
  const ramp = (stops) => {
    const out = new Uint32Array(256),
      b = new Uint8Array(out.buffer);
    for (let i = 0; i < 256; i++) {
      const s = (i / 255) * (stops.length - 1),
        k = Math.min(stops.length - 2, Math.floor(s));
      for (let j = 0; j < 3; j++) b[i * 4 + j] = stops[k][j] + (stops[k + 1][j] - stops[k][j]) * (s - k);
      b[i * 4 + 3] = 255;
    }
    return out;
  };
  const [sheet, accent, tile, ink, blue] = ["surface", "accent", "tile2", "ink", "ep"].map((k) => rgb(C[k]));
  return { tissue: ramp([sheet, tile, accent, accent.map((v, i) => (v + ink[i]) / 2)]), signed: ramp([blue, sheet, accent]) };
}

const sheet = document.createElement("canvas");
function picture(w, h) {
  if (sheet.width !== w || sheet.height !== h) Object.assign(sheet, { width: w, height: h });
  const c = sheet.getContext("2d"),
    im = c.createImageData(w, h);
  return { px: new Uint32Array(im.data.buffer), put: () => (c.putImageData(im, 0, 0), sheet) };
}

function drawTissue(g, box) {
  const { S } = box,
    { ctx } = g,
    { n, y } = tissue,
    p = picture(n, n),
    s = cells(box);
  for (let i = 0; i < y.length; i++) p.px[i] = paints.tissue[Math.min(255, (y[i] * 640) | 0)];
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(p.put(), 0, 0, n * s, n * s);
  if (!S.map) return;
  const f = mapFrame(box);
  f.begin();
  // to the left of the curve there is another uniform state: patterns live around it
  const curve = Array.from({ length: 60 }, (_, i) => ((v) => [edge(v), v])(0.0001 + (i / 59) * 0.105));
  f.line([[0.03, 0], ...curve, [0.03, 0.105]], { close: true, fill: "gridline", width: 0, alpha: 0.6 });
  f.line(curve, { width: 1.5 });
  for (const [feed, kill] of Object.values(TISSUES)) f.dot(kill, feed, { r: 3, fill: "muted", width: 0 });
  f.end();
  f.dot(S.kill, S.feed, { r: 8, fill: "accent" });
  f.text("k", 0.07, 0, { dx: -5, dy: -6, align: "right", size: 13, color: "muted" });
  f.text("f", 0.03, 0.105, { dx: 6, dy: 14, size: 13, color: "muted" });
}
function mapFrame(box) {
  const phone = box.w < 600,
    w = phone ? 116 : 138,
    h = phone ? 104 : 124;
  return box.frame({ l: 14, t: box.h - (phone ? box.up + 8 : 14) - h, w, h }, { x0: 0.03, x1: 0.07, y0: 0, y1: 0.105 });
}

const place = ({ w, h, up }) => {
  const phone = w < 600,
    H = h - up,
    low = Math.min(120, H * 0.2),
    top = phone ? 120 : 8,
    R = Math.min((H - low - top - 20) / 2, phone ? w / 2 - 12 : (w - 310) / 2 - 8);
  return { cx: phone ? w / 2 : (w - 140) / 2, cy: top + (H - low - top) / 2, R, low, H };
};
function drawRing(g, box) {
  const { S, w } = box,
    { ctx } = g,
    { cx, cy, R, low, H } = place(box),
    x = ring.u[0],
    n = ring.n;
  let m = 0.02;
  for (const v of x) m = Math.max(m, Math.abs(v));
  size += (m - size) * 0.1;
  const r0 = R * 0.78,
    k = (R * 0.2) / size,
    at = (i, v) => {
      const a = (i / n) * 2 * Math.PI - Math.PI / 2,
        r = r0 + v * k;
      return [cx + r * Math.cos(a), cy + r * Math.sin(a)];
    };
  if (S.disc && history.length) {
    // the past: each circle inwards is an earlier moment
    const q = 200,
      p = picture(q, q),
      inner = r0 * 0.8;
    for (let j = 0; j < q; j++)
      for (let i = 0; i < q; i++) {
        const u = (i + 0.5) / (q / 2) - 1,
          v = (j + 0.5) / (q / 2) - 1,
          d = Math.hypot(u, v);
        if (d >= 1) continue;
        const row = history[Math.floor((1 - d) * DEPTH * 1.02)];
        if (!row) continue;
        const a = (Math.atan2(v, u) / 2 / Math.PI + 1.25) % 1;
        p.px[j * q + i] = paints.signed[Math.max(0, Math.min(255, 128 + (row[Math.floor(a * n + 0.5) % n] / size) * 127)) | 0];
      }
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(p.put(), cx - inner, cy - inner, inner * 2, inner * 2);
  }
  g.circle(cx, cy, r0, { color: "gridline", width: 1.5 });
  const curve = (u, color, width) => {
    ctx.beginPath();
    for (let i = 0; i <= n; i++) {
      const [px, py] = at(i, u[i % n]);
      i ? ctx.lineTo(px, py) : ctx.moveTo(px, py);
    }
    ctx.strokeStyle = box.C[color];
    ctx.lineWidth = width;
    ctx.lineJoin = "round";
    ctx.stroke();
  };
  if (S.second) curve(ring.u[1], "ep", 2);
  curve(x, "accent", 3);
  if (n <= 60) for (let i = 0; i < n; i++) g.dot(...at(i, x[i]), { r: 3.5, width: 1.5 });
  // how fast each wave grows
  const sys = system(S);
  chart ||= Array.from({ length: Math.floor(n / 2) + 1 }, (_, s) => ({ s, ...growth(sys, s, n) }));
  const hi = Math.max(0.05, ...chart.map((q) => q.re)) * 1.3,
    f = box.frame({ l: w < 600 ? 14 : 34, t: H - low + 4, w: w - (w < 600 ? 28 : 56), h: low - 26 }, { x0: -0.5, x1: n / 2 + 0.5, y0: -hi * 1.1, y1: hi });
  f.begin();
  f.line([[f.x0, 0], [f.x1, 0]], { width: 1.5 });
  for (const q of chart) {
    const v = Math.max(f.y0, q.re),
      d = 0.36;
    if (q.re > 0) f.line([[q.s - d, 0], [q.s - d, v], [q.s + d, v], [q.s + d, 0]], { close: true, fill: q.im ? "ek" : "accent", width: 0 });
  }
  f.line(chart.map((q) => [q.s, q.re]), { color: "muted", width: 1.8 });
  f.end();
  const best = fastest(sys, n);
  if (best.re > 1e-6) f.dot(best.s, best.re, { r: 6, fill: "tile2" });
  const every = [1, 2, 5, 10, 20].find((v) => n / 2 / v <= 9);
  for (let s = 0; s <= n / 2; s += every) f.text(String(s), s, f.y0, { dy: 14, align: "center", size: 11, color: "muted" });
  f.text(box.t("c.growth"), f.x1, f.y1, { dx: -6, dy: 14, align: "right", size: 12, color: "muted" });
}

initBox(spec);
