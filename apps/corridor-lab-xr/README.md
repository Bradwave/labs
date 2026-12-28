# Corridor Lab XR

**Il Tunnel ∀–∃** — limiti $\varepsilon$–$\delta$ come sfida interattiva in realtà aumentata: **Mr. $\varepsilon$** stringe la fascia orizzontale $[L - \varepsilon, L + \varepsilon]$, **Mrs. $\delta$** stringe il corridoio verticale bucato $(x_0 - \delta, x_0 + \delta) \setminus \{x_0\}$ per intrappolare il grafico, ed estrude dietro la curva il **cuneo di strategia di Skolem 3D** $\delta_{\max}(\varepsilon)$ (oppure il muro verticale d'impossibilità).

**ε–δ limits as an AR duel**: **Mr. ε** shrinks the horizontal band $[L - \varepsilon, L + \varepsilon]$, **Mrs. δ** tightens the punctured vertical corridor $(x_0 - \delta, x_0 + \delta) \setminus \{x_0\}$ to trap $y = f(x)$, extruding the **3D Skolem strategy wedge** $\delta_{\max}(\varepsilon)$ — or a solid vertical impossibility wall — behind the graph. Inspired by **Hintikka's Game-Theoretical Semantics** and **Andriano, Arzarello, Ferrari, & Soldano (PME 48, 2025)**.

## Funzionalità / Features

- **7 funzioni analitiche**: retta $2x - 1$, parabola $x^2$, buco eliminabile $(x^2 - 1)/(x - 1)$ con punto isolato $f(1) = c$ trascinabile, salto a gradino ($\Delta = 1.2$), iperbole $1/x$, oscillazione $\sin(2/x)$ (rilevazione analitica dei picchi anche per $\delta = 10^{-6}$), esponenziale $e^x - 1$.
- **Maniglia destra simmetrica $\delta$ + zoom microscopio (`1×–12×`)**: evita la collisione tra due mani sotto i 6 cm e mantiene afferrabili anche corridoi microscopici.
- **Prese a distanza**: le maniglie $\delta$, $\varepsilon$, $L$, $f(x_0)$ e il cubo-base si prendono anche col raggio, del controller o della mano (pollice e indice vicini: raggio; chiusi: presa).
- **Cuneo di Skolem 3D + mappa di strategia 2D $(\varepsilon, \delta)$**: interattiva sia su desktop sia nella finestra flottante XR (`XRWindow`), con modalità **Prevedi → Svela** e scia delle coppie provate.
- **Offline PWA**: funziona senza rete dopo la prima visita; interfaccia bilingue IT/EN e tema chiaro/scuro.
- **Stato su visore**: i comandi WebXR (mani e controller) **non sono ancora stati verificati su Meta Quest 3**.

## Avvio locale / Run locally

Dalla radice del repository (`Bradwave/labs`):

```bash
node tools/dev-server.mjs
```

Poi apri `http://localhost:8100/corridor-lab-xr/` (sul visore Meta Quest premi **Entra in AR** o **Entra in VR**).

Test unitari:

```bash
node --test apps/corridor-lab-xr/tests/*.test.mjs
```

## Struttura / Structure

- `index.html`, `css/app.css` — pagina desktop con le 3 schede (`Sfida`, `Piano`, `Strategia`) allineate alla finestra XR.
- `js/limit.js` — modulo matematico puro (zero DOM, zero Three.js): 7 preset, $\delta_{\max}(\varepsilon)$ analitico, fuga analitica, campionamento rispettoso delle discontinuità, cuneo di Skolem.
- `js/app.js` — scena Three.js r128, shell `kit/xr/` (`XRApp`, `XRWindow`, `XRDraw`), maniglie 3D e mappa di strategia 2D.
- `js/strings.js` — stringhe IT e EN con chiavi identiche.
- `js/main.js` — bootstrap del kit condiviso.
- `logo.svg` — logo animato SVG Neo-Brutalist.
- `tests/limit.test.mjs`, `tests/app.test.mjs` — suite `node:test`.
- `docs/PLAN.md` — nota didattica e architetturale.

## Licenza / Licence

MIT — vedi `LICENSE`.

Vibecoded with Claude, with <3.
