// Signal Lab · draw.js
// The views. The signal is always at the bottom and the time axis is the same wherever time appears; so is the frequency axis.
// One instant t and one frequency f run through all the plots.
import { arrowPx } from "../../kit/box.js";
import { T, N, FMAX, times, spectrum, turned, wound, FINE, gain, timeFrequency, shortTime, sigmaAt, peakOf, resample } from "./model.js";
import { tintOf } from "./parts.js";

export const HOME = { yaw: -2.2, pitch: 0.34 };

// ---------- where things are
export function rooms({ S, w, h, up }, lab) {
  const H = h - up,
    phone = w < 600,
    l = phone ? 14 : 34,
    r = phone ? 12 : 16,
    W = w - l - r,
    low = phone && h < 520, // a phone with the controls open
    corner = low ? 84 : phone ? 134 : 140, // the buttons and the legend
    at = (h, t) => ({ l, t, w: W, h });
  if (S.view === "ft") {
    if (low) {
      const size = Math.max(60, Math.min(H - corner - 4, W * 0.48)),
        half = (H - corner - 52) / 2,
        x = l + size + 12;
      return { low, geo: { l: 0, t: corner - 8, w: size + 20, h: size + 12 }, sp: { l: x, t: corner, w: W - size - 12, h: half }, time: { l: x, t: corner + half + 26, w: W - size - 12, h: half } };
    }
    const sh = Math.max(64, Math.min(120, H * 0.145)),
      time = at(sh, H - sh - 16),
      sp = at(sh, time.t - sh - 28),
      top = corner - 14,
      gh = sp.t - 12 - top;
    if (!phone) return { time, sp, wind: { l: 12, t: top, w: w * 0.44 - 12, h: gh }, space: { l: w * 0.44, t: 0, w: w * 0.56, h: sp.t - 10 } };
    const small = { l: w - 118, t: sp.t - 122, w: 106, h: 106 },
      big = { l: 0, t: top, w: w - 100, h: gh };
    return lab.swap ? { time, sp, small, wind: small, space: { ...big, w } } : { time, sp, small, wind: big, space: small };
  }
  const sh = low ? Math.max(48, (H - corner - 48) * 0.36) : Math.max(72, Math.min(130, H * 0.17));
  if (S.view === "spec") {
    const after = at(sh, H - sh - 16),
      before = low || !S.flt ? null : at(sh, after.t - sh - 10),
      foot = (before || after).t;
    return { low, time: before || after, after: before ? after : null, sp: at(foot - corner - 28, corner) };
  }
  const side = low ? 0 : phone ? 72 : 130,
    time = { l, t: H - sh - 16, w: W - side - (side && 8), h: sh },
    main = { l, t: corner, w: time.w, h: time.t - corner - 10 };
  return { low, time, main, side: side ? { l: main.l + main.w + 8, t: main.t, w: side, h: main.h } : null };
}
export const frames = {
  time(box, r, lab) {
    let m = lab.maxX;
    if (m == null) {
      m = 1;
      for (const v of lab.x) m = Math.max(m, Math.abs(v));
    }
    return box.frame(r, { x0: -T / 2, x1: T / 2, y0: -m * 1.12, y1: m * 1.12 });
  },
  sp(box, r, lab) {
    const m = (lab.maxSp ?? Math.max(0.5, ...lab.sp.map((q) => q.m))) * 1.18;
    return box.frame(r, { x0: 0, x1: FMAX, y0: box.S.reim ? -m : 0, y1: m });
  },
  tf: (box, r) => box.frame(r, { x0: -T / 2, x1: T / 2, y0: 0, y1: FMAX }),
};
/** Where the peak of a piece is in the spectrum, or null when it has none of its own. */
export const summit = (c) => (c.kind === "chirp" || c.off ? null : [c.f, peakOf(c)]);
/** Where a piece is on the time–frequency plane. */
export const spot = (c) => (c.off ? null : c.env === "all" ? [c.kind === "chirp" ? 0 : -T / 2 + 0.14, c.kind === "chirp" ? (c.f + c.f2) / 2 : c.f] : [c.env === "note" ? c.t0 + 0.06 * c.w : c.t0, c.kind === "chirp" ? c.f + ((c.f2 - c.f) * (c.t0 + T / 2)) / T : c.f]);

const pts = (y) => Array.from(y, (v, i) => [times[i], v]);
const scale = (f, list, name) => {
  for (const v of list) f.text(String(v), v, f.y0, { dy: 15, align: "center", size: 11, color: "muted" });
  f.text(name, f.x1, f.y0, { dy: 15, align: "right", size: 11, color: "muted" });
};
const title = (f, s, color = "ink") => f.text(s, f.x0, f.y1, { dx: 6, dy: 15, size: 12, color });
// the knob of a cursor, on its axis
const knob = (f, x) => f.dot(x, f.y0, { r: 8, fill: "tile2" });

// ---------- the signal in time
function drawTime(box, lab, f, { after = false, foot = true } = {}) {
  const { S, t } = box,
    cut = S.view === "spec" && S.flt,
    both = cut && !lab.R.after; // no room for two: one over the other
  f.begin();
  if (S.view === "ft" && S.nu > 0.2) {
    // one stripe for each full turn: the pieces of signal that the winding lays on top of each other
    const one = 1 / S.nu;
    if (one * f.sx > 5)
      for (let i = 0; i * one < T; i += 2) {
        const a = -T / 2 + i * one,
          b = Math.min(T / 2, a + one);
        f.line([[a, f.y0], [b, f.y0], [b, f.y1], [a, f.y1]], { close: true, fill: "tile2", width: 0, alpha: 0.28 });
      }
  }
  f.grid({ y: false, labels: false, dx: 0.5 });
  f.line([[f.x0, 0], [f.x1, 0]], { width: 1 });
  // the pieces: all of them, or the one under your hands
  lab.parts.forEach((c, i) => {
    if (c.off || after || !(S.each || i === lab.touched)) return;
    f.line(pts(lab.alone(i)), { color: tintOf(c), width: i === lab.touched ? 2.4 : 1.4, alpha: i === lab.touched ? 1 : 0.85 });
  });
  const faint = S.each || lab.touched >= 0;
  if (after) f.line(pts(lab.x), { color: "muted", width: 1, alpha: 0.45 });
  else f.line(pts(lab.x), { color: both ? "muted" : "pos", width: both ? 1.2 : 2, alpha: both || (faint && lab.touched >= 0) ? 0.55 : 1 });
  if (after || both) f.line(pts(lab.out.x), { color: "accent", width: 2.2 });
  if (S.smp && !after) {
    const { dots, back } = lab.few();
    f.line(pts(back), { color: "ink", width: 1.5, dash: [5, 3] });
    for (const [q, v] of dots) f.dot(q, v, { r: dots.length > 90 ? 2.5 : 3.6, fill: "ink", width: 0 });
  }
  if (S.view === "tf") {
    const s = sigmaAt(S.how, S.sigma, S.nu || 6),
      bell = Array.from({ length: 121 }, (_, i) => ((u) => [S.tw + u, f.y1 * 0.9 * Math.exp(-(u * u) / (2 * s * s))])(((i - 60) / 20) * s));
    f.line([...bell, ...bell.map(([u, v]) => [u, -v]).reverse()], { close: true, color: "accent", fill: "accent", alpha: 0.14, width: 0 });
    for (const k of [1, -1]) f.line(bell.map(([u, v]) => [u, k * v]), { color: "accent", width: 2 });
  }
  const now = lab.heard?.time();
  if (now != null) f.line([[now - T / 2, f.y0], [now - T / 2, f.y1]], { color: "accent", width: 2 });
  f.line([[S.tw, f.y0], [S.tw, f.y1]], { width: 1.2, dash: [4, 4] });
  f.end();
  title(f, after ? t("pl.after") : "x(t)", after ? "accent" : "pos");
  if (S.view !== "tf") f.dot(S.tw, resample(after ? lab.out.x : lab.x, S.tw), { r: 5, fill: after ? "accent" : "pos" });
  if (!foot) return;
  scale(f, f.w < 240 ? [-2, 0] : [-2, -1, 0, 1], "t (s)");
  knob(f, S.tw);
}

// ---------- the spectrum
function drawSpectrum(box, lab, f) {
  const { S } = box,
    { sp } = lab,
    cut = S.view === "spec" && S.flt;
  f.begin();
  if (cut) {
    const edge = Array.from({ length: 241 }, (_, i) => [(i / 240) * FMAX, f.y1 * 0.96 * gain(S, (i / 240) * FMAX)]);
    f.line([[0, 0], ...edge, [FMAX, 0]], { close: true, fill: "tile2", width: 0, alpha: 0.45 });
    f.line(edge, { width: 1.5 });
  }
  f.grid({ y: false, labels: false, dx: 2 });
  if (f.y0 < 0) f.line([[0, 0], [FMAX, 0]], { width: 1.2 });
  if (S.reim) {
    f.line(sp.map((q) => [q.f, q.re]), { color: "pos", width: 1.8 });
    f.line(sp.map((q) => [q.f, q.im]), { color: "ek", width: 1.8 });
  }
  if (cut) f.line(sp.map((q) => [q.f, q.m]), { color: "muted", width: 1.4 });
  f.line(sp.map((q) => [q.f, q.m * (cut ? gain(S, q.f) : 1)]), { color: "accent", width: S.view === "spec" ? 2.8 : 2.2 });
  if (S.view === "ft") f.line([[S.nu, f.y0], [S.nu, f.y1]], { width: 1.2, dash: [4, 4] });
  f.end();
  title(f, "|F(f)|", "accent");
  lab.parts.forEach((c, i) => {
    const q = lab.summits ? lab.summits[i] : summit(c);
    if (q) f.dot(q[0], Math.min(f.y1, q[1]), { r: i === lab.sel ? 8 : 6, fill: tintOf(c) });
  });
  if (S.view === "ft") f.dot(S.nu, Math.hypot(...lab.now()), { r: 5, fill: "accent" });
  scale(f, f.w < 240 ? [0, 8, 16] : [0, 4, 8, 12, 16, 20], "f (Hz)");
  if (S.view === "ft") knob(f, S.nu);
  if (cut) {
    knob(f, S.fc);
    for (const x of edges(S)) f.dot(x, f.y1 * 0.5, { r: 7, fill: "surface" });
  }
}
/** The two edges of the band that can be seen. */
export const edges = (S) => [S.fc - S.fw / 2, S.fc + S.fw / 2].filter((x) => x > 0 && x < FMAX);

// ---------- the signal wound around the origin f times a second: its centre of mass is (half) the transform
function drawWinding(box, lab, r) {
  const { S, t, fmtNum } = box,
    small = r.w < 150,
    said = !small && r.h > 240, // room for a line under it
    size = Math.min(r.w, r.h - (said ? 18 : 0)) - (small ? 8 : 14);
  let m = lab.maxX;
  if (m == null) {
    m = 1;
    for (const v of lab.x) m = Math.max(m, Math.abs(v));
  }
  const f = box.frame({ l: r.l + (r.w - size) / 2, t: r.t + (r.h - size) / 2 + (small ? 0 : said ? -2 : 6), w: size, h: size }, { x0: -m, x1: m, y0: -m, y1: m });
  for (const k of [0.5, 1]) f.circle(0, 0, k * m, { color: "gridline", width: 1.2 });
  f.line([[-m, 0], [m, 0]], { width: 1 });
  f.line([[0, -m], [0, m]], { width: 1 });
  lab.coiled ||= wound(lab.x, S.nu);
  // while time runs, what is still to be wound stays pale
  const all = lab.coiled,
    part = box.running && S.run === "t",
    n = Math.round(((S.tw + T / 2) / T) * all.length);
  f.line(all, { color: "pos", width: small ? 1 : 1.6, alpha: part ? 0.18 : 1 });
  let [re, im] = turned(lab.now(), S.nu).map((v) => v / 2);
  if (part) {
    f.line(all.slice(0, n), { color: "pos", width: small ? 1 : 1.8 });
    re = im = 0;
    for (let i = 0; i < n; i += FINE) (re += all[i][0] / N), (im += all[i][1] / N);
  }
  if (!small) {
    // the hand that winds: as long as the signal at that instant
    const v = resample(lab.x, S.tw),
      a = -2 * Math.PI * S.nu * (S.tw + T / 2);
    f.line([[0, 0], [v * Math.cos(a), v * Math.sin(a)]], { width: 1.4, dash: [4, 3] });
    f.dot(v * Math.cos(a), v * Math.sin(a), { r: 5, fill: "pos" });
  }
  f.arrow(0, 0, re, im, { color: "accent", width: small ? 2.5 : 4, head: small ? 7 : 11 });
  f.dot(re, im, { r: small ? 4 : 7, fill: "accent" });
  if (said) f.text(t("pl.turns", { f: fmtNum(S.nu, 2) }), 0, -m, { dy: 18, align: "center", size: 12, color: "muted" });
}

// ---------- the transform as a curve in space: the frequency along the axis, real part up, imaginary part sideways
function draw3D(g, box, lab, r) {
  const { S, C } = box,
    { ctx } = g,
    small = r.w < 150,
    { sp, cam } = lab,
    L = 4.6,
    m = lab.maxSp ?? Math.max(0.5, ...sp.map((q) => q.m)),
    top = Math.max(S.nu + 1, sp.findLast((q) => q.m > m * 0.12)?.f + 1.5 || FMAX), // up to where there is something to see
    k = Math.min(r.w / 9.4, r.h / (small ? 3.4 : 4.4)) * cam.k,
    cx = r.l + r.w * 0.5,
    cy = r.t + r.h * (small ? 0.54 : 0.62);
  lab.coil ||= spectrum(lab.x, 2400).map((q) => ((p) => ({ f: q.f, re: p[0], im: p[1], m: q.m }))(turned([q.re, q.im], q.f)));
  const { coil } = lab;
  // hoist camera trig once per frame
  const cyaw = Math.cos(cam.yaw),
    syaw = Math.sin(cam.yaw),
    cpitch = Math.cos(cam.pitch),
    spitch = Math.sin(cam.pitch),
    sxy = 1.5 / m,
    sz = (2 * L) / top;
  const P = (re, im, f) => {
    const x = im * sxy,
      y = re * sxy,
      z = f * sz - L,
      a = x * cyaw - z * syaw,
      b = x * syaw + z * cyaw;
    return [cx + a * k, cy - (y * cpitch - b * spitch) * k];
  };
  let endIdx = coil.length - 1;
  while (endIdx > 0 && coil[endIdx].f > top) endIdx--;
  const splitIdx = Math.max(0, Math.min(endIdx, Math.round((S.nu / FMAX) * (coil.length - 1))));
  const stride = Math.max(1, Math.floor((endIdx + 1) / (small ? 160 : 700))),
    thick = small ? 1.6 : 2.6,
    axisW = small ? 1 : 1.6,
    spokeMin = m * 0.03;

  ctx.save();
  ctx.beginPath();
  ctx.rect(r.l, r.t, r.w, r.h);
  ctx.clip();
  ctx.lineCap = "round";
  ctx.lineJoin = "round";

  const drawHalf = (i0, i1) => {
    if (i1 <= i0) return;
    // axis segment for this half (straight line, 1 stroke)
    const f0 = coil[i0].f,
      f1 = coil[i1].f,
      z0 = f0 * sz - L,
      z1 = f1 * sz - L;
    ctx.strokeStyle = C.ink;
    ctx.lineWidth = axisW;
    ctx.beginPath();
    ctx.moveTo(cx - z0 * syaw * k, cy + z0 * cyaw * spitch * k);
    ctx.lineTo(cx - z1 * syaw * k, cy + z1 * cyaw * spitch * k);
    ctx.stroke();
    // radial spokes from axis to curve (1 batched stroke)
    if (!small) {
      ctx.globalAlpha = 0.4;
      ctx.strokeStyle = C.accent;
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      const firstSpoke = (Math.ceil(Math.max(1, i0) / 4) * 4) | 0;
      for (let i = firstSpoke; i <= i1; i += 4) {
        const pt = coil[i];
        if (pt.m <= spokeMin) continue;
        const z = pt.f * sz - L,
          x = pt.im * sxy,
          y = pt.re * sxy,
          a = x * cyaw - z * syaw,
          b = x * syaw + z * cyaw;
        ctx.moveTo(cx - z * syaw * k, cy + z * cyaw * spitch * k);
        ctx.lineTo(cx + a * k, cy - (y * cpitch - b * spitch) * k);
      }
      ctx.stroke();
      ctx.globalAlpha = 1;
    }
    // curve polyline (1 batched stroke, each endpoint projected once)
    ctx.strokeStyle = C.accent;
    ctx.lineWidth = thick;
    ctx.beginPath();
    for (let i = i0; ; i = Math.min(i + stride, i1)) {
      const pt = coil[i],
        x = pt.im * sxy,
        y = pt.re * sxy,
        z = pt.f * sz - L,
        a = x * cyaw - z * syaw,
        b = x * syaw + z * cyaw,
        px = cx + a * k,
        py = cy - (y * cpitch - b * spitch) * k;
      if (i === i0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
      if (i >= i1) break;
    }
    ctx.stroke();
  };

  // split at f = S.nu into back-half / yellow plane / front-half according to camera facing
  const highFront = cyaw * cpitch >= 0;
  if (highFront) drawHalf(0, splitIdx);
  else drawHalf(splitIdx, endIdx);

  const plate = [[-1.2, -1.2], [1.2, -1.2], [1.2, 1.2], [-1.2, 1.2]].map(([a, b]) => P(a * m, b * m, S.nu));
  ctx.beginPath();
  ctx.moveTo(plate[0][0], plate[0][1]);
  ctx.lineTo(plate[1][0], plate[1][1]);
  ctx.lineTo(plate[2][0], plate[2][1]);
  ctx.lineTo(plate[3][0], plate[3][1]);
  ctx.closePath();
  ctx.globalAlpha = 0.45;
  ctx.fillStyle = C.tile2;
  ctx.fill();
  ctx.globalAlpha = 1;
  ctx.strokeStyle = C.ink;
  ctx.lineWidth = small ? 1 : 1.5;
  ctx.stroke();

  if (highFront) drawHalf(splitIdx, endIdx);
  else drawHalf(0, splitIdx);

  const o = P(0, 0, S.nu),
    [re, im] = turned(lab.now(), S.nu),
    q = P(re, im, S.nu);
  arrowPx(ctx, o[0], o[1], q[0], q[1], C.ink, small ? 2 : 3.5, small ? 6 : 11);
  if (!small) {
    const start = P(0, 0, 0);
    for (const [name, p, c] of [["Re", P(1.25 * m, 0, 0), "pos"], ["Im", P(0, 1.25 * m, 0), "ek"]]) {
      arrowPx(ctx, start[0], start[1], p[0], p[1], C[c], 2.2, 8);
      g.text(name, p[0], p[1], { dx: 6, dy: -4, size: 14, color: c });
    }
    for (const f of [4, 8, 12, 16, 20].filter((v) => v < top)) {
      const p = P(0, 0, f);
      g.text(String(f), p[0], p[1], { dy: 16, align: "center", size: 11, color: "muted" });
    }
  }
  ctx.restore();
}

let tfCanvas = null,
  tfCtx = null,
  tfImg = null;
const rgbCache = new Map();

// ---------- time and frequency together: the signal under it has the same time, the spectrum beside it the same frequency
function drawTF(g, box, lab, f, side) {
  const { S, C } = box,
    { ctx } = g;
  // while something is being dragged the picture is coarse, and comes back sharp when the hand rests
  if (!lab.picture || (lab.picture.rough && performance.now() - lab.painted > 160)) {
    const rough = !lab.picture && performance.now() - lab.painted < 400;
    lab.picture = Object.assign(timeFrequency(lab.x, S.how, S.sigma, rough ? 75 : 150, rough ? 56 : 112), { rough });
    lab.painted = performance.now();
    if (rough) {
      clearTimeout(lab.later);
      lab.later = setTimeout(box.redraw, 200);
    }
  }
  const pic = lab.picture;
  if (!pic.sheet) {
    const { cols, rows, v } = pic;
    if (!tfCanvas) {
      tfCanvas = document.createElement("canvas");
      tfCtx = tfCanvas.getContext("2d");
    }
    if (tfCanvas.width !== cols || tfCanvas.height !== rows) {
      tfCanvas.width = cols;
      tfCanvas.height = rows;
      tfImg = tfCtx.createImageData(cols, rows);
    }
    const data = tfImg.data,
      up = rgb(C.accent),
      down = rgb(C.ep),
      ur = up[0],
      ug = up[1],
      ub = up[2],
      dr = down[0],
      dg = down[1],
      db = down[2];
    for (let j = 0; j < rows; j++) {
      const rowOff = (rows - 1 - j) * cols,
        vOff = j * cols;
      for (let i = 0; i < cols; i++) {
        const q = v[vOff + i],
          o = (rowOff + i) * 4;
        if (q >= 0) {
          data[o] = ur;
          data[o + 1] = ug;
          data[o + 2] = ub;
        } else {
          data[o] = dr;
          data[o + 1] = dg;
          data[o + 2] = db;
        }
        data[o + 3] = 255 * Math.min(1, Math.abs(q)) ** 0.8;
      }
    }
    tfCtx.putImageData(tfImg, 0, 0);
    pic.sheet = tfCanvas;
  }
  f.begin();
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(pic.sheet, f.l, f.t, f.w, f.h);
  f.grid({ labels: false, dx: 0.5, dy: 4, axes: false });
  f.line([[S.tw, 0], [S.tw, FMAX]], { width: 1.2, dash: [4, 4] });
  f.line([[-T / 2, S.nu], [T / 2, S.nu]], { width: 1.2, dash: [4, 4] });
  if (S.how !== "wigner" && S.how !== "double") {
    // the smallest thing this window can tell apart, here
    const [dt, df] = blur(S);
    f.line([[S.tw - dt, S.nu - df], [S.tw + dt, S.nu - df], [S.tw + dt, S.nu + df], [S.tw - dt, S.nu + df]], { close: true, fill: "tile2", width: 1.5, alpha: 0.85 });
  }
  f.end();
  for (const v of f.h > 170 ? [4, 8, 12, 16, 20] : [8, 16]) f.text(String(v), T / 2, v, { dx: -5, dy: 4, size: 11, align: "right" });
  f.text("f (Hz)", T / 2, FMAX, { dx: -5, dy: 15, size: 12, align: "right" });
  lab.parts.forEach((c, i) => {
    const q = spot(c);
    if (q) f.dot(q[0], q[1], { r: i === lab.sel ? 8 : 6, fill: tintOf(c) });
  });
  f.dot(S.tw, S.nu, { r: 6, fill: "tile2" });
  if (!side) return;
  // what the window sees at this instant
  const seenKey = `${S.tw}|${S.sigma}|${S.how}`;
  if (!lab.seenCache || lab.seenCache.x !== lab.x || lab.seenCache.key !== seenKey) {
    const seen = [];
    let seenMax = 0;
    for (let i = 0; i <= 160 && S.how !== "wigner"; i++) {
      const q = (i / 160) * FMAX,
        v = S.how === "double" ? Math.sqrt(shortTime(lab.x, S.tw, q, S.sigma * 2) * shortTime(lab.x, S.tw, q, S.sigma / 2)) : shortTime(lab.x, S.tw, q, sigmaAt(S.how, S.sigma, q));
      if (v > seenMax) seenMax = v;
      seen.push([v, q]);
    }
    lab.seenCache = { x: lab.x, key: seenKey, seen, max: seenMax };
  }
  const { seen, max: seenMax } = lab.seenCache,
    top = Math.max(lab.maxSp ?? Math.max(0.5, ...lab.sp.map((q) => q.m)), seenMax) * 1.12,
    s = box.frame(side, { x0: 0, x1: top, y0: 0, y1: FMAX });
  s.begin();
  s.grid({ labels: false, x: false, dy: 4, axes: false });
  s.line([[0, 0], ...lab.sp.map((q) => [q.m, q.f]), [0, FMAX]], { color: "accent", width: 1.6, fill: "accent", alpha: 0.35 });
  if (seen.length) s.line(seen, { width: 2.2 });
  s.line([[0, S.nu], [top, S.nu]], { width: 1.2, dash: [4, 4] });
  s.end();
  // two lines under it say which is which
  const wide = side.w > 100;
  s.text(wide ? box.t("pl.whole") : "|F(f)|", 0, 0, { dy: 16, size: 11, color: "accent" });
  if (S.how !== "wigner") s.text(wide ? box.t("pl.window") : box.t("pl.now"), 0, 0, { dy: 32, size: 11 });
}
/** Standard deviations in time and in frequency of what a Gaussian window sees (its square): their product is 1/4π. */
export function blur(S) {
  const dt = sigmaAt(S.how, S.sigma, S.nu) / Math.SQRT2;
  return [dt, 1 / (4 * Math.PI * dt)];
}
function rgb(css) {
  let v = rgbCache.get(css);
  if (v) return v;
  const c = Object.assign(document.createElement("canvas"), { width: 1, height: 1 }).getContext("2d");
  c.fillStyle = css;
  c.fillRect(0, 0, 1, 1);
  v = [...c.getImageData(0, 0, 1, 1).data];
  rgbCache.set(css, v);
  return v;
}

export function draw(g, box, lab) {
  const { S, C } = box,
    R = (lab.R = rooms(box, lab));
  if (S.view === "ft") {
    if (R.low) lab.swap ? draw3D(g, box, lab, R.geo) : drawWinding(box, lab, R.geo);
    else {
      const mini = (r, f) => {
        if (r !== R.small) return f();
        g.ctx.fillStyle = C.surface;
        g.ctx.fillRect(r.l, r.t, r.w, r.h);
        f();
        g.ctx.strokeStyle = C.ink;
        g.ctx.lineWidth = 1.5;
        g.ctx.strokeRect(r.l, r.t, r.w, r.h);
      };
      const both = [[R.space, () => draw3D(g, box, lab, R.space)], [R.wind, () => drawWinding(box, lab, R.wind)]];
      both.sort((a, b) => (a[0] === R.small) - (b[0] === R.small)).forEach(([r, f]) => mini(r, f));
    }
    drawSpectrum(box, lab, frames.sp(box, R.sp, lab));
  } else if (S.view === "spec") drawSpectrum(box, lab, frames.sp(box, R.sp, lab));
  else drawTF(g, box, lab, frames.tf(box, R.main), R.side);
  drawTime(box, lab, frames.time(box, R.time, lab), { foot: !R.after });
  if (R.after) drawTime(box, lab, frames.time(box, R.after, lab), { after: true });
}
