// Labs · home/smartboard.js
// What is on the smart boards of the XR studios: an app with its bar and tools, one slide per studio, and a live part
// that moves. Slide 0: a scene with its cube, a headset's field of view, the time of each frame. Slide 1: a limit with
// its two corridors, a linear map, a conditional probability. Flat colours, drawn into 2D canvas contexts.

export const SCREEN = { bg: "#131d36", panel: "#1a2747", line: "#2e4170", dim: "#7488b8", ink: "#e8f0ff", cyan: "#5ad6ff", pink: "#ff7abe", lime: "#b6ff5c", sun: "#ffd23f" };
/** Where the live part is on a board of 1024 × 420, and how many canvas pixels it takes (each is drawn 2 × 2). */
export const LIVE = { x: 92, y: 62, w: 436, h: 306, scale: 2 };

const C = SCREEN;
const line = (g, col, width, pts, shut = false) => {
  g.strokeStyle = col;
  g.lineWidth = width;
  g.beginPath();
  pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
  if (shut) g.closePath();
  g.stroke();
};
const box = (g, col, x, y, w, h) => {
  g.fillStyle = col;
  g.fillRect(x, y, w, h);
};
const say = (g, text, x, y, size, col) => {
  g.fillStyle = col;
  g.font = `bold ${size}px 'Space Mono', monospace`;
  g.fillText(text, x, y);
};

/** A cube that turns over a floor in perspective. */
function cubeScene(g, w, h, t) {
  const cam = 5.2,
    tilt = 0.42,
    see = (x, y, z) => {
      const Y = y * Math.cos(tilt) - z * Math.sin(tilt),
        Z = y * Math.sin(tilt) + z * Math.cos(tilt),
        k = (h * 1.25) / (cam + Z);
      return [w / 2 + x * k, h * 0.47 - Y * k];
    };
  for (let i = -4; i <= 4; i++) {
    const col = i ? C.line : C.dim;
    line(g, col, 1, [see(i * 0.7, -1.15, -2.8), see(i * 0.7, -1.15, 2.8)]);
    line(g, col, 1, [see(-2.8, -1.15, i * 0.7), see(2.8, -1.15, i * 0.7)]);
  }
  const a = t * 0.6 + 0.6,
    at = (x, y, z) => see(x * Math.cos(a) - z * Math.sin(a), y, x * Math.sin(a) + z * Math.cos(a)),
    corner = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([x, z]) => [x * 0.82, z * 0.82]),
    low = corner.map(([x, z]) => at(x, -0.72, z)),
    top = corner.map(([x, z]) => at(x, 0.92, z));
  line(g, C.cyan, 2, low, true);
  corner.forEach((_, i) => line(g, C.cyan, 2, [low[i], top[i]]));
  line(g, C.ink, 2, top, true);
  // its own axes, from the middle
  const o = at(0, 0.1, 0);
  line(g, C.pink, 2, [o, at(1.5, 0.1, 0)]);
  line(g, C.lime, 2, [o, at(0, 1.6, 0)]);
  line(g, C.sun, 2, [o, at(0, 0.1, 1.5)]);
}

/** f(x) → f(a): for each ε, the widest δ that keeps the curve in the corridor. */
function limitScene(g, w, h, t) {
  const f = (x) => 0.42 * x + 0.5 * x * x * x,
    X = (x) => w * 0.54 + x * w * 0.4,
    Y = (y) => h * 0.55 - y * h * 0.46,
    a = 0.42,
    eps = 0.17 + 0.12 * Math.cos(t * 0.9);
  // f grows, so where it leaves the corridor is found by halving
  const reach = (dir) => {
    let lo = 0,
      hi = 1.5;
    for (let k = 0; k < 24; k++) {
      const mid = (lo + hi) / 2;
      if (Math.abs(f(a + dir * mid) - f(a)) < eps) lo = mid;
      else hi = mid;
    }
    return lo;
  };
  const delta = Math.min(reach(1), reach(-1));
  for (let i = -4; i <= 4; i++) {
    line(g, C.line, 1, [[X(i / 3.4), 4], [X(i / 3.4), h - 4]]);
    line(g, C.line, 1, [[4, Y(i / 3.4)], [w - 4, Y(i / 3.4)]]);
  }
  g.globalAlpha = 0.28;
  box(g, C.pink, 4, Y(f(a) + eps), w - 8, Y(f(a) - eps) - Y(f(a) + eps));
  box(g, C.cyan, X(a - delta), 4, X(a + delta) - X(a - delta), h - 8);
  g.globalAlpha = 1;
  line(g, C.dim, 1, [[4, Y(0)], [w - 4, Y(0)]]);
  line(g, C.dim, 1, [[X(0), 4], [X(0), h - 4]]);
  for (const s of [-1, 1]) {
    line(g, C.pink, 1, [[4, Y(f(a) + s * eps)], [w - 4, Y(f(a) + s * eps)]]);
    line(g, C.cyan, 1, [[X(a + s * delta), 4], [X(a + s * delta), h - 4]]);
  }
  const curve = [];
  for (let x = -1.12; x <= 1.1; x += 0.04) curve.push([X(x), Y(f(x))]);
  line(g, C.ink, 2, curve);
  // a point that wanders in the corridor
  const x = a + delta * 0.92 * Math.sin(t * 2.3);
  box(g, C.sun, Math.round(X(x)) - 3, Math.round(Y(f(x))) - 3, 6, 6);
}

/** The live part of a slide at a time in seconds, over a w × h canvas. */
export function drawLive(g, w, h, slide, t) {
  box(g, C.panel, 0, 0, w, h);
  g.save();
  g.beginPath();
  g.rect(2, 2, w - 4, h - 4);
  g.clip();
  (slide ? limitScene : cubeScene)(g, w, h, t);
  g.restore();
}

function panel(g, x, y, w, h, title) {
  box(g, C.panel, x, y, w, h);
  g.strokeStyle = C.line;
  g.lineWidth = 3;
  g.strokeRect(x, y, w, h);
  say(g, title, x + 14, y + 28, 20, C.dim);
}

/** The whole board, with the live part as it is at the start. */
export function drawSmartBoard(g, w, h, slide = 0) {
  g.save();
  g.scale(w / 1024, h / 420);
  box(g, C.bg, 0, 0, 1024, 420);
  for (let y = 60; y < 420; y += 28) for (let x = 24; x < 1024; x += 28) box(g, C.line, x, y, 2, 2);

  // the bar: the tabs, one open; who is connected
  box(g, "#0d1528", 0, 0, 1024, 44);
  const tabs = slide ? ["LIMIT", "MAP", "P(A|B)"] : ["SCENE", "FOV", "FRAME"];
  tabs.forEach((name, i) => {
    box(g, i ? C.panel : C.cyan, 92 + i * 132, 9, 122, 35);
    say(g, name, 104 + i * 132, 34, 22, i ? C.dim : "#0d1528");
  });
  for (const [i, col] of [C.pink, C.lime, C.sun].entries()) box(g, col, 880 + i * 26, 14, 18, 18);
  box(g, C.ink, 966, 14, 34, 18);
  box(g, C.lime, 969, 17, 21, 12);

  // the tools
  box(g, "#0d1528", 0, 44, 72, 376);
  [C.cyan, C.dim, C.dim, C.dim].forEach((col, i) => {
    const y = 60 + i * 58;
    box(g, i ? C.panel : "#24407a", 12, y, 48, 48);
    if (i === 0) line(g, col, 6, [[24, y + 36], [46, y + 12]]);
    else if (i === 1) line(g, col, 5, [[24, y + 14], [48, y + 14], [48, y + 34], [24, y + 34]], true);
    else if (i === 2) line(g, col, 5, [[24, y + 36], [36, y + 12], [48, y + 36]], true);
    else line(g, col, 5, [[22, y + 32], [30, y + 16], [40, y + 32], [50, y + 16]]);
  });
  [C.ink, C.cyan, C.pink].forEach((col, i) => box(g, col, 14 + i * 16, 306, 12, 26));

  // the live part
  const small = document.createElement("canvas");
  small.width = LIVE.w / LIVE.scale;
  small.height = LIVE.h / LIVE.scale;
  drawLive(small.getContext("2d"), small.width, small.height, slide, 0);
  g.imageSmoothingEnabled = false;
  g.drawImage(small, LIVE.x, LIVE.y, LIVE.w, LIVE.h);
  line(g, C.cyan, 4, [[LIVE.x, LIVE.y], [LIVE.x + LIVE.w, LIVE.y], [LIVE.x + LIVE.w, LIVE.y + LIVE.h], [LIVE.x, LIVE.y + LIVE.h]], true);

  if (slide) {
    panel(g, 548, 62, 452, 148, "x → Mx");
    // the unit square and where [2 1; 0 1] takes it
    line(g, C.dim, 4, [[580, 190], [630, 190], [630, 140], [580, 140]], true);
    line(g, C.lime, 5, [[664, 190], [764, 190], [814, 140], [714, 140]], true);
    line(g, C.ink, 4, [[846, 110], [836, 110], [836, 190], [846, 190]]);
    line(g, C.ink, 4, [[964, 110], [974, 110], [974, 190], [964, 190]]);
    say(g, "2  1", 862, 142, 34, C.ink);
    say(g, "0  1", 862, 182, 34, C.ink);
    panel(g, 548, 226, 452, 142, "P(A|B) = 0.75");
    // B is the row; three quarters of it are in A
    box(g, "#24407a", 566, 270, 416, 34);
    box(g, C.line, 566, 312, 416, 34);
    box(g, C.pink, 566, 270, 312, 34);
    box(g, C.pink, 566, 312, 104, 34);
    line(g, C.ink, 4, [[566, 270], [982, 270], [982, 304], [566, 304]], true);
  } else {
    panel(g, 548, 62, 452, 148, "FOV 110°");
    // from the side: the headset and what it sees
    g.fillStyle = "#24407a";
    g.beginPath();
    g.moveTo(690, 148);
    g.lineTo(730, 91);
    g.lineTo(960, 91);
    g.lineTo(960, 200);
    g.lineTo(726, 200);
    g.fill();
    line(g, C.pink, 5, [[730, 91], [690, 148], [726, 200]]);
    box(g, C.ink, 622, 126, 66, 44);
    box(g, C.cyan, 676, 134, 12, 28);
    box(g, C.dim, 592, 142, 30, 10);
    for (const [x, y, s, col] of [[800, 118, 30, C.lime], [872, 138, 40, C.sun], [772, 164, 20, C.cyan]]) box(g, col, x, y, s, s);
    panel(g, 548, 226, 452, 142, "90 Hz · 11.1 ms");
    // each frame in time, but one
    [30, 38, 34, 46, 40, 36, 68, 42, 34, 38, 44, 32, 36].forEach((v, i) => box(g, v > 58 ? C.pink : C.lime, 568 + i * 32, 356 - v, 22, v));
    line(g, C.sun, 4, [[562, 298], [986, 298]]);
  }
  // the pages
  for (let i = 0; i < 5; i++) box(g, i === slide ? C.ink : C.line, 512 + i * 24, 388, 14, 14);
  g.restore();
}
