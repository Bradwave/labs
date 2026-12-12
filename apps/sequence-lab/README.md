# Sequence Lab

Sequences and iterations in the complex plane: explore orbits, fixed points, cycles, Mandelbrot and Julia sets.

Part of the math and physics labs at [matephis.com](https://matephis.com). Interface in Italian and English, light and dark themes, works on phones and offline, installable as an app.

## Features

- **Recurrence** (`z_{n+1} = f(z, p, c, a, n)`) and **Explicit** (`z_n = f(n, c, a)`) complex sequences with live parsing and clear error messages.
- Supports initial condition `z₀`, primary complex parameter `c`, optional secondary complex parameter `a` (revealed automatically when used), and previous term `p` (`z_{n-1}`) for second-order recurrences.
- **Plane** view: polygonal orbit in the Argand plane, last step vector, escape circle `|z| = R`, and automatic detection of limits, periodic cycles (period 2–32), and escapes.
- **Parts** (`Re z_n`, `Im z_n`) and **Moduli** (`|z_n|`, `|z_n − z_{n-1}|`, optional log scale) against `n`.
- **Field** view sweeping either the **parameter plane (`c`)** (e.g. Mandelbrot set for `z^2 + c`) or the **initial-value plane (`z₀`)** (e.g. Julia sets or Newton fractals), in both **Map** (smooth escape-time or domain colouring with live orbit overlay) and **Orbits** modes.
- Eight presets (Mandelbrot, Douady rabbit Julia, Multibrot, Newton `z³ − 1`, complex logistic, affine spiral `a·z + c`, Heron's square root, exponential limit), table of terms, shareable link, and CSV export.

## Run locally

```bash
# from the repository root
node tools/dev-server.mjs
```

Then open <http://localhost:8100/sequence-lab/>. Tests: `node --test tests/`.

## Structure

```
index.html            markup and the info dialog
css/app.css           palette and app-specific styles
js/main.js            entry point: state, controls, animation, pan and zoom
js/expr.js            parser for complex expressions in z, p, n, c, a (pure)
js/sequence.js        sequences, cycle/limit detection, presets, URL state, CSV (pure)
js/mapfield.js        time-budgeted 2D colour map sweeping c or z₀ (pure)
js/field.js           grid of orbits with full history (pure)
js/render.js          canvas drawing of all views
js/strings.js         Italian and English strings
sw.js, manifest.webmanifest   offline and install (generated)
tests/                node --test
```

The look and behaviour follow the shared [lab design standard](https://github.com/Bradwave/labs/blob/main/docs/DESIGN.md).

## Licence

MIT. Vibecoded with Claude, with <3.
