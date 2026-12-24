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
import { getLang, onLang, sound, store } from "./kit.js";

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

// initCompositions({ rest: "watch" | "work", split: fraction of the free height for the stage in Work,
//   monitor, stage: selector of the stage element, firstVisit, editOnFocus })
export function initCompositions(options = {}) {
  const o = {
    rest: "watch",
    split: 0.5,
    monitor: 96,
    stage: ".canvas-wrap",
    firstVisit: true,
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
  function relayout(instant) {
    if (!active) return;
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
    if (instant) root.classList.add("kit-comp-instant");
    stage.style.height = stageHeight(pos, free, frac, o.monitor) + "px";
    if (instant) {
      void stage.offsetHeight;
      root.classList.remove("kit-comp-instant");
    }
    label();
  }
  function setPos(p, instant) {
    pos = p;
    relayout(instant);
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
  new ResizeObserver(() => relayout(true)).observe(layout);
  onLang(label);
  apply();

  // first visit of a lab that rests in Watch: the panel rises for a moment, so the tabs are seen to hold something
  if (active && o.firstVisit && restPos === 1 && !store.get("compSeen")) {
    store.set("compSeen", "1");
    // unless somebody is already at work: then it stays where they put it
    let busy = false;
    addEventListener("pointerdown", () => (busy = true), { capture: true, once: true });
    setTimeout(() => !busy && pos === 1 && setPos(2), 700);
    setTimeout(() => !busy && pos === 2 && !pushed && setPos(1), 2000);
  }
  return {
    get pos() {
      return pos;
    },
    go,
    relayout,
  };
}
