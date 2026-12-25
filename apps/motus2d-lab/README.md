# Motus 2D Lab

Motion in the plane: draw a path by hand or write x(t) and y(t), and read velocity, acceleration, osculating circle and graphs.

Part of the math and physics labs at [matephis.com](https://matephis.com). Interface in Italian and English, light and dark themes, works on phones and offline, installable as an app.

## Features

- Motions from formulas, Cartesian or polar: 17 ready-made, or your own, with a slider for each letter
- Motions recorded by dragging the ball, smoothed, and kept as a ghost beside the formulas
- Velocity, acceleration with its tangential and normal parts, osculating circle, tangent, strobe, polar frame
- Graphs of x, y, vₓ, v_y, |v|, |a|, way travelled, r, θ, to drag through time; data as CSV
- Mean velocity over an interval Δt as a chord that becomes the tangent; way travelled against displacement

## Run locally

```bash
# from the repository root
node tools/dev-server.mjs
```

Then open <http://localhost:8100/motus2d-lab/>. Tests: `node --test 'tests/**/*.test.*'`.

## Structure

```
index.html            markup and the info dialog
css/app.css           palette and app-specific styles
js/main.js            controls and drawing, on kit/box.js
js/model.js           the maths
js/strings.js         Italian and English strings
sw.js, manifest.webmanifest   offline and install (generated)
tests/                node --test
```

The look and behaviour follow the shared [lab design standard](https://github.com/Bradwave/labs/blob/main/docs/DESIGN.md).

## Licence

MIT. Vibecoded with Claude, with <3.
