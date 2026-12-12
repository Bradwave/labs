# Surface Lab XR

![Surface Lab XR](docs/screenshot.png)

Quadric surfaces and conic sections in 3D, on a computer or on a Meta Quest 3 (hands or controllers). Grab the surfaces, cut them with a plane and see which conic comes out.

Interface in Italian and English, works offline. No build step: plain HTML, CSS and JavaScript, Three.js r128 bundled.

Part of the math and physics labs: the look and behaviour follow the shared [lab design standard](https://github.com/Bradwave/labs/blob/main/docs/DESIGN.md); in the headset it runs in the shared XR shell (palm menu, lab switcher, floating window).

## Features
- **53 surfaces** in 11 families: quadrics, cylinders and planes, tori, spirals and helices, minimal surfaces, strips and non-orientable surfaces, surfaces of revolution, famous cubics and quartics, graphs of functions, periodic surfaces, surfaces with parameters. Up to 6 in the scene, each with its own position, rotation and scale; equations never change when a surface moves.
- **Your own equations**: implicit `F(x, y, z) = 0` in a box domain, or parametric `x(u, v), y(u, v), z(u, v)`; the letters a, b, c, d, k, m, n become parameter sliders.
- **Cutting plane** with snapping (axes, and for the cone the circle, parabola and hyperbola positions). The section card shows the curve in the plane and its kind: circle with its radius, ellipse or hyperbola with its eccentricity, parabola, lines, a point.
- **Probe**: point, gradient ∇F and normal of a surface; pin a marker, show a tangent plane.
- **Scenes**: eight ready lessons, your own saved scenes, a short code, a link and a QR code; one-step Undo.
- **In the headset**: grab surfaces, the plane or the whole frame with a pinch or the grip, scale with two hands, domain handles on the box faces; the window has the same four tabs as the page (Plane, Surfaces, Object, Scenes); the palm menu opens the other XR labs.

## Run
Serve the repository root (`node tools/dev-server.mjs`) and open `/surface-lab-xr/`. Headsets need HTTPS (the published site) or `adb reverse tcp:8100 tcp:8100` for a local server.

## Structure
`js/core.js` (parser, meshing, sections, conics, library), `js/probe.js`, `js/scene.js`, `js/thumbs.js`, `js/app.js` (scene, page, window, input hooks), `js/main.js`, `js/strings.js`, `tests/` (`node tests/run.mjs`). See `CLAUDE.md`.

## Status
Everything XR is **unverified on the Quest** after the move to the shared kit (button indices, grab distances, window and section card legibility).

## Licence
MIT, see [LICENSE](LICENSE). Space Mono font: SIL Open Font License (`../kit/fonts/LICENSES.txt`).

Vibecoded with Claude, with <3.
