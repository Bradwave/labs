// Labs kit · hand/worker.js
// The hand landmarker in a module worker, so detection never blocks the lab's drawing. tracker.js sends one camera
// frame at a time (an ImageBitmap, transferred) and gets the landmarks back as a transferred Float32Array.
// Messages in:  { type: "init", numHands, delegate } · { type: "frame", image, ts } · { type: "close" }
// Messages out: { type: "progress", p } · { type: "ready", delegate } · { type: "hands", ts, n, pts, labels, ms }
//               { type: "error", message, step }

// MediaPipe loads its wasm glue with importScripts, which module workers do not have: give them a synchronous one
// (a worker may block) that evaluates the script in the global scope, as importScripts would.
try {
  importScripts();
} catch (e) {
  self.importScripts = (...urls) => {
    for (const url of urls) {
      const x = new XMLHttpRequest();
      x.open("GET", String(url), false);
      x.send();
      if (x.status && x.status !== 200) throw new Error(`${url}: HTTP ${x.status}`);
      (0, eval)(`${x.responseText}\n//# sourceURL=${url}`);
    }
  };
}

let det = null;
self.onmessage = async (e) => {
  const m = e.data;
  if (m.type === "frame") {
    if (!det) return m.image?.close?.();
    const t0 = performance.now();
    let out;
    try {
      out = det.detect(m.image, m.ts);
    } catch (err) {
      out = { n: 0, pts: new Float32Array(0), labels: [] };
    }
    m.image.close();
    self.postMessage({ type: "hands", ts: m.ts, n: out.n, pts: out.pts, labels: out.labels, ms: performance.now() - t0 }, [out.pts.buffer]);
  } else if (m.type === "init") {
    try {
      const { createDetector } = await import("./detect.js");
      det = await createDetector({ numHands: m.numHands, delegate: m.delegate, onProgress: (p) => self.postMessage({ type: "progress", p }) });
      self.postMessage({ type: "ready", delegate: det.delegate });
    } catch (err) {
      self.postMessage({ type: "error", message: String(err?.message || err), step: err?.step || "init" });
    }
  } else if (m.type === "close") {
    det?.close();
    det = null;
    self.close();
  }
};
