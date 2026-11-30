# Attractor Lab XR

![Attractor Lab XR](docs/screenshot.png)

An augmented and virtual reality (WebXR) version of **Attractor Lab** for building and exploring 3D fractals with Iterated Function Systems (IFS). Place, move, rotate and scale contractive 3D boxes in space and watch the fractal attractor take shape.

## Features

- **10 3D fractal presets**: Sierpiński tetrahedron, pyramid, octahedron, 3D Vicsek cross, 3D Cantor dust, Menger sponge, 3D Barnsley fern, 3D fractal tree, 3D Nautilus spiral and 3D Dragon helix.
- **Direct 3D manipulation**: grab any map box in XR (one hand moves/rotates, two hands scale) or click and drag its centre knob on desktop; sliders for fine-tuning position, scale, rotation, weight and mirror reflection.
- **Two construction methods**:
  - **Chaos game**: up to 500,000 points with adjustable point size and `3/s`, `12/s`, `60/s`, `Max` speeds; slow speeds highlight the chosen map, jump segment and hollow burn-in points.
  - **IFS (Hutchinson operator)**: apply every map repeatedly (up to 8 iterations / 32,768 instances) to a starting shape (cube, tetrahedron, octahedron or 3D L-frame) and watch any seed converge to the same attractor.
- **Live mathematics**: per-map contraction check, weight tools (equal, by volume, sum to 1) and similarity dimension (`Σ rᵢᵈ = 1`).
- **Share & save**: URL hash links, QR code, JSON save/load, Italian and English, light and dark themes, offline PWA.

## Run locally

Static site, no build. From the repository root:

```bash
python3 -m http.server 8100
```

Then open `http://localhost:8100/attractor-lab-xr/`.

## Structure

- `index.html`, `css/app.css` — page shell and brand tokens (shared with Attractor Lab)
- `js/ifs3d.js` — pure 3D IFS maths, chaos game, Hutchinson levels, presets and serialisation
- `js/app.js` — Three.js 3D scene, WebXR hand/controller input, floating panel and desktop UI
- `js/grab.js` — one/two-hand grab and scale controller
- `js/main.js`, `js/strings.js` — kit integration and Italian/English strings
- `tests/ifs3d.test.mjs` — Node unit tests

## Licence

MIT — Copyright (c) 2026 Matteo Bramardi.

Vibecoded with Claude, with <3.
