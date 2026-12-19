// Corridor Lab XR · main.js
// Punto d'ingresso: inizializza il kit (header, info, impostazioni, lingua, tema, PWA) e avvia l'app XR (app.js).
import { initKit, initTabs, icon, toast, fmtNum, parseNum, niceTicks, markDefaults, showQR, sound } from "../../kit/kit.js";
import { initCompositions } from "../../kit/phone.js";
import STRINGS from "./strings.js";
import { startApp } from "./app.js";

const VERSION = "0.2.0";

const app = { reset: () => {}, share: () => {}, url: () => location.href };
const kit = initKit({
  slug: "corridor-lab-xr",
  name: "Corridor Lab XR",
  version: VERSION,
  strings: STRINGS,
  menu: [
    { icon: "link", label: "menu.share", onClick: () => app.share() },
    { icon: "qr", label: "kit.qr", onClick: () => showQR(app.url()) },
    { icon: "reset", label: "menu.reset", onClick: () => app.reset() },
  ],
});
for (const b of document.querySelectorAll("[data-ic]")) b.insertAdjacentHTML("afterbegin", icon(b.dataset.ic));
// le schede del pannello: le stesse della finestra nel visore (DESIGN.md §5 e §17)
initTabs();
Object.assign(app, startApp({ ...kit, toast, icon, fmtNum, parseNum, niceTicks, markDefaults, sound, showQR, version: VERSION }));
markDefaults();
initCompositions({ rest: "watch", split: 0.5 });
