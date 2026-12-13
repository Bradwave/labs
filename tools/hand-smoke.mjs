#!/usr/bin/env node
// Labs · tools/hand-smoke.mjs
// Checks kit/hand end to end in headless Chrome with a fake webcam: the vendored model loads (in the worker, and on the
// main thread with --main), detection runs on the camera frames, and stop() ends it. Run it after tools/hand-vendor.mjs.
// A fake webcam shows no hand, so this proves the pipeline, not the tracking: try a hand lab with a real webcam too.
// With VIDEO=/path/clip.y4m (or .mjpeg) Chrome plays that clip as the webcam instead (a clip with a hand: hands > 0).
// Usage: node tools/hand-smoke.mjs [--main] [--two]
// Needs Google Chrome (macOS path below, or CHROME=/path/to/chrome) and Node 22+.
import { spawn } from "node:child_process";
import { mkdtempSync, existsSync, rmSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { KIT_ROOT } from "./lib.mjs";

const CHROME = process.env.CHROME || "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
if (!existsSync(CHROME)) {
  console.error(`Chrome not found at ${CHROME} (set CHROME=/path/to/chrome)`);
  process.exit(1);
}
const args = process.argv.slice(2);
const PORT = 8178, DEBUG = 9278;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const server = spawn(process.execPath, [join(KIT_ROOT, "tools", "dev-server.mjs"), String(PORT), "--bind", "127.0.0.1"], { cwd: KIT_ROOT, stdio: "ignore" });
const profile = mkdtempSync(join(tmpdir(), "labs-hand-"));
const flags = ["--headless=new", "--no-first-run", "--no-default-browser-check", `--user-data-dir=${profile}`, `--remote-debugging-port=${DEBUG}`,
  "--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream", "--enable-unsafe-swiftshader"];
if (process.env.VIDEO) flags.push(`--use-file-for-fake-video-capture=${process.env.VIDEO}`);
const chrome = spawn(CHROME, [...flags, "about:blank"], { stdio: "ignore" });

async function page() {
  for (let i = 0; i < 50; i++) {
    try {
      const p = (await (await fetch(`http://127.0.0.1:${DEBUG}/json/list`)).json()).find((t) => t.type === "page");
      if (p) return p.webSocketDebuggerUrl;
    } catch (e) {}
    await sleep(200);
  }
  throw new Error("Chrome did not start");
}
let code = 1;
try {
  await sleep(600);
  const ws = new WebSocket(await page());
  let id = 0;
  const pending = new Map(), logs = [];
  ws.onmessage = (e) => {
    const m = JSON.parse(e.data);
    if (m.id && pending.has(m.id)) {
      pending.get(m.id)(m);
      pending.delete(m.id);
    } else if (m.method === "Runtime.consoleAPICalled") logs.push(m.params.args.map((a) => a.value ?? a.description).join(" "));
    else if (m.method === "Runtime.exceptionThrown") logs.push("exception: " + m.params.exceptionDetails.exception?.description);
  };
  await new Promise((r) => (ws.onopen = r));
  const send = (method, params = {}) => new Promise((ok) => { const n = ++id; pending.set(n, ok); ws.send(JSON.stringify({ id: n, method, params })); });
  await send("Runtime.enable");
  const q = new URLSearchParams({ worker: args.includes("--main") ? "0" : "1", hands: args.includes("--two") ? "2" : "1" });
  const dom = args.find((a) => a.startsWith("--dom="));
  if (dom) q.set("dom", dom.slice(6));
  await send("Page.navigate", { url: `http://127.0.0.1:${PORT}/tests/fixtures/hand-smoke.html?${q}` });
  let R = null;
  for (let i = 0; i < 120 && !R?.done; i++) {
    await sleep(500);
    const r = await send("Runtime.evaluate", { expression: "JSON.stringify(window.SMOKE || null)", returnByValue: true });
    R = JSON.parse(r.result?.result?.value || "null");
  }
  console.log(JSON.stringify(R, null, 1));
  if (logs.length) console.log("console:\n  " + logs.slice(0, 20).join("\n  "));
  code = R?.done && !R.error && R.after === "off" && R.fps > 0 ? 0 : 1;
  console.log(code ? "✖ hand smoke failed" : "✔ hand smoke passed");
  ws.close();
} finally {
  chrome.kill();
  server.kill();
  await sleep(300);
  rmSync(profile, { recursive: true, force: true });
  process.exitCode = code;
}
