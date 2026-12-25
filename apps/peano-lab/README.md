# Peano Lab

Curves that fill the plane: Peano, Hilbert, Moore, Gosper and more; from a number to a point and back.

Part of the math and physics labs at [matephis.com](https://matephis.com). Interface in Italian and English, light and dark themes, works on phones and offline, installable as an app.

## Features

- Hilbert, Peano, Moore, dragon, Gosper and Koch curves, order by order
- The unit segment and the curve in the same colours, with a point to drag on both
- A piece of the segment and the cells it fills, compared with a row-by-row path
- Steps, length and dimension, for every order in a table
- Chart of the distance between two points against the way between them: the slope gives back the dimension
- The two coordinates along the way

## Run locally

```bash
# from the repository root
node tools/dev-server.mjs
```

Then open <http://localhost:8100/peano-lab/>. Tests: `node --test 'tests/**/*.test.*'`.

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
