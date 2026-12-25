// Wave Lab · main.js
// "charge": a charge that moves, and its field that spreads at the speed of light. "wave": far away, the plane wave in 3D.
import { initBox, arrowPx } from "../../kit/box.js";
import STRINGS from "./strings.js";
import { motionAt, Charge, phi, wave, polarise, passed, ellipse, project } from "./model.js";

const schema = [
  { id: "view", type: "seg", label: "p.view", options: ["charge", "wave"].map((v) => ({ v, label: `v.${v}` })), default: "charge" },
  { id: "motion", type: "seg", label: "p.motion", options: ["osc", "circ", "kick", "hand"].map((v) => ({ v, label: `m.${v}` })), default: "osc", group: "charge" },
  { id: "beta", type: "slider", label: "p.beta", unit: "c", min: 0.05, max: 0.95, step: 0.01, decimals: 2, default: 0.5, group: "charge" },
  { id: "size", type: "slider", label: "p.size", min: 0.1, max: 1.5, step: 0.05, decimals: 2, default: 0.25, group: "charge" },
  { id: "n", type: "slider", label: "p.n", min: 8, max: 48, step: 4, decimals: 0, default: 24, group: "charge" },
  { id: "field", type: "toggle", label: "lg.lines", default: true, group: "charge" },
  { id: "map", type: "toggle", label: "lg.map", default: true, group: "charge" },
  { id: "arrows", type: "toggle", label: "lg.arrows", default: false, group: "charge" },
  { id: "ax", type: "slider", label: "p.ax", min: 0, max: 1, step: 0.01, decimals: 2, default: 1, group: "wave" },
  { id: "ay", type: "slider", label: "p.ay", min: 0, max: 1, step: 0.01, decimals: 2, default: 0, group: "wave" },
  { id: "delta", type: "slider", label: "p.delta", unit: "°", min: -180, max: 180, step: 5, decimals: 0, default: 0, group: "wave" },
  { id: "lambda", type: "slider", label: "p.lambda", min: 1, max: 6, step: 0.1, decimals: 1, default: 3, group: "wave" },
  { id: "pol", type: "toggle", label: "p.pol", default: false, group: "wave" },
  { id: "th", type: "slider", label: "p.th", unit: "°", min: 0, max: 180, step: 1, decimals: 0, default: 45, group: "wave", showWhen: (s) => s.pol },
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
  from = null;

function begin(S) {
  q = new Charge(S.n, 10);
  clock = 0;
  speed = [0, 0];
  target = null;
  q.start(...(S.motion === "hand" ? [0, 0] : motionAt(S.motion, 0, S.beta, S.size)));
  // the wave is already there when the page opens
  if (S.motion !== "hand") for (let i = 0; i < 6 / DT; i++) advance(S);
}
function advance(S) {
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
  const H = box.h - box.up,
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
    if (["motion", "beta", "size", "n", null].includes(id)) begin(S);
  },
  sync(box) {
    for (const el of document.querySelectorAll("[data-only]")) el.hidden = el.dataset.only !== box.S.view;
  },
  restart({ S }) {
    begin(S);
    tw = 0;
  },
  fit() {
    Object.assign(cam, HOME, { k: 1 });
    zoom = 1;
  },
  wheel(f, x, y, box) {
    if (box.S.view === "charge") zoom = Math.min(4, Math.max(0.5, zoom * f));
    else cam.k = Math.min(4, Math.max(0.5, cam.k * f));
    box.redraw();
  },
  step(dt, { S }) {
    if (S.view === "wave") tw += dt * 0.35 * S.speed;
    else for (let i = 0, n = Math.max(1, Math.round((dt * S.speed * 0.6) / DT)); i < n; i++) advance(S);
  },
  handles: (box) => {
    if (box.S.view !== "charge") return [];
    const f = plane(box);
    return [{ id: "q", px: f.X(q.now.x), py: f.Y(q.now.y), r: 16 }];
  },
  move(id, x, y, box) {
    const f = plane(box);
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
  readout({ S, fmtNum, t }) {
    if (S.view === "charge") {
      const { bx, by } = q.now;
      return [[t("r.v"), `${fmtNum(Math.hypot(bx, by), 2)} c`]];
    }
    const e = ellipse(S);
    return [
      [t("r.pol"), t(`e.${e.kind}`)],
      ...(S.pol ? [["I/I₀", fmtNum(passed(S, S.th), 2)]] : []),
    ];
  },
  draw(g, box) {
    box.S.view === "charge" ? drawCharge(g, box) : draw3D(g, box);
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
    return S.pol && z > 0 ? polarise(S, f, S.th) : wave(S, f);
  };
  // the axis, with the direction of travel
  for (let z = -L; z < L; z += 0.5) seg(P(0, 0, z), P(0, 0, z + 0.5), C.ink, 1.8);
  seg(P(0, 0, L), P(0, 0, L + 0.7), C.ink, 1.8, 1, null, 9);
  const step = S.lambda / 24;
  const field = (x, y, color) => {
    let last = null;
    for (let z = -L, i = 0; z <= L + 1e-9; z += step, i++) {
      const v = at(z),
        tip = P(v[x], v[y], z);
      // the curve is cut at the polariser, where the wave changes
      if (last && !(S.pol && z - step <= 0 && z > 0)) seg(last, tip, color, 3);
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
      if (a && !(S.pol && z - step <= 0 && z > 0)) b.forEach((p, i) => seg(a[i], p, i ? C.mom : C.ek, 2, 1, [5, 4]));
      a = b;
    }
  }
  const sheetAt = (z, r, fill) => items.push({ d: P(0, 0, z)[2] - 0.01, poly: [[-r, -r], [r, -r], [r, r], [-r, r]].map(([x, y]) => P(x, y, z)), fill });
  if (S.pol) {
    sheetAt(0, 1.15, C.tile2);
    const a = (S.th * Math.PI) / 180;
    for (const o of [-0.7, -0.35, 0, 0.35, 0.7]) {
      const n = Math.sqrt(1.1 - o * o),
        c = Math.cos(a),
        s = Math.sin(a);
      seg(P(-o * s - n * c, o * c - n * s, 0), P(-o * s + n * c, o * c + n * s, 0), C.ink, o ? 1.2 : 3, o ? 0.6 : 1);
    }
  }
  sheetAt(L, 1.15, C.surface);
  // what the tip of E draws on the screen
  let last = null;
  for (let i = 0; i <= 60; i++) {
    const f = (i / 60) * 2 * Math.PI,
      v = S.pol ? polarise(S, f, S.th) : wave(S, f),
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
  const v = (p) => (S.pol ? polarise(S, p, S.th) : wave(S, p)),
    now = v(phi(L, tw, S.lambda));
  f.begin();
  f.line([[-1.5, 0], [1.5, 0]], { color: "gridline", width: 1.5 });
  f.line([[0, -1.5], [0, 1.5]], { color: "gridline", width: 1.5 });
  f.line(Array.from({ length: 61 }, (_, i) => ((q) => [q.ex, q.ey])(v((i / 60) * 2 * Math.PI))), { color: "muted", width: 2 });
  if (S.b) f.arrow(0, 0, now.bx, now.by, { color: "pos", width: 3 });
  f.arrow(0, 0, now.ex, now.ey, { color: "accent", width: 3.5 });
  f.end();
}
