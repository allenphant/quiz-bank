/**
 * Zero-Jitter GPU-Accelerated Vertical Document Zoom & Pan Engine
 * - Keeps Chapter Topbar and Sticky Pencil Bar fixed at 1.0x native scale
 * - Pure-GPU translate3d(tx, ty, 0) scale(s) during pinch (ZERO layout reflow or window.scrollBy inside touchmove)
 * - Atomic pixel-matched ty -> window.scrollY handoff on touchend so vertical position stays rock-steady with zero shake
 * - Full-bleed edge-to-edge zoomed canvas (zero gray side margins)
 * - Absolute-delta 1-finger pan when zoomed (> 1.0x); Apple Pencil stylus always writes directly
 */
(function () {
  // Zoom range the user can pinch, on top of the fit-to-screen scale below.
  const MIN_SCALE = 1.0;
  const MAX_SCALE = 3.5;
  // The question stack is always laid out at one fixed width (set in css/style.css on
  // .q-doc-stack) and scaled with a transform to fill the screen. Text then wraps the
  // same on every screen, so saved ink (x as a share of the width, y in layout pixels)
  // lines up on a phone, an iPad held either way and a computer alike. On screen the
  // stack takes the width it took before: the screen less 28px, at most 1020px.
  const DOC_MAX_VISUAL_WIDTH = 1020;
  const DOC_SIDE_MARGIN = 28;

  function clamp(v, min, max) {
    return Math.max(min, Math.min(max, v));
  }

  function isStylusTouch(t) {
    return t && t.touchType === "stylus";
  }

  // True while the Apple Pencil is writing (and for a moment after): other touches are
  // then the hand resting on the screen, not a pinch or a pan.
  function penBusy() {
    const Q = window.QuestionInkController;
    return Boolean(Q && typeof Q.penBusy === "function" && Q.penBusy());
  }

  // Palm guard. A hand resting on the glass shows up as finger touches: big contact
  // patches, three or more at once, two patches very close together, or a patch that
  // jumps across the screen in one frame when blobs merge or split. Any of these means
  // "hand", not "pinch" or "pan", even when the Pencil is not down yet.
  // Safari reports Touch.radiusX/radiusY in CSS px (iPadOS majorRadius).
  const PALM = {
    // Contact radius (CSS px) at or above which a touch counts as a palm for scrolling
    // and zooming. Allen's trial value (Dec 23): 200, so a thumb lying flat still
    // scrolls; at this size the rule almost never applies.
    radius: 200,
    // Finger drawing keeps its own, smaller limit: a palm must not draw a line.
    drawRadius: 40,
    minPinchDist: 45,  // two fingertips can't start closer than this; a palm's patches can
    jumpPx: 200,       // one contact moving this far between two touch events (pinch)
    panJumpPx: 240,    // the same while panning a zoomed card, where real flicks are fast
    maxStepRatio: 1.18, // zoom change allowed per touch event
    afterMs: 50,       // a touch landing this soon after a palm lifted is the same hand (Allen's trial: 0.05 s)
    // Two fingers down are not judged by size or spacing: how they move decides.
    // A pinch is the gap between them opening or closing (more than the pair sliding
    // along together); a palm's patches stay put, slide together or jump.
    pinchDecidePx: 14,     // the gap must change this much before it counts as a pinch
    pinchVsSlide: 0.8,     // ...and by at least this share of how far the pair slid
    pinchDecideMs: 900,    // still undecided after this long: a resting hand
    pinchJumpPx: 110,      // a contact jumping this far before the pinch is decided
    pinchPalmRadius: 200,  // a contact this big is a palm even in a two-finger press
    pinchMinDist: 60,      // zoom is measured from at least this gap, so a pinch that
                           // starts with the fingers almost touching zooms smoothly
    // One-finger scrolling at normal size is the browser's own (with its glide after
    // the finger lifts). Two kinds of swipe are reined in, never a normal flick:
    flingJumpPx: 70,       // the contact jumps this far in one event (40 ms or less): a
                           // palm's centre hopping. If the browser hasn't started scrolling,
                           // the app scrolls it itself at most ownMaxStepPx per event.
    ownMaxStepPx: 40,
    ownScrollAfterPenMs: 300, // a swipe starting this soon after the pen lifted (the writing
                           // hand) is also scrolled by the app, at the same limit
    palmFlingMaxPx: 400,   // after a palm-like swipe, the glide may carry the page this far
    flingMaxPxPerMs: 7,    // any release faster than this (7000 px/s, beyond a hard thumb
    flingMaxPx: 1500,      // flick) may glide at most this far
    flingGuardMs: 2500,
    // Ending a zoom: for this long, if the page is pulled more than zoomEndSlackPx away
    // from where the zoom left it while no finger is down, it is put back.
    zoomEndGuardMs: 900,
    zoomEndSlackPx: 120,
    readingLine: 0.3,      // the reading place: the card at 30% down the screen
    anchorAfterAppScrollMs: 800, // the App just scrolled (next question, a jump): let it be
    anchorLogPx: 40,       // log a kept place when the change was at least this big
    // A finger is on the glass or the page is still gliding: Safari is scrolling the page
    // itself, and moving it from here then makes the glide stop or jump. The correction
    // waits until the page has been still this long...
    anchorHoldQuietMs: 150,
    // ...and is dropped if the page moved more than this meanwhile (the reader went on
    // scrolling: their place is wherever they stopped now).
    anchorHoldMovePx: 40,
    anchorHoldMaxMs: 4000, // a touch end that never arrived must not hold it forever
    // A zoom that ended near the bottom while the cards below were still loading (so the
    // page was too short for the place under the fingers): when they load within this
    // long, the page goes on to that place.
    clampWantMs: 1500,
    panUndoMs: 300         // a palm cutting into a zoomed pan undoes it only this soon after it began
  };

  // Small log of times the touch screen was ignored or the page stalled, newest last,
  // kept on this device so 設定 → 手掌偵測 can show what happened when "nothing
  // responded". Kinds: palm (hand blocked a touch), button (a tap on a button was
  // eaten), pen-stuck (pen state had to be released by itself), stale (a gesture whose
  // touch end never arrived), freeze (the page itself was busy).
  const LOG_KEY = "qb_touch_log";
  const LOG_MAX = 40;
  let lastLogKey = "";
  let lastLogAt = 0;
  function touchLog(kind, detail = "") {
    const now = Date.now();
    const key = kind + "|" + detail;
    if (key === lastLogKey && now - lastLogAt < 1500) return; // one line per burst
    lastLogKey = key;
    lastLogAt = now;
    try {
      const list = JSON.parse(localStorage.getItem(LOG_KEY) || "[]");
      list.push({ t: now, kind, detail: String(detail).slice(0, 80) });
      while (list.length > LOG_MAX) list.shift();
      localStorage.setItem(LOG_KEY, JSON.stringify(list));
    } catch (_) { /* private mode or full storage: skip */ }
  }
  function readTouchLog() {
    try { return JSON.parse(localStorage.getItem(LOG_KEY) || "[]"); } catch (_) { return []; }
  }
  function clearTouchLog() {
    try { localStorage.removeItem(LOG_KEY); } catch (_) {}
  }

  // The after-zoom and after-flick guards only answer for the page moving by itself.
  // Anything the reader or the App does next (a touch, a pen, a click or key anywhere,
  // or the App scrolling the page itself: next question, a jump, a view change, the
  // pen's auto-scroll) stands them down at once.
  const guardHolders = new Set();
  const standDownGuards = () => guardHolders.forEach((c) => c.standDown());
  let selfScrolling = 0;
  let lastAppScrollAt = 0; // when the App's own code last scrolled the page (not this file)
  let lastSelfScroll = null; // where this file last put the page (its scroll event is not Safari's)
  function selfScrollTo(x, y) {
    selfScrolling += 1;
    try { window.scrollTo(x, y); } finally { selfScrolling -= 1; }
    lastSelfScroll = { y: window.scrollY, at: Date.now() };
  }
  // A block that stays put on the screen while the page scrolls is no reading place.
  function inFlow(el) {
    if (typeof getComputedStyle !== "function") return true;
    try {
      const p = getComputedStyle(el).position;
      return p !== "fixed" && p !== "sticky";
    } catch (_) { return true; }
  }
  if (typeof window !== "undefined" && window.addEventListener) {
    ["touchstart", "pointerdown", "click", "keydown", "wheel"].forEach((t) =>
      window.addEventListener(t, standDownGuards, { capture: true, passive: true }));
    const wrap = (obj, name) => {
      const orig = obj && obj[name];
      if (typeof orig !== "function") return;
      obj[name] = function (...args) {
        if (!selfScrolling) {
          standDownGuards();
          lastAppScrollAt = Date.now();
        }
        return orig.apply(this, args);
      };
    };
    wrap(window, "scrollTo");
    wrap(window, "scrollBy");
    wrap(window, "scroll");
    if (typeof Element !== "undefined" && Element.prototype) wrap(Element.prototype, "scrollIntoView");
  }

  // The page being too busy to answer for a moment looks the same as a blocked touch.
  // A cheap timer notices when it ran far later than asked (only while on screen).
  (function watchFreeze() {
    if (typeof setInterval !== "function" || typeof document === "undefined") return;
    let last = Date.now();
    setInterval(() => {
      const now = Date.now();
      const late = now - last - 250;
      last = now;
      if (late >= 900 && document.visibilityState === "visible") {
        touchLog("freeze", `${(late / 1000).toFixed(1)} 秒`);
      }
    }, 250);
  })();

  const INTERACTIVE = "button, a, input, textarea, select, label, summary, details, [role=button], .lasso-menu";

  function touchRadius(t) {
    if (!t) return 0;
    const rx = Number(t.radiusX) || 0;
    const ry = Number(t.radiusY) || 0;
    return Math.max(rx, ry);
  }

  function isPalmTouch(t) {
    return touchRadius(t) >= PALM.radius;
  }

  // Why these finger touches look like a hand, or "" when they look like fingers.
  function palmReason(fingers) {
    if (fingers.length >= 3) return "many";
    for (let i = 0; i < fingers.length; i++) {
      if (isPalmTouch(fingers[i])) return "big";
    }
    if (fingers.length === 2) {
      const d = Math.hypot(fingers[1].clientX - fingers[0].clientX, fingers[1].clientY - fingers[0].clientY);
      if (d < PALM.minPinchDist) return "close";
    }
    return "";
  }

  // A finger on a button gets its tap, whatever the palm rules say: they only stop
  // zoom and scroll. Not while the pen itself is on the glass, where a touch is the
  // writing hand, and not for a touch that lands together with others.
  function isLoneButtonTap(e) {
    const Q = window.QuestionInkController;
    if (Q && typeof Q.penBusy === "function") Q.penBusy(); // lets a stuck "pen down" release itself
    if (Q && Q._penDown) return false;
    const changed = e.changedTouches || [];
    if (changed.length !== 1) return false;
    const t = changed[0];
    if (t.touchType === "stylus") return false;
    const target = t.target && t.target.closest ? t.target : e.target;
    return Boolean(target && target.closest && target.closest(INTERACTIVE));
  }


  // A tap that answers at once: an option picks as soon as the press lifts, however
  // short or long, instead of waiting for the browser's click (which iPad can hold
  // back after the pen, drop for a tap that drifts a little, or lose to the palm
  // guard). The palm rules only stop zoom and scroll; here only two things keep a
  // press from picking: it moved (a scroll or a stroke starting there, or the
  // browser took it over for scrolling), or it is a finger while the pen is on
  // the glass (the writing hand). The browser's own click after a press is
  // swallowed, so a multiple-choice option never toggles twice; a click with no
  // press seen (mouse, keyboard) still works.
  const QUICK_TAP = { slopTouch: 14, slopPen: 10, eatClickMs: 1000 };
  function bindQuickTap(el, handler) {
    if (!el) return;
    let down = null;
    let decidedAt = 0;
    el.addEventListener("pointerdown", (e) => {
      if (e.pointerType !== "touch" && e.pointerType !== "pen") return;
      if (typeof e.button === "number" && e.button > 0) return;
      const Q = window.QuestionInkController;
      if (Q && typeof Q.penBusy === "function") Q.penBusy(); // lets a stuck "pen down" release itself
      down = {
        id: e.pointerId, type: e.pointerType, x: e.clientX, y: e.clientY,
        reject: e.pointerType === "touch" && Boolean(Q && Q._penDown)
      };
    });
    el.addEventListener("pointermove", (e) => {
      if (!down || e.pointerId !== down.id) return;
      const slop = down.type === "pen" ? QUICK_TAP.slopPen : QUICK_TAP.slopTouch;
      if (Math.hypot(e.clientX - down.x, e.clientY - down.y) > slop) down.reject = true;
    });
    el.addEventListener("pointercancel", (e) => {
      if (down && e.pointerId === down.id) { down = null; decidedAt = Date.now(); }
    });
    el.addEventListener("pointerup", (e) => {
      if (!down || e.pointerId !== down.id) return;
      const d = down;
      down = null;
      decidedAt = Date.now();
      const slop = d.type === "pen" ? QUICK_TAP.slopPen : QUICK_TAP.slopTouch;
      if (d.reject || Math.hypot(e.clientX - d.x, e.clientY - d.y) > slop) {
        touchLog("button", d.type === "pen" ? "pen-move" : "moved");
        return;
      }
      handler(e);
    });
    el.addEventListener("click", (e) => {
      if (decidedAt && Date.now() - decidedAt < QUICK_TAP.eatClickMs) {
        decidedAt = 0;
        e.preventDefault();
        e.stopImmediatePropagation();
        return;
      }
      handler(e);
    });
  }
  window.QBQuickTap = bindQuickTap;

  window.QBPalmGuard = {
    settings: PALM, touchRadius, isPalmTouch, palmReason, isLoneButtonTap,
    log: touchLog, readLog: readTouchLog, clearLog: clearTouchLog
  };

  function getFingerTouches(touchList) {
    const out = [];
    for (let i = 0; i < touchList.length; i++) {
      // A finger on the floating calculator is not half of a pinch on the card
      if (touchList[i].target?.closest?.("#calcWindow")) continue;
      if (!isStylusTouch(touchList[i])) out.push(touchList[i]);
    }
    return out;
  }

  class CardZoomPanController {
    constructor(opts) {
      this.workspaceEl = opts.workspaceEl || document.getElementById("viewWorkspace");
      this.hostEl = opts.hostEl;
      this.contentEl = opts.contentEl;
      this.resetPillEl = opts.resetPillEl;
      this.resetTextEl = opts.resetTextEl;
      this.isFingerDrawOn = opts.isFingerDrawOn || (() => false);
      this.isLassoDragging = opts.isLassoDragging || (() => false);
      this.onZoomSettled = opts.onZoomSettled || (() => {});
      this.onZoomChange = opts.onZoomChange || (() => {});

      // fit: the scale that makes the fixed-width layout fill the screen.
      // scale: the whole transform scale, fit times the user's own zoom.
      this.fit = 1.0;
      this.lastViewW = 0;
      this.scale = 1.0;
      this.tx = 0;
      this.ty = 0; // GPU-only vertical offset used exclusively during active pinch gestures
      this.gesture = null;
      this.settleTimer = null;

      guardHolders.add(this);
      this.bindEvents();
      this.observeContentSize();
      this.observeHostWidth();
      this.fit = this.computeFit();
      this.scale = this.fit;
      this.tx = this.restTx(this.scale);
      this.syncHostHeight();
      this.applyTransform({ crisp: true });
      // The pen touched down while the hand had started a pinch or pan: undo that.
      this._onPenDown = () => this.cancelForPen();
      window.addEventListener("qb-pen-down", this._onPenDown);
    }

    cancelForPen() {
      this.enterPalm("pen-glass");
    }

    // The touches on the screen are a hand: undo whatever pinch or pan they started
    // and ignore them until every finger has lifted.
    enterPalm(why = "") {
      const g = this.gesture;
      if (g && g.type === "palm") return;
      if (g && (g.type === "pinch" || g.type === "pinch_pending")) touchLog("zoom", why || "hand");
      if (g && g.type === "pinch") {
        this.scale = g.startScale;
        this.tx = g.startTx;
        this.ty = g.startTy;
        this.applyTransform({ animate: false });
        this.onZoomChange(this.scale);
        this.scheduleSettle();
      } else if (g && g.type === "pinch_pending" && g.prev?.type === "pan" && g.prev.moved &&
          Date.now() - (g.prev.startAt || 0) < PALM.panUndoMs) {
        // A palm landing while a pan has only just begun: undo that pan too.
        this.tx = g.prev.startTx;
        this.applyTransform({ animate: false });
        selfScrollTo(0, Math.max(0, g.prev.startScrollY));
        this.scheduleSettle();
      } else if (g && g.type === "pan" && g.moved) {
        // Undo only a pan that has just begun (a palm landing and dragging). A long
        // pan was the reader's own: undoing it threw the page back to where the pan
        // started, as far as the top. Leave the page where it is.
        if (Date.now() - (g.startAt || 0) < PALM.panUndoMs) {
          this.tx = g.startTx;
          this.applyTransform({ animate: false });
          selfScrollTo(0, Math.max(0, g.startScrollY));
          this.scheduleSettle();
        } else {
          touchLog("palm", `移動中停下，不拉回（已移動 ${Math.round(Math.abs(window.scrollY - g.startScrollY))} px）`);
          this.finishPan();
        }
      }
      this.gesture = { type: "palm", evidence: false, at: Date.now(), why };
    }

    // Two fingers just touched down: may they try a pinch? Not while the pen is on the
    // glass. A "hand" that started only a moment ago (the first finger landed flat or
    // right after a palm or after writing) still gets the chance; one that was three
    // or more contacts, a jump, or the pen, does not.
    canTryPinch() {
      const Q = window.QuestionInkController;
      if (Q && typeof Q.penBusy === "function") Q.penBusy(); // lets a stuck "pen down" release itself
      if (Q && Q._penDown) return false;
      const g = this.gesture;
      if (!g || g.type === "pan" || g.type === "pinch_ending") return true;
      if (g.type === "palm") {
        return Date.now() - (g.at || 0) < 400 && !["many", "jump", "pen-glass"].includes(g.why);
      }
      return false;
    }

    // baseDist: the gap when the fingers landed, so the zoom follows the whole spread
    // and not only what came after the pinch was recognised.
    beginPinch(t1, t2, baseDist = null) {
      const now = Math.hypot(t2.clientX - t1.clientX, t2.clientY - t1.clientY) || 1;
      const dist = baseDist !== null ? Math.max(1, baseDist) : now;
      const midX = (t1.clientX + t2.clientX) / 2;
      const midY = (t1.clientY + t2.clientY) / 2;
      // Snapshot layout coordinates ONCE at pinch start; touchmove stays 100% pure GPU!
      const hostRect = this.hostEl.getBoundingClientRect();
      const bounds = this.getBounds(this.scale);
      this.gesture = {
        type: "pinch",
        startDist: Math.max(dist, PALM.pinchMinDist),
        distOffset: Math.max(0, PALM.pinchMinDist - dist),
        startScale: this.scale,
        startTx: this.tx,
        startTy: this.ty,
        startHostLeft: hostRect.left,
        startHostTop: hostRect.top,
        startBaseLeft: bounds.baseLeft,
        startBaseW: bounds.baseW,
        startViewW: bounds.viewW,
        lastMidY: midY,
        contentX: ((midX - hostRect.left) - bounds.baseLeft - this.tx) / this.scale,
        contentY: ((midY - hostRect.top) - this.ty) / this.scale
      };
      // The block under the fingers: if something above it changes height mid-pinch (a
      // card coming within reach finishes loading), the zoom follows it (keepPinch).
      this.gesture.pin = this.blockAt(this.gesture.contentY);
    }

    // Close a gesture whose touch end never arrived, keeping where the cards are now.
    dropStaleGesture() {
      const g = this.gesture;
      if (!g) return;
      touchLog("stale", g.type);
      if (g.type === "pinch" || g.type === "pinch_ending") this.keepPinch();
      this.gesture = null;
      if (g.type === "pinch" || g.type === "pinch_ending") {
        if (this.getZoom() < 1.06) this.resetZoom({ animate: false });
        else { this.commitVerticalOffset(); this.scheduleSettle(); }
      } else if (g.type === "pan" && g.moved) {
        this.finishPan();
      }
    }

    // ---- One-finger scroll at normal size: watch it, rein in palm-like swipes ----
    startScrollTrack(e, t) {
      if (this.isFingerDrawOn() || this.isLassoDragging()) { this.scrollTrack = null; return; }
      const now = Date.now();
      const Q = window.QuestionInkController;
      const sincePen = now - (Q?._penUpAt || 0);
      const tr = { id: t.identifier, samples: [{ t: now, y: t.clientY }], mode: "native", palmLike: false, capped: 0 };
      // Right after writing, the touch is most likely the writing hand: the app scrolls it
      // itself (no glide, at most ownMaxStepPx per event). A tap on a button stays a tap.
      if (sincePen < PALM.ownScrollAfterPenMs && !isLoneButtonTap(e)) {
        tr.mode = "own";
        tr.palmLike = true;
        tr.why = "剛寫完字";
        if (e.cancelable) e.preventDefault();
      }
      this.scrollTrack = tr;
    }

    // Returns true when the move was handled here (the app scrolled it).
    moveScrollTrack(e, fingers) {
      const tr = this.scrollTrack;
      if (!tr || this.gesture || fingers.length !== 1 || fingers[0].identifier !== tr.id) return false;
      const t = fingers[0];
      const now = Date.now();
      const prev = tr.samples[tr.samples.length - 1];
      const step = t.clientY - prev.y;
      const dt = Math.max(1, now - prev.t);
      tr.samples.push({ t: now, y: t.clientY });
      if (tr.samples.length > 12) tr.samples.shift();
      // A jump is one step far bigger than the step before it. A real flick speeds up
      // over several events, so its steps grow gradually.
      const prevStep = tr.lastStep || 0;
      tr.lastStep = Math.abs(step);
      if (Math.abs(step) >= PALM.flingJumpPx && Math.abs(step) >= 3 * Math.max(prevStep, 10) && dt <= 40) {
        tr.palmLike = true;
        if (!tr.why) tr.why = `接觸點一下跳 ${Math.round(Math.abs(step))} px`;
        if (tr.mode === "native" && e.cancelable) tr.mode = "own";
      }
      if (tr.mode !== "own") return false;
      if (e.cancelable) e.preventDefault();
      const want = -step;
      const applied = clamp(want, -PALM.ownMaxStepPx, PALM.ownMaxStepPx);
      tr.capped += Math.abs(want - applied);
      if (applied) selfScrollTo(0, Math.max(0, window.scrollY + applied));
      return true;
    }

    endScrollTrack(e, fingers) {
      const now = Date.now();
      this.activeTouches = fingers.length;
      if (fingers.length === 0) this.lastTouchEndAt = now;
      const tr = this.scrollTrack;
      if (!tr) return;
      const ended = Array.from(e.changedTouches || []).some((t) => t.identifier === tr.id);
      if (!ended) return;
      this.scrollTrack = null;
      if (tr.mode === "own") {
        if (tr.capped >= 1) touchLog("speed", `${tr.why || ""}，少捲 ${Math.round(tr.capped)} px`);
        return;
      }
      // Release speed from the last ~80 ms of the finger's path (px per ms; up is negative).
      const last = tr.samples[tr.samples.length - 1];
      let first = last;
      for (let i = tr.samples.length - 1; i >= 0; i--) {
        if (last.t - tr.samples[i].t > 80) break;
        first = tr.samples[i];
      }
      const v = last.t > first.t ? (last.y - first.y) / (last.t - first.t) : 0;
      const speed = Math.abs(v);
      const maxPx = tr.palmLike ? PALM.palmFlingMaxPx : speed > PALM.flingMaxPxPerMs ? PALM.flingMaxPx : 0;
      if (!maxPx || speed < 0.3) return;
      this.flingGuard = {
        fromY: window.scrollY,
        dir: v < 0 ? 1 : -1, // finger up: the page scrolls down
        maxPx,
        speed: speed.toFixed(1),
        why: tr.palmLike ? (tr.why || "像手掌") : "速度太快",
        until: now + PALM.flingGuardMs,
        docH: document.documentElement.scrollHeight
      };
    }

    standDown() {
      this.zoomEndGuard = null;
      this.flingGuard = null;
      this.clampWant = null;
    }

    // Stop the browser's own glide, then put the page at y.
    forceScroll(y) {
      const root = document.documentElement;
      const prev = root.style.overflow;
      root.style.overflow = "hidden";
      selfScrollTo(0, Math.max(0, y));
      requestAnimationFrame(() => {
        root.style.overflow = prev;
        selfScrollTo(0, Math.max(0, y));
      });
    }

    onWindowScroll() {
      const y = window.scrollY;
      const now = Date.now();
      const ss = lastSelfScroll;
      if (!selfScrolling && !(ss && Math.abs(y - ss.y) < 1.5 && now - ss.at < 200)) {
        this.lastNativeScrollAt = now;
        this.anchorFixed = false;
      }
      if (this.held) this.armHeld();
      if (!this._anchorRaf) {
        // The reading place moves on with the page. A height change that lands in the
        // same frame is caught first (keepReadingPlace measures before it picks anew).
        this._anchorRaf = requestAnimationFrame(() => {
          this._anchorRaf = 0;
          this.keepReadingPlace();
        });
      }
      const zg = this.zoomEndGuard;
      // The page grew or shrank (a solution opened, a card loaded): its own move is not
      // the kind this guard is for.
      if (zg && (now > zg.until || Math.abs(document.documentElement.scrollHeight - zg.docH) > 1)) this.zoomEndGuard = null;
      else if (zg && !this.gesture && !this.activeTouches && Math.abs(y - zg.target) > PALM.zoomEndSlackPx) {
        this.zoomEndGuard = null;
        touchLog("zoom-end", `頁面位置 ${Math.round(y)} 拉回 ${Math.round(zg.target)}`);
        this.forceScroll(zg.target);
        this.lastScrollY = zg.target;
        return;
      }
      const fg = this.flingGuard;
      if (fg && (now > fg.until || Math.abs(document.documentElement.scrollHeight - fg.docH) > 1)) this.flingGuard = null;
      else if (fg && !this.activeTouches) {
        const moved = (y - fg.fromY) * fg.dir;
        if (moved > fg.maxPx) {
          this.flingGuard = null;
          const stop = fg.fromY + fg.dir * fg.maxPx;
          touchLog("fling", `${fg.why}，放開時每毫秒 ${fg.speed} px，滑行 ${Math.round(moved)} px 停在 ${fg.maxPx} px`);
          this.forceScroll(stop);
          this.lastScrollY = stop;
          return;
        }
      }
      // The page landing at the very top with no finger down and no glide from a recent
      // touch: likely the system's scroll-to-top (a tap on the status bar). Logged only.
      if (y <= 2 && (this.lastScrollY || 0) >= 600 && !this.activeTouches && now - (this.lastTouchEndAt || 0) > 1500) {
        touchLog("top", `從 ${Math.round(this.lastScrollY)} 到 0`);
      }
      this.lastScrollY = y;
    }

    // Remember where each finger was, and return the farthest any finger moved since
    // the last touch event (a palm's patches merging or splitting jump far).
    trackJump(fingers) {
      const prev = this.lastTouchPos || new Map();
      const next = new Map();
      let far = 0;
      for (let i = 0; i < fingers.length; i++) {
        const t = fingers[i];
        const p = prev.get(t.identifier);
        if (p) far = Math.max(far, Math.hypot(t.clientX - p.x, t.clientY - p.y));
        next.set(t.identifier, { x: t.clientX, y: t.clientY });
      }
      this.lastTouchPos = next;
      return far;
    }

    observeContentSize() {
      if (!this.contentEl || typeof ResizeObserver === "undefined") return;
      this.ro = new ResizeObserver(() => {
        if (this.gesture?.type === "pinch") { this.keepPinch(); return; }
        this.syncHostHeight();
        this.keepReadingPlace();
      });
      this.ro.observe(this.contentEl);
    }

    // ---- Keep the reading place when something above it changes height ----
    // A question card above the screen can grow or shrink on its own: it finishes
    // loading (a card comes within reach after zooming out or scrolling up and shows
    // its saved pad height, its 作答紀錄 bar or a pad stretched to fit its ink), or a
    // panel above opens or closes. Safari on iPad does not hold the page still when that
    // happens, so the text being read slides down or up by that much (on zooming back
    // to 100% this looked like being sent up the page). Here the block under the reading
    // line is remembered (a card, or the part of it there: its stem, pad or solution),
    // by where it sits in the question stack, and when that changes the page is moved
    // by the same amount, so it stays put on the screen.
    readingLineY() {
      return window.innerHeight * PALM.readingLine;
    }

    // Where an element sits in the question stack (stack px, before the zoom),
    // whatever the page's scroll or the zoom.
    stackTopOf(el) {
      const hostTop = this.hostEl.getBoundingClientRect().top;
      return (el.getBoundingClientRect().top - hostTop - this.ty) / (this.scale || 1);
    }

    // Shown on the page: still in it and not hidden (a hidden block measures 0 x 0 at
    // the screen's corner, which is no place at all).
    shown(el) {
      if (!el || !el.isConnected) return false;
      const r = el.getBoundingClientRect();
      return r.bottom > r.top;
    }

    // The blocks that the stack line y runs through (or the first below it): the card,
    // then the part of it there, a few levels deep, each with where it sat in the stack.
    // A part can later be hidden (a panel collapsed) or redrawn: the reading place then
    // falls back to the innermost one still shown, measured from where it was.
    blockAt(y) {
      if (!this.hostEl || !this.contentEl) return null;
      const hostTop = this.hostEl.getBoundingClientRect().top;
      const s = this.scale || 1;
      let list = this.contentEl.children || [];
      const chain = [];
      let idx = -1;
      for (let depth = 0; depth < 4 && list && list.length; depth++) {
        let next = null;
        for (let i = 0; i < list.length; i++) {
          const el = list[i];
          const r = el.getBoundingClientRect();
          if (!(r.bottom > r.top)) continue; // hidden
          if (depth > 0 && !inFlow(el)) continue;
          if ((r.bottom - hostTop - this.ty) / s > y) { next = el; if (depth === 0) idx = i; break; }
        }
        if (!next) break;
        chain.push({ el: next, off: this.stackTopOf(next) });
        list = next.children;
      }
      return chain.length ? { chain, idx } : null;
    }

    captureAnchor() {
      if (!this.hostEl) return;
      const line = (this.readingLineY() - this.hostEl.getBoundingClientRect().top - this.ty) / (this.scale || 1);
      this.anchor = this.blockAt(line);
      this.anchorFixed = false;
    }

    // The innermost remembered block still shown, or the card now in the same place in
    // the stack (the card was redrawn), with where the remembered one sat.
    anchorRef(a) {
      if (!a) return null;
      for (let i = a.chain.length - 1; i >= 0; i--) {
        if (this.shown(a.chain[i].el)) return { el: a.chain[i].el, off: a.chain[i].off, depth: i };
      }
      const c = this.contentEl?.children?.[a.idx];
      if (c && this.shown(c)) return { el: c, off: a.chain[0].off, depth: -1 };
      return null;
    }

    // Measure the remembered place anew after a correction: keep the blocks still shown.
    rebase(a) {
      const ref = this.anchorRef(a);
      if (!ref) return null;
      if (ref.depth < 0) return { chain: [{ el: ref.el, off: this.stackTopOf(ref.el) }], idx: a.idx };
      const chain = a.chain.slice(0, ref.depth + 1).map((c) => ({ el: c.el, off: this.stackTopOf(c.el) }));
      return { chain, idx: a.idx };
    }

    // After a correction: keep the same place (when fixed) or pick the block on the line.
    refreshAnchor() {
      const a = this.anchorFixed ? this.rebase(this.anchor) : null;
      if (a) this.anchor = a;
      else this.captureAnchor();
    }

    // How far the remembered place moved in the stack since it was remembered.
    anchorDrift(a = this.anchor) {
      const ref = this.anchorRef(a);
      if (!ref) return 0;
      return this.stackTopOf(ref.el) - ref.off;
    }

    // A tap or click on the cards (open or close a solution, a button): the place is
    // what was tapped, so a panel opening or closing under it doesn't move it.
    anchorAtTap(e) {
      if (!this.hostEl || this.gesture || !e || typeof e.clientY !== "number" || e.detail === 0) return;
      const hr = this.hostEl.getBoundingClientRect();
      if (e.clientY < hr.top || e.clientY > hr.top + hr.height) return;
      const a = this.blockAt((e.clientY - hr.top - this.ty) / (this.scale || 1));
      if (!a) return;
      this.anchor = a;
      this.anchorFixed = true;
    }

    // Mid-pinch (or with one pinch finger still down): the zoom is drawn from where the
    // fingers' spot was in the stack when the pinch began. Something above it changing
    // height moves that spot: follow it, so the text under the fingers stays there.
    keepPinch() {
      const g = this.gesture;
      const a = g && g.pin;
      if (!a) return;
      const dc = this.anchorDrift(a);
      if (Math.abs(dc) < 0.01) return;
      g.pin = this.rebase(a);
      if (g.type === "pinch") {
        g.contentY += dc;
        g.startTy -= dc * g.startScale; // a palm undoing the pinch puts the same text back
      }
      this.ty -= dc * this.scale;
      this.applyTransform({ animate: false });
      if (Math.abs(dc * this.scale) >= PALM.anchorLogPx) touchLog("anchor", `縮放中上方的內容變了 ${Math.round(dc * this.scale)} px，已讓畫面停在原處`);
    }

    // Safari is scrolling the page itself: a finger is down that the App lets the
    // browser scroll, or the page moved by itself (a glide) a moment ago.
    mustHold() {
      if (this.activeTouches > 0) {
        if (this.gesture) return false; // palm, pan, two fingers: the App holds those touches
        const tr = this.scrollTrack;
        return !(tr && tr.mode === "own");
      }
      return Date.now() - (this.lastNativeScrollAt || 0) < PALM.anchorHoldQuietMs;
    }

    keepReadingPlace() {
      const g = this.gesture;
      if (g && (g.type === "pinch" || g.type === "pinch_ending")) { this.keepPinch(); return; }
      if (!this.hostEl) return;
      const now = Date.now();
      if (now - lastAppScrollAt < PALM.anchorAfterAppScrollMs) {
        // The App just scrolled (next question, a jump): its place wins.
        this.held = null;
        this.clampWant = null;
        this.captureAnchor();
        return;
      }
      const d = this.anchorDrift() * this.scale;
      let shift = Math.abs(d) >= 0.5 ? d : 0;
      const hold = this.mustHold();
      const cw = this.clampWant;
      if (cw && now > cw.until) this.clampWant = null;
      else if (cw && !hold && !(g && g.type !== "palm")) {
        // The zoom ended too near the bottom for the page: go on as the page grows.
        cw.y += shift;
        const max = Math.max(0, document.documentElement.scrollHeight - window.innerHeight);
        const extra = Math.min(cw.y, max) - (window.scrollY + shift);
        if (extra > 1) shift += extra;
        if (cw.y <= max + 1) this.clampWant = null;
      }
      if (shift && hold) {
        if (!this.held) this.held = { px: 0, fromY: window.scrollY, at: now };
        this.held.px += shift;
        this.armHeld();
      } else if (shift) {
        this.shiftPage(shift, `上方的內容變了 ${Math.round(shift)} px，已讓畫面停在原處`);
      } else {
        const docH = document.documentElement.scrollHeight;
        if (this.zoomEndGuard) this.zoomEndGuard.docH = docH;
        if (this.flingGuard) this.flingGuard.docH = docH;
      }
      this.refreshAnchor();
    }

    // Move the page by px (down for a change above that grew), guards and pan with it.
    shiftPage(px, why) {
      // The guards measure from where the page was: move their marks with it first
      // (the scroll below reaches them at once).
      const docH = document.documentElement.scrollHeight;
      if (this.zoomEndGuard) { this.zoomEndGuard.target += px; this.zoomEndGuard.docH = docH; }
      if (this.flingGuard) { this.flingGuard.fromY += px; this.flingGuard.docH = docH; }
      const g = this.gesture;
      if (g && g.type === "pan") g.startScrollY += px;
      selfScrollTo(0, Math.max(0, window.scrollY + px));
      if (Math.abs(px) >= PALM.anchorLogPx) touchLog("anchor", why);
    }

    // Check again once the page has been still for a moment.
    armHeld() {
      const gen = (this.heldGen = (this.heldGen || 0) + 1);
      setTimeout(() => { if (gen === this.heldGen) this.releaseHeld(); }, PALM.anchorHoldQuietMs);
    }

    releaseHeld() {
      const h = this.held;
      if (!h) return;
      const now = Date.now();
      if (now - lastAppScrollAt < PALM.anchorAfterAppScrollMs) { this.held = null; return; }
      if (this.mustHold() && now - h.at < PALM.anchorHoldMaxMs) { this.armHeld(); return; }
      this.held = null;
      // Measure anything that changed since (it may add to or cancel what is held).
      const more = this.anchorDrift() * this.scale;
      const px = h.px + (Math.abs(more) >= 0.5 ? more : 0);
      const moved = Math.abs(window.scrollY - h.fromY);
      if (moved > PALM.anchorHoldMovePx) {
        // They scrolled on meanwhile: wherever they stopped is their place now.
        if (Math.abs(px) >= PALM.anchorLogPx) touchLog("anchor-skip", `捲動中上方的內容變了 ${Math.round(px)} px，畫面已被捲走，不再拉回`);
      } else if (Math.abs(px) >= 0.5) {
        this.shiftPage(px, `上方的內容變了 ${Math.round(px)} px（等手指放開），已讓畫面停在原處`);
      }
      this.refreshAnchor();
    }

    // A rotation, a split screen or a hidden view coming back changes the width there is
    // to fill: scale the same layout again instead of letting the text wrap anew.
    observeHostWidth() {
      if (!this.hostEl) return;
      const onResize = () => this.refit();
      if (typeof ResizeObserver !== "undefined") {
        this.hostRo = new ResizeObserver(onResize);
        this.hostRo.observe(this.hostEl);
      }
      window.addEventListener("resize", onResize, { passive: true });
      window.addEventListener("orientationchange", () => setTimeout(onResize, 250), { passive: true });
    }

    computeFit() {
      const viewW = this.hostEl?.clientWidth || 0;
      const layoutW = this.contentEl?.offsetWidth || 0;
      if (viewW <= 0 || layoutW <= 0) return this.fit || 1;
      this.lastViewW = viewW;
      const target = Math.min(DOC_MAX_VISUAL_WIDTH, viewW - DOC_SIDE_MARGIN);
      return Math.max(0.2, Math.round((target / layoutW) * 10000) / 10000);
    }

    refit() {
      if (!this.hostEl || !this.contentEl || this.gesture) return;
      const viewW = this.hostEl.clientWidth || 0;
      if (viewW <= 0) return;
      // Grow only on a real change: a scroll bar that comes and goes on a computer would
      // otherwise make the page shrink and grow without end.
      if (this.lastViewW && viewW >= this.lastViewW && viewW - this.lastViewW <= 20) return;
      const zoom = this.getZoom();
      const nextFit = this.computeFit();
      if (Math.abs(nextFit - this.fit) < 0.0005) return;
      this.fit = nextFit;
      this.scale = nextFit * (zoom > 1.01 ? zoom : 1);
      this.ty = 0;
      this.tx = this.restTx(this.scale);
      this.syncHostHeight();
      this.applyTransform({ crisp: true });
      this.onZoomChange(this.getZoom());
      this.onZoomSettled(this.scale);
    }

    // The whole scale the cards are drawn at (canvases use it to stay sharp).
    getScale() {
      return this.scale;
    }

    // The user's own zoom: 1 means the cards just fill the screen.
    getZoom() {
      return this.scale / (this.fit || 1);
    }

    // The sideways offset nearest the current one that keeps the cards in view
    // (centred when they are narrower than the screen).
    restTx(scale = this.scale) {
      const { minTx, maxTx } = this.getBounds(scale);
      return clamp(this.tx, minTx, maxTx);
    }

    getState() {
      return {
        scale: this.scale,
        tx: this.tx,
        ty: this.ty
      };
    }

    getBounds(scale = this.scale) {
      if (!this.hostEl || !this.contentEl) {
        return { minTx: 0, maxTx: 0, viewW: 1, baseW: 1, baseH: 1, baseLeft: 0 };
      }
      const viewW = this.hostEl.clientWidth || window.innerWidth || 1;
      const baseW = this.contentEl.offsetWidth || viewW;
      const baseH = this.contentEl.offsetHeight || 1;
      const baseLeft = this.contentEl.offsetLeft || Math.max(0, (viewW - baseW) / 2);
      const scaledW = baseW * scale;

      let minTx;
      let maxTx;
      if (scaledW > viewW) {
        // Full-bleed edge-to-edge across the entire screen (left = 0, right = viewW)
        maxTx = -baseLeft;
        minTx = viewW - scaledW - baseLeft;
      } else {
        const centeredTx = (viewW - scaledW) / 2 - baseLeft;
        minTx = centeredTx;
        maxTx = centeredTx;
      }
      return { minTx, maxTx, viewW, baseW, baseH, baseLeft };
    }

    syncHostHeight(scale = this.scale) {
      if (!this.hostEl || !this.contentEl) return;
      if (Math.abs(scale - 1) <= 0.001) {
        this.hostEl.style.height = "";
      } else {
        const baseH = this.contentEl.offsetHeight || 0;
        if (baseH > 0) {
          this.hostEl.style.height = `${Math.ceil(baseH * scale)}px`;
        }
      }
    }

    updateOverlayUI() {
      const zoom = this.getZoom();
      const zoomed = zoom > 1.01;
      if (this.workspaceEl) {
        this.workspaceEl.classList.toggle("is-card-zoomed", zoomed);
      }
      if (this.resetPillEl) {
        this.resetPillEl.classList.toggle("hidden", !zoomed);
      }
      if (this.resetTextEl) {
        this.resetTextEl.textContent = `${Math.round(zoom * 100)}%`;
      }
    }

    applyTransform({ animate = false, visualTx = null, visualTy = null, crisp = false } = {}) {
      if (!this.contentEl) return;
      const drawTx = visualTx !== null ? visualTx : this.tx;
      const drawTy = visualTy !== null ? visualTy : this.ty;
      this.contentEl.style.transition = animate ? "transform 0.22s cubic-bezier(0.22, 1, 0.36, 1)" : "none";
      if (Math.abs(this.scale - 1) <= 0.001 && Math.abs(drawTx) < 0.5 && Math.abs(drawTy) < 0.5) {
        this.contentEl.classList.remove("is-transforming");
        this.contentEl.style.transform = "";
        this.contentEl.style.transformOrigin = "";
      } else if (crisp) {
        // Settled idle state: drop will-change & 3D layer so WebKit/Blink silently re-rasterizes
        // vector text, KaTeX math, and SVGs natively at full zoomed resolution with zero flash.
        this.contentEl.classList.remove("is-transforming");
        this.contentEl.style.transformOrigin = "0 0";
        this.contentEl.style.transform = `translate(${drawTx.toFixed(1)}px, ${drawTy.toFixed(1)}px) scale(${this.scale.toFixed(4)})`;
      } else {
        this.contentEl.classList.add("is-transforming");
        this.contentEl.style.transformOrigin = "0 0";
        this.contentEl.style.transform = `translate3d(${drawTx.toFixed(1)}px, ${drawTy.toFixed(1)}px, 0) scale(${this.scale.toFixed(4)})`;
      }
      this.updateOverlayUI();
    }

    // Atomically convert GPU vertical pinch offset (this.ty) into native window.scrollY with ZERO visual jump
    commitVerticalOffset() {
      if (!this.hostEl || !this.contentEl) return;
      const pendingTy = this.ty;
      this.ty = 0;

      // 1. Update host height FIRST so document scroll range matches the new scaled height
      this.syncHostHeight(this.scale);

      // 2. Compute exact scroll target to preserve pixel-for-pixel vertical anchor
      const maxScrollY = Math.max(0, document.documentElement.scrollHeight - window.innerHeight);
      const wantY = window.scrollY - pendingTy;
      const targetScrollY = clamp(Math.round(wantY), 0, maxScrollY);
      this.lastZoomTarget = targetScrollY;
      this.noteClamp(wantY, targetScrollY);

      // 3. Apply transform (ty = 0, no competing CSS transition) and scrollTo in the exact same frame
      this.applyTransform({ animate: false, visualTy: 0 });
      if (Math.abs(pendingTy) > 0.5 || Math.abs(window.scrollY - targetScrollY) > 1) {
        selfScrollTo(0, targetScrollY);
        requestAnimationFrame(() => {
          if (!this.gesture && Math.abs(window.scrollY - targetScrollY) > 4) {
            selfScrollTo(0, targetScrollY);
          }
        });
      }
    }

    // The page was too short for the place the zoom wanted (cards below still loading):
    // remember it for a moment (see clampWant in keepReadingPlace).
    noteClamp(want, got) {
      this.clampWant = want - got > 1 ? { y: want, until: Date.now() + PALM.clampWantMs } : null;
      if (this.clampWant) touchLog("clamp", `頁面不夠長，縮放後少捲 ${Math.round(want - got)} px`);
    }

    scheduleSettle() {
      if (this.settleTimer) clearTimeout(this.settleTimer);
      this.settleTimer = setTimeout(() => {
        if (!this.gesture) {
          this.applyTransform({ animate: false, crisp: true });
        }
        this.syncHostHeight();
        this.onZoomSettled(this.scale);
      }, 180);
    }

    setZoom(nextScale, { anchorClientX = null, anchorClientY = null, animate = false } = {}) {
      if (!this.hostEl || !this.contentEl) return;
      const prevScale = this.scale;
      const clamped = clamp(nextScale, MIN_SCALE * this.fit, MAX_SCALE * this.fit);
      const { minTx, maxTx, viewW, baseLeft } = this.getBounds(clamped);

      if (clamped <= this.fit * 1.01) {
        this.resetZoom({ silent: false, anchorClientY });
        return;
      }

      const hostRect = this.hostEl.getBoundingClientRect();
      const hostDocTop = hostRect.top + window.scrollY;
      const localX = anchorClientX !== null ? (anchorClientX - hostRect.left) : viewW / 2;
      const contentX = (localX - baseLeft - this.tx) / prevScale;
      const nextTx = clamp(localX - baseLeft - contentX * clamped, minTx, maxTx);

      const anchorScreenY = anchorClientY !== null ? anchorClientY : (window.innerHeight * 0.5);
      const localY = anchorScreenY - hostRect.top;
      const contentY = (localY - this.ty) / prevScale;
      const desiredScrollY = hostDocTop + contentY * clamped - anchorScreenY;

      this.scale = clamped;
      this.tx = nextTx;
      this.ty = 0;
      this.syncHostHeight(clamped);
      this.applyTransform({ animate: false });
      const maxScrollY = Math.max(0, document.documentElement.scrollHeight - window.innerHeight);
      const targetScrollY = clamp(Math.round(desiredScrollY), 0, maxScrollY);
      selfScrollTo(0, targetScrollY);
      this.onZoomChange(this.scale);
      this.scheduleSettle();
    }

    resetZoom({ silent = false, animate = false, anchorClientY = null } = {}) {
      // The view may have been hidden, rotated or resized since the last fit.
      const prevFit = this.fit;
      this.fit = this.computeFit();
      if (Math.abs(this.scale - prevFit) <= 0.001 && Math.abs(this.ty) < 0.5) {
        this.scale = this.fit;
        this.ty = 0;
        this.gesture = null;
        this.tx = this.restTx(this.fit);
        this.syncHostHeight();
        this.applyTransform({ animate: false, crisp: true });
        return;
      }

      const prevScale = this.scale;
      const prevTy = this.ty;
      let desiredScrollY = window.scrollY;
      if (this.hostEl && !silent) {
        const hostRect = this.hostEl.getBoundingClientRect();
        const hostDocTop = hostRect.top + window.scrollY;
        const anchorScreenY = anchorClientY !== null ? anchorClientY : (window.innerHeight * 0.5);
        const localY = anchorScreenY - hostRect.top;
        const contentY = (localY - prevTy) / prevScale;
        desiredScrollY = hostDocTop + contentY * this.fit - anchorScreenY;
      }

      this.scale = this.fit;
      this.ty = 0;
      this.gesture = null;
      this.tx = this.restTx(this.fit);
      // Atomic zero-jump handoff: remove transform with transition:none so CSS transition never fights window.scrollTo
      this.applyTransform({ animate: false });
      this.syncHostHeight();
      if (!silent) {
        const maxScrollY = Math.max(0, document.documentElement.scrollHeight - window.innerHeight);
        const targetScrollY = clamp(Math.round(desiredScrollY), 0, maxScrollY);
        this.lastZoomTarget = targetScrollY;
        this.noteClamp(desiredScrollY, targetScrollY);
        selfScrollTo(0, targetScrollY);
        // iPadOS Safari guard: WebKit may clamp scrollY asynchronously after host height shrinks or touchend finishes
        requestAnimationFrame(() => {
          if (this.getZoom() <= 1.001 && !this.gesture && Math.abs(window.scrollY - targetScrollY) > 4) {
            selfScrollTo(0, targetScrollY);
          }
        });
        this.onZoomChange(1.0);
        this.scheduleSettle();
      }
    }

    applyPanDelta(rawTx, targetScrollY = null) {
      const { minTx, maxTx } = this.getBounds(this.scale);
      let visualTx = rawTx;

      if (rawTx < minTx) {
        visualTx = minTx + (rawTx - minTx) * 0.14;
        this.tx = minTx;
      } else if (rawTx > maxTx) {
        visualTx = maxTx + (rawTx - maxTx) * 0.14;
        this.tx = maxTx;
      } else {
        this.tx = rawTx;
        visualTx = rawTx;
      }

      this.applyTransform({ animate: false, visualTx });
      if (targetScrollY !== null) {
        selfScrollTo(0, Math.max(0, targetScrollY));
      }
    }

    finishPan() {
      this.applyTransform({ animate: true });
      this.scheduleSettle();
    }

    bindEvents() {
      if (!this.hostEl) return;

      if (this.resetPillEl) {
        this.resetPillEl.addEventListener("click", () => this.resetZoom({ animate: false }));
      }
      this.lastScrollY = window.scrollY || 0;
      window.addEventListener("scroll", () => this.onWindowScroll(), { passive: true });
      window.addEventListener("click", (e) => this.anchorAtTap(e), { capture: true, passive: true });

      // Touch gestures on document host (strictly ignore Apple Pencil stylus!)
      this.hostEl.addEventListener("touchstart", (e) => {
        if (!this.hostEl || !this.contentEl) return;
        const fingers = getFingerTouches(e.touches);
        this.trackJump(fingers);
        this.activeTouches = fingers.length;
        // A new touch is a new intention: the guards of the last gesture stand down.
        this.zoomEndGuard = null;
        this.flingGuard = null;
        this.clampWant = null;
        this.anchorFixed = false;
        if (fingers.length !== 1) this.scrollTrack = null;
        // Every touch on the screen just landed: whatever gesture is still open lost
        // its touch end (the touched part of the page was redrawn and the end never
        // reached here). Close it instead of carrying a "hand" into this touch.
        const fresh = (e.touches?.length || 0) === (e.changedTouches?.length || 0);
        if (fresh && this.gesture) this.dropStaleGesture();
        if (fingers.length === 2 && this.canTryPinch()) {
          // Maybe a pinch: decide from how the two fingers move (touchmove). A finger
          // that landed on a button keeps its tap if the pair never moves.
          if (e.cancelable && !isLoneButtonTap(e)) e.preventDefault();
          const [a, b] = fingers;
          this.gesture = {
            type: "pinch_pending",
            ids: [a.identifier, b.identifier],
            d0: Math.hypot(b.clientX - a.clientX, b.clientY - a.clientY),
            mx0: (a.clientX + b.clientX) / 2,
            my0: (a.clientY + b.clientY) / 2,
            t0: Date.now(),
            prev: this.gesture
          };
          return;
        }
        const shape = fingers.length > 0 ? palmReason(fingers) : "";
        const recentPalm = Date.now() - (this.palmLiftedAt || 0) < PALM.afterMs;
        if (fingers.length > 0 && (penBusy() || recentPalm || this.gesture?.type === "palm" || shape)) {
          // A hand on the screen (while writing, or a palm by its shape): no zoom, no
          // pan, and no page scroll either.
          const Qc = window.QuestionInkController;
          this.enterPalm(shape || (Qc && Qc._penDown ? "pen-glass" : penBusy() ? "pen" : recentPalm ? "after-palm" : "hand"));
          if (shape) this.gesture.evidence = true;
          // ...but a lone fingertip on a button still gets its tap.
          if (isLoneButtonTap(e)) return;
          if (e.cancelable) e.preventDefault();
          const tgt = e.changedTouches?.[0]?.target || e.target;
          const why = shape || (penBusy() ? "pen" : recentPalm ? "after-palm" : "hand");
          touchLog(tgt && tgt.closest && tgt.closest(INTERACTIVE) ? "button" : "palm", why);
          return;
        }
        if (fingers.length === 2) {
          // Two fingers that may not try a pinch (pen on the glass): no zoom, no scroll.
          if (e.cancelable) e.preventDefault();
          this.enterPalm("pen-glass");
          touchLog("zoom", "pen-glass");
          return;
        }

        if (fingers.length === 1 && this.getZoom() <= 1.01 && !this.gesture) {
          this.startScrollTrack(e, fingers[0]);
        }

        if (fingers.length === 1 && this.getZoom() > 1.01) {
          if (this.gesture?.type === "pinch_ending") return;
          if (this.isFingerDrawOn() || this.isLassoDragging()) return;
          if (e.target.closest("button, a, input, textarea, select, label, .lasso-menu")) return;
          const t = fingers[0];
          this.gesture = {
            type: "pan",
            startX: t.clientX,
            startY: t.clientY,
            startTx: this.tx,
            startScrollY: window.scrollY,
            startAt: Date.now(),
            moved: false
          };
        }
      }, { passive: false });

      this.hostEl.addEventListener("touchmove", (e) => {
        if (!this.hostEl || !this.contentEl) return;
        const fingers = getFingerTouches(e.touches);
        if (fingers.length === 0) return;
        const far = this.trackJump(fingers);
        if (this.moveScrollTrack(e, fingers)) return;
        let gt = this.gesture?.type;

        if (gt === "pinch_pending") {
          if (e.cancelable) e.preventDefault();
          const g = this.gesture;
          const pick = (id) => fingers.find((t) => t.identifier === id);
          const a = pick(g.ids[0]);
          const b = pick(g.ids[1]);
          let why = "";
          if (fingers.length >= 3) why = "many";
          else if (far >= PALM.pinchJumpPx) why = "jump";
          else if (a && b && Math.max(touchRadius(a), touchRadius(b)) >= PALM.pinchPalmRadius) why = "big";
          if (!why && a && b) {
            const d = Math.hypot(b.clientX - a.clientX, b.clientY - a.clientY);
            const slide = Math.hypot((a.clientX + b.clientX) / 2 - g.mx0, (a.clientY + b.clientY) / 2 - g.my0);
            const opened = Math.abs(d - g.d0);
            if (opened >= PALM.pinchDecidePx && opened >= PALM.pinchVsSlide * slide) {
              this.beginPinch(a, b, g.d0);
              gt = "pinch"; // fall through: this move already zooms
            } else if (Date.now() - g.t0 > PALM.pinchDecideMs) {
              why = "still";
            }
          }
          if (why) {
            this.enterPalm(why);
            this.gesture.evidence = why !== "still";
            return;
          }
          if (this.gesture.type === "pinch_pending") return;
        }

        const jumped = (gt === "pinch" && far >= PALM.jumpPx) || (gt === "pan" && far >= PALM.panJumpPx);
        const inPinch = gt === "pinch" || gt === "pinch_ending";

        // A palm patch grows as the hand settles, and its patches jump about: switch to
        // "hand" the moment that shows, even mid-scroll. A pinch already under way is
        // not stopped for contact size (a thumb lies flat), only for a third contact
        // or a jump.
        if (gt !== "palm" && ((!inPinch && palmReason(fingers) === "big") || fingers.length >= 3 || jumped)) {
          const why = jumped ? "jump" : fingers.length >= 3 ? "many" : "big";
          this.enterPalm(why);
          this.gesture.evidence = true;
          touchLog("palm", why);
        } else if (gt === "palm" && !this.gesture.evidence && palmReason(fingers)) {
          this.gesture.evidence = true;
        }

        if (!this.gesture) return;

        if (this.gesture.type === "palm") {
          if (e.cancelable) e.preventDefault();
          return;
        }

        if (this.gesture.type === "pinch_ending") {
          // Swallow residual single-finger movement while the second pinch finger finishes lifting
          e.preventDefault();
          return;
        }

        if (this.gesture.type === "pinch" && fingers.length >= 2) {
          e.preventDefault();
          const [t1, t2] = fingers;
          const dist = Math.hypot(t2.clientX - t1.clientX, t2.clientY - t1.clientY) || 1;
          const midX = (t1.clientX + t2.clientX) / 2;
          const midY = (t1.clientY + t2.clientY) / 2;
          const g = this.gesture;
          g.lastMidY = midY;

          // Follow the fingers, but never more than a small step per event: a real pinch
          // stays within it, a palm's patches jumping apart would not.
          const wanted = g.startScale * ((dist + (g.distOffset || 0)) / g.startDist);
          const stepped = clamp(wanted, this.scale / PALM.maxStepRatio, this.scale * PALM.maxStepRatio);
          const nextScale = clamp(stepped, MIN_SCALE * this.fit, MAX_SCALE * this.fit);
          const scaledW = g.startBaseW * nextScale;
          let minTx;
          let maxTx;
          if (scaledW > g.startViewW) {
            maxTx = -g.startBaseLeft;
            minTx = g.startViewW - scaledW - g.startBaseLeft;
          } else {
            const cTx = (g.startViewW - scaledW) / 2 - g.startBaseLeft;
            minTx = cTx;
            maxTx = cTx;
          }

          const localMidX = midX - g.startHostLeft;
          const localMidY = midY - g.startHostTop;
          const nextTx = clamp(localMidX - g.startBaseLeft - g.contentX * nextScale, minTx, maxTx);
          const nextTy = localMidY - g.contentY * nextScale;

          this.scale = nextScale;
          this.tx = nextTx;
          this.ty = nextTy;

          // Pure GPU compositor transform only: ZERO layout read, ZERO height write, ZERO scrollBy!
          this.applyTransform({ animate: false });
          this.onZoomChange(this.scale);
          return;
        }

        if (this.gesture.type === "pan" && fingers.length === 1 && this.getZoom() > 1.01) {
          const t = fingers[0];
          const dx = t.clientX - this.gesture.startX;
          const dy = t.clientY - this.gesture.startY;
          if (!this.gesture.moved && Math.hypot(dx, dy) < 5) return;
          this.gesture.moved = true;
          e.preventDefault();
          this.applyPanDelta(this.gesture.startTx + dx, this.gesture.startScrollY - dy);
        }
      }, { passive: false });

      const finishPinchCommit = (anchorY) => {
        this.keepPinch(); // a change above not yet seen by the size watcher
        const pin = this.gesture && this.gesture.pin;
        this.gesture = null;
        this.lastZoomTarget = null;
        if (this.getZoom() < 1.06) {
          this.resetZoom({ animate: false, anchorClientY: anchorY ?? null });
        } else {
          // Single atomic ty -> scrollY handoff when fingers lift
          this.commitVerticalOffset();
          this.scheduleSettle();
        }
        const target = this.lastZoomTarget ?? window.scrollY;
        const kept = pin ? this.rebase(pin) : null;
        if (kept) {
          // The reading place is now the text that was under the fingers.
          this.anchor = kept;
          this.anchorFixed = true;
        } else {
          this.captureAnchor();
        }
        this.held = null;
        this.zoomEndGuard = { target, until: Date.now() + PALM.zoomEndGuardMs, docH: document.documentElement.scrollHeight };
      };

      const onTouchEnd = (e) => {
        const fingers = getFingerTouches(e.touches);
        this.trackJump(fingers);
        this.endScrollTrack(e, fingers);
        if (this.held && fingers.length === 0) this.armHeld();
        if (!this.gesture) return;
        const prevGesture = this.gesture;

        if (prevGesture.type === "pinch_pending") {
          if (fingers.length < 2) this.gesture = null;
          return;
        }

        if (prevGesture.type === "palm") {
          if (fingers.length === 0) {
            this.gesture = null;
            // Only a touch that looked like a palm keeps the next moment blocked: a
            // touch blocked only for being soon after writing or after a palm must not
            // start the wait again, or quick taps would keep the screen dead.
            if (prevGesture.evidence) this.palmLiftedAt = Date.now();
          }
          return;
        }

        if (prevGesture.type === "pinch" && fingers.length < 2) {
          if (fingers.length > 0) {
            // Wait until the remaining finger lifts so iPadOS Safari does not fight window.scrollTo during active touch
            this.gesture = { type: "pinch_ending", lastMidY: prevGesture.lastMidY, pin: prevGesture.pin };
            return;
          }
          finishPinchCommit(prevGesture.lastMidY);
          return;
        }

        if (prevGesture.type === "pinch_ending" && fingers.length === 0) {
          finishPinchCommit(prevGesture.lastMidY);
          return;
        }

        if (prevGesture.type === "pan" && fingers.length === 0) {
          this.gesture = null;
          if (prevGesture.moved) {
            this.finishPan();
          }
        }
      };

      this.hostEl.addEventListener("touchend", onTouchEnd, { passive: true });
      this.hostEl.addEventListener("touchcancel", onTouchEnd, { passive: true });

      // Desktop Ctrl+Wheel / Trackpad pinch support
      this.hostEl.addEventListener("wheel", (e) => {
        if (!e.ctrlKey || !this.hostEl || !this.contentEl) return;
        e.preventDefault();
        const factor = Math.exp(-e.deltaY * 0.008);
        this.setZoom(this.scale * factor, {
          anchorClientX: e.clientX,
          anchorClientY: e.clientY,
          animate: false
        });
      }, { passive: false });
    }
  }

  window.CardZoomPanController = CardZoomPanController;
})();
