# Condition Lab XR — Design & Mathematical Plan

## 1. Didactic Vision (*L'Universo Elastico*)
Condition Lab XR visualizes discrete conditional probability, Bayes' theorem, independence vs. disjointness, Simpson's paradox, and Bernstein's pairwise-vs-mutual independence inside one crisp 3D spatial object:

- A **rigid 1 × 1 × 1 wireframe unit cube** (`0.44 m` per edge in XR) representing sample space $\Omega$.
- **Elastic probability blocks** whose exact volume equals each cell's probability ($4$ cells in 2D presets, $8$ cells in 3D stratified presets).
- **1,000 Gigerenzer natural-frequency particles** rendered in a single `THREE.InstancedMesh` draw call, deterministically allocated via largest-remainder (Hamilton) rounding so counts always sum to `1000` and particles glide smoothly inside their blocks during conditioning and $z$-squashing.
- **External colour-coded rail pull-tabs** (`~3.2 cm` handles mounted outside the wireframe cube) so razor-thin probability slabs (such as 1% prevalence ≈ `4 mm`) remain effortlessly grabbable by hand pinch, controller trigger, or desktop pointer.
- **Predict → Reveal** pedagogical toggle masking posterior $P(A \mid B)$ and natural-frequency counts behind `?` until revealed or until the cube is conditioned on $B$.

Continuous joint probability densities are explicitly out of scope for v1.

## 2. Architecture
| File | Responsibility |
|---|---|
| `js/prob.js` | Pure math module (zero DOM, zero Three.js): 2D & 3D discrete probability tables, marginals, Bayes posterior, independence/disjointness metrics, Simpson's paradox detector, Bernstein pairwise-vs-mutual detector, volume-conserving elastic conditioning & $z$-squash geometry (`computeBlockLayout`), and seeded deterministic particle sampler (`generateParticles`). |
| `js/viz2d.js` | Shared Canvas2D drawing routines used identically on desktop `<canvas>` panels and `XRWindow` canvas areas: 2D eikosogram, Gigerenzer natural-frequency tree, and XR metrics/badge card. |
| `js/app.js` | Three.js r128 scene (`SIZE = 0.44 m`), shaded Neo-Brutalist blocks, 1,000-instance particle mesh, external rail pull-tabs, two-hand $z$-squeeze, OrbitControls + raycast rail drag on desktop, 3-tab `XRWindow`, and `XRApp` integration. |
| `js/main.js` | Kit 0.6.4 bootstrap (`initKit`, `initTabs`, header/settings/QR/share). |
| `js/strings.js` | Bilingual IT/EN dictionary with identical key sets. |
| `tests/prob.test.mjs`, `tests/app.test.mjs` | Automated `node:test` suites covering all 6 presets, conservation of unit volume, degenerate edge cases, natural-frequency totals, and string key parity. |

## 3. Presets
1. `bayes` — Medical test 10% (Se = 90%, Sp = 90% ⇒ $P(A \mid B) = 50\%$, immediately legible on load).
2. `bayes1` — Rare disease 1% (Se = 95%, Sp = 95% ⇒ $P(A \mid B) \approx 16.1\%$; demonstrates external rail tabs).
3. `indep` — Independence ($P(A) = 40\%, P(B \mid A) = P(B \mid \neg A) = 50\%$, flat horizon).
4. `disjoint` — Disjoint vs. Independent ($P(A \cap B) = 0$ with positive marginals ⇒ strong negative dependence).
5. `simpson` — Simpson's Paradox (3D): $A$ beats $\neg A$ in both mild ($C$: 93% vs 87%) and severe ($\neg C$: 73% vs 69%) strata, yet loses overall (77.0% vs 83.4%) when squashed along $z$.
6. `bernstein` — Bernstein (3D): pairwise independent across all three pairs ($z$-squash produces a flat 50% horizon), yet $P(A \cap B \cap C) = 0 \ne 1/8$.

## 4. Verification Status
- **Verified locally**: Pure math unit tests (`tests/prob.test.mjs`), string parity (`tests/app.test.mjs`), and `tools/check-app.mjs` conformance checks.
- **Unverified on physical Meta Quest 3**: WebXR passthrough rendering, hand pinch hysteresis on the external rail pull-tabs, two-hand $z$-squeeze ergonomics, controller button indices (`A/X`, `B/Y`, thumbstick), haptics, and floating `XRWindow` legibility in immersive AR/VR have **not** yet been tested on physical Meta Quest 3 hardware.
