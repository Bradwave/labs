# Turing Lab

Reaction and diffusion: spots and stripes that appear by themselves, on a ring of cells and on a tissue.

Part of the math and physics labs at [matephis.com](https://matephis.com). Interface in Italian and English, light and dark themes, works on phones and offline, installable as an app.

## Features

- Ring: Turing's 1952 model with two or three substances, its six kinds of behaviour, and its history as a disc
- The growth rate of every wave, and the number of waves foretold beside the number seen
- Tissue: the Gray–Scott model on 192 × 192 cells, to touch, with a map of feed and removal
- Measures: spacing of the pattern from its spectrum, share covered in time, and a table of recipes kept on the device
- The growth of the fastest wave on a logarithmic axis, beside the slope foretold

## Run locally

```bash
# from the repository root
node tools/dev-server.mjs
```

Then open <http://localhost:8100/turing-lab/>. Tests: `node --test 'tests/**/*.test.*'`.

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
