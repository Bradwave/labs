# Parabola Lab

The parabola in four ways: coefficients, focus and directrix, envelope of folds, and mirror that gathers rays.

Part of the math and physics labs at [matephis.com](https://matephis.com). Interface in Italian and English, light and dark themes, works on phones and offline, installable as an app.

## Features

- Standard, vertex and factored form of the same parabola, always in step
- Vertex, opening and intercepts to drag
- Focus and directrix, with a point that shows the two equal distances
- A game: copy a curve, or draw one from its equation, on three levels, with the best streak kept on the device
- A line to drag: crossings, tangent, Δ of the system
- Second-degree inequalities solved on the drawing, against the x axis or the line

## Run locally

```bash
# from the repository root
node tools/dev-server.mjs
```

Then open <http://localhost:8100/parabola-lab/>. Tests: `node --test 'tests/**/*.test.*'`.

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
