# Relative Motion Lab

![Relative Motion Lab](docs/screenshot.png)

An interactive web app for exploring the classical composition of motion in Italian and English: one object, described from two reference frames side by side.

Frame **S** is fixed. Frame **S′** moves relative to S: it can translate in any of several ways and, optionally, rotate. The motion of the object is given in one of the two frames and the app computes it in the other, showing positions, displacements, velocities and accelerations in both.

Built with vanilla ES modules on the shared lab kit (`../kit/`), with no build step, no external dependencies, and full offline PWA support.

## Features

- **Two panels, one per frame.** Each panel keeps its own axes still; the other frame's axes and grid move past. Either panel can be shown alone.
- **Vectors.** Displacement since the start, velocity and acceleration of the object, plus the motion of each frame's origin relative to the other. Velocity arrows share one scale across both panels, and so do accelerations.
- **Paths** drawn as a line or as stroboscopic dots at equal time intervals.
- **Vector addition.** A head-to-tail diagram of
  - Δr = Δr′ + ΔR, v = v′ + V, a = a′ + A for translating frames;
  - v = V + v′ + Ω×r′ and a = A + a′ + 2Ω×v′ − Ω²r′ for a rotating S′.
- **Graphs** of x, y, vₓ and v_y against time in both frames, together with the motion of O′.
- **Same or different?** A live table comparing time, position, displacement, velocity, speed and acceleration in the two frames, with a note on whether S′ is inertial, accelerating or rotating.
- **Predict, then reveal.** The panel of the frame to be worked out hides the object; the user sketches the expected path and then replays the motion with the sketch on top.
- **Set up** your own motion: the motion of S′ (at rest, constant velocity, constant acceleration, uniform circular, oscillation), an optional rotation of S′, and the motion of the object in either frame.
- **Italian and English, light and dark themes**, desktop, short landscape, and phone portrait compositions (Watch, Work, Edit).

## Running locally

From the repository root:

```bash
node tools/dev-server.mjs
```

then open `http://localhost:8100/relative-motion-lab/`.

## Tests

From inside `apps/relative-motion-lab/`:

```bash
node --test 'tests/**/*.test.*'
```

## Structure

```text
index.html        page markup and info dialog
css/app.css       brand tokens, frame colours and app styles
js/
  main.js         kit setup, phone compositions, animation loop and start-up
  strings.js      Italian and English strings
  dom.js          DOM query helpers
  vec.js          2D vector helpers and shared constants (pure)
  motion.js       motion models and frame transformations (pure)
  presets.js      built-in scenarios (pure)
  state.js        application state, localised units and scenario loading
  canvas.js       canvases, kit colours and frame coordinate maps
  layout.js       camera fitting and zero-flicker canvas resizing
  panels.js       drawing a frame panel
  vectors.js      vector-addition diagram
  graphs.js       graphs against time
  compare.js      same-or-different table and frame message
  setup.js        set-up panel (.num inputs + parseNum)
  predict.js      predict, then reveal sketching
  controls.js     toolbar, quick chips, tabs, transport and keyboard
tests/
  motion.test.mjs unit tests for vectors, Galilean & rotating transforms, and presets
  strings.test.mjs Italian/English key and placeholder parity checks
```

## License

MIT License — see [LICENSE](LICENSE).

Vibecoded with Claude, with <3.
