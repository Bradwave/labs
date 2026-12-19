/* Italian and English strings (backing store in ./strings.js). T(key, ...args) fills {0}, {1}… */
import STR from './strings.js';

export let LANG = 'it';
export function setLang(l) {
  if (l === 'it' || l === 'en') LANG = l;
  if (typeof document !== 'undefined') document.documentElement.lang = LANG;
}

export function T(k, ...a) {
  let s = STR[LANG]?.[k]; if (s == null) s = STR.en?.[k]; if (s == null) s = k;
  return s.replace(/\{(\d)\}/g, (m, i) => (a[+i] !== undefined ? a[+i] : m));
}
export function num(v, sd = 3) {
  if (!isFinite(v)) return '–';
  if (Math.abs(v) < 1e-9) return '0';
  const a = Math.abs(v);
  let s;
  if (a >= 1e6 || a < 1e-4) s = v.toExponential(sd - 1);
  else s = String(Number(v.toPrecision(Math.max(sd, Math.floor(Math.log10(a)) + 1))));
  if (LANG === 'it') s = s.replace('.', ',');
  return s.replace('-', '−');
}
/* values on screen use a fixed number of decimals, so they do not jump around while they change */
let DEC = 2;
export function setDec(d) { DEC = d; }
export function fx(v, d = DEC) {
  if (!isFinite(v)) return '–';
  let s = v.toFixed(d);
  if (/^-0(\.0*)?$/.test(s)) s = s.slice(1);
  if (LANG === 'it') s = s.replace('.', ',');
  return s.replace('-', '−');
}
export function applyI18n(root) {
  document.documentElement.lang = LANG;
  root.querySelectorAll('[data-i18n]').forEach(e => {
    const k = e.dataset.i18n;
    if (k.startsWith('kit.')) return;
    e.textContent = T(k);
  });
  root.querySelectorAll('[data-i18n-title]').forEach(e => {
    const k = e.dataset.i18nTitle;
    if (k.startsWith('kit.')) return;
    const t = T(k); e.title = t; e.setAttribute('aria-label', t);
  });
  root.querySelectorAll('[data-i18n-aria]').forEach(e => {
    const k = e.dataset.i18nAria;
    if (k.startsWith('kit.')) return;
    e.setAttribute('aria-label', T(k));
  });
}
