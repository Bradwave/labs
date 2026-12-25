# Roadmap

Where the labs project stands and what comes next. Updated 2026-12-19 (Kit `1.0.0`). ✅ = done.

## Completed (Kit 1.0.0) ✅

- ✅ **Design standard & Kit 1.0.0 (`kit/`, `docs/DESIGN.md`)**: unified look, Italian/English i18n, light/dark themes, joined stage + phone compositions (`kit/phone.js`), sounds/haptics, offline QR, hand tracking (`kit/hand/`), shared 2D plots (`kit/plot.js`), declarative control schemas (`kit/schema.js`), and pre-1.0 compatibility shims removed.
- ✅ **All 30 labs unified (18 2D + 12 XR)**: every lab in `apps.json` is on Kit `1.0.0`, passes `node tools/check-app.mjs --all` with 0 failures and 0 warnings, and has its own automated test suite executed by `node tools/test-all.mjs`.
- ✅ **3D landing room (`home/`)**: bespoke 3D apparatus for all 30/30 labs across 5 themed rooms (`mechanics`, `waves-cosmos`, `math`, `xr`, `xr-analysis`), zero spillover into *New arrivals*, root + per-lab offline PWAs with shared `labs-kit-<hash>` cache.
- ✅ **USB-C WebUSB-ADB spectator link hardened (`kit/xr/adb.js`, `spectator.js`, `app.js`)**: packet-aligned bulk-IN reads, USB stall recovery, RFC 6455 Ping/Pong keepalive, multi-window/PWA `BroadcastChannel` yield, silent-first reconnect, and `?debug=usb` diagnostics.
- ✅ **Palette workflow (`demo.html`, `tools/apply-palettes.mjs`)**: interactive Palette Editor in `demo.html` (live preview, contrast & hue-clash checks, 1-click JSON export) + `npm run palettes:apply` to propagate changes from `apps.json` across CSS, HTML, manifests, and service workers.

## Older apps, ported as boxes (Kit 1.3.0)

| Older repository | Now |
|---|---|
| DiophEq | Lattice Lab |
| KleinInt | Klein Lab |
| parabolawhat | Parabola Lab (freely remade) |
| trigonopoly | Harmonic Lab |
| complexp | Euler Lab |
| juliaset | Julia Lab |
| chaosgame | Chaos Lab |
| dynagraph (2D) | Dynagraph |
| peanocurve | Peano Lab (extended to other space-filling curves) |
| fourier3d, timefreq, ftfilter, gabor | Signal Lab |
| turingpattern (1D and 2D) | Turing Lab |
| PianoFreq | Tuning Lab |
| MuseFraction (idea only) | Microtone Lab |
| motus2d, movplots | Motus 2D Lab |
| efield | Field Lab |
| emwave | Wave Lab |
| reactiontime | Reaction Lab |

Left out on purpose: inertia, drawingfourier (Epicycle Lab does it), spaziotempo; motus was already Motus 1D Lab.

## Next

1. **Meta Quest 3 hardware testing**
   - Test the hardened USB-C spectator link on a real Quest 3 (Chrome browser vs installed PWA, unplug/replug, sleep/wake, multi-tab yield) using `?debug=usb` if anything drops.
   - Verify the 12 XR labs' immersive scenes, palm menu, and spectator sync on hardware.
2. **Corridor Lab XR deepening (`apps/corridor-lab-xr/`)**
   - Dedicated sessions to expand the mathematical pedagogy, 3D strategy-wedge interactions, and classroom presets for ε–δ limits.
3. **Refresh screenshots & palette tuning**
   - Run `node tools/screenshot.mjs units-lab metric-lab carts-lab orbit-lab attractor-lab quadrature relative-motion-lab detach-lab motus1d-lab crackler` locally (headless Chrome) to update the 10 newly migrated labs' `docs/screenshot.png` thumbnails.
   - Tune any desired lab palettes in `demo.html`, paste into `apps.json`, and run `npm run palettes:apply`.
4. **Old domain redirects & repo cleanup**
   - Redirect legacy standalone domains (`pendulum-lab.matephis.com`, `crackler.matephis.com`, `quadrature.matephis.com`, `attracthm.matephis.com`, `bradwave.github.io/carts-lab`) to `labs.matephis.com/<slug>/` while preserving URL hashes and clearing old service workers.
   - Prune merged historical branches and worktrees once verified.

## Later / Architectural Notes

- **Three.js r128 → r160+ evaluation**: All 12 XR labs and `home/` currently share `kit/three.min.js` (r128, 603 kB, classic global `THREE`, zero build step). Upgrading to modern ESM Three.js (`r160+`) would gain built-in WebXR foveation and newer geometry/shader helpers, but requires updating classic `<script>` loading to import maps/ESM and migrating r128 APIs across `home/` and all 12 XR labs (with full Quest 3 re-verification). Retaining r128 for Kit 1.0 keeps the offline footprint compact and avoids unverified regressions; revisit only when adopting WebXR features that require newer Three.js.
- **Landing page in XR**: optional WebXR walkthrough of the laboratory rooms.
- **Classroom resources**: short teacher guides (activities, worksheets) linked from each lab's info dialog, and second-teacher review of Italian/English phrasing.
- **Legacy `*.matephis.com` apps**: decide one by one whether each becomes a lab, merges into an existing one, or is retired.
