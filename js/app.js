/**
 * Main Application Controller (v4)
 * - 4-Layer Student Flow: Login -> Subject Hub -> Chapter Hub -> 2D Matrix / Filtered Playlist Workspace
 * - Unified Mistake Notebook & Multi-Tag Filter Explorer (with optional Practice Timer)
 * - Dual Independent Collapsible Accordions (基礎觀念 / 解題思路) + 7-Block Qualified Solution Renderer
 * - Revision History Timeline + Clean-Canvas Retry + Star Bookmark State Machine (with 3s Undo Toast)
 * - Silent Active Time Telemetry (solve_seconds / review_seconds) + Style B Light/Dark Mode
 */
(function () {
  const F = window.ChemFormat;
  const SK = window.SubjectKind;
  const THEME_KEY = "quiz_bank_theme_v4";

  const SUN_SVG = `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="4"></circle><path d="M12 2v2"></path><path d="M12 20v2"></path><path d="m4.93 4.93 1.41 1.41"></path><path d="m17.66 17.66 1.41 1.41"></path><path d="M2 12h2"></path><path d="M20 12h2"></path><path d="m6.34 17.66-1.41 1.41"></path><path d="m19.07 4.93-1.41 1.41"></path></svg>`;
  const MOON_SVG = `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z"></path></svg>`;
  const STAR_OUTLINE = `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"></polygon></svg>`;
  const STAR_FILLED = `<svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"></polygon></svg>`;
  const PAST_ICON = `<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 3v5h5"></path><path d="M3.05 13A9 9 0 1 0 6 5.3L3 8"></path><path d="M12 7v5l4 2"></path></svg>`;

  const state = {
    view: "login", // login | subjects | chapters | filter | workspace | admin
    currentSubjectId: null,
    subjectKind: "", // 科目 list: the kind chosen above it ("" = 全部)
    currentChapterId: null,
    attempts: {}, // question_id -> attempt metadata (+ loaded strokes when opened)

    // Filter Explorer state
    filterOriginView: "subjects",
    filterScopeSubjectId: null,
    filterIsMistakes: false,
    filter: {
      chapters: new Set(),
      categories: new Set(),
      formats: new Set(),
      tags: new Set(),
      statuses: new Set()
    },

    // Workspace state
    wsMode: "chapter", // "chapter" | "playlist"
    wsReturnView: "chapters",
    rowIndex: 0,
    variantIndex: 0,
    playlistAll: [],        // the whole 練習清單; the page holds one part of it (PLAYLIST_PART)
    playlistFrom: 0,        // where that part starts
    playlistQuestions: [],  // the part on the page
    playlistIndex: 0,       // place within the part
    playlistArchive: new Set(), // qids whose last attempt is put away when their part opens
    activeRevisionByQid: new Map(), // qid -> revision index | null (null = live attempt)

    zoom: 1,
    tool: {
      mode: "pen",
      eraserMode: "stroke",
      laserMode: "trail",
      // 設定頁的預設畫筆（js/settings.js）；沒有設定就是墨黑、中
      color: window.AppSettings?.get("penColor") || "#18181b",
      width: window.AppSettings?.get("penWidth") || 2.4,
      fingerDraw: false
    },
    inkControllers: new Map(),
    solInkControllers: new Map(),
    assistInkControllers: new Map(), // qid -> { bar, concept, hint }
    undoHistory: [],
    redoHistory: [],
    activeInk: null
  };

  function forEachInkController(fn) {
    state.inkControllers.forEach((c) => {
      if (!c) return;
      fn(c);
      if (c.optPeer) fn(c.optPeer);
    });
    state.solInkControllers.forEach((c) => c && fn(c));
    state.assistInkControllers.forEach((group) => {
      if (!group) return;
      if (group.bar) fn(group.bar);
      if (group.concept) fn(group.concept);
      if (group.hint) fn(group.hint);
    });
    lessonPage?.areas().forEach(fn);
  }

  let sync = null;
  let admin = null;
  let mockExam = null;
  let profilePage = null;
  let vocabPage = null;
  let lessonPage = null;
  let timeTracker = null;
  let practiceClock = null;
  let cardZoomPan = null;
  let toastTimer = null;
  let toastUndoAction = null;
  let feedbackTimer = null;
  let docLazyObserver = null;
  let hydratedQids = new Set();
  // Cards whose saved ink hasn't loaded yet (or failed to load). Writing is blocked
  // on them, so a new stroke can never be saved over ink that isn't on screen.
  const inkNotReadyQids = new Set();
  // qId -> function that resends this device's current ink for that question to the
  // live-classroom peer. Only questions drawn on in this view are listed; the rest
  // are already saved and the peer loads them from the database.
  const realtimeResenders = new Map();
  let hydrateRenderSeq = 0;
  let loadingCount = 0;

  // --------------------------------------------------------------------------
  // Loading Indicators (Boot Overlay + Top Indeterminate Bar)
  // --------------------------------------------------------------------------
  function setAppLoader(visible, text) {
    const el = document.getElementById("appLoader");
    const txt = document.getElementById("appLoaderText");
    if (txt && text) txt.textContent = text;
    if (el) el.classList.toggle("active", !!visible);
  }

  function setTopLoading(active) {
    loadingCount = Math.max(0, loadingCount + (active ? 1 : -1));
    document.getElementById("topLoadingBar")?.classList.toggle("active", loadingCount > 0);
  }

  // --------------------------------------------------------------------------
  // Answer Feedback Animation (Celebratory Falling Ribbons & Confetti + Pill)
  // --------------------------------------------------------------------------
  let confettiRafId = 0;
  let confettiCanvasEl = null;

  function launchConfettiRibbons() {
    if (window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    if (confettiRafId) {
      cancelAnimationFrame(confettiRafId);
      confettiRafId = 0;
    }
    if (confettiCanvasEl?.parentNode) {
      confettiCanvasEl.width = 0;
      confettiCanvasEl.height = 0;
      confettiCanvasEl.parentNode.removeChild(confettiCanvasEl);
      confettiCanvasEl = null;
    }

    const vw = window.innerWidth || 1024;
    const vh = window.innerHeight || 768;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);

    const canvas = document.createElement("canvas");
    canvas.id = "confettiOverlayCanvas";
    canvas.setAttribute("aria-hidden", "true");
    canvas.style.cssText = "position:fixed;inset:0;width:100vw;height:100vh;pointer-events:none;z-index:999;";
    canvas.width = Math.round(vw * dpr);
    canvas.height = Math.round(vh * dpr);
    document.body.appendChild(canvas);
    confettiCanvasEl = canvas;

    const ctx = canvas.getContext("2d");
    const colors = ["#10b981", "#3b82f6", "#f59e0b", "#f43f5e", "#8b5cf6", "#14b8a6", "#fbbf24"];
    const particles = [];

    const spawnRibbon = (x, y, vx, vy, isLongRibbon) => {
      particles.push({
        x,
        y,
        vx,
        vy,
        w: isLongRibbon ? (6 + Math.random() * 4) : (7 + Math.random() * 5),
        h: isLongRibbon ? (18 + Math.random() * 14) : (7 + Math.random() * 6),
        isRibbon: isLongRibbon,
        color: colors[Math.floor(Math.random() * colors.length)],
        rot: Math.random() * Math.PI * 2,
        rotSpeed: (Math.random() - 0.5) * 0.16,
        tilt: Math.random() * Math.PI * 2,
        tiltSpeed: 0.08 + Math.random() * 0.12,
        swayPhase: Math.random() * Math.PI * 2,
        swayAmp: 0.7 + Math.random() * 1.4,
        gravity: isLongRibbon ? (0.11 + Math.random() * 0.06) : (0.14 + Math.random() * 0.08),
        drag: 0.985
      });
    };

    // Dual celebratory bursts from upper-left & upper-right
    for (let i = 0; i < 24; i++) {
      const fromLeft = i % 2 === 0;
      const ox = fromLeft ? vw * 0.16 : vw * 0.84;
      const oy = vh * 0.24;
      const angle = fromLeft
        ? (-Math.PI * 0.36 + (Math.random() - 0.5) * 0.7)
        : (-Math.PI * 0.64 + (Math.random() - 0.5) * 0.7);
      const speed = 5.5 + Math.random() * 7.5;
      spawnRibbon(ox, oy, Math.cos(angle) * speed, Math.sin(angle) * speed, i % 3 !== 0);
    }

    // Gentle full-width top ribbon shower drifting down
    for (let i = 0; i < 58; i++) {
      const ox = Math.random() * vw;
      const oy = -16 - Math.random() * (vh * 0.28);
      spawnRibbon(ox, oy, (Math.random() - 0.5) * 2.2, 1.8 + Math.random() * 3.4, i % 2 === 0);
    }

    const startTime = performance.now();
    const duration = 2450;

    const tick = (now) => {
      const elapsed = now - startTime;
      const progress = Math.min(1, elapsed / duration);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, vw, vh);

      const fadeAlpha = progress > 0.72 ? Math.max(0, 1 - (progress - 0.72) / 0.28) : 1;
      let alive = 0;

      for (const p of particles) {
        p.vx *= p.drag;
        p.vy = p.vy * p.drag + p.gravity;
        p.swayPhase += 0.06;
        p.x += p.vx + Math.sin(p.swayPhase) * p.swayAmp;
        p.y += p.vy;
        p.rot += p.rotSpeed;
        p.tilt += p.tiltSpeed;

        if (p.y > vh + 40) continue;
        alive++;

        const flipScale = Math.cos(p.tilt);
        ctx.save();
        ctx.globalAlpha = fadeAlpha * 0.92;
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);
        ctx.scale(1, Math.max(0.18, Math.abs(flipScale)));
        ctx.fillStyle = p.color;

        if (p.isRibbon) {
          // Gently curved festive ribbon strip
          ctx.beginPath();
          const hw = p.w / 2;
          const hh = p.h / 2;
          ctx.moveTo(-hw, -hh);
          ctx.quadraticCurveTo(hw * 1.4, 0, -hw * 0.6, hh);
          ctx.lineTo(hw, hh);
          ctx.quadraticCurveTo(hw * 2.2, 0, hw * 0.8, -hh);
          ctx.closePath();
          ctx.fill();
        } else {
          ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
        }
        ctx.restore();
      }

      if (progress < 1 && alive > 0) {
        confettiRafId = requestAnimationFrame(tick);
      } else {
        confettiRafId = 0;
        if (canvas.parentNode) {
          canvas.width = 0;
          canvas.height = 0;
          canvas.parentNode.removeChild(canvas);
        }
        if (confettiCanvasEl === canvas) confettiCanvasEl = null;
      }
    };

    confettiRafId = requestAnimationFrame(tick);
  }

  function triggerAnswerFeedback(slideEl, isCorrect, inMistakeBook) {
    if (typeof isCorrect !== "boolean") return;

    // Trigger crisp button micro-animations
    slideEl.querySelectorAll(".opt-btn").forEach((btn) => {
      btn.classList.remove("anim-correct", "anim-wrong");
      void btn.offsetWidth;
      if (btn.classList.contains("correct")) btn.classList.add("anim-correct");
      else if (btn.classList.contains("wrong")) btn.classList.add("anim-wrong");
    });

    const pop = document.getElementById("answerFeedbackPop");
    if (!pop) return;
    if (feedbackTimer) clearTimeout(feedbackTimer);

    if (isCorrect) {
      launchConfettiRibbons();
      const dots = [
        [-22, -18], [0, -24], [22, -18], [26, 0],
        [20, 18], [0, 22], [-20, 18], [-26, 0]
      ].map(([dx, dy]) => `<span class="fb-burst-dot" style="--dx:${dx}px; --dy:${dy}px;"></span>`).join("");

      const msg = inMistakeBook ? "答對了！可點擊下方「標記已攻克」" : "答對了！觀念完全掌握";
      pop.innerHTML = `
        <div class="fb-pill ok">
          ${dots}
          <span class="fb-icon">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round">
              <polyline class="fb-stroke" points="20 6 9 17 4 12"></polyline>
            </svg>
          </span>
          <span>${msg}</span>
        </div>`;
    } else {
      pop.innerHTML = `
        <div class="fb-pill wrong">
          <span class="fb-icon">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round">
              <line class="fb-stroke" x1="18" y1="6" x2="6" y2="18"></line>
              <line class="fb-stroke" x1="6" y1="6" x2="18" y2="18"></line>
            </svg>
          </span>
          <span>${inMistakeBook ? "已收進錯題本・先對照下方推導" : "答錯・先對照下方推導"}</span>
        </div>`;
    }

    pop.classList.remove("show");
    void pop.offsetWidth;
    pop.classList.add("show");
    feedbackTimer = setTimeout(() => {
      pop.classList.remove("show");
    }, 2400);
  }

  function isQuestionRevisionPreview(qid) {
    return qid ? state.activeRevisionByQid.has(qid) : false;
  }

  function hasAttemptWork(att) {
    if (!att) return false;
    return Boolean(
      att.has_strokes
      || (att.stroke_count || 0) > 0
      || (Array.isArray(att.strokes) && att.strokes.length > 0)
      || (Array.isArray(att.selected_options) && att.selected_options.length > 0)
      || att.is_revealed
      || typeof att.is_correct === "boolean"
    );
  }

  // --------------------------------------------------------------------------
  // Theme (Style B Light / Dark Mode)
  // --------------------------------------------------------------------------
  function applyTheme(theme, opts = {}) {
    const t = theme === "dark" ? "dark" : "light";
    const changed = document.documentElement.getAttribute("data-theme") !== t;
    document.documentElement.setAttribute("data-theme", t);
    try { localStorage.setItem(THEME_KEY, t); } catch (_) {}
    document.querySelectorAll(".theme-toggle-btn").forEach((btn) => {
      btn.innerHTML = t === "dark" ? SUN_SVG : MOON_SVG;
    });
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute("content", t === "dark" ? "#09090b" : "#ffffff");
    // Redraw visible ink canvases so dark ink adapts cleanly on dark mode
    forEachInkController((ctrl) => ctrl.redrawAll());
    mockExam?.redrawAllInk?.();
    if (changed && opts.userChoice) reloadForStatusBar();
  }

  // iPad home-screen app and the status bar (.pwa-status-shield):
  // WebKit reads the top colour from the band only until the user first touches the page
  // (Page::canSampleTopFixedContainerEdge). After that it keeps the colour it read for as long
  // as that same band element stays rendered, and never reads a new one until the page loads again.
  // So: never hide, remove, replace or move the band (that turns the top into a blur until the app
  // is reopened). Changing its colour in place is safe but the iPad keeps showing the old colour.
  // When the user picks another theme, reload the page so the top gets the new colour; the theme
  // script in index.html <head> sets the theme before the first paint.
  let statusBarReloading = false;
  async function reloadForStatusBar() {
    const shield = document.querySelector(".pwa-status-shield");
    if (!shield || getComputedStyle(shield).display === "none") return; // only the iPad/iPhone home-screen app
    if (state.view === "examPaper" || statusBarReloading) return; // never cut a mock exam short
    statusBarReloading = true;
    showToast("正在套用新的配色…");
    rememberViewForReload();
    try {
      await Promise.race([
        Promise.resolve(sync?.flushAllPending?.()),
        new Promise((r) => setTimeout(r, 2500)),
      ]);
    } catch (_) {}
    await window.BackGesture?.leave();
    location.reload();
  }

  // Bring the user back to the page they were on after reloadForStatusBar().
  const RELOAD_RESTORE_KEY = "quiz_bank_reload_restore_v1";
  function rememberViewForReload() {
    try {
      sessionStorage.setItem(RELOAD_RESTORE_KEY, JSON.stringify({
        view: state.view,
        subjectId: state.currentSubjectId,
        chapterId: state.currentChapterId,
        lessonRow: state.view === "lesson" ? lessonPage?.lesson?.row_id : null,
        wsMode: state.wsMode,
        rowIndex: state.rowIndex,
        variantIndex: state.variantIndex,
        at: Date.now()
      }));
    } catch (_) {}
  }

  async function restoreViewAfterReload() {
    let back = null;
    try {
      back = JSON.parse(sessionStorage.getItem(RELOAD_RESTORE_KEY) || "null");
      sessionStorage.removeItem(RELOAD_RESTORE_KEY);
    } catch (_) {}
    if (!back || Date.now() - (back.at || 0) > 60000) return;
    try {
      const subjectOk = back.subjectId && sync.catalog.bySubjectId.has(back.subjectId);
      if (back.view === "chapters" && subjectOk) {
        await openChapterHub(back.subjectId);
      } else if (back.view === "workspace" && back.wsMode === "chapter" && subjectOk
        && back.chapterId && sync.catalog.byChapterId.has(back.chapterId)) {
        await openChapterHub(back.subjectId);
        await openChapterWorkspace(back.chapterId, back.rowIndex || 0, back.variantIndex || 0);
      } else if (back.view === "lesson" && subjectOk) {
        await openChapterHub(back.subjectId);
        await sync.lessons?.ready();
        await openLesson(back.lessonRow);
      } else if (back.view === "past") {
        await openPastPapers();
      } else if (back.view === "admin" && sync.isTeacher?.()) {
        await drawerGo("admin");
      }
    } catch (_) {}
  }

  function initTheme() {
    // 設定頁可以選淺色／深色／跟隨系統（js/settings.js 存在這台裝置）
    const resolve = () => {
      if (window.AppSettings?.resolveTheme) return window.AppSettings.resolveTheme();
      let saved = "light";
      try { saved = localStorage.getItem(THEME_KEY) || "light"; } catch (_) {}
      return saved;
    };
    applyTheme(resolve());
    document.querySelectorAll(".theme-toggle-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        const curr = document.documentElement.getAttribute("data-theme");
        const next = curr === "dark" ? "light" : "dark";
        // The sun/moon button picks a fixed theme (it leaves 跟隨系統).
        window.AppSettings?.set("themeMode", next);
        applyTheme(next, { userChoice: true });
      });
    });
    window.addEventListener("qb-theme-mode", () => applyTheme(resolve(), { userChoice: true }));
    const mq = window.matchMedia ? window.matchMedia("(prefers-color-scheme: dark)") : null;
    const onSystemChange = () => {
      if (window.AppSettings?.themeMode?.() === "system") applyTheme(resolve());
    };
    if (mq?.addEventListener) mq.addEventListener("change", onSystemChange);
    else if (mq?.addListener) mq.addListener(onSystemChange);
    // Coming back to the app: the system may have switched light/dark while it was away.
    document.addEventListener("visibilitychange", () => {
      if (document.visibilityState !== "visible") return;
      const want = resolve() === "dark" ? "dark" : "light";
      if (document.documentElement.getAttribute("data-theme") !== want) applyTheme(want);
    });
  }

  // --------------------------------------------------------------------------
  // Toast with Optional Undo (3s)
  // --------------------------------------------------------------------------
  window.__APP_TOAST__ = (message, undoFn = null, opts = {}) => showToast(message, undoFn, opts);
  // opts.error: an error. It stays until the person closes it (知道了), so nobody misses it
  // while writing; opts.detail is the raw error, shown small under it for reporting.
  // Messages that say 失敗 count as errors too.
  function showToast(message, undoFn = null, opts = {}) {
    const el = document.getElementById("appToast");
    const txt = document.getElementById("toastText");
    const undoBtn = document.getElementById("toastUndoBtn");
    const closeBtn = document.getElementById("toastCloseBtn");
    const detailEl = document.getElementById("toastDetail");
    if (!el || !txt) return;
    const isError = opts.error ?? (!undoFn && /失敗/.test(String(message)));
    txt.textContent = message;
    if (detailEl) {
      detailEl.textContent = opts.detail || "";
      detailEl.classList.toggle("hidden", !opts.detail);
    }
    toastUndoAction = undoFn;
    undoBtn.classList.toggle("hidden", !undoFn);
    closeBtn?.classList.toggle("hidden", !isError);
    el.classList.toggle("error", isError);
    el.setAttribute("role", isError ? "alert" : "status");
    el.classList.add("show");
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = 0;
    if (isError) return;
    toastTimer = setTimeout(() => {
      el.classList.remove("show");
      toastUndoAction = null;
    }, undoFn ? 6000 : 2600);
  }

  // --------------------------------------------------------------------------
  // View Router & Status Sync
  // --------------------------------------------------------------------------
  function showView(viewName) {
    closeAppDrawer();
    if (state.view === "workspace" && viewName !== "workspace") {
      timeTracker.stop();
      practiceClock.stop();
      cardZoomPan?.resetZoom({ silent: true, animate: false });
      document.getElementById("wsClockPill").classList.add("hidden");
      window.Calculator?.close();
    }
    if (state.view === "examPaper" && viewName !== "examPaper") {
      mockExam?.cleanupPaper();
    }
    // A lesson stays as it is under a question opened from it; anywhere else closes it.
    if (viewName !== "lesson" && !(viewName === "workspace" && state.wsReturnView === "lesson")) lessonPage?.close();
    placePencilBar(viewName);
    state.view = viewName;
    const map = {
      login: "viewLogin",
      subjects: "viewSubjects",
      chapters: "viewChapters",
      filter: "viewFilter",
      workspace: "viewWorkspace",
      lesson: "viewLesson",
      exams: "viewExams",
      past: "viewPast",
      examPaper: "viewExamPaper",
      admin: "viewAdmin",
      profile: "viewProfile",
      vocab: "viewVocab"
    };
    Object.entries(map).forEach(([k, id]) => {
      document.getElementById(id)?.classList.toggle("active", k === viewName);
    });
    closeSyncPopover();
    closeAvatarMenu();
    if (viewName !== "login") paintProfileEntryAvatar();
    window.QuestionInkController?.clearRemoteLaser?.();
    syncClassroomConnection(viewName);
    window.scrollTo(0, 0);
  }

  // One pen toolbar for the question page and 教學區: it moves to the page that is open.
  function placePencilBar(viewName) {
    const bar = document.getElementById("pencilBarWrap");
    const home = document.getElementById(viewName === "lesson" ? "viewLesson" : "viewWorkspace");
    if (!bar || !home || bar.parentNode === home) return;
    (home.querySelector(":scope > .teacher-banner") || home.querySelector(":scope > .topbar")).after(bar);
    state.activeInk = null;
  }

  function syncClassroomConnection(viewName = state.view) {
    if (!sync) return;
    if (!sync.user || viewName === "login" || viewName === "admin") {
      sync.disconnectClassroomRealtime();
      return;
    }
    const targetStudentId = sync.isViewingStudent() ? sync.viewingStudentId : sync.user.id;
    if (targetStudentId) {
      sync.connectClassroomRealtime(targetStudentId);
    }
  }

  function applyRemotePracticeTeacherInk(qId, strokes) {
    if (!qId || sync.isViewingStudent()) return;
    const list = Array.isArray(strokes) ? strokes : [];
    const q = sync.catalog?.byQuestionId?.get(qId);
    if (q) {
      const att = getAttempt(q);
      att.teacher_strokes = list;
    }
    const uid = sync.getTargetUserId();
    if (uid) {
      const cacheKey = `${uid}::${qId}`;
      const cached = sync.detailCache.get(cacheKey);
      if (cached) cached.teacher_strokes = list;
      sync.store?.getDetail?.(uid, qId).then((stored) => {
        if (stored) sync.store.setDetail(uid, qId, { ...stored, teacher_strokes: list });
      }).catch(() => {});
    }
    if (isQuestionRevisionPreview(qId)) return;

    const tea = window.QuestionInkController.splitLayers(list);
    const ink = state.inkControllers.get(qId);
    const solInk = state.solInkControllers.get(qId);
    const ag = state.assistInkControllers.get(qId) || {};
    ink?.setOverlayStrokes(tea.qStrokes);
    solInk?.setOverlayStrokes(tea.solStrokes);
    ag.bar?.setOverlayStrokes(tea.assistBarStrokes);
    ag.concept?.setOverlayStrokes(tea.conceptStrokes);
    ag.hint?.setOverlayStrokes(tea.hintStrokes);

    const slideEl = document.querySelector(`#questionDocStack .q-doc-item[data-qid="${CSS.escape(qId)}"]`);
    if (slideEl) {
      updateAssistNoteDots(slideEl, {
        concept: (ag.concept?.strokes?.length || 0) + tea.conceptStrokes.length,
        hint: (ag.hint?.strokes?.length || 0) + tea.hintStrokes.length
      });
      const toggleBtn = slideEl.querySelector('[data-action="toggle-teacher-ink"]');
      if (toggleBtn) {
        toggleBtn.classList.toggle("hidden", list.length === 0);
      }
    }
  }

  function applyRemotePracticeStudentInk(qId, strokes, padHeight) {
    if (!qId || !sync.isViewingStudent()) return;
    const list = Array.isArray(strokes) ? strokes : [];
    const q = sync.catalog?.byQuestionId?.get(qId);
    if (q) {
      const att = getAttempt(q);
      att.strokes = list;
      att.has_strokes = list.length > 0;
      att.stroke_count = list.length;
      if (typeof padHeight === "number" && padHeight >= 160) att.pad_height = padHeight;
    }
    const uid = sync.getTargetUserId();
    if (uid) {
      const cached = sync.detailCache.get(`${uid}::${qId}`);
      if (cached) {
        cached.strokes = list;
        if (typeof padHeight === "number" && padHeight >= 160) cached.pad_height = padHeight;
      }
    }
    if (isQuestionRevisionPreview(qId)) return;

    const stu = window.QuestionInkController.splitLayers(list);
    const ink = state.inkControllers.get(qId);
    const solInk = state.solInkControllers.get(qId);
    const ag = state.assistInkControllers.get(qId) || {};
    ink?.setBackgroundStrokes(stu.qStrokes);
    solInk?.setBackgroundStrokes(stu.solStrokes);
    ag.bar?.setBackgroundStrokes(stu.assistBarStrokes);
    ag.concept?.setBackgroundStrokes(stu.conceptStrokes);
    ag.hint?.setBackgroundStrokes(stu.hintStrokes);

    const slideEl = document.querySelector(`#questionDocStack .q-doc-item[data-qid="${CSS.escape(qId)}"]`);
    if (slideEl) {
      updateAssistNoteDots(slideEl, {
        concept: stu.conceptStrokes.length + (ag.concept?.strokes?.length || 0),
        hint: stu.hintStrokes.length + (ag.hint?.strokes?.length || 0)
      });
    }
  }

  function handleClassroomRealtimeEvent(event, payload) {
    if (!event || !payload) return;
    if (event === "laser_event") {
      window.QuestionInkController?.handleRemoteLaser?.(payload);
      return;
    }
    if (event === "live_stroke") {
      // Only show teacher live stroke on student overlay, and student live stroke on teacher background
      const expectLayer = sync.isViewingStudent() ? "bg" : "overlay";
      if (payload.layer === expectLayer && payload.stageKey && payload.stroke) {
        window.QuestionInkController?.applyRemoteLiveStroke?.(payload.stageKey, payload.stroke, expectLayer);
      }
      return;
    }
    if (event === "teacher_ink_sync") {
      if (payload.kind === "exam") {
        mockExam?.applyRemoteTeacherInk?.(payload);
      } else if (payload.kind === "practice") {
        applyRemotePracticeTeacherInk(payload.qId, payload.strokes);
      }
      return;
    }
    if (event === "student_ink_sync") {
      if (payload.kind === "exam") {
        mockExam?.applyRemoteStudentInk?.(payload);
      } else if (payload.kind === "practice") {
        applyRemotePracticeStudentInk(payload.qId, payload.strokes, payload.pad_height);
      }
    }
  }

  const syncStatusState = {
    status: "synced",
    text: "就緒",
    updatedAt: null,
    anchorBtn: null,
    remoteVersion: null,
    verChecking: false
  };

  function getSyncStatusHeading(status) {
    if (status === "synced") return "雲端已同步";
    if (status === "saving") return "同步進行中";
    if (status === "offline") return "離線模式";
    if (status === "error") return "同步受阻";
    return "尚未登入";
  }

  function renderSyncPopoverContent() {
    const pop = document.getElementById("syncStatusPopover");
    if (!pop || pop.classList.contains("hidden")) return;
    const dot = document.getElementById("syncPopDot");
    const title = document.getElementById("syncPopTitle");
    const msg = document.getElementById("syncPopMsg");
    const meta = document.getElementById("syncPopMeta");
    const localVerEl = document.getElementById("syncPopLocalVer");
    const verBadge = document.getElementById("syncPopVerBadge");
    const liveRow = document.getElementById("syncPopLiveRow");
    const liveBadge = document.getElementById("syncPopLiveBadge");
    const actions = document.getElementById("syncPopActions");
    const retryBtn = document.getElementById("syncPopRetryBtn");
    const updateBtn = document.getElementById("syncPopUpdateBtn");

    if (dot) {
      dot.className = "status-dot";
      if (["synced", "saving", "offline", "error"].includes(syncStatusState.status)) {
        dot.classList.add(syncStatusState.status);
      }
    }
    if (title) title.textContent = getSyncStatusHeading(syncStatusState.status);
    if (msg) msg.textContent = syncStatusState.text || "就緒";

    const pend = sync?.pendingCount || 0;
    const online = sync ? sync.checkOnline() : true;
    const timeStr = syncStatusState.updatedAt ? F.formatShortDate(syncStatusState.updatedAt) : "";
    const parts = [
      online ? "網路連線正常" : "目前離線（筆跡自動暫存本機）",
      pend > 0 ? `待同步 ${pend} 筆` : "無待同步佇列"
    ];
    if (timeStr) parts.push(`更新 ${timeStr}`);
    if (meta) meta.textContent = parts.join("・");

    if (liveRow && liveBadge) {
      const rtStatus = sync?.realtimeStatus || "disconnected";
      const showLive = Boolean(online && rtStatus !== "disconnected");
      liveRow.classList.toggle("hidden", !showLive);
      if (showLive) {
        liveBadge.classList.remove("latest", "outdated");
        if (rtStatus === "connecting") {
          liveBadge.textContent = "連線中";
        } else if (sync?.realtimePeerOnline) {
          const peerLabel = (sync.realtimePeerNames || []).filter(Boolean)[0];
          liveBadge.textContent = peerLabel ? `${peerLabel}在線上` : "對方在線上";
          liveBadge.classList.add("latest");
        } else {
          liveBadge.textContent = "已待機";
        }
      }
    }

    const localVer = window.CHEM_CONFIG?.APP_VERSION || "-";
    const remoteVer = syncStatusState.remoteVersion;
    const hasUpdate = Boolean(online && remoteVer && localVer && remoteVer !== localVer);
    if (localVerEl) localVerEl.textContent = `v${localVer}`;
    if (verBadge) {
      verBadge.classList.remove("latest", "outdated");
      if (!online) {
        verBadge.textContent = "離線";
      } else if (syncStatusState.verChecking && !remoteVer) {
        verBadge.textContent = "檢查中";
      } else if (hasUpdate) {
        verBadge.textContent = `新版 v${remoteVer}`;
        verBadge.classList.add("outdated");
      } else if (remoteVer) {
        verBadge.textContent = "已是最新";
        verBadge.classList.add("latest");
      } else {
        verBadge.textContent = "本機版";
      }
    }

    document.getElementById("syncPopRefreshBtn")?.classList.toggle("hidden", state.view === "examPaper");

    const showRetry = online && pend > 0;
    if (retryBtn) retryBtn.classList.toggle("hidden", !showRetry);
    if (updateBtn) {
      updateBtn.classList.toggle("hidden", !hasUpdate);
      if (hasUpdate) updateBtn.textContent = `更新至 v${remoteVer}`;
    }
    if (actions) {
      actions.classList.toggle("hidden", !(showRetry || hasUpdate));
    }
  }

  async function probeSyncPopoverVersion() {
    if (sync && !sync.checkOnline()) {
      syncStatusState.verChecking = false;
      renderSyncPopoverContent();
      return;
    }
    syncStatusState.verChecking = true;
    renderSyncPopoverContent();
    try {
      let rv = null;
      if (window.__QUIZ_MOCK__) {
        rv = window.__QUIZ_MOCK__.remoteVersion || window.CHEM_CONFIG?.APP_VERSION || null;
      } else {
        const res = await fetch(`./version.json?_=${Date.now()}`, { cache: "no-store" });
        if (res.ok) {
          const data = await res.json();
          rv = data?.version || null;
        }
      }
      if (rv) syncStatusState.remoteVersion = rv;
    } catch (_) {}
    syncStatusState.verChecking = false;
    renderSyncPopoverContent();
  }

  function closeSyncPopover() {
    const pop = document.getElementById("syncStatusPopover");
    if (pop) pop.classList.add("hidden");
    if (syncStatusState.anchorBtn) {
      syncStatusState.anchorBtn.setAttribute("aria-expanded", "false");
      syncStatusState.anchorBtn = null;
    }
  }

  function toggleSyncPopover(btn) {
    const pop = document.getElementById("syncStatusPopover");
    if (!pop || !btn) return;
    const isSameOpen = !pop.classList.contains("hidden") && syncStatusState.anchorBtn === btn;
    if (isSameOpen) {
      closeSyncPopover();
      return;
    }
    closeSyncPopover();
    closeAvatarMenu();
    syncStatusState.anchorBtn = btn;
    btn.setAttribute("aria-expanded", "true");
    pop.classList.remove("hidden");
    renderSyncPopoverContent();
    probeSyncPopoverVersion();

    const rect = btn.getBoundingClientRect();
    const top = Math.min(window.innerHeight - 190, rect.bottom + 8);
    pop.style.top = `${Math.max(12, top)}px`;
    anchorPopoverX(pop, rect);
  }

  // 按鈕在畫面左半邊（作答頂列預設在左）就從按鈕左緣往右展開，右半邊就靠右對齊
  function anchorPopoverX(pop, rect) {
    if (rect.left + rect.width / 2 < window.innerWidth / 2) {
      pop.style.left = `${Math.max(12, rect.left)}px`;
      pop.style.right = "auto";
    } else {
      pop.style.right = `${Math.max(12, window.innerWidth - rect.right)}px`;
      pop.style.left = "auto";
    }
  }

  // ---- Version announcement (red dot on the status button; notes in js/release_notes.js) ----
  const NEWS_SEEN_KEY = "quiz_release_notes_seen";

  function compareVersions(a, b) {
    const pa = String(a || "").split(".").map((x) => Number(x) || 0);
    const pb = String(b || "").split(".").map((x) => Number(x) || 0);
    for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
      const d = (pa[i] || 0) - (pb[i] || 0);
      if (d) return d;
    }
    return 0;
  }

  // Notes up to this page's version, newest first (a note for a newer, not yet loaded version is skipped).
  function getReleaseNotes() {
    const localVer = window.CHEM_CONFIG?.APP_VERSION || "";
    const all = Array.isArray(window.RELEASE_NOTES) ? window.RELEASE_NOTES.filter((n) => n && n.version) : [];
    return all
      .filter((n) => !localVer || compareVersions(n.version, localVer) <= 0)
      .sort((a, b) => compareVersions(b.version, a.version));
  }

  function hasUnreadNews() {
    const note = getReleaseNotes()[0];
    if (!note) return false;
    let seen = null;
    try { seen = localStorage.getItem(NEWS_SEEN_KEY); } catch (_) {}
    return seen !== note.version;
  }

  function refreshNewsDots() {
    const hasNotes = getReleaseNotes().length > 0;
    const unread = hasNotes && hasUnreadNews();
    document.querySelectorAll(".sync-pill").forEach((p) => p.classList.toggle("has-news", unread));
    document.getElementById("syncPopNewsBtn")?.classList.toggle("hidden", !hasNotes);
    document.getElementById("syncPopNewsTag")?.classList.toggle("hidden", !unread);
  }

  function buildReleaseNoteEntry(note, isTeacher) {
    const wrap = document.createElement("div");
    wrap.className = "release-notes-entry";
    const meta = document.createElement("p");
    meta.className = "release-notes-meta";
    const date = note.date ? `・${String(note.date).replace(/-/g, "/")}` : "";
    meta.textContent = `v${note.version}${date}${note.title ? `・${note.title}` : ""}`;
    wrap.appendChild(meta);
    const sections = [
      ["新增", note.added],
      ["修正", note.fixed]
    ];
    if (isTeacher) sections.push(["老師端", note.teacher]);
    sections.forEach(([label, items]) => {
      if (!Array.isArray(items) || !items.length) return;
      const h = document.createElement("h4");
      h.className = "release-notes-section";
      h.textContent = label;
      const ul = document.createElement("ul");
      ul.className = "release-notes-list";
      items.forEach((t) => {
        const li = document.createElement("li");
        li.textContent = String(t);
        ul.appendChild(li);
      });
      wrap.append(h, ul);
    });
    return wrap;
  }

  function openReleaseNotes() {
    const modal = document.getElementById("releaseNotesModal");
    const body = document.getElementById("releaseNotesBody");
    const notes = getReleaseNotes();
    if (!modal || !body || !notes.length) return;
    const isTeacher = Boolean(sync?.isTeacher?.());
    body.replaceChildren(buildReleaseNoteEntry(notes[0], isTeacher));
    if (notes.length > 1) {
      const older = document.createElement("details");
      older.className = "release-notes-older";
      const sum = document.createElement("summary");
      sum.textContent = "較早的更新";
      older.appendChild(sum);
      notes.slice(1).forEach((n) => older.appendChild(buildReleaseNoteEntry(n, isTeacher)));
      body.appendChild(older);
    }
    try { localStorage.setItem(NEWS_SEEN_KEY, notes[0].version); } catch (_) {}
    closeSyncPopover();
    refreshNewsDots();
    body.scrollTop = 0;
    modal.classList.add("open");
  }

  function closeReleaseNotes() {
    document.getElementById("releaseNotesModal")?.classList.remove("open");
  }

  function updateSyncBadges(status, text) {
    syncStatusState.status = status || "synced";
    syncStatusState.text = text || "";
    syncStatusState.updatedAt = new Date().toISOString();

    document.querySelectorAll(".sync-pill").forEach((p) => {
      p.classList.remove("synced", "saving", "error", "offline");
      if (status === "synced" || status === "saving" || status === "error" || status === "offline") {
        p.classList.add(status);
      }
      p.setAttribute("title", text || "點擊查看同步狀態");
      p.setAttribute("aria-label", text ? `同步狀態：${text}` : "同步狀態");
    });
    renderSyncPopoverContent();
  }

  // The avatar's status light already shows saving / waiting uploads. The banner is kept
  // for things the person must know or act on (offline, expired login, a real error, or an
  // upload stuck for a while). It floats over the page (css .offline-banner), so it never
  // pushes the cards down: a shift in the middle of a stroke made the ink jump up (v.101).
  let offlineStuckTimer = 0;
  let offlineStuckSince = 0;
  const OFFLINE_STUCK_MS = 15000;

  function updateOfflineUI(info = {}) {
    const { online, pendingCount = 0, replaying = false, lastSyncError = null, authExpired = false } = info;
    // Uploads that are simply in flight (the red pen's or a student's) stay on the light only.
    const quietPending = online && sync?.user && pendingCount > 0 && !authExpired && !lastSyncError;
    if (quietPending) {
      if (!offlineStuckSince) offlineStuckSince = Date.now();
      const waited = Date.now() - offlineStuckSince;
      if (replaying || waited < OFFLINE_STUCK_MS) {
        if (!offlineStuckTimer) {
          offlineStuckTimer = setTimeout(() => {
            offlineStuckTimer = 0;
            if (sync) updateOfflineUI({ online: sync.checkOnline(), pendingCount: sync.pendingCount, replaying: sync.replaying, lastSyncError: sync.lastSyncError, authExpired: Boolean(sync.authExpired && sync.pendingCount > 0) });
          }, Math.max(500, OFFLINE_STUCK_MS - waited));
        }
        info = { ...info, pendingCount: 0, replaying: false };
      }
    } else {
      offlineStuckSince = 0;
      if (offlineStuckTimer) { clearTimeout(offlineStuckTimer); offlineStuckTimer = 0; }
    }
    renderOfflineBanner(info);
  }

  function renderOfflineBanner({ online, pendingCount = 0, replaying = false, lastSyncError = null, authExpired = false } = {}) {
    document.body.classList.toggle("app-is-offline", !online);
    const banner = document.getElementById("offlineBanner");
    const bannerText = document.getElementById("offlineBannerText");
    const retryBtn = document.getElementById("offlineRetryBtn");
    const clearBtn = document.getElementById("offlineClearBtn");
    const reauthBtn = document.getElementById("offlineReauthBtn");
    if (!banner || !bannerText) return;

    banner.classList.remove("syncing", "sync-error");
    retryBtn?.classList.add("hidden");
    clearBtn?.classList.add("hidden");
    reauthBtn?.classList.add("hidden");

    if (!online && !sync?.user) {
      // Login screen: nothing is on this iPad yet, so don't promise offline work.
      banner.classList.remove("hidden");
      bannerText.textContent = "目前沒有網路・登入需要網路，連上後再試";
    } else if (!online) {
      banner.classList.remove("hidden");
      bannerText.textContent = pendingCount > 0
        ? `離線模式・已於本機暫存 ${pendingCount} 筆作答紀錄，恢復網路連線將自動同步`
        : "離線模式・可正常手寫作答與看詳解，筆跡會自動存於本機";
    } else if (replaying) {
      banner.classList.remove("hidden");
      banner.classList.add("syncing");
      bannerText.textContent = `已恢復連線・正在自動同步 ${pendingCount} 筆離線作答至雲端...`;
    } else if (pendingCount > 0 && authExpired) {
      // Expired login: the work is safe on this device. Ask for the password,
      // and keep the "skip" button out of the way so nobody deletes it by mistake.
      banner.classList.remove("hidden");
      banner.classList.add("sync-error");
      bannerText.textContent = `登入已過期・這台裝置還有 ${pendingCount} 筆作答等待上傳，重新輸入密碼後就會上傳，不會遺失`;
      reauthBtn?.classList.remove("hidden");
    } else if (pendingCount > 0) {
      banner.classList.remove("hidden");
      banner.classList.add("sync-error");
      bannerText.textContent = lastSyncError
        ? `尚有 ${pendingCount} 筆未同步（${lastSyncError}）`
        : `尚有 ${pendingCount} 筆離線紀錄等待同步`;
      retryBtn?.classList.remove("hidden");
      // Only offer deleting unsent work for a real error, not while Wi-Fi is unstable
      // (uploads keep retrying then, and a student may tap it hoping to fix things).
      if (lastSyncError && !/網路/.test(lastSyncError)) clearBtn?.classList.remove("hidden");
    } else {
      banner.classList.add("hidden");
    }
  }

  let _wasInspectingStudent = false;
  function updateTeacherBanners() {
    const isTeacher = sync.isTeacher();
    // Teacher-only marks in rendered content (e.g. css .math-render-error).
    document.body.classList.toggle("is-teacher", Boolean(isTeacher));
    document.querySelectorAll(".admin-entry-btn").forEach((btn) => {
      btn.classList.toggle("hidden", !isTeacher);
    });

    const inspecting = sync.isViewingStudent();
    if (inspecting !== _wasInspectingStudent) {
      _wasInspectingStudent = inspecting;
      const defaultColor = inspecting ? "#dc2626" : (window.AppSettings?.get("penColor") || "#18181b");
      state.tool.color = defaultColor;
      document.querySelectorAll("#pencilDock [data-color]").forEach((b) => {
        b.classList.toggle("active", b.dataset.color === defaultColor);
      });
    }

    const stu = inspecting ? sync.students.find((s) => s.id === sync.viewingStudentId) : null;
    const label = inspecting
      ? `正在批改學員：${stu?.display_name || stu?.email || "學員"}（紅筆畫記獨立儲存於批改圖層，絕不覆蓋學員筆跡）`
      : "";

    ["subTeacherBanner", "chTeacherBanner", "wsTeacherBanner", "examsTeacherBanner", "examTeacherBanner", "pastTeacherBanner"].forEach((id) => {
      document.getElementById(id)?.classList.toggle("hidden", !inspecting);
    });
    ["subTeacherBannerText", "chTeacherBannerText", "wsTeacherBannerText", "examsTeacherBannerText", "examTeacherBannerText", "pastTeacherBannerText"].forEach((id) => {
      const el = document.getElementById(id);
      if (el) el.textContent = label;
    });
  }

  // --------------------------------------------------------------------------
  // Attempt Helper & Mistake State Machine
  // --------------------------------------------------------------------------
  function getAttempt(q) {
    if (!state.attempts[q.id]) {
      state.attempts[q.id] = {
        question_id: q.id,
        subject_id: q.subject_id,
        chapter_id: q.chapter_id,
        selected_options: [],
        self_checks: [false, false, false, false],
        is_revealed: false,
        is_correct: null,
        bookmarked: false,
        review_status: "none",
        attempt_count: 1,
        solve_seconds: 0,
        review_seconds: 0,
        opened_concept: false,
        opened_hint: false,
        has_strokes: false,
        stroke_count: 0,
        pad_height: 260,
        teacher_note: ""
      };
    }
    return state.attempts[q.id];
  }

  // 試寫區：老師審核還沒發行的題目時，本來就要打開詳解檢查，
  // 所以看詳解、核對、自評答錯都不收進錯題本。學生和已發行的題目照舊。
  function isTrialReview(q) {
    return !!q && sync.canSeeTrialQuestions() && !sync.isQuestionPublished(q);
  }

  function isInMistakeBook(att) {
    if (!att) return false;
    if (att.review_status === "dismissed" || att.review_status === "mastered") return false;
    return att.review_status === "needs_review" || !!att.bookmarked;
  }

  // Marking the student hasn't opened yet (teacher_feedback_at comes from the database;
  // see supabase/migrations/20261211_feedback_and_activity.sql).
  function hasUnseenFeedback(att) {
    if (!att?.teacher_feedback_at) return false;
    if (!att.feedback_seen_at) return true;
    return new Date(att.feedback_seen_at).getTime() < new Date(att.teacher_feedback_at).getTime();
  }

  function unseenFeedbackQuestions(questions) {
    return (questions || [])
      .filter((q) => hasUnseenFeedback(state.attempts[q.id]))
      .sort((a, b) => new Date(state.attempts[b.id].teacher_feedback_at) - new Date(state.attempts[a.id].teacher_feedback_at));
  }

  function noteFeedbackSeen(q) {
    const att = state.attempts[q?.id];
    if (!att || sync.isViewingStudent() || !hasUnseenFeedback(att)) return;
    att.feedback_seen_at = new Date().toISOString();
    const badge = document.querySelector(`#questionDocStack .q-doc-item[data-qid="${CSS.escape(q.id)}"] [data-new-feedback-badge]`);
    if (badge) badge.textContent = "老師批改";
    sync.markFeedbackSeen([q.id]).catch(() => {});
  }

  // Single- and multi-choice questions with an answer key are marked by the app
  // when the student checks the answer (the database awards tokens from the same
  // comparison; see token_choice_correct in 20261211_tokens.sql).
  function normChoiceList(list) {
    return [...new Set((Array.isArray(list) ? list : [])
      .map((x) => String(x).replace(/[\s()（）]/g, "").toUpperCase())
      .filter(Boolean))].sort();
  }

  function choiceAnswerKeys(q) {
    if (!q || (q.question_type !== "single_choice" && q.question_type !== "multi_choice")) return [];
    return normChoiceList(q.answer_keys);
  }

  function canAutoMark(q) {
    return choiceAnswerKeys(q).length > 0;
  }

  function autoMarkIsCorrect(q, selected) {
    const keys = choiceAnswerKeys(q);
    const picked = normChoiceList(selected);
    return picked.length === keys.length && picked.every((x, i) => x === keys[i]);
  }

  function choiceListText(list) {
    const arr = normChoiceList(list);
    return arr.length ? arr.join("、") : "沒有作答";
  }

  // Option colour after checking: chosen and right, chosen and wrong, right but not chosen.
  function optionMarkClass(q, letter, selected, revealed) {
    if (!revealed || !canAutoMark(q)) return "";
    const keys = new Set(choiceAnswerKeys(q));
    const picked = new Set(normChoiceList(selected));
    if (picked.has(letter)) return keys.has(letter) ? "correct" : "wrong";
    return keys.has(letter) ? "missed-correct" : "";
  }

  function isAttemptDone(att) {
    if (!att) return false;
    return typeof att.is_correct === "boolean" || att.review_status === "mastered";
  }

  // 老師批改時看的狀態：學生這題目前的作答是對、錯、還沒對答案，還是還沒寫。
  // 選擇題用核對詳解後的自動判分；舊版核對過但沒存對錯的，用選的答案當場算。
  function teacherAnswerState(att, q = null) {
    if (!att) return "none";
    if (att.is_correct === true) return "ok";
    if (att.is_correct === false) return "err";
    const qq = q || sync.catalog?.byQuestionId?.get(att.question_id);
    if (att.is_revealed && qq && canAutoMark(qq)) return autoMarkIsCorrect(qq, att.selected_options) ? "ok" : "err";
    return hasAttemptWork(att) ? "pending" : "none";
  }

  const TEACHER_STATE_META = {
    ok: { cls: "ok", text: "答對", short: "對" },
    err: { cls: "err", text: "答錯", short: "錯" },
    pending: { cls: "warn", text: "還沒對答案", short: "未對答案" },
    none: { cls: "", text: "還沒寫", short: "還沒寫" }
  };

  function countTeacherStates(questions) {
    const c = { ok: 0, err: 0, pending: 0, none: 0 };
    (questions || []).forEach((q) => { c[teacherAnswerState(state.attempts[q.id], q)] += 1; });
    return c;
  }

  // 對 x・錯 y・還沒對答案 z（・還沒寫 w），數字是 0 的那一項不寫。
  function teacherCountsHtml(c, { showNone = true } = {}) {
    if (!(c.ok + c.err + c.pending + c.none)) return `<span class="tstat">學員這裡還沒有題目</span>`;
    const parts = [];
    if (c.ok) parts.push(`<span class="tstat ok">對 ${c.ok}</span>`);
    if (c.err) parts.push(`<span class="tstat err">錯 ${c.err}</span>`);
    if (c.pending) parts.push(`<span class="tstat warn">還沒對答案 ${c.pending}</span>`);
    if (showNone && c.none) parts.push(`<span class="tstat">還沒寫 ${c.none}</span>`);
    return parts.length ? parts.join("") : `<span class="tstat">還沒寫</span>`;
  }

  function getQuestionStatusMeta(att, q = null) {
    if (sync.isViewingStudent()) {
      const st = teacherAnswerState(att, q);
      const meta = TEACHER_STATE_META[st];
      if (st === "err" && att?.review_status === "mastered") return { cls: "err", text: "答錯・已攻克" };
      if (st === "pending" && att?.is_revealed) return { cls: meta.cls, text: "看過詳解・還沒自評" };
      return { cls: meta.cls, text: meta.text };
    }
    if (att?.review_status === "mastered") return { cls: "ok", text: "已攻克" };
    if (att?.is_correct === true) return { cls: "ok", text: "已答對" };
    if (att?.is_correct === false || isInMistakeBook(att)) return { cls: "warn", text: "待複習" };
    if (hasAttemptWork(att)) return { cls: "info", text: "作答中" };
    return { cls: "", text: "未作答" };
  }

  function updateCardStatusUI(slideEl, att) {
    if (!slideEl || !att) return;
    const badge = slideEl.querySelector("[data-q-status-badge]");
    if (badge) {
      const meta = getQuestionStatusMeta(att);
      badge.className = meta.cls ? `badge ${meta.cls}` : "badge";
      badge.textContent = meta.text;
    }
    if (sync.isViewingStudent()) refreshTeacherStatusMarks();
    slideEl.querySelector('[data-action="mastered"]')?.classList.toggle("hidden", !canMarkMastered(att));
    const revBar = slideEl.querySelector("[data-rev-bar]");
    const hasHistory = revBar?.dataset.hasHistory === "1";
    if (revBar && !sync.isViewingStudent()) {
      // Never pop the top revision-bar in on a fresh question's first stroke (avoids pushing the canvas down).
      // Only show the top revision bar when archived revision history actually exists.
      revBar.classList.toggle("hidden", !hasHistory);
    }
    const footerRetryBtn = slideEl.querySelector("[data-footer-retry]");
    if (footerRetryBtn && !sync.isViewingStudent()) {
      const showFooterRetry = !hasHistory && hasAttemptWork(att);
      footerRetryBtn.classList.toggle("hidden", !showFooterRetry);
    }
  }

  function updateAssistNoteDots(slideEl, counts) {
    if (!slideEl || !counts) return;
    const cDot = slideEl.querySelector('[data-assist-note-dot="concept"]');
    const hDot = slideEl.querySelector('[data-assist-note-dot="hint"]');
    if (cDot) cDot.classList.toggle("hidden", !(counts.concept > 0));
    if (hDot) hDot.classList.toggle("hidden", !(counts.hint > 0));
  }

  // 標記已攻克 is for a question in the 錯題本 that has been worked again, not for a blank page.
  function canMarkMastered(att) {
    return isInMistakeBook(att) && hasAttemptWork(att);
  }

  // After the star or 標記已攻克 (or its 復原): repaint this card's own controls. The card is not
  // drawn again, so open panels, the scroll position and the ink stay as they are.
  function repaintMistakeControls(q) {
    const att = getAttempt(q);
    const inBook = isInMistakeBook(att);
    const slideEl = document.querySelector(`#questionDocStack .q-doc-item[data-qid="${CSS.escape(q.id)}"]`);
    if (slideEl) {
      const star = slideEl.querySelector('[data-action="star"]');
      if (star) {
        star.classList.toggle("active", inBook);
        star.innerHTML = `${inBook ? STAR_FILLED : STAR_OUTLINE}<span>${inBook ? "已在錯題本" : "加入錯題本"}</span>`;
      }
      const area = slideEl.querySelector("[data-grade-area]");
      if (area) area.innerHTML = autoGradeHtml(q, att);
      updateCardStatusUI(slideEl, att);
    }
    if (state.view === "workspace") renderWorkspacePageDots();
  }

  function toggleQuestionBookmark(q, onAfter) {
    if (sync.isViewingStudent()) return;
    const att = getAttempt(q);
    const prevBookmark = att.bookmarked;
    const prevStatus = att.review_status;

    if (isInMistakeBook(att)) {
      // Remove from mistake book & mark dismissed so earlier wrong MCQ won't auto-re-add
      att.bookmarked = false;
      att.review_status = "dismissed";
      sync.scheduleSaveAttempt(q, att, { immediate: true });
      showToast("已移出錯題本", () => {
        att.bookmarked = prevBookmark;
        att.review_status = prevStatus;
        sync.scheduleSaveAttempt(q, att, { immediate: true });
        if (onAfter) onAfter();
      });
    } else {
      att.bookmarked = true;
      att.review_status = "needs_review";
      sync.scheduleSaveAttempt(q, att, { immediate: true });
      showToast("已加入錯題本");
    }
    if (onAfter) onAfter();
  }

  function markQuestionMastered(q, onAfter, { toastText = "已標記為「已攻克」" } = {}) {
    if (sync.isViewingStudent()) return;
    const att = getAttempt(q);
    const prevBookmark = att.bookmarked;
    const prevStatus = att.review_status;
    att.bookmarked = false;
    att.review_status = "mastered";
    sync.scheduleSaveAttempt(q, att, { immediate: true });
    showToast(toastText, () => {
      att.bookmarked = prevBookmark;
      att.review_status = prevStatus;
      sync.scheduleSaveAttempt(q, att, { immediate: true });
      if (onAfter) onAfter();
    });
    if (onAfter) onAfter();
  }

  // --------------------------------------------------------------------------
  // Last-Progress Shortcut Tracker (Local Instant Pointer + Cloud Fallback)
  // --------------------------------------------------------------------------
  function recordLastProgress(q) {
    if (!q || !sync?.user || sync.isViewingStudent()) return;
    const entry = {
      questionId: q.id,
      subjectId: q.subject_id,
      chapterId: q.chapter_id,
      rowId: q.row_id,
      updatedAt: new Date().toISOString()
    };
    sync.writeLocalJson("last_progress", entry);
    window.OfflineStore?.setKV(`last_progress::${sync.user.id}`, entry);
  }

  // 考卷也算「上次進度」：開考卷、交卷、在考卷上寫字或訂正時都記下這份考卷，
  // 首頁捷徑就回到整張考卷，不會跳到考卷裡某一題的單題練習。
  function recordExamProgress(exam, session) {
    if (!exam || !session || !sync?.user || sync.isViewingStudent()) return;
    const entry = {
      kind: "exam",
      examId: exam.id,
      clientSessionId: session.client_session_id || null,
      subjectId: exam.subject_id,
      status: session.status || "",
      updatedAt: new Date().toISOString()
    };
    sync.writeLocalJson("last_progress", entry);
    window.OfflineStore?.setKV(`last_progress::${sync.user.id}`, entry);
  }

  function isExamShown(ex, visibleSubIds) {
    if (!ex || !visibleSubIds.has(ex.subject_id)) return false;
    return sync.getVisibleMockExams(ex.subject_id).some((x) => x.id === ex.id);
  }

  // 只考卷才有的題目（is_exam_only）在章節裡找不到，捷徑改回到含這題的考卷。
  function examContainingQuestion(qid, visibleSubIds) {
    const exams = (sync.catalog.mockExams || []).filter((ex) => isExamShown(ex, visibleSubIds));
    return exams.find((ex) => sync.mockExamQuestionIds(ex).includes(String(qid))) || null;
  }

  function resolveLastProgress(visibleSubIds) {
    const candidates = [];

    // 1. Local exact last-viewed question or exam (only for self, not teacher inspecting student)
    let localExamQids = null;
    if (!sync.isViewingStudent()) {
      const local = sync.readLocalJson("last_progress", null);
      if (local?.kind === "exam" && local.examId) {
        const ex = sync.catalog.byMockExamId?.get(local.examId);
        if (isExamShown(ex, visibleSubIds)) {
          // 交卷時錯題會自動收進錯題本，那些存檔比這筆紀錄晚一點點，不能拿來蓋掉考卷。
          localExamQids = new Set(sync.mockExamQuestionIds(ex));
          candidates.push({
            kind: "exam",
            exam: ex,
            clientSessionId: local.clientSessionId || null,
            status: local.status || "",
            updatedAt: local.updatedAt || "",
            ts: new Date(local.updatedAt || 0).getTime() || 0
          });
        }
      } else if (local?.questionId) {
        const q = sync.catalog.byQuestionId.get(local.questionId);
        if (q && q.is_active !== false && sync.isQuestionShown(q) && visibleSubIds.has(q.subject_id)) {
          candidates.push({ q, updatedAt: local.updatedAt || "", ts: new Date(local.updatedAt || 0).getTime() || 0 });
        }
      }
    }

    // 2. Cloud cross-device fallback: most recently updated attempt in state.attempts
    let latestAtt = null;
    let latestTs = -1;
    for (const att of Object.values(state.attempts || {})) {
      // student_updated_at: only the student's own saves move it, so the teacher's
      // marking doesn't become the student's "last progress".
      const at = att?.student_updated_at || att?.updated_at;
      if (!att?.question_id || !at) continue;
      const q = sync.catalog.byQuestionId.get(att.question_id);
      if (!q || q.is_active === false || !sync.isQuestionShown(q) || !visibleSubIds.has(q.subject_id)) continue;
      if (q.is_exam_only && !isInMistakeBook(att)) continue;
      if (localExamQids && localExamQids.has(String(q.id))) continue;
      const ts = new Date(at).getTime();
      if (!Number.isNaN(ts) && ts > latestTs) {
        latestTs = ts;
        latestAtt = { q, updatedAt: at, ts };
      }
    }
    if (latestAtt) candidates.push(latestAtt);

    if (!candidates.length) return null;
    candidates.sort((a, b) => b.ts - a.ts);
    const best = candidates[0];
    if (best.kind === "exam") return best;
    const q = best.q;
    if (q.is_exam_only) {
      const ex = examContainingQuestion(q.id, visibleSubIds);
      if (ex) return { kind: "exam", exam: ex, clientSessionId: null, status: "", updatedAt: best.updatedAt, ts: best.ts };
    }
    const ch = sync.catalog.byChapterId.get(q.chapter_id);
    const row = sync.catalog.byRowId.get(q.row_id);
    const rowIdx = ch ? ch.rows.findIndex((r) => r.id === q.row_id) : -1;
    const variantIdx = (rowIdx >= 0 && ch.rows[rowIdx])
      ? ch.rows[rowIdx].questions.findIndex((x) => x.id === q.id)
      : -1;
    return {
      q,
      ch,
      row,
      rowIdx,
      variantIdx,
      updatedAt: best.updatedAt
    };
  }

  async function jumpToLastProgress(target) {
    if (target?.kind === "exam") {
      await mockExam?.openFromShortcut(target.exam.id, target.clientSessionId);
      return;
    }
    if (!target?.q) return;
    const { q, ch, rowIdx, variantIdx } = target;
    state.currentSubjectId = q.subject_id;
    if (ch && rowIdx >= 0 && variantIdx >= 0) {
      await openChapterWorkspace(ch.id, rowIdx, variantIdx, "subjects");
    } else {
      await openPlaylistWorkspace([q], 0, "subjects", { isMistakeMode: false });
    }
  }

  // --------------------------------------------------------------------------
  // Layer 2: Subject Hub (Always lands here even with 1 subject!)
  // --------------------------------------------------------------------------
  async function openSubjectHub() {
    updateTeacherBanners();
    await sync.loadCatalog();
    state.attempts = await sync.loadAttemptMetadata();
    renderSubjectHub();
    showView("subjects");
  }

  // Whose screen this is: the student being viewed, or the signed-in account.
  function currentAccountLook(fallbackName) {
    const AS = window.AppSettings;
    const viewing = Boolean(sync?.isViewingStudent?.());
    const stu = viewing ? (sync.students.find((s) => s.id === sync.viewingStudentId) || {}) : null;
    const look = viewing
      ? (AS?.lookOf ? AS.lookOf(stu) : null)
      : (AS?.getProfileLook ? AS.getProfileLook() : null);
    const name = look?.displayName
      || fallbackName
      || (viewing ? stu.display_name : (sync?.profile?.display_name || sync?.profile?.email))
      || "";
    return { viewing, name, avatarData: look?.avatarData || "" };
  }

  function paintAvatarEl(avatarEl, look) {
    if (!avatarEl) return;
    avatarEl.classList.toggle("has-img", Boolean(look.avatarData));
    if (look.avatarData) {
      avatarEl.innerHTML = `<img src="${F.escapeHtml(look.avatarData)}" alt="">`;
    } else {
      avatarEl.textContent = Array.from(String(look.name).trim())[0] || "我";
    }
  }

  // The round avatar button at the right end of every top bar: the account's photo
  // from 設定, or the name's first character.
  function paintProfileEntryAvatar(fallbackName) {
    if (!sync?.user) return;
    const look = currentAccountLook(fallbackName);
    document.querySelectorAll(".avatar-menu-btn .profile-entry-avatar").forEach((el) => paintAvatarEl(el, look));
    // 頭貼換人時，右上角的代幣也要換成同一個人的（看學員時是學員的，回來是自己的）。
    // The token code is declared further down, so guard against running before it exists.
    try {
      paintAvatarCoins();
      if (tokenState.userId !== tokenTargetUserId()) refreshTokens({ quiet: true });
    } catch (_) {}
  }
  window.addEventListener("app-settings-changed", (e) => {
    if (e.detail?.key !== "profile" && e.detail?.key !== "*") return;
    if (!sync?.user) return;
    paintProfileEntryAvatar(sync.profile?.display_name || "");
    if (state.view === "profile" && !sync.isViewingStudent()) profilePage?.render?.();
  });

  // ---- 左側選單（學生畫面）：只掛在列表類畫面，作答與考卷畫面沒有，所以不會蓋到題目和筆的工具列 ----
  const DRAWER_HOST_VIEWS = ["viewSubjects", "viewChapters", "viewFilter", "viewExams", "viewPast", "viewProfile", "viewVocab"];
  const MENU_ICON = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round"><line x1="4" y1="6" x2="20" y2="6"></line><line x1="4" y1="12" x2="20" y2="12"></line><line x1="4" y1="18" x2="20" y2="18"></line></svg>';

  function initAppDrawer() {
    const drawer = document.getElementById("appDrawer");
    const backdrop = document.getElementById("appDrawerBackdrop");
    if (!drawer || drawer.dataset.bound === "1") return;
    drawer.dataset.bound = "1";
    DRAWER_HOST_VIEWS.forEach((id) => {
      const group = document.querySelector(`#${id} .topbar .brand-group`);
      if (!group || group.querySelector(".app-menu-btn")) return;
      const b = document.createElement("button");
      b.type = "button";
      b.className = "btn icon-only app-menu-btn";
      b.title = "選單";
      b.setAttribute("aria-label", "開啟選單");
      b.innerHTML = MENU_ICON;
      b.addEventListener("click", openAppDrawer);
      group.prepend(b);
    });
    backdrop?.addEventListener("click", closeAppDrawer);
    document.getElementById("appDrawerCloseBtn")?.addEventListener("click", closeAppDrawer);
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape" && drawer.classList.contains("open")) closeAppDrawer();
    });
    drawer.addEventListener("click", (e) => {
      const btn = e.target.closest("button");
      if (!btn || btn.id === "appDrawerCloseBtn") return;
      const go = btn.dataset.go;
      // 設定、登出有自己的處理；這裡只負責把選單收起來
      if (!go) { if (!btn.classList.contains("logout-btn")) closeAppDrawer(); return; }
      window.withButtonLoading(btn, async () => {
        closeAppDrawer();
        await drawerGo(go);
      });
    });
    document.querySelectorAll(".app-settings-btn").forEach((btn) => {
      btn.addEventListener("click", () => window.AppSettings?.open?.());
    });
  }

  // ---- 右上角頭貼選單：切換身份、深淺色、設定、登出 ----
  // 每個頁面的右上角只剩狀態圓點和頭貼；按頭貼打開這個小選單。考卷作答中不放
  // 會離開考卷的項目（個人資料、切換身份、登出），避免一按就離開正在寫的考卷。
  let avatarMenuAnchor = null;
  let avatarCoinHold = null; // 硬幣飛行中頭貼右上角先留著舊的代幣數字

  function initAvatarMenu() {
    const menu = document.getElementById("avatarMenu");
    if (!menu || menu.dataset.bound === "1") return;
    menu.dataset.bound = "1";
    document.querySelectorAll(".view-screen:not(#viewLogin) .topbar-actions").forEach((bar) => {
      if (bar.querySelector(".avatar-menu-btn")) return;
      const b = document.createElement("button");
      b.type = "button";
      b.className = "profile-entry-btn avatar-menu-btn";
      b.title = "帳號選單";
      b.setAttribute("aria-label", "帳號選單");
      b.setAttribute("aria-haspopup", "menu");
      b.setAttribute("aria-expanded", "false");
      b.innerHTML = '<span class="profile-entry-avatar" aria-hidden="true"></span>'
        + '<span class="avatar-coin hidden" aria-hidden="true"><span class="avatar-coin-icon"></span><span class="avatar-coin-num"></span></span>';
      b.addEventListener("click", (e) => {
        e.stopPropagation();
        toggleAvatarMenu(b);
      });
      bar.appendChild(b);
    });
    paintProfileEntryAvatar();
    paintAvatarCoins();
    menu.addEventListener("click", (e) => {
      const btn = e.target.closest("button");
      if (!btn || !menu.contains(btn)) return;
      if (btn.dataset.themeMode) {
        setThemeModeFromMenu(btn.dataset.themeMode);
        return;
      }
      // 登出有自己的處理（離線時會擋下來），選單先留著讓按鈕顯示處理中
      if (btn.classList.contains("logout-btn")) return;
      closeAvatarMenu();
      if (btn.id === "avatarMenuProfileBtn") {
        if (state.view === "examPaper") return;
        if (state.view === "admin") {
          sync.viewingStudentId = null;
          profilePage?.open({ origin: "admin" });
        } else {
          profilePage?.open({ origin: "subjects" });
        }
        return;
      }
      if (btn.id === "avatarMenuShopBtn") {
        if (state.view !== "examPaper") openShop();
        return;
      }
      if (btn.id === "avatarMenuSwitchBtn") {
        if (state.view === "admin") document.getElementById("adminToPracticeBtn")?.click();
        else drawerGo("admin");
      }
      // 設定：.app-settings-btn 自己會打開設定頁
    });
    document.addEventListener("click", (e) => {
      if (menu.classList.contains("hidden")) return;
      if (!menu.contains(e.target) && !e.target.closest(".avatar-menu-btn")) closeAvatarMenu();
    });
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape") closeAvatarMenu();
    });
    window.addEventListener("resize", closeAvatarMenu);
    window.addEventListener("qb-theme-mode", markAvatarMenuTheme);
  }

  function setThemeModeFromMenu(mode) {
    const AS = window.AppSettings;
    if (AS?.set) {
      AS.set("themeMode", mode);
      window.dispatchEvent(new CustomEvent("qb-theme-mode", { detail: { mode } }));
    } else {
      applyTheme(mode === "dark" ? "dark" : "light", { userChoice: true });
    }
    markAvatarMenuTheme();
  }

  function markAvatarMenuTheme() {
    const mode = window.AppSettings?.themeMode?.()
      || document.documentElement.getAttribute("data-theme")
      || "light";
    document.querySelectorAll("#avatarMenu [data-theme-mode]").forEach((b) => {
      const on = b.dataset.themeMode === mode;
      b.classList.toggle("active", on);
      b.setAttribute("aria-pressed", on ? "true" : "false");
    });
  }

  function fillAvatarMenu() {
    const look = currentAccountLook();
    const inExam = state.view === "examPaper";
    paintAvatarEl(document.getElementById("avatarMenuAvatar"), look);
    document.getElementById("avatarMenuName").textContent = look.name || "我";
    document.getElementById("avatarMenuSub").textContent = inExam
      ? (sync.user?.email || "")
      : (look.viewing ? "學員個人資料" : "個人資料");
    const head = document.getElementById("avatarMenuProfileBtn");
    head.disabled = inExam;
    head.title = inExam ? "" : "個人資料";
    const switchBtn = document.getElementById("avatarMenuSwitchBtn");
    const canSwitch = Boolean(sync.isTeacher()) && !inExam;
    switchBtn.classList.toggle("hidden", !canSwitch);
    document.getElementById("avatarMenuSwitchText").textContent = state.view === "admin"
      ? "切換到答題畫面"
      : (look.viewing ? "返回管理後台" : "切換到管理後台");
    document.querySelector("#avatarMenu .logout-btn")?.classList.toggle("hidden", inExam);
    document.getElementById("avatarMenuShopBtn")?.classList.toggle("hidden", inExam);
    paintShopCoin();
    markAvatarMenuTheme();
  }

  function toggleAvatarMenu(btn) {
    const menu = document.getElementById("avatarMenu");
    if (!menu || !btn) return;
    if (!menu.classList.contains("hidden") && avatarMenuAnchor === btn) {
      closeAvatarMenu();
      return;
    }
    closeAvatarMenu();
    closeSyncPopover();
    closeAppDrawer();
    avatarMenuAnchor = btn;
    btn.setAttribute("aria-expanded", "true");
    fillAvatarMenu();
    menu.classList.remove("hidden");
    const rect = btn.getBoundingClientRect();
    menu.style.top = `${Math.max(12, rect.bottom + 8)}px`;
    anchorPopoverX(menu, rect);
  }

  function closeAvatarMenu() {
    const menu = document.getElementById("avatarMenu");
    if (menu) menu.classList.add("hidden");
    if (avatarMenuAnchor) {
      avatarMenuAnchor.setAttribute("aria-expanded", "false");
      avatarMenuAnchor = null;
    }
  }

  async function drawerGo(go) {
    if (go === "subjects") return openSubjectHub();
    if (go === "mistakes") return openFilterExplorer({ originView: "subjects", scopeSubjectId: null, presetMistakes: true });
    if (go === "exams") return mockExam?.openLobby({ originView: "subjects", subjectId: null });
    if (go === "past") return openPastPapers();
    if (go === "filter") return openFilterExplorer({ originView: "subjects", scopeSubjectId: null, presetMistakes: false });
    if (go === "vocab") return vocabPage?.open();
    if (go === "profile") return profilePage?.open({ origin: "subjects" });
    if (go === "shop") return openShop();
    if (go === "news") return openReleaseNotes();
    if (go === "admin") {
      if (!sync.requireOnline("開啟管理儀表板")) return;
      sync.viewingStudentId = null;
      showView("admin");
      return admin.open();
    }
    if (go === "newStudent") {
      if (!sync.isTeacher() || !sync.requireOnline("新增學員")) return;
      sync.viewingStudentId = null;
      showView("admin");
      return admin.openNewStudent();
    }
  }

  function drawerActiveKey() {
    const inPast = sync.isPastPaperSubject(state.currentSubjectId);
    if (state.view === "past" || (state.view === "chapters" && inPast)) return "past";
    if (state.view === "subjects" || state.view === "chapters") return "subjects";
    if (state.view === "filter") return state.filterIsMistakes ? "mistakes" : "filter";
    if (state.view === "vocab") return "vocab";
    if (state.view === "exams") return sync.isPastPaperSubject(mockExam?.lobbySubjectId) ? "past" : "exams";
    if (state.view === "profile") return "profile";
    return "";
  }

  function openAppDrawer() {
    const drawer = document.getElementById("appDrawer");
    if (!drawer) return;
    const AS = window.AppSettings;
    const viewing = sync.isViewingStudent();
    const stu = viewing ? (sync.students.find((s) => s.id === sync.viewingStudentId) || {}) : null;
    const look = viewing ? (AS?.lookOf ? AS.lookOf(stu) : null) : (AS?.getProfileLook ? AS.getProfileLook() : null);
    const name = look?.displayName || (viewing ? stu.display_name : sync.profile?.display_name) || "我";
    const avatarEl = document.getElementById("appDrawerAvatar");
    if (avatarEl) {
      avatarEl.classList.toggle("has-img", Boolean(look?.avatarData));
      if (look?.avatarData) avatarEl.innerHTML = `<img src="${F.escapeHtml(look.avatarData)}" alt="">`;
      else avatarEl.textContent = Array.from(String(name).trim())[0] || "我";
    }
    document.getElementById("appDrawerName").textContent = name;
    document.getElementById("appDrawerSub").textContent = viewing ? "正在看這位學員的畫面" : (sync.user?.email || "");
    document.getElementById("appDrawerSwitch")?.classList.toggle("hidden", !sync.isTeacher());
    document.getElementById("appDrawerStudents")?.classList.toggle("hidden", !sync.isTeacher());
    drawer.querySelector('[data-go="vocab"]')?.classList.toggle("hidden", !vocabEntryVisible());
    const active = drawerActiveKey();
    drawer.querySelectorAll("[data-go]").forEach((b) => b.classList.toggle("active", b.dataset.go === active));
    closeSyncPopover();
    document.getElementById("appDrawerBackdrop").hidden = false;
    drawer.classList.add("open");
    drawer.setAttribute("aria-hidden", "false");
    document.body.classList.add("app-drawer-open");
  }

  function closeAppDrawer() {
    const drawer = document.getElementById("appDrawer");
    if (!drawer || !drawer.classList.contains("open")) return;
    drawer.classList.remove("open");
    drawer.setAttribute("aria-hidden", "true");
    const bd = document.getElementById("appDrawerBackdrop");
    if (bd) bd.hidden = true;
    document.body.classList.remove("app-drawer-open");
  }

  function renderSubjectHub() {
    // 科目: curriculum subjects only. 歷屆試題 subjects have their own page, reached
    // from the 練習 cards; the practice counts below still cover every visible subject.
    const allSubjects = sync.getVisibleSubjects();
    const subjects = sync.getVisibleCurriculumSubjects();
    const who = sync.isViewingStudent()
      ? (sync.students.find((s) => s.id === sync.viewingStudentId)?.display_name || "學員")
      : (sync.profile?.display_name || sync.profile?.email || "");
    document.getElementById("subHubUserText").textContent = `目前帳號：${who}`;
    paintProfileEntryAvatar(who);

    const visibleSubIds = new Set(allSubjects.map((s) => s.id));
    const scopedQs = (sync.catalog.activeQuestions || []).filter((q) => visibleSubIds.has(q.subject_id));
    const allScopedQs = (sync.catalog.allActiveQuestions || scopedQs).filter((q) => visibleSubIds.has(q.subject_id));
    const mistakeCount = allScopedQs.filter((q) => isInMistakeBook(state.attempts[q.id])).length;
    const visibleExams = sync.getVisibleMockExams(null, { includePast: false });
    const pastSubjects = sync.getVisiblePastSubjects();
    const pastExams = pastSubjects.flatMap((s) => sync.getVisibleMockExams(s.id));
    const pastOpen = pastSubjects.some((s) => sync.visibleChapters(s).some(chapterHasQuestions));

    renderFeedbackCard(allScopedQs);
    announceNewFeedback(allScopedQs);
    sync.markFeedbackSeen([]).catch(() => {});
    if (!sync.isViewingStudent()) window.AppSettings?.attachAccount?.();

    // Render "Resume Last Progress" 1-tap shortcut card when history exists
    const resumeWrap = document.getElementById("resumeProgressWrap");
    if (resumeWrap) {
      const lastTarget = resolveLastProgress(visibleSubIds);
      if (lastTarget?.kind === "exam") {
        const { exam, status, updatedAt } = lastTarget;
        const headingLabel = sync.isViewingStudent() ? "跳至學員上次進度" : "上次進度";
        const kindText = sync.isPastPaperSubject(exam.subject_id) ? "歷屆試題" : "模擬考卷";
        const statusBadge = status === "submitted"
          ? `<span class="badge ok">已交卷</span>`
          : status === "in_progress" ? `<span class="badge info">寫到一半</span>` : "";
        const timeText = updatedAt ? `最後練習 ${F.formatShortDate(updatedAt)}` : "";
        resumeWrap.classList.remove("hidden");
        resumeWrap.innerHTML = `
          <button type="button" class="resume-card" id="resumeProgressBtn">
            <div class="resume-card-left">
              <div class="resume-icon" aria-hidden="true">
                <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor"><polygon points="6 4 20 12 6 20 6 4"></polygon></svg>
              </div>
              <div style="min-width:0;">
                <div class="resume-eyebrow">
                  <span class="badge dark">${headingLabel}</span>
                  <span>${kindText}</span>
                  ${statusBadge}
                </div>
                <div class="resume-title">${F.escapeHtml(exam.title || "")}</div>
                ${timeText ? `<div class="resume-sub">${F.escapeHtml(timeText)}</div>` : ""}
              </div>
            </div>
            <span class="resume-cta">
              <span>回到考卷</span>
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12h14"></path><path d="m12 5 7 7-7 7"></path></svg>
            </span>
          </button>`;
        const resumeBtn = document.getElementById("resumeProgressBtn");
        resumeBtn?.addEventListener("click", () => {
          window.withButtonLoading(resumeBtn, () => jumpToLastProgress(lastTarget));
        });
      } else if (lastTarget) {
        const { q, ch, row, updatedAt } = lastTarget;
        const statusMeta = getQuestionStatusMeta(state.attempts[q.id]);
        const timeText = updatedAt ? `最後練習 ${F.formatShortDate(updatedAt)}` : "";
        const headingLabel = sync.isViewingStudent() ? "跳至學員上次進度" : "上次進度";
        // 跟目錄一樣的編號：第幾組・組名・組內第幾題
        const rowNum = row && Array.isArray(ch?.rows) ? ch.rows.indexOf(row) + 1 : 0;
        const qNum = row && Array.isArray(row.questions) ? row.questions.findIndex((x) => x.id === q.id) + 1 : 0;
        const resumeTitle = rowNum > 0 && qNum > 0
          ? `${rowNum}. ${row.title || ""}・第 ${qNum} 題`
          : `${q.label || ""}${row?.title ? `・${row.title}` : ""}`;
        resumeWrap.classList.remove("hidden");
        resumeWrap.innerHTML = `
          <button type="button" class="resume-card" id="resumeProgressBtn">
            <div class="resume-card-left">
              <div class="resume-icon" aria-hidden="true">
                <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor"><polygon points="6 4 20 12 6 20 6 4"></polygon></svg>
              </div>
              <div style="min-width:0;">
                <div class="resume-eyebrow">
                  <span class="badge dark">${headingLabel}</span>
                  <span>${F.escapeHtml(ch?.code && !String(ch?.title || "").startsWith(ch.code) ? `${ch.code} ${ch?.title || ""}` : (ch?.title || ""))}</span>
                  <span class="${statusMeta.cls ? `badge ${statusMeta.cls}` : "badge"}">${statusMeta.text}</span>
                </div>
                <div class="resume-title">${F.escapeHtml(resumeTitle)}</div>
                ${timeText ? `<div class="resume-sub">${F.escapeHtml(timeText)}</div>` : ""}
              </div>
            </div>
            <span class="resume-cta">
              <span>繼續練習</span>
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12h14"></path><path d="m12 5 7 7-7 7"></path></svg>
            </span>
          </button>`;
        const resumeBtn = document.getElementById("resumeProgressBtn");
        resumeBtn?.addEventListener("click", () => {
          window.withButtonLoading(resumeBtn, () => jumpToLastProgress(lastTarget));
        });
      } else {
        resumeWrap.classList.add("hidden");
        resumeWrap.innerHTML = "";
      }
    }

    document.getElementById("subjectQuickStrip").innerHTML = `
      <button type="button" class="quick-card" id="subMistakeCard">
        <div class="quick-card-left">
          <div class="quick-icon" style="color:var(--warn);">${STAR_FILLED}</div>
          <div>
            <div class="quick-title">錯題本</div>
            <div class="quick-sub">所有科目的待複習題目，集中重練與對照筆跡</div>
          </div>
        </div>
        <div class="quick-count-wrap"><div class="quick-count">${mistakeCount}</div><div class="quick-count-note">全部科目</div></div>
      </button>
      <button type="button" class="quick-card" id="subExamsCard">
        <div class="quick-card-left">
          <div class="quick-icon" style="color:var(--info);">
            <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 5H7a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2h-2"></path><rect width="6" height="4" x="9" y="3" rx="1"></rect><path d="m9 14 2 2 4-4"></path></svg>
          </div>
          <div>
            <div class="quick-title">模擬考</div>
            <div class="quick-sub">各科的限時考卷・交卷自動計分</div>
          </div>
        </div>
        <div class="quick-count-wrap"><div class="quick-count">${visibleExams.length}</div><div class="quick-count-note">全部科目</div></div>
      </button>
      <button type="button" class="quick-card" id="subPastCard">
        <div class="quick-card-left">
          <div class="quick-icon" style="color:var(--ok);">${PAST_ICON}</div>
          <div>
            <div class="quick-title">歷屆試題</div>
            <div class="quick-sub">大考中心歷屆考題・整卷計時或依單元練習</div>
          </div>
        </div>
        <div class="quick-count-wrap">${pastExams.length || pastOpen
          ? `<div class="quick-count">${pastExams.length}</div><div class="quick-count-note">份整卷</div>`
          : `<div class="quick-count-note">還沒開放</div>`}</div>
      </button>
      <button type="button" class="quick-card" id="subFilterCard">
        <div class="quick-card-left">
          <div class="quick-icon">
            <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polygon points="22 3 2 3 10 12.46 10 19 14 21 14 12.46 22 3"></polygon></svg>
          </div>
          <div>
            <div class="quick-title">跨科篩選</div>
            <div class="quick-sub">從所有科目依章節、題型、能力標籤組題練習</div>
          </div>
        </div>
        <div class="quick-count-wrap"><div class="quick-count">${scopedQs.length}</div><div class="quick-count-note">全部科目</div></div>
      </button>
    `;

    // 代幣與成就 live on the profile page now; this only keeps the
    // "獲得 N 代幣" pop-up working when tokens came in since last time.
    refreshTokens();

    const subMistakeEl = document.getElementById("subMistakeCard");
    subMistakeEl.addEventListener("click", () => {
      window.withButtonLoading(subMistakeEl, () => openFilterExplorer({ originView: "subjects", scopeSubjectId: null, presetMistakes: true }));
    });
    const subExamsEl = document.getElementById("subExamsCard");
    subExamsEl.addEventListener("click", () => {
      window.withButtonLoading(subExamsEl, () => mockExam?.openLobby({ originView: "subjects", subjectId: null }));
    });
    const subPastEl = document.getElementById("subPastCard");
    subPastEl.addEventListener("click", () => {
      window.withButtonLoading(subPastEl, () => openPastPapers());
    });
    const subFilterEl = document.getElementById("subFilterCard");
    subFilterEl.addEventListener("click", () => {
      window.withButtonLoading(subFilterEl, () => openFilterExplorer({ originView: "subjects", scopeSubjectId: null, presetMistakes: false }));
    });
    try {
      paintVocabEntry();
      refreshVocabEntry().catch(() => {});
    } catch (_) {}

    renderSubjectGrid(subjects, scopedQs, allScopedQs);
  }

  // 科目 cards with the row of kinds above them (全部、化學、物理…). The row only comes up when
  // there is something to choose: four subjects or more, of two kinds or more. The choice stays
  // until the app is closed; one that no longer fits the subjects shown falls back to 全部.
  const SUBJECT_FILTER_MIN = 4;
  function renderSubjectGrid(subjects, scopedQs, allScopedQs) {
    const grid = document.getElementById("subjectGrid");
    const bar = document.getElementById("subjectKinds");
    const groups = SK.groups(subjects);
    const filterOn = subjects.length >= SUBJECT_FILTER_MIN && groups.length > 1;
    const picked = filterOn && groups.some((g) => g.kind.key === state.subjectKind) ? state.subjectKind : "";
    bar.classList.toggle("hidden", !filterOn);
    const chip = (key, icon, label, count) => `
      <button type="button" class="quick-chip" data-kind="${key}"${key ? ` data-subject-kind="${key}"` : ""} aria-pressed="${key === picked}">
        ${icon ? `<span class="quick-chip-icon" aria-hidden="true">${icon}</span>` : ""}
        <span class="quick-chip-label">${label}</span>
        <span class="quick-chip-count">${count}</span>
      </button>`;
    bar.innerHTML = filterOn
      ? chip("", "", "全部", subjects.length) + groups.map((g) => chip(g.kind.key, SK.svg(g.kind, 16), g.kind.label, g.count)).join("")
      : "";
    bar.querySelectorAll("[data-kind]").forEach((btn) => {
      btn.addEventListener("click", () => {
        // A second tap on the chosen kind goes back to 全部.
        state.subjectKind = btn.dataset.kind === picked ? "" : btn.dataset.kind;
        renderSubjectGrid(subjects, scopedQs, allScopedQs);
        bar.querySelector(`[data-kind="${state.subjectKind}"]`)?.focus({ preventScroll: true });
      });
    });

    if (subjects.length === 0) {
      grid.innerHTML = `<div class="empty-state">目前尚未開放任何科目或尚未匯入題庫，請聯繫管理員設定。</div>`;
      return;
    }

    grid.innerHTML = subjects.filter((sub) => !picked || SK.groupOf(sub).key === picked).map((sub) => {
      const subQs = scopedQs.filter((q) => q.subject_id === sub.id);
      const done = subQs.filter((q) => isAttemptDone(state.attempts[q.id])).length;
      const pct = subQs.length ? Math.round((done / subQs.length) * 100) : 0;
      const subMistakes = allScopedQs.filter((q) => q.subject_id === sub.id && isInMistakeBook(state.attempts[q.id])).length;
      return `
        <article class="hub-card">
          <div class="hub-card-top">
            ${sub.subtitle ? `<span class="badge dark">${F.escapeHtml(sub.subtitle)}</span>` : "<span></span>"}
            <span class="badge">${sync.visibleChapters(sub).length} 章節・${subQs.length} 題</span>
          </div>
          <div class="hub-card-title">${SK.iconHtml(sub)}<h3>${F.escapeHtml(sub.title)}</h3></div>
          <p class="desc">${F.escapeHtml(sub.description || "")}</p>
          <div>
            <div class="progress-track"><div class="progress-fill" style="width:${pct}%"></div></div>
            <div class="progress-meta" style="margin-top:6px;">
              <span>已練習 ${done} / ${subQs.length} 題（${pct}%）</span>
              <span>待複習 ${subMistakes} 題</span>
            </div>
          </div>
          <div class="hub-card-actions">
            <button type="button" class="btn primary enter-sub-btn" data-sub="${F.escapeHtml(sub.id)}">進入章節大廳</button>
          </div>
        </article>`;
    }).join("");

    grid.querySelectorAll(".enter-sub-btn").forEach((btn) => {
      btn.addEventListener("click", () => window.withButtonLoading(btn, () => openChapterHub(btn.dataset.sub)));
    });
  }

  // 設定頁「老師批改好時跳出提醒」: one pop-up per new marking (per device and
  // account), on top of the 老師新批改 card that is always on the home page.
  function announceNewFeedback(questions) {
    if (!sync?.user?.id || sync.isViewingStudent()) return;
    const list = unseenFeedbackQuestions(questions);
    const newest = list.length ? state.attempts[list[0].id]?.teacher_feedback_at : null;
    if (!newest) return;
    const key = `quiz_feedback_notified::${sync.user.id}`;
    let last = null;
    try { last = localStorage.getItem(key); } catch (_) {}
    try { localStorage.setItem(key, newest); } catch (_) {}
    if (last && new Date(last).getTime() >= new Date(newest).getTime()) return;
    if (window.AppSettings && window.AppSettings.get("notifyFeedback") === false) return;
    showToast(`老師批改了 ${list.length} 題，點首頁的「去看批改」就能看`);
  }

  // "老師新批改 N 題": opens the questions the teacher marked that the student
  // hasn't opened since, newest marking first.
  function renderFeedbackCard(questions) {
    let wrap = document.getElementById("feedbackCardWrap");
    if (!wrap) {
      const anchor = document.getElementById("resumeProgressWrap");
      if (!anchor) return;
      wrap = document.createElement("div");
      wrap.id = "feedbackCardWrap";
      wrap.className = "resume-progress-wrap hidden";
      anchor.parentNode.insertBefore(wrap, anchor);
    }
    const list = sync.isViewingStudent() ? [] : unseenFeedbackQuestions(questions);
    if (!list.length) {
      wrap.classList.add("hidden");
      wrap.innerHTML = "";
      return;
    }
    const names = list.slice(0, 3).map((q) => sync.questionPlace(q).full);
    const more = list.length > 3 ? ` 等 ${list.length} 題` : "";
    const newest = state.attempts[list[0].id]?.teacher_feedback_at;
    wrap.classList.remove("hidden");
    wrap.innerHTML = `
      <button type="button" class="resume-card feedback-card" id="feedbackCardBtn">
        <div class="resume-card-left">
          <div class="resume-icon feedback-icon" aria-hidden="true">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20h9"></path><path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4Z"></path></svg>
          </div>
          <div style="min-width:0;">
            <div class="resume-eyebrow">
              <span class="badge err">老師新批改</span>
              ${newest ? `<span>${F.escapeHtml(F.formatShortDate(newest))}</span>` : ""}
            </div>
            <div class="resume-title">老師批改了 ${list.length} 題，你還沒看</div>
            <div class="resume-sub">${F.escapeHtml(names.join("、") + more)}</div>
          </div>
        </div>
        <span class="resume-cta">
          <span>去看批改</span>
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12h14"></path><path d="m12 5 7 7-7 7"></path></svg>
        </span>
      </button>`;
    const btn = document.getElementById("feedbackCardBtn");
    btn?.addEventListener("click", () => {
      window.withButtonLoading(btn, () => openPlaylistWorkspace(list, 0, "subjects", { isMistakeMode: false }));
    });
  }

  // --------------------------------------------------------------------------
  // Tokens（代幣與成就）: the database awards them (supabase/migrations/20261211_tokens.sql);
  // the app only shows the balance, the achievements and why each token was given, on the
  // profile page (js/profile.js). The home page only pops up "獲得 N 代幣" for new ones.
  // --------------------------------------------------------------------------
  const tokenState = { userId: null, data: null, loading: false, seq: 0 };

  // Whose tokens the card shows: the student being viewed, otherwise the signed-in
  // account. Teacher accounts earn tokens under the same rules, so they see their own.
  function tokenTargetUserId() {
    if (sync.isViewingStudent()) return sync.viewingStudentId;
    return sync.user?.id || null;
  }

  // "+30", or "+10～30" when the rule pays by tiers (模考達標).
  function tokenRuleAmountText(rule) {
    // 寫新題：答對與答錯給的不一樣
    const wrong = Number(rule?.params?.wrong_tokens);
    if (rule?.params?.wrong_tokens !== undefined && Number.isFinite(wrong)) {
      return `答對 +${Number(rule?.tokens) || 0}・答錯 +${wrong}`;
    }
    const tiers = Array.isArray(rule?.params?.tiers) ? rule.params.tiers : [];
    const amounts = tiers.map((t) => Number(t.tokens)).filter((n) => Number.isFinite(n) && n > 0);
    if (amounts.length > 1) return `+${Math.min(...amounts)}～${Math.max(...amounts)}`;
    if (amounts.length === 1) return `+${amounts[0]}`;
    return `+${Number(rule?.tokens) || 0}`;
  }

  function tokenBalance(data) {
    return (data?.ledger || []).reduce((sum, row) => sum + (Number(row.amount) || 0), 0);
  }

  function tokenEntryText(row, rulesByCode) {
    const d = row.detail || {};
    if (!row.rule_code) return { title: "老師調整", sub: d.reason || "" };
    const rule = rulesByCode.get(row.rule_code);
    const title = rule?.title || row.rule_code;
    let sub = "";
    if (row.question_id) {
      const q = sync.catalog.byQuestionId?.get(row.question_id);
      sub = q ? sync.questionPlace(q).full : "";
    } else if (row.rule_code === "exam_score") {
      const ex = sync.catalog.byMockExamId?.get(d.exam_id);
      sub = `${ex?.title || "模考"} 得分率 ${d.pct ?? "-"}%（達 ${d.tier_pct ?? "-"}% 級距）`;
    } else if (row.rule_code === "beat_self") {
      const ex = sync.catalog.byMockExamId?.get(d.exam_id);
      const prev = sync.catalog.byMockExamId?.get(d.prev_exam_id);
      sub = `${ex?.title || "模考"} 得分率 ${d.pct ?? "-"}%，上一份 ${prev?.title ? `${prev.title} ` : ""}${d.prev_pct ?? "-"}%`;
    } else if (row.rule_code === "steady_week") {
      const wk = String(d.week || "").slice(5).replace("-", "/");
      sub = `${wk} 那週練習 ${d.days ?? "-"} 天${d.grace ? "（用掉本月補簽）" : ""}`;
    }
    if (row.rule_code === "prize_buy") sub = d.name ? `「${d.name}」` : "";
    if (row.rule_code === "answer_question" && typeof d.correct === "boolean") {
      const mark = d.correct ? "答對" : "答錯";
      sub = sub ? `${sub}・${mark}` : mark;
    }
    if (d.backfill) sub = sub ? `${sub}（依過去紀錄補發）` : "依過去紀錄補發";
    return { title, sub };
  }

  // 成就 on the profile page: every active rule, what it pays and how often it was earned.
  function tokenAchievementsHtml(data) {
    const rules = (data?.rules || []).filter((r) => r.is_active !== false && (r.code !== "vocab_daily" || vocabRuleVisible()));
    if (!rules.length) return "";
    const earnedCount = new Map();
    for (const row of data.ledger || []) {
      if (row.rule_code && Number(row.amount) > 0) earnedCount.set(row.rule_code, (earnedCount.get(row.rule_code) || 0) + 1);
    }
    return `
      <div class="token-rules">
        ${rules.map((r) => {
          const n = earnedCount.get(r.code) || 0;
          return `
            <div class="token-rule ${n ? "earned" : ""}">
              <div class="token-rule-top">
                <strong>${F.escapeHtml(r.title)}</strong>
                <span class="badge ${n ? "ok" : ""}">${tokenRuleAmountText(r)}</span>
              </div>
              <div class="token-rule-desc">${F.escapeHtml(r.description || "")}</div>
              <div class="token-rule-count">${n ? `已達成 ${n} 次` : "還沒達成"}</div>
            </div>`;
        }).join("")}
      </div>`;
  }

  // Tokens the coin animation already showed, so the "獲得 N 代幣" pop-up doesn't
  // announce the same ones again.
  function shownTokenIds(uid) {
    try {
      const arr = JSON.parse(localStorage.getItem(`quiz_tokens_shown::${uid}`) || "[]");
      return new Set((Array.isArray(arr) ? arr : []).map(Number));
    } catch (_) {
      return new Set();
    }
  }

  function markTokenShown(uid, id) {
    const n = Number(id);
    if (!uid || !Number.isFinite(n)) return;
    const ids = [...shownTokenIds(uid), n].slice(-200);
    try { localStorage.setItem(`quiz_tokens_shown::${uid}`, JSON.stringify(ids)); } catch (_) {}
  }

  // 寫題拿到代幣：答對時綠點炸開後，一枚「+2」金幣從選項飛進頭貼旁的代幣數字，
  // 數字跳成新總數；答錯 +1 是小一號的灰色硬幣。只看資料庫有沒有真的為這次存檔
  // 發 answer_question 代幣（同一題一輩子只給一次），不自己猜。
  function sleep(ms) {
    return new Promise((r) => setTimeout(r, ms));
  }

  function visibleAvatarButton() {
    const vh = window.innerHeight || document.documentElement.clientHeight;
    return [...document.querySelectorAll(".view-screen .avatar-menu-btn")].find((b) => {
      if (!b.offsetParent) return false;
      const r = b.getBoundingClientRect();
      return r.width > 0 && r.bottom > 0 && r.top < vh;
    }) || null;
  }

  async function celebrateAnswerToken(q, slideEl, savePromise, { originEl = null, originRect = null } = {}) {
    const uid = sync.user?.id;
    if (!uid || sync.isViewingStudent() || !savePromise || typeof savePromise.then !== "function") return;
    const startedAt = performance.now();
    paintRevealCoinBadge(slideEl, q, null);
    let row = null;
    try {
      const savedAt = await savePromise;
      if (!savedAt) return;
      row = await sync.findFreshAnswerToken(q.id, savedAt);
    } catch (err) {
      try { console.warn("[tokens] answer check failed", err); } catch (_) {}
      return;
    }
    const amount = Number(row?.amount) || 0;
    if (!row || amount <= 0) {
      // No coin for the question itself (it gives one only once), but 訂正成功 may have come in.
      refreshTokens().catch(() => {});
      return;
    }
    markTokenShown(uid, row.id);
    // Keep showing the old balance on the avatar until the coin lands on it.
    const shownBefore = currentTokenBalanceText();
    avatarCoinHold = shownBefore === null ? "" : shownBefore;
    // Re-read the balance now (it includes this award); give up on it after a moment.
    await Promise.race([refreshTokens({ quiet: true }).catch(() => {}), sleep(1500)]);

    let after = null;
    if (tokenState.userId === uid && tokenState.data?.available) {
      const ledger = tokenState.data.ledger || (tokenState.data.ledger = []);
      if (!ledger.some((r) => Number(r.id) === Number(row.id))) ledger.push(row);
      after = tokenBalance(tokenState.data);
    }
    if (after !== null) avatarCoinHold = String(after - amount);
    paintAvatarCoins();
    const correct = row.detail?.correct !== false;
    // Correct: let the green dots burst first. Wrong: a short beat is enough.
    const wait = (correct ? 450 : 200) - (performance.now() - startedAt);
    if (wait > 0) await sleep(wait);

    playTokenCoin({ originEl, originRect, amount, correct, before: after === null ? null : after - amount, after });
    paintShopCoin();
  }

  // 每日單字答對：硬幣從按下的選項飛進頭貼旁的代幣數字（js/vocab.js 呼叫）。
  async function celebrateVocabToken({ originEl = null, originRect = null, amount = 0, refKey = "" } = {}) {
    const uid = sync.user?.id;
    if (!uid || sync.isViewingStudent() || !(amount > 0)) return;
    const shownBefore = currentTokenBalanceText();
    avatarCoinHold = shownBefore === null ? "" : shownBefore;
    await Promise.race([refreshTokens({ quiet: true }).catch(() => {}), sleep(1500)]);
    let after = null;
    if (tokenState.userId === uid && tokenState.data?.available) {
      const row = (tokenState.data.ledger || []).find((r) => r.rule_code === "vocab_daily" && r.ref_key === refKey);
      if (row) markTokenShown(uid, row.id);
      after = tokenBalance(tokenState.data);
    }
    if (after !== null) avatarCoinHold = String(after - amount);
    paintAvatarCoins();
    playTokenCoin({ originEl, originRect, amount, correct: true, before: after === null ? null : after - amount, after });
    paintShopCoin();
  }

  // Where the coin starts: the button that was pressed (核對詳解／確定核對／自評鈕).
  // If that button has moved out of view since, start where the finger was, kept on screen.
  function coinStartPoint(originEl, originRect) {
    const vw = window.innerWidth || document.documentElement.clientWidth;
    const vh = window.innerHeight || document.documentElement.clientHeight;
    const inView = (r) => r && r.width > 0 && r.bottom > 0 && r.top < vh && r.right > 0 && r.left < vw;
    let r = null;
    if (originEl && originEl.isConnected && !originEl.classList.contains("hidden")) {
      const cur = originEl.getBoundingClientRect();
      if (inView(cur)) r = cur;
    }
    if (!r && inView(originRect)) r = originRect;
    if (!r && originRect && originRect.width > 0) r = originRect;
    if (!r) return { x: vw / 2, y: vh * 0.6 };
    const x = Math.min(vw - 24, Math.max(24, r.left + r.width / 2));
    const y = Math.min(vh - 24, Math.max(80, r.top + r.height / 2));
    return { x, y };
  }

  // 硬幣落下時，舊的代幣數字往上滑走、新的從下面捲上來（CSS tokenNumRoll），
  // 像計數器一樣（照 Kinetics 的 Number Counter 點子自己寫）。舊數字是一個暫時的小 span，
  // 放在頭貼旁的代幣小膠囊裡，動畫完就拿掉。
  function rollOutOldNumber(badge, num, oldText) {
    if (!oldText || oldText === num.textContent) return;
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches) return;
    if (typeof num.animate !== "function") return;
    const ghost = document.createElement("span");
    ghost.className = "avatar-coin-num-old";
    ghost.setAttribute("aria-hidden", "true");
    ghost.textContent = oldText;
    ghost.style.left = `${num.offsetLeft}px`;
    ghost.style.top = `${num.offsetTop}px`;
    badge.appendChild(ghost);
    try {
      const a = ghost.animate(
        [{ transform: "translateY(0)", opacity: 1 }, { transform: "translateY(-75%)", opacity: 0 }],
        { duration: 220, easing: "cubic-bezier(0.23, 1, 0.32, 1)", fill: "forwards" }
      );
      a.onfinish = () => ghost.remove();
      a.oncancel = () => ghost.remove();
    } catch (_) {
      ghost.remove();
    }
    setTimeout(() => ghost.remove(), 600);
  }

  function playTokenCoin({ originEl, originRect, amount, correct, before, after }) {
    const target = visibleAvatarButton();
    const badge = target?.querySelector(".avatar-coin");
    if (!target || !badge) {
      avatarCoinHold = null;
      paintAvatarCoins();
      showToast(`獲得 ${amount} 代幣：寫新題`);
      return;
    }
    // 頭貼右上角常駐的代幣數字（跟著頭貼按鈕，不另外蓋一層全螢幕的東西）
    const num = badge.querySelector(".avatar-coin-num");
    if (badge.classList.contains("hidden")) {
      num.textContent = before === null ? "" : String(before);
      badge.classList.remove("hidden");
    }

    const land = () => {
      const oldText = num.textContent;
      avatarCoinHold = null;
      paintAvatarCoins();
      if (after === null) num.textContent = num.textContent ? num.textContent : `+${amount}`;
      rollOutOldNumber(badge, num, oldText);
      badge.classList.remove("bump");
      void badge.offsetWidth;
      badge.classList.add("bump");
      target.classList.remove("token-hit");
      void target.offsetWidth;
      target.classList.add("token-hit");
      setTimeout(() => {
        badge.classList.remove("bump");
        target.classList.remove("token-hit");
      }, 900);
    };

    const reduceMotion = window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches;
    if (reduceMotion || typeof document.body.animate !== "function") {
      setTimeout(land, 120);
      return;
    }

    const { x: x0, y: y0 } = coinStartPoint(originEl, originRect);
    const to = badge.querySelector(".avatar-coin-icon").getBoundingClientRect();
    const size = correct ? 44 : 34;
    const x1 = to.left + to.width / 2;
    const y1 = to.top + to.height / 2;
    // Curve rises straight up first, then sweeps sideways into the number. It never goes
    // higher than the number itself, so it stays clear of the status-bar band.
    const cx = x0;
    const cy = Math.min(y0, y1);
    const coin = document.createElement("div");
    coin.className = `token-fly-coin${correct ? "" : " is-grey"}`;
    coin.setAttribute("aria-hidden", "true");
    coin.innerHTML = `<span class="token-fly-label">+${amount}</span>`;
    coin.style.width = `${size}px`;
    coin.style.height = `${size}px`;
    coin.style.left = `${x0 - size / 2}px`;
    coin.style.top = `${y0 - size / 2}px`;
    document.body.appendChild(coin);

    const frames = [];
    const steps = 16;
    for (let i = 0; i <= steps; i += 1) {
      const t = i / steps;
      const x = (1 - t) * (1 - t) * x0 + 2 * (1 - t) * t * cx + t * t * x1 - x0;
      const y = (1 - t) * (1 - t) * y0 + 2 * (1 - t) * t * cy + t * t * y1 - y0;
      // Pops out big on the button, holds a beat, then shrinks into the number.
      const scale = t < 0.1 ? 0.5 + (t / 0.1) * 0.8 : t < 0.25 ? 1.3 - ((t - 0.1) / 0.15) * 0.3 : 1 - (t - 0.25) * (0.55 / 0.75);
      frames.push({ offset: t, transform: `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) scale(${scale.toFixed(3)})`, opacity: t > 0.94 ? 0.7 : 1 });
    }
    let done = false;
    const finish = () => {
      if (done) return;
      done = true;
      coin.remove();
      land();
    };
    try {
      const anim = coin.animate(frames, { duration: correct ? 1100 : 950, easing: "cubic-bezier(0.4, 0, 0.6, 1)", fill: "forwards" });
      anim.onfinish = finish;
      anim.oncancel = finish;
    } catch (_) {
      finish();
    }
    setTimeout(finish, 1800);
  }

  // 核對詳解 button: a small coin badge ("+1~2") while checking this question would still
  // earn the 寫新題 tokens (published, never paid, no earlier real answer). Hidden otherwise.
  function answerWouldPayTokens(q, att, { afterReveal = false } = {}) {
    const uid = sync.user?.id;
    if (!uid || !q || sync.isViewingStudent() || !sync.isQuestionPublished(q)) return false;
    if (att?.is_revealed && !afterReveal) return false;
    if (tokenState.userId !== uid || !tokenState.data?.available) return false;
    const rule = (tokenState.data.rules || []).find((r) => r.code === "answer_question");
    if (!rule || rule.is_active === false) return false;
    if ((tokenState.data.ledger || []).some((r) => r.rule_code === "answer_question" && r.question_id === q.id)) return false;
    if ((Number(att?.attempt_count) || 1) > 1) {
      // An earlier attempt only blocks it if it was really answered.
      const revs = sync.detailCache?.get(`${uid}::${q.id}`)?.revisions;
      if (!Array.isArray(revs)) return false;
      const choice = canAutoMark(q);
      const answered = revs.some((r) => normChoiceList(r.selected_options).length > 0
        || (!choice && typeof r.is_correct === "boolean"));
      if (answered) return false;
    }
    return true;
  }

  // Choice questions only: free-response questions show the coins on the two
  // self-grade buttons instead (我答對了 +2, 這題答錯 +1).
  function revealCoinBadgeHtml(q, att) {
    if (!canAutoMark(q)) return "";
    const pays = answerWouldPayTokens(q, att);
    return `<span class="reveal-coin-badge${pays ? "" : " hidden"}" data-reveal-coin aria-label="可得 1 到 2 代幣"><span class="reveal-coin-dot" aria-hidden="true"></span>+1~2</span>`;
  }

  // Free-response self-grade buttons: "+2" on 我答對了, "+1" on 這題答錯, while grading
  // this question would still earn the 寫新題 tokens. Grading itself pays, so an
  // already-revealed answer still counts here.
  function gradeWouldPayTokens(q, att) {
    if (typeof att?.is_correct === "boolean") return false;
    return answerWouldPayTokens(q, att, { afterReveal: true });
  }

  function gradeCoinBadgeHtml(q, att, amount) {
    const pays = gradeWouldPayTokens(q, att);
    return `<span class="reveal-coin-badge grade-coin-badge${pays ? "" : " hidden"}" data-grade-coin aria-label="可得 ${amount} 代幣"><span class="reveal-coin-dot" aria-hidden="true"></span>+${amount}</span>`;
  }

  function paintRevealCoinBadge(slideEl, q, att) {
    const badge = slideEl?.querySelector(".q-footer [data-reveal-coin]");
    if (badge) badge.classList.toggle("hidden", !(att && answerWouldPayTokens(q, att)));
    const gradePays = !!(att && gradeWouldPayTokens(q, att));
    slideEl?.querySelectorAll("[data-grade-coin]").forEach((b) => b.classList.toggle("hidden", !gradePays));
  }

  function paintRevealCoinBadges() {
    const stack = document.getElementById("questionDocStack");
    if (!stack) return;
    const byId = new Map((getCurrentSlides() || []).map((q) => [q.id, q]));
    stack.querySelectorAll(".q-doc-item[data-qid]").forEach((el) => {
      const q = byId.get(el.dataset.qid);
      if (q) paintRevealCoinBadge(el, q, state.attempts[q.id] || {});
    });
  }

  function setRevealLabel(btn, text) {
    if (!btn) return;
    const label = btn.querySelector("[data-reveal-label]");
    if (label) label.textContent = text;
    else btn.textContent = text;
    btn.querySelector("[data-reveal-coin]")?.classList.add("hidden");
  }

  // Tell the student about tokens earned since they last looked (own account only).
  function announceNewTokens(uid, data) {
    if (sync.isViewingStudent() || !data?.available) return;
    const key = `quiz_tokens_seen::${uid}`;
    const maxId = (data.ledger || []).reduce((m, r) => Math.max(m, Number(r.id) || 0), 0);
    let seen = null;
    try { seen = localStorage.getItem(key); } catch (_) {}
    try { localStorage.setItem(key, String(maxId)); } catch (_) {}
    if (seen === null) return;
    // 設定頁「拿到代幣時跳出提醒」關掉了：照樣記下看過到哪一筆，只是不跳。
    if (window.AppSettings && window.AppSettings.get("notifyTokens") === false) return;
    const shown = shownTokenIds(uid);
    const fresh = (data.ledger || []).filter((r) => (Number(r.id) || 0) > Number(seen) && Number(r.amount) > 0
      && !shown.has(Number(r.id)));
    if (!fresh.length) return;
    const total = fresh.reduce((s, r) => s + (Number(r.amount) || 0), 0);
    const rulesByCode = new Map((data.rules || []).map((r) => [r.code, r]));
    const names = [...new Set(fresh.map((r) => rulesByCode.get(r.rule_code)?.title || "老師調整"))].join("、");
    showToast(`獲得 ${total} 代幣：${names}`);
  }

  async function refreshTokens({ quiet = false } = {}) {
    const uid = tokenTargetUserId();
    if (!uid) return;
    if (tokenState.userId !== uid) {
      tokenState.userId = uid;
      tokenState.data = null;
    }
    if (!sync.checkOnline()) return;
    const seq = ++tokenState.seq;
    try {
      const data = await sync.loadTokenData(uid);
      if (seq !== tokenState.seq || tokenTargetUserId() !== uid) return;
      tokenState.data = data;
      if (!quiet) announceNewTokens(uid, data);
      paintRevealCoinBadges();
      paintAvatarCoins();
    } catch (err) {
      try { console.warn("[tokens] load failed", err); } catch (_) {}
    }
  }

  // A paper's tokens are given by the database when it is handed in: read the balance once the
  // upload is through, so the number on the avatar is right on the marked paper already.
  let paperTokenRun = 0;
  async function refreshTokensAfterPaper(cid) {
    const run = ++paperTokenRun;
    for (let i = 0; i < 40; i += 1) {
      await sleep(500);
      if (run !== paperTokenRun) return;
      if (!sync.pendingExamPayloads?.has(cid)) break;
    }
    await refreshTokens({ quiet: true });
  }

  // --------------------------------------------------------------------------
  // 商店: for now only the token balance and a note that prizes are coming. Prizes,
  // prices and buying come later (Allen is redesigning the items), so no DB use here.
  // --------------------------------------------------------------------------
  function currentTokenBalanceText() {
    const uid = tokenTargetUserId();
    if (!uid || tokenState.userId !== uid || !tokenState.data?.available) return null;
    return String(tokenBalance(tokenState.data));
  }

  // 頭貼右上角常駐的代幣數字（硬幣圖示 + 數字），和頭貼是同一個人：平常是自己的餘額，
  // 看學員作答時是那位學員的餘額（currentTokenBalanceText 只回傳目前這個人載好的數字）。
  // A coin in flight holds the old number (avatarCoinHold, declared by the avatar menu) until it lands;
  // coins only fly on one's own account.
  function paintAvatarCoins() {
    const n = (!sync.isViewingStudent() && avatarCoinHold !== null) ? avatarCoinHold : currentTokenBalanceText();
    document.querySelectorAll(".avatar-menu-btn").forEach((b) => {
      const badge = b.querySelector(".avatar-coin");
      if (!badge) return;
      const show = n !== null && n !== "";
      badge.classList.toggle("hidden", !show);
      b.classList.toggle("has-coin", show);
      const num = badge.querySelector(".avatar-coin-num");
      if (show && num.textContent !== n) num.textContent = n;
      if (show) badge.setAttribute("title", `${n} 代幣`);
    });
  }

  function paintShopCoin() {
    paintAvatarCoins();
    const el = document.getElementById("avatarMenuShopCoin");
    if (!el) return;
    const n = currentTokenBalanceText();
    el.textContent = n === null ? "" : `${n} 代幣`;
  }

  function paintShopBalance() {
    const num = document.getElementById("shopBalance");
    if (num) num.textContent = currentTokenBalanceText() ?? "—";
    const label = document.getElementById("shopBalanceLabel");
    if (label) label.textContent = sync.isViewingStudent() ? "這位學員持有" : "你持有";
    paintShopCoin();
  }

  // 每日單字（js/vocab.js）：還沒開放給學生之前只有老師看得到首頁「練習」裡的入口。
  // 資料庫還沒建表時 sync.loadVocabList 回傳 missing，入口就不出現。
  const vocabEntry = { open: false, missing: null };
  // What this device saw last time, so the card is there with the others instead of pushing them down a second later.
  function recallVocabEntry() {
    if (vocabEntry.missing !== null || !sync?.user) return;
    const seen = sync.readLocalJson("vocab_entry", null);
    if (seen) { vocabEntry.open = !!seen.open; vocabEntry.missing = false; }
  }
  function vocabCountHtml() {
    const today = new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Taipei" });
    const t = sync.readLocalJson("vocab_today", null);
    if (t?.day !== today || !(Number(t.left) < 5)) return `<div class="quick-count">5</div><div class="quick-count-note">題 / 天</div>`;
    if (Number(t.left) > 0) return `<div class="quick-count">${Number(t.left)}</div><div class="quick-count-note">今天還剩</div>`;
    return `<div class="quick-count" style="color:var(--ok);">✓</div><div class="quick-count-note">今天寫完了</div>`;
  }
  function vocabEntryVisible() {
    if (!window.VocabPage || !sync?.user || sync.isViewingStudent()) return false;
    if (vocabEntry.missing !== false) return false;
    return sync.isTeacher() || vocabEntry.open;
  }
  function vocabRuleVisible() {
    return sync?.isTeacher?.() || vocabEntry.open;
  }
  function paintVocabEntry() {
    const strip = document.getElementById("subjectQuickStrip");
    if (!strip) return;
    recallVocabEntry();
    let card = document.getElementById("subVocabCard");
    if (!vocabEntryVisible()) { card?.remove(); return; }
    if (card) return;
    card = document.createElement("button");
    card.type = "button";
    card.className = "quick-card";
    card.id = "subVocabCard";
    card.innerHTML = `
      <div class="quick-card-left">
        <div class="quick-icon" style="color:var(--info);">
          <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m5 8 6 6"></path><path d="m4 14 6-6 2-3"></path><path d="M2 5h12"></path><path d="M7 2h1"></path><path d="m22 22-5-10-5 10"></path><path d="M14 18h6"></path></svg>
        </div>
        <div>
          <div class="quick-title">每日單字</div>
          <div class="quick-sub">英文 7000 單・每天 5 題，答對一題 1 代幣${vocabEntry.open ? "" : "（只有管理員看得到）"}</div>
        </div>
      </div>
      <div class="quick-count-wrap">${vocabCountHtml()}</div>`;
    card.addEventListener("click", () => {
      window.withButtonLoading(card, () => vocabPage?.open());
    });
    strip.prepend(card);
    maybeShowVocabTour();
  }

  // 第一次看到每日單字入口：引導點進去設定提醒時間（每個帳號在每台裝置只出現一次）
  function vocabTourKey() {
    return `quiz_vocab_tour_seen_v1::${sync?.user?.id || ""}`;
  }
  function maybeShowVocabTour() {
    if (!window.UI?.coachmark || !vocabPage?.openWithReminderTour || sync.isViewingStudent()) return;
    try { if (localStorage.getItem(vocabTourKey())) return; } catch (_) { return; }
    setTimeout(async () => {
      const card = document.getElementById("subVocabCard");
      if (state.view !== "subjects" || !card || document.querySelector(".ui-dialog-layer, .ui-coach-layer")) return;
      try { localStorage.setItem(vocabTourKey(), String(Date.now())); } catch (_) { return; }
      card.scrollIntoView?.({ block: "center", behavior: "smooth" });
      await sleep(350);
      const go = await window.UI.coachmark([{
        target: card,
        title: "新功能：每日單字",
        text: "每天 5 題英文單字，答對一題 1 代幣。接下來帶你設定每天幾點提醒你來做。"
      }], { doneText: "帶我設定", skipOnLast: true, skipText: "之後再說" });
      if (go && state.view === "subjects") await vocabPage.openWithReminderTour();
    }, 900);
  }
  async function refreshVocabEntry() {
    if (!sync?.user || !window.VocabPage) return;
    const res = await sync.loadVocabList(window.VocabPage.LIST_ID);
    if (res.offline || res.error) {
      // 剛開 App 登入還沒好時可能讀不到：過幾秒再試一次
      if (!refreshVocabEntry.retried) {
        refreshVocabEntry.retried = true;
        setTimeout(() => { refreshVocabEntry().catch(() => {}); }, 4000);
      }
      return;
    }
    refreshVocabEntry.retried = false;
    const before = JSON.stringify(vocabEntry);
    vocabEntry.missing = !!res.missing;
    vocabEntry.open = !!res.open;
    sync.writeLocalJson("vocab_entry", vocabEntry.missing ? null : { open: vocabEntry.open });
    if (before !== JSON.stringify(vocabEntry)) document.getElementById("subVocabCard")?.remove();
    if (state.view === "subjects") paintVocabEntry();
  }

  // 獎品貨架（js/prizes.js）：目前只有管理員看得到，學生和「看學員作答」時還是「獎品準備中」。
  // 沒有買的功能，也不碰資料庫；「試戴」只記在這台裝置，用來看位置和大小。
  let shopTab = "frame";
  function prizesVisible() {
    return Boolean(window.Prizes) && sync.isTeacher() && !sync.isViewingStudent();
  }

  function paintShopCatalog() {
    const card = document.querySelector("#shopModal .shop-card");
    const box = document.getElementById("shopCatalog");
    const soon = document.querySelector("#shopModal .shop-soon");
    if (!card || !box) return;
    const on = prizesVisible();
    card.classList.toggle("is-catalog", on);
    box.classList.toggle("hidden", !on);
    soon?.classList.toggle("hidden", on);
    if (on) {
      const bal = Number(currentTokenBalanceText());
      window.Prizes.setShopState(ownedPrizes ? { owned: ownedPrizes, balance: Number.isFinite(bal) ? bal : NaN } : null);
    }
    box.innerHTML = on ? window.Prizes.shopHtml(shopTab) : "";
  }

  // 兌換獎品（prize_owned）：null = 還沒開放（資料庫沒加表、離線或讀不到）
  let ownedPrizes = null;
  async function loadOwnedPrizes() {
    if (!prizesVisible()) { ownedPrizes = null; return false; }
    const res = await sync.loadOwnedPrizes();
    const before = ownedPrizes ? [...ownedPrizes].join() : "none";
    ownedPrizes = res.rows ? new Map(res.rows.map((r) => [r.item_id, r.how])) : null;
    const bal = Number(currentTokenBalanceText());
    window.Prizes?.setShopState(ownedPrizes ? { owned: ownedPrizes, balance: Number.isFinite(bal) ? bal : NaN } : null);
    return before !== (ownedPrizes ? [...ownedPrizes].join() : "none");
  }

  async function buyPrize(itemId, btn) {
    const P = window.Prizes;
    if (!P || !prizesVisible()) return;
    const price = P.priceOf(itemId);
    const name = P.nameOf(itemId);
    if (btn?.dataset.pzShort) {
      UI.alert({ title: "代幣不夠", message: `「${name}」要 ${price} 代幣，你現在有 ${currentTokenBalanceText() ?? "—"} 代幣。` });
      return;
    }
    const ok = await UI.confirm({
      title: "兌換獎品",
      message: `用 ${price} 代幣兌換「${name}」？兌換後代幣會扣掉，東西會一直留著。`,
      okText: `兌換（${price} 代幣）`,
      cancelText: "先不要"
    });
    if (!ok) return;
    const res = await sync.buyPrize(itemId);
    if (!res.ok) {
      UI.toastError ? UI.toastError(res.message || "兌換沒有成功") : showToast(res.message || "兌換沒有成功");
      await loadOwnedPrizes();
      paintShopCatalog();
      return;
    }
    showToast(`兌換了「${name}」，剩 ${res.balance} 代幣`);
    await refreshTokens({ quiet: true });
    await loadOwnedPrizes();
    paintShopBalance();
    paintShopCatalog();
    if (state.view === "profile" && !sync.isViewingStudent()) profilePage?.render?.();
    saveMyCard();
  }

  async function openShop(tab) {
    const modal = document.getElementById("shopModal");
    if (!modal) return;
    if (typeof tab === "string" && tab) shopTab = tab;
    closeSyncPopover();
    paintShopBalance();
    paintShopCatalog();
    modal.classList.add("open");
    await refreshTokens({ quiet: true });
    paintShopBalance();
    if (prizesVisible()) {
      await loadOwnedPrizes();
      paintShopCatalog();
    }
  }

  function closeShop() {
    document.getElementById("shopModal")?.classList.remove("open");
  }

  // 名片：同學只看得到名字、頭貼、頭像框、橫幅和最新 3 個徽章（js/prizes.js nameCardHtml）。
  // 管理員多一顆「看全部資料」，打開那位學員完整的個人頁。目前跟商店一樣只有管理員看得到。
  let cardSaveTimer = null;
  let mateBackOrigin = "subjects";
  let nameCardId = null;
  async function saveMyCard() {
    if (!prizesVisible()) return;
    await sync.saveProfileCard(window.Prizes.cardOf());
  }

  function openNameCard(id, rows) {
    const modal = document.getElementById("nameCardModal");
    const row = (rows || []).find((r) => r.user_id === id);
    if (!modal || !row || !window.Prizes) return;
    nameCardId = id;
    document.getElementById("nameCardBody").innerHTML = window.Prizes.nameCardHtml(row);
    const full = document.getElementById("nameCardFullBtn");
    full?.classList.toggle("hidden", !(sync.isTeacher() && !row.is_teacher));
    modal.classList.add("open");
  }

  function closeNameCard() {
    document.getElementById("nameCardModal")?.classList.remove("open");
  }

  async function openMateFullProfile() {
    const id = nameCardId;
    if (!id || !sync.isTeacher()) return;
    if (!sync.requireOnline("看學員的個人資料")) return;
    if (!sync.students?.some((x) => x.id === id)) {
      try { await sync.fetchStudents(); } catch (_) {}
    }
    closeNameCard();
    mateBackOrigin = profilePage?.origin === "mates" ? mateBackOrigin : (profilePage?.origin || "subjects");
    sync.viewingStudentId = id;
    await profilePage?.open({ origin: "mates" });
  }

  // --------------------------------------------------------------------------
  // 歷屆試題 (#viewPast): one card per year and subject. 整卷計時 opens that subject's
  // full papers in the mock-exam list; 依單元練習 opens the year's questions grouped by
  // 108 課綱冊次 (the chapter's concept rows).
  // --------------------------------------------------------------------------
  async function openPastPapers() {
    updateTeacherBanners();
    await sync.loadCatalog();
    state.attempts = await sync.loadAttemptMetadata();
    // Full-paper scores for the 我的紀錄 line on each card.
    try { await mockExam?.loadSessions(); } catch (_) { /* cards fall back to 還沒寫過 */ }
    renderPastPapers();
    showView("past");
  }

  function renderPastPapers() {
    const root = document.getElementById("pastContent");
    if (!root) return;
    const subjects = sync.getVisiblePastSubjects();
    const staff = sync.canSeeTrialQuestions();
    const blocks = subjects.map((sub) => {
      const chapters = sync.visibleChapters(sub);
      if (!chapters.length) return "";
      const exams = sync.getVisibleMockExams(sub.id);
      const cards = chapters.map((ch) => {
        const qs = ch.questions || [];
        const done = qs.filter((q) => isAttemptDone(state.attempts[q.id])).length;
        const pct = qs.length ? Math.round((done / qs.length) * 100) : 0;
        const revCnt = qs.filter((q) => isInMistakeBook(state.attempts[q.id])).length;
        const trialN = staff ? sync.chapterTrialQuestions(ch.id).length : 0;
        const exam = exams.find((ex) => ex.chapter_id === ch.id);
        return `
          <article class="hub-card">
            <div class="hub-card-top">
              <span class="badge dark">${F.escapeHtml(ch.code || "")}</span>
              <span class="badge">${qs.length} 題${exam ? `・整卷 ${exam.time_limit_minutes} 分鐘` : ""}</span>
              ${trialN ? `<span class="badge warn" title="只有你看得到">試寫 ${trialN} 題</span>` : ""}
              ${closedChapterBadge(ch)}
            </div>
            <h3>${F.escapeHtml(ch.title)}</h3>
            ${exam && mockExam ? mockExam.examFactsHtml(exam) : ""}
            <div>
              <div class="progress-track"><div class="progress-fill" style="width:${pct}%"></div></div>
              <div class="progress-meta" style="margin-top:6px;">
                <span>練過 ${done} / ${qs.length} 題（${pct}%）</span>
                <span>待複習 ${revCnt} 題</span>
              </div>
            </div>
            <div class="hub-card-actions" style="flex-wrap:wrap;">
              ${exam ? `<button type="button" class="btn primary" data-past-exam="${F.escapeHtml(sub.id)}">整卷計時</button>` : ""}
              <button type="button" class="btn${exam ? "" : " primary"}" data-past-units="${F.escapeHtml(ch.id)}" data-past-sub="${F.escapeHtml(sub.id)}"${chapterHasQuestions(ch) ? "" : " disabled"}>${chapterHasQuestions(ch) ? "依單元練習" : "題目還沒開放"}</button>
            </div>
          </article>`;
      }).join("");
      const name = String(sub.title || "").replace(/^歷屆試題・/, "");
      return `
        <h3 class="section-label with-icon">${SK.iconHtml(sub, "sm")}${F.escapeHtml(name)}</h3>
        <div class="card-grid">${cards}</div>`;
    }).join("");
    root.innerHTML = blocks.trim()
      ? blocks
      : `<div class="empty-state">目前還沒有開放的歷屆試題，老師開放後會出現在這裡。</div>`;

    root.querySelectorAll("[data-past-exam]").forEach((btn) => {
      btn.addEventListener("click", () => window.withButtonLoading(btn, () => (
        mockExam?.openLobby({ originView: "past", subjectId: btn.dataset.pastExam })
      )));
    });
    root.querySelectorAll("[data-past-units]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const ch = sync.catalog.byChapterId.get(btn.dataset.pastUnits);
        if (!ch) return;
        state.currentSubjectId = btn.dataset.pastSub;
        const resume = getChapterResumePoint(ch) || { rowIdx: 0, variantIdx: 0 };
        window.withButtonLoading(btn, () => openChapterWorkspace(ch.id, resume.rowIdx, resume.variantIdx, "past"));
      });
    });
  }

  // --------------------------------------------------------------------------
  // Layer 3: Chapter Hub
  // --------------------------------------------------------------------------
  async function openChapterHub(subjectId) {
    state.currentSubjectId = subjectId;
    updateTeacherBanners();
    state.attempts = await sync.loadAttemptMetadata();
    renderChapterHub();
    showView("chapters");
  }

  function renderChapterHub() {
    const sub = sync.catalog.bySubjectId.get(state.currentSubjectId);
    if (!sub) {
      openSubjectHub();
      return;
    }
    document.getElementById("chHubTitle").textContent = sub.title;
    const chBackLabel = document.querySelector("#backToSubjectsBtn span");
    if (chBackLabel) chBackLabel.textContent = sync.isPastPaperSubject(sub) ? "歷屆試題" : "科目";
    document.getElementById("chHubSub").textContent = sub.subtitle || "";
    document.getElementById("chHubHeading").innerHTML = `${SK.iconHtml(sub)}<span>${F.escapeHtml(sub.title)}</span>`;

    const subQs = (sync.catalog.activeQuestions || []).filter((q) => q.subject_id === sub.id);
    const allSubQs = (sync.catalog.allActiveQuestions || subQs).filter((q) => q.subject_id === sub.id);
    const mistakeCount = allSubQs.filter((q) => isInMistakeBook(state.attempts[q.id])).length;
    const subExams = sync.getVisibleMockExams(sub.id);

    document.getElementById("chapterQuickLabel").textContent = `${sub.title}・本科練習`;
    document.getElementById("chapterQuickStrip").innerHTML = `
      <button type="button" class="quick-chip" id="chMistakeCard">
        <span class="quick-chip-icon" style="color:var(--warn);" aria-hidden="true">${STAR_FILLED}</span>
        <span class="quick-chip-label">本科錯題本</span>
        <span class="quick-chip-count">${mistakeCount}</span>
      </button>
      <button type="button" class="quick-chip" id="chExamsCard">
        <span class="quick-chip-icon" style="color:var(--info);" aria-hidden="true">
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 5H7a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2h-2"></path><rect width="6" height="4" x="9" y="3" rx="1"></rect><path d="m9 14 2 2 4-4"></path></svg>
        </span>
        <span class="quick-chip-label">本科模擬考卷</span>
        <span class="quick-chip-count">${subExams.length}</span>
      </button>
      <button type="button" class="quick-chip" id="chFilterCard">
        <span class="quick-chip-icon" aria-hidden="true">
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polygon points="22 3 2 3 10 12.46 10 19 14 21 14 12.46 22 3"></polygon></svg>
        </span>
        <span class="quick-chip-label">本科依標籤篩選</span>
        <span class="quick-chip-count">${subQs.length}</span>
      </button>
    `;

    const chMistakeEl = document.getElementById("chMistakeCard");
    chMistakeEl.addEventListener("click", () => {
      window.withButtonLoading(chMistakeEl, () => openFilterExplorer({ originView: "chapters", scopeSubjectId: sub.id, presetMistakes: true }));
    });
    const chExamsEl = document.getElementById("chExamsCard");
    chExamsEl.addEventListener("click", () => {
      window.withButtonLoading(chExamsEl, () => mockExam?.openLobby({ originView: "chapters", subjectId: sub.id }));
    });
    const chFilterEl = document.getElementById("chFilterCard");
    chFilterEl.addEventListener("click", () => {
      window.withButtonLoading(chFilterEl, () => openFilterExplorer({ originView: "chapters", scopeSubjectId: sub.id, presetMistakes: false }));
    });

    const grid = document.getElementById("chapterGrid");
    const chapters = sync.visibleChapters(sub);
    const resumeByCh = new Map(chapters.map((ch) => [ch.id, getChapterResumePoint(ch)]));
    grid.innerHTML = chapters.map((ch) => {
      const resume = resumeByCh.get(ch.id);
      const qs = ch.questions || [];
      const done = qs.filter((q) => isAttemptDone(state.attempts[q.id])).length;
      const pct = qs.length ? Math.round((done / qs.length) * 100) : 0;
      const revCnt = qs.filter((q) => isInMistakeBook(state.attempts[q.id])).length;
      const trialN = sync.canSeeTrialQuestions() ? sync.chapterTrialQuestions(ch.id).length : 0;
      return `
        <article class="hub-card">
          <div class="hub-card-top">
            <span class="badge dark">${F.escapeHtml(ch.code)}</span>
            <span class="badge">${ch.rows.length} 組觀念・${qs.length} 題</span>
            ${trialN ? `<span class="badge warn" title="只有你看得到">試寫 ${trialN} 題</span>` : ""}
            ${closedChapterBadge(ch)}
          </div>
          <h3>${F.escapeHtml(ch.title)}</h3>
          <p class="desc">${F.escapeHtml(ch.description || "")}</p>
          <div>
            <div class="progress-track"><div class="progress-fill" style="width:${pct}%"></div></div>
            <div class="progress-meta" style="margin-top:6px;">
              <span>完成 ${done} / ${qs.length} 題（${pct}%）</span>
              <span>待複習 ${revCnt} 題</span>
            </div>
            ${sync.isViewingStudent() ? `<div class="hub-teacher-stats">${teacherCountsHtml(countTeacherStates(qs))}</div>` : ""}
          </div>
          <div class="hub-card-actions">
            <button type="button" class="btn primary enter-ch-btn" data-ch="${F.escapeHtml(ch.id)}"${chapterHasQuestions(ch) ? "" : " disabled"}>${chapterHasQuestions(ch) ? resume.label : "題目還沒開放"}</button>
            ${trialN ? `<button type="button" class="btn publish-ch-btn" data-ch="${F.escapeHtml(ch.id)}">整章發行</button>` : ""}
            <button type="button" class="btn hidden" data-lesson-ch="${F.escapeHtml(ch.id)}"></button>
          </div>
        </article>`;
    }).join("");

    grid.querySelectorAll("[data-lesson-ch]").forEach((btn) => {
      btn.addEventListener("click", () => openLessonList(btn.dataset.lessonCh));
    });
    paintLessonButtons();

    grid.querySelectorAll(".publish-ch-btn").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const ch = sync.catalog.byChapterId.get(btn.dataset.ch);
        const qs = sync.chapterTrialQuestions(btn.dataset.ch);
        if (!qs.length) return;
        if (!await UI.confirm({
          title: `發行 ${qs.length} 題給學生？`,
          message: `把「${ch?.code || ""} ${ch?.title || ""}」的 ${qs.length} 題試寫題發行給學生。${ch?.is_active === false ? "\n\n這一章現在學生還看不到，發行後會一起打開。" : ""}\n\n已退回的題目不會一起發行。`,
          okText: "發行"
        })) return;
        try {
          const n = await window.withButtonLoading(btn, () => sync.setQuestionReview(qs.map((q) => q.id), "published", "", { openExams: true }));
          showToast(`已發行 ${n} 題，學生重新整理後就看得到${sync.openedPlacesNote()}`, sync.publishUndoAction(qs.map((q) => q.id), () => renderChapterHub()));
          renderChapterHub();
        } catch (err) {
          UI.toastError("發行失敗", err);
        }
      });
    });

    grid.querySelectorAll(".enter-ch-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        const resume = resumeByCh.get(btn.dataset.ch) || { rowIdx: 0, variantIdx: 0 };
        window.withButtonLoading(btn, () => openChapterWorkspace(btn.dataset.ch, resume.rowIdx, resume.variantIdx));
      });
    });
  }

  // --------------------------------------------------------------------------
  // 教學區 (js/lesson_page.js): one lesson per unit. Ways in: the chapter's card, the button at the top
  // of the question page and the 目錄. A unit without one has no button.
  // --------------------------------------------------------------------------
  const LESSON_ICON = `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 7v14"></path><path d="M3 18a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h5a4 4 0 0 1 4 4 4 4 0 0 1 4-4h5a1 1 0 0 1 1 1v13a1 1 0 0 1-1 1h-6a3 3 0 0 0-3 3 3 3 0 0 0-3-3z"></path></svg>`;
  const lessonOf = (rowId) => sync.lessons?.forRow(rowId) || null;
  const lessonDraftBadge = (l) => (l.review_status === "published" ? "" : `<span class="badge warn" title="只有你看得到">試寫</span>`);

  function currentRow() {
    return state.wsMode === "chapter" ? sync.catalog.byChapterId.get(state.currentChapterId)?.rows?.[state.rowIndex] || null : null;
  }

  // Also called when the list of lessons arrives, which can be after the page was drawn.
  function paintLessonButtons() {
    document.querySelectorAll("[data-lesson-ch]").forEach((btn) => {
      const has = (sync.catalog.byChapterId.get(btn.dataset.lessonCh)?.rows || []).map((r) => lessonOf(r.id)).filter(Boolean);
      btn.classList.toggle("hidden", !has.length);
      btn.innerHTML = has.length ? `${LESSON_ICON}<span>教學區（${has.length}）</span>${lessonDraftBadge(has.find((l) => l.review_status !== "published") || has[0])}` : "";
    });
    const btn = document.getElementById("wsLessonBtn");
    const row = currentRow();
    const l = row && lessonOf(row.id);
    btn.classList.toggle("hidden", !l);
    btn.innerHTML = l ? `${LESSON_ICON}<span>教學區</span>${lessonDraftBadge(l)}` : "";
  }

  // The chapter's units that have a lesson, in the same side panel as the 目錄.
  function openLessonList(chapterId) {
    const ch = sync.catalog.byChapterId.get(chapterId);
    if (!ch) return;
    document.getElementById("drawerTitle").textContent = `${ch.code} 教學區`;
    const body = document.getElementById("drawerBody");
    body.innerHTML = ch.rows.map((r, idx) => {
      const l = lessonOf(r.id);
      return l ? `
          <button type="button" class="btn lesson-list-btn" data-open-lesson="${F.escapeHtml(r.id)}">
            <span class="toc-num">${idx + 1}</span>
            <div style="flex:1; min-width:0;">
              <div style="font-size:11.5px; opacity:0.75;">${F.escapeHtml(r.cat_short)}</div>
              <div style="font-weight:600; font-size:13.5px;">${F.escapeHtml(r.title)}</div>
            </div>
            ${lessonDraftBadge(l)}
          </button>` : "";
    }).join("");
    bindLessonLinks(body);
    document.getElementById("conceptDrawer").classList.add("open");
  }

  function bindLessonLinks(body) {
    body.querySelectorAll("[data-open-lesson]").forEach((btn) => {
      btn.addEventListener("click", () => window.withButtonLoading(btn, async () => {
        document.getElementById("conceptDrawer").classList.remove("open");
        await openLesson(btn.dataset.openLesson);
      }));
    });
  }

  async function openLesson(rowId) {
    const l = lessonOf(rowId);
    if (!l || !lessonPage) return;
    const fromQuestion = state.view === "workspace";
    const back = fromQuestion && state.wsReturnView === "lesson" && lessonPage.isOpen();
    if (back && lessonPage.lesson.id === l.id) { lessonPage.resume(); return; }
    // From a question that was itself opened from a lesson: keep the way back out, don't stack them.
    const origin = back ? lessonPage.origin
      : fromQuestion ? { view: "workspace", rowId: currentRow()?.id, variantIndex: state.variantIndex, returnView: state.wsReturnView }
      : { view: "chapters" };
    await lessonPage.open(l, origin);
  }

  // For the back gesture: how many more pages are under this one than under a usual question page.
  function lessonDepth() {
    const inLesson = state.view === "lesson";
    if (!lessonPage?.isOpen() || !(inLesson || (state.view === "workspace" && state.wsReturnView === "lesson"))) return 0;
    return (inLesson ? 0 : 1) + (lessonPage.origin?.view === "workspace" ? 1 : 0);
  }

  // Opens the question page at a unit's nth question. False when the unit is not there (any more).
  async function openUnit(rowId, variantIndex, returnView) {
    const row = sync.catalog.byRowId.get(rowId);
    const rowIndex = sync.catalog.byChapterId.get(row?.chapter_id)?.rows.findIndex((r) => r.id === rowId) ?? -1;
    if (rowIndex < 0 || !row.questions.length) return false;
    await openChapterWorkspace(row.chapter_id, rowIndex, variantIndex, returnView);
    return true;
  }

  async function leaveLesson(origin) {
    if (origin?.view === "workspace" && await openUnit(origin.rowId, origin.variantIndex, origin.returnView)) return;
    if (state.currentSubjectId) await openChapterHub(state.currentSubjectId);
    else await openSubjectHub();
  }

  async function openLessonQuestion(qId) {
    const q = sync.catalog.byQuestionId.get(qId);
    const at = sync.catalog.byRowId.get(q?.row_id)?.questions.findIndex((x) => x.id === qId) ?? -1;
    if (at < 0 || !await openUnit(q.row_id, at, "lesson")) showToast("這一題目前無法作答");
  }

  // Teacher only: this chapter opens for students when something in it is published.
  function closedChapterBadge(ch) {
    return ch.is_active === false ? `<span class="badge" title="發行這一章的題目時會一起打開">學生還看不到</span>` : "";
  }

  // A chapter can have its groups set up while none of their questions is published yet.
  function chapterHasQuestions(ch) {
    return (ch?.rows || []).some((r) => (r.questions || []).length > 0);
  }

  // Where the chapter card's button opens: the first set that still has a question
  // not done, at that question. Nothing done yet: the first set that has questions. Everything done: set 1 again.
  function getChapterResumePoint(ch) {
    const rows = ch?.rows || [];
    let anyDone = false;
    let firstOpen = null;
    rows.forEach((row, rowIdx) => {
      (row.questions || []).forEach((q, variantIdx) => {
        if (isAttemptDone(state.attempts[q.id])) anyDone = true;
        else if (!firstOpen) firstOpen = { rowIdx, variantIdx };
      });
    });
    if (!anyDone) return { rowIdx: firstOpen?.rowIdx || 0, variantIdx: 0, label: "開始練習" };
    if (!firstOpen) return { rowIdx: 0, variantIdx: 0, label: "從頭複習" };
    return { ...firstOpen, label: `繼續第 ${firstOpen.rowIdx + 1} 組` };
  }

  // Chapter mode: a card under the set's last question that opens the next set.
  function renderNextSetCard() {
    const wrap = document.getElementById("wsNextSet");
    if (!wrap) return;
    if (state.wsMode === "playlist" && state.playlistAll.length > PLAYLIST_PART) {
      const all = state.playlistAll.length;
      const from = state.playlistFrom;
      const next = from + PLAYLIST_PART;
      const more = next < all;
      wrap.innerHTML = `<div class="ws-next-set-card">
          <div class="ws-next-set-text">
            <div class="ws-next-set-label">這一批是第 ${from + 1} 到 ${from + state.playlistQuestions.length} 題，共 ${all} 題</div>
            <div class="ws-next-set-title">${more ? `下一批：第 ${next + 1} 到 ${Math.min(all, next + PLAYLIST_PART)} 題` : "這是最後一批"}</div>
          </div>
          ${from > 0 ? `<button type="button" class="btn" data-playlist-part="${from - PLAYLIST_PART}">上一批</button>` : ""}
          ${more ? `<button type="button" class="btn primary" data-playlist-part="${next}">下一批 →</button>` : ""}
        </div>`;
      wrap.classList.remove("hidden");
      wrap.querySelectorAll("[data-playlist-part]").forEach((btn) => {
        btn.addEventListener("click", () => window.withButtonLoading(btn, () => goPlaylistPart(Number(btn.dataset.playlistPart))));
      });
      return;
    }
    const ch = state.wsMode === "chapter" ? sync.catalog.byChapterId.get(state.currentChapterId) : null;
    if (!ch || !ch.rows?.length) {
      wrap.classList.add("hidden");
      wrap.innerHTML = "";
      return;
    }
    // Skip sets that have no practice questions (e.g. only exam questions).
    let nextIdx = state.rowIndex + 1;
    while (nextIdx < ch.rows.length && !(ch.rows[nextIdx].questions || []).length) nextIdx += 1;
    const next = ch.rows[nextIdx];
    const isLast = !next;
    // A teacher looking at a student's work goes back the usual way, not to the chapter list.
    if (isLast && state.wsReturnView === "admin") {
      wrap.classList.add("hidden");
      wrap.innerHTML = "";
      return;
    }
    wrap.innerHTML = isLast
      ? `<div class="ws-next-set-card">
          <div class="ws-next-set-text">
            <div class="ws-next-set-label">這是本章最後一組（${ch.rows.length} / ${ch.rows.length}）</div>
            <div class="ws-next-set-title">${F.escapeHtml(ch.code)}・${F.escapeHtml(ch.title)}</div>
          </div>
          <button type="button" class="btn primary" id="wsNextSetBtn">本章完成・回章節</button>
        </div>`
      : `<div class="ws-next-set-card">
          <div class="ws-next-set-text">
            <div class="ws-next-set-label">下一組（${nextIdx + 1} / ${ch.rows.length}）${next.cat_short ? `・${F.escapeHtml(next.cat_short)}` : ""}</div>
            <div class="ws-next-set-title">${F.escapeHtml(next.title)}</div>
          </div>
          <button type="button" class="btn primary" id="wsNextSetBtn">下一組 →</button>
        </div>`;
    wrap.classList.remove("hidden");
    const btn = document.getElementById("wsNextSetBtn");
    const chapterId = ch.id;
    const subjectId = ch.subject_id || state.currentSubjectId;
    btn.addEventListener("click", () => {
      window.withButtonLoading(btn, async () => {
        if (!isLast) {
          await openChapterWorkspace(chapterId, nextIdx, 0, state.wsReturnView);
        } else if (subjectId) {
          await openChapterHub(subjectId);
        } else {
          await openSubjectHub();
        }
      });
    });
  }

  // --------------------------------------------------------------------------
  // Unified Mistake Notebook & Multi-Tag Filter Explorer
  // --------------------------------------------------------------------------
  const FILTER_PAGE = 40; // rows of the result list drawn at a time
  const CHIP_LIMIT = { chapters: 10, categories: 8, tags: 8 };
  async function openFilterExplorer({ originView = "subjects", scopeSubjectId = null, presetMistakes = false }) {
    state.filterOriginView = originView;
    state.filterScopeSubjectId = scopeSubjectId;
    state.filterShown = FILTER_PAGE;
    state.filterMore = {};
    state.filter = {
      subjects: new Set(),
      chapters: new Set(),
      categories: new Set(),
      formats: new Set(),
      tags: new Set(),
      statuses: new Set(presetMistakes ? ["needs_review"] : [])
    };
    state.attempts = await sync.loadAttemptMetadata();
    state.filterIsMistakes = Boolean(presetMistakes);
    const scopeSub = scopeSubjectId ? sync.catalog.bySubjectId.get(scopeSubjectId) : null;
    document.getElementById("filterTitle").textContent = scopeSub
      ? `${scopeSub.title}・${presetMistakes ? "錯題本" : "篩選練習"}`
      : (presetMistakes ? "全部錯題" : "跨科篩選");
    document.getElementById("filterSub").textContent = scopeSub
      ? (presetMistakes ? "只看這一科的待複習題目" : "只看這一科，依章節、題型、能力標籤與個人狀態組題")
      : (presetMistakes ? "所有科目的待複習題目" : "從所有科目依章節、題型、能力標籤與個人狀態組題");
    renderFilterExplorer();
    showView("filter");
  }

  function getFilterPool() {
    const visibleSubIds = new Set(sync.getVisibleSubjects().map((s) => s.id));
    const allActive = sync.catalog.allActiveQuestions || sync.catalog.activeQuestions || [];
    return allActive.filter((q) => {
      if (!visibleSubIds.has(q.subject_id)) return false;
      if (state.filterScopeSubjectId && q.subject_id !== state.filterScopeSubjectId) return false;
      // Never expose unattempted exam-only questions in normal filter browsing;
      // include them ONLY once they have entered the student's Mistake Book!
      if (q.is_exam_only && !isInMistakeBook(state.attempts[q.id])) return false;
      return true;
    });
  }

  function getFilteredQuestions() {
    const pool = getFilterPool();
    const f = state.filter;
    return pool.filter((q) => {
      if (f.subjects.size > 0 && !f.subjects.has(q.subject_id)) return false;
      if (f.chapters.size > 0 && !f.chapters.has(q.chapter_id)) return false;
      const row = sync.catalog.byRowId.get(q.row_id);
      if (f.categories.size > 0 && !f.categories.has(row?.cat_short || "")) return false;

      if (f.formats.size > 0) {
        let ok = false;
        if (f.formats.has("all_choice") && (q.question_type === "single_choice" || q.question_type === "multi_choice")) ok = true;
        if (f.formats.has(q.question_type)) ok = true;
        if (f.formats.has("has_visual") && q.has_visual) ok = true;
        if (f.formats.has("core") && (q.variant_label || "").includes("母題")) ok = true;
        if (f.formats.has("variant") && !(q.variant_label || "").includes("母題")) ok = true;
        if (!ok) return false;
      }

      if (f.tags.size > 0) {
        const qTags = new Set(q.tags || []);
        const matched = [...f.tags].every((t) => qTags.has(t));
        if (!matched) return false;
      }

      if (f.statuses.size > 0) {
        const att = state.attempts[q.id];
        let matched = false;
        if (f.statuses.has("needs_review") && isInMistakeBook(att)) matched = true;
        if (f.statuses.has("mastered") && att?.review_status === "mastered") matched = true;
        if (f.statuses.has("unattempted") && !isAttemptDone(att)) matched = true;
        if (f.statuses.has("correct") && att?.is_revealed && att?.is_correct === true) matched = true;
        if (f.statuses.has("has_strokes") && att?.has_strokes) matched = true;
        if (f.statuses.has("has_note") && (att?.teacher_note || "").trim().length > 0) matched = true;
        if (!matched) return false;
      }

      return true;
    });
  }

  function renderFilterExplorer() {
    const pool = getFilterPool();
    const f = state.filter;

    // Subjects and chapters in the order of the home page; 觀念主題 and 能力標籤 count only what is
    // left after them, the most used first.
    const seenSub = new Set();
    const seenCh = new Set();
    const categories = new Map();
    const allTags = new Map();
    const count = (map, key) => map.set(key, (map.get(key) || 0) + 1);
    for (const q of pool) {
      seenSub.add(q.subject_id);
      if (f.subjects.size > 0 && !f.subjects.has(q.subject_id)) continue;
      seenCh.add(q.chapter_id);
      if (f.chapters.size > 0 && !f.chapters.has(q.chapter_id)) continue;
      const cat = sync.catalog.byRowId.get(q.row_id)?.cat_short;
      if (cat) count(categories, cat);
      (q.tags || []).forEach((t) => count(allTags, t));
    }
    const subjects = sync.getVisibleSubjects().filter((s) => seenSub.has(s.id));
    const chapters = subjects.flatMap((s) => (s.chapters || []).filter((c) => seenCh.has(c.id)));
    const byUse = (map) => [...map.entries()].sort((a, b) => b[1] - a[1]).map(([k]) => k);

    const chip = (group, val, label) => {
      const active = f[group].has(val) ? "active" : "";
      return `<button type="button" class="chip ${active}" data-fg="${group}" data-fv="${F.escapeHtml(val)}">${F.escapeHtml(label)}</button>`;
    };

    // A long group shows its first chips (and any chosen one) with 「更多」 for the rest.
    const chipsOf = (group, items) => {
      const open = Boolean(state.filterMore?.[group]);
      const max = CHIP_LIMIT[group];
      if (items.length <= max + 2) return items.map((x) => chip(group, x.val, x.label)).join("");
      const shown = open ? items : items.filter((x, i) => i < max || f[group].has(x.val));
      return shown.map((x) => chip(group, x.val, x.label)).join("")
        + `<button type="button" class="chip chip-more" data-filter-more="${group}">${open ? "收起" : `更多（還有 ${items.length - shown.length} 個）`}</button>`;
    };
    const word = (t) => ({ val: t, label: t });

    document.getElementById("filterPanel").innerHTML = `
      ${subjects.length > 1 ? `
      <div class="filter-group">
        <div class="filter-group-label">科目</div>
        <div class="chip-row">${subjects.map((s) => chip("subjects", s.id, s.title)).join("")}</div>
      </div>` : ""}
      <div class="filter-group">
        <div class="filter-group-label">章節</div>
        <div class="chip-row">${chipsOf("chapters", chapters.map((c) => ({ val: c.id, label: `${c.code} ${c.title}` })))}</div>
      </div>
      <div class="filter-group">
        <div class="filter-group-label">觀念主題</div>
        <div class="chip-row">${chipsOf("categories", byUse(categories).map(word))}</div>
      </div>
      <div class="filter-group">
        <div class="filter-group-label">題型格式</div>
        <div class="chip-row">
          ${chip("formats", "all_choice", "全部選擇題")}
          ${chip("formats", "single_choice", "單選題")}
          ${chip("formats", "multi_choice", "多選題")}
          ${chip("formats", "free_response", "非選題")}
          ${chip("formats", "has_visual", "附圖表")}
          ${chip("formats", "core", "經典母題")}
          ${chip("formats", "variant", "延伸類題")}
        </div>
      </div>
      <div class="filter-group">
        <div class="filter-group-label">能力標籤</div>
        <div class="chip-row">${chipsOf("tags", byUse(allTags).map(word))}</div>
      </div>
      <div class="filter-group">
        <div class="filter-group-label">個人狀態</div>
        <div class="chip-row">
          ${chip("statuses", "needs_review", "錯題本待複習")}
          ${chip("statuses", "mastered", "已攻克")}
          ${chip("statuses", "unattempted", "尚未作答")}
          ${chip("statuses", "correct", "已答對")}
          ${chip("statuses", "has_strokes", "有手寫筆跡")}
          ${chip("statuses", "has_note", "有老師批註")}
        </div>
      </div>
    `;

    document.querySelectorAll("#filterPanel [data-filter-more]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const g = btn.dataset.filterMore;
        state.filterMore = { ...state.filterMore, [g]: !state.filterMore?.[g] };
        renderFilterExplorer();
      });
    });
    document.querySelectorAll("#filterPanel .chip[data-fg]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const g = btn.dataset.fg;
        const v = btn.dataset.fv;
        if (f[g].has(v)) f[g].delete(v);
        else f[g].add(v);
        // A chapter chosen earlier goes with its subject.
        if (g === "subjects" && f.subjects.size) {
          for (const id of [...f.chapters]) {
            if (!f.subjects.has(sync.catalog.byChapterId.get(id)?.subject_id)) f.chapters.delete(id);
          }
        }
        state.filterShown = FILTER_PAGE;
        renderFilterExplorer();
      });
    });

    const matches = getFilteredQuestions();
    const isMistakeMode = f.statuses.has("needs_review");
    document.getElementById("filterMatchCount").textContent = `符合條件：${matches.length} 題`;
    const startBtn = document.getElementById("startFilteredPracticeBtn");
    startBtn.textContent = isMistakeMode
      ? `全部重練（${matches.length} 題）`
      : `開始連續練習這 ${matches.length} 題`;
    startBtn.disabled = matches.length === 0;

    const listEl = document.getElementById("filterResultsList");
    if (matches.length === 0) {
      const onlyMistakes = isMistakeMode && f.statuses.size === 1 && !f.chapters.size && !f.categories.size && !f.formats.size && !f.tags.size;
      listEl.innerHTML = onlyMistakes
        ? `<div class="empty-state">錯題本目前是空的。核對後自評答錯的題目、模擬考答錯的題目，或按題目上的星號，都會收進這裡。</div>`
        : `<div class="empty-state">目前篩選條件下沒有題目，可點右上角「清除條件」重新組合。</div>`;
      return;
    }

    const shown = Math.max(FILTER_PAGE, state.filterShown || 0);
    listEl.innerHTML = matches.slice(0, shown).map((q, idx) => {
      const ch = sync.catalog.byChapterId.get(q.chapter_id);
      const att = state.attempts[q.id];
      const starred = isInMistakeBook(att);
      const mastered = att?.review_status === "mastered";
      return `
        <div class="filter-item">
          <div class="filter-item-main" data-open-idx="${idx}">
            <div class="filter-item-top">
              <span class="badge dark">${F.escapeHtml(ch?.code || "")}</span>
              <strong style="font-size:14px;"${q.label ? ` title="${F.escapeHtml(q.label)}"` : ""}>${F.escapeHtml(sync.questionPlace(q).text)}</strong>
              <span class="badge">${F.getTypeLabel(q.question_type)}</span>
              ${q.has_visual ? `<span class="badge info">附圖表</span>` : ""}
              ${(q.tags || []).slice(0, 3).map((t) => `<span class="badge">${F.escapeHtml(t)}</span>`).join("")}
              ${mastered ? `<span class="badge ok">已攻克</span>` : ""}
              ${att?.attempt_count > 1 ? `<span class="badge">已練 ${att.attempt_count} 次</span>` : ""}
              ${(att?.teacher_note || "").trim() ? `<span class="badge info">有批註</span>` : ""}
            </div>
            <div class="filter-item-stem">${F.stemPreviewHtml(q.stem_html)}</div>
          </div>
          <div class="filter-item-right">
            <button type="button" class="star-btn ${starred ? "active" : ""}" data-star-qid="${F.escapeHtml(q.id)}" title="${starred ? "移出錯題本" : "加入錯題本"}">
              ${starred ? STAR_FILLED : STAR_OUTLINE}
              <span>${starred ? "錯題本" : "收藏"}</span>
            </button>
            ${isMistakeMode && hasAttemptWork(att) && !sync.isViewingStudent()
              ? `<button type="button" class="btn sm" data-open-idx="${idx}">看上次作答</button>
            <button type="button" class="btn sm primary" data-retry-idx="${idx}">重練這題</button>`
              : `<button type="button" class="btn sm primary" data-open-idx="${idx}">作答</button>`}
          </div>
        </div>`;
    }).join("") + (matches.length > shown
      ? `<button type="button" class="btn filter-more" id="filterMoreBtn">再顯示 ${Math.min(FILTER_PAGE, matches.length - shown)} 題（還有 ${matches.length - shown} 題）</button>`
      : "");
    document.getElementById("filterMoreBtn")?.addEventListener("click", () => {
      state.filterShown = shown + FILTER_PAGE;
      renderFilterExplorer();
    });

    listEl.querySelectorAll("[data-open-idx]").forEach((el) => {
      el.addEventListener("click", () => {
        const startIdx = Number(el.dataset.openIdx) || 0;
        // Opening a question from the list shows the last attempt as it is
        // (teacher red pen included). Nothing gets archived here.
        window.withButtonLoading(el, () => launchFilteredPlaylist(matches, startIdx, { archive: [] }));
      });
    });

    listEl.querySelectorAll("[data-retry-idx]").forEach((el) => {
      el.addEventListener("click", (e) => {
        e.stopPropagation();
        const startIdx = Number(el.dataset.retryIdx) || 0;
        const q = matches[startIdx];
        if (!q) return;
        // Only this one question starts on a blank page; the rest keep their last attempt.
        window.withButtonLoading(el, () => launchFilteredPlaylist(matches, startIdx, { archive: [q] }));
      });
    });

    listEl.querySelectorAll("[data-star-qid]").forEach((btn) => {
      btn.addEventListener("click", (e) => {
        e.stopPropagation();
        const q = sync.catalog.byQuestionId.get(btn.dataset.starQid);
        if (q) toggleQuestionBookmark(q, () => renderFilterExplorer());
      });
    });
  }

  async function prepareFreshMistakeSession(questions) {
    if (sync.isViewingStudent() || !questions.length) return 0;
    const toArchive = questions.filter((q) => hasAttemptWork(state.attempts[q.id]));
    if (!toArchive.length) return 0;

    setAppLoader(true, `正在封存前次筆跡，開啟全新錯題頁（${toArchive.length} 題）...`);
    let archivedCount = 0;
    try {
      timeTracker.flush();
      const batchSize = 4;
      for (let i = 0; i < toArchive.length; i += batchSize) {
        const chunk = toArchive.slice(i, i + batchSize);
        const results = await Promise.all(
          chunk.map(async (q) => {
            const att = getAttempt(q);
            try {
              const res = await sync.archiveAndStartRetry(q, att, {
                mode: "review",
                durationSeconds: att.solve_seconds || 0
              });
              if (res?.attempt) {
                state.attempts[q.id] = res.attempt;
                return true;
              }
            } catch (err) {
              console.warn("Auto-archive mistake question failed:", q.id, err);
            }
            return false;
          })
        );
        archivedCount += results.filter(Boolean).length;
      }
    } finally {
      setAppLoader(false);
    }
    return archivedCount;
  }

  // A long list opens PLAYLIST_PART questions at a time: every card on the page has its own writing
  // areas, and a hundred of them at once froze the page for seconds.
  const PLAYLIST_PART = 20;

  // Puts away the last attempts that this part still has to (see archive below). Returns how many.
  async function archivePlaylistPart(part) {
    const now = part.filter((q) => state.playlistArchive.has(q.id));
    if (!now.length || sync.isViewingStudent()) return 0;
    now.forEach((q) => state.playlistArchive.delete(q.id));
    return prepareFreshMistakeSession(now);
  }

  async function goPlaylistPart(from) {
    const part = state.playlistAll.slice(from, from + PLAYLIST_PART);
    if (!part.length) return;
    timeTracker?.flush();
    const n = await archivePlaylistPart(part);
    state.playlistFrom = from;
    state.playlistQuestions = part;
    state.playlistIndex = 0;
    await renderWorkspace();
    if (n) showToast(`${n} 題的上次作答已收進歷次紀錄，開了空白頁`);
  }

  // archive: the questions whose last attempt is put away (to the history list)
  // before opening, so they start on a blank page. Leave it out to archive none.
  // In a long list each part's are put away when that part opens.
  async function launchFilteredPlaylist(questions, startIndex = 0, { archive = [] } = {}) {
    if (!questions.length) return;
    const isMistakeMode = state.filter.statuses.has("needs_review");
    let archivedCount = 0;
    state.playlistArchive = new Set(isMistakeMode ? archive.map((q) => q.id) : []);
    if (state.playlistArchive.size && !sync.isViewingStudent()) {
      const from = Math.floor(startIndex / PLAYLIST_PART) * PLAYLIST_PART;
      archivedCount = await archivePlaylistPart(questions.slice(from, from + PLAYLIST_PART));
    }
    const timerOn = document.getElementById("optTimerEnable").checked;
    const timerMode = document.getElementById("optTimerMode").value;
    const timerMin = Number(document.getElementById("optTimerMinutes").value) || 15;
    practiceClock.configure({ enabled: timerOn, mode: timerMode, limitMinutes: timerMin });
    await openPlaylistWorkspace(questions, startIndex, "filter", { isMistakeMode });
    if (archivedCount === 1 && archive.length === 1) {
      showToast("這題的上次作答已收進歷次紀錄，開了一張空白頁");
    } else if (archivedCount > 0) {
      showToast(`${archivedCount} 題的上次作答已收進歷次紀錄，開了空白頁`);
    }
  }

  // --------------------------------------------------------------------------
  // Layer 4: Workspace (Vertical Document Stack: Chapter Row OR Filtered Playlist)
  // --------------------------------------------------------------------------
  async function openChapterWorkspace(chapterId, rowIdx = 0, variantIdx = 0, returnView = "chapters") {
    // A chapter with no questions yet used to open a blank page under the previous
    // chapter's title (or its old cards).
    const chk = sync.catalog.byChapterId.get(chapterId);
    if (!chapterHasQuestions(chk)) {
      showToast("這一章的題目還沒開放");
      return;
    }
    state.wsMode = "chapter";
    state.wsReturnView = returnView;
    state.wsIsMistakeMode = false;
    state.currentChapterId = chapterId;
    state.rowIndex = rowIdx;
    state.variantIndex = variantIdx;
    state.activeRevisionByQid.clear();
    updateTeacherBanners();
    showView("workspace");
    await renderWorkspace();
  }

  async function openPlaylistWorkspace(questions, startIdx = 0, returnView = "filter", { isMistakeMode = false } = {}) {
    state.wsMode = "playlist";
    state.wsReturnView = returnView;
    state.wsIsMistakeMode = Boolean(isMistakeMode);
    const at = Math.max(0, Math.min(startIdx, questions.length - 1));
    state.playlistAll = questions;
    state.playlistFrom = Math.floor(at / PLAYLIST_PART) * PLAYLIST_PART;
    state.playlistQuestions = questions.slice(state.playlistFrom, state.playlistFrom + PLAYLIST_PART);
    state.playlistIndex = at - state.playlistFrom;
    if (returnView !== "filter") state.playlistArchive = new Set();
    state.activeRevisionByQid.clear();
    updateTeacherBanners();
    showView("workspace");
    await renderWorkspace();
  }

  function destroyInkControllers() {
    hydrateRenderSeq += 1;
    if (docLazyObserver) {
      docLazyObserver.disconnect();
      docLazyObserver = null;
    }
    hydratedQids.clear();
    inkNotReadyQids.clear();
    realtimeResenders.clear();
    forEachInkController((c) => c.destroy());
    state.inkControllers.clear();
    state.solInkControllers.clear();
    state.assistInkControllers.clear();
    state.undoHistory = [];
    state.redoHistory = [];
    state.activeInk = null;
  }

  function getCurrentSlides() {
    if (state.wsMode === "playlist") {
      return state.playlistQuestions;
    }
    const ch = sync.catalog.byChapterId.get(state.currentChapterId);
    const row = ch?.rows?.[state.rowIndex];
    return row ? row.questions : [];
  }

  function getActiveSlideIndex() {
    return state.wsMode === "playlist" ? state.playlistIndex : state.variantIndex;
  }

  function getActiveQuestion() {
    const slides = getCurrentSlides();
    return slides[getActiveSlideIndex()] || slides[0] || null;
  }

  function updateWorkspaceHeaderSub(overrideIdx = null) {
    if (state.wsMode === "chapter") {
      const ch = sync.catalog.byChapterId.get(state.currentChapterId);
      const row = ch?.rows?.[state.rowIndex];
      if (!ch || !row) return;
      document.getElementById("wsTitle").textContent = String(ch.title || "").startsWith(ch.code || "\u0000") ? ch.title : `${ch.code}・${ch.title}`;
      document.getElementById("wsSub").textContent = `${state.rowIndex + 1} / ${ch.rows.length}・${row.title}`;
    } else {
      const idx = overrideIdx !== null ? overrideIdx : state.playlistIndex;
      const q = state.playlistQuestions[idx];
      const ch = q ? sync.catalog.byChapterId.get(q.chapter_id) : null;
      document.getElementById("wsTitle").textContent = state.wsIsMistakeMode ? "錯題本" : "自訂練習清單";
      document.getElementById("wsSub").textContent = `${q ? sync.questionPlace(q).full : (ch?.code || "")}（${state.playlistFrom + idx + 1} / ${state.playlistAll.length}）`;
    }
  }

  // 批改學員時，上方的題目圓點用顏色標出對（綠）、錯（紅）、還沒對答案（黃）。
  function dotStateClass(q) {
    if (!q || !sync.isViewingStudent()) return { cls: "", text: "" };
    const st = teacherAnswerState(state.attempts[q.id], q);
    return { cls: ` st-${st}`, text: TEACHER_STATE_META[st].text };
  }

  // 批改學員時：重畫圓點顏色和上方「這組／整章」的對錯統計。
  function refreshTeacherStatusMarks() {
    const statsEl = document.getElementById("wsTeacherStats");
    if (!sync.isViewingStudent() || state.view !== "workspace") {
      if (statsEl) statsEl.innerHTML = "";
      return;
    }
    document.querySelectorAll("#wsPageDots .page-dot[data-pidx]").forEach((dot) => {
      const q = getCurrentSlides()[Number(dot.dataset.pidx)];
      dot.classList.remove("st-ok", "st-err", "st-pending", "st-none");
      const st = dotStateClass(q);
      if (st.cls) dot.classList.add(st.cls.trim());
    });
    if (!statsEl) return;
    if (state.wsMode === "chapter") {
      const ch = sync.catalog.byChapterId.get(state.currentChapterId);
      const row = ch?.rows?.[state.rowIndex];
      statsEl.innerHTML = `<span class="tstat-label">這組</span>${teacherCountsHtml(countTeacherStates(row?.questions))}`
        + `<span class="tstat-sep"></span><span class="tstat-label">整章</span>${teacherCountsHtml(countTeacherStates(ch?.questions))}`;
    } else {
      statsEl.innerHTML = `<span class="tstat-label">這份清單</span>${teacherCountsHtml(countTeacherStates(state.playlistAll))}`;
    }
  }

  function renderWorkspacePageDots() {
    const dotsWrap = document.getElementById("wsPageDots");
    if (!dotsWrap) return;

    const list = getCurrentSlides();
    const total = list.length;
    const activeIdx = getActiveSlideIndex();

    if (total <= 1) {
      dotsWrap.innerHTML = "";
      refreshTeacherStatusMarks();
      return;
    }

    if (total <= 12) {
      const dotsHtml = list.map((q, idx) => {
        const active = idx === activeIdx;
        const st = dotStateClass(q);
        const tip = `${idx + 1} / ${total}・${q.variant_label || q.label || ""}${st.text ? `・${st.text}` : ""}`;
        return `<button type="button" class="page-dot ${active ? "active" : ""}${st.cls}" data-pidx="${idx}" role="tab" aria-selected="${active}" aria-label="${F.escapeHtml(tip)}" title="${F.escapeHtml(tip)}"></button>`;
      }).join("");
      dotsWrap.innerHTML = `<div class="page-dots-pill">${dotsHtml}</div>`;
      dotsWrap.querySelectorAll("[data-pidx]").forEach((btn) => {
        btn.addEventListener("click", () => {
          scrollToQuestionIndex(Number(btn.dataset.pidx));
        });
      });
    } else {
      // Large playlist (> 12 questions): compact sliding 7-dot window + quick step arrows
      const winSize = 7;
      let start = Math.max(0, activeIdx - Math.floor(winSize / 2));
      if (start + winSize > total) start = Math.max(0, total - winSize);
      const end = Math.min(total, start + winSize);
      const dotsHtml = [];
      for (let i = start; i < end; i++) {
        const active = i === activeIdx;
        const st = dotStateClass(list[i]);
        dotsHtml.push(`<button type="button" class="page-dot ${active ? "active" : ""}${st.cls}" data-pidx="${i}" role="tab" aria-selected="${active}" aria-label="第 ${i + 1} 題${st.text ? `・${st.text}` : ""}"></button>`);
      }
      dotsWrap.innerHTML = `
        <div class="page-dots-pill">
          <button type="button" class="page-dots-arrow" data-step="-1" ${activeIdx === 0 ? "disabled" : ""} aria-label="上一題">
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4"><path d="m15 18-6-6 6-6"></path></svg>
          </button>
          ${dotsHtml.join("")}
          <span class="page-dots-count">${state.wsMode === "playlist" ? `${state.playlistFrom + activeIdx + 1}/${state.playlistAll.length}` : `${activeIdx + 1}/${total}`}</span>
          <button type="button" class="page-dots-arrow" data-step="1" ${activeIdx >= total - 1 ? "disabled" : ""} aria-label="下一題">
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4"><path d="m9 18 6-6-6-6"></path></svg>
          </button>
        </div>`;
      dotsWrap.querySelectorAll("[data-pidx]").forEach((btn) => {
        btn.addEventListener("click", () => scrollToQuestionIndex(Number(btn.dataset.pidx)));
      });
      dotsWrap.querySelectorAll("[data-step]").forEach((btn) => {
        btn.addEventListener("click", () => {
          const next = getActiveSlideIndex() + Number(btn.dataset.step);
          if (next >= 0 && next < total) scrollToQuestionIndex(next);
        });
      });
    }
    refreshTeacherStatusMarks();
  }

  async function renderWorkspace() {
    destroyInkControllers();
    state.activeRevisionByQid.clear();
    if (cardZoomPan) cardZoomPan.resetZoom({ silent: true, animate: false });

    const docStack = document.getElementById("questionDocStack");
    if (!docStack) return;

    if (state.wsMode === "chapter") {
      const ch = sync.catalog.byChapterId.get(state.currentChapterId);
      if (!ch || !ch.rows.length) return;
      state.rowIndex = Math.max(0, Math.min(state.rowIndex, ch.rows.length - 1));
      const row = ch.rows[state.rowIndex];
      state.variantIndex = Math.max(0, Math.min(state.variantIndex, row.questions.length - 1));

      document.getElementById("wsBackLabel").textContent =
        state.wsReturnView === "admin" ? "管理後台"
          : state.wsReturnView === "lesson" ? "教學區"
          : state.wsReturnView === "subjects" ? "首頁"
          : state.wsReturnView === "past" ? "歷屆試題" : "章節";
    } else {
      state.playlistIndex = Math.max(0, Math.min(state.playlistIndex, Math.max(0, state.playlistQuestions.length - 1)));
      document.getElementById("wsBackLabel").textContent =
        state.wsReturnView === "admin" ? "管理後台" : state.wsReturnView === "subjects" ? "首頁" : "篩選清單";
    }

    updateWorkspaceHeaderSub();
    renderWorkspacePageDots();
    paintLessonButtons();

    const slides = getCurrentSlides();
    docStack.innerHTML = slides
      // 章節練習：每一組的題目從第 1 題重新編號（原本的出處標籤留在提示文字）
      .map((q, idx) => `<div class="q-doc-item" data-qid="${F.escapeHtml(q.id)}" data-qidx="${idx}">${buildQuestionCardHtml(q, state.wsMode === "chapter" ? `第 ${idx + 1} 題` : (sync.questionPlace(q).place || null))}</div>`)
      .join("");
    renderNextSetCard();

    // Bind interactive card controls + mount ink controllers for every question in the vertical document
    for (const q of slides) {
      const itemEl = docStack.querySelector(`.q-doc-item[data-qid="${CSS.escape(q.id)}"]`);
      if (!itemEl) continue;
      // One card that fails to set up must not stop the others (or the whole refresh).
      try {
        bindQuestionCard(itemEl, q);
      } catch (err) {
        console.warn("bindQuestionCard failed", q.id, err);
        inkNotReadyQids.add(q.id);
        hydratedQids.add(q.id); // nothing to hydrate into; keep the card locked
        showCardInkProblem(itemEl, "這題的筆跡區沒有準備好（筆跡都還在）・點此重新載入這組", () => renderWorkspace());
      }
    }
    paintRevealCoinBadges();

    const activeIdx = getActiveSlideIndex();
    const initialBatch = slides.length <= 10
      ? slides
      : slides.slice(Math.max(0, activeIdx - 2), Math.min(slides.length, Math.max(8, activeIdx + 5)));

    await hydrateQuestionsBatch(initialBatch);

    // Set up lazy ink hydration for long playlists (> 10 items) AFTER initial batch so observer never races with batch seq
    if (typeof IntersectionObserver !== "undefined" && slides.length > 10) {
      docLazyObserver = new IntersectionObserver((entries) => {
        entries.forEach((entry) => {
          if (!entry.isIntersecting) return;
          const qid = entry.target.dataset.qid;
          const q = sync.catalog.byQuestionId.get(qid);
          if (q && !hydratedQids.has(qid)) {
            hydrateQuestionCard(q, entry.target);
          }
        });
      }, { rootMargin: "1200px 0px" });
      docStack.querySelectorAll(".q-doc-item").forEach((el) => docLazyObserver.observe(el));
    }

    focusActiveQuestion(activeIdx);

    if (activeIdx > 0 && slides.length > 1) {
      requestAnimationFrame(() => scrollToQuestionIndex(activeIdx, { instant: true }));
    } else {
      window.scrollTo({ top: 0, behavior: "auto" });
    }
    maybeShowDockTour();
  }

  // First time on a question card: a short look at the pen toolbar. Seen once per device;
  // 設定 > 使用說明 can show it again (same key there).
  const DOCK_TOUR_KEY = "quiz_dock_tour_seen_v1";
  function maybeShowDockTour() {
    if (sync.isViewingStudent() || !window.UI?.coachmark) return;
    try { if (localStorage.getItem(DOCK_TOUR_KEY)) return; } catch (_) { return; }
    setTimeout(() => {
      if (state.view !== "workspace" || document.querySelector(".ui-dialog-layer, .ui-coach-layer")) return;
      const dock = document.getElementById("pencilDock");
      if (!dock || !dock.getBoundingClientRect().width) return;
      const pick = (sel) => dock.querySelector(sel);
      // Remember it as soon as it shows, not only on 知道了/略過: closing the app, an
      // auto-update reload or leaving mid-tour used to bring it back on every open.
      try { localStorage.setItem(DOCK_TOUR_KEY, "1"); } catch (_) {}
      window.UI.coachmark([
        {
          target: [pick('[data-tool="pen"]'), pick('[data-tool="highlighter"]')],
          title: "直接用筆寫",
          text: "Apple Pencil 寫在題目卡上就會留下筆跡，會自動存起來。手指用來捲動和兩指放大，不會畫到。"
        },
        {
          target: pick('[data-tool="eraser"]'),
          title: "橡皮擦",
          text: "已經選了橡皮擦時再點一次，可以換成「筆畫擦」（碰到整條就擦掉）或「局部擦」。"
        },
        {
          target: pick('[data-tool="lasso"]'),
          title: "套索",
          text: "把寫好的字圈起來，可以拖去別的地方、複製貼上、換顏色或刪除。"
        },
        {
          target: [document.getElementById("dockUndo"), document.getElementById("dockRedo")],
          title: "復原和重做",
          text: "寫錯就按復原，一次退一步；按太多次的話，用重做拿回來。清除整頁也能復原。"
        },
        {
          target: document.getElementById("dockFinger"),
          title: "想用手指寫字",
          text: "按這裡換成手指也能畫。這些說明在「設定」的「使用說明」裡可以再看一次。"
        }
      ]);
    }, 700);
  }

  function buildQuestionCardHtml(q, numLabel = null) {
    const att = getAttempt(q);
    const ch = sync.catalog.byChapterId.get(q.chapter_id);
    // A chapter sets its own self-check list (chapters.checks); this is only the fallback.
    const checks = ch?.checks || ["題意確認", "條件檢查", "過程驗算", "答案核對"];
    const sol = q.solution || {};
    const starred = isInMistakeBook(att);
    const mastered = att.review_status === "mastered";

    const conceptsHtml = (sol.prerequisite_concepts || []).length > 0
      ? `<ul>${sol.prerequisite_concepts.map((c) => `<li>${F.formatRichText(c)}</li>`).join("")}</ul>`
      : `<div style="color:var(--fg-muted);">本題無額外前置觀念補充。</div>`;

    const strategyHtml = (sol.thinking_strategy || []).length > 0
      ? `<ol>${sol.thinking_strategy.map((s) => `<li>${F.formatRichText(s)}</li>`).join("")}</ol>${window.CueArrows ? window.CueArrows.listHtml(q, F) : ""}`
      : `<div style="color:var(--fg-muted);">先整理題幹已知條件與所求目標再列式。</div>`;

    const optsList = q.options || [];
    const maxOptLen = optsList.reduce((m, o) => Math.max(m, F.visibleTextLength(o)), 0);
    const optLayoutCls = maxOptLen <= 16 ? "q-options compact" : "q-options stacked";
    const optionsHtml = optsList.length > 0
      ? `<div class="${optLayoutCls}">${optsList.map((opt, i) => {
          const letter = (opt.match(/^\s*(?:<[^>]+>\s*)*\(([A-E])\)/) || [])[1] || String.fromCharCode(65 + i);
          const sel = (att.selected_options || []).includes(letter);
          const mark = optionMarkClass(q, letter, att.selected_options, att.is_revealed && typeof att.is_correct === "boolean");
          const cls = ["opt-btn", sel ? "selected" : "", mark].filter(Boolean).join(" ");
          return `<button type="button" class="${cls}" data-letter="${letter}">${F.formatRichText(opt)}</button>`;
        }).join("")}</div>`
      : "";

    const optsBelow = F.optionsBelowPad(q);

    const svgClean = F.sanitizeSvg(q.svg_markup);
    const statusMeta = getQuestionStatusMeta(att, q);
    const hasHistoryInitially = (att.attempt_count || 1) > 1;
    const showRevInitially = sync.isViewingStudent() || hasHistoryInitially;
    const showFooterRetryInitially = !sync.isViewingStudent() && !hasHistoryInitially && hasAttemptWork(att);

    return `
      <article class="q-card">
        <div class="q-card-header">
          <div class="q-meta-left">
            <span class="badge dark">${F.escapeHtml(q.variant_label)}</span>
            <strong${numLabel && q.label ? ` title="${F.escapeHtml(q.label)}"` : ""}>${F.escapeHtml(numLabel || q.label)}</strong>
            <span class="${statusMeta.cls ? `badge ${statusMeta.cls}` : "badge"}" data-q-status-badge>${statusMeta.text}</span>
            ${(!sync.isViewingStudent() && hasUnseenFeedback(att)) ? `<span class="badge err" data-new-feedback-badge>老師新批改</span>` : ""}
            ${(sync.isViewingStudent() && att.teacher_feedback_at)
              ? (hasUnseenFeedback(att)
                ? `<span class="badge warn" title="學生還沒打開這題看你的批改">學生還沒看批改</span>`
                : `<span class="badge ok" title="學生打開這題看批改的時間">學生已看 ${F.escapeHtml(F.formatShortDate(att.feedback_seen_at))}</span>`)
              : ""}
            <span class="badge">${F.getTypeLabel(q.question_type)}</span>
            ${(q.tags || []).map((t) => `<span class="badge">${F.escapeHtml(t)}</span>`).join("")}
          </div>
          <div class="q-meta-right">
            ${!sync.isViewingStudent() ? `
              <button type="button" class="teacher-ink-toggle-btn hidden" data-action="toggle-teacher-ink" aria-pressed="true" title="顯示或隱藏老師的紅筆手寫批改">
                <span class="teacher-ink-dot"></span>
                <span data-teacher-ink-label>老師批改：顯示</span>
              </button>
              <button type="button" class="star-btn ${starred ? "active" : ""}" data-action="star">
                ${starred ? STAR_FILLED : STAR_OUTLINE}
                <span>${starred ? "已在錯題本" : "加入錯題本"}</span>
              </button>` : `<span class="badge err" style="font-size:11.5px;">紅筆批改圖層啟用中</span>`}
          </div>
        </div>

        ${reviewBarHtml(q)}

        <div class="revision-bar ${showRevInitially ? "" : "hidden"}" data-rev-bar data-has-history="${hasHistoryInitially ? "1" : "0"}">
          <div class="revision-pills" data-rev-pills>
            ${hasHistoryInitially
              ? `<button type="button" class="rev-pill active" data-rev="current">目前作答（第 ${att.attempt_count} 次）</button>`
              : `<span style="font-size:12px; color:var(--fg-muted);">作答紀錄</span>`}
          </div>
          ${!sync.isViewingStudent()
            ? `<button type="button" class="btn sm" data-action="new-retry">開新空白重練</button>`
            : `<span style="font-size:12px; color:var(--fg-muted);" data-teacher-telemetry>解題 ${F.formatSeconds(att.solve_seconds)} ・ 訂正 ${F.formatSeconds(att.review_seconds)}</span>`}
        </div>

        <!-- Dual Independent Collapsible Assist Bar + Full-Width Drawable Panels -->
        <div class="assist-section">
          <div class="assist-bar-ink-stage" data-assist-bar-ink>
            <canvas class="q-canvas assist-canvas"></canvas>
            <div class="assist-pill-bar">
              <button type="button" class="assist-pill-btn" data-assist-toggle="concept" aria-expanded="false">
                <svg class="assist-chevron" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4"><path d="m9 18 6-6-6-6"></path></svg>
                <span>基礎觀念</span>
                <span class="assist-note-dot hidden" data-assist-note-dot="concept" title="此區已有筆跡"></span>
                <span class="assist-pill-state">點擊展開</span>
              </button>
              <button type="button" class="assist-pill-btn" data-assist-toggle="hint" aria-expanded="false">
                <svg class="assist-chevron" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4"><path d="m9 18 6-6-6-6"></path></svg>
                <span>解題思路</span>
                <span class="assist-note-dot hidden" data-assist-note-dot="hint" title="此區已有筆跡"></span>
                <span class="assist-pill-state">點擊展開</span>
              </button>
            </div>
          </div>
          <div class="assist-panels">
            <div class="assist-card hidden" data-assist-panel="concept">
              <div class="assist-ink-stage" data-assist-ink="concept">
                <canvas class="q-canvas assist-canvas"></canvas>
                <div class="assist-card-head">
                  <span>基礎觀念</span>
                  <button type="button" class="assist-card-close" data-assist-close="concept">收合</button>
                </div>
                <div class="assist-body">${conceptsHtml}</div>
              </div>
            </div>
            <div class="assist-card hidden" data-assist-panel="hint">
              <div class="assist-ink-stage" data-assist-ink="hint">
                <canvas class="q-canvas assist-canvas"></canvas>
                <div class="assist-card-head">
                  <span>解題思路</span>
                  <button type="button" class="assist-card-close" data-assist-close="hint">收合</button>
                </div>
                <div class="assist-body">${strategyHtml}</div>
              </div>
            </div>
          </div>
        </div>

        <div class="q-stage-viewport">
          <div class="q-stage-sizer">
            <div class="q-stage">
              <canvas class="q-canvas"></canvas>
              <div class="q-body">
                <div class="q-stem-grid">
                  <div class="q-stem-text">
                    <div>${F.formatRichText(q.stem_html)}</div>
                    ${q.given_text ? `<div class="q-given">${F.formatRichText(q.given_text)}</div>` : ""}
                  </div>
                  ${svgClean ? `<div class="q-svg-box">${svgClean}</div>` : ""}
                </div>
                ${optsBelow ? "" : optionsHtml}
              </div>
              <div class="q-pad" style="height:${att.pad_height || 260}px;">
                <span class="q-pad-label">手寫作答與筆記區（支援 Apple Pencil 直接書寫）</span>
              </div>
            </div>
            ${optsBelow ? `
            <div class="opt-ink-stage" data-opt-ink>
              <canvas class="q-canvas"></canvas>
              ${optionsHtml}
            </div>` : ""}
          </div>
        </div>

        <div class="q-footer">
          <div class="checks-group">
            ${checks.map((ck, idx) => {
              const checked = !!(att.self_checks && att.self_checks[idx]);
              return `<label class="check-chip ${checked ? "checked" : ""}">
                <input type="checkbox" data-check-idx="${idx}" ${checked ? "checked" : ""} ${sync.isViewingStudent() ? "disabled" : ""}>
                <span>${F.formatRichText(ck)}</span>
              </label>`;
            }).join("")}
          </div>
          <div class="q-footer-actions">
            ${!sync.isViewingStudent()
              ? `<button type="button" class="btn sm ${showFooterRetryInitially ? "" : "hidden"}" data-action="new-retry" data-footer-retry>開新空白重練</button>` : ""}
            ${!sync.isViewingStudent()
              ? `<button type="button" class="btn ok sm ${canMarkMastered(att) ? "" : "hidden"}" data-action="mastered">標記已攻克</button>` : ""}
            <button type="button" class="btn primary reveal-btn" data-action="reveal">
              <span data-reveal-label>${att.is_revealed ? "展開詳解" : "核對詳解"}</span>${revealCoinBadgeHtml(q, att)}
            </button>
          </div>
        </div>

        ${(!sync.isViewingStudent() && canAutoMark(q)) ? `
        <div class="reveal-confirm hidden" data-reveal-confirm role="group" aria-label="確定核對答案">
          <div class="reveal-confirm-text" data-reveal-confirm-text></div>
          <div class="reveal-confirm-actions">
            <button type="button" class="btn sm" data-action="reveal-cancel">再想想</button>
            <button type="button" class="btn primary sm" data-action="reveal-confirm">確定核對</button>
          </div>
        </div>` : ""}

        <div class="sol-panel hidden" data-sol-panel>
          ${buildSolutionPanelHtml(q, att)}
        </div>

        ${(sync.isTeacher() || (att.teacher_note || "").trim())
          ? `<div class="teacher-note-box">
               <div class="teacher-note-head">
                 <span>批註與課後提醒</span>
                 ${sync.isViewingStudent() ? `<button type="button" class="btn sm primary" data-action="save-note">儲存批註</button>` : ""}
               </div>
               ${sync.isViewingStudent()
                 ? `<textarea class="textarea" data-note-input rows="2" placeholder="輸入針對此題的批改回饋或提醒...">${F.escapeHtml(att.teacher_note || "")}</textarea>`
                 : `<div style="font-size:13.5px; color:var(--fg);">${F.formatRichText(att.teacher_note || "")}</div>`}
             </div>`
          : ""}
      </article>
    `;
  }

  // A free-response question is graded once per attempt; a new grade only after 開新空白重練.
  function selfGraded(att) {
    return !!att?.is_revealed && typeof att.is_correct === "boolean";
  }

  function autoGradeHtml(q, att) {
    if (!att.is_revealed || typeof att.is_correct !== "boolean") return "";
    const who = sync.isViewingStudent() ? "學生的答案" : "你的答案";
    return `<div class="auto-grade">
        ${att.is_correct ? `<span class="badge ok">答對</span>` : `<span class="badge err">答錯${isInMistakeBook(att) ? "（已收進錯題本）" : ""}</span>`}
        <span class="auto-grade-detail">${who}：${F.escapeHtml(choiceListText(att.selected_options))}</span>
      </div>`;
  }

  function buildSolutionPanelHtml(q, att) {
    const sol = q.solution || {};
    const finalAns = sol.final_answer || q.answer_text || "";
    const resultBadge = att.is_revealed && typeof att.is_correct === "boolean"
      ? (att.is_correct ? `<span class="badge ok">答對</span>` : `<span class="badge err">答錯${isInMistakeBook(att) ? "（已收進錯題本）" : ""}</span>`)
      : "";

    const selfGradeHtml = canAutoMark(q)
      ? `<div data-grade-area>${autoGradeHtml(q, att)}</div>`
      : !sync.isViewingStudent()
      ? `<div class="self-grade-bar${selfGraded(att) ? " locked" : ""}" role="group" aria-label="作答自評">
           <button type="button" class="self-grade-btn ok ${att.is_correct === true ? "active" : ""}" data-action="self-grade" data-result="ok" aria-pressed="${att.is_correct === true}"${selfGraded(att) ? " disabled" : ""}>${att.is_correct === true ? UI.checkMarkHtml(false) : ""}<span>我答對了</span>${gradeCoinBadgeHtml(q, att, 2)}</button>
           <button type="button" class="self-grade-btn wrong ${att.is_correct === false ? "active" : ""}" data-action="self-grade" data-result="wrong" aria-pressed="${att.is_correct === false}"${selfGraded(att) ? " disabled" : ""}><span>${isTrialReview(q) ? "這題答錯" : "這題答錯（收進錯題本）"}</span>${gradeCoinBadgeHtml(q, att, 1)}</button>
           <span class="self-grade-pre-hint">對照詳解後選一個。按下就定了，不能改；想重寫要按上方的「開新空白重練」。</span>
           <span class="self-grade-lock-hint">已自評。要重新作答，請按上方的「開新空白重練」。</span>
         </div>`
      : resultBadge;

    const storyHtml = sol.phenomenon_story
      ? `<div class="sol-block sol-story-block">
           <div class="sol-block-title">① 題目情境在說什麼？</div>
           <div class="sol-story-body">${F.formatRichText(sol.phenomenon_story)}</div>
             ${F.solutionFiguresHtml(sol, "story")}
         </div>`
      : "";

    const formulasHtml = (sol.core_formulas || []).length > 0
      ? `<div class="sol-block sol-formulas-block">
           <div class="sol-block-title">② 需要用到的核心公式與定義</div>
           <div class="sol-formula-list">
             ${sol.core_formulas.map((f) => `
               <div class="sol-formula-card">
                 ${f.title ? `<div class="sol-formula-name">${F.formatRichText(f.title)}</div>` : ""}
                 ${f.latex ? F.renderKatex(f.latex, true) : ""}
                 ${(f.variables || []).length > 0
                   ? `<ul class="sol-var-list">${f.variables.map((v) => `<li>${F.formatRichText(v)}</li>`).join("")}</ul>`
                   : ""}
               </div>`).join("")}
           </div>
         </div>`
      : "";

    const stepsTitle = (sol.phenomenon_story || (sol.core_formulas || []).length > 0)
      ? "③ 逐步解題過程"
      : "完整解題步驟";

    const stepsHtml = (sol.steps || []).length > 0
      ? `<div class="sol-block">
           <div class="sol-block-title">${stepsTitle}</div>
           ${sol.steps.map((st, idx) => `
             <div class="sol-step">
               <div class="sol-step-head">${F.formatRichText(st.title || `步驟 ${idx + 1}`)}</div>
               <div class="sol-step-body">${F.formatRichText(st.body)}</div>
               ${F.solutionFiguresHtml(sol, `step${idx + 1}`)}
             </div>`).join("")}
         </div>`
      : "";

    const diagHtml = (sol.option_analysis || []).length > 0
      ? `<div class="sol-block">
           <div class="sol-block-title">${q.question_type === "free_response" ? "各小題核對要點" : "逐選項診斷"}</div>
           <div class="opt-diag-list">
             ${sol.option_analysis.map((o) => {
               const vCls = o.verdict === "正確" ? "ok" : o.verdict === "錯誤" ? "err" : "info";
               return `<div class="opt-diag-row">
                 <span class="opt-diag-label">${F.formatRichText(o.label)}</span>
                 <span class="badge ${vCls}">${F.escapeHtml(o.verdict)}</span>
                 <div style="flex:1;">${F.formatRichText(o.detail)}</div>
               </div>`;
             }).join("")}
           </div>
         </div>`
      : "";

    const trapsHtml = (sol.common_traps || []).length > 0
      ? `<div class="sol-block">
           <div class="sol-block-title">常見分岔點檢查</div>
           <ul class="sol-list">${sol.common_traps.map((t) => `<li>${F.formatRichText(t)}</li>`).join("")}</ul>
         </div>`
      : "";

    const takeawayHtml = sol.takeaway
      ? `<div class="sol-block" style="border-left:3px solid var(--primary);">
           <div class="sol-block-title">帶走一句話</div>
           <div class="sol-takeaway">${F.formatRichText(sol.takeaway)}</div>
         </div>`
      : "";

    return `
      <div class="sol-ink-stage">
        <canvas class="q-canvas sol-canvas"></canvas>
        <div class="sol-ink-content">
          <div class="sol-answer-banner">
            <div class="sol-answer-main">
              <div class="sol-answer-label">標準答案</div>
              <div class="sol-answer-val">${F.formatRichText(finalAns)}</div>
            </div>
            ${selfGradeHtml}
          </div>
          ${storyHtml}
          ${formulasHtml}
          ${stepsHtml}
          ${diagHtml}
          ${trapsHtml}
          ${takeawayHtml}
        </div>
        <div class="sol-pad" style="height:88px;">
          <span class="q-pad-label">詳解筆記區（支援 Apple Pencil 直接於詳解上畫重點與補充筆記）</span>
        </div>
      </div>
      <div class="sol-footer-collapse">
        <button type="button" class="btn sm" data-action="collapse-sol">收合詳解並回到題目</button>
      </div>
    `;
  }

  // 試寫區: the bar the teacher sees on a question students don't get yet.
  function reviewBarHtml(q) {
    if (!sync.canSeeTrialQuestions() || sync.isQuestionPublished(q)) return "";
    const returned = q.review_status === "returned";
    return `
        <div class="review-bar" data-review-bar>
          <div class="review-bar-text">
            ${returned
              ? `<span class="badge err">已退回</span><span>學生看不到。${q.review_note ? F.escapeHtml(q.review_note) : "修好之後再發行。"}</span>`
              : `<span class="badge warn">試寫</span><span>只有你看得到，寫過沒問題再發行給學生。</span>`}
          </div>
          <div class="review-bar-actions">
            ${returned ? "" : `<button type="button" class="btn sm" data-review-action="returned">退回</button>`}
            <button type="button" class="btn primary sm" data-review-action="published">通過發行</button>
          </div>
        </div>`;
  }

  function bindReviewBar(slideEl, q) {
    slideEl.addEventListener("click", async (e) => {
      const btn = e.target.closest("[data-review-action]");
      if (!btn || !slideEl.contains(btn)) return;
      const status = btn.dataset.reviewAction;
      let note = "";
      if (status === "returned") {
        const answer = await UI.prompt({
          title: "退回這題",
          message: "哪裡有問題？可以留空。",
          placeholder: "例如：答案算錯、圖看不清楚",
          multiline: true,
          okText: "退回"
        });
        if (answer === null) return;
        note = answer;
      }
      try {
        await window.withButtonLoading(btn, () => sync.setQuestionReview([q.id], status, note));
        // A published question keeps an empty bar, so 復原 can put the bar back in the same place.
        const redrawBar = () => {
          const bar = slideEl.querySelector("[data-review-bar]");
          const next = reviewBarHtml(q);
          if (bar) bar.outerHTML = next ? next.trim() : `<div data-review-bar hidden></div>`;
        };
        redrawBar();
        showToast(
          status === "published" ? `已發行，學生重新整理後就看得到${sync.openedPlacesNote()}` : "已退回，學生看不到這題",
          status === "published" ? sync.publishUndoAction([q.id], redrawBar) : null
        );
      } catch (err) {
        UI.toastError("操作失敗", err);
      }
    });
  }

  let lastInkChangeAt = 0; // see drawNewerAnswers

  function bindQuestionCard(slideEl, q) {
    const att = getAttempt(q);
    bindReviewBar(slideEl, q);
    inkNotReadyQids.add(q.id);
    slideEl.addEventListener("pointerdown", (e) => {
      if (e.pointerType !== "pen" && !(e.pointerType === "touch" && state.tool.fingerDraw)) return;
      if (!inkNotReadyQids.has(q.id) || !e.target.closest(".q-stage, .opt-ink-stage, .assist-section, .sol-ink-stage")) return;
      const now = Date.now();
      if (now - (bindQuestionCard._lastWaitToast || 0) < 2500) return;
      bindQuestionCard._lastWaitToast = now;
      showToast(slideEl.querySelector("[data-ink-retry]") ? "這題的筆跡還沒載入成功，請先點「重試」" : "筆跡載入中，請稍候再寫");
    }, true);
    const stageEl = slideEl.querySelector(".q-stage");
    const sizerEl = slideEl.querySelector(".q-stage-sizer");
    const canvasEl = stageEl?.querySelector(".q-canvas");
    const padEl = stageEl?.querySelector(".q-pad");
    const optStageEl = slideEl.querySelector("[data-opt-ink]");

    let solInk = null;
    let assistBarInk = null;
    let conceptInk = null;
    let hintInk = null;

    const exportMergedInk = () => {
      const qExp = ink.exportState();
      const sExp = solInk ? solInk.exportState() : { strokes: [] };
      const barExp = assistBarInk ? assistBarInk.exportState() : { strokes: [] };
      const cExp = conceptInk ? conceptInk.exportState() : { strokes: [] };
      const hExp = hintInk ? hintInk.exportState() : { strokes: [] };
      const merged = window.QuestionInkController.mergeLayers(qExp.strokes, sExp.strokes, {
        assist_bar: barExp.strokes,
        concept: cExp.strokes,
        hint: hExp.strokes
      });
      return { merged, qExp, cExp, hExp };
    };

    const emitPracticeInk = (merged, padHeight) => {
      if (sync.isViewingStudent()) {
        sync.emitRealtimeInkSync("teacher_ink_sync", {
          kind: "practice",
          qId: q.id,
          strokes: merged
        });
      } else {
        sync.emitRealtimeInkSync("student_ink_sync", {
          kind: "practice",
          qId: q.id,
          strokes: merged,
          pad_height: padHeight
        });
      }
    };

    const resendPracticeInk = () => {
      if (state.inkControllers.get(q.id) !== ink || isQuestionRevisionPreview(q.id)) return;
      const { merged, qExp } = exportMergedInk();
      emitPracticeInk(merged, qExp.pad_height);
    };

    const commitCombinedStrokes = () => {
      const { merged, qExp, cExp, hExp } = exportMergedInk();
      realtimeResenders.set(q.id, resendPracticeInk);

      // Teacher Inspection Mode: save strictly to independent teacher_strokes overlay — NEVER touch student strokes!
      if (sync.isViewingStudent()) {
        att.teacher_strokes = merged;
        const cTotal = (conceptInk?.bgStrokes?.length || 0) + cExp.strokes.length;
        const hTotal = (hintInk?.bgStrokes?.length || 0) + hExp.strokes.length;
        updateAssistNoteDots(slideEl, { concept: cTotal, hint: hTotal });
        sync.scheduleSaveTeacherStrokes(sync.viewingStudentId, q.id, merged);
        emitPracticeInk(merged);
        return;
      }

      timeTracker.markInteraction();
      lastInkChangeAt = Date.now();
      att.strokes = merged;
      att.has_strokes = merged.length > 0;
      att.stroke_count = merged.length;
      att.pad_height = qExp.pad_height;
      updateAssistNoteDots(slideEl, {
        concept: cExp.strokes.length + (conceptInk?.overlayStrokes?.length || 0),
        hint: hExp.strokes.length + (hintInk?.overlayStrokes?.length || 0)
      });
      updateCardStatusUI(slideEl, att);
      sync.scheduleSaveAttempt(q, att, { ink: true });
      emitPracticeInk(merged, qExp.pad_height);
    };

    const practiceStagePrefix = `p:${q.id}`;
    const sharedInkHooks = {
      getToolState: () => state.tool,
      getScale: () => (cardZoomPan ? cardZoomPan.getScale() : 1),
      isReadOnly: () => isQuestionRevisionPreview(q.id) || inkNotReadyQids.has(q.id),
      // Only stages near the screen keep canvas pixels (iPad Safari blanks every canvas
      // once all of them together pass its memory limit); the rest redraw on return.
      releaseOffscreen: true,
      onActivate: (ctrl) => {
        state.activeInk = ctrl;
        const idx = Number(slideEl.dataset.qidx);
        if (!Number.isNaN(idx)) focusActiveQuestion(idx, { syncInk: false });
        if (!sync.isViewingStudent()) timeTracker.markInteraction();
      },
      onClipboardChange: (hasClip) => {
        document.getElementById("dockPaste")?.classList.toggle("hidden", !hasClip);
      },
      onUndoPush: (ctrl) => {
        window.QuestionInkController.dropRedo(state.redoHistory);
        state.undoHistory.push(ctrl);
        if (state.undoHistory.length > 300) state.undoHistory.shift();
      },
      onLaserEmit: (ev) => sync.emitRealtimeLaser(ev),
      onLiveStroke: (stageKey, stroke) => {
        sync.emitRealtimeLiveStroke(stageKey, stroke, sync.isViewingStudent() ? "overlay" : "bg");
      },
      onChange: () => commitCombinedStrokes(),
      // Let one pen stroke run across the question, the guide bar/panels and the solution notes.
      getHandoffTargets: () => [ink, ink.optPeer, assistBarInk, conceptInk, hintInk, solInk].filter(Boolean)
    };

    const ink = new window.QuestionInkController({
      key: q.id,
      stageKey: practiceStagePrefix,
      stageEl,
      sizerEl,
      canvasEl,
      padEl,
      optionStageEl: optStageEl,
      optionCanvasEl: optStageEl?.querySelector(".q-canvas"),
      // While an answer can still be picked, a pen tap on an option picks it.
      penTapsOptions: () => !sync.isViewingStudent() && !(att.is_revealed && canAutoMark(q)),
      ...sharedInkHooks
    });
    ink.setFingerDrawMode(state.tool.fingerDraw);
    ink.optPeer?.setFingerDrawMode(state.tool.fingerDraw);
    state.inkControllers.set(q.id, ink);

    // Mount dedicated Ink Layers for Assist Bar (collapsed/always-visible) + Concept + Hint Panels
    const mountAssistInk = (selector, suffix) => {
      const el = slideEl.querySelector(selector);
      const cvs = el?.querySelector(".assist-canvas");
      if (!el || !cvs) return null;
      const ctrl = new window.QuestionInkController({
        key: `${q.id}::${suffix}`,
        stageKey: `${practiceStagePrefix}::${suffix}`,
        stageEl: el,
        canvasEl: cvs,
        padEl: null,
        ignoreButtonsForPen: true,
        ...sharedInkHooks
      });
      ctrl.setFingerDrawMode(state.tool.fingerDraw);
      return ctrl;
    };
    assistBarInk = mountAssistInk("[data-assist-bar-ink]", "assist_bar");
    conceptInk = mountAssistInk('[data-assist-ink="concept"]', "concept");
    hintInk = mountAssistInk('[data-assist-ink="hint"]', "hint");
    state.assistInkControllers.set(q.id, { bar: assistBarInk, concept: conceptInk, hint: hintInk });

    // Mount dedicated Solution Ink Layer so students can highlight & annotate directly on solutions!
    const solStageEl = slideEl.querySelector(".sol-ink-stage");
    const solCanvasEl = solStageEl?.querySelector(".sol-canvas");
    const solPadEl = solStageEl?.querySelector(".sol-pad");
    if (solStageEl && solCanvasEl) {
      solInk = new window.QuestionInkController({
        key: `${q.id}::sol`,
        stageKey: `${practiceStagePrefix}::sol`,
        stageEl: solStageEl,
        canvasEl: solCanvasEl,
        padEl: solPadEl,
        defaultPadHeight: 88,
        minPadHeight: 64,
        ignoreButtonsForPen: true,
        ...sharedInkHooks
      });
      solInk.setFingerDrawMode(state.tool.fingerDraw);
      state.solInkControllers.set(q.id, solInk);
    }

    // Student toggle for showing/hiding Teacher Red-Pen Ink overlay
    const teacherToggleBtn = slideEl.querySelector('[data-action="toggle-teacher-ink"]');
    if (teacherToggleBtn) {
      teacherToggleBtn.addEventListener("click", () => {
        const nextVis = teacherToggleBtn.getAttribute("aria-pressed") !== "true";
        teacherToggleBtn.setAttribute("aria-pressed", String(nextVis));
        teacherToggleBtn.classList.toggle("off", !nextVis);
        const lbl = teacherToggleBtn.querySelector("[data-teacher-ink-label]");
        if (lbl) lbl.textContent = nextVis ? "老師批改：顯示" : "老師批改：已隱藏";
        [ink, solInk, assistBarInk, conceptInk, hintInk].forEach((c) => c?.setOverlayVisible?.(nextVis));
      });
    }

    // Apply current zoom to this stage
    applyZoomToStage(stageEl, sizerEl, ink);

    // Star bookmark toggle
    slideEl.querySelector('[data-action="star"]')?.addEventListener("click", () => {
      toggleQuestionBookmark(q, () => repaintMistakeControls(q));
    });

    // Mark mastered
    slideEl.querySelector('[data-action="mastered"]')?.addEventListener("click", () => {
      markQuestionMastered(q, () => repaintMistakeControls(q));
    });

    // Dual independent assist pill toggles + full-width drawable panels
    // 條件 → 公式 arrows (solution.cues): shown only while 解題思路 is open.
    const cueArrows = window.CueArrows?.attach(slideEl.querySelector(".q-card"), q);
    const setAssistOpen = (kind, isOpen) => {
      const btn = slideEl.querySelector(`[data-assist-toggle="${kind}"]`);
      const panel = slideEl.querySelector(`[data-assist-panel="${kind}"]`);
      if (!btn || !panel) return;
      btn.classList.toggle("open", isOpen);
      btn.setAttribute("aria-expanded", String(isOpen));
      const stateEl = btn.querySelector(".assist-pill-state");
      if (stateEl) stateEl.textContent = isOpen ? "收合" : "點擊展開";
      panel.classList.toggle("hidden", !isOpen);
      if (kind === "hint") cueArrows?.setVisible(isOpen);
      if (isOpen) {
        const targetCtrl = kind === "concept" ? conceptInk : hintInk;
        requestAnimationFrame(() => {
          targetCtrl?.syncCanvasSize();
          cardZoomPan?.syncHostHeight?.();
        });
      } else {
        requestAnimationFrame(() => cardZoomPan?.syncHostHeight?.());
      }
      if (isOpen && !sync.isViewingStudent()) {
        timeTracker.markInteraction();
        if (kind === "concept" && !att.opened_concept) {
          att.opened_concept = true;
          sync.scheduleSaveAttempt(q, att);
        }
        if (kind === "hint" && !att.opened_hint) {
          att.opened_hint = true;
          sync.scheduleSaveAttempt(q, att);
        }
      }
    };

    slideEl.querySelectorAll("[data-assist-toggle]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const kind = btn.dataset.assistToggle;
        const willOpen = !btn.classList.contains("open");
        setAssistOpen(kind, willOpen);
      });
    });
    slideEl.querySelectorAll("[data-assist-close]").forEach((btn) => {
      btn.addEventListener("click", () => setAssistOpen(btn.dataset.assistClose, false));
    });

    // Option selection
    // Picks on a quick tap's lift (see QBQuickTap in js/zoom_pan.js), not the delayed click.
    const onOptionTap = window.QBQuickTap || ((el, fn) => el.addEventListener("click", fn));
    slideEl.querySelectorAll(".opt-btn").forEach((btn) => {
      onOptionTap(btn, () => {
        if (sync.isViewingStudent() || isQuestionRevisionPreview(q.id)) return;
        if (att.is_revealed && canAutoMark(q) && typeof att.is_correct === "boolean") {
          showToast("這題已經核對過答案。想重新作答，請按「開新空白重練」");
          return;
        }
        const idx = Number(slideEl.dataset.qidx);
        if (!Number.isNaN(idx)) focusActiveQuestion(idx);
        timeTracker.markInteraction();
        const letter = btn.dataset.letter;
        const curr = new Set(att.selected_options || []);
        if (q.question_type === "multi_choice") {
          if (curr.has(letter)) curr.delete(letter);
          else curr.add(letter);
        } else {
          curr.clear();
          curr.add(letter);
        }
        att.selected_options = [...curr].sort();
        slideEl.querySelectorAll(".opt-btn").forEach((b) => {
          b.classList.toggle("selected", curr.has(b.dataset.letter));
        });
        paintRevealConfirm(); // the question may be open already: keep it saying what is picked now
        updateCardStatusUI(slideEl, att);
        sync.scheduleSaveAttempt(q, att);
      });
    });

    // Self-checks
    slideEl.querySelectorAll("[data-check-idx]").forEach((chk) => {
      chk.addEventListener("change", () => {
        if (sync.isViewingStudent()) return;
        timeTracker.markInteraction();
        const idx = Number(chk.dataset.checkIdx);
        att.self_checks = Array.isArray(att.self_checks) ? att.self_checks.slice() : [false, false, false, false];
        att.self_checks[idx] = chk.checked;
        chk.closest(".check-chip")?.classList.toggle("checked", chk.checked);
        sync.scheduleSaveAttempt(q, att);
      });
    });

    // Reveal / Hide Solution (preserves .sol-ink-stage DOM & redraws solution strokes cleanly on open!)
    const syncSolCanvasOnOpen = () => {
      requestAnimationFrame(() => solInk?.syncCanvasSize());
    };

    // Choice questions: checking the answer marks it, so it asks once more first.
    const confirmBar = slideEl.querySelector("[data-reveal-confirm]");
    const revealBtnEl = () => slideEl.querySelector('.q-footer [data-action="reveal"]');
    const hideRevealConfirm = () => {
      if (!confirmBar) return;
      confirmBar.classList.add("hidden");
      revealBtnEl()?.classList.remove("hidden");
    };
    const paintRevealConfirm = () => {
      const picked = normChoiceList(att.selected_options);
      const textEl = confirmBar?.querySelector("[data-reveal-confirm-text]");
      if (textEl) {
        textEl.textContent = picked.length
          ? `你選的是 ${picked.join("、")}。確定要核對嗎？核對後會自動判對錯，這次的答案就不能再改。`
          : isTrialReview(q)
          ? "你還沒選答案。這題還沒發行，直接看詳解會記為答錯，但不會收進錯題本。"
          : "你還沒選答案。直接看詳解的話，這題會記為答錯並收進錯題本。";
      }
    };
    const askRevealConfirm = () => {
      paintRevealConfirm();
      confirmBar.classList.remove("hidden");
      revealBtnEl()?.classList.add("hidden");
      confirmBar.querySelector('[data-action="reveal-confirm"]')?.focus({ preventScroll: true });
    };
    const applyAutoMark = () => {
      const ok = autoMarkIsCorrect(q, att.selected_options);
      att.is_correct = ok;
      if (!ok && !isTrialReview(q)) {
        att.bookmarked = true;
        if (att.review_status !== "mastered") att.review_status = "needs_review";
      }
      const area = slideEl.querySelector("[data-grade-area]");
      if (area) area.innerHTML = autoGradeHtml(q, att);
      slideEl.querySelectorAll(".opt-btn").forEach((b) => {
        b.classList.remove("correct", "wrong", "missed-correct");
        const mark = optionMarkClass(q, b.dataset.letter, att.selected_options, true);
        if (mark) b.classList.add(mark);
      });
      const starBtn = slideEl.querySelector('[data-action="star"]');
      if (starBtn && isInMistakeBook(att)) {
        starBtn.classList.add("active");
        starBtn.innerHTML = `${STAR_FILLED}<span>已在錯題本</span>`;
      }
      return ok;
    };
    // Checked before this version, with no right/wrong recorded: mark it now.
    if (!sync.isViewingStudent() && canAutoMark(q) && att.is_revealed && typeof att.is_correct !== "boolean") {
      applyAutoMark();
      updateCardStatusUI(slideEl, att);
      sync.scheduleSaveAttempt(q, att);
    }
    confirmBar?.querySelector('[data-action="reveal-cancel"]')?.addEventListener("click", hideRevealConfirm);
    confirmBar?.querySelector('[data-action="reveal-confirm"]')?.addEventListener("click", (e) => {
      // The coin starts where the 核對 press was, even if the page moves after it.
      const originRect = e.currentTarget.getBoundingClientRect();
      hideRevealConfirm();
      toggleSolutionPanel(false, { confirmed: true, originRect });
    });

    const toggleSolutionPanel = (forceHide = false, { confirmed = false, originRect = null } = {}) => {
      const panel = slideEl.querySelector("[data-sol-panel]");
      if (!panel) return;
      const cardIdx = Number(slideEl.dataset.qidx);
      const scrollBackToCard = () => {
        if (!Number.isNaN(cardIdx)) scrollToQuestionIndex(cardIdx);
      };

      if (sync.isViewingStudent()) {
        const willHide = forceHide || !panel.classList.contains("hidden");
        panel.classList.toggle("hidden", willHide);
        const revBtn = slideEl.querySelector('[data-action="reveal"]');
        setRevealLabel(revBtn, willHide ? "展開詳解" : "收合詳解");
        if (!willHide) syncSolCanvasOnOpen();
        if (forceHide) scrollBackToCard();
        return;
      }

      if (!att.is_revealed && !forceHide && canAutoMark(q) && !confirmed && confirmBar) {
        askRevealConfirm();
        return;
      }

      if (!att.is_revealed && !forceHide) {
        // Before anything else changes: this saves the seconds so far, and that save would take the
        // right/wrong mark with it. Then the save below finds nothing new, and no coin flies.
        timeTracker.setPhase("review");
        att.is_revealed = true;
        const autoOk = canAutoMark(q) ? applyAutoMark() : null;
        updateCardStatusUI(slideEl, att);
        const saved = sync.scheduleSaveAttempt(q, att, { immediate: true });
        if (typeof autoOk === "boolean") {
          celebrateAnswerToken(q, slideEl, saved, {
            originEl: slideEl.querySelector('.q-footer [data-action="reveal"]'),
            originRect: originRect || slideEl.querySelector('.q-footer [data-action="reveal"]')?.getBoundingClientRect() || null
          });
        }
        panel.classList.remove("hidden", "anim-reveal");
        void panel.offsetWidth;
        panel.classList.add("anim-reveal");
        syncSolCanvasOnOpen();
        const revBtn = slideEl.querySelector('[data-action="reveal"]');
        setRevealLabel(revBtn, "收合詳解");
        if (typeof autoOk === "boolean") triggerAnswerFeedback(slideEl, autoOk, isInMistakeBook(att));
      } else {
        const willHide = forceHide || !panel.classList.contains("hidden");
        panel.classList.toggle("hidden", willHide);
        if (!willHide) {
          panel.classList.remove("anim-reveal");
          void panel.offsetWidth;
          panel.classList.add("anim-reveal");
          syncSolCanvasOnOpen();
        }
        const revBtn = slideEl.querySelector('[data-action="reveal"]');
        setRevealLabel(revBtn, willHide ? "展開詳解" : "收合詳解");
        if (forceHide) scrollBackToCard();
      }
    };

    slideEl.querySelector('[data-action="reveal"]')?.addEventListener("click", (e) => {
      toggleSolutionPanel(false, { originRect: e.currentTarget.getBoundingClientRect() });
    });
    slideEl.querySelector("[data-sol-panel]")?.addEventListener("click", (e) => {
      if (e.target.closest('[data-action="collapse-sol"]')) {
        toggleSolutionPanel(true);
        return;
      }
      const gradeBtn = e.target.closest('[data-action="self-grade"]');
      if (gradeBtn && !sync.isViewingStudent()) {
        if (selfGraded(att) || gradeBtn.disabled) return;
        const isOk = gradeBtn.dataset.result === "ok";
        att.is_revealed = true;
        att.is_correct = isOk;
        if (!isOk && !isTrialReview(q)) {
          att.bookmarked = true;
          att.review_status = "needs_review";
        }
        const saved = sync.scheduleSaveAttempt(q, att, { immediate: true });
        celebrateAnswerToken(q, slideEl, saved, { originEl: gradeBtn, originRect: gradeBtn.getBoundingClientRect() });
        const panel = slideEl.querySelector("[data-sol-panel]");
        panel?.querySelectorAll('[data-action="self-grade"]').forEach((b) => {
          b.classList.toggle("active", b === gradeBtn);
          b.setAttribute("aria-pressed", String(b === gradeBtn));
          b.disabled = true;
        });
        panel?.querySelector(".self-grade-bar")?.classList.add("locked");
        if (isOk && !gradeBtn.querySelector(".check-mark")) gradeBtn.insertAdjacentHTML("afterbegin", UI.checkMarkHtml(true));
        const starBtn = slideEl.querySelector('[data-action="star"]');
        if (starBtn && isInMistakeBook(att)) {
          starBtn.classList.add("active");
          starBtn.innerHTML = `${STAR_FILLED}<span>已在錯題本</span>`;
        }
        updateCardStatusUI(slideEl, att);
        triggerAnswerFeedback(slideEl, isOk, isInMistakeBook(att));
      }
    });

    // Clean-Canvas Retry (archives previous strokes + options to attempt_revisions)
    slideEl.querySelectorAll('[data-action="new-retry"]').forEach((retryBtn) => {
      retryBtn.addEventListener("click", async () => {
        setTopLoading(true);
        try {
          timeTracker.flush();
          const res = await sync.archiveAndStartRetry(q, att, {
            mode: isInMistakeBook(att) ? "review" : "practice",
            durationSeconds: att.solve_seconds || 0
          });
          if (res) {
            state.attempts[q.id] = res.attempt;
            state.activeRevisionByQid.delete(q.id);
            const idx = Number(slideEl.dataset.qidx);
            if (!Number.isNaN(idx)) {
              if (state.wsMode === "chapter") state.variantIndex = idx;
              else state.playlistIndex = idx;
            }
            showToast(`已封存前次筆跡，開始第 ${res.attempt.attempt_count} 次空白重練`);
            await renderWorkspace();
          }
        } catch (err) {
          showToast(/fetch|network|網路|abort|timeout/i.test(String(err?.message || err))
            ? "封存重練失敗：網路不穩，請連上網路後再試"
            : "封存重練失敗，請稍後再試，若一直出現請告訴老師");
          try { console.warn("[archive] failed", err); } catch (_) {}
        } finally {
          setTopLoading(false);
        }
      });
    });

    // Teacher note: saves itself a moment after typing stops and when the box loses
    // focus (kept on this device and retried if the connection drops). The button
    // still saves right away.
    const noteTa = slideEl.querySelector("[data-note-input]");
    if (noteTa && sync.isViewingStudent()) {
      const studentId = sync.viewingStudentId;
      const queueNote = (immediate) => {
        if (noteTa.value === (att.teacher_note || "") && !immediate) return undefined;
        att.teacher_note = noteTa.value;
        return sync.scheduleSaveTeacherNote(studentId, q.id, noteTa.value, { immediate });
      };
      noteTa.addEventListener("input", () => queueNote(false));
      noteTa.addEventListener("blur", () => {
        if (noteTa.value !== (att.teacher_note || "") || sync.teacherInkPendingCount() > 0) queueNote(true);
      });
      slideEl.querySelector('[data-action="save-note"]')?.addEventListener("click", async () => {
        setTopLoading(true);
        try {
          const ok = await queueNote(true);
          showToast(ok === false
            ? "批註還沒存到雲端，已暫存在這台裝置，恢復連線後會自動上傳"
            : "已儲存老師批註（不影響學員筆跡）");
        } finally {
          setTopLoading(false);
        }
      });
    }
  }

  // Never throws: a card that fails half way stays locked (so a half-loaded card can't
  // save over its ink) with a retry notice, and the rest of the group keeps loading.
  async function hydrateQuestionCard(q, itemEl) {
    const seq = hydrateRenderSeq;
    try {
      await hydrateQuestionCardInner(q, itemEl);
    } catch (err) {
      console.warn("hydrateQuestionCard failed", q?.id, err);
      if (!q || seq !== hydrateRenderSeq) return;
      inkNotReadyQids.add(q.id);
      hydratedQids.delete(q.id);
      showCardInkProblem(itemEl, "筆跡暫時顯示不出來（筆跡都還在）・點此重試", () => hydrateQuestionCard(q, itemEl));
    }
  }

  async function hydrateQuestionCardInner(q, itemEl) {
    if (!q || !itemEl || hydratedQids.has(q.id)) return;
    hydratedQids.add(q.id);
    const seq = hydrateRenderSeq;
    const ink = state.inkControllers.get(q.id);
    const solInk = state.solInkControllers.get(q.id);
    const assistGroup = state.assistInkControllers.get(q.id) || {};
    const targetUserId = sync.getTargetUserId?.();
    const att = getAttempt(q);
    const expectStrokes = Boolean(att.has_strokes || (att.stroke_count || 0) > 0);
    const cachedDetail = targetUserId ? sync.detailCache?.get(`${targetUserId}::${q.id}`) : null;
    const isCached = Boolean(cachedDetail && !(expectStrokes && (!cachedDetail.strokes || cachedDetail.strokes.length === 0) && !cachedDetail._explicitEmpty));
    const padEl = itemEl.querySelector(".q-pad");
    if (!isCached && padEl) padEl.classList.add("loading-ink");

    const showInkLoadFailed = () => {
      const stage = itemEl.querySelector(".q-stage");
      if (!stage || stage.querySelector("[data-ink-retry]")) return;
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "ink-load-retry";
      btn.dataset.inkRetry = "1";
      btn.textContent = "筆跡載入失敗・點此重試（重試成功前無法書寫，以免蓋掉原本的筆跡）";
      btn.addEventListener("click", (e) => {
        e.stopPropagation();
        btn.remove();
        hydratedQids.delete(q.id);
        hydrateQuestionCard(q, itemEl);
      });
      stage.appendChild(btn);
    };

    let detail = { strokes: [], pad_height: 260, revisions: [] };
    try {
      detail = await sync.loadQuestionDetail(q.id, { expectStrokes });
    } catch (_) {
      hydratedQids.delete(q.id);
      if (seq === hydrateRenderSeq) showInkLoadFailed();
      return;
    } finally {
      if (padEl) padEl.classList.remove("loading-ink");
    }
    if (seq !== hydrateRenderSeq) {
      hydratedQids.delete(q.id);
      return;
    }
    if (detail?._loadFailed) {
      // Keep the card locked and leave att.strokes alone, so timer/option saves
      // stay metadata-only and never replace the cloud ink with an empty list.
      hydratedQids.delete(q.id);
      showInkLoadFailed();
      return;
    }
    inkNotReadyQids.delete(q.id);

    const loadAllLayers = (studentStrokes, padH, previewMode, teacherStrokes = []) => {
      const stu = window.QuestionInkController.splitLayers(studentStrokes);
      const tea = window.QuestionInkController.splitLayers(teacherStrokes);
      const inspecting = sync.isViewingStudent();

      if (inspecting && !previewMode) {
        // Teacher Mode: student ink goes to read-only bgStrokes; teacher ink goes to editable strokes
        ink?.loadState({ strokes: tea.qStrokes, pad_height: padH }, { previewMode: false });
        ink?.setBackgroundStrokes(stu.qStrokes);
        solInk?.loadState({ strokes: tea.solStrokes, pad_height: 88 }, { previewMode: false });
        solInk?.setBackgroundStrokes(stu.solStrokes);
        assistGroup.bar?.loadState({ strokes: tea.assistBarStrokes }, { previewMode: false });
        assistGroup.bar?.setBackgroundStrokes(stu.assistBarStrokes);
        assistGroup.concept?.loadState({ strokes: tea.conceptStrokes }, { previewMode: false });
        assistGroup.concept?.setBackgroundStrokes(stu.conceptStrokes);
        assistGroup.hint?.loadState({ strokes: tea.hintStrokes }, { previewMode: false });
        assistGroup.hint?.setBackgroundStrokes(stu.hintStrokes);
      } else {
        // Student Mode (or Archived Revision Preview): student ink is primary; teacher ink sits safely on top overlay
        ink?.setBackgroundStrokes([]);
        solInk?.setBackgroundStrokes([]);
        assistGroup.bar?.setBackgroundStrokes([]);
        assistGroup.concept?.setBackgroundStrokes([]);
        assistGroup.hint?.setBackgroundStrokes([]);

        ink?.loadState({ strokes: stu.qStrokes, pad_height: padH }, { previewMode });
        solInk?.loadState({ strokes: stu.solStrokes, pad_height: 88 }, { previewMode });
        assistGroup.bar?.loadState({ strokes: stu.assistBarStrokes }, { previewMode });
        assistGroup.concept?.loadState({ strokes: stu.conceptStrokes }, { previewMode });
        assistGroup.hint?.loadState({ strokes: stu.hintStrokes }, { previewMode });

        const ov = tea;
        ink?.setOverlayStrokes(ov.qStrokes);
        solInk?.setOverlayStrokes(ov.solStrokes);
        assistGroup.bar?.setOverlayStrokes(ov.assistBarStrokes);
        assistGroup.concept?.setOverlayStrokes(ov.conceptStrokes);
        assistGroup.hint?.setOverlayStrokes(ov.hintStrokes);
      }

      updateAssistNoteDots(itemEl, {
        concept: stu.conceptStrokes.length + tea.conceptStrokes.length,
        hint: stu.hintStrokes.length + tea.hintStrokes.length
      });

      const toggleBtn = itemEl.querySelector('[data-action="toggle-teacher-ink"]');
      if (toggleBtn) {
        const hasTeacherInk = Array.isArray(teacherStrokes) && teacherStrokes.length > 0;
        toggleBtn.classList.toggle("hidden", !hasTeacherInk);
      }
    };

    // Never clobber strokes that the user ALREADY drew on this card while async hydration was in flight!
    const liveStrokeCount =
      (ink?.strokes?.length || 0)
      + (ink?.optPeer?.strokes?.length || 0)
      + (solInk?.strokes?.length || 0)
      + (assistGroup.bar?.strokes?.length || 0)
      + (assistGroup.concept?.strokes?.length || 0)
      + (assistGroup.hint?.strokes?.length || 0);

    const fetchedTeacherStrokes = Array.isArray(detail.teacher_strokes) ? detail.teacher_strokes : [];
    att.teacher_strokes = fetchedTeacherStrokes;

    if (liveStrokeCount === 0) {
      att.strokes = detail.strokes;
      att.pad_height = detail.pad_height || att.pad_height || 260;
      loadAllLayers(detail.strokes, att.pad_height, false, fetchedTeacherStrokes);
    } else if (!sync.isViewingStudent() && fetchedTeacherStrokes.length > 0) {
      // Even if student already started drawing while hydrating, still mount teacher's red-pen overlay on top!
      const tea = window.QuestionInkController.splitLayers(fetchedTeacherStrokes);
      ink?.setOverlayStrokes(tea.qStrokes);
      solInk?.setOverlayStrokes(tea.solStrokes);
      assistGroup.bar?.setOverlayStrokes(tea.assistBarStrokes);
      assistGroup.concept?.setOverlayStrokes(tea.conceptStrokes);
      assistGroup.hint?.setOverlayStrokes(tea.hintStrokes);
      itemEl.querySelector('[data-action="toggle-teacher-ink"]')?.classList.remove("hidden");
    }

    // Populate revision history timeline pills ONLY when archived history exists (avoid misleading "第 1 次" on fresh cards)
    const revBar = itemEl.querySelector("[data-rev-bar]");
    const pillsWrap = itemEl.querySelector("[data-rev-pills]");
    if (pillsWrap) {
      const revs = detail.revisions || [];
      const hasHistory = revs.length > 0;
      if (revBar) {
        revBar.dataset.hasHistory = hasHistory ? "1" : "0";
      }
      if (hasHistory) {
        const currLabel = `目前作答（第 ${att.attempt_count || (revs.length + 1)} 次）`;
        pillsWrap.innerHTML = `<button type="button" class="rev-pill active" data-rev="current">${currLabel}</button>` +
          revs.map((r, idx) => {
            const md = F.formatMonthDay(r.created_at);
            const tag = r.is_correct === true ? "對" : r.is_correct === false ? "錯" : "";
            return `<button type="button" class="rev-pill" data-rev="${idx}">第 ${r.revision_no} 次${md ? ` (${md})` : ""}${tag ? `・${tag}` : ""}</button>`;
          }).join("");

        pillsWrap.querySelectorAll(".rev-pill").forEach((btn) => {
          btn.addEventListener("click", () => {
            pillsWrap.querySelectorAll(".rev-pill").forEach((b) => b.classList.remove("active"));
            btn.classList.add("active");
            if (btn.dataset.rev === "current") {
              state.activeRevisionByQid.delete(q.id);
              loadAllLayers(att.strokes, att.pad_height, false, att.teacher_strokes || []);
              applyOptionVisuals(itemEl, q, att.selected_options || [], att.is_revealed && typeof att.is_correct === "boolean");
            } else {
              const rIdx = Number(btn.dataset.rev);
              const rev = revs[rIdx];
              if (!rev) return;
              state.activeRevisionByQid.set(q.id, rIdx);
              // Show the red pen the teacher left on that attempt (read-only).
              loadAllLayers(rev.strokes || [], rev.pad_height || 260, true, Array.isArray(rev.teacher_strokes) ? rev.teacher_strokes : []);
              applyOptionVisuals(itemEl, q, rev.selected_options || [], typeof rev.is_correct === "boolean");
            }
          });
        });
      } else {
        pillsWrap.innerHTML = `<span style="font-size:12px; color:var(--fg-muted);">作答紀錄</span>`;
      }
      updateCardStatusUI(itemEl, att);
    }
  }

  // A notice on the card's writing area; the card stays locked until the action fixes it.
  function showCardInkProblem(itemEl, text, onRetry) {
    const stage = itemEl?.querySelector(".q-stage");
    if (!stage || stage.querySelector("[data-ink-retry]")) return;
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "ink-load-retry";
    btn.dataset.inkRetry = "1";
    btn.textContent = text;
    btn.addEventListener("pointerdown", (e) => e.stopPropagation());
    btn.addEventListener("click", (e) => {
      e.stopPropagation();
      btn.remove();
      onRetry();
    });
    stage.appendChild(btn);
  }

  async function hydrateQuestionsBatch(questions) {
    const seq = hydrateRenderSeq;
    const docStack = document.getElementById("questionDocStack");
    if (!docStack || !questions.length) return;
    const uncached = questions.some((q) => {
      const uid = sync.getTargetUserId?.();
      return !(uid && sync.detailCache?.has(`${uid}::${q.id}`));
    });
    if (uncached) setTopLoading(true);
    try {
      await Promise.all(
        questions.map((q) => {
          const el = docStack.querySelector(`.q-doc-item[data-qid="${CSS.escape(q.id)}"]`);
          if (!el) return Promise.resolve();
          return hydrateQuestionCard(q, el);
        })
      );
    } finally {
      if (uncached) setTopLoading(false);
    }
    if (seq === hydrateRenderSeq && cardZoomPan) {
      cardZoomPan.syncHostHeight();
    }
  }

  function focusActiveQuestion(idx, { syncInk = true } = {}) {
    const slides = getCurrentSlides();
    if (!slides.length) return;
    const clamped = Math.max(0, Math.min(idx, slides.length - 1));
    if (state.wsMode === "chapter") state.variantIndex = clamped;
    else state.playlistIndex = clamped;

    const q = slides[clamped];
    if (syncInk && q) {
      const ink = state.inkControllers.get(q.id);
      if (ink) state.activeInk = ink;
    }
    // Safety net: ensure focused question is always hydrated even after rapid scrolling
    if (q && !hydratedQids.has(q.id)) {
      const el = document.querySelector(`#questionDocStack .q-doc-item[data-qid="${CSS.escape(q.id)}"]`);
      if (el) hydrateQuestionCard(q, el);
    }
    updatePageDotsSelection(clamped);

    if (q && !sync.isViewingStudent()) {
      recordLastProgress(q);
      const att = getAttempt(q);
      timeTracker.focusQuestion(q.id, att.is_revealed ? "review" : "solve");
      noteFeedbackSeen(q);
    }
  }

  function applyOptionVisuals(slideEl, q, selectedList, revealed = false) {
    const selSet = new Set(selectedList || []);
    slideEl.querySelectorAll(".opt-btn").forEach((btn) => {
      const l = btn.dataset.letter;
      btn.classList.toggle("selected", selSet.has(l));
      btn.classList.remove("correct", "wrong", "missed-correct");
      const mark = optionMarkClass(q, l, selectedList, revealed);
      if (mark) btn.classList.add(mark);
    });
  }

  let programmaticScrollUntil = 0;
  let visualDotIdx = 0;

  function getStickyHeaderOffset() {
    const topbar = document.querySelector("#viewWorkspace .ws-topbar");
    const pencilBar = document.getElementById("pencilBarWrap");
    const barOnTop = !document.body.classList.contains("tb-bottom");
    return (topbar?.offsetHeight || 58) + (barOnTop ? (pencilBar?.offsetHeight || 52) : 0) + 12;
  }

  function scrollToQuestionIndex(idx, { instant = false } = {}) {
    const slides = getCurrentSlides();
    if (!slides.length) return;
    const clamped = Math.max(0, Math.min(idx, slides.length - 1));
    const q = slides[clamped];
    const docStack = document.getElementById("questionDocStack");
    const targetEl = q && docStack
      ? docStack.querySelector(`.q-doc-item[data-qid="${CSS.escape(q.id)}"]`)
      : null;

    focusActiveQuestion(clamped);
    if (q && targetEl && !hydratedQids.has(q.id)) {
      hydrateQuestionCard(q, targetEl);
    }

    if (targetEl) {
      programmaticScrollUntil = Date.now() + (instant ? 180 : 600);
      const rect = targetEl.getBoundingClientRect();
      const targetY = Math.max(0, window.scrollY + rect.top - getStickyHeaderOffset());
      window.scrollTo({ top: targetY, behavior: instant ? "auto" : "smooth" });
    }
  }

  function updatePageDotsSelection(overrideIdx = null) {
    const activeIdx = overrideIdx !== null ? overrideIdx : getActiveSlideIndex();
    visualDotIdx = activeIdx;
    const dots = document.querySelectorAll("#wsPageDots .page-dot");
    let matched = false;
    dots.forEach((dot) => {
      const isAct = Number(dot.dataset.pidx) === activeIdx;
      if (isAct) matched = true;
      dot.classList.toggle("active", isAct);
      dot.setAttribute("aria-selected", String(isAct));
    });
    const countEl = document.querySelector("#wsPageDots .page-dots-count");
    if (countEl) {
      const total = getCurrentSlides().length;
      countEl.textContent = `${activeIdx + 1}/${total}`;
    }
    if (!matched && dots.length > 0) {
      renderWorkspacePageDots();
    }
    updateWorkspaceHeaderSub(activeIdx);
  }

  // --------------------------------------------------------------------------
  // Native 120fps Pinch-to-Zoom Canvas Sync
  // --------------------------------------------------------------------------
  function applyZoomToStage(stageEl, sizerEl, ink) {
    if (ink) ink.syncCanvasSize();
  }

  // --------------------------------------------------------------------------
  // Slide-Over Directory Drawer
  // --------------------------------------------------------------------------

  // 整單元發行 (teacher only, not while looking at a student): under each unit in the 目錄
  // that still has 試寫 practice questions, or that students can't open yet.
  function tocReviewStripHtml(r) {
    if (!sync.canSeeTrialQuestions() || !sync.reviewAvailable()) return "";
    const sum = sync.rowReviewSummary(r.id);
    if (!sum.draft.length && !sum.returned.length && !sum.closed) return "";
    const bits = [];
    if (sum.draft.length) bits.push(`<span class="badge warn">試寫 ${sum.draft.length} 題</span>`);
    if (sum.returned.length) bits.push(`<span class="badge err">退回 ${sum.returned.length} 題</span>`);
    if (sum.closed) bits.push(`<span class="toc-review-note">學生還看不到這組</span>`);
    return `
          <div class="toc-review" data-toc-review="${F.escapeHtml(r.id)}">
            <div class="toc-review-text">${bits.join("")}</div>
            ${sum.draft.length ? `<button type="button" class="btn sm primary" data-publish-row="${F.escapeHtml(r.id)}">整單元發行</button>` : ""}
          </div>`;
  }

  // Redraw the 試寫 bars of the questions on screen after their status changed elsewhere.
  function redrawReviewBars(questionIds) {
    for (const id of questionIds || []) {
      const q = sync.catalog.byQuestionId.get(String(id));
      const slideEl = document.querySelector(`#questionDocStack .q-doc-item[data-qid="${CSS.escape(String(id))}"]`);
      const bar = slideEl?.querySelector("[data-review-bar]");
      if (!q || !bar) continue;
      const next = reviewBarHtml(q);
      bar.outerHTML = next ? next.trim() : `<div data-review-bar hidden></div>`;
    }
  }

  async function publishUnitFromToc(btn) {
    const sum = sync.rowReviewSummary(btn.dataset.publishRow);
    if (!sum.row || !sum.draft.length) return;
    const notes = [];
    const chClosed = sync.catalog.byChapterId.get(sum.row.chapter_id)?.is_active === false;
    if (chClosed) notes.push("這一章現在學生還看不到，發行後這一章和這組會一起打開。");
    else if (sum.closed) notes.push("這組現在學生還看不到，發行後會一起打開。");
    if (sum.returned.length) notes.push(`已退回的 ${sum.returned.length} 題不會一起發行。`);
    if (sum.examDraft.length) notes.push(`這組另有 ${sum.examDraft.length} 題考卷專用題會留在試寫，考卷才不會提早給學生看到。`);
    if (!await UI.confirm({
      title: `發行「${sum.row.title}」？`,
      message: `這組的 ${sum.draft.length} 題試寫題會發行給學生。${notes.length ? `\n\n${notes.join("\n\n")}` : ""}`,
      okText: "發行"
    })) return;
    const ids = sum.draft.map((q) => q.id);
    const rerender = () => {
      redrawReviewBars(ids);
      if (document.getElementById("conceptDrawer")?.classList.contains("open")) openDirectoryDrawer();
    };
    try {
      const n = await window.withButtonLoading(btn, () => sync.setQuestionReview(ids, "published"));
      showToast(`已發行 ${n} 題，學生重新整理後就看得到${sync.openedPlacesNote()}`, sync.publishUndoAction(ids, rerender));
      rerender();
    } catch (err) {
      UI.toastError("發行失敗", err);
    }
  }

  function openDirectoryDrawer() {
    const body = document.getElementById("drawerBody");
    if (state.wsMode === "chapter") {
      const ch = sync.catalog.byChapterId.get(state.currentChapterId);
      if (!ch) return;
      document.getElementById("drawerTitle").textContent = `${ch.code} 核心觀念目錄`;
      const viewing = sync.isViewingStudent();
      const chapterSummary = viewing
        ? `<div class="toc-teacher-summary"><span class="tstat-label">整章</span>${teacherCountsHtml(countTeacherStates(ch.questions))}</div>`
        : "";
      body.innerHTML = chapterSummary + ch.rows.map((r, idx) => {
        const active = idx === state.rowIndex;
        const done = r.questions.filter((q) => isAttemptDone(state.attempts[q.id])).length;
        if (viewing) {
          // 每一題一個小圓點（綠對、紅錯、黃還沒對答案、空心還沒寫），後面是這組的數字。
          const pips = r.questions.map((q, qi) => {
            const st = teacherAnswerState(state.attempts[q.id], q);
            return `<span class="toc-pip st-${st}" title="第 ${qi + 1} 題・${TEACHER_STATE_META[st].text}"></span>`;
          }).join("");
          return `
          <button type="button" class="btn ${active ? "primary" : ""}" data-jump-row="${idx}" style="width:100%; justify-content:space-between; margin-bottom:8px; text-align:left; white-space:normal; padding:10px 12px;">
            <span class="toc-num">${idx + 1}</span>
            <div style="flex:1; min-width:0;">
              <div style="font-size:11.5px; opacity:0.75;">${F.escapeHtml(r.cat_short)}</div>
              <div style="font-weight:600; font-size:13.5px;">${F.escapeHtml(r.title)}</div>
              <div class="toc-teacher-row"><span class="toc-pips">${pips}</span>${teacherCountsHtml(countTeacherStates(r.questions), { showNone: false })}</div>
            </div>
          </button>`;
        }
        return `
          <button type="button" class="btn ${active ? "primary" : ""}" data-jump-row="${idx}" style="width:100%; justify-content:space-between; margin-bottom:8px; text-align:left; white-space:normal; padding:10px 12px;">
            <span class="toc-num">${idx + 1}</span>
            <div style="flex:1; min-width:0;">
              <div style="font-size:11.5px; opacity:0.75;">${F.escapeHtml(r.cat_short)}</div>
              <div style="font-weight:600; font-size:13.5px;">${F.escapeHtml(r.title)}</div>
            </div>
            <span class="badge">${done}/${r.questions.length}</span>
          </button>${lessonOf(r.id) ? `<button type="button" class="btn sm toc-lesson" data-open-lesson="${F.escapeHtml(r.id)}">${LESSON_ICON}<span>教學區</span>${lessonDraftBadge(lessonOf(r.id))}</button>` : ""}${tocReviewStripHtml(r)}`;
      }).join("");
      bindLessonLinks(body);
      body.querySelectorAll("[data-publish-row]").forEach((btn) => {
        btn.addEventListener("click", () => publishUnitFromToc(btn));
      });
      body.querySelectorAll("[data-jump-row]").forEach((btn) => {
        btn.addEventListener("click", () => {
          window.withButtonLoading(btn, async () => {
            await openChapterWorkspace(state.currentChapterId, Number(btn.dataset.jumpRow), 0, state.wsReturnView);
            document.getElementById("conceptDrawer").classList.remove("open");
          });
        });
      });
    } else {
      const all = state.playlistAll.length;
      const from = state.playlistFrom;
      document.getElementById("drawerTitle").textContent = `練習清單（${all} 題）`;
      const partBtns = [];
      for (let i = 0; all > PLAYLIST_PART && i < all; i += PLAYLIST_PART) {
        partBtns.push(`<option value="${i}"${i === from ? " selected" : ""}>第 ${i + 1} 到 ${Math.min(all, i + PLAYLIST_PART)} 題</option>`);
      }
      body.innerHTML = (partBtns.length ? `<select class="select" id="drawerPartSel" aria-label="選一批題目" style="margin-bottom:10px;">${partBtns.join("")}</select>` : "")
        + state.playlistQuestions.map((q, idx) => {
        const active = idx === state.playlistIndex;
        const ch = sync.catalog.byChapterId.get(q.chapter_id);
        return `
          <button type="button" class="btn ${active ? "primary" : ""}" data-jump-pl="${idx}" style="width:100%; justify-content:space-between; margin-bottom:8px; text-align:left; padding:10px 12px;">
            <span>${from + idx + 1}）${F.escapeHtml(sync.questionPlace(q, { forStudent: sync.isViewingStudent() }).full)}</span>
            ${sync.isViewingStudent()
              ? (() => { const st = teacherAnswerState(state.attempts[q.id], q); const m = TEACHER_STATE_META[st]; return `<span class="${m.cls ? `badge ${m.cls}` : "badge"}">${m.text}</span>`; })()
              : `<span class="badge">${F.getTypeLabel(q.question_type)}</span>`}
          </button>`;
      }).join("");
      document.getElementById("drawerPartSel")?.addEventListener("change", async (e) => {
        document.getElementById("conceptDrawer").classList.remove("open");
        await goPlaylistPart(Number(e.target.value));
      });
      body.querySelectorAll("[data-jump-pl]").forEach((btn) => {
        btn.addEventListener("click", () => {
          document.getElementById("conceptDrawer").classList.remove("open");
          scrollToQuestionIndex(Number(btn.dataset.jumpPl));
        });
      });
    }
    document.getElementById("conceptDrawer").classList.add("open");
  }

  // --------------------------------------------------------------------------
  // Bind Global Events & Boot
  // --------------------------------------------------------------------------
  // Login errors from Supabase come in English ("Invalid login credentials", "Load failed").
  function loginErrorText(err) {
    const raw = String(err?.message || err || "");
    if (/invalid login|invalid_credentials|invalid_grant|email not confirmed/i.test(raw)) return "帳號或密碼不正確，請再試一次";
    if (/rate limit|too many/i.test(raw)) return "嘗試次數太多，請稍等一分鐘再試";
    if (/fetch|network|load failed|abort|timeout|offline/i.test(raw)) return "無法連上伺服器，請確認網路後再試";
    if (/尚未設定 Supabase/.test(raw)) return "無法載入登入元件，請確認網路後重新開啟 App";
    return "登入失敗，請稍後再試或詢問老師";
  }

  function bindEvents() {
    // Login form
    document.getElementById("loginForm").addEventListener("submit", async (e) => {
      e.preventDefault();
      const msgEl = document.getElementById("loginMsg");
      const btn = document.getElementById("loginSubmitBtn");
      if (!sync.requireOnline("登入帳號")) {
        msgEl.textContent = "目前處於離線狀態，請連線網路後再登入帳號";
        msgEl.className = "form-msg show err";
        return;
      }
      let rawEmail = document.getElementById("loginEmail").value.trim();
      const pw = document.getElementById("loginPassword").value;
      if (rawEmail && !rawEmail.includes("@")) {
        rawEmail = `${rawEmail}@${window.CHEM_CONFIG?.DEFAULT_EMAIL_DOMAIN || "tutor.com"}`;
      }

      msgEl.className = "form-msg";
      await window.withButtonLoading(btn, async () => {
        try {
          await sync.signIn(rawEmail, pw);
          // Don't leave the password in the form (a shared iPad shows it to the next student).
          document.getElementById("loginPassword").value = "";
          await routeAfterAuth();
        } catch (err) {
          msgEl.textContent = loginErrorText(err);
          msgEl.className = "form-msg show err";
        }
      });
    });

    initAppDrawer();
    initAvatarMenu();

    // Logout buttons (blocked when offline so unsynced local work is never lost)
    document.querySelectorAll(".logout-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        window.withButtonLoading(btn, async () => {
          const ok = await sync.signOut();
          if (!ok) return;
          state.attempts = {};
          // Shared iPads: the next student must not find the last one's id and password
          // in the form, or their pen settings and cached work in memory. Start clean.
          document.getElementById("loginEmail").value = "";
          document.getElementById("loginPassword").value = "";
          showView("login");
          const url = new URL(window.location.href);
          url.search = "";
          await window.BackGesture?.leave();
          window.location.replace(url.toString());
        });
      });
    });

    // Admin entry / return buttons (online-only)
    document.querySelectorAll(".admin-entry-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        if (!sync.requireOnline("開啟管理儀表板")) return;
        window.withButtonLoading(btn, async () => {
          sync.viewingStudentId = null;
          showView("admin");
          await admin.open();
        });
      });
    });
    ["subReturnAdminBtn", "chReturnAdminBtn", "wsReturnAdminBtn", "pastReturnAdminBtn"].forEach((id) => {
      const btn = document.getElementById(id);
      btn?.addEventListener("click", () => {
        if (!sync.requireOnline("返回管理儀表板")) return;
        window.withButtonLoading(btn, async () => {
          sync.viewingStudentId = null;
          showView("admin");
          await admin.open();
        });
      });
    });

    // 個人資料頁：頭貼選單最上面那列（initAvatarMenu）、後台側邊欄的「我的個人資料」
    const adminProfileBtn = document.getElementById("adminProfileBtn");
    adminProfileBtn?.addEventListener("click", () => {
      window.withButtonLoading(adminProfileBtn, async () => {
        sync.viewingStudentId = null;
        await profilePage?.open({ origin: "admin" });
      });
    });

    // Navigation back buttons
    const pastBackBtn = document.getElementById("pastBackBtn");
    pastBackBtn?.addEventListener("click", () => {
      window.withButtonLoading(pastBackBtn, () => openSubjectHub());
    });
    const backToSubjectsBtn = document.getElementById("backToSubjectsBtn");
    backToSubjectsBtn.addEventListener("click", () => {
      // A 歷屆試題 subject's year list goes back to the 歷屆試題 page.
      window.withButtonLoading(backToSubjectsBtn, () => (
        sync.isPastPaperSubject(state.currentSubjectId) ? openPastPapers() : openSubjectHub()
      ));
    });
    const filterBackBtn = document.getElementById("filterBackBtn");
    filterBackBtn.addEventListener("click", () => {
      window.withButtonLoading(filterBackBtn, () => {
        if (state.filterOriginView === "chapters" && state.currentSubjectId) return openChapterHub(state.currentSubjectId);
        return openSubjectHub();
      });
    });
    document.getElementById("filterResetBtn").addEventListener("click", () => {
      Object.values(state.filter).forEach((s) => s.clear());
      state.filterShown = FILTER_PAGE;
      state.filterMore = {};
      renderFilterExplorer();
    });

    // Optional practice timer controls
    const optChk = document.getElementById("optTimerEnable");
    const optMode = document.getElementById("optTimerMode");
    const optMin = document.getElementById("optTimerMinutes");
    const optUnit = document.getElementById("optTimerMinUnit");
    const syncTimerInputs = () => {
      const on = optChk.checked;
      optMode.classList.toggle("hidden", !on);
      const isCountdown = on && optMode.value === "countdown";
      optMin.classList.toggle("hidden", !isCountdown);
      optUnit.classList.toggle("hidden", !isCountdown);
    };
    optChk.addEventListener("change", syncTimerInputs);
    optMode.addEventListener("change", syncTimerInputs);

    const startFilteredBtn = document.getElementById("startFilteredPracticeBtn");
    startFilteredBtn.addEventListener("click", async () => {
      const list = getFilteredQuestions();
      if (!state.filter.statuses.has("needs_review") || sync.isViewingStudent()) {
        window.withButtonLoading(startFilteredBtn, () => launchFilteredPlaylist(list, 0));
        return;
      }
      // 全部重練: say how many get archived before doing it.
      const withWork = list.filter((q) => hasAttemptWork(state.attempts[q.id]));
      if (withWork.length && !await UI.confirm({
        title: `${withWork.length} 題全部重練？`,
        message: `全部重練會把 ${withWork.length} 題的上次作答（含筆跡和老師紅筆）收進歷次紀錄，每題換成空白頁。\n\n`
          + `舊的作答不會刪掉，之後可以在題目上方的歷次紀錄看到。\n\n`
          + (list.length > PLAYLIST_PART ? `題目一批 ${PLAYLIST_PART} 題，打開哪一批才會換那一批的空白頁。\n\n` : "")
          + `只想看上次怎麼寫或老師的批改，請按清單裡的「看上次作答」。`,
        okText: "全部重練"
      })) return;
      window.withButtonLoading(startFilteredBtn, () => launchFilteredPlaylist(list, 0, { archive: withWork }));
    });

    // Workspace back & navigation
    const wsBackBtn = document.getElementById("wsBackBtn");
    wsBackBtn.addEventListener("click", () => {
      window.withButtonLoading(wsBackBtn, async () => {
        if (state.wsReturnView === "admin") {
          if (!sync.requireOnline("返回管理儀表板")) return;
          sync.viewingStudentId = null;
          showView("admin");
          await admin.open(state.wsAdminTab || "review");
        } else if (state.wsReturnView === "lesson" && lessonOf(lessonPage?.lesson?.row_id)) {
          lessonPage.resume();
        } else if (state.wsReturnView === "filter") {
          renderFilterExplorer();
          showView("filter");
        } else if (state.wsReturnView === "subjects") {
          await openSubjectHub();
        } else if (state.wsReturnView === "past") {
          await openPastPapers();
        } else if (state.currentSubjectId) {
          await openChapterHub(state.currentSubjectId);
        } else {
          await openSubjectHub();
        }
      });
    });

    // Vertical document scroll-spy: tracks which question card is in view and updates topbar dots immediately
    let docScrollRafId = null;
    const syncActiveQuestionFromScroll = () => {
      docScrollRafId = null;
      const wsView = document.getElementById("viewWorkspace");
      if (!wsView || !wsView.classList.contains("active")) return;
      if (Date.now() < programmaticScrollUntil) return;
      const docStack = document.getElementById("questionDocStack");
      if (!docStack || !docStack.children.length) return;

      const anchorY = getStickyHeaderOffset() + Math.min(180, window.innerHeight * 0.22);
      const items = [...docStack.children];
      let bestIdx = 0;
      let bestDist = Infinity;

      for (let i = 0; i < items.length; i++) {
        const rect = items[i].getBoundingClientRect();
        if (rect.top <= anchorY && rect.bottom >= anchorY) {
          bestIdx = i;
          bestDist = 0;
          break;
        }
        const dist = Math.abs(rect.top - anchorY);
        if (dist < bestDist) {
          bestDist = dist;
          bestIdx = i;
        }
      }

      if (bestIdx !== visualDotIdx) {
        focusActiveQuestion(bestIdx);
      }
    };

    window.addEventListener("scroll", () => {
      if (!docScrollRafId) {
        docScrollRafId = requestAnimationFrame(syncActiveQuestionFromScroll);
      }
    }, { passive: true });

    // Vertical Document GPU Zoom & Pan Engine (Full-bleed paper, Topbar & Pencil Bar stay 1.0x)
    cardZoomPan = new window.CardZoomPanController({
      workspaceEl: document.getElementById("viewWorkspace"),
      hostEl: document.getElementById("questionDocHost"),
      contentEl: document.getElementById("questionDocStack"),
      resetPillEl: document.getElementById("zoomResetPill"),
      resetTextEl: document.getElementById("zoomResetText"),
      isFingerDrawOn: () => state.tool.fingerDraw,
      isLassoDragging: () => Boolean(state.activeInk && state.activeInk.isLassoInteractionActive()),
      onZoomSettled: () => {
        forEachInkController((ink) => ink.syncCanvasSize());
      }
    });
    window.__CARD_ZOOM__ = cardZoomPan;

    // Practice clock pill pause/resume
    document.getElementById("wsClockPill").addEventListener("click", () => practiceClock.togglePause());

    // Top Sticky Pencil Dock (Pen / Highlighter / Dual Eraser / GoodNotes Lasso / Dual Laser Pointer)
    const eraserPopover = document.getElementById("eraserModePopover");
    const laserPopover = document.getElementById("laserModePopover");
    const closeEraserPopover = () => {
      eraserPopover?.classList.add("hidden");
    };
    const closeLaserPopover = () => {
      laserPopover?.classList.add("hidden");
    };
    const positionToolPopover = (pop, anchorBtn) => {
      if (!pop || !anchorBtn) return;
      pop.classList.remove("hidden");
      const rect = anchorBtn.getBoundingClientRect();
      const popW = pop.offsetWidth || 210;
      // 往寫字那隻手的反方向打開，手不會擋住：右手往左展開，左撇子往右展開
      const lefty = document.body.classList.contains("hand-left");
      const want = lefty ? rect.left : rect.right - popW;
      const left = Math.max(10, Math.min(window.innerWidth - popW - 10, want));
      const popH = pop.offsetHeight || 120;
      const top = rect.bottom + 8 + popH > window.innerHeight - 10
        ? Math.max(10, rect.top - popH - 8)
        : rect.bottom + 8;
      pop.style.left = `${Math.round(left)}px`;
      pop.style.top = `${Math.round(top)}px`;
    };
    const openEraserPopover = (anchorBtn) => {
      closeLaserPopover();
      positionToolPopover(eraserPopover, anchorBtn);
    };
    const openLaserPopover = (anchorBtn) => {
      closeEraserPopover();
      positionToolPopover(laserPopover, anchorBtn);
    };

    const setActiveToolMode = (mode) => {
      state.tool.mode = mode;
      document.querySelectorAll("#pencilDock [data-tool]").forEach((b) => {
        b.classList.toggle("active", b.dataset.tool === mode);
      });
      closeEraserPopover();
      closeLaserPopover();
      if (mode !== "lasso") {
        forEachInkController((c) => c.clearSelection?.(true));
      }
      if (mode !== "eraser") {
        forEachInkController((c) => c.hideEraserCursor?.());
      }
      if (mode !== "laser") {
        forEachInkController((c) => c.clearLaser?.());
      }
    };

    // Apple Pencil toolbar instant-tap: bypass iPadOS Safari's Scribble / text-select / micro-drag
    // click disambiguation on the drawing toolbar so rapid stylus taps (especially Undo) execute at 0ms.
    const suppressStylusGesturesOnDock = (el) => {
      if (!el) return;
      el.addEventListener("touchstart", (e) => {
        const t = e.touches && e.touches[0];
        if (t && t.touchType === "stylus") {
          e.preventDefault();
        }
      }, { passive: false });
    };
    const bindInstantDockAction = (el, handler) => {
      if (!el) return;
      let lastPenAt = 0;
      let pressTimer = null;
      const clearPressed = () => {
        if (pressTimer) { clearTimeout(pressTimer); pressTimer = null; }
        el.classList.remove("is-pressed");
      };
      el.addEventListener("pointerdown", (e) => {
        if (e.pointerType !== "pen") return;
        if (typeof e.button === "number" && e.button !== 0) return;
        e.preventDefault();
        lastPenAt = performance.now();
        el.classList.add("is-pressed");
        if (pressTimer) clearTimeout(pressTimer);
        pressTimer = setTimeout(clearPressed, 110);
        handler(e);
      });
      el.addEventListener("pointerup", clearPressed);
      el.addEventListener("pointercancel", clearPressed);
      el.addEventListener("click", (e) => {
        if (lastPenAt && performance.now() - lastPenAt < 450) {
          e.preventDefault();
          return;
        }
        handler(e);
      });
    };

    suppressStylusGesturesOnDock(document.getElementById("pencilDock"));
    suppressStylusGesturesOnDock(eraserPopover);
    suppressStylusGesturesOnDock(laserPopover);

    document.querySelectorAll("#pencilDock [data-tool]").forEach((btn) => {
      bindInstantDockAction(btn, (e) => {
        const nextMode = btn.dataset.tool;
        if (nextMode === "eraser" && state.tool.mode === "eraser") {
          e.stopPropagation();
          if (eraserPopover && !eraserPopover.classList.contains("hidden")) {
            closeEraserPopover();
          } else {
            openEraserPopover(btn);
          }
          return;
        }
        if (nextMode === "laser" && state.tool.mode === "laser") {
          e.stopPropagation();
          if (laserPopover && !laserPopover.classList.contains("hidden")) {
            closeLaserPopover();
          } else {
            openLaserPopover(btn);
          }
          return;
        }
        setActiveToolMode(nextMode);
      });
    });

    document.querySelectorAll("#eraserModePopover [data-eraser-mode]").forEach((btn) => {
      bindInstantDockAction(btn, () => {
        state.tool.eraserMode = btn.dataset.eraserMode;
        document.querySelectorAll("#eraserModePopover [data-eraser-mode]").forEach((b) => {
          const isAct = b === btn;
          b.classList.toggle("active", isAct);
          b.setAttribute("aria-checked", String(isAct));
        });
        closeEraserPopover();
      });
    });

    document.querySelectorAll("#laserModePopover [data-laser-mode]").forEach((btn) => {
      bindInstantDockAction(btn, () => {
        state.tool.laserMode = btn.dataset.laserMode;
        document.querySelectorAll("#laserModePopover [data-laser-mode]").forEach((b) => {
          const isAct = b === btn;
          b.classList.toggle("active", isAct);
          b.setAttribute("aria-checked", String(isAct));
        });
        closeLaserPopover();
      });
    });

    document.addEventListener("pointerdown", (e) => {
      if (eraserPopover && !eraserPopover.classList.contains("hidden")) {
        if (!e.target.closest("#eraserModePopover") && !e.target.closest('#pencilDock [data-tool="eraser"]')) {
          closeEraserPopover();
        }
      }
      if (laserPopover && !laserPopover.classList.contains("hidden")) {
        if (!e.target.closest("#laserModePopover") && !e.target.closest('#pencilDock [data-tool="laser"]')) {
          closeLaserPopover();
        }
      }
    });
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape") {
        closeEraserPopover();
        closeLaserPopover();
      }
    });
    window.addEventListener("resize", () => {
      closeEraserPopover();
      closeLaserPopover();
    });

    // Quick colours come from the settings page (js/settings.js) and are redrawn when
    // they change, so bind each dot once and again after every redraw.
    const selectPenColor = (color) => {
      state.tool.color = color;
      if (state.tool.mode === "lasso" && state.activeInk?.selectedIndices?.length > 0) {
        state.activeInk.recolorSelected(state.tool.color);
      } else if (state.tool.mode === "eraser" || state.tool.mode === "lasso") {
        setActiveToolMode("pen");
      }
      document.querySelectorAll("#pencilDock [data-color]").forEach((b) => b.classList.toggle("active", b.dataset.color === color));
    };
    const bindColorDots = () => {
      document.querySelectorAll("#pencilDock [data-color]").forEach((btn) => {
        if (btn.dataset.bound) return;
        btn.dataset.bound = "1";
        bindInstantDockAction(btn, () => selectPenColor(btn.dataset.color));
      });
      document.querySelectorAll("#pencilDock [data-color]").forEach((b) => b.classList.toggle("active", b.dataset.color === state.tool.color));
    };
    bindColorDots();
    window.addEventListener("qb-quick-colors-rendered", bindColorDots);
    window.addEventListener("qb-pick-color", (e) => {
      const { color, dockId } = e.detail || {};
      if (!color || (dockId && dockId !== "pencilDock")) return;
      // From the settings page (no dock): a new default, unless the teacher is marking in red.
      if (!dockId && sync?.isViewingStudent?.()) return;
      selectPenColor(color);
    });

    const selectPenWidth = (width) => {
      state.tool.width = Number(width);
      document.querySelectorAll("#pencilDock [data-width]").forEach((b) => b.classList.toggle("active", Number(b.dataset.width) === state.tool.width));
    };
    document.querySelectorAll("#pencilDock [data-width]").forEach((btn) => {
      bindInstantDockAction(btn, () => selectPenWidth(btn.dataset.width));
    });
    selectPenWidth(state.tool.width);
    window.addEventListener("qb-pick-width", (e) => {
      if (e.detail?.width) selectPenWidth(e.detail.width);
    });

    bindInstantDockAction(document.getElementById("dockPaste"), () => {
      if (!state.activeInk) return;
      setActiveToolMode("lasso");
      if (state.activeInk.pasteFromClipboard()) {
        showToast("已貼上套索筆跡，可直接拖曳移動");
      }
    });

    bindInstantDockAction(document.getElementById("dockUndo"), () => {
      if (state.view === "lesson") { lessonPage.undo(); return; }
      const undone = window.QuestionInkController.undoFromHistory(state.undoHistory, state.redoHistory);
      if (undone) {
        state.activeInk = undone;
        return;
      }
      if (state.activeInk?.undo?.()) {
        state.redoHistory.push([state.activeInk]);
        return;
      }
      const activeQ = getActiveQuestion();
      if (!activeQ) return;
      const ag = state.assistInkControllers.get(activeQ.id) || {};
      const fallbacks = [
        state.inkControllers.get(activeQ.id),
        state.inkControllers.get(activeQ.id)?.optPeer,
        ag.bar,
        ag.concept,
        ag.hint,
        state.solInkControllers.get(activeQ.id)
      ];
      for (const c of fallbacks) {
        if (c && c !== state.activeInk && c.undo()) {
          state.redoHistory.push([c]);
          state.activeInk = c;
          return;
        }
      }
    });
    bindInstantDockAction(document.getElementById("dockRedo"), () => {
      if (state.view === "lesson") { lessonPage.redo(); return; }
      const redone = window.QuestionInkController.redoFromHistory(state.redoHistory, state.undoHistory);
      if (redone) state.activeInk = redone;
    });
    bindInstantDockAction(document.getElementById("dockExpand"), () => {
      if (state.view === "lesson") { lessonPage.expand(); return; }
      if (state.activeInk?.expandPad?.()) return;
      const activeQ = getActiveQuestion();
      if (activeQ) state.inkControllers.get(activeQ.id)?.expandPad?.();
    });
    // 清除 asks first (Allen, Dec 24) and says what goes: see clearScope in js/canvas.js.
    let clearAsking = false;
    bindInstantDockAction(document.getElementById("dockClear"), (e) => {
      if (clearAsking) return;
      if (state.view === "lesson") {
        clearAsking = true;
        const askLesson = () => lessonPage.askClear().finally(() => { clearAsking = false; });
        if (e?.pointerType === "pen") requestAnimationFrame(askLesson);
        else askLesson();
        return;
      }
      // The question in use when the button is pressed: scrolling behind the dialog can't change it
      const active = state.activeInk;
      const qId = active ? String(active.key).split("::")[0] : getActiveQuestion()?.id;
      const areas = { ink: state.inkControllers.get(qId), sol: state.solInkControllers.get(qId), ...state.assistInkControllers.get(qId) };
      const Ink = window.QuestionInkController;
      const parts = Ink.clearScope(areas);
      if (!parts) return;
      clearAsking = true;
      const n = state.wsMode === "chapter" ? getCurrentSlides().findIndex((q) => q.id === qId) + 1 : 0;
      const text = Ink.clearText({ name: n ? `第 ${n} 題` : "這題", marking: sync.isViewingStudent() });
      const ask = async () => {
        try {
          const yes = await UI.confirm({ ...text, okText: "清除", danger: true });
          if (!yes) return;
          // The question was drawn again meanwhile (a newer answer came in from another device)
          if (!areas.ink?.stageEl.isConnected) showToast("題目剛剛更新了，請再按一次「清除」");
          else Ink.clearTogether(parts);
        } finally { clearAsking = false; }
      };
      // The Pencil acts on touch: let that press end before the question opens under it
      if (e?.pointerType === "pen") requestAnimationFrame(ask);
      else ask();
    });
    bindInstantDockAction(document.getElementById("dockFinger"), () => {
      state.tool.fingerDraw = !state.tool.fingerDraw;
      document.getElementById("dockFinger").classList.toggle("active", state.tool.fingerDraw);
      document.getElementById("dockFingerText").textContent = state.tool.fingerDraw ? "指繪開" : "僅筆繪";
      forEachInkController((c) => c.setFingerDrawMode(state.tool.fingerDraw));
    });

    // Directory drawer modal
    document.getElementById("openDrawerBtn").addEventListener("click", () => openDirectoryDrawer());
    const wsLessonBtn = document.getElementById("wsLessonBtn");
    wsLessonBtn.addEventListener("click", () => window.withButtonLoading(wsLessonBtn, () => openLesson(currentRow()?.id)));
    document.getElementById("closeDrawerBtn").addEventListener("click", () => document.getElementById("conceptDrawer").classList.remove("open"));
    document.getElementById("conceptDrawer").addEventListener("click", (e) => {
      if (e.target.id === "conceptDrawer") e.target.classList.remove("open");
    });

    // Toast undo button
    document.getElementById("toastUndoBtn").addEventListener("click", () => {
      if (toastUndoAction) toastUndoAction();
      document.getElementById("appToast").classList.remove("show");
      toastUndoAction = null;
    });
    document.getElementById("toastCloseBtn")?.addEventListener("click", () => {
      document.getElementById("appToast").classList.remove("show", "error");
    });

    // Plan B: Manual Refresh Button + Background Version & Catalog Auto-Sync
    let lastUpdateCheckAt = 0;
    let updateBannerDismissed = false;
    let refreshBusy = false;

    // 「立即更新」/「更新至最新版」. Every step here can hang on an iPad (an upload that
    // never answers after the app was in the background, the browser's storage or service
    // worker not answering), and the button used to wait on them forever. Each step now
    // has a time limit and the page always reloads in the end; a second tap while it runs
    // does nothing.
    let hardReloading = false;
    const settleWithin = (promiseOrFn, ms) => {
      let p;
      try { p = Promise.resolve(typeof promiseOrFn === "function" ? promiseOrFn() : promiseOrFn); }
      catch (_) { p = Promise.resolve(); }
      return Promise.race([p.catch(() => {}), new Promise((r) => setTimeout(r, ms))]);
    };
    const markUpdateButtonsBusy = () => {
      const banner = document.getElementById("updateBannerReloadBtn");
      if (banner) {
        banner.disabled = true;
        banner.textContent = "更新中…";
      }
    };
    // Before the reload, let the service worker download the whole new version into its own
    // cache (sw.js install) and take over. The old copy is no longer deleted first: with it gone,
    // a Wi-Fi that connects but never answers left the reloaded page waiting forever, and only
    // closing the app helped. With the new copy in place the reload needs no network at all.
    // An automatic update to the same version is tried once per stretch of time: if the reload
    // came back to the old version (very slow network), it must not reload again and again.
    const UPDATE_TRY_KEY = "quiz_bank_update_try";
    const triedUpdateLately = (ver, ms) => {
      try {
        const t = JSON.parse(sessionStorage.getItem(UPDATE_TRY_KEY) || "null");
        return Boolean(t && t.ver === ver && Date.now() - (t.at || 0) < ms);
      } catch (_) { return false; }
    };
    const noteUpdateTry = (ver) => {
      try { sessionStorage.setItem(UPDATE_TRY_KEY, JSON.stringify({ ver, at: Date.now() })); } catch (_) {}
    };
    let requiredUpdating = false;
    const setUpdateStatus = (text) => {
      const banner = document.getElementById("updateBannerReloadBtn");
      if (banner && hardReloading) banner.textContent = text;
      const status = document.getElementById("forceUpdateStatus");
      if (status && requiredUpdating) status.textContent = text;
    };
    const waitForWorker = (worker, ms) => new Promise((resolve) => {
      if (!worker || worker.state === "activated" || worker.state === "redundant") return resolve();
      const timer = setTimeout(resolve, ms);
      worker.addEventListener("statechange", () => {
        if (worker.state === "activated" || worker.state === "redundant") {
          clearTimeout(timer);
          resolve();
        }
      });
    });
    const prepareNewVersion = async () => {
      if (!("serviceWorker" in navigator)) return;
      const reg = await Promise.race([
        navigator.serviceWorker.getRegistration().catch(() => null),
        new Promise((r) => setTimeout(() => r(null), 3000))
      ]);
      if (!reg) return;
      await settleWithin(() => reg.update(), 8000);
      const worker = reg.installing || reg.waiting;
      if (!worker) return;
      setUpdateStatus("下載新版中…");
      reg.waiting?.postMessage({ type: "SKIP_WAITING" });
      await waitForWorker(worker, 25000);
    };
    const performHardReload = async () => {
      if (hardReloading) return;
      hardReloading = true;
      markUpdateButtonsBusy();
      document.getElementById("forceUpdateRetryBtn")?.classList.add("hidden");
      // Come back to the same chapter page or question after the reload.
      try { rememberViewForReload(); } catch (_) {}
      const url = new URL(window.location.href);
      url.searchParams.set("r", String(Date.now()));
      const go = async () => {
        await window.BackGesture?.leave(); // no entry of this page may stay under the new one
        window.location.replace(url.toString());
      };
      try { timeTracker?.flush(); } catch (_) {}
      // Save what was just written (it also stays in this device's queue if this runs out).
      await settleWithin(() => sync?.flushAllPending(), 4000);
      await settleWithin(() => prepareNewVersion(), 35000);
      setUpdateStatus("重新開啟中…");
      go();
      // Still here: the new page has not arrived. Ask once more, then stop waiting and let the
      // student try again with a tap (the app keeps working on the old version meanwhile).
      setTimeout(go, 15000);
      setTimeout(() => {
        hardReloading = false;
        const banner = document.getElementById("updateBannerReloadBtn");
        if (banner) {
          banner.disabled = false;
          banner.textContent = "再試一次";
        }
        document.getElementById("forceUpdateRetryBtn")?.classList.remove("hidden");
        const status = document.getElementById("forceUpdateStatus");
        if (status && requiredUpdating) status.textContent = "網路太慢，新版還沒下載好。你寫的都存在這台平板上。";
        if (!requiredUpdating) {
          updateBannerDismissed = false;
          document.getElementById("updateBanner")?.classList.add("show");
          showToast("網路太慢，更新沒有完成，等一下再按「再試一次」", null, { error: true });
        }
      }, 35000);
    };
    window.__PERFORM_HARD_RELOAD__ = performHardReload;

    const syncPopUpdateBtn = document.getElementById("syncPopUpdateBtn");
    syncPopUpdateBtn?.addEventListener("click", () => {
      window.withButtonLoading(syncPopUpdateBtn, () => performHardReload());
    });

    // version.json: { version, min_version }. min_version = 必要更新 (see MIN_COMPAT_VERSION
    // in js/config.js): an app older than it may not keep writing or upload.
    let versionInfoCache = null;
    const fetchVersionInfo = async ({ maxAgeMs = 0 } = {}) => {
      if (maxAgeMs && versionInfoCache && Date.now() - versionInfoCache.at < maxAgeMs) return versionInfoCache;
      let info = null;
      if (window.__QUIZ_MOCK__) {
        const m = window.__QUIZ_MOCK__;
        info = { version: m.remoteVersion || null, min: m.remoteMinVersion || null };
      } else {
        try {
          const res = await fetch(`./version.json?_=${Date.now()}`, { cache: "no-store" });
          if (res.ok) {
            const data = await res.json();
            info = { version: data?.version || null, min: data?.min_version || null };
          }
        } catch (_) {}
      }
      if (info) versionInfoCache = { ...info, at: Date.now() };
      return info;
    };
    const fetchRemoteVersion = async () => (await fetchVersionInfo())?.version || null;
    const isRequiredUpdate = (info) => {
      const localVer = window.CHEM_CONFIG?.APP_VERSION || "";
      return Boolean(info?.min && localVer && compareVersions(localVer, info.min) < 0);
    };

    // 必要更新: stop new writing, let the stroke in progress finish, keep everything on this
    // device (sync.uploadsHeld: no upload from this old copy), then reload into the new version.
    const penIsDown = () => {
      let down = false;
      const look = (c) => { if (c && (c.currentStroke || (c.activePointerId !== null && c.activePointerId !== undefined))) down = true; };
      forEachInkController(look);
      mockExam?.forEachInkController?.(look);
      return down;
    };
    const startRequiredUpdate = async () => {
      if (requiredUpdating) return;
      requiredUpdating = true;
      if (sync) sync.uploadsHeld = true;
      document.getElementById("updateBanner")?.classList.remove("show");
      const overlay = document.getElementById("forceUpdateOverlay");
      const status = document.getElementById("forceUpdateStatus");
      overlay?.classList.add("show");
      overlay?.setAttribute("aria-hidden", "false");
      if (status) status.textContent = "正在把你寫的存在這台平板…";
      const until = Date.now() + 5000;
      while (penIsDown() && Date.now() < until) await new Promise((r) => setTimeout(r, 120));
      await new Promise((r) => setTimeout(r, 300));
      const target = `required:${versionInfoCache?.version || ""}`;
      if (triedUpdateLately(target, 2 * 60000)) {
        // Came back on the old version right after an update: wait for a tap instead of looping.
        if (status) status.textContent = "已存好。網路太慢，新版還沒下載好，按下面的按鈕再試一次。";
        document.getElementById("forceUpdateRetryBtn")?.classList.remove("hidden");
        return;
      }
      noteUpdateTry(target);
      if (status) status.textContent = "已存好，正在更新到新版…";
      performHardReload();
    };
    document.getElementById("forceUpdateRetryBtn")?.addEventListener("click", () => {
      noteUpdateTry(`required:${versionInfoCache?.version || ""}`);
      performHardReload();
    });
    window.__START_REQUIRED_UPDATE__ = startRequiredUpdate;

    // Offline work waits for the version check before it uploads (js/supabase_sync.js).
    if (sync) {
      sync.beforeReplay = async () => {
        if (requiredUpdating) return false;
        const info = await fetchVersionInfo({ maxAgeMs: 60000 });
        if (isRequiredUpdate(info)) {
          startRequiredUpdate();
          return false;
        }
        return true;
      };
    }

    // A normal update loads by itself when the student is between questions (a hub page,
    // nothing open, nothing being typed); while answering, the banner asks as before.
    const AUTO_UPDATE_VIEWS = new Set(["viewSubjects", "viewChapters", "viewFilter", "viewPast", "viewExams"]);
    const safeToAutoUpdate = () => {
      const activeId = document.querySelector(".view-screen.active")?.id;
      if (!AUTO_UPDATE_VIEWS.has(activeId)) return false;
      if (document.querySelector(".modal-backdrop.open, .settings-page, .cp-backdrop")) return false;
      if (document.querySelector(".app-drawer.open, .drawer.open")) return false;
      const el = document.activeElement;
      if (el && /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName)) return false;
      if (sync?.pendingPayloads?.size || sync?.pendingExamPayloads?.size) return false;
      return true;
    };

    const hasNewFrontendVersion = async () => {
      const localVer = window.CHEM_CONFIG?.APP_VERSION || "";
      const remoteVer = await fetchRemoteVersion();
      return Boolean(remoteVer && localVer && remoteVer !== localVer);
    };

    const showUpdateBanner = () => {
      if (updateBannerDismissed) return;
      document.getElementById("updateBanner")?.classList.add("show");
    };

    const refreshActiveViewData = async () => {
      if (!sync?.user) return;
      await sync.loadCatalog(true);
      sync.detailCache.clear();
      state.attempts = await sync.loadAttemptMetadata();
      const activeId = document.querySelector(".view-screen.active")?.id;
      if (activeId === "viewSubjects") renderSubjectHub();
      else if (activeId === "viewChapters") renderChapterHub();
      else if (activeId === "viewFilter") renderFilterExplorer();
      else if (activeId === "viewWorkspace") await renderWorkspace();
      else if (activeId === "viewLesson") lessonPage.check();
    };

    const handleManualRefresh = async (btn) => {
      if (refreshBusy) return;
      if (!sync.requireOnline("重新整理並同步最新題庫")) return;
      refreshBusy = true;
      btn?.classList.add("spinning");
      setTopLoading(true);
      try {
        timeTracker?.flush();
        await sync?.flushAllPending();
        await sync?.replayOfflineQueue();
        if (await hasNewFrontendVersion()) {
          showToast("偵測到新版本，正在重新載入...");
          await performHardReload();
          return;
        }
        await refreshActiveViewData();
        showToast("已同步最新題庫與紀錄");
      } catch (err) {
        console.warn("Refresh failed:", err);
        showToast("重新整理失敗，請檢查網路連線後再試一次", null, { error: true });
      } finally {
        btn?.classList.remove("spinning");
        setTopLoading(false);
        refreshBusy = false;
      }
    };

    const checkForUpdatesAndSync = async () => {
      if (requiredUpdating || !sync?.checkOnline()) return;
      sync.reportAppClient?.();
      const now = Date.now();
      if (now - lastUpdateCheckAt < 20000) return;
      lastUpdateCheckAt = now;
      const info = await fetchVersionInfo();
      const localVer = window.CHEM_CONFIG?.APP_VERSION || "";
      if (info?.version && localVer && info.version !== localVer) {
        if (isRequiredUpdate(info)) {
          startRequiredUpdate();
        } else if (safeToAutoUpdate() && !triedUpdateLately(info.version, 10 * 60000)) {
          noteUpdateTry(info.version);
          showToast("有新版本，正在自動更新…");
          performHardReload();
        } else {
          showUpdateBanner();
        }
        return;
      }
      // Silently refresh catalog when returning to hub views so newly added questions appear automatically
      const activeId = document.querySelector(".view-screen.active")?.id;
      if (sync?.user && !window.__QUIZ_MOCK__ && (activeId === "viewSubjects" || activeId === "viewChapters" || activeId === "viewFilter")) {
        try {
          await refreshActiveViewData();
        } catch (_) {}
      }
    };

    // 「重新整理資料」在狀態圓點點開的視窗裡（右上角已沒有重新整理按鈕）
    const syncPopRefreshBtn = document.getElementById("syncPopRefreshBtn");
    syncPopRefreshBtn?.addEventListener("click", (e) => {
      e.stopPropagation();
      if (state.view === "admin") {
        if (!sync.requireOnline("更新儀表板資料")) return;
        window.withButtonLoading(syncPopRefreshBtn, async () => {
          await admin.refresh();
          admin.showToast?.("儀表板資料已更新");
          renderSyncPopoverContent();
        });
        return;
      }
      handleManualRefresh(syncPopRefreshBtn).then(() => renderSyncPopoverContent());
    });
    document.getElementById("updateBannerReloadBtn")?.addEventListener("click", () => {
      if (!sync.requireOnline("下載最新版本")) return;
      performHardReload();
    });
    document.getElementById("updateBannerCloseBtn")?.addEventListener("click", () => {
      updateBannerDismissed = true;
      document.getElementById("updateBanner")?.classList.remove("show");
    });

    const repaintVisibleCanvases = () => {
      requestAnimationFrame(() => {
        forEachInkController((c) => c.syncCanvasSize());
        mockExam?.forEachInkController?.((c) => c.syncCanvasSize?.());
      });
    };
    document.addEventListener("visibilitychange", () => {
      if (!document.hidden) {
        repaintVisibleCanvases();
        checkForUpdatesAndSync();
        refreshOpenAnswers();
      }
    });
    window.addEventListener("pageshow", () => {
      repaintVisibleCanvases();
    });
    window.addEventListener("focus", () => {
      if (!document.hidden) checkForUpdatesAndSync();
    });

    // Also look every 10 minutes while the app stays open on screen (an iPad home-screen app
    // can stay open for days without coming back from the background).
    setInterval(() => {
      if (!document.hidden) checkForUpdatesAndSync();
    }, 10 * 60 * 1000);

    // Expose hook for automated UI verification of Plan B update banner
    window.__CHECK_APP_UPDATES__ = () => { lastUpdateCheckAt = 0; return checkForUpdatesAndSync(); };
  }

  // After a fast start (page drawn from this device's copy of the question bank and
  // progress), fetch everything from the server with only the thin top bar showing, then
  // redraw. Anything the server no longer gives this account (a withdrawn question, a
  // subject taken away) disappears; an open question that is gone sends the student home.
  // Another device answered a question that is open here: read the list again, then show the
  // newer answers. Used after a fast start and when the app comes back from the background.
  let openRefreshBusy = false;
  async function refreshOpenAnswers() {
    if (openRefreshBusy || state.view !== "workspace" || !sync?.user || sync.isViewingStudent() || !sync.checkOnline()) return;
    openRefreshBusy = true;
    try {
      const changed = await sync.refreshAttempts(state.attempts);
      changed.forEach((qId) => showNewerAnswer(qId));
    } catch (err) {
      try { console.warn("[app] reading newer answers failed", err); } catch (_) {}
    } finally {
      openRefreshBusy = false;
    }
  }

  // Redraws the open questions once the pen has been still for a moment. What was written here
  // is saved first (js/attempt_merge.js keeps the ink of both devices).
  const newerAnswers = new Map();
  let newerAnswerTimer = 0;
  function showNewerAnswer(qId, info = { answer: true }) {
    if (state.attempts[qId]) sync.followCloud(qId, state.attempts[qId]);
    if (state.view !== "workspace" || sync.isViewingStudent() || !getCurrentSlides().some((q) => q.id === qId)) return;
    newerAnswers.set(qId, { answer: Boolean(info.answer || newerAnswers.get(qId)?.answer) });
    clearTimeout(newerAnswerTimer);
    newerAnswerTimer = setTimeout(drawNewerAnswers, 300);
  }
  async function drawNewerAnswers() {
    let writing = Date.now() - lastInkChangeAt < 1500;
    forEachInkController((c) => { if (c.currentStroke || c.isLassoInteractionActive?.()) writing = true; });
    if (writing) {
      newerAnswerTimer = setTimeout(drawNewerAnswers, 500);
      return;
    }
    const open = new Set(state.view === "workspace" && !sync.isViewingStudent() ? getCurrentSlides().map((q) => q.id) : []);
    const ids = [...newerAnswers.keys()].filter((id) => open.has(id));
    const answer = ids.some((id) => newerAnswers.get(id).answer);
    newerAnswers.clear();
    if (!ids.length) return;
    try { await sync.flushAllPending(); } catch (_) {}
    if (state.view !== "workspace") return;
    const y = window.scrollY;
    await renderWorkspace();
    requestAnimationFrame(() => requestAnimationFrame(() => window.scrollTo({ top: y, behavior: "auto" })));
    showToast(answer ? "這組題目在另一台裝置有較新的作答，已換成最新的" : "已加上你在另一台裝置寫的筆跡");
  }

  async function refreshAfterFastBoot() {
    setTopLoading(true);
    const slideIdsBefore = () => (state.view === "workspace" && state.wsMode === "chapter")
      ? getCurrentSlides().map((x) => x.id).join(",")
      : "";
    let openBefore = null;
    const noteOpen = () => {
      openBefore = state.view === "workspace"
        ? { qId: getActiveQuestion()?.id, chapterId: state.currentChapterId, rowIndex: state.rowIndex, ids: slideIdsBefore() }
        : null;
    };
    sync.onBeforeCatalogSwap = noteOpen;
    try {
      const ok = await sync.revalidateAfterFastBoot();
      if (!ok || !sync.user || sync.isViewingStudent()) return;
      updateTeacherBanners();
      paintProfileEntryAvatar(sync.profile?.display_name || "");
      const view = state.view;
      if (view === "subjects") {
        state.attempts = await sync.loadAttemptMetadata();
        renderSubjectHub();
      } else if (view === "chapters") {
        if (state.currentSubjectId && sync.catalog.bySubjectId.get(state.currentSubjectId)) {
          state.attempts = await sync.loadAttemptMetadata();
          renderChapterHub();
        } else {
          await openSubjectHub();
        }
      } else if (view === "workspace") {
        // Leave the open question's answers as they are (they may hold unsaved strokes);
        // only leave the page when the question itself is gone.
        // (refreshOpenAnswers below brings in what another device answered since.)
        const qId = openBefore?.qId || getActiveQuestion()?.id;
        const fresh = qId ? sync.catalog.byQuestionId.get(qId) : null;
        if (qId && !fresh) {
          showToast("這一題目前無法作答，先回到首頁");
          await openSubjectHub();
        } else if (fresh && state.wsMode === "chapter" && openBefore?.ids && openBefore.ids !== slideIdsBefore()) {
          // The chapter's question order changed: save what was written, then reopen the
          // same question at its new place so the arrows go to the right neighbours.
          try { await sync.flushAllPending(); } catch (_) {}
          const ch = sync.catalog.byChapterId.get(fresh.chapter_id);
          const rIdx = ch ? ch.rows.findIndex((r) => r.id === fresh.row_id) : -1;
          const vIdx = rIdx >= 0 ? ch.rows[rIdx].questions.findIndex((x) => x.id === fresh.id) : -1;
          if (rIdx >= 0 && vIdx >= 0) {
            state.attempts = await sync.loadAttemptMetadata();
            await openChapterWorkspace(fresh.chapter_id, rIdx, vIdx, state.wsReturnView || "chapters");
          }
        } else {
          await refreshOpenAnswers();
        }
      }
    } catch (err) {
      try { console.warn("[app] refresh after fast start failed", err); } catch (_) {}
    } finally {
      sync.onBeforeCatalogSwap = null;
      setTopLoading(false);
    }
  }

  async function routeAfterAuth(isOfflineBoot = false) {
    setTopLoading(true);
    try {
      updateTeacherBanners();
      // Tell the server which version this device runs (shown in 學員管理).
      if (!isOfflineBoot) sync?.reportAppClient?.({ force: true });
      // Admins land on the same answering view as students (Allen, Dec 12);
      // the back office is one tap away in the left menu or the 管理後台 button.
      await openSubjectHub();
      // Going back to the page from before an update may need the network; on a very slow one
      // stop waiting after 8 s so the loading screen closes (the page opens when it arrives).
      await Promise.race([restoreViewAfterReload(), new Promise((r) => setTimeout(r, 8000))]);
      try { await openVocabFromLink(); } catch (_) {}
      if (isOfflineBoot) {
        showToast("已啟用離線模式，可正常作答並在連網後自動同步");
      }
    } finally {
      setTopLoading(false);
    }
  }

  // 點每日單字的推播通知：App 沒開時網址帶 ?open=vocab；App 開著時 sw.js 傳 open-vocab 訊息。
  // 正在寫題目或考卷時不跳走，只提醒一下。
  const VOCAB_SAFE_VIEWS = ["subjects", "chapters", "filter", "exams", "past", "profile", "vocab"];
  async function openVocabNow() {
    if (!sync?.user || sync.isViewingStudent()) return;
    if (!VOCAB_SAFE_VIEWS.includes(state.view)) {
      showToast("寫完這題後，從首頁「練習」打開每日單字");
      return;
    }
    await refreshVocabEntry();
    if (vocabEntryVisible()) await vocabPage?.open();
  }
  async function openVocabFromLink() {
    let want = false;
    try {
      const u = new URL(window.location.href);
      want = u.searchParams.get("open") === "vocab";
      if (want) {
        u.searchParams.delete("open");
        window.history.replaceState(window.history.state, "", u.pathname + u.search + u.hash);
      }
    } catch (_) {}
    if (want) await openVocabNow();
  }
  if (typeof navigator !== "undefined" && navigator.serviceWorker?.addEventListener) {
    navigator.serviceWorker.addEventListener("message", (e) => {
      if (e.data?.type === "open-vocab") openVocabNow().catch(() => {});
    });
  }

  function registerOfflineServiceWorker() {
    if (typeof navigator === "undefined" || !("serviceWorker" in navigator)) return;
    if (window.location.protocol !== "https:" && window.location.hostname !== "localhost" && window.location.hostname !== "127.0.0.1") {
      return;
    }
    navigator.serviceWorker.register("./sw.js").catch(() => {});
  }

  // Site name lives in config.js (SITE_NAME / SITE_SHORT_NAME); index.html only holds a fallback.
  function applySiteName() {
    const cfg = window.CHEM_CONFIG || {};
    const name = String(cfg.SITE_NAME || "").trim();
    if (!name) return;
    document.title = name;
    document.querySelectorAll("[data-site-name]").forEach((el) => { el.textContent = name; });
    const shortName = String(cfg.SITE_SHORT_NAME || name).trim();
    document.querySelector('meta[name="apple-mobile-web-app-title"]')?.setAttribute("content", shortName);
  }

  // The pen toolbar sticks right under the page's top bar. On narrow screens the
  // top bar wraps to two or three rows, so measure it instead of assuming 58px.
  function initStickyPencilBars() {
    const pairs = [
      ["viewWorkspace", "#viewWorkspace .ws-topbar", "pencilBarWrap"],
      ["viewLesson", "#viewLesson .ws-topbar", "pencilBarWrap"],
      ["viewExamPaper", "#viewExamPaper .ws-topbar", "examPencilBarWrap"]
    ];
    pairs.forEach(([viewId, headerSel, barId]) => {
      const view = document.getElementById(viewId);
      const header = document.querySelector(headerSel);
      const bar = document.getElementById(barId);
      if (!view || !header || !bar) return;
      const measure = () => {
        // Hidden views measure 0; keep the last real values until they show again.
        if (header.offsetHeight > 0) view.style.setProperty("--ws-header-h", `${header.offsetHeight}px`);
        if (bar.offsetHeight > 0) view.style.setProperty("--ws-pencil-h", `${bar.offsetHeight}px`);
      };
      if (typeof ResizeObserver === "function") {
        const ro = new ResizeObserver(measure);
        ro.observe(header);
        ro.observe(bar);
      } else {
        window.addEventListener("resize", measure);
      }
      measure();
    });
  }

  async function boot() {
    applySiteName();
    initTheme();
    initStickyPencilBars();
    registerOfflineServiceWorker();
    setAppLoader(true, navigator.onLine === false ? "正在載入本機離線題庫..." : "正在連線雲端題庫...");
    sync = new window.SyncManager();
    window.__SYNC__ = sync;
    sync.onStatusChange = (status, text) => updateSyncBadges(status, text);
    sync.onGuardBlocked = (msg) => showToast(msg);
    sync.onConnectivityChange = (info) => updateOfflineUI(info);
    sync.onRealtimeEvent = (event, payload) => handleClassroomRealtimeEvent(event, payload);
    sync.onAttemptReplaced = (qId, info) => showNewerAnswer(qId, info);
    sync.onExamSubmittedElsewhere = (cid) => mockExam?.handleSubmittedElsewhere?.(cid);
    sync.onExamReplaced = (cid) => mockExam?.showNewerPaper?.(cid);
    sync.onRealtimeStateChange = () => renderSyncPopoverContent();
    sync.onRealtimePeerJoined = () => {
      realtimeResenders.forEach((resend) => resend());
      mockExam?.resendRealtimeInk?.();
    };

    timeTracker = new window.ActiveTimeTracker({
      isDisabled: () => sync.isViewingStudent() || isQuestionRevisionPreview(getActiveQuestion()?.id),
      onCommit: ({ questionId, phase, seconds }) => {
        const q = sync.catalog.byQuestionId.get(questionId);
        if (!q || !seconds) return;
        const att = getAttempt(q);
        if (phase === "review") att.review_seconds = (att.review_seconds || 0) + seconds;
        else att.solve_seconds = (att.solve_seconds || 0) + seconds;
        sync.scheduleSaveAttempt(q, att);
      }
    });

    practiceClock = new window.PracticeClock(({ enabled, running, display, overtime }) => {
      const pill = document.getElementById("wsClockPill");
      const txt = document.getElementById("wsClockText");
      if (!pill || !txt) return;
      pill.classList.toggle("hidden", !enabled);
      pill.classList.toggle("overtime", overtime);
      txt.textContent = running ? display : `${display} (暫停)`;
    });

    mockExam = new window.MockExamController({
      sync,
      getAttempts: () => state.attempts,
      getAttempt,
      isInMistakeBook,
      toggleQuestionBookmark,
      markQuestionMastered,
      onExamProgress: recordExamProgress,
      onScoreSaved: refreshTokensAfterPaper,
      showView,
      showToast,
      updateTeacherBanners,
      buildSolutionPanelHtml,
      openMistakeBook: (subjectId) => {
        openFilterExplorer({
          originView: subjectId ? "chapters" : "subjects",
          scopeSubjectId: subjectId,
          presetMistakes: true
        });
      },
      onReturnHome: async (targetView, subjectId) => {
        if (targetView === "admin") {
          sync.viewingStudentId = null;
          showView("admin");
          await admin.open();
        } else if (targetView === "past") {
          await openPastPapers();
        } else if (targetView === "chapters" && (subjectId || state.currentSubjectId)) {
          await openChapterHub(subjectId || state.currentSubjectId);
        } else {
          await openSubjectHub();
        }
      }
    });
    window.__MOCK_EXAM__ = mockExam;

    if (window.VocabPage) {
      vocabPage = new window.VocabPage({
        sync,
        showView,
        celebrate: (o) => celebrateVocabToken(o),
        onBack: () => openSubjectHub()
      });
    }

    if (window.LessonPage && sync.lessons) {
      lessonPage = new window.LessonPage({
        sync,
        tool: state.tool,
        showView,
        showToast,
        onBack: leaveLesson,
        onQuestion: openLessonQuestion,
        onActivate: (ctrl) => { state.activeInk = ctrl; }
      });
      sync.lessons.onList = () => {
        paintLessonButtons();
        const open = lessonPage.lesson;
        if (open && state.view === "lesson" && lessonOf(open.row_id)?.id !== open.id) {
          showToast("這份教學區目前沒有開放");
          leaveLesson(lessonPage.origin);
        }
      };
    }

    profilePage = new window.ProfilePage({
      sync,
      showView,
      showToast,
      isAttemptDone,
      isInMistakeBook,
      tokenBalance,
      tokenEntryText,
      tokenAchievementsHtml,
      openShop,
      prizesOn: () => prizesVisible(),
      loadClassmates: async () => {
        if (await loadOwnedPrizes() && state.view === "profile" && !sync.isViewingStudent()) profilePage?.render?.();
        await saveMyCard();
        return sync.loadClassmateCards();
      },
      openNameCard: (id, rows) => openNameCard(id, rows),
      openQuestion: async (q) => {
        state.attempts = await sync.loadAttemptMetadata();
        const ch = sync.catalog.byChapterId.get(q.chapter_id);
        const rowIdx = ch ? ch.rows.findIndex((r) => r.id === q.row_id) : -1;
        const variantIdx = rowIdx >= 0 ? ch.rows[rowIdx].questions.findIndex((x) => x.id === q.id) : -1;
        await jumpToLastProgress({ q, ch, rowIdx, variantIdx });
      },
      onBack: async (origin) => {
        if (origin === "mates") {
          sync.viewingStudentId = null;
          await profilePage.open({ origin: mateBackOrigin || "subjects" });
          return;
        }
        if (origin === "admin" && sync.isTeacher()) {
          sync.viewingStudentId = null;
          showView("admin");
          await admin.open();
        } else {
          await openSubjectHub();
        }
      }
    });
    // 在商店按「試戴／試放」後，個人資料頁跟著換（只有管理員看得到這些位置）
    window.Prizes?.onChange(() => {
      if (state.view === "profile" && !sync.isViewingStudent()) profilePage?.render?.();
      clearTimeout(cardSaveTimer);
      cardSaveTimer = setTimeout(() => { saveMyCard(); }, 1500);
    });

    admin = new window.AdminDashboard({
      sync,
      showToast,
      onSwitchToPractice: async () => {
        sync.viewingStudentId = null;
        setTopLoading(true);
        try { await openSubjectHub(); } finally { setTopLoading(false); }
      },
      // 審題記錄「看這題」: the question as the teacher's own practice page; 返回 goes back to 審題記錄.
      onOpenQuestion: async (questionId) => {
        const q = sync.catalog.byQuestionId.get(questionId);
        if (!q) return;
        setTopLoading(true);
        try {
          sync.viewingStudentId = null;
          state.wsAdminTab = "checks";
          state.currentSubjectId = q.subject_id;
          await openPlaylistWorkspace([q], 0, "admin");
        } finally {
          setTopLoading(false);
        }
      },
      onInspectExamSession: async (studentId, examId, clientSessionId) => {
        if (!sync.requireOnline("檢視學員模擬考卷")) return;
        setTopLoading(true);
        try {
          await mockExam.openAdminInspectSession(studentId, examId, clientSessionId);
        } finally {
          setTopLoading(false);
        }
      },
      onJumpToStudentQuestion: async (studentId, questionId) => {
        if (!sync.requireOnline("檢視學員作答")) return;
        setTopLoading(true);
        state.wsAdminTab = "review";
        try {
          sync.viewingStudentId = studentId;
          sync.detailCache.clear();
          state.attempts = await sync.loadAttemptMetadata(studentId);
          if (questionId) {
            const q = sync.catalog.byQuestionId.get(questionId);
            if (q) {
              state.currentSubjectId = q.subject_id;
              const ch = sync.catalog.byChapterId.get(q.chapter_id);
              const rIdx = ch ? ch.rows.findIndex((r) => r.id === q.row_id) : -1;
              const row = rIdx >= 0 ? ch.rows[rIdx] : null;
              const vIdx = row ? row.questions.findIndex((x) => x.id === q.id) : -1;
              if (rIdx >= 0 && vIdx >= 0) {
                await openChapterWorkspace(q.chapter_id, rIdx, vIdx, "admin");
              } else {
                await openPlaylistWorkspace([q], 0, "admin", false);
              }
              return;
            }
          }
          await openSubjectHub();
        } finally {
          setTopLoading(false);
        }
      }
    });

    document.querySelectorAll(".sync-pill").forEach((btn) => {
      btn.addEventListener("click", (e) => {
        e.stopPropagation();
        toggleSyncPopover(btn);
      });
    });
    document.getElementById("syncPopNewsBtn")?.addEventListener("click", (e) => {
      e.stopPropagation();
      openReleaseNotes();
    });
    document.getElementById("shopCatalog")?.addEventListener("click", (e) => {
      const tabBtn = e.target.closest("[data-pz-tab]");
      if (tabBtn) {
        shopTab = tabBtn.dataset.pzTab;
        paintShopCatalog();
        return;
      }
      const buyBtn = e.target.closest("[data-pz-buy]");
      if (buyBtn) {
        window.withButtonLoading(buyBtn, () => buyPrize(buyBtn.dataset.pzBuy, buyBtn));
        return;
      }
      const tryBtn = e.target.closest("[data-pz-try]");
      if (tryBtn && window.Prizes) {
        const msg = window.Prizes.toggleTry(tryBtn.dataset.pzTry);
        paintShopCatalog();
        if (msg) showToast(msg);
      }
    });
    document.getElementById("nameCardCloseBtn")?.addEventListener("click", closeNameCard);
    document.getElementById("nameCardOkBtn")?.addEventListener("click", closeNameCard);
    document.getElementById("nameCardModal")?.addEventListener("click", (e) => {
      if (e.target.id === "nameCardModal") closeNameCard();
    });
    const nameCardFullBtn = document.getElementById("nameCardFullBtn");
    nameCardFullBtn?.addEventListener("click", () => {
      window.withButtonLoading(nameCardFullBtn, () => openMateFullProfile());
    });
    document.getElementById("shopCloseBtn")?.addEventListener("click", closeShop);
    document.getElementById("shopOkBtn")?.addEventListener("click", closeShop);
    document.getElementById("shopModal")?.addEventListener("click", (e) => {
      if (e.target.id === "shopModal") closeShop();
    });
    document.getElementById("releaseNotesCloseBtn")?.addEventListener("click", closeReleaseNotes);
    document.getElementById("releaseNotesOkBtn")?.addEventListener("click", closeReleaseNotes);
    document.getElementById("releaseNotesModal")?.addEventListener("click", (e) => {
      if (e.target.id === "releaseNotesModal") closeReleaseNotes();
    });
    refreshNewsDots();
    document.getElementById("syncPopRetryBtn")?.addEventListener("click", async () => {
      await sync?.flushAllPending();
      await sync?.replayOfflineQueue({ manual: true });
      renderSyncPopoverContent();
    });
    document.addEventListener("click", (e) => {
      const pop = document.getElementById("syncStatusPopover");
      if (!pop || pop.classList.contains("hidden")) return;
      if (!pop.contains(e.target) && !e.target.closest(".sync-pill")) {
        closeSyncPopover();
      }
    });
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape") {
        closeSyncPopover();
        closeReleaseNotes();
      }
    });

    document.getElementById("offlineRetryBtn")?.addEventListener("click", async () => {
      await sync?.flushAllPending();
      await sync?.replayOfflineQueue({ manual: true });
    });
    document.getElementById("offlineClearBtn")?.addEventListener("click", async () => {
      const n = sync?.pendingCount || 0;
      if (!await UI.confirm({
        title: `刪除 ${n} 筆未上傳的作答？`,
        message: `這 ${n} 筆尚未上傳的作答（含筆跡、老師批改）會從這台裝置刪除，之後無法再上傳，雲端也不會有。\n\n如果只是登入過期或網路不穩，請改按「立即重試」或重新登入。`,
        okText: "刪除",
        cancelText: "先不要",
        danger: true
      })) return;
      await sync?.clearAllPendingQueue();
      await lessonPage?.reloadInk();
      showToast(`已刪除 ${n} 筆未上傳的暫存`);
    });

    const reauthModal = document.getElementById("reauthModal");
    const reauthPw = document.getElementById("reauthPassword");
    const reauthErr = document.getElementById("reauthError");
    const reauthSubmit = document.getElementById("reauthSubmitBtn");
    const closeReauth = () => {
      reauthModal?.classList.remove("open");
      if (reauthPw) reauthPw.value = "";
    };
    document.getElementById("offlineReauthBtn")?.addEventListener("click", () => {
      if (!reauthModal) return;
      const acct = document.getElementById("reauthAccount");
      if (acct) acct.textContent = `帳號：${sync?.user?.email || sync?.profile?.email || ""}`;
      reauthErr?.classList.add("hidden");
      reauthModal.classList.add("open");
      setTimeout(() => reauthPw?.focus(), 30);
    });
    document.getElementById("reauthCloseBtn")?.addEventListener("click", closeReauth);
    document.getElementById("reauthCancelBtn")?.addEventListener("click", closeReauth);
    document.getElementById("reauthForm")?.addEventListener("submit", async (e) => {
      e.preventDefault();
      if (!reauthPw?.value) return;
      if (reauthSubmit) reauthSubmit.disabled = true;
      reauthErr?.classList.add("hidden");
      try {
        await sync.reauthenticate(reauthPw.value);
        closeReauth();
        showToast(sync.pendingCount > 0
          ? `已重新登入，仍有 ${sync.pendingCount} 筆在等待上傳`
          : "已重新登入，作答已全部上傳");
      } catch (err) {
        const raw = String(err?.message || err || "");
        const msg = /invalid login|invalid_credentials|invalid_grant/i.test(raw) ? "密碼不正確，請再試一次" : (raw || "登入失敗，請再試一次");
        if (reauthErr) {
          reauthErr.textContent = msg;
          reauthErr.classList.remove("hidden");
        }
      } finally {
        if (reauthSubmit) reauthSubmit.disabled = false;
      }
    });

    bindEvents();
    // Back swipe / Android back: one step back inside the app (js/back_gesture.js)
    window.BackGesture?.start({ getView: () => state.view, isViewingStudent: () => Boolean(sync?.isViewingStudent()), extraDepth: lessonDepth });

    try {
      const initRes = await sync.init();
      sync.emitConnectivity();
      if (initRes.mode === "cloud" || initRes.mode === "offline") {
        setAppLoader(true, initRes.mode === "offline" ? "載入本機題庫與作答進度..." : "載入科目與學習進度...");
        await routeAfterAuth(initRes.mode === "offline");
        // Fast start drew the page from this device's copy; now refresh it from the server.
        if (initRes.fast) refreshAfterFastBoot();
      } else {
        showView("login");
      }
    } catch (err) {
      console.error(err);
      if (!sync?.user) showView("login");
    } finally {
      setAppLoader(false);
      // The start-up check in index.html stops here (or removes its 重新載入 card).
      try { window.__QB_BOOT_DONE__?.(); } catch (_) {}
    }
  }

  // Expose minimal debug/test hook
  window.__APP_BOOT__ = boot;
  document.addEventListener("DOMContentLoaded", boot);
})();
