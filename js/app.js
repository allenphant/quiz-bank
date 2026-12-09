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
  const THEME_KEY = "quiz_bank_theme_v4";

  const SUN_SVG = `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="4"></circle><path d="M12 2v2"></path><path d="M12 20v2"></path><path d="m4.93 4.93 1.41 1.41"></path><path d="m17.66 17.66 1.41 1.41"></path><path d="M2 12h2"></path><path d="M20 12h2"></path><path d="m6.34 17.66-1.41 1.41"></path><path d="m19.07 4.93-1.41 1.41"></path></svg>`;
  const MOON_SVG = `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z"></path></svg>`;
  const STAR_OUTLINE = `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"></polygon></svg>`;
  const STAR_FILLED = `<svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"></polygon></svg>`;

  const state = {
    view: "login", // login | subjects | chapters | filter | workspace | admin
    currentSubjectId: null,
    currentChapterId: null,
    attempts: {}, // question_id -> attempt metadata (+ loaded strokes when opened)

    // Filter Explorer state
    filterOriginView: "subjects",
    filterScopeSubjectId: null,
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
    playlistQuestions: [],
    playlistIndex: 0,
    activeRevisionIndex: null, // null = current live attempt, number = index into revisions[]

    zoom: 1,
    tool: { mode: "pen", eraserMode: "stroke", color: "#18181b", width: 2.4, fingerDraw: false },
    inkControllers: new Map(),
    activeInk: null
  };

  let sync = null;
  let admin = null;
  let timeTracker = null;
  let practiceClock = null;
  let cardZoomPan = null;
  let toastTimer = null;
  let toastUndoAction = null;
  let feedbackTimer = null;
  let carouselScrollTimer = null;
  let activeSlideObserver = null;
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
  // Answer Feedback Animation (Correct Spring-Pop / Wrong Soft Shake)
  // --------------------------------------------------------------------------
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
          <span>已自動收錄錯題本・先對照下方推導</span>
        </div>`;
    }

    pop.classList.remove("show");
    void pop.offsetWidth;
    pop.classList.add("show");
    feedbackTimer = setTimeout(() => {
      pop.classList.remove("show");
    }, 2400);
  }

  // Keep .variant-carousel height synced strictly to the ACTIVE slide (accounting for card zoom)
  function syncCarouselHeight(slideEl) {
    const carousel = document.getElementById("variantCarousel");
    if (!carousel) return;
    if (activeSlideObserver) {
      activeSlideObserver.disconnect();
      activeSlideObserver = null;
    }
    const card = slideEl?.querySelector(".q-card");
    if (!card) {
      carousel.style.height = "";
      return;
    }
    const apply = () => {
      const sc = cardZoomPan ? cardZoomPan.getScale() : 1;
      const h = Math.ceil(card.offsetHeight * sc);
      if (h > 0) carousel.style.height = `${h + 4}px`;
      if (cardZoomPan) cardZoomPan.syncHostHeight();
    };
    apply();
    activeSlideObserver = new ResizeObserver(apply);
    activeSlideObserver.observe(card);
  }

  // --------------------------------------------------------------------------
  // Theme (Style B Light / Dark Mode)
  // --------------------------------------------------------------------------
  function applyTheme(theme) {
    const t = theme === "dark" ? "dark" : "light";
    document.documentElement.setAttribute("data-theme", t);
    try { localStorage.setItem(THEME_KEY, t); } catch (_) {}
    document.querySelectorAll(".theme-toggle-btn").forEach((btn) => {
      btn.innerHTML = t === "dark" ? SUN_SVG : MOON_SVG;
    });
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute("content", t === "dark" ? "#09090b" : "#ffffff");
    // Redraw visible ink canvases so dark ink adapts cleanly on dark mode
    state.inkControllers.forEach((ctrl) => ctrl.redrawAll());
  }

  function initTheme() {
    let saved = "light";
    try { saved = localStorage.getItem(THEME_KEY) || "light"; } catch (_) {}
    applyTheme(saved);
    document.querySelectorAll(".theme-toggle-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        const curr = document.documentElement.getAttribute("data-theme");
        applyTheme(curr === "dark" ? "light" : "dark");
      });
    });
  }

  // --------------------------------------------------------------------------
  // Toast with Optional Undo (3s)
  // --------------------------------------------------------------------------
  function showToast(message, undoFn = null) {
    const el = document.getElementById("appToast");
    const txt = document.getElementById("toastText");
    const undoBtn = document.getElementById("toastUndoBtn");
    if (!el || !txt) return;
    txt.textContent = message;
    toastUndoAction = undoFn;
    undoBtn.classList.toggle("hidden", !undoFn);
    el.classList.add("show");
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      el.classList.remove("show");
      toastUndoAction = null;
    }, undoFn ? 4000 : 2600);
  }

  // --------------------------------------------------------------------------
  // View Router & Status Sync
  // --------------------------------------------------------------------------
  function showView(viewName) {
    if (state.view === "workspace" && viewName !== "workspace") {
      timeTracker.stop();
      practiceClock.stop();
      cardZoomPan?.resetZoom({ silent: true, animate: false });
      document.getElementById("wsClockPill").classList.add("hidden");
    }
    state.view = viewName;
    const map = {
      login: "viewLogin",
      subjects: "viewSubjects",
      chapters: "viewChapters",
      filter: "viewFilter",
      workspace: "viewWorkspace",
      admin: "viewAdmin"
    };
    Object.entries(map).forEach(([k, id]) => {
      document.getElementById(id)?.classList.toggle("active", k === viewName);
    });
    window.scrollTo(0, 0);
  }

  function updateSyncBadges(status, text) {
    document.querySelectorAll(".sync-pill").forEach((p) => {
      p.classList.remove("synced", "saving", "error");
      if (status === "synced" || status === "saving" || status === "error") p.classList.add(status);
    });
    document.querySelectorAll(".sync-text").forEach((el) => {
      el.textContent = text;
    });
  }

  function updateTeacherBanners() {
    const isTeacher = sync.isTeacher();
    document.querySelectorAll(".admin-entry-btn").forEach((btn) => {
      btn.classList.toggle("hidden", !isTeacher);
    });

    const inspecting = sync.isViewingStudent();
    const stu = inspecting ? sync.students.find((s) => s.id === sync.viewingStudentId) : null;
    const label = inspecting
      ? `正在檢視學員：${stu?.display_name || stu?.email || "學員"}（唯讀檢視筆跡，可於題目下方撰寫批註）`
      : "";

    ["subTeacherBanner", "chTeacherBanner", "wsTeacherBanner"].forEach((id) => {
      document.getElementById(id)?.classList.toggle("hidden", !inspecting);
    });
    ["subTeacherBannerText", "chTeacherBannerText", "wsTeacherBannerText"].forEach((id) => {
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

  function isInMistakeBook(att) {
    if (!att) return false;
    if (att.review_status === "dismissed" || att.review_status === "mastered") return false;
    return att.review_status === "needs_review" || !!att.bookmarked;
  }

  function isAttemptDone(att) {
    if (!att) return false;
    return !!(att.is_revealed || att.has_strokes || (att.selected_options && att.selected_options.length > 0));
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

  function markQuestionMastered(q, onAfter) {
    if (sync.isViewingStudent()) return;
    const att = getAttempt(q);
    const prevBookmark = att.bookmarked;
    const prevStatus = att.review_status;
    att.bookmarked = false;
    att.review_status = "mastered";
    sync.scheduleSaveAttempt(q, att, { immediate: true });
    showToast("已標記為「已攻克」", () => {
      att.bookmarked = prevBookmark;
      att.review_status = prevStatus;
      sync.scheduleSaveAttempt(q, att, { immediate: true });
      if (onAfter) onAfter();
    });
    if (onAfter) onAfter();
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

  function renderSubjectHub() {
    const subjects = sync.getVisibleSubjects();
    const who = sync.isViewingStudent()
      ? (sync.students.find((s) => s.id === sync.viewingStudentId)?.display_name || "學員")
      : (sync.profile?.display_name || sync.profile?.email || "");
    document.getElementById("subHubUserText").textContent = `目前帳號：${who}`;

    const visibleSubIds = new Set(subjects.map((s) => s.id));
    const scopedQs = (sync.catalog.activeQuestions || []).filter((q) => visibleSubIds.has(q.subject_id));
    const mistakeCount = scopedQs.filter((q) => isInMistakeBook(state.attempts[q.id])).length;

    document.getElementById("subjectQuickStrip").innerHTML = `
      <button type="button" class="quick-card" id="subMistakeCard">
        <div class="quick-card-left">
          <div class="quick-icon" style="color:var(--warn);">${STAR_FILLED}</div>
          <div>
            <div class="quick-title">錯題本</div>
            <div class="quick-sub">待複習題目集中重練與歷次筆跡對照</div>
          </div>
        </div>
        <div class="quick-count">${mistakeCount}</div>
      </button>
      <button type="button" class="quick-card" id="subFilterCard">
        <div class="quick-card-left">
          <div class="quick-icon">
            <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polygon points="22 3 2 3 10 12.46 10 19 14 21 14 12.46 22 3"></polygon></svg>
          </div>
          <div>
            <div class="quick-title">進階題庫篩選</div>
            <div class="quick-sub">依章節、題型、能力標籤自由組題練習</div>
          </div>
        </div>
        <div class="quick-count">${scopedQs.length}</div>
      </button>
    `;

    document.getElementById("subMistakeCard").addEventListener("click", () => {
      openFilterExplorer({ originView: "subjects", scopeSubjectId: null, presetMistakes: true });
    });
    document.getElementById("subFilterCard").addEventListener("click", () => {
      openFilterExplorer({ originView: "subjects", scopeSubjectId: null, presetMistakes: false });
    });

    const grid = document.getElementById("subjectGrid");
    if (subjects.length === 0) {
      grid.innerHTML = `<div class="empty-state">目前尚未開放任何科目或尚未匯入題庫，請聯繫管理員設定。</div>`;
      return;
    }

    grid.innerHTML = subjects.map((sub) => {
      const subQs = scopedQs.filter((q) => q.subject_id === sub.id);
      const done = subQs.filter((q) => isAttemptDone(state.attempts[q.id])).length;
      const pct = subQs.length ? Math.round((done / subQs.length) * 100) : 0;
      const subMistakes = subQs.filter((q) => isInMistakeBook(state.attempts[q.id])).length;
      return `
        <article class="hub-card">
          <div class="hub-card-top">
            <span class="badge dark">${F.escapeHtml(sub.subtitle || "108 課綱")}</span>
            <span class="badge">${sub.chapters.length} 章節・${subQs.length} 題</span>
          </div>
          <h3>${F.escapeHtml(sub.title)}</h3>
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
      btn.addEventListener("click", () => openChapterHub(btn.dataset.sub));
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
    document.getElementById("chHubSub").textContent = sub.subtitle || "108 課綱";
    document.getElementById("chHubHeading").textContent = sub.title;

    const subQs = (sync.catalog.activeQuestions || []).filter((q) => q.subject_id === sub.id);
    const mistakeCount = subQs.filter((q) => isInMistakeBook(state.attempts[q.id])).length;

    document.getElementById("chapterQuickStrip").innerHTML = `
      <button type="button" class="quick-card" id="chMistakeCard">
        <div class="quick-card-left">
          <div class="quick-icon" style="color:var(--warn);">${STAR_FILLED}</div>
          <div>
            <div class="quick-title">本科錯題本</div>
            <div class="quick-sub">待複習題目集中重練</div>
          </div>
        </div>
        <div class="quick-count">${mistakeCount}</div>
      </button>
      <button type="button" class="quick-card" id="chFilterCard">
        <div class="quick-card-left">
          <div class="quick-icon">
            <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polygon points="22 3 2 3 10 12.46 10 19 14 21 14 12.46 22 3"></polygon></svg>
          </div>
          <div>
            <div class="quick-title">依標籤篩選練習</div>
            <div class="quick-sub">跨章節挑選題型、附圖表或能力標籤</div>
          </div>
        </div>
        <div class="quick-count">${subQs.length}</div>
      </button>
    `;

    document.getElementById("chMistakeCard").addEventListener("click", () => {
      openFilterExplorer({ originView: "chapters", scopeSubjectId: sub.id, presetMistakes: true });
    });
    document.getElementById("chFilterCard").addEventListener("click", () => {
      openFilterExplorer({ originView: "chapters", scopeSubjectId: sub.id, presetMistakes: false });
    });

    const grid = document.getElementById("chapterGrid");
    const chapters = (sub.chapters || []).filter((c) => c.is_active !== false);
    grid.innerHTML = chapters.map((ch) => {
      const qs = ch.questions || [];
      const done = qs.filter((q) => isAttemptDone(state.attempts[q.id])).length;
      const pct = qs.length ? Math.round((done / qs.length) * 100) : 0;
      const revCnt = qs.filter((q) => isInMistakeBook(state.attempts[q.id])).length;
      return `
        <article class="hub-card">
          <div class="hub-card-top">
            <span class="badge dark">${F.escapeHtml(ch.code)}</span>
            <span class="badge">${ch.rows.length} 組觀念・${qs.length} 題</span>
          </div>
          <h3>${F.escapeHtml(ch.title)}</h3>
          <p class="desc">${F.escapeHtml(ch.description || "")}</p>
          <div>
            <div class="progress-track"><div class="progress-fill" style="width:${pct}%"></div></div>
            <div class="progress-meta" style="margin-top:6px;">
              <span>完成 ${done} / ${qs.length} 題（${pct}%）</span>
              <span>待複習 ${revCnt} 題</span>
            </div>
          </div>
          <div class="hub-card-actions">
            <button type="button" class="btn primary enter-ch-btn" data-ch="${F.escapeHtml(ch.id)}">開始練習</button>
            <button type="button" class="btn ch-overview-btn" data-ch="${F.escapeHtml(ch.id)}">觀念速查</button>
          </div>
        </article>`;
    }).join("");

    grid.querySelectorAll(".enter-ch-btn").forEach((btn) => {
      btn.addEventListener("click", () => openChapterWorkspace(btn.dataset.ch, 0, 0));
    });
    grid.querySelectorAll(".ch-overview-btn").forEach((btn) => {
      btn.addEventListener("click", () => openOverviewModal(btn.dataset.ch));
    });
  }

  // --------------------------------------------------------------------------
  // Unified Mistake Notebook & Multi-Tag Filter Explorer
  // --------------------------------------------------------------------------
  async function openFilterExplorer({ originView = "subjects", scopeSubjectId = null, presetMistakes = false }) {
    state.filterOriginView = originView;
    state.filterScopeSubjectId = scopeSubjectId;
    state.filter = {
      chapters: new Set(),
      categories: new Set(),
      formats: new Set(),
      tags: new Set(),
      statuses: new Set(presetMistakes ? ["needs_review"] : [])
    };
    state.attempts = await sync.loadAttemptMetadata();
    document.getElementById("filterTitle").textContent = presetMistakes ? "錯題本" : "題庫篩選";
    renderFilterExplorer();
    showView("filter");
  }

  function getFilterPool() {
    const visibleSubIds = new Set(sync.getVisibleSubjects().map((s) => s.id));
    return (sync.catalog.activeQuestions || []).filter((q) => {
      if (!visibleSubIds.has(q.subject_id)) return false;
      if (state.filterScopeSubjectId && q.subject_id !== state.filterScopeSubjectId) return false;
      return true;
    });
  }

  function getFilteredQuestions() {
    const pool = getFilterPool();
    const f = state.filter;
    return pool.filter((q) => {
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

    const chapters = [];
    const seenCh = new Set();
    const categories = new Set();
    const allTags = new Set();

    for (const q of pool) {
      if (!seenCh.has(q.chapter_id)) {
        seenCh.add(q.chapter_id);
        const ch = sync.catalog.byChapterId.get(q.chapter_id);
        if (ch) chapters.push(ch);
      }
      if (f.chapters.size === 0 || f.chapters.has(q.chapter_id)) {
        const row = sync.catalog.byRowId.get(q.row_id);
        if (row?.cat_short) categories.add(row.cat_short);
      }
      (q.tags || []).forEach((t) => allTags.add(t));
    }

    const chip = (group, val, label) => {
      const active = f[group].has(val) ? "active" : "";
      return `<button type="button" class="chip ${active}" data-fg="${group}" data-fv="${F.escapeHtml(val)}">${F.escapeHtml(label)}</button>`;
    };

    document.getElementById("filterPanel").innerHTML = `
      <div class="filter-group">
        <div class="filter-group-label">章節</div>
        <div class="chip-row">${chapters.map((c) => chip("chapters", c.id, `${c.code} ${c.title}`)).join("")}</div>
      </div>
      <div class="filter-group">
        <div class="filter-group-label">觀念主題</div>
        <div class="chip-row">${[...categories].map((cat) => chip("categories", cat, cat)).join("")}</div>
      </div>
      <div class="filter-group">
        <div class="filter-group-label">題型格式</div>
        <div class="chip-row">
          ${chip("formats", "all_choice", "全部選擇題")}
          ${chip("formats", "single_choice", "單選題")}
          ${chip("formats", "multi_choice", "多選題")}
          ${chip("formats", "free_response", "非選計算題")}
          ${chip("formats", "has_visual", "附圖表")}
          ${chip("formats", "core", "經典母題")}
          ${chip("formats", "variant", "延伸類題")}
        </div>
      </div>
      <div class="filter-group">
        <div class="filter-group-label">能力標籤</div>
        <div class="chip-row">${[...allTags].map((t) => chip("tags", t, t)).join("")}</div>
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

    document.querySelectorAll("#filterPanel .chip").forEach((btn) => {
      btn.addEventListener("click", () => {
        const g = btn.dataset.fg;
        const v = btn.dataset.fv;
        if (f[g].has(v)) f[g].delete(v);
        else f[g].add(v);
        renderFilterExplorer();
      });
    });

    const matches = getFilteredQuestions();
    document.getElementById("filterMatchCount").textContent = `符合條件：${matches.length} 題`;
    const startBtn = document.getElementById("startFilteredPracticeBtn");
    startBtn.textContent = `開始連續練習這 ${matches.length} 題`;
    startBtn.disabled = matches.length === 0;

    const listEl = document.getElementById("filterResultsList");
    if (matches.length === 0) {
      listEl.innerHTML = `<div class="empty-state">目前篩選條件下沒有題目，可點右上角「清除條件」重新組合。</div>`;
      return;
    }

    listEl.innerHTML = matches.map((q, idx) => {
      const ch = sync.catalog.byChapterId.get(q.chapter_id);
      const att = state.attempts[q.id];
      const starred = isInMistakeBook(att);
      const mastered = att?.review_status === "mastered";
      return `
        <div class="filter-item">
          <div class="filter-item-main" data-open-idx="${idx}">
            <div class="filter-item-top">
              <span class="badge dark">${F.escapeHtml(ch?.code || "")}</span>
              <strong style="font-size:14px;">${F.escapeHtml(q.label)}</strong>
              <span class="badge">${F.getTypeLabel(q.question_type)}</span>
              ${q.has_visual ? `<span class="badge info">附圖表</span>` : ""}
              ${(q.tags || []).slice(0, 3).map((t) => `<span class="badge">${F.escapeHtml(t)}</span>`).join("")}
              ${mastered ? `<span class="badge ok">已攻克</span>` : ""}
              ${att?.attempt_count > 1 ? `<span class="badge">已練 ${att.attempt_count} 次</span>` : ""}
              ${(att?.teacher_note || "").trim() ? `<span class="badge info">有批註</span>` : ""}
            </div>
            <div class="filter-item-stem">${F.escapeHtml(F.stripHtml(q.stem_html))}</div>
          </div>
          <div class="filter-item-right">
            <button type="button" class="star-btn ${starred ? "active" : ""}" data-star-qid="${F.escapeHtml(q.id)}" title="${starred ? "移出錯題本" : "加入錯題本"}">
              ${starred ? STAR_FILLED : STAR_OUTLINE}
              <span>${starred ? "錯題本" : "收藏"}</span>
            </button>
            <button type="button" class="btn sm primary" data-open-idx="${idx}">作答</button>
          </div>
        </div>`;
    }).join("");

    listEl.querySelectorAll("[data-open-idx]").forEach((el) => {
      el.addEventListener("click", () => {
        const startIdx = Number(el.dataset.openIdx) || 0;
        launchFilteredPlaylist(matches, startIdx);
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

  function launchFilteredPlaylist(questions, startIndex = 0) {
    if (!questions.length) return;
    const timerOn = document.getElementById("optTimerEnable").checked;
    const timerMode = document.getElementById("optTimerMode").value;
    const timerMin = Number(document.getElementById("optTimerMinutes").value) || 15;
    practiceClock.configure({ enabled: timerOn, mode: timerMode, limitMinutes: timerMin });
    openPlaylistWorkspace(questions, startIndex, "filter");
  }

  // --------------------------------------------------------------------------
  // Layer 4: Workspace (Chapter 2D Matrix OR Filtered Playlist)
  // --------------------------------------------------------------------------
  async function openChapterWorkspace(chapterId, rowIdx = 0, variantIdx = 0, returnView = "chapters") {
    state.wsMode = "chapter";
    state.wsReturnView = returnView;
    state.currentChapterId = chapterId;
    state.rowIndex = rowIdx;
    state.variantIndex = variantIdx;
    state.activeRevisionIndex = null;
    updateTeacherBanners();
    showView("workspace");
    await renderWorkspace();
  }

  async function openPlaylistWorkspace(questions, startIdx = 0, returnView = "filter") {
    state.wsMode = "playlist";
    state.wsReturnView = returnView;
    state.playlistQuestions = questions;
    state.playlistIndex = Math.max(0, Math.min(startIdx, questions.length - 1));
    state.activeRevisionIndex = null;
    updateTeacherBanners();
    showView("workspace");
    await renderWorkspace();
  }

  function destroyInkControllers() {
    state.inkControllers.forEach((c) => c.destroy());
    state.inkControllers.clear();
    state.activeInk = null;
  }

  function isSwipeablePlaylist() {
    return state.wsMode === "playlist" && state.playlistQuestions.length <= 12;
  }

  function getCurrentSlides() {
    if (state.wsMode === "playlist") {
      if (isSwipeablePlaylist()) return state.playlistQuestions;
      const q = state.playlistQuestions[state.playlistIndex];
      return q ? [q] : [];
    }
    const ch = sync.catalog.byChapterId.get(state.currentChapterId);
    const row = ch?.rows?.[state.rowIndex];
    return row ? row.questions : [];
  }

  function getActiveSlideIndex() {
    if (state.wsMode === "playlist") {
      return isSwipeablePlaylist() ? state.playlistIndex : 0;
    }
    return state.variantIndex;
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
      document.getElementById("wsTitle").textContent = `${ch.code}・${ch.title}`;
      document.getElementById("wsSub").textContent = `${state.rowIndex + 1} / ${ch.rows.length}・${row.title}`;
    } else {
      const idx = overrideIdx !== null ? overrideIdx : state.playlistIndex;
      const q = state.playlistQuestions[idx];
      const ch = q ? sync.catalog.byChapterId.get(q.chapter_id) : null;
      document.getElementById("wsTitle").textContent = `自訂練習清單`;
      document.getElementById("wsSub").textContent = `${ch?.code || ""}・${q?.label || ""}（${idx + 1} / ${state.playlistQuestions.length}）`;
    }
  }

  function renderWorkspacePageDots() {
    const dotsWrap = document.getElementById("wsPageDots");
    if (!dotsWrap) return;

    const list = state.wsMode === "chapter"
      ? getCurrentSlides()
      : state.playlistQuestions;
    const total = list.length;
    const activeIdx = state.wsMode === "chapter" ? state.variantIndex : state.playlistIndex;

    if (total <= 1) {
      dotsWrap.innerHTML = "";
      return;
    }

    if (total <= 12) {
      const dotsHtml = list.map((q, idx) => {
        const active = idx === activeIdx;
        const tip = `${idx + 1} / ${total}・${q.variant_label || q.label || ""}`;
        return `<button type="button" class="page-dot ${active ? "active" : ""}" data-pidx="${idx}" role="tab" aria-selected="${active}" aria-label="${F.escapeHtml(tip)}" title="${F.escapeHtml(tip)}"></button>`;
      }).join("");
      dotsWrap.innerHTML = `<div class="page-dots-pill">${dotsHtml}</div>`;
      dotsWrap.querySelectorAll("[data-pidx]").forEach((btn) => {
        btn.addEventListener("click", () => {
          const targetIdx = Number(btn.dataset.pidx);
          if (state.wsMode === "chapter" || isSwipeablePlaylist()) {
            scrollToVariant(targetIdx);
          } else {
            state.playlistIndex = targetIdx;
            state.activeRevisionIndex = null;
            window.scrollTo({ top: 0, behavior: "smooth" });
            renderWorkspace();
          }
        });
      });
    } else {
      // Large playlist (> 12 questions): compact sliding 7-dot window + step arrows
      const winSize = 7;
      let start = Math.max(0, activeIdx - Math.floor(winSize / 2));
      if (start + winSize > total) start = Math.max(0, total - winSize);
      const end = Math.min(total, start + winSize);
      const dotsHtml = [];
      for (let i = start; i < end; i++) {
        const active = i === activeIdx;
        dotsHtml.push(`<button type="button" class="page-dot ${active ? "active" : ""}" data-pidx="${i}" role="tab" aria-selected="${active}" aria-label="第 ${i + 1} 題"></button>`);
      }
      dotsWrap.innerHTML = `
        <div class="page-dots-pill">
          <button type="button" class="page-dots-arrow" data-step="-1" ${activeIdx === 0 ? "disabled" : ""} aria-label="上一題">
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4"><path d="m15 18-6-6 6-6"></path></svg>
          </button>
          ${dotsHtml.join("")}
          <span class="page-dots-count">${activeIdx + 1}/${total}</span>
          <button type="button" class="page-dots-arrow" data-step="1" ${activeIdx >= total - 1 ? "disabled" : ""} aria-label="下一題">
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4"><path d="m9 18 6-6-6-6"></path></svg>
          </button>
        </div>`;
      dotsWrap.querySelectorAll("[data-pidx]").forEach((btn) => {
        btn.addEventListener("click", () => {
          state.playlistIndex = Number(btn.dataset.pidx);
          state.activeRevisionIndex = null;
          window.scrollTo({ top: 0, behavior: "smooth" });
          renderWorkspace();
        });
      });
      dotsWrap.querySelectorAll("[data-step]").forEach((btn) => {
        btn.addEventListener("click", () => {
          const next = state.playlistIndex + Number(btn.dataset.step);
          if (next >= 0 && next < total) {
            state.playlistIndex = next;
            state.activeRevisionIndex = null;
            window.scrollTo({ top: 0, behavior: "smooth" });
            renderWorkspace();
          }
        });
      });
    }
  }

  async function renderWorkspace() {
    destroyInkControllers();
    const carousel = document.getElementById("variantCarousel");

    if (state.wsMode === "chapter") {
      const ch = sync.catalog.byChapterId.get(state.currentChapterId);
      if (!ch || !ch.rows.length) return;
      state.rowIndex = Math.max(0, Math.min(state.rowIndex, ch.rows.length - 1));
      const row = ch.rows[state.rowIndex];
      state.variantIndex = Math.max(0, Math.min(state.variantIndex, row.questions.length - 1));

      document.getElementById("wsBackLabel").textContent = state.wsReturnView === "admin" ? "管理後台" : "章節";
      document.getElementById("openOverviewBtn").classList.remove("hidden");
    } else {
      state.playlistIndex = Math.max(0, Math.min(state.playlistIndex, Math.max(0, state.playlistQuestions.length - 1)));
      document.getElementById("wsBackLabel").textContent = state.wsReturnView === "admin" ? "管理後台" : "篩選清單";
      document.getElementById("openOverviewBtn").classList.add("hidden");
    }

    updateWorkspaceHeaderSub();
    renderWorkspacePageDots();

    const slides = getCurrentSlides();
    carousel.innerHTML = slides.map((q) => `<div class="variant-slide" data-qid="${F.escapeHtml(q.id)}"><div class="q-card-zoom-host">${buildQuestionCardHtml(q)}</div></div>`).join("");

    // Bind interactive card controls + mount ink controllers + lazy-load strokes & revisions
    for (const q of slides) {
      const slideEl = carousel.querySelector(`.variant-slide[data-qid="${CSS.escape(q.id)}"]`);
      if (slideEl) bindQuestionCard(slideEl, q);
    }

    const activeIdx = getActiveSlideIndex();
    if (activeIdx > 0 && slides.length > 1) {
      requestAnimationFrame(() => {
        programmaticScrollUntil = Date.now() + 250;
        carousel.scrollTo({ left: getCarouselSlideLeft(carousel, activeIdx), behavior: "auto" });
      });
    }

    await activateCurrentSlide();
  }

  function buildQuestionCardHtml(q) {
    const att = getAttempt(q);
    const ch = sync.catalog.byChapterId.get(q.chapter_id);
    const checks = ch?.checks || ["單位核對", "條件檢查", "計算驗算", "問法確認"];
    const sol = q.solution || {};
    const starred = isInMistakeBook(att);
    const mastered = att.review_status === "mastered";

    const conceptsHtml = (sol.prerequisite_concepts || []).length > 0
      ? `<ul>${sol.prerequisite_concepts.map((c) => `<li>${F.formatRichText(c)}</li>`).join("")}</ul>`
      : `<div style="color:var(--fg-muted);">本題無額外前置觀念補充。</div>`;

    const strategyHtml = (sol.thinking_strategy || []).length > 0
      ? `<ol>${sol.thinking_strategy.map((s) => `<li>${F.formatRichText(s)}</li>`).join("")}</ol>`
      : `<div style="color:var(--fg-muted);">先整理題幹已知條件與所求目標再列式。</div>`;

    const optsList = q.options || [];
    const maxOptLen = optsList.reduce((m, o) => Math.max(m, F.stripHtml(o).length), 0);
    const optLayoutCls = maxOptLen <= 16 ? "q-options compact" : "q-options stacked";
    const optionsHtml = optsList.length > 0
      ? `<div class="${optLayoutCls}">${optsList.map((opt, i) => {
          const letter = (opt.match(/\(([A-E])\)/) || [])[1] || String.fromCharCode(65 + i);
          const sel = (att.selected_options || []).includes(letter);
          let cls = "opt-btn";
          if (sel) cls += " selected";
          if (att.is_revealed) {
            const isKey = (q.answer_keys || []).includes(letter);
            if (isKey) cls += " correct";
            else if (sel && !isKey) cls += " wrong";
          }
          return `<button type="button" class="${cls}" data-letter="${letter}">${F.formatRichText(opt)}</button>`;
        }).join("")}</div>`
      : "";

    const svgClean = F.sanitizeSvg(q.svg_markup);

    return `
      <article class="q-card">
        <div class="q-card-header">
          <div class="q-meta-left">
            <span class="badge dark">${F.escapeHtml(q.variant_label)}</span>
            <strong>${F.escapeHtml(q.label)}</strong>
            <span class="badge">${F.getTypeLabel(q.question_type)}</span>
            ${(q.tags || []).map((t) => `<span class="badge">${F.escapeHtml(t)}</span>`).join("")}
            ${mastered ? `<span class="badge ok">已攻克</span>` : ""}
          </div>
          <div class="q-meta-right">
            ${!sync.isViewingStudent() ? `
              <button type="button" class="star-btn ${starred ? "active" : ""}" data-action="star">
                ${starred ? STAR_FILLED : STAR_OUTLINE}
                <span>${starred ? "已在錯題本" : "加入錯題本"}</span>
              </button>` : ""}
          </div>
        </div>

        <div class="revision-bar" data-rev-bar>
          <div class="revision-pills" data-rev-pills>
            <button type="button" class="rev-pill active" data-rev="current">目前作答（第 ${att.attempt_count || 1} 次）</button>
          </div>
          ${!sync.isViewingStudent()
            ? `<button type="button" class="btn sm" data-action="new-retry">開新空白重練</button>`
            : `<span style="font-size:12px; color:var(--fg-muted);" data-teacher-telemetry>解題 ${F.formatSeconds(att.solve_seconds)} ・ 訂正 ${F.formatSeconds(att.review_seconds)}</span>`}
        </div>

        <!-- Dual Independent Collapsible Assist Bar + Full-Width Panels -->
        <div class="assist-section">
          <div class="assist-pill-bar">
            <button type="button" class="assist-pill-btn" data-assist-toggle="concept" aria-expanded="false">
              <svg class="assist-chevron" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4"><path d="m9 18 6-6-6-6"></path></svg>
              <span>基礎觀念</span>
              <span class="assist-pill-state">點擊展開</span>
            </button>
            <button type="button" class="assist-pill-btn" data-assist-toggle="hint" aria-expanded="false">
              <svg class="assist-chevron" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4"><path d="m9 18 6-6-6-6"></path></svg>
              <span>解題思路</span>
              <span class="assist-pill-state">點擊展開</span>
            </button>
          </div>
          <div class="assist-panels">
            <div class="assist-card hidden" data-assist-panel="concept">
              <div class="assist-card-head">
                <span>基礎觀念</span>
                <button type="button" class="assist-card-close" data-assist-close="concept">收合</button>
              </div>
              <div class="assist-body">${conceptsHtml}</div>
            </div>
            <div class="assist-card hidden" data-assist-panel="hint">
              <div class="assist-card-head">
                <span>解題思路</span>
                <button type="button" class="assist-card-close" data-assist-close="hint">收合</button>
              </div>
              <div class="assist-body">${strategyHtml}</div>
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
                ${optionsHtml}
              </div>
              <div class="q-pad" style="height:${att.pad_height || 260}px;">
                <span class="q-pad-label">手寫計算與筆記區（支援 Apple Pencil 直接書寫）</span>
              </div>
            </div>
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
            ${(!sync.isViewingStudent() && isInMistakeBook(att))
              ? `<button type="button" class="btn ok sm" data-action="mastered">標記已攻克</button>` : ""}
            <button type="button" class="btn primary" data-action="reveal">
              ${att.is_revealed ? "展開詳解" : "核對詳解"}
            </button>
          </div>
        </div>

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

  function buildSolutionPanelHtml(q, att) {
    const sol = q.solution || {};
    const finalAns = sol.final_answer || q.answer_text || "";
    const isFreeResponse = (q.answer_keys || []).length === 0;
    const resultBadge = att.is_revealed && typeof att.is_correct === "boolean"
      ? (att.is_correct ? `<span class="badge ok">答對</span>` : `<span class="badge err">答錯（已收錄至錯題本）</span>`)
      : "";

    const selfGradeHtml = (isFreeResponse && !sync.isViewingStudent())
      ? `<div class="self-grade-bar" role="group" aria-label="非選題作答自評">
           <button type="button" class="self-grade-btn ok ${att.is_correct === true ? "active" : ""}" data-action="self-grade" data-result="ok">我算對了</button>
           <button type="button" class="self-grade-btn wrong ${att.is_correct === false ? "active" : ""}" data-action="self-grade" data-result="wrong">這題算錯（收進錯題本）</button>
         </div>`
      : resultBadge;

    const storyHtml = sol.phenomenon_story
      ? `<div class="sol-block sol-story-block">
           <div class="sol-block-title">① 題目發生了什麼事？（物理／微觀現象）</div>
           <div class="sol-story-body">${F.formatRichText(sol.phenomenon_story)}</div>
         </div>`
      : "";

    const formulasHtml = (sol.core_formulas || []).length > 0
      ? `<div class="sol-block sol-formulas-block">
           <div class="sol-block-title">② 需要用到的核心公式與代數定義</div>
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
      ? "③ 逐步代入計算與推導"
      : "完整推導步驟";

    const stepsHtml = (sol.steps || []).length > 0
      ? `<div class="sol-block">
           <div class="sol-block-title">${stepsTitle}</div>
           ${sol.steps.map((st, idx) => `
             <div class="sol-step">
               <div class="sol-step-head">${F.formatRichText(st.title || `步驟 ${idx + 1}`)}</div>
               <div class="sol-step-body">${F.formatRichText(st.body)}</div>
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
      <div class="sol-answer-banner">
        <div style="min-width:0; flex:1;">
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
      <div class="sol-footer-collapse">
        <button type="button" class="btn sm" data-action="collapse-sol">收合詳解並回到題目</button>
      </div>
    `;
  }

  function bindQuestionCard(slideEl, q) {
    const att = getAttempt(q);
    const stageEl = slideEl.querySelector(".q-stage");
    const sizerEl = slideEl.querySelector(".q-stage-sizer");
    const canvasEl = slideEl.querySelector(".q-canvas");
    const padEl = slideEl.querySelector(".q-pad");

    const ink = new window.QuestionInkController({
      key: q.id,
      stageEl,
      sizerEl,
      canvasEl,
      padEl,
      getToolState: () => state.tool,
      getScale: () => (cardZoomPan ? cardZoomPan.getScale() : 1),
      isReadOnly: () => sync.isViewingStudent() || state.activeRevisionIndex !== null,
      onActivate: (ctrl) => {
        state.activeInk = ctrl;
        timeTracker.markInteraction();
      },
      onClipboardChange: (hasClip) => {
        document.getElementById("dockPaste")?.classList.toggle("hidden", !hasClip);
      },
      onChange: (ctrl) => {
        timeTracker.markInteraction();
        const exported = ctrl.exportState();
        att.strokes = exported.strokes;
        att.has_strokes = exported.strokes.length > 0;
        att.stroke_count = exported.strokes.length;
        att.pad_height = exported.pad_height;
        sync.scheduleSaveAttempt(q, att);
      }
    });
    ink.setFingerDrawMode(state.tool.fingerDraw);
    state.inkControllers.set(q.id, ink);

    // Apply current zoom to this stage
    applyZoomToStage(stageEl, sizerEl, ink);

    // Star bookmark toggle
    slideEl.querySelector('[data-action="star"]')?.addEventListener("click", () => {
      toggleQuestionBookmark(q, () => renderWorkspace());
    });

    // Mark mastered
    slideEl.querySelector('[data-action="mastered"]')?.addEventListener("click", () => {
      markQuestionMastered(q, () => renderWorkspace());
    });

    // Dual independent assist pill toggles + full-width panels
    const setAssistOpen = (kind, isOpen) => {
      const btn = slideEl.querySelector(`[data-assist-toggle="${kind}"]`);
      const panel = slideEl.querySelector(`[data-assist-panel="${kind}"]`);
      if (!btn || !panel) return;
      btn.classList.toggle("open", isOpen);
      btn.setAttribute("aria-expanded", String(isOpen));
      const stateEl = btn.querySelector(".assist-pill-state");
      if (stateEl) stateEl.textContent = isOpen ? "收合" : "點擊展開";
      panel.classList.toggle("hidden", !isOpen);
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
    slideEl.querySelectorAll(".opt-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        if (sync.isViewingStudent() || state.activeRevisionIndex !== null) return;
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

    // Reveal / Hide Solution + Answer Feedback Animations
    const toggleSolutionPanel = (forceHide = false) => {
      const panel = slideEl.querySelector("[data-sol-panel]");
      if (!panel) return;
      if (sync.isViewingStudent()) {
        const willHide = forceHide || !panel.classList.contains("hidden");
        panel.classList.toggle("hidden", willHide);
        const revBtn = slideEl.querySelector('[data-action="reveal"]');
        if (revBtn) revBtn.textContent = willHide ? "展開詳解" : "收合詳解";
        if (forceHide) window.scrollTo({ top: 0, behavior: "smooth" });
        return;
      }

      if (!att.is_revealed && !forceHide) {
        att.is_revealed = true;
        // Auto-grade MCQ
        if ((q.answer_keys || []).length > 0) {
          const picked = (att.selected_options || []).slice().sort().join(",");
          const keyStr = (q.answer_keys || []).slice().sort().join(",");
          att.is_correct = picked === keyStr;
          // Auto-add to mistake book if wrong AND user did not explicitly dismiss/master it
          if (!att.is_correct && att.review_status !== "dismissed" && att.review_status !== "mastered") {
            att.bookmarked = true;
            att.review_status = "needs_review";
          }
        } else {
          att.is_correct = null;
        }
        timeTracker.setPhase("review");
        sync.scheduleSaveAttempt(q, att, { immediate: true });
        panel.innerHTML = buildSolutionPanelHtml(q, att);
        panel.classList.remove("hidden", "anim-reveal");
        void panel.offsetWidth;
        panel.classList.add("anim-reveal");
        applyOptionVisuals(slideEl, q, att.selected_options || [], true);
        triggerAnswerFeedback(slideEl, att.is_correct, isInMistakeBook(att));
        const revBtn = slideEl.querySelector('[data-action="reveal"]');
        if (revBtn) revBtn.textContent = "收合詳解";
        const starBtn = slideEl.querySelector('[data-action="star"]');
        if (starBtn && isInMistakeBook(att)) {
          starBtn.classList.add("active");
          starBtn.innerHTML = `${STAR_FILLED}<span>已在錯題本</span>`;
        }
      } else {
        const willHide = forceHide || !panel.classList.contains("hidden");
        panel.classList.toggle("hidden", willHide);
        if (!willHide) {
          panel.classList.remove("anim-reveal");
          void panel.offsetWidth;
          panel.classList.add("anim-reveal");
        }
        const revBtn = slideEl.querySelector('[data-action="reveal"]');
        if (revBtn) revBtn.textContent = willHide ? "展開詳解" : "收合詳解";
        if (forceHide) {
          window.scrollTo({ top: 0, behavior: "smooth" });
        }
      }
    };

    slideEl.querySelector('[data-action="reveal"]')?.addEventListener("click", () => toggleSolutionPanel(false));
    slideEl.querySelector("[data-sol-panel]")?.addEventListener("click", (e) => {
      if (e.target.closest('[data-action="collapse-sol"]')) {
        toggleSolutionPanel(true);
        return;
      }
      const gradeBtn = e.target.closest('[data-action="self-grade"]');
      if (gradeBtn && !sync.isViewingStudent()) {
        const isOk = gradeBtn.dataset.result === "ok";
        att.is_revealed = true;
        att.is_correct = isOk;
        if (!isOk) {
          att.bookmarked = true;
          att.review_status = "needs_review";
        }
        sync.scheduleSaveAttempt(q, att, { immediate: true });
        const panel = slideEl.querySelector("[data-sol-panel]");
        panel?.querySelectorAll('[data-action="self-grade"]').forEach((b) => {
          b.classList.toggle("active", b === gradeBtn);
        });
        const starBtn = slideEl.querySelector('[data-action="star"]');
        if (starBtn && isInMistakeBook(att)) {
          starBtn.classList.add("active");
          starBtn.innerHTML = `${STAR_FILLED}<span>已在錯題本</span>`;
        }
        triggerAnswerFeedback(slideEl, isOk, isInMistakeBook(att));
      }
    });

    // Clean-Canvas Retry (archives previous strokes + options to attempt_revisions)
    slideEl.querySelector('[data-action="new-retry"]')?.addEventListener("click", async () => {
      setTopLoading(true);
      try {
        timeTracker.flush();
        const res = await sync.archiveAndStartRetry(q, att, {
          mode: isInMistakeBook(att) ? "review" : "practice",
          durationSeconds: att.solve_seconds || 0
        });
        if (res) {
          state.attempts[q.id] = res.attempt;
          state.activeRevisionIndex = null;
          showToast(`已封存前次筆跡，開始第 ${res.attempt.attempt_count} 次空白重練`);
          await renderWorkspace();
        }
      } catch (err) {
        showToast("封存重練失敗：" + err.message);
      } finally {
        setTopLoading(false);
      }
    });

    // Teacher Single-Column Note Save
    slideEl.querySelector('[data-action="save-note"]')?.addEventListener("click", async () => {
      const ta = slideEl.querySelector("[data-note-input]");
      if (!ta) return;
      setTopLoading(true);
      try {
        await sync.saveTeacherNote(sync.viewingStudentId, q.id, ta.value);
        att.teacher_note = ta.value;
        showToast("已儲存老師批註（不影響學員筆跡）");
      } catch (err) {
        showToast("批註儲存失敗：" + err.message);
      } finally {
        setTopLoading(false);
      }
    });
  }

  let activateSlideSeq = 0;

  function prefetchNeighborSlides(centerIdx) {
    const slides = getCurrentSlides();
    if (!slides.length || !sync?.loadQuestionDetail) return;
    [centerIdx + 1, centerIdx - 1].forEach((idx) => {
      const q = slides[idx];
      if (!q) return;
      const targetUserId = sync.getTargetUserId?.();
      const cacheKey = targetUserId ? `${targetUserId}::${q.id}` : null;
      if (cacheKey && sync.detailCache?.has(cacheKey)) return;
      // Silent background prefetch so swiping to adjacent questions is instant
      sync.loadQuestionDetail(q.id).catch(() => {});
    });
  }

  async function activateCurrentSlide() {
    const q = getActiveQuestion();
    if (!q) return;
    const seq = ++activateSlideSeq;
    const activeIdx = getActiveSlideIndex();

    state.inkControllers.forEach((ctrl, id) => {
      if (id !== q.id) {
        ctrl.clearSelection?.(true);
        ctrl.hideEraserCursor?.();
      }
    });
    const ink = state.inkControllers.get(q.id);
    state.activeInk = ink || null;

    const slideEl = document.querySelector(`.variant-slide[data-qid="${CSS.escape(q.id)}"]`);
    if (cardZoomPan) cardZoomPan.attachToSlide(slideEl);
    if (slideEl) syncCarouselHeight(slideEl);

    const targetUserId = sync.getTargetUserId?.();
    const isCached = Boolean(targetUserId && sync.detailCache?.has(`${targetUserId}::${q.id}`));
    const padEl = slideEl?.querySelector(".q-pad");
    if (!isCached) {
      if (padEl) padEl.classList.add("loading-ink");
      setTopLoading(true);
    }
    let detail = { strokes: [], pad_height: 260, revisions: [] };
    try {
      detail = await sync.loadQuestionDetail(q.id);
    } finally {
      if (!isCached) {
        if (padEl) padEl.classList.remove("loading-ink");
        setTopLoading(false);
      }
    }
    if (seq !== activateSlideSeq) return;

    const att = getAttempt(q);
    att.strokes = detail.strokes;
    att.pad_height = detail.pad_height || att.pad_height || 260;

    if (ink) {
      ink.loadState({ strokes: detail.strokes, pad_height: att.pad_height }, { previewMode: false });
    }

    // Populate revision history timeline pills
    if (slideEl) {
      const pillsWrap = slideEl.querySelector("[data-rev-pills]");
      if (pillsWrap) {
        const revs = detail.revisions || [];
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
              state.activeRevisionIndex = null;
              ink?.loadState({ strokes: att.strokes, pad_height: att.pad_height }, { previewMode: false });
              applyOptionVisuals(slideEl, q, att.selected_options || [], att.is_revealed);
            } else {
              const rIdx = Number(btn.dataset.rev);
              const rev = revs[rIdx];
              if (!rev) return;
              state.activeRevisionIndex = rIdx;
              ink?.loadState({ strokes: rev.strokes || [], pad_height: rev.pad_height || 260 }, { previewMode: true });
              applyOptionVisuals(slideEl, q, rev.selected_options || [], true);
            }
          });
        });
      }
      syncCarouselHeight(slideEl);
    }

    // Start silent active time tracking (disabled automatically if teacher is inspecting a student)
    if (!sync.isViewingStudent()) {
      timeTracker.focusQuestion(q.id, att.is_revealed ? "review" : "solve");
    }

    // Warm adjacent slides in background so next/prev swipe loads with zero wait
    prefetchNeighborSlides(activeIdx);
  }

  function applyOptionVisuals(slideEl, q, selectedList, showGrading) {
    const selSet = new Set(selectedList || []);
    const keySet = new Set(q.answer_keys || []);
    slideEl.querySelectorAll(".opt-btn").forEach((btn) => {
      const l = btn.dataset.letter;
      btn.classList.toggle("selected", selSet.has(l));
      btn.classList.toggle("correct", !!showGrading && keySet.has(l));
      btn.classList.toggle("wrong", !!showGrading && selSet.has(l) && !keySet.has(l));
    });
  }

  let programmaticScrollUntil = 0;
  let visualDotIdx = 0;

  function getCarouselSlideLeft(carousel, idx) {
    const slideEl = carousel?.children?.[idx];
    return slideEl ? slideEl.offsetLeft : idx * (carousel?.clientWidth || 0);
  }

  function scrollToVariant(idx) {
    const carousel = document.getElementById("variantCarousel");
    const slides = getCurrentSlides();
    const clamped = Math.max(0, Math.min(idx, slides.length - 1));
    if (state.wsMode === "chapter") state.variantIndex = clamped;
    else state.playlistIndex = clamped;
    state.activeRevisionIndex = null;
    programmaticScrollUntil = Date.now() + 500;
    carousel.scrollTo({ left: getCarouselSlideLeft(carousel, clamped), behavior: "smooth" });
    updatePageDotsSelection(clamped);
    window.scrollTo({ top: 0, behavior: "smooth" });
    activateCurrentSlide();
  }

  function updatePageDotsSelection(overrideIdx = null) {
    const activeIdx = overrideIdx !== null
      ? overrideIdx
      : (state.wsMode === "chapter" ? state.variantIndex : state.playlistIndex);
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
      const total = state.wsMode === "chapter" ? getCurrentSlides().length : state.playlistQuestions.length;
      countEl.textContent = `${activeIdx + 1}/${total}`;
    }
    if (!matched && dots.length > 0 && overrideIdx === null) {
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
  // Modals: Chapter Overview & Slide-Over Directory Drawer
  // --------------------------------------------------------------------------
  function openOverviewModal(chapterId) {
    const ch = sync.catalog.byChapterId.get(chapterId || state.currentChapterId);
    if (!ch) return;
    document.getElementById("overviewTitle").textContent = `${ch.code} ${ch.title}・核心觀念速查`;
    const items = ch.overview || [];
    document.getElementById("overviewBody").innerHTML = items.length
      ? items.map((it) => `
          <div class="sol-block">
            <div class="sol-block-title">${F.formatRichText(it.title)}</div>
            <div style="font-size:14px; line-height:1.7;">${F.formatRichText(it.body)}</div>
          </div>`).join("")
      : `<div class="empty-state">本章尚無觀念速查卡片</div>`;
    document.getElementById("overviewModal").classList.add("open");
  }

  function openDirectoryDrawer() {
    const body = document.getElementById("drawerBody");
    if (state.wsMode === "chapter") {
      const ch = sync.catalog.byChapterId.get(state.currentChapterId);
      if (!ch) return;
      document.getElementById("drawerTitle").textContent = `${ch.code} 核心觀念目錄`;
      body.innerHTML = ch.rows.map((r, idx) => {
        const active = idx === state.rowIndex;
        const done = r.questions.filter((q) => isAttemptDone(state.attempts[q.id])).length;
        return `
          <button type="button" class="btn ${active ? "primary" : ""}" data-jump-row="${idx}" style="width:100%; justify-content:space-between; margin-bottom:8px; text-align:left; white-space:normal; padding:10px 12px;">
            <div>
              <div style="font-size:11.5px; opacity:0.75;">${F.escapeHtml(r.cat_short)}</div>
              <div style="font-weight:600; font-size:13.5px;">${F.escapeHtml(r.title)}</div>
            </div>
            <span class="badge">${done}/${r.questions.length}</span>
          </button>`;
      }).join("");
      body.querySelectorAll("[data-jump-row]").forEach((btn) => {
        btn.addEventListener("click", () => {
          document.getElementById("conceptDrawer").classList.remove("open");
          openChapterWorkspace(state.currentChapterId, Number(btn.dataset.jumpRow), 0, state.wsReturnView);
        });
      });
    } else {
      document.getElementById("drawerTitle").textContent = `練習清單（${state.playlistQuestions.length} 題）`;
      body.innerHTML = state.playlistQuestions.map((q, idx) => {
        const active = idx === state.playlistIndex;
        const ch = sync.catalog.byChapterId.get(q.chapter_id);
        return `
          <button type="button" class="btn ${active ? "primary" : ""}" data-jump-pl="${idx}" style="width:100%; justify-content:space-between; margin-bottom:8px; text-align:left; padding:10px 12px;">
            <span>${idx + 1}. ${F.escapeHtml(ch?.code || "")} ${F.escapeHtml(q.label)}</span>
            <span class="badge">${F.getTypeLabel(q.question_type)}</span>
          </button>`;
      }).join("");
      body.querySelectorAll("[data-jump-pl]").forEach((btn) => {
        btn.addEventListener("click", () => {
          document.getElementById("conceptDrawer").classList.remove("open");
          state.playlistIndex = Number(btn.dataset.jumpPl);
          state.activeRevisionIndex = null;
          renderWorkspace();
        });
      });
    }
    document.getElementById("conceptDrawer").classList.add("open");
  }

  // --------------------------------------------------------------------------
  // Bind Global Events & Boot
  // --------------------------------------------------------------------------
  function bindEvents() {
    // Login form
    document.getElementById("loginForm").addEventListener("submit", async (e) => {
      e.preventDefault();
      const msgEl = document.getElementById("loginMsg");
      const btn = document.getElementById("loginSubmitBtn");
      let rawEmail = document.getElementById("loginEmail").value.trim();
      const pw = document.getElementById("loginPassword").value;
      if (rawEmail && !rawEmail.includes("@")) {
        rawEmail = `${rawEmail}@${window.CHEM_CONFIG?.DEFAULT_EMAIL_DOMAIN || "tutor.com"}`;
      }

      msgEl.className = "form-msg";
      btn.disabled = true;
      btn.textContent = "登入中...";
      try {
        await sync.signIn(rawEmail, pw);
        await routeAfterAuth();
      } catch (err) {
        msgEl.textContent = "登入失敗：" + (err.message || "請確認帳號與密碼");
        msgEl.className = "form-msg show err";
      } finally {
        btn.disabled = false;
        btn.textContent = "登入";
      }
    });

    // Logout buttons
    document.querySelectorAll(".logout-btn").forEach((btn) => {
      btn.addEventListener("click", async () => {
        await sync.signOut();
        state.attempts = {};
        showView("login");
      });
    });

    // Admin entry / return buttons
    document.querySelectorAll(".admin-entry-btn").forEach((btn) => {
      btn.addEventListener("click", async () => {
        sync.viewingStudentId = null;
        showView("admin");
        await admin.open();
      });
    });
    ["subReturnAdminBtn", "chReturnAdminBtn", "wsReturnAdminBtn"].forEach((id) => {
      document.getElementById(id)?.addEventListener("click", async () => {
        sync.viewingStudentId = null;
        showView("admin");
        await admin.open();
      });
    });

    // Navigation back buttons
    document.getElementById("backToSubjectsBtn").addEventListener("click", () => openSubjectHub());
    document.getElementById("filterBackBtn").addEventListener("click", () => {
      if (state.filterOriginView === "chapters" && state.currentSubjectId) openChapterHub(state.currentSubjectId);
      else openSubjectHub();
    });
    document.getElementById("filterResetBtn").addEventListener("click", () => {
      Object.values(state.filter).forEach((s) => s.clear());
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

    document.getElementById("startFilteredPracticeBtn").addEventListener("click", () => {
      launchFilteredPlaylist(getFilteredQuestions(), 0);
    });

    // Workspace back & navigation
    document.getElementById("wsBackBtn").addEventListener("click", async () => {
      if (state.wsReturnView === "admin") {
        sync.viewingStudentId = null;
        showView("admin");
        await admin.open("review");
      } else if (state.wsReturnView === "filter") {
        renderFilterExplorer();
        showView("filter");
      } else if (state.currentSubjectId) {
        openChapterHub(state.currentSubjectId);
      } else {
        openSubjectHub();
      }
    });

    // Native horizontal swipe snap detection with instant optimistic page-dot tracking
    const carousel = document.getElementById("variantCarousel");
    let scrollRafId = null;
    let lastScrollLeft = 0;
    let pendingScrollDx = 0;

    const findNearestSlideIdx = (scrollLeft) => {
      const slideEls = [...carousel.children];
      if (!slideEls.length) return 0;
      let nearest = 0;
      let bestDist = Infinity;
      slideEls.forEach((el, idx) => {
        const dist = Math.abs(el.offsetLeft - scrollLeft);
        if (dist < bestDist) { bestDist = dist; nearest = idx; }
      });
      return nearest;
    };

    const findOptimisticSlideIdx = (scrollLeft, deltaX) => {
      const slideEls = [...carousel.children];
      if (!slideEls.length) return 0;
      const baseIdx = visualDotIdx;
      const baseEl = slideEls[baseIdx];
      if (baseEl && Math.abs(deltaX) > 0.5) {
        const slideW = baseEl.offsetWidth || carousel.clientWidth || 1;
        const offset = scrollLeft - baseEl.offsetLeft;
        // Optimistic 28% directional threshold: jump dot immediately on flick!
        if (deltaX > 0 && offset > slideW * 0.28 && baseIdx + 1 < slideEls.length) {
          return Math.max(baseIdx + 1, findNearestSlideIdx(scrollLeft));
        }
        if (deltaX < 0 && offset < -slideW * 0.28 && baseIdx - 1 >= 0) {
          return Math.min(baseIdx - 1, findNearestSlideIdx(scrollLeft));
        }
      }
      return findNearestSlideIdx(scrollLeft);
    };

    const commitCarouselSnap = () => {
      if (!carousel.clientWidth) return;
      if (state.wsMode === "playlist" && !isSwipeablePlaylist()) return;
      if (Date.now() < programmaticScrollUntil) return;
      const nextIdx = findNearestSlideIdx(carousel.scrollLeft);
      const currIdx = state.wsMode === "chapter" ? state.variantIndex : state.playlistIndex;
      if (nextIdx !== currIdx) {
        if (state.wsMode === "chapter") state.variantIndex = nextIdx;
        else state.playlistIndex = nextIdx;
        state.activeRevisionIndex = null;
        updatePageDotsSelection(nextIdx);
        window.scrollTo({ top: 0, behavior: "smooth" });
        activateCurrentSlide();
      } else if (visualDotIdx !== currIdx) {
        updatePageDotsSelection(currIdx);
      }
    };

    carousel.addEventListener("scroll", () => {
      if (!carousel.clientWidth) return;
      if (state.wsMode === "playlist" && !isSwipeablePlaylist()) return;
      const sl = carousel.scrollLeft;
      const dx = sl - lastScrollLeft;
      lastScrollLeft = sl;
      if (Date.now() < programmaticScrollUntil) return;

      pendingScrollDx += dx;

      // Zero-debounce optimistic dot + subtitle update on every scroll frame
      if (!scrollRafId) {
        scrollRafId = requestAnimationFrame(() => {
          scrollRafId = null;
          const frameDx = pendingScrollDx;
          pendingScrollDx = 0;
          if (Date.now() < programmaticScrollUntil) return;
          const optIdx = findOptimisticSlideIdx(carousel.scrollLeft, frameDx);
          if (optIdx !== visualDotIdx) {
            updatePageDotsSelection(optIdx);
            prefetchNeighborSlides(optIdx);
          }
        });
      }

      if (carouselScrollTimer) clearTimeout(carouselScrollTimer);
      carouselScrollTimer = setTimeout(commitCarouselSnap, 65);
    }, { passive: true });

    carousel.addEventListener("scrollend", () => {
      if (carouselScrollTimer) {
        clearTimeout(carouselScrollTimer);
        carouselScrollTimer = null;
      }
      commitCarouselSnap();
    }, { passive: true });

    // Card-Only GPU Zoom & Pan Engine + Two-Stage Edge-Resistance Page Flip
    cardZoomPan = new window.CardZoomPanController({
      workspaceEl: document.getElementById("viewWorkspace"),
      carouselEl: carousel,
      resetPillEl: document.getElementById("zoomResetPill"),
      resetTextEl: document.getElementById("zoomResetText"),
      edgeHintEl: document.getElementById("edgeFlipHint"),
      isFingerDrawOn: () => state.tool.fingerDraw,
      isLassoDragging: () => Boolean(state.activeInk && state.activeInk.isLassoInteractionActive()),
      canFlip: (dir) => {
        const list = state.wsMode === "chapter" ? getCurrentSlides() : state.playlistQuestions;
        const curr = state.wsMode === "chapter" ? state.variantIndex : state.playlistIndex;
        const target = curr + dir;
        return target >= 0 && target < list.length;
      },
      onFlip: (dir) => {
        const list = state.wsMode === "chapter" ? getCurrentSlides() : state.playlistQuestions;
        const curr = state.wsMode === "chapter" ? state.variantIndex : state.playlistIndex;
        const target = curr + dir;
        if (target < 0 || target >= list.length) return;
        if (state.wsMode === "chapter" || isSwipeablePlaylist()) {
          scrollToVariant(target);
        } else {
          state.playlistIndex = target;
          state.activeRevisionIndex = null;
          window.scrollTo({ top: 0, behavior: "smooth" });
          renderWorkspace();
        }
      },
      onZoomChange: () => {
        const q = getActiveQuestion();
        const slideEl = q ? document.querySelector(`.variant-slide[data-qid="${CSS.escape(q.id)}"]`) : null;
        if (slideEl) syncCarouselHeight(slideEl);
      },
      onZoomSettled: () => {
        const q = getActiveQuestion();
        const slideEl = q ? document.querySelector(`.variant-slide[data-qid="${CSS.escape(q.id)}"]`) : null;
        if (slideEl) syncCarouselHeight(slideEl);
        state.inkControllers.forEach((ink) => ink.syncCanvasSize());
      }
    });
    window.__CARD_ZOOM__ = cardZoomPan;

    // Practice clock pill pause/resume
    document.getElementById("wsClockPill").addEventListener("click", () => practiceClock.togglePause());

    // Top Sticky Pencil Dock (Pen / Highlighter / Dual Eraser / GoodNotes Lasso)
    const setActiveToolMode = (mode) => {
      state.tool.mode = mode;
      document.querySelectorAll("#pencilDock [data-tool]").forEach((b) => {
        b.classList.toggle("active", b.dataset.tool === mode);
      });
      document.getElementById("eraserModeSeg")?.classList.toggle("hidden", mode !== "eraser");
      if (mode !== "lasso") {
        state.inkControllers.forEach((c) => c.clearSelection?.(true));
      }
      if (mode !== "eraser") {
        state.inkControllers.forEach((c) => c.hideEraserCursor?.());
      }
    };

    document.querySelectorAll("#pencilDock [data-tool]").forEach((btn) => {
      btn.addEventListener("click", () => setActiveToolMode(btn.dataset.tool));
    });

    document.querySelectorAll("#eraserModeSeg [data-eraser-mode]").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.tool.eraserMode = btn.dataset.eraserMode;
        document.querySelectorAll("#eraserModeSeg [data-eraser-mode]").forEach((b) => {
          b.classList.toggle("active", b === btn);
        });
      });
    });

    document.querySelectorAll("#pencilDock [data-color]").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.tool.color = btn.dataset.color;
        if (state.tool.mode === "lasso" && state.activeInk?.selectedIndices?.length > 0) {
          state.activeInk.recolorSelected(state.tool.color);
        } else if (state.tool.mode === "eraser" || state.tool.mode === "lasso") {
          setActiveToolMode("pen");
        }
        document.querySelectorAll("#pencilDock [data-color]").forEach((b) => b.classList.toggle("active", b === btn));
      });
    });

    document.querySelectorAll("#pencilDock [data-width]").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.tool.width = Number(btn.dataset.width);
        document.querySelectorAll("#pencilDock [data-width]").forEach((b) => b.classList.toggle("active", b === btn));
      });
    });

    document.getElementById("dockPaste")?.addEventListener("click", () => {
      if (!state.activeInk) return;
      setActiveToolMode("lasso");
      if (state.activeInk.pasteFromClipboard()) {
        showToast("已貼上套索筆跡，可直接拖曳移動");
      }
    });

    document.getElementById("dockUndo").addEventListener("click", () => state.activeInk?.undo());
    document.getElementById("dockExpand").addEventListener("click", () => state.activeInk?.expandPad());
    document.getElementById("dockClear").addEventListener("click", () => state.activeInk?.clearInk());
    document.getElementById("dockFinger").addEventListener("click", () => {
      state.tool.fingerDraw = !state.tool.fingerDraw;
      document.getElementById("dockFinger").classList.toggle("active", state.tool.fingerDraw);
      document.getElementById("dockFingerText").textContent = state.tool.fingerDraw ? "指繪開" : "僅筆繪";
      state.inkControllers.forEach((c) => c.setFingerDrawMode(state.tool.fingerDraw));
    });

    // Overview & Directory drawer modals
    document.getElementById("openOverviewBtn").addEventListener("click", () => openOverviewModal());
    document.getElementById("closeOverviewBtn").addEventListener("click", () => document.getElementById("overviewModal").classList.remove("open"));
    document.getElementById("openDrawerBtn").addEventListener("click", () => openDirectoryDrawer());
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

    // Plan B: Manual Refresh Button + Background Version & Catalog Auto-Sync
    let lastUpdateCheckAt = 0;
    let updateBannerDismissed = false;
    let refreshBusy = false;

    const performHardReload = async () => {
      try {
        timeTracker?.flush();
        await sync?.flushAllPending();
      } catch (_) {}
      const url = new URL(window.location.href);
      url.searchParams.set("r", String(Date.now()));
      window.location.replace(url.toString());
    };

    const fetchRemoteVersion = async () => {
      if (window.__QUIZ_MOCK__) {
        return window.__QUIZ_MOCK__.remoteVersion || null;
      }
      try {
        const res = await fetch(`./version.json?_=${Date.now()}`, { cache: "no-store" });
        if (!res.ok) return null;
        const data = await res.json();
        return data?.version || null;
      } catch (_) {
        return null;
      }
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
    };

    const handleManualRefresh = async (btn) => {
      if (refreshBusy) return;
      refreshBusy = true;
      btn?.classList.add("spinning");
      setTopLoading(true);
      try {
        timeTracker?.flush();
        await sync?.flushAllPending();
        if (await hasNewFrontendVersion()) {
          showToast("偵測到新版本，正在重新載入...");
          await performHardReload();
          return;
        }
        await refreshActiveViewData();
        showToast("已同步最新題庫與紀錄");
      } catch (err) {
        console.warn("Refresh failed:", err);
        showToast("重新整理失敗，請檢查網路連線");
      } finally {
        btn?.classList.remove("spinning");
        setTopLoading(false);
        refreshBusy = false;
      }
    };

    const checkForUpdatesAndSync = async () => {
      const now = Date.now();
      if (now - lastUpdateCheckAt < 20000) return;
      lastUpdateCheckAt = now;
      if (await hasNewFrontendVersion()) {
        showUpdateBanner();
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

    document.querySelectorAll(".app-refresh-btn").forEach((btn) => {
      btn.addEventListener("click", () => handleManualRefresh(btn));
    });
    document.getElementById("updateBannerReloadBtn")?.addEventListener("click", () => performHardReload());
    document.getElementById("updateBannerCloseBtn")?.addEventListener("click", () => {
      updateBannerDismissed = true;
      document.getElementById("updateBanner")?.classList.remove("show");
    });

    document.addEventListener("visibilitychange", () => {
      if (!document.hidden) checkForUpdatesAndSync();
    });
    window.addEventListener("focus", () => {
      if (!document.hidden) checkForUpdatesAndSync();
    });

    // Expose hook for automated UI verification of Plan B update banner
    window.__CHECK_APP_UPDATES__ = checkForUpdatesAndSync;
  }

  async function routeAfterAuth() {
    setTopLoading(true);
    try {
      updateTeacherBanners();
      if (sync.isTeacher()) {
        showView("admin");
        await admin.open("overview");
      } else {
        await openSubjectHub();
      }
    } finally {
      setTopLoading(false);
    }
  }

  async function boot() {
    initTheme();
    setAppLoader(true, "正在連線雲端題庫...");
    sync = new window.SyncManager();
    sync.onStatusChange = (status, text) => updateSyncBadges(status, text);

    timeTracker = new window.ActiveTimeTracker({
      isDisabled: () => sync.isViewingStudent() || state.activeRevisionIndex !== null,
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

    admin = new window.AdminDashboard({
      sync,
      showToast,
      onSwitchToPractice: async () => {
        sync.viewingStudentId = null;
        setTopLoading(true);
        try { await openSubjectHub(); } finally { setTopLoading(false); }
      },
      onJumpToStudentQuestion: async (studentId, questionId) => {
        setTopLoading(true);
        try {
          sync.viewingStudentId = studentId;
          sync.detailCache.clear();
          state.attempts = await sync.loadAttemptMetadata(studentId);
          if (questionId) {
            const q = sync.catalog.byQuestionId.get(questionId);
            if (q) {
              state.currentSubjectId = q.subject_id;
              const ch = sync.catalog.byChapterId.get(q.chapter_id);
              const rIdx = ch ? ch.rows.findIndex((r) => r.id === q.row_id) : 0;
              const row = ch?.rows?.[Math.max(0, rIdx)];
              const vIdx = row ? row.questions.findIndex((x) => x.id === q.id) : 0;
              await openChapterWorkspace(q.chapter_id, Math.max(0, rIdx), Math.max(0, vIdx), "admin");
              return;
            }
          }
          await openSubjectHub();
        } finally {
          setTopLoading(false);
        }
      }
    });

    bindEvents();

    try {
      const initRes = await sync.init();
      if (initRes.mode === "cloud") {
        setAppLoader(true, "載入科目與學習進度...");
        await routeAfterAuth();
      } else {
        showView("login");
      }
    } finally {
      setAppLoader(false);
    }
  }

  // Expose minimal debug/test hook
  window.__APP_BOOT__ = boot;
  document.addEventListener("DOMContentLoaded", boot);
})();
