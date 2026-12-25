# Dynagraph

Functions drawn between parallel axes: move the input x and watch the outputs of f, g and the composition.

Part of the math and physics labs at [matephis.com](https://matephis.com). Interface in Italian and English, light and dark themes, works on phones and offline, installable as an app.

## Features

- One or two functions f and g between parallel axes, written as on paper
- Composition h(f(x)) or h(g(x)) on a third axis
- Trace of the motion, many inputs at once, and the usual graph beside
- A game: the lab hides a function on three levels, and answers each wrong guess with a point where the two disagree; the guesses stay in a table
- f repeated: the staircase between the graph and y = x, the table, and where it ends up
- Stretch (derivative), fixed points, and the point where the segments of a line meet

## Run locally

```bash
# from the repository root
node tools/dev-server.mjs
```

Then open <http://localhost:8100/dynagraph/>. Tests: `node --test 'tests/**/*.test.*'`.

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
