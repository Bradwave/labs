// Epicycle Lab · formats.js
// Numbers in and out: coordinate systems, arrays to paste into code or Desmos, and the JSON file, which is DrawXY's
// (so its old exports open here, and the other way round). Pure, no DOM. Always a decimal point: this is code.

// "centre": origin at the centre of the sheet, y up. "corner": origin at the top left, y down, as on a canvas.
export function toOutput(pts, origin, sheet) {
  return origin === "corner" ? pts.map((p) => ({ x: p.x + sheet.w / 2, y: sheet.h / 2 - p.y })) : pts;
}
export function fromOutput(pts, origin, sheet) {
  return origin === "corner" ? pts.map((p) => ({ x: p.x - sheet.w / 2, y: sheet.h / 2 - p.y })) : pts;
}

const round = (v, d) => String(+v.toFixed(d) || 0); // "|| 0": never "-0"
export const array = (values, d) => `[${values.map((v) => round(v, d)).join(", ")}]`;
export const constant = (name, text) => `const ${name} = ${text};`;
export const pairs = (pts, d) => `[${pts.map((p) => `(${round(p.x, d)}, ${round(p.y, d)})`).join(", ")}]`;

// "[1, 2]" or "const x = [1, 2];" → numbers, or null
export function parseArray(text) {
  const s = String(text)
    .trim()
    .replace(/^(?:const|let|var)?\s*\w+\s*=\s*/, "")
    .replace(/;\s*$/, "");
  try {
    const a = JSON.parse(s);
    return Array.isArray(a) && a.every((v) => typeof v === "number" && Number.isFinite(v)) ? a : null;
  } catch (e) {
    return null;
  }
}
// two arrays of the same length (2 points or more) → points, or null
export function parsePoints(xText, yText) {
  const x = parseArray(xText),
    y = parseArray(yText);
  return x && y && x.length === y.length && x.length > 1 ? x.map((v, i) => ({ x: v, y: y[i] })) : null;
}

export function toFile(curves, sheet) {
  return {
    app: "epicycle-lab",
    state: { width: sheet.w, height: sheet.h },
    curves: curves.map((c) => ({ points: toOutput(c.points, "corner", sheet).map((p) => ({ x: +p.x.toFixed(3), y: +p.y.toFixed(3) })), brushSize: c.size })),
  };
}
const inRange = (v, lo, hi, or) => (Number.isFinite(+v) && +v >= lo && +v <= hi ? +v : or);
// → { sheet, curves }; throws if there is no curve to read
export function fromFile(data) {
  const st = data?.state || {};
  const sheet = { w: inRange(st.width, 50, 5000, 600), h: inRange(st.height, 50, 5000, 600) };
  const curves = (Array.isArray(data?.curves) ? data.curves : [])
    .map((c) => ({
      points: fromOutput(
        (Array.isArray(c?.points) ? c.points : []).filter((p) => Number.isFinite(p?.x) && Number.isFinite(p?.y)).map((p) => ({ x: p.x, y: p.y })),
        "corner",
        sheet,
      ),
      size: inRange(c?.brushSize, 1, 20, 3),
    }))
    .filter((c) => c.points.length > 1);
  if (!curves.length) throw new Error("no curves");
  return { sheet, curves };
}

// ---------- links ----------
// Whole numbers as text for a URL: 5 bits a character, the sixth says that the number goes on; the sign is the last bit.
const ABC = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";
export function packInts(list) {
  let s = "";
  for (const v of list) {
    let u = v < 0 ? -2 * v - 1 : 2 * v;
    do {
      s += ABC[(u % 32) + (u >= 32 ? 32 : 0)];
      u = Math.floor(u / 32);
    } while (u);
  }
  return s;
}
export function unpackInts(text) {
  const out = [];
  let u = 0,
    m = 1;
  for (const ch of text) {
    const d = ABC.indexOf(ch);
    if (d < 0 || m > 2 ** 40) return null;
    u += (d % 32) * m;
    if (d >= 32) m *= 32;
    else {
      out.push(u % 2 ? -(u + 1) / 2 : u / 2);
      u = 0;
      m = 1;
    }
  }
  return m === 1 ? out : null;
}
// a stroke to half a unit, each point as a step from the one before
const HALF = 2;
export function packPoints(pts) {
  let px = 0,
    py = 0;
  return packInts(
    pts.flatMap((p) => {
      const x = Math.round(p.x * HALF),
        y = Math.round(p.y * HALF),
        d = [x - px, y - py];
      px = x;
      py = y;
      return d;
    }),
  );
}
export function unpackPoints(text) {
  const v = unpackInts(text);
  if (!v || v.length < 4 || v.length % 2 || v.length > 40000) return null;
  const out = [];
  let x = 0,
    y = 0;
  for (let i = 0; i < v.length; i += 2) {
    x += v[i];
    y += v[i + 1];
    if (Math.abs(x) > 1e6 || Math.abs(y) > 1e6) return null;
    out.push({ x: x / HALF, y: y / HALF });
  }
  return out;
}
// A QR code holds little: there the stroke travels as its first coefficients (order 0, 1, −1, 2, …), as many as fit
const QUARTER = 4;
const orderAt = (i) => (i % 2 ? (i + 1) / 2 : -i / 2 || 0);
export function packCoeffs(coeffs, room) {
  let s = "",
    end = 0;
  for (const [i, c] of coeffs.entries()) {
    if (c.n !== orderAt(i)) break; // the last one of an even number of points
    const next = packInts([Math.round(c.re * QUARTER), Math.round(c.im * QUARTER)]);
    if (s.length + next.length > room) break;
    s += next;
    if (i < 2 || next !== "AA") end = s.length;
  }
  return s.slice(0, end); // without the zeros at the end
}
export function unpackCoeffs(text) {
  const v = unpackInts(text);
  if (!v || v.length < 4 || v.length % 2 || v.length > 2000 || v.some((q) => Math.abs(q) > 1e6)) return null;
  return Array.from({ length: v.length / 2 }, (_, i) => ({ n: orderAt(i), re: v[2 * i] / QUARTER, im: v[2 * i + 1] / QUARTER }));
}

// ---------- p5.js ----------
export const p5Sketch = (v, R, phi, sheet) => `// Epicycle Lab, labs.matephis.com/epicycle-lab
const v = ${v};
const R = ${R};
const phi = ${phi};
let t = 0;
let trail = [];

function setup() {
  createCanvas(${sheet.w}, ${sheet.h});
}

function draw() {
  background(255);
  translate(width / 2, height / 2);
  scale(1, -1); // y up
  noFill();
  let x = 0;
  let y = 0;
  for (let i = 0; i < v.length; i++) {
    const x0 = x;
    const y0 = y;
    x += R[i] * cos(v[i] * t + phi[i]);
    y += R[i] * sin(v[i] * t + phi[i]);
    if (v[i] === 0) continue; // the centre of the drawing does not turn
    stroke(18, 87, 196, 90);
    circle(x0, y0, 2 * R[i]);
    line(x0, y0, x, y);
  }
  trail.push([x, y]);
  stroke(200, 30, 91);
  strokeWeight(3);
  for (let i = 1; i < trail.length; i++) line(trail[i - 1][0], trail[i - 1][1], trail[i][0], trail[i][1]);
  strokeWeight(1);
  t += TWO_PI / 900;
  if (t >= TWO_PI) {
    t = 0;
    trail = [];
  }
}
`;
