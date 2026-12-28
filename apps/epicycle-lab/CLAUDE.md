# Epicycle Lab

Follow `../../docs/DESIGN.md` (binding: principles, and where everything is) and `../../docs/DEFAULTS.md` (the rest, unless there is a reason). This file only adds what is specific to Epicycle Lab.

- What it is: draw a curve and see its Fourier series redraw it with epicycles; take away its coordinates and coefficients. It merges the old freehandfourier and drawxy repositories.
- Run locally: `node tools/dev-server.mjs` in the repository root, then http://localhost:8100/epicycle-lab/.
- Before a release: `node tools/sync-kit.mjs epicycle-lab`, `node tools/check-app.mjs epicycle-lab`, `node tools/test-all.mjs`.

## Notes

- World units are sheet units, origin at the centre, y up. The corner origin (y down) exists only in `formats.js` and in the grid labels; files are always written in corner coordinates because that is DrawXY's format.
- The Fourier series belongs to the selected stroke (`cur()`). With "Close the curve" on, `S.pts` is the stroke plus the points that fill the gap: coordinates, coefficients and circles all use `S.pts`, so they agree. `close()` leaves a closed curve unchanged, so editing the exported values does not add points.
- `main.js` recomputes lazily, once a frame, from the `dirty` flags (`curve` → `terms`, `wind` → `view`, `data`).
- A ready-made drawing keeps `preset` while untouched: the first stroke replaces it and it is stored by name.
- The brush is stepped by elapsed time (`pull`), so 60 and 120 Hz screens draw the same curve.
- The eraser only shortens a stroke from its ends: a stroke must stay one piece to have a series.
- Points are never changed in place: undo snapshots (`history.js`) keep references to them. `record()` runs at the end of a gesture and at every save.
- Coefficients may be sorted by size (`largest`), so look one up by its `n`, never by its index.
- Links: `#d=` ready-made drawing, `#c=` points, `#f=` coefficients (QR, at most 425 bytes). Old links must keep opening: a new key is written only when it differs from the default.
- `dft()` is fast because its accumulators are locals of one inner function; captured variables made it ten times slower.
- App colours: `--ccw`, `--cw` (vectors by direction), `--wound` (winding).
- Logo: a radius-27 vector turning once and a radius-13 one turning twice the other way draw the curve behind them.
