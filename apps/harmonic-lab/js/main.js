// Harmonic Lab · main.js
import { initBox } from "../../kit/box.js";
import { detent } from "../../kit/kit.js";
import STRINGS from "./strings.js";
import { N, KS, at, chain, coefficient, analyse, pack, unpack, cut, symmetry, distance } from "./model.js";

const START = "1:1,0;-2:0.5,0";
let c = unpack(START),
  time = 0,
  sketch = null, // points of the curve being drawn by hand
  drawn = null, // the last one, resampled: what the arrows try to remake
  used = c; // the arrows in play: those with |k| up to the chosen one
const TAU = 2 * Math.PI;
const schema = [
  { id: "arrow", type: "pad", polar: true, x: "m", y: "p", height: 190, label: (s) => `k.${s.k}`, color: (s) => color(s.k) },
  { id: "k", within: "arrow", type: "select", label: "p.k", options: KS.slice().sort((a, b) => a - b).map((v) => ({ v, label: `k.${v}` })), default: 1 },
  { id: "m", within: "arrow", type: "slider", label: "p.m", min: 0, max: 2, step: 0.01, decimals: 2, default: 1 },
  { id: "p", within: "arrow", type: "slider", label: "p.p", unit: "°", min: -180, max: 180, step: 1, decimals: 0, default: 0 },
  { id: "top", type: "stepper", label: "p.top", min: 1, max: N, step: 1, decimals: 0, default: N },
  { id: "speed", type: "slider", label: "p.speed", min: 0.1, max: 2, step: 0.1, decimals: 1, default: 0.6 },
  { id: "circles", type: "toggle", label: "lg.circles", default: true },
  { id: "arrows", type: "toggle", label: "lg.arrows", default: true },
  { id: "parts", type: "toggle", label: "lg.parts", default: false },
];
function pull(S) {
  const [x, y] = c[S.k] || [0, 0];
  S.m = +Math.hypot(x, y).toFixed(3);
  if (S.m) S.p = Math.round((Math.atan2(y, x) * 180) / Math.PI);
}
const COLORS = ["muted", "accent", "force", "pos", "ek", "vel", "acc"];
const color = (k) => COLORS[Math.abs(k)];
const colName = (k) => `var(--${color(k)})`;
const ORBIT_N = 720;
let pen = false,
  scale = 0, // the length at the top of the bars
  barHeld = false,
  barEls = [],
  orbit = [],
  orbitX = [],
  orbitY = [],
  curveMax = 0.5,
  termCount = 0,
  cVer = 0,
  orbitVer = 0,
  tip = [0, 0],
  tipTime = NaN,
  tipVer = -1,
  drawnX = null,
  drawnY = null,
  fitsDrawn = null,
  fitsKey = "";

function rebuildOrbit() {
  orbitVer++;
  orbit = new Array(ORBIT_N + 1);
  orbitX = new Array(ORBIT_N + 1);
  orbitY = new Array(ORBIT_N + 1);
  let r = 0;
  for (let i = 0; i <= ORBIT_N; i++) {
    const p = at(used, (i / ORBIT_N) * TAU),
      u = (2 * i) / ORBIT_N;
    orbit[i] = p;
    orbitX[i] = [u, p[0]];
    orbitY[i] = [u, p[1]];
    const ax = Math.abs(p[0]),
      ay = Math.abs(p[1]);
    if (ax > r) r = ax;
    if (ay > r) r = ay;
  }
  curveMax = r;
  let n = 0;
  for (let i = 0; i < KS.length; i++) {
    const q = used[KS[i]];
    if (q && Math.hypot(q[0], q[1]) >= 1e-9) n++;
  }
  termCount = n;
}
function setDrawn(pts) {
  drawn = pts;
  drawnX = pts ? pts.map((p, j) => [(2 * j) / pts.length, p[0]]) : null;
  drawnY = pts ? pts.map((p, j) => [(2 * j) / pts.length, p[1]]) : null;
}

const box = initBox({
  slug: "harmonic-lab",
  name: "Harmonic Lab",
  strings: STRINGS,
  schema,
  playing: true,
  plane: { x0: -2.2, x1: 2.2, y0: -2, y1: 2 },
  extra: { c: { get: () => (pack(c) === START ? "" : pack(c)), set: (s) => (c = unpack(s || START)) } },
  home() {
    const r = Math.max(0.5, curveMax);
    return { x0: -r * 1.25, x1: r * 1.25, y0: -r * 1.2, y1: r * 1.2 };
  },
  change(id, { S }) {
    if (id === "m" || id === "p") {
      c[S.k] = [S.m * Math.cos((S.p * Math.PI) / 180), S.m * Math.sin((S.p * Math.PI) / 180)];
      cVer++;
    } else pull(S);
    if (id === null) {
      setDrawn(null);
      cVer++;
    }
    if (!barHeld) scale = 0;
    if (id === null || id === "m" || id === "p" || id === "top" || !orbit.length) {
      used = cut(c, S.top);
      rebuildOrbit();
    }
  },
  step(dt, { S }) {
    time = (time + dt * S.speed * 2) % TAU;
  },
  restart: () => (time = 0),
  init(box) {
    // a bar is chosen, and pulled up or down: the length of its arrow. The scale stays still while it moves
    const bars = document.getElementById("spectrum");
    barEls = Array.from({ length: 2 * N + 1 }, (_, i) => {
      const k = i - N,
        btn = document.createElement("button"),
        bar = document.createElement("i"),
        span = document.createElement("span");
      btn.type = "button";
      btn.dataset.k = String(k);
      bar.style.setProperty("--c", colName(k));
      span.textContent = String(k).replace("-", "−");
      btn.append(bar, span);
      bars.append(btn);
      return { k, btn, bar };
    });
    let held = null;
    const pull = (e) => {
      const r = barEls[0].bar.getBoundingClientRect(),
        m = Math.max(0, Math.min(2, +(((r.bottom - e.clientY) / r.height) * scale).toFixed(2)));
      if (!held.moved && Math.abs(e.clientY - held.y) < 5) return;
      held.moved = true;
      box.S.m = m;
      box.changed("m");
      detent(bars, m / 2);
    };
    bars.addEventListener("pointerdown", (e) => {
      const b = e.target.closest("[data-k]");
      if (!b) return;
      bars.setPointerCapture(e.pointerId);
      held = { y: e.clientY };
      barHeld = true;
      box.S.k = Number(b.dataset.k);
      box.changed("k");
    });
    bars.addEventListener("pointermove", (e) => held && pull(e));
    const up = () => {
      held = null;
      barHeld = false;
      scale = 0;
      box.sync();
    };
    bars.addEventListener("pointerup", up);
    bars.addEventListener("pointercancel", up);
    bars.addEventListener("click", (e) => {
      // with the keyboard
      const b = !e.detail && e.target.closest("[data-k]");
      if (!b) return;
      box.S.k = Number(b.dataset.k);
      box.changed("k");
    });
    document.getElementById("fits").addEventListener("click", (e) => {
      const r = e.target.closest("[data-row]");
      if (!r) return;
      box.S.top = +r.dataset.row;
      box.changed("top");
    });
    const draw = document.getElementById("drawBtn");
    draw.addEventListener("click", () => {
      pen = !pen;
      draw.classList.toggle("on", pen);
      draw.setAttribute("aria-pressed", String(pen));
      if (pen) box.play(false);
      box.redraw();
    });
  },
  sync({ S, t, fmtNum, getLang }) {
    if (!document.getElementById("pane-data")?.hidden) {
      const m = symmetry(used);
      document.getElementById("sym").textContent = m === Infinity ? t("sy.circle") : m > 1 ? t("sy.turn", { m, a: fmtNum(360 / m, 360 % m ? 1 : 0) }) : t("sy.none");
      const fits = document.getElementById("fits");
      fits.hidden = !drawn;
      document.getElementById("nofit").hidden = !!drawn;
      if (drawn) {
        const fk = `${cVer}|${S.top}|${getLang()}`;
        if (fitsDrawn !== drawn || fitsKey !== fk) {
          fitsDrawn = drawn;
          fitsKey = fk;
          fits.innerHTML = `<thead><tr><th>${t("ft.k")}</th><th>${t("ft.n")}</th><th>${t("ft.err")}</th></tr></thead><tbody>${Array.from({ length: N }, (_, i) => i + 1).map((k) => `<tr data-row="${k}"${k === S.top ? ' class="cur"' : ""}><td>${k}</td><td>${2 * k + 1}</td><td>${fmtNum(distance(drawn, cut(c, k)), 3)}</td></tr>`).join("")}</tbody>`;
        }
      }
    }
    scale ||= Math.max(1, 1.15 * Math.max(0, ...Object.values(c).map((q) => Math.hypot(q[0], q[1]))));
    for (let i = 0; i < barEls.length; i++) {
      const { k, btn, bar } = barEls[i],
        on = k === S.k,
        q = c[k],
        h = q ? (100 * Math.hypot(q[0], q[1])) / scale : 0;
      btn.classList.toggle("on", on);
      btn.setAttribute("aria-pressed", String(on));
      bar.style.setProperty("--h", `${h}%`);
    }
  },
  handles: ({ S }) => (S.arrows && !pen ? chain(used, time).map(({ k, to }) => ({ id: k, x: to[0], y: to[1], r: 6 })) : []),
  // the tip of an arrow, dragged while time stands still, changes its coefficient
  move(k, x, y, box) {
    box.play(false);
    const link = chain(used, time).find((q) => q.k === k);
    if (link) c[k] = coefficient(k, time, x - link.from[0], y - link.from[1]);
    cVer++;
    used = cut(c, box.S.top);
    rebuildOrbit();
    setDrawn(null);
    scale = 0;
    box.S.k = k;
    pull(box.S);
    box.sync();
  },
  drag(x, y, box, phase) {
    if (!pen) return false;
    if (phase === "start") sketch = [[x, y]];
    else if (phase === "move") sketch.push([x, y]);
    else if (sketch) {
      if (sketch.length > 8) {
        setDrawn(resample(sketch, 256));
        c = analyse(drawn);
        cVer++;
        used = cut(c, box.S.top);
        rebuildOrbit();
        document.getElementById("drawBtn").click();
        time = 0;
        pull(box.S);
        box.changed("k");
        box.play(!box.calm());
      }
      sketch = null;
    }
    return true;
  },
  readout: ({ t, fmtNum }) => [["t", `${fmtNum(time / Math.PI, 2)}π`], [t("r.terms"), termCount]],
  // the shadows of the point on the two axes, over one lap; a press moves the time
  charts: Object.fromEntries(
    [["gx", 0, "x", "pos"], ["gy", 1, "y", "force"]].map(([id, i, name, color]) => [
      id,
      {
        range() {
          const r = Math.max(0.3, curveMax);
          return { x0: 0, x1: 2, y0: -r * 1.1, y1: r * 1.1, dx: 0.5, labelX: "t (π)", labelY: `${name}(t)` };
        },
        draw(f) {
          f.line([[0, 0], [2, 0]], { color: "ink", width: 1.5 });
          const dPts = i === 0 ? drawnX : drawnY;
          if (dPts) f.line(dPts, { color: "muted", width: 1.5, dash: [4, 4] });
          f.line(i === 0 ? orbitX : orbitY, { color, width: 3 });
          const u = time / Math.PI,
            p = tipTime === time && tipVer === orbitVer ? tip : at(used, time);
          f.line([[u, f.y0], [u, f.y1]], { color: "muted", width: 1.5 });
          f.dot(u, p[i], { r: 6, fill: "tile2" });
        },
        pick(x, y, box) {
          box.play(false);
          time = Math.max(0, Math.min(1.9999, x)) * Math.PI;
        },
      },
    ]),
  ),
  draw(g, { S, hot }) {
    g.grid({ n: 6 });
    if (sketch || pen) {
      if (sketch) g.line(sketch, { color: "accent", width: 4 });
      return;
    }
    if (drawn) g.line(drawn, { color: "ink", width: 1.5, dash: [5, 5], close: true });
    g.line(orbit, { color: "accent", width: 2, alpha: 0.35 });
    const links = chain(used, time),
      [x, y] = links.length ? links[links.length - 1].to : [0, 0];
    tip = [x, y];
    tipTime = time;
    tipVer = orbitVer;
    const stop = Math.floor((time / TAU) * ORBIT_N),
      done = orbit.slice(0, stop + 1);
    done.push(tip);
    g.line(done, { color: "accent", width: 4 });
    if (S.circles) for (const l of links) g.circle(...l.from, Math.hypot(...c[l.k]), { color: color(l.k), width: 1.2, alpha: 0.55 });
    if (S.arrows) for (const l of links) g.arrow(...l.from, ...l.to, { color: color(l.k), width: l.k === S.k ? 4 : 2.5 });
    if (S.parts) {
      g.line([[x, y], [x, 0]], { color: "muted", dash: [4, 4], width: 1.5 });
      g.line([[x, y], [0, y]], { color: "muted", dash: [4, 4], width: 1.5 });
      g.line([[0, 0], [x, 0]], { color: "pos", width: 5 });
      g.line([[0, 0], [0, y]], { color: "force", width: 5 });
    }
    g.dot(x, y, { r: hot != null ? 9 : 7, fill: "tile2" });
  },
});

// n points at equal distances along a closed polyline: a curve drawn at any speed is walked at a steady one
function resample(p, n) {
  const q = [...p, p[0]],
    s = [0];
  for (let i = 1; i < q.length; i++) s.push(s[i - 1] + Math.hypot(q[i][0] - q[i - 1][0], q[i][1] - q[i - 1][1]));
  const out = [];
  for (let i = 0, j = 1; i < n; i++) {
    const u = (s.at(-1) * i) / n;
    while (j < s.length - 1 && s[j] < u) j++;
    const f = (u - s[j - 1]) / (s[j] - s[j - 1] || 1);
    out.push([q[j - 1][0] + f * (q[j][0] - q[j - 1][0]), q[j - 1][1] + f * (q[j][1] - q[j - 1][1])]);
  }
  return out;
}
