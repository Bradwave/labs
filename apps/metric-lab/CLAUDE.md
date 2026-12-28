# Metric Lab

Follow `../../docs/DESIGN.md`: it is the design standard of all the labs (header, settings menu, components, Italian and English, PWA, repository layout). This file only adds what is specific to Metric Lab.

Metrics and the zero-set method: `docs/MODEL.md`.

## What this lab is

Interactive laboratory to explore and compare definitions of distance on the plane: Euclidean ($L_2$), Manhattan ($L_1$), Chebyshev ($L_\infty$), Minkowski ($L_p$), discrete, railway (SNCF) and regular polygonal norms — across distances, shortest paths, loci, multi-metric scenes (with SVG export), prediction challenges, set/Hausdorff distances, Voronoi diagrams and metric axiom counterexamples.

## Structure

- `index.html` — kit 0.3+ layout (`<section class="stage card joined">` + 8-tab panel), `#info` and `#dlgSvg` dialogs.
- `css/app.css` — brand tokens (yellow palette), fixed metric colours (`--m-l1` … `--m-poly`) and app components; shared UI comes from `../kit/kit.css` and `../kit/phone.css`.
- `js/strings.js` — Italian and English strings (`export default { it, en }`).
- `js/main.js` — ES module entry point: `initKit`, `initTabs`, `initCompositions({ rest: "watch", split: 0.5 })`, `markDefaults()`, canvas rendering and panel wiring.
- `js/metrics.js`, `js/field.js`, `js/paths.js`, `js/loci.js`, `js/axioms.js` — pure math modules (no DOM, classic scripts sharing `DL`, tested directly in Node).
- `js/modes.js` — Predict, Sets, Voronoi and Axioms tab implementations.

## Checks & tests

From the repository root:

```sh
node tools/check-app.mjs metric-lab
node apps/metric-lab/tests/core.test.js
node --test apps/metric-lab/tests/strings.test.mjs
```
