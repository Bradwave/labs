# Debt Lab

![Debt Lab](docs/screenshot.png)

Public debt sustainability as an iterated function: explore how interest rates ($r$), nominal GDP growth ($g$) and the primary balance ($s$) shape the debt-to-GDP ratio over decades — with percentages throughout, fixed points and an interactive cobweb diagram.

## Features

- Four ready-made policy scenarios: **Inertia (A)**, **Austerity (B)**, **Investment (C)** and **Failed Investment (C\*)**.
- Two linked views: **Over time** ($d_n$ vs year, with optional scenario comparison and 60% / 100% reference thresholds) and **Cobweb** ($y = f(x)$, diagonal $y = x$, fixed point $d^*$ and draggable starting debt $d_0$).
- Live dynamics summary: multiplicative factor $a$, fixed point $d^*$ (attracting vs repelling) and minimum primary surplus for $d_1 \le d_0$.
- Year-by-year table with CSV export, shareable links and QR code, light/dark themes, Italian and English, offline PWA.

## Run locally

From the repository root:

```sh
node tools/dev-server.mjs
# open http://localhost:8100/debt-lab/
```

## Structure

- `index.html` — page layout and info dialog
- `css/app.css` — brand tokens and compact app styles
- `js/model.js` — pure iterated model and CSV formatter
- `js/plot.js` — canvas renderer for time and cobweb plots
- `js/strings.js` — Italian and English strings
- `js/main.js` — controls, animation and kit integration
- `tests/app.test.mjs` — Node unit tests (`node --test`)

## Licence

MIT — see [LICENSE](LICENSE).

Vibecoded with Claude, with <3.
