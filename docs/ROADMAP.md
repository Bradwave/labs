# What comes next

Only what is still to do; what is done is in `CHANGELOG.md`. When a line is finished, delete it.

## Now, in this order

1. **A guide inside the labs.** Three or four steps on the real view: do something, predict, see why, use it. The student starts it, it never opens by itself. One module in the kit, the steps as data in each lab, played by `tools/browser-test.mjs` so that they can't go stale. First in Field Lab, Pendulum Lab and Quadrature.
   - *Then stop and look at a class using it.* If the students don't open it, or close it at the first step, change it or drop it before writing forty-five more.
   - If it works: the 17 boxes, then each full lab when it is next worked on. Crackler and Motus 1D need several short ones, which replace `docs/MANUAL.md`. Not in the headset for now.
2. **Generated files out of the repository.** Every lab's `sw.js` and `manifest.webmanifest`, the root's, `offline-manifest.json`, `home/papers.js`, `kit/xr/labs.js` are written by `tools/sync-kit.mjs` and committed, so one change in the kit touches about a hundred files. Make them when the site is published and, in the preview, when they are asked for. The icons stay: they need a browser to be drawn.
3. **New labs wait** until 1 has been tried. After that a new lab comes with its guide.

## Needs a person or a device

- **Meta Quest 3.** Nobody has checked the controls of the 12 XR labs on the headset: scenes, hands, palm menu, the USB-C link to a computer (`?debug=usb` when it drops). What to look at is in each lab's `docs/PLAN.md` or `CLAUDE.md`. Better before any new XR work.
- **Live over the network** (`kit/xr/net.js`) on the school Wi-Fi: one headset and two phones first, then a whole class. If the Wi-Fi keeps devices apart it cannot connect (there is no relay): a router of your own or a phone hotspot is the way round.
- **Phones**: the long press in Motus 1D on iOS and Android, recording on older iPads.
- **Words**: a second teacher reading the Italian and the English.
- **Old addresses**: `pendulum-lab`, `crackler`, `quadrature`, `attracthm` `.matephis.com` and `bradwave.github.io/carts-lab` should lead to `labs.matephis.com/<slug>/`, keeping what follows the `#` and removing their old service workers.

## Later

- **Activities by link**: a teacher picks or writes the steps of a guide and shares them. Motus 1D has the first form of it (`js/pdc.js`).
- **Limit Lab XR** (the former Corridor Lab XR): tune the pinch on a Quest 3, every number is in `PINCH` (`js/pinch.js`); then class activities around the challenge and the mystery function.
- **Three.js** r128 → r160 or later: only when a WebXR feature needs it. It means import maps, porting the home page and 12 labs, and trying them all on the headset again.
- **The home page in XR.**
- **The other `*.matephis.com` apps**: one by one, a lab, part of a lab, or retired. Left out on purpose: inertia, drawingfourier (Epicycle Lab does it), spaziotempo.
