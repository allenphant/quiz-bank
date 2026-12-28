/**
 * High-DPI Retina Vector Ink Engine for iPad Apple Pencil + Desktop Mouse (v5)
 * - Strict Apple Pencil vs. Finger separation (finger scrolls/pans; Apple Pencil draws anywhere)
 * - Eraser Circular Radius Indicator (hover + drag, scales with width setting)
 * - Dual Eraser Modes: "stroke" (whole-stroke erase) & "partial" (exact vector polyline-circle split)
 * - GoodNotes Lasso Select: freehand loop, drag-to-move, duplicate, cross-question clipboard paste, one-tap recolor, delete
 * - Full Undo Stack + Automatic point-thinning & 1-decimal coordinate compaction
 */
(function () {
  const DEFAULT_PAD_HEIGHT = 260;
  const EXPAND_STEP = 160;
  const MAX_PAD_HEIGHT = 1200;
  // Each ink canvas reaches this far past its area (pointer-events: none), so a stroke that
  // crosses the margin or footer between two areas is drawn there too instead of leaving a
  // gap. The pieces meet halfway across the gap, so gaps up to twice this size are covered.
  const INK_BLEED_X = 24;
  const INK_BLEED_Y = 72;

  const LASSO_COLORS = [
    { hex: "#18181b", label: "墨黑" },
    { hex: "#2563eb", label: "藍筆" },
    { hex: "#dc2626", label: "紅筆" },
    { hex: "#0d9488", label: "綠筆" }
  ];

  // Shared cross-question clipboard for Lasso Copy/Paste
  window.__INK_CLIPBOARD__ = window.__INK_CLIPBOARD__ || null;

  function round4(n) {
    return Math.round(n * 10000) / 10000;
  }

  function round1(n) {
    return Math.round(n * 10) / 10;
  }

  function deepCloneStrokes(strokes) {
    return JSON.parse(JSON.stringify(strokes || []));
  }

  function getEraserRadiusFromWidth(w) {
    if (w <= 1.8) return 11;
    if (w >= 3.5) return 30;
    return 18;
  }

  // Distance squared from point (px, py) to line segment (ax, ay)-(bx, by)
  function pointToSegDistSq(px, py, ax, ay, bx, by) {
    const dx = bx - ax;
    const dy = by - ay;
    const lenSq = dx * dx + dy * dy;
    if (lenSq < 1e-6) {
      const ex = px - ax;
      const ey = py - ay;
      return ex * ex + ey * ey;
    }
    let t = ((px - ax) * dx + (py - ay) * dy) / lenSq;
    if (t < 0) t = 0;
    else if (t > 1) t = 1;
    const cx = ax + t * dx;
    const cy = ay + t * dy;
    const ex = px - cx;
    const ey = py - cy;
    return ex * ex + ey * ey;
  }

  // Exact vector polyline clipping against circle (cx, cy, r)
  function clipStrokeOutsideCircle(stroke, w, cx, cy, r) {
    const pts = stroke.pts || [];
    if (pts.length === 0) return { changed: false, pieces: [] };
    const rSq = r * r;

    // Quick reject: a stroke whose box is nowhere near the eraser stays as it is.
    // Without this every pointer move walks every point of every stroke on the page.
    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
    for (let i = 0; i < pts.length; i++) {
      const x = pts[i].nx * w;
      const y = pts[i].y;
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
    }
    if (minX - r > cx || maxX + r < cx || minY - r > cy || maxY + r < cy) {
      return { changed: false, pieces: [stroke] };
    }

    // Single dot stroke
    if (pts.length === 1) {
      const dx = pts[0].nx * w - cx;
      const dy = pts[0].y - cy;
      if (dx * dx + dy * dy <= rSq) {
        return { changed: true, pieces: [] };
      }
      return { changed: false, pieces: [stroke] };
    }

    let changed = false;
    const chains = [];
    let curr = [];

    const pushPt = (x, y) => {
      const nx = round4(Math.max(-1, Math.min(2, x / w)));
      const ry = round1(y);
      if (curr.length > 0) {
        const last = curr[curr.length - 1];
        if (Math.abs(last.nx - nx) < 1e-5 && Math.abs(last.y - ry) < 0.2) return;
      }
      curr.push({ nx, y: ry });
    };

    const flushChain = () => {
      if (curr.length >= 2) {
        chains.push(curr);
      }
      curr = [];
    };

    for (let i = 0; i < pts.length - 1; i++) {
      const ax = pts[i].nx * w;
      const ay = pts[i].y;
      const bx = pts[i + 1].nx * w;
      const by = pts[i + 1].y;

      const dx = bx - ax;
      const dy = by - ay;
      const a = dx * dx + dy * dy;
      const fx = ax - cx;
      const fy = ay - cy;
      const c = fx * fx + fy * fy - rSq;

      if (a < 1e-6) {
        if (c > 0) {
          pushPt(ax, ay);
        } else {
          changed = true;
          flushChain();
        }
        continue;
      }

      const b = 2 * (fx * dx + fy * dy);
      const disc = b * b - 4 * a * c;

      if (disc <= 0) {
        // Segment never crosses circle boundary
        if (c > 0) {
          pushPt(ax, ay);
          pushPt(bx, by);
        } else {
          changed = true;
          flushChain();
        }
        continue;
      }

      const sqrtD = Math.sqrt(disc);
      const t1 = (-b - sqrtD) / (2 * a);
      const t2 = (-b + sqrtD) / (2 * a);

      if (t2 <= 0 || t1 >= 1) {
        // Entire segment outside circle
        pushPt(ax, ay);
        pushPt(bx, by);
      } else if (t1 <= 0 && t2 >= 1) {
        // Entire segment inside circle
        changed = true;
        flushChain();
      } else if (t1 > 0 && t2 < 1) {
        // Segment cuts all the way through the circle -> split into two chains!
        changed = true;
        pushPt(ax, ay);
        pushPt(ax + t1 * dx, ay + t1 * dy);
        flushChain();
        pushPt(ax + t2 * dx, ay + t2 * dy);
        pushPt(bx, by);
      } else if (t1 > 0 && t1 < 1) {
        // Enters circle (A outside, B inside)
        changed = true;
        pushPt(ax, ay);
        pushPt(ax + t1 * dx, ay + t1 * dy);
        flushChain();
      } else if (t2 > 0 && t2 < 1) {
        // Exits circle (A inside, B outside)
        changed = true;
        flushChain();
        pushPt(ax + t2 * dx, ay + t2 * dy);
        pushPt(bx, by);
      }
    }
    flushChain();

    if (!changed) return { changed: false, pieces: [stroke] };
    // Pieces keep the stroke's other fields: gid ties the parts of a line drawn
    // across two areas together, so the whole-stroke eraser still removes them as one.
    const pieces = chains.map((chainPts) => ({ ...stroke, pts: chainPts }));
    return { changed: true, pieces };
  }

  // Copies get new stroke-group ids (pieces copied together keep sharing one).
  function renewGroupIds(strokes, gidMap) {
    for (const st of strokes) {
      if (!st) continue;
      delete st.cont;
      // Where the original sat (js/option_layout.js) says nothing about the copy.
      delete st.z;
      delete st.dy;
      delete st.lf;
      if (!st.gid) continue;
      if (!gidMap.has(st.gid)) gidMap.set(st.gid, Date.now().toString(36) + Math.random().toString(36).slice(2, 8));
      st.gid = gidMap.get(st.gid);
    }
    return strokes;
  }

  // Standard ray-casting point-in-polygon check
  function pointInPolygon(px, py, poly) {
    let inside = false;
    for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
      const xi = poly[i].x;
      const yi = poly[i].y;
      const xj = poly[j].x;
      const yj = poly[j].y;
      const intersect = ((yi > py) !== (yj > py)) &&
        (px < ((xj - xi) * (py - yi)) / ((yj - yi) || 1e-9) + xi);
      if (intersect) inside = !inside;
    }
    return inside;
  }

  // Lightweight distance + collinearity simplification to trim redundant high-frequency Pencil samples.
  // A point where the pen turns back (more than 90 degrees, like the bottom of each leg
  // of an "m") is always kept: a straight down-and-back-up turn has no sideways bend, so
  // the bend test alone dropped it and the stroke ended short of where the pen went.
  // Each point is decided from the points before it and the next few pixels after it, so
  // a stroke still being written thins like the saved one, and ink already shown stays put.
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
      const dx2 = (next.nx - curr.nx) * w;
      const dy2 = next.y - curr.y;
      // Judge the turn by where the pen goes over the next few pixels, so a tiny
      // wobble while writing slowly is not taken for a turn.
      let k = i + 1;
      while (k < pts.length - 1 && ((pts[k].nx - curr.nx) * w) ** 2 + (pts[k].y - curr.y) ** 2 < 9) k++;
      const turnsBack = dx1 * (pts[k].nx - curr.nx) * w + dy1 * (pts[k].y - curr.y) < 0;
      if (dx1 * dx1 + dy1 * dy1 < 3.2) {
        // Too close to the last kept point. If the pen turns back here, this is the
        // true tip of the turn: let it stand in for that nearby point.
        if (turnsBack && out.length > 1) out[out.length - 1] = curr;
        continue;
      }
      const cross = Math.abs(dx1 * dy2 - dy1 * dx2);
      const len1 = Math.hypot(dx1, dy1);
      const len2 = Math.hypot(dx2, dy2);
      if (turnsBack || len1 > 14 || cross / ((len1 * len2) || 1) > 0.08) {
        out.push(curr);
      }
    }
    out.push(pts[pts.length - 1]);
    return out;
  }

  // Traces a pen stroke through its points: smooth curves between points, but a point
  // where the pen turns back sharply (more than 90 degrees) is reached exactly, so the
  // tip of the turn is drawn where the pen was instead of being rounded off short of it.
  function traceStrokePath(ctx, pts, w) {
    ctx.moveTo(pts[0].nx * w, pts[0].y);
    for (let i = 1; i < pts.length - 1; i++) {
      const a = pts[i - 1];
      const b = pts[i];
      const c = pts[i + 1];
      const bx = b.nx * w;
      const xm = ((b.nx + c.nx) / 2) * w;
      const ym = (b.y + c.y) / 2;
      const sharp = ((b.nx - a.nx) * (c.nx - b.nx)) * w * w + (b.y - a.y) * (c.y - b.y) < 0;
      if (sharp) {
        ctx.lineTo(bx, b.y);
        ctx.lineTo(xm, ym);
      } else {
        ctx.quadraticCurveTo(bx, b.y, xm, ym);
      }
    }
    const last = pts[pts.length - 1];
    ctx.lineTo(last.nx * w, last.y);
  }

  /**
   * GoodNotes-Style Lightweight Viewport Laser Pointer Engine (Batch-Stroke Formula Mode)
   * - Dot mode: pure GPU-composited DOM element (transform: translate3d), ZERO canvas draws & ZERO rAF.
   * - Trail mode: dedicated viewport overlay canvas (DPR capped at 1.5, dirty-rect clearing, ZERO shadowBlur).
   *   All strokes written before the previous batch vanishes are grouped into ONE unified batch:
   *   - While writing any stroke in the batch, EVERY earlier stroke in the batch stays 100% solid.
   *   - Lifting the pen starts a shared grace hold (650ms) + smooth unison fadeout (600ms).
   *   - Touching down again anytime before the batch vanishes revives the ENTIRE batch to alpha=1
   *     and appends the new stroke to the same batch (ideal for writing multi-stroke formulas like PV = nRT).
   *   - All strokes in the batch are merged into 1 path per color and rendered in just 3 GPU vector strokes total!
   * - Underlying QuestionInkController canvases (student/teacher strokes) are NEVER redrawn during laser use.
   */
  const LASER_BATCH_HOLD_MS = 1200;
  const LASER_BATCH_FADE_MS = 700;
  const LASER_BATCH_TOTAL_MS = LASER_BATCH_HOLD_MS + LASER_BATCH_FADE_MS;
  const REMOTE_LASER_WATCHDOG_MS = 4000;
  const REMOTE_LIVE_STROKE_TIMEOUT_MS = 8000;

  function createLaserTrack() {
    return {
      trails: [],
      activeTrail: null,
      batchEndedAt: 0,
      dotEl: null,
      dotVisible: false,
      dotColor: "#ef4444",
      watchdogTimer: 0
    };
  }

  const LaserOverlay = {
    canvas: null,
    ctx: null,
    dpr: 1,
    viewW: 0,
    viewH: 0,
    lastScrollY: 0,
    rafId: 0,
    dirtyRect: null,
    boundGlobal: false,
    local: createLaserTrack(),
    remote: createLaserTrack(),

    ensureDot(track, isRemote = false) {
      if (track.dotEl) return track.dotEl;
      const el = document.createElement("div");
      el.className = isRemote ? "laser-dot-el remote-laser-dot" : "laser-dot-el";
      el.setAttribute("aria-hidden", "true");
      document.body.appendChild(el);
      track.dotEl = el;
      return el;
    },

    ensureCanvas() {
      if (!this.canvas) {
        const c = document.createElement("canvas");
        c.className = "laser-overlay-canvas";
        c.setAttribute("aria-hidden", "true");
        document.body.appendChild(c);
        this.canvas = c;
        this.ctx = c.getContext("2d", { alpha: true });
      }
      this.syncSize();
      if (!this.boundGlobal) {
        this.boundGlobal = true;
        window.addEventListener("resize", () => this.syncSize(), { passive: true });
        window.addEventListener("scroll", () => {
          // Only clear on real window scroll (> 16px), ignoring iPadOS rubber-band/child micro-scrolls
          if (Math.abs(window.scrollY - this.lastScrollY) > 16) {
            if (!this.local.activeTrail && this.local.trails.length > 0) this.clearTrack(this.local);
            if (!this.remote.activeTrail && this.remote.trails.length > 0) this.clearTrack(this.remote);
          }
        }, { passive: true });
      }
      return this.canvas;
    },

    syncSize() {
      if (!this.canvas) return;
      const vw = Math.max(1, window.innerWidth || 1);
      const vh = Math.max(1, window.innerHeight || 1);
      const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      const pw = Math.round(vw * dpr);
      const ph = Math.round(vh * dpr);
      if (this.canvas.width !== pw || this.canvas.height !== ph) {
        this.canvas.width = pw;
        this.canvas.height = ph;
        this.dirtyRect = null;
      }
      this.viewW = vw;
      this.viewH = vh;
      this.dpr = dpr;
    },

    moveDot(track, x, y, color, isRemote = false) {
      const el = this.ensureDot(track, isRemote);
      if (color && color !== track.dotColor) {
        track.dotColor = color;
        el.style.setProperty("--laser-c", color);
      }
      el.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0)`;
      if (!track.dotVisible) {
        track.dotVisible = true;
        el.classList.add("visible");
      }
    },

    hideDot(track) {
      if (track.dotEl && track.dotVisible) {
        track.dotVisible = false;
        track.dotEl.classList.remove("visible");
      }
    },

    startTrack(track, x, y, mode, color, isRemote = false) {
      const c = color || "#ef4444";
      this.moveDot(track, x, y, c, isRemote);
      if (isRemote) this.armRemoteWatchdog();
      if (mode === "dot") {
        track.activeTrail = null;
        return;
      }
      this.ensureCanvas();
      this.lastScrollY = window.scrollY;
      const now = performance.now();

      if (!track.activeTrail && track.batchEndedAt > 0 && (now - track.batchEndedAt) >= LASER_BATCH_TOTAL_MS) {
        track.trails = [];
      }
      track.batchEndedAt = 0;

      const tr = { color: c, pts: [{ x, y }] };
      track.activeTrail = tr;
      track.trails.push(tr);
      if (track.trails.length > 48) track.trails.shift();
      this.scheduleFrame();
    },

    moveTrack(track, x, y, isRemote = false) {
      if (track.dotVisible) {
        this.moveDot(track, x, y, null, isRemote);
      }
      if (isRemote) this.armRemoteWatchdog();
      const tr = track.activeTrail;
      if (!tr) return;
      const pts = tr.pts;
      const prev = pts[pts.length - 1];
      const dx = x - prev.x;
      const dy = y - prev.y;
      if (dx * dx + dy * dy < 20) return;
      pts.push({ x, y });
      if (pts.length > 240) pts.splice(0, pts.length - 240);
      this.scheduleFrame();
    },

    endTrack(track, isRemote = false) {
      if (isRemote && track.watchdogTimer) {
        clearTimeout(track.watchdogTimer);
        track.watchdogTimer = 0;
      }
      this.hideDot(track);
      if (track.activeTrail) {
        track.activeTrail = null;
        track.batchEndedAt = performance.now();
        this.scheduleFrame();
      }
    },

    clearTrack(track) {
      if (track.watchdogTimer) {
        clearTimeout(track.watchdogTimer);
        track.watchdogTimer = 0;
      }
      this.hideDot(track);
      track.activeTrail = null;
      track.batchEndedAt = 0;
      track.trails = [];
      this.scheduleFrame();
    },

    armRemoteWatchdog() {
      if (this.remote.watchdogTimer) clearTimeout(this.remote.watchdogTimer);
      this.remote.watchdogTimer = setTimeout(() => {
        this.remote.watchdogTimer = 0;
        this.endTrack(this.remote, true);
      }, REMOTE_LASER_WATCHDOG_MS);
    },

    start(x, y, mode, color) { this.startTrack(this.local, x, y, mode, color, false); },
    move(x, y) { this.moveTrack(this.local, x, y, false); },
    end() { this.endTrack(this.local, false); },
    clear() { this.clearTrack(this.local); },

    remoteStart(x, y, mode, color) { this.startTrack(this.remote, x, y, mode, color, true); },
    remoteMove(x, y) { this.moveTrack(this.remote, x, y, true); },
    remoteEnd() { this.endTrack(this.remote, true); },
    remoteClear() { this.clearTrack(this.remote); },

    scheduleFrame() {
      if (this.rafId) return;
      this.rafId = requestAnimationFrame((now) => {
        this.rafId = 0;
        this.renderFrame(now);
      });
    },

    appendSmoothSubpath(ctx, pts) {
      if (pts.length === 1) {
        ctx.moveTo(pts[0].x, pts[0].y);
        ctx.lineTo(pts[0].x + 0.1, pts[0].y);
        return;
      }
      ctx.moveTo(pts[0].x, pts[0].y);
      if (pts.length === 2) {
        ctx.lineTo(pts[1].x, pts[1].y);
        return;
      }
      for (let i = 1; i < pts.length - 1; i++) {
        const xm = (pts[i].x + pts[i + 1].x) * 0.5;
        const ym = (pts[i].y + pts[i + 1].y) * 0.5;
        ctx.quadraticCurveTo(pts[i].x, pts[i].y, xm, ym);
      }
      const last = pts[pts.length - 1];
      ctx.lineTo(last.x, last.y);
    },

    renderTrack(ctx, track, now, bounds) {
      if (track.trails.length === 0) return false;
      let batchAlpha = 1;
      let hasAnimating = false;
      if (!track.activeTrail && track.batchEndedAt > 0) {
        const elapsed = now - track.batchEndedAt;
        if (elapsed >= LASER_BATCH_TOTAL_MS) {
          track.trails = [];
          track.batchEndedAt = 0;
          return false;
        }
        hasAnimating = true;
        if (elapsed > LASER_BATCH_HOLD_MS) {
          const u = (elapsed - LASER_BATCH_HOLD_MS) / LASER_BATCH_FADE_MS;
          batchAlpha = (1 - u) * (1 - u);
        }
      }

      const byColor = new Map();
      for (let i = 0; i < track.trails.length; i++) {
        const tr = track.trails[i];
        const pts = tr.pts;
        if (!pts || pts.length === 0) continue;
        for (let j = 0; j < pts.length; j++) {
          const p = pts[j];
          if (p.x < bounds.minX) bounds.minX = p.x;
          if (p.y < bounds.minY) bounds.minY = p.y;
          if (p.x > bounds.maxX) bounds.maxX = p.x;
          if (p.y > bounds.maxY) bounds.maxY = p.y;
        }
        let list = byColor.get(tr.color);
        if (!list) {
          list = [];
          byColor.set(tr.color, list);
        }
        list.push(pts);
      }

      if (byColor.size > 0) {
        ctx.lineCap = "round";
        ctx.lineJoin = "round";

        for (const [color, strokeLists] of byColor.entries()) {
          ctx.beginPath();
          for (let i = 0; i < strokeLists.length; i++) {
            this.appendSmoothSubpath(ctx, strokeLists[i]);
          }
          ctx.strokeStyle = color;
          ctx.globalAlpha = 0.16 * batchAlpha;
          ctx.lineWidth = 14;
          ctx.stroke();

          ctx.globalAlpha = 0.54 * batchAlpha;
          ctx.lineWidth = 6.8;
          ctx.stroke();
        }

        ctx.beginPath();
        for (const strokeLists of byColor.values()) {
          for (let i = 0; i < strokeLists.length; i++) {
            this.appendSmoothSubpath(ctx, strokeLists[i]);
          }
        }
        ctx.strokeStyle = "#ffffff";
        ctx.globalAlpha = 0.96 * batchAlpha;
        ctx.lineWidth = 2.4;
        ctx.stroke();
        ctx.globalAlpha = 1;
      }
      return hasAnimating;
    },

    renderFrame(now) {
      if (!this.ctx || !this.canvas) return;
      const ctx = this.ctx;
      const dpr = this.dpr || 1;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      if (this.dirtyRect) {
        const r = this.dirtyRect;
        ctx.clearRect(r.x, r.y, r.w, r.h);
        this.dirtyRect = null;
      }

      const bounds = { minX: Infinity, minY: Infinity, maxX: -Infinity, maxY: -Infinity };
      const animLocal = this.renderTrack(ctx, this.local, now, bounds);
      const animRemote = this.renderTrack(ctx, this.remote, now, bounds);

      if (bounds.minX <= bounds.maxX && bounds.minY <= bounds.maxY) {
        const pad = 22;
        this.dirtyRect = {
          x: Math.max(0, Math.floor(bounds.minX - pad)),
          y: Math.max(0, Math.floor(bounds.minY - pad)),
          w: Math.ceil(bounds.maxX - bounds.minX + pad * 2),
          h: Math.ceil(bounds.maxY - bounds.minY + pad * 2)
        };
      }

      if (animLocal || animRemote) {
        this.scheduleFrame();
      }
    }
  };

  class QuestionInkController {
    constructor(opts) {
      this.key = opts.key;
      this.stageKey = opts.stageKey || opts.key;
      // Live strokes and laser points are sent in on-screen coordinates, so a device that
      // still shows the first layout must not take them for its own.
      if (opts.optionStageEl) this.stageKey = `${this.stageKey}::below`;
      this.stageEl = opts.stageEl;
      this.sizerEl = opts.sizerEl || null;
      this.canvas = opts.canvasEl;
      this.padEl = opts.padEl || null;
      this.defaultPadHeight = typeof opts.defaultPadHeight === "number" ? opts.defaultPadHeight : DEFAULT_PAD_HEIGHT;
      this.minPadHeight = typeof opts.minPadHeight === "number" ? opts.minPadHeight : 160;
      this.ignoreButtonsForPen = Boolean(opts.ignoreButtonsForPen);
      // While this says yes, a still pen tap on an answer option picks it and only a pen
      // that moves on from there writes.
      this.penTapsOptions = opts.penTapsOptions || null;
      this.ctx = this.canvas.getContext("2d");
      // Set when this canvas cannot draw (iPad Safari ran out of canvas memory). The
      // strokes are still in memory and in the cloud; writing is locked until a retry
      // draws them again, so a blank canvas can never be saved over the real ink.
      this.inkBroken = false;
      this.getToolState = opts.getToolState;
      this.getScale = opts.getScale || (() => 1);
      this.onActivate = opts.onActivate;
      this.onChange = opts.onChange;
      this.onUndoPush = opts.onUndoPush || (() => {});
      this.onClipboardChange = opts.onClipboardChange || (() => {});
      this.onLaserEmit = opts.onLaserEmit || null;
      this.onLiveStroke = opts.onLiveStroke || null;
      // Other ink stages on the same card (question, guide bar, concept/hint panels, solution).
      // A pen stroke that leaves this stage and enters one of them carries on there.
      this.getHandoffTargets = opts.getHandoffTargets || null;
      this._lastClient = null;
      const baseReadOnly = opts.isReadOnly || (() => false);
      this.isReadOnly = () => this.inkBroken || baseReadOnly();

      this.strokes = [];
      this.bgStrokes = [];
      this.bgVisible = true;
      this.overlayStrokes = [];
      this.overlayVisible = true;
      this.remoteLiveStroke = null;
      this.remoteLiveLayer = "overlay";
      this._lastLiveEmitAt = 0;
      this.undoStack = [];
      // 重做: what 復原 took back, newest last. Any new change empties it.
      this.redoStack = [];
      this.undoCommitTimer = null;
      this._suppressNextClick = false;
      this.padHeight = this.defaultPadHeight;
      this.activePointerId = null;
      this.laserActive = false;
      this.currentStroke = null;
      this.previewMode = false;
      // True while the stage is far off screen and its canvas pixels were given back.
      // The strokes stay in memory; only the drawing is dropped and redone on return.
      this.offscreenReleased = false;

      if (this.stageKey) {
        QuestionInkController.stageRegistry.set(this.stageKey, this);
      }

      // Lasso selection state
      this.lassoPath = null; // [{ x, y }] in logical coords while drawing loop
      this.selectedIndices = []; // sorted indices into this.strokes
      this.selectionBox = null; // { minX, minY, maxX, maxY } in logical coords
      this.lassoDrag = null; // { startX, startY, prevStrokes, moved }

      // Create Eraser Circular Radius Indicator + Floating Lasso Action Menu inside stageEl
      this.eraserCursorEl = document.createElement("div");
      this.eraserCursorEl.className = "eraser-cursor";
      this.stageEl.appendChild(this.eraserCursorEl);

      this.lassoMenuEl = document.createElement("div");
      this.lassoMenuEl.className = "lasso-menu hidden";
      this.lassoMenuEl.innerHTML = this.buildLassoMenuHtml();
      this.stageEl.appendChild(this.lassoMenuEl);
      this.bindLassoMenuEvents();

      this.bindEvents();
      this.resizeObserver = new ResizeObserver(() => this.syncCanvasSize());
      this.resizeObserver.observe(this.stageEl);
      if (opts.releaseOffscreen && typeof IntersectionObserver === "function") {
        // Start without pixels; the observer gives them to the stages near the screen
        // right away, so a 20-question paper never allocates every canvas at once.
        this.offscreenReleased = true;
        this.canvas.width = 0;
        this.canvas.height = 0;
        QuestionInkController.watchOffscreen(this);
      }
      // A card whose options sit below the writing area gives them an ink area of their own,
      // run by this controller: strokes go in and out of here as one list, in the first
      // layout's coordinates (see js/option_layout.js).
      this.optOwner = opts.optOwner || null;
      this.optPeer = null;
      this.optGeo = null;
      this.optLift = 0;
      this._optWaiting = null;
      if (opts.optionStageEl && opts.optionCanvasEl && window.OptionLayout) {
        const { key, stageEl, sizerEl, canvasEl, padEl, optionStageEl, optionCanvasEl, ...shared } = opts;
        this.optPeer = new QuestionInkController({
          ...shared,
          key: `${this.key}::opts`,
          stageKey: `${this.stageKey}::opts`,
          stageEl: optionStageEl,
          canvasEl: optionCanvasEl,
          padEl: null,
          optOwner: this
        });
      }
      this.syncCanvasSize();
    }

    // Where the options and the writing area were in the first layout, worked out from the
    // card as it is laid out now. Null while the card is hidden.
    // The numbers repeat .q-options (margin-top 14) and .q-body (padding-bottom 14) in css/style.css.
    measureOptionGeo() {
      const body = this.stageEl.querySelector(".q-body");
      const box = this.optPeer?.stageEl.querySelector(".q-options");
      if (!body || !box || !this.padEl || !body.offsetHeight || !box.offsetHeight) return null;
      const key = [body.offsetHeight, box.offsetHeight, box.offsetTop, this.padEl.offsetTop].join();
      if (this.optGeo && this.optGeo.key === key) return this.optGeo;
      // A picked option turns bold and may wrap onto one more line; measure without that.
      box.classList.add("measuring");
      const optTop = body.offsetHeight; // the 14px below the text was the gap above the options
      const padShift = box.offsetHeight + 14;
      const optShift = optTop - box.offsetTop;
      const boxes = [...box.querySelectorAll(".opt-btn")].map((b) => {
        const left = b.offsetLeft;
        const top = b.offsetTop + optShift;
        return [left, top, left + b.offsetWidth, top + b.offsetHeight];
      });
      box.classList.remove("measuring");
      return { key, optTop, padTop: this.padEl.offsetTop + padShift, padShift, optShift, boxes };
    }

    // Keep the measurements current. When the text wraps differently from before (a late
    // font), old strokes, whose place depends on it, move along; new ones don't need to.
    refreshOptionGeo() {
      if (!this.optPeer) return false;
      const next = this.measureOptionGeo();
      if (!next) return Boolean(this.optGeo);
      const prev = this.optGeo;
      if (prev === next) return true;
      this.optGeo = next;
      if (prev) {
        const dPad = prev.padShift - next.padShift;
        const dOpt = prev.optShift - next.optShift;
        if (dPad || dOpt) {
          this.shiftOldInk((s) => (s.z === "p" ? dPad : 0));
          this.optPeer.shiftOldInk((s) => (s.z === "o" ? dOpt : 0));
          this.optPeer.redrawAll();
        }
      }
      const waiting = this._optWaiting;
      if (waiting) {
        this._optWaiting = null;
        if (waiting.load) this.loadState(...waiting.load);
        if (waiting.bg) this.setBackgroundStrokes(waiting.bg);
        if (waiting.overlay) this.setOverlayStrokes(waiting.overlay);
      }
      return true;
    }

    shiftOldInk(dyOf) {
      const seen = new Set();
      const shift = (s) => {
        if (!s || !s.z || typeof s.dy === "number" || seen.has(s)) return;
        seen.add(s);
        const dy = dyOf(s);
        if (dy) for (const p of s.pts || []) p.y = round1(p.y + dy);
      };
      const shiftAction = (a) => {
        if (!a) return;
        shift(a.stroke);
        (a.items || []).forEach((it) => shift(it.stroke));
        (a.prevStrokes || []).forEach(shift);
      };
      [this.strokes, this.bgStrokes, this.overlayStrokes].forEach((list) => (list || []).forEach(shift));
      this.undoStack.forEach(shiftAction);
      this.redoStack.forEach((e) => {
        shiftAction(e.action);
        (e.nextStrokes || []).forEach(shift);
      });
    }

    buildLassoMenuHtml() {
      const colorBtns = LASSO_COLORS.map((c) =>
        `<button type="button" class="lasso-color-dot" data-lasso-color="${c.hex}" style="background:${c.hex};" title="換成${c.label}" aria-label="換成${c.label}"></button>`
      ).join("");
      return `
        <button type="button" class="lasso-act-btn" data-lasso-action="duplicate" title="複製並貼上一份">複製</button>
        <span class="lasso-menu-sep"></span>
        <div class="lasso-color-row">${colorBtns}</div>
        <span class="lasso-menu-sep"></span>
        <button type="button" class="lasso-act-btn danger" data-lasso-action="delete" title="刪除選取筆跡">刪除</button>
      `;
    }

    bindLassoMenuEvents() {
      // Prevent stage pointerdown from firing when tapping menu buttons
      this.lassoMenuEl.addEventListener("pointerdown", (e) => e.stopPropagation());
      this.lassoMenuEl.addEventListener("touchstart", (e) => e.stopPropagation(), { passive: true });

      this.lassoMenuEl.querySelector('[data-lasso-action="duplicate"]')?.addEventListener("click", () => {
        this.duplicateGroup();
      });
      this.lassoMenuEl.querySelector('[data-lasso-action="delete"]')?.addEventListener("click", () => {
        this.runOnLassoGroup((m) => m.deleteSelected());
      });
      this.lassoMenuEl.querySelectorAll("[data-lasso-color]").forEach((btn) => {
        btn.addEventListener("click", () => {
          this.runOnLassoGroup((m) => m.recolorSelected(btn.dataset.lassoColor));
        });
      });
    }

    isLassoInteractionActive() {
      return Boolean(this.lassoDrag || this.lassoPath);
    }

    loadState(data, opts = {}) {
      this.clearSelection(false);
      let list = Array.isArray(data?.strokes) ? data.strokes : [];
      if (this.optPeer) {
        if (this.refreshOptionGeo()) {
          if (this._optWaiting) this._optWaiting.load = null;
          const parts = window.OptionLayout.split(list, this.optGeo);
          this.optLift = parts.lift;
          list = parts.main;
          this.optPeer.loadState({ strokes: parts.opts }, opts);
        } else {
          // Not laid out yet: hold the ink as it was saved until the card shows.
          this._optWaiting = { ...(this._optWaiting || {}), load: [{ ...data, strokes: list }, opts] };
          list = [];
        }
      } else if (this.padEl && !this.optOwner && window.OptionLayout) {
        list = window.OptionLayout.strip(list);
      }
      this.strokes = deepCloneStrokes(list);
      this.padHeight = typeof data?.pad_height === "number" && data.pad_height >= this.minPadHeight
        ? data.pad_height
        : this.defaultPadHeight;
      this.previewMode = !!opts.previewMode;
      if (!opts.preserveUndo) {
        this.undoStack = [];
        this.redoStack = [];
      }
      if (this.padEl) {
        this.padEl.style.height = `${this.padHeight}px`;
      }
      this.stageEl.classList.toggle("revision-preview-mode", this.previewMode);
      this.syncCanvasSize();
    }

    exportState() {
      let strokes = this.strokes;
      if (this.optPeer) {
        strokes = this._optWaiting?.load
          ? this._optWaiting.load[0].strokes
          : this.optGeo
          ? window.OptionLayout.join(this.strokes, this.optPeer.strokes, this.optGeo, this.optLift)
          : this.strokes;
      }
      return {
        strokes,
        pad_height: this.padHeight
      };
    }

    setFingerDrawMode(enabled) {
      this.stageEl.classList.toggle("finger-draw-on", !!enabled);
    }

    syncCanvasSize() {
      const baseW = this.stageEl.offsetWidth;
      const baseH = this.stageEl.offsetHeight;
      if (this.optPeer) this.refreshOptionGeo();
      else if (this.optOwner?.optPeer === this) this.optOwner.refreshOptionGeo();
      if (this.offscreenReleased) {
        // Keep the size current for pen math; the canvas itself stays empty until it
        // comes back on screen (restoreOffscreen sizes it and redraws).
        if (baseW && baseH) {
          this.logicalWidth = baseW;
          this.logicalHeight = baseH;
          // Grow the pad now, not when it scrolls back: a late change in height would
          // make the page jump under the student's finger.
          this.fitPadToOtherInk();
        }
        return;
      }
      if (!baseW || !baseH) {
        // Release GPU backing store when collapsed/hidden (e.g., closed solution/assist panels)
        // so iPadOS WebKit never hits its total canvas memory ceiling and blanks visible canvases.
        if (this.canvas.width !== 0 || this.canvas.height !== 0) {
          this.canvas.width = 0;
          this.canvas.height = 0;
        }
        return;
      }
      const cardScale = Math.max(1, this.getScale() || 1);
      // 2x is sharp enough on iPad and a third lighter than 2.5x (v.95).
      let renderDpr = Math.min((window.devicePixelRatio || 1) * cardScale, 2);
      // Cap total backing-store pixels per canvas (~18 MB max) for rock-solid iPadOS Safari stability
      const MAX_CANVAS_PIXELS = 4500000;
      const fullW = baseW + INK_BLEED_X * 2;
      const fullH = baseH + INK_BLEED_Y * 2;
      const rawPixels = fullW * fullH * renderDpr * renderDpr;
      if (rawPixels > MAX_CANVAS_PIXELS) {
        renderDpr = Math.max(1, Math.sqrt(MAX_CANVAS_PIXELS / (fullW * fullH)));
      }
      const w = Math.max(1, Math.round(fullW * renderDpr));
      const h = Math.max(1, Math.round(fullH * renderDpr));
      let freshPixels = false;
      if (this.canvas.width !== w || this.canvas.height !== h) {
        this.canvas.width = w;
        this.canvas.height = h;
        freshPixels = true;
      }
      if (freshPixels || this.inkBroken) {
        if (!this.probeCanvas()) {
          this.markInkBroken();
          return;
        }
        if (this.inkBroken) this.clearInkBroken();
      }
      if (!this._bleedStyled) {
        this._bleedStyled = true;
        const cs = this.canvas.style;
        cs.top = `-${INK_BLEED_Y}px`;
        cs.left = `-${INK_BLEED_X}px`;
        cs.right = "auto";
        cs.bottom = "auto";
        cs.width = `calc(100% + ${INK_BLEED_X * 2}px)`;
        cs.height = `calc(100% + ${INK_BLEED_Y * 2}px)`;
      }
      this.logicalWidth = baseW;
      this.logicalHeight = baseH;
      this.dpr = w / fullW;
      this.recomputeSelectionBox();
      if (this.fitPadToOtherInk()) return; // it resized and redrew already
      this.redrawAll();
    }

    // Ink may have been written after someone made the writing pad taller, but pad
    // height is saved with the student's own work only. So the teacher's red pen in
    // a pad the teacher made taller was cut off for the student (and for the teacher
    // after reopening). Grow the pad here when strokes start below its bottom edge.
    // Strokes that only run past the edge (they start inside) don't count.
    fitPadToOtherInk() {
      if (!this.padEl || this._fittingPad) return false;
      const stageH = this.stageEl.offsetHeight;
      if (!stageH) return false;
      let maxY = 0;
      for (const list of [this.strokes, this.overlayStrokes, this.bgStrokes]) {
        for (const st of list || []) {
          const pts = st?.pts;
          // A stroke that entered this area from below starts right at the edge (or, as
          // a continuation, in the gap under it); neither means the pad was taller.
          if (!pts || !pts.length || st.cont || !(pts[0].y > stageH + 2)) continue;
          for (const p of pts) if (p.y > maxY) maxY = p.y;
        }
      }
      const need = maxY + 16 - stageH;
      if (need <= 0) return false;
      const next = Math.min(MAX_PAD_HEIGHT, this.padHeight + Math.ceil(need / EXPAND_STEP) * EXPAND_STEP);
      if (next <= this.padHeight) return false;
      this._fittingPad = true;
      try {
        this.padHeight = next;
        this.padEl.style.height = `${next}px`;
        this.syncCanvasSize();
      } finally {
        this._fittingPad = false;
      }
      return true;
    }

    isInteractiveTarget(target) {
      return !!target.closest("button, a, input, textarea, select, label, summary, details, .lasso-menu");
    }

    isPointInSelectionBox(lx, ly) {
      const b = this.selectionBox;
      if (!b) return false;
      return lx >= b.minX && lx <= b.maxX && ly >= b.minY && ly <= b.maxY;
    }

    pushUndo(entry) {
      // Every change made by one pen touch (a stroke that crossed areas, an eraser swipe
      // through several areas, a lasso action on a selection spread over areas) is one
      // step of 復原: later entries of the same touch say so with joinPrev.
      const g = QuestionInkController._gestureOpen;
      if (g !== null && QuestionInkController._lastPushGesture === g) entry.joinPrev = true;
      QuestionInkController._lastPushGesture = g;
      this.undoStack.push(entry);
      this.redoStack = [];
      this.onUndoPush(this);
    }

    // The part of a saved stroke list that belongs on this stage; the options' part goes
    // to their own area. Null: the card isn't laid out yet, the list is kept for later.
    takeOptionInk(strokes, kind) {
      if (!this.optPeer) return this.padEl && !this.optOwner && window.OptionLayout ? window.OptionLayout.strip(strokes) : strokes;
      if (!this.refreshOptionGeo()) {
        this._optWaiting = { ...(this._optWaiting || {}), [kind]: strokes || [] };
        return null;
      }
      const parts = window.OptionLayout.split(strokes, this.optGeo);
      if (kind === "bg") this.optPeer.setBackgroundStrokes(parts.opts);
      else this.optPeer.setOverlayStrokes(parts.opts);
      return parts.main;
    }

    setBackgroundStrokes(strokes) {
      strokes = this.takeOptionInk(strokes || [], "bg");
      if (!strokes) return;
      this.bgStrokes = deepCloneStrokes(strokes || []);
      if (this.remoteLiveLayer === "bg") this.remoteLiveStroke = null;
      if (!this.fitPadToOtherInk()) this.redrawAll();
    }

    setOverlayStrokes(strokes) {
      strokes = this.takeOptionInk(strokes || [], "overlay");
      if (!strokes) return;
      this.overlayStrokes = deepCloneStrokes(strokes || []);
      if (this.remoteLiveLayer === "overlay") this.remoteLiveStroke = null;
      if (!this.fitPadToOtherInk()) this.redrawAll();
    }

    setRemoteLiveStroke(stroke, layer = "overlay") {
      this.remoteLiveStroke = stroke || null;
      this.remoteLiveLayer = layer === "bg" ? "bg" : "overlay";
      // The finished stroke normally replaces this preview within a moment. If that
      // message never arrives (dropped connection), don't leave a ghost stroke behind.
      if (this._remoteLiveTimer) clearTimeout(this._remoteLiveTimer);
      this._remoteLiveTimer = this.remoteLiveStroke
        ? setTimeout(() => {
          this._remoteLiveTimer = 0;
          if (!this.remoteLiveStroke) return;
          this.remoteLiveStroke = null;
          this.redrawAll();
        }, REMOTE_LIVE_STROKE_TIMEOUT_MS)
        : 0;
      this.redrawAll();
    }

    setOverlayVisible(visible) {
      this.optPeer?.setOverlayVisible(visible);
      this.overlayVisible = Boolean(visible);
      this.redrawAll();
    }

    getLaserColor(tool) {
      const c = tool?.color;
      // Default bright presentation laser red when using black pen; otherwise honor explicit accent color
      if (!c || c === "#18181b" || c === "#1e293b" || c === "#0f172a") return "#ef4444";
      return c;
    }

    getAnchorPoint(e) {
      const rect = this.stageEl.getBoundingClientRect();
      const baseW = this.stageEl.offsetWidth || rect.width || 1;
      const scale = rect.width / baseW || 1;
      const x = e.clientX - rect.left;
      const y = (e.clientY - rect.top) / scale;
      return {
        nx: round4(x / (rect.width || 1)),
        y: round1(y)
      };
    }

    anchorToViewport(nx, y) {
      if (!this.stageEl || this.stageEl.offsetWidth <= 0 || this.stageEl.offsetHeight <= 0) return null;
      const rect = this.stageEl.getBoundingClientRect();
      if (!rect || rect.width <= 0 || rect.height <= 0) return null;
      const baseW = this.stageEl.offsetWidth || rect.width || 1;
      const scale = rect.width / baseW || 1;
      return {
        x: rect.left + nx * rect.width,
        y: rect.top + y * scale
      };
    }

    clearLaser() {
      this.laserActive = false;
      LaserOverlay.clear();
      if (this.onLaserEmit && this.stageKey) {
        this.onLaserEmit({ action: "clear", stageKey: this.stageKey });
      }
    }

    shouldCapturePointer(e) {
      if (e.target.closest(".lasso-menu")) return false;
      // Another pointer is already writing here (a palm next to the pen): leave it.
      if (this.activePointerId !== null && this.activePointerId !== e.pointerId) return false;
      // While the pen writes (and just after), touches are the hand resting on the screen.
      if (e.pointerType === "touch" && QuestionInkController.penBusy()) return false;
      // A contact as big as a palm never writes with finger drawing on (pointer width is
      // the contact's diameter; see the palm guard in js/zoom_pan.js).
      if (e.pointerType === "touch" && window.QBPalmGuard &&
          Math.max(e.width || 0, e.height || 0) >= 2 * (window.QBPalmGuard.settings.drawRadius || 40)) return false;
      const tool = this.getToolState();
      const isLaser = tool.mode === "laser";

      // Laser pointer is ephemeral presentation ink: allow even in preview/read-only mode!
      if (!isLaser && (this.previewMode || this.isReadOnly())) return false;

      // In lasso mode, if an active selection box exists and user drags INSIDE it with touch/pen/mouse, capture!
      if (tool.mode === "lasso" && this.selectionBox) {
        const pt = this.getLocalPoint(e);
        const lx = pt.nx * (this.logicalWidth || 1);
        if (this.isPointInSelectionBox(lx, pt.y)) {
          if (e.pointerType === "mouse" && e.button !== 0) return false;
          return true;
        }
      }

      // When actively erasing on a layer that has strokes, allow erasing even over pills/buttons
      // (so strokes drawn over 基礎觀念 / 解題思路 buttons can be erased without accidentally clicking them!)
      const eraseOverButton = tool.mode === "eraser" && this.strokes.length > 0;

      // The eraser over a button waits: a light tap presses the button, and only a
      // drag that starts there erases ("defer", picked up in handlePointerMove).
      const overButton = this.isInteractiveTarget(e.target);
      if (e.pointerType === "pen") {
        if (overButton && this.ignoreButtonsForPen) return eraseOverButton ? "defer" : false;
        if (this.penTapPicks(e.target)) return "defer";
        return true;
      }
      if (e.pointerType === "touch") {
        if (!tool.fingerDraw) return false;
        if (overButton) return eraseOverButton ? "defer" : false;
        return true;
      }
      if (e.pointerType === "mouse") {
        if (e.button !== 0) return false;
        if (overButton) return eraseOverButton ? "defer" : false;
        return true;
      }
      return false;
    }

    penTapPicks(target) {
      if (!this.penTapsOptions || !this.penTapsOptions()) return false;
      const mode = this.getToolState().mode;
      return mode !== "laser" && mode !== "lasso" && Boolean(target?.closest?.(".opt-btn"));
    }

    getLocalPoint(e, opts = null) {
      const rect = this.stageEl.getBoundingClientRect();
      const baseW = this.stageEl.offsetWidth || rect.width || 1;
      const scale = rect.width / baseW || 1;
      const x = e.clientX - rect.left;
      const y = (e.clientY - rect.top) / scale;
      // Pen points keep their real x when the pen goes past the left/right edge, so
      // the canvas clips them like it clips y. Clamping made the ink slide along the edge.
      const lo = opts?.unclampedX ? -1 : 0;
      const hi = opts?.unclampedX ? 2 : 1;
      return {
        nx: round4(Math.max(lo, Math.min(hi, x / (rect.width || 1)))),
        y: round1(y)
      };
    }

    penPoint(e) {
      return this.getLocalPoint(e, { unclampedX: true });
    }

    showEraserCursor(pt) {
      const tool = this.getToolState();
      if (tool.mode !== "eraser" || this.previewMode || this.isReadOnly()) {
        this.hideEraserCursor();
        return;
      }
      const r = getEraserRadiusFromWidth(tool.width);
      const w = this.logicalWidth || this.stageEl.offsetWidth || 1;
      const lx = pt.nx * w;
      const ly = pt.y;
      const diam = r * 2;
      this.eraserCursorEl.style.width = `${diam}px`;
      this.eraserCursorEl.style.height = `${diam}px`;
      this.eraserCursorEl.style.transform = `translate3d(${(lx - r).toFixed(1)}px, ${(ly - r).toFixed(1)}px, 0)`;
      this.eraserCursorEl.classList.toggle("partial", tool.eraserMode === "partial");
      this.eraserCursorEl.classList.add("visible");
    }

    hideEraserCursor() {
      this.eraserCursorEl.classList.remove("visible");
    }

    bindEvents() {
      this.stageEl.addEventListener("pointerdown", (e) => {
        const tool = this.getToolState();

        // Tapping outside lasso selection with a finger (even when fingerDraw is off) clears selection cleanly
        if (tool.mode === "lasso" && this.selectionBox && !e.target.closest(".lasso-menu")) {
          const checkPt = this.getLocalPoint(e);
          const checkX = checkPt.nx * (this.logicalWidth || 1);
          if (!this.isPointInSelectionBox(checkX, checkPt.y)) {
            this.clearSelection(true);
          }
        }

        const capture = this.shouldCapturePointer(e);
        if (!capture) return;
        if (capture === "defer") {
          this._pendingErase = { id: e.pointerId, x: e.clientX, y: e.clientY, down: e };
          return;
        }
        this.startPointer(e);
      }, { passive: false });
      this.bindMoreEvents();
    }

    // A pen (or mouse / finger-draw) press this area takes: start the stroke, eraser,
    // lasso or laser it begins.
    startPointer(e) {
        const tool = this.getToolState();
        this.restoreOffscreen();
        QuestionInkController.beginGesture();
        if (e.pointerType === "pen") QuestionInkController.notePenDown();
        if (this.isInteractiveTarget(e.target)) {
          this._suppressNextClick = Date.now();
        }
        e.preventDefault();
        this.activePointerId = e.pointerId;
        try { this.stageEl.setPointerCapture(e.pointerId); } catch (_) {}

        // 0. LASER POINTER MODE (delegated to lightweight viewport LaserOverlay — ZERO question canvas redraws!)
        if (tool.mode === "laser") {
          this.laserActive = true;
          const laserMode = tool.laserMode || "trail";
          const laserColor = this.getLaserColor(tool);
          LaserOverlay.start(e.clientX, e.clientY, laserMode, laserColor);
          if (this.onLaserEmit && this.stageKey) {
            this.onLaserEmit({
              action: "start",
              stageKey: this.stageKey,
              mode: laserMode,
              color: laserColor,
              pt: this.getAnchorPoint(e)
            });
          }
          return;
        }

        const pt = this.getLocalPoint(e);
        const w = this.logicalWidth || 1;
        const lx = pt.nx * w;
        const ly = pt.y;

        this.onActivate(this);

        // 1. LASSO MODE
        if (tool.mode === "lasso") {
          if (this.selectionBox && this.isPointInSelectionBox(lx, ly)) {
            // Dragging moves the whole selection, also the parts in other areas.
            const members = this.lassoMembers();
            this.lassoDrag = {
              startX: lx,
              startY: ly,
              lastX: lx,
              lastY: ly,
              members: members.map((m) => ({ ctrl: m, prevStrokes: deepCloneStrokes(m.strokes) })),
              moved: false
            };
            for (const m of members) m.lassoMenuEl.classList.add("hidden");
            return;
          }
          this.clearSelection(false);
          for (const sib of this.siblingStages()) sib.clearSelection(true);
          const lp = this.clientToLogical(e);
          this.lassoPath = [lp];
          this.lassoClient = [{ x: e.clientX, y: e.clientY }];
          this.redrawAll();
          return;
        }

        // Switching away from lasso clears any residual selection
        if (this.selectedIndices.length > 0) this.clearSelection(false);

        // 2. ERASER MODE (Stroke OR Partial Vector Split + Radius Cursor)
        if (tool.mode === "eraser") {
          this.showEraserCursor(pt);
          const eraserMode = tool.eraserMode || "stroke";
          if (eraserMode === "partial") {
            this.currentStroke = {
              mode: "eraser_partial",
              prevStrokes: deepCloneStrokes(this.strokes),
              changed: false
            };
          } else {
            this.currentStroke = {
              mode: "eraser_stroke",
              erased: []
            };
          }
          this.eraseAt(pt);
          return;
        }

        // 3. PEN / HIGHLIGHTER MODE
        this.currentStroke = {
          tool: tool.mode,
          color: tool.color,
          width: tool.mode === "highlighter" ? round1(tool.width * 5.2) : tool.width,
          pts: [this.penPoint(e)]
        };
        this.strokes.push(this.currentStroke);
        this.pushUndo({ type: "stroke", stroke: this.currentStroke });
        this._lastClient = { x: e.clientX, y: e.clientY };
        this.redrawAll();
        if (this.onLiveStroke && this.stageKey) {
          this._lastLiveEmitAt = performance.now();
          this.onLiveStroke(this.stageKey, this.currentStroke);
        }
    }

    bindMoreEvents() {
      this.stageEl.addEventListener("pointermove", (e) => this.handlePointerMove(e), { passive: false });

      this.stageEl.addEventListener("pointerleave", () => {
        if (this.activePointerId === null) {
          this.hideEraserCursor();
        }
      });

      const endStroke = (e) => {
        if (this.activePointerId !== e.pointerId) return;
        try {
          finishPointer(e);
        } finally {
          QuestionInkController.endGesture();
          if (e.pointerType === "pen") QuestionInkController.notePenUp();
        }
      };

      const finishPointer = (e) => {
        this.activePointerId = null;
        try { this.stageEl.releasePointerCapture(e.pointerId); } catch (_) {}

        if (e.pointerType !== "mouse") {
          this.hideEraserCursor();
        }

        // End Laser Pointer cleanly (dot hides immediately; GoodNotes hold+fade runs on shared overlay)
        if (this.laserActive) {
          this.laserActive = false;
          LaserOverlay.end();
          if (this.onLaserEmit && this.stageKey) {
            this.onLaserEmit({ action: "end", stageKey: this.stageKey });
          }
          return;
        }

        // Finish Lasso Drag-Move
        if (this.lassoDrag) {
          const drag = this.lassoDrag;
          this.lassoDrag = null;
          for (const { ctrl, prevStrokes } of drag.members) {
            ctrl.recomputeSelectionBox();
            if (drag.moved) {
              ctrl.pushUndo({ type: "replaceAll", prevStrokes });
              ctrl.onChange(ctrl);
            }
            ctrl.redrawAll();
          }
          QuestionInkController.showLassoMenu(this);
          return;
        }

        // Finish Lasso Loop Selection
        if (this.lassoPath) {
          const polyClient = this.lassoClient || [];
          this.lassoPath = null;
          this.lassoClient = null;
          this.selectInClientPolygon(polyClient);
          return;
        }

        const finished = this.currentStroke;
        this.currentStroke = null;
        if (finished && (finished.mode === "eraser_stroke" || finished.mode === "eraser_partial")) {
          this.finishEraser(finished);
          return;
        }
        if (finished) {
          finished.pts = compressPoints(finished.pts, this.logicalWidth);
          this.redrawAll();
          this.onChange(this);
        }
      };

      this.stageEl.addEventListener("pointerup", endStroke);
      const dropPending = (e) => {
        if (this._pendingErase && this._pendingErase.id === e.pointerId) this._pendingErase = null;
      };
      this.stageEl.addEventListener("pointerup", dropPending);
      this.stageEl.addEventListener("pointercancel", dropPending);
      this.stageEl.addEventListener("pointercancel", endStroke);

      // Suppress accidental button click right after erasing/drawing over an interactive button
      this.stageEl.addEventListener("click", (e) => {
        // Only the click that ends this pen/eraser touch is swallowed. If that click
        // never reaches this area (the stroke moved on to another area), the flag
        // expires instead of eating the next real tap on an option or button.
        const armedAt = this._suppressNextClick;
        this._suppressNextClick = false;
        if (!armedAt || Date.now() - armedAt > 1500) return;
        e.preventDefault();
        e.stopPropagation();
      }, true);

      // Palm rejection: while the pen is writing, finger/palm touches on the card neither
      // scroll the page nor tap buttons.
      const blockPalm = (e) => {
        if (!QuestionInkController.penBusy()) return false;
        // A finger on a button gets its tap; the palm rules only stop scrolling.
        if (e.type === "touchstart" && window.QBPalmGuard?.isLoneButtonTap(e)) return false;
        const list = e.changedTouches || e.touches || [];
        for (let i = 0; i < list.length; i++) {
          if (list[i].touchType !== "stylus") {
            if (e.cancelable) e.preventDefault();
            return true;
          }
        }
        return false;
      };
      this.stageEl.addEventListener("touchmove", (e) => {
        if (blockPalm(e)) return;
        // The pen pressed on a button and now dragging: erase or write, don't scroll.
        if ((this._pendingErase || this.activePointerId !== null) && e.cancelable) {
          const t = e.touches && e.touches[0];
          if (t && t.touchType === "stylus") e.preventDefault();
        }
      }, { passive: false });

      this.stageEl.addEventListener("touchstart", (e) => {
        if (blockPalm(e)) return;
        const tool = this.getToolState();
        const isLaser = tool.mode === "laser";
        if (!isLaser && (this.previewMode || this.isReadOnly())) return;
        const t = e.touches && e.touches[0];
        if (t && t.touchType === "stylus") {
          // On a button the pen's tap must reach it (the eraser only erases once it drags).
          if (this.ignoreButtonsForPen && this.isInteractiveTarget(e.target)) return;
          if (this.penTapPicks(e.target)) return;
          e.preventDefault();
        }
      }, { passive: false });
    }

    handlePointerMove(e) {
      const tool = this.getToolState();

      // Pen or eraser pressed on a button: still a tap until it drags away from there.
      const pend = this._pendingErase;
      if (pend && pend.id === e.pointerId && this.activePointerId === null) {
        if (Math.hypot(e.clientX - pend.x, e.clientY - pend.y) > 10) {
          this._pendingErase = null;
          this._suppressNextClick = Date.now();
          this.startPointer(pend.down);
        } else {
          return;
        }
      }

      // Live Eraser Radius Hover Indicator (Apple Pencil Hover + Mouse Hover!)
      if (tool.mode === "eraser" && !this.previewMode && !this.isReadOnly() && (e.pointerType === "mouse" || e.pointerType === "pen")) {
        this.showEraserCursor(this.getLocalPoint(e));
      } else if (this.activePointerId === null) {
        this.hideEraserCursor();
      }

      if (this.activePointerId !== e.pointerId) return;
      e.preventDefault();
      if (!this.laserActive && !e.synthetic) QuestionInkController.noteAutoScroll(e);

      // Laser Pointer tracking (viewport overlay: decimated, rAF-coalesced, ZERO question canvas redraw!)
      if (this.laserActive) {
        LaserOverlay.move(e.clientX, e.clientY);
        if (this.onLaserEmit && this.stageKey) {
          // Anchor each point to the area it is over, so on the other device the laser
          // lands on the same text even when the areas above it have different heights.
          const over = this.stageUnderPoint(e) || this;
          this.onLaserEmit({
            action: "move",
            stageKey: over.stageKey || this.stageKey,
            pt: over.getAnchorPoint(e)
          });
        }
        return;
      }

      const w = this.logicalWidth || 1;

      // Lasso dragging selected strokes
      if (this.lassoDrag) {
        const lp = this.clientToLogical(e);
        let dx = lp.x - this.lassoDrag.lastX;
        let dy = lp.y - this.lassoDrag.lastY;
        if (Math.abs(dx) > 0.1 || Math.abs(dy) > 0.1) {
          // Keep the selection inside its areas (as one block, so its shape stays).
          for (const { ctrl } of this.lassoDrag.members) {
            const ext = ctrl.selectionExtent();
            if (!ext) continue;
            const cw = ctrl.logicalWidth || 1;
            dx = Math.max(dx, -ext.minX);
            dx = Math.min(dx, cw - ext.maxX);
            dy = Math.max(dy, -ext.minY);
          }
          this.lassoDrag.moved = true;
          this.lassoDrag.lastX += dx;
          this.lassoDrag.lastY += dy;
          for (const { ctrl } of this.lassoDrag.members) {
            ctrl.translateSelected(dx, dy);
            ctrl.redrawAll();
          }
        }
        return;
      }

      // Lasso drawing freehand selection loop (it may go on over other areas)
      if (this.lassoPath) {
        const lp = this.clientToLogical(e);
        const prev = this.lassoPath[this.lassoPath.length - 1];
        if ((lp.x - prev.x) * (lp.x - prev.x) + (lp.y - prev.y) * (lp.y - prev.y) >= 9) {
          this.lassoPath.push(lp);
          this.lassoClient.push({ x: e.clientX, y: e.clientY });
          this.redrawAll();
          for (const sib of this.siblingStages()) {
            if (!sib.stageAcceptsPen()) continue;
            sib.lassoGhost = this.lassoClient.map((c) => sib.clientToLogical({ clientX: c.x, clientY: c.y }));
            sib.redrawAll();
          }
        }
        return;
      }

      if (!this.currentStroke) return;
      const rawCoalesced = typeof e.getCoalescedEvents === "function" ? e.getCoalescedEvents() : null;
      const events = rawCoalesced && rawCoalesced.length > 0 ? rawCoalesced : [e];
      if (this.currentStroke.mode === "eraser_stroke" || this.currentStroke.mode === "eraser_partial") {
        for (let i = 0; i < events.length; i++) {
          const ev = events[i];
          const next = this.findHandoffTarget(ev);
          if (next) {
            this.handOffEraser(next, ev, events.slice(i + 1), e.pointerId);
            return;
          }
          const pt = this.getLocalPoint(ev);
          this.showEraserCursor(pt);
          this.eraseAt(pt);
        }
        return;
      }

      for (let i = 0; i < events.length; i++) {
        const ev = events[i];
        const next = this.findHandoffTarget(ev);
        if (next) {
          this.handOffStroke(next, ev, events.slice(i + 1), e.pointerId);
          return;
        }
        const pt = this.penPoint(ev);
        const pts = this.currentStroke.pts;
        const prev = pts[pts.length - 1];
        const dx = (pt.nx - prev.nx) * w;
        const dy = pt.y - prev.y;
        if (dx * dx + dy * dy >= 2.2) {
          pts.push(pt);
        }
        this._lastClient = { x: ev.clientX, y: ev.clientY };
      }
      this.redrawAll();
      if (this.onLiveStroke && this.stageKey) {
        const now = performance.now();
        if (now - this._lastLiveEmitAt >= 85) {
          this._lastLiveEmitAt = now;
          this.onLiveStroke(this.stageKey, this.currentStroke);
        }
      }
    }

    // ------------------------------------------------------------------------
    // Cross-stage stroke hand-off (question stage <-> guide bar / panels / solution)
    // Each stage keeps its own canvas and its own saved strokes, so a stroke that
    // crosses a boundary is saved as two pieces that meet exactly at the edge.
    // ------------------------------------------------------------------------
    stageAcceptsPen() {
      if (this.previewMode || this.isReadOnly()) return false;
      return this.stageEl.offsetWidth > 0 && this.stageEl.offsetHeight > 0;
    }

    findHandoffTarget(ev) {
      if (!this.getHandoffTargets || !this.currentStroke) return null;
      const rect = this.stageEl.getBoundingClientRect();
      const x = ev.clientX;
      const y = ev.clientY;
      if (x >= rect.left && x <= rect.right && y >= rect.top && y <= rect.bottom) return null;
      const targets = this.getHandoffTargets() || [];
      for (const t of targets) {
        if (!t || t === this || !t.stageEl || !t.stageAcceptsPen()) continue;
        if (t.activePointerId !== null) continue;
        const r = t.stageEl.getBoundingClientRect();
        if (x >= r.left && x <= r.right && y >= r.top && y <= r.bottom) return t;
      }
      return null;
    }

    // The ink area (this one or a sibling) that a viewport point is over, for the laser.
    stageUnderPoint(ev) {
      const inside = (c) => {
        if (!c || !c.stageEl || c.stageEl.offsetWidth <= 0 || c.stageEl.offsetHeight <= 0) return false;
        const r = c.stageEl.getBoundingClientRect();
        return ev.clientX >= r.left && ev.clientX <= r.right && ev.clientY >= r.top && ev.clientY <= r.bottom;
      };
      if (inside(this)) return this;
      const targets = this.getHandoffTargets ? (this.getHandoffTargets() || []) : [];
      return targets.find((t) => t && t !== this && t.stageKey && inside(t)) || null;
    }

    // Liang-Barsky: the part [t0, t1] of segment a->b that lies inside rect, or null.
    static segmentInRect(a, b, r) {
      let t0 = 0;
      let t1 = 1;
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const checks = [[-dx, a.x - r.left], [dx, r.right - a.x], [-dy, a.y - r.top], [dy, r.bottom - a.y]];
      for (const [p, q] of checks) {
        if (Math.abs(p) < 1e-9) {
          if (q < 0) return null;
          continue;
        }
        const t = q / p;
        if (p < 0) { if (t > t1) return null; if (t > t0) t0 = t; }
        else { if (t < t0) return null; if (t < t1) t1 = t; }
      }
      return [t0, t1];
    }

    static clampToRect(p, r) {
      return { x: Math.max(r.left, Math.min(r.right, p.x)), y: Math.max(r.top, Math.min(r.bottom, p.y)) };
    }

    // Where the pen left rect on its way from a to b (works for top, bottom and sides).
    static exitPoint(a, b, r) {
      const seg = QuestionInkController.segmentInRect(a, b, r);
      if (!seg) return QuestionInkController.clampToRect(a, r);
      return { x: a.x + (b.x - a.x) * seg[1], y: a.y + (b.y - a.y) * seg[1] };
    }

    // Where the pen entered rect on its way from a to b.
    static entryPoint(a, b, r) {
      const seg = QuestionInkController.segmentInRect(a, b, r);
      if (!seg) return QuestionInkController.clampToRect(b, r);
      return { x: a.x + (b.x - a.x) * seg[0], y: a.y + (b.y - a.y) * seg[0] };
    }

    clampedLocalPoint(clientPt) {
      const pt = this.getLocalPoint({ clientX: clientPt.x, clientY: clientPt.y });
      const h = this.logicalHeight || this.stageEl.offsetHeight || 0;
      pt.y = round1(Math.max(0, Math.min(h, pt.y)));
      return pt;
    }

    localToClient(pt) {
      const rect = this.stageEl.getBoundingClientRect();
      const baseW = this.stageEl.offsetWidth || rect.width || 1;
      const scale = rect.width / baseW || 1;
      return { x: rect.left + pt.nx * rect.width, y: rect.top + pt.y * scale };
    }

    // Split a path in two at half its length; both halves include the middle point.
    static splitPath(path) {
      let total = 0;
      for (let i = 1; i < path.length; i++) total += Math.hypot(path[i].x - path[i - 1].x, path[i].y - path[i - 1].y);
      if (path.length < 2 || total < 1) return [path.slice(0, 1), path.slice(-1)];
      let left = total / 2;
      for (let i = 1; i < path.length; i++) {
        const a = path[i - 1];
        const b = path[i];
        const len = Math.hypot(b.x - a.x, b.y - a.y);
        if (len >= left && len > 0) {
          const t = left / len;
          const mid = { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t };
          return [[...path.slice(0, i), mid], [mid, ...path.slice(i)]];
        }
        left -= len;
      }
      return [path.slice(), path.slice(-1)];
    }

    handOffStroke(next, ev, restEvents, pointerId) {
      const stroke = this.currentStroke;
      const to = { x: ev.clientX, y: ev.clientY };
      const rect = this.stageEl.getBoundingClientRect();
      const nextRect = next.stageEl.getBoundingClientRect();
      const h = this.logicalHeight || this.stageEl.offsetHeight || 0;
      const isInside = (p) => p.y >= 0 && p.y <= h && p.nx >= 0 && p.nx <= 1;

      // 1. The path between the two areas: from where the pen left this one, through the
      //    points it drew in the gap (margin, footer), to where it entered the next one.
      let k = stroke.pts.length - 1;
      while (k > 0 && !isInside(stroke.pts[k])) k -= 1;
      const outside = stroke.pts.slice(k + 1).map((p) => this.localToClient(p));
      const lastIn = outside.length ? this.localToClient(stroke.pts[k]) : (this._lastClient || this.localToClient(stroke.pts[k]));
      const firstOut = outside.length ? outside[0] : to;
      const exitPt = isInside(stroke.pts[k])
        ? QuestionInkController.exitPoint(lastIn, firstOut, rect)
        : QuestionInkController.clampToRect(lastIn, rect);
      const lastOut = outside.length ? outside[outside.length - 1] : lastIn;
      const entryPt = QuestionInkController.entryPoint(lastOut, to, nextRect);
      const [mine, theirs] = QuestionInkController.splitPath([exitPt, ...outside, entryPt]);

      // 2. Finish this piece at the edge and carry it halfway across the gap; the
      //    canvas reaches past the edge, so nothing is left blank between the areas.
      if (!stroke.gid) stroke.gid = QuestionInkController.newGroupId();
      stroke.pts = stroke.pts.slice(0, k + 1);
      stroke.pts.push(this.clampedLocalPoint(exitPt));
      for (const c of mine.slice(1)) stroke.pts.push(this.penPoint({ clientX: c.x, clientY: c.y }));
      this.currentStroke = null;
      this.activePointerId = null;
      this._lastClient = null;
      this._suppressNextClick = false;
      try { this.stageEl.releasePointerCapture(pointerId); } catch (_) {}
      stroke.pts = compressPoints(stroke.pts, this.logicalWidth);
      this.redrawAll();
      this.onChange(this);

      // 3. The next area starts its piece halfway across the gap, with the same pen.
      next.beginHandoffStroke(stroke, entryPt, to, restEvents, pointerId, theirs.slice(0, -1));
    }

    beginHandoffStroke(fromStroke, entryClient, curClient, restEvents, pointerId, bridgeClient = []) {
      this.restoreOffscreen();
      this.activePointerId = pointerId;
      try { this.stageEl.setPointerCapture(pointerId); } catch (_) {}
      if (this.selectedIndices.length > 0) this.clearSelection(false);
      this.onActivate(this);
      // The pieces of one stroke share a group id, so the whole-stroke eraser removes
      // all of them, in every area.
      if (!fromStroke.gid) fromStroke.gid = QuestionInkController.newGroupId();
      const bridge = (bridgeClient || []).map((c) => this.penPoint({ clientX: c.x, clientY: c.y }));
      this.currentStroke = {
        tool: fromStroke.tool,
        color: fromStroke.color,
        width: fromStroke.width,
        gid: fromStroke.gid,
        cont: true,
        pts: [...bridge, this.clampedLocalPoint(entryClient), this.penPoint({ clientX: curClient.x, clientY: curClient.y })]
      };
      this.strokes.push(this.currentStroke);
      this.pushUndo({ type: "stroke", stroke: this.currentStroke });
      this._lastClient = { x: curClient.x, y: curClient.y };
      for (const ev of restEvents || []) {
        const pt = this.penPoint(ev);
        this.currentStroke.pts.push(pt);
        this._lastClient = { x: ev.clientX, y: ev.clientY };
      }
      this.redrawAll();
      if (this.onLiveStroke && this.stageKey) {
        this._lastLiveEmitAt = performance.now();
        this.onLiveStroke(this.stageKey, this.currentStroke);
      }
    }

    // Eraser: save what this area erased (one undo step), then keep erasing next door.
    finishEraser(finished) {
      if (finished.mode === "eraser_stroke" && finished.erased.length > 0) {
        this.pushUndo({ type: "erase", items: finished.erased });
        this.onChange(this);
        return true;
      }
      if (finished.mode === "eraser_partial" && finished.changed) {
        this.pushUndo({ type: "replaceAll", prevStrokes: finished.prevStrokes });
        this.onChange(this);
        return true;
      }
      return false;
    }

    handOffEraser(next, ev, restEvents, pointerId) {
      const finished = this.currentStroke;
      this.currentStroke = null;
      this.activePointerId = null;
      this._suppressNextClick = false;
      try { this.stageEl.releasePointerCapture(pointerId); } catch (_) {}
      this.hideEraserCursor();
      this.finishEraser(finished);
      next.beginHandoffEraser(ev, restEvents, pointerId);
    }

    beginHandoffEraser(ev, restEvents, pointerId) {
      this.restoreOffscreen();
      this.activePointerId = pointerId;
      try { this.stageEl.setPointerCapture(pointerId); } catch (_) {}
      if (this.selectedIndices.length > 0) this.clearSelection(false);
      this.onActivate(this);
      const tool = this.getToolState();
      this.currentStroke = (tool.eraserMode || "stroke") === "partial"
        ? { mode: "eraser_partial", prevStrokes: deepCloneStrokes(this.strokes), changed: false }
        : { mode: "eraser_stroke", erased: [] };
      for (const e2 of [ev, ...(restEvents || [])]) {
        const pt = this.getLocalPoint(e2);
        this.showEraserCursor(pt);
        this.eraseAt(pt);
      }
    }

    eraseAt(pt) {
      const tool = this.getToolState();
      const w = this.logicalWidth || 1;
      const px = pt.nx * w;
      const py = pt.y;
      const r = getEraserRadiusFromWidth(tool.width);
      const rSq = r * r;

      if (this.currentStroke?.mode === "eraser_partial") {
        let anyChanged = false;
        const nextStrokes = [];
        for (const s of this.strokes) {
          const res = clipStrokeOutsideCircle(s, w, px, py, r);
          if (res.changed) anyChanged = true;
          for (const piece of res.pieces) nextStrokes.push(piece);
        }
        if (anyChanged) {
          this.strokes = nextStrokes;
          this.currentStroke.changed = true;
          this.redrawAll();
        }
        return;
      }

      // Whole-stroke eraser (exact segment-to-circle hit test!)
      let removedAny = false;
      const hitGroups = new Set();
      for (let i = this.strokes.length - 1; i >= 0; i--) {
        const s = this.strokes[i];
        const pts = s.pts || [];
        let hit = false;
        if (pts.length === 1) {
          const dx = pts[0].nx * w - px;
          const dy = pts[0].y - py;
          hit = dx * dx + dy * dy <= rSq;
        } else {
          for (let j = 0; j < pts.length - 1; j++) {
            const distSq = pointToSegDistSq(
              px, py,
              pts[j].nx * w, pts[j].y,
              pts[j + 1].nx * w, pts[j + 1].y
            );
            if (distSq <= rSq) { hit = true; break; }
          }
        }
        if (hit) {
          this.strokes.splice(i, 1);
          if (this.currentStroke && this.currentStroke.erased) {
            this.currentStroke.erased.push({ index: i, stroke: s });
          }
          if (s.gid) hitGroups.add(s.gid);
          removedAny = true;
        }
      }
      // A stroke that crossed into other areas goes as a whole: its pieces here and there.
      for (const gid of hitGroups) {
        for (let i = this.strokes.length - 1; i >= 0; i--) {
          if (this.strokes[i].gid !== gid) continue;
          const s = this.strokes[i];
          this.strokes.splice(i, 1);
          if (this.currentStroke && this.currentStroke.erased) {
            this.currentStroke.erased.push({ index: i, stroke: s });
          }
        }
        for (const other of this.siblingStages()) other.eraseGroup(gid);
      }
      if (removedAny) this.redrawAll();
    }

    // Other ink areas on the same card (not this one).
    siblingStages() {
      const list = this.getHandoffTargets ? (this.getHandoffTargets() || []) : [];
      return list.filter((c, i) => c && c !== this && list.indexOf(c) === i);
    }

    // Remove every piece of stroke group gid from this area (one undo step, joined to
    // the eraser swipe that started it).
    eraseGroup(gid) {
      if (!gid || this.previewMode || this.isReadOnly()) return false;
      const items = [];
      for (let i = this.strokes.length - 1; i >= 0; i--) {
        if (this.strokes[i].gid !== gid) continue;
        items.push({ index: i, stroke: this.strokes[i] });
        this.strokes.splice(i, 1);
      }
      if (!items.length) return false;
      if (this.currentStroke && this.currentStroke.erased) {
        // This area is the one being erased right now: its own entry will hold these.
        this.currentStroke.erased.push(...items);
      } else {
        this.pushUndo({ type: "erase", items });
        this.onChange(this);
      }
      this.redrawAll();
      return true;
    }

    // ------------------------------------------------------------------------
    // GoodNotes Lasso Selection Operations
    // ------------------------------------------------------------------------
    selectStrokesInPolygon(poly) {
      if (!poly || poly.length < 3) {
        this.clearSelection(false);
        return;
      }
      const w = this.logicalWidth || 1;
      const matched = [];
      for (let i = 0; i < this.strokes.length; i++) {
        const pts = this.strokes[i].pts || [];
        if (!pts.length) continue;
        // Hit if any point lies inside the lasso loop
        const inside = pts.some((p) => pointInPolygon(p.nx * w, p.y, poly));
        if (inside) matched.push(i);
      }
      this.selectedIndices = matched;
      this.recomputeSelectionBox();
      this.positionLassoMenu();
    }

    // Viewport point -> this area's logical px (not clamped; may be outside the area).
    clientToLogical(c) {
      const pt = this.getLocalPoint(c, { unclampedX: true });
      return { x: pt.nx * (this.logicalWidth || 1), y: pt.y };
    }

    // The areas that share the current lasso selection (just this one if it isn't shared).
    lassoMembers() {
      const g = QuestionInkController.lassoGroup;
      return g.includes(this) ? g.slice() : [this];
    }

    // A lasso loop drawn in viewport coordinates selects strokes in every area it covers,
    // plus the other pieces of any stroke that crossed areas.
    selectInClientPolygon(polyClient) {
      QuestionInkController.clearLassoGroup();
      const members = [this, ...this.siblingStages().filter((c) => c.stageAcceptsPen())];
      for (const m of members) {
        if (m.lassoGhost) { m.lassoGhost = null; m.redrawAll(); }
      }
      if (!polyClient || polyClient.length < 3) {
        this.clearSelection(true);
        return;
      }
      const gids = new Set();
      for (const m of members) {
        const poly = polyClient.map((c) => m.clientToLogical({ clientX: c.x, clientY: c.y }));
        m.selectStrokesInPolygon(poly);
        for (const idx of m.selectedIndices) if (m.strokes[idx]?.gid) gids.add(m.strokes[idx].gid);
      }
      for (const m of members) {
        if (!gids.size) break;
        const set = new Set(m.selectedIndices);
        m.strokes.forEach((st, idx) => { if (st.gid && gids.has(st.gid)) set.add(idx); });
        m.selectedIndices = [...set].sort((a, b) => a - b);
        m.recomputeSelectionBox();
      }
      const group = members.filter((m) => m.selectedIndices.length > 0);
      QuestionInkController.lassoGroup = group.length > 1 ? group : [];
      for (const m of members) m.redrawAll();
      QuestionInkController.showLassoMenu(group.includes(this) ? this : group[0]);
    }

    // Logical extent of the selected points that lie inside this area.
    selectionExtent() {
      if (!this.selectedIndices.length) return null;
      const w = this.logicalWidth || 1;
      const h = this.logicalHeight || Infinity;
      let minX = Infinity, maxX = -Infinity, minY = Infinity;
      for (const idx of this.selectedIndices) {
        for (const p of this.strokes[idx]?.pts || []) {
          if (p.nx < 0 || p.nx > 1 || p.y < 0 || p.y > h) continue;
          const x = p.nx * w;
          if (x < minX) minX = x;
          if (x > maxX) maxX = x;
          if (p.y < minY) minY = p.y;
        }
      }
      return isFinite(minX) ? { minX, maxX, minY } : null;
    }

    // Run a lasso menu action on every area of the selection, as one 復原 step.
    runOnLassoGroup(fn) {
      const members = this.lassoMembers();
      QuestionInkController.beginGesture();
      try {
        members.forEach((m) => fn(m));
      } finally {
        QuestionInkController.endGesture();
      }
      if (members.some((m) => m.selectedIndices.length)) {
        QuestionInkController.showLassoMenu(members.find((m) => m.selectedIndices.length && !m.lassoMenuEl.classList.contains("hidden")) || this);
      }
    }

    // 複製: copy every part of the selection, and put all of it on the clipboard in this
    // area's coordinates so 貼上 places it as one block.
    duplicateGroup() {
      const members = this.lassoMembers();
      if (members.length === 1) return this.duplicateSelected();
      const gidMap = new Map();
      const clip = [];
      this.runOnLassoGroup((m) => {
        const picked = m.duplicateSelected(gidMap, { skipClipboard: true });
        for (const st of picked || []) {
          st.pts = st.pts.map((p) => {
            const c = m.localToClient(p);
            return this.getLocalPoint({ clientX: c.x, clientY: c.y }, { unclampedX: true });
          });
          clip.push(st);
        }
      });
      if (clip.length) {
        window.__INK_CLIPBOARD__ = { sourceWidth: this.logicalWidth || 1, strokes: clip };
        this.onClipboardChange(true);
      }
      return true;
    }

    recomputeSelectionBox() {
      if (!this.selectedIndices.length) {
        this.selectionBox = null;
        return;
      }
      const w = this.logicalWidth || 1;
      let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
      for (const idx of this.selectedIndices) {
        const s = this.strokes[idx];
        if (!s || !s.pts) continue;
        for (const p of s.pts) {
          const x = p.nx * w;
          const y = p.y;
          if (x < minX) minX = x;
          if (y < minY) minY = y;
          if (x > maxX) maxX = x;
          if (y > maxY) maxY = y;
        }
      }
      if (!isFinite(minX)) {
        this.selectionBox = null;
        return;
      }
      const pad = 10;
      this.selectionBox = {
        minX: Math.max(0, minX - pad),
        minY: Math.max(0, minY - pad),
        maxX: Math.min(w, maxX + pad),
        maxY: Math.min(this.logicalHeight || 9999, maxY + pad)
      };
    }

    positionLassoMenu() {
      if (!this.selectionBox || !this.selectedIndices.length) {
        this.lassoMenuEl.classList.add("hidden");
        return;
      }
      const b = this.selectionBox;
      const w = this.logicalWidth || 1;
      const midX = (b.minX + b.maxX) / 2;
      const clampedX = Math.max(115, Math.min(w - 115, midX));
      const placeBelow = b.minY < 48;
      const topY = placeBelow ? b.maxY + 8 : b.minY - 42;
      this.lassoMenuEl.style.left = `${clampedX.toFixed(1)}px`;
      this.lassoMenuEl.style.top = `${Math.max(4, topY).toFixed(1)}px`;
      this.lassoMenuEl.classList.remove("hidden");
    }

    clearSelection(redraw = true, onlyHere = false) {
      const had = this.selectedIndices.length > 0 || Boolean(this.selectionBox || this.lassoPath || this.lassoDrag || this.lassoGhost);
      this.selectedIndices = [];
      this.selectionBox = null;
      this.lassoPath = null;
      this.lassoClient = null;
      this.lassoGhost = null;
      this.lassoDrag = null;
      this.lassoMenuEl.classList.add("hidden");
      if (redraw && had) this.redrawAll();
      // A selection spread over several areas is cleared everywhere at once.
      if (!onlyHere && QuestionInkController.lassoGroup.includes(this)) {
        QuestionInkController.clearLassoGroup();
      }
    }

    translateSelected(dx, dy) {
      const w = this.logicalWidth || 1;
      const dnx = dx / w;
      for (const idx of this.selectedIndices) {
        const s = this.strokes[idx];
        if (!s || !s.pts) continue;
        for (const p of s.pts) {
          p.nx = round4(Math.max(-1, Math.min(2, p.nx + dnx)));
          p.y = round1(Math.max(-INK_BLEED_Y, p.y + dy));
        }
      }
      this.recomputeSelectionBox();
    }

    duplicateSelected(gidMap = new Map(), opts = {}) {
      if (!this.selectedIndices.length || this.previewMode || this.isReadOnly()) return false;
      const w = this.logicalWidth || 1;
      const prevStrokes = deepCloneStrokes(this.strokes);
      const picked = renewGroupIds(this.selectedIndices.map((idx) => deepCloneStrokes([this.strokes[idx]])[0]).filter(Boolean), gidMap);

      // Save clean copy to cross-question clipboard!
      const forClipboard = deepCloneStrokes(picked);
      if (!opts.skipClipboard) {
        window.__INK_CLIPBOARD__ = {
          sourceWidth: w,
          strokes: forClipboard
        };
        this.onClipboardChange(true);
      }

      // Immediately paste an offset copy on the current question and select it for easy dragging!
      const offsetNx = 18 / w;
      const offsetY = 18;
      const newIndices = [];
      for (const s of picked) {
        for (const p of s.pts) {
          p.nx = round4(Math.max(0, Math.min(1, p.nx + offsetNx)));
          p.y = round1(p.y + offsetY);
        }
        newIndices.push(this.strokes.length);
        this.strokes.push(s);
      }

      this.pushUndo({ type: "replaceAll", prevStrokes });
      this.selectedIndices = newIndices;
      this.recomputeSelectionBox();
      this.positionLassoMenu();
      this.redrawAll();
      this.onChange(this);
      return opts.skipClipboard ? forClipboard : true;
    }

    pasteFromClipboard() {
      // Copies land in the writing area, also when the options were touched last.
      if (this.optOwner) {
        this.optOwner.onActivate(this.optOwner);
        return this.optOwner.pasteFromClipboard();
      }
      const clip = window.__INK_CLIPBOARD__;
      if (!clip || !Array.isArray(clip.strokes) || !clip.strokes.length) return false;
      if (this.previewMode || this.isReadOnly()) return false;

      const prevStrokes = deepCloneStrokes(this.strokes);
      // A pasted copy is its own stroke: it must not share a group with the original.
      const copied = renewGroupIds(deepCloneStrokes(clip.strokes), new Map());

      // Find top-left of copied strokes and position neatly inside this question's handwriting pad
      let minY = Infinity;
      for (const s of copied) {
        for (const p of s.pts || []) {
          if (p.y < minY) minY = p.y;
        }
      }
      const padTop = this.padEl ? this.padEl.offsetTop + 24 : 24;
      const shiftY = isFinite(minY) ? (padTop - minY) : 0;

      const newIndices = [];
      for (const s of copied) {
        for (const p of s.pts || []) {
          p.y = round1(Math.max(0, p.y + shiftY));
        }
        newIndices.push(this.strokes.length);
        this.strokes.push(s);
      }

      this.pushUndo({ type: "replaceAll", prevStrokes });
      this.selectedIndices = newIndices;
      this.recomputeSelectionBox();
      this.positionLassoMenu();
      this.redrawAll();
      this.onChange(this);
      return true;
    }

    recolorSelected(newColor) {
      if (!this.selectedIndices.length || this.previewMode || this.isReadOnly()) return false;
      const prevStrokes = deepCloneStrokes(this.strokes);
      for (const idx of this.selectedIndices) {
        if (this.strokes[idx]) this.strokes[idx].color = newColor;
      }
      this.pushUndo({ type: "replaceAll", prevStrokes });
      this.redrawAll();
      this.onChange(this);
      return true;
    }

    deleteSelected() {
      if (!this.selectedIndices.length || this.previewMode || this.isReadOnly()) return false;
      const prevStrokes = deepCloneStrokes(this.strokes);
      const toRemove = new Set(this.selectedIndices);
      this.strokes = this.strokes.filter((_, idx) => !toRemove.has(idx));
      this.pushUndo({ type: "replaceAll", prevStrokes });
      this.clearSelection(false, true);
      this.redrawAll();
      this.onChange(this);
      return true;
    }

    expandPad() {
      if (this.previewMode || this.isReadOnly() || !this.padEl) return false;
      const prev = this.padHeight;
      const next = Math.min(MAX_PAD_HEIGHT, prev + EXPAND_STEP);
      if (next === prev) return false;
      this.padHeight = next;
      this.padEl.style.height = `${this.padHeight}px`;
      this.pushUndo({ type: "expand", prevHeight: prev, nextHeight: next });
      this.syncCanvasSize();
      this.onChange(this);
      return true;
    }

    flushPendingUndoCommit() {
      if (this.undoCommitTimer) {
        clearTimeout(this.undoCommitTimer);
        this.undoCommitTimer = null;
        this.onChange(this);
      }
    }

    scheduleUndoCommit() {
      if (this.undoCommitTimer) clearTimeout(this.undoCommitTimer);
      this.undoCommitTimer = setTimeout(() => {
        this.undoCommitTimer = null;
        this.onChange(this);
      }, 160);
    }

    undo() {
      if (this.previewMode || this.isReadOnly()) return false;
      this.clearSelection(false);
      this.lastUndone = null;
      if (this.undoStack.length === 0) {
        if (this.strokes.length > 0) {
          const popped = this.strokes.pop();
          this.pushRedo({ action: { type: "stroke", stroke: popped } });
          this.redrawAll();
          this.scheduleUndoCommit();
          return true;
        }
        return false;
      }
      const action = this.undoStack.pop();
      this.lastUndone = action;
      this.pushRedo({
        action,
        nextStrokes: (action.type === "clear" || action.type === "replaceAll") ? deepCloneStrokes(this.strokes) : null
      });
      if (action.type === "stroke") {
        const idx = this.strokes.lastIndexOf(action.stroke);
        if (idx >= 0) this.strokes.splice(idx, 1);
      } else if (action.type === "erase") {
        for (let i = action.items.length - 1; i >= 0; i--) {
          const item = action.items[i];
          this.strokes.splice(Math.min(item.index, this.strokes.length), 0, item.stroke);
        }
      } else if (action.type === "clear" || action.type === "replaceAll") {
        this.strokes = deepCloneStrokes(action.prevStrokes);
      } else if (action.type === "expand") {
        this.padHeight = action.prevHeight;
        if (this.padEl) this.padEl.style.height = `${this.padHeight}px`;
        this.syncCanvasSize();
      }
      this.redrawAll();
      this.scheduleUndoCommit();
      return true;
    }

    pushRedo(entry) {
      this.redoStack.push(entry);
      if (this.redoStack.length > 300) this.redoStack.shift();
    }

    // 重做: puts back the last change that 復原 took back, and makes it undoable again.
    redo() {
      if (this.previewMode || this.isReadOnly()) return false;
      const entry = this.redoStack.pop();
      if (!entry) return false;
      this.clearSelection(false);
      const action = entry.action;
      if (action.type === "stroke") {
        this.strokes.push(action.stroke);
      } else if (action.type === "erase") {
        const gone = new Set(action.items.map((item) => item.stroke));
        this.strokes = this.strokes.filter((s) => !gone.has(s));
      } else if (action.type === "clear" || action.type === "replaceAll") {
        this.strokes = deepCloneStrokes(entry.nextStrokes || []);
      } else if (action.type === "expand") {
        this.padHeight = action.nextHeight;
        if (this.padEl) this.padEl.style.height = `${this.padHeight}px`;
        this.syncCanvasSize();
      }
      this.undoStack.push(action);
      this.lastRedone = action;
      this.redrawAll();
      this.scheduleUndoCommit();
      return true;
    }

    // One area only; 清除 goes through clearScope and clearTogether below.
    clearOwnInk() {
      if (this.previewMode || this.isReadOnly()) return false;
      if (this.strokes.length === 0) return false;
      if (this.undoCommitTimer) {
        clearTimeout(this.undoCommitTimer);
        this.undoCommitTimer = null;
      }
      this.clearSelection(false);
      this.pushUndo({ type: "clear", prevStrokes: deepCloneStrokes(this.strokes) });
      this.strokes = [];
      this.redrawAll();
      this.onChange(this);
      return true;
    }

    drawStrokeList(ctx, list, w, isDark, selectedSet) {
      if (!Array.isArray(list) || list.length === 0) return;
      for (let idx = 0; idx < list.length; idx++) {
        const raw = list[idx];
        if (!raw || !raw.pts || raw.pts.length === 0) continue;
        // A stroke still being written (here or live from another device) keeps every
        // raw pen point, and the tiny back-and-forth between them made it look thicker
        // than the same stroke once the pen lifts and its points are thinned. Draw it
        // with the same thinned points it will be saved with, so it looks the same.
        const s = (raw === this.currentStroke || raw === this.remoteLiveStroke) && raw.pts.length > 2
          ? { ...raw, pts: compressPoints(raw.pts, this.logicalWidth) }
          : raw;
        ctx.save();
        ctx.lineCap = "round";
        ctx.lineJoin = "round";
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
        if (selectedSet && selectedSet.has(idx)) {
          ctx.shadowColor = "rgba(37, 99, 235, 0.35)";
          ctx.shadowBlur = 4;
        }

        ctx.beginPath();
        const x0 = s.pts[0].nx * w;
        const y0 = s.pts[0].y;
        if (s.pts.length === 1) {
          ctx.fillStyle = color;
          ctx.arc(x0, y0, s.width / 2, 0, Math.PI * 2);
          ctx.fill();
        } else {
          traceStrokePath(ctx, s.pts, w);
          ctx.stroke();
        }
        ctx.restore();
      }
    }

    // Far off screen: give the canvas pixels back. Never while the pen, eraser, lasso
    // or laser is busy on this stage.
    releaseOffscreen() {
      if (this.offscreenReleased || !this.canvas) return;
      if (this.activePointerId != null || this.currentStroke || this.lassoDrag || this.lassoPath || this.laserActive) return;
      this.offscreenReleased = true;
      this.canvas.width = 0;
      this.canvas.height = 0;
    }

    restoreOffscreen() {
      if (!this.offscreenReleased) return;
      this.offscreenReleased = false;
      this.syncCanvasSize();
    }

    // Can this canvas still draw? iPad Safari stops giving pixels once all canvases
    // together pass its memory limit: getContext comes back null, or drawing silently
    // does nothing. Paint one pixel in the corner margin and read it back.
    probeCanvas() {
      try {
        if (!this.ctx) this.ctx = this.canvas.getContext("2d");
        const ctx = this.ctx;
        if (!ctx) return false;
        if (typeof ctx.isContextLost === "function" && ctx.isContextLost()) return false;
        ctx.save();
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.globalAlpha = 1;
        ctx.globalCompositeOperation = "source-over";
        ctx.fillStyle = "#000";
        ctx.fillRect(0, 0, 1, 1);
        const a = ctx.getImageData(0, 0, 1, 1).data[3];
        ctx.clearRect(0, 0, 1, 1);
        ctx.restore();
        return a > 0;
      } catch (_) {
        return false;
      }
    }

    // One notice per question card, on its writing area, however many areas broke.
    brokenNoticeHost() {
      const card = this.stageEl?.closest?.(".q-card") || null;
      const host = (card && card.querySelector(".q-stage")) || this.stageEl;
      return { card, host };
    }

    markInkBroken() {
      const wasBroken = this.inkBroken;
      this.inkBroken = true;
      QuestionInkController._broken.add(this);
      // A canvas that cannot draw should not hold memory either; the retry sizes it again.
      try {
        if (this.canvas && (this.canvas.width || this.canvas.height)) {
          this.canvas.width = 0;
          this.canvas.height = 0;
        }
      } catch (_) {}
      this.stageEl?.classList.add("ink-broken");
      const { card, host } = this.brokenNoticeHost();
      if (host && !host.querySelector(".ink-broken-retry")) {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "ink-load-retry ink-broken-retry";
        btn.textContent = "筆跡暫時顯示不出來（筆跡都還在）・點此重試";
        btn.addEventListener("pointerdown", (e) => e.stopPropagation());
        btn.addEventListener("click", (e) => {
          e.stopPropagation();
          QuestionInkController.retryBrokenIn(card || host);
        });
        host.appendChild(btn);
      }
      if (!wasBroken) {
        try {
          window.dispatchEvent(new CustomEvent("ink-canvas-broken", { detail: { key: this.key } }));
        } catch (_) {}
      }
    }

    clearInkBroken() {
      this.inkBroken = false;
      QuestionInkController._broken.delete(this);
      this.stageEl?.classList.remove("ink-broken");
      const { card, host } = this.brokenNoticeHost();
      const scope = card || host;
      if (!scope) return;
      for (const c of QuestionInkController._broken) {
        if (c.stageEl && scope.contains(c.stageEl)) return; // another area here is still blank
      }
      scope.querySelectorAll(".ink-broken-retry").forEach((el) => el.remove());
    }

    // Free the canvases far from the screen first, then size and redraw this one.
    retryBrokenInk() {
      try {
        this.canvas.width = 0;
        this.canvas.height = 0;
      } catch (_) {}
      this.offscreenReleased = false;
      this.syncCanvasSize();
    }

    redrawAll() {
      if (this.offscreenReleased) return;
      if (!this.ctx && !this.probeCanvas()) {
        this.markInkBroken();
        return;
      }
      // Drawing on a starved canvas fails silently, so only a fresh probe may lift the notice.
      // A size pass that stopped early never set the scale, so redo it before drawing.
      if (this.inkBroken) {
        if (!this.probeCanvas()) return;
        this.clearInkBroken();
        this.syncCanvasSize();
        return;
      }
      try {
        this.redrawAllInner();
      } catch (err) {
        console.warn("ink redraw failed", this.key, err);
        this.markInkBroken();
      }
    }

    redrawAllInner() {
      const ctx = this.ctx;
      const dpr = this.dpr || 1;
      const w = this.logicalWidth || 1;
      // Origin at the area's top-left; the canvas reaches INK_BLEED past each edge.
      ctx.setTransform(dpr, 0, 0, dpr, INK_BLEED_X * dpr, INK_BLEED_Y * dpr);
      ctx.clearRect(-INK_BLEED_X, -INK_BLEED_Y, w + INK_BLEED_X * 2, (this.logicalHeight || 1) + INK_BLEED_Y * 2);

      const isDark = document.documentElement.getAttribute("data-theme") === "dark";
      const selectedSet = new Set(this.selectedIndices);

      // Layer 1: Read-only background strokes (e.g., student ink while teacher annotates on top)
      if (this.bgVisible) {
        if (this.bgStrokes.length > 0) {
          this.drawStrokeList(ctx, this.bgStrokes, w, isDark, null);
        }
        if (this.remoteLiveStroke && this.remoteLiveLayer === "bg") {
          this.drawStrokeList(ctx, [this.remoteLiveStroke], w, isDark, null);
        }
      }

      // Layer 2: Active user's editable strokes
      this.drawStrokeList(ctx, this.strokes, w, isDark, selectedSet);

      // Layer 3: Read-only top overlay strokes (e.g., teacher red-pen ink viewed by student)
      if (this.overlayVisible) {
        if (this.overlayStrokes.length > 0) {
          this.drawStrokeList(ctx, this.overlayStrokes, w, isDark, null);
        }
        if (this.remoteLiveStroke && this.remoteLiveLayer === "overlay") {
          this.drawStrokeList(ctx, [this.remoteLiveStroke], w, isDark, null);
        }
      }

      // Draw active freehand Lasso loop (or the part of one drawn from another area)
      const loop = this.lassoPath || this.lassoGhost;
      if (loop && loop.length >= 2) {
        ctx.save();
        ctx.beginPath();
        ctx.moveTo(loop[0].x, loop[0].y);
        for (let i = 1; i < loop.length; i++) {
          ctx.lineTo(loop[i].x, loop[i].y);
        }
        ctx.closePath();
        ctx.fillStyle = "rgba(37, 99, 235, 0.08)";
        ctx.fill();
        ctx.strokeStyle = "#2563eb";
        ctx.lineWidth = 1.6;
        ctx.setLineDash([6, 4]);
        ctx.stroke();
        ctx.restore();
      }

      // Draw dashed Selection Bounding Box around lasso-selected strokes
      if (this.selectionBox && this.selectedIndices.length > 0) {
        const b = this.selectionBox;
        ctx.save();
        ctx.fillStyle = "rgba(37, 99, 235, 0.05)";
        ctx.fillRect(b.minX, b.minY, b.maxX - b.minX, b.maxY - b.minY);
        ctx.strokeStyle = "#2563eb";
        ctx.lineWidth = 1.5;
        ctx.setLineDash([6, 4]);
        ctx.strokeRect(b.minX, b.minY, b.maxX - b.minX, b.maxY - b.minY);
        ctx.restore();
      }
    }

    destroy() {
      if (this._remoteLiveTimer) {
        clearTimeout(this._remoteLiveTimer);
        this._remoteLiveTimer = 0;
      }
      if (this.stageKey && QuestionInkController.stageRegistry.get(this.stageKey) === this) {
        QuestionInkController.stageRegistry.delete(this.stageKey);
      }
      if (this.laserActive) {
        this.laserActive = false;
        LaserOverlay.clear();
      }
      this.flushPendingUndoCommit();
      QuestionInkController.unwatchOffscreen(this);
      if (this.resizeObserver) this.resizeObserver.disconnect();
      if (this.eraserCursorEl?.parentNode) this.eraserCursorEl.parentNode.removeChild(this.eraserCursorEl);
      if (this.lassoMenuEl?.parentNode) this.lassoMenuEl.parentNode.removeChild(this.lassoMenuEl);
      if (this.inkBroken) this.clearInkBroken();
      // iPad Safari keeps a canvas's pixels until the element itself is collected, and
      // counts them against a small total; past it new canvases come up blank. Give the
      // memory back now (every caller re-renders with fresh canvases after destroy).
      if (this.canvas) {
        try {
          this.canvas.width = 0;
          this.canvas.height = 0;
        } catch (_) {}
      }
    }
  }

  QuestionInkController.stageRegistry = new Map();

  // ------------------------------------------------------------------------
  // Long papers: stages far above or below the screen give their canvas pixels back
  // (iPad Safari blanks new canvases once all canvases together pass its memory limit)
  // and redraw from their strokes when they come near the screen again.
  // ------------------------------------------------------------------------
  QuestionInkController._offscreenObserver = null;
  QuestionInkController._offscreenByEl = new Map();
  QuestionInkController.watchOffscreen = function (ctrl) {
    if (!ctrl?.stageEl || typeof IntersectionObserver !== "function") return;
    if (!QuestionInkController._offscreenObserver) {
      QuestionInkController._offscreenObserver = new IntersectionObserver((entries) => {
        // Free the areas that left first, so a big jump never asks for new pixels
        // while the old ones are still held.
        // Then hand pixels out nearest the middle of the screen first, so if memory runs
        // short it is a card further away that goes blank, not the one being read.
        const mid = (window.innerHeight || 800) / 2;
        const dist = (e) => {
          const r = e.boundingClientRect;
          return r ? Math.abs((r.top + r.bottom) / 2 - mid) : 0;
        };
        const ordered = [...entries].sort((a, b) =>
          (Number(a.isIntersecting) - Number(b.isIntersecting)) || (dist(a) - dist(b)));
        let freed = 0;
        for (const entry of ordered) {
          const c = QuestionInkController._offscreenByEl.get(entry.target);
          if (!c) continue;
          QuestionInkController._pressureReleased.delete(c);
          if (entry.isIntersecting) c.restoreOffscreen();
          else {
            const held = !c.offscreenReleased;
            c.releaseOffscreen();
            if (held && c.offscreenReleased) freed += 1;
          }
        }
        // Pixels just came free: areas near the screen that went blank earlier try again.
        if (freed) QuestionInkController.retryBrokenNearScreen();
      }, { root: null, rootMargin: "150% 0px 150% 0px", threshold: 0 });
    }
    QuestionInkController._offscreenByEl.set(ctrl.stageEl, ctrl);
    QuestionInkController._offscreenObserver.observe(ctrl.stageEl);
  };
  // Before a retry: let every watched stage that is not near the screen give its pixels back.
  QuestionInkController.releaseAllOffscreenNow = function () {
    const vh = window.innerHeight || 800;
    for (const [el, c] of QuestionInkController._offscreenByEl) {
      try {
        const r = el.getBoundingClientRect();
        const near = r.height > 0 && r.bottom > -vh * 1.5 && r.top < vh * 2.5;
        if (!near) c.releaseOffscreen();
      } catch (_) {}
    }
  };
  // Stages a retry emptied although they were near the screen. They come back as soon
  // as they scroll into view (the observer above only fires when they go far away).
  QuestionInkController._pressureReleased = new Set();
  QuestionInkController._pressureScrollBound = false;
  QuestionInkController.restorePressureReleasedInView = function () {
    const vh = window.innerHeight || 800;
    for (const c of [...QuestionInkController._pressureReleased]) {
      if (!c.stageEl || !c.stageEl.isConnected) {
        QuestionInkController._pressureReleased.delete(c);
        continue;
      }
      const r = c.stageEl.getBoundingClientRect();
      if (r.bottom > -vh * 0.5 && r.top < vh * 1.5) {
        QuestionInkController._pressureReleased.delete(c);
        c.restoreOffscreen();
      }
    }
  };
  QuestionInkController.bindPressureScroll = function () {
    if (QuestionInkController._pressureScrollBound) return;
    QuestionInkController._pressureScrollBound = true;
    let queued = false;
    const onScroll = () => {
      if (queued || !QuestionInkController._pressureReleased.size) return;
      queued = true;
      requestAnimationFrame(() => {
        queued = false;
        QuestionInkController.restorePressureReleasedInView();
      });
    };
    window.addEventListener("scroll", onScroll, { passive: true, capture: true });
  };
  // Still short of memory: empty every other stage that is not on the screen right now.
  QuestionInkController.releaseOutsideViewNow = function (scope) {
    const vh = window.innerHeight || 800;
    for (const [el, c] of QuestionInkController._offscreenByEl) {
      if (scope?.contains(el) || c.offscreenReleased) continue;
      try {
        const r = el.getBoundingClientRect();
        if (r.bottom > 0 && r.top < vh) continue;
        c.releaseOffscreen();
        if (c.offscreenReleased) QuestionInkController._pressureReleased.add(c);
      } catch (_) {}
    }
    if (QuestionInkController._pressureReleased.size) QuestionInkController.bindPressureScroll();
  };
  QuestionInkController._broken = new Set();
  // Quietly retry blank areas near the screen, nearest the middle first.
  QuestionInkController.retryBrokenNearScreen = function () {
    if (!QuestionInkController._broken.size) return;
    const vh = window.innerHeight || 800;
    const mid = vh / 2;
    const near = [];
    for (const c of QuestionInkController._broken) {
      if (!c.stageEl || !c.stageEl.isConnected || c.offscreenReleased) continue;
      const r = c.stageEl.getBoundingClientRect();
      if (r.height > 0 && r.bottom > -vh * 1.5 && r.top < vh * 2.5) {
        near.push([Math.abs((r.top + r.bottom) / 2 - mid), c]);
      }
    }
    near.sort((a, b) => a[0] - b[0]);
    for (const [, c] of near) {
      c.retryBrokenInk();
      if (c.inkBroken) break; // still short of memory; the rest would fail too
    }
  };
  QuestionInkController.retryBrokenIn = function (scope) {
    const brokenHere = () => [...QuestionInkController._broken].filter((c) => c.stageEl && scope?.contains(c.stageEl));
    const tryAll = () => {
      for (const c of brokenHere()) c.retryBrokenInk();
      return brokenHere().length;
    };
    const before = brokenHere().length;
    if (!before) return;
    QuestionInkController.releaseAllOffscreenNow();
    let still = tryAll();
    if (still) {
      QuestionInkController.releaseOutsideViewNow(scope);
      still = tryAll();
    }
    if (!still && typeof window.__APP_TOAST__ === "function") window.__APP_TOAST__("筆跡已重新顯示");
  };
  QuestionInkController.unwatchOffscreen = function (ctrl) {
    QuestionInkController._pressureReleased.delete(ctrl);
    if (!ctrl?.stageEl || QuestionInkController._offscreenByEl.get(ctrl.stageEl) !== ctrl) return;
    QuestionInkController._offscreenByEl.delete(ctrl.stageEl);
    try { QuestionInkController._offscreenObserver?.unobserve(ctrl.stageEl); } catch (_) {}
  };

  // One pen touch, from pointerdown to pointerup, even when it moves across areas.
  QuestionInkController._gestureSeq = 0;
  QuestionInkController._gestureOpen = null;
  QuestionInkController._lastPushGesture = null;
  QuestionInkController.beginGesture = function () {
    QuestionInkController._gestureSeq += 1;
    QuestionInkController._gestureOpen = QuestionInkController._gestureSeq;
  };
  QuestionInkController.endGesture = function () {
    QuestionInkController._gestureOpen = null;
    QuestionInkController.stopAutoScroll();
  };

  // ------------------------------------------------------------------------
  // Auto-scroll: holding the pen (stroke, eraser or lasso) near the top or bottom of the
  // screen for a moment scrolls the page, and the stroke keeps following the pen.
  // ------------------------------------------------------------------------
  const AUTO_SCROLL_ZONE = 56; // px from the visible edge
  const AUTO_SCROLL_DWELL_MS = 200; // so writing the last visible line doesn't scroll at once
  const AUTO_SCROLL_MIN = 2; // px per frame
  const AUTO_SCROLL_MAX = 14;
  const autoScroll = { pid: null, x: 0, y: 0, pointerType: "pen", since: 0, raf: 0, last: 0 };

  function visibleEdges() {
    const vv = window.visualViewport;
    let top = vv ? vv.offsetTop : 0;
    const bottom = vv ? vv.offsetTop + vv.height : window.innerHeight;
    // The sticky title bar and pen toolbar cover the top of the page.
    document.querySelectorAll(".topbar, .pencil-bar-wrap").forEach((el) => {
      const r = el.getBoundingClientRect();
      if (r.height > 0 && r.top <= top + 160 && r.bottom > top) top = Math.max(top, r.bottom);
    });
    return { top, bottom };
  }

  function autoScrollDir(y) {
    const { top, bottom } = visibleEdges();
    if (y > bottom - AUTO_SCROLL_ZONE) return Math.min(1, (y - (bottom - AUTO_SCROLL_ZONE)) / AUTO_SCROLL_ZONE);
    if (y < top + AUTO_SCROLL_ZONE) return -Math.min(1, ((top + AUTO_SCROLL_ZONE) - y) / AUTO_SCROLL_ZONE);
    return 0;
  }

  function autoScrollOwner() {
    for (const c of QuestionInkController.stageRegistry.values()) {
      if (c.activePointerId === autoScroll.pid && (c.currentStroke || c.lassoPath || c.lassoDrag)) return c;
    }
    return null;
  }

  function autoScrollTick(ts) {
    autoScroll.raf = 0;
    if (autoScroll.pid === null) return;
    const owner = autoScrollOwner();
    const dir = autoScrollDir(autoScroll.y);
    if (!owner || !dir) {
      autoScroll.since = 0;
      return;
    }
    if (performance.now() - autoScroll.since >= AUTO_SCROLL_DWELL_MS) {
      const dt = autoScroll.last ? Math.min(48, ts - autoScroll.last) : 16;
      const speed = (AUTO_SCROLL_MIN + (AUTO_SCROLL_MAX - AUTO_SCROLL_MIN) * Math.abs(dir)) * (dt / 16);
      const before = window.scrollY;
      window.scrollBy(0, Math.sign(dir) * speed);
      if (window.scrollY !== before) {
        // The page moved under a pen that stayed put: continue the stroke there.
        owner.handlePointerMove({
          clientX: autoScroll.x,
          clientY: autoScroll.y,
          pointerId: autoScroll.pid,
          pointerType: autoScroll.pointerType,
          synthetic: true,
          preventDefault() {}
        });
      }
    }
    autoScroll.last = ts;
    autoScroll.raf = requestAnimationFrame(autoScrollTick);
  }

  QuestionInkController.noteAutoScroll = function (e) {
    autoScroll.pid = e.pointerId;
    autoScroll.x = e.clientX;
    autoScroll.y = e.clientY;
    autoScroll.pointerType = e.pointerType || "pen";
    if (!autoScrollDir(e.clientY)) {
      autoScroll.since = 0;
      return;
    }
    if (!autoScroll.since) autoScroll.since = performance.now();
    if (!autoScroll.raf) {
      autoScroll.last = 0;
      autoScroll.raf = requestAnimationFrame(autoScrollTick);
    }
  };

  QuestionInkController.stopAutoScroll = function () {
    autoScroll.pid = null;
    autoScroll.since = 0;
    if (autoScroll.raf) cancelAnimationFrame(autoScroll.raf);
    autoScroll.raf = 0;
  };
  // Areas that share the current lasso selection (empty when it is in one area only).
  QuestionInkController.lassoGroup = [];
  QuestionInkController.clearLassoGroup = function () {
    const g = QuestionInkController.lassoGroup;
    QuestionInkController.lassoGroup = [];
    for (const m of g) m.clearSelection(true, true);
  };
  // One menu for the whole selection, on the given area; the others hide theirs.
  QuestionInkController.showLassoMenu = function (primary) {
    if (!primary) return;
    for (const m of primary.lassoMembers()) {
      if (m !== primary) m.lassoMenuEl.classList.add("hidden");
    }
    primary.positionLassoMenu();
  };
  // Pen state for palm rejection (also read by the zoom/pan controller).
  // After the pen lifts, touches stay "the writing hand" this long (Allen's trial, Dec 23: 0.05 s).
  const PALM_GRACE_MS = 50;
  QuestionInkController._penDown = false;
  QuestionInkController._penUpAt = 0;
  // If the pen's lift is never seen (the area it wrote in was redrawn mid-stroke),
  // "pen down" must not stay on and turn every finger into a palm: a pen that sends
  // nothing for this long has left the screen.
  const PEN_SILENT_MS = 2500;
  QuestionInkController._penLastAt = 0;
  QuestionInkController.notePenDown = function () {
    QuestionInkController._penDown = true;
    QuestionInkController._penLastAt = Date.now();
    try { window.dispatchEvent(new CustomEvent("qb-pen-down")); } catch (_) {}
  };
  QuestionInkController.notePenUp = function () {
    QuestionInkController._penDown = false;
    QuestionInkController._penUpAt = Date.now();
  };
  QuestionInkController.penBusy = function () {
    if (QuestionInkController._penDown && Date.now() - QuestionInkController._penLastAt > PEN_SILENT_MS) {
      QuestionInkController._penDown = false;
      QuestionInkController._penUpAt = QuestionInkController._penLastAt;
      try { window.QBPalmGuard?.log("pen-stuck"); } catch (_) {}
    }
    return QuestionInkController._penDown || Date.now() - QuestionInkController._penUpAt < PALM_GRACE_MS;
  };
  // Watch the pen on the whole page, so its lift counts wherever it lands.
  if (typeof window !== "undefined" && window.addEventListener) {
    const onPenAny = (e) => {
      if (e.pointerType !== "pen") return;
      if (e.type === "pointerup" || e.type === "pointercancel") {
        if (QuestionInkController._penDown) QuestionInkController.notePenUp();
      } else if (QuestionInkController._penDown) {
        QuestionInkController._penLastAt = Date.now();
      }
    };
    ["pointermove", "pointerup", "pointercancel"].forEach((t) =>
      window.addEventListener(t, onPenAny, { capture: true, passive: true }));
  }

  QuestionInkController.newGroupId = function () {
    return Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  };

  // Shared 復原 for the practice card and the exam paper. A stroke (or an eraser swipe)
  // that crossed areas is saved as one piece per area; undo them together.
  // With redoHistory, each 復原 step is kept there (the areas it touched, in undo order)
  // so 重做 can put it back.
  QuestionInkController.undoFromHistory = function (history, redoHistory) {
    while (history.length > 0) {
      const ctrl = history.pop();
      if (!ctrl || !ctrl.undo()) continue;
      const group = [ctrl];
      let last = ctrl;
      let guard = 0;
      while (last.lastUndone?.joinPrev && history.length > 0 && guard++ < 50) {
        const prev = history.pop();
        if (!prev || !prev.undo()) break;
        group.push(prev);
        last = prev;
      }
      if (redoHistory) {
        redoHistory.push(group);
        if (redoHistory.length > 300) redoHistory.shift();
      }
      return last;
    }
    return null;
  };

  // Shared 重做: redoes the newest 復原 step (all the areas it touched) and puts those
  // areas back on the undo history in their first order.
  QuestionInkController.redoFromHistory = function (redoHistory, history) {
    while (redoHistory.length > 0) {
      const group = redoHistory.pop() || [];
      let last = null;
      for (let i = group.length - 1; i >= 0; i--) {
        const ctrl = group[i];
        if (!ctrl || !ctrl.redo()) continue;
        history.push(ctrl);
        last = ctrl;
      }
      if (last) return last;
    }
    return null;
  };

  // 清除, shared by practice and the exam paper: what one press takes.
  // The question goes with everything written around it: its options, the writing area, the
  // 基礎觀念 and 解題思路 panels and the bar with their buttons (Allen, Dec 29: a press used to
  // take one area only and left the 基礎觀念 notes behind). Notes on 詳解 stay, and are cleared
  // on their own: when they were written on last, or when nothing else is left on the question.
  // areas = { ink, bar, concept, hint, sol }. Returns { parts, sol } or null (nothing to clear).
  QuestionInkController.clearScope = function (areas, active) {
    const inked = (list) => list.filter((c) => c && c.strokes.length > 0);
    const card = inked([areas.ink, areas.ink?.optPeer, areas.bar, areas.concept, areas.hint]);
    const sol = inked([areas.sol]);
    const takeSol = sol.length > 0 && (active === areas.sol || !card.length);
    const parts = takeSol ? sol : card;
    if (!parts.length || parts.some((c) => c.previewMode || c.isReadOnly())) return null;
    return { parts, sol: takeSol };
  };

  // The question 清除 asks. panels: the card shows 基礎觀念, 解題思路 and 詳解 (not while an exam is on).
  QuestionInkController.clearText = function ({ name, sol, marking, panels = true }) {
    const what = marking ? "紅筆批改" : "筆跡";
    return {
      title: sol ? `清除${name}詳解的${what}？` : `清除${name}的${what}？`,
      message: [
        sol ? "只清詳解這一區，其他地方的不受影響。"
          : panels ? "題目、選項、作答區、基礎觀念和解題思路上的會一起清掉，詳解的不受影響。" : "",
        marking ? "學員原本的筆跡也不受影響。" : "",
        "清除後可以按「復原」拿回來。"
      ].join("")
    };
  };

  // Clears several areas as one step of 復原.
  QuestionInkController.clearTogether = function (parts) {
    QuestionInkController.beginGesture();
    try { for (const c of parts) c.clearOwnInk(); }
    finally { QuestionInkController.endGesture(); }
  };

  // A new pen change makes every waiting 重做 step stale.
  QuestionInkController.dropRedo = function (redoHistory) {
    for (const group of redoHistory) for (const ctrl of group || []) if (ctrl) ctrl.redoStack = [];
    redoHistory.length = 0;
  };

  QuestionInkController.handleRemoteLaser = function (payload) {
    if (!payload || !payload.action) return;
    if (payload.action === "clear") {
      LaserOverlay.remoteClear();
      return;
    }
    if (payload.action === "end") {
      LaserOverlay.remoteEnd();
      return;
    }
    const ctrl = payload.stageKey ? QuestionInkController.stageRegistry.get(payload.stageKey) : null;
    if (!ctrl) return;
    const pts = Array.isArray(payload.pts) ? payload.pts : (payload.pt ? [payload.pt] : []);
    if (!pts.length) return;
    for (let i = 0; i < pts.length; i++) {
      const vp = ctrl.anchorToViewport(pts[i].nx, pts[i].y);
      if (!vp) continue;
      if (payload.action === "start" && i === 0) {
        LaserOverlay.remoteStart(vp.x, vp.y, payload.mode || "trail", payload.color || "#ef4444");
      } else {
        LaserOverlay.remoteMove(vp.x, vp.y);
      }
    }
  };

  QuestionInkController.clearRemoteLaser = function () {
    LaserOverlay.remoteClear();
  };

  QuestionInkController.applyRemoteLiveStroke = function (stageKey, stroke, layer = "overlay") {
    const ctrl = stageKey ? QuestionInkController.stageRegistry.get(stageKey) : null;
    if (!ctrl) return false;
    ctrl.setRemoteLiveStroke(stroke, layer);
    return true;
  };

  QuestionInkController.splitLayers = function (allStrokes) {
    const list = Array.isArray(allStrokes) ? allStrokes : [];
    const qStrokes = [];
    const solStrokes = [];
    const assistBarStrokes = [];
    const conceptStrokes = [];
    const hintStrokes = [];
    for (const s of list) {
      if (!s) continue;
      if (s.layer === "sol") solStrokes.push(s);
      else if (s.layer === "assist_bar") assistBarStrokes.push(s);
      else if (s.layer === "concept") conceptStrokes.push(s);
      else if (s.layer === "hint") hintStrokes.push(s);
      else qStrokes.push(s);
    }
    return { qStrokes, solStrokes, assistBarStrokes, conceptStrokes, hintStrokes };
  };

  QuestionInkController.mergeLayers = function (qStrokes, solStrokes, extraLayers) {
    const out = [];
    for (const s of qStrokes || []) {
      if (!s) continue;
      const { layer, ...clean } = s;
      out.push(clean);
    }
    const pushLayer = (list, layerName) => {
      for (const s of list || []) {
        if (!s) continue;
        out.push({ ...s, layer: layerName });
      }
    };
    pushLayer(solStrokes, "sol");
    if (extraLayers && typeof extraLayers === "object") {
      pushLayer(extraLayers.assist_bar, "assist_bar");
      pushLayer(extraLayers.concept, "concept");
      pushLayer(extraLayers.hint, "hint");
    }
    return out;
  };

  QuestionInkController.hasClipboard = function () {
    return Boolean(window.__INK_CLIPBOARD__ && window.__INK_CLIPBOARD__.strokes?.length > 0);
  };

  window.QuestionInkController = QuestionInkController;
})();
