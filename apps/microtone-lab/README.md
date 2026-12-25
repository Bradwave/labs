# Microtone Lab

How many notes in an octave? Continued fractions pick 5, 7, 12, 19, 31, 53… and each one becomes a keyboard to play.

Part of the math and physics labs at [matephis.com](https://matephis.com). Interface in Italian and English, light and dark themes, works on phones and offline, installable as an app.

## Features

- Any number of notes from 5 to 60, from pure or equal steps of any interval, inside the octave or the twelfth
- The continued fraction that says which numbers of notes work, as a chart to touch
- A keyboard with as many rows of keys as the scale needs, and a hexagonal one where each chord has one shape
- Which number of equal notes catches the pure intervals you choose: chart and table of the records
- The notes of the scale in a table to press, as CSV or as a Scala file
- Record and loop: the tune goes on with the nearest notes when the scale changes
- Played with fingers, by sliding, or from the computer keyboard

## Run locally

```bash
# from the repository root
node tools/dev-server.mjs
```

Then open <http://localhost:8100/microtone-lab/>. Tests: `node --test 'tests/**/*.test.*'`.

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
