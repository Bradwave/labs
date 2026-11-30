// Attractor Lab XR · main.js
// Entry point: kit setup (header, info, settings, language, theme, PWA), then the XR app (app.js).
// The maths (ifs3d.js) and grab controller (grab.js) are classic scripts loaded before this module (globals IFS3D, Grab, THREE).
import { initKit, icon, toast, fmtNum, showQR } from "../../kit/kit.js";
import STRINGS from "./strings.js";
import { startApp } from "./app.js";

const VERSION = "0.1.0";

const app = { reset: () => {}, share: () => {}, url: () => location.href, saveFile: () => {}, loadFile: () => {} };
const kit = initKit({
  slug: "attractor-lab-xr",
  name: "Attractor Lab XR",
  version: VERSION,
  strings: STRINGS,
  menu: [
    { icon: "link", label: "menu.share", onClick: () => app.share() },
    { icon: "qr", label: "kit.qr", onClick: () => showQR(app.url()) },
    { icon: "download", label: "menu.save", onClick: () => app.saveFile() },
    { icon: "upload", label: "menu.load", onClick: () => app.loadFile() },
    { icon: "reset", label: "menu.reset", onClick: () => app.reset() },
  ],
});
for (const b of document.querySelectorAll("[data-ic]")) b.insertAdjacentHTML("afterbegin", icon(b.dataset.ic));
Object.assign(app, startApp({ ...kit, toast, icon, fmtNum, version: VERSION }));
