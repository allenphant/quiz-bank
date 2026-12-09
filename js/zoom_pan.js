/**
 * GPU-Accelerated Vertical Document Zoom & Pan Engine
 * - Keeps Chapter Topbar and Sticky Pencil Bar fixed at 1.0x native scale
 * - Full-bleed edge-to-edge zoomed canvas (zero gray side margins, zero text/ink reflow)
 * - Smooth 2-finger pinch zoom (1.0x - 3.5x) anchored at gesture midpoint (X & Y)
 * - 1-finger pan freely in all directions when zoomed (> 1.0x); Apple Pencil stylus always writes directly
 * - Auto-syncs container height via ResizeObserver whenever any solution or handwriting pad expands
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
      this.gesture = null;
      this.settleTimer = null;

      this.bindEvents();
      this.observeContentSize();
    }

    observeContentSize() {
      if (!this.contentEl || typeof ResizeObserver === "undefined") return;
      this.ro = new ResizeObserver(() => {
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
        tx: this.tx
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

    applyTransform({ animate = false, visualTx = null } = {}) {
      if (!this.contentEl) return;
      const drawTx = visualTx !== null ? visualTx : this.tx;
      this.contentEl.style.transition = animate ? "transform 0.22s cubic-bezier(0.22, 1, 0.36, 1)" : "none";
      if (this.scale <= 1.001 && Math.abs(drawTx) < 0.5) {
        this.contentEl.style.transform = "";
        this.contentEl.style.transformOrigin = "";
      } else {
        this.contentEl.style.transformOrigin = "0 0";
        this.contentEl.style.transform = `translate3d(${drawTx.toFixed(1)}px, 0px, 0) scale(${this.scale.toFixed(4)})`;
      }
      this.updateOverlayUI();
    }

    scheduleSettle() {
      if (this.settleTimer) clearTimeout(this.settleTimer);
      this.settleTimer = setTimeout(() => {
        this.syncHostHeight();
        this.onZoomSettled(this.scale);
      }, 200);
    }

    setZoom(nextScale, { anchorClientX = null, anchorClientY = null, animate = false } = {}) {
      if (!this.hostEl || !this.contentEl) return;
      const prevScale = this.scale;
      const clamped = clamp(nextScale, MIN_SCALE, MAX_SCALE);
      const { minTx, maxTx, viewW, baseLeft } = this.getBounds(clamped);

      if (clamped <= 1.01) {
        const hostRectBefore = this.hostEl.getBoundingClientRect();
        const localY = anchorClientY !== null ? (anchorClientY - hostRectBefore.top) : (window.innerHeight / 2 - hostRectBefore.top);
        const contentY = localY / prevScale;
        const scrollDeltaY = contentY - localY;

        this.scale = 1.0;
        this.tx = 0;
        this.applyTransform({ animate });
        this.syncHostHeight(1.0);
        if (Math.abs(scrollDeltaY) > 0.5) {
          window.scrollBy(0, scrollDeltaY);
        }
        this.onZoomChange(1.0);
        this.scheduleSettle();
        return;
      }

      const hostRect = this.hostEl.getBoundingClientRect();
      const localX = anchorClientX !== null ? (anchorClientX - hostRect.left) : viewW / 2;
      const contentX = (localX - baseLeft - this.tx) / prevScale;
      const nextTx = clamp(localX - baseLeft - contentX * clamped, minTx, maxTx);

      const localY = anchorClientY !== null ? (anchorClientY - hostRect.top) : null;
      const scrollDeltaY = localY !== null ? (localY / prevScale) * clamped - localY : 0;

      this.scale = clamped;
      this.tx = nextTx;
      this.syncHostHeight(clamped);
      this.applyTransform({ animate });
      if (Math.abs(scrollDeltaY) > 0.5) {
        window.scrollBy(0, scrollDeltaY);
      }
      this.onZoomChange(this.scale);
      this.scheduleSettle();
    }

    resetZoom({ silent = false, animate = true } = {}) {
      if (this.scale <= 1.001 && Math.abs(this.tx) < 0.5) {
        this.scale = 1.0;
        this.tx = 0;
        this.gesture = null;
        this.updateOverlayUI();
        this.syncHostHeight(1.0);
        return;
      }
      const prevScale = this.scale;
      let scrollDeltaY = 0;
      if (this.hostEl && !silent) {
        const hostRect = this.hostEl.getBoundingClientRect();
        const localY = Math.max(0, window.innerHeight * 0.35 - hostRect.top);
        scrollDeltaY = (localY / prevScale) - localY;
      }
      this.scale = 1.0;
      this.tx = 0;
      this.gesture = null;
      this.applyTransform({ animate });
      this.syncHostHeight(1.0);
      if (!silent && Math.abs(scrollDeltaY) > 0.5) {
        window.scrollBy(0, scrollDeltaY);
      }
      if (!silent) {
        this.onZoomChange(1.0);
        this.scheduleSettle();
      }
    }

    applyPanDelta(rawTx, deltaY = 0) {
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
      if (Math.abs(deltaY) > 0.2) {
        window.scrollBy(0, -deltaY);
      }
    }

    finishPan() {
      this.applyTransform({ animate: true });
    }

    bindEvents() {
      if (!this.hostEl) return;

      if (this.resetPillEl) {
        this.resetPillEl.addEventListener("click", () => this.resetZoom({ animate: true }));
      }

      // Touch gestures on document host (strictly ignore Apple Pencil stylus!)
      this.hostEl.addEventListener("touchstart", (e) => {
        if (!this.hostEl || !this.contentEl) return;
        const fingers = getFingerTouches(e.touches);
        if (fingers.length === 2) {
          e.preventDefault();
          const [t1, t2] = fingers;
          const dist = Math.hypot(t2.clientX - t1.clientX, t2.clientY - t1.clientY) || 1;
          const midX = (t1.clientX + t2.clientX) / 2;
          const midY = (t1.clientY + t2.clientY) / 2;
          const hostRect = this.hostEl.getBoundingClientRect();
          const { baseLeft } = this.getBounds(this.scale);
          this.gesture = {
            type: "pinch",
            startDist: dist,
            startScale: this.scale,
            lastMidY: midY,
            contentX: ((midX - hostRect.left) - baseLeft - this.tx) / this.scale,
            contentY: (midY - hostRect.top) / this.scale
          };
          return;
        }

        if (fingers.length === 1 && this.scale > 1.01) {
          if (this.isFingerDrawOn() || this.isLassoDragging()) return;
          if (e.target.closest("button, a, input, textarea, select, label, .lasso-menu")) return;
          const t = fingers[0];
          this.gesture = {
            type: "pan",
            startX: t.clientX,
            startY: t.clientY,
            lastY: t.clientY,
            startTx: this.tx,
            moved: false
          };
        }
      }, { passive: false });

      this.hostEl.addEventListener("touchmove", (e) => {
        if (!this.gesture || !this.hostEl || !this.contentEl) return;
        const fingers = getFingerTouches(e.touches);

        if (this.gesture.type === "pinch" && fingers.length >= 2) {
          e.preventDefault();
          const [t1, t2] = fingers;
          const dist = Math.hypot(t2.clientX - t1.clientX, t2.clientY - t1.clientY) || 1;
          const midX = (t1.clientX + t2.clientX) / 2;
          const midY = (t1.clientY + t2.clientY) / 2;
          const nextScale = clamp(this.gesture.startScale * (dist / this.gesture.startDist), MIN_SCALE, MAX_SCALE);
          const { minTx, maxTx, baseLeft } = this.getBounds(nextScale);
          const hostRect = this.hostEl.getBoundingClientRect();
          const localMidX = midX - hostRect.left;
          const nextTx = nextScale <= 1.01 ? 0 : clamp(localMidX - baseLeft - this.gesture.contentX * nextScale, minTx, maxTx);

          const targetLocalY = this.gesture.contentY * nextScale;
          const currentLocalY = midY - hostRect.top;
          const scrollDeltaY = targetLocalY - currentLocalY;

          this.scale = nextScale;
          this.tx = nextTx;
          this.syncHostHeight(nextScale);
          this.applyTransform({ animate: false });
          if (Math.abs(scrollDeltaY) > 0.5) window.scrollBy(0, scrollDeltaY);
          this.onZoomChange(this.scale);
          return;
        }

        if (this.gesture.type === "pan" && fingers.length === 1 && this.scale > 1.01) {
          const t = fingers[0];
          const dx = t.clientX - this.gesture.startX;
          const dyTotal = t.clientY - this.gesture.startY;
          if (!this.gesture.moved && Math.hypot(dx, dyTotal) < 5) return;
          this.gesture.moved = true;
          e.preventDefault();
          const deltaY = t.clientY - this.gesture.lastY;
          this.gesture.lastY = t.clientY;
          this.applyPanDelta(this.gesture.startTx + dx, deltaY);
        }
      }, { passive: false });

      const onTouchEnd = (e) => {
        if (!this.gesture) return;
        const fingers = getFingerTouches(e.touches);
        const prevGesture = this.gesture;

        if (prevGesture.type === "pinch" && fingers.length < 2) {
          this.gesture = null;
          if (this.scale < 1.06) {
            this.resetZoom({ animate: true });
          } else {
            this.syncHostHeight();
            this.scheduleSettle();
          }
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
