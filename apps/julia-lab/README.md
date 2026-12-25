# Julia Lab

Julia sets: drag c on the Mandelbrot set and watch the shape change, break up and join again.

Part of the math and physics labs at [matephis.com](https://matephis.com). Interface in Italian and English, light and dark themes, works on phones and offline, installable as an app.

## Features

- Mandelbrot and Julia planes side by side, each with its own zoom
- The orbit of any starting point, and the length of the cycle inside each bulb
- Walk: c runs along the edge of the main cardioid
- z² + c up to z⁵ + c, three ways of colouring
- Places to keep on the device, with a picture
- |zₙ| step by step against the escape radius; the bifurcation diagram for real c, to press on

## Run locally

```bash
# from the repository root
node tools/dev-server.mjs
```

Then open <http://localhost:8100/julia-lab/>. Tests: `node --test 'tests/**/*.test.*'`.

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
