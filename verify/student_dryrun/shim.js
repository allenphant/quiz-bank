/*
  Dry run page (one.html, made by build.py): the real app from this branch, the real supabase-js, and a stand-in
  server in the page itself (backend.js). Signed in as a made-up student; the live project is never
  called: the address below does not exist, and anything else that looks like Supabase is refused.
    #k=<key>                 opens the packed questions (seed.enc.json)
    ?as=1|3|9                student 1 (化學), 3 (化學 + 物理) or the made-up teacher;  ?reset=1 starts over
    ?big=5000                adds that many copied 試寫 questions in made-up subjects (big.js)
    ?run=six                 walks the app by itself and prints what it saw (rounds.js)
  Keys: F8 = check this screen, F9 = sign in as the made-up student (from the sign-in page).
*/
(() => {
  const HOST = "dryrun.invalid", URL_ = "https://" + HOST;
  const qs = new URLSearchParams(location.search);
  const km = /k=([\w-]+)/.exec(location.hash);
  if (km) { sessionStorage.setItem("dry_k", km[1]); }
  const who = { 3: 3, 9: 9 }[qs.get("as")] || 1;
  const UID = "00000000-0000-4000-8000-00000000000" + who;
  const EMAIL = { 1: "test01@example.com", 3: "phys@example.com", 9: "teacher@example.com" }[who];
  const TOKEN_KEY = "sb-dryrun-auth-token";
  const log = (window.__DRY_LOG__ = []);
  const note = (kind, x) => log.push({ kind, at: new Date().toISOString().slice(11, 19), x: typeof x === "string" ? x : JSON.stringify(x) });
  window.addEventListener("error", (e) => note("js error", (e.message || "resource") + " " + (e.filename || e.target?.src || "") + ":" + (e.lineno || "")), true);
  window.addEventListener("unhandledrejection", (e) => note("unhandled", String(e.reason?.stack || e.reason).slice(0, 400)));
  for (const k of ["error", "warn"]) { const o = console[k]; console[k] = (...a) => { note("console." + k, a.map((x) => x?.message || (typeof x === "string" ? x : JSON.stringify(x))).join(" ").slice(0, 300)); o.apply(console, a); }; }
  // No service worker here (offline start is tested by verify/sw_hang); a reminder card still needs one that is "ready".
  try {
    const reg = { pushManager: { getSubscription: async () => null, subscribe: async () => { throw new Error("no push in the dry run"); } }, showNotification: async () => {}, addEventListener() {}, update: async () => {} };
    navigator.serviceWorker.register = () => Promise.reject(new Error("off in the dry run"));
    Object.defineProperty(navigator.serviceWorker, "ready", { value: Promise.resolve(reg) });
  } catch (_) {}

  const b64 = (s) => btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  const signIn = () => {
    const now = Math.floor(Date.now() / 1000);
    const jwt = b64('{"alg":"HS256","typ":"JWT"}') + "." + b64(JSON.stringify({ sub: UID, role: "authenticated", exp: now + 864000 })) + ".x";
    localStorage.setItem(TOKEN_KEY, JSON.stringify({ access_token: jwt, refresh_token: "x", token_type: "bearer", expires_in: 864000, expires_at: now + 864000, user: { id: UID, email: EMAIL, aud: "authenticated", role: "authenticated", app_metadata: {}, user_metadata: {}, created_at: "2026-12-24T00:00:00Z" } }));
  };
  const stamp = "dry_started_v1";
  if (qs.get("reset") === "1" || !localStorage.getItem(stamp)) {
    Object.keys(localStorage).forEach((k) => localStorage.removeItem(k));
    localStorage.setItem(stamp, String(Date.now()));
    indexedDB.deleteDatabase("chem_quiz_offline_v1"); // left by an earlier test page on the same address
    signIn();
  }
  // ?run= as somebody else than last time: same made-up database, other person.
  if (qs.get("run")) { try { if (JSON.parse(localStorage.getItem(TOKEN_KEY)).user.id !== UID) signIn(); } catch (_) { signIn(); } }
  window.__DRY_CONFIG__ = () => { window.CHEM_CONFIG.SUPABASE_URL = URL_; window.CHEM_CONFIG.SUPABASE_ANON_KEY = "dryrun"; };

  const realFetch = window.fetch.bind(window);
  async function seedJson() {
    const k = sessionStorage.getItem("dry_k");
    const raw = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
    const box = JSON.parse(document.getElementById("drySeed").textContent);
    const key = await crypto.subtle.importKey("raw", raw(k.replace(/-/g, "+").replace(/_/g, "/")), "AES-GCM", false, ["decrypt"]);
    const gz = await crypto.subtle.decrypt({ name: "AES-GCM", iv: raw(box.iv) }, key, raw(box.data));
    return JSON.parse(await new Response(new Blob([gz]).stream().pipeThrough(new DecompressionStream("gzip"))).text());
  }
  let backend = null;
  const ready = () => backend || (backend = (async () => {
    const { PGlite } = await import(new URL("verify/student_dryrun/vendor/pglite/index.js", document.baseURI).href);
    const { makeBackend } = await import("data:text/javascript;base64," + window.__DRY_BE__);
    const name = "idb://qb-dry-" + localStorage.getItem(stamp);
    const db = new PGlite(name, { relaxedDurability: true });
    const seeded = (await db.query("select to_regclass('public.vocab_words') is not null ok")).rows[0].ok;
    const be = await makeBackend(db, seeded ? {} : await seedJson(), { onLog: (x) => note("db refused", x) });
    // Only 700 of the 5862 words are in the seed: give each word distractors that are here too,
    // or the options list comes out short and the answer's position is wrong (a stand-in fault, not the app's).
    const short = "exists (select 1 from unnest(v.mean_d) d where not exists (select 1 from vocab_words x where x.id = d))";
    if ((await db.query(`select count(*)::int n from vocab_words v where ${short}`)).rows[0].n) {
      await db.exec(`update vocab_words v set mean_d = (select array_agg(id) from (select x.id from vocab_words x where x.id <> v.id and x.pos = v.pos and x.zh <> v.zh order by md5(x.id || v.id) limit 3) t)
        where ${short} and (select count(*) from vocab_words x where x.id <> v.id and x.pos = v.pos and x.zh <> v.zh) >= 3;
        update vocab_words v set is_active = false, mean_d = array[v.id,v.id,v.id] where ${short};
        delete from vocab_daily; delete from vocab_progress;`);
    }
    const big = Number(qs.get("big")) || 0;
    if (big) note("stand-in", "big bank made in " + (await window.__DRY_BIG__(db, big)) + " ms");
    if (qs.get("drafts") === "1") await window.__DRY_DRAFTS__(db);
    window.__DRY_DB__ = be;
    return be;
  })().catch((e) => { note("stand-in failed", String(e?.stack || e)); throw e; }));
  window.fetch = async (input, init = {}) => {
    const url = typeof input === "string" ? input : input.url || String(input);
    if (/supabase\.co/.test(url)) { note("BLOCKED live address", url); throw new TypeError("Failed to fetch"); }
    if (!url.startsWith(URL_)) return realFetch(input, init);
    if (window.__DRY_OFFLINE__) throw new TypeError("Failed to fetch");
    const headers = {};
    new Headers(init.headers || input.headers || {}).forEach((v, k) => { headers[k] = v; });
    const m = /^Bearer (.+)$/.exec(headers.authorization || "");
    let uid = null;
    try { uid = JSON.parse(atob(m[1].split(".")[1])).sub; } catch (_) {}
    const be = await ready();
    const r = await be.handle({ method: (init.method || "GET").toUpperCase(), url, headers, body: init.body, uid });
    if (/question_attempts|token_ledger/.test(url) && (init.method === "PATCH" || init.method === "POST" || /answer_question/.test(url))) note("req", (init.method || "GET") + " " + url.split("/rest/v1/")[1].slice(0, 60) + " | " + String(init.body || "").slice(0, 110) + " | " + (/"updated_at":"[^"]+"/.exec(r.body || "")?.[0] || "") + (/"created_at":"[^"]+"/.exec(r.body || "")?.[0] || "") + " " + r.status + " " + String(r.body || "").length);
    return new Response(r.status === 204 ? null : r.body, { status: r.status, headers: r.headers });
  };
  // Realtime has no stand-in: the socket just never opens.
  const WS = window.WebSocket;
  window.WebSocket = function (u, p) {
    if (!String(u).includes(HOST)) return new WS(u, p);
    const s = new EventTarget(); Object.assign(s, { readyState: 0, send() {}, close() {}, binaryType: "blob" }); return s;
  };
  Object.assign(window.WebSocket, { CONNECTING: 0, OPEN: 1, CLOSING: 2, CLOSED: 3 });

  // ---- F8: what is wrong with this screen, measured ----
  const label = (el) => (el.tagName.toLowerCase() + (el.id ? "#" + el.id : "") + (el.classList.length ? "." + [...el.classList].slice(0, 3).join(".") : "") + " 「" + (el.getAttribute("aria-label") || el.textContent || "").trim().replace(/\s+/g, " ").slice(0, 24) + "」");
  function audit() {
    const W = document.documentElement.clientWidth, out = [];
    const seen = (el) => { const r = el.getBoundingClientRect(); if (!r.width || !r.height) return null; const c = getComputedStyle(el); if (c.visibility === "hidden" || c.display === "none" || Number(c.opacity) === 0) return null; return r; };
    out.push(`screen ${W}x${innerHeight} view=${document.querySelector(".view-screen.active")?.id} v=${window.CHEM_CONFIG?.APP_VERSION}`);
    out.push(`page width ${document.documentElement.scrollWidth} (${document.documentElement.scrollWidth > W + 1 ? "SCROLLS SIDEWAYS" : "ok"})`);
    const all = [...document.body.querySelectorAll("*")].filter((e) => !e.closest("#dryOut") && !e.closest("svg") );
    let off = 0, clip = 0, small = 0;
    for (const el of all) {
      const inK = el.closest(".katex");
      if (inK) continue;
      const r = seen(el); if (!r) continue;
      const cs = getComputedStyle(el);
      const btn = el.matches("button,a[href],input,select,[role=button],[role=menuitem]");
      if (btn && r.bottom > 0 && r.top < innerHeight && (r.right > W + 2 || r.left < -2) && off < 12) { off++; out.push(`OFF SCREEN x ${Math.round(r.left)}..${Math.round(r.right)} ${label(el)}`); }
      if (btn && el.tagName !== "INPUT" && (r.height < 30 || r.width < 28) && small < 14) { small++; out.push(`small ${Math.round(r.width)}x${Math.round(r.height)} ${label(el)}`); }
      if ((cs.overflowX === "hidden" || cs.textOverflow === "ellipsis") && el.scrollWidth > el.clientWidth + 2 && el.clientWidth > 0 && el.children.length < 3 && el.textContent.trim() && clip < 14) { clip++; out.push(`cut text ${el.clientWidth}/${el.scrollWidth} ${label(el)} full=${el.textContent.trim().slice(0, 60)}`); }
    }
    out.push(`formulas ${document.querySelectorAll(".katex").length}, broken ${document.querySelectorAll(".katex-error").length}`);
    const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT); let n, raw = [];
    while ((n = w.nextNode())) { if (n.parentElement.closest(".katex,script,style,#dryOut,textarea")) continue; if (/\$|\\[a-zA-Z]{2,}/.test(n.data)) raw.push(n.data.trim().slice(0, 60)); }
    out.push(`leftover formula source ${raw.length} ${raw.slice(0, 5).join(" | ")}`);
    out.push("log " + log.length); log.slice(-25).forEach((l) => out.push(`${l.at} ${l.kind}: ${l.x.slice(0, 260)}`));
    return out;
  }
  window.__DRY_AUDIT__ = audit;
  // How long the page itself is busy (no reading by a test tool counted before it).
  try { new PerformanceObserver((l) => { for (const e of l.getEntries()) if (e.duration > 600) note("busy", Math.round(e.duration) + " ms, cards " + document.querySelectorAll("#questionDocStack .q-card").length + ", canvases " + document.querySelectorAll("canvas").length); }).observe({ type: "longtask", buffered: true }); } catch (_) {}
  // Keeps the page's text description short: formulas are measured by F8/F6, not read out one letter at a time.
  new MutationObserver((ms) => { for (const m of ms) for (const n of m.addedNodes) if (n.nodeType === 1) { if (n.matches(".katex")) n.setAttribute("aria-hidden", "true"); n.querySelectorAll?.(".katex").forEach((k) => k.setAttribute("aria-hidden", "true")); } }).observe(document, { childList: true, subtree: true });

  // ---- F6: walk every open group of the chapter on screen, open everything, measure it ----
  const nap = (ms) => new Promise((r) => setTimeout(r, ms));
  async function sweep() {
    const res = [], t0 = Date.now();
    let cards = 0, k = 0;
    for (let g = 0; g < 40; g++) {
      await nap(700);
      for (const b of document.querySelectorAll('#questionDocStack [data-assist-toggle][aria-expanded="false"]')) { b.click(); await nap(20); }
      for (const c of document.querySelectorAll("#questionDocStack .q-card")) { if (c.querySelector("[data-sol-panel]")?.classList.contains("hidden")) { c.querySelector('[data-action="reveal"]')?.click(); await nap(120); const y = c.querySelector("[data-reveal-confirm]:not(.hidden) [data-action='reveal-confirm']"); if (y) { y.click(); await nap(200); } } }
      await nap(700);
      const title = document.querySelector("#viewWorkspace .topbar")?.textContent.replace(/\s+/g, " ").match(/\d+ \/ \d+・.*/)?.[0] || "group " + g;
      for (const c of document.querySelectorAll("#questionDocStack .q-card")) {
        cards++;
        const id = c.querySelector(".q-card-header strong")?.textContent, C = c.getBoundingClientRect(), z = C.width / (c.offsetWidth || C.width), bad = [];
        const ks = [...c.querySelectorAll(".katex")]; k += ks.length;
        const err = c.querySelectorAll(".katex-error, .formula-broken").length; if (err) bad.push("broken formula " + err);
        for (const e of c.querySelectorAll(".katex-html, table, img, .q-svg-box svg, .q-body button, p, li")) {
          const r = e.getBoundingClientRect(); if (!r.width) continue;
          let sc = e.parentElement, scrolls = false; while (sc && sc !== c) { const o = getComputedStyle(sc).overflowX; if (o === "auto" || o === "scroll") { scrolls = sc.scrollWidth > sc.clientWidth + 2; break; } sc = sc.parentElement; }
          if (scrolls) { bad.push(`needs side scroll ${sc.scrollWidth}/${sc.clientWidth} ${sc.className.slice(0, 30)}`); continue; }
          if (r.right > C.right - 6 * z) bad.push(`past the card edge by ${Math.round((r.right - C.right) / z)} ${e.className.toString().slice(0, 24)} ${e.textContent.slice(0, 30)}`);
        }
        const w = document.createTreeWalker(c, NodeFilter.SHOW_TEXT); let n; while ((n = w.nextNode())) if (!n.parentElement.closest(".katex") && /\$|\\[a-zA-Z]{2,}|[A-Za-z]_[A-Za-z0-9{]/.test(n.data)) bad.push("raw formula text: " + n.data.trim().slice(0, 50));
        if (bad.length) res.push(`${title.slice(0, 40)} | ${id} | ${[...new Set(bad)].slice(0, 6).join(" ; ")}`);
      }
      const next = document.getElementById("wsNextSetBtn");
      if (!next || !next.offsetParent || !/下一組/.test(next.textContent)) { res.push(`end: ${next?.textContent}`); break; }
      next.click();
    }
    res.unshift(`SWEEP cards ${cards}, formulas ${k}, ${Math.round((Date.now() - t0) / 1000)} s, cards with a remark ${res.length - 1}`);
    return res;
  }
  window.addEventListener("keydown", (e) => {
    if (e.key === "F6") { e.preventDefault(); sweep().catch((x) => ["sweep failed " + x.stack]).then((lines) => { const p = document.createElement("section"); p.id = "dryOut"; p.style.cssText = "position:fixed;inset:0;z-index:2147483647;background:#fff;color:#111;font:11px/1.35 monospace;overflow:auto;white-space:pre-wrap;padding:8px"; for (const l of [...lines, "SWEEP DONE"]) { const d = document.createElement("p"); d.style.margin = 0; d.textContent = l; p.appendChild(d); } document.body.appendChild(p); }); }
    if (e.key === "F9") { e.preventDefault(); signIn(); location.reload(); }
    if (e.key === "F7") { e.preventDefault(); window.__DRY_OFFLINE__ = !window.__DRY_OFFLINE__; note("stand-in", window.__DRY_OFFLINE__ ? "unreachable" : "back"); }
    if (e.key !== "F8") return;
    e.preventDefault();
    const old = document.getElementById("dryOut"); if (old) { old.remove(); return; }
    const p = document.createElement("section"); p.id = "dryOut"; p.setAttribute("aria-label", "DRYCHECK");
    p.style.cssText = "position:fixed;inset:0;z-index:2147483647;background:#fff;color:#111;font:11px/1.35 monospace;overflow:auto;white-space:pre-wrap;padding:8px;margin:0";
    for (const l of audit()) { const d = document.createElement("p"); d.style.margin = 0; d.textContent = l; p.appendChild(d); } document.body.appendChild(p);
  }, true);
})();
