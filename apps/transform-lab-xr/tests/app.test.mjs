// Transform Lab XR · tests/app.test.mjs
// Put tests for the pure maths and physics modules here. Run: node --test tests/
import { test } from "node:test";
import assert from "node:assert/strict";
import STRINGS from "../js/strings.js";

test("Italian and English strings have the same keys, none empty", () => {
  assert.deepEqual(Object.keys(STRINGS.it).sort(), Object.keys(STRINGS.en).sort());
  for (const l of ["it", "en"]) for (const [k, v] of Object.entries(STRINGS[l])) assert.ok(v.trim(), `${l}.${k}`);
});
