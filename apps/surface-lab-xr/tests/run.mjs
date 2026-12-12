// Surface Lab XR · tests/run.mjs
// Esegue tutti i test del laboratorio (matematica, scene, sonda, anteprime, presa del kit, stringhe). Esegui: node tests/run.mjs
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
const here = dirname(fileURLToPath(import.meta.url));
const files = ["test.js", "test2.js", "test3.js", "test6.js", "test8.js", "test9.js", "test10.js", "grab.test.mjs", "strings.test.mjs"];
let bad = 0;
for (const f of files) {
  const r = spawnSync(process.execPath, [join(here, f)], { encoding: "utf8" });
  const out = (r.stdout || "") + (r.stderr || "");
  if (r.status !== 0) { bad++; console.log(out); }
  console.log((r.status === 0 ? "ok   " : "FAIL ") + f);
}
process.exit(bad ? 1 : 0);
