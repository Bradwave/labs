// Tuning Lab · main.js
// Each key hangs from the pitch it plays: drag it and its note changes. Keys: a w s e d f t g y h u j k.
import { initBox } from "../../kit/box.js";
import { note, audio } from "../../kit/tone.js";
import { store, sound } from "../../kit/kit.js";
import STRINGS from "./strings.js";
import { TEMPERAMENTS, shuffled, isBlack, cents, ratio, nearest, beats, fifths, thirds, TUNES, place, quality, EAR, question, progress } from "./model.js";

const NAMES = { it: ["Do", "Do♯", "Re", "Mi♭", "Mi", "Fa", "Fa♯", "Sol", "Sol♯", "La", "Si♭", "Si"], en: ["C", "C♯", "D", "E♭", "E", "F", "F♯", "G", "G♯", "A", "B♭", "B"] };
// keys are ivory and ebony in the dark theme too
const IVORY = "#FFFDF8",
  EBONY = "#1D1A18";
const KEYS = "awsedftgyhujk";
const list = (id, label, vals, more = {}) => ({ id, type: "seg", label, options: vals.map((v) => ({ v, label: `${id}.${v}` })), default: vals[0], ...more });
const schema = [
  list("view", "p.view", ["keys", "circle"]),
  { ...list("temp", "p.temp", [...Object.keys(TEMPERAMENTS), "own"]), type: "select" },
  { ...list("tune", "p.tune", Object.keys(TUNES), { group: "play" }) },
  { id: "root", type: "select", label: "p.root", options: Array.from({ length: 12 }, (_, v) => ({ v, label: `root.${v}` })), default: 0, group: "play" },
  { id: "pace", type: "dial", label: "p.pace", min: 60, max: 240, step: 10, decimals: 0, default: 130, group: "play" },
  { id: "base", type: "dial", label: "p.base", unit: "Hz", min: 130, max: 400, step: 0.1, decimals: 1, default: 261.6, group: "play" },
  { id: "ear", type: "select", label: "ea.which", options: ["mix", ...EAR.map((r) => r.join("/"))].map((v) => ({ v, label: v === "mix" ? "ea.mix" : v })), default: "3/2", group: "ear" },
  { id: "hold", type: "toggle", label: "lg.hold", default: false },
  { id: "pure", type: "toggle", label: "lg.pure", default: true },
  { id: "even", type: "toggle", label: "lg.even", default: false },
];
let tune = [...TEMPERAMENTS.equal],
  given = "",
  tuneVer = 0,
  triesVer = 0,
  beatEnv = new Float32Array(0);
const on = new Map(); // key (0 to 12) → the note that sounds
let pair = [], // the last keys pressed, to compare
  song = null, // { i, next }
  ring = [], // notes of the song
  drag = null,
  box = null,
  ask = null, // tuning by ear: the question, with what sounds and where the player has put the high note
  tries = [], // attempts on this device: { r: "3/2", e: error in cents, at }
  gone = null, // the ones just cleared
  tempsKey = "",
  earKey = "",
  sumsKey = "";
const $ = (id) => document.getElementById(id);

const hz = (i) => box.S.base * ratio(place(tune, i));
const names = () => NAMES[box.getLang()] || NAMES.en;
const name = (i) => names()[((i % 12) + 12) % 12];

function press(i) {
  if (on.has(i)) return;
  on.set(i, note(hz(i), { gain: 0.14 }));
  pair = [...pair.filter((k) => k !== i), i].slice(-4);
  box.redraw();
}
function release(i) {
  on.get(i)?.stop();
  on.delete(i);
  box.redraw();
}
function silence() {
  for (const i of [...on.keys()]) release(i);
  ring.forEach((n) => n.stop());
  ring = [];
}
// a short chord, for the circle
function sample(list) {
  silence();
  ring = list.map((i) => note(hz(i), { gain: 0.13, seconds: 1.8 }));
  pair = list.map((i) => (i > 12 ? i - 12 : i));
}

// ---------- where things are
function rooms({ w, h, up }) {
  const phone = w < 600,
    H = h - up,
    l = phone ? 26 : 46,
    line = phone ? 176 : 236,
    low = 104;
  return { phone, H, l, W: w - 2 * l, line, bottom: H - low, low };
}
const lane = (r) => (r.W / 13) * 0.98;
const X = (r, c) => r.l + lane(r) / 2 + (c / 1200) * (r.W - lane(r));
function keyRect(r, i) {
  const c = place(tune, i),
    x = X(r, c),
    half = (lane(r) * (isBlack(i) ? 0.84 : 0.94)) / 2,
    top = r.line + 34,
    long = r.bottom - top;
  return { x, l: x - half, w: 2 * half, t: top, h: isBlack(i) ? long * 0.62 : long };
}
function keyAt(r, x, y) {
  let hit = -1;
  for (const black of [true, false])
    for (let i = 12; i >= 0 && hit < 0; i--) {
      if (isBlack(i) !== black) continue;
      const k = keyRect(r, i);
      if (x >= k.l && x <= k.l + k.w && y >= r.line - 14 && y <= k.t + k.h) hit = i;
    }
  return hit;
}
const circle = (b) => {
  const { w, h, up } = b,
    phone = w < 600,
    top = phone ? 130 : 10,
    H = h - up,
    R = Math.min((H - top - 20) / 2, phone ? w / 2 - 8 : (w - 236) / 2) * 0.72;
  return { cx: phone ? w / 2 : Math.max((w - 220) / 2, R * 1.4), cy: top + (H - top) / 2, R };
};
const spot = (c, k, r) => {
  const a = (k / 12) * 2 * Math.PI - Math.PI / 2;
  return [c.cx + r * Math.cos(a), c.cy + r * Math.sin(a)];
};

initBox({
  slug: "tuning-lab",
  name: "Tuning Lab",
  strings: STRINGS,
  schema,
  plane: null,
  extra: {
    own: { get: () => (box?.S.temp === "own" ? tune.slice(1).map((c) => c.toFixed(1)).join(",") : ""), set: (s) => (given = s) },
  },
  init(b) {
    box = b;
    document.getElementById("mix").addEventListener("click", () => {
      tune = shuffled();
      tuneVer++;
      silence();
      b.S.temp = "own";
      b.changed("mix");
    });
    addEventListener("keyup", (e) => {
      const i = KEYS.indexOf(e.key.toLowerCase());
      if (i >= 0 && !b.S.hold) release(i);
    });
    addEventListener("blur", () => !b.S.hold && silence());
    ear(b);
  },
  key(e) {
    const i = e.key.length === 1 ? KEYS.indexOf(e.key.toLowerCase()) : -1;
    if (i < 0) return false;
    if (!e.repeat) box.S.hold && on.has(i) ? release(i) : press(i);
    return true;
  },
  change(id, b) {
    box = b;
    const { S } = b;
    if (id === "temp" || id === null) {
      if (TEMPERAMENTS[S.temp]) tune = [...TEMPERAMENTS[S.temp]];
      else if (id === null) {
        const v = given.split(",").map(Number);
        if (v.length === 11 && v.every(Number.isFinite)) tune = [0, ...v.map((c) => Math.min(1250, Math.max(-50, c)))];
      }
      tuneVer++;
      for (const [i, n] of on) n.set(hz(i));
    }
    if (id === "base") for (const [i, n] of on) n.set(hz(i));
    if (id === "hold" && !S.hold) silence();
    if (id === "view") silence();
    if (id === "ear" || id === null) stopEar();
    if (id === "tune" || id === "root") {
      song = null;
      ring.forEach((n) => n.stop());
      ring = [];
      b.play(false);
    }
  },
  charts: {
    // each attempt with its sign: above zero the note was left too high
    tries: {
      key: () => `${triesVer}|${tries.length}`,
      range({ t }) {
        if (!tries.length) return null;
        const list = tries.slice(-40),
          m = Math.min(50, Math.max(6, ...list.map((a) => Math.abs(a.e) * 1.15)));
        return { x0: 0, x1: Math.max(11, list.length + 1), y0: -m, y1: m, labelX: t("ea.x"), labelY: t("ea.y") };
      },
      draw(f) {
        const list = tries.slice(-40);
        f.line([[0, -5], [f.x1, -5], [f.x1, 5], [0, 5]], { close: true, fill: "vel", width: 0, alpha: 0.18 });
        f.line([[0, 0], [f.x1, 0]], { width: 1.5 });
        list.forEach((a, i) => {
          f.line([[i + 1, 0], [i + 1, a.e]], { color: "muted", width: 1.5 });
          f.dot(i + 1, Math.max(f.y0, Math.min(f.y1, a.e)), { r: 5, fill: Math.abs(a.e) < 5 ? "vel" : Math.abs(a.e) < 12 ? "ek" : "err" });
        });
      },
    },
  },
  csv: ({ t }) => ({ name: "ear", headers: [t("ea.when"), t("ea.int"), t("ea.y")], rows: tries.map((a) => [new Date(a.at).toISOString(), a.r, a.e]), decimals: 2 }),
  sync({ S }) {
    tables();
    for (const el of document.querySelectorAll("[data-only]")) el.hidden = el.dataset.only !== S.view;
  },
  press(b) {
    audio();
    if (b.running) {
      song = null;
      silence();
      return b.play(false);
    }
    silence();
    song = { i: -1, left: 0 };
    b.play(true);
  },
  step(dt, b) {
    if (!song) return b.play(false);
    song.left -= dt;
    if (song.left > 0) return;
    const { S } = b,
      list = TUNES[S.tune];
    if (++song.i >= list.length) {
      song = null;
      return b.play(false);
    }
    const [what, long] = list[song.i],
      sec = (60 / S.pace) * long,
      keys = [].concat(what).map((k) => k + +S.root);
    song.keys = keys;
    song.left += sec;
    ring.forEach((n) => n.stop());
    ring = keys.map((k) => note(hz(k), { gain: 0.14, seconds: sec * 0.92 }));
    if (keys.length > 1) pair = keys.map((k) => ((k % 12) + 12) % 12);
  },
  drag(x, y, b, phase, e) {
    const r = rooms(b);
    if (b.S.view === "circle") {
      if (phase === "start") tapCircle(b, x, y);
      return false;
    }
    if (phase === "start") {
      const i = keyAt(r, x, y);
      if (i < 0) return false;
      const was = on.has(i);
      if (!(b.S.hold && was)) press(i);
      drag = { i, x, from: place(tune, i), was, moved: false };
      return true;
    }
    if (!drag) return;
    if (phase === "move") {
      if (!drag.moved && Math.abs(x - drag.x) < 5) return;
      drag.moved = true;
      if (drag.i % 12 === 0) return; // the two Cs are the frame: the octave stays
      let c = drag.from + ((x - drag.x) / (r.W - lane(r))) * 1200;
      // it clicks gently on the pure intervals from C, when they are shown
      if (b.S.pure) for (const [p, q] of PURE) if (Math.abs(c - cents(p / q)) < 4) c = cents(p / q);
      tune[drag.i] = Math.min(1250, Math.max(-50, c));
      tuneVer++;
      on.get(drag.i)?.set(hz(drag.i));
      if (b.S.temp !== "own") {
        b.S.temp = "own";
        b.changed("own");
      }
      return;
    }
    if (!b.S.hold || (drag.was && !drag.moved)) release(drag.i);
    drag = null;
  },
  readout(b) {
    const { fmtNum, t } = b,
      c = compare();
    if (!c) return [[t("r.pair"), "–"]];
    return [
      [t("r.pair"), `${name(c.low)}–${name(c.high)}`],
      ["", `${fmtNum(c.cents, 1)} cent`],
      ...(c.near ? [[`${c.near.p}/${c.near.q}`, `${c.near.off >= 0.05 ? "+" : ""}${fmtNum(c.near.off, 1)}`], [t("r.beats"), `${fmtNum(c.beats, 1)}/s`]] : []),
    ];
  },
  draw(g, b) {
    if (b.S.view === "circle") drawCircle(g, b);
    else {
      const c = drawKeys(g, b);
      if (on.size > 1 && c?.near && c.beats > 0.01 && c.beats < 60) b.redraw();
    }
  },
});
const PURE = [[1, 1], [9, 8], [6, 5], [5, 4], [4, 3], [3, 2], [8, 5], [5, 3], [9, 5], [15, 8], [2, 1]];

// the two last notes: how far apart, the simple ratio near them, and the beats
function compare() {
  const held = [...on.keys()],
    two = (held.length > 1 ? held : pair).slice(-2);
  if (two.length < 2 || two[0] === two[1]) return null;
  const [low, high] = two.sort((a, b) => place(tune, a) - place(tune, b)),
    c = place(tune, high) - place(tune, low),
    near = nearest(c);
  return { low, high, cents: c, near, beats: near && beats(hz(low), hz(high), near) };
}

function drawKeys(g, b) {
  const { S, C, w, fmtNum, t } = b,
    r = rooms(b),
    { ctx } = g,
    sounding = new Set([...on.keys(), ...(song?.keys || []).map((k) => (k > 12 || k < 0 ? ((k % 12) + 12) % 12 : k))]);
  // the line of the pitches, from C to the C above
  if (S.pure)
    for (const [p, q] of PURE) {
      const x = X(r, cents(p / q));
      g.line([[x, r.line - 22], [x, r.line]], { color: "accent", width: 2 });
      const tight = r.phone && [9 / 8, 6 / 5, 8 / 5, 9 / 5, 15 / 8].includes(p / q);
      if (!tight) g.text(`${p}/${q}`, x, r.line - 27, { align: "center", size: 12, color: "accent" });
    }
  if (S.even) for (let i = 0; i <= 12; i++) g.line([[X(r, i * 100), r.line - 9], [X(r, i * 100), r.line + 9]], { color: "ek", width: 2.5 });
  g.line([[r.l, r.line], [r.l + r.W, r.line]], { width: 3 });
  for (const black of [false, true])
    for (let i = 0; i <= 12; i++) {
      if (isBlack(i) !== black) continue;
      const k = keyRect(r, i),
        lit = sounding.has(i);
      g.line([[k.x, r.line], [k.x, k.t]], { width: black ? 2 : 2 });
      ctx.beginPath();
      ctx.roundRect(k.l, k.t, k.w, k.h, [0, 0, 5, 5]);
      ctx.fillStyle = lit ? C.accent : black ? EBONY : IVORY;
      ctx.fill();
      ctx.strokeStyle = C.ink;
      ctx.lineWidth = 2;
      ctx.stroke();
      const small = r.phone ? 11 : 14,
        face = lit ? C.surface : black ? IVORY : EBONY;
      ctx.font = `700 ${small}px "Space Mono", monospace`;
      ctx.textAlign = "center";
      ctx.fillStyle = face;
      ctx.fillText(name(i), k.x, k.t + k.h - 12);
      if (!r.phone) {
        ctx.font = '11px "Space Mono", monospace';
        ctx.fillText(fmtNum(hz(i), 0), k.x, k.t + 18);
      }
      g.dot(k.x, r.line, { r: 5, fill: lit ? "accent" : black ? EBONY : IVORY });
    }
  // the beats between the last two notes: the two harmonics that almost meet, added together
  const c = compare(),
    f = b.frame({ l: r.l, t: r.bottom + 26, w: r.W, h: r.low - 46 }, { x0: 0, x1: 1, y0: -2.2, y1: 2.2 });
  f.begin();
  f.line([[0, 0], [1, 0]], { color: "gridline", width: 1.5 });
  if (c?.near) {
    const now = on.size > 1 ? (performance.now() / 1000) % 1000 : 0,
      B = c.beats;
    if (B < 60) {
      const n = Math.max(280, Math.min(2000, Math.ceil(f.w / 2))),
        kB = Math.PI * B,
        kW = 2 * Math.PI * 70,
        fctx = f.ctx;
      if (beatEnv.length < n + 1) beatEnv = new Float32Array(n + 1);
      for (let i = 0; i <= n; i++) beatEnv[i] = 2 * Math.abs(Math.cos(kB * (i / n + now)));
      fctx.save();
      fctx.lineJoin = "round";
      fctx.strokeStyle = f.color("pos");
      fctx.lineWidth = 1.2;
      fctx.beginPath();
      for (let i = 0; i <= n; i++) {
        const x = f.l + (i / n) * f.w,
          y = f.Y(beatEnv[i] * Math.sin((kW * i) / n));
        i ? fctx.lineTo(x, y) : fctx.moveTo(x, y);
      }
      fctx.stroke();
      fctx.strokeStyle = f.color("accent");
      fctx.lineWidth = 2.2;
      fctx.beginPath();
      for (let i = 0; i <= n; i++) {
        const x = f.l + (i / n) * f.w,
          y = f.Y(beatEnv[i]);
        i ? fctx.lineTo(x, y) : fctx.moveTo(x, y);
      }
      for (let i = 0; i <= n; i++) {
        const x = f.l + (i / n) * f.w,
          y = f.Y(-beatEnv[i]);
        i ? fctx.lineTo(x, y) : fctx.moveTo(x, y);
      }
      fctx.stroke();
      fctx.restore();
    } else f.line([[0, 2], [1, 2], [1, -2], [0, -2]], { close: true, fill: "gridline", width: 0 });
  }
  f.end();
  g.text(c ? t(c.near ? "s.beats" : "s.far") : t("s.two"), r.l, r.bottom + 19, { size: 12, color: "muted" });
  g.text("1 s", r.l + r.W, r.bottom + 19, { size: 12, color: "muted", align: "right" });
  return c;
}

// how a fifth sounds, from its distance from pure: fine, so so, wolf
const mood = (off, a, b) => (Math.abs(off) < a ? "vel" : Math.abs(off) < b ? "ek" : "err");
function drawCircle(g, b) {
  const { S, C, fmtNum, t, w } = b,
    c = circle(b),
    { ctx } = g,
    five = fifths(tune),
    three = thirds(tune),
    sounding = new Set([...on.keys(), ...(song?.keys || [])].map((k) => ((k % 12) + 12) % 12));
  five.forEach((q, k) => {
    const p = spot(c, k, c.R),
      z = spot(c, k + 1, c.R),
      m = spot(c, k + 0.5, c.R * 0.8);
    g.line([p, z], { color: mood(q.off, 3, 8), width: 7 });
    g.text(`${q.off > 0.05 ? "+" : ""}${fmtNum(q.off, Math.abs(q.off) >= 10 ? 0 : 1)}`, m[0], m[1], { dy: 5, align: "center", size: w < 600 ? 11 : 13 });
  });
  five.forEach((q, k) => {
    const off = three[q.from],
      a = spot(c, k, c.R * 1.18),
      z = spot(c, k, c.R * (1.18 + (Math.min(30, Math.abs(off)) / 30) * 0.2 + 0.012));
    g.line([a, z], { color: mood(off, 6, 15), width: 14 });
    const [x, y] = spot(c, k, c.R),
      r = w < 600 ? 17 : 22;
    g.dot(x, y, { r, fill: sounding.has(q.from) ? "accent" : "surface", width: 2.5 });
    ctx.fillStyle = sounding.has(q.from) ? C.surface : C.ink;
    ctx.font = `700 ${w < 600 ? 11 : 14}px "Space Mono", monospace`;
    ctx.textAlign = "center";
    ctx.fillText(name(q.from), x, y + 5);
  });
  const sum = five.reduce((s, q) => s + q.off, 0);
  g.text(`${fmtNum(sum, 1)} cent`, c.cx, c.cy, { align: "center", dy: 2, size: 20 });
  g.text(t("c.sum"), c.cx, c.cy, { align: "center", dy: 22, size: 12, color: "muted" });
}
function tapCircle(b, x, y) {
  const c = circle(b),
    d = Math.hypot(x - c.cx, y - c.cy);
  if (d < c.R * 0.55 || d > c.R * 1.5) return;
  const k = ((((Math.atan2(y - c.cy, x - c.cx) + Math.PI / 2) / (2 * Math.PI)) * 12 + 24) % 12),
    near = Math.round(k) % 12,
    from = (near * 7) % 12;
  if (Math.abs(k - Math.round(k)) < 0.24 || d > c.R * 1.12) sample([from, from + 4, from + 7]); // the major chord on that note
  else {
    const f = (Math.floor(k) * 7) % 12;
    sample([f, f + 7]);
  }
  b.redraw();
}

// ---------- tuning by ear: two notes sound, a slider without numbers moves the high one until the beats stop
function ear(b) {
  tries = store.getJSON("ear", []).filter((a) => a && typeof a.r === "string" && Number.isFinite(a.e)).slice(-500);
  triesVer++;
  $("temps").addEventListener("click", (e) => {
    const r = e.target.closest("[data-row]");
    if (!r || !TEMPERAMENTS[r.dataset.row]) return;
    b.S.temp = r.dataset.row;
    b.changed("temp");
  });
  $("go").addEventListener("click", () => {
    if (ask?.live) return answer(b);
    silence();
    stopEar();
    ask = { ...question(b.S.ear), live: true, move: 0 };
    $("bend").value = 0;
    const play = (f) => note(f, { gain: 0.13 });
    ask.notes = [play(ask.low), play(high())];
    b.sync();
  });
  $("bend").addEventListener("input", () => {
    if (!ask?.live) return;
    ask.move = +$("bend").value;
    ask.notes[1].set(high());
  });
  $("wipe").addEventListener("click", () => {
    // the same button brings them back, until the next attempt
    [tries, gone] = gone ? [gone, null] : [[], tries];
    triesVer++;
    store.setJSON("ear", tries);
    b.sync();
    b.redraw(true);
  });
}
// the slider spans 60 cents each way
const high = () => (ask.low * ask.p) / ask.q * ratio(ask.off + ask.move * 0.6);
function stopEar() {
  ask?.notes?.forEach((n) => n.stop());
  if (ask) ask.live = false;
}
function answer(b) {
  stopEar();
  ask.e = +(ask.off + ask.move * 0.6).toFixed(2);
  gone = null;
  tries.push({ r: `${ask.p}/${ask.q}`, e: ask.e, at: Date.now() });
  tries = tries.slice(-500);
  triesVer++;
  store.setJSON("ear", tries);
  sound(Math.abs(ask.e) < 5 ? "done" : "tick");
  b.sync();
  b.redraw(true);
  // now the pure interval, to compare
  ring.forEach((n) => n.stop());
  ring = [ask.low, (ask.low * ask.p) / ask.q].map((f) => note(f, { gain: 0.13, seconds: 1.6 }));
}
function tables() {
  if ($("pane-data")?.hidden) return;
  const { S, t, fmtNum, getLang } = box,
    lang = getLang(),
    f = (v, d = 1) => fmtNum(v, d),
    sign = (v) => `${v > 0 ? "+" : ""}${f(v)}`;
  const tk = `${S.temp}|${S.temp === "own" ? tuneVer : ""}|${lang}`;
  if (tempsKey !== tk) {
    tempsKey = tk;
    const list = [...Object.entries(TEMPERAMENTS), ...(S.temp === "own" ? [["own", tune]] : [])];
    $("temps").innerHTML = `<thead><tr><th>${t("p.temp")}</th><th>${t("tq.fifth")}</th><th>${t("tq.wolf")}</th><th>${t("tq.third")}</th><th>${t("tq.keys")}</th></tr></thead><tbody>${list
      .map(([k, v]) => {
        const q = quality(v);
        return `<tr data-row="${k}"${k === S.temp ? ' class="cur"' : ""}><td>${t(`temp.${k}`)}</td><td>${f(q.fifth)}</td><td>${f(q.wolf)}</td><td>${f(q.third)}</td><td>${q.good}</td></tr>`;
      })
      .join("")}</tbody>`;
  }
  const live = !!ask?.live,
    ek = `${live}|${ask?.p}|${ask?.q}|${ask?.e}|${lang}`;
  if (earKey !== ek) {
    earKey = ek;
    $("go").textContent = t(live ? "ea.done" : "ea.start");
    $("bend").closest(".bend").hidden = !live;
    $("verdict").textContent = live ? t("ea.now", { r: `${ask.p}/${ask.q}` }) : ask?.e !== undefined ? t(Math.abs(ask.e) < 2 ? "ea.great" : ask.e > 0 ? "ea.high" : "ea.low", { e: f(Math.abs(ask.e)), r: `${ask.p}/${ask.q}` }) : t("ea.how");
  }
  const sk = `${triesVer}|${tries.length}|${!!gone}|${lang}`;
  if (sumsKey !== sk) {
    sumsKey = sk;
    const sums = progress(tries);
    $("sums").innerHTML = sums.length ? `<thead><tr><th>${t("ea.int")}</th><th>${t("ea.n")}</th><th>${t("ea.mean")}</th><th>${t("ea.best")}</th><th>${t("ea.lean")}</th></tr></thead><tbody>${sums.map((q) => `<tr><td>${q.r}</td><td>${q.n}</td><td>${f(q.mean)}</td><td>${f(q.best)}</td><td>${sign(q.lean)}</td></tr>`).join("")}</tbody>` : "";
    $("kept").hidden = !tries.length && !gone;
    $("wipe").textContent = t(gone ? "ea.back" : "ea.wipe");
  }
}
