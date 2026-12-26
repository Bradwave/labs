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

initBox({
  slug: "wave-lab",
  name: "Wave Lab",
  strings: STRINGS,
  schema,
  plane: null,
  playing: true,
  change(id, { S }) {
    if (["motion", "beta", "size", "n", "ear", null].includes(id)) begin(S);
    if (["motion", "beta", "size", "view", null].includes(id)) calmDown(S);
  },
  sync(box) {
    for (const el of document.querySelectorAll("[data-only]")) el.hidden = !el.dataset.only.split(" ").includes(box.S.view);
    const { S, t, fmtNum } = box;
    document.getElementById("noear").hidden = S.ear;
    document.getElementById("nopol").hidden = S.pol;
    const rows = [["ml.start", 1], ...(S.pol ? [["ml.one", passed(S, S.th)]] : []), ...(two(S) ? [["ml.two", passed2(S, S.th, S.th2)], ["ml.only2", passed(S, S.th2)]] : [])];
    document.getElementById("steps").innerHTML = S.pol ? rows.map(([k, v]) => `<tr><td>${t(k)}</td><td><b>${fmtNum(v * 100, 1)}%</b></td></tr>`).join("") : "";
    document.getElementById("magic").hidden = !(two(S) && passed(S, S.th2) < 0.005 && passed2(S, S.th, S.th2) > 0.05);
  },
  restart({ S }) {
    begin(S);
    calmDown(S);
    tw = 0;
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
    if (S.view === "wave") tw += dt * 0.35 * S.speed;
    else if (S.view === "dots") for (owed += dt * RUSH * S.speed; owed >= waves.dt; owed -= waves.dt) ripple(S);
    else for (let i = 0, n = Math.max(1, Math.round((dt * S.speed * 0.6) / DT)); i < n; i++) advance(S);
  },
  handles: (box) => {
    if (box.S.view !== "charge") return [];
    const f = plane(box);
    return [{ id: "q", px: f.X(q.now.x), py: f.Y(q.now.y), r: 16 }, ...(box.S.ear ? [{ id: "ear", px: f.X(ear.x), py: f.Y(ear.y), r: 10 }] : [])];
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
        const m = Math.max(0.05, ...heard.flatMap((h) => [Math.abs(h[1]), Math.abs(h[2])])) * 1.12,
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
        const far = Math.max(...felt.map((d) => d[0])),
          m = Math.max(0.2, ...felt.map((d) => d[1])) * 1.1;
        return { x0: 0, x1: far, y0: 0, y1: m, labelX: t("fa.x"), labelY: t("fa.y") };
      },
      draw(f) {
        const { ctx } = f,
          top = Math.max(...felt.map(([r, e]) => (r > 0.5 ? r * e : 0)));
        ctx.fillStyle = f.color("accent");
        for (const [r, e] of felt) ctx.fillRect(f.X(r) - 1.5, f.Y(e) - 1.5, 3, 3);
        f.curve((r) => (r > 0.05 ? top / r : NaN), { color: "ink", width: 2, dash: [6, 4] });
      },
    },
    // Malus: the intensity after the last polariser for every angle of it; a press turns it
    malus: {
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
    ({ charge: drawCharge, dots: drawDots, wave: draw3D })[box.S.view](g, box);
  },
});

// ---------- near: the moving charge
const sheet = document.createElement("canvas");
let tints = null;
function drawCharge(g, box) {
  const { S, C, w, h } = box,
    f = plane(box),
    { ctx } = g;
  if (S.map) {
    const d = 10,
      nx = Math.ceil(w / d) + 1,
      ny = Math.ceil(h / d) + 1,
      c = sheet.getContext("2d", { willReadFrequently: true });
    if (tints?.of !== C) tints = { of: C, up: rgb(C.accent), down: rgb(C.ep) };
    if (sheet.width !== nx || sheet.height !== ny) Object.assign(sheet, { width: nx, height: ny });
    const im = c.createImageData(nx, ny);
    for (let j = 0, i = 0; j < ny; j++)
      for (let k = 0; k < nx; k++, i += 4) {
        const x = f.ix(k * d),
          y = f.iy(j * d),
          [ex, ey] = q.field(x, y).far,
          across = (ey * x - ex * y) / (Math.hypot(x, y) || 1), // the radiated field is sideways: which side
          m = Math.abs(across) * 2;
        im.data.set(across > 0 ? tints.up : tints.down, i);
        im.data[i + 3] = (200 * m) / (m + 0.6);
      }
    c.putImageData(im, 0, 0);
    ctx.drawImage(sheet, -d / 2, -d / 2, nx * d, ny * d);
  }
  if (S.field) for (let i = 0; i < q.n; i++) f.line(q.line(i, 3), { color: "ink", width: 1.7 });
  if (S.arrows) {
    const d = 42;
    for (let py = d / 2; py < h; py += d)
      for (let px = d / 2; px < w; px += d) {
        const { near, far } = q.field(f.ix(px), f.iy(py)),
          ex = near[0] + far[0],
          ey = near[1] + far[1],
          m = Math.hypot(ex, ey) || 1,
          l = (34 * m) / (m + 0.25) / 2;
        arrowPx(ctx, px - (ex / m) * l, py + (ey / m) * l, px + (ex / m) * l, py - (ey / m) * l, C.force, 2, 7);
      }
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
function rgb(css) {
  const c = Object.assign(document.createElement("canvas"), { width: 1, height: 1 }).getContext("2d");
  c.fillStyle = css;
  c.fillRect(0, 0, 1, 1);
  return [...c.getImageData(0, 0, 1, 1).data];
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
    strong = [];
  felt = [];
  const dot = (list, color) => {
    ctx.fillStyle = color;
    ctx.beginPath();
    for (const [x, y, r] of list) {
      ctx.moveTo(x + r, y);
      ctx.arc(x, y, r, 0, 7);
    }
    ctx.fill();
  };
  for (let j = 0; j < ny; j++)
    for (let i = 0; i < nx; i++) {
      const px = (w - (nx - 1) * d) / 2 + i * d,
        py = (h - (ny - 1) * d) / 2 + j * d,
        x = f.ix(px),
        y = f.iy(py),
        e = waves.at(x, y),
        m = Math.abs(e) * S.gain;
      felt.push([Math.hypot(x - bead.x, y - bead.y), Math.abs(e)]);
      const r = Math.max(1.3, (most * m) / (m + 0.35));
      sides[e > 0 ? 0 : 1].push([px, py, r]);
      if (m > 1) strong.push([px, py, r * Math.min(0.62, 0.35 * Math.log2(m + 1))]);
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
function draw3D(g, box) {
  const { S, C, w, h } = box,
    { ctx } = g,
    H = h - box.up,
    k = Math.min(w / 8.4, H / 4.4) * cam.k,
    cx = w * (w > 600 ? 0.47 : 0.5),
    cy = H * 0.52;
  const P = (x, y, z) => {
    const [a, b, d] = project([x, y, z], cam.yaw, cam.pitch);
    return [cx + a * k, cy - b * k, d];
  };
  const items = [];
  const seg = (p, r, color, width, alpha = 1, dash = null, head = 0) => items.push({ d: (p[2] + r[2]) / 2, p, r, color, width, alpha, dash, head });
  const at = (z) => {
    const f = phi(z, tw, S.lambda);
    return two(S) && z > Z2 ? polarise2(S, f, S.th, S.th2) : S.pol && z > 0 ? polarise(S, f, S.th) : wave(S, f);
  };
  // the axis, with the direction of travel
  for (let z = -L; z < L; z += 0.5) seg(P(0, 0, z), P(0, 0, z + 0.5), C.ink, 1.8);
  seg(P(0, 0, L), P(0, 0, L + 0.7), C.ink, 1.8, 1, null, 9);
  const step = S.lambda / 24;
  // a curve is cut where a polariser changes the wave
  const cut = (z) => (S.pol && z - step <= 0 && z > 0) || (two(S) && z - step <= Z2 && z > Z2);
  const field = (x, y, color) => {
    let last = null;
    for (let z = -L, i = 0; z <= L + 1e-9; z += step, i++) {
      const v = at(z),
        tip = P(v[x], v[y], z);
      if (last && !cut(z)) seg(last, tip, color, 3);
      if (i % 2 === 0) seg(P(0, 0, z), tip, color, 1.6, 0.75, null, 6);
      last = tip;
    }
  };
  if (S.b) field("bx", "by", C.pos);
  if (S.e) field("ex", "ey", C.accent);
  if (S.comp) {
    let a = null;
    for (let z = -L; z <= L + 1e-9; z += step) {
      const v = at(z),
        b = [P(v.ex, 0, z), P(0, v.ey, z)];
      if (a && !cut(z)) b.forEach((p, i) => seg(a[i], p, i ? C.mom : C.ek, 2, 1, [5, 4]));
      a = b;
    }
  }
  const sheetAt = (z, r, fill) => items.push({ d: P(0, 0, z)[2] - 0.01, poly: [[-r, -r], [r, -r], [r, r], [-r, r]].map(([x, y]) => P(x, y, z)), fill });
  for (const [z0, th] of [...(S.pol ? [[0, S.th]] : []), ...(two(S) ? [[Z2, S.th2]] : [])]) {
    sheetAt(z0, 1.15, C.tile2);
    const a = (th * Math.PI) / 180;
    for (const o of [-0.7, -0.35, 0, 0.35, 0.7]) {
      const n = Math.sqrt(1.1 - o * o),
        c = Math.cos(a),
        s = Math.sin(a);
      seg(P(-o * s - n * c, o * c - n * s, z0), P(-o * s + n * c, o * c + n * s, z0), C.ink, o ? 1.2 : 3, o ? 0.6 : 1);
    }
  }
  sheetAt(L, 1.15, C.surface);
  // what the tip of E draws on the screen
  let last = null;
  for (let i = 0; i <= 60; i++) {
    const f = (i / 60) * 2 * Math.PI,
      v = two(S) ? polarise2(S, f, S.th, S.th2) : S.pol ? polarise(S, f, S.th) : wave(S, f),
      p = P(v.ex, v.ey, L);
    if (last) seg(last, p, C.muted, 2, 1, [4, 3]);
    last = p;
  }
  const now = at(L);
  seg(P(0, 0, L), P(now.ex, now.ey, L), C.accent, 4, 1, null, 11);
  items.sort((a, b) => a.d - b.d);
  for (const o of items) {
    ctx.save();
    if (o.poly) {
      ctx.beginPath();
      o.poly.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
      ctx.closePath();
      ctx.globalAlpha = 0.45;
      ctx.fillStyle = o.fill;
      ctx.fill();
      ctx.globalAlpha = 1;
      ctx.strokeStyle = C.ink;
      ctx.lineWidth = 1.8;
      ctx.stroke();
    } else {
      ctx.globalAlpha = o.alpha;
      if (o.head) arrowPx(ctx, o.p[0], o.p[1], o.r[0], o.r[1], o.color, o.width, o.head);
      else {
        ctx.strokeStyle = o.color;
        ctx.lineWidth = o.width;
        ctx.lineCap = "round";
        if (o.dash) ctx.setLineDash(o.dash);
        ctx.beginPath();
        ctx.moveTo(o.p[0], o.p[1]);
        ctx.lineTo(o.r[0], o.r[1]);
        ctx.stroke();
      }
    }
    ctx.restore();
  }
  // names on the axes, at the near end
  for (const [name, p] of [["x", P(1.35, 0, -L)], ["y", P(0, 1.35, -L)], ["z", P(0, 0, L + 0.95)]]) {
    const o = P(0, 0, -L);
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
