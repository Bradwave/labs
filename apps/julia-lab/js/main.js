// Julia Lab · main.js
// Two planes on one canvas, each with its own view: the Mandelbrot set, where c is chosen, and the Julia set of that c.
import { Frame, initBox } from "../../kit/box.js";
import { store, toast } from "../../kit/kit.js";
import STRINGS from "./strings.js";
import { orbit, period, cardioid, settles, escapeRadius } from "./model.js";
import { createRenderer } from "./render.js";

const schema = [
  { id: "c", type: "formula", parts: () => ["c = ", { id: "cx" }, { id: "cy", sign: true }, " i"] },
  { id: "cx", within: "c", type: "slider", label: "p.cx", min: -2, max: 1, step: 0.0001, decimals: 4, default: -0.1226 },
  { id: "cy", within: "c", type: "slider", label: "p.cy", min: -1.4, max: 1.4, step: 0.0001, decimals: 4, default: 0.7449 },
  { id: "deg", type: "seg", label: "p.deg", options: [2, 3, 4, 5].map((v) => ({ v, label: `f.${v}` })), default: 2 },
  { id: "steps", type: "slider", label: "p.steps", min: 20, max: 1000, step: 10, decimals: 0, default: 200 },
  { id: "look", type: "seg", label: "p.look", options: [{ v: 0, label: "k.bands" }, { v: 1, label: "k.stripes" }, { v: 2, label: "k.fade" }], default: 0 },
  { id: "view", type: "seg", label: "p.view", options: ["both", "m", "j"].map((v) => ({ v, label: `v.${v}` })), default: "both" },
  { id: "orbit", type: "toggle", label: "lg.orbit", default: true },
  { id: "axes", type: "toggle", label: "lg.axes", default: false },
];
const paneCache = {
  m: { cv: document.createElement("canvas"), ctx: null, key: "" },
  j: { cv: document.createElement("canvas"), ctx: null, key: "" },
};
let boxRef = null;
const paint = createRenderer(() => {
  paneCache.m.key = paneCache.j.key = "";
  boxRef?.redraw(true);
});
const HOME = { m: { x: -0.65, y: 0, r: 1.35 }, j: { x: 0, y: 0, r: 1.6 } };
const views = { m: { ...HOME.m }, j: { ...HOME.j } };
let z0 = [0, 0],
  angle = 0,
  stepTick = 0,
  grab = null,
  colors = null,
  themeVer = 0,
  places = [], // kept on the device: { h: the link, p: a small picture, c }
  placesVer = 0,
  placesKey = "",
  tree = null; // where the real orbits settle, an image for each power
const PLACES = 12;

const figCanvas = document.createElement("canvas");
const figCtx = figCanvas.getContext("2d");
let figCacheKey = "";

const periodCache = new Map();
function periodMemo(cx, cy, deg) {
  const k = `${cx}|${cy}|${deg}`;
  if (periodCache.has(k)) return periodCache.get(k);
  const p = period([cx, cy], deg);
  if (periodCache.size >= 64) periodCache.clear();
  periodCache.set(k, p);
  return p;
}

let probe = null;
const rgb = (css) => {
  const s = String(css).trim();
  if (s[0] === "#") {
    if (s.length === 7) return [parseInt(s.slice(1, 3), 16) / 255, parseInt(s.slice(3, 5), 16) / 255, parseInt(s.slice(5, 7), 16) / 255];
    if (s.length === 4) return [parseInt(s[1] + s[1], 16) / 255, parseInt(s[2] + s[2], 16) / 255, parseInt(s[3] + s[3], 16) / 255];
  }
  const m = s.match(/^rgba?\(\s*([\d.]+)\s*[,\s]\s*([\d.]+)\s*[,\s]\s*([\d.]+)/);
  if (m) return [+m[1] / 255, +m[2] / 255, +m[3] / 255];
  probe ||= Object.assign(document.createElement("canvas"), { width: 1, height: 1 }).getContext("2d", { willReadFrequently: true });
  probe.fillStyle = s;
  probe.fillRect(0, 0, 1, 1);
  return [...probe.getImageData(0, 0, 1, 1).data].slice(0, 3).map((v) => v / 255);
};

// where the two planes are, in px
function panes({ S, w, h }) {
  if (S.view !== "both") return [[S.view, 0, 0, w, h]];
  return w > h ? [["m", 0, 0, w / 2, h], ["j", w / 2, 0, w / 2, h]] : [["m", 0, 0, w, h / 2], ["j", 0, h / 2, w, h / 2]];
}
function frameOf(box, g, [id, l, t, w, h]) {
  const v = views[id],
    // the room taken by the buttons at the bottom is not counted when centring
    room = t + h >= box.h - 1 ? h - box.up : h,
    u = v.r / (Math.min(w, room) / 2);
  const f = new Frame(g.ctx, box.C, { l, t, w, h }, { x0: v.x - (w / 2) * u, x1: v.x + (w / 2) * u, y1: v.y + (room / 2) * u, y0: v.y - (h - room / 2) * u });
  return Object.assign(f, { id, u });
}
const under = (box, x, y) => panes(box).map((p) => frameOf(box, box.g, p)).find((f) => x >= f.l && x < f.l + f.w && y >= f.t && y < f.t + f.h);
function setC(box, x, y) {
  box.S.cx = Math.max(-2, Math.min(1, x));
  box.S.cy = Math.max(-1.4, Math.min(1.4, y));
  box.changed("cx");
}

boxRef = initBox({
  slug: "julia-lab",
  name: "Julia Lab",
  strings: STRINGS,
  schema,
  plane: null,
  theme: () => {
    colors = null;
    themeVer++;
  },
  extra: {
    m: { get: () => at(views.m, HOME.m), set: (s) => put(views.m, HOME.m, s) },
    j: { get: () => at(views.j, HOME.j), set: (s) => put(views.j, HOME.j, s) },
  },
  init(box) {
    places = store.getJSON("places", []).filter((q) => q && typeof q.h === "string" && /^data:image/.test(q.p));
    placesVer++;
    document.getElementById("keep").addEventListener("click", () => {
      if (places.length >= PLACES) return toast(box.t("pl.full", { n: PLACES }));
      const cv = document.getElementById("cv"),
        c = Object.assign(document.createElement("canvas"), { width: 96, height: 60 }),
        // of the two planes, the picture takes the Julia set
        [, l, top, w, h] = panes(box).at(-1),
        k = Math.min(w / 96, h / 60);
      c.getContext("2d").drawImage(cv, (l + (w - 96 * k) / 2) * box.dpr, (top + (h - 60 * k) / 2) * box.dpr, 96 * k * box.dpr, 60 * k * box.dpr, 0, 0, 96, 60);
      places.push({ h: box.link().split("#")[1] || "", p: c.toDataURL("image/jpeg", 0.8), c: [box.S.cx, box.S.cy] });
      store.setJSON("places", places);
      placesVer++;
      box.sync();
    });
    document.getElementById("places").addEventListener("click", (e) => {
      const b = e.target.closest("[data-go], [data-drop]");
      if (!b) return;
      if (b.dataset.drop) {
        places.splice(+b.dataset.drop, 1);
        store.setJSON("places", places);
        placesVer++;
        box.sync();
      } else {
        box.play(false);
        box.set(places[+b.dataset.go].h);
      }
    });
  },
  sync({ t, fmtNum, getLang }) {
    const k = `${placesVer}|${getLang()}`;
    if (placesKey === k) return;
    placesKey = k;
    const el = document.getElementById("places"),
      name = (q) => `c = ${fmtNum(q.c?.[0] ?? 0, 4)} ${q.c?.[1] < 0 ? "−" : "+"} ${fmtNum(Math.abs(q.c?.[1] ?? 0), 4)}i`,
      html = places.map((q, i) => `<span class="place"><button type="button" data-go="${i}" title="${name(q)}" aria-label="${t("pl.go")} ${name(q)}"><img src="${q.p}" alt="" width="96" height="60"></button><button type="button" class="boxmini" data-drop="${i}" aria-label="${t("pl.drop")} ${i + 1}">✕</button></span>`).join("");
    if (el._html !== html) el.innerHTML = el._html = html;
    document.getElementById("nokeep").hidden = !!places.length;
  },
  charts: {
    // |z| step by step: bounded, or past the radius from which it can only escape
    size: {
      key: ({ S }) => `${S.cx}|${S.cy}|${S.deg}|${z0[0]}|${z0[1]}`,
      range({ S }) {
        const R = escapeRadius([S.cx, S.cy]);
        return { x0: -0.5, x1: 60.5, y0: 0, y1: R * 1.25, dx: 10, labelX: "n", labelY: "|zₙ|" };
      },
      draw(f, { S }) {
        const c = [S.cx, S.cy],
          R = escapeRadius(c),
          pts = orbit(z0, c, S.deg, 60).map((z, i) => [i, Math.hypot(...z)]);
        f.line([[f.x0, R], [f.x1, R]], { color: "err", width: 2, dash: [6, 4] });
        f.text("R", f.x1, R, { dx: -6, dy: -5, align: "right", size: 13, color: "err" });
        f.line(pts, { color: "accent", width: 1.8 });
        for (const p of pts) if (p[1] <= f.y1) f.dot(...p, { r: 3.5, fill: p[1] > R ? "err" : "accent", width: 1.2 });
      },
    },
    // c on the real axis: the values where the orbit of 0 settles. A press chooses c
    fig: {
      key: ({ S }) => `${S.deg}|${S.cx}|${S.cy ? 1 : 0}`,
      range: () => ({ x0: -2, x1: 0.5, y0: -2, y1: 2, labelX: "c", labelY: "zₙ" }),
      draw(f, box) {
        const { S, dpr } = box,
          accent = box.C.accent,
          fk = `${S.deg}|${f.w}|${f.h}|${dpr}|${accent}`;
        if (figCacheKey !== fk) {
          if (tree?.deg !== S.deg) {
            tree = { deg: S.deg, pts: [] };
            for (let i = 0; i < 520; i++) {
              const c = -2 + (2.5 * i) / 520;
              tree.pts.push([c, settles(c, S.deg)]);
            }
          }
          const pw = Math.max(1, Math.round(f.w * dpr)),
            ph = Math.max(1, Math.round(f.h * dpr));
          if (figCanvas.width !== pw || figCanvas.height !== ph) {
            figCanvas.width = pw;
            figCanvas.height = ph;
          }
          figCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
          figCtx.clearRect(0, 0, f.w, f.h);
          figCtx.fillStyle = accent;
          figCtx.globalAlpha = 0.55;
          for (let i = 0; i < tree.pts.length; i++) {
            const [c, xs] = tree.pts[i],
              px = (c - f.x0) * f.sx;
            for (let j = 0; j < xs.length; j++) figCtx.fillRect(px, (f.y1 - xs[j]) * f.sy, 1, 1);
          }
          figCtx.globalAlpha = 1;
          figCacheKey = fk;
        }
        f.ctx.drawImage(figCanvas, f.l, f.t, f.w, f.h);
        f.line([[S.cx, f.y0], [S.cx, f.y1]], { color: S.cy ? "muted" : "ink", width: 1.5, dash: S.cy ? [4, 4] : [] });
      },
      pick(x, y, box) {
        box.play(false);
        box.S.cy = 0;
        setC(box, x, 0);
      },
    },
  },
  step(dt, box) {
    angle += dt * 0.25;
    [box.S.cx, box.S.cy] = cardioid(angle);
    if (++stepTick % 6 === 0) box.sync();
  },
  drag(x, y, box, phase) {
    if (phase === "start") {
      const f = under(box, x, y);
      if (!f) return true;
      const c = [box.S.cx, box.S.cy],
        near = (p) => Math.hypot(f.X(p[0]) - x, f.Y(p[1]) - y) < 22;
      grab = { id: f.id, x, y, x0: x, y0: y, what: f.id === "m" ? (near(c) ? "c" : "pan") : near(z0) && box.S.orbit ? "z" : "pan" };
      return true;
    }
    if (!grab) return;
    const f = frameOf(box, box.g, panes(box).find((p) => p[0] === grab.id));
    if (phase === "move") {
      if (grab.what === "c") setC(box, f.ix(x), f.iy(y));
      else if (grab.what === "z") z0 = [f.ix(x), f.iy(y)];
      else {
        const v = views[grab.id];
        v.x -= (x - grab.x) * f.u;
        v.y += (y - grab.y) * f.u;
      }
      Object.assign(grab, { x, y });
      box.redraw();
      return;
    }
    // a tap chooses c on the left plane and the start of the orbit on the right one
    if (Math.hypot(x - grab.x0, y - grab.y0) < 5) {
      if (grab.id === "m") setC(box, f.ix(x), f.iy(y));
      else z0 = [f.ix(x), f.iy(y)];
    }
    grab = null;
    box.save();
    box.redraw();
  },
  wheel(f, x, y, box) {
    const p = under(box, x, y) || frameOf(box, box.g, panes(box)[0]),
      v = views[p.id],
      r = Math.max(4e-5, Math.min(4, v.r / f)),
      q = r / v.r,
      a = p.ix(x),
      b = p.iy(y);
    Object.assign(v, { x: a + (v.x - a) * q, y: b + (v.y - b) * q, r });
    box.save();
    box.redraw();
  },
  fit(box) {
    Object.assign(views.m, HOME.m);
    Object.assign(views.j, HOME.j);
    z0 = [0, 0];
    box.save();
  },
  readout({ S, t, fmtNum }) {
    const p = periodMemo(S.cx, S.cy, S.deg);
    return [
      ["c", `${fmtNum(S.cx, 4)} ${S.cy < 0 ? "−" : "+"} ${fmtNum(Math.abs(S.cy), 4)}i`],
      [t("r.julia"), t(p === 0 ? "r.dust" : "r.whole")],
      ...(p ? [[t("r.cycle"), p]] : []),
    ];
  },
  draw(g, box) {
    const { S, C, dpr } = box,
      c = [S.cx, S.cy];
    if (!colors) {
      // the set itself is dark in both themes
      const [dark, light] = [rgb(C.ink), rgb(C.surface)].sort((a, b) => a[0] + a[1] + a[2] - b[0] - b[1] - b[2]);
      colors = { inside: dark, c1: rgb(C.accent), c2: light, c3: rgb(C.tile2) };
    }
    const list = panes(box);
    for (const p of list) {
      const f = frameOf(box, g, p),
        id = p[0],
        isJulia = id === "j",
        cache = paneCache[id],
        W = Math.max(1, Math.round(f.w * dpr)),
        H = Math.max(1, Math.round(f.h * dpr)),
        key = `${W}|${H}|${f.x0}|${f.y1}|${f.u}|${dpr}|${S.deg}|${S.steps}|${S.look}|${themeVer}|${isJulia ? `${S.cx}|${S.cy}` : ""}`;
      if (cache.key !== key) {
        if (cache.cv.width !== W || cache.cv.height !== H) {
          cache.cv.width = W;
          cache.cv.height = H;
        }
        cache.ctx ||= cache.cv.getContext("2d");
        cache.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        paint(cache.ctx, { l: 0, t: 0, w: f.w, h: f.h, x0: f.x0, y1: f.y1, u: f.u, dpr }, { ...colors, c, deg: S.deg, steps: S.steps, look: S.look, turn: 0.1, julia: isJulia });
        cache.key = key;
      }
      g.ctx.drawImage(cache.cv, f.l, f.t, f.w, f.h);
      g.ctx.save();
      g.ctx.beginPath();
      g.ctx.rect(f.l, f.t, f.w, f.h);
      g.ctx.clip();
      if (S.axes) f.grid({ n: 6 });
      if (isJulia) {
        if (S.orbit) {
          const o = orbit(z0, c, S.deg, 80);
          f.line(o, { color: "surface", width: 4 });
          f.line(o, { color: "ink", width: 1.8 });
          o.forEach((q, i) => i && f.dot(...q, { r: 3.5, fill: "accent", width: 1.5 }));
          f.dot(...o[0], { r: 8, fill: "tile2" });
          f.text("z₀", ...o[0], { dx: 12, dy: -10, size: 14 });
        }
      } else {
        f.dot(...c, { r: 8, fill: "accent" });
        f.text("c", ...c, { dx: 12, dy: -10, size: 14 });
      }
      g.ctx.restore();
    }
    if (list.length > 1) {
      const [, l, t] = list[1];
      g.ctx.fillStyle = C.ink;
      l ? g.ctx.fillRect(l - 1.5, 0, 3, box.h) : g.ctx.fillRect(0, t - 1.5, box.w, 3);
    }
  },
});

function at(v, h) {
  return v.x === h.x && v.y === h.y && v.r === h.r ? "" : [v.x, v.y, v.r].map((n) => +n.toPrecision(8)).join(",");
}
function put(v, h, s) {
  const [x, y, r] = s.split(",").map(Number);
  Object.assign(v, h, s && [x, y, r].every(Number.isFinite) && r > 0 ? { x, y, r } : {});
}
