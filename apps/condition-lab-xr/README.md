# Condition Lab XR

![Condition Lab XR](docs/screenshot.png)

Probabilità condizionata, teorema di Bayes, indipendenza e paradosso di Simpson in realtà aumentata: un cubo unitario rigido 1 × 1 × 1 con blocchi probabilistici elastici, maniglie esterne sui binari e 1000 particelle a frequenze naturali di Gigerenzer.

Conditional probability, Bayes' theorem, independence and Simpson's paradox in augmented reality: a rigid 1 × 1 × 1 unit cube containing elastic probability blocks, external rail pull-tabs and 1,000 Gigerenzer natural-frequency particles.

## Funzionalità / Features
- **6 esempi guidati / 6 guided presets**: Test medico 10% (Bayes base), Malattia rara 1% (Bayes classico), Indipendenza, Incompatibili vs Indipendenti, Paradosso di Simpson (3D), Bernstein (indipendenza a coppie 3D).
- **Rinormalizzazione elastica / Elastic renormalisation**: condiziona su `Ω`, `| A`, `| B` (e `| C`, `| ¬C` in 3D) e osserva lo spazio sopravvissuto dilatarsi fino a riempire il cubo unitario.
- **Schiacciamento lungo z / z-squash (3D)**: compatta gli strati $C$ e $\neg C$ in una singola fetta aggregata 2D (anche con gesto a due mani in XR) per vedere dal vivo l'inversione di Simpson.
- **1000 particelle a frequenze naturali / 1,000 natural-frequency particles**: un unico `THREE.InstancedMesh` deterministico + albero di Gigerenzer sincronizzato su pagina desktop e finestra XR.
- **Prevedi → Svela / Predict → Reveal**: nasconde $P(A \mid B)$ e i conteggi dietro `?` finché non si svela o si condiziona su $B$.
- **Maniglie esterne sui binari / External rail pull-tabs**: comandi fisici da ~3,2 cm esterni alla cornice, facili da afferrare anche con prevalenze dell'1% (fetta da 4 mm).
- *Nota*: i comandi immersivi nel visore non sono ancora stati verificati su un **Meta Quest 3** fisico. *Note*: headset controls and passthrough ergonomics are **unverified on physical Meta Quest 3 hardware**.

## Avvio locale / Run locally
Dalla radice del repository:
```bash
node tools/dev-server.mjs
```
Poi apri `http://localhost:8100/condition-lab-xr/` (sul visore Meta Quest premi **Entra in AR** o **Entra in VR**).

Test unitari:
```bash
node --test apps/condition-lab-xr/tests/
```

## Struttura / Structure
- `index.html`, `css/app.css` — pagina desktop e schede sincronizzate con la finestra XR (Kit 0.6.4).
- `js/prob.js` — modulo matematico puro (nessun DOM, nessun Three.js).
- `js/viz2d.js` — eikosogramma 2D e albero delle frequenze naturali condivisi tra pagina e `XRWindow`.
- `js/app.js` — scena Three.js r128, particelle istanziate, maniglie sui binari, `XRWindow` e `XRApp`.
- `js/main.js`, `js/strings.js` — inizializzazione kit e stringhe IT/EN.
- `logo.svg` — logo animato SVG.
- `tests/prob.test.mjs`, `tests/app.test.mjs` — test `node:test`.
- `docs/PLAN.md` — piano didattico e matematico.

## Licenza / Licence
MIT — Copyright (c) 2026 Matteo Bramardi.

Vibecoded with Claude, with <3.
