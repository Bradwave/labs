// lab-kit · kit/dither.js
// Ordered dither in the lab's own colours, for the two moments a view changes state (DESIGN.md §4): a printed picture of
// another view, and one view turning into another. No dependencies; loaded by stage.js.
const BAYER = [0, 32, 8, 40, 2, 34, 10, 42, 48, 16, 56, 24, 50, 18, 58, 26, 12, 44, 4, 36, 14, 46, 6, 38, 60, 28, 52, 20, 62, 30, 54, 22, 3, 35, 11, 43, 1, 33, 9, 41, 51, 19, 59, 27, 49, 17, 57, 25, 15, 47, 7, 39, 13, 45, 5, 37, 63, 31, 55, 23, 61, 29, 53, 21];
const bayer = (x, y) => (BAYER[(y & 7) * 8 + (x & 7)] + 0.5) / 64;

let probe = null;
const rgb = (name) => {
  probe ??= document.createElement("canvas").getContext("2d", { willReadFrequently: true });
  probe.canvas.width = 1;
  probe.fillStyle = getComputedStyle(document.documentElement).getPropertyValue(name).trim() || "#000";
  probe.fillRect(0, 0, 1, 1);
  return [...probe.getImageData(0, 0, 1, 1).data.slice(0, 3)];
};
const mix = (a, b, k) => a.map((v, i) => Math.round(v * k + b[i] * (1 - k)));
const light = ([r, g, b]) => 0.3 * r + 0.59 * g + 0.11 * b;
function themeInks() {
  const ink = rgb("--ink"),
    surface = rgb("--surface"),
    bg = rgb("--bg"),
    dark = light(ink) > light(surface);
  // the page's colour, brought half way to the ink where the theme makes it too dark to be seen
  const page = dark ? mix(bg, ink, 0.55) : bg;
  return { ink, surface, page, accent: rgb("--accent"), tile: rgb("--tile2"), paper: mix(bg, surface, dark ? 0.4 : 0.18) };
}

// the picture in the five colours of the theme, plus those its own lines are drawn with (own): each dot takes the nearest
// one, after the pattern has pushed it a little. A dot that has a colour never becomes ink, or a coloured line would turn
// black, or white in the dark. force makes thin lines hold: it moves every colour away from the paper
export function ditherPrint(to, src, force = 1, own = []) {
  const w = to.clientWidth,
    h = to.clientHeight;
  if (!w || !h) return;
  to.width = w;
  to.height = h;
  const x = to.getContext("2d", { willReadFrequently: true });
  x.imageSmoothingQuality = "high";
  x.drawImage(src, 0, 0, w, h);
  const im = x.getImageData(0, 0, w, h),
    d = im.data,
    { ink, surface, page, accent, tile, paper } = themeInks(),
    all = [paper, ink, ...(own.length ? own.map(rgb) : [page, accent, tile])],
    chroma = (c) => Math.max(...c) - Math.min(...c);
  for (let i = 0, p = 0; p < w * h; p++, i += 4) {
    const k = (d[i + 3] / 255) * force,
      push = (bayer(p % w, (p / w) | 0) - 0.5) * 90;
    const [r, g, b] = [0, 1, 2].map((n) => Math.max(0, Math.min(255, surface[n] + (d[i + n] - surface[n]) * k)) + push);
    const tint = own.length && chroma([d[i], d[i + 1], d[i + 2]]) * k > 60;
    let best = Infinity,
      c;
    for (const q of all) {
      if (tint && q === ink) continue;
      const e = (q[0] - r) ** 2 * 0.3 + (q[1] - g) ** 2 * 0.59 + (q[2] - b) ** 2 * 0.2;
      if (e < best) (best = e), (c = q);
    }
    d[i] = c[0];
    d[i + 1] = c[1];
    d[i + 2] = c[2];
    d[i + 3] = 255;
  }
  x.putImageData(im, 0, 0);
}

// the old view breaks up into dots, from the picture you pressed outwards, and leaves the new one. The front of the wave
// is in the colour of the page
export function ditherAway(host, old, tall, [ox, oy], { cell = 5, time = 560, front = 0.16 } = {}) {
  host.querySelector(".dissolve")?.remove();
  const w = host.clientWidth,
    h = tall,
    mw = Math.ceil(w / cell),
    mh = Math.ceil(h / cell),
    c = document.createElement("canvas"),
    m = document.createElement("canvas"),
    { page } = themeInks();
  c.className = "dissolve";
  c.style.height = `${h}px`;
  c.width = old.width;
  c.height = old.height;
  m.width = mw;
  m.height = mh;
  const x = c.getContext("2d"),
    y = m.getContext("2d"),
    im = y.createImageData(mw, mh),
    d = im.data,
    when = new Float32Array(mw * mh),
    far = Math.hypot(Math.max(ox, 1 - ox) * w, Math.max(oy, 1 - oy) * h);
  for (let j = 0, i = 0; j < mh; j++) for (let k = 0; k < mw; k++, i++) when[i] = (1 - front) * (0.62 * (Math.hypot(k * cell - ox * w, j * cell - oy * h) / far) + 0.38 * bayer(k, j));
  x.drawImage(old, 0, 0);
  x.imageSmoothingEnabled = false;
  host.append(c);
  const t0 = performance.now(),
    lay = (from, to) => {
      for (let i = 0; i < when.length; i++) {
        d[i * 4] = page[0];
        d[i * 4 + 1] = page[1];
        d[i * 4 + 2] = page[2];
        d[i * 4 + 3] = when[i] <= from && when[i] > to ? 255 : 0;
      }
      y.putImageData(im, 0, 0);
      x.drawImage(m, 0, 0, (mw * cell * c.width) / w, (mh * cell * c.height) / h);
    };
  (function step(now) {
    const p = Math.max(0, (now - t0) / time);
    if (p >= 1 || !c.isConnected) return c.remove();
    x.globalCompositeOperation = "source-over";
    lay(p, p - front);
    x.globalCompositeOperation = "destination-out";
    lay(p - front, -1);
    requestAnimationFrame(step);
  })(t0);
}
