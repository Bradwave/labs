# Torque Lab

What makes things turn: two particles and a push, then bodies of hundreds of particles, levers, balance and a falling weight.

Part of the math and physics labs at [matephis.com](https://matephis.com). Interface in Italian and English, light and dark themes, works on phones and offline, installable as an app.

## Features

- **Pair**: two linked particles in space and a push on one of them. Nothing but F = ma and a link that pulls both ends equally: the pair turns anyway. Grab a particle with a finger and pull.
- **Particles**: rods, discs and triangles of up to a few hundred particles, moved one by one by their forces, beside the outline of a rigid body moved by τ = Iα alone. Σmr² settles as the particles grow. Without the inner links the body folds.
- **Push**: a plate on a pin, seen from above. Drag the force, its point and the pin; see the lever arm, the components and the torque.
- **Balance**: weights hung from a beam, and a baseball bat to cut at its balance point (the two pieces do not weigh the same).
- **Drop**: a weight on a string turns masses on a rod. Every fall goes into a table, and the fit finds the moment of inertia.
- **Predict**: every scene has questions to answer before you see: choose, point an arrow, place a mark or sketch a graph. Values and arrows stay hidden until the run.
- **For teachers**: prepare any scene, press *Hide and predict* and share it as a question with a link or a QR code.

## Run locally

```bash
# from the repository root
node tools/dev-server.mjs
```

Then open <http://localhost:8100/torque-lab/>. Tests: `node --test apps/torque-lab/tests/`.

## Structure

```
index.html              markup and the info dialog
css/app.css             palette and app-specific colours
js/
  cluster.js            particles and links, moved with F = ma
  bench.js              laws of rigid bodies: torque, balance, falling weight
  scene-*.js            the five scenes
  main.js, strings.js   the page, Italian and English
docs/MODEL.md           the physics and its limits
sw.js, manifest.webmanifest   offline and install (generated)
tests/                  node --test
```

The scenes run on `kit/scenes.js`. The look and behaviour follow the shared [lab design standard](https://github.com/Bradwave/labs/blob/main/docs/DESIGN.md).

## Licence

MIT. Vibecoded with Claude, with <3.
