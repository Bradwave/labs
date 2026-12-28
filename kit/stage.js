// lab-kit · kit/stage.js
// The stage (DESIGN.md §4): the view is the card, and what you press lies on it. A lab writes plain blocks in its HTML and
// this file lays them out when initKit() runs, before the page comes in:
//   .toolbar   → the console at the bottom: the .primary button raised, the rest in one flat strip (.deck) of groups
//   .timeline  → the slider of the console            .viewctl → its last group (where you look: fit, follow)
//   .seg[data-menu], select[data-menu] → one key that goes through the speeds
//   .seg[data-views] → the other views, top left: named, or pictures when the lab draws them (stageViews)
//   .tools     → the palette under them: what the pointer does, then undo and redo
//   .readout, .quick, [data-legend] → the legend, top right: how much it is and what is shown
// The lab keeps its elements and its ids: blocks are moved, never copied.
import { getLang, onLang, onTheme, picturesOn, pixelRatio, store, t } from "./kit.js";
import { ditherAway, ditherPrint, forgetInks } from "./dither.js";

const one = (s, r = document) => r.querySelector(s);
const every = (s, r = document) => [...r.querySelectorAll(s)];
const lit = (b) => b.classList.contains("on") || b.getAttribute("aria-pressed") === "true";
const box = (cls, ...kids) => {
  const d = document.createElement("div");
  d.className = cls;
  d.append(...kids.filter(Boolean));
  return d;
};
const key = (cls) => Object.assign(document.createElement("button"), { type: "button", className: cls });
const watch = (el, fn, what) => new MutationObserver(fn).observe(el, what);
// the word of a button, without the ligature of an icon font
const word = (b) => {
  const c = b.cloneNode(true);
  every(".ms, svg", c).forEach((i) => i.remove());
  return c.textContent.trim();
};
const setText = (el, s) => el.textContent !== s && (el.textContent = s);

// the stage of this page, once it is laid out: { stage, screen, desk, legend, left, attic, up }
let S = null;
const calmly = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
const roomFns = new Set();

// how much of the view the console covers (and the card of the guide, while there is one), from the bottom edge, in CSS
// px: a lab that fits something in its view leaves this much out. The function is called now and whenever it changes
export const stageRoom = () => (S?.up || 0) + (S?.card || 0);
export function onStageRoom(fn) {
  roomFns.add(fn);
  if (S) fn(stageRoom());
}

// the guide (guide.js) puts its card over the console, and what the lab shows moves up into the room that is left
export const stageParts = () => S && { stage: S.stage, screen: S.screen, desk: S.desk, main: S.main };
export function cardRoom(px) {
  if (!S || S.card === px) return;
  S.card = px;
  S.screen.style.setProperty("--card", `${px}px`);
  S.still?.();
  roomFns.forEach((fn) => fn(stageRoom()));
}

// kit/phone.js, at the start of a move that makes the view lower: what lies on it folds then, not when the view gets there.
// h: the height it will have; null: it has it
let coming = null;
export function expectStage(h) {
  if (!S || coming === h) return;
  coming = h;
  S.measure.now();
  S.resized?.();
}

// ---------- layout ----------
const GROUPS = ["rec", "run", "set", "speed", "time", "look", "xr"];
const groupOf = (k) => k.dataset.group || (k.matches(".sel, select") ? "set" : k.matches("#arBtn, #vrBtn, #headsetBtn") ? "xr" : "run");

export function setupStage() {
  const stage = one(".layout > .stage.joined"),
    bar = stage && one(":scope > .toolbar", stage),
    screen = stage && one(":scope > .canvas-wrap", stage);
  if (!bar || !screen || S) return null;
  const attic = box("attic"); // the lab's own selectors that something else stands for: they still do the work
  attic.hidden = true;

  // ---- the console
  const main = one(":scope > .primary", bar),
    groups = Object.fromEntries(GROUPS.map((g) => [g, []])),
    views = one("[data-views]", bar),
    leads = [];
  main?.classList.add("main");
  for (const k of [...bar.children]) {
    if (k === main || k === views || k.classList.contains("grow")) continue;
    const menu = k.matches("[data-menu]") ? k : one(":scope > select[data-menu]", k);
    if (k.hasAttribute("data-away")) attic.append(k);
    else if (menu) {
      if (menu.dataset.menu === "list") groups.set.push(listKey(menu));
      else groups.speed.push(speedKey(menu));
      attic.append(k);
    } else if (k.matches(".num-t")) leads.push(k); // a reading is not a control: it goes with the numbers
    else groups[groupOf(k)].push(k);
  }
  const look = one(":scope > .viewctl", screen);
  for (const k of [...(look?.children || [])]) (k.classList.contains("zoom") ? attic.append(k) : groups.look.push(k)); // wheel, pinch, + and − zoom
  look?.remove();
  for (const time of every(":scope > .timeline", stage)) {
    time.className = "scrub";
    groups.time.push(time);
  }
  const deck = box("deck", ...GROUPS.filter((g) => groups[g].length).map((g) => box(`g g-${g}`, ...groups[g])));
  for (const b of every("button.btn", deck)) if (!one(".ki, .ms, svg, span:empty", b) && !b.dataset.ic && one(".lbl", b)?.textContent.trim() && !b.classList.contains("ic")) b.classList.add("says");
  bar.className = "toolbar console";
  bar.replaceChildren(...[main, deck].filter(Boolean));

  // ---- the left side: where else to look from, then what the hand does
  const tools = one(":scope > .tools", screen),
    left = box("left"),
    palettes = [];
  if (views) palettes.push(palette("views", views));
  if (tools) {
    const seg = one(":scope > .seg", tools);
    palettes.push(palette("hand", seg, [...tools.children].filter((k) => k !== seg)));
    tools.remove();
  }
  left.append(...palettes);

  // ---- the legend
  const read = one(":scope > .readout:not([data-free])", screen),
    list = one(":scope > .quick", stage),
    more = every("[data-legend]", screen);
  let legend = null;
  if (read || list || more.length || leads.length) {
    const ear = key("ear"),
      fold = key("kit-fold"),
      nums = box("kit-nums");
    leads.forEach((l) => l.classList.add("kit-lead"));
    if (list) list.className = "quick kit-list";
    if (read) read.classList.add(read.hasAttribute("data-raw") ? "raw" : "source");
    legend = box("kit-legend", ear, ...leads, read && !read.hasAttribute("data-raw") && nums, read, list, ...more, fold);
  }
  screen.append(...[left.childElementCount && left, legend, bar].filter(Boolean));
  stage.append(attic);
  S = { stage, screen, desk: bar, main, legend, left: left.isConnected ? left : null, attic, views, up: 0, card: 0 };
  if (views) viewClicks();
  standIns();
  roomLoop();
  if (legend) legendLoop();
  hintLoop();
  dragLoop();
  onTheme(forgetInks);
  return S;
}

function palette(cls, seg, rest = []) {
  const p = box(`palette ${cls}`);
  if (seg) {
    seg.className = `g tools${seg.classList.contains("seg") ? " seg" : ""}`;
    p.append(seg);
  }
  if (rest.length) p.append(box("g history", ...rest));
  return p;
}

// an entry of the legend can stand for a switch somewhere else: <button class="lg" data-for="id">; with data-on="value" it
// is on when that choice of the group is the one in use
function standIns() {
  for (const b of every(".lg[data-for]")) {
    const from = document.getElementById(b.dataset.for);
    if (!from) continue;
    const want = () => (b.dataset.on ? every("button", from).find((x) => [x.dataset.view, x.dataset.v].includes(b.dataset.on)) : null);
    const sync = () => {
      const on = lit(want() || from);
      b.classList.toggle("on", on);
      b.setAttribute("aria-pressed", on);
      b.disabled = from.disabled === true;
      b.hidden = from.hidden;
    };
    b.addEventListener("click", () => {
      const w = want();
      (w ? every("button", from).find((x) => (x === w) !== lit(w)) : from)?.click();
    });
    watch(from, sync, { attributes: true, subtree: true, childList: true });
    sync();
  }
}

// ---------- room ----------
function roomLoop() {
  const { screen, desk, left } = S;
  const measure = () => {
    const s = screen.getBoundingClientRect(),
      d = desk.getBoundingClientRect(),
      up = d.height ? Math.round(s.bottom - d.top) + 10 : 0;
    screen.classList.toggle("low", (coming ?? screen.clientHeight) < 430);
    if (left) {
      // pictures and tools one above the other; side by side where the console is in the way
      const dTop = coming != null ? s.top + coming - d.height - 10 : d.top;
      screen.classList.remove("side");
      screen.classList.toggle("side", left.childElementCount > 1 && left.getBoundingClientRect().bottom > dTop - 8);
    }
    if (up === S.up) return;
    S.up = up;
    screen.style.setProperty("--up", `${up}px`);
    roomFns.forEach((fn) => fn(stageRoom()));
  };
  S.measure = () => requestAnimationFrame(measure);
  S.measure.now = measure;
  measure();
  for (const el of [screen, desk]) new ResizeObserver(S.measure).observe(el);
}

// ---------- the legend, and folding what lies on the view ----------
function legendLoop() {
  const { screen, desk, legend, left } = S,
    list = one(".kit-list", legend) || box("kit-list"),
    fold = one(".kit-fold", legend),
    ear = one(".ear", legend),
    read = one(".source", legend),
    nums = one(".kit-nums", legend),
    palettes = left ? every(".palette", left) : [],
    upright = matchMedia("(orientation: portrait)");
  let small = false,
    open = false,
    auto = false,
    chosen = null,
    looked = false; // opened during the guide
  // quiet: two numbers, the tool in use, the names of the other views. One press on the numbers folds it all, one opens
  // it; remembered per lab. A low view on a phone starts folded, and remembers its own choice
  const many = () => S.views?.dataset.many !== undefined;
  const slot = () => (auto ? "quietLow" : "quiet");
  // with the card of the guide a small view has no room for both: it folds, until you open it
  const guided = () => S.card > 0 && small;
  const quiet = () => (guided() ? !looked : chosen ?? auto);
  const face = () => {
    const off = every(".lg", list).filter((b) => !b.hidden && (!lit(b) || b.disabled || b.classList.contains("na"))).length,
      state = open ? "all" : small ? "shut" : "brief";
    if (legend.dataset.state !== state) legend.dataset.state = state;
    // in a low view the other views are always just names, and so they are on a phone when they are many (data-many)
    screen.classList.toggle("names", quiet() || auto || (small && many()));
    fold.hidden = !every(".lg", list).some((b) => !b.hidden) || (!off && !small);
    fold.setAttribute("aria-expanded", open);
    setText(fold, open && !quiet() ? t("kit.less") : small || quiet() ? t("kit.show") : t("kit.others", { n: off }));
    pour();
  };
  const pour = () => {
    if (!read) return;
    nums.hidden = read.hidden || !read.innerHTML;
    const rows = [],
      seen = new Set(),
      said = one(".g-time b", desk)?.textContent.split(" = ")[0]; // the number beside the slider is not said twice
    let left = "",
      html = "";
    for (const c of read.children) {
      if (c.tagName === "SPAN" && !c.classList.contains("full")) rows.push([c.innerHTML, "", c.className, c.textContent.trim(), false]);
      else if (c.tagName === "B" && !c.classList.contains("full") && rows.length && !rows.at(-1)[4]) {
        rows.at(-1)[1] = c.innerHTML;
        rows.at(-1)[4] = true;
      } else {
        if (rows.length) rows.at(-1)[4] = true;
        if (c.innerHTML.trim()) left += `<p class="${c.className}"${c.style.color ? ' data-alert' : ""}>${c.innerHTML}</p>`;
      }
    }
    for (const [k, v, cls, name] of rows) {
      // a number goes on the line of its switch (data-num, the same word as in the readout)
      const at = legend.dataset.state !== "shut" && name && every(".lg[data-num]", list).find((b) => b.dataset.num === name);
      if (said && name === said) continue;
      if (at) {
        seen.add(at);
        let s = one(".val", at);
        if (!s) at.append((s = Object.assign(document.createElement("b"), { className: "val" })));
        if (s.innerHTML !== v) s.innerHTML = v;
      } else html += `<span class="${cls}">${k}</span><b class="${cls}">${v}</b>`;
    }
    for (const s of every(".val", list)) if (!seen.has(s.parentElement)) s.remove();
    html += left;
    if (nums._html !== html) nums.innerHTML = nums._html = html;
  };
  const still = () => {
    screen.classList.toggle("quiet", quiet());
    palettes.forEach((p) => p.classList.remove("open"));
    ear.setAttribute("aria-expanded", !quiet());
    ear.title = t(quiet() ? "kit.unfold" : "kit.fold");
    ear.setAttribute("aria-label", ear.title);
    face();
    S.measure();
  };
  legend.addEventListener("click", (e) => {
    if (!getSelection().isCollapsed) return; // copying a number
    if (!quiet() && !e.target.closest(".ear, .kit-nums, .raw, .kit-lead")) return;
    if (!quiet() && e.target.closest("button:not(.ear), input, select, a")) return;
    if (guided()) looked = !looked;
    else {
      chosen = !quiet();
      store.set(slot(), chosen ? "1" : "0");
    }
    still();
  });
  fold.addEventListener("click", () => {
    if (quiet()) return;
    open = !open;
    face();
  });
  // a switch you have just turned off stays where it is until you leave the legend: it may be a mistake
  list.addEventListener("click", (e) => e.target.closest(".lg")?.classList.add("stay"), true);
  legend.addEventListener("pointerleave", () => every(".stay", list).forEach((b) => b.classList.remove("stay")));
  // folded, a palette is the one in use: press it to see the others, choose one and it folds again
  for (const p of palettes)
    p.addEventListener(
      "click",
      (e) => {
        if (!quiet() || !one(".tools", p)) return;
        const shut = !p.classList.contains("open");
        if (shut) e.stopPropagation();
        if (shut || e.target.closest(".tools")) p.classList.toggle("open", shut);
      },
      true,
    );
  addEventListener("pointerdown", (e) => palettes.forEach((p) => !p.contains(e.target) && p.classList.remove("open")), true);
  const saved = () => ({ 1: true, 0: false })[store.get(slot())] ?? null;
  const low = () => {
    const now = screen.classList.contains("low") && (upright.matches || many());
    if (now === auto) return;
    auto = now;
    chosen = saved();
    still();
  };
  watch(screen, low, { attributes: true, attributeFilter: ["class"] });
  if (read) watch(read, pour, { childList: true, subtree: true, characterData: true, attributes: true });
  watch(list, face, { subtree: true, childList: true, attributes: true, attributeFilter: ["class", "aria-pressed", "disabled", "hidden"] });
  onLang(still);
  S.still = () => {
    looked = false;
    still();
  };
  S.resized = () => {
    const now = screen.clientWidth < 480 || (coming ?? screen.clientHeight) < 420;
    if (now !== small) {
      small = now;
      open = false;
    }
    low();
    face();
  };
  new ResizeObserver(() => requestAnimationFrame(S.resized)).observe(screen);
  chosen = saved();
  still();
  low();
}

// ---------- speed: one press, next speed. The box never changes size ----------
function speedKey(from) {
  const b = key("pace"),
    sel = from instanceof HTMLSelectElement,
    all = () => every(sel ? "option" : "button", from),
    now = () => (sel ? from.selectedOptions[0] : all().find(lit)),
    rate = (o) => parseFloat(sel ? o.dataset.v ?? o.value : o.dataset.v ?? o.dataset.speed);
  // the lab's own word, unless it is a fraction, too small to read here
  const name = (o) => {
    const s = o?.textContent.trim() || "";
    return /[¼½¾⅒⅛⅕]|1\/\d/.test(s) && rate(o) ? `${String(rate(o)).replace(".", getLang() === "it" ? "," : ".")}×` : s;
  };
  const stops = () => {
    const b = all().sort((x, y) => (rate(x) || 0) - (rate(y) || 0));
    return b.length > 5 ? b.filter((x) => [0.25, 1, 4, 16].includes(rate(x))) : b;
  };
  const sync = () => {
    const s = stops(),
      at = now();
    b.hidden = from.hidden;
    const html = `<b></b><i>${s.map((o) => `<u${o === at ? ' class="on"' : ""}></u>`).join("")}</i>`;
    if (b._html !== html) b.innerHTML = b._html = html;
    setText(b.firstChild, name(at));
    b.setAttribute("aria-label", `${from.getAttribute("aria-label") || from.title || ""} ${name(at)}`.trim());
  };
  b.addEventListener("click", (e) => {
    const s = stops();
    if (!s.length) return;
    // where 1× is the fastest, the next is a slower one: slow motion is what you are looking for
    const step = (rate(s.at(-1)) <= 1) !== e.shiftKey ? -1 : 1,
      next = s[(Math.max(0, s.indexOf(now())) + step + s.length) % s.length];
    if (sel) {
      from.value = next.value;
      from.dispatchEvent(new Event("input", { bubbles: true }));
      from.dispatchEvent(new Event("change", { bubbles: true }));
      sync();
    } else next.click();
  });
  watch(from, sync, { subtree: true, childList: true, attributes: true, characterData: true });
  if (sel) from.addEventListener("change", sync);
  onLang(() => setTimeout(sync));
  sync();
  return b;
}

// .seg[data-menu="list"]: a choice that is not a speed opens as a list; the lab keeps its own buttons
function listKey(seg) {
  const cell = document.createElement("label"),
    sel = document.createElement("select");
  cell.className = "sel kit-menu";
  cell.append(sel);
  const sync = () => {
    const bs = [...seg.querySelectorAll("button")],
      names = bs.map((b) => word(b) + b.hidden).join("|");
    if (sel.dataset.names !== names) {
      sel.dataset.names = names;
      sel.replaceChildren(
        ...bs.map((b, i) => {
          const o = new Option(word(b), i);
          o.hidden = o.disabled = b.hidden;
          return o;
        }),
      );
    }
    const at = bs.findIndex((b) => b.classList.contains("on") || b.getAttribute("aria-pressed") === "true");
    if (sel.selectedIndex !== at) sel.selectedIndex = at;
    cell.hidden = seg.hidden;
    sel.setAttribute("aria-label", seg.getAttribute("aria-label") || seg.title || "");
  };
  sel.addEventListener("change", () => seg.querySelectorAll("button")[sel.value]?.click());
  new MutationObserver(sync).observe(seg, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ["class", "aria-pressed", "aria-label", "hidden"] });
  sync();
  return cell;
}

// ---------- messages: the hint and the lab's toasts take one place, over the console, never on the numbers ----------
function hintLoop() {
  const { screen, main } = S,
    hint = one(":scope > .hint", screen);
  if (!hint) return;
  // it stays until you act on the view; a new hint (another tool) shows again
  let said = hint.textContent;
  const done = () => hint.classList.add("done");
  screen.addEventListener("pointerdown", (e) => e.target.tagName === "CANVAS" && done(), true);
  screen.addEventListener("wheel", done, { passive: true, capture: true });
  main?.addEventListener("click", done);
  watch(
    hint,
    () => {
      if (hint.textContent === said) return;
      said = hint.textContent;
      hint.classList.remove("done");
    },
    { childList: true, characterData: true, subtree: true },
  );
}
// kit.js asks: true when this toast has its place on the stage
let told = null;
export function stageToast(el) {
  if (!S || !S.up) return false;
  el.dataset.stageToast = "1";
  const place = () => {
    if (el.dataset.stageToast !== "1") {
      S.screen.classList.remove("told");
      return false;
    }
    const s = S.screen.getBoundingClientRect(),
      low = s.width >= 240 && s.bottom > 60 && s.top < innerHeight - 60;
    el.classList.toggle("low", low);
    if (low) {
      el.style.left = `${s.left + s.width / 2}px`;
      el.style.maxWidth = `${Math.min(480, s.width - 24)}px`;
      el.style.setProperty("--low", `${Math.max(12, innerHeight - s.bottom + stageRoom())}px`);
    }
    S.screen.style.setProperty("--told", `${el.offsetHeight + 12}px`); // the legend gives way to it
    S.screen.classList.toggle("told", low && el.classList.contains("show"));
    return low;
  };
  if (!told) {
    onStageRoom(place);
    new ResizeObserver(place).observe(S.screen);
    addEventListener("scroll", place, { passive: true });
    watch(el, place, { attributes: true, attributeFilter: ["class"] });
  }
  told = place;
  return place();
}

// ---------- a drag passes under what lies on the view: only what the pointer comes close to steps back ----------
function dragLoop() {
  const { screen, desk, legend, left } = S;
  let from = null;
  const over = () => [desk, legend, ...(left?.children || []), ...screen.querySelectorAll(":scope > :is(.kit-guide, .kit-offer)")].filter(Boolean);
  const drop = () => {
    if (!from) return;
    from = null;
    screen.classList.remove("dragged");
    over().forEach((p) => p.classList.remove("near"));
  };
  screen.addEventListener("pointerdown", (e) => (from = e.target.tagName === "CANVAS" ? [e.clientX, e.clientY] : null), true);
  addEventListener(
    "pointermove",
    (e) => {
      if (!from || Math.hypot(e.clientX - from[0], e.clientY - from[1]) < 6) return;
      screen.classList.add("dragged");
      for (const p of over()) {
        const r = p.getBoundingClientRect(),
          dx = Math.max(r.left - e.clientX, 0, e.clientX - r.right),
          dy = Math.max(r.top - e.clientY, 0, e.clientY - r.bottom);
        p.classList.toggle("near", Math.hypot(dx, dy) < 28);
      }
    },
    true,
  );
  for (const n of ["pointerup", "pointercancel", "blur"]) addEventListener(n, drop, true);
}

// ---------- the other views ----------
const viewName = (b) => b?.dataset.view ?? b?.dataset.v ?? b?.dataset.act ?? b?.dataset.f;
// what is on the view now, all its canvases in one; null when it cannot be read (WebGL)
function photo() {
  const { screen } = S,
    k = pixelRatio(),
    c = document.createElement("canvas"),
    x = c.getContext("2d");
  c.width = Math.round(screen.clientWidth * k);
  c.height = Math.round(screen.clientHeight * k);
  if (!c.width || !c.height) return null;
  const s = screen.getBoundingClientRect();
  for (const cv of every(":scope canvas", screen)) {
    if (cv.closest(".kit-legend, .left") || cv.classList.contains("dissolve") || !cv.width || !cv.clientWidth) continue;
    if (cv.checkVisibility?.({ opacityProperty: true }) === false) continue; // drawn only for its picture
    if (cv.getContext && !cv.getContext("2d")) return null;
    const r = cv.getBoundingClientRect();
    x.drawImage(cv, (r.left - s.left) * k, (r.top - s.top) * k, r.width * k, r.height * k);
  }
  return c;
}
// one view breaks up into dots and leaves the next one, from the place you pressed
function wave(el) {
  if (calmly()) return;
  const old = photo(),
    r = el.getBoundingClientRect(),
    s = S.screen.getBoundingClientRect();
  if (old) ditherAway(S.screen, old, S.screen.clientHeight, [(r.x + r.width / 2 - s.x) / s.width, (r.y + r.height / 2 - s.y) / s.height]);
}
// data-views="fly": the lab's own camera moves from one view to the other, nothing to add
function viewClicks() {
  S.views.addEventListener("click", (e) => {
    const b = e.target.closest("button");
    if (e.isTrusted && b && !lit(b) && S.views.dataset.views !== "fly") wave(b);
  }, true);
}

// A canvas for a picture. It stays in memory, off the graphics chip: its dots are read at once, and reading them back from
// there would stop the page for some milliseconds. No words on it: too small to read, and slow to draw
export function paper(w = 1, h = 1) {
  const c = document.createElement("canvas"),
    x = c.getContext("2d", { willReadFrequently: true });
  x.fillText = x.strokeText = () => {};
  c.width = Math.max(1, Math.round(w));
  c.height = Math.max(1, Math.round(h));
  return c;
}
let fine = false; // a picture in full colour is drawn at the density of the screen, a print needs one dot per dot
const density = () => (fine ? pixelRatio() : 1);
let sheet = null;
// Draws a view of the lab at the size of a picture, on a canvas of its own: the one on the page is not touched.
// begin(ctx, w, h, dpr) points the lab's drawing at it and returns what end() needs to put things back; draw() draws.
// zoom: draw bigger and keep the middle part, cy its height
export function drawSmall(to, { begin, draw, end, zoom = 1, cy = 0.5 }) {
  const d = density(),
    w = Math.round(to.clientWidth * zoom),
    h = Math.round(to.clientHeight * zoom);
  if (!w || !h) return null;
  sheet ??= paper();
  if (sheet.width !== w * d) sheet.width = w * d;
  if (sheet.height !== h * d) sheet.height = h * d;
  const x = sheet.getContext("2d");
  x.setTransform(1, 0, 0, 1, 0, 0);
  x.clearRect(0, 0, sheet.width, sheet.height);
  const old = begin(x, w, h, d);
  try {
    draw();
  } finally {
    end(old);
  }
  if (zoom === 1) return sheet;
  const c = paper(sheet.width / zoom, sheet.height / zoom);
  c.getContext("2d").drawImage(sheet, -(sheet.width - c.width) / 2, -(sheet.height * cy - c.height / 2));
  return c;
}

// for the settings menu (kit.js): is there anything to stop?
export const hasMovingPictures = () => !!S?.moving;
// Pictures instead of names. draw(view, to) → a canvas with that view drawn for the size of the element to (null: nothing
// yet); playing(): true while it moves (none: the picture is still until something is done); inks: { view: [force, ["--colour", …]] }, the colours each picture is printed in
// and how much to strengthen its thin lines. Returns { refresh }
export function stageViews({ draw, playing, inks = {} }) {
  if (!S?.views) return null;
  const { views, left, screen, attic } = S,
    pics = box("pics");
  views.closest(".palette").replaceWith(pics);
  attic.append(views);
  S.moving = !!playing;
  // they move while the lab runs, unless the settings menu or the system says otherwise
  const moves = () => !!playing && picturesOn() && !calmly() && !document.hidden && playing();
  const now = () => viewName(every("button", views).find(lit));
  const paint = (p) => {
    if (p.b.hidden || !p.c.clientWidth || document.hidden) return;
    fine = p.hot;
    let src;
    try {
      src = draw(p.view, p.c);
    } finally {
      fine = false;
    }
    if (!src || !src.width) return;
    if (!p.hot) return ditherPrint(p.c, src, ...(inks[p.view] ?? [1.1]));
    const dpr = pixelRatio();
    p.c.width = p.c.clientWidth * dpr;
    p.c.height = p.c.clientHeight * dpr;
    const x = p.c.getContext("2d");
    x.imageSmoothingQuality = "high";
    x.drawImage(src, 0, 0, p.c.width, p.c.height);
  };
  const all = every("button", views).map((from) => {
    const b = key("pic"),
      p = { b, from, c: document.createElement("canvas"), view: viewName(from), hot: false };
    b.dataset.view = p.view;
    b.append(p.c, document.createElement("span"));
    pics.append(b);
    // printed until you point at it: then in full colour, and smoother while it moves
    const start = () => {
      if (p.hot) return;
      p.hot = true;
      paint(p);
      let last = 0;
      requestAnimationFrame(function tick(at) {
        if (!p.hot || b.hidden) return void (p.hot = false);
        requestAnimationFrame(tick);
        if (at - last < 40 || !moves()) return;
        last = at;
        paint(p);
      });
    };
    const stop = () => {
      p.hot = false;
      paint(p);
    };
    b.addEventListener("pointerenter", (e) => e.pointerType === "mouse" && start());
    b.addEventListener("pointerleave", stop);
    b.addEventListener("focus", () => b.matches(":focus-visible") && start());
    b.addEventListener("blur", stop);
    b.addEventListener("click", () => {
      const keep = b.contains(document.activeElement);
      if (views.dataset.views !== "fly") wave(b);
      from.click();
      sync();
      if (keep) all.find((q) => !q.b.hidden)?.b.focus({ preventScroll: true });
      requestAnimationFrame(() => requestAnimationFrame(refresh));
    });
    return p;
  });
  const refresh = () => all.forEach(paint);
  const sync = () => {
    pics.hidden = views.hidden;
    for (const { b, from, view } of all) {
      const s = word(from);
      setText(b.lastElementChild, s);
      b.setAttribute("aria-label", s);
      b.hidden = from.hidden || view === now();
    }
    S.measure();
  };
  watch(views, sync, { subtree: true, childList: true, attributes: true, characterData: true });
  sync();
  // the prints move with the lab, ten times a second, one after the other; they stop with it
  let turn = 0;
  setInterval(() => {
    turn = 1 - turn;
    if (moves()) all.filter((p) => !p.b.hidden).forEach((p, i) => i % 2 === turn && !p.hot && paint(p));
  }, 50);
  // and there is a new one when something has been done
  let soon = 0;
  const later = (ms = 260) => {
    clearTimeout(soon);
    soon = setTimeout(refresh, ms);
  };
  for (const n of ["pointerup", "change", "keyup"]) addEventListener(n, () => later(), true);
  watch(document.documentElement, () => later(60), { attributes: true, attributeFilter: ["data-theme", "data-comp"] });
  watch(screen, () => later(60), { attributes: true, attributeFilter: ["class"] });
  onTheme(() => {
    forgetInks();
    later(60);
  });
  requestAnimationFrame(() => requestAnimationFrame(refresh));
  setTimeout(refresh, 900);
  left.classList.add("has-pics");
  return { refresh };
}
