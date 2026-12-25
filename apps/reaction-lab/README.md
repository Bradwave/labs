# Reaction Lab

Measure your reaction time to a visual or sound signal and see how far a car goes before you brake.

Part of the math and physics labs at [matephis.com](https://matephis.com). Interface in Italian and English, light and dark themes, works on phones and offline, installable as an app.

## Features

- Four signals: light, sound, a ruler that falls, and an arrow that says which side to answer on
- Waiting times that can't be guessed; false starts, missed attempts and wrong sides are counted
- Every attempt is kept, for as many people as you like: summary table, times in order with the mean settling and the trend, list with attempts to leave out or delete
- Comparison between signals or between people: difference with its error and how likely it is by chance (Welch's t test)
- CSV file of all the attempts
- The same time on the road: metres before braking, and metres of braking

## Run locally

```bash
# from the repository root
node tools/dev-server.mjs
```

Then open <http://localhost:8100/reaction-lab/>. Tests: `node --test 'tests/**/*.test.*'`.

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
