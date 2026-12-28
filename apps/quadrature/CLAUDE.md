# Quadrature

Follow `../../docs/DESIGN.md` (binding: principles, and where everything is) and `../../docs/DEFAULTS.md` (the rest, unless there is a reason).

The counting algorithm and its quantities: `docs/MODEL.md`.

## What this lab is

An interactive 2D lab for measuring the area of an irregular shape by counting grid squares, bounding it between $A_{\min}$ and $A_{\max}$, estimating $\bar{A} \pm \delta$ and $A_{\text{est}}$, comparing automatic and manual counts, running repeated series, and extracting shapes from photos.

## Structure

- `js/constants.js` — world centre, grid sizes (`NS`), ambiguity threshold (`AMB`), cell keys.
- `js/geometry.js` — pure polygon geometry (signed area, point-in-polygon, segment intersection, Sutherland–Hodgman clipping, Amanatides–Woo grid traversal, nesting signs).
- `js/measure.js` — pure square-counting classifier (`measure`) producing `nMin`, `nB`, `nMax`, `nEst` and per-cell coverage.
- `js/shapes.js` — built-in shape library (`LIB`), random shape generator and part/hole validation (`validAdd`).
- `js/format.js` — pure uncertainty rounding (`fmtPM`), summary helpers (`stats`, `uncertaintySummary`), ticks and label placement.
- `js/strings.js` — Italian and English UI strings.
- `js/guide.js` — the guide (`../../kit/README.md` §23): half the side of the squares, half the uncertainty, twice the work. Its numbers are those of the leaf on grids 8, 16 and 50, checked in `tests/`.
- `js/state.js`, `js/canvas.js`, `js/controls.js`, `js/manual.js`, `js/numberline.js`, `js/panel.js`, `js/series.js`, `js/photo.js`, `js/main.js` — kit wiring, rendering, manual counting, repeated series (`kit.store`), photo thresholding and phone compositions.

## Checks

From the repository root:

```sh
node tools/check-app.mjs quadrature
cd apps/quadrature && node --test 'tests/**/*.test.*'
```
