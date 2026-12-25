# Tuning Lab

One keyboard, many temperaments: Pythagorean, just, meantone, equal; hear and see beats and cents.

Part of the math and physics labs at [matephis.com](https://matephis.com). Interface in Italian and English, light and dark themes, works on phones and offline, installable as an app.

## Features

- Thirteen keys that hang from their pitch: play them, or drag them to tune them
- Equal, Pythagorean, just, quarter-comma meantone, Werckmeister III, or your own
- The interval between two notes in cents, the simple ratio near it, and the beats, heard and drawn
- Tuning by ear: an interval to put right with no numbers in sight; every attempt is kept, with chart, table and CSV
- The temperaments compared in a table
- The circle of fifths, with the comma that never goes away
- Ode to Joy, chords and scale in every key

## Run locally

```bash
# from the repository root
node tools/dev-server.mjs
```

Then open <http://localhost:8100/tuning-lab/>. Tests: `node --test 'tests/**/*.test.*'`.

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
