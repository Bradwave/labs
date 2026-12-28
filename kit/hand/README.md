# Hand tracking with the camera

## 20. Hand tracking

A lab may use the webcam to follow the user's hands. The shared code is in `kit/hand/` (ES modules, never imported by `kit.js`). A lab that uses it has `"hands": true` in `apps.json`, and `sync-kit` then precaches `kit/hand/*.js`. The binaries in `kit/hand/vendor/` are about 17 MB and are not precached: the browser downloads them the first time the camera starts, and the service worker keeps them from then on.

- **Optional, never required.** Every activity must also work with the mouse, touch and the keyboard. The tracker treats the pointer as a hand (pressed = pinch), so one code path serves both.
- **Loaded only on request.** Nothing heavy loads until the user presses the camera button (`#camBtn`, `.primary`, icon `hand`). The button shows the loading percentage. `stop()` ends the camera and terminates the worker, which frees the model's memory.
- **Local and private.** No frame leaves the device; the Hands pane says so (`kit.hand.privacy`). There are no external requests: MediaPipe tasks-vision and the hand model are vendored (`node tools/hand-vendor.mjs [version]` updates them and their sizes).
- **Light on CPU and memory.** Detection runs in a module worker, one frame at a time: a frame that arrives while the last one is still being read is skipped, never queued. The camera runs at 640 × 480, the SIMD wasm only, GPU delegate with a CPU fallback, one hand unless the lab needs two. If the worker cannot start, detection falls back to the main thread.
- **Pieces:**
  - `tracker.js`: `HandTracker` gives each frame a list of `TrackedHand` in the lab's canvas pixels, with stable ids. Each hand has smoothed landmarks (One Euro filters), pinch with hysteresis (measured on the raw points, so it is never late), `pinchStart` / `pinchEnd`, tip and palm velocity, and the hand's axis. The camera is mirrored, and an equal-scale region of the frame maps onto the canvas, so a hand's angle on screen is its angle in the air. Errors carry a `code` (`insecure`, `denied`, `nocam`, `busy`, `load`), and each has a kit string `kit.hand.err.<code>`.
  - `pose.js`: features of the 21 landmarks: size, pinch, extended fingers, pointing, open hand, fist, axis (PCA), `screenSlope`.
  - `filters.js`: `OneEuro`, `Velocity` (least squares over a short window), `lsSlope`.
  - `ui.js`: the shared interface. `cameraButton`, `handSettings` (a pane with switches for the preview and the skeleton, smoothing low / mid / high, optional one or two hands, a status line and the privacy note; stored as `hand.*`), `cameraPreview` (`.kit-cam`, a small mirrored video in the canvas corner) and `drawHands` (an ink skeleton at 35 % plus the pinch ring).
- **Layout.** Hand settings go in their own panel tab, **Hands** (icon `hand`). The camera preview sits in the bottom-right corner of the stage. The hint teaches both the hand gesture and the pointer gesture, and its text depends on whether the camera is on.
- **Checks.** Run `node --test tests/kit-hand.test.mjs` (filters, pose and mapping on a synthetic hand) and `node tools/hand-smoke.mjs` (headless Chrome with a fake camera; `--main`, `--two`). Real hands are checked by a person in front of a webcam.
