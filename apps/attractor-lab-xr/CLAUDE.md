# Attractor Lab XR

Follow `../../docs/DESIGN.md` (binding: principles, and where everything is; §17 in the headset) and `../../docs/DEFAULTS.md` (the rest, unless there is a reason). This file only adds what is specific to Attractor Lab XR. Conventions follow `../parameter-lab-xr`, `../fourier-lab-xr` and `../force-lab-xr`: static site, no build, Three.js **r128** (`js/three.min.js`, global `THREE`), no remote resources (headsets are offline), code comments in Italian, UI strings in Italian **and** English (`js/strings.js`, same keys). Always say what is **unverified on the Quest**.

| File | Role |
|---|---|
| `js/ifs3d.js` | **pure** (UMD, global `IFS3D`): 3D affine contractive maps on `[−0.5, 0.5]³`, YXZ Euler rotation, `toMat4` / `mulMat4`, contraction check & similarity dimension (`Σ rᵢᵈ = 1`), chaos game stepper, Hutchinson `buildLevels`, weight tools (`equal`, `volume`, `normalize`), 10 3D presets, URL/JSON serialisation. |
| `../kit/xr/` | shared XR code (DESIGN.md §17): `grab.js` (one/two-hand grab and scale, pinch hysteresis, no allocation per frame), `hands.js` (hand joints as one `InstancedMesh` per hand), `renderer.js` (renderer flags, fixed foveation), `window.js` + `slider.js` (the floating window: Attractor describes its tabs, items and map tiles in `app.js`, the kit draws them and handles presses and sliders). Attractor XR is the pilot lab for it. |
| `js/app.js` | THREE scene (`stage` + `spinG`), unit frame, 3D map boxes with L-orientation marks & grab knobs, chaos game `THREE.Points` (up to 500k pts, adjustable point size), slow-mode jump & burn-in indicators, IFS (Hutchinson) `InstancedMesh` (up to 32,768 instances / 8 iterations; cube, tetra, octa, L-frame), the description of its floating window (`XRWindow` items, map tiles, `runPanelItem`), WebXR hand/controller input, desktop orbit & box dragging. Test hook `window.__app`. |
| `js/main.js`, `js/strings.js` | kit setup and Italian/English strings. |
| `sw.js`, `manifest.webmanifest`, icons | generated: `node tools/sync-kit.mjs attractor-lab-xr`, `node tools/logos.mjs attractor-lab-xr` (from `logo.svg`). |

Frames: `stage` (movable and scalable with the base cube; default `S0 = 0.46` m per unit, so the unit cube `[−0.5, 0.5]³` is ~46 cm across in XR). Map boxes live inside `spinG` in stage local coordinates, so moving or scaling the stage never changes the IFS maths.

Controls in XR (**unverified on physical Meta Quest**):
- **Map box**: pinch or trigger/grip near any map box to move & rotate it in 3D; second hand pinching anywhere scales it live.
- **Base cube**: grab to move/rotate the whole sculpture, second hand scales it.
- **Floating panel**: the tabbed window from `docs/kit-v1/claude_mockups.html` (XR section). Header: wordmark, live dimension `d`, fractal name (grab the header, or the ink bar beneath, with one hand to move/rotate it, two hands to scale it; the bar turns tile2 when a hand is near). Tabs Maps / Build / View, drawn like the kit tabs (closed ones on the page colour, the open one joined to the panel with a folded corner); Play (the one accent button) / Step / Clear on every tab. Maps: ◀ name ▶, one tile per map (tap to select, dashed + adds), − Map, Random, Clear all, Boxes. Build: Chaos | IFS, Colour, Speed (Chaos) or Seed shape (IFS), sliders. View: L marks, Frame, Spin (the same switches as the 2D View tab), Recentre. Footer: points or iterations, map count, contraction. Index fingertip poke or controller ray + trigger. Every press plays the kit sound the 2D page would (`runPanelItem` returns the cue: tap, on/off, page, pick), and a controller pulse to match.
- **Panel sliders** (kit sliders drawn on the panel, in the Build tab): Point size & Max points in Chaos, Iterations in IFS. The cap is a small accent box 1.2 cm in front of the panel (`capsFrame`, its shadow painted on the panel); it grows when pointed at and presses down to 5 mm when held. Taken by ray + trigger, by a fingertip touching the panel on the slider and sliding (lets go 4 cm off the panel), or by a pinch within 3 cm of it. The value moves only after 5 mm sideways and never jumps to where the slider was touched: the cap stays under the hand. A tick (and a short controller pulse) at each twentieth, a clunk at the ends. While held, the value rides above the cap on a sticker floating 2.6 cm in front of the panel, in front of the cap.

**Palm menu and buttons** (`kit/xr/menu.js` through the shell `kit/xr/app.js`, DESIGN.md §17; **unverified on the Quest**): left palm up towards the eyes for 0.3 s, or B/Y held, opens the menu: Play/Pause, Clear, Window (show or hide the window; the ✕ right of its grab bar hides it too), Recentre, Labs (the list of XR labs: a tile ends the session and opens that lab, which offers Enter AR/VR) and Exit (held). A/X = Play/Pause; B/Y tap = Clear (the points; no undo); stick ↕ = nothing; stick ↔ = previous or next preset.

2D page: joined stage and phone compositions (`../kit/phone.css`, `initCompositions` in `main.js`, rests in Watch). AR and VR buttons appear only where `isSessionSupported` says yes; otherwise one "Open on a headset" button shows the page's QR code (`showQR`). Maps tab: one tile per map (`.map-tile`, `aria-pressed` on the one being edited) and a dashed + tile; the map's position and scale stay open, rotations, weight and mirror fold under More.

On screen: orbit by dragging empty space, wheel/pinch to zoom, click a map box knob to select and drag it in 3D (Shift+drag for depth), keyboard `Space` / `S` / `C` / `M` / `N` / `Del` / `R`.

Palette: shared with `attractor-lab` (`sharesPaletteWith: "attractor-lab"` in `apps.json`: orchid background, teal accent, yellow `tile2`). In the headset the dark palette is used.

Tests: `node --test tests/ifs3d.test.mjs`.
