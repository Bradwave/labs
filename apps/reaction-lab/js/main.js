// Reaction Lab · main.js
import { initBox } from "../../kit/box.js";
import { store, sound, haptic } from "../../kit/kit.js";
import { audio, note } from "../../kit/tone.js";
import STRINGS from "./strings.js";
import { MIN, LATE, wait, stats, histogram, fallen, reactionDistance, brakingDistance } from "./model.js";

const MODES = { light: "accent", sound: "mom", ruler: "ek" };
const schema = [
  { id: "mode", type: "seg", label: "p.mode", options: Object.keys(MODES).map((v) => ({ v, label: `m.${v}` })), default: "light" },
  { id: "v", type: "slider", label: "p.v", unit: "km/h", min: 20, max: 130, step: 5, decimals: 0, default: 50 },
  { id: "road", type: "seg", label: "p.road", options: ["dry", "wet", "ice"].map((v) => ({ v, label: `r.${v}` })), default: "dry" },
];
const GRIP = { dry: 7, wet: 4, ice: 1 }; // m/s²
const trials = Object.fromEntries(Object.keys(MODES).map((m) => [m, (store.get(`t.${m}`) || []).filter(Number.isFinite)]));
let phase = "idle", // idle → wait → go → done | early | late
  due = 0,
  went = 0, // when the signal was shown or heard
  last = null,
  tone = null,
  box = null,
  handled = 0;

function arm(S) {
  if (S.mode === "sound") audio(); // the first press is what lets the page make sounds
  phase = "wait";
  due = performance.now() + wait() * 1000;
  box.redraw();
}
function signal(S) {
  phase = "go";
  went = performance.now();
  if (S.mode === "sound") {
    const a = audio();
    tone = note(880, { gain: 0.3, timbre: "sine", attack: 0.002 });
    went += ((a?.outputLatency || 0) + (a?.baseLatency || 0)) * 1000; // when it leaves the loudspeaker
  }
}
function hit(at) {
  const { S } = box;
  handled = performance.now();
  if (phase === "wait") {
    phase = "early";
    sound("no");
  } else if (phase === "go") {
    const ms = at - went;
    if (ms < MIN) phase = "early";
    else {
      phase = "done";
      last = ms;
      trials[S.mode] = [...trials[S.mode], Math.round(ms * 10) / 10].slice(-100);
      store.set(`t.${S.mode}`, trials[S.mode]);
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
const press = (e) => {
  // the browser's own time of the press: more exact than the moment this runs
  const t = e?.timeStamp;
  hit(t > 0 && Math.abs(performance.now() - t) < 1000 ? t : performance.now());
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
    document.getElementById("cv").addEventListener("pointerdown", (e) => e.isPrimary && press(e));
    document.getElementById("playBtn").addEventListener("pointerdown", press);
    document.getElementById("clear").addEventListener("click", () => {
      trials[b.S.mode] = [];
      store.set(`t.${b.S.mode}`, []);
      last = null;
      phase = "idle";
      b.changed("clear");
    });
  },
  // the button counts from when it is pressed, not released; a click with no press before it comes from the keyboard
  press: () => performance.now() - handled > 700 && press(),
  step() {},
  key(e) {
    if (e.code !== "Space" && e.key !== "Enter") return false;
    if (e.target.closest?.("button:not(#playBtn)")) return false;
    if (!e.repeat) press(e);
    return true;
  },
  change(id, b) {
    box = b;
    if (id === "mode" || id === null) {
      phase = "idle";
      last = null;
      hush();
    }
  },
  sync({ S, t }) {
    document.getElementById("clear").disabled = !trials[S.mode].length;
  },
  readout({ S, fmtNum, t }) {
    const s = stats(trials[S.mode]);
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
    if (phase === "wait" && now >= due) signal(S);
    if (phase === "go" && now - went > LATE) {
      phase = "late";
      hush();
    }
    if (phase === "wait" || phase === "go") b.redraw();
    const phone = w < 600,
      H = h - up,
      top = phone ? 130 : 0,
      low = Math.min(H * 0.42, 230),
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
    const say = { idle: "say.idle", wait: `say.wait.${S.mode}`, go: "say.go", early: "say.early", late: "say.late" }[phase];
    const x = S.mode === "ruler" ? (phone ? w * 0.7 : cx + 120) : cx;
    if (phase === "done") {
      big(ctx, `${fmtNum(last, 0)} ms`, x, cy, C.ink, phone ? 34 : 52, w - (phone ? 24 : 260));
      g.text(t("say.again"), x, cy, { dy: 30, align: "center", size: 14, color: "muted" });
    } else if (!(phase === "go" && S.mode === "ruler")) {
      lines(ctx, phase === "go" && S.mode === "sound" ? "♪" : t(say), x, cy, lit ? C.surface : C.ink, phone ? 19 : 24, S.mode === "ruler" ? (phone ? w * 0.5 : 240) : Math.min(phone ? w - 40 : w - 260, 460));
    }
    hist(b, { l: 40, t: stage.h + 26, w: w - 62, h: low - 118 });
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
    bins = histogram(trials[S.mode]),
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
    const s = stats(trials[m]);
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
    s = stats(trials[S.mode]),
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
