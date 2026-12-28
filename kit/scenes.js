// lab-kit · scenes.js (Kit 1.5)
// A lab with several scenes on the engine of a box (DESIGN.md §22). Each scene is an object with its own controls, view, step,
// graphs and questions; this file builds the panel (Controls, Graphs, Predict), keeps the clock and the records, draws the
// other scenes as pictures, and hides what a question asks about until it has an answer.
// Must never import outside kit/.
import { initBox, Frame } from "./box.js";
import { icon, t, sound, toast } from "./kit.js";
import { stageViews, drawSmall } from "./stage.js";
import { toHTML, drawMath } from "./mathtext.js";
import { createPredict, PREDICT_STRINGS, valueAt } from "./predict.js";

export const SCENE_STRINGS = {
  it: { "sc.graphs": "Grafici", "sc.scenes": "Scene", "sc.speed": "Velocità del tempo", "sc.hidden": "Prima rispondi alla domanda: i grafici sono nascosti.", "sc.read": "Tieni premuto su un grafico per leggere i valori.", "sc.empty": "Premi Avvia: il grafico si disegna da solo." },
  en: { "sc.graphs": "Graphs", "sc.scenes": "Scenes", "sc.speed": "Speed of time", "sc.hidden": "Answer the question first: the graphs are hidden.", "sc.read": "Press on a graph to read its values.", "sc.empty": "Press Play: the graph draws itself." },
};

const node = (tag, cls = "", html = "") => {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (html) n.innerHTML = html;
  return n;
};
const i18n = (tag, key, cls = "") => {
  const n = node(tag, cls);
  n.dataset.i18n = key;
  return n;
};

/** What a scene has recorded: rows [t, …values], thinned out when they become many, never cut. */
export class Trace {
  constructor(max = 1400) {
    this.max = max;
    this.clear();
  }
  clear() {
    this.rows = [];
    this.gap = 1 / 60;
  }
  push(time, values) {
    const { rows } = this,
      last = rows[rows.length - 1];
    if (last && time < last.t - 1e-9) this.clear();
    if (last && time - last.t < this.gap * 0.98) return;
    this.rows.push({ t: time, ...values });
    if (this.rows.length > this.max) {
      this.rows = this.rows.filter((_, i) => i % 2 === 0);
      this.gap *= 2;
    }
  }
  of(key) {
    return this.rows.filter((r) => Number.isFinite(r[key])).map((r) => [r.t, r[key]]);
  }
}

/** The range of a chart that holds these values and zero, with some air, never flatter than `least`. */
export function rangeOf(values, least = 1, zero = true) {
  let lo = zero ? 0 : Infinity,
    hi = zero ? 0 : -Infinity;
  for (const v of values) {
    if (!Number.isFinite(v)) continue;
    if (v < lo) lo = v;
    if (v > hi) hi = v;
  }
  if (!Number.isFinite(lo)) [lo, hi] = [0, least];
  if (hi - lo < least) {
    const add = least - (hi - lo);
    if (lo < 0 && hi <= 0) lo -= add;
    else hi += add;
  }
  const air = (hi - lo) * 0.1;
  return [lo < 0 || !zero ? lo - air : 0, hi > 0 || !zero ? hi + air : 0];
}

/**
 * Bars drawn on the view, bottom left, over the console: rows [{ label, value, color, parts? }], all on one scale. parts: a
 * list of { value, color } one after the other. max: the scale of a row with another unit. Signed values go left and right of zero.
 */
export function drawBars(g, box, rows, { title = "", max = null, digits = 1, width = 210 } = {}) {
  if (box.mini || !rows.length || (box.w < 560 && box.h - box.up < 330)) return; // no room: the numbers are in the readout
  const { ctx, C } = g,
    phone = box.w < 560,
    w = Math.min(phone ? 158 : width, box.w * 0.46),
    rowH = phone ? 19 : 23,
    top = title ? 22 : 8,
    h = top + rows.length * rowH + 6,
    // beside the names of the other scenes when they come this far down
    x = (box.pics?.y ?? 0) > box.h - box.up - h - 12 ? box.pics.x + 8 : phone ? 8 : 16,
    y = box.h - box.up - h - (phone ? 6 : 10),
    sum = (r) => (r.parts ? r.parts.reduce((s, p) => s + Math.abs(p.value), 0) : Math.abs(r.value)),
    big = Math.max(1e-9, max ?? Math.max(...rows.filter((r) => !r.max).map(sum), 0)),
    neg = rows.some((r) => (r.parts || [r]).some((p) => p.value < -1e-6 * big)),
    lab = Math.max(...rows.map((r) => ((ctx.font = '700 12px "Space Mono", monospace'), ctx.measureText(r.label.replace(/[_{}\\]/g, "")).width))) + 14,
    num = phone ? 0 : 50,
    x0 = x + lab + 4,
    room = w - lab - num - 12,
    zero = neg ? x0 + room / 2 : x0,
    scaleOf = (r) => (neg ? room / 2 : room) / (r.max || big);
  if (y < 40) return;
  ctx.save();
  ctx.globalAlpha = 0.93;
  ctx.fillStyle = C.surface;
  ctx.fillRect(x, y, w, h);
  ctx.globalAlpha = 1;
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = C.ink;
  ctx.strokeRect(x, y, w, h);
  if (title) drawMath(ctx, title, x + 8, y + 15, { size: 11, color: C.muted });
  rows.forEach((r, i) => {
    const yy = y + top + i * rowH;
    drawMath(ctx, r.label, x + 8, yy + 13, { size: 12, color: C.ink, weight: 700 });
    const k = scaleOf(r);
    let up = zero,
      down = zero;
    for (const p of r.parts || [r]) {
      const len = Math.min(Math.abs(p.value) * k, neg ? room / 2 : room);
      ctx.fillStyle = g.color(p.color || r.color);
      const l = p.value >= 0 ? up : down - len;
      ctx.fillRect(l, yy + 3, len, rowH - 9);
      if (len > 1) ctx.strokeRect(l, yy + 3, len, rowH - 9);
      if (p.value >= 0) up += len;
      else down -= len;
    }
    ctx.beginPath();
    ctx.moveTo(zero, yy);
    ctx.lineTo(zero, yy + rowH - 3);
    ctx.stroke();
    if (num) drawMath(ctx, box.fmtNum(r.value ?? sum(r), digits), x + w - 6, yy + 13, { size: 11, align: "right", color: C.ink });
  });
  ctx.restore();
}

/**
 * lab: { slug, name, version, strings, scenes: [scene], speeds: [0.25, 0.5, 1], menu, schema (controls of the whole lab) }
 * scene: {
 *   id, icon,                      // its name is the string "s.<id>", its hint "h.<id>"
 *   schema: [],                    // its controls. live: true → a change does not start the scene again (toggles never do, unless fresh: true)
 *   legend: [{ key, color }],      // toggles of the schema shown in the legend; their label is that of the control
 *   presets: [{ label, set }],     // each starts from the defaults of the scene
 *   plane: {…} | (S, box) => ({…}),
 *   wide: true,                    // its view may go under the pictures of the other scenes
 *   auto: true | (S) => …,         // runs as soon as it opens, or a preset is chosen
 *   reset(S, box), step(dt, S, box), over(S), time(),
 *   change(id, S, box),            // a live control changed
 *   draw(g, S, box),               // box.veil: a question is waiting, hide what gives it away; box.mini: a small picture
 *   readout(S, box),               // rows [label, value, given]: given ones stay in view during a question
 *   log(S) → { key: value },       // recorded at each step
 *   graphs: [{ id, title, unit, lines: [{ key, color, label, dash }], least, x1 }],
 *   page(root, box) → sync(),      // more things for the Graphs tab
 *   charts: {},                    // charts of its own (kit/box.js), on canvases made in page()
 *   handles, move, drop, tap, drag, hover: as in kit/box.js, with S before box,
 *   questions: [], asks: [],       // kit/predict.js
 * }
 */
export function initScenes(lab) {
  const { scenes } = lab,
    by = Object.fromEntries(scenes.map((s) => [s.id, s])),
    speeds = lab.speeds || [0.25, 0.5, 1],
    $ = (id) => document.getElementById(id);
  const schema = [
    { id: "scene", type: "seg", label: "sc.scenes", options: scenes.map((s) => ({ v: s.id, label: `s.${s.id}` })), default: scenes[0].id },
    { id: "speed", type: "seg", label: "sc.speed", options: speeds.map((v) => ({ v, label: `${v}×` })), default: lab.speed ?? 1 },
    ...scenes.flatMap((s) => s.schema.map((c) => ({ ...c, group: s.id }))),
    ...(lab.schema || []),
  ];
  const owner = new Map(scenes.flatMap((s) => s.schema.map((c) => [c.id, s])));
  const defaults = (s) => s.schema.filter((c) => c.default !== undefined).map((c) => `${c.id}=${typeof c.default === "boolean" ? +c.default : c.default}`).join("&");
  const full = (s, set) => {
    const p = new URLSearchParams(defaults(s));
    for (const [k, v] of new URLSearchParams(set || "")) p.set(k, v);
    return p.toString();
  };
  const strings = { it: { ...SCENE_STRINGS.it, ...PREDICT_STRINGS.it, ...lab.strings.it }, en: { ...SCENE_STRINGS.en, ...PREDICT_STRINGS.en, ...lab.strings.en } };

  // ---- the page: the console, the legend and the panel, from the scenes
  const views = document.querySelector("[data-views]"),
    quick = document.querySelector(".quick"),
    setup = $("pane-setup"),
    graphs = $("pane-graphs"),
    ask = $("pane-predict"),
    traces = Object.fromEntries(scenes.map((s) => [s.id, new Trace()])),
    charts = {},
    pages = [];
  views.dataset.bind = "scene";
  if (scenes.length > 3) views.dataset.many = "";
  let probe = null; // the instant read on the graphs
  for (const s of scenes) {
    const b = node("button");
    b.type = "button";
    b.dataset.view = s.id;
    b.dataset.ic = s.icon;
    b.append(i18n("span", `s.${s.id}`, "t"));
    views.append(b);
    for (const { key, color } of s.legend || []) {
      const c = s.schema.find((q) => q.id === key),
        l = node("button", "lg", `<i class="sw" style="--c: var(--${color})"></i>`);
      l.type = "button";
      l.dataset.key = key;
      l.dataset.only = s.id;
      l.append(i18n("span", c.label));
      quick.append(l);
    }
    const room = node("div");
    room.dataset.only = s.id;
    if (s.presets?.length) {
      const row = node("div", "presets slide");
      row.setAttribute("role", "group");
      row.dataset.i18nAria = "box.try";
      for (const p of s.presets) {
        const q = i18n("button", p.label, "btn");
        q.type = "button";
        q.dataset.preset = full(s, p.set);
        q.dataset.keep = "";
        row.append(q);
      }
      room.append(row);
    }
    const ctl = node("div");
    ctl.dataset.controls = s.id;
    room.append(ctl);
    if (s.note) room.append(i18n("p", s.note, "note"));
    setup.append(room);

    const page = node("div");
    page.dataset.only = s.id;
    page.append(i18n("p", "sc.hidden", "note veiled"));
    const open = node("div", "unveiled");
    page.append(open);
    for (const q of s.graphs || []) {
      const head = node("div", "gh"),
        cv = node("canvas", "boxchart");
      head.append(i18n("b", q.title));
      const keys = node("span", "gk");
      for (const l of q.lines) {
        if (!l.label) continue;
        const k = l.label in strings.it ? i18n("span", l.label) : node("span", "", toHTML(l.label));
        if (l.dash) k.classList.add("dash");
        k.style.setProperty("--c", `var(--${l.color})`);
        keys.append(k);
      }
      head.append(keys);
      cv.id = `g-${s.id}-${q.id}`;
      cv.setAttribute("role", "img");
      cv.dataset.i18nAria = q.title;
      cv.style.height = `${q.height || 150}px`;
      open.append(head, cv);
      charts[cv.id] = graph(s, q);
    }
    if (s.graphs?.length) open.append(i18n("p", "sc.read", "note"));
    if (s.page) pages.push([s, s.page(open)]);
    Object.assign(charts, s.charts ? Object.fromEntries(Object.entries(s.charts).map(([id, c]) => [id, veil(s, c)])) : {});
    graphs.append(page);
  }
  const speedSeg = document.querySelector('[data-bind="speed"]');
  if (speedSeg)
    for (const v of speeds) {
      const b = node("button", "", { 0.25: "¼×", 0.5: "½×" }[v] || `${v}×`);
      b.type = "button";
      b.dataset.v = v;
      speedSeg.append(b);
    }

  let box = null,
    predict = null,
    now = scenes[0],
    tab = "setup",
    fresh = new Set();
  const cur = () => now,
    runs = () => !!(typeof now.auto === "function" ? now.auto(box.S) : now.auto);

  function veil(s, c) {
    return { ...c, range: (b) => (now !== s || b.veil ? null : c.range(b)) };
  }
  function graph(s, q) {
    return veil(s, {
      range(b) {
        const rows = traces[s.id].rows,
          end = Math.max(typeof q.x1 === "function" ? q.x1(b.S) : q.x1 ?? 5, rows.length ? rows[rows.length - 1].t : 0),
          vals = [];
        for (const r of rows) for (const l of q.lines) if (!l.when || l.when(b.S)) vals.push(r[l.key]);
        const [y0, y1] = rangeOf(vals, q.least ?? 1);
        return { x0: 0, x1: end, y0, y1, labelX: "t (s)", labelY: q.unit };
      },
      draw(f, b) {
        const tr = traces[s.id];
        if (f.y0 < 0 && f.y1 > 0) f.line([[f.x0, 0], [f.x1, 0]], { width: 1.2 });
        if (q.area) {
          const pts = tr.of(q.area);
          if (pts.length > 1) f.line([[pts[0][0], 0], ...pts, [pts[pts.length - 1][0], 0]], { fill: q.lines.find((l) => l.key === q.area).color, width: 0, alpha: 0.18 });
        }
        for (const l of q.lines) if (!l.when || l.when(b.S)) f.line(tr.of(l.key), { color: l.color, width: l.width || 2.5, dash: l.dash || [] });
        const last = tr.rows[tr.rows.length - 1],
          at = probe !== null && last ? Math.min(probe, last.t) : null;
        if (at !== null) {
          f.line([[at, f.y0], [at, f.y1]], { width: 1.5 });
          let k = 0;
          for (const l of q.lines) {
            if (l.when && !l.when(b.S)) continue;
            const v = valueAt(tr.of(l.key), at);
            if (v === null) continue;
            f.dot(at, v, { r: 4, fill: l.color });
            const left = at > (f.x0 + f.x1) / 2;
            f.text(b.fmtNum(v, q.digits ?? 2), at, f.y1, { dx: left ? -7 : 7, dy: 14 + 14 * k++, align: left ? "right" : "left", color: l.color });
          }
        } else if (last) for (const l of q.lines) if ((!l.when || l.when(b.S)) && Number.isFinite(last[l.key])) f.dot(last.t, last[l.key], { r: 3.5, fill: l.color, width: 1.5 });
      },
      pick(x) {
        probe = Math.max(0, x);
        clearTimeout(graph.off);
        graph.off = setTimeout(() => ((probe = null), box.redraw(true)), 4000);
      },
    });
  }

  // ---- the clock
  function restart(s = now) {
    traces[s.id].clear();
    probe = null;
    s.reset(box.S, box);
    record(s);
  }
  function record(s = now) {
    if (s.log) traces[s.id].push(s.time(), s.log(box.S));
  }
  function advance(dt) {
    if (now.over?.(box.S)) return;
    now.step(dt, box.S, box);
    record();
  }
  function hint() {
    const h = document.querySelector(".canvas-wrap .hint");
    if (!h) return;
    const key = `h.${now.id}`;
    if (h.dataset.i18n !== key) {
      h.dataset.i18n = key;
      h.textContent = t(key);
    }
    h.classList.toggle("away", used.has(now.id) || !!box.veil);
  }
  const used = new Set();
  const used1 = () => {
    if (used.has(now.id)) return;
    used.add(now.id);
    hint();
  };
  function enter(id, first) {
    const s = by[id] || scenes[0];
    if (s === now && !first) return;
    if (predict.P.phase === "ask") {
      // a question left without an answer: the scene finds its own values again
      put(predict.P.mine);
      fresh.delete(now.id);
    }
    predict.leave();
    now = s;
    if (!fresh.has(s.id)) {
      fresh.add(s.id);
      restart(s);
    }
    box.view.k = 1;
    box.fit();
    box.play(runs() && !box.calm() && !s.over?.(box.S));
    hint();
    if (tab === "predict") predict.ask(predict.firstOpen());
    syncPage();
  }
  function syncPage() {
    for (const n of document.querySelectorAll("[data-only]")) n.hidden = !n.dataset.only.split(" ").includes(now.id);
    for (const n of document.querySelectorAll(".veiled")) n.hidden = !box.veil;
    for (const n of document.querySelectorAll(".unveiled")) n.hidden = !!box.veil;
    if (!box.veil) for (const [s, sync] of pages) if (s === now) sync?.(box.S, box);
  }

  const wrap = (name) => (...a) => now[name]?.(...a);
  let quiet = false; // a change made by a question
  ask.innerHTML = "";
  ask.append(node("div"));
  /** Puts values back in the state, with nothing else happening. */
  const put = (set) => {
    const p = new URLSearchParams(set);
    for (const c of schema) if (p.has(c.id)) box.S[c.id] = typeof c.default === "boolean" ? p.get(c.id) === "1" : typeof c.default === "number" ? Number(p.get(c.id)) : p.get(c.id);
  };
  const qhost = {
    root: ask.firstChild,
    sketch: node("canvas", "boxchart qsketch"),
    scene: cur,
    sceneBy: (id) => by[id],
    restart,
    advance,
    time: () => now.time(),
    trace: (key) => traces[now.id].of(key),
    apply(set) {
      quiet = true;
      box.set(full(now, set), true);
      quiet = false;
      box.fit();
    },
    explore: () => tabs("setup"),
    snap: (id = now.id) => new URLSearchParams(by[id].schema.filter((c) => c.default !== undefined).map((c) => [c.id, String(typeof c.default === "boolean" ? +box.S[c.id] : box.S[c.id])])).toString(),
    link(own, mine) {
      const was = qhost.snap();
      sending = own;
      put(mine);
      const l = box.link();
      put(was);
      sending = "";
      return l;
    },
  };
  const tabs = (id) => document.querySelector(`.tab[data-tab="${id}"]`)?.click();
  let sending = "",
    waiting = "", // a question that came with a link
    begun = false;
  // the canvas of the sketch must be in the page before the engine looks for the charts
  qhost.sketch.id = "qsketch";
  qhost.root.append(qhost.sketch);
  const takeWaiting = () => {
    const w = waiting;
    waiting = "";
    if (!w || !predict.setCustom(w)) return;
    const { scene } = predict.P.custom;
    if (scene !== now.id) {
      box.S.scene = scene;
      box.changed("scene");
    }
    tabs("predict");
    predict.ask(0);
  };

  const start = {
    ...lab,
    strings,
    schema,
    plane: { x0: -5, x1: 5, y0: -4, y1: 4 },
    // the other scenes and the legend cover part of the stage: what the scene shows goes beside them or below them,
    // whichever leaves it larger
    home(b) {
      const p = typeof now.plane === "function" ? now.plane(b.S, b) : now.plane,
        at = $("cv").getBoundingClientRect(),
        end = (sel) => {
          const n = document.querySelector(`.canvas-wrap ${sel}`),
            r = n?.offsetWidth ? n.getBoundingClientRect() : null;
          return r ? { x: r.right - at.left, y: r.bottom - at.top } : { x: 0, y: 0 };
        },
        w = at.width,
        h = at.height - (b.up || 0),
        pics = end(".pics"),
        key = end(".kit-legend");
      b.pics = pics;
      if (w < 200 || h < 100 || now.wide || !pics.x) return p;
      const L = pics.x + 12,
        T = Math.max(pics.y, key.y) + 6,
        pw = p.x1 - p.x0,
        ph = p.y1 - p.y0,
        beside = Math.min((w - L) / pw, h / ph),
        below = Math.min(w / pw, (h - T) / ph);
      return below > beside ? { ...p, y1: p.y1 + T / below } : { ...p, x0: p.x0 - L / beside };
    },
    extra: {
      ask: {
        get: () => sending,
        set: (v) => (waiting = v),
      },
      ...(lab.extra || {}),
    },
    menu: lab.menu,
    step(dt, b) {
      if (now.over?.(b.S)) {
        b.play(false);
        if (predict.P.phase === "run") predict.tick();
        return;
      }
      advance(dt * b.S.speed);
      predict.tick();
    },
    stepOnce: () => advance(1 / 30),
    press(b) {
      if (b.veil) return predict.check();
      if (!b.running && now.over?.(b.S)) restart();
      used1();
      b.play();
    },
    restart() {
      if (box.veil) return;
      restart();
      if (predict.P.phase === "run") predict.leave();
    },
    change(id, b) {
      if (!begun) return;
      if (id === "scene") return enter(b.S.scene);
      if (id === "speed") return;
      if (id === null) {
        if (quiet) return;
        predict.leave();
        fresh = new Set();
        const was = now;
        now = by[b.S.scene];
        if (was !== now) enter(now.id, true);
        else {
          fresh.add(now.id);
          restart();
          b.play(runs() && !b.calm());
          syncPage();
        }
        return void (waiting && takeWaiting());
      }
      const c = schema.find((q) => q.id === id);
      if (owner.get(id) !== now) return;
      if (predict.P.on && !(now.legend || []).some((l) => l.key === id)) predict.leave();
      if (c?.live || (c?.type === "toggle" && !c.fresh)) now.change?.(id, b.S, b);
      else restart();
      syncPage();
    },
    sync: () => begun && syncPage(),
    handles: (b) => predict?.handles(b.g) || (b.veil ? [] : now.handles?.(b.S, b) || []),
    move(id, x, y, b, e) {
      if (id === "answer") return predict.move(x, y, b.g);
      used1();
      now.move?.(id, x, y, b.S, b, e);
    },
    drop: (id, b, e) => (id === "answer" ? sound("on") : now.drop?.(id, b.S, b, e)),
    tap: (x, y, b, e) => !b.veil && (used1(), now.tap?.(x, y, b.S, b, e)),
    drag(x, y, b, phase, e) {
      if (b.veil) return false;
      const r = now.drag?.(x, y, b.S, b, phase, e);
      if (r && phase === "start") used1();
      return r;
    },
    hover: (x, y, b) => !b.veil && now.hover?.(x, y, b.S, b),
    key: (e, b) => wrap("key")(e, b.S, b),
    readout: (b) => (now.readout?.(b.S, b) || []).map(([k, v, given]) => [toHTML(k), b.veil && !given ? "?" : v]),
    draw(g, b) {
      now.draw(g, b.S, b);
      predict?.draw(g, b);
    },
    charts: { ...charts, qsketch: { range: (b) => predict?.chart.range(b) ?? null, draw: (f, b) => predict.chart.draw(f, b), pick: (...a) => predict.chart.pick(...a) } },
    csv(b) {
      const { rows } = traces[now.id],
        keys = rows.length ? Object.keys(rows[0]) : [];
      return { headers: keys, rows: rows.map((r) => keys.map((k) => r[k])), decimals: 5, name: `${lab.slug}-${now.id}` };
    },
    init(b) {
      box = b;
      now = by[b.S.scene] || scenes[0];
      predict = createPredict({ ...qhost, box });
    },
  };
  initBox(start);
  begun = true;
  for (const b of document.querySelectorAll(".tab[data-tab]"))
    b.addEventListener("click", () => {
      const was = tab;
      tab = b.dataset.tab;
      if (tab === "predict" && was !== "predict" && !predict.P.on) predict.ask(predict.firstOpen());
      // away from a question that has no answer yet, the scene is free again
      else if (tab !== "predict" && predict.P.phase === "ask") {
        const { mine } = predict.P;
        predict.leave();
        qhost.apply(mine);
        restart();
      }
      hint();
      syncPage();
    });
  enter(now.id, true);
  takeWaiting();
  new MutationObserver(() => {
    if (predict.P.on) predict.render();
    hint();
  }).observe(document.documentElement, { attributes: true, attributeFilter: ["lang"] });

  // ---- the other scenes as pictures
  stageViews({
    inks: Object.fromEntries(scenes.map((s) => [s.id, [1.25, ["--tile2", "--accent", "--vel", "--force"]]])),
    draw(view, to) {
      const s = by[view];
      if (!fresh.has(view)) {
        fresh.add(view);
        restart(s);
      }
      return drawSmall(to, {
        zoom: 1,
        begin(ctx, w, h, d) {
          const Z = 3; // drawn three times as large and shrunk: the arrows keep their proportions
          ctx.setTransform(d / Z, 0, 0, d / Z, 0, 0);
          const p = typeof s.plane === "function" ? s.plane(box.S, box) : s.plane,
            W = w * Z,
            H = h * Z,
            k = Math.max(Math.min(W / (p.x1 - p.x0), H / (p.y1 - p.y0)), 1e-6) * (s.close || 1.15),
            cx = (p.x0 + p.x1) / 2,
            cy = (p.y0 + p.y1) / 2;
          begin.g = new Frame(ctx, box.C, { l: 0, t: 0, w: W, h: H }, { x0: cx - W / 2 / k, x1: cx + W / 2 / k, y0: cy - H / 2 / k, y1: cy + H / 2 / k });
          begin.box = { ...box, w: W, h: H, up: 0, g: begin.g, mini: true, veil: false, hot: null };
        },
        draw: () => s.draw(begin.g, box.S, begin.box),
        end() {},
      });
    },
  });
  syncPage();
  box.fit();
  let size = "";
  new ResizeObserver(() => {
    const s = `${box.w}×${box.h}`;
    if (s !== size && box.view.k === 1) requestAnimationFrame(() => box.fit());
    size = s;
  }).observe($("cv"));
  box.redraw(true);
  return Object.assign(box, { predict, scene: cur, toast, icon });
}
const begin = {};
