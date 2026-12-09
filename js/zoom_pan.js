/**
 * GPU-Accelerated Question-Card-Only Zoom & Pan Engine + Two-Stage Edge-Resistance Flip
 * - Keeps Chapter Topbar and Sticky Pencil Bar fixed at 1.0x native scale
 * - Full-bleed edge-to-edge zoomed canvas (no gray side margins, zero text/ink reflow)
 * - Smooth 2-finger pinch zoom (1.0x - 3.5x) anchored at gesture midpoint
 * - Two-stage edge lock: panning across a zoomed card stops cleanly at the edge;
 *   only an intentional pull starting AT the edge beyond >= 210px (scaled to viewport) flips pages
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
      this.carouselEl = opts.carouselEl;
      this.resetPillEl = opts.resetPillEl;
      this.resetTextEl = opts.resetTextEl;
      this.edgeHintEl = opts.edgeHintEl;
      this.isFingerDrawOn = opts.isFingerDrawOn || (() => false);
      this.isLassoDragging = opts.isLassoDragging || (() => false);
      this.canFlip = opts.canFlip || (() => false); // (dir: -1 | 1) => boolean
      this.onFlip = opts.onFlip || (() => {});
      this.onZoomSettled = opts.onZoomSettled || (() => {});
      this.onZoomChange = opts.onZoomChange || (() => {});

      this.activeSlideEl = null;
      this.hostEl = null;
      this.cardEl = null;

      this.scale = 1.0;
      this.tx = 0;
      this.overshoot = 0;
      this.overshootDir = 0; // -1 = pulling right for prev, +1 = pulling left for next
      this.gesture = null;
      this.settleTimer = null;

      this.bindEvents();
    }

    attachToSlide(slideEl) {
      if (this.activeSlideEl !== slideEl) {
        this.resetZoom({ silent: true, animate: false });
      }
      this.activeSlideEl = slideEl || null;
      this.hostEl = slideEl ? slideEl.querySelector(".q-card-zoom-host") : null;
      this.cardEl = slideEl ? slideEl.querySelector(".q-card") : null;
      this.applyTransform({ animate: false });
      this.syncHostHeight();
    }

    getScale() {
      return this.scale;
    }

    getState() {
      return {
        scale: this.scale,
        tx: this.tx,
        overshoot: this.overshoot,
        overshootDir: this.overshootDir,
        threshold: this.getFlipThreshold()
      };
    }

    getFlipThreshold() {
      const viewW = this.hostEl?.clientWidth || this.carouselEl?.clientWidth || window.innerWidth || 820;
      return clamp(Math.round(viewW * 0.26), 205, 290);
    }

    getBounds(scale = this.scale) {
      if (!this.hostEl || !this.cardEl) {
        return { minTx: 0, maxTx: 0, viewW: 1, baseW: 1, baseH: 1, baseLeft: 0 };
      }
      const viewW = this.hostEl.clientWidth || this.carouselEl.clientWidth || 1;
      const baseW = this.cardEl.offsetWidth || viewW;
      const baseH = this.cardEl.offsetHeight || 1;
      const baseLeft = this.cardEl.offsetLeft || Math.max(0, (viewW - baseW) / 2);
      const scaledW = baseW * scale;

      let minTx;
      let maxTx;
      if (scaledW > viewW) {
        // Card spans edge-to-edge across the entire viewport (left edge = 0, right edge = viewW)
        maxTx = -baseLeft;
        minTx = viewW - scaledW - baseLeft;
      } else {
        // On ultra-wide screens at very slight zoom, keep centered seamlessly on paper surface
        const centeredTx = (viewW - scaledW) / 2 - baseLeft;
        minTx = centeredTx;
        maxTx = centeredTx;
      }
      return { minTx, maxTx, viewW, baseW, baseH, baseLeft };
    }

    syncHostHeight() {
      if (!this.hostEl || !this.cardEl) return;
      if (this.scale <= 1.001) {
        this.hostEl.style.height = "";
      } else {
        const baseH = this.cardEl.offsetHeight || 0;
        if (baseH > 0) {
          this.hostEl.style.height = `${Math.ceil(baseH * this.scale)}px`;
        }
      }
    }

    updateOverlayUI() {
      const zoomed = this.scale > 1.01;
      if (this.workspaceEl) {
        this.workspaceEl.classList.toggle("is-card-zoomed", zoomed);
      }
      if (this.carouselEl) {
        this.carouselEl.classList.toggle("zoom-locked", zoomed);
      }
      if (this.resetPillEl) {
        this.resetPillEl.classList.toggle("hidden", !zoomed);
      }
      if (this.resetTextEl) {
        this.resetTextEl.textContent = `${Math.round(this.scale * 100)}%`;
      }
    }

    updateEdgeHint(overshoot, dir) {
      if (!this.edgeHintEl) return;
      const absOv = Math.abs(overshoot);
      const threshold = this.getFlipThreshold();
      if (!dir || absOv < 28) {
        this.edgeHintEl.classList.remove("show", "ready", "left", "right");
        this.edgeHintEl.style.removeProperty("--flip-pct");
        this.edgeHintEl.textContent = "";
        return;
      }
      const pct = clamp(Math.round((absOv / threshold) * 100), 0, 100);
      const ready = absOv >= threshold;
      this.edgeHintEl.style.setProperty("--flip-pct", `${pct}%`);
      this.edgeHintEl.classList.add("show");
      this.edgeHintEl.classList.toggle("ready", ready);
      this.edgeHintEl.classList.toggle("right", dir === 1);
      this.edgeHintEl.classList.toggle("left", dir === -1);
      if (dir === 1) {
        this.edgeHintEl.textContent = ready ? "放開切換下一題 →" : "繼續左拉切換下一題 →";
      } else {
        this.edgeHintEl.textContent = ready ? "← 放開切換上一題" : "← 繼續右拉切換上一題";
      }
    }

    applyTransform({ animate = false, visualTx = null } = {}) {
      if (!this.cardEl) return;
      const drawTx = visualTx !== null ? visualTx : this.tx;
      this.cardEl.style.transition = animate ? "transform 0.22s cubic-bezier(0.22, 1, 0.36, 1)" : "none";
      if (this.scale <= 1.001 && Math.abs(drawTx) < 0.5) {
        this.cardEl.style.transform = "";
        this.cardEl.style.transformOrigin = "";
      } else {
        this.cardEl.style.transformOrigin = "0 0";
        this.cardEl.style.transform = `translate3d(${drawTx.toFixed(1)}px, 0px, 0) scale(${this.scale.toFixed(4)})`;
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
      if (!this.hostEl || !this.cardEl) return;
      const prevScale = this.scale;
      const clamped = clamp(nextScale, MIN_SCALE, MAX_SCALE);
      const { minTx, maxTx, viewW, baseLeft } = this.getBounds(clamped);

      if (clamped <= 1.01) {
        this.scale = 1.0;
        this.tx = 0;
        this.overshoot = 0;
        this.overshootDir = 0;
        this.updateEdgeHint(0, 0);
        this.applyTransform({ animate });
        this.syncHostHeight();
        this.onZoomChange(1.0);
        this.scheduleSettle();
        return;
      }

      const hostRect = this.hostEl.getBoundingClientRect();
      const localX = anchorClientX !== null ? (anchorClientX - hostRect.left) : viewW / 2;
      const contentX = (localX - baseLeft - this.tx) / prevScale;
      const nextTx = clamp(localX - baseLeft - contentX * clamped, minTx, maxTx);

      if (anchorClientY !== null) {
        const localY = anchorClientY - hostRect.top;
        const contentY = localY / prevScale;
        const nextLocalY = contentY * clamped;
        const scrollDeltaY = nextLocalY - localY;
        if (Math.abs(scrollDeltaY) > 0.5) {
          window.scrollBy(0, scrollDeltaY);
        }
      }

      this.scale = clamped;
      this.tx = nextTx;
      this.overshoot = 0;
      this.overshootDir = 0;
      this.applyTransform({ animate });
      this.syncHostHeight();
      this.onZoomChange(this.scale);
      this.scheduleSettle();
    }

    resetZoom({ silent = false, animate = true } = {}) {
      this.scale = 1.0;
      this.tx = 0;
      this.overshoot = 0;
      this.overshootDir = 0;
      this.gesture = null;
      this.updateEdgeHint(0, 0);
      this.applyTransform({ animate });
      this.syncHostHeight();
      if (!silent) {
        this.onZoomChange(1.0);
        this.scheduleSettle();
      }
    }

    // Programmatic & touch pan helper
    // allowFlipDir: null (allow both if at edge), 0 (block flip on this gesture), 1 (right edge only), -1 (left edge only)
    applyPanDelta(rawTx, deltaY = 0, allowFlipDir = null) {
      const { minTx, maxTx } = this.getBounds(this.scale);
      let visualTx = rawTx;
      let overshoot = 0;
      let overshootDir = 0;

      if (rawTx < minTx) {
        const pull = rawTx - minTx; // negative
        const mayFlipNext = (allowFlipDir === null || allowFlipDir === 1) && this.canFlip(1);
        if (mayFlipNext) {
          overshoot = pull;
          overshootDir = 1;
          visualTx = minTx + pull * 0.24;
        } else {
          visualTx = minTx + pull * 0.10;
        }
        this.tx = minTx;
      } else if (rawTx > maxTx) {
        const pull = rawTx - maxTx; // positive
        const mayFlipPrev = (allowFlipDir === null || allowFlipDir === -1) && this.canFlip(-1);
        if (mayFlipPrev) {
          overshoot = pull;
          overshootDir = -1;
          visualTx = maxTx + pull * 0.24;
        } else {
          visualTx = maxTx + pull * 0.10;
        }
        this.tx = maxTx;
      } else {
        this.tx = rawTx;
        visualTx = rawTx;
      }

      this.overshoot = overshoot;
      this.overshootDir = overshootDir;
      this.applyTransform({ animate: false, visualTx });
      this.updateEdgeHint(overshoot, overshootDir);

      if (Math.abs(deltaY) > 0.2) {
        window.scrollBy(0, -deltaY);
      }
    }

    finishPan() {
      const ov = this.overshoot;
      const dir = this.overshootDir;
      const threshold = this.getFlipThreshold();
      this.overshoot = 0;
      this.overshootDir = 0;
      this.updateEdgeHint(0, 0);

      if (dir === 1 && ov <= -threshold && this.canFlip(1)) {
        this.resetZoom({ silent: false, animate: false });
        this.onFlip(1);
        return true;
      }
      if (dir === -1 && ov >= threshold && this.canFlip(-1)) {
        this.resetZoom({ silent: false, animate: false });
        this.onFlip(-1);
        return true;
      }
      // Bounce back smoothly to clamped edge
      this.applyTransform({ animate: true });
      return false;
    }

    bindEvents() {
      if (this.resetPillEl) {
        this.resetPillEl.addEventListener("click", () => this.resetZoom({ animate: true }));
      }

      // Touch gestures on carousel (strictly ignore Apple Pencil stylus!)
      this.carouselEl.addEventListener("touchstart", (e) => {
        if (!this.hostEl || !this.cardEl) return;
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
            startMidX: midX,
            startMidY: midY,
            lastMidY: midY,
            contentX: ((midX - hostRect.left) - baseLeft - this.tx) / this.scale
          };
          return;
        }

        if (fingers.length === 1 && this.scale > 1.01) {
          if (this.isFingerDrawOn() || this.isLassoDragging()) return;
          if (e.target.closest("button, a, input, textarea, select, label, .lasso-menu")) return;
          const t = fingers[0];
          const { minTx, maxTx } = this.getBounds(this.scale);
          // Two-stage edge lock: only allow edge-flip if user was ALREADY resting near that edge!
          const atRightEdge = this.tx <= minTx + 10;
          const atLeftEdge = this.tx >= maxTx - 10;
          let allowFlipDir = 0;
          if (atRightEdge && atLeftEdge) allowFlipDir = null;
          else if (atRightEdge) allowFlipDir = 1;
          else if (atLeftEdge) allowFlipDir = -1;

          this.gesture = {
            type: "pan",
            startX: t.clientX,
            startY: t.clientY,
            lastY: t.clientY,
            startTx: this.tx,
            allowFlipDir,
            moved: false
          };
        }
      }, { passive: false });

      this.carouselEl.addEventListener("touchmove", (e) => {
        if (!this.gesture || !this.hostEl || !this.cardEl) return;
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

          const dyMid = midY - this.gesture.lastMidY;
          this.gesture.lastMidY = midY;

          this.scale = nextScale;
          this.tx = nextTx;
          this.applyTransform({ animate: false });
          if (Math.abs(dyMid) > 0.4) window.scrollBy(0, -dyMid);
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
          this.applyPanDelta(this.gesture.startTx + dx, deltaY, this.gesture.allowFlipDir);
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

      this.carouselEl.addEventListener("touchend", onTouchEnd, { passive: true });
      this.carouselEl.addEventListener("touchcancel", onTouchEnd, { passive: true });

      // Desktop Ctrl+Wheel / Trackpad pinch support
      this.carouselEl.addEventListener("wheel", (e) => {
        if (!e.ctrlKey || !this.hostEl || !this.cardEl) return;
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
