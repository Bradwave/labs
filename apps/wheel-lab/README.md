# Wheel Lab

How a wheel moves: rolling, friction, bodies down a slope and off a table, the ideal and the real wheel, and a car that speeds up, brakes and keeps a steady speed.

Part of the math and physics labs at [matephis.com](https://matephis.com). Interface in Italian and English, light and dark themes, works on phones and offline, installable as an app.

## Features

- **Roll**: move the wheel back and forth with a finger and follow any of its points: path, velocity, the two velocities that make it up.
- **Friction**: a bowling ball, a motor, a wheel that spins on the spot. A meter compares the friction that rolling needs with the most the ground can give.
- **Slope**: a race of hoop, disc, balls and a smooth block down a slope, along a table and over its edge. The landing distance gives back the moment of inertia; type your own measurement to compare.
- **Real**: the ideal wheel and the real one on the same road. Squeezing and loss are two separate controls: the push of the ground moves in front of the axle only when energy is lost, and that is rolling friction.
- **Car**: hold down the pedals. Forces of the road on each axle, air, load that moves, ABS, dry, wet and icy roads, a loose plank that shoots backwards, and where the energy goes.
- **Predict**: every scene has questions to answer before you see: choose, point an arrow, place a mark or sketch a graph. Values and arrows stay hidden until the run.
- **For teachers**: prepare any scene, press *Hide and predict* and share it as a question with a link or a QR code.

## Run locally

```bash
# from the repository root
node tools/dev-server.mjs
```

Then open <http://localhost:8100/wheel-lab/>. Tests: `node --test apps/wheel-lab/tests/`.

## Structure

```
index.html              markup and the info dialog
css/app.css             palette and app-specific colours
js/
  wheel.js              rolling, slipping, slopes, table, contact patch
  car.js                the car on two axles
  draw.js               the wheel and the road
  scene-*.js            the five scenes
  main.js, strings.js   the page, Italian and English
docs/MODEL.md           the physics and its limits
sw.js, manifest.webmanifest   offline and install (generated)
tests/                  node --test
```

The scenes run on `kit/scenes.js`. The look and behaviour follow the shared [lab design standard](https://github.com/Bradwave/labs/blob/main/docs/DESIGN.md).

## Licence

MIT. Vibecoded with Claude, with <3.
