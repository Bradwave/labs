# Limit Lab XR

**I limiti con le mani.** Una funzione è un'azione: prende degli ingressi e li manda sulle uscite. Qui è una banda di raggi di luce tra due assi che si spostano liberamente nello spazio. Con una mano stringi le uscite che accetti (ε), con l'altra gli ingressi (δ), e guardi se tutti i raggi cadono dentro. Il grafico arriva dopo.

**Limits by hand.** A function is an action: it takes inputs and sends them to outputs. Here it is a band of light beams between two axes that move freely in space. With one hand you close the outputs you accept (ε), with the other the inputs (δ), and you see whether every beam lands inside. The graph comes later.

## Che cosa c'è / What is in it

- **Quattro passi**: assi liberi, assi dritti, grafico (i gomiti dei raggi), tunnel. / **Four steps**: free axes, square axes, the graph (the corners of the beams), the tunnel.
- **Gli intervalli si tengono tra pollice e indice**, con due mani insieme; a dita chiuse l'asse si ingrandisce. Funziona anche con i controller, il mouse e due dita sullo schermo. / **Intervals are held between thumb and index**, both hands at once; with closed fingers the axis grows. Controllers, mouse and two fingers on a screen work too.
- **La sfida**: Mr. ε chiude ε e lo blocca, tu rispondi con δ e poi dici se si può continuare per sempre. / **The challenge**: Mr. ε closes and locks ε, you answer with δ, then you say whether it could go on forever.
- **Il tunnel**: tutte le coppie (ε, δ) che funzionano, in 3D. Se arriva in fondo il limite esiste, se un muro lo chiude no. / **The tunnel**: every pair (ε, δ) that works, in 3D. If it goes all the way the limit exists, if a wall closes it, it does not.
- **8 funzioni**, più una misteriosa: 2x − 1, x², (x² − 1)/(x − 1) con il punto spostabile, un salto, 1/x, sin(2/x), x·sin(2/x), eˣ − 1. / **8 functions**, plus a mystery one.
- Italiano e inglese, tema chiaro e scuro, funziona senza rete. / Italian and English, light and dark, works offline.

Le mani nel visore sono state provate solo in simulazione, **non ancora su un Meta Quest 3**. / Hands in the headset have only been tried in simulation, **not on a Meta Quest 3 yet**.

La sfida segue il gioco di Hintikka tra «per ogni» ed «esiste», nella versione di Andriano, Arzarello, Ferrari e Soldano (PME 48, 2025). / The challenge follows Hintikka's game between "for every" and "there is", in the version of Andriano, Arzarello, Ferrari, and Soldano (PME 48, 2025).

## Avvio / Run

```bash
node tools/dev-server.mjs   # http://localhost:8100/limit-lab-xr/
node --test 'apps/limit-lab-xr/tests/**/*.test.mjs'
```

Il codice è descritto in `CLAUDE.md`, le scelte didattiche in `docs/PLAN.md`. / The code is described in `CLAUDE.md`, the teaching choices in `docs/PLAN.md`.

## Licenza / Licence

MIT, vedi / see `LICENSE`.

Vibecoded with Claude, with <3.
