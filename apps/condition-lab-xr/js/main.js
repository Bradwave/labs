// Condition Lab XR · main.js
// Entry point: kit setup (header, info, settings, language, theme, PWA), then the XR app (app.js).
import { initKit, initTabs, icon, toast, fmtNum, parseNum, markDefaults, showQR, sound } from "../../kit/kit.js";
import { initCompositions } from "../../kit/phone.js";
import STRINGS from "./strings.js";
import { startApp } from "./app.js";

const VERSION = "0.1.0";

const app = { reset: () => {}, share: () => {}, url: () => location.href };
const kit = initKit({
  slug: "condition-lab-xr",
  name: "Condition Lab XR",
  version: VERSION,
  strings: STRINGS,
  menu: [
    { icon: "link", label: "menu.share", onClick: () => app.share() },
    { icon: "qr", label: "kit.qr", onClick: () => showQR(app.url()) },
    { icon: "reset", label: "menu.reset", onClick: () => app.reset() },
  ],
});
for (const b of document.querySelectorAll("[data-ic]")) b.insertAdjacentHTML("afterbegin", icon(b.dataset.ic));
// le schede del pannello: le stesse della finestra nel visore (DESIGN.md §5)
initTabs();
Object.assign(app, startApp({ ...kit, toast, icon, fmtNum, parseNum, sound, showQR, version: VERSION }));
markDefaults();
initCompositions({ rest: "watch", split: 0.5 });
