// Dynagraph · main.js
import { Frame, initBox } from "../../kit/box.js";
import { compile, EXPR_STRINGS } from "../../kit/expr.js";
import { store, sound, haptic, fmtNum } from "../../kit/kit.js";
import STRINGS from "./strings.js";
import { stretch, linear, focus, fixedPoints, mystery, differ, repeat } from "./model.js";

const START = { f: "x + 1", g: "x²/2", h: "sin x" };
const src = { ...START };
const fn = {}; // f, g, h as functions of a number
const bad = {};
const fnVer = { f: 0, g: 0, h: 0 };
let metaF = { line: null, fix: [] };
let secret = null, // the game: { src, f, mine (the function of the player), tries: [{ text, at }], won, seen }
  solved = [0, 0, 0]; // functions found at each level, on this device
const make = (text) => {
  const e = compile(text, ["x"]);
  if (e.names.length) throw Object.assign(new Error("name"), { code: "name", name: e.names[0] });
  const env = { x: 0 };
  return (x) => {
    env.x = x;
    return e.f(env);
  };
};
function updateMetaF() {
  fnVer.f++;
  metaF = bad.f ? { line: null, fix: [] } : { line: linear(fn.f), fix: fixedPoints(fn.f).slice(0, 4).map((v) => +v.toFixed(2)) };
}
function use(k, text) {
  src[k] = text;
  try {
    fn[k] = make(text);
    bad[k] = null;
  } catch (e) {
    fn[k] = () => NaN;
    bad[k] = e;
  }
  if (k === "f") updateMetaF();
  else fnVer[k]++;
}
Object.keys(START).forEach((k) => use(k, START[k]));

const say = (v) => (Number.isFinite(v) ? fmtNum(v, 2) : "–");
const schema = [
  {
    id: "at", type: "formula",
    parts: (s) => [
      "f(", { id: "x" }, ") = ", { text: " ", color: "accent" },
      ...(s.g ? ["\ng(", { id: s.link ? "x" : "x2" }, ") = ", { text: " ", color: "force" }] : []),
    ],
  },
  { id: "x", within: "at", type: "slider", label: "p.x", min: -8, max: 8, step: 0.05, decimals: 2, default: 1 },
  { id: "x2", within: "at", type: "slider", label: "p.x2", min: -8, max: 8, step: 0.05, decimals: 2, default: 2, showWhen: (s) => s.g && !s.link },
  { id: "g", type: "toggle", label: "p.g", default: false },
  { id: "link", type: "toggle", label: "p.link", default: true, showWhen: (s) => s.g },
  { id: "h", type: "seg", label: "p.h", options: ["no", "f", "g"].map((v) => ({ v, label: `h.${v}` })), default: "no" },
  { id: "level", type: "seg", label: "p.level", options: [0, 1, 2].map((v) => ({ v, label: `l.${v}` })), default: 0, group: "game" },
  { id: "every", type: "slider", label: "p.every", min: 0.25, max: 2, step: 0.25, decimals: 2, default: 0.5, level: "more" },
  { id: "all", type: "toggle", label: "lg.all", default: false },
  { id: "trace", type: "toggle", label: "lg.trace", default: true },
  { id: "cart", type: "toggle", label: "lg.cart", default: false },
];
const view = { x: 0, u: 46 }; // centre of the axes, px per unit
const TRAIL_MAX = 160;
const trail = { buf: new Array(TRAIL_MAX), head: 0, count: 0, now: "" };
const clearTrail = () => {
  trail.head = 0;
  trail.count = 0;
  trail.now = "";
};
const allCache = { f: null, g: null, h: null };
let dir = 1,
  grabbed = null,
  stepTick = 0;
const $ = (id) => document.getElementById(id);
const inputs = (S) => [["f", S.x], ...(S.g ? [["g", S.link ? S.x : S.x2]] : [])];
const color = { f: "accent", g: "force", h: "vel" };

function syncAt(S, updateToks = false) {
  const fm = document.querySelector('[data-ctl-id="at"] .fm');
  if (!fm) return;
  const outs = fm.querySelectorAll('span[style*="color"]');
  if (outs[0]) {
    const s = say(fn.f(S.x));
    if (outs[0].textContent !== s) outs[0].textContent = s;
  }
  if (outs[1]) {
    const s = say(fn.g(S.link ? S.x : S.x2));
    if (outs[1].textContent !== s) outs[1].textContent = s;
  }
  if (updateToks) {
    for (const el of fm.querySelectorAll(".tok")) {
      const txt = fmtNum(S[el.dataset.id], 2);
      if (el.textContent !== txt) el.textContent = txt;
    }
  }
}

initBox({
  slug: "dynagraph",
  name: "Dynagraph",
  strings: { it: { ...EXPR_STRINGS.it, ...STRINGS.it }, en: { ...EXPR_STRINGS.en, ...STRINGS.en } },
  schema,
  plane: null,
  extra: Object.fromEntries(Object.keys(START).map((k) => [`${k}x`, { get: () => (src[k] === START[k] ? "" : src[k]), set: (s) => use(k, s || START[k]) }])),
  init(box) {
    for (const k of Object.keys(START))
      document.getElementById(`in-${k}`).addEventListener("input", (e) => {
        use(k, e.target.value);
        clearTrail();
        box.changed(k);
      });
    solved = solved.map((_, i) => +store.getJSON("solved", [])[i] || 0);
    const refresh = () => {
      clearTrail();
      box.sync();
      box.redraw();
    };
    $("hide").addEventListener("click", () => {
      if (secret) {
        fn.f = secret.mine;
        secret = null;
        updateMetaF();
        return refresh();
      }
      let text = mystery(box.S.level);
      while (text === src.f) text = mystery(box.S.level);
      secret = { src: text, f: make(text), mine: fn.f, tries: [], won: false, seen: false };
      fn.f = secret.f;
      updateMetaF();
      box.S.x = 1;
      $("guess").value = "";
      refresh();
    });
    $("form").addEventListener("submit", (e) => {
      e.preventDefault();
      const text = $("guess").value.trim();
      if (!secret || secret.won || !text) return;
      try {
        const f = make(text),
          at = differ(secret.f, f);
        $("oops").textContent = "";
        secret.tries.push({ text, at, his: at === null ? 0 : secret.f(at), yours: at === null ? 0 : f(at) });
        if (at === null) {
          secret.won = true;
          if (!secret.seen) solved[box.S.level]++;
          store.setJSON("solved", solved);
          sound("done");
          haptic("on");
        } else {
          box.S.x = at; // go and look where they differ
          sound("stop");
        }
        refresh();
      } catch (err) {
        $("oops").textContent = err.code === "name" ? box.t("e.name", { n: err.name }) : box.t(`ex.${err.code || "end"}`);
      }
    });
    $("reveal").addEventListener("click", () => {
      secret.seen = true;
      refresh();
    });
  },
  change(id) {
    if (id === null && secret) {
      secret = null;
      use("f", src.f);
    }
    if (!["x", "x2", "trace", "all"].includes(id)) clearTrail();
  },
  sync(box) {
    const { S, t } = box;
    syncAt(S);
    game(box);
    for (const k of Object.keys(START)) {
      const el = document.getElementById(`in-${k}`),
        e = bad[k];
      if (document.activeElement !== el && el.value !== src[k]) el.value = src[k];
      el.toggleAttribute("aria-invalid", !!e);
      document.getElementById(`er-${k}`).textContent = !e ? "" : e.code === "name" ? t("e.name", { n: e.name }) : t(`ex.${e.code}`);
      el.closest(".fx").classList.toggle("off", k === "g" ? !S.g && S.h !== "g" : k === "h" && S.h === "no");
    }
    const { line, fix } = metaF;
    $("facts").textContent = secret || bad.f ? "" : line ? (line.a === 1 ? t(line.b ? "n.shift" : "n.same", { b: line.b }) : t(line.a === 0 ? "n.flat" : "n.line", { a: line.a, b: line.b })) : fix.length ? t("n.fix", { p: fix.join("; ").replace(/-/g, "−") }) : t("n.nofix");
  },
  step(dt, box) {
    const { S } = box,
      lim = Math.min(8, (box.w / 2 / view.u) * 0.9);
    let x = S.x + dir * dt * 1.6;
    if (Math.abs(x) > lim) dir = -Math.sign(x);
    S.x = Math.max(-8, Math.min(8, x));
    syncAt(S, true);
    if (++stepTick >= 6) {
      stepTick = 0;
      if (!$("pane-data")?.hidden) syncChain(box);
    }
  },
  handles(box) {
    const r = rows(box);
    return inputs(box.S).map(([k, x]) => ({ id: k, px: X(box, x), py: r[0], r: 12 }));
  },
  move(id, x, y, box) {
    const v = Math.max(-8, Math.min(8, Math.round((view.x + (x - box.w / 2) / view.u) * 20) / 20));
    box.play(false);
    box.S[id === "g" && !box.S.link ? "x2" : "x"] = v;
    syncAt(box.S, true);
    if (!$("pane-data")?.hidden) syncChain(box);
  },
  drag(x, y, box, phase) {
    if (phase === "start") grabbed = x;
    else if (phase === "move") {
      view.x -= (x - grabbed) / view.u;
      grabbed = x;
    }
    return true;
  },
  wheel(f, x, y, box) {
    const at = view.x + (x - box.w / 2) / view.u,
      u = Math.max(6, Math.min(400, view.u * f));
    view.x = at + ((view.x - at) * view.u) / u;
    view.u = u;
    box.redraw();
  },
  fit: () => Object.assign(view, { x: 0, u: 46 }),
  charts: {
    // f again and again: up to the graph, across to the line y = x, and so on
    web: {
      key: ({ S }) => `${fnVer.f}|${S.x}|${bad.f ? 1 : 0}|${secret ? (secret.won ? 1 : 2) : 0}`,
      range({ S }) {
        if (bad.f || (secret && !secret.won)) return null;
        const list = repeat(fn.f, S.x).filter((v) => Math.abs(v) < 60),
          m = Math.min(12, Math.max(4, ...list.map((v) => Math.abs(v) * 1.15)));
        return { x0: -m, x1: m, y0: -m, y1: m, labelX: "xₙ", labelY: "xₙ₊₁" };
      },
      draw(f, { S }) {
        f.line([[f.x0, 0], [f.x1, 0]], { width: 1 });
        f.line([[0, f.y0], [0, f.y1]], { width: 1 });
        f.line([[f.x0, f.x0], [f.x1, f.x1]], { color: "muted", width: 1.5, dash: [5, 4] });
        f.curve((x) => {
          const y = fn.f(x);
          return Math.abs(y) < 1e3 ? y : NaN;
        }, { color: "accent", width: 3 });
        const list = repeat(fn.f, S.x, 30),
          pts = [[list[0], 0]];
        for (let i = 1; i < list.length; i++) pts.push([list[i - 1], list[i]], [list[i], list[i]]);
        f.line(pts, { color: "force", width: 1.8 });
        f.dot(S.x, 0, { r: 6, fill: "tile2" });
      },
      pick(x, y, box) {
        box.play(false);
        box.S.x = Math.max(-8, Math.min(8, Math.round(x * 20) / 20));
        box.changed("x");
      },
    },
  },
  readout({ S, fmtNum, t }) {
    const n = (v) => (Number.isFinite(v) ? fmtNum(v, 2) : t("r.none"));
    const out = inputs(S).flatMap(([k, x]) => [[`${k}(${n(x)})`, n(fn[k](x))]]);
    if (S.h !== "no") out.push([`h(${S.h}(x))`, n(fn.h(fn[S.h](S.h === "g" && !S.link ? S.x2 : S.x)))]);
    if (!secret || secret.won) {
      const st = stretch(fn.f, S.x);
      out.push([t("r.stretch"), Number.isFinite(st) ? "×" + fmtNum(st, 2) : t("r.none")]);
    }
    return out;
  },
  draw(g, box) {
    const { S, C, w } = box,
      { ctx } = g,
      r = rows(box),
      x = (v) => X(box, v);
    // the maps: input axis r[0], outputs on r[1], and h from r[1] to r[2]
    const maps = inputs(S).map(([k, v]) => ({ k, v, f: fn[k], a: 0 }));
    if (S.h !== "no") {
      const v = fn[S.h](S.h === "g" && !S.link ? S.x2 : S.x);
      maps.push({ k: "h", v, f: fn.h, a: 1 });
    }
    if (S.all) {
      const step = Math.max(S.every, Math.ceil((6 / view.u) / S.every) * S.every),
        lo = Math.ceil((view.x - w / 2 / view.u - 1) / step),
        hi = view.x + w / 2 / view.u + 1;
      ctx.save();
      ctx.lineWidth = 1.5;
      ctx.globalAlpha = 0.4;
      for (const m of maps) {
        const key = `${fnVer[m.k]}|${view.x}|${view.u}|${w}|${step}`;
        let c = allCache[m.k];
        if (!c || c.key !== key) {
          const segs = [];
          for (let i = lo; i * step < hi; i++) {
            const a = i * step,
              b = m.f(a);
            if (!Number.isFinite(b)) continue;
            const xb = x(b);
            if (Math.abs(xb) < 1e5) segs.push(x(a), xb);
          }
          c = allCache[m.k] = { key, segs };
        }
        const { segs } = c;
        if (!segs.length) continue;
        const ya = r[m.a],
          yb = r[m.a + 1];
        ctx.strokeStyle = g.color(color[m.k]);
        ctx.beginPath();
        for (let j = 0; j < segs.length; j += 2) {
          ctx.moveTo(segs[j], ya);
          ctx.lineTo(segs[j + 1], yb);
        }
        ctx.stroke();
      }
      ctx.restore();
      const line = maps[0].k === "f" && metaF.line,
        p = line && focus(line);
      if (p) {
        const y = r[1] + (r[0] - r[1]) * p.y;
        if (y > r[0] - 200 && y < r[1] + 200) g.dot(x(p.x), y, { r: 6, fill: "surface" });
      }
    }
    if (S.trace) {
      const now = maps.map((m) => m.v).join();
      if (now !== trail.now) {
        const entry = maps.map(({ k, v, f, a }) => ({ k, v, o: f(v), a }));
        if (trail.count < TRAIL_MAX) {
          trail.buf[(trail.head + trail.count) % TRAIL_MAX] = entry;
          trail.count++;
        } else {
          trail.buf[trail.head] = entry;
          trail.head = (trail.head + 1) % TRAIL_MAX;
        }
        trail.now = now;
      }
      if (trail.count) {
        ctx.save();
        ctx.lineWidth = 1.5;
        const BUCKETS = 8;
        for (let b = 0; b < BUCKETS; b++) {
          const start = Math.floor((b * trail.count) / BUCKETS),
            end = Math.floor(((b + 1) * trail.count) / BUCKETS);
          if (start >= end) continue;
          ctx.globalAlpha = (0.45 * ((start + end) * 0.5 + 0.5)) / trail.count;
          for (let mi = 0; mi < maps.length; mi++) {
            const k = maps[mi].k;
            ctx.strokeStyle = g.color(color[k]);
            ctx.beginPath();
            let any = false;
            for (let i = start; i < end; i++) {
              const m = trail.buf[(trail.head + i) % TRAIL_MAX][mi];
              if (!m || !Number.isFinite(m.o)) continue;
              const xb = x(m.o);
              if (Math.abs(xb) >= 1e5) continue;
              ctx.moveTo(x(m.v), r[m.a]);
              ctx.lineTo(xb, r[m.a + 1]);
              any = true;
            }
            if (any) ctx.stroke();
          }
        }
        ctx.restore();
      }
    }
    r.forEach((y, i) => {
      if (i === 2 && S.h === "no") return;
      const f = new Frame(ctx, C, { l: 0, t: y - 20, w, h: 40 }, { x0: view.x - w / 2 / view.u, x1: view.x + w / 2 / view.u, y0: -1, y1: 1 });
      f.line([[f.x0, 0], [f.x1, 0]], { width: 2.5 });
      const ticks = [0.1, 0.2, 0.5, 1, 2, 5, 10, 20].find((d) => d * view.u > 34) || 50;
      ctx.font = '12px "Space Mono", monospace';
      ctx.textAlign = "center";
      ctx.fillStyle = C.muted;
      for (let v = Math.ceil(f.x0 / ticks); v * ticks <= f.x1; v++) {
        const px = f.X(v * ticks),
          tall = v ? 5 : 9;
        ctx.fillStyle = C.ink;
        ctx.fillRect(px - 0.75, y - tall, 1.5, 2 * tall);
        ctx.fillStyle = C.muted;
        ctx.fillText(box.fmtNum(v * ticks, ticks < 1 ? 1 : 0), px, i ? y + 24 : y - 15);
      }
      const name = i === 0 ? "x" : i === 1 ? (S.g ? "f(x), g(x)" : "f(x)") : `h(${S.h}(x))`;
      g.text(name, 14, y, { dy: i ? 42 : -32, size: 14 });
    });
    for (const { k, v, f, a } of maps) {
      const o = f(v);
      if (!Number.isFinite(v)) continue;
      if (Number.isFinite(o)) g.arrow(x(v), r[a], Math.max(-2000, Math.min(w + 2000, x(o))), r[a + 1], { color: color[k], width: 4, head: 12 });
      if (!a) g.dot(x(v), r[0], { r: box.hot === k ? 14 : 12, fill: "tile2" });
      else g.dot(x(v), r[1], { r: 7, fill: color[S.h] });
      if (Number.isFinite(o)) g.dot(x(o), r[a + 1], { r: 8, fill: color[k] });
    }
    if (S.cart && !(secret && !secret.won)) cartesian(g, box, maps); // the usual graph would give the game away
  },
});

function X(box, v) {
  return box.w / 2 + (v - view.x) * view.u;
}
// heights of the axes: two, or three when there is h; the box with the ordinary graphs takes the foot of the stage
function rows(box) {
  const h = box.h - box.up,
    // keep clear of the numbers in the corner
    top = Math.min(190, h * 0.3),
    foot = h - 52 - (box.S.cart ? cartSize(box) : 0),
    n = box.S.h === "no" ? 1 : 2;
  const step = Math.min(230, (foot - top) / n);
  return [top, top + step, top + 2 * step];
}
const cartSize = (box) => Math.min(230, (box.h - box.up) * 0.38);
function cartesian(g, box, maps) {
  const s = cartSize(box),
    f = box.frame({ l: box.w / 2 - s / 2, t: box.h - box.up - s - 4, w: s, h: s }, { x0: -5, x1: 5, y0: -5, y1: 5 });
  f.begin();
  f.grid({ labels: false, dx: 1, dy: 1 });
  f.line([[-5, -5], [5, 5]], { color: "muted", width: 1, dash: [4, 4] });
  for (const m of maps)
    f.curve((x) => {
      const y = m.f(x);
      return Math.abs(y) < 200 ? y : NaN;
    }, { color: color[m.k], width: 2.5 });
  for (const m of maps) {
    const y = m.f(m.v);
    if (Number.isFinite(y)) f.dot(m.v, y, { r: 5, fill: color[m.k] });
  }
  f.end();
}

// ---------- the Data tab: the game with its table of guesses, and what happens when f is repeated
function syncChain(box) {
  const { S, t, fmtNum } = box,
    open = !secret || secret.won,
    n = (v) => (Number.isFinite(v) ? fmtNum(v, 2).replace(/[.,]00$/, "") : t("r.none"));
  if (!open || bad.f) {
    $("chain").innerHTML = "";
    $("fate").textContent = !open ? t("rp.hidden") : "";
    return;
  }
  // the chain x, f(x), f(f(x))…
  const list = repeat(fn.f, S.x);
  $("chain").innerHTML = list.length ? `<thead><tr><th>n</th><th>xₙ</th><th>xₙ − xₙ₋₁</th></tr></thead><tbody>${list.map((v, i) => `<tr><td>${i}</td><td>${fmtNum(v, 4)}</td><td>${i ? fmtNum(v - list[i - 1], 4) : ""}</td></tr>`).join("")}</tbody>` : "";
  const a = list.at(-1),
    long = repeat(fn.f, S.x, 400),
    end = long.at(-1),
    fEnd = fn.f(end);
  $("fate").textContent = Math.abs(fn.f(S.x) - S.x) < 1e-9 ? t("rp.still", { x: n(S.x) }) : long.length < 401 ? t(Number.isFinite(fEnd) ? "rp.away" : "rp.stop", { x: n(end) }) : Math.abs(fEnd - end) < 1e-6 * (1 + Math.abs(end)) ? t("rp.fixed", { x: fmtNum(end, 3) }) : Math.abs(fn.f(fEnd) - end) < 1e-6 * (1 + Math.abs(end)) ? t("rp.two", { a: fmtNum(end, 3), b: fmtNum(fEnd, 3) }) : Math.abs(a) > 1e6 || Math.abs(end) > 1e3 ? t("rp.away") : t("rp.wild");
}
function game(box) {
  const { S, t, fmtNum } = box,
    n = (v) => (Number.isFinite(v) ? fmtNum(v, 2).replace(/[.,]00$/, "") : t("r.none"));
  $("in-f").closest(".fx").hidden = !!secret;
  $("er-f").hidden = !!secret;
  $("hidden").hidden = !secret;
  if ($("pane-data")?.hidden) return;
  $("hide").textContent = t(secret ? "my.stop" : "my.start");
  $("form").hidden = !secret || secret.won;
  $("reveal").hidden = !secret || secret.won || secret.seen;
  $("score").textContent = t("my.score", { n: solved[S.level] });
  $("told").textContent = !secret ? t("my.how") : secret.won ? t("my.won", { f: secret.src, n: secret.tries.length }) : secret.seen ? t("my.seen", { f: secret.src }) : t("my.on");
  const esc = (s) => s.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);
  $("tries").innerHTML = !secret?.tries.length
    ? ""
    : `<thead><tr><th>${t("my.guess")}</th><th>x</th><th>${t("my.yours")}</th><th>${t("my.his")}</th></tr></thead><tbody>${secret.tries.map((q) => (q.at === null ? `<tr class="cur"><td>${esc(q.text)}</td><td colspan="3">${t("my.right")}</td></tr>` : `<tr><td>${esc(q.text)}</td><td>${n(q.at)}</td><td>${n(q.yours)}</td><td>${n(q.his)}</td></tr>`)).join("")}</tbody>`;
  syncChain(box);
}
