// Detach Lab · main.js
// Kit bootstrap (header, info, settings, language, theme, phone compositions, PWA) bridging to the classic physics scripts.
import { initKit, initTabs, icon, toast, showQR, onLang, onTheme, markDefaults, sliders, slide } from "../../kit/kit.js";
import { initCompositions } from "../../kit/phone.js";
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
slide(document.getElementById("quick"));
onLang((l) => window.detachSetLang && window.detachSetLang(l));
onTheme(() => window.detachRepaint && window.detachRepaint());
initCompositions({ rest: "watch", split: 0.5 });
