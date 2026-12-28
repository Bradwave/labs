// Microtone Lab · main.js
import { initBox, saveFile } from "../../kit/box.js";
import { note, audio } from "../../kit/tone.js";
import STRINGS from "./strings.js";
import { cents, GENERATORS, PERIODS, PRESETS, CHORDS, continued, convergents, best, scale, gaps, rows, snap, lattice, fifthName, AIMS, misses, records, nearest, scala, loopOf } from "./model.js";

const list = (id, vals, more = {}) => ({ id, type: "select", label: `p.${id}`, options: vals.map((v) => ({ v, label: `${id}.${v}` })), default: vals[0], ...more });
const TOP = 60; // the most notes in a period
const schema = [
  { ...list("view", ["circle", "keys", "hex"]), type: "seg", default: "circle" },
  list("pre", [...Object.keys(PRESETS), "own"], { group: "make" }),
  { id: "n", type: "stepper", label: "p.n", min: 5, max: TOP, step: 1, decimals: 0, default: 12, group: "make" },
  { id: "equal", type: "toggle", label: "p.equal", default: true, group: "make" },
  list("gen", [...Object.keys(GENERATORS), "own"], { group: "make" }),
  { id: "g", type: "slider", label: "p.g", unit: "cent", min: 60, max: 1840, step: 0.5, decimals: 1, default: 702, group: "make", showWhen: (s) => s.gen === "own" },
  { ...list("per", Object.keys(PERIODS), { group: "make" }), type: "seg" },
  list("chord", Object.keys(CHORDS), { group: "play" }),
  { id: "base", type: "slider", label: "p.base", unit: "Hz", min: 110, max: 440, step: 0.1, decimals: 1, default: 261.6, group: "play" },
  { id: "hold", type: "toggle", label: "lg.hold", default: false },
  { id: "names", type: "toggle", label: "lg.names", default: true },
];
const IVORY = "#FFFDF8",
  EBONY = "#1D1A18",
  TAU = 2 * Math.PI,
  HALF_PI = Math.PI / 2;
const HEX_X = Array.from({ length: 6 }, (_, k) => Math.sin((k * Math.PI) / 3) / 0.866);
const HEX_Y = Array.from({ length: 6 }, (_, k) => Math.cos((k * Math.PI) / 3) / 0.866);
let made = { key: "" },
  finger = null, // what the pointer plays
  song = null,
  box = null,
  aims = [0, 1, 3], // which pure intervals count, by place in AIMS
  taking = null, // recording: { from, events }
  loop = null, // { long, notes, from, timer }
  tape = null, // the last loop recorded, stopped or not
  rowTimer = 0;
const $ = (id) => document.getElementById(id);
const on = new Map(); // key → { notes, at: [cents…] }
const activeCents = [];
function gatherActive() {
  activeCents.length = 0;
  for (const o of on.values()) for (let i = 0; i < o.at.length; i++) activeCents.push(o.at[i]);
}

// everything that follows from the controls
function build(S) {
  const key = [S.n, S.equal, S.gen, S.g, S.per].join();
  if (made.key === key) return made;
  const period = cents(PERIODS[S.per]),
    g = Math.min(period - 20, S.gen === "own" ? S.g : cents(GENERATORS[S.gen])),
    s = scale({ n: S.n, g, period, equal: S.equal }),
    stops = rows(S.n, s.g, period).slice(-5),
    level = s.rank.map((r) => stops.findIndex((m) => r < m)),
    good = convergents(continued(g / period), TOP),
    goodSet = new Set(good.map((q) => q.q)),
    rankToIndex = new Int32Array(S.n),
    byRank = s.notes.map((c, i) => ({ c, i, r: s.rank[i] })).sort((p, q) => p.r - q.r),
    genBars = new Float64Array(TOP + 1);
  for (let i = 0; i < S.n; i++) rankToIndex[s.rank[i]] = i;
  for (let k = 5; k <= TOP; k++) {
    const e = Math.abs(best(k, g, period).off) / (period / 2 / k);
    genBars[k] = Math.max(0.03, 1 - e);
  }
  return (made = { key, period, g, pure: g, ...s, stops, level, gap: gaps(s.notes, period), good, goodSet, rankToIndex, byRank, genBars, fifths: S.gen === "fifth" && S.per === "octave" });
}
const mod = (a, b) => ((a % b) + b) % b;
function label(m, rank, i) {
  if (!m.fifths) return String(i);
  return fifthName(rank % m.loop, box.getLang() === "it") + "↑".repeat(Math.floor(rank / m.loop));
}
// colours of the rows of keys: ivory, ebony, then the colours of the lab
const PAINT = [IVORY, EBONY, "accent", "tile2", "ek"];
const paint = (l, C) => C[PAINT[l]] || PAINT[l];
const inkOn = (l, C) => (l === 1 ? IVORY : l === 2 ? C.surface : EBONY);

function press(key, c) {
  if (on.has(key)) return;
  const { S } = box,
    m = build(S),
    at = CHORDS[S.chord].map((r) => (r === 1 ? c : snap(m.notes, c + cents(r), m.period)));
  if (taking && key !== "song") taking.events.push({ t: clock() - taking.from, key, c, on: true });
  on.set(key, { at, notes: at.map((v) => note(S.base * 2 ** (v / 1200), { gain: 0.16 / at.length ** 0.7 })) });
  box.redraw();
}
function release(key) {
  if (taking && on.has(key)) taking.events.push({ t: clock() - taking.from, key });
  on.get(key)?.notes.forEach((n) => n.stop());
  on.delete(key);
  box.redraw();
}
const silence = () => {
  clearTimeout(rowTimer);
  rowTimer = 0;
  [...on.keys()].forEach(release);
};
const clock = () => performance.now() / 1000;
// The loop keeps the cents that were played: each turn looks for the nearest notes of the scale of that moment, so the same
// tune can be heard with 5, 12 or 31 notes.
function turn() {
  const m = build(box.S),
    t = clock() - loop.from,
    round = Math.floor(t / loop.long),
    s = t - round * loop.long;
  loop.notes.forEach((q, i) => {
    const key = `loop${i}`,
      want = s >= q.at && s < q.to;
    if (!want && on.has(key)) release(key);
    else if (want && !on.has(key)) press(key, snap(m.notes, q.c, m.period));
  });
}
function goRound(yes) {
  clearInterval(loop?.timer);
  [...on.keys()].filter((k) => k.startsWith("loop")).forEach(release);
  loop = yes && tape ? { ...tape, from: clock(), timer: setInterval(turn, 15) } : null;
}
function lit(m, c, exact) {
  for (let i = 0; i < activeCents.length; i++) {
    const v = activeCents[i];
    if (Math.abs(exact ? v - c : mod(v - c + 1, m.period) - 1) < 0.5) return true;
  }
  return false;
}

// ---------- places
const frameOf = ({ w, h, up }) => {
  const phone = w < 600;
  // on a low stage (a phone with the panel open) the notes take the place of the chart below, which is in the Data tab too
  const small = phone && h - up < 400;
  return { phone, small, l: 14, r: w - 14, t: small ? 84 : phone ? 142 : 186, b: h - up - 10, H: h - up };
};
const disc = (b) => {
  const f = frameOf(b),
    low = f.small ? 6 : 92,
    t = f.phone ? f.t : 12,
    room = f.H - low - t,
    R = Math.min(room / 2, f.phone ? b.w / 2 : (b.w - 294) / 2) - (f.phone ? 26 : 34);
  return { ...f, low, R, cx: f.phone ? b.w / 2 : (b.w - 144) / 2, cy: t + room / 2 };
};
const onDisc = (d, c, period, r) => {
  const a = (c / period) * TAU - HALF_PI;
  return [d.cx + r * Math.cos(a), d.cy + r * Math.sin(a)];
};
const errors = (b, d) => b.frame({ l: d.l + 8, t: d.H - d.low + 20, w: d.r - d.l - 16, h: d.low - 42 }, { x0: 4.4, x1: TOP + 0.6, y0: 0, y1: 1.05 });

// The piano: a row of keys ends where the longer ones, below it, spread to fill its place. Bands go from the top down.
let pianoCache = { key: "", val: null };
function piano(b) {
  const m = build(b.S),
    key = `${m.key}|${b.w}|${b.h}|${b.up}`;
  if (pianoCache.key === key) return pianoCache.val;
  const f = frameOf(b),
    { n } = b.S,
    levels = [...m.level, 0],
    count = m.stops.length,
    slot = (f.r - f.l) / (n + 1),
    H = Math.min(f.b - f.t, 420),
    top = f.t + (f.b - f.t - H) / 2,
    deep = (l) => H * (1 - 0.72 * (count > 1 ? l / (count - 1) : 0) ** 0.9 * (count > 2 ? 1 : 0.55)),
    bands = [];
  for (let q = count - 1; q >= 0; q--) {
    const here = levels.map((l, i) => i).filter((i) => levels[i] <= q),
      cut = here.map((i, k) => (k ? (here[k - 1] + i + 1) / 2 : 0));
    bands.push({ t: top + (q === count - 1 ? 0 : deep(q + 1)), b: top + deep(q), here, l: cut.map((c) => f.l + c * slot), r: [...cut.slice(1), n + 1].map((c) => f.l + c * slot) });
  }
  pianoCache = { key, val: { m, levels, slot, bands } };
  return pianoCache.val;
}
const HEX = (b) => {
  const f = frameOf(b),
    s = f.phone ? 25 : 31; // half the width of a key
  return { ...f, s, dy: s * 1.75, x0: b.w / 2 - s * (f.phone ? 5 : 8), y0: f.b - s * 1.3 };
};
const hexAt = (h, col, row) => [h.x0 + (2 * col + row) * h.s, h.y0 - row * h.dy];
function* hexes(h) {
  for (let row = 0; h.y0 - row * h.dy > h.t + h.s; row++)
    for (let k = Math.ceil((h.l + h.s - h.x0) / h.s); h.x0 + k * h.s <= h.r - h.s; k++) if (!((k - row) & 1)) yield [(k - row) / 2, row];
}

// what is under the finger: [key, cents]
function under(x, y, b) {
  const { S } = b,
    m = build(S);
  if (S.view === "hex") {
    const h = HEX(b);
    let hit = null,
      d = h.s;
    for (const [c, r] of hexes(h)) {
      const [px, py] = hexAt(h, c, r),
        q = Math.hypot(px - x, py - y);
      if (q < d) [d, hit] = [q, [`${c},${r}`, lattice(c, r, m.g, m.period)]];
    }
    return hit;
  }
  const at = (i) => [`k${i}`, i === S.n ? m.period : m.notes[i]];
  if (S.view === "keys") {
    for (const q of piano(b).bands) if (y >= q.t && y < q.b) for (let k = 0; k < q.here.length; k++) if (x >= q.l[k] && x < q.r[k]) return at(q.here[k]);
    return null;
  }
  const d = disc(b);
  let hit = -1,
    dist = 24;
  m.notes.forEach((c, i) => {
    const [px, py] = onDisc(d, c, m.period, d.R),
      q = Math.hypot(px - x, py - y);
    if (q < dist) [dist, hit] = [q, i];
  });
  return hit < 0 ? null : at(hit);
}

// the keys of the computer, by place: three rows
const BOARD = ["KeyZ KeyX KeyC KeyV KeyB KeyN KeyM Comma Period Slash", "KeyA KeyS KeyD KeyF KeyG KeyH KeyJ KeyK KeyL Semicolon Quote", "KeyQ KeyW KeyE KeyR KeyT KeyY KeyU KeyI KeyO KeyP"].map((r) => r.split(" "));
function typed(code, b) {
  const row = BOARD.findIndex((r) => r.includes(code));
  if (row < 0) return null;
  const k = BOARD[row].indexOf(code),
    m = build(b.S);
  if (b.S.view === "hex") return [`${k - row},${row}`, lattice(k - row, row, m.g, m.period)];
  const i = k + [0, 10, 21][row];
  return [`k${i}`, m.notes[i % b.S.n] + m.period * Math.floor(i / b.S.n)];
}

let bestCache = { key: "", err: null, max: 0, recs: null, recSet: null };
function getBest(S) {
  const key = `${S.per}|${aims.join(",")}`;
  if (bestCache.key === key) return bestCache;
  const w = wanted(S),
    p = cents(PERIODS[S.per]),
    err = new Float64Array(TOP + 1),
    recs = [],
    recSet = new Set();
  let max = 0;
  for (let n = 5; n <= TOP; n++) {
    const e = misses(n, w, p);
    err[n] = e;
    if (e > max) max = e;
    if (!recs.length || e < recs[recs.length - 1].e - 1e-9) {
      recs.push({ n, e });
      recSet.add(n);
    }
  }
  bestCache = { key, err, max, recs, recSet };
  return bestCache;
}

initBox({
  slug: "microtone-lab",
  name: "Microtone Lab",
  strings: STRINGS,
  schema,
  plane: null,
  init(b) {
    box = b;
    addEventListener("keyup", (e) => {
      if (b.S.hold) return;
      const q = typed(e.code, b);
      if (q) release(q[0]);
    });
    addEventListener("blur", () => !b.S.hold && silence());
    $("take").addEventListener("click", () => {
      audio();
      if (taking) {
        const { from, events } = taking;
        taking = null;
        tape = loopOf(events, clock() - from) || tape;
        silence();
        goRound(true);
      } else {
        goRound(false);
        silence();
        taking = { from: clock(), events: [] };
      }
      b.sync();
    });
    $("round").addEventListener("click", () => {
      goRound(!loop);
      b.sync();
    });
    $("aims").addEventListener("click", (e) => {
      const i = +(e.target.closest("[data-aim]")?.dataset.aim ?? -1);
      if (i < 0) return;
      aims = aims.includes(i) ? aims.filter((k) => k !== i) : [...aims, i].sort();
      if (!aims.length) aims = [i];
      b.sync();
      b.redraw(true);
    });
    $("table").addEventListener("click", (e) => {
      const r = e.target.closest("[data-row]");
      if (!r) return;
      const c = +r.dataset.row;
      clearTimeout(rowTimer);
      release("row");
      on.set("row", { at: [c], notes: [note(b.S.base * 2 ** (c / 1200), { gain: 0.15 })] });
      rowTimer = setTimeout(() => {
        rowTimer = 0;
        release("row");
      }, 500);
      b.redraw();
    });
    $("scl").addEventListener("click", () => {
      const m = build(b.S),
        name = `microtone-${b.S.n}${b.S.equal ? "-equal" : ""}-${b.S.gen}`;
      saveFile(`${name}.scl`, scala(m.notes, m.period, name), "text/plain");
    });
    document.addEventListener("visibilitychange", () => document.hidden && loop && (goRound(false), b.sync()));
  },
  key(e, b) {
    const q = typed(e.code, box);
    if (!q) return false;
    if (!e.repeat) box.S.hold && on.has(q[0]) ? release(q[0]) : press(...q);
    return true;
  },
  change(id, b) {
    box = b;
    const { S } = b;
    if (id === "pre" && PRESETS[S.pre]) {
      [S.n, S.gen, S.per, S.equal] = PRESETS[S.pre];
      S.chord = S.per === "tritave" ? "bohlen" : S.chord === "bohlen" ? "major" : S.chord;
    }
    if (["n", "gen", "g", "per", "equal"].includes(id)) S.pre = Object.keys(PRESETS).find((k) => PRESETS[k].every((v, i) => v === [S.n, S.gen, S.per, S.equal][i])) || "own";
    if (id !== "names" && !(id === "hold" && S.hold)) {
      silence();
      song = null;
      b.play(false);
    }
  },
  charts: {
    // the mean error on the chosen intervals for every number of notes; a press chooses it
    best: {
      key: ({ S }) => `${S.per}|${aims.join(",")}|${S.n}`,
      range({ S, t }) {
        return { x0: 4, x1: TOP + 1, y0: 0, y1: getBest(S).max * 1.08, dx: 10, labelX: t("be.x"), labelY: t("be.y") };
      },
      draw(f, { S }) {
        const { err, recSet } = getBest(S),
          { ctx } = f,
          y0 = f.Y(0);
        ctx.strokeStyle = f.color("gridline");
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        for (let n = 5; n <= TOP; n++) {
          const x = f.X(n);
          ctx.moveTo(x, y0);
          ctx.lineTo(x, f.Y(err[n]));
        }
        ctx.stroke();
        ctx.fillStyle = f.color("muted");
        ctx.beginPath();
        for (let n = 5; n <= TOP; n++) {
          if (n === S.n || recSet.has(n)) continue;
          const x = f.X(n),
            y = f.Y(err[n]);
          ctx.moveTo(x + 3, y);
          ctx.arc(x, y, 3, 0, TAU);
        }
        ctx.fill();
        for (let n = 5; n <= TOP; n++) {
          if (n !== S.n && !recSet.has(n)) continue;
          f.dot(n, err[n], { r: n === S.n ? 7 : 5, fill: n === S.n ? "tile2" : "accent", width: 2 });
        }
      },
      pick(x, y, b) {
        const n = Math.max(5, Math.min(TOP, Math.round(x)));
        if (n === b.S.n) return;
        b.S.n = n;
        b.changed("n");
      },
    },
  },
  csv(b) {
    const m = build(b.S);
    return { name: `scale-${b.S.n}`, headers: ["n", b.t("sc.name"), "cent", "Hz", b.t("sc.near"), b.t("sc.off")], rows: [...m.notes, m.period].map((c, i) => ((q) => [i, i < b.S.n ? label(m, m.rank[i], i) : "", c, b.S.base * 2 ** (c / 1200), q ? `${q.p}/${q.q}` : "", q ? q.off : ""])(nearest(c))), decimals: 3 };
  },
  sync(b) {
    const { S } = b;
    tables(b);
    for (const el of document.querySelectorAll("[data-only]")) el.hidden = !el.dataset.only.split(" ").includes(S.view);
  },
  // the scale, up and with the last note
  press(b) {
    audio();
    silence();
    if (b.running) {
      song = null;
      return b.play(false);
    }
    song = { i: -1, left: 0 };
    b.play(true);
  },
  step(dt, b) {
    if (!song) return b.play(false);
    song.left -= dt;
    if (song.left > 0) return;
    const { n } = b.S,
      m = build(b.S);
    release("song");
    if (++song.i > n) {
      song = null;
      return b.play(false);
    }
    const c = song.i === n ? m.period : m.notes[song.i],
      long = Math.min(0.32, Math.max(0.13, 5 / n));
    song.left += song.i === n ? 0.7 : long;
    on.set("song", { at: [c], notes: [note(b.S.base * 2 ** (c / 1200), { gain: 0.15 })] });
  },
  drag(x, y, b, phase) {
    if (phase === "end") {
      if (finger && !b.S.hold) release(finger);
      finger = null;
      return;
    }
    if (phase === "start" && b.S.view === "circle") {
      const d = disc(b);
      if (!d.small && y > d.H - d.low + 6) {
        const n = Math.round(errors(b, d).ix(x));
        if (n >= 5 && n <= TOP) {
          b.S.n = n;
          b.changed("n");
        }
        return false;
      }
    }
    const q = under(x, y, b);
    if (phase === "start") {
      if (!q) return false;
      if (b.S.hold && on.has(q[0])) {
        release(q[0]);
        return false;
      }
      press(...q);
      finger = q[0];
      return true;
    }
    if (q && q[0] !== finger) {
      if (finger && !b.S.hold) release(finger); // sliding from key to key
      press(...q);
      finger = q[0];
    }
  },
  readout({ S, fmtNum, t }) {
    const m = build(S),
      sign = (v) => `${v >= 0.05 ? "+" : ""}${fmtNum(v, 1)}`,
      aim = S.per === "tritave" ? [[5, 3], [7, 3]] : [[3, 2], [5, 4], [7, 4]];
    return [
      [t(m.gap.sizes.length > 1 ? "r.steps" : "r.step"), m.gap.sizes.map((v) => fmtNum(v, m.gap.sizes.length > 1 ? 0 : 1)).join(" · ")],
      ...aim.map(([p, q]) => [`${p}/${q}`, sign(snap(m.notes, cents(p / q), m.period) - cents(p / q))]),
    ];
  },
  draw(g, b) {
    gatherActive();
    ({ circle: drawCircle, keys: drawPiano, hex: drawHex })[b.S.view](g, b);
  },
});

const GAP = ["vel", "ek", "err"]; // short, middle and long steps
function drawCircle(g, b) {
  const { S, C, t, fmtNum } = b,
    { ctx } = g,
    m = build(S),
    d = disc(b),
    { n } = S,
    { byRank, goodSet, genBars } = m;
  // the steps, coloured by size (batched by color)
  const arcPaths = { vel: new Path2D(), ek: new Path2D(), err: new Path2D() },
    arcHas = { vel: false, ek: false, err: false };
  for (let i = 0; i < m.gap.all.length; i++) {
    const len = m.gap.all[i],
      a = (m.notes[i] / m.period) * TAU - HALF_PI,
      ck = m.gap.sizes.length === 1 ? "vel" : GAP[m.gap.kind[i] + (m.gap.sizes.length === 2 && m.gap.kind[i] ? 1 : 0)] || "err",
      p = arcPaths[ck];
    p.moveTo(d.cx + d.R * Math.cos(a), d.cy + d.R * Math.sin(a));
    p.arc(d.cx, d.cy, d.R, a, a + (len / m.period) * TAU);
    arcHas[ck] = true;
  }
  ctx.lineWidth = 9;
  for (const ck of GAP) {
    if (!arcHas[ck]) continue;
    ctx.strokeStyle = C[ck];
    ctx.stroke(arcPaths[ck]);
  }
  // the chain of the generator, from note to note (batched into one path)
  ctx.save();
  ctx.strokeStyle = C.accent;
  ctx.lineWidth = n > 30 ? 1 : 2;
  ctx.globalAlpha = n > 30 ? 0.6 : 0.85;
  ctx.beginPath();
  for (let k = 0; k < byRank.length - 1; k++) {
    const q = byRank[k],
      next = byRank[k + 1];
    if (Math.floor(q.r / m.loop) !== Math.floor(next.r / m.loop)) continue;
    const [x1, y1] = onDisc(d, q.c, m.period, d.R),
      [x2, y2] = onDisc(d, next.c, m.period, d.R);
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
  }
  ctx.stroke();
  ctx.restore();
  // the last one jumps past the start: what is missing is the comma
  const last = byRank[m.loop - 1],
    end = last.c + m.g;
  if (S.equal ? m.loop > 1 : true) g.line([onDisc(d, last.c, m.period, d.R), onDisc(d, end, m.period, d.R)], { color: S.equal ? "accent" : "err", width: S.equal ? (n > 30 ? 1 : 2) : 2.5, dash: S.equal ? undefined : [6, 5] });
  if (!S.equal) {
    const miss = mod(end - byRank[0].c + m.period / 2, m.period) - m.period / 2;
    g.dot(...onDisc(d, end, m.period, d.R), { r: 5, fill: "err" });
    ctx.save();
    const s = `${t("c.miss")} ${miss > 0 ? "+" : ""}${fmtNum(miss, 1)} cent`;
    ctx.font = '700 13px "Space Mono", monospace';
    const wide = ctx.measureText(s).width + 16;
    ctx.fillStyle = C.surface;
    ctx.fillRect(d.cx - wide / 2, d.cy - 12, wide, 24);
    ctx.restore();
    g.text(s, d.cx, d.cy, { align: "center", dy: 5, size: 13, color: "err" });
  }
  const r = Math.max(4, Math.min(d.phone ? 11 : 15, (Math.PI * d.R) / n - 1.5)),
    show = S.names && (TAU * (d.R + 20)) / n > (d.phone ? 21 : 24);
  m.notes.forEach((c, i) => {
    const [x, y] = onDisc(d, c, m.period, d.R),
      a = lit(m, c);
    g.dot(x, y, { r: a ? r + 2 : r, fill: a ? "accent" : paint(m.level[i], C) });
    if (show) {
      const [tx, ty] = onDisc(d, c, m.period, d.R + r + 13);
      g.text(label(m, m.rank[i], i), tx, ty, { align: "center", dy: 4, size: d.phone ? 11 : 12 });
    }
  });
  if (d.small) return;
  // how well each number of notes catches the generator (batched by color)
  const f = errors(b, d);
  f.begin();
  const y0 = f.Y(0),
    bw = 0.72 * f.sx,
    mutedBars = new Path2D(),
    goodBars = new Path2D(),
    curBar = new Path2D();
  for (let k = 5; k <= TOP; k++) {
    const x = f.X(k - 0.36),
      y = f.Y(genBars[k]),
      p = k === n ? curBar : goodSet.has(k) ? goodBars : mutedBars;
    p.rect(x, y, bw, y0 - y);
  }
  ctx.fillStyle = C.muted;
  ctx.globalAlpha = 0.35;
  ctx.fill(mutedBars);
  ctx.globalAlpha = 1;
  ctx.fillStyle = C.accent;
  ctx.fill(goodBars);
  ctx.fillStyle = C.ink;
  ctx.fill(curBar);
  f.end();
  let free = -9;
  const stepPx = f.X(1) - f.X(0);
  for (let k = 5; k <= TOP; k++) {
    if (k !== n && !(goodSet.has(k) && Math.abs(k - n) * stepPx > 20)) continue;
    if (f.X(k) - free < 18) continue;
    f.text(String(k), k, 0, { dy: 15, align: "center", size: 12, color: k === n ? "ink" : "accent" });
    free = f.X(k);
  }
  g.text(t(d.phone ? "c.fitShort" : "c.fit"), f.l, f.t - 6, { size: 12, color: "muted" });
}
function drawPiano(g, b) {
  const { S, C } = b,
    { ctx } = g,
    { m, levels, slot, bands } = piano(b),
    ends = new Map(); // where each key finishes, for its name
  ctx.lineWidth = slot < 12 ? 1 : 2;
  for (const q of bands)
    q.here.forEach((i, k) => {
      const a = lit(m, i === S.n ? m.period : m.notes[i], true);
      ctx.fillStyle = a ? C.pos : paint(levels[i], C);
      ctx.fillRect(q.l[k], q.t - 0.5, q.r[k] - q.l[k], q.b - q.t + 1);
      ends.set(i, { x: (q.l[k] + q.r[k]) / 2, y: q.b, w: q.r[k] - q.l[k], a });
    });
  // borders: the sides of each piece, the bottom of each key, and the shoulders where a key widens
  ctx.strokeStyle = C.ink;
  ctx.beginPath();
  bands.forEach((q, z) => {
    q.here.forEach((i, k) => {
      ctx.moveTo(q.l[k], q.t);
      ctx.lineTo(q.l[k], q.b);
      if (z === 0) ctx.moveTo(q.l[k], q.t), ctx.lineTo(q.r[k], q.t);
      if (!bands[z + 1]?.here.includes(i)) ctx.moveTo(q.l[k], q.b), ctx.lineTo(q.r[k], q.b);
    });
    ctx.moveTo(q.r.at(-1), q.t);
    ctx.lineTo(q.r.at(-1), q.b);
  });
  ctx.stroke();
  if (!S.names) return;
  for (const [i, e] of ends) {
    const s = i === S.n ? label(m, m.rank[0], m.fifths ? 0 : S.n) : label(m, m.rank[i], i),
      size = Math.min(14, (e.w - 4) / (s.length * 0.62));
    if (size < 8) continue;
    ctx.font = `700 ${size}px "Space Mono", monospace`;
    ctx.textAlign = "center";
    ctx.fillStyle = e.a ? C.surface : inkOn(levels[i], C);
    ctx.fillText(s, e.x, e.y - 9);
  }
}

function drawHex(g, b) {
  const { S, C, t } = b,
    { ctx } = g,
    m = build(S),
    h = HEX(b),
    s = h.s - 1.5,
    vx = HEX_X.map((v) => v * s),
    vy = HEX_Y.map((v) => v * s),
    borders = new Path2D(),
    labels = S.names ? [] : null,
    isIt = b.getLang() === "it";
  for (const [c, r] of hexes(h)) {
    const [x, y] = hexAt(h, c, r),
      raw = 2 * c + r + m.down,
      rank = mod(raw, m.loop),
      l = m.stops.findIndex((q) => rank < q),
      a = lit(m, lattice(c, r, m.g, m.period), true);
    ctx.beginPath();
    ctx.moveTo(x + vx[0], y + vy[0]);
    borders.moveTo(x + vx[0], y + vy[0]);
    for (let k = 1; k < 6; k++) {
      ctx.lineTo(x + vx[k], y + vy[k]);
      borders.lineTo(x + vx[k], y + vy[k]);
    }
    ctx.closePath();
    borders.closePath();
    ctx.fillStyle = a ? C.pos : paint(l, C);
    ctx.fill();
    if (labels) labels.push([x, y, rank, l, a]);
  }
  ctx.strokeStyle = C.ink;
  ctx.lineWidth = 2;
  ctx.stroke(borders);
  if (labels) {
    ctx.textAlign = "center";
    const maxSz = h.phone ? 12 : 14;
    for (let i = 0; i < labels.length; i++) {
      const [x, y, rank, l, a] = labels[i],
        s1 = m.fifths ? fifthName(rank, isIt) : String(m.rankToIndex[rank]);
      ctx.font = `700 ${Math.min(maxSz, (2 * s - 6) / (s1.length * 0.62))}px "Space Mono", monospace`;
      ctx.fillStyle = a ? C.surface : inkOn(l, C);
      ctx.fillText(s1, x, y + 5);
    }
  }
  if (m.loop < S.n) g.text(t("c.half"), h.l + 4, h.t - 8, { size: 12, color: "muted" });
}

// ---------- the Data tab, and the two buttons of the loop
function wanted(S) {
  return aims.map((i) => AIMS[S.per][i]);
}
let aimsDomKey = "",
  recordsDomKey = "",
  tableDomKey = "";
function tables({ S, t, fmtNum, getLang }) {
  $("take").textContent = t(taking ? "lo.end" : tape ? "lo.again" : "lo.take");
  $("take").classList.toggle("on", !!taking);
  $("round").textContent = t(loop ? "lo.stop" : "lo.play");
  $("round").hidden = !tape || !!taking;
  if ($("pane-data")?.hidden) return;
  const m = build(S),
    lang = getLang(),
    sign = (v) => `${v >= 0.05 ? "+" : ""}${fmtNum(v, 1)}`,
    list = AIMS[S.per],
    p = m.period,
    ak = `${S.per}|${aims.join(",")}`;
  if (ak !== aimsDomKey) {
    aimsDomKey = ak;
    $("aims").innerHTML = list.map(([a, b], i) => `<button type="button" class="boxchip${aims.includes(i) ? " on" : ""}" data-aim="${i}" aria-pressed="${aims.includes(i)}">${a}/${b}</button>`).join("");
  }
  const rk = `${ak}|${S.n}|${lang}`;
  if (rk !== recordsDomKey) {
    recordsDomKey = rk;
    const { recs, err, recSet } = getBest(S),
      rowsOf = recSet.has(S.n) ? recs.slice() : [...recs, { n: S.n, e: err[S.n] }];
    $("records").innerHTML = `<thead><tr><th>${t("be.n")}</th>${list.map(([a, b]) => `<th>${a}/${b}</th>`).join("")}</tr></thead><tbody>${rowsOf
      .sort((a, b) => a.n - b.n)
      .map((q) => `<tr${q.n === S.n ? ' class="cur"' : ""}><td>${q.n}</td>${list.map(([a, b]) => `<td>${sign(best(q.n, cents(a / b), p).off)}</td>`).join("")}</tr>`)
      .join("")}</tbody>`;
  }
  const tk = `${m.key}|${S.base}|${lang}`;
  if (tk !== tableDomKey) {
    tableDomKey = tk;
    $("table").innerHTML = `<thead><tr><th>${t("sc.name")}</th><th>cent</th><th>Hz</th><th>${t("sc.near")}</th><th>${t("sc.off")}</th></tr></thead><tbody>${[...m.notes, p]
      .map((c, i) => {
        const q = nearest(c);
        return `<tr data-row="${c}"><td>${i < S.n ? label(m, m.rank[i], i) : label(m, m.rank[0], m.fifths ? 0 : S.n)}</td><td>${fmtNum(c, 1)}</td><td>${fmtNum(S.base * 2 ** (c / 1200), 1)}</td><td>${q ? `${q.p}/${q.q}` : "–"}</td><td>${q ? sign(q.off) : ""}</td></tr>`;
      })
      .join("")}</tbody>`;
  }
}
