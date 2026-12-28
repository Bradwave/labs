# Lab design standard

What every lab has in common, so that who has used one lab can use them all. There are three kinds of text, and only the first is binding:

| File | What it holds | Can a lab do otherwise? |
|---|---|---|
| **This one** | the principles, and where everything is | no: change the standard first |
| [`DEFAULTS.md`](DEFAULTS.md) | names, palettes, logos, plots, details of the look | yes, with a reason ([how](#doing-otherwise)) |
| [`../kit/README.md`](../kit/README.md) | what the shared code does and how to use it | it is a manual, not a rule |

Sections keep their numbers wherever they are, because the code cites them ("DESIGN.md §15"): **here** 3 (physics colours), 4, 5, 7, 8, 12, 13, 14, 17 (the places in the headset), 19 · **DEFAULTS** 2, 3 (the rest), 9, 10, 11, 16, 18, 21 · **kit** 1, 4 (the machinery), 6, 15, 21 (`initBox`), 22 (scenes and Predict), 23 (the guide) · [`kit/xr`](../kit/xr/README.md) 17 (the machinery) · [`kit/hand`](../kit/hand/README.md) 20.

## Principles

1. **Everything is where it was in the last lab.** Play is at the bottom, what you see is named on the right, setup is in the panel, language and theme are under the gear (§4, §5); in the headset, §17. A lab may leave a part out; it doesn't move it.
2. **The view answers the finger.** What looks movable is movable, on the view itself, before any control in the panel.
3. **The first sight is already something**: motion, a pattern, a result; never an empty stage.
4. **One colour, one quantity**, in every lab (§3).
5. **Italian and English**, all of it, numbers included (§7).
6. **For everyone**: keyboard, touch, screen reader, enough contrast in both themes, reduced motion (§8, §13).
7. **Offline and private.** Nothing is loaded from other sites, nothing leaves the device, a school network that is down changes nothing. One exception, and only for who asks: **Live** in the XR labs sends movements and state, encrypted, to the devices that have the code, and says so in the info dialog.
8. **A link that worked keeps working** (§14).
9. **The physics and the maths are right**, in pure modules with tests, and a lab says where its model stops.

## Doing otherwise

A default exists so that nobody has to decide it again, not to stop a lab that needs something else. To leave one: do it, and write one line in the lab's `CLAUDE.md` under **Exceptions**, what and why. No permission, no change here. When three labs leave the same default for the same reason, the default is wrong: change it.

Anything in this file, first of all the place of something in §4, §5 and §17, is different: it changes for all the labs or for none. Four labs differ today, each for a reason written in its `CLAUDE.md`: Units Lab (a game, no stage), Carts Lab (the console under the carts), Motus 1D Lab (the numbers under the graphs) and Force Lab XR (the numbers on the left). A fifth is a decision to take together, not an exception to write down.

## 3. Physics colours

Students learn one colour language across the labs. These values are defined in `kit/kit.css` and an app must not redefine them.

| Token | Quantity | Light | Dark |
|---|---|---|---|
| `--pos` | position, displacement, weight | `#2350D8` | `#86A6FF` |
| `--vel` | velocity | `#0F9A63` | `#3DDC97` |
| `--acc` | acceleration | `#B42BA0` | `#F27ADF` |
| `--force` | force (generic), tension, impulse | `#E2412A` | `#FF7C60` |
| `--mom` | momentum | `#6E3FE0` | `#B59CFF` |
| `--ek` | kinetic energy | `#C27400` | `#FFC15A` |
| `--ep` | potential energy | `#1592B8` | `#6FD3F0` |
| `--neg` / `--pos-sign` | negative / positive values in tables | `#E2412A` / `#0F9A63` | `#FF7C60` / `#3DDC97` |

Other forces (normal, friction, drag) use the app's own tokens, named `--f-normal`, `--f-friction`, `--f-drag`, and should stay in the red–orange family.

The colours of the brand, the shape and the type are in `DEFAULTS.md` §3.

## 4. Layout

Breakpoints are fixed for every app:

| Name | Media query | Layout |
|---|---|---|
| desktop | default | header; grid `minmax(0,1fr) | minmax(330px,440px)`, max width 1400 px |
| phone portrait | `(max-width: 920px) and (orientation: portrait)` | app bar; stage on top, panel below at `clamp(220px, 38dvh, 560px)` (with phone compositions: no app bar, see below) |
| short landscape | `(max-height: 600px) and (orientation: landscape)` | no header; two columns, panel `minmax(290px,380px)`; info and settings buttons at the end of the tab row |
| narrow | `(max-width: 540px)` | tighter tabs; buttons with an icon hide their `.lbl` |
| touch | `(pointer: coarse)` | every hit target at least 44 × 44 px |

Two cards: the **experiment** (left, or on top on a phone) and the **panel** (right, or below). The page itself does not scroll on a desktop; the panel does. A lab that is a form or a game (Units Lab) may scroll the page, but keeps the header and the settings.

### Where everything is

Each side of the view answers one question.

| Place | Question | What is there | Never there |
|---|---|---|---|
| bottom, the **console** | what happens now? | the main button first, then step, reset, speed, time, fit (§12) | switches, tools, zoom buttons |
| left | where do I look from, what does my hand do? | the other views, then the tools: draw, select, erase, move, undo, redo | commands that run the experiment |
| right, the **legend** | what am I looking at? | the numbers, and the switches for what is shown, each in the colour of the thing | commands, setup |
| the **panel** | how is it set up? | presets first, then the controls, then what is measured, in tabs | what must be seen while the hand is on the view |
| over the console | what can I do, what just happened? | the hint, messages, the guide | |

- **One main button**: the only raised one on the view, so the shadow means "press this first". A lab with nothing to run has none. While the guide asks something or has a button to go on, that is the one, and the console's lies flat.
- **The guide** (labs that have one, `kit/README.md` §23): three or four steps on the real view, do something, predict, see why, use it. A button over the console offers it; it never opens by itself, and ✕ puts the lab back as it was.
- The numbers and the legend fold with one press; the console never folds. **»** or **L** gives the stage the whole window.
- Nothing to read or press lies under the console.
- **Show, don't explain**: what does not apply is hidden (a switch's settings while it is off) or faded (`.na`); a swatch only marks something drawn in that colour; a note never repeats what a preset, a hint on the canvas or a label already says.
- On a phone the same places hold: the gear ends the tab row, the main button is under the thumb, a tab opens the panel and closes it.

`tests/stage-controls.test.mjs` checks what a lab writes, `tools/browser-test.mjs` where things are on the screen, in every lab at two sizes. How the kit lays it out: `kit/README.md` §4.

## 5. Header, info and settings

### Desktop
```
[wordmark tiles][lab]                              [⌂] [ⓘ] [⚙]
```
- Left: the wordmark. **No tagline under it.** The one-line description goes to `<meta name="description">`, the manifest, the info dialog and the landing page (`apps.json` → `description`).
- Right: `#infoBtn` and `#settingsBtn`, in that order, and before them the kit's own ⌂ (all the labs, a link to the landing page in the same tab; the lab writes nothing for it). Nothing else lives in the header: share, scenes, levels, reset and import/export go in the settings menu or the toolbar.

### Phone portrait: the app bar
A 48 px bar: smaller wordmark (tiles 22 px), the same two buttons (40 px), no ⌂: on phones "All labs" is an item of the settings menu. The app keeps its identity when installed and there is no browser bar. With phone compositions (§4) there is no app bar at all: the gear ends the tab row and the menu carries the wordmark and About.

### Short landscape
The header is hidden; `#infoBtn` and `#settingsBtn` are cloned by the kit to the end of the tab row (`.tabs .kit-mini`).

### Settings menu (gear)
Built by `kit.js`, always in this order:
0. only where they are not in the header: the wordmark and **About** (phone compositions), **All labs** (wherever ⌂ is not on screen), then a divider
1. **Language**: segmented `IT | EN`
2. **Theme**: segmented `Auto | Light | Dark` (icons + labels)
3. **Sounds**: `On | Off`, on by default (§6, Sounds and haptics)
4. **Vibration**: `On | Off`, on by default, only on a phone that can buzz
5. **Animated previews**: `On | Off`, on by default, only where the pictures of the other views move (§4)
6. divider, then the app's own items (each: icon, label, optional value on the right), e.g. share link, scenes, import, export, level, reset
7. divider, **Install app** (only when the browser offers it), **version** line (`v1.4.0 · kit 0.3.1`)

It opens under the gear on desktop and as a bottom sheet on phones; closes on outside click, Escape and after an item runs.

### Info dialog
`<dialog id="info">`: wordmark, one-paragraph description, "How it works" sections, keyboard shortcuts (hidden on touch), credits, privacy line ("Everything runs on this device; nothing is uploaded."), licence, version, link to the landing page.

## 7. Language

- Every lab is in **Italian and English**. Default: Italian if `navigator.language` starts with `it`, else English; the choice is stored in `<slug>.lang`.
- All strings live in `js/strings.js` as `{ it: {…}, en: {…} }` with the **same keys** in both (the checker compares them). The kit merges its own strings (`kit.*`).
- Markup: `data-i18n` (text), `data-i18n-html`, `data-i18n-title`, `data-i18n-aria`, `data-i18n-placeholder`. JS: `t(key, params)` with `{name}` placeholders.
- `<html lang>` follows the current language. Static text in HTML is the Italian version (no flash for most users).
- Keys are lowercase with dots by area: `tab.motion`, `help.title`, `err.badNumber`.
- Units and symbols are the same in both languages; decimal separator follows the language.

## 8. Theme and contrast

- Three states, `auto` (follows the system), `light`, `dark`; stored in `<slug>.theme`; applied as `data-theme` on `<html>` (absent in auto).
- Canvas and SVG drawing: call `kit.readColors()` (returns every token) and redraw on `kit.onTheme(fn)`.
- **Nobody else darkens our pages.** Some browsers and extensions recolour a light page by themselves, all but the canvases. Three things ask them not to: `color-scheme: only light` in `kit.css` (a lab never sets `color-scheme` itself), and in the head of every page `<meta name="color-scheme" content="light dark">` and `<meta name="darkreader-lock">`. The inversion of colours of the system and the night mode of some browsers can't be refused.
- **Contrast, in both themes**: text on surface ≥ 4.5:1, ink on background ≥ 3:1, accent on surface ≥ 3:1 (`node tools/check-palettes.mjs`, run by CI). A lab whose accent is lighter than that on white (Carts, Impulse, Pendulum) keeps it for fills and writes in a darker shade of it.

## 12. Animation and simulation controls

- Transport in the console, always in this order: **Play/Pause** (primary), **Step**, **Reset**, the speed (`.seg[data-menu]`: `¼× ½× 1× 2×` or similar), the time slider with `t = 1,25 s`. Without a slider the time is a number of the legend.
- Keyboard: Space play/pause, → step, R reset, L wide stage (put the key in `aria-keyshortcuts`: the tooltip shows it; in panels, shown as `<kbd>` hints, hidden on touch).
- Simulation time is separate from screen time (fixed physics step, rendering at display rate); the time shown is simulation time.
- UI transitions 150 ms (controls) and 250 ms (panels, toasts), `ease-out`; the entrance (§6, Feel) about a second. Under `prefers-reduced-motion`: no UI transitions, no wordmark animation, the entrance only fades; the simulation itself still runs.

## 13. Accessibility

- Visible focus: 4 px outline in `--focus`, 2 px offset (`:focus-visible`): electric blue (`#0050ff`) in light, yellow (`#ffd60a`) in dark, a colour in no palette so it never reads as an ink edge or a hard shadow. On a tab (cut to its fold) it sits inside the border. Safari moves Tab only through text fields and pop-up menus unless Settings → Advanced → "Press Tab to highlight each item" is on (or Option-Tab): that is the browser, not the lab.
- Touch targets ≥ 44 px on coarse pointers.
- Tabs use `role=tablist/tab/tabpanel` and arrow keys; the settings menu uses `aria-expanded`/`aria-controls`; toggles use `aria-pressed`.
- Every icon-only button has `aria-label` (translated).
- Canvas content that matters has a text alternative (the readout, the table, or `aria-label` on the canvas).

## 14. Storage and links

- localStorage keys: `<slug>.<name>` (`metric-lab.lang`, `units-lab.v2`). The kit uses `lang`, `theme`, `wide`, `quiet` and `quietLow` in each lab. Every access goes through `kit.store` (try/catch, the app works without storage).
- Shareable state lives in the URL hash (`#v=10&L=30`) and is parsed defensively; the settings menu offers "Copy link" when an app supports it, and next to it "Show QR code" (`showQR()` from the kit, offline, kit 0.2).
- A new hash key never changes what an old link opens: read keys with defaults that reproduce the old state, and write them only when they differ from the default.

## 17. In the headset

The page around an XR lab follows this file like any other. Inside the headset §4 has no meaning, and the places are these, the same in every XR lab. The kit provides them (`kit/xr/README.md`): a lab says what goes in them, it doesn't build its own.

| Where | What |
|---|---|
| the **window**, to the left and turned towards you | the numbers, and the panel in up to four tabs; its bar moves it, ✕ hides it |
| the **palm menu**: left palm up towards the eyes, or **B/Y** held | the main action, Reset, Window, Recentre, Labs, Exit (held) |
| **A/X** | the main action |
| **B/Y** pressed | Reset, or Undo just after it |
| **stick** ↕ · ↔ | the main parameter · the example before or after |
| pinch, fist or grip | grab: one hand moves and turns, two also change the size |
| thumb and index close to each other, or a controller | a beam: closing them, or the trigger, presses and drags what it meets |

- **What is pressed is at least 4 cm** wide at arm's length.
- A lab that needs a button for itself says so under **Exceptions** in its `CLAUDE.md`. Only Force Lab XR does today, with A/X and the stick.

## 19. Release checklist

`node tools/check-app.mjs <slug>` checks the starred items.

- [ ] ★ name, title, `aria-label`, manifest name agree with `apps.json`
- [ ] ★ favicon, icons, light + dark `theme-color`, `color-scheme` and `darkreader-lock` metas, manifest and service worker present
- [ ] ★ no external URLs in HTML, CSS or JS
- [ ] ★ loads the shared `../kit/` (or a declared frozen copy), joined `.stage.card.joined`, and `../kit/phone.css` + `initCompositions()` on tabbed labs
- [ ] ★ header has only the wordmark, `#infoBtn` and `#settingsBtn`; no `.tag-line`
- [ ] ★ no `type=number` (it refuses the Italian comma)
- [ ] ★ `strings.js` has the same keys in `it` and `en`; `data-i18n` used in markup
- [ ] ★ storage keys start with the slug
- [ ] ★ LICENSE, `.gitignore`, `CLAUDE.md`, `tests/` (not `test/`)
- [ ] ★ no leftover `x-` classes
- [ ] works at 375 × 812 portrait, 812 × 375 landscape and 1440 × 900, both themes (`node tools/browser-test.mjs <slug>` opens it and checks the places of §4)
- [ ] ★ stage controls in their places (§4): `.quick` holds only switches, one `.primary`, no tools or zoom in the toolbar (`tests/stage-controls.test.mjs`)
- [ ] nothing to read or press is under the console, also with the panel open on a phone
- [ ] the stage redraws when it is widened (L)
- [ ] sliders can be scrolled past on a phone without changing
- [ ] what it does otherwise is under **Exceptions** in its `CLAUDE.md`
- [ ] installs and opens offline
- [ ] Italian strings read naturally (reviewed by Matteo)
