# Derivative Lab

![Derivative Lab](docs/screenshot.png)

The derivative with your hands, in front of the webcam: close your fingers and the secant becomes the tangent, tilt your hand along a curve, move and watch position and velocity. Everything also works with the mouse, a finger or the keyboard.

Part of the math and physics labs at [matephis.com](https://matephis.com). Interface in Italian and English, light and dark themes, works on phones and offline, installs as an app. No build step: plain HTML, CSS and JavaScript modules.

## Features

- **Secant**: the thumb marks P and the index finger marks Q on the curve. Pinch, and *h* goes to 0: the secant turns into the tangent. Below, the plot of Δy/h against *h* shows the hole at *h* = 0 and the limit. On |x| at 0 the two one-sided limits differ.
- **Tangent**: the open, flat hand is a ruler laid on the curve, and its tilt is the slope. Slide along the curve and the recorded slopes draw *f*′. In Guide mode *f*′ is always shown; in Test mode you draw it blind, then reveal it and get a score. Make a fist to move without recording.
- **Motion**: the hand moves a cart on a rail. Record 8 seconds and get the position, velocity and (optionally) acceleration graphs, with the tangent to s(t) under the cursor. You can try to match a target motion: rest then go, there and back, speeding up, constant velocity, steps, a ramp.
- Five functions: x², x³, sin x, eˣ, |x|. The plots use equal scales, so the hand's angle on screen is the real slope.
- Hand tracking runs on your device, in a worker. No frame leaves the browser. The model (about 17 MB) is downloaded only when you press Webcam.

## Run locally

```bash
# from the repository root
node tools/dev-server.mjs
```

Then open <http://localhost:8100/derivative-lab/>. The camera needs `localhost` or HTTPS. Tests: `node --test tests/`.

## Structure

```
index.html            markup and the info dialog
css/app.css           palette and app-specific styles
js/main.js            entry point: kit, tracker, controls, drawing loop
js/secant.js          Secant activity
js/tangent.js         Tangent activity
js/motion.js          Motion activity
js/calculus.js        difference quotients, slope bins, derivatives of samples, motion targets (pure, tested)
js/functions.js       the functions and their derivatives
js/plot.js            equal-scale plots on the canvas
js/state.js           settings and the link hash
js/strings.js         Italian and English strings
sw.js, manifest.webmanifest   offline and install (generated)
tests/                node --test
```

Hand tracking comes from the shared kit (`kit/hand/`, see DESIGN.md §20). The look and behaviour follow the shared [lab design standard](https://github.com/Bradwave/labs/blob/main/docs/DESIGN.md).

## Licence

MIT. Hand tracking: MediaPipe Hand Landmarker (Google, Apache 2.0). Vibecoded with Claude, with <3.
