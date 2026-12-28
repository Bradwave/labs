#!/usr/bin/env node
// Labs · tools/browser-test.mjs
// Opens every lab in headless Chrome, on a desktop and on a phone, and checks that it starts without errors, that
// everything is where it is in the other labs (DESIGN.md §4, §5), and that the main button, the tabs and the settings
// menu can be pressed without errors. CI runs it before deploying.
// Usage: node tools/browser-test.mjs [slug…] [--shots folder] [--jobs 4]
//        --shots also saves a picture of each page, to look at: never commit them (DEFAULTS.md §16)
// Needs Node 22+ and Chrome or Chromium (found in the usual places, or CHROME=/path/to/chrome).
import { spawn } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { KIT_ROOT, loadApps } from "./lib.mjs";

// What a lab does otherwise on purpose; the reason is in its CLAUDE.md, under Exceptions
const OTHERWISE = {
  "units-lab": ["stage"], // a game: no stage, the page scrolls
  "carts-lab": ["console-low", "legend"], // the console is under the carts and over their graphs; the numbers are on the carts
  "motus1d-lab": ["legend"], // the numbers are a table under the graphs, one row per motion
  "force-lab-xr": ["legend"], // a card on the left, away from the gates
  "surface-lab-xr": ["legend"], // no numbers to name: on the right there is the section
};
const SIZES = {
  desktop: { width: 1280, height: 800, mobile: false },
  phone: { width: 390, height: 844, mobile: true },
};
const START = 20000; // ms a lab may take to be ready

const args = process.argv.slice(2);
const option = (name) => {
  const i = args.indexOf(name);
  return i < 0 ? null : args.splice(i, 2)[1];
};
const shots = option("--shots");
const jobs = Number(option("--jobs")) || 4;
const known = loadApps();
const wrong = args.filter((s) => !known.some((a) => a.slug === s));
if (wrong.length) {
  console.error(`No such lab: ${wrong.join(", ")}`);
  process.exit(1);
}
const apps = args.length ? known.filter((a) => args.includes(a.slug)) : known;

const CHROME = [
  process.env.CHROME,
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  "/usr/bin/google-chrome",
  "/usr/bin/chromium",
  "/usr/bin/chromium-browser",
  "/opt/pw-browsers/chromium",
].find((p) => p && existsSync(p));
if (!CHROME) {
  console.error("Chrome not found: set CHROME=/path/to/chrome");
  process.exit(1);
}
if (shots) mkdirSync(shots, { recursive: true });

// ---------- the server and the browser, both on ports the system chooses ----------
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const { createServer } = await import("node:net");
const freePort = () => new Promise((ok) => {
  const s = createServer().listen(0, "127.0.0.1", () => {
    const { port } = s.address();
    s.close(() => ok(port));
  });
});
const port = await freePort();
const server = spawn(process.execPath, [join(KIT_ROOT, "tools/dev-server.mjs"), String(port), "--bind", "127.0.0.1"], { stdio: "ignore" });
const profile = mkdtempSync(join(tmpdir(), "labs-browser-"));
const chrome = spawn(CHROME, ["--headless=new", "--no-sandbox", "--no-first-run", "--no-default-browser-check", "--mute-audio", "--lang=en-US",
  "--disable-background-networking", "--disable-component-update",
  "--enable-unsafe-swiftshader", `--user-data-dir=${profile}`, "--remote-debugging-port=0", "about:blank"], { stdio: ["ignore", "ignore", "pipe"] });
const chromeGone = new Promise((r) => chrome.once("exit", r));

async function connect() {
  const url = await new Promise((ok, no) => {
    let text = "";
    const late = setTimeout(() => no(new Error(`Chrome did not start\n${text}`)), 30000);
    chrome.stderr.on("data", (d) => {
      text += d;
      const m = text.match(/DevTools listening on (ws:\S+)/);
      if (m) clearTimeout(late), ok(m[1]);
    });
    chrome.once("error", no);
  });
  const ws = new WebSocket(url);
  await new Promise((ok, no) => ((ws.onopen = ok), (ws.onerror = () => no(new Error("no connection to Chrome")))));
  let id = 0;
  const waiting = new Map(), heard = new Map(); // heard: session → what to do with its events
  ws.onmessage = (e) => {
    const m = JSON.parse(e.data);
    if (m.id) waiting.get(m.id)?.(m), waiting.delete(m.id);
    else heard.get(m.sessionId)?.(m);
  };
  const send = (method, params = {}, sessionId) => new Promise((ok, no) => {
    const n = ++id;
    waiting.set(n, (m) => (m.error ? no(new Error(`${method}: ${m.error.message}`)) : ok(m.result)));
    ws.send(JSON.stringify({ id: n, method, params, sessionId }));
  });
  return { send, heard, close: () => ws.close() };
}

// ---------- in the page ----------
// where things are, as [left, top, width, height]
function measure() {
  const box = (e) => {
    if (!e) return null;
    const r = e.getBoundingClientRect();
    return r.width && r.height && getComputedStyle(e).visibility !== "hidden" ? [r.x, r.y, r.width, r.height].map(Math.round) : null;
  };
  const one = (s) => [...document.querySelectorAll(s)].map(box).find(Boolean) || null;
  const con = [...document.querySelectorAll(".stage .console")].find(box);
  const pressed = con ? [...con.querySelectorAll("button, select, input")].filter(box) : [];
  const main = con ? [...con.querySelectorAll(".primary")].filter(box) : [];
  return {
    w: innerWidth, h: innerHeight, wide: document.documentElement.scrollWidth,
    word: one(".top .word"), home: one(".top .kit-home"), info: one("#infoBtn"), gear: one("#settingsBtn, .kit-mini button:last-child"),
    stage: one(".stage"), tabs: one(".tabs"), legend: one(".stage .kit-legend"), tools: one(".stage .palette"),
    console: box(con), mains: main.length, mainFirst: !main.length || pressed[0] === main[0] || main[0].contains(pressed[0]),
  };
}
// the main button, every tab, the settings menu
async function press() {
  const rest = () => new Promise((r) => setTimeout(r, 60));
  const seen = (e) => e.getClientRects().length > 0;
  const main = [...document.querySelectorAll(".stage .console .primary")].find(seen);
  if (main) main.click(), await rest(), await rest();
  for (const t of [...document.querySelectorAll(".tabs .tab")].filter(seen)) t.click(), await rest();
  [...document.querySelectorAll("#settingsBtn, .kit-mini button:last-child")].find(seen)?.click();
  await rest();
  return { menu: !!document.querySelector(".menu") && [...document.querySelectorAll(".menu")].some(seen) };
}

// ---------- the rules ----------
function judge(size, m, otherwise) {
  const bad = [];
  const rule = (ok, text) => ok || bad.push(text);
  const right = (b) => b[0] + b[2], low = (b) => b[1] + b[3], mid = (b) => b[0] + b[2] / 2;
  rule(m.wide <= m.w, `the page is ${m.wide - m.w} px wider than the screen`);
  rule(m.gear, "no settings button in sight");
  if (size === "desktop") {
    rule(m.word && m.home && m.info && m.gear, "the header needs the name, ⌂, ⓘ and the gear");
    if (m.word && m.home && m.info && m.gear) {
      rule(right(m.word) < m.home[0] && m.home[0] < m.info[0] && m.info[0] < m.gear[0], "the header is not in the order: name, ⌂, ⓘ, gear");
      rule(m.gear[1] === 14, `the header buttons are at ${m.gear[1]} px from the top, 14 in the other labs`);
    }
  }
  if (otherwise.includes("stage")) return bad;
  rule(m.stage, "no stage");
  if (!m.stage) return bad;
  const s = m.stage;
  if (m.tabs) rule(size === "desktop" ? right(s) <= m.tabs[0] : low(s) <= m.tabs[1] + 1, `the panel is not ${size === "desktop" ? "on the right of" : "under"} the stage`);
  rule(m.mains <= 1, `${m.mains} main buttons in the console`);
  rule(m.console, "no console on the stage");
  if (m.console) {
    const c = m.console;
    rule(c[0] >= s[0] && right(c) <= right(s) + 1 && c[1] >= s[1] && low(c) <= low(s) + 1, "the console is out of the stage");
    rule(Math.abs(mid(c) - mid(s)) <= 4, "the console is not in the middle of the stage");
    if (!otherwise.includes("console-low")) rule(low(c) > s[1] + s[3] * 0.75, "the console is not at the bottom of the stage");
    rule(m.mainFirst, "the main button is not the first of the console");
  }
  if (!otherwise.includes("legend")) rule(m.legend, "no legend on the stage");
  if (m.legend) rule(Math.abs(right(s) - right(m.legend)) <= 24, "the legend is not on the right of the stage");
  if (m.tools) rule(m.tools[0] - s[0] <= 24, "the views and the tools are not on the left of the stage");
  return bad;
}

// ---------- one lab at one size ----------
async function visit(c, app, size) {
  const { width, height, mobile } = SIZES[size];
  const { browserContextId } = await c.send("Target.createBrowserContext"); // storage of its own: always a first visit
  const { targetId } = await c.send("Target.createTarget", { url: "about:blank", browserContextId, width, height });
  const { sessionId } = await c.send("Target.attachToTarget", { targetId, flatten: true });
  const send = (method, params) => c.send(method, params, sessionId);
  const errors = new Set();
  c.heard.set(sessionId, ({ method, params: p }) => {
    if (method === "Runtime.exceptionThrown") errors.add((p.exceptionDetails.exception?.description || p.exceptionDetails.text).split("\n").slice(0, 2).join(" "));
    else if (method === "Runtime.consoleAPICalled" && p.type === "error") errors.add(`console: ${p.args.map((a) => a.value ?? a.description).join(" ")}`);
    else if (method === "Network.responseReceived" && p.response.status >= 400) errors.add(`${p.response.status} ${p.response.url}`);
    else if (method === "Network.requestWillBeSent" && /^https?:/.test(p.request.url) && !p.request.url.startsWith(`http://127.0.0.1:${port}/`)) errors.add(`asks another site: ${p.request.url}`);
  });
  const run = async (expression) => {
    const r = await send("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true });
    if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text);
    return r.result.value;
  };
  const bad = [];
  try {
    await Promise.all([send("Runtime.enable"), send("Page.enable"), send("Network.enable")]);
    await send("Network.setBypassServiceWorker", { bypass: true });
    await send("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 1, mobile });
    if (mobile) await send("Emulation.setTouchEmulationEnabled", { enabled: true });
    await send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-reduced-motion", value: "reduce" }] });
    await send("Page.navigate", { url: `http://127.0.0.1:${port}/${app.slug}/` });
    const t0 = Date.now();
    let ready = false;
    while (!ready && Date.now() - t0 < START) {
      await sleep(100);
      ready = await run(`location.href !== "about:blank" && document.documentElement.classList.contains("kit-ready")`).catch(() => false);
    }
    if (!ready) bad.push(`not ready after ${START / 1000} s`);
    else {
      await sleep(500); // the entrance, and what a lab does once it is there
      bad.push(...judge(size, await run(`(${measure})()`), OTHERWISE[app.slug] || []));
      if (shots) writeFileSync(join(shots, `${app.slug}-${size}.png`), Buffer.from((await send("Page.captureScreenshot")).data, "base64"));
      const { menu } = await run(`(${press})()`);
      if (!menu) bad.push("the settings button opens no menu");
      await sleep(150);
    }
  } catch (e) {
    bad.push(`the test stopped: ${e.message}`);
  }
  c.heard.delete(sessionId);
  await c.send("Target.disposeBrowserContext", { browserContextId }).catch(() => {});
  return [...bad, ...errors];
}

// ---------- all of them ----------
let failed = 0;
try {
  const c = await connect();
  for (let i = 0; ; i++) {
    if (await fetch(`http://127.0.0.1:${port}/apps.json`).then((r) => r.ok, () => false)) break;
    if (i > 50) throw new Error("the preview server did not start");
    await sleep(100);
  }
  const todo = apps.flatMap((app) => Object.keys(SIZES).map((size) => ({ app, size })));
  const total = todo.length;
  await Promise.all(Array.from({ length: jobs }, async () => {
    for (let job; (job = todo.shift()); ) {
      const bad = await visit(c, job.app, job.size);
      if (!bad.length) continue;
      failed++;
      console.log(`✖ ${job.app.slug}, ${job.size}\n${bad.map((b) => `    ${b}`).join("\n")}`);
    }
  }));
  console.log(failed ? `\n${failed} of ${total} pages failed` : `✔ ${total} pages: ${apps.length} labs, ${Object.keys(SIZES).join(" and ")}`);
  c.close();
} catch (e) {
  failed++;
  console.error(`✖ ${e.message}`);
} finally {
  server.kill();
  chrome.kill();
  await Promise.race([chromeGone, sleep(3000)]);
  // Chrome's helpers may still be writing there for a moment. What stays behind is a folder in the system's temporary
  // one: it says nothing about the labs, so it does not fail the test
  try {
    rmSync(profile, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
  } catch (e) {
    console.log(`(left behind: ${profile}, ${e.code})`);
  }
}
process.exitCode = failed ? 1 : 0;
