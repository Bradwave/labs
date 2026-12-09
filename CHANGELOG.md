# Changelog

## 0.3.0 · 2026-12-07

- `kit/phone.js` and `kit/phone.css`, opt-in: phone portrait compositions Watch, Work and Edit (DESIGN.md §4). `initCompositions({ rest, split, monitor })` after `initKit()` (`split`: one stage share for every tab, so the panel keeps its height when switching tabs); the toolbar becomes the dock, tabs open the panel and the open tab closes it, the full-screen button ⤢/⤡ at the end of the tab row (or a text field) moves to Edit with the stage as a live monitor, Back steps down, a first visit shows the panel once. Every rule needs `html.kit-comp`, so labs that do not opt in are unchanged. Both files are precached by `sync-kit`.
- Joined stage in `kit.css`: `.stage.card.joined` holds toolbar, canvas and chips in one card, divided by lines. With compositions, phones in portrait hide the app bar: the gear ends the tab row, the menu shows the wordmark and an About item (`kit.js`), and the play controls sit under the canvas.
- Narrow screens (≤ 540 px): every tab keeps its label and drops its icon, so the tab row keeps its shape; if the labels do not fit, `.tabs.tight` brings back icons with only the open tab labelled.
- Chips (`.lg`): off is a dashed edge and a faint swatch, no longer a faded chip, so off reads differently from unavailable (`[disabled]`, faded).
- Slide rows (`.slide`, `slide(el)` in `kit.js`): one row of chips that slides, with a fade at the edge that has more; used by the quick toggles (Pendulum, Impulse) and the presets, which are now chips like `.lg`.
- Scrollbars in the kit's style for every lab (from Impulse Lab): accent thumb framed in ink; slide rows have none and slide with the mouse wheel too.
- Short landscape: the info and settings copy goes into the toolbar when a lab has no tab row; on narrow screens only buttons with an icon drop their label.
- Touch: no tap highlight (`-webkit-tap-highlight-color: transparent`); tabs, chips, segments, menu items, More and switches get a pressed shade on touch screens, and `:focus-visible` keeps the keyboard ring.
- Phones in portrait: the settings sheet has a scrim behind it; in Watch the closed tabs form a row of their own, with no line under them.
- Sounds (`sound(name)`, `soundOn()`, `setSound()` in `kit.js`), chiptune rather than chime: a noise clack for presses, square-wave blips on/off for switches and chips, open/close for the phone panel, `done` for labs; a Sounds row in the settings menu, one setting for every lab, on by default; on iOS they follow the silent switch.
- Unavailable here (`.tg.na`, `.lg.na`): faded but still switchable, instead of a hint saying where it applies. The phone monitor shows the shrink icon instead of a text label.
- Fun, in the neo-brutalist spirit: toasts are crooked yellow stickers that pop in; switch knobs snap past and back; segments and presets press in; a chip that is on stands up with a hard shadow; stickers have shaped contours (the toast is an equipment label whose ink block says the kind of message: `i`, `✓`, or hazard stripes for a warning; the canvas hint a note with a folded corner). No hover-only effects. Nothing moves with reduced motion.
- Sounds also for dropdowns (a clack to open, a pick to choose) and sliders (a tick per twentieth of the range, pitched by the value, a clunk at the ends); `sound(name, arg)`.
- Display face: Unbounded Black (bundled, OFL) for group titles (14 px), dialog headings and stickers (`--font-display`, `.kit-display`); Space Mono stays the font of everything else.
- `toast(msg, ms, kind)`: kind `info` (default), `ok` or `warn`; `ms` may also be `{ ms, kind }`. Old calls keep working.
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
