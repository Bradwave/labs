// lab-kit · kit/dither.js
// Ordered dither in the lab's own colours, for the two moments a view changes state (DESIGN.md §4): a printed picture of
// another view, and one view turning into another. No dependencies; loaded by stage.js.
const BAYER = [0, 32, 8, 40, 2, 34, 10, 42, 48, 16, 56, 24, 50, 18, 58, 26, 12, 44, 4, 36, 14, 46, 6, 38, 60, 28, 52, 20, 62, 30, 54, 22, 3, 35, 11, 43, 1, 33, 9, 41, 51, 19, 59, 27, 49, 17, 57, 25, 15, 47, 7, 39, 13, 45, 5, 37, 63, 31, 55, 23, 61, 29, 53, 21];
const bayer = (x, y) => (BAYER[(y & 7) * 8 + (x & 7)] + 0.5) / 64;

let probe = null;
let known = new Map(); // the colours of the theme: read once, forgotten when it changes
export const forgetInks = () => (known = new Map());
const once = (k, f) => known.get(k) ?? known.set(k, f()).get(k);
const rgb = (name) => once(name, () => read(name));
const read = (name) => {
  probe ??= document.createElement("canvas").getContext("2d", { willReadFrequently: true });
  probe.canvas.width = 1;
  probe.fillStyle = getComputedStyle(document.documentElement).getPropertyValue(name).trim() || "#000";
  probe.fillRect(0, 0, 1, 1);
  return [...probe.getImageData(0, 0, 1, 1).data.slice(0, 3)];
};
const mix = (a, b, k) => a.map((v, i) => Math.round(v * k + b[i] * (1 - k)));
const light = ([r, g, b]) => 0.3 * r + 0.59 * g + 0.11 * b;
const themeInks = () => once("theme", mixInks);
function mixInks() {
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
  if (to.width !== w) to.width = w;
  if (to.height !== h) to.height = h;
  const x = to.getContext("2d", { willReadFrequently: true });
  x.setTransform(1, 0, 0, 1, 0, 0);
  x.clearRect(0, 0, w, h);
  x.imageSmoothingQuality = "high";
  x.drawImage(src, 0, 0, w, h);
  const im = x.getImageData(0, 0, w, h),
    d = im.data,
    { ink, surface, page, accent, tile, paper } = themeInks(),
    all = [paper, ink, ...(own.length ? own.map(rgb) : [page, accent, tile])],
    n = all.length,
    flat = new Float64Array(n * 3),
    [sr, sg, sb] = surface;
  all.forEach((c, i) => flat.set(c, i * 3));
  // plain numbers only in here: it runs for every dot, ten times a second
  for (let i = 0, y = 0; y < h; y++)
    for (let xx = 0; xx < w; xx++, i += 4) {
      const pr = d[i],
        pg = d[i + 1],
        pb = d[i + 2],
        k = (d[i + 3] / 255) * force,
        push = ((BAYER[(y & 7) * 8 + (xx & 7)] + 0.5) / 64 - 0.5) * 90;
      let r = sr + (pr - sr) * k,
        g = sg + (pg - sg) * k,
        b = sb + (pb - sb) * k;
      r = (r < 0 ? 0 : r > 255 ? 255 : r) + push;
      g = (g < 0 ? 0 : g > 255 ? 255 : g) + push;
      b = (b < 0 ? 0 : b > 255 ? 255 : b) + push;
      const tint = own.length > 0 && (Math.max(pr, pg, pb) - Math.min(pr, pg, pb)) * k > 60;
      let best = Infinity,
        at = 0;
      for (let q = 0; q < n; q++) {
        if (tint && q === 1) continue; // 1: the ink
        const er = flat[q * 3] - r,
          eg = flat[q * 3 + 1] - g,
          eb = flat[q * 3 + 2] - b,
          e = er * er * 0.3 + eg * eg * 0.59 + eb * eb * 0.2;
        if (e < best) {
          best = e;
          at = q;
        }
      }
      d[i] = flat[at * 3];
      d[i + 1] = flat[at * 3 + 1];
      d[i + 2] = flat[at * 3 + 2];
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
