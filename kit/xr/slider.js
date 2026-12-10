// Labs kit · xr/slider.js
/* The kit slider (DESIGN.md §6) and its value sticker drawn on a Canvas2D, for the windows in the headset
   (kit/xr/window.js), plus the canvas helpers they share (mix, kit icons). Pure drawing, no THREE.
   The 2D slider is drawn at K times its CSS size: groove 10, cap 16 × 28 with a grip line, a ruler of 20 ticks (a long
   one every quarter), an arrow at the default; the cap's centre runs from 8 to width − 8, and everything uses that run.
   First built in Attractor Lab XR (js/xrslider.js), moved here in kit 0.4.0. */

export const K = 1.75; // panel pixels per CSS pixel of the 2D slider
export const BODY = 42 * K; // height of the slider body (the 2D input is 42 px tall)
const STK = 2.4; // the value sticker, panel pixels per CSS pixel of .kit-val

const font = (w, n, fam) => `${w} ${n}px ${fam === "display" ? '"Unbounded", "Space Mono"' : '"Space Mono"'}, monospace`;

// a mix of two #rrggbb colours, like color-mix(in srgb, a t, b)
export function mix(a, b, t) {
  const h = (s) => [1, 3, 5].map((i) => parseInt(s.slice(i, i + 2), 16));
  const A = h(a),
    B = h(b);
  return "#" + A.map((x, i) => Math.round(x * t + B[i] * (1 - t)).toString(16).padStart(2, "0")).join("");
}

// where things are in a slider box {x, y, w, h}: the body sits at the bottom, the label line above it
export function geom(box) {
  const top = box.y + box.h - BODY;
  return {
    top,
    x0: box.x + 8 * K, // the cap's centre at the minimum
    x1: box.x + box.w - 8 * K, // and at the maximum
    gy: top + 21 * K, // the groove's middle
    capTop: top + 7 * K,
  };
}

// a value to the slider's 0–1 position and back, snapped to the step
export const toP = (d, v) => (d.max > d.min ? Math.min(1, Math.max(0, (v - d.min) / (d.max - d.min))) : 0);
export function fromP(d, p) {
  const n = Math.round((p * (d.max - d.min)) / d.step);
  return Math.min(d.max, Math.max(d.min, +(d.min + n * d.step).toFixed(6)));
}

// o: { label, value (text), p, d (default as 0–1, or null), held, hover, dark, C: {card, ink, muted, accent},
//      raised: the cap is a 3D piece in front of the panel (capFace + the lab's mesh): only its shadow is drawn here }
export function drawSlider(c, box, o) {
  const C = o.C,
    g = geom(box),
    run = g.x1 - g.x0,
    cx = g.x0 + o.p * run;
  c.save();
  // label on the left, value bold on the right; the value steps back while the sticker shows it
  c.textBaseline = "alphabetic";
  c.textAlign = "left";
  c.fillStyle = C.muted;
  c.font = font(400, 22);
  c.fillText(o.label, box.x, box.y + 22, box.w * 0.62);
  c.textAlign = "right";
  c.fillStyle = C.ink;
  c.font = font(700, 24);
  c.globalAlpha = o.held ? 0.3 : 1;
  c.fillText(o.value, box.x + box.w, box.y + 22, box.w * 0.36);
  c.globalAlpha = 1;

  // ruler: 21 ticks under the groove, the cap's centre is exactly on tick n at n/20
  c.fillStyle = mix(C.ink, C.card, 0.5);
  for (let n = 0; n <= 20; n++) {
    const tx = g.x0 + (n / 20) * run,
      long = n % 5 === 0,
      tw = (long ? 2 : 1) * K;
    c.fillRect(tx - tw / 2, g.top + 29 * K, tw, (long ? 8 : 4) * K);
  }
  // groove: filled with the accent up to the cap, framed in ink
  const gt = g.gy - 5 * K,
    gh = 10 * K;
  c.fillStyle = mix(C.ink, C.card, 0.1);
  c.fillRect(box.x, gt, box.w, gh);
  c.fillStyle = C.accent;
  c.fillRect(box.x, gt, cx - box.x, gh);
  c.strokeStyle = C.ink;
  c.lineWidth = 2 * K;
  c.strokeRect(box.x + K, gt + K, box.w - 2 * K, gh - 2 * K);
  // the default: an arrow standing on the groove, pointing down at it, gone wherever the cap would touch it
  if (o.d != null && Math.abs(o.p - o.d) * run >= 15 * K) {
    const dx = g.x0 + o.d * run;
    c.fillStyle = C.ink;
    c.beginPath();
    c.moveTo(dx - 6 * K, g.top + 5 * K);
    c.lineTo(dx + 6 * K, g.top + 5 * K);
    c.lineTo(dx, g.top + 15 * K);
    c.closePath();
    c.fill();
  }

  // cap: 16 × 28, a hard shadow (the panel's colour in dark, so it cuts a gap instead of glowing); held, it sinks onto it
  const sink = o.held ? 2 * K : 0,
    cw = 16 * K,
    ch = 28 * K,
    cl = cx - cw / 2 + sink,
    ct = g.capTop + sink;
  c.fillStyle = o.dark ? C.card : C.ink;
  if (o.raised) {
    // raised: the shadow it casts on the panel, shorter while it is pressed down onto it
    const off = (o.held ? 1 : 4) * K;
    c.fillStyle = o.dark ? "rgba(0,0,0,0.55)" : C.ink;
    c.fillRect(cx - cw / 2 + off, g.capTop + off, cw, ch);
    c.restore();
    return;
  }
  c.fillRect(cx - cw / 2 + 3 * K, g.capTop + 3 * K, cw, ch);
  c.fillStyle = C.accent;
  c.fillRect(cl, ct, cw, ch);
  c.fillStyle = C.ink;
  c.fillRect(cl + 7 * K, ct, 2 * K, ch); // grip line
  const bw = (o.hover || o.held ? 3 : 2) * K;
  c.lineWidth = bw;
  c.strokeRect(cl + bw / 2, ct + bw / 2, cw - bw, ch - bw);
  c.restore();
}

// The value sticker (.kit-val): tile2 paper with a point at the bottom, ink outline and hard shadow, display face.
// Drawn on its own canvas of W × H panel pixels at R canvas pixels each; the tip of the point is at (W/2, H − TIP).
export const STICKER = { W: 260, H: 96, R: 2, TIP: 12 };
export function drawSticker(cv, text, C) {
  const { W, H, R, TIP } = STICKER,
    c = cv.getContext("2d");
  c.setTransform(R, 0, 0, R, 0, 0);
  c.clearRect(0, 0, W, H);
  c.font = font(900, 11 * STK, "display");
  const pad = [4 * STK, 8 * STK],
    pt = 5 * STK, // the point
    tw = Math.min(c.measureText(text).width, W - 2 * pad[1] - 16),
    w = tw + 2 * pad[1],
    h = 11 * STK + 2 * pad[0],
    l = W / 2 - w / 2,
    bot = H - TIP - pt, // bottom edge of the label, above the point
    t = bot - h;
  const path = () => {
    c.beginPath();
    c.moveTo(l, t);
    c.lineTo(l + w, t);
    c.lineTo(l + w, bot);
    c.lineTo(W / 2 + pt, bot);
    c.lineTo(W / 2, bot + pt);
    c.lineTo(W / 2 - pt, bot);
    c.lineTo(l, bot);
    c.closePath();
  };
  const ol = 1.5 * STK * 0.75; // the outline outside the paper
  c.lineJoin = "miter";
  // hard shadow, then the outline, then the paper (its fill covers the inner half of the stroke)
  c.save();
  c.translate(2 * STK * 0.75, 2 * STK * 0.75);
  path();
  c.fillStyle = C.ink;
  c.fill();
  c.lineWidth = 2 * ol;
  c.strokeStyle = C.ink;
  c.stroke();
  c.restore();
  path();
  c.lineWidth = 2 * ol;
  c.strokeStyle = C.ink;
  c.stroke();
  c.fillStyle = C.tile2;
  c.fill();
  c.fillStyle = "#111";
  c.textAlign = "center";
  c.textBaseline = "middle";
  c.fillText(text, W / 2, t + h / 2 + 1, W - 2 * pad[1] - 16);
}

// The cap's face for a raised cap (a thin box in front of the panel): accent, ink frame, grip line; W × H canvas px
export const CAP = { W: 16 * K, H: 28 * K, R: 4 };
export function drawCapFace(cv, C) {
  const { W, H, R } = CAP,
    c = cv.getContext("2d");
  cv.width = Math.round(W * R);
  cv.height = Math.round(H * R);
  c.setTransform(R, 0, 0, R, 0, 0);
  c.fillStyle = C.accent;
  c.fillRect(0, 0, W, H);
  c.fillStyle = C.ink;
  c.fillRect(7 * K, 0, 2 * K, H);
  c.lineWidth = 2 * K;
  c.strokeStyle = C.ink;
  c.strokeRect(K, K, W - 2 * K, H - 2 * K);
}

// A kit icon (kit.js ICONS: 24 × 24, <path d>, <rect>, <circle>; class "f" = filled) drawn on a canvas at (x, y), size px
const iconCache = new Map();
export function drawIcon(c, body, x, y, size, color) {
  let parts = iconCache.get(body);
  if (!parts) {
    parts = [];
    for (const m of body.matchAll(/<(path|rect|circle)\b([^>]*)\/?>/g)) {
      const a = (n) => (m[2].match(new RegExp(`\\b${n}="([^"]*)"`)) || [])[1];
      const p = new Path2D();
      if (m[1] === "path") p.addPath(new Path2D(a("d")));
      else if (m[1] === "rect") p.rect(+a("x") || 0, +a("y") || 0, +a("width"), +a("height"));
      else p.arc(+a("cx"), +a("cy"), +a("r"), 0, Math.PI * 2);
      parts.push({ p, fill: /class="f"/.test(m[2]) });
    }
    iconCache.set(body, parts);
  }
  c.save();
  c.translate(x, y);
  c.scale(size / 24, size / 24);
  c.lineWidth = 2;
  c.lineCap = "square";
  c.lineJoin = "miter";
  c.strokeStyle = c.fillStyle = color;
  for (const { p, fill } of parts) fill ? c.fill(p) : c.stroke(p);
  c.restore();
}
