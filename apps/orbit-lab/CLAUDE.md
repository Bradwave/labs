# Orbit Lab

Follow `../../docs/DESIGN.md` (binding: principles, and where everything is) and `../../docs/DEFAULTS.md` (the rest, unless there is a reason).

Physics notes, limitations and ideas: `docs/MODEL.md`.

## What this lab is

Interactive orbital mechanics simulator (Newton's cannon, thrust programs, prograde/retrograde/radial burns, rendezvous chase mode, energy bars, Kepler strobe/equal-area wedges, Ship cam, and guided Predict–Observe–Explain missions). Dimensionless units: `GM = 1`, planet radius `R = 1`, surface circular speed `v_c0 = 1`.

## Structure

- `index.html` — static markup, joined stage (toolbar, main canvas + Ship cam + energy bars, time scrubber, quick toggles), 7-tab panel, and `<dialog id="info">`.
- `css/app.css` — Orbit Lab brand palette (night-sky periwinkle `#6554D4` / `#0E0C2A`, shared with Orbit Lab XR), energy/orbit tokens, and app-specific components.
- `js/core/` — pure physics modules (`constants.js`, `orbit.js`, `energy.js`, `thrust.js`, `integrator.js`, `history.js`, `index.js`). Tested in `tests/core-tests.js`.
- `js/data/` — level feature table (`levels.js`), planet display presets (`planets.js`), and missions (`missions.js`).
- `js/render/` — Canvas renderers (`canvas-view.js`, `vectors.js`, `bars.js`, `plots.js`, `ship-cam.js`).
- `js/ui/` — UI bindings (`controls.js`, `panels.js`, `missions-ui.js`, `levels.js`, `teacher.js`, `persist.js`, `icons.js`).
- `js/strings.js` — Italian and English UI strings (`export default { it, en }`).
- `js/main.js` — kit wiring (`initKit`, `initCompositions`, `initTabs`, `markDefaults`), animation loop, and start-up.

## Checks and tests

From the repository root:

```sh
node apps/orbit-lab/tests/core-tests.js
node tools/check-app.mjs orbit-lab
```
