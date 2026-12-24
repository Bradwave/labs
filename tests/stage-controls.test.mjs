// Labs · tests/stage-controls.test.mjs
// What a lab writes for its stage (DESIGN.md §4, The stage), so that kit/stage.js can put each thing in its place.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { appDir, loadApps } from "../tools/lib.mjs";

const zone = (html, cls) => {
  // the markup of the first <div class="… cls …">, up to its own closing tag
  const at = html.search(new RegExp(`<div class="(?:[^"]* )?${cls}(?: [^"]*)?"`));
  if (at < 0) return "";
  let depth = 0;
  for (const m of html.slice(at).matchAll(/<(\/?)div\b[^>]*>/g)) {
    depth += m[1] ? -1 : 1;
    if (!depth) return html.slice(at, at + m.index);
  }
  return "";
};
const buttons = (s) => [...s.matchAll(/<button\b[^>]*>/g)].map((m) => m[0]);
const has = (b, cls) => new RegExp(`class="(?:[^"]* )?${cls}[ "]`).test(b);

for (const app of loadApps()) {
  const html = readFileSync(join(appDir(app.slug), "index.html"), "utf8").replace(/<!--.*?-->/gs, "");
  if (!/class="stage card joined"/.test(html)) continue;
  test(`${app.slug}: the parts of the stage`, () => {
    for (const b of buttons(zone(html, "quick"))) assert.ok(has(b, "lg"), `only switches in .quick: ${b}`);
    const bar = zone(html, "toolbar");
    assert.ok(bar, "a toolbar");
    assert.ok(buttons(bar).filter((b) => has(b, "primary")).length <= 1, "one main button");
    for (const b of buttons(bar)) {
      assert.ok(!has(b, "lg"), `a switch in the toolbar: ${b}`);
      assert.doesNotMatch(b, /data-ic="(?:plus|minus|fit|follow|undo|redo)"/, `a tool or a view control in the toolbar: ${b}`);
    }
    const ids = new Set([...html.matchAll(/\bid="([^"]+)"/g)].map((m) => m[1]));
    for (const m of html.matchAll(/\bdata-for="([^"]+)"/g)) assert.ok(ids.has(m[1]), `the legend stands for #${m[1]}, which is not in the page`);
    for (const m of html.matchAll(/\bdata-group="([^"]+)"/g)) assert.match(m[1], /^(rec|run|set|speed|time|look|xr)$/, `an unknown group: ${m[1]}`);
  });
}
