// lab-kit · controls.js (Kit 1.4)
// Controls that look like the thing they change (DESIGN.md §6, "Which control"): a dial for an angle, a number to drag inside
// its equation, a pad for two numbers that make one point, blocks to count, a band for an interval. A slider is for the rest.
// kit/schema.js builds them from a control schema; each function here also works alone. Must never import outside kit/.
import { t, fmtNum, parseNum, sound, haptic, detent, readColors, onTheme, fitCanvas } from "./kit.js";

/** Types that hold one number, like a slider: same links, same limits. */
export const NUMERIC = ["slider", "dial", "stepper", "number"];
/** Types that show the numbers of other controls and hold nothing themselves. */
export const COMPOSITE = ["formula", "pad", "band"];

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
/** The nearest value a control can take: on its step, counted from min, inside its limits. */
export function snap(c, v) {
  const lo = c.min ?? -Infinity,
    hi = c.max ?? Infinity;
  if (c.step) {
    const from = Number.isFinite(lo) ? lo : 0;
    v = from + Math.round((v - from) / c.step) * c.step;
  }
  return +clamp(v, lo, hi).toFixed(6);
}
/** Where v is between the limits, 0 to 1. */
export const share = (c, v) => (c.max > c.min ? clamp((v - c.min) / (c.max - c.min), 0, 1) : 0);
/** An angle brought back between min and max of a dial that goes all the way round. */
export function wrap(c, v) {
  const turn = c.max - c.min;
  return c.min + ((((v - c.min) % turn) + turn) % turn);
}
/** How many units a drag of dx px is worth. Few steps: a fixed width each. Thousands: fine when slow, coarse when fast. */
export function dragUnits(c, dx, speed = 1) {
  const steps = (c.max - c.min) / (c.step || (c.max - c.min) / 200);
  if (steps <= 400) return (dx / clamp(280 / steps, 1.5, 14)) * (c.step || (c.max - c.min) / 200);
  return ((dx * (c.max - c.min)) / 500) * clamp(speed / 0.8, 0.02, 1);
}
/** A key pressed on a control: the new value, or null when the key is not for it. */
export function keyValue(c, v, e) {
  const step = c.step || (c.max - c.min) / 100,
    big = Math.max(step, (c.max - c.min) / 10),
    by = { ArrowRight: step, ArrowUp: step, ArrowLeft: -step, ArrowDown: -step, PageUp: big, PageDown: -big }[e.key];
  if (by) return snap(c, c.turn ? wrap(c, v + by * (e.shiftKey ? 10 : 1)) : v + by * (e.shiftKey ? 10 : 1));
  return e.key === "Home" ? c.min : e.key === "End" ? c.max : null;
}
const written = (c, v) => (c.fmt ? c.fmt(v) : fmtNum(v, c.decimals ?? 2, c.unit || ""));
const node = (tag, cls, more = {}) => Object.assign(document.createElement(tag), { className: cls }, more);
function speak(el, c, v, label) {
  el.setAttribute("aria-label", label);
  el.setAttribute("aria-valuemin", c.min);
  el.setAttribute("aria-valuemax", c.max);
  el.setAttribute("aria-valuenow", v);
  el.setAttribute("aria-valuetext", written(c, v));
}
const name = (c, translate, state) => translate(typeof c.label === "function" ? c.label(state) : c.label || c.id);

// ---------- a number typed in place of the one you touched
function typeIn(el, c, value, set, seed = null) {
  if (el.parentElement.querySelector(".tok-in")) return;
  const init = seed != null ? seed : fmtNum(value, c.decimals ?? 2).replace("−", "-");
  const box = node("input", "tok-in", { type: "text", inputMode: "decimal", autocomplete: "off", value: init });
  box.setAttribute("aria-label", el.getAttribute("aria-label") || "");
  box.style.width = `${Math.max(5, box.value.length + 2)}ch`;
  let over = false;
  const done = (keep) => {
    if (over) return;
    over = true;
    const v = parseNum(box.value);
    box.remove();
    el.hidden = false;
    if (!keep) return;
    if (Number.isFinite(v)) {
      set(snap(c, c.turn ? wrap(c, v) : v));
      sound("pick");
    } else sound("stop");
  };
  el.hidden = true;
  el.after(box);
  box.focus();
  if (seed != null) box.setSelectionRange(init.length, init.length);
  else box.select();
  box.addEventListener("blur", () => done(true));
  box.addEventListener("keydown", (e) => {
    e.stopPropagation();
    if (e.key !== "Enter" && e.key !== "Escape") return;
    done(e.key === "Enter");
    el.focus?.();
  });
}

// ---------- a number to drag sideways: the token of the formulas, and the value under a dial or a pad
// get() → { c, v, label }, set(value). One listener for the whole box, so its contents can be rebuilt during a drag
function scrubber(root, find, set) {
  let held = null;
  root.addEventListener("pointerdown", (e) => {
    const el = e.target.closest(".tok");
    if (!el || !root.contains(el) || e.button) return;
    const q = find(el);
    held = { id: el.dataset.id, x0: e.clientX, x: e.clientX, ms: e.timeStamp, raw: q.v, from: q.v, moved: false, el };
    root.setPointerCapture(e.pointerId);
    e.preventDefault(); // no text selection
    el.focus({ preventScroll: true });
    mark(root, held.id, true);
  });
  root.addEventListener("pointermove", (e) => {
    if (!held) return;
    if (!held.moved && Math.abs(e.clientX - held.x0) < 4) return;
    const el = root.querySelector(`.tok[data-id="${held.id}"]`),
      { c } = find(el || held.el),
      dx = e.clientX - (held.moved ? held.x : held.x0),
      speed = Math.abs(dx) / Math.max(1, e.timeStamp - held.ms);
    held.moved = true;
    root.classList.add("dragging");
    held.x = e.clientX;
    held.ms = e.timeStamp;
    held.raw = clamp(held.raw + dragUnits(c, dx, e.shiftKey ? speed / 10 : speed), c.min ?? -Infinity, c.max ?? Infinity);
    const v = snap(c, held.raw);
    if (v !== held.from) {
      held.from = v;
      set(held.id, v);
      detent(root, share(c, v));
    }
  });
  const end = (e) => {
    if (!held) return;
    const was = held;
    held = null;
    mark(root, was.id, false);
    root.classList.remove("dragging");
    const el = root.querySelector(`.tok[data-id="${was.id}"]`);
    if (e.type === "pointerup" && !was.moved && el) {
      const { c, v } = find(el);
      typeIn(el, c, v, (n) => set(was.id, n));
    }
  };
  root.addEventListener("pointerup", end);
  root.addEventListener("pointercancel", end);
  root.addEventListener("keydown", (e) => {
    const el = e.target.closest?.(".tok");
    if (!el) return;
    const { c, v } = find(el);
    if (e.key === "Enter" || /^[\d.,-]$/.test(e.key)) {
      e.preventDefault();
      e.stopPropagation();
      return typeIn(el, c, v, (n) => set(el.dataset.id, n), e.key === "Enter" ? null : e.key);
    }
    const n = keyValue(c, v, e);
    if (n === null) return;
    e.preventDefault();
    e.stopPropagation();
    if (n !== v) set(el.dataset.id, n);
  });
}
function mark(root, id, on) {
  for (const el of root.querySelectorAll(".tok")) el.classList.toggle("held", on && el.dataset.id === id);
}
function token(c, more = {}) {
  const el = node("span", "tok");
  el.dataset.id = c.id;
  el.tabIndex = 0;
  el.setAttribute("role", "slider");
  if (more.color || c.color) el.style.setProperty("--tok", `var(--${more.color || c.color})`);
  return el;
}

/**
 * An equation whose numbers are the controls. parts(state) → a list of
 *   "text" · { id } a number · { id, sign: true } with its sign as an operation (+ 3, − 3) · { id, neg: true } the opposite
 *   number, for x − h · { sup: [parts] } · { sub: [parts] } · { frac: [[parts], [parts]] } · { text, color, dim }
 * find(id) gives the control of a number; set(id, value) changes it.
 */
export function formula(root, { parts, label, find, state, set, translate = t }) {
  root.classList.add("formula");
  let shape = "";
  const top = node("div", "sl"),
    line = node("div", "fm"),
    help = node("p", "fm-help");
  if (label) root.append(top);
  root.append(line, help);
  const build = (list, into) => {
    for (const p of list) {
      if (typeof p === "string") into.append(node("span", "", { textContent: p }));
      else if (p.sup || p.sub) build(p.sup || p.sub, into.appendChild(document.createElement(p.sup ? "sup" : "sub")));
      else if (p.frac) {
        const f = into.appendChild(node("span", "fr"));
        p.frac.forEach((q) => build(q, f.appendChild(node("span", ""))));
      } else if (p.id) into.append(Object.assign(token(find(p.id), p), { _p: p }));
      else {
        const s = into.appendChild(node("span", p.dim ? "dim" : "", { textContent: p.text }));
        if (p.color) s.style.color = `var(--${p.color})`;
      }
    }
  };
  function sync() {
    const list = parts(state) || [],
      now = JSON.stringify(list);
    if (label) top.textContent = translate(typeof label === "function" ? label(state) : label);
    help.textContent = translate("kit.scrub");
    if (now !== shape) {
      const focus = line.contains(document.activeElement) ? document.activeElement.dataset.id : null,
        held = line.querySelector(".tok.held")?.dataset.id;
      if (line.querySelector(".tok-in")) return; // a number is being typed
      shape = now;
      line.textContent = "";
      build(list, line);
      if (held) mark(root, held, true);
      if (focus) line.querySelector(`.tok[data-id="${focus}"]`)?.focus({ preventScroll: true });
    }
    for (const el of line.querySelectorAll(".tok")) {
      const c = find(el.dataset.id),
        v = state[c.id],
        p = el._p,
        shown = p.neg ? -v : v,
        text = p.sign || p.neg ? `${shown < 0 || (p.neg && !v) ? "− " : "+ "}${written(c, Math.abs(shown))}` : written(c, shown);
      if (el.textContent !== text) el.textContent = text;
      speak(el, c, v, name(c, translate, state));
    }
  }
  scrubber(root, (el) => ({ c: find(el.dataset.id), v: state[el.dataset.id] }), (id, v) => {
    root.classList.add("used");
    set(id, v);
  });
  sync();
  return { sync };
}

/**
 * A dial. With c.turn it is an angle: it goes all the way round, anticlockwise from the right as in maths, and points where
 * your finger is; c.axis: a direction without a sense (a polariser). Without, a knob: drag right or up for more.
 */
export function dial(root, { c, state, set, translate = t }) {
  root.classList.add("dial");
  if (c.turn) root.classList.add("turn");
  if (c.big) root.classList.add("big");
  const label = node("span", "dl"),
    face = node("div", "face"),
    foot = node("div", "dv"),
    tok = token(c);
  tok.setAttribute("aria-hidden", "true"); // the face says it
  tok.tabIndex = -1;
  face.tabIndex = 0;
  face.setAttribute("role", "slider");
  foot.append(tok);
  root.append(label, face, foot);
  const at = (r, deg) => `${(32 + r * Math.cos((deg * Math.PI) / 180)).toFixed(2)} ${(32 - r * Math.sin((deg * Math.PI) / 180)).toFixed(2)}`;
  const arc = (r, a, b) => `M${at(r, a)}A${r} ${r} 0 ${Math.abs(b - a) > 180 ? 1 : 0} ${b > a ? 0 : 1} ${at(r, b)}`;
  const deg = (v) => (c.turn ? v * (c.perTurn ? 360 / c.perTurn : 1) : 225 - 270 * share(c, v));
  const ticks = c.turn ? Array.from({ length: 12 }, (_, i) => `M${at(i % 3 ? 27 : 25.5, i * 30)}L${at(30.5, i * 30)}`).join("") : Array.from({ length: 11 }, (_, i) => `M${at(i % 5 ? 28 : 26.5, 225 - 27 * i)}L${at(31, 225 - 27 * i)}`).join("");
  face.innerHTML = `<svg viewBox="0 0 64 64" aria-hidden="true"><path class="tk" d="${ticks}"/><circle class="sh" cx="34" cy="34" r="22"/><circle class="cap" cx="32" cy="32" r="22"/><path class="fill"/><path class="def"/><path class="hand"/></svg>`;
  const [fill, def, hand] = ["fill", "def", "hand"].map((k) => face.querySelector(`.${k}`));
  if (c.default != null) def.setAttribute("d", `M${at(30, deg(c.default))}L${at(35, deg(c.default) + 5)}L${at(35, deg(c.default) - 5)}Z`);
  function sync() {
    const v = state[c.id],
      a = deg(v);
    label.textContent = name(c, translate, state);
    if (tok.textContent !== written(c, v)) tok.textContent = written(c, v);
    speak(face, c, v, name(c, translate, state));
    if (c.turn) {
      const b = Math.abs(a) >= 359.9 ? Math.sign(a) * 359.9 : a;
      fill.setAttribute("d", Math.abs(b) < 0.5 || c.axis ? "" : `M32 32L${at(13, 0)}${arc(13, 0, b).replace(/^M[^A]+/, "")}Z`);
      const tip = `M${at(21, a)}L${at(12, a + 24)}L${at(12, a - 24)}Z`;
      hand.setAttribute("d", c.axis ? `M${at(20, a + 180)}L${at(20, a)}` : `M32 32L${at(14, a)}${tip}`);
    } else {
      fill.setAttribute("d", "");
      hand.setAttribute("d", `M${at(5, a)}L${at(20, a)}`);
    }
  }
  const put = (v) => {
    if (v === state[c.id]) return;
    set(c.id, v);
    detent(face, share(c, v));
  };
  let held = null;
  const angle = (e) => {
    const r = face.getBoundingClientRect();
    return (Math.atan2(r.top + r.height / 2 - e.clientY, e.clientX - r.left - r.width / 2) * 180) / Math.PI;
  };
  const point = (e) => {
    const k = c.perTurn ? c.perTurn / 360 : 1;
    let v = snap(c, wrap(c, angle(e) * k));
    // it clicks into the quarters
    const q = 90 * k,
      near = Math.round(v / q) * q;
    if (!e.shiftKey && Math.abs(v - near) < 4 * k && near >= c.min && near <= c.max) v = near;
    put(v);
  };
  face.addEventListener("pointerdown", (e) => {
    if (e.button) return;
    face.setPointerCapture(e.pointerId);
    e.preventDefault();
    face.focus({ preventScroll: true });
    root.classList.add("held");
    held = { x: e.clientX, y: e.clientY, raw: state[c.id] };
    haptic("pick");
    if (c.turn) point(e);
  });
  face.addEventListener("pointermove", (e) => {
    if (!held) return;
    if (c.turn) return point(e);
    held.raw = clamp(held.raw + ((e.clientX - held.x + held.y - e.clientY) / (e.shiftKey ? 1600 : 180)) * (c.max - c.min), c.min, c.max);
    Object.assign(held, { x: e.clientX, y: e.clientY });
    put(snap(c, held.raw));
  });
  const up = () => {
    held = null;
    root.classList.remove("held");
  };
  face.addEventListener("pointerup", up);
  face.addEventListener("pointercancel", up);
  face.addEventListener("dblclick", () => c.default != null && put(c.default));
  face.addEventListener("keydown", (e) => {
    if (e.key === "Enter") return typeIn(tok, c, state[c.id], put);
    const v = keyValue(c, state[c.id], e);
    if (v === null) return;
    e.preventDefault();
    e.stopPropagation();
    put(v);
  });
  scrubber(foot, () => ({ c, v: state[c.id] }), (id, v) => set(id, v));
  sync();
  return { sync };
}

/** A whole number: − and +, and as many blocks as there are (up to 12) to press or run a finger over. */
export function stepper(root, { c, state, set, translate = t }) {
  root.classList.add("ctl", "stepper");
  const n = Math.round((c.max - c.min) / c.step) + 1,
    first = c.min >= 0 && c.step === 1 ? 1 : c.min, // blocks count from one
    count = c.step === 1 ? c.max - first + 1 : n,
    few = count <= 12;
  const label = node("div", "sl"),
    words = node("span", ""),
    out = node("b", ""),
    row = node("div", "sr"),
    less = node("button", "btn", { type: "button", textContent: "−" }),
    more = node("button", "btn", { type: "button", textContent: "+" }),
    mid = node("div", few ? "pips" : "big"),
    tok = few ? null : token(c);
  label.append(words, few ? out : "");
  if (few) {
    for (let i = 0; i < count; i++) mid.append(node("i", ""));
    mid.tabIndex = 0;
    mid.setAttribute("role", "slider");
  } else mid.append(tok);
  row.append(less, mid, more);
  root.append(label, row);
  const put = (v) => {
    v = snap(c, v);
    if (v === state[c.id]) return sound("stop");
    set(c.id, v);
    detent(row, share(c, v));
  };
  // held down, it goes on
  for (const [b, d] of [[less, -1], [more, 1]]) {
    b.dataset.kitSound = "";
    let timer = 0;
    const stop = () => clearTimeout(timer);
    b.addEventListener("click", (e) => (e.detail === 0 || !b._ran) && put(state[c.id] + d * c.step));
    b.addEventListener("pointerdown", (e) => {
      if (e.button) return;
      b._ran = false;
      const go = () => {
        b._ran = true;
        put(state[c.id] + d * c.step);
        if (!b.disabled) timer = setTimeout(go, 90);
      };
      timer = setTimeout(go, 420);
    });
    for (const ev of ["pointerup", "pointercancel", "pointerleave", "blur"]) b.addEventListener(ev, stop);
  }
  if (few) {
    const at = (e) => {
      const r = mid.getBoundingClientRect(),
        raw = Math.floor(((e.clientX - r.left) / r.width) * count),
        v = raw < 0 ? c.min : snap(c, first + clamp(raw, 0, count - 1) * c.step);
      if (v !== state[c.id]) put(v);
    };
    mid.addEventListener("pointerdown", (e) => {
      if (e.button) return;
      mid.setPointerCapture(e.pointerId);
      at(e);
    });
    mid.addEventListener("pointermove", (e) => e.buttons && at(e));
    mid.addEventListener("keydown", (e) => {
      const v = keyValue(c, state[c.id], e);
      if (v === null) return;
      e.preventDefault();
      e.stopPropagation();
      if (v !== state[c.id]) put(v);
    });
  } else scrubber(mid, () => ({ c, v: state[c.id] }), (id, v) => set(id, v));
  function sync() {
    const v = state[c.id],
      say = name(c, translate, state);
    words.textContent = say;
    out.textContent = written(c, v);
    if (tok) {
      if (tok.textContent !== written(c, v)) tok.textContent = written(c, v);
      speak(tok, c, v, say);
    } else {
      speak(mid, c, v, say);
      [...mid.children].forEach((p, i) => p.classList.toggle("on", first + i * c.step <= v + 1e-9));
    }
    less.disabled = v <= c.min;
    more.disabled = v >= c.max;
    less.setAttribute("aria-label", `${say} −`);
    more.setAttribute("aria-label", `${say} +`);
  }
  sync();
  return { sync };
}

/**
 * Two numbers that make one point: a small plane to drag in, with its two values under it (to drag or type, for the last
 * digits). c: { x, y: ids · polar: x is a length and y an angle in degrees · height · equal: same scale on both axes ·
 * room: { x0, x1, y0, y1 } a plane larger than where the point can go · color: a token, or (state) → token ·
 * draw(p, state): what lies behind the point; p = { ctx, X, Y, w, h, C, line(points, color, width, fill), dot(x, y, r, fill) } in units }
 */
export function pad(root, { c, find, state, set, translate = t }) {
  root.classList.add("ctl", "pad");
  const label = node("div", "sl"),
    cv = node("canvas", "pad-cv"),
    row = node("div", "pad-v"),
    A = find(c.x),
    B = find(c.y),
    toks = [A, B].map((k) => token(k)),
    names = [A, B].map(() => node("span", ""));
  const words = node("span", "");
  label.append(words);
  cv.setAttribute("aria-hidden", "true");
  if (c.height) cv.style.height = `${c.height}px`;
  toks.forEach((el, i) => {
    const s = node("span", "pv");
    s.append(names[i], el);
    row.append(s);
  });
  root.append(...(c.label ? [label] : []), cv, row);
  let C = null,
    m = null;
  function map(w, h) {
    // px from units and back, with room for the point at the edges
    const g = 12,
      box = c.room || (c.polar ? { x0: -A.max, x1: A.max, y0: -A.max, y1: A.max } : { x0: A.min, x1: A.max, y0: B.min, y1: B.max });
    let sx = (w - 2 * g) / (box.x1 - box.x0),
      sy = (h - 2 * g) / (box.y1 - box.y0);
    if (c.polar || c.equal) sx = sy = Math.min(sx, sy);
    const cx = (box.x0 + box.x1) / 2,
      cy = (box.y0 + box.y1) / 2;
    return { ...box, w, h, sx, sy, X: (x) => w / 2 + (x - cx) * sx, Y: (y) => h / 2 - (y - cy) * sy, ix: (p) => cx + (p - w / 2) / sx, iy: (p) => cy - (p - h / 2) / sy };
  }
  const tint = () => (typeof c.color === "function" ? c.color(state) : c.color) || "accent";
  const point = () => {
    const [a, b] = [state[A.id], state[B.id]];
    return c.polar ? [a * Math.cos((b * Math.PI) / 180), a * Math.sin((b * Math.PI) / 180)] : [a, b];
  };
  function paint() {
    const q = fitCanvas(cv);
    if (!q) return;
    C ||= readColors();
    const { ctx, w, h } = q;
    m = map(w, h);
    ctx.clearRect(0, 0, w, h);
    ctx.lineJoin = ctx.lineCap = "round";
    const line = (pts, color = "ink", width = 2, fill = null, dash = []) => {
      ctx.beginPath();
      pts.forEach(([x, y], i) => (i ? ctx.lineTo(m.X(x), m.Y(y)) : ctx.moveTo(m.X(x), m.Y(y))));
      if (fill) {
        ctx.fillStyle = C[fill] || fill;
        ctx.fill();
      }
      ctx.setLineDash(dash);
      ctx.strokeStyle = C[color] || color;
      ctx.lineWidth = width;
      if (width) ctx.stroke();
      ctx.setLineDash([]);
    };
    const dot = (x, y, r, fill, stroke = null) => {
      ctx.beginPath();
      ctx.arc(m.X(x), m.Y(y), r, 0, 7);
      ctx.fillStyle = C[fill] || fill;
      ctx.fill();
      if (!stroke) return;
      ctx.strokeStyle = C[stroke] || stroke;
      ctx.lineWidth = 2;
      ctx.stroke();
    };
    if (c.polar)
      for (const k of [0.25, 0.5, 0.75, 1]) {
        ctx.beginPath();
        ctx.arc(m.X(0), m.Y(0), k * A.max * m.sx, 0, 7);
        ctx.strokeStyle = C.gridline;
        ctx.lineWidth = 1;
        ctx.stroke();
      }
    if (m.x0 < 0 && m.x1 > 0) line([[0, m.y0], [0, m.y1]], "gridline", 1.5);
    if (m.y0 < 0 && m.y1 > 0) line([[m.x0, 0], [m.x1, 0]], "gridline", 1.5);
    c.draw?.({ ...m, ctx, C, line, dot }, state);
    const [x, y] = point();
    if (c.polar) {
      line([[0, 0], [x, y]], "ink", 6);
      line([[0, 0], [x, y]], tint(), 3);
    } else {
      line([[x, m.y0], [x, m.y1]], "ink", 1, null, [3, 4]);
      line([[m.x0, y], [m.x1, y]], "ink", 1, null, [3, 4]);
    }
    dot(x, y, held ? 11 : 9, tint(), "ink");
  }
  let held = null;
  const move = (e) => {
    const r = cv.getBoundingClientRect(),
      x = m.ix(e.clientX - r.left - cv.clientLeft - held.dx),
      y = m.iy(e.clientY - r.top - cv.clientTop - held.dy);
    let [a, b] = [x, y];
    if (c.polar) {
      a = Math.hypot(x, y);
      b = wrap(B, (Math.atan2(y, x) * 180) / Math.PI);
      if (a < A.max * 0.04) [a, b] = [0, state[B.id]];
    }
    a = snap(A, a);
    b = snap(B, b);
    if (a === state[A.id] && b === state[B.id]) return;
    state[B.id] = b; // both, then one call
    set(A.id, a, [A.id, B.id]);
  };
  cv.addEventListener("pointerdown", (e) => {
    if (e.button || !m) return;
    cv.setPointerCapture(e.pointerId);
    e.preventDefault();
    const r = cv.getBoundingClientRect(),
      [x, y] = point(),
      dx = e.clientX - r.left - cv.clientLeft - m.X(x),
      dy = e.clientY - r.top - cv.clientTop - m.Y(y);
    // taken near the point, it does not jump under the finger
    held = Math.hypot(dx, dy) < 26 ? { dx, dy } : { dx: 0, dy: 0 };
    haptic("pick");
    move(e);
    paint();
  });
  cv.addEventListener("pointermove", (e) => held && move(e));
  const up = () => {
    held = null;
    paint();
  };
  cv.addEventListener("pointerup", up);
  cv.addEventListener("pointercancel", up);
  scrubber(row, (el) => ({ c: find(el.dataset.id), v: state[el.dataset.id] }), (id, v) => set(id, v));
  new ResizeObserver(paint).observe(cv);
  onTheme(() => {
    C = null;
    paint();
  });
  function sync() {
    if (c.label) words.textContent = name(c, translate, state);
    [A, B].forEach((k, i) => {
      names[i].textContent = name(k, translate, state);
      if (toks[i].textContent !== written(k, state[k.id])) toks[i].textContent = written(k, state[k.id]);
      speak(toks[i], k, state[k.id], name(k, translate, state));
    });
    paint();
  }
  sync();
  return { sync };
}

/**
 * An interval: two ends to drag, and the piece between them, which moves whole. c: { min, max, step, ids: [the controls it
 * changes] }, get(state) → [from, to], put(state, from, to) writes them, min gap c.gap.
 */
export function band(root, { c, state, set, translate = t }) {
  root.classList.add("ctl", "band");
  const label = node("div", "sl"),
    words = node("span", ""),
    out = node("b", ""),
    track = node("div", "bt"),
    fill = node("div", "bf"),
    ends = [0, 1].map(() => node("div", "be"));
  label.append(words, out);
  track.append(fill, ...ends);
  root.append(label, track);
  ends.forEach((el) => {
    el.tabIndex = 0;
    el.setAttribute("role", "slider");
  });
  const gap = c.gap ?? c.step ?? 0;
  const put = (a, b) => {
    const was = c.get(state).join();
    c.put(state, snap(c, a), snap(c, b));
    if (c.get(state).join() === was) return;
    set(c.ids[0], state[c.ids[0]], c.ids);
    detent(track, share(c, a));
  };
  let held = null;
  const at = (e) => {
    const r = track.getBoundingClientRect();
    return c.min + clamp((e.clientX - r.left - 8) / (r.width - 16), 0, 1) * (c.max - c.min);
  };
  track.addEventListener("pointerdown", (e) => {
    if (e.button) return;
    const v = at(e),
      [a, b] = c.get(state),
      // a narrow band keeps a middle third to move it by
      near = Math.min((b - a) / 3, ((e.pointerType === "touch" ? 22 : 12) / track.clientWidth) * (c.max - c.min));
    const da = Math.abs(v - a),
      db = Math.abs(v - b);
    held = { part: Math.min(da, db) < near || v < a || v > b ? (da < db || (da === db && v < a) ? 0 : 1) : 2, v, a, b, x: e.clientX, live: e.pointerType !== "touch" };
    track.setPointerCapture(e.pointerId);
    root.classList.add("held");
  });
  track.addEventListener("pointermove", (e) => {
    if (!held) return;
    if (!held.live) {
      if (Math.abs(e.clientX - held.x) < 6) return;
      held.live = true;
    }
    const v = at(e),
      { a, b, part } = held;
    if (part === 0) put(Math.min(v, b - gap), b);
    else if (part === 1) put(a, Math.max(v, a + gap));
    else {
      const d = clamp(v - held.v, c.min - a, c.max - b);
      put(a + d, b + d);
    }
  });
  const up = () => {
    held = null;
    root.classList.remove("held");
  };
  track.addEventListener("pointerup", up);
  track.addEventListener("pointercancel", up);
  ends.forEach((el, i) =>
    el.addEventListener("keydown", (e) => {
      const [a, b] = c.get(state),
        v = keyValue(c, i ? b : a, e);
      if (v === null) return;
      e.preventDefault();
      e.stopPropagation();
      i ? put(a, Math.max(v, a + gap)) : put(Math.min(v, b - gap), b);
    }),
  );
  function sync() {
    const [a, b] = c.get(state),
      say = translate(c.label);
    words.textContent = say;
    out.textContent = `${fmtNum(a, c.decimals ?? 2)} – ${written(c, b)}`;
    track.style.setProperty("--a", share(c, a));
    track.style.setProperty("--b", share(c, b));
    ends.forEach((el, i) => speak(el, c, i ? b : a, `${say} ${i ? "2" : "1"}`));
  }
  sync();
  return { sync };
}

/** The builder of a control of this kind: (wrap, { c, find, state, set, translate }) → { sync }. */
export const BUILD = {
  dial,
  stepper,
  pad,
  band,
  formula(root, o) {
    if (o.c.small) root.classList.add("small");
    return formula(root, { ...o, parts: o.c.parts, label: o.c.label });
  },
  number(root, { c, state, set, translate = t }) {
    root.classList.add("ctl", "numline");
    const words = node("span", ""),
      tok = token(c);
    root.append(words, tok);
    scrubber(root, () => ({ c, v: state[c.id] }), (id, v) => set(id, v));
    const sync = () => {
      words.textContent = name(c, translate, state);
      if (tok.textContent !== written(c, state[c.id])) tok.textContent = written(c, state[c.id]);
      speak(tok, c, state[c.id], name(c, translate, state));
    };
    sync();
    return { sync };
  },
};
