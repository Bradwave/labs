// __NAME__ · tests/model.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import STRINGS from "../js/strings.js";
import { position } from "../js/model.js";

test("Italian and English strings have the same keys", () => {
  assert.deepEqual(Object.keys(STRINGS.it).sort(), Object.keys(STRINGS.en).sort());
});

test("the point stays on its circle", () => {
  for (const t of [0, 1, 7.3]) assert.ok(Math.abs(Math.hypot(...position({ a: 2, v: 1 }, t)) - 2) < 1e-12);
});
