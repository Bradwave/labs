// lab-kit · guide.js (Kit 1.6)
// The guide of a lab (kit/README.md §23): three or four steps on the real view, do something, predict, see why, use it.
// It never opens by itself: a button over the console offers it, and the info dialog has one too. A lab gives the steps as
// data and tools/browser-test.mjs plays them the way a student would, so an instruction that stops working is found.
// Must never import outside kit/.
import { haptic, onLang, sound, t } from "./kit.js";
import { cardRoom, stageParts } from "./stage.js";
import { closePanel } from "./phone.js";

const SETTLE = 1400; // ms the result of an action is left on the view before the next step
const PATIENCE = 9000; // ms a step waits for its `ready`, at most: a run that never ends must not stop the guide
const IDLE = 25000; // ms without touching the view after which the button comes back

/** What a step asks for: "do" goes on when `done`, "ask" when an answer is chosen, "why" with Next. Tested in Node. */
export const kindOf = (step) => (step.done ? "do" : step.ask ? "ask" : "why");

/** What is wrong with the steps of a guide, as sentences; [] when nothing is. has(key): the string exists. */
export function checkSteps(steps, has = () => true) {
  const bad = [];
  if (steps.length < 2 || steps.length > 5) bad.push(`${steps.length} steps: three or four are right, five at most`);
  steps.forEach((s, i) => {
    const say = (what) => bad.push(`step ${i + 1}: ${what}`);
    if (!s.title || !s.text) say("needs a title and a text");
    if (s.done && s.ask) say("either waits for something done or asks a question, not both");
    if (s.done && !s.show) say("waits for something done: it needs show(), for who can't do it");
    if (s.ask && (s.ask.length < 2 || s.ask.length > 3)) say("a question has two or three answers");
    const keys = [s.title, s.text, s.note, s.won?.title, s.won?.text, ...(s.ask || []).map((a) => a[1])];
    for (const k of keys) if (typeof k === "string" && !has(k)) say(`no string "${k}"`);
  });
  if (steps.length && !steps.at(-1).won) bad.push("the last step needs `won`: what the student has just found out");
  return bad;
}

const calm = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
const make = (tag, cls, html = "") => Object.assign(document.createElement(tag), { className: cls, innerHTML: html });
const NS = "http://www.w3.org/2000/svg";

/**
 * spec: {
 *   steps: [{
 *     title, text,          // string keys; text may be (said) => key. In the text <b> marks the word that matters
 *     say(said),            // the params of title, text, note and won. {said} is there already: the answer given
 *     start(said),          // sets the scene of this step, all of it: the student may have changed anything
 *     mark(),               // what to touch, every frame: { x, y, r, to: [x, y] } in px of the view, or { el, to? }; null: nothing
 *     tell(),               // a string key, or [key, params], for the line under the text, every frame: how it is going
 *                           // (say and tell are also called before the step begins, to measure the card)
 *     note,                 // the same line, when it never changes
 *     done(), settle,       // "do": true when it is done; ms before going on (0 with `won`)
 *     show(),               // "do": does it in the student's place
 *     ask: [[id, key], …],  // "ask": the answers. The one given is `said` from here on
 *     ready(), again,       // "why": the text waits until ready() is true (it may stop the run there); again: false when
 *                           // there is nothing to see twice
 *     won: { title, text }, // after `done`, said before going on
 *   }],
 *   minutes: 2,
 *   save(), restore(state), // the lab as it is now, and back to it: what the student had must not be lost
 *   opened(), closed(),     // the lab may put away what is in the way
 * }
 * Returns { on, start(), end() }.
 */
export function initGuide(spec) {
  const parts = stageParts();
  if (!parts) return null;
  const { stage, screen, desk, main } = parts,
    { steps, minutes = 2 } = spec,
    canvas = screen.querySelector("canvas"),
    panel = stage.parentElement.querySelector(":scope > .panel"),
    side = matchMedia("(max-height: 600px) and (orientation: landscape)"), // a phone on its side
    hint = screen.querySelector(":scope > .hint");
  // tools/browser-test.mjs stops at what is written in the console, in both languages
  for (const what of checkSteps(steps, (key) => t(key) !== key)) console.error(`guide: ${what}`);
  let card = null, // the elements of the card, while the guide is open
    at = 0,
    state = "", // do, ask, wait, why, won
    said = null, // [id, key] of the answer given
    before = null, // the lab as it was
    mine = location.hash.length > 1, // it had been changed, or opened with a link: worth going back to
    since = 0,
    doneAt = 0,
    finger = false,
    rerun = false,
    told = "";

  // ---------- the button that offers it ----------
  const offer = make("button", "kit-offer");
  offer.type = "button";
  const face = () => (offer.innerHTML = `<b>${t("kit.guide.try")}</b> <span>${t("kit.guide.size", { n: steps.length, m: minutes })}</span>`);
  let taken = false,
    idle = 0;
  const offering = (on) => {
    offer.hidden = !on || taken;
    screen.classList.toggle("offered", !offer.hidden);
  };
  // it goes when you act on the view, as the hint does, and comes back when you have stopped for a while
  const acted = () => {
    if (card || taken) return;
    offering(false);
    clearTimeout(idle);
    idle = setTimeout(() => !card && offering(true), IDLE);
  };
  for (const n of ["pointerdown", "keydown", "input"])
    stage.parentElement.addEventListener(n, (e) => (mine ||= !card && !!e.target.closest("canvas, .panel, .console, .left, .kit-legend")), true);
  screen.addEventListener("pointerdown", (e) => (e.target.tagName === "CANVAS" || e.target.closest(".console, .left")) && acted(), true);
  screen.addEventListener("wheel", acted, { passive: true, capture: true });
  addEventListener("keydown", (e) => !e.target.closest?.("button, input, select, textarea, dialog, .menu") && !["Tab", "Shift"].includes(e.key) && acted(), true);
  if (hint) new MutationObserver(acted).observe(hint, { childList: true, characterData: true, subtree: true }); // another tool, another hint
  offer.addEventListener("click", () => start());
  screen.insertBefore(offer, desk);
  offering(true);
  face();

  // and in the info dialog, for who looks there
  const about = document.querySelector("#info [data-i18n='info.about']");
  const open = make("button", "btn kit-guide-open");
  open.type = "button";
  open.textContent = t("kit.guide.start");
  open.addEventListener("click", () => {
    open.closest("dialog")?.close();
    start();
  });
  about?.after(open);

  // ---------- the ring and the arrow on the view ----------
  const marks = document.createElementNS(NS, "svg");
  marks.setAttribute("class", "kit-guide-mark");
  marks.setAttribute("aria-hidden", "true");
  marks.innerHTML = `<g class="way"><path class="edge"/><path class="body"/><path class="head"/></g><g class="ring"><rect class="edge"/><rect class="body"/></g>`;
  const way = marks.querySelector(".way"),
    ring = marks.querySelector(".ring");
  let drawn = "";
  function drawMark(m) {
    const s = screen.getBoundingClientRect(),
      c = canvas.getBoundingClientRect();
    let q = null;
    if (m?.el) {
      const el = typeof m.el === "string" ? document.querySelector(m.el) : m.el,
        r = el?.getBoundingClientRect();
      if (r?.width) q = { x: r.x + r.width / 2 - s.x, y: r.y + r.height / 2 - s.y, w: r.width / 2 + 7, h: r.height / 2 + 7, round: 0 };
    } else if (m) q = { x: m.x + c.x - s.x, y: m.y + c.y - s.y, w: m.r || 24, h: m.r || 24, round: m.r || 24 };
    const to = q && m.to && !finger ? (m.el ? m.to : [m.to[0] + c.x - s.x, m.to[1] + c.y - s.y]) : null;
    const key = q ? [q.x, q.y, q.w, q.h, ...(to || [])].map((v) => Math.round(v * 2)).join() : "";
    if (key === drawn) return;
    drawn = key;
    marks.style.visibility = q ? "" : "hidden";
    // for tools/browser-test.mjs: where a finger goes down, and where the arrow takes it
    marks.dataset.from = q ? `${Math.round(q.x + s.x)},${Math.round(q.y + s.y)}` : "";
    marks.dataset.to = to ? `${Math.round(to[0] + s.x)},${Math.round(to[1] + s.y)}` : "";
    if (!q) return;
    for (const r of ring.children) for (const [k, v] of Object.entries({ x: q.x - q.w, y: q.y - q.h, width: 2 * q.w, height: 2 * q.h, rx: q.round })) r.setAttribute(k, v);
    way.style.display = to ? "" : "none";
    if (!to) return;
    // a bend, as a hand moves: it leaves the ring and arrives where the finger lets go
    const dx = to[0] - q.x,
      dy = to[1] - q.y,
      d = Math.hypot(dx, dy) || 1,
      side = dx < 0 ? 1 : -1,
      cx = q.x + dx / 2 - (dy / d) * d * 0.18 * -side,
      cy = q.y + dy / 2 + (dx / d) * d * 0.18 * -side,
      a0 = Math.atan2(cy - q.y, cx - q.x),
      a1 = Math.atan2(to[1] - cy, to[0] - cx),
      x0 = q.x + Math.cos(a0) * (Math.min(q.w, q.h) + 3),
      y0 = q.y + Math.sin(a0) * (Math.min(q.w, q.h) + 3),
      bx = to[0] - Math.cos(a1) * 13,
      by = to[1] - Math.sin(a1) * 13,
      nx = -Math.sin(a1) * 9,
      ny = Math.cos(a1) * 9;
    const path = `M${x0} ${y0}Q${cx} ${cy} ${bx} ${by}`;
    way.children[0].setAttribute("d", path);
    way.children[1].setAttribute("d", path);
    way.children[2].setAttribute("d", `M${to[0]} ${to[1]}L${bx + nx} ${by + ny}L${bx - nx} ${by - ny}Z`);
  }

  // ---------- the card ----------
  const params = () => ({ said: said ? t(said[1]) : "", ...(steps[at].say?.(said?.[0]) || {}) });
  const word = (key, p = params()) => (key ? t(typeof key === "function" ? key(said?.[0]) : key, p) : "");
  const tellNow = () => {
    const s = steps[at],
      k = state === "do" || state === "why" ? s.tell?.() ?? s.note : null;
    return !k ? "" : Array.isArray(k) ? word(k[0], { ...params(), ...k[1] }) : word(k);
  };
  function build() {
    const box = make("section", "kit-guide"),
      head = make("div", "gd-head"),
      dots = make("i", "gd-dots", steps.map(() => "<u></u>").join("")),
      count = make("span", "gd-count"),
      close = make("button", "gd-close", "✕"),
      body = make("div", "gd-body"),
      live = make("div", "gd-live"),
      title = make("h3", "gd-title"),
      text = make("p", "gd-text"),
      tell = make("p", "gd-tell"),
      keys = make("div", "gd-keys");
    box.setAttribute("role", "region");
    title.tabIndex = -1;
    dots.setAttribute("aria-hidden", "true");
    live.setAttribute("aria-live", "polite");
    close.type = "button";
    close.addEventListener("click", () => end());
    head.append(dots, count, close);
    live.append(title, text);
    body.append(live, tell, keys);
    box.append(head, body);
    return { box, dots, count, close, title, text, tell, keys };
  }
  const button = (label, fn, cls = "") => {
    const b = make("button", `btn ${cls}`);
    b.type = "button";
    b.textContent = label;
    b.addEventListener("click", fn);
    return b;
  };
  // fills a card with the words of the step as it is in `state`
  function fill(c) {
    const s = steps[at],
      last = at === steps.length - 1,
      won = state === "won",
      wait = state === "wait";
    c.box.setAttribute("aria-label", t("kit.guide"));
    c.box.dataset.state = state;
    c.box.dataset.step = at + 1;
    c.close.title = t("kit.guide.close");
    c.close.setAttribute("aria-label", c.close.title);
    [...c.dots.children].forEach((d, i) => (d.className = i < at || (won && i === at) ? "past" : i === at ? "now" : ""));
    c.count.textContent = won && last ? t("kit.guide.done") : t("kit.guide.at", { i: at + 1, n: steps.length });
    c.title.innerHTML = wait ? t("kit.guide.wait") : word(won ? s.won.title : s.title);
    c.text.innerHTML = wait ? "" : word(won ? s.won.text : s.text);
    c.tell.innerHTML = told = tellNow();
    const keys = [];
    if (state === "do") keys.push(button(t("kit.guide.show"), show, "gd-quiet"));
    if (state === "ask") for (const [id, key] of s.ask) keys.push(Object.assign(button(t(key), () => answer([id, key])), { value: id }));
    if (state === "why" && s.start && s.again !== false) keys.push(button(t("kit.guide.again"), again));
    if (state === "why" || (won && !last)) keys.push(button(t("kit.guide.next"), () => go(at + 1), "primary gd-next"));
    if (won && last) {
      // what the student had set up before is one press away; when nothing had been, there is nothing to go back to
      if (mine) keys.push(button(t("kit.guide.mine"), () => end(true)));
      keys.push(button(t("kit.guide.free"), () => end(false), "primary gd-next"));
    }
    c.keys.replaceChildren(...keys);
  }
  function render(focus = false) {
    const had = card.box.contains(document.activeElement);
    fill(card);
    stage.classList.toggle("guide-next", state !== "do");
    // the focus stays in the card when it was there; a hand on the view keeps it
    if (focus || had) (card.keys.querySelector(".primary, .btn:not(.gd-quiet)") || card.title).focus({ preventScroll: true });
  }
  // the card goes over the console; on a phone on its side there is no height for it, and it goes over the panel
  function host(box) {
    const over = side.matches && panel?.offsetParent;
    if (over && box.parentElement !== panel) panel.append(box);
    if (!over && box.parentElement !== screen) screen.insertBefore(box, desk);
    return !over;
  }
  // the room of the tallest step, once for the whole guide: the view must not jump from one step to the next
  function room() {
    if (!card) return;
    if (!host(card.box)) return cardRoom(0);
    const now = [at, state],
      ghost = build();
    ghost.box.classList.add("ghost");
    screen.append(ghost.box);
    let tall = 0;
    steps.forEach((s, i) => {
      at = i;
      for (state of s.won ? [kindOf(s), "won"] : [kindOf(s)]) {
        fill(ghost);
        tall = Math.max(tall, ghost.box.offsetHeight);
      }
    });
    ghost.box.remove();
    [at, state] = now;
    told = "";
    // on a very low stage the card lies on the view all the same: at least a third of it stays free
    cardRoom(Math.max(0, Math.min(tall + 12, screen.clientHeight * 0.67 - (screen.getBoundingClientRect().bottom - desk.getBoundingClientRect().top))));
  }

  // ---------- going through it ----------
  function begin() {
    const s = steps[at];
    since = performance.now();
    doneAt = 0;
    rerun = false;
    state = kindOf(s);
    if (state === "why" && s.ready) state = "wait";
    s.start?.(said?.[0]);
  }
  function go(i) {
    if (i >= steps.length) return end(false);
    at = i;
    begin();
    render();
  }
  function answer(a) {
    said = a;
    go(at + 1);
  }
  function again() {
    steps[at].start(said?.[0]); // the words stay: they have been read already
    rerun = !!steps[at].ready;
  }
  function show() {
    steps[at].show();
    card.keys.replaceChildren();
    card.title.focus({ preventScroll: true });
  }
  function tick() {
    if (!card) return;
    requestAnimationFrame(tick);
    const s = steps[at],
      now = performance.now();
    if (state === "do" && s.done() && !finger) {
      if (!doneAt) {
        doneAt = now;
        haptic("stop");
      }
      if (now - doneAt >= (s.settle ?? (s.won ? 0 : SETTLE))) {
        if (!s.won) go(at + 1);
        else {
          state = "won";
          sound("done");
          render();
        }
        return;
      }
    }
    if (state === "wait" && (s.ready() || now - since > PATIENCE)) {
      state = "why";
      render();
    }
    if (rerun && s.ready()) rerun = false;
    const line = tellNow();
    if (line !== told) card.tell.innerHTML = told = line;
    drawMark(state === "won" || state === "wait" || doneAt ? null : s.mark?.());
  }
  function start() {
    if (card) return;
    closePanel();
    before = spec.save?.() ?? null;
    said = null;
    at = 0;
    taken = true;
    offering(false);
    clearTimeout(idle);
    card = build();
    screen.append(marks);
    host(card.box);
    stage.classList.add("guiding");
    spec.opened?.();
    room();
    begin();
    render(true);
    if (!calm()) card.box.animate([{ opacity: 0, transform: "translateY(14px)" }, { opacity: 1, transform: "none" }], { duration: 220, easing: "ease-out" });
    tick();
  }
  // back: true puts the lab as it was before the guide; false leaves it where the last step has brought it
  function end(back = true) {
    if (!card) return;
    const had = card.box.contains(document.activeElement);
    card.box.remove();
    marks.remove();
    drawn = "";
    card = null;
    state = "";
    stage.classList.remove("guiding", "guide-next");
    cardRoom(0);
    if (back) spec.restore?.(before);
    spec.closed?.(back);
    if (had) (main || desk.querySelector("button"))?.focus({ preventScroll: true });
  }

  // a question is open: the view and the main button would give the answer away, so the card asks to be answered first
  const nudge = () => calm() || card.box.animate([0, -6, 6, -3, 0].map((x) => ({ transform: `translateX(${x}px)` })), 260);
  const held = () => card && (state === "ask" || state === "wait");
  const stop = (e) => {
    e.stopPropagation();
    e.preventDefault();
    if (state === "ask") nudge();
  };
  screen.addEventListener("pointerdown", (e) => held() && e.target.tagName === "CANVAS" && stop(e), true);
  desk.addEventListener("click", (e) => held() && stop(e), true);
  addEventListener("pointerdown", (e) => (finger = e.target.tagName === "CANVAS"), true);
  for (const n of ["pointerup", "pointercancel"]) addEventListener(n, () => (finger = false), true);
  addEventListener(
    "keydown",
    (e) => {
      if (!card || document.querySelector("dialog[open], .menu:not([hidden])")) return;
      if (e.key === "Escape") end();
      else if (held() && !card.box.contains(e.target) && [" ", "ArrowRight", "r", "R"].includes(e.key)) stop(e);
    },
    true,
  );
  onLang(() => {
    face();
    open.textContent = t("kit.guide.start");
    if (!card) return;
    room();
    render();
  });
  // another size of the stage, another height of the card
  let size = "";
  new ResizeObserver(() => {
    const now = `${screen.clientWidth}x${screen.clientHeight}`;
    if (now === size) return;
    size = now;
    requestAnimationFrame(room);
  }).observe(screen);

  return {
    get on() {
      return !!card;
    },
    start,
    end,
  };
}
