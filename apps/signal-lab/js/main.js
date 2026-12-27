// Signal Lab · main.js
// A signal made of pieces, and three ways to look at it: how the transform is made (winding, curve in 3D, spectrum), what a
// filter does, time and frequency together. The state is in S (kit/box.js) and in `lab`; the plots are in draw.js.
import { initBox } from "../../kit/box.js";
import { play as playSound } from "../../kit/tone.js";
import { icon } from "../../kit/kit.js";
import STRINGS from "./strings.js";
import { T, FMAX, KINDS, ENVS, FIELDS, read, write, build, spectrum, transform, filtered, render, peaks, sampled, rebuilt, sampledSpectrum, alias, peakOf } from "./model.js";
import { initParts, another } from "./parts.js";
import { HOME, draw, rooms, frames, summit, spot, edges, blur } from "./draw.js";

const seg = (id, label, options, more = {}) => ({ id, type: "seg", label, options: options.map((v) => ({ v, label: `${id}.${v}` })), default: options[0], ...more });
const num = (id, label, min, max, step, def, more = {}) => ({ id, type: "slider", label, min, max, step, decimals: step >= 1 ? 0 : step >= 0.1 ? 1 : 2, default: def, ...more });
const some = (s) => s.env !== "all";
const schema = [
  seg("view", "p.view", ["ft", "spec", "tf"]),
  // the open piece: its values are copied here while it is open
  seg("kind", "p.kind", KINDS),
  seg("env", "p.env", ENVS),
  num("f", (s) => (s.kind === "chirp" ? "p.f1" : "p.f"), 0.5, 20, 0.1, 5, { type: "dial", unit: "Hz", group: "part" }),
  num("f2", "p.f2", 0.5, 20, 0.1, 15, { type: "dial", unit: "Hz", group: "part", showWhen: (s) => s.kind === "chirp" }),
  num("a", "p.a", 0, 1.5, 0.05, 1, { type: "dial", group: "part" }),
  num("ph", "p.ph", -180, 180, 5, 0, { type: "dial", turn: true, unit: "°", group: "part" }),
  num("t0", (s) => (s.env === "note" ? "p.t1" : "p.t0"), -2, 2, 0.05, 0, { type: "number", unit: "s", group: "part", showWhen: some }),
  num("w", "p.w", 0.1, 3, 0.05, 1, { type: "number", unit: "s", group: "part", showWhen: some }),
  num("noise", "p.noise", 0, 1, 0.05, 0, { group: "noise" }),
  { id: "each", type: "toggle", label: "lg.each", default: false },
  { id: "smp", type: "toggle", label: "lg.smp", default: false },
  num("rate", "p.rate", 4, 60, 0.5, 14, { unit: "Hz", group: "smp", showWhen: (s) => s.smp }),
  { id: "reim", type: "toggle", label: "lg.reim", default: false },
  // the filter
  { id: "flt", type: "toggle", label: "lg.flt", default: true, group: "spec" },
  {
    id: "range", type: "band", label: "p.band", min: 0, max: FMAX, step: 0.1, decimals: 1, unit: "Hz", gap: 0.2, ids: ["fc", "fw"], group: "spec", showWhen: (s) => s.flt,
    get: (s) => [Math.max(0, s.fc - s.fw / 2), Math.min(FMAX, s.fc + s.fw / 2)],
    put(s, a, b) {
      s.fc = +((a + b) / 2).toFixed(2);
      s.fw = +(b - a).toFixed(2);
    },
  },
  num("fc", "p.fc", 0, FMAX, 0.05, 5, { within: "range", group: "spec" }),
  num("fw", "p.fw", 0.2, FMAX, 0.05, 3, { within: "range", group: "spec" }),
  seg("shape", "p.shape", ["gauss", "box"], { group: "spec", showWhen: (s) => s.flt }),
  { id: "stop", type: "toggle", label: "p.stop", default: false, group: "spec", showWhen: (s) => s.flt },
  // the two cursors of all the views, inside the integral they belong to
  { id: "int", type: "formula", group: "ft", parts: () => ["F(", { id: "nu" }, ") = ∫ x(t) e", { sup: ["−2πi·", { id: "nu" }, " t"] }, " dt"] },
  seg("run", "p.run", ["f", "t"], { group: "ft" }),
  { id: "int2", type: "formula", small: true, group: "tf", parts: () => ["∫ x(t) w(t ", { id: "tw", neg: true, color: "accent" }, ") e", { sup: ["−2πi·", { id: "nu" }, " t"] }, " dt"] },
  num("nu", "p.nu", 0, FMAX, 0.01, 5, { within: "int" }),
  num("tw", "p.tw", -2, 2, 0.01, 0, { within: "int2" }),
  num("sigma", "p.sigma", 0.03, 0.8, 0.01, 0.2, { unit: "s", group: "tf" }),
  { ...seg("how", "p.how", ["gabor", "double", "wave", "wigner"], { group: "tf" }), type: "select" },
];
const START = "sine,5,1,all;sine,9,0.6,all";
const PART = FIELDS.filter((k) => k !== "off");
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

// what all the views share, worked out only when asked for
const lab = {
  parts: [],
  sel: 0,
  ver: 0,
  x: null, // the samples
  maxX: 1,
  sp: [], // the spectrum
  maxSp: 0.5,
  summits: [],
  out: null, // after the filter
  coil: null, // the spectrum, finer and with the clock from the beginning: the curve in 3D
  coiled: null, // the wound signal at the frequency nu
  picture: null, // time–frequency
  seenCache: null,
  painted: 0, // when, in ms
  cam: { ...HOME, k: 1 },
  swap: false, // on a phone: the 3D curve large and the winding small
  touched: -1, // the piece whose values are being changed
  heard: null, // the sound being played
  one: new Map(),
  /** One piece alone. */
  alone: (i) => lab.one.get(i) || lab.one.set(i, build([lab.parts[i]])).get(i),
  /** The transform at the frequency nu. */
  now: () => (lab.at ||= transform(lab.x, S.nu)),
  /** The signal measured a few times a second: { dots, back (rebuilt from them), sp }. */
  few() {
    if (lab.less) return lab.less;
    const dots = sampled(lab.x, S.rate),
      sp = sampledSpectrum(dots, S.rate);
    let maxSp = 0.5;
    for (let i = 0; i < sp.length; i++) if (sp[i][1] > maxSp) maxSp = sp[i][1];
    return (lab.less = { dots, back: rebuilt(dots, S.rate), sp, maxSp });
  },
};
let S = null,
  cards = null,
  from = null,
  calm = 0;

const show = () => lab.parts[lab.sel] && PART.forEach((k) => (S[k] = lab.parts[lab.sel][k]));
function compute() {
  lab.ver++;
  lab.x = build(lab.parts.filter((c) => !c.off), S.noise);
  let maxX = 1;
  for (let i = 0; i < lab.x.length; i++) {
    const v = Math.abs(lab.x[i]);
    if (v > maxX) maxX = v;
  }
  lab.maxX = maxX;
  lab.sp = spectrum(lab.x);
  let maxSp = 0.5;
  for (let i = 0; i < lab.sp.length; i++) if (lab.sp[i].m > maxSp) maxSp = lab.sp[i].m;
  lab.maxSp = maxSp;
  lab.summits = lab.parts.map((c) => summit(c));
  lab.picture = lab.seenCache = lab.coil = lab.coiled = lab.less = lab.at = null;
  lab.one.clear();
  refilter();
}
const refilter = () => (lab.out = S.flt ? filtered(lab.x, S) : null);
const turn = () => (lab.coiled = lab.at = null);
/** The piece being changed shows alone, in its colour, over the signal; a moment later the signal is whole again. */
function touch(box, i) {
  lab.touched = i;
  clearTimeout(calm);
  calm = setTimeout(() => {
    lab.touched = -1;
    box.redraw();
  }, 1100);
}
function hush() {
  lab.heard?.stop();
  lab.heard = null;
}

initBox({
  slug: "signal-lab",
  name: "Signal Lab",
  strings: STRINGS,
  schema,
  plane: null,
  theme: () => {
    if (lab.picture) lab.picture.sheet = null;
    cards?.paint(true);
  },
  extra: {
    sig: {
      get: () => ((s) => (s === START ? "" : s || "none"))(write(lab.parts)),
      set(s) {
        lab.parts = read(s || START).map((c, i) => ({ ...c, tint: i }));
        lab.sel = 0;
      },
    },
  },
  init(box) {
    S = box.S;
    const to = (id) => {
      show();
      box.changed(id);
    };
    cards = initParts(
      document.getElementById("parts"),
      document.getElementById("edit"),
      lab,
      {
        select(i) {
          lab.sel = i;
          touch(box, i);
          to("sel");
        },
        remove(i) {
          lab.parts.splice(i, 1);
          if (lab.sel > i || lab.sel >= lab.parts.length) lab.sel = Math.max(0, lab.sel - 1);
          lab.touched = -1;
          to("part");
        },
        mute(i) {
          lab.parts[i].off = lab.parts[i].off ? 0 : 1;
          to("part");
        },
        add() {
          lab.parts.push(another(lab.parts));
          lab.sel = lab.parts.length - 1;
          touch(box, lab.sel);
          to("part");
        },
        set(now) {
          Object.assign(lab.parts[lab.sel], now);
          touch(box, lab.sel);
          to("part");
        },
      },
      box,
    );
    document.getElementById("listen").addEventListener("click", () => {
      if (lab.heard) hush();
      else
        lab.heard = playSound(render(lab.parts.filter((c) => !c.off), S.noise, S.view === "spec" && S.flt ? S : null), 22050, {
          onEnd: () => {
            lab.heard = null;
            box.sync();
          },
        });
      box.sync();
      box.redraw();
    });
  },
  change(id, box) {
    S = box.S;
    if (id === null) show();
    else if (PART.includes(id) && lab.parts[lab.sel]) {
      lab.parts[lab.sel][id] = S[id];
      touch(box, lab.sel);
    }
    if (id === null || id === "part" || id === "noise" || PART.includes(id)) compute();
    if (["flt", "shape", "stop", "fc", "fw"].includes(id)) refilter();
    if (id === "nu") turn();
    if (id === "rate") lab.less = null;
    if (id === "how" || id === "sigma") lab.picture = null;
    if (id === "view" || id === "part" || id === null || PART.includes(id)) hush();
  },
  sync(box) {
    const { t } = box;
    for (const el of document.querySelectorAll("[data-only]")) el.hidden = !el.dataset.only.split(" ").includes(S.view);
    cards?.sync();
    table(box);
    const b = document.getElementById("listen"),
      word = t(lab.heard ? "b.hush" : "b.listen");
    if (b.dataset.now !== word) {
      b.dataset.now = word;
      b.innerHTML = icon(lab.heard ? "mute" : "sound");
      b.title = word;
      b.setAttribute("aria-label", word);
    }
  },
  // play moves what the view is about: the frequency or the time of the winding, the filter, the window
  step(dt, box) {
    if (S.view === "tf" || (S.view === "ft" && S.run === "t")) S.tw = +(((S.tw + 2 + dt * 0.6) % T) - 2).toFixed(3);
    else if (S.view === "spec") {
      S.flt = true;
      S.fc = +((S.fc + dt * 2) % 20).toFixed(3);
      refilter();
    } else {
      S.nu = +((S.nu + dt * 0.8) % (FMAX - 2)).toFixed(3);
      turn();
    }
    box.tick = (box.tick || 0) + 1;
    if (box.tick % 6 === 0) box.sync();
  },
  restart() {
    if (S.view === "tf" || (S.view === "ft" && S.run === "t")) S.tw = -2;
    else if (S.view === "spec") {
      S.fc = 0;
      refilter();
    } else {
      S.nu = 0;
      turn();
    }
  },
  fit: () => Object.assign(lab.cam, HOME, { k: 1 }),
  wheel(f, x, y, box) {
    if (S.view !== "ft") return;
    lab.cam.k = clamp(lab.cam.k * f, 0.6, 5);
    box.redraw();
  },
  handles(box) {
    const R = rooms(box, lab),
      time = frames.time(box, R.after || R.time, lab),
      list = [{ id: "tw", px: time.X(S.tw), py: time.t + time.h, r: 10 }];
    if (R.sp) {
      const f = frames.sp(box, R.sp, lab),
        foot = f.t + f.h;
      if (S.view === "ft") list.push({ id: "nu", px: f.X(S.nu), py: foot, r: 10 });
      else if (S.flt) list.push({ id: "fc", px: f.X(S.fc), py: foot, r: 10 }, ...edges(S).map((x) => ({ id: "fw", px: f.X(x), py: f.Y(f.y1 * 0.5), r: 9 })));
      lab.parts.forEach((c, i) => {
        const q = lab.summits ? lab.summits[i] : summit(c);
        if (q) list.push({ id: i, px: f.X(q[0]), py: f.Y(Math.min(f.y1, q[1])), r: 9 });
      });
    }
    if (R.main) {
      const f = frames.tf(box, R.main);
      list.push({ id: "both", px: f.X(S.tw), py: f.Y(S.nu), r: 9 });
      lab.parts.forEach((c, i) => {
        const q = spot(c);
        if (q) list.push({ id: i, px: f.X(q[0]), py: f.Y(q[1]), r: 9 });
      });
    }
    return list;
  },
  move(id, px, py, box) {
    const R = rooms(box, lab),
      sp = R.sp && frames.sp(box, R.sp, lab),
      set = (k, v, a, b, d = 2) => (S[k] = +clamp(v, a, b).toFixed(d));
    if (id === "tw") set("tw", frames.time(box, R.time, lab).ix(px), -2, 2);
    else if (id === "nu") set("nu", sp.ix(px), 0, FMAX), turn();
    else if (id === "both") {
      const f = frames.tf(box, R.main);
      set("tw", f.ix(px), -2, 2);
      set("nu", f.iy(py), 0, FMAX);
      turn();
    } else if (id === "fc") set("fc", sp.ix(px), 0, FMAX, 1), refilter();
    else if (id === "fw") set("fw", Math.abs(sp.ix(px) - S.fc) * 2, 0.2, FMAX, 1), refilter();
    else {
      const c = lab.parts[id];
      lab.sel = id;
      if (sp) {
        c.f = +clamp(sp.ix(px), 0.5, 20).toFixed(1);
        c.a = +clamp(sp.iy(py) / (peakOf({ ...c, a: 1 }) || 1), 0, 1.5).toFixed(2);
      } else {
        const f = frames.tf(box, R.main),
          y = f.iy(py);
        if (c.env !== "all") c.t0 = +clamp(f.ix(px) - (c.env === "note" ? 0.06 * c.w : 0), -2, 2).toFixed(2);
        if (c.kind === "chirp") {
          // the whole ramp goes up and down
          const d = clamp(y - spot(c)[1], 0.5 - Math.min(c.f, c.f2), 20 - Math.max(c.f, c.f2));
          c.f = +(c.f + d).toFixed(1);
          c.f2 = +(c.f2 + d).toFixed(1);
        } else c.f = +clamp(y, 0.5, 20).toFixed(1);
      }
      touch(box, id);
      show();
      compute();
    }
    box.sync();
  },
  // a press on a dot opens its piece
  drop(id, box) {
    if (typeof id !== "number" || id === lab.sel) return;
    lab.sel = id;
    touch(box, id);
    show();
  },
  drag(px, py, box, step) {
    const R = rooms(box, lab),
      inside = (r) => r && px >= r.l && px <= r.l + r.w && py >= r.t && py <= r.t + r.h + 16;
    if (step === "start") {
      const id = inside(R.after) || inside(R.time) ? "tw" : S.view === "ft" && inside(R.sp) ? "nu" : inside(R.main) ? "both" : null;
      if (id) {
        from = { id };
        this.move(id, px, py, box);
        return true;
      }
      if (S.view !== "ft" || (R.small && inside(R.small)) || !inside(R.low ? lab.swap && R.geo : R.space)) return false;
      from = { px, py, ...lab.cam };
      return true;
    }
    if (step !== "move" || !from) return;
    if (from.id) return this.move(from.id, px, py, box);
    lab.cam.yaw = from.yaw - (px - from.px) * 0.008;
    lab.cam.pitch = clamp(from.pitch + (py - from.py) * 0.008, -1.5, 1.5);
  },
  // on a phone the small picture and the large one change places
  tap(px, py, box) {
    const R = rooms(box, lab),
      r = R.small || (R.low && R.geo);
    if (S.view !== "ft" || !r || px < r.l || px > r.l + r.w || py < r.t || py > r.t + r.h) return;
    lab.swap = !lab.swap;
    box.redraw();
  },
  charts: {
    // the spectrum of the samples: the true one and its copies. A press moves half the rate
    copies: {
      key: ({ S }) => `${lab.ver}|${S.smp}|${S.rate}`,
      range: ({ S, t }) => (S.smp ? { x0: 0, x1: FMAX, y0: 0, y1: Math.max(lab.maxSp, lab.few().maxSp) * 1.12, dx: 4, labelX: "f (Hz)", labelY: t("sm.y") } : null),
      draw(f, { S, t }) {
        f.line([[0, 0], [S.rate / 2, 0], [S.rate / 2, f.y1], [0, f.y1]], { close: true, fill: "tile2", width: 0, alpha: 0.3 });
        f.line(lab.few().sp, { color: "ink", width: 1.6, dash: [5, 3] });
        f.line(lab.sp.map((q) => [q.f, q.m]), { color: "accent", width: 2.6 });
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
  readout({ fmtNum, t }) {
    if (S.view === "ft")
      return [
        ["f", `${fmtNum(S.nu, 2)} Hz`],
        ["|F(f)|", fmtNum(Math.hypot(...lab.now()), 2)],
      ];
    if (S.view === "spec")
      return S.flt
        ? [
            [t("r.band"), `${fmtNum(S.fc, 1)} ± ${fmtNum(S.fw / 2, 1)} Hz`],
            [t("r.kept"), `${fmtNum(lab.out.kept * 100, 0)}%`],
          ]
        : [[t("r.top"), `${fmtNum(lab.sp.reduce((a, b) => (b.m > a.m ? b : a)).f, 1)} Hz`]];
    const [dt, df] = blur(S);
    return S.how === "gabor" || S.how === "wave"
      ? [
          ["Δt", `${fmtNum(dt, 2)} s`],
          ["Δf", `${fmtNum(df, 2)} Hz`],
        ]
      : [
          ["t", `${fmtNum(S.tw, 2)} s`],
          ["f", `${fmtNum(S.nu, 2)} Hz`],
        ];
  },
  draw(g, box) {
    draw(g, box, lab);
    if (lab.heard) box.redraw();
  },
});

let tableSp = null,
  tableKey = "";
// the peaks in a table, and what they become when the signal is measured only a few times a second
function table(box) {
  if (document.getElementById("pane-data")?.hidden) return;
  const { S, t, fmtNum, getLang } = box,
    key = `${S.smp}|${S.rate}|${getLang()}`;
  if (tableSp === lab.sp && tableKey === key) return;
  tableSp = lab.sp;
  tableKey = key;
  const list = peaks(lab.sp),
    half = S.rate / 2,
    low = list.filter((q) => q.f > half);
  document.getElementById("peaks").innerHTML = list.length
    ? `<thead><tr><th>f (Hz)</th><th>|F(f)|</th><th>${t("pk.period")}</th>${S.smp ? `<th>${t("pk.seen")}</th>` : ""}</tr></thead><tbody>` +
      list.map((q) => `<tr${S.smp && q.f > half ? ' class="cur"' : ""}><td>${fmtNum(q.f, 2)}</td><td>${fmtNum(q.m, 2)}</td><td>${fmtNum(1 / q.f, 3)}</td>${S.smp ? `<td>${fmtNum(alias(q.f, S.rate), 2)}</td>` : ""}</tr>`).join("") +
      "</tbody>"
    : "";
  document.getElementById("says").textContent = !S.smp ? t("sm.off") : low.length ? t("sm.bad", { h: fmtNum(half, 2), f: fmtNum(low[0].f, 1), a: fmtNum(alias(low[0].f, S.rate), 1) }) : t("sm.good", { h: fmtNum(half, 2) });
}
