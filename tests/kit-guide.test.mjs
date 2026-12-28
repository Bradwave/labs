// tests/kit-guide.test.mjs: kit/guide.js, the part that needs no page. The guides themselves are played by tools/browser-test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { checkSteps, kindOf } from "../kit/guide.js";
import { guide } from "../apps/field-lab/js/guide.js";
import STRINGS from "../apps/field-lab/js/strings.js";
const nothing = () => {};
const act = { title: "a", text: "b", done: nothing, show: nothing };
const ask = { title: "a", text: "b", ask: [["x", "x"], ["y", "y"]] };
const why = { title: "a", text: "b" };
const use = { ...act, won: { title: "a", text: "b" } };

test("the kind of a step comes from what it holds", () => {
  assert.deepEqual([act, ask, why, use].map(kindOf), ["do", "ask", "why", "do"]);
});
test("a sound guide has nothing to say", () => {
  assert.deepEqual(checkSteps([act, ask, why, use]), []);
});
test("what is wrong is said", () => {
  const wrong = (steps, has) => checkSteps(steps, has).join("; ");
  assert.match(wrong([use]), /1 steps/);
  assert.match(wrong([act, ask, why, act]), /needs `won`/);
  assert.match(wrong([{ ...act, show: undefined }, use]), /step 1: .*show\(\)/);
  assert.match(wrong([{ ...act, ask: ask.ask }, use]), /not both/);
  assert.match(wrong([{ ...ask, ask: [["x", "x"]] }, use]), /two or three answers/);
  assert.match(wrong([{ title: "a" }, use]), /a title and a text/);
  assert.match(wrong([ask, use], (k) => k !== "y"), /no string "y"/);
});
test("the guide of a box, in both languages", () => {
  for (const words of Object.values(STRINGS)) assert.deepEqual(checkSteps(guide({}).steps, (k) => k in words), []);
});
