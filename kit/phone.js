// lab-kit · kit/phone.js
// Phone portrait compositions (DESIGN.md §4), opt-in: a lab links phone.css and calls initCompositions() after initKit().
//   Watch: the stage alone.  Work: the stage and the open panel, one split for
//   every tab (switching tabs never moves the boundary).  Edit (full screen): the panel, with
//   the stage as a small live monitor on top.
// How you move:
//   a tab opens the panel (Watch → Work) or switches it; tapping the open tab again closes it (→ Watch);
//   the full-screen button ⤢ at the end of the tab row goes to Edit and, as ⤡, back to Work; tapping the
//   monitor also goes back; focusing a text field goes to Edit (the keyboard needs the room); Back steps down.
//   Nothing changes the composition by scrolling.
// The app bar is hidden: the gear (the kit's .kit-mini copy) ends the tab row and the menu carries the name and About.
// Layout: .layout > .stage (toolbar, stage element, extras such as quick chips) and .panel (.tabs, .tabpane…). In a
// composition the toolbar becomes the dock at the bottom and never moves; only the boundary between stage and panel does.
// A lab always opens at rest, and nothing moves by itself. The boundary glides without touching the layout on the way
// (glide(), below): a canvas is resized once for each move, not once for each frame.
import { getLang, onLang, sound } from "./kit.js";
import { expectStage } from "./stage.js";

const STR = {
  it: { monitor: "Torna all'esperimento", close: "Chiudi il pannello", full: "Pannello a schermo intero", exit: "Riduci il pannello" },
  en: { monitor: "Back to the experiment", close: "Close the panel", full: "Panel full screen", exit: "Shrink the panel" },
};
const NAMES = ["", "watch", "work", "edit"];
const FULL = '<svg class="ki" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5"/></svg>';
const SHRINK = '<svg class="ki" viewBox="0 0 24 24" aria-hidden="true"><path d="M9 4v5H4M20 9h-5V4M15 20v-5h5M4 15h5v5"/></svg>';
export const PHONE_QUERY = "(max-width: 920px) and (orientation: portrait)";

// stage height in px for a composition (1 Watch, 2 Work, 3 Edit), given the free height and the split
export function stageHeight(pos, free, frac, monitor) {
  free = Math.max(0, Math.round(free));
  if (pos === 1) return free;
  if (pos === 3) return Math.min(monitor, free);
  return Math.round(free * Math.min(0.9, Math.max(0.1, frac)));
}

const GLIDE = { duration: 260, easing: "cubic-bezier(0.22, 1, 0.36, 1)", fill: "both" };
const calm = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

// the guide (guide.js) needs the whole stage: the panel closes, as when its tab is pressed
let comps = null;
export const closePanel = () => comps && comps.pos > 1 && comps.go(1);

// initCompositions({ rest: "watch" | "work", split: fraction of the free height for the stage in Work,
//   monitor, stage: selector of the stage element, editOnFocus })
export function initCompositions(options = {}) {
  const o = {
    rest: "watch",
    split: 0.5,
    monitor: 96,
    stage: ".canvas-wrap",
    editOnFocus: true,
    ...options,
  };
  const root = document.documentElement;
  const layout = document.querySelector(".layout");
  const stage = document.querySelector(o.stage);
  const tabs = document.querySelector(".tabs");
  if (!layout || !stage || !tabs) return null;
  const tabBtns = [...tabs.querySelectorAll(".tab")];
  const mq = matchMedia(PHONE_QUERY);
  const restPos = o.rest === "work" ? 2 : 1;
  let pos = restPos;
  let active = false;
  let pushed = 0;
  let skipPop = 0;

  stage.classList.add("kit-comp-stage");
  const mon = document.createElement("button");
  mon.type = "button";
  mon.className = "kit-monitor";
  mon.innerHTML = `<span>${SHRINK}</span>`;
  stage.append(mon);
  // the full-screen button ends the tab row, above the panel's top-right corner (hidden in Watch: no panel to enlarge)
  const maxBtn = document.createElement("button");
  maxBtn.type = "button";
  maxBtn.className = "kit-max";
  maxBtn.addEventListener("click", () => go(pos === 3 ? 2 : 3));
  tabs.insertBefore(maxBtn, tabs.querySelector(".kit-mini")); // the kit's ⚙ copy (.kit-mini) stays last

  const str = () => STR[getLang()] || STR.en;
  const openTab = () => tabBtns.find((b) => b.classList.contains("on") || b.getAttribute("aria-selected") === "true");
  const openPane = () => [...layout.querySelectorAll(".tabpane")].find((p) => !p.hidden);
  const px = (v) => parseFloat(v) || 0;
  const label = () => {
    mon.title = str().monitor;
    mon.setAttribute("aria-label", str().monitor);
    for (const b of tabBtns) b.title = active && pos > 1 && b === openTab() ? str().close : "";
    const l = pos === 3 ? str().exit : str().full;
    maxBtn.innerHTML = pos === 3 ? SHRINK : FULL;
    maxBtn.title = l;
    maxBtn.setAttribute("aria-label", l);
  };

  // everything in the column that is neither the stage nor a panel keeps its height; the stage gets a share of the rest
  function fixedItems() {
    const out = [];
    for (const el of layout.querySelectorAll(":scope > *, :scope > .stage > *, :scope > .panel > *")) {
      if (el === stage || el.classList.contains("stage") || el.classList.contains("panel") || el.classList.contains("tabpane")) continue;
      const s = getComputedStyle(el);
      if (s.display === "none" || s.position === "absolute" || s.position === "fixed") continue;
      out.push([el, s]);
    }
    return out;
  }
  function relayout() {
    if (!active) return;
    // while the boundary glides the sizes are not the real ones: it lays the page out again when it gets there
    if (moving) return void (moving.again = true);
    root.dataset.comp = NAMES[pos];
    const cs = getComputedStyle(layout);
    let free = layout.clientHeight - px(cs.paddingTop) - px(cs.paddingBottom);
    for (const [el, s] of fixedItems()) free -= el.offsetHeight + px(s.marginTop) + px(s.marginBottom);
    const ss = getComputedStyle(stage);
    free -= px(ss.marginTop) + px(ss.marginBottom);
    // a stage column that is a box of its own (a joined card): its frame, padding and gaps
    const col = stage.parentElement;
    if (col && col !== layout) {
      const c = getComputedStyle(col);
      if (c.display !== "contents") {
        const kids = [...col.children].filter((k) => getComputedStyle(k).display !== "none" && getComputedStyle(k).position !== "absolute").length;
        free -= px(c.borderTopWidth) + px(c.borderBottomWidth) + px(c.paddingTop) + px(c.paddingBottom) + px(c.marginTop) + px(c.marginBottom) + px(c.rowGap) * Math.max(0, kids - 1);
      }
    }
    const pane = openPane();
    if (pane) {
      const ps = getComputedStyle(pane);
      free -= px(ps.marginTop) + px(ps.marginBottom);
      // in Watch the closed panel is only its frame (the line the tabs stand on)
      if (pos === 1) free -= px(ps.borderTopWidth) + px(ps.borderBottomWidth) + px(ps.paddingTop) + px(ps.paddingBottom);
    }
    const frac = typeof o.split === "number" ? o.split : 0.5;
    const height = stageHeight(pos, free, frac, o.monitor) + "px";
    if (stage.style.height !== height) stage.style.height = height;
    label();
  }

  // ---- the move: the page is laid out once, at the end of the move, then what is on screen glides there from where it
  // was, by translate alone. The stage keeps the larger of its two sizes for the whole move: closing, it takes it at once,
  // with the panel still over it; opening, it gives it up at the end, once it is covered. Its picture moves by half the
  // way, so its middle stays in the middle; what lies on it stays put.
  let moving = null;
  const canvases = () => [...stage.querySelectorAll("canvas")];
  const fit = (how) => canvases().forEach((c) => (c.style.objectFit = how));
  let fitted = 0;
  // for the moment between the new size and the lab's new drawing the old one is not stretched: cropped or centred
  function resized(how) {
    clearTimeout(fitted);
    fit(how);
    fitted = setTimeout(() => fit(""), 300);
  }
  function settle() {
    if (!moving) return;
    const m = moving;
    moving = null;
    m.runs.forEach((r) => r.cancel());
    root.classList.remove("kit-comp-move");
    m.card.style.marginBottom = "";
    if (m.pane) for (const k of ["flex", "height", "marginBottom"]) m.pane.style[k] = "";
    if (m.held) {
      stage.style.height = m.to + "px";
      resized("cover");
    }
    expectStage(null);
    if (m.again) relayout();
  }
  function setPos(p, still) {
    const col = stage.parentElement,
      card = col && col !== layout && getComputedStyle(col).display !== "contents" ? col : stage,
      pane = openPane();
    // where things are on screen now, also half way through another move
    const was = { stage: card.getBoundingClientRect().bottom, tabs: tabs.getBoundingClientRect().top, pane: pane && pos !== 1 ? pane.offsetHeight : 0 };
    settle();
    const from = stage.offsetHeight;
    pos = p;
    relayout();
    const to = stage.offsetHeight;
    if (still || !active || to === from || calm() || !stage.animate) return;

    const now = { tabs: tabs.getBoundingClientRect().top, stage: card.getBoundingClientRect(), layout: layout.getBoundingClientRect() },
      held = to < from,
      m = { runs: [], card, pane, held, to, again: false };
    if (held) {
      stage.style.height = from + "px";
      card.style.marginBottom = to - from + px(getComputedStyle(card).marginBottom) + "px";
      expectStage(to);
    } else {
      resized("contain");
      if (pane && was.pane) {
        // the panel goes away as it was, in front of what is already in its place
        const h = pane.offsetHeight;
        root.classList.add("kit-comp-move");
        Object.assign(pane.style, { flex: "none", height: was.pane + "px", marginBottom: h - was.pane + "px" });
      }
    }
    root.classList.add("kit-comp-move");
    layout.style.setProperty("--comp-top", `${now.stage.top - now.layout.top}px`);
    const box = card.getBoundingClientRect(),
      a = was.stage - box.bottom,
      b = held ? to - from : 0,
      run = (el, y0, y1) => m.runs.push(el.animate([{ translate: `0 ${y0}px` }, { translate: `0 ${y1}px` }], GLIDE));
    run(card, a, b);
    if (card !== stage)
      for (const el of stage.children) {
        const h = el.offsetHeight,
          top = el.offsetTop;
        if (!h || el === mon) continue;
        // a view that fills the stage, what hangs from its top (several views one under the other, too), what stands on its
        // bottom edge (it goes with the edge)
        const pile = el.matches(".kit-legend, .left") || el.querySelectorAll("canvas, svg.plot, svg.graph, .gwrap").length > 1;
        const k = h > stage.clientHeight * 0.6 ? (pile ? 1 : 0.5) : top + h / 2 < stage.clientHeight / 2 ? 1 : 0;
        if (k && getComputedStyle(el).translate === "none") run(el, -a * k, -b * k);
      }
    for (const el of [tabs, pane]) if (el) run(el, was.tabs - now.tabs, 0);
    moving = m;
    m.runs[0].onfinish = () => moving === m && settle();
  }
  // up pushes history entries so that Back steps down; down by our own controls pops them
  // cue: the sound of the move; a tab turns a page, the other controls slide the panel
  function go(p, cue = p > pos ? "open" : "close") {
    if (!active || p === pos) return;
    sound(cue);
    if (p > pos) {
      for (let i = pos + 1; i <= p; i++) {
        history.pushState({ kitComp: i }, "");
        pushed++;
      }
    } else {
      const n = Math.min(pushed, pos - p);
      if (n) {
        skipPop++;
        pushed -= n;
        history.go(-n);
      }
    }
    setPos(p);
  }
  addEventListener("popstate", (e) => {
    if (skipPop) {
      skipPop--;
      return;
    }
    if (!active) return;
    const s = (e.state && e.state.kitComp) || restPos;
    pushed = s > pos ? pushed + 1 : Math.max(0, pushed - 1);
    setPos(s);
  });

  // tabs: the open one closes, any other opens (the lab's own handler switches the pane)
  tabs.addEventListener(
    "click",
    (e) => {
      if (!active) return;
      const b = e.target.closest(".tab");
      if (!b || !tabBtns.includes(b)) return;
      if (pos > 1 && b === openTab()) {
        e.stopPropagation();
        go(1, "pageShut");
        return;
      }
      setTimeout(() => (pos === 1 ? go(2, "page") : relayout()));
    },
    true,
  );
  mon.addEventListener("click", () => go(2));

  const paneOf = (t) => (t instanceof Element ? t.closest(".tabpane") : null);
  if (o.editOnFocus)
    document.addEventListener("focusin", (e) => {
      if (active && pos === 2 && paneOf(e.target) && e.target.matches("input[type=text], input:not([type]), textarea")) go(3);
    });

  // only on phones in portrait
  function apply() {
    settle();
    active = mq.matches;
    root.classList.toggle("kit-comp", active);
    if (active) setPos(pos, true);
    else {
      delete root.dataset.comp;
      stage.style.height = "";
      label();
    }
  }
  mq.addEventListener("change", apply);
  new ResizeObserver(() => relayout()).observe(layout);
  onLang(label);
  apply();

  comps = {
    get pos() {
      return active ? pos : 0;
    },
    go,
    relayout,
  };
  return comps;
}
