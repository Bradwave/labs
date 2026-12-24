// Pendulum Lab · pictures.js
// The other view as a small picture (kit: stageViews), drawn by the lab itself at that size.
import { drawSmall, stageViews } from '../../kit/stage.js';
import { cur } from './physics.js';
import { draw } from './render.js';
import { LY, S } from './state.js';
import { cam, cv, pic, resize } from './view.js';

const KEEP = ['fluid', 'two', 'coupled', 'drive', 'rotate', 'phone']; // no arrows, names or grid at this size
const INKS = ['--liquid', '--liquid2', '--accent'];

export function initPictures() {
  stageViews({
    playing: () => S.playing,
    inks: { lab: [1.1, INKS], ball: [1.1, INKS] },
    draw: (view, to) =>
      drawSmall(cv, to, {
        ...(view === 'ball' ? { zoom: 2, cy: 0.58 } : { zoom: 1.2, cy: 0.52 }),
        begin() {
          const old = { vt: S.vt, rotK: S.rotK, view: S.view, ly: { ...LY }, cam: { ...cam } };
          pic.on = true;
          for (const k in LY) if (LY[k] === true && !KEEP.includes(k)) LY[k] = false;
          Object.assign(S, { view, vt: view === 'ball' ? 1 : 0, rotK: view === 'ball' && LY.rotate ? 1 : 0 });
          resize();
          return old;
        },
        draw: () => draw(cur()),
        end(old) {
          pic.on = false;
          Object.assign(LY, old.ly);
          Object.assign(S, { vt: old.vt, rotK: old.rotK, view: old.view });
          resize();
          Object.assign(cam, old.cam);
        },
      }),
  });
}
