// Labs · home/wordmark.js
// The `labs` wordmark is a Newton's cradle (DESIGN.md §2, landing exception). While it swings, the four tiles hang
// on threads that drop from the top of the window; once the row is still they reel back up, one after another
// from `l` to `s`. The `l` tile is drawn back,
// taking the next lab's accent, swings in and strikes; the impulse passes through the row (the `b` tile takes that
// lab's second colour) and the `s` tile swings out. The two ends trade the swing a few times, losing amplitude at
// each strike, and the row comes to rest.
// It plays once on load and again on click; under prefers-reduced-motion the colours change at once.

const NS = "http://www.w3.org/2000/svg";
const DROP = 0.22; // s, a thread dropping from the top of the window
const REEL = 0.32; // s, a thread reeling back up
const STAGGER = 0.06; // s, between one thread and the next
const PULL = 0.35; // s, drawing the first tile back
const QUARTER = 0.24; // s, a quarter swing
const STRIKES = 3; // strikes after the first one, counted while the ends trade the swing
const THETA0 = 0.6; // rad, how far the first tile is drawn back
const LOSS = 0.6; // amplitude kept at each strike

/**
 * @param {HTMLElement} word the h1 with the four letter tiles
 * @param {HTMLElement} layer a fixed element at the top of the window that holds the threads
 * @param {() => boolean} isReduced
 */
export function createWordmark(word, layer, isReduced) {
  const tiles = word ? [...word.querySelectorAll("span")] : [];
  if (tiles.length < 4 || !layer) return { swing: () => false, set() {} };

  const svg = document.createElementNS(NS, "svg");
  svg.setAttribute("class", "word-threads");
  svg.setAttribute("aria-hidden", "true");
  const lines = tiles.map(() => {
    const l = document.createElementNS(NS, "line");
    svg.append(l);
    return l;
  });
  layer.prepend(svg);

  // rest geometry: each tile's pivot (top of the window, above its centre) and its distance below the pivot
  let geo = [];
  function measure() {
    const box = svg.getBoundingClientRect();
    // read the tiles where they hang at rest, without the hover lift
    for (const t of tiles) t.style.transform = "none";
    geo = tiles.map((t) => {
      const r = t.getBoundingClientRect();
      return { x: r.left - box.left + r.width / 2, d: r.top - box.top };
    });
    for (const t of tiles) t.style.transform = "";
  }

  // th: each tile's angle; reach: how much of each thread is out (0 reeled in, 1 down to its tile)
  function pose(th, reach) {
    for (let i = 0; i < tiles.length; i++) {
      const { x, d } = geo[i];
      const a = th[i] || 0;
      const r = reach[i];
      const s = tiles[i].style;
      if (a) {
        s.transition = "none";
        s.transformOrigin = `50% ${-d}px`;
        s.transform = `rotate(${a}rad)`;
      } else {
        s.transform = "";
        s.transformOrigin = "";
        s.transition = "";
      }
      const l = lines[i];
      l.setAttribute("x1", x);
      l.setAttribute("y1", 0);
      l.setAttribute("x2", (x - r * d * Math.sin(a)).toFixed(2));
      l.setAttribute("y2", (r * d * Math.cos(a)).toFixed(2));
    }
  }

  function paint(i, c) {
    tiles[i].style.background = c.bg;
    tiles[i].style.color = c.fg;
  }

  const REST = [0, 0, 0, 0];
  let running = false;
  function rest() {
    measure();
    pose(REST, REST);
  }
  // each thread's reach at time u into a phase of length dur, the threads following one another from `l` to `s`
  const reachAt = (u, dur, f) => tiles.map((_, i) => f(Math.min(1, Math.max(0, (u - i * STAGGER) / dur))));
  const easeOut = (e) => 1 - (1 - e) * (1 - e);
  const reelIn = (e) => 1 - e * e;
  rest();
  window.addEventListener("resize", () => !running && rest());
  document.fonts?.ready.then(() => !running && rest());

  /**
   * Swing the cradle once, bringing in pair = { a: { bg, fg }, b: { bg, fg } }. onStrike(k) runs at each strike.
   * Returns false if a swing is already running.
   */
  function swing(pair, onStrike = null) {
    if (running) return false;
    if (isReduced()) {
      paint(0, pair.a);
      paint(2, pair.b);
      return true;
    }
    rest();
    running = true;
    const DOWN = DROP + 3 * STAGGER; // all four threads are down
    const w = Math.PI / (2 * QUARTER);
    const start = performance.now();
    let lastK = -1;
    let stillAt = 0;
    paint(0, pair.a);
    const step = (now) => {
      const s = (now - start) / 1000;
      if (stillAt) {
        // the row is still: the threads reel back up
        const u = s - stillAt;
        pose(REST, reachAt(u, REEL, reelIn));
        if (u < REEL + 3 * STAGGER) requestAnimationFrame(step);
        else running = false;
        return;
      }
      if (s < DOWN) {
        pose(REST, reachAt(s, DROP, easeOut));
        requestAnimationFrame(step);
        return;
      }
      const t = s - DOWN;
      const th = [0, 0, 0, 0];
      let done = false;
      if (t < PULL) {
        const e = t / PULL;
        th[0] = THETA0 * e * e * (3 - 2 * e);
      } else if (t < PULL + QUARTER) {
        th[0] = THETA0 * Math.cos(w * (t - PULL));
      } else {
        const u = t - PULL - QUARTER;
        const k = Math.floor(u / (2 * QUARTER));
        if (k !== lastK) {
          lastK = k;
          if (k === 0) paint(2, pair.b);
          if (k <= STRIKES) onStrike?.(k);
        }
        if (k >= STRIKES) done = true;
        else {
          const amp = THETA0 * Math.pow(LOSS, k + 1);
          const local = u - k * 2 * QUARTER;
          if (k % 2 === 0) th[3] = -amp * Math.sin(w * local);
          else th[0] = amp * Math.sin(w * local);
        }
      }
      if (done) stillAt = s;
      pose(th, [1, 1, 1, 1]);
      requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
    return true;
  }

  return {
    swing,
    /** set the colours at once (theme changes) */
    set(pair) {
      paint(0, pair.a);
      paint(2, pair.b);
    },
  };
}
