// A small fake iPad page for the palm guard (js/zoom_pan.js + js/canvas.js).
// It loads the App's real files into a made-up window: a scrolling page with the
// question stack in it, a clock, animation frames, and a "browser" that scrolls the
// page by itself (with a glide after a flick) whenever a touch is not stopped,
// the way iPad Safari does. Nothing here talks to the network.
const path = require("path");
const fs = require("fs");
const vm = require("vm");

function makeWorld(root) {
  let now = 1_000_000;
  const timers = [];
  let rafs = [];
  const store = {};
  const HOST_TOP = 200; // where the question stack starts on the page
  const BELOW = 300; // page below the stack

  const mkEl = (extra = {}) => Object.assign({
    style: {},
    l: {},
    classList: { add() {}, remove() {}, toggle() {}, contains() { return false; } },
    addEventListener(t, f) { (this.l[t] ||= []).push(f); },
    removeEventListener() {},
    closest() { return null; },
    setPointerCapture() {}, releasePointerCapture() {}
  }, extra);

  const content = mkEl({ offsetWidth: 792, offsetHeight: 6000, offsetLeft: 0 });
  const host = mkEl({ clientWidth: 820 });
  const hostHeight = () => {
    const h = parseFloat(host.style.height);
    return Number.isFinite(h) && host.style.height !== "" ? h : content.offsetHeight;
  };
  host.getBoundingClientRect = () => ({ left: 0, top: HOST_TOP - win.scrollY, width: 820, height: hostHeight() });

  const winL = {};
  // Setting overflow:hidden on the page stops Safari's glide at once (assumed; this is
  // how the App cuts a glide short).
  const browser = { active: null, glide: null };
  const docStyle = new Proxy({}, { set(o, k, v) { o[k] = v; if (k === "overflow" && v === "hidden") browser.glide = null; return true; } });
  const docEl = { style: docStyle, get scrollHeight() { return HOST_TOP + hostHeight() + BELOW; } };
  const win = {
    scrollY: 0,
    innerHeight: 1100,
    innerWidth: 820,
    addEventListener(t, f) { (winL[t] ||= []).push(f); },
    removeEventListener() {},
    dispatchEvent(ev) { (winL[ev.type] || []).forEach((f) => f(ev)); },
    scrollTo(x, y) { setScroll(typeof x === "object" ? x.top : y); },
    scrollBy(x, y) { setScroll(win.scrollY + (typeof x === "object" ? x.top : y)); }
  };
  // The page moving: the App's scrollTo (above, which the App's code may wrap) and the
  // browser's own scrolling (below, which nobody's code sees) both end up here.
  function setScroll(y) {
    const max = Math.max(0, docEl.scrollHeight - win.innerHeight);
    const next = Math.max(0, Math.min(max, Math.round(y)));
    if (next === win.scrollY) return;
    win.scrollY = next;
    (winL.scroll || []).forEach((f) => f({ type: "scroll" }));
  }
  // An event that reaches the whole window (capture), like a tap anywhere on the page.
  const winEvent = (type, extra = {}) => (winL[type] || []).forEach((f) => f({ type, ...extra }));
  const doc = {
    documentElement: docEl,
    visibilityState: "visible",
    getElementById: () => null,
    querySelectorAll: () => [],
    addEventListener() {},
    createElement: () => mkEl(),
    body: mkEl()
  };
  const ctx = {
    window: win, document: doc, console,
    localStorage: { getItem: (k) => store[k] ?? null, setItem: (k, v) => { store[k] = String(v); }, removeItem: (k) => { delete store[k]; } },
    CustomEvent: class { constructor(type, o) { this.type = type; this.detail = o?.detail; } },
    requestAnimationFrame: (f) => { rafs.push(f); return rafs.length; },
    cancelAnimationFrame: () => {},
    setTimeout: (f, ms = 0) => { timers.push({ at: now + ms, f }); return timers.length; },
    clearTimeout: () => {},
    setInterval: () => 0,
    clearInterval: () => {},
    performance: { now: () => now },
    Date: class extends Date { static now() { return now; } },
    Math, JSON, Number, String, Array, Object, Map, Set, Boolean, Error, isFinite, parseFloat, parseInt, Promise
  };
  ctx.globalThis = ctx;
  win.localStorage = ctx.localStorage;
  vm.createContext(ctx);
  for (const f of ["js/canvas.js", "js/zoom_pan.js"]) {
    vm.runInContext(fs.readFileSync(path.join(root, f), "utf8"), ctx, { filename: f });
  }
  const W = ctx.window;
  const Q = W.QuestionInkController;
  const zoom = new W.CardZoomPanController({ hostEl: host, contentEl: content, workspaceEl: mkEl() });

  // --- clock
  const flush = () => { let n = 0; while (rafs.length && n++ < 50) { const r = rafs; rafs = []; r.forEach((f) => f(now)); } };
  const tick = (ms) => {
    const end = now + ms;
    for (;;) {
      timers.sort((a, b) => a.at - b.at);
      const t = timers[0];
      if (!t || t.at > end) break;
      timers.shift(); now = t.at; t.f();
    }
    now = end;
    flush();
  };

  // --- touches
  let target = mkEl(); // what the touch lands on (a plain spot on the card)
  const T = (id, x, y, r = 12, type = "direct", on = target) => ({ identifier: id, clientX: x, clientY: y, radiusX: r, radiusY: r, touchType: type, target: on });
  const ev = (type, touches, changed, cancelable = true) => ({
    type, touches, changedTouches: changed || touches, cancelable, defaultPrevented: false, target: (changed || touches)[0]?.target || target,
    preventDefault() { if (this.cancelable) this.defaultPrevented = true; }
  });
  const fire = (type, e) => (host.l[type] || []).forEach((f) => f(e));

  // The browser's own one-finger scroll: it follows a touch nobody stopped, after
  // 10 px; once it scrolls, later touch moves can no longer be stopped. After the
  // finger lifts it glides on (unless the page is frozen with overflow:hidden).
  function start(touches, changed) {
    const e = ev("touchstart", touches, changed);
    winEvent("pointerdown", { pointerType: "touch" });
    (winL.touchstart || []).forEach((f) => f(e));
    fire("touchstart", e);
    if (touches.length === 1) browser.active = { id: touches[0].identifier, stopped: e.defaultPrevented, scrolling: false, y: touches[0].clientY, path: [{ t: now, y: touches[0].clientY }] };
    else if (browser.active) browser.active.stopped = true;
    browser.glide = null;
    return e;
  }
  function move(touches, ms = 16) {
    tick(ms);
    const a = browser.active;
    const e = ev("touchmove", touches, touches, !(a && a.scrolling));
    fire("touchmove", e);
    if (a && touches.length === 1 && touches[0].identifier === a.id) {
      const y = touches[0].clientY;
      if (e.defaultPrevented) a.stopped = true;
      if (!a.stopped) {
        if (!a.scrolling && Math.abs(y - a.path[0].y) >= 10) a.scrolling = true;
        if (a.scrolling) setScroll(W.scrollY - (y - a.y));
      }
      a.y = y;
      a.path.push({ t: now, y });
    }
    return e;
  }
  function end(remaining, changed, { glide = true } = {}) {
    const e = ev("touchend", remaining, changed);
    fire("touchend", e);
    const a = browser.active;
    if (a && changed.some((t) => t.identifier === a.id)) {
      browser.active = null;
      if (glide && a.scrolling && !a.stopped) {
        const last = a.path[a.path.length - 1];
        let first = last;
        for (let i = a.path.length - 1; i >= 0 && last.t - a.path[i].t <= 80; i--) first = a.path[i];
        const v = last.t > first.t ? (last.y - first.y) / (last.t - first.t) : 0; // px/ms
        browser.glide = { v: -v * 16 }; // page px per frame
      }
    }
    return e;
  }
  // Let the glide run (frames of 16 ms, slowing down), as Safari would.
  function glide(ms = 3000) {
    for (let t = 0; t < ms; t += 16) {
      tick(16);
      const g = browser.glide;
      if (!g) continue;
      if (docEl.style.overflow === "hidden") { browser.glide = null; continue; }
      setScroll(W.scrollY + g.v);
      g.v *= 0.975;
      if (Math.abs(g.v) < 0.5) browser.glide = null;
    }
  }

  return {
    W, Q, zoom, host, content, store, T, start, move, end, glide, tick, flush,
    get now() { return now; },
    setTarget(t) { target = t; },
    // The browser moving the page by itself (Safari's clamp or glide, the status bar).
    browserScroll: (y) => setScroll(y),
    // A tap somewhere outside the question cards (a dot, a menu, the header).
    tapElsewhere() { winEvent("pointerdown", { pointerType: "touch" }); winEvent("touchstart", { touches: [], changedTouches: [] }); winEvent("click"); },
    penDownElsewhere() { winEvent("pointerdown", { pointerType: "pen" }); },
    setContentHeight(h) { content.offsetHeight = h; },
    mkEl,
    hostTop: () => HOST_TOP - W.scrollY,
    // Where a point on the screen falls on the question stack (stack px, unscaled).
    contentAt(screenY) { return (screenY - (HOST_TOP - W.scrollY) - zoom.ty) / zoom.scale; },
    log: () => JSON.parse(store.qb_touch_log || "[]")
  };
}

module.exports = { makeWorld };
