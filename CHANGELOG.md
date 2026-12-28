# Changelog

## 1.6.0 · 2026-12-28

- **A guide inside the lab** (`kit/guide.js`, `initGuide()`, `guide` in `initBox()`): three or four steps on the real view, do something, predict, see why, use it. A button over the console and one in the info dialog open it, never the lab by itself. A ring shows what to touch and an arrow the way the finger goes; "Show me" does it for who can't; the answer is given before the view shows it; ✕ puts everything back as it was. First in **Field Lab** (the lines are the force, not the path), **Pendulum Lab** (why the rod pulls more than the weight) and **Quadrature** (half the uncertainty, twice the work). `kit/README.md` §23.
- `tools/browser-test.mjs` plays every guide to the end, on the desktop in English with a mouse, on the phone in Italian with a finger: an instruction that stops working stops the deploy.
- `stageRoom()` counts the card of the guide too; `cardRoom()`, `stageParts()` and `closePanel()` are new.
- Field Lab: on a slow phone a thrown charge stayed where it was, now it leaves.

## 1.5.0 · 2026-12-28

- **Live over the network** (XR labs, `kit/xr/net.js`, `kit/xr/live.js`): a headset shares its view with a 6-character code or a QR code, and up to 30 computers, tablets and phones follow it, also in another lab. Several headsets can share at the same time. PeerJS, as in Motus: a public server introduces the devices, the data goes from one to the other, encrypted. USB-C still works, also together.
- **Free 3rd-person view** while following (`kit/xr/fly.js`): WASD or arrows, Q/E, Shift, drag to look; on touch a stick and ▲ ▼.
- The bar shown while following fits on one row on a phone. `setPrivacy()`: the privacy line of the info dialog says what Live sends.
- **Three new labs on rotation: Torque Lab, Spin Lab, Wheel Lab.** Torque starts from two linked particles and F = ma alone, and ends with levers, balance and a falling weight; Spin is about angular momentum and what counts as the system; Wheel goes from rolling and friction to slopes and tables, the reason why a real wheel stops, and a car with its pedals. They stand on a new bench, *Rotation*, in the mechanics room, and hang on a new idea of the map.
- **Labs with several scenes** (`kit/scenes.js`, `initScenes()`): one page with scenes to switch between, each one file with its controls, presets, legend, graphs and handles; `kit/figures.js` (balls, marks, a view that follows) and `kit/particles.js` (bodies made of particles).
- **Predict and check** (`kit/predict.js`): a tab where values and arrows are hidden, the answer is chosen, drawn, placed or sketched, and then the scene runs and shows both. Teachers turn any setup into a question with a link or a QR code. `docs/DESIGN.md` §22.
- **`kit/box.js`**: vectors with a label at the head (`vec`), curved arrows for ω, α, τ and L (`turn`), app colour tokens with a dash in their name.
- `tools/check-app.mjs` knows `initScenes()`.
- **Hands you can point with** (`kit/xr/pointer.js`): in every XR lab, thumb and index held close to each other show a beam, as in the headset's own menus; closing them presses, keeping them closed drags. It works on the window (buttons, tabs, sliders, plots, the header), on the palm menu and on what a lab offers from afar (Limit's intervals and axes, Transform's boards and equation, Orbit's launch handles and thrusters, Surface's choice of a surface and its probe). It gives way to what a pinch already does: near an object or the window the hand touches, a palm towards the eyes is the menu, a pinch while the other hand holds the scene scales it, and in Force a pinch in the air is still the rubber band. Unverified on the Quest.
- **Hands as see-through gloves** (`kit/xr/hands.js`): a card-coloured veil with a thin, soft ink outline, in the lab's palette, dissolving at the wrist, with a dot on each of the 25 tracked joints; the thumb and index dots turn yellow when the pinch closes. What is behind the hand (a slider, a label, the beam) stays readable, in AR and VR. Two draw calls per hand and under 2 KB a frame.
- **A better beam**: thicker, with an ink edge and a coloured core that reads on light and dark walls; it fades in from the hand, fades out in the air, and ends in a round cursor on what it meets. Yellow while pressed.
- **For labs**: `aim(s)` tells what the beam meets among the lab's own objects, `direct(s)` when a hand is about to touch something; `hasRay(s)` replaces `s.kind === "controller"` for anything done from a distance.
- The same hands and beams in the view that follows a headset over USB-C.

## Labs · 2026-12-28

- The map of the labs: nothing overlaps on a phone any more, however many the labs are (on small ones a few boxes ended on others).
- **Corridor Lab XR is now Limit Lab XR** (`apps/limit-lab-xr/`; `apps/corridor-lab-xr/` only takes the old links there, with their function, ε and δ), rebuilt around one idea: a function is what sends inputs to outputs, and its graph is a drawing of it that comes later.
  - **Two axes free in space**, δ on one and ε on the other, and between them the function as a band of light beams that leave the inputs and land on the outputs. A discontinuous function tears the band. Then, a step at a time: the axes turn square, the beams turn a sharp corner and the corners are the graph, and a third axis opens the tunnel.
  - **Intervals held between thumb and index**, both hands at once (`js/pinch.js`): no tremor, no jump on catching or letting go, and with closed fingers the axis grows so that you can keep closing.
  - **The challenge**: Mr. ε closes his interval and locks it (padlock, card over the scene), by rounds or without stopping; you answer with δ, then claim "δ always exists" or "no δ here". A wrong "always" is answered with an ε that beats every δ. A mystery function hides name and graph until the end.
  - **The tunnel**: all the pairs (ε, δ) that work, in 3D. It goes all the way if the limit exists, a wall closes it if not; one side at a time it shows one-sided limits, its shadow is the function ε ↦ δₘₐₓ(ε), and it can be walked. One more function: x·sin(2/x).
  - Hands unverified on the Quest. It already answers the `aim` and `direct` hooks of Kit 1.5.
- **Every fact written once.** The root README is a table per subject, written by `tools/readme.mjs` from `apps.json` and checked by CI (`--check`). The 48 READMEs of the labs are gone: they repeated `apps.json`, `CLAUDE.md` and the help inside the lab, and many named files that no longer exist. What only they said is now in `docs/MODEL.md` (Carts, Collision, Crackler, Detach, Metric, Orbit, Pendulum, Quadrature, Units) and `docs/MANUAL.md` (Crackler, Motus 1D).
- **The design standard in three**: `docs/DESIGN.md`, short and binding, holds the principles and where everything is on the screen; `docs/DEFAULTS.md` what a lab may do otherwise with a reason; `kit/README.md` (and `kit/xr/`, `kit/hand/`) the manual of the shared code. Section numbers are the same as before. No longer rules: one hue per lab, the wrapping of selects and checkboxes (the checker only warns). Contrast is binding and now checked by CI (`tools/check-palettes.mjs`), and so are the places and the buttons in the headset (§17).
- **Every lab is opened in Chrome before a deploy** (`tools/browser-test.mjs`, desktop and phone): it must start without errors, ask nothing of other sites, have the console, legend, tools, panel and header buttons where the other labs have them, and survive a press on the main button, the tabs and the settings.
- Metric Lab: the header is as tall as in the other labs (its buttons were 6 px lower, the stage 12).
- Removed as done: `docs/MIGRATION.md`, Crackler's first plan and style notes, Orbit Lab's progress notes. `docs/ROADMAP.md` lists only what is next.
- **No more screenshots in the repository**: the picture of each lab, the six of Motus 1D Lab's README and `tools/screenshot.mjs` are gone. They went stale at every visible change, every new take stayed in the git history, and those in the labs' `docs/` were published with the site. The root README is a plain list with links to the live labs.

## 1.4.3 · 2026-12-26

- **Offline PWA & Service Worker hardening** (`kit/sw.template.js`, `kit/sw-root.template.js`, `tools/sync-kit.mjs`, `tools/stamp-site.mjs`): lab service workers now match their own cache hash exactly so sibling labs (`orbit-lab` / `orbit-lab-xr`, `attractor-lab` / `attractor-lab-xr`, `dynagraph` / `dynagraph-xr`) never evict each other's offline cache; root SW keeps itself alive while a page's message has it download the labs (never inside `activate`, which would hold every page back until the end), the landing page resumes a download left halfway, and it refuses to prune caches if `KIT_CACHE` fails; all 48 `logo.svg` files are precached offline and `kit/hand/worker.js` is cache-busted on deploy.
- **Map of the labs** (`home/map.js`, `home/map.css`, `home/map-frame.js`, `home/map-layout.js`, `home/map-links.js`): desktop click interaction now mirrors mobile (first click pins the lab and its card so *Open* / *Show in the room* are always reachable; second click opens; hover previews only when nothing is pinned; clicking a pinned idea toggles it off; keyboard `Tab` flows directly into `.lm-card`); whiteboard inks meet WCAG AA contrast in both light and dark themes; frame rendering yields in slices to avoid stalls; smartboard signal redraws only the lit band and stops on empty search or background tabs; `.lm-card` avoids header HUD overlap.
- **Landing page & 3D rooms** (`home/main.js`, `home/home.css`, `home/room3d.js`, `home/decor*.js`, `home/boards.js`, `home/transition.js`, `index.html`): hidden-LOD `.lab-pin` links remain keyboard-focusable and screen-reader accessible; map flight cancellation, focus restoration, AT `inert` isolation, and singular-matrix recovery are hardened; WebGL context restore preserves shared lamp geometries and refreshes shadows; WebGL fallback is scrollable; `switchRoom()` recovers from rejected preloads and rapid switches; `shelf.inFocus` updates for every box shelf; owned decor materials dispose cleanly on room eviction.
- **Shared kit & controls** (`kit/kit.js`, `kit/kit.css`, `kit/stage.js`, `kit/phone.js`, `kit/controls.js`, `kit/schema.js`, `kit/box.js`, `kit/tone.js`, `kit/expr.js`, `kit/plot.js`, `demo.html`, `logos.html`): fixed `stage.js` readout `pour()` overwrites and empty `.full` placeholders, `stageToast()` hijacking of panel toasts, `phone.js` expanded legend glide, `tone.js` early `stop()` on timed notes, `controls.js` first-keystroke typing on `.tok` and pad border offsets, `schema.js` typed option decoding and `within` changed chips, `box.js` chart throttling and multi-touch pinch, `expr.js` signed function exponents and recursion guard, and `demo.html` plot scrubbing.
- **Apps & palettes**: reconciled `detach-lab`, `metric-lab`, and `units-lab` CSS/HTML with their approved `apps.json` palettes; stopped idle rAF loops in Chaos Lab and Epicycle Lab; fixed Chaos Lab `log2(0)` dimension `NaN`, Dynagraph mystery-game reset desync, Harmonic Lab spectrum scale refresh, Julia Lab WebGL attribute binding, Signal Lab mute icon, Field Lab finite URL guards, Wave Lab minimum plane height, Parabola Lab stale deal timer, and Turing Lab division guard.
- **Performance pass across kit and all 18 new labs**: cached `fitCanvas()` layout metrics via `ResizeObserver`, eliminated chart-vs-readout forced reflow and per-vertex allocations in `kit/box.js` (plus batched chart gridlines, tab-switch `sync()`, and `c.key` chart memoization, whose key holds the size of the bitmap; at rest every frame still draws the charts), added zero-copy/node-cleanup in `kit/tone.js` and constant folding in `kit/expr.js`; eliminated main-thread stalls and O(N²) loops across all 18 newly added labs (FFT STFT/Wigner/spectrum + wavetable `render()` + batched 3D curves in Signal Lab; flat ring buffer + lazy view rebuilds in Wave Lab; split caches + static flight backdrop + FSAL Verlet in Field Lab; incremental `ImageData` plotting in Chaos Lab; O(N) Welford `running()`, hoisted `outliers()`, and a wait without idle frames in Reaction Lab, whose clock still starts in the frame that shows the signal; cached Mandelbrot/Julia WebGL panes + cardioid/bulb early-out + cached `#fig` in Julia Lab; static polar disc LUTs + 2× downsampled DFT in Turing Lab; O(N) affine drag transforms + incremental `traceAdd()` in Epicycle Lab; plus offscreen caches, batched strokes, zoom strides, and visibility-gated Data tables in Motus 2D, Peano, Dynagraph, Harmonic, Euler, Lattice, Klein, Parabola, Tuning, and Microtone Labs).

## 1.4.2 · 2026-12-25

- **The panel of a phone opens and closes smoothly** (`kit/phone.js`): the height of the stage was animated, so every lab gave its canvas a new size and drew it again at each frame of the move. Now the page is laid out once and the stage, the tabs and the panel glide there by `translate`; a canvas is resized once for each move. What lies on the view folds at the start of the move (`expectStage()` in `kit/stage.js`), and a canvas that has not been redrawn yet is cropped, not stretched.
- **A lab opens at rest and stays there**: on the first visit (or at every one, where the browser keeps nothing) the panel rose and fell by itself while the lab was still coming in. No more: `firstVisit` is gone from `initCompositions()`. The dither of the entrance follows a window that changes size meanwhile. Orbit Lab XR's numbers are in its legend from the first frame.
- Metric Lab: with the panel open on a phone, the gear is on the screen again.
- `drop(id, box, e)` in `kit/box.js` gets the event too.
- **Field Lab**: throw the test charge (drag it and let go while the finger moves), catch it in flight, or set its velocity with the green knob; arrows for velocity and force along the way. A ✕ beside the chosen charge removes it. New preset: In orbit. Links hold the velocity (`v0`).
- **Wave Lab**: a third view, The probes, after the original `emwave`: a net of dots that swell with the field they feel, a charge that follows the finger at once, light that crosses the view in less than two seconds. In Data, the field of every probe against 1/r.

## Labs · 2026-12-25

- **The map of the labs**: the board of every room of the landing page opens it (or the button beside the room selector, or M). All the labs, and in chalk the ideas they share: point at one to see what is related to it, drag it, open it, or have it shown in its room. `docs/LANDING.md`, "The map of the labs"; the links are in `home/map-links.js`.
- **The map, in and out in one movement**: the camera flies until the board fills the window and the eraser wipes that very board; on the way back the room dithers in over the map, which stays on the board. The browser's Back closes the map instead of leaving the page, and coming back from a lab opened there returns to it. The board has a drawn frame, tray, chalks and eraser, in the colours of its room; the way back is on the right, as in the room.
- **Whiteboards in the physics rooms**, blackboards in the maths ones: a sheet for each room (a pendulum with its forces, a collision, a throw; an orbit with equal areas, a measure of g, a beam split by a laser), and the map on a whiteboard there.
- **Lighter on old devices**: the map is got ready while the room is at rest, its lines are drawn as one picture, no filter on the logos; where frames are long the shadows of the room are drawn less often. The places on the map no longer depend on the moment it is opened.
- **Smart boards in the XR studios** (`home/smartboard.js`), in place of the whiteboard: a screen with an app on it, another slide in each studio, a panel that moves, its light on the wall. The map opened there is the next page of that screen, in its own colours and case.

## 1.4.1 · 2026-12-25

- **The same look on every device**: some browsers (Chrome and Samsung Internet on Android) and Dark Reader darkened the light theme by themselves, all but the canvases. `color-scheme: only light` in `kit/kit.css` and two metas in every page ask them not to; `check-app` wants the metas. The dark theme of the labs is as before.

## 1.4.0 · 2026-12-25

- **Controls that look like what they change** (`kit/controls.js`, `docs/DESIGN.md` §6, "Which control"): live equations whose numbers are dragged or typed, dials for angles and knobs, pads for two numbers that make a point, steppers with blocks for counts, bands for intervals. New types in the control schema, with the same links, limits and keyboard as sliders; sliders stay for the rest.
- **Sharper plots**: canvases were drawn at 2 pixels per px at most, and phones have 3; sizes were rounded as well. `fitCanvas()` and `pixelRatio()` in `kit/kit.js`; box charts, `plot.js`, the stage and the 2D plots of every lab now use all the pixels of the screen.
- **Boxes have no idea tab**: the idea is in the info dialog, with something to try. All 17 boxes and the template.
- **Signal Lab rebuilt**: every component has a card with its colour, its wave, mute, and an envelope to drag; phase and a struck note are new. Three views in place of four, each with its plots side by side and the same instant and frequency running through all of them: Transform (winding, 3D curve, spectrum, signal), Filter (spectrum, before, after), Time–frequency (picture between the signal and the spectrum on shared axes). Older links still open.
- New controls in Lattice, Klein, Parabola, Harmonic, Euler, Julia, Chaos, Dynagraph, Peano, Turing, Wave, Tuning, Microtone, Reaction, Motus 2D and Field.

## 1.3.0 · 2026-12-25

- **Boxes, a second kind of lab** (`docs/DESIGN.md` §21): small labs with one idea and one view, shown as game boxes on a shelf of the landing room instead of a bench. `"tier": "box"` in `apps.json`, engine `kit/box.js` (`initBox()`), template `template/box/`.
- New in the kit, for every lab: `kit/tone.js` (notes, chords and samples) and `kit/expr.js` (typed formulas, no `eval`). `store.getJSON()` and `store.setJSON()` for what is not a plain string.
- **The box shelf** in the landing room (`home/shelf3d.js`): it stands in for the bookcase left of the blackboard (in a large room the right one too, when the first is full), with instruments on top; it grows by a row, then by a column, and past that a storeroom opens. The boxes stand among the room's books, with plants and instruments beside them. The maths boxes stand by subject, with the names of the subjects beside the shelf or, on a phone, in place of the names of the boxes until you choose one. The strip beside the search field no longer stops the pointer.
- **17 boxes**, most of them ported from older apps: Motus 2D Lab, Reaction Lab, Field Lab, Wave Lab, Lattice Lab, Klein Lab, Parabola Lab, Harmonic Lab, Euler Lab, Julia Lab, Chaos Lab, Signal Lab, Dynagraph, Peano Lab, Turing Lab, Tuning Lab, Microtone Lab.
- **A Data tab in the boxes**: charts to press, tables and CSV (`charts` and `csv` in `initBox()`, `docs/DESIGN.md` §21). Reaction keeps a diary of the attempts of several people, with trend and comparison; Tuning has an ear-training game; Dynagraph a hidden function to guess; Chaos measures the dimension of its figures; Turing the pattern of the tissue; Signal samples too slowly on purpose; Field has Gauss's law, Wave a second polariser and a listening point, Microtone a looper and Scala files, Julia places to keep.
- `check-palettes` lets boxes share a hue; `new-app` accepts `sharesPaletteWith`.

## 1.2.0 · 2026-12-25

- **Pictures of the other views, about three times cheaper** (8 → 1 to 2.5 ms each on a laptop): each is drawn on a small canvas of its own that stays in memory (`paper()`), the main canvas is no longer resized and drawn twice, the dither makes no garbage, and words are left out. `drawSmall(to, { begin(ctx, w, h, dpr), draw, end })` no longer takes the lab's canvas.
- **Animated previews: On | Off** in the settings menu of the labs whose pictures move, with its own pair of icons (`moving`, `unmoving`); one setting for every lab. Off, a picture changes only when you do something.
- Orbit draws one view at a time.

## 1.1.0 · 2026-12-23

- **The view is the card** (`kit/stage.js`, `docs/DESIGN.md` §4): the bars around the main view are gone and the controls lie on it. Bottom, the console: one raised button, then one flat strip with steps, reset, speed (one key), time and fit. Left, the other views and a palette of tools. Right, the legend: the numbers and what is shown. A lab keeps its markup and ids; the kit lays them out.
- **Pictures of the other views** (`kit/dither.js`, `stageViews()`): live, dithered in the lab's colours. Epicycle, Pendulum, Orbit, Sequence, Series, Debt, Derivative, Detach.
- **Folding**: a press on the numbers folds what lies on the view; remembered per lab.
- **Wide stage**: » in the tab row or **L** folds the panel into its tab icons and gives the stage the window. All labs with a panel.
- `stageRoom()`, `onStageRoom()` and `--up`: the height the console covers. Messages have one place, over it.
- Orbit's Launch is the main button; Epicycle's number of circles and Quadrature's grid size are sliders of the console.
- Setup choices that sat in the bars moved to the panel: trail (Relative Motion), realistic or simplified scene (Detach), field and parameter options (Sequence, Series). Epicycle's full screen is in the settings menu; Motus's share, already there, left the toolbar.
- Fixed: Crackler and Motus 1D did not start and Detach ignored the language since 1.0.0; Carts did not start on phones; Motus 1D uses the phone compositions; Metric keeps its centre when resized.

## Labs · 2026-12-23

- **Epicycle Lab** (new, `apps/epicycle-lab/`): freehandfourier and DrawXY in one lab. Draw a curve or trace an image, rebuild it with epicycles, see the winding and the amplitudes, copy coordinates and coefficients. Undo and redo, SVG outlines as strokes, CSV, PNG and p5.js export, links and QR codes that hold the drawing, terms from the largest. Third mathematics bench in the landing room. Kit unchanged.
- **Epicycle Lab 1.1.1**: a hand tool that only moves the view; the brush no longer stays behind while the view moves; every tool explained in the info dialog.

## 1.0.0 · 2026-12-19

- **All 30 labs unified on Kit 1.0**:
  - Upgraded the remaining 15 existing kit labs (5 2D + 10 XR host pages, plus `corridor-lab-xr`) to the joined stage (`.stage.card.joined`), `kit/phone.css` + `initCompositions()`, and `markDefaults()`.
  - Migrated all 10 legacy 2D labs (`units-lab`, `metric-lab`, `carts-lab`, `orbit-lab`, `attractor-lab`, `quadrature`, `relative-motion-lab`, `detach-lab`, `motus1d-lab`, `crackler`) onto the shared kit and added unit test suites so **30/30 labs** have automated tests.
  - Removed pre-1.0 compatibility shims (`kit/legacy-fonts.css`, `kit/legacy-icons.js`, and the deprecated `.word > span.xr` CSS rule).
- **New Kit 1.0 modules** (precached in `labs-kit-<hash>`):
  - `kit/plot.js`: shared 2D Canvas plot helper (`computeBounds`, `exportCSV`, `prepCanvas`, `drawPlot`, `bindPlotScrub`) following DESIGN.md §10.
  - `kit/schema.js`: declarative control schema (`defaultState`, `isChanged`, `changedControls`, `encodeSchemaState`, `decodeSchemaState`, `toXRItems`, `renderControls`) with Essentials/More fold, changed-settings chips, and Basic/Full teacher lock.
  - `kit/kit.css`: clear Core / Lab layer structure, default neo-brutalist styling for `input[type="color"]`, and fixed `--font-mono` token in `.kit-xr-diag`.
- **Landing room & palette tooling**:
  - Added bespoke 3D apparatuses for `transform-lab-xr` and `derivative-lab` (`home/apparatus3d.js`, now 30/30 labs) and placed all 30 labs onto named benches (`home/benches.js`, adding the `xr-analysis` room).
  - Added `tools/apply-palettes.mjs` (`npm run palettes:apply`) and an interactive Palette Editor inside `demo.html` (live preview, WCAG contrast & hue-clash checks, 1-click `apps.json` snippet export).
- **Templates & verification**:
  - Updated `template/xr/`, `tools/build-single-file.mjs`, `template/single-file.html`, and `demo.html` (now powered by `kit/plot.js`).
  - Extended `tools/check-app.mjs` with Kit 1.0 checks (dual light/dark `theme-color`, joined stage, `phone.css` + `initCompositions`, coinedName wordmark exemption, no bare emoji in buttons).

## 0.9.10 · 2026-12-19

- USB-C WebUSB-ADB spectator reliability (`kit/xr/adb.js`, `kit/xr/spectator.js`, `kit/xr/app.js`, `kit/kit.js`, `kit/kit.css`):
  - Replaced unbuffered 24-byte/short bulk-IN reads in `AdbReverseWsHost` with a staging buffer that always reads multiples of `epIn.packetSize` (preventing xHCI USB `babble` drops), added USB RX/TX `stall` recovery via `clearHalt()`, checked `transferOut` statuses instead of swallowing failures, added handshake timeouts and stale-FIFO resync, fixed `A_OKAY`-after-`A_CLSE` and `WsOverStream` double-upgrade races, and guaranteed USB interface release/close when `connect()` fails mid-handshake.
  - Added RFC 6455 Ping/Pong keepalive and dead-client timeout on `AdbReverseWsHost` (transitions cleanly back to `waiting` while keeping the ADB reverse tunnel open), fixed the early-client `onClientOpen` vs `waiting` race in `XRSpectator`, and hardened Quest `XRSender` (ignore `document.hidden` while presenting in XR, connect timeout, backpressure stall watchdog, faster retry cap, and `ping`/`pong`).
  - Improved PWA vs browser device detection and multi-window handling in `XRApp`: re-probes permitted USB devices on `focus`, `visibilitychange`, QR open, and `+1.2 s` after USB `connect` (Quest ADB re-enumeration); releases the USB interface on `pagehide`; coordinates exclusive USB access across open tabs and installed PWA windows via `BroadcastChannel` (`yield`/`yielded`); tries silent reconnect first on **Follow headset**; surfaces unexpected drop reasons via `toast()`; and adds an opt-in `?debug=usb` diagnostic overlay (`xr.usbDiag()`).

## 0.9.9 · 2026-12-14

- QR dialog with USB-C pairing (`kit/kit.css`, `kit/kit.js`, `kit/xr/app.js`): when an action button is shown under the QR code, `.qrbox` now scales down (`min(380px, 46dvh, 72vw)`) so the "Connect the headset over USB-C" button fits inside the dialog without clipping or scrolling, and keeps its text label visible on narrow screens.
- `XRApp` (`kit/xr/app.js`) now registers the USB-C pairing action via `setQRAction()` so opening the QR code from **Settings → Show QR code** also shows the pairing button on desktop browsers with WebUSB, and re-probes `navigator.usb.getDevices()` after `startSpectate()` so **Follow headset** stays visible immediately after first pairing.

## 0.9.8 · 2026-12-14

- XR labs' "Follow headset" button (`kit/xr/app.js`) shows only while a headset is plugged in over USB-C (or is being followed), no longer on every desktop browser with WebUSB. The page lists the USB devices it was already allowed to use (`navigator.usb.getDevices()`), looks for an ADB interface, and checks again on every `connect` / `disconnect`. A page cannot see a headset it was never allowed to use, so the first pairing now starts in the "Open on a headset" dialog: under the QR code, "Connect the headset over USB-C" opens the WebUSB picker (shown only while no allowed headset is plugged in).
- `showQR(url, { action })` (`kit/kit.js`, `kit/kit.css`): an optional button, with a note, under the code. Existing calls are unchanged.

## 0.9.7 · 2026-12-14

- Phone compositions (`kit/phone.css`): the tab row and the pane wait unseen as long as the other blocks (8 s, as in 0.9.3), not 3 s. On a phone whose lab took longer than 3 s to be ready (an installed app starting behind its splash screen, where frames wait but CSS time runs), the tab row and the gear showed on their own, shadows and all, while the loading tiles were still up, and then vanished for the entrance.
- Home page: the opening cover is on from the first paint. It was turned on by `home/transition.js`, a module that runs only after the page has been painted, so the header, search and room picker showed for a moment, then vanished under the cover before the room dithered in. A small inline script right after the cover in `index.html` now puts it on (the paper of the lab just left, or the page's `--bg` in the saved theme) and `transition.js` takes it over; if the page's scripts never load, it lifts after 15 s.

## 0.9.6 · 2026-12-13

- Stickers pop in whenever they appear, the first time included (`kit/kit.css`, `kit/kit.js`). A sticker that had no box the frame before skipped its entrance and was just there: the first toast of a page (made and shown in the same frame: Pendulum's "Released at rest" at start-up), a canvas hint getting its text back (hidden while `:empty`: Pendulum's view switch, Collision, Impulse) and the preset stamp (no entrance at all). One `@starting-style` block at the end of `kit.css` now gives each its from-state, and their own transitions carry them in (toast and hint with the overshoot curve, the stamp slammed down from 1.8×); the hint still falls away on `.away`. The toast is also drawn once hidden before its first show, for browsers without `@starting-style`.
- DESIGN.md §6 (Feel: Stickers).

## 0.9.5 · 2026-12-13

- Loading tiles (`kit/kit.css`): they waited for the lab's scripts instead of showing while those ran. Their fade-in and their 8 s fallback fade-out were two animations on opacity, which Chrome cannot run on the compositor, so the tiles were left to the main thread: on a cached lab whose scripts keep it busy (Orbit Lab XR on a phone-class CPU: no frame at all for 1 s after the paper), they came up only when the lab was already ready, for an instant. Both fades are now one animation (`kit-load-life`, 8.2 s), so the tiles come up 0.35 s after the paper and hop through the whole start-up (checked frame by frame in headless Chrome with the CPU slowed 6×).

## 0.9.4 · 2026-12-13

- XR badge (`kit/kit.css`, every XR lab's `index.html`, `template/xr`): the XR mark is no longer a second, larger ink tag beside the lab badge but an accent cell joined to it, inside its frame: `<b class="lab">lab<i class="xr">xr</i></b>`. The window in the headset draws the same single badge (`kit/xr/window.js`). The old `<span class="xr">XR</span>` still renders as before until 1.0. DESIGN.md §2 (Wordmark).
- XR labs' stage ends level with the panel: the empty error note at the end of the stage column (`#xrnote`) took 24 px under the last card; `.stage > .note:empty` now takes no room (it shows again as soon as it has text).

## 0.9.3 · 2026-12-13

- Loading tiles (`kit/kit.css`, `kit/kit.js`): a lab that takes a moment to load (the XR labs and their 1 MB of three.js on a slow connection) no longer sits on bare paper with no sign of life. 0.35 s after the paper appears, three blank tiles of the wordmark (accent, second tile, ink) come up in the middle and hop one after the other; when the lab is ready they fade from wherever they are (mid-hop, or still coming up) during the 0.16 s on the bare paper, and the entrance follows unchanged. CSS only, on pseudo-elements of `html` and `body`, so they show with the paper before any script arrives and keep hopping (compositor-only) while scripts are parsed; no lab needs a change. Labs ready within 0.35 s, almost all of them on a normal connection, never show them.
- The safety net for a lab whose script fails now shows the page after 8 s instead of 3 s (the tiles say it is coming): on a slow first load the blocks no longer pop in unready at 3 s and then vanish for the entrance.
- `replayEntrance({ loading: ms })`: replays the entrance after a simulated wait, tiles included (`demo.html`, Effects: "With a slow load").
- DESIGN.md §6 (Feel: Loading).

## 0.9.2 · 2026-12-13

- Status bar in the dark theme (`kit/kit.js`, every kit lab's `index.html`, the templates, the home page): the light `<meta name="theme-color">` had no `media`, so it matched first even in the dark theme and installed apps kept a light status bar. Both tags now carry their `media`, and the kit sets both to the `--bg` in use in every mode (Auto included, and again when the system switches). New `kit.setChromeColor(hex)` (a page whose visible background is not `--bg`) and `kit.holdChromeColor(hex)` (hold the bar during a hand-over). Manifests of kit labs and the suite carry `color_scheme_dark` with the dark `--bg`, read where the browser supports it (splash screen, system bars).
- Phone compositions (`kit/kit.js`, `kit/phone.css`): the panel there has no box of its own (`display: contents`), so its tab row and pane were left out of the dither and showed, unmasked and still, for a moment before gliding in (Pendulum's tabs came first). The entrance now covers the children of such a block; they come in after the stage with the same curve and leave first with `kit-out`.
- Home page: the status bar wears the room's colour (and changes with the room at the swap); the cover into a lab and the reveal back hold the bar in the lab's paper and hand it over half way through the dither. The cover now uses each kit lab's real paper (`--bg` and `--bgline`, light and dark) from the generated `home/papers.js` (`tools/sync-kit.mjs`) instead of a formula, so the grid no longer changes colour when the lab takes over. The room slide is longer (0.3 s out, 0.5 s in) and its clock steps at most 1/30 s per frame and not at all in the frame that builds the next room, so the dither is visible and a slow frame never skips part of it. The Room view button sits on the right, above the rotate buttons.
- DESIGN.md §2 (theme-color) and §6 (opening and closing rules, on every device).
- Site icon: a new mark, the `labs` tiles 2 × 2 with pixel letters and the `l` swinging out on its thread, drawn by the new `tools/site-icon.mjs` and rendered with headless Chrome (`sips` lost the old icon's strokes). The maskable icon keeps the whole mark inside the safe circle, so Android's circle and squircle crops no longer cut it; the favicon is pixel-exact at 32 px. The suite manifest no longer lists `favicon.svg`, so installs always take the PNGs.

## 0.9.1 · 2026-12-13

- Keyboard focus (`kit/kit.css`): a 4 px outline in the new `--focus` token (electric blue `#0050ff` in light, yellow `#ffd60a` in dark) instead of the 3 px ink ring, which merged with the ink borders and hard shadows. On tabs the ring now sits inside the border: the open tab's fold (`clip-path`) used to cut it away entirely.
- Lab entrance and exit (`kit/kit.js`, `kit/kit.css`): no more full-screen cover hiding the panels' pop. Each block (header, stage, panel) now materialises out of the paper in a Bayer dither while it glides in, with its own CSS delay and length (read from `kit-in`): the dither travels the way the block moves (up through the stage and panel, down through the header), with a wide fade zone (0.75 of the block's height, 160–560 px, smoothstep density). It is a CSS mask per block (a 32 px wide ramp, one PNG per block size, solid part bleeding 24 px so hard shadows are not cut), removed once the block is in; 60 fps at 1280 × 800. The ramp moves only by whole Bayer tiles (32 px), so the pattern stays anchored to the block and each pixel switches once, with no shimmer on small things like the wordmark and the header icons. Leaving plays it backwards in step with `kit-out`: last block first, each dithering away from its far side as it sinks. `html.kit-dither` pre-promotes the blocks meanwhile; `.kit-cover` is gone.
- `toast()` waits while a lab is coming in: a toast asked for during the entrance (Pendulum Lab's "Released at rest" at start-up) is held and shown once the blocks are in place (the last one asked for wins; after 4 s anyway if the entrance never ends). Pages without the kit layout are unaffected.

## 0.9.0 · 2026-12-13

- New `kit/hand/`: hand tracking with the webcam, shared by any lab that sets `"hands": true` in `apps.json` (DESIGN.md §20). It contains `HandTracker` (`tracker.js`), the pose features (`pose.js`), the filters (`filters.js`), the interface pieces (`ui.js`), the detector (`detect.js`) and its module worker (`worker.js`), plus MediaPipe tasks-vision 0.10.14 and the float16 hand model vendored in `kit/hand/vendor/` (about 17 MB, downloaded only when the camera starts and not precached). Not imported by `kit.js`: labs without hands are unchanged.
- `kit/kit.js`: `kit.hand.*` strings (it and en) and the `hand` and `rec` icons. `kit/kit.css`: `.kit-cam`, the small mirrored camera preview in a corner of the stage.
- `tools/sync-kit.mjs`: labs with `hands` precache `kit/hand/*.js` (also listed in the shared kit cache). New `tools/hand-vendor.mjs` updates the vendored files and their sizes. New `tools/hand-smoke.mjs` runs a headless smoke test with a fake camera. New `tests/kit-hand.test.mjs`.
- New lab: Derivative Lab (`apps/derivative-lab/`), the first lab built on `kit/hand`.

## 0.8.1 · 2026-12-13

- **Site-wide deploy cache busting & Service Worker hardening**:
  - Added `tools/stamp-site.mjs` and wired it into `.github/workflows/pages.yml` so every deployed HTML, CSS, ES module (including static, side-effect, and dynamic imports), and `apps.json` across the landing page, shared `kit/`, and all 28 labs is stamped with `?v=<sha>` (with `kit/three.min.js` stamped by its own content hash so it stays cached across unrelated deploys), preventing mixed-version HTTP cache failures on GitHub Pages (`max-age=600`).
  - Passed `{ updateViaCache: "none" }` on every Service Worker registration (`kit/kit.js` and all 10 legacy labs) plus foreground update rechecks after 5 min in `kit/kit.js`, and added `cache: "no-cache"` on `home/transition.js`'s pre-navigation warmup fetch.
  - Hardened `kit/sw.template.js` and `kit/sw-root.template.js`: pass through `opaqueredirect` responses untouched (so `/<slug>` → `/<slug>/` redirects are never hijacked), strip `.redirected` before caching precached entries, and split network timeouts (`3.5 s` navigations / `8 s` subresources) so large files like `three.min.js` are not aborted mid-download on slower links.
- **GPU-composited directional lab dither transition synced with panel entrance (`kit/kit.js`, `kit/kit.css`)**:
  - Replaced the flat repeating 32×32 SVG mask in `.kit-cover` with a cached 32×256 px 64-level 8×8 Bayer PNG fringe (4 px crisp cells) above a `100vh` solid fill, animated purely on the GPU compositor via Web Animations API `translate3d` (`0 ms/frame` main-thread work, opacity-only grid fade, pre-promoted GPU layers during the `160 ms` paint settle) to eliminate first-load stutter.
  - Entering a lab (and returning from bfcache) sweeps **top → bottom** (`680 ms`) while the header, stage, and panel glide smoothly into place (`0.72 s` expo-out, `16 px` lift, no bounce lurch, tight `40 / 80 / 120 ms` desktop stagger and `190 ms` portrait stack stagger); leaving to the home page glides blocks **bottom → top** as the Bayer curtain sweeps up from the bottom (`500 ms`). Exported `replayEntrance()` for `demo.html`.

## 0.8.0 · 2026-12-13

- **100% offline across all 28 labs & root Labs suite PWA**:
  - Deduplicated 12 identical copies of `three.min.js` (6.6 MB → 603 kB) into `kit/three.min.js` and unified duplicate `Space Mono` fonts across legacy labs into `kit/fonts/`.
  - Removed all remaining external CDN dependencies from the 6 legacy labs (`attractor-lab`, `crackler`, `detach-lab`, `orbit-lab`, `quadrature`, `relative-motion-lab`): local `kit/legacy-fonts.css`, crisp inline SVG `kit/legacy-icons.js` replacing Google Material Symbols, and a compact ~3 kB local TeX → native MathML renderer (`apps/detach-lab/js/tex.js`) replacing 1.2 MB MathJax CDN.
  - Hardened `kit/sw.template.js` with shared origin-wide `labs-kit-<hash>` cache, atomic precaching, 2.5 s network timeout for captive portals/lie-fi, non-2xx cache fallback, and scoped cache lookup (eliminating cross-lab kit cache collisions).
  - Added root suite PWA (`/manifest.webmanifest`, `/sw.js` from `kit/sw-root.template.js`, `/offline-manifest.json`, root PNG icons) with two-tier caching (instant landing page precache + incremental background lab sync sharing the exact `<slug>-<hash>` caches with singular lab PWAs) and an offline readiness control in the landing page settings menu.
  - Extended `tools/sync-kit.mjs` to generate manifests and service workers for all 28 labs + root (plus `--check` for CI) and added offline/PWA verification tests (`tests/offline-pwa.test.mjs`).
- **RAM, CPU, GPU & battery optimizations**:
  - `home/main.js`: true 0 Hz rAF pause when `document.hidden` or settled under `prefers-reduced-motion`, adaptive 30 fps idle / 60 fps active diorama pacing, and tighter LRU `roomCache` bounds (2 rooms on mobile/≤ 4 GB RAM, 3 on desktop) without eager mobile WebGL pre-building.
  - `pendulum-lab`, `collision-lab`, and high-DPR 2D labs: paused rAF redraws when hidden or settled and capped `devicePixelRatio` at 2.

## 0.7.0 · 2026-12-13

- `kit/xr/adb.js`: zero-dependency WebUSB ADB host + RFC 6455 WebSocket server over an ADB reverse tunnel (`tcp:8765 → localabstract:labs-xr`), with persistent RSA-2048 ADB auth (`CRT`-accelerated `BigInt`) and zero-copy WebSocket frame unmasking. Loaded lazily on the PC only when clicking "Follow headset" (zero RAM/CPU/parse overhead on the Quest).
- `kit/xr/spectator.js`: low-overhead binary pose codec (`encodePose`/`decodePose`, zero per-frame allocations, `int16`-quantized 0.5 mm hand joints omitted when using controllers, 156–476 B/frame), adaptive Quest `XRSender` (30 Hz while moving, 2 Hz heartbeat while still, WebSocket backpressure guard, dirty-checked state sync, auto-backoff reconnect), and PC `XRSpectator` with 1st-person (smoothed POV) and 3rd-person (free orbit with low-draw-call visor/frustum + instanced hands + controller rays + floating `XRWindow`) views plus automatic lab-switch following (`?spectate=1`).
- `kit/xr/app.js`, `kit/kit.js`, `kit/kit.css`: integrated `xr.frameSync(now, dt, frameN)`, automatic "Follow headset" (`Segui visore`) toolbar button on WebUSB desktop browsers, floating 1st/3rd-person spectator bar (Italian and English strings `kit.xr.*`, `usb` icon), and automatic sender lifecycle on XR session start/end.
- All eleven XR labs (`attractor-lab-xr`, `composition-lab-xr`, `condition-lab-xr`, `corridor-lab-xr`, `dynagraph-xr`, `force-lab-xr`, `fourier-lab-xr`, `frame-lab-xr`, `orbit-lab-xr`, `parameter-lab-xr`, `surface-lab-xr`) and `template/xr` wired with `sync` hooks and `xr.frameSync()`. Unit tests in `tests/kit-xr-spectator.test.mjs`.

## 0.6.5 · 2026-12-13

- `kit/kit.js`: the info dialog leaves out the "more" link when a page passes an empty `landing` (the landing page itself, which would otherwise link to matephis.com from its own About).
- `kit/kit.js`, `kit/kit.css`: the entrance gets a dither cover (`.kit-cover`): the page's own paper over the lab dissolves in the landing's 8×8 Bayer order as the blocks rise; the entrance is a little slower (0.66 s rise, 100 ms between blocks) and starts after 0.16 s on the paper, so the lab's plots paint first; the dither (0.52 s) is over before the blocks finish rising, so their pop stays in view. The entrance plays again when the browser restores a lab from its cache (Back or Forward), with the paper laid over the lab as it goes into the cache so it never flashes the old view. Leaving by the home button or the menu's All labs plays the entrance in reverse (`html.kit-leave`: the blocks drop out, last first, as the cover closes), hands the lab's paper to the home page (`sessionStorage` `kit.leave`) and, when the home page is the previous history entry, goes back to it so it returns from the browser's cache with no start-up wait; the listener runs in the capture phase, since the settings menu stops its clicks (the menu's All labs had no transition at all). None of it under reduced motion, nor on a page without the kit layout.
- Landing page (not kit): bench names as a section rule like the kit's More line (no box, no shadow, unlike the apparatus pins), no bench numbers (only rooms are numbered); the `labs` wordmark as a Newton's cradle carrying each lab's colours (`home/wordmark.js`, the landing exception in DESIGN.md §2); scene pins snapped to whole pixels, so their hard shadow no longer shows a hairline seam; stations for Debt Lab (cobweb board and coin stack), Condition Lab XR (renormalising cube), Corridor Lab XR (ε band and δ corridor) and Frame Lab XR (turning frame over a fixed ellipse) in place of the generic console; the room-view button as a kit button with an icon; one clear button in the search field (the browser's own is hidden); the settings' pixel scale shown as 1×, 1.3×, 0.8×; the About text no longer repeats the kit's privacy line; Bayer-dither transition into and back from the labs (`home/transition.js`); the page opens on one flat colour (the cover is drawn in the saved theme) and dithers evenly into the room over 0.76 s, and the wordmark swings once that is done; coming back from a lab's home link, the lab's paper retreats into the apparatus it was opened from.

## 0.6.4 · 2026-12-12

- `kit/kit.css`: shared `.word .xr` badge and `body.inxr` page hiding moved into the kit instead of copied into every XR lab's `app.css` and `template/xr`.
- `tools/sync-kit.mjs`: `manifest.webmanifest` now resolves `sharesPaletteWith`, fixing Attractor Lab XR (`#E39BE6`) and Orbit Lab XR (`#6554D4`) manifests that previously fell back to `#ffffff`.
- `tools/check-app.mjs`: now runs the kit CSS, header and component conformance checks on XR labs too (previously skipped with `!xr`).
- Design unification cleanup across kit labs, `demo.html`, `template/`, and `apps.json`: synced `apps.json` `kitVersion` and fixed duplicate port `8122`; rebuilt `template/single-file.html` to 0.6.4 and switched `template/` + `demo.html` to `initTabs()`; updated `demo.html` to the louder dark theme and light/dark palette boards; removed `.primary` from Surface XR's VR button; unified `headsetBtn` to `kit.xr.headset` across all kit XR labs; replaced Force XR's custom `.x-toast` with kit `toast()` and cleaned up leftover `x-` prototype classes in Force XR and Fourier XR; added `aria-selected` on Pendulum Lab and Impulse Lab tabs.
- `tests/kit.test.mjs`: added checks for `VERSION` / `KIT_VERSION` / `apps.json` parity, unique slugs and ports, manifest palette resolution, and `kit/` import isolation.

## 0.6.3 · 2026-12-12

- Closed tabs readable on every palette: a 25 % veil of the card over the page colour and the words at 65 % ink (were 55 % ink straight on the page colour, 2:1 on Orbit Lab's indigo). At least 3:1 on every lab in both themes, and still clearly behind the open tab. The same in the XR window's tabs (`kit/xr/window.js`).

## 0.6.2 · 2026-12-12

- Tabs never lose their icons. Before, on screens up to 540 px the tabs dropped their icons and kept their labels. Now, at any width, a tab row that fits shows icon and label, and one that does not fit shows icons only, with the open tab labelled (`.tight`, which was set by `kit.js` before too but only took effect up to 540 px).

## 0.6.1 · 2026-12-11

- `initTabs()` in `kit.js`: wires a panel's folder tabs (click, arrow keys, Home/End, `aria-selected`, one pane shown). Attractor's page already had tabs; now Composition, Dynagraph, Parameter, Fourier, Force and `template/xr` do too, with the same tabs as their headset window (Force: Tracks and Options; Dynagraph: Functions, Traces, Axes).
- `kit/xr/window.js`: a hand dragging on a window plot (Parameter's discussion bar, Fourier's spectrum) lets go when the finger goes 4 cm through the window or 4 cm off the plot; before, it stayed dragging and the window ignored that hand until a pinch. Unverified on the Quest.

## 0.6.0 · 2026-12-11

- `kit/xr/app.js`: `XRApp`, the shell every XR lab runs in. Hands and controllers read into one source each, rays, pulses, the head pose, the page's AR / VR / "Open on a headset" buttons, the session, the palm menu, placement in front of the viewer and one input frame in a fixed order (menu, window, grabbing the window or the stage, the lab's objects). Labs give hooks (`place`, `start`, `end`, `grab`, `move`, `release`, `near`, `after`); about 200 lines of copied plumbing gone from each of the six kit XR labs. Force XR passes its own sources and input frame and takes the page, the session and the menu.
- The lab switcher: the menu's Labs opens a card with every XR lab (from `apps.json`, generated by `sync-kit` into `kit/xr/labs.js`) in its own colours, and All labs. Choosing one ends the session and opens that lab with `?xr=ar|vr`, where one big Enter AR / Enter VR button takes you back in (a browser starts XR only after a tap). Labs no longer needs a hold; Exit still does.
- `kit/xr/draw.js`: `XRDraw`, thick lines, labels, arrows, dots and axes coloured by palette role, for new XR labs.
- `template/xr`: a new XR lab on the shell (stage, axis, grabbable ball, window with a slider, menu); `node tools/new-app.mjs` uses it for `"kind": "xr"`.
- The same in every XR lab: the window opens 0.72 m to the left, turned towards the viewer (Attractor, Fourier and Parameter had it in front, below the eyes); the page buttons read Enter AR / Enter VR / Exit XR (kit strings). All unverified on the Quest.

## 0.5.0 · 2026-12-11

- `kit/xr/menu.js`: the palm menu and one button map for every XR lab (`XRMenu`, with `PalmGate`, `HoldButton`, `StickMap`). A 22 cm card: the lab's focal action, Reset (Undo for 5 s where the lab can undo it), Window, Recentre, Labs and Exit (held 0.6 s, a frame fills round the button). It opens with the left palm turned up towards the eyes for 0.3 s (following the palm) or by holding B/Y (above the controller, where it stays); it closes when the palm turns away or the hand is lost, on a pinch, after an action, on ✕ or on B/Y, and does not reopen until the palm has turned away (Force's old palm card could stay stuck open). Controllers: A/X the focal action, B/Y tap Reset or Undo, stick ↕ the main parameter, ↔ the previous or next example. Strings `kit.xr.*` in Italian and English.
- Dark theme, louder: in 18 labs the dark page is now the brand colour, deep and saturated, in the hue of the lab's dark cards (DESIGN.md §2, Palette), with ink at least 7:1 and muted text 4.5:1 on it; cards and stages unchanged. Dynagraph XR gets its own green cards and stage (it had Composition XR's grey). Attractor 2D, Detach, Metric, Orbit, Orbit XR and Units still use older colours in their CSS and get theirs when they move to the kit. In the headset the windows' closed tabs follow the new page colour.
- `kit/xr/window.js`: with `hide: true`, a 4 cm ✕ right of the grab bar hides the window (by ray or fingertip); the menu's Window brings it back.
- All six kit XR labs use the menu. Attractor: Play, Clear, presets on the stick. Fourier: Sweep, Reset with Undo, f and signal presets on the stick. Parameter: Sweep, Reset with Undo, k and examples. Composition: Sweep, Clear, x₀ and examples. Dynagraph: Sweep, Clear, x. Force: Tracks is the focal button and B/Y retries; A/X and the stick stay Force's (zones, tracks); its palm card and its B/Y → Options are gone. In Composition and Dynagraph the stick's main value moved from ↔ to ↕. All unverified on the Quest.

## 0.4.0 · 2026-12-10

- `kit/xr/`, the shared XR code (DESIGN.md §17), opt-in for XR labs: `grab.js` (the grab controller every XR lab copied, now without allocations per frame; same behaviour, checked frame by frame against the old copy), `hands.js` (hand joints as one `InstancedMesh` per hand: 1 draw call instead of 25), `renderer.js` (renderer flags and fixed foveation). `sync-kit` precaches `kit/xr/` for labs with `"kind": "xr"`. Tests in `tests/kit-xr.test.mjs`.
- `kit/xr/window.js`: the floating window of Attractor Lab XR, made shared (`XRWindow`; grid helpers `at`, `half`, `seg`): header, kit tabs, 4-column body, footer, grab bar, raised slider caps and value sticker, presses by ray, fingertip and pinch with the kit sounds. `kit/xr/slider.js` is Attractor's `xrslider.js` moved into the kit. A hand pinch on the header now grabs the window (before, only a controller could). Tested in Node (layout, hit-testing, presses, slider guard, grab bar).
- Attractor Lab XR is the first lab on `kit/xr/`: grab, hands, renderer and its window (pixel-identical to before in every tab, both methods and both palettes; the same simulated presses give the same state). Its own `grab.js` and `xrslider.js` are gone.
- `kit/xr/window.js` also takes areas the lab draws (plots; with `onTouch` they are pressed and dragged by fingertip or ray), swatch buttons (`color`) and 4 tabs across the window; the header value never runs over the wordmark.
- Fourier, Parameter, Composition and Dynagraph XR are on `kit/xr/` too: their own panels became the kit window with tabs from their own content (Fourier: Spectrum, Signal, Input, View; Parameter: Slice, Discussion, Relations; Composition: Functions, Levels, More; Dynagraph: Functions, Traces, Axes, More), every press with the kit sound, the window grabbed by its header or bar like Attractor's. Force XR uses grab, hands and renderer; its panels stay its own for now. No XR lab keeps a copy of `grab.js` except Orbit and Surface (not on the kit yet).
- Force XR is on the kit window too: in the headset its HUD, options panel and controller gallery became one window (Track, Tracks with the 3D preview above it, Options, More; Retry is the accent button on every tab), opened on Options by holding B/Y and on Tracks by pushing the stick up. The palm card and the zone menu stay where they are; the HUD canvas still serves the page.

## 0.3.1 · 2026-12-09

- More room between sections: a group title (`h3.grp`) has 28 px above it and 10 px below (was 18 and 8), and More keeps the same 28 px break. A title close to the top (2 px) only at the very top of a pane or card: a box further down that starts with a title (a section shown for one method) keeps the break, so Series and Sequence no longer patch it. The labs that are not on the kit yet (Attractor, Detach, Orbit, Crackler) use the same spacing in their own styles.
- Sliders: the default arrow stands on the groove pointing down at it, in front of the ruler (it was under the ruler, behind the ticks), and sinks into the groove wherever the cap would touch it. The value sticker slides inwards at either end, its point still on the cap, so it never pokes out of the slider and no sideways scrollbar appears.
- Attractor Lab XR: the 3D maps are a row of tiles (colour and number, the one being edited filled with ink, a dashed + adds one), the map's rotations, weight and mirror fold under More, Delete sits next to the map's title; joined stage and phone compositions; AR and VR show only where the browser offers them, otherwise one "Open on a headset" button shows the page's QR code; Play, Step and Clear lead the toolbar as in Pendulum (Play the accent button), AR, VR or the QR button at its end. In the headset the panel is the tabbed window tried in the mockups: wordmark and live dimension, icon tabs Maps / Build / View (the open one folded and joined to the page, as in 2D), Play / Step / Clear on every tab with Play the one accent button, map tiles, a status footer and an ink grab bar; its kit sliders have a raised cap standing 1.2 cm off the panel (it presses down when held) and a floating value sticker; every press on the panel sounds as in 2D (tap, on / off, a page turn for tabs) with a matching controller pulse.

## 0.3.0 · 2026-12-09

- Release: `demo.html` shows every 0.3 piece (joined stage, quick chips, slider defaults, preset stamp, phone compositions, and an Effects tab to try each toast kind, each sound and the entrance); `template/` starts new labs on the joined stage with phone compositions and slider defaults; `tools/build-single-file.mjs` inlines `phone.css` and `phone.js` when a lab links them; DESIGN.md reorganised (Feel, Sounds and haptics, the settings menu's rows, the component table brought up to date) and MIGRATION.md has the steps for adopting 0.3.
- The entrance waits only on pages with a kit layout (a header followed by `.layout`), so a page that borrows `kit.css` without `initKit()` (the landing page) shows at once; it waits for the kit's own fonts by name.
- Pendulum: the names on the canvas arrows (T push, spring→A, ∥ rope, F centrifugal, ball→rope…) follow the language.

- `kit/phone.js` and `kit/phone.css`, opt-in: phone portrait compositions Watch, Work and Edit (DESIGN.md §4). `initCompositions({ rest, split, monitor })` after `initKit()` (`split`: one stage share for every tab, so the panel keeps its height when switching tabs); the toolbar becomes the dock, tabs open the panel and the open tab closes it, the full-screen button ⤢/⤡ at the end of the tab row (or a text field) moves to Edit with the stage as a live monitor, Back steps down, a first visit shows the panel once. Every rule needs `html.kit-comp`, so labs that do not opt in are unchanged. Both files are precached by `sync-kit`.
- Joined stage in `kit.css`: `.stage.card.joined` holds toolbar, canvas and chips in one card, divided by lines. With compositions, phones in portrait hide the app bar: the gear ends the tab row, the menu shows the wordmark and an About item (`kit.js`), and the play controls sit under the canvas.
- Narrow screens (≤ 540 px): every tab keeps its label and drops its icon, so the tab row keeps its shape; if the labels do not fit, `.tabs.tight` brings back icons with only the open tab labelled.
- Chips (`.lg`): off is a dashed edge and a faint swatch, no longer a faded chip, so off reads differently from unavailable (`[disabled]`, faded).
- Slide rows (`.slide`, `slide(el)` in `kit.js`): one row of chips that slides, with a fade at the edge that has more; used by the quick toggles (Pendulum, Impulse) and the presets, which are now chips like `.lg`.
- Scrollbars in the kit's style for every lab (from Impulse Lab): accent thumb framed in ink; slide rows have none and slide with the mouse wheel too.
- Short landscape: the info and settings copy goes into the toolbar when a lab has no tab row; on narrow screens only buttons with an icon drop their label.
- Touch: no tap highlight (`-webkit-tap-highlight-color: transparent`); tabs, chips, segments, menu items, More and switches get a pressed shade on touch screens, and `:focus-visible` keeps the keyboard ring.
- Phones in portrait: the settings sheet has a scrim behind it; in Watch the closed tabs form a row of their own, with no line under them.
- Sounds (`sound(name)`, `soundOn()`, `setSound()` in `kit.js`), chiptune rather than chime: a noise clack for presses, square-wave blips on/off for switches and chips, open/close for the phone panel, `done` for labs; a Sounds row in the settings menu, one setting for every lab, on by default at a measured quiet level (peaks 22 to 27 dB under full scale, about 20 dB under music; no volume slider, the device's volume is the volume); on iOS they follow the silent switch.
- Haptics on phones (`haptic(name)`, `hapticOn()`, `setHaptic()`, `canHaptic()`): a short buzz for switches, chips, segments, dropdown picks, slider ticks (at most one per 40 ms) and slider ends; `navigator.vibrate` on Android, a hidden native switch on iPhones (iOS 18+). A Vibration row in the settings menu, on by default, shown only where the device can buzz.
- Unavailable here (`.tg.na`, `.lg.na`): faded but still switchable, instead of a hint saying where it applies. The phone monitor shows the shrink icon instead of a text label.
- Fun, in the neo-brutalist spirit: toasts are crooked yellow stickers that pop in; switch knobs snap past and back; segments and presets press in; a chip that is on stands up with a hard shadow; stickers have shaped contours (the toast is an equipment label whose ink block says the kind of message: `i`, `✓`, or hazard stripes for a warning; the canvas hint a note with a folded corner). No hover-only effects. Nothing moves with reduced motion.
- Sounds also for dropdowns (a clack to open, a pick to choose) and sliders (a tick per twentieth of the range, pitched by the value, a clunk at the ends); `sound(name, arg)`.
- Display face: Unbounded Black (bundled, OFL) for group titles (14 px), dialog headings and stickers (`--font-display`, `.kit-display`); Space Mono stays the font of everything else.
- `toast(msg, ms, kind)`: kind `info` (default, `i`), `ok` (`✓`), `warn` (`!`, a limit or a refusal) or `error` (hazard stripes, something failed); `ms` may also be `{ ms, kind, title }`, and a title (a preset's name) goes on its own line in the display face with the text below in Space Mono. Old calls keep working.
- One press for everything raised (`.btn`, `.icon-btn`, dropdowns, the phone's full-screen button): it sinks by the depth of its own shadow (`--lift`), so the small 2 px buttons no longer jump 3 px, and a dropdown's chevron sinks with it. The ⚙ no longer stays pressed while its menu is open.
- `--stage-pad`: the side inset of a stage's rows (10 px, 6 px on phones and short landscape); the toolbar uses it, and a lab's own row under the stage (a chip row) should too, so the first chip lines up with the first button. Pendulum and Impulse do.
- The way back to all the labs: an icon by Info in the header on wide screens (`.kit-home`, a link to `landing` in the same tab), an "All labs" item in the settings menu wherever that icon is not on screen (phones, short landscape).
- Toasts land where the eye is: on a wide screen at the top of the stage's canvas, over an element with `{ at: el }` (the panel, for something done there), or at the top of the window with `{ at: "page" }` (installed, updated, QR). Phone compositions keep the top of the screen.
- The canvas hint falls away when the lab adds `.away` (once its gesture has been used). Pendulum: after the first throw; the Ball frame has no hint, its toast says it.
- Sliders show an open hand (`grab`), a closed one while held (`grabbing`).
- The open tab no longer sinks 2 px below the others (its `min-height` kept it from growing into the panel's edge): it is 2 px taller, top in line, and its top corner is folded down, a dog-ear like the hint's, marking the page you are on. Not in the phone's Watch, where no tab is open.
- An entrance instead of pop-in: until the lab is ready (fonts loaded, and two frames after `initKit()` so the lab's own start-up has run) the header and the blocks of `.layout` wait unseen; then `html.kit-ready` / `html.kit-enter` bring them in one after the other (header, stage, panel, 75 ms apart; on phones with compositions, where the panel has no box, its tab row and pane), rising 18 px onto their places with a slight overshoot. Only opacity and `translate` move, so layout and the lab's measurements are final while they wait. If the script fails they show after 3 s anyway; with reduced motion they only fade.
- Closed tabs are the pages behind: their words fade to 55 % and the border stays ink, instead of the whole tab at 85 % opacity, so the open one stands out.
- Paper sounds for tabs: `page` (a rustle rising through three noise grains) when a tab opens or switches, `pageShut` (falling, then a soft pat) when the phone's open tab is tapped to close the panel; the full-screen button and Back keep `open`/`close`. Noise grains may sweep their band (`f2`), and these two keep their highs (low-pass at 9 kHz). Levelled to the other sounds by measurement.
- Sliders: a 10 px groove framed in ink and filled with the accent up to the value, a fat 16 × 28 cap with a grip line, a ruler of 20 ticks (a long one every quarter) on the exact positions of the cap, an arrow at the default (`data-default`, or `markDefaults()` once the lab has set its starting values) that sinks away while the cap stands on it and pops back when it leaves, and, while it is dragged (finger, pen or mouse), the value as a sticker above the cap while the label's value steps back. In dark the cap's shadow is the panel's colour, a gap cut out of the groove (a light shadow glowed, a dark one looked black). `sliders(root)` wires sliders added later; values set in code move the fill too.
- Presets: the one in use wears a spiky stamp with a tick (`.presets .btn.stamped`, set by the lab) until a setting changes.
- Setup panel components in `kit.css`: `.presets`, `.changed > .chg`, `.more` (DESIGN.md §6, shown in `demo.html`).
- Pilot: Pendulum Lab, whose Setup now has presets (Simple, Damped, Resonance, Kapitza, Two pendulums), the essentials, changed chips and More, whose stage is joined, whose phone dock cycles the four speeds with one button and whose Graphs page shows the graph first (a header row, the colours and the count of the chosen quantities, folds the chooser on every screen size), whose presets play a short fanfare, whose Lab/Ball switch keeps its words on phones, whose Show switches fade when they do not apply to the view (no more "Lab view" hints), whose Setup hides a switch's settings while it is off and drops the notes the presets and the canvas hint already say, whose frames inside the cards are 1.5 px and whose quick chips fade at the edge that has more.

## 0.2.0 · 2026-11-18

- `kit/qr.js`: QR codes with no dependencies (byte mode UTF-8, level M or L, versions 1–13, automatic mask), `qrMatrix(text)` and `qrSVG(text, opts)`. Checked against the Reed–Solomon example of the standard and decoded with a real reader for every version range and mask. New tool `tools/qr.mjs <url> [out.svg]` for worksheets.
- `showQR(url = location.href)` in `kit.js`: a dialog with the QR code of the page, black on white in both themes and large enough to project; icon `qr`, strings `kit.qr`, `kit.qrNote`, `kit.qrFail`. Apps add `{ icon: "qr", label: "kit.qr", onClick: () => showQR() }` next to their share item (Collision Lab and `demo.html` do). `qr.js` is loaded on first use and precached by `sync-kit` for offline use; in a single-file build it is not available and the item shows a toast.

## Unreleased · 2026-11-09

- One repository for all the labs (`Bradwave/labs`): the kit lives at `kit/` and every lab loads it from `../kit/` instead of holding a copy; `sync-kit` now writes only the manifest and the service worker (whose precache list and cache name include the shared kit files), plus a frozen copy for labs that pin one (`kitCopy`).
- New tools: `test-all` (kit and lab tests, conformance check; used by CI), `screenshot` (headless Chrome over the DevTools protocol), `readme` (gallery from apps.json).
- `apps.json`: test command per lab. Info dialog's "More labs" link points to the labs home page (`../`).
- GitHub Actions: test, then deploy to Pages.

## 0.1.0 · 2026-11-07 (draft)

Impulse Lab (2026-11-09): icons pencil, drop, ball, impact, image.

Pilot on Pendulum Lab (2026-11-08): new icons (copy, waves, up, launch, axes, target, layers, help), 18 px icons in segmented controls, tabs and chips, steppers keep the decimals the user typed; proposed palettes approved.

First version, extracted from Crackler, Pendulum Lab, Quadrature and Motus 1D Lab.

- DESIGN.md: identity, tokens (shared physics colours), layout and breakpoints, header with info and settings, components, language, theme, math notation, plots, diagrams, animation, accessibility, storage, PWA, repository, XR apps, prototyping workflow, release checklist.
- kit.css: base, physics tokens, header and app bar, layout, buttons, segmented, styled select (with `appearance: base-select` where supported), switch, checkbox and radio, slider, number input with stepper, chips, tabs, menu, dialog, table, toast; phone portrait, short landscape, narrow and touch rules.
- kit.js: `initKit`, Italian/English strings and `t()`, theme auto/light/dark, settings menu (bottom sheet on phones), info dialog, slider guard for touch, `parseNum`/`fmtNum`/`fmtSci`/`niceTicks`, number steppers, toast, `store` with the slug prefix, `readColors`, service worker registration and install prompt, inline SVG icons.
- mathtext.js from Crackler.
- Space Mono bundled.
- Tools: check-app, check-palettes, sync-kit, new-app, make-icons, build-single-file.
- apps.json with the 14 labs; proposed palettes for the 7 clashing apps.
- template/ and template/single-file.html; demo.html.
