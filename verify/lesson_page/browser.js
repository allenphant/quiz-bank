/*
 * 在 Chrome headless 裡打開真正的 App，資料用 fake_supabase.js，不連雲端。run.js 和 shots.js 共用。
 * No packages needed (Node 22+). Chrome may only reach this computer and Google Fonts.
 */
const fs = require("fs"), path = require("path"), http = require("http"), os = require("os");
const { spawn } = require("child_process");
const root = path.resolve(__dirname, "../..");
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".svg": "image/svg+xml", ".woff2": "font/woff2", ".png": "image/png", ".webmanifest": "application/json" };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function launch() {
  const world = { role: "teacher", tables: {}, net: {} };
  const server = http.createServer((req, res) => {
    const name = decodeURIComponent(new URL(req.url, "http://x").pathname);
    const file = path.join(root, name === "/" ? "index.html" : name);
    if (!file.startsWith(root) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) { res.writeHead(404); res.end(); return; }
    let body = fs.readFileSync(file);
    if (file.endsWith("index.html")) {
      const data = JSON.stringify(world).replace(/</g, "\\u003c");
      const fake = `<script>window.__FAKE__ = ${data}; navigator.serviceWorker.register = () => Promise.reject(new Error("off")); localStorage.setItem("quiz_dock_tour_seen_v1", "1"); window.__ERR__ = []; addEventListener("error", (e) => __ERR__.push(e.message)); addEventListener("unhandledrejection", (e) => __ERR__.push(String(e.reason?.stack || e.reason)));</script><script src="./verify/lesson_page/fake_supabase.js"></script>`;
      body = String(body).replace(/<script src="\.\/lib\/supabase-js[^>]*><\/script>/, () => fake);
      if (!body.includes("__FAKE__")) throw new Error("index.html: the Supabase script was not found");
    }
    res.writeHead(200, { "Content-Type": TYPES[path.extname(file)] || "application/octet-stream", "Cache-Control": "no-store" });
    res.end(body);
  });
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  const base = `http://127.0.0.1:${server.address().port}/`;
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "lesson-page-"));
  const chrome = spawn(process.env.CHROME || "google-chrome", ["--headless=new", "--remote-debugging-port=0", `--user-data-dir=${dir}`, "--no-first-run", "--disable-gpu", "--hide-scrollbars",
    "--host-resolver-rules=MAP * ~NOTFOUND , EXCLUDE 127.0.0.1 , EXCLUDE fonts.googleapis.com , EXCLUDE fonts.gstatic.com", "about:blank"], { stdio: ["ignore", "ignore", "pipe"] });
  process.on("exit", () => chrome.kill()); // also when a test stops halfway
  const wsUrl = await new Promise((ok, bad) => {
    let text = "";
    chrome.stderr.on("data", (d) => { text += d; const m = /DevTools listening on (ws:\S+)/.exec(text); if (m) ok(m[1]); });
    chrome.on("exit", () => bad(new Error(`Chrome did not start: ${text.slice(-300)}`)));
  });
  const targets = await (await fetch(`http://${new URL(wsUrl).host}/json`)).json();
  const ws = new WebSocket(targets.find((t) => t.type === "page").webSocketDebuggerUrl);
  await new Promise((r) => { ws.onopen = r; });
  let n = 0;
  const waiting = new Map();
  ws.onmessage = (e) => { const m = JSON.parse(e.data); const w = waiting.get(m.id); if (w) { waiting.delete(m.id); m.error ? w[1](new Error(m.error.message)) : w[0](m.result); } };
  const send = (method, params = {}) => new Promise((ok, bad) => { const id = ++n; waiting.set(id, [ok, bad]); ws.send(JSON.stringify({ id, method, params })); });
  await send("Page.enable");
  const page = {
    world, send, sleep,
    async size(width, height, dark = false) {
      await send("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 1, mobile: width < 640 });
      await send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-color-scheme", value: dark ? "dark" : "light" }] });
    },
    async eval(fn, ...args) {
      const r = await send("Runtime.evaluate", { expression: `(${fn})(...${JSON.stringify(args)})`, awaitPromise: true, returnByValue: true, userGesture: true });
      if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text);
      return r.result.value;
    },
    async until(what, fn, ...args) {
      for (const t = Date.now(); Date.now() - t < 9000;) { try { const v = await page.eval(fn, ...args); if (v) return v; } catch (_) {} await sleep(40); }
      throw new Error(`沒等到：${what}；${JSON.stringify(await page.eval(() => window.__ERR__))}`);
    },
    // A fresh start of the app. keep: with the cloud's tables as they are now.
    async start({ keep = false, wipe = !keep, device = {} } = {}) {
      if (keep) world.tables = await page.eval(() => window.__FAKE__.tables);
      await send("Page.navigate", { url: `${base}manifest.webmanifest` });
      await sleep(150);
      if (wipe) await send("Storage.clearDataForOrigin", { origin: base.slice(0, -1), storageTypes: "all" });
      await page.eval((d) => localStorage.setItem("quiz_bank_device_settings_v1", JSON.stringify(d)), device);
      await send("Page.navigate", { url: base });
      await page.until("首頁", () => document.querySelector("#viewSubjects.active .enter-sub-btn"));
    },
    visible: (sel) => page.eval((s) => [...document.querySelectorAll(s)].some((e) => e.getClientRects().length > 0), sel),
    text: (sel) => page.eval((s) => document.querySelector(s)?.textContent.replace(/\s+/g, " ").trim() ?? null, sel),
    async click(sel) {
      await page.until(`可以按的 ${sel}`, (s) => [...document.querySelectorAll(s)].some((e) => e.getClientRects().length > 0), sel);
      await page.eval((s) => [...document.querySelectorAll(s)].find((e) => e.getClientRects().length > 0).click(), sel);
      await sleep(120);
    },
    // The Pencil draws a short line inside an element.
    async pen(sel, { dx = 60, dy = 8, type = "pen", x: X = 40, y: Y = 14 } = {}) {
      const at = await page.eval(async (s) => { const e = document.querySelector(s); e.scrollIntoView({ block: "center" }); await new Promise((r) => setTimeout(r, 120)); const r = e.getBoundingClientRect(); return [r.left, r.top]; }, sel);
      const ev = (t, i) => send("Input.dispatchMouseEvent", { type: t, x: at[0] + X + dx * i / 6, y: at[1] + Y + dy * i / 6, button: "left", buttons: 1, clickCount: 1, pointerType: type });
      await ev("mousePressed", 0);
      for (let i = 1; i <= 6; i++) await ev("mouseMoved", i);
      await ev("mouseReleased", 6);
      await sleep(60);
    },
    async back() { await page.eval(() => history.back()); await sleep(500); await page.eval(() => document.dispatchEvent(new PointerEvent("pointerup", { pointerType: "touch", bubbles: true }))); await sleep(100); },
    async shot(file, full = false) {
      const r = await send("Page.captureScreenshot", { format: "png", captureBeyondViewport: full });
      fs.writeFileSync(file, Buffer.from(r.data, "base64"));
    },
    async close() { ws.close(); chrome.kill(); server.close(); await sleep(300); fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5 }); }
  };
  return page;
}
module.exports = { launch, sleep };
