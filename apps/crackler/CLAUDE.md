# Crackler

Follow `../../docs/DESIGN.md`. This file only adds what is specific to Crackler.

- Browser-based video analysis for physics teaching: frame-by-frame tracking, calibration (scale, axes, perspective homography, lens distortion, moving camera reference), data table, custom columns, plots, tangent/area/curve fitting, and IndexedDB session storage. Everything runs locally on the device.
- Shared kit (`../kit/kit.css`, `../kit/phone.css`, `../../kit/kit.js`, `../../kit/phone.js`) bootstrapped in `js/main.js`; coined name (no `lab` badge per `DESIGN.md §2`).
- Tests: `node --test 'tests/**/*.test.*'` (from `apps/crackler/`).
