# Carts Lab

Follow `../../docs/DESIGN.md` (binding: principles, and where everything is) and `../../docs/DEFAULTS.md` (the rest, unless there is a reason).

Model, calibration and feature levels: `docs/MODEL.md`.

## What this lab is

Two carts on a rail with dual position sensors (S1 and S2), magnetic/velcro/spring-plunger collisions, rolling friction, rail tilt, hidden masses with a digital scale, trigger start, and linked `x(t)` and `v(t)` graphs with cursors, cropping, and polynomial fits.

## Structure

- `index.html` — static markup, joined stage (toolbar, rail scene, graphs), tabbed panel, and `<dialog id="info">`.
- `css/app.css` — Carts Lab brand palette (pink/lime/yellow), sensor tokens, graph/panel components, and responsive overrides.
- `js/config.js` — SI physics constants, cart face definitions, and feature levels (`L1`–`L3`).
- `js/physics.js` — pure 1D simulation (`World`: collisions, spring plunger, tilt, rolling friction, derailment).
- `js/sensors.js` — pure sensor model (`Recorder`, dead zone, Gaussian noise, central-difference derivative, hidden masses, digital scale).
- `js/fit.js` — pure polynomial least-squares fitting (`polyfit`, `evalFit`).
- `js/scene.js` — Canvas renderer and pointer drag/throw interaction for the rail and carts.
- `js/graphs.js` — Canvas renderer and pointer interaction for `x(t)` and `v(t)` graphs.
- `js/icons.js` — kit `icon()` bridge with domain-specific SVG paths.
- `js/strings.js` — Italian and English UI strings (`export default { it, en }`).
- `js/main.js` — kit wiring (`initKit`, `initCompositions`, `initTabs`, `markDefaults`), animation loop, and panel rendering.

## Checks and tests

From the repository root:

```sh
node apps/carts-lab/tests/physics.test.mjs
node tools/check-app.mjs carts-lab
```

## Exceptions

- The console is in the middle of the stage, not at the bottom (DESIGN.md §4): under the carts, which it moves, and over their graphs. The numbers are on the carts and in the panel, with no legend. Known to `tools/browser-test.mjs`.
