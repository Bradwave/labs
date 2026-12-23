# Epicycle Lab

![Epicycle Lab](docs/screenshot.png)

Draw freehand and watch the Fourier series redraw it with rotating circles; copy the coordinates and the coefficients to use them elsewhere.

Part of the math and physics labs at [labs.matephis.com](https://labs.matephis.com). Interface in Italian and English, light and dark themes, works on phones and offline, installable as an app. It brings together two earlier projects: [freehandfourier](https://github.com/Bradwave/freehandfourier) (epicycles, winding, spectrum) and [DrawXY](https://github.com/Bradwave/drawxy) (drawing tools, coordinates and coefficients to copy).

## Features

- **Drawing** with a lazy brush; strokes can be continued from either end, moved, resized and shortened with the eraser. Five ready-made drawings, images to trace over, a sheet of any size. Undo and redo.
- **Epicycles**: any number of coefficients, in the order 0, 1, −1, 2, −2, …, the curve they draw, step by step or playing, with a camera that follows the tip. The terms can also be added from the largest, and the mean distance from the drawing says how close the curve is.
- **Spectrum**: the drawing wound around the origin at frequency n, with c_n as the mean of its points, animated: the pen on the drawing and on the wound curve move together; and the graph of the amplitudes.
- **Data**: x and y (editable), points sampled for Desmos, angular velocities, moduli and phases, as lists or JavaScript constants, with the origin at the centre (y up) or at the top left corner (y down, as on a canvas).
- **Files**: JSON in DrawXY's format, so its old exports open here; the outlines of an SVG file as strokes; CSV of points and coefficients; a PNG of the sheet; a complete p5.js program that draws the epicycles. Files can be dropped on the sheet.
- **Link and QR code** that hold the drawing (the QR code only its first coefficients).

## Run locally

```bash
# from the repository root
node tools/dev-server.mjs
```

Then open <http://localhost:8100/epicycle-lab/>. Tests: `node --test 'tests/**/*.test.*'`.

## Structure

```
index.html            markup and the info dialog
css/app.css           palette and app-specific styles
js/main.js            entry point: controls, storage, files, keyboard, animation
js/state.js           shared state and the view (world ↔ screen)
js/fourier.js         DFT, epicycle chain, traced curve, winding (pure)
js/curve.js           lazy brush, closing, sampling, erasing, Bézier drawings (pure)
js/formats.js         coordinate systems, arrays, DrawXY files, links, p5.js program (pure)
js/svg.js             the outlines of an SVG file as strokes
js/history.js         undo and redo (pure)
js/drawings.js        the ready-made drawings (data)
js/view.js            canvas drawing and the amplitude graph
js/edit.js            pointer gestures on the sheet
js/images.js          images to trace
js/strings.js         Italian and English strings
sw.js, manifest.webmanifest   offline and install (generated)
tests/                node --test
```

The look and behaviour follow the shared [lab design standard](https://github.com/Bradwave/labs/blob/main/docs/DESIGN.md).

## Licence

MIT. Vibecoded with Claude, with <3.
