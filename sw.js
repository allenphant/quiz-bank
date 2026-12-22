/**
 * Offline-First PWA Service Worker
 * - Pre-caches full app shell + KaTeX CSS/JS/woff2 fonts + Supabase SDK for Airplane Mode reliability
 * - Network-First (with cache fallback) for local app shell so updates apply cleanly when online
 * - Cache-First (with network fill) for immutable CDN assets (KaTeX, Supabase SDK, Google Fonts)
 * - NEVER caches version.json or Supabase API requests (handled by IndexedDB OfflineStore)
 */
const SW_VERSION = "2026.12.08.124";
const SHELL_CACHE = `quiz-bank-shell-${SW_VERSION}`;
// index.html asks for ./js/app.js?v=20261208.36 etc. Same number, without the first dots.
const ASSET_V = SW_VERSION.replace(/^(\d{4})\.(\d{2})\.(\d{2})\./, "$1$2$3.");
// Bump CDN_CACHE when a pinned CDN version changes, so old copies are dropped.
const CDN_CACHE = "quiz-bank-cdn-v2";
const SUPABASE_SDK_URL = "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.120.0";

const LOCAL_SHELL_ASSETS = [
  "./",
  "./index.html",
  "./manifest.webmanifest",
  "./css/style.css",
  "./js/config.js",
  "./js/release_notes.js",
  "./js/settings.js",
  "./js/offline_store.js",
  "./js/formatter.js",
  "./js/ui_kit.js",
  "./js/canvas.js",
  "./js/zoom_pan.js",
  "./js/cue_arrows.js",
  "./js/timer.js",
  "./js/supabase_sync.js",
  "./js/mock_exam.js",
  "./js/admin.js",
  "./js/prizes.js",
  "./js/profile.js",
  "./js/vocab.js",
  "./js/app.js"
];

const KATEX_BASE = "https://cdn.jsdelivr.net/npm/katex@0.16.11/dist/";
const CDN_PRECACHE_ASSETS = [
  `${KATEX_BASE}katex.min.css`,
  `${KATEX_BASE}katex.min.js`,
  `${KATEX_BASE}fonts/KaTeX_Main-Regular.woff2`,
  `${KATEX_BASE}fonts/KaTeX_Main-Bold.woff2`,
  `${KATEX_BASE}fonts/KaTeX_Main-Italic.woff2`,
  `${KATEX_BASE}fonts/KaTeX_Main-BoldItalic.woff2`,
  `${KATEX_BASE}fonts/KaTeX_Math-Italic.woff2`,
  `${KATEX_BASE}fonts/KaTeX_Math-BoldItalic.woff2`,
  `${KATEX_BASE}fonts/KaTeX_AMS-Regular.woff2`,
  `${KATEX_BASE}fonts/KaTeX_SansSerif-Regular.woff2`,
  `${KATEX_BASE}fonts/KaTeX_SansSerif-Bold.woff2`,
  `${KATEX_BASE}fonts/KaTeX_Size1-Regular.woff2`,
  `${KATEX_BASE}fonts/KaTeX_Size2-Regular.woff2`,
  `${KATEX_BASE}fonts/KaTeX_Size3-Regular.woff2`,
  `${KATEX_BASE}fonts/KaTeX_Size4-Regular.woff2`,
  SUPABASE_SDK_URL
];

self.addEventListener("install", (event) => {
  event.waitUntil((async () => {
    const shell = await caches.open(SHELL_CACHE);
    await Promise.allSettled(
      LOCAL_SHELL_ASSETS.map(async (url) => {
        // Scripts and styles are kept under the versioned address index.html uses.
        const versioned = /\.(js|css)$/.test(url) ? `${url}?v=${ASSET_V}` : url;
        const res = await fetch(new Request(versioned, { cache: "reload" }));
        if (res && res.ok) await shell.put(shellKey(new URL(versioned, self.location.href)), res);
      })
    );

    const cdn = await caches.open(CDN_CACHE);
    const oldCdnKeys = (await caches.keys()).filter((k) => k.startsWith("quiz-bank-cdn-") && k !== CDN_CACHE);
    await Promise.allSettled(
      CDN_PRECACHE_ASSETS.map(async (url) => {
        const existing = await cdn.match(url);
        if (existing) return;
        try {
          const res = await fetch(url, { mode: "cors" });
          if (res && res.ok) {
            await cdn.put(url, res);
            return;
          }
        } catch (_) {}
        // Offline during the update: carry the same pinned file over from an older CDN cache.
        for (const key of oldCdnKeys) {
          const old = await (await caches.open(key)).match(url);
          if (old) {
            await cdn.put(url, old);
            return;
          }
        }
      })
    );
    await self.skipWaiting();
  })());
});

self.addEventListener("activate", (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(
      keys
        .filter((k) => k.startsWith("quiz-bank-shell-") && k !== SHELL_CACHE)
        .map((k) => caches.delete(k))
    );
    // Drop older CDN caches (e.g. the unpinned supabase-js@2 copy) once the new one holds the SDK,
    // so an offline update never leaves the app without its libraries.
    const cdn = await caches.open(CDN_CACHE);
    if (await cdn.match(SUPABASE_SDK_URL)) {
      await Promise.all(
        keys
          .filter((k) => k.startsWith("quiz-bank-cdn-") && k !== CDN_CACHE)
          .map((k) => caches.delete(k))
      );
    }
    await self.clients.claim();
  })());
});

self.addEventListener("message", (event) => {
  if (event.data && event.data.type === "SKIP_WAITING") {
    self.skipWaiting();
  }
});

// Cache key for a same-origin file: the path, plus ?v= when the page asks for a
// versioned script or style (other query parts, like the ?r= reload stamp, are dropped).
function shellKey(url) {
  const key = new URL(url.pathname, self.location.origin);
  const v = url.searchParams.get("v");
  if (v) key.searchParams.set("v", v);
  return key.toString();
}

function isCdnAsset(url) {
  return (
    url.hostname === "cdn.jsdelivr.net"
    || url.hostname === "fonts.googleapis.com"
    || url.hostname === "fonts.gstatic.com"
  );
}

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;

  const url = new URL(req.url);

  // Never cache Supabase API requests or version.json update probe
  if (url.hostname.endsWith(".supabase.co") || url.pathname.endsWith("/version.json")) {
    return;
  }

  // Immutable CDN assets (KaTeX, Supabase SDK, Google Fonts): Cache-First
  if (isCdnAsset(url)) {
    event.respondWith((async () => {
      const cdn = await caches.open(CDN_CACHE);
      const cached = await cdn.match(req, { ignoreSearch: false });
      if (cached) return cached;
      try {
        const res = await fetch(req);
        if (res && (res.ok || res.type === "opaque")) {
          cdn.put(req, res.clone());
        }
        return res;
      } catch (_) {
        const loose = await cdn.match(req, { ignoreSearch: true });
        if (loose) return loose;
        return new Response("", { status: 503, statusText: "Offline CDN miss" });
      }
    })());
    return;
  }

  // Same-origin App Shell: Network-First (with HTTP ETag revalidation) + 4s lie-fi timeout & Cache Fallback
  if (url.origin === self.location.origin) {
    event.respondWith((async () => {
      const shell = await caches.open(SHELL_CACHE);
      const key = shellKey(url);
      const versioned = url.searchParams.has("v");
      const exact = await shell.match(key);
      // Any older copy of the same file, used only when the network fails.
      const loose = exact ? null : (
        (await shell.match(req, { ignoreSearch: true }))
        || (req.mode === "navigate" ? await shell.match(new URL("./index.html", self.location.href).toString()) : null)
      );

      const netPromise = fetch(req, { cache: "no-cache" }).then((res) => {
        if (res && res.ok) {
          shell.put(key, res.clone());
          if (req.mode === "navigate") {
            shell.put(new URL("./index.html", self.location.href).toString(), res.clone());
          }
        }
        return res;
      });

      // A script or style of another version must not stand in for this one just
      // because Wi-Fi is slow: new index.html with an old app.js half-updates the app.
      // So it waits for the network, and the older copy is used only offline.
      if (versioned && !exact) {
        try {
          return await netPromise;
        } catch (_) {
          return loose || new Response("Offline", { status: 503, statusText: "Offline" });
        }
      }

      const cached = exact || loose;
      if (cached) {
        try {
          return await Promise.race([
            netPromise,
            new Promise((resolve) => setTimeout(() => resolve(cached), 4000))
          ]);
        } catch (_) {
          return cached;
        }
      }

      try {
        return await netPromise;
      } catch (_) {
        return new Response("Offline", { status: 503, statusText: "Offline" });
      }
    })());
  }
});

// ---------------------------------------------------------------------------
// 每日單字提醒（推播）：Edge Function vocab-reminder 寄來的通知
// 點通知：App 已經開著就切過去並打開每日單字，沒開就開 ./?open=vocab
// ---------------------------------------------------------------------------
self.addEventListener("push", (event) => {
  let data = {};
  try { data = event.data ? event.data.json() : {}; } catch (_) { data = { body: event.data ? event.data.text() : "" }; }
  const title = data.title || "每日單字";
  event.waitUntil(self.registration.showNotification(title, {
    body: data.body || "今天的 5 題還沒做完。",
    tag: data.tag || "vocab-daily",
    data: { url: data.url || "./?open=vocab" }
  }));
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const target = new URL(event.notification.data?.url || "./?open=vocab", self.registration.scope).href;
  event.waitUntil((async () => {
    const wins = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    for (const c of wins) {
      if (c.url.startsWith(self.registration.scope)) {
        try { await c.focus(); } catch (_) {}
        c.postMessage({ type: "open-vocab" });
        return;
      }
    }
    await self.clients.openWindow(target);
  })());
});
