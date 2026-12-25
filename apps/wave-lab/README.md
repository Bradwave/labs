# Wave Lab

Shake a charge and watch the wave leave; then the wave in 3D, with its E and B fields and its polarisation.

Part of the math and physics labs at [matephis.com](https://matephis.com). Interface in Italian and English, light and dark themes, works on phones and offline, installable as an app.

## Features

- A charge that oscillates, circles, dashes or follows your hand, with the exact field lines of its delayed field
- The probes: a net of dots that swell with the field they feel, and a charge that follows your finger at once
- The radiated field as a map, the total field as vectors
- The plane wave in 3D: E, B, components, linear, circular and elliptical polarisation, seen from any side
- A polariser, with the fraction of intensity that goes through
- A second polariser and the chart of Malus's law: with 0°, 45° and 90° some light gets through again
- A listening point that records the field reaching it, beside the acceleration that made it: same curve, late by the time of light

## Run locally

```bash
# from the repository root
node tools/dev-server.mjs
```

Then open <http://localhost:8100/wave-lab/>. Tests: `node --test 'tests/**/*.test.*'`.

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
