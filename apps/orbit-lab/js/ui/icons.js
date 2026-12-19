// Orbit Lab · ui/icons.js
// Delegates standard icons to kit icon() and adds Orbit Lab-specific 24×24 SVG icons.
import { icon } from "../../../kit/kit.js";

const EXTRA = {
  fit: '<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/><circle cx="12" cy="12" r="3.5"/>',
  planet: '<circle cx="12" cy="12" r="7"/><path d="M3 15c3 2.5 15 2.5 18-3"/>',
  ship: '<path d="M12 3l6 14-6-3-6 3z"/>',
  history: '<path d="M4 12a8 8 0 1 0 2.5-5.8"/><path d="M4 4v5h5"/><path d="M12 8v4l3 2"/>',
  fly: '<path d="M12 3v12M7 8l5-5 5 5"/><path d="M5 20h14M8 17h8"/>',
  flag: '<path d="M5 21V4h13l-3 5 3 5H5"/>',
  arrowUp: '<path d="M12 19V5M6 11l6-6 6 6"/>',
  arrowDown: '<path d="M12 5v14M6 13l6 6 6-6"/>',
  arrowOut: '<path d="M12 19V5M7 10l5-5 5 5"/><path d="M5 21h14"/>',
  arrowIn: '<path d="M12 5v14M7 14l5 5 5-5"/><path d="M5 3h14"/>',
  bulb: '<path d="M9 18h6M10 21h4M8.5 14a5.5 5.5 0 1 1 7 0c-.8.7-1.5 1.5-1.5 2.5h-4c0-1-.7-1.8-1.5-2.5z"/>',
  trash: '<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/><path d="M10 11v6M14 11v6"/>',
  eye: '<path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
};

export function ic(name) {
  return icon(EXTRA[name] || name);
}

export function mountIcons(root = document) {
  root.querySelectorAll("[data-ic]").forEach((el) => {
    if (!el.dataset.icDone) {
      el.insertAdjacentHTML("afterbegin", ic(el.dataset.ic));
      el.dataset.icDone = "1";
    }
  });
}
