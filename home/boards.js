// Labs · home/boards.js
// What is written by hand on the boards: the maths blackboard, crowded after a long lecture (formulas, a proof, figures,
// half-erased work), and the whiteboards of the physics rooms, one sheet each: mechanics (a pendulum, a collision, a
// throw); measures, orbits and beams. They draw into a 2D canvas context. The smart boards of the XR studios are in home/smartboard.js.

function rand(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const SERIF = "Georgia, 'Times New Roman', serif";

/** Maths blackboard: fills a w × h board already painted green with its border. */
export function drawMathBlackboard(ctx, w, h) {
  const r = rand(314);
  const WHITE = "rgba(238,246,242,0.88)";
  const FAINT = "rgba(238,246,242,0.5)";
  const YELLOW = "#ffd96a";
  const BLUE = "rgba(150,205,240,0.92)";
  const PINK = "#f3a0a8";

  // Half-erased work underneath everything
  for (let i = 0; i < 7; i++) {
    const x = 40 + r() * (w - 220);
    const y = 40 + r() * (h - 120);
    ctx.fillStyle = "rgba(235,245,240,0.05)";
    ctx.fillRect(x, y, 140 + r() * 120, 40 + r() * 50);
    ctx.strokeStyle = "rgba(235,245,240,0.1)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    for (let j = 0; j < 4; j++) {
      ctx.moveTo(x + 10, y + 14 + j * 11);
      ctx.lineTo(x + 60 + r() * 120, y + 12 + j * 11 + r() * 3);
    }
    ctx.stroke();
  }

  const write = (text, x, y, size = 24, color = WHITE, rot = 0, italic = true) => {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rot + (r() - 0.5) * 0.02);
    ctx.fillStyle = color;
    ctx.font = `${italic ? "italic " : ""}${size}px ${SERIF}`;
    ctx.fillText(text, 0, 0);
    ctx.restore();
  };
  const line = (pts, color = WHITE, width = 2.5) => {
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.beginPath();
    pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
    ctx.stroke();
  };

  // Column 1: identities
  write("e^iπ + 1 = 0", 44, 62, 30);
  write("Σ 1/n² = π²/6", 44, 100, 26);
  write("∫ e^−x² dx = √π", 44, 136, 26);
  write("ζ(s) = Σ 1/nˢ = Π 1/(1 − p⁻ˢ)", 44, 172, 21);
  write("lim (1 + 1/n)ⁿ = e", 44, 206, 24);
  write("φ = (1 + √5) / 2", 44, 240, 24, YELLOW);
  write("Fₙ₊₁ = Fₙ + Fₙ₋₁", 44, 272, 22);
  write("det(A − λI) = 0", 44, 306, 24);
  write("a² + b² = c²", 44, 340, 24);
  write("2, 3, 5, 7, 11, 13, 17, 19, 23, 29, …", 44, 378, 20, FAINT);
  ctx.strokeStyle = YELLOW;
  ctx.lineWidth = 2;
  ctx.strokeRect(36, 38, 196, 34);

  // Column 2: a proof by induction
  write("Teorema.", 330, 60, 22, PINK, 0, false);
  write("1 + 2 + … + n = n(n+1)/2", 420, 60, 22);
  write("Dim.  n = 1 :  1 = 1·2/2  ✓", 330, 94, 20);
  write("P(n) ⇒ P(n+1) :", 330, 124, 20);
  write("Σ k = n(n+1)/2 + (n+1)", 360, 152, 20);
  write("= (n+1)(n+2)/2", 410, 180, 20);
  write("∎", 600, 180, 24, YELLOW, 0, false);
  line([[326, 196], [640, 192]], FAINT, 1.5);
  // Matrix and its eigenvalues
  write("A =", 330, 246, 24);
  line([[378, 218], [372, 222], [372, 266], [378, 270]], WHITE, 2.5);
  write("2   1", 384, 238, 22, WHITE, 0, false);
  write("1   2", 384, 264, 22, WHITE, 0, false);
  line([[448, 218], [454, 222], [454, 266], [448, 270]], WHITE, 2.5);
  write("λ = 1, 3", 476, 250, 22, BLUE);
  // Fourier series of a square wave, ringed
  write("f(x) = 4/π Σ sin((2k+1)x) / (2k+1)", 330, 312, 20);
  ctx.strokeStyle = PINK;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.ellipse(486, 304, 172, 22, -0.01, 0, Math.PI * 2);
  ctx.stroke();
  write("∂u/∂t = Δu", 330, 360, 22, FAINT);
  write("|x − y| ≤ |x − z| + |z − y|", 480, 360, 18, FAINT);

  // Column 3: unit circle with an angle, and a right triangle with squares on its sides
  const cx = 760;
  const cy = 128;
  line([[cx - 92, cy], [cx + 92, cy]], FAINT, 1.5);
  line([[cx, cy - 92], [cx, cy + 92]], FAINT, 1.5);
  ctx.strokeStyle = WHITE;
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.arc(cx, cy, 76, 0, Math.PI * 2);
  ctx.stroke();
  const a = -0.85;
  const px = cx + Math.cos(a) * 76;
  const py = cy + Math.sin(a) * 76;
  line([[cx, cy], [px, py]], YELLOW, 3);
  line([[px, py], [px, cy]], BLUE, 2.5);
  ctx.strokeStyle = YELLOW;
  ctx.beginPath();
  ctx.arc(cx, cy, 20, a, 0);
  ctx.stroke();
  write("θ", cx + 24, cy - 6, 18, YELLOW);
  write("sin θ", px + 6, cy - 30, 16, BLUE);
  write("cos²θ + sin²θ = 1", cx - 84, cy + 112, 18);
  // Pythagoras figure
  const tx = 880;
  const ty = 330;
  line([[tx, ty], [tx + 72, ty], [tx, ty - 54], [tx, ty]], WHITE, 2.5);
  ctx.strokeStyle = BLUE;
  ctx.lineWidth = 2;
  ctx.strokeRect(tx, ty, 72, 54);
  ctx.strokeRect(tx - 54, ty - 54, 54, 54);
  ctx.save();
  ctx.translate(tx + 72, ty);
  ctx.rotate(-Math.atan2(54, 72) - Math.PI / 2);
  ctx.strokeStyle = PINK;
  ctx.strokeRect(0, 0, 90, 90);
  ctx.restore();
  // Graph of sin and cos under the circle's caption
  const gx = 680;
  const gy = 330;
  line([[gx - 10, gy], [gx + 140, gy]], FAINT, 1.5);
  line([[gx, gy + 40], [gx, gy - 46]], FAINT, 1.5);
  for (const [col, ph] of [[YELLOW, 0], [BLUE, Math.PI / 2]]) {
    const pts = [];
    for (let i = 0; i <= 40; i++) pts.push([gx + i * 3.4, gy - Math.sin((i / 40) * Math.PI * 2 + ph) * 30]);
    line(pts, col, 2.5);
  }
  // Scribbled notes filling the gaps
  ctx.strokeStyle = "rgba(238,246,242,0.42)";
  ctx.lineWidth = 2;
  for (const [x, y, n] of [[700, 40, 2], [330, 392, 1], [860, 210, 3]]) {
    for (let j = 0; j < n; j++) {
      ctx.beginPath();
      let xx = x;
      ctx.moveTo(xx, y + j * 14);
      while (xx < x + 120) {
        xx += 6;
        ctx.lineTo(xx, y + j * 14 + (r() - 0.5) * 6);
      }
      ctx.stroke();
    }
  }
  write("QED", 920, 396, 18, FAINT, -0.05, false);
}

const BLUE = "#2a5ea8";
const RED = "#d24a3a";
const GREEN = "#1f8a4c";
const BLACK = "#2f3840";

/** The markers, over a sheet of 1024 × 420. */
function markers(ctx) {
  const line = (col, width, pts, shut = false) => {
    ctx.strokeStyle = col;
    ctx.lineWidth = width;
    ctx.beginPath();
    pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
    if (shut) ctx.closePath();
    ctx.stroke();
  };
  return {
    line,
    dashed(col, width, pts) {
      ctx.setLineDash([12, 10]);
      line(col, width, pts);
      ctx.setLineDash([]);
    },
    /** An arrow from (x, y), dx and dy long. */
    arrow(col, x, y, dx, dy, width = 6) {
      const len = Math.hypot(dx, dy),
        [u, v] = [dx / len, dy / len],
        [X, Y] = [x + dx, y + dy];
      line(col, width, [[x, y], [X - u * 10, Y - v * 10]]);
      ctx.fillStyle = col;
      ctx.beginPath();
      ctx.moveTo(X, Y);
      ctx.lineTo(X - u * 20 - v * 11, Y - v * 20 + u * 11);
      ctx.lineTo(X - u * 20 + v * 11, Y - v * 20 - u * 11);
      ctx.fill();
    },
    ball(col, x, y, r) {
      ctx.fillStyle = col;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    },
    text(t, x, y, size, col) {
      ctx.fillStyle = col;
      ctx.font = `bold ${size}px 'Space Mono', monospace`;
      ctx.fillText(t, x, y);
    },
    note(x, y, col, tilt, words = null) {
      ctx.save();
      ctx.translate(x + 38, y + 38);
      ctx.rotate(tilt);
      ctx.fillStyle = "rgba(0,0,0,0.13)";
      ctx.fillRect(-34, -32, 76, 76);
      ctx.fillStyle = col;
      ctx.fillRect(-38, -38, 76, 76);
      ctx.fillStyle = "rgba(40,40,40,0.6)";
      if (words) {
        ctx.font = "bold 20px 'Space Mono', monospace";
        words.forEach((t, i) => ctx.fillText(t, -31, -12 + i * 25));
      } else [50, 38, 46].forEach((w, i) => ctx.fillRect(-26, -20 + i * 15, w, 6));
      ctx.restore();
    },
  };
}

function mechanicsSheet(ctx) {
  const { line, dashed, arrow, ball, text, note } = markers(ctx);
  // a pendulum and its forces: the weight, the pull of the string, what is left along the arc
  const [px, py, L, a] = [96, 52, 210, 0.5],
    at = (q, r = L) => [px + Math.sin(q) * r, py + Math.cos(q) * r],
    [bx, by] = at(a),
    G = 92;
  line(BLACK, 6, [[36, py], [156, py]]);
  for (let x = 44; x < 156; x += 20) line(BLACK, 4, [[x, py], [x + 14, py - 16]]);
  dashed(BLACK, 4, [[px, py], [px, py + L + 24]]);
  dashed(BLACK, 4, Array.from({ length: 21 }, (_, i) => at(a - (i / 20) * 2 * a)).filter(([x]) => x > 24));
  line(BLACK, 5, [[px, py], [bx, by]]);
  line(RED, 4, Array.from({ length: 9 }, (_, i) => at((i / 8) * a, 74)));
  text("θ", px + 16, py + 108, 30, RED);
  arrow(BLUE, bx, by, -Math.sin(a) * G * Math.cos(a), -Math.cos(a) * G * Math.cos(a));
  arrow(RED, bx, by, 0, G);
  arrow(GREEN, bx, by, -Math.cos(a) * G * Math.sin(a), Math.sin(a) * G * Math.sin(a));
  ball(BLACK, bx, by, 17);
  text("mg", bx + 14, by + G - 8, 28, RED);
  text("T = 2π√(L/g)", 40, 394, 32, BLUE);

  // an elastic collision, before and after: 2·3 = 2·1 + 1·4, and 9 = 1 + 8 for the energy
  text("F = m·a", 356, 66, 46, RED);
  line(RED, 5, [[356, 82], [548, 82]]);
  const cart = (x, y, w, col, m) => {
    line(col, 6, [[x, y - 40], [x + w, y - 40], [x + w, y - 8], [x, y - 8]], true);
    ball(BLACK, x + 14, y - 5, 8);
    ball(BLACK, x + w - 14, y - 5, 8);
    text(m, x + w / 2 - 9, y - 14, 28, col);
  };
  for (const y of [198, 300]) line(BLACK, 5, [[344, y + 6], [692, y + 6]]);
  cart(356, 198, 84, BLUE, "2");
  cart(566, 198, 54, GREEN, "1");
  arrow(BLUE, 446, 174, 90, 0);
  cart(420, 300, 84, BLUE, "2");
  cart(552, 300, 54, GREEN, "1");
  arrow(BLUE, 508, 276, 32, 0);
  arrow(GREEN, 612, 276, 90, 0);
  text("2·3 = 2·1 + 1·4", 356, 356, 34, BLACK);
  text("Σp = const", 356, 396, 32, BLUE);

  // a throw: the same velocity across all the way, the one upwards that changes steadily
  const [x0, y0] = [740, 330],
    K = 0.52, // of the velocities, as arrows
    where = (t) => [x0 + 82 * t, y0 - (158 * t - 52 * t * t)];
  line(BLACK, 5, [[x0, 96], [x0, y0], [1006, y0]]);
  dashed(BLUE, 5, Array.from({ length: 31 }, (_, i) => where(i / 10)));
  for (const t of [0.25, 1.52, 2.6]) {
    const [x, y] = where(t),
      vy = -(158 - 104 * t) * K;
    arrow(GREEN, x, y, 82 * K, 0, 5);
    if (Math.abs(vy) > 1) arrow(RED, x, y, 0, vy, 5);
    ball(BLACK, x, y, 12);
  }
  text("a = -g", 748, 394, 34, RED);
  note(912, 24, "#ffe26a", 0.06, ["lab", "14:30"]);
  note(610, 22, "#9fd4ff", -0.05);
  note(908, 334, "#b6f0a0", -0.04);
}

function orbitsSheet(ctx) {
  const { line, dashed, arrow, ball, text, note } = markers(ctx);
  // an orbit and Kepler's second law: two sectors swept in the same time
  const [cx, cy, A, e] = [192, 172, 156, 0.55],
    B = A * Math.sqrt(1 - e * e),
    focus = [cx - A * e, cy],
    // where the planet is at a time, in turns from the nearest point
    planet = (turn) => {
      const M = turn * 2 * Math.PI;
      let E = M;
      for (let k = 0; k < 30; k++) E -= (E - e * Math.sin(E) - M) / (1 - e * Math.cos(E));
      return [cx - A * Math.cos(E), cy - B * Math.sin(E)];
    };
  for (const [from, col] of [[-0.05, "rgba(210,74,58,0.4)"], [0.45, "rgba(42,94,168,0.35)"]]) {
    ctx.fillStyle = col;
    ctx.beginPath();
    ctx.moveTo(...focus);
    for (let i = 0; i <= 20; i++) ctx.lineTo(...planet(from + (i / 20) * 0.1));
    ctx.fill();
  }
  line(BLACK, 5, Array.from({ length: 60 }, (_, i) => planet(i / 60)), true);
  ball("#e8a13a", ...focus, 19);
  const [qx, qy] = planet(0.2),
    [nx, ny] = planet(0.201),
    n = Math.hypot(nx - qx, ny - qy);
  arrow(GREEN, qx, qy, ((nx - qx) / n) * 84, ((ny - qy) / n) * 84);
  ball(BLUE, qx, qy, 14);
  text("v", qx + 70, qy - 20, 30, GREEN);
  text("T² ∝ a³", 40, 352, 40, RED);
  text("72 km/h = 20 m/s", 40, 396, 28, BLACK);

  // a measure: points with their errors and the line through them
  const [ox, oy] = [410, 292];
  line(BLACK, 5, [[ox, 60], [ox, oy], [688, oy]]);
  for (let k = 1; k < 5; k++) line(BLACK, 4, [[ox - 8, oy - k * 46], [ox + 8, oy - k * 46]]);
  line(RED, 5, [[ox, oy], [ox + 262, oy - 214]]);
  [[44, 4], [92, -7], [138, 6], [186, -3], [234, 5]].forEach(([x, off], i) => {
    const y = oy - (x * 214) / 262 + off,
      err = 15 + i * 2;
    line(BLUE, 4, [[ox + x, y - err], [ox + x, y + err]]);
    ball(BLUE, ox + x, y, 8);
  });
  text("s", ox - 34, 84, 32, BLACK);
  text("t²", 654, 328, 32, BLACK);
  text("g = 9.81 ± 0.04", 396, 384, 34, BLUE);

  // a beam of ions, the laser that breaks them, the two pieces that land apart
  line(BLUE, 6, [[730, 176], [830, 176]]);
  arrow(BLUE, 730, 176, 78, 0);
  line(RED, 6, Array.from({ length: 9 }, (_, i) => [836 + (i & 1 ? 9 : -9), 62 + i * 13]));
  arrow(RED, 836, 152, 0, 20);
  dashed(GREEN, 5, [[842, 176], [976, 112]]);
  dashed(GREEN, 5, [[842, 176], [976, 240]]);
  line(BLACK, 9, [[986, 76], [986, 276]]);
  ball(GREEN, 974, 112, 10);
  ball(GREEN, 974, 240, 10);
  text("I₂⁻", 742, 150, 32, BLUE);
  text("hν", 858, 88, 32, RED);
  text("w =", 736, 366, 34, BLACK);
  text("u + v", 836, 344, 32, BLACK);
  line(BLACK, 5, [[812, 356], [976, 356]]);
  text("1 + uv/c²", 812, 392, 30, BLACK);
  note(594, 196, "#ffe26a", 0.05);
  note(296, 288, "#ff9fb2", -0.05);
}

/** A whiteboard of the physics rooms, w × h: sheet 0 or 1. */
export function drawPhysicsWhiteboard(ctx, w, h, sheet = 0) {
  ctx.save();
  ctx.scale(w / 1024, h / 420);
  ctx.fillStyle = "#f6f8f8";
  ctx.fillRect(0, 0, 1024, 420);
  // what the eraser left of other lessons
  const r = rand(sheet ? 88 : 271);
  ctx.strokeStyle = "rgba(150,168,182,0.13)";
  for (const [x, y] of sheet ? [[440, 60], [740, 290], [60, 330]] : [[230, 60], [720, 40], [420, 230]]) {
    for (let k = 0; k < 9; k++) {
      ctx.lineWidth = 6 + r() * 9;
      ctx.beginPath();
      ctx.moveTo(x + r() * 60, y + k * 9);
      ctx.quadraticCurveTo(x + 110, y + k * 9 - 16, x + 170 + r() * 80, y + k * 9 + r() * 10);
      ctx.stroke();
    }
  }
  ctx.lineJoin = "round";
  (sheet ? orbitsSheet : mechanicsSheet)(ctx);
  ctx.restore();
}
