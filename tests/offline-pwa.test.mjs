// Tests for 100% offline PWA readiness: zero external CDNs, shared kit cache integrity,
// root + singular SW coherence, legacy inline SVG icon coverage, and detach-lab TeX→MathML.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync, statSync, existsSync, mkdtempSync, cpSync, rmSync, mkdirSync } from "node:fs";
import { join, extname } from "node:path";
import { tmpdir } from "node:os";
import { createRequire } from "node:module";
import { KIT_ROOT, appDir, loadApps } from "../tools/lib.mjs";
import { LEGACY_ICONS as CRACKLER_ICONS, renderLegacyIcon as renderCracklerIcon } from "../apps/crackler/js/ui/icons.js";
import { stampHtml, stampJs, stampSite } from "../tools/stamp-site.mjs";

const require = createRequire(import.meta.url);
const DetachTex = require(join(KIT_ROOT, "apps/detach-lab/js/tex.js"));

const SKIP_DIRS = new Set([".git", ".github", ".claude", "node_modules", "tests", "test", "docs", "tools", "dist"]);
function walkCode(dir, out = []) {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    const st = statSync(p);
    if (st.isDirectory()) {
      if (!SKIP_DIRS.has(name) && !name.startsWith(".")) walkCode(p, out);
    } else if ([".html", ".css", ".js", ".mjs"].includes(extname(name)) && !/three\.min\.js$|qrcode\.js$/.test(name)) {
      out.push(p);
    }
  }
  return out;
}

test("no external CDN, font, or remote script URLs anywhere in root, home, kit, or all labs", () => {
  const files = [
    join(KIT_ROOT, "index.html"),
    ...walkCode(join(KIT_ROOT, "home")),
    ...walkCode(join(KIT_ROOT, "kit")),
    ...loadApps().flatMap((a) => walkCode(appDir(a.slug))),
  ];
  const bad = [];
  const re = /(<link[^>]+href="https?:|<script[^>]+src="https?:|url\(\s*["']?https?:|from\s+["']https?:|import\(\s*["']https?:|fonts\.googleapis|fonts\.gstatic|cdn\.jsdelivr|cdnjs\.cloudflare|unpkg\.com|esm\.sh)/g;
  for (const f of files) {
    const txt = readFileSync(f, "utf8");
    const m = txt.match(re);
    if (m) bad.push(`${f}: ${m[0]}`);
  }
  assert.deepEqual(bad, []);
});

test("every static and dynamic .ms icon in Crackler exists in its local inline SVG icon map", () => {
  const used = new Set(["play_arrow", "pause", "visibility", "visibility_off", "check", "link"]);
  for (const f of walkCode(appDir("crackler"))) {
    const txt = readFileSync(f, "utf8");
    for (const m of txt.matchAll(/class=["'][^"']*\bms\b[^"']*["'][^>]*>([a-z0-9_]+)</g)) used.add(m[1]);
  }
  const missing = [...used].filter((name) => !CRACKLER_ICONS[name]);
  assert.deepEqual(missing, [], `missing Crackler icons: ${missing.join(", ")}`);
  for (const name of used) {
    const svg = renderCracklerIcon(name);
    assert.ok(svg && svg.startsWith("<svg ") && svg.endsWith("</svg>"), `invalid SVG for ${name}`);
  }
});

test("detach-lab local TeX→MathML renderer converts every formula cleanly with zero leftovers", () => {
  const samples = [
    String.raw`Nel laboratorio $\vec u=\vec v+\vec u'$, quindi $u'_x=x-v$ e $u'_y=y$.`,
    String.raw`$$(x-v)^2+y^2=u'^2\;\Longrightarrow\;y=\sqrt{1{,}234-(x-2{,}5)^2}.$$`,
    String.raw`$$t_{\min}=\frac{50}{3{,}2}=15{,}625\ \mu s,\qquad R\le R_{\min}=\frac{L\,u'}{\sqrt{v^2-u'^2}}=12{,}3\ \text{cm}.$$`,
    String.raw`Per iodio $E=\tfrac12mu^2\approx0{,}0658\,u^2$ keV con $y\le\frac RLx$ e $x_-&lt;x&lt;x_+$.`,
    String.raw`$$x^*=\frac{v^2-u'^2}{v},\quad y^*=\frac{u'\sqrt{v^2-u'^2}}{v},\quad \Delta/4=u'^2(1+k^2)-k^2v^2.$$`,
  ];
  for (const s of samples) {
    const out = DetachTex.renderTexInHtml(s);
    assert.ok(out.includes("<math "), `expected MathML in: ${out}`);
    assert.ok(!out.includes("$"), `leftover $ delimiter in: ${out}`);
    assert.ok(!/\\[a-zA-Z]+/.test(out), `unparsed TeX command in: ${out}`);
  }
});

test("root suite PWA and all singular lab PWAs share matching kit and per-lab cache names and valid files", () => {
  const apps = loadApps();
  assert.ok(existsSync(join(KIT_ROOT, "manifest.webmanifest")), "root manifest.webmanifest missing");
  assert.ok(existsSync(join(KIT_ROOT, "sw.js")), "root sw.js missing");
  assert.ok(existsSync(join(KIT_ROOT, "offline-manifest.json")), "offline-manifest.json missing");
  assert.ok(existsSync(join(KIT_ROOT, "kit/three.min.js")), "shared kit/three.min.js missing");

  const offline = JSON.parse(readFileSync(join(KIT_ROOT, "offline-manifest.json"), "utf8"));
  const rootSw = readFileSync(join(KIT_ROOT, "sw.js"), "utf8");
  assert.ok(rootSw.includes(offline.kitCache), "root sw.js must use offline-manifest kitCache");
  assert.equal(offline.labs.length, apps.length, "offline-manifest must include every app in apps.json");

  for (const f of offline.kitFiles) {
    assert.ok(existsSync(join(KIT_ROOT, f.replace(/^\.\//, ""))), `missing kit file ${f}`);
  }

  for (const app of apps) {
    const dir = appDir(app.slug);
    assert.ok(existsSync(join(dir, "manifest.webmanifest")), `${app.slug}: manifest.webmanifest missing`);
    assert.ok(existsSync(join(dir, "sw.js")), `${app.slug}: sw.js missing`);
    const sw = readFileSync(join(dir, "sw.js"), "utf8");
    const entry = offline.labs.find((l) => l.slug === app.slug);
    assert.ok(entry, `${app.slug} missing from offline-manifest.json`);
    assert.ok(sw.includes(`const APP_CACHE = "${entry.cache}";`), `${app.slug}: APP_CACHE mismatch with root offline-manifest`);
    assert.ok(sw.includes(`const KIT_CACHE = "${offline.kitCache}";`), `${app.slug}: KIT_CACHE mismatch with root offline-manifest`);
    assert.ok(rootSw.includes(`"${app.slug}": "${entry.cache}"`), `${app.slug}: missing from root sw.js LAB_CACHES`);
    for (const rel of entry.files) {
      if (rel.endsWith("/")) continue;
      const local = rel.replace(new RegExp(`^\\./${app.slug}/`), "");
      assert.ok(existsSync(join(dir, local)), `${app.slug}: offline-manifest references missing file ${local}`);
    }
    assert.ok(sw.includes('res.type === "opaqueredirect"'), `${app.slug}: sw.js must pass through opaqueredirect`);
    assert.ok(sw.includes("unredirect("), `${app.slug}: sw.js must unredirect precached responses`);
    assert.ok(sw.includes("[0-9a-f]{10}$"), `${app.slug}: sw.js must match only its own 10-hex cache hash (never sibling -xr caches)`);
    assert.ok(entry.files.some((f) => f.endsWith("/logo.svg")), `${app.slug}: offline-manifest must precache logo.svg`);
  }
  assert.ok(rootSw.includes('res.type === "opaqueredirect"'), "root sw.js must pass through opaqueredirect");
  assert.ok(rootSw.includes("unredirect("), "root sw.js must unredirect precached responses");
});

test("every service worker registration uses updateViaCache: none", () => {
  const kitSrc = readFileSync(join(KIT_ROOT, "kit/kit.js"), "utf8");
  assert.match(kitSrc, /register\("sw\.js",\s*\{\s*updateViaCache:\s*"none"\s*\}\)/);
  for (const app of loadApps()) {
    if (app.kit === true) continue;
    const html = readFileSync(join(appDir(app.slug), "index.html"), "utf8");
    assert.match(html, /register\("sw\.js",\s*\{\s*updateViaCache:\s*"none"\s*\}\)/, `${app.slug}: missing updateViaCache: none`);
  }
});

test("tools/stamp-site.mjs stamps HTML, static/side-effect/dynamic JS imports, worker URLs, apps.json, and three.min.js without touching sw.js", () => {
  const html = [
    '<link rel="manifest" href="manifest.webmanifest">',
    '<link rel="icon" href="favicon.svg">',
    '<link rel="preload" href="apps.json" as="fetch">',
    '<link rel="stylesheet" href="../kit/kit.css">',
    '<script src="../kit/three.min.js"></script>',
    '<script type="module" src="js/main.js"></script>',
    '<script type="module">import { initKit } from "./kit/kit.js"; fetch("apps.json");</script>',
    '<script>navigator.serviceWorker.register("sw.js",{updateViaCache:"none"});</script>',
  ].join("\n");
  const outHtml = stampHtml(html, "abc1234", "3333aaaa");
  assert.ok(outHtml.includes('href="manifest.webmanifest"'));
  assert.ok(outHtml.includes('href="favicon.svg"'));
  assert.ok(outHtml.includes('href="apps.json?v=abc1234"'));
  assert.ok(outHtml.includes('href="../kit/kit.css?v=abc1234"'));
  assert.ok(outHtml.includes('src="../kit/three.min.js?v=3333aaaa"'));
  assert.ok(outHtml.includes('src="js/main.js?v=abc1234"'));
  assert.ok(outHtml.includes('from "./kit/kit.js?v=abc1234"'));
  assert.ok(outHtml.includes('fetch("apps.json?v=abc1234")'));
  assert.ok(outHtml.includes('register("sw.js"'));

  const js = [
    'import { initKit } from "../../kit/kit.js";',
    'import "./constants.js";',
    'export { foo } from "./bar.mjs";',
    'const mod = await import("./adb.js");',
    'const w = new Worker(new URL("./worker.js", import.meta.url), { type: "module" });',
    'fetch("apps.json");',
    'navigator.serviceWorker.register("sw.js");',
  ].join("\n");
  const outJs = stampJs(js, "abc1234");
  assert.ok(outJs.includes('from "../../kit/kit.js?v=abc1234"'));
  assert.ok(outJs.includes('import "./constants.js?v=abc1234"'));
  assert.ok(outJs.includes('from "./bar.mjs?v=abc1234"'));
  assert.ok(outJs.includes('import("./adb.js?v=abc1234")'));
  assert.ok(outJs.includes('new URL("./worker.js?v=abc1234", import.meta.url)'));
  assert.ok(outJs.includes('fetch("apps.json?v=abc1234")'));
  assert.ok(outJs.includes('register("sw.js")'));

  // End-to-end check on a flattened copy of landing + kit + representative labs (kit, XR, legacy, side-effect imports)
  const tmp = mkdtempSync(join(tmpdir(), "labs-stamp-"));
  try {
    for (const f of ["index.html", "demo.html", "logos.html", "sw.js", "offline-manifest.json"]) {
      cpSync(join(KIT_ROOT, f), join(tmp, f));
    }
    cpSync(join(KIT_ROOT, "home"), join(tmp, "home"), { recursive: true });
    cpSync(join(KIT_ROOT, "kit"), join(tmp, "kit"), { recursive: true });
    for (const slug of ["pendulum-lab", "orbit-lab-xr", "quadrature", "detach-lab", "units-lab"]) {
      mkdirSync(join(tmp, slug), { recursive: true });
      cpSync(join(appDir(slug)), join(tmp, slug), { recursive: true });
    }
    const swBefore = readFileSync(join(tmp, "sw.js"), "utf8");
    const appSwBefore = readFileSync(join(tmp, "pendulum-lab/sw.js"), "utf8");
    const res = stampSite(tmp, "deadbee");
    assert.ok(res.htmlCount >= 8);
    assert.ok(res.jsCount >= 30);
    assert.equal(readFileSync(join(tmp, "sw.js"), "utf8"), swBefore, "root sw.js must not be modified");
    assert.equal(readFileSync(join(tmp, "pendulum-lab/sw.js"), "utf8"), appSwBefore, "lab sw.js must not be modified");
    assert.ok(readFileSync(join(tmp, "index.html"), "utf8").includes('src="home/main.js?v=deadbee"'));
    assert.ok(readFileSync(join(tmp, "index.html"), "utf8").includes(`src="kit/three.min.js?v=${res.threeHash}"`));
    assert.ok(readFileSync(join(tmp, "pendulum-lab/index.html"), "utf8").includes('href="../kit/kit.css?v=deadbee"'));
    assert.match(readFileSync(join(tmp, "pendulum-lab/js/main.js"), "utf8"), /from ['"]\.\.\/\.\.\/kit\/kit\.js\?v=deadbee['"]/);
    assert.ok(readFileSync(join(tmp, "orbit-lab-xr/index.html"), "utf8").includes(`src="../kit/three.min.js?v=${res.threeHash}"`));
    assert.ok(readFileSync(join(tmp, "kit/kit.js"), "utf8").includes('import("./qr.js?v=deadbee")'));
    assert.ok(readFileSync(join(tmp, "kit/hand/tracker.js"), "utf8").includes('new URL("./worker.js?v=deadbee", import.meta.url)'));
    assert.ok(readFileSync(join(tmp, "kit/xr/spectator.js"), "utf8").includes('import("./adb.js?v=deadbee")'));
    assert.ok(readFileSync(join(tmp, "quadrature/js/main.js"), "utf8").includes('import "./constants.js?v=deadbee"'));
    assert.ok(readFileSync(join(tmp, "units-lab/js/generator.js"), "utf8").includes('from "../data/contexts.js?v=deadbee"'));
    assert.ok(readFileSync(join(tmp, "detach-lab/index.html"), "utf8").includes('src="js/tex.js?v=deadbee"'));
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
});
