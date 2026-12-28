# Defaults

How a lab is made when there is no reason to do otherwise: they save decisions and keep a family look. A lab may leave any of them with one line under **Exceptions** in its `CLAUDE.md` ([how](DESIGN.md#doing-otherwise)). What may not change is in [`DESIGN.md`](DESIGN.md); the section numbers are shared with it.

## 2. Identity

### Names
- Display name: **"<Topic> Lab"**, two words, English in both languages (it is a name, not a phrase). Coined exceptions recorded in `apps.json`: Crackler, Quadrature.
- Slug: kebab case, `<topic>-lab`. The slug is the folder in this repository, the path on the site (`labs.matephis.com/<slug>/`) and the storage prefix.
- XR versions add ` XR` / `-xr`: Orbit Lab XR, `orbit-lab-xr`.

### Wordmark
- Letter tiles: `h1.word > span`, one tile per letter of the topic, lowercase, 1.32 em squares, 2 px ink border, overlapping by 2 px. Tile roles: `.a` accent fill, `.b` `--tile2` fill, `.k` ink fill (inverted), plain = surface. Two or three coloured tiles per word, never adjacent.
- Followed by the **lab badge**: `<b class="lab">lab</b>`, identical in every app (small ink box, surface text, sits on the baseline). The badge is the family mark; never draw "lab" as tiles.
- XR labs join an accent cell to the badge, inside its frame: `<b class="lab">lab<i class="xr">xr</i></b>` (lowercase, accent fill, `--onaccent` text). One badge, never a second tag beside it; the window in the headset draws it the same way (`kit/xr/window.js`, `tags`).
- One tile may animate once on load (Pendulum swings, Crackler pops). The animation must stop under `prefers-reduced-motion`.
- `aria-label` on the `h1` is the full display name.
- **The landing page is the one exception** (`index.html`): its wordmark is the site's own name, `labs`, as four tiles with no badge, at the header button height. Its one motion is a Newton's cradle (`home/wordmark.js`): while it swings the tiles hang on threads from the top of the window (the threads drop in first and reel back up once the row is still), the `l` tile swings in and the `s` tile swings out, bringing the next lab's `.a`/`.b` colours. It plays on load and on click; under `prefers-reduced-motion` the colours change without motion. The rest of §2 holds (lowercase tiles, `.a`/`.b` roles).

### Palette
- Each app owns one **brand hue**, recorded in `apps.json` (`palette.light` / `palette.dark`). Labs next to each other should not look alike; a pair like Orbit Lab and Orbit Lab XR shares on purpose (`"sharesPaletteWith"`). There are more labs than hues, so sharing one is fine when they are not neighbours on the home page.
- `node tools/check-palettes.mjs` lists the labs whose backgrounds are close (18° of hue, similar lightness), as information. Contrast is not a default: it must pass (§8).
- **Dark theme**: the page is the brand colour too, as in light, so the dark theme stays as loud as the light one. The page (`--bg`) takes the hue of the lab's dark cards (`--surface`), so page and cards are one colour family: saturated, at lightness 28 % for blues, purples, magentas, reds and greys, 24 % for greens, about 17 % for sand, orange-brown, yellow and olive (they turn muddy when deep). Then it is darkened until ink is at least 7:1 and muted text 4.5:1 on it. The cards stay deep and dark; the lab's own stage keeps its scene colour. 
- Proposed hues for apps that clash today are in `apps.json` under `palette.proposed` and on the swatch board in `demo.html`. They become real only after review.

### Logo, favicon and icons
- **`logo.svg`, the animated logo:** a 120 × 120 tile (6-unit ink border, the lab's light `--bg`) with one small drawing of what the lab is about and **one motion** that sums it up (a bob swinging, carts colliding, a ship in orbit, squares filling a shape). Rules:
  - plain SVG with a `<style>` of CSS keyframes, no script; colours written as attributes (the light palette from `apps.json`): a logo looks the same in both themes, like an app icon;
  - loops of 2–5 s, gentle; the motion is physically right (pendulum rhythm, uniform acceleration as a quadratic ease, closed orbits, equal carts exchanging velocities);
  - the **still frame** is the drawing without its `<style>` (the base attributes): it must read well on its own, because it is used with `prefers-reduced-motion` (the logo includes `@media (prefers-reduced-motion: reduce) { * { animation: none } }`) and becomes the favicon;
  - strokes thick enough to survive 32 px and 16 px (≥ 3 units).
- **`favicon.svg` and PNG icons are generated** from the logo: `node tools/logos.mjs <slug>` writes `favicon.svg` (the still frame) and renders `icon-192.png`, `icon-512.png`, `icon-maskable-512.png` (logo inside the safe zone on the brand background) and `apple-touch-icon.png`. Never draw the favicon by hand.
- All logos side by side, moving and still, at every size: `logos.html`.
- **The site's own icon** (the suite PWA and the home page's tab) is the `labs` wordmark as four tiles, 2 × 2, with pixel letters, the `l` tile swinging out on its thread (the home page's Newton's cradle). It is drawn only by `node tools/site-icon.mjs` (filled rectangles, rendered with headless Chrome): `favicon.svg` pixel-exact on 32 × 32 without the swing, the `any` PNGs on a rounded square of paper, the maskable PNG full-bleed with the whole mark inside the 80 % safe circle, `apple-touch-icon.png` full-bleed. The suite manifest lists only the PNGs.
- The logo is the lab's icon. Its place on the home page is a different drawing (a *station*, see `docs/LANDING.md`); the wordmark stays the lab's name in its header.
- **The browser chrome is the paper.** Two `<meta name="theme-color">` tags, each with its `media`: `<meta name="theme-color" media="(prefers-color-scheme: light)" content="<light --bg>">` then `<meta name="theme-color" media="(prefers-color-scheme: dark)" content="<dark --bg>">`. Both need a `media`: the browser uses the first tag that matches, so a light tag without one always wins and the status bar stays light in the dark theme. Once the lab runs, the kit sets both to the `--bg` in use (Auto, Light or Dark, and again when the system switches), so the status bar of an installed lab always matches the page. A page whose visible background is not `--bg` names its colour with `kit.setChromeColor(hex)` (the home page: the room's colour); `kit.holdChromeColor(hex)` holds the bar in another colour during a hand-over (the home page's dither into a lab), `null` gives it back. Manifests carry the dark `--bg` too (`color_scheme_dark`, written by `sync-kit`), for the splash screen and system bars where the browser reads it.

## 3. Brand colours, shape and type

All colours are CSS custom properties on `:root`; dark overrides go under `@media (prefers-color-scheme: dark) { :root:not([data-theme="light"]) { … } }` **and** `:root[data-theme="dark"] { … }`. Canvas code must not hard-code colours: read them with `readColors()` from the kit.

### Brand tokens (per app, from `apps.json`)
| Token | Role |
|---|---|
| `--bg` | page background (graph paper) |
| `--bgline` | graph-paper lines: `--ink` at 12–15 % (light); in dark the page's hue at lightness 80 % and 15 % opacity |
| `--surface` | cards, dialogs, inputs |
| `--ink` | text, borders, shadows |
| `--muted` | secondary text |
| `--accent` / `--onaccent` | primary buttons, slider thumbs, active toggles, section headings |
| `--tile2` | second wordmark colour, highlights |
| `--gridline` | dotted separators, plot grid |

### Shape, type, spacing
- Borders 2 px `--ink` (1.5 px for chips and plot frames). **No border radius anywhere** except dots and circles that represent physical objects.
- Shadows are hard: cards `6px 6px 0 var(--ink)` (4 px on phones), buttons `3px 3px 0`, small controls `2px 2px 0`. No blur.
- Scrollbars are the kit's: an accent thumb framed in ink, on the surface colour. A row of chips that slides (`.slide`) has none.
- Fonts, bundled in `kit/fonts/`: **Space Mono** 400/700 (`--font-mono`) for everything, canvases included; **Unbounded Black** (`--font-display`) only as a loud display face, a few words at a time: group titles (14 px, uppercase), dialog headings, stickers, and `.kit-display` for a lab's own titles. It is wide: keep titles short. Body 14 px / 1.45. Control text 12.5 px bold. Notes 11.5 px. Numbers use `font-variant-numeric: tabular-nums`.
- Spacing scale: 4, 6, 8, 10, 12, 16, 22, 28 px. Gaps between cards 22 px desktop, 10 px phones. A section in a panel opens with its group title 28 px below the section before (10 px under the title), clearly more than the 10 px between controls, so sections read as blocks; More is the same break.

## 8. Theme

- Three states, `auto` (follows the system), `light`, `dark`; stored in `<slug>.theme`; applied as `data-theme` on `<html>` (absent in auto).
- Canvas and SVG drawing: call `kit.readColors()` (returns every token) and redraw on `kit.onTheme(fn)`.
- **Nobody else darkens our pages.** Some browsers and extensions recolour a light page by themselves, all but the canvases. Three things ask them not to: `color-scheme: only light` in `kit.css` (a lab never sets `color-scheme` itself), and in the head of every page `<meta name="color-scheme" content="light dark">` and `<meta name="darkreader-lock">`. The inversion of colours of the system and the night mode of some browsers can't be refused.
- Both themes must pass contrast checks: text on surface ≥ 4.5:1, ink on bg ≥ 3:1, accent on surface ≥ 3:1.

## 9. Math notation

- Labels, axes, readouts and table headers use **mathtext** (`kit/mathtext.js`, from Crackler): `v_x`, `a_{max}`, `m/s^2`, `\theta`, `\Delta s`. It renders to HTML (`<i>`, `<sub>`, `<sup>`), SVG tspans and canvas Unicode from one source string.
- Variables italic, units and numbers upright, Greek from the markup (`\omega`), minus sign `−` (U+2212), multiplication `·` or `×`, scientific notation `3,2 × 10⁻⁴` (`kit.fmtSci`). mathtext does not italicise variables yet: planned for kit 0.2.
- Real formulas (fractions, roots, integrals) only in help and info text: render with a **local** KaTeX copy (`kit/katex/`, loaded on demand). No CDN, no MathJax.

## 10. Plots

- **Frame**: plot area with a 1.5 px ink border; grid in `--gridline`; axes through zero in ink 1.5 px when zero is in range.
- **Ticks**: `kit.niceTicks(min, max, n≈5–8)`; labels 11 px muted, decimal separator by language; no more than 3 significant digits on tick labels.
- **Axis labels**: quantity and unit as `v (m/s)` in mathtext, at the end of each axis.
- **Series**: the physics colour of the quantity (`--pos`, `--vel`, …); continuous curves 2 px; **sampled data** as 4 px square markers (data-logger look) optionally joined by a 1 px line; fits and predictions dashed `6 4`.
- **Legend**: chips (`.lg`) above the plot, which also toggle series.
- **Cursor and readout**: a vertical hairline follows the pointer or the simulation time; values in a `.readout` box.
- **Areas** (∫, Δ): fill in the series colour at 18 % opacity, outlined; rectangles for Riemann sums with 1 px ink edges.
- **Export**: CSV with a header row of quantities and units; in Italian use `;` as separator and decimal comma so it opens directly in Excel.
- **Shared plot helper (`kit/plot.js`)**: provides `computeBounds`, `prepCanvas`, `drawPlot`, `bindPlotScrub`, and locale-aware `exportCSV` following all rules above. New labs should import it from `../../kit/plot.js`; existing labs may keep custom canvas renderers as long as they follow the rules above.
- **Declarative control schema (`kit/schema.js`)**: optional single source of truth for controls, of every kind in §6 (`renderControls` with Essentials/More fold, changed chips, Basic/Full teacher lock, URL hash codec, and `toXRItems` for `XRWindow`).

- **Sharpness**: a canvas has one pixel for each pixel of the screen. Use `kit.fitCanvas(cv)` (exact size, up to 3 per px, `{ ctx, w, h, dpr }`) or, for a renderer of your own, `kit.pixelRatio(w, h)`. Never cap at 2: most phones are at 3, and thin lines and small numbers go soft. Only WebGL scenes and per-pixel images may use less.

## 11. Diagrams and vectors

- Vectors: shaft 2.5 px (3 px on phones), filled triangular head 10 × 8 px, colour of the quantity. Components dashed `4 3` in the same colour at 70 % opacity.
- Labels next to the head, mathtext, 12 px bold, with a 3 px `--surface` halo (stroke) so they read over anything.
- Objects: fills from `--tile2`/`--accent`, ink 2 px outlines, no gradients (except the sky in an explicit camera view).
- Ghosts, predictions, trails: dashed or 35 % opacity; never a new hue.
- Reference frames and axes: ink, 1.5 px, labelled `x`, `y` in italics; moving frames in the accent colour.

## 16. Repository and code

```
apps/<slug>/
  index.html            static markup, info dialog
  manifest.webmanifest  generated
  sw.js                 generated
  favicon.svg  icon-192.png  icon-512.png  icon-maskable-512.png  apple-touch-icon.png
  css/app.css           app styles only (tokens + app components)
  js/main.js            entry point; js/strings.js; one concern per file
  tests/                node --test
  docs/                 MODEL.md: the physics or the maths, link parameters, limits (only if there is something to say)
  LICENSE  CLAUDE.md
```
Repository-wide files live only at the root: `.gitignore`, `.github/workflows/`, `.claude/launch.json` (one preview server for all the labs, port 8100, mapping `/<slug>/` to `apps/<slug>/`), `package.json`. Live deploys flatten `apps/<slug>/` to `/<slug>/` so every lab loads the shared kit at `../kit/`.
- Vanilla ES modules, no build step, no runtime dependencies. (Impulse Lab keeps six classic scripts after an ES-module boot file: an accepted exception, see its CLAUDE.md.)
- Each JS file starts with `// <App> · <file>.js` and one line on what it owns.
- Formatting: Prettier defaults with `printWidth: 110`, double quotes. Physics and maths in pure modules (no DOM) with tests.
- `CLAUDE.md` in every lab starts by pointing to this file: "Follow `../../docs/DESIGN.md`."
- LICENSE: MIT, "Copyright (c) <year> Matteo Bramardi".
- No screenshots in the repository: they go stale at every visible change and each new take stays in the git history. The live lab is the picture: the root README links to every one.
- **Each fact is written once.** What a lab does: `description` in `apps.json` (the root README, the home page and the manifest take it from there). How to use it: inside the lab. How it is made: `CLAUDE.md`. What it computes and where it stops: `docs/MODEL.md`. No README in a lab.
- A plan is deleted when it is done: git keeps it, and what is still open moves to `ROADMAP.md`.

## 18. Prototyping a new lab

1. **Cowork, any device**: start from `template/single-file.html` (the kit inlined in one file, fonts included, about 290 kB) and this document. Focus on the physics and the teaching; use only kit components; new needs get `x-` classes.
2. **Identity**: pick the name and slug, add the app to `apps.json` with a palette whose contrast passes `node tools/check-palettes.mjs`, and draw its animated `logo.svg` (§2).
3. **Claude Code**: `node tools/new-app.mjs <slug>` creates the folder from `template/` and writes its manifest and service worker; draw the lab's `logo.svg` (§2), then `node tools/logos.mjs <slug>` makes the favicon and PNG icons from it. Then port the prototype into modules, move physics into pure tested modules, and resolve every `x-` piece (section 1).
4. **Release**: `node tools/sync-kit.mjs <slug>` (refreshes the manifest and the service worker's file list and cache name), then the checklist below passes; pushing to `main` deploys after CI.

### Tools
| Command | Does |
|---|---|
| `node tools/dev-server.mjs` | local preview server on port 8100 (maps `/<slug>/` to `apps/<slug>/`) |
| `node tools/check-app.mjs <slug>` / `--all` | conformance report (§19) |
| `node tools/check-palettes.mjs [--proposed]` | contrast, and backgrounds that are close |
| `node tools/apply-palettes.mjs [--sync]` (`npm run palettes:apply`) | propagates palette tokens from `apps.json` into lab CSS, HTML and PWAs |
| `node tools/sync-kit.mjs [slug…]` | regenerates manifest and service worker (and a frozen kit copy, for labs that pin one) |
| `node tools/readme.mjs` | the tables of the root README, from `apps.json` |
| `node tools/browser-test.mjs [slug…]` | opens the labs in headless Chrome: errors, and the places of §4 |
| `node tools/test-all.mjs` | runs the kit tests and every lab's tests (as CI does) |
| `node tools/new-app.mjs <slug>` | new lab from `template/` (`template/xr/` for XR labs, `template/box/` for boxes) |
| `node tools/logos.mjs [slug…]` | `favicon.svg` (the logo's still frame) and the PNG icons from `logo.svg` |
| `node tools/make-icons.mjs <slug>` | PNG icons from `favicon.svg` (macOS `sips`; called by `logos.mjs`) |
| `node tools/build-single-file.mjs [app-folder out.html]` | one-file build: the Cowork starter, or a prototype to share |
| `node --test tests/` | kit unit tests |

## 21. Boxes

A **box** is a small lab: one idea, one view, one panel. It stands as a game box on the shelf of a room of the landing page instead of taking a bench (`LANDING.md`, "The box shelf"), so there can be many. Everything in this document holds for it: names, wordmark, header, theme, Italian and English, PWA, repository layout, checklist. What changes is how much of it has to be written.

- **When.** A lab that needs its own instruments, several linked views or video is a full lab. An app that can be explained in one sentence and used without reading is a box. A box that grows becomes a full lab: remove `"tier"` from `apps.json`, give it a bench and an apparatus.
- **In `apps.json`**: `"tier": "box"` and `"room"` (the shelf it stands on). No `bench`. In a room whose shelf has subjects (`LANDING.md`), also `"topic"`.
- **Palette.** Boxes may share a hue with another lab: `check-palettes` checks only their contrast. Two boxes on the same shelf should still look different.
- **Start** with `node tools/new-app.mjs <slug>`, which uses `template/box/`.
- **Files**: `js/model.js` (the maths, no DOM and no import from the kit, so that Node can test it), `js/main.js` (one call to `initBox()`), `js/strings.js`, `tests/model.test.mjs`, `logo.svg`. `css/app.css` is almost empty.

What `initBox()` takes and does: `kit/README.md` §21.

### The Data tab
After the controls a box may have a tab **Data** (`data-tab="data"`, string `box.data`): what the view cannot say at a glance, measured. A chart (`<canvas class="boxchart" id="…">`), a table (`.boxtable` > `table.ptable`; `tr.cur` is the row of now, `tr[data-row]` can be pressed), a sentence that reads the result in plain words.

- It answers a question ("does it grow as foretold?", "how many notes are best?"); it does not repeat the readout.
- A chart or a row that can change the view does: press the chart to choose *n*, press a row to go back to that recipe.
- Attempts, places and recipes stay on the device (`store.setJSON`), can be deleted one by one or cleared with an undo, and never enter a link. Say so where it matters.
- Statistics are honest: how many attempts, how wide the spread, and "too few to tell" when it is so.
- `saveFile(name, data, type)` gives any other file (a Scala scale, for instance).

### Style of a box
- The first sight is already something: a pattern, a curve, a chord to play; never an empty stage.
- The view answers the finger directly: what looks movable is a handle.
- The idea is in the info dialog, before "How to use it" (`<h3 data-i18n="box.idea">`): three or four short paragraphs: the question, the reason, what to look at, and something to try (`<p class="try">`). A tab is for what you use while you look at the view.
- When a box has more than one view, the views share their cursors and line up their axes, so the same instant or frequency can be found in all of them (Signal Lab).
- Credits to the app it comes from go in `CLAUDE.md`, with what was changed in the model.
