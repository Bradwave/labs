// Tests for kit/controls.js, its types in kit/schema.js, and the density of canvases (Kit 1.4)
import { test } from "node:test";
import assert from "node:assert/strict";
import { snap, share, wrap, dragUnits, keyValue, NUMERIC, COMPOSITE, BUILD } from "../kit/controls.js";
import { defaultState, changedControls, encodeSchemaState, decodeSchemaState, toXRItems } from "../kit/schema.js";
import { pixelRatio } from "../kit/kit.js";

const c = { id: "a", type: "dial", min: -2, max: 3, step: 0.25, default: 1 };

test("snap: on the step counted from min, inside the limits, no rounding dust", () => {
  assert.equal(snap(c, 1.1), 1);
  assert.equal(snap(c, 1.13), 1.25);
  assert.equal(snap(c, 9), 3);
  assert.equal(snap(c, -9), -2);
  assert.equal(snap({ min: 0, max: 1, step: 0.1 }, 0.30000000000000004), 0.3);
  assert.equal(share(c, 0.5), 0.5);
  assert.equal(share({ min: 1, max: 1 }, 1), 0);
});
test("wrap: an angle comes back between its limits", () => {
  const t = { min: -180, max: 180 };
  assert.equal(wrap(t, 190), -170);
  assert.equal(wrap(t, -190), 170);
  assert.equal(wrap({ min: 0, max: 360 }, 725), 5);
});
test("drag: right is more, a small range has visible steps, a large one is fine when slow", () => {
  assert.ok(dragUnits(c, 20) > 0 && dragUnits(c, -20) < 0);
  assert.equal(dragUnits(c, 14), 0.25); // 20 steps: 14 px each
  const big = { min: 0, max: 100, step: 0.001 };
  assert.ok(dragUnits(big, 10, 0.02) < dragUnits(big, 10, 2) / 10);
});
test("keys: arrows, Shift, pages, ends; others are not taken", () => {
  assert.equal(keyValue(c, 1, { key: "ArrowUp" }), 1.25);
  assert.equal(keyValue(c, 1, { key: "ArrowLeft" }), 0.75);
  assert.equal(keyValue(c, -1, { key: "ArrowUp", shiftKey: true }), 1.5);
  assert.equal(keyValue(c, 1, { key: "PageUp" }), 1.5);
  assert.equal(keyValue(c, 1, { key: "Home" }), -2);
  assert.equal(keyValue(c, 1, { key: "End" }), 3);
  assert.equal(keyValue(c, 1, { key: "x" }), null);
  assert.equal(keyValue({ min: 0, max: 360, step: 5, turn: true }, 0, { key: "ArrowDown" }), 355);
});
test("every type has its builder", () => {
  for (const k of [...COMPOSITE, ...NUMERIC.filter((q) => q !== "slider")]) assert.equal(typeof BUILD[k], "function", k);
});
test("schema: new types go in links like sliders; a formula holds nothing", () => {
  const schema = [
    { id: "eq", type: "formula", parts: () => ["y = ", { id: "m" }, "x"] },
    { id: "m", within: "eq", type: "slider", label: "m", min: -5, max: 5, step: 0.5, default: 1 },
    { id: "d", type: "dial", turn: true, label: "d", min: 0, max: 360, step: 1, default: 0 },
    { id: "n", type: "stepper", label: "n", min: 1, max: 9, step: 1, default: 3 },
  ];
  const s = defaultState(schema);
  assert.deepEqual(s, { m: 1, d: 0, n: 3 });
  Object.assign(s, { m: -2, d: 90, n: 5 });
  assert.equal(encodeSchemaState(schema, s), "m=-2&d=90&n=5");
  assert.deepEqual(decodeSchemaState(schema, "#m=-2&d=90&n=5&eq=7").state, s);
  assert.equal(decodeSchemaState(schema, "#n=99").state.n, 9);
  assert.deepEqual(changedControls(schema, s).map((q) => q.id), ["m", "d", "n"]);
  assert.ok(toXRItems(schema, s, () => {}).every((q) => q.id !== "eq"));
  const typed = [{ id: "lvl", type: "seg", options: [{ v: 0, label: "a" }, { v: 2, label: "b" }], default: 0 }];
  assert.strictEqual(decodeSchemaState(typed, "#lvl=2").state.lvl, 2);
});
test("canvases use all the pixels of a phone, fewer only when they are huge", () => {
  const was = Object.getOwnPropertyDescriptor(globalThis, "devicePixelRatio");
  Object.defineProperty(globalThis, "devicePixelRatio", { value: 3, configurable: true });
  assert.equal(pixelRatio(370, 720), 3);
  assert.equal(pixelRatio(370, 720, 2), 2);
  assert.ok(pixelRatio(2000, 1200) >= 2 && pixelRatio(2000, 1200) < 3);
  if (was) Object.defineProperty(globalThis, "devicePixelRatio", was);
  else delete globalThis.devicePixelRatio;
});
