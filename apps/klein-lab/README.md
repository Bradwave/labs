# Klein Lab

Continued fractions seen as a line through the grid of integers: the convergents are the nails a thread touches.

Part of the math and physics labs at [matephis.com](https://matephis.com). Interface in Italian and English, light and dark themes, works on phones and offline, installable as an app.

## Features

- φ, √2, e, π, log₂(3/2) or any number typed as a formula: √7, 355/113, ln 2
- The two threads (Klein polygons), their corners and the intermediate fractions
- A second view with the line made horizontal, to see how small the gaps are
- Table with error and q²·error; chart of every denominator up to 200, where the convergents stand out under 1/(2q²)

## Run locally

```bash
# from the repository root
node tools/dev-server.mjs
```

Then open <http://localhost:8100/klein-lab/>. Tests: `node --test 'tests/**/*.test.*'`.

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
