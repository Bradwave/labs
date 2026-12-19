// Relative Motion Lab · setup.js
// Set-up panel: frame motion, rotation, object motion and duration using kit .num inputs and parseNum.
import { t, getLang, parseNum, enhanceNumbers } from "../../kit/kit.js";
import { $, $$ } from "./dom.js";
import { TYPES, DEF, LAB } from "./motion.js";
import { st, loadPreset, U, rotating, dispUnit } from "./state.js";
import { refit } from "./layout.js";
import { updateFrameMsg } from "./compare.js";
import { updPredUI } from "./predict.js";

export function fmtField(x) {
  let s = String(+(+x).toPrecision(6));
  if (getLang() === "it") s = s.replace(".", ",");
  return s;
}

export function typeOptions(sel) {
  const cur = sel.value;
  sel.innerHTML = Object.keys(TYPES)
    .map((k) => `<option value="${k}">${t("type." + k)}</option>`)
    .join("");
  if (cur && TYPES[cur]) sel.value = cur;
}

export function fieldsHTML(keys, p, isFrame) {
  return keys
    .map((k) => {
      const [lo, up, u, isKey] = LAB[k];
      const raw = isFrame ? up : lo;
      const lbl = isKey ? t(raw) : raw;
      return `<label class="num fld-num"><span class="fld-lbl"><span>${lbl}</span> <span class="unit">${U(u)}</span></span><input type="text" inputmode="decimal" data-k="${k}" value="${fmtField(p[k])}"></label>`;
    })
    .join("");
}

function renderFields(id, keys, p, isFrame) {
  const box = $(id);
  box.innerHTML = fieldsHTML(keys, p, isFrame);
  enhanceNumbers(box);
}

export function buildSetup() {
  $("#fType").value = st.frame.type;
  $("#oType").value = st.obj.type;
  renderFields("#fFields", TYPES[st.frame.type].keys, st.frame.p, true);
  renderFields("#oFields", TYPES[st.obj.type].keys, st.obj.p, false);
  renderFields("#rFields", ["Om", "th0"], st.rot, true);
  $("#rotBox").open = rotating();
  $$("#inSeg button").forEach((b) => {
    const on = b.dataset.in === st.obj.in;
    b.classList.toggle("on", on);
    b.setAttribute("aria-pressed", String(on));
  });
  $("#durIn").value = fmtField(st.T);
  $("#tUnit").textContent = dispUnit(st.units[1]);
  $("#edited").hidden = !st.edited;
}

export function relabelSetup() {
  typeOptions($("#fType"));
  typeOptions($("#oType"));
  buildSetup();
}

export function changed() {
  st.edited = true;
  $("#edited").hidden = false;
  if (st.pred.strokes.length && !st.pred.on) {
    st.pred.strokes = [];
    updPredUI();
  }
  refit();
  updateFrameMsg();
}

export function setType(m, type) {
  m.type = type;
  for (const k of TYPES[type].keys) if (m.p[k] === undefined) m.p[k] = DEF[k];
}

export const onField = (get) => (e) => {
  const k = e.target.dataset.k;
  if (!k) return;
  const v = parseNum(e.target.value);
  if (!Number.isFinite(v)) return;
  get()[k] = v;
  changed();
};

export function initSetup() {
  typeOptions($("#fType"));
  typeOptions($("#oType"));
  $("#fType").addEventListener("change", (e) => {
    setType(st.frame, e.target.value);
    renderFields("#fFields", TYPES[st.frame.type].keys, st.frame.p, true);
    changed();
  });
  $("#oType").addEventListener("change", (e) => {
    setType(st.obj, e.target.value);
    renderFields("#oFields", TYPES[st.obj.type].keys, st.obj.p, false);
    changed();
  });
  const wireFields = (id, get) => {
    const el = $(id);
    const fn = onField(get);
    el.addEventListener("input", fn);
    el.addEventListener("change", fn);
  };
  wireFields("#fFields", () => st.frame.p);
  wireFields("#oFields", () => st.obj.p);
  wireFields("#rFields", () => st.rot);
  $("#inSeg").addEventListener("click", (e) => {
    const b = e.target.closest("button");
    if (!b || b.dataset.in === st.obj.in) return;
    st.obj.in = b.dataset.in;
    $$("#inSeg button").forEach((x) => {
      const on = x === b;
      x.classList.toggle("on", on);
      x.setAttribute("aria-pressed", String(on));
    });
    changed();
  });
  const onDur = (e) => {
    const v = parseNum(e.target.value);
    if (!(Number.isFinite(v) && v >= 0.1)) return;
    st.T = v;
    changed();
  };
  $("#durIn").addEventListener("input", onDur);
  $("#durIn").addEventListener("change", onDur);
  $("#restoreBtn").addEventListener("click", () => loadPreset(st.id));
}
