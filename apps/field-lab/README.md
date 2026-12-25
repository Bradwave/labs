# Field Lab

Electric charges in the plane: drag them and watch field lines, vectors, potential and a moving test charge.

Part of the math and physics labs at [matephis.com](https://matephis.com). Interface in Italian and English, light and dark themes, works on phones and offline, installable as an app.

## Features

- Up to 12 charges to add, drag and change
- Field lines, field vectors, equipotential lines and map of the potential
- A test charge to throw with a finger, or to let go with a velocity set by its knob; catch it in flight, throw it again
- Its velocity and the force on it as arrows: its path is not a field line, and V + ½mv²/q stays constant
- Gauss's law: a sphere to move and widen, the field that crosses its rim, the charge inside and the flux

## Run locally

```bash
# from the repository root
node tools/dev-server.mjs
```

Then open <http://localhost:8100/field-lab/>. Tests: `node --test 'tests/**/*.test.*'`.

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
