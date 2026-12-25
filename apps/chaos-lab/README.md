# Chaos Lab

The chaos game: jump towards a random vertex, repeat, and a fractal grows from the dots. Choose polygon, rules and ratio.

Part of the math and physics labs at [matephis.com](https://matephis.com). Interface in Italian and English, light and dark themes, works on phones and offline, installable as an app.

## Features

- Regular polygons from 3 to 12 vertices, with midpoints and centre; every vertex can be dragged
- Jump ratio, and rules that forbid vertices depending on the last ones used
- One move at a time, or thousands
- Similarity dimension of the free game, and the dimension measured by counting boxes for any game

## Run locally

```bash
# from the repository root
node tools/dev-server.mjs
```

Then open <http://localhost:8100/chaos-lab/>. Tests: `node --test 'tests/**/*.test.*'`.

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
