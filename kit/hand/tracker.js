// Labs kit · hand/tracker.js
// HandTracker: the user's hands, from the webcam or from the mouse / touch, as one list of hands in the lab's canvas
// pixels (DESIGN.md §20). The camera runs the vendored MediaPipe hand landmarker in a worker (worker.js), one frame
// at a time: a frame that arrives while the last one is still being read is skipped, never queued, so the hand is
// never late. Each landmark is smoothed by a One Euro filter; pose.js gives the features (pinch, pointing, axis…).
// Nothing heavy loads until start(); stop() ends the camera and the worker, which frees the model's memory.
//
//   const tracker = new HandTracker({ numHands: 1 });
//   tracker.attachPointer(canvas);              // mouse / touch as a hand: pressed = pinch
//   tracker.setTarget(width, height);           // the canvas size in CSS pixels, on every resize
//   await tracker.start();                      // camera + model; rejects with err.code (see CODES)
//   each frame: for (const h of tracker.update()) …  h.tip, h.pinch, h.pinchStart, h.axis, h.vTip.vx …
import { OneEuro, Velocity } from "./filters.js";
import { emptyFeatures, features, pinchRatioFlat } from "./pose.js";

// One Euro settings by level (cut-off at rest in Hz, beta per px/s): more smoothing is steadier and a little later.
export const SMOOTHING = {
  low: { minCutoff: 2, beta: 0.02 },
  mid: { minCutoff: 1, beta: 0.007 },
  high: { minCutoff: 0.45, beta: 0.004 },
};
// error codes of start(), for kit strings kit.hand.err.<code>
export const CODES = ["insecure", "denied", "nocam", "busy", "load"];
const GRACE = 0.3; // s a camera hand is kept after it is lost (a missed frame or two)

export class TrackedHand {
  constructor(id, source, sm = SMOOTHING.mid) {
    Object.assign(this, emptyFeatures());
    this.id = id;
    this.source = source; // "camera" or "pointer"
    this.side = ""; // MediaPipe's "Left" / "Right" (camera hands)
    this.pts = source === "camera" ? Array.from({ length: 21 }, () => ({ x: 0, y: 0 })) : null;
    this.filters = source === "camera" ? Array.from({ length: 42 }, () => new OneEuro(sm.minCutoff, sm.beta)) : null;
    this.vTip = new Velocity(); // px/s
    this.vPalm = new Velocity();
    this.pinchStart = this.pinchEnd = false;
    this.fresh = false; // new data this frame
    this.seen = 0; // s, last time it had data
  }
  setSmoothing(sm) {
    for (const f of this.filters || []) {
      f.minCutoff = sm.minCutoff;
      f.beta = sm.beta;
    }
  }
}

export class HandTracker {
  constructor(opts = {}) {
    this.numHands = opts.numHands ?? 1;
    this.mirror = opts.mirror ?? true; // selfie view: move right, the hand goes right
    this.reach = opts.reach ?? 0.8; // fraction of the camera frame's width that spans the target
    this.centreY = opts.centreY ?? 0.45;
    this.delegate = opts.delegate || "GPU";
    this.useWorker = opts.worker ?? true;
    this.onStatus = opts.onStatus || (() => {});
    this.smoothing = SMOOTHING[opts.smoothing] ? opts.smoothing : "mid";
    this.video = opts.video || makeVideo();
    this.hands = [];
    this.state = "off"; // off · loading · ready · error
    this.progress = 0;
    this.fps = 0; // detections per second
    this.ms = 0; // time per detection
    this.usedDelegate = "";
    this.W = 1;
    this.H = 1;
    this._region();
    this._result = null;
    this._token = 0;
    this._busy = false;
    this._fresh = false;
    this._ptr = null;
    this._onFrame = this._onFrame.bind(this);
  }

  get running() {
    return this.state === "ready";
  }

  // ---------- mapping: camera frame (0–1) → target pixels ----------
  setTarget(w, h) {
    if (w === this.W && h === this.H) return;
    this.W = Math.max(1, w);
    this.H = Math.max(1, h);
    this._region();
  }
  // the region of the frame mapped onto the target: centred, `reach` of the width, the same scale in x and y as long as
  // the frame is tall enough (else the width is stretched rather than the hand never reaching the sides)
  _region() {
    const vw = this.video?.videoWidth || 4,
      vh = this.video?.videoHeight || 3;
    let rw = this.reach,
      rh = (rw * (vw / vh) * this.H) / this.W;
    if (rh > 0.92) {
      rh = 0.92;
      rw = Math.min(1, (rh * (vh / vw) * this.W) / this.H);
    }
    this.region = { x0: 0.5 - rw / 2, w: rw, y0: this.centreY - rh / 2, h: rh };
  }
  mapX(nx) {
    return (((this.mirror ? 1 - nx : nx) - this.region.x0) / this.region.w) * this.W;
  }
  mapY(ny) {
    return ((ny - this.region.y0) / this.region.h) * this.H;
  }

  setSmoothing(level) {
    if (!SMOOTHING[level]) return;
    this.smoothing = level;
    for (const h of this.hands) h.setSmoothing(SMOOTHING[level]);
  }

  // ---------- the hands this frame ----------
  // Call once per animation frame, before reading hands. now: performance.now() (ms).
  update(now = performance.now()) {
    const t = now / 1000;
    for (const h of this.hands) h.pinchStart = h.pinchEnd = h.fresh = false;
    if (this._result) {
      this._apply(this._result);
      this._result = null;
    }
    // camera hands lost for a moment are kept; then a held pinch is released, then the hand goes
    for (let i = this.hands.length - 1; i >= 0; i--) {
      const h = this.hands[i];
      if (h.source !== "camera" || h.fresh) continue;
      if (!this.running || t - h.seen > GRACE) {
        if (h.pinch) {
          h.pinch = false;
          h.pinchEnd = true;
        } else this.hands.splice(i, 1);
      }
    }
    this._pointer(t);
    return this.hands;
  }
  // The hand a one-hand activity follows: a pressed pointer, else the first camera hand, else a hovering pointer.
  primary() {
    const p = this.hands.find((h) => h.source === "pointer");
    if (p && (p.pinch || p.pinchEnd)) return p;
    return this.hands.find((h) => h.source === "camera") || p || null;
  }

  // r: { ts (ms), n, pts (Float32Array, 42 per hand, 0–1), labels }
  _apply(r) {
    const t = r.ts / 1000,
      cams = this.hands.filter((h) => h.source === "camera"),
      used = new Set();
    for (let k = 0; k < r.n; k++) {
      const o = k * 42;
      // the hand this detection continues: the nearest wrist (labels flip too easily to be an identity)
      const wx = this.mapX(r.pts[o]),
        wy = this.mapY(r.pts[o + 1]);
      let h = null,
        best = Infinity;
      for (const c of cams) {
        if (used.has(c)) continue;
        const dd = Math.hypot(c.pts[0].x - wx, c.pts[0].y - wy);
        if (dd < best) {
          best = dd;
          h = c;
        }
      }
      if (!h) {
        h = new TrackedHand(nextId(this), "camera", SMOOTHING[this.smoothing]);
        this.hands.push(h);
      }
      used.add(h);
      h.side = r.labels?.[k] || "";
      for (let j = 0; j < 21; j++) {
        h.pts[j].x = h.filters[2 * j].filter(this.mapX(r.pts[o + 2 * j]), t);
        h.pts[j].y = h.filters[2 * j + 1].filter(this.mapY(r.pts[o + 2 * j + 1]), t);
      }
      const was = h.pinch;
      // the pinch from the raw points (scaled like the screen, so the ratio matches), the rest from the smoothed ones
      features(h.pts, was, h, this._rawRatio(r.pts, o));
      h.pinchStart = h.pinch && !was;
      h.pinchEnd = !h.pinch && was;
      h.vTip.push(t, h.tip.x, h.tip.y);
      h.vPalm.push(t, h.palm.x, h.palm.y);
      h.fresh = true;
      h.seen = t;
    }
  }

  _rawRatio(a, o) {
    const sx = this.W / this.region.w, sy = this.H / this.region.h, b = this._raw || (this._raw = new Float64Array(42));
    for (let j = 0; j < 21; j++) {
      b[2 * j] = a[o + 2 * j] * sx;
      b[2 * j + 1] = a[o + 2 * j + 1] * sy;
    }
    return pinchRatioFlat(b);
  }

  // ---------- mouse and touch: one more hand, pressed = pinch ----------
  attachPointer(el) {
    const p = (this._ptr = { pos: null, down: false, latch: false, id: null, el });
    const xy = (e) => {
      const r = el.getBoundingClientRect();
      return { x: e.clientX - r.left, y: e.clientY - r.top };
    };
    el.addEventListener("pointerdown", (e) => {
      if (p.id !== null && p.id !== e.pointerId) return; // one finger only
      p.id = e.pointerId;
      p.down = p.latch = true; // latch: a click shorter than a frame still counts
      p.pos = xy(e);
      el.setPointerCapture?.(e.pointerId);
    });
    el.addEventListener("pointermove", (e) => {
      if (p.id !== null && p.id !== e.pointerId) return;
      if (e.pointerType === "mouse" || p.down) p.pos = xy(e);
    });
    const up = (e) => {
      if (p.id !== e.pointerId) return;
      p.down = false;
      p.id = null;
      if (e.pointerType !== "mouse") p.pos = null; // a finger lifted is gone; a mouse still hovers
    };
    el.addEventListener("pointerup", up);
    el.addEventListener("pointercancel", up);
    el.addEventListener("pointerleave", (e) => {
      if (!p.down && e.pointerType === "mouse") p.pos = null;
    });
  }
  _pointer(t) {
    const p = this._ptr;
    if (!p) return;
    let h = this.hands.find((x) => x.source === "pointer");
    if (p.pos) {
      if (!h) {
        h = new TrackedHand("pointer", "pointer");
        this.hands.push(h);
      }
      const was = h.pinch;
      h.pinch = p.down || p.latch;
      p.latch = false;
      h.pinchStart = h.pinch && !was;
      h.pinchEnd = !h.pinch && was;
      for (const q of [h.tip, h.thumb, h.palm, h.pinchPt]) {
        q.x = p.pos.x;
        q.y = p.pos.y;
      }
      h.axis.cx = p.pos.x;
      h.axis.cy = p.pos.y;
      h.open = !h.pinch;
      h.pointing = h.fist = false;
      h.vTip.push(t, p.pos.x, p.pos.y);
      h.vPalm.vx = h.vTip.vx;
      h.vPalm.vy = h.vTip.vy;
      h.fresh = true;
      h.seen = t;
    } else if (h) {
      if (h.pinch) {
        h.pinch = false;
        h.pinchEnd = true;
      } else this.hands.splice(this.hands.indexOf(h), 1);
    }
  }

  // ---------- camera and model ----------
  async start() {
    if (this.state === "loading" || this.state === "ready") return;
    const token = ++this._token;
    this.progress = 0;
    this._status("loading");
    try {
      if (!globalThis.isSecureContext || !navigator.mediaDevices?.getUserMedia) throw code("insecure");
      // the model downloads while the browser asks for the camera
      const loading = this._load(token);
      loading.catch(() => {});
      let stream;
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          audio: false,
          video: { facingMode: "user", width: { ideal: 640 }, height: { ideal: 480 }, frameRate: { ideal: 30, max: 30 } },
        });
      } catch (e) {
        throw code(
          e?.name === "NotAllowedError" || e?.name === "SecurityError"
            ? "denied"
            : e?.name === "NotReadableError" || e?.name === "AbortError"
              ? "busy"
              : "nocam",
          e,
        );
      }
      if (token !== this._token) return stream.getTracks().forEach((tr) => tr.stop());
      this.stream = stream;
      this.video.srcObject = stream;
      await this.video.play().catch(() => {});
      await loading;
      if (token !== this._token) return;
      this._region();
      this._status("ready");
      this._schedule();
    } catch (e) {
      if (token !== this._token) return;
      this._teardown();
      this.state = "error";
      const err = e?.code ? e : code("load", e);
      this._status("error", err);
      throw err;
    }
  }

  stop() {
    this._token++;
    this._teardown();
    this._status("off");
  }

  _teardown() {
    if (this._vfc && this.video.cancelVideoFrameCallback) this.video.cancelVideoFrameCallback(this._vfc);
    globalThis.cancelAnimationFrame?.(this._raf);
    this._vfc = this._raf = 0;
    for (const tr of this.stream?.getTracks() || []) tr.stop();
    this.stream = null;
    if (this.video) this.video.srcObject = null;
    if (this.worker) {
      this.worker.terminate(); // ends the thread: the wasm heap and the GPU context go with it
      this.worker = null;
    }
    this.det?.close();
    this.det = null;
    this._busy = this._fresh = false;
    this._result = null;
    this.fps = this.ms = 0;
    this.state = "off";
  }

  _status(state, error) {
    this.state = state;
    this.onStatus({ state, progress: this.progress, delegate: this.usedDelegate, error });
  }
  _progress(p) {
    // at most a hundred updates
    if (Math.floor(p * 100) === Math.floor(this.progress * 100)) return;
    this.progress = p;
    if (this.state === "loading") this.onStatus({ state: "loading", progress: p });
  }

  // the detector: in a worker if the browser can, else on this thread
  async _load(token) {
    if (this.useWorker && typeof Worker !== "undefined" && typeof createImageBitmap === "function") {
      try {
        await this._loadWorker(token);
        return;
      } catch (e) {
        this.worker?.terminate();
        this.worker = null;
        if (e?.step === "load" || token !== this._token) throw e; // the files are missing: the main thread would fail too
      }
    }
    const { createDetector } = await import("./detect.js");
    const det = await createDetector({ numHands: this.numHands, delegate: this.delegate, onProgress: (p) => this._progress(p) });
    if (token !== this._token) return det.close();
    this.det = det;
    this.usedDelegate = det.delegate + " · main";
  }
  _loadWorker(token) {
    return new Promise((resolve, reject) => {
      const w = (this.worker = new Worker(new URL("./worker.js", import.meta.url), { type: "module" }));
      w.onerror = (e) => reject(Object.assign(new Error(e?.message || "worker"), { step: "worker" }));
      w.onmessage = (e) => {
        const m = e.data;
        if (m.type === "hands") this._onHands(m);
        else if (m.type === "progress") this._progress(m.p);
        else if (m.type === "ready") {
          this.usedDelegate = m.delegate;
          resolve();
        } else if (m.type === "error") reject(Object.assign(new Error(m.message), { step: m.step }));
      };
      w.postMessage({ type: "init", numHands: this.numHands, delegate: this.delegate });
    });
  }

  // ---------- frames: one in flight at a time, always the newest ----------
  _schedule() {
    if (this.state !== "ready") return;
    if (this.video.requestVideoFrameCallback) this._vfc = this.video.requestVideoFrameCallback(this._onFrame);
    else this._raf = requestAnimationFrame(this._onFrame);
  }
  _onFrame() {
    if (this.video.requestVideoFrameCallback || this.video.currentTime !== this._lastVT) {
      this._lastVT = this.video.currentTime;
      this._fresh = true;
      this._send();
    }
    this._schedule();
  }
  _send() {
    if (!this._fresh || this._busy || this.state !== "ready" || document.hidden || this.video.readyState < 2) return;
    this._fresh = false;
    this._busy = true;
    const ts = performance.now();
    if (this.worker) {
      const w = this.worker;
      createImageBitmap(this.video)
        .then((image) => (this.worker === w ? w.postMessage({ type: "frame", image, ts }, [image]) : image.close()))
        .catch(() => (this._busy = false));
    } else if (this.det) {
      let r;
      try {
        r = this.det.detect(this.video, ts);
      } catch (e) {
        r = { n: 0, pts: new Float32Array(0), labels: [] };
      }
      // later, so a slow detection never runs inside the video frame callback twice in a row
      setTimeout(() => this._onHands({ ts, ...r, ms: performance.now() - ts }), 0);
    }
  }
  _onHands(m) {
    this._busy = false;
    if (this.state !== "ready") return;
    this._result = m;
    // rates as moving averages
    const now = performance.now();
    if (this._lastHands) this.fps += (1000 / Math.max(1, now - this._lastHands) - this.fps) * 0.1;
    this._lastHands = now;
    this.ms += (m.ms - this.ms) * 0.1;
    this._send();
  }
}

function code(c, cause) {
  return Object.assign(new Error(c), { code: c, cause });
}
let ids = 0;
function nextId() {
  return "hand" + ++ids;
}
function makeVideo() {
  if (typeof document === "undefined") return { videoWidth: 0, videoHeight: 0 };
  const v = document.createElement("video");
  v.muted = true;
  v.playsInline = true;
  v.setAttribute("playsinline", "");
  v.setAttribute("aria-hidden", "true");
  return v;
}
