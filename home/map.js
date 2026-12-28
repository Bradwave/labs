// Labs · home/map.js
// The map of the labs, drawn on the room's board: the labs, pinned, and in chalk the ideas they share (home/map-links.js).
// Press a lab to open it, point at it to see what it is related to, drag it to pull the others along.
// This file is the page: what is on the board, how it moves and answers. The drawing is in home/map-art.js and, for the
// frame, home/map-frame.js; the places in home/map-layout.js. Loaded by home/main.js the first time the map is opened.
import { ideasFor } from "./map-links.js";
import { eraserSweeps, hash, pixelCurve, random, screenPage, turnsAt, wipedBoard } from "./map-art.js";
import { drawCaseSlices, drawFrameSlices } from "./map-frame.js";
import { bendLinks, restLayout } from "./map-layout.js";

// by kind of board (`board` in home/themes.js): the three colours of the lines, the highlight, the board by day and by
// night; whether dust is lighter or darker than it, and how strong the marks of the eraser are; on a screen, its dots
const INKS = {
  chalk: { lines: [[238, 246, 242], [150, 205, 240], [243, 160, 168]], hot: [255, 217, 106], day: [35, 57, 54], night: [24, 40, 38], depth: [15, 13], blank: 53 },
  whiteboard: { lines: [[38, 50, 64], [35, 80, 216], [184, 48, 38]], hot: [8, 110, 70], day: [243, 246, 248], night: [156, 167, 179], depth: [-11, -9], blank: 246 },
  smart: { lines: [[232, 240, 255], [90, 214, 255], [255, 122, 190]], hot: [182, 255, 92], day: [19, 29, 54], night: [13, 20, 40], dots: [[46, 65, 112], [36, 52, 92]] },
};
// a white board with the lights off is grey: on it the markers have to be darker
INKS.whiteboard.dim = { ...INKS.whiteboard, lines: [[16, 22, 30], [12, 34, 116], [98, 14, 12]], hot: [3, 58, 36] };
const NAMES_FROM = [900, 11000]; // the labs show their names from this width of the board, and with this room (px²) for each
const FONT = '11px "Departure Mono"';
const WIPE_MS = 820;
const FRAME_MS = 700; // the frame comes in around the board
const DRAW_MS = 1700; // the wiping and all the lines

const mix = (a, b, k) => a.map((v, i) => Math.round(v + (b[i] - v) * k));
const frame = () => new Promise((done) => requestAnimationFrame(done));
/** When the browser has nothing else to do. */
const spare = () => new Promise((done) => (window.requestIdleCallback ? requestIdleCallback(done, { timeout: 400 }) : setTimeout(done, 40)));
// a colour as the pixels of a canvas are in memory
const packed = ([r, g, b]) => ((255 << 24) | (b << 16) | (g << 8) | r) >>> 0;
const blank = (w, h) => Object.assign(document.createElement("canvas"), { width: w, height: h });

/**
 * Runs a generator a little per frame, so that what is moving goes on moving: `budget()` ms, or more where the frames are
 * long by themselves (a slow graphics card), else it would never end. A budget of 0: nobody is waiting for it, so only a
 * few ms when the browser has nothing else to do. Null if it is no longer wanted.
 */
async function inSlices(gen, wanted, budget) {
  for (let gap = 0; ; ) {
    const t = performance.now(),
      calm = !budget(),
      long = calm ? 4 : Math.max(budget(), gap * 0.6);
    let r;
    do r = gen.next();
    while (!r.done && performance.now() - t < long);
    if (r.done) return r.value;
    const rest = performance.now();
    await (calm ? spare() : frame());
    gap = Math.min(80, performance.now() - rest);
    if (!wanted()) return null;
  }
}

/**
 * apps: the labs; lang(), dark(), reduced(): the state of the page; words(key): its strings; sound(name, value)
 * hud(): the elements that lie over the board, to keep clear of
 * onOpen(slug, x, y), onShow(slug), onBack(): what the page does; onAim(slug | null): a lab may be opened soon
 */
export function createLabMap({ apps, lang, words, sound, dark, reduced, hud, onOpen, onShow, onBack, onAim }) {
  const root = document.createElement("section");
  root.className = "labmap";
  root.hidden = true;
  root.tabIndex = -1; // takes the focus when it opens; Tab goes on from there
  root.innerHTML = `<div class="lm-board">
      <canvas class="lm-slate" aria-hidden="true"></canvas><canvas class="lm-chalk" aria-hidden="true"></canvas>
      <div class="lm-nodes"></div>
      <div class="lm-card" hidden><b></b><p></p><div><button class="btn primary lm-open" type="button"></button><button class="btn lm-show" type="button"></button></div></div>
    </div>
    <canvas class="lm-frame" aria-hidden="true"></canvas>
    <div class="lm-tray">
      <button class="btn lm-back" type="button"><svg class="ki" viewBox="0 0 24 24" aria-hidden="true"><path d="M9 14L4 9l5-5"/><path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11"/></svg><span class="lbl"></span></button>
    </div>`;
  const $ = (q) => root.querySelector(q);
  const boardEl = $(".lm-board"),
    slate = $(".lm-slate"),
    frameEl = $(".lm-frame"),
    tray = $(".lm-tray"),
    chalkEl = $(".lm-chalk"),
    holder = $(".lm-nodes"),
    card = $(".lm-card"),
    ctx = chalkEl.getContext("2d"), // the lines
    slateCtx = slate.getContext("2d");

  // ── the labs, the ideas, the links ──
  const nodes = [],
    edges = [],
    byKey = new Map();
  for (const app of apps) {
    const n = { app, key: app.slug, links: [], el: document.createElement("a") };
    n.el.className = `lm-lab${app.tier === "box" ? " box" : ""}`;
    n.el.href = `${n.key}/`;
    n.el.draggable = false;
    n.el.style.setProperty("--tilt", `${(hash(n.key) % 9) - 4}deg`);
    n.img = document.createElement("img");
    n.img.alt = "";
    n.img.draggable = false;
    n.img.src = `${n.key}/favicon.svg`;
    n.img.onerror = () => {
      const fb = `${n.key}/favicon.svg`;
      if (n.img.getAttribute("src") !== fb) n.img.src = fb;
    };
    n.label = document.createElement("span");
    n.el.append(n.img, n.label);
    byKey.set(n.key, n);
    nodes.push(n);
  }
  ideasFor(apps).forEach((idea, i) => {
    const n = { idea, key: `idea:${idea.id}`, at: idea.at, links: [], tint: i % 3, el: document.createElement("button") };
    n.el.className = "lm-idea";
    n.el.type = "button";
    n.el.dataset.tint = n.tint;
    byKey.set(n.key, n);
    nodes.push(n);
    holder.append(n.el);
    for (const slug of idea.labs) {
      const b = byKey.get(slug);
      edges.push({ a: n, b, late: hash(idea.id + slug) % 260, bend: 0, key: "", pts: null });
      n.links.push(b);
      b.links.push(n);
      // each idea is followed by its labs, also for who moves with Tab
      if (!b.el.isConnected && !b.el.parentNode) holder.append(b.el);
    }
  });
  for (const n of nodes) {
    n.x = n.y = n.rx = n.ry = n.vx = n.vy = n.w = n.h = n.ew = n.eh = 0;
    n.born = 0; // when it shows, in ms from the opening
    n.held = false;
    n.moved = "";
    listen(n);
  }
  document.body.append(root);

  let W = 0,
    H = 0, // the board, in CSS px, and where it is in the window
    high = 0, // the window
    left = 0,
    top = 0;
  // The size of a drawn pixel in CSS px, on a whole number of screen pixels: about 2 on a computer, 1.5 on a phone. The
  // words are Departure Mono, whose em is 11 of its own pixels: at 11 cells its strokes are as thick as the lines.
  let CELL = 2;
  let names = true;
  // the board of the room we come from: what is written on it, where that is in the window when the map comes over it, and
  // the colours of its frame by day and by night
  let surface = { kind: "chalk", writing: null, id: "", rect: null, frame: [0xc79a63, 0x7d6040] };
  let ground = [0, 0, 0];
  let isOpen = false;
  let raf = 0,
    last = 0,
    t0 = 0;
  let picked = null,
    pinned = null,
    searching = null,
    lit = null; // the nodes to light, or null
  let wiping = null; // the picture of the board while the eraser is going over it, clear where it has not been yet
  let arrived = null; // to call when nothing of the room can be seen any more
  let job = 0; // the last preparation asked for: the ones before it stop
  let laid = "",
    painted = "",
    framed = "",
    timed = ""; // for what the parts of the map were last worked out
  let after = null, // the wiped board, and when the eraser gets to each of its pixels
    when = null;

  const inks = () => (dark() && INKS[surface.kind].dim) || INKS[surface.kind],
    screen = () => surface.kind === "smart";
  const snap = (v) => Math.round(v / CELL) * CELL;
  const said = (o) => o[lang()] || o.en;

  // ── getting ready ──

  function write() {
    for (const n of nodes) {
      if (n.app) {
        n.label.textContent = n.app.name.replace(/ Lab\b/, "");
        n.el.setAttribute("aria-label", `${n.app.name}: ${said(n.app.description)}`);
      } else {
        // no short word alone at the end of a line
        n.el.textContent = said(n.idea.title).replace(/ (\S{1,2}) /g, " $1\u00a0");
      }
    }
    root.setAttribute("aria-label", words("mapTitle"));
    $(".lm-open").textContent = words("mapOpen");
    $(".lm-show").textContent = words("mapShow");
    const back = $(".lm-back"),
      backWord = words("overviewBtn");
    $(".lm-back .lbl").textContent = backWord;
    back.setAttribute("aria-label", backWord);
    back.title = backWord;
  }

  /**
   * Works out the places and the board for this window, language and theme, without showing them: only what has changed,
   * a little at a time. Resolves to false if something newer was asked meanwhile. `hurry`: from when to stop being kind;
   * Infinity: it is only in case the map is opened later.
   */
  async function prepare(from = surface, hurry = 0) {
    const mine = ++job,
      wanted = () => mine === job,
      budget = () => (hurry === Infinity ? 0 : performance.now() < hurry ? 7 : 40);
    surface = from;
    root.dataset.board = surface.kind;
    root.toggleAttribute("data-night", dark());
    if (!isOpen) {
      root.classList.add("measuring");
      root.hidden = false;
    }
    // the words are measured, so their font has to be there; if it does not arrive, a fallback will do
    await Promise.race([document.fonts?.load(FONT).catch(() => {}), new Promise((r) => setTimeout(r, 1200))]);
    if (!wanted()) return false;

    const box = boardEl.getBoundingClientRect(),
      dpr = devicePixelRatio || 1,
      w = boardEl.clientWidth,
      h = boardEl.clientHeight,
      layKey = [w, h, dpr, lang()].join();
    if (!w || !h) return false;
    if (layKey !== laid) {
      left = box.left;
      top = box.top;
      W = w;
      H = h;
      names = W > NAMES_FROM[0] && W * H > NAMES_FROM[1] * nodes.length;
      CELL = Math.max(1, Math.round((names ? 2 : H > 420 ? 1.5 : 1.2) * dpr)) / dpr;
      laid = "";
      const size = Math.max(names ? 34 : H > 420 && W > 340 ? 28 : 24, Math.min(58, Math.sqrt((W * H) / nodes.length) * (names ? 0.4 : 0.5)));
      root.style.setProperty("--cell", `${CELL}px`);
      root.style.setProperty("--lm-size", `${Math.round(size)}px`);
      root.classList.toggle("nameless", !names);
      write();
      const places = await arrange(wanted, budget);
      if (!places) return false;
      laid = layKey;
    }

    const cw = Math.ceil(W / CELL),
      ch = Math.ceil(H / CELL),
      night = dark(),
      at = surface.rect,
      paintKey = [cw, ch, night, surface.id, at && [at.left, at.top, at.right].map(Math.round)].join();
    if (!(await paintFrame(night, wanted, budget))) return false;
    if (paintKey !== painted) {
      const ink = inks(),
        r = random(41),
        times = new Uint8Array(cw * ch),
        what = { w: cw, h: ch, ground: night ? ink.night : ink.day, r, when: times };
      const data = await inSlices(screen() ? screenPage({ ...what, dots: ink.dots[+night] }) : wipedBoard({ ...what, sweeps: eraserSweeps(cw, ch, r), lum: writingAt(cw, ch), depth: ink.depth[+night] }), wanted, budget);
      if (!data) return false;
      after = new ImageData(data, cw, ch);
      when = times;
      ground = night ? ink.night : ink.day;
      painted = paintKey;
    }
    const order = laid + screen();
    if (order !== timed) {
      timed = order;
      for (const n of nodes) {
        // behind the eraser, or as the page turns
        n.born = Math.round(WIPE_MS * (screen() ? 0.1 + turnsAt(n.rx, n.ry, W, H) : 0.16 + 0.6 * (n.ry / H)) + (hash(n.key) % 90));
        n.el.style.setProperty("--born", `${n.born}ms`);
      }
    }
    return true;
  }

  async function arrange(wanted, budget) {
    const m = W > 700 ? 28 : 12,
      tall = H > W,
      css = getComputedStyle(document.body),
      [into, down] = ["--in", "--down"].map((k) => parseFloat(css.getPropertyValue(k)) || 0),
      // where the header will be on the map, wherever it is now: else the places would depend on the moment
      rects = hud()
        .map((el) => {
          const r = el.getBoundingClientRect(),
            [dx = 0, dy = 0] = (getComputedStyle(el).translate || "").split(" ").map((v) => parseFloat(v) || 0),
            x = (r.left > W / 2 ? -into : into) - dx - left,
            y = down - dy - top;
          return r.width && { left: r.left + x - 14, top: r.top + y - 6, right: r.right + x + 14, bottom: r.bottom + y + 14 };
        })
        .filter(Boolean),
      under = tall ? Math.max(0, ...rects.map((r) => r.bottom)) : m;
    for (const n of nodes) {
      n.ew = n.el.offsetWidth;
      n.eh = n.el.offsetHeight;
    }
    const boxes = new Map(nodes.map((n) => [n, { key: n.key, at: n.at, links: [], w: n.ew + (names ? 12 : n.idea ? 14 : 7), h: n.eh + (names ? 10 : 7) }])),
      list = [...boxes.values()],
      ties = edges.map((e) => ({ a: boxes.get(e.a), b: boxes.get(e.b) }));
    for (const e of ties) {
      e.a.links.push(e.b);
      e.b.links.push(e.a);
    }
    const area = { x0: m, y0: under, x1: W - m, y1: H - m };
    if ((await inSlices(restLayout({ nodes: list, edges: ties, area, keep: tall ? [] : rects, tall }), wanted, budget)) === null) return false;
    if ((await inSlices(bendLinks(list, ties), wanted, budget)) === null) return false;
    for (const [n, b] of boxes) {
      n.w = b.w;
      n.h = b.h;
      n.rx = n.idea ? snap(b.x - n.ew / 2) + n.ew / 2 : b.x;
      n.ry = n.idea ? snap(b.y - n.eh / 2) + n.eh / 2 : b.y;
    }
    ties.forEach((t, i) => (edges[i].bend = t.bend));
    return true;
  }

  /** The frame and the tray, over the whole window. */
  async function paintFrame(night, wanted, budget) {
    high = root.clientHeight;
    const w = Math.ceil(root.clientWidth / CELL),
      h = Math.ceil(high / CELL),
      foot = Math.round((top + H) / CELL),
      tone = surface.frame[+night],
      key = [w, h, foot, CELL, night, tone, surface.kind, lang()].join();
    if (key === framed || !w || !h) return true;
    const { lines } = INKS[surface.kind],
      gen = (screen() ? drawCaseSlices : drawFrameSlices)({
        w,
        h,
        rim: Math.ceil(boardEl.offsetLeft / CELL),
        tray: foot,
        base: [tone >> 16, (tone >> 8) & 255, tone & 255],
        white: surface.kind === "whiteboard",
        night,
        inks: lines,
        x0: Math.ceil(parseFloat(getComputedStyle(tray).paddingLeft) / CELL),
        x1: Math.floor(($(".lm-back").getBoundingClientRect().left - 8) / CELL),
      }),
      data = await inSlices(gen, wanted, budget);
    if (!data) return false;
    framed = key;
    frameEl.width = w;
    frameEl.height = h;
    frameEl.style.width = `${w * CELL}px`;
    frameEl.style.height = `${h * CELL}px`;
    frameEl.getContext("2d").putImageData(new ImageData(data, w, h), 0, 0);
    return true;
  }

  /** How much is written on the room's board, 0–1 per pixel of this one, each word where it is seen. */
  function writingAt(w, h) {
    const { writing, rect } = surface;
    if (!writing || !rect) return null;
    const g = blank(w, h).getContext("2d", { willReadFrequently: true });
    g.drawImage(writing, (rect.left - left) / CELL, (rect.top - top) / CELL, (rect.right - rect.left) / CELL, (rect.bottom - rect.top) / CELL);
    const d = g.getImageData(0, 0, w, h).data,
      lum = new Float32Array(w * h),
      base = inks().blank;
    for (let i = 0; i < lum.length; i++) {
      if (!d[i * 4 + 3]) continue; // outside
      const l = d[i * 4] * 0.3 + d[i * 4 + 1] * 0.6 + d[i * 4 + 2] * 0.1;
      lum[i] = Math.min(1, Math.max(0, (Math.abs(l - base) - 25) / 110));
    }
    return lum;
  }

  /** Puts what was prepared on the board. Until then the old one stays. */
  function fitCanvases() {
    if (chalkEl.width !== after.width || chalkEl.height !== after.height) {
      for (const c of [chalkEl, slate]) {
        c.width = after.width;
        c.height = after.height;
      }
    }
    for (const c of [chalkEl, slate]) {
      c.style.width = `${after.width * CELL}px`;
      c.style.height = `${after.height * CELL}px`;
    }
    if (!wiping) slateCtx.putImageData(after, 0, 0);
    signals = 0;
    for (const e of edges) e.key = "";
  }

  // ── drawing ──

  /** The eraser at work, 0–1: the wiped board shows where it has been, the room's own one where it has not. A screen turns
   * to the new page instead, each of its pixels lit for a moment. */
  function drawWipe(u) {
    if (u >= 1) {
      wiping = null;
      slateCtx.putImageData(after, 0, 0);
      return;
    }
    const to = new Uint32Array(wiping.data.buffer),
      from = new Uint32Array(after.data.buffer),
      now = u * 255,
      spark = packed([90, 214, 255]),
      soon = screen() ? now + 9 : 0;
    for (let i = 0; i < to.length; i++) {
      if (when[i] < now) to[i] = from[i];
      else if (when[i] < soon) to[i] = spark;
    }
    slateCtx.putImageData(wiping, 0, 0);
  }

  const isHot = (e) => !!lit && lit.has(e.a) && lit.has(e.b) && (picked ? picked === e.a || picked === e.b : true);

  // The lines are thousands of single pixels: they go into the memory of one picture, which is then handed to the canvas
  // once per frame. As many fillRect() would keep an old phone busy.
  let sheet = null, // { image, px: its pixels, still: a copy without the signals, w, h, box: the part with the lit lines }
    signals = 0; // when the signals were last drawn, or 0 if `still` is out of date
  function pixels() {
    const { width: w, height: h } = chalkEl;
    if (sheet?.w !== w || sheet.h !== h) {
      const image = new ImageData(w, h),
        px = new Uint32Array(image.data.buffer);
      sheet = { image, px, still: new Uint32Array(px.length), w, h };
    }
    return sheet;
  }

  function drawLink(e, now, hot) {
    const grow = Math.min(1, Math.max(0, (now - t0 - Math.max(e.a.born, e.b.born) - 120 - e.late) / 420));
    if (!grow) return;
    const x0 = Math.round(e.a.x / CELL),
      y0 = Math.round(e.a.y / CELL),
      x1 = Math.round(e.b.x / CELL),
      y1 = Math.round(e.b.y / CELL),
      key = `${x0},${y0},${x1},${y1}`;
    // worked out again only when one of its ends has moved by a pixel
    if (e.key !== key) {
      e.key = key;
      e.pts = pixelCurve(x0, y0, x1, y1, e.bend * Math.hypot(x1 - x0, y1 - y0));
    }
    const { px, w, h } = sheet,
      // one flat colour, not a transparent one: where two lines cross there is no brighter dot
      c = packed(hot ? inks().hot : mix(ground, inks().lines[e.a.tint], lit ? 0.16 : 0.58)),
      // a lit one is twice as thick
      beside = !hot ? 0 : Math.abs(x1 - x0) > Math.abs(y1 - y0) ? w : 1;
    for (let i = 0, n = e.pts.length * grow; i < n; i++) {
      const [x, y] = e.pts[i];
      if (x < 0 || y < 0 || x >= w - 1 || y >= h - 1) continue;
      px[y * w + x] = c;
      if (beside) px[y * w + x + beside] = c;
    }
  }
  /** Fills a box of the picture (0: clear). */
  function fill(x0, y0, x1, y1, c = 0) {
    const { px, w, h } = sheet;
    x0 = Math.max(0, x0);
    x1 = Math.min(w, x1);
    for (let y = Math.max(0, y0), end = Math.min(h, y1); y < end && x1 > x0; y++) px.fill(c, y * w + x0, y * w + x1);
  }
  /** The lines stop short of the words, and don't show through a dimmed logo. */
  function clearUnder(n) {
    const from = n.idea || lit ? 0 : names ? n.eh - 13 : n.eh, // a logo covers them by itself
      x = Math.round((n.x - n.ew / 2) / CELL) - 3,
      y = Math.round((n.y - n.eh / 2 + from) / CELL) - (n.idea ? 0 : 1);
    fill(x, y, x + Math.round(n.ew / CELL) + 6, y + Math.round((n.eh - from) / CELL) + 1);
  }
  function draw(now) {
    if (wiping) drawWipe((now - t0) / WIPE_MS);
    for (const n of nodes) {
      const x = n.x - n.ew / 2,
        y = n.y - n.eh / 2,
        to = n.idea ? `translate(${snap(x)}px,${snap(y)}px)` : `translate(${x.toFixed(1)}px,${y.toFixed(1)}px)`;
      if (to !== n.moved) n.el.style.transform = n.moved = to;
    }
    pixels().px.fill(0);
    signals = 0;
    for (const e of edges) if (!isHot(e)) drawLink(e, now, false);
    nodes.forEach(clearUnder);
    if (lit) {
      for (const e of edges) if (isHot(e)) drawLink(e, now, true);
      for (const n of lit) clearUnder(n);
    }
    ctx.putImageData(sheet.image, 0, 0);
  }

  // On a screen, signals run along what is lit, from the idea to the labs. Nothing else moves then: only the part of the
  // picture where they are is drawn, thirty times a second.
  const flowing = () => !!(lit && lit.size) && screen() && !reduced() && !document.hidden;
  const SIGNAL_MS = 32;
  function drawSignals(now) {
    if (signals && now - signals < SIGNAL_MS) return;
    const { px, still, w, h } = sheet,
      hot = edges.filter((e) => isHot(e) && e.pts),
      white = packed([255, 255, 255]);
    if (!hot.length) return;
    if (signals) {
      const [x0, y0, x1, y1] = sheet.box;
      if (x1 >= x0) {
        const r0 = Math.max(0, y0 - 2),
          r1 = Math.min(h, y1 + 3);
        px.set(still.subarray(r0 * w, r1 * w), r0 * w);
      }
    } else {
      still.set(px);
      const box = (sheet.box = [w, h, 0, 0]);
      for (const { pts } of hot) {
        for (const [x, y] of pts) {
          if (x < box[0]) box[0] = x;
          if (y < box[1]) box[1] = y;
          if (x > box[2]) box[2] = x;
          if (y > box[3]) box[3] = y;
        }
      }
    }
    signals = now;
    for (const { pts, late } of hot) {
      for (let at = (now / 22 + late) % 34; at < pts.length; at += 34) {
        const [x, y] = pts[Math.floor(at)];
        fill(x - 1, y - 1, x + 2, y + 2, white);
      }
    }
    for (const n of lit) clearUnder(n);
    const [x0, y0, x1, y1] = sheet.box;
    ctx.putImageData(sheet.image, 0, 0, x0 - 2, y0 - 2, x1 - x0 + 5, y1 - y0 + 5);
  }
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden && isOpen && flowing()) wake();
  });

  // ── moving ── every node is on a spring to its place, and every link is one

  function tick(now) {
    raf = 0;
    if (!isOpen) return;
    const dt = Math.min(0.033, Math.max(0, (now - last) / 1000)) / 2,
      damp = Math.exp(-6.5 * dt);
    last = now;
    let moving = now - t0 < DRAW_MS;
    for (let k = 0; k < 2; k++) {
      for (const n of nodes) {
        n.fx = (n.rx - n.x) * 55;
        n.fy = (n.ry - n.y) * 55;
      }
      for (const { a, b } of edges) {
        const dx = (b.x - a.x - (b.rx - a.rx)) * 38,
          dy = (b.y - a.y - (b.ry - a.ry)) * 38;
        a.fx += dx;
        a.fy += dy;
        b.fx -= dx;
        b.fy -= dy;
      }
      for (const n of nodes) {
        if (n.held) continue;
        n.vx = (n.vx + n.fx * dt) * damp;
        n.vy = (n.vy + n.fy * dt) * damp;
        n.x += n.vx * dt;
        n.y += n.vy * dt;
      }
    }
    const held = nodes.some((n) => n.held);
    moving ||= held || nodes.some((n) => Math.abs(n.vx) + Math.abs(n.vy) > 2 || Math.abs(n.rx - n.x) + Math.abs(n.ry - n.y) > 0.4);
    const rested = !moving && signals;
    if (!moving) settle();
    if (!rested) draw(now);
    if (!moving && flowing()) drawSignals(now);
    if (arrived && !wiping && now - t0 > FRAME_MS) arrive();
    if (moving || flowing()) wake();
  }
  function arrive() {
    root.classList.remove("bare");
    arrived?.();
    arrived = null;
  }
  function settle() {
    for (const n of nodes) {
      n.x = n.rx;
      n.y = n.ry;
      n.vx = n.vy = 0;
    }
  }
  function wake() {
    if (raf || !isOpen) return;
    // after a rest the clock starts again
    if (performance.now() - last > 100) last = performance.now();
    raf = requestAnimationFrame(tick);
  }

  // ── what is lit ──

  function light() {
    lit = null;
    if (picked) {
      lit = new Set([picked, ...picked.links]);
      if (picked.app) for (const idea of picked.links) for (const lab of idea.links) lit.add(lab);
    } else if (searching) {
      lit = new Set();
      for (const n of nodes) {
        if (!n.app || !searching(n.app)) continue;
        lit.add(n);
        for (const idea of n.links) lit.add(idea);
      }
    }
    signals = 0;
    root.classList.toggle("lit", !!lit);
    for (const n of nodes) {
      n.el.classList.toggle("on", !!lit?.has(n));
      n.el.classList.toggle("picked", n === picked);
      if (n.idea) n.el.setAttribute("aria-pressed", String(n === picked));
      else {
        const src = `${n.key}/${n === picked && !reduced() ? "logo" : "favicon"}.svg`; // the picked one moves
        if (n.img.getAttribute("src") !== src) n.img.src = src;
      }
    }
    card.hidden = !picked?.app;
    if (picked?.app) {
      // keep the card immediately after the picked lab in DOM order so Tab reaches Open / Show directly
      if (card.previousElementSibling !== picked.el) picked.el.after(card);
      card.querySelector("b").textContent = picked.app.name;
      card.querySelector("p").textContent = said(picked.app.description);
      placeCard();
    } else if (card.parentElement !== boardEl) boardEl.append(card);
    wake();
  }
  /** The card goes where it covers the fewest of the labs that are lit, keeping clear of the header and the picked lab. */
  function placeCard() {
    const w = card.offsetWidth,
      h = card.offsetHeight,
      m = names ? 24 : 8,
      hudRects = hud()
        .map((el) => {
          const r = el.getBoundingClientRect();
          return r.width && { left: r.left - left - 8, top: r.top - top - 4, right: r.right - left + 8, bottom: r.bottom - top + 8 };
        })
        .filter(Boolean),
      maxX = Math.max(m, W - w - m),
      maxY = Math.max(m, H - h - m),
      mid = Math.max(m, Math.min(maxX, (W - w) / 2)),
      low = maxY,
      high = Math.min(maxY, Math.max(m, ...hudRects.map((r) => r.bottom)));
    const spots = [[mid, low], [mid, high]];
    if (names) spots.push([m, low], [maxX, low], [m, Math.max(m, Math.min(maxY, (H - h) / 2))], [maxX, Math.max(m, Math.min(maxY, (H - h) / 2))]);
    let best = Infinity;
    for (const [x, y] of spots) {
      let cost = 0;
      for (const r of hudRects) if (r.right > x && r.left < x + w && r.bottom > y && r.top < y + h) cost += 50;
      for (const n of lit) if (n.rx + n.w / 2 > x && n.rx - n.w / 2 < x + w && n.ry + n.h / 2 > y && n.ry - n.h / 2 < y + h) cost += n === picked ? 20 : 1;
      if (cost >= best) continue;
      best = cost;
      card.style.left = `${Math.round(x)}px`;
      card.style.top = `${Math.round(y)}px`;
    }
  }
  function pick(n) {
    if (picked === n) return;
    picked = n;
    light();
    onAim(n?.app ? n.key : null);
    if (n) sound("tick", n.y / H);
  }

  // ── hands ──

  function listen(n) {
    let fromX = 0,
      fromY = 0,
      gone = 0, // how far it has been dragged
      wasPinned = false, // whether it was already pinned before this press
      by = "",
      at = 0;
    // hover previews only when nothing is pinned, so moving the mouse to the card never loses it
    n.el.addEventListener("pointermove", (e) => {
      if (e.pointerType === "mouse" && !pinned && picked !== n && performance.now() - t0 > WIPE_MS && (e.movementX || e.movementY) && !nodes.some((m) => m.held)) pick(n);
    });
    n.el.addEventListener("focus", () => {
      if (n.el.matches(":focus-visible")) {
        pinned = null;
        pick(n);
      }
    });
    n.el.addEventListener("pointerdown", (e) => {
      gone = 0;
      if (e.button) return;
      try {
        n.el.setPointerCapture(e.pointerId);
      } catch {}
      n.held = true;
      wasPinned = pinned === n;
      by = e.pointerType;
      fromX = e.clientX - n.x;
      fromY = e.clientY - n.y;
      at = e.timeStamp;
      wake();
    });
    n.el.addEventListener("pointermove", (e) => {
      if (!n.held) return;
      const x = Math.max(0, Math.min(W, e.clientX - fromX)),
        y = Math.max(0, Math.min(H, e.clientY - fromY)),
        dt = Math.max(4, e.timeStamp - at) / 1000;
      gone = Math.max(gone, Math.hypot(x - n.x, y - n.y));
      if (gone < 6) return;
      at = e.timeStamp;
      // let go, it keeps half of its speed (clamped against fling spikes)
      n.vx = Math.max(-2500, Math.min(2500, ((x - n.x) / dt) * 0.5));
      n.vy = Math.max(-2500, Math.min(2500, ((y - n.y) / dt) * 0.5));
      n.x = x;
      n.y = y;
      wake();
    });
    const release = () => {
      if (!n.held) return;
      n.held = false;
      wake();
    };
    n.el.addEventListener("pointerup", release);
    n.el.addEventListener("pointercancel", release);
    n.el.addEventListener("lostpointercapture", release);
    // a long press is the start of a drag, not the menu of a link
    n.el.addEventListener("contextmenu", (e) => {
      if (n.held && by !== "mouse") e.preventDefault();
    });
    n.el.addEventListener("click", (e) => {
      if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      e.preventDefault();
      const dragged = gone >= 6;
      gone = 0;
      if (dragged) return;
      // desktop mirrors mobile: first click/tap pins the lab and its card; second click/tap opens it.
      // e.detail === 0 (keyboard Enter on a lab link) opens directly; clicking an already-pinned idea toggles it off.
      if (n.app) {
        if (e.detail === 0 || wasPinned) onOpen(n.key, ...where(n));
        else {
          pinned = n;
          if (picked !== n) pick(n);
          else sound("tick", n.y / H);
        }
      } else if (wasPinned || (e.detail === 0 && picked === n)) {
        pinned = null;
        pick(null);
      } else {
        pinned = n;
        pick(n);
      }
    });
  }
  const where = (n) => [n.x + left, n.y + top];
  boardEl.addEventListener("pointerdown", (e) => {
    if (!e.target.closest(".lm-lab, .lm-idea, .lm-card")) {
      pinned = null;
      pick(null);
    }
  });
  $(".lm-open").addEventListener("click", () => picked && onOpen(picked.key, ...where(picked)));
  $(".lm-show").addEventListener("click", () => picked && onShow(picked.key));
  $(".lm-back").addEventListener("click", onBack);

  /** The window, the language or the theme has changed: everything goes to its new place. */
  async function refresh() {
    if (!isOpen || !(await prepare()) || !isOpen) return;
    wiping = null;
    fitCanvases();
    light();
    if (reduced()) settle();
    wake();
  }
  let later = 0;
  addEventListener("resize", () => {
    clearTimeout(later);
    later = setTimeout(refresh, 120);
  });

  // ── coming and going ── the room's board fills the window when the map opens: the eraser goes over that very board, and
  // the frame closes around it. On the way back the map stays on the board (follow()) while the room comes out over it.

  return {
    isOpen: () => isOpen,
    prepare,
    refresh,
    /** Unpins an active card/idea on Escape, returning true if one was cleared. */
    clearPin() {
      if (!pinned && !card.contains(document.activeElement)) return false;
      const backTo = card.contains(document.activeElement) ? picked?.el : null;
      pinned = null;
      pick(null);
      backTo?.focus({ preventScroll: true });
      return true;
    },
    /** Shows what prepare() has made ready. covered(): the room can't be seen any more. atOnce: with no way in. */
    open({ covered = () => {}, atOnce = false } = {}) {
      isOpen = true;
      picked = null;
      pinned = null;
      arrived = covered;
      const still = atOnce || reduced();
      wiping = still ? null : new ImageData(after.width, after.height);
      root.classList.toggle("bare", !still);
      root.classList.remove("measuring");
      root.hidden = false;
      fitCanvases();
      settle();
      t0 = last = performance.now();
      if (still) t0 -= DRAW_MS;
      root.classList.toggle("entering", !still);
      if (!still) {
        // from just out of the window. Nothing is measured here: with all that changes, it would be laid out twice.
        const denom = Math.max(40, 2 * (top + H) - high),
          k = Math.min(3, high / denom + 0.02);
        for (const el of [frameEl, tray]) el.animate([{ transform: `scale(${k})` }, { transform: "none" }], { duration: FRAME_MS, easing: "cubic-bezier(.22,.7,.2,1)", fill: "backwards" });
      }
      light();
      draw(t0);
      if (still) arrive();
      requestAnimationFrame(() => isOpen && !root.contains(document.activeElement) && root.focus({ preventScroll: true }));
    },
    /** Stops, but stays in view until gone(). */
    close() {
      job++;
      if (!isOpen) {
        // asked while it was getting ready
        if (root.classList.contains("measuring")) this.gone();
        return;
      }
      isOpen = false;
      picked = null;
      pinned = null;
      cancelAnimationFrame(raf);
      raf = 0;
      if (wiping) drawWipe(1);
      arrived = null;
      searching = null;
      for (const n of nodes) n.held = false;
      root.classList.add("leaving");
    },
    /** The board of the room moves away, and the map with it: a CSS matrix, around the middle of the window. */
    follow(matrix) {
      root.style.transform = matrix;
    },
    gone() {
      root.hidden = true;
      root.classList.remove("leaving", "measuring", "bare", "entering");
      root.style.transform = "";
    },
    /** Lights the labs that pass the test (null: all as usual). */
    search(test) {
      searching = test;
      picked = null;
      pinned = null;
      if (isOpen) light();
    },
    hasFocus: () => root.contains(document.activeElement),
    /** The colour around the board, for the browser's own bars. */
    frameColor: () => `#${surface.frame[+dark()].toString(16).padStart(6, "0")}`,
    /** Where a lab is, in the window. */
    where: (slug) => (byKey.has(slug) ? where(byKey.get(slug)) : []),
  };
}
