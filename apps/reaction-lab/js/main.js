// Reaction Lab · main.js
import { initBox, arrowPx } from "../../kit/box.js";
import { store, sound, haptic, toast } from "../../kit/kit.js";
import { audio, note } from "../../kit/tone.js";
import STRINGS from "./strings.js";
import { MIN, LATE, wait, stats, histogram, outliers, running, trend, compare, fallen, reactionDistance, brakingDistance, readLog, times } from "./model.js";

const MODES = { light: "accent", sound: "mom", ruler: "ek", choice: "vel" };
const HUES = ["accent", "mom", "ek", "vel", "force", "pos", "ep", "acc"]; // for the people, in order
const MOST = 1000; // attempts kept on the device
const schema = [
  { id: "mode", type: "seg", label: "p.mode", options: Object.keys(MODES).map((v) => ({ v, label: `m.${v}` })), default: "light" },
  { id: "v", type: "dial", big: true, label: "p.v", unit: "km/h", min: 20, max: 130, step: 5, decimals: 0, default: 50 },
  { id: "road", type: "seg", label: "p.road", options: ["dry", "wet", "ice"].map((v) => ({ v, label: `r.${v}` })), default: "dry" },
  { id: "by", type: "seg", label: "d.by", options: ["sig", "who"].map((v) => ({ v, label: `by.${v}` })), default: "sig", group: "by" },
];
const WHY = { early: "d.early", late: "d.late", wrong: "d.wrongside" };
const $ = (id) => document.getElementById(id);
const esc = (s) => s.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);
const sign = (v, d, f) => (v > 0 ? "+" : v < 0 ? "−" : "") + f(Math.abs(v), d);
const GRIP = { dry: 7, wet: 4, ice: 1 }; // m/s²
let log = [],
  people = [""],
  who = 0,
  gone = null, // attempts just cleared, to be put back
  logVer = 0,
  dataVer = 0,
  mineCacheVer = -1,
  mineCache = {},
  statsCache = {},
  savePeopleTimer = 0;
function bumpLog() {
  logVer++;
  dataVer++;
}
function ensureMineCache() {
  if (mineCacheVer === logVer) return;
  mineCacheVer = logVer;
  mineCache = {};
  statsCache = {};
}
function mine(m) {
  ensureMineCache();
  return (mineCache[m] ??= times(log, m, who));
}
function modeStats(m) {
  ensureMineCache();
  return (statsCache[m] ??= stats(mine(m)));
}
// what the device remembers: readable only once the kit knows the name of the lab
function recall() {
  const old = (m) => (store.get(`t.${m}`) || "").split(",").filter(Boolean).map(Number);
  log = readLog(store.getJSON("log"), Object.fromEntries(["light", "sound", "ruler"].map((m) => [m, old(m)])));
  people = store.getJSON("people", [""]).map(String);
  who = Math.max(0, Math.min(people.length - 1, +store.get("who") || 0));
  bumpLog();
}
const keep = () => {
  clearTimeout(savePeopleTimer);
  savePeopleTimer = 0;
  store.setJSON("log", log);
  store.setJSON("people", people);
  store.set("who", who);
};
const savePeopleDebounced = () => {
  clearTimeout(savePeopleTimer);
  savePeopleTimer = setTimeout(() => {
    savePeopleTimer = 0;
    store.setJSON("people", people);
  }, 300);
};
const nameOf = (i) => people[i] || box.t("d.person", { n: i + 1 });
let phase = "idle", // idle → wait → go → done | early | late | wrong
  due = 0,
  went = 0, // when the signal was shown or heard
  last = null,
  tone = null,
  box = null,
  handled = 0,
  side = 0, // the arrow of the choice: −1 left, 1 right
  picked = ["", ""], // the two series to compare, "" for automatic
  waitTimer = 0,
  lateTimer = 0;

function clearTimers() {
  if (waitTimer) {
    clearTimeout(waitTimer);
    waitTimer = 0;
  }
  if (lateTimer) {
    clearTimeout(lateTimer);
    lateTimer = 0;
  }
}
function arm(S) {
  clearTimers();
  if (S.mode === "sound") audio(); // the first press is what lets the page make sounds
  phase = "wait";
  const delay = wait() * 1000;
  due = performance.now() + delay;
  // the timer only wakes the drawing up: the clock starts in the frame that shows the signal
  waitTimer = setTimeout(() => {
    waitTimer = 0;
    if (phase === "wait") box.redraw();
  }, delay);
  box.redraw();
}
function signal(S) {
  clearTimers();
  phase = "go";
  side = Math.random() < 0.5 ? -1 : 1;
  went = performance.now();
  if (S.mode === "sound") {
    const a = audio();
    tone = note(880, { gain: 0.3, timbre: "sine", attack: 0.002 });
    went += ((a?.outputLatency || 0) + (a?.baseLatency || 0)) * 1000; // when it leaves the loudspeaker
  }
  lateTimer = setTimeout(() => {
    lateTimer = 0;
    if (phase !== "go") return;
    phase = "late";
    record("late");
    hush();
    box.sync();
    box.redraw();
  }, Math.max(0, Math.ceil(went + LATE - performance.now())));
}
function record(r, ms = null) {
  const m = box.S.mode;
  log = [...log, { m, ms: ms === null ? null : Math.round(ms * 10) / 10, at: Date.now(), who, r }].slice(-MOST);
  gone = null;
  bumpLog();
  keep();
}
// where: −1 or 1 when the answer has a side, 0 for the button and the space bar
function hit(at, where = 0) {
  const { S } = box;
  if (phase === "go" && S.mode === "choice" && !where) return; // the choice wants a side
  handled = performance.now();
  if (phase === "wait") {
    clearTimers();
    phase = "early";
    record("early");
    sound("stop");
  } else if (phase === "go") {
    clearTimers();
    const ms = at - went;
    if (ms < MIN) {
      phase = "early";
      record("early");
    } else if (S.mode === "choice" && where !== side) {
      phase = "wrong";
      record("wrong", ms);
      sound("stop");
    } else {
      phase = "done";
      last = ms;
      record("ok", ms);
      haptic("on");
    }
    hush();
  } else arm(S);
  box.sync();
  box.redraw();
}
function hush() {
  tone?.stop();
  tone = null;
}
const press = (e, where = 0) => {
  // the browser's own time of the press: more exact than the moment this runs
  const t = e?.timeStamp;
  hit(t > 0 && Math.abs(performance.now() - t) < 1000 ? t : performance.now(), where);
};

box = initBox({
  slug: "reaction-lab",
  name: "Reaction Lab",
  strings: STRINGS,
  schema,
  plane: null,
  cursor: "pointer",
  init(b) {
    box = b;
    recall();
    const cv = document.getElementById("cv");
    cv.addEventListener("pointerdown", (e) => {
      const r = cv.getBoundingClientRect();
      if (e.isPrimary) press(e, e.clientX - r.left < r.width / 2 ? -1 : 1);
    });
    document.getElementById("playBtn").addEventListener("pointerdown", (e) => press(e));
    wireData(b);
  },
  // the button counts from when it is pressed, not released; a click with no press before it comes from the keyboard
  press: () => performance.now() - handled > 700 && press(),
  step() {},
  key(e, b) {
    const arrow = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
    if (arrow && b.S.mode === "choice" && !e.target.closest?.(".tabs, .seg")) {
      if (!e.repeat) press(e, arrow);
      return true;
    }
    if (e.code !== "Space" && e.key !== "Enter") return false;
    if (e.target.closest?.("button:not(#playBtn)")) return false;
    if (!e.repeat) press(e);
    return true;
  },
  change(id, b) {
    box = b;
    if (id === "mode" || id === null) {
      clearTimers();
      phase = "idle";
      last = null;
      hush();
    }
  },
  sync: dataTab,
  csv: ({ t }) => ({
    headers: [t("d.nth"), t("d.who"), t("d.signal"), "ms", t("d.res"), t("d.off"), t("d.when")],
    rows: log.map((e, i) => [i + 1, nameOf(e.who), t(`m.${e.m}`), e.ms, e.r === "ok" ? "ok" : t(WHY[e.r]), e.off ? "x" : "", e.at ? new Date(e.at).toLocaleString("sv") : ""]),
    decimals: 1,
  }),
  charts: { trend: TREND(), dots: DOTS() },
  readout({ S, fmtNum, t }) {
    const s = modeStats(S.mode);
    if (!s.n) return [[t("s.n"), "0"]];
    return [
      [t("s.n"), String(s.n)],
      [t("s.mean"), `${fmtNum(s.mean, 0)}${s.n > 1 ? ` ± ${fmtNum(s.err, 0)}` : ""} ms`],
      ...(s.n > 1 ? [[t("s.sd"), `${fmtNum(s.sd, 0)} ms`]] : []),
      [t("s.best"), `${fmtNum(s.best, 0)} ms`],
    ];
  },
  draw(g, b) {
    const { S, C, w, h, up, t, fmtNum } = b,
      now = performance.now();
    if (phase === "wait") {
      if (now >= due) signal(S);
      else if (!waitTimer) b.redraw(); // the timer fired a moment early
    }
    if (phase === "go" && S.mode === "ruler") {
      if (now - went > LATE) {
        clearTimers();
        phase = "late";
        record("late");
        hush();
        b.sync();
      } else {
        b.redraw();
      }
    }
    const phone = w < 600,
      H = h - up,
      top = phone ? 130 : 0,
      low = H < 380 ? 92 : Math.min(H * 0.42, 230), // on a low view the histogram stays in the Data tab
      stage = { l: 0, t: 0, w, h: H - low - (phone ? 6 : 10) },
      { ctx } = g;
    // the signal fills the upper part
    const lit = phase === "go" && S.mode === "light";
    ctx.fillStyle = lit ? C.err : phase === "wait" || phase === "go" ? C.muted : C.surface;
    ctx.globalAlpha = lit ? 1 : phase === "wait" || phase === "go" ? 0.22 : 1;
    ctx.fillRect(0, 0, w, stage.h);
    ctx.globalAlpha = 1;
    ctx.fillStyle = C.ink;
    ctx.fillRect(0, stage.h - 2, w, 2);
    const cx = phone ? w / 2 : Math.max(230, (w - 230) / 2),
      cy = top + (stage.h - top) * 0.5;
    if (S.mode === "ruler") ruler(g, b, cx, top + 6, stage.h - 8, now);
    const say = { idle: "say.idle", wait: `say.wait.${S.mode}`, go: "say.go", early: "say.early", late: "say.late", wrong: "say.wrong" }[phase];
    const x = S.mode === "ruler" ? (phone ? w * 0.7 : cx + 120) : cx;
    if (phase === "done") {
      big(ctx, `${fmtNum(last, 0)} ms`, x, cy, C.ink, phone ? 34 : 52, w - (phone ? 24 : 260));
      g.text(t("say.again"), x, cy, { dy: 30, align: "center", size: 14, color: "muted" });
    } else if (phase === "go" && S.mode === "choice") {
      const d = Math.min(phone ? w * 0.3 : 120, (stage.h - top) * 0.6);
      arrowPx(ctx, x - side * d, cy, x + side * d, cy, C.err, 16, 52);
      g.text(t("say.side"), x, stage.h, { dy: -16, align: "center", size: phone ? 12 : 14, color: "muted" });
    } else if (!(phase === "go" && S.mode === "ruler")) {
      lines(ctx, phase === "go" && S.mode === "sound" ? "♪" : t(say), x, cy, lit ? C.surface : C.ink, phone ? 19 : 24, S.mode === "ruler" ? (phone ? w * 0.5 : 240) : Math.min(phone ? w - 40 : w - 260, 460));
    }
    if (low > 160) hist(b, { l: 40, t: stage.h + 26, w: w - 62, h: low - 118 });
    road(b, { l: 14, t: H - 58, w: w - 28 });
  },
});

function big(ctx, s, x, y, color, size, max) {
  ctx.save();
  ctx.fillStyle = color;
  ctx.textAlign = "center";
  ctx.font = `800 ${size}px Unbounded, "Space Mono", monospace`;
  const k = Math.min(1, max / ctx.measureText(s).width);
  ctx.font = `800 ${size * k}px Unbounded, "Space Mono", monospace`;
  ctx.fillText(s, x, y);
  ctx.restore();
}
function lines(ctx, s, x, y, color, size, max) {
  ctx.save();
  ctx.fillStyle = color;
  ctx.textAlign = "center";
  ctx.font = `700 ${size}px "Space Mono", monospace`;
  const out = [];
  let row = "";
  for (const word of s.split(" ")) {
    if (row && ctx.measureText(`${row} ${word}`).width > max) {
      out.push(row);
      row = word;
    } else row = row ? `${row} ${word}` : word;
  }
  out.push(row);
  out.forEach((r, i) => ctx.fillText(r, x, y + (i - (out.length - 1) / 2) * size * 1.35 + size * 0.35));
  ctx.restore();
}

// the ruler falls between two fingers: what counts is how far it goes before the press
function ruler(g, { C, w, t, fmtNum }, cx, top, bottom, now) {
  const { ctx } = g,
    x = w < 600 ? w * 0.24 : Math.max(200, cx - 130),
    fy = bottom - 26, // height of the fingers
    k = (fy - top - 8) / 0.5; // px for each metre: half a metre fits
  const s = phase === "go" ? (now - went) / 1000 : phase === "done" ? last / 1000 : 0,
    d = Math.min(1.2, fallen(Math.max(0, s))),
    width = 46;
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, w, bottom);
  ctx.clip();
  const y0 = fy + d * k; // the zero of the ruler starts at the fingers
  ctx.fillStyle = C.tile2;
  ctx.strokeStyle = C.ink;
  ctx.lineWidth = 2.5;
  ctx.fillRect(x - width / 2, y0 - 0.6 * k, width, 0.6 * k);
  ctx.strokeRect(x - width / 2, y0 - 0.6 * k, width, 0.6 * k);
  ctx.fillStyle = "#1a1a1a";
  ctx.font = '11px "Space Mono", monospace';
  for (let c = 0; c <= 58; c++) {
    const y = y0 - (c / 100) * k,
      l = c % 10 === 0 ? 20 : c % 5 === 0 ? 14 : 8;
    if (k < 400 && c % 5) continue;
    ctx.fillRect(x - width / 2, y - 0.75, l, 1.5);
    if (c % 10 === 0 && c) ctx.fillText(String(c), x - width / 2 + 24, y + 4);
  }
  // the fingers: closed on the ruler after the press
  const gap = phase === "done" ? 0 : 12;
  for (const side of [-1, 1]) {
    ctx.fillStyle = C.surface;
    ctx.beginPath();
    ctx.roundRect(side < 0 ? x - width / 2 - gap - 44 : x + width / 2 + gap, fy - 11, 44, 22, side < 0 ? [2, 11, 11, 2] : [11, 2, 2, 11]);
    ctx.fill();
    ctx.stroke();
  }
  ctx.restore();
  if (phase === "done") g.text(`${fmtNum(d * 100, 1)} cm`, x + width / 2 + 62, fy, { dy: 5, size: 16 });
}

function hist(b, r) {
  const { S, fmtNum, t } = b,
    bins = histogram(mine(S.mode)),
    top = Math.max(4, ...bins),
    f = b.frame(r, { x0: 100, x1: 600, y0: 0, y1: top * 1.12 });
  f.begin();
  f.grid({ y: false, labels: false, dx: 100 });
  bins.forEach((n, i) => {
    if (!n) return;
    const a = 100 + i * 20,
      on = phase === "done" && last >= a && (last < a + 20 || i === bins.length - 1);
    f.line([[a, 0], [a, n], [a + 20, n], [a + 20, 0]], { close: true, fill: on ? "tile2" : MODES[S.mode], width: 1.5 });
  });
  for (const m of Object.keys(MODES)) {
    const s = modeStats(m);
    if (!s.n) continue;
    const here = m === S.mode;
    if (here && s.n > 1) f.line([[s.mean - s.sd, top], [s.mean + s.sd, top]], { color: MODES[m], width: 3 });
    f.line([[s.mean, 0], [s.mean, top * 1.12]], { color: MODES[m], width: here ? 3 : 2, dash: here ? [] : [4, 4] });
    if (!here) f.text(t(`m.${m}`), s.mean, top * 1.12, { dx: 5, dy: 14, size: 12, color: MODES[m] });
  }
  f.end();
  for (let v = 100; v <= 600; v += 100) f.text(v === 600 ? "ms" : String(v), v, 0, { dy: 16, align: "center", size: 11, color: "muted" });
}

// the same time on the road: metres before the brakes, then metres of braking
function road(b, { l, t: y, w }) {
  const { S, C, fmtNum, t } = b,
    { ctx } = b.g,
    s = modeStats(S.mode),
    ms = phase === "done" ? last : s.n ? s.mean : 250,
    d1 = reactionDistance(S.v, ms / 1000),
    d2 = brakingDistance(S.v, GRIP[S.road]),
    full = Math.max(25, d1 + d2),
    k = (w - 46) / full,
    a = d1 * k,
    z = d2 * k;
  ctx.save();
  ctx.lineWidth = 2;
  ctx.strokeStyle = C.ink;
  ctx.fillStyle = C.force;
  ctx.fillRect(l, y + 20, a, 9);
  ctx.fillStyle = C.gridline;
  ctx.fillRect(l + a, y + 20, z, 9);
  ctx.strokeRect(l, y + 20, a, 9);
  ctx.strokeRect(l + a, y + 20, z, 9);
  // the car, where it stops
  const x = l + a + z + 3;
  ctx.fillStyle = C.accent;
  ctx.beginPath();
  ctx.roundRect(x, y + 12, 38, 12, 3);
  ctx.roundRect(x + 8, y + 3, 20, 10, 3);
  ctx.fill();
  ctx.stroke();
  for (const c of [9, 29]) {
    ctx.beginPath();
    ctx.arc(x + c, y + 25, 5, 0, 7);
    ctx.fillStyle = C.ink;
    ctx.fill();
  }
  ctx.restore();
  b.g.text(`${fmtNum(d1, 1)} m`, l, y + 13, { size: 14, color: "force" });
  const rest = `${t("road.brake")} ${fmtNum(d2, 0)} m`;
  b.g.text(rest, Math.max(l + a + 6, l + 68), y + 13, { size: 13, color: "muted" });
}

// ---------- the Data tab: who, summary, attempts in order, comparison, the list

let lastDataKey = "",
  timeFmtLang = "",
  timeFmt = null;
function fmtTime(ms, lang) {
  if (timeFmtLang !== lang) {
    timeFmtLang = lang;
    timeFmt = new Intl.DateTimeFormat(lang, { hour: "2-digit", minute: "2-digit" });
  }
  return timeFmt.format(ms);
}

function wireData(b) {
  $("who").addEventListener("click", (e) => {
    const k = e.target.closest("button")?.dataset.who;
    if (k === undefined) return;
    if (k === "add") people.push("");
    who = k === "add" ? people.length - 1 : +k;
    clearTimers();
    hush();
    phase = "idle";
    last = null;
    bumpLog();
    keep();
    b.sync();
    b.redraw();
    if (k === "add") $("name").focus();
  });
  $("name").addEventListener("input", (e) => {
    people[who] = e.target.value.slice(0, 24);
    const label = nameOf(who);
    const chip = $("who").querySelector(`button[data-who="${who}"]`);
    if (chip) chip.textContent = label;
    dataVer++;
    if (b.S.by === "who") {
      for (const id of ["serA", "serB"]) {
        const opt = $(id).querySelector(`option[value="${who}"]`);
        if (opt) opt.textContent = label;
      }
      b.redraw();
    }
    savePeopleDebounced();
  });
  $("log").addEventListener("click", (e) => {
    const q = e.target.closest("button"),
      i = +(q?.dataset.off ?? q?.dataset.del ?? -1);
    if (i < 0) return;
    if (q.dataset.del) log = log.filter((_, k) => k !== i);
    else log = log.map((a, k) => (k === i ? { ...a, off: !a.off } : a));
    bumpLog();
    keep();
    b.sync();
    b.redraw();
  });
  $("clear").addEventListener("click", () => {
    if (gone) [log, gone] = [gone, null];
    else {
      gone = log;
      log = log.filter((e) => e.m !== b.S.mode || e.who !== who);
      toast(b.t("cleared"));
    }
    clearTimers();
    hush();
    last = null;
    phase = "idle";
    bumpLog();
    keep();
    b.sync();
    b.redraw();
  });
  for (const [i, id] of [[0, "serA"], [1, "serB"]])
    $(id).addEventListener("change", (e) => {
      picked[i] = e.target.value;
      dataVer++;
      b.sync();
      b.redraw();
    });
}
// the rows of the comparison: signals of this person, or people with this signal; only those with some data
function series(S) {
  return (S.by === "sig" ? Object.keys(MODES).map((m) => ({ id: m, name: box.t(`m.${m}`), color: MODES[m], xs: mine(m), here: m === S.mode })) : people.map((_, i) => ({ id: String(i), name: nameOf(i), color: HUES[i % HUES.length], xs: times(log, S.mode, i), here: i === who }))).filter((q) => q.xs.length);
}
function pairOf(S) {
  const all = series(S),
    a = all.find((q) => q.id === picked[0]) || all[0],
    z = all.find((q) => q.id === picked[1] && q !== a) || all.find((q) => q !== a);
  return { all, a, z };
}
function dataTab(b) {
  if ($("pane-data")?.hidden) return;
  const { S, t, fmtNum } = b,
    lang = b.getLang(),
    key = `${dataVer}|${S.mode}|${S.by}|${lang}`;
  if (lastDataKey === key) return;
  lastDataKey = key;
  const here = [],
    badByMode = {};
  for (let i = 0; i < log.length; i++) {
    const e = log[i];
    if (e.who !== who) continue;
    if (e.r !== "ok") badByMode[e.m] = (badByMode[e.m] || 0) + 1;
    if (e.m === S.mode) here.push({ ...e, i });
  }
  const good = here.filter((e) => e.r === "ok"),
    isFar = outliers(good.map((e) => e.ms)),
    far = new Set(good.filter((_, k) => isFar[k]).map((e) => e.i));
  $("who").innerHTML = people.map((_, i) => `<button type="button" class="boxchip${i === who ? " on" : ""}" data-who="${i}" aria-pressed="${i === who}">${esc(nameOf(i))}</button>`).join("") + `<button type="button" class="boxchip" data-who="add" aria-label="${t("d.add")}" title="${t("d.add")}">+</button>`;
  if (document.activeElement !== $("name")) $("name").value = people[who];
  $("name").placeholder = t("d.person", { n: who + 1 });
  // a row for each signal
  const cell = (v, d = 0) => (Number.isFinite(v) ? fmtNum(v, d) : "–");
  $("sum").innerHTML =
    `<thead><tr>${["d.signal", "s.n", "s.mean", "s.sd", "d.median", "s.best", "d.wrong"].map((k) => `<th>${t(k)}</th>`).join("")}</tr></thead><tbody>` +
    Object.keys(MODES)
      .map((m) => {
        const s = modeStats(m),
          bad = badByMode[m] || 0;
        return `<tr${m === S.mode ? ' class="cur"' : ""}><td>${t(`m.${m}`)}</td><td>${s.n}</td><td>${cell(s.mean)}${s.n > 1 ? ` ± ${cell(s.err)}` : ""}</td><td>${cell(s.sd)}</td><td>${cell(s.median)}</td><td>${cell(s.best)}</td><td>${bad}</td></tr>`;
      })
      .join("") +
    "</tbody>";
  // does practice help?
  const line = trend(mine(S.mode));
  $("slope").textContent = !line ? t("d.need") : `${t("d.slope", { d: sign(line.slope, 1, fmtNum), e: fmtNum(line.err, 1) })} ${t(line.p > 0.05 ? "d.flat" : line.slope < 0 ? "d.better" : "d.worse")}`;
  // the comparison
  const { all, a, z } = pairOf(S);
  for (const [id, now] of [["serA", a], ["serB", z]]) {
    const html = all.map((q) => `<option value="${q.id}">${esc(q.name)}</option>`).join("");
    if ($(id)._html !== html) $(id).innerHTML = $(id)._html = html;
    $(id).value = now?.id ?? "";
    $(id).disabled = all.length < 2;
  }
  const c = a && z && compare(a.xs, z.xs);
  $("verdict").textContent = !c ? t("d.few") : `${t("d.diff", { d: sign(c.diff, 0, fmtNum), e: fmtNum(c.err, 0) })} ${t("d.p", { p: c.p < 0.001 ? "< 0" + fmtNum(0.1, 1).slice(1) : fmtNum(c.p * 100, c.p < 0.1 ? 1 : 0) })} ${t(c.p < 0.01 ? "d.yes" : c.p < 0.05 ? "d.maybe" : "d.no")}`;
  // the list, the last one first
  $("log").innerHTML = !here.length
    ? `<tbody><tr><td>${t("d.none")}</td></tr></tbody>`
    : `<thead><tr><th>${t("d.nth")}</th><th>${t("d.res")}</th><th>${t("d.when")}</th><th></th></tr></thead><tbody>` +
      here
        .map((e, k) => {
          const when = e.at ? fmtTime(e.at, lang) : t("d.when0"),
            what = e.r === "ok" ? `${fmtNum(e.ms, 0)} ms${far.has(e.i) ? " *" : ""}` : t(WHY[e.r]);
          const toggle = e.r === "ok" ? `<button type="button" class="boxmini" data-off="${e.i}" aria-pressed="${!!e.off}" title="${t(e.off ? "d.on" : "d.off")}" aria-label="${t(e.off ? "d.on" : "d.off")} ${k + 1}">${e.off ? "+" : "−"}</button> ` : "";
          return `<tr class="${e.off || e.r !== "ok" ? "off" : ""}"><td>${k + 1}</td><td${far.has(e.i) ? ` title="${t("d.out")}"` : ""}>${what}</td><td>${when}</td><td class="act">${toggle}<button type="button" class="boxmini" data-del="${e.i}" title="${t("d.del")}" aria-label="${t("d.del")} ${k + 1}">✕</button></td></tr>`;
        })
        .reverse()
        .join("") +
      "</tbody>";
  $("mark").hidden = !far.size;
  $("clear").disabled = !gone && !here.length;
  $("clear").textContent = t(gone ? "undo" : "clear");
}
// the times in the order they came, the mean so far with its error, and the straight line through them
function TREND() {
  const xs = (b) => mine(b.S.mode);
  return {
    key: (b) => `${logVer}|${b.S.mode}`,
    range(b) {
      const v = xs(b);
      if (v.length < 2) return null;
      const lo = Math.min(...v),
        hi = Math.max(...v),
        m = Math.max(15, (hi - lo) * 0.12);
      return { x0: 0.5, x1: v.length + 0.5, y0: lo - m, y1: hi + m, labelY: "ms", labelX: b.t("d.nth") };
    },
    draw(f, b) {
      const v = xs(b),
        color = MODES[b.S.mode],
        run = running(v).map((q, i) => ({ ...q, x: i + 1 })),
        sure = run.filter((q) => q.x > 1);
      f.line([...sure.map((q) => [q.x, q.mean + q.err]), ...sure.map((q) => [q.x, q.mean - q.err]).reverse()], { close: true, fill: color, width: 0, alpha: 0.22 });
      f.line(run.map((q) => [q.x, q.mean]), { color, width: 3 });
      const l = trend(v);
      if (l && l.p <= 0.05) f.line([[1, l.at(1)], [v.length, l.at(v.length)]], { color: "ink", width: 2, dash: [6, 5] });
      v.forEach((ms, i) => f.dot(i + 1, ms, { r: v.length > 60 ? 2.5 : 4, fill: "surface", width: 1.5 }));
    },
  };
}
// every attempt as a dot, a row for each series; the bar is the mean, twice its error on each side
function DOTS() {
  return {
    key: (b) => `${dataVer}|${b.S.mode}|${b.S.by}`,
    range(b) {
      const all = series(b.S);
      if (!all.length) return null;
      $("dots").style.height = `${all.length * 46 + 44}px`;
      const v = all.flatMap((q) => q.xs);
      return { x0: Math.min(150, ...v) - 15, x1: Math.max(350, ...v) + 15, y0: 0, y1: all.length, noY: true, labelX: "ms" };
    },
    draw(f, b) {
      const all = series(b.S);
      all.forEach((q, i) => {
        const y = all.length - i - 0.66,
          s = b.S.by === "sig" ? modeStats(q.id) : stats(q.xs);
        q.xs.forEach((ms, k) => f.dot(ms, y + (((k * 0.618) % 1) - 0.5) * 0.34, { r: 3, fill: q.color, width: 0, stroke: null }));
        if (s.n > 1) f.line([[s.mean - 2 * s.err, y], [s.mean + 2 * s.err, y]], { color: "ink", width: 4 });
        f.line([[s.mean, y - 0.24], [s.mean, y + 0.24]], { color: "ink", width: 3 });
        f.text(q.name, f.x0, y, { dx: 6, dy: -14, size: 12, color: q.color });
      });
    },
  };
}
