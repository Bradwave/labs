// Metric Lab · strings.test.mjs
// Ensures Italian and English dictionaries share the exact same keys with non-empty values.
import test from "node:test";
import assert from "node:assert/strict";
import STRINGS from "../js/strings.js";

test("it and en have the exact same non-empty keys", () => {
  const itKeys = Object.keys(STRINGS.it).sort();
  const enKeys = Object.keys(STRINGS.en).sort();
  assert.deepEqual(itKeys, enKeys);
  for (const k of itKeys) {
    assert.ok(typeof STRINGS.it[k] === "string" && STRINGS.it[k].length > 0, `empty it.${k}`);
    assert.ok(typeof STRINGS.en[k] === "string" && STRINGS.en[k].length > 0, `empty en.${k}`);
  }
});
