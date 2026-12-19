// Force Lab XR · main.js
// Entry point: kit setup (header, info, settings, language, theme, PWA), then the XR app (app.js).
// The physics and the panels are classic scripts loaded before this module (globals Physics, Tracks, Input, XRPanel, Pointer, THREE); kit/xr is imported by app.js.
import { initKit, initTabs, icon, toast, showQR, sound } from "../../kit/kit.js";
import { initCompositions } from "../../kit/phone.js";
import STRINGS from "./strings.js";
import { startApp } from "./app.js";

const VERSION = "0.2.0";

const kit = initKit({
  slug: "force-lab-xr",
  name: "Force Lab XR",
  version: VERSION,
  strings: STRINGS,
  menu: [],
});
for (const b of document.querySelectorAll("[data-ic]")) b.insertAdjacentHTML("afterbegin", icon(b.dataset.ic));
// le schede del pannello: le stesse della finestra nel visore (DESIGN.md §5)
initTabs();
startApp({ ...kit, icon, sound, toast, showQR, version: VERSION });
initCompositions({ rest: "watch", split: 0.5 });
