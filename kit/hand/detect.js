// Labs kit · hand/detect.js
// Loads the vendored MediaPipe hand landmarker (kit/hand/vendor/, no CDN) and runs it on one image at a time. Used by
// worker.js (off the main thread) and, where a worker cannot run it, by tracker.js directly. Nothing here is loaded
// until a lab starts the camera.
// Memory: the wasm and the model are fetched once, with progress, handed to MediaPipe (which copies them into its own
// heap) and dropped; close() frees MediaPipe's heap and GPU context.

const VENDOR = new URL("./vendor/", import.meta.url);
export const FILES = {
  bundle: new URL("vision_bundle.mjs", VENDOR).href,
  loader: new URL("wasm/vision_wasm_internal.js", VENDOR).href,
  wasm: new URL("wasm/vision_wasm_internal.wasm", VENDOR).href,
  model: new URL("hand_landmarker.task", VENDOR).href,
};
// sizes for the progress bar when the server sends no Content-Length (kept in step by tools/hand-vendor.mjs)
const SIZE = { wasm: 9423986, model: 7819105 };

// Fetch several files at once, reporting the fraction downloaded (0–1) of all of them together.
async function fetchAll(entries, onProgress) {
  const got = entries.map(() => 0),
    total = entries.map((e) => e.size);
  const report = () => onProgress?.(Math.min(1, got.reduce((a, b) => a + b, 0) / total.reduce((a, b) => a + b, 0)));
  return Promise.all(
    entries.map(async (e, k) => {
      const r = await fetch(e.url);
      if (!r.ok) throw Object.assign(new Error(`${e.url}: HTTP ${r.status}`), { step: "load" });
      const len = +r.headers.get("content-length");
      if (len > 0) total[k] = len;
      if (!r.body) return new Uint8Array(await r.arrayBuffer());
      // read the stream into one buffer of the known size (no second copy), growing it only if the size was wrong
      let buf = new Uint8Array(total[k]),
        n = 0;
      const reader = r.body.getReader();
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        if (n + value.length > buf.length) {
          const big = new Uint8Array(Math.max(buf.length * 1.5, n + value.length) | 0);
          big.set(buf.subarray(0, n));
          buf = big;
        }
        buf.set(value, n);
        n += value.length;
        got[k] = n;
        report();
      }
      return n === buf.length ? buf : buf.slice(0, n);
    }),
  );
}

// opts: numHands (1 or 2), delegate ("GPU" tries the GPU first and falls back to the CPU; "CPU" only), onProgress(f).
// Resolves to { delegate, detect(image, ts) → { n, pts: Float32Array(42 n), labels }, close() }.
export async function createDetector({ numHands = 1, delegate = "GPU", onProgress } = {}) {
  const [wasm, model] = await fetchAll(
    [
      { url: FILES.wasm, size: SIZE.wasm },
      { url: FILES.model, size: SIZE.model },
    ],
    onProgress,
  );
  const { HandLandmarker } = await import(FILES.bundle);
  // the wasm goes in as a blob URL, so MediaPipe's own fetch reads the copy already downloaded
  const wasmURL = URL.createObjectURL(new Blob([wasm], { type: "application/wasm" }));
  const fileset = { wasmLoaderPath: FILES.loader, wasmBinaryPath: wasmURL };
  const options = (d) => ({
    baseOptions: { modelAssetBuffer: model, delegate: d },
    runningMode: "VIDEO",
    numHands,
    minHandDetectionConfidence: 0.6,
    minHandPresenceConfidence: 0.5,
    minTrackingConfidence: 0.5,
  });
  let lm = null,
    used = null,
    error = null;
  for (const d of delegate === "CPU" ? ["CPU"] : ["GPU", "CPU"]) {
    try {
      lm = await HandLandmarker.createFromOptions(fileset, options(d));
      used = d;
      break;
    } catch (e) {
      error = e;
    }
  }
  URL.revokeObjectURL(wasmURL);
  if (!lm) throw Object.assign(error || new Error("no landmarker"), { step: "init" });
  let lastTs = -1;
  return {
    delegate: used,
    detect(image, ts) {
      if (ts <= lastTs) ts = lastTs + 0.001; // MediaPipe needs strictly increasing timestamps
      lastTs = ts;
      const res = lm.detectForVideo(image, ts);
      const L = res.landmarks || [],
        H = res.handednesses || res.handedness || [];
      const n = L.length,
        pts = new Float32Array(n * 42),
        labels = [];
      for (let h = 0; h < n; h++) {
        const hand = L[h];
        for (let k = 0; k < 21; k++) {
          pts[h * 42 + 2 * k] = hand[k].x;
          pts[h * 42 + 2 * k + 1] = hand[k].y;
        }
        labels.push(H[h]?.[0]?.categoryName || "");
      }
      return { n, pts, labels };
    },
    close() {
      try {
        lm.close();
      } catch (e) {}
      lm = null;
    },
  };
}
