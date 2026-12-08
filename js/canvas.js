/**
 * High-DPI Retina Vector Ink Engine for iPad Apple Pencil + Desktop Mouse (v4)
 * - Strict Apple Pencil vs. Finger separation (finger scrolls & taps; Apple Pencil draws anywhere)
 * - Automatic point-thinning & 1-decimal coordinate compaction (~65% smaller JSON payloads)
 * - Supports Read-Only Historical Revision Preview + Undo (including undoable pad expansion)
 */
(function () {
  const DEFAULT_PAD_HEIGHT = 260;
  const EXPAND_STEP = 160;
  const MAX_PAD_HEIGHT = 1200;

  function round4(n) {
    return Math.round(n * 10000) / 10000;
  }

  function round1(n) {
    return Math.round(n * 10) / 10;
  }

  // Lightweight distance + collinearity simplification to trim redundant high-frequency Pencil samples
  function compressPoints(pts, logicalWidth) {
    if (!Array.isArray(pts) || pts.length <= 2) return pts || [];
    const w = logicalWidth || 700;
    const out = [pts[0]];
    for (let i = 1; i < pts.length - 1; i++) {
      const prev = out[out.length - 1];
      const curr = pts[i];
      const next = pts[i + 1];
      const dx1 = (curr.nx - prev.nx) * w;
      const dy1 = curr.y - prev.y;
      if (dx1 * dx1 + dy1 * dy1 < 3.2) continue;
      const dx2 = (next.nx - curr.nx) * w;
      const dy2 = next.y - curr.y;
      // Keep point if angle changes noticeably or distance is large
      const cross = Math.abs(dx1 * dy2 - dy1 * dx2);
      const len1 = Math.hypot(dx1, dy1);
      const len2 = Math.hypot(dx2, dy2);
      if (len1 > 14 || cross / ((len1 * len2) || 1) > 0.08) {
        out.push(curr);
      }
    }
    out.push(pts[pts.length - 1]);
    return out;
  }

  class QuestionInkController {
    constructor(opts) {
      this.key = opts.key; // question_id
      this.stageEl = opts.stageEl;
      this.sizerEl = opts.sizerEl || null;
      this.canvas = opts.canvasEl;
      this.padEl = opts.padEl;
      this.ctx = this.canvas.getContext("2d");
      this.getToolState = opts.getToolState;
      this.getScale = opts.getScale || (() => 1);
      this.onActivate = opts.onActivate;
      this.onChange = opts.onChange;
      this.isReadOnly = opts.isReadOnly || (() => false);

      this.strokes = [];
      this.undoStack = [];
      this.padHeight = DEFAULT_PAD_HEIGHT;
      this.activePointerId = null;
      this.currentStroke = null;
      this.previewMode = false;

      this.bindEvents();
      this.resizeObserver = new ResizeObserver(() => this.syncCanvasSize());
      this.resizeObserver.observe(this.stageEl);
      this.syncCanvasSize();
    }

    loadState(data, opts = {}) {
      this.strokes = Array.isArray(data?.strokes) ? JSON.parse(JSON.stringify(data.strokes)) : [];
      this.padHeight = typeof data?.pad_height === "number" && data.pad_height >= 160
        ? data.pad_height
        : DEFAULT_PAD_HEIGHT;
      this.previewMode = !!opts.previewMode;
      if (!opts.preserveUndo) this.undoStack = [];
      this.padEl.style.height = `${this.padHeight}px`;
      this.stageEl.classList.toggle("revision-preview-mode", this.previewMode);
      this.syncCanvasSize();
    }

    exportState() {
      return {
        strokes: this.strokes,
        pad_height: this.padHeight
      };
    }

    setFingerDrawMode(enabled) {
      this.stageEl.classList.toggle("finger-draw-on", !!enabled);
    }

    syncCanvasSize() {
      const baseW = this.stageEl.offsetWidth;
      const baseH = this.stageEl.offsetHeight;
      if (!baseW || !baseH) return;
      const scale = this.getScale() || 1;
      if (this.sizerEl) {
        this.sizerEl.style.width = `${Math.round(baseW * scale)}px`;
        this.sizerEl.style.height = `${Math.round(baseH * scale)}px`;
      }
      const renderDpr = Math.min((window.devicePixelRatio || 1) * Math.max(1, scale), 3);
      const w = Math.round(baseW * renderDpr);
      const h = Math.round(baseH * renderDpr);
      if (this.canvas.width !== w || this.canvas.height !== h) {
        this.canvas.width = w;
        this.canvas.height = h;
      }
      this.logicalWidth = baseW;
      this.logicalHeight = baseH;
      this.dpr = renderDpr;
      this.redrawAll();
    }

    isInteractiveTarget(target) {
      return !!target.closest("button, a, input, textarea, select, label, summary, details");
    }

    shouldCapturePointer(e) {
      if (this.previewMode || this.isReadOnly()) return false;
      const tool = this.getToolState();
      if (e.pointerType === "pen") return true;
      if (e.pointerType === "touch") {
        if (!tool.fingerDraw) return false;
        if (this.isInteractiveTarget(e.target)) return false;
        return true;
      }
      if (e.pointerType === "mouse") {
        if (e.button !== 0) return false;
        if (this.isInteractiveTarget(e.target)) return false;
        return true;
      }
      return false;
    }

    getLocalPoint(e) {
      const rect = this.stageEl.getBoundingClientRect();
      const baseW = this.stageEl.offsetWidth || rect.width || 1;
      const scale = rect.width / baseW || 1;
      const x = e.clientX - rect.left;
      const y = (e.clientY - rect.top) / scale;
      return {
        nx: round4(Math.max(0, Math.min(1, x / (rect.width || 1)))),
        y: round1(y)
      };
    }

    bindEvents() {
      this.stageEl.addEventListener("pointerdown", (e) => {
        if (!this.shouldCapturePointer(e)) return;
        e.preventDefault();
        this.onActivate(this);
        this.activePointerId = e.pointerId;
        try { this.stageEl.setPointerCapture(e.pointerId); } catch (_) {}

        const tool = this.getToolState();
        const pt = this.getLocalPoint(e);

        if (tool.mode === "eraser") {
          this.eraseNear(pt);
          this.currentStroke = { mode: "eraser", erased: [] };
          return;
        }

        this.currentStroke = {
          tool: tool.mode,
          color: tool.color,
          width: tool.mode === "highlighter" ? round1(tool.width * 5.2) : tool.width,
          pts: [pt]
        };
        this.strokes.push(this.currentStroke);
        this.undoStack.push({ type: "stroke", stroke: this.currentStroke });
        this.redrawAll();
      }, { passive: false });

      this.stageEl.addEventListener("pointermove", (e) => {
        if (this.activePointerId !== e.pointerId || !this.currentStroke) return;
        e.preventDefault();
        const events = typeof e.getCoalescedEvents === "function" ? e.getCoalescedEvents() : [e];
        if (this.currentStroke.mode === "eraser") {
          for (const ev of events) this.eraseNear(this.getLocalPoint(ev));
          return;
        }
        for (const ev of events) {
          const pt = this.getLocalPoint(ev);
          const pts = this.currentStroke.pts;
          const prev = pts[pts.length - 1];
          const dx = (pt.nx - prev.nx) * (this.logicalWidth || 1);
          const dy = pt.y - prev.y;
          if (dx * dx + dy * dy >= 2.2) {
            pts.push(pt);
          }
        }
        this.redrawAll();
      }, { passive: false });

      const endStroke = (e) => {
        if (this.activePointerId !== e.pointerId) return;
        this.activePointerId = null;
        try { this.stageEl.releasePointerCapture(e.pointerId); } catch (_) {}

        const finished = this.currentStroke;
        this.currentStroke = null;
        if (finished && finished.mode === "eraser") {
          if (finished.erased.length > 0) {
            this.undoStack.push({ type: "erase", items: finished.erased });
            this.onChange(this);
          }
          return;
        }
        if (finished) {
          finished.pts = compressPoints(finished.pts, this.logicalWidth);
          this.redrawAll();
          this.onChange(this);
        }
      };

      this.stageEl.addEventListener("pointerup", endStroke);
      this.stageEl.addEventListener("pointercancel", endStroke);

      this.stageEl.addEventListener("touchstart", (e) => {
        if (this.previewMode || this.isReadOnly()) return;
        const t = e.touches && e.touches[0];
        if (t && t.touchType === "stylus") e.preventDefault();
      }, { passive: false });
    }

    eraseNear(pt) {
      const w = this.logicalWidth || 1;
      const px = pt.nx * w;
      const py = pt.y;
      const radiusSq = 18 * 18;
      let removedAny = false;
      for (let i = this.strokes.length - 1; i >= 0; i--) {
        const s = this.strokes[i];
        const hit = (s.pts || []).some((p) => {
          const dx = p.nx * w - px;
          const dy = p.y - py;
          return dx * dx + dy * dy <= radiusSq;
        });
        if (hit) {
          this.strokes.splice(i, 1);
          if (this.currentStroke && this.currentStroke.erased) {
            this.currentStroke.erased.push({ index: i, stroke: s });
          }
          removedAny = true;
        }
      }
      if (removedAny) this.redrawAll();
    }

    expandPad() {
      if (this.previewMode || this.isReadOnly()) return false;
      const prev = this.padHeight;
      const next = Math.min(MAX_PAD_HEIGHT, prev + EXPAND_STEP);
      if (next === prev) return false;
      this.padHeight = next;
      this.padEl.style.height = `${this.padHeight}px`;
      this.undoStack.push({ type: "expand", prevHeight: prev, nextHeight: next });
      this.syncCanvasSize();
      this.onChange(this);
      return true;
    }

    undo() {
      if (this.previewMode || this.isReadOnly()) return false;
      if (this.undoStack.length === 0) {
        if (this.strokes.length > 0) {
          this.strokes.pop();
          this.redrawAll();
          this.onChange(this);
          return true;
        }
        return false;
      }
      const action = this.undoStack.pop();
      if (action.type === "stroke") {
        const idx = this.strokes.lastIndexOf(action.stroke);
        if (idx >= 0) this.strokes.splice(idx, 1);
      } else if (action.type === "erase") {
        for (let i = action.items.length - 1; i >= 0; i--) {
          const item = action.items[i];
          this.strokes.splice(Math.min(item.index, this.strokes.length), 0, item.stroke);
        }
      } else if (action.type === "clear") {
        this.strokes = action.prevStrokes;
      } else if (action.type === "expand") {
        this.padHeight = action.prevHeight;
        this.padEl.style.height = `${this.padHeight}px`;
        this.syncCanvasSize();
      }
      this.redrawAll();
      this.onChange(this);
      return true;
    }

    clearInk() {
      if (this.previewMode || this.isReadOnly()) return false;
      if (this.strokes.length === 0) return false;
      this.undoStack.push({ type: "clear", prevStrokes: this.strokes.slice() });
      this.strokes = [];
      this.redrawAll();
      this.onChange(this);
      return true;
    }

    redrawAll() {
      const ctx = this.ctx;
      const dpr = this.dpr || 1;
      const w = this.logicalWidth || 1;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, this.logicalHeight || 1);

      const isDark = document.documentElement.getAttribute("data-theme") === "dark";

      for (const s of this.strokes) {
        if (!s.pts || s.pts.length === 0) continue;
        ctx.save();
        ctx.lineCap = "round";
        ctx.lineJoin = "round";
        // Adapt dark-ink strokes on dark canvas automatically so handwriting stays readable
        let color = s.color;
        if (isDark && (color === "#1e293b" || color === "#18181b" || color === "#0f172a")) {
          color = "#f4f4f5";
        }
        ctx.strokeStyle = color;
        ctx.lineWidth = s.width;
        if (s.tool === "highlighter") {
          ctx.globalAlpha = isDark ? 0.34 : 0.26;
          ctx.globalCompositeOperation = isDark ? "screen" : "multiply";
        } else {
          ctx.globalAlpha = this.previewMode ? 0.88 : 1;
        }

        ctx.beginPath();
        const x0 = s.pts[0].nx * w;
        const y0 = s.pts[0].y;
        if (s.pts.length === 1) {
          ctx.fillStyle = color;
          ctx.arc(x0, y0, s.width / 2, 0, Math.PI * 2);
          ctx.fill();
        } else {
          ctx.moveTo(x0, y0);
          for (let i = 1; i < s.pts.length - 1; i++) {
            const xm = ((s.pts[i].nx + s.pts[i + 1].nx) / 2) * w;
            const ym = (s.pts[i].y + s.pts[i + 1].y) / 2;
            ctx.quadraticCurveTo(s.pts[i].nx * w, s.pts[i].y, xm, ym);
          }
          const last = s.pts[s.pts.length - 1];
          ctx.lineTo(last.nx * w, last.y);
          ctx.stroke();
        }
        ctx.restore();
      }
    }

    destroy() {
      if (this.resizeObserver) this.resizeObserver.disconnect();
    }
  }

  window.QuestionInkController = QuestionInkController;
})();
