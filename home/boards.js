// Labs · home/boards.js
// What is written on the maths blackboard, crowded after a long lecture: formulas, a proof, figures, half-erased work.
// It draws into a 2D canvas context. The smart boards of the XR studios are in home/smartboard.js.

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
