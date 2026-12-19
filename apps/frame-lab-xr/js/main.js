// Frame Lab XR · main.js
// Punto di ingresso: avvia il kit (intestazione, info, impostazioni, lingua, tema, PWA) e la scena XR (app.js).
import { initKit, initTabs, icon, toast, fmtNum, parseNum, showQR, sound, markDefaults } from "../../kit/kit.js";
import { initCompositions } from "../../kit/phone.js";
import STRINGS from "./strings.js";
import { startApp } from "./app.js";

const VERSION = "0.2.0";

const app = { reset: () => {}, share: () => {}, url: () => location.href };
const kit = initKit({
  slug: "frame-lab-xr",
  name: "Frame Lab XR",
  version: VERSION,
  strings: STRINGS,
  menu: [
    { icon: "link", label: "menu.share", onClick: () => app.share() },
    { icon: "qr", label: "kit.qr", onClick: () => showQR(app.url()) },
    { icon: "reset", label: "menu.reset", onClick: () => app.reset() },
  ],
});
for (const b of document.querySelectorAll("[data-ic]")) b.insertAdjacentHTML("afterbegin", icon(b.dataset.ic));
// Le schede del pannello coincidono con quelle della finestra flottante nel visore (DESIGN.md §17)
initTabs();
Object.assign(app, startApp({ ...kit, toast, icon, fmtNum, parseNum, sound, showQR, version: VERSION }));
markDefaults();
initCompositions({ rest: "watch", split: 0.5 });
