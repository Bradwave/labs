// Wave Lab · main.js
// "charge": a charge that moves, and its field that spreads at the speed of light. "dots": the same wave felt by a net of
// probes, quick enough to be shaken by hand. "wave": far away, the plane wave in 3D.
import { initBox, arrowPx } from "../../kit/box.js";
import STRINGS from "./strings.js";
import { motionAt, Charge, Ripples, follow, phi, wave, polarise, polarise2, passed, passed2, ellipse, project } from "./model.js";

const schema = [
  { id: "view", type: "seg", label: "p.view", options: ["charge", "dots", "wave"].map((v) => ({ v, label: `v.${v}` })), default: "charge" },
  { id: "motion", type: "seg", label: "p.motion", options: ["osc", "circ", "kick", "hand"].map((v) => ({ v, label: `m.${v}` })), default: "osc", group: "charge" },
  { id: "beta", type: "slider", label: "p.beta", unit: "c", min: 0.05, max: 0.95, step: 0.01, decimals: 2, default: 0.5, group: "charge" },
  { id: "size", type: "slider", label: "p.size", min: 0.1, max: 1.5, step: 0.05, decimals: 2, default: 0.25, group: "charge" },
  { id: "n", type: "stepper", label: "p.n", min: 8, max: 48, step: 4, decimals: 0, default: 24, group: "charge", showWhen: (s) => s.view === "charge" },
  { id: "gap", type: "slider", label: "p.gap", unit: "px", min: 16, max: 44, step: 2, decimals: 0, default: 24, group: "charge", showWhen: (s) => s.view === "dots" },
  { id: "gain", type: "slider", label: "p.gain", unit: "×", min: 0.25, max: 4, step: 0.25, decimals: 2, default: 1, group: "charge", showWhen: (s) => s.view === "dots" },
  { id: "field", type: "toggle", label: "lg.lines", default: true, group: "charge" },
  { id: "map", type: "toggle", label: "lg.map", default: true, group: "charge" },
  { id: "arrows", type: "toggle", label: "lg.arrows", default: false, group: "charge" },
  { id: "ear", type: "toggle", label: "lg.ear", default: false, group: "charge" },
  {
    // the arrow of E seen from the front, and the curve that its tip draws
    id: "e0", type: "pad", x: "ax", y: "ay", equal: true, height: 180, label: "p.e0", group: "wave", room: { x0: -1, x1: 1, y0: -1, y1: 1 },
    draw(p, s) {
      const d = (s.delta * Math.PI) / 180;
      p.line([[-s.ax, -s.ay], [s.ax, -s.ay], [s.ax, s.ay], [-s.ax, s.ay], [-s.ax, -s.ay]], "gridline", 1.5);
      p.line(Array.from({ length: 97 }, (_, i) => (i / 48) * Math.PI).map((a) => [s.ax * Math.cos(a), s.ay * Math.cos(a + d)]), "force", 3);
    },
  },
  { id: "ax", within: "e0", type: "slider", label: "p.ax", min: 0, max: 1, step: 0.01, decimals: 2, default: 1, group: "wave" },
  { id: "ay", within: "e0", type: "slider", label: "p.ay", min: 0, max: 1, step: 0.01, decimals: 2, default: 0, group: "wave" },
  { id: "delta", type: "dial", turn: true, label: "p.delta", unit: "°", min: -180, max: 180, step: 1, decimals: 0, default: 0, group: "wave" },
  { id: "lambda", type: "dial", label: "p.lambda", min: 1, max: 6, step: 0.1, decimals: 1, default: 3, group: "wave" },
  { id: "pol", type: "toggle", label: "p.pol", default: false, group: "wave" },
  { id: "pol2", type: "toggle", label: "p.pol2", default: false, group: "wave", showWhen: (s) => s.pol },
  { id: "th", type: "dial", turn: true, axis: true, label: "p.th", unit: "°", min: 0, max: 180, step: 1, decimals: 0, default: 45, group: "wave", showWhen: (s) => s.pol },
  { id: "th2", type: "dial", turn: true, axis: true, label: "p.th2", unit: "°", min: 0, max: 180, step: 1, decimals: 0, default: 90, group: "wave", showWhen: (s) => s.pol && s.pol2 },
  { id: "e", type: "toggle", label: "lg.e", default: true, group: "wave" },
  { id: "b", type: "toggle", label: "lg.b", default: true, group: "wave" },
  { id: "comp", type: "toggle", label: "lg.comp", default: false, group: "wave" },
  { id: "speed", type: "slider", label: "p.speed", unit: "×", min: 0.1, max: 2, step: 0.1, decimals: 1, default: 1 },
];
const DT = 1 / 240, // step of the charge's history
  HOME = { yaw: -0.82, pitch: 0.34 };
let q = new Charge(),
  clock = 0, // time of the charge
  tw = 0, // time of the plane wave, in periods
  target = null, // where the hand holds the charge
  speed = [0, 0],
  cam = { ...HOME, k: 1 },
  zoom = 1,
  from = null,
  ear = { x: 2.2, y: 0 }, // the listening point
  heard = []; // [t, field at the point × distance, −(acceleration of the charge, seen from there)]
const SPAN = 9; // units of time in the chart
// the view of the probes has a charge and a clock of its own: there light crosses the view in less than two seconds
const RUSH = 5; // units of time each second
const waves = new Ripples();
let bead = { x: 0, y: 0, vx: 0, vy: 0 },
  hold = null, // where the finger wants it
  beads = 0, // its time
  owed = 0,
  acc = [0, 0],
  felt = []; // [distance, field] of every probe, for the chart
function calmDown({ motion, beta, size }) {
  beads = owed = 0;
  acc = [0, 0];
  const [x, y] = motion === "hand" ? [0, 0] : motionAt(motion, 0, beta, size);
  bead = { x, y, vx: 0, vy: 0 };
  hold = [x, y];
  waves.start(x, y);
  // the waves are already there when the view opens
  if (motion !== "hand") for (let i = 0; i < 12 / waves.dt; i++) ripple({ motion, beta, size });
}
function ripple({ motion, beta, size }) {
  const { dt } = waves;
  beads += dt;
  if (motion === "hand") acc = follow(bead, ...hold, dt);
  else {
    const [x, y] = motionAt(motion, beads, beta, size),
      [vx, vy] = [(x - bead.x) / dt, (y - bead.y) / dt],
      first = beads < 1.5 * dt; // it was already moving
    acc = first ? [0, 0] : [(vx - bead.vx) / dt, (vy - bead.vy) / dt];
    bead = { x, y, vx, vy };
  }
  waves.push(bead.x, bead.y, ...acc);
}
const Z2 = 2.5; // the first polariser is at 0, the second here
const two = (S) => S.pol && S.pol2;
// the listening point keeps a diary; the field is multiplied by the distance, which it falls with
function listen() {
  const R = Math.hypot(ear.x, ear.y) || 1,
    u = [-ear.y / R, ear.x / R],
    { far } = q.field(ear.x, ear.y),
    { ax, ay } = q.now;
  heard.push([clock, (far[0] * u[0] + far[1] * u[1]) * R, -(ax * u[0] + ay * u[1])]);
  while (heard[0][0] < clock - SPAN) heard.shift();
}

function begin(S) {
  q = new Charge(S.n, 10);
  clock = 0;
  heard = [];
  speed = [0, 0];
  target = null;
  q.start(...(S.motion === "hand" ? [0, 0] : motionAt(S.motion, 0, S.beta, S.size)));
  // the wave is already there when the page opens
  if (S.motion !== "hand") for (let i = 0; i < 6 / DT; i++) advance(S);
}
let beat = 0;
function advance(S) {
  shift(S);
  if (S.ear && ++beat % 6 === 0) listen();
}
function shift(S) {
  clock += DT;
  if (S.motion !== "hand") return q.push(clock, ...motionAt(S.motion, clock, S.beta, S.size));
  const { x, y } = q.now;
  // the hand pulls like a soft spring, and never faster than light
  const want = target ? [target[0] - x, target[1] - y].map((d) => d * 5) : [0, 0],
    v = Math.hypot(...want),
    cap = v > 0.93 ? 0.93 / v : 1;
  speed = speed.map((u, i) => u + (want[i] * cap - u) * (target ? 0.05 : 0.02));
  q.push(clock, x + speed[0] * DT, y + speed[1] * DT);
}
const plane = (box) => {
  const H = Math.max(80, box.h - box.up),
    s = (Math.min(box.w, H) / 8) * zoom;
  return box.frame({ l: 0, t: 0, w: box.w, h: box.h }, { x0: -box.w / 2 / s, x1: box.w / 2 / s, y1: H / 2 / s, y0: -(box.h - H / 2) / s });
};

let chargeDirty = true,
  dotsDirty = true;
function ensureView(S) {
  if (S.view === "charge" && chargeDirty) {
    chargeDirty = false;
    begin(S);
  } else if (S.view === "dots" && dotsDirty) {
    dotsDirty = false;
    calmDown(S);
  }
}

const fallEl = document.getElementById("fall");
const paneDataEl = document.getElementById("pane-data");
let lastStepsHtml = null;

initBox({
  slug: "wave-lab",
  name: "Wave Lab",
  strings: STRINGS,
  schema,
  plane: null,
  playing: true,
  change(id, { S }) {
    if (id === "ear") heard = [];
    if (id === null || id === "motion" || id === "beta" || id === "size" || id === "n") chargeDirty = true;
    if (id === null || id === "motion" || id === "beta" || id === "size") dotsDirty = true;
    ensureView(S);
  },
  sync(box) {
    for (const el of document.querySelectorAll("[data-only]")) el.hidden = !el.dataset.only.split(" ").includes(box.S.view);
    if (paneDataEl?.hidden) return;
    const { S, t, fmtNum } = box;
    document.getElementById("noear").hidden = S.ear;
    document.getElementById("nopol").hidden = S.pol;
    const rows = [["ml.start", 1], ...(S.pol ? [["ml.one", passed(S, S.th)]] : []), ...(two(S) ? [["ml.two", passed2(S, S.th, S.th2)], ["ml.only2", passed(S, S.th2)]] : [])];
    const html = S.pol ? rows.map(([k, v]) => `<tr><td>${t(k)}</td><td><b>${fmtNum(v * 100, 1)}%</b></td></tr>`).join("") : "";
    if (html !== lastStepsHtml) {
      document.getElementById("steps").innerHTML = html;
      lastStepsHtml = html;
    }
    document.getElementById("magic").hidden = !(two(S) && passed(S, S.th2) < 0.005 && passed2(S, S.th, S.th2) > 0.05);
  },
  restart({ S }) {
    chargeDirty = true;
    dotsDirty = true;
    tw = 0;
    ensureView(S);
  },
  fit() {
    Object.assign(cam, HOME, { k: 1 });
    zoom = 1;
  },
  wheel(f, x, y, box) {
    if (box.S.view !== "wave") zoom = Math.min(4, Math.max(0.5, zoom * f));
    else cam.k = Math.min(4, Math.max(0.5, cam.k * f));
    box.redraw();
  },
  step(dt, { S }) {
    ensureView(S);
    if (S.view === "wave") tw += dt * 0.35 * S.speed;
    else if (S.view === "dots") for (owed += dt * RUSH * S.speed; owed >= waves.dt; owed -= waves.dt) ripple(S);
    else for (let i = 0, n = Math.max(1, Math.round((dt * S.speed * 0.6) / DT)); i < n; i++) advance(S);
  },
  handles: (box) => {
    if (box.S.view !== "charge") return [];
    ensureView(box.S);
    const f = plane(box),
      p = q.now;
    return [{ id: "q", px: f.X(p.x), py: f.Y(p.y), r: 16 }, ...(box.S.ear ? [{ id: "ear", px: f.X(ear.x), py: f.Y(ear.y), r: 10 }] : [])];
  },
  move(id, x, y, box) {
    const f = plane(box);
    if (id === "ear") {
      ear = { x: f.ix(x), y: f.iy(y) };
      heard = []; // from here the past is not known
      return;
    }
    if (box.S.motion !== "hand") {
      box.S.motion = "hand";
      speed = [q.now.bx, q.now.by];
      box.changed("grab");
    }
    target = [f.ix(x), f.iy(y)];
    if (!box.running) box.play(true);
  },
  drop: () => (target = null),
  drag(x, y, box, phase) {
    if (box.S.view === "dots") {
      // wherever the finger is, the charge goes there
      const f = plane(box),
        far = (v, a, b) => Math.min(b, Math.max(a, v));
      if (phase === "start" && box.S.motion !== "hand") {
        box.S.motion = "hand"; // the waves under way go on
        box.changed("grab");
      }
      // let go, it runs on a little and stops
      hold = phase === "end" ? [far(bead.x + bead.vx * 0.25, f.x0, f.x1), far(bead.y + bead.vy * 0.25, f.y0, f.y1)] : [f.ix(x), f.iy(y)];
      if (phase !== "end" && !box.running) box.play(true);
      return true;
    }
    if (box.S.view !== "wave") return false;
    if (phase === "start") {
      from = [x, y, cam.yaw, cam.pitch];
      return true;
    }
    if (phase === "move" && from) {
      cam.yaw = from[2] - (x - from[0]) * 0.008;
      cam.pitch = Math.max(-1.5, Math.min(1.5, from[3] + (y - from[1]) * 0.008));
    }
  },
  charts: {
    // what the listening point receives, and what the charge was doing: the same curve, later by the time light needs
    echo: {
      range({ S, t }) {
        if (S.view !== "charge" || !S.ear || heard.length < 4) return null;
        let maxAbs = 0.05;
        for (let i = 0; i < heard.length; i++) {
          const h = heard[i],
            a = Math.abs(h[1]),
            b = Math.abs(h[2]);
          if (a > maxAbs) maxAbs = a;
          if (b > maxAbs) maxAbs = b;
        }
        const m = maxAbs * 1.12,
          end = Math.max(SPAN, clock);
        return { x0: end - SPAN, x1: end, y0: -m, y1: m, labelX: t("ea.t"), labelY: t("ea.y") };
      },
      draw(f) {
        f.line([[f.x0, 0], [f.x1, 0]], { width: 1.2 });
        f.line(heard.map((h) => [h[0], h[2]]), { color: "acc", width: 2, dash: [5, 4] });
        f.line(heard.map((h) => [h[0], h[1]]), { color: "accent", width: 3 });
      },
    },
    // every probe: how far it is, how much it feels; and the curve 1/r under which they all stay
    fall: {
      range({ S, t }) {
        if (S.view !== "dots" || felt.length < 9) return null;
        let far = 0,
          maxE = 0.2;
        for (let i = 0; i < felt.length; i++) {
          const d = felt[i];
          if (d[0] > far) far = d[0];
          if (d[1] > maxE) maxE = d[1];
        }
        return { x0: 0, x1: far, y0: 0, y1: maxE * 1.1, labelX: t("fa.x"), labelY: t("fa.y") };
      },
      draw(f) {
        const { ctx } = f;
        let top = 0;
        for (let i = 0; i < felt.length; i++) {
          const r = felt[i][0],
            e = felt[i][1];
          if (r > 0.5) {
            const re = r * e;
            if (re > top) top = re;
          }
        }
        ctx.fillStyle = f.color("accent");
        for (let i = 0; i < felt.length; i++) ctx.fillRect(f.X(felt[i][0]) - 1.5, f.Y(felt[i][1]) - 1.5, 3, 3);
        f.curve((r) => (r > 0.05 ? top / r : NaN), { color: "ink", width: 2, dash: [6, 4] });
      },
    },
    // Malus: the intensity after the last polariser for every angle of it; a press turns it
    malus: {
      key: ({ S }) => `${S.ax}|${S.ay}|${S.delta}|${S.pol}|${S.pol2}|${S.th}|${S.th2}`,
      range: ({ S, t }) => (S.view === "wave" && S.pol ? { x0: 0, x1: 180, y0: 0, y1: 1.05, dx: 45, dy: 0.5, labelX: t(two(S) ? "ml.x2" : "ml.x"), labelY: "I/I₀" } : null),
      draw(f, { S }) {
        if (two(S)) f.curve((a) => passed2(S, S.th, a), { color: "accent", width: 3 });
        else f.curve((a) => passed(S, a), { color: "accent", width: 3 });
        const a = two(S) ? S.th2 : S.th,
          v = two(S) ? passed2(S, S.th, a) : passed(S, a);
        f.line([[a, 0], [a, v]], { color: "muted", width: 1.5, dash: [4, 4] });
        f.dot(a, v, { r: 6, fill: "tile2" });
      },
      pick(x, y, box) {
        const id = two(box.S) ? "th2" : "th";
        box.S[id] = Math.max(0, Math.min(180, Math.round(x)));
        box.changed(id);
      },
    },
  },
  readout({ S, fmtNum, t }) {
    ensureView(S);
    if (S.view === "charge") {
      const { bx, by } = q.now;
      return [[t("r.v"), `${fmtNum(Math.hypot(bx, by), 2)} c`], ...(S.ear ? [[t("ea.late"), fmtNum(clock - q.retarded(ear.x, ear.y).t, 2)]] : [])];
    }
    if (S.view === "dots") return [[t("r.a"), fmtNum(Math.hypot(...acc), 1)]];
    const e = ellipse(S);
    return [
      [t("r.pol"), t(`e.${e.kind}`)],
      ...(S.pol ? [["I/I₀", fmtNum(passed(S, S.th), 2)]] : []),
      ...(two(S) ? [["I₂/I₀", fmtNum(passed2(S, S.th, S.th2), 2)]] : []),
    ];
  },
  draw(g, box) {
    ensureView(box.S);
    ({ charge: drawCharge, dots: drawDots, wave: draw3D })[box.S.view](g, box);
  },
});

// ---------- near: the moving charge
const LITTLE_ENDIAN = new Uint8Array(new Uint32Array([1]).buffer)[0] === 1;
const sheet = document.createElement("canvas");
const sheetCtx = sheet.getContext("2d");
let sheetIm = null,
  sheetU32 = null,
  tints = null;
const fieldOut = new Float64Array(2);
let headBuf = new Float32Array(2048);
const pack24 = (c) => (LITTLE_ENDIAN ? c[0] | (c[1] << 8) | (c[2] << 16) : (c[0] << 24) | (c[1] << 16) | (c[2] << 8));
function drawCharge(g, box) {
  const { S, C, w, h } = box,
    f = plane(box),
    { ctx } = g;
  if (S.map) {
    const d = 10,
      nx = Math.ceil(w / d) + 1,
      ny = Math.ceil(h / d) + 1;
    if (tints?.of !== C) {
      const up = rgb(C.accent),
        down = rgb(C.ep);
      tints = { of: C, up24: pack24(up), down24: pack24(down) };
    }
    if (!sheetIm || sheet.width !== nx || sheet.height !== ny) {
      sheet.width = nx;
      sheet.height = ny;
      sheetIm = sheetCtx.createImageData(nx, ny);
      sheetU32 = new Uint32Array(sheetIm.data.buffer);
    }
    const u32 = sheetU32,
      up24 = tints.up24,
      down24 = tints.down24,
      xStart = f.ix(0),
      dx = d / f.sx,
      yStart = f.iy(0),
      dy = -d / f.sy;
    if (LITTLE_ENDIAN) {
      for (let j = 0, p = 0; j < ny; j++) {
        const y = yStart + j * dy;
        for (let k = 0; k < nx; k++, p++) {
          const across = q.farAcross(xStart + k * dx, y), // the radiated field is sideways: which side
            m = Math.abs(across) * 2,
            a = ((200 * m) / (m + 0.6)) | 0;
          u32[p] = (across > 0 ? up24 : down24) | (a << 24);
        }
      }
    } else {
      for (let j = 0, p = 0; j < ny; j++) {
        const y = yStart + j * dy;
        for (let k = 0; k < nx; k++, p++) {
          const across = q.farAcross(xStart + k * dx, y),
            m = Math.abs(across) * 2,
            a = ((200 * m) / (m + 0.6)) | 0;
          u32[p] = (across > 0 ? up24 : down24) | a;
        }
      }
    }
    sheetCtx.putImageData(sheetIm, 0, 0);
    ctx.drawImage(sheet, -d / 2, -d / 2, nx * d, ny * d);
  }
  if (S.field && q.n > 0) {
    const { head, mask, len, n, t: ts, x: xs, y: ys, ca, sa } = q,
      tNow = ts[(head + len - 1) & mask],
      every = 3,
      fl = f.l,
      ft = f.t,
      fx0 = f.x0,
      fy1 = f.y1,
      fsx = f.sx,
      fsy = f.sy;
    ctx.save();
    ctx.strokeStyle = C.ink;
    ctx.lineWidth = 1.7;
    ctx.lineJoin = "round";
    ctx.beginPath();
    for (let i = 0; i < n; i++) {
      let hasPen = false,
        prevX = 0,
        prevY = 0;
      for (let k = len - 1; k >= 0; k -= k > every || k === 0 ? every : k) {
        const idx = (head + k) & mask,
          r = tNow - ts[idx],
          off = idx * n + i;
        let x = fl + (xs[idx] + r * ca[off] - fx0) * fsx,
          y = ft + (fy1 - (ys[idx] + r * sa[off])) * fsy;
        const far = Math.max(Math.abs(x), Math.abs(y)) * 1e-5;
        if (far > 1) {
          const u = hasPen ? prevX : 0,
            v = hasPen ? prevY : 0;
          x = u + (x - u) / far;
          y = v + (y - v) / far;
        }
        if (hasPen) ctx.lineTo(x, y);
        else ctx.moveTo(x, y);
        prevX = x;
        prevY = y;
        hasPen = true;
        if (k === 0) break;
      }
    }
    ctx.stroke();
    ctx.restore();
  }
  if (S.arrows) {
    const d = 42,
      xStart = f.ix(d / 2),
      dx = d / f.sx,
      yStart = f.iy(d / 2),
      dy = -d / f.sy;
    let hc = 0;
    ctx.save();
    ctx.strokeStyle = ctx.fillStyle = C.force;
    ctx.lineWidth = 2;
    ctx.setLineDash([]);
    ctx.beginPath();
    for (let py = d / 2, iy = 0; py < h; py += d, iy++) {
      const wy = yStart + iy * dy;
      for (let px = d / 2, ix = 0; px < w; px += d, ix++) {
        q.totalField(xStart + ix * dx, wy, fieldOut);
        const ex = fieldOut[0],
          ey = fieldOut[1],
          m = Math.sqrt(ex * ex + ey * ey) || 1,
          l = (17 * m) / (m + 0.25),
          len = l + l;
        if (!(len > 1.5) || !Number.isFinite(len)) continue;
        const ux = ex / m,
          uy = -ey / m,
          x0 = px - ux * l,
          y0 = py - uy * l,
          x1 = px + ux * l,
          y1 = py + uy * l,
          hh = len * 0.7 < 7 ? len * 0.7 : 7;
        ctx.moveTo(x0, y0);
        ctx.lineTo(x1 - ux * hh * 0.8, y1 - uy * hh * 0.8);
        if (hc + 4 > headBuf.length) {
          const grown = new Float32Array(headBuf.length * 2);
          grown.set(headBuf);
          headBuf = grown;
        }
        headBuf[hc++] = x1;
        headBuf[hc++] = y1;
        headBuf[hc++] = ux * hh;
        headBuf[hc++] = uy * hh;
      }
    }
    ctx.stroke();
    ctx.beginPath();
    for (let i = 0; i < hc; i += 4) {
      const x1 = headBuf[i],
        y1 = headBuf[i + 1],
        vx = headBuf[i + 2],
        vy = headBuf[i + 3];
      ctx.moveTo(x1, y1);
      ctx.lineTo(x1 - vx - vy * 0.5, y1 - vy + vx * 0.5);
      ctx.lineTo(x1 - vx + vy * 0.5, y1 - vy - vx * 0.5);
    }
    ctx.fill();
    ctx.restore();
  }
  const p = q.now;
  if (S.ear) {
    f.line([[p.x, p.y], [ear.x, ear.y]], { color: "muted", width: 1.2, dash: [4, 5] });
    const [ex, ey] = q.field(ear.x, ear.y).far,
      m = Math.hypot(ex, ey);
    if (m > 1e-3) f.arrow(ear.x, ear.y, ear.x + (ex / m) * (m / (m + 0.4)), ear.y + (ey / m) * (m / (m + 0.4)), { color: "accent", width: 4, head: 12 });
    f.dot(ear.x, ear.y, { r: 9, fill: "tile2" });
    f.text("P", ear.x, ear.y, { dx: 12, dy: -10, size: 15 });
  }
  f.arrow(p.x, p.y, p.x + p.bx, p.y + p.by, { color: "vel", width: 4, head: 12 });
  const a = Math.hypot(p.ax, p.ay);
  if (a > 0.02) f.arrow(p.x, p.y, p.x + (p.ax / a) * Math.min(1, a / 2), p.y + (p.ay / a) * Math.min(1, a / 2), { color: "acc", width: 4, head: 12 });
  f.dot(p.x, p.y, { r: 14, fill: "tile2", width: 3 });
  f.text("+", p.x, p.y, { dy: 7, align: "center", size: 20, halo: false });
}
let rgbCtx = null;
function rgb(css) {
  const s = String(css).trim();
  if (s[0] === "#") {
    if (s.length === 7) return [parseInt(s.slice(1, 3), 16), parseInt(s.slice(3, 5), 16), parseInt(s.slice(5, 7), 16), 255];
    if (s.length === 4) return [parseInt(s[1] + s[1], 16), parseInt(s[2] + s[2], 16), parseInt(s[3] + s[3], 16), 255];
  }
  const m = s.match(/^rgba?\(\s*([\d.]+)\s*[,\s]\s*([\d.]+)\s*[,\s]\s*([\d.]+)/);
  if (m) return [+m[1] | 0, +m[2] | 0, +m[3] | 0, 255];
  rgbCtx ||= Object.assign(document.createElement("canvas"), { width: 1, height: 1 }).getContext("2d", { willReadFrequently: true });
  rgbCtx.fillStyle = s;
  rgbCtx.fillRect(0, 0, 1, 1);
  return [...rgbCtx.getImageData(0, 0, 1, 1).data];
}

// ---------- the probes: a dot at each knot of a net, as large as the field it feels, in the colour of its side
function drawDots(g, box) {
  const { S, C, w, h } = box,
    f = plane(box),
    { ctx } = g,
    d = S.gap,
    nx = Math.ceil(w / d),
    ny = Math.ceil(h / d),
    most = d * 0.62, // the strongest ones touch
    sides = [[], []],
    strong = [],
    trackFelt = !!fallEl?.offsetParent,
    px0 = (w - (nx - 1) * d) / 2,
    py0 = (h - (ny - 1) * d) / 2,
    x0 = f.ix(px0),
    y0 = f.iy(py0),
    dx = d / f.sx,
    dy = -d / f.sy;
  if (trackFelt) felt = [];
  const dot = (list, color) => {
    ctx.fillStyle = color;
    ctx.beginPath();
    for (let k = 0; k < list.length; k++) {
      const p = list[k];
      ctx.moveTo(p[0] + p[2], p[1]);
      ctx.arc(p[0], p[1], p[2], 0, 7);
    }
    ctx.fill();
  };
  for (let j = 0; j < ny; j++) {
    const py = py0 + j * d,
      y = y0 + j * dy,
      by = y - bead.y;
    for (let i = 0; i < nx; i++) {
      const px = px0 + i * d,
        x = x0 + i * dx,
        e = waves.at(x, y),
        ae = Math.abs(e),
        m = ae * S.gain;
      if (trackFelt) {
        const bx = x - bead.x;
        felt.push([Math.sqrt(bx * bx + by * by), ae]);
      }
      const r = Math.max(1.3, (most * m) / (m + 0.35));
      sides[e > 0 ? 0 : 1].push([px, py, r]);
      if (m > 1) strong.push([px, py, r * Math.min(0.62, 0.35 * Math.log2(m + 1))]);
    }
  }
  dot(sides[0], C.accent);
  dot(sides[1], C.ep);
  dot(strong, C.tile2); // the core of the strongest
  const cut = (x, y, k) => ((l) => (l > 1.8 ? 1.8 / l : 1) * k)(Math.hypot(x, y) * k),
    v = cut(bead.vx, bead.vy, 0.5),
    a = cut(...acc, 0.35);
  f.arrow(bead.x, bead.y, bead.x + bead.vx * v, bead.y + bead.vy * v, { color: "vel", width: 4, head: 12 });
  f.arrow(bead.x, bead.y, bead.x + acc[0] * a, bead.y + acc[1] * a, { color: "acc", width: 4, head: 12 });
  f.dot(bead.x, bead.y, { r: 14, fill: "surface", width: 3 });
  f.text("+", bead.x, bead.y, { dy: 7, align: "center", size: 20, halo: false });
}

// ---------- far: the plane wave in 3D. Everything is a list of pieces with a depth, painted from the back
const L = 5; // the axis goes from −L to L; the screen is at L, the polariser at 0
const EMPTY_DASH = [];
function draw3D(g, box) {
  const { S, C, w, h } = box,
    { ctx } = g,
    H = h - box.up,
    k = Math.min(w / 8.4, H / 4.4) * cam.k,
    cx = w * (w > 600 ? 0.47 : 0.5),
    cy = H * 0.52,
    cyaw = Math.cos(cam.yaw),
    syaw = Math.sin(cam.yaw),
    cpitch = Math.cos(cam.pitch),
    spitch = Math.sin(cam.pitch),
    ax = S.ax,
    ay = S.ay,
    dRad = (S.delta * Math.PI) / 180,
    hasPol = S.pol,
    hasTwo = two(S),
    th1Rad = (S.th * Math.PI) / 180,
    c1 = Math.cos(th1Rad),
    s1 = Math.sin(th1Rad),
    th2Rad = (S.th2 * Math.PI) / 180,
    c2 = Math.cos(th2Rad),
    s2 = Math.sin(th2Rad),
    invLam = 1 / S.lambda,
    twoPi = 2 * Math.PI;
  const P = (x, y, z) => {
    const a = x * cyaw - z * syaw,
      b = x * syaw + z * cyaw;
    return [cx + a * k, cy - (y * cpitch - b * spitch) * k, y * spitch + b * cpitch];
  };
  const items = [];
  const seg = (p, r, color, width, alpha = 1, dash = null, head = 0) => items.push({ d: (p[2] + r[2]) / 2, p, r, color, width, alpha, dash, head });
  const evalAt = (p, zone) => {
    let ex = ax * Math.cos(p),
      ey = ay * Math.cos(p + dRad);
    if (zone >= 1) {
      const e = ex * c1 + ey * s1;
      ex = e * c1;
      ey = e * s1;
      if (zone === 2) {
        const e2 = ex * c2 + ey * s2;
        ex = e2 * c2;
        ey = e2 * s2;
      }
    }
    return { ex, ey, bx: -ey, by: ex };
  };
  const at = (z) => evalAt(twoPi * (z * invLam - tw), hasTwo && z > Z2 ? 2 : hasPol && z > 0 ? 1 : 0);
  // the axis, with the direction of travel
  for (let z = -L; z < L; z += 0.5) seg(P(0, 0, z), P(0, 0, z + 0.5), C.ink, 1.8);
  seg(P(0, 0, L), P(0, 0, L + 0.7), C.ink, 1.8, 1, null, 9);
  const step = S.lambda / 24;
  // a curve is cut where a polariser changes the wave
  const cut = (z) => (hasPol && z - step <= 0 && z > 0) || (hasTwo && z - step <= Z2 && z > Z2);
  if (S.b || S.e || S.comp) {
    let lastB = null,
      lastE = null,
      lastCx = null,
      lastCy = null;
    const compDash = [5, 4];
    for (let z = -L, i = 0; z <= L + 1e-9; z += step, i++) {
      const v = at(z),
        isCut = cut(z),
        axisPt = i % 2 === 0 && (S.b || S.e) ? P(0, 0, z) : null;
      if (S.b) {
        const tip = P(v.bx, v.by, z);
        if (lastB && !isCut) seg(lastB, tip, C.pos, 3);
        if (axisPt) seg(axisPt, tip, C.pos, 1.6, 0.75, null, 6);
        lastB = tip;
      }
      if (S.e) {
        const tip = P(v.ex, v.ey, z);
        if (lastE && !isCut) seg(lastE, tip, C.accent, 3);
        if (axisPt) seg(axisPt, tip, C.accent, 1.6, 0.75, null, 6);
        lastE = tip;
      }
      if (S.comp) {
        const px = P(v.ex, 0, z),
          py = P(0, v.ey, z);
        if (lastCx && !isCut) {
          seg(lastCx, px, C.ek, 2, 1, compDash);
          seg(lastCy, py, C.mom, 2, 1, compDash);
        }
        lastCx = px;
        lastCy = py;
      }
    }
  }
  const sheetAt = (z, r, fill) => items.push({ d: P(0, 0, z)[2] - 0.01, poly: [[-r, -r], [r, -r], [r, r], [-r, r]].map(([x, y]) => P(x, y, z)), fill });
  const pols = [...(hasPol ? [[0, c1, s1]] : []), ...(hasTwo ? [[Z2, c2, s2]] : [])];
  for (let pi = 0; pi < pols.length; pi++) {
    const [z0, c, s] = pols[pi];
    sheetAt(z0, 1.15, C.tile2);
    for (const o of [-0.7, -0.35, 0, 0.35, 0.7]) {
      const n = Math.sqrt(1.1 - o * o);
      seg(P(-o * s - n * c, o * c - n * s, z0), P(-o * s + n * c, o * c + n * s, z0), C.ink, o ? 1.2 : 3, o ? 0.6 : 1);
    }
  }
  sheetAt(L, 1.15, C.surface);
  // what the tip of E draws on the screen
  let last = null;
  const endZone = hasTwo ? 2 : hasPol ? 1 : 0,
    screenDash = [4, 3];
  for (let i = 0; i <= 60; i++) {
    const v = evalAt((i / 60) * twoPi, endZone),
      p = P(v.ex, v.ey, L);
    if (last) seg(last, p, C.muted, 2, 1, screenDash);
    last = p;
  }
  const now = at(L);
  seg(P(0, 0, L), P(now.ex, now.ey, L), C.accent, 4, 1, null, 11);
  items.sort((a, b) => a.d - b.d);
  ctx.save();
  ctx.lineCap = "round";
  let curAlpha = -1,
    curDash = EMPTY_DASH;
  ctx.setLineDash(EMPTY_DASH);
  for (let i = 0; i < items.length; i++) {
    const o = items[i];
    if (o.poly) {
      if (curDash !== EMPTY_DASH) {
        ctx.setLineDash(EMPTY_DASH);
        curDash = EMPTY_DASH;
      }
      ctx.beginPath();
      const poly = o.poly;
      ctx.moveTo(poly[0][0], poly[0][1]);
      ctx.lineTo(poly[1][0], poly[1][1]);
      ctx.lineTo(poly[2][0], poly[2][1]);
      ctx.lineTo(poly[3][0], poly[3][1]);
      ctx.closePath();
      if (curAlpha !== 0.45) ctx.globalAlpha = curAlpha = 0.45;
      ctx.fillStyle = o.fill;
      ctx.fill();
      ctx.globalAlpha = curAlpha = 1;
      ctx.strokeStyle = C.ink;
      ctx.lineWidth = 1.8;
      ctx.stroke();
    } else {
      if (curAlpha !== o.alpha) ctx.globalAlpha = curAlpha = o.alpha;
      if (o.head) {
        const x0 = o.p[0],
          y0 = o.p[1],
          x1 = o.r[0],
          y1 = o.r[1],
          dx = x1 - x0,
          dy = y1 - y0,
          len = Math.sqrt(dx * dx + dy * dy);
        if (len > 1.5 && Number.isFinite(len)) {
          if (curDash !== EMPTY_DASH) {
            ctx.setLineDash(EMPTY_DASH);
            curDash = EMPTY_DASH;
          }
          const ux = dx / len,
            uy = dy / len,
            hh = len * 0.7 < o.head ? len * 0.7 : o.head;
          ctx.strokeStyle = ctx.fillStyle = o.color;
          ctx.lineWidth = o.width;
          ctx.beginPath();
          ctx.moveTo(x0, y0);
          ctx.lineTo(x1 - ux * hh * 0.8, y1 - uy * hh * 0.8);
          ctx.stroke();
          ctx.beginPath();
          ctx.moveTo(x1, y1);
          ctx.lineTo(x1 - ux * hh - uy * hh * 0.5, y1 - uy * hh + ux * hh * 0.5);
          ctx.lineTo(x1 - ux * hh + uy * hh * 0.5, y1 - uy * hh - ux * hh * 0.5);
          ctx.fill();
        }
      } else {
        const d = o.dash || EMPTY_DASH;
        if (curDash !== d) {
          ctx.setLineDash(d);
          curDash = d;
        }
        ctx.strokeStyle = o.color;
        ctx.lineWidth = o.width;
        ctx.beginPath();
        ctx.moveTo(o.p[0], o.p[1]);
        ctx.lineTo(o.r[0], o.r[1]);
        ctx.stroke();
      }
    }
  }
  ctx.restore();
  // names on the axes, at the near end
  const o = P(0, 0, -L);
  for (const [name, p] of [["x", P(1.35, 0, -L)], ["y", P(0, 1.35, -L)], ["z", P(0, 0, L + 0.95)]]) {
    if (name !== "z") arrowPx(ctx, o[0], o[1], o[0] + (p[0] - o[0]) * 0.85, o[1] + (p[1] - o[1]) * 0.85, C.ink, 1.8, 7);
    g.text(name, p[0], p[1], { align: "center", dy: 4, size: 15 });
  }
  front(g, box);
}

// the screen seen from the front, looking back at the source
function front(g, box) {
  const { S, w, h } = box,
    d = w < 600 ? 108 : 132,
    f = box.frame({ l: 14, t: h - box.up - d - (w < 600 ? 12 : -30), w: d, h: d }, { x0: -1.5, x1: 1.5, y0: -1.5, y1: 1.5 });
  const v = (p) => (two(S) ? polarise2(S, p, S.th, S.th2) : S.pol ? polarise(S, p, S.th) : wave(S, p)),
    now = v(phi(L, tw, S.lambda));
  f.begin();
  f.line([[-1.5, 0], [1.5, 0]], { color: "gridline", width: 1.5 });
  f.line([[0, -1.5], [0, 1.5]], { color: "gridline", width: 1.5 });
  f.line(Array.from({ length: 61 }, (_, i) => ((q) => [q.ex, q.ey])(v((i / 60) * 2 * Math.PI))), { color: "muted", width: 2 });
  if (S.b) f.arrow(0, 0, now.bx, now.by, { color: "pos", width: 3 });
  f.arrow(0, 0, now.ex, now.ey, { color: "accent", width: 3.5 });
  f.end();
}
