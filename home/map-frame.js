// Labs · home/map-frame.js
// The frame around the map of the labs (home/map.js), its tray and what lies on it, in pixel art: mitred wood with its
// grain, metal for the whiteboard, or the case of a smart board. Only numbers in and out, no page. The light comes from
// the top left.
import { random } from "./map-art.js";

const INK = [20, 32, 43];
const DUST = [240, 246, 242];
// how much lighter or darker than its colour, from the lit edge to the one in shadow; metal shines more than wood
const WOOD = { hi: 1.24, light: 1.09, mid: 1, low: 0.82, dark: 0.55, shelf: 1.15 };
const METAL = { hi: 1.5, light: 1.2, mid: 1.05, low: 0.8, dark: 0.52, shelf: 1.32 };
// chalks, eraser and dust in the dark; the frame has a colour of its own for the night
const NIGHT = [0.62, 0.63, 0.67];
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];

const toward = (a, b, k) => a.map((v, i) => v + (b[i] - v) * k);

/** RGBA pixels, w × h, and how to put colours on them, one over the other; night takes some light from them. */
function sheet(w, h, night) {
  const px = new Uint8ClampedArray(w * h * 4);
  const dot = (x, y, c, a = 1) => {
    if (x < 0 || y < 0 || x >= w || y >= h) return;
    const i = (y * w + x) * 4,
      under = px[i + 3] / 255,
      out = a + under * (1 - a);
    for (let k = 0; k < 3; k++) px[i + k] = (c[k] * (night ? NIGHT[k] : 1) * a + px[i + k] * under * (1 - a)) / out;
    px[i + 3] = out * 255;
  };
  const row = (x, y, len, c, a) => {
    for (let k = 0; k < len; k++) dot(x + k, y, c, a);
  };
  const block = (x, y, bw, bh, c, a) => {
    for (let k = 0; k < bh; k++) row(x, y + k, bw, c, a);
  };
  return { px, dot, row, block };
}
const dither = (x, y, k) => (BAYER[(y & 3) * 4 + (x & 3)] + 0.5) / 16 < k;
// the tones of a frame; night takes from every colour, so what it takes is given back to these
const tones = (of, base, night) => Object.fromEntries(Object.entries(of).map(([k, by]) => [k, base.map((v, i) => Math.min(255, v * by) / (night ? NIGHT[i] : 1))]));

/**
 * Generator version of drawFrame() that yields periodically so animations stay smooth.
 */
export function* drawFrameSlices({ w, h, rim, tray, base, white, night, inks, x0, x1 }) {
  const { px, dot, row, block } = sheet(w, h, night),
    r = random(white ? 9 : 5),
    m = tones(white ? METAL : WOOD, base, night);
  m.screw = white ? m.low : toward(m.hi, [255, 206, 84], 0.55);

  // The grain: long streaks along a plank, a tone above or below it. Brushed metal has shorter and paler ones.
  const grain = (len, rows) => {
    const g = new Int8Array(len * rows);
    for (let q = 0; q < rows; q++) {
      for (let k = Math.floor(r() * 30); k < len; ) {
        const run = Math.round((white ? 8 : 14) + r() * (white ? 26 : 60)),
          tone = r() < 0.42 ? -1 : r() < 0.35 ? 1 : 0;
        for (let j = 0; j < run && k + j < len; j++) g[q * len + k + j] = tone;
        k += run + Math.round(r() * (white ? 40 : 26));
      }
    }
    return g;
  };
  const STREAK = white ? 0.3 : 0.5;
  const plank = (tone, g) => (g ? toward(tone, g < 0 ? m.low : m.hi, STREAK * (g < 0 ? 1 : 0.6)) : tone);

  // ── the shadow on the board, deeper under the top and the left side ── and the corners a little darker
  const shade = (d, deep) => (d < deep * 0.4 ? 0.42 : d < deep * 0.7 ? 0.28 : d < deep ? 0.15 : 0);
  for (let y = rim; y < tray; y++) {
    for (let x = rim; x < w - rim; x++) {
      const a = Math.max(shade(y - rim, 7), shade(x - rim, 5), shade(w - rim - 1 - x, 2)) * (white ? 0.5 : 1);
      if (a) dot(x, y, INK, a);
      const u = Math.abs((x / w) * 2 - 1),
        v = Math.abs((y / tray) * 2 - 1),
        far = u * u * u * u + v * v * v * v;
      if (dither(x, y, (far - 0.55) * 0.75)) dot(x, y, INK, white ? 0.05 : 0.11);
    }
    if ((y & 31) === 31) yield;
  }
  // the dust that gathers at the foot of a blackboard
  if (!white) {
    for (let x = rim; x < w - rim; x++) {
      const pile = 1.2 + Math.sin(x / 23) * 0.8 + Math.sin(x / 9 + 2) * 0.6 + r() * 1.6;
      for (let q = 0; q < pile; q++) dot(x, tray - 1 - q, DUST, 0.34 - q * 0.08);
    }
  }

  // ── the frame ── its profile from the outer edge in: a lit bevel, the flat, a step down to the board
  const sides = [grain(w, rim), grain(h, rim), grain(h, rim)];
  for (let y = 0; y < tray; y++) {
    for (let x = 0; x < w; x++) {
      const right = w - 1 - x,
        d = Math.min(x, right, y);
      if (d >= rim) {
        x = w - rim - 1; // over the board
        continue;
      }
      const top = d === y,
        g = top ? sides[0][d * w + x] : sides[x < right ? 1 : 2][d * h + y],
        lit = top || x < right; // the right side has its light on the inside
      let c;
      if (d === 0 || d === rim - 1) c = INK;
      else if (d === 1) c = lit ? m.hi : m.low;
      else if (d === rim - 2) c = lit ? m.dark : m.light;
      else if (d === rim - 3 && rim > 5) c = plank(lit ? m.low : m.mid, 0);
      else c = plank(top ? m.light : m.mid, g);
      // the mitre, where two sides meet
      if (d && d < rim - 1 && y === Math.min(x, right)) c = m.dark;
      dot(x, y, c);
    }
    if ((y & 63) === 63) yield;
  }
  // two screws at every corner of the top
  if (rim > 6) {
    const mid = (rim - 1) >> 1;
    for (const [x, y] of [[rim * 2 + 1, mid], [mid, rim * 2 + 1]]) {
      for (const X of [x, w - 1 - x]) {
        block(X - 1, y - 2, 3, 5, m.dark);
        block(X - 2, y - 1, 5, 3, m.dark);
        block(X - 1, y - 1, 3, 3, m.screw);
        dot(X - 1, y - 1, m.hi);
        for (const k of [-1, 0, 1]) dot(X + k, y - k, m.dark); // the slot
      }
    }
  }

  // ── the tray ── the rail under the board, the shelf seen from above, its front
  const deep = Math.max(8, Math.round((h - tray) * 0.31)),
    rail = tray + 6,
    lip = rail + deep,
    front = h - lip,
    boards = grain(w, h - tray);
  row(0, tray, w, INK);
  for (let y = tray + 1; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const g = boards[(y - tray) * w + x],
        up = h - 1 - y;
      let c;
      if (y < rail) c = y === tray + 1 ? m.hi : y === rail - 1 ? m.dark : plank(y === rail - 2 ? m.low : m.mid, g);
      else if (y < lip) {
        c = plank(m.shelf, g);
        if (y - rail < 2 || (y - rail === 2 && dither(x, y, 0.5))) c = toward(c, m.dark, 0.38); // in the shadow of the rail
      } else if (y === lip) c = m.hi;
      else if (y === lip + 1 && front > 6) c = m.light;
      else c = plank(up < 3 ? m.low : toward(m.mid, m.low, 0.3), up < 3 ? 0 : g);
      if (up === 0) c = INK;
      else if (up === 1) c = m.dark;
      if (x === 0 || x === w - 1) c = INK;
      else if (x === 1 && y >= rail) c = m.hi;
      else if (x === w - 2 && y >= rail) c = m.dark;
      dot(x, y, c);
    }
    if ((y & 31) === 31) yield;
  }

  // ── what lies on it ──
  const floor = lip - 2; // the row the things stand on
  const cast = (x, len) => {
    for (let q = 0; q < 2; q++) for (let k = 0; k < len; k++) if (q === 0 || dither(x + k, floor + q, 0.6)) dot(x + k + 2, floor + 1 + q, m.dark, 0.55);
  };
  const smudge = (x, len, c, k) => {
    for (let y = rail + 1; y < lip; y++)
      for (let X = x; X < x + len; X++) {
        const u = Math.abs(((X - x) / len) * 2 - 1),
          v = Math.abs((y - rail - 4.5) / 4.5);
        if (r() < (1 - u * u - v * v * 0.6) * k) dot(X, y, c, 0.35 + r() * 0.4);
      }
  };
  /** A piece of chalk on its side: a cylinder, its flat end on the left, the worn one on the right. */
  const chalk = (x, len, c) => {
    const y = floor - 7,
      pale = toward(c, [255, 255, 255], 0.7),
      tones = [pale, toward(c, [255, 255, 255], 0.3), c, toward(c, INK, 0.12), toward(c, INK, 0.26), toward(c, INK, 0.44)],
      worn = [3, 1, 0, 0, 0, 1]; // how much of each row is gone
    cast(x + 2, len - 1);
    row(x + 2, y, len - 5, INK);
    row(x + 2, y + 7, len - 4, INK);
    for (let q = 0; q < 6; q++) {
      const from = q === 0 || q === 5 ? 1 : 0,
        to = len - 1 - worn[q];
      dot(x + from, y + 1 + q, INK);
      row(x + from + 1, y + 1 + q, to - from - 1, tones[q]);
      dot(x + to, y + 1 + q, INK);
      if (worn[q] > 1) dot(x + to + 1, y + 1 + q, INK);
      // the flat end, a disc seen from the side, and the edge of the worn one
      if (from) dot(x + 2, y + 1 + q, tones[3]);
      else row(x + 1, y + 1 + q, 2, toward(c, INK, 0.2));
      if (q > 0 && q < 5) dot(x + 3, y + 1 + q, pale);
      if (q > 1) dot(x + to - 1, y + 1 + q, tones[Math.min(5, q + 1)]);
    }
    for (let k = 0; k < len / 6; k++) row(x + 5 + Math.floor(r() * (len - 10)), y + 2 + Math.floor(r() * 3), 1 + Math.floor(r() * 2), toward(c, INK, 0.2)); // chipped
  };
  const marker = (x, len, c) => {
    const y = floor - 6,
      cap = Math.round(len * 0.36),
      body = [[250, 252, 253], [232, 237, 241], [206, 214, 221], [160, 171, 182], [132, 144, 156]];
    cast(x + 1, len);
    row(x + 1, y, len - 2, INK);
    row(x + 1, y + 6, len - 2, INK);
    for (let q = 0; q < 5; q++) {
      dot(x, y + 1 + q, INK);
      dot(x + len - 1, y + 1 + q, INK);
      row(x + 1, y + 1 + q, len - 2, body[q]);
      row(x + 1, y + 1 + q, cap, [toward(c, [255, 255, 255], 0.5), toward(c, [255, 255, 255], 0.14), c, toward(c, INK, 0.25), toward(c, INK, 0.45)][q]);
      row(x + len - 4, y + 1 + q, 2, q < 3 ? c : toward(c, INK, 0.35)); // the ring that says the colour from behind
      dot(x + cap + 1, y + 1 + q, toward(body[q], INK, 0.4));
    }
    row(x + 2, y + 2, cap - 3, toward(c, INK, 0.5)); // the clip
    row(x + cap + 5, y + 3, Math.max(0, len - cap - 13), toward(c, body[2], 0.35)); // its label
  };
  /** The eraser, felt down: a handle with rounded edges on layers of felt, stained by what it has wiped. */
  const eraser = (x, len) => {
    const tall = 15,
      y = floor - tall + 1,
      grip = white ? { hi: [120, 150, 190], mid: [74, 104, 148], low: [48, 70, 106] } : { hi: [205, 146, 92], mid: [168, 108, 62], low: [122, 74, 42] },
      felt = white ? [[214, 220, 226], [178, 187, 196]] : [[92, 104, 116], [68, 79, 91]];
    cast(x + 1, len);
    block(x + 3, y, len - 6, 1, INK);
    block(x + 1, y + 1, len - 2, 6, INK);
    row(x + 3, y + 1, len - 6, grip.hi);
    block(x + 2, y + 2, len - 4, 4, grip.mid);
    row(x + 2, y + 2, len - 6, toward(grip.mid, grip.hi, 0.6));
    row(x + 2, y + 5, len - 4, grip.low);
    block(x + len - 3, y + 2, 1, 4, grip.low);
    for (let k = 0; k < 4; k++) row(x + 4 + Math.floor(r() * len * 0.5), y + 3 + (k & 1), 3 + Math.floor(r() * len * 0.3), toward(grip.mid, grip.low, 0.4));
    // the groove for the fingers
    row(x + 6, y + 4, len - 12, grip.low);
    row(x + 6, y + 5, len - 12, toward(grip.low, grip.hi, 0.45));
    block(x, y + 7, len, tall - 7, INK);
    for (let q = 0; q < tall - 9; q++) {
      for (let k = 1; k < len - 1; k++) {
        const layer = Math.floor((k - 1) / 4) & 1;
        let c = felt[layer];
        if ((k - 1) % 4 === 3) c = toward(c, INK, 0.35);
        if (q === 0) c = toward(c, INK, 0.3);
        dot(x + k, y + 8 + q, c);
        // dust, thicker towards the edge that touches the board
        if (r() < (q / (tall - 9)) * 0.85) dot(x + k, y + 8 + q, k > len * 0.55 && k < len * 0.8 ? inks[1] : k > len * 0.2 && k < len * 0.36 ? inks[2] : white ? inks[0] : DUST, white ? 0.3 : 0.55);
      }
    }
  };

  const room = x1 - x0,
    big = room > 260,
    stick = white ? marker : chalk,
    sizes = white ? [32, 32, 32] : big ? [34, 21, 28] : [25, 16, 20];
  // from the left: the eraser, then the chalks towards the button
  let x = x0 + (big ? 10 : 2);
  if (!white) smudge(x - 10, 60, DUST, 0.5);
  if (room > 60) eraser(x, 36);
  x += 36 + (big ? 26 : 9);
  for (let k = 0; k < 3; k++) {
    if (x + sizes[k] > x1 - 4) break;
    if (!white) smudge(x - 8, sizes[k] + 14, inks[k], 0.3);
    stick(x, sizes[k], inks[k]);
    x += sizes[k] + (big ? 9 : 4);
  }
  // a wide board has an end of chalk forgotten along the way, and the crumbs of a broken one
  if (big && !white) {
    const at = x0 + Math.round(room * 0.7);
    smudge(at - 16, 58, DUST, 0.42);
    chalk(at, 13, inks[0]);
    for (const [dx, dy] of [[17, 0], [20, -1], [22, 1], [28, 0]]) {
      dot(at + dx, floor + dy, inks[0]);
      dot(at + dx + 1, floor + dy, toward(inks[0], INK, 0.2));
      dot(at + dx, floor + dy + 1, m.dark, 0.6);
    }
  }
  return px;
}

export function drawFrame(opts) {
  const g = drawFrameSlices(opts);
  for (let r = g.next(); ; r = g.next()) if (r.done) return r.value;
}

const CASE = { hi: 2.1, light: 1.35, mid: 1, low: 0.78, dark: 0.42, shelf: 1.18 };

/**
 * Generator version of drawCase() that yields periodically so animations stay smooth.
 */
export function* drawCaseSlices({ w, h, rim, tray, base, night, inks, x0, x1 }) {
  const { px, dot, row, block } = sheet(w, h, night),
    m = tones(CASE, base, night),
    // what shines is not dimmed by the night
    [CYAN, LIME] = [[90, 214, 255], [182, 255, 92]].map((c) => tones({ c: 1 }, c, night).c);

  // two reflections across the glass, and the dark line where it meets the case
  const lean = Math.min(w, tray) * 0.9;
  for (let y = rim; y < tray; y++) {
    for (let x = rim; x < w - rim; x++) {
      const d = x + y - rim * 2,
        glare = (d > lean * 0.34 && d < lean * 0.62) || (d > lean * 0.68 && d < lean * 0.74);
      if (glare && dither(x, y, 0.5 * (1 - d / lean))) dot(x, y, [220, 235, 255], 0.055);
      if (y === rim || x === rim || x === w - rim - 1 || y === tray - 1) dot(x, y, INK, 0.45);
    }
    if ((y & 31) === 31) yield;
  }

  const round = rim > 6 ? 4 : 3, // the corners at the top
    cut = (x, y) => {
      const a = round - Math.min(x, w - 1 - x),
        b = round - y;
      return a > 0 && b > 0 && a * a + b * b > round * round;
    };
  for (let y = 0; y < tray; y++) {
    for (let x = 0; x < w; x++) {
      const right = w - 1 - x,
        d = Math.min(x, right, y);
      if (d >= rim) {
        x = w - rim - 1; // over the screen
        continue;
      }
      const lit = d === y || x < right;
      dot(x, y, d === 0 || cut(x, y) || d === rim - 1 ? INK : d === 1 ? (lit ? m.hi : m.low) : d === rim - 2 ? m.dark : dither(x, y, 0.3) && d < rim / 2 ? m.light : m.mid);
    }
    if ((y & 63) === 63) yield;
  }
  // the camera
  const cx = w >> 1,
    cy = rim >> 1;
  if (rim > 4) {
    block(cx - 5, cy - 1, 11, 3, m.dark);
    block(cx - 1, cy - 1, 3, 3, INK);
    dot(cx, cy, CYAN);
    dot(cx - 1, cy - 1, m.hi);
    dot(cx + 4, cy, LIME);
  }

  // ── the chin ──
  const foot = h - tray;
  for (let y = tray; y < h; y++) {
    const q = y - tray,
      up = h - 1 - y,
      k = q / foot;
    for (let x = 0; x < w; x++) {
      let c = dither(x, y, 0.75 - k * 1.2) ? m.shelf : dither(x, y, (k - 0.55) * 1.6) ? m.low : m.mid;
      if (q === 0 || up === 0 || x === 0 || x === w - 1) c = INK;
      else if (q === 1) c = m.hi;
      else if (up === 1 || x === w - 2) c = m.dark;
      else if (x === 1) c = m.light;
      dot(x, y, c);
    }
    if ((y & 31) === 31) yield;
  }

  // the pens, in a slot
  const room = x1 - x0,
    big = room > 260,
    len = big ? 44 : 30,
    gap = big ? 8 : 5,
    fit = Math.min(3, Math.floor((room - gap) / (len + gap))),
    high = 13,
    top = tray + Math.max(4, Math.min(8, (foot - high) >> 1)),
    slot = fit * (len + gap) + gap;
  if (fit > 0) {
    block(x0, top, slot, high, INK);
    block(x0 + 1, top + 1, slot - 2, high - 2, m.dark);
    row(x0 + 1, top + 1, slot - 2, INK);
    row(x0 + 1, top + 2, slot - 2, INK, 0.5);
    row(x0, top + high, slot, m.hi, 0.7); // its lower lip
  }
  for (let p = 0; p < fit; p++) {
    const x = x0 + gap + p * (len + gap),
      y = top + 3,
      c = inks[p],
      tones5 = [[150, 162, 184], [96, 107, 128], [66, 75, 94], [46, 53, 69]];
    // the tip, a cone; the ring of its colour; the body, with a button; the end
    for (let q = 0; q < 6; q++) {
      const near = Math.abs(q - 2.5) - 0.5, // 0, 1, 2 rows from the middle
        from = near * 2;
      row(x + from, y + q, 6 - from, near === 2 ? INK : toward(c, INK, q > 2 ? 0.35 : 0.05));
      if (near === 0) dot(x, y + q, INK);
    }
    row(x + 6, y - 1, len - 8, INK);
    row(x + 6, y + 6, len - 8, INK);
    for (let q = 0; q < 6; q++) {
      row(x + 6, y + q, len - 7, tones5[[0, 1, 1, 2, 2, 3][q]]);
      row(x + 8, y + q, 3, q < 3 ? tones({ c: 1 }, c, night).c : toward(c, INK, 0.25));
      dot(x + len - 1, y + q, INK);
      row(x + len - 5, y + q, 1, INK, 0.5);
    }
    row(x + 15, y + 2, big ? 9 : 5, INK);
    row(x + 15, y + 3, big ? 9 : 5, tones5[0], 0.6);
  }

  // the light and the sockets, near the button
  let end = x1 - 4;
  const mid = top + (high >> 1),
    from = x0 + slot + 12;
  if (end - 5 > from) {
    block(end - 5, mid - 2, 5, 5, INK);
    block(end - 4, mid - 1, 3, 3, LIME);
    dot(end - 4, mid - 1, [255, 255, 255]);
    end -= 14;
  }
  for (const wide of big ? [15, 9, 9] : []) {
    block(end - wide, mid - 3, wide, 7, INK);
    row(end - wide, mid + 4, wide, m.light);
    row(end - wide + 2, mid + 1, wide - 4, m.hi);
    end -= wide + 5;
  }
  // the speaker, as long as there is room for, up to a third of the board
  end -= 8;
  const holes = Math.min(Math.floor((end - from) / 3), Math.floor(w / 9)),
    start = Math.round(big ? Math.max(from, Math.min(cx - holes * 1.5, end - holes * 3)) : end - holes * 3);
  if (holes > 6) {
    for (let q = 0; q < 4; q++) {
      for (let k = q & 1 ? 1 : 0; k < holes; k++) {
        const x = start + k * 3 - (q & 1 ? 1 : 0),
          y = mid - 4 + q * 3;
        dot(x, y, INK);
        dot(x, y + 1, m.hi, 0.55);
      }
    }
  }
  return px;
}

export function drawCase(opts) {
  const g = drawCaseSlices(opts);
  for (let r = g.next(); ; r = g.next()) if (r.done) return r.value;
}
