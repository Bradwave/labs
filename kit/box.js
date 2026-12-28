// lab-kit · box.js (Kit 1.5)
// The engine of a box: a small lab with one view, one panel and one idea (DESIGN.md §21). A box gives a control schema, a
// draw function and, if something moves, a step; this file does the rest: kit setup, state in the link and on the device,
// controls, presets, pan and zoom, things to drag, the loop, keyboard, share menu, themes and languages.
// Must never import outside kit/.
import { initKit, initTabs, icon, t, getLang, onLang, onTheme, readColors, fmtNum, niceTicks, store, toast, showQR, sound, haptic, fitCanvas } from "./kit.js";
import { renderControls, defaultState, encodeSchemaState, decodeSchemaState } from "./schema.js";
import { stageRoom, onStageRoom } from "./stage.js";
import { initCompositions } from "./phone.js";
import { initGuide } from "./guide.js";
import { drawMath } from "./mathtext.js";
import { exportCSV } from "./plot.js";

export const BOX_STRINGS = {
  it: {
    "box.play": "Avvia", "box.pause": "Pausa", "box.step": "Passo", "box.reset": "Ricomincia", "box.fit": "Vista intera",
    "box.setup": "Comandi", "box.data": "Dati", "box.idea": "L'idea", "box.try": "Prova", "box.more": "Altro", "box.how": "Come si usa",
    "box.link": "Copia il link", "box.copied": "Link copiato", "box.png": "Salva l'immagine", "box.defaults": "Valori iniziali",
    "box.csv": "Salva i dati (CSV)", "box.nodata": "Ancora nessun dato",
  },
  en: {
    "box.play": "Play", "box.pause": "Pause", "box.step": "Step", "box.reset": "Restart", "box.fit": "Whole view",
    "box.setup": "Controls", "box.data": "Data", "box.idea": "The idea", "box.try": "Try", "box.more": "More", "box.how": "How to use it",
    "box.link": "Copy link", "box.copied": "Link copied", "box.png": "Save the picture", "box.defaults": "Starting values",
    "box.csv": "Save the data (CSV)", "box.nodata": "No data yet",
  },
};

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const $$ = (s, r = document) => [...r.querySelectorAll(s)];

/**
 * A rectangle of the canvas with its own coordinates: rect { l, t, w, h } in px, range { x0, x1, y0, y1 } in units.
 * Every drawing method takes units; X, Y, ix, iy convert.
 */
export class Frame {
  constructor(ctx, C, rect, range) {
    Object.assign(this, { ctx, C, ...rect, ...range });
    this.sx = this.w / (this.x1 - this.x0);
    this.sy = this.h / (this.y1 - this.y0);
  }
  X = (x) => this.l + (x - this.x0) * this.sx;
  Y = (y) => this.t + (this.y1 - y) * this.sy;
  ix = (px) => this.x0 + (px - this.l) / this.sx;
  iy = (py) => this.y1 - (py - this.t) / this.sy;
  /** A token by its name ("ink", "vel", "f-friction"), or any CSS colour. */
  color = (c) => (c ? this.C[c] || this.C[c.replace(/-(\w)/g, (_, l) => l.toUpperCase())] || c : this.C.ink);
  line(pts, { color = "ink", width = 2, dash = [], close = false, fill = null, alpha = 1 } = {}) {
    const { ctx } = this;
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.beginPath();
    let hasPen = false,
      px = 0,
      py = 0;
    for (const p of pts) {
      if (!p || !Number.isFinite(p[0]) || !Number.isFinite(p[1])) {
        hasPen = false;
        continue;
      }
      let x = this.l + (p[0] - this.x0) * this.sx,
        y = this.t + (this.y1 - p[1]) * this.sy;
      // far off the canvas a point is pulled in along its own segment, so the slope stays right
      const far = Math.max(Math.abs(x), Math.abs(y)) / 1e5;
      if (far > 1) {
        const u = hasPen ? px : 0,
          v = hasPen ? py : 0;
        x = u + (x - u) / far;
        y = v + (y - v) / far;
      }
      if (hasPen) ctx.lineTo(x, y);
      else ctx.moveTo(x, y);
      px = x;
      py = y;
      hasPen = true;
    }
    if (close) ctx.closePath();
    if (fill) {
      ctx.fillStyle = this.color(fill);
      ctx.fill();
    }
    if (width) {
      ctx.strokeStyle = this.color(color);
      ctx.lineWidth = width;
      ctx.lineJoin = "round";
      ctx.setLineDash(dash);
      ctx.stroke();
    }
    ctx.restore();
  }
  // f sampled once per pixel over the frame (or [a, b])
  curve(f, opts = {}) {
    const { color = "ink", width = 2, dash = [], close = false, fill = null, alpha = 1 } = opts;
    const a = opts.a ?? this.x0,
      b = opts.b ?? this.x1,
      n = Math.max(2, Math.min(4000, Math.ceil((b - a) * this.sx))),
      span = b - a,
      { ctx } = this;
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.beginPath();
    let hasPen = false,
      px = 0,
      py = 0;
    for (let i = 0; i <= n; i++) {
      const xv = a + (span * i) / n,
        yv = f(xv);
      if (!Number.isFinite(xv) || !Number.isFinite(yv)) {
        hasPen = false;
        continue;
      }
      let x = this.l + (xv - this.x0) * this.sx,
        y = this.t + (this.y1 - yv) * this.sy;
      const far = Math.max(Math.abs(x), Math.abs(y)) / 1e5;
      if (far > 1) {
        const u = hasPen ? px : 0,
          v = hasPen ? py : 0;
        x = u + (x - u) / far;
        y = v + (y - v) / far;
      }
      if (hasPen) ctx.lineTo(x, y);
      else ctx.moveTo(x, y);
      px = x;
      py = y;
      hasPen = true;
    }
    if (close) ctx.closePath();
    if (fill) {
      ctx.fillStyle = this.color(fill);
      ctx.fill();
    }
    if (width) {
      ctx.strokeStyle = this.color(color);
      ctx.lineWidth = width;
      ctx.lineJoin = "round";
      ctx.setLineDash(dash);
      ctx.stroke();
    }
    ctx.restore();
  }
  // a point of the lab: a filled disc with an ink outline; r in px
  dot(x, y, { r = 5, fill = "accent", stroke = "ink", width = 2 } = {}) {
    const { ctx } = this;
    ctx.beginPath();
    ctx.arc(this.X(x), this.Y(y), r, 0, 7);
    ctx.fillStyle = this.color(fill);
    ctx.fill();
    if (stroke && width) {
      ctx.strokeStyle = this.color(stroke);
      ctx.lineWidth = width;
      ctx.stroke();
    }
  }
  circle(x, y, r, { color = "ink", width = 2, dash = [], fill = null, alpha = 1 } = {}) {
    const { ctx } = this;
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.beginPath();
    ctx.ellipse(this.X(x), this.Y(y), Math.abs(r * this.sx), Math.abs(r * this.sy), 0, 0, 2 * Math.PI);
    if (fill) {
      ctx.fillStyle = this.color(fill);
      ctx.fill();
    }
    if (width) {
      ctx.setLineDash(dash);
      ctx.strokeStyle = this.color(color);
      ctx.lineWidth = width;
      ctx.stroke();
    }
    ctx.restore();
  }
  arrow(xa, ya, xb, yb, { color = "vel", width = 2.5, head = 9 } = {}) {
    arrowPx(this.ctx, this.X(xa), this.Y(ya), this.X(xb), this.Y(yb), this.color(color), width, head);
  }
  // a vector from (x, y) with components (dx, dy) in units, times k px per unit when k is given; its name beside the head
  vec(x, y, dx, dy, { color = "vel", width = 3, head = 11, label = "", k = null, size = 12, alpha = 1, dash = null } = {}) {
    const xa = this.X(x),
      ya = this.Y(y),
      xb = xa + dx * (k ?? this.sx),
      yb = ya - dy * (k ?? this.sy),
      len = Math.hypot(xb - xa, yb - ya),
      { ctx } = this;
    if (!(len > 2)) return;
    ctx.save();
    ctx.globalAlpha = alpha;
    arrowPx(ctx, xa, ya, xb, yb, this.color(color), width, head, dash);
    ctx.restore();
    if (label && len > 7) {
      const ux = (xb - xa) / len,
        uy = (yb - ya) / len;
      drawMath(ctx, label, xb + ux * 9 + (Math.abs(ux) < 0.4 ? 9 : 0), yb + uy * 11 + 4, { size, align: ux < -0.4 ? "right" : "left", color: this.color(color), halo: this.C.surface, weight: 700 });
    }
  }
  // a turn: an arc of r px around (x, y) from a0 through sweep (radians, anticlockwise positive) with a head at its end. It is
  // how the quantities of rotation are drawn, in the colour of the linear ones (DESIGN.md §11)
  turn(x, y, r, a0, sweep, { color = "vel", width = 3, head = 11, label = "", size = 12, alpha = 1, dash = null } = {}) {
    const { ctx } = this,
      cx = this.X(x),
      cy = this.Y(y),
      arc = Math.abs(sweep) * r;
    if (!(arc > 3)) return;
    const s = Math.sign(sweep),
      h = Math.min(head, arc * 0.7),
      a1 = a0 + sweep,
      back = a1 - (s * h * 0.8) / r,
      c = this.color(color);
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.strokeStyle = ctx.fillStyle = c;
    ctx.lineWidth = width;
    if (dash) ctx.setLineDash(dash);
    ctx.beginPath();
    ctx.arc(cx, cy, r, -a0, -back, s > 0);
    ctx.stroke();
    ctx.setLineDash([]);
    // the head points along the arc: its middle is on the circle
    const p = [cx + r * Math.cos(a1), cy - r * Math.sin(a1)],
      q = a1 - (s * h) / r,
      m = [cx + r * Math.cos(q), cy - r * Math.sin(q)],
      n = [Math.cos(q), -Math.sin(q)];
    ctx.beginPath();
    ctx.moveTo(p[0], p[1]);
    ctx.lineTo(m[0] + n[0] * h * 0.55, m[1] + n[1] * h * 0.55);
    ctx.lineTo(m[0] - n[0] * h * 0.55, m[1] - n[1] * h * 0.55);
    ctx.fill();
    ctx.restore();
    if (label) {
      const q2 = a1 + (s * 12) / r;
      drawMath(ctx, label, cx + (r + 4) * Math.cos(q2), cy - (r + 4) * Math.sin(q2) + 4, { size, align: "center", color: c, halo: this.C.surface, weight: 700 });
    }
  }
  text(str, x, y, { dx = 0, dy = 0, size = 12, align = "left", color = "ink", halo = true } = {}) {
    drawMath(this.ctx, String(str), this.X(x) + dx, this.Y(y) + dy, { size, align, color: this.color(color), halo: halo ? this.C.surface : undefined });
  }
  // grid lines on round numbers, the two axes, and the numbers beside them (at the edge when an axis is out of view)
  grid({ axes = true, labels = true, x = true, y = true, n = 8, dx = null, dy = null, unitX = "", unitY = "" } = {}) {
    const { ctx, C } = this,
      R = this.l + this.w,
      B = this.t + this.h;
    const every = (a, b, d) => {
      const out = [];
      for (let v = Math.ceil(a / d - 1e-9) * d; v <= b + 1e-9; v += d) out.push(Math.abs(v) < d * 1e-6 ? 0 : v);
      return out;
    };
    const nx = Math.max(2, Math.round((n * this.w) / 700)),
      ny = Math.max(2, Math.round((n * this.h) / 700));
    const xs = x ? (dx ? every(this.x0, this.x1, dx) : niceTicks(this.x0, this.x1, nx)) : [],
      ys = y ? (dy ? every(this.y0, this.y1, dy) : niceTicks(this.y0, this.y1, ny)) : [];
    ctx.save();
    ctx.lineWidth = 1;
    ctx.strokeStyle = C.gridline;
    ctx.beginPath();
    for (const v of xs) {
      const p = Math.round(this.X(v)) + 0.5;
      ctx.moveTo(p, this.t);
      ctx.lineTo(p, B);
    }
    for (const v of ys) {
      const p = Math.round(this.Y(v)) + 0.5;
      ctx.moveTo(this.l, p);
      ctx.lineTo(R, p);
    }
    ctx.stroke();
    if (axes) {
      ctx.strokeStyle = C.ink;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      if (x && this.y0 <= 0 && this.y1 >= 0) {
        ctx.moveTo(this.l, this.Y(0));
        ctx.lineTo(R, this.Y(0));
      }
      if (y && this.x0 <= 0 && this.x1 >= 0) {
        ctx.moveTo(this.X(0), this.t);
        ctx.lineTo(this.X(0), B);
      }
      ctx.stroke();
    }
    if (labels) {
      ctx.font = '11px "Space Mono", monospace';
      ctx.fillStyle = C.muted;
      const dec = (vs) => (vs.length > 1 ? clamp(-Math.floor(Math.log10(Math.abs(vs[1] - vs[0])) + 1e-9), 0, 6) : 0);
      const ax = clamp(this.Y(0) + 14, this.t + 14, B - 5),
        ay = clamp(this.X(0) - 6, this.l + 30, R - 4);
      ctx.textAlign = "center";
      const step = xs.length > 1 ? Math.max(1, Math.ceil(44 / Math.abs(this.X(xs[1]) - this.X(xs[0])))) : 1;
      const at = (v, list) => Math.round(v / (list[1] - list[0]));
      for (const v of xs) if (v !== 0 && (xs.length < 2 || at(v, xs) % step === 0)) ctx.fillText(fmtNum(v, dec(xs)) + unitX, this.X(v), ax);
      ctx.textAlign = "right";
      const stepY = ys.length > 1 ? Math.max(1, Math.ceil(22 / Math.abs(this.Y(ys[1]) - this.Y(ys[0])))) : 1;
      for (const v of ys) if (v !== 0 && (ys.length < 2 || at(v, ys) % stepY === 0)) ctx.fillText(fmtNum(v, dec(ys)) + unitY, ay, this.Y(v) + 4);
    }
    ctx.restore();
  }
  // the frame drawn as a plot of its own: white sheet, ink border; then clip to it until end()
  begin({ border = true, fill = "surface" } = {}) {
    const { ctx, C } = this;
    ctx.save();
    if (fill) {
      ctx.fillStyle = this.color(fill);
      ctx.fillRect(this.l, this.t, this.w, this.h);
    }
    this.border = border;
    ctx.beginPath();
    ctx.rect(this.l, this.t, this.w, this.h);
    ctx.clip();
    return this;
  }
  end() {
    const { ctx, C } = this;
    ctx.restore();
    if (this.border) {
      ctx.strokeStyle = C.ink;
      ctx.lineWidth = 1.5;
      ctx.strokeRect(this.l, this.t, this.w, this.h);
    }
  }
}

export function arrowPx(ctx, x0, y0, x1, y1, color, width = 2.5, head = 9, dash = null) {
  const len = Math.hypot(x1 - x0, y1 - y0);
  if (!(len > 1.5) || !Number.isFinite(len)) return;
  const ux = (x1 - x0) / len,
    uy = (y1 - y0) / len,
    h = Math.min(head, len * 0.7);
  ctx.save();
  ctx.strokeStyle = ctx.fillStyle = color;
  ctx.lineWidth = width;
  ctx.setLineDash(dash || []);
  ctx.beginPath();
  ctx.moveTo(x0, y0);
  ctx.lineTo(x1 - ux * h * 0.8, y1 - uy * h * 0.8);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x1 - ux * h - uy * h * 0.5, y1 - uy * h + ux * h * 0.5);
  ctx.lineTo(x1 - ux * h + uy * h * 0.5, y1 - uy * h - ux * h * 0.5);
  ctx.fill();
  ctx.restore();
}

/** Give the user a file made here. */
export function saveFile(name, data, type = "text/plain") {
  const a = Object.assign(document.createElement("a"), { href: URL.createObjectURL(data instanceof Blob ? data : new Blob([data], { type })), download: name });
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}

const SUP = "⁰¹²³⁴⁵⁶⁷⁸⁹";
const power = (n) => `10${n < 0 ? "⁻" : ""}${String(Math.abs(n)).replace(/\d/g, (d) => SUP[d])}`;
/**
 * A small chart on a canvas of the panel. c: {
 *   range(box) → { x0, x1, y0, y1, labelX, labelY, logX, logY, dx, dy, noY } or null when there is nothing to show,
 *   draw(f, box, now),             // f is a Frame in units; on a log axis the units are powers of ten
 *   pick(x, y, box, phase),        // press or drag on it, in units
 * }
 * The height comes from the CSS of the canvas.
 */
function paintChart(cv, c, box) {
  const q = c.range(box);
  cv.hidden = !q;
  const size = q && fitCanvas(cv);
  if (!size || size.w < 40 || size.h < 30) {
    c._key = null;
    return;
  }
  if (c.key) {
    // the bitmap too: fitCanvas may correct it by a pixel at the same size in px, and that wipes it
    const k = `${c.key(box)}|${size.w}x${size.h}@${size.dpr}|${cv.width}x${cv.height}|${box.C.ink}|${box.C.surface}|${getLang()}`;
    if (c._key === k && c.f) return c.f;
    c._key = k;
  }
  const { ctx } = size,
    r = { width: size.w, height: size.h };
  ctx.clearRect(0, 0, r.width, r.height);
  const top = q.labelY ? 20 : 6,
    foot = q.labelX ? 34 : 20,
    ticks = (a, b, n, d, log) => {
      if (log) {
        const e = Math.max(1, Math.ceil((b - a) / n));
        return Array.from({ length: Math.max(0, Math.floor(b / e + 1e-9) - Math.ceil(a / e - 1e-9) + 1) }, (_, i) => (Math.ceil(a / e - 1e-9) + i) * e);
      }
      if (d) return Array.from({ length: Math.max(0, Math.floor(b / d + 1e-9) - Math.ceil(a / d - 1e-9) + 1) }, (_, i) => (Math.ceil(a / d - 1e-9) + i) * d);
      return niceTicks(a, b, n);
    },
    say = (list, log) => {
      const d = list.length > 1 ? clamp(-Math.floor(Math.log10(Math.abs(list[1] - list[0])) + 1e-9), 0, 6) : 0;
      return list.map((v) => (log ? power(v) : fmtNum(v, d)));
    };
  const ys = q.noY ? [] : ticks(q.y0, q.y1, Math.max(2, Math.round((r.height - top - foot) / 34)), q.dy, q.logY),
    yt = say(ys, q.logY);
  ctx.font = '11px "Space Mono", monospace';
  const left = Math.max(18, ...yt.map((s) => ctx.measureText(s).width)) + 9;
  const xs = ticks(q.x0, q.x1, Math.max(2, Math.round((r.width - left) / 52)), q.dx, q.logX),
    f = new Frame(ctx, box.C, { l: left, t: top, w: r.width - left - 10, h: r.height - top - foot }, q);
  f.begin();
  ctx.beginPath();
  for (const v of xs) {
    const x = f.X(v);
    ctx.moveTo(x, top);
    ctx.lineTo(x, top + f.h);
  }
  for (const v of ys) {
    const y = f.Y(v);
    ctx.moveTo(left, y);
    ctx.lineTo(left + f.w, y);
  }
  ctx.strokeStyle = box.C.gridline;
  ctx.lineWidth = 1;
  ctx.stroke();
  c.draw(f, box);
  f.end();
  ctx.font = '11px "Space Mono", monospace';
  ctx.fillStyle = box.C.muted;
  ctx.textAlign = "right";
  ys.forEach((v, i) => ctx.fillText(yt[i], left - 5, clamp(f.Y(v) + 4, top + 8, top + f.h)));
  ctx.textAlign = "center";
  say(xs, q.logX).forEach((s, i) => ctx.fillText(s, clamp(f.X(xs[i]), left + 4, r.width - 14), top + f.h + 14));
  if (q.labelY) f.text(q.labelY, q.x0, q.y1, { dx: -left + 2, dy: -8, size: 12, color: "muted", halo: false });
  if (q.labelX) f.text(q.labelX, q.x1, q.y0, { dy: 30, align: "right", size: 12, color: "muted", halo: false });
  c.over?.(f, box); // what may stand on the border
  return f;
}

/**
 * spec: {
 *   slug, name, version, strings,
 *   schema: [],                    // kit/schema.js controls; "group" puts one in [data-controls="group"] instead of #controls
 *   extra: { key: { get(), set(str) } },  // more state for the link, as strings ("" is not written)
 *   plane: { x0, x1, y0, y1, equal = true, min, max } | null,  // the view in units; null: the box draws in px
 *   draw(g, box),                  // g is a Frame over the whole canvas (px units without a plane)
 *   step(dt, box), playing,        // the loop, and whether it starts by itself (never with reduced motion)
 *   change(id, box, from),         // (from: the formula or pad it was moved on) a control, a preset, a link or a legend switch changed id (null: everything)
 *   restart(box),                  // #resetBtn and R
 *   readout(box),                  // rows for .readout: [[label, value, css class?]]
 *   handles(box), move(id, x, y, box, e), drop(id, box, e),   // things to drag: { id, x, y, r } in units (or px, py)
 *   tap(x, y, box, e), hover(x, y, box),  // press on the view, pointer over it (null, null when it leaves)
 *   drag(x, y, box, phase, e),     // "start" (return true to take the drag instead of panning), "move", "end"
 *   wheel(f, x, y, box), fit(box), // a box without a plane that has views of its own: zoom by f around (x, y), and home
 *   charts: { canvasId: { range(box), draw(f, box), pick(x, y, box, phase) } },  // small charts in the panel, see paintChart
 *   csv(box),                      // { headers, rows, decimals, name }: adds "Save the data (CSV)" to the menu, and to #csvBtn
 *   guide: { minutes, steps },     // the guide, kit/guide.js: every function of a step gets the box as its last argument, mark() may
 *                                  // give { x, y, r, to } in units, and scene: "a=1&b=2" sets the box before start()
 *   menu: [],                      // more items for the settings menu
 * }
 * Markup it wires, when present: #cv, .readout, #playBtn, #stepBtn, #resetBtn, #fitBtn, #controls, [data-controls],
 * [data-preset="a=1&b=2"], .lg[data-key], [data-bind="id"] (a .seg of buttons [data-v], or a range).
 */
export function initBox(spec) {
  const schema = spec.schema || [];
  const strings = { it: { ...BOX_STRINGS.it, ...spec.strings.it }, en: { ...BOX_STRINGS.en, ...spec.strings.en } };
  const calm = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
  const cv = document.getElementById("cv");
  const box = { S: defaultState(schema), C: {}, w: 0, h: 0, up: 0, time: 0, running: false, hot: null, calm, t, fmtNum, getLang };

  // ---- state: the link first, then what this device remembers
  const encode = () => {
    const parts = [encodeSchemaState(schema, box.S)];
    for (const [k, x] of Object.entries(spec.extra || {})) {
      const v = x.get();
      if (v) parts.push(`${k}=${encodeURIComponent(v)}`);
    }
    return parts.filter(Boolean).join("&");
  };
  const decode = (hash, keep = false) => {
    const { state } = decodeSchemaState(schema, hash);
    const p = new URLSearchParams(String(hash || "").replace(/^#/, ""));
    for (const c of schema) {
      if (keep && !p.has(c.id)) continue;
      // numbers in the options of a choice stay numbers
      const o = c.options?.find((q) => String(q.v) === String(state[c.id]));
      box.S[c.id] = o ? o.v : state[c.id];
    }
    for (const [k, x] of Object.entries(spec.extra || {})) if (p.has(k) || !keep) x.set(p.get(k) || "");
  };
  const link = () => location.href.split("#")[0] + (encode() ? "#" + encode() : "");
  let saving = 0,
    guide = null;
  const save = () => {
    clearTimeout(saving);
    if (guide?.on) return; // the scenes of the guide are not what the student left here
    saving = setTimeout(() => store.set("state", encode()), 300);
  };

  initKit({
    slug: spec.slug,
    name: spec.name,
    version: spec.version || "1.0.0",
    strings,
    menu: [
      { icon: "link", label: "box.link", onClick: () => navigator.clipboard?.writeText(link()).then(() => toast(t("box.copied")), () => {}) },
      { icon: "qr", label: "kit.qr", onClick: () => showQR(link()) },
      { icon: "image", label: "box.png", onClick: savePNG },
      ...(spec.csv ? [{ icon: "table", label: "box.csv", onClick: saveCSV }] : []),
      ...(spec.menu || []),
      { icon: "reset", label: "box.defaults", onClick: () => set("") },
    ],
  });
  for (const b of $$("[data-ic]")) b.insertAdjacentHTML("afterbegin", icon(b.dataset.ic));
  let tabReady = false;
  initTabs(document, () => {
    if (!tabReady) return;
    sync();
    redraw(true);
  });
  const from = location.hash.length > 1 ? location.hash : store.get("state") || "";
  decode(from);
  if (location.hash.length > 1) history.replaceState(null, "", location.pathname + location.search);
  box.C = readColors(spec.colors);

  // ---- controls
  const panels = [];
  const presets = $$("[data-preset]");
  const lgBtns = $$(".lg[data-key]");
  const binds = $$("[data-bind]").map((el) => ({ el, id: el.dataset.bind, isInput: el.matches("input"), btns: el.matches("input") ? [] : $$("button", el) }));
  const changed = (id, value, from) => {
    if (id != null) presets.forEach((b) => b.classList.remove("stamped"));
    spec.change?.(id, box, from);
    sync();
    save();
    redraw(true);
  };
  // what the legend or the console already switches is not repeated in the panel
  const inPanel = schema.filter((c) => !document.querySelector(`.lg[data-key="${c.id}"], [data-bind="${c.id}"]`));
  const rooms = [[document.getElementById("controls"), inPanel.filter((c) => !c.group)], ...$$("[data-controls]").map((el) => [el, inPanel.filter((c) => c.group === el.dataset.controls)])];
  for (const [el, part] of rooms) if (el && part.length) panels.push(renderControls(part, box.S, el, { all: schema, onChange: changed, moreTitle: "box.more" }));
  function sync() {
    panels.forEach((p) => p.sync());
    for (const b of lgBtns) {
      const on = !!box.S[b.dataset.key];
      b.classList.toggle("on", on);
      b.setAttribute("aria-pressed", String(on));
    }
    for (const { el, id, isInput, btns } of binds) {
      const v = box.S[id];
      if (isInput) el.value = v;
      else {
        const sv = String(v);
        for (const b of btns) {
          const on = (b.dataset.v ?? b.dataset.view) === sv;
          b.classList.toggle("on", on);
          b.setAttribute("aria-pressed", String(on));
        }
      }
    }
    playFace();
    spec.sync?.(box);
  }
  for (const b of lgBtns)
    b.addEventListener("click", () => {
      box.S[b.dataset.key] = !box.S[b.dataset.key];
      changed(b.dataset.key);
    });
  for (const { el, id } of binds) {
    const c = schema.find((q) => q.id === id);
    const put = (v) => {
      box.S[id] = typeof c.default === "number" ? Number(v) : v;
      changed(id);
    };
    if (el.matches("input")) el.addEventListener("input", () => put(el.value));
    else el.addEventListener("click", (e) => e.target.closest("button") && put(e.target.closest("button").dataset.v ?? e.target.closest("button").dataset.view));
  }
  // set("a=1&b=2", true) changes only those; set("") puts everything back
  function set(hash, keep = false) {
    decode(hash, keep);
    changed(null);
  }
  for (const b of presets)
    b.addEventListener("click", () => {
      set(b.dataset.preset, b.hasAttribute("data-keep"));
      presets.forEach((q) => q.classList.toggle("stamped", q === b));
      if (!b.hasAttribute("data-stay")) fit();
      sound("pick");
      haptic("pick");
    });

  // ---- the view
  const plane = spec.plane ? { equal: true, min: 0.02, max: 200, ...spec.plane } : null;
  const view = { x: 0, y: 0, k: 1 };
  if (plane) Object.assign(view, { x: (plane.x0 + plane.x1) / 2, y: (plane.y0 + plane.y1) / 2 });
  let g = null;
  function frame() {
    const { w, h } = box,
      H = Math.max(80, h - box.up);
    if (!plane) return new Frame(ctx, box.C, { l: 0, t: 0, w, h }, { x0: 0, x1: w, y0: h, y1: 0 });
    let sx = (w / (plane.x1 - plane.x0)) * view.k,
      sy = (H / (plane.y1 - plane.y0)) * view.k;
    if (plane.equal) sx = sy = Math.min(sx, sy);
    const cy = H / 2;
    return new Frame(ctx, box.C, { l: 0, t: 0, w, h }, { x0: view.x - w / 2 / sx, x1: view.x + w / 2 / sx, y1: view.y + cy / sy, y0: view.y - (h - cy) / sy });
  }
  function fit() {
    if (!plane) {
      spec.fit?.(box);
      return redraw();
    }
    // the box may move its home view with its state
    Object.assign(plane, spec.home?.(box) || {});
    Object.assign(view, { x: (plane.x0 + plane.x1) / 2, y: (plane.y0 + plane.y1) / 2, k: 1 });
    redraw();
  }
  function zoom(f, px, py) {
    if (spec.wheel) return spec.wheel(f, px, py, box);
    if (!plane || !g) return;
    const k = clamp(view.k * f, plane.min, plane.max),
      q = k / view.k,
      x = g.ix(px),
      y = g.iy(py);
    view.x = x + (view.x - x) / q;
    view.y = y + (view.y - y) / q;
    view.k = k;
    g = frame();
    spec.moved?.(box);
    redraw();
  }

  // ---- drawing, on demand
  const ctx = cv.getContext("2d");
  let asked = 0,
    homed = false,
    drawn = -Infinity;
  const charts = Object.entries(spec.charts || {}).map(([id, c]) => [document.getElementById(id), { ...c }]).filter(([el]) => el);
  const redraw = (now) => {
    if (now === true) drawn = -Infinity;
    return (asked ||= requestAnimationFrame(paint));
  };
  const out = document.querySelector(".readout");
  function paint(ms) {
    asked = 0;
    const size = fitCanvas(cv);
    if (!size) return;
    const { w, h, dpr } = size;
    Object.assign(box, { w, h, up: stageRoom(), dpr });
    if (plane && spec.home && !homed) {
      homed = true; // the home view may depend on the size of the stage, known only now
      fit();
    }
    if (box.running) {
      const dt = last ? Math.min(0.05, (ms - last) / 1000) : 1 / 60;
      last = ms;
      box.time += dt;
      spec.step?.(dt, box);
    }
    ctx.clearRect(0, 0, w, h);
    g = box.g = frame();
    spec.draw(g, box);
    if (box.running) redraw();
    // the charts follow at a slower pace while things move (read layout before DOM write below to avoid forced reflow)
    // at rest every frame draws them: it may be the last one
    if (!box.running || ms - drawn > 90) {
      drawn = ms;
      for (const [cv, c] of charts) if (cv.parentElement.offsetParent) c.f = paintChart(cv, c, box);
    }
    if (out && spec.readout) {
      const html = spec.readout(box).map(([k, v, cls = ""]) => `<span class="${cls}">${k}</span><b class="${cls}">${v}</b>`).join("");
      if (out._html !== html) out.innerHTML = out._html = html;
    }
  }
  function saveCSV() {
    const { headers, rows, decimals, name = spec.slug } = spec.csv(box);
    if (!rows.length) return toast(t("box.nodata"));
    // the mark at the start tells spreadsheets that the letters are UTF-8
    saveFile(`${name}.csv`, "\ufeff" + exportCSV({ headers, rows, decimals, language: getLang() }), "text/csv");
  }
  function savePNG() {
    const c = document.createElement("canvas");
    Object.assign(c, { width: cv.width, height: cv.height });
    const x = c.getContext("2d");
    x.fillStyle = box.C.surface;
    x.fillRect(0, 0, c.width, c.height);
    x.drawImage(cv, 0, 0);
    c.toBlob((b) => b && saveFile(`${spec.slug}.png`, b));
  }

  // ---- the loop
  let last = 0;
  const playBtn = document.getElementById("playBtn");
  let face = null;
  function playFace() {
    if (!playBtn) return;
    const now = `${box.running}${getLang()}`;
    if (face === now) return;
    face = now;
    const word = t(box.running ? "box.pause" : playBtn.dataset.word || "box.play");
    playBtn.innerHTML = `${icon(box.running ? "pause" : playBtn.dataset.icon || "play")}<span class="lbl">${word}</span>`;
    playBtn.setAttribute("aria-label", word);
  }
  function play(on = !box.running) {
    if (!spec.step) return;
    box.running = on;
    last = 0;
    playFace();
    redraw();
  }
  playBtn?.addEventListener("click", () => (spec.press ? spec.press(box) : play()));
  const step = () => {
    play(false);
    (spec.stepOnce || ((b) => spec.step(1 / 30, b)))(box);
    redraw(true);
  };
  const restart = () => {
    box.time = 0;
    spec.restart?.(box);
    sync();
    redraw(true);
  };
  document.getElementById("stepBtn")?.addEventListener("click", step);
  document.getElementById("resetBtn")?.addEventListener("click", restart);
  document.getElementById("fitBtn")?.addEventListener("click", fit);
  document.addEventListener("keydown", (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey || e.target.closest?.("input, select, textarea, dialog, .menu")) return;
    if (spec.key?.(e, box)) return e.preventDefault();
    if (e.code === "Space" && playBtn && !e.target.closest("button")) {
      e.preventDefault();
      playBtn.click();
    } else if (e.key === "ArrowRight" && document.getElementById("stepBtn") && !e.target.closest(".tabs, .seg")) step();
    else if ((e.key === "r" || e.key === "R") && document.getElementById("resetBtn")) restart();
    else if (e.key === "0" && document.getElementById("fitBtn")) fit();
  });

  // ---- hands on the view
  const down = new Map();
  let grab = null, // { id } a handle, { free } the box's own drag, { pan } the view
    moved = 0,
    pinch = 0;
  const at = (e) => {
    const r = cv.getBoundingClientRect();
    return [e.clientX - r.left, e.clientY - r.top];
  };
  const pick = (px, py, touch) => {
    let best = null,
      d0 = Infinity;
    for (const q of spec.handles?.(box) || []) {
      const d = Math.hypot((q.px ?? g.X(q.x)) - px, (q.py ?? g.Y(q.y)) - py) - (q.r || 8);
      if (d < (touch ? 18 : 8) && d < d0) [best, d0] = [q, d];
    }
    return best;
  };
  cv.style.touchAction = "none";
  cv.addEventListener("pointerdown", (e) => {
    if (!g) return;
    cv.setPointerCapture(e.pointerId);
    const [px, py] = at(e);
    down.set(e.pointerId, [px, py]);
    if (down.size >= 2) {
      if (down.size === 2) {
        const [a, b] = [...down.values()];
        pinch = Math.hypot(a[0] - b[0], a[1] - b[1]);
        if (grab?.free) spec.drag(g.ix(px), g.iy(py), box, "end", e);
        else if (grab?.id != null) spec.drop?.(grab.id, box, e), sync(), save();
        box.hot = null;
        grab = { pan: true };
        moved = 99;
      }
      return;
    }
    moved = 0;
    const q = pick(px, py, e.pointerType === "touch");
    if (q) {
      grab = { id: q.id };
      box.hot = q.id;
      haptic("pick");
    } else if (spec.drag?.(g.ix(px), g.iy(py), box, "start", e)) grab = { free: true };
    else grab = { pan: true };
    redraw();
  });
  cv.addEventListener("pointermove", (e) => {
    if (!g) return;
    const [px, py] = at(e),
      was = down.get(e.pointerId);
    if (!was) {
      if (e.pointerType === "touch") return;
      const q = pick(px, py),
        id = q ? q.id : null,
        cur = q ? "grab" : spec.cursor || (plane ? "move" : "default");
      if (cv.style.cursor !== cur) cv.style.cursor = cur;
      if (id !== box.hot) {
        box.hot = id;
        redraw();
      }
      spec.hover?.(g.ix(px), g.iy(py), box, e);
      return;
    }
    down.set(e.pointerId, [px, py]);
    moved += Math.hypot(px - was[0], py - was[1]);
    if (down.size >= 2) {
      const [a, b] = [...down.values()],
        d = Math.hypot(a[0] - b[0], a[1] - b[1]);
      if (plane) {
        view.x -= (px - was[0]) / down.size / g.sx;
        view.y += (py - was[1]) / down.size / g.sy;
        g = frame();
      }
      if (pinch && d) zoom(d / pinch, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2);
      pinch = d;
      return;
    }
    if (grab?.id != null) spec.move(grab.id, g.ix(px), g.iy(py), box, e);
    else if (grab?.free) spec.drag(g.ix(px), g.iy(py), box, "move", e);
    else if (grab?.pan && plane && moved > 4) {
      view.x -= (px - was[0]) / g.sx;
      view.y += (py - was[1]) / g.sy;
      g = frame();
      spec.moved?.(box);
    }
    redraw();
  });
  const up = (e) => {
    if (!down.delete(e.pointerId) || down.size) return;
    const [px, py] = at(e);
    if (grab?.id != null) {
      spec.drop?.(grab.id, box, e);
      sync();
      save();
    } else if (grab?.free) {
      spec.drag(g.ix(px), g.iy(py), box, "end", e);
      save();
    } else if (moved < 6 && e.type === "pointerup" && spec.tap) {
      spec.tap(g.ix(px), g.iy(py), box, e);
      save();
    }
    grab = null;
    if (e.pointerType === "touch") box.hot = null;
    redraw();
  };
  cv.addEventListener("pointerup", up);
  cv.addEventListener("pointercancel", up);
  cv.addEventListener("pointerleave", () => {
    if (down.size) return;
    const had = box.hot !== null;
    box.hot = null;
    spec.hover?.(null, null, box);
    if (had || spec.hover) redraw();
  });
  if (plane || spec.wheel)
    cv.addEventListener(
      "wheel",
      (e) => {
        e.preventDefault();
        zoom(Math.exp(-clamp(e.deltaY, -120, 120) * 0.0022), ...at(e));
      },
      { passive: false },
    );

  for (const [el, c] of charts) {
    new ResizeObserver(() => redraw(true)).observe(el);
    if (!c.pick) continue;
    el.style.touchAction = "pan-y";
    const touch = (e, phase) => {
      const r = el.getBoundingClientRect();
      if (c.f) c.pick(c.f.ix(e.clientX - r.left), c.f.iy(e.clientY - r.top), box, phase, c.f);
      redraw();
    };
    el.addEventListener("pointerdown", (e) => (el.setPointerCapture(e.pointerId), touch(e, "start")));
    el.addEventListener("pointermove", (e) => e.buttons && touch(e, "move"));
  }
  if (spec.csv) document.getElementById("csvBtn")?.addEventListener("click", saveCSV);

  Object.assign(box, { redraw, play, sync, save, set, fit, zoom, view, changed, link, frame: (rect, range) => new Frame(ctx, box.C, rect, range) });
  new ResizeObserver(redraw).observe(cv);
  onStageRoom(redraw);
  onTheme(() => {
    box.C = readColors(spec.colors);
    spec.theme?.(box);
    redraw(true);
  });
  onLang(() => {
    sync();
    redraw(true);
  });
  // a link pasted in the address bar of the open page
  addEventListener("hashchange", () => {
    if (location.hash.length < 2) return;
    set(location.hash);
    history.replaceState(null, "", location.pathname + location.search);
    fit();
  });
  initCompositions({ rest: "watch", split: 0.5 });
  spec.init?.(box);
  spec.change?.(null, box);
  if (plane) fit();
  sync();
  tabReady = true;
  if (spec.playing && !calm()) play(true);
  redraw();
  if (spec.guide) guide = box.guide = initGuide(boxGuide(spec.guide));
  return box;

  // the steps of a box, with the box in their hands
  function boxGuide({ minutes, steps }) {
    // on a narrow view the legend is over the scene, not beside it: the scene goes in the middle of what is left
    const middle = () => {
      const l = document.querySelector(".stage .kit-legend");
      if (!plane || !l || box.w > 600) return;
      view.y += (l.offsetTop + l.offsetHeight) / 2 / frame().sy;
      redraw();
    };
    const bind = (f) => f && ((...a) => f(...a, box));
    const px = (p) => ({ x: p.px ?? g.X(p.x), y: p.py ?? g.Y(p.y) });
    return {
      minutes,
      steps: steps.map((s) => ({
        ...s,
        start(said) {
          if (s.scene != null) {
            play(false);
            box.time = 0;
            set(s.scene);
            presets.forEach((b) => b.classList.remove("stamped"));
            fit();
            middle();
          }
          s.start?.(said, box);
        },
        mark: () => {
          const m = g && s.mark?.(box);
          if (!m || m.el) return m;
          const { x, y } = px(m);
          return { x, y, r: m.r, to: m.to && Object.values(px({ x: m.to[0], y: m.to[1] })) };
        },
        ...Object.fromEntries(["say", "tell", "done", "show", "ready"].filter((k) => s[k]).map((k) => [k, bind(s[k])])),
      })),
      save: () => ({ hash: encode(), view: { ...view }, running: box.running }),
      restore({ hash, view: v, running }) {
        play(false);
        set(hash);
        Object.assign(view, v);
        if (running && spec.playing) play(true);
        redraw(true);
      },
      closed() {
        save();
        redraw(true);
      },
    };
  }
}
