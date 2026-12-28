# Detach Lab

Follow `../../docs/DESIGN.md`. This file only adds what is specific to Detach Lab.

Physics and units: `docs/MODEL.md`.

- Photodetachment of a fast I₂⁻ beam: Galilean vs relativistic velocity composition, lab and ion reference frames, velocity plane, algebra equations (rendered locally with `js/tex.js` → native MathML, zero CDN), and detector time-of-flight / impact-distance histograms.
- Shared kit (`../kit/kit.css`, `../kit/phone.css`, `../../kit/kit.js`, `../../kit/phone.js`) bootstrapped in `js/main.js`, bridging to the classic simulation scripts (`js/state.js` … `js/ui.js`).
- Tests: `node --test 'tests/**/*.test.*'` (from `apps/detach-lab/`).
