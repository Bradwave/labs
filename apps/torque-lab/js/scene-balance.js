// Torque Lab · scene-balance.js
// Balance: weights on a beam, and an uneven bat that can be cut where it balances.
import { g as G, beamTorques, beamInertia, batPieces, batRadius } from "./bench.js";
import { sizeOf, centreMark, clamp } from "../../kit/figures.js";
import { drawBars } from "../../kit/scenes.js";

const NAMES = ["A", "B", "C"],
  FILL = ["tile2", "accent", "f-link"],
  STOP = 0.24; // the beam rests on its stops, rad
let time = 0,
  tilt = 0,
  w = 0,
  apart = 0; // the pieces of the bat, from 0 (whole) to 1 (on the scales)
const list = (S) => NAMES.map((n) => [S[`b${n}x`], S[`b${n}m`]]).filter((q) => q[1] > 0);
const state = (S) => {
  if (S.bwhat === "beam") {
    const q = beamTorques(list(S), S.bp, S.bm);
    return { ...q, I: beamInertia(list(S), S.bp, S.bm) };
  }
  const { left, right } = batPieces(S.bq),
    a = left.m * G * (S.bq - left.x),
    b = right.m * G * (right.x - S.bq);
  return { left: a, right: b, net: a - b, I: 0.35 };
};
// friction of the pivot: a balance found by eye holds
const REST = 0.03;
const pivot = (S) => (S.bwhat === "beam" ? S.bp : S.bq);

export default {
  id: "balance",
  icon: '<path d="M2 10h20M12 10l-4 9h8z"/><rect class="f" x="3" y="4" width="5" height="5"/><rect class="f" x="17" y="6" width="3" height="3"/>',
  auto: (S) => S.bwhat === "bat" && S.bcut,
  plane: { x0: -1.25, x1: 1.25, y0: -0.95, y1: 0.95 },
  schema: [
    { id: "bwhat", type: "seg", label: "p.bwhat", options: ["beam", "bat"].map((v) => ({ v, label: `sh.${v}` })), default: "beam" },
    ...NAMES.flatMap((n, i) => [
      { id: `b${n}m`, type: "stepper", label: `p.m${n}`, unit: "kg", min: 0, max: 6, step: 1, decimals: 0, default: [2, 3, 0][i], showWhen: (s) => s.bwhat === "beam" },
      { id: `b${n}x`, type: "number", label: `p.x${n}`, unit: "m", min: -1, max: 1, step: 0.05, decimals: 2, default: [-0.6, 0.7, 0.2][i], showWhen: (s) => s.bwhat === "beam" && s[`b${n}m`] > 0 },
    ]),
    { id: "bp", type: "slider", label: "p.pivot", unit: "m", min: -0.9, max: 0.9, step: 0.05, decimals: 2, default: 0, showWhen: (s) => s.bwhat === "beam" },
    { id: "bm", type: "slider", label: "p.beam", unit: "kg", min: 0, max: 6, step: 0.5, decimals: 1, default: 0, showWhen: (s) => s.bwhat === "beam" },
    { id: "bq", type: "slider", label: "p.pivot", unit: "m", min: -0.9, max: 0.9, step: 0.01, decimals: 2, default: 0, showWhen: (s) => s.bwhat === "bat" },
    { id: "bcut", type: "toggle", label: "p.cut", hint: "p.cutH", default: false, showWhen: (s) => s.bwhat === "bat" },
    { id: "bL", type: "toggle", label: "lg.arms", default: true },
    { id: "bT", type: "toggle", label: "lg.tau", default: true },
    { id: "bB", type: "toggle", label: "lg.bars", default: true },
  ],
  legend: [
    { key: "bL", color: "accent" },
    { key: "bT", color: "force" },
    { key: "bB", color: "tile2" },
  ],
  presets: [
    { label: "pre.beam", set: "" },
    { label: "pre.three", set: "bAm=4&bAx=-0.5&bBm=2&bBx=0.4&bCm=2&bCx=0.9" },
    { label: "pre.heavybeam", set: "bAm=3&bAx=-0.9&bBm=0&bCm=0&bm=4&bp=-0.5" },
    { label: "pre.bat", set: "bwhat=bat&bq=0" },
    { label: "pre.batcut", set: "bwhat=bat&bq=0.37&bcut=1" },
  ],
  note: "n.balance",
  reset() {
    time = tilt = w = apart = 0;
  },
  change(id, S, box) {
    if (id === "bcut") {
      tilt = w = 0;
      if (S.bcut && !box.running) box.play(true);
      if (!S.bcut) apart = 0;
    }
  },
  time: () => time,
  step(dt, S) {
    if (S.bwhat === "bat" && S.bcut) apart = Math.min(1, apart + dt * 1.4);
    else {
      const q = state(S),
        n = 8,
        h = dt / n;
      for (let i = 0; i < n; i++) {
        const tau = q.net * Math.cos(tilt);
        if (Math.abs(q.net) > REST) w += ((tau - 0.4 * w * q.I) / q.I) * h;
        tilt += w * h;
        if (Math.abs(tilt) > STOP) {
          tilt = Math.sign(tilt) * STOP;
          w *= -0.25;
          if (Math.abs(w) < 0.05) w = 0;
        }
      }
    }
    time += dt;
  },
  log: (S) => {
    const q = state(S);
    return { tilt: (tilt * 180) / Math.PI, left: q.left, right: -q.right, net: q.net };
  },
  readout(S, { fmtNum, t }) {
    const q = state(S);
    if (S.bwhat === "bat" && S.bcut) {
      const { left, right } = batPieces(S.bq);
      return [["m_1", fmtNum(left.m * 1000, 0, "g")], ["m_2", fmtNum(right.m * 1000, 0, "g")]];
    }
    return [
      ["\\tau ↺", fmtNum(q.left, 2, "N·m")],
      ["\\tau ↻", fmtNum(q.right, 2, "N·m")],
      [t("r.sum"), fmtNum(Math.abs(q.net) < REST ? 0 : q.net, 2, "N·m")],
    ];
  },
  handles(S) {
    const out = [],
      p = pivot(S);
    if (S.bwhat === "beam") NAMES.forEach((n) => S[`b${n}m`] && out.push({ id: n, x: p + (S[`b${n}x`] - p) * Math.cos(tilt), y: (p - S[`b${n}x`]) * -Math.sin(tilt) - 0.3, r: 22 }));
    if (!(S.bwhat === "bat" && S.bcut)) out.push({ id: "pivot", x: p, y: S.bwhat === "beam" ? -0.12 : -0.2, r: 20 });
    return out;
  },
  move(id, x, y, S, box) {
    if (id === "pivot") {
      if (S.bwhat === "beam") S.bp = clamp(Math.round(x / 0.05) * 0.05, -0.9, 0.9);
      else S.bq = clamp(Math.round(x * 100) / 100, -0.9, 0.9);
    } else S[`b${id}x`] = clamp(Math.round(x / 0.05) * 0.05, -1, 1);
    // while a hand moves something, a hand holds the beam
    tilt *= 0.8;
    w = 0;
    box.sync();
  },
  draw(g, S, box) {
    const z = sizeOf(box);
    g.line([[-9, -0.78], [9, -0.78]], { width: 2.5 });
    if (S.bwhat === "beam") beam(g, S, box, z);
    else bat(g, S, box, z);
    if (S.bB && !box.veil && !(S.bwhat === "bat" && S.bcut)) {
      const q = state(S);
      drawBars(g, box, [{ label: "\\tau ↺", value: q.left, color: "force" }, { label: "\\tau ↻", value: q.right, color: "f-link" }], { title: box.t("br.tau"), max: Math.max(5, q.left, q.right) });
    }
  },
  graphs: [
    { id: "t", title: "g.tilt", unit: "° ", lines: [{ key: "tilt", color: "pos", label: "g.tiltL" }], least: 20 },
    { id: "q", title: "g.tauLR", unit: "\\tau (N·m)", lines: [{ key: "left", color: "force", label: "↺" }, { key: "right", color: "f-link", label: "↻" }, { key: "net", color: "ink", dash: [6, 4], label: "g.sum" }] },
  ],
  questions: [
    { id: "bat", set: "bwhat=bat&bq=0.37", kind: "choice", text: "q.bat", options: ["q.bat.a", "q.bat.b", "q.bat.c"], right: 1, why: "y.bat", until: 1.6, go: (S) => (S.bcut = true) },
    {
      id: "where", set: "bAm=2&bAx=-0.9&bBm=0&bCm=3&bCx=0.2", kind: "mark", text: "q.where", line: () => [[0, 0], [1, 0]], start: 0.2, tol: 0.035,
      truth: () => 0.6, say: (u) => `${u.toFixed(2)} m`, why: "y.where", until: 2.2, put: (S, a) => (S.bCx = Math.round(a.u * 40) / 40),
    },
    { id: "double", set: "bAm=4&bAx=-0.4&bBm=2&bBx=0.8", kind: "choice", text: "q.double", options: ["q.dn.left", "q.dn.right", "q.dn.none"], right: 2, why: "y.double", until: 2 },
    { id: "bothfar", set: "bAm=4&bAx=-0.5&bBm=2&bBx=1", kind: "choice", text: "q.near", options: ["q.dn.left", "q.dn.right", "q.dn.none"], right: 1, why: "y.near", until: 2.2, go: (S) => ((S.bAx = -0.4), (S.bBx = 0.9)) },
  ],
  asks: [{ id: "way", kind: "choice", options: ["q.dn.left", "q.dn.right", "q.dn.none"], right: (S) => ((n) => (Math.abs(n) < REST ? 2 : n > 0 ? 0 : 1))(state(S).net), text: "ask.tilt", until: 2.2 }],
};

function support(g, x, top, hot) {
  g.line([[x, top], [x - 0.11, -0.78], [x + 0.11, -0.78]], { close: true, fill: "surface", color: hot ? "accent" : "ink", width: hot ? 4 : 2.5 });
}
function beam(g, S, box, z) {
  const p = S.bp,
    at = (x, up = 0) => [p + (x - p) * Math.cos(tilt) - up * Math.sin(tilt), (x - p) * Math.sin(tilt) + up * Math.cos(tilt)],
    open = !box.veil,
    { ctx } = g;
  support(g, p, 0, box.hot === "pivot");
  // the ruler: a hole every 10 cm
  g.line([at(-1.05, -0.025), at(1.05, -0.025), at(1.05, 0.045), at(-1.05, 0.045)], { close: true, fill: "surface", width: 2.5 });
  for (let i = -10; i <= 10; i++) g.dot(...at(i / 10, 0.01), { r: (i % 5 ? 1.8 : 3) * z, fill: "ink", stroke: null });
  NAMES.forEach((n, i) => {
    const m = S[`b${n}m`],
      x = S[`b${n}x`];
    if (!m) return;
    const a = at(x),
      y = a[1] - 0.16,
      s = 0.05 + 0.022 * m;
    g.line([a, [a[0], y]], { width: 2 });
    g.line([[a[0] - s, y], [a[0] + s, y], [a[0] + s, y - 2 * s], [a[0] - s, y - 2 * s]], { close: true, fill: FILL[i], color: box.hot === n ? "accent" : "ink", width: box.hot === n ? 4 : 2.5 });
    if (!box.mini) {
      ctx.font = `700 ${Math.round(13 * Math.max(z, 0.8))}px "Space Mono", monospace`;
      ctx.textAlign = "center";
      ctx.fillStyle = i ? g.C.surface : "#111";
      ctx.fillText(`${m}`, g.X(a[0]), g.Y(y - s) + 5);
    }
    if (S.bT && open) g.vec(a[0], y - 2 * s, 0, -m, { k: 0.045 * g.sx, color: "force", width: 3, label: "mg" });
    if (S.bL && open) {
      const up = 0.2 + 0.13 * i;
      g.line([[a[0], a[1]], [a[0], up]], { color: "accent", width: 1, dash: [3, 4] });
      g.line([[p, up], [a[0], up]], { color: "accent", width: 3 });
      g.text(`${box.fmtNum(Math.abs(a[0] - p), 2)} m`, (p + a[0]) / 2, up, { dy: -7, align: "center", color: "accent" });
    }
  });
  if (S.bL && open) g.line([[p, 0], [p, 0.52]], { color: "accent", width: 1, dash: [3, 4] });
  if (S.bm) centreMark(g, ...at(0, 0.01), 7 * z);
  const q = state(S);
  if (S.bT && open) {
    if (q.left > 0.05) g.turn(p, 0, 56 * z, Math.PI * 0.56, clamp(q.left / 12, 0.5, 2.4), { color: "force", width: 4, head: 14 });
    if (q.right > 0.05) g.turn(p, 0, 56 * z, Math.PI * 0.44, -clamp(q.right / 12, 0.5, 2.4), { color: "f-link", width: 4, head: 14 });
  }
  g.dot(p, 0, { r: 5 * z, fill: "ink" });
}
function outline(a, b, put) {
  const up = [],
    down = [];
  for (let i = 0; i <= 60; i++) {
    const x = a + ((b - a) * i) / 60,
      r = batRadius(clamp(x, -1, 1)) * (x > 0.985 ? 0.75 : 1);
    up.push(put(x, r));
    down.unshift(put(x, -r));
  }
  return [...up, ...down];
}
function scale(g, x, word, z, mini) {
  g.line([[x - 0.3, -0.56], [x + 0.3, -0.56], [x + 0.3, -0.63], [x - 0.3, -0.63]], { close: true, fill: "surface", width: 2.5 });
  g.line([[x - 0.2, -0.63], [x + 0.2, -0.63], [x + 0.24, -0.78], [x - 0.24, -0.78]], { close: true, fill: "ink", width: 2 });
  if (mini) return;
  const { ctx } = g;
  ctx.font = `700 ${Math.round(15 * Math.max(z, 0.75))}px "Space Mono", monospace`;
  ctx.textAlign = "center";
  ctx.fillStyle = g.C.tile2;
  ctx.fillText(word, g.X(x), g.Y(-0.725));
}
function bat(g, S, box, z) {
  const p = S.bq,
    { left, right } = batPieces(p),
    open = !box.veil;
  if (S.bcut) {
    const e = apart * apart * (3 - 2 * apart);
    for (const [q, a, b, side] of [[left, -1, p, -1], [right, p, 1, 1]]) {
      const x = side * 0.62,
        dx = (x - q.x) * e,
        dy = (-0.56 + batRadius(q.x) - 0.1) * e + 0.1 * e;
      scale(g, x, apart === 1 && open ? `${box.fmtNum(q.m * 1000, 0)} g` : "– – –", z, box.mini);
      g.line(outline(a, b, (u, v) => [u + dx, v + dy]), { close: true, fill: side < 0 ? "tile2" : "accent", width: 2.5 });
      centreMark(g, q.x + dx, dy, 7 * z);
      if (apart === 1 && S.bL && open) {
        const d = Math.abs(q.x - p);
        g.text(`d_${side < 0 ? 1 : 2} = ${box.fmtNum(d, 2)} m`, x, 0.12, { align: "center", color: "accent", size: 13 });
        g.text(`m_${side < 0 ? 1 : 2}·d_${side < 0 ? 1 : 2} = ${box.fmtNum(q.m * d * 1000, 0)} g·m`, x, 0.02, { align: "center", color: "ink", size: 13 });
      }
    }
    return;
  }
  const at = (x, y) => [p + (x - p) * Math.cos(tilt) - y * Math.sin(tilt), (x - p) * Math.sin(tilt) + y * Math.cos(tilt)];
  support(g, p, -batRadius(p), box.hot === "pivot");
  g.line(outline(-1, 1, at), { close: true, fill: "tile2", width: 2.5 });
  if (!box.mini) g.line([at(p, 0.2), at(p, -0.2)], { color: "force", width: 2, dash: [5, 4] });
  if (S.bL && open)
    for (const q of [left, right]) {
      if (q.m < 1e-3) continue;
      const a = at(q.x, 0);
      centreMark(g, ...a, 7 * z);
      g.line([[p, 0.3], [a[0], 0.3]], { color: "accent", width: 3 });
      g.line([a, [a[0], 0.3]], { color: "accent", width: 1, dash: [3, 4] });
      if (S.bT) g.vec(...a, 0, -q.m, { k: 0.5 * g.sx, color: "force", width: 3 });
    }
  g.dot(p, -batRadius(p), { r: 4 * z, fill: "ink" });
}
