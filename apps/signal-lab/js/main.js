// Signal Lab · main.js
// The signal is always at the bottom; above it one of four looks: spectrum with a filter, winding, transform in 3D, time–frequency.
import { initBox, arrowPx } from "../../kit/box.js";
import { play as playSound } from "../../kit/tone.js";
import { icon } from "../../kit/kit.js";
import STRINGS from "./strings.js";
import { T, N, FS, FMAX, times, build, spectrum, transform, turned, filtered, gain, timeFrequency, shortTime, sigmaAt, render, project, peaks, sampled, rebuilt, sampledSpectrum, alias } from "./model.js";

const MAX = 6;
const KINDS = ["sine", "square", "tri", "saw", "chirp"],
  ENVS = ["all", "gauss", "box"];
const seg = (id, label, options, more = {}) => ({ id, type: "seg", label, options: options.map((v) => ({ v, label: `${id}.${v}` })), default: options[0], ...more });
const num = (id, label, min, max, step, def, more = {}) => ({ id, type: "slider", label, min, max, step, decimals: step >= 1 ? 0 : step >= 0.1 ? 1 : 2, default: def, ...more });
const schema = [
  seg("view", "p.view", ["spec", "wind", "3d", "tf"]),
  { ...seg("kind", "p.kind", KINDS, { group: "part" }), type: "select" },
  num("f", "p.f", 0.5, 20, 0.1, 5, { unit: "Hz", group: "part" }),
  num("f2", "p.f2", 0.5, 20, 0.1, 15, { unit: "Hz", group: "part", showWhen: (s) => s.kind === "chirp" }),
  num("a", "p.a", 0, 1.5, 0.05, 1, { group: "part" }),
  seg("env", "p.env", ENVS, { group: "part" }),
  num("t0", "p.t0", -2, 2, 0.05, 0, { unit: "s", group: "part", showWhen: (s) => s.env !== "all" }),
  num("w", "p.w", 0.1, 3, 0.05, 1, { unit: "s", group: "part", showWhen: (s) => s.env !== "all" }),
  num("noise", "p.noise", 0, 1, 0.05, 0, { group: "noise" }),
  { id: "flt", type: "toggle", label: "lg.flt", default: true, group: "spec" },
  seg("shape", "p.shape", ["gauss", "box"], { group: "spec", showWhen: (s) => s.flt }),
  { id: "stop", type: "toggle", label: "p.stop", default: false, group: "spec", showWhen: (s) => s.flt },
  num("fc", "p.fc", 0, 20, 0.1, 5, { unit: "Hz", group: "spec", showWhen: (s) => s.flt }),
  num("fw", "p.fw", 0.2, 20, 0.1, 3, { unit: "Hz", group: "spec", showWhen: (s) => s.flt }),
  { id: "smp", type: "toggle", label: "lg.smp", default: false },
  num("rate", "p.rate", 4, 60, 0.5, 14, { unit: "Hz", group: "smp", showWhen: (s) => s.smp }),
  { id: "reim", type: "toggle", label: "lg.reim", default: false },
  num("nu", "p.nu", 0, FMAX, 0.01, 3, { unit: "Hz", group: "nu" }),
  { ...seg("how", "p.how", ["gabor", "double", "wave", "wigner"], { group: "tf" }), type: "select" },
  num("sigma", "p.sigma", 0.03, 0.8, 0.01, 0.2, { unit: "s", group: "tf" }),
  num("tw", "p.tw", -2, 2, 0.01, 0, { unit: "s", group: "tf" }),
];
const START = "sine,5,1,all;sine,9,0.6,all";
const HOME = { yaw: -2.2, pitch: 0.34 };
let parts = [],
  sel = 0,
  x = null, // the samples
  sp = [], // the spectrum
  coil = null, // the same, finer and with the clock from the beginning: the curve in 3D
  out = null, // after the filter
  few = null, // the signal measured a few times a second: { dots, back (rebuilt from them), sp }
  picture = null, // time–frequency
  cam = { ...HOME, k: 1 },
  from = null,
  heard = null; // the sound being played

const read = (s) =>
  s
    .split(";")
    .map((p) => p.split(","))
    .filter((p) => KINDS.includes(p[0]) && Number.isFinite(+p[1]))
    .slice(0, MAX)
    .map(([kind, f, a = 1, env = "all", t0 = 0, w = 1, f2 = 15]) => ({ kind, f: +f, a: +a, env: ENVS.includes(env) ? env : "all", t0: +t0 || 0, w: +w || 1, f2: +f2 || 15 }));
const write = () =>
  parts
    .map((c) => {
      const p = [c.kind, c.f, c.a, c.env, c.t0, c.w, c.f2].map((v) => (typeof v === "number" ? +v.toFixed(2) : v));
      return p.slice(0, c.kind === "chirp" ? 7 : c.env === "all" ? 4 : 6).join(",");
    })
    .join(";");
const PART = ["kind", "f", "a", "env", "t0", "w", "f2"];
const show = (S) => parts[sel] && PART.forEach((k) => (S[k] = parts[sel][k]));

function compute(S) {
  x = build(parts, S.noise);
  sp = spectrum(x);
  picture = coil = few = null;
  refilter(S);
}
const sampling = (S) => {
  if (few) return few;
  const dots = sampled(x, S.rate);
  return (few = { dots, back: rebuilt(dots, S.rate), sp: sampledSpectrum(dots, S.rate) });
};
const refilter = (S) => (out = S.flt ? filtered(x, S) : null);

function hush(box) {
  heard?.stop();
  heard = null;
  box.sync();
}

initBox({
  slug: "signal-lab",
  name: "Signal Lab",
  strings: STRINGS,
  schema,
  plane: null,
  theme: () => (picture = picture && { ...picture, sheet: null }),
  extra: { sig: { get: () => (write() === START ? "" : write() || "none"), set: (s) => ((parts = read(s || START)), (sel = 0)) } },
  init(box) {
    const { S } = box;
    document.getElementById("listen").addEventListener("click", () => {
      if (heard) return hush(box);
      heard = playSound(render(parts, S.noise, S.view === "spec" && S.flt ? S : null), 22050, {
        onEnd: () => {
          heard = null;
          box.sync();
        },
      });
      box.sync();
      box.redraw();
    });
    document.getElementById("parts").addEventListener("click", (e) => {
      const b = e.target.closest("button");
      if (!b) return;
      if (b.id === "add") {
        const f = [5, 8, 12, 3, 15, 7].find((q) => parts.every((c) => Math.abs(c.f - q) > 0.6)) || 10;
        parts.push({ kind: "sine", f, a: 0.7, env: "all", t0: 0, w: 1, f2: 15 });
        sel = parts.length - 1;
      } else sel = +b.dataset.i;
      show(S);
      box.changed("part");
    });
    document.getElementById("drop").addEventListener("click", () => {
      parts.splice(sel, 1);
      sel = Math.max(0, sel - 1);
      show(S);
      box.changed("part");
    });
  },
  change(id, box) {
    const { S } = box;
    if (id === null) show(S);
    else if (PART.includes(id) && parts[sel]) parts[sel][id] = S[id];
    if (id === null || id === "part" || id === "noise" || PART.includes(id)) compute(S);
    if (["flt", "shape", "stop", "fc", "fw"].includes(id)) refilter(S);
    if (id === "rate") few = null;
    if (id === "how" || id === "sigma") picture = null;
    if (id === "view" || PART.includes(id) || id === null) heard?.stop(), (heard = null);
  },
  sync(box) {
    const { S, t, fmtNum } = box;
    for (const el of document.querySelectorAll("[data-only]")) el.hidden = !el.dataset.only.split(" ").includes(S.view);
    document.getElementById("parts").innerHTML = parts.map((c, i) => `<button type="button" class="chip${i === sel ? " on" : ""}" data-i="${i}" aria-pressed="${i === sel}">${i + 1} · ${c.kind === "chirp" ? `${fmtNum(c.f, 1)}→${fmtNum(c.f2, 1)}` : fmtNum(c.f, 1)} Hz</button>`).join("") + (parts.length < MAX ? `<button type="button" class="chip" id="add" aria-label="${t("b.add")}">+</button>` : "");
    document.getElementById("drop").disabled = !parts.length;
    table(box);
    const b = document.getElementById("listen"),
      word = t(heard ? "b.hush" : "b.listen");
    if (b.dataset.now !== word) {
      b.dataset.now = word;
      b.innerHTML = icon(heard ? "still" : "sound");
      b.title = word;
      b.setAttribute("aria-label", word);
    }
  },
  // play sweeps what the view is about: the filter, the winding frequency, or the window
  step(dt, box) {
    const { S } = box;
    if (S.view === "tf") S.tw = +(((S.tw + 2 + dt * 0.6) % T) - 2).toFixed(3);
    else if (S.view === "spec") {
      S.flt = true;
      S.fc = +((S.fc + dt * 2) % 20).toFixed(3);
      refilter(S);
    } else S.nu = +((S.nu + dt * 0.8) % (FMAX - 2)).toFixed(3);
    box.tick = (box.tick || 0) + 1;
    if (box.tick % 6 === 0) box.sync();
  },
  restart: ({ S }) => {
    if (S.view === "tf") S.tw = -2;
    else if (S.view === "spec") {
      S.fc = 0;
      refilter(S);
    } else S.nu = 0;
  },
  fit: () => Object.assign(cam, HOME, { k: 1 }),
  wheel(f, x, y, box) {
    if (box.S.view !== "3d") return;
    cam.k = Math.min(5, Math.max(0.6, cam.k * f));
    box.redraw();
  },
  handles(box) {
    const { S } = box,
      R = rooms(box),
      list = [];
    if (S.view === "spec") {
      const f = specFrame(box, R.main);
      if (S.flt) list.push({ id: "fc", px: f.X(S.fc), py: f.t + 9, r: 11 }, { id: "fw", px: f.X(Math.min(FMAX, S.fc + S.fw / 2)), py: f.Y(f.y1 * 0.5), r: 9 });
      parts.forEach((c, i) => c.kind !== "chirp" && list.push({ id: i, px: f.X(c.f), py: f.Y(peak(c)), r: 9 }));
    } else if (S.view === "tf") {
      list.push({ id: "tw", px: timeFrame(box, R.time).X(S.tw), py: R.time.t + 8, r: 11 });
      list.push({ id: "tw", px: tfFrame(box, R.main).X(S.tw), py: R.main.t + 6, r: 11 });
    } else {
      const f = specFrame(box, R.small);
      list.push({ id: "nu", px: f.X(S.nu), py: f.Y(at(S.nu).m), r: 11 });
    }
    return list;
  },
  move(id, px, py, box) {
    const { S } = box,
      R = rooms(box),
      lim = (v, a, b) => Math.min(b, Math.max(a, +v.toFixed(2)));
    if (id === "tw") S.tw = lim(tfFrame(box, R.main).ix(px), -2, 2);
    else if (id === "nu") S.nu = lim(specFrame(box, R.small).ix(px), 0, FMAX);
    else {
      const f = specFrame(box, R.main);
      if (id === "fc") S.fc = lim(f.ix(px), 0, 20);
      else if (id === "fw") S.fw = lim(Math.abs(f.ix(px) - S.fc) * 2, 0.2, 20);
      else {
        const c = parts[id],
          k = peak({ ...c, a: 1 });
        c.f = +lim(f.ix(px), 0.5, 20).toFixed(1);
        c.a = lim(f.iy(py) / (k || 1), 0, 1.5);
        sel = id;
        show(S);
        compute(S);
        box.sync();
        return;
      }
      refilter(S);
    }
    box.sync();
  },
  drag(px, py, box, step) {
    const { S } = box,
      R = rooms(box);
    if (step === "start") {
      const strip = S.view === "wind" || S.view === "3d" ? R.small : null;
      if (strip && py > strip.t) {
        from = { nu: true };
        S.nu = Math.min(FMAX, Math.max(0, specFrame(box, strip).ix(px)));
        box.sync();
        return true;
      }
      if (S.view !== "3d") return false;
      from = { px, py, ...cam };
      return true;
    }
    if (step === "move" && from?.nu) {
      S.nu = Math.min(FMAX, Math.max(0, specFrame(box, R.small).ix(px)));
      box.sync();
    } else if (step === "move" && from) {
      cam.yaw = from.yaw - (px - from.px) * 0.008;
      cam.pitch = Math.max(-1.5, Math.min(1.5, from.pitch + (py - from.py) * 0.008));
    }
  },
  charts: {
    // the spectrum of the samples: the true one and its copies. A press moves half the rate
    copies: {
      range: ({ S, t }) => (S.smp ? { x0: 0, x1: FMAX, y0: 0, y1: Math.max(0.5, ...sp.map((q) => q.m), ...sampling(S).sp.map((q) => q[1])) * 1.12, dx: 4, labelX: "f (Hz)", labelY: t("sm.y") } : null),
      draw(f, { S, t }) {
        f.line([[0, 0], [S.rate / 2, 0], [S.rate / 2, f.y1], [0, f.y1]], { close: true, fill: "tile2", width: 0, alpha: 0.3 });
        f.line(sampling(S).sp, { color: "vel", width: 2 });
        f.line(sp.map((q) => [q.f, q.m]), { color: "accent", width: 2.6 });
        if (S.rate / 2 <= FMAX) {
          f.line([[S.rate / 2, 0], [S.rate / 2, f.y1]], { width: 1.5, dash: [5, 4] });
          f.text(t("sm.half"), S.rate / 2, f.y1, { dx: S.rate / 2 > FMAX / 2 ? -5 : 5, dy: 14, align: S.rate / 2 > FMAX / 2 ? "right" : "left", size: 12 });
        }
      },
      pick(px, y, box) {
        box.S.rate = Math.max(4, Math.min(48, Math.round(px * 4) / 2));
        box.changed("rate");
      },
    },
  },
  readout({ S, fmtNum, t }) {
    if (S.view === "spec")
      return S.flt
        ? [
            [t("r.band"), `${fmtNum(S.fc, 1)} ± ${fmtNum(S.fw / 2, 1)} Hz`],
            [t("r.kept"), `${fmtNum(out.kept * 100, 0)}%`],
          ]
        : [[t("r.top"), `${fmtNum(sp.reduce((a, b) => (b.m > a.m ? b : a)).f, 1)} Hz`]];
    if (S.view === "tf") {
      const s = S.how === "wave" ? sigmaAt("wave", S.sigma, 6) : S.sigma;
      return [
        ["Δt", `${fmtNum(s, 2)} s`],
        ["Δf", `${fmtNum(1 / (4 * Math.PI * s), 2)} Hz`],
      ];
    }
    const [re, im] = transform(x, S.nu);
    return [
      ["f", `${fmtNum(S.nu, 2)} Hz`],
      ["|F(f)|", fmtNum(Math.hypot(re, im), 2)],
    ];
  },
  draw(g, box) {
    const { S } = box,
      R = rooms(box);
    if (S.view === "spec") drawSpectrum(box, specFrame(box, R.main), true);
    if (S.view === "wind") drawWinding(box, R.main);
    if (S.view === "3d") draw3D(g, box, R.main);
    if (S.view === "tf") drawTF(g, box, tfFrame(box, R.main));
    if (R.small) drawSpectrum(box, specFrame(box, R.small), false);
    drawTime(box, timeFrame(box, R.time));
    if (heard) box.redraw();
  },
});

// ---------- where things are
function rooms({ S, w, h, up }) {
  const H = h - up,
    l = w < 600 ? 14 : 34,
    r = w < 600 ? 12 : 16,
    W = w - l - r,
    corner = w < 600 ? 180 : 170, // the buttons and the legend
    th = Math.max(76, H * 0.2),
    time = { l, t: H - th - 14, w: W, h: th };
  if (S.view === "spec" || S.view === "tf") return { time, main: { l, t: corner, w: W, h: time.t - corner - 30 } };
  const sh = Math.max(60, H * 0.15),
    small = { l, t: time.t - sh - 26, w: W, h: sh };
  return { time, small, main: { l: 0, t: 0, w, h: small.t - 12 } };
}
const timeFrame = (box, r) => {
  let m = 1;
  for (const v of x) m = Math.max(m, Math.abs(v));
  return box.frame(r, { x0: -T / 2, x1: T / 2, y0: -m * 1.08, y1: m * 1.08 });
};
const specFrame = (box, r) => {
  const m = Math.max(0.5, ...sp.map((q) => q.m)) * 1.15;
  return box.frame(r, { x0: 0, x1: FMAX, y0: box.S.reim && box.S.view === "spec" ? -m : 0, y1: m });
};
const tfFrame = (box, r) => box.frame(r, { x0: -T / 2, x1: T / 2, y0: 0, y1: FMAX });
const at = (f) => {
  const [re, im] = transform(x, f);
  return { re, im, m: Math.hypot(re, im) };
};
// height of the peak that a piece makes by itself
function peak(c) {
  const b = c.kind === "square" ? 4 / Math.PI : c.kind === "tri" ? 8 / Math.PI ** 2 : c.kind === "saw" ? 2 / Math.PI : 1;
  if (c.env === "all") return c.a * b;
  const a = Math.max(-2, c.t0 - (c.env === "box" ? c.w / 2 : 2 * c.w)),
    z = Math.min(2, c.t0 + (c.env === "box" ? c.w / 2 : 2 * c.w));
  return (c.a * b * Math.min(c.env === "box" ? Math.max(0, z - a) : (c.w / 2) * Math.sqrt(2 * Math.PI), T)) / T;
}
const unit = (f, s, side = "r") => f.text(s, side === "r" ? f.x1 : f.x0, f.y0, { dx: side === "r" ? -4 : 4, dy: -6, align: side === "r" ? "right" : "left", size: 12, color: "muted" });

function numbers(f, list, fmt = String) {
  for (const v of list) f.text(fmt(v), v, f.y0, { dy: 15, align: "center", size: 11, color: "muted" });
}

function drawTime(box, f) {
  const { S, C } = box,
    pts = (y) => Array.from(y, (v, i) => [times[i], v]),
    flt = S.view === "spec" && out;
  f.begin();
  f.grid({ y: false, labels: false, dx: 0.5 });
  f.line([[f.x0, 0], [f.x1, 0]], { width: 1 });
  f.line(pts(x), { color: flt ? "muted" : "pos", width: flt ? 1.2 : 2, alpha: flt ? 0.6 : 1 });
  if (flt) f.line(pts(out.x), { color: "accent", width: 2.4 });
  if (S.smp) {
    const { dots, back } = sampling(S);
    f.line(pts(back), { color: "vel", width: 2 });
    for (const [q, v] of dots) f.dot(q, v, { r: dots.length > 90 ? 2.5 : 4, fill: "vel", width: 1 });
  }
  if (S.view === "tf") {
    const s = S.sigma,
      bell = Array.from({ length: 121 }, (_, i) => {
        const t = S.tw + ((i - 60) / 20) * s;
        return [t, f.y1 * 0.92 * Math.exp(-((t - S.tw) ** 2) / (2 * s * s))];
      });
    f.line(bell, { color: "accent", width: 2.5 });
    f.line(bell.map(([t, v]) => [t, -v]), { color: "accent", width: 2.5 });
    f.line([[S.tw, f.y0], [S.tw, f.y1]], { color: "accent", width: 1.2, dash: [4, 4] });
  }
  const s = heard?.time();
  if (s != null) f.line([[s - 2, f.y0], [s - 2, f.y1]], { color: "ink", width: 2 });
  f.end();
  if (S.view === "tf") f.dot(S.tw, f.iy(f.t + 8), { r: 8, fill: "tile2" });
  numbers(f, [-2, -1, 0, 1]);
  f.text("t (s)", 2, f.y0, { dy: 15, align: "right", size: 11, color: "muted" });
}

function drawSpectrum(box, f, big) {
  const { S } = box;
  f.begin();
  if (big && S.flt) {
    const band = [];
    for (let i = 0; i <= 200; i++) band.push([(i / 200) * FMAX, f.y1 * 0.985 * gain(S, (i / 200) * FMAX)]);
    f.line([[0, 0], ...band, [FMAX, 0]], { close: true, fill: "tile2", width: 0, alpha: 0.45 });
    f.line(band, { width: 1.5 });
  }
  f.grid({ y: false, labels: false, dx: 2 });
  if (f.y0 < 0) f.line([[0, 0], [FMAX, 0]], { width: 1.2 });
  if (big && S.reim) {
    f.line(sp.map((q) => [q.f, q.re]), { color: "pos", width: 1.8 });
    f.line(sp.map((q) => [q.f, q.im]), { color: "ek", width: 1.8 });
  }
  if (big && S.flt) f.line(sp.map((q) => [q.f, q.m]), { color: "muted", width: 1.4 });
  f.line(sp.map((q) => [q.f, q.m * (big && S.flt ? gain(S, q.f) : 1)]), { color: "accent", width: big ? 3 : 2.2 });
  if (!big) f.line([[S.nu, 0], [S.nu, f.y1]], { color: "ink", width: 1.2, dash: [4, 4] });
  f.end();
  if (big) {
    parts.forEach((c, i) => c.kind !== "chirp" && f.dot(c.f, Math.min(f.y1, peak(c)), { r: i === sel ? 9 : 7, fill: i === sel ? "tile2" : "surface", width: 2.5 }));
    if (S.flt) {
      f.dot(S.fc, f.iy(f.t + 9), { r: 9, fill: "accent" });
      f.dot(Math.min(FMAX, S.fc + S.fw / 2), f.y1 * 0.5, { r: 7, fill: "surface" });
    }
  } else f.dot(S.nu, at(S.nu).m, { r: 9, fill: "tile2" });
  numbers(f, [0, 4, 8, 12, 16, 20]);
  f.text("f (Hz)", FMAX, f.y0, { dy: 15, align: "right", size: 11, color: "muted" });
  f.text("|F(f)|", 0, f.y1, { dx: 6, dy: 16, size: 13, color: "accent" });
}

// the signal wound around the origin nu times a second: its centre of mass is (half) the transform
function drawWinding(box, r) {
  const { S, w } = box;
  let m = 1;
  for (const v of x) m = Math.max(m, Math.abs(v));
  const phone = w < 600,
    top = phone ? 96 : 8,
    size = Math.min(r.h - top, phone ? w - 24 : w - 260 - 40),
    cx = phone ? w / 2 : Math.max(size / 2 + 12, (w - 232) / 2 + 20),
    f = box.frame({ l: cx - size / 2, t: top + (r.h - top - size) / 2, w: size, h: size }, { x0: -m * 1.05, x1: m * 1.05, y0: -m * 1.05, y1: m * 1.05 });
  for (const k of [0.5, 1]) f.circle(0, 0, k * m, { color: "gridline", width: 1.2 });
  f.line([[-m, 0], [m, 0]], { width: 1.2 });
  f.line([[0, -m], [0, m]], { width: 1.2 });
  const pts = [];
  for (let i = 0; i < N; i++) {
    // two points for each sample keep the curve round at high frequencies
    for (const s of [0, 0.5]) {
      const v = x[i] + s * ((x[i + 1] ?? x[i]) - x[i]),
        a = -2 * Math.PI * S.nu * (times[i] + T / 2 + s / FS);
      pts.push([v * Math.cos(a), v * Math.sin(a)]);
    }
  }
  f.line(pts, { color: "pos", width: 1.6 });
  const [re, im] = turned(transform(x, S.nu), S.nu);
  f.arrow(0, 0, re / 2, im / 2, { color: "accent", width: 4, head: 11 });
  f.dot(re / 2, im / 2, { r: 8, fill: "accent" });
}

// the transform as a curve in space: the frequency along the axis, real part up, imaginary part sideways
function draw3D(g, box, r) {
  const { S, C, w } = box,
    { ctx } = g,
    phone = w < 600,
    L = 4.6,
    m = Math.max(0.5, ...sp.map((q) => q.m)),
    top = Math.max(S.nu + 1, sp.findLast((q) => q.m > m * 0.12)?.f + 1.5 || FMAX), // up to where there is something to see
    k = Math.min(w / (phone ? 8.6 : 10), (r.h - (phone ? 90 : 0)) / 4) * cam.k,
    cx = w * (phone ? 0.5 : 0.52),
    cy = (phone ? 90 : 0) + (r.h - (phone ? 90 : 0)) * 0.56;
  coil ||= spectrum(x, 2400).map((q) => ((p) => ({ f: q.f, re: p[0], im: p[1], m: q.m }))(turned([q.re, q.im], q.f)));
  const P = (re, im, f) => {
    const [a, b, d] = project([(im / m) * 1.5, (re / m) * 1.5, (f / top) * 2 * L - L], cam.yaw, cam.pitch);
    return [cx + a * k, cy - b * k, d];
  };
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, w, r.t + r.h);
  ctx.clip();
  const line = (a, b, color, width, alpha = 1) => {
    ctx.globalAlpha = alpha;
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(a[0], a[1]);
    ctx.lineTo(b[0], b[1]);
    ctx.stroke();
    ctx.globalAlpha = 1;
  };
  const plate = [[-1.2, -1.2], [1.2, -1.2], [1.2, 1.2], [-1.2, 1.2]].map(([a, b]) => P(a * m, b * m, S.nu));
  // pieces of the curve and of the axis, from the back to the front, with the plate of the chosen frequency among them
  const items = [];
  for (let i = 1; i < coil.length && coil[i].f <= top; i++) {
    const a = coil[i - 1],
      b = coil[i],
      p = P(a.re, a.im, a.f),
      q = P(b.re, b.im, b.f);
    items.push({ d: (p[2] + q[2]) / 2, f: () => line(p, q, C.accent, 3) });
    const u = P(0, 0, a.f),
      v = P(0, 0, b.f);
    items.push({ d: (u[2] + v[2]) / 2, f: () => line(u, v, C.ink, 1.8) });
    if (i % 4 === 0 && b.m > m * 0.03) items.push({ d: (v[2] + q[2]) / 2, f: () => line(v, q, C.accent, 1.2, 0.4) });
  }
  items.push({
    d: P(0, 0, S.nu)[2] - 0.02,
    f() {
      ctx.beginPath();
      plate.forEach((p, i) => (i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1])));
      ctx.closePath();
      ctx.globalAlpha = 0.4;
      ctx.fillStyle = C.tile2;
      ctx.fill();
      ctx.globalAlpha = 1;
      ctx.strokeStyle = C.ink;
      ctx.lineWidth = 1.5;
      ctx.stroke();
    },
  });
  items.sort((a, b) => a.d - b.d).forEach((o) => o.f());
  const o = P(0, 0, S.nu),
    [re, im] = turned(transform(x, S.nu), S.nu),
    q = P(re, im, S.nu);
  arrowPx(ctx, o[0], o[1], q[0], q[1], C.ink, 3.5, 11);
  const start = P(0, 0, 0);
  for (const [name, p, c] of [["Re", P(1.25 * m, 0, 0), "pos"], ["Im", P(0, 1.25 * m, 0), "ek"]]) {
    arrowPx(ctx, start[0], start[1], p[0], p[1], C[c], 2.2, 8);
    g.text(name, p[0], p[1], { dx: 6, dy: -4, size: 14, color: c });
  }
  for (const f of [4, 8, 12, 16, 20].filter((v) => v < top)) {
    const p = P(0, 0, f);
    g.text(String(f), p[0], p[1], { dy: 16, align: "center", size: 11, color: "muted" });
  }
  ctx.restore();
}

function drawTF(g, box, f) {
  const { S, C } = box,
    { ctx } = g;
  picture ||= timeFrequency(x, S.how, S.sigma);
  if (!picture.sheet) {
    const { cols, rows, v } = picture,
      c = Object.assign(document.createElement("canvas"), { width: cols, height: rows }),
      k = c.getContext("2d"),
      im = k.createImageData(cols, rows),
      up = rgb(C.accent),
      down = rgb(C.ep);
    for (let j = 0; j < rows; j++)
      for (let i = 0; i < cols; i++) {
        const q = v[j * cols + i],
          o = ((rows - 1 - j) * cols + i) * 4;
        im.data.set(q >= 0 ? up : down, o);
        im.data[o + 3] = 255 * Math.min(1, Math.abs(q)) ** 0.8;
      }
    k.putImageData(im, 0, 0);
    picture.sheet = c;
  }
  f.begin();
  ctx.imageSmoothingEnabled = true;
  ctx.drawImage(picture.sheet, f.l, f.t, f.w, f.h);
  f.grid({ labels: false, dx: 0.5, dy: 4, axes: false });
  f.line([[S.tw, 0], [S.tw, FMAX]], { color: "ink", width: 1.5, dash: [5, 4] });
  if (S.how !== "wigner") {
    // the spectrum seen through the window, standing on its line
    const slice = [];
    let top = 0.3;
    for (let i = 0; i <= 160; i++) {
      const q = (i / 160) * FMAX,
        v = S.how === "double" ? Math.sqrt(shortTime(x, S.tw, q, S.sigma * 2) * shortTime(x, S.tw, q, S.sigma / 2)) : shortTime(x, S.tw, q, sigmaAt(S.how, S.sigma, q));
      top = Math.max(top, v);
      slice.push([v, q]);
    }
    const side = S.tw > 1 ? -1 : 1;
    f.line(slice.map(([v, q]) => [S.tw + (side * v * 0.7) / Math.max(1, picture.top), q]), { color: "ink", width: 2 });
  }
  f.end();
  f.dot(S.tw, f.iy(f.t + 6), { r: 8, fill: "tile2" });
  for (const v of [4, 8, 12, 16, 20]) f.text(String(v), -2, v, { dx: 5, dy: 4, size: 11, color: "ink" });
  f.text("f (Hz)", -2, FMAX, { dx: 5, dy: 15, size: 12, color: "ink" });
}
function rgb(css) {
  const c = Object.assign(document.createElement("canvas"), { width: 1, height: 1 }).getContext("2d");
  c.fillStyle = css;
  c.fillRect(0, 0, 1, 1);
  return [...c.getImageData(0, 0, 1, 1).data];
}

// the peaks in a table, and what they become when the signal is measured only a few times a second
function table(box) {
  const { S, t, fmtNum } = box,
    list = peaks(sp),
    half = S.rate / 2,
    low = list.filter((q) => q.f > half);
  document.getElementById("peaks").innerHTML = list.length
    ? `<thead><tr><th>f (Hz)</th><th>|F(f)|</th><th>${t("pk.period")}</th>${S.smp ? `<th>${t("pk.seen")}</th>` : ""}</tr></thead><tbody>` +
      list.map((q) => `<tr${S.smp && q.f > half ? ' class="cur"' : ""}><td>${fmtNum(q.f, 2)}</td><td>${fmtNum(q.m, 2)}</td><td>${fmtNum(1 / q.f, 3)}</td>${S.smp ? `<td>${fmtNum(alias(q.f, S.rate), 2)}</td>` : ""}</tr>`).join("") +
      "</tbody>"
    : "";
  document.getElementById("says").textContent = !S.smp ? t("sm.off") : low.length ? t("sm.bad", { h: fmtNum(half, 2), f: fmtNum(low[0].f, 1), a: fmtNum(alias(low[0].f, S.rate), 1) }) : t("sm.good", { h: fmtNum(half, 2) });
}
