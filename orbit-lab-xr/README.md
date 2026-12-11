# Orbit Lab XR

![Orbit Lab XR](docs/screenshot.png)

**Italiano.** Orbit Lab in realtà virtuale e aumentata, per Meta Quest: lancia una navicella da una torre, pilotala dalla cabina (VR) o guarda l'orbita dall'esterno sul tavolo (AR). La stessa fisica di Orbit Lab.

**English.** Orbit Lab in WebXR, for Meta Quest: launch a ship from a tower, fly it from the cockpit (VR) or watch the orbit from outside on your table (AR). Same physics as Orbit Lab.

## Features
- **VR → ship view.** You sit in a cockpit: up = away from the planet, forward = direction of motion. Green circle = prograde, red cross = retrograde. Loose objects float while you coast and drift backward when you burn.
- **AR → outside view.** Planet, tower, ship, predicted orbit, trail and vectors float in front of you; pinch near the planet to move, turn and scale it. The instrument panel and the ship cam float on your right.
- **Screen.** The same scene: drag to orbit, wheel to zoom; Planet / Ship; the same tabs as the headset window (Launch, Fly, Show, More), plus the missions.
- From Orbit Lab: tower height, launch speed (circular and escape speed buttons) and angle · Launch / Play / Step / speed ¼×…32× / time scrubber (branching history) · prograde, retrograde and radial thrusters (hold = burn, tap = one Δv step) · predicted conic with closest and farthest points · velocity, gravity, thrust, net-acceleration arrows · trail, ghost trails, grid, Kepler strobe · energy bars K, U, E · levels 1–3 · missions 1–6 (predict → observe → explain) · real-planet units.
- In the headset: the shared palm menu (left palm up, or B/Y held): Launch/Play, Reset (Undo for 5 s), Window, Recentre, XR labs, Exit. A/X = Launch/Play, B/Y = Reset, stick ↕ = launch speed, then prograde/retrograde in flight, ↔ = simulation speed.
- Italian and English, light and dark theme on the page, works offline once opened (PWA).

## Run locally
```bash
python3 -m http.server 8100
```
in the repository root, then open http://localhost:8100/orbit-lab-xr/. On a Quest, open the deployed page in the Quest Browser (or the "Open on a headset" QR code).

## Structure
`index.html`, `css/app.css`, `js/main.js` (kit setup), `js/strings.js`, `js/app.js` (scene, window, page), `js/core.js` and `js/sim.js` (pure physics and state), `js/hud.js` (instrument panel), `js/three.min.js` (Three.js r128). Shared code in `../kit/` and `../kit/xr/`.

Tests: `node tests/core.test.js && node tests/sim.test.js && node --test tests/strings.test.mjs`.

## Not verified on the headset
The headset controls, ship scale and comfort, AR legibility and frame rate have not been tried on a Quest yet; only the page, the pure logic and a simulated controller were checked.

## Licence
MIT, see `LICENSE`.

Vibecoded with Claude, with <3.
