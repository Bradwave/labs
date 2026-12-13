# Orbit Lab XR

![Orbit Lab XR](docs/screenshot.png)

**Italiano.** Orbit Lab in realtà virtuale e aumentata, per Meta Quest: lancia una navicella da una torre, pilotala dalla cabina (VR) o guarda l'orbita dall'esterno sul tavolo (AR). La stessa fisica di Orbit Lab.

**English.** Orbit Lab in WebXR, for Meta Quest: launch a ship from a tower, fly it from the cockpit (VR) or watch the orbit from outside on your table (AR). Same physics as Orbit Lab.

## Features
- **VR → ship view.** You stand in a cockpit with windows all around: a windscreen ahead, a belly window under your feet (the planet is below you), handrails and a dashboard: up = away from the planet, forward = direction of motion. Green circle = prograde, red cross = retrograde. Loose objects float while you coast and drift backward when you burn. A thruster pad on the dashboard: press its keys with a fingertip, a controller or a ray.
- **AR → outside view.** Planet, tower, ship, predicted orbit, trail and vectors float in front of you; pinch near the planet to move, turn and scale it. Grab the yellow handle (top of the tower) for the height and the green one (arrow tip) for speed and angle. The thruster pad floats by your right hand; the instrument panel and the ship cam float on your right.
- **Screen.** The same scene: drag to orbit, wheel to zoom, drag the yellow and green handles to set the launch; Planet / Ship; the same tabs as the headset window (Launch, Fly, Show, More), plus the missions. Thrusters on a cross pad (W A S D), also as a small pad over the scene while you fly.
- **Thrust program** (level 2+, as in Orbit Lab): launch from the pad with an engine following a(t) and θ(t), two curves you edit by dragging points (double-click adds, drag off removes); the ascent is previewed before launch. Mission 7 asks for an orbit this way.
- From Orbit Lab: tower height, launch speed (circular and escape speed buttons) and angle · Launch / Play / Step / speed ¼×…32× / time scrubber (branching history) · prograde, retrograde and radial thrusters (hold = burn, tap = one Δv step) · predicted conic with closest and farthest points · velocity, gravity, thrust, net-acceleration arrows · trail, ghost trails, grid, Kepler strobe · energy bars K, U, E · levels 1–3 · missions 1–7 (predict → observe → explain) · real-planet units.
- In the headset: the shared palm menu (left palm up, or B/Y held): Launch/Play, Reset (Undo for 5 s), Window, Recentre, XR labs, Exit. A/X = Launch/Play, B/Y = Reset, stick ↕ = launch speed, then prograde/retrograde in flight, ↔ = simulation speed.
- Italian and English, light and dark theme on the page, works offline once opened (PWA).

## Run locally
```bash
node tools/dev-server.mjs
```
in the repository root, then open http://localhost:8100/orbit-lab-xr/. On a Quest, open the deployed page in the Quest Browser (or the "Open on a headset" QR code).

## Structure
`index.html`, `css/app.css`, `js/main.js` (kit setup), `js/strings.js`, `js/app.js` (scene, window, page), `js/core.js` and `js/sim.js` (pure physics and state), `js/hud.js` (instrument panel), `js/three.min.js` (Three.js r128). Shared code in `../kit/` and `../kit/xr/`.

Tests: `node tests/core.test.js && node tests/sim.test.js && node --test tests/strings.test.mjs`.

## Not verified on the headset
The headset controls, ship scale and comfort, the cockpit, the thruster pad (fingertip presses), the launch handles, AR legibility and frame rate (procedural planet and cloud textures, atmosphere shader) have not been tried on a Quest yet; only the page, the pure logic and a simulated controller were checked.

## Licence
MIT, see `LICENSE`.

Vibecoded with Claude, with <3.
