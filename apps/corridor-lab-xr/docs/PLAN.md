# Corridor Lab XR — Design & Didactic Plan (*Il Tunnel ∀–∃*)

## 1. Didactic Framework
Corridor Lab XR translates the formal Cauchy–Weierstrass $\varepsilon$–$\delta$ limit definition into an embodied, augmented-reality strategy game:

$$\forall \varepsilon > 0,\ \exists \delta > 0 \text{ such that } 0 < |x - x_0| < \delta \implies |f(x) - L| < \varepsilon$$

It builds directly on:
- **Jaakko Hintikka's Game-Theoretical Semantics (GTS)**: universal quantification ($\forall \varepsilon$) is a move by the challenger (**Mr. $\varepsilon$**), existential quantification ($\exists \delta$) is a counter-move by the verifier (**Mrs. $\delta$**), and a winning strategy is a **Skolem function** $\delta(\varepsilon) > 0$.
- **Andriano, Arzarello, Ferrari, & Soldano (PME 48, 2025)** (*Mr. ε vs. Mrs. δ*): turns the alternating quantifiers into an interactive dialogue where students confront both winning strategies and *impossibility walls*.

## 2. Spatial & 3D Architecture
- **Front graph plane ($z = 0$)**: Tabletop stage (`~0.60 m × 0.44 m × 0.36 m` at `S0 = 0.24 m/unit`) with the Cartesian graph $y = f(x)$ centered on $x = x_0$.
- **Single-edge symmetric $\delta$-handle**: Dragging the right-wall handle symmetrically expands or contracts both $x_0 + \delta$ and $x_0 - \delta$, eliminating two-hand collision below 6 cm in AR.
- **Microscope zoom (`1×–12×`)**: Keeps microscopic $\delta$ and $\varepsilon$ intervals physically wide and grabbable around $(x_0, L)$.
- **3D Skolem Strategy Wedge (`-z` extrusion)**: Extrudes the winning cross-sections $[x_0 - \delta_{\max}(\varepsilon), x_0 + \delta_{\max}(\varepsilon)] \times [L - \varepsilon, L + \varepsilon]$ along the $\varepsilon$-axis behind the graph:
  - Continuous limit → smooth emerald funnel narrowing to $(x_0, L, 0)$.
  - Jump discontinuity ($\varepsilon \le \Delta/2 = 0.6$), oscillation $\sin(2/x)$ ($\varepsilon \le 1$), or wrong candidate $L$ ($\varepsilon \le |L^* - L|$) → **solid vertical vermilion impossibility wall** slamming the tunnel shut before $\varepsilon = 0$.
- **Predict → Reveal**: Veils $\delta_{\max}(\varepsilon)$ and the 3D Skolem wedge behind a challenge curtain while recording the student's tested $(\varepsilon, \delta)$ trail in both 3D and the 2D strategy map, then reveals the exact analytic boundary and impossibility wall.

## 3. Analytic Pure Math (`js/limit.js`)
Zero DOM and zero Three.js dependencies. All 7 presets use exact analytic $\delta_{\max}(\varepsilon)$ and analytic escape synthesis (never fooled by coarse grid sampling on poles, jumps, or $\sin(2/x)$ even at $\delta = 10^{-6}$):
1. `linear`: $2x - 1$ at $x_0 = 1$, $L = 1$ ($\delta_{\max} = \varepsilon / 2$).
2. `square`: $x^2$ at movable $x_0 = 1.2$ ($\delta_{\max} = \sqrt{x_0^2 + \varepsilon} - x_0$).
3. `removable`: $(x^2 - 1)/(x - 1)$ with draggable isolated dot $f(1) = c$ — demonstrates punctured-neighborhood invariance ($0 < |x - x_0| < \delta$).
4. `jump`: step $-0.6 / +0.6$ at $x_0 = 0$ — impossibility wall at $\varepsilon = 0.6 + |L|$.
5. `hyperbola`: $1 / x$ at movable $x_0 = 0.7$ — shrinking wedge near the pole and pole-escape detection.
6. `osc`: $\sin(2 / x)$ at $x_0 = 0$ — analytic peak finder proving impossibility for $\varepsilon \le 1 + |L|$ at any $\delta > 0$.
7. `exp`: $e^x - 1$ at movable $x_0 = 0.5$ — asymmetric upper/lower exit.

## 4. Tab Parity (Desktop & `XRWindow`)
1. **Challenge (`Sfida`)**: 7 presets, $\varepsilon / \delta / L$ sliders, Auto-Shrink Duel + `ε / 2` challenge step, Predict → Reveal toggle.
2. **Stage (`Piano`)**: Microscope zoom (`1×–12×`), movable $x_0$ / isolated dot $f(x_0) = c$, 3D Skolem Wedge & Punctuated Hole toggles, Reset / Recentre.
3. **Strategy (`Strategia`)**: Interactive 2D $(\varepsilon, \delta)$ strategy map (clickable/draggable in both desktop and XR), live verdict badge, analytic $\delta_{\max}(\varepsilon)$ and wall readout.

## 5. Verification Status
- Pure mathematics (`tests/limit.test.mjs`) and i18n/UI parity (`tests/app.test.mjs`): verified in Node (`node --test`).
- **Unverified on Meta Quest 3**: WebXR hand tracking, pinch/trigger thresholds, ray interaction on `XRWindow` strategy area, and haptic pulse feel have not yet been tested on physical Meta Quest 3 hardware.
