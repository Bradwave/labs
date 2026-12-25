# Signal Lab

Build a signal and follow its Fourier transform: winding, 3D curve and spectrum side by side, then the filter and the time–frequency plane.

Part of the math and physics labs at [matephis.com](https://matephis.com). Interface in Italian and English, light and dark themes, works on phones and offline, installable as an app.

## Features

- Up to six components, each with its own colour, card and wave: sine, square, triangle, sawtooth, chirp; always on, bell, on–off or a struck note; phase; mute. The envelope is dragged on the wave
- One instant t and one frequency f shared by every plot
- Transform: the wound signal, the curve in 3D and the spectrum side by side; the stripes on the signal are the turns
- Filter: spectrum with a band to drag, the signal before and after
- Time–frequency: the picture (Gabor, two windows, wavelet-like, Wigner–Ville) between the signal, on the same time axis, and the spectrum, on the same frequency axis; a rectangle shows the smallest detail of the window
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
