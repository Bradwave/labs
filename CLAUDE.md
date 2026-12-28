# Labs

One repository (`Bradwave/labs`, served at labs.matephis.com) with every math and physics lab, its shared kit and the design standard.

- **Follow `docs/DESIGN.md`** in every lab: it is short and binding (principles, and where everything is on the screen). `docs/DEFAULTS.md` is how things are done when there is no reason to do otherwise: a lab may leave a default with one line under **Exceptions** in its `CLAUDE.md`. `kit/README.md` is the manual of the shared code. The § numbers are common to all of them; DESIGN.md says where each one is.
- **Each fact is written once**: what a lab does in `apps.json` (`description`), how to use it inside the lab, how it is made in its `CLAUDE.md`, what it computes in its `docs/MODEL.md`. No README in a lab, no screenshots, no finished plans.
- Each lab is a folder (`apps/<slug>/`) with its own `CLAUDE.md`; read it before working on that lab. Live URLs stay flat at `labs.matephis.com/<slug>/` (flattened in CI and by `tools/dev-server.mjs`), so labs still load the shared kit as `../kit/`.
- Shared code is `kit/`, loaded by the labs at run time as `../kit/`: a change there reaches every lab. Keep it backwards compatible within a minor version, bump `VERSION` and `KIT_VERSION` in `kit/kit.js`, add a CHANGELOG line, check `demo.html` in both themes, and run `node tools/test-all.mjs` and `node tools/browser-test.mjs`. `kit/` must never read or import anything outside its folder (so it can be split out later).
- `apps.json` is the single list of labs (names, descriptions it/en, palettes, test commands); palettes under `proposed` are used only once approved. Edit palettes live in `demo.html` (Palettes tab), paste into `apps.json`, and run `npm run palettes:apply` (`node tools/apply-palettes.mjs --sync`).
- Small labs are **boxes** (`"tier": "box"` in `apps.json`, `docs/DEFAULTS.md` §21): one `initBox()` from `kit/box.js`, template `template/box/`, shown on the box shelf of the landing room. New ones: `node tools/new-app.mjs <slug>`.
- Before committing changes to a lab: `node tools/sync-kit.mjs <slug>` (manifest and service worker), `node tools/test-all.mjs` and `node tools/browser-test.mjs <slug>` (all the labs after a change in `kit/`; about a minute). After changing `apps.json`: `node tools/readme.mjs`.
- Preview: the `labs` entry in `.claude/launch.json` (or `npm run dev` / `node tools/dev-server.mjs`) serves the repository on port 8100 with labs mapped to `/<slug>/`.
- **Ask before pushing**: a push to `main` deploys every lab to labs.matephis.com after CI.
- The root `CNAME` (labs.matephis.com) was created by GitHub when the custom domain was set; keep it. No CNAME files inside the lab folders. The old per-lab repos (pendulum-lab, crackler, quadrature, attracthm, carts-lab) are kept only to redirect their old addresses.
- motus, matephis, obfusca and orario-pellicano are separate projects with their own style: do not apply the lab kit to them.
