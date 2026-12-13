// Corridor Lab XR · tests/app.test.mjs
// Test di coerenza per stringhe IT/EN, chiavi dei preset e attributi data-i18n in index.html.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import STRINGS from "../js/strings.js";
import { PRESETS } from "../js/limit.js";

const dir = dirname(fileURLToPath(import.meta.url));
const html = readFileSync(join(dir, "..", "index.html"), "utf8");

test("Italian and English strings have the same keys, none empty", () => {
  assert.deepEqual(Object.keys(STRINGS.it).sort(), Object.keys(STRINGS.en).sort());
  for (const l of ["it", "en"]) {
    for (const [k, v] of Object.entries(STRINGS[l])) {
      assert.ok(typeof v === "string" && v.trim(), `${l}.${k}`);
    }
  }
});

test("every preset has matching IT/EN label and didactic question in strings.js", () => {
  for (const p of PRESETS) {
    for (const l of ["it", "en"]) {
      assert.ok(STRINGS[l]["pr." + p.id], `missing ${l}.pr.${p.id}`);
      assert.ok(STRINGS[l]["pq." + p.id], `missing ${l}.pq.${p.id}`);
    }
  }
});

test("every non-kit data-i18n key in index.html exists in strings.js", () => {
  const keys = [...html.matchAll(/data-i18n(?:-[a-z]+)?="([^"]+)"/g)].map((m) => m[1]);
  assert.ok(keys.length > 0);
  for (const k of keys) {
    if (k.startsWith("kit.")) continue;
    assert.ok(STRINGS.it[k], `index.html references missing key it.${k}`);
    assert.ok(STRINGS.en[k], `index.html references missing key en.${k}`);
  }
});

test("desktop page declares the 3 canonical tabs matching XRWindow", () => {
  const tabs = [...html.matchAll(/data-tab="([^"]+)"/g)].map((m) => m[1]);
  assert.deepEqual(tabs, ["challenge", "stage", "strategy"]);
});
