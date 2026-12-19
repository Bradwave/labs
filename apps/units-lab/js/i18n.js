// Units Lab · i18n.js
// Delegates language state and markup translation to the shared kit when bound (main.js),
// while staying pure and importable in Node tests without a DOM or ../../kit resolution.

import DICT from "./strings.js";

let _kit = null;
let _lang = "it";

function bindKit(kit) {
  _kit = kit;
}

const getLang = () => (_kit ? _kit.getLang() : _lang);

function setLang(l) {
  if (_kit) _kit.setLang(l);
  else if (l === "it" || l === "en") _lang = l;
}

function t(key, ...args) {
  const lang = getLang();
  let s = DICT[lang]?.[key] ?? DICT.en[key] ?? DICT.it[key] ?? key;
  if (args.length) s = s.replace(/\{(\d)\}/g, (m, i) => (args[+i] !== undefined ? args[+i] : m));
  return s;
}

function applyI18n(root = document) {
  if (_kit) _kit.applyI18n(root);
}

export { DICT, bindKit, t, getLang, setLang, applyI18n };
