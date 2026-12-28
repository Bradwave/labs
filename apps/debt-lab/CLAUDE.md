# Debt Lab

Follow `../../docs/DESIGN.md` (binding: principles, and where everything is) and `../../docs/DEFAULTS.md` (the rest, unless there is a reason).

## What this lab is

An interactive classroom simulator of public debt-to-GDP sustainability modelled as an iterated affine function, expressed entirely in percentages to minimise cognitive load:

$$d_{n+1} = \frac{1 + r}{1 + g}\, d_n - s$$

## Structure

- `js/model.js` — pure math (`factor`, `step`, `fixedPoint`, `minSurplus`, `simulate`, `classify`, `toCSV`, `PRESETS`). Tested in `tests/app.test.mjs`.
- `js/plot.js` — Canvas renderer for the over-time trajectory and interactive cobweb diagram (with draggable $d_0$).
- `js/strings.js` — Italian and English UI strings.
- `js/main.js` — kit wiring, controls, presets, year-by-year animation, URL hash state and CSV copy.

## Checks

From the repository root:

```sh
node tools/logos.mjs debt-lab
node tools/sync-kit.mjs debt-lab
node tools/check-app.mjs debt-lab
node tools/test-all.mjs
```
