// Pendulum Lab · guide.js
// The guide (kit/README.md §23): at the lowest point the rod pulls more than the weight, because the ball is turning.
import { initGuide } from '../../kit/guide.js';
import { releaseAngle, rescaleE, resetToRelease } from './interaction.js';
import { cur } from './physics.js';
import { LY, P, S } from './state.js';
import { segSet, setModel, setPlaying, setView, syncBinds, syncG, syncLayers, syncPlanet } from './ui.js';
import { DEG, nf } from './util.js';
import { cam, rbLab, under, w2s } from './view.js';

const snapshot = () => ({ P: { ...P }, LY: { ...LY }, rel: S.rel, view: S.view, speed: S.speed, playing: S.playing });

export function initPendulumGuide(wake) {
  const plain = snapshot(); // the lab as it opens: one pendulum on a rod, no friction
  let rel = null, // the release being watched
    side = 0,
    most = 0,
    last = null; // { a, x, push }: where it started, how many times the weight at the lowest point, whether it was thrown

  function put(s) {
    Object.assign(P, s.P);
    Object.assign(LY, s.LY);
    S.speed = s.speed;
    segSet('#speedSeg', s.speed);
    segSet('#dSeg', P.dDir);
    segSet('#lqSeg', P.liquid);
    segSet('#cpSeg', P.coupled ? 'spring' : 'free');
    setModel(P.model);
    if (S.view !== s.view) setView(s.view);
    syncBinds();
    syncPlanet();
    syncLayers();
    syncG();
    cam.labS = null;
    rescaleE();
  }
  // the ball at an angle, still: held there, or let go at once
  const from = (angle, { on = false, speed = 1, tension = true } = {}) => {
    put({ ...plain, speed, LY: { ...plain.LY, R: tension, two: false, drive: false } });
    releaseAngle(angle, 0, 0);
    setPlaying(on);
    rel = S.rel;
    side = most = 0;
    last = null;
    wake();
  };
  // true when the ball goes through the lowest point; meanwhile it keeps the greatest T, in weights
  function bottom() {
    const o = cur()[0];
    if (S.rel !== rel) [rel, side, most] = [S.rel, 0, 0];
    if (S.held >= 0 || !S.playing) return false;
    most = Math.max(most, o.T / (o.m * P.g));
    const now = Math.sign(o.th),
      through = side && now && now !== side;
    side = now || side;
    return through;
  }
  const start = () => S.rel.pens[0];
  const ball = () => {
    const o = cur()[0],
      [x, y] = w2s(o.x, o.y);
    return { x, y, r: rbLab(0) + 11 };
  };
  let first = null;
  return initGuide({
    minutes: 2,
    save: snapshot,
    restore(s) {
      put(s);
      S.rel = s.rel;
      resetToRelease();
      setPlaying(s.playing);
      wake();
    },
    opened: () => (under.px = 44),
    closed() {
      under.px = 0;
      wake();
    },
    steps: [
      {
        title: 'gd.1.t',
        text: 'gd.1',
        start() {
          from(0, { on: true });
          first = S.rel;
        },
        mark() {
          const b = ball();
          return { ...b, to: [b.x + 105, b.y - 42] };
        },
        tell: () => (S.rel !== first && S.held < 0 && Math.abs(start().om) < 1e-6 ? 'gd.1.slow' : 'gd.1.n'),
        done: () => S.rel !== first && S.held < 0 && Math.abs(start().om) > 1e-6,
        settle: 2600,
        show: () => releaseAngle(15, 2.6, 0),
      },
      {
        title: 'gd.2.t',
        text: 'gd.2',
        start: () => from(60, { tension: false }), // T is the answer: its arrow is not there
        mark: ball,
        ask: [['less', 'gd.2.less'], ['same', 'gd.2.same'], ['more', 'gd.2.more']],
      },
      {
        title: 'gd.3.t',
        text: (said) => (said === 'more' ? 'gd.3.yes' : 'gd.3.no'),
        start: () => from(60, { on: true, speed: 0.25 }),
        ready() {
          if (!bottom()) return false;
          setPlaying(false); // it stays there, with the two arrows to compare
          return true;
        },
      },
      {
        title: 'gd.4.t',
        text: 'gd.4',
        start: () => from(30),
        mark: () => (S.playing && S.held < 0 ? null : ball()),
        tell: () => (!last ? null : last.push ? 'gd.4.push' : ['gd.4.last', { a: nf(last.a, 0), x: nf(last.x, 1) }]),
        done() {
          if (bottom()) last = { a: Math.abs(start().th * DEG), x: most, push: Math.abs(start().om) > 1e-6 };
          return !!last && !last.push && last.x > 2.9 && last.x < 3.1;
        },
        show: () => releaseAngle(90, 0, 0),
        won: { title: 'gd.5.t', text: 'gd.5' },
      },
    ],
  });
}
