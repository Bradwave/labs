// Epicycle Lab · images.js
// The images to trace: loading (scaled down, so they fit in the browser's storage), storage, the list in the panel.
import { t, icon, store, toast, sliders, fmtNum, getLang } from "../../kit/kit.js";
import { S } from "./state.js";

const MAX = 1000; // px, the longer side
const list = document.getElementById("images");

const load = (src) =>
  new Promise((ok, no) => {
    const el = new Image();
    el.onload = () => ok(el);
    el.onerror = no;
    el.src = src;
  });

export async function addImage(file) {
  const url = URL.createObjectURL(file);
  try {
    const el = await load(url);
    const f = Math.min(1, MAX / Math.max(el.naturalWidth, el.naturalHeight));
    const c = document.createElement("canvas");
    c.width = Math.max(1, Math.round(el.naturalWidth * f));
    c.height = Math.max(1, Math.round(el.naturalHeight * f));
    const x = c.getContext("2d");
    x.fillStyle = "#fff"; // JPEG has no transparency
    x.fillRect(0, 0, c.width, c.height);
    x.drawImage(el, 0, 0, c.width, c.height);
    const src = c.toDataURL("image/jpeg", 0.8);
    const k = Math.min((S.sheet.w * 0.9) / c.width, (S.sheet.h * 0.9) / c.height);
    const w = c.width * k,
      h = c.height * k;
    S.images.push({ name: file.name, src, el: await load(src), x: -w / 2, y: h / 2, w, h, opacity: 0.4 });
    S.img = S.images.length - 1;
    S.sel = -1;
    return true;
  } catch (e) {
    toast(t("toast.badImage"), { kind: "error" });
    return false;
  } finally {
    URL.revokeObjectURL(url);
  }
}

// true if it is really there: the store never throws, and a full one keeps the old value
export function put(name, data) {
  const s = JSON.stringify(data);
  store.set(name, s);
  return store.get(name) === s;
}
let warned = false;
export function warnFull() {
  if (!warned) toast(t("toast.full"), { kind: "warn", ms: 5000 });
  warned = true;
}
export function saveImages() {
  const data = S.images.map(({ name, src, x, y, w, h, opacity }) => ({ name, src, x, y, w, h, opacity }));
  if (!data.length) store.remove("images");
  else if (!put("images", data)) warnFull();
}
export async function restoreImages() {
  const data = store.getJSON("images", []);
  if (!Array.isArray(data)) return;
  for (const m of data) {
    if (![m?.x, m?.y, m?.w, m?.h, m?.opacity].every(Number.isFinite) || !/^data:image\//.test(m.src)) continue;
    try {
      S.images.push({ ...m, name: String(m.name), el: await load(m.src) });
    } catch (e) {
      /* skip it */
    }
  }
}

let shown = null;
export function renderImages({ pick, change, remove }) {
  // the rows are made again only when they would be different (this runs at every touch of the eraser)
  const now = [getLang(), S.img, ...S.images.map((m) => m.src)];
  if (shown && now.length === shown.length && now.every((v, i) => v === shown[i]) && S.images.every((m, i) => m === shown.rows[i])) return;
  shown = Object.assign(now, { rows: S.images.slice() });
  list.textContent = "";
  S.images.forEach((m, i) => {
    const row = document.createElement("div");
    row.className = "imgrow" + (i === S.img ? " on" : "");
    row.innerHTML = `<button class="thumb" type="button"></button><div class="ctl"><label><span>${t("img.opacity")}</span><b></b></label><input type="range" min="0" max="1" step="0.05"></div><button class="btn ic" type="button">${icon("close")}</button>`;
    const [thumb, ctl, del] = row.children;
    thumb.style.backgroundImage = `url("${m.src}")`;
    thumb.title = m.name;
    thumb.setAttribute("aria-label", t("img.pick", { name: m.name }));
    thumb.addEventListener("click", () => pick(i));
    const r = ctl.querySelector("input"),
      out = ctl.querySelector("b");
    r.setAttribute("aria-label", `${t("img.opacity")}, ${m.name}`);
    const show = () => (out.textContent = fmtNum(m.opacity * 100, 0) + "%");
    r.value = m.opacity;
    show();
    r.addEventListener("input", () => {
      m.opacity = +r.value;
      show();
      change();
    });
    r.addEventListener("change", () => {
      S.imagesMoved = true;
      change(true);
    });
    del.setAttribute("aria-label", t("img.delete"));
    del.title = t("img.delete");
    del.addEventListener("click", () => remove(i));
    list.append(row);
  });
  sliders(list);
}
