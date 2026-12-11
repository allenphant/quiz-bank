/**
 * Zero-Jitter GPU-Accelerated Vertical Document Zoom & Pan Engine
 * - Keeps Chapter Topbar and Sticky Pencil Bar fixed at 1.0x native scale
 * - Pure-GPU translate3d(tx, ty, 0) scale(s) during pinch (ZERO layout reflow or window.scrollBy inside touchmove)
 * - Atomic pixel-matched ty -> window.scrollY handoff on touchend so vertical position stays rock-steady with zero shake
 * - Full-bleed edge-to-edge zoomed canvas (zero gray side margins)
 * - Absolute-delta 1-finger pan when zoomed (> 1.0x); Apple Pencil stylus always writes directly
 */
(function () {
  const MIN_SCALE = 1.0;
  const MAX_SCALE = 3.5;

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

  function getFingerTouches(touchList) {
    const out = [];
    for (let i = 0; i < touchList.length; i++) {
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

      this.scale = 1.0;
      this.tx = 0;
      this.ty = 0; // GPU-only vertical offset used exclusively during active pinch gestures
      this.gesture = null;
      this.settleTimer = null;

      this.bindEvents();
      this.observeContentSize();
      // The pen touched down while the hand had started a pinch or pan: undo that.
      this._onPenDown = () => this.cancelForPen();
      window.addEventListener("qb-pen-down", this._onPenDown);
    }

    cancelForPen() {
      const g = this.gesture;
      if (!g || g.type === "palm") return;
      if (g.type === "pinch") {
        this.scale = g.startScale;
        this.tx = g.startTx;
        this.ty = g.startTy;
        this.applyTransform({ animate: false });
        this.onZoomChange(this.scale);
      }
      this.gesture = { type: "palm" };
    }

    observeContentSize() {
      if (!this.contentEl || typeof ResizeObserver === "undefined") return;
      this.ro = new ResizeObserver(() => {
        if (this.gesture?.type === "pinch") return;
        if (this.scale > 1.001) {
          this.syncHostHeight();
        }
      });
      this.ro.observe(this.contentEl);
    }

    getScale() {
      return this.scale;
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
      if (scale <= 1.001) {
        this.hostEl.style.height = "";
      } else {
        const baseH = this.contentEl.offsetHeight || 0;
        if (baseH > 0) {
          this.hostEl.style.height = `${Math.ceil(baseH * scale)}px`;
        }
      }
    }

    updateOverlayUI() {
      const zoomed = this.scale > 1.01;
      if (this.workspaceEl) {
        this.workspaceEl.classList.toggle("is-card-zoomed", zoomed);
      }
      if (this.resetPillEl) {
        this.resetPillEl.classList.toggle("hidden", !zoomed);
      }
      if (this.resetTextEl) {
        this.resetTextEl.textContent = `${Math.round(this.scale * 100)}%`;
      }
    }

    applyTransform({ animate = false, visualTx = null, visualTy = null, crisp = false } = {}) {
      if (!this.contentEl) return;
      const drawTx = visualTx !== null ? visualTx : this.tx;
      const drawTy = visualTy !== null ? visualTy : this.ty;
      this.contentEl.style.transition = animate ? "transform 0.22s cubic-bezier(0.22, 1, 0.36, 1)" : "none";
      if (this.scale <= 1.001 && Math.abs(drawTx) < 0.5 && Math.abs(drawTy) < 0.5) {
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
      const targetScrollY = clamp(Math.round(window.scrollY - pendingTy), 0, maxScrollY);

      // 3. Apply transform (ty = 0, no competing CSS transition) and scrollTo in the exact same frame
      this.applyTransform({ animate: false, visualTy: 0 });
      if (Math.abs(pendingTy) > 0.5 || Math.abs(window.scrollY - targetScrollY) > 1) {
        window.scrollTo(0, targetScrollY);
        requestAnimationFrame(() => {
          if (!this.gesture && Math.abs(window.scrollY - targetScrollY) > 4) {
            window.scrollTo(0, targetScrollY);
          }
        });
      }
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
      const clamped = clamp(nextScale, MIN_SCALE, MAX_SCALE);
      const { minTx, maxTx, viewW, baseLeft } = this.getBounds(clamped);

      if (clamped <= 1.01) {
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
      window.scrollTo(0, targetScrollY);
      this.onZoomChange(this.scale);
      this.scheduleSettle();
    }

    resetZoom({ silent = false, animate = false, anchorClientY = null } = {}) {
      if (this.scale <= 1.001 && Math.abs(this.tx) < 0.5 && Math.abs(this.ty) < 0.5) {
        this.scale = 1.0;
        this.tx = 0;
        this.ty = 0;
        this.gesture = null;
        this.applyTransform({ animate: false });
        this.syncHostHeight(1.0);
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
        desiredScrollY = hostDocTop + contentY - anchorScreenY;
      }

      this.scale = 1.0;
      this.tx = 0;
      this.ty = 0;
      this.gesture = null;
      // Atomic zero-jump handoff: remove transform with transition:none so CSS transition never fights window.scrollTo
      this.applyTransform({ animate: false });
      this.syncHostHeight(1.0);
      if (!silent) {
        const maxScrollY = Math.max(0, document.documentElement.scrollHeight - window.innerHeight);
        const targetScrollY = clamp(Math.round(desiredScrollY), 0, maxScrollY);
        window.scrollTo(0, targetScrollY);
        // iPadOS Safari guard: WebKit may clamp scrollY asynchronously after host height shrinks or touchend finishes
        requestAnimationFrame(() => {
          if (this.scale <= 1.001 && !this.gesture && Math.abs(window.scrollY - targetScrollY) > 4) {
            window.scrollTo(0, targetScrollY);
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
        window.scrollTo(0, Math.max(0, targetScrollY));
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

      // Touch gestures on document host (strictly ignore Apple Pencil stylus!)
      this.hostEl.addEventListener("touchstart", (e) => {
        if (!this.hostEl || !this.contentEl) return;
        const fingers = getFingerTouches(e.touches);
        if (fingers.length > 0 && (penBusy() || this.gesture?.type === "palm")) {
          // Palm while writing: no zoom, no pan.
          if (this.gesture && this.gesture.type !== "palm") this.cancelForPen();
          else this.gesture = { type: "palm" };
          if (e.cancelable) e.preventDefault();
          return;
        }
        if (fingers.length === 2) {
          e.preventDefault();
          const [t1, t2] = fingers;
          const dist = Math.hypot(t2.clientX - t1.clientX, t2.clientY - t1.clientY) || 1;
          const midX = (t1.clientX + t2.clientX) / 2;
          const midY = (t1.clientY + t2.clientY) / 2;
          // Snapshot layout coordinates ONCE at pinch start; touchmove stays 100% pure GPU!
          const hostRect = this.hostEl.getBoundingClientRect();
          const bounds = this.getBounds(this.scale);
          this.gesture = {
            type: "pinch",
            startDist: dist,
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
          return;
        }

        if (fingers.length === 1 && this.scale > 1.01) {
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
            moved: false
          };
        }
      }, { passive: false });

      this.hostEl.addEventListener("touchmove", (e) => {
        if (!this.gesture || !this.hostEl || !this.contentEl) return;
        const fingers = getFingerTouches(e.touches);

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

          const nextScale = clamp(g.startScale * (dist / g.startDist), MIN_SCALE, MAX_SCALE);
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
          const nextTx = nextScale <= 1.01 ? 0 : clamp(localMidX - g.startBaseLeft - g.contentX * nextScale, minTx, maxTx);
          const nextTy = localMidY - g.contentY * nextScale;

          this.scale = nextScale;
          this.tx = nextTx;
          this.ty = nextTy;

          // Pure GPU compositor transform only: ZERO layout read, ZERO height write, ZERO scrollBy!
          this.applyTransform({ animate: false });
          this.onZoomChange(this.scale);
          return;
        }

        if (this.gesture.type === "pan" && fingers.length === 1 && this.scale > 1.01) {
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
        this.gesture = null;
        if (this.scale < 1.06) {
          this.resetZoom({ animate: false, anchorClientY: anchorY ?? null });
        } else {
          // Single atomic ty -> scrollY handoff when fingers lift
          this.commitVerticalOffset();
          this.scheduleSettle();
        }
      };

      const onTouchEnd = (e) => {
        if (!this.gesture) return;
        const fingers = getFingerTouches(e.touches);
        const prevGesture = this.gesture;

        if (prevGesture.type === "palm") {
          if (fingers.length === 0) this.gesture = null;
          return;
        }

        if (prevGesture.type === "pinch" && fingers.length < 2) {
          if (fingers.length > 0) {
            // Wait until the remaining finger lifts so iPadOS Safari does not fight window.scrollTo during active touch
            this.gesture = { type: "pinch_ending", lastMidY: prevGesture.lastMidY };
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
