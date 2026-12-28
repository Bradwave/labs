# How Crackler works

The modules named here have no DOM and are tested in Node. `tests/pipeline.test.js` runs the whole data path on the synthetic clip and checks that the fitted g comes out right.

## The frame source interface

`frames.js` and `frames-synthetic.js` expose the same members, so a WebCodecs implementation can replace the first:

| Member | Meaning |
|---|---|
| `probe(file)` | `{ duration, width, height, fps, fpsMeasured }` before loading |
| `createFrames().load(file, opts)` | `opts`: `start`, `end` (s), `maxWidth`, `step`, `budget` (bytes), `onProgress`, `signal` |
| `frameCount`, `fps`, `width`, `height` | of the loaded frames |
| `getFrame(n)` | `ImageBitmap` of frame n |
| `timeOf(n)` | real presentation time in seconds, first frame = 0 |
| `warnings` | `{ type: "duplicate" \| "dropped" \| "budget" \| "stalled", count, at }` |
| `dispose()` | free the memory |

Nothing else may use the `<video>` element for measurement; `video.currentTime` is never used to read a frame. Frames are captured while the video plays at reduced speed (`requestVideoFrameCallback`, real `mediaTime`). Gaps cause a slower retry (up to two), and anything left is reported, never interpolated.

## The coordinate pipeline

`calibration.js` builds a mapper (`makeMapper(cal, tracks)`) used everywhere a pixel becomes a world coordinate:

1. camera motion: the point is moved back to the image of the base frame, using the reference marks (interpolated between marked frames);
2. lens: the point is undistorted (Newton on r_d = r_u(1 + k₁r_u² + k₂r_u⁴));
3. the metric plane: a uniform scale from the stick, or the homography of the perspective rectangle;
4. the origin and the rotated axes (y up unless inverted).

`unmap` is the exact inverse and is what draws centre of mass, vectors and circles back on the video. Tracks store pixels, so changing any correction later changes every derived number. Computed tracks (centre of mass, vector sum) combine members in world coordinates, which is what makes them right under perspective.

## Derivatives

`derive.js` estimates v and a at each marked frame by fitting x(t) = c₀ + c₁Δt + c₂Δt² to the points within ±k (k = 1 is the central difference on an even grid, exact for parabolas on any grid). Real timestamps are used, so uneven spacing and missing marks are handled. At the ends the window is one-sided; with too few points the value is empty.

## Models

`model.js` compiles formulas with the same parser as custom columns. An analytic particle is evaluated at the clip time of each frame (velocity and acceleration by central differences of the formula with h = 1 ms). A dynamic particle integrates m a = F from the initial time in both directions with the chosen method; the step is at most the given dt (and never less than 1/400 000 of the span). RK4 error falls like dt⁴ and Euler's like dt (tests check the ratios), and Euler gains energy on an oscillator. A formula that blows up gives empty values from there on. Model tracks live in world coordinates, so camera, lens and perspective corrections do not touch them; they are drawn back on the video through the inverse of the calibration.

## Fits

`fit.js` solves linear and polynomial fits in closed form (x is scaled for conditioning) and everything else by Levenberg–Marquardt with a numerical Jacobian, starting from a log-linear guess for exponentials and power laws, or from the values you give for custom formulas. Parameter uncertainties come from the covariance s²(JᵀJ)⁻¹. R² = 1 − SSE/SST for every model, also in manual mode. Custom formulas are parsed by `formula.js` (a small recursive-descent parser compiled to closures, no `eval`); `log` is base 10, `ln` natural.

Noise matters: a velocity is already a derivative of noisy positions, and the slope of a velocity is a derivative of that. With quarter-pixel clicks on the test clip, a 7-point tangent on v<sub>y</sub>(t) is 4% off while a 21-point one is within 0.1%. Use smoothing and a wider tangent window for accelerations, or fit a line to v<sub>y</sub>(t).

## Choosing frames

"Keep one frame in N" works by position in the video, not by arrival order: a frame the browser skipped still counts as a slot, so the kept frames do not shift (`createStrider` in `timing.js`).

## Sessions

When you load a video, a checkbox keeps it in the browser (IndexedDB) together with the analysis. The **Sessions** button lists them: open (the video is re-extracted with the same settings and the analysis applied), rename, delete. The analysis is saved about 1.5 s after each change. The browser decides the quota (the dialog shows it); the page asks for persistent storage so that it is not evicted under pressure, and clearing site data removes the sessions. `js/sessions.js` is the pure store (tested with an in-memory backend), `js/idb.js` the IndexedDB backend, `js/ui/sessions.js` the dialog.

## Autosave

While you work, the project is saved to the browser's `localStorage` about a second after each change (up to six videos, oldest dropped first; skipped for the built-in test clip). Entries are keyed by file name, size, duration and number of loaded frames. When you open the same video with the same load settings, an offer to restore appears; nothing is overwritten until you answer. The load dialog also fills in the trim and size you used last time for that file. Autosave is not a backup: save a project file to keep or share your work.

## Undo and project files

Undo covers clip settings, calibration and tracks, as JSON snapshots (frames are never in the history). Changes that arrive in a stream (typing a number, dragging a slider) merge into one step. A project file stores frame numbers, so it also records how the video was trimmed and scaled; if the frame count differs when you open the video, the project is not applied.

## Coordinates

Pixels are image pixels (y down). `calibration.js` maps them to world coordinates (y up unless inverted). Tracks store pixels, so changing the calibration later changes all derived numbers.
