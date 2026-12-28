# Units Lab

Follow `../../docs/DESIGN.md`: it is the design standard of all the labs (header, settings menu, components, Italian and English, PWA, repository layout). This file only adds what is specific to Units Lab.

Rules for numbers, diagnosis, link parameters and new contexts: `docs/MODEL.md`.

## What this lab is

Interactive physics classroom trainer for scientific notation, SI prefixes, orders of magnitude, unit conversions (linear, areas/volumes/capacity, composite quantities) and measure comparisons, with a mountain climb progression and two modes (Guided balance method and Independent).

## Structure

- `index.html` — scrolling kit layout (`body.scrolls`), header (`#infoBtn`, `#settingsBtn`), home/play screens, `#info` and `#dlgStats` dialogs.
- `css/app.css` — brand tokens (violet palette) and app-specific components (mountain SVG, keypad, digit-tile widget, balance steps, solution visuals); shared UI comes from `../kit/kit.css`.
- `js/strings.js` — Italian and English strings (`export default { it, en }`).
- `js/i18n.js` — delegates language state to `../../kit/kit.js` with positional `{0}, {1}…` formatting.
- `js/main.js` — kit startup (`initKit`), screens, exercise flow, feedback and stats dialog.
- `js/state.js` — mountain climb, statistics, adaptive level and URL params, persisted via `kit.store` (`units-lab.v2`).
- `js/decimal.js`, `js/units.js`, `js/format.js`, `js/generator.js`, `js/checker.js`, `js/errors.js`, `js/guided.js`, `js/rng.js` — pure math/exercise modules (no DOM).
- `js/input.js`, `js/guidedui.js`, `js/visuals.js`, `js/climb.js` — exercise widgets and solution visuals.
- `data/contexts.js` — realistic physical contexts for exercises.

## Checks & tests

From the repository root:

```sh
node tools/check-app.mjs units-lab
node --test 'apps/units-lab/tests/**/*.test.*'
```

## Exceptions

- No stage and no panel, and the page scrolls (DESIGN.md §4): it is a game made of screens. Known to `tools/browser-test.mjs`.
