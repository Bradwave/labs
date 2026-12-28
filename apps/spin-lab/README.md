# Spin Lab

Angular momentum: a skater with two weights, a disc dropped on another, a puck that hits a door, a satellite that turns with a wheel.

Part of the math and physics labs at [matephis.com](https://matephis.com). Interface in Italian and English, light and dark themes, works on phones and offline, installable as an app.

## Features

- **Skater**: drag the weights in and out while the platform turns. See L stay the same while ω and the energy change, with the work of the arms, and what happens when the hands let go.
- **Discs**: drop a disc on a turning one. Friction gives opposite torques until they turn together; the lost energy is the heat.
- **Throw**: a puck in a straight line has angular momentum too. Drag the point O; hit a door on hinges or a free rod.
- **Satellite**: turn the wheel inside to point at a star, and see why thrusters are still needed.
- In every scene you choose **what counts as the system**, and L is followed for that system only.
- **Predict**: every scene has questions to answer before you see: choose, point an arrow, place a mark or sketch a graph. Values and arrows stay hidden until the run.
- **For teachers**: prepare any scene, press *Hide and predict* and share it as a question with a link or a QR code.

## Run locally

```bash
# from the repository root
node tools/dev-server.mjs
```

Then open <http://localhost:8100/spin-lab/>. Tests: `node --test apps/spin-lab/tests/`.

## Structure

```
index.html              markup and the info dialog
css/app.css             palette and app-specific colours
js/
  spin.js               the four systems
  scene-*.js            the four scenes
  main.js, strings.js   the page, Italian and English
docs/MODEL.md           the physics and its limits
sw.js, manifest.webmanifest   offline and install (generated)
tests/                  node --test
```

The scenes run on `kit/scenes.js`. The look and behaviour follow the shared [lab design standard](https://github.com/Bradwave/labs/blob/main/docs/DESIGN.md).

## Licence

MIT. Vibecoded with Claude, with <3.
