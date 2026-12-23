// Epicycle Lab · history.js
// Undo and redo: snapshots of the strokes, the images and the sheet. Points are never changed in place, so a snapshot
// only keeps references to them. Pure, no DOM.
const LIMIT = 60;
const copy = (s) => ({ curves: s.curves.map((c) => ({ ...c })), images: s.images.map((m) => ({ ...m })), sheet: { ...s.sheet }, sel: s.sel, img: s.img });
const sameList = (a, b) => a.length === b.length && a.every((p, i) => Object.keys({ ...p, ...b[i] }).every((k) => p[k] === b[i][k]));
const same = (a, b) => sameList(a.curves, b.curves) && sameList(a.images, b.images) && a.sheet.w === b.sheet.w && a.sheet.h === b.sheet.h;

export function createHistory() {
  let list = [],
    at = -1;
  return {
    // what is there now becomes a step, if it differs from the last one
    record(s) {
      if (at >= 0 && same(list[at], s)) {
        list[at].sel = s.sel;
        list[at].img = s.img;
        return false;
      }
      list = list.slice(0, at + 1);
      list.push(copy(s));
      if (list.length > LIMIT) list.shift();
      at = list.length - 1;
      return true;
    },
    // the images arrive after the start: they belong to every step
    addImages(images) {
      for (const s of list) s.images = images.map((m) => ({ ...m })).concat(s.images.filter((m) => !images.some((q) => q.src === m.src)));
    },
    move(dir) {
      if (!list[at + dir]) return null;
      at += dir;
      return copy(list[at]);
    },
    get canUndo() {
      return at > 0;
    },
    get canRedo() {
      return at < list.length - 1;
    },
  };
}
