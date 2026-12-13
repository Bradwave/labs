// Tests for 100% offline PWA readiness: zero external CDNs, shared kit cache integrity,
// root + singular SW coherence, legacy inline SVG icon coverage, and detach-lab TeX→MathML.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync, statSync, existsSync } from "node:fs";
import { join, extname } from "node:path";
import { createRequire } from "node:module";
import { KIT_ROOT, appDir, loadApps } from "../tools/lib.mjs";
import { LEGACY_ICONS, renderLegacyIcon } from "../kit/legacy-icons.js";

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

test("no external CDN, font, or remote script URLs anywhere in root, home, kit, or all 28 labs", () => {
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

test("every static and dynamic .ms icon in the 6 legacy CDN labs exists in kit/legacy-icons.js", () => {
  const slugs = ["attractor-lab", "crackler", "detach-lab", "orbit-lab", "quadrature", "relative-motion-lab"];
  const used = new Set(["play_arrow", "pause", "unfold_less", "unfold_more", "visibility", "visibility_off", "check", "link"]);
  for (const slug of slugs) {
    for (const f of walkCode(appDir(slug))) {
      const txt = readFileSync(f, "utf8");
      for (const m of txt.matchAll(/class=["'][^"']*\bms\b[^"']*["'][^>]*>([a-z0-9_]+)</g)) used.add(m[1]);
    }
  }
  const missing = [...used].filter((name) => !LEGACY_ICONS[name]);
  assert.deepEqual(missing, [], `missing legacy icons: ${missing.join(", ")}`);
  for (const name of used) {
    const svg = renderLegacyIcon(name);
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

test("root suite PWA and all 28 singular lab PWAs share matching kit and per-lab cache names and valid files", () => {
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
  }
});
