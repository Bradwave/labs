// Labs kit · hand/ui.js
// The interface pieces every hand-tracking lab shares (DESIGN.md §20), built from kit components and kit strings
// (kit.hand.*): the camera button, the Hands settings group, the camera preview on the stage and the hand drawn on the
// canvas. Labs import this file only if they use hands; it loads nothing heavy (the model waits for the button).
import { t, toast, store, icon, fmtNum, onLang } from "../kit.js";
import { BONES } from "./pose.js";

// The webcam button in the toolbar: starts and stops the tracker, shows the download as a percentage, toasts when the
// hands are ready and explains every failure. btn: a .btn (an icon is added); onChange(state) after each change.
export function cameraButton(btn, tracker, { onChange } = {}) {
  if (!btn.querySelector(".ki")) btn.insertAdjacentHTML("afterbegin", icon("hand"));
  let lbl = btn.querySelector(".lbl");
  if (!lbl) {
    lbl = document.createElement("span");
    lbl.className = "lbl";
    btn.append(lbl);
  }
  const prev = tracker.onStatus;
  const paint = () => {
    const s = tracker.state;
    lbl.textContent = s === "loading" ? t("kit.hand.loading", { p: Math.round(tracker.progress * 100) }) : t("kit.hand.cam");
    btn.classList.toggle("on", s === "ready");
    btn.setAttribute("aria-pressed", String(s === "ready" || s === "loading"));
    btn.title = t(s === "ready" ? "kit.hand.stopTip" : "kit.hand.startTip");
  };
  tracker.onStatus = (st) => {
    prev?.(st);
    paint();
    if (st.state === "ready") toast(t("kit.hand.ready"), { kind: "ok", title: t("kit.hand.cam"), ms: 3200 });
    if (st.state === "error") toast(t("kit.hand.err." + (st.error?.code || "load")), { kind: "error", ms: 7000 });
    if (st.state !== "loading" || st.progress === 0) onChange?.(st.state);
  };
  btn.addEventListener("click", () => {
    if (tracker.state === "ready" || tracker.state === "loading") tracker.stop();
    else tracker.start().catch(() => {}); // the failure is toasted by onStatus
  });
  onLang(paint);
  paint();
  return { paint };
}

// The Hands group of a settings pane: camera preview, the hand on the canvas, smoothing, and (with two: true) one or two
// hands. Remembers the choices (kit store, hand.*). Returns the live settings { preview, skeleton } and status(), which
// writes the tracker's rate into the group's note (call it about once a second).
export function handSettings(el, tracker, { two = false, preview = null } = {}) {
  const S = {
    preview: store.get("hand.preview") !== "0",
    skeleton: store.get("hand.skeleton") !== "0",
  };
  const smooth = store.get("hand.smooth");
  if (smooth) tracker.setSmoothing(smooth);
  const hands = +store.get("hand.count");
  if (two && (hands === 1 || hands === 2)) tracker.numHands = hands;
  const sync = () => {
    if (preview) preview.hidden = !(S.preview && tracker.running);
  };
  const build = () => {
    const tg = (k, label, hint) =>
      `<button class="tg" type="button" data-hk="${k}" aria-pressed="${S[k]}"><span class="txt"><span>${t(label)}</span><small>${t(hint)}</small></span><span class="box"></span></button>`;
    const seg = (name, value, opts) =>
      `<div class="seg small" role="group" data-hs="${name}" aria-label="${t("kit.hand." + name)}">${opts
        .map(([v, k]) => `<button type="button" data-v="${v}" class="${String(v) === String(value) ? "on" : ""}">${t(k)}</button>`)
        .join("")}</div>`;
    el.innerHTML =
      tg("preview", "kit.hand.preview", "kit.hand.previewHint") +
      tg("skeleton", "kit.hand.skeleton", "kit.hand.skeletonHint") +
      `<div class="ctl"><label><span>${t("kit.hand.smooth")}</span></label>${seg("smooth", tracker.smoothing, [
        ["low", "kit.hand.smooth.low"],
        ["mid", "kit.hand.smooth.mid"],
        ["high", "kit.hand.smooth.high"],
      ])}</div>` +
      (two
        ? `<div class="ctl"><label><span>${t("kit.hand.count")}</span></label>${seg("count", tracker.numHands, [
            [1, "kit.hand.one"],
            [2, "kit.hand.two"],
          ])}</div>`
        : "") +
      `<p class="note" data-hstatus></p><p class="note">${t("kit.hand.privacy")}</p>`;
    status();
  };
  el.addEventListener("click", (e) => {
    const b = e.target.closest("button");
    if (!b) return;
    if (b.dataset.hk) {
      const k = b.dataset.hk;
      S[k] = !S[k];
      b.setAttribute("aria-pressed", String(S[k]));
      store.set("hand." + k, S[k] ? "1" : "0");
      sync();
    }
    const g = b.closest("[data-hs]");
    if (g && b.dataset.v) {
      for (const x of g.children) x.classList.toggle("on", x === b);
      if (g.dataset.hs === "smooth") {
        tracker.setSmoothing(b.dataset.v);
        store.set("hand.smooth", b.dataset.v);
      } else if (+b.dataset.v !== tracker.numHands) {
        tracker.numHands = +b.dataset.v;
        store.set("hand.count", b.dataset.v);
        if (tracker.state === "ready") {
          tracker.stop();
          tracker.start().catch(() => {});
        }
      }
    }
  });
  function status() {
    const n = el.querySelector("[data-hstatus]");
    if (!n) return;
    n.textContent =
      tracker.state === "ready"
        ? t("kit.hand.status", { d: tracker.usedDelegate, f: fmtNum(tracker.fps, 0), ms: fmtNum(tracker.ms, 0) })
        : t("kit.hand.off");
    sync();
  }
  onLang(build);
  build();
  sync();
  return Object.assign(S, { status, sync });
}

// The camera preview: the tracker's own video, mirrored like the hands, in the bottom right corner of the stage.
// Shown by handSettings when the preview switch is on and the camera runs.
export function cameraPreview(wrap, tracker) {
  const v = tracker.video;
  v.classList.add("kit-cam");
  v.classList.toggle("mirror", tracker.mirror);
  v.hidden = true;
  wrap.append(v);
  return v;
}

// Draw the hands on a canvas (CSS pixels): the skeleton of every camera hand as a ghost in ink (§11: 35 %), and a ring
// at the point each hand acts with (its pinch point), filled while pinching. C: readColors(). opts.skeleton, opts.ring.
export function drawHands(ctx, hands, C, { skeleton = true, ring = true } = {}) {
  ctx.save();
  for (const h of hands) {
    if (h.source !== "camera") continue;
    if (skeleton && h.pts) {
      ctx.globalAlpha = 0.35;
      ctx.strokeStyle = ctx.fillStyle = C.ink;
      ctx.lineWidth = 3;
      ctx.lineCap = "square";
      ctx.beginPath();
      for (const [a, b] of BONES) {
        ctx.moveTo(h.pts[a].x, h.pts[a].y);
        ctx.lineTo(h.pts[b].x, h.pts[b].y);
      }
      ctx.stroke();
      for (const p of h.pts) ctx.fillRect(p.x - 2.5, p.y - 2.5, 5, 5);
      ctx.globalAlpha = 1;
    }
    if (ring) {
      const p = h.pinchPt;
      ctx.lineWidth = 2;
      ctx.strokeStyle = C.ink;
      ctx.beginPath();
      ctx.arc(p.x, p.y, h.pinch ? 7 : 11, 0, 2 * Math.PI);
      if (h.pinch) {
        ctx.fillStyle = C.accent;
        ctx.fill();
      }
      ctx.stroke();
    }
  }
  ctx.restore();
}
