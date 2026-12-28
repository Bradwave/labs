# Crackler

Follow `../../docs/DESIGN.md` (binding: principles, and where everything is) and `../../docs/DEFAULTS.md` (the rest, unless there is a reason). This file only adds what is specific to Crackler.

How it works (frames, coordinates, fits, sessions): `docs/MODEL.md`. The manual for students: `docs/MANUAL.md`; keep it in step with the lab.

- Browser-based video analysis for physics teaching: frame-by-frame tracking, calibration (scale, axes, perspective homography, lens distortion, moving camera reference), data table, custom columns, plots, tangent/area/curve fitting, and IndexedDB session storage. Everything runs locally on the device.
- Shared kit (`../kit/kit.css`, `../kit/phone.css`, `../../kit/kit.js`, `../../kit/phone.js`) bootstrapped in `js/main.js`; coined name (no `lab` badge per `DEFAULTS.md §2`).
- Tests: `node --test 'tests/**/*.test.*'` (from `apps/crackler/`).
