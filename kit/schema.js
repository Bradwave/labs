// lab-kit · schema.js (Kit 1.0)
// Declarative control schema with DOM rendering, changed-settings chips, Basic/Full teacher lock,
// compact URL hash state, and XRWindow item adapter. Must never import outside kit/.
import { t, fmtNum, sliders, markDefaults } from "./kit.js";

/**
 * Control descriptor shape:
 * {
 *   id: string,
 *   type: "slider" | "toggle" | "seg" | "select",
 *   label: string,            // i18n key or plain text
 *   hint?: string,            // optional sub-label for toggles
 *   unit?: string,            // e.g. "kg", "m/s"
 *   decimals?: number,        // slider readout decimals
 *   min?: number, max?: number, step?: number,
 *   options?: [{ v, label }], // for seg / select
 *   default: number | boolean | string,
 *   level?: "essential" | "more", // default "essential"
 *   tab?: string,
 *   group?: string,
 *   showWhen?: (state) => boolean,
 * }
 */

export function defaultState(schema) {
  const s = {};
  for (const c of schema) s[c.id] = c.default;
  return s;
}

export function isChanged(ctrl, val) {
  if (typeof ctrl.default === "number") return Math.abs(Number(val) - ctrl.default) > (ctrl.step ? ctrl.step * 0.25 : 1e-6);
  return val !== ctrl.default;
}

export function changedControls(schema, state, { onlyMore = false } = {}) {
  return schema.filter((c) => {
    if (onlyMore && (c.level || "essential") !== "more") return false;
    if (c.showWhen && !c.showWhen(state)) return false;
    return isChanged(c, state[c.id]);
  });
}

/** Encode only non-default values (plus optional teacher level lock) into a compact URL hash string. */
export function encodeSchemaState(schema, state, { level } = {}) {
  const parts = [];
  if (level === "basic") parts.push("level=basic");
  for (const c of schema) {
    const v = state[c.id];
    if (!isChanged(c, v)) continue;
    if (c.type === "toggle") parts.push(`${encodeURIComponent(c.id)}=${v ? 1 : 0}`);
    else if (c.type === "slider") parts.push(`${encodeURIComponent(c.id)}=${encodeURIComponent(String(+Number(v).toFixed(4)))}`);
    else parts.push(`${encodeURIComponent(c.id)}=${encodeURIComponent(String(v))}`);
  }
  return parts.join("&");
}

/** Decode a URL hash into a partial state patch + optional teacher level lock ("basic" | "full" | null). */
export function decodeSchemaState(schema, hash) {
  const byId = Object.fromEntries(schema.map((c) => [c.id, c]));
  const state = defaultState(schema);
  let level = null;
  const raw = String(hash || "").replace(/^#/, "");
  if (!raw) return { state, level };
  for (const pair of raw.split("&")) {
    const idx = pair.indexOf("=");
    if (idx < 0) continue;
    const k = decodeURIComponent(pair.slice(0, idx));
    const v = decodeURIComponent(pair.slice(idx + 1));
    if (k === "level" && (v === "basic" || v === "full")) { level = v; continue; }
    const c = byId[k];
    if (!c) continue;
    if (c.type === "toggle") {
      state[k] = v === "1" || v === "true";
    } else if (c.type === "slider") {
      const n = Number(v);
      if (Number.isFinite(n)) state[k] = Math.min(c.max ?? n, Math.max(c.min ?? n, n));
    } else if (c.options && c.options.some((o) => String(o.v) === v)) {
      state[k] = v;
    }
  }
  return { state, level };
}

/**
 * Convert a schema (or a tab subset) into kit/xr/window.js XRWindow item descriptors.
 * Supported mappings: slider → { type: "slider" }, toggle → { type: "toggle" }, seg/select → { type: "seg" }.
 */
export function toXRItems(schema, state, { onChange, translate = t, tab, includeMore = true } = {}) {
  const items = [];
  for (const c of schema) {
    if (tab && c.tab && c.tab !== tab) continue;
    if (!includeMore && c.level === "more") continue;
    if (c.showWhen && !c.showWhen(state)) continue;
    const lbl = translate(c.label);
    if (c.type === "slider") {
      items.push({
        id: c.id,
        type: "slider",
        label: lbl,
        min: c.min,
        max: c.max,
        step: c.step,
        value: () => state[c.id],
        fmt: (v) => fmtNum(v, c.decimals ?? 2, c.unit || ""),
        set: (v) => { state[c.id] = v; onChange && onChange(c.id, v); },
      });
    } else if (c.type === "toggle") {
      items.push({
        id: c.id,
        type: "toggle",
        label: lbl,
        on: () => !!state[c.id],
        tap: () => { state[c.id] = !state[c.id]; onChange && onChange(c.id, state[c.id]); },
      });
    } else if ((c.type === "seg" || c.type === "select") && c.options?.length) {
      items.push({
        id: c.id,
        type: "seg",
        label: lbl,
        options: c.options.map((o) => ({ v: o.v, label: translate(o.label) })),
        value: () => state[c.id],
        set: (v) => { state[c.id] = v; onChange && onChange(c.id, v); },
      });
    }
  }
  return items;
}

/**
 * Render a schema into a DOM container with automatic Essentials / More fold, changed-settings chips,
 * and Basic/Full teacher lock. Returns { sync(), setLevel(lvl) }.
 */
export function renderControls(schema, state, root, { onChange, translate = t, level = "full", moreTitle = "More" } = {}) {
  let curLevel = level;
  const essentials = schema.filter((c) => (c.level || "essential") !== "more");
  const extras = schema.filter((c) => c.level === "more");
  const nodes = new Map();

  const buildOne = (c) => {
    const wrap = document.createElement("div");
    wrap.dataset.ctlId = c.id;
    if (c.type === "slider") {
      wrap.className = "ctl";
      const lbl = document.createElement("label");
      const id = `ks-${c.id}`;
      lbl.htmlFor = id;
      const sp = document.createElement("span");
      const out = document.createElement("b");
      lbl.append(sp, out);
      const inp = document.createElement("input");
      inp.type = "range";
      inp.id = id;
      inp.min = String(c.min);
      inp.max = String(c.max);
      inp.step = String(c.step ?? "any");
      inp.dataset.default = String(c.default);
      inp.value = String(state[c.id]);
      inp.addEventListener("input", () => {
        state[c.id] = Number(inp.value);
        sync();
        onChange && onChange(c.id, state[c.id]);
      });
      wrap.append(lbl, inp);
      nodes.set(c.id, { wrap, c, sp, out, inp });
    } else if (c.type === "toggle") {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "tg";
      btn.setAttribute("aria-pressed", String(!!state[c.id]));
      const txt = document.createElement("span");
      txt.className = "txt";
      const sp = document.createElement("span");
      txt.append(sp);
      let sm = null;
      if (c.hint) { sm = document.createElement("small"); txt.append(sm); }
      const box = document.createElement("span");
      box.className = "box";
      btn.append(txt, box);
      btn.addEventListener("click", () => {
        state[c.id] = !state[c.id];
        sync();
        onChange && onChange(c.id, state[c.id]);
      });
      wrap.append(btn);
      nodes.set(c.id, { wrap, c, sp, sm, btn });
    } else if (c.type === "seg") {
      wrap.className = "ctl";
      const lbl = document.createElement("label");
      const sp = document.createElement("span");
      lbl.append(sp);
      const seg = document.createElement("div");
      seg.className = "seg small";
      seg.setAttribute("role", "group");
      const btns = (c.options || []).map((o) => {
        const b = document.createElement("button");
        b.type = "button";
        b.dataset.v = String(o.v);
        b.addEventListener("click", () => {
          state[c.id] = o.v;
          sync();
          onChange && onChange(c.id, state[c.id]);
        });
        seg.append(b);
        return { b, o };
      });
      wrap.append(lbl, seg);
      nodes.set(c.id, { wrap, c, sp, btns });
    } else if (c.type === "select") {
      wrap.className = "ctl";
      const lbl = document.createElement("label");
      const sp = document.createElement("span");
      lbl.append(sp);
      const selWrap = document.createElement("label");
      selWrap.className = "sel";
      const sel = document.createElement("select");
      const opts = (c.options || []).map((o) => {
        const op = document.createElement("option");
        op.value = String(o.v);
        sel.append(op);
        return { op, o };
      });
      sel.addEventListener("change", () => {
        state[c.id] = sel.value;
        sync();
        onChange && onChange(c.id, state[c.id]);
      });
      selWrap.append(sel);
      wrap.append(lbl, selWrap);
      nodes.set(c.id, { wrap, c, sp, sel, opts });
    }
    return wrap;
  };

  root.innerHTML = "";
  for (const c of essentials) root.append(buildOne(c));

  let chgBox = null, moreBtn = null, moreBox = null;
  if (extras.length) {
    chgBox = document.createElement("div");
    chgBox.className = "changed";
    chgBox.setAttribute("aria-live", "polite");
    moreBtn = document.createElement("button");
    moreBtn.type = "button";
    moreBtn.className = "more";
    moreBtn.setAttribute("aria-expanded", "false");
    moreBtn.innerHTML = `<span class="mt"></span><span class="ms"></span><svg class="ki" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 9l7 7 7-7"/></svg>`;
    moreBox = document.createElement("div");
    moreBox.hidden = true;
    for (const c of extras) moreBox.append(buildOne(c));
    moreBtn.addEventListener("click", () => {
      moreBox.hidden = !moreBox.hidden;
      moreBtn.setAttribute("aria-expanded", String(!moreBox.hidden));
    });
    root.append(chgBox, moreBtn, moreBox);
  }

  sliders(root);
  markDefaults(root);

  function sync() {
    for (const { wrap, c, sp, out, inp, sm, btn, btns, sel, opts } of nodes.values()) {
      const vis = !c.showWhen || !!c.showWhen(state);
      wrap.hidden = !vis;
      if (sp) sp.textContent = translate(c.label);
      if (sm && c.hint) sm.textContent = translate(c.hint);
      if (c.type === "slider") {
        if (Number(inp.value) !== state[c.id]) inp.value = String(state[c.id]);
        out.textContent = fmtNum(state[c.id], c.decimals ?? 2, c.unit || "");
      } else if (c.type === "toggle") {
        btn.setAttribute("aria-pressed", String(!!state[c.id]));
      } else if (c.type === "seg") {
        for (const { b, o } of btns) {
          b.textContent = translate(o.label);
          b.classList.toggle("on", state[c.id] === o.v);
        }
      } else if (c.type === "select") {
        for (const { op, o } of opts) op.textContent = translate(o.label);
        sel.value = String(state[c.id]);
      }
    }
    if (moreBtn && moreBox) {
      const hideMore = curLevel === "basic";
      moreBtn.hidden = hideMore;
      if (hideMore) moreBox.hidden = true;
      moreBtn.querySelector(".mt").textContent = translate(moreTitle);
      moreBtn.querySelector(".ms").textContent = extras.map((c) => translate(c.label)).join(" · ");
      chgBox.innerHTML = "";
      if (!hideMore) {
        for (const c of changedControls(schema, state, { onlyMore: true })) {
          const chip = document.createElement("span");
          chip.className = "chg";
          const valStr = c.type === "slider" ? fmtNum(state[c.id], c.decimals ?? 2, c.unit || "") : c.type === "toggle" ? (state[c.id] ? "on" : "off") : String(state[c.id]);
          chip.textContent = `${translate(c.label)}: ${valStr}`;
          const x = document.createElement("button");
          x.type = "button";
          x.textContent = "×";
          x.setAttribute("aria-label", `${translate("kit.close")} ${translate(c.label)}`);
          x.addEventListener("click", () => {
            state[c.id] = c.default;
            sync();
            onChange && onChange(c.id, state[c.id]);
          });
          chip.append(x);
          chgBox.append(chip);
        }
      }
    }
  }

  sync();
  return {
    sync,
    setLevel(lvl) { curLevel = lvl === "basic" ? "basic" : "full"; sync(); },
  };
}
