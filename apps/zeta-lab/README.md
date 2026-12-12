# Zeta Lab

Explore the Riemann zeta function in the complex plane: the colour map, the critical strip and the zeros on the line Re s = ½.

Part of the math and physics labs at [matephis.com](https://matephis.com). Interface in Italian and English, light and dark themes, works on phones and offline, installable as an app.

## Features

- …

## Run locally

```bash
# from the repository root
node tools/dev-server.mjs
```

Then open <http://localhost:8100/zeta-lab/>. Tests: `node --test tests/`.

## Structure

```
index.html            markup and the info dialog
css/app.css           palette and app-specific styles
js/main.js            entry point
js/strings.js         Italian and English strings
sw.js, manifest.webmanifest   offline and install (generated)
tests/                node --test
```

The look and behaviour follow the shared [lab design standard](https://github.com/Bradwave/labs/blob/main/docs/DESIGN.md).

## Licence

MIT. Vibecoded with Claude, with <3.
