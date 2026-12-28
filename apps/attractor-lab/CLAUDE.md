# Attractor Lab

Follow `../../docs/DESIGN.md` (binding: principles, and where everything is) and `../../docs/DEFAULTS.md` (the rest, unless there is a reason).

## What this lab is

An interactive 2D lab for Iterated Function Systems (IFS): place, resize, rotate and mirror affine map rectangles on the unit square and watch the attractor emerge via the chaos game or Hutchinson levels, inspect contraction and similarity dimension, and try the collage challenge.

## Structure

- `js/state.js` — shared state, view coordinates and map palette.
- `js/ifs.js` — pure IFS math (`linear`, `mathMatrix`, `svals`, `analyze`, `applyAffine`, `chaosBounds`, `PRESETS`, weights, JSON and hash serialisation). Tested in `tests/app.test.mjs`.
- `js/challenge.js` — deterministic occupancy grid and Jaccard collage score.
- `js/engine.js` — chaos-game accumulation buffer, tone mapping and Hutchinson levels renderer.
- `js/view.js` — interactive overlay canvas (map handles, pan, zoom, pinch, fit).
- `js/strings.js` — Italian and English UI strings.
- `js/ui.js` — panel rendering, tabs, controls and kit icon wiring.
- `js/main.js` — kit start-up, phone compositions, storage (`kit.store`), animation loop and export/share actions.

## Checks

From the repository root:

```sh
node tools/check-app.mjs attractor-lab
cd apps/attractor-lab && node --test 'tests/**/*.test.*'
```
