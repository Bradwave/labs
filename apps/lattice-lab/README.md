# Lattice Lab

Equations ax + by = c: the line, the integer solutions on the grid, the gcd and Euclid's algorithm.

Part of the math and physics labs at [matephis.com](https://matephis.com). Interface in Italian and English, light and dark themes, works on phones and offline, installable as an app.

## Features

- Line, integer solutions, and the step from one to the next
- Tap a point of the grid to pass the line through it, hover to read ax + by
- Every line ax + by = k that meets the grid
- Euclid's algorithm step by step, and what the gcd decides
- Table of the solutions; with x, y ≥ 0 only, the problem of the two coins: how many ways to pay each sum and the largest impossible one
- The rectangle a × b filled with squares: Euclid's algorithm seen

## Run locally

```bash
# from the repository root
node tools/dev-server.mjs
```

Then open <http://localhost:8100/lattice-lab/>. Tests: `node --test 'tests/**/*.test.*'`.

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
