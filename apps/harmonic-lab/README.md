# Harmonic Lab

Trigonometric polynomials: add harmonics, see the graph, the orbit in the complex plane and hear the timbre.

Part of the math and physics labs at [matephis.com](https://matephis.com). Interface in Italian and English, light and dark themes, works on phones and offline, installable as an app.

## Features

- Up to 13 arrows, k from −6 to 6, with length and starting angle
- Drag the tips on the drawing, or use the bar chart and the box of the chosen arrow
- Draw a closed curve by hand: its Fourier coefficients appear, with the error for each number of arrows
- The graphs of x(t) and y(t), and the symmetry of the curve explained by the k in use
- Links keep every arrow

## Run locally

```bash
# from the repository root
node tools/dev-server.mjs
```

Then open <http://localhost:8100/harmonic-lab/>. Tests: `node --test 'tests/**/*.test.*'`.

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
