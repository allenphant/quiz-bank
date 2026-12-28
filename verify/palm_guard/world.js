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

  // The question stack: a column of cards (layout px, before the zoom's scale).
  // Each card reports where it is on the screen like getBoundingClientRect would.
  let zoomRef = null;
  const cards = [];
  const cardTop = (c) => { let y = 0; for (const o of cards) { if (o === c) break; y += o.h; } return y; };
  // A card has parts inside it (the stem on top, then the writing pad; some tests add
  // a footer and a solution panel with blocks of its own). Each block has its own place
  // on the screen. A hidden block takes no room and, like in a browser, measures 0 x 0
  // at the screen's corner; so does everything inside it.
  const ZERO = { top: 0, bottom: 0, height: 0, left: 0, right: 0 };
  const rectAt = (y, h) => {
    const s = zoomRef ? zoomRef.scale : 1;
    const ty = zoomRef ? zoomRef.ty : 0;
    const top = HOST_TOP - win.scrollY + ty + y * s;
    return { top, bottom: top + h * s, height: h * s, left: 0, right: 792 * s };
  };
  // A block: its height (own, or its children's), whether hidden, where it is.
  const mkBlock = (ownH, parent, kids = []) => {
    const b = { own: ownH, hidden: false, parent, children: [] };
    Object.defineProperty(b, "h", {
      get: () => (b.hidden ? 0 : b.children.length ? b.children.reduce((a, o) => a + o.h, 0) : b.own),
      set: (v) => { b.own = v; }
    });
    Object.defineProperty(b, "isConnected", { get: () => !b.gone && (b.parent ? b.parent.isConnected : true) });
    b.children = kids.map((k) => mkBlock(k, b));
    b.shownTop = () => { // stack px, or null when it or a block around it is hidden
      if (b.hidden) return null;
      if (!b.parent) return b.stackY();
      const pt = b.parent.shownTop();
      if (pt === null) return null;
      let y = pt;
      for (const o of b.parent.children) { if (o === b) break; y += o.h; }
      return y;
    };
    b.getBoundingClientRect = () => {
      const t = b.shownTop();
      return t === null || !b.isConnected ? ZERO : rectAt(t, b.h);
    };
    return b;
  };
  const makeCard = (h) => {
    const c = mkBlock(0, null);
    c.children = h > 60 ? [mkBlock(60, c), mkBlock(h - 60, c)] : [mkBlock(h, c)];
    c.stackY = () => cardTop(c);
    return c;
  };
  for (let i = 0; i < 30; i++) cards.push(makeCard(200));
  const content = mkEl({ offsetWidth: 792, offsetLeft: 0 });
  Object.defineProperty(content, "offsetHeight", { get: () => cards.reduce((a, c) => a + c.h, 0) });
  Object.defineProperty(content, "children", { get: () => cards });
  const roCallbacks = [];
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
  let appScrolls = 0; // calls of the page's scrollTo/scrollBy by any App code
  const win = {
    scrollY: 0,
    innerHeight: 1100,
    innerWidth: 820,
    addEventListener(t, f) { (winL[t] ||= []).push(f); },
    removeEventListener() {},
    dispatchEvent(ev) { (winL[ev.type] || []).forEach((f) => f(ev)); },
    scrollTo(x, y) { appScrolls += 1; setScroll(typeof x === "object" ? x.top : y); },
    scrollBy(x, y) { appScrolls += 1; setScroll(win.scrollY + (typeof x === "object" ? x.top : y)); }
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
    Math, JSON, Number, String, Array, Object, Map, Set, Boolean, Error, isFinite, parseFloat, parseInt, Promise,
    // Like the browser's: called after the stack's size changed (see resized below).
    ResizeObserver: class { constructor(cb) { this.cb = cb; } observe() { roCallbacks.push(this.cb); } disconnect() {} }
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
  zoomRef = zoom;
  // After the stack's size changed: the browser re-lays the page (no scroll
  // anchoring, like Safari: the page's scroll position stays the same number, so what
  // is on the screen slides), then runs the size watchers before drawing.
  const resized = () => {
    const max = Math.max(0, docEl.scrollHeight - win.innerHeight);
    if (win.scrollY > max) setScroll(max);
    roCallbacks.forEach((cb) => cb([]));
  };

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
    setContentHeight(h) {
      // Cards removed from the end (or one card added) until the stack is h tall.
      while (cards.reduce((a, c) => a + c.h, 0) > h && cards.length) { cards.pop().gone = true; }
      const total = cards.reduce((a, c) => a + c.h, 0);
      if (total < h) cards.push(makeCard(h - total));
      resized();
    },
    // Card i changes height by dh (a card finishing loading, a panel opening or closing).
    growCard(i, dh) { const p = cards[i].children; p[1 % p.length].own += dh; resized(); },
    // Part j of card i changes height (0 is the stem on top, 1 the pad under it).
    growPart(i, j, dh) { cards[i].children[j].own += dh; resized(); },
    // Give card i a footer (40 px, the 展開/收合詳解 button) and a solution panel under
    // it made of blocks (heights given), shown or hidden.
    addPanel(i, blocks, { shown = true } = {}) {
      const c = cards[i];
      c.children.push(mkBlock(40, c));
      const panel = mkBlock(0, c, blocks);
      panel.hidden = !shown;
      c.children.push(panel);
      resized();
    },
    // Hide or show part j of card i (k: a block inside it).
    setHidden(i, j, hidden, k = null) {
      const p = cards[i].children[j];
      (k === null ? p : p.children[k]).hidden = hidden;
      resized();
    },
    // Card i drawn anew: the old one leaves the page, a new one with the same parts takes
    // its place. Optionally card a above changes by da in the same moment.
    replaceCard(i, { above = null, da = 0 } = {}) {
      const old = cards[i];
      const c = mkBlock(0, null);
      c.stackY = () => cardTop(c);
      const copy = (from, to) => { to.children = from.children.map((o) => { const n = mkBlock(o.own, to); n.hidden = o.hidden; copy(o, n); return n; }); };
      copy(old, c);
      old.gone = true;
      cards[i] = c;
      if (above !== null) cards[above].children[1 % cards[above].children.length].own += da;
      resized();
    },
    // A tap (click) at screen y, as the browser sends it after the finger lifts.
    clickAt(y) { winEvent("pointerdown", { pointerType: "touch", clientY: y }); winEvent("click", { clientY: y, detail: 1 }); },
    // Card i changes height without the size watcher running yet (it runs before the
    // next frame is drawn; a touch end can come first).
    growCardQuiet(i, dh) { const p = cards[i].children; p[1 % p.length].own += dh; },
    resized,
    get appScrolls() { return appScrolls; },
    maxScroll: () => Math.max(0, docEl.scrollHeight - win.innerHeight),
    // Where that piece of text is on the screen now.
    screenYOf(text) {
      let b = cards[text.card].children[text.part];
      if (text.sub !== undefined) b = b.children[text.sub];
      return b.getBoundingClientRect().top + text.within * zoom.scale;
    },
    cardIndexAt(screenY) {
      for (let i = 0; i < cards.length; i++) { const r = cards[i].getBoundingClientRect(); if (r.bottom > screenY) return i; }
      return -1;
    },
    // The stack px under a screen point, measured from the card it is on (so a card
    // above growing doesn't count as the text moving).
    textAt(screenY) {
      const i = this.cardIndexAt(screenY);
      const pick = (list) => {
        for (let j = 0; j < list.length; j++) { const r = list[j].getBoundingClientRect(); if (r.bottom > r.top && r.bottom > screenY) return j; }
        return -1;
      };
      const j = pick(cards[i].children);
      const p = cards[i].children[j];
      if (p.children.length) {
        const k = pick(p.children);
        return { card: i, part: j, sub: k, within: (screenY - p.children[k].getBoundingClientRect().top) / zoom.scale };
      }
      return { card: i, part: j, within: (screenY - p.getBoundingClientRect().top) / zoom.scale };
    },
    mkEl,
    hostTop: () => HOST_TOP - W.scrollY,
    // Where a point on the screen falls on the question stack (stack px, unscaled).
    contentAt(screenY) { return (screenY - (HOST_TOP - W.scrollY) - zoom.ty) / zoom.scale; },
    log: () => JSON.parse(store.qb_touch_log || "[]")
  };
}

module.exports = { makeWorld };
