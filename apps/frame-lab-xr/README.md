# Frame Lab XR

![Frame Lab XR](docs/screenshot.png)

**Frame Lab XR** (*La Gabbia Relativa*) è un laboratorio WebXR di matematica: il **duale passivo** di *Transforming Math* (UniTO). L'oggetto matematico resta incollato al tavolo architettonico mentre sposti, ruoti, scali e deformi la gabbia di coordinate $(O', \vec{e}_1, \vec{e}_2[, \vec{e}_3])$ attorno ad esso — osservando in tempo reale ciò che **cambia** (coordinate, equazioni) e ciò che resta **invariante** (geometria).

Fixed object, moving frame in augmented reality: the passive-coordinate dual to UniTO's *Transforming Math*. The figure stays glued to the architectural desk mat while you shift, rotate, scale and shear the coordinate cage around it, separating coordinate changes from geometric invariants.

## Funzionalità · Features

- **2D Piano / 2D Desk (4 esempi)**:
  - **Parabola $y = x^2$** e **Sinusoide $y = \sin x$**: inversione di segno $f(x - a)$ e compressione $f(kx)$ dal moto passivo degli assi.
  - **Conica obliqua** ($5x^2 - 6xy + 5y^2 = 8$): congruenza esatta $Q' = T^T Q T$, annullamento del termine misto $B'uv \to 0$ a $45^\circ$ e invarianti euclidei $(I_1, I_2, I_3)$ bloccati.
  - **Sistema 2×2 (Cramer)**: vettore bersaglio fisso $\vec{b}$, area del parallelogramma $|\det M|$, condizionamento $\kappa$ e collasso collineare.
- **3D Spazio / 3D Space (3 esempi)**:
  - **Volume & Chiralità**: ribalta $\vec{e}_3$ attraverso il piano $(\vec{e}_1, \vec{e}_2)$ per vedere $\det M$ attraversare $0$ e diventare negativo.
  - **Rango 3×3 & Tenda Canadese**: vista duale **Colonne / Piani 3D** con i casi di Rouché–Capelli (Rango 3, Rango 2 retta, prisma impossibile *Tenda Canadese* $r(A)=2, r(A|b)=3$, Rango 1).
  - **Caccia agli autovettori (Eigen-Probe)**: ruota la sonda 3D $\vec{v}$ verso $A\vec{v}$ con aggancio oro entro $4^\circ$ su tutti e 3 gli autovettori reali (incluso $\lambda_3 < 0$).
- **Prevedi → Rivela** e tabella **Cambia vs. Invariante** con parità esatta delle 3 schede tra schermo desktop e `XRWindow` nel visore.
- Funziona offline dopo la prima visita (PWA).

> **Nota Quest**: i comandi in realtà aumentata/virtuale, il tracciamento mani e l'ergonomia in passthrough sono costruiti su `kit/xr/` ma **non sono ancora stati verificati su Meta Quest 3**.

## Avvio locale · Run locally

Dalla radice del repository:

```bash
node tools/dev-server.mjs
```

Poi apri `http://localhost:8100/frame-lab-xr/` (oppure sul browser di Meta Quest e premi **Entra in AR** o **Entra in VR**).

Test della matematica pura:

```bash
node --test 'apps/frame-lab-xr/tests/**/*.test.*'
```

## Struttura · Structure

- `index.html`, `css/app.css` — pagina desktop Neo-Brutalista su Kit 0.6.4 (3 schede: Scena, Gabbia, Invarianti).
- `js/frame.js` — modulo matematico puro (zero DOM, zero Three.js): riferimenti 2D/3D, congruenza di coniche, Cramer, Jacobi 3×3, SVD/rango, ritaglio piani 3D, Eigen-Probe.
- `js/app.js` — scena Three.js r128, tavolo architettonico fisso, maniglie afferrabili, `XRApp`, `XRWindow`, `XRDraw`.
- `js/strings.js` — traduzioni IT/EN con chiavi identiche.
- `js/main.js` — punto di ingresso del kit.
- `tests/frame.test.mjs`, `tests/app.test.mjs` — suite di test `node:test`.
- `docs/PLAN.md` — specifica didattica e matematica.

## Licenza · Licence

MIT — vedi [LICENSE](LICENSE).

Vibecoded with Claude, with <3.
