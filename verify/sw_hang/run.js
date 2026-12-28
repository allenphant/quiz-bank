// 更新卡住的模擬測試：node verify/sw_hang/run.js sw.js（每一行都要有 answer，不能有 NO ANSWER）
// Loads a sw.js into a fake service-worker world and checks whether requests ever get an answer.
// Time runs 100x faster (setTimeout ms / 100). Usage: node run.js path/to/sw.js
const vm = require("vm");
const fs = require("fs");
const SCALE = 100;
const swPath = process.argv[2];
const ORIGIN = "https://allenphant.github.io";
const SCOPE = ORIGIN + "/quiz-bank/";

function makeWorld(netRule, src = null, shared = null) {
  const handlers = {};
  const store = shared || new Map(); // cacheName -> Map(key -> body)
  const keyOf = (r) => (typeof r === "string" ? r : r.url);
  const caches = {
    async open(name) {
      if (!store.has(name)) store.set(name, new Map());
      const m = store.get(name);
      return {
        async match(r, opts = {}) {
          const k = keyOf(r);
          if (m.has(k)) return new Response(m.get(k));
          if (opts.ignoreSearch) {
            const base = k.split("?")[0];
            for (const [kk, v] of m) if (kk.split("?")[0] === base) return new Response(v);
          }
          return undefined;
        },
        async put(r, res) { m.set(keyOf(r), await res.clone().text()); },
        async keys() { return [...m.keys()]; }
      };
    },
    async keys() { return [...store.keys()]; },
    async delete(n) { return store.delete(n); },
    async has(n) { return store.has(n); }
  };
  const fetchLog = [];
  const fakeFetch = (r, init = {}) => {
    const url = keyOf(r);
    fetchLog.push(url);
    const rule = netRule(url);
    const signal = init.signal || (r && r.signal);
    return new Promise((resolve, reject) => {
      if (signal) {
        if (signal.aborted) return reject(new DOMException("aborted", "AbortError"));
        signal.addEventListener("abort", () => reject(new DOMException("aborted", "AbortError")));
      }
      if (rule === "hang") return;
      if (rule === "fail") return reject(new TypeError("Failed to fetch"));
      setTimeout(() => resolve(new Response("NEW " + url, { status: 200 })), 5);
    });
  };
  const self = {
    location: new URL(SCOPE + "sw.js"),
    registration: { scope: SCOPE },
    clients: { claim: async () => {}, matchAll: async () => [] },
    skipWaiting: async () => {},
    addEventListener: (t, fn) => { handlers[t] = fn; }
  };
  const ctx = {
    self, caches, fetch: fakeFetch, Request: class { constructor(u, o = {}) { this.url = new URL(u, SCOPE).toString(); Object.assign(this, o); } },
    Response, URL, Headers, AbortController, DOMException, console, Promise,
    setTimeout: (fn, ms) => setTimeout(fn, (ms || 0) / SCALE),
    clearTimeout
  };
  ctx.globalThis = ctx;
  vm.createContext(ctx);
  vm.runInContext(src || fs.readFileSync(swPath, "utf8"), ctx);
  return { handlers, store, caches, fetchLog };
}

async function lifecycle(world) {
  for (const t of ["install", "activate"]) {
    let p = Promise.resolve();
    world.handlers[t]?.({ waitUntil: (x) => { p = x; } });
    await p;
  }
}

async function ask(world, url, mode = "no-cors", limitMs = 60000) {
  let answered = null;
  const ev = {
    request: { method: "GET", url: new URL(url, SCOPE).toString(), mode },
    respondWith: (p) => { answered = p; }
  };
  world.handlers.fetch(ev);
  if (!answered) return "not handled (browser fetches it directly)";
  const t0 = Date.now();
  const out = await Promise.race([
    answered.then(async (r) => `answer ${r.status} "${(await r.clone().text()).slice(0, 40)}"`, (e) => "error " + e),
    new Promise((r) => setTimeout(() => r(null), limitMs / SCALE))
  ]);
  return out ? `${out} after ~${Math.round((Date.now() - t0) * SCALE / 1000)}s` : `NO ANSWER after ${limitMs / 1000}s (page would hang)`;
}

(async () => {
  const cases = [];
  // A: caches were wiped before the reload (old performHardReload), network hangs.
  cases.push(["A navigation, no cache, network hangs", async () => {
    const w = makeWorld(() => "hang");
    return ask(w, "./?r=1", "navigate");
  }]);
  cases.push(["B versioned script, no exact copy, network hangs", async () => {
    const w = makeWorld(() => "hang");
    return ask(w, "./js/app.js?v=20261208.999");
  }]);
  cases.push(["C navigation, no cache, network fails fast", async () => {
    const w = makeWorld(() => "fail");
    return ask(w, "./?r=1", "navigate");
  }]);
  cases.push(["D install while one file hangs (worker never finishes installing?)", async () => {
    const w = makeWorld((u) => (u.includes("app.js") ? "hang" : "ok"));
    let p = Promise.resolve();
    w.handlers.install({ waitUntil: (x) => { p = x; } });
    const done = await Promise.race([p.then(() => true), new Promise((r) => setTimeout(() => r(false), 60000 / SCALE))]);
    return done ? "install finished" : "install NOT finished after 60s";
  }]);
  cases.push(["E installed new version, then reload with network hanging", async () => {
    let hang = false;
    const w = makeWorld(() => (hang ? "hang" : "ok"));
    await lifecycle(w);
    hang = true;
    const nav = await ask(w, "./?r=1", "navigate");
    const ver = (fs.readFileSync(swPath, "utf8").match(/SW_VERSION = "([^"]+)"/) || [])[1] || "";
    const asset = ver.replace(/^(\d{4})\.(\d{2})\.(\d{2})\./, "$1$2$3.");
    const js = await ask(w, `./js/app.js?v=${asset}`);
    return `page: ${nav}; app.js: ${js}`;
  }]);
  cases.push(["F new worker took over while the page was still opening the old version (v.OLD files), network hangs", async () => {
    let hang = false;
    const src = fs.readFileSync(swPath, "utf8");
    const oldSrc = src.replace(/SW_VERSION = "[^"]+"/, 'SW_VERSION = "2026.12.08.100"');
    const store = new Map();
    const wOld = makeWorld(() => (hang ? "hang" : "ok"), oldSrc, store);
    await lifecycle(wOld);
    const wNew = makeWorld(() => (hang ? "hang" : "ok"), src, store);
    await lifecycle(wNew);
    hang = true;
    const r = await ask(wNew, "./js/app.js?v=20261208.100");
    return r + "; caches now: " + [...store.keys()].filter((k) => k.includes("shell")).join(", ");
  }]);
  // v.148 起 KaTeX 和 Supabase 放在自己的 ./lib/
  const SDK = "./lib/supabase-js@2.120.0/dist/umd/supabase.js", CSS = "./lib/katex@0.16.11/dist/katex.min.css";
  const oldCdn = () => new Map([["quiz-bank-cdn-v2", new Map([
    ["https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.120.0", "OLD SDK"],
    ["https://cdn.jsdelivr.net/npm/katex@0.16.11/dist/katex.min.css", "OLD CSS"]])]]);
  cases.push(["G libraries: installed, then offline", async () => {
    let off = false;
    const w = makeWorld(() => (off ? "fail" : "ok"));
    await lifecycle(w);
    off = true;
    return `sdk: ${await ask(w, SDK)}; css: ${await ask(w, CSS)}; asked jsdelivr: ${w.fetchLog.some((u) => u.includes("jsdelivr"))}`;
  }]);
  cases.push(["H update from v.147 while ./lib/ can't be reached: the copies on the device are kept", async () => {
    const w = makeWorld((u) => (u.includes("/lib/") ? "fail" : "ok"), null, oldCdn());
    await lifecycle(w);
    return `sdk: ${await ask(w, SDK)}; css: ${await ask(w, CSS)}`;
  }]);
  cases.push(["I first visit, libraries not on the device, network hangs", async () => ask(makeWorld(() => "hang"), SDK)]);
  for (const [name, fn] of cases) console.log(`${name}: ${await fn()}`);
  process.exit(0);
})();
