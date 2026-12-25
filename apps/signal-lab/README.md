# Signal Lab

Build a signal and look at it in four ways: spectrum with a filter, wound signal, transform in 3D, time–frequency.

Part of the math and physics labs at [matephis.com](https://matephis.com). Interface in Italian and English, light and dark themes, works on phones and offline, installable as an app.

## Features

- Up to six components (sine, square, triangle, sawtooth, chirp), each with its envelope, plus noise
- Spectrum with a filter to drag, and the filtered signal over the original one
- The signal wound around the origin, and the Fourier transform as a curve in 3D
- Time–frequency pictures: Gabor, two windows, wavelet-like, Wigner–Ville
- Sampling: a few measures a second, the signal rebuilt from them, the copies of the spectrum and the false frequencies they bring
- Table of the peaks
- The sound of the signal, before and after the filter

## Run locally

```bash
# from the repository root
node tools/dev-server.mjs
```

Then open <http://localhost:8100/signal-lab/>. Tests: `node --test 'tests/**/*.test.*'`.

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
