# Euler Lab

The complex exponential as a sum of powers: the broken line of the series that winds up to e^z.

Part of the math and physics labs at [matephis.com](https://matephis.com). Interface in Italian and English, light and dark themes, works on phones and offline, installable as an app.

## Features

- The series 1 + z + z²/2! + … as a chain of arrows
- The product (1 + z/n)ⁿ as a fan of similar triangles
- Drag the point e^z, or let the angle run; real part too
- Distance from the exact value, for any number of steps: chart and table for sum and product together
- The graphs of cos y and sin y, moving with the point

## Run locally

```bash
# from the repository root
node tools/dev-server.mjs
```

Then open <http://localhost:8100/euler-lab/>. Tests: `node --test 'tests/**/*.test.*'`.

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
