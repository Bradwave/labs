// Addresses that moved (DESIGN.md, "a link that worked keeps working"): a page that is not a lab any more only takes its
// links to the new one, and its sw.js retires the worker and the cache of the old lab.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";
import vm from "node:vm";
import { execFileSync } from "node:child_process";

const root = new URL("..", import.meta.url);
const read = (p) => readFileSync(new URL(p, root), "utf8");
const MOVED = { "corridor-lab-xr": "limit-lab-xr" };
const slugs = JSON.parse(read("apps.json")).apps.map((a) => a.slug);

for (const [from, to] of Object.entries(MOVED)) {
  test(`${from} → ${to}: the page keeps what follows ? and #`, () => {
    assert.ok(!slugs.includes(from) && slugs.includes(to) && existsSync(new URL(`apps/${to}/index.html`, root)));
    const script = read(`apps/${from}/index.html`).match(/<script>([\s\S]*?)<\/script>/)[1];
    let went = null;
    const location = { search: "?xr=ar", hash: "#p=square&d=0.2", replace: (u) => (went = u) };
    vm.runInNewContext(script, { navigator: {}, location });
    assert.equal(went, `../${to}/?xr=ar#p=square&d=0.2`);
  });

  test(`${from}: the old worker deletes only its own cache and goes`, async () => {
    const on = {}, deleted = [], waits = [];
    let gone = false;
    const caches = { keys: async () => [`${from}-0123456789`, "labs-kit-0123456789", `${to}-0123456789`], delete: async (k) => deleted.push(k) };
    const self = { addEventListener: (n, f) => (on[n] = f), skipWaiting() {}, registration: { unregister: async () => (gone = true) } };
    vm.runInNewContext(read(`apps/${from}/sw.js`), { self, caches });
    on.activate({ waitUntil: (p) => waits.push(p) });
    await Promise.all(waits);
    assert.deepEqual(deleted, [`${from}-0123456789`]);
    assert.ok(gone);
  });
}

test("no file still has the marks of a merge", () => {
  const files = execFileSync("git", ["ls-files", "-z", "*.js", "*.mjs", "*.json", "*.html", "*.css", "*.md", "*.svg", "*.yml", "*.webmanifest", "VERSION"], { cwd: root, encoding: "utf8", maxBuffer: 1 << 26 });
  for (const f of files.split("\0").filter((f) => f && !f.includes("/vendor/") && existsSync(new URL(f, root)))) assert.ok(!/^(<{7} |>{7} )/m.test(read(f)), f);
});
