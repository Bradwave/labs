// Detach Lab · main.js
// Kit bootstrap (header, info, settings, language, theme, phone compositions, PWA) bridging to the classic physics scripts.
import { initKit, initTabs, icon, toast, showQR, onLang, onTheme, markDefaults, sliders } from "../../kit/kit.js";
import { initCompositions } from "../../kit/phone.js";
import { stageViews } from "../../kit/stage.js";
import STRINGS from "./strings.js";

const VERSION = "2.0.0";

const kit = initKit({
  slug: "detach-lab",
  name: "Detach Lab",
  version: VERSION,
  strings: STRINGS,
  menu: [
    { icon: "link", label: "menu.share", onClick: () => window.detachCopyLink && window.detachCopyLink() },
    { icon: "qr", label: "kit.qr", onClick: () => showQR(window.detachShareUrl ? window.detachShareUrl() : location.href) },
    { icon: "reset", label: "menu.reset", onClick: () => window.detachResetAll && window.detachResetAll() },
  ],
});

for (const b of document.querySelectorAll("[data-ic]")) b.insertAdjacentHTML("afterbegin", icon(b.dataset.ic));
window.DETACH_KIT = { ...kit, icon, toast, sliders };

if (window.detachBoot) window.detachBoot(window.DETACH_KIT);

initTabs(document, (id) => {
  if (window.detachSetTab) window.detachSetTab(id);
});
sliders(document.getElementById("sliders"));
markDefaults();
onLang((l) => window.detachSetLang && window.detachSetLang(l));
onTheme(() => window.detachRepaint && window.detachRepaint());
initCompositions({ rest: "watch", split: 0.5 });

// the other frames as pictures (kit: stageViews), drawn by scene.js on a canvas that is not in the page
/* global P, drawSpace */
const INKS = [1.5, ["--accent", "--ok", "--weak", "--miss", "--gal"]];
const half = document.createElement("canvas");
stageViews({
  playing: () => P.playing,
  inks: { lab: INKS, ion: INKS, both: INKS },
  draw(view, to) {
    const n = view === "both" ? 2 : 1,
      c = document.createElement("canvas");
    half._w = to.clientWidth * 3;
    half._h = (to.clientHeight * 3) / n;
    for (let i = 0; i < n; i++) {
      drawSpace(half, view === "both" ? ["lab", "ion"][i] : view);
      if (!i) {
        c.width = half.width;
        c.height = half.height * n;
      }
      c.getContext("2d").drawImage(half, 0, i * half.height);
    }
    return c;
  },
});
